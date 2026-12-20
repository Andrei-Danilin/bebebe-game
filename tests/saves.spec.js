// SPEC-025 phase 2: saves a child can't lose.
// - AC 3: one key bebebe-save { version, progress, outfits, names, lang, migrated, … }; the old keys migrate once (fingerprints in
//   the record), are never written again, and an old key written after the migration (an old tab) is merged again; a save from a
//   newer version keeps every field it had; unknown fields, worlds and ids are kept.
// - AC 3b: storage only through a backend of Promises (window.__bbSaveBackend in the tests); `await loadSave()` before the first
//   level; a queue (the last write per key) flushed on hide / pagehide.
// - AC 3c: outfits stored by item id; AC 3d: the schema (types and ranges) of every field.
// - AC 4 / 4b: backups, the broken copy, recovery and its notes; storage that cannot be written.
// - AC 5: navigator.storage.persist() once, never where it prompts (Firefox).
const fs = require("fs");
const path = require("path");
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { openGame, reloadGame, storedSave, putOldSave, spyWrites, softly, codeOf, deep } = require("./helpers");

const SAVES_DIR = path.join(__dirname, "fixtures", "saves");
const fixture = n => JSON.parse(fs.readFileSync(path.join(SAVES_DIR, n + ".json"), "utf8"));
const asStored = keys => Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]));
// storage holds exactly these keys (and the tests' own flag), as a device would; the caller reloads
const putStorage = (page, keys) => page.evaluate(k => {
  localStorage.clear(); localStorage.setItem("bb-test-init", "1");
  for (const [n, v] of Object.entries(k)) localStorage.setItem(n, v);
}, asStored(keys));
const rawKey = (page, k) => page.evaluate(n => localStorage.getItem(n), k);
// a level won the quick way (the economy's own win path): world w, level n
const winLevel = (page, w, n) => page.evaluate(([w2, n2]) => { const b = window.__bb; b.world = w2; b.level = n2; b.startGame(1); b.giveReward(true); b.mode = "home"; }, [w, n]);

// ---------- AC 3: migration, fingerprints, stale tabs, newer versions ----------
test("every save fixture starts the game; the old keys are never written; bebebe-save carries their fingerprints", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page, { sim: true });
  const soft = softly();
  for (const f of fs.readdirSync(SAVES_DIR).filter(x => x.endsWith(".json"))) {
    const keys = asStored(fixture(f.slice(0, -5)).keys);
    await putStorage(page, keys);
    await reloadGame(page);
    const after = await page.evaluate(k => Object.fromEntries(Object.keys(k).map(n => [n, localStorage.getItem(n)])), keys);
    for (const [k, v] of Object.entries(keys).filter(([n]) => !n.startsWith("bebebe-save"))) soft(after[k], `${f}: ${k} unchanged`).toBe(v);
    const s = await storedSave(page);
    soft(s && typeof s.version, `${f}: bebebe-save written`).toBe("number");
    if (!("bebebe-save" in keys)) {
      const want = await page.evaluate(k => Object.fromEntries(window.__bb.save.OLD_KEYS.map(n => [n, window.__bb.save.fingerprint(k[n] ?? null)])), keys);
      soft(s.migrated, `${f}: the fingerprint of every old key`).toEqual(want);
    }
  }
  soft.done();
  expect(errors).toEqual([]);
});

test("an old tab writes bebebe-progress after the migration: merged once (best stars, higher unlocked, owned joined), coins stay", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const f = fixture("current");
  await putStorage(page, f.keys);
  await reloadGame(page);
  const p0 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__bb.progress)));
  // the old tab: one more star on Park 3, the Field further on, a hat bought there — and its own (stale) coins and stock
  const old = JSON.parse(JSON.stringify(f.keys["bebebe-progress"]));
  old.worlds.park.stars["3"] = 2; old.worlds.park.won["3"] = true; old.worlds.field.unlocked = 6; old.worlds.park.stars["1"] = 1;
  old.owned.hats = [...old.owned.hats, "crown"]; old.coins = 9999; old.inv.kisses = 50; old.seen.ending = true;
  await page.evaluate(v => { localStorage.setItem("bebebe-progress", v); }, JSON.stringify(old));
  await reloadGame(page);
  const p1 = await page.evaluate(() => JSON.parse(JSON.stringify(window.__bb.progress)));
  expect(p1.worlds.park.stars, "the best stars of each level").toEqual({ ...p0.worlds.park.stars, 3: 2 });
  expect(p1.worlds.field.unlocked, "the higher unlocked").toBe(6);
  expect(p1.owned.hats, "owned items joined").toContain("crown");
  expect(p1.seen.ending, "seen scenes joined").toBe(true);
  expect([p1.coins, p1.inv.kisses], "coins and stock from bebebe-save (Claude's choice)").toEqual([p0.coins, p0.inv.kisses]);
  expect(await rawKey(page, "bebebe-progress"), "the old key itself untouched").toBe(JSON.stringify(old));
  const s = await storedSave(page);
  expect(s.migrated["bebebe-progress"], "the new fingerprint is stored").toBe(await page.evaluate(v => window.__bb.save.fingerprint(v), JSON.stringify(old)));
  expect(await rawKey(page, "bebebe-save-before-migration"), "a snapshot before the merge").not.toBeNull();
  // merged once: the next start changes nothing
  await reloadGame(page);
  expect(await page.evaluate(() => JSON.parse(JSON.stringify(window.__bb.progress)))).toEqual(p1);
  expect(errors).toEqual([]);
});

test("a save from a newer version: played, saved, reloaded — nothing lost but the new result, the changed field byte-for-byte", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const f = fixture("future-version"), orig = f.keys["bebebe-save"];
  await putStorage(page, f.keys);
  await reloadGame(page);
  const loaded = await page.evaluate(() => ({ p: JSON.parse(JSON.stringify(window.__bb.progress)), lang: window.__bb.lang, names: window.__bb.names, o: window.__bb.outfits.saved, W: window.__bb.wardrobe() }));
  expect(loaded.lang).toBe("es");
  expect(loaded.p.equip, "the changed shape: the default in memory").toEqual(["none", "none"]);
  expect(loaded.W.hat[loaded.o.p1.hat].id).toBe("crown");
  expect(loaded.p.worlds.park.unlocked, "unlocked 25 of a newer version: 20 here").toBe(20);
  await winLevel(page, "park", 3);
  await reloadGame(page);
  const s = await storedSave(page);
  expect(s.version, "written back with its own version").toBe(4);
  expect(JSON.stringify(s.progress.equip), "the changed-shape field byte-for-byte").toBe(JSON.stringify(orig.progress.equip));
  expect(s.progress.worlds.park.won["3"], "the new result").toBe(true);
  const keep = softly();
  keep(s.pets, "an extra top-level field").toEqual(["cat"]);
  keep(s.progress.gems, "an extra progress field").toBe(7);
  keep(s.progress.worlds.moon, "an extra world").toEqual(orig.progress.worlds.moon);
  keep(s.progress.worlds.park.best, "an extra field of a known world").toEqual({ 1: 41 });
  keep([s.progress.worlds.park.unlocked, s.progress.worlds.park.stars["25"], s.progress.worlds.park.won["25"]], "a level past this build's last (review fix)").toEqual([25, 2, true]);
  keep(s.progress.owned.hats, "an unknown hat id").toEqual(["crown", "jetpack"]);
  keep(s.progress.owned.shoes, "an unknown owned list").toEqual(["boots"]);
  keep(s.progress.inv.rockets, "an unknown stock key").toBe(3);
  keep(s.progress.upgrades.jump, "an unknown upgrade").toBe(2);
  keep(s.progress.seen.boss_moon, "an unknown scene").toBe(true);
  keep(s.outfits.p2.hat, "an unknown outfit id still worn").toBe("jetpack");
  keep(s.progress.coins, "coins (plus the win)").toBeGreaterThan(orig.progress.coins);
  keep.done();
  expect(errors).toEqual([]);
});

// ---------- AC 3b: the backend seam, the queue ----------
// an async in-memory backend with a delay: the store is a plain object kept in sessionStorage (it survives a reload); every
// answer comes after a delay, as a native bridge would answer
function memoryBackend() {
  const store = () => JSON.parse(sessionStorage.getItem("mem-store") || "{}"), put = o => sessionStorage.setItem("mem-store", JSON.stringify(o));
  const later = v => new Promise(r => setTimeout(() => r(v), 30));
  window.__bbSaveBackend = {
    get: k => later(k in store() ? store()[k] : null),
    set: (k, v) => { const o = store(); o[k] = v; put(o); return later(true); },
    remove: k => { const o = store(); delete o[k]; put(o); return later(true); },
    keys: () => later(Object.keys(store()).filter(k => k.startsWith("bebebe-")))
  };
}
test("an async in-memory backend: play a level, buy an item, reload — all kept; nothing in localStorage", async ({ page }) => {
  await page.addInitScript(memoryBackend);
  const errors = await openGame(page, { sim: true });
  await winLevel(page, "park", 1);
  const k0 = await page.evaluate(() => { const b = window.__bb, k = b.progress.inv.kisses; b.progress.coins += 200; b.buyKisses(); return k; });
  expect(await page.evaluate(() => window.__bb.progress.inv.kisses), "bought").toBeGreaterThan(k0);
  const before = await page.evaluate(() => ({ won: window.__bb.progress.worlds.park.won["1"], coins: window.__bb.progress.coins, kisses: window.__bb.progress.inv.kisses }));
  await page.waitForTimeout(200);                                  // the backend's answers
  await reloadGame(page);
  const after = await page.evaluate(() => ({ won: window.__bb.progress.worlds.park.won["1"], coins: window.__bb.progress.coins, kisses: window.__bb.progress.inv.kisses }));
  expect(after).toEqual(before);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-save"))), "nothing in localStorage").toEqual([]);
  expect(errors).toEqual([]);
});

test("a write queued just before pagehide is in storage after the event", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const r = await page.evaluate(() => {
    const b = window.__bb, coins = () => JSON.parse(localStorage.getItem("bebebe-save")).progress.coins;
    b.save.flush();
    b.progress.coins = 4321; b.save.queue();
    const queued = [b.save.info.pending, coins()];                  // queued, not written yet
    window.dispatchEvent(new PageTransitionEvent("pagehide", { persisted: false }));
    return { queued, after: coins(), pending: b.save.info.pending };
  });
  expect(r.queued[0], "one write waits").toBe(1);
  expect(r.queued[1]).not.toBe(4321);
  expect([r.after, r.pending], "written by the pagehide flush").toEqual([4321, 0]);
  expect(errors).toEqual([]);
});

