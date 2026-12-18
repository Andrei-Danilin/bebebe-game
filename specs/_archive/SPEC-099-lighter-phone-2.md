# SPEC-099 — Lighter phone, round 2

Status: done (merged by "Merge SPEC-099", see git log)
Complexity: M
Branch: SPEC-099-lighter-phone-2
Decided by: Andrei (2026-12-18: "the graphics are cartoonish, it is fine to drop detail", simplify further; and that he also plays on a Samsung Galaxy A20s); the measures and numbers are Claude's.

## Description
On phones and tablets (touch devices) the menus use much less of the phone: the 3D scene behind them and the 2D screen on top are redrawn at most 10 times a second (a tap, a key or a new screen still shows at once), and the first picture after the start — shaders, buffers, the first screen's texts — is made behind the splash screen, so the home screen does not freeze for seconds when it appears. The computer and the game in play are unchanged.

## Goal
The home screen of a mid-range phone (S20) keeps the main thread at most about two thirds busy instead of being saturated, and the first frame after launch is an ordinary frame.

## Devices it is made for
- Samsung Galaxy S20: Snapdragon 865 / Exynos 990, 8 GB. Measured as Chrome with CPU throttling ×4, 844×390 at pixel ratio 3, touch.
- **Samsung Galaxy A20s** (Andrei's second phone): Snapdragon 450 (eight Cortex-A53), Adreno 506, 3 GB, 720×1560, pixel ratio about 2 — much weaker than the S20; on it the auto quality already steps Medium → Low inside a level. Measured as CPU throttling ×6, 780×360 at pixel ratio 2, touch (an emulation of its JavaScript speed; its GPU cannot be measured on a computer).

## Context (measured 2026-12-18, the numbers are in "Measurements" below)
- Home screen, S20 profile: main thread about 90–98 % busy: the showcase drew at `LOOK.MENU_FPS` 30 and the 2D canvas (2532×1170 px) was redrawn on every frame, although a menu screen changes only when somebody touches it.
- First frame after launch: the programs of the first scene were requested by `renderer.compile` but linked on first use (`WebGLProgram.getUniforms` blocks on the driver), and the first 2D screen makes its text pictures — a first callback of about 1.2–1.5 s throttled (a phone: seconds).
- Tier "low" saves no JavaScript (SPEC-095); in play the frame is `render3D` ≈ 50 %, the 2D layer ≈ 33 % (`drawMarkers` names, `drawHUDPhone`), the game step ≈ 14 %.
- `src/client/cadence.js` already decides when the 3D is drawn (SPEC-040); `main.js` draws the 2D layer through `screenGate` + `drawUI` on every frame.

## Out of scope
The computer's picture and rates; the level in play (its 2D layer is drawn on every frame as before — name tags follow characters that move at 60 fps); the 2D layer's pixel ratio (SPEC-092 stays); online netcode; a sprite cache for text (tests read `fillText` / `strokeText`).

## Acceptance criteria
1. On a touch device the 3D behind a menu (home, map, level card, win, lose) and the wardrobe's previews are drawn at most `LOOK.MENU_FPS_TOUCH` (10) times a second; a computer keeps `LOOK.MENU_FPS` (30). A changed screen still draws in its first frame. → test: `tests/core/cadence.test.mjs` "SPEC-099 AC 1: …"; `tests/perf.spec.js` "SPEC-099 AC 1 / 2: home and the map render …" (touch context, skipped where the frame loop is under 30 fps).
2. On a touch device the 2D layer outside a level in play (menus, pages, pause, win, lose, the rotate prompt) is drawn when something changed — another screen, a resized canvas, a tap, a key or a pad press (`ui.redraw`) — and otherwise at most 10 times a second, so animations and timers go on; a frame that is due but whose screen waits for its pictures stays due. A computer, and a level in play on any device, draw it on every frame. The test helper `frames()` waits for one 2D draw. → test: `tests/core/cadence.test.mjs` "SPEC-099 AC 2: …" (four tests, fake timestamps); `tests/perf.spec.js` "SPEC-099 AC 2: a changed screen, a tap and a key draw the 2D layer in the very next frame".
3. The first picture is made before the game says it is ready and the native splash goes: `warmStart` waits for `renderer.compileAsync` (at most `LOOK.WARM_START_MS`), draws the world once and the first 2D screen once; an error there is left to the first frame. → test: `tests/perf.spec.js` "SPEC-099 AC 3: the first world frame and the first 2D screen are drawn before the game says it is ready".
4. The numbers of both profiles, before and after, are in "Measurements" and `docs/architecture.md` ("Quality tiers" — the touch menus). The cheap in-game candidates that were measured are listed there with the result; what was not worth it is in `specs/BACKLOG.md`.
5. The layout audit, the phone tests and the `__bb` surface are unchanged (`tests/fixtures/bb-keys.json` untouched).
6. Docs: `docs/architecture.md` (cadence row, "When the 3D is drawn", Start, warm.js row), CHANGELOG under Unreleased: "Phones: menus use less battery and CPU, and the first screen no longer freezes at the start".

## Implementation steps
1. Baseline (scratch scripts `perf-099/`), then the failing tests of AC 1–3.
2. `cadence.js` (`uiCadence`, `uiDrew`), `look.js` (`MENU_FPS_TOUCH`, `WARM_START_MS`), `state.js` (`ui.redraw`), `input.js` (the marks), `main.js`, `warm.js` (`warmStart`), `tests/helpers.js` `frames()`.
3. `npm run precache`, measure again, docs.

## Numbers and texts
| key | value |
|---|---|
| `LOOK.MENU_FPS_TOUCH` | 10 |
| `LOOK.WARM_START_MS` | 4000 |
No player-visible text.

## Measurements
Playwright over `scripts/serve.js`, Chrome with CDP CPU throttling, touch, `?phone=1`, tier medium (a touch device's start tier), a scratch script (not in the repo): three runs of before (A: master `8d8ad20`) and after (B) alternated on one machine (a busy one: absolute numbers are noisy, the pairs are not); the median of three; "busy" = the main thread's `TaskDuration` over 8 s of the screen; "first frame" = the worst frame callback after the page starts.

| profile | measure | before | after, 15 fps | after, 10 fps (this spec) |
|---|---|---|---|---|
| S20 (×4, 844×390, DPR 3) | home screen, main thread busy | 96 % | 59 % | **46 %** |
| S20 | home frame callback p50 / p95 | 26 / 36 ms | 1.5 / 37 ms | 1.2 / 34 ms |
| S20 | first frame after the start (worst callback) | 1249 ms | 301 ms | (same code) |
| A20s (×6, 780×360, DPR 2) | home screen, main thread busy | 96 % | 92 % | **82 %** |
| A20s | first frame after the start (worst callback) | 1874 ms | 263 ms | (same code) |
| S20 | in play, all characters near: frame callback p50 / p95 | 46 / 68 ms | 45 / 70 ms | unchanged (the level is not touched) |
| A20s | in play, all characters near: frame callback p50 / p95 | 88 / 162 ms | 109 / 159 ms | unchanged (noise: 5–9 fps in the emulation) |

- The cap was first 15 and then 10 after the A20s numbers: at ×6 one menu frame (the world and the 2D screen) costs about 65–75 ms of JavaScript, so even 15 a second kept the thread at 92 %. The S20 shows the stop-motion of 10 fps least where it matters (the showcase turns slowly); a tap, a key or a new screen still draws at once.
- In play nothing changed on purpose: the 2D HUD follows characters that move at 60 fps. Profile of a level (S20, ×4): `render3D` ≈ 50 % of the frame's JavaScript (141 draw calls, 94 of them the seven characters — a body of parts, each with its outline hull), `drawUI` ≈ 33 % (`drawMarkers` — the name tags, `strokeText` + `fillText` per tag — ≈ 16 %, `drawHUDPhone` ≈ 13 %), the game step ≈ 14 %. Tier low saves no JavaScript (medium and low measured the same).
- What was **not** done, by the rule "measured and invisible": merging or levelling the characters' draw calls (the outlines are the cartoon look), a text-picture cache for the name tags (tests read `fillText`), a lower start tier for weak devices (`navigator.deviceMemory`: only the GPU would gain, which a computer cannot measure). Candidates for the A20s are in `specs/BACKLOG.md`.
