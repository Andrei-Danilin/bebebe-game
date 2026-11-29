// SPEC-013 AC 3 (the pure part, no server): the Room's game — made from a lobby, driven by inputs, read back as compact snapshots.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
import { InputQueue, applyControls, calmWorld, drainEvents, forceWin, humanGone, humanJoined, isOver, makeGame, pinPlay, resultOf, slotName, snapshotOf, stepGame } from "../../online/src/sim.js";

const human = (i, extra = {}) => ({ name: { adj: i, animal: 15 - i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear: { glove: "mittens", gloveCharges: 3, kisses: 2, kits: 1, upgrades: { fastFeet: 1 } },
  entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null, ...extra });
const lobby = (slots, extra = {}) => ({ world: "park", n: 1, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null), ...extra });

test("the game of a lobby: a player in every held slot, a bot in the rest (a dropped kid's slot too), the humans' gear in one stock", () => {
  const g = makeGame(lobby([human(0), null, human(2), human(3, { awayUntil: Date.now() + 5000 })]), { seed: 3 });
  assert.deepEqual(g.littles.map(l => [l.slot, l.kind]), [["p1", "player"], ["p2", "bot"], ["p3", "player"], ["p4", "bot"], ["p5", "bot"]]);
  assert.deepEqual(Object.keys(g.inputs), ["p1", "p3"]);
  assert.equal(g.net, "online-a");
  assert.deepEqual([g.littles[0].kisses, g.littles[0].kits, g.littles[0].gloveCharges, g.littles[2].kisses], [2, 1, 3, 2], "each kid has his own gear");
  assert.deepEqual([g.stock.kisses, g.stock.kits], [0, 0], "no shared stock online");
  assert.deepEqual(g.littles[0].look, { hair: 0, hat: 1, jacket: 1, pants: 1 });
  assert.equal(g.littles[3].look.hair, 3, "the dropped kid's bot keeps his look");
  assert.deepEqual([g.world, g.level], ["park", 1]);
  assert.equal(g.littles[0].glove, "mittens");
  assert.deepEqual(g.littles[0].upg, { fastFeet: 1 });
  assert.equal(slotName(4), "p5");
});

test("the same lobby and seed play the same game", () => {
  const run = () => { const g = makeGame(lobby([human(0), human(1)]), { seed: 9 }); for (let i = 0; i < 300; i++) stepGame(g); return JSON.stringify(snapshotOf(g, 300, [])); };
  assert.equal(run(), run());
});

test("input: applyControls puts a step's controls into the slot; 💋 and 🩹 stay set until a step consumes them; a bot's slot takes nothing", () => {
  const g = makeGame(lobby([human(0)]), { seed: 4 });
  Object.assign(g.big, { x: 900, y: 600, state: "look", timer: 9999, lookSign: 0, noPush: 999 });
  const c = (mx, my, kiss = false, kit = false, tiptoe = false) => ({ mx, my, kiss, kit, tiptoe });
  assert.equal(applyControls(g, 1, c(1, 0)), false, "slot 2 is a bot");
  assert.equal(applyControls(g, 0, c(0.6, 0.8, true, false, true)), true);
  assert.deepEqual(g.inputs.p1, { mx: 0.6, my: 0.8, kiss: true, kit: false, act: false, tiptoe: true });
  applyControls(g, 0, c(0, 0));
  assert.equal(g.inputs.p1.kiss, true, "a later step without the press does not erase it");
  Object.assign(g.littles[0], { x: 300, y: 300, dir: 0 });   // out of the house (no kisses from home)
  const x0 = g.littles[0].x;
  applyControls(g, 0, c(1, 0));
  stepGame(g);
  assert.equal(g.inputs.p1.kiss, false, "the step consumed the press");
  assert.equal(g.kisses.length, 1, "and the kiss flew");
  assert.ok(g.littles[0].x !== x0);
});

