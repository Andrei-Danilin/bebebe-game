# Tests and CI

What the test suites check and how, the shared test helpers and fixtures, the test environment, the lint / type / quality gates, and the CI workflows (shards, quick and full runs).

Part of the code map: [architecture.md](../architecture.md).

## Tests and CI

### Checked screen sizes

- The smallest checked size is **640×360** (small Android phones). **667×375** is the smallest iPhone that runs the game (the iOS 16.4 floor). 568×320 is no longer required and no test checks it (Andrei's decision); the code that exists only for it stays.
- Locally the phone layouts run at 667×375 only (`-g "667"`); CI runs every size.

### Languages

- `LANGS` in `tests/helpers.js` (= `__bb.LANGS`, `["en", "es", "pt", "ru"]`): every fit and coverage loop goes over it (in a page: `window.__bb.LANGS`). Tests key texts by `__bb.lang`, never by `<html lang>` (that is `pt-BR` for `pt`).
- `tests/i18n.spec.js` checks the keys, function shapes and counts of every language, `STORY`, every name object, Portuguese plurals, `detectLang`, a first launch with a browser locale, and the globe cycle.
- Its **leak test** draws every menu screen, the story scenes and a level in Portuguese (phone 667×375 and desktop 1280×720). It splits every `fillText` / `strokeText` into words and fails on a word that only the en / es / ru texts have (or any Cyrillic letter), and on any `textOverflows` entry at ×1.15. Every wardrobe name must fit its row (en, pt).

### Story text matrix

`tests/storyfit.spec.js` (about 20 s locally on the GPU):

- One rendered phone page (`?phone=1`) is resized over 640×360 … 932×430 and one desktop page over 960×540 … 1920×1080.
- Per size one `evaluate` draws every case synchronously with **`__bb.drawNow()`** (= `drawUI(T)`; in `SIM_DRAWN`): 4 languages × font scales 1 and 1.15 (`STORYFIT_SCALES` overrides) × every Story chapter (fresh save and all-won save) × every scene page.
- It checks: the text box is off `picBox`, off every button and every other hudRect; `rowsAt`'s hudRect `rows` joined equal the source text; `size` is at least the floor; `fit`; bubbles inside the picture (own bubble inside its panel, its words inside it at ×1); the 640×360 size is smaller than the 932×430 size.
- Two more tests (`shareSteps`) widen the text with `TEXT_TEST_SCALE` 1 → 12 and check the steps: the picture share only drops and never below `STORY_PIC.min` (phone, desktop chapter), the desktop caption takes more than `scene.lines` rows, the picture keeps `minH`, and an unfit text is in `textOverflows`.

### Core tests in Node

- `tests/core/*.test.mjs` and `tests/audio/*.test.mjs` (the audio pipeline and manifest; ffmpeg tests skip without ffmpeg) run with `node --test` (`npm run test:core`), never by Playwright (`playwright.config.js` `testMatch: "**/*.spec.js"`). They need no dependency.
- They play whole headless games at the fixed step (Park 1 to a win, a 5-player Winter 18 game), check determinism (same seed and inputs give the same `g.events`), instances side by side, plain data, slots, input slots, results and practice.
- `determinism.test.mjs` plays fifteen fixed games against `tests/fixtures/determinism.json` (a re-recordable baseline).
- `tests.yml` runs them as its own `core` job, so a red core test fails the Tests run and blocks the merge and the deploy.

### Dad stall guard

`tests/stall/` (not in `npm run test:core`; about 1.5 min locally; the CI job `stall`):

- `detector.mjs`: `stallDetector()` + `observe(g)` after every step flags the Big One (`kind` in each report).
  - **Short:** for more than `CFG.BALANCE.STALL.TIME` s (3) of game time he stays within `STALL.MOVE_CELLS` cells (0.5) of where the window began while he is in `patrol` or `search` and is not stunned, red, slipped, resting after a push (`pushCd`), kind, turning to / looking after a hearing (`hearTurnT` / `hearLook`) or in the practice game 1 script.
  - **Long:** for more than `STALL.LONG_TIME` s (15) he stays inside the same radius in `patrol`, `search` and `look` together (this catches the look, short step, look loop of a boxed-in Dad), with the same exceptions. Its own cases: `tests/core/dad-unstuck.test.mjs`.
- `stall.test.mjs` plays every level of every world (6 × 20) with the careful and the reckless autopilot for `STALL.GUARD_TIME` s (120) each, 1 player + 4 bots, seeded, one test per world. It fails with world / level / style / seed / time / state / position / goal / lastSeen of every stall.
- `npm run test:stall` = `node --test --test-concurrency=1 "tests/stall/*.test.mjs"`. `STALL_WORLDS=school STALL_LEVELS=19,20` narrows it; `STALL_SALT=n` shifts the seeds to look for more.
- **Stuck runs in the balance report.** The core has no loss state, so `scripts/balance.js` flags a run (any pass) in which more than `STALL.STUCK_TIME` s (240) of game time pass with no heart taken (no `hug` event) as "stuck". `runLevel` returns the longest such stretch as `noHug`, the run's end included, so a time-out with a long no-hug tail counts and steady slow wins do not. The report has `stuckRuns` / `stuckTarget` as a target, a `stuck` list with seeds in `balance.json` and a "Stuck runs" section in `balance.md` (`tests/core/balance-stuck.test.mjs`).

### Two kinds of tests

- **Rendered** tests open the game normally (`openGame(page)`) and check what is drawn: HUD, menus, phone layouts, banners, the 3D map pieces, screenshots, sounds.
- **Sim** tests open it in sim mode (`openGame(page, { sim: true })`: no 3D, no 2D drawing, no audio, the frame loop does not play) and check logic and numbers only, advancing the game with `step()` / `__bb.update` / `__bb.simRun`.
- Sim tests: all of `balance.spec.js` and `i18n.spec.js`, the rule tests of `gameplay.spec.js`, the ledger / reward / wardrobe-data / save tests of `economy.spec.js`, the invariants (except the drawn shop), the generator tests of `levels.spec.js`, the names save test.
- Shared-page specs have two fixtures: `page` (a rendered `sharedPage()`) and `simPage` (a second `sharedPage()` in sim mode; a sim page draws nothing, so it may stay open next to the rendered one). `levels.spec.js`'s `levelPage` is a sim page; `names.spec.js` gets a fresh `simPage`.

### Waiting for a draw on a touch page

A touch device draws a menu's 3D and 2D layers about 10 times a second (`LOOK.MENU_FPS_TOUCH`), so a test that needs a draw waits with `frames(page)` (or `__bb.drawNow()` where it exists) or `nextDraw(page)` of `tests/helpers.js` (the next 2D draw, at most 120 frames). Never wait with a bare double `requestAnimationFrame`, which may see no draw at all. (SPEC-099)

### Sim guard

- In sim mode `frames(page)` and `page.screenshot()` (patched by `openGame` for sim pages) throw "sim mode: …", and `window.__bb` is a `Proxy` that throws on reading any name in `__bb.SIM_DRAWN` (the per-frame drawn state: button rects, HUD rects, map info, minimap, banner, shop layout, camera, `drawNow`, `look3D`, and so on; the list is `SIM_DRAWN` in `src/client/debug.js`).
- A visual test opened in sim therefore fails loudly instead of checking stale or empty state.
- Tests: `balance.spec.js` "drawing helpers and drawn state throw in sim mode"; `smoke.spec.js` "every __bb getter is drawn state (SIM_DRAWN) or listed logic state" (a new getter must go into `SIM_DRAWN` or the test's `LOGIC_GETTERS`).
- `smoke.spec.js` "the gameplay states the sim tests build draw without errors" draws, on a rendered page, the states the rule tests build (kiss in flight, blush, throw-out, down + kit, bonus star, every level type).

### CI order rule

CI runs the tests in 10 shards packed by measured time (see [CI](#ci)), with `fullyParallel`, so a shard may start in the middle of a file. So:

- No test depends on the one before it (each fixture resets the shared page).
- A spec with a shared page closes it in a top-level `test.afterAll`.
- At most one **rendered** shared page is open at a time (sim pages draw nothing and may stay open beside it).

### Test environment

`tests/test-env.js` is used by `playwright.config.js`, `tests/global-setup.js` and `scripts/balance.js`.

- **WebGL backend, `PW_GPU`:** auto (GPU locally: `--use-gl=angle --use-angle=d3d11` on Windows, `metal` on macOS, `gl` on Linux; SwiftShader on CI), `0` (SwiftShader), `1` (GPU, no fallback). In auto mode the global setup probes the GPU once; with no hardware WebGL context it sets `PW_GL=swiftshader` (workers load the config again and see it) and prints one console line.
- **Priority:** the global setup and `scripts/balance.js` call `lowerPriority()` (below normal; `PW_NICE=0` turns it off). Workers and browsers inherit it, except Chrome's GPU process on Windows, which raises itself to "Above normal"; so locally on Windows the browser gets `--in-process-gpu` (GPU work inside the below-normal browser process). `tests/env.spec.js` checks the renderer string against the backend, the worker's priority and (Windows) every browser process's priority.
- **Font mode `PW_FONT=ci`** (D-3) makes the local browser draw text with DejaVu Sans, the font CI's Linux image uses (wider than Windows / macOS fonts). `tests/ci-font.js` (read by `tests/pw.js` and the helpers) loads the files of `tests/fonts/` (as data URLs in an init script; test-only, with their licence, never part of the site) and maps the page's font families to them. `tests/env.spec.js` checks that the page really draws with it. It does not copy CI's emoji font. CI keeps `retries: 0`.

### Over http

- Every test opens the game at `HTTP_BASE + "index.html" + query` (`tests/helpers.js`; `HTTP_BASE` = `http://localhost:8123/`, `PORT` changes it). three.js is the vendored copy, nothing is routed.
- `playwright.config.js` starts `scripts/serve.js` as `webServer` (reused locally if one runs). `tests/global-setup.js` refuses a server that serves another checkout: `serve.js` sends `X-Bebebe-Root`, a hash of its root (an older `serve.js` without it passes only if it serves this checkout's files).
- Service workers are blocked (`use.serviceWorkers: "block"`); `pwa.spec.js` allows them (`test.use`) and opens the site root with `openGameHttp()`.
- `scripts/serve.js` exports `makeServer({ override, root })` and `startServer({ root })` (returns `{ base, close }` on a free port); used by `site.spec.js`, `scripts/balance.js`, `scripts/perf.js`.

### Seeds

- `testSeed()` (`helpers.js`) = FNV-1a of the spec file name + title path (null outside a test), recorded as the annotation `seed`.
- `openGame` / `openGameHttp` set `window.__bbSeed` by init script (so the boot is seeded) and call `seedGame(page)` after ready; `resetGame` seeds before and after its `resetWorld`; `reloadGame(page)` = reload + ready + seed.
- `tests/pw.js` prints `[seed] <title>: rng seed N` on failure; a game replays from it in sim only (rendered frames draw `rng()`).
- `smoke.spec.js` "every test seeds before it starts a game" scans the test code and fails on a `startGame(` / `resetWorld(` that comes after `seedRandom()` unseeded, with only a seeded call after it, or after a `page.reload(` / `page.goto(` with no seeded call in between.
- Claims about a spread of outcomes (bosses "bot goes to help") run over 10 seeds with a bound.

### The `__bb` surface

- `tests/modules.spec.js` "the __bb surface is unchanged" (`@fast`) compares each key's kind (from its property descriptor: `getter`, `getter+setter`, `function`, `value`) with `tests/fixtures/bb-keys.json`. New keys pass (add them to the fixture); a missing key, a lost setter, a getter turned into a value, or a function turned into anything else fails; a value may become a getter.
- The same file checks the import map, that service workers are blocked, the lint config, and the module rules: the core does not depend on the client (`CORE_DOM_ALLOW`), reaches it only through hooks, loads in Node, holds no look keys (`CONFIG_LOOK_ALLOW`); `__bb.CFG` writes reach both config objects; no `src/**` file is over 900 lines; the [module table](../architecture.md#modules) matches the files; live bindings (`no-import-assign` fires on a planted write); only `storage.js` touches `localStorage` and `loadSave` runs once at start; no script or test reads game code from `index.html` text; the `file://` notice; and the two references (same game, saves).
- The full reference of `__bb`: [debug-bb.md](debug-bb.md).

### Offline, errors, lifecycle

- `tests/offline.spec.js`: the request audit (every request during start, the comic, the menus, a level, the win and an injected error stays on the origin; on a fresh page with the network blocked and no service worker, and on the installed PWA) and the URL scan of the shipped files (`_site/`: no `http(s)://` host but `localhost` outside comments and licence headers; no `cdn.jsdelivr.net` in `tests/`).
- `tests/errors.spec.js`, `tests/input-safety.spec.js` (stubbed `navigator.getGamepads`) and `tests/lifecycle.spec.js` cover the error log, input safety and the page lifecycle (see [Errors and lifecycle](client.md#errors-and-lifecycle)).

### Saves and grown-ups

- `tests/saves.spec.js`: every fixture of `tests/fixtures/saves/` migrated through a full start, the stale-tab merge (fingerprints), `future-version.json` (an extra world, extra fields and a changed-shape field survive play + reload byte for byte), an async in-memory backend with a delay (`window.__bbSaveBackend`, set by init script), a write queued before `pagehide`, broken saves and every recovery path, failed storage (`noSave`, `saveOff`), outfits by id, `persist()`. See [Save data](saves.md#save-data).
- `tests/grownups.spec.js`: the gate (pass, fail, the wait after a wrong answer, every adult action gated), the screen, the code round trip and broken codes, the reset (two taps 50 ms apart, two pointers in one frame), undo, restore, erase all.
- Helpers in `tests/helpers.js`: `putOldSave(page, keys)` (storage as before the one-key save: every `bebebe-save*` key removed, the given old keys written; the caller then `reloadGame`s, which migrates them) and `storedSave(page)` (flushes the queue, returns the parsed `bebebe-save`).

### Site build

`tests/site.spec.js` builds the site with `buildSite({ out })` into a temp folder, serves it with `startServer({ root })` and plays it: the game reaches `__bbReady`, every file `sw.js` precaches is there, every same-origin file requested during the start and one level is there.

### Lint

`npm run lint` = `scripts/lint.js`.

- It runs ESLint (`eslint.config.js`, flat) on `src/`, `scripts/` and `tests/` (with `tests/core/*.mjs`). `index.html` has no code to lint.
- Rules: `@eslint/js` recommended + `no-undef`, `no-unused-vars`, `no-var`, `prefer-const`, `no-implicit-globals`, `no-import-assign`, plus `local/imports` (`scripts/eslint-imports.js`: relative imports resolve and export the imported names).
- Globals: browser for `src/client/`, Node for `scripts/`, only the shared Node / browser set for `src/core/` (browser-only names are also banned there by `no-restricted-globals`).
- Then the Prettier check (`.prettierrc.json`, the project style as it is) over the files Prettier owns (`PRETTIER` in `scripts/lint.js`: `.github/`, the jsconfigs, `.prettierrc.json`, `package.json`, `CHANGELOG.md`, `docs/release.md`). `npm run format` writes them. Prettier does not reformat the JS.
- The quality-gate rules are filtered out here (see Quality gates).

### Type checks

`npm run typecheck` = `scripts/typecheck.js`: `tsc --noEmit --checkJs` (TypeScript is a dev dependency; nothing is built) with two configs. Fixes are JSDoc only.

- `jsconfig.json`: all of `src/`, basic (`strict` off), browser types (`DOM` lib) + `types/globals.d.ts` (the page globals) + `types/three.d.ts` (`"three"` as `any`, via `paths`: the vendored build has no types).
- `jsconfig.core.json`: `src/core/` + the shared data, every `strict` check except `noImplicitAny` and `strictNullChecks` (BACKLOG), lib `ES2022` only + `types/core-globals.d.ts` (what Node and browsers share), so a browser global in the core is a type error.

### Quality gates

`npm run quality` = `scripts/quality.js` (SPEC-065): complexity, copied code and dead code with a **ratchet**. Three tools run in parallel (about 15 s). Rules and how to read the messages: `docs/process/simple-code.md` section 6.

- **ESLint** with the rules of `scripts/quality-rules.js`: `max-depth`, `max-lines-per-function`, `max-params`, `max-nested-callbacks`, `no-nested-ternary`, `no-else-return`, `no-lonely-if`, `no-useless-return`, and the `eslint-plugin-sonarjs` rules (cognitive complexity, identical functions, collapsible if, redundant jump, prefer single boolean return, small switch, all-duplicated branches, identical conditions). The sonarjs rules are loaded from the plugin's own files (its index needs the TypeScript 5 API that TypeScript 7 no longer has).
  - They are switched on in `eslint.config.js` for `src/**`, `online/src/**` and `tests/**` (the tests without `max-lines-per-function` and `max-nested-callbacks`), as `warn` so an editor shows them.
  - `scripts/quality.js` runs ESLint with `ruleFilter` (only these rules) and inline config off (`allowInlineConfig: false`): no `eslint-disable` or `/* eslint rule: … */` comment hides or retunes a ratchet rule.
  - `npm run lint` filters them out the other way round.
- **knip** (`knip.jsonc`): entries `src/client/main.js`, `sw.js`, `scripts/*.js`, the tests, `online/src/worker.js`; each ignore is explained in the file.
- **jscpd**: 40 tokens, 5 lines, JavaScript, over `src`, `online/src`, `scripts`, `tests`; the vendored three.js, `src/core/build.js`, `src/client/art-names.js` and fixtures are ignored.

**The baseline.** `scripts/quality-names.js` gives every ESLint message the **name of its function** (espree: `name`, `Class.method`, `outer > inner`, `test("title")`; a template-literal title is written out with `${…}`, a call is its identifiers without arguments, a long title is cut with a short hash; the same name twice in a file is `name #2`, compared as a multiset). So `quality/baseline.json` holds, per rule, **file + function name + value** (never a line number), the accepted knip findings each with a reason, and the duplication % per folder.

It fails when:

- a function not in the baseline breaks a limit, or a baseline function gets worse;
- a new knip finding appears;
- a folder's duplication rises by more than 0.1;
- a baseline entry got better and the baseline was not lowered.

**Commands.** `--update` only lowers values and removes entries; `--changed` limits the report to the files changed against `master`; `--top [N]` lists the N worst baseline functions by cognitive complexity; `--init --force` writes the baseline from the present state (a first baseline or a deliberate re-baseline only).

**The baseline guard** (`guard`): the branch's `quality/baseline.json` is compared with the one at its merge-base with `origin/master` (`git show <merge-base>:quality/baseline.json`; a parallel spec that lowered master's baseline never reddens the branch).

- Every entry added or raised is listed and fails, unless a removed entry of the same rule with at least that value explains it (in the same file: a rename; in another file with the same function name: a move; each removal explains one entry), or a commit of the branch says `[rebaseline]` and changes nothing but `quality/baseline.json`, `package.json` and `package-lock.json` (then every accepted entry is printed and written into the job summary).
- Master with no baseline is not compared. A checkout with no `origin/master` is skipped with a note locally and fails in CI (`CI` set).

**Tests.** The comparison (`compare`, `update`, `init`, `guard`) is pure and tested with fake tool output in `tests/core/quality-gates.test.mjs` (no `npm ci`). `tests/core/quality-names.test.mjs`, `tests/core/quality.test.mjs` and the quality tests of `tests/tooling.spec.js` run the real tools on small code.

**CI.** The `quality` job of `tests.yml` is part of the quick set, so the close run gates the merge. It is not run when `release.yml` calls `tests.yml` (like `security`: the branch's close run is the gate, and a rollback never waits for a metric). It fetches the whole history for the guard, runs `npm ci`, the names tests (`tests/core/quality-*.test.mjs`, which need `npm ci`) and `npm run quality --if-present`; on failure it writes a table (what, rule, where, baseline, now) into the job summary. `npm run prepush` includes it.

### Script helpers

`scripts/cli.js` (Node built-ins only, CommonJS), tested by `tests/core/cli.test.mjs`:

- `arg(name, fallback, argv = process.argv)`: the word after `--name` (`fallback`, `undefined` by default, when the name is absent).
- `flag(name, argv = process.argv)`: whether `--name` is there.
- `pause(ms)`: a promise that waits.
- `scrubber(secrets)`: a function that puts `<secret>` in place of every secret of 6 characters or more in a text (`cf-usage.js`, `play-upload.js`).

Every script that reads `--name value` or waits uses these (`release-scope.js`, `live-smoke.js`, `online-smoke.js`, `perf.js`, `soak.js`, `shots.js`, `app-bundle.js`, and so on) instead of its own copy. A function that takes its own `argv` (`audit`, `security-findings`, `quality`) passes it as the last parameter.

### App bundle boot test

`tests/app-bundle-boot.spec.js` builds the Android app's update zip with `scripts/app-bundle.js` (read back by `scripts/zip-read.js`, the zip reader beside the writer), serves it at `https://localhost` with the app's CSP enforced and a fake bridge (`fakePreferences`, `fakeBridge` of `tests/helpers.js`), and expects home and one `notifyAppReady`. `firstRunSkips` of `tests/helpers.js` is the one place that skips the comic, tutorial and tips and pins the picture tier for `openGame`, `openGameHttp` and this test. See `docs/release-android.md` "Checks".

### Tooling test

`tests/tooling.spec.js` (`@fast`, no game page) checks: the lint and Prettier config, the two jsconfigs, the workflow rules (jobs, the blob check, the shard plan covers every test once, the apt step's limit and retry, SHA pins, Node major, `pull_request`), Dependabot and the rulesets, the version / `SW_VERSION` rule, the changelog, the release doc and `scripts/release.js`.

### Failure screenshots

`tests/pw.js` (every spec requires `./pw` instead of `@playwright/test`): when a test fails, its own page and every page still open in the worker's browser (the shared pages) are screenshotted and attached (sim pages skipped). Free when tests pass; `screenshot` in the config stays `off` (`PW_SCREENSHOT=only-on-failure` turns it on for a run).

### Test helpers

`tests/helpers.js` is the one place tests get their tools: `openGame`, `openGameHttp`, `openSim`, `reloadGame`, `resetGame`, `sharedPage`, `seedGame`, `testSeed`, `step`, `frames`, `nextDraw`, `softly`, `setupHug`, `startBoss`, `putOldSave`, `storedSave`, `spyWrites`, `firstRunSkips`, `fakeBridge`, `fakePreferences`, `stubPads`, `LANGS`, `HTTP_BASE`.

- A mutating `evaluate` body goes in braces and never returns a game object (Playwright would serialize the Little One with his 3D parts: 11-15 s).
- Checks inside loops use `softly()` (or a problem list) and one `expect` at the end: every Playwright `expect` records a step.
- Shared pages: `gameplay.spec.js` and the `?phone=1` tests of `phone.spec.js` share one page (`sharedPage()` + `resetGame()`: a fresh game before each test); `levels.spec.js` uses the `levelPage` fixture, reset to Park 1 / English / level cache cleared before each.
- The extra rules for test authors are in `CLAUDE.md` "Test gotchas".

### Fake clients

`node scripts/fake-clients.js [--rooms N] [--clients M] [--seconds S] [--url ws://host:port] [--spread-ips]` is the load generator for the online rooms server (Node only, no dependency; the load test of [Online rooms](online.md)).

- N rooms × M clients, each a small scripted autopilot: joins, picks a name and a look, the first one starts the level, then walks in a new direction every 1-2 s with now and then a 💋, 30 `input` messages a second.
- The target URL defaults to `ws://localhost:8787` (i.e. `npm run online:dev`).
- It prints the messages per second (sent and received per client), the snapshots per second and their bytes (mean and max), the round trip time of a ping (p50 and p95) and the errors, and exits 1 on any error.
- `--spread-ips` gives each room its own fake address (a test server only: `TEST_HOOKS=1`; otherwise the per-IP limits apply, as they will to a real run from one machine).
- `tests/online/fake-clients.test.mjs` runs 1 room × 2 clients for 4 s against the harness Worker.

### CI

`.github/workflows/tests.yml` runs on a push to `SPEC-*`, on `pull_request` into `master` (Dependabot's PRs only; spec branches get no PRs, that would run everything twice), on `workflow_dispatch`, and on `workflow_call` from `release.yml` (input `ref`: the commit to test).

**Jobs:**

- `plan`: says quick or full (next section).
- `lint`: `npm ci`, `npm run lint`, then `npm run checks` (`--if-present`).
- `quality`: `npm ci`, `npm run quality --if-present` (see Quality gates).
- `typecheck`: `npm run typecheck --if-present` (a rollback ref from before the typecheck existed has no such script and skips it).
- `core`: `npm run test:core`, no `npm ci`.
- `stall`: `npm run test:stall --if-present`, no `npm ci` (the Dad stall guard).
- `online`: `npm ci --prefix online` + `npm run test:online` (see [Online rooms](online.md)); the steps are skipped for a rollback ref from before `online/` existed.
- `security`: gitleaks + `npm audit` (see [Security and maintenance](deployment.md#security-and-maintenance)).
- `test` = **10 shard jobs**: each runs `npx playwright test --test-list <its list>` (the list from `node scripts/shards.js list <i>`) with the blob reporter. Playwright browsers are cached by version. A shard that has a real-Worker test (`node scripts/shards.js needs-worker <i>`) also installs wrangler (`npm ci --prefix online`).
  - The apt step `install-deps` has its own name, `timeout-minutes: 8` and one 4 minute retry (a slow mirror once held the first install, and its leftover `sudo apt-get` kept the dpkg lock: the retry waits for it). The shard job's own `timeout-minutes` is 26.
  - Artifacts: `blob-report-<i>`, and `test-results-<i>` (error context + failure screenshots) on failure; `overwrite: true`.
- `report`: merges the blobs into one HTML report (artifact `html-report`). It fails unless **all 10 blob zips** were there (what was there is still uploaded), fails if a shard failed, and, when all passed, checks on the merged JSON report that **every test of the suite ran exactly once** (`node scripts/shards.js --ran`).

A newer push of the same branch or PR cancels the older run; calls from `release.yml` are never cancelled. Every action is pinned by **commit SHA** (the tag in a comment; Dependabot updates them) and `node-version` is the major `"24"`. `tests/core/workflows.test.mjs` makes static checks of both workflow files (see [Deployment](deployment.md#deployment)).

**Shard plan.**

- `tests/shards/times.json` (seconds per test, from a CI run) gives `tests/shards/plan.json` (`npm run shards`).
- A file under 0.6 of a shard's time stays whole (so its shared page starts once and a test added to it is covered without touching the plan); a longer file is cut into contiguous pieces listed test by test; pieces and files are packed longest-first into the least loaded shard, about 350 s each.
- `tests/tooling.spec.js` fails when a test is in no shard or in two. A test added or renamed needs `npm run shards`; new tests weigh the median until measured. `npm run shards:check` only checks.
- **Refreshing the times** (see also `docs/process/maintenance.md`): `gh run download <id>`, unzip each `blob-report-<i>`, `node scripts/shards.js times <report.jsonl …>` (tests no longer in the suite are dropped), then `npm run shards`.
- A rollback ref from before the plan existed has no plan and falls back to Playwright's `--shard i/10`.

**Other workflows.**

- `release.yml` is the release train (see [Deployment](deployment.md#deployment)). Its jobs:
  - `resolve` fixes the commit of the run (the pushed sha, or what the `workflow_dispatch` input `ref` names, e.g. a tag for a rollback: `gh workflow run release.yml --ref master -f ref=vX.Y.Z`, `docs/release.md`) and decides whether the server is deployed.
  - `test` = `uses: ./.github/workflows/tests.yml` with that sha; in parallel `build` (`npm run site -- --stamp <sha>` → `_site/` with `version.txt` and `_headers`, artifact `site`).
  - `staging` / `production`: the server, only when needed.
  - `deploy-site` runs the guard of "Deployment", then `wrangler deploy -c wrangler.site.toml` with `continue-on-error`, after a failure `sleep 30` and a second attempt; then the live check (the site's `version.txt` must be this sha within about 5 min) decides the job.
  - `live-smoke`, then `farewell`.
- `balance.yml`: `workflow_dispatch` with input `ref` (and a push to `SPEC-*` that changes the file itself): `npm run balance`, artifact `balance` = `balance.md` + `balance.json`.
- `shots.yml`: by hand, the screenshot sheet of `npm run shots` drawn with CI's font (`gh workflow run shots.yml -f ref=<branch>`).
- `security.yml` and `android.yml`: see [Security and maintenance](deployment.md#security-and-maintenance) and `docs/android.md`.

### Quick and full runs

The whole suite runs **once per spec**. The first job of `tests.yml`, `plan`, runs `scripts/ci-plan.js` (Node built-ins only, tests in `tests/core/ci-plan.test.mjs`) and outputs `full=true|false`.

**Full** when any of these holds:

- the event is not a `push` (`pull_request` = Dependabot, `workflow_dispatch`), or `tests.yml` is called from `release.yml`;
- the head commit message contains `[full ci]`;
- the branch `SPEC-NNN-…` is **closed in this tree**: there is no `specs/SPEC-NNN-*.md` and one in `specs/_archive/` (what the `SPEC-NNN: close` commit makes; still true on the merge of `master` that follows it, so every push after the close is full).

Otherwise it is **quick**. The script fails safe: an unknown branch name, a spec with no file, a git or file error is full.

- **Quick** = `lint`, `quality`, `typecheck`, `core`, `online`, `stall` (and `security`) only. The 10 shards (`test`) and `report` are skipped (`needs: plan`, `if: needs.plan.outputs.full != 'false'`; "skipped", not "failed"); the job names are unchanged so `gh run watch --exit-status` works as before.
- **Full** = the run described under [CI](#ci).
- The close push is the merge gate: its run must be green **and full** (`scripts/release-tested.js --commit`, see [Deployment](deployment.md#deployment)).
- A full run before the close is allowed once (`[full ci]` in the last commit's message, or `gh workflow run tests.yml --ref <branch>`). A new heavy job (more than about 3 minutes) runs only in full runs, on tags or on a schedule.

**Local gates before a push.**

- `npm run checks` = `precache --check` + `shards:check` + `docs:numbers --check` (the Node-only checks a quick run would otherwise miss until the close push). The `lint` job runs it after `npm run lint` (`--if-present`).
- `npm run prepush` = `lint` + `typecheck` + `test:core` + `checks` + `quality` (about a minute and a half): run before every push.

The shards were also tried in the Playwright container image (`mcr.microsoft.com/playwright:v1.65.1-noble`): on two full runs the jobs were 6.5 s slower, not 60 s faster, so it was dropped (numbers in `docs/release.md`).

### Dependabot

`.github/dependabot.yml`: monthly (the weekly `security.yml` scan finds vulnerable packages, the monthly pass merges the PRs), npm dev dependencies and GitHub Actions, grouped (majors in their own PRs), `three` ignored (a three.js upgrade is a spec). The merge procedure is in `CLAUDE.md`.

Rulesets: `.github/rulesets/master.json` (no force-push, no deletion of `master`) and `tags.json` (release tags `v*` stay); Andrei applies them once.
