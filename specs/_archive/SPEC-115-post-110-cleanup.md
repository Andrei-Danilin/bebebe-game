# SPEC-115 — Cleanup after v1.1.0: release bookkeeping, the flaky Back step, three Fable HIGH rows

Status: done (merged by "Merge SPEC-115", see git log)
Complexity: M
Branch: SPEC-115-post-110-cleanup
Decided by: Andrei (2026-12-20: the three open HIGH rows of the Fable review, P2, Q3 and Q6, are fixed now, during the closed test). No kids' rule changes.

## Description
Nothing changes for the players. The release v1.1.0 is bookkept and the next pre-release version starts; the emulator smoke of the Android app stops failing now and then on its Back step; the code has one grid fill instead of five and fewer comments that tell the history of a spec; and the 2D pixel ratio question of the Fable review gets a written answer.

## Goal
- `docs/release.md` step 6 is done (`1.1.1-dev`) and the gate report of 1.1.0 is complete (lines 6 and 11, the Android tag run).
- The `map-back` step of `scripts/app-smoke.js` is stable: its root cause is found and fixed (not slept over).
- Fable **P2**, **Q3**, **Q6** are closed: P2 by a written decision with numbers, Q3 and Q6 by code; their BACKLOG rows are struck.

## Context
- v1.1.0 is released (merge 7a3548c, tag v1.1.0). Gate report: `reports/release-gate-1.1.0.md`.
- `android.yml` ran the emulator smoke red once in each of the runs 50650065002 (the 1.1.0 tag), 50627923258, 50626269716 and 50564982427, and green with the same code in others. Every time the failed step was `map-back` (`adb input keyevent 4` on a level card must go to the map, the next Back to home) and the evidence shows the game alive.
- A screen change waits up to `LOOK.ART_WAIT` (0.6 s) for its big pictures and a key, a pad button or a tap in that wait goes to nothing (SPEC-048 AC 3, `artHolding` in `screen-art.js`; `back.js` `backStep` asks it too, so the system Back is the same as Escape). The smoke sent Back at once after `chooseStop`, so on a slow emulator its first (or second) Back fell into the wait and was lost for good; the mode stayed and the step timed out after 60 s.
- Fable review `docs/reviews/2026-12-fable.md`: P2 (the 2D layer at `min(dpr, 3)`), Q3 (spec-history comments), Q6 (the grid fill written five times, the neighbour tables seven).

## Out of scope
- Any rule, number, level, text or look. No COMPAT bump (the compat probe must not move), no balance run.
- The rest of the Fable review rows (Q15, Q16, Q19 and the others stay in BACKLOG).
- A different `UI_DPR_CAP` or a split 2D layer (see AC 6).

## Acceptance criteria
1. `npm run release -- 1.1.1-dev` was run (`package.json`, `index.html`, `sw.js`); `reports/release-gate-1.1.0.md` lines 6 and 11 are filled with the run ids and the live `/health`, and the Android tag run is noted. → check: `node scripts/precache.js --check`, the gate file diff.
2. The smoke's Backs go through `pressBack(device, page)`, which sends the key only when `__bb.artInfo.holding` is false; no `input keyevent 4` is left in `map-back` or `back` outside it. → test: `tests/core/app-smoke.test.mjs` "SPEC-115: pressBack sends the hardware Back only after the screen has stopped waiting for its pictures…". On CI: the emulator smoke of `android.yml` is green on the close push.
3. One grid fill: `flood(start, seen, enter, stop)`, `floodFree`, `allReached`, `N4` and `N8` live in `src/core/grid.js`; `nearestFree`, `freeCellNear`, `bigReach`, `connectivity` and `floodFree` of `validate.js` use them, the two 8-neighbour searches (A*, the rain's Dijkstra) and `finds.js`, `validate.js`, `themes.js` take the one `N4` / `N8` (the truck's own seeded order is renamed `WALK`: it is not the neighbour table). Each caller's neighbour order is kept. Nothing about the game changes. → test: `npm run test:core` (the determinism baseline `tests/fixtures/determinism.json` unchanged, `bench:core` plays the same 297171 steps and 52 wins), `npm run test:stall`, and `tests/core/grid.test.mjs` "SPEC-115: the grid fill".
4. Comments of `src/` and `online/src/` carry at most a spec id as a pointer: no `AC <n>` references, no "before SPEC-x it was" / "moved from" stories; long comments are cut to the reason. Code tokens are unchanged (a token-stream comparison with `master`, every file). A lint rule keeps it so. → test: `tests/tooling.spec.js` "SPEC-115: no AC numbers in the comments of src/ and online/src" (the rule `local/comments` fires on a planted comment and on none of the files).
5. The `UI_DPR_CAP` question (P2) is decided and written (`docs/architecture/look-art.md` "Two pixel ratios"), the BACKLOG row is struck with the numbers; the code of the 2D ratio is unchanged (`tests/quality.spec.js` SPEC-092 AC 1 stays green).
6. The BACKLOG rows P2, Q3, Q6 are struck with "done in SPEC-115"; the Fable parts that stay (Q15, Q16, Q19) stay as rows.

## Implementation steps
1. Spec, release bookkeeping (AC 1).
2. Failing test of `pressBack`, then the smoke change (AC 2).
3. Q6: the core tests first (the determinism baseline is the oracle), then the helper and the callers (AC 3).
4. Q3: the lint rule with its failing test, the comment trim by slices, token-stream check per file (AC 4).
5. P2 decision, BACKLOG, docs (AC 5, 6).

## Numbers and texts
None.

## Docs to update
`docs/architecture/core-game.md` or `core-systems.md` (the grid helpers), `docs/architecture/look-art.md` (P2 decision), `docs/process/simple-code.md` (the comment rule is checked by lint), `specs/BACKLOG.md`, `CHANGELOG.md` (nothing player-visible: no line, or "Under the hood").
