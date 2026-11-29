// SPEC-058 AC 1 / 4: scripts/ci-plan.js — the `plan` job of tests.yml: does this run test everything (full) or only the quick set (quick)? Decided from the event, the head commit message
// and the tree (is the branch's spec closed in it?). The decision is pure; the command is run against a throw-away git repository. No network.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "ci-plan.js");
const { decide, specNumber, isClosed, plan } = createRequire(import.meta.url)("../../scripts/ci-plan.js");

const open = { specs: ["SPEC-058-faster-ci.md", "BACKLOG.md", "README.md"], archive: ["SPEC-057-prerelease-review.md"] };
const closed = { specs: ["BACKLOG.md", "README.md"], archive: ["SPEC-057-prerelease-review.md", "SPEC-058-faster-ci.md"] };
const base = { event: "push", called: false, branch: "SPEC-058-faster-ci", message: "SPEC-058: work", files: open };

test("a push of a spec branch whose spec is still open is quick", () => {
  const d = decide(base);
  assert.equal(d.full, false);
  assert.match(d.reason, /quick/);
});

test("events other than a push are full: pull_request (Dependabot), workflow_dispatch, workflow_call", () => {
  for (const event of ["pull_request", "workflow_dispatch", "schedule", "something_new"]) assert.equal(decide({ ...base, event }).full, true, event);
  assert.equal(decide({ ...base, called: true }).full, true, "called from release.yml (the caller's event is a push, the caller's workflow is Release)");
  assert.equal(decide({ ...base, called: true, branch: "master", files: open }).full, true);
});

test("[full ci] in the head commit message makes a push full, in any case, anywhere in the message", () => {
  assert.equal(decide({ ...base, message: "SPEC-058: work [full ci]" }).full, true);
  assert.equal(decide({ ...base, message: "SPEC-058: work\n\nbody\n[Full CI]\n" }).full, true);
  assert.equal(decide({ ...base, message: "SPEC-058: the full ci plan" }).full, false, "the words alone are not the marker");
});

test("the spec closed in this tree (no specs/SPEC-NNN-*.md, one in specs/_archive/) makes a push full", () => {
  assert.equal(decide({ ...base, files: closed }).full, true);
  assert.match(decide({ ...base, files: closed }).reason, /closed/);
});

test("a merge commit after the close is full: the tree is still closed, whatever the head message says", () => {
  assert.equal(decide({ ...base, message: "Merge remote-tracking branch 'origin/master' into SPEC-058-faster-ci", files: closed }).full, true);
});

test("the spec number is exact: SPEC-05 does not close SPEC-058, and a file of another spec does not count", () => {
  assert.equal(isClosed("SPEC-058", { specs: ["SPEC-058-faster-ci.md"], archive: ["SPEC-058-faster-ci.md"] }), false, "both exist: not closed");
  assert.equal(isClosed("SPEC-058", { specs: [], archive: ["SPEC-0581-x.md"] }), false);
  assert.equal(isClosed("SPEC-058", { specs: ["SPEC-058_RUN_STATE.md"], archive: ["SPEC-058-faster-ci.md"] }), true, "the run-state file is not the spec");
  assert.equal(isClosed("SPEC-058", { specs: [], archive: [] }), false, "no spec file anywhere: not closed, but see the fail-safe below");
  assert.equal(specNumber("SPEC-058-faster-ci"), "SPEC-058");
  assert.equal(specNumber("SPEC-1234-long"), "SPEC-1234");
});

test("a branch that is not a spec branch, or a spec with no file in either place, cannot be decided: full (fail-safe)", () => {
  for (const branch of ["master", "feature/x", "", undefined, "SPEC-x-y", "SPEC-058", "spec-058-x"]) assert.equal(decide({ ...base, branch }).full, true, String(branch));
  assert.equal(decide({ ...base, files: { specs: [], archive: [] } }).full, true, "the spec is nowhere: do not guess quick");
  assert.equal(decide({ ...base, files: null }).full, true, "the tree could not be read");
  assert.equal(decide({ ...base, message: null }).full, false, "no message is not a marker");
  assert.equal(decide({}).full, true, "nothing known");
  assert.equal(decide(undefined).full, true);
});

