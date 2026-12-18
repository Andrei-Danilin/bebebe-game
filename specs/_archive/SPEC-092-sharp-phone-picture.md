# SPEC-092 — Sharp picture on phones

Status: done (merged by "Merge SPEC-092", see git log)
Complexity: M
Branch: SPEC-092-sharp-phone-picture
Decided by: Andrei (2026-12-18, the first install on a Samsung S20: "the installed app still loads low-quality images"); the approach and numbers are Claude's (check on the S20)

## Description
On a phone the menus, texts, story pictures, buttons and the HUD are as sharp as the screen allows. The 3D scene keeps the pixel budget of its quality tier, so the game stays smooth.

## Goal
The 2D layer is drawn at the screen's pixel density (up to a cap), whatever the quality tier; only the 3D renderer follows the tier.

## Context
- `src/client/screen.js:80`: one `DPR = min(devicePixelRatio, dprCap(isTouch))` sizes both the 2D canvas (`:93` `canvas.width = CSS_W * DPR`) and the 3D renderer (`:95` `renderer.setPixelRatio(DPR)`).
- `LOOK.QUALITY` (`src/client/look.js:203-209`): high `dprCap: { desktop: 2, touch: 1.5 }`, medium 1.5, low 1. An S20 has DPR 3 (FHD+) or 4 (WQHD+): the 2D canvas holds half (high) or a third (low) of the screen's pixels across and is stretched, so everything looks soft.
- The sprite files are big enough (backgrounds 1600 px, `scripts/assets.json`); the canvas is the bottleneck.
- Tier probe and step-down: `src/client/adaptive.js`, `src/client/quality.js` (step-down on p95 > 45 ms).

## Out of scope
New quality tiers or settings rows; the 3D tier numbers except AC 2; art files.

## Acceptance criteria
1. The 2D canvas is sized at `UI_DPR = min(devicePixelRatio, LOOK.UI_DPR_CAP)` at every tier and on every device (proposal: cap 3; the run measures, AC 4); the 3D renderer's pixel ratio stays `min(devicePixelRatio, tier dprCap)`. Everything that converts between CSS px and canvas px (hit tests, `VIEW`, text measurement, the HUD, screenshots in tests) uses the right one of the two. → test: at 667×375 with deviceScaleFactor 3, `canvas.width === 667 * 3` at high, medium and low, and `renderer.getPixelRatio()` is 1.5 / 1.5 / 1; buttons are still hit where they are drawn (an existing tap test at DSF 3).
2. The 3D high tier on touch may rise to 2 if AC 4's measurement allows it (otherwise stays 1.5; the run reports the numbers and the choice).
3. The quality probe and the step-down still work with the larger 2D canvas (the existing adaptive tests stay green; the probe measures the same frame it did).
4. Measure: frame cost (JS p95 and frame interval p95) at 844×390 at DSF 3 on the phone profile, before and after, in play and on the menus, with `PW_GPU` as CI does and locally on the GPU; written into the run report and `docs/architecture.md` (the quality section). If the 2D layer at 3 costs more than ~2 ms p95 per frame, use 2.5.
5. Layout audit and phone tests green (`PW_FONT=ci`, all sizes on CI); the grown-ups "now:" line may show both ratios (optional).
6. Docs: `docs/architecture.md` (screen / quality); CHANGELOG line (Changed: "Menus, texts and pictures are sharp on phones").

## Implementation steps
1. Measure the baseline (AC 4).
2. Failing tests for AC 1, then split `DPR` in `screen.js` into the 2D and 3D ratios and fix every user; `npm run precache`.
3. Measure again; choose the cap (AC 2, AC 4).
4. Docs.
