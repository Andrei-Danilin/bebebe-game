// SPEC-054 AC 5 (RR-21): the native save backend of src/client/storage.js — Capacitor's Preferences plugin behind the async storage seam, with timeouts, and the one-time move of the
// WebView's localStorage save into it. Node only: storage.js imports nothing, the plugin and the stores are fakes.
import test from "node:test";
import assert from "node:assert/strict";
import { moveSave, nativeBackend, preferencesBackend } from "../../src/client/storage.js";

// a plugin like Capacitor's: every method answers a Promise (after a tick); `dead` never answers
const fakePlugin = (store = new Map(), { dead = false, failSet = false } = {}) => {
  const answer = v => (dead ? new Promise(() => {}) : new Promise(r => setTimeout(() => r(v), 1)));
  return {
    store,
    get: ({ key }) => answer({ value: store.has(key) ? store.get(key) : null }),
    set: ({ key, value }) => (failSet ? Promise.reject(new Error("disk full")) : (store.set(key, value), answer(undefined))),
    remove: ({ key }) => (store.delete(key), answer(undefined)),
    keys: () => answer({ keys: [...store.keys()] })
  };
};
const MS = 30;

test("preferencesBackend: get / set / remove / keys through the plugin's { key, value } calls; only bebebe-* keys are listed", async () => {
  const p = fakePlugin(new Map([["bebebe-save", "A"], ["native-save-moved", "1"], ["other", "x"]]));
  const b = preferencesBackend(p, MS);
  assert.equal(await b.get("bebebe-save"), "A");
  assert.equal(await b.get("bebebe-nothing"), null, "an absent key is null");
  assert.equal(await b.set("bebebe-save", "B"), true);
  assert.equal(p.store.get("bebebe-save"), "B");
  assert.deepEqual(await b.keys(), ["bebebe-save"], "the move marker and foreign keys are not the save's keys (erase must not remove the marker)");
  assert.equal(await b.remove("bebebe-save"), true);
  assert.equal(p.store.has("bebebe-save"), false);
  assert.equal(b.sync, false, "writes are chained by the save module");
  assert.equal(b.peek("bebebe-save"), undefined, "no sync read: the two-window guard is web-only");
});

test("timeouts: a plugin that never answers is an unreadable key and a failed write; a rejecting or throwing plugin too — the seam never rejects", async () => {
  const dead = preferencesBackend(fakePlugin(new Map(), { dead: true }), MS);
  const t0 = Date.now();
  assert.equal(await dead.get("bebebe-save"), undefined);
  assert.equal(await dead.set("bebebe-save", "x"), false);
  assert.deepEqual(await dead.keys(), []);
  assert.ok(Date.now() - t0 < 2000, "each call is cut after the timeout");
  assert.equal(await preferencesBackend(fakePlugin(new Map(), { failSet: true }), MS).set("k", "v"), false);
  assert.equal(await preferencesBackend({ get() { throw new Error("no bridge"); } }, MS).get("k"), undefined);
});

test("nativeBackend: no plugin (the web, or an app without it) and a dead plugin give null (the game keeps localStorage and starts); a working one gives the backend", async () => {
  assert.equal(await nativeBackend(undefined, MS, "bebebe-probe"), null);
  assert.equal(await nativeBackend(fakePlugin(new Map(), { dead: true }), MS, "bebebe-probe"), null);
  const b = await nativeBackend(fakePlugin(new Map([["bebebe-save", "A"]])), MS, "bebebe-probe");
  assert.equal(await b.get("bebebe-save"), "A");
});

// ---------- the one-time move ----------
const KEY = "bebebe-save", MARK = "native-save-moved";
// the rank save.js gives a save: a valid one by its rev (none: 0), anything else below them all
const rank = t => {
  let s;
  try { s = JSON.parse(t); } catch (e) { return -1; }
  if (!Number.isInteger(s.version)) return -1;
  return Number.isInteger(s.rev) ? s.rev : 0;
};
const save = rev => JSON.stringify({ version: 1, progress: {}, ...(rev === undefined ? {} : { rev }) });
const stores = ({ local, native, nativeOpts, localOpts }) => {
  const lp = fakePlugin(new Map(local === undefined ? [] : [[KEY, local]]), localOpts), np = fakePlugin(new Map(native === undefined ? [] : [[KEY, native]]), nativeOpts);
  const removed = [], from = { ...preferencesBackend(lp, MS), remove: k => { removed.push(k); return lp.remove({ key: k }); } };
  return { lp, np, removed, from, to: preferencesBackend(np, MS) };
};
const run = s => moveSave({ to: s.to, from: s.from, key: KEY, mark: MARK, rank });

test("move: no localStorage save → nothing moves, the marker is set (the first native start is over)", async () => {
  const s = stores({});
  await run(s);
  assert.equal(s.np.store.has(KEY), false);
  assert.equal(s.np.store.get(MARK), "1");
});

test("move: a localStorage save and an empty backend → the save moves, the marker is set, the localStorage copy stays (nothing removed)", async () => {
  const s = stores({ local: save(3) });
  await run(s);
  assert.equal(s.np.store.get(KEY), save(3));
  assert.equal(s.np.store.get(MARK), "1");
  assert.equal(s.lp.store.get(KEY), save(3));
  assert.deepEqual(s.removed, []);
});

test("move: both have a save → the newer rev is kept; the same rev or an older local one never overwrites the backend's; a broken local save never does", async () => {
  for (const [local, native, winner] of [[save(5), save(2), save(5)], [save(2), save(5), save(5)], [save(4), save(4), save(4)], [save(), save(), save()], ["{broken", save(1), save(1)], [save(1), "{broken", save(1)]]) {
    const s = stores({ local, native });
    await run(s);
    assert.equal(s.np.store.get(KEY), winner, `local ${local.slice(0, 40)} vs backend ${native.slice(0, 40)}`);
    assert.equal(s.np.store.get(MARK), "1");
    assert.equal(s.lp.store.get(KEY), local, "the localStorage text is never changed");
  }
  const same = stores({ local: save(4), native: save(4) });
  const text = same.np.store.get(KEY);
  await run(same);
  assert.equal(same.np.store.get(KEY), text);
});

test("move: a failed move leaves both stores untouched and no marker (the next start tries again): a failed write, an unreadable backend, an unreadable localStorage", async () => {
  const failed = stores({ local: save(3), nativeOpts: { failSet: true } });
  await run(failed);
  assert.equal(failed.np.store.has(KEY), false);
  assert.equal(failed.np.store.has(MARK), false);
  assert.equal(failed.lp.store.get(KEY), save(3));
  const noBackend = stores({ local: save(3), nativeOpts: { dead: true } });
  await run(noBackend);
  assert.equal(noBackend.np.store.size, 0);
  const noLocal = stores({ local: save(3), localOpts: { dead: true } });
  await run(noLocal);
  assert.equal(noLocal.np.store.size, 0, "an unreadable localStorage is not 'no save': nothing is marked");
});

test("move: a second start does nothing — even when the localStorage save changed or the backend lost its save in the meantime", async () => {
  const s = stores({ local: save(3) });
  await run(s);
  s.lp.store.set(KEY, save(9));
  s.np.store.delete(KEY);   // "Erase all data": the keys are gone, the marker is not (it is not a bebebe-* key)
  await run(s);
  assert.equal(s.np.store.has(KEY), false, "an erased save is not brought back from the old localStorage copy");
  assert.equal(s.np.store.get(MARK), "1");
  assert.deepEqual(s.removed, []);
});
