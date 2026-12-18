# SPEC-093 — Phone: the stick always runs, the camera sees more

Status: done (merged by "Merge SPEC-093", see git log)
Complexity: S
Branch: SPEC-093-phone-stick-camera
Decided by: Andrei with the kids (2026-12-18, after the first install on a Samsung S20: "Dad is fast even on the first level" — "И то и другое"): the on-screen stick runs at any tilt and tiptoe is only the 👣 button; the phone camera shows more of the map. The number 13 rows was proposed by Claude (adjustable; check with the kids).

## Description
On a phone, a kid who pushes the stick a little already runs at full speed; to sneak, they press 👣 (as now). The camera shows 13 rows of the map instead of 10, so Dad is seen earlier and looks less fast.

## Goal
A child on a touch screen is never slower than walking Dad just because the finger did not reach the stick's edge.

## Context
- `src/client/input.js:242-268`: a stick / gamepad tilt t below `CFG.TIPTOE_MAX` (0.85) is tiptoe, speed `TIPTOE_MULT * t / TIPTOE_MAX` (≤ 0.8); above it runs at t. Dead zone 15 % of `PHONE_STICK_R` (60 CSS px). The stick draws a dashed inner ring at that border.
- `docs/game-design.md` line "Как идти на цыпочках" (придумал Claude) and "Камера ближе … 10 клеток (PHONE_VIEW_ROWS)" (решение детей с Андреем; this spec changes it with their new decision).
- `LOOK.PHONE_VIEW_ROWS` = 10 (`src/client/look.js:27`).
- The 👣 toggle (SPEC-032) stays as it is.

## Out of scope
Dad's speeds and every other rule; the keyboard; the **gamepad** stick keeps its analog tiptoe (a decision for later: it is not a touch screen); bots and the autopilot.

## Acceptance criteria
1. On the on-screen stick, any tilt past the dead zone moves at full speed (running, noisy) in its direction; tiptoe on touch is only the 👣 toggle (then 0.8, quiet), at any tilt. → test: `tests/phone.spec.js` (or the input tests) — a small tilt (e.g. 30 %) gives the player's full speed and counts as running; with 👣 on, the same tilt gives 0.8 and quiet.
2. The gamepad stick is unchanged (tiptoe below `TIPTOE_MAX`). → test: the existing gamepad tiptoe test stays green.
3. The stick no longer draws the dashed tiptoe ring. → test: a drawing check of the stick, or the ring's drawing code removed with its test updated.
4. `PHONE_VIEW_ROWS` is 13: the phone camera shows 13 rows in height. → test: the existing camera test reads the value from `LOOK` (adjust to 13).
5. Docs: `game-design.md` — the two lines rewritten with "решение Андрея и детей, 2026-12-18" (the 13 marked "число придумал Claude, проверить с детьми"), the numbers section (`npm run docs:numbers`); the tutorial / help text that says "tilt the stick a little to tiptoe" (grep I18N in four languages: `tiptoe`, `stick`, "цыпочк") updated in en/es/pt/ru; CHANGELOG line (Changed: "On phones the stick always runs (sneak with 👣), and the camera shows more of the map").
6. The layout audit and the phone tests at 667×375 (`PW_FONT=ci`) stay green (the HUD over a farther camera).

## Implementation steps
1. Failing tests for AC 1, 3, 4, then the change in `input.js` (touch only), the stick drawing, `LOOK.PHONE_VIEW_ROWS`; `npm run precache`.
2. Texts and docs (AC 5); `npm run docs:numbers`.
