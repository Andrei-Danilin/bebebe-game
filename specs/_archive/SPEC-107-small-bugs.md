# SPEC-107 — Small bug fixes from the whole-code review

Status: done (merged by "Merge SPEC-107", see git log)
Complexity: M
Branch: SPEC-107-small-bugs
Decided by: Andrei (2026-12-19: the order of the Fable review's fix specs — small bugs first). Claude chose each fix inside the review's suggestion. No kids' rule changes, no number of the game changes, no wire change (`COMPAT` and `PROTOCOL` stay).

## Description
Fifteen small faults of `docs/reviews/2026-12-fable.md` are fixed. What a player can meet: the win screen does not skip itself when a kid is still pressing Space or Enter for kisses as the last heart goes; the menu music comes back after a file error; Winter footprints are drawn once, also on a slow connection; a pad that sleeps unused does not pause a level played on the keyboard; turning a phone while a room code is typed no longer joins the room; "Erase all data" tells the grown-up when the device kept the save.

## Goal
Each finding below is either fixed with a test that fails without the fix, or recorded as not real any more.

## Context
- B2, B5, B6, S1 (online round, crown, lost economy events), P1–P5 and P7–P12 (phone frame time) belong to the next two fix specs and are not touched. B7–B10, B16 and the other LOW findings stay in the review.
- A finding that would change a kids' rule or the online wire format is not fixed here; none of the fifteen does.
- SPEC-106 already guards `onMessage` of `online/net.js` against a line that is no object (S10): a regression test only.

## Out of scope
The findings named under Context. A new look for the win screen. Any change of `COMPAT`.

## Acceptance criteria
1. **B1** `app-update.js` `flushed()` treats `settled()` answering `false` as "not written" (no bundle switch, no Play install). `savesSettled()` waits for every write of the flush (a native bridge answers in any order) and answers `false` when one was not stored or the main key is left unstored. → tests: `tests/core/app-update.test.mjs` "Update now never switches when the saves are not safely written…" (a write answering `false`) and "Play: a save write that answered false…"; `tests/saves.spec.js` "savesSettled waits for every write…".
2. **B3** The win screen takes no Space, Enter, NumpadEnter or Q for `LOOK.WIN_KEY_GUARD_MS` after it opens; a tap and the pad work at once. → test: `tests/input-safety.spec.js` "the win screen takes no Space, Enter or Q…". The tests that press a key on a win screen wait for the guard (`winKeysOpen`, `tests/helpers.js`).
3. **B4** `music.js` `disposeTrack` clears `current` when it disposes the current track, so a theme that failed after it played starts again when its file is back. → test: `tests/music-resilience.spec.js` "a theme whose element fails after it played is started again…".
4. **P6** A snapshot's trick is decoded when the snapshot arrives (`online/play.js` `onSnapshot`), and `decodeTrick` adds a print the trail already has once only: prints are neither doubled by a frame that draws the same snapshot nor lost by a frame that skips one. → test: `tests/online/snapshot.test.mjs` "Winter's footprints: a snapshot decoded again…".
5. **S5** `eraseAll()` reads the save key back from every store and answers `false` when a store kept it; the grown-ups screen then shows the question again with a line on top ("Erasing did not work…", four languages) and does not reload. → test: `tests/grownups.spec.js` "erase all data: a store that keeps the save says so…".
6. **B11** The system Back (browser and app) does nothing while a screen change waits for its pictures, as Escape and the pad do. → test: `tests/back.spec.js` "a system Back while a screen waits for its picture does nothing…".
7. **B12** A key or pad press on a screen with a ring does nothing while the drawn buttons belong to an older screen (the check taps have). → test: `tests/input-safety.spec.js` "a second key press in the frame that changed the screen…".
8. **B13** `toMap` and `toHome` forget the tutorial and its practice game. → test: `tests/tutorial.spec.js` "Home or Map from a practice game forgets the tutorial…".
9. **B14** A pad that was not used in this level (no button, no stick) pauses nothing when it is lost. → test: `tests/input-safety.spec.js` "a pad nobody used in this level pauses nothing…" (and the 2-player pad test now plays with the pad first).
10. **B15** A width change on a phone closes the room-code field without joining. → test: `tests/online.spec.js` "turning a phone with a full room code typed closes the field without joining…".
11. **S7** The Room's socket attachment holds no session token. → test: `tests/online/protocol.test.mjs` "the Room puts no session token in a socket's attachment".
12. **S8** `manifestVerdict` answers "needsNative" when the app's version code is no number (`!(minNative <= versionCode)`). → test: `tests/core/app-manifest.test.mjs` "manifestVerdict: minNative above the app…".
13. **S10** Not real any more (SPEC-106 added the guard): a line from the Room that is no object is nothing. → regression test: `tests/online.spec.js` "a line from the Room that is no object…".
14. **S12** The comment of `main.js` says a dead plugin means playing from memory. No test (a comment).
15. **BACKLOG (SPEC-106 review)** `createRoom` of `online/net.js` accepts only a code that `validCode` accepts. → test: `tests/online.spec.js` "a created room whose code is no real code…".
16. Docs: CHANGELOG line, the BACKLOG rows of the fixed findings removed, `docs/architecture/` only if a structure changed.

## Implementation steps
Spec commit; each AC: failing test first, then the fix; `npm run precache`, `npm run shards`, `npm run prepush`, push, watch the quick run, close (full run).

## Numbers and texts
| key | value | en |
|---|---|---|
| `LOOK.WIN_KEY_GUARD_MS` | 600 | |
| `I18N.eraseFailed` | | Erasing did not work: this device kept some data. Try again? |

(es, pt, ru in `src/i18n.js`.)

## Docs to update
`CHANGELOG.md`, `specs/BACKLOG.md`.
