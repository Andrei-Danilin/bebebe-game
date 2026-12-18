// SPEC-098 AC 6: Dad's own AI chases a kid in the Room and the kid's client predicts and draws, through a link (the lag lab's one-way links, lab.mjs): a kid who stands in front of Dad, or runs at him,
// is pushed (falls) within a second of Dad's first reach on the kid's screen, is carried only a few px by Dad before it, and the drawn Dad overlaps the drawn kid for a few frames at most.
// Calm = 150 ms ping; s20 = 230 ms ± 40 ms with stalls of 140 ms; bad = 340 ms ± 60 ms with stalls of 220 ms (the scenarios of measure-net.mjs).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, withGame } from "../../src/core/index.js";
import { DadTrail, InputQueue, drainEvents, feedInput, lagCompensate, makeGame, snapshotOf, stepGame } from "../../online/src/sim.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "../../src/client/online/predict.js";
import { easePos, interp, pushSnapshot, resetInterp, sample, samplePos } from "../../src/client/online/interp.js";
import { flat, makeLink } from "./lab.mjs";

const MS = CFG.STEP * 1000, SNAP_EVERY = Math.round(1 / CFG.STEP / CFG.ONLINE.SNAP_HZ);
const human = () => ({ name: null, look: null, gear: null, entitlement: "full", joined: 1, tokenHash: "h0", awayUntil: null });
const SCENARIOS = {
  calm: { lagMs: 75, jitterMs: 0 },
  s20: { lagMs: 115, jitterMs: 40, net: { burstEvery: 1.5, burstMs: 140 } },
  bad: { lagMs: 170, jitterMs: 60, net: { burstEvery: 1, burstMs: 220 } }
};
// the Room (Dad's AI) + the kid's client + a link each way; the kid holds a fixed stick (mx; +x is away from Dad)
const KID = [420, 320];
function makeLab({ lagMs, jitterMs, net }, mx, seed, noPush) {
  const S = makeGame({ world: "park", n: 1, slots: [human(), null, null, null, null] }, { seed: 5 });
  const V = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
  flat(S); flat(V);
  withGame(S, () => { Object.assign(S.big, { x: 200, y: 320, dir: 0, state: "look", timer: 0.3 }); if (noPush) S.big.noPush = 1e9; Object.assign(S.littles[0], { x: KID[0], y: KID[1] }); });
  const hero = V.littles[0];
  withGame(V, () => Object.assign(hero, { x: KID[0], y: KID[1] }));
  resetPredict(...KID); resetInterp();
  const q = new InputQueue(), trail = new DadTrail(), wire = { upMs: 0, downMs: 0, nUp: 0, nDown: 0 };
  const link = k => makeLink(lagMs, jitterMs, { ...net, seed: seed * 2 + k }), up = link(1), down = link(2);
  const rtt = () => (wire.nUp && wire.nDown ? wire.upMs / wire.nUp + wire.downMs / wire.nDown : 2 * lagMs);
  lagCompensate(S, trail, rtt, () => q.depth(), () => interp.view);
  return { S, V, hero, q, trail, wire, up, down, mx, toS: [], toC: [], pending: null, push: null, reach: null, overlap: 0, slide: 0 };
}
// the kid's client for one game step: the drawn Dad, the predicted step, the message to the Room
function clientStep(L, t) {
  const s = sample(t), drawn = s ? easePos("big", samplePos(s, sn => sn.big), s.ex > 0, CFG.STEP) : null;
  if (drawn) Object.assign(L.V.big, drawn);   // (the view game's Dad is the drawn one, as play.js sets it)
  const stick = { mx: L.mx, my: 0, tiptoe: false };
  predictStep(L.V, L.hero, stick);
  if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) { const at = L.up(t); L.wire.upMs += at - t; L.wire.nUp++; L.toS.push({ at, m: { seq: predictor.n, ...stick, kiss: false, kit: false } }); }
  return drawn;
}
// the Room for one game step: his input, Dad's AI, the push; a snapshot out every SNAP_EVERY steps
function roomStep(L, step, t) {
  const { S, q } = L;
  while (L.toS.length && L.toS[0].at <= t) q.push(L.toS.shift().m);
  feedInput(S, 0, q);
  const st0 = S.littles[0].state, x0 = S.littles[0].x;
  stepGame(S); L.trail.push(S.big);
  if (st0 === "ok" && S.littles[0].state === "down") L.push ??= step;
  if (L.push === null) L.slide += Math.abs(S.littles[0].x - x0 - (q.cur ? q.cur.mx : 0) * CFG.PLAYER_SPEED * CFG.STEP);
  if (step % SNAP_EVERY === 0) { const d = drainEvents(S), at = L.down(t); L.wire.downMs += at - t; L.wire.nDown++; L.toC.push({ at, s: { ...snapshotOf(S, step, d.events), ackSeq: q.consumed } }); }
}
// what arrives at the client: the snapshots, the reconciliation → where the kid is drawn
function arrive(L, t) {
  let newest = null;
  while (L.toC.length && L.toC[0].at <= t) { const x = L.toC.shift(); pushSnapshot(x.s, x.at); newest = x.s; }
  if (newest) L.pending = newest;
  if (L.pending) { L.hero.state = L.pending.littles[0].st; reconcile(L.V, L.hero, L.pending.littles[0], L.pending.ackSeq); L.pending = null; }
  return shownPosition(CFG.STEP);
}
function go(sc, mx, seed = 1, noPush = false) {
  const L = makeLab(sc, mx, seed, noPush);
  for (let step = 1; step <= 6 * 60; step++) {
    const t = step * MS, drawn = clientStep(L, t);
    roomStep(L, step, t);
    const shown = arrive(L, t);
    if (!drawn || L.push !== null || L.hero.state !== "ok") continue;
    const d = Math.hypot(shown.x - drawn.x, shown.y - drawn.y);
    if (d < 41) L.reach ??= step;
    if (d < 32) L.overlap++;
  }
  return { pushMs: L.push && Math.round(L.push * MS), reachMs: L.reach && Math.round(L.reach * MS), slidePx: Math.round(L.slide), overlapFrames: L.overlap, errMax: Math.round(predictor.maxWarm) };
}

