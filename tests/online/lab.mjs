// SPEC-062: the lag lab of tests/online/lagcomp.test.mjs — the Room's game, the kid's client and a network delay on a virtual clock. Not a test file (the runner globs *.test.mjs).
import { CFG, createGame, newInput, withGame } from "../../src/core/index.js";
import { hugContact } from "../../src/core/pickup.js";
import { DadTrail, InputQueue, drainEvents, feedInput, lagCompensate, makeGame, snapshotOf, stepGame } from "../../online/src/sim.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "../../src/client/online/predict.js";
import { interp, lerpAngle, pushSnapshot, resetInterp, sample, samplePos } from "../../src/client/online/interp.js";

// SPEC-108: the labs measure the link at the Park's old Dad speed and rest (their margins were tuned on it), not the Park's gentleness; each test file is its own process
CFG.WORLD_EASE = {};

const DT = CFG.STEP, MS = DT * 1000, SNAP_EVERY = Math.max(1, Math.round(1 / DT / CFG.ONLINE.SNAP_HZ));   // steps per snapshot, as the Room sends them
const human = () => ({ name: null, look: null, gear: null, entitlement: "full", joined: 1, tokenHash: "h0", awayUntil: null });
export const flat = g => withGame(g, () => {   // an empty level: nothing to walk round, nothing to bump into; the other kids asleep; Dad moved by a script
  for (const k of ["moveGrid", "moveGridBig", "blocked", "blockedBig", "seeGrid"]) g[k].fill(0);
  g.obstacles = []; g.safeZone = null; g.dangerZone = null; g.items = []; g.itemCd = 1e9; g.starCd = 1e9; g.bonusStars = [];
  g.littles.forEach((l, i) => { if (i) { l.state = "rest"; l.restTimer = 1e9; l.moving = false; l.x = 40 * i; l.y = 40; } });
});

// SPEC-096: a one-way link on the virtual clock — lag + a random 0…jitter, order kept, and (burstEvery s on average) a stall of burstMs that holds every message sent in it and releases them together
// (what a phone network does: a snapshot gap of 140 ms, then four at once). `link(t)` → when a message sent at t ms arrives; t never goes down between calls
export function makeLink(lagMs, jitterMs, { burstEvery = 0, burstMs = 0, seed = 1 } = {}) {
  let s = seed;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  const len = () => burstMs * (0.5 + 0.5 * rnd()), gap = () => burstEvery * 1000 * (0.5 + rnd());
  let start = burstEvery ? gap() : Infinity, end = burstEvery ? start + len() : Infinity, last = 0;
  return t => {
    while (burstEvery && t >= end) { start = end + gap(); end = start + len(); }
    let at = t + lagMs + rnd() * jitterMs;
    if (t >= start && t < end) at = Math.max(at, end + lagMs);
    last = Math.max(last, at);
    return last;
  };
}

// the frames after the first second, and the ones where no snapshot is newer than the moment drawn (the others are frozen)
const dryPct = tally => (tally.frames ? 100 * tally.dry / tally.frames : 0);
function noteDry(tally, s, t) {
  tally.view += interp.view;                       // (every step: the mean delay the picture is drawn behind)
  if (!s || t <= 1000) return;
  tally.frames++;
  if (interp.snaps[interp.snaps.length - 1].t <= s.rt) tally.dry++;
}
// both directions of the kid's connection: `up(t)` / `down(t)` → when a message sent at t ms arrives; `rtt()` → the Room's estimate of the round trip. Without `net`: lag + a random 0…jitterMs, order kept (as
// before SPEC-096, one random stream for both directions); with it, two makeLinks, and the estimate is the mean of the delays the messages really had, as pings would tell it
function makeWire(lagMs, jitterMs, net) {
  if (!net) {
    let seed = 11, lastOut = 0, lastIn = 0;
    const jit = () => (jitterMs ? ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * jitterMs : 0);
    return { up: t => (lastOut = Math.max(lastOut, t + lagMs + jit())), down: t => (lastIn = Math.max(lastIn, t + lagMs + jit())), rtt: () => 2 * lagMs };
  }
  const links = { up: makeLink(lagMs, jitterMs, { ...net, seed: (net.seed ?? 1) * 2 + 1 }), down: makeLink(lagMs, jitterMs, { ...net, seed: (net.seed ?? 1) * 2 + 2 }) };
  const seen = { up: [0, 0], down: [0, 0] };
  const send = dir => t => { const at = links[dir](t); seen[dir][0] += at - t; seen[dir][1]++; return at; };
  return { up: send("up"), down: send("down"), rtt: () => (seen.up[1] && seen.down[1] ? seen.up[0] / seen.up[1] + seen.down[0] / seen.down[1] : 2 * lagMs) };
}

