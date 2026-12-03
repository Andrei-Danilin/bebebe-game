// SPEC-027: every piece of clothing has a picture (WARDROBE_ART), seven new clothes from art already drawn (appended to their
// lists: saved outfits are indexes), bots may wear them, the wardrobe and the "Clothes: n / m" count include them.
// Logic and data only: one shared sim page (the drawn checks are in look3d.spec.js and art.spec.js).
const base = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { expect } = base;
const path = require("path");
const fs = require("fs");
const { openGame, sharedPage, resetGame, softly } = require("./helpers");

const sharedSim = sharedPage();
const test = base.test.extend({
  simPage: async ({ browser }, use) => {
    const s = await sharedSim.get(browser, "wardrobe-sim", { viewport: { width: 960, height: 640 } }, p => openGame(p, { sim: true }));
    await resetGame(s.page);
    await use(s.page);
    expect(s.errors.splice(0)).toEqual([]);
  }
});
test.afterAll(async () => { await sharedSim.close(); });

// the seven new clothes (AC 4): list, id, picture, tier price, names
const NEW = [
  ["jacket", "bluezip", "jacket_blue_zip", 40, "Blue zip jacket", "Campera azul con cierre", "Blusa azul", "Синяя куртка на молнии"],
  ["jacket", "redzip", "jacket_red_zip", 40, "Red zip jacket", "Campera roja con cierre", "Blusa vermelha", "Красная куртка на молнии"],
  ["jacket", "rainbow", "jacket_stripes", 80, "Rainbow", "Arcoíris", "Arco-íris", "Радуга"],
  ["jacket", "magiccape", "jacket_cape", 150, "Magic cape", "Capa mágica", "Capa mágica", "Волшебный плащ"],
  ["jacket", "trench", "jacket_trench", 80, "Detective coat", "Gabardina de detective", "Sobretudo", "Плащ сыщика"],
  ["pants", "overalls", "pants_overalls", 80, "Overalls", "Jardinero", "Macacão", "Комбинезон"],
  ["pants", "striped", "pants_striped", 40, "Striped pants", "Pantalón rayado", "Calça listrada", "Полосатые штаны"]
];
// the lists as they were before SPEC-027 (the order an old save's indexes point into)
const OLD = {
  hat: ["none", "cap", "beanie", "crown", "bow", "flower", "ears", "headband", "tophat", "viking", "pirate", "glasses"],
  jacket: ["tshirt", "hoodie", "stripes", "purple", "pinkhoodie", "cape", "ninja", "sailor", "raincoat", "teal"],
  pants: ["jeans", "black", "red", "shorts", "green", "pinkshorts", "joggers", "purple"]
};

// AC 3: every hat (but "None"), jacket and pair of pants has a WARDROBE_ART entry whose sprite exists
test("every wardrobe item has a picture @fast", async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe();
    return { W, art: b.WARDROBE_ART, names: b.ART_NAMES };
  });
  const missing = [];
  for (const sl of ["hat", "jacket", "pants"]) for (const it of r.W[sl]) {
    if (sl === "hat" && it.id === "none") continue;
    const name = r.art[sl][it.id];
    if (!name) missing.push(`${sl} ${it.id}: no WARDROBE_ART entry`);
    else if (!r.names.includes(name) || !fs.existsSync(path.join(__dirname, "..", "assets", name + ".webp"))) missing.push(`${sl} ${it.id}: sprite ${name} missing`);
  }
  expect(missing).toEqual([]);
  // the spec's mapping of the 15 new pictures
  const want = { hat: { headband: "hat_ninja" },
    jacket: { tshirt: "jacket_tshirt", stripes: "jacket_orange_stripes", purple: "jacket_purple_zip", pinkhoodie: "jacket_pink_hoodie", cape: "jacket_hero_cape",
      ninja: "jacket_ninja", sailor: "jacket_sailor", raincoat: "jacket_raincoat", teal: "jacket_teal_zip" },
    pants: { black: "pants_black", red: "pants_red", green: "pants_green", pinkshorts: "pants_pink_shorts", purple: "pants_purple" } };
  for (const sl of Object.keys(want)) expect(r.art[sl]).toMatchObject(want[sl]);
  for (const [sl, id, pic] of NEW) expect(r.art[sl][id], `${sl} ${id}`).toBe(pic);
});

