// SPEC-065 AC 4 / 5: the ratchet of `npm run quality` (scripts/quality.js), in plain Node with fake baselines and fake tool output — no ESLint, knip or jscpd
// runs here (the core job has no `npm ci`). The comparison, --update, --init, --changed, the guard and the reports are pure functions; `main` takes the tools as `runners`.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const require = createRequire(import.meta.url);
const q = require("../../scripts/quality.js");
const rules = require("../../scripts/quality-rules.js");

const DUP = { src: 1.0, "online/src": 0, scripts: 0.25, tests: 4.5 };
/** a baseline with every part present, as the script reads it */
const withBaseline = b => ({ version: 1, rules: {}, knip: [], duplication: { ...DUP }, ...b });
const base = () => withBaseline({
  rules: {
    complexity: { "src/core/big.js": { updateBig: 18, helper: 13 } },
    "no-nested-ternary": { "src/client/ui/hud.js": { drawHud: 2 } }
  },
  knip: [{ category: "exports", file: "src/core/util.js", name: "rngOff", reason: "a test uses it through page.evaluate" }]
});
const same = () => ({
  rules: JSON.parse(JSON.stringify(base().rules)),
  knip: [{ category: "exports", file: "src/core/util.js", name: "rngOff" }],
  dup: { ...DUP }
});
const kinds = r => r.problems.map(p => `${p.kind}:${p.rule}:${p.name}`);

test("the unchanged state passes", () => {
  const r = q.compare(base(), same());
  assert.equal(r.ok, true);
  assert.deepEqual(r.problems, []);
});

test("a function that is not in the baseline and breaks a limit fails, and says what to do", () => {
  const cur = same();
  cur.rules.complexity["src/core/new.js"] = { fresh: 14 };
  const r = q.compare(base(), cur);
  assert.equal(r.ok, false);
  assert.deepEqual(kinds(r), ["new:complexity:fresh"]);
  assert.match(r.problems[0].message, /src\/core\/new\.js › fresh is 14 \(limit 12\) and not in the baseline\. New code meets the limit: split the function/);
});

test("a rule that no function broke before, now broken, is a new violation too", () => {
  const cur = same();
  cur.rules["sonarjs/cognitive-complexity"] = { "src/core/x.js": { go: 16 } };
  assert.deepEqual(kinds(q.compare(base(), cur)), ["new:sonarjs/cognitive-complexity:go"]);
});

test("a baseline function that gets worse fails, a function at the same value passes", () => {
  const cur = same();
  cur.rules.complexity["src/core/big.js"].updateBig = 19;
  const r = q.compare(base(), cur);
  assert.deepEqual(kinds(r), ["worse:complexity:updateBig"]);
  assert.match(r.problems[0].message, /got worse, 18 → 19 .* Bring it back to 18 or lower/);
  cur.rules.complexity["src/core/big.js"].updateBig = 18;
  assert.equal(q.compare(base(), cur).ok, true);
});

test("a counting rule (nested ternaries) is worse when the function has more of them", () => {
  const cur = same();
  cur.rules["no-nested-ternary"]["src/client/ui/hud.js"].drawHud = 3;
  assert.deepEqual(kinds(q.compare(base(), cur)), ["worse:no-nested-ternary:drawHud"]);
});

test("better than the baseline and not lowered fails, with the command that lowers it", () => {
  const cur = same();
  cur.rules.complexity["src/core/big.js"].updateBig = 12;
  const r = q.compare(base(), cur);
  assert.equal(r.ok, false);
  assert.deepEqual(kinds(r), ["stale:complexity:updateBig"]);
  assert.match(r.problems[0].message, /better, 18 → 12\. Lower the baseline: npm run quality -- --update, then commit quality\/baseline\.json/);
});

test("a function that is gone, or no longer over the limit, is also 'better than recorded'", () => {
  const cur = same();
  delete cur.rules.complexity["src/core/big.js"].helper;
  delete cur.rules["no-nested-ternary"];
  const r = q.compare(base(), cur);
  assert.deepEqual(kinds(r).sort(), ["stale:complexity:helper", "stale:no-nested-ternary:drawHud"]);
  assert.match(r.problems[0].message, /no longer over the limit or gone/);
});

