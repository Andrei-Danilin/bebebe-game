// SPEC-040 AC 6 / 7 (RR-43, D-4, D-17): the quality tiers' numbers and rules, in plain Node — what each tier changes, which tier the start probe
// picks, which background decor a tier keeps, and the step-down rule driven with fake times (it runs on CI whatever the machine's speed).
import test from "node:test";
import assert from "node:assert/strict";
import { LOOK } from "../../src/client/look.js";
import { keepDecor, lowerTier, monitorFrame, newMonitor, pickTier, Q, simplified, startTier, TIERS, dprCap, shadowSize, tierOf } from "../../src/client/quality.js";

test("the three tiers: high is today's picture, medium and low cut what D-4 allows and keep the outlines and the hatching", () => {
  assert.deepEqual(TIERS, ["high", "medium", "low"]);
  const { high, medium, low } = LOOK.QUALITY;
  // high: the numbers the game had before the tiers (desktop pixel ratio ≤ 2, touch ≤ 1.5, MSAA, a 2048 PCF shadow map, the grain, all the decor)
  assert.deepEqual(high, { dprCap: { desktop: 2, touch: 1.5 }, msaa: true, shadow: { desktop: 2048, touch: 0 }, grain: true, decor: 1 });
  // medium: DPR cap 1.5, shadow map 1024, decor 75 %
  assert.equal(medium.dprCap, 1.5); assert.equal(medium.shadow.desktop, 1024); assert.equal(medium.decor, 0.75); assert.equal(medium.msaa, true);
  // low: DPR cap 1, no MSAA, no paper grain, a 512 shadow map (SPEC-069), half the decor
  assert.equal(low.dprCap, 1); assert.equal(low.msaa, false); assert.equal(low.grain, false); assert.equal(low.shadow.desktop, 512); assert.equal(low.decor, 0.5);
  for (const t of [high, medium, low]) assert.equal("shadowType" in t, false, "SPEC-069: one shadow type for every tier — a tier cannot change it");
  for (const t of [high, medium, low]) for (const k of ["outline", "hatch"]) assert.equal(k in t, false, "nothing in a tier switches the outlines or the hatching off");
  // each tier costs no more than the one above
  assert.ok(medium.shadow.desktop <= high.shadow.desktop && low.shadow.desktop <= medium.shadow.desktop && low.decor <= medium.decor && medium.decor <= high.decor);
  Q.tier = "high"; assert.equal(dprCap(false), 2); assert.equal(dprCap(true), 1.5);
  Q.tier = "medium"; assert.equal(dprCap(false), 1.5); assert.equal(dprCap(true), 1.5);
  Q.tier = "low"; assert.equal(dprCap(false), 1); assert.equal(dprCap(true), 1);
  // SPEC-095 AC 1: a touch device has no shadow map at any tier (the blob shadows take its place); the computer keeps the tier's map
  // all or nothing: touch is the same (0) at every tier, so the choice made once at the start is never undone by a tier
  assert.deepEqual([...new Set(TIERS.map(t => LOOK.QUALITY[t].shadow.touch))], [0], "shadow.touch is the same at every tier");
  for (const t of TIERS) { Q.tier = t; assert.equal(shadowSize(true), 0, `${t}: touch has no shadow map`); assert.equal(shadowSize(false), LOOK.QUALITY[t].shadow.desktop); }
  Q.tier = "high";
  assert.equal(tierOf("nope"), high, "an unknown name is high");
});

test("the start probe's milliseconds pick the tier: ≤ 10 ms high, else medium — never low (SPEC-075 AC 12)", () => {
  const P = LOOK.QUALITY.probe;
  assert.deepEqual([P.highMs, P.retryIdleS], [10, 1]);
  for (const [ms, tier] of [[0.5, "high"], [10, "high"], [10.1, "medium"], [22, "medium"], [22.1, "medium"], [150, "medium"]]) assert.equal(pickTier(ms), tier, `${ms} ms`);
  assert.equal(lowerTier("high"), "medium"); assert.equal(lowerTier("medium"), "low"); assert.equal(lowerTier("low"), "low", "nothing below low");
});

test("the decor a tier keeps: a share of it, spread evenly, the same on every call; high keeps all", () => {
  const N = 46;                                              // the map's background decor
  const kept = f => Array.from({ length: N }, (_, i) => keepDecor(i, f));
  assert.equal(kept(1).every(Boolean), true);
  const m = kept(LOOK.QUALITY.medium.decor), l = kept(LOOK.QUALITY.low.decor);
  assert.ok(Math.abs(m.filter(Boolean).length - 0.75 * N) <= 1, `medium keeps ${m.filter(Boolean).length} of ${N}`);
  assert.ok(Math.abs(l.filter(Boolean).length - 0.5 * N) <= 1, `low keeps ${l.filter(Boolean).length} of ${N}`);
  assert.deepEqual(kept(0.5), l, "deterministic");
  // spread: no run of three skipped in medium, no run of two skipped in low
  const run = a => { let r = 0, best = 0; for (const v of a) { r = v ? 0 : r + 1; best = Math.max(best, r); } return best; };
  assert.ok(run(m) <= 1 && run(l) <= 1);
});

