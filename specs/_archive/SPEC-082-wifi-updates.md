# SPEC-082 — The Android app downloads game updates on Wi-Fi only

Status: done (merged by "Merge SPEC-082", see git log)
Complexity: S
Branch: SPEC-082-wifi-updates
Decided by:
- Andrei (2026-12-03): app updates download only on Wi-Fi (BACKLOG row "SPEC-061, Andrei's call").
- Claude: how (the network reading, Update now stays immediate, the Play flexible offer waits too).

## Description
Since SPEC-061 the Android app fetches a new game bundle (about 18 MB) in the background on any network, mobile data included. After this spec a background download starts only when the phone is on Wi-Fi (or a wired network). On mobile data the app still checks the small signed manifest (so a hold or a rollback is known), but waits with the download until Wi-Fi is back. When the kid needs the update now (the online room says "update the game" and a grown-up taps Update now), it downloads at once, on any network, as today.

## Goal
No background bundle download and no unasked Play update offer on a cellular, unknown or missing network type; the first check after the phone joins Wi-Fi downloads; Update now unchanged.

## Context
- `src/client/app-update.js`: `createUpdater` → `check()` (at most once per `CFG.APP_UPDATE.CHECK_EVERY`, on start and on resume) → `run()` → `bundles.ensureDownloaded(m, …)`; `updateNow(out, still)` is the Update now path (AC 7 of SPEC-061); `play.ask()` asks Google Play for its in-app update (flexible when Play has a newer app, immediate when high priority).
- Numbers: `DEPLOY.APP_UPDATE` in `src/core/deploy.js:49-50`, merged as `CFG.APP_UPDATE`.
- The network: the WebView's Network Information API, `navigator.connection.type` (`"wifi"`, `"ethernet"`, `"cellular"`, `"none"`, `"unknown"`, …; supported by Android WebView), and its `change` event. No new Capacitor plugin (that would raise `bundleNeeds`, SPEC-061 hard rule 10).
- `docs/release-android.md:100` says "on Wi-Fi or mobile data (the spec allows it)".
- The emulator smoke `scripts/app-update-smoke.js` (job `update-smoke` of `android.yml`) builds its own test APK and checks a background update on the emulator.

## Out of scope
A setting for parents to allow mobile data; delta updates; the Play immediate update (high priority or a bundle this app cannot run): those stay as they are, because the game cannot work without them.

## Acceptance criteria
1. **One network rule.** `CFG.APP_UPDATE.WIFI_ONLY: true` (deploy.js). One function decides "this network may download in the background": `navigator.connection.type` is `"wifi"` or `"ethernet"`; any other value, or no `navigator.connection`, means no. It is injected into `createUpdater` (like `now`, `get`), so the core tests give a fake. → test: `tests/core/app-update.test.mjs` "the network rule: wifi and ethernet only".
2. **Background downloads wait for Wi-Fi.** On a network that may not download, `check()` still GETs and verifies the manifest and applies hold, rollback-drop and tidy as today, but does not start a download. Such a check does not count toward `CHECK_EVERY`: the next start, resume or network `change` to an allowed type runs a check again. A bundle that is already downloaded and waiting still switches at the next safe moment. → tests: `tests/core/app-update.test.mjs` "on cellular the manifest is read but nothing downloads", "joining Wi-Fi runs a check and downloads", "a hold on cellular still drops the waiting bundle".
3. **Play's flexible offer waits too.** `play.ask()` offers a flexible Play update only on an allowed network; the immediate update (high priority, or `needsNative` from Update now) is unchanged. → test: `tests/core/app-update.test.mjs` "the flexible Play offer waits for Wi-Fi; the immediate one does not".
4. **Update now is immediate on any network.** `updateNow` downloads on cellular as today. → test: `tests/core/app-update.test.mjs` "Update now downloads on cellular".
5. **The emulator smoke still proves a background update.** `scripts/app-update-smoke.js` prints the `navigator.connection.type` the emulator's WebView reports. If it is not an allowed type, the smoke's own test build sets `WIFI_ONLY: false` (in the test build only, like its other test settings), and the log says so; the shipped bundle keeps `true` (a core test pins the shipped value). → `android.yml` `update-smoke` green; test: `tests/core/app-update.test.mjs` (or the app-bundle test) "the shipped WIFI_ONLY is true".
6. Docs: `docs/release-android.md` (the Wi-Fi rule, Update now unchanged), `docs/android.md` if it describes downloads; CHANGELOG `## [Unreleased]`: "The Android app downloads game updates on Wi-Fi only (Update now still works on any network)"; BACKLOG: strike the "Background downloads on Wi-Fi only" row.

## Implementation steps
1. Failing core tests for AC 1–4, then `app-update.js` (the injected network reading, the `change` listener in `initAppUpdate`, the check that skipped only for the network not counting).
2. AC 5 in the smoke script; push and watch `android.yml` (it runs on the push when `android/`, the app scripts or `src/client/app-update.js` change: check the workflow's paths; dispatch it by hand otherwise).

## Numbers and texts
| CFG key | value |
|---|---|
| `APP_UPDATE.WIFI_ONLY` | `true` |

No new player-visible text.