/**
 * One try. `net` (SPEC-096): { burstEvery, burstMs, seed } — the link of makeLink instead of lag + jitterMs (the same lag and jitter, plus stalls). `viewOf`: the delay the client reports to the Room (default: the one it draws, interp.view; `() => undefined`: none, the Room's INTERP_MS). `mode`: "none" (no compensation: Dad as he is), or the REWIND_RTT_SHARE to use (0.5: the spec's half a round trip; 1: the whole round trip).
 * Dad walks +x at dadSpeed (× his chase speed); from turnAt (s) he bends to `bend` rad (null: stops). kidRule: "chase" (toward the drawn Dad) or a distance (flees from the drawn Dad inside it).
 */
const drawnView = () => interp.view;
const stalled = (stallAt, t) => stallAt !== null && t >= stallAt * 1000 && t < stallAt * 1000 + 250;   // the client's frames stop for 250 ms at stallAt (s)
export function run({ lagMs, mode, seconds = 3.6, dadSpeed = 0.6, turnAt = null, bend = Math.PI, backlog = 0, adapt = true, frameEvery = 1, stallAt = null, start = { kid: [120, 320], dad: [280, 320] }, kidRule = "chase", jitterMs = 0, net, viewOf = drawnView }) {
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
    const q = new InputQueue(), trail = new DadTrail();
    const wire = makeWire(lagMs, jitterMs, net);
    if (mode !== "none") lagCompensate(S, trail, () => wire.rtt(), () => q.depth(), viewOf);
    const toServer = [], toClient = [], execTick = new Map();
    const tally = { frames: 0, dry: 0, view: 0 };
    let owed = 0, depthSum = 0;   // the kid's queue depth at each step, for the mean
    let pending = null, touch = null, hugTick = null, pushTick = null, minScreen = Infinity, reacted = false, consumed = 0;
    const n = Math.round(seconds * 60);
    for (let step = 1; step <= n; step++) {
      const t = step * MS;
      // ---- the client: the picture it draws, the steering from it, the predicted step
      const s = sample(t);
      noteDry(tally, s, t);
      let shown = null;
      if (s) {
        const A = s.a.big, B = s.b.big;
        shown = { ...samplePos(s, sn => sn.big), dir: lerpAngle(A.d, B.d, s.k) };
        Object.assign(V.big, shown);   // (the view game's Dad is the drawn one: the prediction keeps the kid out of him, SPEC-098)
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
      const frameNow = step % frameEvery === 0 && !stalled(stallAt, t);
      const steps = frameNow ? owed : 0;
      owed -= steps;
      for (let k = 0; k < steps; k++) {
        predictStep(V, hero, stick);
        if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) { toServer.push({ at: wire.up(t), m: { seq: predictor.n, ...stick, kiss: false, kit: false } }); }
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
      if (step % SNAP_EVERY === 0) { const d = drainEvents(S), snap = snapshotOf(S, step, d.events); toClient.push({ at: wire.down(t), s: { ...snap, ackSeq: q.consumed } }); }
      // ---- the client: what arrived
      let newest = null;
      while (toClient.length && toClient[0].at <= t) { const x = toClient.shift(); pushSnapshot(x.s, x.at); newest = x.s; }
      if (newest) pending = newest;
      if (pending) { const me = pending.littles[0]; hero.state = me.st; reconcile(V, hero, { x: me.x, y: me.y }, pending.ackSeq); pending = null; }
      shownPosition(DT);
      void at;
    }
    const exec = touch ? execTick.get(touch.n) ?? null : null;
    return { starvedPct: 100 * q.starvedTotal / n, dryPct: dryPct(tally), maxErr: predictor.maxWarm, queueMean: depthSum / n, viewMean: tally.view / n, touch, hugTick, pushTick, exec, minScreen, inTime: touch !== null && hugTick !== null && exec !== null && hugTick <= exec + 3 && (pushTick === null || pushTick > hugTick), pushed: pushTick !== null, backlog: q.depth() };
  } finally { cfg.REWIND_RTT_SHARE = oldShare; }
}
