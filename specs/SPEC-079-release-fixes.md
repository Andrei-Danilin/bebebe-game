# SPEC-079 — The release train after SPEC-073: no injected analytics beacon, the site guard waits for the server's commit

Status: ready
Complexity: S
Branch: SPEC-079-release-fixes
Decided by:
- Andrei (standing rule, CLAUDE.md): SPEC-073 is fixed forward, never reverted; the game sends no analytics (privacy, a kids' game).
- Claude (2026-12-01, from the release run 46785288228 of the SPEC-073 merge 5937c6c): both fixes below.

## Description

The SPEC-073 merge put the game on https://atrapar.bebebegames.com/ and every smoke check passed. The release still went red twice, so the old address `play.bebebe-atrapar.workers.dev` never switched to the farewell page:

1. **The site guard read a stale server.** `deploy-site`'s first step (`scripts/release-scope.js --guard`) polls production's `/health` only until its **core** is this commit's (`waitForCore`), then checks the server's **commit**. The merge changed `src/core/deploy.js`: server code, but not the core. So the first answer, from a location still running the previous Worker version (461d50e), passed the core wait and failed the commit check. A minute later `/health` said 5937c6c. Every release that changes server code but not the core (anything under `online/`, `deploy.js`, `i18n.js`) can hit this.
2. **Cloudflare injects its Web Analytics beacon on the custom domain.** For a request with `Accept: text/html`, the edge adds `<script src="https://static.cloudflareinsights.com/beacon.min.js/…">` to `/`. It does this although the zone's RUM setting is off and the account has no Web Analytics site, which matches several Cloudflare Community reports about Workers custom domains. Our CSP blocks it, so nothing loads and nothing is sent. But the blocked load logs a console error, and `scripts/live-smoke.js` fails on every page error. `workers.dev` (the old address) was never proxied by a zone, so this is new with SPEC-073.

## Goal

A release that changes server code but not the core goes green when the server deploy reaches every location within the guard's wait. The live site's HTML is served with `no-transform`, so Cloudflare's official rule keeps the beacon out. If the edge injects it anyway, the live smoke tells "a beacon the CSP blocked" apart from a real page error: it passes and prints a warning line. The release then goes green, and `deploy-farewell` runs.

## Out of scope

- Changing the CSP (it already does the right thing: the beacon never loads).
- Any Cloudflare dashboard setting (they are already off; Andrei, 2026-12-01).
- The Android app (no Cloudflare edge in front of it).

## Acceptance criteria

1. **The guard waits for the commit, not only the core.** `--guard` polls `/health` (same `--wait-ms` / `--every-ms`, default 60 s / 5 s) until the train's own rule (`decide`) says the live server runs this commit's server code. It exits 1 only when the wait runs out, with the existing messages. Drop `waitForCore` and poll the decision directly, rather than adding a second loop beside it. → test: `tests/online/scope.test.mjs` "the guard waits until the live server's commit runs this commit's server code" (a fake health that answers the old sha twice and then the new one passes; one that keeps the old sha fails after the wait), and the existing guard tests stay green.
2. **The shell is served with `no-transform`.** In `_headers` of `npm run site`, the `Cache-Control` of the `NO_CACHE` paths becomes `no-cache, no-transform`. Cloudflare's documented way to keep the proxy from changing a response, beacon injection included. The farewell build's headers get the same value if it writes any. → test: `tests/site.spec.js` (or wherever `_headers` is checked today) "the shell's Cache-Control is no-cache, no-transform".
3. **The live smoke tolerates only a CSP-blocked Cloudflare beacon.** `scripts/live-smoke.js` drops a console error from the page-error list only if it is the CSP refusal of a script from `https://static.cloudflareinsights.com/`. That error means our policy blocked the injection. The smoke prints it as a `warn` line, "Cloudflare injected its analytics beacon; the CSP blocked it". It still fails:
   - on any other console error;
   - if any request to `static.cloudflareinsights.com` or `cloudflareinsights.com` succeeds (the beacon ran);
   - if the page's own CSP meta / header no longer blocks it.
   The matcher is one small named function with a unit test. → test: `tests/tooling.spec.js` or `tests/online/*.test.mjs` "the live smoke ignores only the CSP-blocked Cloudflare beacon" (the exact text from run 46785288228 is ignored; a different CSP error, or a beacon error from another host, is not).
4. Docs: `docs/release.md` "The release train": one line on each (the guard waits for the commit; the beacon note and that the CSP blocks it). CHANGELOG `## [Unreleased]`: "The release waits for the new server everywhere and is not stopped by Cloudflare's injected analytics script (which the site blocks)". `specs/BACKLOG.md`: none, unless something comes up.

## Implementation steps

1. AC 1: failing test, then `release-scope.js`.
2. AC 2: failing test, then `scripts/site.js`.
3. AC 3: failing test of the matcher, then `live-smoke.js`.
4. Docs, CHANGELOG.

After the merge, the release run of the merge commit deploys the site again, the smoke passes and `deploy-farewell` switches the old address. Then: `gh workflow run release.yml --ref master -f farewell=true` (the SPEC-073 step 5, the old Pages farewell), once.

## Numbers and texts

No player-visible text. No CFG number.

## Docs to update

`docs/release.md`, `CHANGELOG.md`.
