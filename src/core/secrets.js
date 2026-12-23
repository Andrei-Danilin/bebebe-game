// SPEC-077: the twelve joke secrets. A watcher reads the game after every rule of the step has run and, when its trigger happens, records the secret — the event "secret" { id, slot } (the client writes it into the
// save, shows the joke, and the first time on a device the "New secret!" note). A secret changes nothing in the rules or the balance: the watchers never write a position, a speed, a timer, a heart or a state, and
// never draw the game's rng(); nothing here is read by any rule. None in a practice game or an online room (initSecrets), none once the level is won. Core module.
import { CELL, CFG } from "./config.js";
import { eventsSince, logEcon } from "./events.js";
import { clamp, dist, normAng } from "./util.js";
import { puddleAt } from "./tricks/puddles.js";
import { waveAt } from "./tricks/waves.js";
import { canAct, inDanger } from "./world.js";
import { G } from "./active.js";

const NONE = Object.freeze([]);
const kidState = (S, l) => (S.kids[l.slot] ??= { dangerT: 0, spin: null, puddles: {}, truckT: 0, still: true, streak: 0, waveSeen: 0, waves: 0 });
// true the first time for `key` in this level
function once(S, key) {
  if (S.done[key]) return false;
  S.done[key] = true;
  return true;
}
const fire = (id, slot, extra) => logEcon("secret", { id, slot, ...extra });
const trickIs = name => G.trick?.name === name;
const playersOf = () => G.littles.filter(l => l.kind === "player");

/** buildGame's call: the game's watchers — none in a practice game, or an online room */
export function initSecrets() {
  G.secrets = G.net === "local" && !G.tutorialGame
    ? { seq: G.eventSeq, done: {}, kids: {}, quiet: 0, lastHug: null, prevBlush: 0, slips: 0, hits: 0, goalShots: {}, ph: "idle", waveUp: false, waveN: 0 }
    : null;
}
// update's call, the last thing of every step of a level; the events the step logged are read first, then the states
export function updateSecrets(dt) {
  const S = G.secrets;
  if (!S) return;
  const events = S.seq === G.eventSeq ? NONE : eventsSince(S.seq);   // most steps log nothing: the ring is not read
  S.seq = G.eventSeq;
  if (G.phase !== "play" || G.big.kind) return;
  for (const e of events) ON_EVENT[e.type]?.(S, e);
  watchSleepy(S, dt);
  watchGoal(S);
  watchBell(S);
  watchWaves(S);
  for (const l of playersOf()) { watchDizzy(S, l, dt); watchCloseCall(S, l); watchTruck(S, l, dt); }
  S.prevBlush = G.big.blush;
}

// ---------- what the events say ----------
// a hug: a second kid's within groupGap s of Dad being huggable again. The spec says "within 1.5 s of the hug", but the rules keep him unhuggable HUG_STUN + 0.3 s after each (2.8 s), so two hugs 1.5 s apart cannot happen:
// groupGap is read as the slack after that (decision of the run, SPEC-077; G.big.hugCd, read right after the hug, says when he is huggable again).
// At least one of the two kids is a player (two bots alone would fire it in half of the levels with a parked player)
function onHug(S, e) {
  const last = S.lastHug;
  if (last && last.who !== e.who && (last.kind === "player" || e.kind === "player") && e.t <= last.readyAt + CFG.SECRETS.grouphug.groupGap) fire("grouphug", G.littles[e.who].slot);
  S.lastHug = { who: e.who, kind: e.kind, readyAt: e.t + G.big.hugCd };
}
// a kiss that hit while he was red from the one before (the rules gave it no blush: e.blush false) — a player's kiss
function onKiss(S, e) {
  const kid = G.littles[e.who];
  if (e.result === "hit" && !e.blush && S.prevBlush > 0 && G.big.blushBy >= 0 && kid?.kind === "player") fire("doublekiss", kid.slot);
}
const onSlip = S => { if (++S.slips === CFG.SECRETS.banana2.slips) fire("banana2", "big"); };   // the banana; the watermelon's slide counts too (onWorldItem)
function onWorldItem(S, e) {
  if (e.kind === "watermelon") onSlip(S);
  else if (e.kind === "snowball" && e.effect === "hit" && ++S.hits === CFG.SECRETS.snowdad.hits) fire("snowdad", "big");
}
// a splash of a player who ran through a puddle: the fifth different puddle of the level
function onSplash(S, e) {
  const kid = G.littles[e.who];
  if (kid?.kind !== "player" || !trickIs("puddles")) return;
  const k = kidState(S, kid);
  const i = puddleAt(G.trick, kid, kid.r / 2);
  if (i < 0) return;                                        // (separate() nudged the kid out of the puddle in this very step)
  k.puddles[i] = true;
  if (Object.keys(k.puddles).length >= CFG.SECRETS.puddles.puddleCount && once(S, "puddles" + kid.slot)) fire("puddles", kid.slot);
}
const ON_EVENT = Object.freeze({ hug: onHug, kiss: onKiss, slip: onSlip, worldItem: onWorldItem, splash: onSplash });

