// SPEC-058 AC 8: a static check of the two workflow files, read as text (there is no YAML parser in the repo). It catches a later edit that drops a guard:
//   - release.yml: every job that lists `test` in `needs` accepts a skipped `test` only when `resolve` said `tested == 'true'`; `resolve` may read the Actions API; the test job is skipped on `tested`;
//   - tests.yml: the `plan` job is the first job, and `test` and `report` wait for it and run only on `full`; the quick jobs (lint, typecheck, core, online, stall) do not depend on it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = f => fs.readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// the jobs of a workflow: { id: { text, needs: [...], if, name } } (a job starts at "  id:" under "jobs:", keys at 4 spaces)
function jobsOf(yml) {
  const body = yml.slice(yml.indexOf("\njobs:\n") + 6), jobs = {};
  const starts = [...body.matchAll(/^ {2}([a-z][a-z0-9-]*):\s*$/gm)];
  starts.forEach((m, i) => {
    const text = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : undefined);
    // `needs: x`, `needs: [x, y]` or a block list (`needs:` then `- x` lines)
    const block = /^ {4}needs:[ \t]*\n((?: {6}- .+\n)+)/m.exec(text);
    const needs = block ? block[1].split("\n").filter(Boolean).map(l => l.replace(/^ +- /, "")).join(",") : (text.match(/^ {4}needs:[ \t]*(.+)$/m) || [])[1] || "";
    jobs[m[1]] = {
      text,
      needs: needs.replace(/[[\]]/g, "").split(",").map(x => x.trim()).filter(Boolean),
      if: ((text.match(/^ {4}if:\s*(.+)$/m) || [])[1] || "").trim(),
      name: ((text.match(/^ {4}name:\s*(.+)$/m) || [])[1] || "").trim(),
    };
  });
  return jobs;
}

const GUARD = "needs.test.result == 'success' || (needs.test.result == 'skipped' && needs.resolve.outputs.tested == 'true')";
// the `||` that sit outside every parenthesis of an expression (the `${{ }}` braces are not parentheses; quoted strings are skipped)
function topLevelOr(expr) {
  let depth = 0, quote = false, n = 0;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c === "'") quote = !quote;
    else if (quote) continue;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "|" && expr[i + 1] === "|" && depth === 0) { n++; i++; }
  }
  return n;
}

test("release.yml: every job after `test` accepts success, or skipped only when resolve said tested", () => {
  const jobs = jobsOf(read("release.yml"));
  const after = Object.entries(jobs).filter(([, j]) => j.needs.includes("test"));
  assert.deepEqual(after.map(([id]) => id), ["staging", "production", "deploy-site"], "the jobs that wait for the tests (a new one must be guarded too)");
  for (const [id, j] of after) {
    assert.ok(j.needs.includes("resolve"), `${id} needs resolve (it reads resolve's output)`);
    assert.ok(j.if.includes("!cancelled()"), `${id}: !cancelled() (a skipped test must not skip the job)`);
    assert.ok(j.if.includes(`(${GUARD})`), `${id}: the guarded test condition, parenthesised (an && after an unparenthesised || would bind to the wrong side)`);
    assert.equal(topLevelOr(j.if), 0, `${id}: no top-level || outside parentheses: the guard is one && term`);
    assert.ok(j.if.includes("needs.build.result == 'success'"), `${id}: a green build`);
    assert.equal((j.if.match(/needs\.test\.result/g) || []).length, 2, `${id}: test.result is read only inside the guard`);
  }
  // the old conditions stay
  assert.ok(jobs.staging.if.includes("needs.resolve.outputs.online == 'true'"));
  assert.ok(jobs.production.if.includes("needs.resolve.outputs.online == 'true'") && jobs.production.if.includes("needs.staging.result == 'success'"));
  for (const s of ["staging", "production"]) assert.ok(jobs["deploy-site"].if.includes(`contains(fromJSON('["success","skipped"]'), needs.${s}.result)`), `deploy-site: ${s} success or skipped`);
  // nothing else waits for test, and nothing reads test.result outside these three
  const y = read("release.yml");
  assert.equal((y.match(/needs\.test\.result/g) || []).length, 6, "three jobs × (success, skipped)");
});

