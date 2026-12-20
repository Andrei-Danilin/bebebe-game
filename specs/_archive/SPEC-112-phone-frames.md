# SPEC-112 — Lighter play frames on weak phones

Status: done (merged by "Merge SPEC-112", see git log)
Complexity: M
Branch: SPEC-112-phone-frames
Decided by: Andrei (2026-12-18/19: "safe optimizations only" after the S20 and A20s rounds, the Fable review `docs/reviews/2026-12-fable.md` P1–P12); the numbers and the tests are Claude's. No rule, no gameplay, no online change: the picture stays the same.

## Description
The kids see the same game, the same HUD, the same coins and the same pickups. Under the hood a phone does less in each frame: the plates and texts of the top bar are pictures made once instead of paths and letters drawn 60 times a second, the mini-map is redrawn a dozen times a second, the pop texts are pictures, the map's retired parts are no longer walked by the renderer, and coins, pickups, stars and kisses share their shapes and materials instead of building new ones at each spawn.

## Goal
A level in play costs a weak phone clearly fewer 2D operations, fewer scene nodes walked, fewer draw calls in a coin rain and no geometry or material built per kiss, star, item or coin, with the same picture. `src/core/` and `online/` are untouched (determinism and the online compat stay).

## Context (the Fable review rows)
- **P1** the static phone HUD is laid out and drawn every play frame: the plates (`rr` + `fillStroke`), Dad's name and the team chips (`labelFit` → `strokeText` + `fillText`), the timer, the gloves count and the kiss badge.
- **P11** the pop texts (SPEC-109's coin pops included) are written with `strokeText` + `fillText` every frame; a radial gradient is made per helped kid per frame; `toScreen` makes an object per call.
- **P10** the mini-map is drawn every frame: a rounded `clip()`, a polygon, ~20 arcs.
- **P5** `three/batch.js` retires the originals it joined or instanced by moving them to a layer nobody draws; they stay `visible`, so `projectObject` still walks them (here 1230 of 1268 nodes).
- **P3** each rain coin is 5 meshes with their own geometries and 4 materials; 20–40 are built in one frame.
- **P4** items, stars and kisses are built (geometries, materials, outline hulls) at each spawn and freed at each pick-up.
- **P12** every pickup in play saves (clone, stringify, two synchronous writes). Saves are player data (hard rule 7): decided in "Decisions".
- **P2** the 2D layer is a canvas at `min(dpr, 3)`: measured only.

## Out of scope
The look of anything; tier rules; the 3D characters; the desktop HUD (its plates stay as they are, except the houses plate, which is shared); the 2D canvas density (SPEC-092: text stays crisp); `src/core/`, `online/`, the protocol; the banana snake (SPEC-111: two quads built once per level, nothing per frame or spawn, checked).

## Decisions
- A **picture** is a canvas of its own painted once in the layer's density (one canvas pixel = one device pixel) and copied at a whole device pixel, as SPEC-102's name pictures are. They are made again when the screen is refitted, when a sprite arrives, and are never more than `LOOK.HUD_PICTURES_MAX`.
- P12: see "Tried and dropped" (filled at the end).

## Acceptance criteria
1. **Plates are pictures.** A rounded plate of the phone HUD (hearts, timer, team, houses, gloves, hints) is a picture keyed by its size, radius, fill and line; copied it looks as the path drawn directly (the same ink within a device pixel). → test: `tests/perf.spec.js` "SPEC-112 AC 1: a plate picture is the plate drawn by path".
2. **A still HUD draws no letters.** A phone play frame in which nothing the HUD shows changed writes no `strokeText` and no `fillText` for the top bar's own texts (Dad's name, the chips, the timer, the gloves count, the kiss badge) and builds no picture; when a value changes (a second passes, a chip's state, Dad's name) exactly the pictures of that value are made, once. → test: `tests/perf.spec.js` "SPEC-112 AC 2: …" (the text calls and the pictures made, counted over frames).
3. **Pop texts and the gradient.** A pop text (SPEC-109's "+2" included) is written once per (text, size, colour) and then copied, whatever its position and fade; the radial glow of a helped kid is one gradient for the session. → test: `tests/perf.spec.js` "SPEC-112 AC 3: …".
4. **The mini-map has its own canvas.** It is painted at most `LOOK.MINIMAP_HZ` (12) times a second — and at once when its alpha, its place, the level or the screen scale change — and copied in every frame; its markers (`__bb` `mmState`) and the edge arrows are as before. → test: `tests/perf.spec.js` "SPEC-112 AC 4: …"; the existing minimap and arrow tests stay green.
5. **Retired originals are not walked.** After a map or a model is batched, the top of every subtree that holds only retired originals is `visible = false` (a fading tree's or bush's originals, which `setFading` shows again, are not hidden); nothing reads them afterwards (the tests that draw the originals switch the nodes marked `retiredTop` on). → test: `tests/look3d.spec.js` "SPEC-112 AC 5: …" (nodes walked, retired meshes reached); the SPEC-102 pixel test stays green.
6. **A coin rain is four draw calls of coins.** The rain's coins are one `InstancedMesh` per part (edge, faces, glint, ring), built when the rain starts, with a per-instance opacity for the glint and the ring; 40 coins build no more geometry than 20; the coin count the probe shows (`rainHud.meshes`) is the coins drawn. → test: `tests/rain.spec.js` "SPEC-112 AC 6: …".
7. **Pickups share their shapes.** An item, a star and a kiss are copies of one prototype per kind (geometries and materials shared; an item's static body joined into two meshes), so no geometry, material or program is made or freed per spawn or pick-up; `disposeTree` never frees a shared geometry. → test: `tests/look3d.spec.js` "SPEC-112 AC 7: …" (`memory.geometries` and `programs` after a dozen spawns and pick-ups).
8. **Cost is visible.** `__bb.perf()` also reports the median and p95 of the milliseconds of the 2D pass and of the 3D pass per frame (`cost`), so the phones' own numbers can be read on the `?perf=1` overlay. → test: `tests/perf.spec.js` "SPEC-112 AC 8: …".
9. **Nothing else moved.** `src/core/` and `online/` have no change; `tests/core` (determinism, compat) pass unchanged; the layout audit is unchanged. → checked by `git diff origin/master --stat -- src/core online` and `npm run test:core`.
10. Docs: `docs/architecture.md` (module rows: `ui/picture.js`, `ui/minimap.js`, `three/batch.js`, `three/rain3d.js`), `docs/architecture/look-art.md` / `client.md` (pictures, minimap cadence, instanced coins, prototypes), CHANGELOG line, BACKLOG (rows done; leftovers).

## Implementation steps
1. Baseline numbers on master (scratch harness: phone 667×375 at 2×, tier medium; CPU ×1 and ×4).
2. Failing tests of AC 1–8, then: `ui/picture.js` + the HUD call sites (AC 1–2), pops and gradient (AC 3), the mini-map canvas (AC 4), `batch.js` (AC 5), `rain3d.js` + `materials.js` (AC 6), pickup prototypes (AC 7), `perf.js` (AC 8).
3. `npm run precache`, `npm run prepush`, the numbers again, docs.

## Numbers and texts
| key | value |
|---|---|
| `LOOK.PICTURES_MAX` | 96 (pictures of the 2D layer kept: name tags, HUD texts, plates; was `TAG_PICTURES_MAX` 64) |
| `LOOK.MINIMAP_HZ` | 12 (repaints of the mini-map a second) |
No player-visible text.

## Measurements
Phone profile: 667×375 at 2×, touch, `?phone=1`, tier medium, Park 3 seed 7, Chromium on the PC (GPU); "×4" = CDP CPU throttling 4. Scratch harness (not in the repo): the median of the rAF callback (JS of one frame, 150 frames), the canvas calls per frame, `drawUI` called 200 times alone, `renderer.info.render.calls`, nodes the renderer's walk visits (visible chain), heap rises per frame.

| scene | | before | after |
|---|---|---|---|
| calm, ×1 | frame JS (ms) | 1.7 | 1.6 |
| | `fillText` / `strokeText` / `stroke` / `fill` / `arcTo` / `lineTo` per frame | 11 / 8 / 22 / 24 / 28 / 53 | 2 / 1 / 3 / 5 / 0 / 4 |
| | `drawImage` per frame | 25 | 45 (the pictures are copied) |
| | nodes the renderer walks (of all) | 1230 (1268) | 166 (603) |
| calm, ×4 | frame JS (ms) | 10.5 | 8.4 |
| | `drawUI` p50 / p95 (ms) | 2.2 / 6.2 | 1.7 / 4.4 |
| autopilot, ×4 | frame JS (ms) | 11.2 | 10.6 |
| | `drawUI` p50 / p95 (ms) | 3.0 / 8.5 | 1.6 / 4.7 |
| coin rain, ×4 | frame JS (ms) | 12.4 | 7.5 |
| | draw calls | 128 | 51 |
| | geometries | 137 | 42 |
| | `drawUI` p50 / p95 (ms) | 5.2 / 15.8 | 1.5 / 7.0 |
| | nodes walked (of all) | 1087 (1144) | 113 (469) |

Draw calls of a calm frame do not change (59; the coins are the rain's). The heap rises per frame stay at about 136 KB (calm) — what allocates there is the three.js frame, not the 2D layer; the 2D layer's own part (pop `toScreen` points, the name tag object, the glow gradient) is gone but small.

**P2 (2D canvas at `min(dpr, 3)`), measured only.** A 640×360 phone at 3×: the layer's canvas is 1920×1080 (2.07 Mpx); capped at 2 it would be 1280×720 (0.92 Mpx, 56 % fewer pixels to fill and upload). The CPU side does not show it (frame JS 8.1 → 7.6 ms at ×4, `drawUI` the same: the canvas is rasterised on the GPU, which a PC cannot show for an S20). A cap at 2 makes the text and the plates visibly softer on a 3× screen — the very thing SPEC-092 fixed — so nothing is changed; the number to watch is the S20's `cost.ui2d` / `cost.render3d` (AC 8).

## Tried and dropped
- **Caching the whole HUD in one offscreen canvas.** The layer has one global context (`screen.js`, never swapped): drawing the HUD into another one would need every helper (`label`, `fitText`, `circle`, …) to take a context. The HUD is cached at the level of its primitives instead (plates, discs, texts), which also keeps `hudRects` / `noteText` / `noteOverflow` running every frame.
- **Joining the parts of a star and a kiss** (AC 7 said "the static parts of a prototype joined"): a star's parts spin and a kiss's heart and trail are animated, so only an item's body is joined (`joinParts`); the stars and kisses share geometry and materials only.
- **`snake3d`** (SPEC-111) was checked: built once per level, two quads — nothing to share.

## Decisions: P12 (coalescing the saves of pickups)
Not done. `queueSave` = a clone of the save + `JSON.stringify` + (on the microtask) the main and the backup write: 0.0–0.1 ms at ×1 and 0.4–0.7 ms at ×4 for a fresh 1.3 KB save, a few times a second at most (a pickup, a hug). That is under a tenth of a frame at ×4. Coalescing would move the moment a child's progress is written (hard rule 7: progress is player data) for a gain that cannot be seen; it goes to the BACKLOG with the design (a timer during play, `flushSaves` materialising the dirty state, the `pagehide` / `visibilitychange` flush kept) and would need the security reviewer.
