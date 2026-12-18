// SPEC-096 (no browser): smooth online play at a long ping on a jumpy network. The Room's input reserve (AC 1), the client's adaptive picture delay with its extrapolation (AC 2), the softer
// corrections and the camera (AC 3), the hug on a 340 ms ping (AC 4) and the network panel's two new numbers (AC 5), all on a virtual clock. The link model is lab.mjs makeLink: a delay with jitter,
// message order kept, and stalls that release a burst. The numbers of each row are printed (the final report of SPEC-096 shows them before and after).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame } from "../../src/core/index.js";
import { InputQueue, calmWorld, feedInput, makeGame, stepGame } from "../../online/src/sim.js";
import { bigLead, easePos, interp, pushSnapshot, resetInterp, sample, samplePos } from "../../src/client/online/interp.js";
import { predictor, reconcile, resetPredict, shownPosition } from "../../src/client/online/predict.js";
import { netLine, netStats, readNetStats, resetNetStats, statsSnapshot } from "../../src/client/online/netstats.js";
import { makeLink, run } from "./lab.mjs";

const o = CFG.ONLINE, DT = CFG.STEP, MS = DT * 1000;
const human = () => ({ name: null, look: null, gear: null, entitlement: "full", joined: 1, tokenHash: "h0", awayUntil: null });

// ---------- AC 1: the Room's input reserve ----------
// a kid's input stream (a message every INPUT_STEPS steps) over a link, played by the Room's queue one step per game step; → { starvedPct, depthMean, target }
function inputStream({ jitterMs, net = null, seconds = 60, seed = 1 }) {
  const g = makeGame({ world: "park", n: 1, slots: [human(), null, null, null, null] }, { seed: 5 });
  calmWorld(g, 0);
  const q = new InputQueue(), link = makeLink(0, jitterMs, { ...net, seed });
  const msgs = [];
  for (let k = 1; k <= seconds * 30; k++) msgs.push({ at: link(k * 2 * MS), seq: k * 2 });
  let next = 0, depth = 0, starved0 = 0;
  const steps = seconds * 60, from = 3 * 60;                     // (the first 3 s: the queue learns this kid's network)
  for (let s = 1; s <= steps; s++) {
    while (next < msgs.length && msgs[next].at <= s * MS) q.push({ seq: msgs[next].seq, mx: 1, my: 0, kiss: false, kit: false, tiptoe: false }), next++;
    feedInput(g, 0, q);
    stepGame(g);
    if (s === from) starved0 = q.starvedTotal;
    if (s > from) depth += q.depth();
  }
  return { starvedPct: 100 * (q.starvedTotal - starved0) / (steps - from), depthMean: depth / (steps - from), target: q.target() };
}

test("SPEC-096 AC 1: a jittery input stream (delays 0…120 ms and a stall of up to 140 ms every ~1.5 s) is starved for under 1 % of the steps; a steady stream keeps a small queue", tc => {
  const rows = [];
  for (let seed = 1; seed <= 5; seed++) rows.push(inputStream({ jitterMs: 120, net: { burstEvery: 1.5, burstMs: 140 }, seed }));
  const mean = k => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  tc.diagnostic(`jittery: starved ${mean("starvedPct").toFixed(2)} % (worst ${Math.max(...rows.map(r => r.starvedPct)).toFixed(2)}), queue mean ${mean("depthMean").toFixed(2)} steps, target ${rows.map(r => r.target).join(",")}`);
  assert.ok(Math.max(...rows.map(r => r.starvedPct)) < 1, `starved ${rows.map(r => r.starvedPct.toFixed(2)).join(", ")} %`);
  assert.ok(rows.every(r => r.target > o.INPUT_STEPS && r.target <= o.QUEUE_MAX), "the reserve grew with the jitter, inside QUEUE_MAX");
  const calm = inputStream({ jitterMs: 0 });
  tc.diagnostic(`steady: starved ${calm.starvedPct.toFixed(2)} %, queue mean ${calm.depthMean.toFixed(2)}, target ${calm.target}`);
  assert.equal(calm.starvedPct, 0);
  assert.equal(calm.target, o.INPUT_STEPS, "a steady stream asks for its own gap");
  assert.ok(calm.depthMean <= o.INPUT_STEPS + 0.5, `and keeps ${calm.depthMean.toFixed(2)} steps queued`);
});

