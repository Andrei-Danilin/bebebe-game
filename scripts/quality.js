// SPEC-065: `npm run quality` — the automatic quality gates with a ratchet. It measures three things and compares them with quality/baseline.json:
//   1. complexity (ESLint: the rules of scripts/quality-rules.js) per function — file + function name + value, never a line number;
//   2. unused files, exports and dependencies (knip, knip.jsonc);
//   3. copied code (jscpd): the percentage of duplicated lines per folder.
// Today's numbers are the baseline: new code meets the limits, an old hot spot may not get worse, and when something gets better the baseline is lowered in
// the same commit (so it never creeps back). `npm run lint` does not fail on these rules; this does.
//   node scripts/quality.js                  measure and compare; exit 1 when a rule above is broken (what to do is in the message). It also checks that the branch's
//                                            baseline does not hold more than origin/master's (see `guard`: a baseline that only grows is no ratchet)
//   node scripts/quality.js --update         only LOWER the baseline: smaller values, removed entries; never adds anything
//   node scripts/quality.js --changed        the same, but only the files changed against master (what the reviewers read; short)
//   node scripts/quality.js --init [--force] write the baseline from the present state (the first one, or a deliberate re-baseline: `[rebaseline]` in a commit message)
//   node scripts/quality.js --top [N]        the N (5) worst functions of the baseline by cognitive complexity — no tool runs (the quarterly review's hot spots)
// The comparison is pure (compare, update, init, guard: no file, no tool) and tested with fake tool output in tests/core/quality-gates.test.mjs; the tools run behind
// `runners` ({ eslint, knip, jscpd }), so a test passes fakes. Nothing here is required at the top that needs `npm ci`.
const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const { RULES, RULE_IDS, messageValue } = require("./quality-rules.js");
const { arg, flag } = require("./cli");

const ROOT = path.resolve(__dirname, "..");
const BASELINE_FILE = path.join(ROOT, "quality", "baseline.json");
const FOLDERS = ["src", "online/src", "scripts", "tests"];   // jscpd's scope (AC 3) and the duplication table
const SKIP_DIRS = ["node_modules", "vendor", "fixtures"], SKIP_FILES = ["src/core/build.js", "src/client/art-names.js"];   // neither jscpd nor the line counts see them (AC 3)
const JSCPD = { minTokens: 40, minLines: 5, ignore: [...SKIP_DIRS.map(d => `**/${d}/**`), ...SKIP_FILES.map(f => `**/${f}`)] };
const DUP_TOLERANCE = 0.1;                                   // a folder's duplication may rise by this many percentage points (AC 4)
const MAX_LINES = 30;                                        // a report, a summary and a --changed list never print more lines than this
const UPDATE = "npm run quality -- --update";
const REBASELINE = "[rebaseline]";                           // in a commit message of the branch: the baseline may grow on purpose (after a big refactor or a new tool version)
const DEFAULT_REASON = "accepted at the first baseline (SPEC-065): remove it, or write here why it stays";

const sortObject = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : Number(a > b))));
const mapValues = (o, f) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
const sortRules = rules => sortObject(mapValues(rules, byFile => sortObject(mapValues(byFile, sortObject))));
const knipKey = f => `${f.category}|${f.file}|${f.name}`;
const round2 = n => Math.round(n * 100) / 100;
const byKnipKey = (a, b) => (knipKey(a) < knipKey(b) ? -1 : 1);

// ---------------------------------------------------------------- pure: the shape of the findings

/** { rule: { file: { fn: value } } } as rows [{ rule, file, fn, value }] (the inverse of groupRules) */
const flatten = rules => Object.entries(rules).flatMap(([rule, byFile]) => Object.entries(byFile).flatMap(([file, fns]) => Object.entries(fns).map(([fn, value]) => ({ rule, file, fn, value }))));
const valueAt = (rules, rule, file, fn) => rules[rule]?.[file]?.[fn];
const setAt = (rules, rule, file, fn, value) => { ((rules[rule] ||= {})[file] ||= {})[fn] = value; };

/** ESLint findings [{ rule, file, fn, value }] → { rule: { file: { fn: value } } }. A numbered rule keeps the worst value of the function, a counting rule adds up. */
function groupRules(entries) {
  const out = {};
  for (const { rule, file, fn, value } of entries) {
    const was = valueAt(out, rule, file, fn) || 0;
    setAt(out, rule, file, fn, RULES[rule].re ? Math.max(was, value) : was + value);
  }
  return out;
}

