// SPEC-078: accessories for the kids (slot `extra`) and for Dad (slot `dadExtra`), earned from the album and the Book of secrets, never sold.
// The data (AC 1–2) and the 3D parts (AC 8) in the first test (the pictures are checked there when step 4 brings them); the wardrobe rows (AC 6–7) below.
const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect } = require("./pw");
const { openGame, frames, softly, storedSave, reloadGame } = require("./helpers");

const core = () => import(pathToFileURL(path.join(__dirname, "..", "src", "core", "index.js")).href);
// AC 1–2: [id, from, en, ru]
const KIDS = [["none", "free", "None", "Ничего"], ["starshades", "page:park", "Star sunglasses", "Очки-звёздочки"], ["facepaint", "page:field", "Team face paint", "Боевая раскраска"],
  ["moustache", "page:city", "Funny moustache", "Смешные усы"], ["noseglasses", "page:school", "Nose glasses", "Очки с носом"], ["snorkel", "page:beach", "Snorkel mask", "Маска с трубкой"],
  ["scarf", "page:winter", "Winter scarf", "Тёплый шарф"], ["clownnose", "secrets:4", "Clown nose", "Нос клоуна"], ["cupcakehat", "secrets:12", "Mini cupcake", "Мини-пирожное"]];
const DAD = [["none", "free", "None", "Ничего"], ["partyhat", "page:park", "Party hat", "Праздничный колпак"], ["sweatband", "page:field", "Sweatband", "Спортивная повязка"],
  ["chefhat", "page:city", "Chef's hat", "Поварской колпак"], ["gradcap", "page:school", "Graduation cap", "Шапочка выпускника"], ["lei", "page:beach", "Flower necklace", "Цветочные бусы"],
  ["earmuffs", "page:winter", "Earmuffs", "Наушники-грелки"], ["curlers", "secrets:8", "Hair curlers", "Бигуди"], ["cupcakecrown", "secrets:12", "Cupcake crown", "Корона-пирожное"]];
const rows = list => list.map(q => [q.id, q.from, q.name.en, q.name.ru]);

// AC 8: a 3D part each — a fresh model measured on a rendered page: its parts exist and touch the head (the box of the part against the head's, with a hand's width to spare); Dad's hats stand on the top of his head
const probe = (page, kind, id, opt) => page.evaluate(([k, i, o]) => window.__bb.extra3D(k, i, o), [kind, id, opt]);
const near = (b, h) => [0, 1, 2].every(a => b.min[a] <= h[a] + 0.15 && b.max[a] >= -h[a] - 0.15);
async function kidParts(page, soft, EXTRAS) {
  const R = 0.27;
  expect(await probe(page, "kid", "none"), "none has no part").toBeNull();
  for (const q of EXTRAS.slice(1)) {
    const p = await probe(page, "kid", q.id, {});
    soft(p && [p.id, p.meshes > 0], `kid ${q.id}: a part`).toEqual([q.id, true]);
    if (p) soft(near(p, [R, R, R]), `kid ${q.id}: on the head ${JSON.stringify(p)}`).toBe(true);
  }
  const hat = id => page.evaluate(i => window.__bb.wardrobe().hat.findIndex(h => h.id === i), id);
  const pirate = await hat("pirate"), viking = await hat("viking");
  const strap = async h => (await probe(page, "kid", "snorkel", { hat: h })).meshes;
  soft(await strap(pirate), "the pirate's bandana hides the snorkel's strap: one part less").toBe((await strap(0)) - 1);
  const away = async h => { const p = await probe(page, "kid", "cupcakehat", { hat: h }); return Math.hypot(p.min[0] + p.max[0], p.min[1] + p.max[1]) / 2; };
  soft(await away(viking), "the cupcake sits beside a hat with a dome, farther out than on a bare head").toBeGreaterThan((await away(0)) + 0.02);
}
async function dadParts(page, soft, BIG_SKINS, DAD_EXTRAS) {
  const HATS_ON = ["partyhat", "chefhat", "gradcap", "cupcakecrown"], P = await page.evaluate(() => window.__bb.CFG.DAD_EXTRA_LOOK);
  for (const sk of BIG_SKINS.map(b => b.id)) {
    const top = { ...P.base, ...P[sk] }.top;
    for (const q of DAD_EXTRAS.slice(1)) {
      const p = await probe(page, "dad", q.id, { skin: sk });
      soft(p && [p.id, p.meshes > 0], `${sk} ${q.id}: a part`).toEqual([q.id, true]);
      if (!p) continue;
      soft(near(p, [0.5, Math.max(0.5, top), 0.5]), `${sk} ${q.id}: on the head ${JSON.stringify(p)}`).toBe(true);
      if (HATS_ON.includes(q.id)) soft(p.min[1] > top - 0.25 && p.min[1] < top + 0.02, `${sk} ${q.id}: stands on the top of the head (${top}): ${p.min[1]}`).toBe(true);
    }
  }
}

test("16 items, each with a reward source, a picture and a 3D part", async ({ page }) => {
  const { BIG_SKINS, EXTRAS, DAD_EXTRAS, SLOTS, WORLDS, CFG } = await core();
  expect(rows(EXTRAS), "the kids' eight and none, in the order of the spec").toEqual(KIDS);
  expect(rows(DAD_EXTRAS), "Dad's eight and none").toEqual(DAD);
  expect(EXTRAS.length + DAD_EXTRAS.length - 2, "sixteen items besides the two nones").toBe(16);
  expect(SLOTS.extra, "the kids' slot").toBe(EXTRAS);
  expect(EXTRAS[0].id + DAD_EXTRAS[0].id, "none is the first of each list (a missing id in a save means none)").toBe("nonenone");
  for (const q of [...EXTRAS, ...DAD_EXTRAS]) {
    expect(Object.keys(q.name).sort(), `${q.id}: a name in four languages`).toEqual(["en", "es", "pt", "ru"]);
    for (const l of ["en", "es", "pt", "ru"]) expect(q.name[l].length, `${q.id} ${l}`).toBeGreaterThan(0);
    expect(q.price, `${q.id}: never sold`).toBeUndefined();
    const [kind, what] = q.from.split(":");
    if (kind === "page") expect(WORLDS, `${q.id}: a world's page`).toContain(what);
    else if (kind === "secrets") expect(CFG.SECRET_REWARDS, `${q.id}: a count of the Book`).toContain(Number(what));
    else expect(q.from, `${q.id}: free`).toBe("free");
  }
  const ids = [...EXTRAS, ...DAD_EXTRAS].map(q => q.id);
  expect(new Set(EXTRAS.map(q => q.id)).size + new Set(DAD_EXTRAS.map(q => q.id)).size, "unique ids in each list").toBe(ids.length);
  // every world's page gives one thing to the kids and one to Dad; each Book count gives at least one
  for (const w of WORLDS.slice(0, 6)) expect([EXTRAS, DAD_EXTRAS].map(l => l.filter(q => q.from === "page:" + w).length), w).toEqual([1, 1]);
  for (const n of CFG.SECRET_REWARDS) expect([EXTRAS, DAD_EXTRAS].reduce((a, l) => a + l.filter(q => q.from === "secrets:" + n).length, 0), `secrets ${n}`).toBeGreaterThan(0);
  // AC 8: a 3D part each
  const errors = await openGame(page);
  const soft = softly();
  await kidParts(page, soft, EXTRAS);
  await dadParts(page, soft, BIG_SKINS, DAD_EXTRAS);
  soft.done();
  expect(errors).toEqual([]);
});