test("SPEC-096 AC 1: the reserve drains back slowly when the network calms (one step per QUEUE_DECAY_S), and a dry queue still holds the last stick", () => {
  const q = new InputQueue();
  let seq = 0;
  const feed = (gap, n) => { for (let k = 0; k < n; k++) { for (let i = 0; i < gap; i++) q.tick(); q.push({ seq: seq += 2, mx: 1, my: 0, kiss: false, kit: false, tiptoe: false }); } };
  feed(2, 20); feed(8, 40);
  assert.equal(q.target(), o.QUEUE_MAX);
  feed(2, 30 * (o.QUEUE_WINDOW + 1));                          // the stall leaves the window
  const slow = q.target();
  feed(2, 30 * 2 * o.QUEUE_DECAY_S);
  assert.ok(q.target() < slow || slow === 2, `down from ${slow} to ${q.target()}`);
  assert.ok(q.target() >= slow - 2 * 1 - 1, "at most about one step per QUEUE_DECAY_S");
});

// ---------- AC 2: the picture delay and the extrapolation ----------
const snapAt = (tick, x) => ({ tick, littles: [{ x, y: 0 }, { x: 0, y: 0 }], big: { x: x / 2, y: 0, d: 0 } });
// snapshots of a character running at 120 px/s along x, one every 2 ticks, arriving by `arrive(i)` (ms); frames every 1/60 s: → the drawn x of the character, the drawn delay (ms) and the clock of the picture, per frame
function bursty(arrive, seconds = 20) {
  resetInterp();
  const v = 120, snaps = [];
  for (let i = 0; ; i++) { const at = arrive(i); if (at > seconds * 1000) break; snaps.push({ at, tick: i * 2, x: v * i * 2 * DT }); }
  snaps.sort((a, b) => a.at - b.at);
  let next = 0;
  const frames = [];
  for (let f = 1; f <= seconds * 60; f++) {
    const now = f * MS;
    while (next < snaps.length && snaps[next].at <= now) { const s = snaps[next++]; pushSnapshot(snapAt(s.tick, s.x), s.at); }
    const s = sample(now);
    if (!s) continue;
    const p = samplePos(s, sn => sn.littles[0]), at = easePos("c", p, s.ex > 0, DT);
    const pb = samplePos(s, sn => sn.big), lead = bigLead(s, { stun: 0, slip: 0 }), bat = easePos("d", { x: pb.x + lead.x, y: pb.y + lead.y }, s.ex > 0, DT);   // Dad, drawn as play.js draws him
    frames.push({ f, now, x: at.x, bx: bat.x, rt: s.rt, delay: now - (interp.offset + s.rt) * 1000, ex: s.ex, newest: interp.snaps[interp.snaps.length - 1].t });
  }
  return frames;
}