test("a function moved to another file is a new violation, with a hint to move its baseline entry", () => {
  const cur = same();
  delete cur.rules.complexity["src/core/big.js"].updateBig;
  cur.rules.complexity["src/core/big2.js"] = { updateBig: 18 };
  const r = q.compare(base(), cur);
  const added = r.problems.find(p => p.kind === "new");
  assert.match(added.message, /baseline has a function of this name in src\/core\/big\.js: if you moved it, move its entry/);
});

test("a function renamed in its file is a new violation and a stale entry: the message says which key to rename", () => {
  const cur = same();
  delete cur.rules.complexity["src/core/big.js"].updateBig;
  cur.rules.complexity["src/core/big.js"].updateBigOne = 18;
  const r = q.compare(base(), cur);
  assert.deepEqual(kinds(r).sort(), ["new:complexity:updateBigOne", "stale:complexity:updateBig"]);
  assert.match(r.problems.find(p => p.kind === "new").message, /If you renamed updateBig to updateBigOne, rename its key in quality\/baseline\.json\./);
  cur.rules.complexity["src/core/big.js"].updateBigOne = 19;
  assert.doesNotMatch(q.compare(base(), cur).problems.find(p => p.kind === "new").message, /renamed/, "a rename cannot make it worse: no hint");
});

// the same name twice in a file is `f`, `f #2`: the family is compared as a multiset of values, whatever the source order
const twins = (a, b, c) => ({ complexity: { "src/a.js": { f: a, "f #2": b, ...(c ? { "f #3": c } : {}) } } });
test("functions of one name (`f`, `f #2`) are compared as a multiset: swapping their order changes nothing, a new sibling or a bigger value fails", () => {
  const b = withBaseline({ rules: twins(15, 13) });
  const cur = { rules: twins(13, 15), knip: [], dup: { ...DUP } };
  assert.equal(q.compare(b, cur).ok, true, "the same two values in the other order");
  assert.deepEqual(kinds(q.compare(b, { ...cur, rules: twins(15, 14) })), ["worse:complexity:f #2"], "the second value rose");
  assert.deepEqual(kinds(q.compare(b, { ...cur, rules: twins(15, 13, 12) })), ["new:complexity:f #3"], "another function of the name is over the limit");
  assert.deepEqual(kinds(q.compare(b, { ...cur, rules: twins(15, 12) })), ["stale:complexity:f #2"]);
  assert.deepEqual(kinds(q.compare(b, { ...cur, rules: { complexity: { "src/a.js": { f: 15 } } } })), ["stale:complexity:f #2"], "one of them is gone");
});

test("--update of siblings lowers by position and removes the extra ones", () => {
  const b = withBaseline({ rules: twins(15, 13) });
  const r = q.update(b, { rules: twins(13, 15), knip: [], dup: { ...DUP } });
  assert.deepEqual(r.baseline.rules, twins(15, 13), "nothing to lower");
  const gone = q.update(b, { rules: { complexity: { "src/a.js": { f: 14 } } }, knip: [], dup: { ...DUP } });
  assert.deepEqual(gone.baseline.rules, { complexity: { "src/a.js": { f: 14 } } });
  assert.equal(gone.removed, 1);
  assert.equal(gone.lowered, 1);
});

test("a new knip finding fails; an accepted one passes; an accepted one that is fixed must leave the baseline", () => {
  const cur = same();
  cur.knip.push({ category: "exports", file: "src/client/fx.js", name: "clientFx" });
  const r = q.compare(base(), cur);
  assert.deepEqual(kinds(r), ["new:knip:exports clientFx"]);
  assert.match(r.problems[0].message, /the export "clientFx" of src\/client\/fx\.js is imported by nobody, and it is new\. Drop the `export` .* add it to knip\.jsonc with the reason/);
  const fixed = same();
  fixed.knip = [];
  const s = q.compare(base(), fixed);
  assert.deepEqual(kinds(s), ["stale:knip:exports rngOff"]);
  assert.match(s.problems[0].message, /npm run quality -- --update/);
});

test("duplication: up by more than 0.1 fails, up by 0.1 or less passes, down by more than 0.1 must be lowered", () => {
  const cur = same();
  cur.dup.src = 1.1;
  assert.equal(q.compare(base(), cur).ok, true, "+0.1 is allowed");
  cur.dup.src = 1.11;
  const up = q.compare(base(), cur);
  assert.deepEqual(kinds(up), ["worse:duplication:src"]);
  assert.match(up.problems[0].message, /src is 1\.11% of its lines, the baseline says 1% \(allowed \+0\.1\)/);
  cur.dup.src = 0.8;
  const down = q.compare(base(), cur);
  assert.deepEqual(kinds(down), ["stale:duplication:src"]);
  assert.match(down.problems[0].message, /npm run quality -- --update/);
  cur.dup.src = 0.95;
  assert.equal(q.compare(base(), cur).ok, true, "a drop of 0.1 or less is noise");
});

