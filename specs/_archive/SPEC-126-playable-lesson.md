# SPEC-126 — A playable lesson instead of the tutorial pages

Status: done (merged by "Merge SPEC-126", see git log)
Complexity: L
Branch: SPEC-126-playable-lesson
Decided by: the kids (2026-12-24: the tutorial is too much reading, they want an interactive one); Andrei (2026-12-24: one playable lesson of 7 steps instead of the pages); Claude — every number, word and drawing detail below (check with the kids).

## Description
On the first launch, after the comic, the kid stands on a meadow at once. The lesson asks for one action at a time: a glowing target, a picture of the control to use (a finger on the stick or button, a key, a pad button) and two or three words. The next step starts when the action worked. It cannot be lost, and it can be skipped.

## Goal
A new player reaches the first movement with no tutorial page before it, and learns run, tiptoe, hug, rescue, banana and kiss by doing them. The 18 pages leave the first launch; the 16 pictures stay under How to play → Pictures.

## Context
- Today: `FIRST_STEPS` = intro card, a, game1, b, c, d, game2, ready (`src/client/tutorial-data.js`); the step machine `src/client/tutorial.js`; the practice games `src/core/practice.js` (map, script, hints `G.tut`), the branches on `G.tutorialGame` in `big.js`, `bots.js`, `rules.js`, `hearing.js`, `events.js`, `difficulty.js`; numbers `CFG.TUTORIAL`, `CFG.TUTORIAL_LOOK`.
- The hint plate: `hintPlate` in `ui/hud.js`, used by `hud.js` and `ui/phone.js`. World → screen: `toScreen` of `three/camera.js`. Off-screen arrows: `drawEdgeArrows` of `ui/minimap.js`.
- `docs/game-design.md` "Обучение", `docs/architecture/client.md` (tutorial), `core-game.md`.

## Out of scope
- First-meeting tips for boots, cloak, shield, rescue kit, mittens, stickers and secrets in real levels: SPEC-127, right after this one.
- Real levels, balance, online, the comic "How it began", the content of the Pictures pages, new drawn art, voice.

## The lesson
One local game: one player, one bot, the fixed practice map, `practice: 1`. `G.tut.step` is 1…7.