test("SPEC-096 AC 2: snapshots that come in bursts of four after gaps of up to 220 ms: nobody stands still while the Room moves him, nobody steps back, the drawn delay stays under the max, and the clock runs within ±5 %", tc => {
  // a snapshot every 33 ms (2 ticks, 30 a second); every second a stall of 150…220 ms holds them and four come together
  const stall = i => { const k = Math.floor(i * 33.33 / 1000); const start = k * 1000 + 300, len = 150 + (k * 37) % 71; const t = 100 + i * 33.33; return t >= start && t < start + len ? start + len + (i % 4) * 0.5 : t; };
  const frames = bursty(i => 100 + stall(i) , 20).filter(x => x.now > 4000);
  assert.ok(frames.length > 900);
  let still = 0, back = 0, backBig = 0, maxDelay = 0, minRate = 9, maxRate = 0, stood = 0;
  frames.forEach((fr, i) => {
    maxDelay = Math.max(maxDelay, fr.delay);
    if (i === 0) return;
    const prev = frames[i - 1], rate = (fr.rt - prev.rt) / ((fr.now - prev.now) / 1000);
    minRate = Math.min(minRate, rate); maxRate = Math.max(maxRate, rate);
    if (fr.x < prev.x - 1e-9) back++;
    if (fr.bx < prev.bx - 1e-9) backBig++;
    if (fr.x - prev.x < 1e-9) { still++; if (fr.ex < o.EXTRAP_MS / 1000 - 1e-9) stood++; }
  });
  tc.diagnostic(`frames ${frames.length}: still ${still} (of them ${stood} before the extrapolation ran out), backward ${back} (Dad ${backBig}), drawn delay up to ${maxDelay.toFixed(0)} ms (max ${o.INTERP_MAX_MS}), clock rate ${minRate.toFixed(3)}…${maxRate.toFixed(3)}`);
  assert.equal(back, 0, "nobody steps back");
  assert.equal(backBig, 0, "and Dad (with his lead) does not step back as the buffer runs dry");
  assert.equal(stood, 0, "nobody stands still while the picture can still go on");
  assert.ok(still <= frames.length * 0.01, `a held character is rare: ${still} frames`);
  assert.ok(maxDelay <= o.INTERP_MAX_MS + 20, `the drawn delay ${maxDelay.toFixed(0)} ms stays under the max`);
  assert.ok(minRate >= 1 - o.INTERP_RATE - 1e-6 && maxRate <= 1 + o.INTERP_RATE + 1e-6, "time is scaled by 5 % at most, and never goes back");
  assert.ok(interp.delay > o.INTERP_MS, `the delay grew to ${interp.delay.toFixed(0)} ms with the stalls`);
});

test("SPEC-096 AC 2: a calm stream keeps INTERP_MS; past the newest snapshot a character goes on for EXTRAP_MS and then holds; the step back fades when the next one arrives; no extrapolation across a jump", () => {
  const frames = bursty(i => 100 + i * 33.33, 6).filter(x => x.now > 2000);
  assert.ok(Math.abs(interp.delay - o.INTERP_MS) < 1e-9, "no stalls: the delay stays INTERP_MS");
  assert.ok(frames.every(f => f.ex === 0), "and the picture never runs dry");
  resetInterp();
  pushSnapshot(snapAt(0, 0), 100); pushSnapshot(snapAt(2, 4), 166); pushSnapshot(snapAt(4, 8), 233);
  const at = ms => { const s = sample(ms); return { s, p: samplePos(s, sn => sn.littles[0]) }; };
  const beyond = interp.snaps[2].t + 0.5 + interp.offset + interp.delay / 1000;   // the picture clock half a second past the newest snapshot (the clock starts here: no stretch to wait for)
  const a = at(beyond * 1000);
  assert.equal(a.s.ex, o.EXTRAP_MS / 1000, "at most EXTRAP_MS of it");
  const v = 8 / (2 * DT) * 0 + 4 / (2 * DT);                                       // 4 px per snapshot of 2 ticks
  assert.ok(Math.abs(a.p.x - (8 + v * o.EXTRAP_MS / 1000)) < 1e-6, `${a.p.x}: the last velocity for EXTRAP_MS, then held`);
  const held = at(beyond * 1000 + 300).p.x;
  assert.ok(Math.abs(held - a.p.x) < 1e-6, "held after that");
  // a jump (the Room sent him home): his velocity is no velocity
  resetInterp();
  pushSnapshot(snapAt(0, 0), 100); pushSnapshot(snapAt(2, 4), 166); pushSnapshot(snapAt(4, 4 + o.TELEPORT_PX * 2), 233);
  const j = sample((interp.snaps[2].t + 0.05 + interp.offset + interp.delay / 1000) * 1000);
  assert.ok(j.ex > 0 && samplePos(j, sn => sn.littles[0]).x === 4 + o.TELEPORT_PX * 2, "no extrapolation across a jump");
  // easing: drawn on, then the next snapshot says he is behind: the step is kept and fades
  const p0 = { x: 100, y: 0 };
  easePos("e", p0, true, DT);
  const first = easePos("e", { x: 95, y: 0 }, false, DT);
  assert.ok(first.x > 99 - 1 && first.x < 100, `the 5 px step back starts at where he was drawn: ${first.x}`);
  let x = first.x;
  for (let i = 0; i < 60; i++) x = easePos("e", { x: 95, y: 0 }, false, DT).x;
  assert.ok(Math.abs(x - 95) < 0.1, `and is gone after a second: ${x}`);
});

