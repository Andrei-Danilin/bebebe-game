# SPEC-110 — The loss comes back: three rests and Dad wins

Status: ready
Complexity: M (+ online and the protocol: the security reviewer joins)
Branch: SPEC-110-loss-after-rests
Decided by: the kids and Andrei, 2026-12-19/20 — the 3 shared rests, the loss at the 3rd, the title "Dad won this time!", the two buttons, the pay of a loss, from level 1 of every world, online too, the 3 little houses, the art. Claude (marked "придумал Claude" in `game-design.md`): the beat before the screen, the layout, the texts under the title, the jingle, the code shape.

## Description
A level allows **3 rests in total for the whole team on one device**. Every Little One counts, players and bots: a kid whom nobody helped up in time and who walks home to rest is one rest. The 3rd rest ends the level: a short beat (the kids see it), then the screen **"Dad won this time!"** (the name of Dad, or of the boss, as on the win screen) with the picture of Dad flexing and the kids laughing on the bench, what the kids earned so far, and two buttons, **Try again** and **Map**. The three little houses in the corner of the screen show the rests: a house with Zzz for a used rest, a grey house for one still left. It works the same online: the room shares the 3 rests, the 3rd one ends the room's game for everyone.

## Goal
- The old rule "there is no loss" (SPEC-035 removed by SPEC-106) is replaced by the kids' rule: three rests lose the level, from level 1 of every world; not in the tutorial and the practice games, not in the coin rain and not after the win is decided (the last hug's end, Dad's kind walk home).
- A lost level pays exactly what leaving a level early pays today.

## Context
- `rules.js updateDowned` counts `G.stats.rests++` and logs `rest` when nobody helped in `DOWN_TIME`; the rescue kit does not count (`useRescueKit`). `winDecided()` = `G.pendingWin > 0`. `computeReward` already has the loss branch (hugs and rescues lines, star coins, no medals, no level line) — what `leaveLevel` → `giveReward(false)` pays.
- SPEC-106 removed the old lose screen, its mode `lose`, its keys, `lose.mp3` (restored from `a209f37f^`: a descending jingle, 4 s) and the texts; the online result decoder already reads `win: false`.
- Online: the Room (`online/src/room.js`) ends a level with `endPlay(true)` when `isOver(game)` (now `phase === "won"`); `resultsOf` builds one result per kid; the view game of a client gets `phase`, `hugs`, `hp` from the snapshot's `hud`.

## Out of scope
- Dad's numbers (nothing is tuned here: the balance report tells how often levels are lost now), the yellow snake (SPEC-111), a story text about the loss.
- A way to get back a rest (the rescue kit stays as it is), a "second chance" after the screen.

## Rules (kids' decisions in `game-design.md`, "решение детей, 2026-12-19")
1. **3 rests in all**, shared by the team of one device; every Little One's rest counts (`CFG.REST_LIMIT`, kids). The rest is what the game counts as a rest today: nobody helped in `DOWN_TIME`; a rescue kit used lying down is not a rest.
2. **The 3rd rest loses the level.** A beat of `CFG.LOSE_BEAT` (1.5 s, Claude): the game stands still, the "out" pop and the lose jingle play; then the lose screen.
3. **A loss pays as leaving early:** hugs and rescues coins (`REWARD.PER_HUG`, `PER_RESCUE`), the star coins already paid when picked up; no medals, no last hug, no level line, no stars. The coin rain is the kids' own and does not exist in a lost level. `COINS_PER_REST` and the "Nobody had to rest" star stay for won levels.
4. **Where:** every level of every world (1…20, bosses too). Not in practice games (`G.tutorialGame`), not in the coin rain, not once the win is decided (`winDecided()`).
5. **Online:** the Room's game has the same rule; the team of the room shares the 3 rests, the 3rd ends the room's game, every kid in the room gets a loss result paid as leaving early (his hugs and rescues). A level lost online opens nothing and moves nobody's map.
6. **The HUD:** the 3 little houses (`ui_house_rest` for a used rest, `ui_house_free` for one left; code-drawn fallbacks), small, in the top right under the team chips on a computer and a phone.
7. **The screen:** title `L().lose(name)` ("Dad won this time!"; the boss name on a boss level, the typed name of Dad otherwise), the picture `lose_scene`, one line under the title, the earned lines (or "No coins this time"), buttons **Try again** (main) and **Map**; online one button, back to the room. Enter / Space / A / Start = Try again, Q / B / Escape = Map.