test("--update only lowers: smaller values, removed entries; it never adds and never raises", () => {
  const cur = same();
  cur.rules.complexity["src/core/big.js"].updateBig = 15;       // better → lowered
  delete cur.rules.complexity["src/core/big.js"].helper;        // gone → removed
  cur.rules.complexity["src/core/new.js"] = { fresh: 14 };      // new → NOT added
  cur.rules["no-nested-ternary"]["src/client/ui/hud.js"].drawHud = 5;   // worse → NOT raised
  cur.knip = [{ category: "exports", file: "src/client/fx.js", name: "clientFx" }];   // the accepted one is gone → removed; the new one is not added
  cur.dup = { ...cur.dup, src: 0.7, scripts: 0.3 };             // lower → lowered; higher (within the 0.1 allowed) → not raised
  const r = q.update(base(), cur);
  assert.deepEqual(r.baseline.rules.complexity, { "src/core/big.js": { updateBig: 15 } });
  assert.equal(r.baseline.rules["no-nested-ternary"]["src/client/ui/hud.js"].drawHud, 2);
  assert.deepEqual(r.baseline.knip, []);
  assert.equal(r.baseline.duplication.src, 0.7);
  assert.equal(r.baseline.duplication.scripts, 0.25);
  assert.equal(r.lowered, 2, "updateBig and src; the removals are counted apart");
  assert.equal(r.removed, 2, "helper and the accepted knip finding");
  // the new violation and the worse one still fail after the update
  assert.deepEqual(kinds(q.compare(r.baseline, cur)).sort(), ["new:complexity:fresh", "new:knip:exports clientFx", "worse:no-nested-ternary:drawHud"]);
});

test("--update drops a rule and a file once nothing is left in them", () => {
  const cur = same();
  cur.rules = {};
  const r = q.update(base(), cur);
  assert.deepEqual(r.baseline.rules, {});
});

test("--update does not touch the input", () => {
  const b = base(), copy = JSON.stringify(b);
  const cur = same();
  cur.rules.complexity["src/core/big.js"].updateBig = 1;
  q.update(b, cur);
  assert.equal(JSON.stringify(b), copy);
});

test("--init writes everything it sees, sorted, each knip finding with the default reason", () => {
  const cur = same();
  cur.rules.complexity["a.js"] = { z: 13, a: 14 };
  const b = q.init(cur);
  assert.deepEqual(Object.keys(b.rules.complexity), ["a.js", "src/core/big.js"]);
  assert.deepEqual(Object.keys(b.rules.complexity["a.js"]), ["a", "z"]);
  assert.deepEqual(b.knip.map(f => [f.category, f.file, f.name]), [["exports", "src/core/util.js", "rngOff"]]);
  assert.match(b.knip[0].reason, /accepted at the first baseline/);
  assert.deepEqual(b.duplication, { "online/src": 0, scripts: 0.25, src: 1, tests: 4.5 });
  assert.equal(q.compare(b, cur).ok, true, "the state it was made from passes");
});

test("--init keeps the reason of a knip finding that is still there, and only that one", () => {
  const cur = same();
  cur.knip.push({ category: "exports", file: "src/client/fx.js", name: "clientFx" });
  const b = q.init(cur, base().knip);
  assert.deepEqual(b.knip.map(f => f.reason), ["a test uses it through page.evaluate", "accepted at the first baseline (SPEC-065): remove it, or write here why it stays"].sort((a, c) => (a < c ? 1 : -1)));
  assert.equal(b.knip.find(f => f.name === "rngOff").reason, "a test uses it through page.evaluate");
  assert.match(b.knip.find(f => f.name === "clientFx").reason, /accepted at the first baseline/);
});

test("--changed: only the changed files count", () => {
  const cur = same();
  cur.rules.complexity["src/core/new.js"] = { fresh: 14 };
  cur.rules.complexity["src/core/other.js"] = { stranger: 20 };
  cur.knip.push({ category: "exports", file: "src/client/fx.js", name: "clientFx" });
  const files = new Set(["src/core/new.js"]);
  assert.deepEqual(kinds(q.compare(base(), cur, { files })), ["new:complexity:fresh"]);
  assert.equal(q.compare(base(), cur, { files: new Set(["README.md"]) }).ok, true, "a change in no code file has nothing to report");
  cur.dup.src = 2;
  assert.deepEqual(kinds(q.compare(base(), cur, { files })), ["new:complexity:fresh", "worse:duplication:src"], "the folder of a changed file counts for duplication");
});

