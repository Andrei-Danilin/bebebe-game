// SPEC-061 AC 4 / 6 / 7 / 8 / 9 / 10: the Android app gets the game's files by itself, like the site, and Google Play's in-app updates. Native only (isNative(): the web does nothing here).
// On start and on resume — at most once per CFG.APP_UPDATE.CHECK_EVERY — the app GETs the manifest (app-manifest.js: parsed, its url under CFG.APP_UPDATE.BUNDLE_BASE, the ECDSA P-256 signature verified against
// CFG.APP_UPDATE.PUBLIC_KEY BEFORE anything is downloaded, then the rules: a replay of an older `issued`, hold, minNative, the running version (the plugin's bundle, or the stamp of the built-in files), a version that was
// rolled back, an older build only as a signed rollback), downloads a newer bundle in the background (the plugin checks the zip's SHA-256, which the signed manifest names, natively). SPEC-094: a bundle downloaded in a session is never switched to in that session (the reload was a
// second loading screen on the home screen): the next launch switches to it at the start, behind the native splash, before the game draws anything (`launch`: the manifest asked again, at most CFG.APP_UPDATE.BOOT_WAIT s, the saves written
// first; no answer or a no: the running files start). Update now still switches at once. The built-in files stay the last fallback and the plugin
// rolls a bundle back when the game does not call notifyAppReady() within CFG.APP_UPDATE.READY_WAIT (capacitor.config.json appReadyTimeout, a test pins the two together).
// Play in-app updates ride on the same plugin: flexible when Play has a newer app and the bundle is fine, immediate when Play marks it high priority or the online game needs a bundle this app cannot run (Update now).
// The plugin is reached through one adapter ({ current, bundles, download, set, drop, ready, rolledBack, store }): `capgoAdapter` maps @capgo/capacitor-updater (manual mode, our own server, no cloud: capacitor.config.json)
// onto it, the tests give a fake. Nothing here sends an identifier: the check is a plain GET. Client module (main.js awaits initAppUpdate once, behind the splash, and calls appUpdateTick every frame).

import { CFG } from "../core/config.js";
import { BACKGROUND_NETWORKS } from "../core/deploy.js";
import { bundleTag, manifestVerdict, parseManifest, parseTag, verifyManifest } from "./app-manifest.js";
import { isNative, nativePlugin } from "./native.js";
import { ports } from "./ports.js";
import { mode, ui } from "./state.js";

const SAFE_MODES = ["home", "map"];
/** the kid is somewhere a restart costs nothing: the home screen or the map, not in a level, the story, a shop, a purchase (SPEC-055 sets ui.purchasing) or an online room */
export const safeMoment = () => SAFE_MODES.includes(mode) && !ui.onlinePlay && !ui.purchasing;

// what the online error screen draws for the app's Update now (ui/online.js): phase idle · working (percent of the download) · failed (why: "later" = it did not work now, whatever the reason) · store (Google Play has to do it)
const view = { phase: "idle", percent: 0, why: "" };
export const appUpdateNow = () => ({ ...view });
export function setAppUpdateNow(phase, percent = 0, why = "") { Object.assign(view, { phase, percent, why }); }

/** SPEC-082: this network may carry a background download — Wi-Fi or a wired network; cellular, unknown, none or no Network Information API means no (CFG.APP_UPDATE.WIFI_ONLY off: any network) */
export const backgroundNetworkOk = (cfg = CFG.APP_UPDATE, connection = globalThis.navigator?.connection) => !cfg.WIFI_ONLY || BACKGROUND_NETWORKS.includes(connection?.type);

const PLAY_UPDATE_AVAILABLE = 2, PLAY_DOWNLOADED = 11;   // the numbers of Play Core's UpdateAvailability.UPDATE_AVAILABLE and InstallStatus.DOWNLOADED, as the plugin returns them

/**
 * @param {any} raw the bridge's CapacitorUpdater plugin: manual mode, our own server, no cloud
 * @param {null | { version: string, built: number }} builtin the stamp of the built-in files (<meta name="app-build">, written by `npm run app:web`)
 */
