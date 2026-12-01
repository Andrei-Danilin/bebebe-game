# Simplification list, 2026-12 (SPEC-057 → SPEC-064)

Andrei (2026-11-30): duplication, dead code and tangled code are not bugs and do not get follow-up specs of their own. They are listed here, in the five categories of SPEC-064 AC 9, and SPEC-064 does the `ui/**` items of section A; the others become later specs of size S or M, grouped in `specs/BACKLOG.md` ("from the pre-release review (SPEC-057)").

**Where this list comes from.** The 21 area reviews of SPEC-057 (`docs/reviews/2026-12-prerelease.md`): the architect and code reviewers named duplicates, per-frame allocations, long files and double work as they met them. It is a first version, not the whole list: **SPEC-064's own AC 9 reviewer** reads `src/client/**` and `src/core/**` for these five categories on purpose and **extends this file** (it adds rows; it does not start another file). Line savings are estimates from the reviewers' files, not measurements. File and line numbers were checked against the code at the time of the review fixes (2026-11-30) and will drift: the function names are the stable part.

**Categories** (SPEC-064 AC 9): *duplicate* · *dead code* · *long or nested function* · *two ways of one thing* · *unsafe or fragile pattern*; plus *performance* for a per-frame or per-step cost the reviewers measured (it is the reason most rows exist, and it is the only category whose rows may add lines).

Rules for every row of section A (SPEC-064 AC 10, `docs/process/simple-code.md`): no behaviour change, the same or fewer lines, `events-baseline.json` and `saves-loaded.json` stay green and are never re-recorded.

Columns: id · category · where (file and lines) · what is wrong · proposal · lines saved (estimate; `+n` = the item adds code to remove work per frame) · risk · who does it. **BACKLOG group** = the group name used in `specs/BACKLOG.md`.

## A. In `ui/**` (SPEC-064 AC 10 does these: the same or fewer lines)

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | Review row |
|---|---|---|---|---|---|---|---|
| S-U4 | unsafe or fragile pattern | `ui/screens.js:90`, `ui/draw.js:146,213,222,240-241,266-275,359`, `ui/hud.js:64,79-80,108,223,238,263`, `ui/map.js:256-259`, `ui/minimap.js:83,148,165`, `ui/text.js:156` (and `fx.js:33,35,42`, not ui) | per-frame allocation in the draw paths: `filter` makes three arrays a frame, `toScreen` returns objects, a gradient per helped kid, `setLineDash([5,5])`, spread buttons with new closures, `[...new Set()]` | filter in place; `toScreenTo` with module scratch objects (the `drawFx` pattern); hoist dash arrays; cache the gradient per radius; `.length = 0` on per-frame lists | -10 | low (GC only) | 2.22 |
| S-U7 | duplicate | `ui/hud.js:4,10` | two imports from `../flow.js` in one module | merge them; optionally ESLint `no-duplicate-imports` | -1 | none | 2.27 |
| S-U8 | unsafe or fragile pattern | `ui/measure.js:18`, `ui/online.js:137` | the text memo is emptied all at once at 6 000 entries; changing digits (ping, timers) fill it in a long online session | if it shows in the p95: draw changing digits without the fit memo, or evict the oldest half | 0 | low | arch INFO |
| S-U9 | long or nested function (a file) | `ui/online.js` (553 lines) | the largest `ui` file mixes lobby views, in-play badge and toasts | split when it grows past about 700 lines (not now); SPEC-064 AC 5 touches it anyway | 0 | low | arch INFO |

Not an item (checked): the shared `paintStop` is done (`ui/stop.js:60-123`).

### A1. Done by SPEC-064 (the `ui/**` items about buttons, cards, measuring, pictures; found while moving the screens)