// ---------- AC 3c: outfits by id ----------
test("outfits are stored by id: reordering a list in a test build does not change a loaded outfit", async ({ page }) => {
  // the test build: the hat list with the crown moved to the front (the module is served changed)
  await page.route(/\/src\/core\/wardrobe\.js(\?.*)?$/, async route => {
    const res = await route.fetch(), src = await res.text();
    const line = src.match(/^.*id: "crown".*\r?\n/m)[0];
    const moved = src.replace(line, "").replace(/export const HATS = \[\r?\n/, m => m + line);
    await route.fulfill({ response: res, body: moved });
  });
  const errors = await openGame(page, { sim: true });
  expect(await page.evaluate(() => window.__bb.wardrobe().hat[0].id), "the list is reordered").toBe("crown");
  await putStorage(page, { "bebebe-save": { version: 1, progress: { owned: { hats: ["crown", "glasses"], jackets: ["cape"], pants: [], big: ["robot"] } },
    outfits: { p1: { hair: "ginger", hat: "crown", jacket: "cape", pants: "red" }, p2: { hair: "bun", hat: "glasses", jacket: "tshirt", pants: "nope" }, big: "robot" } } });
  await reloadGame(page);
  const r = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe(), o = b.outfits.saved, H = ["brown", "blonde", "black", "ginger", "bun", "bald", "pink", "bluepunk"];
    const ids = pk => ({ hair: H[o[pk].hair], hat: W.hat[o[pk].hat].id, jacket: W.jacket[o[pk].jacket].id, pants: W.pants[o[pk].pants].id });
    return { p1: ids("p1"), p2: ids("p2"), big: W.big[o.big].id };
  });
  expect(r.p1).toEqual({ hair: "ginger", hat: "crown", jacket: "cape", pants: "red" });
  expect(r.p2, "an unknown id → that slot's default (shorts)").toEqual({ hair: "bun", hat: "glasses", jacket: "tshirt", pants: "shorts" });
  expect(r.big).toBe("robot");
  expect(errors).toEqual([]);
});

// ---------- AC 3d: the schema of every field ----------
test("the schema: every broken field is defaulted (types and ranges), unknown ids kept in the save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const r = await page.evaluate(() => {
    const b = window.__bb, C = b.CFG, L = s => JSON.parse(JSON.stringify(b.loadProgress(s))), fresh = L(null);
    return {
      max: [C.SAVE_MAX_COINS, C.SAVE_MAX_CHARGES], fresh,
      coins: [L({ coins: -5 }).coins, L({ coins: "lots" }).coins, L({ coins: 2e9 }).coins, L({ coins: 12.7 }).coins, L({ coins: 40 }).coins],
      inv: L({ inv: { mittens: 99999, mega: "x", kisses: 2.7, rescues: -1 } }).inv, invJunk: L({ inv: "junk" }).inv,
      equip: [L({ equip: ["mittens", "rocket"] }).equip, L({ equip: "mega" }).equip, L({ equip: ["mega"] }).equip, L({ equip: ["none", "mega"] }).equip],
      owned: L({ owned: { hats: ["crown", "zzz", 5, "cap"], jackets: "junk" } }).owned,
      seen: L({ seen: "oops" }).seen, worlds: L({ worlds: "junk" }).worlds, upgrades: L({ upgrades: [1, 2] }).upgrades, last: L({ lastWorld: 7 }).lastWorld,
      root: [L([1, 2]), L("text"), L(7)]
    };
  });
  const soft = softly();
  soft(r.max).toEqual([1000000, 9999]);
  soft(r.coins, "coins: whole 0…SAVE_MAX_COINS").toEqual([0, 0, 1000000, 12, 40]);
  soft(r.inv, "inv: whole 0…SAVE_MAX_CHARGES").toEqual({ mittens: 9999, mega: 0, kisses: 2, rescues: 0 });
  soft(r.invJunk).toEqual(r.fresh.inv);
  soft(r.equip, "equip: two of none / glove ids").toEqual([["mittens", "none"], ["none", "none"], ["mega", "none"], ["none", "mega"]]);
  soft(r.owned, "owned: known paid ids").toEqual({ hats: ["crown"], jackets: [], pants: [], big: [], extra: [], dadExtra: [] });
  soft(r.seen).toEqual(r.fresh.seen);
  soft(r.worlds).toEqual(r.fresh.worlds);
  soft(r.upgrades).toEqual(r.fresh.upgrades);
  soft(r.last).toBe("park");
  for (const x of r.root) soft(x, "the root must be a plain object").toEqual(r.fresh);
  soft.done();
  // through a real start: the broken fields defaulted in the game, the unknown hat id kept in the save it writes
  await putStorage(page, { "bebebe-save": { version: 1, progress: { coins: "lots", inv: { mittens: -2, mega: 3 }, equip: ["mega", 7], owned: { hats: ["crown", "zzz"] } } } });
  await reloadGame(page);
  const p = await page.evaluate(() => JSON.parse(JSON.stringify(window.__bb.progress)));
  expect([p.coins, p.inv.mittens, p.inv.mega, p.equip, p.owned.hats]).toEqual([0, 0, 3, ["mega", "none"], ["crown"]]);
  await page.evaluate(() => { window.__bb.progress.coins = 5; window.__bb.save.queue(); });
  expect((await storedSave(page)).progress.owned.hats, "an unknown id is kept (a newer version's item)").toEqual(["crown", "zzz"]);
  expect(errors).toEqual([]);
});

// ---------- AC 4: copies, the broken save, recovery ----------
const goodSave = coins => ({ version: 1, progress: { coins, worlds: { park: { unlocked: 3, stars: { 1: 2 }, won: { 1: true } } } }, lang: "en" });
const copy = (save, at = Date.now()) => JSON.stringify({ at, save });
test("a broken save loads the newest valid copy (truncated JSON, wrong types, empty) or starts fresh — never a crash", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const cases = [
    ["truncated JSON, a backup", { "bebebe-save": "{\"version\":1,\"progress\":{\"coins\":5", "bebebe-save-backup": copy(goodSave(77)) }, 77, "saveRecovered", "backup"],
    ["wrong types, nothing else", { "bebebe-save": JSON.stringify({ version: "one", progress: [1, 2] }) }, 0, "freshStart", "fresh"],
    ["empty, a session copy", { "bebebe-save": "", "bebebe-save-session": copy(goodSave(31)) }, 31, "saveRecovered", "session"],
    ["not an object, a snapshot", { "bebebe-save": "[1,2,3]", "bebebe-save-before-reset": copy(goodSave(12), 1000), "bebebe-save-before-import": copy(goodSave(13), 2000) }, 13, "saveRecovered", "import"]
  ];
  const soft = softly();
  for (const [name, keys, coins, note, from] of cases) {
    await putStorage(page, keys);
    await reloadGame(page);
    const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, info: window.__bb.save.info, broken: localStorage.getItem("bebebe-save-broken") }));
    soft(r.coins, `${name}: coins`).toBe(coins);
    soft(r.info.notes, `${name}: the note`).toEqual([note]);
    soft(r.info.recovered, `${name}: from`).toBe(from);
    soft(r.broken, `${name}: the broken save kept unchanged`).toBe(keys["bebebe-save"]);
    soft((await storedSave(page)).version, `${name}: a valid save written`).toBe(3);
  }
  soft.done();
  // a broken copy already kept is not overwritten by a later failure
  await putStorage(page, { "bebebe-save": "{oops", "bebebe-save-broken": "{the first" });
  await reloadGame(page);
  expect(await rawKey(page, "bebebe-save-broken")).toBe("{the first");
  expect(errors).toEqual([]);
});

test("a truncated save wearing paid clothes: its raw text stays in bebebe-save-broken after the start and the first coin; no gifts", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const W = await page.evaluate(() => window.__bb.wardrobe());
  const crown = W.hat.findIndex(q => q.id === "crown");
  // the broken save, and the old keys of the same device: a save without owned wearing the crown (a real migration would give it)
  const broken = JSON.stringify({ version: 1, progress: { coins: 40 }, outfits: { p1: { hat: "crown" }, p2: {}, big: "robot" } }).slice(0, -9);
  await putStorage(page, { "bebebe-save": broken, "bebebe-progress": { coins: 40, worlds: {} }, "bebebe-outfits": { p1: { hair: 0, hat: crown, jacket: 0, pants: 0 }, p2: { hair: 1, hat: 4, jacket: 1, pants: 3 }, big: 2, v: 2 } });
  await reloadGame(page);
  const r = await page.evaluate(() => ({ owned: window.__bb.progress.owned, hat: window.__bb.outfits.saved.p1.hat, info: window.__bb.save.info }));
  expect(r.owned, "no adoptWorn after a failed load").toEqual({ hats: [], jackets: [], pants: [], big: [], extra: [], dadExtra: [] });
  expect(r.hat, "the crown is not owned: the slot's default").not.toBe(crown);
  expect(r.info.recovered).toBe("old");
  expect(await rawKey(page, "bebebe-save-broken"), "after the start").toBe(broken);
  await page.evaluate(() => { window.__bb.progress.coins += 1; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect(await rawKey(page, "bebebe-save-broken"), "after the first coin").toBe(broken);
  expect(errors).toEqual([]);
});

test("every write keeps the previous save as bebebe-save-backup; the session copy rotates at most once a day", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  // two writes, each confirmed by storage before the next (a stored text becomes the backup only once storage said it is stored)
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 10; b.save.queue(); b.save.flush(); });
  const r = await page.evaluate(() => {
    const b = window.__bb, get = k => JSON.parse(localStorage.getItem(k));
    b.progress.coins = 20; b.save.queue(); b.save.flush();
    return { save: get("bebebe-save").progress.coins, backup: get("bebebe-save-backup").save.progress.coins, days: b.CFG.SAVE_SESSION_DAYS };
  });
  expect(r).toEqual({ save: 20, backup: 10, days: 1 });
  // a session copy from an earlier day is replaced by the save as loaded; one from today is kept
  const yesterday = Date.now() - 2 * 86400000;
  await putStorage(page, { "bebebe-save": goodSave(55), "bebebe-save-session": copy(goodSave(5), yesterday) });
  await reloadGame(page);
  const s1 = JSON.parse(await rawKey(page, "bebebe-save-session"));
  expect([s1.save.progress.coins, s1.at > yesterday]).toEqual([55, true]);
  await page.evaluate(() => { window.__bb.progress.coins = 99; window.__bb.save.queue(); });
  await reloadGame(page);
  expect(JSON.parse(await rawKey(page, "bebebe-save-session")).save.progress.coins, "rotated at most once a day").toBe(55);
  expect(errors).toEqual([]);
});

test("a broken save shows the note once, in the menus", async ({ page }) => {
  const errors = await openGame(page);
  await putStorage(page, { "bebebe-save": "{broken", "bebebe-save-backup": copy(goodSave(8)) });
  await reloadGame(page);
  await page.waitForFunction(() => !!document.getElementById("save-note"), null, { timeout: 30_000 });
  expect(await page.evaluate(() => [document.getElementById("save-note").textContent, window.__bb.save.info.shown, window.__bb.mode])).toEqual(["We fixed your save from a backup", ["saveRecovered"], "home"]);
  expect(errors).toEqual([]);
});

