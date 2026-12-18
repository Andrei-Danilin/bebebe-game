// SPEC-096 AC 6: the numbers of a bad network, before and after — `node tests/online/measure-net.mjs`. The lag lab (lab.mjs) with a link of its own per scenario: calm = 150 ms ping, no jitter; s20 = the
// Samsung S20 of the report (230 ms ping ±40 ms, a stall of up to 140 ms about every 1.5 s, snapshots then arrive in bursts); bad = 340 ms ping ±60 ms, stalls of up to 220 ms every second.
// Per scenario, over 5 seeds of a 20 s level: starved steps of the Room's input queue (%), frames where the picture had no snapshot newer than the moment it draws (%), the largest prediction error after
// the first second (px; the kid walks to a far Dad, nothing else moves him), the queue's mean depth (steps), and of 10 hugs that were right on the kid's picture the ones the Room counted. Not part of `npm test`.
import { run } from "./lab.mjs";

const SCENARIOS = {
  calm: { lagMs: 75, jitterMs: 0 },
  s20: { lagMs: 115, jitterMs: 40, net: { burstEvery: 1.5, burstMs: 140 } },
  bad: { lagMs: 170, jitterMs: 60, net: { burstEvery: 1, burstMs: 220 } }
};
const SPEEDS = [0.3, 0.45, 0.6, 0.8, 1.0];
const seeds = [1, 2, 3, 4, 5];
const withSeed = (sc, seed) => ({ ...sc, net: sc.net && { ...sc.net, seed } });
for (const [name, sc] of Object.entries(SCENARIOS)) {
  const rows = seeds.map(seed => run({ ...withSeed(sc, seed), mode: 1, seconds: 20, dadSpeed: 0.5 }));
  const far = seeds.map(seed => run({ ...withSeed(sc, seed), mode: 1, seconds: 20, dadSpeed: 0, start: { kid: [120, 320], dad: [1800, 320] } }));
  const mean = k => rows.reduce((s, r) => s + r[k], 0) / rows.length;
  let ok = 0, valid = 0;
  SPEEDS.forEach((v, i) => seeds.slice(0, 2).forEach(seed => { const r = run({ ...withSeed(sc, seed), mode: 1, seconds: 3.6, dadSpeed: v, ...(i % 3 === 1 ? { turnAt: 1 + 0.1 * i, bend: 0.9 } : {}) }); if (r.touch) { valid++; if (r.inTime) ok++; } }));
  console.log(`${name.padEnd(5)} starved ${mean("starvedPct").toFixed(2)} %  dry ${mean("dryPct").toFixed(1)} %  max error ${Math.max(...far.map(r => r.maxErr)).toFixed(1)} px  queue ${mean("queueMean").toFixed(2)}  hugs undone ${valid - ok}/${valid}`);
}
