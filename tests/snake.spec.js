// SPEC-111: the banana snake on the client — the tip card before the first level 5 (once per device, seen.snake in the save, keyboard / pad / touch, four languages), the snake's 3D
// (the cover while she hides, the whole picture while she is out, the code-drawn fallback), Dad's fright (pose, 😱 over him), her sounds. The rules are in tests/core/snake.test.mjs.
const { test, expect } = require("./pw");
const { openGame, frames, step, padPress, partsFit, stubPads, storedSave, reloadGame, LANGS } = require("./helpers");

const openAll = `const b = window.__bb; for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) });`;
const card = async (page, world, n) => {
  await page.evaluate(([w, k]) => { const b = window.__bb; b.world = w; b.mode = "map"; b.showCard(k); }, [world, n]);
  await frames(page);
};
// OK on the card: a screen change waits for its pictures, the button is there once the card is drawn
const tapOk = async page => {
  await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 20000 });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("tip:ok"));
  await frames(page);
};
const state = page => page.evaluate(() => ({ tip: window.__bb.tipCard.open, mode: window.__bb.mode, seen: window.__bb.progress.seen.snake }));

test("the card comes once per device, before the first level 5 of any world, never before level 5; seen.snake is in the save", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.evaluate(openAll);
  expect(await page.evaluate(() => window.__bb.progress.seen.snake), "a new save field, false at the start").toBe(false);
  expect(await page.evaluate(() => [4, 5, 20].map(n => window.__bb.snakeTipDue(n))), "from level 5 only").toEqual([false, true, true]);
  await card(page, "park", 4);
  await page.evaluate(() => window.__bb.playCard(1));
  expect((await state(page)).tip, "level 4 starts at once").toBeNull();
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "map"; });
  await card(page, "city", 5);
  await page.evaluate(() => window.__bb.playCard(1));
  expect(await state(page), "Play on level 5 of City: the card comes first, the game has not started").toEqual({ tip: "snake", mode: "levelCard", seen: true });
  expect((await storedSave(page)).progress.seen.snake, "saved").toBe(true);
  await tapOk(page);
  expect(await state(page), "OK starts the level").toEqual({ tip: null, mode: "play", seen: true });
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "map"; });
  await card(page, "park", 5);
  await page.evaluate(() => window.__bb.playCard(2));
  expect((await state(page)).tip, "the second time, in any world: no card").toBeNull();
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.seen.snake), "and after a reload").toBe(true);
  expect(errors).toEqual([]);
});

test("Next into level 5 shows the level's card with the snake's card over it; Back leaves it on the map and it stays due", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.unlocked = 5; b.world = "park"; b.level = 4; b.startGame(1); b.mode = "win"; });
  await page.evaluate(() => { window.__bb.nextLevel(); });
  expect(await state(page)).toEqual({ tip: "snake", mode: "levelCard", seen: true });
  expect(await page.evaluate(() => window.__bb.level), "the level 5 is the one that starts").toBe(5);
  await page.evaluate(() => window.__bb.goBack());   // Back leaves a card that came with Play like the trick card does: the map, and the "seen" is taken back (it was not read)
  expect(await state(page)).toEqual({ tip: null, mode: "map", seen: false });
  await page.evaluate(() => { window.__bb.showCard(5); window.__bb.playCard(1); });
  expect((await state(page)).tip, "Play shows it again").toBe("snake");
  expect(errors).toEqual([]);
});

test("Next into the first level 5, then Back from the snake's card: the new level's unlock sound plays on the map", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.mouse.click(5, 5);   // the first gesture: the sounds are unlocked
  await page.waitForFunction(() => window.__bb.audioContext()?.state === "running");
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.unlocked = 4; b.world = "park"; b.level = 4; b.startGame(1); b.giveReward(true); b.mode = "win"; });
  await page.evaluate(() => { window.__bb.nextLevel(); });
  const played = () => page.evaluate(() => window.__bb.audio.log.filter(e => e.name === "unlock").length);
  const before = await played();
  await page.evaluate(() => window.__bb.goBack());
  expect(await state(page)).toEqual({ tip: null, mode: "map", seen: false });
  expect(await played()).toBe(before + 1);
  expect(errors).toEqual([]);
});

