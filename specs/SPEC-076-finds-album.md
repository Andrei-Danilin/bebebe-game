# SPEC-076 — Hidden finds on levels and the sticker album

Status: ready (Andrei 2026-12-01: earned-only accessories — yes; finds online too — yes, if not too hard; Album as a Character tab — yes)
Blocked: after SPEC-074 and SPEC-075 merge; art: sheets 45–48 and 52 in `art-inbox/`, checked 2026-12-01
Complexity: L
Branch: SPEC-076-finds-album
Decided by:
- **Andrei (2026-12-01):** from the list of seven reward ideas he picked 2 (a sticker album with empty silhouettes: "3 of 20 left"), 3 (hidden secrets on levels that reward exploring, not only running), 4 (outfits from finds: SPEC-078) and 6 (joke Easter eggs and a "Book of secrets": SPEC-077). Kid-friendly, no pressure mechanics (no timers, no daily rewards, no streaks, nothing that can be lost).
- **Claude (check with the kids and Andrei):** how many finds, which levels, where they hide, how they are shown, the album layout, the names, the texts, the numbers.

## Description
On some levels a sticker is hidden: behind a bush, in a dead-end corner, behind a house. When the player comes close it sparkles; running over it picks it up ("Found it!") and it is kept at once, even if the level is lost. All stickers go into a sticker album, one page per world, with grey silhouettes for the missing ones and, under each silhouette, the level where it hides. The level card shows a small sticker slot, so the kid knows a level still hides something.

## Goal
- 36 stickers (6 per world) are hidden on fixed levels, one per level, and can be found by players (not bots).
- A found sticker is saved immediately, survives a lost level, travels with the progress code and merges like the other owned things.
- The album shows what is found and where the rest hide; the level card and the map show which levels still hide a sticker.
- The map of a level does not change (same seed, same layout, same fairness checks).

## Context
- Levels: `src/core/level/` (generator, fairness rules SPEC-002), seed per world and level (`WORLD_SEED`), world tricks are placed on the ready map without changing it (`src/core/tricks/`, SPEC-042) — the find spot is placed the same way, with its own RNG, after the tricks and world items.
- Pickups and bonus stars: `src/core/pickup.js`, `G.bonusStars` (`game.js`); 3D items: `src/client/three/worlditems3d.js`.
- Save: one record `bebebe-save` (`src/client/save.js`, SPEC-025 / 066 / 071): owned lists, `seen`, merge of two copies (union), the copy comparison (`stars, owned, coins`), progress code. Reset progress with undo (SPEC-033).
- The character screen tabs: `SHOP_TABS = ["progress", "items", "wardrobe", "upgrades"]` (`flow.js`), drawn in `ui/character/tabs.js`; the Progress page `ui/character/progress.js`.
- The level card (SPEC-041) and the map stops (`ui/map.js`, `ui/stop.js`).
- Full game (SPEC-045): with `CFG.MONETIZATION.enforce` only the Park is free; a world closed by purchase shows 🎁 and opens the "Full game" card ("ask a grown-up"), never a price.

## Out of scope
- The Easter eggs and the Book of secrets (SPEC-077); the accessories given for full album pages (SPEC-078) — this spec only fires the event `albumPageDone(world)` and shows "Reward: soon" on a full page until SPEC-078.
- Finds in practice / tutorial games and in the boss coin rain.
- Coins for finds (the sticker is the reward; no change to the economy or the balance report).
- Any change to the level generator, the fairness rules, Dad, the bots or the autopilot.

## Acceptance criteria

