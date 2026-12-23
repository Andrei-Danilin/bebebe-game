// SPEC-106 AC 2: the Room's roomState and result go through decodeRoomState / decodeResult (core/snapshot.js) once, in online/net.js. A good message comes out as it went in (the fields the client
// reads); a malformed one is dropped (null), a field of the wrong kind is left out or put back to its default, a number is clamped or the line dropped, and what lied is told in `problems`.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, decodeHud, decodeResult, decodeRoomState } from "../../src/core/index.js";

test("a dropped kid's place is held for less time than an empty room lives: the slot is freed before the room is closed", () => {
  assert.ok(CFG.ONLINE.REJOIN_TIME < CFG.ONLINE.EMPTY_ROOM_TTL);
});

const human = (i, extra = {}) => ({ kind: "human", name: { adj: i, animal: 3 }, look: { hair: i, hat: 0, jacket: 1, pants: 2 }, connected: true, ...extra });
const state = (extra = {}) => ({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 2, phase: "lobby", round: 1, locked: false, share: 50, step: "choosing", map: null,
  slots: [human(0), human(1), { kind: "bot" }, { kind: "bot" }, { kind: "bot" }], ...extra });
const world = { open: true, reason: "start", unlocked: 3, won: 3, stars: "31" };
const result = (extra = {}) => ({ type: "result", id: 1, slot: 0, host: 0, friends: 2, win: true, world: "park", n: 1, time: 30, nobodyOut: true, fast: false, stats: { hugs: 3 }, mine: { hugs: 2 }, owner: true,
  coins: { level: 20, bonus: 20, toFriends: 20, hugs: 2, total: 22 }, lines: [{ reason: "onlineLevel", amount: 20 }, { reason: "hugs", amount: 2 }], opened: { world: "park", n: 2, by: 0 }, gain: { name: "park", n: 1, stars: 2, unlocked: 2 },
  reward: { win: true, coins: 22, starCoins: 0, stars: 2, nobodyOut: true, fast: false, target: 60, first: true, base: 20, newStars: 2, newBest: true, world: "park", level: 1, worldDone: false,
    parts: [{ reason: "onlineLevel", amount: 20 }, { reason: "onlineToFriends", amount: -20 }], bonusUnlocked: false, worldOpened: null }, ...extra });

test("decodeRoomState: a good roomState comes out as it went in, with the map and the signature", () => {
  const m = state({ owner: 1, phase: "play", share: 30, step: "waiting", sig: "abc", map: { park: world, field: { ...world, open: false, reason: "locked", unlocked: 1, won: 0, stars: "" } } });
  assert.deepEqual(decodeRoomState(m), m);
  assert.deepEqual(decodeRoomState(state({ owner: null })).owner, null, "no owner is null");
});

test("decodeRoomState: no object, no world, no slots or too many slots is dropped", () => {
  for (const bad of [null, undefined, 7, "x", [], {}, state({ world: "__proto__" }), state({ world: 5 }), state({ slots: "x" }), state({ slots: undefined }), state({ slots: Array(CFG.ONLINE.MAX_LITTLES + 1).fill({ kind: "bot" }) })]) assert.equal(decodeRoomState(bad), null, JSON.stringify(bad)?.slice(0, 60));
});

test("decodeRoomState: a field of the wrong kind is put back to its default, a world of the map that is not well formed is left out", () => {
  const d = decodeRoomState(state({ owner: 9, n: 99, phase: "other", round: -3, locked: "yes", share: 55, step: 1, code: 5, sig: {},
    slots: [human(0, { name: { adj: "x", animal: 1 }, look: "no", connected: undefined }), { kind: "human", name: null }, "junk", null, { kind: "alien" }],
    map: { park: world, field: { open: "yes" }, city: { ...world, stars: "9" }, school: { ...world, won: 2 ** 40 }, beach: { ...world, reason: "because" } } }));
  assert.deepEqual([d.owner, d.n, d.phase, d.round, d.locked, d.share, d.step, d.code], [null, 1, "lobby", 0, false, CFG.ONLINE.SHARE_DEFAULT, "choosing", ""]);
  assert.equal("sig" in d, false);
  assert.deepEqual(d.slots, [{ kind: "human", name: null, look: null, connected: true }, { kind: "human", name: null, look: null, connected: true }, { kind: "bot" }, { kind: "bot" }, { kind: "bot" }]);
  assert.deepEqual(Object.keys(d.map), ["park"], "only the world that is well formed");
  assert.equal(decodeRoomState(state({ map: { park: { open: 1 } } })).map, null, "no world well formed: no map");
});

