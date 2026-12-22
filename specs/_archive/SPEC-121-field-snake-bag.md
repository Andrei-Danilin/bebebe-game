# SPEC-121 — On the football field the snake hides in a sports bag

Status: done (merged by "Merge SPEC-121", see git log)
Complexity: S
Branch: SPEC-121-field-snake-bag
Decided by: Andrei, 2026-12-21. His words: "I do not like the haystack for the snake on the football field — let her hide in a sports bag". He generated both pictures (Gemini, the same paid plan as the other art) and approved them. Claude decided how the two pictures are cut and lined up.

## Description
In the field world the banana snake (SPEC-111, SPEC-118) hides in a green sports bag with a football on it, and the tip of her tail peeks out of the zipper. When Dad walks by she pops up out of the same bag. Nothing else about her changes.

## Context
- `art/60_snake_field_bag.webp` (hidden: the bag, the tail tip) and `art/61_snake_field_out.webp` (out: the snake in the same bag) are Andrei's PNGs, 1152×864 on a white background, kept as lossless WebP. The bag stands in the same place and has the same size in both.
- `scripts/assets.json`: `snake_field` came from sheet `57_snake.webp`, `snake_cover_field` from `59_snake_covers.webp`. Those two cells are skipped now (`null`); the two new pictures are one-picture `boxes` entries with `key: "paper"` (a white background, not the green of the sheets).
- The white paper inside the loops of the bag's handles is not connected to the picture's edge, so the paper key needs seeds there: a new `paperSeeds` option of `keyPaper` in `scripts/assets.js` (source px; every seed floods the enclosed paper it lies in).
- `src/client/three/snake3d.js` fits each picture whole into a square texture and stands it on its bottom edge, so two pictures with the same width and the same ground line do not jump when she pops out. No change to the code is needed.
- The code-drawn fallback mound of the field (`LOOK.SNAKE_LOOK.mound.field`) was hay yellow; it becomes a bag green.
- The haystack is named in comments (`snake3d.js`, `config.js`, `snake.js`) and in `docs/game-design.md` "Банановая змейка".

## Out of scope
- How she plays (`CFG.SNAKE`), the other five worlds' pictures, the comic `snake_tip`. No core change, no `COMPAT`.

## Acceptance criteria
1. **Two new sprites.** `npm run assets` makes `assets/snake_cover_field.webp` and `assets/snake_field.webp` from the two new pictures: one whole picture each, 256 px wide, transparent around the bag and inside the handle loops, no white speckles. The sprite budget stays within its limit. -> `tests/core` assets manifest test (the manifest and `sw.js` list are fresh) and a look by eye.
2. **They line up.** Both sprites span the same width and stand on the same ground line, so the bag does not move when the snake pops out. -> a look by eye on a rendered field level, hidden and out.
3. **No haystack left.** The field's hiding place is a sports bag in every comment and doc; the fallback mound is green. -> grep.
4. **Docs.** `game-design.md` (the field's hiding place), `look-art.md` (the two sources), a CHANGELOG line.

## Implementation steps
1. Convert the PNGs, change the manifest, add `paperSeeds`, run `npm run assets`, look at the sprites.
2. Texts and the fallback colour; `npm run docs:numbers`, `npm run precache`.
3. Render the field level hidden and out and compare. `npm run prepush`, push, the Tests run; tier S review; close.
