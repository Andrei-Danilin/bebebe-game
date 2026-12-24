# SPEC-127 — A short picture tip at the first meeting

Status: done (merged by "Merge SPEC-127", see git log)
Complexity: M
Branch: SPEC-127-first-meeting-tips
Decided by: the kids (2026-12-24: less reading, learn by playing); Andrei (2026-12-24: agreed to the tips as the second part of the playable lesson); Claude — every word, number and drawing detail below (check with the kids).

## Description
The playable lesson (SPEC-126) teaches running, tiptoe, hugs, rescue, the banana and the kiss. The rest is taught where it is met: the first time a kid takes the speed boots, the cloak or the shield, plays with mittens on, or comes near a hidden sticker, a small plate with the thing's picture and a few words says what it does. The game does not stop. Each tip comes once per device.

## Goal
A kid who never opened "How to play" learns what each of the five things does at the moment he has it, without a page and without a pause.

## Context
- The game already says the thing's name in a flying word (`I18N` `items`), but not what it does. The 🩹 hint (`kitHint`, once per level) and the "New secret!" note (SPEC-077) already do this job for the rescue kit and the secrets: they stay as they are.
- The hint plate `hintPlate` (`src/client/ui/hud.js`, `ui/phone.js`), the timers in `hintTick` (`src/client/fx.js`), the "Found it!" plate (`src/client/finds.js`), the lesson's target `drawLessonTarget` (`src/client/ui/lesson.js`), pictures `artOr` / `drawArtFit`.
- Once per device: the booleans of `progress.seen` (`SEEN_IDS` in `src/story.js`; precedent: `snake`, SPEC-111).

## Out of scope
Tips for the worlds' own items and tricks (they have their cards), the snake (has a card), secrets (their fun is to find them), a new sound or new art, any change of the core, the rules or the online protocol.

## Acceptance criteria
1. The first time a player of this device has the boots, the cloak or the shield in a level, the plate with its picture and its words is up for `LOOK.TIP_LOOK.time` seconds; the second time, in the same level or after a reload, it is not. → `tests/tips.spec.js`
2. Mittens: the plate comes at the start of the first level a player begins with a mitten kind on, and says how many hearts a hug takes (2 or 3, from the glove's own number). → `tests/tips.spec.js`
3. Sticker: the first time a player is within `LOOK.TIP_LOOK.near` cells of the level's hidden sticker and no sticker was ever found on this device, the plate comes and the sticker has the lesson's ring and arrow while the plate is up. Once up, it goes only when the player is farther than `LOOK.TIP_LOOK.leave` cells, so it does not blink at the edge of the circle. → `tests/tips.spec.js`
4. One plate at a time, in the place of the "Dad heard you" plate. The order when several are due: the 🩹 hint and "Found it!" always win; a running "Dad heard you" plate is let finish; a tip waits for its place while its reason lasts (the boots still work, the kid is still near the sticker), and its plate goes down as soon as the reason ends. A tip counts as seen once it has been up for `LOOK.TIP_LOOK.read` seconds; one cut earlier, or never shown, is not marked as seen and comes at the next meeting. → `tests/tips.spec.js`
5. No tip in the lesson, for a bot's thing, or while the game is paused (its time stands still). → `tests/tips.spec.js`
6. Two players on one device: the tip comes for either of them, once per device. Online: a kid's own things only. → `tests/tips.spec.js`
7. `seen` gets `tip_boots`, `tip_cloak`, `tip_shield`, `tip_mittens`, `tip_find`: only added, `SAVE_VERSION` stays 3, an old save has none of them, a broken value counts as not seen, "Erase all data" brings them back. → `tests/tips.spec.js`, the save fixtures
8. The words are in four languages, at most 5 words each in ru and en, and fit 640×360, 667×375 and 1280×720 with wide fonts, clear of the buttons. The plate is in `tests/audit-screens.js` (one screen: the longest text). → `tests/tips.spec.js`, `tests/i18n.spec.js`
9. The core does not change: the determinism fixture and `COMPAT.probe` do not move. → the present tests

## Implementation steps
1. A client module `src/client/tips.js`: the table of tips (when it is due, words, picture), the state (which tip, seconds left), `seen`. AC 1, 2, 4–7, 9.
2. Drawing: the plate with a picture on desktop and phone, the ring at the sticker (share the lesson's drawing, no copy). AC 3, 8.
3. Screenshots of the five tips (phone 667×375 and desktop, ru), looked at.

## Numbers and texts
`LOOK.TIP_LOOK`: `time` 3.5 s, `read` 1.5 s (seen), `near` 4 cells, `leave` 6 cells, the picture's size.

| `tips` | en | es | pt | ru |
|---|---|---|---|---|
| boots | You run super fast! | ¡Corrés rapidísimo! | Você corre super-rápido! | Ты бегаешь быстрее всех! |
| cloak | Dad can't see you! | ¡Papá no te ve! | O Papai não vê você! | Папа тебя не видит! |
| shield | One push can't hurt you! | ¡Un empujón no te hace nada! | Um empurrão não te derruba! | Один толчок не страшен! |
| mittens (n) | A hug takes n hearts! | ¡Un abrazo saca n corazones! | Um abraço tira n corações! | Обнимашка забирает n сердечка! |
| find | A sticker! Grab it! | ¡Una figurita! ¡Agarrala! | Uma figurinha! Pegue! | Наклейка! Хватай её! |

(Use the word the game already uses for a sticker in es and pt if it is another one.)

## Docs to update
`game-design.md` (items, mittens, stickers: one line each, "придумал Claude — проверить с детьми"), `architecture.md` (module row), `architecture/client.md`, `saves.md`, `CHANGELOG.md`.
