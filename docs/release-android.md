# The Android app's game updates (SPEC-061)

The installed app gets the game's files from our site, like the website does, without a store release. A store release is only for native changes. How the app works: `docs/android.md`. The site's release train: `docs/release.md`. The code: `src/client/app-update.js`, `src/client/app-manifest.js`, `scripts/app-bundle.js`.

## What a bundle is

- **The bundle** is the site build `_site/` minus what only a website has (`sw.js`, `_headers`, `version.txt`, the `app/` folder), with the app's Content Security Policy in its `index.html` and a stamp `<meta name="app-build" content="<built>-<sha>">`. It is one zip, `app-bundle-<sha>.zip`, plain deflate with sorted names and fixed times, so the same files make the same zip.
- **The manifest** `app-update.json` names it: `{ version, srcHash, compat, minNative, built, issued, url, sha256, sig [, hold] [, rollback] }`.
  - `version` is the commit sha, `built` its commit time (epoch seconds). A sha has no order, so "older" is decided by `built`.
  - `issued` is the signing time. `sha256` is the zip's hash. `url` must start with `CFG.APP_UPDATE.BUNDLE_BASE`.
  - `minNative` is the lowest app `versionCode` that can run the bundle (below).
- Both files are published by the site Worker under `/app/` (`https://atrapar.bebebegames.com/app/`). The manifest is `no-cache`, the zip is named by its sha and `immutable`. Only the page origin of the app (`https://localhost`) may read them (CORS).
- The app (only the app: native code asks, the web does nothing) checks on start and on resume, at most once per `CFG.APP_UPDATE.CHECK_EVERY` (1 hour), downloads in the background and switches at the next safe moment: the home screen or the map, never in a level, the story, a purchase or an online room, after the saves are written. The built-in files stay as the last fallback.
- **Update now** (the online error screen "the game needs an update") downloads at once, with a progress bar, and reloads into the bundle. When the bundle needs a newer app, it opens Google Play's update instead.

## The signature

- **ECDSA P-256 with SHA-256**, the signature as base64 of `r||s` (IEEE P1363, 64 bytes), over the canonical JSON of every field except `sig`: keys sorted, no spaces (`signedText` in `app-manifest.js`, the one definition both ends call). So `built`, `issued`, `hold` and `rollback` are signed too.
- The spec chose Ed25519. It changed: the WebCrypto of a WebView older than Chrome 137 cannot check Ed25519, and the app's floor is Chrome 94 (the CI emulator has Chrome 113). ECDSA P-256 works on every WebView, with no vendored crypto and no native code. Node's default DER form of a signature does not verify in WebCrypto; a test pins the P1363 form.
- The public key is `DEPLOY.APP_UPDATE.PUBLIC_KEY` of `src/core/deploy.js` (SPKI, base64), compiled into the app. An empty key makes the app refuse every manifest (fail closed).
- **The chain of trust**, in this order:
  1. the page reads the manifest and checks its shape, its `url` and its **signature** (WebCrypto) before any download;
  2. the update plugin downloads the zip and checks its **SHA-256** against the signed `sha256` natively (`checksum`); a mismatch is a failed download;
  3. only then `set` switches to it.
     An unsigned or wrongly signed bundle is never activated.
- The signature check is JavaScript (the page). A native check before `set` is in `specs/BACKLOG.md`.

## Replay and downgrade

- `issued` only grows. The app keeps the highest `issued` it has accepted and refuses a manifest with a lower one (`replayed`): an old signed manifest, a `hold` included, cannot be played again. A rollback is a **newer** `issued` that names an **older** bundle.
- **The floor** is `max(the stored issued, the running files' built)`: a manifest issued before the commit time of the files that run is a replay by definition, so a fresh install cannot be taken below its own files.
- The stored `issued` is in the app's store under `native-update-issued`. It is **not** a `bebebe-*` key on purpose (like `native-save-moved`): "Erase all data" keeps it, so an erase can never reopen a replay. It is not player data and not in the save or its copies.
- A bundle older than the running one is taken only when its manifest is a signed `rollback`. A version that was rolled back by the plugin (it did not start, below) is remembered as bad and is not tried again.
- `built` orders builds: the train refuses a commit dated more than 60 s ahead of its own clock, or the app would take a manifest signed now for a replay of the commit's time.

## When a store release is needed

A bundle can only run on an app that has everything it calls. So a **store release** (a new `versionCode`) is needed when the native side changed: a Capacitor plugin added, removed or moved to another minor version, a gradle dependency, `variables.gradle`, or the app's own Java / Kotlin.

