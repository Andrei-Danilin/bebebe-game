// SPEC-040 (RR-43, D-17): which quality tier the game draws with, and when it changes.
//  - Start: a pinned tier (tests: window.__bbQuality) or the grown-ups' choice from the save is used as it is; otherwise (auto) a short probe (the home scene drawn a few
//    times at the high tier, the GPU waited for) picks it by the median ms per frame (LOOK.QUALITY.probe: ≤ 10 ms high, else medium; auto never starts at low). A medium start is probed
//    once more after the first idle second on the home screen and the better of the two wins (__bb.quality: probeMs, probeMs2). What the start picks — the MSAA and the decor — waits
//    for the first level build: no second renderer and no second map at the start.
//  - Play: in auto mode a p95 of the frame times above p95Ms (D-17) over windowS seconds, for afterS seconds, drops one tier (a pause, a menu, a level just built or a hidden tab do not count); never up
//    during a run. The shadow map and the pixel ratio change at once; the MSAA and the decor at the next level build or pause.
//  - A touch device is never probed: auto starts at LOOK.QUALITY.touchStart (SPEC-097), no retry, no note; the note (once per session, SPEC-075) comes only below that tier.
//  - SPEC-123: a touch device remembers a step down: the next LOOK.QUALITY.retryStarts starts begin at that tier, then touchStart is tried again.
//  - The Settings screen and the grown-ups page: Auto / High / Medium / Low (setQualityMode), saved and applied at once.
// Client module.

import { LOOK } from "./look.js";
import { watchGl } from "./lifecycle.js";
import { MODES, monitorFrame, newMonitor, noteStepDown, pickTier, lowerTier, Q, setMode, setProbe, setProbe2, setTier, simplified, startTier } from "./quality.js";
import { qualityAutoField, qualityChoice, setQualityAutoField, setQualityChoice } from "./save.js";
import { CSS_H, CSS_W, isTouch } from "./screen.js";
import { camera, renderer, scene } from "./three/setup.js";
import { applyPendingTier, applyTier3D, setCanvasHook } from "./three/tier.js";

const monitor = newMonitor();
let lastMode = "";
let noteDone = false;   // the quality note: shown this session already (the player left the home screen while it was drawn, or chose a tier by hand)
let noteDrawn = false;  // the home screen drew the note in the frame(s) since the home screen was entered (a phone shows one note: the new version's, ui/home.js, may hide this one)
/** @type {string | null} */ let remembered = null;   // the tier this start takes from an earlier step down (a touch device in auto)
/** @type {number | null} */ let retryIdleS = null;   // seconds of the home screen since the start, while the one retry of the start probe is waiting; null: none waits