/** jscpd clones [{ a: { file, start, end }, b: { … } }] and the line count per scanned file → { folders: { folder: percent }, files: { file: duplicated lines } } (a line counted once) */
function duplication(clones, lineCounts, folders = FOLDERS) {
  const ranges = {};
  for (const c of clones) for (const s of [c.a, c.b]) (ranges[s.file] ||= []).push([s.start, s.end]);
  const files = mapValues(ranges, rs => new Set(rs.flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i))).size);
  const percent = folder => {
    const mine = Object.entries(lineCounts).filter(([file]) => file.startsWith(`${folder}/`));
    const total = mine.reduce((s, [, n]) => s + n, 0), dup = mine.reduce((s, [file]) => s + (files[file] || 0), 0);
    return total ? round2((dup / total) * 100) : 0;
  };
  return { folders: Object.fromEntries(folders.map(f => [f, percent(f)])), files };
}

// ---------------------------------------------------------------- pure: functions of one name

// The same function name twice in a file is `name`, `name #2`, … in source order (scripts/quality-names.js). Moving code or adding one before it would swap the numbers,
// so the baseline compares such a family of siblings as a multiset: its values, biggest first. A family that grew (another function over the limit) is new; a value that rose is worse.
const baseOf = fn => /^(.*) #\d+$/.exec(fn)?.[1] ?? fn;
const familyKey = f => [f.rule, f.file, f.base].join("\0");

/** { rule: { file: { fn: value } } } → Map(key → { rule, file, base, items: [{ fn, value }] biggest first }) */
function families(rules) {
  const out = new Map();
  for (const { rule, file, fn, value } of flatten(rules)) {
    const base = baseOf(fn), key = familyKey({ rule, file, base });
    if (!out.has(key)) out.set(key, { rule, file, base, items: [] });
    out.get(key).items.push({ fn, value });
  }
  for (const f of out.values()) f.items.sort((a, b) => b.value - a.value || (a.fn < b.fn ? -1 : 1));
  return out;
}

// ---------------------------------------------------------------- pure: compare

// one problem is { kind: "new" | "worse" | "stale", tool: "rule" | "knip" | "dup", rule, file, name, was, now, message }
// `w` and `n` are the baseline's and the measured { fn, value } of the same place in a family (undefined when there is none)
function ruleProblem(rule, file, w, n) {
  const { limit, hint } = RULES[rule], name = (n || w).fn, base = { tool: "rule", rule, file, name };
  if (!w) return { ...base, kind: "new", now: n.value, message: `${rule}: ${file} › ${name} is ${n.value} (limit ${limit}) and not in the baseline. New code meets the limit: ${hint}.` };
  if (!n) return { ...base, kind: "stale", was: w.value, now: null, message: `${rule}: ${file} › ${name} is no longer over the limit or gone. Lower the baseline: ${UPDATE}, then commit quality/baseline.json.` };
  if (n.value > w.value) return { ...base, kind: "worse", was: w.value, now: n.value, message: `${rule}: ${file} › ${name} got worse, ${w.value} → ${n.value} (limit ${limit}). Bring it back to ${w.value} or lower: ${hint}.` };
  if (n.value < w.value) return { ...base, kind: "stale", was: w.value, now: n.value, message: `${rule}: ${file} › ${name} is better, ${w.value} → ${n.value}. Lower the baseline: ${UPDATE}, then commit quality/baseline.json.` };
  return null;
}

/** the file of a baseline function of the same name that is gone from the measured state, for the "you moved it" hint */
function movedFrom(was, now, p) {
  const base = baseOf(p.name);
  for (const f of was.values()) if (f.rule === p.rule && f.base === base && f.file !== p.file && !now.has(familyKey(f))) return f.file;
  return null;
}

/** to a new function: where its name is in the baseline (moved to another file, or renamed in this one) — a key of quality/baseline.json is a name, so the entry must follow it */
function addHints(problems, was, now) {
  const stale = problems.filter(p => p.kind === "stale"), paired = new Set();
  for (const p of problems.filter(q => q.kind === "new")) {
    const from = movedFrom(was, now, p);
    if (from) p.message += ` The baseline has a function of this name in ${from}: if you moved it, move its entry in quality/baseline.json by hand.`;
    const twin = stale.find(s => s.rule === p.rule && s.file === p.file && s.was >= p.now && !paired.has(s));
    if (twin) { paired.add(twin); p.message += ` If you renamed ${twin.name} to ${p.name}, rename its key in quality/baseline.json.`; }
  }
  return problems;
}

