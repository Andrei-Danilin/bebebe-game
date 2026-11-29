// SPEC-058 AC 5: has the tree that this push to `master` deploys already been tested by a full Tests run on the spec branch? The `resolve` job of release.yml runs it
// (output `tested`); the `test` job is skipped when it says `true` (and every job after it accepts that skip, nothing else).
//   node scripts/release-tested.js --event <github.event_name> [--cwd <repo>]
//     → prints `tested=true|false` and `reason=…` (the workflow appends them to $GITHUB_OUTPUT); the reasoning goes to stderr. It never fails: any doubt is `tested=false`, the full suite.
// tested=true only when ALL hold for the commit M that is checked out:
//   - the event is a push (not a dispatch, a rollback, a `ref` input, a farewell);
//   - M has two parents and M^{tree} equals (M^2)^{tree}: the merge changed nothing compared with the branch head the run tested;
//   - the NEWEST FULL Tests run that checked out exactly M^2 (event push or workflow_dispatch: a pull_request run tested refs/pull/N/merge) is completed, successful, and its `report` job
//     ("merge reports") concluded success: a quick run skips that job, so a quick run is passed over; an older green run never outvotes a newer red one (D-15).
//   node scripts/release-tested.js --commit <sha>   → full_green=true|false, exit 0|1: the merge gate by hand — does that commit have a green FULL run? (CLAUDE.md step 7)
// A revert pushed to master (one parent), a Dependabot `deps:` merge (its run is on another sha), a master that moved after the close push (the tree differs) and any API error are false.
// Node built-ins only (it runs in `resolve` before anything is installed); `gh` is the runner's, authenticated by GH_TOKEN, and needs `actions: read`.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
/** the name of tests.yml's `report` job as the API shows it */
const REPORT_JOBS = ["merge reports"];
const WORKFLOW = "tests.yml";