// AC 8: the accessory is worn in the game — a kid's, Dad's (not on a boss level), a bot never
test("an owned accessory is worn in the game: the kid's and Dad's, not a bot's, not a boss's", async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate(() => {
    const b = window.__bb;
    b.progress.owned.extra.push("clownnose"); b.progress.owned.dadExtra.push("curlers");
    b.cycleOutfit("p1", "extra", 7); b.cycleBig(7, "dadExtra");
    const tag = who => { const m = b.model(who); return m && m.extra ? m.extra.userData.extra : null; };
    b.world = "park"; b.level = 3; b.startGame(1);
    const level = { kid: tag(0), bot: tag(1), dad: tag("big") };
    b.level = 20; b.startGame(1);
    return { level, boss: tag("big") };
  });
  expect(r.level, "p1 wears the clown nose, a bot nothing, Dad the curlers").toEqual({ kid: "clownnose", bot: null, dad: "curlers" });
  expect(r.boss, "a boss keeps his look").toBeNull();
  expect(errors).toEqual([]);
});

// AC 6–7: the rows of the wardrobe — a fifth row for each kid, a second for Dad; a locked accessory has no buy button and says what earns it; 🎲 picks owned ones only; the Progress count
const WARDROBE = page => page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.CFG.MONETIZATION.enforce = false; b.resetMenus(); b.openShop("home", "wardrobe"); });
const tap = async (page, id) => { expect(await page.evaluate(i => window.__bb.tapButton(i), id), `a button ${id}`).toBe(true); await frames(page); };
const plate = (page, key) => page.evaluate(k => (window.__bb.hudRects.find(r => r.id === "extra-lock:" + k) || {}).text ?? null, key);
const worn = page => page.evaluate(() => { const o = window.__bb.outfits; return { shown: [o.shown.p1.extra, o.shown.dadExtra], saved: [o.saved.p1.extra, o.saved.dadExtra] }; });
for (const [name, query] of [["desktop", ""], ["phone 667", "?phone=1"]]) {
  test(`the wardrobe's Extra rows: locked line, no buy button, try-on that is not kept (${name})`, async ({ page }) => {
    if (query) await page.setViewportSize({ width: 667, height: 375 });
    const errors = await openGame(page, { query });
    await WARDROBE(page);
    await frames(page);
    expect(await page.evaluate(() => ["cycle:p1:extra:-1", "cycle:p1:extra:1", "cycle:big:dadExtra:-1", "cycle:big:dadExtra:1", "random:big"].filter(id => !window.__bb.buttonRects.some(r => r.id === id))), "the buttons of the rows").toEqual([]);
    expect(await plate(page, "p1"), "none: no line").toBeNull();
    await tap(page, "cycle:p1:extra:1");                                              // star sunglasses: the Park page
    expect(await plate(page, "p1")).toBe("🔒 Complete the Park page of the album");
    expect(await page.evaluate(() => window.__bb.buttonRects.some(r => /^buy-look/.test(r.id || ""))), "no buy button for an accessory").toBe(false);
    expect(await worn(page), "tried on, not kept").toEqual({ shown: [1, 0], saved: [0, 0] });
    await tap(page, "cycle:p1:extra:1");
    expect(await plate(page, "p1")).toBe("🔒 Complete the Football field page of the album");
    for (let i = 0; i < 5; i++) await tap(page, "cycle:p1:extra:1");                    // … up to the clown nose
    expect(await plate(page, "p1"), "the Book gives it").toBe("🔒 Find 4 secrets");
    await page.evaluate(() => window.__bb.setLang("ru")); await frames(page);
    expect(await plate(page, "p1")).toBe("🔒 Найди секретов: 4");
    await page.evaluate(() => window.__bb.setLang("en"));
    await tap(page, "cycle:big:dadExtra:1");
    expect(await plate(page, "big"), "Dad's: the party hat, the Park page").toBe("🔒 Complete the Park page of the album");
    expect((await worn(page)).saved, "not kept").toEqual([0, 0]);
    // a world the purchase closes: the gift, not the padlock
    await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; });
    await tap(page, "cycle:big:dadExtra:1");                                          // the Football field's sweatband
    expect(await plate(page, "big")).toBe("🎁 Complete the Football field page of the album");
    // owned: worn and kept, no line
    await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = false; window.__bb.progress.owned.extra.push("starshades"); window.__bb.progress.owned.dadExtra.push("sweatband"); });
    await tap(page, "cycle:p1:extra:1"); await tap(page, "cycle:p1:extra:-1");         // 7 → 0 … page through to the star sunglasses
    await page.evaluate(() => { const b = window.__bb; b.cycleOutfit("p1", "extra", 1 - b.outfits.shown.p1.extra); });
    await frames(page);
    expect(await plate(page, "p1"), "owned: no line").toBeNull();
    expect((await worn(page)).saved[0], "owned: kept").toBe(1);
    expect(errors).toEqual([]);
  });
}

