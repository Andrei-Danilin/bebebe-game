// SPEC-100: bots that wait for a chance spread around Dad instead of gathering in a heap. A "heap" sample (every 0.5 s of game time):
// 3 or more bots on their feet within HEAP_R px of one of them. Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, autopilot, createGame, setProgress, step, withGame } from "../../src/core/index.js";

const DT = CFG.STEP, HEAP_R = 48, HEAP_N = 3, SAMPLE = 0.5, SECONDS = 150;
const LEVELS = [["park", 3], ["field", 4], ["city", 5], ["school", 6], ["beach", 4], ["winter", 3]], SEEDS = [11, 22, 33];

const heaped = g => {
  const ok = g.littles.filter(l => l.kind === "bot" && l.state === "ok");
  return ok.some(a => ok.filter(b => Math.hypot(a.x - b.x, a.y - b.y) <= HEAP_R).length >= HEAP_N);
};
// the heap samples [heap, all] of one game: one player (the autopilot, careful), four bots, Dad on his own
function samples(world, n, seed) {
  setProgress(null);
  const g = createGame({ world, n, seed, fx: false, slots: [{ slot: "p1", kind: "player" }] });
  withGame(g, () => autopilot(true, "careful"));
  let heap = 0, all = 0;
  for (let i = 0, k = 0; i < Math.round(SECONDS / DT) && g.phase !== "won"; i++) {
    step(g, DT);
    if (++k < SAMPLE / DT) continue;
    k = 0; all++;
    if (heaped(g)) heap++;
  }
  return [heap, all];
}
// the share of samples with a heap over every level and seed
function heapShare(spread) {
  const keep = CFG.BOT_SPREAD_ON;
  CFG.BOT_SPREAD_ON = spread;
  try {
    const runs = LEVELS.flatMap(([world, n]) => SEEDS.map(seed => samples(world, n, seed)));
    return runs.reduce((s, r) => s + r[0], 0) / runs.reduce((s, r) => s + r[1], 0);
  } finally { CFG.BOT_SPREAD_ON = keep; }
}

test("AC 1-3: bots that wait spread out — the share of time with a heap (3+ bots within 48 px) is at most 10 %, and the old game's was well above it", () => {
  const before = heapShare(0), after = heapShare(1);
  console.log(`heap share: before ${(before * 100).toFixed(1)} %, after ${(after * 100).toFixed(1)} %`);
  assert.ok(before >= 0.15, `the old game's heap share ${before}: the measure sees the problem`);
  assert.ok(after <= 0.1, `after ${after}`);
});