| Id | Category | What was there | What replaced it | Status |
|---|---|---|---|---|
| S-U7 | duplicate | two imports from `../flow.js` in `ui/hud.js` | one import | done |
| S-U10 | duplicate | label measuring and padding written per screen: `online.js` `need()`, `spread()` and the squeeze-all-by-k step; `pButton` (`menu.js`); `fitButton`'s fixed `w - 14`; `ctx.font` + `scaledW` + a magic number in `story.js` (4 buttons), `character/tabs.js`, `character/items.js` (a width loop), `wardrobe.js` (`lookBuy`), `win.js` (hand-placed rows of 1–3 buttons) | `ui/btnlayout.js` (`btnNeed`, `layoutRow`, `fitButton`, `rowButtons`) and `LOOK.BTN`; a grep test keeps it so | done |
| S-U11 | duplicate | five copies of "paper panel, or a rounded rectangle when the picture is missing" (`menu.js` ×2, `map.js`, `tip.js`, `win.js`) and four private card insets (`MENU_LOOK.frame.padX/padY`, `map.cardPad`, `p` in `phoneFrameGeom`) | `drawCard` (`paper.js`) + `cardBox` (`layout.js`) + `LOOK.CARD` | done |
| S-U12 | two ways of one thing | `ui/buttons.js` held the buttons and also `rowsAt` (note rows, not a button); direct `addButton` calls in 6 screens beside `fitButton` | `rowsAt` is in `text.js`, `ui/buttons.js` is gone, screens call `fitButton` | done |
| S-U13 | two ways of one thing | the flat figure and the 3D hero of an online slot were drawn into different boxes (the 3D one over the whole picture area, hat cut by the edge) | `heroBox`: one box, one aspect, centred | done |
| S-U14 | performance | the layout audit exposed that every `fitButton` measured its label (memoised by `textW`) — no change needed | — | checked, nothing to do |

Left for later (not low risk, or they add lines): **S-U4** (per-frame allocations in the draw paths: each fix is a small change with no visible effect, so it needs the perf overlay to be worth it — BACKLOG group "Client performance (ui)", with A2); **S-U8**, **S-U9** (see above, only if they grow). Still measuring text for something that is not a button, on purpose (the grep test of `tests/btnlayout.spec.js` lists them): the update pill and the language code (`home.js`), the note pills of the map (`map.js`), the timer plate (`phone.js`), the story's text (`story.js`), the coin plate (`character/tabs.js`), name tags (`draw.js`). Two small things seen and left: `home.js` `homePill` has its own width rule (an update note, not a button), and `character/items.js` still has the phone and desktop shop cards as two drawing functions with the same four pieces (about 40 lines of overlap: a candidate for the BACKLOG group "ui").

## A2. Performance in `ui/**` (adds lines; **not under SPEC-064 AC 10**)

These five remove per-frame work (text layout, segmentation, canvases, map layout, style writes) by adding a memo or a cache, so each **adds** lines and breaks AC 10's "same or fewer lines". They are BACKLOG group **"Client performance (ui)"**: one spec of size S, chosen by Andrei, started only if the perf overlay or a weak-phone check shows the cost. SPEC-064 may take one of them only if the spec's own net line count stays at or below zero.

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | Review row |
|---|---|---|---|---|---|---|---|
| S-U1 | performance | `ui/text.js:154-298` (`titleRows` 154, `pRows` 181, `clipRows` 209, `noteRows` 227, `sideFit` 247, `fitLine` 291); callers `ui/story.js:97,151-158,167,187-189,300,309,372`, `ui/character/items.js:50-90`, `ui/win.js:126`, `ui/map.js:193-224,278-279`, `ui/hud.js:188` | the row-layout helpers (`pRows`, `noteRows`, `titleRows`, `sideFit`, `fitLine`, `clipRows`) rebuild their rows every frame (only `fitText`, `wrapText`, `labelFit`, `nameFit` are memoised); the "How to play" page runs up to ~40 layouts a frame | memoise them in the existing `fits` memo, keyed by kind, size, width and text, cleared by `syncTextMemo`; or cache each screen's layout by language and fit count; correct the architecture.md sentence "a menu screen measures no text after its first frame" | +20 (a memo; the work and garbage per frame fall) | low: results must be copied or frozen (`clipRows` returns `{...b}`) | 2.7 |
| S-U2 | performance | `ui/artdraw.js:39-68` (`textArt`, used by `fillT`/`strokeT`) | every label runs the emoji test twice (stroke and fill) and, with an emoji, `matchAll`, segment arrays, a font regex | memoise the segmentation per text, cleared when `artVersion` changes, capped like the text memo; skip segmentation in stroke mode | +10 | low | 2.21 |
| S-U3 | performance | `ui/level-preview.js:23-30`, `preview-data.js:14,25` | up to 8 offscreen canvases (≈1.4 MB each) stay alive during play; the perf overlay does not count them | drop the canvases when the mode leaves `levelCard` (next to the `mapBgCache` release in `flow.js:52`); add `levelPreviews` and `textMemo` to `perfReport().caches` | +6 | low | 2.8 |
| S-U5 | performance | `ui/map.js:47-88,161,226-264` | the map layout (`stopRects`, about 100 `stand()` calls with `flatMap`/`filter`/`reduce`; `keepRects` three times a frame; the cache key joined every frame) is recomputed 60 times a second | cache `{ rects, keep }` next to `ui.mapBgCache`, keyed by world, page rect, `VIEW`, `MG.stop`, columns and level count | +8 | low | 2.23 |
| S-U6 | performance | `ui/screens.js:99-102`, `devices.js:27-30`, `input.js:105-107` | five inline styles written every frame while the name field is open; `getBoundingClientRect` on every pointer move | write styles only when the rect or `CSS_W`/`UW` changed; cache the canvas rect in `fit()` | +6 | low | 2.26 |

