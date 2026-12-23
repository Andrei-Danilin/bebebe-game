# Deployment, security, PWA

How the game is built, published and cached: the Cloudflare Workers and the release train, the Android app's bundle, the security tooling and the Content Security Policy, and the PWA (the service worker, the generated blocks, the version rules).

Part of the code map: [architecture.md](../architecture.md).

## Deployment

### Environments

- `online/wrangler.toml` has a dev top level (`bebebe-online-dev`, `wrangler dev --local`, never deployed) and two deployed environments: **staging** = the Worker `bebebe-online-staging`, **production** = `bebebe-online`. Both are on `workers.dev` (account subdomain `bebebe-atrapar`).
- Wrangler inherits no bindings, migrations or vars into an environment, so each repeats them. Each environment has its own Durable Object namespaces (`Room`, `Limiter`, `Stats`).
- Per environment:
  - `ORIGINS_EXTRA`: dev and staging allow `http://localhost:*`, production nothing. `originsFor` in `online/src/limits.js` adds it to `CFG.ONLINE.ORIGINS`.
  - `METRICS_OPEN`: `"1"` in the dev top level only. In staging and production `GET /metrics` answers only with the secret `METRICS_KEY` in the `X-Metrics-Key` header.
  - Workers Logs: off in production; in staging on without invocation logs, because the URL holds the room code.
  - `SERVER_SHA`: given by the train (`--var SERVER_SHA:<commit>`).
- Secrets are put by hand once per environment (`wrangler secret put`) and survive deploys: `IP_SALT` (staging and production, different values) and `METRICS_KEY` (production).
- Durable Object **migrations are append-only** (`tests/fixtures/do-migrations.json`).
- The server addresses are `CFG.ONLINE.SERVERS.staging` / `prod` (`src/core/deploy.js`). The site uses `prod`; `?server=staging` picks staging.

### The two site Workers

