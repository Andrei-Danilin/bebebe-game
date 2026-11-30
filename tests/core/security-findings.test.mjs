// SPEC-053 AC 3 / 4 / 5 / 7 / 14: scripts/security-findings.js on fixtures (no network, no gh): the reports of OSV-Scanner, Semgrep and gitleaks become findings, and the issues are found again by their title.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { fromOsv, fromSemgrep, fromGitleaks, summary, fileIssue, fileIssues, MARK, quote, semgrepHealth, healthSummary } = createRequire(import.meta.url)("../../scripts/security-findings.js");

const osv = (...pkgs) => ({ results: [{ source: { path: "/home/runner/work/x/x/package-lock.json", type: "lockfile" }, packages: pkgs }] });
const pkg = (name, id, score, severity = "HIGH") => ({
  package: { name, version: "1.0.0", ecosystem: "npm" },
  vulnerabilities: [{ id, aliases: ["CVE-2026-1"], summary: `${name} is bad`, database_specific: { severity } }],
  groups: [{ ids: [id], aliases: [id, "CVE-2026-1"], max_severity: score }],
});

test("OSV: one finding per advisory and package, a CVSS score of 7 or more is ERROR, lower is WARNING; both open an issue", () => {
  const f = fromOsv(osv(pkg("three", "GHSA-aaaa-bbbb-cccc", "7.5"), pkg("minimatch", "GHSA-dddd-eeee-ffff", "6.9", "MODERATE")));
  assert.deepEqual(f.map(x => [x.title, x.level, x.issue, x.label]), [
    ["security: GHSA-aaaa-bbbb-cccc in three (npm)", "ERROR", true, "security"],
    ["security: GHSA-dddd-eeee-ffff in minimatch (npm)", "WARNING", true, "security"],
  ]);
  assert.match(f[0].body, /https:\/\/osv\.dev\/GHSA-aaaa-bbbb-cccc/);
  assert.ok(f[0].body.endsWith(MARK));
  assert.deepEqual(fromOsv({ results: [] }), []);
  assert.deepEqual(fromOsv(null), []);
});

test("OSV: a score missing from the group falls back to the advisory's own severity word; the same advisory in two lock files is one issue that names both", () => {
  const noScore = osv({ ...pkg("x", "GHSA-1111-2222-3333", undefined, "CRITICAL") });
  assert.equal(fromOsv(noScore)[0].level, "ERROR");
  const two = { results: [osv(pkg("three", "GHSA-aaaa-bbbb-cccc", "7.5")).results[0], { source: { path: "/r/online/package-lock.json" }, packages: [pkg("three", "GHSA-aaaa-bbbb-cccc", "7.5")] }] };
  const f = fromOsv(two);
  assert.equal(f.length, 1);
  assert.match(f[0].body, /Also in `three@1\.0\.0`/);
});

test("OSV: the throw-away lock file of the vendored code is named as such", () => {
  const r = osv(pkg("three", "GHSA-aaaa-bbbb-cccc", "7.5"));
  r.results[0].source.path = "/home/runner/work/_temp/vendored/package-lock.json";
  assert.match(fromOsv(r)[0].body, /security\/vendored\.json \(vendored code\)/);
});

const sg = (rule, level, path, line) => ({ check_id: `security.semgrep.${rule}`, path, start: { line }, extra: { severity: level, message: "do not\n  do this" } });

test("Semgrep: one finding per rule and file; ERROR opens an issue and fails, WARNING only goes to the summary; a count of lines is shown", () => {
  const f = fromSemgrep({ results: [sg("bebebe-no-innerhtml-with-data", "ERROR", "src/client/a.js", 12), sg("bebebe-no-innerhtml-with-data", "ERROR", "src/client/a.js", 3),
    sg("regex_dos", "WARNING", "scripts/x.js", 5), sg("bebebe-no-eval", "ERROR", "src\\core\\b.js", 1)] });
  assert.deepEqual(f.map(x => [x.title, x.level, x.issue]), [
    ["security: semgrep bebebe-no-innerhtml-with-data in src/client/a.js", "ERROR", true],
    ["security: semgrep regex_dos in scripts/x.js", "WARNING", false],
    ["security: semgrep bebebe-no-eval in src/core/b.js", "ERROR", true],
  ]);
  assert.match(f[0].body, /line\(s\) 3, 12/);
  assert.match(f[0].body, /do not do this/, "the rule's message, on one line");
  assert.deepEqual(fromSemgrep({}), []);
});