test("release.yml: every job downstream of `test` or `deploy-site`, directly or through another job, has an explicit result condition (a skip up the chain must not skip it silently)", () => {
  const jobs = jobsOf(read("release.yml"));
  const down = new Set(["test", "deploy-site"]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [id, j] of Object.entries(jobs)) if (!down.has(id) && id !== "farewell" && j.needs.some(n => down.has(n))) { down.add(id); grew = true; }
  }
  assert.deepEqual([...down].filter(id => !["test", "deploy-site"].includes(id)).sort(), ["live-smoke", "production", "staging"].sort(), "the jobs that wait, directly or not, for test or deploy-site");
  for (const id of down) {
    if (id === "test") continue;
    const j = jobs[id];
    assert.ok(j.if.includes("!cancelled()"), `${id}: !cancelled() — without it a skipped need skips the job`);
    for (const n of j.needs.filter(n => down.has(n))) assert.ok(j.if.includes(`needs.${n}.result`), `${id}: says what it accepts of ${n} (skipped is not the same as success)`);
  }
  assert.equal(jobs["live-smoke"].if, "${{ !cancelled() && needs.deploy-site.result == 'success' }}", "only a deployed site is smoked");
  // the block-list form of needs is read too
  assert.deepEqual(jobsOf("\njobs:\n  a:\n    needs:\n      - x\n      - y\n    runs-on: z\n").a.needs, ["x", "y"]);
});

test("release.yml: resolve may read the Actions API (job-level), says `tested`, and the test job is skipped on it (and on a farewell)", () => {
  const y = read("release.yml"), jobs = jobsOf(y);
  assert.match(jobs.resolve.text, /\n {4}permissions:\n {6}contents: read\n {6}actions: read\n/, "resolve: actions: read, on this job only");
  assert.equal((y.match(/^ +actions: read$/gm) || []).length, 1, "actions: read nowhere else");
  assert.match(y, /\npermissions:\n {2}contents: read\n/, "the workflow default stays contents: read");
  assert.match(jobs.resolve.text, /tested: \$\{\{ steps\.tested\.outputs\.tested \}\}/);
  assert.match(jobs.resolve.text, /- id: tested\n[\s\S]*?GH_TOKEN: \$\{\{ github\.token \}\}[\s\S]*?node scripts\/release-tested\.js --event "\$EVENT"/);
  assert.match(jobs.resolve.text, /\|\| echo "tested=false" >> "\$GITHUB_OUTPUT"/, "a ref from before this script (a rollback) has none: tested=false, the full suite");
  assert.equal(jobs.test.if, "${{ !inputs.farewell && needs.resolve.outputs.tested != 'true' }}");
  assert.ok(jobs.test.text.includes("uses: ./.github/workflows/tests.yml"));
  assert.equal(jobs.build.if, "${{ !inputs.farewell }}", "the build is never skipped by tested");
});

test("tests.yml: the plan job is first and decides; test and report wait for it and run only when it says full; the quick jobs do not wait", () => {
  const y = read("tests.yml"), jobs = jobsOf(y);
  assert.equal(Object.keys(jobs)[0], "plan", "plan is the first job");
  assert.deepEqual(Object.keys(jobs), ["plan", "lint", "typecheck", "core", "online", "stall", "test", "report"]);
  assert.match(jobs.plan.text, /outputs:\n {6}full: \$\{\{ steps\.plan\.outputs\.full \}\}/);
  assert.match(jobs.plan.text, /node scripts\/ci-plan\.js --event "\$EVENT" --called "\$CALLED" --branch "\$BRANCH"/);
  assert.match(jobs.plan.text, /CALLED: \$\{\{ github\.workflow != 'Tests' \|\| inputs\.ref != '' \}\}/, "called from release.yml (the caller's workflow name, or its ref input) is full");
  assert.match(jobs.plan.text, /\|\| echo "full=true" >> "\$GITHUB_OUTPUT"/, "no script at the checked-out ref (a rollback) means full");
  assert.deepEqual(jobs.test.needs, ["plan"]);
  assert.equal(jobs.test.if, "${{ needs.plan.outputs.full != 'false' }}", "a missing output (plan failed to say) means full");
  assert.deepEqual(jobs.report.needs, ["plan", "test"]);
  assert.equal(jobs.report.if, "${{ !cancelled() && needs.plan.outputs.full != 'false' }}");
  for (const q of ["lint", "typecheck", "core", "online", "stall"]) {
    assert.deepEqual(jobs[q].needs, [], `${q} always runs, as today`);
    assert.equal(jobs[q].if, "", `${q} has no condition`);
  }
});

test("tests.yml: the job names are the same as before (gh run watch, the report job the release train looks for)", () => {
  const jobs = jobsOf(read("tests.yml"));
  assert.deepEqual([jobs.lint.name, jobs.typecheck.name, jobs.core.name, jobs.online.name, jobs.stall.name, jobs.test.name, jobs.report.name],
    ["lint", "typecheck", "core (Node)", "online (Node + wrangler)", "stall guard (Node)", "shard ${{ matrix.shard }}/10", "merge reports"]);
});
