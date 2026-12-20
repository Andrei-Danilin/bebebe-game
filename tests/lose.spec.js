// SPEC-110: the loss comes back — the whole team may rest 3 times in a level; the 3rd rest ends it after a short beat with the lose screen
// ("Dad won this time!": Try again · Map), paid exactly as leaving early; three little houses on the HUD count the rests.
const base = require("./pw");
const { expect } = base;
const { LANGS, openGame, sharedPage, resetGame, frames, waitWinKeys, padPress, stubPads } = require("./helpers");

const shared = sharedPage(), sharedSim = sharedPage();
const fixture = (key, ctx, query = "", sim = false) => async ({ browser }, use) => {
  const s = await (sim ? sharedSim : shared).get(browser, key, ctx, p => openGame(p, { query, sim }));
  await resetGame(s.page);
  await use(s.page);
  expect(s.errors.splice(0)).toEqual([]);
};
const test = base.test.extend({
  page: fixture("lose", { viewport: { width: 960, height: 640 } }),
  simPage: fixture("lose-sim", { viewport: { width: 960, height: 640 } }, "", true),
  phonePage: fixture("lose-phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1"),
  phone640: fixture("lose-phone640", { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }, "?phone=1")
});
test.afterAll(async () => { await shared.close(); await sharedSim.close(); });

const overlaps = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
const outside = (h, box) => h.x < box.x - 0.01 || h.y < box.y - 0.01 || h.x + h.w > box.x + box.w + 0.01 || h.y + h.h > box.y + box.h + 0.01;

// a level of Park 5 with two hugs and a rescue behind it; `rests` kids are made to give up waiting (bots lie there with their timer nearly out), the step makes them go home
const startLevel = (page, players = 1) => page.evaluate(n => {
  const b = window.__bb; b.world = "park"; b.level = 5; b.startGame(n); b.update(1 / 60);
  Object.assign(b.big, { state: "look", timer: 1e9, stun: 1e9, x: 40, y: 40 });
  Object.assign(b.stats, { playerHugs: 2, playerRescues: 1 });
}, players);
const giveUp = (page, kids) => page.evaluate(ids => {
  const b = window.__bb;
  for (const i of ids) Object.assign(b.littles[i], { state: "down", downTimer: 0.01, rescue: 0 });
  b.update(1 / 60);
}, kids);

test("SPEC-110 AC 2, 3: the 3rd rest of the players stops the game for a beat, then the lose screen opens and the level is paid as leaving early", { tag: "@fast" }, async ({ simPage: page }) => {
  await startLevel(page, 2);
  const first = await page.evaluate(() => { const b = window.__bb; return { used: b.restsUsed, left: b.restsLeft, limit: b.CFG.REST_LIMIT, beat: b.CFG.LOSE_BEAT, phase: b.game.phase }; });
  expect(first).toEqual({ used: 0, left: 3, limit: 3, beat: 1.5, phase: "play" });
  await giveUp(page, [0, 1]);
  expect(await page.evaluate(() => { const b = window.__bb; return [b.restsUsed, b.restsLeft, b.mode, b.game.phase]; }), "two rests: the game goes on").toEqual([2, 1, "play", "play"]);
  const n0 = await page.evaluate(() => window.__bb.ledger().length);
  await page.evaluate(() => { window.__bb.littles[0].state = "ok"; });   // (P1 is back on his feet and falls again)
  await giveUp(page, [0]);
  expect(await page.evaluate(() => { const b = window.__bb; return [b.restsUsed, b.restsLeft, b.mode, b.game.phase]; }), "the 3rd rest: the beat").toEqual([3, 0, "play", "loseBeat"]);
  const still = await page.evaluate(() => { const b = window.__bb, at = () => [b.big.x, b.big.y, b.stats.time]; const p = at(); for (let i = 0; i < 60; i++) b.update(1 / 60); return [p, at(), b.mode]; });
  expect(still[1], "the game stands still in the beat").toEqual(still[0]);
  expect(still[2]).toBe("play");
  const r = await page.evaluate(n => {
    const b = window.__bb;
    for (let i = 0; i < 40; i++) b.update(1 / 60);
    return { mode: b.mode, lines: b.ledger().slice(n).map(({ reason, amount }) => ({ reason, amount })), reward: b.lastReward, won: b.progress.worlds.park.won[5] ?? false, stars: b.progress.worlds.park.stars[5] ?? 0, PH: b.REWARD.PER_HUG, PR: b.REWARD.PER_RESCUE };
  }, n0);
  expect(r.mode).toBe("lose");
  expect(r.lines, "exactly what leaving early pays: the hugs and the rescue").toEqual([{ reason: "hugs", amount: 2 * r.PH }, { reason: "rescues", amount: r.PR }]);
  expect([r.reward.win, r.reward.coins, r.reward.world ?? null]).toEqual([false, 2 * r.PH + r.PR, null]);
  expect([r.won, r.stars], "no level reward, no stars, nothing won").toEqual([false, 0]);
  const again = await page.evaluate(n => { const b = window.__bb; for (let i = 0; i < 30; i++) b.update(1 / 60); b.goBack(); return [b.ledger().length - n, b.mode]; }, n0);
  expect(again, "leaving the lose screen pays nothing a second time").toEqual([2, "map"]);
});

