// SPEC-034 AC 1 / 2: one game step everywhere. CFG.STEP is 1/60 s; the headless core, simRun, the autopilot, the balance runs and the
// bench take it from there (no second step number: CFG.BALANCE.SIM_DT is gone); the accumulator of live play (frameSteps) is pure.
// Plain Node.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CFG, frameSteps, mulberry32, newFrameLock } from "../../src/core/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const files = d => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap(e =>
  e.isDirectory() ? files(path.join(d, e.name)) : e.name.endsWith(".js") || e.name.endsWith(".mjs") ? [path.join(d, e.name)] : []);

test("the step numbers", () => {
  assert.equal(CFG.STEP, 1 / 60);
  assert.equal(CFG.MAX_FRAME, 0.25);
  assert.equal(CFG.MAX_STEPS, 8);
});

test("no other game-step dt: SIM_DT is gone and no 1/30 is a step in src/ and scripts/", () => {
  const gone = ["SIM", "DT"].join("_");   // built, not written out: the scan below skips this file anyway, but a grep for the old name stays clean
  const bad = [];
  for (const f of [...files("src"), ...files("scripts"), ...files("tests/core")]) {
    if (f.endsWith("step.test.mjs")) continue;
    const text = fs.readFileSync(path.join(ROOT, f), "utf8");
    if (text.includes(gone)) bad.push(`${f}: ${gone}`);
    if (/\b1\s*\/\s*30\b|0\.0333/.test(text)) bad.push(`${f}: 1/30`);
  }
  assert.equal(CFG.BALANCE[gone], undefined);
  assert.deepEqual(bad, []);
});

test("frameSteps: the accumulator", () => {
  const S = CFG.STEP;
  // 60 Hz: one step a frame; 30 Hz: two; 120 Hz: one every other frame; 20 Hz: three
  assert.deepEqual(frameSteps(0, 1 / 60), { n: 1, acc: 0 });
  assert.deepEqual(frameSteps(0, 1 / 30), { n: 2, acc: 0 });
  assert.equal(frameSteps(0, 0.05).n, 3);
  let a = 0, total = 0;
  for (let i = 0; i < 240; i++) { const r = frameSteps(a, 1 / 120); a = r.acc; total += r.n; }   // 2 s
  assert.equal(total, 120);
  for (let i = 0, t2 = 0; i < 2880; i++) { const r = frameSteps(i ? a : 0, 1 / 144); a = r.acc; t2 += r.n; if (i === 2879) assert.equal(t2, 1200, "20 s at 144 Hz = 1200 steps"); }
  // the remainder stays, below one step
  const r = frameSteps(0, 1.5 * S);
  assert.equal(r.n, 1);
  assert.ok(Math.abs(r.acc - 0.5 * S) < 1e-12);
  // a long frame counts as MAX_FRAME, at most MAX_STEPS steps run, the rest is dropped (acc stays below a step)
  assert.deepEqual(frameSteps(0, 0.25).n, CFG.MAX_STEPS);
  assert.equal(frameSteps(0, 30).n, CFG.MAX_STEPS);
  assert.ok(frameSteps(0, 30).acc < S);
  // nothing negative or odd in: no steps
  assert.deepEqual(frameSteps(0, -1), { n: 0, acc: 0 });
  assert.deepEqual(frameSteps(0, 0), { n: 0, acc: 0 });
});

// SPEC-034 review: rAF timestamps are rounded (~0.1 ms) and jitter, so a game that starts with an empty accumulator and gets ~1/60 s
// frames sits right on the step boundary and the remainder flips: frames with 0 steps and frames with 2 (the hero stalls and jumps).
// A new game starts the accumulator at CFG.STEP_PHASE × CFG.STEP, away from the boundary at 60 Hz (and at the half step of 120 Hz).
function simulate(hz, frames, start) {
  const rnd = mulberry32(34), stamp = t => Math.round(t * 10000) / 10000;   // timestamps in whole 0.1 ms
  const out = []; let acc = start, prev = 0;
  for (let i = 1; i <= frames; i++) {
    const ts = stamp(i / hz + (rnd() * 2 - 1) * 0.0001);                    // ±0.1 ms jitter
    const r = frameSteps(acc, ts - prev); acc = r.acc; prev = ts; out.push(r.n);
  }
  return out;
}
test("a new game's accumulator phase keeps 60 and 120 Hz smooth under timestamp jitter", () => {
  assert.ok(CFG.STEP_PHASE > 0 && CFG.STEP_PHASE < 1, "CFG.STEP_PHASE is a fraction of a step");
  const start = CFG.STEP_PHASE * CFG.STEP;
  const f60 = simulate(60, 600, start);
  assert.equal(f60.filter(n => n !== 1).length, 0, "60 Hz: every frame takes exactly one step");
  const f120 = simulate(120, 1200, start);
  assert.ok(f120.every(n => n <= 1), "120 Hz: never two steps in a frame");
  assert.equal(f120.some((n, i) => n === 0 && f120[i - 1] === 0), false, "120 Hz: never two empty frames in a row");
  assert.ok(Math.abs(f120.reduce((a, b) => a + b, 0) - 600) <= 1, "120 Hz: 10 s are 600 steps");
  // without the phase (an empty accumulator) the same frames stall and jump: why the phase exists
  assert.ok(simulate(60, 600, 0).filter(n => n !== 1).length > 20);
});

