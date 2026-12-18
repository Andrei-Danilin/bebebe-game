# SPEC-101 — The screen fits again when the safe area changes

Status: done (merged by "Merge SPEC-101", see git log)
Complexity: S
Branch: SPEC-101-fit-on-insets
Decided by: Andrei (2026-12-18, Android app on a phone with a notch: "the home screen sits shifted, a beige gap of 10-15 px at the top and left, gone after a level"); the fix is Claude's.

## Description
On the first open of the app on a phone with a notch, the home screen sits shifted: a beige gap at the top and left, the picture cut at the right and bottom. After the first level it is gone for good. The game must fit the space it really has, whenever that space changes.

## Goal
Whatever changes the play area (the display-cutout insets arriving late, a bar showing or hiding), the game fits it within a frame, with no `resize` event needed.

## Context
- `body` is padded with `env(safe-area-inset-*)` (`index.html`); `fit()` (`src/client/screen.js`) sizes the canvases from `playArea()` (the body's box minus that padding) and ran only on `resize` / `orientationchange`.
- SPEC-097 stopped awaiting the app updater during boot, so the first `fit()` now runs before the WebView applies the cutout insets; an inset change changes the padding but fires no `resize`, so the wrap kept its old size and the padding pushed it right and down.

## Out of scope
- Anything about the picture's own size or quality (SPEC-092).

## Acceptance criteria
1. A change of the body padding with no `resize` event makes one `fit()` (a frame later), the wrap and the canvas then have the new play area's size and sit at the padding; nothing re-fits on an idle screen; a burst of `resize` events still makes one `fit()` (SPEC-038 AC 2). → test: `tests/phone.spec.js` "a changed safe area (body padding, no resize event) fits the game again, once" and "20 resize events in one frame make one fit()"

## Implementation steps
1. Failing test, then a `ResizeObserver` on `document.body` in `initScreen` that calls `fitSoon()` when the play area differs from the last fitted one.
2. `npm run precache`, docs, CHANGELOG.