test("SPEC-116 AC 3: __bb.restsUsed / restsLeft count only the players' rests, a bot's rest is not counted", async ({ simPage: page }) => {
  await startLevel(page);
  await giveUp(page, [0]);   // a player's rest counts
  expect(await page.evaluate(() => window.__bb.restsUsed)).toBe(1);
  await giveUp(page, [1, 2, 3]);   // three bots rest: the houses and the loss do not move
  expect(await page.evaluate(() => { const b = window.__bb; return [b.restsUsed, b.restsLeft, b.stats.rests, b.game.phase]; })).toEqual([1, 2, 4, "play"]);
});

test("SPEC-110 AC 4: no loss in a practice game, and its HUD has no houses", async ({ simPage: page }) => {
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.openPractice(); });
  const r = await page.evaluate(() => {
    const b = window.__bb;
    for (const l of b.littles) Object.assign(l, { state: "down", downTimer: 0.01, rescue: 0 });   // (every kid of the practice game, three times over)
    for (let i = 0; i < 30; i++) b.update(1 / 60);
    return [b.game.tutorialGame, b.game.phase, b.mode];
  });
  expect(r).toEqual([1, "play", "play"]);
  await page.evaluate(() => window.__bb.toMap());
});

test("SPEC-110 AC 5: the lose screen has Try again (Enter / A / Start) and Map (Q / B / Back); Try again starts the same level again, Map opens the map", async ({ page }) => {
  const show = async () => {
    await startLevel(page);
    await page.evaluate(() => { const b = window.__bb; b.giveReward(false); b.mode = "lose"; });
    await frames(page);
    await waitWinKeys(page);
  };
  await show();
  const ids = await page.evaluate(() => window.__bb.buttonRects.map(q => [q.id, q.text]));
  expect(ids.filter(([id]) => id === "retryLevel" || id === "toMap").map(([, t]) => t), `the sheet's buttons (${JSON.stringify(ids)})`).toEqual([expect.stringContaining("Try again"), expect.stringContaining("Map")]);
  await page.keyboard.press("Enter");
  await frames(page);
  expect(await page.evaluate(() => { const b = window.__bb; return [b.mode, b.world, b.level, b.restsUsed]; }), "Enter: the same level, a fresh game").toEqual(["play", "park", 5, 0]);
  await show();
  await page.keyboard.press("KeyQ");
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  await stubPads(page);
  await show();
  await padPress(page, 1);
  expect(await page.evaluate(() => window.__bb.mode), "the pad's B: the map").toBe("map");
  await show();
  await padPress(page, 0);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.level]), "the pad's A: try again").toEqual(["play", 5]);
  await show();
  await page.evaluate(() => window.__bb.goBack());
  expect(await page.evaluate(() => window.__bb.mode), "Escape / system Back: the map").toBe("map");
});