test("InputQueue: a message covers the steps up to its seq; one step each in order; stale ones dropped; a long queue sheds its oldest; a quiet kid stops", () => {
  const m = (seq, mx = 1, kiss = false) => ({ seq, mx, my: 0, kiss, kit: false, tiptoe: false });
  const q = new InputQueue();
  assert.equal(q.push(m(2, 1, true)), true, "two steps (1..2)");
  assert.equal(q.push(m(2)), false, "stale");
  assert.equal(q.push(m(1)), false, "older");
  assert.equal(q.push(m(3, -1)), true, "one step");
  const got = [q.next(), q.next(), q.next()];
  assert.deepEqual(got.map(x => [x.mx, x.kiss]), [[1, true], [1, false], [-1, false]], "the press is on the first step of its entry only");
  assert.equal(q.consumed, 3, "consumed = the ackSeq");
  for (let i = 0; i < 6; i++) assert.deepEqual(q.next(), { mx: 0, my: 0, tiptoe: false, kiss: false, kit: false }, "an empty queue: the kid stands (a stick held past the client's steps is movement it cannot replay)");
  assert.equal(q.consumed, 3, "the steps with nothing to play are not acknowledged");
  // a burst of up to half a second is kept whole (a slow client sends its steps together); beyond INPUT_MAX_QUEUE the oldest are dropped and count as consumed
  const kept = new InputQueue();
  for (let s = 1; s <= 24; s++) kept.push(m(s));
  assert.equal(kept.consumed, 0, "24 steps waiting: nothing is shed");
  const b = new InputQueue();
  for (let s = 1; s <= 60; s++) b.push(m(s));
  assert.ok(b.consumed >= 30, "the oldest were shed: " + b.consumed);
  const first = b.next();
  assert.equal(first.mx, 1);
  assert.equal(b.consumed + b.q.reduce((x, e) => x + e.n, 0) + b.rem, 60, "consumed + still waiting = all 60 steps");
  // a long silence: only INPUT_MAX_STEPS are played, the rest counts as passed
  const s = new InputQueue();
  s.push(m(100));
  assert.equal(s.consumed, 92);
  assert.equal(s.last, 100);
});

test("a kid dropping or joining mid-level switches his slot between player and bot", () => {
  const g = makeGame(lobby([human(0), human(1)]), { seed: 5 });
  assert.equal(humanGone(g, 1), true);
  assert.deepEqual([g.littles[1].kind, Object.keys(g.inputs)], ["bot", ["p1"]]);
  assert.equal(humanJoined(g, 3, human(3)), true);
  assert.deepEqual([g.littles[3].kind, g.littles[3].name, g.littles[3].upg], ["player", "3.12", { fastFeet: 1 }]);
  assert.deepEqual(Object.keys(g.inputs).sort(), ["p1", "p4"]);
  humanJoined(g, 3, human(3, { look: { hair: 7, hat: 0, jacket: 0, pants: 0 } }));
  assert.equal(g.littles[3].look.hair, 7, "a new look reaches the game");
  for (let i = 0; i < 120; i++) stepGame(g);
});

