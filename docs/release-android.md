# The Android app's game updates (SPEC-061)

The installed app gets the game's files from our site, like the website does, without a store release. A store release is only for native changes. How the app works: `docs/android.md`. The site's release train: `docs/release.md`. The code: `src/client/app-update.js`, `src/client/app-manifest.js`, `scripts/app-bundle.js`.

## What a bundle is

- **The bundle** is the site build `_site/` minus what only a website has (`sw.js`, `_headers`, `version.txt`, the `app/` folder), with the app's Content Security Policy in its `index.html` and a stamp `<meta name="app-build" content="<built>-<sha>">`. It is one zip, `app-bundle-<sha>.zip`, plain deflate with sorted names and fixed times, so the same files make the same zip.
- **The manifest** `app-update.json` names it: `{ version, srcHash, compat, minNative, built, issued, url, sha256, sig [, hold] [, rollback] }`.
  - `version` is the commit sha, `built` its commit time (epoch seconds). A sha has no order, so "older" is decided by `built`.
  - `issued` is the signing time. `sha256` is the zip's hash. `url` must start with `CFG.APP_UPDATE.BUNDLE_BASE`.
  - `minNative` is the lowest app `versionCode` that can run the bundle (below).
- Both files are published by the site Worker under `/app/` (`https://atrapar.bebebegames.com/app/`). The manifest is `no-cache`, the zip is named by its sha and `immutable`. Only the page origin of the app (`https://localhost`) may read them (CORS).
- The app (only the app: native code asks, the web does nothing) checks on start and on resume, at most once per `CFG.APP_UPDATE.CHECK_EVERY` (1 hour), downloads in the background and **queues** the bundle at the next safe moment: the home screen or the map, never in a level, the story, a purchase or an online room, after the saves are written (SPEC-094). **A background update never reloads the page under the child.** Queued means the plugin's `next` bundle with the kill-only delay (`setMultiDelay` `kill`, set before `next`): the plugin clears the delay when the app is started again, and installs the bundle at the first move to the background after that (its own `installNext`, a reload nobody sees). So a bundle downloaded in one session runs from the session after the next one the app is sent to the background in — the first launch after the update still shows the old game, and a child who presses Home in a level right after that launch loses the level, as for any reload in the background. A bundle that the plugin already queues from an earlier run is not queued again (that would re-arm the kill delay at every launch and the update would never start). The built-in files stay as the last fallback.
- **Update now** (the online error screen "the game needs an update") downloads at once, with a progress bar, and reloads into the bundle. When the bundle needs a newer app, it opens Google Play's update instead.

## The signature

- **ECDSA P-256 with SHA-256**, the signature as base64 of `r||s` (IEEE P1363, 64 bytes), over the canonical JSON of every field except `sig`: keys sorted, no spaces (`signedText` in `app-manifest.js`, the one definition both ends call). So `built`, `issued`, `hold` and `rollback` are signed too.
- The spec chose Ed25519. It changed: the WebCrypto of a WebView older than Chrome 137 cannot check Ed25519, and the app's floor is Chrome 94 (the CI emulator has Chrome 113). ECDSA P-256 works on every WebView, with no vendored crypto and no native code. Node's default DER form of a signature does not verify in WebCrypto; a test pins the P1363 form.
- The public key is `DEPLOY.APP_UPDATE.PUBLIC_KEY` of `src/core/deploy.js` (SPKI, base64), compiled into the app. An empty key makes the app refuse every manifest (fail closed).
- **The chain of trust**, in this order:
  1. the page reads the manifest and checks its shape, its `url` and its **signature** (WebCrypto) before any download;
  2. the update plugin downloads the zip and checks its **SHA-256** against the signed `sha256` natively (`checksum`); a mismatch is a failed download;
  3. only then the bundle is queued (`next`) or, for Update now, switched to (`set`).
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

- **Hold**: the apps keep the bundle they run and do not switch (a waiting downloaded bundle is dropped, and a bundle queued by an earlier check is **parked**: the plugin has no "clear next", so the queue waits behind a `date` delay of the year 2999 and never starts; the next queued bundle replaces that delay. A hold that is lifted for the very bundle that was parked in an earlier run does not restart it: ship a newer bundle). The manifest is this commit's bundle with `"hold": true`, signed with a new `issued`.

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

## Releasing to Google Play (SPEC-056)

The game's own updates go by signed bundles (above); this part is the **store**: the first upload, the test tracks, the production release and what to watch afterwards. Andrei created the app in Play Console and accepted **Play App Signing** on 2026-12-17; the answers for the Console are in `docs/store/play-console.md`, the four listings in `docs/store/listing-*.md`, the closed-test plan in `docs/store/closed-test.md`.

### The first upload is by hand

Play takes the first bundle of an app only in the Console, and that upload enrols the app in Play App Signing (Google keeps the app-signing key; our `ANDROID_UPLOAD_*` key is only the **upload key**, so a lost upload key can be reset by Google support, and a lost app-signing key cannot happen to us).

