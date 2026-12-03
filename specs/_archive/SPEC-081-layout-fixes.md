# SPEC-081 — Two layout faults: "Плюх-вечеринка" on the phone's Book page, and the phone wardrobe's Buy note with a locked accessory

Status: done (merged by "Merge SPEC-081", see git log)
Complexity: S
Branch: SPEC-081-layout-fixes
Decided by:
- Andrei (2026-12-03, the run scope agreed in the project chat): fix the two visible bugs left by SPEC-078.
- Claude: how (from the BACKLOG rows of the SPEC-078 close and fix check).

## Description
Two things a player can see go wrong on a phone:
1. On the Book of secrets (the album's last page), the Russian card "Плюх-вечеринка" runs past the edge of its card: the word is one long hyphenated word and the text code never breaks it.
2. In the phone wardrobe, the kid's column with a Buy note up ("Not enough coins" or "Tap again") and a locked accessory tried on at the same time shows the Extra row label and pushes the arrows down. No layout check draws this state, so nothing caught it.

After this spec the card text fits in all four languages and the wardrobe column keeps its layout in that state, and the layout audit draws both states so they cannot come back unseen.

## Goal
Both states are lines of `tests/audit-screens.js`; the layout audit is green for them at every audited size with `PW_FONT=ci`; a single word too long for its row is reported as a misfit by the text code (so the audit catches the next one).

## Context
- `noteRows` (`src/client/ui/text.js:218`) fills rows with `wordRows(text, maxW, width, hyphens = false)` (`text.js:125`); with `hyphens` a hyphenated word may break after its hyphen. `noteRows` never passes it, and a single word wider than the row stays alone and is still reported as fitting.
- The Book card: `drawSecret` in `src/client/ui/character/album.js:127` (`noteRows(text, …, tw, found ? 2 : A().bookLines, { maxH: cell.h })`). Audit lines: "book (half full)" etc. (`tests/audit-screens.js:82-87`); "Плюх-вечеринка" is `secretName.puddles` (ru, `src/i18n.js:448`).
- The wardrobe: `phoneKidColumn` in `src/client/ui/character/wardrobe.js:176`; the Buy note is `buyNote` (`wardrobe.js:79-80`: `notEnough`, `tapAgain`); the locked accessory is `extraLock`. Audit lines of the wardrobe: `tests/audit-screens.js:66-71` (`wardrobeExtras`).
- CLAUDE.md "Test gotchas": every screen state goes into `tests/audit-screens.js`; run the audit as `PW_FONT=ci npx playwright test tests/layout-audit.spec.js`; a label is never shrunk: shorten the text or give the row room.

## Out of scope
Other album or wardrobe changes; the other SPEC-078 BACKLOG rows (`previewNote` into the plate helper, `rewardDot` caching); the desktop wardrobe unless the same fault shows there.

## Acceptance criteria
1. **The text code breaks a hyphenated word and reports an overlong one.** `noteRows` passes `hyphens: true` to `wordRows` (an option, default on for notes, or always: the run decides and says which), and reports `fit: false` when any row is still wider than `maxW` (a single word too long). → test: a unit-style page test in the text helpers' spec (e.g. `tests/btnlayout.spec.js` or the file that already tests `noteRows`) "noteRows breaks after a hyphen and reports a word longer than the row".
2. **The Book card fits.** On the Book page, every found and missing card fits its cell in en, es, pt, ru at every audited size (the ru "Плюх-вечеринка" included). The audit line "book (full)" (all names shown) covers it; if the audit today checks only buttons, add a check of the card texts' `fit` for this page (the album already reports its layout to `__bb`). → test: `tests/layout-audit.spec.js` over "book (full)", and a focused test in `tests/album.spec.js` "the Book's card names fit their cells on a phone (667×375, ru)".
3. **The wardrobe column keeps its layout with a Buy note and a locked accessory.** Two new lines in `tests/audit-screens.js`: the phone wardrobe with a locked hat or jacket selected (so "Not enough coins" shows) and a locked accessory tried on, and the same with Buy armed ("Tap again"). In both, the arrows of the Extra row stay where they are without a note, and nothing overlaps. Fix `phoneKidColumn` so the Buy note and the accessory's lock text do not both take the row (the Buy note wins, as it does today when the accessory is not locked: the run picks the smallest change). → test: `tests/layout-audit.spec.js` over the two new lines (`PW_FONT=ci`, 640×360 and 667×375 locally), plus a focused assertion in `tests/accessories.spec.js` "the phone wardrobe's Extra arrows stay put with a Buy note up".

## Implementation steps
1. Failing test for AC 1, then `noteRows`; check which other screens change (run the layout audit with `PW_FONT=ci`).
2. Failing test for AC 2 (or confirm AC 1 fixed it), then any album change.
3. The two audit lines for AC 3, see them fail, fix `phoneKidColumn`.

## Docs to update
`docs/architecture.md` "How a screen is built" (one line: notes break after a hyphen; an overlong word is a misfit). CHANGELOG: "Long secret names and the phone wardrobe's Buy note fit again". BACKLOG: strike the two rows (SPEC-078 close LOW "Плюх-вечеринка", SPEC-078 fix check MEDIUM wardrobe).
