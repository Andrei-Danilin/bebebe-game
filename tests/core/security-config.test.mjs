// SPEC-053 AC 1 / 3 / 4 / 7 / 8: the static shape of the security setup, read as text (no YAML parser, no dependency): the per-push job, the weekly workflow's permissions, the pins, the gitleaks and Semgrep config,
// the vendored list against the vendored files, the commit range of the per-push scan. A later edit that drops a guard fails here, in the core job, before the weekly run would have shown it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const root = new URL("../../", import.meta.url);
const read = f => fs.readFileSync(new URL(f, root), "utf8").replace(/\r\n/g, "\n");
const { range } = require("../../scripts/gitleaks-range.js");
const { lockFor } = require("../../scripts/vendored-lock.js");

const jobs = yml => {
  const body = yml.slice(yml.indexOf("\njobs:\n") + 6), out = {};
  const starts = [...body.matchAll(/^ {2}([a-z][a-z0-9-]*):\s*$/gm)];
  starts.forEach((m, i) => { out[m[1]] = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : undefined); });
  return out;
};

test("gitleaks-range: a push scans the whole branch against master (a cancelled earlier push must not leave a commit unscanned), with -m for merge commits; shallow clones fall back, never to less", () => {
  const has = new Set(["aaa111", "bbb222", "origin/master"]), exists = s => has.has(s);
  const Z = "0".repeat(40);
  assert.equal(range({ event: "push", before: "aaa111", after: "bbb222", exists }), "-m origin/master..bbb222", "NOT before..after: the push before may have been cancelled");
  assert.equal(range({ event: "push", before: Z, after: "bbb222", exists }), "-m origin/master..bbb222", "a new branch");
  assert.equal(range({ event: "push", before: "gone999", after: "bbb222", exists }), "-m origin/master..bbb222", "a forced push: the old tip is unknown, and not needed");
  assert.equal(range({ event: "push", before: "", after: "", exists }), "-m origin/master..HEAD");
  assert.equal(range({ event: "pull_request", base: "aaa111", after: "bbb222", exists }), "-m aaa111..bbb222");
  assert.equal(range({ event: "pull_request", base: "nope", after: "bbb222", exists }), "-m origin/master..bbb222");
  assert.equal(range({ event: "workflow_dispatch", exists }), "-m origin/master..HEAD");
  assert.equal(range({ event: "push", before: "aaa111", after: "bbb222", defaultBranch: "main", exists: x => exists(x) || x === "origin/main" }), "-m origin/main..bbb222");
  const noMaster = s => s === "aaa111" || s === "bbb222";
  assert.equal(range({ event: "push", before: "aaa111", after: "bbb222", exists: noMaster }), "-m aaa111..bbb222", "fallback: origin/master is missing, before..after");
  assert.equal(range({ event: "push", before: Z, after: "bbb222", exists: noMaster }), "-m bbb222", "no master and no before: everything reachable from the pushed commit");
  assert.equal(range({ event: "workflow_dispatch", exists: () => false }), "-m HEAD");
  for (const e of ["push", "pull_request", "workflow_dispatch"]) assert.match(range({ event: e, base: "aaa111", before: "aaa111", after: "bbb222", exists }), /^-m /, `${e}: merge commits' own changes are scanned`);
});

test("tests.yml: the security job runs gitleaks over the pushed range and npm audit, is not run from release.yml, has no install of the project", () => {
  const j = jobs(read(".github/workflows/tests.yml")).security;
  assert.ok(j, "the job exists");
  assert.match(j, /if: \$\{\{ github\.workflow == 'Tests' \}\}/, "skipped when called from release.yml (the caller's name): a new advisory never blocks a rollback");
  assert.match(j, /fetch-depth: 0\n\s+persist-credentials: false/, "the history of every branch (origin/master is there for the range), and no token left in .git");
  assert.match(j, /bash scripts\/install-gitleaks\.sh/);
  assert.match(j, /node scripts\/gitleaks-range\.js --event "\$EVENT" --before "\$BEFORE" --after "\$AFTER" --base "\$BASE"/);
  assert.match(j, /gitleaks git --config \.gitleaks\.toml --log-opts="\$range" --redact .*--exit-code 1/, "redacted, and a finding fails");
  assert.match(j, /run: node scripts\/audit\.js/);
  assert.ok(!/npm ci/.test(j), "npm audit reads the lock files: no install, a few seconds");
  assert.match(j, /timeout-minutes: 10/);
  assert.doesNotMatch(j, /permissions:/, "contents: read from the workflow default");
});