test("keyboard: Enter is OK and starts the level; Escape closes the card like the trick card does (the map) and it stays due", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.evaluate(openAll);
  await card(page, "school", 5);
  await page.keyboard.press("Enter");                    // Play
  await frames(page);
  expect((await state(page)).tip).toBe("snake");
  await page.keyboard.press("Digit1");                   // nothing acts under the card
  await frames(page);
  expect(await state(page), "no game under the card").toEqual({ tip: "snake", mode: "levelCard", seen: true });
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await state(page), "Escape: the map, the card is due again").toEqual({ tip: null, mode: "map", seen: false });
  await card(page, "school", 5);
  await page.keyboard.press("Enter");
  await frames(page);
  await page.keyboard.press("Enter");                    // OK
  await frames(page);
  expect(await state(page)).toEqual({ tip: null, mode: "play", seen: true });
  expect(errors).toEqual([]);
});

test("gamepad: B goes back (the card stays due), A is OK and starts the level", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await stubPads(page);
  await page.evaluate(() => { window.__pads = [window.__pad(0, [])]; });
  await frames(page);
  await page.evaluate(openAll);
  await card(page, "field", 5);
  await page.evaluate(() => window.__bb.playCard(1));
  await frames(page);
  await padPress(page, 1);
  expect(await state(page), "B goes back, the card is due again").toEqual({ tip: null, mode: "map", seen: false });
  await card(page, "field", 5);
  await page.evaluate(() => window.__bb.playCard(1));
  await frames(page);
  await padPress(page, 0);
  expect(await state(page), "A is OK").toMatchObject({ tip: null, mode: "play" });
  expect(errors).toEqual([]);
});

test("touch: the OK button starts the level, a tap beside the card is Back", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.evaluate(openAll);
  await card(page, "city", 5);
  await page.evaluate(() => window.__bb.playCard(1));
  await frames(page);
  const box = await page.locator("#game").boundingBox();
  await page.mouse.click(box.x + 4, box.y + 4);
  await frames(page);
  expect(await state(page), "a tap beside the card is Back").toEqual({ tip: null, mode: "map", seen: false });
  await card(page, "city", 5);
  await page.evaluate(() => window.__bb.playCard(1));
  await frames(page);
  await tapOk(page);
  expect((await state(page)).mode).toBe("play");
  expect(errors).toEqual([]);
});

// the card fits: picture, text, title and the buttons inside the card and the screen, none on another, text not cut, in four languages at the tests' font scales
const measure = ([l, s]) => {
  const b = window.__bb; b.setLang(l); b.CFG.TEXT_TEST_SCALE = s; b.world = "park"; b.mode = "map"; b.showCard(5); b.openSnakeTip(1); b.drawNow();
  return { ui: b.uiSize, parts: [...b.hudRects, ...b.buttonRects].filter(h => h.id.startsWith("tip:")), rect: b.tipCard.info && b.tipCard.info.rect, over: b.textOverflows, texts: b.textSizes, min: b.textFloors, text: b.I18N[l].snakeTip };
};
function fitProblems(d, at, phone, fails) {
  if (!d.rect) { fails.push(`${at}: no card`); return; }
  partsFit(d.parts, d.rect, d.ui, at, fails);
  const ids = d.parts.map(h => h.id);
  for (const id of ["tip:title", "tip:picture", "tip:snake", "tip:ok", "tip:close"]) if (!ids.includes(id)) fails.push(`${at}: no ${id}`);
  if (d.parts.find(h => h.id === "tip:snake")?.text !== d.text) fails.push(`${at}: the text is cut`);
  if (d.over.length) fails.push(`${at}: text overflows ${JSON.stringify(d.over)}`);
  const small = phone ? ["main", "hint"].filter(cat => d.texts[cat] && !(d.texts[cat] * d.ui.scale >= d.min[cat] - 0.01)) : [];
  if (small.length) fails.push(`${at}: text under the floor: ${small}`);
}
for (const [label, vp, query, phone] of [["desktop 1280×720", { width: 1280, height: 720 }, "", false], ["phone 667×375", { width: 667, height: 375 }, "?phone=1", true], ["phone 640×360", { width: 640, height: 360 }, "?phone=1", true]]) {
  test.describe(label, () => {
    test.use({ viewport: vp, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    test(`the snake card fits in every language (${label})`, async ({ page }) => {
      test.setTimeout(90_000);
      const errors = await openGame(page, { tips: true, query });
      await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 15000 }).catch(() => {});
      const fails = [];
      for (const lang of LANGS) for (const scale of [1, 1.15, 1.3]) fitProblems(await page.evaluate(measure, [lang, scale]), `${lang} ×${scale}`, phone, fails);
      await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setLang("en"); b.closeTip(); b.mode = "home"; });
      expect(fails, fails.slice(0, 10).join("\n")).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
}

test("the card draws the comic when it is loaded, a 🐍 when it is not", async ({ page }) => {
  const errors = await openGame(page, { tips: true });
  await page.evaluate(openAll);
  await card(page, "park", 5);
  await page.evaluate(() => window.__bb.openSnakeTip(1));
  await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 15000 });
  await frames(page);
  expect((await page.evaluate(() => window.__bb.tipCard)).info.fallback, "the picture").toBe(false);
  expect(errors).toEqual([]);
});

