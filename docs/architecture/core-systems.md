# Core systems: randomness, simulation, hearing, tricks, items, coins, story

How the game's random numbers, the simulation mode and event log, the autopilot, the Big One's hearing, the world tricks and world items, the generated numbers and balance checks, the coins economy, and the story, anger and bosses work now.

Part of the code map: [architecture.md](../architecture.md).

## Randomness

- **Gameplay** randomness goes only through **`rng()`** (`src/core/util.js`): a `mulberry32`, seeded randomly at start, so normal play differs every time. `window.__bbSeed`, set by a test's init script, seeds it at start instead, so the start-up `resetWorld` is seeded too. `rand(a, b)` draws from `rng()`.
  - Users: item and star spawns (`spawnItem`, `spawnStar`), `randomFreePoint`, the Big One's look timers and `lookSign`, bot timers (`botWait`, lurk, `botAttackCd`), `makeLittle`, `resetWorld`, `steerPoint`'s default repath delay, the hearing chance and look time.
  - **`seedRandom(n)`** reseeds it (`seedRandom()` without a number: random again). Same seed + same inputs = the same game.
- **Visual** randomness uses **`vrand(a = 0, b = 1)`** on `Math.random`: `burst` particles, the hearts during the hug ride, camera shake in `syncScene`, snow in `buildMap3D`, `randomOutfit`. It never touches `rng()`, so sim mode (no particles) draws the same `rng()` sequence as normal play. The level generator and the 3D decorations keep their own seeded `mulberry32`.
- **Guard**: `noGameRng(name, fn)` sets `rngOff = name` while `fn` runs. It wraps `generateLevel` (and `layoutLevel`), `rebuild3D` and the render half of `frame()`. A `rng()` call inside it:
  - with **`strictRng`** on (tests: `openGame` sets `window.__bbStrictRng` by an init script, the client passes it to `setStrictRng` at start) it throws `"<name>: gameplay rng() used; ..."`;
  - in normal play it falls back to `vrand()`, so the level still starts and the gameplay sequence is not consumed.
