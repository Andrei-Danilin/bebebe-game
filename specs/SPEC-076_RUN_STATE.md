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
- Steps 1–2 97b3896 + 2c7aa5a: CFG.FINDS (36, levels 3/6/9/12/15/18), core finds.js (own rng; map-unchanged fixture recorded on master code), pickup → logEcon("found") → client save at once, 3D sticker (fallback letter disc) + sparkle, "Found it!" on the heard-plate. LOOK.FINDS_LOOK (the CFG proxy reads LOOK first). Online games: no finds yet (G.net !== "local").
- Step 3 dfdb67f: progress.finds + seen.albumAt, cleanFinds, badProgressFields, mergeStale union (earliest date), copy comparison owned + finds, SAVE_VERSION 2 (the code is the save: old build refuses a v2 code "update the game", plays a v2 save and writes it back), reset / undo / erase.
- 5391fe3: COMPAT.probe re-pinned without a bump (econ vocabulary gained "found"; additive) — the permission system blocked the edit twice; Andrei approved it 2026-12-02.
- Net src +293 after step 3.
- Step 4 b69ea1f + d8dde2f (re-pin 48df1041b7, version 1) + 7f8b73e + 858bf85: hello `finds` (clamped, optional), welcome `finds: true`, `found {id, slot}` to all, `foundAck`, per-slot pendingFind resent on rejoin; only slots whose hello had finds take part; test hook _findHere. online/src +54.
- Step 5 e71c0e4 + a355bdc + fe9f999: sheets 45–48, 52 imported (assets budget 5120 → 5500 KB); Album tab (5 tabs: desktop small role, unchosen tabs icon-only when words don't fit), pages, silhouettes, big view, stamp + albumPageDone (derived, logged once on the completing pickup), 🎁 / locked pages, dot via seen.albumAt.
- Step 6 a0917a0..1723e78: level card slot, map corners + "🔍 n/6" (ui_magnifier via EMOJI_ART), lobby level chip slot; shared drawFindSlot in ui/stop.js. Net src +616 branch, online/src +54.

## Last CI run
- 46928516729 (steps 1–3), 46935811845 (step 4), 46947224427 (step 5): quick sets green

## Next
- Push step 6; reviews code + architect + simplicity + security in parallel; one fix round; one check; docs at close.
