# SPEC-067 — Lag compensation works in the real step; the kind walk stops the clock for everything

Status: done (merged by "Merge SPEC-067, SPEC-069, SPEC-070", see git log)
Complexity: S
Branch: SPEC-067-lag-comp-real-step
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** rows 1.1, 1.2, 1.3 of `docs/reviews/2026-12-prerelease.md`.
- **The rule behind the second fix is already decided and written** in `docs/game-design.md` (the reward during the kind walk is "as before"; the kids' rule "nobody rested" is a star). The fix restores that documented rule, so **no new decision of the kids is needed** — **unless step 1 below finds (by replaying the reference runs step by step) that they depend on the old behaviour**: then the kind-walk part is split out and waits for Andrei.
- **Andrei (2026-11-30):** the order of the follow-up specs (this one is third: SPEC-066, SPEC-071, then this).
- **Andrei (2026-12-01), the kind-walk part:** "Try it, keep if green" — the kind-walk guard goes in; the never-re-recorded references (`events-baseline.json`, `saves-loaded.json`, "same seed, same game after the split") must stay identical, and if the guard turns them red it is reverted and a BACKLOG row is added instead (no re-recording ever). The replay of step 1 counted steps where a kid is lying / going home / resting / in Dad's house while the win is decided (the hug's end included); the references stayed green.
- Rules of writing: `docs/process/simple-code.md`.

## Description
In an online game a kid who sees a hug land on his screen should get the hug, and a kid who ran away should not be pushed (SPEC-062). Today that works only when Dad is not chasing: the chase step pushes the kid by itself, before the contact rule that asks the rewound positions. So "I ran away and he pushed me" and "my hug turned into a push" still happen to every chased kid. And in every game (local too), when the last hug lands and a friend was lying down with a few tenths of a second left, the lying timer keeps counting while everybody stands and cheers, the friend goes home, and the team loses the "nobody rested" star and its coins.

