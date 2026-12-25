# The client: screens, input, phone mode, tutorial, errors

What a player sees, hears and touches: the client's start order and state, phone mode, the menu screens, how a screen is laid out, the tutorial, and error and lifecycle handling.

Part of the code map: [architecture.md](../architecture.md).

## The client

The client is the ES modules of `src/client/` (rows in the [module table](../architecture.md#modules)); find code by module and symbol, never by line numbers.

### Start

`main.js` is the only client module with top-level statements (`tests/modules.spec.js` "only main.js starts the game"). Every other module only declares; its start-up work is an `export function init…()` marked `// called once by main.js`.

`main.js` runs one guarded `boot()` (a throw goes to `failStart`). In order:

1. `setPorts(…)` (the calls the wardrobe and the save make up the stack), `initErrors`, `initEntitlement`.
2. No WebGL2 (`hasWebGL2`) → `failStart("noWebGL")` and stop.
3. `setStrictRng(window.__bbStrictRng === true)`, a fresh local game, the `window.__bbSeed` seed.
4. `initArt` (sprite slots), `initTextMemo`, `initScreen` (`sim` from the URL, `body.phone`, resize listeners), `setHooks({ rebuild })`.
5. `await useNativeStorage()` (in the app the save lives in the native backend), `await loadSave()` (`boot()` is async; a rejection → `failStart`).
6. `initAppUpdate(…)` (the app only; it makes the updater and nothing more: a game bundle is never switched to by itself, the home note's button does it), `initMove` (a `#move=` saved game of the old address), the stored error log is adopted.
7. `initInput`, `initOnline`, `initOnlinePlay`, `earlyQuality` (the tier the renderer is made with).
8. `initThree(isTouch)` (the WebGL renderer; no shadow map on a touch device, decided here once), `fit()`, `initScene` (background, fog, lights, sun; `three/setup.js` imports no client module, so it is a leaf), `initCamera` (`fitCamera`, `camDist`, `cam`, the shadow axes; the phone `onFit` through `setOnFit`), `initMaterials`
   (gradient texture, `hatchSun`, the ground canvas), `initSync` (also the blob shadows' `initBlobs`), `initCharacters` (view cone, hug zone, the groups added to the scene), `initPreviews`.
9. `initLifecycle` (hide, blur, WebGL context loss), `initBack` (the "Leave the game?" guard), `initPerf`, `fit()`, `resetWorld(1)`, `initQuality` (the start probe), `artGate()`.
10. The first-launch flags: `ui.introDue`, `langDue`, `tutorialDue`, `resumeDue`.
11. `await warmStart(() => drawUI(ui.T))`: the first scene's shaders and the first world and 2D frame, behind the splash, at most `LOOK.WARM_START_MS`; an error is left to the first frame.
12. `__bbReady`, `hideSplash`, the frame loop `frame` (asks for the next frame first, then runs `tick` in a guard: an error → `reportError`), `registerServiceWorker()`, `startAppChecks()` (the first app update check, after the first frame), `initAppAudio()`, `installDebug()` (`window.__bb`, `debug.js`).

Declarations evaluate when the modules load (before `main.js` runs). A value that depends on an earlier start step is a `let` its init function sets (`// set by init…()`).

The client's imports form cycles, and inside a cycle a module can evaluate before a module it imports: no top-level declaration may read a binding of a module evaluated later in its cycle (`tests/modules.spec.js` "no top-level read of a module evaluated later in the same import cycle").

### State

Per-frame drawn state and the UI state that several modules write live as properties of **`ui`** (`state.js`, a leaf module), written in place (`ui.shake = v`):

- screens and menus: `buttons`, `hudRects`, `texts`, `cards`, `shopTab`, `wardrobePage`, `newItems`, `storyPage`, `storyScene`, `toast`, `mapSwipe`, `openedWorld`;
- effects and counters: `particles`, `shake`, `banner`, the counters `renders` / `draws` / `sounds`, the frame clock `T`;
- the `*Info` / `*Rect` objects the tests read.

Module state with one owner keeps its `let` and a setter for other modules (another module's `let` is changed only through its setter; ESLint `no-import-assign`):

| Setter | Module | Written by |
|---|---|---|
| `setSkinSel` / `setSkinKeep` | `outfits.js` | `save.js`: `loadSave`, a restore, an import |
| `setNamesTyped` | `names.js` | `save.js` |
| `setOnFit` | `screen.js` | the phone camera registers it |
| `setHouseInfo` | `three/houses.js` | cleared by `buildMap3D` |
| `setTutorial` / `setLessonDue` | `tutorial-data.js` | `clearTutorial()` (both): `resetMenus`, `toMap`, `toHome`, `tutorialEnd` |

### Storage

`storage.js` is the only code in `src/` that touches `localStorage` (`localBackend`), and `save.js` is the only module that calls a backend. The game's save calls each queue the whole save (`queueSave`):

- `progress.js` `saveProgress` (after every change of progress the client makes: the game's economy events, the shop, the wardrobe, the screens),
- `writeOutfits` (`outfits.js`), `writeNames` (`names.js`), `setLang`.

`errors.js` stores `bebebe-errors` through `save.js` (its Oops card is made by `ui/card.js`). The stored save is read only by `loadSave()`, once at start (`tests/modules.spec.js` "only the storage backend touches localStorage; loadSave once at start"). See [Save data](saves.md#save-data).

### `window.__bb`

`debug.js` builds it from explicit imports. A live value is a getter (and a setter that calls the owner's setter, or writes `ui`), never a copy; `tests/modules.spec.js` "the __bb surface is unchanged" checks the kinds. `CFG_ALL` (the `__bb.CFG` Proxy) and `SIM_DRAWN` live there too. Full reference: [debug-bb.md](debug-bb.md).

- The setter of `__bb.mode` accepts only a value of `MODES` and refuses `"grownups"` (that screen is opened only through the parents' question, `grownUps.open`).
- `__bb.dropTextPictures()` empties the store of pictures of the 2D layer (`ui/picture.js`: names, HUD texts, plates, discs); a test that hooks `fillText` / `strokeText` calls it first so the next draw writes its texts. `__bb.picturesMade` counts the pictures painted so far. See [Pictures of the 2D layer](look-art.md#pictures-of-the-2d-layer).
- `__bb.rain` is the core's `G.rain` as a copy (`t`, `over`, `count`, `left`, `got` per slot, `radius` per slot, `coins`; null outside the rain). `__bb.rainHud` is what is drawn: `rect` (the countdown digit), `banner`, `plate` (the count plate), `meshes` (the coin meshes alive), `fadeT`.

### Module names worth knowing

- `state.js`: the `ui` object. `names.js`: players' names (their own save key and helpers). `shop.js`: the Character screen's buy actions, used by several tabs. `fx.js`: the effect hooks `pop` / `burst` / `fx` / `banner`.
- `ui/menu.js`: frame and button helpers shared by every menu screen. `ui/screens.js`: `drawUI` and the per-mode dispatch `drawOverlay` / `drawOverlayPhone`; the screens themselves are their own modules (Items in `ui/character/items.js`, pause / win in `ui/win.js`, home in `ui/home.js`, map in `ui/map.js`, story in `ui/story.js`).
- `ui/character/tabs.js`: the Character screen's tab bar, shared by its tabs. `three/look3d.js`: `look3D()`, the tests' view of the 3D scene. `three/previews.js`: the wardrobe previews.

### Where the one-file game's blocks live

- Pictures: `art.js` (+ the canvas helpers in `ui/draw.js`); screen size: `screen.js`; sound: `sound.js`; input: `input.js` (one `ACTIONS` table for the screens, `RINGS` for the menus with a ring, the home screen and the two questions of the first launch (`ask`, its ring is `ui.ask`): the keys and the pad look the press up there; pointer sticks and pads in `devices.js`); client effects: `fx.js`.
- Saves, wardrobe, names, worlds: `progress.js`, `outfits.js`, `names.js`, `shop.js`, `menus.js`; the storage itself: `save.js` + `storage.js`.
- Screens, map, story, scenes: `nav.js` (the screen change), `menus.js` (map, level card, Character), `scenes.js` (story and scenes), `level.js` (the level's life), `payout.js` (what a level pays), `flow.js` (`goBack`, `resetMenus`); the tutorial machine: `tutorial.js` + `tutorial-data.js` (the practice games' rules are in the core, `src/core/practice.js`).
- The 2D layer: `ui/**`; the 3D layer: `three/**`; the main loop: `main.js`; `window.__bb`: `debug.js`.

## Phone mode

### Detection

`isPhone()` (`screen.js`): `?phone=1` → true, `?phone=0` → false, else `isTouch && min(screen.width, screen.height) <= CFG.PHONE_MAX_SHORT_SIDE`. It is computed once into **`PHONE`** (like `STANDALONE`); `PHONE` adds `body.phone` (CSS: `#wrap` without rounded corners and shadow). With `PHONE` false every code path is the desktop one.

**Portrait.** The "Turn your device sideways" wall is only for phones. **`rotateWall()`** (`screen.js`, live because the window changes) = `isTouch` and the window taller than wide and (`PHONE` or `min(screen.width, screen.height) <= PHONE_MAX_SHORT_SIDE`;
`screen` is the whole device, so an iPadOS split window is still a tablet). A tablet or a tall desktop window plays in portrait **letterboxed**: `fit()` draws the usual 3:2 canvas full width, centred by the flex `body` between paper margins (`#faf4e2`).

While the wall shows (`drawUI`: `rotateShown`):

- `ui.buttons` is empty on every touch device, and `pointerdown` / `pointerup` return at once (no stick, no swipe, no pending button);
- `tick` calls `pauseForWall()` (`lifecycle.js`: sticks dropped, an open name input closed, a level in play paused). Turning back shows the pause menu; there is no auto-resume;
- the rotate overlay wraps its text in title size and clears `buttons`.

`setMode` drops every finger of the sticks when the mode leaves `play`.

### World vs UI space

`W` / `H` = the world, always 960×640 (map 30×20 × `CELL`). `UW` / `UH` = the UI layer's logical size: on desktop `UW = W`, `UH = H`; on a phone `UH = CFG.PHONE_UI_H` (420) and `UW = UH × CSS_W / CSS_H` (unrounded). Every UI drawing, hit-test and `toScreen` result is in UI px; world logic uses `W` / `H`. `toGame(e)` maps pointers into UI px; `VIEW` = canvas px per UI px.

### `fit()`

`resize` and `orientationchange` only set `fitQueued` (`fitSoon()`); one `fit()` runs at the start of the next frame, before it draws (`runQueuedFit()` at the top of `tick`), however many events came. A rAF is only the fallback when the frame loop does not run (sim, a hidden tab). `__bb.fitCount` counts the runs; a test sends 20 `resize` events in one frame and expects 1.

A `ResizeObserver` on `body` (set up in `initScreen`) also asks for a fit when `playArea()` differs from the one the last `fit()` used (`fittedArea`): the safe-area insets of a display cutout can arrive after the first fit and fire no `resize`, and an idle screen never re-fits.

- Desktop letterboxes `W × H` into `playArea()`; a phone fills `playArea()` (no bars).
- Then the **`onFit`** hook (set by `initCamera` through `setOnFit`, phone only): camera aspect = canvas shape, `fitCamera()` again (full-map distance `cam.dFull`), visible-ground trapezoid (`groundCorners` → `camOff`), follow distance `cam.dFollow` = `CFG.PHONE_VIEW_ROWS` rows tall, `camProbe` for `uiOf`, the shadow box.
- On a phone an open name input stays open on a height-only resize (the on-screen keyboard) and closes (name kept) only when the CSS width changes (the phone was rotated). `drawUI` refreshes its rect every frame from the `name:<slot>` button and calls `placeNameInput()`.

### Sizes in CSS px

- `cpx(n)` = n CSS px in UI px.
- `minPx(cat)` = the smallest text of a kind (`CFG.PHONE_TEXT`: `title` 24, `main` 15, `hint` 13, `input` 16).
- `fz(size, cat)` returns `size` on desktop, on a phone at least `minPx(cat)`, and records it.
- `textSizes` = the smallest size drawn this frame per kind (also `drawn` from `label` / `fitText`, and `story`: the story text, scene captions and bubbles, floor `CFG.STORY_TEXT_MIN`). It is reset in `drawUI`; tests read it.
- **`__bb.textFloors`** = `{ ...PHONE_TEXT, story: STORY_TEXT_MIN, bubble: BUBBLE_MIN.phone }`. The phone floor loops use `textFloor(floors, cat)` from `tests/helpers.js`, which throws for a kind without a floor.

`addButton` returns the button and keeps `text` and `textW` (tests check that labels fit); on a phone it records the label size as `main`.

### Story text scale

- **`textScale()`** = phone `clamp(min(CSS_W / ref[0], CSS_H / ref[1]), min, max)` from `CFG.STORY_TEXT_SCALE` (844×390, 0.72–1.1), desktop 1.
- **`storyPx(css)`** = `cpx(css) × textScale()`: story text, scene caption, bubbles, the chapter title (the title keeps `minPx("main")` as its floor).
- **`storyMin(desk)`** = phone `cpx(CFG.STORY_TEXT_MIN)`, desktop `desk` (14 / `bubbleMin`).

Since UI px = CSS px × 420 / CSS_H, a phone where the height binds draws the story text at the same UI size as 844×390: the same share of the screen.

### Camera

`three/camera.js`: `cam = { x, y, lax, lay, zoom, dFollow, dFull, full }`. `cam.zoom` 0 = follow the hero, 1 = whole map; it goes to 1 outside `play` / `pause` (menu screens, win) and back to 0 in play over `CFG.CAM_ZOOM_TIME` (smoothstep).

- **`updateCamera(dt)`** is called from `frame()` after the logic, **not** from `update` (the tests' `step()` does not move the camera; they call `__bb.updateCamera`). It eases the look-ahead (`CFG.CAM_LOOKAHEAD`, `CAM_LOOKAHEAD_RATE`; only while the hero walks in state `ok`, not hugging) and the target (`CFG.CAM_FOLLOW`, frame-rate independent `1 − e^(−k·dt)`), then `applyCamera()`.
- **`camSnap()`** (from `startGame`) puts the camera on the hero at once, zoom 0. `camHero()` = the first `player`.
- An online hero's `focusX` / `focusY` (`predictor.cam`) is followed instead of his drawn place (`focusOf`): a correction of his place reaches the background slowly.
- Desktop: `updateCamera` / `camSnap` return at once; the camera stays at `camBase`.

**`followGoal(l, x, y)`**: `clampLook` keeps the visible ground at most `CFG.CAM_EDGE` cells past the map edge. Then, while the mini-map shows, three passes check the hero's feet and his name height (`CFG.CAM_HERO_H`) with `uiOf`, and each correction is continuous (no jumps of the goal):

- near the left / right screen edge (`CFG.CAM_HERO_SIDE`) the camera shifts sideways;
- under the top bar (+ `CAM_HERO_PAD`) it shifts down;
- under the mini-map + team chips corner it shifts **down first**, eased in over the strip `CFG.CAM_HERO_RAMP` (120 CSS px) left of that corner as the hero approaches, and only once down is capped by the map edge it shifts **sideways**, eased in by how much down was missing.

The extra overshoot is `CAM_EDGE_MAX − CAM_EDGE`, so the total beyond the map edge is at most `CFG.CAM_EDGE_MAX` (4 cells). In the very top-right corner (both limits reached) the hero's name may sit under the team chips. `phoneOccluders()` is used only by the edge arrows (its `ways` and `sides` are unused); the camera computes its own limits from `phoneTopBar()`, `minimapRect()`, `teamRect()`.

**Shadows.** On a touch device there is no shadow map. On a phone with one (`?phone=1` on a computer) `applyCamera` moves the sun with the look point and narrows the shadow camera to `shadowBox` (visible ground at heights 0…`CAM_SHADOW_H`, in light space, + `CAM_SHADOW_PAD`), snapped to shadow texels per axis (no shimmer);
it blends to the full-map box `SHADOW_FULL` as `zoom` → 1. Fog is unchanged. Camera shake is scaled by `camDist / cam.dFull`. `frame()` clamps `dt` to ≥ 0 (a negative first-frame dt shook the camera). See [Performance](look-art.md#performance).

**Vision cone shared.** `visionPoly(n, out)` (`src/core/vision.js`) = the Big One's wall-clipped view polygon in world px; `bigCalm()` = stun / noPush / blush. `updateCone` (3D) fills `coneBuf` with it every frame; `drawMinimap` draws the same-frame `coneBuf` (no second ray march).

### Mini-map

Shown only when `showMinimap()` = phone and `play` / `pause`. A non-fountain pond in a place with `deco.goal` (the Field's goals) is drawn in that colour, not as water.

`minimapRect()` is top-right, width `UW × CFG.MINIMAP_W` (0.18), 3:2, margin `CFG.MINIMAP_MARGIN`. Constants:

- `MINIMAP_BASE_ALPHA` 0.45 (base layer), `MINIMAP_BG_ALPHA` 0.12 (dark panel), `MINIMAP_UNDER_ALPHA` 0.2, `MINIMAP_UNDER_PAD` 12 UI px, `MINIMAP_FADE_TIME` 0.2 s.
- `MINIMAP_LOOK` (how it is drawn): `dark` mix for silhouettes, `zone` / `zoneLine` house tint and outline, `bush` / `tree` dot radii, `outline`, `dot` min radius 3, `dots` radius per kind, `rest` alpha of resting bots, `cone` / `coneCalm`, `ringW` the hero's white ring, `frame` / `frameW` / `frameShade` / `frameShadeW` camera frame, `border` / `borderW`, `radius`.
- Colours `MM_DARK`, `MM_WATER`, `MM_BUSH` are fixed (water is the same light blue in every world).

**`minimapBase(r)`** is an offscreen base layer **without ground or floor fills**: walls, cottages, arena / maze walls as dark silhouettes of their `THEMES[levelInfo.world]` colour (`mixHex(col, MM_DARK, MINIMAP_LOOK.dark)`), water / ponds `MM_WATER`, `safeZone` / `dangerZone` as a light tint + outline in `walls.home` / `walls.bighome` colour, trees, rocks and bushes as small dark dots.
It is cached by the key `levelInfo.world : lv : attempt : fallback : r.w : VIEW` (`mmDraws` counts redraws; restarting the same level redraws nothing).

**`drawMinimap(t)`** copies the mini-map from a canvas of its own (a little larger than the plate: the border reaches half its width outside). The canvas is painted at most `LOOK.MINIMAP_HZ` (12) times a second (of the visual clock and of the game's clock), and at once when its place, size, the screen scale, its opacity or the game (a new level) change; `__bb.minimap.paints` counts the paints. `mmState.markers` are filled by the paint (as fresh as the picture); the edge arrows are drawn every frame as before. A paint draws, everything × `mmAlpha`: panel at `MINIMAP_BG_ALPHA`, base at `MINIMAP_BASE_ALPHA`, cone (yellow `cone`, calm white `coneCalm`), then full-opacity dots with a thin `MM_DARK` outline (radius ≥ `MINIMAP_LOOK.dot`): stars, items, bots / downed (blinking) / the Big One / the hero;
the camera frame from `camRect()` (white line on a faint dark shade), the border. Every marker goes through `mark(kind, x, y, r)` into `mmState.markers` (reused objects, `mmCount` this frame; `r` = dot radius, 0 for `cone` / `view`); `mmState.alpha` = the alpha drawn.

**Fade rule.** `minimapUnder()` = the screen point (`toScreen`) of `camHero()` or `big` lies inside `minimapRect()` grown by `MINIMAP_UNDER_PAD`. **`updateMinimapFade(dt)`** is called from `frame()` right after `updateCamera(dt)` (not from `update`, so the tests' `step()` does not fade):
`mmAlpha` moves linearly towards `MINIMAP_UNDER_ALPHA` (someone under) or 1, the whole way in `MINIMAP_FADE_TIME`; it resets to 1 while the mini-map is not shown.

### Edge arrows

`drawEdgeArrows()` (play only) for the Big One and every downed Little One that is off screen or under `phoneOccluders()`. The arrow sits where the hero → target line meets the screen edge; if that spot is blocked (mini-map, `buttons`, `hudRects`, another arrow) it walks along the perimeter both ways to the nearest free spot. Results are in `edgeArrows` `{ kind, x, y, angle, r }`.

### Phone HUD

`drawHUD` → **`drawHUDPhone(t)`** (`ui/phone.js`). Its parts:

- the top bar: Big One name + hearts plate, timer plate, pause, fullscreen when `fullscreenShown()`;
- team chips in **`teamRect()`** under the mini-map, and under them the three little houses of the rests (`drawHouses` of `ui/houses.js`, called by `teamPlate`; `housesRect()` and `showRests()` of `ui/layout.js`; `LOOK.HOUSES`): `ui_house_rest` for each rest used, `ui_house_free` for each left (`CFG.REST_LIMIT`, `G.stats.playerRests`: the players' rests only), a code-drawn house without the pictures; shown in `play` and `pause`, never in a practice game; the computer HUD draws them under its chips the same way;
- the 💋 button bottom-right (`kissBtnRect`, `CFG.PHONE_KISS_BTN`; the 🩹 `kitButton` takes its place while `canUseKit`);
- the 👣 `tiptoeButton` left of it (`tiptoeBtnRect`, there even without 💋) with the mittens plate next to it;
- touch hint, rest bars, the `kitHint` plate (above the rest bars) and the one notice plate above those (`drawNotice`: the first-meeting tip `meetTip`, else `heardHint`) at the bottom left of those buttons;
- then the mini-map and the arrows.

A plate, a disc and a text that stays the same on most frames (Dad's name, the chips, the timer, the gloves count, the kiss badge, the houses' plate) are copied from pictures (`platePicture`, `discPicture`, `fitText` / `labelFit` with `STABLE`: [Pictures of the 2D layer](look-art.md#pictures-of-the-2d-layer)), so a still frame writes no letters and builds no path; the layout, `hudRects`, `noteText` and `noteOverflow` run every frame all the same. The pop texts (`+2` over a head included) are pictures of (text, size, colour) copied at their place and fade; the glow of a helped kid is one radial gradient of the session (`glow` in `ui/draw.js`).

Plates are recorded in `hudRects` `{ id, x, y, w, h }`. `phoneTopBar()` / `teamRect()` / `phoneOccluders()` are shared by the HUD, the camera and the arrows; the top-right corner they hide starts at `Math.min(mm.x, tr.x)` (the 5-chip plate is wider than the small mini-map) and ends at `cornerBottom()` (the chips, or the houses when they show), in `phoneOccluders` and in `followGoal`.

**Team chips**: `chipDiameter()` is at least 30 CSS px and wide enough for the widest possible label (me / bot chip / digits / z / !) at the smallest hint size × `CFG.PHONE_CHIP_FONT` 1.3 (room for wider fonts; a constant, not `TEXT_TEST_SCALE`, so the camera and the level banner keep their room while a test widens fonts); cached per language and UI size; used by `teamRect()`.

**Banner on a phone.** `heroScreenRect(l)` = the hero from the feet up to his name (`playerNameTag(l)`: the same name anchor, size and stroke `drawMarkers` draws, from `CFG.NAME_TAG`, plus `CFG.PHONE_BANNER.hero*`).

- The banner goes into the vertical half without the hero: the top band under `phoneTopBar()`, or the bottom band above the touch hint / rest / `kitHint` / `heardHint` / `meetTip` plates, scanning towards the middle in `PHONE_BANNER.scan` CSS px steps.
- It is centred in the widest free strip at that height, `LOOK.BTN.gap` from the mini-map, `hudRects`, buttons and the hero.
- The full text is tried before `levelIntroShort` ("Park · 1: Our drawing") at each height; if nothing fits, no banner is shown (`banner.place.spot` = null, no `bannerRect`).
- The spot is picked once (first drawn frame, `banner.place`) and only recomputed when the UI or canvas size changes. `bannerRect` = `{ x, y, w, h, text, size, short }`.
- `CFG.TEXT_TEST_SCALE` (default 1, tests only) multiplies the measured text width to simulate wider CI / iPhone fonts: the banner and every phone `pRows` / `pWrap` text (the shop cards).

### Phone screens

`drawOverlay` → **`drawOverlayPhone()`** (`ui/screens.js`) for home (`drawHome`, the same layout as desktop), story (`drawStory`), map / level card (`drawMap`, `drawLevelCard`), Character (`phoneShopBar` + `progressPage` / Items cards / `wardrobePhone` / `upgradeCardsPhone`), pause, win / lose. Helpers:
`pLabel` / `pText` / `pWrap` (text shrinks to fit but never below its `PHONE_TEXT` kind) and `phoneFrame`. Content shared with desktop: **`shopCards()`** (the four shop cards), **`endActions()`** (win buttons), `chipText`, `timerText`, `restText`.

**Phone shop (the Items tab)**: four cards in a row. The other tabs are in [Coins economy](core-systems.md#coins-economy) and Screens and menus below.

- Every text is measured first (`pRows`, widths × `CFG.TEXT_TEST_SCALE`; a word may wrap after a hyphen; `clipRows` caps rows and width with "…") and drawn after (`pDraw`). The Buy buttons sit on one line with "not enough coins" under them. With room left the picture grows (`CFG.PHONE_SHOP.picGrow`).
- When the texts do not fit, the layout gives way step by step, losing as little as possible:
  1. the picture shrinks to `picMin`;
  2. "you have" becomes a number badge beside the picture (`card-badge:<kind>`);
  3. the pack line becomes `packShort(n)` ("📦 ×3");
  4. the description loses lines from the end ("…"), then the name is cut down to one line;
  5. a final clip that always ends without overlap: the badge shrinks to the picture's height (≥ `badgeMin`), the pack text loses rows, and only then the picture goes below `picMin`.
- Steps 1–3 apply to all four cards together, 4–5 per card. `__bb.shopLayout` = `{ step (0…4), badge, short, picH, badgeR, packs }` of the last drawn frame. All numbers are in `CFG.PHONE_SHOP`.
- Card parts go into `hudRects` as `card-pic|card-name|card-desc|card-pack|card-have|card-badge|card-no:<kind>` (`card-pic` = the picture box, `picW` × `picBox` times its size); tests check they do not overlap.

No regex lookbehind anywhere in the game's code (Safari before iOS 16.4 cannot parse the module; `tests/smoke.spec.js` guards it).

### One player

`resetWorld(n)` forces `n = 1` on a phone, so `startGame(2)`, key `2` and the gamepad fall back to one player; the phone level card has one Play button (no "2 players"); gamepad button 3 does not randomize P2's outfit.

### Joystick

On a phone a touch in play that is not on a button starts a stick only if `x ≤ UW × CFG.STICK_ZONE`. `stickR()` = `CFG.PHONE_STICK_R` CSS px in UI px (desktop: `STICK_R` 55); the base follows the finger beyond `1.6 × stickR()`.

- A touch stick past its dead zone (15 % of `stickR()`) always gives a unit vector (full speed, running). Tiptoe on touch is only the 👣 toggle (`ui.tiptoe`; the core cuts the stick to `TIPTOE_MULT`). `stickMarks` have no `ring`.
- **Pointer stack**: `sticks` (a `Map` keyed by `pointerId`, in the order the fingers landed) keeps every finger a player has on the stick area. **`activeStick(player)`**
  (`devices.js`) is the newest one and the only one `deviceInput` reads and `drawSticks` draws: lifting an older finger changes nothing, lifting the newest falls back to the previous one (its base and knob were tracked all along), and lifting all stops the hero.
- The stack is capped at `LOOK.STICK_STACK_MAX` (5; the oldest is forgotten), and `pointercancel`, `lostpointercapture` and window `blur` drop fingers, so a lost `pointerup` cannot leave a ghost.
- A touch on a button (👣 💋 🩹 pause) is taken by the button and never enters the stack.

### Tests

`tests/phone.spec.js`: phone tests open `openGame(page, { query: "?phone=1" })` at 844×390 with `hasTouch` + `isMobile` (the sizes tests also use 667×375 and 932×430). The "desktop camera and layout are unchanged" test compares the camera and `toScreen` of fixed points with values captured on master.

## Screens and menus

### Modes

`MODES` (`state.js`, frozen) = `home`, `map`, `levelCard`, `story`, `shop`, `play`, `pause`, `win`, `lose`, `scene`, `lang`, `online`, `settings`, `grownups`. `MENU_MODES` is the menu ones (`inMenus()`): all but `play`, `pause`, `win`, `lose`. `onEndScreen()` is true on `win` and `lose`: the code that treats a level's end the same asks it (the Escape move, the HUD, the online result, the music). `__bb.mode` accepts only a value of `MODES`.

The game starts on `home`. Start order on the very first launch:

1. `tick()` first opens the language screen (`lang`, `ui/lang.js`: `openLangScreen`, `moveLangSel`, `chooseLang`; `langDue` = `langPending()` and not `window.__bbNoIntro`). Its choice (or Escape: English, in `goBack`) calls `answerLang()` and goes back to `home`.
2. Then the start comic (`scene`, `intro`) once the loading screen is gone (`introDue`).
3. Then the tutorial: the choice of how to learn, the lesson or the pictures, and the ready page (`tutorialDue`; see [Tutorial](#tutorial)).
4. Then the map.

The tutorial's screens are scenes (`tutorial_choose`, `tutorial_offer`, `tutorial_ready`; `tutorial_pics` = the 16 pictures, of the first launch and of How to play); the lesson is `play` / `pause` with `G.tutorialGame` set.

### Settings and the grown-ups screen

Mode `settings` (`ui/settings.js`; home gear `home:settings`, `KeyG`, `LOOK.PAD_SETTINGS`; back → `home`) is the one place for what a player sets: picture quality (Auto / High / Medium / Low, with the line "Now: …"), music, sounds, language, the Full game box (→ the child's `openFullCard`) and the For grown-ups box (→ the gate → mode `grownups`). Nothing on it asks the gate.

Mode `grownups` (`ui/grownups-screen.js`; back → `settings`) holds the grown-ups' tools: copy / paste the code, restore a copy, reset and undo, erase all, the version, the error log and the network panel switch. The gate is asked once on the way in; every action inside but Erase passes at once.

Both screens are **canvas**, drawn on one paper card with `ui/panel.js` (title row, boxes, headings) and the buttons of `ui/btnlayout.js`, moved by the ring of `ui/ring.js`, and both are in the layout audit.

What stays **DOM**, as cards (`ui/grownups.js`, id `grownups`) over the canvas screen, is what needs a selectable text area or a yes / no question: the code to copy and to paste, the list of copies, the error log, the reset and erase questions, the gate and the Full game section.
Their buttons are paper-looking CSS buttons at the role sizes (`index.html` `.bb-card.page button`); their way out carries `data-back`.

Back everywhere (Escape, pad B, the system Back): card → grown-ups → Settings → home (`goBack`, `cardCancel`).

### Transitions

Functions of `nav.js`, `level.js`, `payout.js`, `scenes.js`, `menus.js`, `flow.js` (and the screens' modules).

**Home.** The buttons come from **`homeActions()`** (`ui/home.js`): one list `{ id, text, color, act, keys, pad }` for both layouts and for the keyboard / gamepad (the first is the big one).

- Play → **`openMap()`** (`selectWorld(mapStartWorld())`, `mapSel = null`, `map`; Enter / Space, pad A / Start).
- Story → `openStory()` (chapter `began`, back → home; S, pad X).
- Character (id `home:shop`) → `openShop("home", "progress")`, the Progress tab (B, pad Y).
- Online (`home:online`; O, pad LB) → `openOnline`; it is there only when `serverChoice().url` is set (no server for this mode: no button, and its key and pad button do nothing).
- Each entry also has `icon` (the `21_icons_ui` picture drawn left of the text by `iconTab`) and `emoji` (used without pictures). A new home button is one more entry.

**Map.** ◀ Home / Esc / pad B → `home`. A tab → `tapWorldTab(w)` (`selectWorld`, or for a locked world `showToast(lockedText(w))`). A stop → **`chooseStop(n)`** (above `unlocked` → `showToast(lockedLevel(n − 1))`; else `cardLevel = n`, `levelCard`).

**Level card.**

- Play → **`playCard(players)`** = `level = cardLevel; startGame(players)` (`playWorld` → `createGame` → `loadLevel`, `showBanner`, `camSnap`).
- 📖 / S / pad Y → `openStory(G.world, "levelCard")`.
- ✕ / a tap outside `cardRect` / Esc / pad B → `closeCard()` (→ `map`).
- Keys: Enter / Space / 1 → one player, 2 → two; pad A / Start → one, X → two (a phone still plays one: `resetWorld`).

**Story.** `storyBackKey()` (◀, Esc, pad B): on the rules page → chapters, else `closeStory()` → `levelCard` (when `storyBack === "levelCard"`) or `home`. ←/→, Enter / Space (next), pad D-pad / shoulders / A, swipe → `storyStep(d)`; pad Y toggles the rules page.

**Shop.** OK / Enter / Space / Esc → `closeShop()` → `shopBack` (`"map"` after a win, with `ui.mapSel = null`; else `home`); a sticker shown big closes first. Esc / pad B on the friends page → `backToWardrobe()`.

**Pause, win, lose.**

- Pause: `resumeGame()`, **`toMap()`**, **`toHome()`** (both = `leaveLevel()` + `clearTutorial()` + `resetWorld(G.players)` (the showcase) + the mode; `toMap` also sets `mapSel = null`, so the ring is back on the bouncing next level; Q / pad B → map). `clearTutorial()` puts back the world and level the menus had before a tutorial, however it is left.
- Win: `nextLevel()` (after level 20 → `toMap()`; it never goes past `unlocked`: then the map), `toMap()`, `shopAfterWin()` (level + 1 clamped to `unlocked`, `resetWorld`, `openShop("map")`).
- Lose (the players' 3rd rest; the core's `result` with `win: false`): `applyGameEvent` pays it through `payLevel` (as leaving early) and `setMode("lose")`. The screen is `losePhone()` / `loseDesktop()` of `ui/win.js` (picked by `END_PHONE` / `END_DESK` of `ui/screens.js`): the title `L().lose(name)` (`loseTitle`: the boss's name on level 20, else the typed name of Dad), the picture `lose_scene` (`LOSE_ART`; two emoji without it), the line `loseSub`, the earned lines (`drawLoseCoins`: the reward lines, or `loseNoCoins`), and `endActions()`: **Try again** (`retryLevel`) and **Map**; online one button back to the room. `LOOK.LOSE_DESK`, `LOOK.LOSE_PHONE`, `LOOK.PAPER.loseBox` are its numbers. Keys: the `lose` entry of `ACTIONS` in `input.js` (Enter / Space / pad A / Start = Try again, Q / pad B = the map; Escape = the map through `goBack`). The music is the level's track (as on the win screen); the `lose` jingle already played in the beat.
- **End screens' guard.** For `LOOK.WIN_KEY_GUARD_MS` after the win or lose screen opens, its keys, pad buttons and taps do nothing (one predicate, `endOpen` of `input.js`; online end screens too).
- **A tap while a field is open** (`tapAway` of `input.js`) closes it and keeps what was typed (a name is saved, a full room code joins); on a button of the room's code screen the field closes without joining and the button acts. Back from the code screen closes the field too.

### State

All reset by **`resetMenus()`** (`tests/helpers.js` `resetGame()` calls it; an open name input is closed without saving):

- `shopTab` (`items`), `wardrobePage` (`looks` | `friends`), `newItems` (empty: the wardrobe's card is closed), `shopBack` (`home`);
- `mapSel` (`{ world, n }`, the ringed stop for keys / pad; `null` = the next level), `cardLevel` (1);
- `toast` (`{ text, t }`, `MENU_LOOK.map.toastTime` s, counted down in `frame()`, cleared by `selectWorld` and by `drawUI` outside the map);
- `mapSwipe` (the pointer pressed on the map or a story chapter), `storyCh` (0), `storyBack` (`home` | `levelCard`), `storyPage` (`chapters` | `rules`).

The Music and Sounds switches (`ui.music` / `ui.sfx`) are not reset: they are a device's setting, kept in the save.

### Character screen tabs

The Character screen (`shopTab`) has the tabs `progress`, `album`, `items`, `wardrobe`, `upgrades` (`SHOP_TABS` in `menus.js`; `ROW_TABS` = the same without the album, the tabs of the top row). The shop's tab bar and top bar are in `ui/character/tabs.js` (`shopTabs`, `phoneShopBar`); the buy flow is in [Coins economy](core-systems.md#coins-economy).

### Map logic

- `worldComplete(w)` = all 20 `won`; `nextStop(w)` = the first unlocked level not won (0 = none).
- **`mapStartWorld()`** = `progress.lastWorld` if `isOpen` (else `WORLDS[0]`); if that world is complete, the first open world with a level not won.
- `mapSelN()` = `mapSel.n` in this world, else `nextStop()` or 20; `moveMapSel(d)` clamps 1…20 (locked stops can be ringed; Enter on one shows the toast).

### Menu frame

**`menuFrame(box = MENU_LOOK.frame, card = true)`** (`ui/menu.js`) is the desktop menu card (`frame`: 880 × 590 at y 26, `padX` / `padY` inside, gap `g`, button height `B`; the home screen passes its own `MENU_LOOK.home` box) → `{ X0, X1, Y0, Y1, g, B, x, y, w, h }`; `card = false` returns the numbers without drawing. On a phone it returns `phoneFrame(card)`. Used by the map, story, shop and home.

### Map layout

- **`mapGeom()`** → `{ X0, X1, Y0, g, B, tabH, backW, backText, coinsW, titleH, stop, page }` (desktop: inside `menuFrame(undefined, false)`, tabs `tabH` high; phone: `phoneFrame(false)`, tabs `PHONE_BTN_MIN` high, back button "◀" only).
- **`stopRects(G)`** → 20 rects `{ n, x, y, w, h, cx, cy, boss }`: `MENU_LOOK.map.cols` (5) per row, odd rows right to left (serpentine), `ceil(20 / cols)` rows sharing the page height under the title row, each centre raised by half the star row (`starRow × stop`). The boss (the last level) is `boss` (1.22) × the stop size (`stop` 62 UI px desktop, `phoneStop` 46 CSS px phone).

**Map background cache.** **`drawMapPage(w, G, rects)`** paints the page once into an offscreen canvas `mapBgCache = { key, cv }` (key = world, page rect, `VIEW`, stop size, number of stops, `cols`; a resize or another world repaints) and blits it every frame; `drawUI` drops the cache outside `map` / `levelCard`. `paintMapPage(g, w, pw, ph, pts, unit)` draws:

- the ground `THEMES[w].g1`, one pattern per world (Field stripes + chalk lines, City street, Beach sea, else `g2` patches);
- `doodles` × `mapDoodle` (trees, balls, houses, the school, palms, snowflakes in theme colours) at `doodleAlpha`, placed by `mulberry32(WORLD_SEED[w])` (never the gameplay `rng`);
- then the dashed path through the stop centres (curves at the row ends).

**`drawMap(t)`**: button `back:home`, `coinPlate`, tabs `maptab:<w>` (`WORLD_ICONS[w]` on `THEMES[w].g1`; locked → "🔒" on `closed`; the selected one in a `ring` frame), the page, the title pill (`hudRects` `map:title`: icon, name, `worldStars`) with the done stamp `map:done` (or the toast pill `toast` instead), and the stops.

**`drawStop(q, info, t)`** is `paintStop` of `ui/stop.js`: open / `next` yellow / `closed` grey; the next one bounces `|sin(t × bounceSpeed)| × bounce` CSS px (only the drawing, the button stays put); the ring on the selected stop; the boss badge with `L().boss`; the number; 🔒 or 0–3 stars; button `stop:<n>`.

`mapState = { world, sel, done, tabs: [{ world, locked, selected, x, y, w, h }], stops: [{ n, stars, locked, next, boss, sel, badge, x, y, w, h, area }], page: { x, y, w, h }, keep: { kids, dad } | null }` → `__bb.mapInfo`. `area` is the rectangle of all the stop draws, `keep` the two house rectangles on the page; a test checks that no `area` meets a `keep` in any world, on desktop and 667×375.

### Level card

**`drawLevelCard()`** is drawn after `drawMap` with `buttons` and `hudRects` cleared (the map under the card cannot be tapped). Parts: dim backdrop; card `cardW` 480 UI px / `phoneCardW` 420 CSS px wide, height from the text; title `world · Level n` (`card:title`); `types[type]` (`card:type`);
`typeLines[type]` or `bossLine` on level 20 (`card:line`, up to 3 rows); the best stars. Buttons: `card:close`, `card:story` (📖), desktop `card:1` / `card:2` (`onePlayer` / `twoPlayers`), phone `card:play`. `cardInfo = { world, n, title, type, line, stars }` → `__bb.levelCard`; `cardRect` is for the tap-outside check.

### Story

**`STORY`** (`src/story.js`; content, not code): 8 chapters `{ id, image, text: { en, es, pt, ru } }` in order `began`, `park`, `field`, `city`, `school`, `beach`, `winter`, `ended` (world chapters use the world name as `id`). It is a module, not a fetched file: a `file://` page cannot fetch one (hard rule 1).
**`chapterOpen(c)`** (`scenes.js`): `began` always; a world when `isOpen`; `ended` when `progress.worlds.school.won[20]`. `tests/i18n.spec.js` checks every text in every language (`LANGS`).

**Story images** (`storyInfo.load` = `storyLoad(c)`: `none` | `loading` | `ok` | `bad`): a chapter shows its comic from `assets/` (`STORY_ART`); a chapter's own `image` path wins and loads through the art loader (`artFile`); no picture or a broken one → `storyPlaceholder` (a paper frame and "Comic coming soon"), never an exception. `storyInfo.art` = `image` | `placeholder` | `locked`.

**`drawStory()`** (`ui/story.js`): top row `back:story` ("◀ Home" or "◀ Level n"; phone "◀"), the title (`story:title`: `chapterTitle(c)`, "🔒 " when locked, or "❓ How to play"), the toggle `story:rules` / `story:chapters`.

- **Chapters page.** The text is measured first: **`sideFit`** shrinks the font from `storyPx(phoneText)` to `storyMin(14)`, then the picture box from `MENU_LOOK.story.pic` of the width (capped by `mh × 1.4`) in `CFG.STORY_PIC.step` steps down to `STORY_PIC.min`; the picture gets the rest.
  Drawn: the picture box with the image scaled to fit or `storyPlaceholder(r, locked)` (paper `story.paper`, pencil doodle `story.pencil` of the Big One and two Little Ones hugging him, and `comicSoon` in `hudRects` `story:soon`; locked → a big 🔒);
  the text on the right (`story:text`, or `story:locked` = `lockedBonus` / `endedLocked`); bottom `story:prev` / `story:next` and the chapter dots `story:dots`.
- **Rules page.** The `L().rules(CFG.DOWN_TIME)` rows with `RULE_ICONS[i]` (`rules:<i>`; `tests/i18n.spec.js` checks one icon per rule line, so a new rule adds its icon) and the controls (`controls:0`, `controls:1`; phone `controls:touch`). See also [Tutorial](#tutorial), "Rules page".

`storyInfo = { chapter, index, locked, page, title, text, art: "image" | "placeholder" | "locked" | null, load, pic, bubbles, picBox, fit }` → `__bb.storyInfo`. `picBox` = the drawn picture with its frame, or the placeholder box; `fit` = the whole text fits its box; `picShare` = the picture box's share of the content width.

### Home

**`drawHome()`** (`ui/home.js`, desktop and phone):

- The menu page `menu_bg` is drawn "cover" over the whole screen (desktop 3:2 crops ~8 % per side, a 16:9 phone sees it all, so the doodles on both sides show). Without the picture: the paper card `menuFrame(MENU_LOOK.home)` / `phoneFrame(true)`.
- `homeCorners` places the corner buttons: `homeIcons` in the top right corner (`home:lang`, `home:music`, `home:sound`, `home:settings`, left to right) and, **only in the Android app** (`isNative()` of `native.js`), `homeExit` in the top left corner: the button `home:exit` "🚪 Exit" (`I18N.exit`, role `small`, width `exitW`). It calls `ui.homeBack`, so it opens the same "Leave the game?" card as Escape, pad B and the system Back (`back.js`); the web and the PWA have no such button. It has no key of its own.
- The logo (`home:title`) and the `homeActions()` buttons in one centred column, at most `col` (0.4) of the width (desktop `colW` 320 UI px, phone `colMax` CSS px): `home:play` (`playH`), `home:story`, `home:shop` (Character; `subH`), and `home:online` when there is a server. Too little height → the logo shrinks first (down to `logoMin`), then the buttons (never below 44 CSS px).
- Nothing else is on the home screen (the Progress page shows the progress).

**`homeInfo`** (drawn; `__bb.homeInfo`) = `{ bg: { x, w } (the visible share of menu_bg's width) | null, col: { x, w }, paper: [paper button per action], colors }`.

### Character: Progress page

`progressPage()` (`ui/character/progress.js`; read-only). **`progressGeom()`** (`ui/layout.js`) gives three columns under the tabs (desktop from `MENU_LOOK.tabRow` + the button gap to `MENU_LOOK.progress.bottom`, phone under `phoneShopBar`):

- **Left**: the 3D look of player 1 in a cleared window (`preview`; `skinPanels()` returns it on this tab and `render3D` renders it like the Wardrobe's) and `nameFor("p1")` (`progress:name`).
- **Middle**: `progress:stars` (`mainStars()` / 240) and `progress:worlds` (`worldsDone`), then one row per world (`WORLDS`): `progress:icon:<w>`, desktop `progress:name:<w>`, `progress:stars:<w>` (n/60), `progress:levels:<w>` ("🏁 n/20", `worldWins`), `progress:done:<w>` (`stamp_done`, all 20 won) or `progress:lock:<w>`
  (`padlock`, any locked world). Under the rows: `progress:lockText` (`lockedText` of the first main world whose `worldOpen` has `needs`) and `progress:lockNote` (`lockedBonus`, while a bonus world is locked).
- **Right**: `progress:bag` + `progress:bag:<kind>` (item picture + ×n), `progress:upgrades` + `progress:upg:<k>` (picture + n/3), `progress:wardrobe` + `progress:clothes` (`clothes(n, m)` from **`clothesCount()`**: hats, jackets, pants, Big One looks; free = owned).

Rows shrink to fit (never below the smallest text). There is no reset here (it is on the grown-ups screen). **`progressInfo`** (drawn) = `{ name, stars, starsMax, worldsDone, worlds: [{ world, open, stars, max, levels, done, reason }], bag, upgrades, clothes: [n, m], preview }`.

### Character: Wardrobe tab

`wardrobeDesktop()` / `wardrobePhone(f)` (`ui/character/wardrobe.js`). `wardrobePage === "looks"`: columns `p1`, `p2`, `big` on desktop (`SKIN_KEYS`, previews from `skinPanels()`), `p1` + `big` on a phone (`phoneSkinCols`), rows from `lookRows(key)` with `cycleButtons`
(ids `cycle:<key>:<slot>:±1`), `nameLabel`s, `lookBuy` / `previewNote`. `"friends"`: the four bot names. See [Coins economy](core-systems.md#coins-economy) for the buy flow and the shop's top bar.

**New accessories.** `openedWardrobe()` (`rewards.js`, called by `menus.js` `setShopTab` / `openShop` when the Wardrobe tab opens) takes `rewardsSince(progress, seenAt("wardrobeAt"), entitlement())` (the core, the newest first; what this device cannot wear is no news) into `ui.newItems` (`{ slot, idx, at }`) and marks `wardrobeAt` seen at once, so the red dot (`rewardDot`) goes out and the same items never come again. While `ui.newItems` holds any, the "New in the wardrobe!" card is open: `wardrobeCard()` of `ui/screens.js` (last of the shop screen, on a computer and on a phone, through `overCard`) calls `drawNewItemsCard` (`ui/new-items.js`), a `dialogCard` over the dimmed Wardrobe built like the "New here!" card (`ui/tip.js`): `dialogGeom` gives `bodyMax` (the height the screen leaves a body) and `cardH(bodyH)` (the card round it). One row per item, the newest first, at most `LOOK.NEW_ITEMS_LOOK.max` (`row` = its height in title rows, `pic`, `name` / `owner` and the phone sizes; the row shrinks to the room): the item's picture (`drawExtraPicture`), its name and whose it is (`L().rewardFor.kid|dad`); the rest is the line `L().rewardMore(k)`. Buttons (`rowButtons`, role `main`): `new-items:try` = `tryNewItems()` (puts the newest on with `wearExtra`, the same call as the album's "Try it on", and closes the card) and `new-items:ok` = `closeNewItems()` (empties `ui.newItems`, `screenChanged()`; nothing worn changes); other `hudRects` ids: `new-items:close|title|pic:<i>|name:<i>|owner:<i>|more`. The same close is the ✕, `closeShop()` (Back, Escape, pad B close the card first) and a tap beside the card (`cardBack()` of `input.js`). `inputMode()` answers `newItems` while the card is open: Enter / A / Start / B close it, `T` / X try it on, nothing else acts. `ui.newItems` is emptied by `setShopTab`, `openShop` and `resetShopAndMap`. An album "Try it on" wears its own item first and then opens the tab.

### `CFG.MENU_LOOK`

Every colour and size of the menu code is in one object (`look.js`; desktop UI px, phone CSS px; a test forbids a key twice). Groups:

- **Colours**: `card`, `cardLine`, `title`, `pill`, `pillLine`, `ink`, `locked`, `lockedInk`, `play` (green), `storyBtn` (the Story / 📖 buttons; pink), `shop`, `icon`, `back`, `nav`, `ok`, `alt` (2 players), `tabOn` / `tabOff`, `type`, `dim`, `panel`, `friends` / `friendsTitle`, `dice`, `reset` / `armed`, `note`, `lockNote`, `soft`, `bigInk`.
- **`frame`**: the desktop menu card (see `menuFrame`); `edge` / `coinsW`: the Character tab row runs from `edge` at the left to the coin plate of width `coinsW` at the right edge.
- **`home`** (desktop home: the fallback card, logo-less title size, column share / width, margins, gaps, button heights and sizes, corner icons, `exitW` the app's exit button) and `phoneHome` (the same in CSS px).
- **`progress`** (the Progress page: desktop top / bottom, column widths and shares, row heights, text sizes; `phone` the same in CSS px) and `wardrobe` (`preview` phone preview box, desktop `colBottom`, `rowY`, `rowH`).
- **`map`**: `cols`, `stop`, `phoneStop`, `boss`, `starRow`, `tabH`, `backW`
  (the least: the back button grows to its words, `btnWide`), `coinsW`, `phoneCoins`, `titleH`, `phoneTitleH`, `bounce`, `bounceSpeed`, `swipe`, `toastTime`, path `dotW` / `dash` / `dashGap` / `path`, `pageR`, `ringPad` / `ringW`, `badgeMin`,
  stop colours `open` / `next` / `closed` / `ring` / `badge` / `badgeInk`, `done` / `doneBg`, `toastBg` / `toastInk`, `doodles`, `doodleAlpha`, `doodleSize` / `doodleGrow`, card `cardW`, `phoneCardW`, `cardR`, `cardStar`, `cardBtn`, doodle colours `doodle { trunk, ball, window, flag, palm, leaf,
  snow, road }`.
- **`story`**: `pic`, `text`, `phoneText`, `rule`, `phoneRule`, `dot`, `paper`, `pencil`, `heart`, `backW`, `rulesBtnMax`, `icon`.

### Gamepad on the menus

`CFG.PAD_PREV_WORLD` (4, LB / L1) and `CFG.PAD_NEXT_WORLD` (5, RB / R1) switch worlds on the map and chapters on the story screen (with D-pad left / right); `padEdge()` reads them from `CFG` on every poll.

### Swipe

`pointerdown` on the map or a story chapter stores `mapSwipe` and takes pointer capture, so a release outside the canvas still ends the swipe.

## How a screen is built

One order for every 2D screen, so that a new screen looks and behaves like the old ones and the layout audit can check it.

### 1. State

What the screen shows comes from the game's state (`ui`, `progress`, the lobby, `G`); the drawing function reads it and decides nothing about the rules.

### 2. Card

A card (the paper of a menu frame, the level and tip cards, the pause / win cards, the friend's "next level started" card) is made by `drawCard` (`ui/paper.js`), which draws it, records it in `ui.cards` and returns its **content box**: the paper minus `LOOK.CARD.border` minus `pad` / `phonePad`
(`cardBox` / `cardInset()` of `ui/layout.js`; the menu frames `menuFrameGeom` / `phoneFrameGeom` and the dialog shell `dialogCard` of `ui/menu.js` are built on it).

- Rows, texts and buttons are laid out only inside that box; a screen never computes its own inset.
- A screen made of boxes on one card (Settings, the grown-ups screen) takes its title row, boxes and headings from `ui/panel.js` (`LOOK.PANEL`), not a copy.
- A card drawn over another screen empties `ui.buttons`, `ui.hudRects`, `ui.cards` and `ui.textOverflows` first (`overCard` in `ui/screens.js`).

### 3. Rows and roles

Every button has a **role**, and a screen names the role, never a number:

- `main`: the one big call to action (Play, Next level, Start); also the large-choice size (the language screen's four buttons, the map's world-tab fallback glyph).
- `normal`: everything else.
- `small`: the ◀ ▶ − + ✕ 🎲 chips and the language chip.
- `homePlay` / `homeSub`: the home column.

`LOOK.BTN.text[role]` has one phone value (CSS px) and one desktop value (UI px) each; `roleSize(role)` is the label size, the same on every screen of a platform; a button records `b.role`.

A row of buttons is stated as items `{ text, color, act, id, role?, pref?, min?, rest?, alt?, icon?, extra?, main? }` (an item with no text is a spacer; `main` is the one Enter / A presses, not the role). `layoutRow` / `rowButtons` (`ui/btnlayout.js`) decide the widths and places from `LOOK.BTN` (one `padX` at both ends of a label, measured from the paper you see; one `gap`).

**A label never shrinks, is never cut with "…" and is never on two lines.** When a row does not fit, in this order:

1. the free room is handed out (`pref`, `rest`);
2. two rows (not with `oneRow`);
3. a button with an icon goes icon-only;
4. squeezed into the box with a `noteMisfit`, and the whole screen steps every role down together (the safety net, below).

A row that has free room beside it gives it to the button whose words need it: `btnWide(w, text, role, h)` is a button at least `w` wide or as wide as its label needs. One button alone is `fitButton(…, role)`.

**A label that does not fit its role size is rewritten shorter in `src/i18n.js`** (same meaning, the language's register), never made smaller. If the box is too small for every language, the box is what changes (its row has free room: the scene's Next / Skip, the map's and story's back buttons, Update now, the shop's tabs).

**The width of a label** is its ink: `labelInk(text, size)` (`ui/text.js`) = the text (`LOOK.TEXT_TEST_SCALE` applies) plus the outline `label()` draws (`labelStroke`); the layout and the audit both use it.

**The paper you see.** A paper button's picture has a transparent margin and tape. `insetOf`
(`src/client/inset.js`, run by `artInset` on the canvas pixels and by `scripts/scan-insets.js` on the files, pinned in `tests/fixtures/button-insets.json`) finds where the paint really starts (the first column / row at which `LOOK.PAPER.insetCover` of the middle third is opaque).
`art9Visible` gives the visible box, `b.vis` records it, `paperGap(h)` is the margin both sides pay, and the label is centred in `b.vis`.

**The safety net.** `drawUI` draws every screen but the game (the menus, pause, win, the friend's next-level card) through `layoutPass` (`ui/btnlayout.js`; the screen under the "turn the phone" notice is not drawn at all).

- If something did not fit at the role sizes, the screen is drawn again with every role stepped down together (`LOOK.BTN.step`, 0.5 in the platform's unit, a step; the fewest steps that fit, found by bisection; never below the readable floor `btnMin`).
- The result is remembered per screen, size and language: the next frame draws at the remembered steps and one below (two passes; one when nothing stepped) and searches again only when that no longer holds.
- `__bb.layoutShrunk` is `{ screen, steps, culprits: [{ text, over }] }` (null when nothing stepped; `culprits` = what did not fit at the role sizes, px too wide). It exists for screens the audit does not draw (a 568 px phone); the audit fails on it at every checked size.

### 4. Draw

The paint layer (`ui/draw.js`: `addButton`, `regButton`, `label`) only draws what was decided; screens call `fitButton` / `rowButtons`, not `addButton`.

- A button that is a painted icon with no label (the HUD's pause, the home corner icons, a stop of the host's map) is `regButton` (or `iconOnlyButton` / `iconTab` / `homeButton` for a paper one): it records its rectangle and text width the same way.
- Text that is not a button is fitted by `ui/text.js` (`fitText`, `noteRows`, `rowsAt`, `nameFit`). One fitted line is drawn and recorded by `lineAt` / `lineRect`; one word wrap is `wordRows`, one shrink is `shrinkFit`.
- A picture with a code-drawn fallback is `art()` / `drawArtFit` (`ui/artdraw.js`): one way, no flash. Also `emojiAt` / `artOr` (an emoji or a picture), `itemPicture` (an item's picture or its code-drawn fallback), `paperPicture` (every picture in a paper frame), `iconGroup` (a picture beside a label), `coverSrc` (a cover crop), and `px()` = `PHONE ? cpx(n) : n` for the phone / computer size rule.
- A kid's hero in a slot is drawn in `heroBox` (`ui/online-slots.js`): the flat figure and the 3D picture cover the same box.
- **Note rows.** `noteRows` wraps normally and breaks a word at its hyphen only when the word alone is wider than the row; a word still too wide, or rows more than the box holds (`noteUnfit`), is a misfit recorded in `textOverflows` (the layout audit's `fits: true` line option fails on every one; "book (full)" and the Wardrobe's card screens have it).

### 5. Audit

Every screen and sub-state is one line in `tests/audit-screens.js` (`SCREENS` of `screensOf`, `onlineStates`, `onlineRun`; the audit `tests/layout-audit.spec.js` and `npm run shots` both draw that list), with the mode it must be in and a button it must have.
In four languages and five sizes (640×360, 667×375 also at pixel ratio 2, 844×390 at pixel ratio 3 — an iPhone — 1280×720, 1920×1080) it checks:

- each button's label padding on each side (from `b.vis`, `padX × 0.9`);
- that the label has no "…" and is on one line, and that its size is its role's (`LOOK.BTN.text`, ±0.25 px);
- that `__bb.layoutShrunk` is null (else it lists the culprits: the texts to shorten);
- the content box of the card that holds the button, overlaps, and the label floor;
- a screen line's own `fits: true` option fails on every text in `textOverflows`. The Wardrobe's card screens (`wardrobeNew` in `audit-screens.js`: one item, a Dad's item first, four items with "+1 more"; each fails when the card's `new-items:ok` button is not drawn) use it.

`tests/btnlayout.spec.js` covers the row layout and the safety net and greps that no screen measures a label for a button. The grown-ups screen and Settings are canvas and in the audit; the DOM cards over the grown-ups screen (the code, the copies, the log, the questions) and the network panel's Copy are outside `btnlayout.js` and the audit (`tests/grownups.spec.js`, the network panel's tests).

## Tutorial

### Step machine

State, steps and pages are in `tutorial-data.js`, the flow in `tutorial.js`.

- `TUTORIAL_STEPS = ["choose", "pics", "offer", LESSON_STEP, "ready"]` (`LESSON_STEP = "game1"`) is the first launch and `openFirstTutorial()`: the choice of how to learn comes first. `goToStep(step)` is the one way to a step of the pass (also `openTutorial`).
- Play (and the offer's Yes) is `learnByPlaying()` → the lesson; Read is `tutorialNext()` → the pictures; Later is `skipLesson()` → "You're ready!".
- `PRACTICE_STEPS = [LESSON_STEP]` is How to play's Practice.
- State **`tutorial`** = `{ i, back: "map" | "story", keep: { world, level, players }, steps, track }` or null. `lessonDue` says the next local game is built as the lesson (`createGame({ practice })`); **`G.tutorialGame`** = 0 | 1.

`openTutorial(back, from?, steps = TUTORIAL_STEPS, track)` → `tutorialShow()`:

- The lesson step is `restartTutorialGame()` (Park 1 keys, `startGame(1)`, then `rewardDue = false` and no banner).
- Every other step opens the scene `tutorial_<step>` (`TUTORIAL_SCENES`; `openScene(id, then, { mark: false, skip, back })`: `skip` makes Skip run its own function). `sceneOptions(step)`: the pictures have Back, and leaving them (Back on the first page, Escape, pad B) returns to the choice; leaving the offer is Later (`skipLesson`); Skip on the choice and the ready page ends the learning.
- The choice and the offer are questions (`ASK_SCENES` of `story.js`, `asking()`): `drawScene` → `drawAsk` (`ui/story.js`) draws a title over two `homeButton`s of one size (`ask:play` / `ask:read`, `ask:yes` / `ask:later`, `ask:skip` on the choice; `LOOK.MENU_LOOK.ask`), with a ring (`askKey`, `askPad`) that is shown from the start when the last input was keys or a pad (`resetAskRing`), and the pictures that may follow asked ahead (`ASK_NEXT` of `screen-art.js`). A tap beside the buttons does nothing (`sceneTap`).

Moving on:

- `tutorialNext()`: the next step (after the page, and on the lesson's `practiceWin` instead of the win screen).
- `tutorialSkip()` (page Skip / Escape / pad B, the pause action, the corner button `tutorial:skip`, Q and pad B in the lesson's pause) and the end both go to `tutorialEnd()`: `seen.tutorial`, the menu's world / level / players back, then `openMap()` or the Story's rules page.
- `restartTutorialGame()` is also the pause's Try again (the lesson from step 1); Resume = `resumeGame`. `resetMenus()` clears it all (tests: `resetGame`).
- After a practice win the lesson's world stays loaded behind the ready page (`levelInfo.type` `"tutorial"`) until the next `resetWorld`.
- Guards: `giveReward`, `leaveLevel` and `addCoins` do nothing while `G.tutorialGame` is set.

Numbers: `CFG.TUTORIAL` (gameplay: hearts, rates, stock, timings), `CFG.TUTORIAL_LOOK` (the map layout, the target places, the pages' fallbacks), both in `src/core/config.js`; `LOOK.LESSON_LOOK` (the target and the control cue).

### First launch

`tutorialDue = firstTutorial(progress) && !window.__bbNoTutorial` (computed at start). `firstTutorial(p)` (pure) = intro and tutorial not seen and no won level. `frame()` opens the intro with `then = openFirstTutorial`, so the choice follows the comic. Tests skip it like the intro: the helpers' init script sets `window.__bbNoTutorial` unless `openGame(page, { tutorial: true })`.

**Resume.** The first-launch pass is tracked (`tutorial.track`); `notePending` writes `seen.tutorialPending = "game1"` at every step before `ready` (whichever way the learning goes) and removes it at the `ready` page. `resumeDue` (`main.js`, `resume.js`) then opens the "Shall we finish learning how to play?" card once on a later launch: Yes → `resumeTutorial` (the whole pass from the choice, untracked); Later / Escape / pad B → cleared. See [Save data](saves.md#save-data).

### Pages

`tutorialPages(sheet)` (`"pics"` gives all sixteen of a, b, c, d) → the four `CFG.MENU_LOOK.scene.panels` crops of `tutorial_<sheet>` with `L().tut.<sheet>` captions (`tut.a(key)`: the A4 hint by device, `tiptoeKey` / `tiptoeTouch`) and `fallback` = `CFG.TUTORIAL_LOOK.pages[sheet][i]`. `"ready"` is one page, `story_win`.

Without the picture `drawTutorialFallback(rect, [figure, ...icons])` draws a paper page: a crop of `story_start` / `story_win` (`TUTORIAL_LOOK.figures`; else the pencil figures of `storyPlaceholder(r, false, false)`) and the icons. `sceneInfo.art = "fallback"`, `sceneInfo.pieces` = what was drawn. `tutorialArtNames()` feeds `artTableNames()`.

### The lesson

`G.tutorialGame` guards keep the real levels untouched. The rules are in the core (`src/core/practice.js`, the map in `src/core/practice-map.js`).

- `resetWorld` builds `applyTutorialMap()`: hand-made, no randomness. `placeSmallHome`, `bigHouse` in the meadow's bottom-right corner, a `hedge` along `tutorialMapRect()` (`CFG.TUTORIAL.mapArea` of the 30 × 20 grid → 21 × 14), bushes / trees / rock / pond from `TUTORIAL_LOOK`, trees beyond; `reachable = connectivity().seen`; `levelInfo.type = "tutorial"` (part of `mapKey()` so the 3D map is rebuilt). One player + `TUTORIAL.bots` bots, Dad's hearts `TUTORIAL.hearts`, no boss.
- **`G.tut`** = `{ step 1…7, t, from, face, heard, fell, target, done, bothDown }` (`tutorialSetup()`); `tutorialInv` is the lesson's own stock (`TUTORIAL.kisses` / `kits`); the usual kit and heard hints are off.
- **The step table** (`STEPS`): each row says `pose` (Dad stands), `hears`, `pushes`, `alert` (he never mishears), `botHugs`, `items` (`any` / `none` / `banana`), `enter`, `late`, `refill`, `target`, `done`. The other core modules ask it through `dadPose`, `dadMayPush`, `dadHears`, `hearChance`, `botMayHug`, `botBaits`, `itemRule`, `heartFloor`; none of them reads a step number. A standing Dad is `lessonStand` (`big.js`).
- Rule overrides in every step: `bigSpeeds()` = Park 1's × `speedMult`; `pushRecover()` × `pushCooldownMult`; `updateDowned` keeps no timer and never sends anyone home; `randomFreePoint` / `spawnItem` stay on `reachable` cells; `updateStars` nothing.
- **`updateTutorial(dt)`** (in `update` after `updateDowned`): both down for `bothDownStand` s → both stand at their spawns; a step ends when its `done()` holds, or (1–6) after `stepMax` s. A new step emits `hint { kind: "practice", step, done }`; with `done`, `fx.js` `cheerStep` shows "Super!" with a burst and a sound.
- The words: `tutorialHintText()` (`L().tut.steps`) / `tutorialHintOn()`; drawn by **`hintPlate(id, text, { x, bottom, w, size, min, pad, picture })`** (`ui/hud.js`; the plate of the heard hint and the first-meeting tip too; `tutorialHintRect`). The touch swipe line is off (`swipeNoteOn`). HUD: `timerText()` → `tut.practice`; the corner Skip (desktop: right of the buttons; phone: a square ⏭ in the button row).
- **Target and control cue** (`ui/lesson.js`): `drawLessonTarget` (before the HUD) draws the pulsing ring and the bouncing arrow at `G.tut.target`; `drawLessonCue` (after the HUD) adds an edge arrow when the target is not seen (`drawEdgeArrows`, kind `lesson`) and the cue of `ui.device` (`touch` / `keys` / `pad`; `input.js` `noteDevice`, a mouse says nothing): a finger at the stick zone or the 👣 / 💋 button, key caps, or the pad's stick / button. The cue of a step is `LOOK.LESSON_LOOK.steps[step - 1].cue` and hides while the kid does it. `ui.lessonMarks` records the frame.

### Rules page

`drawRulesPage` (`ui/story.js`): rules with art icons (`RULE_ICONS` → sprites, ~`MENU_LOOK.story.rules.icon` × the text) on the left, the `tutorial_a` sheet in a paper frame on the right, the controls under the rules (phone: under the picture, touch line only). The rules and controls shrink together (not below the hint size) to fit (`MENU_LOOK.story.rules`).

Bottom row, on the right, both drawn with `homeButton`:

- **Pictures**: `openPictures()` = `openScene("tutorial_pics", backToRules, { mark: false, skip: backToRules, back: true })`, the 16 pages A1…D4, `tutorialPages("pics")`; key V, pad X.
- **Practice**: `openPractice()` = `openTutorial("story", null, PRACTICE_STEPS)`; Enter / Space / pad A.

## First-meeting tips

`tips.js`: a small plate with a picture and a few words (`I18N` `tips`) the first time a player of this device (`myHeroes()`: online, the kid's own) meets a thing. The game does not stop.

- **Table** (`TIPS`, in this order when several are due): `mittens` (a player has a glove on), `boots`, `cloak`, `shield` (the effect runs), `find` (the level's hidden sticker is shown, `progress.finds` is empty, a player who can take it is within `TIP_LOOK.near` cells; once up, within `TIP_LOOK.leave`).
- **State** `ui.meetTip` = `{ id, value, t }` (`clearView` clears it with every new game). `tipsTick(dt)` (from `hintTick`, `play` only, so a pause holds its time) picks one and ages it: at `TIP_LOOK.read` s it sets `progress.seen.tip_<id>` and saves, at `TIP_LOOK.time` s the plate goes.
- A tip waits while a "Dad heard you" plate runs; while a tip is up, that timer holds. The `kitHint` plate and "Found it!" (`busy()`) drop a running tip, and so does the end of its reason (its `due` is asked every step); cut before `read` it comes at the next meeting. While a tip is up the touch drag line is off (`swipeNoteOn`). No tip in the lesson (`G.tutorialGame`) or with `window.__bbNoTips`.
- **Drawing:** `drawNotice(box, pic)` (`ui/hud.js`) draws the one plate of this place on desktop and phone (`noticeOn()`); `drawTipTarget` (`ui/lesson.js`) draws the lesson's ring and arrow at the sticker (`meetTipTarget()`). `ui.meetTipDrawn` records the frame.

Numbers: `LOOK.TIP_LOOK` (`time`, `read`, `near`, `leave`, `pic`, `phonePic`, `mark`).

## Errors and lifecycle

### Early errors

The non-module script of `index.html` runs before any module: `window.__bbBoot = { lang, failed, early, onError, tryAgain, fail(kind) }`.

- Its `error` (capture) and `unhandledrejection` handlers queue errors in `early` until `errors.js` `initErrors` logs them and sets `onError` (→ `reportError`).
- A rejection whose reason has `benign: true` (a refused optional browser feature) is no error. The game's own promises (`actx.resume()`, fullscreen, …) all have a catch, and the fullscreen act runs on `pointerup`.
- A failed `<script>` load before `__bbReady` → `fail("needsInternet")` only when `navigator.onLine === false`, else `fail("startFailed")`.

### Start failures

`fail(kind)` replaces the progress bar of `#loading` with `#start-failed`:

- `noWebGL`: no `getContext("webgl2")` (probed in the script and again in `boot()`), or the renderer cannot be created.
- `startFailed` (+ the `#try-again` button = `location.reload()`, text `tryAgain`).
- `needsInternet`.

The texts are inline in en / es / pt / ru (language: the save, then `bebebe-lang`, then the browser). A slow start keeps the progress bar (no timer message). It never shows after `__bbReady`, and never on `file://` (its own notice).

### Oops card

`reportError(err)` → `logError` and, once `__bbReady`, the DOM card `#oops` once (the game pauses if it was playing).

- Buttons: in a level `resume` (Continue; resumes only if the card paused) and `restartLevel` (`retryLevel`, or the lesson again); elsewhere `resume` and `home`.
- An online level (`ui.onlinePlay`) counts as elsewhere and is never paused: Home goes through `toHome`, which asks "Leave the room?".
- The same error again right after Continue also gets `tryAgain` (reload).
- While a card is open, keys and pad buttons go to it (`cardOpen`, `pressCard`), not to the game: Left / Right move between its buttons, Enter or pad A presses one.

### Error log

`bebebe-errors` (local only, never sent): the last `CFG.ERROR_LOG_MAX` entries `{ message, stack, version, mode, level, count }`.

- The message is cut at `CFG.ERROR_MESSAGE_MAX`; only the first `CFG.ERROR_STACK_LINES` stack lines are kept; `version` = `SRC_HASH` (`<meta name="src-hash">`) until a game version exists.
- A non-Error reason is logged only by its type (never its content: no names, no save data).
- The same error repeating counts up in its entry (written at most every `CFG.ERROR_LOG_WRITE_EVERY` s, and on hide and before a reload).
- Its viewer is on the grown-ups screen.

### Lifecycle

`lifecycle.js`:

- `visibilitychange` hidden and `pagehide` → `settleDecidedWin()` (a win already decided, `pendingWin > 0` with the Big One at 0 hearts, is paid and saved now, as leaving the level pays it; the level goes on when the app comes back and its `result` event then pays nothing, `settledGame`), `flushErrorLog`, play → pause, `suspendAudio`.
- `blur` → play → pause only. The game stays paused when it comes back.
- Every other change is already saved when it happens, so nothing else is written on hide.
- Another window's `storage` event of the save, `pageshow` with `persisted` and `visibilitychange` to visible → `checkStored()` (the save is read, a newer one adopted or marked pending).

### WebGL context loss

`webglcontextlost` → `preventDefault`, play → pause, the card `#gl-lost` (`glLost`, "Tap to continue"; taps do nothing until the restore). `webglcontextrestored` → every scene texture `needsUpdate`, `rebuild3D()`, `glRestored = true`; a tap closes the card and resumes. No restore within `CFG.GL_RESTORE_WAIT` s while the page is visible → `settleDecidedWin`, `saveProgress`, reload.

### `goBack()`

`goBack()` (`flow.js`; the moves it calls are in `menus.js`, `scenes.js`, `level.js`) is the one "back": Escape, the back buttons, the system Back (`back.js`) and `__bb.goBack()` call it.

- map → home; level card → map (a tip card closes first); story → its back (`storyBackKey`); scene → skip; shop → friends page back / close; play → pause; pause → play; win and lose → map.
- home → the "Leave the game?" dialog (`ui.homeBack`, `back.js`; decision D-14). Online screens go back one step (`ui.onlineBack`). The language screen: Escape keeps English (`answerLang`) and goes home.

### Gamepads

`padSlots` by `Gamepad.index`, players in the order the pads first connected; a reconnected pad takes its old slot (same `id`) or the first free one; its first poll fires no button edges; only `mapping === "standard"` pads press buttons; a pad lost during play pauses the game only if that pad steered or pressed in this level (an idle one is no loss) and its player has no controller left.
