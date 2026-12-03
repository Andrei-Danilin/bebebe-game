# SPEC-080 — The Album's OK button works again

Status: done (merged by "Merge SPEC-080", see git log)
Complexity: S
Branch: SPEC-080-album-ok
Decided by: Andrei (2026-12-03, from the live game: "the button OK doesn't work on the Album page — click does nothing — other pages are okay — check it and fix")

## Description
On the Character screen's Album tab (live since SPEC-078), tapping the green OK button does nothing; on the other tabs it closes the screen as before. After this spec OK on the Album tab closes the Character screen like on every other tab.

## Goal
OK works on every Album page (world pages and the Book of secrets), with the mouse, touch, keyboard and gamepad, on every checked size; the cause is found and fixed at the root, with a test that fails without the fix.

## Context
SPEC-078 added the reward strip at the bottom of each album page (`ui/character/album.js`), the reward sprites to the Album's `now` art (`finds.js` `pageArt` / `albumArt`, read by `artHolding()` in `input.js`, SPEC-048 AC 3), and the Album prefetch from the other tabs (`screen-art.js`). Andrei's screenshot: desktop ~1400×930, Park 1/6 with one sticker found, both rewards locked (silhouettes), OK under the page dots.

## Out of scope
Anything else on the album; the BACKLOG rows of SPEC-078.

## Acceptance criteria
1. On the Album tab, OK closes the Character screen (world page with locked rewards, a full page with "Try it on", the Book page), desktop and phone 667×375, by tap and by keyboard. → test: `tests/accessories.spec.js` (or `tests/album.spec.js`) "the Album's OK closes the Character screen"
2. The root cause is named in the commit message; no other button of the Album changes behaviour.

## Implementation steps
1. Reproduce (failing test), find the cause, fix it, the test goes green.
