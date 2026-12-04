// SPEC-053 AC 3 / 4 / 5 / 6 / 7: what the weekly security.yml does with a scanner's report — turns it into findings, prints a job summary and files GitHub issues (one per advisory / finding,
// found again by a stable title, so a second run updates it instead of opening another). Node built-ins only; the logic is exported for tests/core/security-findings.test.mjs (fixtures, a fake `gh`).
//   node scripts/security-findings.js scan osv|semgrep|gitleaks <report.json> --out <findings.json> [--summary <file>]
//        → writes the findings, appends a markdown table to --summary ($GITHUB_STEP_SUMMARY), exits 1 when a finding is level ERROR (the scan job goes red)
//   node scripts/security-findings.js issues [--dry] <findings.json>...
//        → files or updates one issue per finding with issue:true (label security or maintenance) with the `gh` CLI (GH_TOKEN = the workflow's GITHUB_TOKEN, GH_REPO the repository)
// A finding: { title, body, level: "ERROR" | "WARNING", issue: boolean, label: "security" | "maintenance" }. A report never carries a secret's value: gitleaks runs with --redact, and nothing here prints
// the Secret / Match fields at all (CLAUDE.md hard rule 9); outside text (an OSV summary, a registry rule's message) goes into a fenced block with its @ mentions neutralised, and a finding of a
// secret scanner (gitleaks, Semgrep's secrets rules) carries only the title, the rule id, the file, the line and the commit — never a message or a match (review fix, SPEC-053).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { arg, flag } = require("./cli");

const ERROR_SCORE = 7;   // CVSS score from which an OSV advisory fails the job (high); lower ones still open an issue
const MAX_LINES = 20;    // lines listed in one issue body of a Semgrep finding
const MIN_SCANNED = 100; // a Semgrep run that scanned fewer files than this did not look at the project (src/, online/src/, scripts/ hold ~190): the job fails
const PROJECT_DIRS = /^(src|online\/src|scripts)\//;   // what a Semgrep run must be able to parse
const ZWSP = String.fromCharCode(0x200b);   // after an @: GitHub then does not read a mention
const MAX_TEXT = 600;    // characters of outside text kept in an issue body
const MARK = "<!-- security-findings: stable title, body rewritten by the weekly run -->";

