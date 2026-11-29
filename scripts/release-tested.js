// SPEC-058 AC 5: has the tree that this push to `master` deploys already been tested by a full Tests run on the spec branch? The `resolve` job of release.yml runs it
// (output `tested`); the `test` job is skipped when it says `true` (and every job after it accepts that skip, nothing else).
//   node scripts/release-tested.js --event <github.event_name> [--cwd <repo>]
//     → prints `tested=true|false` and `reason=…` (the workflow appends them to $GITHUB_OUTPUT); the reasoning goes to stderr. It never fails: any doubt is `tested=false`, the full suite.
// tested=true only when ALL hold for the commit M that is checked out:
//   - the event is a push (not a dispatch, a rollback, a `ref` input, a farewell);
//   - M has two parents and M^{tree} equals (M^2)^{tree}: the merge changed nothing compared with the branch head the run tested;
//   - a completed SUCCESSFUL Tests run of M^2 exists (`gh run list --workflow tests.yml --commit M^2 --status success`) whose `report` job ("merge reports") concluded success:
//     a quick run skips that job, so this proves the run was a full one.
// A revert pushed to master (one parent), a Dependabot `deps:` merge (its run is on another sha), a master that moved after the close push (the tree differs) and any API error are false.
// Node built-ins only (it runs in `resolve` before anything is installed); `gh` is the runner's, authenticated by GH_TOKEN, and needs `actions: read`.
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
/** the name of tests.yml's `report` job as the API shows it */
const REPORT_JOBS = ["merge reports"];
const WORKFLOW = "tests.yml";

const runner = (cmd, cwd) => args => {
  const r = spawnSync(cmd, args, { cwd, encoding: "utf8", maxBuffer: 1 << 24 });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")}: ${(r.stderr || "").trim().split("\n")[0] || `exit ${r.status}`}`);
  return r.stdout;
};

/**
 * The decision. git(args) and gh(args) return stdout or throw (injected: the command passes the real ones, the tests fakes).
 * @returns {{ tested: boolean, reason: string }}
 */
function check({ event, git, gh }) {
  try {
    if (event !== "push") return { tested: false, reason: `the event is ${event || "unknown"}, not a push to master: the full suite runs` };
    const sha = git(["rev-parse", "HEAD"]).trim();
    const parents = git(["rev-list", "--parents", "-n", "1", sha]).trim().split(/\s+/).slice(1);
    if (parents.length !== 2) return { tested: false, reason: `${sha.slice(0, 7)} has ${parents.length} parent${parents.length === 1 ? "" : "s"}, not a merge of a branch: the full suite runs` };
    const tree = git(["rev-parse", `${sha}^{tree}`]).trim(), branchTree = git(["rev-parse", `${parents[1]}^{tree}`]).trim();
    if (tree !== branchTree) return { tested: false, reason: `the merge changed the tree compared with the branch head ${parents[1].slice(0, 7)} (master moved?): the full suite runs` };
    const runs = JSON.parse(gh(["run", "list", "--workflow", WORKFLOW, "--commit", parents[1], "--status", "success", "--json", "databaseId", "--limit", "20"]));
    if (!Array.isArray(runs) || !runs.length) return { tested: false, reason: `no successful Tests run of ${parents[1].slice(0, 7)}: the full suite runs` };
    for (const r of runs) {
      const jobs = JSON.parse(gh(["run", "view", String(r.databaseId), "--json", "jobs"])).jobs || [];
      if (jobs.some(j => REPORT_JOBS.includes(j.name) && j.conclusion === "success")) {
        return { tested: true, reason: `the tree is exactly the tested tree of ${parents[1].slice(0, 7)}: full Tests run ${r.databaseId} was green (its report job succeeded)` };
      }
    }
    return { tested: false, reason: `the Tests runs of ${parents[1].slice(0, 7)} (${runs.map(r => r.databaseId).join(", ")}) were quick ones, none had a successful report job: the full suite runs` };
  } catch (e) {
    return { tested: false, reason: `could not tell (${e && e.message ? e.message : "an error"}): the full suite runs` };
  }
}

module.exports = { check, REPORT_JOBS };

if (require.main === module) {
  const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const cwd = path.resolve(arg("--cwd") || ROOT);
  const d = check({ event: arg("--event"), git: runner("git", cwd), gh: runner("gh", cwd) });
  console.error(`release-tested: tested=${d.tested}: ${d.reason}`);
  console.log(`tested=${d.tested}`);
  console.log(`reason=${d.reason.replace(/[\r\n]+/g, " ")}`);
}
