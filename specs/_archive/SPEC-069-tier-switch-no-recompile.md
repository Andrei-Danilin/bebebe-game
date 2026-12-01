# SPEC-069 — A quality step-down in play recompiles no shader and leaves no stale material; a failed build or a failed renderer swap breaks nothing

Status: done (merged by "Merge SPEC-067, SPEC-069, SPEC-070", see git log)
Complexity: S
Branch: SPEC-069-tier-switch-no-recompile
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** rows 3.1, 3.2, 3.3 of `docs/reviews/2026-12-prerelease.md` (H5). The choice "keep the shadow type, change only the map size" is Claude's: the other option (defer the type to the next level build) leaves two code paths.
- **Andrei (2026-11-30):** the order of the follow-up specs (fifth).
- Rules of writing: `docs/process/simple-code.md`.

## Description
On the weakest phones the game lowers its own picture quality after five seconds of slow frames (medium → low). The step also changes the type of the shadow map from soft (`pcf`) to hard-edged (`basic`). three.js treats the shadow type as part of every shader's identity, so every shader is built again in the middle of play (a freeze of up to a few seconds exactly on the phones that can least afford it), and materials that are cached but not in the scene at that moment keep the old shader: coming back later to a world seen before the step-down, its walls, batches or coin edges may not be drawn. The promise in `docs/architecture.md` "Quality tiers" is that a tier the game picks itself loses no frame of play; this spec makes it true. Two smaller faults of the same code are fixed with it: a level whose builder throws is played half built, and a renderer swap can leave a blank screen.

## Goal
- A step-down in play changes no shader program and no cached material.
- A world seen before the step-down draws completely after it.
- A throw in the map builder or in the renderer swap leaves a working game.

## Context
- `src/client/look.js:175-177`: `high` and `medium` use `shadowType: "pcf"`, `low` uses `"basic"` with the same map size 1024. `three/tier.js:25` sets `needsUpdate` on every material **in the scene** after a type change; `three/setup.js:72-76` applies it; `adaptive.js:73` steps down in play. three.js (`WebGLShadowMap`, r187) checks the type change over the scene only; the shared caches (`materials.js` `matCache`/`hatchCache`, `batch.js` twins, `VERTEX_TOON`, `characters.js` `CLOAK_MAT`) live for the whole game.
- `three/map3d.js:186-187,309`: `builtKey = mapKey()` is set before the build; `beginGeoScope()`/`endGeoScope()` have no `try/finally`; `warm.js:61` catches a throwing stage and rebuilds.
- `three/tier.js:29-36` and `setup.js:60-69`: a pending heavy tier is applied on any pause, including the one a context loss causes; `recreateRenderer` replaces the canvas in the DOM before `makeRenderer` succeeds.

## Out of scope
- Other quality-tier costs (the shadow pass on `low`, the 2× ground canvas: `docs/reviews/2026-12-prerelease.md` 3.17–3.19, report only).
- Per-frame allocation in the 3D layer (simplify S-CL8).

## Acceptance criteria
1. **The tiers share one shadow type.** `low` keeps `shadowType: "pcf"`; the step changes only the map size (and the other numbers the tier already changes). A step-down in play then returns `changed = false` from `setShadowQuality`, sets `needsUpdate` on no material, and the renderer's compiled programs are the same list before and after one drawn frame. → test: `tests/look3d.spec.js` (or `tests/tiers.spec.js`) "an automatic step-down in play compiles no new program" (compare `renderer.info.programs` keys and a counter of `needsUpdate` sets).
2. **The low tier still looks right and is not slower.** The map size of `low` is chosen so the shadow cost does not rise (start at 512 against 1024; the implementer compares screenshots at both and takes the smaller one that still reads cleanly; the number lives in `LOOK`). → test: `tests/look3d.spec.js` "the low tier's shadow map is not larger than the medium tier's".
3. **A world seen before the step-down draws after it.** Visit School (hatched walls), step down to `low`, return to School: no WebGL error in the console (`INVALID_OPERATION`, "Mismatch between texture format and sampler type"), and a pixel sample on a hatched wall is not the background colour. → test: `tests/look3d.spec.js` "School after a step-down draws its walls" (fails first on a GPU that validates samplers; AC 1 fails first on every machine).
4. **Going up from the grown-ups page** (low → medium, outside play) also compiles nothing in play and draws every world. → test: same file, "choosing a higher tier on the grown-ups page draws every world".
5. **A throwing map builder does not leave a half-built map.** `builtKey` is set after `batchMap`; the body of `buildMap3D` runs in `try/finally { endGeoScope(); }`; on a throw `forgetMap()` runs before the error goes on. After a builder that threw once, the next `rebuildMap3D` builds the whole level and geometries are not shared through a dead scope. → test: `tests/look3d.spec.js` "a map builder that throws is rebuilt next time" (a test hook makes one builder throw).
6. **A failed renderer swap keeps the old one.** `recreateRenderer` makes the new renderer on the new canvas first and replaces the old canvas in the DOM only on success; on a throw the old canvas and renderer stay and the game goes on. A pending heavy tier is not applied while `renderer.getContext().isContextLost()`. → test: `tests/look3d.spec.js` "a renderer that cannot be made leaves the old canvas" and "a pending tier waits while the context is lost" (`WEBGL_lose_context`).
7. **No change to what the kids see on `high` and `medium`.** The existing look and perf tests stay green (`tests/look3d.spec.js`, `tests/perf.spec.js`, `tests/phone.spec.js -g "667"`).

## Implementation steps
1. Failing tests for AC 1, 3, 5, 6.
2. `look.js` tier table and `tier.js`; remove the code that existed only to handle a type change in play if nothing else uses it (simple-code §1: remove the old thing in the same spec); the `needsUpdate` traverse stays only if another number needs it.
3. `map3d.js` try/finally and key order; `setup.js` swap order and the context-lost guard.
4. Docs, CHANGELOG.

## Numbers and texts
| LOOK key | value | note |
|---|---|---|
| `LOOK.QUALITY.low.shadowType` | `"pcf"` | was `"basic"` |
| `LOOK.QUALITY.low.shadow` | 512 (to be confirmed by screenshots) | was 1024 |

No texts.

## Docs to update
`docs/architecture.md` "Quality tiers" (all tiers share the shadow type; the promise now holds); `CHANGELOG.md`: "On the weakest phones, lowering the picture quality in the middle of a level no longer freezes the game."