## B. Client, not `ui/**`

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | BACKLOG group | Review row |
|---|---|---|---|---|---|---|---|---|
| S-CL1 | two ways of one thing | `flow.js` (`endActions` paths), `ui/win.js`, `online/play.js` | the win-screen paths are scattered `ui.onlineResult` / `ui.onlineDone` checks (the BACKLOG row of SPEC-013); SPEC-057's 5.4 (`showResult` never sets `onlineDone`) came from exactly this | one `endActions` table, chosen by the kind of ending (local, online live, online late) | -30 | medium: SPEC-068 changes the same paths first, so this follows it | client | 5.4 |
| S-CL2 | long or nested function | `main.js:138-145` | the first-run sequence is six guarded `if`s with the same condition and per-frame `getElementById` / `querySelector` | a `loadingGone` flag that never resets, `homeIdle` computed once a tick, the ordered queue (language → intro → tutorial resume → move → online link) in a small `firstrun.js` | -15 | low | client | 2.25 |
| S-CL3 | unsafe or fragile pattern | `src/client/update.js:19-34` | no retry after 3 s; `MessageChannel` ports never closed | retry with backoff while the same worker is waiting, re-check on `visibilitychange` and on entering home (this is a bug fix; kept here because it is small and sits beside the BACKLOG row on a waiting worker) | +10 | low | saves/SW | 2.24 |
| S-CL4 | duplicate | `src/client/save.js:48,60-75,93,161-166,240-247,260-265,426-430,490` | each top-level save field is wired by hand in 6–8 places (module `let`, `KNOWN_TOP`/`TOP_VALID`, `useSave`, the reset in `migrateOld`, `saveObject`, the keep list of `replaceWith`, the delete list of `saveCode`); the file has 9 jobs (528 lines) | one table `FIELDS = [{ key, scope: "device" \| "travels", valid, fromSave }]` driving those places; move the parents' code (`:483-505`, pure) and the copies/restore/reset part (`:408-481`) into their own modules (a row each in the module table). **Do after SPEC-066 and SPEC-071**, which edit the same file | -60 | medium (save code; the save fixtures guard it) | saves | 6.9 |
| S-CL5 | performance | `src/client/save.js:197-200,141` | `queueSave` clones and stringifies the whole save on every call; `payLevel` calls it per reward line | a dirty flag in `queueSave`, one text in `flushSaves` | -5 | low | saves | 6.15 |
| S-CL6 | dead code | `src/client/move.js`, `main.js` (`initMove`, `moveDue`, `askMove`), `CFG.MOVE_MAX`, the `move*` I18N keys | serve only the move from the old Pages address (SPEC-014 AC 13) and load on every start | remove with the `FAREWELL_DAYS` clean-up (the BACKLOG row on the farewell job names the job, `ORIGINS` and the docs; this adds the code) | -120 incl. i18n | low | saves | 6.16 |
| S-CL7 | performance | `src/client/audio/sfx.js`, `sound.js:117-133`, `music.js:208,262,304`, `src/core/soundloops.js:27-39` | per-frame work even with sounds off: `wantedLoops` builds a Set and arrays; a string key `target + ":" + duckEnd`; two `[...tracks]` spreads | skip `wantedLoops` when `!sfxOn()` or the set did not change; compare level and `duckEnd` as two numbers | -5 | low | 3D/audio | 4.10 |
| S-CL8 | performance | `src/client/three/sync.js:44,90,124,283,334,341`, `rain3d.js:63`, `camera.js:68-118` | per-frame garbage in the hot loop: Sets built every frame even with no items or stars; `Color.set("<css>")` every frame; `.some()` closures per tree; `followGoal`/`clampLook`/`uiOf` make ~30 small objects on the phone | early return when the list and the mesh map are both empty; colours as constants and `setHex`/`copy`; plain loops; scratch objects | -10 | low | 3D/audio | 3.13 |

