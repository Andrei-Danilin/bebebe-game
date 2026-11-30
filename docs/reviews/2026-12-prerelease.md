# Pre-release review, 2026-12 (SPEC-057)

Date: 2026-11-30. Code: `master` e19f09a (the review branch `SPEC-057-prerelease-review` has the same tree plus the deep-check tests). Nothing in `src/`, `online/src/` or `sw.js` was changed by this review.

**Areas** (per `docs/process/run-templates/RUN_REVIEW.md`): 1 core rules and level generation · 2 client UI · 3 3D · 4 audio · 5 online Worker and protocol · 6 saves, service worker, offline, CSP · 7 scripts, CI and the security jobs.

**Reviewers.** For every area three Opus reviewers read the code itself, in parallel and without seeing each other's findings: `code-reviewer` (bugs, **C**), `architect-reviewer` (structure, bottlenecks, memory, frame time, **A**), `security-reviewer` (**S**). That is 21 reviews. Then the deep checks of step 2, run by hand (**H**): protocol fuzzing, abuse tests, client input surfaces, service worker hardening, a 30-minute soak, licences (`reports/prerelease-checks-2026-12.md`, `reports/soak-2026-12.md`).

**The orchestrator** spot-checked every HIGH against the code (section 2). A finding with no file and line was dropped. A finding found by several reviewers is listed once, in the area where it lives, with all finders named.

Severity: **CRITICAL** a child's save or privacy is lost, or the service is taken over. **HIGH** a child gets a broken game or loses progress, or the server can be run out of money or quota. **MEDIUM** a real risk with a workaround, or a gap before the Play release. **LOW** hygiene, a cosmetic fault or a cost that does not hurt yet.

## 1. Summary

| Area | CRITICAL | HIGH | MEDIUM | LOW | Total |
|---|---|---|---|---|---|
| 1 core | 0 | 1 | 10 | 14 | 25 |
| 2 client UI | 0 | 2 | 10 | 18 | 30 |
| 3 3D | 0 | 1 | 7 | 12 | 20 |
| 4 audio | 0 | 0 | 6 | 4 | 10 |
| 5 online | 0 | 3 | 10 | 8 | 21 |
| 6 saves/SW | 0 | 2 | 7 | 13 | 22 |
| 7 scripts/CI | 0 | 0 | 11 | 4 | 15 |
| **All** | 0 | 9 | 61 | 73 | 143 |

Rows, not reviewer lines: a finding several reviewers made counts once, and several small LOW findings of one place share a row. Section 2 has nine HIGH ids (H1-H9): H1 is row 5.1, H2 1.1, H3 2.1, H4 2.2, H5 3.1, H6 6.1, H7 5.2, H8 6.2, H9 5.3; the table counts those nine HIGH rows. Row 7.1 (D1, the CI bill) is a **decision input**, not a defect of the code: it is not on the severity scale and is not counted in the table. The two must-fix MEDIUMs are 6.3 and 6.4.


**CRITICAL: none.** Nothing can be used to take over a room, read another kid's data, or run code in the page: no `innerHTML`, `eval` or `new Function` anywhere; every network message is rebuilt from its own fields; the CSP has no `unsafe-inline`; the only third-party code is MIT three.js. Fuzzing (1 602 messages per run, four long runs of up to 48 000) found no crash, no stuck room and no unbounded memory.

**HIGH: nine.** Each is a bug a child meets in normal play, or a way the server can be run out of quota (H1–H9). The fix list is much longer than a day, so by AC 5 each becomes a follow-up spec (section 4). **Decision input: one** (D1, the CI bill: the cost of the development process, not a release defect; it has no spec and is not a gate line). Two MEDIUM findings break hard rule 7 ("loading never throws") and are treated as must-fix in the first follow-up.

**The release gate is not passed yet.** It needs 0 open CRITICAL/HIGH (`docs/process/release-gate.md`): SPEC-066 to SPEC-072 must be merged first.

## 2. The HIGH findings, confirmed against the code

