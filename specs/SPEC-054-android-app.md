# SPEC-054 — The Android app: Capacitor wrapper, native saves, Back button, icons, signed builds

Status: in progress (application id confirmed 2026-12-01; the upload key and its four secrets are still Andrei's, needed only by the signed AAB job)
Complexity: L
Branch: SPEC-054-android-app
Decided by:
- **Andrei (2026-11-26, D-2):** Capacitor for both stores; the web version stays a PWA.
- **Andrei (2026-11-29):** after online play, Google Play comes first (iPhone later).
- Earlier decisions it follows: the device floor D-10 (WebGL2 / GLES 3.0, Android WebView ≥ Chrome 94); weak devices D-4/D-17; D-14 (Android Back on the home screen).
- Everything else: Claude (spec author), from the release review (`docs/reviews/release-readiness.md`: RR-21, 33, 35, 36, 37, 40, 62, 70, 77) and BACKLOG.

## Description
A real Android app made from the same game:
- installed from Google Play, opening offline on the first start;
- its saves are safe across app updates and phone changes;
- Android's Back works;
- the screen fills the phone in landscape.

The web build stays as it is. This spec makes the app and a signed build in CI. The purchase is SPEC-055; the store listing and the upload are SPEC-056.

## Context
- **Capacitor:** v8 is the current major (released December 2025); its Android project uses `minSdkVersion = 24`, `compileSdkVersion = 36`, `targetSdkVersion = 36`, and needs Node 22+ and Android Studio Otter (2025.2.1) or newer.
- **Google Play:** from August 31, 2026, new apps and app updates must target **Android 16 (API 36)**. Capacitor's target SDK is tied to its major, so a new Capacitor major comes every year before August 31 (SPEC-053's deadlines file).
- **Saves:** SPEC-025's async storage seam (`src/client/save.js`, `setBackend` in BACKLOG) and its schema/rollback rules.
- **Service worker** (`sw.js`), `CFG.ONLINE.ORIGINS` (already lists `capacitor://localhost` and `https://localhost`), `CFG.ONLINE.SHARE_BASE` (BACKLOG, SPEC-013), the Back guard (SPEC-033/049), the fullscreen button (hidden when native, RR-34 done), the debug flags.