/** outside text (an advisory summary, a rule's message) as a fenced block: no markup, no @mention (GitHub notifies the name), at most MAX_TEXT characters, one fence longer than any backtick run inside it */
function quote(text) {
  const t = String(text || "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT).replace(/@/g, "@" + ZWSP);
  if (!t) return "";
  const run = Math.max(0, ...(t.match(/`+/g) || []).map(r => r.length)), fence = "`".repeat(Math.max(3, run + 1));
  return `${fence}text\n${t}\n${fence}`;
}
/** a secrets rule of Semgrep (p/secrets: generic.secrets…; any rule id that says secret, credential, password, token, private key): its message may quote the match, so it is never shown */
const isSecretRule = id => /secret|credential|password|passwd|private-?key|api-?key|token/i.test(String(id || ""));

const finding = (title, body, level, label = "security", issue = true) => ({ title, body: `${body}\n\n${MARK}`, level, label, issue });

/** where a lock file is: relative to the repository (the cwd), and the throw-away lock file of security/vendored.json by its name */
function place(file) {
  const f = String(file || "?").replace(/\\/g, "/");
  if (/\/vendored\/package-lock\.json$/.test(f)) return "security/vendored.json (vendored code)";
  return path.isAbsolute(file || "") ? path.relative(process.cwd(), file).replace(/\\/g, "/") : f;
}

/** OSV-Scanner `--format json` → one finding per advisory (id) and package: any severity opens an issue, a CVSS score of 7 or more fails the job */
function fromOsv(report) {
  const out = new Map();
  for (const r of (report && report.results) || []) {
    for (const p of r.packages || []) {
      const pkg = p.package || {};
      for (const v of p.vulnerabilities || []) {
        const group = (p.groups || []).find(g => (g.ids || []).includes(v.id)) || {};
        const score = Number.parseFloat(group.max_severity);
        const level = Number.isFinite(score) ? (score >= ERROR_SCORE ? "ERROR" : "WARNING") : String((v.database_specific || {}).severity || "").toUpperCase().match(/HIGH|CRITICAL/) ? "ERROR" : "WARNING";
        const title = `security: ${v.id} in ${pkg.name} (${pkg.ecosystem || "npm"})`;
        const where = `\`${pkg.name}@${pkg.version}\` in \`${place(r.source && r.source.path)}\``;
        const prev = out.get(title);
        const body = `OSV-Scanner found **${v.id}** (${(group.aliases || v.aliases || []).filter(a => a !== v.id).join(", ") || "no alias"}) in ${where}.\n\n${quote(v.summary)}\n\nSeverity: ${Number.isFinite(score) ? "CVSS " + score : String((v.database_specific || {}).severity || "unknown")}.\nDetails: https://osv.dev/${v.id}\n\nFix: update the package (Dependabot's PR, docs/process/maintenance.md), or for the vendored three.js a new vendoring spec. Close this issue when the next weekly run no longer reports it.`;
        if (!prev) out.set(title, finding(title, body, level));
        else if (!prev.body.includes(where)) prev.body = prev.body.replace(`\n\n${MARK}`, `\n\nAlso in ${where}.\n\n${MARK}`);
      }
    }
  }
  return [...out.values()];
}

/** Semgrep `--json` → one finding per rule and file; ERROR opens an issue and fails the job, WARNING (and INFO) only go to the job summary */
function fromSemgrep(report) {
  const groups = new Map();
  for (const r of (report && report.results) || []) {
    const level = String((r.extra || {}).severity || "WARNING").toUpperCase() === "ERROR" ? "ERROR" : "WARNING";
    const rule = String(r.check_id || "unknown").split(".").pop();
    const key = `${rule}\u0000${r.path}`;
    if (!groups.has(key)) groups.set(key, { rule, secret: isSecretRule(r.check_id), path: String(r.path).replace(/\\/g, "/"), level, message: (r.extra || {}).message || "", lines: [] });
    groups.get(key).lines.push(r.start && r.start.line);
  }
  return [...groups.values()].map(g => {
    const lines = [...new Set(g.lines)].filter(Boolean).sort((a, b) => a - b);
    const shown = lines.slice(0, MAX_LINES).join(", ") + (lines.length > MAX_LINES ? `, … (${lines.length} in all)` : "");
    return finding(`security: semgrep ${g.rule} in ${g.path}`, `Semgrep rule **${g.rule}** (${g.level}) matched \`${g.path}\` at line(s) ${shown}.${g.secret ? " The rule's message is not shown here (a secrets rule may quote the match)." : `\n\n${quote(g.message)}`}\n\nFix the code, or — only when the line is really fine — add \`// nosemgrep: ${g.rule}\` with the reason in the same comment. Rules: security/semgrep.yml.`, g.level, "security", g.level === "ERROR");
  });
}

/** gitleaks `--report-format json` (run with --redact: no value in it) → one finding per rule, file and commit; always ERROR */
function fromGitleaks(report) {
  const seen = new Map();
  for (const f of Array.isArray(report) ? report : []) {
    const title = `security: possible secret (${f.RuleID}) in ${String(f.File).replace(/\\/g, "/")} at ${String(f.Commit || "").slice(0, 8)}`;
    if (seen.has(title)) continue;
    seen.set(title, finding(title, `gitleaks found a possible **${f.RuleID}** in \`${f.File}\` line ${f.StartLine}, commit ${String(f.Commit || "").slice(0, 8)}. The value is not shown here.\n\nIf it is real: **revoke it first**, then remove it with a new commit (history is never rewritten on master). If it is a made-up test value: add a narrow, explained entry to .gitleaks.toml.`, "ERROR"));
  }
  return [...seen.values()];
}

/** the path an entry of Semgrep's `errors[]` is about, relative and with forward slashes ("" when it names none) */
function errorPath(e) {
  const t = Array.isArray(e.type) ? e.type[1] : null, first = Array.isArray(t) && t[0] && typeof t[0] === "object" ? t[0] : null;
  const raw = e.path || (e.spans && e.spans[0] && e.spans[0].file) || (first && first.path) || "";
  const f = String(raw).replace(/\\/g, "/"), cwd = process.cwd().replace(/\\/g, "/") + "/";
  return f.startsWith(cwd) ? f.slice(cwd.length) : f;
}

/**
 * How well did Semgrep look at the project? From its JSON report: the number of files it scanned, every `errors[]` entry (summary lines), and the problems that fail the job: a project file under src/,
 * online/src/ or scripts/ that failed to parse (a file Semgrep cannot read is a file no rule saw), a rule that could not run (level error), a count of scanned files below MIN_SCANNED, or a report with no count.
 * A timeout of one registry rule on one file stays a warning (it is listed, it does not fail).
 * @returns {{ scanned: number, errors: { level: string, type: string, path: string, message: string }[], problems: string[] }}
 */
function semgrepHealth(report, floor = MIN_SCANNED) {
  const scannedList = report && report.paths && Array.isArray(report.paths.scanned) ? report.paths.scanned : null;
  const scanned = scannedList ? scannedList.length : 0;
  const errors = ((report && report.errors) || []).map(e => ({
    level: String(e.level || "").toLowerCase(),
    type: String(Array.isArray(e.type) ? e.type[0] : e.type || "error"),
    path: errorPath(e),
    message: String(e.message || e.long_msg || e.short_msg || "").split("\n")[0].slice(0, 200),
  }));
  const problems = [];
  if (!scannedList) problems.push("the report has no list of scanned files (paths.scanned): not a complete Semgrep report");
  else if (scanned < floor) problems.push(`Semgrep scanned only ${scanned} file(s), fewer than ${floor}: it did not look at the project`);
  for (const e of errors) {
    const parse = /pars|syntax|lexical/i.test(e.type) || /syntax error|parse error|partial pars/i.test(e.message);
    if (PROJECT_DIRS.test(e.path) && parse) problems.push(`a project file failed to parse: ${e.path} (${e.type})`);
    else if (e.level === "error") problems.push(`Semgrep error: ${e.message || e.type}`);
  }
  return { scanned, errors, problems };
}

/** the job-summary section of semgrepHealth: the count and every error entry */
function healthSummary(h) {
  const esc = x => String(x).replace(/\|/g, "\\|").replace(/@/g, "@\u200b");
  const rows = h.errors.slice(0, 50).map(e => `| ${esc(e.level || "-")} | ${esc(e.type)} | ${esc(e.path || "-")} | ${esc(e.message)} |`);
  return `Scanned **${h.scanned}** files; ${h.errors.length} scanner error(s)${h.errors.length > 50 ? " (the first 50 are listed)" : ""}.\n${rows.length ? `\n| Level | Type | File | Message |\n| --- | --- | --- | --- |\n${rows.join("\n")}\n` : ""}${h.problems.length ? `\n**Fails the job:**\n${h.problems.map(p => `- ${esc(p)}`).join("\n")}\n` : ""}`;
}

const KINDS = { osv: fromOsv, semgrep: fromSemgrep, gitleaks: fromGitleaks };

/** markdown for the job summary (a table of findings, or "none") */
function summary(heading, findings) {
  const esc = s => String(s).replace(/\|/g, "\\|");
  const rows = findings.map(f => `| ${f.level} | ${esc(f.title)} | ${f.issue ? `issue (\`${f.label}\`)` : "summary only"} |`);
  return `### ${heading}\n\n${findings.length ? `| Level | Finding | Goes to |\n| --- | --- | --- |\n${rows.join("\n")}` : "No findings."}\n`;
}

/**
 * Finds the open issue with exactly this title (a stable key), edits its body when it changed, else opens one. `gh(args)` → { status, stdout }; injectable.
 * @returns {"created" | "updated" | "unchanged"}
 */
function fileIssue(f, gh) {
  const list = gh(["issue", "list", "--state", "open", "--label", f.label, "--limit", "200", "--json", "number,title,body"]);
  if (list.status !== 0) throw new Error(`gh issue list failed: ${String(list.stderr || list.stdout).slice(0, 200)}`);
  const open = JSON.parse(list.stdout || "[]").find(i => i.title === f.title);
  if (open) {
    if (String(open.body || "").trim() === f.body.trim()) return "unchanged";
    const r = gh(["issue", "edit", String(open.number), "--body", f.body]);
    if (r.status !== 0) throw new Error(`gh issue edit #${open.number} failed: ${String(r.stderr).slice(0, 200)}`);
    return "updated";
  }
  const r = gh(["issue", "create", "--title", f.title, "--body", f.body, "--label", f.label]);
  if (r.status !== 0) throw new Error(`gh issue create failed: ${String(r.stderr).slice(0, 200)}`);
  return "created";
}

const LABELS = { security: ["B60205", "A vulnerability, a leaked secret or a dangerous pattern found by the weekly scan"], maintenance: ["FBCA04", "A version or a deadline that needs the monthly maintenance pass"] };
/** files every finding with issue:true; makes the label first when it is missing; returns the counts and the failures (one failed issue does not stop the others) */
function fileIssues(findings, gh) {
  const res = { created: 0, updated: 0, unchanged: 0, failed: [] };
  const todo = findings.filter(f => f.issue);
  for (const label of new Set(todo.map(f => f.label))) if (LABELS[label]) gh(["label", "create", label, "--color", LABELS[label][0], "--description", LABELS[label][1]]);   // fails when it exists: fine
  for (const f of todo) {
    try { res[fileIssue(f, gh)]++; } catch (e) { res.failed.push(`${f.title}: ${e.message}`); }
  }
  return res;
}

const realGh = args => spawnSync("gh", args, { encoding: "utf8" });

function main(argv) {
  const [cmd, kind, report] = argv;
  if (cmd === "scan") {
    if (!KINDS[kind] || !report) { console.error("usage: security-findings.js scan osv|semgrep|gitleaks <report.json> --out <file> [--summary <file>]"); return 2; }
    let data = null;
    if (fs.existsSync(report) && fs.statSync(report).size > 0) data = JSON.parse(fs.readFileSync(report, "utf8"));
    else if (kind !== "gitleaks") { console.error(`security-findings: ${report} is missing or empty: the scanner did not run to the end`); return 1; }   // gitleaks writes no file when clean
    const findings = KINDS[kind](data);
    if (arg("--out", undefined, argv)) fs.writeFileSync(arg("--out", undefined, argv), JSON.stringify(findings, null, 2));
    const health = kind === "semgrep" ? semgrepHealth(data) : null;
    const md = summary(`${kind}`, findings) + (health ? "\n" + healthSummary(health) : "");
    if (arg("--summary", undefined, argv)) fs.appendFileSync(arg("--summary", undefined, argv), md + "\n");
    console.log(md);
    const errors = findings.filter(f => f.level === "ERROR");
    // Semgrep: a project file that failed to parse, a rule that could not run, too few files scanned (semgrepHealth); a timeout of one registry rule on one file is only listed
    for (const p of health ? health.problems : []) console.error(`security-findings: ${p}`);
    if (health && health.problems.length) return 1;
    if (errors.length) console.error(`security-findings: ${errors.length} finding(s) at level ERROR: the job fails`);
    return errors.length ? 1 : 0;
  }
  if (cmd === "issues") {
    const files = argv.slice(1).filter(a => !a.startsWith("--") && fs.existsSync(a));
    const findings = files.flatMap(f => JSON.parse(fs.readFileSync(f, "utf8")));
    if (flag("--dry", argv)) {   // a branch push: say what would be filed, file nothing
      for (const f of findings.filter(x => x.issue)) console.log(`issues (dry run): would file [${f.label}] ${f.title}`);
      console.log(`issues (dry run): ${findings.filter(f => f.issue).length} finding(s) with an issue; nothing filed`);
      return 0;
    }
    const res = fileIssues(findings, realGh);
    console.log(`issues: ${res.created} opened, ${res.updated} updated, ${res.unchanged} unchanged, ${res.failed.length} failed (${findings.filter(f => f.issue).length} finding(s) with an issue)`);
    for (const f of res.failed) console.error("issues: " + f);
    return res.failed.length ? 1 : 0;
  }
  console.error("usage: security-findings.js scan <kind> <report> | issues <findings.json>...");
  return 2;
}

module.exports = { quote, semgrepHealth, healthSummary, fromOsv, fromSemgrep, fromGitleaks, summary, fileIssue, fileIssues, finding, MARK, ERROR_SCORE };

if (require.main === module) {
  try { process.exitCode = main(process.argv.slice(2)); } catch (e) { console.error("security-findings: " + e.message); process.exitCode = 1; }
}
