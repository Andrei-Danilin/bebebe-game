# SPEC-073 — The game moves to its own domain: atrapar.bebebegames.com

Status: done (merged by "Merge SPEC-073", see git log)
Blocked: until Andrei's Cloudflare step (below, "Andrei, before the run") is done; steps 1–4 can run before it, step 5 (the first deploy) cannot
Complexity: M
Branch: SPEC-073-own-domain
Decided by: Andrei (2026-12-01: the domain bebebegames.com, the game on the sub-domain `atrapar`, the studio site on the root in its own repository, "по плану, сайт сразу"); Claude (the Worker split, the farewell reuse, keeping the servers on workers.dev)

## Description
The web game opens at **https://atrapar.bebebegames.com/**. Kids who played at the old address `play.bebebe-atrapar.workers.dev` see the "The game has moved!" page they already know from the GitHub Pages move: one tap carries their progress to the new address. Room links shared from the game (web and Android app) point to the new address. Nothing else changes for the player.

## Goal
- The release train deploys the game to the new Worker **`atrapar`** on the custom domain `atrapar.bebebegames.com` (no workers.dev address of its own) and checks it live there.
- The old Worker **`play`** (its workers.dev address) serves only the farewell build (SPEC-014 AC 13: `scripts/farewell.js`), whose new address is the new `SHARE_BASE`, so saves move by the existing `#move=` path (`src/client/move.js`). No blind HTTP redirect: saves live in the origin's `localStorage`, a redirect would open an empty game.
- `SHARE_BASE` is `https://atrapar.bebebegames.com/`; `ORIGINS` gains it and keeps `https://play.bebebe-atrapar.workers.dev` (old installed apps that have not updated yet still play online) and the Pages origin until their windows end.
- The privacy-policy URL that SPEC-056 will publish is `https://atrapar.bebebegames.com/privacy` (SPEC-056 is updated to say so; this spec does not write the policy).

## Context
- Today: `wrangler.site.toml` = assets-only Worker `play`, `workers_dev = true`; address held only in `src/core/deploy.js` `SHARE_BASE` and read by `scripts/site-url.js` (live check, live smoke, farewell, room links); `release.yml` jobs `build` → `deploy-site` → `live-smoke`, plus the by-hand `farewell` job (GitHub Pages).
- `deploy.js` is outside `CORE_BUILD`: moving the site refuses no client. The release train still redeploys the online server because `src/core/**` changed (wanted: production must accept the new origin before the site goes live; the existing `release-scope.js --guard` ordering already gives that).
- The online servers stay on workers.dev (`bebebe-online`, `bebebe-online-staging`): the CSP `connect-src` and `CFG.ONLINE.SERVERS` do not change. Moving them to `api.bebebegames.com` is a later spec (BACKLOG).
- The Android app (SPEC-054, branch open in parallel) loads its files locally (`https://localhost`); only its room links use `SHARE_BASE`. This spec touches neither `index.html`'s CSP nor `android/`, so it does not conflict with SPEC-054. If SPEC-054 merges first, merge `master` into this branch as usual.
- The root `bebebegames.com` (the studio site with links to all games) lives in its own repository `Andrei-Danilin/bebebegames-site`, not here. This spec only makes sure the game links back (out of scope: no UI change in the game).

## Andrei, before the run (Cloudflare dashboard, once)
1. Websites: `bebebegames.com` is **Active** (Cloudflare Registrar adds the zone itself).
2. My Profile → API Tokens → edit the token stored as the repository secret `CLOUDFLARE_API_TOKEN`: add, for the zone `bebebegames.com` only, **Zone → Zone: Read**, **Zone → Workers Routes: Edit** and **Zone → DNS: Edit** (custom domains of Workers create their DNS record and certificate). The account permissions it has stay as they are.
3. Nothing else: wrangler creates the custom domain on the first deploy (`routes` with `custom_domain = true`). Do not add a DNS record for `atrapar` by hand (a custom domain refuses a host that already has one).

## Out of scope
- The studio site on `bebebegames.com` (own repository).
- Moving the online servers to the domain; the privacy policy text (SPEC-056); Email Routing (`support@bebebegames.com`, Andrei, D-13).
- Removing the old `play` Worker or its origin from `ORIGINS` (a follow-up after `FAREWELL_DAYS` from this release; BACKLOG line).
- Any change to the game's screens, saves or `index.html`.

