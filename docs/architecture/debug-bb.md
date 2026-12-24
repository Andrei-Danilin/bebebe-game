# window.__bb: the debug and test surface

The full reference of the `window.__bb` debug object (built by `src/client/debug.js`): its key groups, getters vs setters vs shims, the flags a test sets before the start, and the URL debug parameters.

Part of the code map: [architecture.md](../architecture.md).

## window.__bb

`__bb` is how tests (and the console) drive the game. It reads and writes the **active game** (`G`): in play the local game, in the menus the showcase. Its keys are getters and setters over the modules' live state, never copies, unless a key says "copy".

`tests/fixtures/bb-keys.json` lists every key with its kind (getter, getter+setter, function, value). `tests/modules.spec.js` "the __bb surface is unchanged" compares the object with it: adding a key is fine (add it to the fixture); removing one or downgrading its kind (a setter lost, a getter
turned into a copied value) fails.

### Kinds of keys

- **Getters** return the current state or a copy of it (a copy is said so below).
- **Getter + setter** keys: `mode`, `level`, `world`, `shopTab`, `wardrobePage`, `bubbleTextOff`, `strictRng`.
- **Plain functions and values**: pure helpers (`loadProgress`, `detectLang`, `levelType`, ...) and live objects (`CFG`, `THEMES`, `UPGRADES`, ... ; a test that changes `CFG` restores it and calls `clearLevelCache()`).
- **Shims** are thin calls that go past the real path. At least one test per kids' rule takes the real path: the input slots `__bb.game.inputs.p1.kiss` / `.kit`, stepped by `__bb.update`; a win through `update` → `result` → the coins ledger.
  - `throwKiss(pi)` / `useRescueKit(pi)` call the rule at once (play screen only) after syncing the stock, then drain the events. `useRescueKit` returns true when a kit was used.
  - `giveReward(win)` pays `levelResult(win)` at once (`payLevel`).
  - `autoThink(dt)` = sync the stock, `readInputs(dt)` (the autopilot decides and its buttons fire), drain.
  - `update(dt)` = the client's `stepGame` (devices, one step, effects, economy events, timers). It is not gated by the screen: called on a menu (the showcase) or a won game, it steps it. Pause is "the client does not step the game". `frame` is the whole `runFrame`.
  - `simRun(s, dt)` = the core's `simRun` with `stepGame`.
  - `resetProgress()` is the reset itself (snapshot + wipe, one call, no arming).
  - `tapButton(id)` calls the handler of this frame's button with that id (or that handler's name) like a tap; returns true when found.