// ---------- AC 4b: storage that cannot be written ----------
test("localStorage access throws: the game opens, a level can be won, noSave shows once; no error card", async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(window, "localStorage", { configurable: true, get() { throw new DOMException("denied", "SecurityError"); } }); });
  const errors = await openGame(page);
  await winLevel(page, "park", 1);
  expect(await page.evaluate(() => [window.__bb.progress.worlds.park.won["1"], window.__bb.save.info.noSave])).toEqual([true, true]);
  await page.waitForFunction(() => !!document.getElementById("save-note"), null, { timeout: 30_000 });
  expect(await page.evaluate(() => [document.getElementById("save-note").dataset.note, !!document.getElementById("oops"), window.__bb.errorLog.length])).toEqual(["noSave", false, 0]);
  expect(errors).toEqual([]);
});

test("setItem throws QuotaExceededError mid-game: no error, the game goes on from memory, noSave shows", async ({ page }) => {
  const errors = await openGame(page);
  await page.waitForFunction(() => window.__bb.artInfo.done && !document.getElementById("loading"));
  expect(await page.evaluate(() => window.__bb.save.info.noSave)).toBe(false);
  await page.evaluate(() => { Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError"); }; });
  await winLevel(page, "park", 1);
  await page.waitForFunction(() => !!document.getElementById("save-note"), null, { timeout: 30_000 });
  expect(await page.evaluate(() => [window.__bb.progress.worlds.park.won["1"], window.__bb.save.info.noSave, document.getElementById("save-note").textContent, !!document.getElementById("oops")]))
    .toEqual([true, true, "This device isn't keeping progress", false]);
  expect(errors).toEqual([]);
});

// ---------- AC 5: persistent storage ----------
// navigator.storage stubbed: persisted() answers `already`; persist() calls are counted (in sessionStorage: they survive a reload)
function stubPersist(already) {
  const n = () => Number(sessionStorage.getItem("persist-calls") || 0);
  Object.defineProperty(navigator.storage, "persisted", { configurable: true, value: () => Promise.resolve(already) });
  Object.defineProperty(navigator.storage, "persist", { configurable: true, value: () => { sessionStorage.setItem("persist-calls", String(n() + 1)); return Promise.resolve(true); } });
}
const persistCalls = page => page.evaluate(() => Number(sessionStorage.getItem("persist-calls") || 0));
test("persist() is asked once, the answer kept in the save; never where persisted() is already true", async ({ page }) => {
  await page.addInitScript(stubPersist, false);
  const errors = await openGame(page, { sim: true });
  await page.waitForFunction(() => window.__bb.save.info.persist !== null);
  expect([await persistCalls(page), (await storedSave(page)).persist]).toEqual([1, { asked: true, granted: true }]);
  await reloadGame(page);
  expect(await persistCalls(page), "asked once").toBe(1);
  expect(errors).toEqual([]);
});
test("persist() already true: kept without asking", async ({ page }) => {
  await page.addInitScript(stubPersist, true);
  await openGame(page, { sim: true });
  await page.waitForFunction(() => window.__bb.save.info.persist !== null);
  expect([await persistCalls(page), (await storedSave(page)).persist]).toEqual([0, { asked: true, granted: true }]);
});
test.describe("Firefox", () => {
  test.use({ userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0" });
  test("persist() is skipped in Firefox (it shows a permission doorhanger)", async ({ page }) => {
    await page.addInitScript(stubPersist, false);
    const errors = await openGame(page, { sim: true });
    await page.waitForTimeout(300);
    expect([await persistCalls(page), await page.evaluate(() => window.__bb.save.info.persist)]).toEqual([0, null]);
    expect(await page.evaluate(() => ["Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36",
      "Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0"].map(ua => window.__bb.save.promptsForPersist(ua)))).toEqual([false, true]);
    expect(errors).toEqual([]);
  });
});

// ---------- review fixes ----------
// storage nearly full: a new key (the probe) is refused, replacing an existing key would work — the session plays from memory
// and never writes the save, so the real save and its backup survive
test("a failed probe never overwrites the real save: play from memory, the old progress intact after a reload", async ({ page }) => {
  await page.addInitScript(() => {
    if (sessionStorage.getItem("almost-full") !== "1") return;
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (this.getItem(k) === null) throw new DOMException("full", "QuotaExceededError"); return set.call(this, k, v); };
  });
  const errors = await openGame(page, { sim: true });
  await winLevel(page, "park", 1);
  await winLevel(page, "park", 2);
  const before = { save: await rawKey(page, "bebebe-save"), backup: await rawKey(page, "bebebe-save-backup") };
  await page.evaluate(() => sessionStorage.setItem("almost-full", "1"));
  await reloadGame(page);
  const r = await page.evaluate(() => ({ won: window.__bb.progress.worlds.park.won, info: window.__bb.save.info }));
  expect(r.won, "the stored progress was read").toEqual({ 1: true, 2: true });
  expect([r.info.noSave, r.info.saveOff, r.info.notes]).toEqual([true, true, ["noSave"]]);
  await winLevel(page, "park", 3);                                  // played from memory
  await page.evaluate(() => { window.__bb.save.queue(); window.__bb.save.flush(); });
  expect({ save: await rawKey(page, "bebebe-save"), backup: await rawKey(page, "bebebe-save-backup") }, "nothing of the save written").toEqual(before);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.worlds.park.won), "the old progress intact").toEqual({ 1: true, 2: true });
  expect(errors).toEqual([]);
});

// an async backend whose answers come back in a different order: the writes are still applied in call order
test("writes reach an async backend in call order", async ({ page }) => {
  await page.addInitScript(() => {
    const store = {}, log = [];
    let n = 0;
    window.__setLog = log;
    window.__bbSaveBackend = {
      get: k => Promise.resolve(k in store ? store[k] : null),
      set: (k, v) => new Promise(r => setTimeout(() => { store[k] = v; if (k === "bebebe-save") log.push(JSON.parse(v).progress.coins); r(true); }, (n++ % 2) ? 5 : 40)),
      remove: k => { delete store[k]; return Promise.resolve(true); },
      keys: () => Promise.resolve(Object.keys(store))
    };
  });
  const errors = await openGame(page, { sim: true });
  const log = await page.evaluate(async () => {
    const b = window.__bb;
    await new Promise(r => setTimeout(r, 300));                      // the start's own writes answered
    window.__setLog.length = 0;
    for (const c of [11, 22, 33, 44]) { b.progress.coins = c; b.save.queue(); b.save.flush(); }
    await new Promise(r => setTimeout(r, 400));
    return window.__setLog;
  });
  expect(log).toEqual([11, 22, 33, 44]);
  expect(errors).toEqual([]);
});

// SPEC-107 (B1): the settle answers for every write of the flush, not for the last one — a native bridge answers in any order
test("savesSettled waits for every write and says false when one was not stored, whatever the last one answered", async ({ page }) => {
  await page.addInitScript(() => {
    const store = {};
    window.__failMain = false;
    window.__bbSaveBackend = {
      sync: true,
      get: k => Promise.resolve(k in store ? store[k] : null),
      set: (k, v) => new Promise(r => setTimeout(() => { const bad = window.__failMain && k === "bebebe-save"; if (!bad) store[k] = v; r(!bad); }, k === "bebebe-save" ? 60 : 5)),
      remove: k => { delete store[k]; return Promise.resolve(true); },
      keys: () => Promise.resolve(Object.keys(store))
    };
  });
  const errors = await openGame(page, { sim: true });
  const r = await page.evaluate(async () => {
    const b = window.__bb;
    await new Promise(x => setTimeout(x, 300));
    const ok = await b.save.settled();
    window.__failMain = true;
    b.progress.coins += 1; b.save.queue(); b.save.flush();
    b.reportError(new Error("another key, answered at once"));
    const t0 = performance.now(), bad = await b.save.settled();
    return { ok, bad, waited: performance.now() - t0 };
  });
  expect(r.ok, "all stored").toBe(true);
  expect(r.bad, "the main key was not stored").toBe(false);
  expect(r.waited, "it waited for the slow main write").toBeGreaterThan(30);
  void errors;
});

// a sync backend whose writes of the main key follow window.__plan once the test sets it: [delay ms, stored] per call (else 5 ms, stored); window.__stored = what it holds
const planBackend = page => page.addInitScript(() => {
  const store = {};
  window.__stored = store; window.__plan = [];
  window.__bbSaveBackend = {
    sync: true,
    get: k => Promise.resolve(k in store ? store[k] : null),
    set: (k, v) => new Promise(r => { const [ms, ok] = (k === "bebebe-save" && window.__plan.shift()) || [5, true]; setTimeout(() => { if (ok) store[k] = v; r(ok); }, ms); }),
    remove: k => { delete store[k]; return Promise.resolve(true); },
    keys: () => Promise.resolve(Object.keys(store))
  };
});

test("savesSettled: the newest write of the main key decides, an older one answering last does not clear a failure", async ({ page }) => {
  // the first write stores slowly, the second fails quickly, every later one fails too: after both answered, the save is not stored
  await planBackend(page);
  await openGame(page, { sim: true });
  const r = await page.evaluate(async () => {
    const b = window.__bb;
    await new Promise(x => setTimeout(x, 300));
    window.__plan = [[150, true], [5, false], [5, false], [5, false]];
    b.progress.coins += 1; b.save.queue(); b.save.flush();   // slow, stores
    b.progress.coins += 1; b.save.queue(); b.save.flush();   // fast, fails
    await new Promise(x => setTimeout(x, 400));              // both have answered, the slow one last
    return await b.save.settled();
  });
  expect(r, "the newest write failed: not settled").toBe(false);
});

test("savesSettled: after a failed write of the main key it writes the save again, and the answer is the retry's", async ({ page }) => {
  await planBackend(page);
  await openGame(page, { sim: true });
  const r = await page.evaluate(async () => {
    const b = window.__bb;
    await new Promise(x => setTimeout(x, 300));
    window.__plan = [[5, false]];                           // the next write fails, the retry stores
    b.progress.coins += 7; b.save.queue(); b.save.flush();
    await new Promise(x => setTimeout(x, 100));
    const ok = await b.save.settled();
    return { ok, coins: JSON.parse(window.__stored["bebebe-save"]).progress.coins, now: b.progress.coins };
  });
  expect(r.ok, "the retry stored it").toBe(true);
  expect(r.coins, "and what is stored is the newest save").toBe(r.now);
});

// ---------- SPEC-066: a hostile or damaged save never stops the game; newer data survives a rollback ----------
// the four keys that name something an object has already (a text, not an object literal: JSON.parse makes `__proto__` an own key)
const PROTO = ["constructor", "__proto__", "toString", "hasOwnProperty"];
const protoKeys = v => PROTO.map(k => `"${k}":${v}`).join(",");
const OBJ = '{"a":1}';
const PROTO_SAVE = `{"version":1,${protoKeys(OBJ)},"progress":{"coins":7,${protoKeys(OBJ)},"worlds":{"park":{"unlocked":2,${protoKeys(OBJ)}},${protoKeys(OBJ)}},`
  + `"owned":{"hats":["crown"],${protoKeys('["x"]')}},"upgrades":{${protoKeys("2")}},"seen":{"intro":true,${protoKeys("true")}},"inv":{"kisses":3,${protoKeys("1")}}},`
  + `"outfits":{"p1":{"hat":"crown",${protoKeys("1")}},${protoKeys("1")}},"names":{"p1":"Mila",${protoKeys('"x"')}}}`;
const PROTO_PATHS = [[], ["progress"], ["progress", "worlds"], ["progress", "worlds", "park"], ["progress", "owned"], ["progress", "upgrades"], ["progress", "seen"], ["progress", "inv"], ["outfits"], ["outfits", "p1"], ["names"]];
const at = (o, p) => p.reduce((x, k) => x[k], o);
const ownValue = (o, k) => JSON.stringify(Object.getOwnPropertyDescriptor(o, k)?.value);
// a coin more, written at once; the stored text comes back as text (Playwright's serializer would drop an own __proto__)
const writeOne = page => page.evaluate(() => { window.__bb.progress.coins += 1; window.__bb.save.queue(); window.__bb.save.flush(); return localStorage.getItem("bebebe-save"); });
// a one-shot fault in the loader: the next write of <html lang> throws (every useSave ends in it) — the tests' own hook, nothing in src/
const faultOnce = () => { const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "lang"); let armed = true; Object.defineProperty(HTMLElement.prototype, "lang", { ...d, set(v) { if (armed) { armed = false; throw new Error("test fault"); } d.set.call(this, v); } }); };