// ---------- what the states say ----------
// the timers and marks of Dad that say something has his attention: lying, shocked, red, resting after a push, watching a plane or a cupcake, hearing a noise, just heard one
const BUSY = Object.freeze(["slip", "stun", "blush", "pushCd", "noPush", "watch", "cake", "hearTurnT", "hearLook", "hearCd", "noise"]);
// Dad walks his patrol and looks about with nobody seen, heard or bumped
const dadCalm = b => (b.state === "patrol" || b.state === "look") && BUSY.every(k => !(b[k] > 0));
function watchSleepy(S, dt) {
  S.quiet = !G.big.player && dadCalm(G.big) ? S.quiet + dt : 0;
  if (S.quiet >= CFG.SECRETS.sleepy.quietTime && once(S, "sleepy")) fire("sleepy", "big");
}
// a maximum over a sliding time window: q = [t0, v0, t1, v1, …], the values falling from the front. Adds (t, v), drops what is older than `since`,
// returns the window's maximum. A step costs the same however long the window, and makes no object
function windowMax(q, t, v, since) {
  while (q.length && q[q.length - 1] <= v) { q.pop(); q.pop(); }
  q.push(t, v);
  while (q[0] < since) { q.shift(); q.shift(); }
  return q[1];
}
// a player on the move who turns turns × 360° within spinTime s: the sum of his heading changes (unwrapped, `a`) is that far, either way, from any moment of the window
function watchDizzy(S, l, dt) {
  const D = CFG.SECRETS.dizzy, k = kidState(S, l), now = G.stats.time, w = (k.spin ??= { last: l.dir, a: 0, hi: [], lo: [], cool: 0 });
  w.cool = Math.max(0, w.cool - dt);
  w.a += normAng(l.dir - w.last); w.last = l.dir;
  if (!l.moving || !canAct(l)) { w.hi.length = w.lo.length = 0; return; }
  const since = now - D.spinTime, up = windowMax(w.hi, now, w.a, since) - w.a, down = windowMax(w.lo, now, -w.a, since) + w.a;
  if (w.cool > 0 || Math.max(up, down) < D.turns * 2 * Math.PI) return;
  w.cool = D.cooldown; w.hi.length = w.lo.length = 0;
  fire("dizzy", l.slot);
}
// out of Dad's house on his feet in the last second of the countdown: the step before he was in it with ≥ DANGER_TIME − lastSecond s on the clock
function watchCloseCall(S, l) {
  const k = kidState(S, l), before = k.dangerT;
  k.dangerT = l.dangerT;
  if (before > CFG.DANGER_TIME - CFG.SECRETS.closecall.lastSecond && l.state === "ok" && canAct(l) && !inDanger(l)) fire("closecall", l.slot);
}
// the distance from the point to the rect (0: inside it)
const distToRect = (p, r) => dist(p, { x: clamp(p.x, r.x, r.x + r.w), y: clamp(p.y, r.y, r.y + r.h) });
// a football a player kicked comes to the goal (the field's ponds are its goals): once per kick
function watchGoal(S) {
  if (G.world !== "field") return;
  for (const s of G.shots) {
    if (s.kind !== "football" || S.goalShots[s.id] || G.littles[s.by]?.kind !== "player") continue;
    const net = G.obstacles.find(o => o.kind === "pond" && distToRect(s, o) <= CFG.SECRETS.goal.reach);
    if (!net) continue;
    S.goalShots[s.id] = true;
    fire("goal", G.littles[s.by].slot, { x: net.x + net.w / 2, y: net.y + net.h / 2 });
  }
}
// a player stands next to the truck while it waits (st.stopped) for truckTime s
function watchTruck(S, l, dt) {
  if (!trickIs("truck")) return;
  const k = kidState(S, l), st = G.trick.st, near = st.stopped && !l.moving && l.state === "ok" && dist(l, st) <= CFG.SECRETS.icecream.near * CELL;
  k.truckT = near ? k.truckT + dt : 0;
  if (k.truckT >= CFG.SECRETS.icecream.truckTime && once(S, "icecream" + l.slot)) fire("icecream", l.slot);
}
// one player's ring: still (not moving, not tiptoeing) through all of it counts; the count is the rings in a row
function bellRing(S, l, ph, was) {
  const k = kidState(S, l);
  if (ph === "ring") {
    k.still = (was !== "ring" || k.still) && !l.moving && l.state === "ok";
    return;
  }
  if (was !== "ring") return;
  k.streak = k.still ? k.streak + 1 : 0;
  if (k.streak >= CFG.SECRETS.statues.bells && once(S, "statues" + l.slot)) fire("statues", l.slot);
}
// the school bell: each ring of it, for each player
function watchBell(S) {
  if (!trickIs("bell")) return;
  const ph = G.trick.st.ph, was = S.ph;
  S.ph = ph;
  for (const l of playersOf()) bellRing(S, l, ph, was);
}
// the beach: a player in the band when a wave covers it — each wave once
function watchWaves(S) {
  if (!trickIs("waves")) return;
  const T = G.trick;
  if (T.st.up && !S.waveUp) S.waveN++;
  S.waveUp = T.st.up;
  if (!T.st.up) return;
  for (const l of playersOf()) {
    const k = kidState(S, l);
    if (k.waveSeen === S.waveN || !waveAt(T, l)) continue;
    k.waveSeen = S.waveN;
    if (++k.waves >= CFG.SECRETS.surf.waves && once(S, "surf" + l.slot)) fire("surf", l.slot);
  }
}