- `android/native-version.json` holds `{ bundleNeeds, nativeFingerprint }`. `bundleNeeds` is the lowest app `versionCode` a bundle can run on; the build copies it into the manifest as `minNative`.
- `nativeFingerprint` is the hash of what a bundle can call: the plugins of `android/capacitor.settings.gradle` (each with major.minor from `package-lock.json`; a patch release does not change what a bundle may call), the `dependencies` of `android/app/build.gradle`, `variables.gradle` and the app's Java / Kotlin sources.
- A spec that changes any of these runs `node scripts/native-version.js --update` (`bundleNeeds` = the `versionCode` of `package.json`, the fingerprint re-read). `tests/core/native-version.test.mjs` fails when the fingerprint moved and `bundleNeeds` did not: a bundle that calls a missing plugin must never reach an old app.
- An app with `minNative` above its `versionCode` does not switch. It asks Google Play for an update: **flexible** when Play has a newer app and the running bundle is fine, **immediate** when Update now needs a bundle this app cannot run or Play marks the update high priority (`CFG.APP_UPDATE.PLAY_HIGH_PRIORITY`, 4). Never in a level.
- `bundleNeeds` today is 10001: the `versionCode` of the first app that has the updater. Older apps have no updater and never see a bundle.

## The release train

`.github/workflows/release.yml`, in order:

1. `resolve` fixes the commit and the mode of `app_manifest` (below). It refuses a run that is **not started from master** when the ref has a bundle script, and a commit whose time is in the future of the runner's clock.
2. `build` has **no key**. It runs the code of the ref being deployed: the site, then `node scripts/app-bundle.js build`, which writes the zip into `_site/app/` and `app-fields.json` (the manifest without `issued` and `sig`) into the `app-build` artifact.
3. `sign-bundle` is the **only job with the key**: environment `app-signing`, `master` only (`github.ref == 'refs/heads/master'`). It checks out the workflow's own commit (master's code, never the ref's), checks that the zip is the one `app-fields.json` names, adds `issued` and `sig`, and uploads only `app-update.json`. A last step fails if the private key's text is in the unpacked zip or the manifest.
4. `staging`, `production` (the server, when needed) and `deploy-site` all need `sign-bundle`: **a missing secret or a failed signature stops every deploy** before anything goes live. A ref from before SPEC-061 has no bundle script: the site builds as it did.
5. `deploy-site` publishes the zip and the signed manifest with the rest of `_site/`; `live-smoke` checks that the live manifest names this commit, that its zip's sha256 matches, and the headers.

`sign` signs every field `app-fields.json` has (a field of a newer format is signed, not dropped) and checks only the `url` and the zip's sha256, so master's `sign` can sign a ref built with another version of the format.

## Hold and rollback

Each of these is a **full train**: the tests run first, then build, sign, deploy, smoke. Start it from master.

- **Hold**: the apps keep the bundle they run and do not switch (a waiting downloaded bundle is dropped). The manifest is this commit's bundle with `"hold": true`, signed with a new `issued`.

  ```
  gh workflow run release.yml --ref master -f app_manifest=hold
  ```

  To lift it, deploy anything with `app_manifest` empty (a normal push to master): a newer `issued`, no `hold`.

- **Rollback of the apps**: the manifest names an older bundle with `"rollback": true`.

  ```
  gh workflow run release.yml --ref master -f app_manifest=rollback:vX.Y.Z
  ```

  The run rebuilds **that tag's** bundle: its tree is checked out and built by its own `scripts/site.js` in a step without the key, bundled by the current `app-bundle.js` with that tag's `built`, sha and `android/native-version.json`, and served as `app-bundle-<sha>-r<run id>.zip` (a name of its own, so an earlier immutable zip of the same commit never mismatches). A tag from before SPEC-061 is refused: its app could never update again.

- **Rollback of the site and the apps together**:

  ```
  gh workflow run release.yml --ref master -f ref=vX.Y.Z -f app_manifest=rollback:vX.Y.Z
  ```

- **`-f ref=vX.Y.Z` alone rolls back only the site** (`docs/release.md`). The apps stay on their newer bundle unless `app_manifest=rollback:vX.Y.Z` is also given. A rollback of the site to a ref from before SPEC-061 leaves the apps on the bundle they run.

Automatic rollback on the device (no command): after a switch the new bundle calls `notifyAppReady()` once the home screen has drawn. If it does not within `CFG.APP_UPDATE.READY_WAIT` (30 s; `capacitor.config.json` `appReadyTimeout` is that times 1000, a test pins the two), or it crashes first, the plugin goes back to the previous bundle. The failed bundle stays in the plugin's list with status `error` (`autoDeleteFailed` is off): that list is the memory of bad versions. The rollback is written to the error log (numbers and version only).

## Key custody