// SPEC-081 AC 3: a Buy note up (not enough coins, then "Tap again") while a locked accessory is tried on: the Extra row's arrows stay where they were, and no label of the row takes the note's place
test("the phone wardrobe's Extra arrows stay put with a Buy note up", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openGame(page, { query: "?phone=1" });
  await WARDROBE(page);
  const state = () => page.evaluate(() => { const b = window.__bb, q = b.buttonRects.find(r => r.id === "cycle:p1:extra:1"); return { y: q.y, note: b.hudRects.some(r => r.id === "look-note:p1"), lock: b.hudRects.some(r => r.id === "extra-lock:p1") }; });
  await page.evaluate(() => { const b = window.__bb; b.cycleOutfit("p1", "extra", 1); });   // the star sunglasses: locked
  await frames(page);
  const before = await state();
  expect([before.note, before.lock], "a locked accessory alone: its plate").toEqual([false, true]);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 0; b.cycleOutfit("p1", "hat", b.wardrobe().hat.findIndex(q => q.price > 0 && !b.progress.owned.hats.includes(q.id)) - b.outfits.shown.p1.hat); });   // a hat to buy: "Not enough coins"
  await frames(page);
  const poor = await state();
  expect(poor.note, "the Buy note is up").toBe(true);
  expect(poor.y, "the arrows did not move").toBe(before.y);
  await page.evaluate(() => { window.__bb.progress.coins = 500; });
  await frames(page);
  await tap(page, "buy-look:p1");   // the first tap only asks: "Tap again"
  const armed = await state();
  expect([armed.note, armed.y], "the Buy button armed: the note, the arrows in place").toEqual([true, before.y]);
  expect(errors).toEqual([]);
});

test("🎲 picks accessories from the owned ones and none; Dad's dice changes only his accessory; the Progress count has the accessories", async ({ page }) => {
  const errors = await openGame(page, { sim: true });   // (logic only: no frame is drawn)
  await WARDROBE(page);
  const r = await page.evaluate(() => {
    const b = window.__bb, before = b.clothesCount();
    b.progress.owned.extra.push("moustache", "scarf"); b.progress.owned.dadExtra.push("lei");
    const seen = { kid: new Set(), dad: new Set(), look: new Set() };
    for (let i = 0; i < 80; i++) { b.randomOutfit("p1"); b.randomOutfit("big"); seen.kid.add(b.outfits.saved.p1.extra); seen.dad.add(b.outfits.saved.dadExtra); seen.look.add(b.outfits.saved.big); }
    return { before, after: b.clothesCount(), kid: [...seen.kid].sort(), dad: [...seen.dad].sort(), look: [...seen.look], W: b.wardrobe() };
  });
  expect(r.kid, "none, the moustache (3) and the scarf (6): never a locked one").toEqual([0, 3, 6]);
  expect(r.dad, "none and the flower necklace (5)").toEqual([0, 5]);
  expect(r.look.length, "his look stays as it was").toBe(1);
  expect(r.before[1], "m counts the nine of each list").toBe(12 + 15 + 10 + 6 + 9 + 9);
  expect(r.after, "n counts the owned ones").toEqual([r.before[0] + 3, r.before[1]]);
  expect(errors).toEqual([]);
});

// ---------- AC 3, 5, 8: the rewards on the album and the Book pages, "Try it on", the red dot, the sprites ----------
const MIN = 60_000, ago = n => new Date(Date.now() - n * MIN).toISOString();
const PARK = ["park-3", "park-6", "park-9", "park-12", "park-15", "park-18"];
const SECRET_IDS = ["sleepy", "dizzy", "grouphug", "doublekiss", "banana2", "closecall", "puddles", "goal", "icecream", "statues", "surf", "snowdad"];
// the progress as a load makes it (the grant included): the finds / secrets given, the album seen a minute ago
const load = (page, finds, secrets, extra = {}) => page.evaluate(([f, s, e]) => {
  const b = window.__bb;
  b.setProgress({ finds: Object.fromEntries(f.map(([id, at]) => [id, at])), secrets: Object.fromEntries(s.map(([id, at]) => [id, at])), seen: { albumAt: new Date().toISOString(), ...e }, lastWorld: "park", worlds: Object.fromEntries(b.MAIN_WORLDS.map(w => [w, { unlocked: 20, stars: {}, won: {} }])) });
  b.CFG.MONETIZATION.enforce = false; b.resetMenus();
}, [finds, secrets, extra]);
const open = async (page, tab, pageNo) => { await page.evaluate(([t, n]) => { const b = window.__bb; b.openShop("home", t); if (n !== undefined) b.showAlbumPage(n); }, [tab, pageNo]); await frames(page); };
const info = page => page.evaluate(() => window.__bb.albumInfo);
const hud = (page, id) => page.evaluate(i => (window.__bb.hudRects.find(r => r.id === i) || {}).text ?? null, id);
const hasButton = (page, id) => page.evaluate(i => window.__bb.buttonRects.some(r => r.id === i), id);
const wornNow = page => page.evaluate(() => { const o = window.__bb.outfits; return { tab: window.__bb.shopTab, mode: window.__bb.mode, shown: [o.shown.p1.extra, o.shown.dadExtra], saved: [o.saved.p1.extra, o.saved.dadExtra] }; });

test("a world's page: silhouettes of its two accessories until the page is full, then 'New in the wardrobe!' and 'Try it on', which wears the kid's one in the wardrobe", async ({ page }) => {
  const errors = await openGame(page);
  await load(page, PARK.slice(0, 5).map(id => [id, ago(5)]), []);
  await open(page, "album");
  expect((await info(page)).reward, "five of six: the two, not earned").toEqual({ items: ["starshades", "partyhat"], earned: false });
  expect([await hud(page, "album:new"), await hasButton(page, "album:try"), await hud(page, "album:done")], "no line, no button, no stamp").toEqual([null, false, null]);
  await load(page, PARK.map(id => [id, ago(1)]), []);
  await open(page, "album");
  expect((await info(page)).reward).toEqual({ items: ["starshades", "partyhat"], earned: true });
  expect([await hud(page, "album:done"), await hud(page, "album:new"), await hasButton(page, "album:try")]).toEqual(["Complete!", "New in the wardrobe!", true]);
  expect(await page.evaluate(() => window.__bb.buttonRects.find(r => r.id === "album:try").text), "the button says it").toBe("Try it on");
  await page.evaluate(() => window.__bb.tapButton("album:try")); await frames(page);
  expect(await wornNow(page), "the wardrobe, player 1 wears the star sunglasses (index 1), Dad nothing").toEqual({ tab: "wardrobe", mode: "shop", shown: [1, 0], saved: [1, 0] });
  expect(await hud(page, "extra-lock:p1"), "worn, not a locked line").toBeNull();
  expect(errors).toEqual([]);
});