function compareRules(baselineRules, currentRules, inScope) {
  const was = families(baselineRules), now = families(currentRules), out = [];
  for (const key of [...new Set([...was.keys(), ...now.keys()])].sort()) {
    const w = was.get(key), n = now.get(key), { rule, file } = w || n;
    if (!inScope(file)) continue;
    for (let i = 0; i < Math.max(w?.items.length ?? 0, n?.items.length ?? 0); i++) {
      const p = ruleProblem(rule, file, w?.items[i], n?.items[i]);
      if (p) out.push(p);
    }
  }
  return addHints(out, was, now);
}

// knip's kinds of finding, in words, and what to do about each
const KNIP = {
  files: { is: f => `the file ${f.file} is not imported by anything`, fix: "Delete it, or import it" },
  exports: { is: f => `the export "${f.name}" of ${f.file} is imported by nobody`, fix: "Drop the `export` (or the code)" },
  types: { is: f => `the type "${f.name}" of ${f.file} is imported by nobody`, fix: "Drop the `export` (or the type)" },
  duplicates: { is: f => `${f.file} exports the same thing twice (${f.name})`, fix: "Drop one of the exports" },
  dependencies: { is: f => `the dependency "${f.name}" of ${f.file} is not used`, fix: "Remove it from package.json" },
  devDependencies: { is: f => `the dev dependency "${f.name}" of ${f.file} is not used`, fix: "Remove it from package.json" },
  unlisted: { is: f => `"${f.name}" is imported in ${f.file} but not listed in a package.json`, fix: "List it in package.json" },
  unresolved: { is: f => `the import "${f.name}" in ${f.file} does not resolve`, fix: "Fix the path" },
  binaries: { is: f => `the command "${f.name}" in ${f.file} is not provided by a dependency`, fix: "List its package" }
};
const knipNew = f => `knip: ${KNIP[f.category].is(f)}, and it is new. ${KNIP[f.category].fix}. If knip cannot see how it is used (a test through page.evaluate, the import map, window.__bb), add it to knip.jsonc with the reason.`;

function compareKnip(baselineKnip, currentKnip, inScope) {
  const was = new Map(baselineKnip.map(f => [knipKey(f), f])), now = new Map(currentKnip.map(f => [knipKey(f), f])), out = [];
  const problem = (kind, f, message) => ({ kind, tool: "knip", rule: "knip", file: f.file, name: `${f.category} ${f.name}`, message });
  for (const [k, f] of now) if (!was.has(k) && inScope(f.file)) out.push(problem("new", f, knipNew(f)));
  for (const [k, f] of was) {
    if (!now.has(k) && inScope(f.file)) out.push(problem("stale", f, `knip: ${f.category} "${f.name}" in ${f.file} is used or gone now. Remove it from the baseline: ${UPDATE}, then commit quality/baseline.json.`));
  }
  return out;
}

function compareDup(baselineDup, currentDup, files) {
  const out = [];
  for (const folder of Object.keys(currentDup).sort()) {
    if (files && ![...files].some(f => f.startsWith(`${folder}/`))) continue;
    const w = baselineDup[folder], n = currentDup[folder], base = { tool: "dup", rule: "duplication", file: folder, name: folder };
    if (n > round2(w + DUP_TOLERANCE)) out.push({ ...base, kind: "worse", was: w, now: n, message: `duplication: ${folder} is ${n}% of its lines, the baseline says ${w}% (allowed +${DUP_TOLERANCE}). Copied code was added: \`npm run quality -- --changed\` lists the duplicated lines per changed file; use the existing helper or extract a shared one.` });
    else if (n < round2(w - DUP_TOLERANCE)) out.push({ ...base, kind: "stale", was: w, now: n, message: `duplication: ${folder} fell to ${n}% (baseline ${w}%). Lower the baseline: ${UPDATE}, then commit quality/baseline.json.` });
  }
  return out;
}

/**
 * baseline + current findings → the problems. `files` (a Set) limits it to those files (--changed); a folder's duplication counts when one of its files is in it.
 * @returns {{ ok: boolean, problems: object[] }}
 */
function compare(baseline, current, { files = null } = {}) {
  const inScope = f => !files || files.has(f);
  const problems = [...compareRules(baseline.rules, current.rules, inScope), ...compareKnip(baseline.knip, current.knip, inScope), ...compareDup(baseline.duplication, current.dup, files)];
  return { ok: problems.length === 0, problems };
}

// ---------------------------------------------------------------- pure: update, init

