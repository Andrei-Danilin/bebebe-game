# SPEC-083 — Accessories of the paid worlds come with the Full game

Status: done (merged by "Merge SPEC-083", see git log)
Complexity: M
Branch: SPEC-083-accessories-purchase
Decided by:
- Andrei (2026-12-03): the accessories of the paid worlds are part of what the purchase sells; close the loophole (BACKLOG row "SPEC-078, decision for Andrei").
- Claude: the rule for the Book's rewards (count only the secrets of worlds this device may play), how a locked one looks, and that the Room's own check waits for SPEC-055.

## Description
Since SPEC-078 a full album page gives two accessories (one for a kid, one for Dad), and 4, 8 and 12 secrets of the Book give more. On a device without the Full game, a page of a paid world can still fill up: from an imported parents' code, a restored copy, or a room hosted by a friend who has the Full game. Then the paid world's accessories are earned and worn, although the world itself shows 🎁.

After this spec, on a device without the Full game (only when the purchase is enforced, `CFG.MONETIZATION.enforce`), an accessory is wearable only if it was earned from worlds this device may play: the Park page (free) and the Book's rewards counted from the secrets of free worlds and of no world. The other accessories show in the wardrobe as locked with 🎁 (the Full game opens them), as the world does, and are never worn, drawn or sent online. Nothing is taken from the save: when the Full game is bought, everything already earned is there at once.

The web beta (enforce off) sees no change.

## Goal
With enforce on and a free device: no accessory of a paid world, and no Book reward that needs a paid world's secrets, can be worn, drawn in play, shown in the menus' showcase or sent in the online look; the wardrobe and the album say 🎁 for them; buying the Full game opens them without any new find.

## Context
- Rewards: `EXTRAS` / `DAD_EXTRAS` with `from` = `"free"`, `"page:<world>"` or `"secrets:<n>"` (`src/core/wardrobe.js:68-95`); `earnedAt`, `rewardEarned`, `rewardsOwed`, `newestReward`, `grantRewards` (`src/core/progress-rules.js:148-165`). `grantRewards` puts earned ids into `p.owned.extra` / `p.owned.dadExtra` at every load and never takes one away.
- Secrets carry their world: `CFG.SECRETS.list` (`src/core/config.js:363-364`): six with `world: null`, `puddles` park, `goal` field, `icecream` city, `statues` school, `surf` beach, `snowdad` winter. `CFG.SECRET_REWARDS` = 4, 8, 12. A free device can find at most 7 (6 + the Park's), so with this spec its 8 and 12 rewards need the Full game, as their secrets do.
- The purchase: `worldOpen(world, p, entitlement)` (`progress-rules.js:190`, reason `"purchase"`), `FULL` / `FREE`; the client asks `entitlement()` / `worldOpenNow` (`src/client/entitlement.js`). `CFG.MONETIZATION = { enforce: false, freeWorlds: ["park"], … }`.
- The wardrobe already marks a reward of a purchase-shut world with 🎁 while it is not earned (`ui/character/wardrobe.js:28-35`); the album's strip and the Book's slots draw the rewards (`ui/character/album.js`).
- Online: `lookMsg` (`src/client/online/net.js`) sends the worn `extra` / `dadExtra`; BACKLOG (SPEC-078 fix check, LOW): it reads `skinSel`, so "nothing unearned is sent" rests on `endTryOn` having run first; build it from `skinKeep`.
- The Room (`online/src/`) takes the look ids as they come. A server check of a joiner's accessories needs the joiner's entitlement, which the Room does not have (only the host's): SPEC-055.

## Out of scope
- The stickers themselves (a free device keeps the stickers it got; the album already shows 🎁 for a paid world's page).
- A server-side check of accessories in the Room (SPEC-055, with the verified purchase).
- Any change with enforce off.

## Acceptance criteria
1. **One core rule.** A pure function in `src/core/progress-rules.js`, e.g. `rewardUsable(p, from, entitlement)`: `"free"` → yes; `"page:<world>"` → earned AND the world is not closed by the purchase (`worldOpen(world, p, entitlement).reason !== "purchase"`); `"secrets:<n>"` → at least n secrets found whose `world` is null or not closed by the purchase. With `FULL` it equals `rewardEarned`. `grantRewards` is unchanged (the save keeps what was earned). → test: `tests/core/` (the rewards tests of SPEC-078) "a paid world's accessory is usable only with the Full game", "the Book counts only the secrets of worlds this device may play", "FULL: usable = earned".
2. **The client asks the rule everywhere an accessory is used.** One client helper (in `src/client/rewards.js` or `outfits.js`) with this device's entitlement; it decides what is worn in play, in the menus' showcase, on the win screen and in `lookMsg`. A worn accessory that is not usable is drawn and sent as `none`; the save's choice is kept (it comes back when the Full game is bought). `lookMsg` is built from the kept look (`skinKeep`), not the tried-on one. → tests: `tests/accessories.spec.js` "enforce on, free device: a paid world's worn accessory is not drawn and not sent online" (the online part through the client's message builder or a local room), "buying the Full game wears it again".
3. **The wardrobe and the album say 🎁.** In the wardrobe an owned but not usable accessory shows locked with 🎁 and the Full game note (the same mark and text as an unearned reward of a purchase-shut world), and "Try it on" / wearing it is refused the way a locked one is. The album's strip of a full paid page and the Book's 8 / 12 slots show their rewards with the 🎁 (a tap opens the Full game card, as the map does), not "New in the wardrobe!". The red dot of new rewards (`newestReward`) counts only usable ones. → tests: `tests/accessories.spec.js` "enforce on, free device: a full paid page's rewards show 🎁 and open the Full game card", "the new-reward dot ignores accessories the device cannot wear"; layout: new lines in `tests/audit-screens.js` ("shop wardrobe (extras: owned, the Full game opens)", "album (the Field full, the Full game opens)", "book (twelve secrets, free device)"), green in `PW_FONT=ci` at 640 and 667.
4. **Nothing changes with enforce off.** → test: the existing SPEC-078 tests stay green unchanged; one test asserts usable = earned with enforce off.
5. Docs: `docs/game-design.md` (the accessories rule: the Park's page and the free secrets give rewards on every device; the paid worlds' rewards and the Book's 8 and 12 come with the Full game: "Andrei, 2026-12-03"), `docs/architecture.md` (the rule's one place), CHANGELOG ("The accessories of the paid worlds come with the Full game"), BACKLOG: strike the decision row and the `lookMsg` row; add for SPEC-055: "the Room checks a joiner's accessories against the joiner's verified purchase".

## Implementation steps
1. Core rule and its tests (AC 1).
2. The client helper; every place an accessory is worn or sent goes through it (AC 2); `lookMsg` from `skinKeep`.
3. Wardrobe, album, Book, the dot (AC 3), the audit lines.
4. Docs.

## Numbers and texts
No new number. Texts: reuse the Full game note and 🎁 of the wardrobe and the album; a new text only if the run finds no fitting one (then in en, es, pt, ru and checked by the layout audit).
