# SPEC-102 — A lighter level on weak phones

Status: done (merged by "Merge SPEC-102", see git log)
Complexity: M
Branch: SPEC-102-lighter-play
Decided by: Andrei (2026-12-18, after SPEC-099 on his Galaxy A20s and S20: "Если безопасно сделать еще для оптимизации давай делать" — if it is safe to do more for optimisation, do it; the graphics are cartoonish and may be simplified); the measures and numbers are Claude's. No rule or gameplay change.

## Description
In a level on a phone the game draws each character in a few big pieces instead of a dozen small ones, and a player's name over a head is a picture that is made once instead of letters written on every frame. The kids see the same cartoon characters and the same names; the phone has less to do, so the level runs smoother.

## Goal
A level with the whole team and Dad near the camera costs a weak phone clearly fewer draw calls and less JavaScript per frame (the Galaxy A20s, an emulation at CPU ×6, 780×360 at pixel ratio 2; the S20, ×4, 844×390 at pixel ratio 3), with the same picture.

## Devices it is made for
As SPEC-099: Samsung Galaxy S20 (CPU throttling ×4, 844×390, DPR 3) and Samsung Galaxy A20s (×6, 780×360, DPR 2), touch, tier medium.

## Context (SPEC-099 leftover, BACKLOG)
A level is ≈ 50 % `render3D` (141 draw calls, 94 of them the seven characters: a Little One is 13 meshes — a colour mesh and an outline hull for each of the two legs, the two arms, the head and the body, plus the head's non-toon material), ≈ 33 % the 2D layer (the name tags' `strokeText` + `fillText` ≈ 16 %, `drawHUDPhone` ≈ 13 %), ≈ 14 % the game step. `mergeModel` (SPEC-040) joins a model's parts per moving node, so the legs, arms, head and body stay separate draw calls.

## Out of scope
The map's batching, the computer's picture, the look of the characters (outlines stay: they are the cartoon), the number of characters, the 2D HUD's layout, tier rules (SPEC-075), online.