export const capgoAdapter = (raw, builtin = null) => ({
  /** the running bundle { version, built }: the plugin's, or the built-in files' stamp */
  current: async () => parseTag((await raw.current())?.bundle?.version) ?? builtin,
  /** the bundles the plugin holds: { id, version, status, current }; a status "error" is a bundle that did not start and was rolled back (autoDeleteFailed is off: that list is the memory) */
  bundles: async () => {
    const runningId = (await raw.current())?.bundle?.id;
    return (await raw.list()).bundles.map(b => ({ id: b.id, version: parseTag(b.version)?.version ?? null, status: b.status, current: b.id === runningId }));
  },
  /** downloads the manifest's zip, checked against its sha256 by the plugin (a mismatch rejects); the bundle's id. `onPercent(0..100)` while it comes */
  download: async (m, onPercent) => {
    const handle = await raw.addListener("download", e => onPercent(e.percent));
    try { return (await raw.download({ url: m.url, version: bundleTag(m), checksum: m.sha256 })).id; } finally { handle.remove(); }
  },
  /** switches to the bundle and reloads the page */
  set: id => raw.set({ id }),
  drop: id => raw.delete({ id }),
  /** notifyAppReady: this bundle started */
  ready: () => raw.notifyAppReady(),
  /** the bundle that was rolled back since the last time this was asked (the plugin tells it once), or null */
  rolledBack: async () => (await raw.getFailedUpdate())?.bundle?.version ?? null,
  /** Google Play's in-app update (the same plugin) */
  store: {
    info: async () => {
      const i = await raw.getAppUpdateInfo();
      return { available: i.updateAvailability === PLAY_UPDATE_AVAILABLE, priority: i.updatePriority ?? 0, flexible: !!i.flexibleUpdateAllowed, immediate: !!i.immediateUpdateAllowed, downloaded: i.installStatus === PLAY_DOWNLOADED };
    },
    flexible: () => raw.startFlexibleUpdate(),
    immediate: () => raw.performImmediateUpdate(),
    complete: () => raw.completeFlexibleUpdate(),
    onDownloaded: cb => raw.addListener("onFlexibleUpdateStateChange", s => { if (s.installStatus === PLAY_DOWNLOADED) cb(); })
  }
});

const quietly = promise => Promise.resolve(promise).catch(() => { /* a plugin or Play that says no: the next check is the next time */ });
/** waits for `promise` at most `seconds` (a plugin or a write that never answers holds nothing back for ever); a failed one is no reason to hold back either. → what the promise gave; SLOW when it was too slow; undefined when it failed (the caller or the save module logs its own failures) */
const SLOW = Symbol("slow");
async function within(promise, seconds) {
  let timer;
  try { return await Promise.race([promise, new Promise(done => { timer = setTimeout(() => done(SLOW), seconds * 1000); })]); } catch { /* a failure is no answer */ } finally { clearTimeout(timer); }
}

/** Google Play's in-app update: what Play offers (asked with the manifest), and what to do at a safe moment. `settle()` = the saves are written */
function createPlayUpdates({ adapter, cfg, settle, network }) {
  let offer = null, asked = false, downloaded = false;
  return {
    listen: () => adapter.store.onDownloaded(() => { downloaded = true; }),
    async ask() {
      const info = await adapter.store.info();
      downloaded ||= info.downloaded;
      if (!info.available) return;
      if (info.immediate && info.priority >= cfg.PLAY_HIGH_PRIORITY) offer = "immediate";
      else if (info.flexible) offer = "flexible";
    },
    /** at a safe moment: the job that installs a finished flexible update, or the one that starts what Play offers (once a run, only when the bundle is fine = ready; a flexible one only on a network that may download, SPEC-082); a job returns true when the app is going away */
    next(ready) {
      if (downloaded) {
        return async () => {
          await settle();
          try { await adapter.store.complete(); } catch (e) { downloaded = false; throw e; }
          return true;
        };
      }
      if (!offer || !ready || asked || (offer === "flexible" && !network())) return null;
      const kind = offer;
      asked = true;
      return async () => { await quietly(adapter.store[kind]()); return false; };
    }
  };
}

