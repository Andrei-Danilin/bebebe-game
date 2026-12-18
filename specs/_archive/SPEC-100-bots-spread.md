# SPEC-100 — Bots that wait do not gather in a heap

Status: done (merged by "Merge SPEC-100", see git log)
Complexity: M
Branch: SPEC-100-bots-spread
Decided by: Andrei (2026-12-18: "sometimes the bots just gather in a heap"). Where the bots wait is "придумал Claude" (game-design.md "Боты"; the kids decided only that bots mostly rescue and hug one at a time, and that is not touched). The numbers are Claude's.

## Description
The bots that wait for their turn to hug stand spread out behind and beside Dad, each in his own place, instead of piling up on one spot. When two would stand in the same place, the later one takes the next free place; on the way, a waiting bot steps aside from a friend who is too close.

## Goal
Over several levels and seeds, a game with one player and four bots has a heap (see Context) in at most 10 % of the sampled moments; the old game had well over 15 %. The game is no easier and no harder: who hugs, how often and how fast is unchanged, the balance report stays inside its targets as before.

## Context
- Cause (src/core/bots.js `lurk`): every waiting bot's goal was `lurkPoint(back + b.offset * 2.2)`, `offset` a random ±0.5 given at the start (`makeLittle`, src/core/game.js), so two bots often chose angles a few degrees apart; a goal in a wall or on water snapped to the nearest free cell, so several bots' goals became the same cell. Waiting bots also walk to their goals in a row from the same place (the house, a fallen friend) and arrive as a heap.
- Not harder, not easier, measured on all 120 levels × 3 seeds, the careful autopilot, 480 s (360 games): the old game had 3493 falls (810 of the player), 81 s mean time, heap 17 %; the first try (arc 1.6 rad, step-away 20 px/s) 3899 falls (+12 %); a tighter arc is worse, the step-away of 60 px/s too; arc 2.2 rad (the width the random offsets covered) with the step-away 20 px/s: 3703 falls (+6 %), 855 of the player (+5 %), 85 s (+5 %), heap 4.4 %. The small rest is left (waiting bots no longer hide behind each other), and the balance report of the branch lists it.
- `separate()` (rules.js) only keeps two kids from overlapping (22 px); it does not stop a tight group.
- **A heap** (definition for the test and the report): at a sample taken every 0.5 s of game time, three or more bots on their feet (`state "ok"`) are within `HEAP_R` = 48 px (1.5 cells) of one of them. Measured on Park 3, Field 4, City 5, School 6, Beach 4, Winter 3 × seeds 11, 22, 33, 150 s each, one autopilot player (careful) and four bots: 23.4 % of the samples before, 3.3 % after.
- `CFG.BOT_SPREAD_ON` 0 is the game before (as `TRICKS_ON`, `FINDS_ON`): the recorded-game tests pin it so they keep checking what they were written for; the random `offset` is still drawn (the rng stream is the same) and still used by the hugging bot.
- Online compatibility (SPEC-060): the probe says "NOT in it: the bots' decisions"; the bots run in the Room only, so an older client with this Room (or the reverse) reads every message as before: no `COMPAT.version` bump.

## Out of scope
- Where the hugging bot (the token holder) stands; fleeing and rescuing bots.
- Collisions between bots (`separate()`), the human kid / bot rule of SPEC-098.
- A heap of Dad and kids, or of kids in the house at the start (spawn spots are the generator's).

## Acceptance criteria
1. **Even places.** Waiting bots take places on one arc behind Dad, `BOT_SPREAD_ARC` (2.2 rad), one place per bot of the team by its number (`rank`), not a random angle. → test: `tests/core/bot-spread.test.mjs` (the heap share).
2. **No shared place.** A waiting bot whose place is nearer than `BOT_SPREAD_GAP` (56 px) to the place of a bot before him this step takes the next angle that is free; none free: the first. Deterministic, no rng. → test: the same.
3. **Giving way.** A waiting bot nearer than `BOT_SPREAD_GAP` to another bot on his feet steps away from him at `BOT_SPREAD_PUSH` (20 px/s), never into a wall. → test: the same.
4. **Fewer heaps.** The heap share (definition above) after is at most 10 %, and the old game (`BOT_SPREAD_ON` 0) at least 15 % (the measure sees the problem). → test: `tests/core/bot-spread.test.mjs` "AC 1-3".
5. **Same game for the recorded tests.** `BOT_SPREAD_ON` 0 plays exactly as before: `tests/modules.spec.js` "same seed, same game after the split" (`OLD_RULES`), and the core tests of recorded games (`dad-unstuck`, `finds`, `world-items`) pin it; `npm run test:core`, `npm run test:stall` green.
6. **Balance.** The balance report of the branch is compared with master's; red targets are listed in the final report.
7. **Docs.** `game-design.md` "Боты" has the rule and "Числа" the three numbers (`npm run docs:numbers`); `architecture.md` "Bots" the lurk line.

## Implementation steps
1. Failing heap test, then `lurkPoint` with spots and the arc, `giveWay`, the `CFG` numbers.
2. Pin `BOT_SPREAD_ON` 0 in the recorded-game tests; `npm run precache`.
3. Docs; balance run.

## Numbers and texts
| CFG key | value |
|---|---|
| `BOT_SPREAD_ON` | 1 |
| `BOT_SPREAD_ARC` | 2.2 rad |
| `BOT_SPREAD_GAP` | 56 px |
| `BOT_SPREAD_PUSH` | 20 px/s |

No player-visible text.

## Docs to update
game-design.md ("Боты", numbers), architecture.md ("Bots"), CHANGELOG.md (at close).
