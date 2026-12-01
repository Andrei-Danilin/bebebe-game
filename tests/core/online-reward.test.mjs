// SPEC-046 AC 1-3 / 13: splitOnlineReward (the AC 13 table and its invariants) and levelCoins taken from the right computeReward parts
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, WORLDS, computeReward, freshProgress, levelCoinsOf, levelsPerWorld, splitOnlineReward } from "../../src/core/index.js";

const split = (levelCoins, friends, share) => splitOnlineReward({ levelCoins, friends, share });

test("the numbers of the spec: bonus 0.5 per friend, at most 1.0; share 10 steps, 50 by default", () => {
  assert.deepEqual([CFG.ONLINE.FRIEND_BONUS, CFG.ONLINE.FRIEND_BONUS_MAX, CFG.ONLINE.SHARE_STEP, CFG.ONLINE.SHARE_DEFAULT], [0.5, 1, 10, 50]);
});

test("the AC 13 table", () => {
  const rows = [
    [[20, 0, 50], { pool: 20, bonusCoins: 0, owner: 20, each: 0 }],
    [[20, 1, 50], { pool: 30, bonusCoins: 10, owner: 15, each: 15 }],
    [[20, 2, 50], { pool: 40, bonusCoins: 20, owner: 20, each: 10 }],
    [[20, 4, 50], { pool: 40, bonusCoins: 20, owner: 20, each: 5 }],
    [[20, 1, 0], { pool: 30, bonusCoins: 10, owner: 30, each: 0 }],
    [[20, 1, 100], { pool: 30, bonusCoins: 10, owner: 0, each: 30 }],
    [[7, 3, 30], { pool: 14, bonusCoins: 7, owner: 11, each: 1 }],
    [[0, 2, 50], { pool: 0, bonusCoins: 0, owner: 0, each: 0 }]
  ];
  for (const [args, want] of rows) assert.deepEqual(split(...args), want, JSON.stringify(args));
});

test("never negative, and owner + each × friends === pool, over a wide sweep", () => {
  for (let coins = 0; coins <= 60; coins++) for (let friends = 0; friends <= 4; friends++) for (let share = 0; share <= 100; share += CFG.ONLINE.SHARE_STEP) {
    const r = split(coins, friends, share);
    const where = `${coins}/${friends}/${share}`;
    assert.ok(r.pool >= 0 && r.owner >= 0 && r.each >= 0, where);
    assert.equal(r.owner + r.each * friends, r.pool, where);
    assert.equal(r.bonusCoins, r.pool - coins, where);
    assert.ok(r.pool <= coins * 2, "two kids can at most double the level's coins: " + where);
    if (friends === 0) assert.equal(r.owner, coins, "0 friends: the single-play number");
  }
});

test("a pure function: same arguments, same answer; garbage reads as zero", () => {
  assert.deepEqual(split(20, 2, 50), split(20, 2, 50));
  assert.deepEqual(split(-5, 2, 50), split(0, 2, 50));
  assert.deepEqual(split(20, -1, 50), split(20, 0, 50));
});

// the level's coins come from firstWin / replay + newStars + rests of computeReward: not the hugs and not the picked-up stars
const result = (extra = {}) => ({ win: true, world: "park", n: 1, nobodyOut: true, fast: false, stats: { starCoins: 6, playerHugs: 4, rests: 0, ...extra.stats }, ...extra });

test("levelCoinsOf: firstWin + newStars (+ the rests cut), never the hugs or the star pickups; a loss is 0", () => {
  const first = computeReward(freshProgress(), result());
  const want = first.reward.parts.filter(p => ["firstWin", "newStars"].includes(p.reason)).reduce((s, p) => s + p.amount, 0);
  assert.ok(want > 0);
  assert.ok(first.reward.parts.some(p => p.reason === "hugs") && first.reward.parts.some(p => p.reason === "star"), "the sample has both kinds of parts");
  assert.equal(levelCoinsOf(first.reward), want);
  // a replay with the same stars: only the replay line
  const p = freshProgress(); p.worlds.park.won[1] = true; p.worlds.park.stars[1] = 3;
  const again = computeReward(p, result({ nobodyOut: true, fast: true }));
  const replay = again.reward.parts.find(x => x.reason === "replay").amount;
  assert.equal(levelCoinsOf(again.reward), replay);
  // rests are inside levelCoins (negative part)
  const tired = computeReward(freshProgress(), result({ stats: { starCoins: 0, playerHugs: 0, rests: 3 } }));
  const rests = tired.reward.parts.find(x => x.reason === "rests");
  assert.ok(rests && rests.amount < 0, "this sample has rests");
  assert.equal(levelCoinsOf(tired.reward), tired.reward.parts.filter(x => ["firstWin", "newStars", "rests"].includes(x.reason)).reduce((s, x) => s + x.amount, 0));
  assert.equal(levelCoinsOf(computeReward(freshProgress(), { ...result(), win: false }).reward), 0);
  assert.equal(levelCoinsOf(null), 0);
});

// SPEC-072 (carry-over of the SPEC-068 review): the client cuts a result line over RESULT_LINE_MAX, so no honest level may reach it — the biggest line the rules can make (a first win with every star new,
// at every level of every world, the owner keeping all of it, four friends adding the largest bonus) stays under it
test("the largest online result line is under RESULT_LINE_MAX", () => {
  let biggest = 0;
  for (const world of WORLDS) for (let n = 1; n <= levelsPerWorld(); n++) {
    const { reward } = computeReward(freshProgress(), { win: true, world, n, nobodyOut: true, fast: true, stats: { starCoins: 0, playerHugs: 0, rests: 0 } });
    biggest = Math.max(biggest, splitOnlineReward({ levelCoins: levelCoinsOf(reward), friends: 4, share: 0 }).owner);
  }
  assert.ok(biggest > 0 && biggest < CFG.ONLINE.RESULT_LINE_MAX, `${biggest} against ${CFG.ONLINE.RESULT_LINE_MAX}`);
});