// AC 4: appended (old indexes keep their meaning), tier prices, names in every language
test("seven new clothes are appended with their tier prices and names in every language @fast", async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe();
    return { W, tiers: b.WARDROBE_TIERS, names: b.wardrobeNames() };
  });
  const soft = softly();
  for (const sl of ["hat", "jacket", "pants"]) soft(r.W[sl].slice(0, OLD[sl].length).map(q => q.id), `${sl}: the old items keep their indexes`).toEqual(OLD[sl]);
  soft(r.W.jacket.slice(OLD.jacket.length).map(q => q.id), "new jackets at the end").toEqual(NEW.filter(q => q[0] === "jacket").map(q => q[1]));
  soft(r.W.pants.slice(OLD.pants.length).map(q => q.id), "new pants at the end").toEqual(NEW.filter(q => q[0] === "pants").map(q => q[1]));
  soft(r.W.hat.length, "no new hats").toBe(OLD.hat.length);
  soft(r.tiers, "WARDROBE_TIERS unchanged").toEqual([40, 80, 150]);
  for (const [sl, id, , price, en, es, pt, ru] of NEW) {
    soft(r.W[sl].find(q => q.id === id)?.price, `${id} price`).toBe(price);
    soft(r.names[sl][id], `${id} names`).toEqual({ en, es, pt, ru });   // SPEC-028: + pt
  }
  soft.done();
});

// AC 4: a save from before SPEC-027 (indexes into the old lists, bought clothes by id) loads the same look
test("an old save wears the same clothes after the new ones are added", async ({ simPage: page }) => {
  const f = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "saves", "pre-spec-027.json"), "utf8"));
  const r = await page.evaluate(([outfits, prog]) => {
    const b = window.__bb, W = b.wardrobe(), o = b.loadOutfits(outfits), owned = b.loadProgress(prog).owned;
    const ids = pk => ({ hat: W.hat[o[pk].hat].id, jacket: W.jacket[o[pk].jacket].id, pants: W.pants[o[pk].pants].id });
    return { p1: ids("p1"), p2: ids("p2"), big: W.big[o.big].id, owned: JSON.parse(JSON.stringify(owned)) };
  }, [f.keys["bebebe-outfits"], f.keys["bebebe-progress"]]);
  expect(r).toEqual({ ...f.expect, owned: { ...f.expect.owned, extra: [], dadExtra: [] } });   // SPEC-078: no accessory owned
});

// AC 6: bots pick by index modulo the list length, so the new clothes turn up on bots too
test("bots may wear the new clothes @fast", async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe(), seen = { jacket: new Set(), pants: new Set() };
    for (let n = 1; n <= b.levelsPerWorld(); n++) {
      b.level = n;
      for (let i = 0; i < 4; i++) { const o = b.botOutfit(i); seen.jacket.add(W.jacket[o.jacket].id); seen.pants.add(W.pants[o.pants].id); }
    }
    b.level = 1;
    return { jacket: [...seen.jacket], pants: [...seen.pants] };
  });
  for (const [sl, id] of NEW) expect(r[sl], `a bot wears ${id} on some level`).toContain(id);
});

// AC 7: paging through a slot reaches every item (the new ones too); "Clothes: n / m" counts them
test("the wardrobe pages through the new clothes and the Progress count includes them @fast", async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe(), pages = {};
    b.mode = "shop"; b.shopTab = "wardrobe";
    for (const sl of ["jacket", "pants"]) {
      pages[sl] = [];
      for (let i = 0; i < W[sl].length; i++) { b.cycleOutfit("p1", sl, 1); pages[sl].push(W[sl][b.outfits.shown.p1[sl]].id); }
    }
    b.resetOutfits(); b.mode = "home";
    const before = b.clothesCount();
    b.progress.owned.jackets.push("rainbow"); b.progress.owned.pants.push("overalls");
    const after = b.clothesCount();
    return { W, pages, before, after };
  });
  for (const sl of ["jacket", "pants"]) expect([...r.pages[sl]].sort()).toEqual(r.W[sl].map(q => q.id).sort());
  const all = r.W.hat.length + r.W.jacket.length + r.W.pants.length + r.W.big.length + 18;   // SPEC-078: + the nine accessories of the kids and of Dad
  expect(all).toBe(12 + 15 + 10 + 6 + 18);
  expect(r.before[1]).toBe(all);
  expect(r.after).toEqual([r.before[0] + 2, all]);
});

