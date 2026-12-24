// SPEC-012 AC 10 / SPEC-126: the practice game is the playable lesson — createGame({ practice: 1 }): one player, one bot, seven
// steps, no way to lose it, nothing paid. Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CELL, CFG, autopilot, createGame, inDanger, inSafe, step, withGame } from "../../src/core/index.js";
import { logEvent } from "../../src/core/events.js";

const DT = CFG.STEP, T = CFG.TUTORIAL;
const newLesson = (seed = 17) => createGame({ world: "park", n: 1, seed, practice: 1, slots: [{ slot: "p1", kind: "player" }] });
// steps the game until `done()` or for `seconds`; `drive` sets the controls before each step. → done()
function run(g, seconds, done = () => false, drive = () => {}) {
  for (let i = 0; i < Math.round(seconds / DT) && !done(); i++) { drive(g); step(g, DT); }
  return done();
}
const press = (g, x, y, tiptoe = false) => Object.assign(g.inputs.p1, { mx: x, my: y, tiptoe });
const rest = g => press(g, 0, 0);
// the stick toward a point (a function: the point may move)
const toward = (point, tiptoe = false) => g => {
  const p = g.littles[0], q = point(g), d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
  press(g, (q.x - p.x) / d, (q.y - p.y) / d, tiptoe);
};
const place = (who, x, y) => Object.assign(who, { x, y, kx: 0, ky: 0 });
const behind = (g, gap) => ({ x: g.big.x - Math.cos(g.big.dir) * gap, y: g.big.y - Math.sin(g.big.dir) * gap });
const near = (a, b, d) => Math.hypot(a.x - b.x, a.y - b.y) <= d;
// the steps before `n` time out, one a frame
function skipTo(g, n) {
  while (g.tut.step < n) { g.tut.t = T.stepMax; step(g, DT); }
  return g;
}
// the hint events: [step that starts, did the finished one's action work] — the client draws its "Super!" from it
const hints = g => g.fx.filter(e => e.type === "hint" && e.kind === "practice").map(e => [e.step, e.done]);
const downs = g => g.events.filter(e => e.type === "down").map(e => e.who);
const paid = g => ["coins", "spent", "result", "win"].filter(type => g.events.some(e => e.type === type));

test("the lesson's numbers", () => {
  assert.deepEqual([T.soloHearts, T.hearts, T.hearMax, T.stepMax, T.markR], [3, 6, 3, 45, 0.8]);
  assert.deepEqual([T.speedMult, T.pushCooldownMult, T.itemEvery, T.itemMax, T.bananaShare, T.bananaMin, T.bothDownStand, T.nearCells], [0.6, 2, 3, 6, 0.4, 2, 3, 1.5]);
});

test("the lesson starts at step 1: one player and one bot, Dad on the meadow with his back to the player, a target", () => {
  const g = newLesson(), [p] = g.littles;
  assert.deepEqual([g.tutorialGame, g.littles.length, g.big.hp, g.big.maxHp, g.big.boss, g.levelInfo.type], [1, 2, T.hearts, T.hearts, null, "tutorial"]);
  assert.deepEqual([g.tut.step, g.tut.done], [1, Array(7).fill(false)]);
  const [x, y] = CFG.TUTORIAL_LOOK.runTo;
  assert.deepEqual(g.tut.target, { x: x * CELL, y: y * CELL });
  assert.equal(withGame(g, () => inSafe(g.tut.target)), false, "the target is outside the home");
  assert.ok(Math.cos(g.big.dir - Math.atan2(g.big.y - p.y, g.big.x - p.x)) > 0.99, "his back is turned");
  assert.deepEqual(structuredClone(g.tut), g.tut, "plain data");
  assert.equal(g.tutorialInv.kisses, T.kisses);
});

test("step 1, run: Dad notices nothing; on the target the step is over, and the hint event says the action worked", () => {
  const g = newLesson(), dad = [g.big.x, g.big.y, g.big.dir];
  place(g.littles[0], g.big.x + 60, g.big.y);   // right in front of him, running
  run(g, 1, undefined, gm => press(gm, 0, gm.littles[0].y > gm.big.y ? -1 : 1));
  assert.deepEqual([[g.big.x, g.big.y, g.big.dir], downs(g), g.tut.step], [dad, [], 1]);
  rest(g);
  place(g.littles[0], g.tut.target.x - 3 * CELL, g.tut.target.y);
  g.fx.length = 0;
  assert.ok(run(g, 3, () => g.tut.step === 2, toward(gm => gm.tut.target)));
  assert.equal(g.tut.done[0], true);
  assert.deepEqual(hints(g), [[2, true]]);
});

