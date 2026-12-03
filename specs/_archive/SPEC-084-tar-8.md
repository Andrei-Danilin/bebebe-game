# SPEC-084 — node-tar 8: drop the 7.5.21 override and the fifteen accepted advisories

Status: done (merged by "Merge SPEC-084", see git log)
Complexity: S
Branch: SPEC-084-tar-8
Decided by:
- Andrei (2026-12-03, the run scope): do the tar update now; the accepts expire on 2027-02-28.
- Claude: how (BACKLOG row "2026-12-02, priority before 2027-02-28").

## Description
Nothing a player sees. The Android tooling (`@capacitor/cli`) uses node-tar to unpack archives it ships. Every tar 7.x has high advisories (fifteen so far); they are accepted in `security/audit-ignore.json` until 2027-02-28, and the root `package.json` pins `tar` to 7.5.21 with an `overrides` entry. After this spec tar 8 is used, the override and the fifteen accepts are gone, and the Android build still works.

## Goal
`npm audit` for `/` is clean of node-tar without any accept; `npx cap sync android` unpacks exactly what it did before; every `android.yml` job is green.

## Context
- BACKLOG rows: "(SPEC-073, monthly pass) The root `package.json` `overrides` pins `tar` to 7.5.21 …" and "(2026-12-02, priority before 2027-02-28) node-tar 8 …": the CLI only calls `extract({ file, cwd })` (`util/template.js`, `util/spm.js`); tar 8 keeps a CommonJS `extract` and needs Node ≥ 22 (CI uses 24).
- `scripts/audit.js` and `security/audit-ignore.json` (each accept has `id`, `reason`, `expires`); the `security` job of `tests.yml`.
- `npx cap sync android` extracts `capacitor-cordova-android-plugins.tar.gz` into `android/capacitor-cordova-android-plugins/`.

## Out of scope
Other dependency updates (the monthly pass); a new `@capacitor/cli` major.

## Acceptance criteria
1. First check whether a released `@capacitor/cli` 8.x already depends on tar 8: if yes, take it (a patch or minor of the 8.6 line, `@capacitor/android` and `core` to the same version) and drop the override; if not, override `tar` to the newest 8.x (8.0.5 or later). `package-lock.json` has no tar 7. → check: `npm ls tar` shows only 8.x (the run's report quotes it).
2. `npx cap sync android` on a clean checkout gives the same `android/capacitor-cordova-android-plugins/` tree as before (compare file lists and hashes before and after, the run's report says so) and the same `android/app/src/main/assets/` file list. → `android.yml` all jobs green on the branch (debug APK + lint, emulator smoke, update smoke, release AAB; `sign` runs only where it always does).
3. The fifteen node-tar accepts are removed from `security/audit-ignore.json`; `node scripts/audit.js` is green for `/` and `/online`. → the `security` job green.
4. Docs: `docs/android.md` if it mentions the override; `docs/process/maintenance.md` if it does; CHANGELOG: none (tooling only) or one line under a tooling heading if the file has one; BACKLOG: strike both tar rows.

## Implementation steps
1. Record the plugins tree (file list + hashes) from `npx cap sync android` on master.
2. Update (AC 1), `npm ci`, sync again, compare (AC 2).
3. Remove the accepts (AC 3); `npm run prepush`; push; watch `tests.yml` and dispatch `android.yml` on the branch if its paths do not trigger it.
