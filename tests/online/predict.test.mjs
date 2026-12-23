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

// frameEvery: the client draws a frame every that many game steps (1 = 60 fps; 6 = a frame every 100 ms; 15 = every 250 ms, as a slow phone or a software renderer): its steps come in bursts
function run({ lagMs, jitterMs = 0, seconds = 10, warm = 1, events = {}, frameEvery = 1 }) {
  const lobby = { world: "park", n: 1, slots: [human(0), null, null, null, null] };
  const server = makeGame(lobby, { seed: 5 });
  calm(server);
  server.rewind = () => null;   // as in the Room (SPEC-098 AC 3): a bot gives way to the kid, never the kid to a bot (the client's picture has the bots where the snapshot says; SPEC-100 moves the waiting bots about)
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  calm(view);
  const hero = view.littles[0], sp = server.littles[0];
  assert.deepEqual([hero.x, hero.y], [sp.x, sp.y], "the same level: the same spawn");
  resetPredict(hero.x, hero.y);
  const q = new InputQueue(), toServer = [], toClient = [];
  let seed = 7;
  const jit = () => (jitterMs ? ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * jitterMs : 0);
  const errors = [], log = [];
  let cur = walk(0), pending = null;
  for (let step = 1; step <= seconds * 60; step++) {
    const t = step * DT * 1000;
    if (events[step]) events[step](server);   // the Room moves the kid on its own (a push, a rescue to the house)
    // the client: on a frame, the steps that came due (a burst when frames are slow); a message every INPUT_STEPS steps
    const frame = step % frameEvery === 0;
    for (let s = 0; frame && s < frameEvery; s++) {
      const k = predictor.n + 1;
      if ((k - 1) % CFG.ONLINE.INPUT_STEPS === 0) cur = walk(k);
      predictStep(view, hero, cur);
      if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) toServer.push({ at: t + lagMs + jit(), m: { seq: predictor.n, ...cur, kiss: false, kit: false } });
    }
    // the Room: what arrived, one input into the game step, the step, a snapshot every third step
    toServer.sort((a, b) => a.at - b.at || a.m.seq - b.m.seq);   // in order, as a socket delivers them
    while (toServer.length && toServer[0].at <= t) q.push(toServer.shift().m);
    applyControls(server, 0, q.next());
    stepGame(server);
    if (step % 3 === 0) { const d = drainEvents(server), s = snapshotOf(server, step, d.events); toClient.push({ at: t + lagMs + jit(), s: { ...s, ackSeq: q.consumed } }); }
    // the client: a frame takes the newest snapshot that arrived (the ones before it are dropped, as play.js does)
    toClient.sort((a, b) => a.at - b.at);
    let newest = null;
    while (toClient.length && toClient[0].at <= t) newest = toClient.shift().s;
    if (newest) pending = newest;
    if (frame && pending) {
      const me = pending.littles[0];
      hero.state = me.st;
      const e = reconcile(view, hero, { x: me.x, y: me.y }, pending.ackSeq);
      pending = null;
      if (t / 1000 > warm) errors.push(e);
      log.push({ step, err: e, jumps: predictor.jumps, off: Math.hypot(predictor.off.x, predictor.off.y) });
    }
    if (frame) shownPosition(DT * frameEvery);
  }
  return { errors, hero, server: sp, predictor, log };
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
  // rt = now − offset − the delay (SPEC-096: INTERP_MS, or what the late snapshot's stall asks for) = tick 36's time − the delay
  assert.ok(interp.delay >= CFG.ONLINE.INTERP_MS && interp.delay <= CFG.ONLINE.INTERP_MAX_MS, `the delay is ${interp.delay} ms`);
  assert.ok(Math.abs(s.rt - (0.6 - interp.delay / 1000)) < 1e-9);
  const x = s.a.littles[0].x + (s.b.littles[0].x - s.a.littles[0].x) * s.k;
  assert.ok(Math.abs(x - s.rt * 200) < 1e-6, `the x at that moment is ${x} (snapshots 50 ms apart, x = 10 per snapshot: ${s.rt * 200})`);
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

