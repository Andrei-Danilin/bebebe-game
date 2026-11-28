// SPEC-013 AC 14 (no browser): the prediction of your own hero against the real server game, on a virtual clock with a network delay. The client's view game and the Room's
// game are the same level; the client walks its hero with the core's movement code at once and sends its steps in messages of CFG.ONLINE.INPUT_STEPS steps; the Room plays them
// back one per game step (InputQueue); every third step a snapshot goes back with ackSeq = the steps consumed; the client replays what is not acknowledged.
// "With 150 ms lag the own hero moves without jumps": the error after each reconciliation stays under 8 logic px over 10 s.
import test from "node:test";
import assert from "node:assert/strict";
import { CELL, CFG, createGame } from "../../src/core/index.js";
import { InputQueue, applyControls, drainEvents, makeGame, snapshotOf, stepGame } from "../../online/src/sim.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "../../src/client/online/predict.js";
import { interp, lerpAngle, lerpList, pushSnapshot, resetInterp, sample } from "../../src/client/online/interp.js";

const DT = CFG.STEP;
const human = i => ({ name: null, look: null, gear: null, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null });
const calm = g => Object.assign(g.big, { x: 900, y: 600, state: "look", timer: 99999, dir: Math.PI / 2, lookSign: 0, noPush: 99999 });

// the client's own walking: a direction that changes every second (the stick is a unit vector or short)
const walk = k => { const a = Math.floor(k / 60) * 1.3, m = k % 180 < 150 ? 1 : 0.4; return { mx: Math.cos(a) * m, my: Math.sin(a) * m, tiptoe: false }; };

function run({ lagMs, jitterMs = 0, seconds = 10, warm = 1 }) {
  const lobby = { world: "park", n: 1, slots: [human(0), null, null, null, null] };
  const server = makeGame(lobby, { seed: 5 });
  calm(server);
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  calm(view);
  const hero = view.littles[0], sp = server.littles[0];
  assert.deepEqual([hero.x, hero.y], [sp.x, sp.y], "the same level: the same spawn");
  resetPredict(hero.x, hero.y);
  const q = new InputQueue(), toServer = [], toClient = [];
  let seed = 7;
  const jit = () => (jitterMs ? ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * jitterMs : 0);
  const errors = [];
  let cur = walk(0);
  for (let step = 1; step <= seconds * 60; step++) {
    const t = step * DT * 1000;
    // the client: one step, a message every INPUT_STEPS steps
    const k = predictor.n + 1;
    if ((k - 1) % CFG.ONLINE.INPUT_STEPS === 0) cur = walk(k);
    predictStep(view, hero, cur);
    if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) toServer.push({ at: t + lagMs + jit(), m: { seq: predictor.n, ...cur, kiss: false, kit: false } });
    // the Room: what arrived, one input into the game step, the step, a snapshot every third step
    for (let i = toServer.length - 1; i >= 0; i--) if (toServer[i].at <= t) { q.push(toServer[i].m); toServer.splice(i, 1); }
    toServer.sort((a, b) => a.at - b.at);
    applyControls(server, 0, q.next());
    stepGame(server);
    if (step % 3 === 0) { const d = drainEvents(server), s = snapshotOf(server, step, d.events); toClient.push({ at: t + lagMs + jit(), s: { ...s, ackSeq: q.consumed } }); }
    // the client: the snapshots that arrived
    toClient.sort((a, b) => a.at - b.at);
    while (toClient.length && toClient[0].at <= t) {
      const { s } = toClient.shift(), me = s.littles[0];
      hero.state = me.st;
      const e = reconcile(view, hero, { x: me.x, y: me.y }, s.ackSeq);
      if (t / 1000 > warm) errors.push(e);
      shownPosition(DT);
    }
  }
  return { errors, hero, server: sp, predictor };
}

test("with 150 ms lag the own hero moves without jumps: the error after each reconciliation stays under 8 logic px over 10 s", tc => {
  const r = run({ lagMs: 150 });
  assert.ok(r.errors.length > 100, `${r.errors.length} snapshots reconciled`);
  const max = Math.max(...r.errors);
  assert.ok(max < 8, `the largest error after reconciling is ${max.toFixed(2)} px`);
  assert.equal(r.predictor.jumps, 0, "no jump: nothing was bigger than a correction");
  tc.diagnostic(`largest error ${max.toFixed(3)} px, mean ${(r.errors.reduce((a, b) => a + b, 0) / r.errors.length).toFixed(3)} px, hero at ${r.hero.x.toFixed(0)},${r.hero.y.toFixed(0)}, server ${r.server.x.toFixed(0)},${r.server.y.toFixed(0)}`);
  assert.ok(Math.abs(r.hero.x - r.server.x) + Math.abs(r.hero.y - r.server.y) > 1, "the client is ahead of the server by the lag (it walked)");
});

