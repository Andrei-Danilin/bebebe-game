# The Android app (SPEC-054)

The same game in a Capacitor wrapper: installed from Google Play (SPEC-056 uploads it), opens offline from the first start, keeps its save across updates and phone changes. The web version stays a PWA. The purchase is SPEC-055.

## What it is

- **Capacitor 8** (8.6.3), project in `android/`, settings in `capacitor.config.json`.
- **Application id `com.bebebegames.atrapar`.** Never changes after the first Play upload. Name "BeBeBe Atrapar".
- Landscape only (`sensorLandscape`, both directions), immersive (system bars hidden, a swipe shows them), cutout mode `shortEdges` (`res/values-v28`). `minSdk` 24, `compileSdk` and `targetSdk` 36 (`android/variables.gradle`).
- `<uses-feature glEsVersion 0x00030000 required>`: Play does not offer the app to a phone without GLES 3.0 (three.js needs WebGL2).
- The game files in the app are the site's without `sw.js` (`scripts/app-web.js`: `SITE` of `scripts/site.js` minus the worker; `v1-2d/`, tests, art sources, docs and reports never get in). Its `index.html` carries the Content Security Policy without localhost.

## Build and run on a phone

Needs JDK 21 and the Android SDK (Android Studio does both).

```
npm ci
npm run app:web          # builds app-web/ (gitignored)
npx cap sync android     # copies it into android/
npx cap run android      # or open android/ in Android Studio and press Run
```

Without a phone at hand: the **Android** workflow (`android.yml`) attaches a `debug-apk` artifact (14 days) to every push of a `SPEC-*` branch that changes the Android files or the game (`src/`, `index.html`). Download it (`gh run download <id> -n debug-apk`), enable "install unknown apps" on the phone and install it. A debug build allows WebView debugging (`chrome://inspect`).

## Versions

`versionName` and `versionCode` come from `package.json` (`android/app/build.gradle`).

- `versionCode` = major x 10000 + minor x 100 + patch of the `major.minor.patch` prefix. Minor and patch stay below 100 (gradle and `scripts/app-version.js` both refuse more).
- `1.0.1-dev` and `1.0.1` share a code. A release is plain `X.Y.Z`; the release job refuses a `-dev` version on a tag or on `master`.
- `scripts/app-version.js` is the same rule in Node; `tests/core/app.test.mjs` runs gradle's expression against it, and CI compares the built manifest with it.

## The pinned origin

The app's page lives on `https://localhost`: `server.androidScheme` = `https` and `server.hostname` = `localhost` in `capacitor.config.json`. **Never change them**: the WebView's storage belongs to that origin, and a change loses every child's data on update. A test fails when the file changes them.

The online servers allow this origin (`CFG.ONLINE.ORIGINS`). Room links point at the web address (`SHARE_BASE`); the app does not open `?room=` links yet, the child reads the code aloud.

## Game updates (SPEC-061)

The app gets the game's files from the site without a store release; `docs/release-android.md` has the bundle, the signature, hold and rollback, and key custody.