test("a stored save with prototype-named keys loads and is written back", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await putStorage(page, { "bebebe-save": PROTO_SAVE });
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.coins), "the save is loaded").toBe(7);
  const stored = JSON.parse(await writeOne(page)), orig = JSON.parse(PROTO_SAVE), soft = softly();
  for (const p of PROTO_PATHS) for (const k of PROTO) {
    const where = [...p, k].join(".");
    soft(Object.hasOwn(at(stored, p), k), `${where}: an own key of the stored save`).toBe(true);
    soft(ownValue(at(stored, p), k), `${where}: unchanged`).toBe(ownValue(at(orig, p), k));
  }
  soft.done();
  expect(await page.evaluate(() => [Object.keys(Object.prototype), ({}).a, Object.getPrototypeOf(window.__bb.progress.owned) === Object.prototype])).toEqual([[], undefined, true]);
  expect(errors).toEqual([]);
});

// the three doors of an import
// each door opens the game and brings the save in (→ the page's errors); sim=1 is written by hand before the fragment (openGame's sim option would append it inside it)
const DOORS = {
  importSave: async page => { const errors = await openGame(page, { sim: true }); await page.evaluate(async t => { (await import("./src/client/save.js")).importSave(JSON.parse(t)); }, PROTO_SAVE); return errors; },
  "the parents' code": async page => {
    const errors = await openGame(page, { sim: true });
    await page.evaluate(async c => { const s = await import("./src/client/save.js"), r = s.readCode(c); if (!r.ok) throw new Error(r.error); s.importSave(r.save); }, codeOf(PROTO_SAVE));
    return errors;
  },
  "#move= link": page => openGame(page, { query: "?sim=1#move=" + codeOf(PROTO_SAVE) })
};
for (const [door, open] of Object.entries(DOORS)) {
  test(`an imported hostile save does not switch saving off (${door})`, async ({ page }) => {
    const errors = await open(page);
    expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.save.info.noSave, window.__bb.save.info.notes]), "imported, the normal note").toEqual([7, false, []]);
    expect(JSON.parse(await writeOne(page)).progress.coins, "a coin change is written").toBe(8);
    expect(errors).toEqual([]);
  });
}
test("an import that throws half way leaves the game as it was and saving on", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await page.evaluate(() => { window.__bb.progress.coins = 12; window.__bb.setName("p1", "Mila"); });
  const r = await page.evaluate(async fault => {
    (0, eval)(`(${fault})()`);
    const { importSave } = await import("./src/client/save.js"), b = window.__bb;
    const imported = importSave({ version: 1, progress: { coins: 5 }, names: { p1: "Zoe" }, lang: "ru" });
    return { imported, coins: b.progress.coins, name: b.names.p1, lang: b.lang, log: b.errorLog.map(e => e.message), snapshot: localStorage.getItem("bebebe-save-before-import") };
  }, faultOnce.toString());
  expect(r.imported, "the import is refused").toBe(false);
  expect([r.coins, r.name, r.lang], "nothing of the new save is in the game").toEqual([12, "Mila", "en"]);
  expect(r.log, "the fault is in the local error log").toContain("test fault");
  expect(r.snapshot, "no undo copy of a refused import").toBeNull();
  const stored = JSON.parse(await writeOne(page));
  expect([stored.progress.coins, stored.names.p1, stored.lang], "the old save is intact and a change is written").toEqual([13, "Mila", "en"]);
  expect(errors.filter(e => !e.includes("test fault")), "no other page error").toEqual([]);
});

test("a save that makes the loader throw is recovered", async ({ page }) => {
  await openGame(page, { sim: true });
  await page.addInitScript(`if (localStorage.getItem("bb-test-fault")) { localStorage.removeItem("bb-test-fault"); (${faultOnce})(); }`);
  const thrower = { ...goodSave(77), names: { p1: "Zebulon" } };   // a name no stack head can contain: the log check below
  const cases = [["a valid backup", { "bebebe-save-backup": copy(goodSave(31)) }, 31, "saveRecovered", "backup"], ["nothing else", {}, 0, "freshStart", "fresh"]];
  const soft = softly();
  for (const [name, more, coins, note, from] of cases) {
    await putStorage(page, { "bebebe-save": thrower, "bb-test-fault": "1", ...more });
    await reloadGame(page);
    const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, info: window.__bb.save.info, broken: localStorage.getItem("bebebe-save-broken") }));
    soft([r.coins, r.info.notes, r.info.recovered], `${name}: coins, note, from`).toEqual([coins, [note], from]);
    soft(r.broken, `${name}: the save that threw is kept in -broken`).toBe(JSON.stringify(thrower));
    soft((await storedSave(page)).version, `${name}: a valid save written`).toBe(3);
    const log = await page.evaluate(() => JSON.stringify(window.__bb.errorLog));
    soft([log.includes("test fault"), log.includes("Zebulon")], `${name}: the error is in the log, the save is not`).toEqual([true, false]);
  }
  soft.done();
});

test("a stored language named constructor does not break the boot", async ({ page }) => {
  await openGame(page, { sim: true });
  const soft = softly();
  for (const lang of ["constructor", "__proto__", '{"toString":0}']) {   // the last: an object whose conversion to a key throws
    const json = lang.startsWith("{") ? lang : `"${lang}"`;
    const doors = [["the save's lang", () => putStorage(page, { "bebebe-save": `{"version":1,"progress":{},"lang":${json}}` })], ["the old bebebe-lang", () => putOldSave(page, { "bebebe-lang": lang })]];
    for (const [door, put] of doors) {
      // a module that does not load: the boot script (first in the page) still shows its error card
      await put();
      await page.route(/src\/client\/main\.js/, r => r.abort());
      await page.reload();
      await page.waitForSelector("#start-failed", { timeout: 30_000 }).catch(() => {});
      soft(await page.evaluate(() => document.getElementById("start-failed")?.textContent ?? null), `${door} = ${lang}: the boot error card`).toBe("Something went wrong while starting the game");
      await page.unroute(/src\/client\/main\.js/);
      await put();
      await reloadGame(page);
      soft(await page.evaluate(() => [window.__bbBoot?.lang, window.__bb.lang]), `${door} = ${lang}: the boot script and the game start in English`).toEqual(["en", "en"]);
    }
  }
  soft.done();
});

test("the boot script needs no Object.hasOwn (an old browser still gets its error card)", async ({ page }) => {
  await openGame(page, { sim: true });
  await page.addInitScript("delete Object.hasOwn;");
  await page.route(/src\/client\/main\.js/, r => r.abort());
  await page.reload();
  await page.waitForSelector("#start-failed", { timeout: 30_000 });
  expect(await page.evaluate(() => [document.getElementById("start-failed").textContent, window.__bbBoot.lang, typeof Object.hasOwn])).toEqual(["Something went wrong while starting the game", "en", "undefined"]);
});

test("an unknown field deeper than the limit is dropped, the rest stays", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const limit = await page.evaluate(() => window.__bb.CFG.SAVE_HELD_DEPTH);
  expect(limit).toBe(32);
  const text = `{"version":1,"progress":{"coins":7,"deepP":${deep(6000)},"okP":${deep(limit)}},"deepTop":${deep(6000)},"okTop":${deep(limit)},"overTop":${deep(limit + 1)},"names":{"p1":"Mila","deepN":${deep(6000)}},"lang":"en"}`;
  const doors = [["stored", async () => { await putStorage(page, { "bebebe-save": text }); await reloadGame(page); }],
    ["imported", async () => { await putStorage(page, {}); await reloadGame(page); await page.evaluate(async t => { (await import("./src/client/save.js")).importSave(JSON.parse(t)); }, text); }]];
  const soft = softly();
  for (const [door, load] of doors) {
    await load();
    const s = JSON.parse(await writeOne(page));
    soft([s.progress.coins, s.names.p1], `${door}: the rest of the save`).toEqual([8, "Mila"]);
    soft([s.deepTop, s.progress.deepP, s.names.deepN, s.overTop], `${door}: values deeper than the limit are gone`).toEqual([undefined, undefined, undefined, undefined]);
    soft([JSON.stringify(s.okTop), JSON.stringify(s.progress.okP)], `${door}: values at the limit are kept`).toEqual([deep(limit), deep(limit)]);
  }
  soft.done();
  expect(errors).toEqual([]);
});

test("a value deeper than the limit under a level's stars is dropped, the other stars stay", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const limit = await page.evaluate(() => window.__bb.CFG.SAVE_HELD_DEPTH);
  await putStorage(page, { "bebebe-save": `{"version":1,"progress":{"coins":7,"worlds":{"park":{"unlocked":3,"stars":{"1":2,"2":1,"99":${deep(limit + 5)}},"won":{"1":true}}}}}` });
  await reloadGame(page);
  const park = JSON.parse(await writeOne(page)).progress.worlds.park;
  expect([park.stars["1"], park.stars["2"], park.stars["99"]], "level 99's deep value is gone (DROP_LEVELS reaches it), levels 1 and 2 stay").toEqual([2, 1, undefined]);
  expect(errors).toEqual([]);
});