const runner = (cmd, cwd, prefix = []) => args => {
  const r = spawnSync(cmd, [...prefix, ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 24 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")}: ${(r.stderr || "").trim().split("\n")[0] || `exit ${r.status}`}`);
  return r.stdout;
};

const short = sha => String(sha).slice(0, 7);
/** the events of a Tests run that checked out exactly the pushed commit (a pull_request run tested refs/pull/N/merge, another tree) */
const SAME_TREE_EVENTS = ["push", "workflow_dispatch"];

/**
 * Does commit `sha` have a green FULL Tests run? The NEWEST full run decides (an older green one never outvotes a newer red one, D-15): runs of this commit are taken newest first,
 * only those that checked out exactly `sha` (events push, workflow_dispatch); a quick run (its report job skipped, or none) is passed over; the first full one must be completed,
 * successful and have a successful report job. A full run still running, red or cancelled gives false; so does ANY newest run that is cancelled, even one cancelled before its report
 * job (conservative: a cancelled run is not evidence either way, and an older green run must not stand in for it).
 * gh(args) returns stdout or throws. @returns {{ green: boolean, reason: string, run?: number }}
 */
function fullGreen({ sha, gh }) {
  try {
    const all = JSON.parse(gh(["run", "list", "--workflow", WORKFLOW, "--commit", sha, "--json", "databaseId,event,status,conclusion,createdAt", "--limit", "30"]));
    if (!Array.isArray(all)) return { green: false, reason: `the run list of ${short(sha)} is not a list` };
    const runs = all.filter(r => SAME_TREE_EVENTS.includes(r.event)).sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    if (!runs.length) return { green: false, reason: `no Tests run of ${short(sha)} that checked out this commit (push or dispatch; ${all.length} other)` };
    for (const r of runs) {
      // a run that is still going cannot be judged (its report job does not even exist yet, so it would look like a quick run): wait for it, do not fall back to an older one
      if (r.status !== "completed") return { green: false, run: r.databaseId, reason: `run ${r.databaseId} of ${short(sha)} is still ${r.status || "running"}` };
      if (r.conclusion === "cancelled") return { green: false, run: r.databaseId, reason: `the newest run ${r.databaseId} of ${short(sha)} was cancelled` };
      const jobs = JSON.parse(gh(["run", "view", String(r.databaseId), "--json", "jobs"])).jobs || [];
      const report = jobs.find(j => REPORT_JOBS.includes(j.name));
      if (!report || report.conclusion === "skipped") continue;   // a quick run: its shards and report are skipped
      if (r.status === "completed" && r.conclusion === "success" && report.conclusion === "success") return { green: true, run: r.databaseId, reason: `full Tests run ${r.databaseId} of ${short(sha)} is green (its report job succeeded)` };
      return { green: false, run: r.databaseId, reason: `the newest full run ${r.databaseId} of ${short(sha)} is not green (${r.status}/${r.conclusion || "no conclusion"}, report ${report.conclusion || "not finished"})` };
    }
    return { green: false, reason: `the Tests runs of ${short(sha)} (${runs.map(r => r.databaseId).join(", ")}) were all quick ones: no full run` };
  } catch (e) {
    return { green: false, reason: `could not tell (${e && e.message ? e.message : "an error"})` };
  }
}

/**
 * The decision. git(args) and gh(args) return stdout or throw (injected: the command passes the real ones, the tests fakes).
 * @returns {{ tested: boolean, reason: string }}
 */
function check({ event, git, gh }) {
  try {
    if (event !== "push") return { tested: false, reason: `the event is ${event || "unknown"}, not a push to master: the full suite runs` };
    const sha = git(["rev-parse", "HEAD"]).trim();
    const parents = git(["rev-list", "--parents", "-n", "1", sha]).trim().split(/\s+/).slice(1);
    if (parents.length !== 2) return { tested: false, reason: `${short(sha)} has ${parents.length} parent${parents.length === 1 ? "" : "s"}, not a merge of a branch: the full suite runs` };
    const tree = git(["rev-parse", `${sha}^{tree}`]).trim(), branchTree = git(["rev-parse", `${parents[1]}^{tree}`]).trim();
    if (tree !== branchTree) return { tested: false, reason: `the merge changed the tree compared with the branch head ${short(parents[1])} (master moved?): the full suite runs` };
    const g = fullGreen({ sha: parents[1], gh });
    return g.green
      ? { tested: true, reason: `the tree is exactly the tested tree of ${short(parents[1])}: ${g.reason}` }
      : { tested: false, reason: `${g.reason}: the full suite runs` };
  } catch (e) {
    return { tested: false, reason: `could not tell (${e && e.message ? e.message : "an error"}): the full suite runs` };
  }
}

module.exports = { check, fullGreen, REPORT_JOBS };

if (require.main === module) {
  const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const cwd = path.resolve(arg("--cwd") || ROOT);
  const oneLine = text => text.replace(/[\r\n]+/g, " ");
  const summary = line => { if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, line + "\n"); } catch { /* the summary is a courtesy */ } } };
  // a test hook: RELEASE_TESTED_GH_JS = a JavaScript file that plays `gh` (a fake .cmd is not runnable without a shell on Windows)
  const gh = process.env.RELEASE_TESTED_GH_JS ? runner(process.execPath, cwd, [process.env.RELEASE_TESTED_GH_JS]) : runner("gh", cwd);
  if (arg("--commit")) {
    // the merge gate by hand: does this commit have a green FULL run? exit 0 = yes, 1 = no (the close run: CLAUDE.md step 7)
    const g = fullGreen({ sha: arg("--commit"), gh });
    console.error(`release-tested: full_green=${g.green}: ${g.reason}`);
    console.log(`full_green=${g.green}`);
    console.log(`reason=${oneLine(g.reason)}`);
    process.exit(g.green ? 0 : 1);
  }
  const d = check({ event: arg("--event"), git: runner("git", cwd), gh });
  console.error(`release-tested: tested=${d.tested}: ${d.reason}`);
  summary(`release-tested: tested=${d.tested}: ${oneLine(d.reason)}`);
  console.log(`tested=${d.tested}`);
  console.log(`reason=${oneLine(d.reason)}`);
}