// SPEC-049 AC 3: a real panel is not exactly 60 Hz. 59.94 Hz drifts the remainder across the step boundary every ~13 s and the jitter of
// the timestamps (here ±0.5 ms, rounded to 0.1 ms) flips the frames there between 0 and 2 steps (43 / 34 such frames in 120 s before the lock).
function panel(hz, seconds, lock, jitter = 0.0005, seed = 49) {
  const rnd = mulberry32(seed), stamp = t => Math.round(t * 10000) / 10000;
  const frames = Math.round(seconds * hz), out = []; let acc = CFG.STEP_PHASE * CFG.STEP, prev = 0;
  for (let i = 1; i <= frames; i++) {
    const ts = stamp(i / hz + (rnd() * 2 - 1) * jitter);
    const r = frameSteps(acc, ts - prev, lock); acc = r.acc; prev = ts; out.push(r.n);
  }
  return out;
}
test("59.94 and 60.05 Hz panels with ±0.5 ms jitter: at most 2 frames in 120 s with 0 or 2 steps (the frame lock)", () => {
  assert.ok(CFG.SNAP_TOL > 0 && CFG.SNAP_TOL < 0.01 && CFG.SNAP_RECHECK > 0 && CFG.SNAP_FRAME > 0 && CFG.SNAP_EMA > 0 && CFG.SNAP_EMA < 1);
  for (const hz of [59.94, 60.05, 60]) {
    const f = panel(hz, 120, newFrameLock());
    const odd = f.filter(n => n !== 1).length;
    assert.ok(odd <= 2, `${hz} Hz: ${odd} frames with 0 or 2 steps`);
    // game time keeps real time (the lock snaps to 60 Hz: at most 0.1 % off for these panels)
    const total = f.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total / 60 - 120) < 0.3, `${hz} Hz: ${total} steps in 120 s`);
  }
  // without the lock the same panels do stall (why it exists)
  assert.ok(panel(59.94, 120, null).filter(n => n !== 1).length > 10);
  assert.ok(panel(60.05, 120, null).filter(n => n !== 1).length > 10);
});
// SPEC-050 AC 8: the lock is checked against the running average every CFG.SNAP_RECHECK s and released when the average is out of SNAP_TOL: a panel 0.4 % off (59.76 Hz) may pass inside the tolerance on its way
// (the average starts from one frame) but must not stay locked — a locked 59.76 Hz screen would run its game 0.4 % slow (0.48 s in 120 s). Over 30 jitter seeds none holds the lock for the whole run.
test("a panel 0.4 % off a multiple (59.76, 119.52, 30.12 Hz) does not hold the frame lock: game time follows real time within 0.05 s in 120 s, whatever the jitter", () => {
  assert.equal(CFG.SNAP_RECHECK, 2);
  for (const hz of [59.76, 119.52, 30.12]) for (let seed = 1; seed <= 30; seed++) {
    const f = panel(hz, 120, newFrameLock(), 0.0005, seed), total = f.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total / 60 - 120) < 0.05, `${hz} Hz, seed ${seed}: ${(total / 60).toFixed(3)} s of game time in 120 s`);
  }
  // the lock itself: engaged on a 60 Hz run, it is released at the next check once the average has moved out of the tolerance
  const lock = newFrameLock(); let acc = 0;
  for (let i = 0; i < 300; i++) acc = frameSteps(acc, CFG.STEP, lock).acc;
  assert.ok(lock.on, "locked at 60 Hz");
  const slow = CFG.STEP * 1.004;   // the panel changes to 0.4 % slow frames
  let at = -1;
  for (let i = 0; i < 60 * 6 && at < 0; i++) { acc = frameSteps(acc, slow, lock).acc; if (!lock.on) at = i * slow; }
  assert.ok(at > 0 && at <= CFG.SNAP_RECHECK * 3 + 1, `released ${at} s after the change`);
});
// review fix: after a release the lock engages again only when the average has been under SNAP_TOL for a whole SNAP_RECHECK — a panel at the edge of the tolerance (here its offset swings 0.2 ± 0.2 % every 3 s,
// the average ± 0.08 % around SNAP_TOL) does not flip the lock on and off every other check
test("a panel at the edge of the tolerance does not flicker the lock: at most 2 changes in 120 s (engaged once, released once)", () => {
  const lock = newFrameLock(); let acc = 0, t = 0, changes = 0, was = false;
  for (let i = 0; i < 120 * 60; i++) {
    const swing = 0.002 + 0.002 * Math.sin(2 * Math.PI * t / 3);                       // the frame's offset from STEP, as a share
    const dt = CFG.STEP * (1 + swing);
    acc = frameSteps(acc, dt, lock).acc; t += dt;
    if (lock.on !== was) { changes++; was = lock.on; }
  }
  assert.ok(changes <= 2, `${changes} lock changes in 120 s`);
});
test("the frame lock leaves other screens alone: 144, 100 and 90 Hz keep their own time; a long frame is real time", () => {
  for (const hz of [144, 100, 90, 75]) {
    const f = panel(hz, 20, newFrameLock(), 0), total = f.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 20 * 60) <= 1, `${hz} Hz: ${total} steps in 20 s`);
  }
  // SPEC-049 review: screens just off a multiple (116 / 117 Hz are 3.5 / 2.6 % off 120, 59 / 61 Hz 1.7 / 1.6 % off 60) are not locked: game time stays within 0.2 % of real time
  for (const hz of [116, 117, 59, 61]) for (const jitter of [0, 0.0005]) {
    const f = panel(hz, 60, newFrameLock(), jitter), total = f.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(total - 60 * 60) <= 0.002 * 60 * 60, `${hz} Hz (jitter ${jitter}): ${total} steps in 60 s`);
  }
  // the lock starts with no average: 144, 130 and 65 Hz are never snapped — every frame gives the steps an unlocked run gives
  for (const hz of [144, 130, 65]) {
    const locked = panel(hz, 10, newFrameLock(), 0), plain = panel(hz, 10, null, 0);
    assert.deepEqual(locked, plain, `${hz} Hz: no frame is snapped`);
  }
  // 120 and 30 Hz lock to a multiple of STEP / 2 too
  const f120 = panel(120, 60, newFrameLock()), f30 = panel(30, 60, newFrameLock());
  assert.ok(f120.filter((n, i) => n > 1 || (n === 0 && f120[i - 1] === 0)).length <= 2, "120 Hz: one step every other frame");
  assert.ok(f30.filter(n => n !== 2).length <= 2, "30 Hz: two steps a frame");
  // a frame 3 ms late is real time: the lock does not swallow a hiccup
  const lock = newFrameLock(); let acc = 0;
  for (let i = 0; i < 200; i++) acc = frameSteps(acc, CFG.STEP, lock).acc;
  assert.ok(lock.on, "locked at 60 Hz");
  const r = frameSteps(acc, CFG.STEP + 0.003, lock);
  assert.ok(Math.abs(r.acc - 0.003) < 1e-9, "the late frame's 3 ms stay in the accumulator");
});

// SPEC-049 review: online play keeps real time — the Room steps by the clock, a snapped 59.94 Hz client would run ~0.1 % fast and its input queue would drift
test("online play never takes the frame lock", () => {
  const text = fs.readFileSync(path.join(ROOT, "src/client/online/play.js"), "utf8");
  const code = text.split(/\r?\n/).map(l => l.replace(/\/\/.*$/, "")).join(" ");   // (the comments may say frameLock)
  const calls = code.match(/frameSteps\([^)]*\)/g) || [];
  assert.equal(calls.length, 1, "one frameSteps call");
  assert.match(calls[0], /frameSteps\(ui\.acc, frameTime, null\)/, "no lock passed");
  assert.ok(!/frameLock/.test(code), "play.js does not touch ui.frameLock");
});
