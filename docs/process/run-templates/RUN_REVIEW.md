# RUN_REVIEW — the quarterly whole-code review (SPEC-053), Opus orchestrator + three Opus reviewers per area

Start: once a quarter (January, April, July, October), on a day nobody else is running a spec: `claude --model opus` at the root of bebebe-game, on `master`, clean tree (on Windows at low priority: `start /belownormal claude --model opus`). Paste below the line, with `<YYYY-QN>` (for example `2027-Q1`) and `<YYYYN>` (the same without the dash and the Q, for example `20271`) filled in. About half a day. What it is for, and what the weekly scans already cover: `docs/process/maintenance.md`.

---

Review the whole code of bebebe-game for bugs, technical bottlenecks and security problems, for `<YYYY-QN>`, under `CLAUDE.md` and `docs/process/orchestration-rules.md` (speed rules: no local whole suite). **You change no code in this run**: the product is a report and BACKLOG lines. Nobody is watching: do not ask questions.

1. `npm run claude:sync`. Checks: `git status --short` clean; on `master`; `git fetch origin && git merge --ff-only origin/master`. Branch `SPEC-<YYYYN>-review` (the CI triggers on `SPEC-*`; `scripts/ci-plan.js` reads the number after `SPEC-`, so create `specs/SPEC-<YYYYN>-review.md` first: Status: ready, Complexity: S, one paragraph "the quarterly whole-code review of <YYYY-QN>, docs/process/maintenance.md", commit `SPEC-<YYYYN>: start`; archive it at the close).
2. **Read the ground truth once**: `CLAUDE.md`, `docs/architecture.md` (the module table), the last review `docs/reviews/*.md` (what was found and fixed since), `specs/BACKLOG.md`, the open `security` and `maintenance` issues, and the latest `security.yml` run's summary (so the reviewers do not repeat what the scanners already say).
3. **Areas**, reviewed one at a time (list the files of each by the module table, so every file of `src/`, `online/src/`, `scripts/`, `.github/`, `sw.js` and `index.html` belongs to exactly one area):
   1. core rules (`src/core/`, `src/i18n.js`, `src/story.js`);
   2. client UI (`src/client/ui/`, input, screens, saves' call sites);
   3. 3D (`src/client/three/`);
   4. audio (`src/client/audio/`, `src/core/soundloops.js`, `scripts/audio.js`);
   5. online Worker and protocol (`online/`, `src/core/deploy.js`, `src/core/compat.js`, `src/client/online/`);
   6. save and service worker (`src/client/save.js`, `storage.js`, migration code, `sw.js`, `index.html`, `manifest.webmanifest`, the CSP: `scripts/csp.js`);
   7. scripts and CI (`scripts/`, `.github/`, `security/`, `tests/` infrastructure: helpers, shards, config);
   8. later: the Android wrapper and billing (SPEC-054, SPEC-055), added to the list when they exist.
4. **Three reviewers per area, in parallel** (one message, three Agent calls, each read-only, each given only the area's file list and the review's question, never another reviewer's findings):
   - `code-reviewer` — bugs: logic errors, unhandled states, races, off-by-one, `dt` handling, save compatibility, missing language strings, tests that check nothing;
   - `architect-reviewer` — structure, **bottlenecks, memory, frame time**: per-frame allocation, listeners and geometries that are never released, work that grows with the level or the room, a file near the size limit, a module that should be split;
   - `security-reviewer` — the checklist of `claude-setup/agents/security-reviewer.md` for that area.
   Brief each: "review these files as they are on `master` (not a diff), report only what you can show with a file and a line, severity CRITICAL / HIGH / MEDIUM / LOW".
5. **Merge the findings** into `docs/reviews/<YYYY-QN>.md`: a header (date, commit, areas), then per area a table `severity | file:line | what | why it matters | suggested fix | who found it`. Drop a finding with no file and line; mark duplicates once. Spot-check every CRITICAL and HIGH yourself against the code (a reviewer can be wrong); an unconfirmed one is marked "unconfirmed" and kept at MEDIUM.
6. **BACKLOG**: every CRITICAL and HIGH goes to `specs/BACKLOG.md` as a row "from the <QN> review" with its severity and the review file; a CRITICAL **security** finding is also named in the final report as "fix in the next queue, first". MEDIUM and LOW stay in the review file only.
7. **Housekeeping the review owes**: re-read the known-flaky test list ("Known flaky test:" rows of `specs/BACKLOG.md`) against the last two months of CI runs and say which row is stale; re-read the BACKLOG "later" items and close or rewrite what no longer applies (say which, in the report).
8. Commit `SPEC-<YYYYN>: review` (`docs/reviews/<YYYY-QN>.md`, `specs/BACKLOG.md`), one plain-words line under `## [Unreleased]` in `CHANGELOG.md` only if a player could notice something (normally none: a review changes no behaviour), archive the spec file (`Status: done (merged by "Merge SPEC-<YYYYN>", see git log)`), commit `SPEC-<YYYYN>: close`; `npm run prepush`; push the branch once and watch its Tests run (full: the spec is archived); merge only when `node scripts/release-tested.js --commit $(git rev-parse HEAD)` exits 0; merge, push, deploy watch as step 10 of `RUN_S.md`.
9. Report (short): the merge hash; per area the count of findings by severity; every CRITICAL and HIGH in one line with `file:line`; what was disproved; the BACKLOG rows added; the flaky-list and BACKLOG clean-up; anything Andrei must decide or do by hand. The next review is due in three months.