test("an old progress key with a value deeper than the limit migrates, the deep value is dropped", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const limit = await page.evaluate(() => window.__bb.CFG.SAVE_HELD_DEPTH);
  await putOldSave(page, { "bebebe-progress": `{"coins":7,"worlds":{"moon":${deep(6000)},"sun":${deep(limit)}}}` });
  await reloadGame(page);
  const s = JSON.parse(await writeOne(page));
  expect([s.progress.coins, s.progress.worlds.moon, JSON.stringify(s.progress.worlds.sun)], "migrated; the deep unknown world is gone, the one at the limit stays").toEqual([8, undefined, deep(limit)]);
  expect(errors).toEqual([]);
});

test("a parents' code longer than a moved save may be is refused, one at the cap is read", async ({ page }) => {
  await openGame(page, { sim: true });
  const max = await page.evaluate(() => window.__bb.CFG.MOVE_MAX);
  const small = codeOf({ version: 1, progress: { coins: 3 }, pad: "x".repeat(Math.floor(max / 2)) }), big = codeOf({ version: 1, progress: { coins: 3 }, pad: "x".repeat(max) });
  expect(await page.evaluate(([a, b]) => [window.__bb.save.readCode(a).ok, window.__bb.save.readCode(b).error], [small, big])).toEqual([true, "codeBad"]);
});

test("a value that cannot be written shows the note once and the game goes on", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const r = await page.evaluate(() => {
    const b = window.__bb, loop = {};
    loop.self = loop;
    b.setOnlineName(loop, 1);                 // a value of the online part: the save object builds, JSON.stringify of it throws (a loop in progress would throw in saveObject: a code bug, not caught)
    b.save.queue(); b.save.flush();
    const bad = { noSave: b.save.info.noSave, notes: [...b.save.info.notes] };
    b.setOnlineName(1, 1); b.progress.coins = 41; b.save.queue(); b.save.flush();
    return { bad, coins: JSON.parse(localStorage.getItem("bebebe-save")).progress.coins };
  });
  expect(r.bad, "the one-time note").toEqual({ noSave: true, notes: ["noSave"] });
  expect(r.coins, "the next change is written again").toBe(41);
  expect(await page.evaluate(() => window.__bb.errorLog.map(e => e.message.slice(0, 19))), "the error is logged").toContain("Converting circular");
  expect(errors.filter(e => !e.includes("circular")), "no other page error").toEqual([]);
});

test("a same-version save with extra names and outfit keys survives a write", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const orig = fixture("rollback-same-version").keys["bebebe-save"];
  await putStorage(page, fixture("rollback-same-version").keys);
  await reloadGame(page);
  const s = JSON.parse(await writeOne(page));
  expect(s.names, "names: the extra key and the two extra bots").toEqual(orig.names);
  const withExtras = { ...orig.outfits, p1: { ...orig.outfits.p1, extra: "none" }, p2: { ...orig.outfits.p2, extra: "none" }, dadExtra: "none" };   // SPEC-078: the accessories are written, the unknown keys stay
  expect(s.outfits, "outfits: the extra keys of the root and of each player").toEqual(withExtras);
  await page.evaluate(() => window.__bb.setName("bot1", "Zoe"));                 // a name typed meanwhile changes only its own place
  expect((await storedSave(page)).names).toEqual({ ...orig.names, bots: ["Zoe", ...orig.names.bots.slice(1)] });
  expect(errors).toEqual([]);
});

test("levels 21-25 of a same-version save survive a write", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const orig = fixture("rollback-same-version").keys["bebebe-save"].progress.worlds.park;
  await putStorage(page, fixture("rollback-same-version").keys);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.worlds.park.unlocked), "this build plays up to its own last level").toBe(20);
  expect(JSON.parse(await writeOne(page)).progress.worlds.park).toEqual(orig);
  expect(errors).toEqual([]);
});

test("an unknown last world is written back", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await putStorage(page, fixture("future-version").keys);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.lastWorld), "this build opens on the Park").toBe("park");
  expect(JSON.parse(await writeOne(page)).progress.lastWorld, "this build did not change it: written back").toBe("moon");
  await winLevel(page, "field", 1);
  expect((await storedSave(page)).progress.lastWorld, "a world played here is the new last world").toBe("field");
  await putStorage(page, fixture("future-version").keys);
  await reloadGame(page);
  await winLevel(page, "park", 1);
  expect((await storedSave(page)).progress.lastWorld, "the Park chosen again is the last world too").toBe("park");
  expect(errors).toEqual([]);
});

// ---------- SPEC-071: two windows of the game never overwrite each other's progress ----------
// a second window of the same device: another page of the context, the same storage, nothing cleared → [page, its page errors]
// Its start never asks the browser for persistent storage: the answer comes at any moment (CI: after the test's next steps) and is a save of this window that A has not seen yet —
// a test that reads A's stored rev for an erase marker would then name a rev above what A knows, which is a real erase (CI run 46568178029)
async function secondWindow(page, { sim = true, init = null } = {}) {
  const b = await page.context().newPage();
  await b.addInitScript(() => { Object.defineProperty(navigator, "storage", { value: undefined }); });
  if (init) await b.addInitScript(init);
  const errors = await openGame(b, { sim, clearStorage: false });
  return [b, errors];
}
const settle = page => page.evaluate(() => new Promise(r => setTimeout(r, 200)));   // the other window's storage event has arrived
// the page never gets storage events (as when the event did not arrive, or the page was frozen): a listener that runs before the game's stops them — added at the next load
async function blockStorageEvents(page) {
  await page.addInitScript(() => { window.addEventListener("storage", e => e.stopImmediatePropagation(), true); });
  await reloadGame(page);
}
const parkStars = (page, n) => page.evaluate(level => window.__bb.progress.worlds.park.stars[level] ?? 0, String(n));
const notes = page => page.evaluate(() => window.__bb.save.info.notes);
const storedRev = async page => (await storedSave(page)).rev;
const setItem = (page, key, value) => page.evaluate(([k, v]) => { localStorage.setItem(k, v); }, [key, typeof value === "string" ? value : JSON.stringify(value)]);
const eraseAllIn = page => page.evaluate(async () => { await (await import("./src/client/save.js")).eraseAll(); });

test("two windows: a win in A shows in B; B's next change keeps it", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b, errorsB] = await secondWindow(page);
  await winLevel(page, "park", 5);
  await b.waitForFunction(() => (window.__bb.progress.worlds.park.stars["5"] ?? 0) > 0);
  expect(await notes(b), "B is told once").toEqual(["savedElsewhere"]);
  expect(await notes(page), "A is not").toEqual([]);
  await writeOne(b);                                                           // B changes something (a hat in the spec's words)
  expect((await storedSave(page)).progress.worlds.park.stars["5"] > 0, "Park 5 is still stored").toBe(true);
  await b.close();
  expect([...errors, ...errorsB]).toEqual([]);
});

test("a corrupt stored save, or an older one, is not adopted", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await winLevel(page, "park", 2);
  await writeOne(page);
  const coins = await page.evaluate(() => window.__bb.progress.coins), rev = await storedRev(page);
  await setItem(b, "bebebe-save", "{oops");
  await settle(page);
  expect([await page.evaluate(() => window.__bb.progress.coins), await notes(page)], "a corrupt text: nothing taken").toEqual([coins, []]);
  await setItem(b, "bebebe-save", { ...goodSave(555), rev: rev - 1 });
  await settle(page);
  expect([await page.evaluate(() => window.__bb.progress.coins), await notes(page)], "an older rev: nothing taken").toEqual([coins, []]);
  await writeOne(page);
  const s = await storedSave(page);
  expect([s.progress.coins, s.rev > rev], "A's next change rewrites a good save above the older one").toEqual([coins + 1, true]);
  await b.close();
  expect(errors).toEqual([]);
});

test("storage cleared under an open page keeps progress", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await winLevel(page, "park", 3);
  for (const clear of [() => localStorage.removeItem("bebebe-save"), () => localStorage.clear()]) {
    await b.evaluate(clear);
    await settle(page);
    expect([await notes(page), await parkStars(page, 3) > 0], "no note, the stars are still there").toEqual([[], true]);
    await writeOne(page);
    expect((await storedSave(page)).progress.worlds.park.stars["3"] > 0, "the next write brings the whole save back").toBe(true);
  }
  await b.close();
  expect(errors).toEqual([]);
});

test("a stale window refuses to overwrite a newer save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await blockStorageEvents(page);
  await winLevel(b, "park", 5);
  const stored = await storedSave(b);
  await writeOne(page);                                                        // A's change meets B's newer save at the write
  expect([await parkStars(page, 5) > 0, await notes(page)], "A shows B's win, told once").toEqual([true, ["savedElsewhere"]]);
  expect(await page.evaluate(() => localStorage.getItem("bebebe-save")), "A's write was dropped").toBe(JSON.stringify(stored));
  await b.close();
  expect(errors).toEqual([]);
});

test("an erase in one window is not undone by the other", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b, errorsB] = await secondWindow(page);
  await winLevel(page, "park", 5);
  await b.waitForFunction(() => (window.__bb.progress.worlds.park.stars["5"] ?? 0) > 0);
  const reloaded = b.waitForEvent("load");
  await eraseAllIn(page);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-"))), "only the marker is left").toEqual(["bebebe-save-erased"]);
  await reloaded;                                                           // B starts as a new game, as A does after its own erase
  await b.waitForFunction(() => window.__bbReady === true);
  await reloadGame(page);
  await writeOne(b);
  const s = await storedSave(b);
  expect([s.progress.worlds.park.stars["5"] ?? 0, await parkStars(b, 5)], "the erased progress is not back").toEqual([0, 0]);
  const backup = await rawKey(b, "bebebe-save-backup");
  expect(backup === null || !JSON.stringify(JSON.parse(backup).save).includes('"5":'), "no backup holds the erased save").toBe(true);
  expect(await rawKey(b, "bebebe-save-erased"), "the marker is cleared by the first write after it").toBeNull();
  await b.close();
  expect([...errors, ...errorsB]).toEqual([]);
});

test("after an erase and a reload the first write is stored", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await winLevel(page, "park", 1);
  await eraseAllIn(page);
  await reloadGame(page);
  await winLevel(page, "park", 1);
  expect((await storedSave(page)).progress.worlds.park.stars["1"] > 0, "a win after the erase is stored").toBe(true);
  // a marker above anything the fresh game wrote: its start reads it and writes above it
  await putStorage(page, { "bebebe-save-erased": { rev: 50 } });
  await reloadGame(page);
  expect([await storedRev(page) > 50, await rawKey(page, "bebebe-save-erased")], "above the marker, the marker cleared").toEqual([true, null]);
  await page.evaluate(() => { window.__bb.setLang("ru"); });
  expect((await storedSave(page)).lang, "a language chosen after the erase is stored").toBe("ru");
  expect(errors).toEqual([]);
});

