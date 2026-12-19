# Security and maintenance routine (SPEC-053)

Andrei's rule (2026-11-29): the project checks its code for vulnerabilities all the time, keeps its libraries up to date, and now and then reviews the whole code for bugs and bottlenecks. When the repository is
private on GitHub Free there is **no** code scanning, secret scanning or dependency review (they need a paid plan), so the same work is done by free tools in our own CI. Dependabot alerts and version updates
stay free and stay on.

| When                         | What                                                                       | Who acts                                                    |
| ---------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------------------- |
| **Every push** (quick set)   | gitleaks over the whole pushed branch, `npm audit` (high and critical)     | nobody, unless the `security` job is red                    |
| **Every Monday** (automatic) | OSV-Scanner, Semgrep, the whole git history, the maintenance check, issues | nobody, unless an issue opens or a job is red               |
| **Every month**              | the maintenance pass (`RUN_MAINTENANCE.md`)                                | one Claude Code run, 1–2 hours                              |
| **Every quarter**            | the whole-code review (`RUN_REVIEW.md`)                                    | one Claude Code run, Opus, half a day                       |
| **Every year**               | the deadlines of the stores and of Node (`security/deadlines.json`)        | the monthly pass, when the maintenance issue says it is due |

## 1. Every push: the `security` job of `tests.yml`

One job, a few seconds, in the quick set (it runs on every push of a spec branch, on pull requests and by hand; it is **not** run when `release.yml` calls `tests.yml`, so a new advisory never blocks a rollback or a
revert, and the commit was scanned on its branch anyway).

