// SPEC-061 AC 4 / 6 / 10: the Android app gets the game's files by itself, like the site. Native only (isNative(): the web does nothing here).
// On start and on resume — at most once per CFG.APP_UPDATE.CHECK_EVERY — the app GETs the manifest (app-manifest.js: parsed, the Ed25519 signature verified against CFG.APP_UPDATE.PUBLIC_KEY, then the rules:
// hold, minNative, the running version, an older build only as a signed rollback), downloads a newer bundle in the background (the plugin checks the zip's SHA-256, which the signed manifest names) and
// switches to it at the next safe moment: the home screen or the map, never a level, the story or an online room, the saves flushed first. The built-in files stay the last fallback (the plugin's own rule).
// The plugin is reached through one adapter ({ current, download, set }): `capgoAdapter` maps @capgo/capacitor-updater (manual mode) onto it, the tests give a fake. The plugin itself (and its rollback via
// notifyAppReady) is step 4 of the spec. Nothing here sends an identifier: the check is a plain GET. Client module (main.js calls initAppUpdate once and appUpdateTick every frame).

import { CFG } from "../core/config.js";
import { manifestVerdict, parseManifest, verifyManifest } from "./app-manifest.js";
import { isNative, nativePlugin } from "./native.js";
import { mode, ui } from "./state.js";

const SAFE_MODES = ["home", "map"];
/** the kid is somewhere a restart costs nothing: the home screen or the map, not in a level, the story, a shop, a purchase or an online room */
export const safeMoment = () => SAFE_MODES.includes(mode) && !ui.onlinePlay;

// the plugin keeps one string per bundle; the build's time rides in it ("<built>-<version>") because the plugin knows nothing else
const bundleTag = m => `${m.built}-${m.version}`;
/** @param {any} raw the bridge's CapacitorUpdater plugin: manual mode, our own server, no cloud */
export const capgoAdapter = raw => ({
  /** the running bundle { version, built }, or null for the built-in files */
  current: async () => {
    const tag = /^(\d+)-(.+)$/.exec((await raw.current())?.bundle?.version ?? "");
    return tag ? { built: Number(tag[1]), version: tag[2] } : null;
  },
  /** downloads the manifest's zip, checked against its sha256 by the plugin (a mismatch rejects); the bundle's id */
  download: async m => (await raw.download({ url: m.url, version: bundleTag(m), checksum: m.sha256 })).id,
  /** switches to the bundle and reloads the page */
  set: id => raw.set({ id })
});

/**
 * The checker. `adapter` = { current, download, set }; `versionCode()` → the installed app's code; `get(url)` → the manifest text; `flush()` writes the saves; `now()` → ms.
 * check() never throws; tick() is cheap and is called every frame.
 * @param {{ adapter: any, versionCode: () => Promise<number>, get: (url: string) => Promise<string>, flush: () => void, now?: () => number, cfg?: any }} deps
 */
export function createUpdater({ adapter, versionCode, get, flush, now = Date.now, cfg = CFG.APP_UPDATE }) {
  let last = null, busy = false, pending = null, applying = false, result = "idle";
  async function run() {
    const m = parseManifest(await get(cfg.MANIFEST_URL));
    if (!m) return "badManifest";
    if (!(await verifyManifest(m, cfg.PUBLIC_KEY))) return "badSignature";
    const verdict = manifestVerdict(m, { versionCode: await versionCode(), running: await adapter.current() });
    if (verdict !== "switch") { pending = null; return verdict; }
    if (pending?.version !== m.version) pending = { version: m.version, id: await adapter.download(m) };
    return verdict;
  }
  return {
    async check() {
      if (busy || (last !== null && now() - last < cfg.CHECK_EVERY * 1000)) return;
      busy = true; last = now();
      try { result = await run(); } catch (e) { result = "failed"; } finally { busy = false; }   // offline, a bad answer or a failed download: the next check is the next time
    },
    tick() {
      if (!pending || applying || !safeMoment()) return;
      applying = true;
      flush();
      Promise.resolve(adapter.set(pending.id)).catch(() => { applying = false; pending = null; result = "failed"; });   // the page reloads when it works
    },
    status: () => ({ result, pending: pending?.version ?? null })
  };
}

let active = null;
// called once by main.js (the game is ready) with flush = save.js flushSaves: in the app with the updater plugin, the first check now and one on every return to the app
export function initAppUpdate({ flush }) {
  const raw = nativePlugin("CapacitorUpdater"), app = nativePlugin("App");
  if (!isNative() || !raw || !app) return;
  active = createUpdater({ adapter: capgoAdapter(raw), versionCode: async () => Number((await app.getInfo()).build), get: url => fetch(url).then(r => (r.ok ? r.text() : Promise.reject(new Error("manifest")))), flush });
  active.check();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") active.check(); });
}
// called every frame by main.js: a downloaded bundle is switched to at the first safe moment
export const appUpdateTick = () => active?.tick();
