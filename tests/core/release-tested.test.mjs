// SPEC-058 AC 5: scripts/release-tested.js — has the tree this push to master deploys already been tested by a full Tests run? The `resolve` job of release.yml asks it (output `tested`);
// the `test` job is skipped on `true`. The decision runs against fake `git` and `gh` here (no network, no repository); anything unclear is `tested=false`, the full suite.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs, { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { check, fullGreen, REPORT_JOBS } = createRequire(import.meta.url)("../../scripts/release-tested.js");

const M = "m".repeat(40), P1 = "1".repeat(40), P2 = "2".repeat(40), TREE = "t".repeat(40);
// a fake git: the answers of the calls the script makes
function fakeGit({ parents = [P1, P2], trees = { [`${M}^{tree}`]: TREE, [`${P2}^{tree}`]: TREE }, head = M, fail = false } = {}) {
  return args => {
    if (fail) throw new Error("git: boom");
    if (args[0] === "rev-parse" && args[1] === "HEAD") return head + "\n";
    if (args[0] === "rev-list") return [M, ...parents].join(" ") + "\n";
    if (args[0] === "rev-parse") {
      if (!(args[1] in trees)) throw new Error("unknown " + args[1]);
      return trees[args[1]] + "\n";
    }
    throw new Error("unexpected git " + args.join(" "));
  };
}
// a fake gh: `run list` → the runs of that commit; `run view <id>` → its jobs. The calls are recorded
const run = (databaseId, over = {}) => ({ databaseId, event: "push", status: "completed", conclusion: "success", createdAt: "2026-11-29T10:00:00Z", ...over });
function fakeGh({ runs = [run(11)], jobs = { 11: [{ name: "shard 1/10", conclusion: "success" }, { name: "merge reports", conclusion: "success" }] }, fail = false, calls = [] } = {}) {
  return args => {
    calls.push(args);
    if (fail) throw new Error("gh: HTTP 502");
    if (args[0] === "run" && args[1] === "list") return JSON.stringify(runs);
    if (args[0] === "run" && args[1] === "view") return JSON.stringify({ jobs: jobs[args[2]] || [] });
    throw new Error("unexpected gh " + args.join(" "));
  };
}
const ask = (over = {}, g = {}, h = {}) => check({ event: "push", git: fakeGit(g), gh: fakeGh(h), ...over });

test("a push to master that merges a branch head unchanged, with a green FULL run of that head, is tested", () => {
  const calls = [], d = ask({}, {}, { calls });
  assert.equal(d.tested, true);
  assert.match(d.reason, /run 11/);
  const list = calls[0].join(" ");
  assert.match(list, /run list --workflow tests\.yml/);
  assert.ok(list.includes(`--commit ${P2}`), "the run of the second parent");
  assert.ok(list.includes("--json databaseId,event,status,conclusion,createdAt"), "the event is asked for: a pull_request run tested refs/pull/N/merge, not this commit");
  assert.ok(!list.includes("--status"), "no status filter: an older green run must not outvote a newer red one");
});

test("only a push counts: a dispatch, a rollback or a re-run is never tested", () => {
  for (const event of ["workflow_dispatch", "schedule", "pull_request", "", undefined]) assert.equal(ask({ event }).tested, false, String(event));
});

test("a commit with one parent (a revert pushed straight to master) or three is not tested", () => {
  assert.equal(ask({}, { parents: [P1] }).tested, false);
  assert.match(ask({}, { parents: [P1] }).reason, /1 parent/);
  assert.equal(ask({}, { parents: [P1, P2, "3".repeat(40)] }).tested, false);
  assert.equal(ask({}, { parents: [] }).tested, false);
});

test("a merge that changed the tree compared with the branch head (master moved) is not tested", () => {
  const d = ask({}, { trees: { [`${M}^{tree}`]: TREE, [`${P2}^{tree}`]: "o".repeat(40) } });
  assert.equal(d.tested, false);
  assert.match(d.reason, /tree/);
});

