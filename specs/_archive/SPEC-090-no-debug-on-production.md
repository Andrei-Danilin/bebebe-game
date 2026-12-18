# SPEC-090 — No debug parameters on the production site

Status: done (merged by "Merge SPEC-090", see git log)
Complexity: S
Branch: SPEC-090-no-debug-on-production
Decided by: Andrei (2026-12-17: do it now, before the v1.0.1 tag; release gate line 10)

## Description
Nothing changes for a player. A link to the real site with debug parameters in it (`?server=staging`, `?sim=1`, `?lag=…`, `?app=1`, `?perf=1`, `?phone=1`, `?full=…`, `?standalone=1`) no longer changes the game: the debug parameters are read only on a page of the developer's own machine (localhost, 127.0.0.1, [::1]), so on the production site, however it is addressed, only `?room=` is read. The site's security policy no longer lets the page talk to the staging server.

## Goal
Release gate line 10 holds: staging is not in the live policy's `connect-src`, and `?server=staging` is not honoured on the production host (BACKLOG row "(SPEC-057 review, LOW, 2.16, 6.20) Debug URL parameters in production", struck by this spec).

## Context
- `src/client/native.js` `debugSearch()` already returns `""` in the app (SPEC-054), and most debug readers use it (`entitlement.js:28`, `perf.js:64`, `screen.js:25,35,107`, `ui/online.js:250`). `src/client/online/net.js:63` (the server choice), `:344-345` (the share link copies `server`) and `:350` (`?lag`) read `location.search` / `search` directly.
- `scripts/csp.js` `headerPolicy` (about lines 87-93) writes the `_headers` policy of the site: it drops localhost but keeps staging. The meta-tag policy of `index.html` (the dev server's) keeps staging and localhost.
- The production hosts are the host of `DEPLOY.SHARE_BASE` (`src/core/deploy.js`) and the old farewell addresses (they serve only the farewell page, which reads no debug parameter).

## Out of scope
Staging's own build (staging has no site; the tests and the dev server run on localhost and keep every parameter). The server side (staging's `/rooms` and `/ws` stay open: threat model R15). The other review rows.

## Acceptance criteria
1. `debugSearch()` fails closed: it returns `location.search` only when `location.hostname` is `localhost`, `127.0.0.1` or `[::1]` (any port) and the game is not in the app; on every other host — the production site (also as `atrapar.bebebegames.com.` or with another port), the old farewell address, any other — and in the app it returns `""`, so every debug parameter is ignored. → test: a core/Node test of the host check (those hosts), and a Playwright test that runs the page as the production host and checks `?server=staging&sim=1&lag=200` change nothing.
2. `net.js` reads `server` and `lag` only through `debugSearch()`; a share link copies `server` only on localhost (never on the production host or in the app). → test.
3. `?room=CODE` still works on the production host (the room link). → test.
4. The site's `_headers` policy (`npm run site`) has no staging address in `connect-src` (only `'self'` and the production server), nor has the app's meta policy; the meta policy of `index.html` keeps it (the dev server and tests may use staging). → test in `tests/csp.spec.js` and `tests/core/app-site.test.mjs`.
5. Docs: `docs/architecture.md` (the debug parameters line) and the BACKLOG row struck; threat model R24's web line updated; CHANGELOG line under Unreleased ("The website ignores test settings in its address").

## Implementation steps
1. Failing tests for AC 1–4, then the change in `native.js` (`debugSearch`), `net.js`, `scripts/csp.js`; `npm run precache`.
2. Docs (AC 5).