// ---------- the snake in 3D and Dad's fright ----------
const startPark = (page, level = 5) => page.evaluate(n => { const b = window.__bb; b.world = "park"; b.level = n; b.startGame(1); Object.assign(b.game.big, { state: "look", timer: 1e9 }); return b.game.snake && { ...b.game.snake.cell }; }, level);   // (Dad stays at home: he would find her by himself on a slow machine)
// Dad comes near, she pops, two frames draw her, and the look at her — in one go: she is out for 1.8 s of game time, and a slow frame loop plays on between two evaluates
const popOut = page => page.evaluate(async () => {
  const b = window.__bb, g = b.game, s = g.snake;
  Object.assign(g.big, { x: s.x + 40, y: s.y, state: "look", timer: 99 });
  Object.assign(g.littles[0], { x: s.x + 220, y: s.y });
  for (let i = 0; i < 18; i++) b.update(b.CFG.STEP);
  for (let i = 0; i < 2; i++) await new Promise(r => requestAnimationFrame(r));
  return { state: s.state, meshes: b.snakeMeshes() };
});

const PICS = { cover: "snake_cover_park", snake: "snake_park" };
const NONE = { cover: null, snake: null };
test("hiding she is the cover alone, out she is the whole picture (the world's, not the code's), and back under cover; none before level 5", async ({ page }) => {
  const errors = await openGame(page);
  expect(await startPark(page, 4), "none on level 4").toBeNull();
  expect(await page.evaluate(() => window.__bb.snakeMeshes()), "nothing drawn").toEqual({ cover: false, snake: false, paints: NONE, tex: 0 });
  await startPark(page, 5);
  await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 15000 }).catch(() => {});
  await frames(page);
  // SPEC-118: each quad paints its own whole picture — the cover quad the world's cover sprite, the snake quad the popping-out one
  expect(await page.evaluate(() => window.__bb.snakeMeshes()), "hiding: the cover").toEqual({ cover: true, snake: false, paints: PICS, tex: 256 });
  const out = await popOut(page);
  expect(out.state, "she popped").toBe("out");
  expect(out.meshes, "out: the snake").toEqual({ cover: false, snake: true, paints: PICS, tex: 256 });
  await step(page, 2);
  await frames(page);
  expect(await page.evaluate(() => window.__bb.snakeMeshes()), "under cover again").toEqual({ cover: true, snake: false, paints: PICS, tex: 256 });
  expect(errors).toEqual([]);
});

test("SPEC-118: the textures are 256 px from LOOK, the snake is big, and nothing cuts a picture any more", async ({ page }) => {
  const errors = await openGame(page);
  const L = await page.evaluate(() => { const l = window.__bb.CFG.SNAKE_LOOK; return { tex: l.tex, cover: l.cover, size: l.size }; });
  expect(L.tex).toBe(256);
  expect(L.cover, "no cut fractions").toBeUndefined();
  expect(L.size, "bigger than the 1.7 of SPEC-111, as Andrei asked").toBeGreaterThanOrEqual(2.2);
  expect(L.size).toBeLessThanOrEqual(2.6);
  expect(errors).toEqual([]);
});

