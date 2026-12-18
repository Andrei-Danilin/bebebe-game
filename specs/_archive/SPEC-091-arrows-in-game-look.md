# SPEC-091 — Arrows in the game's look

Status: done (merged by "Merge SPEC-091", see git log)
Complexity: S
Branch: SPEC-091-arrows-in-game-look
Decided by: Andrei (2026-12-18, the first install on a Samsung S20: the ▶ on "Next" is Android's standard blue emoji); the fix is Claude's

## Description
The ◀ and ▶ arrows on buttons ("Next ▶", "Level 2 ▶", the album's and the wardrobe's ◀ ▶, "◀ Home" …) look the same on every device: drawn by the game in the label's colour with the label's outline, never as the phone's emoji.

## Goal
No text the game draws on its canvas shows a system emoji for a character that has a text form: ▶ ◀ become shapes; every other such character is either already one of the game's pictures (`EMOJI_ART`) or on an explained allow-list.

## Context
- U+25B6 / U+25C0 have Emoji=Yes, Emoji_Presentation=No; Roboto has no glyph, so Android falls back to Noto Color Emoji (a blue square). U+FE0E is not reliable on Android Chrome.
- Every UI text goes through `textArt` / `fillT` / `strokeT` of `src/client/ui/artdraw.js:77-105`, which already swaps emoji for the game's pictures (`EMOJI_ART`, `EMOJI_RE` of `src/client/art.js:184-198,264`). ▶ ◀ are not mapped.
- Users: `ui/story.js` (prev/next, `sceneNext + " ▶"`), `ui/character/album.js:209-210`, `wardrobe.js:103-104`, `tabs.js:31`, `ui/screens.js:89`, `ui/map.js`, `ui/home.js:56`, `ui/online.js`, `ui/settings.js:105`, `ui/grownups-screen.js:52`, and `I18N.next` "Level N ▶" (four languages).

## Out of scope
New art; the other symbols that are already pictures; DOM text (none has ▶ ◀).

## Acceptance criteria
1. ▶ and ◀ (with an optional U+FE0E/U+FE0F after them) in any text drawn through `textArt` are painted as a filled triangle in the current fill colour (and stroked with the current stroke in `strokeT`, so the label's outline matches), never through `fillText` / `strokeText`. → test: spy on `fillText` / `strokeText` while the story page, the album and the map draw: no call's text contains U+25B6 or U+25C0; the "Next" button has label-coloured pixels where the arrow is.
2. The arrow keeps the measured width of the glyph, so button widths and the layout audit do not change. → test: the widths of the story's Next and the album's ◀ ▶ buttons equal those measured with the old glyph text (same font), and `tests/layout-audit.spec.js` stays green.
3. A guard test scans `src/client/**/*.js` and `src/i18n.js` for characters with Emoji=Yes and Emoji_Presentation=No (excluding digits, `#`, `*`): each is a key of `EMOJI_ART`, of the new shape table, or on a short allow-list in the test with a reason (e.g. the ⚙ fallback face, ↔ in `debug.js`). → test: `tests/core/` or a Playwright smoke test.
4. Four languages: "Level N ▶" in en/es/pt/ru is drawn by the same path. → covered by AC 1 on the map / card.

## Implementation steps
1. Failing tests for AC 1–3, then a small shape table beside `EMOJI_ART` and the segment split in `textArt`; `npm run precache`.
2. CHANGELOG line (Fixed: "The arrows on buttons look the same on Android as everywhere else").