## Acceptance criteria
1. A character's parts are joined across its moving nodes into **skinned meshes** (one skeleton of the model's own nodes, every vertex fully weighted to the node it was made on): all the models of a level share ONE skeleton (one bone texture a frame); a Little One is drawn in at most 4 meshes (2 plus the hero's ring), the Big One in at most 8, instead of 13 and 25 (the skinned meshes use clones of the vertex-colour toon and outline materials so no material switches between skinned and plain meshes). Every part, hull, node and animation is still there (the originals stay in the graph, hidden by their layer). → test: `tests/look3d.spec.js` "SPEC-102 AC 1: …" (`look3D("models")`).
2. The same picture: a model drawn from its skinned meshes and the same model drawn from its original parts (the retired originals shown, the skinned ones hidden), in a walking and a lying pose, differ by no more than the render's own noise. The cloak, a new look and the Big One's blush still work on the skinned meshes. → test: `tests/look3d.spec.js` "SPEC-102 AC 2: …".
3. Name tags are pictures: a tag (text, size, colour) is drawn once into a small canvas and then copied; it is drawn again only when its text, size, colour, the language or the screen's scale changes. Tags with an emoji art picture in them are drawn as before. The tests that read `fillText` / `strokeText` call `dropTextPictures` first, so they see the draw. → test: `tests/perf.spec.js` "SPEC-102 AC 3: …" (a level, the text calls counted over frames); `tests/core/` none.
4. `drawHUDPhone`: looked at, not changed: its ≈ 500 ms of 8 s (S20 ×4) is the team chips, the minimap, the tiptoe button, hearts and plates, each drawn at its own size with nothing repeated for nothing; no clear waste, so no change (listed in "Tried and dropped").
5. The numbers of both profiles, before and after, are in "Measurements" and `docs/architecture.md` ("Quality tiers" — the level in play). What was tried and dropped is listed there.
6. The `__bb` surface changes only by added keys (`tests/fixtures/bb-keys.json`), the layout audit and the phone tests are unchanged.
7. SPEC-099 test leftovers: `tests/perf.spec.js` "SPEC-099 AC 2: a changed screen, a tap and a key …" makes its change in the same evaluate that follows the draw (`nextDraw(page, fn)`), also checks `keyup` and `wheel`, and `nextDraw` throws when no draw happened inside its bound. → test: the test itself (it fails without the helper change by the check on `nextDraw`: `tests/perf.spec.js` "SPEC-102 AC 7: nextDraw throws when nothing is drawn").
8. Docs: `docs/architecture.md` (Draw calls, Quality tiers, batch.js row, text.js row), CHANGELOG under Unreleased: "Phones: a level runs lighter".

## Implementation steps
1. Baseline (scratch scripts), then the failing tests of AC 1–3, 7.
2. `batch.js` `mergeModel` (skinned join), `materials.js` `disposeTree` (skeleton), `look3d.js` (`models`), `text.js` (name picture), `draw.js`, tests' helpers.
3. `npm run precache`, measure again, docs.

## Numbers and texts
| key | value |
|---|---|
| `LOOK.TAG_PICTURES_MAX` | 64 (name pictures kept) |
No player-visible text.

## Measurements
Scratch scripts (Playwright + CDP `Emulation.setCPUThrottlingRate`, rAF callback time, `__bb.perf().draw.calls`), tier medium, park 1, autopilot, the team and Dad near the camera ("game") or Dad far away ("calm"); A = master 14dd2b1, B = this branch, S = only the skinned models, T = only the name pictures; the median of 3–7 alternating runs, a loaded desktop (the tab is ≈ 99 % busy, so a single run varies by ±15 %).

| profile, scene | | frame callback p50 / p95 ms | fps | draw calls |
|---|---|---|---|---|
| S20 ×4, game | A | 26.0 / 44.0 | 24.5 | 165 |
| | B | 22.8 / 41.2 | 26.4 | 67 |
| S20 ×4, calm | A | 20.7 / 32.9 | 38.7 | 112 |
| | S | 23.1 / 39.2 | 40.3 | 65 |
| | T | 20.3 / 33.3 | 42.0 | 108 |
| | B | 20.2 / 35.9 | 38.9 | 59 |
| A20s ×6, game | A | 49.5 / 90.9 | 13.7 | 161 |
| | B | 41.8 / 95.8 | 14.1 | 82 |
| A20s ×6, calm | A | 36.7 / 71.1 | 20.7 | 116 |
| | S | 41.1 / 66.4 | 22.8 | 65 |
| | T | 37.3 / 70.8 | 22.0 | 117 |
| | B | 42.0 / 70.2 | 20.4 | 59 |

After the review fixes (frustum culling back on with a fixed sphere; "spread" = the bots where the autopilot leaves them, some off the screen; median of 3 alternating runs, a machine that was busier than before: the S20 "game" A row ran at 10 fps):

| profile, scene | | frame callback p50 / p95 ms | fps | draw calls |
|---|---|---|---|---|
| S20 ×4, game | A | 63.5 / 140 | 10.1 | 129 |
| | B | 34.9 / 61.9 | 19.2 | 81 |
| S20 ×4, spread | A | 30.3 / 45.4 | 28.8 | 106 |
| | B | 28.1 / 45.3 | 30.7 | 67 |
| A20s ×6, game | A | 70.1 / 110.4 | 10.5 | 137 |
| | B | 68.3 / 114.2 | 11.0 | 80 |
| A20s ×6, spread | A | 53.4 / 99.7 | 15.8 | 106 |
| | B | 57.4 / 96.7 | 15.8 | 58 |

The draw calls with bots off the screen are the same as before the culling fix for the near ones; the calls of the "spread" rows are lower than the "game" ones by the characters outside the frustum (a culled character costs no call). The frame times are inside the noise again, except the one S20 "game" pair where A hit a slow patch.

Per model (`look3D("models")`, park 1): a Little One 13 → 2 drawn meshes (the hero 14 → 3 with the ring), Dad 25 → 7; the whole scene 135 → 67 calls. Name tags: no name is written per frame any more (once, then `drawImage`; `txt.js` count of text calls in a level: only the plates' fixed words, the timer and the hint remain).

What the numbers say, honestly: the draw calls fell by 45–60 %, but on this computer under CPU throttling the frame time did not move beyond the noise (the CPU profile of 8 s at ×4: `render3D` 3248 → 3174 ms, `drawUI` 1483 → 1503 ms). The cost of a call here is three.js's JavaScript (uniforms, matrices), which one skinned mesh of many parts pays for the bone it uses; what falls is the work of the driver and the GPU (state changes, vertex-array switches), which a computer under throttling does not show but a phone's Mali/Adreno does, as SPEC-040 found for the map. The change is the same picture (a pixel test), so it is kept; the phone check is Andrei's: the S20 and the A20s.

## Tried and dropped
- **Start in tier low when `navigator.deviceMemory` ≤ 2**: only a GPU gain, not measurable here, and Chrome reports 2 for a 3 GB phone like the A20s; SPEC-075 AC 12 keeps "low" for a step-down or a hand choice. Dropped (open point for Andrei: try it by hand on the A20s via the quality setting first).
- **Skinned meshes per model with a skeleton each**: one bone texture per model cost 1–2.7 ms of the frame at ×4 (six skeletons updated and uploaded); one shared skeleton brought it to ≈ 0.1 ms.
- **Frustum culling off for the skinned meshes** (the first version): an off-screen character was still drawn; now each keeps culling with a fixed sphere (`LOOK.CHAR_SPHERE`).
- **One material for skinned and plain meshes**: a program re-lookup at every change of kind; `SKIN_MAT` clones remove it.
- **`drawHUDPhone` changes**: no clear waste (above).