test("step 1 is also done by a hug: steps 1-3 end together, with one hint event", () => {
  const g = newLesson(), [p] = g.littles;
  Object.assign(p, behind(g, g.big.r + p.r));
  g.fx.length = 0;
  run(g, 0.2);
  assert.deepEqual([g.tut.step, g.tut.done.slice(0, 4)], [4, [true, true, true, false]]);
  assert.deepEqual(hints(g), [[4, true]]);
});

// at step 2, the player left of Dad (behind him), 4 cells away, everything calm
function sneaking() {
  const g = skipTo(newLesson(), 2);
  place(g.littles[0], g.big.x - 4 * CELL, g.big.y);
  place(g.littles[1], g.spawns.small[1].x, g.spawns.small[1].y);
  return g;
}
// runs up and down behind Dad until he turns round (or `seconds` pass)
function runBehind(g, seconds, tiptoe = false) {
  const x = g.big.x - 4 * CELL, y = g.big.y, heard = g.tut.heard;
  let up = 1;
  return run(g, seconds, () => g.tut.heard > heard, gm => {
    const p = gm.littles[0];
    if (Math.abs(p.y - y) > CELL) up = p.y > y ? -1 : 1;
    press(gm, p.x > x + 4 ? -0.1 : 0, up, tiptoe);
  });
}

test("step 2, tiptoe: a run near Dad turns him round without a push, tiptoe does not; after hearMax turns he hears no more", () => {
  const g = sneaking(), face = g.tut.face;
  assert.equal(runBehind(g, 4, true), false, "tiptoe: he does not turn");
  assert.equal(g.big.dir, face);
  for (let i = 1; i <= T.hearMax; i++) {
    assert.ok(runBehind(g, 8), `turn ${i}`);
    rest(g);
    run(g, CFG.HEAR_TURN_TIME);
    assert.ok(Math.cos(g.big.dir - face) < 0, "he looks back at the feet");
    run(g, CFG.HEAR_COOLDOWN + 1);
    assert.ok(Math.cos(g.big.dir - face) > 0.99, "and turns back");
  }
  assert.equal(runBehind(g, 8), false, "he hears no more");
  assert.deepEqual([g.tut.heard, downs(g), g.tut.step], [T.hearMax, [], 2]);
});

test("step 2 ends behind Dad and near; its target is the spot behind him", () => {
  const g = sneaking();
  assert.ok(near(g.tut.target, behind(g, g.big.r + 11 + CELL / 2), 1));
  assert.ok(run(g, 8, () => g.tut.step === 3, toward(gm => gm.tut.target, true)));
  assert.equal(g.tut.done[1], true);
});

// at step 2, `gap` px behind Dad (his own frame)
function atHisBack() {
  const g = sneaking(), [p] = g.littles;
  Object.assign(p, behind(g, g.big.r + p.r + CELL / 2));
  return g;
}
test("step 2 is done only by tiptoeing behind him: standing there or running there is not enough", () => {
  const still = atHisBack();
  run(still, 1);
  assert.deepEqual([still.tut.step, still.tut.done[1]], [2, false], "standing");
  const running = atHisBack();
  run(running, 0.1, undefined, gm => press(gm, 0, 1));
  assert.deepEqual([running.tut.step, running.tut.done[1]], [2, false], "running");
  const tip = atHisBack();
  run(tip, 0.1, undefined, gm => press(gm, 0, 1, true));
  assert.deepEqual([tip.tut.step, tip.tut.done[1]], [3, true], "tiptoe");
});

test("step 2: he ran up, was heard, tiptoed to the ring and stopped: done when Dad turns back; having run there is not", () => {
  for (const tiptoe of [true, false]) {
    const g = sneaking(), [p] = g.littles;
    assert.ok(runBehind(g, 8), "he turns round");
    run(g, CFG.HEAR_TURN_TIME);
    assert.ok(Math.cos(g.big.dir - g.tut.face) < 0, "he still looks at the feet");
    place(p, g.big.x - 4 * CELL, g.big.y);
    const ring = () => behind({ ...g, big: { ...g.big, dir: g.tut.face } }, g.big.r + p.r + CELL / 2);
    run(g, 6, () => near(p, ring(), 3), gm => (tiptoe ? toward(ring, true) : toward(ring))(gm));
    press(g, 0, 0);   // and stops, as asked
    assert.ok(near(p, ring(), 6), "on the ring");
    run(g, CFG.HEAR_COOLDOWN + 2);
    assert.deepEqual([g.tut.step, g.tut.done[1]], tiptoe ? [3, true] : [2, false], `tiptoe ${tiptoe}`);
  }
});

