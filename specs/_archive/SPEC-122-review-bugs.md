# SPEC-122 — Bugs of the second Fable review

Status: done (merged by "Merge SPEC-122", see git log)
Complexity: M
Branch: SPEC-122-review-bugs
Decided by: Andrei (2026-12-23): run the fixes of the second whole-code review; and "yes, we wait 60 seconds": an online level whose last connected kid drops waits for him (AC 6). The technical shape is Claude's. No kids' rule changes.

## Description
Online, the kids see the same marks over Dad as in a normal game, every player sees his own name in a readable colour, and a short loss of connection no longer ends the level of a kid who plays alone. After a win or a loss a finger that was still on the stick cannot skip the screen with the stars. A few small bugs go too.

## Goal
Findings 1-6 and the low-risk LOW rows of `docs/reviews/2026-12-fable-2.md` are fixed, each with a test that fails without the fix.

## Context
`docs/reviews/2026-12-fable-2.md` holds every finding with its trace. Reference: `docs/architecture/online.md`, `client.md`, `states.md`.

## Out of scope
- Speed (SPEC-123) and code cleanup (SPEC-124).
- The review's rows that go to BACKLOG: the hug pose at the map's edge, the cone while Dad lies on a banana, a room whose creator never arrives, smaller app updates.
- No new rule, number of the balance or level. The determinism baseline must stay green without re-recording.

## Acceptance criteria
1. **Dad's marks online.** The snapshot carries what the marks and the calm cone read (`noPush`, `watch`, `cake`, `noise`, `hearTurnT`, `hearLook`), as optional fields left out at 0; the client reads a missing one as 0. For each state (rest after a push, watching the plane, walking to a cupcake, hears a runner, turned at a noise) `bigMark()` and `bigCalm()` of the client's view game equal the Room's. Strictly additive: `COMPAT.probe` is re-pinned with no version bump, the reason in the commit message. An old snapshot without the fields still decodes. → `tests/online/snapshot.test.mjs`
2. **The end screens' guard covers touch and pad.** For `LOOK.WIN_KEY_GUARD_MS` after the win or lose screen opens, a tap or click on its buttons and the pad's A / Start / B do nothing, as the keys already do; after it they work. One predicate for all three inputs. The online end screens too. → `tests/input-safety.spec.js`
3. **A readable own colour online.** In every slot of an online level the hero's name tag, rest timer and ground ring have player 1's colour (this device has one player); in a local two-player game P1 and P2 keep blue and green. One helper gives the colour. → `tests/online.spec.js` (slots 2 and 3, index from 0) and an existing two-player test
4. **A kid is paid only for what he did.** In an online result a kid's hugs, rescues, last hug, coins and medals count only actions made by him while he played in that slot: not the bot's before he joined, not the bot's while he was away, not another kid's who had the slot earlier. A bot's slot still takes part in the contest with its own counts. A local game's result is unchanged. If the compat probe moves, follow CLAUDE.md "Online compatibility" (bump only if an older client would settle or read a result differently). → `tests/online/result.test.mjs`, a core test
5. **No ghost slot.** A socket the Room closes itself (flood, too big, a bad second hello) goes through the same path as a dropped one: the slot becomes away at once, a bot plays it, `connected` is false, the crown and `REJOIN_TIME` work as for any drop. `replaced`, `removed` and `roomClosed` stay as they are. A closed socket's later messages are still ignored, after hibernation too. → `tests/online/robust.test.mjs`
6. **The level waits for its last kid.** When the last connected kid drops (not: leaves) during a level, the level is not ended: it stands still (no steps, no rests, no timers of the game) until a kid of the room is back within his `REJOIN_TIME` (60 s), and then goes on from where it stood, with the same `round`, hearts, hugs, stock and coins. When the last waiting slot is freed with nobody connected, the level ends without results, as today. The same when the last connected kid leaves while another one's slot still waits. The wait is not paid for with a burst of steps at the return. The Room must not lose the game to hibernation during the wait (keep its timer alive; an eviction ends the level as today). The client comes back into the running level by its normal rejoin. → `tests/online/robust.test.mjs` (short `TEST_REJOIN_TIME`), a client test if the rejoin path changes
7. **Small client bugs**, each with a test:
   a. leaving the code entry of a room by any Back removes the DOM code field and joins nothing;
   b. with a full code typed, a tap on a button of that screen (Back) does that button's action and does not join; a tap beside every button keeps today's behaviour; the wardrobe's name field still saves on a tap beside it;
   c. `resultAck` is sent only after the result was applied; a result applied before is still acknowledged and never paid twice;
   d. a result without a reward shows the lose screen with "No coins this time" and does not throw;
   e. the mini-map draws whatever its canvas size is (300x150 too);
   f. Next into the first level 5, then Back from the snake's card, leads to the map the way every other exit does (the unlock sound now, not later);
   g. while a downloaded store update waits and the save cannot be written, the write is retried every few seconds (a number in `LOOK` or `CFG`), not every frame;
   h. leaving a practice through the Oops card keeps the world the kid was in;
   i. the ice-cream truck's turn is eased by time, not by frame.
8. **Small core and server bugs**, each with a test:
   a. a star coin (or a spent kiss or kit) of the tick in which the kid's line dropped is in his economy queue when he is back;
   b. a kiss or kit press in an input entry shed from a full queue fires with the next kept entry;
   c. a rest counts as a player's rest by who fell, not by who holds the slot when the time runs out;
   d. the autopilot reads the kid's own kisses (`invOf(l)`).
9. **Nothing else moved.** Determinism baseline, stall guard and layout audit green; `SAVE_VERSION` 3; no new string unless an AC needs one.

## Implementation steps
1. AC 1, 4, 8 (core, snapshot, sim) test first; compat probe.
2. AC 5, 6 (Room).
3. AC 2, 3, 7 (client).
4. Docs and BACKLOG.

## Docs to update
`docs/architecture/online.md` (snapshot fields, the waiting level, the Room's own closes), `states.md` / `client.md` if a state or input rule is described there, `docs/server-capacity.md` if it says a level ends with the last drop, the threat model if AC 5 or 6 changes a row, `specs/BACKLOG.md`, `CHANGELOG.md`.
