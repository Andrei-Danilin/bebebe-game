# SPEC-120 — A "New in the wardrobe" card instead of the badges

Status: done (merged by "Merge SPEC-120", see git log)
Complexity: S
Branch: SPEC-120-wardrobe-new-dialog
Decided by: Andrei, 2026-12-21. He saw the SPEC-119 badges and said: "no, that doesn't fit, let it be a dialog instead". The look and the words of the card were designed by Claude; check them with the kids.

## Description
SPEC-119 marks a new reward accessory with a gold badge "★ New: <name>" on the wardrobe's accessory rows, and it tries the newest one on by itself. Andrei does not like the badges. A dialog replaces them.

- **When it shows.** The first time the Wardrobe tab opens while a new accessory exists, the card opens over the wardrobe. A new accessory is one that this device can wear and that was earned after `seen.wardrobeAt`; the list is SPEC-119's `rewardsSince`. The wardrobe stays drawn and dimmed under the card, the way the "New here!" tip card (`ui/tip.js`, SPEC-042) sits over the map.
- **What the card holds.**
  - A title from the existing I18N key `rewardNew` ("New in the wardrobe!" / "Новое в гардеробе!").
  - For each new item: its picture (the accessory sprite that the wardrobe and the album already draw, with its code-drawn fallback), its name, and whose it is: the kids' or Dad's. Show at most `LOOK` N items, N = 3, the newest first. More than N adds a line "+K more" through a new I18N key in all four languages.
  - Two buttons: "Try it on" (the existing key `rewardTry`) and "OK" (an existing OK key if there is one, otherwise a new key).
- **The buttons.**
  - "Try it on" puts on the newest item through the existing `wearExtra` path, the same as today, and closes the card.
  - "OK", a tap beside the card, Back (Android, Escape, pad B) and Enter on "OK" close it without changing what is worn.
  - Nothing under the card reacts while it is open.
- **Seen.** The items are marked seen when the card opens, as SPEC-119 does now. The red dot is gone, and the card never comes back for the same items.
- **Remove SPEC-119's badges.** That means `newBadge`, `newItemOf` and the badge drawing in `wardrobe.js`, the `wardrobeNew` key, the badge states of the audit and the `fits: "★"` option if only they used it, and the self try-on when the tab opens. Keep `ui.newItems` only if the card needs it. If the card gets its own state, rename it so it says what it is now, and update `__bb` and the `bb-keys` fixture. Removing a `__bb` key fails the surface test, so keep `newItems` as a getter of the card's item list.
- **Unchanged.** With no new item, the wardrobe opens exactly as before SPEC-119. The album's own "Try it on" keeps working.
- Build the card the way the tip card is built, with `drawCard`, `fitButton` / `rowButtons` and the button roles. Do not write a second way of drawing a dialog.

## Context
- `src/client/rewards.js` has `openedWardrobe`, `newBadge` and `newItemOf`.
- `src/client/ui/character/wardrobe.js` holds the badge drawing and `textPlate`.
- `src/client/ui/tip.js` has `drawTipCard`, and `src/client/menus.js` has `openTip` / `closeTip` / `okTip`.
- How a tap beside the tip card closes it: `src/client/input.js` around line 277. Back handling: `src/client/flow.js` and `back.js`.
- `src/client/ui/character/album.js` has the reward strip and "Try it on".
- Read `docs/architecture/client.md`, the "How a screen is built" section.
- Update the line in `docs/game-design.md` that SPEC-119 added next to the red dot, marked "придумал Claude, проверить с детьми".

## Out of scope
- How rewards are earned.
- The album's dot.
- The map jump.

## Acceptance criteria
1. **The card opens.** After a reward is earned (set with `__bb`), opening the Wardrobe tab opens the card. It holds the item's name, and its owner for Dad's item. The red dot is gone, and nothing is put on yet. Playwright, desktop and phone 667.
2. **Try it on.** It wears the newest item and closes the card.
3. **OK closes it.** So do a tap beside the card and Back. Each leaves the worn items unchanged. Reopening the tab, or the shop, shows no card.
4. **Many items.** More than 3 new items show the 3 newest and the "+K more" line.
5. **No new item, no card.** The wardrobe is unchanged. Keep SPEC-119's tests of this and of the album's "Try it on" order, adapted to the card.
6. **Badges gone.** No badge is drawn, and the SPEC-119 badge tests are removed or replaced. `tests/i18n.spec.js` passes.
7. **Audit.** `tests/audit-screens.js` gets the card's states: one item, a Dad item, and four items with "+1 more". They replace the badge states. Run `PW_FONT=ci npx playwright test tests/layout-audit.spec.js`.
8. **Docs.** The `game-design.md` line and a CHANGELOG line.
