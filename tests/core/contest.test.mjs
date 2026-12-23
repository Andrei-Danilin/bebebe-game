// SPEC-109 (kids' decision 2026-12-19): coins for a hug / a rescue / the last hug popping over the head, the per-kid counts, the two badges.
// Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD, autopilot, checkContacts, computeReward, contestOf, createGame, freshProgress, levelResult, logEvent, step, updateDowned, withGame } from "../../src/core/index.js";

const DT = CFG.STEP;
const pops = g => g.fx.filter(e => e.type === "pop" && e.key === null).map(e => ({ text: e.args[0], x: e.x, y: e.y }));
const hugNow = g => withGame(g, checkContacts);   // the contact rule alone: a bot's own AI does not move him away first
const rescueNow = g => withGame(g, () => { for (let i = 0; i < Math.round((CFG.RESCUE_TIME + 0.5) / DT); i++) updateDowned(DT); });   // the rescue rule alone: nobody walks away
const sfx = (g, name) => g.fx.filter(e => e.type === "sfx" && e.name === name);

// Dad stands calm; kid `i` is next to his back (a player unless said), the others rest far away
function hugScene({ kind = "player", hp = 5, tutorial = 0 } = {}) {
  const g = createGame({ world: "park", n: 2, seed: 11, slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] });
  if (tutorial) g.tutorialGame = tutorial;
  const [l0, ...rest] = g.littles;
  Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, stun: 0, slip: 0, noPush: 0, pushCd: 0, hugCd: 0, hp });
  Object.assign(l0, { kind, task: "attack", state: "ok", x: 480 - 30, y: 320, kx: 0, ky: 0, invuln: 0, hugCd: 0 });
  for (const o of rest) Object.assign(o, { state: "rest", restTimer: 1e9, restSpot: { x: o.x, y: o.y } });
  g.fx.length = 0;
  return { g, l0 };
}

test("the numbers of the contest", () => {
  assert.deepEqual([REWARD.PER_HUG, REWARD.PER_RESCUE, REWARD.LAST_HUG, REWARD.BADGE], [2, 2, 3, 3]);
});

test("a player's hug pops coins over his head, a bot's does not", () => {
  const { g, l0 } = hugScene(), x0 = l0.x;
  hugNow(g);
  assert.equal(g.stats.playerHugs, 1);
  const p = pops(g);
  assert.deepEqual(p.map(q => q.text), ["+" + REWARD.PER_HUG]);
  assert.ok(Math.abs(p[0].x - x0) < 5 && p[0].y < 320 - 40, "over the hugger's head");
  assert.equal(sfx(g, "coin").length, 1);
  const bot = hugScene({ kind: "bot" });
  hugNow(bot.g);
  assert.equal(bot.g.stats.hugs, 1);
  assert.deepEqual([pops(bot.g), sfx(bot.g, "coin").length], [[], 0], "a bot earns nothing");
  const practice = hugScene({ tutorial: 2 });
  hugNow(practice.g);
  assert.deepEqual(pops(practice.g), [], "a practice game pays and pops nothing");
});

test("the last hug pops the extra coins and is counted", () => {
  const { g } = hugScene({ hp: 1 });
  hugNow(g);
  assert.deepEqual(pops(g).map(q => q.text).sort(), ["+" + REWARD.LAST_HUG, "+" + REWARD.PER_HUG].sort());
  assert.equal(g.stats.lastHugs, 1);
  const bot = hugScene({ kind: "bot", hp: 1 });
  hugNow(bot.g);
  assert.equal(bot.g.stats.lastHugs, 0, "the last hug of a bot pays nobody");
});