test("an old erase marker does not empty a window that wrote since", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  // B's writes of the main key are kept in sessionStorage by an init script, so they survive a reload of B (a failure says who wrote what)
  const [b] = await secondWindow(page, { init: () => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === "bebebe-save") sessionStorage.setItem("w", JSON.stringify([...JSON.parse(sessionStorage.getItem("w") ?? "[]"), JSON.parse(v).rev])); return set.call(this, k, v); };
  } });
  await spyWrites(page, "^bebebe-save$");
  const revs = w => w.evaluate(() => window.__writes.map(t => JSON.parse(t).rev));
  await winLevel(page, "park", 3);
  await writeOne(page);
  const coins = await page.evaluate(() => window.__bb.progress.coins), mine = (await revs(page)).at(-1);
  expect(typeof mine, "A's last written rev").toBe("number");
  // B must have A's last save before the marker is set: a marker above the rev B has seen, with the main key gone, empties B (it reloads and writes a fresh game, which A then rightly adopts — the same
  // two lines of AC 5 that A is tested for here). A's last change raised its coins: B has the save when its coins say so. The marker is stamped with the rev A itself wrote last, not what the storage holds when it is read
  await b.waitForFunction(c => window.__bb.progress.coins === c, coins);
  await b.evaluate(rev => { localStorage.setItem("bebebe-save-erased", JSON.stringify({ rev })); localStorage.removeItem("bebebe-save"); }, mine);
  await settle(page);
  const seen = `marker ${mine}, A wrote ${JSON.stringify(await revs(page).catch(() => "reloaded"))} notes ${JSON.stringify(await notes(page).catch(() => "reloaded"))}, B wrote ${JSON.stringify(await b.evaluate(() => JSON.parse(sessionStorage.getItem("w") ?? "[]")).catch(() => "?"))}`;
  expect(await parkStars(page, 3) > 0, `A keeps its game (the marker is not newer than A's save): ${seen}`).toBe(true);
  await writeOne(page);
  expect([(await storedSave(page)).progress.worlds.park.stars["3"] > 0, await rawKey(page, "bebebe-save-erased")], "A's write is stored and honours the marker").toEqual([true, null]);
  await b.close();
  expect(errors).toEqual([]);
});

test("a reset, an import and a restored copy in one window reach the other", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await page.evaluate(() => { window.__bb.progress.coins = 40; window.__bb.save.queue(); window.__bb.save.flush(); });
  await b.waitForFunction(() => window.__bb.progress.coins === 40);
  await page.evaluate(async () => { await window.__bb.resetProgress(); });
  await b.waitForFunction(() => window.__bb.progress.coins === 0);
  await page.evaluate(async () => { (await import("./src/client/save.js")).importSave({ version: 1, progress: { coins: 99 }, lang: "en" }); });
  await b.waitForFunction(() => window.__bb.progress.coins === 99);
  await page.evaluate(async () => { await (await import("./src/client/save.js")).restoreCopy("reset"); });
  await b.waitForFunction(() => window.__bb.progress.coins === 40);
  await b.close();
  expect(errors).toEqual([]);
});

test("a page restored from the cache, or shown again, adopts the newer save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await blockStorageEvents(page);
  await winLevel(b, "park", 4);
  await settle(page);
  expect(await parkStars(page, 4), "the event did not arrive").toBe(0);
  await page.evaluate(() => { window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
  expect([await parkStars(page, 4) > 0, await notes(page)], "pageshow with persisted").toEqual([true, ["savedElsewhere"]]);
  await winLevel(b, "park", 6);
  await page.waitForFunction(() => JSON.parse(localStorage.getItem("bebebe-save") || "{}").progress?.worlds?.park?.stars?.["6"] > 0);   // B's write has reached this window's storage (it crosses processes): the page reads it with peek
  await page.evaluate(() => { Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true }); document.dispatchEvent(new Event("visibilitychange")); });   // the state pinned: with a second window open, CI may report this page as hidden (onHide, not onShow)
  expect(await parkStars(page, 6) > 0, "visibilitychange to visible").toBe(true);
  await b.close();
  expect(errors).toEqual([]);
});

test("the note appears once per adoption, in the menus, and not for a single window", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  expect(await notes(page), "a single window: no note").toEqual([]);
  const [b] = await secondWindow(page, { sim: false });   // the note is drawn in the menus: this window is a rendered one
  await winLevel(page, "park", 5);
  await b.waitForFunction(() => !!document.getElementById("save-note"), null, { timeout: 30_000 });
  expect(await b.evaluate(() => [document.getElementById("save-note").textContent, window.__bb.save.info.shown, window.__bb.save.info.notes]), "shown once, nothing left")
    .toEqual(["The game was changed in another window. Showing the newest save.", ["savedElsewhere"], []]);
  expect(await notes(page), "A is not told about B opening").toEqual([]);
  await b.close();
  expect(errors).toEqual([]);
});

test("one window writes once per change and shows no note", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await spyWrites(page, "^bebebe-save$");
  const rev0 = await storedRev(page);
  await writeOne(page);
  await writeOne(page);
  expect(await page.evaluate(() => window.__writes.map(t => JSON.parse(t).rev)), "one write per change, rev up by one each").toEqual([rev0 + 1, rev0 + 2]);
  await page.evaluate(() => { window.__bb.save.queue(); window.__bb.save.flush(); });
  expect(await page.evaluate(() => window.__writes.map(t => JSON.parse(t).rev).at(-1)), "a rewrite of the same payload keeps its rev").toBe(rev0 + 2);
  await page.evaluate(() => { for (let i = 0; i < 2; i++) { window.__bb.progress.coins += 1; window.__bb.save.queue(); window.__bb.save.flush(); } });   // two writes of one task: the second does not take the first for another window's
  expect(await page.evaluate(() => window.__writes.map(t => JSON.parse(t).rev).slice(-2)), "both written, rev up by one each").toEqual([rev0 + 3, rev0 + 4]);
  expect(await notes(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test("two idle windows stay quiet: no write, no note, no ping-pong", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await spyWrites(page, "^bebebe-save"); await spyWrites(b, "^bebebe-save");
  await winLevel(page, "park", 2);                                          // one change in A: B follows without writing
  await b.waitForFunction(() => (window.__bb.progress.worlds.park.stars["2"] ?? 0) > 0);
  await settle(page); await settle(b);
  const wa = await page.evaluate(() => window.__writes.length);
  const idle = await page.evaluate(() => { const before = window.__writes.length; return new Promise(r => setTimeout(() => r(window.__writes.length - before), 1000)); });
  expect([await b.evaluate(() => window.__writes.length), idle, wa > 0], "B wrote nothing, A none while idle").toEqual([0, 0, true]);
  await b.close();
  expect(errors).toEqual([]);
});

test("an older build keeps rev; a save with the same rev and another text is adopted, an older rev is not", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  // a newer version's save: rev is kept and raised, the unknown fields stay, a bad rev is replaced (one key, not two)
  for (const rev of [7, '"x"']) {
    await putStorage(page, { "bebebe-save": `{"version":2,"zzz":1,"rev":${rev},"progress":{"coins":3},"lang":"en"}` });
    await reloadGame(page);
    const text = await writeOne(page);
    expect([(text.match(/"rev":/g) || []).length, JSON.parse(text).zzz, JSON.parse(text).rev > (rev === 7 ? 7 : 0)], `rev ${rev}: one rev key, the unknown field kept, the counter goes on`).toEqual([1, 1, true]);
  }
  await putStorage(page, {});
  await reloadGame(page);
  const [b] = await secondWindow(page);
  await writeOne(page);
  const s = await storedSave(page), name = x => x.evaluate(() => window.__bb.names.p1);
  // an old build rewrote the save with the same rev and a changed name: adopted, once
  await setItem(b, "bebebe-save", { ...s, names: { ...s.names, p1: "Zoe" } });
  await page.waitForFunction(() => window.__bb.names.p1 === "Zoe");
  expect(await notes(page), "told once").toEqual(["savedElsewhere"]);
  // the same with an older rev: not adopted
  await setItem(b, "bebebe-save", { ...s, rev: s.rev - 1, names: { ...s.names, p1: "Max" } });
  await settle(page);
  expect([await name(page), await notes(page)]).toEqual(["Zoe", ["savedElsewhere"]]);
  await b.close();
  expect(errors).toEqual([]);
});

test("a window in a level keeps the newer save back until the level ends, then pays the result on it", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await page.evaluate(() => { const g = window.__bb; g.world = "park"; g.level = 1; g.startGame(1); });
  expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
  await winLevel(b, "park", 5);
  await page.waitForFunction(() => window.__bb.save.info.stale);
  expect(await parkStars(page, 5), "pending, not adopted under the level").toBe(0);
  await writeOne(page);
  expect((await storedSave(page)).progress.worlds.park.stars["5"] > 0, "a write in the meantime is dropped: B's save is still the stored one").toBe(true);
  await page.evaluate(() => { window.__bb.giveReward(true); });             // the result is paid on the adopted save
  expect(await page.evaluate(() => [window.__bb.save.info.stale, window.__bb.progress.worlds.park.stars["5"] > 0, window.__bb.progress.worlds.park.stars["1"] > 0]), "adopted, the win of level 1 paid on it").toEqual([false, true, true]);
  const s = await storedSave(page);
  expect([s.progress.worlds.park.stars["5"] > 0, s.progress.worlds.park.stars["1"] > 0], "both stored").toEqual([true, true]);
  await b.close();
  expect(errors).toEqual([]);
});

// the second window's save adopted into window `page`, which is in a level of Park 1 (a level that has not ended)
const inLevel = page => page.evaluate(() => { const g = window.__bb; g.world = "park"; g.level = 1; g.startGame(1); });

test("an erase that waited for the end of a level is not forgotten when the other window writes a fresh save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await winLevel(page, "park", 5);
  await b.waitForFunction(() => (window.__bb.progress.worlds.park.stars["5"] ?? 0) > 0);
  await inLevel(b);
  await eraseAllIn(page);
  await b.waitForFunction(() => window.__bb.save.info.stale);
  await reloadGame(page);                                                   // A starts fresh and writes its new save: the marker is gone
  await settle(b);
  const loaded = b.waitForEvent("load");
  await b.evaluate(() => { window.__bb.giveReward(true); }).catch(() => { /* the page reloads */ });
  await loaded;
  await b.waitForFunction(() => window.__bbReady === true);
  const s = await storedSave(b);
  expect([s.progress.worlds.park.stars["5"] ?? 0, s.progress.worlds.park.stars["1"] ?? 0, s.progress.coins, await parkStars(b, 1)], "the level paid nothing on the erased device").toEqual([0, 0, 0, 0]);
  await b.close();
  expect(errors).toEqual([]);
});

test("a newer save first seen at the result is adopted before the result is paid, with no storage event", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await blockStorageEvents(page);
  await inLevel(page);
  await winLevel(b, "park", 5);
  await page.evaluate(() => { window.__bb.giveReward(true); });
  const s = await storedSave(page);
  expect([s.progress.worlds.park.stars["5"] > 0, s.progress.worlds.park.stars["1"] > 0, await notes(page)], "B's win and A's, both stored; told once").toEqual([true, true, ["savedElsewhere"]]);
  await b.close();
  expect(errors).toEqual([]);
});

