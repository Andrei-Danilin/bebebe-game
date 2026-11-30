// SPEC-053 AC 2: `npm audit` for the root and for online/, failing on a high or critical advisory, with ONE documented way to accept one: security/audit-ignore.json
//   node scripts/audit.js [--today YYYY-MM-DD] [--dir <folder>]...     (default folders: the repo root and online/)
// Each ignore entry is { id, reason, expires }: `id` a GHSA id or the npm advisory number, `reason` why it does not hurt us, `expires` the last day (YYYY-MM-DD, at most 90 days ahead
// of today). An expired entry, one too far ahead, one with no reason and a malformed file all FAIL the run (an ignore is a loan, not a decision); an id that no report names is
// only reported (the advisory was fixed or the lock file moved on: remove the entry). Needs no install: npm audit reads package-lock.json. Node built-ins only (the core CI job
// has no npm ci); the logic is exported for tests/core/audit.test.mjs, which feeds it fixtures (no network).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const IGNORE_FILE = path.join(ROOT, "security", "audit-ignore.json");
const MAX_DAYS = 90;
const RANK = { info: 0, low: 1, moderate: 2, high: 3, critical: 4 };
const FAIL_FROM = RANK.high;
const DAY = 86400000;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const dayNumber = s => Math.floor(Date.parse(s + "T00:00:00Z") / DAY);
const validDate = s => typeof s === "string" && DATE_RE.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z")) && new Date(Date.parse(s + "T00:00:00Z")).toISOString().slice(0, 10) === s;
/** today as YYYY-MM-DD (UTC) */
const todayUtc = () => new Date().toISOString().slice(0, 10);

/**
 * The ignore file's entries and the problems with them. `text` is the file's content (null/"" = no file: nothing ignored).
 * @param {string | null} text
 * @param {string} today YYYY-MM-DD
 * @returns {{ entries: { id: string, reason: string, expires: string }[], problems: string[] }}
 */
function loadIgnore(text, today) {
  const problems = [], entries = [];
  if (text == null || String(text).trim() === "") return { entries, problems };
  let data;
  try { data = JSON.parse(text); } catch (e) { return { entries, problems: ["audit-ignore.json is not valid JSON: " + e.message] }; }
  const list = data && Array.isArray(data.ignore) ? data.ignore : null;
  if (!list) return { entries, problems: ["audit-ignore.json: needs an \"ignore\" array"] };
  const t = dayNumber(today);
  list.forEach((e, i) => {
    const at = `ignore[${i}]${e && e.id ? ` (${e.id})` : ""}`;
    if (!e || typeof e !== "object") { problems.push(`${at}: not an object`); return; }
    if (typeof e.id !== "string" || !e.id.trim()) { problems.push(`${at}: no id`); return; }
    if (typeof e.reason !== "string" || e.reason.trim().length < 10) problems.push(`${at}: no reason (say why this advisory does not hurt us)`);
    if (!validDate(e.expires)) { problems.push(`${at}: expires must be a date YYYY-MM-DD`); return; }
    const left = dayNumber(e.expires) - t;
    if (left < 0) problems.push(`${at}: expired on ${e.expires} (${-left} day(s) ago): fix the advisory or renew the entry with a new reason`);
    else if (left > MAX_DAYS) problems.push(`${at}: expires ${e.expires}, ${left} days ahead; the limit is ${MAX_DAYS}`);
    entries.push({ id: e.id.trim(), reason: String(e.reason || ""), expires: e.expires });
  });
  return { entries, problems };
}

/**
 * The advisories of one `npm audit --json` report (npm 7+ format): one row per advisory object found in a vulnerability's `via` (a string in `via` only names another
 * vulnerable package: the cause is listed in its own entry, so a dependent of an ignored advisory is not counted twice).
 * @param {any} report
 * @returns {{ id: string, source: string, name: string, title: string, severity: string, url: string }[]}
 */
function advisories(report) {
  const out = new Map();
  const vulns = (report && report.vulnerabilities) || {};
  for (const v of Object.values(vulns)) {
    for (const via of (v && v.via) || []) {
      if (!via || typeof via !== "object") continue;
      const ghsa = (/GHSA(?:-[0-9a-z]{4}){3}/i.exec(via.url || "") || [])[0] || "";
      const source = via.source != null ? String(via.source) : "";
      const id = ghsa || source || String(via.title || "unknown");
      if (!out.has(id + "|" + via.name)) out.set(id + "|" + via.name, { id, source, name: String(via.name || ""), title: String(via.title || ""), severity: String(via.severity || "").toLowerCase(), url: String(via.url || "") });
    }
  }
  return [...out.values()];
}

/**
 * Judges the reports of the audited folders against the ignore entries.
 * @param {{ dir: string, report: any }[]} runs
 * @param {{ id: string, expires: string }[]} entries  from loadIgnore (the expired ones too: they are problems, and they no longer ignore anything)
 * @param {string} today
 * @returns {{ failures: any[], ignored: any[], unknownIgnore: string[] }}
 */
