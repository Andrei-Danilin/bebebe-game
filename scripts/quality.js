// SPEC-065: `npm run quality` — the automatic quality gates with a ratchet. It measures three things and compares them with quality/baseline.json:
//   1. complexity (ESLint: the rules of scripts/quality-rules.js) per function — file + function name + value, never a line number;
//   2. unused files, exports and dependencies (knip, knip.jsonc);
//   3. copied code (jscpd): the percentage of duplicated lines per folder.
// Today's numbers are the baseline: new code meets the limits, an old hot spot may not get worse, and when something gets better the baseline is lowered in
// the same commit (so it never creeps back). `npm run lint` does not fail on these rules; this does.
//   node scripts/quality.js                  measure and compare; exit 1 when a rule above is broken (what to do is in the message)
//   node scripts/quality.js --update         only LOWER the baseline: smaller values, removed entries; never adds anything
//   node scripts/quality.js --changed        the same, but only the files changed against master (what the reviewers read; short)
//   node scripts/quality.js --init [--force] write the baseline from the present state (the first one, or a deliberate re-baseline)
//   node scripts/quality.js --top [N]        the N (5) worst functions of the baseline by cognitive complexity — no tool runs (the quarterly review's hot spots)
// The comparison is pure (compare, update, init: no file, no tool) and tested with fake tool output in tests/core/quality-gates.test.mjs; the tools run behind
// `runners` ({ eslint, knip, jscpd }), so a test passes fakes. Nothing here is required at the top that needs `npm ci`.
const fs = require("fs");
const path = require("path");
const { spawn, spawnSync } = require("child_process");
const rules = require("./quality-rules.js");

const ROOT = path.resolve(__dirname, "..");
const BASELINE_FILE = path.join(ROOT, "quality", "baseline.json");
const FOLDERS = ["src", "online/src", "scripts", "tests"];   // jscpd's scope (AC 3) and the duplication table
const LINT_TARGETS = ["src", "online/src", "tests"];        // ESLint's scope (AC 1)
const DUP_TOLERANCE = 0.1;                                   // a folder's duplication may rise by this many percentage points (AC 4)
const JSCPD = { minTokens: 40, minLines: 5, ignore: ["**/node_modules/**", "**/vendor/**", "**/fixtures/**", "**/src/core/build.js", "**/src/client/art-names.js"] };
const MAX_LINES = 30;                                        // a report never prints more problem lines than this
const UPDATE = "npm run quality -- --update";

// What to do per rule: the end of the message of a new or a worse function.
const HINTS = {
  complexity: "split the function, return early, use a table instead of a chain of ifs",
  "sonarjs/cognitive-complexity": "split the function, return early, flatten the nesting",
  "max-depth": "flatten the nesting with early returns or a helper",
  "max-lines-per-function": "split it into smaller functions that each do one thing",
  "max-params": "pass one options object",
  "max-nested-callbacks": "name the inner callbacks as functions",
  "no-nested-ternary": "use if/else or a small table",
  "no-else-return": "drop the else after a return",
  "no-lonely-if": "write `else if` instead of an if alone in an else",
  "no-useless-return": "drop the return that ends the function",
  "sonarjs/no-identical-functions": "use the other function instead of a second copy",
  "sonarjs/no-collapsible-if": "merge the two ifs with &&",
  "sonarjs/no-redundant-jump": "drop the jump (continue/return) that ends the block",
  "sonarjs/prefer-single-boolean-return": "return the condition itself",
  "sonarjs/no-small-switch": "use an if (a switch with less than three cases)",
  "sonarjs/no-all-duplicated-branches": "the branches are the same: drop the condition",
  "sonarjs/no-identical-conditions": "the same condition twice: one of them is wrong or useless"
};

const sortObject = o => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
const knipKey = f => `${f.category}|${f.file}|${f.name}`;
const round2 = n => Math.round(n * 100) / 100;
const dupPct = (dup, lines) => (lines ? round2((dup / lines) * 100) : 0);

// ---------------------------------------------------------------- pure: from tool output to findings

