# SPEC-065 — Automatic quality gates: complexity, copies and dead code may only go down

Status: done (merged by "Merge SPEC-065", see git log)
Complexity: M
Branch: SPEC-065-quality-gates
Decided by:
- **Andrei (2026-11-30):** the code must stay minimal, safe and uniform, and the reviewers must catch it.
  - The rules are `docs/process/simple-code.md` (on master with this spec).
  - The new `simplicity-reviewer` checks every spec's diff by them.
  - This spec adds the **measurable** part as automatic gates, so the reviewers judge and the tools count.
- Queue: right after SPEC-064 (which does the big clean-up), so the starting baseline is the cleaned code.

## Why tools and not only reviewers

A reviewer judges; a tool never forgets. What can be measured is measured on every push:
- complexity per function;
- copied blocks;
- unused files, exports and dependencies.

**Ratchet:** today's numbers are written into a baseline. New code must meet the limits, and old hot spots may not get worse. When one gets better, the baseline is lowered in the same commit, so it can never creep back.

## Acceptance criteria

### The checks

1. **ESLint complexity rules**, in `eslint.config.js`, for `src/**` and `online/src/**`:
   - from ESLint core: `complexity` (12), `max-depth` (4), `max-lines-per-function` (60, skipping blank lines and comments), `max-params` (5), `max-nested-callbacks` (3), `no-nested-ternary`, `no-else-return`, `no-lonely-if`, `no-useless-return`;
   - from `eslint-plugin-sonarjs` (pinned, dev only; its licence goes into `THIRD_PARTY_LICENSES.md` as a dev tool, not shipped): `cognitive-complexity` (15), `no-identical-functions`, `no-collapsible-if`, `no-redundant-jump`, `prefer-single-boolean-return`, `no-small-switch`, `no-all-duplicated-branches`, `no-identical-conditions`.

   No other sonarjs rules: their recommended set is too noisy for our texts and data tables.

   `tests/**` get the same rules except `max-lines-per-function` (a Playwright test body may be longer) and `max-nested-callbacks` (`describe`/`test` nesting).
2. **knip** (pinned, dev only) with a small `knip.json`:
   - the entries: `src/client/main.js`, `online/src/worker.js`, the scripts called from `package.json` and the workflows, the tests;
   - the ignore list explained line by line (the `window.__bb` test hooks and anything reached only through `index.html`'s import map).

   It reports unused files, unused exports and unused or unlisted dependencies for `/` and `/online`.
3. **jscpd** (pinned, dev only) over `src/`, `online/src/`, `scripts/` and `tests/`:
   - JavaScript only, a minimum of 40 tokens and 5 lines;
   - the vendored three.js, generated files (`src/core/build.js`, the precache blocks) and fixtures are ignored.

   It reports the duplicated lines and the percentage per folder.

### The ratchet

4. **`scripts/quality.js`** (`npm run quality`) runs the three checks and compares them with **`quality/baseline.json`**. The baseline holds:
   - per rule, the list of functions over the limit, as file + function name + the measured value, not line numbers, so moving code does not break it;
   - the knip findings that are accepted, each with a reason;
   - the duplication percentage per folder.

   The script fails when any of these happens:
   - a function **not** in the baseline breaks a limit;
   - a baseline function gets **worse**;
   - a new knip finding appears;
   - the duplication percentage of a folder **rises** by more than 0.1;
   - a baseline entry is **better than recorded** and the baseline was not lowered: run `npm run quality -- --update`, which only ever lowers values and removes entries, never adds.

   The message says exactly what to do in each case. `--changed` limits the report to the files changed against `master` (for the reviewers).
5. **The first baseline** is made after SPEC-064 has merged, from that master, and committed with this spec. The final report gives the starting numbers:
   - functions over each limit;
   - the top 10 by cognitive complexity;
   - unused exports;
   - duplication % per folder;
   - the line counts of `src/` and `online/src/`.

### Where it runs

6. **`npm run prepush`** includes `npm run quality`. It must stay fast: under 30 s on Andrei's machine; report the time.
7. **CI quick set:** a `quality` job in `tests.yml` beside `lint`, so it runs on every push (it is part of every run, so the close run gates the merge too). On failure it writes a short table into the job summary.
8. **The simplicity reviewer uses it:** `.claude/agents/simplicity-reviewer.md` already says to run `npm run quality -- --changed` when it exists. Check that this works on a branch and that the output is short.
9. **The monthly maintenance pass** (`RUN_MAINTENANCE.md`) adds one line to its report: the quality numbers against last month (down is good). The quarterly review (`RUN_REVIEW.md`) picks the top 5 baseline hot spots and proposes small specs to remove them.

### Docs

10. `docs/process/simple-code.md` §6 gets the gate's commands. `CLAUDE.md` Commands gets `npm run quality` and `--update` / `--changed`. `docs/architecture.md` "Tests and CI" gets the `quality` job. CHANGELOG (Changed): "CI checks that the code does not get more complex or more copied".

## Out of scope

- Changing code to meet the limits. SPEC-064 and later small specs do that; this spec only measures and locks.
- Formatting (Prettier stays as is).

## Implementation steps (failing test first)

1. Unit tests for `scripts/quality.js`:
   - a fake baseline and fake tool output;
   - new violation, worse, better-not-lowered, new knip finding, duplication up: each fails;
   - `--update` only lowers.
2. ESLint rules, knip and jscpd configs → `scripts/quality.js` → the first baseline from master after SPEC-064.
3. `prepush`, the CI job and its summary, docs, the maintenance and review lines.
