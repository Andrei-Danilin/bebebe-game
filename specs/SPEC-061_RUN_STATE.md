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

## Next
- Step 3: the train (build, sign, /app/ on the site Worker with CORS, CSP connect-src for the site origin, live-smoke).
- Step 4 open points: the plugin API (checksum, appReadyTimeout = READY_WAIT, `notifyAppReady`, a way to drop a waiting bundle on hold), the Ed25519 WebCrypto gap of old WebViews (then native verification), the bad-version list, Update now, Play in-app updates.