function evaluate(runs, entries, today) {
  const t = dayNumber(today);
  const live = new Map(entries.filter(e => dayNumber(e.expires) >= t).map(e => [e.id.toLowerCase(), e]));
  const seen = new Set(), failures = [], ignored = [];
  for (const { dir, report } of runs) {
    for (const a of advisories(report)) {
      if ((RANK[a.severity] ?? RANK.high) < FAIL_FROM) continue;   // an unknown severity word counts as high
      const hit = [a.id, a.source].filter(Boolean).map(x => x.toLowerCase()).find(x => live.has(x));
      for (const e of entries) if ([a.id, a.source].filter(Boolean).some(x => x.toLowerCase() === e.id.toLowerCase())) seen.add(e.id);
      (hit ? ignored : failures).push({ dir, ...a, ...(hit ? { until: live.get(hit).expires } : {}) });
    }
  }
  const unknownIgnore = entries.map(e => e.id).filter(id => !seen.has(id));
  return { failures, ignored, unknownIgnore };
}

/** the real `npm audit --json` of a folder: { stdout, stderr } (injectable for the tests: runAudit and run take the function that does this) */
const npmAudit = dir => spawnSync(process.platform === "win32" ? "npm audit --json" : "npm", process.platform === "win32" ? [] : ["audit", "--json"], { cwd: dir, encoding: "utf8", shell: process.platform === "win32", maxBuffer: 64 * 1024 * 1024 });

/**
 * `npm audit --json` in a folder, retried (a registry hiccup is not a vulnerability). FAILS CLOSED: an error report, output that is not JSON, or a report with no `vulnerabilities` field after
 * `tries` tries throws — a gate that could not look is never green.
 * @param {string} dir
 * @param {number} [tries]
 * @param {(dir: string) => { stdout?: any, stderr?: any }} [spawn]
 */
function runAudit(dir, tries = 3, spawn = npmAudit) {
  let last = "";
  for (let i = 0; i < tries; i++) {
    const r = spawn(dir);
    try {
      const report = JSON.parse(r.stdout || "");
      if (report && report.vulnerabilities && !report.error) return report;
      last = report && report.error ? `${report.error.code || ""} ${report.error.summary || ""}`.trim() : "no vulnerabilities field in the report";
    } catch (e) { last = (r.stderr || r.stdout || e.message || "").toString().trim().slice(0, 300); }
  }
  throw new Error(`npm audit failed in ${dir} after ${tries} tries: ${last}`);
}

function main(argv, spawn = npmAudit) {
  const opt = n => { const i = argv.indexOf(n); return i < 0 ? null : argv[i + 1]; };
  const today = opt("--today") || todayUtc();
  if (!validDate(today)) { console.error(`audit: --today "${today}" is not YYYY-MM-DD`); return 2; }
  const dirs = argv.flatMap((a, i) => (a === "--dir" ? [path.resolve(argv[i + 1])] : []));
  if (!dirs.length) dirs.push(ROOT, path.join(ROOT, "online"));
  const { entries, problems } = loadIgnore(fs.existsSync(IGNORE_FILE) ? fs.readFileSync(IGNORE_FILE, "utf8") : null, today);
  const runs = dirs.map(dir => ({ dir: path.relative(ROOT, dir) || ".", report: runAudit(dir, 3, spawn) }));
  const { failures, ignored, unknownIgnore } = evaluate(runs, entries, today);
  for (const r of runs) {
    const m = (r.report.metadata && r.report.metadata.vulnerabilities) || {};
    console.log(`audit ${r.dir}: ${["critical", "high", "moderate", "low"].map(k => `${m[k] || 0} ${k}`).join(", ")}`);
  }
  for (const i of ignored) console.log(`audit: ignored until ${i.until}: ${i.id} ${i.name} (${i.severity}) in ${i.dir}`);
  for (const id of unknownIgnore) console.log(`audit: warning: the ignore entry ${id} matches no advisory in any report (fixed? remove it)`);
  for (const p of problems) console.error(`audit: ${p}`);
  for (const f of failures) console.error(`audit: ${f.severity.toUpperCase()} ${f.id} ${f.name}: ${f.title} (${f.dir}) ${f.url}`);
  if (failures.length || problems.length) {
    console.error(`audit: failed — ${failures.length} unaccepted high/critical advisory(ies), ${problems.length} problem(s) with security/audit-ignore.json. Update the dependency (Dependabot's PR), or accept it for at most ${MAX_DAYS} days in security/audit-ignore.json with a reason (docs/process/maintenance.md).`);
    return 1;
  }
  console.log("audit: ok");
  return 0;
}

/** main, with any thrown error (npm audit could not run) turned into exit code 1 */
function run(argv, spawn = npmAudit) {
  try { return main(argv, spawn); } catch (e) { console.error("audit: " + e.message); return 1; }
}

module.exports = { loadIgnore, advisories, evaluate, validDate, runAudit, run, MAX_DAYS };

if (require.main === module) process.exitCode = run(process.argv.slice(2));
