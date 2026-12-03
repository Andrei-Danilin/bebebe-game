# SPEC-061 run state

- Spec: `specs/SPEC-061-app-live-update.md` (tier L). Branch `SPEC-061-app-live-update` off 9da013d (the SPEC-077 merge). Worktree `C:/tmp/bebebe-064`, `PORT=8127`.
- Secrets: no real signing key is ever made, printed or committed by a run. Andrei makes it in his own terminal (`node scripts/app-key.js --new`). Tests make a throwaway pair in memory. Until he gives the public key, `CFG.APP_UPDATE.PUBLIC_KEY` is `""` and the updater refuses every manifest (fail closed).
- The public key lives in one place: `DEPLOY.APP_UPDATE.PUBLIC_KEY` of `src/core/deploy.js` (merged into `CFG.APP_UPDATE`; outside `CORE_BUILD`).
- Notes for later steps:
  - Step 3: the app's page is `https://localhost`, the manifest is on the site origin, so the app's CSP `connect-src` needs the site origin (`scripts/csp.js`) and the `/app/*` files need `Access-Control-Allow-Origin` (`_headers`). The zip is fetched by the plugin natively (no CORS / CSP).
  - Step 4: the plugin may not verify Ed25519 before `set`; `app-update.js` verifies the zip itself first (SHA-256 + signature) — the native fingerprint (`android/native-version.json`) must be updated in the same commit that adds the plugin (`node scripts/native-version.js --update`).

## Plan
1. Key script: `scripts/app-key.js --new` (prints the pair, writes no file).
2. Manifest / signature / rules: `scripts/app-bundle.js` (zip + signed manifest), `android/native-version.json` + its core test, `src/client/app-manifest.js` (pure rules) + `src/client/app-update.js` (state, adapter, init), tests.
3. The train: build, sign, `/app/` on the site Worker, live-smoke, CSP / CORS.
4. Plugin + native verification, `notifyAppReady`, rollback, Play in-app updates, the Update now button in the app.
5. Emulator smoke, docs (`release-android.md`, `architecture.md`, `CLAUDE.md` line), CHANGELOG, privacy sentence.

## Done
- Step 1 (b6d3a6a): `scripts/app-key.js --new`; never run by a run.
- Step 2 (bc4e322, e14c56f, 50ef93f): `src/client/app-manifest.js` (signed text, parse, verify, verdict), `scripts/app-bundle.js` (zip without a dependency, signed manifest, key from the environment only), `scripts/native-version.js` + `android/native-version.json` { bundleNeeds, nativeFingerprint }, `src/client/app-update.js` (checker, safe moment, capgo adapter), `CFG.APP_UPDATE`, main.js wiring. Tests: `tests/core/app-key|app-bundle|app-update|native-version.test.mjs`.
- Decisions: the manifest has one more signed field, `built` (commit time, epoch seconds): a sha has no order, so "older than the running bundle" needs it. `android/native-version.json` keeps no `versionCode` (it comes from package.json; a copy would drift at every release). The check interval is kept in memory (once per process hour, a cold start checks again).

- Step 3: `build` job: one step with the key (`--release`; skipped only when the ref has no `scripts/app-bundle.js`), writes `_site/app/`; `_headers` /app/ lines (CORS = capacitor.config.json's origin, manifest no-cache, `/app/app-bundle-*` immutable; checked with `wrangler dev --assets`: Workers assets merge the blocks as expected); the app's CSP `connect-src` + site origin (`csp.appPolicy`); `live-smoke` `checkBundle`; `app_manifest` input.
- Rollback choice (AC 10): `-f app_manifest=rollback:vX.Y.Z` rebuilds THAT tag's bundle in this run (the tag's tree is checked out into `_rollback`, built by its own `scripts/site.js` in a step WITHOUT the key, bundled by the current `app-bundle.js` with `--rollback`, that tag's `built`, sha and `android/native-version.json`) and serves only that zip + the rollback manifest under /app/. A tag without `scripts/app-bundle.js` (before SPEC-061) is refused in `resolve`: its app could never update again. `hold` = this commit's bundle, manifest signed with `hold`. Both are full trains (tests, site deploy). The compat version is read from the bundled tree as TEXT (no old code runs in the process that holds the key).

- Step 4: `@capgo/capacitor-updater` 8.54.2 (MPL-2.0), manual mode, the cloud's three addresses empty; it also carries Play in-app updates (`com.google.android.play:app-update`), so no second plugin. The page verifies the signature (WebCrypto) before any download; the plugin checks the zip's sha256 natively (`checksum`); then `set`. `notifyAppReady` when the home screen is drawn (`appReadyTimeout` 10000 = `READY_WAIT` x 1000, pinned by a test). A rolled-back bundle stays in the plugin's list with status error (`autoDeleteFailed: false`): that list is the bad-version memory (Erase all data does not touch it: plugin state, not player data); `getFailedUpdate` tells the next run once, and it goes to the error log. Hold drops a waiting bundle. Update now in the app (`appUpdateNow`, `ui/online.js`), Play flexible / immediate (`CFG.APP_UPDATE.PLAY_HIGH_PRIORITY` 4). `bundleNeeds` stays 10001 (the version code of this unreleased line): bundles built from now on need the app that ships the updater; older apps have no updater and never see them.
- Step 5: `scripts/app-update-smoke.js` + job `update-smoke` of `android.yml` (its own test APK: throwaway key made in the job, public half in the test build only, manifest server on the runner at 10.0.2.2 with `usesCleartextTraffic` / `allowMixedContent` / `httpsOnly: false` patched into the synced project, never committed); bundles B good, C signed by another key, D whose entry module throws. `sign` now needs `update-smoke` too.

## Next
- Close: doc-keeper (`docs/release-android.md`, game-design, README, CHANGELOG, CLAUDE.md `bundleNeeds` line, the privacy sentence), the reviews, the first CI run of `android.yml` (only it proves the gradle build and the emulator checks).