## Acceptance criteria
1. `src/core/deploy.js`: `SHARE_BASE = "https://atrapar.bebebegames.com/"`; a constant `OLD_SITE_ORIGIN = "https://play.bebebe-atrapar.workers.dev"`; `ORIGINS` = Pages origin, old site origin, new site origin, the two Capacitor origins. → test: `tests/online/deploy.test.mjs` (the site's origin and the old one are both allowed; the AC-12 test of SPEC-014 that pins the live origin now pins the new one)
2. `wrangler.site.toml`: `name = "atrapar"`, `workers_dev = false`, `routes = [{ pattern = "atrapar.bebebegames.com", custom_domain = true }]`, assets `./_site`, still no `main`; no account id. The host of the route equals the host of `SHARE_BASE`. → test: `tests/site.spec.js` "AC 10" (updated) + a check that route host = `new URL(SHARE_BASE).host`
3. A new `wrangler.farewell.toml`: `name = "play"`, `workers_dev = true`, assets `./_farewell`, no `main`, no routes. → test: `tests/site.spec.js` (new: "SPEC-073: the old Worker play serves the farewell build")
4. `release.yml`: the `build` job also builds the farewell site (`npm run site -- --farewell --out _farewell --stamp <sha>`) and uploads it as the artifact `farewell`; `deploy-site` deploys `wrangler.site.toml` (the Worker `atrapar`) exactly as today (two attempts, live check on `scripts/site-url.js` = the new address); a new job **`deploy-farewell`** runs only after `live-smoke` is green, downloads `farewell`, deploys `wrangler.farewell.toml` (two attempts) and checks that `https://play.bebebe-atrapar.workers.dev/version.txt` is the sha. So the old address never sends kids to a site that is not live yet. The by-hand `farewell` job (GitHub Pages) is kept and, run once after this release, makes the Pages farewell point straight to the new address too. → test: `tests/tooling.spec.js` (job order: `deploy-farewell` needs `live-smoke`; it deploys `-c wrangler.farewell.toml`; its live check reads the old origin from `deploy.js`, not a literal)
5. `scripts/site.js` `--farewell --out <dir>` works for a directory other than `_site` (if it does not already) and writes `version.txt` there when `--stamp` is given. → test: `tests/move.spec.js` (farewell build with `--out` and `--stamp`)
6. Room links: `shareLink` on the live site and in the app gives `https://atrapar.bebebegames.com/?room=CODE`. → test: `tests/online.spec.js` "AC 3" (already reads `C.SHARE_BASE`; its expectations follow)
7. Every literal `play.bebebe-atrapar.workers.dev` left in `src/`, `scripts/`, `tests/` is either `OLD_SITE_ORIGIN` read from `deploy.js` or a comment about history; `tests/offline.spec.js` `OWN_ORIGINS` includes the new origin. → test: a grep-style check in `tests/online/deploy.test.mjs` ("the old site address is written only in deploy.js")
8. First real deploy (step 5): the release run is green end to end, `https://atrapar.bebebegames.com/version.txt` = the merge sha, the live smoke passed there, and the old address shows the farewell page; a manual check on a phone: a device with progress at the old address taps the farewell page and lands on the new one with its stars and coins (report it; it cannot run on CI).

## Implementation steps
1. Failing tests for AC 1, 7 → `deploy.js` (`SHARE_BASE`, `OLD_SITE_ORIGIN`, `ORIGINS`), update the tests that pin the old address. `npm run precache` (the CSP does not change: the servers are the same; check that `index.html` is unchanged except for the hashes).
2. Failing tests for AC 2, 3 → `wrangler.site.toml`, `wrangler.farewell.toml`.
3. Failing tests for AC 5 → `scripts/site.js` / `scripts/farewell.js` (only if `--out` does not already work with `--farewell`).
4. Failing tests for AC 4 → `release.yml` (`build` uploads `farewell`; job `deploy-farewell`). Update the header comment of `release.yml` and of both wrangler files.
5. Docs (below), close, merge, push; watch the release run (AC 8). If the custom-domain step of `wrangler deploy` fails with an authorization error, stop and report it to Andrei (the token lacks the zone permissions above); do not retry in a loop. Then run the by-hand Pages farewell once: `gh workflow run release.yml --ref master -f farewell=true`.

## Numbers and texts
No new player-visible text (the farewell page reuses `siteMoved`, `tapContinue`, `reinstallHint`, `moveCodeHint`, `moveCopy`, `moveCopied`).

| Name | value |
|---|---|
| `DEPLOY.ONLINE.SHARE_BASE` | `https://atrapar.bebebegames.com/` |
| `OLD_SITE_ORIGIN` (deploy.js) | `https://play.bebebe-atrapar.workers.dev` |
| site Worker | `atrapar` (custom domain `atrapar.bebebegames.com`) |
| farewell Worker | `play` (workers.dev) |

## Docs to update
`CLAUDE.md` (the site address and the two Workers), `docs/architecture.md` "Deployment", `docs/release.md` (the train with `deploy-farewell`), `README.md` (where to play), `specs/SPEC-056-play-release.md` (privacy URL `https://atrapar.bebebegames.com/privacy`), `specs/BACKLOG.md` (strike the domain line; add "remove the `play` Worker and `OLD_SITE_ORIGIN` after `FAREWELL_DAYS`" and "servers on api.bebebegames.com"), `CHANGELOG.md` ("The game now lives at atrapar.bebebegames.com; the old address moves your progress over").
