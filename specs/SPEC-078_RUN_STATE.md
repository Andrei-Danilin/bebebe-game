# SPEC-078 run state

- Spec: `specs/SPEC-078-accessories.md` (tier M). Branch `SPEC-078-accessories` off 9da013d (the SPEC-077 merge). Worktree `C:/tmp/bebebe-063`, `PORT=8126`.
- Art: sheets 50 (kids) and 51 (Dad) in the main checkout's `art-inbox/`; accepted as drawn (cut the sprites as drawn, 3D parts match the pictures).
- Reviews: code + architect + simplicity + security (online outfit fields, server validation, save).
- Compat: the outfit fields `extra` / `dadExtra` are optional and additive → re-pin the probe, no `COMPAT.version` bump (same rule as SPEC-076/077); if the permission system blocks the compat.js edit, stop and ask Andrei.
- Seams from SPEC-077 review (BACKLOG): pure `secretsCount(p)` exists in `core/progress-rules.js`; do the album module + `PAGE_KIND` table and a pure `pageFull(p, w)` as part of step 1/4 (the grant `rewardsOwed(progress)` builds on it).
- Sprite budget: home decoded ≤ 25 MB (24.7 now): the 16 extra pictures are lazy (wardrobe / album / Book only).

## Plan
1. Core: `EXTRAS` / `DAD_EXTRAS` in `wardrobe.js`, `CFG.SECRET_REWARDS`, `pageFull`, `rewardsOwed(progress)`; save fields (`owned.extra`, `owned.dadExtra`, `outfits[p].extra`, `big.extra`), grant on load / merge, reset / erase (AC 1–2, 4, 10). Failing tests first.
2. 3D parts: kids in `characters.js`, Dad on all six looks with `LOOK.DAD_EXTRA` offsets; the previews sheet in `npm run shots` (AC 8, 11).
3. Wardrobe: the Extra rows, locked lines, 🎲, the Progress count (AC 6–7).
4. Art 50 / 51; album module + `PAGE_KIND`; the reward strips on the album and Book pages, "Try it on", the red dot (AC 3, 5).
5. Online: outfit fields + server validation; compat test; re-pin (AC 9).
6. Audit lines, i18n (four languages, fitting); docs + CHANGELOG at close (AC 11).

## Done
- CI gate fix (the apt step's real cause in the comments; shard job 20 → 26 min) + BACKLOG row for the apt cache.

## Next
- Step 1 brief.
