# SPEC-070 — Installed apps show redrawn pictures and icons; the service worker keeps no dead caches and no room codes

Status: ready
Complexity: S
Branch: SPEC-070-sw-fresh-assets
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** rows 6.1, 6.7, 6.12, 6.13, 4.1 of `docs/reviews/2026-12-prerelease.md` (H6). Found independently by two reviewers.
- **Andrei (2026-11-30):** the order of the follow-up specs (fifth).
- Rules of writing: `docs/process/simple-code.md`.

## Description
Hard rule 8 promises that "installed apps fetch redrawn sprites". They fetch them, but they never show them: the service worker answers a picture or an icon from the **oldest** cache that has it, and the previous version's cache is kept on purpose, so after a sprite or icon deploy the old picture keeps winning until a later deploy deletes the old cache. The same worker also keeps up to 16 MB of old sound and picture caches nobody reads, keeps the played music tracks of a previous version without ever using them offline, and stores the game's page under every address it was opened with, so a room invitation (`?room=CODE`) is kept on the device as a cache key.

## Goal
- After a sprite or icon deploy, the installed app shows the new bytes at once.
- Nothing is kept that is never read, and what is kept for offline play is actually used.
- The cache holds no room codes.

## Context
- `sw.js:390-395` `cacheFirst` uses the global `caches.match(request)`: caches are searched in creation order. Used for `/assets/` (`:424`) and `/icons/` (`:426`). Sprite URLs have no version (`src/client/art.js:46-64`, `LOOK.ART.dir + name + ".webp"`). `sw.js:269-273` activate keeps the previous `-assets-`, `-audio-` and `-tracks-` caches (`KEEP = 2`). `docs/architecture.md:609` says `/assets/` is cache-first from `CACHE_ASSETS`, which the code does not do.
- `audioFetch` (`sw.js:383-384`) opens only the current audio and tracks caches by name; `CACHE_AUDIO` / `CACHE_TRACKS` carry `SW_BUILD`, so a deploy that bumps it makes a track played earlier unreachable offline (the player falls back to `theme`).
- `sw.js:294` `rememberShell` does `put(request, copy)`: the full URL, query included. `tests/sw-hardening.spec.js` has the defect as `test.fail` (8 queries → 8 entries of ~22 KB). Matching already uses `ignoreSearch`, so these entries are never needed.
- `tests/pwa.spec.js:372-397` "a sprite-only update keeps the code cache" checks cache names and that no module was downloaded; it never checks which bytes the page gets.

## Out of scope
- Per-file versioned audio URLs and copying unchanged entries at install (BACKLOG row of the SPEC-047 review); the install's refetch of all modules (BACKLOG, saves/SW); the long `waitUntil` that keeps an old worker busy (BACKLOG, saves/SW); `sliceOf` copying a whole track (BACKLOG, 3D/audio).

## Acceptance criteria
1. **The newest cache answers first.** For `/assets/` the worker looks in this version's `CACHE_ASSETS` first, then in the other `bebebe-` caches; for `/icons/` in `CACHE_SRC` first, then the rest. Matching never searches caches that are not ours. → test: `tests/pwa.spec.js` "after a sprite deploy the page gets the new sprite bytes" (two workers with different `ASSETS_HASH` and different bytes for one sprite: the page's `fetch` returns the **new** bytes) and "after an icon change the page gets the new icon bytes".
2. **The old caches that nothing reads are deleted at activate:** the previous `-assets-` and `-audio-` caches. The previous `src` and `three` caches stay (an open old page still loads its modules from them). **One previous `-tracks-` cache stays,** and only for one use (AC 3). → test: `tests/pwa.spec.js` "a new build deletes the old sprite and sound caches and keeps one previous tracks cache" (the existing "old caches removed on a new build" test is updated, not duplicated).
3. **A played track plays offline after a deploy.** `audioFetch` reads this version's tracks cache; if the track is not there, it asks the network (and stores the answer); if the network fails, it reads the previous tracks cache. → test: `tests/audio-offline.spec.js` "a track played before a deploy still plays offline after it" (play, deploy a new `TRACKS_HASH`, go offline, the same track is served) and "online, a retuned track is fetched, not served from the old cache".
4. **The page is cached under one key.** `rememberShell` stores the shell under the scope root (no query, no hash). Navigations with 8 different queries add **no** entry; a shell URL with `?room=…&server=…` still opens the cached game offline. → test: `tests/sw-hardening.spec.js` "a navigation with a query string adds no cache entry" (the `test.fail` becomes a normal test) and the existing "offline with a query".
5. **The bytes test guards the update path.** The existing "a sprite-only update keeps the code cache" also asserts the bytes served after the update. → test: `tests/pwa.spec.js` (same name, extended).
6. **Nothing else in the worker changes behaviour:** online requests are never cached, rollback to the previous build and forward works, a half-installed update stays half-installed (`tests/pwa.spec.js`, `tests/sw-hardening.spec.js`, `tests/audio-offline.spec.js` green).

## Implementation steps
1. Failing tests for AC 1, 3, 4, 5 (and the update of AC 2's test).
2. `sw.js`: `cacheFirst` with the own-cache-first helper (the pattern `audioFetch` already uses); activate's delete rule per kind; `audioFetch`'s order; `rememberShell`'s key.
3. `npm run precache` (a change to `sw.js` outside its generated blocks gives the next `SW_BUILD`; commit the result); `docs/architecture.md:609` corrected.
4. Docs, CHANGELOG.

## Numbers and texts
None. (`KEEP = 2` stays for `src` and `three`; the tracks cache keeps one previous.)

## Docs to update
`docs/architecture.md` "Deployment" / service worker (the lookup order, what activate deletes, the shell key), `docs/audio.md` (the offline fallback), `CHANGELOG.md`: "Redrawn pictures and icons now show in the installed app after an update; music you played stays playable offline after an update."
