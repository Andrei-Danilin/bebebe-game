# SPEC-061 — The Android app updates its own game files (like the site), plus Play in-app updates

Status: done (merged by "Merge SPEC-061", see git log)
Complexity: L
Branch: SPEC-061-app-live-update
Decided by:
- **Andrei (2026-11-29)**, after the research in the claude.ai project (`claude/multiplayer-online.md` "Versions and updates"). The installed app should get the same game as the site within minutes, not days, so online keeps working and fixes reach the kids at once. Store updates stay for native changes only.
- **Policy, checked 2026-11-29:**
  - Google Play's Device and Network Abuse policy forbids downloading executable code (dex, JAR, .so) from outside Play. It does not apply to code that runs in an interpreter, such as JavaScript in a WebView.
  - The app must not change its purpose through such an update, and the downloaded code must not break other Play policies.
  - Apple (later, for the iPhone app): interpreted code may be downloaded when it does not change the app's primary purpose and does not bypass OS security.
- Depends on SPEC-054 (the app) and SPEC-060 (the compat version). Queue: after SPEC-054, before SPEC-056.

## What it does

| | |
|---|---|
| **The game files** | The app ships with a built-in copy of the game files, as SPEC-054 makes it. Each release the train also publishes the same `_site/` build as a **signed bundle** on the site Worker. |
| **Checking for a bundle** | The app checks for a newer bundle on start and on resume, at most once an hour. It downloads it in the background and switches to it at the next safe moment, never in a level. |
| **When online needs it** | If the online server says the game must update, **Update now** downloads the bundle at once and reloads into it, the same button the site has. |
| **Native changes** | Plugins and purchase code still need a store update. A bundle says which native version it needs; if the installed app is older, the app asks Google Play for an in-app update. |

## Acceptance criteria

### The bundle (CI and the site Worker)

1. **The release train builds `app-bundle.zip`** from the same `_site/` the site deploys (one build, `release.yml` `build` job), without `sw.js` and the PWA files the app does not use. Next to it goes the manifest `app-update.json`:

   ```
   { "version": "<sha>", "srcHash": "<SRC_HASH>", "compat": <COMPAT.version>,
     "minNative": <int>, "url": "<absolute https URL of the zip>", "sha256": "<hex>",
     "sig": "<Ed25519 signature over the canonical JSON of the other fields>" }
   ```

   The site Worker serves both under `/app/` with `Cache-Control: no-cache` for the manifest and immutable caching for the zip (named by sha). `deploy-site` publishes them; `live-smoke` checks that the live manifest names this commit and that its zip's sha256 matches.
2. **Signing.**
   - The key is a CI secret `APP_BUNDLE_SIGNING_KEY` (Ed25519, PKCS8 base64). Andrei makes it once with a script the run prints (`node scripts/app-key.js --new`); he keeps the private key in his password manager and an offline backup (D-6).
   - The public key is compiled into the app.
   - The build fails if the secret is missing on a tag or `master` deploy.
   - **Never in the repository, never in logs.** A test scans the built zip and the manifest for anything that looks like a private key.
3. **`minNative`** is the lowest Android `versionCode` the bundle can run on. It lives in one place (`android/native-version.json`: `{ "versionCode": n, "bundleNeeds": n }`). A spec that adds or changes a Capacitor plugin or native code raises it. A core test fails when `android/` plugin dependencies change without `bundleNeeds` changing. The message explains: a bundle that calls a missing plugin must not reach an old app.

### The app side

4. **The updater.**
   - Use `@capgo/capacitor-updater` in **manual mode** with our own server (MPL-2.0: check the licence and add it to `THIRD_PARTY_LICENSES.md`), pinned, Dependabot on. No Capgo cloud account or channel.
   - If its manual mode cannot verify our Ed25519 signature before switching, the app verifies the zip itself (SHA-256 + signature, native side or WebCrypto) before calling the plugin's `set`. **An unsigned or wrong bundle is never activated.**
   - If the plugin does not fit, a small own plugin in the existing Kotlin module may replace it; write the reason in the spec's notes.
5. **The origin must not change.** The bundle runs on the same origin as the built-in files (`https://localhost`, SPEC-054 AC 3). Otherwise WebView storage and the Preferences save mapping could split.
   - A test on the emulator: save progress on the built-in bundle, update, the progress is there.
   - The native save (Preferences + Auto Backup, SPEC-054 AC 5) is untouched by updates.
