# SPEC-085 — A test that boots the app's update bundle the way the app does

Status: done (merged by "Merge SPEC-085", see git log)
Complexity: M
Branch: SPEC-085-bundle-boot-test
Decided by:
- Andrei (2026-12-03, the run scope): add this test.
- Andrei (2026-12-03): keep the store signing blocked when the app's update test fails (today's `android.yml`: `sign` needs `smoke` and `update-smoke`); this spec does not change that.
- Claude: how (BACKLOG row "SPEC-061: A Playwright boot of the unzipped bundle under the app's CSP at https://localhost").

## Description
Nothing a player sees. Since SPEC-061 the release makes a zip of the game for the Android app (the site's files minus what only a site has, with the app's own Content Security Policy and a build stamp). The app unpacks it and serves it at `https://localhost`. If that zip cannot start, for example a file missing from it or something the app's CSP blocks, the app rolls back after `READY_WAIT` seconds, and only the slow emulator smoke would have noticed. After this spec every Tests run builds the zip with the real script and boots it in Chromium at `https://localhost`, with the CSP enforced and a fake app bridge, and checks that the game reaches its home screen and tells the updater it is ready.

## Goal
A change that would make the bundle fail to start (a file missing from the zip, a CSP violation under the app's policy, a module that throws in the native path, `notifyAppReady` never called) turns a Tests run red, without an emulator.

## Context
- `scripts/app-bundle.js build --site _site --out <dir> --version <sha> --built <epoch>` writes `app-bundle-<version>.zip` (plain deflate, no dependency) and `app-fields.json`; it uses `buildAppWeb` from `scripts/app-web.js` (the app's CSP: the index's policy without localhost, `csp.appPolicy`) and drops `SITE_ONLY` (`sw.js`, `_headers`, `version.txt`, `app/`).
- The app: Capacitor serves the files at `https://localhost` (`capacitor.config.json` `server.androidScheme` / `hostname`, hard rule 10); `src/client/native.js` reads the bridge (`isNative()`, the splash, debug flags ignored); `src/client/app-update.js` calls `adapter.ready()` (`notifyAppReady`) once the game is booted; the plugin rolls back without it within `CFG.APP_UPDATE.READY_WAIT`.
- Playwright: the config bypasses the CSP for the other tests (`bypassCSP`); `tests/csp.spec.js` enforces it. `page.route("https://localhost/**", …)` can serve files without a TLS server.
- The emulator smokes (`scripts/app-smoke.js`, `scripts/app-update-smoke.js`) stay; this test is the fast check in front of them.

## Out of scope
Changing the emulator jobs or the signing gate; a native signature check (BACKLOG R32); delta updates.

## Acceptance criteria
1. **The real zip.** The test runs `scripts/app-bundle.js build` (through its exported function, or the CLI) on a fresh `npm run site` output in a temp folder, and reads the zip it wrote. A small zip reader for the format `app-bundle.js` writes lives beside it in `scripts/` (store/deflate entries, `zlib.inflateRawSync`; no new dependency), with a round-trip unit test. → test: `tests/core/app-bundle.test.mjs` "the zip reader reads what the bundle writer wrote".
2. **Booted at https://localhost with the CSP on.** A Playwright test in its own context with `bypassCSP: false` serves every request to `https://localhost/` from the zip's files (404 for anything else at that origin), opens `https://localhost/index.html`, and injects a fake Capacitor bridge before any script (`isNativePlatform() → true`, `getPlatform() → "android"`, and fakes for the plugins the game calls: Preferences in memory, SplashScreen, App, CapacitorUpdater recording `notifyAppReady`). → test: `tests/app-bundle-boot.spec.js` "the bundle boots at https://localhost under the app's CSP".
3. **What it checks.** Within `READY_WAIT` (the test may wait less): the game reaches the home screen (the ready state the other tests wait for, through `__bb` only if the app build keeps it, otherwise through a DOM or canvas sign the app has, the run picks and says which); `notifyAppReady` was called once; no `securitypolicyviolation` event and no console error; no request left `https://localhost` except to the hosts the app's CSP allows (the online servers, the update manifest), and none of those is required to reach home. → same test.
4. **It fails for the right reasons.** Three negative cases prove it: a zip with one module removed, an app CSP with a needed hash dropped, and a bridge whose `notifyAppReady` is never reached because boot throws (inject a throwing module through the route) each make the check fail with a clear message. → test: `tests/app-bundle-boot.spec.js` "a broken bundle is caught" (one test, three cases, `softly()`).
5. **In CI.** The test runs in the Tests shards like any spec (`npm run shards` after adding it) and needs no Android SDK. The run states its time on CI.
6. Docs: `docs/release-android.md` (the boot test in front of the emulator smokes), `docs/architecture.md` "Tests and CI" (one line); BACKLOG: strike the row.

## Implementation steps
1. The zip reader and its test (AC 1).
2. The boot test (AC 2–3); then the negative cases (AC 4).
3. `npm run shards`, prepush, push, watch.
