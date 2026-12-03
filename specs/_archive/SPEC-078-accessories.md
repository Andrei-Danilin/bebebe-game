# SPEC-078 — Accessories for the kids and for Dad, earned from the album and the Book of secrets

Status: done (merged by "Merge SPEC-078", see git log)
Blocked: after SPEC-076 and SPEC-077 merge; art: sheets 50 and 51 in `art-inbox/`, checked 2026-12-01
Complexity: M
Branch: SPEC-078-accessories
Decided by:
- **Andrei (2026-12-01):** idea 4 — "finds can be worn by the kids or by Dad: funny glasses, a moustache, a crown; you see it in the game at once and want to show it to friends online".
- **The kids (SPEC-009, unchanged):** clothes are bought with coins; simple ones are free. This spec adds a different kind: accessories that **cannot be bought**, only earned from the album and the Book — so the coins economy and the balance stay as they are.
- **Claude (check with the kids):** the slot, the sixteen items, which page gives what, the names, where they sit on the 3D models.

## Description
In the wardrobe each kid gets a new row, "Extra" (a face or neck thing worn with any hat), and Dad's column gets an "Extra" row too, worn on top of any of his looks. The items are earned: completing a world page of the sticker album gives one thing for the kids and one for Dad (star sunglasses and a party hat for the Park, and so on), and the Book of secrets gives three more at 4, 8 and 12 secrets. A locked item shows its silhouette and says where it comes from. What you wear is seen in the game, on the win screen, and by friends online.

## Goal
- A new kids' slot `extra` (8 items + none) and a Dad slot `dadExtra` (8 items + none), drawn in 3D by code and as wardrobe pictures.
- Items are granted by rewards only (never sold, never random from bots), kept forever like bought clothes, cleared by reset like them.
- Online friends see each other's extras and the host's Dad extra; older clients do not break.

