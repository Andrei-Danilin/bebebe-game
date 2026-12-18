# SPEC-094 — A game update starts at the next launch

Status: done (merged by "Merge SPEC-094", see git log)
Complexity: S
Branch: SPEC-094-update-at-next-launch
Decided by: Andrei reported it (2026-12-18, Samsung S20: "on the first open after an update the app shows the home screen, then a couple of seconds later the loading indicator again"); the fix is Claude's.

## Description
In the Android app, a game update that was downloaded in the background no longer reloads the app while the child is on the home screen or the map. It starts the next time the app is launched from scratch: at the start, behind the native splash, before the game draws anything. "Update now" on the grown-ups screen still switches at once.

## Goal
No second loading screen after a background update.

## Context
- `src/client/app-update.js` (SPEC-061): `tick()` (around :240) switches to a downloaded bundle at a safe moment (`SAFE_MODES` home/map, :18) through `bundles.switchTo` → `adapter.set(id)` (:50, :166), which reloads the WebView. That reload is the second loading screen.
- `capacitor.config.json` has `autoUpdate: false` (manual mode). **The plugin's `next({ id })` is not used** (found while reading its source): it installs the queued bundle when the app goes to the background, and the `kill` delay only clears at a launch, so the first background after a launch reloads the page hidden and a child whose phone locks mid-level loses the level; and there is no way to clear a queued `next`. One way only: `set()` at the start.
- The native splash (`launchAutoHide` with the `LOOK.SPLASH_MAX_S` backstop) is shown by the plugin at launch and hidden only by `hideSplash()` (`main.js`, at `__bbReady`) or the start-failure card; a WebView reload does not touch it, so `set()` before that moment reloads under the splash.
- The rules of `run()` (signature, hold, minNative, rollback, saves written first) stay; the launch asks the signed manifest again (bounded by `CFG.APP_UPDATE.BOOT_WAIT`) instead of the old re-check `SWITCH_RECHECK`, which goes.
- `docs/release-android.md:13` and `tests/core/app-update.test.mjs:72` describe and pin the old "switch at the next safe moment".
- No native change: no `bundleNeeds` raise, no Play build.

## Out of scope
The download rules (Wi-Fi only, signature), the rollback timer, "Update now", the grown-ups screen texts.

## Acceptance criteria
1. A bundle downloaded in a session is never switched to in that session: no `set` from `tick()` on the home screen, the map or anywhere. At the next launch, behind the splash and before the game draws (`main.js` awaits `initAppUpdate` after the saves load), a bundle the plugin holds (status pending or success, not running) is switched to when a fresh signed manifest, asked then, says "switch" for that very bundle within `BOOT_WAIT` (2 s, a CFG number), the saves written first: the reload happens under the splash. → core tests (fake adapter).
2. "Update now" still calls `set` (switch at once). → existing test stays green.
3. A hold, an older build, a needsNative, a replay, a refused signature, another version, a failed or slow (over `BOOT_WAIT`) manifest GET, a failing `set`: the running files start (a bundle a real "no" stopped is dropped by the check that follows; a late answer switches nothing). No waiting bundle: nothing is asked, the start costs no time. → core tests.
4. The emulator smoke `scripts/app-update-smoke.js` "switch" and "rollback" cases: download in run 1 (the page does not reload at home), kill and start → the new bundle runs right after the splash; the test build records which pages hid the native splash and the old page must not be one (no home frame of the old bundle); the broken bundle still rolls back.
5. Docs: `docs/release-android.md` (when an update starts), `docs/architecture.md` if it names the switch; CHANGELOG under Unreleased: "Android app: a game update starts at the next launch instead of reloading on the home screen".

## Implementation steps
1. Failing core tests (AC 1, 3), then the change in `app-update.js` (`launch()`; `tick()` no longer switches) and `main.js` (the awaited call).
2. The smoke cases (AC 4), docs.