/**
 * ESLint findings [{ rule, file, fn, value }] → { rule: { file: { fn: value } } }. A numbered rule keeps the worst value of the function, a counting rule adds up.
 * `counting(rule)` says which kind a rule is.
 */
function groupRules(entries, counting = rule => !(rule in rules.NUMBERED)) {
  const out = {};
  for (const { rule, file, fn, value } of entries) {
    const byFile = (out[rule] ||= {}), byFn = (byFile[file] ||= {});
    byFn[fn] = counting(rule) ? (byFn[fn] || 0) + value : Math.max(byFn[fn] || 0, value);
  }
  return out;
}

/** jscpd clones [{ a: { file, start, end }, b: { … } }] and the line count per scanned file → { folder: percent } and { file: duplicated lines } (a line counted once) */
function duplication(clones, lineCounts, folders = FOLDERS) {
  const ranges = {};
  for (const c of clones) for (const s of [c.a, c.b]) (ranges[s.file] ||= []).push([s.start, s.end]);
  const files = {};
  for (const [file, rs] of Object.entries(ranges)) {
    const lines = new Set();
    for (const [a, b] of rs) for (let l = a; l <= b; l++) lines.add(l);
    files[file] = lines.size;
  }
  const folder = {};
  for (const f of folders) {
    let total = 0, dup = 0;
    for (const [file, n] of Object.entries(lineCounts)) if (file.startsWith(`${f}/`)) { total += n; dup += files[file] || 0; }
    folder[f] = { pct: dupPct(dup, total), lines: total, dup };
  }
  return { folders: Object.fromEntries(Object.entries(folder).map(([k, v]) => [k, v.pct])), files };
}

// ---------------------------------------------------------------- pure: compare, update, init

/** where a baseline rule entry has the same function in another file, for the "you moved it" hint */
function movedFrom(baseline, current, rule, file, fn) {
  for (const [f, fns] of Object.entries((baseline.rules || {})[rule] || {})) if (f !== file && fn in fns && !((current.rules[rule] || {})[f] || {})[fn]) return f;
  return null;
}

// one problem is { kind: "new" | "worse" | "stale", tool: "rule" | "knip" | "dup", rule, file, name, was, now, message }
function ruleProblem(baseline, current, rule, file, fn, limit) {
  const w = (((baseline.rules || {})[rule] || {})[file] || {})[fn], n = (((current.rules || {})[rule] || {})[file] || {})[fn];
  const base = { tool: "rule", rule, file, name: fn }, hint = HINTS[rule] || "make it simpler";
  if (n !== undefined && w === undefined) {
    const from = movedFrom(baseline, current, rule, file, fn);
    const moved = from ? ` The baseline has a function of this name in ${from}: if you moved it, move its entry in quality/baseline.json by hand.` : "";
    return { ...base, kind: "new", now: n, message: `${rule}: ${file} › ${fn} is ${n} (limit ${limit}) and not in the baseline. New code meets the limit: ${hint}.${moved}` };
  }
  if (n !== undefined && n > w) return { ...base, kind: "worse", was: w, now: n, message: `${rule}: ${file} › ${fn} got worse, ${w} → ${n} (limit ${limit}). Bring it back to ${w} or lower: ${hint}.` };
  if (w !== undefined && (n === undefined || n < w)) {
    const state = n === undefined ? "no longer over the limit or gone" : `better, ${w} → ${n}`;
    return { ...base, kind: "stale", was: w, now: n ?? null, message: `${rule}: ${file} › ${fn} is ${state}. Lower the baseline: ${UPDATE}, then commit quality/baseline.json.` };
  }
  return null;
}

function compareRules(baseline, current, inScope, limitOf) {
  const out = [], names = (o, k) => Object.keys((o || {})[k] || {});
  for (const rule of [...new Set([...Object.keys(baseline.rules || {}), ...Object.keys(current.rules || {})])].sort()) {
    const was = (baseline.rules || {})[rule] || {}, now = (current.rules || {})[rule] || {};
    for (const file of [...new Set([...Object.keys(was), ...Object.keys(now)])].sort().filter(inScope)) {
      for (const fn of [...new Set([...names(was, file), ...names(now, file)])].sort()) {
        const p = ruleProblem(baseline, current, rule, file, fn, limitOf(rule));
        if (p) out.push(p);
      }
    }
  }
  return out;
}