6. **When it checks and switches** (`src/client/app-update.js`, a client module; only when native):
   - check on start and on resume, at most once per `CFG.APP_UPDATE.CHECK_EVERY` (1 h); a plain GET of the manifest, no device id, no headers beyond the default;
   - accept a manifest only if the signature verifies, `minNative <= this app's versionCode`, and its `version` differs from the running bundle;
   - download in the background (Wi-Fi or mobile; the zip is a few MB; show nothing);
   - switch at the next **safe moment**: the home screen, the map, or the next cold start. Never during a level, the story, a purchase or an online room. Saves are flushed first;
   - the built-in bundle is always kept as the last fallback.
7. **Update now** for online: when the server answers `updateRequired` (SPEC-060), the app's error screen shows **Update now**, the same button and text as the web.
   - Tapping it downloads the bundle now, with a simple progress bar.
   - If the bundle needs a newer native app (`minNative` too high), the button opens the **Play in-app update** instead (AC 9).
   - Offline: the button says it needs the internet.
8. **Automatic rollback.**
   - After a switch, the new bundle calls `notifyAppReady()` once the home screen has drawn. If it does not within `CFG.APP_UPDATE.READY_WAIT` (10 s), or crashes before it, the plugin goes back to the previous bundle.
   - That version is remembered as bad and not tried again.
   - The rollback is written to the error log (`writeErrorLog`, numbers and version only).
   - Test on the emulator with a bundle whose boot throws.
9. **Play in-app updates** (Play Core `app-update`, through the plugin module):
   - **flexible** when Play has a newer version and the running bundle is fine;
   - **immediate** when online needs a bundle this native version cannot run (AC 7), or when Play marks the update high priority.
   - Never during a level.
   - Not on the web.
10. **A remote stop.** The manifest may carry `"hold": true`: the app then keeps what it runs and does not switch. To roll the app back, publish a manifest that names an older signed bundle (`version` older than the running one is allowed only when the manifest also carries `"rollback": true`, signed).

    `docs/release-android.md` explains both, with the exact command (a `release.yml` dispatch input `app_manifest: hold|rollback:<tag>`).

### Checks and docs

11. **Unit tests** (`tests/core/` or `tests/app-update.spec.js` with a fake plugin):
    - manifest parsing;
    - signature verification (good, wrong, missing);
    - the `minNative` rule;
    - the safe-moment rule;
    - the check interval;
    - hold and rollback;
    - "no switch during a level or a room".
12. **Emulator smoke** (SPEC-054's job; runs on tags and when `android/` or `src/client/app-update.js` changes), with a local manifest server:
    - start on built-in bundle A, publish signed bundle B, the app switches at the home screen, the save is kept;
    - a bad signature is refused;
    - the failing-boot bundle rolls back.
13. **Privacy and store:**
    - `docs/store/play-console.md` (SPEC-056): Data safety is unchanged; no data collected; the update check sends no identifier;
    - the privacy page gets one plain sentence: "The app checks our server for game updates. It sends nothing about you or your device".
14. **Docs:**
    - `docs/release-android.md`: what a bundle is, when a store release is needed (native changes, `bundleNeeds`), hold and rollback, key custody;
    - `docs/architecture.md`: `app-update.js`, the manifest, the Worker paths;
    - `CLAUDE.md`: the `bundleNeeds` rule in one line.

    CHANGELOG: "The Android app gets game updates by itself, like the website".

## Out of scope

- The iPhone app (the same design later; Apple's terms were noted above).
- Delta updates, channels, A/B tests, update statistics.
- Changing what the web site does.

## Implementation steps

1. **Andrei, once:**
   - `node scripts/app-key.js --new` prints the key pair;
   - he puts the private key in GitHub secrets as `APP_BUNDLE_SIGNING_KEY` and in his password manager;
   - the public key goes into the app config (the run does this from the printed public key).
2. Unit tests (red) for manifest, signature and rules → `src/client/app-update.js` + `scripts/app-bundle.js` (zip, manifest, sign).
3. The train: build, sign, publish under `/app/`, live-smoke checks.
4. The plugin and native verification, `notifyAppReady`, rollback; Play in-app updates.
5. Emulator smoke cases (AC 12); docs; CHANGELOG.
