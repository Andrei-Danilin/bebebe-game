# SPEC-067 — Lag compensation works in the real step; the kind walk stops the clock for everything

Status: ready
Complexity: S
Branch: SPEC-067-lag-comp-real-step
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** rows 1.1, 1.2, 1.3 of `docs/reviews/2026-12-prerelease.md`.
- **The rule behind the second fix is already decided and written** in `docs/game-design.md` (the reward during the kind walk is "as before"; the kids' rule "nobody rested" is a star). The fix restores that documented rule, so **no new decision of the kids is needed.**
- **Andrei (2026-11-30):** the order of the follow-up specs (this one is second).
- Rules of writing: `docs/process/simple-code.md`.

## Description
In an online game a kid who sees a hug land on his screen should get the hug, and a kid who ran away should not be pushed (SPEC-062). Today that works only when Dad is not chasing: the chase step pushes the kid by itself, before the contact rule that asks the rewound positions, with a longer reach. So "I ran away and he pushed me" and "my hug turned into a push" still happen to every chased kid. And in every game (local too), when the last hug lands and a friend was lying down with a few tenths of a second left, the lying timer keeps counting while everybody stands and cheers, the friend goes home, and the team loses the "nobody rested" star and its coins.

## Goal
- The chase push uses the same contact rule as every other push, judged at the rewound positions when the game has them.
- During the kind walk (and the coin rain's wait) nothing that happens to a kid is timed: not the lying timer, not the home walk, not Dad's house.

## Context
- `src/core/big.js:117`: `if (td < G.big.r + target.r + 8) pushHit(target)` runs inside `updateBig`, called before `checkContacts` (`src/core/game.js:285`, then `:290`). `pushContact` (`rules.js:344-353`) uses `+4` and `G.rewind?.(target)`. `widePush` (`rules.js:33`) has the same gap for the other kids it hits.
- `tests/core/lagcomp.test.mjs:20-64` calls `checkContacts()` directly and never `step(g)`.
- `src/core/game.js:284` and `rules.js:385,394-397`: `updateDowned` keeps running while `G.big.kind` (players and bots are frozen, the level clock stopped). On level 20 the same happens during `RAIN.WAIT`. `updateDanger` still throws a kid out of Dad's house during the walk.

## Out of scope
- Making the chase's reach equal to the contact's (+8 vs +4) in games with no rewind: single-player balance stays as it is.
- The performance items of the core (`docs/reviews/2026-12-simplify.md` S-C1, S-C2).

## Acceptance criteria
1. **A kid who ran away is not pushed in the real step.** Online game (a game with `g.rewind`), Dad chasing, the kid 35 px in front of Dad now and `rewind` placing Dad 85 px away: after **one `step(g)`** the kid is `ok`. → test: `tests/core/lagcomp.test.mjs` "the chase push asks the rewound Dad" (calls `step`, not `checkContacts`).
2. **A hug the kid saw is a hug in the real step.** The kid saw Dad's back (rewound Dad faces away), the present Dad faces him: one `step(g)` gives a hug and no push. → test: same file, "a hug seen on the kid's screen is a hug, not a push".
3. **The wide push too.** `widePush` checks each other kid with the same contact rule. → test: same file, "the wide push does not hit a kid the rewound Dad could not reach".
4. **No change without a rewind.** A game with no `g.rewind` (local, bots, balance runs) keeps the reach `+8` of the chase and the same events: `events-baseline.json` and `saves-loaded.json` green, the core determinism tests green, `npm run test:stall` green (Dad stall guard: `big.js` changed). → test: the existing `tests/modules.spec.js` "same seed, same game after the split", `tests/core/*.test.mjs`, `npm run test:stall`.
5. **The kind walk stops the lying timer and the home walk.** A kid lying with 0.4 s left when the last hug lands: result `nobodyOut` stays true, `stats.rests` is 0 and no rest coins are lost; the same on level 20 during `RAIN.WAIT`. → test: `tests/core/rescue.test.mjs` "a kid lying at the last hug does not rest during the kind walk".
6. **Dad's house does not throw a kid out during the walk** (`updateDanger` paused while `G.big.kind`). → test: same file, "nobody is thrown out of Dad's house during the kind walk".
7. **The tests that call `checkContacts` stay** (they test the rule itself) and the new ones go through `step`, so the real order cannot hide a gap again. A short comment at `updateBig`'s push names SPEC-067.

## Implementation steps
1. Failing tests for AC 1, 2, 3, 5, 6 (reproduce on master: the reviewer's Node script is the base).
2. Export `pushContact` from `rules.js`; use it in `big.js:117` when `G.rewind` is present; the same in `widePush`.
3. Skip `updateDowned`'s timer and home transition, and `updateDanger`, while `G.big.kind` or the rain's wait (one guard where `game.js:284` calls them).
4. `npm run test:core`, `npm run test:stall`, the changed Playwright files; `npm run docs:numbers --check` (no number changes).
5. A balance report is **not** needed (no number or rule changes); if `events-baseline.json` differs, the diff is explained in the final report, not re-recorded.

## Numbers and texts
None.

## Docs to update
`docs/game-design.md`: nothing changes (it already says the reward is "as before"); check the sentence. `docs/architecture.md` "Lag compensation": the chase push uses the contact rule. `CHANGELOG.md`: "Online: a hug you saw land is no longer turned into a push. Everyone's timers stop during the kind walk."