// knip's kinds of finding, in words, and what to do about each
const KNIP = {
  files: { is: f => `the file ${f.file} is not imported by anything`, fix: "Delete it, or import it" },
  exports: { is: f => `the export "${f.name}" of ${f.file} is imported by nobody`, fix: "Drop the `export` (or the code)" },
  types: { is: f => `the type "${f.name}" of ${f.file} is imported by nobody`, fix: "Drop the `export` (or the type)" },
  dependencies: { is: f => `the dependency "${f.name}" of ${f.file} is not used`, fix: "Remove it from package.json" },
  devDependencies: { is: f => `the dev dependency "${f.name}" of ${f.file} is not used`, fix: "Remove it from package.json" },
  unlisted: { is: f => `"${f.name}" is imported in ${f.file} but not listed in a package.json`, fix: "List it in package.json" },
  unresolved: { is: f => `the import "${f.name}" in ${f.file} does not resolve`, fix: "Fix the path" },
  binaries: { is: f => `the command "${f.name}" in ${f.file} is not provided by a dependency`, fix: "List its package" }
};
const knipText = f => (KNIP[f.category] || { is: x => `${x.category} "${x.name}" in ${x.file}`, fix: "Fix it" });
const knipNew = f => `knip: ${knipText(f).is(f)}, and it is new. ${knipText(f).fix}. If knip cannot see how it is used (a test through page.evaluate, the import map, window.__bb), add it to knip.jsonc with the reason.`;

function compareKnip(baseline, current, inScope) {
  const out = [], was = new Map((baseline.knip || []).map(f => [knipKey(f), f])), now = new Map((current.knip || []).map(f => [knipKey(f), f]));
  for (const [k, f] of now) {
    if (was.has(k) || !inScope(f.file)) continue;
    out.push({ kind: "new", tool: "knip", rule: "knip", file: f.file, name: `${f.category} ${f.name}`, message: knipNew(f) });
  }
  for (const [k, f] of was) {
    if (now.has(k) || !inScope(f.file)) continue;
    out.push({ kind: "stale", tool: "knip", rule: "knip", file: f.file, name: `${f.category} ${f.name}`, message: `knip: ${f.category} "${f.name}" in ${f.file} is used or gone now. Remove it from the baseline: ${UPDATE}, then commit quality/baseline.json.` });
  }
  return out;
}

function compareDup(baseline, current, files) {
  const out = [], dupNow = current.dup || {}, dupWas = baseline.duplication || {};
  for (const folder of Object.keys(dupNow).sort()) {
    if (files && ![...files].some(f => f.startsWith(`${folder}/`))) continue;
    const w = dupWas[folder], n = dupNow[folder], base = { tool: "dup", rule: "duplication", file: folder, name: folder };
    if (w === undefined) out.push({ ...base, kind: "new", now: n, message: `duplication: ${folder} has no entry in the baseline (now ${n}%). A folder added on purpose is written with \`--init --force\`.` });
    else if (n > round2(w + DUP_TOLERANCE)) out.push({ ...base, kind: "worse", was: w, now: n, message: `duplication: ${folder} is ${n}% of its lines, the baseline says ${w}% (allowed +${DUP_TOLERANCE}). Copied code was added: \`npm run quality -- --changed\` lists the duplicated lines per changed file; use the existing helper or extract a shared one.` });
    else if (n < round2(w - DUP_TOLERANCE)) out.push({ ...base, kind: "stale", was: w, now: n, message: `duplication: ${folder} fell to ${n}% (baseline ${w}%). Lower the baseline: ${UPDATE}, then commit quality/baseline.json.` });
  }
  return out;
}

