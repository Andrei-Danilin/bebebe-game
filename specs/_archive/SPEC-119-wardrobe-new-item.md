# SPEC-119 — The wardrobe shows which item is new

Status: done (merged by "Merge SPEC-119", see git log)
Complexity: S
Branch: SPEC-119-wardrobe-new-item
Decided by: Andrei, 2026-12-21. He tested on a Samsung A20 with the app. His words: "the Wardrobe showed red, but it is unclear what was added; it must be shown explicitly". The look and the words were designed by Claude; check them with the kids.

## Description
The red dot on Character and on the Wardrobe tab (`rewardDot`, `src/client/rewards.js`) says that a reward accessory was earned and not yet seen. The reward is a full album page or 4/8/12 secrets.

Today, opening the Wardrobe tab clears the dot at once (`openedWardrobe` → `markSeen("wardrobeAt")`), and nothing on the tab says which item is new.

From now on:
- **A new-items list is taken when the tab opens.** When the Wardrobe tab opens, the game first takes the list of accessories that this device can wear and that were earned after `seen.wardrobeAt`. Only then does it mark them seen as today. The list lives in client state (`ui`) while the shop is open.
- **The badge.** For each column (a Little One, or the Big One) that owns a new item, the wardrobe draws a clear badge on that column's accessory row: "★ New: <item name>".
  - The item name comes from the existing name object, in four languages.
  - The badge uses a new I18N key `wardrobeNew` in en/es/pt/ru, for example en "★ New: {name}", es "★ Nuevo: {name}", pt "★ Novo: {name}", ru "★ Новое: {name}".
  - It fits the role sizes of the layout audit.
- **The newest item is tried on.** The newest new item is put on in that column's preview, as the album's "Try on" button does today. Reuse that code path; do not write a second one.
- **The badge stays while the player is on the Wardrobe tab.** It goes when the shop closes. When the player comes back later, there is no badge and no dot, since the item is already seen.
- With no new item, the wardrobe looks exactly as before.

## Context
- `src/client/rewards.js`: `newestWearable`, `rewardDot`, `openedWardrobe`.
- `src/core/progress-rules.js`: `earnedAt`, `newestReward`. Add a pure helper next to `newestReward` that lists the wearable rewards earned after a time, and make `newestReward` reuse it, or the helper reuse it: one way only.
- `src/client/ui/character/wardrobe.js`: `slotText`, and the drawing of the extra-slot row (`EXTRA_SLOTS` / `DAD_EXTRAS`).
- The album's "Try on" flow: grep `tryOn` and "Примерить" in `src/client/ui/character/album.js`.
- `docs/game-design.md` line about the red dot (≈354): extend it, marked "придумал Claude, проверить с детьми".

## Out of scope
- The jump to the new world's map. Andrei checked it: no code moves there by itself. It was a late Back press on a slow phone.
- The album dot.
- How rewards are earned.

## Acceptance criteria
1. **The pure helper.** It lists the new wearable rewards earned after a given time, and respects `entitlement`. → core test.
2. **The badge.** After a reward is earned (set with `__bb`), opening the Wardrobe tab shows the badge with the item's name in the right column. The dot is gone, and the item is worn in the preview. → Playwright test. Expose the badge list on `__bb` if needed, and add it to the `bb-keys` fixture.
3. **Badge lifetime.** It stays across a redraw and a tab switch while the shop is open. It is gone after the shop is closed and opened again. → test.
4. **No new item, no change.** → test.
5. **Four languages and the audit.** `tests/i18n.spec.js` passes. The layout audit gets a wardrobe state with a badge in `tests/audit-screens.js`. Run it as `PW_FONT=ci npx playwright test tests/layout-audit.spec.js -g "wardrobe"`, or the full audit if no filter works.
6. **Docs.** `game-design.md` line and a CHANGELOG line.