- **Drawn state** is only filled when a frame is drawn. In sim mode nothing is drawn, so every key in the `SIM_DRAWN` list (exposed as `__bb.SIM_DRAWN`) **throws** when read in sim: a visual test that was opened in sim fails loudly instead of checking emptiness. A test that only checks logic or
  numbers opens the game in sim mode; a test that checks drawing uses a rendered page. See [Tests and CI](tests-ci.md#tests-and-ci) and [Sim mode and the event log](core-systems.md#sim-mode-and-the-event-log).

### `CFG` and the numbers

`__bb.CFG` is one view over the core's `CFG` (`src/core/config.js`) and the look's `LOOK` (`src/client/look.js`): a read, write or delete of a key reaches the object where that key lives. `THEMES`, `GLOVES`, `KISSES`, `RESCUE_KIT`, `REWARD`, `UPGRADES`, `WARDROBE_TIERS`, `WORLD_SEED` (frozen),
`BOSSES`, `BOSS_LOOKS`, `WORLDS`, `MAIN_WORLDS`, `BONUS_WORLDS`, `I18N`, `LANGS`, `LANG_NAMES`, `KID_HEAD_R`, `LITTLE_SCALE` are exposed as values (the prices are what `scripts/balance.js` reads).

### Flags set before the start

Tests put these on `window` in an init script, before the game loads. They are read once at the start and are test doors, not settings.

- `window.__bbSeed` (number): the game's random stream is seeded with it at the start (before the first game). Every test seeds its game from the test (see [Randomness](core-systems.md#randomness)).
- `window.__bbStrictRng` (`true`): gameplay `rng()` called inside code that must not draw it (the level generator, 3D, drawing) throws. `openGame` turns it on; it is also `__bb.strictRng` (get/set).
- `window.__bbNoIntro` (`true`): skips the first-launch comic and the language screen. `window.__bbNoTutorial` (`true`): skips the first-launch tutorial and its resume card. Only the tests of the first launch leave them off.
- `window.__bbNoTips` (`true`): the world's trick card ("New here!") does not come (`tipDue` is false) and no first-meeting tip does; only the tests of the card and of the tips see them.
- `window.__bbQuality`: pins the quality tier (`auto`, `high`, `medium`, `low`) like a chosen one. `window.__bbProbeMs`, `window.__bbProbeMs2`: the start probe's answer and the retry's (ms per frame), so the tier does not depend on the test machine. `window.__bbRetryIdleS`: the idle seconds of the
  home screen before the probe's one retry (the tests may hold it back).
- `window.__bbSaveBackend`: an async in-memory store the save module uses instead of `localStorage` (see [Save data](saves.md#save-data)).
- `window.__bbOnlineUrl`: the address of the local `wrangler dev` the tests started, in place of `CFG.ONLINE.SERVERS.local`. `window.__bbForceSig`: a level signature that stands in for the device's own (the client whose core disagrees; see [Online compatibility](online.md#online-compatibility)).
- `window.__bbBoot` is set by `index.html`'s start script (the failed-start card and the early error handlers), not by tests. `window.__bbReady` is `true` once the first frame can run.

### URL debug parameters

Read only through `debugSearch()` (`src/client/native.js`), which fails closed: it gives the query only to a page of this machine (`localhost`, `127.0.0.1`, `[::1]`) and never in the Android app. On every other host, including the production site however it is addressed, it is empty, so a link to
the real site cannot put a child on staging or in a test mode. Only `?room=CODE` is read on any host (the online link).

- `?sim=1` sim mode (no 3D, no 2D, no sound; the frame loop does not move the game); `__bb.sim(on?)` switches it and returns `{ on, renders, draws, sounds }`.
- `?phone=1` / `?phone=0` force the phone mode on or off; `?standalone=1` makes `isStandalone()` true; `?app=1` makes the web page act as the installed app for the Update now flow.
- `?server=local|staging|prod` picks the online server (a link made on localhost carries it on); `?lag=<ms>` and `?jitter=<ms>` are the lag lab (extra delay, extra random 0…jitter on every message); `?netdebug=1` starts with the network panel on.
- `?full=0|1` forces the Full game entitlement off or on (the debug door; off when the build enforces it, as the app does).
- `?perf=1` shows the perf overlay (top left, with a copy button) over `__bb.perf()`.

### Game state and flow

- `game` (the active game, plain data), `restsUsed` (the players' rests this level, `G.stats.playerRests`; bots' rests are not counted) and `restsLeft` (`CFG.REST_LIMIT` minus that, at least 0; both getters), `littles`, `big`, `stats`, `items`, `stars` (the bonus stars), `texts` (pop texts), `kisses` (the flying list), `shots` (the launched world items), `banner` (`{ text, t }` or null) and `bannerAlpha()`, `dangerZone`, `safeZone`, `acc` (the game-time
  accumulator of live play, seconds, read-only, below `CFG.STEP` between frames).
- `mode` (get/set): the set accepts only `MODES` values, and **never `"grownups"`**, which only the parents' question opens (`grownUps.open`). `MODES`, `toMap()`, `toHome()`, `resetMenus()` (as at the start), `openMap()`, `openShop`, `openFriends`, `openStory(id?, back?)`, `openSettings(pick?)`
  (`"picture"` puts the ring on the quality row), `showCard(n)` (= `openLevelCard`; the level card), `closeShop()`, `shopAfterWin()`, `goBack()`, `nextLevel()`, `chooseStop`, `tapWorldTab`, `selectWorld(w)`, `cycleWorld(d)`, `openNameInput(slot)`.
- `world` (get/set: the world of the running or selected level; a non-world value is ignored), `level` (get/set: n in the world, clamped 1…`levelsPerWorld()`), `levelsPerWorld()`, `startGame(n)`, `resetWorld(n)`, `spawnItem()`, `spawnStar(x?, y?)`, `buyGloves(kind)`, `setEquip(pi, kind)`,
  `inSafe(p)`, `inDanger(p)`.
- `screenState` (logic state, the same in sim and rendered pages: `{ mode, shopTab, wardrobePage, toast, mapBgCache, nameInput }`), `shopTab` (get/set; the set takes a `SHOP_TABS` value, `"progress"` and `"wardrobe"` among them, and resets `wardrobePage`), `wardrobePage` (get/set: `"looks"` or
  `"friends"`), `newItems` (get: copies of `ui.newItems`, `[{ slot, idx, at }]`, the accessories of the open "New in the wardrobe!" card, the newest first; empty once the card is closed), `toast` (`{ text, t }` or null), `muted` (the Sounds switch is off), `lang` (get), `setLang`, `isStandalone()`.
- `grid`: `{ COLS, ROWS, CELL, blocked, blockedBig }` (arrays), `seeSolid(x, y)`, `bushes` (copies), `obstacles` (`{ kind, shape, x, y, w, h, r, move, sight }`).
- Levels: `generateLevel(world, lv, attempt)` (also returns `type`, `doors`, `meta`), `levelType(world, n)`, `levelReport(world, n)` (builds a level without touching the running game), `levelInfo` (the level now built), `clearLevelCache()` (clears the card previews too), `worldState()` (JSON of all
  the world state `levelReport` keeps, for the "does not touch the running game" test), `trick` (the world's trick state), `mapPieces()` (`[{ piece, color, y }]` of the tagged 3D map meshes), `groundColorAt(x, y)` (the ground texture colour at a logic pixel).
- Map and level cards: `mapInfo` (a copy of this frame's map state, or null), `levelCard` (this frame's card info), `cardRect`, `levelPreview(world, lv)` (makes the card's map data, then paints and returns `{ data, canvas }`), `previewInfo` (`{ built, hits, size, ... }`), `clearLevelPreviews()`.
- Difficulty and worlds: `difficulty(world, n, lost?)`, `bigSpeeds()`, `bigBoost()`, `worldDifficulty(world)`, `fastTarget(world, n)`, `bonusUnlocked(p?)`, `worldOpen(world, p?)` (returns `{ open, reason }`), `worldComplete(w, p?)`, `chapterOpen(c)` (`p` is a progress object, default the live one),
  `openedWorld` (the world the map shows on entry, or null), `worldBanner` (`{ world, t, text }` or null), `mapTick(dt)`, `mapTab` (the 🎁 tab the ring is on, or null), `bonusNote` (the win screen's "Bonus worlds unlocked!" pill this frame, `{ text, x, y, w, h, size, textW }` or null), `winLine`
  (the line under "You win!" this frame), `winPanel` (the box of the win-screen reward lines, or null), `winTitle()`.
- Rewards and the economy: `lastReward` (with `parts` and the reasons `firstWin` / `replay` / `newStars` / `star` / `hugs` / `rests`, `worldOpened`, `bonusUnlocked`), `giveReward(win)`, `ledger()` (copies of the session's `coins` events since page load), `heartFill(i, hp)`, `fmtHearts(n)`.
- Core helpers: `seedRandom(n?)` (seeds the local rng stream, the next playable game and the running local game; no argument: random again), `rngDraws` (draws of that stream so far), `strictRng` (get/set), `sim(on?)`, `simRun(seconds, dt?)` (returns `{ ended, win, time }`), `events` (copies of the
  event log), `autopilot(on?, style?)` (returns `{ on, style }`, style `"careful"` or `"reckless"`), `autoThink(dt)`, `autoStick(i)` (the autopilot's stick for player `i` after `autoThink`, a copy, or null), `setProgress(save)` (`progress = loadProgress(save)`, null for a fresh one; not saved; also
  clears `rewardDue`), `loadProgress(save)` (the pure save to progress merge the start code runs; tests check save shapes with it), `progress`.
- The Big One and hearing: `bigMark` (the mark over the Big One, `""` when none), `bigCalm`, `isRunning(i)`, `heardHint` (`{ text, pi, rect }` while the hint shows, `rect` this frame's plate with `rows`, else null), `heardHintText()`, `tiptoe` (copies of `ui.tiptoe`, the 👣 buttons), `stickMarks`,
  `tapLines` (ids of the Little Ones with tap-tap lines), `sticks` (every finger on a stick, newest last: `{ id, player, ox, oy, x, y }`), `stickR()`. On the live objects: `big.noise`, `big.hearCd`, `big.hearFace`, `big.hearTurnT`, `big.hearRate`, `big.hearLook` and `l.speedFrac`; the core event
  `heard`. `littles[i].helped` and `downDrawn` (drawn: `{ kind: "ring" | "chip", id, helped, color }` of each fallen kid's timer ring and team chip this frame).
- Kisses, kit and shop: `throwKiss(pi)`, `buyKisses()`, `buyRescueKit()`, `useRescueKit(pi)`, `kitHint` (`{ x, y, w, h, text }` of the hint plate this frame, or null), `shopCards()` (plain shop cards of the Items tab `{ k, price, packN, name, desc, picture }`; `picture`: the kind has an entry in
- First-meeting tips: `meetTip` (`{ id, t, text }` of the tip up, else null), `meetTipDrawn` (drawn: `{ rect, mark }`, the plate with `rows` and the ring at the sticker).
  `SHOP_PICTURES`), `shopLayout` (on the Upgrades tab `{ tab: "upgrades", step, picH }`), `upgrades` (a copy of `progress.upgrades`), `buyUpgrade(key)`, `upgBonus(k, lv)`, `buyLook(key)` (one call arms, the second buys, like the button).
- Coin rain: `rain` (the core's state: `{ t, over, count, left, got, radius, coins }`) and `rainHud` (what is drawn: the banner or countdown, the count plate, the coin meshes, `fadeT`).
- Camera and phone: `phone` (= `PHONE`), `shake`, `camera` (`pos3`, `look3` in 3D units; `target` and `rect` (the visible ground) in world px; `aspect`, `zoom` (1 on desktop), `dist`, `ahead` (look-ahead px)), `updateCamera(dt)`, `camSnap()`, `toScreen`, `toGame(e)`, `uiSize`
  (`{ w, h, cssW, cssH, scale }`, scale = CSS px per UI px), `fitCount` (how many times `fit()` rebuilt the canvases), `rotateWall()`, `rotateShown`.
- Minimap and HUD: `minimap` (`{ x, y, w, h, alpha, baseDraws, paints (how many times it was painted), markers: [{ kind, x, y, r }] }`, null when not drawn; marker kinds `cone`, `star`, `item`, `bot`, `downed`, `big`, `hero`, `view`; `r` is 0 for `cone` / `view`), `minimapAlpha`, `updateMinimapFade(dt)`, `edgeArrows`
  (`[{ kind: "big" | "downed" | "lesson", x, y, angle, r }]`), `lessonMarks` (drawn: `{ target: { x, y, onScreen, edge, below } | null, cue, device, parts, rects }` of the lesson's target and control cue, or null), `hudRects` (the HUD plates), `bellHud` (the bell and freeze plates of the world tricks and the freeze time), `tutorialMapRect`, `timerText()`, `resetBannerTimer()`, `showBanner()`, `bannerRect` (with `text`, `size`, `short`), `bigTag` (the Big One's name tag this frame, with its `blocks`; drawn), `nameTagH()` (height
  of the name dot above the feet, world px), `names` (`{ p1, p2, big, bots }` as shown), `setName(slot, text)`, `nameOf(l)`, `pushWaves`.

### Buttons, texts and layout

- `buttonNames` (the handlers' names this frame, e.g. `toggleFullscreen`) and `buttonRects`: `{ id, x, y, w, h, text, textW, size, on, vis, role, paper }` per button. `role` is the button's role (`LOOK.BTN.text`), `vis` the paper you see (its visible box), `paper` a paper button (it must have
  `vis`), `textW` what is painted inside. Name labels have id `name:<slot>`.
- Button ids include: `home:play|story|shop|lang|sound|music`, `back:home`, `back:story`, `maptab:<w>`, `stop:<n>`, `card:close|story|play|1|2`, `story:rules|chapters|prev|next`, `cycle:<key>:<slot>:±1`, `kiss:<pi>`, `kit:<pi>`, `buy:<kind>`, `buy:rescues`, `tab:items|wardrobe|upgrades`, `upg:<k>`,
  `buy-look:<key>`.
- `hudRects` ids include: `home:title`, `home:stars`, `home:worlds`, `home:bonus:<w>` (+ `open`), `home:inv:<k>`, `coins`, `map:title`, `map:done`, `toast`, `card:title|type|line`, `card-name|card-desc|card-pack|card-have|card-no|card-badge:<kind>`, `story:title|text|locked|soon|dots`, `rules:<i>`,
  `controls:0|1|touch`, `kitHint`, `heardHint`, `meetTip`, `bonus-note`, `world-opened`, `progress:lockText`, `win-line:<reason>|total`, `win-num:<reason>|total`, `look-note:<key>`, `upg-pic|upg-name|upg-dots|upg-desc|upg-no:<k>`.
- Text sizes: `textSizes` (the smallest text per kind this frame), `textFloors` (the phone floors `{ ...PHONE_TEXT, story, bubble }`), `textOverflows` (`[{ text, w, maxW }]` of this frame), `storyPx`, `bubbleTextOff` (get/set: bubbles without letters, so a frame can be compared with the normal
  one), `dropTextPictures()` (a test that hooks `fillText` / `strokeText` drops every picture of the 2D layer first, so the next draw writes its texts), `picturesMade` (getter: pictures painted so far), `drawNow()` (draws the UI layer now; drawn state).
- Layout engine (`ui/btnlayout.js`): `layoutShrunk` (drawn: `{ screen, steps, culprits: [{ text, over }] }` or null, a screen that had to step every role down), `roleSize(role, steps?)`, `layoutPass(draw, screen, repeat)`, `noteMisfit(have, need, text?)`, `paperGap(h)`,
  `labelInk(text, size, plain?)`, `layoutRow(x, w, items, { role, h, ... })` (pure; a test gives its own `measure`), `nameLayout` (where a name goes: slot, tag, toast).
- Home, settings and progress screens: `homeInfo` (drawn; `homeInfo.buttons` = `{ id, x, y, w, h, gap, icon, label: { x, w, cx, size, shifted } }`, `homeInfo.notes` = the ids of the notes drawn on the home screen: `home:quality`, `home:update`), `settingsInfo` (drawn:
  `{ rows: [{ key, chosen }], owned, ring, focus, version }`), `progressInfo` (drawn; `progressInfo.worlds[i].reason`), `clothesCount()`, `portraitHeadroom()` (drawn: the room above the cap in the Progress portrait, 0…1 of the picture's height; null when no portrait is drawn), `resetQualityNote()`
  (the home screen's quality note may show again, as in a new session).

### Story, scenes, tutorial and language

- Story: `STORY` (the live chapter list), `RULE_ICONS`, `storyInfo` (this frame's story screen, or null; `load` = the picture loader state; `bubbles`), `sceneInfo` (drawn; also `.bubble`, `.panel`, `.pieces` for fallback pages, `picBox`, `fit`, `picShare`), `moodInfo`, `bigLook()` (the Big One's 3D
  look: `{ look, boss, parts, scale, shirt, pants }` or null), `bigMood()`, `bossFor(world, n)`.
- Scenes (comics): `SCENE_IDS`, `openScene(id, then?)`, `sceneNext()`, `sceneSkip()`, `scene` (logic: `{ id, page, pages }` or null), `scenePages(id)`.
- Tutorial: `TUTORIAL_STEPS`, `tutorial` (logic: `{ step, page, game, hint, back }` or null; `step` is `game1` (the lesson) or `ready`, `game` is 1 in the lesson, else 0, `hint` is the lesson's step 1…7), `openTutorial(back, from?)`, `openFirstTutorial()`, `tutorialSkip()`, `firstTutorial(p)` (pure: does it open by itself after the comic),
  `askTutorialResume()` (opens the resume card when `seen.tutorialPending` holds a stop; the launch does it in `main.js`), `tutorialPages(sheet)`, `tutorialHint` (drawn: the hint plate `{ x, y, w, h, text, rows, size }`), `openPictures()`, `openPractice()`, `back` (`backInfo`:
  `{ leaves, noLeave }`, the times "Yes" of the Leave dialog was chosen; `noLeave = true` makes the tests count them without navigating).
- Language: `LANGS` (in the order of the 🌐 badge), `LANG_NAMES`, `detectLang(saved, navLangs, hasProgress)` (pure), `lang` (get), `openLangScreen()`, `chooseLang(l?)` (a language, or the highlighted one), `langSel` (get).
- Names of things: `itemNames()` (copies of every name object by list: `{ hair, hat, jacket, pants, big: [{ en, es, pt, ru }] }`), `wardrobeNames()` (slot to id to `{ en, es, pt, ru }`), `I18N`.

### Wardrobe and 3D look

- `wardrobe()` (`{ hat, jacket, pants, big: [{ id, price }], hairs: count, extra, dadExtra: [{ id, from }] }`), `outfits` (`{ shown: skinSel, saved: skinKeep }` copies), `resetOutfits()` (default looks, nothing tried on; `resetGame` calls it), `loadOutfits(save)` (pure: save to outfits),
  `cycleOutfit`, `randomOutfit`, `cycleBig`, `botOutfit(i)` (indexes on the current level), `WARDROBE_ART` (a frozen copy: slot to id to asset), `skinPanels()`.
- Drawn 3D probes (rendered page only): `model(i | "big")` (the 3D model of a Little One or the Big One; models live in the client's map, not on the entities), `outfit3D(who)` (the outfit parts `[{ piece, color }]`; `who` is a kid's number or `"p1"` / `"p2"` for the wardrobe preview),
  `bibClear(who)` (`{ bibFront, bibTop, jacketFront, parts }`: the overalls bib in front of every jacket part), `hat3D(who)` (the hat's tagged meshes), `capeClear(who)` (the overalls' straps against the cape cloth), `extra3D(kind, id, opt)` (`{ id, meshes, min, max }` of an accessory on a fresh kid
  or Dad model, null when none), `extrasSheet(w, h)` (a canvas of every accessory on a kid and on Dad's six looks, null without a renderer), `look3D(part?)`, `setBigFace(model, colour)`, `disposeCheck()` (the texture ownership check), `perf()` (the perf report of `perf.js`), `worldItemMeshes()`
  (the world items on the map, the flying ones and whether Dad holds a cupcake), `trickMeshes()` (what the map has of the trick: puddle and ring parts, sprays, prints, trucks, and whether each is drawn by a batch, which it must not be; a truck also gives its drawn angle `rot`), `syncTrick3D(t)` (draws the trick's pieces for the frame time `t`). See [3D look](look-art.md#3d-look) and
  [Performance](look-art.md#performance).
- `view3D` (frozen): the pure rule of when a frame draws the 3D: `view3D.wanted(view3D.newState(), inputs, ms)` with fake timestamps; `COVERED`.
- Quality: `quality` (`{ tier, mode, probeMs, probeMs2, probeTier, steps, pending, retryDue, simplified }`), `setQuality("auto" | "high" | "medium" | "low")`, `qualityFrame(realS, mode, nowMs)`, `resetQualityNote()`, `warm` (`{ key, phase: "" | game | map | chars | upload | done, done }` of the
  warm-up behind the level card).
- Tips: `tipCard` (`{ open, play, info }` of the world's "New here!" card; `open` is `"snake"` for the banana snake's, SPEC-111), `openTip`, `closeTip`, `okTip`, `playCard`, `tipDue(world)`, `snakeTipDue(level)`, `openSnakeTip(players)`.
- The banana snake (SPEC-111): `snake` (get: a copy of `G.snake` `{ cell, x, y, state: "hidden" | "out", t, cd, uses }`, `null` in a level without her), `dadScared` (get: Dad is scared of her, `scared(G.big)`), `snakeMeshes()` (drawn: `{ cover, snake, paints: { cover, snake }, tex }`: which of her two quads is up, `paints` the picture name each quad is painted from now (`null` = drawn by code), `tex` the texture side in px).

### Albums, finds and secrets

- `finds` (`{ spot, taken, found, list, full, banner }`: the hiding cell of the level's sticker until it is taken, whether it was, the device's `progress.finds` copy, the 36 ids, the worlds whose album page is full (`finds.js fullPages()`), the "Found it!" text while the plate is up),
  `findMeshes()` (drawn: `{ sticker, sparkle }`).
- `albumInfo` (get, drawn: the Album tab of this frame, `{ page, world, count, total, full, closed, slots: [{ id, level, found }], big, ring, focus, bigText, bigFound, dots, reward, rewards }`; `bigText` / `bigFound` while a sticker is shown big, `dots` the buttons that carry the red dot, `reward`
  a world's page `{ items, earned }`, `rewards` the Book's `[{ n, items, earned }]`; on the Book `kind: "secrets"` with `slots: [{ id, found, gift }]`), `showAlbumSlot(i)` (shows slot `i` of the page big, as a tap does; also a secret of the Book), `showAlbumPage(i)`.
- `secrets` (`{ found, list, note, jokes, cone, cap }`: a copy of `progress.secrets`, the twelve ids, the "New secret!" note `{ id, name, title }` while it is up, the jokes running `{ id, slot }`, the slots that hold the ice-cream cone, whether Dad wears the snow cap), `secretFire(id, slot?)` (logs
  the core event `secret` through the same pipeline a trigger takes, so the record, the note and the joke play as for a real one; nothing for an id that is no secret), `secretMeshes()` (drawn: `{ cap, cones, boards }`), `secretDrawn` (drawn: `{ cloud, eyes, note }` of the last frame), `particles`
  (`ui.particles`, the client's burst list).

### Save, grown-ups, entitlement and updates

- `save` (frozen): `info` (`saveState()`, see [Save data](saves.md#save-data)), `queue()` / `flush()` / `settled()` (`savesSettled`: every write answered and stored; the whole save; writes are queued, so `__bb.save.flush()` before reading `localStorage` directly), `code()` (the parents' code), `readCode(text)` (returns `{ ok, error }`), `KEYS` (`SAVE_KEYS`),
  `OLD_KEYS`, `VERSION`, and the pure helpers `validSave`, `fingerprint`, `promptsForPersist(ua)`, `outfitsFromIds` / `outfitsToIds`.
- `grownUps` (frozen): `open()` (the grown-ups screen, behind the gate), `parentGate(onPass)`, `gate` (the open question `{ a, b, answers }` or null).
- `entitlement` (frozen): `value`, `info` (live), `hasFull`, `set(value, source)` (a test's purchase), `hello` (the online seam), `canHost`, `openCard` (the child's card), `init`.
- Updates: `updateReady` (the hint's state), `updateChecks`, `appUpdateNow` (a copy of the app's Update now state `{ phase: idle | working | failed | store, percent, why }`) and `setAppUpdateNow(phase, percent, why)` (the test door the layout audit and `tests/online.spec.js` use to draw each
  phase), `appUpdateWaiting` (a verified game bundle waits: the home note) and `setAppUpdateWaiting(true | false | null)` (null: the updater decides), `appUpdateHome` and `setAppUpdateHome` (the home note's Update now view).
- Errors and lifecycle: `errorLog` (copies of the error log), `reportError(err)` (an error as the game reports it: log + Oops card), `glRestored` (get), `resetPads()` (forget every pad: the tests' gamepad stubs).

### Audio

`audioContext()` and `audio` (getters over `sound.js audioDebug`): `log` (the last 50 plays `{ name, at, n, synth?, loop?, other?, stolen? }`: `at` is the context time the sound starts, `synth: true` a beep that took the place of a missing file, `loop: true` a loop that started), `track` (the music
that sounds: a track name, or null), `music` (`{ track, id, time, dur, pair, elements, crossing }` of the playing pair; `id` stays while the same track goes on), `seekMusic(s)` (moves its element), `levels` (`{ master, music, sfx }` bus gains, null before the first gesture), `loaded` / `failed`
(names of the files), `loops` (the loops sounding), `voices` (one-shots sounding), `settings` (`{ music, sfx }`), `musicPaused`, `decodedBytes`, `loopRegion(buffer)`, `tick()` (one audio tick). The saved switches are `settings.music` / `settings.sfx` of `bebebe-save` (default on, a device setting
like `quality`: not in the parents' code); `muted` is true when the Sounds switch is off; buttons `home:music` (🎵, crossed out when off) and `home:sound`; keys M and N. See `docs/audio.md`.

### Art

`art(name)` (a picture or null), `ART_NAMES`, `ART_RESIDENT`, `artInfo` (`{ total, resident, ok, bad, loaded, pending, bytes, done, holding, loadingShown }`: `resident` are loaded at the start, `loaded` those in memory now, `pending` non-resident ones still loading, `bytes` their decoded RGBA),
`artUse` / `resetArtUse()`, `artVersion`, `artTableNames()` (every name the tables can give, including `EMOJI_ART` and `ART_FALLBACK`; a test checks each is in `ART_NAMES`), `fxBurst(x, y, kind, color, n)`, `popText(x, y, text, color, meaning)`, `recordFrames(on)` (the frame recorder: true starts
it, false stops it), `frameLog` (the recorded frames `{ n, screen, target, held, late, missing }`), `screenArt` (`{ sig, now, next }`: the pictures of the screen now and of the next). See [Art](look-art.md#art).

### Online

`online` (a copy of the connection state `netInfo()`: `status`, `error`, `server`, `code`, `slot`, `ping`, `lag`, `jitter`, `netdebug`, `state` = the last roomState, `result`, ... plus the view drawn, `drawnView`, `joining`, `step`, `friends`, `ring`, `focus`, `shared`, `serverChoice`, the screen
state (`tab`: Friends or Map) and the level's `play` info). `online.map` is the host's map as drawn (world, level, read-only, stops with `boss` and `won`): **drawn state, a rendered page only**. `online.next` = `{ at }` while the "started the next level" card is up, else null (`setOnlineNext(on)`
is the test door).

Functions: `myHeroes()` (the ids of the heroes this device plays now: online one, none on the result screen), `onlineName` (get) / `setOnlineName(adj, animal)`, `onlineShare` (get) / `setOnlineShare(pct)`, `openOnline()`, `openOnlineLink(code)`, `joinOnline(code)`, `createOnline()`,
`leaveOnline()`, `cleanCode(text)`, `sendOnline(msg)`, `onlineFrames(frameTime, count)` / `onlineTick()` (sim pages do not run the frame loop), and the lobby's pictures: `heroRect(i)` (the hero's screen rect), `slotPictures`, `heroRenders` (drawn). See [Online rooms](online.md#online-rooms).