/**
 * baseline + current findings → the problems. `files` (a Set) limits it to those files (--changed); a folder's duplication counts when one of its files is in it.
 * @returns {{ ok: boolean, problems: object[] }}
 */
function compare(baseline, current, { files = null, limitOf = rules.limitOf } = {}) {
  const inScope = f => !files || files.has(f);
  const problems = [...compareRules(baseline, current, inScope, limitOf), ...compareKnip(baseline, current, inScope), ...compareDup(baseline, current, files)];
  return { ok: problems.length === 0, problems };
}

/** the baseline, lowered to the present state: smaller numbers, removed entries; nothing is added and nothing goes up. */
function update(baseline, current) {
  const next = JSON.parse(JSON.stringify(baseline));
  let lowered = 0, removed = 0;
  for (const [rule, byFile] of Object.entries(next.rules || {})) {
    for (const [file, fns] of Object.entries(byFile)) {
      for (const fn of Object.keys(fns)) {
        const n = (((current.rules || {})[rule] || {})[file] || {})[fn];
        if (n === undefined) { delete fns[fn]; removed++; }
        else if (n < fns[fn]) { fns[fn] = n; lowered++; }
      }
      if (!Object.keys(fns).length) delete byFile[file];
    }
    if (!Object.keys(byFile).length) delete next.rules[rule];
  }
  const found = new Set((current.knip || []).map(knipKey));
  const kept = (next.knip || []).filter(f => found.has(knipKey(f)));
  removed += (next.knip || []).length - kept.length;
  next.knip = kept;
  for (const [folder, w] of Object.entries(next.duplication || {})) {
    const n = (current.dup || {})[folder];
    if (n !== undefined && n < w) { next.duplication[folder] = n; lowered++; }
  }
  return { baseline: next, lowered, removed };
}

/** a new baseline from the present state (the first one). `reasonFor(finding)` gives each accepted knip finding its reason. */
function init(current, reasonFor = () => "accepted at the first baseline (SPEC-065)") {
  const rules = {};
  for (const [rule, byFile] of Object.entries(current.rules || {})) {
    rules[rule] = sortObject(Object.fromEntries(Object.entries(byFile).map(([file, fns]) => [file, sortObject({ ...fns })])));
  }
  const knip = [...(current.knip || [])].sort((a, b) => (knipKey(a) < knipKey(b) ? -1 : 1)).map(f => ({ category: f.category, file: f.file, name: f.name, reason: reasonFor(f) }));
  return { version: 1, rules: sortObject(rules), knip, duplication: sortObject({ ...(current.dup || {}) }) };
}

// ---------------------------------------------------------------- pure: reports

/** the problem lines of a report, at most `max`, then "… and N more" */
function problemLines(problems, max = MAX_LINES) {
  const lines = problems.slice(0, max).map(p => `  ${p.kind.toUpperCase().padEnd(5)} ${p.message}`);
  if (problems.length > max) lines.push(`  … and ${problems.length - max} more (run \`npm run quality\` for all of them)`);
  return lines;
}

/** the n baseline functions with the highest value of one rule (default: cognitive complexity), worst first → [{ file, name, value }] */
function topHotSpots(baseline, n = 5, rule = "sonarjs/cognitive-complexity") {
  const all = [];
  for (const [file, fns] of Object.entries((baseline.rules || {})[rule] || {})) for (const [name, value] of Object.entries(fns)) all.push({ file, name, value });
  return all.sort((a, b) => b.value - a.value || (a.file < b.file ? -1 : 1)).slice(0, n);
}

/** the markdown table the CI job writes into its summary on failure */
function summaryMarkdown(problems, max = 40) {
  const cell = s => String(s).replace(/\|/g, "\\|");
  const rows = problems.slice(0, max).map(p => `| ${p.kind} | ${cell(p.rule)} | ${cell(p.file)}${p.tool === "rule" ? ` › ${cell(p.name)}` : ""} | ${p.was ?? ""} | ${p.now ?? ""} |`);
  const more = problems.length > max ? `\n\n… and ${problems.length - max} more.` : "";
  return [`### quality: ${problems.length} problem${problems.length === 1 ? "" : "s"}`, "", "| what | rule | where | baseline | now |", "|---|---|---|---|---|", ...rows].join("\n") + more + `\n\nNew code meets the limits; an old hot spot may not get worse. Better than the baseline? Run \`${UPDATE}\` and commit quality/baseline.json.\n`;
}