- **The updater** is `@capgo/capacitor-updater` (MPL-2.0, `THIRD_PARTY_LICENSES.md`) in **manual mode**: `capacitor.config.json` `CapacitorUpdater` has `autoUpdate` false and the cloud's three addresses (`updateUrl`, `statsUrl`, `channelUrl`) empty, `allowModifyUrl` and `allowSetDefaultChannel` false, `disableJSLogging` true and `osLogging` false. There is **no Capgo account or channel**, and the plugin sends no statistics. `appReadyTimeout` = `CFG.APP_UPDATE.READY_WAIT` x 1000 (a test pins it); `autoDeleteFailed` is false, so a bundle that was rolled back stays in the plugin's list with status `error`: that list is the memory of bad versions. The same plugin carries Google Play's in-app updates (`com.google.android.play:app-update`), so there is no second plugin.
- **The page checks the signature** (`app-update.js`, WebCrypto) before any download; the plugin checks the zip's SHA-256 natively; then `set`.
- **`bundleNeeds`** (`android/native-version.json`): the lowest app `versionCode` a game bundle can run on. A spec that adds or changes a plugin, a gradle dependency or native code runs `node scripts/native-version.js --update` and the app ships in a store release; `tests/core/native-version.test.mjs` fails otherwise.
- **The plugin's on-device id.** The library makes a random UUID for itself on the device. It is never sent (no statistics, no cloud address), logging is off, and it is not in Auto Backup or cleared by Erase.
- **What the network sees.** The manifest is a plain GET (the WebView's default User-Agent). The zip download is made by the plugin and carries the plugin's own User-Agent (the app id and the Android version). Nothing that names the child or the device is added (`docs/server-privacy.md`).
- **The origin does not change.** A bundle runs on `https://localhost` like the built-in files, so the save is untouched by updates; `tests/native.spec.js` and the emulator smoke check it.

## Saves

- The save lives in **Capacitor Preferences** (Android SharedPreferences file `CapacitorStorage.xml`) behind the storage seam: `useNativeStorage()` in `save.js` (called by `main.js` before `loadSave`) swaps the backend; `nativeBackend` in `storage.js` cuts every call after `LOOK.SAVE_NATIVE_TIMEOUT` s.
- **One-time move.** On the first native start a WebView `localStorage` save moves into Preferences (`moveSave`): only if Preferences has none or a lower `rev`; read back and compared; then the marker `native-save-moved` is written and every local `bebebe-save*` key is removed. A failed step leaves both stores untouched and the next start tries again.
- The marker has no `bebebe-*` name on purpose: "Erase all data" keeps it, so an erased save is never brought back from the old local copy.
- **A silent plugin** (no answer in time, one retry at twice the wait): the game plays from memory (`silentBackend`: the "not saved" note). It never falls back to `localStorage`, or a stale copy would be played and written over the real save.
- **Erase all data** clears both stores.
- **Auto Backup** (`allowBackup`, `res/xml/backup_rules.xml` for Android 11 and older, `data_extraction_rules.xml` for 12 and newer) includes only `CapacitorStorage.xml`, for the cloud backup and the device-to-device transfer. A new phone restores the save. The family's Google backup holds it, with the kids' typed names; the developer never receives it. The backup encryption flags are not set (Andrei's decision, BACKLOG).

## What differs in the app

- **No service worker.** `main.js` does not register one and unregisters an old one; offline comes from the bundled files.
- **Debug flags are ignored.** `debugSearch()` of `native.js` is empty in the app, so `?sim`, `?phone`, `?standalone`, `?server`, `?full`, `?perf`, `?lag`, `?jitter`, `?netdebug` never change a store build. The test doors of `__bb` are shut too.
- **Back button.** Capacitor's `backButton` event runs `backStep()` of `back.js`: an open card closes by its own way out, otherwise it is Escape (`goBack`). On the home screen that asks "Leave the game?"; Yes calls the App plugin's `exitApp`. No history guard in the app.
- **Exit button.** The home screen has a "🚪 Exit" button (`home:exit`, top left; `homeExit` in `ui/home.js`, drawn only when `isNative()`). It calls `ui.homeBack`, the same "Leave the game?" question as Back; Yes calls `exitApp`. The web has none.
- **No fullscreen button** (`fullscreenShown()` is false when native).
- **The splash** (paper colour and the logo, `drawable-nodpi/splash_icon.png`) is hidden by `main.js` at `__bbReady`, or by the start-failure card of `index.html`. The native backstop is `launchShowDuration` 20000 ms in `capacitor.config.json` (= `LOOK.SPLASH_MAX_S`), so a start that never finishes still ends it.
- **The WebView floor: Chrome 94** (`LOOK.WEBVIEW_MIN_CHROME`, decision D-10). The inline start script of `index.html` reads Chrome's major from the user agent and shows the "This device can't show the 3D game" card below it (it works even below Chrome 89, where no module runs); `main.js` then stops its boot.
- The bridge reaches the page through `addDocumentStartJavaScript` on WebView 96+; below that an inline script after the literal `<head>` (before the CSP meta) does it. A test pins the order.

## Permissions

`INTERNET`, plus `ACCESS_NETWORK_STATE` and `WAKE_LOCK`, which the update plugin's WorkManager needs for its downloads (SPEC-061, Andrei 2026-12-03); the `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE` it also asks for are removed in the app's manifest (`tools:node="remove"`): the app downloads only while the game is open, never at boot or in the background. WorkManager's `RescheduleReceiver` (boot) is disabled by default and stays off on API 24+, and nothing in the plugin starts a foreground service, so no component was removed (`com.android.vending.BILLING` comes with SPEC-055). No location, camera, microphone, contacts or notifications. `scripts/app-permissions.js` holds the one allow-list; `tests/native.spec.js` reads the app's and every plugin's manifest, and CI runs the script on gradle's **merged** manifest of the debug and the release build (a library can add a permission of its own). No FileProvider, no `google-services`, no signing in gradle.

## Icons

`npm run app:icons` (needs `sharp`) makes the adaptive, monochrome and legacy launcher icons and the splash picture from `art/2_icon.webp` into `android/app/src/main/res/` (a second run changes no byte). Commit the result. `tests/core/app-icons.test.mjs` checks that every file the XML names exists.

## CI: `.github/workflows/android.yml`

| Job | What | When |
|---|---|---|
| `debug` | `assembleDebug` + `lint`, the merged-manifest permission check, the `debug-apk` artifact | a `SPEC-*` push that changes `android/`, `capacitor.config.json`, the package files, `scripts/app-*.js`, `scripts/site.js`, `src/`, `index.html` or the workflow; a pull request that changes `android/` (Dependabot); a `v*` tag; by hand |
| `smoke` | the APK on an emulator (API 34, the plain Android image without Google services, software GL), driven by `scripts/app-smoke.js`: the bridge works under our CSP, the game starts and plays, Back returns to the map, the save survives an app update and a cleared cache, the version code matches | tags, by hand, and a push that changed the Android files; never for a `src/` change alone, never on a pull request |
| `update-smoke` | `scripts/app-update-smoke.js` on its own emulator and test APK (a throwaway signing key made in the job, its public half only in the test build; a manifest server on the runner at `10.0.2.2`, cleartext allowed only in that patched project): a signed bundle B downloaded with no reload at the home screen, then run after the app is killed and started again (switched to behind the splash, the old page never hides it), with the save kept, a bundle signed by another key refused, a bundle whose entry module throws rolled back; `sign` needs it | the same as `smoke` |
| `tour` | the device tour (`scripts/app-tour.js`) on an API 34 emulator with the Google APIs image (the other jobs use the plain one): splash, first launch, home, both landscape rotations and a portrait lock, a display cutout, a level and its win, the app stopped right after it, one short online room on **production** (the app hosts, a Chromium guest joins from the live site), Back, the launcher icon; screenshots, `tour.md` and the logcat go into the `tour-out` artifact (14 days) | by hand only (`gh workflow run android.yml --ref <branch>`) |
| `release` | an **unsigned** release AAB (`bundleRelease`); version, permissions and `debuggable` checked on the merged manifest; no secret, no caches | a `v*` tag; by hand |
| `sign` | signs the AAB with the upload key and keeps `release-aab` 90 days | a tag, or a hand start of `master`; only a commit that is on `master` |
| `upload` | SPEC-056: `scripts/play-upload.js` sends the signed AAB to Play's **internal** track (a pushed tag) or, on a hand start with the `upload` input on, to the track its `track` input names (`internal` or `closed`, Play's `alpha`), with the release notes of `store/notes/<version>/` in four languages; the secret `GOOGLE_PLAY_SA` of `play-upload` is read in its one step; never production (`docs/release-android.md`, "Releasing to Google Play") | after `sign` |

Both emulator smokes run on API 34 only (`target: default`, no Google services: the `google_apis` image's Google services died and killed the app), print the WebView they have. API 34 takes the `addDocumentStartJavaScript` path; the inline-bridge fallback (WebView 94-95) is pinned by a test of `index.html`'s order, but no device runs it. Dependabot has the `gradle` ecosystem for `android/` (weekly, minors and patches grouped); Capacitor's majors only come by a spec.

## Signing

- The **upload key** lives in the GitHub environment **`play-upload`** (Andrei's rule on it: the `v*` tags and the branch `master`) as four secrets: `ANDROID_UPLOAD_KEYSTORE` (base64), `ANDROID_UPLOAD_STORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_KEY_PASSWORD`. Only the `sign` job reads them, in one step; it builds nothing, signs with `jarsigner` (passwords by environment variable name, never on a command line), removes the keystore from `RUNNER_TEMP` and verifies the result.
- **The keystore is never committed and never put in the repository folder.** Its file and passwords are in Andrei's password manager plus an offline backup (decision D-6).
- Google holds the app signing key (Play App Signing, accepted in Play Console on 2026-12-17).
- The **service account** key of the `upload` job is the fifth secret of the environment, `GOOGLE_PLAY_SA` (SPEC-056): read by the one step that runs `scripts/play-upload.js`, never printed (the script scrubs it from every message). How it is made and what permission it gets: `docs/release-android.md`.
- A release: `docs/release.md` "The Android release".

## The yearly target-SDK deadline

Google Play requires a new target API level every year (normally by August 31). Capacitor's target SDK is tied to its major, so a new Capacitor major goes in before that date, as a spec. `security/deadlines.json` (`android` table + the `play-target-sdk-yearly` deadline) feeds `npm run maintenance:check`; its `ours` numbers are copies that `tests/core/security-config.test.mjs` keeps equal to `package.json` and `android/variables.gradle`.

## Device checks after a big change

Repeat on a real phone (the emulator smoke covers part of it):

1. **Update over the old build:** install the previous build, play, install the new one over it: progress is there.
2. **Clear cache** (Settings, Apps, Storage, "Clear cache", not "Clear data"): progress is there.
3. **Backup and restore:** `adb shell bmgr backupnow com.bebebegames.atrapar`, uninstall, reinstall with `adb shell bmgr restore`, progress is there.
4. **Kill right after a win:** swipe the app away a second after the result screen: the stars and coins are saved.
5. Back on every screen; both landscape directions on a phone with a notch; the splash ends; online room from the app.
