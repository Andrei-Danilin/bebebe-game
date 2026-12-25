# SPEC-128 — The banana is a picture everywhere; the first launch asks how to learn

Status: done (merged by "Merge SPEC-128", see git log)
Complexity: M
Branch: SPEC-128-banana-picture-learn-choice
Decided by: Andrei (2026-12-25: he likes the lesson's big drawn banana, the other bananas are not like it: "always a picture, and drawn right"; the start of the learning needs a choice of two: interactive, or text with pictures; after the text with pictures the interactive one is offered too); Claude — the sizes, the words, the look and the order of the choice (check with the kids).

## Description
Every banana on the ground is the drawn banana peel, big enough to be recognised at once, in the lesson and in every level. On the first launch, after the comic, a screen asks "How shall we learn?" with two big picture buttons: Play (the lesson) and Read (the 16 pictures with their words). After the pictures the game offers the lesson: "Now try it yourself?". At the end "You're ready!" and the map follow.

## Goal
A banana is recognised without a hint; a family picks the way of learning that fits the kid.

## Context
- The banana now: a small 3D mesh of a ring segment (`ITEM_PARTS.banana` in `src/client/three/sync.js`), hard to recognise on a phone. The picture is `item_banana`. Standing pictures in 3D exist: `quad` / `repaint` of `three/finds3d.js`, used by `snake3d.js`. The lesson draws the picture in 2D over its ring (`item` of `LOOK.LESSON_LOOK.steps`, `drawTarget` of `ui/lesson.js`).
- The first launch: language → comic → lesson → ready page → Park map (`openFirstTutorial`, `TUTORIAL_STEPS`, `src/client/tutorial.js`, `tutorial-data.js`; SPEC-126). How to play already holds both ways: Pictures (16 pages, each a picture with its words) and Practice (the lesson).

## Out of scope
The other pickups (boots, cloak, shield) and the worlds' own items stay 3D. No new drawn art. The How to play page, the 16 pictures and the lesson itself do not change. No core rule changes: where bananas lie, how near Dad slips.

## Acceptance criteria
1. Every banana of a game (local, lesson, online) is one standing quad with the picture `item_banana`, tilted to the camera, at least `LOOK.BANANA_LOOK.size` cells wide (about the size of the lesson's picture now), whole, upright, not mirrored or stretched, with its lower edge on the ground. No ring, no turning. It blinks before it goes, as today. → `tests/banana.spec.js`
2. Until the picture has loaded, or without it, the quad is painted by code (a simple yellow peel) and repainted when the picture comes. The old mesh parts are gone. → `tests/banana.spec.js`
3. All bananas share one texture and one geometry: each costs one draw call, and nothing is left behind after 50 bananas have come and gone. → `tests/banana.spec.js`
4. The lesson's second banana, the 2D picture over the ring, is gone; ring and arrow stay round the real one. → `tests/tutorial.spec.js`
5. First launch: language → comic → the choice. Play: the lesson → "You're ready!" → the Park map. Read: the 16 pages → the offer → its Yes: the lesson → "You're ready!" → the map; its No: "You're ready!" → the map. → `tests/tutorial.spec.js`
6. The choice has a title and two buttons of one size, each with a picture and its words: Play (first, highlighted) and Read; and Skip, which ends the learning as today. Touch, mouse, keys and pad work as on the other screens. → `tests/tutorial.spec.js`, `tests/audit-screens.js`
7. Read shows the 16 pages; "Back" on the first page returns to the choice, "Next" on the last opens the offer: a title and two buttons, Yes (first, highlighted) and Later. → `tests/tutorial.spec.js`, `tests/audit-screens.js`
8. Left before its end, the learning is offered once at the next launch as today; Yes opens the choice. Every old stop does the same. The save still writes the stop `game1`; `SAVE_VERSION` stays 3. → `tests/tutorial.spec.js`
9. How to play is unchanged: Pictures and Practice come back to it. → the present tests
10. Words in four languages; the screen fits 640×360, 667×375 and 1280×720. → `tests/i18n.spec.js`, the layout audit
11. The core does not change: determinism and `COMPAT.probe` do not move. → the present tests

## Implementation steps
1. The banana (AC 1–4), its own commit.
2. The choice (AC 5–10).
3. Screenshots, ru, phone 667×375 and desktop: a banana in Park, Beach and Winter levels and in the lesson; the choice; the first page of Read; the offer. Looked at.

## Numbers and texts
`LOOK.BANANA_LOOK`: size, tilt, lift, texture size.

| | en | es | pt | ru |
|---|---|---|---|---|
| title | How shall we learn? | ¿Cómo aprendemos? | Como vamos aprender? | Как будем учиться? |
| play | Play | Jugando | Jogando | Играя |
| read | With pictures | Con dibujos | Com figuras | По картинкам |
| offer | Now try it yourself? | ¿Ahora probás vos? | Agora quer tentar? | А теперь попробуем в игре? |
| yes / later | `tutorialResumeYes` / `tutorialResumeLater` (the present words) | | | |

## Docs to update
`game-design.md` (items: the banana; "Обучение": the order of the first launch), `architecture/client.md`, `look-art.md`, `saves.md` if it names the resume, `CHANGELOG.md`.