// kid 0 lies down, kid 1 (player or bot) stands next to him
function rescueScene({ helper = "player", tutorial = 0 } = {}) {
  const g = createGame({ world: "park", n: 2, seed: 11, slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] });
  if (tutorial) g.tutorialGame = tutorial;
  const [l0, l1, ...rest] = g.littles;
  Object.assign(g.big, { x: 1500, y: 900, state: "look", timer: 1e9, stun: 0, slip: 0, noPush: 0, pushCd: 0 });
  Object.assign(l0, { kind: "bot", state: "down", downTimer: CFG.DOWN_TIME, rescue: 0, kx: 0, ky: 0, botWait: 1e9 });
  Object.assign(l1, { kind: helper, state: "ok", x: l0.x + 20, y: l0.y, invuln: 0, kx: 0, ky: 0 });
  for (const o of rest) Object.assign(o, { state: "rest", restTimer: 1e9, restSpot: { x: o.x, y: o.y } });
  g.fx.length = 0;
  return { g, l0, l1 };
}

test("a rescue pops coins over the helper", () => {
  const { g, l0, l1 } = rescueScene();
  rescueNow(g);
  assert.equal(l0.state, "ok");
  assert.equal(g.stats.playerRescues, 1);
  const p = pops(g);
  assert.deepEqual(p.map(q => q.text), ["+" + REWARD.PER_RESCUE]);
  assert.ok(Math.abs(p[0].x - l1.x) < 30, "over the helper");
  assert.equal(sfx(g, "coin").length, 1);
  const bot = rescueScene({ helper: "bot" });
  rescueNow(bot.g);
  assert.deepEqual([bot.g.stats.playerRescues, pops(bot.g)], [0, []], "a bot helper earns nothing");
  const practice = rescueScene({ tutorial: 1 });
  rescueNow(practice.g);
  assert.deepEqual(pops(practice.g), []);
});

test("the result carries the counts and the contest", () => {
  const { g } = rescueScene();
  rescueNow(g);
  const r = withGame(g, () => levelResult(true)), p2 = g.littles[1].slot;
  assert.equal(r.perSlot[p2].rescues, 1, "the rescue is counted for the helper's slot");
  assert.deepEqual([r.stats.playerRescues, r.stats.lastHugs, r.stats.badges], [1, 0, 1], "the rescuer holds the rescue badge, nobody has a hug");
  const row = r.contest.rows.find(q => q.slot === p2);
  assert.deepEqual([row.rescues, row.badges, row.coins], [1, ["rescues"], REWARD.PER_RESCUE + REWARD.BADGE]);
  const lost = withGame(g, () => levelResult(false));
  assert.deepEqual([lost.contest, lost.stats.badges], [null, 0], "a loss has no contest");
});

test("badges: ties, zero, bots", () => {
  const all = () => true, none = () => false;
  const c = (hugs, rescues, lastHugs = 0) => ({ hugs, rescues, lastHugs });
  // a clear winner of each; the bot's badge is shown, not paid
  let r = contestOf({ p1: c(5, 0), p2: c(2, 3), bot1: c(1, 4) }, s => s.startsWith("p"));
  assert.deepEqual(r.rows.map(q => [q.slot, q.paid, q.badges, q.coins]), [["p1", true, ["hugs"], 5 * 2 + 3], ["p2", true, [], 2 * 2 + 3 * 2], ["bot1", false, ["rescues"], 0]]);
  // a tie: all tied kids get it, a bot among them is shown
  r = contestOf({ p1: c(3, 0), p2: c(3, 1), bot1: c(3, 0) }, s => s.startsWith("p"));
  assert.deepEqual(r.rows.map(q => [q.slot, q.badges]), [["p1", ["hugs"]], ["p2", ["hugs", "rescues"]], ["bot1", ["hugs"]]]);
  // nobody has a rescue: no badge for it
  r = contestOf({ p1: c(1, 0), p2: c(0, 0) }, all);
  assert.deepEqual(r.rows.map(q => q.badges), [["hugs"], []]);
  // no player at all and no badge: no row
  assert.deepEqual(contestOf({ bot1: c(0, 0) }, none).rows, []);
  // the last hug is in the coins
  assert.equal(contestOf({ p1: c(1, 0, 1) }, all).rows[0].coins, REWARD.PER_HUG + REWARD.LAST_HUG + REWARD.BADGE);
});