test("a whole level with five kids: snapshots stay compact, events are keys, the level ends with a result per kid", () => {
  const g = makeGame(lobby([0, 1, 2, 3, 4].map(i => human(i))), { seed: 7, auto: true });
  let max = 0, maxEv = 0, n = 0, steps = 0;
  const kinds = new Set();
  for (; !isOver(g) && steps < 60 * 300; steps++) {
    stepGame(g);
    if (steps % 3 === 0) {
      const d = drainEvents(g), snap = snapshotOf(g, steps, d.events, d.lost);
      const text = JSON.stringify(snap);
      max = Math.max(max, text.length); maxEv = Math.max(maxEv, d.events.length); n++;
      for (const e of d.events) kinds.add(e.type);
      assert.deepEqual(Object.keys(snap).slice(0, 2), ["type", "tick"]);
    }
  }
  assert.ok(isOver(g), "the autopilot wins Park 1");
  assert.ok(max < 2048, `the biggest snapshot is ${max} bytes`);
  assert.ok(maxEv <= 24 + 8, "cosmetic capped at 24, a few economy events on top");
  assert.ok(n > 50);
  for (const k of kinds) assert.ok(["sfx", "pop", "burst", "wave", "shake", "mood", "hint", "game"].includes(k), k);
  const snap = snapshotOf(g, 1, []);
  assert.deepEqual(Object.keys(snap).sort(), ["big", "events", "hud", "items", "kisses", "littles", "shots", "stars", "tick", "trick", "type"]);
  assert.equal(snap.trick.n, "puddles", "the Park's trick state travels");
  assert.equal(snap.littles.length, 5);
  assert.equal(snap.hud.ph, "won");
  const r = resultOf(g, 2);
  assert.deepEqual([r.type, r.slot, r.win, r.world, r.n], ["result", 2, true, "park", 1]);
  assert.ok(r.time > 0 && r.mine && "hugs" in r.mine && !("perSlot" in r));
});

test("events: the effect queue becomes pop keys and sounds, capped per snapshot; the log's own events do not travel", () => {
  const g = makeGame(lobby([human(0)]), { seed: 6 });
  g.fx.length = 0;
  for (let i = 0; i < 30; i++) g.fx.push({ type: "sfx", name: "pickup", slot: "p1" });
  g.fx.push({ type: "pop", key: "whee", args: [], x: 10.123, y: 20.987, color: "#fff" });
  g.fx.push({ type: "game", e: { t: 3, type: "spent", slot: "p1", kind: "kiss" } });
  g.fx.push({ type: "game", e: { t: 3, type: "result", win: true } });
  g.fx.push({ type: "weird" });
  const d = drainEvents(g);
  assert.equal(d.events.filter(e => e.type !== "game").length, 24);
  assert.equal(d.events.filter(e => e.type === "game").length, 1, "the economy event is never capped");
  assert.equal(d.lost, 7, "31 cosmetic events, 24 sent, the rest is counted");
  assert.deepEqual(g.fx, [], "the queue is drained");
  g.fx.push({ type: "pop", key: "whee", args: [], x: 10.123, y: 20.987, color: "#fff" }, { type: "game", e: { t: 3, type: "spent", slot: "p1", kind: "kiss" } }, { type: "game", e: { t: 3, type: "result" } });
  assert.deepEqual(drainEvents(g).events, [{ type: "pop", key: "whee", args: [], x: 10.1, y: 21, color: "#fff" }, { type: "game", e: { type: "spent", slot: "p1", kind: "kiss" } }]);
  assert.equal(CFG.ONLINE.SLOW_STEP_MS, 8);
});