test("the Book's three slots (4, 8, 12 secrets): silhouettes until earned, then 'Try it on' on the row of the item — Dad's curlers for 8, the kid's cupcake for 12", async ({ page }) => {
  const errors = await openGame(page);
  const secrets = n => SECRET_IDS.slice(0, n).map((id, i) => [id, ago(20 - i)]);
  await load(page, [], secrets(5));
  await open(page, "album", 6);
  expect((await info(page)).rewards, "five secrets: the first slot only").toEqual([{ n: 4, items: ["clownnose"], earned: true }, { n: 8, items: ["curlers"], earned: false }, { n: 12, items: ["cupcakehat", "cupcakecrown"], earned: false }]);
  expect([await hasButton(page, "album:try:0"), await hasButton(page, "album:try:1"), await hud(page, "album:need:1"), await hud(page, "album:need:2")]).toEqual([true, false, "Find 8 secrets", "Find 12 secrets"]);
  await page.evaluate(() => window.__bb.tapButton("album:try:0")); await frames(page);
  expect((await wornNow(page)).shown, "the clown nose (7) on player 1").toEqual([7, 0]);
  await load(page, [], secrets(8)); await open(page, "album", 6);
  expect(await hasButton(page, "album:try:1")).toBe(true);
  await page.evaluate(() => window.__bb.tapButton("album:try:1")); await frames(page);
  expect(await wornNow(page), "8 secrets: Dad's curlers (7) on his row (the kid still wears the clown nose, also 7)").toEqual({ tab: "wardrobe", mode: "shop", shown: [7, 7], saved: [7, 7] });
  await load(page, [], secrets(12)); await open(page, "album", 6);
  await page.evaluate(() => window.__bb.tapButton("album:try:2")); await frames(page);
  expect((await wornNow(page)).shown[0], "12 secrets: the kid's cupcake (8) — both are given, the kid's is tried").toBe(8);
  expect(errors).toEqual([]);
});

test("the red dot: a new accessory shows it on the Character button and the Wardrobe tab until the wardrobe is opened; a load does not bring it back; a later reward does", async ({ page }) => {
  const errors = await openGame(page);
  const dots = async mode => { await page.evaluate(m => { const b = window.__bb; b.resetMenus(); if (m === "home") b.mode = "home"; else b.openShop("home", m); }, mode); await frames(page); return (await info(page)).dots; };
  await load(page, PARK.map(id => [id, ago(1)]), []);
  expect(await dots("home"), "a page full a minute ago, the wardrobe never opened (the album was seen)").toEqual(["home:shop"]);
  expect(await dots("items"), "the Wardrobe tab too").toEqual(["tab:wardrobe"]);
  expect(await dots("wardrobe"), "opening the wardrobe clears it").toEqual([]);
  expect(await dots("home")).toEqual([]);
  expect((await storedSave(page)).progress.seen.wardrobeAt, "seen, and saved").toMatch(/^\d{4}-\d\d-\d\dT/);
  await reloadGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; }); await frames(page);
  expect((await info(page)).dots, "a load recomputes the grant but the reward is not new").toEqual([]);
  // a reward earned after the wardrobe was seen: the Field's page now
  await page.evaluate(() => { const b = window.__bb, at = new Date().toISOString(); for (const id of ["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"]) b.progress.finds[id] = at; b.progress.seen.albumAt = new Date(Date.now() + 5000).toISOString(); });
  await page.evaluate(() => { window.__bb.progress.finds["field-3"] = new Date(Date.now() + 1000).toISOString(); window.__bb.save.queue(); });
  await frames(page);
  expect((await info(page)).dots, "the newest reward is later than the wardrobe was seen").toEqual(["home:shop"]);
  expect(errors).toEqual([]);
});

test("the sixteen sprites are lazy: none resident, all named, and the album page and the wardrobe ask for the ones they draw", async ({ page }) => {
  const errors = await openGame(page);
  const { EXTRAS, DAD_EXTRAS } = await core();
  const ids = [...EXTRAS, ...DAD_EXTRAS].filter(q => q.id !== "none").map(q => "extra_" + q.id);
  expect(ids.length).toBe(16);
  const r = await page.evaluate(n => ({ missing: n.filter(i => !window.__bb.ART_NAMES.includes(i)), resident: n.filter(i => window.__bb.ART_RESIDENT.includes(i)) }), ids);
  expect(r, "all in the list, none resident").toEqual({ missing: [], resident: [] });
  await load(page, PARK.map(id => [id, ago(1)]), []);
  await open(page, "album");
  await page.waitForFunction(() => window.__bb.artUse.extra_starshades > 0 && window.__bb.artUse.extra_partyhat > 0, null, { timeout: 20000 });
  await page.evaluate(() => { const b = window.__bb; b.progress.owned.extra.push("moustache"); b.resetMenus(); b.openShop("home", "wardrobe"); b.cycleOutfit("p1", "extra", 2); });   // (opening it tries on the newest: the star sunglasses, 1; two on is the moustache)
  await page.waitForFunction(() => window.__bb.artUse.extra_moustache > 0, null, { timeout: 20000 });
  expect(errors).toEqual([]);
});

// AC 8: the end screens show the game's own models — the kid's accessory and Dad's stay on them (a boss level has none)
test("the win screen: the kid's accessory and Dad's are still worn", async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate(() => {
    const b = window.__bb, tag = who => { const m = b.model(who); return m && m.extra ? m.extra.userData.extra : null; }, out = {};
    b.progress.owned.extra.push("scarf"); b.progress.owned.dadExtra.push("lei");
    b.cycleOutfit("p1", "extra", 6); b.cycleBig(5, "dadExtra");
    b.world = "park"; b.level = 3; b.startGame(1);
    b.giveReward(true); b.mode = "win"; b.drawNow(); out.win = [tag(0), tag("big")];
    return out;
  });
  expect(r, "the scarf and the garland on both").toEqual({ win: ["scarf", "lei"] });
  expect(errors).toEqual([]);
});

