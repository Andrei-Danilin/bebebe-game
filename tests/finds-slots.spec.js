// SPEC-076 AC 8, 9 and 7e (step 6): where the stickers show outside the level — the level card's slot beside the stars (the grey silhouette while it hides, the sticker in colour once found, nothing on a level
// without one), the map's tiny sticker corner on a found level and the "🔍 n/6" of the world title, and the online lobby's chip of the chosen level with the same slot, from this device's own finds.
const { test, expect } = require("./pw");
const { openGame, frames } = require("./helpers");
const { MOCK, setUrl, mockServer, human, BOT, waitView, drawnOnline, tap } = require("./online-mock");

const NOW = () => new Date(Date.now() - 60_000).toISOString();
const give = (page, ids) => page.evaluate(([ids, at]) => { for (const id of ids) window.__bb.progress.finds[id] = at; }, [ids, NOW()]);
const card = async (page, world, n) => { await page.evaluate(([w, n]) => { const b = window.__bb; b.resetMenus(); b.world = w; b.mode = "map"; b.showCard(n); }, [world, n]); await frames(page); return page.evaluate(() => ({ card: window.__bb.levelCard, hud: window.__bb.hudRects.find(h => h.id === "card:find") ?? null, frame: window.__bb.cardRect })); };
const map = async (page, world) => { await page.evaluate(w => { const b = window.__bb; b.resetMenus(); b.world = w; b.mode = "map"; }, world); await frames(page); return page.evaluate(() => ({ m: window.__bb.mapInfo, title: window.__bb.hudRects.find(h => h.id === "map:title") })); };
const stickerDrawn = (page, id) => page.waitForFunction(k => window.__bb.artUse[k] > 0, "sticker_" + id.replace("-", "_"), { timeout: 20000 });

test("the level card shows the sticker's silhouette while it hides, the sticker once found, and nothing on a level that hides none", async ({ page }) => {
  const errors = await openGame(page);
  let c = await card(page, "park", 3);
  expect(c.card.find, "level 3 hides the ladybug").toEqual({ id: "park-3", found: false });
  expect(c.hud, "the slot is drawn").toMatchObject({ w: expect.any(Number) });
  const f = c.frame;
  expect(c.hud.x >= f.x && c.hud.x + c.hud.w <= f.x + f.w && c.hud.y >= f.y && c.hud.y + c.hud.h <= f.y + f.h, "inside the card").toBe(true);
  expect(await page.evaluate(() => Object.keys(window.__bb.artUse).filter(k => k.startsWith("sticker_"))), "no coloured sticker while it hides").toEqual([]);
  await give(page, ["park-3"]);
  c = await card(page, "park", 3);
  expect(c.card.find).toEqual({ id: "park-3", found: true });
  await stickerDrawn(page, "park-3");
  for (const n of [1, 2, 4, 20]) {
    c = await card(page, "park", n);
    expect([n, c.card.find, c.hud], "no slot on a level without a sticker").toEqual([n, null, null]);
  }
  await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 0; });
  try { c = await card(page, "park", 3); expect([c.card.find, c.hud], "FINDS_ON 0: nothing").toEqual([null, null]); }
  finally { await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 1; }); }
  expect(errors).toEqual([]);
});

test("the map: a found level has the sticker corner, a hiding one nothing; the world title counts 🔍 n/6", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; Object.assign(b.progress.worlds.park, { unlocked: 20 }); });
  let r = await map(page, "park");
  expect(r.title.text, "no sticker yet").toMatch(/🔍 0\/6$/);
  expect(r.m.stops.filter(q => q.find), "no corner").toEqual([]);
  await give(page, ["park-3", "park-9", "field-3"]);
  r = await map(page, "park");
  expect(r.title.text, "two of the Park's six (the Field's one is not counted)").toMatch(/⭐ \d+\/60 {2}🔍 2\/6$/);
  expect(r.m.stops.filter(q => q.find).map(q => [q.n, q.find]), "the corners of the found levels only").toEqual([[3, "park-3"], [9, "park-9"]]);
  await stickerDrawn(page, "park-9");
  r = await map(page, "field");
  expect(r.title.text).toMatch(/🔍 1\/6$/);
  expect(r.m.stops.filter(q => q.find).map(q => q.n)).toEqual([3]);
  await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 0; });
  try { r = await map(page, "park"); expect([r.title.text.includes("🔍"), r.m.stops.some(q => q.find)], "FINDS_ON 0: no counter, no corner").toEqual([false, false]); }
  finally { await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 1; }); }
  expect(errors).toEqual([]);
});

test("the online lobby's chip of the chosen level has the sticker slot, from this device's own finds", async ({ page }) => {
  await mockServer(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 1, owner: 0, world: "park", n: 6 });
  await setUrl(page, MOCK);
  const errors = await openGame(page);
  const chip = async () => { await frames(page); await drawnOnline(page); return page.evaluate(() => window.__bb.hudRects.find(h => h.id === "online:levelCard")); };
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await waitView(page, "lobby");
  let c = await chip();
  expect(c, "level 6 of the Park hides the duck").toMatchObject({ text: "Level 6 🪙 50%", world: "park", n: 6, find: { id: "park-6", found: false } });
  await give(page, ["park-6"]);
  c = await chip();
  expect(c.find, "this device has it").toEqual({ id: "park-6", found: true });
  await stickerDrawn(page, "park-6");
  expect(errors).toEqual([]);
});
