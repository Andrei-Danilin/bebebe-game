// SPEC-053 AC 2 / 14: scripts/audit.js — the logic of the npm-audit gate and its ignore file, on fixtures (no network, no npm). Node only.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { loadIgnore, advisories, evaluate, validDate, runAudit, run, MAX_DAYS } = createRequire(import.meta.url)("../../scripts/audit.js");
const TODAY = "2026-11-30";

// a report in the format of `npm audit --json` (npm 7+): the advisory sits in the `via` of the package that has it; a dependent only names that package
const adv = (name, id, severity, source = 1000) => ({ source, name, dependency: name, title: `${name} problem`, url: `https://github.com/advisories/${id}`, severity, range: "<9" });
const report = (...vulns) => ({ auditReportVersion: 2, vulnerabilities: Object.fromEntries(vulns.map(v => [v.name, { name: v.name, severity: "high", via: v.via, effects: [] }])) });
const HIGH = adv("badlib", "GHSA-aaaa-bbbb-cccc", "high", 111);
const CRIT = adv("worse", "GHSA-dddd-eeee-ffff", "critical", 222);
const MOD = adv("meh", "GHSA-gggg-hhhh-iiii", "moderate", 333);
const entry = (o = {}) => ({ id: "GHSA-aaaa-bbbb-cccc", reason: "only used by a dev script that never sees input", expires: "2027-01-15", ...o });
const file = (...entries) => JSON.stringify({ ignore: entries });

test("advisories: reads the objects of `via`, once each; a string in via is not an advisory", () => {
  const r = report({ name: "badlib", via: [HIGH] }, { name: "app", via: ["badlib"] }, { name: "badlib2", via: [HIGH] });
  const list = advisories(r);
  assert.equal(list.length, 1, "the same advisory under two vulnerabilities is one row");
  assert.deepEqual(list.map(a => [a.id, a.source, a.name, a.severity]), [["GHSA-aaaa-bbbb-cccc", "111", "badlib", "high"]]);
  assert.equal(advisories(report({ name: "x", via: [HIGH, adv("other", "GHSA-aaaa-bbbb-cccc", "high", 111)] })).length, 2, "the same id in another package is another row");
  assert.deepEqual(advisories({}), []);
  assert.deepEqual(advisories(null), []);
});

test("evaluate: high and critical fail, moderate and low pass", () => {
  const r = report({ name: "badlib", via: [HIGH] }, { name: "worse", via: [CRIT] }, { name: "meh", via: [MOD] });
  const { failures, ignored } = evaluate([{ dir: ".", report: r }], [], TODAY);
  assert.deepEqual(failures.map(f => f.name).sort(), ["badlib", "worse"]);
  assert.equal(ignored.length, 0);
  assert.deepEqual(evaluate([{ dir: ".", report: report({ name: "meh", via: [MOD] }) }], [], TODAY).failures, []);
});

test("evaluate: an ignore entry (the GHSA id or the npm advisory number) accepts that advisory until its day", () => {
  const r = report({ name: "badlib", via: [HIGH] }, { name: "worse", via: [CRIT] });
  let e = loadIgnore(file(entry()), TODAY).entries;
  const v = evaluate([{ dir: "online", report: r }], e, TODAY);
  assert.deepEqual(v.failures.map(f => f.name), ["worse"]);
  assert.deepEqual(v.ignored.map(f => [f.name, f.until]), [["badlib", "2027-01-15"]]);
  e = loadIgnore(file(entry({ id: "111" })), TODAY).entries;
  assert.deepEqual(evaluate([{ dir: ".", report: r }], e, TODAY).failures.map(f => f.name), ["worse"], "the npm advisory number works too");
  e = loadIgnore(file(entry({ id: "ghsa-aaaa-bbbb-cccc" })), TODAY).entries;
  assert.equal(evaluate([{ dir: ".", report: r }], e, TODAY).ignored.length, 1, "case does not matter");
});

test("evaluate: an expired entry ignores nothing any more (and loadIgnore says so)", () => {
  const r = report({ name: "badlib", via: [HIGH] });
  const { entries, problems } = loadIgnore(file(entry({ expires: "2026-11-29" })), TODAY);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /expired on 2026-11-29 \(1 day\(s\) ago\)/);
  assert.equal(evaluate([{ dir: ".", report: r }], entries, TODAY).failures.length, 1, "the advisory fails again");
  assert.equal(loadIgnore(file(entry({ expires: TODAY })), TODAY).problems.length, 0, "the last day still counts");
});

test("evaluate: an ignore id that no report names is reported, not failed", () => {
  const { entries } = loadIgnore(file(entry({ id: "GHSA-zzzz-zzzz-zzzz" })), TODAY);
  const v = evaluate([{ dir: ".", report: report({ name: "meh", via: [MOD] }) }], entries, TODAY);
  assert.deepEqual(v.unknownIgnore, ["GHSA-zzzz-zzzz-zzzz"]);
  assert.deepEqual(v.failures, []);
});