// ---- the step-down rule: p95 of the last 3 s over 45 ms for 5 s → one tier down; never up ----
const S = LOOK.QUALITY.stepDown;
function feed(m, from, secs, frameMs, spikeEvery = 0, spikeMs = 0) {
  let t = from, fired = 0;
  for (let i = 0, n = Math.round((secs * 1000) / frameMs); i < n; i++) {
    t += frameMs;
    if (monitorFrame(m, spikeEvery && i % spikeEvery === 0 ? spikeMs : frameMs, t)) fired++;
  }
  return { t, fired };
}
test("step-down: steady 16.7 ms frames never step down; a p95 over 45 ms for 5 s does, once", () => {
  assert.deepEqual([S.p95Ms, S.afterS], [45, 5]);
  let m = newMonitor();
  assert.equal(feed(m, 0, 60, 16.7).fired, 0, "60 fps for a minute");
  m = newMonitor();
  const slow = feed(m, 0, 4.5, 60);                         // 60 ms frames for 4.5 s: not 5 s yet
  assert.equal(slow.fired, 0);
  const more = feed(m, slow.t, 2.5, 60);                    // … 7 s in all (the window needs ~1.2 s to fill, then 5 s over)
  assert.equal(more.fired, 1, "one step down");
  // after it the window starts again: another 5 s of slow frames is needed
  const again = feed(m, more.t, 4, 60);
  assert.equal(again.fired, 0);
  assert.equal(feed(m, again.t, 4, 60).fired, 1);
});
test("step-down: the p95 is what counts — a few spikes do not, a recovery resets the 5 s", () => {
  let m = newMonitor();
  assert.equal(feed(m, 0, 30, 16.7, 40, 120).fired, 0, "one 120 ms frame in 40 (2.5 %): the p95 stays low");
  m = newMonitor();
  const a = feed(m, 0, 4, 80);
  const calm = feed(m, a.t, 4, 16.7);                        // back under the threshold: the clock of "over" stops
  assert.equal(feed(m, calm.t, 4, 80).fired, 0, "4 s over, 4 s calm, 4 s over: never 5 in a row");
});
test("step-down: a hitch (a level build, a hidden tab: a frame over 500 ms) is not counted", () => {
  const m = newMonitor();
  let t = 0, fired = 0;
  for (let i = 0; i < 600; i++) { t += 16.7; if (monitorFrame(m, 16.7, t)) fired++; if (i % 100 === 99) { t += 3000; if (monitorFrame(m, 3000, t)) fired++; } }
  assert.equal(fired, 0);
});
test("there is no step up: the monitor only ever answers 'one tier down'", () => {
  const m = newMonitor();
  assert.equal(typeof monitorFrame(m, 5, 10), "boolean");
  assert.equal(lowerTier("low"), "low");
});

// SPEC-095 AC 4: a game that keeps missing frames steps down although its p95 stays under 45 ms
test("step-down: frames flipping between 16.7 and 33.4 ms (a phone at 60 / 30 fps) step down, steady 16.7 ms frames do not", () => {
  assert.deepEqual([S.slowMs, S.slowShare], [25, 0.25]);
  // alternating 16.7 / 33.4 ms: the p95 is 33.4 (under 45), half the frames are slow
  const alt = (m, from, secs) => { let t = from, fired = 0; for (let i = 0, n = Math.round(secs * 1000 / 25); i < n; i++) { const ms = i % 2 ? 33.4 : 16.7; t += ms; if (monitorFrame(m, ms, t)) fired++; } return { t, fired }; };
  let m = newMonitor();
  assert.equal(alt(m, 0, 4).fired, 0, "4 s: not 5 s over yet");
  assert.equal(alt(newMonitor(), 0, 9).fired, 1, "9 s of it: one step down");
  assert.equal(feed(newMonitor(), 0, 60, 16.7).fired, 0, "a steady 16.7 ms: never");
  // a few dropped frames are not 'keeps dropping': one slow frame in 8 (12 %) does nothing
  m = newMonitor(); let t = 0, fired = 0;
  for (let i = 0; i < 4000; i++) { const ms = i % 8 === 7 ? 33.4 : 16.7; t += ms; if (monitorFrame(m, ms, t)) fired++; }
  assert.equal(fired, 0, "12 % slow frames: no step down");
  // a steady 30 fps is a capped device (30 Hz, Low Power, Energy Saver), not a slow one: no step down (the p95 rule still catches 46 ms and more)
  assert.equal(feed(newMonitor(), 0, 9, 33.4).fired, 0, "steady 33 ms does not step down");
  assert.equal(feed(newMonitor(), 0, 9, 50).fired, 1, "steady 50 ms is slow: the p95 rule");
  // a recovery resets the clock like for the p95
  m = newMonitor();
  const a = alt(m, 0, 4), calm = feed(m, a.t, 4, 16.7);
  assert.equal(alt(m, calm.t, 4).fired, 0, "4 s slow, 4 s calm, 4 s slow: never 5 in a row");
});

test("SPEC-097 AC 13 / 14: a touch device starts auto at touchStart — high and medium differ there only in the decor — and a computer at high; the picture is \"simplified\" only below the device's own start tier", () => {
  assert.equal(LOOK.QUALITY.touchStart, "medium");
  assert.equal(startTier(true), "medium");
  assert.equal(startTier(false), "high");
  const { high, medium } = LOOK.QUALITY, touch = v => (typeof v === "number" ? v : v.touch);
  assert.deepEqual([touch(high.dprCap), touch(high.shadow), high.msaa, high.grain], [touch(medium.dprCap), touch(medium.shadow), medium.msaa, medium.grain], "on a touch device the two tiers draw the same but the decor");
  assert.ok(high.decor > medium.decor);
  for (const [mode, tier, touchDevice, want] of [["auto", "medium", true, false], ["auto", "high", true, false], ["auto", "low", true, true], ["auto", "medium", false, true], ["auto", "high", false, false], ["auto", "low", false, true], ["medium", "medium", false, false], ["low", "low", true, false]]) {
    assert.equal(simplified(mode, tier, touchDevice), want, `${mode} ${tier} touch=${touchDevice}`);
  }
});
