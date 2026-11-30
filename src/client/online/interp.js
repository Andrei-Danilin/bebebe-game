// SPEC-013 AC 14 (client): the other characters are drawn CFG.ONLINE.INTERP_MS behind the newest snapshot, between the two snapshots around that moment. The Room's clock is
// the snapshot's tick (CFG.STEP per tick): the client learns how far its own clock is from it from the snapshots' arrival (the smallest delay seen lately: a late one
// does not move it), then asks for the picture at "now − offset − INTERP_MS". No drawing here (play.js applies what is sampled).
import { CFG } from "../../core/config.js";

const KEEP = 40;           // snapshots kept (2 s at 20 per second)
const OFFSET_WINDOW = 60;  // arrivals the offset's minimum looks over
export const interp = { snaps: /** @type {{ t: number, snap: any }[]} */ ([]), delays: /** @type {number[]} */ ([]), offset: 0 };
export function resetInterp() { interp.snaps = []; interp.delays = []; interp.offset = 0; }
/** @param {any} snap @param {number} nowMs the client's clock when it arrived */
export function pushSnapshot(snap, nowMs) {
  const t = snap.tick * CFG.STEP;
  const last = interp.snaps[interp.snaps.length - 1];
  if (last && t <= last.t) return;                        // out of order or twice: ignored
  interp.snaps.push({ t, snap });
  if (interp.snaps.length > KEEP) interp.snaps.shift();
  interp.delays.push(nowMs / 1000 - t);
  if (interp.delays.length > OFFSET_WINDOW) interp.delays.shift();
  interp.offset = Math.min(...interp.delays);              // the clock difference plus the smallest travel time
}
/** the two snapshots around `now − INTERP_MS` and how far between them: { a, b, k, p } (k 0…1; p: the snapshot before a, or null); one snapshot only, or the time is outside them: a = b */
export function sample(nowMs) {
  const s = interp.snaps;
  if (!s.length) return null;
  const rt = nowMs / 1000 - interp.offset - CFG.ONLINE.INTERP_MS / 1000;
  if (rt <= s[0].t) return { a: s[0].snap, b: s[0].snap, k: 0, rt, p: null };
  const last = s[s.length - 1];
  if (rt >= last.t) return { a: last.snap, b: last.snap, k: 0, rt, p: null };
  let i = s.length - 1;
  while (i > 0 && s[i - 1].t > rt) i--;
  const A = s[i - 1], B = s[i];
  return { a: A.snap, b: B.snap, k: (rt - A.t) / (B.t - A.t), rt, p: i >= 2 ? s[i - 2].snap : null };
}
export const lerp = (a, b, k) => a + (b - a) * k;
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
export function bigLead(s, big) {
  const none = { x: 0, y: 0 };
  if (!s || s.a === s.b || big.stun > 0 || big.slip > 0) return none;
  const dt = (s.b.tick - s.a.tick) * CFG.STEP;
  if (!(dt > 0)) return none;
  const A = s.a.big, B = s.b.big, vx = (B.x - A.x) / dt, vy = (B.y - A.y) / dt, speed = Math.hypot(vx, vy);
  const turn = Math.abs(((B.d - A.d + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI) / dt;
  if (turn > CFG.ONLINE.BIG_LEAD_MAX_TURN) return none;
  if (s.p) {
    const dt0 = (s.a.tick - s.p.tick) * CFG.STEP;
    if (dt0 > 0) {
      const before = Math.hypot(A.x - s.p.big.x, A.y - s.p.big.y) / dt0, top = Math.max(speed, before);
      if (top > 0 && Math.abs(speed - before) > CFG.ONLINE.BIG_LEAD_SPEED_DIFF * top) return none;
    }
  }
  const cap = speed > CFG.BIG_CHASE_MAX ? CFG.BIG_CHASE_MAX / speed : 1;   // never faster than Dad can run (a teleport between two snapshots is no velocity)
  const lead = CFG.ONLINE.BIG_LEAD_MS / 1000 * cap;
  return { x: vx * lead, y: vy * lead };
}
