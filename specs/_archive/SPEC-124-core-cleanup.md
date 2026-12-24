# SPEC-124 — One name per core rule, dead code out

Status: done (merged by "Merge SPEC-124", see git log)
Complexity: M
Branch: SPEC-124-core-cleanup
Decided by: Andrei (2026-12-23, the second Fable review: the safe part of the simplification now, the rest after the closed test). No behaviour change.

## Goal
Rules that are written several times in the core have one name, unused code and texts are gone, and every game is the same game; what came out: 25 lines more in `src/` and 5 fewer in `online/src/` (not the 90 fewer expected), `updateBig`'s complexity 71 -> 59, `checkContacts`' 21 -> 17 and `clearTo` out of the quality baseline.

## Out of scope
- "A player walks Dad" (`big.player`, `inputs.big`): kept, SPEC-015 needs it.
- Entering and leaving a level, phone / desktop twins of `ui/`, the Room's per-kid record, splitting long functions: BACKLOG, after the closed test.
- The cone while Dad lies on a banana stays as it is (`bigCalm` is not changed).

## Acceptance criteria
1. In the core, one helper each, the copies gone, the rng draw order kept: `bigCanPush()` (Q16; `rules.js`, `bots.js`, `autopilot.js` where they are equal), `shuffle(rng, a)` (Q15), the cell centre and the "leave the house" spot, the two copies of the path steering in `path.js`, `lookAround` in `big.js`, `isRunning` in `tricks/bell.js`, `rngStep` / `mulberry32`, one `gameOver()`, the double branch of `winNow` and of the kiss miss, one `hugSpot(big, l)` used by the core and `client/online/play.js`, `slotName` and one total of `actionPay`.
2. Dead code: the functions `nearDown`, `rainLeft`, `printLeft`, needless `export`s of the knip baseline, the unread texts `pickName`, `youTag`, `roomLockedNote`, `coinsWord` (all four languages, with the one test line), the unread `LOOK` numbers. `quality/baseline.json` is lowered with `npm run quality -- --update`. `__bb` keys do not vanish.
3. The determinism baseline, the stall guard and the compat probe are unchanged; `bench:core` is not slower.
4. BACKLOG rows that this closes are struck; the remaining packages are written as rows with their files, risk and tests.

## Docs to update
`docs/architecture/core-game.md` / `core-systems.md` (the helpers), `specs/BACKLOG.md`.