test("a rescue or a Dad push that moves the kid on the Room: a far move (sent home) is a jump — the screen snaps, nothing is eased across the map; a small one is eased and never a jump", () => {
  // the Room carries him 300 px away at 5 s (a rescue to the house, the level's start): one jump, and right after it nothing is left to ease
  const far = run({ lagMs: 150, events: { 300: s => { s.littles[0].x = Math.min(900, s.littles[0].x + 300); s.littles[0].y = 40; } } });
  const jumped = far.log.filter((e, i) => e.jumps > (far.log[i - 1]?.jumps ?? 0));
  assert.equal(far.predictor.jumps, 1, "exactly one jump");
  assert.equal(jumped.length, 1);
  assert.ok(jumped[0].err > CFG.ONLINE.TELEPORT_PX, "the error at the jump was " + jumped[0].err.toFixed(0) + " px");
  assert.equal(jumped[0].off, 0, "a jump leaves no offset: the hero is drawn where the Room has him at once");
  // a push: Dad's knock-back moves him about 50 px (under TELEPORT_PX): eased, the offset shrinks over the next snapshots, no jump
  const push = run({ lagMs: 150, events: { 300: s => { s.littles[0].x += 40; s.littles[0].y += 30; } } });
  assert.equal(push.predictor.jumps, 0);
  const at = push.log.findIndex(e => e.err > 20);
  assert.ok(at >= 0, "the correction was seen");
  assert.ok(push.log[at].off > 20, "first kept as an offset");
  assert.ok(push.log[at + 12].off < push.log[at].off * 0.2, "and gone a quarter of a second later");
});

test("slow frames do not make the prediction wrong: a frame every 100 ms and every 250 ms (bursts of steps, one snapshot taken per frame) keep the error under 8 px", () => {
  for (const frameEvery of [6, 15]) {
    for (const lagMs of [0, 150]) {
      const r = run({ lagMs, frameEvery, seconds: 12 });
      const max = Math.max(...r.errors);
      assert.ok(r.errors.length > 10, `${r.errors.length} reconciles`);
      assert.ok(max < 8, `frames every ${frameEvery * 16.7} ms, lag ${lagMs}: the largest error is ${max.toFixed(2)} px`);
      assert.equal(r.predictor.jumps, 0);
    }
  }
});

// SPEC-062 AC 4: the replay moves the position only. The walk phase (l.walk, the legs) advances once per real step, as in a single game: with lag the same running makes the same
// legs. Before the fix every snapshot replayed the steps of the lag on top of the real ones and the legs ran 3–4 times too fast.
test("SPEC-062 AC 4: with 150 ms lag the hero's walk phase in 3 s of running grows as offline (±10 %); the replay keeps dir, moving and speedFrac", () => {
  const grow = lagMs => {   // lagMs < 0: no network at all (a single game: predictStep only)
    const lobby = { world: "park", n: 1, slots: [human(0), null, null, null, null] };
    const server = makeGame(lobby, { seed: 5 });
    calm(server);
    const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
    calm(view);
    const hero = view.littles[0];
    resetPredict(hero.x, hero.y);
    const q = new InputQueue(), toServer = [], toClient = [];
    const stick = { mx: 1, my: 0, tiptoe: false };
    const w0 = hero.walk;
    for (let step = 1; step <= 180; step++) {
      const t = step * DT * 1000;
      predictStep(view, hero, stick);
      if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) toServer.push({ at: t + lagMs, m: { seq: predictor.n, ...stick, kiss: false, kit: false } });
      while (toServer.length && toServer[0].at <= t) q.push(toServer.shift().m);
      applyControls(server, 0, q.next());
      stepGame(server);
      if (step % 3 === 0) toClient.push({ at: t + lagMs, s: { ...snapshotOf(server, step, []), ackSeq: q.consumed } });
      let newest = null;
      while (toClient.length && toClient[0].at <= t) newest = toClient.shift().s;
      if (newest && lagMs >= 0) { hero.state = newest.littles[0].st; reconcile(view, hero, { x: newest.littles[0].x, y: newest.littles[0].y }, newest.ackSeq); }
    }
    return { walk: hero.walk - w0, hero };
  };
  const offline = grow(-1), lagged = grow(150);
  assert.ok(offline.walk > 30, `3 s of running at full stick: ${offline.walk.toFixed(1)} (12 a second at full stick)`);
  assert.ok(Math.abs(lagged.walk / offline.walk - 1) < 0.1, `with lag the walk phase grew ${lagged.walk.toFixed(1)} against ${offline.walk.toFixed(1)} offline`);
  assert.ok(lagged.hero.moving && Math.abs(lagged.hero.speedFrac - 1) < 1e-9, "he is still running after the replay");
});

// SPEC-098 AC 2: the hero is kept out of the Dad the client draws (the Room keeps him out of the Dad he sees), so walking into him is no correction; a hugging kid is left where he is
test("SPEC-098 AC 2: predictStep stops the hero at r + R from the drawn Dad; a kid on Dad's back is not pushed out", () => {
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  const hero = view.littles[0], min = hero.r + view.big.r;
  const setup = state => { Object.assign(view.big, { x: 900, y: 600 }); Object.assign(hero, { x: 900 - min - 6, y: 600, state, hugAnim: 0 }); resetPredict(hero.x, hero.y); };
  setup("ok");
  for (let i = 0; i < 30; i++) predictStep(view, hero, { mx: 1, my: 0, tiptoe: false });   // walks into Dad
  assert.ok(Math.abs(Math.hypot(hero.x - 900, hero.y - 600) - min) < 1e-6, `${Math.hypot(hero.x - 900, hero.y - 600)} px from Dad`);
  setup("ok");
  hero.hugAnim = 1;
  const x0 = hero.x;
  predictStep(view, hero, { mx: 0, my: 0, tiptoe: false });
  assert.equal(hero.x, x0, "a hugging kid is not moved");
});