- **Secrets (`gitleaks`).** The official gitleaks release binary, pinned in `scripts/install-gitleaks.sh` together with the SHA-256 its release publishes (the download is checked before it is unpacked; not the
  `gitleaks-action`, which needs a licence for an organisation). It scans **every commit of the pushed branch that `master` does not have** (`scripts/gitleaks-range.js`: `-m origin/master..<pushed commit>`; `-m` so that a merge commit's own changes are scanned too) — not just `before..after`: a superseded run is cancelled, so a commit of a cancelled push would never be scanned. Only a clone without `origin/master` falls back to `before..after`, and then to everything reachable from the pushed commit. The default rules plus
  `.gitleaks.toml` apply, and findings are printed redacted. **Red means a possible secret is in the commits.** If it is real: revoke it first (a pushed secret is a leaked secret), then remove it with a new commit (`master`'s
  history is never rewritten). If it is a made-up test value: give it a narrow `[[allowlists]]` entry in `.gitleaks.toml` with a `description` that says why it is not a secret (a test fails on an entry with no
  description). Never allow-list a path of the game's code, and never commit a real-looking provider token as a test value.
  **A secret that is already in `master`'s history and has been revoked** would keep the weekly full-history scan red for ever (history is never rewritten on `master`). The one escape: after revoking it, add the finding's fingerprint (the `Fingerprint` field of gitleaks' JSON report, or `commit:file:rule:line`) to **`.gitleaksignore`** on its own line with the comment line directly above it `# revoked on YYYY-MM-DD, <what it was and where it was revoked>`. A test fails on a fingerprint without that comment, on any inline `gitleaks:allow` marker and on a bare or reasonless `// nosemgrep`. Never add the fingerprint of a secret that is still live.
- **Known gaps of this scan** (the weekly full-history scan covers them): `release.yml` calls `tests.yml` without this job (a rollback or revert must never wait for a scan); a direct push to `master` (a revert, a `deps:` merge) is not a `SPEC-*` push and is scanned only by the next Monday; and the weekly scan reads **every pushed branch**, so a test plant must be **deleted from the remote** (`git push origin --delete <branch>`) after a check, or the scan stays red.
- **Advisories (`npm audit`).** `node scripts/audit.js` runs `npm audit` for `/` and `/online` (no install needed: it reads the lock files) and fails on a **high or critical** advisory. **Red means a dependency has a
  known vulnerability.** The fix is the update (Dependabot's PR, or `npm audit fix`). When there is no fix yet and the advisory cannot hurt us, accept it for a while in `security/audit-ignore.json`:
  ```json
  { "ignore": [{ "id": "GHSA-xxxx-xxxx-xxxx", "reason": "only the dev server reads it; no input from outside", "expires": "2027-01-15" }] }
  ```
  `id` is the GHSA id (or the npm advisory number), `reason` is a sentence, `expires` is **at most 90 days ahead**. An expired entry, an entry too far ahead, one with no reason and a broken file all fail the job; an
  entry that matches no advisory any more is only reported (remove it). An ignore is a loan, not a decision: at the monthly pass renew it with a new reason or fix the advisory. `node scripts/audit.js --today
YYYY-MM-DD` shows what a date would do.

## 2. Every Monday: `security.yml`

Cron Monday 05:23 UTC and `workflow_dispatch` (`gh workflow run security.yml --ref master`). Skipped on forks. Every job is limited to 5 minutes (about 6–8 billable minutes a week in all). The scan jobs have read-only
permissions; the **`issues`** job is the only one with `issues: write` (the default `GITHUB_TOKEN`) and files the issues from the findings the scan jobs uploaded.

| Job             | What it does                                                                                                                                                                                                                                                                    | Red means                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| `osv`           | OSV-Scanner (pinned release, checksum verified) over `package-lock.json`, `online/package-lock.json` and `security/vendored.json` (three.js is copied into `vendor/three/`, so no lock file names it; the script turns the list into a throw-away lock file). Later the Gradle lock file. | an advisory with CVSS 7 or more                                                 |
| `semgrep`       | Semgrep CE (hash-pinned, section "Semgrep" below): first `semgrep --test` of our rules on their fixtures, then `p/javascript`, `p/secrets`, `p/nodejsscan` and `security/semgrep.yml` over `src/`, `online/src/`, `scripts/`. The summary says how many files were scanned and lists every Semgrep error.                                                                                                                   | a finding at **ERROR**; a project file that failed to parse; fewer than 100 files scanned; a rule that could not run. WARNINGs go to the job summary only                     |
| `gitleaks`      | the whole git history, redacted                                                                                                                                                                                                                                                 | any finding                                                                     |
| `maintenance`   | `npm run maintenance:check` (section 3)                                                                                                                                                                                                                                         | never (a version behind is work for the monthly pass, not a red build)          |
| `file the issues` | one GitHub issue per advisory and per ERROR finding, label `security`; one issue `maintenance: versions and deadlines`, label `maintenance`                                                                                                                                  | a failed `gh` call. A scan that crashed is red by itself and files nothing      |

**Issues** have a stable title (`security: GHSA-… in three (npm)`, `security: semgrep <rule> in <file>`, `security: possible secret (<rule>) in <file> at <commit>`, `maintenance: versions and deadlines`), so a second
run **updates** the open issue instead of opening another. Nothing closes them: close an issue by hand when its fix is merged (the next run no longer reports it). The monthly pass reads all open `security` and
`maintenance` issues.

**Project rules** (`security/semgrep.yml`; a line that is really fine gets `// nosemgrep: <rule id>` and the reason in the same comment):

- `bebebe-no-innerhtml-with-data`, `bebebe-no-eval` (ERROR): no HTML sink with a non-literal string, no `eval` / `new Function` / string timers;
- `bebebe-ws-message-must-be-parsed-by-protocol` (ERROR, a taint rule): the raw message of `webSocketMessage` (async or not) may be used only as the argument of `parseClientMessage` (`online/src/protocol.js`); `JSON.parse(message)` before or beside it, `message.startsWith(...)` or passing an alias on is a finding (the `TEST_HOOKS`-only branches of `room.js` are exempt only in the exact shape `if (this.t.hooks && …) { … return; }`; a hook branch with an `else` is a finding of its own rule, `bebebe-test-hook-branch-has-no-else`);
- `bebebe-no-pii-in-console`, `bebebe-no-pii-field-in-log` (ERROR): no IP, name, token, key, code or header in a `console` call or a `log()` field (`docs/server-privacy.md`);
- `bebebe-console-in-server-is-not-the-logger` (ERROR): `console.*` in the Worker outside `online/src/log.js`.

Every rule has `// ruleid:` and `// ok:` cases in `security/semgrep-tests/semgrep.js` (`semgrep --test --config security/semgrep.yml security/semgrep-tests/semgrep.js`, run by the job before the scan; a core test checks that no rule is without both). A rule change starts with its fixture. **`// nosemgrep: <rule id(s)>` always names the rule and gives the reason** (on the line or in the comment line above); a bare one fails a test. The fixtures are in `security/`, which no scan, lint or type check covers.

**Testing a change of the workflow or `security/`:** a push to a `SPEC-*` branch that changes `security.yml`, `security/**`, `.gitleaks.toml` or their scripts runs the workflow too (a scheduled or dispatched workflow
must be on the default branch first). There, and on any run whose ref is not `master`, the `issues` job only lists what it would file (`--dry`): an issue is opened only by the schedule or a hand-started run **of `master`**.

**Semgrep (reproducible install).** `security/semgrep-requirements.in` holds the one direct requirement (`semgrep==X.Y.Z`); `security/semgrep-requirements.txt` is made from it by `uv pip compile security/semgrep-requirements.in --generate-hashes --python-platform x86_64-manylinux_2_34 --python-version 3.12 --no-header --no-annotate -o security/semgrep-requirements.txt` (the command is in the `.in` file) and lists every package, Semgrep's dependencies included, with the SHA-256 of every release file. The job installs it with `pip install --require-hashes --no-deps --only-binary=:all:` on Python 3.12 (`actions/setup-python`, pinned by SHA), so pip refuses anything that is not what was reviewed. A Semgrep upgrade (the monthly pass): edit the version, regenerate, read the diff, push a `SPEC-*` branch (the workflow runs when `security/**` changes) and check `semgrep --test` and the scan; the registry packs are still fetched by name at run time.

**Hardening of the jobs.** No checkout keeps the token (`persist-credentials: false`; only the `issues` job has one, in its environment, for `gh`); the `maintenance` job installs with `npm ci --ignore-scripts`; every action is pinned by SHA. Issue bodies put outside text (an OSV summary, a Semgrep message) in a fenced block with its `@` mentions broken, and a finding of a secret scanner (gitleaks, `p/secrets`) shows only its title, rule id, file, line and commit, never a message or a match.

## 3. The maintenance check (`npm run maintenance:check`)

`scripts/maintenance-check.js` prints (and puts into the job summary) a markdown report, and **flags** for the one `maintenance` issue:

- a version **behind by a major**: `npm outdated` of `/` and `/online`; the vendored three.js against the latest release (a 0.x library: three minors behind count as a major, `ZERO_MINORS`); wrangler; Playwright (its
  browsers come with its version); the **Node major of the CI workflows against the current LTS**;
- a **deadline less than 90 days away or past** in `security/deadlines.json`, and, once SPEC-054 fills its `android` table, a Capacitor major behind or a target SDK / Play Billing Library below what Google Play
  requires.

Everything else (a minor or a patch behind) is only listed. A lookup that failed (the registry is down) is listed as "not checked" and never fails the run. The unit test uses fixtures and no network.

## 4. The monthly maintenance pass (`docs/process/run-templates/RUN_MAINTENANCE.md`)

One Claude Code run, about 1–2 hours, with the usual branch / CI / merge flow of `CLAUDE.md` (the pass is a spec of its own: tier S):

1. Read the open `security` and `maintenance` issues, the latest `security.yml` run's summary and Dependabot's PRs.
2. Merge the Dependabot PRs whose CI is green (they come once a month) **into the maintenance branch**, not into `master`, so the close run's full suite covers them and the release gets `tested=true`; majors one by one, with their changelogs read and the tests run. GitHub marks each PR merged when its head reaches `master`.
3. Handle each `security` issue: update, replace, or (last resort) accept in `security/audit-ignore.json` with an expiry. Renew or drop every ignore entry.
4. Update the Playwright browsers (`npx playwright install chromium` with the Playwright minor), wrangler and, later, Capacitor minors.
5. Refresh `tests/shards/times.json` (`docs/architecture/tests-ci.md` "Tests and CI" says how) and check the CI minutes (`node scripts/ci-minutes.js --days 30`; GitHub Free gives a private repository 2,000 a month).
6. Write `reports/maintenance/YYYY-MM.md`: what was updated, what is still behind and why (the ignore entries that were renewed, with their reasons).

## 5. The quarterly whole-code review (`docs/process/run-templates/RUN_REVIEW.md`)

One Claude Code run on Opus, about half a day. **Areas**, one at a time: core rules; client UI; 3D; audio; online Worker and protocol; save and service worker; scripts and CI; later the Android wrapper and billing.
**Four reviewers per area, in parallel:** `code-reviewer` (bugs), `architect-reviewer` (structure, bottlenecks, memory, frame time), `simplicity-reviewer` (SPEC-065: copies, hot spots, dead code — give it the area's rows of `quality/baseline.json`) and `security-reviewer` (`claude-setup/agents/security-reviewer.md`). Findings go to
`docs/reviews/YYYY-QN.md` with a severity and a file and line; every CRITICAL or HIGH also goes to `specs/BACKLOG.md` as "from the Qn review". **A CRITICAL security finding is fixed in the next queue.** The review also
re-reads the known-flaky test list and the "later" items of the BACKLOG and closes what no longer applies.

## 6. Yearly, from `security/deadlines.json`

- Capacitor's major, which brings Google Play's new target SDK, **before August 31**;
- the Play Billing Library, before its deadline;
- the Node LTS (the Node major of every workflow moves together; `tooling.spec.js` checks they agree);
- Apple's Xcode requirement, when the iOS app exists.

A deadline is written into the file when the requirement is announced (with its source), so the weekly check starts to warn 90 days before it.

## 7. The Content Security Policy

`index.html` carries `<meta http-equiv="Content-Security-Policy">` and the site build writes the same policy into `_headers` for `/` and `/index.html`, **without localhost and with `frame-ancestors 'none'`**, and a `/*` block (`object-src`, `base-uri`, `frame-ancestors`, `X-Frame-Options: DENY`) for every path (`scripts/csp.js`; localhost is meta-only: the dev server has no `_headers`, the live site has both policies and so can never reach it; `docs/architecture/deployment.md` "Content Security
Policy"). It is generated by `npm run precache` because the SHA-256 of the inline import map changes with every module edit: **never edit the tag by hand; a stale one fails `npm run checks`.** The hashes also cover the inline `<style>` and the start script of `index.html`: editing either means `npm run precache` again. A new online server in
`src/core/deploy.js` (`SERVERS`) is allowed by the next precache. A change that needs more (another host, an inline script or style) is a decision, not a fix: it goes through a spec and the security-reviewer.