test("SPEC-096 AC 2: the clock offset follows the arrivals slowly, but a far one (a welcome after a drop: the Room's clock started again) is taken at once", () => {
  resetInterp();
  for (let i = 0; i < 30; i++) pushSnapshot(snapAt(i * 2, 0), 1000 + i * 33.33 + (i % 3) * 5);
  const before = interp.offset;
  assert.ok(Math.abs(before - (1.0 - 0)) < 0.02, `about 1 s of clock difference: ${before}`);
  pushSnapshot(snapAt(2000, 0), 3000);                                                // a new connection: the ticks started again, far from the old ones
  pushSnapshot(snapAt(2002, 0), 3033);
  assert.ok(Math.abs(interp.offset - (3 - 2000 * DT)) < 0.05, `taken at once, not 5 % at a time: ${interp.offset}`);
});

// ---------- AC 3: softer own corrections ----------
test("SPEC-096 AC 3: a correction under DEAD_ZONE px is not made; a 10 px one reaches the camera much more slowly than it did (and more slowly than the drawn hero)", () => {
  const view = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }] });
  const hero = view.littles[0];
  hero.state = "ok";
  resetPredict(hero.x, hero.y);
  const x0 = hero.x, y0 = hero.y;
  const small = reconcile(view, hero, { x: x0 + o.DEAD_ZONE - 0.5, y: y0 }, 0);
  assert.ok(Math.abs(small - (o.DEAD_ZONE - 0.5)) < 1e-9, "the error is still measured (the panel shows it)");
  assert.deepEqual([predictor.logic.x, predictor.off.x, predictor.jumps], [x0, 0, 0], "but nothing moves");
  reconcile(view, hero, { x: x0 + 10, y: y0 }, 0);
  assert.ok(Math.abs(predictor.off.x + 10) < 1e-9 && predictor.logic.x === x0 + 10, "a 10 px one is corrected: the replay's place, the screen on its way");
  // what the camera followed before this spec: the drawn hero with a correction fading at 10 a second; now: the camera's own place, pulled at CAM_PULL
  let drawnBefore = 0, drawn = 0, cam = 0;
  const cam0 = predictor.cam.x, drawn0 = shownPosition(0).x;
  for (let i = 1; i <= 15; i++) {                                                // a quarter of a second
    const p = shownPosition(DT);
    drawn = Math.abs(p.x - drawn0); cam = Math.abs(predictor.cam.x - cam0); drawnBefore = 10 * (1 - Math.exp(-10 * i * DT));
  }
  assert.ok(cam < drawnBefore * 0.5, `the camera moved ${cam.toFixed(2)} px in 0.25 s, the drawn hero before this spec ${drawnBefore.toFixed(2)} px`);
  assert.ok(cam < drawn, `and less than the drawn hero does now (${drawn.toFixed(2)} px): the picture's background moves less than the hero`);
  for (let i = 0; i < 600; i++) shownPosition(DT);
  assert.ok(Math.abs(predictor.cam.x - predictor.logic.x) < 0.01, "in the end the camera is where he is");
  assert.ok(o.CORRECT_RATE <= 5, "the drawn correction fades at 5 a second at most");
});