// what is worn right now: the shown picks, the 3D models of the game on screen (the preview game of the menus or the level) and the look the Room would be told
const wornState = page => page.evaluate(async () => {
  const b = window.__bb, tag = who => { const m = b.model(who); return m && m.extra ? m.extra.userData.extra : null; }, look = (await import("./src/client/online/net.js")).lookMsg().look;
  return { shown: [b.outfits.shown.p1.extra, b.outfits.shown.dadExtra], saved: [b.outfits.saved.p1.extra, b.outfits.saved.dadExtra], models: [tag(0), tag("big")], sent: [look.extra, look.dadExtra] };
});

// a locked accessory is only tried on: starting a level or leaving the wardrobe takes it off — never played, never told to the Room
test("a locked accessory tried on is taken off when a level starts and when the wardrobe is left", async ({ page }) => {
  const errors = await openGame(page);
  const state = async () => { const { shown, models, sent } = await wornState(page); return { shown, models, sent }; };
  const tryOn = () => page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.resetMenus(); b.openShop("home", "wardrobe"); b.cycleOutfit("p1", "extra", 2); b.cycleBig(2, "dadExtra"); });
  await tryOn();
  expect(await state(), "tried on: shown and worn in the preview game, not told (SPEC-083: the Room is told the kept look)").toEqual({ shown: [2, 2], models: ["facepaint", "sweatband"], sent: ["none", "none"] });
  await page.evaluate(() => { const b = window.__bb; b.startGame(1); });
  expect(await state(), "a level starts: both are off").toEqual({ shown: [0, 0], models: [null, null], sent: ["none", "none"] });
  await tryOn();
  await page.evaluate(() => { window.__bb.mode = "home"; }); await frames(page); await frames(page);
  expect(await state(), "the wardrobe is left: both are off").toEqual({ shown: [0, 0], models: [null, null], sent: ["none", "none"] });
  expect(errors).toEqual([]);
});

test("the red dot of a reward earned by a find dated an hour ahead (a fast clock) is gone once the wardrobe is opened", async ({ page }) => {
  const errors = await openGame(page);
  await load(page, PARK.map(id => [id, ago(-60)]), [], { albumAt: ago(-120) });   // (the album was seen after the finds: only the reward is new)
  await page.evaluate(() => { window.__bb.mode = "home"; }); await frames(page);
  expect((await info(page)).dots, "a reward from the future is new").toEqual(["home:shop"]);
  await open(page, "wardrobe");
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "home"; }); await frames(page);
  expect((await info(page)).dots, "seen: at the date of the reward, not at now").toEqual([]);
  expect(errors).toEqual([]);
});

test("the other tabs of the Character screen load the sprites of the page the Album opens on, so opening it never waits", async ({ page }) => {
  const errors = await openGame(page);
  await load(page, PARK.map(id => [id, ago(1)]), []);
  await open(page, "progress");
  await page.waitForFunction(() => !!window.__bb.art("extra_partyhat") && !!window.__bb.art("extra_starshades") && !!window.__bb.art("sticker_park_3"), null, { timeout: 20000 });
  expect(errors).toEqual([]);
});

// the Book with all twelve secrets has three Try-it-on buttons side by side: each size and language shows their words; with the text ×1.3 (a wide font) the phone's buttons turn into the wardrobe's picture
const SECRETS_ALL = SECRET_IDS.map((id, i) => [id, ago(20 - i)]);
const tryTexts = page => page.evaluate(() => window.__bb.buttonRects.filter(r => /^album:try:/.test(r.id)).map(r => r.text));
const bookAll = async (page, lang, scale = 1) => {
  await page.evaluate(([l, k]) => { window.__bb.setLang(l); window.__bb.CFG.TEXT_TEST_SCALE = k; }, [lang, scale]);
  await load(page, [], SECRETS_ALL);
  await open(page, "album", 6);
  await frames(page);
  return tryTexts(page);
};
for (const [name, query, sizes] of [["phone", "?phone=1", [[640, 360], [667, 375], [844, 390]]], ["desktop", "", [[1280, 720], [1920, 1080]]]]) {
  test(`the Book, all twelve secrets (${name}): every size and language has the words on its three buttons; a wide font (×1.3) gives the phone the picture`, async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page, { query });
    const lacking = [];
    for (const [w, h] of sizes) {
      await page.setViewportSize({ width: w, height: h });
      for (const lang of ["en", "es", "pt", "ru"]) {
        const texts = await bookAll(page, lang);
        if (texts.length !== 3 || !texts.every(t => /\p{L}{3}/u.test(t))) lacking.push(`${w}×${h} ${lang}: ${JSON.stringify(texts)}`);
      }
    }
    expect(lacking, "a size and a language whose three buttons are not all words").toEqual([]);
    if (name === "phone") {
      await page.setViewportSize({ width: 640, height: 360 });
      expect(await bookAll(page, "ru", 1.3), "a wide font: the wardrobe's picture instead of the words").toEqual(["👕", "👕", "👕"]);
    }
    await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; });
    expect(errors).toEqual([]);
  });
}

// ---------- SPEC-083: the accessories of the paid worlds come with the Full game ----------
const FIELD = ["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"];
const datedAll = (ids, n = 10) => ids.map((id, i) => [id, ago(n + i)]);
const FIELD_LOCK = "🎁 Complete the Football field page of the album";
// the Park's and the Field's pages full and every secret found, wearing the Field's face paint and sweatband (kept), then the purchase enforced on a free device
async function freeDevice(page, enforce = true) {
  await load(page, [...datedAll(PARK), ...datedAll(FIELD)], datedAll(SECRET_IDS), { wardrobeAt: ago(0) });   // (the wardrobe was seen: opening it tries on nothing by itself, SPEC-119)
  await page.evaluate(on => { const b = window.__bb; b.cycleOutfit("p1", "extra", 2); b.cycleBig(2, "dadExtra"); b.CFG.MONETIZATION.enforce = on; b.resetMenus(); }, enforce);
}
const startPark = page => page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); });
const pick = (page, slot, idx) => page.evaluate(([s, i]) => { const b = window.__bb; if (s === "extra") b.cycleOutfit("p1", "extra", i - b.outfits.shown.p1.extra); else b.cycleBig(i - b.outfits.shown.dadExtra, "dadExtra"); }, [slot, idx]);

