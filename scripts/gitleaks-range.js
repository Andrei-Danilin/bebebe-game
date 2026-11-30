// SPEC-053 AC 1: which commits does the per-push gitleaks scan? Prints a `git log` range for `gitleaks git --log-opts=<range>`: only what this push (or pull request) brings, never the whole history
// (the weekly security.yml scans that). Node built-ins only; the logic is exported for tests/core/security-config.test.mjs.
//   node scripts/gitleaks-range.js --event push|pull_request|workflow_dispatch [--before <sha>] [--after <sha>] [--base <sha>] [--default-branch master]
//   push: <before>..<after>; a new branch (before is all zeros) or a before that this clone does not know (a forced push): origin/<default>..<after>;
//   pull_request: <base>..<after> (the PR's base sha and head sha); anything else: origin/<default>..HEAD.
const { spawnSync } = require("child_process");

const ZEROS = /^0+$/;
const known = sha => spawnSync("git", ["cat-file", "-e", `${sha}^{commit}`]).status === 0;

/**
 * @param {{ event?: string, before?: string, after?: string, base?: string, defaultBranch?: string, exists?: (sha: string) => boolean }} o
 */
function range({ event = "", before = "", after = "", base = "", defaultBranch = "master", exists = known } = {}) {
  const main = `origin/${defaultBranch}`, head = after || "HEAD";
  if (event === "push") return before && !ZEROS.test(before) && exists(before) ? `${before}..${head}` : `${main}..${head}`;
  if (event === "pull_request") return base && exists(base) ? `${base}..${head}` : `${main}..${head}`;
  return `${main}..HEAD`;
}

module.exports = { range };

if (require.main === module) {
  const opt = n => { const i = process.argv.indexOf(n); return i < 0 ? "" : process.argv[i + 1] || ""; };
  console.log(range({ event: opt("--event"), before: opt("--before"), after: opt("--after"), base: opt("--base"), defaultBranch: opt("--default-branch") || "master" }));
}