| # | Step | What happens | Done when |
|---|---|---|---|
| 1 | run | Dad stands far away with his back turned and notices nothing. A target glows on the meadow | the player is on the target |
| 2 | sneak | Dad stands with his back to the player, the target is the spot behind him. Running close makes him turn round (he always hears); he looks, does not push, and turns back. After `hearMax` turns he hears no more | the player is behind Dad and near (`nearCells`) after walking there on tiptoe (his last walk; he may stand now), or in any way there once Dad has used up his `hearMax` turns, or has hugged him |
| 3 | hug | Dad still stands; the target is his back | the player's first hug (step 2 and 3 may end together) |
| 4 | rescue | Dad turns to the bot, the bot runs at him and is pushed (today's script). Then Dad stands and pushes nobody. The target is the friend | the bot is up again after having fallen. If the step runs out, the bot stands up |
| 5 | banana | Dad walks and chases (slow, as today's practice). At least one banana always lies on the meadow, never inside Dad's house, no other item. The target is the nearest banana | Dad slips while he chases the player, or searches after such a chase |
| 6 | kiss | Dad (taken out of his house, if he is in it) stands facing the player and pushes nobody. The practice stock never runs out in this step. The target is Dad | the player threw a kiss that hit |
| 7 | alone | Dad has exactly `soloHearts` hearts; he is slow and rests twice as long after a push; items as in today's practice 2; the bot is a normal bot. No target, no control picture | Dad's last heart is gone → practiceWin |

- Hearts before step 7 never fall below `soloHearts`, so Dad cannot be won early and the bar never goes up.
- In steps 1–6 the bot does not hug Dad. Both down → both stand up after `bothDownStand` (as today). A fallen kid's timer does not run (as today).
- A step 1–6 that lasts `stepMax` seconds moves on by itself: nobody gets stuck.
- The lesson leaves no trace but `seen.tutorial` (coins, stars, stock, levels: as today).

## Acceptance criteria
1. First launch: language → comic → the lesson at step 1, with no page between; then the one "You're ready!" page → the Park map. → `tests/tutorial.spec.js`
2. Core, in Node: each step starts and ends as the table says, in order, and the game ends with `practiceWin`; one test per step. → `tests/core/practice.test.mjs`
3. In step 2 a run near Dad turns him round without a push, tiptoe does not; after `hearMax` turns he hears no more. → core
4. Hearts never fall below `soloHearts` before step 7 (hugs, kisses), and are `soloHearts` when it starts. → core
5. `stepMax` moves every step 1–6 on; an idle player reaches step 7. → core
6. Both down stand up in every step; the lesson cannot be lost. → core
7. The hint shows at most 3 words (`tut.steps`), in four languages, and fits 640×360, 667×375 and 1280×720 with wide fonts, clear of the buttons. → `tests/tutorial.spec.js`, `tests/i18n.spec.js`
8. The control cue follows the device in use: touch — a finger over the real stick zone / 👣 / 💋 button; keyboard — drawn key caps; gamepad — the stick / pad button. Steps 1–3 and 6 have one; it is hidden while the kid does that action. → `tests/tutorial.spec.js`
9. The target is a pulsing ring with a bouncing arrow over it; off screen or under a button, an arrow at the edge points to it. → `tests/tutorial.spec.js`
10. A finished step 1–6 gives a short "Super!" pop with a sound and a burst (existing effects). → core (events)
11. Skip (corner, pause, Q, pad B) and Try again (restarts the lesson) work in the lesson; Home, Map and the Oops card forget it, as today. → `tests/tutorial.spec.js`
12. A lesson left before its end is offered once at the next launch, as today; Yes starts the lesson from its beginning. A save with any old stop (`intro`, `a`, `game1`, `b`, `c`, `d`, `game2`) does the same. The new build writes the stop `game1`, so an older build still understands the save. `SAVE_VERSION` stays 3. → `tests/tutorial.spec.js`
13. How to play → Practice runs the lesson and comes back to How to play; Pictures still shows the 16 pages. → `tests/tutorial.spec.js`
14. The replaced parts are gone: the How to play card scene and `howto_card` (sprite and manifest entry; the source in `art/` stays), the sheet steps of the tutorial, practice 2 and its hints, texts and `CFG` keys no longer read. → `npm run quality`, `tests/modules.spec.js`
15. Real levels and online are unchanged: every non-practice game of the determinism fixture is identical, and `COMPAT.probe` does not move. → `tests/core/determinism.test.mjs`, `compat.test.mjs`
16. `scripts/live-smoke.js` starts the lesson as its practice level.

## Implementation steps
1. Core: the lesson in `practice.js`, a table of steps with small functions; the branches in the other core modules read what the step says (Dad stands / listens / pushes, the bot hugs, items) and not step numbers. AC 2–6, 10, 15.
2. Client flow: the step list (lesson, ready), first launch, practice, resume, restart, removals. AC 1, 11–14, 16.
3. Client look: the hint, the target, the control cue on touch, keyboard and gamepad. AC 7–9. The steps whose layout differs (1, 2, 6: the move, tiptoe and kiss cues) go into `tests/audit-screens.js`; every step's hint is checked by `tests/tutorial.spec.js`.
4. Screenshots of every step (phone 667×375 and desktop, ru), looked at.

## Numbers and texts
`CFG.TUTORIAL`: `soloHearts` 3, `hearts` 6, `hearMax` 3, `stepMax` 45 s, `markR` 0.8 cells; `speedMult` 0.6, `pushCooldownMult` 2, `itemEvery` 3, `itemMax` 6, `bananaShare` 0.4, `bananaMin` 2, `bothDownStand` 3, `nearCells` 1.5 as today. Places of targets, Dad and kids: `CFG.TUTORIAL_LOOK`.

| `tut.steps` | en | es | pt | ru |
|---|---|---|---|---|
| 1 | Run! | ¡Corré! | Corra! | Беги! |
| 2 | Tiptoe… | En puntitas… | Na ponta dos pés… | На цыпочках… |
| 3 | Hug Dad! | ¡Abrazá a Papá! | Abrace o Papai! | Обними папу! |
| 4 | Help your friend! | ¡Ayudá a tu amigo! | Ajude seu amigo! | Помоги другу! |
| 5 | Lure him! | ¡Atraelo! | Atraia ele! | Замани папу! |
| 6 | Blow a kiss! | ¡Mandá un beso! | Mande um beijo! | Пошли поцелуй! |
| 7 | Your turn! | ¡Te toca! | Sua vez! | Теперь сам! |
| done | Super! | ¡Genial! | Muito bem! | Супер! |

(AC 7 counts words by spaces; pt step 2 is four and is allowed.)

## Docs to update
`game-design.md` "Обучение" (and the lines on hearing and kisses that name practice 1 and 2), `architecture/client.md`, `core-game.md`, `look-art.md`, `saves.md`, `README.md` if it names the tutorial, `CHANGELOG.md`, `BACKLOG.md` (close the rows this replaces).