test("enforce on, free device: a paid world's worn accessory is not drawn and not sent online; buying the Full game wears it again", async ({ page }) => {
  const errors = await openGame(page);
  await freeDevice(page, false);
  await startPark(page);
  expect(await wornState(page), "enforce off (the web beta): the Field's accessories are worn and sent, as in SPEC-078").toEqual({ shown: [2, 2], saved: [2, 2], models: ["facepaint", "sweatband"], sent: ["facepaint", "sweatband"] });
  await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; });
  await startPark(page);
  expect(await wornState(page), "a free device: drawn and sent as none, the save's choice kept").toEqual({ shown: [2, 2], saved: [2, 2], models: [null, null], sent: ["none", "none"] });
  await page.evaluate(() => window.__bb.resetMenus()); await frames(page);
  expect((await wornState(page)).models, "the menus' showcase too").toEqual([null, null]);
  expect(await page.evaluate(() => window.__bb.entitlement.set("full", "test")), "the Full game is bought").toBe(true);
  await startPark(page);
  expect(await wornState(page), "bought: the kept accessories are worn and sent at once — no new pick, no new find").toEqual({ shown: [2, 2], saved: [2, 2], models: ["facepaint", "sweatband"], sent: ["facepaint", "sweatband"] });
  await page.evaluate(() => window.__bb.entitlement.set("free", "test"));
  await pick(page, "extra", 1); await pick(page, "dadExtra", 1);   // the Park's page: free on every device
  await startPark(page);
  expect(await wornState(page), "the Park's star sunglasses and party hat are worn and sent").toEqual({ shown: [1, 1], saved: [1, 1], models: ["starshades", "partyhat"], sent: ["starshades", "partyhat"] });
  expect(errors).toEqual([]);
});

// a parents' code of a device with the Full game's accessories, read on a free one: the load fits the outfits to what the save owns — the accessories are owned, so the choice stays
test("enforce on, free device: loading a save (a parents' code) keeps the worn paid accessory in the save and still draws and sends none", async ({ page }) => {
  const errors = await openGame(page);
  await freeDevice(page);
  const imported = await page.evaluate(async () => {
    const b = window.__bb, save = await import("./src/client/save.js"), r = save.readCode(b.save.code());
    return r.ok && save.importSave(r.save);
  });
  expect(imported, "the code is read and loaded").toBe(true);
  await startPark(page);
  expect(await wornState(page), "after the load (the purchase enforced): the choice is kept, nothing is drawn or sent").toEqual({ shown: [2, 2], saved: [2, 2], models: [null, null], sent: ["none", "none"] });
  expect(await page.evaluate(() => window.__bb.progress.owned.extra), "the save still owns it").toContain("facepaint");
  expect(errors).toEqual([]);
});

// the Progress page draws the kid as he plays; the wardrobe's preview shows a try-on of what is kept
test("enforce on, free device: the Progress page's hero does not wear a held accessory (the wardrobe's preview shows it as a try-on)", async ({ page }) => {
  const errors = await openGame(page);
  const heroExtra = () => page.evaluate(async () => (await import("./src/client/three/previews.js")).outfitModel("p1")?.extra?.userData.extra ?? null);
  const at = async tab => { await page.evaluate(t => { const b = window.__bb; b.resetMenus(); b.openShop("home", t); }, tab); await frames(page); await frames(page); return heroExtra(); };
  await freeDevice(page);
  expect(await at("progress"), "held: none on the Progress page").toBeNull();
  expect(await at("wardrobe"), "the wardrobe's preview shows what is kept, as a try-on").toBe("facepaint");
  await page.evaluate(() => { window.__bb.entitlement.set("full", "test"); });
  expect(await at("progress"), "bought: worn").toBe("facepaint");
  expect(errors).toEqual([]);
});

test("enforce on, free device: the wardrobe shows an earned paid accessory locked with 🎁 (a try-on, never kept), and the dice skip the locked ones", async ({ page }) => {
  const errors = await openGame(page);
  await freeDevice(page);
  await page.evaluate(() => window.__bb.openShop("home", "wardrobe")); await frames(page);
  expect([await plate(page, "p1"), await plate(page, "big")], "the Field's accessories are kept but locked: the Full game opens them").toEqual([FIELD_LOCK, FIELD_LOCK]);
  await pick(page, "extra", 1); await frames(page);
  expect([await plate(page, "p1"), (await worn(page)).saved[0]], "the Park's star sunglasses: worn and kept, no line").toEqual([null, 1]);
  await pick(page, "extra", 2); await frames(page);
  expect([await plate(page, "p1"), (await worn(page)).saved[0]], "the face paint again: locked, only tried on").toEqual([FIELD_LOCK, 1]);
  await pick(page, "extra", 7); await frames(page);
  expect([await plate(page, "p1"), (await worn(page)).saved[0]], "4 secrets of the seven a free device can find: the clown nose is its own").toEqual([null, 7]);
  await pick(page, "extra", 8); await frames(page);
  expect([await plate(page, "p1"), (await worn(page)).saved[0]], "12 secrets need worlds it cannot play: 🎁").toEqual(["🎁 Find 12 secrets", 7]);
  const seen = await page.evaluate(() => { const b = window.__bb, kid = new Set(), dad = new Set(); for (let i = 0; i < 80; i++) { b.randomOutfit("p1"); b.randomOutfit("big"); kid.add(b.outfits.saved.p1.extra); dad.add(b.outfits.saved.dadExtra); } return { kid: [...kid].sort(), dad: [...dad].sort() }; });
  expect(seen, "the dice pick only none, the Park's and the clown nose; Dad's none and party hat").toEqual({ kid: [0, 1, 7], dad: [0, 1] });
  expect(errors).toEqual([]);
});

