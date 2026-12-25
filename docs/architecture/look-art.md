# Look and performance: art, 3D look, frame cost

How the 2D art pipeline and loader work, how the 3D scene is made to look like paper and marker, and what keeps the frame cheap.
Part of the code map: [architecture.md](../architecture.md).

## Art

### Source and pipeline

- `art/` holds Andrei's pictures: source only, never deployed and never written by code.
- `scripts/assets.js` (`npm run assets`; Node + the `sharp` dev dependency) reads the manifest `scripts/assets.json` and writes `assets/<name>.webp` (committed, deployed). The run is deterministic (fixed encoder settings).
- `node scripts/assets.js --debug <file>` lists the regions it finds on a sheet, to write a manifest entry.
- Modes per source:
  - `paper`: a picture on paper, resized whole. An optional `crop: [x, y, w, h]` (source px) keeps only that part, cut before the resize.
  - `whole`: a green sheet keyed as one picture (the logo).
  - `sheet`: a green sheet cut into sprites by connected regions. Small pieces join the nearest object within `merge` px; reading order is rows, then columns; `names` maps the pieces, `null` skips a duplicate; a count mismatch stops the run.
  - `boxes`: explicit boxes; `key: "paper"` flood-fills the paper away from the box edge; `paperSeeds` (`[[x, y], …]`, source px) adds points whose enclosed paper floods too (the white inside the loops of a handle). The football-field snake pictures use it.
- Key options per source or per sprite (`rekey`): `coreFrac` / `distFrac`, `edge` (soft unmixed + despilled edge), `holeMin` (keeps enclosed patches of the key colour opaque for that sprite only). Extras: `erase` (circles painted with the colour around them, after keying; also allowed on a `paper` picture), `clear`
  (circles painted with the sheet green before keying, so a part glued to an object keys out), `circles` (the joystick knob).
- Size classes are caps only, never upscaled: `icon` 256, `button` 512, `logo` 1024, `background` 1600, `comic` 800 (SPEC-111).
- Every run reports the count, the sizes and the total against the budget (`manifest.budget`: 6250 KB total, at most 250 KB per background; `tests/assets.spec.js` pins it).

### Sheets and what they map to

