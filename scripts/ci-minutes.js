// SPEC-014 AC 15: how many Actions minutes the repository uses — measured from the real runs, as GitHub bills a private repository (2,000 a month on the Free plan):
// every job is rounded UP to a whole minute (Linux runners, 1×); a cancelled run bills the time it ran; a skipped job bills nothing.
//   node scripts/ci-minutes.js [--days 14] [--repo Andrei-Danilin/bebebe-game] [--json]
// A public repository's own timing endpoint (`actions/runs/<id>/timing`) says 0 billable ms, so the durations come from the jobs (started_at → completed_at).
// Needs the GitHub CLI logged in (`gh auth status`). Prints a table of the workflows (runs, minutes per run, minutes in the window) and the estimate for 30 days at that pace.
const { spawnSync } = require("child_process");

const gh = (args, tries = 4) => {
  for (let i = 1; ; i++) {
    const r = spawnSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, shell: process.platform === "win32" });
    if (r.status === 0) return JSON.parse(r.stdout || "null");
    if (i >= tries) throw new Error(`gh ${args.slice(0, 3).join(" ")} failed: ${(r.stderr || "").trim().slice(0, 300)}`);   // (a TLS timeout now and then: asked again)
  }
};

/** minutes GitHub bills for a list of jobs: each rounded up to the minute; jobs that never started bill nothing */
function billedMinutes(jobs) {
  let min = 0;
  for (const j of jobs) {
    if (!j.started_at || !j.completed_at) continue;
    const s = (Date.parse(j.completed_at) - Date.parse(j.started_at)) / 1000;
    if (Number.isFinite(s) && s > 0) min += Math.ceil(s / 60);
  }
  return min;
}

/** the table from [{ workflow, event, branch, id, minutes, conclusion }] over `days`, and the estimate for 30 days */
function summarise(runs, days) {
  const by = {};
  for (const r of runs) {
    const key = `${r.workflow} (${r.event})`;
    const b = (by[key] ??= { runs: 0, minutes: 0, cancelled: 0, failed: 0 });
    b.runs++; b.minutes += r.minutes;
    if (r.conclusion === "cancelled") b.cancelled++;
    if (r.conclusion === "failure") b.failed++;
  }
  const rows = Object.entries(by).map(([k, v]) => ({ workflow: k, ...v, minutesPerRun: v.runs ? Math.round(v.minutes / v.runs) : 0 }));
  const total = rows.reduce((a, r) => a + r.minutes, 0);
  return { days, runs: runs.length, minutesInWindow: total, rows, estimatePer30Days: Math.round((total * 30) / days) };
}

function collect({ repo, days, workflows = ["tests.yml", "pages.yml", "release.yml", "balance.yml"] }) {
  const since = Date.now() - days * 86_400_000, out = [];
  for (const wf of workflows) {
    let list;
    try { list = gh(["run", "list", "--repo", repo, "--workflow", wf, "--limit", "300", "--json", "databaseId,event,headBranch,createdAt,conclusion"]); } catch { continue; }   // a workflow that is gone (renamed) has no runs
    for (const r of list) {
      if (Date.parse(r.createdAt) < since) continue;
      const jobs = gh(["api", `repos/${repo}/actions/runs/${r.databaseId}/jobs?per_page=100`, "--jq", ".jobs"]);
      out.push({ workflow: wf, event: r.event, branch: r.headBranch, id: r.databaseId, minutes: billedMinutes(Array.isArray(jobs) ? jobs : []), conclusion: r.conclusion });
    }
  }
  return out;
}

module.exports = { billedMinutes, summarise, collect };

if (require.main === module) {
  const opt = (n, d) => { const i = process.argv.indexOf(n); return i < 0 ? d : process.argv[i + 1]; };
  const days = Number(opt("--days", 14)), repo = opt("--repo", "Andrei-Danilin/bebebe-game");
  const runs = collect({ repo, days }), s = summarise(runs, days);
  if (process.argv.includes("--json")) console.log(JSON.stringify({ ...s, runs: undefined, runCount: s.runs, perRun: runs }, null, 1));
  else {
    console.log(`last ${days} days of ${repo}: ${s.runs} runs, ${s.minutesInWindow} billable minutes (jobs rounded up to the minute)`);
    for (const r of s.rows) console.log(`  ${r.workflow.padEnd(32)} ${String(r.runs).padStart(3)} runs  ${String(r.minutes).padStart(5)} min  ${String(r.minutesPerRun).padStart(4)} min/run  (${r.cancelled} cancelled, ${r.failed} failed)`);
    console.log(`at this pace: ${s.estimatePer30Days} minutes per 30 days`);
  }
}