/** --changed: the hot spots of the changed files that the baseline still holds, and the duplicated lines per changed file; short */
function touchedLines(baseline, current, files, dupFiles = {}, max = 10) {
  const lines = [];
  for (const [rule, byFile] of Object.entries(current.rules || {})) {
    for (const [file, fns] of Object.entries(byFile)) {
      if (!files.has(file)) continue;
      for (const [fn, n] of Object.entries(fns)) {
        const was = (((baseline.rules || {})[rule] || {})[file] || {})[fn];
        if (was !== undefined && n <= was) lines.push(`  old   ${rule} ${file} › ${fn} ${n}${n < was ? ` (baseline ${was})` : ""}`);
      }
    }
  }
  const dups = Object.entries(dupFiles).filter(([f]) => files.has(f)).sort((a, b) => b[1] - a[1]);
  for (const [f, n] of dups.slice(0, 5)) lines.push(`  copy  ${f}: ${n} duplicated line${n === 1 ? "" : "s"}`);
  return lines.length > max ? [...lines.slice(0, max), `  … and ${lines.length - max} more`] : lines;
}

// ---------------------------------------------------------------- the tools (not pure; each returns the normalized findings)

const normPath = p => String(p).replace(/^\\\\\?\\/, "").replace(/\\/g, "/");
const rel = p => path.relative(ROOT, normPath(p)).replace(/\\/g, "/");

function walkJs(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name), r = rel(full);
    if (e.isDirectory()) { if (!/(^|\/)(node_modules|vendor|fixtures)$/.test(r)) walkJs(full, out); }
    else if (/\.(js|mjs|cjs)$/.test(e.name) && r !== "src/core/build.js" && r !== "src/client/art-names.js") out.push(r);
  }
  return out;
}

// ESLint warns "reduce or disable concurrency" whenever it lints on threads; the run is shorter with them, so the warning is noise (Node prints
// warnings from a 'warning' listener: take it off while ESLint runs)
async function quietly(job) {
  const saved = process.listeners("warning");
  process.removeAllListeners("warning");
  try { return await job(); } finally { await new Promise(r => setImmediate(r)); for (const l of saved) process.on("warning", l); }
}

/** ESLint with the ratchet's rules → [{ rule, file, fn, value }] */
async function runEslint() {
  const { ESLint } = require("eslint");
  const { RULE_IDS, messageValue } = rules;
  const { functionNames } = require("./quality-names.js");
  const eslint = new ESLint({ cwd: ROOT, overrideConfigFile: path.join(ROOT, "scripts", "eslint.quality.config.js"), concurrency: Math.min(4, Math.max(2, require("os").cpus().length)) });
  const results = await quietly(() => eslint.lintFiles(LINT_TARGETS));
  const entries = [];
  for (const r of results) {
    if (!r.messages.length) continue;
    const file = rel(r.filePath);
    const names = functionNames(fs.readFileSync(r.filePath, "utf8"), file);
    for (const m of r.messages) {
      if (m.fatal || !RULE_IDS.includes(m.ruleId)) throw new Error(`${file}:${m.line}: ${m.fatal ? "cannot parse" : `unexpected ${m.ruleId}`}: ${m.message}`);
      const value = messageValue(m.ruleId, m.message);
      if (value === null) throw new Error(`${file}:${m.line}: cannot read the measured value of ${m.ruleId} from: ${m.message}`);
      entries.push({ rule: m.ruleId, file, fn: names.at(m.line, m.column), value });
    }
  }
  return entries;
}

