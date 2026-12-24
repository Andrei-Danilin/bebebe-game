// SPEC-110 (kids' decision 2026-12-19): the loss comes back — 3 rests of the whole team lose the level, after a short beat; a loss pays as leaving early.
// Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, canUseKit, computeReward, createGame, freshProgress, levelResult, simRun, startRain, update, updateDowned, useRescueKit, withGame } from "../../src/core/index.js";

const DT = CFG.STEP;
const gameEvents = g => g.fx.filter(e => e.type === "game").map(e => e.e);
const results = g => gameEvents(g).filter(e => e.type === "result");
const sfx = (g, name) => g.fx.filter(e => e.type === "sfx" && e.name === name).length;

// two players, two bots, Dad calm and far; every kid rests far from the others (nobody helps anybody)
function scene({ world = "park", n = 3, tutorial = 0, players = 2 } = {}) {   // players: how many of the four kids are players (an online room has up to four)
  const g = createGame({ world, n, seed: 5, slots: [0, 1, 2, 3].map(i => i < players ? { slot: `p${i + 1}`, kind: "player" } : { slot: `bot${i - 1}`, kind: "bot" }) });
  if (tutorial) g.tutorialGame = tutorial;
  Object.assign(g.big, { x: 1700, y: 1000, state: "look", timer: 1e9, stun: 1e9, slip: 0, noPush: 0, pushCd: 0 });
  g.littles.forEach((l, i) => Object.assign(l, { state: "rest", restTimer: 1e9, x: 100 + i * 250, y: 500, restSpot: { x: 100 + i * 250, y: 500 } }));
  g.fx.length = 0;
  return g;
}
// kid i lies down and nobody helps: his time is up in this step → a rest
const timeOut = (g, i) => withGame(g, () => { Object.assign(g.littles[i], { state: "down", downTimer: DT / 2, rescue: 0, helped: false }); updateDowned(DT); });
const tick = (g, seconds) => withGame(g, () => { for (let k = 0; k < Math.round(seconds / DT); k++) update(DT); });

test("the numbers of the loss", () => {
  assert.equal(CFG.REST_LIMIT, 3);
  assert.equal(CFG.LOSE_BEAT, 1.5);
});

test("the 3rd rest of the players loses the level, after the beat", () => {
  const g = scene();
  timeOut(g, 0); timeOut(g, 1);
  assert.deepEqual([g.stats.rests, g.phase, results(g).length], [2, "play", 0]);
  timeOut(g, 0);   // P1 again
  assert.deepEqual([g.stats.rests, g.stats.playerRests], [3, 3]);
  assert.equal(g.phase, "loseBeat", "the beat starts at once");
  assert.ok(sfx(g, "lose") === 1 && sfx(g, "out") >= 1, "the jingle and the out sound");
  assert.equal(results(g).length, 0, "the result waits for the beat");
  const before = g.littles.map(l => [l.x, l.y]).concat([[g.big.x, g.big.y]]), t0 = g.stats.time;
  tick(g, CFG.LOSE_BEAT - 0.2);
  assert.equal(g.phase, "loseBeat");
  assert.deepEqual(g.littles.map(l => [l.x, l.y]).concat([[g.big.x, g.big.y]]), before, "the game stands still in the beat");
  assert.equal(g.stats.time, t0, "no clock runs");
  tick(g, 0.4);
  assert.equal(g.phase, "lost");
  const r = results(g);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].win, r[0].stats.rests, r[0].nobodyOut, r[0].contest], [false, 3, false, null]);
  assert.ok(g.events.some(e => e.type === "lose"));
  tick(g, 1);
  assert.equal(results(g).length, 1, "one result only");
});

// SPEC-116 (Andrei 2026-12-20): only the players' rests count toward the loss; a bot's rest still costs coins and the star
test("a bot's rest does not count toward the loss: three bot rests do not lose the level", () => {
  const g = scene();
  timeOut(g, 2); timeOut(g, 3);   // two bots
  withGame(g, () => { Object.assign(g.littles[2], { state: "ok" }); });
  timeOut(g, 2);                  // the same bot again (back from his rest)
  assert.deepEqual([g.stats.rests, g.stats.playerRests, g.phase, sfx(g, "lose")], [3, 0, "play", 0]);
  tick(g, CFG.LOSE_BEAT + 0.5);
  assert.deepEqual([g.phase, results(g).length], ["play", 0], "and it goes on");
});

test("the 3rd player rest loses, with bots resting too and with the rests split between P1 and P2", () => {
  const mixed = scene();
  timeOut(mixed, 2); timeOut(mixed, 0); timeOut(mixed, 3); timeOut(mixed, 1);
  assert.deepEqual([mixed.stats.rests, mixed.stats.playerRests, mixed.phase], [4, 2, "play"], "two players and two bots out: not lost");
  withGame(mixed, () => { Object.assign(mixed.littles[0], { state: "ok" }); });
  timeOut(mixed, 0);              // P1 again: the third player rest
  assert.deepEqual([mixed.stats.rests, mixed.stats.playerRests, mixed.phase], [5, 3, "loseBeat"]);
  const split = scene();
  timeOut(split, 0); timeOut(split, 1);
  assert.deepEqual([split.stats.playerRests, split.phase], [2, "play"]);
  withGame(split, () => { Object.assign(split.littles[1], { state: "ok" }); });
  timeOut(split, 1);
  assert.deepEqual([split.stats.playerRests, split.phase], [3, "loseBeat"], "P1, P2, P2");
});