// ---- the command, in a real (throw-away) git repository ----
function repo(files, message) {
  const dir = mkdtempSync(path.join(tmpdir(), "ci-plan-"));
  const git = (...a) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...a], { cwd: dir, stdio: "pipe" });
  git("init", "-q");
  for (const [f, text] of Object.entries(files)) { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), text); }
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return dir;
}
const run = (args, cwd) => spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: "utf8" });
const out = r => Object.fromEntries(r.stdout.trim().split("\n").map(l => l.split(/=(.*)/s).slice(0, 2)));

test("the command prints full=false for an open spec and full=true for a closed one, from the files and the head commit", () => {
  const a = repo({ "specs/SPEC-058-x.md": "x", "specs/_archive/SPEC-001-y.md": "y" }, "SPEC-058: work");
  const b = repo({ "specs/_archive/SPEC-058-x.md": "x" }, "SPEC-058: close");
  const c = repo({ "specs/SPEC-058-x.md": "x" }, "SPEC-058: work [full ci]");
  try {
    const r = run(["--event", "push", "--branch", "SPEC-058-x", "--cwd", a], ROOT);
    assert.equal(r.status, 0, r.stderr);
    assert.equal(out(r).full, "false");
    assert.equal(out(run(["--event", "push", "--branch", "SPEC-058-x", "--cwd", b], ROOT)).full, "true");
    assert.equal(out(run(["--event", "push", "--branch", "SPEC-058-x", "--cwd", c], ROOT)).full, "true");
    assert.equal(out(run(["--event", "push", "--called", "true", "--branch", "SPEC-058-x", "--cwd", a], ROOT)).full, "true");
    assert.equal(out(run(["--event", "workflow_dispatch", "--branch", "SPEC-058-x", "--cwd", a], ROOT)).full, "true");
    assert.equal(out(run(["--event", "push", "--branch", "master", "--cwd", a], ROOT)).full, "true");
  } finally { for (const d of [a, b, c]) rmSync(d, { recursive: true, force: true }); }
});

test("the command writes its reason to $GITHUB_STEP_SUMMARY when that is set", () => {
  const a = repo({ "specs/SPEC-058-x.md": "x", "specs/_archive/SPEC-001-y.md": "y" }, "SPEC-058: work"), dir = mkdtempSync(path.join(tmpdir(), "ci-plan-sum-")), file = path.join(dir, "summary.md");
  try {
    const r = spawnSync(process.execPath, [SCRIPT, "--event", "push", "--branch", "SPEC-058-x", "--cwd", a], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: file } });
    assert.equal(r.status, 0, r.stderr);
    assert.match(readFileSync(file, "utf8"), /^ci-plan: quick: SPEC-058 is still open/);
    assert.equal(spawnSync(process.execPath, [SCRIPT, "--event", "push", "--branch", "SPEC-058-x", "--cwd", a], { cwd: ROOT, encoding: "utf8", env: { ...process.env, GITHUB_STEP_SUMMARY: path.join(dir, "no", "such", "file") } }).status, 0, "an unwritable summary never fails the job");
  } finally { for (const d of [a, dir]) rmSync(d, { recursive: true, force: true }); }
});

test("the command never fails and never says quick when it cannot read: no repository, a missing folder, no arguments", () => {
  const empty = mkdtempSync(path.join(tmpdir(), "ci-plan-none-"));
  try {
    for (const args of [["--event", "push", "--branch", "SPEC-058-x", "--cwd", empty], ["--event", "push", "--branch", "SPEC-058-x", "--cwd", path.join(empty, "nope")], []]) {
      const r = run(args, ROOT);
      assert.equal(r.status, 0, r.stderr);
      assert.equal(out(r).full, "true", args.join(" "));
    }
  } finally { rmSync(empty, { recursive: true, force: true }); }
  assert.equal(plan({ event: "push", branch: "SPEC-058-x", cwd: path.join(empty, "nope") }).full, true);
});