test("step 2: after hearMax turns, standing behind him and near is enough", () => {
  const g = atHisBack();
  g.tut.heard = T.hearMax;
  run(g, 0.1);
  assert.deepEqual([g.tut.step, g.tut.done[1]], [3, true]);
});

test("step 2 that times out next to him is not done, and neither is step 3", () => {
  const g = atHisBack();
  g.tut.t = T.stepMax;
  run(g, 1);
  assert.deepEqual([g.tut.step, g.tut.done.slice(1, 3)], [3, [false, false]]);
});

test("step 4 that times out stands the fallen friend up", () => {
  const g = skipTo(newLesson(), 4), [, bot] = g.littles;
  assert.ok(run(g, 20, () => bot.state === "down"));
  g.tut.t = T.stepMax;
  step(g, DT);
  assert.deepEqual([g.tut.step, bot.state, g.tut.done[3]], [5, "ok", false]);
});

test("step 5: a slip while he searches after a chase of the player is done too, though the kid ran home; on a look it is not", () => {
  for (const [state, expected] of [["search", [6, true]], ["look", [5, false]]]) {
    const g = chased(newLesson(), 0);
    step(g, DT);   // the chase is on
    assert.equal(g.big.state, "chase");
    Object.assign(g.big, { state, timer: 9 });
    place(g.littles[0], g.spawns.small[0].x, g.spawns.small[0].y);   // home, far from where he saw him
    g.big.dir = Math.PI / 2;
    slipNow(g);
    assert.deepEqual([g.tut.step, g.tut.done[4]], expected, state);
  }
});

test("step 5: no banana lies in Dad's house", () => {
  const g = skipTo(newLesson(), 5);
  let inside = 0, spawned = 0;
  for (let i = 0; i < 400; i++) {
    g.items = []; g.itemCd = 0;
    step(g, DT);
    for (const it of g.items) { spawned++; if (withGame(g, () => inDanger(it))) inside++; }
  }
  assert.ok(spawned > 300, `${spawned}`);
  assert.equal(inside, 0);
});

test("step 6 takes Dad out of his house", () => {
  const g = skipTo(newLesson(), 5), z = g.dangerZone;
  Object.assign(g.big, { x: z.x + z.w / 2, y: z.y + z.h / 2, path: [], goal: null });
  g.tut.t = T.stepMax;
  step(g, DT);
  const [x, y] = CFG.TUTORIAL_LOOK.dadStart;
  assert.ok(near(g.big, { x: x * CELL, y: y * CELL }, 2), `${g.big.x} ${g.big.y}`);
});

test("step 3, hug: the first hug ends it; a hug made earlier ends steps 2 and 3 together", () => {
  const g = skipTo(newLesson(), 3);
  place(g.littles[0], g.big.x - 3 * CELL, g.big.y);
  assert.ok(near(g.tut.target, behind(g, g.big.r + 13), 1));
  assert.ok(run(g, 5, () => g.tut.step === 4, toward(gm => behind(gm, gm.big.r))));
  assert.deepEqual([g.tut.done[2], g.big.hp], [true, T.hearts - 1]);
  const h = sneaking();
  Object.assign(h.littles[0], behind(h, h.big.r + 11));
  assert.ok(run(h, 0.2, () => h.tut.step === 4));
  assert.deepEqual(h.tut.done.slice(1, 3), [true, true]);
});