/**
 * What the manifest says: reads it, verifies the signature (before anything else is done with it), refuses a replay, and judges it against what runs and what was rolled back.
 * latest() → { m, verdict, listed } (m and listed are missing when it was refused: verdict badManifest / badSignature).
 * A manifest issued before the highest `issued` the app has accepted — or before the commit time of the files that run (a fresh install has accepted nothing yet, and an old signed rollback must not take it
 * below its own files) — is a replay. The stored highest only goes up, whichever check or Update now reaches the store first.
 */
function createManifestReader({ adapter, versionCode, get, issued, cfg }) {
  let highest = 0;
  return {
    async latest() {
      const m = parseManifest(await get(cfg.MANIFEST_URL), cfg.BUNDLE_BASE);
      if (!m) return { verdict: "badManifest" };
      if (!(await verifyManifest(m, cfg.PUBLIC_KEY))) return { verdict: "badSignature" };
      const stored = await issued.get(), listed = await adapter.bundles(), running = await adapter.current();
      const bad = listed.filter(b => b.status === "error").map(b => b.version);
      const floor = Math.max(highest, stored, running?.built ?? 0);
      const verdict = manifestVerdict(m, { versionCode: await versionCode(), running, bad, issued: floor });
      if (verdict !== "replayed" && m.issued > highest) {
        highest = m.issued;
        await issued.set(m.issued);
      }
      return { m, verdict, listed };
    }
  };
}

/**
 * The bundles on the device: the one that is downloaded and waits for the next launch (`pending`), the downloads in flight (one per version: a second caller joins it and also gets the percent), the leftovers of earlier
 * runs, and the switch itself (at launch, or Update now). `settle()` = the saves are written; `reader` = createManifestReader.
 */
const usable = b => b.status === "pending" || b.status === "success";   // a bundle the plugin finished: not one still downloading or unpacking, not one deleted halfway
function createBundles({ adapter, reader, cfg, settle }) {
  let pending = null, tidied = false;   // pending: { version, id }
  const downloads = new Map();   // version → { promise, listeners }
  const drop = () => {
    if (pending) quietly(adapter.drop(pending.id));
    pending = null;
  };
  const download = (m, onPercent) => {
    let job = downloads.get(m.version);
    if (!job) {
      const listeners = new Set();
      const promise = adapter.download(m, p => listeners.forEach(f => f(p))).then(id => (pending = { version: m.version, id })).finally(() => downloads.delete(m.version));
      job = { promise, listeners };
      downloads.set(m.version, job);
    }
    job.listeners.add(onPercent);
    return job.promise;
  };
  /** at launch: the id of the bundle an earlier run downloaded when the signed manifest, asked now (GET and signature, at most BOOT_WAIT: `onSlow` says when it was too slow), still says switch to it — the verdict is the one rule (a newer build, a signed rollback, a hold...), so a listed bundle is a candidate only for the manifest's own version; null when none waits (then nothing is asked: a start with no update costs no time) */
  async function waitingBundle(onSlow) {
    const listed = await within(adapter.bundles(), cfg.BOOT_WAIT);
    const waiting = Array.isArray(listed) ? listed.filter(b => usable(b) && !b.current) : [];
    if (!waiting.length) return null;
    const answer = await within(reader.latest(), cfg.BOOT_WAIT);
    if (answer === SLOW) onSlow();
    return answer?.verdict === "switch" ? waiting.find(b => b.version === answer.m.version)?.id ?? null : null;
  }
  return {
    drop,
    /** the bundles of earlier runs that no one uses go (not running, not rolled back, not a finished one of the version the manifest names — a half-downloaded one of that version goes too); once a run, awaited */
    async tidy(listed, keep) {   // (bounded: a plugin that never answers a delete must not hold a check, and its busy flag, for ever)
      if (tidied) return;
      tidied = true;
      const useless = listed.filter(x => !x.current && x.status !== "error" && !(x.version === keep && usable(x)));
      await within(Promise.all(useless.map(b => quietly(adapter.drop(b.id)))), cfg.FLUSH_WAIT);
    },
    /** the bundle of manifest `m` as { version, id }: the one that waits, a listed one that was downloaded earlier, or ONE download (null instead of a download when `mayDownload` is false: not on this network, SPEC-082) */
    ensureDownloaded(m, onPercent, listed = [], mayDownload = true) {
      if (pending?.version === m.version) return Promise.resolve(pending);
      if (pending) drop();
      const have = listed.find(b => b.version === m.version && usable(b) && !b.current);
      if (!have) return mayDownload ? download(m, onPercent) : Promise.resolve(null);
      pending = { version: m.version, id: have.id };
      return Promise.resolve(pending);
    },
    /** SPEC-094: behind the splash, before the game draws: switches to the bundle of an earlier run (the saves written first); the page reloads under the splash and this never returns. No answer within BOOT_WAIT (the plugin's list, the manifest, `set` itself), a no or a failure: returns, the running files start (a bundle that could not be switched to goes) */
    async startDownloaded(onSlow) {
      const id = await waitingBundle(onSlow);
      if (!id) return;
      await settle();
      if ((await within(adapter.set(id).then(() => true), cfg.BOOT_WAIT)) !== true) quietly(adapter.drop(id));
    },
    /** Update now: switches at once (the saves written first); the page reloads. A failure drops the bundle and throws */
    async switchTo({ id }) {
      try { await settle(); await adapter.set(id); } catch (e) { drop(); throw e; }
    }
  };
}