test("gitleaks: one finding per rule, file and commit, always ERROR; the value is never in the finding", () => {
  const leak = { RuleID: "generic-api-key", File: "src/x.js", StartLine: 4, Commit: "0123456789abcdef", Description: "Generic API Key", Secret: "REDACTED", Match: "key = REDACTED" };
  const f = fromGitleaks([leak, { ...leak, StartLine: 9 }, { ...leak, File: "a\\b.js" }]);
  assert.equal(f.length, 2);
  assert.equal(f[0].title, "security: possible secret (generic-api-key) in src/x.js at 01234567");
  assert.equal(f[0].level, "ERROR");
  assert.ok(!JSON.stringify(f).includes("key = REDACTED") && !JSON.stringify(f).includes("Match"));
  assert.deepEqual(fromGitleaks(null), []);
  assert.deepEqual(fromGitleaks([]), []);
});

test("summary: a table of findings, or none", () => {
  assert.match(summary("osv", []), /No findings/);
  const s = summary("semgrep", fromSemgrep({ results: [sg("regex_dos", "WARNING", "a|b.js", 1)] }));
  assert.match(s, /\| WARNING \| security: semgrep regex_dos in a\\|b\.js \| summary only \|/);
});

// a fake `gh`: records the calls, answers `issue list` from a list of open issues
function fakeGh(open = []) {
  const calls = [];
  const gh = args => {
    calls.push(args);
    if (args[0] === "issue" && args[1] === "list") return { status: 0, stdout: JSON.stringify(open) };
    return { status: 0, stdout: "" };
  };
  return { gh, calls };
}
const F = (o = {}) => ({ title: "security: GHSA-x in three (npm)", body: "body\n\n" + MARK, level: "ERROR", label: "security", issue: true, ...o });

test("issues: a new finding opens one issue with its label; a second run with the same finding changes nothing; a changed body updates it", () => {
  let g = fakeGh([]);
  assert.equal(fileIssue(F(), g.gh), "created");
  const create = g.calls.find(c => c[1] === "create");
  assert.deepEqual(create.slice(0, 6), ["issue", "create", "--title", "security: GHSA-x in three (npm)", "--body", F().body]);
  assert.deepEqual(create.slice(6), ["--label", "security"]);
  g = fakeGh([{ number: 7, title: F().title, body: F().body }]);
  assert.equal(fileIssue(F(), g.gh), "unchanged");
  assert.equal(g.calls.filter(c => c[1] === "create" || c[1] === "edit").length, 0, "no second issue, no edit");
  g = fakeGh([{ number: 7, title: F().title, body: "old" }]);
  assert.equal(fileIssue(F(), g.gh), "updated");
  assert.deepEqual(g.calls.find(c => c[1] === "edit"), ["issue", "edit", "7", "--body", F().body]);
  g = fakeGh([{ number: 8, title: "security: another", body: "" }]);
  assert.equal(fileIssue(F(), g.gh), "created", "only an exact title is the same issue");
});

test("issues: only findings with issue:true are filed, the label is made first, a failure of one does not stop the others and is reported", () => {
  const g = fakeGh([]);
  const res = fileIssues([F({ title: "a" }), F({ title: "b", issue: false }), F({ title: "c", label: "maintenance" })], g.gh);
  assert.deepEqual([res.created, res.updated, res.unchanged, res.failed.length], [2, 0, 0, 0]);
  assert.deepEqual(g.calls.filter(c => c[0] === "label").map(c => c[2]).sort(), ["maintenance", "security"]);
  const bad = args => (args[1] === "create" ? { status: 1, stderr: "boom" } : { status: 0, stdout: "[]" });
  const r2 = fileIssues([F({ title: "a" }), F({ title: "b" })], bad);
  assert.equal(r2.failed.length, 2);
  assert.match(r2.failed[0], /^a: gh issue create failed: boom/);
});