| Id | What | Where | Confirmation by the orchestrator | Fixed in |
|---|---|---|---|---|
| H1 | An online level never ends while its sockets stay open: no time cap, no idle rule, the idle alarm skips `phase === "play"`. With 5 idle humans a level may never be won (measured: park 3, city 10, school 20 never won in 20 min). One room left open for a day is about 12 800 GB-s, 98 % of the Free day. | `online/src/room.js:106,175,466`, `online/src/sim.js:167`, `src/core/game.js:265` | confirmed in the code and **reproduced** in `tests/online/abuse.test.mjs` (R4): 9 s after Start with a 3 s idle TTL, still `play`, tick 2 → 304 | SPEC-072 |
| H2 | Dad's chase push ignores `G.rewind`: SPEC-062's lag compensation (AC 6, AC 8a) does not work in real steps. A kid who saw Dad's back is pushed; a hug seen on the kid's screen turns into a push. The tests call `checkContacts` only. | `src/core/big.js:117` (runs before `checkContacts`), `tests/core/lagcomp.test.mjs:20-64` | confirmed in the code; reviewer reproduced it in Node (kid "ok" after `checkContacts`, "down" after one `step`) | SPEC-067 |
| H3 | A gamepad lost during an online level opens the local pause menu over it; Map/Home then build a local game; later "Play" starts a frozen local level. | `src/client/input.js:159` (`padLost` → `setMode("pause")`) | confirmed (skips the online branch of `pauseGame`, `flow.js:456`) | SPEC-068 |
| H4 | The Oops card (any caught error) pauses an online level and offers "Restart level", which starts a local game over the online view: same frozen state as H3. | `src/client/errors.js:109-113` | confirmed | SPEC-068 |
| H5 | The automatic step-down medium → low changes the shadow type `pcf` → `basic` in the middle of play: every program compiles again (a freeze of 0.5–3 s on the weakest phones), and cached materials that are not in the scene at that moment keep the old program, so walls, batches or coin edges may not be drawn later. | `src/client/three/tier.js:25`, `setup.js:72-76`, `look.js:177`, `adaptive.js:73` | confirmed against three.js r187 (`typeChanged` traverses the scene only; no shadow-type check in `setProgram`) | SPEC-069 |
| H6 | `cacheFirst` uses `caches.match`, which searches the oldest cache first. After a sprite or icon deploy the previous cache answers: installed apps keep the old picture (hard rule 8 promises the opposite). No test checks the bytes served. | `sw.js:390-395`, used at `:424` (sprites), `:426` (icons) | confirmed; found independently by two reviewers | SPEC-070 |
| H7 | On the Free plan one or two addresses can use up the whole account's daily Durable Object budget within today's limits: 60 messages/s per socket (a fixed window), no cap on sockets per address or on rooms in play, a Limiter call for every `POST /rooms` and every upgrade, a Room wake-up and storage read for every guessed code (each wrong code names a new Room object), and a Stats write of the whole table for every report. (The Worker's and the Room's own counts of refusals are already batched, `worker.js:48-61`, `room.js:143-155`: the cost is the calls themselves, not a row per refusal.) Staging and production share the account's quota; every room fails until 00:00 UTC. | `online/src/limits.js:50-57` (`MessageRate`), `online/src/limiter.js:9-13` (memory-only counters, no socket cap), `worker.js:34-36`, `room.js:143-146,211`, `online/src/stats.js:26-41`, `src/core/config.js:254-255` (`MAX_MSG_RATE`) | confirmed by reading; not run against Cloudflare (a local server has no quota). The arithmetic is in `docs/server-capacity.md` | SPEC-072 reduces it on Free (idle end, cheap refusals, a cap on rooms in play per address, "online is resting"). **It cannot remove it:** on Free many addresses, or one address with a few rooms, can still end online for the day, and when the Worker's own quota is used Cloudflare answers before the Worker runs (the client sees it as no internet; SPEC-072's site probe tells it). That is the consequence of Andrei's decision (2026-11-30) to stay on Free until the Play release; **closed at the release gate by going Paid** (threat model R15) |
| H8 | Two tabs of the game: the last writer wins the whole save; there is no `storage` listener; the `-backup` copy follows the same writer. Also a bfcache page restored by Back overwrites a newer save. | `src/client/save.js:188-206` | confirmed; it was already a BACKLOG row (SPEC-025 phase 2) | SPEC-071 |
| H9 | A kid who is away (📶, inside `REJOIN_TIME`) when the owner presses Start gets a gear-less bot Little One; when he rejoins his gear is not given back and at the end his zeros are written over his slot's gear. | `online/src/room.js:282`, `sim.js:15,37-42`, `room.js:517` | confirmed (`makeGame` builds away slots as bots; rejoin passes `gear: false`; `gearBack` is called at `room.js:517`; the `setGear` case is `room.js:376-381`) | SPEC-068 |
| D1 | **Decision input (cost of the development process), not a release defect.** The CI bill: "the whole suite once per spec" does not hold. Since SPEC-058: 17 full Tests runs (7 red) against 12 quick ones, 2 099 billed minutes in 19 hours, about 300–350 minutes per spec (the docs say about 170). The 2 000-minute private-repository budget would last less than a day at that pace. | `scripts/ci-plan.js:42`, `docs/release.md:154,190`, CLAUDE.md workflow step 7 | the numbers come from `gh api` job durations of 369 runs; they are the input of Andrei's decision to go private, not a bug | not a follow-up spec: BACKLOG row "CI cost" and "For Andrei" (section 9) |

**Two MEDIUM findings treated as must-fix** (they break hard rule 7 and can be reached from a link): `src/client/save.js:117` `OWN_LISTS[k]` with a prototype key (`constructor`, `__proto__`) makes `loadSave` throw (the game never starts) and `importSave` throw while `loading` stays true (nothing is saved for the session); and a deeply nested unknown field makes `JSON.stringify` throw, so every save write throws. The first was reproduced in Node by the reviewers. **The second was NOT reproduced in Chromium** by the hands-on check (30 000 levels in 11 places of the save, 2 000 000 through the parents' code: no error; V8 in Node overflows at about 4 800–8 000 levels). WebKit was not tested. It is fixed anyway as a cheap guard (SPEC-066). Both go to **SPEC-066**, which runs first.

## 3. Findings by area

Columns: `#` · severity · file:line · what · why it matters · decision · who found it (C code, A architect, S security, H hands-on). Decisions: `SPEC-0xx` = fixed in that follow-up; `BACKLOG (group)` = a row in `specs/BACKLOG.md` "from the pre-release review (SPEC-057)"; `simplify` = an item of `docs/reviews/2026-12-simplify.md`; `report only` = LOW, recorded here and nowhere else.

### Area 1 — core rules and level generation

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 1.1 | HIGH | `src/core/big.js:117` | the chase push does not ask `G.rewind` and reaches +8 px (the contact rule: +4) | lag compensation (SPEC-062) does not work in real steps; **H2** | SPEC-067 | C |
| 1.2 | MEDIUM | `tests/core/lagcomp.test.mjs:20-64` | the AC 6 / AC 8a tests call `checkContacts` only, never `step` | tests pass while the feature is broken | SPEC-067 | C |
| 1.3 | MEDIUM | `src/core/game.js:284`, `rules.js:385,394-397` | during the kind walk (`G.big.kind`) `updateDowned` and `updateDanger` keep running while everyone is frozen | a kid lying with 0.4 s left "rests" at the last hug: the team loses the "nobody rested" star and `COINS_PER_REST` (reproduced). game-design says the reward is "as before", so the fix restores the documented rule | SPEC-067 | C |
| 1.4 | MEDIUM | `src/core/grid.js:59` (also `:33,103,162`, `level/build.js:93`, `core/rain.js:39`) | neighbour loops destructure `[dx,dy,c]` and build arrays per cell | about 14 KB of 53 KB per step; GC pauses of 10–15 ms in a Room | simplify | A |
| 1.5 | MEDIUM | `src/core/grid.js:50-67` | `findPath` open set is an unsorted array with a linear scan; 17 % of CPU | a heap changes path ties, so it needs a spec that accepts a game change | BACKLOG (core perf) | A |
| 1.6 | MEDIUM | `src/core/rain.js:26-47,65,106` | `walkDistances` is O(N²) Dijkstra, run per player in one step: 6.3–9.1 ms to start the rain with 5 players | over `SLOW_STEP_MS` (8 ms) on every boss win of a full room | BACKLOG (core perf) | A |
| 1.7 | MEDIUM | `rules.js:193,277,288,313,317`, `bots.js:33-36`, `big.js:114`, `difficulty.js`, `game.js:207-214`, `path.js:76`, `tricks/puddles.js` | arrays and objects built fresh every step; about 53 KB per step per game | about 3.2 MB/s per Room; bursty GC | simplify | A |
| 1.8 | MEDIUM | `src/core/index.js:3-49`, `docs/architecture.md:202` | `export *` from 47 modules (312 names); the server really imports 22 incl. internal rule functions | nobody can see what the Room relies on; the documented surface (10 names) is wrong | simplify (closes the BACKLOG row of SPEC-011) | A |
| 1.9 | MEDIUM | `scripts/precache.js:51`, `scripts/release-scope.js:20,53`, `src/core/build.js:1`, `progress-rules.js:7` | `CORE_BUILD` and the server's watched files are `src/core/** + src/i18n.js`; the core really imports `src/story.js` and nothing imports `i18n.js` | a `story.js` change does not redeploy the server; every translation fix does | BACKLOG (CI/scripts) | A |
| 1.10 | MEDIUM | `src/core/progress-rules.js:165-169`, `config.js:242` | the entitlement is granted from a stored record with no receipt; `debugParam: true` also honours `?full=1` | nothing is enforced today; **HIGH the day `enforce` is on without SPEC-055** | BACKLOG (security before Play, SPEC-055) | S |
| 1.11 | MEDIUM | `progress-rules.js:153,171`, `room.js:257,423` | the Room's purchase gate trusts the host's own `hello.entitlement` | same as 1.10 | BACKLOG (security before Play, SPEC-055) | S |
| 1.12 | LOW | `rules.js:115-136`, `online/src/sim.js:212-214` | per-slot hug counts are read from the 5 000-entry event ring but are paid; they count bots' hugs of a rejoined slot | a very long online level pays fewer hugs | report only | C A S |
| 1.13 | LOW | `src/core/autopilot.js:119` | the autopilot reads the shared kiss stock, not the per-kid one | online test and balance runs never throw a kiss | report only | C |
| 1.14 | LOW | `level/load.js:27`, `:19-23` | fallback levels are not cached; a cache hit still re-validates (up to 9.6 ms) | a hitch at a Room's level start | report only | C A |
| 1.15 | LOW | `rules.js:26,382` | `helps()` counts a kid on Dad's back or a dizzy kid | a rare early rescue | report only | C |
| 1.16 | LOW | many (`rules.js:54,64,86`, `vision.js:37-38`, `big.js:59,85,116`, `bots.js:19`…) | numbers inline in logic (hard rule 3) | the numbers section and balance runs cannot see them | simplify (numbers into CFG) | C |
| 1.17 | LOW | `bots.js:101,125-137`, `path.js:12-42,64,71-72` | `lurkPoint` every step; `resolveWalls` over all obstacles; `clearTo` every step | ~2.6 %, ~10 %, ~12 % of CPU; changes behaviour, so each needs a spec | report only | A |
| 1.18 | LOW | `docs/architecture.md:201` | bench numbers in the docs are about 2× lower than measured today | a regression would hide | report only | A |
| 1.19 | LOW | `src/core/rules.js` (443 lines) | one module does the step rules, the inventory and the level result | `online/` and the client import parts of it | simplify | A |
| 1.20 | LOW | `progress-rules.js:232-255,194`, `online/src/sim.js:208-227` | the comment "never the map's word alone" is false; "first win" comes from the owner's resent map | trusted-client design; tens of coins at most | report only | S |
| 1.21 | LOW | `src/core/game.js:95`, `active.js:6-7` | `step()` leaves the global `G` set | not reachable today; a later Room call could act on another room's game | report only | S |
| 1.22 | LOW | `level/validate.js:125` | `console.warn` from the core skips the server's log rule | no personal data in the text; hygiene | report only | S |
| 1.23 | LOW | `src/core/snapshot.js:20-102` | the snapshot decoders do not check shape | see 3.8 (one client-side validation covers both) | BACKLOG (client) | S |
| 1.24 | LOW | `src/core/deploy.js:8,27` | `ORIGINS` has `https://andrei-danilin.github.io` (every Pages site of the account) | already in the BACKLOG farewell row | report only | S |
| 1.25 | LOW | `online/src/protocol.js:66-70,122-128`, `src/client/fx.js:54` | looks and gear are self-declared; `popWords` looks up a key sent by the server without `Object.hasOwn` | trusted-client design; defence in depth | report only | S |

Also found here and listed in area 5: **H1** (`game.js:265`; found by S).

### Area 2 — client UI

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 2.1 | HIGH | `src/client/input.js:159` | `padLost` calls `setMode("pause")` over an online level | **H3** | SPEC-068 | C |
| 2.2 | HIGH | `src/client/errors.js:109-113` | the Oops card pauses an online level and offers "Restart level" | **H4** | SPEC-068 | C |
| 2.3 | MEDIUM | `input.js:162`, `ui/online.js:146-150` | pad A on "Join" opens a text field that no pad button can close | a pad-only player is stuck until a mouse click | BACKLOG (client) | C |
| 2.4 | MEDIUM | `input.js:59-64` | story screen: no key switches from chapters to "How to play" | keyboard-only players cannot reach it | BACKLOG (client) | C |
| 2.5 | MEDIUM | `ui/grownups.js:123,143,150,155,162,171,198` | sub-views mark their exit `data-act="back"`; `cardCancel` looks for `close` / `data-back` | Escape, pad B and Android Back do nothing on every sub-view | BACKLOG (client) | C |
| 2.6 | MEDIUM | `flow.js:250`, `warm.js:13-17` | the known "Next" hitch (100–270 ms GPU) | kept (BACKLOG row of SPEC-040); a cheap partial step is named | BACKLOG (client) | C A |
| 2.7 | MEDIUM | `ui/text.js:154-298` and callers | the row-layout helpers (`pRows`, `noteRows`, `titleRows`, `sideFit`, `fitLine`, `clipRows`) are not memoised; "How to play" runs up to ~40 layouts per frame | thousands of short strings per frame on weak phones; contradicts architecture.md "a menu screen measures no text after its first frame" | simplify | A |
| 2.8 | MEDIUM | `ui/level-preview.js:23-30`, `preview-data.js:14,25` | up to 8 preview canvases (≈1.4 MB each) stay alive through play; the perf overlay does not count them | 4–11 MB of hidden backing stores on a phone | simplify | A |
| 2.9 | MEDIUM | `src/client/move.js:58` (via `save.js:126,161,199`) | a deeply nested unknown field in a `#move=` save or a parents' code makes every `queueSave` throw (Node/V8); not reproduced in Chromium | an Oops card per coin; **must-fix class, cheap guard** | SPEC-066 | S |
| 2.10 | MEDIUM | `ui/grownups.js:46-60` | the parents' gate passes 1 in 4 random taps; ✕ then reopen gives a new question with no wait | opens erase/import/restore and the share sheet; **HIGH when purchases are on** | BACKLOG (security before Play) | S |
| 2.11 | MEDIUM | `src/client/entitlement.js:26-37`, `debug.js:195` | the client trusts the entitlement (`?full=1`, a stored record, `__bb.entitlement.set`) | none today; SPEC-055 | BACKLOG (security before Play) | S |
| 2.12 | MEDIUM | `ui/grownups.js:98-114` | no privacy policy in the app (no text, no link) | Google Play (Families, Data safety) | BACKLOG (security before Play) | S |
| 2.13 | LOW | `grownups.js:160-167`, `:235` | `showCopies`/`restoreAndShow` reopen a closed page after the await; `eraseAll().then(reload)` has no rejection handler | a ghost page; a silent failure | report only | C |
| 2.14 | LOW | `errors.js:114`, `tutorial.js:17` | Oops → Home during a tutorial leaves the module-level `tutorial` set | the next "How to play" runs first-launch steps | report only | C |
| 2.15 | LOW | `ui/draw.js:49`, `input.js:315,357` | art `iconButton` has no id, so two id-less buttons match as the "same gesture" | press fullscreen, slide onto pause: pause fires | report only | C |
| 2.16 | LOW | `screen.js:106`, `net.js:55,296`, `perf.js:63`, `ui/online.js:253` | debug URL parameters are live in production; `?server=staging` is copied into share links | a link can put a child on staging (unreleased code, Workers Logs on) | BACKLOG (security before Play) | C S |
| 2.17 | LOW | `index.html:63-66` | `needsInternet` still blames three.js and asks for internet | misleading text, four languages | report only | C |
| 2.18 | LOW | `index.html:72-75` | the boot script indexes `BOOT_TEXT[l]` with the stored lang (`constructor` throws) and reads `localStorage` directly | a tampered lang kills `__bbBoot` | SPEC-066 | S C(area 6) |
| 2.19 | LOW | `input.js:69-73,211-220` | no keyboard or pad path to buy in the shop | a pad-only kid cannot buy | report only | C |
| 2.20 | LOW | `flow.js:149` | `settledGame` keeps one old game in memory | small heap | report only | C |
| 2.21 | LOW | `ui/artdraw.js:39-68` | `textArt` segments each label twice per frame | steady garbage | simplify | A |
| 2.22 | LOW | `fx.js:33,35,42`, `ui/screens.js:90`, `ui/draw.js`, `ui/hud.js`, `ui/minimap.js`, `ui/text.js:156` | per-frame allocation in the play and menu draw paths | GC pauses in the frame p95 that `adaptive.js` reads | simplify | A |
| 2.23 | LOW | `ui/map.js:47-88,161,226-264` | the map layout (`stopRects`, `keepRects`, the cache key) is recomputed every frame | 60 times a second while the map is open | simplify | A |
| 2.24 | LOW | `update.js:19-34` | `check()` gives up after 3 s with no retry; `reg.waiting` is checked once | the "new version" note can be missing for a whole session (the client half of the BACKLOG row on a waiting worker) | BACKLOG (saves/SW) | A |
| 2.25 | LOW | `main.js:138-145` | the first-run sequence is six guarded `if`s with repeated DOM queries every frame | easy to order wrongly; per-frame `getElementById` | simplify | A |
| 2.26 | LOW | `ui/screens.js:99-102`, `devices.js:27-30`, `input.js:105-107` | five inline styles written per frame while the name field is open; `getBoundingClientRect` per pointer move | layout thrash on weak phones | simplify | A |
| 2.27 | LOW | `ui/hud.js:4,10` | two imports from `../flow.js` | nit | simplify | A |
| 2.28 | LOW | `move.js:44-45,56-62` | `#move=` is imported silently on a device with no progress and never expires; typed names do not count as progress | a link plants names (cleaned) | report only | S |
| 2.29 | LOW | `debug.js:118,134,178,193,195` | `window.__bb` (gate answer, raw messages, entitlement) is installed in production (hard rule 6) | devtools only | report only | S |
| 2.30 | LOW | `names.js:12-16` | `cleanName` keeps bidi and zero-width characters | a name can draw reversed on its own device | report only | S |

### Area 3 — 3D

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 3.1 | HIGH | `src/client/three/tier.js:25`, `setup.js:72-76`, `look.js:177`, `adaptive.js:73` | a step-down to `low` switches the shadow type `pcf` → `basic` mid-play: every program recompiles and cached materials outside the scene keep the old program | **H5** | SPEC-069 | C A |
| 3.2 | MEDIUM | `three/map3d.js:186-187,309` | `builtKey` is set before the build and the geo scope has no `try/finally`: a throwing builder leaves a half-built map that is played, and a dead scope shares geometries | a half-built level until the next one | SPEC-069 | C |
| 3.3 | MEDIUM | `three/tier.js:29-36`, `setup.js:60-69` | a pending tier is applied during the pause that a context loss causes; the canvas is swapped before the new renderer exists | a card that cannot be dismissed; a blank screen if `new WebGLRenderer` throws | SPEC-069 | C |
| 3.4 | MEDIUM | `three/rain3d.js:31-49,63-69` | every coin mesh of the rain is built in its first frame (about 200 geometries, +300 draw calls) | a hitch at the end of every boss win | BACKLOG (3D/audio) | A |
| 3.5 | MEDIUM | `three/previews.js:29-35,47-50,86` | preview models are not merged: dozens of draw calls per model, three panels redrawn every frame | an idle screen as heavy as a game frame on a phone | BACKLOG (3D/audio) | A |
| 3.6 | MEDIUM | `ui/online-slots.js:92-97`, `previews.js:32,86,104`, `online/src/room.js:375,128` | a changed look re-renders that slot's hero picture at once; a griefer can send ~59 `setLook` a second | every other phone in the lobby builds a model, renders and reads back per change | BACKLOG (online) (the lower limit of SPEC-072 for non-input messages reduces it) | S |
| 3.7 | MEDIUM | `scripts/vendor-three.js:22-27` | the vendored three.js is jsDelivr's on-the-fly minified output, tied to nothing the lockfile verifies | the only third-party code every device runs | BACKLOG (CI/scripts) | S (also area 7) |
| 3.8 | MEDIUM | `three/worlditems3d.js:70,80`, `sync.js`, `rain3d.js:69`, `online/play.js:187-190`; `fx.js:58` (sfx `delay`), `predicted.js:88-98` (`pk`), `play.js:54` (look indexes) | the client trusts snapshot lists and events: an unknown shot kind throws every frame; no list caps; an unchecked `delay` goes into `start()` | only a wrong server can trigger it; defence in depth | BACKLOG (client) "snapshot shape checks" | S |
| 3.9 | LOW | `three/previews.js:92-112` | `renderHeroPicture` restores the render target in straight-line code, not `finally` | an exception leaves the screen drawing into the target | report only | C |
| 3.10 | LOW | `three/setup.js:60-69` | `old.dispose()` leaves its listeners on shared materials | one old renderer's JS state kept per MSAA change | report only | C |
| 3.11 | LOW | `three/rain3d.js:16,21` | the coin face texture is cached even if the sprite was not loaded | a stand-in coin until reload | report only | C |
| 3.12 | LOW | `three/sync.js:337,344`, `tricks3d.js:134` | tree/bush fades and the truck turn step per frame, not by `dt` | 120 Hz screens fade twice as fast | report only | C |
| 3.13 | LOW | `three/sync.js:90,124,44,283,334,341`, `rain3d.js:63`, `camera.js:68-118` | per-frame allocation: Sets built every frame, `Color.set(string)`, closures | steady GC garbage | simplify | C A |
| 3.14 | LOW | `three/houses.js:20-56` vs `houses-worlds.js:109-120,258-273` | the classic houses repeat the world builders; `K.planks - 1` unguarded | maintenance; a RangeError path | simplify (closes the BACKLOG row of SPEC-044) | C A |
| 3.15 | LOW | `three/sync.js:52-88,105-161`, `materials.js:120-129` | star, kiss and item geometries are rebuilt per spawn | small hitches | report only | A |
| 3.16 | LOW | `three/sync.js:56-59,82-86` | pickup hover rings cast shadows | one wasted draw per item | report only | A |
| 3.17 | LOW | `three/previews.js:97`, `ui/online-slots.js:94-96` | the hero target always uses 4× MSAA with a synchronous read-back, five in the lobby's first frame | a lobby hitch on weak phones | report only | A |
| 3.18 | LOW | `look.js:177`, `map3d.js:253,279`, `batch.js:96-104` | the `low` tier keeps the full shadow pass incl. decor outside the fence | the biggest cost left on weak phones | report only | A |
| 3.19 | LOW | `three/materials.js:184-189` | the 1920×1280 ground canvas (~13 MB) is the same on every tier | memory on `low` | report only | A |
| 3.20 | LOW | `three/characters.js:228-236`, `themes.js:276-284`, `setup.js:2`, `docs/architecture.md:126` | cloak materials leak on dispose; `goalNetMat` skips `sharedTex`; the setup.js leaf comment is wrong | small | report only | A |

### Area 4 — audio

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 4.1 | MEDIUM | `sw.js:383-384`, `scripts/audio.js:316,323` | `audioFetch` reads only this version's audio and tracks caches; the previous ones are kept and never read | a track played before a `SW_BUILD` bump plays `theme` offline instead | SPEC-070 (the previous audio and tracks caches become the offline fallback; one previous generation of every cache stays for rollback) | C A |
| 4.2 | MEDIUM | `src/client/audio/sfx.js:54,44` | `loadSfx` runs once; a failed manifest or file is never retried | silent sounds for a whole session after a flaky first load | BACKLOG (3D/audio) | C A |
| 4.3 | MEDIUM | `look.js:419`, `sfx.js:21`, `scripts/audio.js:301`, `tests/perf.spec.js:604` | the decoded-memory budget has ~7 % headroom (15.8 of 17 MiB) and only a rendered test checks it | one more jingle breaks it; the author sees it only on CI | BACKLOG (3D/audio) | A |
| 4.4 | MEDIUM | `sw.js:358-364,385-387` | every Range request copies the whole cached track twice | transient memory spikes in the worker | BACKLOG (3D/audio) | A |
| 4.5 | MEDIUM | `src/client/fx.js:58` | the `delay` of an `sfx` event from a snapshot is not checked | see 3.8 | BACKLOG (client) | S |
| 4.6 | MEDIUM (licence) | `audio/src/SOURCES.md:9-10`, `THIRD_PARTY_LICENSES.md:35` | the ElevenLabs plan of all effects, loops and jingles is "to confirm by Andrei" | the paid unlock makes the game commercial | BACKLOG (security before Play); For Andrei | S H |
| 4.7 | LOW | `sfx.js:81-104`, `input.js:163-169,282-289`, `sfx.js:81,135`, `soundloops.js:35-36`, `music.js:81` | sounds scheduled while suspended; `initAudio` not reached from cards or pad sticks; "sounds off" does not stop voices already playing; loops chatter at the hearing edge; the `error` listener ignores the active part | small audio faults | report only | C |
| 4.8 | LOW | `predicted.js:88-98`, `sw.js:373`, `scripts/audio.js:267-273`, `sfx.js:21` | non-string `pk`; `CACHE_TRACKS` also stores precached sounds; `gain` and `name` unchecked in the build script; a comment says a budget is checked at runtime | hygiene | report only | S |
| 4.9 | LOW | `tests/perf.spec.js:604-607`, `tests/switches.spec.js:106`, `tests/audio-offline.spec.js:115-141` | the decoded-byte test is not sample-rate normalised; no test for a looping sound at "off", a kept cache read, or a failed manifest | gaps | report only | C |
| 4.10 | LOW | `sw.js:244-245`, `scripts/audio.js:323`, `sound.js:131`, `docs/audio.md:38`, `docs/architecture.md:59,194`, `THIRD_PARTY_LICENSES.md:28` | any audio change refetches 3 MiB (BACKLOG row of SPEC-047 exists); per-frame allocation in `audioTick`; stale numbers and dates in docs | hygiene | report only | A S |

### Area 5 — online Worker and protocol

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 5.1 | HIGH | `online/src/room.js:106,175,466`, `sim.js:167`, `src/core/game.js:265` | a level never ends while the sockets stay open | **H1** | SPEC-072 | A S (area 1 S), H |
| 5.2 | HIGH | `online/src/limits.js:50-57`, `online/src/limiter.js:9-13`, `worker.js:34-36`, `room.js:143-146,211`, `online/src/stats.js:26-41`, `src/core/config.js:254-255` | one or two addresses can use up the Free daily Durable Object budget | **H7** | SPEC-072 (reduces it; Paid at the gate closes it) | S |
| 5.3 | HIGH | `online/src/room.js:282`, `sim.js:15,37-42`, `room.js:517` | a kid away at Start loses all his gear for the room | **H9** | SPEC-068 | C |
| 5.4 | MEDIUM | `src/client/online/play.js:137-143,164-165` | `showResult` never sets `ui.onlineDone`: the late online win screen's buttons do nothing | a kid stuck until the next level starts | SPEC-068 | C |
| 5.5 | MEDIUM | `online/play.js:95,154`, `net.js:32` | `net.awaitLobby` is a boolean: a hidden tab that misses a round stays on "playing…" for the next round | a kid frozen in round 2 | SPEC-068 | C |
| 5.6 | MEDIUM | `online/src/room.js:341-343`, `limits.js` (`MAX_MSG_RATE` 60) | a fixed one-second window of 60 messages counts inputs too (30/s normal): a Wi-Fi stall of ~1.2 s trips it, the kid is dropped | a hero that jumps and lost presses | SPEC-072 (token bucket with a burst) | C |
| 5.7 | MEDIUM | `src/client/online/net.js:178,201-221`, `play.js:91-101` | no liveness check on either end; a half-open socket freezes the kid for minutes | frozen friends, a hero that stands and gets pushed | SPEC-068 | C |
| 5.8 | MEDIUM | `online/src/room.js:493,466,512-531` | `endPlay` clears the game before code that can throw; a throw leaves `phase === "play"` with no game | a wedged room until everyone leaves | SPEC-068 | C |
| 5.9 | MEDIUM | `src/core/config.js:255` (`INPUT_STEPS`), `play.js:206-207` | 30 `input` messages a second per kid: 27 225 billed requests per room-hour; the Free plan carries 3.7 room-hours a day | decided: Workers Paid before Play (release gate); fewer messages stay an option | SPEC-072 (budget numbers) / release gate | A |
| 5.10 | MEDIUM | `online/src/worker.js:32`, `limits.js:62-67` | the per-IP key is the whole address: an IPv6 /64 gives 2^64 buckets (3 addresses of one /64 made 60 guesses in a minute) | the only brake on code guessing and the budget attack | SPEC-072 | S H |
| 5.11 | MEDIUM | `online/wrangler.toml:9,53`, `worker.js:95-97` | staging is public with an open `/metrics` and shares production's quota | curl loops on staging take production's day | SPEC-072 | S |
| 5.12 | MEDIUM | `online/src/worker.js:65-68,108,117` | the `POST /rooms` body is read before its size and before the rate limit | 100 MB bodies fill the isolate | SPEC-072 | S |
| 5.13 | MEDIUM | `src/client/flow.js:475-476`, `net.js:273-275`, `lobby.js:38` | the client trusts the result's `gain`, coin lines and the room code from the server | a server bug writes junk into a child's save | BACKLOG (online) | S |
| 5.14 | LOW | `room.js:329-332` | when the last connected kid drops, the level ends at once; a 2 s router blip loses a whole family's level | maybe a grace period | report only | C |
| 5.15 | LOW | `room.js:534`, `:331`, `:343,351`, `sim.js:92` | `Date.now()` twice in `settle`; `endPlay(false)` not awaited; two `ws.close` outside try; shed inputs drop a kiss press | small | report only | C |
| 5.16 | LOW | `room.js:279,470`, `net.js:204,216`, `predict.js:43-46` | a rejoin loses the RTT estimate for ≤ 4 s and replays the whole input log once (a teleport) | a hitch after a rejoin | report only | C |
| 5.17 | LOW | `net.js:226,273-275` | a creator whose first socket fails before `welcome` loses the owner key: the room is orphaned until its TTL | make a new room | report only | C |
| 5.18 | LOW | `room.js:25`, `src/core/snapshot.js:1`, `interp.js:6`, `docs/architecture.md:544`, `docs/server-capacity.md:150,188`, `tests/online/play.test.mjs:273-292` (the assertion that is true either way: `:286`) | stale comments ("60/20 = 3"; CORE_BUILD gate) and a test whose assertion is true either way | reader errors | report only | C A |
| 5.19 | LOW | `worker.js:36,79,97,127` | Durable Object stub calls have no try/catch: Cloudflare's own 500 reaches the client as "unreachable" | kids see "no internet" when the server is over budget | SPEC-072 | A |
| 5.20 | LOW | `room.js:366-373,501-509`, `protocol.js:161,171`, `sim.js:127,74`, `online/src/stats.js:26-41`, `src/core/snapshot.js:91-96`, `play.js:115-126` | hot-path costs: `before` stringified for every `input`; one stringify per socket; a `TextEncoder` per message; no delta snapshots; events pile up in a hidden tab; Stats writes the whole table | CPU and data per message | simplify (server hot path); the Stats batching is in SPEC-072 | A |
| 5.21 | LOW | `room.js:430,268`, `:366,323`, `config.js:254`, `config.js:242`, `room.js:423` | Remove bans only the token; one message after `hello` defeats the quick-drop release; 5-character codes; the entitlement claim (accepted until SPEC-055) | known limits R5, R2, R6 | report only (R5, R2) / BACKLOG (security before Play) (R6) | S H |

### Area 6 — saves, service worker, offline, CSP

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 6.1 | HIGH | `sw.js:390-395`, `:424,:426`, `:270` | `cacheFirst` uses `caches.match`: the older cache answers first | **H6** | SPEC-070 | C A |
| 6.2 | HIGH | `src/client/save.js:188-206`, no `storage` listener | two tabs: the last writer wins the whole save | **H8** | SPEC-071 | C |
| 6.3 | MEDIUM | `src/client/save.js:117-118,427-429,238,316-346` | `OWN_LISTS[k]` with `constructor` / `__proto__` makes `loadSave` throw (the game never starts) and `importSave` throw with `loading` stuck true; reproduced in Node | breaks hard rule 7; reachable from a `#move=` link or a code | SPEC-066 | S |
| 6.4 | MEDIUM | `save.js:126,199,141` | a deeply nested unknown field makes `JSON.stringify` throw in `queueSave` (Node: ~4 800 levels; **not reproduced in Chromium**) | cheap guard; see section 2 | SPEC-066 | S (H: not reproduced) |
| 6.5 | MEDIUM | `save.js:160`, `names.js:20-24`, `outfits.js:49-50`, `save.js:130-134,108` | unknown inner keys of `names` / `outfits` and out-of-range levels (same version) are not written back | a rollback loses newer data (hard rule 7) | SPEC-066 | C |
| 6.6 | MEDIUM | `sw.js:284,306-318,369-379,242-246` | long `waitUntil` work keeps the old worker busy; the new one waits 60 s or more | the likely cause of the BACKLOG row "SW waiting on weak phones" | BACKLOG (saves/SW) | C |
| 6.7 | MEDIUM | `sw.js:271,270` | the previous audio and tracks caches are kept and never read (and, until 6.1 is fixed, the previous assets cache answers first) | up to 16 MB of storage nobody uses; rollback needs one previous generation, so nothing is deleted: SPEC-070 reads them (offline fallback) | SPEC-070 | A |
| 6.8 | MEDIUM | `sw.js:225,237` | the install refetches every module and three.js (`cache: "reload"`) on every deploy and on first visit | 1.7–2.5 MB per device per release | BACKLOG (saves/SW) | A |
| 6.9 | MEDIUM | `save.js:48,60-75,93,161-166,240-247,260-265,426-430,490` | each top-level save field is wired by hand in 6–8 places; the file has 9 jobs | a missing place changes behaviour silently | simplify | A |
| 6.10 | LOW | `progress-rules.js:112,96`, `save.js:122` | an unknown `lastWorld` of a newer save is rewritten to `park` | rollback detail | SPEC-066 | C |
| 6.11 | LOW | `move.js:54-58`, `save.js:180` | with `saveOff` the `#move=` fragment is removed and the moved progress is lost on close | a failed move leaves no trace | report only | C |
| 6.12 | LOW | `tests/pwa.spec.js:372-397` | "a sprite-only update keeps the code cache" never checks the bytes served | 6.1 passes it | SPEC-070 | C |
| 6.13 | LOW | `sw.js:294`, `:408` | the shell is cached under the full URL: a room code (`?room=`) becomes a cache key | codes kept on the device; ~22 KB a time (R11, `test.fail`) | SPEC-070 | S H |
| 6.14 | LOW | `sw.js:199-201`, `:358-364` | content caches are named with `SW_BUILD`; `sliceOf` copies a track | refetch and memory | report only | A |
| 6.15 | LOW | `save.js:197-200,141` | `queueSave` builds the text per call | cheap now | simplify | A |
| 6.16 | LOW | `move.js`, `main.js` (`initMove`), `CFG.MOVE_MAX` | the move code stays after the farewell | dead code later | simplify (extends the BACKLOG row for `FAREWELL_DAYS`) | A |
| 6.17 | LOW | `sw.js:26`, `docs/architecture.md:600`, `tests/modules.spec.js:565` | a stale comment; the 900-line guard counts lines but `i18n.js` (80 KB), `look.js`, `config.js` grow sideways | hygiene | report only | A |
| 6.18 | LOW | `move.js:85-91`, `scripts/farewell/page.html:118`, `docs/server-privacy.md:79` | a fresh device imports `#move=` without the gate; typed names travel in a URL fragment; "we do not ask for your name" does not match the name field | privacy text | BACKLOG (security before Play) (privacy) | S |
| 6.19 | LOW | `scripts/site.js:21,30`, `scripts/csp.js:95`, `v1-2d/index.html:116,121` | v1 is published on the game's origin with no `script-src` and writes `bebebe-lang` | the old key is written; not exploitable | report only | S |
| 6.20 | LOW | `scripts/csp.js:87-93`, `net.js:56-60,295-296` | the live header policy keeps the staging server; `?server=staging` is honoured | see 2.16 | BACKLOG (security before Play) | S |
| 6.21 | LOW | `sw.js:327,391,429` | `caches.match` is not limited to `bebebe-*` caches | harmless on this origin | report only | S |
| 6.22 | LOW | `progress-rules.js:168`, `save.js:246` | a stored entitlement record is trusted once enforced | SPEC-055 | BACKLOG (security before Play) | S |

### Area 7 — scripts, CI and the security jobs

| # | Sev | file:line | What | Why it matters | Decision | By |
|---|---|---|---|---|---|---|
| 7.1 | decision input | `scripts/ci-plan.js:42`, `docs/release.md:154,190` | "the whole suite once per spec" does not hold: ~300–350 billed minutes a spec | **D1**; the number behind going private | BACKLOG (CI cost); For Andrei | A |
| 7.2 | MEDIUM | `scripts/release-scope.js:70-73,90-100`, `docs/release.md:55` | the `deploy-site` guard checks only the core; `server=skip` with a change in `deploy.js` or `online/` lets the site run ahead of the server; the docs say it is stopped | wrong sequence on a hand override | BACKLOG (CI/scripts) | C |
| 7.3 | MEDIUM | `tests/shards/times.json`, `scripts/shards.js:50`, `tests.yml:205` | the shard plan is stale: 177–200 of 992 tests have no time; real shards 373–844 s against a plan of ~490 s; wall time 13–14 min (target 10) | a shard timeout is a red close run | BACKLOG (CI/scripts) | C A |
| 7.4 | MEDIUM | `tests/houses.spec.js:125-126` | one test takes 244 s (30 level builds) | it floors the slowest shard | BACKLOG (CI/scripts) | A |
| 7.5 | MEDIUM | `scripts/ci-minutes.js:42,46,49` | the budget tool misses `security.yml`, limits to 300 runs per workflow and takes more than 600 s for 14 days | the 2 000-minute decision rests on it | BACKLOG (CI/scripts) | A C S |
| 7.6 | MEDIUM | `tests.yml:23-24`, `maintenance.md:85` | Dependabot PRs run the full suite and again in the maintenance close run: ~100 min a push | wasted minutes | BACKLOG (CI/scripts) | A |
| 7.7 | MEDIUM | `tests/online.spec.js` (2 794 lines) and other spec files over 900 lines | the 900-line rule applies to `src/` only | big files churn the shard plan | BACKLOG (CI/scripts) (the SPEC-013 split row stays) | A |
| 7.8 | MEDIUM | `.github/rulesets/*.json` (API `rulesets` = `[]`) | neither ruleset is applied: master can be force-pushed, tag `v1.0.0` moved | the rollback assumes tags never move | For Andrei (two `gh api` commands); a gate line | S |
| 7.9 | MEDIUM | `release.yml:158-159,183-184,218-219,229-230` | the Cloudflare secrets are repository secrets, readable by any branch's workflow | a branch with a new step can send them out | BACKLOG (security before Play); For Andrei | S |
| 7.10 | MEDIUM | `release.yml:34-37,78,277-306` | the `ref` input takes any branch, and `farewell` deploys with no tests | an unmerged branch or a fork PR head could be deployed | BACKLOG (CI/scripts) | S |
| 7.11 | MEDIUM | `scripts/vendor-three.js:22-28` | no integrity check of the vendored three.js | see 3.7 | BACKLOG (CI/scripts) | S |
| 7.12 | MEDIUM | `scripts/serve.js:90,81` | the dev server listens on every interface and serves `.git/` and `.claude/` | anyone on the same Wi-Fi can read the repository | BACKLOG (CI/scripts) | S |
| 7.13 | LOW | `scripts/fake-clients.js:39-48`, `tests/online/harness.mjs:160`, `tests/helpers.js:292,301-303`, `scripts/load.js:219` | no join timeout; literals for the protocol and the grid; `load.js` exits 0 on a failed run | smoke fails late; wrong numbers | report only | C |
| 7.14 | LOW | `tests.yml:69-119,151-198,230-264`, `balance.yml`, `release.yml:263-271`, `package.json:14` | a quick run is 7 jobs; the Playwright setup is copied three times; every shard runs `--list`; the online job is the critical path | ~2 billed minutes a run; maintenance | simplify (CI) | A |
| 7.15 | LOW | `reports/test-times.md`, `tests.yml:15-17`, `CLAUDE.md` step 4/Dependabot vs `maintenance.md:85` | stale report; two docs disagree on the Dependabot path | reader errors | report only | A |
| 7.16 | LOW | `release.yml:154,179,212,76,146…`, `security.yml:101,180-182,204`, `tests.yml:194`, `scripts/ci-minutes.js:10`, `package.json:30` | install scripts in the deploy jobs; `persist-credentials`; unpinned Semgrep packs; gitleaks config from the branch; `issues: write` on branches; `shell: true`; `npm install` in setup; Chromium download not pinned | accepted risks and hygiene | report only | S |

## 4. Follow-up specs

AC 5: the fix list is far over a day, so every one of the nine HIGH findings became a spec (the CI bill D1 is a decision input and has none). Andrei numbered them from SPEC-066 (064 and 065 are taken). After SPEC-057 the run executes them in this order (Andrei): the save bugs first (SPEC-066, then SPEC-071), then SPEC-067, 068, 069, 070, then the server cost limits (SPEC-072). The spec numbers stay; the **Order** column is the order of running. The gate needs all seven merged (or each HIGH closed another way, written in the gate's evidence).

| Order | Spec | Title | Tier | Fixes |
|---|---|---|---|---|
| 1 | SPEC-066 | save-hardening | M | the two must-fix MEDIUMs (6.3, 6.4 = 2.9) and 6.5, 6.10, 2.18 |
| 2 | SPEC-071 | saves-two-tabs | M | H8 |
| 3 | SPEC-067 | lag-comp-real-step | S | H2 (1.1, 1.2) and 1.3 (the kind-walk part first checks the never-re-recorded baseline and may be split out) |
| 4 | SPEC-068 | online-play-safety | M | H3, H4, H9 and 5.4, 5.5, 5.7, 5.8 |
| 5 | SPEC-069 | tier-switch-no-recompile | S | H5 and 3.2, 3.3 |
| 6 | SPEC-070 | sw-fresh-assets | S | H6 and 4.1, 6.7, 6.12, 6.13 |
| 7 | SPEC-072 | server-cost-limits | L | H1, H7 and 5.6, 5.9, 5.10, 5.11, 5.12, 5.19 (on the Free plan: idle end, cheap refusals, "resting"; the quota risk stays until Paid, R15) |

## 5. The deep checks

Details, commands and tables: `reports/prerelease-checks-2026-12.md`. Summary:

**Protocol fuzzing** (`tests/online/fuzz.test.mjs`, a real Worker under `wrangler dev --local`). 16 message types × random, mutated, truncated, oversized, wrong-type, nested and binary messages. Run of `FUZZ_ITER` 100 (the CI default is now 25, about 400 messages): 1 602 messages in 23 s, answer time p50 30 ms, p95 89 ms; answers `badMessage` 612, `badJson` 281, `tooBig` 123 (each followed by close 1009), `unknownType` 38, `badPhase` 49, `badSlot` 24. Four long runs (up to 48 000 messages in 20 minutes, 5 625 reconnects): no crash, no close code 1011/1006, no exception printed, every room still answers. Floods: 3 s at 50 messages/s is fine; a burst of 300 is closed with 1008 after 60; frames up to 4 MiB are answered `tooBig` and closed. Memory of the local server grows 55 KB per new fake address (a Limiter each; Cloudflare evicts idle objects) and stays flat during a flood of one room. The Worker's own machine stalled 4–10 s in several long runs, also in the control run with only pings: the machine, not the Room. **Anomalies: none.**

**Abuse** (`tests/online/abuse.test.mjs`, 15 tests). The code space is 31⁵ = 24.8 bits; one address guesses 28 800 codes a day (one specific room in 1.4 years; any of 1 000 live rooms in 12 hours). The join limit counts every attempt before the room lookup. Owner-only messages from a guest: all 7 refused. A token after `REJOIN_TIME` is a new kid; a token of another room is a new kid. `Origin` from a stranger's page is refused. A forged `full` entitlement is accepted until SPEC-055 (R6). Known limits recorded, not fixed here: the limiter is keyed by the whole address (5.10), hello-then-silent holds a slot as long as the socket stays (R5), a removed kid without his token comes back (R5), and the reproduced HIGH, a level that never ends (H1).

**Client input surfaces** (`tests/input-surfaces.spec.js`, 21 tests; the one defect it found, `owned.constructor` as an array, is three `test.fail` tests for SPEC-066): 11 URL parameters, all live in production (there is no `?debug` switch); hostile values tested for each; `#move=` with prototype-pollution keys at every level, wrong types, out-of-range numbers, 60 KB strings, 30 000-deep nesting, a forged entitlement, newer versions: no throw, no pollution, a playable game, the device keeps its own entitlement. 15 shapes of a corrupt main save and every copy broken in turn: the game opens, the broken text is kept in `-broken`. No HTML or code sink from the network or a save (`innerHTML`, `eval`, `new Function`, string timers: none). **One defect** (no longer "0 defects"): `progress.owned.constructor` as an array makes the stored-save loader, `importSave` and the `#move=` import throw (6.3; SPEC-066). Semgrep with the project rules: 0 findings; with the registry packs: 24 findings, none ERROR.

**Service worker** (`tests/sw-hardening.spec.js`, 6 tests): rollback to the previous build and forward again works offline and downloads nothing; no runtime writes for versioned modules; the online origin is never cached. One LOW defect: the shell is cached under every query string (R11, 6.13).

**Soak** (`scripts/soak.js`, 30 minutes of autopilot on the phone profile 667×375 at 2×, quality pinned to `medium`, six worlds in turn with menus between and an online room every 5th minute, on a shared Windows machine with an Intel GPU): geometries 160–196, textures 6, programs 26–29, listeners 40/41, DOM nodes 170–176 and the decoded sprite cache 202: all flat; frame interval p95 16.7–16.8 ms (60 fps); no page error. **Borderline:** JS heap after GC +8.3 % on average from cycle 2 to cycle 5 (park +10.5 %, city +5.5 %), +0.13 MB a minute and not flattened, cause not found (two 10-minute follow-ups found +0.3 and +0.85 MB with no single culprit); the JS cost of a frame is inconclusive (median of the six p95s 7.9 → 11.0 ms, not monotone per world; the machine was shared; the script's per-world rule says FAIL). The soak is repeated on a quiet machine at the gate (`docs/process/release-gate.md`).

**Licences.** The only third-party code that ships is three.js r187 (MIT; the licence text ships beside it; `THIRD_PARTY_LICENSES.md` matches). No font file ships. Music (Suno Pro, paid) matches `audio/src/SOURCES.md`. **Open, for Andrei:** (a) the ElevenLabs plan of all sound effects, loops and jingles is still "to confirm" (the free tier does not allow commercial use); (b) how the pictures in `art/` were made is written nowhere in the repository (Google Play asks whether content is AI-generated). No licence incompatible with a proprietary store game was found. `THIRD_PARTY_LICENSES.md` dates differ from `SOURCES.md` (4.10).

## 6. What was not checked, and why

- **A real phone, WebKit, iOS Safari, Firefox.** Every browser check ran in Chromium on one desktop GPU. The deep-nesting save guard (6.4) was not reproduced in Chromium and was not tried in WebKit.
- **The real Cloudflare edge.** `wrangler dev --local` is the same runtime with no real eviction, no real quota and no billing. The cost side (H1, H7) is reasoned from `docs/server-capacity.md` and `reports/prerelease-checks-2026-12.md`, not priced against an invoice. The Room's CPU at 30 Hz on Cloudflare stays an open post-release check.
- **Cloudflare account state:** the token's scope, whether `IP_SALT` and `METRICS_KEY` are set and strong, permessage-deflate on the live socket.
- **A hostile server** (the client against a Worker that sends garbage); the client trusts the three configured servers (3.8).
- **Memory of one Room** (not observable from outside) and the soak's heap drift cause (S1).
- **The Android wrapper and the purchase** (SPEC-054 / 055 / 056 / 061) do not exist yet; their gate is SPEC-056 AC 13.
- **The live `_headers`** (only the generator was read) and the scope of the repository settings beyond the `gh api` calls listed in area 7.
- **Semgrep CE exactly as the CI job runs it**: run by hand with the installed version (10 rule timeouts of one pack on a loaded machine).

## 7. The backlog's technical items (AC 4)

| Item (BACKLOG row) | Result |
|---|---|
| the core's named server API (SPEC-011 review) | **moved to the simplify list** (`2026-12-simplify.md` S-C3): the surface is 312 names, the server uses 22 |
| the classic houses builder (SPEC-044) | **moved to the simplify list** (S-3D1) |
| the `endActions` table (SPEC-013 review) | **moved to the simplify list** (S-CL1); it lives only in the client (`flow.js`, `ui/win.js`, `online/play.js`); SPEC-068 touches the same paths and must not add scattered `ui.onlineResult` checks |
| the shared `paintStop` (SPEC-046 review) | **closed**: done in SPEC-050 and verified (`ui/stop.js:60-123`, used by `ui/map.js` and `ui/online-map.js`); the row was already struck |
| saves in two tabs (SPEC-025) | **moved to SPEC-071** |
| the service worker waiting on weak phones (SPEC-040) | **kept, with a cause**: long `waitUntil` work (6.6) and the update note's 3 s check (2.24); needs a device check |
| the "Next" level hitch (SPEC-040) | **kept** (2.6): needs a second map group; one cheap partial step named |
| CI time margin (RR-81, SPEC-039) | **kept and widened**: wall time is 13–14 min against 10; the stale shard plan, the 244 s `houses` test, Dependabot runs and the cost numbers are BACKLOG rows (7.1–7.7) |
| the known-flaky test list | **closed**: `specs/BACKLOG.md` has no "Known flaky test:" row; the one flaky row (`tests/back.spec.js:203`) was fixed in SPEC-038. In the last 60 Tests runs the only repeated red was `tests/online-feel.spec.js` "AC 3 / 7: the lag lab…", fixed by ccf1665 and green in all 8 runs since. One test to watch, not enough for a row: `tests/online.spec.js:1886` "a deploy restarts the server mid-lobby…" (red once). So the rerun rule of workflow step 8 applies to no test today. |

## 8. LOW findings

The LOW findings are only in the area tables above (decision "report only" or a list). They are not copied into BACKLOG.

## 9. For Andrei

1. **Apply the two rulesets** (nobody has: the API lists none). Master can be force-pushed and tag `v1.0.0` can be moved today.
   ```
   gh api -X POST repos/Andrei-Danilin/bebebe-game/rulesets --input .github/rulesets/master.json
   gh api -X POST repos/Andrei-Danilin/bebebe-game/rulesets --input .github/rulesets/tags.json
   gh api repos/Andrei-Danilin/bebebe-game/rulesets          # must list master and tags
   ```
2. **Optional, before the Play release:** move `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` into a GitHub environment `production` that only `master` may deploy to, and add `environment: production` to the three deploy jobs (7.9). Today any branch's workflow can read them.
3. **Confirm the ElevenLabs plan** of the sound effects (SPEC-047 and SPEC-052 batches) and write plan name and dates into `audio/src/SOURCES.md` and `THIRD_PARTY_LICENSES.md`. Say how the pictures in `art/` were made, and write it where the audio sources are written.
4. **The privacy text.** The app has none (2.12). The policy text for the store comes from `docs/server-privacy.md`, which says "we do not ask for your name" while the game has a name field (6.18): reword it, then put the text in the grown-ups page, in four languages, behind the gate.
5. **The CI cost numbers.** Since SPEC-058, 2 099 billed minutes in 19 hours (D1). The private-repository plan has 2 000 minutes a month. Decide how to go private (cheaper partial runs after a red close, quick runs for Dependabot, fewer full runs) before you do.
6. **Money for the server.** Free is a hard cap shared by staging and production (H7). You decided: stay on Free until the Play release; before production switch to Workers Paid ($5 a month), set a Spend Management limit on Durable Objects only ($10 over included usage), and a budget email alert at $5. The exact dashboard steps are in `docs/process/release-gate.md`. A run never changes billing.
7. **Who runs the security-reviewer** on specs that touch the Worker, the protocol, storage, the service worker, the CSP or purchases: you decided it is part of the review of those specs (`docs/process/simple-code.md` §6, `docs/process/orchestration-rules.md`). The quarterly review stays.
8. **A quiet machine.** Run `node scripts/soak.js` once on a machine with nothing else running before the gate (the borderline heap number).