const run = (args, cwd = ROOT) => new Promise((resolve, reject) => {
  const child = spawn(process.execPath, args, { cwd, stdio: ["ignore", "pipe", "pipe"] });
  let out = "", err = "";
  child.stdout.on("data", d => { out += d; });
  child.stderr.on("data", d => { err += d; });
  child.on("error", reject);
  child.on("close", code => resolve({ code, out, err }));
});

/** knip → [{ category, file, name }] (every kind of finding it reports: files, exports, dependencies, unlisted, unresolved, …) */
async function runKnip() {
  const bin = path.join(ROOT, "node_modules", "knip", "bin", "knip.js");
  const r = await run([bin, "--reporter", "json", "--no-progress"]);
  let json;
  try { json = JSON.parse(r.out); } catch { throw new Error(`knip printed no JSON (exit ${r.code}): ${(r.err || r.out).slice(0, 400)}`); }
  const found = [];
  for (const issue of json.issues || []) {
    for (const [category, items] of Object.entries(issue)) {
      if (!Array.isArray(items)) continue;
      for (const it of items) found.push({ category, file: normPath(issue.file), name: it.name || normPath(issue.file) });
    }
  }
  return found;
}

/** jscpd → { clones: [{ a, b }], lines: { file: line count } } */
async function runJscpd() {
  const os = require("os");
  const bin = path.join(ROOT, "node_modules", "jscpd", "run-jscpd.js");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jscpd-"));
  try {
    const args = [bin, "--silent", "--absolute", "--format", "javascript", "--min-tokens", String(JSCPD.minTokens), "--min-lines", String(JSCPD.minLines), "--reporters", "json", "--output", dir, "--ignore", JSCPD.ignore.join(","), ...FOLDERS];
    const r = await run(args);
    const report = path.join(dir, "jscpd-report.json");
    if (!fs.existsSync(report)) throw new Error(`jscpd wrote no report (exit ${r.code}): ${(r.err || r.out).slice(0, 400)}`);
    const json = JSON.parse(fs.readFileSync(report, "utf8"));
    const side = (s, lines) => ({ file: rel(s.name), start: s.start, end: s.start + lines - 1 });
    const clones = (json.duplicates || []).map(d => ({ a: side(d.firstFile, d.lines), b: side(d.secondFile, d.lines) }));
    const lines = {};
    for (const f of FOLDERS) if (fs.existsSync(path.join(ROOT, f))) for (const file of walkJs(path.join(ROOT, f))) lines[file] = fs.readFileSync(path.join(ROOT, file), "utf8").split("\n").length;
    return { clones, lines };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

// ---------------------------------------------------------------- the files changed against master (--changed)

function changedFiles(cwd = ROOT) {
  const git = args => spawnSync("git", args, { cwd, encoding: "utf8" });
  let base = "";
  for (const ref of ["origin/master", "master"]) {
    const r = git(["merge-base", "HEAD", ref]);
    if (r.status === 0 && r.stdout.trim()) { base = r.stdout.trim(); break; }
  }
  if (!base) throw new Error("--changed needs master (or origin/master) to compare with: git fetch origin");
  const files = new Set();
  for (const r of [git(["diff", "--name-only", base]), git(["ls-files", "--others", "--exclude-standard"])]) {
    for (const f of r.stdout.split("\n")) if (f.trim()) files.add(f.trim().replace(/\\/g, "/"));
  }
  return files;
}

// ---------------------------------------------------------------- measure: run the tools (in parallel) → findings

/** @returns {Promise<{ rules, knip, dup, dupFiles }>} */
async function measure(runners) {
  const [lint, knip, cpd] = await Promise.all([runners.eslint(), runners.knip(), runners.jscpd()]);
  const d = duplication(cpd.clones, cpd.lines);
  return { rules: groupRules(lint), knip, dup: d.folders, dupFiles: d.files };
}

const testsText = () => fs.readdirSync(path.join(ROOT, "tests")).filter(f => f.endsWith(".js")).map(f => fs.readFileSync(path.join(ROOT, "tests", f), "utf8")).join(" ");

/** "why was it left" for a first baseline: used by a test through page.evaluate (knip cannot follow a dynamic import in a string), or not looked at yet */
function reasonFinder(testsText) {
  return f => (f.category === "exports" && new RegExp(`\\b${f.name.replace(/[^\w$]/g, "\\$&")}\\b`).test(testsText)
    ? "a test names it (probably through page.evaluate or window.__bb, which knip cannot follow); otherwise unused"
    : "existing at the first baseline (SPEC-065), not looked at yet: remove it, or write here why it stays");
}

// ---------------------------------------------------------------- the command line

const loadBaseline = file => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null);
const saveBaseline = (file, b) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(b, null, 2)}\n`); };
const countFunctions = current => Object.values(current.rules).reduce((s, byFile) => s + Object.values(byFile).reduce((n, fns) => n + Object.keys(fns).length, 0), 0);
const dupText = dup => Object.entries(dup).map(([folder, pct]) => `${folder} ${pct}%`).join(", ");

function runInit({ current, baseline, force, file, log }) {
  if (baseline && !force) {
    log("quality: quality/baseline.json exists. `--init --force` writes it again from the present state (a first baseline, or a deliberate re-baseline after a big refactor).");
    return 1;
  }
  const fresh = init(current, reasonFinder(testsText()));
  saveBaseline(file, fresh);
  log(`quality: baseline written: ${countFunctions(current)} functions over a limit, ${fresh.knip.length} knip findings, duplication ${dupText(fresh.duplication)}`);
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

function runCheck({ current, baseline, files, log, seconds }) {
  const result = compare(baseline, current, { files });
  if (files) {
    log(`quality --changed: ${files.size} changed file${files.size === 1 ? "" : "s"} against master`);
    for (const l of touchedLines(baseline, current, files, current.dupFiles)) log(l);
  }
  if (result.ok) {
    log(files ? `quality --changed: no new violation, nothing worse (${seconds()})` : `quality: ok. ${countFunctions(current)} old hot spots, ${current.knip.length} accepted knip findings, duplication ${dupText(current.dup)} (${seconds()})`);
    return 0;
  }
  log(`quality: ${result.problems.length} problem${result.problems.length === 1 ? "" : "s"}${files ? " in the changed files" : ""}`);
  for (const l of problemLines(result.problems)) log(l);
  if (process.env.GITHUB_STEP_SUMMARY) { try { fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summaryMarkdown(result.problems)}\n`); } catch { /* the summary is a courtesy */ } }
  return 1;
}

