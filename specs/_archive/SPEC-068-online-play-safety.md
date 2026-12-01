# SPEC-068 — Online play cannot be broken from the kid's side: pad loss, error card, a missed round, a dropped kid's gear

Status: done (merged by "Merge SPEC-068", see git log)
Complexity: M
Branch: SPEC-068-online-play-safety
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** rows 2.1, 2.2, 5.3, 5.4, 5.5, 5.7, 5.8 of `docs/reviews/2026-12-prerelease.md` (H3, H4, H9).
- **Andrei (2026-11-30):** the order of the follow-up specs (fourth).
- Rules of writing: `docs/process/simple-code.md`. No new scattered `ui.onlineResult` checks: `docs/reviews/2026-12-simplify.md` S-CL1 (one `endActions` table) follows this spec.

## Description
Four ways a kid gets stuck in an online room, and one way he loses what he bought. (1) A gamepad that falls asleep during an online level opens the single-player pause menu over it: the room goes on, the kid's input stops, and Map/Home/Play later start a frozen local level. (2) Any caught error opens the "Oops" card with "Restart level", which builds a local game over the online one, with the same result. (3) A kid who comes back after a missed round sees a win screen whose buttons do nothing, or "playing…" for a whole round he is not in. (4) A phone that loses its connection silently (Wi-Fi to mobile data) stays "connected" for minutes while its hero stands and is pushed. And (5): a kid whose phone drops for two seconds just as the owner presses Start plays the whole level with no kisses, no kit and no glove, and the room then remembers zeros.

## Goal
- In an online level the kid can only do the online things: pause means "Leave the room?"; the Oops card never starts a local game; every result screen has working buttons.
- A silent connection is noticed in about 3 seconds, and the kid reconnects.
- A kid keeps his gear through a short drop at Start.
- A failure while a level is settled cannot leave the room stuck in "play".

## Context
- `src/client/input.js:159` `padLost` calls `setMode("pause")` directly; `pauseGame` (`flow.js:456`) and `lifecycle.js:22` have the online branch and the `!ui.onlinePlay` guard. `toMap` / `toHome` (`flow.js:424/436`) check only `ui.onlineResult`.
- `src/client/errors.js:109-113` `openOops` pauses and offers `retryLevel` → `startGame(G.players)`.
- `src/client/online/play.js:137-143,164-165` `showResult` never sets `ui.onlineDone` (only `startOnlinePlay` does, `backToRoom` clears it). `:95,154` and `net.js:32`: `net.awaitLobby` is a boolean; the Room sends the lobby `roomState` before the result (`room.js:529-530`).
- `net.js:178,201-221`: the client pings every 4 s and never acts on silence; the Room never drops a silent socket.
- `online/src/room.js:282` and `sim.js:15,37-42`: `makeGame` builds an away slot as a bot (no gear); `helloNow` passes `gear: !rejoined`; `gearBack` (defined `sim.js:37-42`, called at `room.js:517`; the `setGear` case is `room.js:376-381`) writes the game's zeros back over the slot's gear. `room.js:493,466,512-531`: `endPlay` sets `this.game = null` before code that can throw.
- `tests/input-safety.spec.js:163` checks pad loss only in a local two-player game; `tests/online*.spec.js` have no pad-loss or Oops case.

## Out of scope
- Rate limits, idle-level end, the cost limits (SPEC-072); validation of snapshots (BACKLOG); the `endActions` table (simplify S-CL1).
- A grace period before a level with no connected kid ends (review 5.14, report only).

