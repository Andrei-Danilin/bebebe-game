// SPEC-062: the lag lab of tests/online/lagcomp.test.mjs — the Room's game, the kid's client and a network delay on a virtual clock. Not a test file (the runner globs *.test.mjs).
import { CFG, createGame, newInput, withGame } from "../../src/core/index.js";
import { hugContact } from "../../src/core/pickup.js";
import { DadTrail, InputQueue, drainEvents, feedInput, lagCompensate, makeGame, snapshotOf, stepGame } from "../../online/src/sim.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "../../src/client/online/predict.js";
import { bigLead, lerp, lerpAngle, pushSnapshot, resetInterp, sample } from "../../src/client/online/interp.js";

const DT = CFG.STEP, MS = DT * 1000;
const human = () => ({ name: null, look: null, gear: null, entitlement: "full", joined: 1, tokenHash: "h0", awayUntil: null });
export const flat = g => withGame(g, () => {   // an empty level: nothing to walk round, nothing to bump into; the other kids asleep; Dad moved by a script
  for (const k of ["moveGrid", "moveGridBig", "blocked", "blockedBig", "seeGrid"]) g[k].fill(0);
  g.obstacles = []; g.safeZone = null; g.dangerZone = null; g.items = []; g.itemCd = 1e9; g.starCd = 1e9; g.bonusStars = [];
  g.littles.forEach((l, i) => { if (i) { l.state = "rest"; l.restTimer = 1e9; l.moving = false; l.x = 40 * i; l.y = 40; } });
});

/**
 * One try. `mode`: "none" (no compensation: Dad as he is), or the REWIND_RTT_SHARE to use (0.5: the spec's half a round trip; 1: the whole round trip).
 * Dad walks +x at dadSpeed (× his chase speed); from turnAt (s) he bends to `bend` rad (null: stops). kidRule: "chase" (toward the drawn Dad) or a distance (flees from the drawn Dad inside it).
 */
