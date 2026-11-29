# SPEC-058 — Faster, cheaper CI: full suite once per spec, no second test of master

Status: done (merged by "Merge SPEC-058", see git log)
Complexity: M
Branch: SPEC-058-faster-ci
Decided by:
- **Andrei (2026-11-29):** apply the CI savings from `docs/release.md` "CI minutes if the repository becomes private" now, for **time as much as for minutes**. The run should wait less for CI, and the repository should fit the GitHub Free private limit if Andrei ever closes it.
- The repository **stays public for now** (Actions is free there). This spec does not change visibility. AC 14 of SPEC-014 still leaves visibility to Andrei.
- Placed in the running queue **right after SPEC-052, before SPEC-051**, so every later spec benefits.

## Why

Measured on 2026-11-29 (`node scripts/ci-minutes.js --days 8`, `docs/release.md`):
- 309 runs, 13,936 billable minutes in 8 days;
- a full Tests run is about 90 billable minutes (10 Playwright shards);
- every push of a spec branch runs it, and the release run of `master` runs the same suite again on a tree the branch already tested;
- 71 red runs billed 29 %.

For the orchestrator this means:
- 10–15 minutes of waiting on every push;
- another full suite before every deploy.

## Goal

| | Before | After this spec |
|---|---|---|
| A push of a spec branch (not the close) | quick checks only, a few minutes of wall time | |
| The close push | the full suite, the gate for the merge | |
| The merge to `master` | | deploys without running the suite again when the merged tree is exactly the tree the close push tested green |
| Billable minutes per spec | about 420 | about 175 or less |
| Waiting per spec | | about 30–60 minutes less |

## Acceptance criteria

### A. Spec-branch pushes run the quick set; the full suite runs once per spec

1. **A `plan` job decides quick or full.** It is the first job of `tests.yml`, with the logic in a small testable script `scripts/ci-plan.js`, Node built-ins only. It prints `full=true|false` to `$GITHUB_OUTPUT`. It is **full** when any of these holds:
   - the event is not a `push`: `pull_request` (Dependabot), `workflow_dispatch`, or `workflow_call` from `release.yml`;
   - the head commit message contains `[full ci]`;
   - the branch's spec is **closed in this tree**: for branch `SPEC-NNN-…`, no `specs/SPEC-NNN-*.md` and a `specs/_archive/SPEC-NNN-*.md` exist. This is the state the `SPEC-NNN: close` commit makes. It is still true when the head is the merge of `master` that follows the close, so every push after the close is full.

   Otherwise it is **quick**. The script fails safe: if it cannot decide (an unknown branch name, a git error), the answer is full.
2. **Quick runs:**
   - `lint`, `typecheck`, `core`, `online` and `stall` always run, as today;
   - the 10 `test` shards and `report` run only when `plan` says full. A quick run is green when those five jobs are green.
   - The job names stay the same, so `gh run watch --exit-status` works as before. Skipped shards are "skipped", not "failed".
3. **Full runs** are exactly today's run: 10 shards, the merged report, the "every test ran exactly once" check.
4. **Unit tests** for `scripts/ci-plan.js` in `tests/core/` (part of `npm run test:core`). They cover:
   - each event type;
   - the `[full ci]` marker;
   - open and closed specs;
   - a merge commit after the close;
   - a non-spec branch;
   - the fail-safe.

### B. The release run does not test `master` again when it does not need to

5. **`resolve` in `release.yml` adds an output `tested`.** It needs `permissions: actions: read` on that job only, `GH_TOKEN` from `github.token`, and `gh` (preinstalled on the runner). `tested=true` only when **all** of these hold for the resolved commit `M`:
   - the event is `push` to `master`, not a dispatch, rollback, `ref` input or farewell;
   - `M` has two parents, and `M^{tree}` equals `M^2^{tree}`: the merge changed nothing compared with the branch head that was tested;
   - there is a completed **successful** Tests run of commit `M^2` (`gh run list --workflow tests.yml --commit <M^2> --status success`) whose `report` job concluded `success`. This proves it was a full run, not a quick one.

   Everything else gives `tested=false` and the full suite runs as today:
   - a revert pushed straight to `master` (one parent);
   - a Dependabot `deps:` merge (its PR run is on another sha);
   - `master` moved between the close push and the merge (the tree differs);
   - any API or `gh` error.

   The step logs which case it was, in one line.
6. **The `test` job of `release.yml`** runs when `tested != 'true'` (and not for farewell, as today).
7. **Every job after it accepts "skipped because tested"** and nothing else. `staging`, `production` and `deploy-site` today need `needs.test.result == 'success'`, or skip with it by default. Each gets `!cancelled()` plus:

   ```
   needs.test.result == 'success' || (needs.test.result == 'skipped' && needs.resolve.outputs.tested == 'true')
   ```

   The existing conditions (build green, staging/production success-or-skipped, `online`) stay. A `test` job that failed or was cancelled still stops every deploy. The site-before-server guard is unchanged.
8. **A static check** in `tests/core/`, reading the workflow files as text:
   - every job in `release.yml` that lists `test` in `needs` uses the guarded condition above;
   - `resolve` declares `actions: read`;
   - `tests.yml` gates `test` and `report` on `plan`.

   This catches a later edit that drops the guard.
