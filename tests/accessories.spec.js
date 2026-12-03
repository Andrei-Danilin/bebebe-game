// SPEC-078: accessories for the kids (slot `extra`) and for Dad (slot `dadExtra`), earned from the album and the Book of secrets, never sold.
// The data (AC 1–2) and the 3D parts (AC 8) in the first test (the pictures are checked there when step 4 brings them); the wardrobe rows (AC 6–7) below.
const path = require("path");
const { pathToFileURL } = require("url");
const { test, expect } = require("./pw");
const { openGame, frames, softly } = require("./helpers");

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
    b.cycleOutfit("p1", "extra", 7); b.cycleDadExtra(7);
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

test("🎲 picks accessories from the owned ones and none; Dad's dice changes only his accessory; the Progress count has the accessories", async ({ page }) => {
  const errors = await openGame(page);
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
