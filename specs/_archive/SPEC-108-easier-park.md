# SPEC-108 — Easier Park

Status: done (merged by "Merge SPEC-108", see git log)
Complexity: S
Branch: SPEC-108-easier-park
Decided by: the kids and Andrei, 2026-12-19: make the start easier — in the Park Dad is too fast and pushes too eagerly. The numbers (−15 % speed, a rest × 1.4) are Claude's.

## Description
In the Park Dad walks and runs about 15 % slower, and after a push he rests longer (3.5 s instead of 2.5 s) before he can push again. The boss of the Park (level 20) is eased by the same share. The other worlds do not change.

## Goal
The first world is gentler from level 1, because the next specs bring back a loss (3 shared rests per level, then a retry menu) and the Park must be easy to learn it in.

## Context
- `src/core/difficulty.js` is the one source of Dad's speeds (`difficulty(world, n)`: chase, search, patrol); `src/core/rules.js` `pushRecover()` is the rest after a push (`PUSH_RECOVER` 2.5 s, kids' rule), also used by the wide push of a boss.
- Speeds before: Park 1 chase 112 / search 95.2 / patrol 70, Park 20 (boss) chase 139.8; worlds are told apart by `WORLD_DIFFICULTY`.
- The practice (tutorial) games take Park 1's numbers, so they follow the ease too, speeds and the rest after a push (their own multipliers stay).

## Out of scope
- A "notice" delay before a chase, `PUSH_STAND`, hearing numbers, the other worlds, coins, hearts.
- The 3 rests and the retry menu (next specs).

## Acceptance criteria
1. One table `CFG.WORLD_EASE` (keyed like `WORLD_DIFFICULTY`, only `park`: `{ speed: 0.85, recover: 1.4 }`) and a reader `worldEase(world)` (`{ speed: 1, recover: 1 }` for any other world). → test: `tests/core/easier-park.test.mjs` "only the Park has an ease…"
2. `difficulty(world, n)` multiplies chase, search and patrol by `speed` of the world after the boss bonus and the cap; Park 1 chase 112 → 95.2 and patrol 70 → 59.5, Park 20 (boss) 139.8 → 118.8; every other world's numbers are unchanged. → test: "Park Dad is slower on every checked level…"
3. The rest after a push (`pushRecover`, and the wide push) is `PUSH_RECOVER × recover` of the world: Park 3.5 s, other worlds 2.5 s. → test: "the rest after a push is longer in the Park only"
4. Dad never stands stuck in the Park. → test: `npm run test:stall`
5. No `COMPAT.version` bump: Dad is decided only by the Room and the client only shows him (`docs/architecture/online.md` "Online compatibility"); the probe is unchanged. → test: `tests/core/compat.test.mjs` stays green
6. game-design.md names the rule and the numbers (`npm run docs:numbers`), CHANGELOG has the line.

## Implementation steps
1. Failing core test (AC 1–3), then `WORLD_EASE` + `worldEase` in config.js, the multiplier in `difficulty()`, `pushRecover()` with the world.
2. Docs, CHANGELOG, determinism re-record, compat bump, balance report.

## Numbers and texts
| CFG key | value | meaning |
|---|---|---|
| `WORLD_EASE.park.speed` | 0.85 | × Dad's chase, search and patrol speed in the Park |
| `WORLD_EASE.park.recover` | 1.4 | × `PUSH_RECOVER` in the Park (2.5 s → 3.5 s) |

No player-visible text.

## Docs to update
game-design.md (the rest after a push, Dad's speeds), CHANGELOG.md.
