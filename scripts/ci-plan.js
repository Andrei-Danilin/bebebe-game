// SPEC-058 AC 1: the `plan` job of tests.yml — does this run test everything (full) or only the quick set (quick: lint, quality, typecheck, core, online, stall and security; the 10 Playwright shards and the
// merged report are skipped)? Most pushes of a spec branch are quick; the whole suite runs once per spec, on the close push, and on everything that is not a push of a spec branch.
//   node scripts/ci-plan.js --event <github.event_name> [--called true|false] [--branch <name>] [--cwd <repo>]
//     → prints `full=true|false` and `reason=…` (the workflow appends them to $GITHUB_OUTPUT); the reasoning goes to stderr.
// FULL when any of these holds:
//   - the event is not a push (pull_request = Dependabot, workflow_dispatch, …), or tests.yml was called from another workflow (release.yml: `--called true`);
//   - the head commit message contains `[full ci]`;
//   - the branch is `SPEC-NNN-…` and its spec is CLOSED in this tree: no specs/SPEC-NNN-*.md and a specs/_archive/SPEC-NNN-*.md (what the `SPEC-NNN: close` commit makes; still true on
//     the merge of master that follows it, so every push after the close is full);
//   - anything cannot be decided (an unknown branch name, a spec with no file, a git or file error): the answer is full, never quick.
// Node built-ins only: the job installs nothing.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const MARKER = /\[full ci\]/i;

/** "SPEC-058-faster-ci" → "SPEC-058"; null for any other branch name */
function specNumber(branch) {
  const m = /^(SPEC-\d+)-/.exec(String(branch ?? ""));
  return m ? m[1] : null;
}
const hasSpecFile = (names, spec) => (names || []).some(n => n.startsWith(`${spec}-`) && n.endsWith(".md"));
/** closed in this tree: no file in specs/, one in specs/_archive/ (files = { specs: [names], archive: [names] }) */
function isClosed(spec, files) {
  return !!files && !hasSpecFile(files.specs, spec) && hasSpecFile(files.archive, spec);
}

/**
 * The decision, pure. event: github.event_name; called: tests.yml runs as a workflow_call of another workflow; branch: the pushed branch; message: the head commit message;
 * files: the names in specs/ and specs/_archive/ (null when they could not be read).
 * @returns {{ full: boolean, reason: string }}
 */
function decide({ event, called = false, branch, message, files } = {}) {
  if (called) return { full: true, reason: "full: called from another workflow (the release train tests the commit it deploys)" };
  if (event !== "push") return { full: true, reason: `full: the event is ${event || "unknown"}, not a push` };
  if (MARKER.test(String(message ?? ""))) return { full: true, reason: "full: the head commit message says [full ci]" };
  const spec = specNumber(branch);
  if (!spec) return { full: true, reason: `full: ${branch ? `"${branch}"` : "no branch"} is not a SPEC-NNN-* branch, cannot tell` };
  if (!files) return { full: true, reason: "full: the specs folders could not be read, cannot tell" };
  if (isClosed(spec, files)) return { full: true, reason: `full: ${spec} is closed in this tree (archived, no file in specs/): the merge gate` };
  if (!hasSpecFile(files.specs, spec)) return { full: true, reason: `full: ${spec} has no file in specs/ or specs/_archive/, cannot tell` };
  return { full: false, reason: `quick: ${spec} is still open in this tree; the full suite runs on its close push` };
}

const names = dir => { try { return fs.readdirSync(dir); } catch { return null; } };
/** reads the head commit message and the spec files of `cwd`, then decides; never throws, any failure is full */
function plan({ event, called = false, branch, cwd = ROOT } = {}) {
  try {
    if (called || event !== "push") return decide({ event, called, branch });   // no need to read anything
    const git = spawnSync("git", ["log", "-1", "--format=%B", "HEAD"], { cwd, encoding: "utf8" });
    if (git.status !== 0) return { full: true, reason: "full: git could not read the head commit, cannot tell" };
    const specs = names(path.join(cwd, "specs")), archive = names(path.join(cwd, "specs", "_archive"));
    return decide({ event, called, branch, message: git.stdout, files: specs && archive ? { specs, archive } : null });
  } catch (e) {
    return { full: true, reason: `full: ${e && e.message ? e.message : "an error"}, cannot tell` };
  }
}

module.exports = { decide, specNumber, isClosed, plan };

if (require.main === module) {
  const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const d = plan({ event: arg("--event"), called: arg("--called") === "true", branch: arg("--branch"), cwd: path.resolve(arg("--cwd") || ROOT) });
  console.error(`ci-plan: ${d.reason}`);
  // the reason on the run's summary page (the plan job decides what a whole run does: say why)
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `ci-plan: ${d.reason.replace(/[\r\n]+/g, " ")}\n`); } catch { /* the summary is a courtesy */ } }
  console.log(`full=${d.full}`);
  console.log(`reason=${d.reason.replace(/[\r\n]+/g, " ")}`);
}
