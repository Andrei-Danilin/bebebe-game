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

test("gitleaks-range: a push scans before..after; a new branch, a forgotten commit, a PR and a dispatch scan what master does not have", () => {
  const has = new Set(["aaa111", "bbb222"]), exists = s => has.has(s);
  const Z = "0".repeat(40);
  assert.equal(range({ event: "push", before: "aaa111", after: "bbb222", exists }), "aaa111..bbb222");
  assert.equal(range({ event: "push", before: Z, after: "bbb222", exists }), "origin/master..bbb222", "a new branch: everything master lacks");
  assert.equal(range({ event: "push", before: "gone999", after: "bbb222", exists }), "origin/master..bbb222", "a forced push: the old tip is unknown");
  assert.equal(range({ event: "push", before: "", after: "", exists }), "origin/master..HEAD");
  assert.equal(range({ event: "pull_request", base: "aaa111", after: "bbb222", exists }), "aaa111..bbb222");
  assert.equal(range({ event: "pull_request", base: "nope", after: "bbb222", exists }), "origin/master..bbb222");
  assert.equal(range({ event: "workflow_dispatch", exists }), "origin/master..HEAD");
  assert.equal(range({ event: "push", before: "aaa111", after: "bbb222", defaultBranch: "main", exists }), "aaa111..bbb222");
});

test("tests.yml: the security job runs gitleaks over the pushed range and npm audit, is not run from release.yml, has no install of the project", () => {
  const j = jobs(read(".github/workflows/tests.yml")).security;
  assert.ok(j, "the job exists");
  assert.match(j, /if: \$\{\{ github\.workflow == 'Tests' \}\}/, "skipped when called from release.yml (the caller's name): a new advisory never blocks a rollback");
  assert.match(j, /fetch-depth: 0/, "the history, so a range can be walked");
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
  assert.match(js.issues, /if \[ "\$EVENT" = "push" \]; then dry="--dry"/, "a branch push files nothing");
  assert.match(js.semgrep, /semgrep==\d+\.\d+\.\d+/, "Semgrep is pinned");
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

test("security/deadlines.json: dated deadlines and the placeholder android table SPEC-054 fills", () => {
  const d = JSON.parse(read("security/deadlines.json"));
  for (const x of d.deadlines) assert.match(x.due, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(Object.keys(d.android).sort(), ["capacitor", "playBillingLibrary", "targetSdk"]);
});
