// SPEC-053 AC 1: which commits does the per-push gitleaks scan? Prints the `git log` options for `gitleaks git --log-opts=<options>`: everything the pushed BRANCH has that master does not — never the whole history
// (the weekly security.yml scans that). Not just `before..after`: tests.yml cancels a superseded run, so a commit of a cancelled push would never be scanned (review fix, SPEC-053); the next push rescans the whole branch.
// `-m` makes a merge commit's own changes (a conflict resolution, an "evil merge") part of the scan: without it `git log -p` shows a merge as empty. Node built-ins only; the logic is exported for tests/core/security-config.test.mjs.
//   node scripts/gitleaks-range.js --event push|pull_request|workflow_dispatch [--before <sha>] [--after <sha>] [--base <sha>] [--default-branch master]
//   push / dispatch: origin/<default>..<after>; when this clone has no origin/<default> (a shallow one): <before>..<after>, and with no usable before the whole of <after> (scans more, never less);
//   pull_request: <base>..<after> (the PR's base sha and head sha), else origin/<default>..<after>.
const { spawnSync } = require("child_process");

const ZEROS = /^0+$/;
const known = sha => spawnSync("git", ["cat-file", "-e", `${sha}^{commit}`]).status === 0;

/**
 * @param {{ event?: string, before?: string, after?: string, base?: string, defaultBranch?: string, exists?: (sha: string) => boolean }} o
 */
function range({ event = "", before = "", after = "", base = "", defaultBranch = "master", exists = known } = {}) {
  const main = `origin/${defaultBranch}`, head = after || "HEAD", opts = "-m";
  if (event === "pull_request" && base && exists(base)) return `${opts} ${base}..${head}`;
  if (exists(main)) return `${opts} ${main}..${head}`;
  if (event === "push" && before && !ZEROS.test(before) && exists(before)) return `${opts} ${before}..${head}`;   // fallback: no master here
  return `${opts} ${head}`;
}

module.exports = { range };

if (require.main === module) {
  const opt = n => { const i = process.argv.indexOf(n); return i < 0 ? "" : process.argv[i + 1] || ""; };
  console.log(range({ event: opt("--event"), before: opt("--before"), after: opt("--after"), base: opt("--base"), defaultBranch: opt("--default-branch") || "master" }));
}