test("enforce on, free device: a full paid page's rewards show 🎁 and open the Full game card", async ({ page }) => {
  const errors = await openGame(page);
  await freeDevice(page);
  const card = async () => { const there = await page.evaluate(() => !!document.getElementById("fullgame")); if (there) await page.click("#fullgame [data-act=close]"); return there; };
  await open(page, "album", 1);
  expect((await info(page)).reward, "the Field's page is full: both items are earned").toEqual({ items: ["facepaint", "sweatband"], earned: true });
  expect([(await info(page)).gift, await hud(page, "album:new"), await hasButton(page, "album:try"), await hasButton(page, "album:gift")], "🎁 in place of 'New in the wardrobe!' and 'Try it on'").toEqual([true, null, false, true]);
  await page.evaluate(() => window.__bb.tapButton("album:gift")); await frames(page);
  expect(await card(), "a tap opens the Full game card").toBe(true);
  await open(page, "album", 0);
  expect([(await info(page)).gift, await hud(page, "album:new"), await hasButton(page, "album:try")], "the Park's page: as before").toEqual([false, "New in the wardrobe!", true]);
  await open(page, "album", 6);
  const book = await info(page);
  expect(book.rewards.map(q => q.earned), "all twelve secrets: the three rewards are earned").toEqual([true, true, true]);
  expect([book.giftSlots, await hasButton(page, "album:try:0"), await hasButton(page, "album:try:1"), await hasButton(page, "album:gift:1"), await hasButton(page, "album:gift:2")], "4 is the device's own; 8 and 12 come with the Full game").toEqual([[8, 12], true, false, true, true]);
  await page.evaluate(() => window.__bb.tapButton("album:gift:2")); await frames(page);
  expect(await card(), "a tap on a 🎁 slot opens the card").toBe(true);
  // 4 secrets earned, but four of them are of paid worlds: only three count here — not a gift (finding more of the free ones earns it), the need line stays
  await load(page, [], ["goal", "icecream", "statues", "surf", "sleepy", "dizzy", "grouphug"].map((id, i) => [id, ago(20 - i)]));
  await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; window.__bb.resetMenus(); });
  await open(page, "album", 6);
  expect([(await info(page)).giftSlots, await hasButton(page, "album:try:0"), await hud(page, "album:need:0")], "7 found, 3 of them count: the 4 waits for a free one, and the Book's 8 and 12 are 🎁 with their need line").toEqual([[8, 12], false, "Find 4 secrets"]);
  expect([await hasButton(page, "album:gift:1"), await hud(page, "album:need:1"), await hud(page, "album:need:2")], "not earned: the 🎁 and what it takes, like the wardrobe").toEqual([true, "Find 8 secrets", "Find 12 secrets"]);
  await open(page, "album", 1);
  expect([(await info(page)).reward.earned, (await info(page)).gift, await hasButton(page, "album:gift")], "a paid page not full yet: the 🎁 too").toEqual([false, true, true]);
  expect(errors).toEqual([]);
});

test("the new-reward dot ignores accessories the device cannot wear", async ({ page }) => {
  const errors = await openGame(page);
  const dots = async () => { await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "home"; }); await frames(page); return (await info(page)).dots; };
  await load(page, datedAll(FIELD, 1), []);
  expect(await dots(), "enforce off: the Field's page is a new reward").toEqual(["home:shop"]);
  await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; });
  expect(await dots(), "a free device cannot wear it: no dot").toEqual([]);
  await load(page, [...datedAll(FIELD, 1), ...datedAll(PARK, 1)], []);
  await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; });
  expect(await dots(), "the Park's page is its own: the dot").toEqual(["home:shop"]);
  expect(errors).toEqual([]);
});

test("enforce off: no accessory is locked by the purchase — usable is earned", async ({ page }) => {
  const errors = await openGame(page);
  await freeDevice(page, false);
  await page.evaluate(() => window.__bb.openShop("home", "wardrobe")); await frames(page);
  expect([await plate(page, "p1"), await plate(page, "big")], "the Field's accessories are worn: no locked line").toEqual([null, null]);
  await open(page, "album", 1);
  expect([(await info(page)).gift, await hasButton(page, "album:try"), await hasButton(page, "album:gift")]).toEqual([false, true, false]);
  await open(page, "album", 6);
  expect([(await info(page)).giftSlots, await hasButton(page, "album:gift:1")]).toEqual([[], false]);
  expect(errors).toEqual([]);
});

