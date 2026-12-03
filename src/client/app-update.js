// SPEC-061 AC 4 / 6 / 7 / 8 / 9 / 10: the Android app gets the game's files by itself, like the site, and Google Play's in-app updates. Native only (isNative(): the web does nothing here).
// On start and on resume — at most once per CFG.APP_UPDATE.CHECK_EVERY — the app GETs the manifest (app-manifest.js: parsed, the Ed25519 signature verified against CFG.APP_UPDATE.PUBLIC_KEY BEFORE anything is
// downloaded, then the rules: hold, minNative, the running version, a version that was rolled back, an older build only as a signed rollback), downloads a newer bundle in the background (the plugin checks the zip's SHA-256,
// which the signed manifest names, natively) and switches to it at the next safe moment: the home screen or the map, never a level, the story or an online room, the saves flushed first. The built-in files stay
// the last fallback and the plugin rolls a bundle back when the home screen does not call notifyAppReady() within CFG.APP_UPDATE.READY_WAIT (capacitor.config.json appReadyTimeout, a test pins the two together).
// Play in-app updates ride on the same plugin: flexible when Play has a newer app and the bundle is fine, immediate when Play marks it high priority or the online game needs a bundle this app cannot run (Update now).
// The plugin is reached through one adapter ({ current, download, set, drop, ready, bad, rolledBack, store }): `capgoAdapter` maps @capgo/capacitor-updater (manual mode, our own server, no cloud: capacitor.config.json)
// onto it, the tests give a fake. Nothing here sends an identifier: the check is a plain GET. Client module (main.js calls initAppUpdate once and appUpdateTick every frame).

import { CFG } from "../core/config.js";
import { ed25519Supported, manifestVerdict, parseManifest, verifyManifest } from "./app-manifest.js";
import { isNative, nativePlugin } from "./native.js";
import { inMenus, mode, ui } from "./state.js";

const SAFE_MODES = ["home", "map"];
/** the kid is somewhere a restart costs nothing: the home screen or the map, not in a level, the story, a shop, a purchase or an online room */
export const safeMoment = () => SAFE_MODES.includes(mode) && !ui.onlinePlay;

/** what the online error screen draws for the app's Update now (ui/online.js): idle · working (percent of the download) · failed (no internet, a bad answer, a failed download) · store (Google Play has to do it) */
export const appUpdateNow = { phase: "idle", percent: 0 };

// the plugin keeps one string per bundle; the build's time rides in it ("<built>-<version>") because the plugin knows nothing else
const bundleTag = m => `${m.built}-${m.version}`;
const versionOfTag = tag => /^\d+-(.+)$/.exec(tag ?? "")?.[1] ?? null;
const PLAY_UPDATE_AVAILABLE = 2, PLAY_DOWNLOADED = 11;   // the numbers of Play Core's UpdateAvailability.UPDATE_AVAILABLE and InstallStatus.DOWNLOADED, as the plugin returns them