## C. Core (`src/core/`, no `ui/**`)

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | BACKLOG group | Review row |
|---|---|---|---|---|---|---|---|---|
| S-C1 | performance | `grid.js:59` (also `:33,103,162`), `level/build.js:93`, `core/rain.js:39` | neighbour loops destructure `for (const [dx,dy,c] of DIRS)` and build arrays of arrays per queue cell: ~14 KB of the ~53 KB allocated per step | flat tables `DX`, `DY`, `DC` and an indexed loop; hoist the 4-neighbour list (as `validate.js:12` `N4` already does). Visiting order is unchanged, so seeded games and levels stay bit-identical | -5 | low (reference tests guard it) | core | 1.4 |
| S-C2 | performance | `rules.js:193,277,288,313,317`, `bots.js:33-36`, `big.js:114`, `difficulty.js:17,25`, `game.js:207-214`, `path.js:12,76`, `world.js:68,76`, `tricks/puddles.js:38-42` | arrays and objects built fresh every step (`filter`s that remove nothing, `["boots","cloak","shield"]` per kid, `lastSeen` objects, `bigSpeeds()` twice, `stickOf`/`steerPoint` objects); the sum is ~53 KB a step, ~3.2 MB/s per Room, bursty GC (10–15 ms old-space compactions) | filter only when something expired; hoist constants; reuse `lastSeen`/`goal` objects; cache `bigSpeeds()` per step; scratch arrays in `updateBots`. Target: well under 10 KB a step by the same heap sample | -20 | low–medium (behaviour-neutral by the reference tests) | core | 1.7 |
| S-C3 | unsafe or fragile pattern | `src/core/index.js:3-49`, `docs/architecture.md:202`, `online/src/*.js` | `export *` from 47 modules = 312 names; the server really needs 22 (incl. `logEvent`, `spawnStar`, `winNow`, `moveSolidAt`, `catchUpStep`) | `src/core/server.js` naming exactly what `online/` uses; point `online/src/*.js` only at it; keep `index.js` as the Node/test barrel; a `modules.spec.js` test that `online/src` imports nothing else from `src/core`; fix architecture.md. Closes the BACKLOG row of SPEC-011 | -10 (+25 for the file) | medium: the Worker bundle's imports change; the compat probe's needs must be included | core | 1.8 |
| S-C4 | long or nested function (a module) | `src/core/rules.js` (443 lines) | one module does the step's rules, the inventory (`gameInv`/`invOf`/`gloveOf`) and the level result (`levelResult`/`perSlotCounts`) | `result.js` and `stock.js`; module-table rows | 0 | low | core | 1.19 |
| S-C5 | unsafe or fragile pattern | `rules.js:54,64,86,205,435`, `vision.js:37-38`, `big.js:59,85,116,124,145`, `game.js:101,168`, `bots.js:19,24` | numbers inline in logic (knock-back 280/360/230, `hugCd` +0.3, invulnerability 2 s, close-sight 22/1.9/45, ARRIVE 12, turn rates, flee 260/140): hard rule 3 | move to `CFG`, no behaviour change; `npm run docs:numbers` | 0 | low | core | 1.16 |
| S-C6 | performance | `src/core/rain.js:26-47,65,68,73,106` | `walkDistances` is an O(N²) Dijkstra and `placeFor` builds Sets and spreads per radius (6.3–9.1 ms to start the rain with 5 players) | a bucket queue (weights 1 and √2); the walkable mask once per rain; one `placed` Set. The distances are the same, so coin placement does not change | -5 | low | core | 1.6 |