- **The private key is an environment secret** `APP_BUNDLE_SIGNING_KEY` of the GitHub environment **`app-signing`**. Its deployment policy allows the **master branch only**, with **no tag policy**: `release.yml` never runs on a tag, and a dispatch of `--ref <tag>` must not reach the key (a rollback is `-f ref=vX` started from master, so `github.ref` is master).
- The exact setup commands are printed by `node scripts/app-key.js --new` (Andrei runs it in his own terminal; it prints the pair and writes no file) and are in its header. In short: `gh secret set APP_BUNDLE_SIGNING_KEY --env app-signing --repo Andrei-Danilin/bebebe-game`, then **delete any repository-level copy** (`gh secret delete APP_BUNDLE_SIGNING_KEY --repo Andrei-Danilin/bebebe-game`). Then close the terminal or clear its history.
- **GitHub creates an unprotected environment by itself** when a job names one that does not exist. Until the policy is set and the secret moved, the repository-level secret works and anyone who can push to master can reach the key: set the policy first.
- Andrei keeps the private key in his password manager plus an offline backup (decision D-6). It is never in the repository, a test, a log or a command line (hard rule 9).
- **Rotation** needs a **store release**: the public key is compiled into the app. A new key signs bundles that old apps refuse; the old apps keep what they run. Plan it like a native change.
- A lost key has the same effect: no bundle can be signed that the installed apps accept, until a store release ships a new public key.

## Size and data use

- The zip is about **18.1 MB**. A Workers static asset may be **25 MiB**, and `app-bundle.js` refuses to write a bigger zip, so the core test fails on the branch that crosses it. The audio and sprite budgets keep the worst case near 21 MB.
- The **whole bundle is downloaded for every release**. Delta updates of several files are a later spec (`specs/BACKLOG.md`).
- **Wi-Fi only** (SPEC-082, Andrei 2026-12-03): a background bundle download and Play's flexible offer start only on Wi-Fi or a wired network (`navigator.connection.type` in `BACKGROUND_NETWORKS` of `src/core/deploy.js`; the switch is `CFG.APP_UPDATE.WIFI_ONLY`). On mobile data the signed manifest is still read (holds and rollbacks still apply) and the download waits until the network changes to Wi-Fi. **Update now** and Play's immediate update work on any network. The emulator smoke's test build has `WIFI_ONLY` off and fails if the WebView reports no network type.
  - A download that started on Wi-Fi finishes on mobile data if the phone leaves Wi-Fi (`specs/BACKLOG.md`).
  - A phone hotspot reports `wifi`, so it counts as Wi-Fi.
  - A WebView that never reports `wifi` gets fixes only through Update now or a Play high-priority release.

## Permissions

The app asks for `INTERNET`, `ACCESS_NETWORK_STATE` and `WAKE_LOCK` (the last two are the update plugin's WorkManager: a download runs while the network is up and keeps the phone awake for its length). `RECEIVE_BOOT_COMPLETED` and `FOREGROUND_SERVICE`, which the plugin also asks for, are removed in the app's manifest (Andrei, 2026-12-03): the app downloads only while the game is open, never at boot or in the background. `scripts/app-permissions.js` is the one allow-list, checked on gradle's merged manifest. Details: `docs/android.md` "Permissions".

## Checks

- Core tests: `tests/core/app-bundle|app-manifest|app-update|app-key|native-version|app-site|app-updater-config.test.mjs` (a fake plugin; the manifest rules, signature good / wrong / missing, the safe moment, the interval, hold, rollback, the replay floor).
- **Bundle boot test** (SPEC-085) `tests/app-bundle-boot.spec.js`: runs in every Tests run (a shard like any spec, no Android SDK), before the emulator smokes, and tells in seconds what they tell in minutes. It builds the real zip (`buildSite` then `buildBundle` of `scripts/app-bundle.js`, read back by `scripts/zip-read.js`), answers every request to `https://localhost` from the zip (404 for anything else) in a context with the CSP **enforced** (no `bypassCSP`), with a fake Capacitor bridge (`isNativePlatform` true, Preferences in memory, a recording `CapacitorUpdater`). It passes when the game reaches the home screen (`__bb.mode === "home"` and `__bbReady`) and `notifyAppReady` was called once, within `CFG.APP_UPDATE.READY_WAIT`; with no `securitypolicyviolation`, no console error, no 404, and no request to a host outside `https://localhost` except those the app's `connect-src` allows (none is needed to reach home). A second test, "a broken bundle is caught", checks three bad bundles (a module missing from the zip, the app's CSP without the import map's hash, a module that throws) fail with a clear message. Run it alone: `npx playwright test tests/app-bundle-boot.spec.js`. It is skipped under `PW_FONT=ci` (that mode adds an inline style the app's CSP refuses).
- **Emulator smoke** `scripts/app-update-smoke.js`, job `update-smoke` of `android.yml`: its own test APK (a throwaway key made in the job, its public half in the test build only), a manifest server on the runner at `10.0.2.2` (cleartext allowed in the patched test project, never committed). Start on built-in bundle A, publish a signed bundle B, the app switches at the home screen and keeps the save; a bundle signed by another key is refused; a bundle whose entry module throws rolls back. `sign` needs `update-smoke` green.
- Both emulator smokes (`smoke`, `update-smoke`) run on the plain Android image (`target: default`, API 34, no Google services) and print the WebView they have. The `google_apis` image's failing Google services killed the app.
