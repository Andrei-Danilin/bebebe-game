# SPEC-111 — The banana snake: she hides in the cover and scares Dad

Status: done (merged by "Merge SPEC-111", see git log)
Complexity: L (the core, the online snapshot and COMPAT, 3D, a card, art, audio: the security reviewer joins because of the protocol)
Branch: SPEC-111-banana-snake
Decided by: the kids and Andrei, 2026-12-19/20 — the idea, the yellow "banana snake", that she scares only Dad, that Dad scared is easy to hug, one snake in all worlds, the world covers, from level 5, the intro card and its comic, online too, the two sounds. Claude (marked "придумал Claude" in `game-design.md`) — every number of the mechanic (how far, how long, how often), where she may hide, the boss level 20 and the coin rain, how the fright looks.

## Description
From level 5 of every world a **yellow banana snake** lives in the level: she sits hidden in the world's cover (a bush in the Park, a haystack in the Field, a trash can in the City, a backpack in the School, the Beach's sand in sunglasses and a hat, a snowdrift in Winter in a scarf and a hat). When the Big One walks close to her she pops out and scares him — **only him**: the Little Ones and the bots walk past her, nothing happens to them. A scared Dad is startled for a while: he stands, jumps with his arms up, sees nobody and pushes nobody, so he is easy to hug from behind. Then she hides again and needs a pause. The first time a player starts a level 5 or later on this device, a card with a comic tells who she is.

## Goal
- One banana snake per level from level 5 to 20 of every world (the same place on every device for one level, never moved by the random stream of the game), the same on the online Room and on every client.
- Scared Dad = SPEC-022's blush state without a thrower (`blush > 0`, `blushBy = -1`): all of its rules apply (he stands, notices and pushes nobody, bots do not flee him, he can be hugged). When the fright ends he looks around (does not chase anyone).
- The snake's own card (once per device), her 3D, her two sounds, four languages, online with a `COMPAT` bump.

## Context
- The model is the hidden sticker (`src/core/finds.js`, SPEC-076): the spot is chosen from the READY level inside `noGameRng` with its own seeded stream, so the game's random draws and the generated levels do not change. `blush` (SPEC-022, `big.js`): Dad stands and is huggable while `blush > 0`; `blushBy` was the kid he chases afterwards.
- The "New here!" card (SPEC-042 / 048): `ui.tip`, `ui.tipPlay`, `progress.seen.trick_<world>`; the keys, the pad, OK, Back and the tap outside are the card's own (`input.js` `tip`). The snake's card is the same card with a pseudo world `"snake"`.
- Online: the Room compares `COMPAT.version`; the snapshot is encoded and decoded by `src/core/snapshot.js` only; the `sfx` events pass the Room's `KEEP` set.
- Art budget: `scripts/assets.json` `budget.totalKB` was 6000 (SPEC-110: 6079 KB total would not fit).

## Out of scope
- Tricks that hurt the Little Ones, snakes in the tutorial and the practice games, more than one snake, a snake a kid can catch or take, a Dad who is afraid of her for ever.
- A card when an online level starts (nobody sees the intro there: BACKLOG); the world story texts.