test("decodeResult: a good result comes out with what the client reads: coins, lines, the world change, what it opened, the reward", () => {
  const problems = [], d = decodeResult(result(), problems);
  assert.deepEqual(problems, []);
  assert.deepEqual([d.type, d.id, d.slot, d.host, d.friends, d.world, d.n, d.owner, d.win], ["result", 1, 0, 0, 2, "park", 1, true, true]);
  assert.deepEqual(d.coins, { level: 20, bonus: 20, toFriends: 20, hugs: 2, total: 22 });
  assert.deepEqual(d.lines, result().lines);
  assert.deepEqual(d.gain, { name: "park", n: 1, stars: 2, unlocked: 2 });
  assert.deepEqual(d.opened, { world: "park", n: 2, by: 0 });
  assert.deepEqual(d.reward, result().reward);
  assert.deepEqual([d.mine, d.stats], [{ hugs: 2 }, { hugs: 3 }], "the counts are kept, numbers only");
  assert.equal(decodeResult(result({ mine: "x", stats: [] })).mine, null);
});

test("decodeResult: a level not won has no coins, no lines, no gain; a friend's has no gain", () => {
  const lost = decodeResult({ type: "result", id: 2, slot: 1, win: false, world: "field", n: 5, time: 12 });
  assert.deepEqual([lost.win, lost.coins, lost.lines, lost.gain, lost.reward, lost.opened, lost.host], [false, {}, [], null, null, null, null]);
  assert.equal(decodeResult(result({ owner: false, gain: null })).gain, null);
});

test("decodeResult: no object, no world or no level is dropped", () => {
  for (const bad of [null, 3, "x", [], {}, result({ world: "nowhere" }), result({ world: undefined }), result({ n: 0 }), result({ n: 99 }), result({ n: 1.5 })]) assert.equal(decodeResult(bad), null);
});

test("decodeResult: a world change that lies is dropped and told; a line of an unknown kind or no whole amount is dropped and told, a huge one is cut and told, a zero or a negative one is dropped", () => {
  const max = CFG.ONLINE.RESULT_LINE_MAX, problems = [];
  const d = decodeResult(result({ gain: { name: "__proto__", n: 1, stars: 2, unlocked: 2 },
    lines: [{ reason: "onlineLevel", amount: 1e9 }, { reason: "bogus", amount: 5 }, { reason: "hugs", amount: 2.5 }, null, "x", { reason: "hugs", amount: 2 }, { reason: "hugs", amount: 0 }, { reason: "onlineShare", amount: -4 }] }), problems);
  assert.equal(d.gain, null);
  assert.deepEqual(d.lines, [{ reason: "onlineLevel", amount: max }, { reason: "hugs", amount: 2 }]);
  assert.deepEqual(problems, ["gain", "amount", "line", "line", "line", "line"], "in the order of the message");
  for (const gain of [{ name: "park", n: 99, stars: 7, unlocked: 99 }, { name: "park", n: 1, stars: 2, unlocked: 0 }, { name: "park", n: 1, stars: 2.5, unlocked: 2 }, "park", 5]) {
    const p = []; assert.equal(decodeResult(result({ gain }), p).gain, null); assert.deepEqual(p, ["gain"]);
  }
  const p = []; assert.deepEqual(decodeResult(result({ lines: "not a list" }), p).lines, []); assert.deepEqual(p, [], "a list that is none is told of nothing");
});

test("decodeResult: the reward keeps only known fields and part reasons; numbers must be finite", () => {
  const d = decodeResult(result({ reward: { win: true, coins: Infinity, stars: 2, worldOpened: "nowhere", world: 7, evil: 1, parts: [{ reason: "hugs", amount: 2 }, { reason: "bogus", amount: 1 }, { reason: "hugs", amount: NaN }, null] }, coins: { total: "9", hugs: 2, extra: 5 } }));
  assert.deepEqual(d.reward, { stars: 2, win: true, parts: [{ reason: "hugs", amount: 2 }], worldOpened: null });
  assert.deepEqual(d.coins, { hugs: 2 });
  assert.equal(decodeResult(result({ reward: "x" })).reward, null);
});

test("decodeRoomState: a look is four whole numbers inside the wardrobe's lists and known accessories, else null (a hair that is not there would make makeLook throw)", () => {
  const look = (extra = {}) => decodeRoomState(state({ slots: [human(0, { look: { hair: 0, hat: 0, jacket: 0, pants: 0, ...extra } }), { kind: "bot" }] })).slots[0].look;
  assert.deepEqual(look(), { hair: 0, hat: 0, jacket: 0, pants: 0 });
  for (const bad of [{ hair: 999 }, { hat: -1 }, { jacket: 1.5 }, { pants: "1" }, { hair: null }]) assert.equal(look(bad), null, JSON.stringify(bad));
  assert.deepEqual(look({ extra: "nope", dadExtra: "x".repeat(500) }), { hair: 0, hat: 0, jacket: 0, pants: 0 }, "an accessory that is not on its list is none");
  assert.equal(decodeRoomState(state({ slots: [human(0, { look: [] }), { kind: "bot" }] })).slots[0].look, null);
});

