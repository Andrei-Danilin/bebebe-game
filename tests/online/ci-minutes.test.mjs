// SPEC-014 AC 15: scripts/ci-minutes.js — how GitHub bills a run (every job rounded up to the minute, a job that never started bills nothing) and the 30-day estimate. No network: the
// `gh` calls are not made here, only the arithmetic.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { billedMinutes, summarise } = createRequire(import.meta.url)("../../scripts/ci-minutes.js");
const job = (start, end) => ({ started_at: start, completed_at: end });

test("a job is billed in whole minutes, rounded up; a skipped or unfinished job bills nothing", () => {
  assert.equal(billedMinutes([job("2026-11-29T10:00:00Z", "2026-11-29T10:00:01Z")]), 1, "1 s = 1 minute");
  assert.equal(billedMinutes([job("2026-11-29T10:00:00Z", "2026-11-29T10:01:00Z")]), 1, "exactly a minute");
  assert.equal(billedMinutes([job("2026-11-29T10:00:00Z", "2026-11-29T10:01:01Z")]), 2);
  assert.equal(billedMinutes([job("2026-11-29T10:00:00Z", "2026-11-29T10:00:30Z"), job("2026-11-29T10:00:00Z", "2026-11-29T10:00:30Z")]), 2, "two half-minute jobs are two minutes, not one");
  assert.equal(billedMinutes([{ started_at: null, completed_at: null }, { started_at: "2026-11-29T10:00:00Z", completed_at: null }, job("2026-11-29T10:00:05Z", "2026-11-29T10:00:05Z")]), 0);
  assert.equal(billedMinutes([]), 0);
});

test("summarise: runs and minutes per workflow and event, and the estimate for 30 days at the pace of the window", () => {
  const runs = [
    { workflow: "tests.yml", event: "push", minutes: 100, conclusion: "success" }, { workflow: "tests.yml", event: "push", minutes: 20, conclusion: "cancelled" },
    { workflow: "tests.yml", event: "push", minutes: 90, conclusion: "failure" }, { workflow: "pages.yml", event: "push", minutes: 110, conclusion: "success" }];
  const s = summarise(runs, 10);
  assert.deepEqual([s.runs, s.minutesInWindow, s.estimatePer30Days], [4, 320, 960]);
  assert.deepEqual(s.rows.find(r => r.workflow === "tests.yml (push)"), { workflow: "tests.yml (push)", runs: 3, minutes: 210, cancelled: 1, failed: 1, minutesPerRun: 70 });
  assert.equal(s.rows.find(r => r.workflow === "pages.yml (push)").minutesPerRun, 110);
});