9. **Proof on the real thing.** SPEC-058's own merge is the first merge under the new rule:
   - its close push runs full and must be green;
   - after the merge, the release run must show `tested=true`, a skipped `test` job, and green `build`, `deploy-site` and `live-smoke`.

   The final report gives both run ids and the wall time of the release run, before and after. If the release run takes the full path instead, the report says which condition failed. That is a fix inside this spec, not a follow-up.

### C. Fewer red runs, faster shards

10. **`npm run prepush`** = `lint` + `typecheck` + `test:core`, about a minute. The orchestrator runs it before **every** push. The existing `PW_FONT=ci` rule for changed text and layout tests stays.
11. **Shards on the Playwright container image (measured, keep only if it pays).** Try running the `test` shards in the official image `mcr.microsoft.com/playwright:v<exact @playwright/test version>-noble`, pinned by digest with the tag in a comment. It has the browsers and the system libraries, so it saves the apt step and the Chromium download in every shard. Keep it only if:
    - a full run on the branch is **green with no test changed** to make it pass. The text-fit tests depend on CI's default sans: `fc-match sans-serif` in the image must be **DejaVu Sans**, as on the runner (`tests/ci-font.js`, D-3). Install `fonts-dejavu-core` in the job if it is missing; if that is not enough, drop the image;
    - it saves **at least 1 minute per shard** on average over two full runs.

    If kept:
    - a core test checks that the image tag equals the locked `@playwright/test` version, because Dependabot's npm bump must not leave the image behind;
    - the Dependabot config watches the image if Dependabot can update a workflow `container:`; if it cannot, the test is the guard and `docs/process/maintenance.md` gets a line.

    If dropped, the measured numbers go into `docs/release.md` and nothing else changes.
12. **Not done: the old cut 4** (move the slowest browser tests to the `master` run). With B, `master` usually does not run the suite at all, so those tests would never run. Write that in `docs/release.md`.

### D. Process and docs

13. **The orchestrator's CI rules change** in `CLAUDE.md` (workflow steps 4, 7, 8), `docs/process/orchestration-rules.md` and `docs/process/run-templates/RUN_S|M|L.md`:
    - **Before every push:** `npm run prepush`.
    - **Intermediate pushes** are watched like today (`gh run list --commit …`, `gh run watch --exit-status`), but they are the quick set. The implementer still runs the changed test files locally (the speed rules are unchanged).
    - **A full run before the close is allowed once,** when the spec changed many screens or shared UI code: push with `[full ci]` in the commit message, or `gh workflow run tests.yml --ref <branch>`. More than once only after a red.
    - **The close push is the merge gate:** its full run must be green. A red close run is fixed and pushed again, and that push is full too, because the spec is already archived in the tree.
    - **After the merge,** the release run is watched as today. When it reports `tested=true`, the step "sharded tests" in the rules reads "skipped: tested on the branch".
    - **The rerun rule** is unchanged and applies to the close run as it did to the last push.
14. **`docs/release.md`:**
    - the "CI minutes" section gets the new per-spec estimate, quick and full, from the run templates' numbers;
    - "The release train" explains `tested`;
    - the visibility preconditions note that the cuts are made.
15. **`docs/architecture.md` "Deployment"** and the `README.md` CI line are updated by `doc-keeper`. One plain-words line goes in `CHANGELOG.md`: "CI: the full test suite runs once per spec, and a merge is not tested twice".
16. **BACKLOG:**
    - remove the row for these cuts, if there is one;
    - add "re-measure CI minutes after two weeks (`node scripts/ci-minutes.js --days 14`) and update `docs/release.md`".

## Notes for later specs (no change needed now)

- **SPEC-053:** its per-push jobs (`gitleaks`, `npm audit`) belong to the quick set: they run on every push, beside `lint`. Its weekly `security.yml` is a schedule, not affected.
- **SPEC-054:** its emulator smoke already runs only on tags and when `android/` changes. Keep it that way.
- Any new heavy job (more than about 3 minutes) runs only in full runs, on tags, or on a schedule. Write that rule in `docs/process/orchestration-rules.md`.

## Out of scope

- Repository visibility, GitHub Pro, self-hosted runners.
- Changing what the full suite tests, or the number of shards.
- The release train's server and site logic, beyond the `tested` condition.

## Implementation steps (failing test first)

1. `tests/core/ci-plan.test.mjs` (red) → `scripts/ci-plan.js` → the `plan` job and the `needs`/`if` of `test` and `report` in `tests.yml`.
2. `tests/core/workflows.test.mjs` (red): the static checks of AC 8 → the `tested` step in `resolve`, the `test` job's `if`, the guarded conditions of `staging`, `production` and `deploy-site`.
3. `npm run prepush`; process docs and run templates.
4. Push an intermediate commit: the quick run must be green with the shards skipped. Push with `[full ci]` once: full and green.
5. The container image experiment (AC 11) on the branch: two full runs, a measurement, then keep or drop.
6. Close (full run, green) → merge → watch the release run: AC 9.