/**
 * The checker. `adapter` as above; `versionCode()` → the installed app's code; `get(url)` → the manifest text; `settled()` → a promise that the saves are written; `issued` = { get, set } for the highest `issued`
 * accepted (kept outside the save's family, save.js); `log(text)` → one line of the error log (versions and numbers only); `booted()` → the game is ready (notifyAppReady); `now()` → ms; `network()` → this network may carry a background download (SPEC-082: Wi-Fi only; Update now ignores it).
 * check() and start() never throw; tick() is cheap and is called every frame.
 * @param {{ adapter: any, versionCode: () => Promise<number>, get: (url: string) => Promise<string>, settled: () => Promise<any>, issued?: { get: () => Promise<number>, set: (n: number) => any }, log?: (text: string) => void, booted?: () => boolean, now?: () => number, network?: () => boolean, cfg?: any }} deps
 */
export function createUpdater({ adapter, versionCode, get, settled, issued = memoryIssued(), log = () => {}, booted = () => true, now = Date.now, cfg = CFG.APP_UPDATE, network = () => backgroundNetworkOk(cfg) }) {
  let last = null, busy = false, applying = false, ready = false, waiting = false;   // waiting: a newer bundle waits for Wi-Fi
  const logged = new Set(), logOnce = text => { if (!logged.has(text)) log(text); logged.add(text); };
  const flushed = () => within(settled(), cfg.FLUSH_WAIT);
  const reader = createManifestReader({ adapter, versionCode, get, issued, cfg });
  const bundles = createBundles({ adapter, reader, cfg, settle: flushed });
  const play = createPlayUpdates({ adapter, cfg, settle: flushed, network });

  async function run() {   // → true when a newer bundle waits for Wi-Fi (the manifest was read, nothing was downloaded)
    const { m, verdict, listed } = await reader.latest();
    if (verdict === "badSignature") logOnce("app update: a manifest signature was refused (or this page has no WebCrypto)");
    if (listed) await bundles.tidy(listed, verdict === "switch" ? m.version : null);
    if (verdict !== "switch") { bundles.drop(); return false; }
    return !(await bundles.ensureDownloaded(m, () => {}, listed, network()));
  }
  /** runs `job` as the one thing the updater does now; `applying` stays set when the app is going away (job → true) */
  async function exclusive(job) {
    applying = true;
    let away = false;
    try { away = await job(); } catch { /* Play said no: the next tick tries again */ }
    if (!away) applying = false;
  }

  return {
    async start() {
      const failed = await adapter.rolledBack().catch(() => null);
      if (failed) logOnce(`app update: bundle ${failed} did not start and was rolled back`);
      quietly(play.listen());
      return this.check();
    },
    async check({ force = false } = {}) {
      if (busy || (!force && last !== null && now() - last < cfg.CHECK_EVERY * 1000)) return;
      busy = true; last = now(); waiting = false;
      try { waiting = await run(); } catch { /* offline, a bad answer or a failed download: the next check is the next time */ } finally { busy = false; }
      await quietly(play.ask());
    },
    /** SPEC-094: at launch, behind the splash (main.js awaits it before the game draws): starts the bundle an earlier run downloaded, or returns at once / within BOOT_WAIT; never returns when the page reloads into the bundle */
    launch: () => bundles.startDownloaded(() => logOnce("app update: the launch check was too slow")),   // a check too slow every launch is in the log; not kept for the next launch (a verdict of this session dies with it)
    networkChanged() { return waiting && network() ? this.check({ force: true }) : undefined; },   // SPEC-082: a bundle that waited for Wi-Fi is fetched now, whatever CHECK_EVERY says (the only way round it)
    tick() {
      if (!ready && booted()) { ready = true; quietly(adapter.ready()); }
      if (applying || !ready || !safeMoment()) return;
      const job = play.next(ready);
      if (job) exclusive(job);
    },
    /**
     * AC 7: the online game needs a bundle now. `out` = the screen's state ({ phase, percent, why }), `still()` = the kid is still on the screen that asked. Downloads with progress and reloads into the bundle — unless
     * the kid has gone somewhere else meanwhile (a level): then the bundle waits for the next launch (SPEC-094). A bundle this app cannot run → Google Play's immediate update; anything else → failed.
     */
    async updateNow(out, still = () => false) {
      if (out.phase === "working") return;
      Object.assign(out, { phase: "working", percent: 0, why: "" });
      try {
        const { m, verdict, listed } = await reader.latest();
        if (verdict === "needsNative") { await quietly(adapter.store.immediate()); out.phase = "store"; return; }
        if (verdict !== "switch") { bundles.drop(); throw new Error(verdict); }   // a hold (or any "no") stops the bundle that waits, as a check does
        const bundle = await bundles.ensureDownloaded(m, p => { out.percent = p; }, listed);
        if (!still() && !safeMoment()) { out.phase = "idle"; return; }
        applying = true;   // the page reloads; the app is going away
        await bundles.switchTo(bundle);
      } catch {
        applying = false;
        Object.assign(out, { phase: "failed", why: "later" });
      }
    }
  };
}

