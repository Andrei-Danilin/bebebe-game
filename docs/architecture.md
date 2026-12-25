# Architecture: bebebe-game v2 (3D)

This is the code map: read it whole, then open the one reference file you need. History of how things became this way lives in the archived specs (`specs/_archive/`) and `CHANGELOG.md`, never here (a test keeps this file short: see "Keeping the map a map").

## The shell and the layers

`index.html` is only a shell, served over http (`npm run serve`, the site Worker on Cloudflare, the installed app): markup, CSS, a small non-module script (`window.__bbBoot`: the first error handlers, the WebGL2 probe, the start-failure texts in four languages, the `file://` notice), one `<script type="importmap">` and the entry `<script type="module" src="./src/client/main.js?v=<hash>">`. No game code is in it (`tests/modules.spec.js` "index.html has no inline game code"). The import map resolves the bare name `"three"` to the vendored build `./vendor/three/three.module.js` and pins every `./src/…` and `./vendor/three/…` file to `?v=<hash>` (`npm run precache`; an entry script's `src` is not remapped, so precache writes `main.js`'s hash into the tag itself). No file is loaded from another host: the game runs offline from the first launch. The inline `<style>`, the start script and the import map are covered by SHA-256 hashes in the page's Content Security Policy, so **editing the inline style or the start script means rerunning `npm run precache`** ([deployment.md](architecture/deployment.md#content-security-policy)). Two stacked canvases sit in `#wrap`: `#gl` (WebGL, Three.js) below, `#game` (2D: UI and input) on top.

Code layers. The core is a layer below the client and never imports it. Inside `src/client/` the folders are **areas, not layers**: the client is one acyclic graph (both import graphs are acyclic, see "No import cycles"), with leaves at the bottom, drawing helpers in the middle and drivers at the top. The depth lists under "No import cycles" are the tested source of truth; do not assume "ui above three" or "audio above everything".