test("an online result is paid on the newest save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await inLevel(page);
  await winLevel(b, "park", 5);
  await page.waitForFunction(() => window.__bb.save.info.stale);
  await page.evaluate(async () => { (await import("./src/client/payout.js")).applyOnlineResult({ gain: { name: "park", n: 1, stars: 2, unlocked: 2 }, lines: [{ reason: "onlineLevel", amount: 7 }] }); });
  const s = await storedSave(page);
  expect([s.progress.worlds.park.stars["5"] > 0, s.progress.worlds.park.stars["1"], s.progress.coins >= 7], "B's win and the online result, both stored").toEqual([true, 2, true]);
  await b.close();
  expect(errors).toEqual([]);
});

test("restore, import and reset act on the newest save: the undo copy is not stale memory", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const [b] = await secondWindow(page);
  await blockStorageEvents(page);
  const copyStars = async (key, n) => JSON.parse(await rawKey(page, key)).save.progress.worlds.park.stars[n] ?? 0;
  await winLevel(b, "park", 5);
  await page.evaluate(async () => { await window.__bb.resetProgress(); });
  expect(await copyStars("bebebe-save-before-reset", "5"), "the reset snapshot holds B's win").toBeGreaterThan(0);
  await winLevel(b, "park", 6);                                             // A's events are blocked: B does not hear of the reset either, and wins on its own game
  await page.evaluate(async () => { (await import("./src/client/save.js")).importSave({ version: 1, progress: { coins: 99 }, lang: "en" }); });
  expect(await copyStars("bebebe-save-before-import", "6"), "the import snapshot holds B's newer win").toBeGreaterThan(0);
  await b.close();
  expect(errors).toEqual([]);
});

test("a hostile rev (huge, negative, fractional, a string) is no rev: the counter and an erase still work", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const soft = softly();
  for (const rev of ["1e308", String(2 ** 53), "-1", '"5"', "5.5"]) {
    await putStorage(page, { "bebebe-save": `{"version":1,"rev":${rev},"progress":{"coins":3},"lang":"en"}`, "bebebe-save-erased": `{"rev":${rev}}` });
    await reloadGame(page);
    const r = JSON.parse(await writeOne(page)).rev;
    soft([Number.isSafeInteger(r) && r >= 1 && r < 10, await rawKey(page, "bebebe-save-erased")], `rev ${rev}: the writes count from a safe number, the marker is cleared`).toEqual([true, null]);
  }
  soft.done();
  const [b] = await secondWindow(page);                                      // a huge rev from the other window: an unnumbered save, adopted; this counter goes on
  const rev0 = await storedRev(page);
  await setItem(b, "bebebe-save", { ...(await storedSave(page)), rev: 1e308, names: { p1: "Zoe", p2: "", big: "", bots: [] } });
  await page.waitForFunction(() => window.__bb.names.p1 === "Zoe");
  await writeOne(page);
  expect(await storedRev(page), "A's counter is not frozen").toBe(rev0 + 1);
  await b.evaluate(rev => { localStorage.setItem("bebebe-save-erased", JSON.stringify({ rev })); localStorage.removeItem("bebebe-save"); }, 1e308);
  await settle(page);
  expect(await page.evaluate(() => window.__bb.names.p1), "a huge marker is no order to erase").toBe("Zoe");
  await b.close();
  expect(errors).toEqual([]);
});

test("a write that failed does not raise the counter; a refused adopted text is not the next backup", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await winLevel(page, "park", 1);
  const rev0 = await storedRev(page);
  await page.evaluate(() => { window.__set = Storage.prototype.setItem; Storage.prototype.setItem = function () { throw new DOMException("full", "QuotaExceededError"); }; });
  await writeOne(page);
  await page.evaluate(() => { Storage.prototype.setItem = window.__set; });
  await writeOne(page);
  expect(await storedRev(page), "the failed write left no gap").toBe(rev0 + 1);
  // another window writes a text the loader refuses: it is not adopted, and the next write's backup is this window's last good text
  const [b] = await secondWindow(page);
  const s = await storedSave(page), coins = s.progress.coins;
  await page.evaluate(`(${faultOnce})()`);
  await setItem(b, "bebebe-save", { ...s, rev: s.rev + 1, progress: { ...s.progress, coins: 777 } });
  await settle(page);
  await writeOne(page);
  expect([await page.evaluate(() => window.__bb.progress.coins), JSON.parse(await rawKey(page, "bebebe-save-backup")).save.progress.coins], "A keeps its game; the backup is A's last text, not the refused one").toEqual([coins + 1, coins]);
  await b.close();
  expect(errors.filter(e => !e.includes("test fault"))).toEqual([]);
});

test("an erase whose marker cannot be written first still leaves the marker and no save", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await winLevel(page, "park", 1);
  await winLevel(page, "park", 2);
  expect(await rawKey(page, "bebebe-save-backup"), "a copy is stored").not.toBeNull();
  // storage nearly full: the new key needs room that only removing the copy gives
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) { if (k === "bebebe-save-erased" && this.getItem("bebebe-save-backup") !== null) throw new DOMException("full", "QuotaExceededError"); return set.call(this, k, v); };
  });
  await eraseAllIn(page);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-"))), "only the marker is left").toEqual(["bebebe-save-erased"]);
  expect(errors).toEqual([]);
});

test("an import whose undo copy cannot be written leaves the game as it was and saving on", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const r = await page.evaluate(async () => {
    const b = window.__bb, loop = {};
    loop.self = loop;
    b.progress.coins = 12;
    b.setOnlineName(loop, 1);                                               // the save object builds, JSON.stringify of it throws
    const { importSave } = await import("./src/client/save.js");
    const imported = importSave({ version: 1, progress: { coins: 5 }, lang: "en" });
    b.setOnlineName(1, 1);
    b.progress.coins += 1; b.save.queue(); b.save.flush();
    return { imported, coins: JSON.parse(localStorage.getItem("bebebe-save")).progress.coins};
  });
  expect(r, "refused, and the next change is written (loading is not stuck on)").toEqual({ imported: false, coins: 13 });
  expect(errors.filter(e => !e.includes("circular"))).toEqual([]);
});

// ---------- SPEC-076 AC 16 / 17: the found stickers in the save ----------
test("finds load, merge and survive a broken field", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const day = n => new Date(Date.now() - n * 864e5).toISOString(), D1 = day(9), D2 = day(6), D3 = day(3);   // (dates of the past: a date far in the future is none, below)
  // the pure load (__bb.loadProgress): an old save has none; ids of the list with a date are kept; the rest — a broken field, an unknown id, a value that is no date — means nothing found there; never a throw
  const r = await page.evaluate(([D1]) => {
    const L = s => JSON.parse(JSON.stringify(window.__bb.loadProgress(s)));
    return { old: L({ coins: 5 }), good: L({ finds: { "park-3": D1 }, seen: { albumAt: D1 } }), unknown: L({ finds: { "park-3": D1, "nope-1": D1 } }).finds,
      values: L({ finds: { "park-3": 5, "park-6": null, "park-9": "yesterday", "park-12": D1 } }).finds, shapes: [null, "x", 7, [], ["park-3"], true].map(f => L({ finds: f }).finds),
      album: [L({ seen: { albumAt: 5 } }).seen.albumAt ?? null, L({ seen: { albumAt: "soon" } }).seen.albumAt ?? null, L({ seen: {} }).seen.albumAt ?? null], deep: L({ finds: { "park-3": { a: [1] } } }).finds };
  }, [D1]);
  expect(r.old.finds, "an old save: nothing found").toEqual({});
  expect(r.old.seen.albumAt, "and no album date").toBeUndefined();
  expect([r.good.finds, r.good.seen.albumAt]).toEqual([{ "park-3": D1 }, D1]);
  expect(r.unknown, "an id of no find is dropped").toEqual({ "park-3": D1 });
  expect(r.values, "a value that is no date is dropped").toEqual({ "park-12": D1 });
  expect(r.shapes, "a field that is no object means nothing found").toEqual([{}, {}, {}, {}, {}, {}]);
  expect(r.album, "an album date that is no date is none").toEqual([null, null, null]);
  expect(r.deep).toEqual({});
  // a stored save: the finds survive a reload; the ids of a newer build are not shown but written back
  await putStorage(page, { "bebebe-save": { version: 2, progress: { finds: { "park-3": D2, "future-7": D1 }, seen: { albumAt: D2 } } } });
  await reloadGame(page);
  expect(await page.evaluate(() => [window.__bb.progress.finds, window.__bb.progress.seen.albumAt])).toEqual([{ "park-3": D2 }, D2]);
  await page.evaluate(() => { window.__bb.progress.coins = 3; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect((await storedSave(page)).progress.finds, "the unknown id is written back").toEqual({ "future-7": D1, "park-3": D2 });
  // a broken field in a stored save: the game starts, nothing found, the rest loads
  await putStorage(page, { "bebebe-save": { version: 2, progress: { coins: 40, finds: "oops", seen: { albumAt: [1] } } } });
  await reloadGame(page);
  expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.progress.finds, window.__bb.progress.seen.albumAt ?? null])).toEqual([40, {}, null]);
  // a newer version's broken finds field is kept unchanged
  await putStorage(page, { "bebebe-save": { version: 4, progress: { finds: ["x", "y"] } } });
  await reloadGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 9; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect((await storedSave(page)).progress.finds, "a newer version's field, byte for byte").toEqual(["x", "y"]);
  // two copies merge by union, the earliest date of each: this device has park-3 at D2, the old tab's key has park-3 at D1 (earlier) and field-6 at D3. This is the old-key path (mergeStale); two open windows of SPEC-071 never
  // merge: the one that finds the other's newer save adopts it whole
  await putStorage(page, { "bebebe-save": { version: 2, progress: { finds: { "park-3": D2, "park-6": D1 } } } });
  await reloadGame(page);
  await page.evaluate(v => { localStorage.setItem("bebebe-progress", JSON.stringify({ finds: { "park-3": v[0], "park-6": v[2], "field-6": v[2] } })); }, [D1, D2, D3]);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.finds), "the union with the earliest dates").toEqual({ "park-3": D1, "park-6": D1, "field-6": D3 });
  expect(errors).toEqual([]);
});