/** @param {any} raw the bridge's CapacitorUpdater plugin: manual mode, our own server, no cloud */
export const capgoAdapter = raw => ({
  /** the running bundle { version, built }, or null for the built-in files */
  current: async () => {
    const tag = /^(\d+)-(.+)$/.exec((await raw.current())?.bundle?.version ?? "");
    return tag ? { built: Number(tag[1]), version: tag[2] } : null;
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
  /** the versions that did not start here and were rolled back (the plugin keeps them with status "error": autoDeleteFailed is off) */
  bad: async () => (await raw.list()).bundles.filter(b => b.status === "error").map(b => versionOfTag(b.version)).filter(Boolean),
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

/**
 * The checker. `adapter` as above; `versionCode()` → the installed app's code; `get(url)` → the manifest text; `flush()` writes the saves; `log(text)` → one line of the error log (numbers and versions only);
 * `drawn()` → the home screen has been drawn (notifyAppReady); `now()` → ms. check() and start() never throw; tick() is cheap and is called every frame.
 * @param {{ adapter: any, versionCode: () => Promise<number>, get: (url: string) => Promise<string>, flush: () => void, log?: (text: string) => void, drawn?: () => boolean, now?: () => number, cfg?: any }} deps
 */
export function createUpdater({ adapter, versionCode, get, flush, log = () => {}, drawn = () => true, now = Date.now, cfg = CFG.APP_UPDATE }) {
  let last = null, busy = false, pending = null, applying = false, ready = false, result = "idle";
  let play = null, playAsked = false, downloaded = false;   // Play: "flexible" | "immediate" | null, asked once per run, a flexible update waiting to be installed
  const logged = new Set(), logOnce = text => { if (!logged.has(text)) log(text); logged.add(text); };
  const quietly = promise => Promise.resolve(promise).catch(() => { /* a plugin or Play that says no: the next check is the next time */ });

  async function latest() {
    const m = parseManifest(await get(cfg.MANIFEST_URL));
    if (!m) return { verdict: "badManifest" };
    if (!(await verifyManifest(m, cfg.PUBLIC_KEY))) return { verdict: "badSignature" };
    return { m, verdict: manifestVerdict(m, { versionCode: await versionCode(), running: await adapter.current(), bad: await adapter.bad() }) };
  }
  const dropPending = () => { if (pending) quietly(adapter.drop(pending.id)); pending = null; };
  async function run() {
    const { m, verdict } = await latest();
    if (verdict === "badSignature") logOnce((await ed25519Supported()) ? "app update: a manifest signature was refused" : "app update: this WebView has no Ed25519, game updates are off");
    if (verdict !== "switch") { dropPending(); return verdict; }
    if (pending?.version !== m.version) { dropPending(); pending = { version: m.version, id: await adapter.download(m, () => {}) }; }
    return verdict;
  }
  async function askStore() {
    const i = await adapter.store.info();
    downloaded ||= i.downloaded;
    if (!i.available) return;
    if (i.immediate && i.priority >= cfg.PLAY_HIGH_PRIORITY) play = "immediate";
    else if (i.flexible) play = "flexible";
  }
  const installing = go => { applying = true; flush(); go().catch(() => { applying = false; }); };   // the page reloads or the app restarts when it works

  return {
    async start() {
      const failed = await adapter.rolledBack().catch(() => null);
      if (failed) logOnce(`app update: bundle ${failed} did not start and was rolled back`);
      quietly(adapter.store.onDownloaded(() => { downloaded = true; })); return this.check();
    },
    async check() {
      if (busy || (last !== null && now() - last < cfg.CHECK_EVERY * 1000)) return;
      busy = true; last = now();
      try { result = await run(); } catch (e) { result = "failed"; } finally { busy = false; }   // offline, a bad answer or a failed download: the next check is the next time
      await quietly(askStore());
    },
    tick() {
      if (!ready && drawn()) { ready = true; quietly(adapter.ready()); }
      if (applying || !safeMoment()) return;
      if (pending) installing(async () => { const id = pending.id; try { await adapter.set(id); } catch (e) { pending = null; result = "failed"; throw e; } });
      else if (downloaded) installing(async () => { try { await adapter.store.complete(); } catch (e) { downloaded = false; throw e; } });
      else if (play && ready && !playAsked) { const kind = play; playAsked = true; quietly(adapter.store[kind]()); }
    },
    /** AC 7: the online game needs a bundle now. `view` = appUpdateNow. Downloads with progress and reloads into it; a bundle this app cannot run → Google Play's immediate update; anything else → failed */
    async updateNow(view) {
      if (view.phase === "working") return;
      Object.assign(view, { phase: "working", percent: 0 }); try {
        const { m, verdict } = await latest();
        if (verdict === "needsNative") { await quietly(adapter.store.immediate()); view.phase = "store"; return; }
        if (verdict !== "switch") { view.phase = "failed"; return; }
        if (pending?.version !== m.version) { dropPending(); pending = { version: m.version, id: await adapter.download(m, p => { view.percent = p; }) }; }
        applying = true; flush();
        await adapter.set(pending.id);
      } catch (e) { applying = false; pending = null; view.phase = "failed"; }
    },
    status: () => ({ result, pending: pending?.version ?? null })
  };
}

let active = null;
// called once by main.js (the game is ready): flush = save.js flushSaves, log = errors.js logError. In the app with the updater plugin: the first check now and one on every return to the app
export function initAppUpdate({ flush, log }) {
  const raw = nativePlugin("CapacitorUpdater"), app = nativePlugin("App");
  if (!isNative() || !raw || !app) return;
  active = createUpdater({
    adapter: capgoAdapter(raw), versionCode: async () => Number((await app.getInfo()).build), flush, log,
    get: url => fetch(url).then(r => (r.ok ? r.text() : Promise.reject(new Error("manifest")))),
    drawn: () => inMenus() && !document.getElementById("loading")
  });
  active.start();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") active.check(); });
}
// called every frame by main.js: notifyAppReady once the home screen is up, a downloaded bundle switched to at the first safe moment, Play's update at the first safe moment
export const appUpdateTick = () => active?.tick();
// the Update now button of the app (ui/online.js): without the updater (a test door, a plugin that did not load) it is a plain failure the screen says
export function startAppUpdate() {
  if (active) active.updateNow(appUpdateNow);
  else appUpdateNow.phase = "failed";
}
