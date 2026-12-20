# SPEC-109 — Coins for actions, visible coins, the contest and its badges

Status: done (merged by "Merge SPEC-109", see git log)
Complexity: L
Branch: SPEC-109-coins-contest
Decided by: the kids and Andrei, 2026-12-19 — the coins for a hug (+2), a rescue (+2), the last hug (+3), coins popping over the head, the per-player counts, the two badges worth +3 each, bots in the contest, online too. Claude: the tie rule, the compact win screen, the names of the rows and the code shape.

## Description
Every hug a player makes now gives +2 coins, every rescue of a friend (a player or a bot) +2, and the hug that makes Dad kind +3 more. The coins pop up over the head of the player who earned them ("+2", "+3"), float up and fade, with the coin sound — on every screen of an online room too. At the end of a won level the win screen shows how each player did (hugs, rescues, coins) and two badges, "Most hugs" and "Best rescuer", worth +3 coins each. Bots take part in the contest but earn no coins: a badge of a bot shows the bot's name and nobody is paid for it.

## Goal
- The kids see what they earn at the moment they earn it, and compete at the end of every won level.
- The same rules and the same numbers in a single game, with two players on one device, and online (the Room counts, every kid keeps his own coins).

## Context
- Today: `REWARD.PER_HUG` = 1, paid at the end of a level by `computeReward` as the line `hugs` (`stats.playerHugs`), also when a kid leaves early (`leaveLevel` → `giveReward(false)`). Star coins are paid when picked up. Practice (tutorial) games pay nothing.
- `rules.js` `hug()` counts `stats.hugs` / `stats.playerHugs`, logs the event `hug`; `updateDowned` logs `rescued` (`who`, `by` = the helper's kind); `levelResult` + `perSlotCounts` give the result (stats for the reward, `perSlot` for display and the Room).
- Online: `online/src/sim.js resultsOf` builds one `result` per kid (lines paid into his save, `coins`, `reward.parts`); `src/core/snapshot.js decodeResult` is the client's one reader. Cosmetic effects (`pop`, `sfx`) of the Room's game reach every client in the snapshots.
- Art: `art/56_icons_contest.webp` (green chroma, 5 pictures): the hug medal, the rescuer medal, a house with Zzz, a grey house, a coin with sparkles. The houses are for SPEC-110.

## Out of scope
- The loss and the 3 rests (SPEC-110), the yellow snake.
- Coins for pushes, kisses, items; a ranking across levels; saving the counts.
- A pop for the badges at the end (they are on the win screen).

## Rules (kids' decisions in game-design.md, "решение детей, 2026-12-19")
1. **Hug** +2 (`REWARD.PER_HUG`), **rescue** +2 (`REWARD.PER_RESCUE`, the helper is a player; the downed kid is a player or a bot; a rescue kit is not a rescue), **last hug** +3 more (`REWARD.LAST_HUG`, only when the player's hug takes the last heart), **badge** +3 each (`REWARD.BADGE`). Bots earn nothing.
2. **Paid:** hugs, rescues and the last hug at the end of the level as before — also when the kid leaves early (the last hug is a win by itself: the level is won when it happens); badges only on a win. Practice games pay nothing and show no coins. The coins of the badges and the last hug are lines of the win screen like the hugs.
3. **Visible:** a hug pops "+2" over the hugger's head (and "+3" above it for the last hug), a rescue pops "+2" over the helper's head; the sound is `coin`. Only players: a bot's hug or rescue pops nothing. The core emits it (a plain `pop` + `sfx` effect), so every client of an online room sees the others' coins.
4. **Counts:** per slot (player or bot): hugs, rescues, and for a player the coins his actions and badges earned (`hugs × 2 + rescues × 2 + last hug × 3 + badges × 3`; star and rain coins are not in it).
5. **Badges:** "Most hugs" (the most hugs) and "Best rescuer" (the most rescues), among all the kids of the level, bots included. Tie: every kid with the best count gets the badge (a player among them is paid); nobody gets it when the best count is 0. A badge held only by bots pays nobody and is shown with the bot's name.

## Win screen (compact layout, Claude's decision)
- The reward lines gain `rescues`, `lastHug`, `badges` (a line is not shown when it is 0), so up to 9 lines: their rows get a smaller step when they do not fit (the font does not shrink below the floor).
- A **contest block** lists the contestants that matter: every player and every bot that holds a badge, one row each: name, 🤗 hugs, 🩹 rescues, 🪙 coins (players only) and the medal(s) won. On a phone it is in the left column under the three checks, on a computer under them too (the win sheet is taller). When the rows do not all fit at the readable size, the rows of this device's players come first and a "+N" ends the block.
- Medals are the pictures `badge_hugs` / `badge_rescue` of the new sheet (lazy, listed in the win screen's art), with a code-drawn fallback (the 🏅 emoji). There is no room on a phone for a caption ("Most hugs" / "Best rescuer"): the medals are shown by picture, and the reward line is called "Medals". This device's kid comes first in an online room (the result names his slot).
- The sheet's budget: the sheet is named for the two medals only (the budget of the assets, 5900 KB, has about 7 KB left); the houses and the coin sparkles stay unnamed for SPEC-110, which needs budget.

## Acceptance criteria
1. `REWARD` has `PER_HUG: 2`, `PER_RESCUE: 2`, `LAST_HUG: 3`, `BADGE: 3`; `game-design.md` names them as kids' decisions and the numbers section is regenerated. → test: `tests/core/contest.test.mjs` "the numbers of the contest"
2. A player's hug emits a `+PER_HUG` pop over his head with the `coin` sound; the last heart adds a `+LAST_HUG` pop; a bot's hug and a practice game's hug emit none. → test: `tests/core/contest.test.mjs` "a player's hug pops coins over his head, a bot's does not"
3. A player's rescue emits a `+PER_RESCUE` pop over the helper; a bot helper and a practice game pop nothing; `stats.playerRescues` counts player rescues only. → test: "a rescue pops coins over the helper"
4. `levelResult` (win) carries `stats.playerRescues`, `stats.lastHugs`, `stats.badges`, per-slot `rescues` / `lastHugs`, and `contest` (`badges` + `rows`); a loss carries no contest. → test: "the result carries the counts and the contest"
5. Badge rules: the most hugs / most rescues, all tied kids, none at best 0; players are paid, bots are shown only. → test: "badges: ties, zero, bots"
6. `computeReward` pays hugs, rescues, last hug and badges as lines in this order (…, `star`, `hugs`, `rescues`, `lastHug`, `badges`, `rain`, `rests`); a loss pays hugs and rescues only. → test: `tests/core/contest.test.mjs` "contest lines of computeReward, in order; a loss pays hugs and rescues only"
7. Leaving a level early pays the hugs and rescues made so far, no badge. → test: `tests/economy.spec.js` "SPEC-109: leaving a level early pays the hugs and the rescues made so far, no last hug and no badge"
8. The win screen (phone 667×375 and 640×360, desktop) shows the contest block and the new lines without overlaps, in four languages, with the wide-font factor, also with the most lines and the longest names; the medal pictures have a fallback. → test: `tests/economy.spec.js` "the win screen lists each reward line and fits" (desktop and phone), `tests/layout-audit.spec.js` (new states in `tests/audit-screens.js`)
9. Every new text is in en, es (voseo), pt (você) and ru. → test: `tests/economy.spec.js` "every win-screen text is in every language", `tests/i18n.spec.js`
10. Online: the Room's result has per-slot lines `hugs`, `rescues`, `lastHug`, `badges`, `coins` with the same fields, `reward.parts` and `reward.contest` for every kid; the friends are paid their own actions; a bot's badge pays nobody; `decodeResult` keeps (and checks) the new fields and drops what lies. → tests: `tests/online/sim.test.mjs` "SPEC-109 AC 10" and the rewards test, `tests/online/rewards.test.mjs`, `tests/core/online-decode.test.mjs` "SPEC-109: decodeResult keeps the contest rows"
11. Online: coins popped by a remote kid reach every client (the pop is a cosmetic event of the Room's snapshot). → test: `tests/online/sim.test.mjs` "SPEC-109 AC 11"
12. `COMPAT.version` is raised and `COMPAT.probe` re-pinned; CHANGELOG "Online: older versions must update". → test: `tests/core/compat.test.mjs`
13. The art: sheet `56_icons_contest.webp` is in `scripts/assets.json` (the two medals named; the houses and the coin sparkles stay unnamed for SPEC-110, the assets budget has no room for them yet), `npm run assets` is run. → test: `tests/assets.spec.js`, `tests/art.spec.js`
14. Balance: the report is run; any `REWARD` / price change that the red targets need is within the limits of `game-design.md` and reported. → `reports/balance.md`

## Implementation steps
1. Failing core tests (AC 1–6), then `config.js`, `rules.js` (hug, rescue, `levelResult`), the new `core/contest.js`, `progress-rules.js`.
2. The client: i18n, `win.js`, art, `payout.js` (nothing new for a local game: the lines are in `computeReward`), tests of the win screen and `tests/audit-screens.js`.
3. Online: `sim.js`, `snapshot.js` decoders, protocol, tests, COMPAT.
4. Docs, CHANGELOG, determinism, balance.

## Numbers and texts
| CFG / I18N key | value | en | es | pt | ru |
|---|---|---|---|---|---|
| `REWARD.PER_HUG` | 2 | | | | |
| `REWARD.PER_RESCUE` | 2 | | | | |
| `REWARD.LAST_HUG` | 3 | | | | |
| `REWARD.BADGE` | 3 | | | | |
| `rw.rescues` | | Rescues | Rescates | Resgates | Спасения |
| `rw.lastHug` | | Last hug | Último abrazo | Último abraço | Последняя обнимашка |
| `rw.badges` | | Medals | Medallas | Medalhas | Медали |

## Docs to update
game-design.md (the rules, the numbers), architecture.md (module row `core/contest.js`) and the reference files (`core-systems.md` coins economy, `online.md` result), CHANGELOG.md.