const today = () => Math.floor(Date.now() / 86_400_000);   // whole days since the epoch
// an earlier step down holds for retryDays, then the device's own start tier is tried again, so one hot day does not pin a good phone for ever; a day ahead of
// the clock (it was set back) is forgotten too. A start that keeps it writes nothing
function useRemembered() {
  const r = qualityAutoField();
  if (!r) return null;
  const age = today() - r.day;
  if (age >= 0 && age < LOOK.QUALITY.retryDays) return r.tier;
  setQualityAutoField(null);
  return null;
}
// before the renderer exists (main.js, after the save is read): the tier the renderer is made with — MSAA is part of it
export function earlyQuality() {
  const pin = typeof window !== "undefined" ? window.__bbQuality : null;
  const m = MODES.includes(pin) ? pin : (MODES.includes(qualityChoice()) ? qualityChoice() : "auto");
  setMode(m, MODES.includes(pin));
  remembered = m === "auto" && isTouch && !Q.pinned ? useRemembered() : null;
  setTier(m === "auto" ? remembered ?? "high" : m);
}
// the start probe: ms per frame of the home scene at the high tier (median after the shader-compiling frames), the GPU waited for
function probe(second) {
  const w = typeof window === "undefined" ? {} : window, fake = second && Number.isFinite(w.__bbProbeMs2) ? w.__bbProbeMs2 : w.__bbProbeMs;   // (the tests give the probe's answer, and the retry's: the tier does not depend on the machine)
  if (Number.isFinite(fake)) return fake;
  const P = LOOK.QUALITY.probe, gl = renderer.getContext(), px = new Uint8Array(4), ms = [], t0 = performance.now();
  renderer.setViewport(0, 0, CSS_W, CSS_H);
  for (let i = 0; i < P.frames && performance.now() - t0 < P.maxMs; i++) {
    const a = performance.now();
    renderer.render(scene, camera);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    ms.push(performance.now() - a);
  }
  const rest = ms.slice(P.skip).sort((x, y) => x - y);
  return rest.length ? rest[rest.length >> 1] : (performance.now() - t0) / Math.max(1, ms.length);   // too slow to get past the compiling frames: the average of what ran
}
// defer: the game picks by itself (the start): leave the MSAA and the decor for the first level build; second: the retry, the better of the two probes wins
function pick(defer, second = false) {
  if (Q.tier !== "high") applyTier3D("high");           // the probe draws at the high tier, whatever tier the game was in (the retry comes before the first level build: the decor is not applied yet, nothing is rebuilt twice)
  const ms = Math.round(probe(second) * 10) / 10;
  if (second) setProbe2(ms); else setProbe(ms, Q.tier);
  applyTier3D(pickTier(Math.min(ms, Q.probeMs ?? ms)), defer);
}
// called once by main.js, after the first scene is built
export function initQuality() {
  setCanvasHook(watchGl);
  if (Q.mode !== "auto") { applyTier3D(Q.mode); return; }   // a pinned or chosen tier (the renderer already has its MSAA; the rest is applied)
  autoStart(true);
}
// the game picks the tier by itself (the start; "Auto" chosen again: defer false): a touch device is never probed (SPEC-097: no measuring of the shader compiling, no retry, no note), the others probe
function autoStart(defer) {
  if (isTouch) { applyTier3D(remembered ?? startTier(true), defer); return; }
  pick(defer);
  if (defer) retryIdleS = Q.tier === "high" ? null : 0;   // a medium start gets one more probe on the idle home screen
}
// the grown-ups page, the tests: a choice (saved unless the tests pinned a tier), applied at once; auto probes again
export function setQualityMode(m) {
  if (!MODES.includes(m)) return;
  setMode(m);
  if (!Q.pinned) setQualityChoice(m);
  remembered = null;
  retryIdleS = null;                                   // a choice by hand, or a re-pick, is never overridden by the start's retry
  noteDone = true;                                     // ... and the player who chose is not told about the picture
  if (m === "auto") autoStart(false); else applyTier3D(m);
  monitor.samples.length = 0; monitor.over = null;
}
// the first idle second on the home screen (a hitch does not count) → the start's one retry
function retryProbe(realS, mode) {
  if (mode !== "home" || realS * 1000 > LOOK.QUALITY.probe.retryHitchMs) return;   // (realS is never negative: main.js clamps the first frame's rAF stamp, which is earlier than the start's clock)
  retryIdleS = (retryIdleS ?? 0) + realS;
  if (retryIdleS < (Number.isFinite(window.__bbRetryIdleS) ? window.__bbRetryIdleS : LOOK.QUALITY.probe.retryIdleS)) return;   // (the tests may hold the retry back: __bbRetryIdleS)
  retryIdleS = null;
  if (Q.mode === "auto" && !Q.steps) pick(true, true);   // (a step-down in play came first: it stands)
}
// one tier down in play; a touch device keeps it for its next starts
function stepDown() {
  noteStepDown();
  applyTier3D(lowerTier(Q.tier), true);
  if (isTouch && !Q.pinned) setQualityAutoField({ tier: Q.tier, day: today() });
}
// once a frame (main.js): the step-down rule
export function qualityFrame(realS, mode, nowMs) {
  if (mode !== lastMode) {
    if (lastMode === "home" && noteDrawn) noteDone = true;   // the home screen was left while the note was drawn: it has been shown (a note that was hidden waits)
    lastMode = mode; noteDrawn = false; monitor.samples.length = 0; monitor.over = null;
  }
  if (retryIdleS !== null) retryProbe(realS, mode);
  if (mode === "pause" && Q.pending) applyPendingTier(true);   // the MSAA and the decor of a step down: now that no frame of play is lost
  if (Q.mode !== "auto" || mode !== "play" || Q.tier === "low") return;
  if (monitorFrame(monitor, realS * 1000, nowMs)) stepDown();
}
/** the home screen shows the note "Picture simplified for smooth play · Change": auto runs below the device's start tier (high on a computer, touchStart on a touch device: SPEC-097; and the start's retry may not bring high any more), once per session */
const qualitySimplified = () => simplified(Q.mode, Q.tier, isTouch);
export const qualityNoteOn = () => !noteDone && retryIdleS === null && qualitySimplified();
/** ui/home.js: the note was drawn this frame */
export const qualityNoteDrawn = () => { noteDrawn = true; };
/** the tests: the note may show again (a new session) */
export const resetQualityNote = () => { noteDone = false; };
export const qualityInfo = () => ({ tier: Q.tier, mode: Q.mode, probeMs: Q.probeMs, probeMs2: Q.probeMs2, probeTier: Q.probeTier, steps: Q.steps, pending: Q.pending, retryDue: retryIdleS !== null, simplified: qualitySimplified() });