## Rules (decisions in `game-design.md`, "Банановая змейка")
1. **Who is scared:** only the Big One (kids' decision). The Little Ones and the bots are untouched; bots ignore her (no avoiding, no seeking).
2. **From level 5 to 20 of every world** (kids). One snake per level, none in levels 1–4, the tutorial and the practice games. The boss level 20 has her (Claude); the coin rain does not (Claude: nobody hugs there).
3. **Where (Claude):** a free cell the kids' path is far from (`SNAKE.minFromKids` steps), Dad can walk to, with at least `SNAKE.openMin` free neighbours, not on the spawn / exit / house zones, not next to the hidden sticker. Seeded by world, level and the level's seed.
4. **The scare (Claude):** when Dad is within `SNAKE.radius` cells and she is hidden and not on cooldown and Dad is awake (not kind-to-ice / inside / stunned / slipping / blushing) in a running level, she pops out for `SNAKE.out` s, Dad is scared for `SNAKE.scare` s, turns to her; she can scare at most `SNAKE.uses` times per level, then rests `SNAKE.cooldown` s after each pop. A hug ends the fright at once.
5. **The look:** a yellow snake (the kids' drawing, `art/57_snake.webp`, nine pictures: six used) in the world's cover; hidden = only the cover is drawn, out = the whole picture springs up and sinks back; without the picture a code-drawn mound and snake; Dad jumps with his arms up and sweat on his face while scared, 😱 over his head.
6. **The sounds:** `snake_pop` (the pop) and `dad_scared` (Dad's yelp, from Dad's place).
7. **The card (kids):** the first time a player starts a level 5 or later (any world, 1 or 2 players, Play on the level card or Next after a win), once per device (`progress.seen.snake`, a new save field; `SAVE_VERSION` stays 3); comic `art/58_snake_tip.webp`, the text "This is the banana snake! She lives in the bushes and scares Dad, and then he is easy to hug." (es, pt, ru below), one OK button; keyboard, touch, gamepad; Back / ✕ / outside leave it due again.
8. **Online (kids):** the Room has the same snake; the snapshot carries her and Dad's fright; the client draws her and the fright. `COMPAT.version` 4 → 5.

## Acceptance criteria
1. The numbers (`CFG.SNAKE`: `fromLevel` 5, `uses` 2, `radius` 2.5, `scare` 4, `out` 1.8, `cooldown` 10, `minFromKids` 6, `openMin` 3) exist; `game-design.md` names the kids' and Claude's parts; the numbers section is regenerated. → tests: `tests/core/snake.test.mjs` "the numbers", `npm run docs:numbers --check`
2. One snake on levels 5–20 of every world (boss level included), none on 1–4, none in practice and the coin rain; the same cell for the same level; the game's random stream and the level are exactly what they were without her. → tests: `tests/core/snake.test.mjs` "one snake, levels 5 to 20", "placed the same every time", "draws nothing from the game's rng"
3. She scares Dad when he comes near (state, `blush`, sound events, the "!"-pop text), never a Little One or a bot; a hug ends the fright; the fright ends in `look`; uses and the cooldown limit her; far or busy Dad: nothing. → tests: `tests/core/snake.test.mjs` "pops and scares Dad", "a hug ends the fright", "touches no kid", "uses and the cooldown", "far Dad: nothing", "a kiss blush still chases"
4. The Room's snapshot carries her (`snake`, optional) and Dad's fright (`sc`); the client decoder validates and clamps; the view game has her on the Room's cell. → tests: `tests/core/snake.test.mjs` "snapshot round trip and junk", `tests/online/snapshot.test.mjs` "the banana snake: …"
5. The tip card comes once per device before the first level 5+ level (Play and Next), is saved as `progress.seen.snake`, is not shown at level 4, and Back leaves it due. → tests: `tests/snake.spec.js` "the card comes once per device…", "Next into level 5…"
6. The card works with the keyboard, the gamepad and touch. → tests: `tests/snake.spec.js` "keyboard: …", "gamepad: …", "touch: …"
7. The card fits in four languages on desktop and 667×375 / 640×360 at the font scales, the comic is drawn (🐍 without it), the layout audit has the screen. → tests: `tests/snake.spec.js` "the snake card fits in every language (…)", "the card draws the comic…"; `tests/layout-audit.spec.js` (the line "tip card (the banana snake)" of `tests/audit-screens.js`)
8. 3D: hidden = cover, out = the snake, back under cover; none before level 5; code-drawn fallback without the picture; the pictures are listed for the lazy loader. → tests: `tests/snake.spec.js` "hiding she is the cover…", "without her picture…"; `tests/assets.spec.js`
9. Dad's fright is visible: `dadScared` while scared, off after; no chase meanwhile. → test: `tests/snake.spec.js` "a scared Dad…"
10. `window.__bb` exposes `snake`, `dadScared`, `snakeMeshes`, `openSnakeTip`, `snakeTipDue`. → test: `tests/modules.spec.js` "the __bb surface is unchanged"
11. Sounds `snake_pop` and `dad_scared` are in `audio/src/` + `SOURCES.md`, the manifest and `sw.js` (`npm run audio`); played by the `sfx` events. → tests: `tests/audio/manifest.test.mjs`, `tests/core/sfx-events.test.mjs`
12. Art: `57_snake.webp` → `snake_<world>` (six, sprite sheet), `58_snake_tip.webp` → `snake_tip` (800 px); the budget is raised 6000 → 6100 KB (the seven pictures are 84 KB; total 6079 KB). → test: `tests/assets.spec.js`
13. Every new text in en, es (voseo), pt (você), ru. → test: `tests/i18n.spec.js`
14. `COMPAT.version` 5, probe re-pinned, CHANGELOG "Online: older versions must update". → test: `tests/core/compat.test.mjs`
15. Review (one pass): `compat-probe` holds the snake's cell, the scared Dad and `decodeSnake`; a kiss at a scared Dad is no double kiss; a Dad a player moves is not scared. → tests: `tests/core/snake.test.mjs`, `tests/core/secrets.test.mjs`, `tests/core/compat.test.mjs`
16. The determinism baseline is re-recorded (two games change: the snake pops in them) with the reason; the Dad stall guard and the balance report run; the loss rate per world is in the final report. → `tests/core/determinism.test.mjs`, `npm run test:stall`, `reports/balance.md`

## Numbers and texts
| key | value |
|---|---|
| `CFG.SNAKE.fromLevel` | 5 (kids) |
| `uses` / `radius` / `scare` / `out` / `cooldown` | 2 / 2.5 cells / 4 s / 1.8 s / 10 s (Claude) |
| `minFromKids` / `openMin` | 6 steps / 3 free neighbours (Claude) |
| I18N `snakeTitle` | en "The banana snake!" · es "¡La víbora banana!" · pt "A cobra-banana!" · ru "Банановая змейка!" |
| I18N `snakeTip` | en "This is the banana snake! She lives in the bushes and scares Dad, and then he is easy to hug." · es "¡Esta es la víbora banana! Vive en los arbustos y asusta a Papá: así es fácil abrazarlo." · pt "Esta é a cobra-banana! Ela vive nos arbustos e assusta o Papai, e aí fica fácil abraçá-lo." · ru "Это банановая змейка! Она живёт в кустах и пугает папу — тогда его легко обнять." |
| I18N `scared` | en "Whoa!" · es "¡Uy, qué susto!" · pt "Que susto!" · ru "Ой!" |

## Docs to update
`game-design.md` (the snake section + numbers), `architecture.md` and `architecture/*` (modules, states, online snapshot, debug-bb, look-art), `docs/audio.md`, `CHANGELOG.md`, `specs/BACKLOG.md` (the online card; the old build that drops `seen.snake`).