test("a find with a date far in the future is kept (its date clamped to now) and still there after the next write and a reload", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const far = new Date(Date.now() + 400 * 864e5).toISOString();
  await putStorage(page, { "bebebe-save": { version: 2, progress: { finds: { "park-3": far } } } });
  await reloadGame(page);
  const got = await page.evaluate(() => window.__bb.progress.finds["park-3"]);
  expect(Date.parse(got), "clamped to now").toBeLessThanOrEqual(Date.now());
  await page.evaluate(() => { window.__bb.progress.coins = 7; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect(Object.keys((await storedSave(page)).progress.finds), "written").toEqual(["park-3"]);
  await reloadGame(page);
  expect(await page.evaluate(() => Object.keys(window.__bb.progress.finds))).toEqual(["park-3"]);
  expect(errors).toEqual([]);
});

test("two reset copies: the one with more finds stays as the undo copy (finds count with the owned items)", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await page.evaluate(() => { window.__bb.progress.finds["park-3"] = "2026-12-01T10:00:00.000Z"; window.__bb.save.queue(); window.__bb.save.flush(); });
  await page.evaluate(() => window.__bb.resetProgress());
  await page.evaluate(() => window.__bb.resetProgress());   // a reset of a game with nothing: its copy holds less
  const keep = await page.evaluate(() => ["bebebe-save-before-reset", "bebebe-save-before-reset-2"].map(k => Object.keys(JSON.parse(localStorage.getItem(k)).save.progress.finds ?? {}).length));
  expect(keep, "the undo copy is the one that holds the find, the other is the second").toEqual([1, 0]);
  expect(errors).toEqual([]);
});

// ---------- SPEC-077 AC 18: progress.secrets (the code, reset and erase are in grownups.spec.js with the finds) ----------
test("secrets load, merge and survive a broken field (the same rules as the finds)", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const day = n => new Date(Date.now() - n * 864e5).toISOString(), D1 = day(9), D2 = day(6), D3 = day(3);
  const r = await page.evaluate(([D1]) => {
    const L = s => JSON.parse(JSON.stringify(window.__bb.loadProgress(s)));
    return { old: L({ coins: 5 }).secrets, unknown: L({ secrets: { sleepy: D1, "nope": D1 } }).secrets, values: L({ secrets: { sleepy: 5, dizzy: null, goal: "yesterday", surf: D1 } }).secrets,
      shapes: [null, "x", 7, [], ["sleepy"], true].map(f => L({ secrets: f }).secrets) };
  }, [D1]);
  expect(r.old, "an old save: nothing found").toEqual({});
  expect(r.unknown, "an id of no secret is dropped").toEqual({ sleepy: D1 });
  expect(r.values, "a value that is no date is dropped").toEqual({ surf: D1 });
  expect(r.shapes, "a field that is no object means nothing found").toEqual([{}, {}, {}, {}, {}, {}]);
  // a stored save: the secrets survive a reload; the ids of a newer build are not shown but written back
  await putStorage(page, { "bebebe-save": { version: 3, progress: { secrets: { sleepy: D2, "future-7": D1 } } } });
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.secrets)).toEqual({ sleepy: D2 });
  await page.evaluate(() => { window.__bb.progress.coins = 3; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect((await storedSave(page)).progress.secrets, "the unknown id is written back").toEqual({ "future-7": D1, sleepy: D2 });
  // a broken field in a stored save: the game starts, nothing found
  await putStorage(page, { "bebebe-save": { version: 3, progress: { coins: 40, secrets: "oops" } } });
  await reloadGame(page);
  expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.progress.secrets])).toEqual([40, {}]);
  // a newer version's broken field is kept unchanged
  await putStorage(page, { "bebebe-save": { version: 4, progress: { secrets: ["x", "y"] } } });
  await reloadGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 9; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect((await storedSave(page)).progress.secrets, "a newer version's field, byte for byte").toEqual(["x", "y"]);
  // the union with the earliest date of each id (the old-key path, as the finds')
  await putStorage(page, { "bebebe-save": { version: 3, progress: { secrets: { sleepy: D2, dizzy: D1 } } } });
  await reloadGame(page);
  await page.evaluate(v => { localStorage.setItem("bebebe-progress", JSON.stringify({ secrets: { sleepy: v[0], dizzy: v[2], goal: v[2] } })); }, [D1, D2, D3]);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.secrets), "the union with the earliest dates").toEqual({ sleepy: D1, dizzy: D1, goal: D3 });
  expect(errors).toEqual([]);
});

test("two reset copies: secrets count with the finds and the owned items", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await page.evaluate(() => { window.__bb.progress.secrets.sleepy = "2026-12-01T10:00:00.000Z"; window.__bb.save.queue(); window.__bb.save.flush(); });
  await page.evaluate(() => window.__bb.resetProgress());
  await page.evaluate(() => window.__bb.resetProgress());
  const keep = await page.evaluate(() => ["bebebe-save-before-reset", "bebebe-save-before-reset-2"].map(k => Object.keys(JSON.parse(localStorage.getItem(k)).save.progress.secrets ?? {}).length));
  expect(keep, "the undo copy is the one that holds the secret, the other is the second").toEqual([1, 0]);
  expect(errors).toEqual([]);
});

// ---------- SPEC-078 AC 4 / 10: accessories — progress.owned.extra / dadExtra, outfits[p].extra and outfits.dadExtra (Dad's: a field of its own, `big` is a plain id) ----------
const PARK = ["park-3", "park-6", "park-9", "park-12", "park-15", "park-18"], FIELD = ["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"];
const datedAt = (ids, at) => Object.fromEntries(ids.map(id => [id, at]));
test("extras: grant on load, merge, reset, broken field", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const D = new Date(Date.now() - 6 * 864e5).toISOString();
  const state = () => page.evaluate(() => { const b = window.__bb; return { owned: [b.progress.owned.extra, b.progress.owned.dadExtra], saved: [b.outfits.saved.p1.extra, b.outfits.saved.p2.extra, b.outfits.saved.dadExtra] }; });
  const write = () => page.evaluate(() => { window.__bb.progress.coins += 1; window.__bb.save.queue(); window.__bb.save.flush(); });
  // the pure load: a page complete but the items missing → granted; a broken field is none; unknown ids are dropped; never a throw
  const r = await page.evaluate(([f]) => {
    const L = s => JSON.parse(JSON.stringify(window.__bb.loadProgress(s)));
    return { fresh: L(null).owned, granted: L({ finds: f }).owned, broken: [null, "x", 7, [], { extra: "scarf", dadExtra: { a: 1 } }, { extra: ["nope", 5, "none"] }].map(o => L({ owned: o }).owned) };
  }, [datedAt(PARK, D)]);
  expect([r.fresh.extra, r.fresh.dadExtra], "a fresh progress owns none").toEqual([[], []]);
  expect([r.granted.extra, r.granted.dadExtra], "a full Park page gives its two").toEqual([["starshades"], ["partyhat"]]);
  expect(r.broken.map(o => [o.extra, o.dadExtra]), "a broken field is nothing owned").toEqual(Array(6).fill([[], []]));
  // a stored save: the grant on load (owned lacks them), the worn extras by id, a worn one that is not owned goes to none, an unknown id is held and written back
  await putStorage(page, { "bebebe-save": { version: 3, progress: { finds: datedAt(PARK, D), secrets: {}, owned: { hats: [], jackets: [], pants: [], big: [], extra: ["scarf"] } },
    outfits: { p1: { hair: "brown", hat: "cap", jacket: "tshirt", pants: "jeans", extra: "starshades" }, p2: { hair: "blonde", hat: "none", jacket: "hoodie", pants: "shorts", extra: "snorkel" }, big: "dad", dadExtra: "partyhat" } } });
  await reloadGame(page);
  expect((await state()).owned, "granted on load; what the save owned stays").toEqual([["scarf", "starshades"], ["partyhat"]]);
  expect((await state()).saved, "p1 wears the star sunglasses (index 1), p2 the snorkel it does not own: none; Dad wears the party hat").toEqual([1, 0, 1]);
  await write();
  const s1 = await storedSave(page);
  expect([s1.progress.owned.extra, s1.progress.owned.dadExtra, s1.outfits.p1.extra, s1.outfits.p2.extra, s1.outfits.dadExtra], "stored by id").toEqual([["scarf", "starshades"], ["partyhat"], "starshades", "none", "partyhat"]);
  await putStorage(page, { "bebebe-save": { version: 3, progress: { owned: { extra: ["scarf", "wig-from-the-future"], dadExtra: ["lei"] } }, outfits: { p1: { extra: "wig-from-the-future" }, p2: { extra: 7 }, dadExtra: ["lei"] } } });
  await reloadGame(page);
  expect(await state(), "a broken or unknown id wears none, owned unknown ids are not shown").toEqual({ owned: [["scarf"], ["lei"]], saved: [0, 0, 0] });
  await write();
  const s2 = await storedSave(page);
  expect([s2.progress.owned.extra, s2.outfits.p1.extra], "a newer build's ids are written back").toEqual([["scarf", "wig-from-the-future"], "wig-from-the-future"]);
  // a save from before extras: no fields, none worn, none owned
  await putStorage(page, { "bebebe-save": { version: 3, progress: { coins: 5 }, outfits: { p1: { hair: "brown", hat: "cap", jacket: "tshirt", pants: "jeans" } } } });
  await reloadGame(page);
  expect(await state(), "an old save").toEqual({ owned: [[], []], saved: [0, 0, 0] });
  // the merge (an old key written after the migration): the extras join, and a page the merged finds complete grants its items
  await putStorage(page, { "bebebe-save": { version: 3, progress: { owned: { extra: ["scarf"] }, finds: datedAt(FIELD.slice(0, 5), D) }, outfits: { p1: { extra: "scarf" } } } });
  await reloadGame(page);
  await page.evaluate(([f, d]) => { localStorage.setItem("bebebe-progress", JSON.stringify({ finds: { [f]: d }, owned: { extra: ["moustache"], dadExtra: ["lei"] } })); }, [FIELD[5], D]);
  await reloadGame(page);
  expect(await state(), "the union of the owned, the sixth sticker completes the Field page; the scarf is still worn").toEqual({ owned: [["scarf", "moustache", "facepaint"], ["lei", "sweatband"]], saved: [6, 0, 0] });
  // reset clears them and the worn ones; its copy holds them; undo restores
  await write();
  await page.evaluate(() => window.__bb.resetProgress());
  expect(await state(), "reset: none owned, none worn").toEqual({ owned: [[], []], saved: [0, 0, 0] });
  const sr = await storedSave(page);
  expect([sr.progress.owned.extra, sr.progress.owned.dadExtra, sr.outfits.p1.extra, sr.outfits.dadExtra], "and the stored save").toEqual([[], [], "none", "none"]);
  const copy = await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-reset")).save.progress.owned);
  expect([copy.extra, copy.dadExtra], "the copy before the reset holds them").toEqual([["scarf", "moustache", "facepaint"], ["lei", "sweatband"]]);
  await page.evaluate(async () => { await (await import("./src/client/save.js")).restoreCopy("reset"); });
  expect(await state(), "undo brings them back, and the scarf worn").toEqual({ owned: [["scarf", "moustache", "facepaint"], ["lei", "sweatband"]], saved: [6, 0, 0] });
  // erase all data: the only save key left is the marker
  await page.evaluate(async () => { await (await import("./src/client/save.js")).eraseAll(); });
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-save"))), "nothing of the extras stays").toEqual(["bebebe-save-erased"]);
  expect(errors).toEqual([]);
});