## D. 3D

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | BACKLOG group | Review row |
|---|---|---|---|---|---|---|---|---|
| S-3D1 | duplicate | `three/houses.js:20-56` vs `three/houses-worlds.js:109-120,258-273` | `classicKids`/`classicDad` repeat the roof, fade, doors and mess steps of the world builders; `houseInfo` has a different shape; `doorInfo` is written twice; `K.planks - 1` is unguarded | `kidsHouse`/`dadHouse` builders in `houses-worlds.js` (`houses-worlds.js` is 418 lines, so it fits); guard with `Math.max(0, K.planks - 1)` until then. Closes the BACKLOG row of SPEC-044 | -60 | medium (all houses tests) | 3D/audio | 3.14 |

## E. Server and CI scripts

| Id | Category | Where | What is wrong | Proposal | Lines | Risk | BACKLOG group | Review row |
|---|---|---|---|---|---|---|---|---|
| S-SV1 | performance | `online/src/room.js:366-373`, `protocol.js:161,171`, `sim.js:127,74`, `room.js:501-509` | the hottest path wastes work: `before = JSON.stringify([...])` for every `input`, one full stringify of the snapshot per socket, a `TextEncoder` per message, `shift()` per step | handle `input` right after the hello check; stringify the body once; one module-level encoder and skip the byte count when `text.length * 3 <= MAX_MSG`; a ring buffer for `DadTrail` | -10 | medium (Room hot path; the online tests guard it). Do after SPEC-068 and SPEC-072, which edit the same file | online | 5.20 |
| S-CI1 | duplicate | `.github/workflows/tests.yml:230-264`, `balance.yml:38-62`, `release.yml:263-271`, `tests.yml:69-119,151-198,226-229` | the Playwright setup (apt drop, version, cache, install-deps) is copied three times; lint and typecheck each run their own `npm ci`; `core`/`stall`/`security` are three jobs billed a minute each; every shard runs `playwright test --list` | one composite action `.github/actions/playwright-setup`; one `static` job and one `node` job; a `needsWorker` flag per shard in `plan.json` | -60 | low–medium (CI only; try on a branch) | CI/scripts | 7.14 |
| S-CI2 | duplicate | `scripts/*.js` | 15 hand-rolled `argv.indexOf` parsers and 3 separate `gh` spawners | a shared `scripts/lib/cli.js` (tidy, not worth a spec of its own; do it when one of them is touched) | -40 | low | CI/scripts | arch note |

## F. Not simplifications (kept out on purpose)

- The classic "make it fast" items that change behaviour (an A* heap, a lurk-goal timer, skipping steering shortcut checks): `specs/BACKLOG.md` core perf, each needs its own balance run.
- Splitting `src/i18n.js` per language (80 KB in 522 lines): a spec of its own, if ever.
- Splitting `tests/online.spec.js`: an existing BACKLOG row.

## G. Order proposed for the later specs

1. SPEC-064 does section A (S-U4, S-U7 now; S-U8, S-U9 only if they come up).
2. Core, behaviour-neutral: S-C1, S-C2, S-C6, S-C5 (one spec, S–M), then S-C3 and S-C4 (one spec, S).
3. After SPEC-066 / SPEC-071: S-CL4, S-CL5 (one spec, M); S-CL6 with the farewell clean-up.
4. After SPEC-068 / SPEC-072: S-CL1, S-SV1 (one spec, M).
5. S-3D1, S-CL8 (one spec, S–M).
6. S-CI1, S-CI2 with the CI cost work.
7. When Andrei wants it: A2 (client performance), one spec of size S.
