// SPEC-013 AC 14 (client): the other characters are drawn a little behind the newest snapshot, between the two snapshots around that moment. The Room's clock is the snapshot's tick (CFG.STEP per tick):
// the client learns how far its own clock is from it from the snapshots' arrival (the smallest delay seen lately, smoothed: a late one does not move it), then asks for the picture at "now − offset − delay".
// SPEC-096 AC 2: the delay is not fixed — it is the longest stall the snapshots showed lately (a high percentile of their gaps plus a spread of them), never under INTERP_MS nor over INTERP_MAX_MS; and the
// moment drawn (`rt`) is a clock of its own that runs at 95…105 % of real time toward where it should be, so a change of the delay is a slow stretch, never a jump, and time never goes back. When the
// buffer still runs dry, a character goes on along his last velocity for EXTRAP_MS and then holds (`ex` of the sample; samplePos); easePos fades the step back when the next snapshot arrives.
// No drawing here (play.js applies what is sampled).
import { CFG } from "../../core/config.js";
import { clamp, meanSd } from "../../core/util.js";

const KEEP = 40;           // snapshots kept (about 1.3 s at 30 per second)
const OFFSET_WINDOW = 60;  // arrivals the offset's minimum looks over
const GAP_WINDOW = 90;     // the snapshot gaps the delay looks over (3 s)
const RATE_GAIN = 0.5;     // 1/s: the clock of the picture runs this much of its distance from the goal faster or slower (limited to ±CFG.ONLINE.INTERP_RATE)
const SNAP_S = 1;          // a picture clock further than this from its goal (a paused tab, the first snapshot) is put there at once
export const interp = {
  snaps: /** @type {{ t: number, snap: any }[]} */ ([]), delays: /** @type {number[]} */ ([]), gaps: /** @type {number[]} */ ([]), arrived: -1,
  offset: 0,            // s: the clock difference plus the usual travel time (the smallest delay seen lately, smoothed)
  delay: CFG.ONLINE.INTERP_MS,   // ms: how far behind the newest snapshot the picture should be drawn (the goal: what the snapshots' stalls ask for)
  view: CFG.ONLINE.INTERP_MS,    // ms: how far behind the picture is drawn right now (now − offset − rt, between INTERP_MS and INTERP_MAX_MS; the floor while a character is extrapolated): what the Room rewinds Dad by and the panel shows
  rt: /** @type {number | null} */ (null), at: 0   // the moment drawn (s of the Room's clock) and the client's clock it was last moved at
};
const eased = new Map();   // character → the step of an extrapolation that is still fading, and where he was last drawn
export function resetInterp() { Object.assign(interp, { snaps: [], delays: [], gaps: [], arrived: -1, offset: 0, delay: CFG.ONLINE.INTERP_MS, view: CFG.ONLINE.INTERP_MS, rt: null, at: 0 }); eased.clear(); }
const percentile = (a, p) => [...a].sort((x, y) => x - y)[Math.max(0, Math.ceil(p * a.length) - 1)];
/** @param {any} snap @param {number} nowMs the client's clock when it arrived */
export function pushSnapshot(snap, nowMs) {
  const t = snap.tick * CFG.STEP;
  const last = interp.snaps[interp.snaps.length - 1];
  if (last && t <= last.t) return;                        // out of order or twice: ignored
  interp.snaps.push({ t, snap });
  if (interp.snaps.length > KEEP) interp.snaps.shift();
  interp.delays.push(nowMs / 1000 - t);
  if (interp.delays.length > OFFSET_WINDOW) interp.delays.shift();
  let low = Math.min(...interp.delays);                    // the clock difference plus the smallest travel time
  if (interp.arrived >= 0 && Math.abs(low - interp.offset) > SNAP_S) { interp.delays = [interp.delays[interp.delays.length - 1]]; low = interp.delays[0]; interp.offset = low; }   // a far one (the welcome of a new connection, a paused tab): the old arrivals say nothing now, like rt it is taken at once
  else interp.offset = interp.arrived < 0 ? low : interp.offset + (low - interp.offset) * CFG.ONLINE.OFFSET_SMOOTH;
  if (interp.arrived >= 0) { interp.gaps.push(nowMs - interp.arrived); if (interp.gaps.length > GAP_WINDOW) interp.gaps.shift(); }
  interp.arrived = nowMs;
  if (interp.gaps.length >= CFG.ONLINE.INTERP_MIN_GAPS) interp.delay = clamp(percentile(interp.gaps, CFG.ONLINE.INTERP_PCT) + CFG.ONLINE.INTERP_JITTER_K * meanSd(interp.gaps).sd, CFG.ONLINE.INTERP_MS, CFG.ONLINE.INTERP_MAX_MS);
}
/** the two snapshots around the moment drawn and how far between them: { a, b, k, p, rt, ex } (k 0…1; p: the snapshot before a, or null; ex: s the moment is past the newest snapshot, at most EXTRAP_MS — then a = b = the newest); one snapshot only, or the time before them: a = b */
export function sample(nowMs) {
  const s = interp.snaps;
  if (!s.length) return null;
  const goal = nowMs / 1000 - interp.offset - interp.delay / 1000;
  if (interp.rt === null || Math.abs(goal - interp.rt) > SNAP_S) interp.rt = goal;
  else if (nowMs > interp.at) {   // real time passed, and the clock runs a little faster or slower the further it is from its goal
    const dt = (nowMs - interp.at) / 1000, lim = CFG.ONLINE.INTERP_RATE;
    interp.rt += dt * (1 + clamp((goal - interp.rt - dt) * RATE_GAIN, -lim, lim));
  }
  interp.at = nowMs;
  const rt = interp.rt;
  interp.view = Math.round(clamp((nowMs / 1000 - interp.offset - rt) * 1000, CFG.ONLINE.INTERP_MS, CFG.ONLINE.INTERP_MAX_MS));
  if (rt <= s[0].t) return { a: s[0].snap, b: s[0].snap, k: 0, rt, p: null, ex: 0 };
  const last = s[s.length - 1];
  if (rt >= last.t) return { a: last.snap, b: last.snap, k: 0, rt, p: s.length > 1 ? s[s.length - 2].snap : null, ex: Math.min(rt - last.t, CFG.ONLINE.EXTRAP_MS / 1000) };
  let i = s.length - 1;
  while (i > 0 && s[i - 1].t > rt) i--;
  const A = s[i - 1], B = s[i];
  return { a: A.snap, b: B.snap, k: (rt - A.t) / (B.t - A.t), rt, p: i >= 2 ? s[i - 2].snap : null, ex: 0 };
}
export const lerp = (a, b, k) => a + (b - a) * k;
/** SPEC-096 AC 2: where a character is in a sample — `get(snap)` → { x, y } of him in that snapshot (or nothing): between a and b, and past the newest snapshot along his last velocity (up to `ex` s; none after a jump of TELEPORT_PX) */
export function samplePos(s, get) {
  const A = get(s.a), B = get(s.b);
  if (!A || !B) return null;
  const pos = { x: lerp(A.x, B.x, s.k), y: lerp(A.y, B.y, s.k) };
  const P = s.ex > 0 && s.p ? get(s.p) : null;
  const dt = P ? (s.a.tick - s.p.tick) * CFG.STEP : 0;
  if (P && dt > 0 && Math.hypot(B.x - P.x, B.y - P.y) <= CFG.ONLINE.TELEPORT_PX) { pos.x += (B.x - P.x) / dt * s.ex; pos.y += (B.y - P.y) / dt * s.ex; }
  return pos;
}
/** SPEC-096 AC 2: a drawn place (`pos`, from samplePos) of character `key`; `extrapolating` = the sample was past the newest snapshot. The frame a snapshot arrives after an extrapolation, the step between where he was drawn and where the picture has him now is kept and fades at EASE_RATE per second (not after a jump). → { x, y } */
export function easePos(key, pos, extrapolating, dt) {
  let e = eased.get(key);
  if (!e) eased.set(key, e = { x: 0, y: 0, px: pos.x, py: pos.y, ex: false });
  if (e.ex && !extrapolating) {
    const dx = e.px - pos.x, dy = e.py - pos.y;
    if (Math.hypot(dx, dy) <= CFG.ONLINE.TELEPORT_PX) { e.x = dx; e.y = dy; }
  }
  e.ex = extrapolating;
  const k = Math.exp(-CFG.ONLINE.EASE_RATE * dt);
  e.x *= k; e.y *= k;
  e.px = pos.x + e.x; e.py = pos.y + e.y;
  return { x: e.px, y: e.py };
}
// an angle the short way round
export function lerpAngle(a, b, k) {
  const d = ((b - a + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return a + d * k;
}
// two lists of things with ids (kisses, shots) at k between them: the ones in both move, the ones in only one are as in the nearer snapshot
export function lerpList(la, lb, k, fields = ["x", "y"]) {
  const bById = new Map(lb.map(o => [o.id, o])), aIds = new Set(la.map(o => o.id));
  const out = [];
  for (const o of la) {
    const p = bById.get(o.id);
    if (p) { const r = { ...o }; for (const f of fields) r[f] = lerp(o[f], p[f], k); out.push(r); }
    else if (k < 0.5) out.push({ ...o });
  }
  if (k >= 0.5) for (const o of lb) if (!aIds.has(o.id)) out.push({ ...o });
  return out;
}
// SPEC-062 AC 8b: Dad is drawn a little ahead of the plain interpolation — along his last velocity (the two snapshots around the drawn moment), CFG.ONLINE.BIG_LEAD_MS of it, never more: the kid
// sees him INTERP_MS + half a round trip late, and a Dad running straight is where the picture says only that long ago. No lead while he is stunned or sliding (his motion is not a walk),
// while he turns faster than BIG_LEAD_MAX_TURN (rad/s), or when his speed in the last two snapshots differs by more than BIG_LEAD_SPEED_DIFF of the bigger (he is starting or stopping).
// `big` is the decoded Dad (stun, slip). Only drawing changes. → { x, y }: what to add to the interpolated place
const speedChanged = (s, speed) => {   // his speed in the snapshots before the two differs by more than BIG_LEAD_SPEED_DIFF of the bigger
  const dt0 = s.p ? (s.a.tick - s.p.tick) * CFG.STEP : 0;
  if (!(dt0 > 0)) return false;
  const before = Math.hypot(s.a.big.x - s.p.big.x, s.a.big.y - s.p.big.y) / dt0, top = Math.max(speed, before);
  return top > 0 && Math.abs(speed - before) > CFG.ONLINE.BIG_LEAD_SPEED_DIFF * top;
};
export function bigLead(s, big) {
  const none = { x: 0, y: 0 };
  if (!s || big.stun > 0 || big.slip > 0) return none;
  const held = s.a === s.b, from = held ? s.p : s.a;      // past the newest snapshot (SPEC-096) he goes on with the lead of the last two: he never steps back as the buffer runs dry
  if (!from) return none;
  const dt = (s.b.tick - from.tick) * CFG.STEP;
  if (!(dt > 0)) return none;
  const A = from.big, B = s.b.big, vx = (B.x - A.x) / dt, vy = (B.y - A.y) / dt, speed = Math.hypot(vx, vy);
  const turn = Math.abs(((B.d - A.d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) / dt;
  if (turn > CFG.ONLINE.BIG_LEAD_MAX_TURN) return none;
  if (!held && speedChanged(s, speed)) return none;
  const cap = speed > CFG.BIG_CHASE_MAX ? CFG.BIG_CHASE_MAX / speed : 1;   // never faster than Dad can run (a teleport between two snapshots is no velocity)
  const lead = CFG.ONLINE.BIG_LEAD_MS / 1000 * cap;
  return { x: vx * lead, y: vy * lead };
}