test("--changed lists the old hot spots of the changed files and their copied lines, short", () => {
  const cur = same();
  const lines = q.touchedLines(base(), cur, new Set(["src/core/big.js", "src/core/util.js"]), { "src/core/util.js": 12, "src/client/x.js": 40 });
  assert.deepEqual(lines, ["  old   complexity src/core/big.js › updateBig 18", "  old   complexity src/core/big.js › helper 13", "  copy  src/core/util.js: 12 duplicated lines in the file (old and new)"]);
});

test("--top: the worst functions of the baseline by cognitive complexity, no tool run", async () => {
  const b = withBaseline({ rules: { "sonarjs/cognitive-complexity": { "a.js": { f: 20, g: 40 }, "b.js": { h: 30 } }, complexity: { "a.js": { f: 99 } } } });
  assert.deepEqual(q.topHotSpots(b, 2), [{ file: "a.js", name: "g", value: 40 }, { file: "b.js", name: "h", value: 30 }]);
  const file = tmpBaseline();
  try {
    fs.writeFileSync(file, JSON.stringify(b));
    const r = await run(["--top", "2"], { eslint: () => assert.fail("no tool runs"), knip: () => assert.fail("no tool runs"), jscpd: () => assert.fail("no tool runs") }, file);
    assert.equal(r.code, 0);
    assert.deepEqual(r.out.split("\n"), ["  40  a.js › g", "  30  b.js › h"]);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("the report is short: at most 30 problem lines, then a count", () => {
  const many = Array.from({ length: 50 }, (_, i) => ({ kind: "new", message: `m${i}` }));
  const lines = q.problemLines(many);
  assert.equal(lines.length, 31);
  assert.match(lines[30], /and 20 more/);
});

test("the CI summary is a table with what, rule, where and the numbers", () => {
  const cur = same();
  cur.rules.complexity["src/core/big.js"].updateBig = 19;
  const md = q.summaryMarkdown(q.compare(base(), cur).problems);
  assert.match(md, /### quality: 1 problem\n/);
  assert.match(md, /\| worse \| complexity \| src\/core\/big\.js › updateBig \| 18 \| 19 \|/);
  assert.match(md, /npm run quality -- --update/);
});

test("duplication per folder: lines of clones counted once, as a percent of the folder's lines", () => {
  const clones = [
    { a: { file: "src/a.js", start: 1, end: 10 }, b: { file: "src/b.js", start: 1, end: 10 } },
    { a: { file: "src/a.js", start: 5, end: 14 }, b: { file: "tests/t.js", start: 20, end: 29 } }   // overlaps the first in src/a.js: lines 1..14 = 14, not 20
  ];
  const lines = { "src/a.js": 100, "src/b.js": 100, "tests/t.js": 100, "scripts/s.js": 100 };
  const d = q.duplication(clones, lines, ["src", "scripts", "tests"]);
  assert.deepEqual(d.files, { "src/a.js": 14, "src/b.js": 10, "tests/t.js": 10 });
  assert.deepEqual(d.folders, { src: 12, scripts: 0, tests: 10 });
});

test("rules: the numbers are read from ESLint's messages, a counting rule counts one per message", () => {
  assert.equal(rules.messageValue("complexity", "Function 'f' has a complexity of 14. Maximum allowed is 12."), 14);
  assert.equal(rules.messageValue("max-depth", "Blocks are nested too deeply (5). Maximum allowed is 4."), 5);
  assert.equal(rules.messageValue("max-lines-per-function", "Function 'f' has too many lines (75). Maximum allowed is 60."), 75);
  assert.equal(rules.messageValue("max-params", "Function 'f' has too many parameters (6). Maximum allowed is 5."), 6);
  assert.equal(rules.messageValue("max-nested-callbacks", "Too many nested callbacks (4). Maximum allowed is 3."), 4);
  assert.equal(rules.messageValue("sonarjs/cognitive-complexity", "Refactor this function to reduce its Cognitive Complexity from 19 to the 15 allowed."), 19);
  assert.equal(rules.messageValue("no-nested-ternary", "Do not nest ternary expressions."), 1);
  assert.equal(rules.messageValue("complexity", "something else"), null);
  assert.equal(rules.messageValue("no-undef", "x is not defined"), null);
});

test("rules: the limits are the spec's, and the tests are exempt from two rules", () => {
  const limits = Object.fromEntries(Object.entries(rules.RULES).filter(([, r]) => r.re).map(([id, r]) => [id, r.limit]));
  assert.deepEqual(limits, { complexity: 12, "max-depth": 4, "max-lines-per-function": 60, "max-params": 5, "max-nested-callbacks": 3, "sonarjs/cognitive-complexity": 15 });
  assert.equal(rules.RULE_IDS.length, 9 + 8, "nine ESLint core rules and the eight sonarjs rules of AC 1");
  const src = rules.rulesFor(false), tests = rules.rulesFor(true);
  assert.deepEqual(Object.keys(src).sort(), [...rules.RULE_IDS].sort());
  assert.deepEqual(Object.keys(src).filter(r => !(r in tests)).sort(), ["max-lines-per-function", "max-nested-callbacks"]);
  assert.deepEqual(src["max-lines-per-function"], ["warn", { max: 60, skipBlankLines: true, skipComments: true }]);
  assert.equal(src["no-nested-ternary"], "warn");
  assert.ok(Object.values(rules.RULES).every(r => r.hint), "every rule says what to do");
});

test("grouping ESLint findings: a numbered rule keeps the worst value of a function, a counting rule adds up; flatten is its inverse", () => {
  const g = q.groupRules([
    { rule: "max-depth", file: "a.js", fn: "f", value: 5 }, { rule: "max-depth", file: "a.js", fn: "f", value: 6 },
    { rule: "no-nested-ternary", file: "a.js", fn: "f", value: 1 }, { rule: "no-nested-ternary", file: "a.js", fn: "f", value: 1 }
  ]);
  assert.deepEqual(g, { "max-depth": { "a.js": { f: 6 } }, "no-nested-ternary": { "a.js": { f: 2 } } });
  assert.deepEqual(q.flatten(g), [{ rule: "max-depth", file: "a.js", fn: "f", value: 6 }, { rule: "no-nested-ternary", file: "a.js", fn: "f", value: 2 }]);
});

// the command itself, with fake tools and a baseline file in a temp folder
const fake = (over = {}) => ({
  eslint: async () => over.eslint || [{ rule: "complexity", file: "src/core/big.js", fn: "updateBig", value: 18 }],
  knip: async () => over.knip || [],
  jscpd: async () => ({ clones: [], lines: { "src/a.js": 100, "online/src/b.js": 100, "scripts/c.js": 100, "tests/d.js": 100 } })
});
const tmpBaseline = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), "quality-test-")), "baseline.json");
const run = async (args, runners, file, master = () => null) => {
  const out = [];
  const code = await q.main(args, { runners, log: l => out.push(l), file, master });
  return { code, out: out.join("\n") };
};
const read = file => JSON.parse(fs.readFileSync(file, "utf8"));