function updateRules(was, now) {
  const cur = families(now), rules = {};
  let lowered = 0, removed = 0;
  for (const f of families(was).values()) {
    const have = cur.get(familyKey(f))?.items ?? [];
    f.items.forEach(({ fn, value }, i) => {
      if (i >= have.length) { removed++; return; }
      const v = Math.min(value, have[i].value);
      if (v < value) lowered++;
      setAt(rules, f.rule, f.file, fn, v);
    });
  }
  return { rules: sortRules(rules), lowered, removed };
}

function updateKnip(was, now) {
  const found = new Set(now.map(knipKey)), kept = was.filter(f => found.has(knipKey(f)));
  return { knip: kept, removed: was.length - kept.length };
}

function updateDup(was, now) {
  let lowered = 0;
  const duplication = mapValues(was, w => w);
  for (const [folder, w] of Object.entries(was)) if (now[folder] !== undefined && now[folder] < w) { duplication[folder] = now[folder]; lowered++; }
  return { duplication, lowered };
}

/** the baseline, lowered to the present state: smaller numbers, removed entries; nothing is added and nothing goes up. */
function update(baseline, current) {
  const r = updateRules(baseline.rules, current.rules), k = updateKnip(baseline.knip, current.knip), d = updateDup(baseline.duplication, current.dup);
  return { baseline: { ...baseline, rules: r.rules, knip: k.knip, duplication: d.duplication }, lowered: r.lowered + d.lowered, removed: r.removed + k.removed };
}

/**
 * a new baseline from the present state (the first one, or a deliberate re-baseline). A knip finding that the `previous` list (the old baseline's `knip`) already accepted keeps its
 * reason, so a re-baseline never wipes what was written by hand; any other gets the default reason, to be written by hand.
 */
function init(current, previous = []) {
  const reasons = new Map(previous.map(f => [knipKey(f), f.reason]));
  const knip = [...current.knip].sort(byKnipKey).map(f => ({ category: f.category, file: f.file, name: f.name, reason: reasons.get(knipKey(f)) || DEFAULT_REASON }));
  return { version: 1, rules: sortRules(current.rules), knip, duplication: sortObject({ ...current.dup }) };
}

// ---------------------------------------------------------------- pure: the baseline may not grow (against origin/master's)

// The ratchet only means something while the baseline file goes down: a branch could "accept" its own new hot spot by writing it into quality/baseline.json (or `--init --force`).
// So the branch's file is compared with master's (the merge-base's), and every entry that was added or raised is listed and fails — unless a removed entry of the same rule had at least
// that value and explains it: in the same file (the function was renamed, its entry followed it) or, in another file, with the same function name (the base of `name #2`: it moved).
// Each removed entry explains one added entry. A first baseline (master has none) is not compared.
function guardRules(master, branch) {
  const gone = flatten(master).filter(r => valueAt(branch, r.rule, r.file, r.fn) === undefined), out = [];
  const explains = r => g => g.rule === r.rule && g.value >= r.value && (g.file === r.file || baseOf(g.fn) === baseOf(r.fn));
  for (const r of flatten(branch)) {
    const was = valueAt(master, r.rule, r.file, r.fn);
    if (was !== undefined && r.value <= was) continue;
    const i = gone.findIndex(explains(r));
    if (i >= 0) { gone.splice(i, 1); continue; }
    out.push({ kind: was === undefined ? "added" : "raised", tool: "baseline", rule: r.rule, file: r.file, name: r.fn, was, now: r.value });
  }
  return out;
}

function guardKnip(master, branch) {
  const had = new Set(master.map(knipKey)), has = new Set(branch.map(knipKey));
  const gone = master.filter(f => !has.has(knipKey(f))), out = [];
  for (const f of branch.filter(x => !had.has(knipKey(x)))) {
    const i = gone.findIndex(g => g.category === f.category && g.name === f.name);
    if (i >= 0) gone.splice(i, 1);
    else out.push({ kind: "added", tool: "baseline", rule: "knip", file: f.file, name: `${f.category} ${f.name}` });
  }
  return out;
}

const guardDup = (master, branch) => Object.entries(branch).filter(([folder, n]) => n > (master[folder] ?? -1))
  .map(([folder, n]) => ({ kind: master[folder] === undefined ? "added" : "raised", tool: "baseline", rule: "duplication", file: folder, name: folder, was: master[folder], now: n }));