1. **Core** (`src/core/`, plus the shared data `src/i18n.js` and `src/story.js`): rules, level generator, pathfinding, bots, the Big One, items, progress. It imports only core files, `i18n.js` and `story.js`; never Three.js, the DOM, `window`, storage or audio. It works in "logic pixels" (960×640, `CELL = 32`; 1 cell = 1 unit in 3D) and runs in Node too ([core-game.md](architecture/core-game.md#headless-core)).
2. **Client low modules** (`src/client/`): the leaves `look`, `state`, `storage`, `native`, `within`, `art-names`, `cadence`, `inset`, `ports` (numbers, the `ui` object and the screen `mode`, storage backends, the app bridge; they import the core or nothing), and just above them `quality` (reads `look`) and `screen` (the canvases; reads `look`, `quality`, `native` and the renderer of `three/setup`).
3. **Drawing helpers** (the middle): `src/client/three/` builds meshes from the world (`buildMap3D`, `buildCharacters`) and copies game state into them each frame (`syncScene`; it only reads game state); `src/client/ui/` has the 2D screens, HUD, name tags, mini-map, level preview. Buttons are registered each frame in `ui.buttons` and hit-tested on `pointerdown` (on the map and the story chapters on `pointerup`); `ui.screenSeq` numbers the screens so a tap, or a key or pad press on a ring screen, on an older button list runs nothing. Positions of world things come from `toScreen(x, y, heightPx)`; everything is drawn in **UI space** `UW × UH` ([client.md](architecture/client.md#phone-mode)), never in world `W × H`. `src/client/audio/` (entered through `sound.js`) is also a helper area; it reads `look`, `screen`, `state`, `ports` and the core.
4. **Drivers** (the top of the depth lists): `flow`, `menus`, `level`, `payout`, `scenes` and `nav` (the screen changes, the game's life; `nav` is the lowest, `menus` the top, imported by the `ui/` modules for the actions their buttons run), and above it `errors`, `lifecycle`, `input`, `fx`, `ui/screens` (the 2D pass), `online/play` (with `online/net`: the room client, [online.md](architecture/online.md)), `debug.js` (`window.__bb`) and `main.js` (the entry and the one place that starts the game). They import three/, ui/ and online/ freely. What would point upwards goes through a late-bound port (see "No import cycles").

What is true about the 3D / 2D split (checked by the import tests, not by taste): the 2D screens import six `three/` helpers (15 imports: `camera` for `toScreen`, `previews` for hero pictures, `characters` / `setup` / `sync` for the HUD and mini-map, `themes` for map colours) and `three/` imports three 2D helpers (5 imports: `ui/layout` geometry, `ui/canvas` path helpers, `ui/sticker` drawing). All of those are small read-only getters, some from high modules (`sync`, `characters`). The 3D world is never drawn by the 2D layer (the mini-map and the level preview are 2D); the one place where the 2D layer starts a 3D render is the online room's slots (`ui/online-slots.js` → `renderHeroPicture` of `three/previews.js`, into its own render target read back into a canvas).

## Modules

`tests/modules.spec.js` reads this table (rows between the markers). Rules the table and the tests keep:

- **Core independence:** `src/core/` imports only `src/core/**`, `src/i18n.js`, `src/story.js`; no DOM, `window` / `globalThis`, `localStorage`, `navigator`, `requestAnimationFrame`, `Audio`. The core, `i18n.js`, `story.js`, `look.js` and `art-names.js` hold only declarations at top level (nothing reads storage or `window.__bb*` at import; the client calls `setStrictRng(window.__bbStrictRng === true)` and seeds from `window.__bbSeed`).
- **One hook:** the core reaches the client through `hooks` of `hooks.js`, set once by `setHooks({ … })` before `await loadSave()`. Only `rebuild` is left (the 3D scene must be rebuilt at once inside `buildGame`). Everything else the core tells the client is an **event** (effects in `G.fx`, the economy, the win and the practice win in `G.events`); controls come in through the input slots `G.inputs`.
- **Live bindings:** a module-level `let` is reassigned only in its own module; others call its setter (ESLint `no-import-assign`). State several modules write is the one `ui` object of `state.js`. `__bb` setters call the setters.
- **Economy:** `economy.js` holds the session's `progress` and coin book `ledger` as plain data and never saves. The game does not write them during a level: the client applies the game's `coins` / `spent` / `result` events (`payout.js applyGameEvent`) and saves after each change (`saveProgress`).
- **Saves at start:** nothing reads storage at import. `boot()` is async and runs `await loadSave()` once, after `setHooks`, before `initInput` and the first `resetWorld` ([saves.md](architecture/saves.md#save-data)).
- **`CFG` and `LOOK`:** rules, generator and balance numbers are `CFG` in `src/core/config.js`; the look and UI numbers are `LOOK` in `src/client/look.js`, same key names. Two `*_LOOK` keys stay in `CFG` (`CONFIG_LOOK_ALLOW`): `TUTORIAL_LOOK` and `HEAR_LOOK`. `__bb.CFG` is a Proxy over both. Deployment settings are `DEPLOY` in `src/core/deploy.js`, merged into `CFG`.
- **Same game:** `tests/core/determinism.test.mjs` plays 15 fixed headless games with the autopilot and compares them with `tests/fixtures/determinism.json` (end state, event counts, rng draws, a hash of every actor per 10 s). It fails whenever a rule, number, level or rng draw order changes the game; when that is intended, re-record with `BB_RECORD_DETERMINISM=1 node --test tests/core/determinism.test.mjs` (refuses on CI) and commit the diff.
- **Row shape:** one row per module; the "What" column is at most 250 characters (job and key exports), the state column names every module-level `let` in backticks (the test checks each one). A new module needs its row here.

<!-- modules:start -->
| File | What it does | State it owns (module-level `let`) |
|---|---|---|
| `src/core/active.js` | the active game `G`: the one pointer every core and client read goes through; `setActiveGame` (only `useGame` / `withGame` call it) | `G` |
| `src/core/autopilot.js` | plays the Little Ones through their input slots (careful / reckless; walks to the nearest rain coin); state in `G.autoOn`, `G.autoStyle`, `G.autoNavs`, `G.autoMove` | — |
| `src/core/big.js` | the Big One: look / chase / search / patrol (`updateBig`), a player Big One from `G.inputs.big` (`updateBigPlayer`), re-pathing when stuck | — |
| `src/core/bots.js` | the bots: rescue, flee, sneak up one at a time, wait nearby | — |
| `src/core/build.js` | GENERATED by `npm run precache`: `CORE_BUILD`, the hash of `src/core/**` and `src/i18n.js` (logged in hello; the Room compares `compat.js`, not this) | — |
| `src/core/compat.js` | online compatibility: `COMPAT = { version, probe }` (bumped by hand), `levelSignature` / `levelShape` (fingerprint of a built level). Imports nothing | — |
| `src/core/config.js` | the game's numbers: `CFG`, the grid (`W`, `H`, `CELL`, `COLS`, `ROWS`), `GLOVES`, `KISSES`, `RESCUE_KIT`, `REWARD`, `UPGRADES`, `WARDROBE_TIERS`, `SECRET_REWARDS`, `worldFindList`, world lists, `WORLD_SEED`, `BOSSES` | — |
| `src/core/contest.js` | the contest of a level, pure: `actionPay` (the coins of hugs, rescues, last hug, medals), `paySum`, `contestOf` (the two medals, ties, the win screen's rows), `BADGE_KEYS` (SPEC-109) | — |
| `src/core/deploy.js` | deployment settings merged into `CFG`: `DEPLOY.ONLINE` (`SHARE_BASE`, `ORIGINS`, `SERVERS`, `PROTOCOL_HISTORY`), `MOVE_MAX`, `FAREWELL_DAYS`, `PRIVACY`, `serverUrls(base)`. Not part of `CORE_BUILD` | — |
| `src/core/difficulty.js` | the Big One's speeds and hearts per world and level | — |
| `src/core/economy.js` | the session's `progress` and coin book `ledger` as plain data: `addCoins`, `spendCoins`, `addFind`, `addSecret`, `worldProgress`; never saves | `progress` |
| `src/core/events.js` | the effect queue and the event log (a ring `G.events` + `G.eventsHead`): `emit`, `logEvent`, `logEcon`, `eventsSince`, `orderedEvents`, `tutorialNote` | — |
| `src/core/game.js` | the running game: `newGame`, `createGame`, `useGame` / `withGame`, `step`, `buildGame`, `makeLittle`, input slots `G.inputs` (`newInput`, `readInputs`), `movePlayer`, `catchUpStep`, `rewind`, `update`, `simRun`; `G.phase` | — |
| `src/core/hearing.js` | the Big One hears running feet (`HEAR_CHANCE`, `hearMiss`); `bigMark`, `scared` (SPEC-111: the snake's fright) | — |
| `src/core/hooks.js` | the one port to the client: `HOOK_DEFAULTS` (no-ops), `setHooks`, `hooks`; only `rebuild` is left | — |
| `src/core/index.js` | the public surface of the core: re-exports every core module (the online server imports it) | — |
| `src/core/level/build.js` | builds a level into the active game's map (`G.levelInfo`): `generateLevel`, `applyWorld`, `connectivity` | — |
| `src/core/level/generate.js` | a level's type, tier and seed; the homes | — |
| `src/core/level/load.js` | `loadLevel` (the attempt loop for the game) and the level cache (`clearLevelCache`, `acceptedAttempt`) | — |
| `src/core/level/report.js` | `levelReport` and `levelPreview` (the map of the level the game builds), made in a scratch game; never touch the running game or its rng | — |
| `src/core/level/layouts.js` | walls, the Big One's house, the layout of each level type | — |
| `src/core/level/validate.js` | is a level fair: `validateLevel`, `buildLevel` (the attempt loop) | — |
| `src/core/mood.js` | `bossFor`, `bossPower`, the anger `bigMood` | — |
| `src/core/kindwalk.js` | the kind walk home after the last hug: `startKindWalk`, `updateKindWalk` | — |
| `src/core/pickup.js` | pickup and hug rules the online client also asks, one definition each: `touchesStar`, `touchesItem`, `pickupKind`, `pickupEffects`, `hugContact`, `hugReady` | — |
| `src/core/rain.js` | the coin rain after a boss (level 20): the `rain` phase, `isRainLevel`, `rainCount`, `startRain`, `updateRain`; state `G.rain` | — |
| `src/core/path.js` | movement and collisions (`resolveWalls`, `moveEntity`) and steering along A* paths (`steerPoint`, `steerTo`) | — |
| `src/core/grid.js` | the level's grids: `cellIdx`, `N4` / `N8`, the fill (`flood`, `floodFree`), A* `findPath`, `cellCenter`, `freeCellNear`, `nearestExit`, `exitSpot`, `bigReach`, `reachableGoal`, `randomFreePoint`, lying friends as walls | — |
| `src/core/vision.js` | what the Big One sees: `bigCanPush`, `bigCalm`, `visionPoly`, `inCone`, `inBush`, `canSee` | — |
| `src/core/practice.js` | the playable lesson: its seven steps and what each lets the game do; `stockOf`; state `G.tutorialGame`, `G.tut`, `G.tutorialInv` | — |
| `src/core/practice-map.js` | the fixed map of the lesson: `tutorialMapRect`, `applyTutorialMap` | — |
| `src/core/progress-rules.js` | the save shape: `freshProgress`, `loadProgress`, `clean*` (caps `SAVE_MAX_*`; `cleanDated`), `badProgressFields`, `computeReward`, `applyGain`, accessory rules `OWNED_LISTS`, `pageFull`, `rewardEarned`, `rewardsOwed`, `rewardUsable`, `rewardsSince` | — |
| `src/core/online-reward.js` | the coins of an online level, pure: `levelCoinsOf`, `splitOnlineReward` (friend bonus, share split), `validShare`, `mapAfterGain` | — |
| `src/core/rules.js` | push / wide push, hug (`hugSpot`), `gameOver`, `winNow` (`result` / `practiceWin` events), `levelResult`, the loss (`loseSoon`, `updateLoseBeat`, `lossOn`), stock (`invOf`, `gloveOf`), kisses, items, bonus stars, contacts, rescue kit, danger, resting | — |
| `src/core/snapshot.js` | the online messages, one module for both ends: snapshot `encode*` / `decode*`, `decodeRoomState` / `decodeResult` / `decodeEcon` (a checked shape), `mapWorld` and `lookOf` (the Room's message check shares them); pure, no state | — |
| `src/core/soundloops.js` | `wantedLoops(local?)`: a pure query of the sound loops that should sound now (rescue, dizzy, danger tick, run / tiptoe steps); `LOOP_NAMES` | — |
| `src/core/tricks/index.js` | the world tricks' registry (`TRICK_MODS`, `trickOf`) and the calls the game makes: `placeTrick`, `validateTrick`, `makeTrick`, `initTrick`, `stepTrick`, `bigStepTrick` | — |
| `src/core/tricks/kit.js` | what every trick shares: the module shape (`NO_HOOKS`), `newFx`, areas and cells helpers, `forbiddenCells`, `occupiedCells`, `placeCtx` | — |
| `src/core/tricks/query.js` | the questions the core asks a trick, plain reads of `G.trick.fx`: `trickHides`, `trickSightSolid`, `trickDadSolid`, `trickSpeedMul`, `trickHearMul`, `trickQuiet`, `trickHideSpot`, `trickKidCost` | — |
| `src/core/tricks/aware.js` | `trickFreeze(l)`: the School bell's tiptoe / stand-still order for a kid near Dad | — |
| `src/core/tricks/puddles.js` | Park: the puddles a running kid splashes in (loud); `puddleAt` | — |
| `src/core/tricks/sprinklers.js` | Football field: the sprinklers on a 20 s cycle hide kids and keep Dad out | — |
| `src/core/tricks/truck.js` | City: the ice-cream truck on a closed loop; its body blocks sight | — |
| `src/core/tricks/bell.js` | School: the bell (`bellPhase`) holds Dad, spots runners, sends him after the last one | — |
| `src/core/tricks/waves.js` | Beach: the waves on the shore strips slow kids and keep Dad out; `waveAt` | — |
| `src/core/tricks/footprints.js` | Winter: prints a running kid leaves; Dad follows the freshest one | — |
| `src/core/worlditems.js` | the world items: `touchWorldItem` (football, plane, snowball, watermelon, cupcake), `dadDown`, `bigStepItem`, `launcherGoal`; shots `G.shots` | — |
| `src/core/finds.js` | the hidden stickers (`CFG.FINDS`): `findSeed`, `findOf`, `findById`, `findSpot`, `placeFind`; none in practice games | — |
| `src/core/snake.js` | the banana snake (`CFG.SNAKE`): `snakeSpot` (free ground), `placeSnake`, `updateSnake`, `G.snake`; scares only Dad; none in tutorial, levels 1-4, coin rain | — |
| `src/core/secrets.js` | the twelve joke secrets: `initSecrets`, `updateSecrets`; emits the economy event `secret`; no rule reads it | — |
| `src/core/util.js` | `dist`, `clamp`, angles, `shuffle`, `slotName`, `mulberry32`, `frameSteps`, `newFrameLock`, the game's rng (`rng`, `seedRandom`, `newRng`, `noGameRng`) and the visual `vrand` | `rngOff`, `strictRng` |
| `src/core/wardrobe.js` | clothes and looks data (`HAIRS`, `HATS`, `JACKETS`, `PANTS`, `BIG_SKINS`, `Nm`), accessories `EXTRAS` / `DAD_EXTRAS`, `rewardItems`, `isFree`, `indexOfId` | — |
| `src/core/world.js` | map rules of the running level: zones (`inSafe`, `inDanger`), `isRunning`, `buildGrids`, what blocks what (`moveSolidAt`, `seeSolidAt`, `los`); the map itself is in the game (`G.obstacles`, …) | — |
| `src/i18n.js` | every text in en / es / pt / ru (`I18N`), plurals, `LANGS`, `detectLang`, the current language and `L()`, the privacy text (`privacyDoc`) | `lang` |
| `src/story.js` | the story chapters and scenes in four languages, `RULE_ICONS`, `SCENE_IDS`, `TUTORIAL_SCENES`, `ASK_SCENES`, `SEEN_IDS` | — |
| `src/client/art-names.js` | `ART_NAMES`, written by `npm run assets` | — |
| `src/client/art.js` | the art loader: `art`, `artLoad`, `artGate`, `artVersion`, `artSweep` (lazy sprites released when unused), `artReady`, `artPrefetch`, sprite tables (`ITEM_ART`, `POP_ART`, `EMOJI_ART`), `artInset`, `extraArtName` | `lazyLoading`, `lazyBad`, `artVersion`, `artStarted`, `artRoot`, `lateN`, `lastSweep` |
| `src/client/inset.js` | `insetOf`: where the painted paper of a button picture starts (pure; `art.js` and the inset scan use it) | — |
| `src/client/cadence.js` | `cadence` / `newCadence`: when a frame draws the 3D; `uiCadence` / `newUiCadence` / `uiDrew`: the same for the 2D layer; driven by `main.js` | — |
| `src/client/entitlement.js` | the one place that knows whether this device has the Full game: `entitlement`, `hasFull`, `setEntitlement`, `worldOpenNow`, `isOpenNow`, `helloFields`, `canHost`, `initEntitlement` | `forced` |
| `src/client/errors.js` | the error log `bebebe-errors` and the "Oops" card (`reportError`, `logError`, `flushErrorLog`), `buildVersion` | `log`, `logDirty`, `logWrittenAt`, `pausedByOops`, `lastShown` |
| `src/client/quality.js` | quality tier state `Q` (tier, mode, probe, steps; written through setters), `tierOf`, `dprCap`, `pickTier`, `startTier`, `simplified`, `keepDecor`, the step-down rule `monitorFrame` | — |
| `src/client/adaptive.js` | which tier the game draws with and when it changes: `earlyQuality`, `initQuality` (start probe), `setQualityMode`, `qualityFrame` (step down in play) | `lastMode`, `noteDone`, `noteDrawn`, `remembered` |
| `src/client/warm.js` | `warmStart` (start shaders behind the splash) and the warm-up behind the level card (`warmBuild`, `warmUpload`, `warmInfo`) | — |
| `src/client/within.js` | `within(promise, seconds)`: the one timeout helper (`app-update.js`, `warm.js`) | — |
| `src/client/back.js` | the system Back / Escape on home asks "Leave the game?": a history guard entry, `notActivation` rules | `onGuard`, `leaving`, `closing` |
| `src/client/lifecycle.js` | hide / pagehide / blur (decided win, saves, pause, audio), WebGL context loss and restore, `pauseForWall`, `storage` / `pageshow` listeners, `initLifecycle` | `glRestored`, `glWait`, `pausedByGl`, `glLost`, `watched` |
| `src/client/debug.js` | `window.__bb` for the tests (getters and setters over live state), `CFG_ALL` (the `__bb.CFG` Proxy over `CFG` and `LOOK`), `SIM_DRAWN` | — |
| `src/client/secrets.js` | the joke secrets' client state: `foundSecret`, `secretTick`, `jokeOn`, `coneOn`, `capOn`, `noteSlide` (drawing: `ui/secrets-draw.js`, `three/secrets3d.js`) | — |
| `src/client/finds.js` | the hidden stickers' client state and art lists: `findName`, `stickerName`, `worldStickers`, `worldFinds`, `albumPages`, `bookPage`, `fullPages` (drawing: `ui/sticker.js`) | — |
| `src/client/nav.js` | the screen change: `setMode` (the one writer of the screen; resets the menus' state of the screen left), `openSettings` | — |
| `src/client/payout.js` | what a level pays: `applyGameEvent` (the core's `coins` / `spent` / `found` / `secret` / `result` events), `giveReward`, `leaveLevel`, `settleDecidedWin`, `applyOnlineResult`, `lastReward` | `lastReward`, `unlockDue`, `settledGame`, `settledRain` |
| `src/client/level.js` | the client's games and a level's life: `startGame` / `retryLevel` / `pauseGame`, `resetWorld` / `playWorld`, `redress`, `syncStock`, `pressKiss` / `pressKit`, `myHeroes`, the level banner, online level open and close | `localRng` |
| `src/client/scenes.js` | the story chapters and the comic scenes: `openStory`, `storyStep`, `openScene`, `sceneNext` / `sceneSkip` / `sceneBack`, `scenePages`, `chapterOpen`, `withScene` | `storyCh`, `storyBack` |
| `src/client/menus.js` | the menus' moves: the world choice and the map (`selectWorld`, `openMap`, `chooseStop`), the level card (`openLevelCard`) and the tip, the Character tabs (`openShop`, `setShopTab`, `shopBackKey`), `toMap` / `toHome` / `nextLevel` | `shopBack` |
| `src/client/flow.js` | what crosses every screen: `goBack` (the one back), `resetMenus`, `nextLang`, `toggleSound`, `toggleMusic` | — |
| `src/client/fx.js` | the client's effects: `popText`, `burst`, `drainEvents` (plays the core's `G.fx`), `runFrame` (one frame of live play), `stepGame`, `viewTick`, `bannerTick`, `jokeFx`, `hintTick` | — |
| `src/client/input.js` | keyboard, pointer, gamepads: the `ACTIONS` table per screen (menus with a ring and home: `RINGS`; Enter keys: `OK` of `ui/ring.js`), tiptoe keys, `deviceInput` / `fillInputs`, `pollPads` | `pendingUp`, `levelNo`, `levelGame` |
| `src/client/devices.js` | what the fingers leave on the screen: the touch `sticks` (`activeStick`, `clearSticks`), the name input overlay (`openNameInput`, `closeNameInput`, `placeNameInput`) and the player's keys (`KEYS_ONE`, `KISS_KEY`, `TIPTOE_KEYS`) | `nameInput` |
| `src/client/look.js` | `LOOK`: the look and UI numbers (camera, phone layout, mini-map, art, paper, colours, menus, banners, text tests); `__bb.CFG` shows `CFG` and `LOOK` as one | — |
| `src/client/main.js` | the entry and the one place that starts the game: the init functions in start order, `setHooks`, `await loadSave()`, the first `resetWorld`, the frame loop `frame` / `tick`, the service worker | `langDue`, `tutorialDue`, `resumeDue`, `last` |
| `src/client/move.js` | the new site's side of the save move from the old address: `initMove` reads `#move=` (the parents' code) and imports it or asks | `pending` |
| `src/client/native.js` | the one place that reads the app bridge (`globalThis.Capacitor`): `isNative`, `debugSearch` (debug flags only on local hosts), the splash, `exitApp` | `splashDone` |
| `src/client/app-manifest.js` | the signed manifest of the Android game bundle and its pure rules: `signedText`, `parseManifest`, `bundleTag` | — |
| `src/client/app-update.js` | the Android app's game and Play updates: `createUpdater` (check, signature, replay floor, download, switch, rollback, hold), `flushed` | `active`, `waitingDoor` |
| `src/client/names.js` | the players', the Big One's and the bots' names: `cleanName`, `namesFrom`, `nameFor`, `setName`, `nameOf`, `typedNames`, `noNames` | `namesTyped` |
| `src/client/outfits.js` | the wardrobe state and looks: `makeLook`, `BOSS_LOOKS`, try-on (`tryingOn`), `buyLook`, `adoptWorn`, `fitOutfitsToOwned`, `botOutfit`, `wearExtra`, `cycleBig`, `bigSkin`, `netLook` | `skinSel`, `skinKeep`, `tryingOn`, `buyArmed` |
| `src/client/perf.js` | the perf hook: `noteFrame`, `perfReport` (`__bb.perf()`), `initPerf` (the `?perf=1` overlay) | — |
| `src/client/progress.js` | the game's save calls (queue the whole save in `save.js`): `setLang`, `saveProgress`, `writeOutfits`, `writeNames`, `seenAt`, `markSeen` | — |
| `src/client/rewards.js` | the accessories' rewards on the client: `rewardOf`, `wardrobeArt`, the red dot (`rewardDot`) and the wardrobe's "New in the wardrobe!" card (`openedWardrobe`, `closeNewItems`, `tryNewItems`) | — |
| `src/client/resume.js` | the card after a first-launch tutorial left before its end: `tutorialResume`, `tutorialResumeYes`, `tutorialResumeLater` | — |
| `src/client/reset.js` | the progress reset: `armReset`, `confirmReset`, `resetProgress` (keeps a `before-reset` copy), `progressReplaced` | `armedAt` |
| `src/client/ports.js` | calls a low module makes up the stack, bound by `main.js` first in `boot()` (`setPorts`): `redress`, `queueSave`, `openFullCard`, `logError`, `entitlement` | — |
| `src/client/save.js` | the save module, the one owner of storage (through `storage.js`): `loadSave`, migration, recovery, copies, `queueSave` / `flushSaves`, rev, held fields, the parents' code, erase, update fields | `backend`, `loaded`, `loading`, `erased`, `flushQueued`, `lastText`, `seenRev`, `stale`, `refused`, `lastWrite`, `mainSeq`, `mainFailed`, `held`, `future`, `futureVersion`, `migrated`, `persist`, `langAsked`, `qualityPref`, `settings`, `entitlementRaw`, `onlineRaw`, `errCache`, `qualityAuto` |
| `src/client/storage.js` | the storage backends `{ get, set, remove, keys, peek }` (promises that never reject): `localBackend` (the only code that touches `localStorage`), `wrapBackend`, `nativeBackend` (Capacitor Preferences) | — |
| `src/client/screen.js` | the two canvases, `fit()` (letterbox / phone full screen, `UI_DPR` and the tier's `dprCap`), `UW` / `UH`, `isTouch`, `PHONE`, `rotateWall()` | `VIEW`, `CSS_W`, `CSS_H`, `UI_DPR`, `UW`, `UH`, `simMode`, `afterFit`, `onFit`, `fitCount`, `fitQueued`, `fitFallback`, `fittedArea` |
| `src/client/screen-art.js` | the pictures of every screen (`screenArt`) and the wait in a screen change (`screenGate`, `artHolding`) | `shown`, `shownFit`, `holdSince`, `pendingSince`, `holding`, `frameNo` |
| `src/client/shop.js` | the Character screen's buy actions: gloves, kisses, the rescue kit, upgrades (`buyUpgrade`, `upgLevel`), `setEquip` | — |
| `src/client/sound.js` | the single entry point to `audio/`: `initAudio`, `beep`, `SFX`, `cancelPending`, `audioDebug`, `isOther`, `audioTick` (per-frame music and loops) | `actx`, `tickLogged` |
| `src/client/audio/engine.js` | the one `AudioContext` and its buses master → music + sfx: `startEngine`, `onContextState`, `context`, `sfxOut`, `musicOut` | `ctx`, `master`, `music`, `sfx`, `stateHook` |
| `src/client/audio/music.js` | the streamed music: two `HTMLAudioElement`s per track crossfading at the loop point, `wantedTrack` (the table of screens → tracks), duck, pause | `current`, `songFor`, `applied`, `duckEnd`, `paused`, `ids`, `logged` |
| `src/client/audio/sfx.js` | `loadSfx`, `playSfx` (voice cap, retrigger gaps), `setLoops`, `cancelPending`, the log for `__bb.audio`; decoded sounds under `AUDIO.DECODED_MAX` | `voices`, `loading`, `seq`, `decoded` |
| `src/client/state.js` | `ui`: the client state several modules write (texts, particles, banner, tabs, story page, per-frame drawn state the tests read, `T`, `acc`), the screen `mode` (`setModeValue`, `MODES`, `inMenus`, `onEndScreen`) | `mode` |
| `src/client/three/bosses.js` | the bosses' clothes (`BOSS_PARTS`, `dressBoss`) | — |
| `src/client/three/batch.js` | `batchMap`: the still parts of a map drawn as `InstancedMesh` per shape or joined by material; retired originals frozen, hidden and not walked (SPEC-112), `joinParts` for the pickups' prototypes | — |
| `src/client/three/tier.js` | `applyTier3D`: a quality tier into the 3D (shadow size, pixel ratio, MSAA, background decor), `applyPendingTier` | `appliedDecor`, `onCanvasHook` |
| `src/client/three/blobs.js` | the soft round shadows of touch devices (one `InstancedMesh`): `initBlobs`, `syncBlobs`, `blobInfo` | `mesh` |
| `src/client/three/camera.js` | fitting the camera to the map, the phone camera that follows the hero (`camSnap`, `updateCamera`), the moving shadow box, `toScreen` | — |
| `src/client/three/characters.js` | the Little Ones' and the Big One's models, faces, hair, the cloak: `buildCharacters`, `rebuild3D`, `buildLittleModel`, `buildBigModel`, `rebuildMap3D`, `rebuildChars3D` | `charGroup`, `charsBuilt`, `deferred` |
| `src/client/three/housekit.js` | what a house is made of: `houseRect`, `houseDoors`, fading roofs, wall colours, decals, the kids' door, Dad's mess | — |
| `src/client/three/finds3d.js` | the level's sticker in 3D: `syncFind`, `findMeshes`; the standing picture quads: `standing`, `drawPicture`, `repaint` | `built` |
| `src/client/three/snake3d.js` | the level's snake in 3D: `syncSnake` (the cover / the springing-up snake: each quad has its own picture, `snake_cover_<world>` and `snake_<world>`, and is code-drawn without it), `snakeMeshes` | `built` |
| `src/client/three/extras.js` | the accessories in 3D: `addKidExtra`, `addDadExtra` (plain shapes merged into the head / body) | — |
| `src/client/three/secrets3d.js` | the secrets' 3D parts over the poses: `syncSecrets3D` (yawn, snow cap, stars, cone, surfboard), `secretMeshes` | — |
| `src/client/three/houses-worlds.js` | the builders of every world's pair of houses: `KIDS_WORLD`, `DAD_WORLD` (named by `HOUSE_LOOK[world]`) | — |
| `src/client/three/houses.js` | the houses: `dressHouses` picks each builder by `HOUSE_LOOK[world]` (`classic` builders live here, `HOUSE_BUILDS`); re-exports the roof and wall helpers of `housekit.js` | `houseInfo` |
| `src/client/three/look3d.js` | `look3D(part)`: how the 3D scene is drawn, for the tests; `extraProbe` (`__bb.extra3D`) | — |
| `src/client/three/map3d.js` | the 3D map: `mapKey`, `buildMap3D`, the painted ground (`paintGround`), fading trees and bushes | `builtKey`, `safeGlow`, `snow`, `compileLater` |
| `src/client/three/mapstate.js` | the 3D group of the built map (`mapGroup`, `setMapGroup`) and the animated `waves` | `mapGroup` |
| `src/client/three/pools.js` | the meshes of items, stars and flying kisses (a group and an id → mesh map each, a copy of one prototype per kind: `copyOf`; prototypes are kept for the session) and the rain's four coin InstancedMeshes (`coins`); `clear*Meshes` on a rebuild | `itemGroup`, `shotGroup`, `starGroup`, `kissGroup`, `coinGroup` |
| `src/client/three/rain3d.js` | the coin rain's coins in 3D: `syncRain` (fall, bounce, spin, glint, fade at the end) as four InstancedMeshes (SPEC-112) | `faceMat` |
| `src/client/three/materials.js` | toon materials, outlines, hatching, wobble, `part()`, shared geometries while a map is built, the ground texture, the paper grain (`syncPaper`) | `wobRng`, `geoScope`, `paperMade`, `paperOn`, `paperPR` |
| `src/client/three/previews.js` | the wardrobe and room previews: `skinPanels`, `previewCache`, `renderPreviews`, `renderHeroPicture` (render target read back into a canvas) | `heroTarget`, `heroOwner`, `snapTex`, `snapW`, `snapH`, `snapValid` |
| `src/client/three/setup.js` | the renderer (`initThree`, `hasWebGL2`, `shadowsOn`), the scene and lights, the base camera, `U` / `P`, `WALL_H` | `renderer`, `shadows`, `msaa` |
| `src/client/three/sync.js` | the per-frame copy of the game into the scene: `syncScene`, the view cone and hug zone, items / stars / kisses in 3D, `render3D` | `lastSyncT`, `lastFadeS` |
| `src/client/three/tricks3d.js` | the 3D pieces of the world tricks from `G.trick`: `buildTrick3D`, `syncTrick3D` (sprays, truck, waves, footprints) | — |
| `src/client/three/worlditems3d.js` | the meshes of the world items: `syncShots`, `bigWorldPose`, `worldItemMeshes` | `held` |
| `src/client/three/themes.js` | `THEMES` (colours of the six places) and the place objects: trees, palms, rocks, bushes, ponds, goals, street things, cottages, water, fountains, maze decor | — |
| `src/client/tutorial.js` | the tutorial step machine: `openFirstTutorial`, `openTutorial`, `openPractice`, `openPictures`, `tutorialNext`, `learnByPlaying`, `learnByReading`, `pendingStop`, `resumeTutorial` | — |
| `src/client/tips.js` | the picture tip at a first meeting (boots, cloak, shield, mittens, sticker): which is up, its time, words and picture; `seen.tip_*` | `tipsTick`, `meetTipOn`, `meetTipText` |
| `src/client/tutorial-data.js` | the tutorial's state (`tutorial`, `lessonDue`), steps (`TUTORIAL_STEPS`, `READ_STEPS`, `PRACTICE_STEPS`), `asking`, `tutorialPages`, the lesson's hint text | `tutorial`, `lessonDue` |
| `src/client/update.js` | the "new version is ready" hint for the web: `initUpdates` (worker states, `SRC_HASH` check), `applyUpdate` | — |
| `src/client/ui/character/album.js` | Character → Album page (a view of Progress): `albumPage`, the notebook page with six sticker slots, the Book of secrets | — |
| `src/client/ui/character/items.js` | Character → Items: the four cards (`shopCards`) and who wears what | — |
| `src/client/ui/character/progress.js` | Character → Progress: `progressPage` (read-only; the reset is on the grown-ups screen) | — |
| `src/client/ui/character/tabs.js` | the Character screen's tabs and top bar: `shopTabs`, `phoneShopBar` | — |
| `src/client/ui/character/upgrades.js` | Character → Upgrades: the upgrade cards | — |
| `src/client/ui/character/wardrobe.js` | Character → Wardrobe: locks, Buy, captions, the looks columns, the friends page, name labels, the Extra row (`lookRows`, `extraLock`, `extraPlate`) | — |
| `src/client/ui/draw.js` | 2D drawing helpers: shapes (`rr`, `circle`), `addButton`, `iconButton`, `itemPicture`, hearts, coins, kisses, name tags (`nameLabel`), plates and discs as pictures (`platePicture`, `discPicture`, SPEC-112), tap lines, the Big One's mood | `tapLines`, `glow` |
| `src/client/ui/canvas.js` | path helpers that take the 2D context as an argument (`rrOn`, `circleOn`, `ellipseOn`, `fillStrokeOn`) | — |
| `src/client/ui/artdraw.js` | art on the canvas: `drawArt`, `drawArtFit`, `fitImage`, `drawArtCover`, nine-piece paper buttons (`drawArt9`), emoji-as-picture text (`fillT`, `strokeT`), silhouettes | — |
| `src/client/ui/picture.js` | the store of the 2D layer's pictures (SPEC-112): a text, a plate or a disc drawn once on a canvas of its own at the screen's density (`pictureOf`, `blitPicture`; one cap, `LOOK.PICTURES_MAX`; dropped with the art or a resize) | `picturesFit`, `picturesArt`, `picturesMade` |
| `src/client/ui/paper.js` | the paper of the menu screens: `paperUI`, `drawCard` (records `ui.cards`, returns the content box), `tape` | — |
| `src/client/ui/layout.js` | screen geometry with no drawing: `cpx`, `minPx`, `hudFont`, the phone top bar, mini-map rect, team chips, the rests' houses (`housesRect`, `showRests`), `phoneOccluders`, `cardBox`, menu frames, `progressGeom` | `chipCache` |
| `src/client/ui/btnlayout.js` | the one place for button layout: roles (`LOOK.BTN.text`), `roleSize`, `btnMin`, `btnNeed` / `btnRoom`, `layoutRow`, `fitButton`, `rowButtons`, `iconTabRow` | `steps`, `fits`, `shrunk`, `naming`, `gapPerH` |
| `src/client/ui/card.js` | the DOM cards over the game: `showCard` / `hideCard` (the one builder), their keys and pad (`cardOpen`, `cardStep`, `pressCard`, `cardCancel`, `setHighlight`) | — |
| `src/client/ui/grownups.js` | the DOM cards of the grown-ups area: `parentGate`, `openGrownUps`, the code, copies, log and question cards (the screen itself is `ui/grownups-screen.js`) | `gate`, `noteUntil` |
| `src/client/ui/home.js` | the home screen: title, corner icons, the app-only Exit button, Play, Story, Character, Online (only with a server address), `homeActions` | — |
| `src/client/ui/lang.js` | the first-launch language screen (mode `lang`): `openLangScreen`, `moveLangSel`, `chooseLang`, `drawLangScreen` | — |
| `src/client/online/net.js` | the WebSocket client of the online rooms: `net` (status, error, `state` = last decoded roomState, slot, removed, `result` = last decoded result, snapshot, ping), `serverChoice`, `createRoom`, `joinRoom`, reconnect, ping, send | `token`, `ownerKey`, `ws`, `retryTimer`, `pingTimer`, `droppedAt`, `intent`, `welcomed`, `quiet`, `silences`, `steady`, `healthTimer`, `gen`, `progressSent`, `shareSent`, `econFor`, `ackDue`, `ackAt` |
| `src/client/online/lobby.js` | what the lobby shows and does, from the roomState: `slotsView`, the online name (`myName`, `cycleName`, `diceName`), `isOwner`, `ownerLine`, `toggleLock`, `removeKid`, `start`, the host's map (`hostMap`, `mapView`) | — |
| `src/client/online/play.js` | an online level on this device: `startOnlinePlay` builds the view game, `onlineFrame` (steps, `input` messages, reconcile, interpolation, snapshot events), the `econ` messages, the result | — |
| `src/client/online/predict.js` | prediction of your own hero: `predictStep` (core `movePlayer`), `reconcile` against a snapshot (fading error offset, `DEAD_ZONE`, `TELEPORT_PX`), `shownPosition` | — |
| `src/client/online/interp.js` | the others drawn behind the newest snapshot: `pushSnapshot` (clock offset, adaptive delay), `sample(now)` | — |
| `src/client/online/predicted.js` | what a kid does shows at once: `applyPickups`, `filterEvents` (drops effects already played), undo when the Room does not confirm | `keysOf`, `keysCache` |
| `src/client/online/delay.js` | the lag lab's delay line `makeDelayLine({ now, timer })` (`?lag` / `?jitter`): one queue, one timer; pure | — |
| `src/client/online/netstats.js` | the network panel's numbers over a sliding window: `statsFrame`, `statsSnapshot`, `statsCount`, `readNetStats`, `netLine` | — |
| `src/client/ui/netpanel.js` | the network panel: a DOM box in an online level (`?netdebug=1` or the grown-ups switch), refreshed on a timer, with Copy; `updateNetPanel`, `hideNetPanel` | `box`, `rows`, `copyBtn`, `readAt`, `copiedAt` |
| `src/client/ui/online.js` | the online screens (mode `online`): entry, joining (code in the name overlay), connecting, lobby (choose step, then the room), error, removed | `linkCode` |
| `src/client/ui/panel.js` | what the panel screens (Settings, grown-ups) share: `LOOK.PANEL` numbers, `pick`, `box`, `heading`, `drawTitle` | — |
| `src/client/ui/ring.js` | the keyboard and gamepad ring of a canvas screen: `OK` (the Enter keys), `ringList`, `ringHides`, `ringKey`, `ringPad`, `ringDraw` | — |
| `src/client/ui/settings.js` | the Settings screen (mode `settings`): `drawSettings` (picture, music, sounds, language chips, the Full game box, For grown-ups) | — |
| `src/client/ui/grownups-screen.js` | the grown-ups screen (mode `grownups`): `drawGrownups` (copy to another device, progress copies, erase, privacy) | — |
| `src/client/ui/online-map.js` | the host's map in the online lobby: `hostMapGeom`, `drawHostMap` (world chips, 20 level cells via `paintStop`, share control) | — |
| `src/client/ui/online-slots.js` | the room's five kid slots: `slotGeom`, `slotName` (`nameFit`), `drawSlot`, `heroBox`; starts the preview render from the 2D layer | `budget`, `totalRenders` |
| `src/client/ui/hud.js` | the in-game HUD on a computer (`drawHUD`), HUD texts, kit and heard hints, kiss / kit buttons, the 👣 toggle, the level banner (`drawBanner`, `placePhoneBanner`) | — |
| `src/client/ui/houses.js` | the three little houses of the players' rests under the chips (`drawHouses`; a house with Zzz = a rest used, a grey one = left; code-drawn without the pictures) | — |
| `src/client/preview-data.js` | the level card's preview data: `previewDataOf` (core `levelPreview`, built when the card opens, a small cache) | — |
| `src/client/ui/level-preview.js` | the level card's picture: `levelPreviewOf` (paints the map once on an offscreen canvas), `drawLevelPreview` | — |
| `src/client/ui/map.js` | the level map (world tabs, 20 stops) and the level card (preview, type, stars, buttons); keep-out areas for the houses (`keepRects`, `stopRects`) | — |
| `src/client/ui/measure.js` | `textW` (a memoised `measureText`) and `fits` (memo of fit results), emptied on a language change, refit, font load | `memoLang`, `memoFit`, `memoScale` |
| `src/client/ui/menu.js` | menu building blocks: `menuFrame`, `phoneFrame`, `dialogGeom` (with `bodyMax`, `cardH`) / `dialogCard`, `worldPicture` | — |
| `src/client/ui/lesson.js` | SPEC-126: the lesson's target (a pulsing ring and a bouncing arrow; an edge arrow when it is not seen) and the control cue of the device in use (touch finger, key caps, pad stick / button) | — |
| `src/client/ui/minimap.js` | the phone mini-map (a canvas of its own, painted `LOOK.MINIMAP_HZ` times a second, SPEC-112) and the edge arrows (the dots: stars, items, the snake's place, kids, Dad); `paintMapBase(g, map, th, px)` (the level card's preview uses it) | `mmBase`, `mmKey`, `mmDraws`, `mmPaints`, `mmCount`, `mmAlpha` |
| `src/client/ui/phone.js` | the phone HUD: team chips and the rests' houses (`teamPlate`), `drawHUDPhone` (geometry in `ui/layout.js`) | — |
| `src/client/ui/rain.js` | the coin rain's HUD: `drawRainBanner` (countdown, "Coin rain!"), `drawRainPlate`, `rainOn` | — |
| `src/client/ui/screens.js` | the 2D pass of a frame (`drawUI`) and the per-mode dispatch (`drawOverlay`, `drawOverlayPhone`, `ONE_CALL`) | — |
| `src/client/ui/story.js` | the story screen, `pageDots`, How to play, the comic bubbles (letters only), the story scenes, the two questions of the first launch | — |
| `src/client/ui/sticker.js` | every drawing of a sticker: `drawSticker`, `drawStickerPicture`, `drawStickerShadow`, `drawFindSlot` | — |
| `src/client/ui/extra-picture.js` | `drawExtraPicture(slot, idx, { x, y, size, locked })`: an accessory's picture or its grey silhouette | — |
| `src/client/ui/secrets-draw.js` | the secrets on the 2D layer: `drawSecretJokes`, `drawSecretNote`, `drawUnknownCard`, `secretPicture`, `secretDrawn` | `drawn` |
| `src/client/ui/stop.js` | one level stop for the menu map and the lobby: `paintStop` (`circle` / `cell`), `stopReach`, `stopArea`, `starRadius`, `emojiAt` | — |
| `src/client/ui/tip.js` | the "New here!" card of a world: `drawTipCard` | — |
| `src/client/ui/new-items.js` | the wardrobe's "New in the wardrobe!" card (SPEC-120): `drawNewItemsCard` | — |
| `src/client/ui/text.js` | text drawing and fitting: `label`, `lineAt`, `wordRows`, `shrinkFit`, `fitText`, `wrapText`, `labelFit`, `noteRows`, `nameFit`, `priceLabel`, `titleRows`, `labelPicture` (cached name tags and HUD texts, through `ui/picture.js`) | — |
| `src/client/ui/win.js` | the end screens: win and lose (title, picture, earned lines), bonus note, reward lines, pause / win / lose on a phone and a computer | — |
<!-- modules:end -->

### No import cycles

Both graphs are acyclic (`tests/modules.spec.js` "the core's / the client's import graph has no cycle"): a module only imports modules below it, so each can be read, loaded and tested alone. The scan counts static, bare and dynamic relative imports. The depth lists are a snapshot to find your way (longest import path down to a module with no import); a test recomputes them (`the depth lists in architecture.md are the real depths`), so a new module or a moved import that changes a depth must update them.

- **Core, by depth:** 0 `active` `build` `compat` `deploy` · 1 `config` · 2 `contest` `events` `mood` `tricks/kit` `util` `wardrobe` · 3 `difficulty` `hooks` `level/layouts` `progress-rules` `tricks/query` `tricks/truck` · 4 `economy` `level/generate` `online-reward` `world` · 5 `grid` `practice` `tricks/aware` `tricks/puddles` `vision` · 6 `finds` `hearing` `path` `tricks/bell` `tricks/footprints` · 7 `snake` `snapshot` `tricks/sprinklers` `tricks/waves` `worlditems` · 8 `bots` `pickup` `secrets` `tricks/index` · 9 `level/build` `rain` · 10 `level/validate` `practice-map` `rules` · 11 `autopilot` `big` `kindwalk` `level/load` `soundloops` · 12 `game` · 13 `level/report` · 14 `index`
- **Client, by depth:** 0 `app-manifest` `art-names` `cadence` `inset` `look` `native` `online/delay` `ports` `state` `storage` `three/mapstate` `within` · 1 `audio/engine` `quality` `ui/card` · 2 `app-update` `three/setup` · 3 `online/interp` `screen` · 4 `art` `audio/music` `three/materials` `tutorial-data` `ui/canvas` `ui/measure` · 5 `audio/sfx` `progress` `three/batch` `three/extras` `three/pools` `ui/artdraw` `ui/layout` `ui/picture` · 6 `names` `secrets` `three/camera` `three/rain3d` `three/themes` `three/worlditems3d` `ui/extra-picture` `ui/paper` · 7 `devices` `finds` `three/housekit` `ui/text` · 8 `three/houses-worlds` `three/tricks3d` `ui/sticker` · 9 `three/finds3d` `three/houses` · 10 `three/map3d` `three/snake3d` · 12 `sound` · 13 `online/predict` `outfits` · 14 `online/netstats` `preview-data` `save` `three/bosses` · 15 `entitlement` `nav` `online/predicted` `three/characters` `update` · 16 `online/net` `payout` `rewards` `scenes` `three/blobs` `three/previews` `three/secrets3d` `three/tier` · 17 `level` `online/lobby` `three/look3d` `three/sync` `ui/netpanel` · 18 `menus` `reset` `shop` `ui/draw` `warm` · 19 `flow` `screen-art` `tips` `tutorial` `ui/btnlayout` `ui/houses` `ui/minimap` `ui/online-slots` `ui/rain` `ui/ring` `ui/stop` · 20 `back` `errors` `perf` `resume` `ui/character/items` `ui/character/tabs` `ui/character/upgrades` `ui/character/wardrobe` `ui/hud` `ui/lesson` `ui/level-preview` `ui/menu` `ui/online-map` `ui/panel` · 21 `lifecycle` `ui/grownups` `ui/lang` `ui/new-items` `ui/phone` `ui/secrets-draw` `ui/story` `ui/tip` `ui/win` · 22 `adaptive` `move` `ui/character/album` `ui/grownups-screen` `ui/online` · 23 `ui/home` `ui/settings` · 24 `input` `ui/character/progress` `ui/map` · 25 `fx` `ui/screens` · 26 `online/play` · 27 `debug` · 28 `main`

- Reading them: `game` is the core's hub (only `level/report` and `index` import it). The 3D reads screen geometry from `ui/layout` and the screen `mode` from `state`. `errors.js` sits near the top (it imports `level` and `menus`): a low module cannot import `reportError`; it throws and the frame / boot guards of `main.js` report it.
- What would point upwards goes through a **late-bound call**, never an import: `screen.js` runs its `afterFit` and `onFit` hooks; `ports.js` has ports bound by `main.js` first in `boot()` (`redress`, `queueSave`, `openFullCard`, `logError`, `entitlement`); `main.js` hands the stored error log to `errors.js` after `loadSave()`; `fx.js` routes a practice win to `tutorial.js`; `ui/screens.js` picks the phone or the desktop HUD. A new import that closes a cycle fails the test: move the shared code down, or add a port named in `ports.js`.
- Only `nav.js` calls `setModeValue` (a test checks it). The 3D ground texture is painted on its own canvas's context (`ui/canvas.js` takes the context as an argument); nothing swaps the screen's context.

## State ownership

- **The active game `G`** (`core/active.js`): plain data made by `newGame` / `createGame`; every core and client read goes through it. Only `useGame` / `withGame` switch it. Everything a rule needs lives in the game (`G.obstacles`, `G.littles`, `G.big`, `G.inputs`, `G.fx`, `G.events`, `G.rng`, …), so Node and the online Room run it headless. The core writes `G.phase`; the client never does.
- **Session progress** (`core/economy.js`: `progress`, the coin `ledger`): plain data, changed by `addCoins` / `spendCoins` / `addFind` / `addSecret`; saved only by the client (`progress.js` → `save.js`).
- **Client state `ui`** (`client/state.js`): everything several client modules write (texts, particles, banner, tabs, per-frame drawn state the tests read, the frame clock, the game-time accumulator) plus the screen `mode`. The `mode` is written only by `nav.js setMode`.
- **Saves:** `save.js` is the one owner of storage (through `storage.js`); the keys, copies and rules are in [saves.md](architecture/saves.md#save-data).
- **Module-private `let`s** are listed in the third column of the table; others change them only through the module's exported setters.
- **Quality tier** `Q` (`quality.js`), **language** (`i18n.js` `lang`), **entitlement** (`entitlement.js`): one writer each.

## States

Full reference with every field: [states.md](architecture/states.md).

- **Screen `mode`**: `home` · `map` · `levelCard` · `story` · `shop` (the Character screen) · `play` · `pause` · `win` · `lose` · `scene` · `lang` · `settings` · `grownups` · `online`. Start mode: `home` (first launch: `lang`, then `scene` `intro`).
- **Game phase** `G.phase` (core only): `play` → `hugEnd` → `kindWalk` → `won`; on level 20 of a world `rain` (the coin rain) comes before `won`. The players' 3rd rest (`CFG.REST_LIMIT`, `G.stats.playerRests`; a bot's rest does not count) goes `play` → `loseBeat` (`CFG.LOSE_BEAT`, the game stands still) → `lost`.
- **Little One `state`**: `ok` → `down` (pushed) → rescued (`ok`, `invuln`) or not rescued → `home` → `rest` → `ok`. The rescue kit takes `down | home | rest → ok` at once. `canAct(l)` (= `ok`, no `hugAnim`, no `dizzy`) gates moving, hugging, contacts, stars, kisses. `downTimer` stands still while a helper is next to him or the win is decided (`winDecided()`).
- **Big One** `state`: `look` / `patrol` / `chase` / `search`, with overlays `stun`, `slip` (banana, football, cupcake, snowball, watermelon: `slipKind`), `pushCd`, `noPush`, `blush`, `kind` (the walk home after the last hug), `boss`. He never stands stuck (the re-path window `BIG_UNSTUCK_*`, `G.bigLearned`).
- **Bots** `task`: `rescue` / `flee` / `attack` / `lurk` / `kick` / `leave` / `bait` (the lesson's rescue step).
- **Save**: `loading` → `loaded`, `stale`, `erased`, `future`, `noSave` / `saveOff`.

## window.__bb (overview)

`window.__bb` is how tests (and the console) drive the game; `src/client/debug.js` builds it. Its keys are getters and setters over the modules' live state, never copies (unless the reference says so). `__bb.game` is the active game (the local game in play, the menus' showcase otherwise); `__bb.CFG` is one Proxy over `CFG` and `LOOK`. Groups: game state and flow (`mode`, `level`, `world`, `update`, `frame`, `simRun`, shims such as `throwKiss`, `giveReward`, `tapButton`), buttons, texts and layout (`hudRects`, `buttonRects`, `textFloors`), story / tutorial / language, wardrobe and 3D look (`look3D`), albums / finds / secrets, save / grown-ups / entitlement / updates, audio, art, online. Drawn-state keys throw in sim mode (`SIM_DRAWN`). `tests/fixtures/bb-keys.json` pins every key and its kind: adding keys is fine (add them to the fixture), removing one or downgrading its kind fails `tests/modules.spec.js`. Flags a test sets before the start (`window.__bbSeed`, `__bbStrictRng`, `__bbSaveBackend`, …) and the URL debug parameters (`?sim`, `?phone`, `?perf`, … only on local hosts) are in the reference: [debug-bb.md](architecture/debug-bb.md).

## Where the details are

| File | Covers |
|---|---|
| [architecture/core-game.md](architecture/core-game.md) | the headless core, worlds and level keys, level types and the generator, the Big One's house, stars, names, air kisses, rescue kit, half hearts |
| [architecture/core-systems.md](architecture/core-systems.md) | randomness, sim mode and the event log, autopilot, tiptoe and hearing, world tricks, world items, balance checks, coins economy, story / anger / bosses |
| [architecture/states.md](architecture/states.md) | every state machine with its fields |
| [architecture/client.md](architecture/client.md) | the client start order, phone mode, screens and menus, how a screen is built, the tutorial, errors and lifecycle |
| [architecture/look-art.md](architecture/look-art.md) | art, the 3D look, frame cost and quality tiers |
| [architecture/online.md](architecture/online.md) | online rooms: Worker, Room, protocol, compatibility, prediction, lag, rewards |
| [architecture/saves.md](architecture/saves.md) | the save: keys, copies, migration, rev, the parents' code, the Android store |
| [architecture/deployment.md](architecture/deployment.md) | deployment, security and maintenance, the PWA and service worker |
| [architecture/tests-ci.md](architecture/tests-ci.md) | tests, CI, shards, quality gates |
| [architecture/debug-bb.md](architecture/debug-bb.md) | the full `window.__bb` reference |

Rules: [game-design.md](game-design.md). Process: [process/](process/). Audio: [audio.md](audio.md). Android: [android.md](android.md), [release-android.md](release-android.md). Server privacy and capacity: [server-privacy.md](server-privacy.md), [server-capacity.md](server-capacity.md). Release: [release.md](release.md).

## Keeping the map a map

This file is a map, not a change log. `tests/modules.spec.js` ("the code map stays a map") fails when a module-table row's "What" column is over 250 characters or this file is over 80 KB. A module row says what the module is for and its key exports, in one line. Why a module changed, what a spec did, what it replaced: that goes into the spec (archived in `specs/_archive/`), the commit message and `CHANGELOG.md`. A reference file under `docs/architecture/` describes how things are now, not how they got here (`docs/process/simple-code.md` has the same rule for code comments).
