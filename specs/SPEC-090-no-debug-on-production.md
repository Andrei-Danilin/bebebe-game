# SPEC-090 — No debug parameters on the production site

Status: ready
Complexity: S
Branch: SPEC-090-no-debug-on-production
Decided by: Andrei (2026-12-17: do it now, before the v1.0.1 tag; release gate line 10)

## Description
Nothing changes for a player. A link to the real site with debug parameters in it (`?server=staging`, `?sim=1`, `?lag=…`, `?app=1`, `?perf=1`, `?phone=1`, `?full=…`, `?standalone=1`) no longer changes the game: on the production site only `?room=` is read. The site's security policy no longer lets the page talk to the staging server.

## Goal
Release gate line 10 holds: staging is not in the live policy's `connect-src`, and `?server=staging` is not honoured on the production host (BACKLOG row "(SPEC-057 review, LOW, 2.16, 6.20) Debug URL parameters in production", struck by this spec).

## Context
- `src/client/native.js` `debugSearch()` already returns `""` in the app (SPEC-054), and most debug readers use it (`entitlement.js:28`, `perf.js:64`, `screen.js:25,35,107`, `ui/online.js:250`). `src/client/online/net.js:63` (the server choice), `:344-345` (the share link copies `server`) and `:350` (`?lag`) read `location.search` / `search` directly.
- `scripts/csp.js` `headerPolicy` (about lines 87-93) writes the `_headers` policy of the site: it drops localhost but keeps staging. The meta-tag policy of `index.html` (the dev server's) keeps staging and localhost.
- The production hosts are the host of `DEPLOY.SHARE_BASE` (`src/core/deploy.js`) and the old farewell addresses (they serve only the farewell page, which reads no debug parameter).

## Out of scope
Staging's own build (staging has no site; the tests and the dev server run on localhost and keep every parameter). The server side (staging's `/rooms` and `/ws` stay open: threat model R15). The other review rows.

## Acceptance criteria
1. On the production host (`location.host` = the host of `CFG.ONLINE.SHARE_BASE`), `debugSearch()` returns `""`, so every debug parameter is ignored; on localhost and any other host it returns `location.search` as before; in the app it stays `""`. → test: a core/Node test of the pure host check, and a Playwright test that routes the page as the production host (or injects the host into the pure function) and checks `?server=staging&sim=1&lag=200` change nothing.
2. `net.js` reads `server` and `lag` only through `debugSearch()`; a share link copies `server` only on localhost (never on the production host or in the app). → test.
3. `?room=CODE` still works on the production host (the room link). → test.
4. The site's `_headers` policy (`npm run site`) has no staging address in `connect-src`; the meta policy of `index.html` keeps it (the dev server and tests may use staging). → test in `tests/site.spec.js` or the CSP test.
5. Docs: `docs/architecture.md` (the debug parameters line) and the BACKLOG row struck; threat model R24's web line updated; CHANGELOG line under Unreleased ("The website ignores test settings in its address").

## Implementation steps
1. Failing tests for AC 1–4, then the change in `native.js` (`debugSearch`), `net.js`, `scripts/csp.js`; `npm run precache`.
2. Docs (AC 5).