/** the entries `branch` added or raised against `master` and nothing explains → problems (both are baselines); `what` is the short line, `message` says what to do */
function guard(master, branch) {
  const found = [...guardRules(master.rules, branch.rules), ...guardKnip(master.knip, branch.knip), ...guardDup(master.duplication, branch.duplication)];
  return found.map(p => {
    const what = `${p.rule} ${p.file}${p.rule === "duplication" ? "" : ` › ${p.name}`}${p.now === undefined ? "" : ` ${p.was ?? "-"} → ${p.now}`}`;
    return { ...p, what, message: `baseline ${p.kind}: ${what} is more than the merge-base's quality/baseline.json holds. The baseline only goes down: fix the code, or rename or move the entry of the function you renamed or moved. A deliberate re-baseline: ${REBASELINE} in a commit that changes nothing but quality/baseline.json and the package files.` };
  });
}

// ---------------------------------------------------------------- pure: reports

/** the problem lines of a report, at most `max`, then "… and N more" */
function problemLines(problems, max = MAX_LINES) {
  const lines = problems.slice(0, max).map(p => `  ${p.kind.toUpperCase().padEnd(5)} ${p.message}`);
  if (problems.length > max) lines.push(`  … and ${problems.length - max} more (run \`npm run quality\` for all of them)`);
  return lines;
}

/** the n baseline functions with the highest cognitive complexity, worst first → [{ file, name, value }] */
function topHotSpots(baseline, n = 5) {
  return flatten(baseline.rules).filter(r => r.rule === "sonarjs/cognitive-complexity").map(({ file, fn, value }) => ({ file, name: fn, value }))
    .sort((a, b) => b.value - a.value || (a.file < b.file ? -1 : 1)).slice(0, n);
}

/** the markdown table the CI job writes into its summary on failure */
function summaryMarkdown(problems, max = MAX_LINES) {
  const cell = s => String(s).replace(/\|/g, "\\|");
  const where = p => (p.rule === "duplication" ? cell(p.file) : `${cell(p.file)} › ${cell(p.name)}`);
  const rows = problems.slice(0, max).map(p => `| ${p.kind} | ${cell(p.rule)} | ${where(p)} | ${p.was ?? ""} | ${p.now ?? ""} |`);
  const more = problems.length > max ? `\n\n… and ${problems.length - max} more.` : "";
  return [`### quality: ${problems.length} problem${problems.length === 1 ? "" : "s"}`, "", "| what | rule | where | baseline | now |", "|---|---|---|---|---|", ...rows].join("\n") + more + `\n\nNew code meets the limits; an old hot spot may not get worse. Better than the baseline? Run \`${UPDATE}\` and commit quality/baseline.json.\n`;
}

/** --changed: the hot spots of the changed files that the baseline still holds, and the duplicated lines per changed file; short */
function touchedLines(baseline, current, files, dupFiles = {}, max = MAX_LINES) {
  const lines = flatten(current.rules).filter(r => files.has(r.file) && valueAt(baseline.rules, r.rule, r.file, r.fn) >= r.value)
    .map(r => { const was = valueAt(baseline.rules, r.rule, r.file, r.fn); return `  old   ${r.rule} ${r.file} › ${r.fn} ${r.value}${r.value < was ? ` (baseline ${was})` : ""}`; });
  const dups = Object.entries(dupFiles).filter(([f]) => files.has(f)).sort((a, b) => b[1] - a[1]);
  for (const [f, n] of dups.slice(0, 5)) lines.push(`  copy  ${f}: ${n} duplicated line${n === 1 ? "" : "s"} in the file (old and new)`);
  return lines.length > max ? [...lines.slice(0, max), `  … and ${lines.length - max} more`] : lines;
}

// ---------------------------------------------------------------- the baseline file

