// SPEC-076 AC 1–7: the hidden stickers on the client — the list, the pick-up by a player (not a bot), the write into the save at once, a level lost or left, a sticker already owned, the cases with none, the
// picture only near a player, the "Found it!" plate. The rules themselves (the spot, the map unchanged, the pickup conditions) are in tests/core/finds.test.mjs.
const { test, expect } = require("./pw");
const { openGame, step, frames, storedSave, reloadGame } = require("./helpers");

// the level `n` of `world` started for `players`; → the find's cell
const start = (page, world = "park", n = 3, players = 1) => page.evaluate(([world, n, players]) => {
  const b = window.__bb;
  b.world = world; b.level = n; b.startGame(players);
  return b.game.find && { ...b.game.find.cell };
}, [world, n, players]);
// puts kid i of the game on the middle of cell c (the fixed step does the rest)
const stand = (page, i, c) => page.evaluate(([i, c]) => { Object.assign(window.__bb.game.littles[i], { x: (c.x + 0.5) * 32, y: (c.y + 0.5) * 32 }); }, [i, c]);
const finds = page => page.evaluate(() => { const f = window.__bb.finds; return { spot: f.spot, taken: f.taken, found: Object.keys(f.found), banner: f.banner }; });

test("36 finds, 6 per world, fixed levels", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const list = await page.evaluate(() => window.__bb.CFG.FINDS.list.map(f => [f.world, f.level, f.id]));
  expect(list).toHaveLength(36);
  expect(await page.evaluate(() => window.__bb.finds.list)).toEqual(list.map(f => f[2]));
  for (const w of await page.evaluate(() => window.__bb.WORLDS)) expect(list.filter(f => f[0] === w).map(f => f[1])).toEqual([3, 6, 9, 12, 15, 18]);
  expect(errors).toEqual([]);
});

test("a player picks up the find; a bot does not; it is in the save at once", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const c = await start(page);
  expect(c, "level 3 of the Park hides a sticker").not.toBeNull();
  expect(await finds(page)).toMatchObject({ spot: c, taken: false, found: [] });
  await stand(page, 1, c);                                      // a bot
  await step(page, 0.1);
  expect(await finds(page)).toMatchObject({ spot: c, found: [] });
  await stand(page, 0, c);
  await step(page, 0.1);
  expect(await finds(page)).toMatchObject({ spot: null, taken: true, found: ["park-3"], banner: "Found it!" });
  expect(await page.evaluate(() => window.__bb.events.filter(e => e.type === "found").map(e => [e.slot, e.id]))).toEqual([["p1", "park-3"]]);
  expect((await storedSave(page)).progress.finds["park-3"], "the date is in the stored save").toMatch(/^\d{4}-\d\d-\d\dT/);
  await step(page, 2.1);
  expect((await finds(page)).banner, "the plate lasts 2 s").toBeNull();
  expect(errors).toEqual([]);
});

test("a find survives a lost level and leaving to the map; a found sticker is not placed again", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const c = await start(page);
  await stand(page, 0, c);
  await step(page, 0.1);
  await page.evaluate(() => { window.__bb.giveReward(false); window.__bb.mode = "lose"; });   // the level is lost
  await page.evaluate(() => window.__bb.toMap());
  expect((await storedSave(page)).progress.finds["park-3"]).toBeTruthy();
  await reloadGame(page);
  expect(await finds(page)).toMatchObject({ found: ["park-3"] });
  expect(await start(page), "the same level again: no sticker to find").toBeNull();
  expect(await start(page, "park", 6), "another level of the Park still has its own").not.toBeNull();
  expect(errors).toEqual([]);
});

test("none in the coin rain level, with FINDS_ON 0, and the level 1 of the kids' drawing", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  expect(await start(page, "park", 20)).toBeNull();
  expect(await start(page, "park", 1)).toBeNull();
  await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 0; window.__bb.clearLevelCache(); });
  try { expect(await start(page, "park", 3)).toBeNull(); }
  finally { await page.evaluate(() => { window.__bb.CFG.FINDS_ON = 1; window.__bb.clearLevelCache(); }); }
  expect(await start(page, "park", 3)).not.toBeNull();
  expect(errors).toEqual([]);
});

test("the sticker is drawn only within 3 cells of a player; farther out only a sparkle blinks; the plate shows on the phone", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openGame(page);
  const c = await start(page);
  const at = async (dx, dy) => { await page.evaluate(([c, dx, dy]) => { Object.assign(window.__bb.game.littles[0], { x: (c.x + 0.5 + dx) * 32, y: (c.y + 0.5 + dy) * 32 }); }, [c, dx, dy]); await frames(page); return page.evaluate(() => window.__bb.findMeshes()); };
  // a spot with room on every side: pick the direction with free cells by trying the four
  const free = await page.evaluate(c => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => { const g = window.__bb.game, i = (c.y + dy * 5) * 30 + c.x + dx * 5; return c.x + dx * 5 >= 0 && c.x + dx * 5 < 30 && c.y + dy * 5 >= 0 && c.y + dy * 5 < 20 && !g.blocked[i]; }), c);
  const dir = [[1, 0], [-1, 0], [0, 1], [0, -1]][free.findIndex(Boolean)];
  expect(dir, "a free cell 5 cells from the spot").toBeTruthy();
  expect((await at(dir[0] * 2, dir[1] * 2)).sticker, "2 cells: drawn").toBe(true);
  expect((await at(dir[0] * 5, dir[1] * 5)).sticker, "5 cells: not drawn").toBe(false);
  // the sparkle blinks between 3 and 6 cells (a short window of every 2.5 s): look for it over a few seconds
  let sparkled = false;
  for (let i = 0; i < 40 && !sparkled; i++) { await page.waitForTimeout(100); sparkled = (await page.evaluate(() => window.__bb.findMeshes())).sparkle; }
  expect(sparkled, "the sparkle shows within 3 s at 5 cells").toBe(true);
  // the plate: in the place of "Dad heard you", on the screen, never over the hero
  await at(0, 0);
  await page.evaluate(() => window.__bb.update(1 / 60));
  await frames(page);
  const hint = await page.evaluate(() => { const h = window.__bb.heardHint, r = window.__bb.heroRect(0); return { text: h && h.text, rect: h && h.rect, hero: r, h: window.__bb.uiSize.h }; });
  expect(hint.text).toBe("Found it!");
  expect(hint.rect.x).toBeGreaterThanOrEqual(0);
  expect(hint.rect.y + hint.rect.h).toBeLessThanOrEqual(hint.h);
  const overlap = hint.hero && hint.rect.x < hint.hero.x + hint.hero.w && hint.rect.x + hint.rect.w > hint.hero.x && hint.rect.y < hint.hero.y + hint.hero.h && hint.rect.y + hint.rect.h > hint.hero.y;
  expect(overlap, "the plate is not over the hero").toBeFalsy();
  expect(errors).toEqual([]);
});