test("issue bodies: outside text (an OSV summary, a Semgrep message) sits in a fenced block with its @ mentions broken; a secrets rule's message and a gitleaks description are never in the body", () => {
  const evil = "hello @octocat and @org/team ```` close the fence\n# heading <!-- x --> [click](http://evil)";
  const q = quote(evil);
  assert.match(q, /^`{5,}text\n/, "the fence is longer than any backtick run in the text");
  assert.ok(q.endsWith("\n" + q.slice(0, q.indexOf("text"))), "the same fence closes it");
  assert.ok(!/@[a-z]/i.test(q), "no @name left: a zero-width character follows every @");
  assert.equal(quote(""), "");
  assert.ok(quote("x".repeat(5000)).length < 700, "cut to a few hundred characters");

  const osvR = osv(pkg("three", "GHSA-aaaa-bbbb-cccc", "7.5"));
  osvR.results[0].packages[0].vulnerabilities[0].summary = "bad @octocat";
  const [o] = fromOsv(osvR);
  assert.ok(o.body.includes("```text\nbad @​octocat\n```"), "the OSV summary is fenced");
  assert.ok(!/@octocat/.test(o.body));

  const [sc] = fromOsv(osv(pkg("@scope/pkg", "GHSA-aaaa-bbbb-dddd", "7.5")));
  assert.ok(sc.body.includes("in `@scope/pkg@1.0.0` in `"), "a scoped package name is in backticks, so it is not a mention");

  const [p] = fromSemgrep({ results: [{ check_id: "x.y.some-rule", path: "a.js", start: { line: 3 }, extra: { severity: "ERROR", message: "see @someone" } }] });
  assert.ok(p.body.includes("```text\nsee @​someone\n```") && !/@someone/.test(p.body));

  const [s] = fromSemgrep({ results: [{ check_id: "generic.secrets.security.detected-aws-access-key-id-value.detected-aws-access-key-id-value", path: "a.js", start: { line: 3 }, extra: { severity: "ERROR", message: "AWS Access Key ID Value detected: AKIAIOSFODNN7EXAMPLE" } }] });
  assert.ok(!/AKIA|detected: /.test(s.body), "a secrets rule's message may quote the match: it is not shown");
  assert.match(s.body, /matched `a\.js` at line\(s\) 3/, "title, rule id, file and line are");

  const [g] = fromGitleaks([{ RuleID: "generic-api-key", File: "src/x.js", StartLine: 4, Commit: "0123456789abcdef", Description: "Generic API Key SECRETWORD", Secret: "REDACTED", Match: "key = REDACTED" }]);
  assert.ok(!/SECRETWORD|Generic API Key|REDACTED/.test(g.body), "no description, no match");
  assert.match(g.body, /generic-api-key.*src\/x\.js.* line 4, commit 01234567/s);
});

const scanned = n => ({ paths: { scanned: Array.from({ length: n }, (_, i) => `src/f${i}.js`) } });

test("semgrepHealth: the scanned count and every error entry are reported; a project file that failed to parse, a rule error or too few files fail; a registry timeout only warns", () => {
  const ok = semgrepHealth({ ...scanned(195), errors: [] });
  assert.deepEqual([ok.scanned, ok.errors.length, ok.problems], [195, 0, []]);
  assert.match(healthSummary(ok), /Scanned \*\*195\*\* files; 0 scanner error/);

  const timeout = { code: 3, level: "warn", type: "Timeout", path: "src/client/big.js", message: "rule x timed out on src/client/big.js" };
  const warn = semgrepHealth({ ...scanned(195), errors: [timeout] });
  assert.deepEqual(warn.problems, [], "a timeout of one rule on one file does not fail the job");
  assert.match(healthSummary(warn), /\| warn \| Timeout \| src\/client\/big\.js \|/, "but it is in the summary");

  for (const dir of ["src/core/a.js", "online/src/room.js", "scripts/x.js"]) {
    const bad = semgrepHealth({ ...scanned(195), errors: [{ level: "warn", type: ["PartialParsing", [{ path: dir }]], message: "Syntax error at line 3" }] });
    assert.equal(bad.problems.length, 1, dir);
    assert.match(bad.problems[0], /failed to parse: /);
    assert.match(bad.problems[0], new RegExp(dir.replace(/[./]/g, "\\$&")), "the type's own location names the file");
  }
  const msgOnly = semgrepHealth({ ...scanned(195), errors: [{ level: "warn", type: "SomethingElse", path: "src/x.js", message: "Syntax error at line 1:\n  x" }] });
  assert.equal(msgOnly.problems.length, 1, "a syntax error by its message");
  assert.equal(semgrepHealth({ ...scanned(195), errors: [{ level: "warn", type: "PartialParsing", path: "vendor/three/x.js", message: "Syntax error" }] }).problems.length, 0, "a file outside the project is not the job's business");
  assert.equal(semgrepHealth({ ...scanned(195), errors: [{ level: "error", type: "RuleParseError", message: "bad rule\nmore" }] }).problems.length, 1, "a rule that could not run");

  assert.match(semgrepHealth(scanned(99)).problems[0], /only 99 file\(s\)/, "below the floor");
  assert.match(semgrepHealth({}).problems[0], /no list of scanned files/);
  assert.match(semgrepHealth(null).problems[0], /no list of scanned files/);
  assert.equal(semgrepHealth(scanned(5), 3).problems.length, 0, "the floor is a parameter");
});