test("rewards per slot (AC 12): the owner gets the level's coins, his hugs and the world change; the others only their own hugs and star coins — no stars, no unlocks", () => {
  const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });
  const lob = { ...lobby([human(0), human(1), human(2)]), n: 3, owner: 0, map: { park: world(3, 0b11, "31") } };
  lob.play = pinPlay(lob);   // pinned at Start
  const g = makeGame(lob, { seed: 11 });
  forceWin(g, { hugs: [2, 3, 0], stars: [1, 2, 0] });
  const [o, a, b, bot] = [0, 1, 2, 3].map(i => resultOf(g, i, lob));
  assert.deepEqual([o.owner, a.owner, b.owner], [true, false, false]);
  assert.equal(o.mine.hugs, 2);
  assert.equal(a.mine.hugs, 3);
  // the owner: computeReward on his own map — level 3 of the Park is new (levels 1 and 2 are won), so the first-win line counts, his 2 hugs pay 2, the star coins are his own pickups
  const r = o.reward;
  assert.equal(r.win, true);
  assert.equal(r.first, true);
  assert.deepEqual(o.gain, { name: "park", n: 3, stars: o.gain.stars, unlocked: 4 }, "level 3 of the Park: its stars, and the next level opens");
  assert.ok(o.lines.some(l => l.reason === "hugs" && l.amount === 2), "his own hugs");
  assert.equal(o.lines.some(l => l.reason === "star"), false, "star coins were paid when picked up");
  assert.equal(r.starCoins, CFG.STAR_COINS, "the star coins he picked up");
  // the friends: coins for their own hugs, the star coins they picked up, nothing else
  assert.equal(a.gain, null);
  assert.deepEqual(a.lines, [{ reason: "hugs", amount: 3 }]);
  assert.equal(a.reward.coins, 3 + 2 * CFG.STAR_COINS);
  assert.equal(a.reward.starCoins, 2 * CFG.STAR_COINS);
  assert.deepEqual([a.reward.newStars, a.reward.newBest, a.reward.worldOpened, a.reward.bonusUnlocked, a.reward.first], [0, false, null, false, false]);
  assert.deepEqual(b.lines, [], "no hugs, no coins");
  assert.equal(b.reward.coins, 0);
  assert.equal(b.gain, null);
  assert.equal(bot.mine.hugs, 0);
  // the team's stars show on everybody's screen (they are only saved for the owner)
  assert.equal(a.reward.stars, o.reward.stars);
  // a free host: the purchase lock decides what the win opens (the next level of a locked world is not "opened")
  const lost = resultOf(makeGame(lob, { seed: 12 }), 0, lob);
  assert.equal(lost.reward, undefined, "a level not won pays nothing through this path");
});

test("every world's trick fits the snapshot budget with five kids over a whole level", () => {
  for (const [world, n] of [["park", 1], ["field", 1], ["city", 1], ["school", 1], ["beach", 1], ["winter", 1], ["winter", 8], ["city", 8]]) {
    const g = makeGame({ ...lobby([0, 1, 2, 3, 4].map(i => human(i))), world, n }, { seed: 21, auto: true });
    let max = 0, name = null, steps = 0;
    for (; !isOver(g) && steps < 60 * 80; steps++) {
      stepGame(g);
      if (steps % 3 === 0) { const d = drainEvents(g), snap = snapshotOf(g, steps, d.events, d.lost); max = Math.max(max, JSON.stringify(snap).length); name = snap.trick?.n ?? name; }
    }
    assert.ok(max < CFG.ONLINE.MAX_MSG, `${world} ${n} (${name}): the biggest snapshot is ${max} bytes`);
    assert.ok(name, `${world} has a trick`);
  }
});

test("the test hook _calm: no items, the other kids at rest, Dad stunned for good — nothing but the kid's own input moves him over 20 s", () => {
  const g = makeGame(lobby([human(0)]), { seed: 5 });
  calmWorld(g, 0);
  const start = [g.littles[0].x, g.littles[0].y];
  for (let i = 0; i < 20 * 60; i++) { stepGame(g); if (g.items.length) assert.fail("an item appeared"); }
  assert.deepEqual([g.littles[0].x, g.littles[0].y], start, "nobody moved him, and with no input he stands");
  assert.ok(g.littles.slice(1).every(l => l.state === "rest" && !l.moving), "the others rest");
  assert.ok(g.big.stun > 1e5 && !g.big.moving, "Dad is stunned");
});

test("review fix M4: a flood of cosmetic events never drops an economy event (coins, spent) — those are a kid's save", () => {
  const g = makeGame(lobby([human(0)]), { seed: 8 });
  g.fx.length = 0;
  for (let i = 0; i < 60; i++) g.fx.push({ type: "sfx", name: "pickup", slot: "p1" });
  for (let i = 0; i < 30; i++) g.fx.push({ type: "game", e: { t: 1, type: i % 2 ? "coins" : "spent", slot: "p1", reason: "star", amount: 1, kind: "kiss" } });
  const d = drainEvents(g);
  assert.equal(d.events.filter(e => e.type === "game").length, 30, "all 30 economy events travel");
  assert.equal(d.events.filter(e => e.type === "sfx").length, 24);
  assert.equal(d.lost, 36);
});