test("measure: the fake tools' output becomes the findings the comparison reads", async () => {
  const cur = await q.measure(fake({
    eslint: [
      { rule: "complexity", file: "src/core/big.js", fn: "updateBig", value: 18 }, { rule: "complexity", file: "src/core/big.js", fn: "helper", value: 13 },
      { rule: "no-nested-ternary", file: "src/client/ui/hud.js", fn: "drawHud", value: 1 }, { rule: "no-nested-ternary", file: "src/client/ui/hud.js", fn: "drawHud", value: 1 }
    ],
    knip: [{ category: "exports", file: "src/core/util.js", name: "rngOff" }]
  }));
  assert.deepEqual(cur.rules.complexity, { "src/core/big.js": { updateBig: 18, helper: 13 } });
  assert.deepEqual(cur.rules["no-nested-ternary"], { "src/client/ui/hud.js": { drawHud: 2 } });
  assert.deepEqual(cur.dup, { src: 0, "online/src": 0, scripts: 0, tests: 0 });
  assert.equal(q.compare(withBaseline({ ...base(), duplication: cur.dup }), cur).ok, true);
});

test("knip's JSON: only the kinds of finding we know are read, a duplicate is named by its names, an unknown field is no finding", () => {
  const json = {
    issues: [
      { file: "src\\a.js", exports: [{ name: "x", line: 3 }], owners: [{ name: "team" }], catalog: [{ name: "c" }], dependencies: [], files: [{ name: "src\\a.js" }] },
      { file: "src/b.js", duplicates: [[{ name: "one" }, { name: "two" }]], unlisted: [{ name: "left-pad" }], types: "not a list" },
      { file: "package.json", devDependencies: [{ name: "knip" }] }
    ]
  };
  assert.deepEqual(q.knipFindings(json), [
    { category: "files", file: "src/a.js", name: "src/a.js" },
    { category: "exports", file: "src/a.js", name: "x" },
    { category: "duplicates", file: "src/b.js", name: "one|two" },
    { category: "unlisted", file: "src/b.js", name: "left-pad" },
    { category: "devDependencies", file: "package.json", name: "knip" }
  ]);
  assert.deepEqual(q.knipFindings({}), []);
});