/** the baseline's text → the baseline with every part present; a version this script does not read, or (`strict`) a folder with no duplication number, is an error (checked once, here); master's baseline is read leniently */
function parseBaseline(text, strict = true) {
  const json = JSON.parse(text);
  if (json.version !== 1) throw new Error(`quality/baseline.json has version ${json.version}; this script reads version 1`);
  const baseline = { rules: {}, knip: [], duplication: {}, ...json };
  const missing = FOLDERS.filter(f => typeof baseline.duplication[f] !== "number");
  if (strict && missing.length) throw new Error(`quality/baseline.json has no duplication number for ${missing.join(", ")}: \`node scripts/quality.js --init --force\` writes it again`);
  return baseline;
}
const loadBaseline = file => (fs.existsSync(file) ? parseBaseline(fs.readFileSync(file, "utf8")) : null);
const saveBaseline = (file, b) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(b, null, 2)}\n`); };

// ---------------------------------------------------------------- the tools (not pure; each returns the normalized findings)

const git = (args, cwd = ROOT) => spawnSync("git", args, { cwd, encoding: "utf8" });
const normPath = p => String(p).replace(/^\\\\\?\\/, "").replace(/\\/g, "/");
const rel = p => path.relative(ROOT, normPath(p)).replace(/\\/g, "/");
const skipped = f => SKIP_FILES.includes(f) || f.split("/").some(d => SKIP_DIRS.includes(d));

/** the JavaScript files of the tracked folders, as jscpd sees them (a file that is not in git, a local scratch, is not counted) */
const trackedJs = () => git(["ls-files", "-z", "--", ...FOLDERS]).stdout.split("\0").filter(f => /\.(m?js|cjs)$/.test(f) && !skipped(f));

/**
 * One ESLint result → [{ rule, file, fn, value }] for the ratchet's rules. `readSource()` gives the file's text (read only when there is something to name).
 * (runEslint turns inline config off, so no comment hides or retunes a rule: nothing here depends on one.)
 */
function findingsOf({ messages }, file, readSource) {
  const fatal = messages.find(m => m.fatal);
  if (fatal) throw new Error(`${file}:${fatal.line}: cannot parse: ${fatal.message}`);
  const own = messages.filter(m => RULE_IDS.includes(m.ruleId));
  if (!own.length) return [];
  const names = require("./quality-names.js").functionNames(readSource());
  return own.map(m => {
    const value = messageValue(m.ruleId, m.message);
    if (value === null) throw new Error(`${file}:${m.line}: cannot read the measured value of ${m.ruleId} from: ${m.message}`);
    return { rule: m.ruleId, file, fn: names.at(m.line, m.column), value };
  });
}

/** ESLint with the ratchet's rules (eslint.config.js has them; only they run, as scripts/lint.js runs everything else; no inline config: a comment cannot switch a rule off or change its limit) → [{ rule, file, fn, value }] */
async function runEslint() {
  const { ESLint } = require("eslint");
  const eslint = new ESLint({ cwd: ROOT, allowInlineConfig: false, ruleFilter: ({ ruleId }) => RULE_IDS.includes(ruleId) });
  const results = await eslint.lintFiles(["src", "online/src", "tests"]);
  return results.flatMap(r => findingsOf(r, rel(r.filePath), () => fs.readFileSync(r.filePath, "utf8")));
}

const run = args => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, args, { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  child.stdout.on("data", d => { out += d; });
  child.stderr.on("data", d => { err += d; });
  child.on("error", reject);
  child.on("close", code => resolve({ code, out, err }));
});

/**
 * knip's JSON → [{ category, file, name }] for the kinds of finding in KNIP only; a field it adds one day (`owners`, `catalog`, …) is not a finding.
 * An item is { name } (a file is named by its path) or, for `duplicates`, a list of them (named by their names joined).
 */
function knipFindings(json) {
  const nameOf = (it, category, file) => {
    if (category === "files") return file;
    return Array.isArray(it) ? it.map(x => x.name).join("|") : it.name;
  };
  return (json.issues || []).flatMap(issue => Object.keys(KNIP).flatMap(category => (Array.isArray(issue[category]) ? issue[category] : [])
    .map(it => ({ category, file: normPath(issue.file), name: nameOf(it, category, normPath(issue.file)) }))));
}

async function runKnip() {
  const r = await run([path.join(ROOT, "node_modules", "knip", "bin", "knip.js"), "--reporter", "json", "--no-progress"]);
  try { return knipFindings(JSON.parse(r.out)); } catch { throw new Error(`knip printed no JSON (exit ${r.code}): ${(r.err || r.out).slice(0, 400)}`); }
}

/** jscpd → { clones: [{ a, b }], lines: { file: line count } } */
async function runJscpd() {
  const dir = fs.mkdtempSync(path.join(require("os").tmpdir(), "jscpd-"));
  try {
    const args = [path.join(ROOT, "node_modules", "jscpd", "run-jscpd.js"), "--silent", "--absolute", "--format", "javascript", "--min-tokens", String(JSCPD.minTokens), "--min-lines", String(JSCPD.minLines),
      "--reporters", "json", "--output", dir, "--ignore", JSCPD.ignore.join(","), ...FOLDERS];
    const r = await run(args);
    const report = path.join(dir, "jscpd-report.json");
    if (!fs.existsSync(report)) throw new Error(`jscpd wrote no report (exit ${r.code}): ${(r.err || r.out).slice(0, 400)}`);
    const side = (s, lines) => ({ file: rel(s.name), start: s.start, end: s.start + lines - 1 });
    const clones = (JSON.parse(fs.readFileSync(report, "utf8")).duplicates || []).map(d => ({ a: side(d.firstFile, d.lines), b: side(d.secondFile, d.lines) }));
    return { clones, lines: Object.fromEntries(trackedJs().map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").length])) };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- git: the files changed against master (--changed), master's baseline (the guard)

function changedFiles() {
  const base = ["origin/master", "master"].map(ref => git(["merge-base", "HEAD", ref])).find(r => r.status === 0 && r.stdout.trim())?.stdout.trim();
  if (!base) throw new Error("--changed needs master (or origin/master) to compare with: git fetch origin");
  return new Set([git(["diff", "--name-only", base]), git(["ls-files", "--others", "--exclude-standard"])].flatMap(r => r.stdout.split("\n")).map(f => f.trim().replace(/\\/g, "/")).filter(Boolean));
}

// the commits of the branch that may allow the baseline to grow: they say `[rebaseline]` and change nothing but the baseline and the package files (a merge commit changes "nothing": not accepted)
const REBASELINE_FILES = ["quality/baseline.json", "package.json", "package-lock.json"];
function allowedRebaseline(base, cwd) {
  const hashes = git(["log", "--format=%H", "--fixed-strings", "--grep", REBASELINE, `${base}..HEAD`], cwd).stdout.split("\n").filter(Boolean);
  return hashes.some(h => {
    const files = git(["diff-tree", "--no-commit-id", "--name-only", "-r", h], cwd).stdout.split("\n").filter(Boolean);
    return files.length > 0 && files.every(f => REBASELINE_FILES.includes(f));
  });
}

/**
 * The baseline the branch started from (at its merge-base with origin/master, so a parallel spec that lowered master's baseline never reddens this branch) and whether a commit
 * allows it to grow → { baseline, allowed }; { none: why } when there is nothing to compare with (no origin/master here: a CI checkout without history); null when master has no baseline yet (the first one).
 */
function masterBaseline(ref = "origin/master", cwd = ROOT) {
  const merged = git(["merge-base", "HEAD", ref], cwd);
  if (merged.status !== 0) return { none: `no ${ref} (git fetch origin; in CI: fetch-depth 0)` };
  const base = merged.stdout.trim(), shown = git(["show", `${base}:quality/baseline.json`], cwd);
  return shown.status === 0 ? { baseline: parseBaseline(shown.stdout, false), allowed: allowedRebaseline(base, cwd) } : null;
}

// ---------------------------------------------------------------- measure: run the tools (in parallel) → findings

/** @returns {Promise<{ rules, knip, dup, dupFiles }>} */
async function measure(runners) {
  const [lint, knip, cpd] = await Promise.all([runners.eslint(), runners.knip(), runners.jscpd()]);
  const d = duplication(cpd.clones, cpd.lines);
  return { rules: groupRules(lint), knip, dup: d.folders, dupFiles: d.files };
}

// ---------------------------------------------------------------- the command line

const countFunctions = rules => flatten(rules).length;
const dupText = dup => Object.entries(dup).map(([folder, pct]) => `${folder} ${pct}%`).join(", ");
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** the accepted knip findings of the baseline there is (any shape: a broken or missing file has none) */
const knipOf = file => { try { return JSON.parse(fs.readFileSync(file, "utf8")).knip ?? []; } catch { return []; } };

/** CI: the markdown goes into the job summary (a courtesy: a failed write changes nothing) */
function summarize(markdown) {
  if (!process.env.GITHUB_STEP_SUMMARY) return;
  try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${markdown}\n`); } catch { /* the summary is a courtesy */ }
}

