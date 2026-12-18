# SPEC-094 — A game update starts at the next launch

Status: ready
Complexity: S
Branch: SPEC-094-update-at-next-launch
Decided by: Andrei reported it (2026-12-18, Samsung S20: "on the first open after an update the app shows the home screen, then a couple of seconds later the loading indicator again"); the fix is Claude's.

## Description
In the Android app, a game update that was downloaded in the background no longer reloads the app while the child is on the home screen or the map. It starts the next time the app is launched from scratch. "Update now" on the grown-ups screen still switches at once.

## Goal
No second loading screen after a background update.

## Context
- `src/client/app-update.js` (SPEC-061): `tick()` (around :240) switches to a downloaded bundle at a safe moment (`SAFE_MODES` home/map, :18) through `bundles.switchTo` → `adapter.set(id)` (:50, :166), which reloads the WebView. That reload is the second loading screen.
- `capacitor.config.json` has `autoUpdate: false` (manual mode). The plugin (`@capgo/capacitor-updater`, the version in `package.json`) has `next({ id })` (the bundle to use at the next start) and `setMultiDelay({ delayConditions: [{ kind: "kill" }] })` (apply only after the app is killed and launched again; without it `next` applies when the app goes to the background, which would throw a child out of a level). Check both in the installed version's API before using them.
- The rules of `run()`/`switchTo` (signature, hold, minNative, rollback, the re-check `SWITCH_RECHECK` before switching, saves written first) stay. A hold or a rollback published after `next` was set must clear or replace that `next` (the plugin's `next` of the built-in/current bundle, or whatever its API offers), so a held bundle never starts at the next launch.
- `docs/release-android.md:13` and `tests/core/app-update.test.mjs:72` describe and pin the old "switch at the next safe moment".
- No native change: no `bundleNeeds` raise, no Play build.

## Out of scope
The download rules (Wi-Fi only, signature), the rollback timer, "Update now", the grown-ups screen texts.

## Acceptance criteria
1. A bundle that finished downloading (in this session or an earlier one) is marked with `next` and the kill-only delay, after the same checks the switch made before (a fresh "switch" verdict, saves written); the app does not reload on home or map. → core test (the fake adapter records `next` and no `set` while in home/map).
2. "Update now" still calls `set` (switch at once). → existing test stays green.
3. A hold or rollback seen by a later check clears the pending `next` (the next launch starts the current bundle). → core test.
4. The emulator smoke `scripts/app-update-smoke.js` "switch" case is changed to: download → `next` is set → the app is killed and launched → the new bundle runs (or, if the smoke cannot kill and relaunch, the case checks that no reload happens at home and that `next` points at the new bundle; say which in the report).
5. Docs: `docs/release-android.md` (when an update starts), `docs/architecture.md` if it names the switch; CHANGELOG under Unreleased: "Android app: a game update starts at the next launch instead of reloading on the home screen".

## Implementation steps
1. Read the plugin's TypeScript definitions in `node_modules/@capgo/capacitor-updater` for `next`, `setMultiDelay`, `cancelDelay`, and how to clear a `next`.
2. Failing core tests (AC 1, 3), then the change in `app-update.js` (adapter gets `next`, `delayKill`, `clearNext` or equivalent; `tick()` marks instead of switching).
3. The smoke case (AC 4), docs.