## Context
- Wardrobe data: `src/core/wardrobe.js` (`HAIRS`, `HATS`, `JACKETS`, `PANTS`, `SLOTS`, `BIG_SKINS`; ids are what the save stores; append only). `glasses` is already a hat and stays one.
- 3D: `src/client/three/characters.js` (`addHair` hats by `look.acc`, `buildLittleModel`, `buildBigModel`); bosses: `three/bosses.js`.
- Wardrobe tab: `src/client/ui/character/wardrobe.js`, `src/client/outfits.js` (try-on, 🎲, `botOutfit`, `makeLook`, `skinSel`).
- Online outfit: `src/client/online/net.js` (the outfit he wears is sent; the server clamps to the shop's lists), `online/` server, compat rules SPEC-060.
- Save: owned lists `OWN_LISTS`, outfits per player, merge / code / reset (SPEC-025 / 066 / 071 / 033).
- Rewards come from SPEC-076 (`albumPageDone(world)`, "Reward: soon" placeholder) and SPEC-077 (`secretsCount`, the three slots on the Book page).

## Out of scope
- Selling accessories for coins or money; new jackets / hats / pants; changes to `WARDROBE_TIERS` or prices.
- Accessories on bosses (a boss keeps his own look so the kids recognise him) and on bots.
- Animated accessories beyond a simple bob (no physics).

## Acceptance criteria

### A. The items (`EXTRAS` and `DAD_EXTRAS` in `wardrobe.js`, `{ id, from, name }`, `from` = `"page:<world>"` or `"secrets:<n>"`)
1. **Kids, slot `extra`** (worn with any hat; a hat that covers the face part wins: `pirate` hides the snorkel mask's top strap only):
   | id | from | en | ru | sits |
   |---|---|---|---|---|
   | none | free | None | Ничего | |
   | starshades | page:park | Star sunglasses | Очки-звёздочки | eyes |
   | facepaint | page:field | Team face paint | Боевая раскраска | cheeks (two stripes, world green / white) |
   | moustache | page:city | Funny moustache | Смешные усы | under the nose |
   | noseglasses | page:school | Nose glasses | Очки с носом | eyes + nose |
   | snorkel | page:beach | Snorkel mask | Маска с трубкой | eyes, tube up the side |
   | scarf | page:winter | Winter scarf | Тёплый шарф | neck, one end hanging back |
   | clownnose | secrets:4 | Clown nose | Нос клоуна | nose (red ball) |
   | cupcakehat | secrets:12 | Mini cupcake | Мини-пирожное | top of the head, small, beside any hat |
2. **Dad, slot `dadExtra`** (on top of any of his six looks; per-look offsets in `LOOK.DAD_EXTRA` so it sits right on the ogre, robot and bear heads too):
   | id | from | en | ru |
   |---|---|---|---|
   | none | free | None | Ничего |
   | partyhat | page:park | Party hat | Праздничный колпак |
   | sweatband | page:field | Sweatband | Спортивная повязка |
   | chefhat | page:city | Chef's hat | Поварской колпак |
   | gradcap | page:school | Graduation cap | Шапочка выпускника |
   | lei | page:beach | Flower necklace | Цветочные бусы |
   | earmuffs | page:winter | Earmuffs | Наушники-грелки |
   | curlers | secrets:8 | Hair curlers | Бигуди |
   | cupcakecrown | secrets:12 | Cupcake crown | Корона-пирожное |
   → test: `tests/accessories.spec.js` "16 items, each with a reward source, a picture and a 3D part"

### B. Earning
3. **A complete world page** (SPEC-076 AC 12) grants that world's two items at once: on the album page the "Reward: soon" line becomes the two pictures with "New in the wardrobe!" and a "Try it on" button (opens the wardrobe on the Extra row of player 1, the item tried on). **4, 8 and 12 secrets** grant theirs the same way on the Book page (SPEC-077 AC 17).
4. Granted items go to `progress.owned.extra` / `owned.dadExtra`. **The grant is recomputed on every load and merge** from the finds and secrets (a page complete but the item missing → granted), so a progress code or a merged copy never leaves a reward out. Items are never taken away except by Reset / Erase.
5. The red dot on the Character button (SPEC-076 AC 10) also shows for a new reward until the wardrobe is opened.

### C. The wardrobe
6. Each kid column gets a fifth row **"Extra"**, Dad's column a second row **"Extra"** under his look; the same ◀ ▶ listing and try-on as the other rows. A locked item: its picture as a silhouette in the slot line, and instead of "🔒 Take for 🪙 N" the line "Complete the Park page of the album" / "Find 8 secrets" — **no buy button**. A world closed by purchase: the same line with 🎁 (no price).
7. 🎲 picks extras only from the owned ones (and none). Bots never wear extras (`botOutfit` unchanged). The Progress page "Clothes: n / m" counts the extras in m and the owned ones in n.
8. The kid's extra shows in the 3D preview, in the game, on the win screen and in the online lobby slots; Dad's extra in the game, the wardrobe preview and the win / lose screens, not on boss levels.

### D. Online
9. The online outfit message carries `extra` (each kid) and the host's `dadExtra`; the server accepts only known ids and only for that slot (unknown → none), like the other wardrobe ids. A client that does not know the fields ignores them; a new client meeting an old one shows none. → test: `tests/online-compat.spec.js` "an old client and a new one share a room with extras"

### E. Save
10. `outfits[p].extra` and `big.extra` by id (missing / unknown → none); owned lists as above; merge = union; reset clears them (undo restores), Erase erases. → test: `tests/save.spec.js` "extras: grant on load, merge, reset, broken field"

### F. Audit
11. `tests/layout-audit.spec.js`: the wardrobe with the Extra rows (locked, owned, worn) on phone and desktop, the album page with the reward shown, the Book page with the three reward slots — all languages and sizes; `npm run shots` shows the 3D previews of every extra on a kid and on each of Dad's six looks (one sheet) so Andrei and the kids can check the fit.

## Implementation steps
1. Failing tests (AC 1–2 data, 4 grant, 10 save), then the data, the grant function in the core (`rewardsOwed(progress)`), the save fields.
2. 3D parts in `characters.js` (kids) and for Dad (all six looks; the offsets in `LOOK.DAD_EXTRA`), the previews sheet.
3. Wardrobe rows, locked lines, 🎲, Progress count (AC 6–8).
4. Import sheets 50–51; album and Book reward strips (AC 3, 5).
5. Online fields and server validation (AC 9) — server deploy rides the normal release; compat test.
6. Audit lines, i18n (four languages, fitting), docs, CHANGELOG.

## Numbers and texts
| CFG / I18N key | value | en | ru |
|---|---|---|---|
| `CFG.SECRET_REWARDS` | [4, 8, 12] | | |
| `extraRow` | | Extra | Аксессуар |
| `rewardNew` | | New in the wardrobe! | Новое в гардеробе! |
| `rewardTry` | | Try it on | Примерить |
| `extraFromPage` | | Complete the {world} page of the album | Собери страницу «{world}» в альбоме |
| `extraFromSecrets` | | Find {n} secrets | Найди {n} секретов |
| item names | | see AC 1–2 | see AC 1–2 |
(es, pt by the run, fitting. The 3D colours follow the pictures of sheets 50–51.)

## Art
Sheets 50 (kids' extras, 8) and 51 (Dad's extras, 8). The 3D parts are built by code to match the pictures (like the hats). Prompts: `docs/ART-PROMPTS-076-078.md`.

Sheets 50 and 51 were accepted by Andrei on 2026-12-01 as they are, although some items differ from the prompts: cut the sprites from the sheets as drawn and build the 3D parts to match the pictures, not the prompt text.

## Docs to update
`docs/game-design.md` → "Наряды": the Extra slot, the sixteen items, "earned, never sold" (and why: the kids' coin economy is unchanged). `docs/architecture.md`: the new slots, `rewardsOwed`. CHANGELOG: "Earn funny accessories for the kids and for Dad from the album and the Book of secrets".
