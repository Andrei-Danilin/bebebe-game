// SPEC-104: the determinism baseline. A fixed set of headless games (several worlds, levels, seeds, team sizes, practice) is played
// with the autopilot at CFG.STEP and compared with tests/fixtures/determinism.json: the end state, the event counts, the rng draws,
// and a hash of every actor's state at each checkpoint, so a failure says between which two seconds the game began to differ.
// It fails when a rule, a number, a level or the order of an rng draw changes the game — that is the point. When the change is
// intended (the spec says the game plays differently now), re-record it (the command is in HOW below) and read the diff of the fixture.
// A red after a Node / V8 upgrade with no change in src/ means the same: re-record, and say so in the commit.
// Plain Node: npm run test:core. (Replaced the frozen SPEC-011 reference game that could not be re-recorded.)
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { CFG, autopilot, createGame, setProgress, step, withGame } from "../../src/core/index.js";

const FILE = new URL("../fixtures/determinism.json", import.meta.url);
const SAVE = JSON.parse(readFileSync(new URL("../fixtures/saves/baseline-stocked.json", import.meta.url), "utf8")).keys["bebebe-progress"];
const STOCK = { shared: true, kisses: 8, kits: 4, gloves: { mittens: 4, mega: 3 } };
const DT = CFG.STEP, SECONDS = 120, CHECK = 10, SNAP = 1;
// [world, level, players, seed, style, practice]: the stocked games of SPEC-011's reference, then the rules added since
const RUNS = [
  ["park", 1, 1, 7, "careful"], ["beach", 9, 1, 7, "careful"], ["winter", 18, 1, 7, "careful"], ["park", 1, 2, 7, "careful"],
  ["city", 18, 1, 7, "careful"], ["field", 6, 1, 31, "reckless"], ["school", 12, 2, 5, "careful"], ["city", 5, 1, 9, "reckless"],
  ["field", 3, 1, 12, "careful"], ["park", 20, 1, 4, "careful"], ["school", 20, 1, 220187, "reckless"], ["field", 7, 1, 21, "careful"], ["school", 7, 1, 21, "reckless"], ["park", 1, 1, 3, "careful", 1], ["park", 1, 1, 3, "careful", 2]
];

const f2 = v => v.toFixed(2);
const hash = text => createHash("sha1").update(text).digest("hex").slice(0, 8);
const snap = g => `t${f2(g.stats.time)} d${g.rng.draws} h${g.stats.hugs} i${g.items.length} k${g.kisses.length} s${g.bonusStars.length} | ` +
  `B ${f2(g.big.x)},${f2(g.big.y)},${f2(g.big.dir)},${g.big.state},${g.big.hp},${f2(g.big.stun)},${f2(g.big.slip)},${f2(g.big.noPush)},${f2(g.big.pushCd)} | ` +
  g.littles.map(l => `${f2(l.x)},${f2(l.y)},${l.state},${l.task},${f2(l.downTimer)},${f2(l.rescue)}`).join(" ; ");

function play([world, n, players, seed, style, practice]) {
  setProgress(SAVE);
  const g = createGame({ world, n, seed, fx: false, stock: STOCK, players, ...(practice ? { practice } : {}) });
  withGame(g, () => autopilot(true, style));
  const checks = [], per = Math.round(SNAP / DT), perCheck = CHECK / SNAP;
  let acc = "", i = 0;
  for (const total = Math.round(SECONDS / DT); i < total && g.phase !== "won"; i++) {
    if (i % per === 0) {
      acc += snap(g) + "\n";
      if ((i / per + 1) % perCheck === 0) { checks.push(hash(acc)); acc = ""; }
    }
    step(g, DT);
  }
  checks.push(hash(acc + snap(g)));
  const types = {};
  for (const e of g.events) types[e.type] = (types[e.type] || 0) + 1;
  return { run: [world, n, players, seed, style, ...(practice ? [practice] : [])].join(" "), steps: i, phase: g.phase, time: +f2(g.stats.time),
    hearts: g.big.hp, draws: g.rng.draws, events: g.eventSeq, eventsHash: hash(JSON.stringify(g.events)), types, checks };
}

const what = r => `${r.run}: ${r.phase} at ${r.time}s, ${r.events} events, ${r.draws} rng draws`;
const HOW = "the game plays differently from tests/fixtures/determinism.json. If a rule, a number or a level changed on purpose, re-record it " +
  "(bash: BB_RECORD_DETERMINISM=1 node --test tests/core/determinism.test.mjs; PowerShell: $env:BB_RECORD_DETERMINISM=1; node --test tests/core/determinism.test.mjs; Remove-Item Env:BB_RECORD_DETERMINISM), " +
  "then read the diff of the fixture and commit it";
const sortedTypes = r => JSON.stringify(Object.entries(r.types).sort(([a], [b]) => (a < b ? -1 : 1)));
// what differs in one run: the actors from which 10 s, the event counts if they moved, else the first field that is not equal
function difference(want, r) {
  const at = want.checks.findIndex((h, j) => h !== r.checks[j]);
  const lines = [what(want), `   now ${what(r)}`];
  if (at >= 0) lines.push(`   the actors first differ between ${at * CHECK} s and ${(at + 1) * CHECK} s of game time`);
  if (sortedTypes(want) !== sortedTypes(r)) lines.push(`   event counts: ${JSON.stringify(want.types)} -> ${JSON.stringify(r.types)}`);
  else if (at < 0) lines.push(`   first differing field: ${Object.keys(want).find(k => JSON.stringify(want[k]) !== JSON.stringify(r[k]))}`);
  return lines.join("\n");
}

test("the fixed games play exactly as recorded (same seed, same game)", t => {
  const got = RUNS.map(play);
  if (process.env.BB_RECORD_DETERMINISM === "1") {
    assert.ok(!process.env.CI, "the baseline is recorded on a developer machine, never on CI");
    const about = "SPEC-104: recorded by tests/core/determinism.test.mjs (BB_RECORD_DETERMINISM=1). Per run: the end state, the event counts and a hash of every actor's state each " +
      `${CHECK} s of game time (${SNAP} s samples). Not a rule: when the game is meant to play differently, re-record and read the diff.`;
    writeFileSync(FILE, "{\n \"about\": " + JSON.stringify(about) + ",\n \"step\": " + DT + ",\n \"seconds\": " + SECONDS + ",\n \"runs\": [\n" + got.map(r => "  " + JSON.stringify(r)).join(",\n") + "\n ]\n}\n");
    t.skip("recorded, not compared: review the fixture diff");
    return;
  }
  const ref = JSON.parse(readFileSync(FILE, "utf8"));
  assert.deepEqual([ref.step, ref.seconds, ref.runs.map(r => r.run)], [DT, SECONDS, got.map(r => r.run)], "the recorded set of runs is the one this test plays: " + HOW);
  const bad = ref.runs.flatMap((want, k) => (JSON.stringify(want) === JSON.stringify(got[k]) ? [] : [difference(want, got[k])]));
  assert.deepEqual(bad, [], HOW);
  const seen = new Set(ref.runs.flatMap(r => Object.keys(r.types)));
  assert.deepEqual(["hug", "push", "down", "item", "kiss", "kit", "hearMiss", "worldItem"].filter(k => !seen.has(k)), [], "event kinds the baseline never sees: it would not notice their rules changing");
});
