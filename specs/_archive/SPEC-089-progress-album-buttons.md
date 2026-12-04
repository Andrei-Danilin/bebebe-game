# SPEC-089 — Album and Secrets buttons on Progress, a centred sticker title, room for the portrait

Status: done (merged by "Merge SPEC-089", see git log)
Complexity: S
Branch: SPEC-089-progress-album-buttons
Decided by:
- Andrei (2026-12-04, project thread, with screenshots):
  - the title of the big sticker card should be in the middle ("подпись надо бы посередине");
  - remove the Album tab from the top row, and put two buttons on Progress instead: Album and Secrets (a quick way to the Book of secrets);
  - give the Progress portrait room at the top: the head runs into its frame, and the frame runs into the tab row above it.
- Claude:
  - which title is meant (the big card's title, which today is drawn on the left);
  - Progress shows as the selected tab while the Album is open;
  - where the new dot goes;
  - the button texts below.

## Description
The Character screen has five tabs: Progress, Album, Items, Wardrobe, Upgrades. Progress already has a purple "Album: 1 / 36" button, so the Album tab repeats it. The Book of secrets is the last page of the Album, so getting there takes many presses of ▶.

On the big card a sticker or secret opens into, the name ("Happy snail") sits at the top left, while its caption below is centred.

On Progress, the 3D portrait's frame touches the tab row above it. The character's cap touches the top of the picture.

## Goal
- The tab row is Progress, Items, Wardrobe, Upgrades.
- Progress has two buttons: **Album**, which opens the Album where it opened before (the page of the world played last, or the Book when the newest find is a secret), and **Secrets**, which opens it at the Book of secrets.
- The big card's title is centred.
- The portrait has a clear gap above its frame, and the character's head has room inside it.

## Context and acceptance criteria
1. **The big card's title is centred.**
   - The title of the big sticker card and the big secret card (`bigCard` in `ui/character/album.js`, drawn by `dialogCard` of `ui/menu.js`) is centred on the card.
   - It keeps clear of the ✕ button: centre it in the card, and fit it to the width between the two sides that leaves the same room as the ✕ on each side.
   - Add this as one option of `dialogCard` (for example `{ center: true }`), not as a second card function. Other dialogs keep their left title.
   - Tests in `tests/album.spec.js` (or the spec file that tests the big card): the title's x is the card's centre (±2 px) at 1280×720 and 667×375, and the title's box does not overlap the ✕.
2. **No Album tab.**
   - The Character screen's tab row (`shopTabs`, `phoneShopBar` in `ui/character/tabs.js`) shows Progress, Items, Wardrobe, Upgrades, plus the coins.
   - The Album stays a view of the screen (`ui.shopTab === "album"`). Every path that opens it today still works: `openShop(back, "album")`, `setShopTab("album")`, the new-sticker and new-reward paths, `__bb`.
   - While the Album is open, **Progress** is drawn as the selected tab, and pressing Progress goes back to the Progress page.
   - The keyboard and gamepad ← → (`switchShopTab`) still step through the views in order: Progress, the Album and its pages, the Book of secrets, then Items (the Album is no tab of the row, but it is still a stop of the keys).
   - Keep one list of the tabs in the row (for example `ROW_TABS` beside `SHOP_TABS` in `flow.js`, or `SHOP_TABS` without `"album"` plus a separate set of views). Do not filter `"album"` out in several places.
   - The red new dot that was on `tab:album` (`albumDot()` in `ui/screens.js`) moves to the **Progress** tab, together with any dot Progress already has, and onto the Album or Secrets button that leads to what is new (see AC 3).
   - Tests:
     - `tests/accessories.spec.js` or `tests/album.spec.js`: "the tab row has no Album tab; the Album opens from Progress; Progress is selected while it is open".
     - The existing tests that press `tab:album` now open the Album through the Progress button or `setShopTab("album")`.
     - The dot tests move to the new place.
3. **Two buttons on Progress.**
   - In place of the purple "Album: n / 36" button (`progress:album:open`), Progress has two buttons in the same column.
   - **Album** (`progress:album:open`, the album icon, the text with the sticker count as today) opens the Album where it opened before: the page of the world played last, or the Book of secrets when the newest find is a secret (`albumStartPage()`), not always the first page.
   - **Secrets** (`progress:secrets:open`, the Book or secret icon used on the Book page or its page dot, with its count "n / 12") opens the Album at the Book of secrets page.
   - Side by side if both fit the column at the role size in all four languages, otherwise one under the other (the layout audit decides; never shrink the text).
   - Texts (new `I18N` keys where the existing words cannot be reused; reuse `albumTab` and `secretsTitle` if they fit):
     - en: "Album", "Secrets"
     - es: "Álbum", "Secretos"
     - pt: "Álbum", "Segredos"
     - ru: "Альбом", "Секреты"
   - A new sticker puts the red dot on Album, and a new secret puts it on Secrets (`albumDot()` / `newestEntry().secret` in `finds.js` already tell which one).
   - Tests:
     - "Secrets on Progress opens the Book of secrets page".
     - "Album on Progress opens the Album at its start page".
     - The dot test.
     - `tests/i18n.spec.js` for any new key.
4. **Room for the portrait.**
   - On Progress, the portrait card's top edge has a gap below the tab row at least `LOOK.CARD`'s usual gap between cards. Take it from `LOOK` / `CFG`, not a literal.
   - Inside the frame, the character is framed with room above the head: the top of the cap is at least ~6 % of the picture's height below the frame's inner edge, at every checked size (640×360, 667×375, 1280×720). Change the preview camera's framing or the picture's padding in `three/previews.js` or the Progress layout, whichever owns it, as a `LOOK` number.
   - The name label under the picture stays inside the card.
   - Tests:
     - The portrait card's top is below the tab row's bottom by at least the gap.
     - The highest drawn pixel of the character, or the projected top of the head bone, is at least the margin below the frame's inner top. Use whatever `__bb` already exposes for the preview; add a small getter if needed (and its fixture line).
5. **Audit.**
   - `tests/audit-screens.js`: the Character screen lists four tabs; Progress lists its two new buttons; the Album is reached through Progress.
   - `PW_FONT=ci npx playwright test tests/layout-audit.spec.js` is green.
   - Re-pack `tests/shards/plan.json` (`npm run shards`).

## Out of scope
- Anything inside the Album or the Book of secrets pages (the ◀ ▶ arrows and the page dots stay).
- Other dialogs' titles.
- The rest of the Progress page.

## Implementation steps
1. AC 1: the `dialogCard` option and the big card.
2. AC 2: the tab row and the Album as a view.
3. AC 3: the two buttons and the dot.
4. AC 4: the portrait.
5. AC 5: the audit and shards.

Run `npm run precache` after the changes to `src/`, and `npm run prepush` before each push.

## Docs to update
- `docs/game-design.md`: the Character screen's tabs and Progress.
- `docs/architecture.md`: the tab list, if its structure changed.
- CHANGELOG `## [Unreleased]`: "The Album and the Book of secrets open from two buttons on Progress; the Album tab is gone."