## Goal
- The chase push is judged against **both** the present Dad and the Dad the kid saw (the rewound one) when the game has a rewind, exactly as the contact rule already does, so that only lag fairness changes.
- During the kind walk (and the coin rain's wait) nothing that happens to a kid is timed: not the lying timer, not the home walk, not Dad's house.

## Context
- `src/core/big.js:117`: `if (td < G.big.r + target.r + 8) pushHit(target)` runs inside `updateBig`, called before `checkContacts` (`src/core/game.js:285`, then `:290`). The contact rule (`rules.js:344-353`) judges a hug at the rewound Dad (`hugContact(l, rw)`) and a push at both the present and the rewound Dad (`pushContact(l, G.big) && (!rw || pushContact(l, rw))`), with reach `+4`. The chase's reach is `+8` with no facing check; **it keeps both**. `widePush` (`rules.js:33`) has the same gap for the other kids it hits. `G.rewind` is set only by the online Room (`online/src/sim.js:142`; `game.js:49-50` defaults it to `null`), so local games, bots and the balance runs never see this change.
- `tests/core/lagcomp.test.mjs:20-64` calls `checkContacts()` directly and never `step(g)`.
- `src/core/game.js:284` and `rules.js:385,394-397`: `updateDowned` keeps running while `G.big.kind` (players and bots are frozen, the level clock stopped). On level 20 the same happens during `RAIN.WAIT`. `updateDanger` still throws a kid out of Dad's house during the walk.

## Out of scope
- **No balance change.** The chase push **keeps its reach `+8` and has no facing check**, with and without a rewind. With a rewind the push is evaluated against the present Dad (reach `+8`, as today) **and** the rewound Dad (the same `+8`): it is skipped when the rewound Dad is out of reach, or when the contact rule at the rewound Dad would be a hug. Nothing else is stricter, so the only thing that changes is who is pushed when the kid's view lags (online only). Making the chase's reach equal to the contact's `+4` would be a balance change and is not done.
- The performance items of the core (`docs/reviews/2026-12-simplify.md` S-C1, S-C2).

## Acceptance criteria
1. **A kid who ran away is not pushed in the real step.** Online game (a game with `g.rewind`), Dad chasing, the kid within the chase's reach of Dad now and `rewind` placing Dad out of reach (85 px away): after **one `step(g)`** the kid is `ok`; with the rewound Dad also in reach (and not a hug) he is pushed as today. → test: `tests/core/lagcomp.test.mjs` "the chase push asks the rewound Dad" (calls `step`, not `checkContacts`).
2. **A hug the kid saw is a hug in the real step.** The kid saw Dad's back (rewound Dad faces away), the present Dad faces him: one `step(g)` gives a hug and no push. → test: same file, "a hug seen on the kid's screen is a hug, not a push".
3. **The wide push too.** `widePush` skips each other kid whom the rewound Dad could not reach (the same two-Dad evaluation; the wide push's reach is unchanged). → test: same file, "the wide push does not hit a kid the rewound Dad could not reach".
4. **No change without a rewind** (and no balance change with one beyond AC 1–3). A game with no `g.rewind` (local, bots, balance runs) keeps the reach `+8` of the chase and the same events: `events-baseline.json` and `saves-loaded.json` green, the core determinism tests green, `npm run test:stall` green (Dad stall guard: `big.js` changed). → test: the existing `tests/modules.spec.js` "same seed, same game after the split", `tests/core/*.test.mjs`, `npm run test:stall`.
5. **The decided win stops the lying timer and the home walk** (from the last hug on: the hug's end, the kind walk, the rain's wait; the guard is `winDecided()`, `pendingWin > 0`). A kid lying with 0.4 s left when the last hug lands: result `nobodyOut` stays true, `stats.rests` is 0 and no rest coins are lost; the same on level 20 during `RAIN.WAIT`. → test: `tests/core/rescue.test.mjs` "a kid lying at the last hug does not rest during the kind walk".
6. **Dad's house does not throw a kid out during the walk** (`updateDanger` paused while the win is decided). → test: same file, "nobody is thrown out of Dad's house during the kind walk".
7. **The tests that call `checkContacts` stay** (they test the rule itself) and the new ones go through `step`, so the real order cannot hide a gap again. A short comment at `updateBig`'s push names SPEC-067.

## Implementation steps
1. **First, on master, before any code: does the never-re-recorded reference depend on the kind walk?** `tests/fixtures/events-baseline.json` (and `saves-loaded.json`) can never be re-recorded (`BB_RECORD_REFERENCE=1` refuses). **The fixture cannot answer this by reading it:** its event log has no event for the start of the kind walk, and its snapshots are every 2 s, so a kid who lies down for a moment during the walk can be missed. Replay instead. With a throwaway script (not committed), play each of the five reference runs of `tests/modules.spec.js` (`BASELINE_RUNS`: the same seed, style, save, `OLD_RULES` and `REF_DT` as `baselineRun`) on master **one `update(dt)` at a time** and, after every step, test: `big.kind` is set **and** some Little One is in state `down`, `home` or `rest`, or is inside Dad's house (the case `updateDanger` throws out). Count the steps where both hold. **One rule:** if the count is above 0 in any run, then AC 5 and AC 6 would change the recorded game, so the baseline test would go red after the change: **stop, split AC 5 and AC 6 out into their own spec and wait for Andrei** (the lag part, AC 1–4 and 7, goes on alone: it is online only and `game.rewind` is `null` in every reference run). If the count is 0 in all five, proceed with everything, and `npm run test:core` + `modules.spec.js` "same seed, same game after the split" must stay green; **if either is red after the change anyway, stop for Andrei** (the baseline is never re-recorded and no diff is explained away).
2. Failing tests for AC 1, 2, 3, 5, 6 (reproduce on master: the reviewer's Node script is the base).
3. Export `pushContact` and `hugContact` from `rules.js`; use them in `big.js:117` when `G.rewind` is present (the two-Dad evaluation above); the same in `widePush`.
4. Skip `updateDowned`'s timer and home transition, and `updateDanger`, while `G.big.kind` or the rain's wait (one guard where `game.js:284` calls them).
5. `npm run test:core`, `npm run test:stall`, the changed Playwright files; `npm run docs:numbers --check` (no number changes).
6. A balance report is **not** needed (no number or rule changes); the baseline stays exactly as recorded (step 1's rule: red means stop).

## Numbers and texts
None.

## Docs to update
`docs/game-design.md`: nothing changes (it already says the reward is "as before"); check the sentence. `docs/architecture.md` "Lag compensation": the chase push uses the contact rule. `CHANGELOG.md`: "Online: a hug you saw land is no longer turned into a push. Everyone's timers stop during the kind walk."
