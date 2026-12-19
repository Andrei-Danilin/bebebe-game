# SPEC-104 — Retire the frozen reference game, delete the old-rule switches

Status: done (merged by "Merge SPEC-104", see git log)
Complexity: M
Branch: SPEC-104-retire-reference-game
Decided by: Andrei (2026-12-19, from the Fable whole-code review, finding Q1 of `docs/reviews/2026-12-fable.md`). No kids' rule changes: the game plays exactly as it does today.

## Description
Nothing changes for the players. In the code, the game that SPEC-011 recorded before the split into modules (and could never be re-recorded) is retired. Its job — "a refactor must not change how the game plays" — moves to a baseline that can be re-recorded on purpose. The switches that kept old rules alive only for that frozen game leave the shipped core.

## Goal
`tests/core/determinism.test.mjs` plays a fixed set of headless games and compares them with a committed fixture; the frozen reference test, its fixture and the switches `DOWN_PAUSE_HELPED`, `BOT_SPREAD_ON`, `TRICKS_ON`, `WORLD_ITEMS_ON`, `FINDS_ON`, `SECRETS_ON` are gone, and the "0 = off" branches of the numbers `BIG_UNSTUCK_TIME` and `BIG_DETOUR_COST` are gone with them. `HEAR_CHANCE`, `HEAR_TURN_TIME`, `BIG_UNSTUCK_TIME` and `BIG_DETOUR_COST` stay as the plain game numbers they are (the practice game 1 plays with a chance of 1; the numbers are in `game-design.md`).

## Context
`tests/modules.spec.js` "same seed, same game after the split" replayed `tests/fixtures/events-baseline.json` with `OLD_RULES` (ten CFG values set back to the old game). `saves-loaded.json` is a different thing: what every save fixture loads into; it stays.

## Out of scope
Any rule or number change. `saves-loaded.json` and the save fixtures. The Playwright tests that set `HEAR_CHANCE` to 1 to make Dad hear every time (a real number, not an old rule).

## Acceptance criteria
1. A re-recordable determinism baseline: a Node core test plays 15 fixed games (several worlds, levels, seeds, 1–2 players, both styles, both practice games; the stocked save) at `CFG.STEP` and compares the end state, the event counts, the rng draws and a hash of every actor's state per 10 s of game time with `tests/fixtures/determinism.json`. It fails when a rule changes the game and says which game and between which seconds; the message says how to re-record (`BB_RECORD_DETERMINISM=1 node --test tests/core/determinism.test.mjs`). The fixture is recorded on the code of `master` before the switches go, and the code after passes it unchanged. → test: `tests/core/determinism.test.mjs` "the fixed games play exactly as recorded"
2. The frozen reference test, `events-baseline.json`, `BB_RECORD_REFERENCE` and `runLevel`'s `dt` argument are gone; the save-loading test and `saves-loaded.json` stay. → `tests/modules.spec.js` "every save fixture loads the same after a real reload"
3. The six switches and every old-rule branch are deleted from `src/` (`core/config.js`, `bots.js`, `rules.js`, `big.js`, `grid.js`, `tricks/index.js`, `worlditems.js`, `finds.js`, `secrets.js`, `game.js`, `client/finds.js`, `client/ui/map.js`, `client/flow.js`); the shipped behaviour is unchanged. `game-design.md` and its numbers section, `architecture.md` and `CLAUDE.md` say the rules plainly.
4. Every test that flipped one of them is rewritten to need none (a world with no trick / item = its table entry emptied; the secrets off = `g.secrets = null`; a find owned = `finds: [id]`), seeds re-pinned to the current game, no assertion weakened.
5. Online compatibility: `node scripts/compat-probe.js` is `2aa2787b7c` before and after; `COMPAT` is not bumped.
6. The blob-shrink test of `tests/quality.spec.js` finds each kid's own blob: `closest` returns nothing beyond 0.6 cell and the test asserts both blobs exist.

## Docs to update
`docs/game-design.md` (the lines naming a switch, the numbers section), `docs/architecture.md`, `CLAUDE.md` (Test gotchas), `specs/BACKLOG.md` (the Q1 row).