// SPEC-120: the first time the wardrobe opens after a reward, a "New in the wardrobe!" card lists the new items (the newest three, "+K more"), seen at once; "Try it on" wears the newest, OK / a tap beside / Back close it
const cardLines = page => page.evaluate(() => Object.fromEntries(window.__bb.hudRects.filter(r => r.id.startsWith("new-items:") && r.text !== undefined).map(r => [r.id.slice(10), r.text])));
const cardOpen = page => page.evaluate(() => window.__bb.newItems.length > 0 && window.__bb.cardRect !== null);
const wardrobeAfter = async (page, finds, secrets) => { await load(page, finds, secrets); await open(page, "wardrobe"); };
const BEACH_SECRETS = SECRET_IDS.slice(0, 12).map((id, i) => [id, ago(20 - i)]);   // all twelve: the 4, 8 and 12 rewards (three items for the kids, Dad's two) at once
for (const [name, query] of [["desktop", ""], ["phone 667", "?phone=1"]]) {
  test(`a new accessory opens the card: its name and owner, the dot gone, nothing put on (${name})`, async ({ page }) => {
    if (query) await page.setViewportSize({ width: 667, height: 375 });
    const errors = await openGame(page, { query });
    await wardrobeAfter(page, PARK.map(id => [id, ago(1)]), []);
    expect(await cardOpen(page), "the card is open").toBe(true);
    expect(await cardLines(page), "the Park's page: the kids' sunglasses and Dad's party hat (the kid's first, at one time)").toMatchObject({ "name:0": "Star sunglasses", "owner:0": "For the kids", "name:1": "Party hat", "owner:1": "For Dad", title: "New in the wardrobe!" });
    expect(await page.evaluate(() => window.__bb.buttonRects.map(r => r.id).filter(i => i.startsWith("new-items:")).sort()), "its buttons: close, Try it on, OK; no button of the wardrobe under it").toEqual(["new-items:close", "new-items:ok", "new-items:try"]);
    expect(await worn(page), "nothing is put on").toEqual({ shown: [0, 0], saved: [0, 0] });
    expect((await info(page)).dots, "the dot is gone").toEqual([]);
    await page.evaluate(() => { window.__bb.setLang("ru"); }); await frames(page);
    expect(await cardLines(page), "four languages").toMatchObject({ "name:1": "Праздничный колпак", "owner:1": "Для папы", "owner:0": "Для малышей" });
    await page.evaluate(() => { window.__bb.setLang("es"); }); await frames(page);
    expect((await cardLines(page))["name:0"]).toBe("Anteojos de estrellas");
    expect(errors).toEqual([]);
  });
}
test("a Dad's item alone: the card names the item and says it is Dad's", async ({ page }) => {
  const errors = await openGame(page);
  await wardrobeAfter(page, [], SECRET_IDS.slice(0, 8).map((id, i) => [id, ago(20 - i)]));
  const lines = await cardLines(page);
  expect([lines["name:0"], lines["owner:0"]], "the eight secrets: Dad's curlers are the newest").toEqual(["Hair curlers", "For Dad"]);
  expect(errors).toEqual([]);
});
test("Try it on wears the newest item (Dad's included) and closes the card", async ({ page }) => {
  const errors = await openGame(page);
  await wardrobeAfter(page, PARK.map(id => [id, ago(1)]), []);
  await tap(page, "new-items:try");
  expect([await cardOpen(page), await worn(page)], "the kid's sunglasses, the newest, are on, saved; the card is closed").toEqual([false, { shown: [1, 0], saved: [1, 0] }]);
  await wardrobeAfter(page, [], SECRET_IDS.slice(0, 8).map((id, i) => [id, ago(20 - i)]));
  await tap(page, "new-items:try");
  expect((await worn(page)).shown[1], "Dad's curlers").toBe(7);
  expect(errors).toEqual([]);
});
test("OK, the ✕, a tap beside the card and Back close it and leave what is worn alone; the card never comes back for the same items", async ({ page }) => {
  const errors = await openGame(page);
  const box = await page.locator("#game").boundingBox();
  const closers = {
    ok: () => tap(page, "new-items:ok"), close: () => tap(page, "new-items:close"), back: async () => { await page.evaluate(() => window.__bb.goBack()); await frames(page); },
    beside: async () => { await page.mouse.click(box.x + 4, box.y + 4); await frames(page); }, enter: async () => { await page.keyboard.press("Enter"); await frames(page); },
  };
  for (const [how, close] of Object.entries(closers)) {
    await wardrobeAfter(page, PARK.map(id => [id, ago(1)]), []);
    expect(await cardOpen(page), `${how}: open`).toBe(true);
    await close();
    expect([how, await cardOpen(page), await worn(page), await page.evaluate(() => [window.__bb.mode, window.__bb.shopTab])], `${how}: closed, nothing put on, still in the wardrobe`).toEqual([how, false, { shown: [0, 0], saved: [0, 0] }, ["shop", "wardrobe"]]);
  }
  await page.evaluate(() => window.__bb.shopTab = "items"); await frames(page);
  await page.evaluate(() => window.__bb.shopTab = "wardrobe"); await frames(page);
  expect(await cardOpen(page), "the tab again: seen, no card").toBe(false);
  await page.evaluate(() => window.__bb.closeShop()); await frames(page);
  await page.evaluate(() => window.__bb.openShop("home", "wardrobe")); await frames(page);
  expect([await cardOpen(page), (await info(page)).dots], "a later visit: no card, no dot").toEqual([false, []]);
  expect(errors).toEqual([]);
});
test("nothing under the card reacts: the tabs, the arrows and the keys of the wardrobe", async ({ page }) => {
  const errors = await openGame(page);
  await wardrobeAfter(page, PARK.map(id => [id, ago(1)]), []);
  expect(await page.evaluate(() => window.__bb.tapButton("tab:items")), "the tabs under the card are not there").toBe(false);
  expect(await page.evaluate(() => window.__bb.tapButton("cycle:p1:extra:1")), "nor the arrows").toBe(false);
  await page.keyboard.press("ArrowRight"); await frames(page);
  expect(await page.evaluate(() => [window.__bb.shopTab, window.__bb.newItems.length > 0]), "an arrow key does not turn the tab").toEqual(["wardrobe", true]);
  await page.keyboard.press("KeyT"); await frames(page);
  expect([await cardOpen(page), await worn(page)], "T: try it on").toEqual([false, { shown: [1, 0], saved: [1, 0] }]);
  expect(errors).toEqual([]);
});
test("more than three new items: the newest three and the line '+K more'", async ({ page }) => {
  const errors = await openGame(page);
  await wardrobeAfter(page, PARK.map(id => [id, ago(30)]), BEACH_SECRETS);
  const n = await page.evaluate(() => window.__bb.newItems.length), lines = await cardLines(page);
  expect(n, "the Park's two and the three of the Book of secrets and the four more").toBeGreaterThan(3);
  expect(Object.keys(lines).filter(q => q.startsWith("name:")).sort(), "three rows").toEqual(["name:0", "name:1", "name:2"]);
  expect(lines.more, "the rest").toBe(`+${n - 3} more`);
  await page.evaluate(() => { window.__bb.setLang("ru"); }); await frames(page);
  expect((await cardLines(page)).more, "four languages").toBe(`+${n - 3} ещё`);
  expect(errors).toEqual([]);
});
test("no new accessory: no card and the wardrobe as before", async ({ page }) => {
  const errors = await openGame(page);
  await WARDROBE(page); await frames(page);
  expect([await cardOpen(page), await page.evaluate(() => window.__bb.newItems)]).toEqual([false, []]);
  await load(page, PARK.map(id => [id, ago(1)]), [], { wardrobeAt: ago(0) });   // earned, but the wardrobe was seen after it
  await open(page, "wardrobe");
  expect([await cardOpen(page), (await worn(page)).shown], "seen: no card, nothing tried on").toEqual([false, [0, 0]]);
  expect(errors).toEqual([]);
});

test("the album's Try it on wears its own item, not the newest new one, when the wardrobe has never been opened", async ({ page }) => {
  const errors = await openGame(page);
  await load(page, [...PARK.map(id => [id, ago(5)]), ...["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"].map(id => [id, ago(1)])], []);
  await open(page, "album", 0);
  await page.evaluate(() => window.__bb.tapButton("album:try")); await frames(page);
  expect((await worn(page)).shown[0], "the Park's star sunglasses (1), not the Field's face paint (2), which is the newest").toBe(1);
  expect(await cardOpen(page), "the wardrobe opens with its card (the Field's page is new); OK leaves the sunglasses on").toBe(true);
  await tap(page, "new-items:ok");
  expect((await worn(page)).shown[0]).toBe(1);
  expect(errors).toEqual([]);
});