test("the installers pin a version and a SHA-256 and check it before using the file", () => {
  for (const f of ["scripts/install-gitleaks.sh", "scripts/install-osv-scanner.sh"]) {
    const s = read(f);
    assert.match(s, /^VERSION="\d+\.\d+\.\d+"$/m, `${f}: a pinned version`);
    assert.match(s, /^SHA256="[0-9a-f]{64}"/m, `${f}: a SHA-256`);
    assert.match(s, /sha256sum -c/, `${f}: checked`);
    assert.match(s, /set -euo pipefail/);
  }
  assert.ok(!/gitleaks\/gitleaks-action/.test(read(".github/workflows/security.yml") + read(".github/workflows/tests.yml")), "the official CLI, not the action (it needs a licence for an organisation)");
});

test("security.yml: weekly + by hand + a test push, skipped on forks, every job limited to 5 minutes, issues: write only on the job that files issues", () => {
  const y = read(".github/workflows/security.yml"), js = jobs(y);
  assert.match(y, /schedule:\n {4}- cron: "\d+ \d+ \* \* 1"/, "Monday");
  assert.match(y, /\n {2}workflow_dispatch:\n/);
  assert.match(y, /push:\n {4}branches: \["SPEC-\*"\]\n {4}paths:\n(?: {6}- ".*"\n)+/, "a SPEC-* push that changes the workflow or security/ runs it");
  assert.match(y, /\n {6}- "security\/\*\*"\n/);
  assert.deepEqual(Object.keys(js), ["osv", "semgrep", "gitleaks", "maintenance", "issues"]);
  for (const [id, t] of Object.entries(js)) {
    assert.match(t, /if: \$\{\{ (?:!cancelled\(\) && )?github\.repository_owner == 'Andrei-Danilin' \}\}/, `${id}: skipped on forks`);
    assert.match(t, /timeout-minutes: 5\n/, `${id}: at most 5 minutes`);
  }
  assert.match(y, /\npermissions:\n {2}contents: read\n/, "the workflow default is read-only");
  const code = y.split("\n").filter(l => !l.trim().startsWith("#")).join("\n");
  assert.equal((code.match(/issues: write/g) || []).length, 1, "issues: write once");
  assert.match(js.issues, /permissions:\n {6}contents: read\n {6}issues: write\n/);
  for (const id of ["osv", "semgrep", "gitleaks", "maintenance"]) assert.doesNotMatch(js[id], /permissions:/, `${id}: no write permission`);
  assert.deepEqual([...js.issues.matchAll(/needs: \[(.*)\]/g)].map(m => m[1]), ["osv, semgrep, gitleaks, maintenance"]);
  assert.match(js.issues, /GH_TOKEN: \$\{\{ secrets\.GITHUB_TOKEN \}\}/, "the default token");
  assert.match(js.issues, /if \{ \[ "\$EVENT" = "schedule" \] \|\| \[ "\$EVENT" = "workflow_dispatch" \]; \} && \[ "\$REF" = "refs\/heads\/master" \]; then dry=""; else dry="--dry"; fi/, "issues are filed only by the schedule or a dispatch OF master; anything else is a dry run");
  assert.match(js.issues, /REF: \$\{\{ github\.ref \}\}/);
  // hardening: no checkout keeps the token, the maintenance job runs no install script, Semgrep comes from a hash-pinned file
  assert.equal([...y.matchAll(/uses: actions\/checkout@/g)].length, 5, "five jobs, five checkouts");
  assert.equal([...y.matchAll(/uses: actions\/checkout@[^\n]*\n\s+with:\n(?:\s+[a-z-]+: [^\n]*\n)*?\s+persist-credentials: false\n/g)].length, 5, "every checkout: persist-credentials false");
  assert.match(js.maintenance, /npm ci --ignore-scripts\n\s+- run: npm ci --ignore-scripts --prefix online/);
  assert.match(js.semgrep, /pip" install .*--require-hashes --no-deps --only-binary=:all: -r security\/semgrep-requirements\.txt/, "every Semgrep dependency is installed by hash");
  assert.ok(!/semgrep==/.test(js.semgrep), "no unhashed install of Semgrep by name");
  assert.ok(js.semgrep.indexOf("semgrep --test --config security/semgrep.yml security/semgrep-tests/semgrep.js") > 0 && js.semgrep.indexOf("semgrep --test") < js.semgrep.indexOf("semgrep scan"), "the rule tests run before the scan");
  for (const pack of ["p/javascript", "p/secrets", "p/nodejsscan", "security/semgrep.yml"]) assert.ok(js.semgrep.includes(`--config ${pack}`), `Semgrep runs ${pack}`);
  assert.ok(js.semgrep.includes("src online/src scripts"), "over src/, online/src/ and scripts/");
  assert.match(js.gitleaks, /fetch-depth: 0/);
  assert.match(js.gitleaks, /--redact/);
  assert.match(js.osv, /-L package-lock\.json -L online\/package-lock\.json -L "\$RUNNER_TEMP\/vendored\/package-lock\.json"/, "both lock files and the vendored one");
  assert.match(js.maintenance, /npm run maintenance:check/);
});

test("every `uses:` of every workflow is pinned by a commit SHA", () => {
  for (const f of fs.readdirSync(new URL(".github/workflows/", root)).filter(x => x.endsWith(".yml"))) {
    const uses = [...read(".github/workflows/" + f).matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map(m => m[1]).filter(u => !u.startsWith("./"));
    assert.deepEqual(uses.filter(u => !/@[0-9a-f]{40}$/.test(u)), [], `${f}: actions pinned by commit SHA`);
  }
});

test(".gitleaks.toml extends the default rules and every allow-list entry says why", () => {
  const t = read(".gitleaks.toml");
  assert.match(t, /^\[extend\]\nuseDefault = true$/m, "the default rules stay on");
  const blocks = t.split(/^\[\[allowlists\]\]\s*$/m).slice(1);
  const live = blocks.map(b => b.split("\n").filter(l => !/^\s*#/.test(l)).join("\n"));
  for (const b of live) assert.match(b, /^description = ".{15,}"$/m, "an allow-list entry has a description of at least a sentence's start");
  assert.ok(!/^\s*paths = \[.*(?:src|online|scripts)\/?\b.*\]/m.test(t.split("\n").filter(l => !l.startsWith("#")).join("\n")), "no allow-listed path covers the game's code");
});

test("security/semgrep.yml: every rule has an id, a severity, a message and a language; the three AC 4 rules and their ERROR level are there", () => {
  const y = read("security/semgrep.yml");
  const rules = y.split(/^ {2}- id: /m).slice(1);
  assert.ok(rules.length >= 5);
  for (const r of rules) {
    const id = r.split("\n")[0];
    assert.match(id, /^bebebe-[a-z-]+$/);
    assert.match(r, /^ {4}languages: \[javascript\]$/m, `${id}: language`);
    assert.match(r, /^ {4}severity: (ERROR|WARNING)$/m, `${id}: severity`);
    assert.match(r, /^ {4}message: >-\n {6}\S/m, `${id}: message`);
  }
  const level = id => (rules.find(r => r.startsWith(id + "\n")) || "").match(/severity: (\w+)/)?.[1];
  for (const id of ["bebebe-no-innerhtml-with-data", "bebebe-no-eval", "bebebe-ws-message-must-be-parsed-by-protocol", "bebebe-no-pii-in-console", "bebebe-no-pii-field-in-log"]) assert.equal(level(id), "ERROR", id);
  assert.match(y, /parseClientMessage/, "the protocol rule names the parser of online/src/protocol.js");
  assert.ok(fs.existsSync(new URL("online/src/protocol.js", root)) && /export function parseClientMessage/.test(read("online/src/protocol.js")));
  assert.match(read("online/src/room.js"), /async webSocketMessage\(ws, message\)/, "the shape the protocol rule looks for");
});

test("security/vendored.json lists three.js at the version that is vendored, and makes a lock file OSV-Scanner can read", () => {
  const v = JSON.parse(read("security/vendored.json")).packages;
  const three = v.find(p => p.name === "three");
  assert.ok(three, "three is listed");
  const rev = /\bREVISION\s*=\s*"(\d+)"/.exec(read("vendor/three/three.core.js"))[1];
  assert.equal(three.version, `0.${rev}.0`, "vendored.json is in step with vendor/three/three.core.js REVISION: a new vendoring spec updates both");
  assert.equal(three.version, JSON.parse(read("package.json")).devDependencies.three, "and with package.json");
  assert.equal(three.ecosystem, "npm");
  const lock = lockFor(v);
  assert.deepEqual(lock.packages["node_modules/three"], { version: three.version });
  assert.equal(lock.lockfileVersion, 3);
  assert.throws(() => lockFor([{ name: "x", version: "1.0.0", ecosystem: "maven" }]), /not supported/);
  assert.throws(() => lockFor([{ name: "x", version: "latest", ecosystem: "npm" }]), /semver/);
});

test("security/audit-ignore.json is the documented shape (the dates are judged by scripts/audit.js on CI, never here: a test must not turn red by the calendar)", () => {
  const d = JSON.parse(read("security/audit-ignore.json"));
  assert.ok(Array.isArray(d.ignore));
  for (const e of d.ignore) assert.deepEqual(Object.keys(e).sort(), ["expires", "id", "reason"]);
});

test("security/deadlines.json: dated deadlines; the android table (SPEC-054) copies the Capacitor major of package.json and the target SDK of android/variables.gradle", () => {
  const d = JSON.parse(read("security/deadlines.json"));
  for (const x of d.deadlines) assert.match(x.due, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(Object.keys(d.android).sort(), ["capacitor", "playBillingLibrary", "targetSdk"]);
  const pkg = JSON.parse(read("package.json")).devDependencies;
  assert.equal(d.android.capacitor.ours, pkg["@capacitor/core"].split(".")[0], "capacitor.ours: the installed major (a Capacitor upgrade changes both)");
  for (const p of ["@capacitor/android", "@capacitor/cli", "@capacitor/app", "@capacitor/preferences", "@capacitor/splash-screen"]) assert.ok(/^\d+\.\d+\.\d+$/.test(pkg[p]), `${p} is pinned exactly`);
  assert.ok(d.android.capacitor.latestMajor >= Number(d.android.capacitor.ours), "the newest major is known (ours, or a later one: the check says Capacitor is behind it)");
  const gradle = read("android/variables.gradle");
  assert.equal(d.android.targetSdk.ours, Number(/targetSdkVersion = (\d+)/.exec(gradle)[1]), "targetSdk.ours: the app's target API level");
  assert.match(d.android.targetSdk.requiredFrom, /^\d{4}-\d{2}-\d{2}$/);
});

test("security/semgrep-requirements.txt: Semgrep pinned with a hash for every package, from the reviewed .in file", () => {
  const inp = read("security/semgrep-requirements.in"), txt = read("security/semgrep-requirements.txt");
  const top = [...inp.matchAll(/^([a-z0-9_.-]+)==(\d+\.\d+\.\d+)\s*$/gim)].map(m => [m[1].toLowerCase(), m[2]]);
  assert.deepEqual(top.map(t => t[0]), ["semgrep"], "one direct requirement");
  const entries = txt.split(/\n(?=[A-Za-z0-9_.-]+==)/).filter(e => /^[A-Za-z0-9_.-]+==/.test(e));
  assert.ok(entries.length > 30, "Semgrep's dependencies are pinned too");
  for (const e of entries) assert.match(e, /^[A-Za-z0-9_.-]+==\S+ \\\n( +--hash=sha256:[0-9a-f]{64}( \\)?\n?)+$/, `${e.split("\n")[0]}: pinned with at least one hash`);
  assert.ok(entries.some(e => e.startsWith(`semgrep==${top[0][1]} `)), "the pinned Semgrep is the one of the .in file");
  assert.ok(!/^\s*-e |^git\+|https?:\/\//m.test(txt), "no editable, VCS or URL requirement");
  assert.match(inp, /uv pip compile .*--generate-hashes/, "the .in file says how the other one is made");
});

// ---- security/semgrep.yml has fixtures: a "ruleid" and an "ok" comment case for every rule
const ruleIds = () => [...read("security/semgrep.yml").matchAll(/^ {2}- id: (\S+)/gm)].map(m => m[1]);
const annotations = text => {
  const out = { ruleid: new Map(), ok: new Map() };
  for (const m of text.matchAll(/^\s*\/\/ (ruleid|ok): (.+)$/gm)) for (const id of m[2].split(",").map(x => x.trim())) out[m[1]].set(id, (out[m[1]].get(id) || 0) + 1);
  return out;
};
test("security/semgrep-tests/semgrep.js: every project rule has a ruleid case and an ok case, and none refers to a rule that does not exist", () => {
  const ids = ruleIds(), fixtures = read("security/semgrep-tests/semgrep.js"), a = annotations(fixtures);
  assert.ok(ids.length >= 6);
  for (const id of ids) {
    assert.ok(a.ruleid.get(id) >= 1, `${id}: a case that must be found`);
    assert.ok(a.ok.get(id) >= 1, `${id}: a case that must not`);
  }
  for (const id of [...a.ruleid.keys(), ...a.ok.keys()]) assert.ok(ids.includes(id), `${id}: a fixture for a rule that does not exist`);
  assert.ok(a.ruleid.get("bebebe-ws-message-must-be-parsed-by-protocol") >= 3, "the protocol rule: JSON.parse before and beside the parser, an alias, a method call on the raw text");
  assert.match(fixtures, /ruleid: bebebe-ws-message-must-be-parsed-by-protocol\n\s+const (early|beside) = JSON\.parse\(message\)/, "JSON.parse(message) is a proven finding");
});

test("security/semgrep.yml: the protocol rule is a taint rule (source = the raw parameter, async or not; sanitizer = parseClientMessage); console in the Worker is an ERROR", () => {
  const rules = read("security/semgrep.yml").split(/^ {2}- id: /m).slice(1);
  const ws = rules.find(r => r.startsWith("bebebe-ws-message-must-be-parsed-by-protocol\n"));
  assert.match(ws, /^ {4}mode: taint$/m);
  assert.match(ws, /pattern-sources:[\s\S]*webSocketMessage\(\$WS, \$MSG\)[\s\S]*async webSocketMessage\(\$WS, \$MSG\)/, "async or not");
  assert.match(ws, /pattern-sanitizers:\n\s+- pattern: parseClientMessage\(\.\.\.\)/);
  assert.match(ws, /pattern-sinks:/);
  const con = rules.find(r => r.startsWith("bebebe-console-in-server-is-not-the-logger\n"));
  assert.match(con, /severity: ERROR/, "console.* outside online/src/log.js fails the weekly job");
  assert.match(con, /exclude:\n\s+- online\/src\/log\.js/);
});

/** the problems of the nosemgrep comments of a JavaScript text: one with no rule id, one with no reason (on its line or in the comment line above) */
function nosemgrepProblems(text) {
  const lines = text.split("\n"), out = [];
  lines.forEach((line, i) => {
    const m = /(^|\s)\/\/\s*nosemgrep(?::([^\n]*))?/.exec(line);
    if (!m) return;
    const ids = /^([a-z0-9._-]+(?:\s*,\s*[a-z0-9._-]+)*)(.*)$/i.exec((m[2] || "").trim());
    if (!ids) { out.push(`line ${i + 1}: a nosemgrep comment without a rule id`); return; }
    const after = ids[2].replace(/^[\s,;:()-]+/, "").trim(), above = i > 0 && /^\s*\/\/ (?!nosemgrep)(.{15,})/.test(lines[i - 1]);
    if (after.length < 8 && !above) out.push(`line ${i + 1}: a nosemgrep comment without a reason (on the line or the comment line above)`);
  });
  return out;
}

/** the problems of a .gitleaksignore text: a fingerprint line whose line directly above is not "# revoked on YYYY-MM-DD, <what>" */
function ignoreProblems(text) {
  const lines = text.split("\n"), out = [];
  lines.forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith("#")) return;
    if (!(i > 0 && /^# revoked on \d{4}-\d{2}-\d{2}, \S.{5,}$/.test(lines[i - 1].trim()))) out.push(`line ${i + 1}: a fingerprint without "# revoked on YYYY-MM-DD, <what>" directly above`);
  });
  return out;
}

test("a nosemgrep comment names its rule and says why (never bare), no inline gitleaks allow marker anywhere, every .gitleaksignore fingerprint has a revocation comment", () => {
  // the checkers, proved on strings built here (this file is not scanned for its own examples)
  const nos = "nosemgrep";
  assert.equal(nosemgrepProblems(`// ${nos}\nfoo();`).length, 1, "a bare comment");
  assert.equal(nosemgrepProblems(`foo(); // ${nos}:\n`).length, 1, "a colon with no id");
  assert.equal(nosemgrepProblems(`foo(); // ${nos}: bebebe-no-eval\n`).length, 1, "an id with no reason");
  assert.deepEqual(nosemgrepProblems(`// the text is a committed file of this repo, never input\n// ${nos}: bebebe-no-eval\nfoo();`), [], "an id, and a reason on the line above");
  assert.deepEqual(nosemgrepProblems(`foo(); // ${nos}: bebebe-no-eval, bebebe-no-innerhtml-with-data because the text is our own\n`), [], "ids and a reason on the line");
  assert.deepEqual(nosemgrepProblems(`const a = "no ${nos} here";`), [], "only a comment counts");

  const files = (dir, out = []) => {
    for (const e of fs.readdirSync(new URL(dir + "/", root), { withFileTypes: true })) {
      if (e.name === "node_modules" || e.name === "vendor") continue;
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) files(rel, out); else out.push(rel);
    }
    return out;
  };
  const code = ["src", "online/src", "scripts", "tests", "security", ".github"].flatMap(d => (fs.existsSync(new URL(d, root)) ? files(d) : []))
    .filter(f => /\.(m?js|cjs|json|ya?ml|html|sh)$/.test(f) && f !== "tests/core/security-config.test.mjs");
  const problems = [], allow = [];
  for (const f of code) {
    const t = read(f);
    if (/\.m?js$/.test(f)) problems.push(...nosemgrepProblems(t).map(p => `${f}: ${p}`));
    if (t.includes("gitleaks:" + "allow")) allow.push(f);
  }
  assert.deepEqual(problems, [], "every nosemgrep names a rule and a reason");
  assert.deepEqual(allow, [], "no inline allow marker: a false positive goes to .gitleaks.toml with a description, a revoked secret to .gitleaksignore with a comment");

  assert.deepEqual(ignoreProblems("# revoked on 2026-12-01, the old METRICS_KEY of staging, rotated\nabc123:a.js:generic-api-key:4\n"), []);
  assert.equal(ignoreProblems("abc123:a.js:generic-api-key:4\n").length, 1, "no comment");
  assert.equal(ignoreProblems("# some note\nabc123:a.js:generic-api-key:4\n").length, 1, "a comment that is not a revocation");
  assert.equal(ignoreProblems("# revoked on 2026-12-01, \nabc123:a.js:x:4\n").length, 1, "a revocation that says nothing");
  assert.equal(ignoreProblems("# revoked on 2026-12-01, a real thing\n\nabc123:a.js:x:4\n").length, 1, "the comment is directly above");
  assert.deepEqual(ignoreProblems(read(".gitleaksignore")), [], "the committed .gitleaksignore");
});