- Tutorial sheets: `31/32/33_tutorial_*` -> `tutorial_a/b/c` and `54_tutorial_d` -> `tutorial_d` (paper, whole 2x2 sheets; the pages crop the intro's quarters). `31_tutorial_a` has `erase` circles over A4's stray words.
- `30_items` -> `item_boots`, `item_cape`, `item_banana`, `item_mittens`, `item_mega_mittens`, `item_kiss`, `item_star`, `item_coin`, `heart_full`, `heart_half`, `heart_empty` (reading order; sparkles, wind puff and rays merge into their item; the cloak's dashed trail is removed with `clear`).
- `28_menu_icons` (sheet, `button`): `menu_play` (its motion lines merge into it), `menu_story`, `menu_character`, `tab_progress`.
- `29_wardrobe_2` (sheet, `icon`): 15 clothes in reading order: `jacket_tshirt`, `jacket_orange_stripes`, `jacket_purple_zip`, `jacket_pink_hoodie`, `jacket_teal_zip`, `jacket_hero_cape`, `jacket_ninja`, `jacket_sailor`, `jacket_raincoat`, `hat_ninja`, `pants_black`, `pants_red`, `pants_green`, `pants_pink_shorts`, `pants_purple`.
- `34_small_icons` (sheet, `icon`, `small: 11000` so the two waving friends join into one `ui_friends`; `distFrac: 0.15` so the green tick is not keyed away with the green sheet): `ui_friends`, `ui_dice`, `ui_question`, `ui_pencil`, `ui_pack`, `ui_ear`, `ui_map`, `ui_check`, `ui_cross`.
- `35_icons_more` (sheet, `icon`, `small: 17500`, `merge: 40`, 7 objects): `ui_hug`, `ui_sleep`, `ui_alert`, `ui_flag`, `ui_eyes`, `ui_timer`, `ui_tiptoe` (also the tiptoe button and the 7th rule icon).
- `42_icons_extra` (sheet, `icon`, resident, `small: 17500`, `merge: 40`, `rekey.ui_skip.holeMin: 3000`): `ui_skip` (the practice's skip; the Skip icon's white triangles carry light green marker strokes, which is why `holeMin` is needed), `ui_music_on`, `ui_music_off` (the crossed note; its gap between the stems must stay transparent).
  `home.js` draws the music icons on a white disc with an ink ring (`LOOK.MENU_LOOK.home.musicIcon`: `disc`, `discLine`, `noteK`) and falls back to the music emoji while the picture is missing.
- `43_online_icons` (sheet, `small: 8000`, `merge: 40`, `minArea: 8`; the top two rows, 10 sprites left to right; the third row is a copy and is not mapped) has two entries. `menu_online` (size class `button`, resident) is the home screen's Online button.
  The small `icon` class is lazy, because the home screen's sprites must stay under the 25 MB decoded budget: `ui_crown`, `ui_bot`, `ui_reconnect`, `ui_unlock`, `ui_link`, `ui_key`, `ui_plus`, `ui_friends_bonus`, `ui_coin_rain`.
  `EMOJI_ART` draws the first eight in place of the crown, robot, signal, unlock, link, key, plus and friends emoji on the online screens (`ui/online.js` `drawTags`: `LOOK.ONLINE_UI.tagPic`, `tagGap`).
- `12_icons` is two entries: the four cards' icons resident, `icon_pause` and `icon_sound` lazy.
- `57_snake` (sheet, lazy, class `icon`, 256 px; nine pictures, five used, the field cell is skipped) is `snake_<world>` — the banana snake popping out, one per world (`snakeName(world)`); `59_snake_covers` (sheet, lazy, class `icon`, quality 70; Andrei's picture, drawn with Gemini; five worlds, the field cell is skipped) is `snake_cover_<world>` — her hiding place with the tip of her tail (`snakeCoverName(world)`), drawn whole while she hides. The field has its own pair, Andrei's pictures drawn with Gemini: `60_snake_field_bag` (`boxes`, `key: "paper"`, `paperSeeds`, class `icon`, 256 px) is `snake_cover_field`, the green sports bag with the tip of her tail, and `61_snake_field_out` (same settings) is `snake_field`, her out of the same bag; the bag has the same width and ground line in both, so it does not move when she pops out. Both are listed with the world's art by `levelArt`. `58_snake_tip` (paper, class `comic`, 800 px) is `snake_tip`, the comic of her card (`SNAKE_TIP_ART`). All are standing pictures of `three/snake3d.js`: the textures are `LOOK.SNAKE_LOOK.tex` (256) px, and each quad has a code-drawn fallback, drawn on a `LOOK.SNAKE_LOOK.grid` of 128 and scaled to the texture.
- `56_icons_contest` (sheet, lazy, `small: 8000`, `merge: 40`, `minArea: 8`) is two entries: the win screen's medals `badge_hugs`, `badge_rescue` (class `icon`; `CONTEST_WIN_ART`) and the HUD's two little houses `ui_house_rest`, `ui_house_free` (class `smallIcon`, 128 px; `REST_ART`, listed with the world's icons at a level start by `levelArt`).
- `55_lose.webp` -> `lose_scene` (`paper`, class `tip` 1000 px, quality 70, lazy; `LOSE_ART`): Dad flexing, the kids laughing on the bench, drawn on the lose screen.
- `44_buttons_extra` holds `btn_purple` (the `PAPER_BTN` role `M.friends`) and `btn_blue` (not used yet).
- `EMOJI_ART` also maps emoji that were still drawn as text to art that already existed: gift `ui_gift`, globe `ui_globe`, sound `ui_sound_on/off`, fullscreen `ui_fullscreen`, sparkles `fx_sparkle`, confetti `fx_confetti`, hearts `fx_hearts`, dizzy `fx_dizzy`, steam `fx_steam_left`, restart `round_restart`, world icons `world_<id>`.
- The six `map_bg_*` pages show the world houses (86-109 KB each).

### Generated lists

`npm run assets` also writes, between markers:

- `ART_NAMES` in `src/client/art-names.js` (`// art:start ... // art:end`);
- `ASSETS_HASH` and `PRECACHE_ASSETS` in `sw.js` (`// assets:start ... // assets:end`);
- then it runs `npm run precache` (the new hash of `art-names.js`).

Never edit them by hand; `tests/assets.spec.js` fails when they are stale.

### Loader (`src/client/art.js`)

- `artImgs`: name or path -> `{ img, state: loading|ok|bad, own }`.
- `art(name)` returns the decoded `Image` or `null`. `artFile(path)` loads any path on first use (`STORY[i].image`). `artDone()`. `artVersion` grows when a sprite becomes ready (the 3D layer reads it).
- `artGate()` is called right before `window.__bbReady = true`. It starts `artLoad()` once (sim pages skip it; `sim(false)` starts it). `logo` goes first; when it fails (no `assets/`: the claude.ai page) the other sprites are marked `bad` without a request.
- The loading screen (`#loading` with `#loadbar`, `pointer-events: none` while waiting) stays until every sprite settled or `CFG.ART.waitMs`. `__bbReady` never waits for the art.
- `ART_RESIDENT` (HUD, buttons, the home screen) decodes at start; every other sprite decodes when a screen first asks for it. `artSweep` releases one after `LOOK.ART.releaseMs` without a draw; `artKeep` holds what the next screen needs. The home screen holds about 22 MB decoded. The perf overlay and `__bb.artInfo.bytes` show the decoded size.

### Sprite tables (`art.js`)

- `PAPER_BTN`: button colour -> `btn_*` (the colours are roles in `CFG.MENU_LOOK`).
- `ITEM_ART`, `UPG_ART`, `SHOP_TAB_ART`, `STORY_ART`, `HEART_ART`.
- `WARDROBE_ART`: every hat but "none", every jacket and pants (`23_wardrobe` + `29_wardrobe_2`).
- `EMOJI_ART`: an emoji in a label -> its picture; covers every emoji drawn on a screen. A test fails on any emoji drawn as text with the art loaded; the allow-list is the skip emoji.
- `ART_FALLBACK` + `artPick(name)`: a sprite that did not load -> the older one (`menu_play` -> `ui_play`, `menu_story` -> `ui_story`, `menu_character` -> `ui_bag`, `tab_progress` -> `star_gold`).
- `FX_ART`: particle kind -> sprite. `POP_ART`: `popText` meaning (`bang|hug|mega|kiss|out`) -> burst. `worldArt(w)` / `mapBgArt(w)`.
- `tests/art.spec.js` checks that every name the tables, or the literals of the game code (`index.html` and `src/**`), can produce is in `ART_NAMES`.

### Drawing helpers (2D layer; search `drawArtFit`)

- `drawArt`, `drawArtFit`, `drawArtCover` and `drawArt9` (a paper button in nine pieces) each draw and return `true`, or return `false` when the sprite is missing.
- **The rule: every use is `drawArt...(...) || <the code drawing>`**, so a missing or failed sprite falls back to the code-drawn picture (the claude.ai page runs entirely on it).
- `fillT` / `strokeT` (`textArt`): every UI text goes through them, never `ctx.fillText` directly (on the ground canvas they draw plain text).
  An `EMOJI_ART` emoji whose picture is loaded is drawn as that picture in the emoji's own measured width (layout and `measureText` unchanged; `strokeT` skips it), on every screen, play included (HUD, item icons above a kid, the Big One's question mark and ear); otherwise the emoji.
- `iconOnlyButton`: a paper button with only a picture (`CFG.PAPER.iconOnly` x its height), else the emoji button.
- `homeButton`: the icon sits `MENU_LOOK.home.btnIconGap` x the common height (Story / Character) from the left edge, `btnIcon` x it in size. The label fits the whole width first, is centred, shifts right only to clear icon + gap, and shrinks further only if the shift is not enough. Geometry is in `homeInfo.buttons`.
- Also: `paperPanel(x, y, w, h, r)` (a piece of the notebook page, cached per size in `paperCache`, cap `CFG.PAPER.cache`, cleared outside paper screens; outline; code-drawn tape), `regButton` (a button whose picture the caller drew), `iconButton`, `drawStarArt`, `coinIcon`, `hpHeart`.
- `endInk(key, dark)`: win texts in `CFG.PAPER.ink` on paper. `label()` skips its outline for ink colours, and gives any other dark text (brightness `colorLum` below `CFG.PAPER.darkInk`: the HUD timer, xN, the red name) a thin light halo `PAPER.halo` instead of the dark `OUT` outline.
- All sizes are in `CFG.PAPER` (and `CFG.ART`). Button and card layout: [How a screen is built](client.md#how-a-screen-is-built).

### Pictures of the 2D layer

`ui/picture.js` is the one store of pictures: a piece of the 2D layer that is the same on most frames is painted once on a canvas of its own and copied on every frame.

- `pictureOf(key, spec)` makes the picture under `key` (`spec()` runs only the first time and gives `{ w, h, paint }` in UI px, or null: not a picture, the caller draws it); `blitPicture(p, x, y)` copies it at a whole device pixel. The canvas is painted at the screen's density (`VIEW`: one canvas pixel is one device pixel, never resampled), so the copy looks like the direct drawing within a device pixel.
- Users: `platePicture({ x, y, w, h, r, fill, lw })` and `discPicture({ cx, cy, r, fill, lw })` of `ui/draw.js` (keyed by size, radius, fill and line; the outline reaches half its width outside, the picture is that much larger); `labelPicture` and the `how` argument of `fitText` / `labelFit` of `ui/text.js`: `PLAIN` (drawn directly), `SCALED` (a test's wider text counts for the overflow list), `STABLE` (copied from a picture), `SCALED_STABLE`; the name tags over heads; the pop texts.
- A text with an emoji that is drawn as a sprite is not a picture (the sprite may arrive later): `pictureOf` stores `null` and the caller draws it directly.
- The store holds at most `LOOK.PICTURES_MAX` (96) pictures; a timer drops the oldest one a second. All are dropped when the screen is refitted, when a sprite arrives (the art version changes) and on leaving a level (`payout.js`).
- Tests: a test that hooks `fillText` / `strokeText` calls `__bb.dropTextPictures()` first, so every draw is a first draw; `__bb.picturesMade` counts the pictures painted.

### Paper screens and always-on art

- `paperUI()` is true in every mode except `play`. There `menuFrame` / `phoneFrame` cards are notebook paper, `addButton` draws paper buttons by colour, `coinPlate` uses `coin_badge`, and item pictures use the sprites.
- In `play` the HUD (heart clouds, pause/fullscreen icons, item icons), the effects (particle sprites sized by the camera, pop texts on bursts) and the phone controls (stick base + knob, kiss, kit, pause) use sprites directly where they exist.
- Never draw a sprite into `groundCanvas`: file:// images taint a canvas, and `__bb.groundColorAt` reads it.

### Where the art is used

- Home: the `menu_bg` page (the whole page on a phone too), `logo`, paper buttons with `menu_play` / `menu_story` / `menu_character`, `ui_globe`, `ui_sound_on/off`.
- Character -> Progress: the `tab_progress` tab, world badges, `stamp_done`, `padlock`, item and upgrade pictures.
- Map: the `map_bg_<w>` cover with a blue-pen path, `stop_*`, `star_*`, `stamp_done`, `world_*` tabs, `padlock`.
- Level card, shop, story, rules, win, lose and pause on paper panels; shop item / tab / upgrade icons; wardrobe thumbnails in the 3D preview window; story comics in a paper frame (the placeholder is the fallback); the HUD and phone controls as above.
- `story_win` and several other sprites are not shown yet (BACKLOG).

### Screen changes wait for their pictures

A big picture (the comics, the tutorial sheets, the map pages, the houses of the level card, the tip sheets and their icons) loads when a screen first draws it. Without a wait, a screen opened before that would draw a fallback and then pop. So `src/client/screen-art.js` lists, per screen, the pictures it shows: `screenArt()` -> `{ sig, now, next }`.

- `now` is what the screen shows; `next` is what the screen after it shows. Examples: each sheet of Pictures -> the next sheet; the lesson -> the ready page's picture; the map -> the level card's map page and houses, and the tip's pictures when the tip is due; the level card -> the tip's; the win screen -> the next level's card; the lose screen -> `lose_scene`, then the level's card, pictures and map page (Try again or Map).
- `main.js` asks `screenGate(now, fitCount)` every frame before `drawUI`. It `artPrefetch`es both lists (asking every frame keeps them from `artSweep`). When the screen changed (`sig`) to one whose `now` is not `artReady`
  (every picture in memory or failed: a 404 never blocks), it returns `false`: no frame is drawn and the old screen stays on the canvas until `artReady` or `LOOK.ART_WAIT` (0.6 s).
- Then the new screen shows in one frame with its fallback for a picture still missing (`artLate`), and that picture fades in over `LOOK.ART_FADE` (0.15 s; `artFade(name)`, applied by the `drawArt*` primitives, `paperPicture` and the story / rules pictures through `fadeIn` / `fadeOut`; the map page through a veil of the page colour).
- A resize (`fitCount`) draws at once, because it emptied the canvas.
- **Rule: what the player flips quickly on a screen (the map's world tabs, the story's chapters, the level arrows) is never in the screen key `sig`.** Such a flip is no screen change: it never waits and never swallows a press.
  Its picture is prefetched (`next`: the story lists the open chapters before and after the shown one) and, if late, fades in (the same `artLate` call on a frame of the same screen).
- **One definition per screen:** the lists name nothing themselves. `houseArt` / `levelArt` / `tipPics` / `tipArt` / `cardArt` / `RULE_ART` in `art.js` and `sheetArt` / `sheetAfter` / `READY_ART` in `tutorial-data.js` are what the screens draw with and `screenArt` lists. A test compares what each listed screen drew (`artUse`) with its `now`.
- `artHolding()` is capped at `ART_WAIT` and is also true in the frame of the change itself (before the loop has seen it). A frame that throws calls `clearHold()`.
- The game state changes at once (logic never waits; tests read it at once); only the drawing waits. While a change holds, `artHolding()` makes keys, pad buttons and pointer presses do nothing, because the buttons on the canvas belong to the old screen (stale). `tests/helpers.js` `frames()` also waits for `artInfo.holding`. In sim nothing is drawn, so nothing waits.
- **Known limit:** while a change holds, the 3D layer and the logic go on behind the kept 2D canvas (at most `ART_WAIT`, only on a slow load); the 3D draw is not skipped.
- **The recorder:** `__bb.recordFrames(true)` starts it (false stops it).
  `__bb.frameLog` has, per frame, `{ n, t, screen, target, held, late, fade, missing }`: the screen on the canvas, the screen the game is at, whether the frame was held, whether the wait had run out, how far a late picture has faded in, and the listed pictures missing from a drawn frame. Drawn state, in `SIM_DRAWN`.
- `tests/noflash.spec.js` runs the first-launch path on a phone viewport with an empty cache, a CDP 4x CPU slowdown and a slow network, and asserts no drawn frame without its picture and one clean change per screen.

### The tip card after Play

- `playCard` on a world's level 1 with `tipDue(world)` does not start the level. It sets `ui.tip = world` and `ui.tipPlay = players`, marks `progress.seen.trick_<world>` and returns. The level card is not drawn (`drawLevelCard` draws the tip alone on the dimmed map) and `ui.warm` stays, so the level builds behind it.
- `okTip` (OK, Enter / Space / H, pad A / Start / RB) starts the level (`startCardLevel`: the boss / bonus scene first).
- `closeTip` (the close button, Esc, pad B, a tap beside the card) with `ui.tipPlay` takes `seen.trick_<world>` back and goes to the map (the tip stays due).
- The ? button's card (`openTip`, `ui.tipPlay` null) returns to the level card. `openLevelCard` does not open the tip.

### The HUD

- The anger plate ends after the last heart cloud's visible edge (`cloudHalf(size, step)` in `ui/hud.js`: the cloud picture's width and its measured transparent margin, `artInset`) plus the padding the text has on the left (desktop 8, phone `pad`). On a phone the clouds get closer (down to `PHONE_HEART_MIN`) and then the name shorter before the plate reaches the timer's plate.
- `ui.bigTag` (`__bb.bigTag`) is Dad's name tag as drawn this frame. It goes below his feet when, above his head, it would overlap the team's chips (`deskTeamRect()` on desktop, `teamRect()` + the mini-map on a phone) or the rests' houses under them (`housesRect()`, while `showRests()`).

### Tests

- `__bb.artUse` (draws per sprite since `resetArtUse()`; drawn state, in `SIM_DRAWN`), `__bb.artInfo` (`total`, `ok`, `bad`, `done`, `loadingShown`), `__bb.art(name)`, `ART_NAMES`, `artVersion`, `artTableNames()`, `fxBurst`, `popText`.
- `tests/art.spec.js`: the game without art (assets routed to 404, desktop and phone: every screen; `artUse` stays `{}`), every screen drawn with its sprites, the loading screen paints within 1 s.
- `tests/assets.spec.js` (Node only): every manifest sprite exists, no green at sprite edges, budget, determinism, the generated lists.
- Full `__bb` reference: [debug-bb.md](debug-bb.md).

## 3D look

### Outlines and materials

- **Outlines.** `part(geo, color, outline, mat)` grows an inverted hull by `outline x CFG.OUTLINE_LOOK.k` per axis. With `CFG.OUTLINE_WOBBLE` each axis gets +-`wobble` and the hull is shifted by +-`shift` of the thickness (one side of the line thicker). The randomness is its own `mulberry32`
  (`wobbleSeed(0)` per map build, `wobbleSeed(1)` per character build), never the game `rng()`. Hulls carry `userData.hull` (the asked thickness) for `look3D`. 3D ink is `INK3` (`#1b1b1b`); the 2D layer keeps `OUT`.
- **Materials.** One 2-tone `gradTex` (`TOON_LOOK.tones`), `MeshToonMaterial` everywhere (no specular). Sun shadows: `TOON_LOOK.shadow` (intensity) and `shadowRadius`.
- **Hatching.** `addHatch(m)` patches the toon shader (`onBeforeCompile`, one program, `customProgramCacheKey "hatch"`): world-space diagonal stripes on faces turned less than `HATCH_LOOK.side` to the sun (full strength away from it, the `lit` share on lit sides). It logs `console.error` if three.js chunks change.
  Walls (`toonH`), houses, cottages and roofs use it (`HATCHED` pieces).

### Ground and paper grain

- **Ground.** `paintGround` paints the one ground canvas per level build: base + checker, `markerStrokes(rnd, colours, rect?)` (diagonal strokes batched into a few `Path2D`s), `groundDoodles` per world (`GROUND_LOOK.doodle`), the mud ring around the dad's house, then the floors (plain: `levels.spec` samples square/bridge colours).
  Seeded (`GROUND_LOOK.seed`, world, level); no image files, no new textures.
- **Paper grain.** `makePaperGrain()` draws a 256x256 canvas once (`PAPER_GRAIN_LOOK`). `paperMesh` is a full-screen quad drawn last in the 3D scene with `MultiplyBlending` (a CSS `mix-blend-mode` layer cost about 20-30 % frame time). `syncPaper()` each frame only compares `CFG.PAPER_GRAIN` and, on a phone, `CFG.PAPER_GRAIN_PHONE`
  (off by default); the tile follows the pixel ratio.

### Characters

- **Kids.** The head group is scaled by `KID_LOOK.head` (hats and hair grow with it; logic sizes unchanged); dot eyes, cheeks (`face.cheeks`), a small smile. `nameTagH()` (the name tag point) and the shield bubble follow `KID_LOOK` (`tagTop`, `bubblePad`).
- **The hero's colour** (name tag, rest timer, ground ring): `heroColor(id)` of `outfits.js`: `P_COLORS` by player; online always player 1's, whatever the slot.
- **Clothes.** `makeLook` also carries `bands` (the rainbow jacket's colours, pattern `rainbow`: torus rings following the body capsule + a collar), `long` (the detective coat's hem cylinder), `overalls` (bib + two straps + buttons on the body) and `pantStripes` (three thin boxes per trouser leg). These parts are listed in `model.outfit`
  (`{ piece, mesh }`; `__bb.outfit3D(i | "p1" | "p2")`, drawn). New items are appended to `JACKETS` / `PANTS`, because saved outfits are indexes.
- **Accessories.** `three/extras.js` builds them from plain shapes like the hats: `addKidExtra(head, rig, look)` and `addDadExtra(head, body, lookId, id)` return a group tagged `userData.extra` (null for none), added before the shadows are set.
  Sizes are `LOOK.KID_EXTRA_LOOK` and, per look of the Big One (`base` under all, a look overrides keys), `LOOK.DAD_EXTRA_LOOK`. A boss is built with no accessory. `__bb.extra3D(kind, id, opt)` measures one; `__bb.extrasSheet(w, h)` draws every one on a kid and on each of Dad's six looks (`npm run shots` saves it as one picture).
- **The dad.** `BIG_SKINS` (`src/core/wardrobe.js`) index 5 is `id: "dad"` (`top: "dad"`); `DEFAULT_SKINS.big` points at it. **New looks go after `dad`** in `BIG_SKINS`, because saved outfits are indexes.
  Model: a stubble shell (`stubbleMat`, `BIG_SKINS[i].stubble` share of the face colour) + one `Points` of stubble dots; nose and ears share `headMat`; three hairs; small eyes and heavy brows (`addFace(..., { small: true })`); the mouth sits about 0.01 in front of the stubble shell; sleeves use `bodyMat`; own `pantsMat`
  (every look) and `shoeMat` (dad).
- **Shoes.** Only the dad has shoes (`m.mats.shoes`); the other looks have none and `m.mats.shoes` is `null`. Code that recolours shoes checks it (`dressBoss` does).
- **Hooks of every Big One model** (used by the anger and boss layer, see [Story, anger and bosses](core-systems.md#story-anger-and-bosses)):
  - `m.faceMats` (`[headMat, stubbleMat?]`; the blush emissive goes to all), `m.faceBase`, `setBigFace(m, colour | null)` (`__bb.setBigFace`; the stubble follows darker).
  - `m.mats = { shirt, pants, shoes, face, stubble }`: own materials, safe to recolour.
  - `m.anchors = { head, top, torso, handL, handR }`: `head` is on the head top and tilts with it (hats); `top` is above the head in the rig and does not tilt (steam / hearts / cloud); `torso` is for outfits; `handL` / `handR` are in the palms, under the arm pivots. `m.headTop` / `m.outfitAnchor` are aliases of `top` / `torso`; `m.dad` lists the dad's parts.

### Standing pictures and the banana

- A standing picture is a flat quad whose origin is its bottom edge (`standing(draw, size, tex)` of `three/finds3d.js`; `drawPicture` fits a whole picture into the square texture; `repaint` replaces the texture). The snake and the banana are built so.
- **Banana** (`three/sync.js`, `LOOK.BANANA_LOOK`): the picture `item_banana` tilted to the camera, its lower edge `fore` cells nearer the viewer than the peel's spot; no ring, no turning, no blob shadow (`userData.noBlob`). Without the picture the code paints a peel (`shape`), and the texture is painted again when the picture comes (`repaintOnce` of `finds3d.js`, as the sticker's). All peels copy one prototype, built and its shader compiled at the warm start (`warmBanana`).
  Premultiplied alpha blending, so the see-through pixels do not darken the white outline; it writes depth and takes no fog. All bananas share the prototype's quad and texture: one draw call each.

### Houses

- Built by `dressHouses(place)` from the level's `home` / `bighome` walls (`houseRect`, `houseDoors`); footprints and doors are those of the level.
- `fadeRoofs` fades a roof to `faded` while anyone, or an item, is inside its frame (+`behind` cells to the far side; the player also within `near`), hides it below `hide`, and makes the kids' roof glow green while solid. The start alpha is set at build. The fade goes by elapsed time (`HOUSE_LOOK.fadeRate` 4.14 per second, no time cap), so it takes as long at 15 fps as at 60.
- Props and decals are cheap meshes (flowers, stains and roof planks instanced; small props cast no shadow; props skip occupied cells).
- **Houses per world.** `HOUSE_LOOK[world].kids / .dad` = `{ build: <builder name>, ...numbers over HOUSE_LOOK.kid / .big }`. `wall: [wall, cap]` is the house's wall colours in that world, read by `map3d.js` through `houseWallColors`; also `roof`, `roofH`, `eave` and the colours of the pieces.
- `dressHouses` picks the builder by name:
  - kids': `treehouse` (park), `dugout` (field), `shop` (city), `bus` (school), `hut` (beach), `igloo` (winter);
  - Dad's: `shed`, `hut`, `garage`, `caretaker`, `shack`, `cabin` (`houses-worlds.js`);
  - the old pair is `classic` (`houses.js`), the fallback for a name without a builder.
- `LOOK.HOUSE_STYLE` `{ kids, dad }` is `"world"` (default), `"classic"` or `"none"` (no house) per house; it exists only for the draw-call measure of `tests/houses.spec.js`. The builder that ran is `info.kid.build` / `info.big.build`.
- A builder reads the level's own frame and doors (`houseRect`, `houseDoors`), so the footprint, doors, safe zone and apron never change.
- The roof is a fading group: hip `houseRoof` (four slopes, side slopes `HOUSE_LOOK.side` darker, ink ridge, snow lumps in Winter), `flatRoof` slab, `domeRoof` with a block texture drawn once and shared.
  What sits on a roof joins that group (own transparent materials: the crown of leaves, flags, the bus windshield, Dad's sock / trash / stink lines; instanced where repeated), so it fades with it.
- Walls get decals (`wallFace` + `decal`: plain toon boxes, batched with everything else); props stand on the ground (plain toon parts, batched).
- `look3D("houses")` returns `info.kid` = `{ build, hearts, heartPts, clean }` and `info.big` = `{ build, messy, stains, sock, trash, stink, roofMess }`, plus `roofHides` (a camera ray to each kid's head meets no solid roof).
- A roof's overhang is kept within `over` (0.05, plus the eave) cells of its frame (the crown of leaves (`blobs`), the igloo's dome (`k`)), because a roof fades only for someone inside its frame. `tests/houses.spec.js` checks the roof boxes and that the Big One and a bot beside a kids' house are not covered.
- Draw calls: each world's house costs at most +30 % over the classic one (`tests/houses.spec.js`: desktop view, the game frozen in the pause, kids' and Dad's on their own). The whole scene stays inside the limits of `tests/perf.spec.js`; frame time is in `reports/perf.md`.

### `look3D(part?)`

Drawn state (in `SIM_DRAWN`). Parts: `outline`, `materials`, `paper`, `ground`, `hatch` (pieces, plain, compiled programs), `houses`, `fades`, `batch`, `shadows`, `memory` and `models` (how each model is drawn: skinned meshes and retired parts). No argument = all parts.

### Texture ownership

`disposeTree` (`three/materials.js`) frees a tree's geometries, `InstancedMesh` buffers, own materials and their maps. So an own material owns its textures. A texture reused across rebuilds (the toon `gradTex`, the ground canvas `groundTex`, the paper grain) is made with `sharedTex(t)` (`userData.shared`) and is never freed.
**A new texture shared by several builds must go through `sharedTex()`.** `__bb.disposeCheck()` (drawn) checks this rule.

### Measuring tools

- `src/client/perf.js` is in the game. `__bb.perf()` (drawn state) returns fps, frame time p50 / p95 / max, `cost` (the median and p95 in ms of the 2D pass `ui2d` and the 3D pass `render3d` per drawn frame; `main.js` times them with `timed`), draw calls, triangles, three.js memory and programs, cache sizes, heap, the 2D layer's pixel ratio (`dpr`) and both canvas sizes (`canvas.ui`, `canvas.gl`; the 3D ratio is their quotient with the CSS size).
  `?perf=1` shows it as a small overlay with a copy button, for checks on a real device.
- `node scripts/perf.js [--base <ref>] [--rounds N] [--grain]` is a dev script: paired A/B frame times (another build vs the working copy) on the phone and desktop viewports, both over http (A = `git archive` of the ref in a temp folder, B = the repo root, each from its own `startServer()`). Not part of any test run.
- `tests/perf.spec.js`: the `__bb.perf()` fields, the overlay, and that 30 levels in all six worlds + 10 wardrobe opens keep three.js counts, caches and heap flat; and the texture rule above.

## Performance

How the pieces fit, and where the numbers are. The [module table](../architecture.md#modules) names each piece. Targets and results: `reports/perf.md`.

### When the 3D and the 2D are drawn

**The 3D** (`cadence.js`, driven by `main.js`):

- Live play: every frame. A paused level: once, then only while a fade moves.
- A full-screen page that covers the 3D (story, comic scene, the Character tabs (the wardrobe's previews are still drawn), grown-ups, the rotate prompt): never.
- Menus: at most `LOOK.MENU_FPS` a second (a touch device: `LOOK.MENU_FPS_TOUCH`, 10).
- A resize or a rebuilt scene: one frame.
- `__bb.view3D` drives the rule with fake timestamps.

**The 2D layer** (`uiCadence`):

- A computer, and a level in play on any device, draw `drawUI` on every frame.
- A touch device draws every other screen (menus, pages, pause, win, the rotate prompt) when something changed: another screen (`ui.screenSeq`), a resized canvas, or `ui.redraw` (set by `input.js` on every pointer down / move / up, key down and pad press; cleared when drawn).
  Otherwise it draws at most `LOOK.MENU_FPS_TOUCH` times a second, so a timer, a toast, a bouncing map stop or a picture fading in goes on, and a change nobody flagged shows within one period (about 90 ms at 10 a second).
- A frame that is due but whose screen waits for its pictures (`screenGate`) stays due (`uiDrew` says it was drawn).
- Tests: `frames()` (`tests/helpers.js`) waits for one 2D draw (`__bb.sim().draws`); `nextDraw(page)` waits for the next one.

**The start** (`warmStart` of `warm.js`): before `__bbReady` and `hideSplash()` the first scene's shaders are linked by `renderer.compileAsync` (the page stays alive; at most `LOOK.WARM_START_MS`), then the world and the first 2D screen are drawn once, so the first frame of the home screen is an ordinary one.

### Draw calls

`three/batch.js`, `three/characters.js`:

- `part()` shares geometries. After `buildMap3D`, `batchMap` draws what stands still as one `InstancedMesh` per shape and material (outline hulls included), or joins it by material with the parts' colours as vertex colours.
- `mergeModels` (SPEC-102) joins a character's parts across its moving nodes into skinned meshes on one skeleton: a Little One 13 -> 2 draw calls, Dad 25 -> 6-7. The picture is the same: `tests/look3d.spec.js` draws a model from its skinned meshes and from its retired parts and compares the pixels.
- The originals stay in the scene graph on an unused layer (hulls never cast shadows). The top of a subtree that holds only retired originals is `visible = false` and marked `userData.retiredTop` (the renderer's walk stops there), and gets a do-nothing `updateMatrixWorld` (`isFrozen`). The originals of a fading tree or bush (`userData.fade`) are shown again by `setFading`, so only the other nodes of such a subtree are hidden. Game code never shows a retired subtree again; a test that draws the originals switches the nodes marked `retiredTop` on. `look3D("batch")` counts `updating` (the nodes the per-frame update still walks) and `retired` (the originals): on Park 1 the walk covers 366 of 1423 scene objects.
- Trees, bushes and roofs are opaque until a fade starts, then switch to their own transparent drawing (`setFading`). Their fades go by elapsed time, not by frames (`FOLIAGE_FADE_RATE` 13.4 per second for trees and bushes, `HOUSE_LOOK.fadeRate` for roofs; no time cap).
- **The coin rain** (`three/rain3d.js`): the coins are four `InstancedMesh`es (edge, faces, glint, ring), built when the rain starts for as many coins as it has (`coins` of `pools.js`: `parts`, `cap`, `n`); the glint and the ring read their opacity per instance (`instanceAlphaMat` in `materials.js`: one program for every material made so). 40 coins build no more geometry than 20; `__bb.rainHud.meshes` is the number of coins drawn.
- **Pickups** (`three/sync.js`, `copyOf` in `pools.js`): an item, a star and a kiss are copies of one prototype per kind, built on the first spawn and kept for the session. The key is the kind plus `shadowsOn()`; whatever else the build depends on must go into the key. `Object3D.clone` shares geometries and materials, so a spawn or a pick-up makes and frees no geometry, material or program; the prototype's geometries are marked `userData.shared` and `disposeTree` skips them. An item's static body is joined once (`joinParts` of `batch.js`) into a mesh of colours and one of outlines; a star's and a kiss's parts move, so they share geometry and materials only. `link` points the copy's `userData` at its own parts.
- Results: a phone draws 145-172 calls on the busiest level of each world, a tablet 203-234 (before batching: 690-1160 and 1510-3061). Without the shadow pass a touch device draws about 150 with everyone near.

### Sprites

`ART_RESIDENT` decodes at start, the rest on first use; `artSweep` / `artKeep` release and hold. Details: [Loader](#loader-srcclientartjs).

### Level start (`warm.js`)

- Choosing a level (`chooseStop`) starts a warm-up behind the card: the level's game, its 3D map, the fade shaders (`compileAsync`), the models, then a one-pixel scissored draw that uploads buffers and textures. So Play builds nothing new in its first 60 frames.
- The states are `game -> map -> shaders -> compiling -> chars -> upload -> done` (`__bb.warm.phase`); the world is hidden from the game stage on.
- Play or any other way of leaving the card ends it: `warmBuild` clears `ui.warm` in a frame whose mode is not a card mode; a warm-up cut after its game stage builds the 3D of the game it made (`stop` -> `rebuild3D`); a stage that throws ends it.
- Play before the end of the warm-up builds what is missing. Next on the win screen still builds at the press (BACKLOG).

### Quality tiers

Files: `quality.js`, `adaptive.js`, `three/tier.js`; numbers in `LOOK.QUALITY`.

- `high` is the full picture; `medium` and `low` lower the 3D pixel ratio, the shadow map, the grain and the background decor.
- **Choosing a tier.** A start probe (always drawn at the high tier) picks `high` or `medium`, never `low`. A medium start is probed once more after the first idle second of the home screen and the better result wins; both are on `__bb.quality`. A slow p95 for 5 s steps it down (never up; `low` comes only from here or by hand).
  The player sets it by hand on the Settings screen. When auto runs below high the home screen says so once per session (`qualityNoteOn`, never after a hand choice). `window.__bbQuality` pins it for tests (nothing is saved).
- **The remembered tier** (a touch device in Auto, never probed). A step down in play is remembered (`qualityAuto` in the save, [saves.md](saves.md)) and the next starts use that tier from the first frame.
  After `LOOK.QUALITY.retryDays` (7) days the higher tier is tried again, so one hot day does not pin a good phone for ever. A choice by hand clears it.
- **When a change is applied.** The shadow map and the pixel ratio change at once. The two changes that freeze a frame, the MSAA (a new renderer) and the decor (the map built again), are applied at once only for a choice.
  For a tier the game picked itself (the start, a step down in play) they wait (`Q.pending`) for the next level build (`startGame`, the warm-up's first stage: `applyPendingTier`) or a pause, so the start makes no second renderer or map and no frame of play is lost.
- **Soft shadows at every tier.** Every tier uses the soft (PCF) shadow type: the type is part of every shader's identity, so changing it would build every program again (and leave materials outside the scene stale). A tier changes only the map's size (high 2048, medium 1024, low 512), which no shader depends on, so a step down in play changes no program and no material.
- **The step-down also counts flipping frames.** `monitorFrame` (`quality.js`) calls a window over when its p95 is above `stepDown.p95Ms` (45 ms), and also when more than `slowShare` (25 %) of its frames are over `slowMs`
  (25 ms) and more than `slowShare` are fast: a phone flipping between 60 and 30 fps has a p95 of 33 ms and would never step down. A steady 30 fps (a 30 Hz screen, Low Power, Energy Saver) has no fast frames: it is a capped device, not a slow one, and a drop to `low` would only bring the blur back.
- A throw in the map builder leaves no `builtKey` (the next rebuild builds the whole level) and always ends the geometry scope. `recreateRenderer` makes the new renderer before it swaps the canvas (a failure is logged and the old one goes on). A pending tier is not applied while the context is lost.

### Touch devices: the light picture

- **Touch menus.** On a touch device the menus run at `LOOK.MENU_FPS_TOUCH` (10) for both the 3D and the 2D layer (a tap, a key or a new screen still draws at once). The measurements for the S20 and the A20s are in `specs/_archive/SPEC-099-lighter-phone-2.md` "Measurements".
- **No shadow map.** `LOOK.QUALITY.*.shadow` is `{ desktop, touch }` like `dprCap`, and `touch` is 0 at every tier. `main.js` passes the device to `initThree(isTouch)`, which decides once whether the renderer has a shadow map (`shadowsOn()`, before the first shader compiles; `recreateRenderer` keeps it).
  On a touch device the sun casts none, `setShadowQuality` and the phone's moving shadow box (`applyCamera`) do nothing, and `batchMap` / `mergeModels` clear every `castShadow` / `receiveShadow` flag first (a receiving and a non-receiving mesh of one material would be two programs and two batches).
  The `castShadow` flags of pickups, stars and kisses follow `shadowsOn()` too (all other casters are cleared by the batching; one helper for them all is in the backlog).
- **Blob shadows** (`three/blobs.js`). Under every character, the pickups and the stars there is a soft round blob (none under a banana): one `InstancedMesh` (one draw call) of a flat disc with a radial white-to-nothing texture drawn by code, colour `#2b2a3a` at 0.55 opacity so it still shows on the snow.
  - Radius `BLOB_LOOK.little` 1.0 cells (the Big One 1.7, x `BOSS_SCALE` for a boss); set off 0.15 / 0.25 cells right and toward the viewer (a top-down view would hide a disc right under the feet).
  - It shrinks as the body rises (radius / (1 + rise x 0.8): a kid lying down, Dad on his back).
  - A kid on Dad's shoulders has none (Dad's is enough); trees, walls and houses have none.
  - It follows the character's presence, not the model's visibility: the invulnerability blink does not blink it; it is gone while the Big One is inside his house and while a kid is on his back.
- "A touch device" is what `isTouch` of `screen.js` says, so a computer with a touchscreen counts as one. The computer keeps its shadow map and has no blobs (`look3D("shadows")` reads both).
- **Measured** (844x390, pixel ratio 3, phone mode, Park 1, five kids + Dad near the player, CPU throttled x3 (about an S20's JavaScript), A/B pairs of 10 s): frame JS p50 / p95 in play 21.7 / 38.1 -> 16.6 / 28.9 ms (about -24 %); draw calls about 250 -> 150; triangles 150 k -> 102 k; the home menu 16.5 / 31.9 -> 9.0 / 22.4 ms.
  What is left of the frame: the game step with the scene sync, the 2D layer and three.js's own per-material program lookups. The S20's own numbers wait for an install (`?perf=1`).

### Two pixel ratios (SPEC-092)

- The 2D canvas (menus, texts, pictures, HUD) is `min(devicePixelRatio, LOOK.UI_DPR_CAP = 3)` at every tier. Only the 3D renderer takes the tier's `dprCap` (touch: high 1.5, medium 1.5, low 1).
- `VIEW` (canvas px per UI unit), the hit test (`toGame`: the canvas's CSS rectangle) and the 2D caches (paper, map, minimap, level preview) follow the 2D canvas. The live wardrobe previews (`three/previews.js`) are 3D and take the tier's ratio. The camera, the viewport and the probe use CSS px.
- **Why the cap is 3.** The 2D cost does not depend on the tier's pixels. At 844x390, pixel ratio 3, 20 s of menus and 20 s of play per tier on a local GPU, the JS cost p95 stayed within about 1 ms across tiers (menus 3.2-4.4 ms, play 8.1-8.5 ms) and the frame interval p95 stayed at vsync (16.7 ms).
  The limit was +2 ms; a cap of 2.5 was not needed. On SwiftShader (`PW_GPU=0`, the CI backend: the 2D raster is on the CPU) play runs at 4-8 fps either way, so it is not a measure.
- The 3D touch cap at high stays 1.5: at 2 the same run showed hitches in play (frame interval max 50-67 ms against 16.8 ms at 1.5) on a desktop GPU, which is stronger than a Galaxy S20's, so a phone has no room for +78 % pixels.
- **To repeat the measurement** (no script in the repo): a throw-away Playwright script opens `index.html?phone=1` over `scripts/serve.js` at 844x390, `deviceScaleFactor: 3`, `hasTouch` and `isMobile`, with `window.__bbQuality` pinned to the tier, wraps `requestAnimationFrame`
  (as the soak's `__ft` does) to time each callback and the gap between callbacks, and takes the p95 over 20 s of each of the menus (`__bb.mode = "home" | "map" | "shop" | "story"`) and the autopilot in a level (`__bb.autopilot(true, "careful")`, `__bb.startGame(1)`).
  A variant is tried at run time by setting `__bb.CFG.UI_DPR_CAP` or `__bb.CFG.QUALITY.high.dprCap.touch` and firing a `resize` event.
- **Decision (SPEC-115, Fable P2): the cap stays 3.** The evidence in the repo, all measured on a PC (the CPU side; the GPU raster of a phone cannot be seen there): the 2D cost does not follow the tier's pixels (p95 within about 1 ms across tiers, above); a cap of 2 on a 640x360 phone at 3x cuts the layer from 1920x1080 (2.07 Mpx) to 1280x720 (0.92 Mpx), 56 % fewer pixels, but frame JS goes 8.1 -> 7.6 ms at 4x CPU (-0.5 ms) and `drawUI` is unchanged, and the text and plates turn visibly softer on a 3x screen, which is what SPEC-092 fixed. The phone that was blurry (S20) and the one that is slow (A20s) now play well (Andrei, 2026-12-20: the A20s is "normal to play", online better). So nothing is changed; a split of the HUD canvas is not started. Reopen only with a phone's own numbers (`?perf=1` overlay, `__bb.perf().cost.ui2d` / `cost.render3d`) showing the 2D pass p95 over a quarter of the frame (4 ms) in play.
- **Memory.** A canvas costs 4 bytes a pixel: the main 2D canvas at 3x is 667x375 -> 2001x1125, about 9 MB, and 844x390 -> 2532x1170, about 12 MB (a quarter of that at 1.5x), plus the map cache and up to `LOOK.PAPER.cache` (3) paper sheets, which scale with `VIEW` squared. Not measured on a low-RAM phone (BACKLOG).

### Text (`ui/measure.js`, `ui/text.js`)

`textW` and the results of `fitText` / `wrapText` / `labelFit` are remembered, so a menu screen measures no text after its first frame. The memo is cleared on a language change, a refit, a text-scale change, a finished font load, and at `LOOK.TEXT_MEMO_MAX`. Side effects (`ui.textOverflows`, `ui.textSizes`) are still written every frame.

### Garbage

- The core's event log is a ring over plain data (`G.events` + `G.eventsHead`; `pushEvent`, `orderedEvents`, `clearEvents` in `events.js`). Read it oldest first with `orderedEvents`; `__bb.events` does.
- The pathfinder works in the game's own scratch buffers (`G.scratch`, made by `prepareScratch` in `createGame`), so a running headless game allocates no typed array (`tests/core/garbage.test.mjs`).
- `drawUI` empties `hudRects` and `edgeArrows` instead of making new arrays (the `__bb` getters copy them; the other lists are still new each frame). The wardrobe preview key is made from the four picks; the camera shake uses one scratch vector.

### Overlay and numbers (`perf.js`)

- `?perf=1` shows fps (p50 / p95), the cost of the 2D and the 3D pass (p50 / p95 ms), the draw calls and triangles of the last world frame (the 3D is not redrawn under a cover, so they stay at the last frame drawn), the tier and its mode (auto or pinned), the decoded sprite memory, three.js counts, the heap, and game time over real time (below 20 fps the loop's clamp slows the game). `__bb.perf()` returns the same.
- `tests/perf.spec.js` records every measure through `record()` (`PERF_OUT=<file>` writes one JSON line each; `PW_GPU=0` for SwiftShader). The counts are the gates; the times are only recorded. The time gates (the first-60-frames p95 ratio, the frame times) run on a real GPU only; on CI (software WebGL) only the counts gate.
- `tests/core/*.test.mjs` also runs the pure client leaves (`cadence.js`, `quality.js`) with fake times.
