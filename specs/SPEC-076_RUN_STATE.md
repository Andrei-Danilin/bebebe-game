# SPEC-076 run state

- Spec: `specs/SPEC-076-finds-album.md` (tier L). Branch `SPEC-076-finds-album` off master 3e48907 (Merge SPEC-075), worktree `C:/tmp/bebebe-063`, `PORT=8126`.
- Art: sheets 45, 46, 47 (stickers), 48 (album icons), 52 (`album_page`, regenerated 2026-12-01, same name) in the main checkout's `art-inbox/` (gitignored). They are copied into `art/` of this worktree by the art step.
- Reviews: code + architect + simplicity + security (online room, protocol, save).

## Plan
1. Core: `CFG.FINDS`, `findSeed`, `findSpot(level)` in `src/core/finds.js` (AC 1–3), with the "map unchanged" snapshot recorded on master first.
2. Core pickup + client: `G.find`, event `found`, the save write at once, the 3D sticker and sparkle, the "Found it!" banner, none in practice / tutorial / rain (AC 4–7).
3. Save: `progress.finds`, `seen.albumAt`, merge, copy comparison, progress code +1, reset / undo / erase (AC 16–19).
4. Online room: placing, per-slot copies, `found` event, resend on resume, compat (AC 7a–7e, 21b).
5. Art import; the Album tab, pages, Progress line, the dot (AC 10–15).
6. Level card slot, map corners, lobby map slot (AC 8–9, 7e); audit lines, i18n (AC 20); shots.
7. Docs + CHANGELOG at close (doc-keeper).

## Done
- (none yet)

## Last CI run
- (none yet)

## Next
- Step 1 + 2 brief (core finds, pickup, client draw, save write).