1. Run `android.yml` by hand on master (`gh workflow run android.yml --ref master`: a hand start makes **only the signed artifact** unless `-f upload=true` is given; do not push a version tag for this, a tag uploads at once and Play refuses a draft app). The `sign` job leaves the signed bundle as the artifact `release-aab` (90 days). Download it: `gh run download <id> -n release-aab -D bundle`.
2. In Play Console: Testing > Internal testing > Create new release > upload `app-release.aab`; the release name is the version (`1.0.1`), the notes are the files of `store/notes/<version>/` (four languages; the upload script reads the same files). Choose "Use Play App Signing" if the Console asks again.
3. Add the testers' e-mails to the internal list (Andrei and the family first), save, and start the rollout. **An app that Play still counts as a draft takes uploads only as a draft**: until the Console's setup tasks (store listing, content rating, target audience, data safety, app access and the rest of `docs/store/play-console.md`) are all green, upload by hand, and use the job from the second upload on. The one exception, the rare case that the job is refused as a "draft app" after the setup is green: run `node scripts/play-upload.js --aab bundle/app-release.aab --track internal --status draft` on Andrei's computer with a **short-lived** service-account key, and revoke that key in Google Cloud the same day. The rule stays that the secret is read by one step of the `upload` job and by nothing else.
4. Create the **service account** for the job (Andrei, once): Google Cloud console > IAM > Service accounts > create, then in Play Console > Users and permissions > invite its address with the permission "Release to testing tracks" (never "Release to production" and never "Admin"); create a JSON key and put its whole text into the secret **`GOOGLE_PLAY_SA`** of the GitHub environment **`play-upload`** (`gh secret set GOOGLE_PLAY_SA --env play-upload --repo Andrei-Danilin/bebebe-game < key.json`), then delete the key file from the computer. It is read by one step of the `upload` job only (hard rule 9: never in a file, a log or a command line; a missing secret stops the job with one clear line). The Google Play Android Developer API must be enabled for the Cloud project; Play Console can take up to a day to accept the new account.

### Versions

- `versionCode` comes from `package.json` (`scripts/app-version.js`: major * 10000 + minor * 100 + patch; the CI checks the built app against it). **Play never accepts the same `versionCode` twice**, and it never goes down: a store release is a new `package.json` version (`npm run release -- X.Y.Z`, which refuses a plain version without its `store/notes/X.Y.Z/`), tagged `vX.Y.Z`. The tag and `package.json` agree (a `-dev` suffix is for branches only; the notes folder has no suffix).
- **A hand start of master with `-f upload=true` and the tag of the same version are alternatives, never both**: both build the same `versionCode`, and Play takes a code once. After any upload of a version, the next store release is a new version.
- Game-only changes need no store release (signed bundles); a store release is for native changes (`bundleNeeds`, "When a store release is needed" above), a changed listing or a Play requirement (below).

### Uploading to a test track (the `upload` job)

- A **pushed version tag** (`v*`) runs `release` > `smoke` / `update-smoke` > `sign` > `upload`: the signed bundle goes to the **internal** track. A **hand start of master** (`gh workflow run android.yml --ref master -f upload=true [-f track=closed]`; the Actions tab has the same two inputs) makes the signed artifact and, only with `upload`, sends it to the track it names (default `internal`); `closed` is Play's `alpha` track. **Internal to closed is a promotion in Play Console** (Testing > Internal testing > the release > Promote release > Closed testing) of the build already uploaded, not a second upload: the same `versionCode` cannot be uploaded again. `track=closed` is for the first upload of a version that is meant for the closed test only.
- `scripts/play-upload.js` is what the job's one step runs: Play's `edits.insert`, `bundles.upload`, `tracks.update` (the release with its notes in en-US, es-419, pt-BR and ru-RU, each at most 500 characters) and `edits.commit`; an edit that failed half-way is deleted. Release notes missing or too long stop it **before** anything is sent. If `edits.commit` answers that the change must be sent for review (the error names `changesNotSentForReview`), Play Console has changes of the app that are not yet sent: open Publishing overview, send the changes for review (or finish the setup task it names), then run the job again; nothing of the failed upload is kept, and the same `versionCode` is free again because the edit was deleted.
- **Production is never touched by the job.** It is a hand step in the Console (below), so a person looks at the pre-launch report and the numbers first.

### Production: a staged rollout

1. A build that has run in internal (and, for the first release, 14 days of closed testing, `docs/store/closed-test.md`) with no crash in Android vitals and a clean pre-launch report.
2. Console > Production > Create new release > **Add from library** (the bundle already uploaded to the test track; no new build, so what was tested is what ships) > release notes > **staged rollout 10 %**.
3. After a day or two with the crash and ANR rates below Google's bad-behaviour thresholds (Android vitals; the Console shows them) and no new complaint: **50 %**, then **100 %**. Each step is "Update rollout" in the release's page. Watch: crash rate, ANR rate, the reviews, and `GET /health` of the online server (`docs/release.md`).
4. Nothing to ship to the kids who play by bundle: a game-only fix after launch goes by the train, not by a new store release.