const memoryIssued = () => {
  let n = 0;
  return { get: async () => n, set: v => { n = v; } };
};

/** SPEC-082: a download that waited for Wi-Fi starts when the network changes to one that may carry it (`connection` = navigator.connection; none: nothing to listen to) */
export const onNetworkChange = (updater, connection) => connection?.addEventListener("change", () => updater.networkChanged());

let active = null;
// called once by main.js and awaited (SPEC-094: after the saves are loaded, before the game draws and the splash goes): settled = save.js savesSettled, issued = save.js's acceptedIssued / setAcceptedIssued. In the app with the
// updater plugin: the bundle an earlier run downloaded is switched to (the page reloads under the splash: this never returns); startAppChecks then does the first check and one on every return to the app
export async function initAppUpdate({ settled, issued }) {
  const raw = nativePlugin("CapacitorUpdater"), app = nativePlugin("App");
  if (!isNative() || !raw || !app) return;
  const stamp = parseTag(/** @type {HTMLMetaElement | null} */ (document.querySelector('meta[name="app-build"]'))?.content);   // the built-in files' identity (scripts/app-web.js)
  active = createUpdater({
    adapter: capgoAdapter(raw, stamp), versionCode: async () => Number((await app.getInfo()).build), settled, issued, log: ports.logError,
    get: url => fetch(url).then(r => (r.ok ? r.text() : Promise.reject(new Error("manifest")))),
    booted: () => window.__bbReady === true
  });
  await active.launch().catch(ports.logError);   // whatever goes wrong, the start goes on with the running files
}
// called once by main.js after the first frame (the update work does not overlap the level build): the first check, the downloads and the listeners (a return to the app, a change of network)
export function startAppChecks() {
  if (!active) return;
  active.start();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") active.check(); });
  onNetworkChange(active, globalThis.navigator?.connection);
}
// called every frame by main.js: notifyAppReady once the game is ready, Play's update at the first safe moment
export const appUpdateTick = () => active?.tick();
// the Update now button of the app (ui/online.js; `still` = the kid is still on the screen that asked): without the updater (a test door, a plugin that did not load) it is a plain failure the screen says
export function startAppUpdate(still) {
  if (active) active.updateNow(view, still);
  else setAppUpdateNow("failed", 0, "later");
}