test("the baseline file is checked once, when it is read: a version this script does not know and a folder with no number are errors, the rest is filled in", () => {
  assert.throws(() => q.parseBaseline(JSON.stringify({ version: 2 })), /version 2; this script reads version 1/);
  assert.throws(() => q.parseBaseline(JSON.stringify({ version: 1, duplication: { src: 1 } })), /no duplication number for online\/src, scripts, tests/);
  const b = q.parseBaseline(JSON.stringify({ version: 1, duplication: DUP }));
  assert.deepEqual([b.rules, b.knip], [{}, []]);
});

// the guard: a branch may not "accept" its own new hot spot by writing it into the baseline
const kindsOf = ps => ps.map(p => `${p.kind}:${p.rule}:${p.name}`).sort();
test("guard: an added or raised entry fails, a lowered or removed one does not", () => {
  const master = base(), branch = base();
  assert.deepEqual(q.guard(master, branch), []);
  branch.rules.complexity["src/core/big.js"].updateBig = 15;
  delete branch.rules.complexity["src/core/big.js"].helper;
  assert.deepEqual(q.guard(master, branch), [], "lowered and removed");
  branch.rules.complexity["src/core/big.js"].updateBig = 19;
  branch.rules.complexity["src/core/new.js"] = { fresh: 14 };
  branch.rules["sonarjs/cognitive-complexity"] = { "src/core/x.js": { go: 16 } };
  branch.knip.push({ category: "exports", file: "src/client/fx.js", name: "clientFx", reason: "r" });
  branch.duplication.src = 1.2;
  const found = q.guard(master, branch);
  assert.deepEqual(kindsOf(found), ["added:complexity:fresh", "added:knip:exports clientFx", "added:sonarjs/cognitive-complexity:go", "raised:complexity:updateBig", "raised:duplication:src"]);
  assert.match(found[0].message, /is more than the merge-base's quality\/baseline\.json holds\. The baseline only goes down.* \[rebaseline\]/);
});

test("guard: a RENAMED function (same file, any name) is not an addition when its old entry is gone with a value at least as high; each removal explains one entry", () => {
  const master = base(), branch = base();
  delete branch.rules.complexity["src/core/big.js"].updateBig;
  branch.rules.complexity["src/core/big.js"].updateBigger = 18;
  assert.deepEqual(q.guard(master, branch), [], "renamed in its file: the entry followed it");
  branch.rules.complexity["src/core/big.js"].updateBigger = 19;
  assert.deepEqual(kindsOf(q.guard(master, branch)), ["added:complexity:updateBigger"], "worse than what was removed");
  branch.rules.complexity["src/core/big.js"].updateBigger = 18;
  branch.rules.complexity["src/core/big.js"].another = 18;
  assert.deepEqual(kindsOf(q.guard(master, branch)), ["added:complexity:another"], "one removal explains one entry");
  const other = base();
  delete other.rules.complexity["src/core/big.js"].updateBig;
  other.rules.complexity["src/core/big2.js"] = { somethingElse: 18 };
  assert.deepEqual(kindsOf(q.guard(master, other)), ["added:complexity:somethingElse"], "in another file only the same name explains it");
  const knip = base();
  knip.knip.push({ category: "exports", file: "src/core/a.js", name: "twin", reason: "r" }, { category: "exports", file: "src/core/b.js", name: "twin", reason: "r" });
  const knipMaster = base();
  knipMaster.knip.push({ category: "exports", file: "src/core/old.js", name: "twin", reason: "r" });
  assert.deepEqual(kindsOf(q.guard(knipMaster, knip)), ["added:knip:exports twin"], "one removed knip finding explains one new one");
});

test("guard: a moved function is not an addition when its old entry is gone with a value at least as high", () => {
  const master = base(), branch = base();
  delete branch.rules.complexity["src/core/big.js"].updateBig;
  branch.rules.complexity["src/core/big2.js"] = { updateBig: 18 };
  assert.deepEqual(q.guard(master, branch), [], "moved to another file");
  branch.rules.complexity["src/core/big2.js"] = { updateBig: 19 };
  assert.deepEqual(kindsOf(q.guard(master, branch)), ["added:complexity:updateBig"], "worse than what was removed");
  branch.rules.complexity["src/core/big2.js"] = { updateBig: 18, "updateBig #2": 18 };
  assert.deepEqual(kindsOf(q.guard(master, branch)), ["added:complexity:updateBig #2"], "one removal, one explained entry");
  const knipMoved = base();
  knipMoved.knip = [{ category: "exports", file: "src/core/util2.js", name: "rngOff", reason: "r" }];
  assert.deepEqual(q.guard(master, knipMoved), [], "a knip finding in another file");
});

test("main: the guard fails a baseline that grew, lists it in the report, and a [rebaseline] commit allows it", async () => {
  const file = tmpBaseline();
  try {
    await run(["--init"], fake(), file);
    const master = read(file);
    master.rules.complexity["src/core/big.js"].updateBig = 17;   // master's baseline is lower than what this branch holds (18)
    const grown = { baseline: q.parseBaseline(JSON.stringify(master)), allowed: false };
    const r = await run([], fake(), file, () => grown);
    assert.equal(r.code, 1);
    assert.match(r.out, /quality: 1 problem\n {2}RAISED baseline raised: complexity src\/core\/big\.js › updateBig 17 → 18 is more than the merge-base's/);
    const allowed = await run([], fake(), file, () => ({ ...grown, allowed: true }));
    assert.equal(allowed.code, 0);
    assert.match(allowed.out, /the baseline grew on purpose \(\[rebaseline\]\): 1 entry\n {2}accepted complexity src\/core\/big\.js › updateBig 17 → 18/, "every accepted entry is listed");
    assert.equal((await run([], fake(), file, () => ({ baseline: q.parseBaseline(fs.readFileSync(file, "utf8")), allowed: false }))).code, 0, "the same baseline: nothing grew");
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("main: no origin/master is said; in CI it is a failure, on a computer a note; the accepted entries go into the CI summary", async () => {
  const file = tmpBaseline(), summary = path.join(path.dirname(file), "summary.md");
  const env = { CI: process.env.CI, GITHUB_STEP_SUMMARY: process.env.GITHUB_STEP_SUMMARY };
  try {
    await run(["--init"], fake(), file);
    delete process.env.CI;
    const local = await run([], fake(), file, () => ({ none: "no origin/master" }));
    assert.equal(local.code, 0);
    assert.match(local.out, /baseline guard skipped: no origin\/master/);
    process.env.CI = "true";
    const ci = await run([], fake(), file, () => ({ none: "no origin/master" }));
    assert.equal(ci.code, 1);
    assert.match(ci.out, /the baseline guard cannot run: no origin\/master/);
    process.env.GITHUB_STEP_SUMMARY = summary;
    const master = read(file);
    master.rules.complexity["src/core/big.js"].updateBig = 17;
    const accepted = await run([], fake(), file, () => ({ baseline: q.parseBaseline(JSON.stringify(master)), allowed: true }));
    assert.equal(accepted.code, 0);
    assert.match(fs.readFileSync(summary, "utf8"), /### quality: accepted by \[rebaseline\]\n\n- complexity src\/core\/big\.js › updateBig 17 → 18/);
  } finally {
    for (const [k, v] of Object.entries(env)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

// the real git: the baseline of the merge-base, and who may say [rebaseline] (a commit that changes nothing but the baseline and the package files)
test("masterBaseline: reads the baseline at the merge-base, accepts [rebaseline] only from a commit that touches nothing else", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "quality-git-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "-c", "commit.gpgsign=false", ...args], { cwd: dir, encoding: "utf8" });
  const commit = (msg, files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); } git("add", "-A"); git("commit", "-q", "-m", msg); };
  const baseline = n => JSON.stringify({ version: 1, rules: {}, knip: [], duplication: { src: n } });   // a folder missing: master's file is read leniently
  try {
    git("init", "-q", "-b", "master");
    assert.deepEqual(q.masterBaseline("origin/master", dir).none && "none", "none", "no origin/master: nothing to compare with");
    commit("start", { "a.txt": "1" });
    git("update-ref", "refs/remotes/origin/master", "HEAD");
    assert.equal(q.masterBaseline("origin/master", dir), null, "master has no baseline yet: the first one is not compared");
    commit("master baseline", { "quality/baseline.json": baseline(1) });
    git("update-ref", "refs/remotes/origin/master", "HEAD");
    git("checkout", "-q", "-b", "SPEC-1-x");
    commit("SPEC-1: work", { "src/x.js": "x" });
    const m = q.masterBaseline("origin/master", dir);
    assert.deepEqual([m.baseline.duplication, m.allowed], [{ src: 1 }, false]);
    git("checkout", "-q", "master");
    commit("parallel spec lowers the baseline", { "quality/baseline.json": baseline(0.5) });
    git("update-ref", "refs/remotes/origin/master", "HEAD");
    git("checkout", "-q", "SPEC-1-x");
    assert.equal(q.masterBaseline("origin/master", dir).baseline.duplication.src, 1, "the merge-base's baseline, not master's tip");
    commit("SPEC-1: x [rebaseline]", { "src/y.js": "y", "quality/baseline.json": baseline(2) });
    assert.equal(q.masterBaseline("origin/master", dir).allowed, false, "a commit that also changes code does not allow it");
    commit("SPEC-1: baseline [rebaseline]", { "quality/baseline.json": baseline(3), "package-lock.json": "{}" });
    assert.equal(q.masterBaseline("origin/master", dir).allowed, true, "baseline and package files only");
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("main: no baseline → exit 1 and the command that makes one; --init writes it, and refuses to overwrite without --force", async () => {
  const file = tmpBaseline();
  try {
    assert.match((await run([], fake(), file)).out, /there is no quality\/baseline\.json.*--init/);
    assert.equal((await run([], fake(), file)).code, 1);
    assert.equal((await run(["--init"], fake(), file)).code, 0);
    assert.equal(read(file).rules.complexity["src/core/big.js"].updateBig, 18);
    const again = await run(["--init"], { eslint: () => assert.fail("it refuses before it measures") }, file);
    assert.equal(again.code, 1);
    assert.match(again.out, /--init --force/);
    assert.equal((await run(["--init", "--force"], fake(), file)).code, 0);
    assert.equal((await run([], fake(), file)).code, 0, "the state it was made from passes");
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("main: a worse function exits 1 and prints a short message; --update does not accept it, a better one it lowers", async () => {
  const file = tmpBaseline();
  try {
    await run(["--init"], fake(), file);
    const worse = fake({ eslint: [{ rule: "complexity", file: "src/core/big.js", fn: "updateBig", value: 19 }] });
    const r = await run([], worse, file);
    assert.equal(r.code, 1);
    assert.match(r.out, /quality: 1 problem\n {2}WORSE {1}complexity: src\/core\/big\.js › updateBig got worse, 18 → 19/);
    const u = await run(["--update"], worse, file);
    assert.equal(u.code, 1, "--update never raises a value");
    assert.equal(read(file).rules.complexity["src/core/big.js"].updateBig, 18);
    const better = fake({ eslint: [{ rule: "complexity", file: "src/core/big.js", fn: "updateBig", value: 13 }] });
    assert.equal((await run([], better, file)).code, 1, "better and not lowered fails");
    assert.equal((await run(["--update"], better, file)).code, 0);
    assert.equal(read(file).rules.complexity["src/core/big.js"].updateBig, 13);
    assert.equal((await run([], better, file)).code, 0);
  } finally { fs.rmSync(path.dirname(file), { recursive: true, force: true }); }
});

test("the baseline of the repo is valid JSON of the shape the script reads", () => {
  const b = q.parseBaseline(fs.readFileSync(path.join(import.meta.dirname, "..", "..", "quality", "baseline.json"), "utf8"));
  for (const rule of Object.keys(b.rules)) assert.ok(rules.RULE_IDS.includes(rule), `${rule} is a ratchet rule`);
  for (const f of b.knip) assert.ok(f.category && f.file && f.name && f.reason, `a knip finding needs a reason: ${JSON.stringify(f)}`);
  assert.deepEqual(Object.keys(b.duplication).sort(), [...q.FOLDERS].sort());
});