test("every rest still costs coins and the star; stats.rests keeps counting everybody", () => {
  const g = scene();
  g.stats.hugs = 2; g.stats.playerHugs = 2;
  timeOut(g, 2);
  assert.deepEqual([g.stats.rests, g.stats.playerRests], [1, 0]);
  const r = withGame(g, () => levelResult(true));
  assert.deepEqual([r.nobodyOut, r.stats.rests], [false, 1], "a bot's rest: no star, and the rests stat is the whole team's");
  const lines = computeReward(freshProgress(), r).reward.parts;
  assert.equal(lines.find(p => p.reason === "rests")?.amount, -CFG.COINS_PER_REST, "COINS_PER_REST for a bot's rest");
});

test("two rests and a kit are no loss", () => {
  const g = scene();
  timeOut(g, 0); timeOut(g, 1);
  withGame(g, () => {   // a player lies down and uses a rescue kit: not a rest
    g.stock.kits = 1; g.stock.shared = true;
    Object.assign(g.littles[0], { state: "down", downTimer: 5, helped: false });
    assert.ok(canUseKit(g.littles[0]));
    assert.equal(useRescueKit(0), true);
  });
  assert.deepEqual([g.stats.rests, g.phase], [2, "play"]);
  // and a rescue in time is not a rest
  withGame(g, () => { Object.assign(g.littles[3], { state: "down", downTimer: 5, x: g.littles[0].x, y: g.littles[0].y + 5 }); Object.assign(g.littles[0], { state: "ok", x: g.littles[0].x, y: g.littles[0].y }); for (let k = 0; k < Math.round((CFG.RESCUE_TIME + 0.5) / DT); k++) updateDowned(DT); });
  assert.deepEqual([g.littles[3].state, g.stats.rests, g.phase], ["ok", 2, "play"]);
});

test("two kids out in one step with two rests used: the rests stop at 3", () => {
  const g = scene({ players: 4 });
  timeOut(g, 0); timeOut(g, 1);
  withGame(g, () => {
    for (const i of [2, 3]) Object.assign(g.littles[i], { state: "down", downTimer: DT / 2, rescue: 0, helped: false });
    updateDowned(DT);
  });
  assert.deepEqual([g.stats.rests, g.phase, sfx(g, "out")], [3, "loseBeat", 3], "the 4th kid is not sent home: a third out sound only");
});

test("no loss in practice, in the rain, or after the win is decided", () => {
  const practice = scene({ tutorial: 1 });
  for (let i = 0; i < 3; i++) timeOut(practice, i);
  assert.deepEqual([practice.stats.rests, practice.phase], [0, "play"], "a practice game lies down without a time");
  const decided = scene();
  decided.pendingWin = 1; decided.phase = "kindWalk";
  for (let i = 0; i < 3; i++) timeOut(decided, i);
  assert.deepEqual([decided.stats.rests, decided.phase], [0, "kindWalk"], "no rest is counted once the win is decided");
  const rain = scene({ n: 20 });
  withGame(rain, startRain);
  assert.equal(rain.phase, "rain");
  withGame(rain, () => { for (let i = 0; i < 3; i++) Object.assign(rain.littles[i], { state: "down", downTimer: DT / 2, rescue: 0, helped: false }); });
  tick(rain, 1);
  assert.deepEqual([rain.stats.rests, rain.phase], [0, "rain"], "nobody rests in the coin rain");
});

test("a lost level pays what leaving early pays", () => {
  const g = scene({ players: 3 });
  g.stats.hugs = 3; g.stats.playerHugs = 3; g.stats.playerRescues = 1; g.stats.starCoins = 2;
  timeOut(g, 0); timeOut(g, 1); timeOut(g, 2);
  tick(g, CFG.LOSE_BEAT + 0.1);
  const lost = results(g)[0], left = withGame(g, () => levelResult(false));
  assert.deepEqual(lost.stats, left.stats, "the result is the leave-early result");
  const c = computeReward(freshProgress(), lost);
  assert.deepEqual(c.lines, [{ reason: "hugs", amount: 3 * 2 }, { reason: "rescues", amount: 2 }]);
  assert.equal(c.world, null);
  assert.deepEqual([c.reward.win, c.reward.coins, c.reward.stars], [false, 6 + 2 + 2, undefined]);
});

test("simRun ends a lost game", () => {
  const g = scene({ players: 3 });
  const r = withGame(g, () => { for (let i = 0; i < 3; i++) { Object.assign(g.littles[i], { state: "down", downTimer: 0.01, rescue: 0 }); } return simRun(60); });
  assert.deepEqual([r.ended, r.win, r.lost], [true, false, true]);
  assert.equal(g.phase, "lost");
});