test("contest lines of computeReward, in order; a loss pays hugs and rescues only", () => {
  const stats = { hugs: 6, playerHugs: 4, playerRescues: 2, lastHugs: 1, badges: 2, rests: 0, starCoins: 0, rainCoins: 0 };
  const result = { world: "park", n: 1, time: 30, win: true, nobodyOut: true, fast: true, stats };
  const c = computeReward(freshProgress(), result);
  const lines = c.reward.parts.filter(p => ["hugs", "rescues", "lastHug", "badges"].includes(p.reason));
  assert.deepEqual(lines, [{ reason: "hugs", amount: 4 * REWARD.PER_HUG }, { reason: "rescues", amount: 2 * REWARD.PER_RESCUE }, { reason: "lastHug", amount: REWARD.LAST_HUG }, { reason: "badges", amount: 2 * REWARD.BADGE }]);
  const lost = computeReward(freshProgress(), { ...result, win: false });
  assert.deepEqual(lost.lines, [{ reason: "hugs", amount: 4 * REWARD.PER_HUG }, { reason: "rescues", amount: 2 * REWARD.PER_RESCUE }]);
});

// SPEC-122: a slot's counts are its kid's own: not a bot's who played for him, nothing from before the kid took the slot
test("a kid's counts leave out what a bot did in his slot and what was done there before him", () => {
  const { g, l0 } = hugScene({ kind: "bot" });
  const slot = l0.slot, counts = isKid => withGame(g, () => levelResult(true, isKid)).perSlot[slot];
  hugNow(g);                                                       // the bot's hug
  assert.equal(counts().hugs, 1, "a bot's slot counts the bot's own");
  assert.equal(counts(l => l.slot === slot).hugs, 0, "a kid's slot does not count the bot's hug");
  withGame(g, () => logEvent("hug", { who: l0.id, kind: "player" }));
  assert.equal(counts(l => l.slot === slot).hugs, 1, "his own hug counts, whoever plays the slot now");
  l0.countFrom = g.eventSeq;                                       // another kid takes the slot
  withGame(g, () => { logEvent("star", { who: l0.id }); logEvent("rescued", { who: 1, by: "player", helper: l0.id }); });
  const c = counts(l => l.slot === slot);
  assert.deepEqual([c.hugs, c.rescues, c.starCoins], [0, 1, CFG.STAR_COINS]);
});

test("a rest counts as a player's rest by who fell, not by who holds the slot when the time runs out", () => {
  const rests = (fell, now) => {
    const g = createGame({ world: "park", n: 2, seed: 11, slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] });
    const l = g.littles[0];
    l.kind = fell;
    for (const o of g.littles.slice(1)) Object.assign(o, { state: "rest", restTimer: 1e9 });
    Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "chase", stun: 0, slip: 0, blush: 0, pushCd: 0, noPush: 0 });
    Object.assign(l, { x: 510, y: 320, state: "ok", invuln: 0, task: "idle" });
    withGame(g, checkContacts);                                    // Dad pushes him
    assert.equal(l.state, "down");
    Object.assign(l, { kind: now, downTimer: 0 });
    withGame(g, () => updateDowned(DT));
    return [g.stats.rests, g.stats.playerRests];
  };
  assert.deepEqual(rests("player", "bot"), [1, 1], "the kid fell, a bot holds the slot: the kid's rest");
  assert.deepEqual(rests("bot", "player"), [1, 0], "the bot fell, a kid holds the slot: not a player's rest");
});

test("the autopilot throws the kid's own kisses (an online game has no shared stock)", () => {
  const g = createGame({ world: "park", n: 1, seed: 11, mode: "online-a", slots: [{ slot: "p1", kind: "player", kisses: 2 }] });
  const l = g.littles[0];
  Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9 });
  Object.assign(l, { x: 480 - 3 * l.r - g.big.r, y: 320, dir: 0 });
  g.items = []; g.safeZone = null;
  withGame(g, () => autopilot(true, "careful"));
  for (let i = 0; i < 60 && l.kisses === 2; i++) step(g, DT);
  assert.equal(l.kisses, 1);
});