test("step 4, rescue: Dad turns to the bot and pushes him, then nobody; the friend is up again — done", () => {
  const g = skipTo(newLesson(), 4), [p, bot] = g.littles;
  assert.ok(run(g, 20, () => bot.state === "down"), "the bot runs at Dad and is pushed");
  place(p, g.big.x + Math.cos(g.big.dir) * (g.big.r + p.r), g.big.y + Math.sin(g.big.dir) * (g.big.r + p.r));
  run(g, 4);
  assert.deepEqual([p.state, downs(g), g.tut.step, bot.downTimer], ["ok", [1], 4, CFG.DOWN_TIME], "he pushes nobody else; the bot waits without a time");
  assert.ok(near(g.tut.target, bot, 1));
  place(p, bot.x + p.r + bot.r, bot.y);
  assert.ok(run(g, CFG.RESCUE_TIME + 1, () => g.tut.step === 5));
  assert.deepEqual([bot.state, g.tut.done[3]], ["ok", true]);
});

// a banana right under Dad; the lesson's step a moment later
function slipNow(g) {
  g.items = [{ id: 900, kind: "banana", x: g.big.x, y: g.big.y, t: 0, life: 99 }];
  run(g, 0.3, () => g.tut.step !== 5);
}
// step 5 with `who` standing in front of Dad until he is after him
function chased(g, who) {
  skipTo(g, 5);
  for (const l of g.littles) place(l, g.spawns.small[l.id].x, g.spawns.small[l.id].y);
  Object.assign(g.big, { dir: 0, state: "look", timer: 0, noPush: 0, pushCd: 0 });
  place(g.littles[who], g.big.x + 4 * CELL, g.big.y);
  g.littles[1 - who].botWait = 99;
  assert.ok(run(g, 0.2, () => g.big.state === "chase"), "he is after him");
  return g;
}

test("step 5, banana: Dad walks, only bananas and always one; its target is the nearest", () => {
  const g = skipTo(newLesson(), 5), dad = { x: g.big.x, y: g.big.y };
  place(g.littles[0], g.spawns.small[0].x, g.spawns.small[0].y);
  const kinds = new Set();
  let without = 0;
  run(g, 10, () => g.tut.step !== 5, gm => {
    for (const it of gm.items) kinds.add(it.kind);
    if (!gm.items.some(it => it.kind === "banana")) without++;
  });
  assert.deepEqual([[...kinds], without <= 1], [["banana"], true]);
  assert.ok(!near(g.big, dad, 1), "he walks");
  assert.ok(g.items.some(it => near(it, g.tut.target, 1)));
});

test("step 5: a slip on patrol or after the bot is no Super!: the step goes on and a banana lies again", () => {
  const g = skipTo(newLesson(), 5);
  for (const l of g.littles) Object.assign(place(l, g.spawns.small[l.id].x, g.spawns.small[l.id].y), { botWait: 99 });
  Object.assign(g.big, { state: "patrol", goal: null, path: [] });
  g.fx.length = 0;
  slipNow(g);
  assert.ok(g.big.slip > 0, "he slipped");
  assert.deepEqual([g.tut.step, g.tut.done[4], hints(g)], [5, false, []]);
  run(g, 0.2);
  assert.ok(g.items.some(it => it.kind === "banana" && it.t < 999));
  const bot = chased(newLesson(), 1);
  slipNow(bot);
  assert.deepEqual([bot.big.slip > 0, bot.tut.step, bot.tut.done[4]], [true, 5, false]);
});

test("step 5: Dad slips while he chases the player — done", () => {
  const g = chased(newLesson(), 0);
  g.fx.length = 0;
  slipNow(g);
  assert.deepEqual([g.tut.step, g.tut.done[4], hints(g)], [6, true, [[6, true]]]);
});

test("step 6, kiss: Dad faces the player and pushes nobody, the kisses never run out; a kiss that hits — done", () => {
  const g = skipTo(newLesson(), 6), [p] = g.littles;
  Object.assign(g.big, { slip: 0, stun: 0, pushCd: 0, blush: 0 });
  place(p, g.big.x - 3 * CELL, g.big.y);
  g.tutorialInv.kisses = 0;
  run(g, 1);
  assert.equal(g.tutorialInv.kisses, T.kisses, "refilled");
  assert.ok(Math.cos(g.big.dir - Math.atan2(p.y - g.big.y, p.x - g.big.x)) > 0.99, "he faces the player");
  assert.deepEqual([g.items, g.tut.target], [[], { x: g.big.x, y: g.big.y }]);
  p.dir = Math.PI;   // a kiss thrown away from him misses
  g.inputs.p1.kiss = true;
  run(g, 2);
  assert.deepEqual([g.tut.step, downs(g).includes(0)], [6, false]);
  p.dir = 0;
  g.inputs.p1.kiss = true;
  assert.ok(run(g, 2, () => g.tut.step === 7));
  assert.equal(g.tut.done[5], true);
});

