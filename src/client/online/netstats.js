// SPEC-062 AC 1: the numbers of the network panel — what an online level measures about its own connection, over a sliding window of the last second (jitter: the last two). Pure data and arithmetic,
// no drawing and no DOM (ui/netpanel.js shows them; the lag lab test reads them through __bb.online.play.net). play.js feeds it: a frame (`frame`), a snapshot (`snapshot`) and the predictions
// it makes or takes back (`count`). Client module.
import { LOOK } from "../look.js";
import { interp } from "./interp.js";
import { predictor } from "./predict.js";

const W = () => LOOK.NET_PANEL;
export const netStats = {
  frames: /** @type {{ t: number, steps: number }[]} */ ([]),     // the frames of the last second: when, how many game steps they ran
  snaps: /** @type {{ t: number, starved: number }[]} */ ([]),    // the snapshots of the last JITTER_WINDOW seconds: when they arrived, the steps the Room had no input for since the one before
  depth: -1,                                                         // the Room's queue depth for this kid, from the newest snapshot that carried `q` (-1: none)
  target: -1,                                                        // SPEC-096 AC 5: the depth the Room is aiming at for this kid (the third number of `q`; -1: none, or an older Room)
  starvedTotal: 0, snapTotal: 0,                                     // starved steps and snapshots since the level began
  counts: { pick: 0, pickUndone: 0, hug: 0, hugUndone: 0 },          // SPEC-062 AC 5 / 6: predicted pickups and hugs, and the ones the Room did not confirm
  largest: 0                                                         // the largest gap between two snapshots this level, ms
};
export function resetNetStats() {
  Object.assign(netStats, { frames: [], snaps: [], depth: -1, target: -1, starvedTotal: 0, snapTotal: 0, counts: { pick: 0, pickUndone: 0, hug: 0, hugUndone: 0 }, largest: 0 });
}
/** a frame of the level ran `steps` game steps */
export function statsFrame(nowMs, steps) {
  netStats.frames.push({ t: nowMs, steps });
  while (netStats.frames.length && nowMs - netStats.frames[0].t > 1000) netStats.frames.shift();
}
/** a snapshot arrived; q = its `q` field [depth, starved, target] or undefined (a Room that was not asked, or an older one) */
export function statsSnapshot(nowMs, q) {
  const last = netStats.snaps[netStats.snaps.length - 1];
  if (last) netStats.largest = Math.max(netStats.largest, nowMs - last.t);
  netStats.snaps.push({ t: nowMs, starved: q ? q[1] : 0 });
  netStats.snapTotal++;
  if (q) { netStats.depth = q[0]; netStats.starvedTotal += q[1]; netStats.target = q[2] ?? -1; }
  while (netStats.snaps.length && nowMs - netStats.snaps[0].t > W().jitterWindow * 1000) netStats.snaps.shift();
}
/** @param {"pick" | "pickUndone" | "hug" | "hugUndone"} what */
export function statsCount(what, n = 1) { netStats.counts[what] += n; }
// the interpolation buffer: the snapshots newer than the moment being drawn (now − offset − INTERP_MS) — what the picture can still move into; 0 = it has run dry and shows the last one
const ahead = () => (interp.rt === null ? 0 : interp.snaps.filter(x => x.t > interp.rt).length);
const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);
const r1 = v => Math.round(v * 10) / 10;

/** the panel's numbers now (`ping`: net.ping, the last pong's round trip, or null — passed in so this module stays free of the connection): { ping, jitter, maxGap, snapsPerSec, fps, stepsPerFrame, maxSteps, err, maxErr, jumps, queue, starved1s, starvedTotal, buffer, delay, ... } (null: nothing measured yet) */
export function readNetStats(nowMs, ping = null) {
  const f = netStats.frames.filter(x => nowMs - x.t <= 1000), s = netStats.snaps;
  const gaps = s.slice(1).map((x, i) => x.t - s[i].t), m = mean(gaps);
  const jitter = gaps.length > 1 ? Math.sqrt(mean(gaps.map(g => (g - m) ** 2))) : 0;
  const s1 = s.filter(x => nowMs - x.t <= 1000);
  const span = f.length > 1 ? (f[f.length - 1].t - f[0].t) / 1000 : 0, sspan = s1.length > 1 ? (s1[s1.length - 1].t - s1[0].t) / 1000 : 0;
  return {
    ping, jitter: r1(jitter), maxGap: Math.round(gaps.length ? Math.max(...gaps) : 0),
    snapsPerSec: sspan > 0 ? r1((s1.length - 1) / sspan) : 0, fps: span > 0 ? Math.round((f.length - 1) / span) : 0,
    stepsPerFrame: r1(mean(f.map(x => x.steps))), maxSteps: f.length ? Math.max(...f.map(x => x.steps)) : 0,
    err: r1(predictor.error), maxErr: r1(predictor.maxError), jumps: predictor.jumps,
    queue: netStats.depth, starved1s: s1.reduce((t, x) => t + x.starved, 0), starvedTotal: netStats.starvedTotal, snapTotal: netStats.snapTotal,
    buffer: ahead(), delay: Math.round(interp.delay + (ping ?? 0) / 2),   // the measured age of the drawn picture: the interpolation delay behind the newest snapshot, which was half a round trip on its way
    view: Math.round(interp.delay), qtarget: netStats.target,   // SPEC-096 AC 5: the interpolation delay alone, and the Room's aim for this kid's input queue
    pick: netStats.counts.pick, pickUndone: netStats.counts.pickUndone, hug: netStats.counts.hug, hugUndone: netStats.counts.hugUndone
  };
}
/** the one line the Copy button puts in the clipboard: plain numbers, no names, no codes */
export function netLine(n) {
  return `ping=${n.ping ?? "-"} jitter=${n.jitter} maxgap=${n.maxGap} snaps/s=${n.snapsPerSec} fps=${n.fps} steps/frame=${n.stepsPerFrame}/${n.maxSteps} err=${n.err}/${n.maxErr} jumps=${n.jumps} queue=${n.queue < 0 ? "-" : n.queue} starved/s=${n.starved1s} starved=${n.starvedTotal}/${n.snapTotal} interp=${n.buffer}/${n.delay} picked=${n.pick}/${n.pickUndone} hugs=${n.hug}/${n.hugUndone} view=${n.view} qtarget=${n.qtarget < 0 ? "-" : n.qtarget}`;
}