async function runInit({ runners, force, file, log }) {
  if (fs.existsSync(file) && !force) {
    log(`quality: quality/baseline.json exists. \`--init --force\` writes it again from the present state (a first baseline, or a deliberate re-baseline after a big refactor: put ${REBASELINE} in a commit message).`);
    return 1;
  }
  const current = await measure(runners), fresh = init(current, knipOf(file));
  saveBaseline(file, fresh);
  log(`quality: baseline written: ${countFunctions(current.rules)} functions over a limit, ${fresh.knip.length} knip findings, duplication ${dupText(fresh.duplication)}`);
  return 0;
}

function runUpdate({ current, baseline, file, log }) {
  const r = update(baseline, current);
  saveBaseline(file, r.baseline);
  log(`quality: baseline lowered: ${r.lowered} values, ${r.removed} entries removed. Commit quality/baseline.json.`);
  const left = compare(r.baseline, current);
  if (left.ok) return 0;
  log("quality: still broken (--update never adds or raises anything):");
  for (const l of problemLines(left.problems)) log(l);
  return 1;
}

function runTop({ n, file, log }) {
  const baseline = loadBaseline(file);
  if (!baseline) { log("quality: there is no quality/baseline.json."); return 1; }
  for (const h of topHotSpots(baseline, n)) log(`${String(h.value).padStart(4)}  ${h.file} › ${h.name}`);
  return 0;
}

