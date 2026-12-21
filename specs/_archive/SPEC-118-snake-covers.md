# SPEC-118 — The snake's hiding places get their own pictures, sharper

Status: done (merged by "Merge SPEC-118", see git log)
Complexity: S
Branch: SPEC-118-snake-covers
Decided by: Andrei, 2026-12-21 (the size and the minimap dot, ACs 7 and 8, the same day). His words: "the bush with the snake looks crooked and unclear"; "the tail is cut and the picture is small"; "59_snake_covers.webp — I like it, use them". He drew the picture with Gemini, the same paid plan as the other art. Claude decided the sizes and how the picture is cut.

## Description
While the banana snake hides (SPEC-111), the game draws her hiding place. Today that hiding place is the bottom part of her "popping out" picture (`snake_<world>`, cut at `LOOK.SNAKE_LOOK.cover[world]`). The cut shows a straight-edged piece of her neck, which looks like a chopped tail. The pictures are also small: `smallIcon`, 115×128, on a 128 px texture.

From now on:
- The hiding place is drawn **whole** from its own picture, `snake_cover_<world>`, cut from Andrei's new sheet `art/59_snake_covers.webp`.
  - The sheet holds six frames, one per world, in two rows of three: park bush, field haystack, city trash can, school backpack, beach sand mound, winter snowdrift.
  - Each frame shows only the tip of the snake's tail.
- The "popping out" picture stays as it is.
- Both pictures are made and drawn sharper: about 256 px on the long side, and the texture of both quads 256.
- `LOOK.SNAKE_LOOK.cover` (the cut fractions) is removed: nothing cuts a picture any more.
- Without the picture, the code-drawn mound stays as the fallback.

## Context
- `src/client/three/snake3d.js`:
  - `painter(world, full)` draws `snake_<world>` from the fraction `cover[world]` when not full;
  - `drawPicture(c, img, from)`;
  - `TEX = 128`;
  - `repaintWhenPictured` repaints when a lazy picture arrives.
- `scripts/assets.json`: the entry for `57_snake.webp` (`mode: "sheet"`, `size: "smallIcon"`, `names`). The sheet mode finds the regions on the green background (`node scripts/assets.js --debug art/59_snake_covers.webp` lists them).
- `src/client/art.js` has `snakeName(world)`. Add the cover's name the same way, with no second naming scheme.
- `npm run assets` writes `assets/`, `src/client/art-names.js`, `sw.js` and runs precache.
- `art/59_snake_covers.webp` is in the main checkout, untracked. Copy it into the branch and commit it (art sources are committed).
- `THIRD_PARTY_LICENSES.md` has the AI-art line. Check that it covers this picture (Gemini, paid plan); add it if the list names pictures one by one.
- Tests: `__bb.snakeMeshes()` (`cover`, `snake`, `picture`), and the SPEC-111 snake tests.

## Out of scope
- How the snake plays: `CFG.SNAKE`, where she hides, when she pops out. No core change, no `COMPAT`.
- The tip comic `58_snake_tip.webp`.

## Acceptance criteria
1. **Six cover sprites.** `npm run assets` makes `assets/snake_cover_<world>.webp` for the six worlds from `art/59_snake_covers.webp`, each trimmed to its object (tail tip included), about 256 px on the long side. They are listed in `art-names.js` and `sw.js`. → `tests/core/` or the assets test that checks the manifest.
2. **The cover is drawn whole.**
   - While hidden, the cover quad paints `snake_cover_<world>` whole.
   - When she is out, the snake quad paints `snake_<world>` whole.
   - `LOOK.SNAKE_LOOK.cover` is gone.
   - → test: the snake 3D test checks which picture each quad paints, through a probe on `__bb` if needed (add it to the `bb-keys` fixture).
3. **Sharper.** The snake textures are 256 px (a `LOOK` number, not a magic one). The snake sprites are made bigger than `smallIcon`; use the closest existing size class or add one in `scripts/assets.json` sizes. → test.
4. **Fallback.** Without the pictures (art not loaded) the code-drawn mound and snake are drawn as before. When the pictures arrive, both quads repaint. → the existing test, updated.
5. **Budget.** The sprite budget printed by `npm run assets` stays within its limit. Say in the report how many KB the new sprites add.
6. **Docs.** `docs/architecture/look-art.md` (the snake's art), `game-design.md` (the big hiding place and the minimap dot), a CHANGELOG line. Credit Andrei's picture where the art list is kept.
7. **Bigger.** Andrei, 2026-12-21: "she should be bigger, stand out, so the kids can lead Dad to her on purpose". `LOOK.SNAKE_LOOK.size` goes from 1.7 to 2.6 cells (checked by eye on a rendered page at 1280×720 and 667×375, between 2.2 and 2.6: the cover reads clearly and does not hide a Little One next to it or the Big One). `CFG.SNAKE` stays: gameplay is unchanged. -> test: `LOOK` numbers.
8. **On the minimap.** The snake's place shows as its own marker (`snake`): a yellow dot with a green ring, larger than an item dot (`LOOK.MINIMAP_LOOK.dots.snake`, `snakeFill`, `snakeRing`), drawn only while the level has a snake (`G.snake`). -> test: phone 667×375, level 4 none, level 5 one dot at her place.

## Implementation steps
1. Copy the art. Add the `scripts/assets.json` entry: `"src": "59_snake_covers.webp"`, mode sheet, `names` in sheet order `snake_cover_park, snake_cover_field, snake_cover_city, snake_cover_school, snake_cover_beach, snake_cover_winter`. Raise the size of the `57_snake.webp` entry too.
2. Write the failing tests, then the code in `snake3d.js` / `art.js` / `look.js`.
3. Run `npm run assets` and `npm run precache`, look at the six sprites by eye, then `npm run prepush`, push, and the Tests run.
4. Reviews: tier S. Then close.