for (const [name, sc] of Object.entries(SCENARIOS)) {
  test(`SPEC-098 AC 6: ${name} link — a kid who stands, and one who runs at Dad, are pushed within a second of Dad's reach on his screen, carried a few px, the drawn Dad barely overlaps him`, tc => {
    for (const [what, mx] of [["standing", 0], ["running at Dad", -0.5]]) {
      const rows = [1, 2, 3].map(seed => go(sc, mx, seed));
      tc.diagnostic(`${name} ${what}: ${JSON.stringify(rows)}`);
      for (const r of rows) {
        assert.ok(r.pushMs !== null, `${name} ${what}: pushed at all (${JSON.stringify(r)})`);
        assert.ok(r.reachMs === null || r.pushMs - r.reachMs <= 1000, `${name} ${what}: pushed within a second of the reach on his screen (${JSON.stringify(r)})`);
        assert.ok(r.slidePx <= 40, `${name} ${what}: carried ${r.slidePx} px`);
        assert.ok(r.overlapFrames <= 6, `${name} ${what}: drawn over him for ${r.overlapFrames} frames`);
      }
    }
  });
}

// Dad who cannot push (noPush) meets the kid: a standing kid is not reached at all (no correction), one who runs into him is kept out of the Dad the Room judges him against (the rewound one) while the
// client keeps him out of the drawn Dad, which differs by what Dad walks in between: measured 26–41 px at most over the three links, so the bound is half of TELEPORT_PX (a jump). The knock-back
// after a push (errMax of the tests above, up to ~106 px) is the Room moving him, a jump his client cannot predict: it is not asserted.
for (const [name, sc] of Object.entries(SCENARIOS)) {
  test(`SPEC-098 AC 2: ${name} link — Dad who cannot push meets the kid with a bounded correction`, tc => {
    for (const [what, mx, bound] of [["standing", 0, CFG.ONLINE.DEAD_ZONE], ["running at Dad", -0.5, CFG.ONLINE.TELEPORT_PX / 2]]) {
      const rows = [1, 2, 3].map(seed => go(sc, mx, seed, true));
      tc.diagnostic(`${name} ${what}: ${JSON.stringify(rows)}`);
      for (const r of rows) assert.ok(r.errMax < bound, `${name} ${what}: a correction of ${r.errMax} px at a contact (bound ${bound})`);
    }
  });
}
