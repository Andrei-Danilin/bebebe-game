# The game core: world, levels and what is in them

What one game is made of: the headless core and its fixed step, worlds and level keys, the level generator and its fairness rules, the Big One's house, bonus stars, names, air kisses, the rescue kit and half hearts.

Part of the code map: [architecture.md](../architecture.md).

## Headless core

The core runs whole games without a client: in the browser, in Node (`npm run test:core`) and on the online rooms server, many rooms on one Worker (see [Online rooms](online.md#online-rooms)). The public surface is `src/core/index.js`, which re-exports every core module;
the server uses `createGame`, `useGame`, `withGame`, `step`, `simRun`, `newInput`, `computeReward`, `levelResult`, `setProgress`, `CFG` and the tables.

- **Game object**: all mutable state of one game is one plain-data object. `newGame(opts)` makes it, `createGame(opts)` builds it (`buildGame` on it) and returns it without making it active.
  - Its fields: `world`, `level`, `players`, `phase`, the entities (`littles`, `big`, `items`, `bonusStars`, `kisses`, `shots`), timers and ids, `stats`, `events`, `fx`, `inputs`, `stock`, the map (`obstacles` … `spawns`, the typed-array grids, `levelInfo`),
    the practice state (`tutorialGame`, `tut`, `tutorialInv`), the autopilot (`autoOn`, `autoStyle`, `autoNavs`, `autoMove`), and the fields of the tricks, finds, secrets and the coin rain, which their own sections describe.
  - Its rng stream is `rng = { s, draws }` (mulberry32's state).
  - `structuredClone(g)` copies a whole game that plays on exactly like the original (`tests/core/instances.test.mjs`).
- **The active game** (`src/core/active.js`): the core works on `G`. `useGame(g)` sets it (one assignment), `withGame(g, fn)` runs `fn` on `g` and restores the previous game (also on a throw), `step(g, dt)` = `useGame(g); update(dt)`. Every core and client read goes through `G.<field>`.
  - Allowed module-level state in `src/core/` is exactly: `G`, the hooks, `rngOff` / `strictRng` (test switches), `levelCache` (pure per level key, shared) and `economy.js`'s `progress` / `ledger` (session data), plus constant tables. `tests/modules.spec.js` "no mutable module-level containers in core" lists them.
- **Phase vs screen**: the game has `G.phase`, set only by the core and never naming `mode`: `"play"` → the last hug `"hugEnd"` → the walk home `"kindWalk"` → `"won"`; on a level 20 `"kindWalk"` → `"rain"` → `"won"`; the players' 3rd rest `"play"` → `"loseBeat"` → `"lost"` ([States](states.md#game-phase-gphase-set-only-by-the-core)).
  - The screen (`mode`, `setMode`) and the last reward are the client's (`nav.js`, `payout.js`).
  - Pause = the client does not step the game. The 💋 / 🩹 keys and buttons work only on the play screen, and a press still waiting when the screen leaves play is dropped (`setMode`).
- **Slots**: `createGame({ world, n, seed | rng, mode: "local" | "online-a" | "online-b", slots, stock, practice, fx, replay, keep, finds, findSlots })`.
  - Little One slots are `{ slot: "p1".."p5" | "bot1".."bot4", kind: "player" | "bot", look, name, glove, gloveCharges, kisses, kits, upgrades }` in their order, at most `teamSize()` (5; a practice game: the player + bots). Missing ones are bots (`fillSlots`).
  - The Big One's slot is `{ slot: "big", kind: "bot" | "player", skin, name, boss }` (`boss` defaults to `bossFor`).
  - The stock `{ shared, kisses, kits, gloves: { mittens, mega } }` is what kisses, kits and glove charges are spent from. Local play has one pool for p1/p2, kept equal to the saves by the client's `syncStock` before every step and frame; the per-slot fields are for online play.
  - `setSlotKind(g, i, kind, data)` hands a Little One of a running game to a player or back to a bot (the online Room).
- **Input slots**: the core reads controls only from `G.inputs[slot] = { mx, my, kiss, kit, act, tiptoe }` of player slots.
  - The stick is clamped to length 1 (`tiptoe` cuts it to `CFG.TIPTOE_MULT`). The button flags are edge flags, fired and consumed at the start of the step in slot order (`readInputs`, where the autopilot decides too).
  - The client's `fillInputs` writes the device sticks (keys with its own key map, pads, touch sticks) into p1/p2 before each step; keys, pad buttons and HUD buttons set the flags (`pressKiss` / `pressKit`).
  - A Big One slot of kind `"player"` walks from `G.inputs.big` (`updateBigPlayer`) and his AI does not run.
- **Events**: gameplay events stay in the capped `G.events` (the list: [Sim mode and the event log](core-systems.md#sim-mode-and-the-event-log)); effects go into the uncapped `G.fx` (`emit`), which the client drains every step (`fx.js` `drainEvents`).
  - Effects are sounds, particles, pop texts (translated with `L()`), shake, the wide-push rings and the hint timers. The purely visual randomness (particles, the hug hearts, snow) is the client's `vrand`.
  - The `sfx` effect is `{ name, delay?, other? }`: `name` is a sound of `assets/audio`, or an old beep that the new names fall back to.
  - The loops are not events but `wantedLoops()` (`core/soundloops.js`), which `fx.js` asks after every step and `audio/sfx.js` `setLoops` follows.
  - A Node or server game is made with `fx: false` (nothing queued; that also drops the `{ type: "game" }` hand-off, so such a game reads `coins` / `spent` / `result` / `practiceWin` from `g.events` itself) or drains `g.fx` itself.
- **Result and economy**: the game spends from its stock and logs `spent`, logs star `coins`, and on a win or a loss logs `result` (`levelResult`).
  - The reward is the pure `computeReward(progress, result, entitlement)` (`progress-rules.js`): `{ reward, lines, world }`.
  - The client applies the events after the step (`applyGameEvent`): star coins and spent charges go into `progress` and are saved at once (quitting mid-level keeps them); the result goes through `payLevel` (world stars / won / unlocked, then each coin line through `addCoins` and a save), then the win screen (a `result` with `win: false`, the loss: `computeReward`'s loss branch pays what leaving early pays, then the lose screen).
  - When the win comes from the walk home ending early (at the start of a step), the reward's coin lines are logged after that step's other events. `perSlot` counts decide the medals and, online, each kid's coins (SPEC-109).
  - A practice game spends from its own stock and logs no `coins` / `spent` / `result`. See also [Coins economy](core-systems.md#coins-economy).
- **The practice game** is the playable lesson: `createGame({ practice: truthy })` sets `G.tutorialGame = 1`; its seven steps and what each lets the game do are the step table of `practice.js`, its map is `practice-map.js`, its numbers `CFG.TUTORIAL`.
  - A practice win logs `practiceWin` and the game goes straight to `"won"`; the client's tutorial goes on after it (`tutorialNext`), no hook re-enters the core. The client keeps whether the next local game is the lesson in `tutorial-data.js` `lessonDue`. See [Tutorial](client.md#tutorial).
- **The client's games**: every build is a new game object made active (`level.js` `buildLocal`).
  - `playWorld` (startGame, selectWorld, the end of the lesson) continues the **local rng stream** `localRng` (`seedRandom`, `window.__bbSeed`). `resetWorld` builds the menus' **showcase** from a copy of that stream's state and never draws it.
  - The session's carry-over (`KEEP`: the event log until the next level starts, ids, the autopilot switches) is passed with `createGame({ keep })`; `rewardDue` is set by `startGame`.
  - Wardrobe, glove and try-on changes re-dress the shown game (`redress`), never rebuild it. The Big One's turn in the menus is the client's view angle `ui.menuSpin`.
  - The 3D models live in the client's map `models` (`three/characters.js`, `modelOf`), keyed by entity, never on the entities. Drawing changes no state: the menus' resets happen in `setMode`.
- **The live loop**: `main.js` `frame` → `tick` → in play `runFrame(real)` of `fx.js` → `frameSteps(acc, frameTime, lock)` of `core/util.js`.
  - The accumulator `ui.acc` takes the real frame time clamped to `CFG.MAX_FRAME` (0.25 s: a tab coming back does not fast-forward) and gives `n = floor(acc / CFG.STEP)` whole steps of exactly `CFG.STEP` (1/60 s), at most `CFG.MAX_STEPS` (8) per frame (the excess is dropped), keeping the remainder.
  - The devices are read once per frame (`fillInputs`) and apply to all `n` steps of it (a 💋 / 🩹 press fires at the first). A step that leaves play or builds another game (a win, a result, the next practice game) ends the frame's stepping.
  - A new game starts the accumulator at `CFG.STEP_PHASE` × `CFG.STEP`: at 60 Hz the frame times would otherwise sit on the step boundary and rAF jitter would give 0- and 2-step frames.
  - Pause, menus and the background feed nothing (`runFrame` does nothing outside `play`). A phone turned upright in a level is paused first (`rotateWall()`).
- **Frame snapping** (SPEC-049, SPEC-050): a real panel is not exactly 60 Hz. At 59.94 / 60.05 Hz the remainder drifts across the step boundary every ~13 s, and the jitter of the rAF stamps gives bursts of 0- and 2-step frames. `frameSteps` takes a lock, `ui.frameLock = newFrameLock()` (made by `buildLocal` / `openOnlineLevel`).
  - The lock keeps a moving average (`CFG.SNAP_EMA`, 1/64) of how far the frames are from a multiple of `CFG.STEP / 2`. It starts at the first frame near a multiple (no start value, so a 144 / 130 / 65 Hz screen is never snapped on the way).
  - It locks while that average is under `CFG.SNAP_TOL` (0.2 % **of the frame**: 59.94 / 60.05 / 119.88 Hz lock; 59 / 61 / 116 / 117 Hz, 1.6-3.5 % off, do not).
  - While it holds, it re-checks the average every `CFG.SNAP_RECHECK` (2 s) and lets go when the average is out of `SNAP_TOL`: the average starts from one frame, so a panel 0.2-0.6 % off passes inside the tolerance on its way and must not keep the lock for a whole level (the game would run slow).
    Between two checks the lock does not flicker, and after a release it engages again only when the average has stayed under `SNAP_TOL` for a whole `SNAP_RECHECK`.
  - Locked, every frame within `CFG.SNAP_FRAME` (2 ms) of a multiple is taken as exactly that multiple, so neither drift nor jitter moves the remainder (game time stays within 0.2 % of real time). A screen not on a multiple (144, 100, 90 Hz) is never touched, and a late or long frame is real time.
  - **Online play keeps real time**: `online/play.js` calls `frameSteps(ui.acc, frameTime, null)`. The Room steps by the clock, and a snapped 59.94 Hz client would step ~0.1 % faster and its input queue would drift by a step every ~17 s.
  - Tests: `tests/core/step.test.mjs` (59.94 / 60.05 Hz with ±0.5 ms jitter for 120 s: at most 2 frames with 0 or 2 steps; 144 / 100 / 90 / 75 Hz untouched) and `tests/fixedstep.spec.js` (the live `__bb.frame` path).
- **Game time vs frame time**: game time moves only in the whole `CFG.STEP` steps of the loop above; the core and the rules never see the frame time.
  - Frame time (the real time of the frame, at most `LOOK.VIEW_DT_MAX` 0.05 s) ages only client-side things that are not game state: the camera (`updateCamera`, shake), the mini-map fade, `ui.T` (the animation clock of drawing), flying texts, particles and wide-push rings (`viewTick`), the menu spin, and the map's toast and world banner (`mapTick`).
  - The level banner and the hint timers (`bannerTick`, `hintTick`) count game steps.
  - `__bb.frame(seconds)` feeds `runFrame` a simulated frame time (the same level at 30 / 60 / 120 / 144 Hz gives the same game, `tests/fixedstep.spec.js`). `__bb.acc` is the accumulator (read-only, below `CFG.STEP` between frames). `__bb.update(dt)` is one step of the caller's `dt` (`stepGame`: devices, one core step, one view tick) that does not touch the accumulator.
- **Step modes**: `step(g, dt)` takes the `dt` the caller passes, and every caller passes `CFG.STEP` (1/60 s): live play (through the accumulator), sim mode, `simRun`, the autopilot, `npm run balance`, `npm run test:core`, `npm run bench:core` and the server. So the same inputs give the same game on any screen, and the balance report measures the game players get.
  Determinism is tested at the fixed step (`tests/core/run.test.mjs`, `tests/core/step.test.mjs`).
- **One name per rule** (use these, never a second copy):
  - "Dad can push now": `bigCanPush()` (`vision.js`).
  - A level has ended, won or lost: `gameOver()` (`rules.js`; the Room asks it too).
  - The centre of a cell: `cellCenter(x, y)` / `centerOf(i)`; where a kid put out of Dad's house lands: `exitSpot(l)` (`grid.js`).
  - Where a hugging kid hangs: `hugSpot(big, l)` (`rules.js`; the online client's own hero too).
  - A player's or seat's slot id: `slotName(i)`; a shuffle: `shuffle(rnd, a)`; one rng stream from a seed: `mulberry32` (`util.js`).
  - The sum of an `actionPay`: `paySum` (`contest.js`).
- **Speed** (`npm run bench:core`, `scripts/bench-core.js`): 100 games side by side, 60 game-seconds at 60 steps/s (1 autopilot player + 4 bots each; a won room stops). The target is p95 ≤ 1 ms per game step; on a laptop it measured a median ~0.03 ms and p95 ~0.12 ms, and about 3 ms to build a game. Not a gate.
- **What keeps a step cheap.**
  - `resolveWalls` (`src/core/path.js`) reads the move-blocking walls as a flat numeric array, cached in a `WeakMap` by obstacle list and built again when the list grows.
    The invariant: a wall already in a list is never moved, re-flagged (`move`) or replaced in place; code that does so must invalidate the cache.
  - The dizzy watcher of `secrets.js` keeps a sliding window maximum, so a step does not go over the whole window again.
  - Paired run (36 identical games, 125,630 identical steps, medians of 7 alternating runs before / after these two), ms per step: median 0.0370 / 0.0252 (-32 %), mean 0.0541 / 0.0419 (-23 %), p95 0.1395 / 0.1138 (-18 %, just short of the 20 % goal).

## Worlds and level keys

- **A level is `(world, n)`**. The world lists are all `Object.freeze`d: **`MAIN_WORLDS`** = `["park", "field", "city", "school"]`, **`BONUS_WORLDS`** = `["beach", "winter"]`, **`WORLDS`** = `[...MAIN_WORLDS, ...BONUS_WORLDS]` (story order = menu order). The world is also the level's place, `THEMES[world]`.
  - `n` = 1…`levelsPerWorld()` = `CFG.WORLD_TYPES.length` (20). `levelPos(n)` = clamped `n − 1`.
  - **`levelKey(world, n)`** = `"world:n"` keys `levelCache` and the fixtures.
- **Three ways to use a world** (never mix them):
  - **by name**: seeds (`WORLD_SEED`), `levelCache` / `levelKey`, `levelReport`, `levelInfo.world`, `progress.worlds[w]`, `progress.lastWorld`, `THEMES[w]`, `I18N.*.worlds[w]`, balance report rows, `CFG.BALANCE` entries;
  - **by difficulty index** `worldDifficulty(world)` = `CFG.WORLD_DIFFICULTY[world] ?? 0` (park 0, field 1, city 2, school 3, beach 3, winter 4): `levelBoost`, `bigHearts` (→ `difficulty()`), `rewardBase`, `fastTarget`;
  - **by story position** `worldIndex(world)` (position in `WORLDS`, unknown → 0): only `cycleWorld`, the order of the map tabs and of `STORY`, `CFG.BALANCE.ECONOMY.UPGRADE_WORLDS` (the first three = Park, Field, City) and the balance report's last world (`worlds.at(-1)` = Winter).
- **World lock** (`src/core/progress-rules.js`). `p` is a progress object, always an argument: the module is stateless, the live one is `progress` of `economy.js`, and `__bb.worldOpen(w)` etc. default to it. A missing world or field counts as not won / no progress and never throws.
  - **`worldComplete(w, p)`** = every `won[1…20]` is `true` (level 20 is the last to open, so = "level 20 won"). **`bonusUnlocked(p)`** = every `MAIN_WORLDS` world complete. `worldHasProgress(w, p)` = `unlocked > 1` or any `won` / `stars` key.
  - **`worldOpen(world, p, entitlement)`** → `{ open, reason, needs? }` is the one place that decides.
    Reasons: `"start"` (the Park), `"previous"` (the main world before it is complete), `"bonus"` (a bonus world, `bonusUnlocked`), `"played"` (`worldHasProgress`: saves from the "all worlds open" times keep their worlds), `"purchase"` (see Full game below), else `{ open: false, reason: "locked", needs }` (also an unknown world).
  - `needs` = what to finish: the main world before it, or null (a bonus world: all main worlds; unknown).
  - `isOpen(w, p, entitlement)` = `worldOpen(...).open`. `lockedText(w)` = `lockedWorld(needs, w)` when `needs`, else `lockedBonus`, and `moreWorlds` for a purchase-locked world.
  - Enforced in: `loadProgress` (a locked `lastWorld` → `WORLDS[0]`, through `rulesOpen`), `selectWorld` (ignores a locked world), `cycleWorld(d)` (walks round the list in direction `d`, skipping worlds the progress locks;
    also the swipe), `resetProgress` (only the Park stays open), the map tab (`tapWorldTab` → `showToast(lockedText(w))`), `mapStartWorld`, `chapterOpen` (every world chapter), and the Progress page (`progressInfo.worlds[i].open` / `.reason`, padlock; `hudRects` `progress:lockText` = `lockedText` of the first main world with `needs`, under the rows, above `progress:lockNote`).
  - **Intentionally unrestricted**: `__bb.world` (setter) and `__bb.setProgress`: tests and `npm run balance` set any world directly.
- **A win that opens a world**: `giveReward(true)` reads `bonusUnlocked()` before and after writing the win.
  - **`lastReward.bonusUnlocked`** is `true` only for the win that opened the bonus worlds (the one-time message; no save field).
  - **`lastReward.worldOpened`** = the main world this win opened (or null); the client keeps it as the pending **`ui.openedWorld`** (`noteOpenedWorld`).
  - **`showOpenedWorld()`** (called by `openMap`, `toMap` after the ending-scene check, and `closeShop` back to the map) selects that world and sets **`ui.worldBanner`** `{ world, t: MENU_LOOK.map.openedTime }`. It is drawn by `drawToast(…, look)` in the map's title row (`hudRects` id `world-opened`, "🎉 " + `worldOpened(w)`, `openedBg` / `openedInk`, centred;
    the title is hidden while it shows).
  - **`mapTick(dt)`** (the menu frame; `__bb.mapTick` for tests) counts down the map toast and, while the map is shown, the banner. `toMap` skips its own `resetWorld` when `selectWorld` will build the opened world. `selectWorld` (another world) and `toHome` clear the banner; `startGame` (after `leaveLevel`), `resetMenus`, `resetProgress` and `setProgress` clear both.
- **Full game** (SPEC-045; Andrei's decision, `docs/game-design.md` "Полная игра"). `CFG.MONETIZATION = { enforce, freeWorlds, product, debugParam }`: `enforce: false` in the web beta (everyone has the Full game, nothing is locked); `freeWorlds: ["park"]`; `product: "full_game"`; `debugParam`: `?full=0|1` allowed, off in a release build and in the app.
  - **`entitlement.js`** (client) is the one owner of the state: `entitlement()` → `"full" | "free"`, `entitlementInfo()` → `{ value, source, at }`, `hasFull()`, `fullOwned()` (a real purchase or test grant, not the beta's "full for everyone"), `setEntitlement(value, source)` (source `store` | `test`),
    `worldOpenNow(w, p = progress)` / `isOpenNow(w, p)`, the online seam `helloFields()` (`{ entitlement }`, for the hello message of [Online rooms](online.md#online-rooms)) and `canHost()` (joining never checks).
  - Order: `?full` override → `enforce` off = `{ full, beta }` (never written) → the stored record (`full` with source `store` / `test`) → `free`.
  - The save field `entitlement: { value, source, at }` lives in `save.js` (`entitlementField()`, `setEntitlementField()`; unknown fields of the record and of a newer save are kept; no field = free). A device's record is its own: restore / import keep this device's, the parents' code never carries it. See [Save data](saves.md#save-data).
  - The stateless rules are the core's (`progress-rules.js`; the server imports them): `FULL` / `FREE`, `effectiveEntitlement(record, cfg)` (enforce off → full; else only a stored `store` record counts, a `test` one only while `cfg.debugParam` is on), `canHost(entitlement, cfg)` (enforced: only full hosts;
    the caller passes the **host's** entitlement, a joiner's never enters the check) and `rulesOpen(world, p)` (the progress alone).
  - `worldOpen(world, p, entitlement = FULL)` (and `isOpen`, `computeReward`) with `"free"` returns `{ open: false, reason: "purchase", needs }` for a world outside `freeWorlds`; `needs` is still what the progress asks for (null when the progress would open it). **The default is the open one, so a caller that must enforce always passes the entitlement itself**;
    every client site goes through `isOpenNow` / `worldOpenNow`.
  - UI: a gift (`ui_gift`) instead of the padlock on the map tab and the Progress row (hud id `progress:gift:<world>`, button `progress:world:<world>`). Keys and pad reach it too: `cycleWorld` puts the ring on a 🎁 tab (`ui.mapTab`, `__bb.mapTab`) instead of skipping it, and Enter / A call `openMapTab`. A world the progress locks is still skipped.
  - A tap calls `ports.openFullCard` (`ui/grownups.js` `openFullCard`: the DOM card `#fullgame`, world pictures, `lockedText`, buttons `forGrownUps` → the gate → the **Full game** section (`showFullGame`, a DOM card), and `close`). That section has the disabled `getFull` / `restorePurchase` buttons and "Available in the app soon" until the store spec.
  - `__bb.entitlement` = `{ value, info, hasFull(), set(value, source), hello, canHost(), openCard(), init() }`. Tests: `tests/entitlement.spec.js`, `tests/core/entitlement.test.mjs` (set `__bb.CFG.MONETIZATION.enforce = true` and restore it).
- **Type and tier**: `levelType(world, n)` = `CFG.WORLD_TYPES[n − 1]`, the same list in every world: 1 `classic`, 2-4 `meadow`, 5-7 `village`, 8-10 `river`, 11-13 `rooms`, 14-16 `arena`, 17-20 `maze`. `levelTier(world, n)` = position inside its block of one type (0…3). Each tier removes one bush (`bushCount`), never below `CFG.BUSH_MIN[type]`.
- **Seed**: `levelSeed(world, n)` = 1 for `n = 1` in every world (so every world's level 1 is the kids' drawing, = `tests/fixtures/level1.json`), else **`WORLD_SEED[world]`** × 100 + n (unknown world → as Park).
  - `WORLD_SEED` = `{ park: 1, school: 2, beach: 3, winter: 4, field: 5, city: 6 }` is frozen, next to `WORLDS`, and not in `CFG`: another number = other maps. `scripts/balance.js` keys its autopilot seeds by it too (`seedOf(WORLD_SEED[w], n, k)`).
  - The 3D decorations are seeded by the level number only (same `n` → same decorations in every world).
- **Current level**: `G.world` + `G.level` (= n): the menu selection is the active game's fields.
  - `selectWorld(w)` (map tab, ←/→, D-pad left/right and the shoulders via `cycleWorld(d)`, swipe; `openMap` → `mapStartWorld()`) does nothing for an unknown, current or locked world; otherwise it sets `G.world`, saves `progress.lastWorld`, jumps to that world's `unlocked` level and calls `playWorld`.
  - The level card sets `level = cardLevel` (`playCard`); `nextLevel()` after the last level → `toMap()`. The old place picker and the key `bebebe-place` are gone; `bebebe-place` is never read.
- **Difficulty** (`src/core/difficulty.js`): **`difficulty(world, n, lost = 0)`** is the single source of the Big One's numbers → `{ chase, search, patrol, hearts, boost }`.
  - `boost` = `levelBoost` (`CFG.WORLD_SPEED_START[d]`, `d` = `worldDifficulty(world)`, falls back to the last entry, + `levelPos(n) × CFG.SPEED_PER_LEVEL`) + `floor(lost) × CFG.BIG_SPEED_PER_HIT` (uncapped).
  - `chase` = `BIG_CHASE_SPEED + boost`, `search` = `BIG_CHASE_SPEED × 0.85 + boost`, `patrol` = `BIG_PATROL_SPEED + boost × 0.5`, each through `chaseCap` = `min(CFG.BIG_CHASE_MAX, v)`. The ×0.85 and ½ factors are literals, not `CFG`.
  - `hearts` = `bigHearts` = `min(BIG_HP_MAX, BIG_HP + floor(levelPos / HP_LEVELS_PER_HEART) + d × HP_PER_WORLD)`. A boss level adds `BOSS_EXTRA_HP` (the last main boss `MAIN_BOSS_EXTRA_HP`) to the hearts and `CFG.BOSS_SPEED` to every speed (still capped); see [Story, anger and bosses](core-systems.md#story-anger-and-bosses).
  - `CFG.BIG_CHASE_MAX` is a getter = `CHASE_MAX_SHARE × PLAYER_SPEED` (142.5): derived, so change `CHASE_MAX_SHARE`.
  - `buildGame` takes `big.maxHp` from `difficulty(world, n).hearts` (a practice game from its own `hearts`). `bigDifficulty()` = `difficulty(G.world, G.level, big.maxHp − big.hp)`; `bigSpeeds()` → `{ chase, search, patrol }` used by `updateBig` (a practice game: Park 1's speeds × `CFG.TUTORIAL.speedMult`, no anger boost); `bigBoost()` = its `boost`.
- **Win screen**: it draws `drawBonusNote(cx, cy, maxW, h, css)` under the star lines. The notes are a pill "🎁 " + `bonusUnlocked` when `lastReward.bonusUnlocked` (`hudRects` id `bonus-note`, `ui.bonusNote` `{ text, x, y, w, h, size, textW }`, reset each frame) and, in an online result, "🔓 " + `ui.onlineNote` (id `online-note`).
  - `winText()` sets `ui.winLine` = `worldDone(worlds[w], w)` after the last level (Russian gender by key), else `winSub`.
  - `endActions()` = Next level · 🗺 Map (`toMap`) · 🎒 Character (`shopAfterWin`); after level 20 it returns 🗺 Map (green, also Enter / pad A) + Character only. `pauseActions()` = Continue (`resumeGame`) · Map (`toMap`) · Home (`toHome`); in a practice game: Continue · Again · Skip.

## Level types and the generator

- **`generateLevel(world, lv, attempt)`** (`level/build.js`; pure, theme-free, run under `noGameRng`, seeded only by `mulberry32(levelSeed(world, lv) * 7919 + attempt * 104729 + 13)`).
  - It builds the layout context `lc` (`lv, attempt, type, tier, rng, ri, items, occ, reserve, isFree, hWall, vWall, place(n, make, w, h, m, ok), small, bigPt, doors, homes, meta`).
  - Then **`placeHomes(lc, variant)`**: the Little Ones' house 7×6 top-left with `safe`, beds and spawns; the Big One's 6×6 house through `bigHouse()` bottom-left `"side"` or bottom-right `"diagonal"`; `CFG.DOOR_APRON` cells reserved in front of every door. `variant` = `"side"` for classic, `CFG.LAYOUT[type].homes` if set, else the seed.
  - Then **`LAYOUTS[type](lc)`**, then the mirror `fx` / `fy` (not on level 1; it mirrors items, danger `exits`, `meta.areas` and the doors), then flowers, then the world's trick (`placeTrick`, from its own seeded stream, so the layout is the same with tricks on or off; see [World tricks](core-systems.md#world-tricks)).
  - It returns `{ type, items, small, big, flowers, doors: { small, big }, meta, trick }`. `doors` = door openings `{ x, y, w, h, dx, dy }` (outward direction) for the fairness rules. `meta` = layout facts: `deadEndsBefore` for the maze, `areas` (plazas, bridges, rooms + doors, arena block / ring / gaps;
    for tests), `bad` (the layout could not be built), `vertical` for the river.
- **Layouts** (all sizes in `CFG.LAYOUT[type]`):
  - `classicLayout` = the kids' drawing, byte-for-byte (fixture `tests/fixtures/level1.json`);
  - `meadowLayout` (ponds, trees, rocks, bushes);
  - `mazeLayout` (3-cell modules: Kruskal perfect maze, home areas and 5×5 plazas opened, braided to ≤ `CFG.MAZE_DEAD_ENDS`, walls as `maze` cells);
  - `villageLayout` (`floor` `square` + fountain `pond`, `cottage` blocks with `street` margin, bushes next to cottages);
  - `riverLayout` (`water` pieces between the houses, bends, `floor` `bridge` with `across: "x" | "y"`, bushes split between banks);
  - `roomsLayout` (diagonal only: two wings with BSP rooms, `build` walls, `tile` floor, outside doors into both yards);
  - `arenaLayout` (diagonal only: `arena` block and ring with gaps, optional half-ring).
  - `emitWalls(items, occ, wall, kind)` turns a wall-cell grid into wall rectangles.
- **Item kinds and flags** (`applyWorld` → `obstacles`):
  - `wall` kinds `home` / `bighome` / `build` / **`maze`** / **`arena`** (and `hedge` from the fallback): move + sight.
  - **`cottage`**: a rect, move + sight. **`water`**: a rect, move only (sight passes). `pond`: move only (`fountain: true` for the village fountain). `tree` / `rock`: circles, both.
  - `floor` kinds `wood` / `tile` / **`bridge`** (`across` kept) / **`square`** are walkable ground only. Bridges are gaps between water pieces, so they are free cells.
  - `applyWorld` turns the `danger` item into `G.dangerZone` (see The Big One's house below). New world state added to the game must be reset there and shown by `__bb.worldState()`.
- **`buildGrids()`** (`world.js`) rasterizes: each obstacle marks only the fine / coarse cells of its own bounding box (same rules as `covers()`), because a level may be built up to `CFG.LEVEL_ATTEMPTS` (40) times. Then `moveGridBig` / `blockedBig` add the safe zone.
- **`validateLevel(gen, type)`** (on the applied world) → `{ ok, fails, seen, freeRatio, bigReachAll, smallReachAll, housePath, doorClear, deadEnds: { count, longest, before }, bushes, trick }`. The rules:
  - `smallReach` (`connectivity()`) and `bigReach` (`floodFree` of `grid.js` on `blockedBig` from his spawn: the one grid fill is `flood` there, with `N4` / `N8` for the neighbour order that every search keeps; the truck keeps its own seeded `WALK`);
  - `housePath`: A* on `blockedBig`, √2 diagonal, the shortest big-door → cell-in-front-of-small-door pair, inside `CFG.HOUSE_PATH` ([18, 70]); skipped for `classic`;
  - `free`: `CFG.FREE_MIN[type]`, counted outside both houses;
  - `doors`: `CFG.DOOR_APRON` rows in front of every door free on both grids;
  - `deadEnds` (`deadEndScan`: 2×2 free windows of `blockedBig` as nodes, leaves peeled): maze: the count outside houses and aprons ≤ `floor(before × MAZE_DEAD_ENDS)`; other types: `longest ≤ CFG.DEAD_END_MAX`;
  - `bushes` (`CFG.BUSH_MIN`), `layout:<meta.bad>`, and the world's trick (`validateTrick`: nothing in a house or its door apron, the path between the doors stays).
- **`buildLevel(world, lv)`** (`level/validate.js`): attempts 0…`LEVEL_ATTEMPTS - 1`, the first `ok` wins.
  - Fallback: rebuild the attempt with the lowest `failScore` (fail count, +100 if a reach rule failed), fill with `hedge` every free cell the Little Ones can't reach or (outside their house) the Big One can't reach, `console.warn`.
  - It sets `reachable` and returns the report without `seen` / `ok`, plus `tier`, `attempt`, `attempts`, `fallback`, `rejects`, `ms`.
- **`loadLevel(world, lv)`** (`level/load.js`, from `buildGame` with `G.world`, `G.level`): `levelCache` (`levelKey(world, lv)` → accepted attempt) rebuilds that attempt directly and re-validates it. A cached attempt that no longer passes (e.g. `CFG` changed) is dropped and the level is built from attempt 0. Fallback results are not cached.
  - It sets **`levelInfo`** `{ world, lv, type, attempt, fallback, cached, ms }`. `clearLevelCache()` empties the cache; `acceptedAttempt(world, lv)` reads it.
- **`levelReport(world, lv)`** (tests) builds the level on a game of its own (`withGame(newGame(...), buildLevel)`), so the running game is untouched. **`levelPreview(world, lv)`** is the same for the level card's map picture: the cached attempt, plus cell counts `{ wall, free, bush, water }`.
- **Bots on the layouts**: `fleePoint` only picks `reachable` cells and falls back to `freePointNear`; `lurkPoint` snaps to `freePointNear(p)` (nearest free reachable cell via `freeCellNear`), so targets are never inside walls or across water.
- **3D** (`buildMap3D`, `three/map3d.js`; the rest of the 3D: [3D look](look-art.md#3d-look)): the place is the built level's world (`levelInfo.world`, else `G.world`). `builtKey = mapKey()` = `levelInfo` `world:lv:attempt:fallback` (a practice map is marked `tutorial`), and `rebuild3D` rebuilds the map only when `mapKey()` changes.
  - `cottage` → `makeCottage` (body, pitched roof along the long side, snow on winter roofs, door, windows).
  - `water` → `makeWaterFor` (flat, no rim, so pieces join into one river; waves except winter) + `riverBanks` (one `InstancedMesh` of edge strips on water sides not next to water, a bridge or the map edge; stone edge in the schoolyard).
  - Fountain `pond` → `makeFountain` (bowl, water, column, bobbing drop in `waves`, `userData.baseY`).
  - `maze` walls → boxes in `THEMES[place].maze` colours + `mazeDeco` (`InstancedMesh`: bumps, posts, snowballs, locker seams). `arena` walls via `walls.arena`. Maze walls keep `WALL_H` 0.85 so characters stay visible.
  - `paintGround` draws `bridge` planks (across the crossing) and `square` cobbles.
  - `tag(mesh, piece)` sets `userData.piece` for `__bb.mapPieces()`; `disposeTree` also disposes `InstancedMesh` buffers.
- **Theme keys** (`THEMES[place]` in `three/themes.js`): the ground and sky (`bg`, `outer`, `g1`, `g2`, `dots`, `fence`, `marker`, `doodle`, `sea`, `asphaltMarker`, `snow`) and, for the generator's items:
  - `walls.arena` `[wall, top]`; `maze` `{ wall, cap, deco: "bumps" | "posts" | "snow" | "seams" | "boards", decoC }`; `cottage` `{ wall, roof, door, window, snow? }`; `water` `{ c, edge, stone?, waves, wave }`; `bridge` `[plank, gap]`; `square` `[base, stone]`; `fountain` (bowl colour).
  - Optional **`deco`**: the colours of a place's details, one key = one meaning in any place (the key set is listed in the comment above `THEMES`). Ground: `chalk`, `asphalt`, `roadLine`, `zebra`, `kerb` (kerb and pool rim). Fence: `boards` (a list, one per board in turn). Goal: `goal` (frame), `goalNet`, `goalArea` (patch under the goal, also the goal on the mini-map);
    `flag`, `flagPole`.
  - "Rocks": `cone`, `coneStripe`, `bag`, `bagStrap`, `cars` (list), `carGlass`, `carTyre`, `carLight`. "Bushes": `hedge`, `hedgeLight`, `planter`, `soil`, `leaves`, `flowers` (list). Outside the fence: `lampPole`, `lampLight`, `mastPole`, `mastLight`, `benchSeat`, `benchLeg`, `hydrant`, `bin`, `ballSkin`, `ballPatch`.
  - Code checks keys, not place names, where it can (`th.deco.boards` → ad boards instead of the fence, `th.deco.goal` → goals drawn in that colour on the mini-map).
- **Field and City** (the generator stays theme-free: existing layout items are dressed per place).
  - Field: `paintGround` → **`paintPitch(th)`** (mown stripes in `g2` every 4 columns, chalk outline, halfway line, centre circle, penalty and goal boxes, penalty and corner arcs; drawn instead of the checkerboard, no flowers). `adBoards(D)` (one `InstancedMesh` of boards round the map, colour per board from `deco.boards`) replaces the post-and-rail fence.
  - Field: `makePondFor("field")` → **`makeGoal(place, o)`**: a goal on the pond's rect (green patch, transparent net box from `goalNetMat(color)`, one cached `MeshBasicMaterial` per colour in `netMats` never disposed with the map, posts and crossbar on the side facing the map centre; the pond stays move-only, sight passes). `makeRockFor("field")` = cones + a kit bag;
    `makeBushFor("field")` = a round trimmed bush; maze `deco: "boards"` = coloured boards on the hedge. Outside the fence: light masts in the corners, corner flags, benches and balls.
  - City: `paintGround` → **`paintStreets(th)`** after the checkerboard (two 2-cell streets at fixed places, across from row 9 and along from column 14, under whatever the level puts there, with kerb, dashed centre line and zebras at the crossing).
    `makeRockFor("city")` = a parked car scaled so its length is `CAR_LEN` (1 cell = the rock circle's diameter: what you see is what blocks), colour from `deco.cars` by cell, turned 90° on odd cells. `makeBushFor("city")` = a planter with flowers; `makePondFor("city")` = a pool with a `deco.kerb` rim; big `build` walls get shop windows like the School;
    every second decoration outside the fence is a street thing instead of a tree.
  - **`makeStreetThing(kind, D)`** (`lamp`, `mast`, `bench`, `hydrant`, `bin`, `flag`, `ball`): decoration only, not obstacles.
- **Banner**: `startGame` → `showBanner()` sets `ui.banner = { text, short, tiny, t, place }` from `levelIntro(world, n, type)` and its short and tiny forms ("Park · Level 17: Maze"), unless the last banner was under `LOOK.BANNER_REPEAT` s ago.
  `bannerTick(dt)` (called by the client's `coreStep` while the level is stepped) advances `banner.t` and clears it at `LOOK.BANNER_TIME`; `bannerAlpha()` fades over `LOOK.BANNER_FADE`; `drawBanner()` (only in `play`) draws the plate under the top bar and adds no buttons. The level type is also shown on the level card.
- **Test fixtures**:
  - `tests/fixtures/level1.json`: items and spawns of `generateLevel("park", 1, 0)`; every world's level 1 (all six) must match it exactly.
  - `tests/fixtures/levels-worlds.json`: per `levelKey` for the 80 levels of Park, School, Beach, Winter: type, accepted attempt, FNV hash of the generated JSON. `tests/fixtures/levels-field-city.json` is the same shape for the 40 Field and City levels.
  - Regenerate a fixture only on purpose, saying why in the commit. Tests that change `__bb.CFG` restore it and call `__bb.clearLevelCache()`.

## The Big One's house

- **`bigHouse(items, x0, y0, doors)`** (`src/core/level/layouts.js`) emits everything of the 6×6 house: `bighome` walls with 2-cell doors (`doors: [{ side: "top" | "bottom" | "left" | "right", at }]`), the dark floor, the bed, and the danger item `{ t: "danger", x, y, w, h, exits }` = the floor. `exits` are 2-cell spots `CFG.DANGER_EXIT` cells outside each door;
  the mirror step in `generateLevel` mirrors `exits` too. Level 1: doors top and right.
- `placeHomes` builds the Big One's house through `bigHouse()` on every level type, so every type has the danger zone.
- `applyWorld` turns the item into **`dangerZone`** `{ x, y, w, h, exits: [{ x, y }] }` (pixels; exits are the spot centres). `inDanger(p)` / `inDangerXY(x, y)` test it. `reachable` (from `connectivity()` in `loadLevel`) marks the cells the Little Ones can reach from their house.
- `updateDanger(dt)`: a Little One in state `ok` inside the zone gets `dangerT += dt`; outside it, or in any other state, it is reset to 0. It is paused while `hugAnim` > 0, and the whole update does not run once the win is decided (`winDecided()`), so nobody is thrown out and nobody is timed after that.
  - At `CFG.DANGER_TIME` (5 s) → `throwOut(l)`: he is placed at `exitSpot(l)` (`nearestExit(l)`, or the free cell next to it: not blocked, reachable, not in the zone), `dizzy = CFG.DIZZY_TIME`, pop text `thrownOut`, sound `thrown_out`.
- Bots: `steerTo` adds `CFG.BOT_DANGER_COST` per danger cell to their A* cost (not for the Big One); `fleePoint` and `lurkPoint` never pick a point in the zone; a bot with `dangerT > CFG.BOT_DANGER_LEAVE` gets task `leave` and walks to `nearestExit`.

## Bonus stars

- `bonusStars` (`{ id, x, y, t, life }`) are separate from `items`. `starCd` counts down `CFG.STAR_EVERY` ([10, 15] s), at most `CFG.STAR_MAX` lie at once, each lives `CFG.STAR_LIFE` and blinks (in the 3D sync) for the last `LOOK.STAR_BLINK`. There are none in practice games.
- `starSpotOk(cx, cy)`: not blocked, `reachable`, not in `safeZone` / `dangerZone` nor within `CFG.STAR_HOUSE_MARGIN` cells of the Big One's floor, at least `CFG.STAR_MIN_FROM_HOME` cells (straight line) from the safe house walls, no item or star on the cell. `spawnStar(x?, y?)` picks a random good cell (or the given point, for tests).
- `updateStars`: a `player` that can act and is within `r + CFG.STAR_PICK` takes it (`touchesStar`): `stats.starCoins += CFG.STAR_COINS` and a `coins` event with reason `star` (the client puts them into `progress` at once: ledger, saved), pop text, burst, sound.
- `giveReward` reports them as `lastReward.starCoins` and as the `star` part (inside `lastReward.coins`), outside the rest cut; the win screen shows them as the "Bonus stars" line.

## Names

- Slots are `p1`, `p2`, `big`, `bot1`..`bot4`. `namesTyped` (`client/names.js`) holds only what a kid typed (`""` = language default); `nameFor(slot)` = typed or `defaultName(slot)` (`player1` / `player2`, `defaultBig`, `defaultBots[i]` of the current language).
- `cleanName`: control characters removed, trimmed, at most `CFG.NAME_MAX` (12) code points. `nameOf(l)` maps a character to its slot (bots by `botIndex`; a kid of an online level has his picked `onlineName`). Names are drawn only with `fillText`.
- **Name input overlay** (`client/devices.js`): the name label buttons are registered with `onUp: true`; such buttons fire on **`pointerup`** of the same pointer (`pendingUp`), because iOS Safari opens the keyboard only for a focus inside a pointerup / click.
  - `openNameInput(rect, slot)` puts an HTML `<input class="name-input">` exactly over the rect (`placeNameInput`, from `CSS_W / UW`, font ≥ `LOOK.PHONE_TEXT.input` = 16 px, `enterkeyhint="done"`, `autocapitalize="words"`).
  - Enter, blur or a tap on the canvas saves; Escape cancels; saving an unchanged name keeps the default. While `nameInput` is open, `keydown` and gamepad buttons are ignored. Leaving the Wardrobe tab closes it (`inWardrobe()`).
  - The room code of the online screens is typed in the same overlay (`openCodeInput`, slot `"room"`).
- In play: `drawMarkers` draws names above heads (40 % alpha in a bush; a name is a picture made once and copied, so in a bush it is one image at alpha 0.4) and the Big One's name above him; a long name goes on two lines and shrinks (`LOOK.NAME_TAG`). `drawHUD` starts the hearts bar with his name (`labelFit` shrinks or cuts long names; hearts get denser above 8).

## Air kisses

- **Shop and stock**: `KISSES = { price: 20, pack: 5 }` (`core/config.js`). `buyKisses()` (`client/shop.js`) takes `KISSES.price` coins (`spendCoins`) and adds `KISSES.pack` to `progress.inv.kisses` (one pool for both players); not enough coins → the `nope` sound.
  - The Items tab of the Character screen draws four cards from one list `shopCards()` (mittens, mega, kisses, rescues; button ids `buy:<kind>`); card text by `fitText` / `wrapText`; texts `kisses`, `kissDesc`, `kissPack(n)`, `kissHave(n)` (ru uses `ruPlural`); pop texts `kissHit`, `noKissHome`, `blush`.
- **Throw**: `throwKiss(pi)` is fired by the player's 💋 flag at the start of a step (`__bb.throwKiss` is a shim for the play screen). It works only in the `play` phase and without `pendingWin`, for a `player` that can act and has `kisses > 0`.
  - In `safeZone` → pop text `noKissHome`, nothing spent. Then `kissCd` must be 0: one kiss is spent from the game's stock (`spent` event; the client saves it at once), `l.kissCd = CFG.KISS_COOLDOWN` (1 s, counted down in `update`), and a kiss `{ id, owner, x, y, dx, dy, travel }` starts at the player's front along `l.dir`.
  - Inputs: `onKey` → `kissKeyPlayer(code)` (one player: `KeyE` / `Space` → 0; two players: `KeyE` → 0, `Enter` / `NumpadEnter` → 1); gamepad button `LOOK.PAD_KISS` (2 = X / □) in `onPadButton(b, pad)` (with two players pad i throws for player i); touch `kissButton(pi)`.
- **Flight**: `updateKisses(dt)` (called in `update` after `updateHugAnim`) moves each kiss in steps of `CFG.KISS_STEP` at `CFG.KISS_SPEED`, up to `CFG.KISS_RANGE`. Each step checks, in this order:
  - `seeSolidAt` (the sight grid: every wall kind, trees, rocks, cottages, the map edge → puff, done; ponds, water and bushes pass);
  - the hit: `dist < big.r + CFG.KISS_HIT_PAD` **and** `los(kiss, big, seeSolidAt)` (never through a wall);
  - the end of the range.
- **Hit**: `kissHit(k)` always bursts hearts. There is no damage while `big.stun`, `big.hugCd` (the 0.3 s after the shock), `big.blush` > 0 or a win is already running (`pendingWin`).
  - Otherwise `big.hp -= CFG.KISS_DAMAGE` (0.5, floor 0), `big.blush = CFG.KISS_BLUSH`, `big.blushBy = k.owner`, `pushCd` cleared, pop texts `kissHit` + `blush`; `hp` 0 → `winSoon()` (the same path as the last hug: `pendingWin`, rewards, stars). A hug ends the blush.
- **Touch button** (a slot shared with the rescue kit): `kissBtnRect(pi)` (size `LOOK.KISS_BTN`; bottom right, or bottom left for P1 with two players; a phone: `LOOK.PHONE_KISS_BTN`).
  - On touch, in `play`, `drawHUD` draws for each player `kitButton(pi, t)` while `canUseKit(littles[pi])` (id `kit:<pi>`), else `kissButton(pi)` when `inv.kisses > 0` (id `kiss:<pi>`); both push into `buttons[]`. `pointerdown` hit-tests `buttons[]` before it starts a stick, so a touch on the button never starts a joystick.
  - The button is grey when the player cannot act, is in the house or during `kissCd` (a cooldown arc). After a kit `kissCd` is at least `CFG.KIT_SLOT_LOCK` (0.6 s), so a double tap on the slot does not throw a kiss. The HUD also shows the stock (picture + ×N) next to the mittens, for kisses and kits.
- **3D**: `syncKisses` keeps one mesh per kiss in `kissGroup` (`kissMeshes` by id): an extruded pink heart at `KISS_Y` (chest height) with a sparkle trail; `rebuild3D` clears them. The Big One's blush (`syncBig`): `headMat.emissive` red, `cheeks` visible, head tilted up, hands together; a 💗 label in `drawMarkers`; pale cone in `updateCone`.

## Rescue kit

- **Shop and stock**: `RESCUE_KIT = { price: 50, pack: 3 }`. `buyRescueKit()` (like `buyKisses`) takes the price and adds the pack to `progress.inv.rescues` (one pool for both players); not enough coins → the `nope` sound. `resetProgress` clears it; `loadProgress` forces it to a whole number ≥ 0 (old saves → 0).
  - Shop card `k: "rescues"` in `shopCards()` (texts `kit`, `kitDesc`, `kitPack(n)`, `kitHave(n)`), picture by `itemPicture`.
- **Who and when**: `KIT_STATES = ["down", "home", "rest"]`. **`canUseKit(l)`** = the `play` phase, no `pendingWin`, `l.kind === "player"`, `l.state` in `KIT_STATES`, and kits left in the game's stock. It is one rule for the button, the hint and `useRescueKit`; the play screen's own check is the client's `canKitNow`.
- **Use**: `useRescueKit(pi)` returns `false` and does nothing unless `canUseKit(littles[pi])`. Otherwise:
  - one kit is spent from the game's stock (`spent` event; the client saves it at once);
  - `state = "ok"` where he is (in the house he just walks out); `invuln = CFG.KIT_INVULN` (2 s); `rescue`, `downTimer`, `restTimer`, `path` reset; `kx` / `ky` (the push slide) zeroed, so he gets up exactly where he lies; `moving`, `botWait`, `fleeT` reset;
  - `kissCd = max(kissCd, CFG.KIT_SLOT_LOCK)`; pop text `kitUsed`, a star burst, sound `kit`; his first-time hint is hidden (`hint { kind: "kitOff" }`).
  - `stats.rests` and `stats.playerRests` are not touched: a kit while `down` counts no rest (no penalty, the "nobody rested" star stays, no step towards the loss); in `home` / `rest` the rest already counted stays.
- **Inputs**: `onKey` (play) → `kitKeyPlayer(code)`: `KeyQ` → 0 always, `ShiftRight` → 1 only with two players (one player: Right Shift does nothing). Gamepad: `LOOK.PAD_KIT` (3 = Y / △) in `onPadButton(b, pad)` (with two players pad i acts for player i). Touch: `kitButton(pi, t)` in the kiss slot (see Air kisses): green, pulsing ring, badge with `inv.rescues`;
  on a phone `drawHUDPhone` does the same for player 0.
- **First-time hint**: `push(t)` for a player while `!kitHintDone` and he has kits sets `kitHintDone` (once per level in total, not per player; the game's) and emits `hint { kind: "kit", slot }`.
  - The client keeps the timer: `ui.kitHintT = CFG.KIT_HINT_TIME` (4 s), `ui.kitHintPi` = that player. `hintTick` counts it down, every new game clears it, and a kit used by that player (`hint { kind: "kitOff" }`) hides it.
  - `kitHintOn()` = play, `ui.kitHintT > 0`, `canKitNow(littles[ui.kitHintPi])`. `drawKitHint(x, y, w, h, r, note, size, min)` draws a plate above the rest bars (desktop: bottom centre; phone: bottom left), text `kitHintText()` = `kitHint` plus ` (kitKey1|kitKey2)` on a computer without touch. It records `hudRects` id `kitHint` and `ui.kitHintRect` (→ `__bb.kitHint`).

## Half hearts

- `big.hp` holds 0.5 steps (hug power is whole, kiss damage 0.5, both exact in floating point).
- `heartFill(i, hp)` (`ui/hud.js`) = `clamp(hp - i, 0, 1)` (1 full, 0.5 half, 0 empty). The hearts bar draws each heart as a little cloud picture by its fill; the code-drawn fallback `drawHpHeart(x, y, s, f)` draws a half as left red / right grey.
- Only whole hearts lost speed him up: `difficulty(…, lost)` adds `Math.floor(lost) * CFG.BIG_SPEED_PER_HIT`; `bigBoost()` returns that boost, `updateBig` uses the capped `bigSpeeds()`.
