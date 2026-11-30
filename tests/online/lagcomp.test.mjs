// SPEC-062 AC 6 / 8a / 8b (no browser): the hug and the push on a 150 ms connection, on a virtual clock — the Room's game (Dad driven by a script, the kid's input queue, Dad's history and the
// rewound check of sim.js lagCompensate), a network delay both ways, and the client (the predicted hero, interp.js's drawn Dad with its lead, predicted.js's hug touch).
// The kid steers by what he SEES: toward the Dad that is drawn. A try counts as a hug "in time" when the Room hugs no later than a few steps after it could have known of the kid's step that touched
// Dad's back on his screen (the Room plays his step n at the tick execTick[n]: the network delay plus his input queue); a push "on his screen out of reach" is one that lands while the drawn Dad
// is nowhere within reach of the kid. The numbers of each setting are printed (the final report of SPEC-062 shows them before and after).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/index.js";
import { bigLead, interp, pushSnapshot, resetInterp, sample } from "../../src/client/online/interp.js";
import { run } from "./lab.mjs";

const SPEEDS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 0.45, 0.65];
const hugTries = (lagMs, mode, opts = {}) => SPEEDS.map((v, i) => run({ lagMs, mode, dadSpeed: v, ...(i % 3 === 1 ? { turnAt: 1.0 + 0.1 * i, bend: i % 2 ? 0.9 : -0.9 } : i % 3 === 2 ? { turnAt: 1.0 + 0.1 * i, bend: null } : {}), ...opts }));
const rate = tries => { const valid = tries.filter(t => t.touch); return { valid: valid.length, ok: valid.filter(t => t.inTime).length, pushes: tries.filter(t => t.pushed).length }; };

test("AC 6: a kid who runs into Dad's back on his screen gets the hug in at least 9 of 10 tries on a 150 ms ping (?lag=75 each way) — and what it was before the fix", tc => {
  const rows = [];
  // ?lag is per direction: "150 ms ping" = ?lag=75, "300 ms ping" = ?lag=150. Rows: before (as master: no rewind, no adaptive queue), each part of the fix alone, the fix
  for (const lagMs of [75, 150]) {
    for (const [name, mode, adapt] of [["before (as master)", "none", false], ["adaptive queue only", "none", true], ["rewind × half a round trip (the spec's first formula) + adaptive queue", 0.5, true], ["the fix: rewind × the round trip + adaptive queue", CFG.ONLINE.REWIND_RTT_SHARE, true]]) {
      const r = rate(hugTries(lagMs, mode, { adapt })), b = rate(hugTries(lagMs, mode, { adapt, backlog: 7 }));
      rows.push({ lagMs, name, ok: r.ok, valid: r.valid, bOk: b.ok, bValid: b.valid });
      tc.diagnostic(`ping ${2 * lagMs} ms (?lag=${lagMs} each way): ${name}: hug in time ${r.ok}/${r.valid} (pushes ${r.pushes}); after a 7-step hitch of the client's ${b.ok}/${b.valid}`);
    }
  }
  const fix = rows.filter(r => r.name.startsWith("the fix")), before = rows.filter(r => r.name.startsWith("before"));
  const at150 = fix.find(r => r.lagMs === 75), was150 = before.find(r => r.lagMs === 75);
  assert.ok(at150.valid >= 8, `${at150.valid} tries touched Dad's back on the screen`);
  assert.ok(at150.ok >= Math.ceil(0.9 * at150.valid), `150 ms ping (?lag=75 each way): ${at150.ok} of ${at150.valid} hugs in time`);
  assert.ok(at150.bOk >= Math.ceil(0.9 * at150.bValid), `150 ms ping after a 7-step hitch of the client's: ${at150.bOk} of ${at150.bValid}`);
  assert.ok(at150.ok > was150.ok, `the fix helps: ${at150.ok} against ${was150.ok} before`);
  // a 300 ms ping is beyond the 250 ms cap of the rewind (BACKLOG): reported, not promised
  const at300 = fix.find(r => r.lagMs === 150);
  tc.diagnostic(`300 ms ping (?lag=150 each way): ${at300.ok}/${at300.valid} with the fix (the rewind is capped at ${CFG.ONLINE.REWIND_CAP_MS} ms)`);
});

test("AC 8a: a kid who runs away from the Dad he sees, out of his reach on his screen, is not pushed — and without the fix he was", tc => {
  const rule = (lagMs, mode) => Array.from({ length: 10 }, (_, i) => run({ lagMs, mode, dadSpeed: 1, kidRule: 45 + 2 * i, start: { kid: [400, 320], dad: [180 + 10 * i, 320] }, seconds: 3 }));
  let pushedWithout = 0, pushedWith = 0;
  for (const lagMs of [75, 150]) {
    const off = rule(lagMs, "none"), on = rule(lagMs, CFG.ONLINE.REWIND_RTT_SHARE);
    const screenSafe = tries => tries.filter(r => r.minScreen > 33 + 4);   // the drawn Dad never within reach on his screen
    pushedWithout += screenSafe(off).filter(r => r.pushed).length; pushedWith += screenSafe(on).filter(r => r.pushed).length;
    tc.diagnostic(`lag ${lagMs} each way: pushed with Dad out of reach on his screen — without the fix ${screenSafe(off).filter(r => r.pushed).length}/${screenSafe(off).length}, with it ${screenSafe(on).filter(r => r.pushed).length}/${screenSafe(on).length}`);
  }
  assert.equal(pushedWith, 0, "with the fix nobody is pushed out of reach");
  assert.ok(pushedWithout > 0, "(without the fix the lab does produce such pushes: the test can fail)");
});