### A. Where the stickers hide
1. **6 stickers per world, 36 in all** (`CFG.FINDS.list`: `{ id, world, level }`), on levels **3, 6, 9, 12, 15, 18** of every world — one per level type block (glade, village, river, rooms, arena, maze). No sticker on level 1 (the kids' drawing) or 20 (boss + coin rain). → test: `tests/finds.spec.js` "36 finds, 6 per world, fixed levels"
2. **The spot is fixed per level**: picked from the ready level with its own RNG seeded by world and level (`findSeed`), after the tricks and world items, so building the level twice gives the same spot and the map, tricks and items are byte-identical to today. → test: "the map is unchanged by finds" (snapshot of the grid of all 36 levels before / after)
3. **A hiding spot** (rules by Claude, `CFG.FINDS.spot`): a free cell reachable by the kids, not in either house, not on a door apron, not on a trick (puddle, sprinkler circle, truck loop, wave strip), at least `minFromKids` = 8 cells (path) from the kids' door, and the best-scoring of: next to a bush (inside it when the bush cell is walkable), in a dead end or corner (≥ 3 blocked neighbours), behind a building / wall seen from the kids' house. If no cell scores, the free reachable cell farthest from the kids' door. → test: "every find spot is reachable and hidden" (all 36: reachable, outside houses and aprons, score > 0 on at least 30 of 36)

### B. In the level
4. **Hidden until close**: the sticker (its own picture on a white paper edge, upright, slowly turning, `LOOK.FINDS`) is drawn only when a player is within `showR` = 3 cells; between 3 and `glintR` = 6 cells a small sparkle (`fx_sparkle`) blinks over the spot every `glintEvery` = 2.5 s. Bots never pick it up and never walk to it. Not on the minimap.
5. **Pick up**: a player on their feet (ok, not down / home / rest) touching the spot picks it up: "Found it!" banner for 2 s (the place of the "Dad heard you" plate, never over the hero), a sticker sound, the sticker flies to the top corner and fades. Both players in a two-player game see it; it counts for the device. → test: "a player picks up the find; a bot does not"
6. **Kept at once**: the find is written to the save the moment it is picked up (not at the win). Losing, pausing to the map or closing the tab after the pickup keeps it. A find already in the album is **not placed** again on that level. → test: "a find survives a lost level"
7. No finds in practice / tutorial games or during the coin rain; `CFG.FINDS_ON` switches them off. Online rooms: see AC 7a–7e.

### B2. Online rooms (Andrei, 2026-12-01: "if it is not hard, let them be online too")
7a. **The room places the find** of the level the host chose, with the same `findSpot` (core module, so the server and the clients agree without sending the map). Nothing extra is needed for it; a friend with the free version can find a sticker of any world the host picked (it is their sticker, kept like any find: SPEC-045 locks worlds, not stickers).
7b. **Each kid has their own copy of the find** (no stealing between friends): every kid who does not have that sticker yet sees it and can pick it up; when one picks it up it disappears only for them. On join each client sends the ids of the finds it owns (only ids from `CFG.FINDS.list`, clamped like the outfit, SPEC-013 AC 11); the server keeps a per-slot `findTaken` flag and does not place the find for a slot that owns it.
7c. **The pickup is decided by the server** (the same touch rule as AC 5, on its own step) and sent to that slot as an event `found { id }`; the client writes it to the save at once (AC 6) and shows "Found it!". Friends see a small "{name} found a sticker!" line (the place of the room's join / leave lines) — no picture of where.
7d. **Leaving or a lost connection** after the event keeps the find (it is already in the save); an event lost with the connection is resent on reconnect (SPEC-062 resume) while the slot's `findTaken` is set and the client has not acknowledged it.
7e. **Compat** (SPEC-060): the protocol version goes up by one minor step; an older client in the room sees no find and the room still plays; a newer client in an older server's room sees no find. The online lobby map (SPEC-050) shows the sticker slot of the chosen level as on the level card (AC 8).

### C. The level card and the map
8. **Level card**: a level that hides a sticker shows a small slot next to the stars — the grey silhouette while it is missing, the sticker in colour once found. Levels without a sticker show nothing. → test: layout audit lines (see E)
9. **Map**: a stop whose sticker is found gets a tiny sticker corner (the found sticker, 0.35 of the stop); a stop still hiding one shows nothing (no nagging marks). The world title shows "🔍 n/6" next to "⭐ s/60" (the magnifier picture, not the emoji).

### D. The album
10. **A new character tab "Album"** (`SHOP_TABS = ["progress", "album", "items", "wardrobe", "upgrades"]`, tab picture `ui_album`), and on the Progress page a line "Album: n / 36" that opens it. On a new sticker since the album was last opened, a small red dot on the Character home button and on the tab (`seen.albumAt`). → test: `tests/album.spec.js` "the dot shows after a find and goes away when the album opens"
11. **One page per world** (six pages; ◀ ▶, arrows, swipe, LB / RB like the story; the page of the last world played opens first): a scrapbook page on the notebook paper (`album_page` art when present, else the paper card), the world picture and name, "n / 6", and six slots in a 3 × 2 grid. A found sticker sits in its slot, slightly tilted, with tape corners; a missing one is its dark grey silhouette (the sticker picture tinted `LOOK.FINDS.silhouette`) with "Level 6" under it. A tap on a found sticker shows it big with its name; on a missing one, "Hidden on level 6 of the Park. Look around!".
12. **A full page** (6 / 6) gets the world's gold stamp "Complete!" and fires `albumPageDone(world)` once (for SPEC-078); until SPEC-078 the bottom of the page says "Reward: soon".
13. **A world closed by purchase** (`enforce` on): its page shows the silhouettes with the 🎁 picture instead of level numbers; a tap opens the same "Full game" card as the map (SPEC-045 rule: no price, no buy button, "ask a grown-up"). A world closed by progress shows silhouettes and "Finish the Park to open the Football field!" (the `worldOpen` text).
14. **The page after the last world** is the "Book of secrets" from SPEC-077; until then the album has six pages.
15. Keyboard / gamepad: ←/→ pages, arrows move a highlight over the six slots, Enter / A shows it big, Esc / B back.

### E. Save, transfer, reset
16. **Save**: `progress.finds: { <id>: <ISO date> }` and `seen.albumAt`. An old save without the field = nothing found. A broken field → nothing found, the game does not break (SPEC-066 rules). → test: `tests/save.spec.js` "finds load, merge and survive a broken field"
17. **Merge** (two tabs / two copies, SPEC-071): union of finds (earliest date kept). The copy comparison counts finds after owned items: `[stars, owned + finds, coins]`.
18. **Progress code**: the finds travel with it (SPEC-025 code format version +1; an old code imports with no finds; a new code into an old build is refused with the existing "update the game" message).
19. **Reset progress** clears the finds too (and undo brings them back, the SPEC-033 flow unchanged); "Erase everything" erases them.

### F. Tests and audit
20. `tests/layout-audit.spec.js` (`SCREENS`): the album page empty, half full, full; a closed (🎁) page; a sticker shown big; the level card with a missing and with a found sticker; the "Found it!" banner on the phone — in all four languages and sizes (`npm run shots`).
21. `tests/finds.spec.js`: AC 1–7 via `__bb.finds` (`{ spot, found, list }`) and `__bb.warpTo(cell)` (exists for tests) — pick up, bot not, kept after a loss, not placed again, none in practice / rain.
21b. `online/` tests (the server's own suite): the spot equals the client's for all 36 levels; two slots each pick up their own copy; a slot that owns the sticker gets none; the event is resent after a reconnect; an old client joins and plays. `tests/online-compat.spec.js`: "an old client in a room with finds".
22. The balance report (`npm run balance`) is unchanged within its noise: finds touch no rule.

## Implementation steps
1. Failing tests for AC 1–3 (data + spot), then `CFG.FINDS`, `findSeed`, `findSpot(level)` in `src/core/finds.js` (core module, no DOM).
2. Failing tests for AC 4–7, then the pickup in the core (`G.find`, event `found`), the client save write, the 3D sticker and the sparkle, the banner.
2b. Failing tests for AC 7a–7e, then the room: placing, per-slot copies, the `found` event, resend, compat; server deploy rides the normal release.
3. Failing tests for AC 16–19, then the save field, merge, comparison, progress code, reset / undo.
4. Import the art sheets (`npm run assets` with the new entries in `scripts/assets.json`); the album tab and pages, the Progress line, the dot (AC 10–15).
5. Level card slot and map corners (AC 8–9).
6. Layout audit lines, i18n in all four languages (each fitting its SPEC-074 role size), docs, CHANGELOG.

## Numbers and texts
| CFG / I18N key | value | en | ru |
|---|---|---|---|
| `CFG.FINDS.levels` | [3, 6, 9, 12, 15, 18] | | |
| `CFG.FINDS.spot.minFromKids` | 8 cells | | |
| `LOOK.FINDS.showR` / `glintR` / `glintEvery` | 3 / 6 cells / 2.5 s | | |
| `foundIt` | | Found it! | Нашёл! |
| `albumTab` | | Album | Альбом |
| `albumCount` | | Album: {n} / {m} | Альбом: {n} / {m} |
| `albumLevel` | | Level {n} | Уровень {n} |
| `albumHint` | | Hidden on level {n} of {world}. Look around! | Спрятана на уровне {n}: {world}. Поищи! |
| `albumDone` | | Complete! | Собрано! |
| `albumRewardSoon` | | Reward: soon | Награда: скоро |
(es, pt by the run in the game's voice: es Argentina "vos", pt Brazil; each fits its role size.)

**Sticker names** (Claude; the kids may rename): see the art prompts, sheets 45–47 — one line per sticker in `CFG.FINDS.list` with `name` in en / es / pt / ru.

## Art
Sheets 45, 46, 47 (stickers, 12 each), 48 (album icons: `ui_album`, `ui_secrets`, `ui_magnifier`, `stamp_complete`, `sticker_tape`, `secret_unknown`), 52 (`album_page`, the page background). Prompts: `docs/ART-PROMPTS-076-078.md`. Without the art the game draws a coloured paper circle with the sticker's first letter (the existing fallback style).

## Docs to update
`docs/game-design.md`: new section "Находки и альбом" (rules above, who decided what); "Экраны" (the Album tab, the level card slot); "Прогресс" (the save field). `docs/architecture.md`: `src/core/finds.js`, `__bb.finds`. README (players): one line. CHANGELOG: "Hidden stickers on levels and a sticker album".