test("no successful Tests run of the branch head (a Dependabot merge: its run is on another sha) is not tested", () => {
  assert.equal(ask({}, {}, { runs: [] }).tested, false);
});

test("a green QUICK run does not count: its report job was skipped, not successful", () => {
  const quickJobs = { 11: [{ name: "lint", conclusion: "success" }, { name: "shard 1/10", conclusion: "skipped" }, { name: "merge reports", conclusion: "skipped" }] };
  const d = ask({}, {}, { jobs: quickJobs });
  assert.equal(d.tested, false);
  assert.match(d.reason, /quick/i);
  assert.equal(ask({}, {}, { jobs: { 11: [{ name: "merge reports", conclusion: "failure" }] } }).tested, false);
});

test("only a run that checked out exactly the branch head counts: a pull_request run (Dependabot: refs/pull/N/merge) gives false, whatever else passes", () => {
  assert.equal(ask({}, {}, { runs: [run(11, { event: "pull_request" })] }).tested, false);
  assert.equal(ask({}, {}, { runs: [run(11, { event: "workflow_call" })] }).tested, false);
  assert.equal(ask({}, {}, { runs: [run(11, { event: "workflow_dispatch" })] }).tested, true, "a hand-started run of the branch tested the branch head");
  const d = ask({}, {}, { runs: [run(12, { event: "pull_request" }), run(11)] });
  assert.equal(d.tested, true, "the push run counts even when a PR run is newer");
  assert.match(d.reason, /run 11/);
});

test("the NEWEST full run decides: an older green one does not outvote a newer red one (D-15); a newer quick one is skipped over", () => {
  const red = { 12: [{ name: "merge reports", conclusion: "failure" }], 11: [{ name: "merge reports", conclusion: "success" }] };
  const d = ask({}, {}, { runs: [run(12, { conclusion: "failure" }), run(11)], jobs: red });
  assert.equal(d.tested, false);
  assert.match(d.reason, /newest full run 12/);
  // the newest run is red in another job (lint) while its report job is green: still red
  assert.equal(ask({}, {}, { runs: [run(12, { conclusion: "failure" }), run(11)], jobs: { 12: [{ name: "merge reports", conclusion: "success" }], 11: [{ name: "merge reports", conclusion: "success" }] } }).tested, false);
  const quickNewer = { 12: [{ name: "merge reports", conclusion: "skipped" }], 11: [{ name: "merge reports", conclusion: "success" }] };
  const ok = ask({}, {}, { runs: [run(12), run(11)], jobs: quickNewer });
  assert.equal(ok.tested, true);
  assert.match(ok.reason, /run 11/);
  // a full run that is still running (report job not finished), or a cancelled one, is not green
  assert.equal(ask({}, {}, { runs: [run(12, { status: "in_progress", conclusion: "" }), run(11)], jobs: { 12: [{ name: "merge reports", conclusion: "" }], 11: [{ name: "merge reports", conclusion: "success" }] } }).tested, false);
  const going = ask({}, {}, { runs: [run(12, { status: "in_progress", conclusion: "" }), run(11)], jobs: { 12: [{ name: "lint", conclusion: "success" }], 11: [{ name: "merge reports", conclusion: "success" }] } });
  assert.equal(going.tested, false, "a run still going has no report job yet: it must not look quick and fall back to the older green one");
  assert.match(going.reason, /still in_progress/);
  assert.equal(ask({}, {}, { runs: [run(12, { conclusion: "cancelled" })], jobs: { 12: [{ name: "merge reports", conclusion: "cancelled" }] } }).tested, false);
  // the order of the answer does not matter: the newest is picked by createdAt
  const mixed = [run(11, { createdAt: "2026-11-29T09:00:00Z" }), run(12, { createdAt: "2026-11-29T11:00:00Z", conclusion: "failure" })];
  assert.equal(ask({}, {}, { runs: mixed, jobs: red }).tested, false);
});