### Halting and rolling back

- **Halt** a bad staged rollout at once: Production > the release > **Halt rollout** (users who already updated keep the build; the others stay on the old one). Then resume it, or replace it with a fix.
- Play has no "undo release": **rollback is a new release of the last good build with a higher `versionCode`**, and everything goes through **master**, because `sign` refuses a commit that is not on it. On a branch: revert or restore the native files that broke (`git revert` of the store release's native commits, or `git checkout <last good tag> -- android/ capacitor.config.json`), then `npm run release -- X.Y.(Z+1)` with its `store/notes/`, merge to master, tag the merge on master, and let `android.yml` sign and upload it. Check it in internal, then add it from the library to a production release at 100 %. The game's own content is rolled back separately and faster by a signed bundle (`app_manifest` = `rollback:vX.Y.Z`, "Hold and rollback" above); the store rollback is for a native or store-level problem.
- A release with a mistake in its **listing text** is fixed in the Console (a listing change needs no build).

### Pre-launch report and Android vitals

- Every upload to a test track runs Google's **pre-launch report** (robo tests on real devices, no sign-in needed because the game has none): read it in Console > Testing > Pre-launch report **before** promoting a build: crashes, ANRs, accessibility and security warnings and the screenshots on devices we do not own. A crash there is a bug report, with the device and its log.
- **Android vitals** (Console > Quality): the user-perceived crash rate and ANR rate against Google's bad-behaviour thresholds (a high rate lowers the app in the store), start-up time and battery. Look at them at every rollout step and, afterwards, weekly in the first month, then at the monthly pass (`docs/process/maintenance.md`).

### Yearly requirements

- **Target API level**: Google raises the level new apps and updates must target every year (normally by August 31); Capacitor's major decides ours. `security/deadlines.json` has `play-target-sdk-yearly` (2027-08-31) and the `android.targetSdk` table; the weekly maintenance scan opens the `maintenance` issue 90 days before. Confirm the date in Play Console when it is announced and move it in the file.
- **Play Billing Library** (SPEC-055, the purchase): Google only accepts updates that use a library version from the last two years; `security/deadlines.json` has `play-billing-yearly` and the `android.playBillingLibrary` table (`ours` is filled by SPEC-055 when the plugin lands).
- **Data safety and the privacy policy** are re-read at every release that changes what the app collects (`docs/store/play-console.md`, `docs/server-privacy.md`); a new permission also changes `scripts/app-permissions.js` and the Console's declarations.

## Checks

- Core tests: `tests/core/app-bundle|app-manifest|app-update|app-key|native-version|app-site|app-updater-config.test.mjs` (a fake plugin; the manifest rules, signature good / wrong / missing, the safe moment, the interval, hold, rollback, the replay floor).
- **Bundle boot test** (SPEC-085) `tests/app-bundle-boot.spec.js`: runs in every Tests run (a shard like any spec, no Android SDK), before the emulator smokes, and tells in seconds what they tell in minutes. It builds the real zip (`buildSite` then `buildBundle` of `scripts/app-bundle.js`, read back by `scripts/zip-read.js`), answers every request to `https://localhost` from the zip (404 for anything else) in a context with the CSP **enforced** (no `bypassCSP`), with a fake Capacitor bridge (`isNativePlatform` true, Preferences in memory, a recording `CapacitorUpdater`). It passes when the game reaches the home screen (`__bb.mode === "home"` and `__bbReady`) and `notifyAppReady` was called once, within `CFG.APP_UPDATE.READY_WAIT`; with no `securitypolicyviolation`, no console error, no 404, and no request to a host outside `https://localhost` except those the app's `connect-src` allows (none is needed to reach home). A second test, "a broken bundle is caught", checks three bad bundles (a module missing from the zip, the app's CSP without the import map's hash, a module that throws) fail with a clear message. Run it alone: `npx playwright test tests/app-bundle-boot.spec.js`. It is skipped under `PW_FONT=ci` (that mode adds an inline style the app's CSP refuses).
- **Emulator smoke** `scripts/app-update-smoke.js`, job `update-smoke` of `android.yml`: its own test APK (a throwaway key made in the job, its public half in the test build only), a manifest server on the runner at `10.0.2.2` (cleartext allowed in the patched test project, never committed). Start on built-in bundle A, publish a signed bundle B: it is queued as the plugin's next bundle and the page does not reload at the home screen; the app is killed and started again (still A), goes to the background and comes back: B runs and the save is kept; a bundle signed by another key is refused; a bundle whose entry module throws rolls back. `sign` needs `update-smoke` green.
- Both emulator smokes (`smoke`, `update-smoke`) run on the plain Android image (`target: default`, API 34, no Google services) and print the WebView they have. The `google_apis` image's failing Google services killed the app.