## Acceptance criteria
1. `CFG.REST_LIMIT` is 3 and `CFG.LOSE_BEAT` 1.5; `game-design.md` names the first as the kids' decision (2026-12-19), the line "Проигрыша нет." is replaced, the numbers section is regenerated. → tests: `tests/core/lose.test.mjs` "the numbers of the loss", `npm run docs:numbers --check`
2. The 3rd rest of the team (players and bots together) starts the beat: `G.phase` `loseBeat`, the game stands still (nothing moves, no timer runs), the `out` pop and the `lose` sound are emitted; after `LOSE_BEAT` the phase is `lost`, a `lose` event is logged and one `result` economy event with `win: false` is emitted. → tests: "the 3rd rest of the team loses, after the beat", "players and bots count together"
3. Fewer than 3 rests: nothing happens; a rescue kit used lying down and a rescue in time are not rests. → test: "two rests and a kit are no loss"
4. No loss in a practice game, in the coin rain, and once the win is decided (hug's end, kind walk): the rest is not even counted there. → test: "no loss in practice, in the rain, or after the win is decided"
5. `levelResult(false)` of a lost level: no contest, `stats.rests` 3, `nobodyOut` false; `computeReward` pays hugs and rescues, no medal, no level line, no stars; the same numbers as `leaveLevel` early. → tests: "a lost level pays what leaving early pays" (core), `tests/economy.spec.js` "SPEC-110: a lost level pays the hugs and the rescues, the same as leaving early"
6. `simRun` ends a lost game (`lost: true`, `win: false`); the autopilot, the balance run and `scripts/balance.js` record `lost`. → test: "simRun ends a lost game"
7. Local client: the `result` event of a loss opens the screen `lose` (not `win`), `lastReward` is the loss reward, the lose jingle plays once, nothing is paid twice when the kid leaves afterwards. → test: `tests/gameplay.spec.js` "SPEC-110: the 3rd rest opens the lose screen once, nothing is paid twice"
8. The lose screen (phone 667×375 and 640×360, desktop) shows the title with the name in four languages, the picture (code-drawn fallback without it), the earned lines or the "no coins" line, the buttons Try again and Map; nothing overlaps, in four languages, with the wide-font factor and the longest names. Keyboard, touch and gamepad: Enter / Space / A / Start retry, Q / B / Escape map. → tests: `tests/economy.spec.js` "SPEC-110: the lose screen fits and its buttons work" (phone and desktop), `tests/layout-audit.spec.js` (`lose`, `loseCoins`, `loseOnline` in `tests/audit-screens.js`), `tests/i18n.spec.js`
9. The HUD shows the 3 houses (used / left) on a computer and on a phone (640×360, 667×375), under the team chips, not over the minimap; they follow `G.stats.rests`; not drawn in a practice game. → test: `tests/phone.spec.js` "SPEC-110: the houses show the rests on a phone", `tests/gameplay.spec.js` "SPEC-110: the houses follow the rests"
10. `window.__bb` exposes `restsUsed` and `restsLeft`; `tests/fixtures/bb-keys.json` has them. → test: `tests/modules.spec.js` "the __bb surface is unchanged"
11. Online: the Room's game lost → `endPlay` settles the level: every kid in the room gets a result with `win: false`, his lines `hugs` / `rescues` and `coins` as leaving early, no `owner`, no `gain`; nothing opens; the snapshot's `hud` carries `rests` and the phase, `decodeHud` puts them on the view game. → tests: `tests/online/sim.test.mjs` "SPEC-110: a lost level's results", `tests/core/online-decode.test.mjs` "SPEC-110: decodeHud and decodeResult of a loss", `tests/online/room.test.mjs` "SPEC-110: the 3rd rest ends the room's game as a loss"
12. Online client: a loss result opens the lose screen with one button back to the room, the coins are applied once. → test: `tests/online.spec.js` "SPEC-110: a lost online level shows the lose screen"
13. `COMPAT.version` is raised and `COMPAT.probe` re-pinned; CHANGELOG "Online: older versions must update". → test: `tests/core/compat.test.mjs`
14. Art: `55_lose.webp` → `lose_scene` (1000 px, quality 70), the houses `ui_house_rest` / `ui_house_free` of sheet 56 (128 px); `npm run assets` is run; the budget is raised 5900 → 6000 KB (the three pictures are 102 KB: the scene 90, the houses 12; SPEC-109 left 7). → tests: `tests/assets.spec.js`, `tests/art.spec.js`
15. The jingle `lose` is back (restored from `a209f37f^`, `npm run audio`), played by `sfx lose`; its beep fallback is back. → tests: `tests/audio/manifest.test.mjs`, `tests/audio.spec.js`
16. Every new text is in en, es (voseo), pt (você) and ru. → test: `tests/i18n.spec.js`
17. The determinism baseline is re-recorded if a game now ends differently, with the reason; the balance report is run and the loss rate per world is in the final report. → `reports/balance.md`

## Implementation steps
1. Failing core tests (AC 1–6), then `config.js`, `rules.js` (`updateDowned`, the beat, `levelResult`), `game.js` (`update`, `simRun`), `snapshot.js`.
2. The client: the mode `lose`, `payout.js`, `win.js` (the lose screen), `input.js`, `flow`/`nav`, the houses in `hud.js` / `phone.js` / `layout.js`, i18n, art, sound, `debug.js`.
3. Online: `sim.js` (`isOver`, `resultsOf`), `room.js`, decoders, `play.js`, COMPAT.
4. Docs, CHANGELOG, determinism, balance, audit screens.

## Numbers and texts
| CFG / I18N key | value | en | es | pt | ru |
|---|---|---|---|---|---|
| `CFG.REST_LIMIT` | 3 (kids) | | | | |
| `CFG.LOSE_BEAT` | 1.5 s (Claude) | | | | |
| `lose(name)` | | `${name} won this time!` | `¡${name} ganó esta vez!` | `${name} venceu desta vez!` | `${name} в этот раз победил!` |
| `loseSub` | | Three rests this time. Try again! | Tres descansos esta vez. ¡Probemos otra vez! | Três descansos desta vez. Vamos de novo! | Три отдыха за раз. Попробуем ещё? |
| `loseNoCoins` | | No coins this time | Sin monedas esta vez | Sem moedas desta vez | В этот раз без монеток |
| buttons | | Try again · Map | Otra vez · Mapa | De novo · Mapa | Ещё раз · Карта |

## Docs to update
game-design.md (the rule, the numbers), architecture.md (modules, states: phases `loseBeat` / `lost`, the mode `lose`, `__bb` keys) and the reference files (`core-game.md`, `states.md`, `client.md`, `online.md`, `look-art.md`, `debug-bb.md`), `docs/audio.md`, CHANGELOG.md.