// ---------- AC 4: hugs at a long ping ----------
const HUG_SPEEDS = [0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 0.45, 0.65];
const hugTurn = i => [{}, { turnAt: 1 + 0.1 * i, bend: i % 2 ? 0.9 : -0.9 }, { turnAt: 1 + 0.1 * i, bend: null }][i % 3];   // straight on, a bend, a stop
// 10 Dads (speeds, bends, stops) per seed: → the hugs that were right on the client's picture and counted, of those that touched; and the delay the picture was drawn behind on average
function hugRows(opts, seeds = [1]) {
  const tries = seeds.flatMap(seed => HUG_SPEEDS.map((v, i) => run({ mode: o.REWIND_RTT_SHARE, seconds: 3.6, dadSpeed: v, ...hugTurn(i), ...opts, net: opts.net && { ...opts.net, seed } })));
  const valid = tries.filter(t => t.touch);
  return { valid: valid.length, ok: valid.filter(t => t.inTime).length, view: tries.reduce((s, t) => s + t.viewMean, 0) / tries.length };
}
test("SPEC-096 AC 4: at a 340 ms ping (170 ms each way, with jitter) a hug that was right on the client's picture counts, with the reported view delay", tc => {
  const r = hugRows({ lagMs: 170, jitterMs: 20 });
  tc.diagnostic(`340 ms ping: hug in time ${r.ok}/${r.valid}`);
  assert.ok(r.valid >= 8 && r.ok >= Math.ceil(0.9 * r.valid), `${r.ok} of ${r.valid}`);
});
test("SPEC-096 AC 4: on a bursty link, where the picture is drawn far behind (the view grows), the reported view lets the hugs count; without it the Room rewinds too little", tc => {
  const link = { lagMs: 80, jitterMs: 20, net: { burstEvery: 0.7, burstMs: 250 } };
  const withView = hugRows(link, [1, 2, 3]), without = hugRows({ ...link, viewOf: () => undefined }, [1, 2, 3]);
  tc.diagnostic(`bursty link, picture ${withView.view.toFixed(0)} ms behind: hug in time ${withView.ok}/${withView.valid} with the view, ${without.ok}/${without.valid} without`);
  assert.ok(withView.view > 1.5 * o.INTERP_MS, `the picture is drawn well behind INTERP_MS (${withView.view.toFixed(0)} ms)`);
  assert.ok(withView.valid >= 20 && withView.ok >= Math.ceil(0.9 * withView.valid), `${withView.ok} of ${withView.valid} with the view`);
  assert.ok(withView.ok / withView.valid >= without.ok / without.valid + 0.1, `against ${without.ok} of ${without.valid} without it`);
});

// ---------- AC 5: the network panel ----------
test("SPEC-096 AC 5: the panel's line ends with the interpolation delay and the Room's input target (only added at the end); a Room that sends no target shows a dash", () => {
  resetInterp(); resetNetStats();
  statsSnapshot(1000, [3, 0, 5]);
  assert.equal(netStats.target, 5);
  const line = netLine(readNetStats(1000, 200));
  assert.ok(/ hugs=\d+\/\d+ view=\d+ qtarget=5$/.test(line), line);
  assert.ok(/^ping=200 jitter=/.test(line), "the old part is as it was");
  const view = Number(/ view=(\d+)/.exec(line)[1]);
  assert.equal(view, interp.view);
  statsSnapshot(1033, [3, 0]);                                                   // an older Room: no third number
  assert.ok(netLine(readNetStats(1033, 200)).endsWith(" qtarget=-"));
});
