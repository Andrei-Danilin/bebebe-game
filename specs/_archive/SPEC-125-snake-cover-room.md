# SPEC-125 — The snake's cover stands free

Status: done (merged by "Merge SPEC-125", see git log)
Complexity: S
Branch: SPEC-125-snake-cover-room
Decided by: Andrei, 2026-12-23, with a screenshot of the park bush on a hedge: "fix it so that the bush with the snake does not overlap other trees / bushes / parts of the landscape when it is placed". How the free place is found is Claude's.

## Description
The banana snake's hiding place (bush, sports bag, bin, backpack, sand, snowdrift) stands on open ground. It never lies over a hedge, a wall, a tree, a bush, the fence or another object of the level.

## Context
- `src/core/snake.js` `snakeSpot()` asks for one free cell with three open neighbours. The cover is drawn `LOOK.SNAKE_LOOK.size` = 2.6 cells wide (SPEC-118), so it reaches over the neighbour cells.
- Measured on master `4244fe0f`, 96 levels (5-20 of six worlds): 42 covers stand over a blocked neighbour. With the final rule's free ground (the eight cells around free and inside the map, no bush or tree crown under the picture) every level still has at least 4 places (Field 18), so no level loses her.

## Out of scope
Her size, pictures and behaviour (`CFG.SNAKE` radius, uses, times), the level generator, the hidden sticker's place.

## Acceptance criteria
1. **Free ground.** A cell is fit only when, besides today's conditions, the ground the cover takes is free: the eight cells around are inside the map and not blocked, and no bush, tree crown, decor, trick piece, world item (cupcake, launcher, puddle and the like, whatever stands from the start) or door apron touches the cover's footprint. The footprint is a number in `CFG.SNAKE`; a test ties it to `LOOK.SNAKE_LOOK.size`, so a bigger picture cannot come back over the landscape. → `tests/core/` test over all 96 levels: no overlap, a snake in every level from `fromLevel`
2. **Always a place.** If a level has no such cell, today's rule picks the place (she is never lost). → core test with a crowded level
3. **Same place for all.** Her place stays a pure function of the world and the level (own seeded stream), the same in the Room and in every client; the map, the items and the sticker do not move. → existing SPEC-111 tests
4. **Online.** An older client would draw her elsewhere than the Room has her: `COMPAT.version` goes up with the new probe, and the CHANGELOG says "Online: older versions must update" (CLAUDE.md "Online compatibility"). The determinism baseline is re-recorded on purpose if it moves; the diff shows only games with a snake.
5. **By eye.** Screenshots of one level of each world at 1280x720 and 667x375: the cover stands clear, also from the camera's angle (a hedge in front of it does not cut its foot).

## Docs to update
`docs/game-design.md` (where she hides), `docs/architecture/core-systems.md` if it describes the spot, `CHANGELOG.md`.