const okLine = ({ files, current, seconds }) => (files
  ? `quality --changed: no new violation, nothing worse (${seconds()})`
  : `quality: ok. ${countFunctions(current.rules)} old hot spots, ${current.knip.length} accepted knip findings, duplication ${dupText(current.dup)} (${seconds()})`);

/** the guard's verdict → { problems, accepted }: what fails, and what a `[rebaseline]` commit accepted (listed in the log and in the CI summary, so a person sees it) */
function guardOutcome({ against, baseline, log }) {
  if (!against) return { problems: [], accepted: [] };
  if (against.none) {
    log(`quality: baseline guard skipped: ${against.none}`);
    const stop = { kind: "skipped", tool: "baseline", rule: "guard", file: "quality/baseline.json", name: "guard", message: `the baseline guard cannot run: ${against.none}` };
    return { problems: process.env.CI ? [stop] : [], accepted: [] };
  }
  const grown = guard(against.baseline, baseline);
  return against.allowed ? { problems: [], accepted: grown } : { problems: grown, accepted: [] };
}

function reportAccepted(accepted, log) {
  log(`quality: the baseline grew on purpose (${REBASELINE}): ${plural(accepted.length, "entry")}`);
  const shown = accepted.slice(0, MAX_LINES), more = accepted.length > MAX_LINES ? `\n- … and ${accepted.length - MAX_LINES} more` : "";
  for (const p of shown) log(`  accepted ${p.what}`);
  summarize(`### quality: accepted by ${REBASELINE}\n\n${shown.map(p => `- ${p.what}`).join("\n")}${more}\n`);
}

function runCheck({ current, baseline, files, log, seconds, master }) {
  const { problems: grown, accepted } = guardOutcome({ against: master(), baseline, log });
  const problems = [...compare(baseline, current, { files }).problems, ...grown];
  if (files) for (const l of [`quality --changed: ${plural(files.size, "changed file")} against master`, ...touchedLines(baseline, current, files, current.dupFiles)]) log(l);
  if (accepted.length) reportAccepted(accepted, log);
  if (!problems.length) { log(okLine({ files, current, seconds })); return 0; }
  log(`quality: ${plural(problems.length, "problem")}${files ? " in the changed files" : ""}`);
  for (const l of problemLines(problems)) log(l);
  summarize(summaryMarkdown(problems));
  return 1;
}

const RUNNERS = { eslint: runEslint, knip: runKnip, jscpd: runJscpd };

/** the command: returns the exit code. `runners` are the tools, `file` the baseline, `master` says what origin/master's baseline is (a test passes fakes). */
async function main(argv = process.argv.slice(2), deps = {}) {
  const { runners, log, file, master } = { runners: RUNNERS, log: console.log, file: BASELINE_FILE, master: masterBaseline, ...deps };
  const started = Date.now();
  if (flag("--top", argv)) return runTop({ n: Number(arg("--top", undefined, argv)) || 5, file, log });
  if (flag("--init", argv)) return runInit({ runners, force: flag("--force", argv), file, log });
  const baseline = loadBaseline(file);
  if (!baseline) { log("quality: there is no quality/baseline.json. The first one is written by `node scripts/quality.js --init`."); return 1; }
  const current = await measure(runners);
  if (flag("--update", argv)) return runUpdate({ current, baseline, file, log });
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  return runCheck({ current, baseline, files: flag("--changed", argv) ? changedFiles() : null, log, seconds, master });
}

module.exports = { FOLDERS, JSCPD, masterBaseline, flatten, groupRules, duplication, compare, update, init, guard, parseBaseline, problemLines, summaryMarkdown, touchedLines, topHotSpots, knipFindings, findingsOf, measure, main };

if (require.main === module) {
  main().then(code => { process.exitCode = code; }, e => {
    console.error(`quality: ${e.message}`);
    summarize(`### quality: the tool stopped\n\n${String(e.message).slice(0, 500)}\n`);
    process.exitCode = 2;
  });
}