test("loadIgnore: at most 90 days ahead, a reason, a real date, valid JSON", () => {
  const far = e => loadIgnore(file(entry({ expires: e })), TODAY).problems;
  assert.equal(far("2027-02-28").length, 0, "90 days ahead is allowed");
  assert.match(far("2027-03-01")[0], /91 days ahead; the limit is 90/);
  assert.equal(MAX_DAYS, 90);
  assert.match(loadIgnore(file(entry({ reason: "" })), TODAY).problems[0], /no reason/);
  assert.match(loadIgnore(file(entry({ expires: "soon" })), TODAY).problems[0], /YYYY-MM-DD/);
  assert.match(loadIgnore(file(entry({ expires: "2027-02-31" })), TODAY).problems[0], /YYYY-MM-DD/, "a date that does not exist");
  assert.match(loadIgnore("{ nope", TODAY).problems[0], /not valid JSON/);
  assert.match(loadIgnore("{}", TODAY).problems[0], /"ignore" array/);
  assert.match(loadIgnore(JSON.stringify({ ignore: [{ reason: "x".repeat(20), expires: "2027-01-01" }] }), TODAY).problems[0], /no id/);
  assert.deepEqual(loadIgnore(null, TODAY), { entries: [], problems: [] });
  assert.deepEqual(loadIgnore("", TODAY), { entries: [], problems: [] });
  assert.equal(validDate("2026-11-30"), true);
  assert.equal(validDate("2026-13-01"), false);
});

test("evaluate: advisories of several folders are judged together; the folder is named", () => {
  const a = report({ name: "badlib", via: [HIGH] });
  const v = evaluate([{ dir: ".", report: a }, { dir: "online", report: a }], [], TODAY);
  assert.deepEqual(v.failures.map(f => f.dir), [".", "online"]);
});

// ---- fail closed: the gate that could not look is never green (the spawn function is injected: no npm, no network)
const quiet = fn => { const o = [console.log, console.error]; console.log = console.error = () => {}; try { return fn(); } finally { [console.log, console.error] = o; } };
const spawnOf = (...outs) => { const calls = []; const f = dir => { calls.push(dir); const o = outs[Math.min(calls.length - 1, outs.length - 1)]; return { stdout: o.stdout ?? "", stderr: o.stderr ?? "" }; }; f.calls = calls; return f; };
const clean = { stdout: JSON.stringify({ vulnerabilities: {}, metadata: { vulnerabilities: {} } }) };
const errorJson = { stdout: JSON.stringify({ error: { code: "ENOAUDIT", summary: "registry down" } }) };

test("runAudit: an error report, text that is not JSON, or a report with no vulnerabilities field fails after three tries; a good answer on a later try passes", () => {
  for (const bad of [errorJson, { stdout: "<html>502 Bad Gateway</html>", stderr: "" }, { stdout: "", stderr: "npm ERR! network" }, { stdout: JSON.stringify({ metadata: {} }) }]) {
    const sp = spawnOf(bad);
    assert.throws(() => runAudit("somewhere", 3, sp), /npm audit failed in somewhere after 3 tries/);
    assert.equal(sp.calls.length, 3, "three tries, no more");
  }
  assert.throws(() => runAudit("d", 3, spawnOf(errorJson)), /ENOAUDIT registry down/, "the reason is in the message");
  const sp = spawnOf(errorJson, { stdout: "nope" }, clean);
  assert.deepEqual(runAudit("d", 3, sp).vulnerabilities, {});
  assert.equal(sp.calls.length, 3, "the third try answered");
});

test("run: every fail-closed path exits non-zero; a clean report exits 0; a high advisory exits 1", () => {
  const args = ["--dir", "x", "--today", TODAY];
  assert.equal(quiet(() => run(args, spawnOf(errorJson))), 1, "npm audit error JSON");
  assert.equal(quiet(() => run(args, spawnOf({ stdout: "not json at all" }))), 1, "output that is not JSON");
  const sp = spawnOf({ stdout: "", stderr: "boom" });
  assert.equal(quiet(() => run(args, sp)), 1, "three failed tries");
  assert.equal(sp.calls.length, 3);
  assert.equal(quiet(() => run(["--today", "yesterday"], spawnOf(clean))), 2, "a bad --today");
  assert.equal(quiet(() => run(args, spawnOf(clean))), 0, "a clean report");
  const high = { stdout: JSON.stringify({ ...report({ name: "badlib", via: [HIGH] }), metadata: { vulnerabilities: { high: 1 } } }) };
  assert.equal(quiet(() => run(args, spawnOf(high))), 1, "an unaccepted high advisory");
});