test("AC 8b: Dad running straight is drawn about BIG_LEAD_MS ahead of the plain interpolation; a stunned or sliding Dad, a fast turn and a change of speed get no lead", () => {
  resetInterp();
  const snap = (tick, x, d = 0, extra = {}) => ({ tick, littles: [], big: { x, y: 100, d, w: 0, stun: 0, slip: 0, ...extra } });
  const v = 120;                                                          // px/s, a snapshot every 50 ms
  for (let i = 0; i < 12; i++) pushSnapshot(snap(i * 3, 100 + v * i * 0.05), 1000 + i * 50);
  const s = sample(1000 + 11 * 50);
  const L = bigLead(s, { stun: 0, slip: 0 });
  assert.ok(Math.abs(L.x - v * CFG.ONLINE.BIG_LEAD_MS / 1000) < 1e-6, `${L.x} px ahead: ${v} px/s × ${CFG.ONLINE.BIG_LEAD_MS} ms`);
  assert.equal(L.y, 0);
  assert.deepEqual(bigLead(s, { stun: 1, slip: 0 }), { x: 0, y: 0 }, "stunned: none");
  assert.deepEqual(bigLead(s, { stun: 0, slip: 0.5 }), { x: 0, y: 0 }, "sliding: none");
  const fresh = (mk) => { resetInterp(); for (let i = 0; i < 12; i++) pushSnapshot(mk(i), 1000 + i * 50); return sample(1000 + 11 * 50); };
  const turning = fresh(i => snap(i * 3, 100 + v * i * 0.05, i * 0.4));   // 8 rad/s
  assert.deepEqual(bigLead(turning, { stun: 0, slip: 0 }), { x: 0, y: 0 }, "turning faster than BIG_LEAD_MAX_TURN: none");
  const calm = fresh(i => snap(i * 3, 100 + v * i * 0.05, i * 0.05));    // 1 rad/s: a lead
  assert.ok(bigLead(calm, { stun: 0, slip: 0 }).x > 0);
  const starting = fresh(i => snap(i * 3, i < 10 ? 100 : 100 + v * (i - 10) * 0.05, 0));   // stood, now sets off: the speed of the last two snapshots differs
  assert.deepEqual(bigLead(starting, { stun: 0, slip: 0 }), { x: 0, y: 0 }, "speed changed by more than half: none");
  // a jump between two snapshots (Dad sent home, a restart) is no velocity: the lead never passes what Dad can run in BIG_LEAD_MS
  const J = bigLead(fresh(i => snap(i * 3, 100 + 400 * i * 0.05, 0)), { stun: 0, slip: 0 });
  assert.ok(J.x > 0 && J.x <= CFG.BIG_CHASE_MAX * CFG.ONLINE.BIG_LEAD_MS / 1000 + 1e-9, `a very fast Dad is led by at most ${(CFG.BIG_CHASE_MAX * CFG.ONLINE.BIG_LEAD_MS / 1000).toFixed(2)} px: ${J.x}`);
  resetInterp();
  pushSnapshot(snap(0, 100), 1000);
  assert.deepEqual(bigLead(sample(1000), { stun: 0, slip: 0 }), { x: 0, y: 0 }, "one snapshot only: none");
  void interp;
});