// SPEC-012 AC 1d: changing an outfit, the Big One's look, a glove, the language or ending a try-on re-dresses the shown game —
// the same game object, nobody moved, no gameplay rng drawn (rngDraws of the local game stream), the new looks worn
test("wardrobe changes draw no game rng", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb;
    b.progress.coins = 9999; b.progress.inv.mittens = 3;
    b.world = "park"; b.level = 1; b.startGame(1);
    for (let i = 0; i < 30; i++) b.update(1 / 30);            // a game in play: the bots have moved, the rng has been drawn
    const game = b.game, draws = b.rngDraws, where = JSON.stringify(b.littles.map(l => [l.x, l.y, l.state])), look0 = JSON.stringify(b.littles[0].look);
    b.mode = "shop"; b.shopTab = "wardrobe";
    const changes = [() => b.cycleOutfit("p1", "hat", 1), () => b.cycleOutfit("p1", "jacket", 1), () => b.cycleOutfit("p1", "pants", -1),
      () => b.cycleOutfit("p1", "hair", 1), () => b.randomOutfit("p1"), () => b.cycleBig(1), () => b.setEquip(0, "mittens"),
      () => b.setLang("es"), () => b.setLang("en"), () => b.resetOutfits()];
    const after = [];
    for (const c of changes) { c(); after.push(b.rngDraws - draws); if (c === changes[0]) after.look = JSON.stringify(b.littles[0].look); }
    const out = { same: b.game === game, draws: [...after], redressed: after.look !== look0, moved: JSON.stringify(b.littles.map(l => [l.x, l.y, l.state])) !== where, n: changes.length };
    b.mode = "home";
    return out;
  });
  expect(r.n).toBe(10);
  expect(r.same, "the shown game is the same object (no buildGame / resetWorld)").toBe(true);
  expect(r.draws, "no gameplay rng drawn by any change").toEqual(Array(10).fill(0));
  expect(r.moved, "nobody moved").toBe(false);
  expect(r.redressed, "player 1 wears the new hat").toBe(true);
});
// SPEC-049 AC 7: a first purchase of a glove, or a refill of the worn one, re-dresses the menu kid at once (not at the next frame's stock sync)
test("buying mittens: the menu kid wears them at once, also when the worn pair is refilled", async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, out = {};
    b.progress.coins = 500; b.progress.equip[0] = "none"; b.progress.inv.mittens = 0;
    b.world = "park"; b.level = 1; b.resetWorld(1);
    out.before = b.littles[0].glove;
    b.buyGloves("mittens");
    out.first = b.littles[0].glove; out.stock = b.game.stock.gloves.mittens;
    b.littles[0].glove = "none";                                // (the frame's sync would put it back; the refill must do it now)
    b.buyGloves("mittens");
    out.refill = b.littles[0].glove; out.stock2 = b.game.stock.gloves.mittens; out.inv = b.progress.inv.mittens;
    b.progress.equip[0] = "mittens"; b.littles[0].glove = "mittens";
    b.buyGloves("mega");                                        // not the worn glove: nothing to re-dress, the worn one stays
    out.other = b.littles[0].glove;
    b.mode = "home";
    return out;
  });
  expect(r.before).toBe("none");
  expect(r.first, "first purchase: worn at once").toBe("mittens");
  expect(r.refill, "refill of the worn pair: re-dressed at once").toBe("mittens");
  expect(r.stock, "first purchase: the stock holds the pair's charges in the same call").toBeGreaterThan(0);
  expect(r.stock2, "refill: the stock equals the save").toBe(r.inv);
  expect(r.other).toBe("mittens");
});