## Acceptance criteria
1. **Pad loss in an online level** does not change the mode: `__bb.mode` stays `"play"`, no local pause menu opens; the kid gets the same "Leave the room?" question as the pause key (the online branch of `pauseGame`). → test: `tests/online.spec.js` "a lost gamepad in an online level asks to leave the room, never opens the local pause" (`window.__pads` dropped).
2. **The Oops card in an online level** does not pause and has no "Restart level"; it offers "Continue" and "Home", and "Home" goes through `ui.onlineBack` ("Leave the room?"). Outside online play the card is unchanged. → test: `tests/online.spec.js` "an error during an online level shows Oops without Restart" (`__bb.reportError(new Error())`); `tests/errors.spec.js` stays green.
3. **No local game is built over an online one.** `toMap`, `toHome` and `startGame` refuse (and route through `ui.onlineBack`) while `ui.onlinePlay` is true. → test: `tests/online.spec.js` "Map, Home and Play do nothing local during an online level".
4. **Every online result screen has working buttons.** `showResult` sets `ui.onlineDone` to `backToRoom` when it is empty. A late result in phase "lobby" with no level seen this session: "Back to room", Esc, B, Enter and the shop's return all work. → test: `tests/online.spec.js` "a late result opens a win screen whose Back to room works" (mock room, first room of the session, and after one round).
5. **A missed round does not freeze the kid.** `net.awaitLobby` holds the round number it waits to leave; `onlineTick` waits only while `net.state.round` equals it and the phase is "play". A hidden tab that misses round 1's end and sees round 2 start can join round 2. → test: `tests/online.spec.js` "a tab that missed a round joins the next one".
6. **A silent connection is noticed.** In a level, no message (a pong or a snapshot) for `CFG.ONLINE.LIVE_MS` (3 000 ms) closes the socket and goes through `closed()` to the normal reconnect (the token is kept; the slot's `REJOIN_TIME` applies); in the lobby the limit is three ping periods. → test: `tests/online.spec.js` "a socket that goes silent is closed and reconnected after about 3 s" (a mock socket that stops answering; `step`-driven time).
7. **A kid away at Start keeps his gear.** `makeGame` gives every **human** slot his gear (kisses, kits, glove), away or not (bots never spend: `throwKiss`, `useRescueKit` and `gloveOf` check `kind === "player"`). When he rejoins, the stock is there and `gearBack` writes the counts left, not zeros. → test: `tests/online/gear.test.mjs` "away at Start, back at once: stock present and kept after the level" (a Room test).
8. **A failure while settling cannot wedge the room.** `endPlay` runs `leavePlay`, `touch` and `changed()` in `try/finally`, whatever `gearBack`, `sendSnapshots` or `settle` throw; the failure is logged by name (`settle_failed`, a number only) and no results are sent for that level. → test: `tests/online/play.test.mjs` "a throw while settling returns the room to the lobby" (a test seam makes `resultsOf` throw once; then a second level starts).
9. **No behaviour change for a normal level.** The online suite stays green: `npm run test:online`, `tests/online.spec.js`, `tests/online-feel.spec.js`.

## Implementation steps
1. Failing tests for AC 1–8 (the client ones with the mock room, the Room ones in Node).
2. Client: `padLost` and `openOops` take the online branch; the `toMap`/`toHome`/`startGame` guard; `showResult` sets `onlineDone`; `awaitLobby` by round; the liveness check in `onlineTick` (the number in CFG).
3. Room: gear for every human in `makeGame`; `endPlay` try/finally.
4. Docs, CHANGELOG, `npm run precache`, `npm run docs:numbers`.
5. The Room code changes, so the release train deploys the server (`release-scope` decides; staging then production smoke). No `COMPAT` bump: no message or snapshot shape changes.

## Numbers and texts
| CFG / I18N key | value | note |
|---|---|---|
| `CFG.ONLINE.LIVE_MS` | 3000 | silence in a level before the client reconnects |

No new texts: the pause question, the Oops card's "Continue" and "Home" and "Back to room" already exist in en, es, pt, ru.

## Docs to update
`docs/architecture.md` "Online rooms" (pause paths, liveness, the gear rule of away slots); `docs/game-design.md` "Онлайн" if it names the gear of a dropped kid; `CHANGELOG.md`: "Online: a lost gamepad, an error card, a missed round or a dropped phone can no longer leave a kid stuck, and a short drop at the start keeps his kisses."