// the lose screen in every language: the title names Dad, the line and the earned lines are there, nothing is cut, nothing is on a button
async function showLose(page, lang, scale, coins) {
  await page.evaluate(([l, s, c]) => {
    const b = window.__bb; b.setLang(l); b.CFG.TEXT_TEST_SCALE = s;
    b.world = "park"; b.level = 5; b.startGame(1);
    Object.assign(b.stats, c ? { playerHugs: 5, playerRescues: 3, starCoins: 3 } : { playerHugs: 0, playerRescues: 0, starCoins: 0 });
    b.giveReward(false); b.mode = "lose";
  }, [lang, scale, coins]);
  await frames(page);
  return page.evaluate(() => { const b = window.__bb; return { hud: b.hudRects.filter(h => h.id.startsWith("lose") || h.id.startsWith("win-")), buttons: b.buttonRects, ui: b.uiSize }; });
}
function sheetProblems(at, d, coins) {
  const fails = [], ids = d.hud.map(h => h.id), screen = { x: 0, y: 0, w: d.ui.w, h: d.ui.h };
  const buttons = d.buttons.filter(q => q.id === "retryLevel" || q.id === "toMap");   // (the computer's HUD is under the sheet: its pause and full-screen buttons are not the sheet's)
  for (const id of ["lose:title", "lose:sub", coins ? "win-line:total" : "lose:nocoins"]) if (!ids.includes(id)) fails.push(`${at}: no ${id}`);
  if (buttons.length !== 2) fails.push(`${at}: ${buttons.length} buttons`);
  for (const h of d.hud) {
    if (outside(h, screen)) fails.push(`${at}: ${h.id} outside the screen`);
    fails.push(...buttons.filter(q => overlaps(h, q)).map(q => `${at}: ${h.id} on button ${q.id}`));
  }
  d.hud.forEach((x, i) => d.hud.slice(i + 1).filter(y => overlaps(x, y)).forEach(y => fails.push(`${at}: ${x.id} "${x.text}" on ${y.id} "${y.text}"`)));
  return fails;
}
async function loseProblems(page) {
  const fails = [];
  for (const lang of LANGS) for (const scale of [1, 1.15]) for (const coins of [true, false]) {
    fails.push(...sheetProblems(`${lang} ×${scale} ${coins ? "coins" : "no coins"}`, await showLose(page, lang, scale, coins), coins));
  }
  await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; window.__bb.setLang("en"); window.__bb.mode = "home"; });
  return fails;
}
test("SPEC-110 AC 6: the lose screen fits in four languages (desktop 960×640)", async ({ page }) => {
  const fails = await loseProblems(page);
  expect(fails, fails.slice(0, 12).join("\n")).toEqual([]);
});
test("SPEC-110 AC 6: the lose screen fits in four languages (phone 667×375)", async ({ phonePage: page }) => {
  const fails = await loseProblems(page);
  expect(fails, fails.slice(0, 12).join("\n")).toEqual([]);
});
test("SPEC-110 AC 6: the lose screen fits in four languages (phone 640×360)", async ({ phone640: page }) => {
  const fails = await loseProblems(page);
  expect(fails, fails.slice(0, 12).join("\n")).toEqual([]);
});

// the three little houses of the HUD: a house with Zzz for each rest used, a grey one for each left; under the team's chips, on no other plate
async function housesProblems(page) {
  const fails = [];
  await startLevel(page);
  for (const used of [0, 1, 2]) {
    await page.evaluate(n => { window.__bb.game.stats.playerRests = n; }, used);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { h: b.hudRects.find(q => q.id === "houses"), others: b.hudRects.filter(q => q.id !== "houses"), buttons: b.buttonRects, ui: b.uiSize, uses: b.artUse }; });
    if (!d.h) { fails.push(`${used} used: no houses plate`); continue; }
    if (d.h.used !== used || d.h.left !== 3 - used) fails.push(`${used} used: the plate says ${d.h.used} used, ${d.h.left} left`);
    if (outside(d.h, { x: 0, y: 0, w: d.ui.w, h: d.ui.h })) fails.push(`${used} used: outside the screen`);
    for (const q of [...d.others, ...d.buttons]) if (overlaps(d.h, q)) fails.push(`${used} used: houses on ${q.id || q.text}`);
    const team = d.others.find(q => q.id === "team");
    if (team && d.h.y < team.y + team.h) fails.push(`${used} used: not under the team's chips`);
  }
  return fails;
}
test("SPEC-110 AC 7: the three little houses count the rests on the HUD (desktop)", async ({ page }) => {
  const fails = await housesProblems(page);
  expect(fails, fails.join("\n")).toEqual([]);
});
test("SPEC-110 AC 7: the three little houses count the rests on the HUD (phone 667×375)", async ({ phonePage: page }) => {
  const fails = await housesProblems(page);
  expect(fails, fails.join("\n")).toEqual([]);
});
test("SPEC-110 AC 7: the three little houses count the rests on the HUD (phone 640×360)", async ({ phone640: page }) => {
  const fails = await housesProblems(page);
  expect(fails, fails.join("\n")).toEqual([]);
});
test("SPEC-110 AC 7: a practice game's HUD has no houses", async ({ page }) => {
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.openPractice(); });
  await frames(page);
  expect(await page.evaluate(() => window.__bb.hudRects.some(q => q.id === "houses"))).toBe(false);
  await page.evaluate(() => window.__bb.toMap());
});