test("step 6 is done by the player's kiss, not by the bot's", () => {
  const g = skipTo(newLesson(), 6);
  withGame(g, () => logEvent("kiss", { who: 1, result: "hit" }));
  run(g, CFG.STEP);
  assert.deepEqual([g.tut.step, g.tut.done[5]], [6, false]);
});

test("step 7, alone: soloHearts hearts, the bot may hug, items lie, no target; the last heart gone — practiceWin, nothing paid", () => {
  const g = skipTo(newLesson(), 7), [p] = g.littles;
  assert.deepEqual([g.big.hp, g.big.maxHp, g.tut.target, g.tutorialInv.kisses], [T.soloHearts, T.hearts, null, T.kisses]);
  run(g, T.itemEvery * 3);
  assert.ok(g.items.length >= 2, "items as in a practice");
  for (let k = 0; k < 20 && g.phase !== "won" && g.phase !== "kindWalk"; k++) {
    Object.assign(g.big, { stun: 0, slip: 0, hugCd: 0, blush: 0, pushCd: 0 });
    Object.assign(p, { state: "ok", dizzy: 0, hugCd: 0, hugAnim: 0 });
    place(p, ...Object.values(behind(g, g.big.r + p.r)));
    run(g, 0.1);
  }
  assert.ok(run(g, 10, () => g.phase === "won"));
  assert.deepEqual([g.big.hp, g.tut.done[6], g.events.filter(e => e.type === "practiceWin").length], [0, true, 1]);
  assert.deepEqual(paid(g), []);
});

test("hearts never fall below soloHearts before step 7 (hugs and kisses)", () => {
  for (const at of [3, 6]) {
    const g = skipTo(newLesson(), at), [p] = g.littles;
    g.big.hp = T.soloHearts + 0.5;
    g.inputs.p1.kiss = false;
    place(p, ...Object.values(behind(g, g.big.r + p.r)));
    run(g, 0.2);
    assert.equal(g.stats.hugs, 1);
    assert.equal(g.big.hp, T.soloHearts);
    Object.assign(g.big, { stun: 0, hugCd: 0, blush: 0 });
    Object.assign(p, { hugAnim: 0 });
    place(p, g.big.x - 3 * CELL, g.big.y);
    p.dir = 0;
    g.inputs.p1.kiss = true;
    run(g, 1);
    assert.deepEqual([g.big.hp, g.phase], [T.soloHearts, "play"]);
  }
});

test("stepMax moves every step 1–6 on, not as done: an idle player reaches step 7, and the last step never times out", () => {
  const g = newLesson(), seen = [1];
  g.fx.length = 0;
  run(g, 6 * T.stepMax + 1, () => g.tut.step === 7, gm => { if (gm.tut.step !== seen.at(-1)) seen.push(gm.tut.step); });
  assert.deepEqual([...seen, g.tut.step].filter((s, i, a) => s !== a[i - 1]), [1, 2, 3, 4, 5, 6, 7]);
  assert.ok(g.stats.time <= 6 * T.stepMax + 1);
  assert.deepEqual(hints(g), [2, 3, 4, 5, 6, 7].map(n => [n, false]));
  g.fx.length = 0;
  run(g, T.stepMax + 5);
  assert.deepEqual([g.tut.step, g.phase, hints(g)], [7, "play", []]);
});

test("both down stand up in every step: the lesson cannot be lost", () => {
  for (let n = 1; n <= 7; n++) {
    const g = skipTo(newLesson(), n);
    for (const l of g.littles) Object.assign(l, { state: "down", downTimer: CFG.DOWN_TIME, botWait: 99 });
    Object.assign(g.big, { noPush: 99 });
    run(g, T.bothDownStand + 0.1);
    assert.deepEqual([g.littles.map(l => l.state), g.phase, g.stats.rests], [["ok", "ok"], "play", 0], `step ${n}`);
  }
});

test("the autopilot plays the lesson to practiceWin in Node", () => {
  const g = newLesson();
  withGame(g, () => autopilot(true, "careful"));
  assert.ok(run(g, 600, () => g.phase === "won"));
  assert.equal(g.events.filter(e => e.type === "practiceWin").length, 1);
  assert.deepEqual(paid(g), []);
});