/** the command: returns the exit code. `runners` are the tools (a test passes fakes), `file` the baseline. */
async function main(argv = process.argv.slice(2), runners = { eslint: runEslint, knip: runKnip, jscpd: runJscpd }, log = console.log, file = BASELINE_FILE) {
  const has = f => argv.includes(f), started = Date.now();
  if (has("--top")) {
    const n = Number(argv[argv.indexOf("--top") + 1]) || 5, baseline = loadBaseline(file);
    for (const h of baseline ? topHotSpots(baseline, n) : []) log(`${String(h.value).padStart(4)}  ${h.file} › ${h.name}`);
    return baseline ? 0 : 1;
  }
  const current = await measure(runners), baseline = loadBaseline(file);
  const seconds = () => `${((Date.now() - started) / 1000).toFixed(1)} s`;
  if (has("--init")) return runInit({ current, baseline, force: has("--force"), file, log });
  if (!baseline) { log("quality: there is no quality/baseline.json. The first one is written by `node scripts/quality.js --init`."); return 1; }
  if (has("--update")) return runUpdate({ current, baseline, file, log });
  return runCheck({ current, baseline, files: has("--changed") ? changedFiles() : null, log, seconds });
}

module.exports = { FOLDERS, LINT_TARGETS, JSCPD, DUP_TOLERANCE, groupRules, duplication, compare, update, init, problemLines, summaryMarkdown, touchedLines, topHotSpots, reasonFinder, changedFiles, measure, main };

if (require.main === module) main().then(code => { process.exitCode = code; }, e => { console.error(`quality: ${e.message}`); process.exitCode = 2; });