test("without the pictures the code draws a mound and a snake; when they arrive both quads are painted again", async ({ page }) => {
  const held = [];
  let hold = true;
  await page.route(/assets\/snake_(cover_)?park\.webp/, r => (hold ? held.push(r) : r.continue()));
  const errors = await openGame(page);
  await startPark(page, 5);
  await frames(page);
  expect(await page.evaluate(() => window.__bb.snakeMeshes()), "the mound").toEqual({ cover: true, snake: false, paints: NONE, tex: 256 });
  const out = await popOut(page);
  expect(out.meshes, "the code's snake").toEqual({ cover: false, snake: true, paints: NONE, tex: 256 });
  hold = false;
  await expect.poll(() => held.length, "both pictures were asked for").toBe(2);
  for (const r of held) await r.continue();
  await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 15000 });
  await frames(page);
  expect((await page.evaluate(() => window.__bb.snakeMeshes())).paints, "both quads repainted").toEqual(PICS);
  expect(errors).toEqual([]);
});

// SPEC-118 AC 8: her place is its own dot on the mini-map (phone), only on a level that has a snake, of the size and colour of LOOK, larger than an item dot
test.describe("phone 667×375", () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  test("SPEC-118: the mini-map marks the snake's place, yellow and outlined, only while the level has a snake", async ({ page }) => {
    const errors = await openGame(page, { query: "?phone=1" });
    const mm = () => page.evaluate(async () => {
      const b = window.__bb, p0 = b.minimap.paints;
      for (let i = 0; i < 120 && b.minimap.paints === p0; i++) await new Promise(r => requestAnimationFrame(r));
      const d = b.CFG.MINIMAP_LOOK.dots;
      return { markers: b.minimap.markers.filter(m => m.kind === "snake").map(m => ({ x: m.x, y: m.y, r: m.r })), rect: { x: b.minimap.x, y: b.minimap.y, w: b.minimap.w, h: b.minimap.h }, snake: b.snake && { x: b.snake.x, y: b.snake.y }, W: b.grid.COLS * b.grid.CELL, H: b.grid.ROWS * b.grid.CELL, dots: d };
    });
    await startPark(page, 4);
    await frames(page);
    expect((await mm()).markers, "no snake on level 4: no dot").toEqual([]);
    await startPark(page, 5);
    await frames(page);
    const d = await mm();
    expect(d.markers.length, "one dot").toBe(1);
    expect(d.dots.snake, "a number of LOOK, a bit larger than an item dot").toBeGreaterThan(d.dots.item);
    expect(d.markers[0].r).toBe(d.dots.snake);
    expect(Math.abs(d.markers[0].x - (d.rect.x + d.snake.x * d.rect.w / d.W)), "at her place").toBeLessThan(1);
    expect(Math.abs(d.markers[0].y - (d.rect.y + d.snake.y * d.rect.h / d.H))).toBeLessThan(1);
    expect(errors).toEqual([]);
  });
});

test("a scared Dad: the fright and its drawn pose are on for the scare time and off after it", async ({ page }) => {
  const errors = await openGame(page);
  await startPark(page, 5);
  await popOut(page);
  await frames(page);
  const during = await page.evaluate(() => { const b = window.__bb; return { scared: b.dadScared, blush: b.game.big.blush, by: b.game.big.blushBy, state: b.game.big.state }; });
  expect(during).toMatchObject({ scared: true, by: -1 });
  expect(await page.evaluate(() => window.__bb.dadPose), "drawn: sweat, arms up, no red cheeks").toEqual({ sweat: true, cheeks: false, armsUp: true });
  expect(during.blush).toBeGreaterThan(3);
  await step(page, 4.5);
  await frames(page);
  // (a bot may have hugged him from behind meanwhile — that is the point of her — and a hug stuns him: calm him and move the kids away, then look at the pose)
  await page.evaluate(() => { const g = window.__bb.game; Object.assign(g.big, { stun: 0, slip: 0, noPush: 0, state: "look", timer: 99 }); g.littles.forEach(l => Object.assign(l, { x: 100, y: 330 })); });
  await step(page, 0.1);
  await frames(page);
  const after = await page.evaluate(() => { const b = window.__bb; return { scared: b.dadScared, state: b.game.big.state }; });
  expect(after.scared, "the fright is over").toBe(false);
  await page.waitForFunction(() => !window.__bb.dadPose.armsUp, null, { timeout: 10000 });   // (the arms come down over some drawn frames: on CI's software GL a few frames are not enough — run 50935835470)
  expect(await page.evaluate(() => window.__bb.dadPose), "and the pose with it").toMatchObject({ cheeks: false, armsUp: false });
  expect(errors).toEqual([]);
});
