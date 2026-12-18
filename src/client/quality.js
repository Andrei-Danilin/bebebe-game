// SPEC-040 AC 6 / 7 (RR-43, D-4, D-17): the quality tier — which of LOOK.QUALITY's three the game draws with now (high / medium / low), the mode it
// was chosen in (auto, or a tier the grown-ups chose), what the start probe (and its one retry) measured, how many steps down this session. Pure: no DOM, no three.js;
// pickTier maps the probe's milliseconds to a tier, monitorFrame is the step-down rule fed with each frame's time and the clock (a test drives it
// with fake times; adaptive.js feeds it the real ones). Client module (a leaf).

import { LOOK } from "./look.js";

export const TIERS = Object.freeze(["high", "medium", "low"]);
export const MODES = Object.freeze(["auto", ...TIERS]);
/** the state: the tier in use, how it was chosen, the probe's median ms per frame (null: not probed) and the tier it was drawn at, the step-downs of
 * this session, and whether the tier's MSAA / decor changes are still waiting for a level build or a pause (pending). Read it anywhere; write it only
 * through the setters below (adaptive.js and three/tier.js call them). */
export const Q = { tier: "high", mode: "auto", pinned: false, probeMs: /** @type {number | null} */ (null), probeMs2: /** @type {number | null} */ (null), probeTier: "", steps: 0, pending: false };   // pinned: a test fixed the tier (nothing is saved)
/** @param {string} t */ export const setTier = t => { Q.tier = t; };
/** @param {string} m @param {boolean} [pinned] */ export const setMode = (m, pinned = Q.pinned) => { Q.mode = m; Q.pinned = pinned; };
/** @param {number} ms @param {string} tierAt the tier the probe drew at */ export const setProbe = (ms, tierAt) => { Q.probeMs = ms; Q.probeMs2 = null; Q.probeTier = tierAt; };
/** @param {number} ms the retry's median (SPEC-075 AC 13) */ export const setProbe2 = ms => { Q.probeMs2 = ms; };
export const noteStepDown = () => { Q.steps++; };
/** @param {boolean} on */ export const setPending = on => { Q.pending = on; };

/** @param {string} [name] */
export const tierOf = (name = Q.tier) => LOOK.QUALITY[name] || LOOK.QUALITY.high;
export const tierNumbers = () => tierOf(Q.tier);
// a tier's number: one for every device, or { desktop, touch }
const byDevice = (v, touch) => (typeof v === "number" ? v : v[touch ? "touch" : "desktop"]);
/** the pixel-ratio cap of the tier (touch screens: high already stops at 1.5) */
export const dprCap = touch => byDevice(tierOf(Q.tier).dprCap, touch);
/** the shadow map's size of the tier (touch devices: 0 = no shadow map, SPEC-095) */
export const shadowSize = touch => byDevice(tierOf(Q.tier).shadow, touch);
/** the tier for the ms per frame the probe measured at the high tier: high or medium, never low (SPEC-075 AC 12: low comes from a step-down in play or by hand) */
export const pickTier = (/** @type {number} */ ms) => ms <= LOOK.QUALITY.probe.highMs ? "high" : "medium";
/** SPEC-097: the tier auto starts at — a touch device: LOOK.QUALITY.touchStart with no probe; a computer: high, then the probe */
export const startTier = (/** @type {boolean} */ touch) => (touch ? LOOK.QUALITY.touchStart : "high");
/** auto runs below the start tier of this device (the home screen's note, Settings' "simplified for smooth play") */
export const simplified = (/** @type {string} */ mode, /** @type {string} */ tier, /** @type {boolean} */ touch) => mode === "auto" && TIERS.indexOf(tier) > TIERS.indexOf(startTier(touch));
export const lowerTier = (/** @type {string} */ t) => TIERS[Math.min(TIERS.length - 1, TIERS.indexOf(t) + 1)];
/** which of the decor (index 0, 1, 2, …) a tier keeps: a share of `frac`, spread evenly (index i is kept when the count of kept ones grows), the same everywhere */
export const keepDecor = (i, frac) => Math.floor((i + 1) * frac + 1e-9) > Math.floor(i * frac + 1e-9);

/** the step-down monitor: { samples: [[ms of the clock, frame ms]], over: since when p95 is over, n } */
export const newMonitor = () => ({ samples: /** @type {number[][]} */ ([]), over: /** @type {number | null} */ (null), n: 0 });
/** one frame: its real length (ms) and the clock (ms); true once the p95 of the window has been over the threshold for afterS seconds */
export function monitorFrame(m, frameMs, now, S = LOOK.QUALITY.stepDown) {
  if (frameMs > S.ignoreMs) return false;                       // a hitch (a level build, a tab that was hidden), not the steady state
  m.samples.push([now, frameMs]);
  while (m.samples.length && now - m.samples[0][0] > S.windowS * 1000) m.samples.shift();
  if (++m.n % 10 !== 0 || m.samples.length < S.minFrames) return false;
  const ms = m.samples.map(s => s[1]).sort((a, b) => a - b), p95 = ms[Math.floor(0.95 * ms.length)];
  // SPEC-095: a game that keeps missing frames flips between fast and slow ones (60 ↔ 30 fps): a low p95, but a share of each.
  // A steady 30 fps (30 Hz, Energy Saver) is a capped device, not a slow one: it has no fast frames, so it is not over.
  const slow = ms.filter(x => x > S.slowMs).length / ms.length, flips = slow > S.slowShare && 1 - slow > S.slowShare;
  if (p95 <= S.p95Ms && !flips) { m.over = null; return false; }
  if (m.over === null) m.over = now;
  if (now - m.over >= S.afterS * 1000) { m.over = null; m.samples.length = 0; return true; }
  return false;
}