test("fullGreen (the merge gate, `--commit <sha>`): does that commit have a green FULL run? The close run must be full AND green", () => {
  assert.equal(fullGreen({ sha: P2, gh: fakeGh() }).green, true);
  assert.equal(fullGreen({ sha: P2, gh: fakeGh({ runs: [] }) }).green, false);
  const quick = fullGreen({ sha: P2, gh: fakeGh({ jobs: { 11: [{ name: "lint", conclusion: "success" }, { name: "merge reports", conclusion: "skipped" }] } }) });
  assert.equal(quick.green, false);
  assert.match(quick.reason, /quick/);
  assert.equal(fullGreen({ sha: P2, gh: fakeGh({ fail: true }) }).green, false);
  assert.equal(fullGreen({ sha: P2, gh: fakeGh({ runs: [run(11, { event: "pull_request" })] }) }).green, false);
});

test("a cancelled newest run is not green, even one cancelled before its report job (a quick-looking run must not let an older green one stand in)", () => {
  const jobs = { 12: [{ name: "lint", conclusion: "cancelled" }], 11: [{ name: "merge reports", conclusion: "success" }] };
  const d = ask({}, {}, { runs: [run(12, { conclusion: "cancelled" }), run(11)], jobs });
  assert.equal(d.tested, false);
  assert.match(d.reason, /cancelled/);
  assert.equal(fullGreen({ sha: P2, gh: fakeGh({ runs: [run(12, { conclusion: "cancelled" }), run(11)], jobs }) }).green, false);
});

test("the command `--commit <sha>`: exit 0 and `full_green=true` for a green full run, exit 1 and `full_green=false` otherwise (a fake gh plays the API)", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "rt-gh-")), fake = path.join(dir, "gh.js");
  const script = reportConclusion => `const a = process.argv.slice(2);
if (a[0] === "run" && a[1] === "list") console.log(JSON.stringify([{ databaseId: 7, event: "push", status: "completed", conclusion: "success", createdAt: "2026-11-29T10:00:00Z" }]));
else if (a[0] === "run" && a[1] === "view") console.log(JSON.stringify({ jobs: [{ name: "merge reports", conclusion: ${JSON.stringify(reportConclusion)} }] }));
else process.exit(3);
`;
  const go = () => spawnSync(process.execPath, [path.join(ROOT, "scripts", "release-tested.js"), "--commit", "a".repeat(40)], { cwd: ROOT, encoding: "utf8", env: { ...process.env, RELEASE_TESTED_GH_JS: fake } });
  try {
    writeFileSync(fake, script("success"));
    let r = go();
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /^full_green=true$/m);
    writeFileSync(fake, script("skipped"));
    r = go();
    assert.equal(r.status, 1, "a quick run is not a merge gate");
    assert.match(r.stdout, /^full_green=false$/m);
    writeFileSync(fake, "process.exit(2);");
    r = go();
    assert.equal(r.status, 1, "a gh error is not green");
    assert.match(r.stdout, /^full_green=false$/m);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("a git or gh error, or an answer that is not JSON, is not tested (the full suite runs)", () => {
  assert.equal(ask({}, { fail: true }).tested, false);
  assert.equal(ask({}, {}, { fail: true }).tested, false);
  assert.match(ask({}, {}, { fail: true }).reason, /502/);
  assert.equal(check({ event: "push", git: fakeGit(), gh: () => "not json" }).tested, false);
  assert.equal(check({ event: "push", git: fakeGit(), gh: args => (args[1] === "list" ? JSON.stringify([run(5)]) : "{}") }).tested, false);
});

test("the report job is the one tests.yml names (a rename there must update the script)", () => {
  const yml = fs.readFileSync(new URL("../../.github/workflows/tests.yml", import.meta.url), "utf8");
  const m = /\n {2}report:\n {4}name: (.+)\n/.exec(yml);
  assert.ok(m, "tests.yml has the report job with a name");
  assert.ok(REPORT_JOBS.includes(m[1].trim()), `${m[1]} is in REPORT_JOBS`);
});