- `rngDraws` counts gameplay draws (a test checks that the autopilot's decision draws none).
- `tests/balance.spec.js` "same seed, same game" (`@fast`) also scans the game code (`src/**`): `Math.random` is allowed only in the `rngNext` seed and in `vrand`.

## Sim mode and the event log

### Sim mode

- `simMode` = `?sim=1` (`openGame(page, { sim: true })` in `tests/helpers.js` adds it to the query, also next to `?phone=1`; `openSim(page)` is the same) or `sim(true)`.
- In sim: `frame()` only requests the next frame (no `update`, no drawing), `rebuild3D` returns at once, `burst` makes no particles, `initAudio` / `playSound` play nothing (and count nothing). `sim(false)` rebuilds the 3D scene.
- `sim(on?)` returns `{ on, renders, draws, sounds }`: counters for the test (`render3D` calls, `drawUI` calls, sound requests outside sim).
- **`simRun(seconds, dt = CFG.STEP, stepFn = update)`** calls `stepFn(dt)` in a loop until the game's phase is `"won"` or `"lost"` (a started win plays to its end, so does the loss beat), at most `round(seconds / dt)` steps, and returns plain `{ ended, win, lost, time }`. `__bb.simRun` passes the client's `stepGame`.
- A deterministic run = `seedRandom` + `startGame` + `simRun` inside one `page.evaluate` (no real frames between them).

### Event log

- **`src/core/events.js`**. `events` = `[{ t, type, ...data }]`, plain data only, added by `logEvent(type, data)`. `t` = `stats.time` (game seconds since the last `resetWorld`).
- The log is a **ring** capped at `CFG.EVENT_LOG_MAX` (5000): once full, `pushEvent` overwrites the oldest event and moves `eventsHead`. After a wrap the array is not in time order; `orderedEvents(g)` is (the `__bb.events` getter and the balance report read that). The cap is read at each push (tests change it).
- It is cleared in `startGame` (not in `resetWorld`, so shop buys between levels are logged until the next level starts).
- **Reading by count**: `pushEvent` adds one to `G.eventSeq` for every event (it counts all, also the ones the ring dropped). `eventsSince(seq)` returns the events logged since the count `seq`, oldest first (reading the ring's tail, never by array index).
  A watcher keeps the count it last saw (`secrets.js`: `S.seq`) and asks again each step. `KEEP` of the client's last game does not carry `eventSeq`: a game starts at 0.
- **Event types** (`who` = the Little One's `id`):
  - `hug { power, who, kind }`, `push { who, blocked }` (`blocked`: the shield took it), `down { who, kind }`, `rescued { who, by: "bot"|"player" }`, `rest { who }`, `back { who }`
  - `kiss { who, result: "hit", blush }` / `kiss { who, result: "miss" }`, `kit { who }`, `star { who }`, `item { kind, who }`, `slip {}`, `thrownOut { who }`, `win {}`, `lose {}` (the players' 3rd rest, logged when the beat ends)
  - `heard { who, kind }` (the Big One turned on noise), `hearMiss { who, kind }` (the noise reached `NOISE_TURN` but the `HEAR_CHANCE` roll failed), `widePush`
  - `snake` (SPEC-111: the banana snake popped; `slot` null, the sound `snake_pop`; the same pop sends `dad_scared` from the Big One's place and the pop text `scared`; see `snake.js`)
  - `secret { id, slot, x?, y? }` and the album's `found` / `albumPageDone` (see `secrets.js`, `finds.js`); `rainCoin` (the boss's coin rain)
  - the tricks' and world items' own lines: `splash`, `sprinkler`, `bell*`, `wave`, `truckNone`, `worldItem`
- **Economy events** are logged with `logEcon`: the log keeps them like any event and the client also gets them in the effect queue as `{ type: "game", e }`, so each is applied exactly once and in order. They are:
  - `coins { reason: "star", amount }` at a star pickup (the slot is the `who` of the `star` event just before it);
  - `spent { slot, kind: "kiss" | "kit" | "glove", glove? }`;
  - on a win, `result { world, n, time, win, nobodyOut, fast, stats: { hugs, playerHugs, rests, starCoins, ... }, perSlot }` right after `win`;
  - a practice win logs `practiceWin` instead of `win`;
  - `secret`.
  The other coins lines of the reward are logged by the client when it pays them (`addCoins`).
- **Effect queue `G.fx`** (not capped, drained by the client every step; `createGame({ fx: false })` keeps none): `sfx { name, slot? }`, `burst { kind, x, y, n, color }`, `pop { key, args, x, y, color, meaning }` (an `I18N` key and its arguments, the client translates;
  `key: null` means `args[0]` is the text itself, `"!"` or `"+3"`), `shake { t }`, `wave { x, y, r }` (a wide-push ring), `hint { kind: "kit" | "kitOff" | "heard" | "practice", slot, step }`, `mood { level }`, and `{ type: "game", e }`.
- **`coins { reason, amount }`** is logged by `logCoins`, called only by `addCoins` / `spendCoins` (see [Coins economy](#coins-economy)), at every change of `progress.coins`. Reasons:
  - the win lines of the reward: `firstWin` or `replay`, `newStars`, `hugs`, `rain`, `rests` (negative); `hugs` alone when a level is left;
  - `star` (+`STAR_COINS`) at pickup in `updateStars`;
  - purchases with the negative price: `buy:mittens|mega|kisses|rescues`, `buy:hat:<id>`, `buy:jacket:<id>`, `buy:pants:<id>`, `buy:big:<id>`, `buy:upgrade:<key>`.
  - Zero amounts are not logged. The sum of `coins` events = the change of `progress.coins`.
- **`lastReward.parts`** = `[{ reason, amount }]` in win-screen order: `firstWin`|`replay`, `newStars`, `star` (= `stats.starCoins`; no `coins` event for it at the win, it was logged at pickup), `hugs`, `rain`, `rests`; zero parts left out. `lastReward.coins` = the sum of `parts`. On leaving early: `hugs` and `star` parts.

## Autopilot

- **`src/core/autopilot.js`** drives the **player** Little Ones for balance runs and tests; bots keep their own AI. It acts only like a player: `autoDecide` writes into the player's input slot.
  **`autoMove[pi]`** = `{ x, y }` (length at most 1) is added to the slot's stick like one more stick, and the slot's 💋 / 🩹 flags are fired by `readInputs` at once (the kit only when `canUseKit`) — the same buttons a player presses through `pressKiss` / `pressKit`. It never writes the Big One's, the bots' or the Little Ones' state, `CFG` or `progress`, and draws no `rng()`.
- **`autopilot(on?, style?)`** returns `{ on, style }`; style `"careful"` (default) or `"reckless"`; off clears `autoMove`. **`autoThink(dt)`** (called by `update` before `updatePlayers`; only in `play`) rebuilds `autoMove` every step.
- **`autoNavs`** (Map by player id to `{ x, y, r, path, repath }`, via `autoNav(l)`) is the autopilot's own path memory, so it never writes `l.path`. Paths come from **`steerPoint(e, gx, gy, dt, avoidCone, repathIn)`**, the target-point half of `steerTo` (A* with the bots' cone and danger costs),
  split out so the autopilot can use it with a fixed repath delay (`CFG.AUTOPILOT.repath`) instead of `rand()`. `steerTo` = `steerPoint` + the move. `resetWorld` resets `autoNavs` and `autoMove`.
- **careful** (`autoGoalCareful`), in priority order:
  - a slipped Big One: straight at him;
  - a downed friend no bot is closer to (unless the Big One is dangerous and near him);
  - a bonus star or a non-banana item within reach while he can't see it (a world item is not a pickup for it, see [World items](#world-items));
  - his back (`backPoint`): from far along a path around his view, near and in front of him circling sideways.
  - `bigCanPush()` = no stun, slip, blush, `pushCd` or `noPush`.
  - Kit: when it can use one and has waited `kitWait` s unhelped (or is already limping or resting). Kiss: facing him, in range, line of sight, he can be blushed.
  - It tiptoes (`autoMove` length at most `TIPTOE_MULT`) while `autoTiptoe(l)` (see [Tiptoe and hearing](#tiptoe-and-hearing)).
- **reckless** (`autoGoalReckless`): straight to his back, no hiding, no rescues, no buttons; always runs.
- All its distances and times are in **`CFG.AUTOPILOT`** (`repath`, `itemReach`, `pickSafe`, `rescueSafe`, `sneakNear`, `orbit`, `orbitStep`, `orbitR`, `arrive`, `backNear`, `backDist`, `hugIn`, `minStep`, `kitWait`, `kissAim`, `kissReach`).

## Tiptoe and hearing

### Input to speed

- The client's `deviceInput(l)` (written into the player's input slot by `fillInputs` before each step) adds keys, gamepads and touch sticks into one vector (a touch stick adds only its direction, a unit vector).
  Its length `t` (at most 1) becomes the speed fraction `f`: `t < CFG.TIPTOE_MAX` gives `TIPTOE_MULT × t / TIPTOE_MAX` (tiptoe, up to `TIPTOE_MULT`), else `t` (run). Keys alone give length 1 (run).
- **`tiptoeKey(pi)`** caps `f` at `TIPTOE_MULT`. `TIPTOE_KEYS`: one player, either Shift; two players, P1 `ShiftLeft`, P2 `Slash` (the key left of Right Shift; "." on a Russian layout). Not Ctrl: with it P1's keys become browser shortcuts (Ctrl+W); Right Ctrl does nothing. `ShiftRight` stays P2's kit key (`kitKeyPlayer`).
- The autopilot's `autoMove[pi]` is added after that, unchanged (its length already is the fraction).
- `updatePlayers` moves at `moveSpeed(l) × m` and stores **`l.speedFrac`** = `m` (0 when not moving); `updateBots` stores the fraction it steered with.
- **`isRunning(l)`** = state `ok`, `moving`, `speedFrac >= TIPTOE_MAX`. Tiptoe gives at most `TIPTOE_MULT`, which must stay below `TIPTOE_MAX` (`tests/invariants.spec.js` also checks `TIPTOE_MULT >= 0.5`).

### Hearing in `updateBig`

- Fields on `big` (set in `resetWorld`): `noise`, `hearCd` (s until he hears again), `hearFace` (the angle he turns to), `hearTurnT` (turn time left), `hearRate` (rad/s of that turn), `hearLook` (s he keeps looking).
- Every frame `hearCd` counts down and **`bigDeaf()`** (not `play`, `pendingWin`, `stun`, `blush`, `slip`, `pushCd`; not `noPush`) calls `stopHearing()` (noise, turn and look to 0). **`bigListens()`** = `!bigDeaf()` is the one gate for `hearNoise`, the tap-tap lines and the careful autopilot's tiptoe.
- When he sees someone (`target`) the turn and look are dropped, the noise decays and the chase runs as usual; `hearNoise` is not reached.
- Otherwise **`hearNoise(dt)`** runs before the search / look / patrol branches, so he still hears while he `search`es (a run decision: gating `search` too turned two balance targets red). While `hearCd <= 0` and `bigListens()` it sums `NOISE_RATE × dt × audible(l)` over all Little Ones.
- **`audible(l)`** = 0 unless `isRunning`, no cloak, not `inSafe`, within `HEAR_RADIUS × CELL` and at an angle of at least `VISION_HALF` from `big.dir`; then 1 with `los` on the sight grid, else `HEAR_WALL`. A `loud` trick effect widens the radius for a kid (see [World tricks](#world-tricks)). Something heard: added;
  nothing heard (also during the cooldown): `noise` decays by `NOISE_DECAY × dt`.
- **At `NOISE_TURN`** with a loudest runner (largest share, tie to the nearest), first the chance is rolled: `CFG.HEAR_CHANCE` (`hearChance()` of `practice.js`: 1 on the lesson's tiptoe step). A chance below 1 draws `rng()` (the gameplay stream, so sims repeat; a chance of 1 draws nothing).
  A miss sets `noise = 0`, `hearCd = HEAR_MISS_COOLDOWN`, logs `hearMiss { who, kind }` and returns (no turn).
- **Heard**: `noise = 0`, `hearCd = HEAR_COOLDOWN`, `hearFace`, `hearTurnT = HEAR_TURN_TIME`, `hearRate`, `hearLook = rand(HEAR_LOOK)` (a gameplay `rng()` draw), `state = "look"`, `timer >= turn + look`, goal and path cleared; event `heard { who, kind }`; a player with `!heardHintDone` starts the hint.
- In `look`: `hearTurnT > 0` calls `turnToward(hearFace)`; then `hearLook` counts down without the look spin; then the usual spin.

### Overhead mark

**`bigMark()`** (`hearing.js`) returns the one mark `drawMarkers` draws, first match wins:

1. `💗` while he is kind (the kind walk), else the slip mark by `slipKind` (`SLIP_MARK`: `🍌💫` for the banana)
2. `?!` (stun), `💗` (blush)
3. `🔔` (the school bell holds him: `trickMark()`)
4. `✈` (`watch`: he looks at the paper plane), `🧁` (`cake`: walking to a cupcake)
5. `❓` (`look` with `hearTurnT` or `hearLook` > 0), `👂` (`noise >= NOISE_WARN`), `💦` (`noPush`)
6. `!` (chase), `""`

❓ / 👂 are drawn at `fz(30 | 26, "main")`.

### Heard hint

- `heardHintDone` (once per level for all players) is the game's. The game emits `hint { kind: "heard", slot }`; the client keeps the timer `ui.heardHintT` (`HEAR_HINT_TIME`) and `ui.heardHintPi`, counts it down each step (`stepGame`) and clears it with every new game. `heardHintOn()` = `play` and `heardHintT > 0`.
- `heardHintText()` = `heardHintTouch(tiptoeTap)` on a phone or a touch device, else `heardHint(heardKey())` (`heardKey2` for P2 with two players, else `heardKey1`).
- **The notice plate** (`ui/hud.js`): `noticeOn()` = a first-meeting tip is up or `heardHintOn()`; `drawNotice(box, pic)` draws the one plate of this place, the tip ([client.md](client.md#first-meeting-tips)) else the heard hint / "Found it!", through `hintPlate(id, text, box)` (`box` = `{ x, bottom, w, size, min, pad, picture }`; up to two rows, `noteRows`, widths × `TEXT_TEST_SCALE`, its bottom edge at `bottom`):
  - desktop: 600 px, centred above the rest bars and the kit hint (30 px higher on a touch screen while the touch hint shows);
  - phone: at the bottom left above the rest bars and the kit hint (and the touch hint while it shows).
- While a tip is up the heard timer waits (`hintTick`), and a new tip waits for a running heard plate.
- `hudRects` id `heardHint` (the phone banner avoids it in `placePhoneBanner`); `heardHintRect` `{ x, y, w, h, text, rows, size }`, reset in `drawUI`.

### Visuals

- `syncLittle`: tiptoeing (`moving`, `0 < speedFrac < TIPTOE_MAX`) tilts the `rig` by `TIPTOE_LOOK.lean`, lowers it by `low`, bobs by `bob`, and swings limbs by `swing` (`walk` grows with the fraction, so the steps are slower too).
- **`drawTapLines()`** (first in `drawMarkers`; nothing unless `bigListens()`): for every `audible` Little One, `taps` white strokes with a dark edge on each side of the feet, `tap` UI px long (CSS px on a phone), shown while `|sin(walk)| > tapShow`. **`tapLines`** = their ids (also on the blink-off frames).
- **`stickMarks`** = `{ x, y, R }` per stick drawn this frame (no tiptoe ring), reset in `drawUI`.

### Bots and autopilot

- **Bots** (`updateBots`): `attack` within `(HEAR_RADIUS + TIPTOE_NEAR) × CELL` of him: speed × `TIPTOE_MULT`. `lurk`: × `TIPTOE_MULT` within `HEAR_RADIUS × CELL`, else × `CFG.BOT_LURK_MULT` (0.8; below `TIPTOE_MAX` 0.85, so silent too). `rescue`, `flee`, `leave`: full speed (running).
- **Waiting places**: a waiting bot's place is `lurkPoint(back + BOT_SPREAD_ARC × ((rank in the team + 1/2)/n - 1/2), spots)` — the next angle when the place is within `BOT_SPREAD_GAP` of a place taken this step. `giveWay` steps him `BOT_SPREAD_PUSH` px/s away from any bot on his feet nearer than `BOT_SPREAD_GAP`. (SPEC-100)
- **Autopilot**: `autoTiptoe(l)` = `bigListens()`, within `(HEAR_RADIUS + TIPTOE_NEAR) × CELL`, at an angle of at least `VISION_HALF` from `big.dir`; then `careful` caps the `autoMove` length at `TIPTOE_MULT`. `reckless` always runs.

### Tests

`tests/gameplay.spec.js` (tiptoe inputs, turning, silence on tiptoe, deaf states, cooldown, noise to chase, the hint, bots, autopilot, tap-tap lines), `tests/phone.spec.js` (the stick always runs, the 👣 toggle, the hint on a phone), `tests/i18n.spec.js`, `tests/invariants.spec.js`.

## World tricks

Each world has one trick (`CFG.WORLD_TRICK`: Park `puddles`, Field `sprinklers`, City `truck`, School `bell`, Beach `waves`, Winter `footprints`; numbers in `CFG.TRICKS`). A trick is a core module `src/core/tricks/<name>.js` (shape and helpers: `kit.js`).
Its state is plain data in **`G.trick`** = `{ name, pieces, meta, st, fx, t }` (null in a practice game, the tutorial, or a world with none; `__bb.trick` reads it). Hooks, in the order a level meets them:

- **Generator** (`build.js layoutLevel`, after the mirror): `placeTrick(world, { items, doors }, lv, type, tier, seed)` gives `gen.trick = { name, pieces, meta }` from the module's `place(ctx)`.
  - `ctx` has its own seeded stream (level seed × attempt; never the layout's `rng`, so a layout is the same with tricks on or off, and never the game's `rng()`).
  - `ctx` offers `spot(w, h, m, ok?)` / `free` / `take` over the finished map (walls, water, trees, houses and door aprons are occupied).
  - Pieces are cells: `{ shape: "circle", cx, cy, r }` or `{ shape: "rect", x, y, w, h }`, or any `cells: [[x, y], ...]`, plus the trick's own fields.
- **Validator** (`validate.js validateLevel`): `validateTrick(gen)` fails the attempt with `trick:house`, `trick:apron`, `trick:bounds`, `trick:blocked` (the centre on a wall;
  exempt with `ground: "none"`) and, for a module with `blocksDad: true`, `trick:path` when its cells leave no path between the houses' doors (`grid.js housePathLen`, the housePath rule's own A*). Then the module's own `validate(trick, gen)` runs. A failed attempt is rejected like any other fail (the layout of the next attempt).
- **Game**: `applyWorld` sets `G.trick = makeTrick(gen.trick)`; `buildGame` calls `initTrick()` (`t = 0`, `st = {}`, `fx = newFx()`, the module's `init(T)`).
  - `update` calls **`stepTrick(dt)`** after the kids moved and before Dad decides (the trick's clock `T.t += dt`; the module's `step(T, dt)` keeps its timers in `T.st` and rewrites the effect fields).
  - `updateBig` calls **`bigStepTrick(dt)`** once he can act (true = the trick took his step; it may also just set his state and return false).
- **Effect fields** `T.fx` (all empty = no effect), read through `tricks/query.js`:
  - `hide`: areas in px where a kid is hidden (`canSee`)
  - `sight`: areas that block his sight like a wall (`seeSolidAt`)
  - `noDad`: a cell mask he never enters (`moveSolidBigAt` and `bigGrid`)
  - `slow` + `slowMul`: a kid's speed on that ground (`moveSpeed`)
  - `loud`: `{ kidId: n }`, heard from `n × HEAR_RADIUS` (`audible`)
  - `quiet` + `quietRange`: areas where a kid tiptoes while Dad is within the range (`trickQuiet`)
  - `freeze`: 0 / 1 warning / 2 ring, the bell (`trickFreeze`)
  - `kidCost`: the price of a `slow` cell in the kids' A* (`trickKidCost`)
  - `hideReach`: px, how near a bot looks for a hiding place (`trickHideSpot`)
  - `mark`: a mark over Dad's head (`trickMark`)

  A trick writes the fields; it never edits `big.js` / `vision.js` / `hearing.js`.
- **Fitting** (`applyWorld` calls `fitTrick(gen)` after `buildGrids`): a module with `blocksDad` (the sprinklers and the waves) draws candidates (the sprinklers: `meta.want` + `CFG.TRICKS.sprinklers.spare`; the waves: every free strip of the edge, `meta.want` = all of them).
  `fitTrick` keeps, in order, the ones that leave a path between the houses' doors (`grid.js housePathLen`; all kept at once), then calls the module's `fit(trick)` (the sprinklers spread their phases over the cycle).
  - So a level never loses an attempt, and a kids' map never changes, because of its trick; `validateTrick` still checks what is left.
  - `trickDadSolid` also stops `steerPoint` from walking Dad straight to a goal inside a spray when A* finds no way (he waits at the edge).

### The six tricks

- **Puddles** (Park): `fx.loud[kid] = splashMul` for `splashTime` s after a running kid enters a puddle; `hearing.audible` hears a loud kid running or not.
  `fx.quiet` (puddle + a lookahead) with `quietRange = splashMul × HEAR_RADIUS` gives `trickQuiet(l)`: `bots.js` slows to `TIPTOE_MULT` there and the careful autopilot caps its stick (`autoDecide`). Client effects: pop `splash` (I18N), burst kind `splash`, sfx `splash`.
- **Sprinklers** (Field): `sprinklerPhase(piece, t)` (also the client's: `three/tricks3d.js`). While a spray is on, `fx.hide` has its circle and `fx.noDad` its cells. `bots.js` flee to the nearest spray within `hideReach` cells (`trickHideSpot`; bots that only lurk do not use it, it cost the hugs); the careful autopilot goes to one when Dad can push and sees it now (`canSee`).
- **Truck** (City): `place` finds the lane on the finished map's `pcx.occ` (so the loop never touches a house, apron, wall, tree, bush or water) with its own stream. `step` drives it along the loop at `PLAYER_SPEED × speedMul` and writes its 2×1 body into `fx.sight`. The drawn truck turns by time (`LOOK.TRICK_LOOK.truck.turn` a second), not by frame.
  - It is **not solid**: kids and Dad walk through it, so it can never squash or trap anyone (a moving wall could press a kid into a real one). It waits while someone is in or in front of it (`maxWait` s, then `passTime` s through them). Because it blocks nobody it needs no `fitTrick` pass.
  - The level report has `trick: { name, n, loop }` (`loop` "none": no lane; the game logs `truckNone`).
  - `query.js trickHideSpot` also gives the point behind a sight blocker as Dad sees it, so bots flee behind the truck and the careful autopilot goes there; `fx.hideReach` says how near.
- **Bell** (School): `bellPhase`; the ring is the last `ring` s of each `every` s.
  - Its `bigStep` runs only where all of Dad's own gates have let him act (stun, slip, red, standing after a push come first and win), never in a practice game or while he walks home kind, and not while he is in `chase` (a ring does not stop a chase).
  - He stays in state `look` for the ring (the stall guard exempts `look` in its short check, and the 15 s long check does not meet a 3 s ring), turns `TAU` in `ring` s, spots a kid who runs (`speedFrac >= TIPTOE_MAX`) and passes `canSee` from his side, and at the end goes `chase` then `lastSeen`.
  - HUD: `ui/hud.js drawBellHud` (a plate under the timer on both HUDs: a shaking bell and 2, 1; in the ring a swinging bell and "Freeze!") and `drawFreeze` (the banner of the first ring, `ui.freezeT`, from the hint `freeze`); probe `__bb.bellHud`.
  - `fx.freeze` (1 warning, 2 ring) feeds `query.js trickFreeze`: bots tiptoe / stand still when near Dad or in his sight and he is not chasing; the careful autopilot too.
- **Waves** (Beach): the Beach has no sea inside the fence (a sea is drawn outside it, below the map), so the trick places its own shore band. `place` reads `pcx.occ` for the free 2-deep runs along the bottom edge (else the best edge); `fitTrick` drops a strip that would shut the way between the doors (`blocksDad`); `meta.off` is the band's seeded phase.
  - While the wave is up `T.st.k` (0 to 1 to 0, `rise` s each way) sizes the 3D water sheet (`three/tricks3d.js`, animated groups, never batched; the calm band is a batched strip of wet sand with a darker inner edge).
  - Bots and the autopilot: `path.js` adds `trickKidCost` to the kids' A* and refuses a straight line through a wave; `fleePoint` skips wet points. Levels with a short band (rooms, 11-13) are the lowest: a few strips on the side edges.
- **Footprints** (Winter): `st.prints` is drawn by `three/tricks3d.js syncPrints` into the pooled instances (colour fades to the snow, size shrinks). The map is one `fx.quiet` area with `quietRange` cells: `trickQuiet` (also: not while Dad chases) makes the bots and the careful autopilot tiptoe near him.

### The "New here!" card

- `menus.js playCard(1)` opens it the first time (`tipDue(world)`: the world is open and `progress.seen.trick_<world>` is false). The key is a field of `seen` (`story.js TRICK_SEEN_IDS` in `SEEN_IDS`), so old saves load it as false and a newer save's unknown keys are kept.
- The level card's **?** button (`card:tip`, next to the story button) opens it again (`openTip`); OK / the close button / Back close it (`closeTip`, `goBack`).
- Texts: `I18N.newIn`, `tipTrick[world]`, `tipItem[world]` (the item lines follow the [World items](#world-items) table).
- Tests set `window.__bbNoTips` (`openGame` does, `{ tips: true }` does not), as for the intro and the tutorial. Probe `__bb.tipCard` (`{ open, info }`).
- Art: sheet 37 gives `ui_puddle ... ui_snowprints`, `item_football`, `item_paperplane`, `item_watermelon`, `item_snowball` (not resident); sheets 40 / 41 give `tips_main` / `tips_bonus` (1000 px wide, `size: "tip"`, not resident; 41 cropped to its top half).

### No trick in practice; tests

- `applyTutorialMap` has no `gen.trick`; `stepTrick` / `bigStepTrick` also check `G.tutorialGame`.
- Tests: `tests/core/tricks.test.mjs` (the framework: the tables, all 120 levels with tricks on, determinism, the hooks with a fake module in the Park's slot, practice), `tests/core/tricks-park-field.test.mjs`, `tests/core/tricks-city.test.mjs`, `tests/core/tricks-beach.test.mjs`, `tests/core/tricks-school-winter.test.mjs`,
  `tests/tricks.spec.js` (their 3D pieces and the bell HUD), `tests/tip.spec.js` (the "New here!" card: once per world, the ? button, keyboard / gamepad / touch, fit in four languages).

## World items

Each world has its own item next to the banana: `CFG.WORLD_ITEM` (park banana, field football, city cupcake, school plane, beach watermelon, winter snowball), numbers `CFG.WORLD_ITEMS`, never in a practice game. The code is `src/core/worlditems.js`; `rules.js` only spawns them and calls it.

- **Spawn** (`rules.js spawnItem`, `normalKind`; `worldItemKind` and `itemLife` are in `worlditems.js`): one draw; the world item takes the top `shares.world` (0.15) of the draw, the banana keeps 0.1 (the Park: 0.25, no extra).
  - No item is put where `trickKeepsDadOut(x, y)` (`tricks/query.js`: the mask, or a piece of a trick with `blocksDad`, `T.keepsOut`) says Dad does not go: a cupcake in a spray or a wave would keep him waiting at its edge.
  - The lying ones stay `ITEM_LIFE` + 8: the banana by `bananaLife`, the watermelon and the cupcake by `lyingLife`.
- **Launchers** (football, plane, snowball): `touchWorldItem(it)` (from `updateItems`): a kid who is `moving` touches it and `G.shots.push({ id, kind, x, y, dx, dy, left, bounces, t, by, seen })` goes in his run direction (a bot's `moveDir`, a player's `dir`; tiptoe launches at the same distance).
  - `updateShots(dt)` (in `update`, after the kisses) moves a shot in 4 px steps: a wall stops it (the football bounces once, `bounces`); a hit on Dad (football, snowball; he is not lying / shocked / kind) lays him down.
  - The plane flies on and, the first time Dad sees it (`seesPoint`, not while he chases, lies or is shocked), sets `big.watch`.
- **Lying ones**: the watermelon (Dad on it: `slideX / slideY / slideT`, 2 cells in the way he walks, `slideStep` in the slip branch of `updateBig` / `updateBigPlayer`) and the cupcake (Dad within `near` px, not while he chases).
- **His states**: `dadDown(kind, time, mul)` reuses the banana's `slip` timer, so every rule that knows `slip` holds for all of them: huggable from any side, no push, no chase, bots run to hug, the careful autopilot goes to him, hearing off, the kind walk resets it.
  `slipKind` (`banana` / `ball` / `eat` / `freeze` / `melon`) only picks the mark (`hearing.js SLIP_MARK`) and the pose. A boss gets `time × bossMul` (the banana stays as it was).
  - Fields on `G.big`: `slipKind`, `slideX/Y/T`, `watch` (+ `watchX/Y`), `cake` (+ `cakeT`, `cakeStuck`).
  - `bigStepItem(dt)` runs in `updateBig` **above** `bigStepTrick`, so it also comes before a trick's walk-out (the sprinkler's and the wave's forced step out of the water), and the plane look **takes precedence over the bell ring**.
  - `watch > 0`: he stands in `look`, faces the plane, sees nobody; not set while he chases, lies, is shocked or red.
  - The walk to a cupcake: he sees it within `cupcake.see` cells, can reach it on his own grid (`bigReach`) and sees no kid (`isPrey` + `canSee`, the chase's own test); patrol speed; given up after `giveUp` s, or when he has gone less than `stuckCells` cells in `stuck` s (the stall guard's progress window: `cakeX/cakeY`), so a Dad pressed on a wall never stands in `patrol`.
  - A Dad a player moves (`big.player`) has neither (his AI does not run) and does not eat on contact. The bell's pending chase waits for them as it waits for a stun.
- **Bots and autopilot**: `launcherGoal(kid, hidden, reach)` gives the spot `approach` px behind the item on the line Dad to item, then through it; only if Dad is within 0.85 of the flight, no wall between, and `hidden` keeps the spot out of his view.
  Bots (`bots.js`, the lurk branch, task `kick`) use `kick.reach`, the careful autopilot `kick.autoReach` (a short detour); the autopilot does not treat a world item as a pickup. The stall guard counts `look` (the plane) and a moving Dad (the cupcake walk).
- **3D** (`three/worlditems3d.js`): `makeWorldItemMesh(kind)` (comic parts through `part()`), `syncShots` (football rolls and hops, plane glides at `LOOK.WORLD_ITEM_LOOK.plane.alt` and banks, snowball arcs), `bigWorldPose` (cupcake in his hands and the chewing nod, ice tint and shiver, head up for the plane), `lyingPose(b)` (banana and melon lie on their backs).
  - Pops `bonk` / `yum` / `brr` / `whee`; sounds `kick` / `bonk` / `whee` / `munch` / `freeze`.
  - Pictures: `art.js WORLD_ITEM_ART` (item to icon + emoji; `itemIcon(world)`, `itemEmoji(world)` for the "New here!" card), the marks 🍉 🧁 ✈ in `EMOJI_ART`.
- **Tests**: `tests/core/world-items.test.mjs` (shares, spawn, every item, boss, practice, bots, determinism), `tests/worlditems.spec.js` (meshes, shots, the held cupcake, pops, the card's icon, rule 6).

## Balance checks and generated numbers

- **`CFG` values must be self-contained**: `scripts/docs-numbers.js` and `tests/balance.spec.js` (via its `readValue`) evaluate the `CFG`, `GLOVES`, `KISSES`, `RESCUE_KIT`, `REWARD`, `WARDROBE_TIERS` and `UPGRADES` object literals in Node, without the browser, from the source of `src/core/config.js` (and `LOOK` of `src/client/look.js`,
  listed under `CFG`). Other tests import those modules directly. Values are literals and expressions of literals (and `Math`); a getter may use `this`, a function only its own arguments. (A comment above `CFG` says so.)
- **`scripts/docs-numbers.js`** (`npm run docs:numbers`; `-- --check` exits 1 when stale) writes the table between `<!-- numbers:start -->` and `<!-- numbers:end -->` in `docs/game-design.md`.
  - One row per top-level key of the objects in its `OBJECTS` list: the value (a getter gives its value marked "derived", a function its formula, a nested object one compact row) and the meaning from the source comment. An array such as `WARDROBE_TIERS` gives one row per index.
  - Never edit that section by hand. A spec that adds an object adds it to `OBJECTS`.
  - Exports `render`, `rows`, `section`, `sectionKeys`, `readValue`, `OBJECTS`. `tests/invariants.spec.js` fails on a stale table and on a key missing in the code.
- **`scripts/balance.js`** (`npm run balance`; not part of `npm test`, about 30 s locally; on GitHub `balance.yml`): Node + Playwright's Chromium (SwiftShader flags), the page opened with `openSim()` from `tests/helpers.js` over http from its own `startServer()`, service workers blocked.
  - **`runLevel({ world, n, style, seed, progress })`** runs in the page: `setProgress(progress)` (null = fresh: nothing bought), autopilot, `seedRandom(seed)`, `startGame(1)` (1 player + 4 bots), `simRun(BALANCE.TIME_LIMIT)`, then counts the event log into plain data: win, time, the fast-star target (`__bb.fastTarget(world, n)`,
    the game's own third-star time), hugs, pushes, falls, rescues, rests, kits, kisses, stars, items, coins with parts and `coinsEvents`, `maxGap` (the longest time without an event).
  - **Plan**: every world × level × `BALANCE.SEEDS` careful seeds (seeds `seedOf(WORLD_SEED[world], n, k)`, keyed by the world name so a world's seeds never move when worlds are added), plus 1 reckless seed every `RECKLESS_EVERY`th level.
  - `analyse` checks the targets: wins, Spearman trend, maze block slowest, Park early vs fast-star time, Winter maze vs Park early, rescue rate, rests, reckless vs careful.
  - **Economy**: after the main plan, `economyPlan` builds two more passes. The **replay pass** (each `ECONOMY.REPLAY` level, seed 0, only if that run won, with `progress` = the level already `won` at the first run's stars) and the **upgrades pass** (every `UPG_EVERY`-th level plus the `UPG_EXTRA` levels, seed 0, every upgrade maxed).
  - `analyseEconomy` checks the pace targets (prices read from the page: cheapest shop card, mega mittens, top `WARDROBE_TIERS`, the sum of all `UPGRADES` prices): Park median first-win income; the lowest `STREAK` levels in a row; each world's total; all upgrades vs the first `UPGRADE_WORLDS` worlds in story order (Park, Field, City);
    replay vs first-win coins per game-minute; every replay pays less than its first win; the maxed-upgrades time on `UPG_EXTRA` vs without. A run's income = the sum of its `coins` events (the sim never leaves a level, so a lost run earns only star coins).
  - Writes **`reports/balance.json`** (settings, targets, `economy`, levels, then one line per run in `runs`, `replayRuns`, `upgradeRuns`; the step is the top-level `step`) and **`reports/balance.md`** (targets red/green, per level, per world with an ASCII trend, the "Economy" section). Every run records `lost` (the players' 3rd rest ended it); the per-world and per-level tables have a Lost column. Both are generated, never edit them by hand.
  - Exports `runLevel`, `analyse`, `analyseEconomy`, `economyPlan`, `spearman`, `median`.
- **`CFG.BALANCE`**: run settings and targets (the step is `CFG.STEP`, not a balance setting): `SEEDS`, `TIME_LIMIT`, `WIN_SEEDS`, `TREND_RHO`, `LATE_VS_EARLY`, `RESCUE_RATE`, `RESTS_MAX`, `RECKLESS_EVERY`, `EARLY`, `MAZE`, `CI_LEVELS` (the CI sample: an early and a maze level per world, 12).
  - **`ECONOMY`**: `PARK_PACKS` ([2, 4] cheapest packs per Park level), `STREAK` / `STREAK_PACKS` (4 wins in a row >= mega + 2 packs), `WORLD_PACKS` (a world >= top item + 10 packs), `UPGRADE_WORLDS` / `UPGRADE_SHARE` (all upgrades <= 60 % of the first 3 worlds of `WORLDS`), `REPLAY` (`[world, from, to]` levels) / `REPLAY_SHARE` (0.6),
    `UPG_EVERY` / `UPG_EXTRA` / `UPG_TIME` (maxed upgrades >= 70 % of the time).
- **Tests**: `tests/invariants.spec.js` (speeds, rescue timings, rewards add up, saves, shop / texts completeness, the generated numbers); `tests/balance.spec.js` (determinism `@fast`, sim mode, event log, autopilot, the CI sample of `CI_LEVELS` via `runLevel` on a shared `?sim=1` page, a progress preset).
- **`tests/fixtures/saves/`**: snapshots of all `bebebe-*` keys from older versions, plus `current.json`. The progress part goes through `__bb.loadProgress`; one reload checks the start path. See [Save data](saves.md#save-data).
- **Helpers** (`tests/helpers.js`): `openSim(page, opts)`; `openGame` / `openGameHttp` turn on `strictRng`; `resetGame` also unseeds `rng()` and turns the autopilot off; `softly()` has `toMatchObject`.

## Coins economy

- **Ledger**: **`addCoins(reason, amount)`** and **`spendCoins(item, amount)`** (`src/core/economy.js`) are the only code that changes `progress.coins`.
  - `addCoins` clamps the amount so the coins never go below 0, skips 0, adds, calls `logCoins(reason, amount)` and returns what it added. The client saves after each call.
  - `spendCoins` returns `false` and changes nothing when the coins are short; else it subtracts, logs `buy:<item>` with the negative amount and returns `true`.
  - `logCoins` pushes the `coins` event into `events` (via `logEvent`) and a copy into **`ledger`**, the session list since page load (not cleared by `startGame`, capped at `CFG.EVENT_LOG_MAX`; `__bb.ledger()` returns copies).
  - Callers: `giveReward` (through `payLevel`), `applyGameEvent` (a star's `coins` event), `buyGloves` / `buyKisses` / `buyRescueKit` (`src/client/shop.js`, `spendCoins(kind, price)`), `buyLook` (`src/client/outfits.js`, `spendCoins("<slot>:<id>", price)`), `buyUpgrade` (`spendCoins("upgrade:<key>", price)`). Reasons: see the event log above.
- **Source scan**: `tests/economy.spec.js` "only the ledger writes coins" (`@fast`, Node, `coinWrites(src)`) fails on any write to a `coins` member outside the bodies of `addCoins` / `spendCoins`: `=`, compound `op=`, `++` / `--`, `["coins"]`, aliases, destructuring targets, `Object.assign(..., { coins })`,
  `Reflect.set` / `Reflect.defineProperty` / `Object.defineProperty`, and `progress = ...` other than `freshProgress()` / `loadProgress(...)` or a `...progress` spread. It plants one write of each kind to prove the scan finds it. Tests may still set `__bb.progress.coins` as setup.

### Reward

The reward is computed by the pure **`computeReward(p, result, entitlement)`** (`src/core/progress-rules.js`: progress `p` is not changed, `result` is the level's `levelResult`) and applied by the client's `payLevel` (`payout.js`; `giveReward(win)` = `payLevel(levelResult(win))`).
It returns `{ reward, lines, world }`: `reward` is what the client keeps as `lastReward`, `lines` go to the ledger through `addCoins` in order (each saved), `world` is the change a win makes in the world (`{ name, n, stars, unlocked }`, applied by `applyGain`, never lowering what is there).

- `rewardBase(world, n)` = `REWARD.BASE + PER_LEVEL × n + PER_WORLD × worldDifficulty(world)` (the difficulty index, 0-4).
- **`winScale(v)`** = `Math.round(v × REWARD.WIN_SCALE)` (0.7; `toFixed(6)` first, so 31.5 is not 31.4999...) is applied to the level line (before the floor) and to the new-star coins, each line on its own. The floors, hugs, bonus stars, rain and the rest cut are not scaled. (Andrei's decision: a win pays 30 % less.)
- The fast star needs `stats.time <= fastTarget(world, n)` = `CFG.FAST_TIME(n) + worldDifficulty(world) × CFG.FAST_PER_WORLD` (also read by `scripts/balance.js`).
- **Win**: `first = !worldProgress().won[n]`; the line = `max(winScale(base), FIRST_MIN)`, or for a replay `max(winScale(floor(base / 2)), REPLAY_MIN)`.
  - `restCut = min(rests × CFG.COINS_PER_REST, line - floor)`, so the shown lines always add up.
  - `newStars = max(0, stars - previous best)`, its line `winScale(newStars × REWARD.NEW_STAR)`; the contest lines (SPEC-109, `actionPay` of `core/contest.js`): `hugs = stats.playerHugs × REWARD.PER_HUG`, `rescues = stats.playerRescues × PER_RESCUE`, `lastHug = stats.lastHugs × LAST_HUG`, `badges = stats.badges × BADGE`; `rain` = `stats.rainCoins` collected in the boss's coin rain (already worth `CFG.RAIN.VALUE` each).
  - Every part except `star` goes through `addCoins` (one ledger entry per line; the star coins were paid at pickup). Stars, `won[n] = true` and `unlocked` are written to the current world.
- `lastReward` = `{ win, coins, starCoins, stars, nobodyOut, fast, target, first, base, newStars, newBest, world, level, worldDone, parts, bonusUnlocked, worldOpened, contest }`: `contest` = `levelResult`'s `{ rows }` (null on a loss), `bonusUnlocked` = this win opened the bonus worlds, `worldOpened` = this win opened the next main world (the map switches to it).
- **Not a win**: `addCoins` of the hugs and the rescues (no last hug, no medal), `lastReward = { win: false, coins, starCoins, parts }`. Leaving a level early and a lost level (`levelResult(false)` of the `lost` phase, the `result` economy event) pay the same way; a loss has `stats.playerRests` = `CFG.REST_LIMIT` (`stats.rests`, which counts the bots' rests too, is at least that), no contest and no stars.
- **The contest (SPEC-109, kids' decision 2026-12-19)**: `rules.js` counts what is paid in `G.stats` (`playerHugs`, `playerRescues`, `lastHugs`; a `hug` event carries `last`, a `rescued` event `helper`) and `levelResult(win)` adds `stats.playerRescues`, `lastHugs`, `badges`, `perSlot` (hugs, rescues, lastHugs of every kid, bots too, read from the event log) and `contest` = `contestOf(perSlot, paid)`: the medals (most hugs, most rescues; every kid tied at the best count, none at 0) and a row for each player and each bot that holds a medal. A hug, a last hug and a rescue pop "+N" over the player's head (`coinPop`: a plain `pop` + the `coin` sound, nothing for a bot or in a practice game), so an online client sees a friend's coins like any cosmetic event.
- An online result adds its own lines (the `online*` reasons of `RW_ICONS`; see [Online rooms](online.md#online-rooms)).

### Reward lifecycle

- **`G.rewardDue`** = a level is running and not paid yet: `startGame` sets it; `payLevel`, `resetProgress` and `__bb.setProgress` clear it. A practice game never pays (`G.tutorialGame`).
- **`leaveLevel()`** (first thing in `startGame`, `toMap` and `toHome`; so pause to Map or Home, a restart, the next level) does nothing unless `rewardDue` and the mode is `play` / `pause`. With `pendingWin > 0` (the last heart is gone, the final hug still playing) it clears `pendingWin`, logs `win` and pays `giveReward(true)`;
  during the coin rain it pays the win plus what was collected; otherwise `giveReward(false)` (hugs only). The win path through `winSoon` / `pendingWin` pays once, because `payLevel` clears `rewardDue`.
- A hidden app with a decided win settles it at once (`settleDecidedWin`; the later `result` event then pays nothing; `payRainLate` pays rain coins collected after that as one more `rain` line). See [Errors and lifecycle](client.md#errors-and-lifecycle).

### Wardrobe (`src/client/outfits.js`)

- Hats / jackets / pants / Big One looks have `id` and `price` (`tierPrice(0...3)`, 0 = free; hairs are always free).
- **`skinSel`** = what is shown (may include a locked item while trying on); **`skinKeep`** = the last own look (owned or free). The save stores `skinKeep` by item id (`saveSkins` calls `writeOutfits`), and a level starts with it.
- `ownsItem(slot, idx)` = the save has it (free, or the id is in `progress.owned[OWN_KEY[slot]]`) and the purchase does not hold it (`heldByPurchase`: an accessory that a paid world's reward gave waits for the Full game; the save keeps it).
- `cycleOutfit` / `cycleBig` move `skinSel`; an owned item goes into `skinKeep` at once. `tryingOn` (`updateTryOn`) = some column (`p1`, `p2`, `big`) shows a locked item; `lockedItems(key)` / `lockedPrice(key)`.
- **`buyLook(key)`**: short of coins: `buyArmed = null`, `SFX.out`. The first call arms (`buyArmed = key`); the second buys every locked item of that column through `spendCoins` and moves them into `skinKeep`.
- **`endTryOn()`** (from `startGame` and from `frame()` outside the Wardrobe tab, `!inWardrobe()`) puts `skinSel` back to `skinKeep`.
- `randomOutfit` picks only owned items; `botOutfit(i)` may use any. `fitOutfitsToOwned()` (after `resetProgress`, a restore or an import, or at start unless a migration adopts the worn clothes) replaces a not-owned kept item with its `DEFAULT_SKINS` one. `resetOutfits()` (tests) = default looks, nothing tried on.
- **Accessories**: `EXTRAS` / `DAD_EXTRAS` have `from` and no price. They are granted by `grantRewards` (see [Save data](saves.md#save-data)), never bought: `lockedItems` / `lockedPrice` do not see them, so a locked accessory has no Buy button; `wornUnearned()` makes a try-on of one too (`tryingOn`).
  `skinSel.p1.extra` / `p2.extra` / `skinSel.dadExtra` are indices; `wearExtra(slot, idx)` is the album's "Try it on".

### Upgrades

- `progress.upgrades = { fastFeet, longItems, quickHelp }` (0 to `upgTop(k)`). **`buyUpgrade(k)`** (`src/client/shop.js`): unknown key or top level: nothing; short of coins: `SFX.out`; else `spendCoins("upgrade:" + k, prices[lv])`, level + 1, saved.
- `makeLittle` copies the levels into **`l.upg`** for a `player` (bots: `null`), so a level keeps the upgrades it started with. **`playerBonus(l, k)`** = `l.upg[k] × UPGRADES[k].step` (0 for bots).
- **`moveSpeed(l)`** (`rules.js`) = `CFG.PLAYER_SPEED × (1 + fastFeet bonus) × BOOTS_MULT` while boots (and the ground's trick slowdown); used by `updatePlayers` and the autopilot. `CFG.PLAYER_SPEED` and so `BIG_CHASE_MAX` never change.
- `updateItems`: a boots / cloak / shield effect lasts `base × (1 + longItems bonus)`; `ITEM_LIFE` unchanged.
- `updateDowned`: the helper is a player next to him if any, else a bot; **`l.rescueNeed`** = `CFG.RESCUE_TIME × (1 - quickHelp bonus of that helper)`; the rescue ring in `drawMarkers` fills to `rescueNeed`.

### The Character screen: shop tabs

- The screen is called **Character**; its mode stays `shop`. **`shopTab`** = `"progress"` | `"album"` | `"items"` | `"wardrobe"` | `"upgrades"` (`SHOP_TABS` in `menus.js`, Progress first, the Album second).
  - The row shows only **`ROW_TABS`** (`SHOP_TABS` without the Album); `rowTab()` is the one drawn as chosen (Progress while the Album is open).
  - The Album is opened by the Progress buttons (`progress:album:open`, `progress:secrets:open` calls `openSecretsBook()`: the Album at `bookPage()`). The keys and the pad (`switchShopTab`) still walk all five views, so left / right go Progress, the Album's pages, Book, Items.
  - `setShopTab("album")` and `openShop(..., "album")` call `finds.js openAlbum()` — the page of the last world played (the Book of secrets when the newest entry not shown yet is a secret), nothing big, the new finds and secrets seen. `closeShop` first closes a sticker shown big.
    `albumTurn(d)` turns the page and says false at the first or last page, where left / right go on to the next tab through `switchShopTab`.
- **`openShop(back, tab = "items")`** starts on `tab`: the home button passes `"progress"`, win keeps `items`. `setShopTab` and `openShop` also disarm Reset (`resetArmed = false`); `drawUI` sets the tab back to `items` outside the shop. `setShopTab(k)` closes a name input and resets `wardrobePage`.
  `switchShopTab(d)` cycles the tabs round, from left / right and D-pad 14/15.
- **`shopTabs(x, y, h, size, min, gap, icons)`** draws the tab buttons (ids `tab:progress|items|wardrobe|upgrades`). Desktop: with `SHOP_TAB_ICONS` 🏆/📦/👕/⭐ and `SHOP_TAB_ART` star_gold/..., squeezed evenly into `maxW` up to the coins. At the `small` role, and when their words still do not fit the room, the tabs that are not chosen show only their picture, as on a phone.
- **Layout**:
  - Desktop: tabs and the coins plate in the 880 px panel, OK under the cards (Wardrobe tab: name hint, OK, 👥 Friends / ◀ Wardrobe in the row `MENU_LOOK.wardrobe.rowY`).
  - Phone: **`phoneShopBar(f)`** = one top row of tabs, coins, a middle button only on the Wardrobe tab (👥 Friends or ◀ Wardrobe; full or short text, × `PHONE_SHOP.RESET_FIT`; no Reset in the bar) and OK, every button at least `PHONE_BTN_MIN`; the tabs take what is left.
    When the tab texts do not fit even at the smallest text, only the selected tab keeps its text and the others show their picture (`SHOP_TAB_ART` on a paper button, or the emoji), `B` wide.
- **Upgrades tab**: `upgradeCards()` returns `{ k, lv, top, name, desc, price, dots }`. Each card: emoji picture (`UPG_ICONS`), name, level dots (`upgDots`), effect text, `upgButton` ("Get for 🪙 N" green / grey when short, "✔ Max" at the top; id `upg:<k>`), "not enough coins" under it.
  - Desktop `upgradeCardsDesktop()`: three cards of `(850 - 2 × 10) / 3` px.
  - Phone `upgradeCardsPhone()`: measured with `pRows` (× `TEXT_TEST_SCALE`) and drawn with `pDraw` like the item cards. When they don't fit, the picture shrinks to `picMin`, then description and name lose rows, then the picture goes below `picMin`; `shopLayout = { tab: "upgrades", step, picH }`.
  - Parts in `hudRects`: `upg-pic|upg-name|upg-dots|upg-desc|upg-no:<k>`. The Items tab keeps the four cards and its own degrade order under the tab row.
- **Wardrobe tab**: a locked row shows `🔒 <price> · <slot>` (`rowLock`, `slotText`); the coins plate (`coinPlate`, `hudRects` id `coins`). While a column has locked items `lookBuy(key, ...)` replaces its name label with the "🔒 Get for 🪙 N" button (id `buy-look:<key>`,
  red "✔ ..." when armed) and `previewNote` shows "not enough coins" or "Tap again to get it" (`hudRects` `look-note:<key>`; desktop over the bottom of the preview, phone under it).

### Win screen lines

**`drawRewardLines(rw, x, y, w, rowH, size, min, big, bigMin)`** (`ui/win.js`) draws one row per `lastReward.parts` entry: `RW_ICONS[reason]` + `rw[reason]` on the left, `+N` / `-N` on the right (negative in red), then a rule and the total with a coin.

- Each text is measured × `CFG.TEXT_TEST_SCALE` and shrunk to `min`, then cut with "..." (`fitLine`).
- `hudRects`: `win-line:<reason>` (name), `win-num:<reason>` (amount), `win-line:total`, `win-num:total`; **`winPanel`** `{ x, y, w, h }` = the box of all rows.
- Desktop: stars and the result marks on the left, lines at `UW / 2 + 20`, 340 px wide; phone: in its right column.

## Story, anger and bosses

### Texts

- `STORY` chapters from `docs/story.md`; `began.captions` (4 per language, one per panel of `8_start`), `began.bubbles` (Dad's line per panel; the Russian is Andrei's), world chapters `boss` (the boss scene line, main worlds only).
- `I18N.*.bossLine[world]` (level card of level 20, main worlds only), `bossNames`, `anger` / `angerOf(name)`, `kindAgain(name)`, `cheer`, `whoosh`, `sceneNext` / `sceneSkip`, `thanks`, `creditsTitle` / `creditsIdea` / `creditsMade` (the thank-you card and the grown-ups screen); `defaultBig` = Dad / Papá / Папа.

### Scenes

- `SCENE_IDS`: `intro`, `boss_<world of BOSSES>`, `bonus_<beach|winter>`, `ending`. Mode **`scene`** (in `MODES` and `MENU_MODES`); state `storyScene` `{ id, page, then, mark, play, skip, back }`.
  - `mark`: set `progress.seen[id]` when the player leaves it (not for Story replays); `play`: the last button says "Play"; `back`: a viewer, "Back" instead of Skip.
- `scenePages(id)` returns pages `{ art, crop, text }` (intro: one `CFG.MENU_LOOK.scene.panels` crop of `story_start` per caption) or `{ thanks: true }`.
- `openScene(id, then, { mark, play, skip, back })`. `sceneNext` / `scenePrev` / `sceneSkip` (Skip and the last Next mark it seen if `mark`, then call `then`; no scene: home). `sceneBack()` = a page back, on the first page `sceneSkip`.
- **Hooks**:
  - first launch: `introDue`, opened in `frame()` after the loading screen; skipped when the init script set `window.__bbNoIntro` (the test helpers do);
  - `playCard` / `nextLevel`: `sceneBefore(world, n)`: boss level or a bonus world, first time; `play`;
  - `toMap` / `toHome` / `shopAfterWin` after `leaveLevel()`: `endingDue()` (`lastReward` is the first win of the last main world's level 20: from the win screen or paid through pause);
  - the Story picture's ▶ button `story:scene` / key V / gamepad X: `watchChapter`, `mark: false`, back to the chapter.
- **Input**: Enter / Space / right / A / Start / a tap = next, left = back, Esc / B = skip.
- **`drawScene()`**: desktop picture above the caption, phone picture left and caption right; `storyPlaceholder` if the picture is missing; `sceneInfo` (drawn: `picBox`, `fit`, `picShare` — phone: of the width, desktop: of the height).
  - The caption is measured first: phone `sideFit` from `scene.phonePic` (capped by the picture's aspect) down to `STORY_PIC.min`; desktop up to `scene.lines` rows, more rows at the smallest size when they do not fit.
  - The picture gets the rest but never less than `STORY_PIC.minH` of the height (`fit` = the caption fits under such a picture).

### Comic bubbles

- `CFG.MENU_LOOK.scene.bubbles` = per panel `[x, y, w, h, tailX, tailY]`, fractions of the whole `8_start` (the white inside of each drawn bubble without its tail, measured on the picture), so one box works for a cropped panel and for the whole page.
- **`drawBubbles(list, cr, ix, iy, iw, ih)`** (list `[{ i, text }]`, `cr` the drawn part of the picture, `ix...ih` where it is on screen) writes only the letters, in the white of the drawn bubble: no fill or outline of its own.
  - `bubbleRows`: bold, `bubbleInk`, at most `bubbleLines` rows in `bubbleIn` of the box, centred in the bubble. The size starts at `bubbleScale ×` the caption size (× the screen scale on a phone: `storyPx`) and goes down to `LOOK.BUBBLE_MIN` (`desk` / `phone`).
  - When it does not fit even at the smallest size, it is written at the smallest size anyway (never an empty bubble, Andrei's rule), centred, at most `bubbleLines` rows, and shifted just enough to stay inside its panel (`fit = false`).
  - Returns `[{ i, text, x, y, w, h (the rows' box), size, rows, fit, box (the white inside on screen), panel, img, crop }]`.
- Used by `drawScene` (`scenePages("intro")` pages carry `bubbles: [{ i, text }]`; `sceneInfo.bubble`, `sceneInfo.panel`) and by `drawStory` on the "How it began" comic (one panel per page; `storyInfo.bubbles`). No picture, no bubbles. A test compares the frame with and without the letters (`ui.bubbleTextOff`).
- The Story picture's ▶ (`story:scene`) sits in the drawn picture's bottom-right corner.

### Anger meter

The HUD plate `hearts` carries `label` / `labelX` / `labelW` (`angerLabel()`: typed name gives `angerOf`, else `anger`); the clouds are the art's `hpHeart`. Desktop packs the clouds tighter above 12.

### Becoming kind (logic)

- `winSoon()` sets `pendingWin = HUG_ANIM` (the last hug, kids' rule), then `startKindWalk()`: `big.kind = true`, `blush = KIND_WALK`, heart burst, cheers, `big.home = nearestExit(big)`, `pendingWin = KIND_WALK`.
- `updateKindWalk()` steers him to the door at `KIND_SPEED`; nobody else moves. `winNow()` runs on arrival or when `pendingWin` runs out (mode `win`, `giveReward(true)`).
- `update()` does not count `stats.time` while `big.kind`; `checkContacts()` and kisses do nothing while `pendingWin > 0`; `leaveLevel()` pays the win as usual.
- `winTitle()` = `kindAgain(boss name | nameFor("big"))`, hudRect `win:title` (phone: up to two rows).

### Mood

- `bigMood()` returns `angry` (>= `MOOD_ANGRY`) / `mid` (>= `MOOD_MID`) / `kind`; `moodOf(b)` = `happy` while `big.kind`.
- `syncBig` calls `setBigFace(m, MOOD_LOOK.face[mood])` only when `m.mood` changes. While kind: smile, brows up, `arms[0].rotation.z` waving (`MOOD_LOOK.wave`), cheeks from `blush` or `kind`; `bigCalm()` is true and `bigMark()` shows 💗 (no "!" / 👂); no banana slip and no new items during the walk. `setBigFace` keeps `m.faceHex`.
  Only looks with `mood: true` in `BIG_SKINS` (human faces: classic, captain, dad; bosses are dads) change the face colour.
- `drawMood(t)` (2D, before `drawFx`) draws `fx_steam_left/right`, `fx_storm_cloud` (size from `BOSSES[boss].cloud`), `fx_hearts` at `toScreenTo(big.x, big.y, m.topH × scale)` (the height of `m.anchors.top`). No allocations: one `moodNow` object, constant arrays, the face hex cached on mood change; code fallback without art.
  Nothing while he lies after a banana. `moodInfo` (drawn).

### Bosses

- One table **`BOSSES`** (world to `{ look, extraHp, power, cloud }`: the `BOSS_LOOKS` key, the `CFG` key of the extra anger, `"wide"` or null, the `MOOD_LOOK` key of the cloud size). `bossFor(world, n)` = a `BOSSES` world on level 20, else null; `bossPower(boss)`. `SCENE_IDS`, `chapterScene`, `pushHit`, `wideDanger` and the cloud read it: a new boss is a row + a look + texts.
- `difficulty()` adds `CFG[BOSSES[boss].extraHp]` to the hearts and `BOSS_SPEED` to each speed (capped). `resetWorld` sets `big.boss`; the 3D side scales him by `bossScale(b)` (`BOSS_SCALE`).
- **3D**: `buildCharacters` builds the dad (`BIG_SKINS` `dad`) for a boss and `dressBoss(m, id)` from **`BOSS_LOOKS`** (data: shirt, pants or `legs: "skin"`, shoes, trim, parts) with the builders in **`BOSS_PARTS`** (`tracksuit`, `whistle`, `kit`, `ball`, `hardhat`, `vest`, `cone`, `overshirt`, `tie`,
  `bag`) on `m.anchors` / `m.arms` / `m.legs` and `m.mats`; `m.boss`, `m.bossParts`; the rig scale × `big.scale`. The dad's belly uses the shirt material.

### Wide push

`pushHit(t)` (both push call sites) calls `widePush(t)` for a `power: "wide"` boss: `push(l, true)` for every Little One who `canAct`, not invulnerable, not cloaked, not in the house, within `WIDE_PUSH_R` cells and `WIDE_PUSH_ARC` in front (the shield blocks as usual).

- If nobody went down (all shielded) that's all (a normal shield stand).
- Else one `widePush` event, `pushCd = WIDE_PUSH_STAND`, `noPush = PUSH_RECOVER`, a `pushWaves` ring (2D, `drawFx`, `WAVE_TIME`), one "WHOOSH!" (`POP_ART.whoosh`).
- Bots: `wideDanger(p, o)` makes a bot in his front flee and holds a rescue of a friend lying there.

### Map and card

`stopRects` marks the boss stop by `bossFor` (no badge in bonus worlds); the card line is `bossLine[world]` only where it exists.
