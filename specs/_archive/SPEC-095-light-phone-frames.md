# SPEC-095 — Light frames on phones

Status: done (merged by "Merge SPEC-095", see git log)
Complexity: M
Branch: SPEC-095-light-phone-frames
Decided by: Andrei (2026-12-18: "по графике и теням — давай сделаем максимально облегчённый вариант — графика у нас мультяшная, можно пренебречь, особенно тенями"); the measures and numbers are Claude's.

## Description
On phones and tablets (touch devices) the game draws the lightest picture: no shadow-map shadows at all, a simple soft round shadow (a "blob") under every character instead, and nothing is computed each frame that nobody sees. The quality step-down reacts to a game that keeps dropping frames. The computer keeps today's picture.

## Goal
On an S20-class phone, play with every character on screen runs at a steady frame, with the frame's main-thread cost at least a third lower than today.

## Context (measured 2026-12-18 by Claude: Playwright 844×390 at DSF 3, phone mode, tier high, Park 1, 5 kids + Dad held near the player, CDP CPU throttling ×3 ≈ an S20's JavaScript speed; scripts in the scratchpad `perf-android/`)
- Frame JS p50/p95 36.9 / 48 ms with everyone near (≈ 21 fps); 3D submit 21 ms, logic + sync 9.4, 2D 6.1. Unthrottled ≈ 9 ms.
- The shadow pass is the biggest single cost: `renderer.render` 24.4 ms throttled, 10.3 with the shadow map frozen, 12.9 with shadows off; 75 shadow casters, 229 draw calls vs 154 without it. `src/client/three/setup.js:45-46` (`shadowMap.enabled`, `PCFShadowMap` for every tier — SPEC-069: a type or enable change rebuilds every shader, so decide it once at start, before the first shader compiles), `setup.js:87` the sun; `LOOK.QUALITY.*.shadow` (map size); `castShadow` set across `three/` (characters, bosses, map, rain).
- Tier "low" saves no CPU (same JS cost): every tier lever is GPU-side.
- The step-down (`src/client/adaptive.js` / `quality.js`) needs p95 > 45 ms for 5 s: a phone flipping between 60 and 30 fps has p95 ≈ 33 ms and never steps down; the start probe draws the light home scene, so an S20 starts at high.
- 987 of the scene's 1431 objects are merged originals left on an unused layer (`three/batch.js`); `updateMatrixWorld` costs ≈ 2.9 ms throttled, mostly for them. Tests read the originals (find which).
- Garbage 7–14 MB/s; ≈ 6 shader-program lookups and 29 program switches per frame: the outline material is shared by instanced and plain meshes, the vertex-colour toon material by meshes with and without receiveShadow (minor; do it only if cheap once the shadows are gone).

## Out of scope
The 2D layer's pixel ratio (SPEC-092 stays: 3× costs no JS); character interpolation between steps; online netcode (SPEC-096); the computer's picture.

## Acceptance criteria
1. On a touch device the renderer is made without a shadow map (decided once at start, before any shader compiles, at every tier; `LOOK` gets the switch, e.g. `QUALITY.*.shadow: { desktop: <size>, touch: 0 }` or a `TOUCH_SHADOWS: false`, one way only); no object casts or receives shadow-map shadows there. The computer is unchanged (tier shadows as today). → test: phone context → `renderer.shadowMap.enabled === false`, the sun casts none; desktop context → as today.
2. Without shadow maps every Little One, Dad, the bosses and anything else that moves gets a soft round blob shadow on the ground (one shared geometry and material, a cheap transparent disc or a tiny radial texture drawn by code; follows the character on the ground, shrinks a little when it jumps if there is a jump); trees, walls and houses get none (the cartoon look allows it). Kid-friendly and readable on all six worlds (check the snow world, where a light blob must still show). → test: phone context → each character has its blob, which follows him; desktop → no blob (unless the run finds the blob looks better everywhere — then report it and ask, do not switch the computer by itself).
3. The merged originals no longer take part in the per-frame matrix update (a detached group, `matrixAutoUpdate`/`matrixWorldAutoUpdate` off, or removed if no test or feature needs them — whatever the code allows; tests that read them are adjusted to the new place). → test: the scene's per-frame updated object count drops by the originals; the existing look/batch tests green.
4. The step-down also reacts to a game that keeps missing frames: e.g. more than a share of the frames over ~25 ms during a window of play (numbers in `LOOK`/`CFG` by where the current ones live); the existing p95 rule stays. → test in the adaptive/quality tests: a fake frame series alternating 16/33 ms steps down; a steady 16 ms series does not.
5. Measure with the same setup as in Context, before and after (throttled ×3 and unthrottled, everyone near, menus): frame JS p50/p95, render ms, draw calls; numbers in the run report and `docs/architecture.md` (quality section). Target: p95 at least a third lower throttled.
6. Layout audit and phone tests green; the `__bb` surface unchanged or only added to (`tests/fixtures/bb-keys.json`).
7. Docs: `docs/architecture.md` (quality tiers, the phone picture, the blob), `docs/game-design.md` only if it describes shadows; CHANGELOG under Unreleased: "Phones: a lighter picture — soft round shadows under the characters instead of real shadows, smoother play".

## Implementation steps
1. Baseline measurement (AC 5), with the scratch method.
2. Failing tests for AC 1–4, then the code.
3. Measure again; `npm run precache`; docs.