// SPEC-098 review: the replay of the unacknowledged steps keeps the hero out of Dad as predictStep does, so a kid who holds the stick into a standing Dad sees no correction
test("SPEC-098 AC 2: reconcile replays the steps with the same keep-out as predictStep (no correction when walking into a standing Dad)", () => {
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  const hero = view.littles[0], min = hero.r + view.big.r;
  Object.assign(view.big, { x: 900, y: 600, state: "look", timer: 99999, noPush: 99999, pushCd: 0 });
  Object.assign(hero, { x: 900 + min, y: 600, state: "ok", hugAnim: 0 });
  resetPredict(hero.x, hero.y);
  for (let i = 0; i < 10; i++) predictStep(view, hero, { mx: -1, my: 0, tiptoe: false });   // holds the stick into Dad
  const e = reconcile(view, hero, { x: 900 + min, y: 600 }, 0);   // the Room has him at r + R; ten steps are not acknowledged yet
  assert.ok(e < CFG.ONLINE.DEAD_ZONE, `a correction of ${e} px for a contact`);
});

test("SPEC-113 AC 10: a snapshot that agrees with where the client had the hero skips the replay; one that does not (Dad's push, a rescue home) still replays and corrects", () => {
  const calmRun = run({ lagMs: 150 });
  const p = calmRun.predictor;
  assert.equal(p.skipped + p.replays, p.snaps, "every snapshot is either skipped or replayed");
  assert.ok(p.skipped > p.snaps * 0.8, `${p.skipped} of ${p.snaps} snapshots skipped the replay`);
  assert.ok(Math.max(...calmRun.errors) < 8, "and the error is as before");
  // a push at 5 s: the Room moves him 50 px; the client had him elsewhere: the replay runs, the offset takes the difference, the hero ends where the Room has him
  const push = run({ lagMs: 150, events: { 300: s => { s.littles[0].x += 40; s.littles[0].y += 30; } } });
  const at = push.log.findIndex(e => e.err > 20);
  assert.ok(at >= 0 && push.log[at].err > 40, "the far-off prediction was measured");
  assert.ok(push.predictor.replays >= 1, "and replayed");
  assert.ok(Math.max(...push.errors.slice(at + 30)) < 8, "after the correction the error is small again: the trail kept for the next skips was rewritten");
  // far from the trail (a hero put somewhere else): reconcile replays and moves the logic position to the Room's
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }] });
  const hero = view.littles[0];
  resetPredict(hero.x, hero.y);
  hero.state = "ok";
  predictStep(view, hero, { mx: 1, my: 0, tiptoe: false });
  const e = reconcile(view, hero, { x: hero.x + 20, y: hero.y }, 1);
  assert.ok(e > 15 && predictor.replays === 1 && predictor.skipped === 0);
  const e2 = reconcile(view, hero, { x: hero.x, y: hero.y }, 1);
  assert.ok(e2 < CFG.ONLINE.DEAD_ZONE && predictor.skipped === 1, "the corrected place is the new trail: an agreeing snapshot skips");
});

// SPEC-122 AC 6: a kid who is back in his seat meets a new input queue on the Room, whose snapshots acknowledge nothing (ackSeq 0) until his next message: the steps the old queue had played are not replayed
test("after a new queue on the Room (ackSeq back to 0) the steps already played are not replayed: the hero stays where the Room has him", () => {
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  calm(view);
  const hero = view.littles[0];
  resetPredict(hero.x, hero.y);
  for (let k = 0; k < 90; k++) predictStep(view, hero, { mx: 1, my: 0, tiptoe: false });
  for (let k = 0; k < 30; k++) predictStep(view, hero, { mx: 0, my: 0, tiptoe: false });   // he stands
  const stood = { ...predictor.logic };
  reconcile(view, hero, stood, predictor.n);                                              // the Room has played them all
  for (let k = 0; k < 3; k++) predictStep(view, hero, { mx: 0, my: 0, tiptoe: false });
  reconcile(view, hero, stood, 0);                                                        // back: the new queue has played nothing
  assert.ok(Math.hypot(predictor.logic.x - stood.x, predictor.logic.y - stood.y) < 1, `the hero moved ${(predictor.logic.x - stood.x).toFixed(1)} px`);
});