test("with 300 ms lag and some jitter the hero is still within a cell of where the Room has him and never jumps", tc => {
  const r = run({ lagMs: 300, jitterMs: 30 });
  const max = Math.max(...r.errors);
  tc.diagnostic(`largest error ${max.toFixed(2)} px`);
  assert.ok(max < CELL, `the error after reconciling is ${max.toFixed(1)} px (one cell is ${CELL})`);
  assert.equal(r.predictor.jumps, 0);
});

test("a correction fades: the screen position moves toward the replay's, never jumps unless the server moved him far (TELEPORT_PX)", () => {
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }] });
  const hero = view.littles[0];
  resetPredict(hero.x, hero.y);
  const x0 = hero.x, y0 = hero.y;
  hero.state = "ok";
  const e = reconcile(view, hero, { x: x0 + 20, y: y0 }, 0);              // the Room has him 20 px away: a correction
  assert.ok(Math.abs(e - 20) < 1e-9);
  assert.equal(predictor.jumps, 0);
  const first = shownPosition(0);
  assert.ok(Math.abs(first.x - x0) < 1e-6, "right after: still drawn where he was");
  let prev = first.x;
  for (let i = 0; i < 30; i++) { const p = shownPosition(DT); assert.ok(p.x >= prev - 1e-9, "moving toward the new place"); prev = p.x; }
  assert.ok(prev > x0 + 10, "most of the way there after half a second");
  assert.ok(shownPosition(2).x - (x0 + 20) < 0.5, "and there");
  const far = reconcile(view, hero, { x: x0 + 20 + CFG.ONLINE.TELEPORT_PX * 2, y: y0 }, 0);   // sent home by the Room: a jump
  assert.ok(far > CFG.ONLINE.TELEPORT_PX);
  assert.equal(predictor.jumps, 1);
  assert.ok(Math.abs(shownPosition(0).x - predictor.logic.x) < 1e-9, "no offset left after a jump");
});

test("interpolation: the others are drawn INTERP_MS behind, between the two snapshots around that moment; the clock follows the fastest arrivals", () => {
  resetInterp();
  const snap = (tick, x) => ({ tick, littles: [{ x }], big: { x: 0 } });
  // snapshots every 3 ticks (50 ms) arriving 40 ms after they were made, one of them 80 ms late
  const t0 = 1000;
  for (let i = 0; i < 20; i++) pushSnapshot(snap(i * 3, i * 10), t0 + i * 50 + 40 + (i === 7 ? 80 : 0));
  assert.ok(Math.abs(interp.offset - (t0 / 1000 + 0.04)) < 1e-9, "the offset is the smallest delay: a late snapshot does not move it");
  const now = t0 + 600 + 40;                                         // the snapshot of tick 36 (i = 12) just arrived
  const s = sample(now);
  // rt = now − offset − 100 ms = tick 36's time − 100 ms = 500 ms of game time: between tick 27 (450 ms) and tick 30 (500 ms) → exactly at tick 30
  assert.ok(s.rt > 0.49 && s.rt < 0.51);
  const x = s.a.littles[0].x + (s.b.littles[0].x - s.a.littles[0].x) * s.k;
  assert.ok(Math.abs(x - 100) < 1e-6, `the x at that moment is ${x} (tick 30 = snapshot 10 = x 100)`);
  // before the first and after the last: the nearest snapshot, no extrapolation
  assert.equal(sample(0).k, 0);
  const late = sample(t0 + 5000);
  assert.deepEqual([late.a.tick, late.b.tick], [57, 57]);
  // the same snapshot twice or an older one is ignored
  const n = interp.snaps.length;
  pushSnapshot(snap(57, 0), t0 + 9999); pushSnapshot(snap(3, 0), t0 + 9999);
  assert.equal(interp.snaps.length, n);
  // angles go the short way round; lists with ids move what is in both
  const mid = lerpAngle(3.0, -3.0, 0.5);
  assert.ok(Math.abs(Math.abs(mid) - Math.PI) < 0.2, `3 and -3 rad meet at ±π, not at 0: ${mid}`);
  const moved = lerpList([{ id: 1, x: 0, y: 0 }, { id: 2, x: 5, y: 5 }], [{ id: 1, x: 10, y: 20 }, { id: 3, x: 1, y: 1 }], 0.25);
  assert.deepEqual(moved.map(o => [o.id, o.x, o.y]), [[1, 2.5, 5], [2, 5, 5]], "a thing in both moves; one only in the older stays while k < 0.5; a new one waits");
  const later = lerpList([{ id: 2, x: 5, y: 5 }], [{ id: 3, x: 1, y: 1 }], 0.75);
  assert.deepEqual(later.map(o => o.id), [3]);
});
