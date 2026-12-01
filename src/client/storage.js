// SPEC-025 AC 3b: the storage backends of the save module (save.js) — the only code in src/ that touches localStorage.
// A backend is { get(key), set(key, value), remove(key), keys(), sync, peek(key) } and every method but peek returns a Promise that never rejects:
// get → the stored text, null when the key is absent, undefined when it could not be read; set / remove → true when it worked;
// keys → the stored bebebe-* keys; peek (SPEC-071) is get without the Promise: the stored text now, sync, localStorage only (a wrapped
// backend answers undefined, so the two-window guard of save.js is web-only, the app's included: it has one window). Writes are applied in call order: a `sync` backend does
// each write inside the call (the save module calls it directly), any other backend gets its writes chained by the save module (each
// set after the previous one answered). The default backend is localStorage: synchronous (a flush on hide is complete before the page
// can be killed), every error caught (no storage, private mode, quota: set → false). The native backend (SPEC-054: Capacitor Preferences, `nativeBackend` below) is chosen by save.js `useNativeStorage`.
// Client module.

const ok = v => Promise.resolve(v);
export const localBackend = {
  sync: true,
  get(key) { try { return ok(localStorage.getItem(key)); } catch (e) { return ok(undefined); } },
  set(key, value) { try { localStorage.setItem(key, value); return ok(true); } catch (e) { return ok(false); } },
  remove(key) { try { localStorage.removeItem(key); return ok(true); } catch (e) { return ok(false); } },
  keys() { try { return ok(Object.keys(localStorage).filter(k => k.startsWith("bebebe-"))); } catch (e) { return ok([]); } },
  // a write is done inside its call, so the compare before it must be too (null: absent, undefined: unreadable)
  peek(key) { try { return localStorage.getItem(key); } catch (e) { return undefined; } }
};
// a backend from elsewhere (the tests' window.__bbSaveBackend: an async in-memory store) — every method wrapped, so a throw or a
// rejection is a failed read (undefined) or write (false) like the default backend's; not sync unless it says so
export function wrapBackend(b) {
  const safe = (fn, fail) => (...a) => { try { return Promise.resolve(fn(...a)).catch(() => fail); } catch (e) { return ok(fail); } };
  return {
    sync: b.sync === true,
    get: safe(k => Promise.resolve(b.get(k)).then(v => (typeof v === "string" ? v : v === null || v === undefined ? null : undefined)), undefined),
    set: safe((k, v) => Promise.resolve(b.set(k, v)).then(r => r !== false), false),
    remove: safe(k => Promise.resolve(b.remove(k)).then(r => r !== false), false),
    keys: safe(() => (typeof b.keys === "function" ? b.keys() : []), []),
    peek: () => undefined
  };
}

// SPEC-054 AC 5 (RR-21): Capacitor's Preferences plugin (Android SharedPreferences "CapacitorStorage", which Auto Backup carries to a new phone) as a backend.
// `plugin` is Capacitor.Plugins.Preferences: get({ key }) → { value }, set({ key, value }), remove({ key }), keys() → { keys }. Every call is cut after `ms`, so a plugin
// that never answers is a failed read or write (wrapBackend turns the rejection into undefined / false), never a stuck start. `sync`: each call posts its write to the bridge at once, inside
// the call, and the bridge keeps the order of its calls — so a flush on hide has handed every write over before the page can be killed, and the save module never chains them. No peek.
export function nativeBackend(plugin, ms) {
  const within = p => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("native storage: no answer")), ms);
    Promise.resolve(p).then(resolve, reject).finally(() => clearTimeout(t));
  });
  return wrapBackend({
    sync: true,
    get: key => within(plugin.get({ key })).then(r => r.value),
    set: (key, value) => within(plugin.set({ key, value })),
    remove: key => within(plugin.remove({ key })),
    keys: () => within(plugin.keys()).then(r => r.keys.filter(k => k.startsWith("bebebe-")))   // the move marker is no bebebe-* key: "Erase all data" does not remove it
  });
}
// the backend of a plugin that does not answer: every read is unreadable and every write fails at once (no waiting), so the save module's probe fails and the game plays from memory (saveOff + the noSave note)
export const silentBackend = { sync: true, get: () => ok(undefined), set: () => ok(false), remove: () => ok(false), keys: () => ok([]), peek: () => undefined };
// The one-time move of the localStorage save `key` of the WebView into the native backend `to`, behind the marker `mark` (written in `to`). Idempotent: with the marker nothing happens.
// The save moves when `to` has none, or when `rank(local)` is higher than `rank(have)` (save.js: the rev); a save that is not newer never overwrites. `to` is then read back: when it holds the
// save that counts (valid, and the moved one or the better one it had) the marker is written and the WebView's copy is gone — every `key*` of `from` (the copies too), so a later fallback or an
// erase can never bring an old save back. A read or write that fails, or a read-back that differs, ends the move with nothing removed and no marker (the next start tries again). → true when the marker was written
export async function moveSave({ to, from, key, mark, rank }) {
  if ((await to.get(mark)) !== null) return false;       // moved before — or the marker could not be read: not now
  const local = await from.get(key);
  if (local === undefined) return false;
  const held = await keepBest({ to, key, local, rank });
  if (held === undefined || !(await to.set(mark, "1"))) return false;
  if (held !== null) await Promise.all((await from.keys()).filter(k => k.startsWith(key)).map(k => from.remove(k)));
  return true;
}
// `local` goes into `to` when `to` has no save or a lower-ranked one. → the text `to` holds that counts (null: neither side has a save), or undefined when a read, the write or the read-back failed (or `to` holds only a broken text)
async function keepBest({ to, key, local, rank }) {
  const have = local === null ? null : await to.get(key);
  if (have === undefined) return undefined;
  const newer = local !== null && (have === null || rank(local) > rank(have));
  if (newer && !(await to.set(key, local))) return undefined;
  const held = newer ? local : have;
  return held !== null && ((await to.get(key)) !== held || rank(held) < 0) ? undefined : held;
}
