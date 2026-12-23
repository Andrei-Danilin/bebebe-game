# SPEC-123 — A lighter game step, a phone that remembers it is weak

Status: done (merged by "Merge SPEC-123", see git log)
Complexity: M
Branch: SPEC-123-lighter-step
Decided by: Andrei (2026-12-23, the second Fable review). Numbers and shape are Claude's. The game plays exactly as before.

## Description
The game's calculation gets cheaper, above all on weak phones, and a phone that was found too slow starts the next time with the simple picture at once instead of stuttering first.

## Goal
The core step's median and p95 are at least 20 % lower in a paired run on one machine with identical games; an A20s-class phone does not re-learn its tier at every launch.

## Context
`docs/reviews/2026-12-fable-2.md` "Performance". SPEC-095, 097, 099, 102 and 112 say what was tried and dropped.

## Out of scope
The ground plane's overdraw (needs a number from a phone: a `?perf=1` switch may be added only if it is a few lines), smaller app updates, sprite sizes, module loading, `UI_DPR_CAP`.

## Acceptance criteria
1. **Walls as numbers.** `resolveWalls` reads the level's moving-blocker walls from a flat numeric array cached per obstacle list, works on local `x, y` and writes the entity once. Same arithmetic, same order. The cache follows a replaced or grown list; the rect push-out is written once (obstacles and the safe zone share it). The determinism baseline, the stall guard and the compat probe are unchanged. → core tests: baseline; a test that a list grown after the first call is respected
2. **Secrets watchers.** `watchDizzy` / `turnedSince` allocate nothing per step and do not re-reduce the whole window; `updateSecrets` takes no slice of the event ring when nothing new was logged. Same secrets at the same steps. → `tests/core/` secrets tests
3. **An empty path does not re-run A* every step** (the review's B16), only if the determinism baseline stays unchanged; otherwise leave it and say so in BACKLOG.
4. **The Room** does not build its "before" text for `input`, `econAck`, `resultAck`, `foundAck` and `netdebug`: these are handled before it. → `npm run test:online`
5. **The device remembers its automatic tier.** On a touch device in Auto, a step-down in play is stored as a device-level field beside `quality` (added field, `SAVE_VERSION` stays 3, not part of the parents' code, import or export, like `quality`), and the next start begins at that tier with no stutter and no mid-play change. The higher tier is tried again after a number of starts or days (a `LOOK.QUALITY` number), so one hot day does not pin a good phone for ever. A choice by hand clears it. The "picture simplified" note keeps telling the truth. → `tests/quality.spec.js`, a save test
6. **Service worker**: a request found in the current cache is answered without listing the older caches; a miss still looks in them. → `tests/pwa.spec.js`
7. **Fades by time** (B17): tree, bush and roof fades take the same time at 15 and 60 fps. → a rendered or unit test
8. Paired numbers before / after (`npm run bench:core` or the review's paired script) are in the report and in `docs/architecture/look-art.md` "Performance" or `core-game.md`.

## Docs to update
`docs/architecture/core-game.md`, `look-art.md`, `saves.md` (the field), `specs/BACKLOG.md`, `CHANGELOG.md`.
