# States: screens, phases, characters

The full reference of every state machine of the game. The hub keeps a short summary: [architecture.md](../architecture.md#states).

## States

### Game `mode` (the screen)

`MODES` in `src/client/state.js`; the screen is written only by `setMode` in `nav.js` (a test checks it).

- `home` · `map` · `levelCard` (an overlay over the map) · `story` · `shop` (the Character screen; its tabs; the Wardrobe tab has the `wardrobePage` `looks` | `friends`) · `play` · `pause` · `win` · `lose` · `scene` (a story scene over the menus, `storyScene`) · `lang` (the first-launch language screen) · `online` (the online screens, a menu mode: [online.md](online.md#online-rooms)).
- `win` and `lose` are the two screens a level ends on (`onEndScreen()` in `state.js`, `END_MODES`). `lose` opens when the client applies a `result` event with `win: false` (`applyGameEvent` in `payout.js`: `payLevel` pays it as leaving early, `lastReward` is the loss reward). Its keys: Enter / Space / pad A / Start = Try again (`retryLevel`; online: back to the room), Q / pad B / Escape = the map.
- Start mode: `home`. On the first launch it is `lang`, then `scene` `intro` ([client.md](client.md#screens-and-menus)).

### Game phase (`G.phase`, set only by the core)

`play` → `hugEnd` (the last hug, `CFG.HUG_ANIM`) → `kindWalk` (Dad's walk home, `CFG.KIND_WALK`) → `won`.

- **The loss:** `play` → **`loseBeat`** → **`lost`**. `G.stats.rests` counts every Little One's rest (players and bots together; the rescue kit is no rest); `G.stats.playerRests` counts only the players' rests (`countPlayer` of `rules.js`, the `kind === "player"` test). Only `playerRests` decides the loss: the player's rest that makes it `CFG.REST_LIMIT` (3) calls `loseSoon` (`checkLoss`, `rules.js`); a bot's rest never does. Online, while a child is away from the room a bot plays his Little One, and that rest does not count. `loseSoon`: `G.phase = "loseBeat"`, `G.loseT = CFG.LOSE_BEAT`, the `lose` sound. `update` returns early while `lossOn()` (`loseBeat` or `lost`): nothing moves and no timer runs except `updateLoseBeat`, which at 0 sets `lost`, logs `lose` and one `result` economy event (`levelResult(false)`). Rests are not counted in a practice game (`G.tutorialGame`), outside `play` (the coin rain) or once the win is decided (`winDecided()`). `throwKiss` and `canUseKit` work only in `play`; `playersMove` is false while the loss is on. `simRun` ends on `won` or `lost` and returns `{ ended, win, lost, time }`.

- On level 20 of any world (`isRainLevel`, never a practice game) the walk is cut to `CFG.RAIN.WAIT` at most and `winNow` starts the **`rain`** phase instead of `won` (`startRain` in `src/core/rain.js`): the win is logged and the jingle plays at once, Dad goes inside (`big.inside`), every kid is `ok` and unpushable, the map is cleared, `G.rain` is made. `update` runs only the players' movement and `updateRain`. After `CFG.RAIN.TIME` `finishWin` sets `won` and logs the `result` (`levelResult`, with `rainCoins` in `stats` and per slot). `simRun` keeps stepping through the rain.
- `G.replay` (a creator option: the client from its progress, the Room from the host's map) halves the coin count.
- The screen `mode` is the client's: the client shows the win screen when it applies the `result` event with `win: true` (after the rain).
- Leaving in the rain: `giveReward(true)` pays the win and the coins so far. A win settled earlier (app hidden) has the later rain coins paid by `payRainLate` as one more `rain` line.

### Little One `state`

`ok` → `down` (pushed; `downTimer` = `CFG.DOWN_TIME`) → rescued, or not rescued → `home` → `rest` → `ok`.

- `downTimer` stands still while a helper is next to him (`helped`) and while the win is decided (`winDecided()`: the last hug's end, Dad's kind walk, the coin rain's wait; it also stops the walk home and the rest timer). Otherwise it counts down.
- `rescue` reaches `CFG.RESCUE_TIME` while a helper stands next to him, drains at `CFG.RESCUE_DRAIN` otherwise, and is reset to 0 when the helper is pushed. Rescued: back to `ok` with `invuln`.
- Not rescued: `home` (he limps to `restSpot` = his spawn in the house), then `rest` (`restTimer` = `CFG.REST_TIME`, 30 s), then `ok`.
- **Rescue kit:** `down | home | rest → ok` at once via `useRescueKit`: players only, one kit spent and saved, `invuln = CFG.KIT_INVULN`, timers / rescue / path / slide reset, `stats.rests` and `stats.playerRests` unchanged.
- Extra fields: `hugAnim` > 0 while riding the Big One's shoulders; `fx.boots/cloak/shield` timers; `dangerT` (seconds in the Big One's house); `dizzy` (after being thrown out of the house: cannot move or hug, the Big One ignores him); `botWait` (set on a fall from `CFG.BOT_RESCUE_DELAY`; bots ignore the downed one until it is 0); `kissCd` (seconds until the next air kiss); `upg` (the player's upgrade levels, copied at `makeLittle`; `null` for bots); `rescueNeed` (seconds this downed one needs with the current helper); `speedFrac` (fraction of his speed this frame, 0 when still; `isRunning` = at least `TIPTOE_MAX`).
- **`canAct(l)`** = `ok`, no `hugAnim`, no `dizzy`. It gates moving, hugging, contacts, picking stars and throwing kisses.

### Big One

`state` is `look` / `patrol` / `chase` / `search`. Overlays:

- `stun` (after a hug: cannot move or push, no new hug).
- `slip` (a banana: lying, can be hugged from any side).
- `pushCd` (he stands after a push or a shield block, `CFG.PUSH_STAND` 0.9 s) and `noPush` (`CFG.PUSH_RECOVER`: rest after a push, he sees nobody).
- `blush` / `blushBy` (after an air kiss: seconds left and the thrower's player index). **SPEC-111:** `blushBy` is `-1` when the banana snake scared him (`core/snake.js scared(b)`): everything below holds, the thrower's chase does not follow — at the end he looks (`state = "look"`), and the client draws the fright (jump, arms up, sweat, 😱) instead of the blush. While `blush` > 0 he does not move, turn or push, bots do not flee and the cone is pale, but he **can be hugged** (`hug` sets `blush = 0`, then the usual `stun`). `blush` also counts down while he lies after a banana. When it reaches 0 with no `slip` / `stun`: `state = "chase"`, `lastSeen` = the thrower's position, `dir` turned to the thrower at once. If it ends during `slip`, the slip end sends him to `look` as usual.
- Hearing: `noise`, `hearCd`, `hearFace`, `hearTurnT`, `hearRate`, `hearLook`. A noise turn puts him in `look` facing the runner ([core-systems.md](core-systems.md#tiptoe-and-hearing)).
- `boss` (`bossFor(G.world, G.level)` or the Big One slot's `boss`: a `BOSSES` world, or null; the looks scale him by `bossScale`).
- `kind` (the last hug is done; his own final state: he walks `home` = `nearestExit` at `KIND_SPEED`, no stun, no blush; the cheeks, smile and wave come from `kind`; `pendingWin` counts the walk; nothing can hug or push him, bots and `wideDanger` ignore him). A wide push has a longer stand (`pushCd = WIDE_PUSH_STAND`).
- Mood (`bigMood()`) is derived, not stored; the model keeps `m.mood` / `m.faceHex`.

**He never stands stuck.** While he walks in `patrol` or `search` and has moved less than `CFG.BIG_UNSTUCK_MOVE` cells (0.5) in `CFG.BIG_UNSTUCK_TIME` s (1), `updateBig` acts (`big.prog` is the window, changed in place, restarted when he stops walking, moves far enough or gets a new goal):

- In `search` the reachable cell nearest to `lastSeen` becomes the goal (`reachableGoal`). If it is the cell he was already sent to, he has looked as far as he can: `look`.
- In `patrol`, when he stands pressed against a lying friend ahead of him (`pressedByFriend`: touching distance, within π/2 of `moveDir`; a friend at his back does not count) he goes to `look` holding his facing (`hearLook = timer`: no turning, so the kids can still come from behind; the ❓ mark shows) until the friend gets up. Otherwise he takes a new goal (`newGoal`; the rest of `patrolT` goes on).
- A patrol goal is always `reachableGoal(randomFreePoint())`: a cell of `bigReach()` (a flood from his own cell over `blockedBig` + `G.bigLearned`, not next to a lying friend except away from him). An unreachable goal is never kept. If the nearest such goal is under two cells from him (boxed in by fallen friends) the goal is the nearest cell ignoring the friends (`ignoreKids`).
- **The wall:** only while `big.state` is `patrol` or `search` (never in a chase, never on the kind walk home) `clearTo` fails when a lying friend is on the segment (not for the friend at the target), and A* adds `BIG_DETOUR_COST` (1000; twice inside the friend where he cannot stand) to cells within `big.r + kid.r + CELL/2` of him (`downGap`, `detourCost`). Why: a lying friend does not move and `separate()` pushes Dad out of him, but A* and the straight line ignored him; and A* counts cells as free that a Dad of radius 22 cannot enter (a 1-cell lane between the map edge and a tree).
- **Learned cells:** a re-path after a stall writes the cell of `big.path[0]` into `G.bigLearned` (a per-game grid, cleared in `buildGrids`). `G.blockedBig`, `__bb.grid` and `worldState` stay the level's data. It is used by A* and `bigReach` only in patrol and search; not when he is pressed against a friend; not if the cell would cut other cells off from him on the level's own walls (`bigReach(true)`).
- The all-levels guard `npm run test:stall` checks this ([tests-ci.md](tests-ci.md#dad-stall-guard)).

**World tricks and his states.** A trick acts on him only through `bigStepTrick`, which `updateBig` calls once the gates above (`stun`, `slip`, `blush`, `pushCd`, the tutorial script) let him act; it may also set his state and return false.

- **Bell:** in the ring he is held in `look` (🔔, one full turn; not while he is in `chase`; `noPush` makes him spot nobody). A runner he spotted sends him `chase` with `lastSeen` at the next step he can act (`st.pending`, kept `chaseKeep` s: a stun or a push-stand come first).
- **Footprints:** in `patrol` / `search`, a print he sees within `followRange` cells and no older than `followAge` s sets `search` + `lastSeen` at the freshest print of that kid.
- **Sprinkler / wave:** inside an active spray / wave he is forced to walk straight out across its edge (`steerTo`, before anything else), and his A* never enters one.
- While he walks home kind the game steps no trick and `calmTrick()` lets go of the spray, wave, bell and mark.
- See [World tricks](core-systems.md#world-tricks).

**World items and his states.** `slip` is also the timer of the football (`ball`, stunned), the cupcake (`eat`), the snowball (`freeze`) and the watermelon (`melon`, with a slide): `slipKind` says which, and every `slip` rule holds. `watch` (the paper plane) and `cake` (the walk to a cupcake) are handled by `bigStepItem`, above `bigStepTrick`. See [World items](core-systems.md#world-items).

### Bots

`task` is `rescue` / `flee` / `attack` / `lurk` / `kick` (running through a football / plane / snowball at Dad) / `leave` (walking out of the Big One's house). One attacker at a time (`attackToken`, `botAttackCd`). `wideDanger`: in front of a `power: "wide"` boss who can push, a bot flees and does not go to help a friend lying there.

### Save

`loading` → `loaded`; `erased`, `future`, `noSave` / `saveOff`. `loaded` → `stale` when another window wrote a newer save while a level ran; the newer save is adopted at the result's `payLevel` or the first menu frame (back to `loaded`). If the other window erased on purpose, the page reloads at the same moment and pays nothing. See [saves.md](saves.md#save-data).