- The site Worker **`atrapar`** (`wrangler.site.toml`) is assets only (`assets.directory = ./_site`, no `main`), so every request is a free static request. `workers_dev = false` and `routes = [{ pattern = "atrapar.bebebegames.com", custom_domain = true }]`: wrangler creates the DNS record and the certificate on the first deploy. The route host equals the host of `SHARE_BASE` (a test checks it).
- The address `https://atrapar.bebebegames.com/` is `CFG.ONLINE.SHARE_BASE`. Scripts read it through `scripts/site-url.js`: `siteUrl()`, `oldSiteUrl()` (`--old`), `serverUrl(name)`.
- The old Worker **`play`** (`wrangler.farewell.toml`, `workers_dev = true`, assets `./_farewell`, no routes) keeps the address `OLD_SITE_ORIGIN` of `src/core/deploy.js` and serves only the farewell build. The online servers stay on `workers.dev`.
- `npm run site` writes `_headers` and `version.txt` (the commit sha). `_headers` gives `Cache-Control: no-cache` to `index.html`, `sw.js`, `version.txt` and `manifest.webmanifest`, and `no-cache, no-transform` to `/` and `/index.html` (keeps Cloudflare's proxy from rewriting the shell; SPEC-079).
- The site works at the root and at a sub-path: relative paths only; a test fails on an absolute `/bebebe-game/` path in the site files. Cloudflare redirects `/index.html` to `/`, so `sw.js` hands the shell out as a plain copy.

### `src/core/deploy.js`

The deployment settings, one data leaf (`DEPLOY`), merged into `CFG` by `config.js`:

- `ONLINE.SHARE_BASE`;
- `ONLINE.ORIGINS`: the new site, `OLD_SITE_ORIGIN` (an exported constant), the old GitHub Pages origin and the two Capacitor origins;
- `ONLINE.SERVERS`: the base of each server, no `/ws` (the client's `/rooms` and `/ws?room=` URLs come from `serverUrls(base)`);
- the protocol table `PROTOCOL_HISTORY` + `PROTOCOL_GRACE_DAYS`;
- `MOVE_MAX`, `FAREWELL_DAYS`, `APP_UPDATE`.

It is **not part of `CORE_BUILD`**: moving the site or adding an origin refuses no client. The server still gets a deploy for it (`release-scope.js` watches the file).

### The train

`.github/workflows/release.yml` runs on every push to `master`; the steps are in `docs/release.md`.

Order: `resolve` → `test` (skipped when `tested=true`, below) + `build` → `sign-bundle` → [`staging` → smoke → `production` → smoke] → `deploy-site` (guard, deploy, live check) → `live-smoke` → `deploy-farewell`.

- `build` makes both folders, `_site/` and `_farewell/` (two artifacts).
- `deploy-farewell` puts the farewell build on the Worker `play` (two attempts, then a live check of the old address through `scripts/site-url.js --old`: `version.txt` = the sha and the farewell page's marker `__farewell`). It runs only when `live-smoke` is green, so the old address never sends a kid to a site that is not live yet.
- **The scope decision** is made in `resolve` by `scripts/release-scope.js` from what production *runs* (`GET /health` gives `core`, `protocol`, `sha`), not from the last push's diff. The server is deployed when production is unreachable, runs another core or protocol, does not name its commit (or one outside this history), or when `online/**`, `src/core/**` or `src/i18n.js` changed since that commit. A hand-started run takes `server: auto|skip|force`.
- **The guard.** `release-scope.js --guard` is the first step of `deploy-site`. It fails unless production's `core` is this commit's `CORE_BUILD` **and** production runs this commit's server code (the same `decide()` rule as the scope decision, so `-f server=skip` cannot put the site ahead of a server that must accept a new origin; the job checks out the whole history for it). The live site never runs a client newer than the live server.
- **Smokes.** `scripts/online-smoke.js` checks `/health` with the commit just deployed, then plays 8 s of one room with `fake-clients.js`. `scripts/live-smoke.js` runs on the live address: menu, **Online → create a room → the lobby with its code → leave** (the real client against prod), a practice level, an offline second load.
- **Rollback.** A tag alone deploys nothing; a rollback is `-f ref=vX.Y.Z`. `resolve` refuses a ref from before SPEC-073 (it has no `wrangler.farewell.toml`), so the oldest deployable ref is the SPEC-073 merge or a later tag; SPEC-073 is fixed forward, never reverted.
- **Auth.** Repository secrets, given to the wrangler steps only:
  - `CLOUDFLARE_API_TOKEN`: the server jobs;
  - `CLOUDFLARE_SITE_API_TOKEN`: `deploy-site` and `deploy-farewell` (Workers Scripts + Zone Read, Workers Routes Edit and DNS Edit for `bebebegames.com`; falls back to `CLOUDFLARE_API_TOKEN`);
  - `CLOUDFLARE_ACCOUNT_ID`.

### The merge is not tested twice (SPEC-058)

`resolve` also runs `scripts/release-tested.js` (Node built-ins, `gh` of the runner; this job alone has `permissions: actions: read`) and outputs `tested`.

`tested=true` only when all hold:

- the event is a `push` to `master` (never a dispatch, a rollback, a `ref` input or a farewell);
- the checked-out commit `M` has two parents and `M^{tree}` equals the tree of its second parent (the merge changed nothing compared with the branch head);
- the **newest full Tests run that checked out exactly `M^2`** (event `push` or `workflow_dispatch`; a `pull_request` run tested another tree) is completed, successful, and its `merge reports` job (`report`) succeeded. A quick run skips that job, so it is passed over; an older green run never outvotes a newer red or cancelled one.

Everything else is `tested=false` and the suite runs as usual. Cases:

- a revert pushed to `master` (one parent);
- a Dependabot `deps:` merge (its run is on another sha);
- a `master` that moved after the close push (the tree differs);
- a run still going, or any API or `gh` error.

The step writes the reason in one line to the log and the run summary. The `test` job runs `if: !farewell && tested != 'true'`.

**Guarded conditions.**

- Every job that lists `test` in `needs` (`staging`, `production`, `deploy-site`) takes `!cancelled()` plus `needs.test.result == 'success' || (needs.test.result == 'skipped' && needs.resolve.outputs.tested == 'true')`. A skip is accepted only for `tested=true`; a failed or cancelled `test` still stops every deploy.
- `live-smoke` has its own explicit condition, `!cancelled() && needs.deploy-site.result == 'success'`, so a skip up the chain does not skip the smoke silently, and only a deployed site is smoked.
- `tests/core/workflows.test.mjs` reads the workflow files as text and fails when a job drops the guard, when `resolve` loses `actions: read`, or when `tests.yml` stops gating `test` and `report` on `plan`.

`node scripts/release-tested.js --commit <sha>` prints `full_green=true|false` (exit 0 / 1): does that commit have a green **full** run? It is the merge gate by hand (`CLAUDE.md` workflow step 7). CI minutes and the estimate per spec: `docs/release.md` "CI minutes".

### The farewell

`npm run site -- --farewell` (`scripts/farewell.js`; the page is `scripts/farewell/page.html`, its worker `scripts/farewell/sw.js`) builds the last thing the old GitHub Pages address serves:

- a page in the game's style in four languages (texts read from `src/i18n.js`);
- a service worker that replaces the old game's one, deletes only the old game's caches and unregisters;
- the manifest and the icons; no game module.

The page reads the local saves and packs them as the parents' code into `#move=` of the new address. The fragment is never sent to a server. The code is also shown with a Copy button, for a home-screen app whose storage is its own on iOS. The page opens the **new** address (`SITE`), carrying `#move=` and, when the old link had a valid `?room=` code (the game's own alphabet and length, from `CFG.ONLINE`; nothing else of the query), the room code too (`window.__farewell.target`).

- The train builds it every time (`npm run site -- --farewell --out _farewell --stamp <sha>`) and `deploy-farewell` puts it on the Worker `play`.
- It is also deployed by hand once to GitHub Pages: `gh workflow run release.yml --ref master -f farewell=true` runs only the `farewell` job. The per-push Pages deploy is gone.
- **Old caches** (SPEC-087): `OLD_CACHES` in `scripts/farewell.js` is the one regex of the old game's cache names (`bebebe-v<N>`, `bebebe-<semver>-…`, `bebebe-b<N>-src|assets|audio|tracks-<hash>`, `bebebe-three-<version>`). Another app's cache of the same origin is never touched. `writeFarewell` writes its source into `page.html` (`/*CACHES*/null`) and into the farewell `sw.js` (`withCaches`): the worker deletes the matching caches at `activate`, the page deletes them again when it loads.
- `CFG.FAREWELL_DAYS` (14) is how long it stays up before Andrei makes the repository private. After that the `farewell` job and the Pages entry of `ORIGINS` are removed (the Worker `play`, `deploy-farewell` and `OLD_SITE_ORIGIN` go by their own BACKLOG row).

### The save move, the new site's side

`src/client/move.js` (row in the [module table](../architecture.md#modules)). `initMove()` runs after `loadSave`:

- it reads `#move=` and validates it with the save loaders, capped at `CFG.MOVE_MAX` bytes; a broken or oversized one is ignored, no data change;
- it removes the fragment;
- it imports at once when the device has no progress of its own; otherwise the choice goes to `askMove` behind the grown-ups' gate (`moveTitle`, `keepThis` / `useMoved`, each side's stars and coins). The `-before-import` copy is the undo (see [Save data](saves.md#save-data)).

Tested with two local origins (`tests/move.spec.js`).

### The Android app

Details: `docs/android.md`.

- `android/` is the Capacitor 8.6.3 project (`com.bebebegames.atrapar`). `capacitor.config.json` holds its settings: `server.androidScheme` `https` and `server.hostname` `localhost` are pinned by a test (the app's origin is `https://localhost`); `SplashScreen.launchShowDuration` = `LOOK.SPLASH_MAX_S`.
- `npm run app:web` (`scripts/app-web.js`) copies `SITE` of `scripts/site.js` minus `sw.js` into `app-web/` (gitignored; the CSP of its `index.html` is without localhost and staging). `npx cap sync android` puts it into the project.
- No `@capacitor` package is imported by the game: the bridge is read by `src/client/native.js`.
- `versionName` / `versionCode` come from `package.json` (`scripts/app-version.js`).
- The manifest asks for `INTERNET`, `ACCESS_NETWORK_STATE` and `WAKE_LOCK` (the last two are the update plugin's) and GLES 3.0. `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE` are removed with `tools:node="remove"`; `scripts/app-permissions.js` checks gradle's merged manifest.
- **CI**, `.github/workflows/android.yml`:
  - `debug`: `assembleDebug` + `lint`, the debug APK artifact;
  - `smoke`: an API 34 emulator on the plain Android image (no Google services), driven by `scripts/app-smoke.js`;
  - `update-smoke`: its own test APK and a manifest server, `scripts/app-update-smoke.js`;
  - `release`: an unsigned AAB, no secret;
  - `sign`: the upload key of the environment `play-upload`, `jarsigner`, the AAB kept 90 days; refuses a commit not on `master`; needs `update-smoke` green;
  - `upload`: `scripts/play-upload.js`, the Play Developer API through `node:crypto` and `fetch`, no dependency; the signed AAB goes to the internal or closed track with the notes of `store/notes/<version>/` (secret `GOOGLE_PLAY_SA`); never production.
- **The store kit**: `docs/store/` (Console answers, four listings, `closed-test.md`); `npm run store:shots` (`scripts/store-shots.js`, pictures in `store/shots/`, git-ignored); `npm run store:assets` (`scripts/store-assets.js`: `store/icon-512.png`, and the feature graphic: `art/27_banner_title.webp` (the artist's picture with its comic-style title) covered to 1024×500, else `art/27_banner.webp` with the script's own title over it). `scripts/shots-lib.js` is what both shots scripts share.
- `npm run release -- X.Y.Z` refuses a plain version whose notes `store/notes/X.Y.Z/{en,es,pt,ru}.txt` are missing, empty or over Play's limit (`checkNotes`, which reads them with `readNotes` of `play-upload.js`).
- Dependabot has the `gradle` ecosystem for `android/`; `security/deadlines.json` holds the yearly target-SDK row.
- The app's save key `native-save-moved` and device key `native-update-issued` are described in [Save data](saves.md#save-data).

### The app's game bundle

Details: `docs/release-android.md`. The app gets the game's files from signed bundles of the site.

- The site Worker serves, under `/app/` (`CFG.APP_UPDATE.APP_PATH`), the signed manifest `app-update.json` and the zip `app-bundle-<sha>.zip` (a rollback zip is `app-bundle-<sha>-r<run id>.zip`).
- `scripts/site.js` `headersFile` writes their blocks into `_headers`:
  - `/app/*` has `Access-Control-Allow-Origin` = the app's origin (`capacitor.config.json` `server`: `https://localhost`) and no other;
  - `/app/app-update.json` is `Cache-Control: no-cache`;
  - `/app/app-bundle-*` is `public, max-age=31536000, immutable`.
- The app's own page has no headers. `scripts/app-web.js` writes its meta CSP with the site's origin added to `connect-src` (`csp.appPolicy`; the zip is fetched natively by the plugin, so no CSP applies) and `<meta name="app-build" content="<built>-<sha>">`, the identity of the built-in files.
- **Release jobs:**
  - `resolve` (also the `app_manifest` input: empty, `hold` or `rollback:vX.Y.Z`; refuses a run not started from master and a commit time ahead of the runner's clock);
  - `build` (no key): `scripts/app-bundle.js build` → `_site/app/` + the `app-build` artifact;
  - `sign-bundle` (environment `app-signing`, `github.ref` = master only): runs master's own `scripts/app-bundle.js sign` and uploads `app-update.json`;
  - `staging` / `production` / `deploy-site` all need `sign-bundle`;
  - `live-smoke` (`checkBundle`): the live manifest names this commit and its zip's sha256 matches.
- The signature is ECDSA P-256 / SHA-256 over `signedText` (`src/client/app-manifest.js`); the public key is `DEPLOY.APP_UPDATE.PUBLIC_KEY`.
- `android/native-version.json` (`bundleNeeds` → the manifest's `minNative`, and the native fingerprint; `scripts/native-version.js`) says when a store release is needed.
- The plugin is `@capgo/capacitor-updater` in manual mode (no cloud address, logging off; `capacitor.config.json` `CapacitorUpdater`); it also carries Play in-app updates.
- The bundle leaves the privacy page out (`SITE_ONLY` of `scripts/app-bundle.js`).
- `window.__bb` has `appUpdateNow` / `setAppUpdateNow` (see [window.__bb](debug-bb.md#window__bb)).

### Privacy, capacity, costs

- `docs/server-privacy.md`: what the server keeps, retention, Cloudflare as the processor. The policy's own text is `privacyText` in `src/i18n.js`.
- `docs/server-capacity.md`: the load test, the Free plan's room-hours, the price per 1,000 room-hours, when to switch to Workers Paid.
- `docs/release.md`: the train, rollback, the farewell window, the CI-minutes estimate.

## Security and maintenance

The routine (what is done when, what red means): `docs/process/maintenance.md`. The pieces:

### Workflows

- **`tests.yml` job `security`** (quick set, every push; not run when `release.yml` calls it):
  - gitleaks over `origin/master..<pushed commit>` with `-m` (the whole pushed branch, because a superseded run is cancelled; `scripts/gitleaks-range.js`; `before..after` only when the clone has no `origin/master`);
  - `scripts/audit.js`, which fails closed: no answer from `npm audit` after three tries is red.
- Known gaps of this per-push scan, covered by the weekly full-history scan: the `release.yml` path skips the job, and a direct push to `master` (a revert, a `deps:` merge) is not a `SPEC-*` push. The weekly scan reads every pushed branch too, so a planted test secret must be deleted from the remote after a check.
- **`.github/workflows/security.yml`** (Monday cron, dispatch, a `SPEC-*` push that changes it or `security/`; skipped on forks; every job at most 5 minutes):
  - jobs `osv`, `semgrep`, `gitleaks` (whole history), `maintenance`, each with read-only permissions and uploading `findings-<name>.json`;
  - then `issues`, the only job with `issues: write`, which files one issue per finding (`--dry` on a branch push). It files only from a scheduled or dispatched run of `master`.
- Every action is pinned by commit SHA. gitleaks and OSV-Scanner are the official release binaries pinned by version and SHA-256 (`scripts/install-gitleaks.sh`, `scripts/install-osv-scanner.sh`).
- Semgrep CE is installed from `security/semgrep-requirements.txt` (every package with its SHA-256, `pip --require-hashes`, Python 3.12; made by `uv pip compile` from `security/semgrep-requirements.in`). The project rules are tested first by `semgrep --test` on `security/semgrep-tests/semgrep.js`.
- No checkout keeps the token (`persist-credentials: false`).

### Scripts

Node built-ins only; their logic is unit-tested without a network in `tests/core/`.

- `scripts/audit.js`: `npm audit` for `/` and `online/`; `security/audit-ignore.json` entries are `{ id, reason, expires }` with `expires` at most 90 days ahead.
- `scripts/gitleaks-range.js`: the commits of this push.
- `scripts/security-findings.js`: OSV / Semgrep / gitleaks report → findings → job summary and issues, with stable titles.
- `scripts/maintenance-check.js` (`npm run maintenance:check`): `npm outdated`, vendored three.js, wrangler, Playwright, CI Node vs the LTS, `security/deadlines.json`.
- `scripts/vendored-lock.js`: `security/vendored.json` → a throw-away lock file for OSV-Scanner.
- `scripts/csp.js`: also `esmJson(code)`, which runs an ES-module snippet in a short child Node and parses the JSON it prints. It is the one way these synchronous CommonJS scripts (`scripts/privacy.js` too) read `src/`'s data.

### Config

- `.gitleaks.toml`: default rules + an explained allow-list.
- `security/semgrep.yml`: project rules (no `innerHTML` / `eval` with data; `webSocketMessage` must call `parseClientMessage`; no IP / name / token in a `console` or `log()` call).
- `security/vendored.json`: a test keeps it equal to `vendor/three/three.core.js` REVISION.
- `security/deadlines.json`: store and runtime deadlines, including the `android` table.

### Content Security Policy

Generated by `scripts/csp.js`, never typed (see `CLAUDE.md` hard rule 8 for the commands to rerun after editing the inline style or start script).

- **Where it is written.**
  - `npm run precache` (`writeIndex`) writes `<meta http-equiv="Content-Security-Policy">` into `index.html`.
  - `npm run site` (`headersFile`) writes the same policy into `_headers` for `/` and `/index.html`, with `connect-src` cut to `'self'` and the production server, plus `frame-ancestors 'none'` (`headerPolicy`). The local `ws://localhost:8787`, `http://localhost:8787` and the staging server stay in the meta policy only (SPEC-090).
  - `_headers` also has a `/*` block with `object-src 'none'; base-uri 'self'; frame-ancestors 'none'` and `X-Frame-Options: DENY` (all paths: the worker and the manifest too). Cloudflare combines the headers of every matching block and the browser enforces each policy of the combination, so the full one applies.
- **Localhost and staging are meta-only on purpose.** The dev server has no `_headers`; the live site has both policies and so can never reach localhost or staging (it also ignores `?server=`: `native.js` `debugSearch`). The app build has no headers and must strip them from the meta tag (`appPolicy`: `connect-src` is the header policy's plus the site's origin).
- **The directives.**
  - `default-src 'self'`;
  - `script-src 'self'` + the SHA-256 of each inline script (the import map, which changes with every module edit, and the start script with the error card);
  - `style-src 'self'` + the hash of the one inline `<style>`;
  - `connect-src 'self'` + every server of `CFG.ONLINE.SERVERS` as `wss://` / `ws://` and `https://` / `http://` (read from `src/core/deploy.js` through `serverUrls`);
  - `img-src 'self'`; `media-src 'self' data:` (the silent wav of `music.js`); `font-src`, `worker-src`, `manifest-src` `'self'`;
  - `object-src 'none'`; `base-uri` and `form-action` `'self'`.
  - No `unsafe-inline`, no `unsafe-eval`.
- **The privacy page has a policy of its own** (SPEC-086): `pagePolicy(html)` of `scripts/csp.js` gives `default-src 'none'`, `style-src` the hash of the page's one inline `<style>`, `base-uri 'none'`, `form-action 'none'`, and it throws if the page has an inline script. It is written into the page's meta tag and, with `frame-ancestors 'none'` (`headerPolicy`), into the `_headers` blocks of `/privacy` and `/privacy.html` (`tests/csp.spec.js`).
- **Tests.** A stale policy fails `npm run checks` / `tests/pwa.spec.js` like any stale hash. `playwright.config.js` sets `bypassCSP: true` (the tests' mock servers are on other hosts); `tests/csp.spec.js` sets it off and plays the game under the policy (no `securitypolicyviolation`, a foreign host refused), and compares the meta tag with `_headers` (minus localhost and staging, plus frame-ancestors) and with `CFG.ONLINE.SERVERS`.
- A new inline script or style, another host or a style attribute needs a decision, not a quick fix.

## PWA

### Site files

- What the site Worker publishes: `index.html`, `src/` (the ES modules), `manifest.webmanifest`, `sw.js`, `icons/` (PNGs + the `icon.svg` favicon, all made from `art/2_icon.webp` by `scripts/make-icons.js` / `npm run icons` with `sharp`), `assets/` (sprites), `vendor/` (three.js).
- `v1-2d/` is not in the site (it had no `script-src`, and Cloudflare injects its analytics beacon into every HTML page of the domain; the old 2D game stays in the repository, frozen). `art/` is source only.
- The one list of site files is `scripts/site.js` (`SITE`; `SITE_LATER` is empty): `npm run site` → `_site/` (+ `_headers`, `version.txt`).
- **The privacy page** is not in `SITE`. `buildSite` generates `privacy.html` through `scripts/privacy.js` `writePrivacyPage` from `privacyDoc` of `src/i18n.js` (the four languages one under the other, anchors to jump between them, `<html lang>` per section, no script), so it is not a file of the repository.
  - The site Worker serves it at `/privacy` (Cloudflare's assets handling drops the `.html`; `scripts/serve.js` does the same for a path with no extension whose `.html` exists) and Cloudflare redirects `/privacy.html` there. Both paths get the page's headers in `_headers` (`PRIVACY_PATHS`).
  - It has no offline fallback and is not precached: the in-app card is the offline copy. The Android app's bundle leaves it out.
- The release workflow: see [Deployment](#deployment) and [Tests and CI](tests-ci.md#tests-and-ci).

### `index.html` head and the play area

- The head has `<link rel="manifest">`, `apple-touch-icon`, `apple-mobile-web-app-*` metas and `viewport-fit=cover`.
- `body` is padded with `env(safe-area-inset-*)`. `playArea()` (`screen.js`) returns the body's box minus that padding and `fit()` sizes the canvases from it: on `resize`, a frame later on `orientationchange`, and whenever the play area changes.

### `isStandalone()`

`isStandalone()` (`screen.js`, computed once into `STANDALONE`) is true for `navigator.standalone`, `(display-mode: standalone)` or `?standalone=1` (tests).

- **`fullscreenShown()`** = not `STANDALONE`, not the native app, and `document.fullscreenEnabled` or `document.webkitFullscreenEnabled`. It hides the HUD fullscreen button (both HUDs) where the Fullscreen API is missing (iPhone Safari has neither); the neighbouring buttons (the tutorial skip) shift with it.
- There is no iPhone install hint.

### `sw.js` and its caches

`SW_VERSION` is derived (see [Version and `SW_VERSION`](#version-and-sw_version)). The worker caches by content in five kinds, so a code deploy re-downloads no sprites and a sprite-only deploy no code. Only `bebebe-*` caches are touched (other apps of the account share the origin).

The src, assets, audio and tracks names carry the build counter and the content hash, never the game's semver. A release (a new `SW_VERSION`, the same files) finds them complete and downloads only `index.html` and `sw.js` (`tests/pwa.spec.js` "a release with the same files downloads only index.html and sw.js").

- **`bebebe-b<SW_BUILD>-src-<SRC_HASH>`**: the shell (`./`, `./index.html`, the manifest, the icons = `PRECACHE_LOCAL`) + every module at its versioned URL (`PRECACHE_SRC`, `./src/…/x.js?v=<hash>`), all or nothing, plus the marker `./__installed__`: a src cache is **complete** only with it. Written only at install (and by the shell rule below), never at runtime otherwise.
- **`bebebe-b<SW_BUILD>-assets-<ASSETS_HASH>`**: the sprites (`PRECACHE_ASSETS`, from `npm run assets`), one by one (`cache: "no-cache"`); a missing sprite never blocks the install, the game draws it with code.
- **`bebebe-b<SW_BUILD>-audio-<AUDIO_HASH>`**: `assets/audio/manifest.json` + every sound, loop and jingle + `theme` and `story` (`PRECACHE_AUDIO`, the block `// audio:start … // audio:end` that `npm run audio` writes), one by one like the sprites. `AUDIO_HASH` = the hash of the whole manifest text, so a changed sound is fetched again and the code cache is not touched.
- **`bebebe-b<SW_BUILD>-tracks-<TRACKS_HASH>`**: the other tracks (a world's music, `boss`, `theme_song`), made on first use. `audioFetch` fetches a track that is not cached WHOLE (never the piece an audio element asked for), stores it whole (a 200; a 206 is never stored) and answers the page's `Range` request with a correct 206 slice cut from the whole file (`Content-Range`, `Accept-Ranges`; 416 past the end). Offline, an uncached track fails and the game stays on `theme`. `TRACKS_HASH` = the hash of those tracks' names and srcHashes. Audio and tracks caches are kept like the sprites' (the last two).
- **`bebebe-three-<THREE_VERSION>`** (`bebebe-three-r187`): the vendored `vendor/three/three.module.js` + `three.core.js` at their versioned URLs (`PRECACHE_THREE`, written by `npm run precache`). Only what is missing is fetched, other URLs in it are dropped; a code deploy never downloads it again. Activate keeps only `bebebe-three-r*` caches.

### `npm run precache`

`scripts/precache.js`, from the `SITE` list.

- It hashes every `src/**/*.js`: sha-256 of the text with LF line ends, 10 hex. A CRLF checkout gives the same hash as CI; `.gitattributes` also checks `*.js`, `*.html`, `*.json`, `*.md` and `src/**` out as LF.
- It writes into `index.html`: the import map entries `./src/…/x.js → ./src/…/x.js?v=<hash>`, `<meta name="src-hash">`, and the entry script's `src="./src/client/main.js?v=<hash>"` (an entry `src` is not remapped by the import map).
- It writes into `sw.js` (`// precache:start … // precache:end`): `SRC_HASH` + `PRECACHE_LOCAL` + `PRECACHE_SRC`.
- It also writes the `./vendor/three/…?v=<hash>` import map entries and `THREE_VERSION` (`r` + the vendored `REVISION`) + `PRECACHE_THREE` into `sw.js`.
- Import maps also remap the modules' relative imports, so a shell only ever loads its own module versions (no mix of old and new; no dynamic `import()` in the game).
- Rerun it after any change to `src/` and after merging `master` into a branch; `--check` only compares. `tests/pwa.spec.js` fails on stale hashes, import map or `SRC_HASH`.
- A module change changes no `SW_VERSION`.

### Version and `SW_VERSION`

- The game version is `package.json` `version` (semver; `1.0.0-dev` between releases). `npm run precache` writes it into **`<meta name="game-version">` of `index.html`**. There is no version module: a module would make every release change the module set.
- `buildVersion()` (`src/client/errors.js`) = `<version>+<SRC_HASH>`, read from the two metas (`game-version` and `src-hash`). Settings, the grown-ups screen and the error log show it.
- Precache also writes `SW_BUILD`, `SW_STRATEGY` and `SW_VERSION` = `bebebe-<version>-b<SW_BUILD>` (e.g. `bebebe-1.0.1-dev-b7`) into the generated block of `sw.js`.
- `SW_STRATEGY` is a hash of `sw.js` outside its generated blocks plus the cached shell files (icons, manifest). When it changes, precache adds 1 to `SW_BUILD`.
- Nobody edits these by hand; `--check` and `tests/tooling.spec.js` fail on a stale value.
- A release (`npm run release -- X.Y.Z`, `docs/release.md`) changes the version, that is the shell's meta and `SW_VERSION` only. The caches keep their names (they carry `SW_BUILD` and the hashes), so installed apps download no code and no sprite again.
- The audio block of `sw.js` is generated by `npm run audio`, the sprite block by `npm run assets`; precache counts them as generated (no `SW_BUILD` bump).

### Install, activate, fetch

**Install.**

- It first fetches `./` and `./index.html` (`cache: "reload"`) and refuses to install unless both carry this `SRC_HASH`: a half-deployed site leaves the active version alone.
- A complete src cache of the same `SRC_HASH` (a sprite-only or three.js deploy) is kept and only gets the fresh shell. Otherwise the src files are added all or nothing (a failed install deletes only a cache it made), then the shell and the marker.
- Then three.js and the sprites; then `skipWaiting()`.

**Activate.** It deletes our caches of other names except, per kind, the newest previous one (`KEEP` = 2: a page of the previous version may still be open). For `src` it keeps the newest previous **complete** one. Old-style names are deleted; then `clients.claim()`.

**Fetch.**

Where a route below reads several of our caches, this version's come first and the older ones are listed only after a miss in them (`ourMatch`).

- **Navigations and `index.html` are network-first.** The cache answers when the network fails, returns a non-OK status, or takes longer than `NET_TIMEOUT_MS`. Root fallback `./`; the cached shell is looked up in this worker's src cache first.
- **Shell rule.** A network-fetched `index.html` is stored only into the complete src cache named by its own `<meta name="src-hash">`.
  If there is none yet (the new worker has not finished installing) it is shown but not cached, so a cached shell always has its modules. It is stored under its address **without the query**: a room code or any `?x=` is never a cache key, only the install's two keys, `./` and `./index.html` (SPEC-070).
- **Versioned modules** (`/src/…?v=`): cache-first from any of our caches, else the network, never written.
- **Unversioned `/src/` URL** (the shell never asks for one): network only, no cached copy of another version.
- **`/vendor/`**: cache-first from the three.js cache (`CACHE_THREE`), else the network, never written.
- **`/assets/`**: cache-first, **this version's `CACHE_ASSETS` first**, then the other caches of ours (`ourMatch` in `sw.js`: only names with `CACHE_PREFIX` of a known kind, so another app's `*-assets-*` cache on this origin is never read). A redrawn sprite of a new deploy wins over the previous build's copy, which is kept for a rollback and an open old page.
- **Sprite repair.** Whenever the network answers a navigation, `repairArt(event)` compares `PRECACHE_ASSETS` with the keys of `CACHE_ASSETS` and fetches each missing sprite again: one after the other, failures ignored, a sprite that failed is not asked for again in this worker's lifetime, one pass at a time. So a sprite the browser evicted or the install could not fetch comes back on the next online start. `tests/offline.spec.js` asserts `__bb.artInfo.ok === total` offline after the install.
- **`/icons/`**: cache-first, `CACHE_SRC` first (a redrawn icon is a new `SW_BUILD`, so a new src cache).
- **`/assets/audio/`**: this version's audio and tracks caches, then the network (the answer is stored); only when the network fails, the previous builds' audio and tracks caches.
- **Everything else** (the manifest, an unversioned file): network-first with our caches as fallback, nothing written.

### `vendor/three/`

- The minified r187 build files under the original names (`three.module.js` imports `./three.core.js`). The npm package ships no minified build, so they are jsDelivr's Terser minification of the npm files, licence headers kept. Also `LICENSE` + `package.json`; listed in `THIRD_PARTY_LICENSES.md`.
- `npm run vendor:three` (`scripts/vendor-three.js`, a dev tool) re-creates them from the version pinned in `package.json` (must equal `node_modules/three`), then runs precache. A test checks vendored `REVISION` = `package.json` = `node_modules`.
- Start times before/after: `reports/perf.md`.

### Registration guard

`registerServiceWorker()` in `main.js`, after `__bbReady`: only on `http:`/`https:` with `navigator.serviceWorker`, inside `try/catch`, a rejected promise swallowed. Nothing happens on `file://` or in the claude.ai page.

### "New version is ready" hint

`register()`'s registration goes to `initUpdates` (`update.js`).

- A candidate is the registration's **waiting** worker, an `updatefound` worker that reaches `installed` on a controlled page, or the new controller after a `controllerchange` (it skipped waiting and took over). The first `controllerchange` of a page that began without a worker is the first install claiming it and is skipped, so a first-visit session still sees a later update.
- The candidate is asked `{ type: "VERSION" }` on a `MessageChannel` and `sw.js` answers its `SRC_HASH`. `updateReady()` becomes true only when that differs from the page's `<meta name="src-hash">`: `index.html` is network-first, so a page loaded after a deploy already runs the new modules, and the new worker installing under it (also a sprite-only or `SW_BUILD`-only change) is no update.
- A page coming back to the foreground (`visibilitychange` to visible) asks `registration.update()`.
- `drawHome` then draws a yellow paper note `home:update` (`LOOK.UPDATE_NOTE`, `I18N.*.updateReady`). The column above it gets the room, so it never covers a button. Home only, never in a level.
- A tap runs `applyUpdate()`: the saves are flushed, `SKIP_WAITING` goes to the waiting worker (`sw.js` answers with `skipWaiting()`), and the page reloads on `controllerchange` or after `LOOK.UPDATE_NOTE.wait` s. With no waiting worker it reloads at once.
- Tests: `tests/pwa.spec.js` (a stubbed `registration.waiting`, a real takeover through `withOwnServer`, the 667×375 fit in four languages and three font scales).

### iOS

On iOS the home-screen app has its own `localStorage`, separate from Safari.
