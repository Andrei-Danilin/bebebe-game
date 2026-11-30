# SPEC-053 — Security and maintenance: automatic scans, update routine, regular whole-code reviews

Status: done (merged by "Merge SPEC-053", see git log)
Complexity: M
Branch: SPEC-053-security-maintenance
Decided by:
- **Andrei (2026-11-29):** the project needs a standing process that:
  - checks the code for vulnerabilities all the time;
  - keeps library versions up to date;
  - reviews the whole code for bugs and technical bottlenecks from time to time.
- Tools, cadence and rules: Claude (spec author).

## Description
Today there is Dependabot (SPEC-025: weekly grouped PRs for npm, `/online` and GitHub Actions; three.js ignored on purpose) and nothing else. The repository will become private after SPEC-014, and on GitHub Free a private repository gets **no code scanning, no secret scanning and no dependency review** (those need GitHub Code Security / Secret Protection on a Team plan). Dependabot alerts and version updates stay free.

This spec builds the replacement from free tools that run in our own CI, and writes down the routine:
- **every push:** fast checks;
- **every week:** a full scan;
- **every month:** a maintenance pass;
- **every quarter:** a whole-code review by the reviewer agents.

## Goal
- A known vulnerability in any dependency, a leaked secret, or a dangerous code pattern turns CI red, or opens an issue within a week.
- Nothing is updated blindly: updates arrive as PRs, are tested by CI and merged in a monthly pass.
- Every quarter the whole code gets a fresh review, and its findings land in BACKLOG with a severity.

## Context
- CI: `tests.yml` (sharded), `pages.yml` → `release.yml` after SPEC-014, `balance.yml`; CI time ≈ 10 min (SPEC-039); a private repository has 2,000 Actions minutes a month (SPEC-014 AC 15).
- Dependencies: the game has **no runtime npm dependencies**. three.js is vendored (`vendor/three/`, r187), the rest is dev tooling. The Worker has wrangler (`online/`). Capacitor and Gradle come with SPEC-054.
- Agents: `claude-setup/agents/` (tester, doc-keeper on Sonnet; code-reviewer, architect-reviewer on Opus).

## Acceptance criteria
### Every push (fast, part of `tests.yml`; under 1 min added)
1. **Secrets:** `gitleaks` over the pushed commits, failing on any finding. A `.gitleaks.toml` allow-list covers known false positives with a reason each.
2. **Dependency advisories:** `npm audit --audit-level=high` for `/` and `/online`, failing on high or critical. A documented ignore file (`security/audit-ignore.json`: advisory id, reason, expiry date at most 90 days ahead) is the only way to accept one.

### Every week (`security.yml`, Monday cron + manual dispatch)
3. **OSV-Scanner** (Google, free) over every lockfile (`package-lock.json`, `online/package-lock.json`, and later the Gradle lockfile). It also covers the vendored three.js through a small `security/vendored.json` (name, version, ecosystem). A finding opens or updates **one GitHub issue** per advisory, labelled `security`.
4. **Semgrep CE** with the free rule packs `p/javascript`, `p/secrets` and `p/nodejsscan` over `src/`, `online/src/` and `scripts/`, plus a small project rule file:
   - no `innerHTML` or `eval` with game or network data;
   - WebSocket messages always validated (`online/src/protocol.js`);
   - no IP, name or token in a log call.
   Findings at ERROR fail the job and open an issue; WARNING goes to the job summary.
5. **Full-history gitleaks** once a week.
6. **Vendored and pinned versions:** `npm run maintenance:check` (a new script) prints and puts in the job summary:
   - `npm outdated` for `/` and `/online`;
   - three.js vendored vs the latest release;
   - wrangler vs the latest;
   - Playwright browsers;
   - the Node version in CI vs the current LTS;
   - after SPEC-054, Capacitor and the Android target SDK vs Google Play's deadline table in `security/deadlines.json`.

   A version behind by a major, or a deadline less than 90 days away, opens or updates one issue labelled `maintenance`.
7. **The weekly job's cost:** at most 5 minutes; skipped on forks; issues are created with the default `GITHUB_TOKEN` (`issues: write` only for that job).

### Hardening found while doing this (small, in this spec)
8. **A Content Security Policy** for the site (meta tag, and the `_headers` file of SPEC-014):
   - `default-src 'self'`;
   - `connect-src` only the game's own origin and the online servers of `CFG.ONLINE.SERVERS`;
   - no inline scripts (move any inline script into a module, keeping SPEC-025's non-module error card working: give it a hash or a nonce-free file);
   - a test that the page loads with no CSP violation in the console.

### The routine (`docs/process/maintenance.md`)
9. **Weekly (automatic):** the scans above. Dependabot opens its grouped PRs on Mondays. Nobody needs to act unless an issue opens.
10. **Monthly maintenance pass** (one Claude Code run, about 1–2 hours; the queue template `RUN_MAINTENANCE.md`):
    - merge the Dependabot PRs whose CI is green (majors read and tested one by one);
    - handle the open `security` and `maintenance` issues;
    - update the Playwright browsers, wrangler, and later Capacitor minors;
    - refresh `tests/shards/times.json`;
    - check the CI minutes;
    - write `reports/maintenance/YYYY-MM.md` (what was updated, what is still behind and why).
11. **Quarterly whole-code review** (one Claude Code run, Opus, about half a day; `RUN_REVIEW.md`):
    - **areas** reviewed one at a time: core rules, client UI, 3D, audio, online Worker and protocol, save and service worker, scripts and CI, later the Android wrapper and billing;
    - **three reviewers per area in parallel:** code-reviewer (bugs), architect-reviewer (structure, bottlenecks, memory, frame time) and a new **security-reviewer**;
    - findings go to `docs/reviews/YYYY-QN.md` with a severity, and every CRITICAL or HIGH also to BACKLOG with "from the Qn review". CRITICAL security findings are fixed in the next queue;
    - the review also re-reads the known-flaky test list and the BACKLOG "later" items, and closes what no longer applies.
12. **Yearly** (from the deadlines file):
    - Capacitor's major, which brings Google Play's new target SDK, before August 31;
    - Play Billing Library before its deadline;
    - the Node LTS;
    - Apple's Xcode requirement when the iOS app exists.
13. **The security-reviewer agent:** `claude-setup/agents/security-reviewer.md` (Opus). Its checklist:
    - input validation on every network message;
    - rate limits;
    - secrets and tokens;
    - CSP and XSS;
    - service worker scope and cache poisoning;
    - kids' privacy (no persistent id, no PII in logs or storage);
    - purchase verification (after SPEC-055);
    - dependency risk;
    - the Families policy points.

    Each finding cites a file and a line.

### Tests and docs
14. **Tests:**
    - the new workflows run on a test branch: one planted fake secret is caught by gitleaks, one planted `innerHTML` with data by Semgrep, one fake advisory in the ignore file past its expiry fails;
    - `maintenance:check` has a unit test with fixtures (no network);
    - remove the plants before merge.
15. **Docs:**
    - `docs/process/maintenance.md` (AC 9–12);
    - `CLAUDE.md` (the security jobs and what red means);
    - `README.md` (one line);
    - the two new queue templates.

## Implementation steps (TDD where it applies)
1. gitleaks and npm audit in `tests.yml`; the ignore file with expiry.
2. `security.yml`: OSV-Scanner, Semgrep (with the project rules), weekly gitleaks, issue creation.
3. `maintenance:check` and `security/deadlines.json`.
4. CSP and its test.
5. The routine docs, the queue templates, the security-reviewer agent.
6. The planted-finding check on a test branch; reviews; merge.