## Out of scope
- The purchase (SPEC-055), the store listing and uploading to Play (SPEC-056), iOS (later).
- Push notifications, analytics, ads: never (kids' category).

## Acceptance criteria
### The project
1. **Capacitor 8 Android project** in `android/` with `@capacitor/core`, `@capacitor/android` and `@capacitor/cli`:
   - the application id is **`com.bebebegames.atrapar`** (Andrei, 2026-12-01; step 1) — **never changed after the first upload**;
   - the app name is "BeBeBe Atrapar";
   - versions come from `package.json`: `versionName` = the semver, `versionCode` = a number derived from it (major × 10000 + minor × 100 + patch), one source (BACKLOG, SPEC-025 review).
2. **What goes in** (RR-62):
   - `webDir` is built by `npm run app:web` from an explicit allow-list (`index.html`, `src/`, `vendor/`, `assets/`, `icons/`, the manifest) — no `v1-2d/`, tests, art sources or reports;
   - debug flags (`?sim`, `?phone`, `?standalone`, `?server=`, `?full=`) are ignored in the native build.
3. **Pinned origin** (RR-33): `server.androidScheme` = `https` and `server.hostname` = `localhost` are set explicitly, and a test fails if `capacitor.config.*` changes them. Changing them would wipe every child's WebView storage.
4. **No service worker in the app** (RR-35): when native (`Capacitor.isNativePlatform()`), the service worker is not registered (and an old one is unregistered); offline comes from the bundled files.

### Saves
5. **A native save backend** (RR-21):
   - Capacitor Preferences behind SPEC-025's async storage seam (`setBackend()` called by `main.js` before `loadSave`; timeouts on the probe and the reads);
   - on the first native start, the WebView `localStorage` save, if any, moves into it once;
   - Android Auto Backup is on for the preferences file, so a new phone restores the save;
   - tests: the seam with a fake backend (Node); on a device, the save survives an app update (install the old build, play, install the new one) and a clear-cache.

### The phone
6. **Android Back** (RR-70, D-14): Capacitor's `backButton` event calls SPEC-025's `goBack()`. On the home screen, the Leave question (SPEC-033) then exits the app; the tutorial resume card and every other card close with Back (SPEC-049/050's generic card cancel).
7. **Full screen in landscape** (RR-37): landscape only (both directions), immersive (system bars hidden, swipe to show), edge-to-edge with safe areas through a system-bars plugin and CSS fallbacks. Checked on a notched phone in both directions.
8. **The device floor** (RR-36, D-10):
   - `<uses-feature android:glEsVersion="0x00030000" android:required="true"/>`;
   - a WebView version check at start that shows the existing "This device can't show the 3D game" screen below Chrome 94;
   - `minSdkVersion` stays Capacitor's 24.
9. **Icons and splash** (RR-40):
   - an adaptive icon (foreground and background) and a monochrome icon, made from `art/2_icon.webp` by a script (`npm run app:icons`);
   - a native splash in the game's paper colour with the logo, kept until `window.__bbReady`;
   - also `"id": "./"` and `"lang"` in `manifest.webmanifest` (with an `SW_VERSION` bump), from the same review item.
10. **Online from the app:**
    - the app's origin `https://localhost` is allowed by the prod Worker (SPEC-014's per-environment `ORIGINS`);
    - `CFG.ONLINE.SHARE_BASE` points room links at the web address (`https://play.bebebe-atrapar.workers.dev/?room=CODE`, or the domain later);
    - the app opens such a link as a room join only after packaging deep links (later); for now the child reads the code aloud.
11. **No new permissions** except INTERNET, plus `com.android.vending.BILLING` from SPEC-055. No location, camera, microphone, contacts or notifications. A test reads the merged manifest and fails on any other permission.

### Builds
12. **Signed release builds in CI** (RR-77):
    - `android.yml` builds an AAB on a version tag (`v*`) and on manual dispatch, signed with the **upload key** from repository secrets (`ANDROID_UPLOAD_KEYSTORE` base64, `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_KEY_PASSWORD`, `ANDROID_UPLOAD_STORE_PASSWORD`);
    - the AAB is kept as an artifact (90 days);
    - Google holds the app signing key (Play App Signing, set up in SPEC-056);
    - a debug APK on every PR that touches `android/` or `src/` (artifact, for Andrei's phone).
13. **Checks in CI:** `./gradlew lint` and a smoke test on an Android emulator (API 34+ with Google APIs, GPU swiftshader): the app starts, the home screen draws, Play opens a level, Back returns to the map. Runs only on tags and when `android/` changes, to save CI minutes.
14. **Dependabot** gets the `gradle` ecosystem for `android/` (weekly, grouped minors). SPEC-053's deadlines file gets the Capacitor and target-SDK rows.

### Docs
15. **Docs to update:**
    - `docs/android.md` (new): how to build and run on a phone (`npx cap sync android`, Android Studio, `npx cap run android`), signing, versions, the pinned origin, saves;
    - `CLAUDE.md` (the native rules: never change the scheme or hostname, never commit keystores);
    - `README.md`;
    - `docs/reviews/release-readiness.md`: the RR items done.

## Implementation steps (TDD where it applies)
1. **Andrei, once (the run prints these and waits):**
   - confirm the application id;
   - create the upload keystore with Claude Code's help (`keytool`, run in his terminal, passwords typed by him);
   - store the keystore file and passwords in his password manager plus an offline backup (decision D-6);
   - add the four `ANDROID_UPLOAD_*` secrets with `gh secret set`.

   The keystore is never committed and never put in the repository folder.
2. Capacitor project, `app:web` allow-list, pinned origin test, no service worker when native.
3. Native saves and the one-time move; tests.
4. Back, immersive landscape, device floor, permissions test.
5. Icons and splash.
6. CI: signed AAB on tags, debug APK on PRs, emulator smoke; Dependabot gradle.
7. Andrei installs the debug APK on his phone and plays a level, online included; fixes; docs; reviews; merge.