// AC 7 (the bar, deterministic): the adaptive input queue of a kid keeps starved steps at 2 % or less and his queue near its target, in both settings of the lag lab (lag 75 = a 150 ms ping; lag 75 with
// jitter 40) — also after a hitch of the client's at the start (7 steps in one frame, what the browser lab showed), where the queue without it keeps a backlog of about 7 steps for good
test("AC 7: starved steps ≤ 2 % with the adaptive queue, and its queue near the target, in the lag lab (lag 75; lag 75 + jitter 40), with and without a hitch at the start; without it the hitch stays as a backlog", tc => {
  const o = CFG.ONLINE;
  for (const [name, jitterMs] of [["lag 75", 0], ["lag 75 + jitter 40", 40]]) {
    for (const backlog of [0, 7]) {
      const on = run({ lagMs: 75, mode: o.REWIND_RTT_SHARE, jitterMs, backlog, adapt: true, seconds: 10, dadSpeed: 0.5 });
      const off = run({ lagMs: 75, mode: o.REWIND_RTT_SHARE, jitterMs, backlog, adapt: false, seconds: 10, dadSpeed: 0.5 });
      tc.diagnostic(`${name}, hitch ${backlog}: queue on — starved ${on.starvedPct.toFixed(2)} %, queue mean ${on.queueMean.toFixed(2)}; off — starved ${off.starvedPct.toFixed(2)} %, queue mean ${off.queueMean.toFixed(2)}`);
      assert.ok(on.starvedPct <= 2, `${name}, hitch ${backlog}: starved ${on.starvedPct.toFixed(2)} % with the adaptive queue`);
      assert.ok(on.queueMean <= o.QUEUE_MAX + o.CATCHUP_SLACK, `${name}, hitch ${backlog}: queue mean ${on.queueMean.toFixed(2)} (at most ${o.QUEUE_MAX + o.CATCHUP_SLACK})`);
      if (backlog) assert.ok(on.queueMean < off.queueMean - 2, `${name}: the hitch stays as a backlog without the queue (${off.queueMean.toFixed(2)}) and is played down with it (${on.queueMean.toFixed(2)})`);
    }
  }
});

// AC 7 on a client that is not smooth: a phone drawing 15 frames a second takes its steps four at a time, and a stall of a quarter of a second brings a burst. What each row shows — and what it does NOT:
//  - 15 Hz bursts: starved ≤ 2 % with the queue on. It is the same with it off (0 % and 0.17 %): this row checks that a bursty client is not starved, it does not exercise the adaptive queue;
//  - a stall: its 250 ms (2.5 % of 10 s) are starved steps in both, whatever the Room does; the burst that follows stays as a backlog of about 11 steps without the queue and is played down to about 2
//    with it — this row does exercise it (the queue is the difference), starved steps are not;
//  - heavy jitter (120 ms): the price of a short queue — about 6 % starved against 0.3 % for a Room that keeps a longer queue (3.3 steps on average against 2.5). Reported, with a ceiling that fails on a
//    disaster, and the queue's own bounds (near its target, shorter than without). The target is clamped at QUEUE_MAX, as the spec says.
test("AC 7: bursty clients (15 frames a second: starved ≤ 2 %; a stall of 250 ms: the backlog is played down) and heavy jitter (a ceiling and the queue's bounds); the numbers of each row are reported", tc => {
  const o = CFG.ONLINE, base = { lagMs: 75, mode: o.REWIND_RTT_SHARE, seconds: 10, dadSpeed: 0.5 };
  const both = opts => ({ on: run({ ...base, ...opts, adapt: true }), off: run({ ...base, ...opts, adapt: false }) });
  const say = (name, r) => tc.diagnostic(`${name}: queue on — starved ${r.on.starvedPct.toFixed(2)} %, mean ${r.on.queueMean.toFixed(2)}; off — starved ${r.off.starvedPct.toFixed(2)} %, mean ${r.off.queueMean.toFixed(2)}`);
  for (const jitterMs of [0, 40]) {
    const r = both({ frameEvery: 4, jitterMs });
    say(`15 Hz bursts, jitter ${jitterMs}`, r);
    assert.ok(r.on.starvedPct <= 2, `15 Hz bursts, jitter ${jitterMs}: starved ${r.on.starvedPct.toFixed(2)} % with the queue on`);
    assert.ok(r.on.queueMean <= o.QUEUE_MAX + o.CATCHUP_SLACK);
  }
  const stall = both({ frameEvery: 4, stallAt: 4, jitterMs: 40 });
  say("15 Hz bursts with a stall of 250 ms, jitter 40", stall);
  const own = 100 * Math.round(0.25 / CFG.STEP) / (base.seconds * 60);   // the stall's own starved steps: nothing the Room can do about them
  assert.ok(stall.on.starvedPct <= own + 1, `a stall starves its own ${own.toFixed(1)} % and the queue adds at most one point: ${stall.on.starvedPct.toFixed(2)} %`);
  assert.ok(stall.on.starvedPct <= stall.off.starvedPct + 0.5, "and no more than the Room without the queue");
  assert.ok(stall.on.queueMean < stall.off.queueMean - 3, `the burst after the stall stays as a backlog without the queue (${stall.off.queueMean.toFixed(2)}) and is played down with it (${stall.on.queueMean.toFixed(2)})`);
  const heavy = both({ jitterMs: 120 });
  say("jitter 120", heavy);
  assert.ok(heavy.on.starvedPct <= 8, `heavy jitter: starved ${heavy.on.starvedPct.toFixed(2)} % with the queue on (a ceiling, not the bar: 5.8 measured)`);
  assert.ok(heavy.on.queueMean <= o.QUEUE_MAX + o.CATCHUP_SLACK, `heavy jitter: the queue stays near its target (mean ${heavy.on.queueMean.toFixed(2)})`);
  assert.ok(heavy.on.queueMean < heavy.off.queueMean, `and is shorter than without the queue (${heavy.off.queueMean.toFixed(2)})`);
});