export function run({ lagMs, mode, seconds = 3.6, dadSpeed = 0.6, turnAt = null, bend = Math.PI, backlog = 0, adapt = true, frameEvery = 1, stallAt = null, start = { kid: [120, 320], dad: [280, 320] }, kidRule = "chase", jitterMs = 0 }) {
  const cfg = CFG.ONLINE, oldShare = cfg.REWIND_RTT_SHARE;
  if (mode !== "none") cfg.REWIND_RTT_SHARE = mode;
  try {
    const S = makeGame({ world: "park", n: 1, slots: [human(), null, null, null, null] }, { seed: 5 });
    const V = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))] });
    flat(S); flat(V);
    withGame(S, () => { S.big.player = true; S.inputs.big = newInput(); Object.assign(S.big, { x: start.dad[0], y: start.dad[1], dir: 0, state: "look" }); Object.assign(S.littles[0], { x: start.kid[0], y: start.kid[1] }); });
    const hero = V.littles[0];
    withGame(V, () => { Object.assign(V.big, { x: start.dad[0], y: start.dad[1], dir: 0 }); Object.assign(hero, { x: start.kid[0], y: start.kid[1] }); });
    resetPredict(start.kid[0], start.kid[1]); resetInterp();
    const q = new InputQueue(), trail = new DadTrail(), rtt = 2 * lagMs;
    if (mode !== "none") lagCompensate(S, trail, () => rtt, () => q.depth());
    let seed = 11;
    const jit = () => (jitterMs ? ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * jitterMs : 0);
    const toServer = [], toClient = [], execTick = new Map();
    let owed = 0, depthSum = 0;   // the kid's queue depth at each step, for the mean
    let lastIn = 0, lastOut = 0, pending = null, touch = null, hugTick = null, pushTick = null, minScreen = Infinity, reacted = false, consumed = 0;
    const n = Math.round(seconds * 60);
    for (let step = 1; step <= n; step++) {
      const t = step * MS;
      // ---- the client: the picture it draws, the steering from it, the predicted step
      const s = sample(t);
      let shown = null;
      if (s) {
        const A = s.a.big, B = s.b.big, near = s.k < 0.5 ? A : B;
        shown = { x: lerp(A.x, B.x, s.k), y: lerp(A.y, B.y, s.k), dir: lerpAngle(A.d, B.d, s.k) };
        const L = bigLead(s, near);
        shown.x += L.x; shown.y += L.y;
      }
      const at = shownPosition(0);
      let stick = { mx: 0, my: 0, tiptoe: false };
      if (shown) {
        const dx = shown.x - predictor.logic.x, dy = shown.y - predictor.logic.y, d = Math.hypot(dx, dy) || 1;
        if (pushTick === null) minScreen = Math.min(minScreen, d);   // (until the Room pushes him: the knock-back that comes after is not what he saw)
        if (kidRule === "chase") stick = { mx: dx / d, my: dy / d, tiptoe: false };
        else { if (d < kidRule) reacted = true; if (reacted) stick = { mx: -dx / d, my: -dy / d, tiptoe: false }; }   // "flee": runs away from the Dad he sees once he is within kidRule px
      }
      // the client's steps come due one per game step; it takes them at its frames: every step (frameEvery 1), or every frameEvery-th in a burst (4: 15 frames a second, a slow phone or a software
      // renderer), and none during a stall of 250 ms at stallAt (s), the owed steps then coming at once
      owed += step === 1 ? 1 + backlog : 1;
      const frameNow = step % frameEvery === 0 && !(stallAt !== null && t >= stallAt * 1000 && t < stallAt * 1000 + 250);
      const steps = frameNow ? owed : 0;
      owed -= steps;
      for (let k = 0; k < steps; k++) {
        predictStep(V, hero, stick);
        if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) { lastOut = Math.max(lastOut, t + lagMs + jit()); toServer.push({ at: lastOut, m: { seq: predictor.n, ...stick, kiss: false, kit: false } }); }
      }
      if (shown && !touch && hero.state === "ok" && hugContact({ ...hero, x: predictor.logic.x, y: predictor.logic.y }, shown)) {
        withGame(V, () => { touch = hugContact({ ...hero, x: predictor.logic.x, y: predictor.logic.y }, shown) ? { n: predictor.n, t, kid: [predictor.logic.x, predictor.logic.y], dad: [shown.x, shown.y, shown.dir], real: [S.big.x, S.big.dir] } : null; });
      }
      // ---- the Room
      while (toServer.length && toServer[0].at <= t) q.push(toServer.shift().m);
      const dadStick = withGame(S, () => (turnAt !== null && step * DT >= turnAt ? (bend === null ? { mx: 0, my: 0 } : { mx: Math.cos(bend) * dadSpeed, my: Math.sin(bend) * dadSpeed }) : { mx: dadSpeed, my: 0 }));
      Object.assign(S.inputs.big, dadStick);
      feedInput(S, 0, q, adapt);
      depthSum += q.depth();
      const hugs0 = S.stats.hugs, st0 = S.littles[0].state;
      stepGame(S);
      trail.push(S.big);
      if (q.consumed > consumed) { for (let c = consumed + 1; c <= q.consumed; c++) execTick.set(c, step); consumed = q.consumed; }
      if (S.stats.hugs > hugs0 && hugTick === null) hugTick = step;
      if (st0 === "ok" && S.littles[0].state === "down" && pushTick === null) pushTick = step;
      if (step % 3 === 0) { const d = drainEvents(S), snap = snapshotOf(S, step, d.events); lastIn = Math.max(lastIn, t + lagMs + jit()); toClient.push({ at: lastIn, s: { ...snap, ackSeq: q.consumed } }); }
      // ---- the client: what arrived
      let newest = null;
      while (toClient.length && toClient[0].at <= t) { const x = toClient.shift(); pushSnapshot(x.s, x.at); newest = x.s; }
      if (newest) pending = newest;
      if (pending) { const me = pending.littles[0]; hero.state = me.st; reconcile(V, hero, { x: me.x, y: me.y }, pending.ackSeq); pending = null; }
      shownPosition(DT);
      void at;
    }
    const exec = touch ? execTick.get(touch.n) ?? null : null;
    return { starvedPct: 100 * q.starvedTotal / n, queueMean: depthSum / n, touch, hugTick, pushTick, exec, minScreen, inTime: touch !== null && hugTick !== null && exec !== null && hugTick <= exec + 3 && (pushTick === null || pushTick > hugTick), pushed: pushTick !== null, backlog: q.depth() };
  } finally { cfg.REWIND_RTT_SHARE = oldShare; }
}
