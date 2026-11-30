// SPEC-053 AC 2 / 14: scripts/audit.js — the logic of the npm-audit gate and its ignore file, on fixtures (no network, no npm). Node only.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { loadIgnore, advisories, evaluate, validDate, MAX_DAYS } = createRequire(import.meta.url)("../../scripts/audit.js");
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