test("decodeResult: more lines or parts than there are reasons are not honest: the rest is dropped and told; a slot or host out of the room is put back", () => {
  const lines = Array.from({ length: 9 }, () => ({ reason: "hugs", amount: 1 })), problems = [];
  const d = decodeResult(result({ lines, slot: CFG.ONLINE.MAX_LITTLES, host: CFG.ONLINE.MAX_LITTLES, opened: { world: "park", n: 2, by: CFG.ONLINE.MAX_LITTLES }, reward: { parts: Array.from({ length: 40 }, () => ({ reason: "hugs", amount: 1 })) } }), problems);
  assert.equal(d.lines.length, 7);
  assert.deepEqual(problems, ["line", "line"]);
  assert.deepEqual([d.slot, d.host, d.opened.by], [0, null, null]);
  assert.equal(d.reward.parts.length, 14);
});

test("SPEC-109: decodeResult keeps the contest rows (slot, counts, coins, medals) and drops what lies; no contest, no field", () => {
  const contest = { rows: [{ slot: "p1", paid: true, hugs: 4, rescues: 1, coins: 13, badges: ["hugs"] }, { slot: "bot3", paid: false, hugs: 1, rescues: 3, coins: 0, badges: ["rescues"] }] };
  assert.deepEqual(decodeResult(result({ reward: { ...result().reward, contest } })).reward.contest, contest);
  const odd = decodeResult(result({ reward: { ...result().reward, contest: { rows: [{ slot: "x9", hugs: 1 }, { slot: "p2", paid: "yes", hugs: -5, rescues: 1.5, coins: "9", badges: ["hugs", "gold", "hugs"] }, null] } } })).reward.contest;
  assert.deepEqual(odd, { rows: [{ slot: "p2", paid: false, hugs: 0, rescues: 0, coins: 0, badges: ["hugs"] }] });
  for (const none of [undefined, null, {}, { rows: [] }, { rows: "p1" }]) assert.ok(!("contest" in decodeResult(result({ reward: { ...result().reward, contest: none } })).reward), JSON.stringify(none));
});

test("SPEC-110: decodeHud puts the players' rests and the phase on the view game; a lost game is not a decided win", () => {
  const g = { stats: { time: 0, hugs: 0, playerRests: 0 }, phase: "play", pendingWin: 0 };
  for (const [ph, win] of [["play", 0], ["hugEnd", 1], ["kindWalk", 1], ["rain", 1], ["won", 1], ["loseBeat", 0], ["lost", 0]]) {
    decodeHud(g, { t: 12.5, hugs: 2, rests: 3, hp: 1, mhp: 5, ph });
    assert.deepEqual([g.phase, g.pendingWin, g.stats.playerRests, g.stats.hugs, g.stats.time], [ph, win, 3, 2, 12.5], ph);
  }
  decodeHud(g, { t: 1, hugs: 0, ph: "play" });
  assert.equal(g.stats.playerRests, 0, "an older sender's hud has no rests: none");
  decodeHud(g, { t: 1, hugs: 0, rests: -4.7, ph: "play" });
  assert.equal(g.stats.playerRests, 0, "never below 0");
  for (const bad of [Infinity, 1e9, "3", NaN]) { decodeHud(g, { t: 1, hugs: 0, rests: bad, ph: "play" }); assert.equal(g.stats.playerRests, 0, `rests ${bad} is no number of rests`); }
});

test("SPEC-110: decodeResult keeps a loss: win false, the hugs line, no owner or gain", () => {
  const lost = result({ win: false, owner: false, host: null, friends: 0, opened: null, gain: null, coins: { hugs: 2, total: 2 }, lines: [{ reason: "hugs", amount: 2 }],
    reward: { win: false, coins: 2, starCoins: 0, parts: [{ reason: "hugs", amount: 2 }], worldOpened: null } });
  const problems = [], d = decodeResult(JSON.parse(JSON.stringify(lost)), problems);
  assert.deepEqual(problems, []);
  assert.deepEqual([d.win, d.owner, d.gain, d.opened, d.lines, d.coins], [false, false, null, null, [{ reason: "hugs", amount: 2 }], { hugs: 2, total: 2 }]);
});
