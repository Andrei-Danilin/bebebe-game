# SPEC-059 — Hotfix: the live site cannot create an online room (404 on /ws/rooms); the Online button's look

Status: done (merged by "Merge SPEC-059", see git log)
Complexity: S
Branch: SPEC-059-online-url-hotfix
Decided by:
- **Andrei (2026-11-29):** found in his play test of the new site (SPEC-014, before the farewell page).
- Runs **next in the queue**, right after SPEC-052's merge and before SPEC-058 and SPEC-051.
- The farewell page (SPEC-014 AC 13) waits until this fix is live and Andrei has repeated his play test.

## What happens

On `https://play.bebebe-atrapar.workers.dev/`, Online → create a room shows "Something went wrong with the online game". DevTools shows the request:

```
POST https://bebebe-online.bebebe-atrapar.workers.dev/ws/rooms → 404
```

## Cause (read from master 221820a)

`CFG.ONLINE.SERVERS` in `src/core/deploy.js` has two forms:

| Server | Address | Ends in `/ws`? |
|---|---|---|
| staging | `wss://…/ws` | yes |
| prod | `wss://…/ws` | yes |
| local | `ws://localhost:8787` | no |

`src/client/online/net.js` appends the paths itself:
- `${srv.http}/rooms` (line ~178);
- `${srv.url}/ws?room=` (line ~128).

So the live client calls:
- `/ws/rooms`, which is a 404. The Worker routes only `POST /rooms`, `GET /ws` and `GET /health`;
- and would open `/ws/ws?room=`.

`scripts/online-smoke.js` and the fake load clients strip a trailing `/ws` (lines 40 and 45), so the train's server smoke and the load test passed. `scripts/live-smoke.js` checks the menu, a practice level and the offline second load, but **never creates a room**. The tests run against a local wrangler with `window.__bbOnlineUrl`, which has no `/ws`. Nothing exercised the real client against the real address.

## Acceptance criteria

1. **One form for every server address.** `CFG.ONLINE.SERVERS` holds the **server base without a path** (`wss://bebebe-online.bebebe-atrapar.workers.dev`, the same for staging), like `local`. All of these use it:
   - `net.js`;
   - `scripts/online-smoke.js`;
   - `scripts/site-url.js`;
   - the load tool;
   - `release-scope.js`, if it reads it.

   The scripts may keep accepting a `--url` that ends in `/ws`, for old notes, but they no longer need it. Fix the docs and comments that show `…/ws` addresses: `CLAUDE.md`, `docs/release.md`, `docs/architecture.md`, `docs/server-capacity.md`, `scripts/*` usage lines.
2. **`net.js` builds the URLs in one helper**, so the two paths cannot drift: `serverUrls(base) → { rooms: "<https base>/rooms", ws: "<wss base>/ws?room=" }`. It also tolerates a base that ends in `/` or `/ws`, so a wrong address fails safe instead of 404.
3. **A unit test for every entry of `CFG.ONLINE.SERVERS`.** The helper's `rooms` URL ends in `/rooms` with no `/ws/` before it, and its `ws` URL has exactly one `/ws`. A static test also checks that no entry of `SERVERS` ends in `/ws`.
4. **The live smoke creates a room.** `scripts/live-smoke.js` on the live site:
   - opens Online, creates a room the way a player does;
   - waits for the lobby with its room code;
   - leaves it.

   The room is closed by leaving; no test data stays. It fails with a clear message naming the URL and status, for example `POST …/rooms → 404`. The release train's `live-smoke` job runs it, so a site that cannot make a room is a red release.
5. **The same check against staging** before production, in the train's staging smoke, with the client's own URL helper and not the smoke's stripping: a room is created by `POST <base>/rooms`, then joined over `<base>/ws?room=`.
6. **CORS check:** the live site's origin `https://play.bebebe-atrapar.workers.dev` gets the allow-origin header on `POST /rooms` from prod. Covered by AC 4 in the browser; add a Node test of the Worker's CORS for that exact origin if there is none.
7. **Deploy:** `deploy.js` is not part of `CORE_BUILD`, so the release train should deploy the site only (server `auto` → no server deploy). The final report says whether the server was redeployed.
8. **After the merge,** the release run is green, including the new live smoke step. The report asks Andrei to repeat his play test: once from Wi-Fi, once from a phone on mobile data, with an online room. The farewell page still waits for his OK.

9. **The Online button looks like the others** (Andrei, 2026-11-29: it is a flat purple button among painted ones). New art `art/44_buttons_extra.webp` (on master with this change): two painted square tiles in the style of `13_interface.webp`, violet (left) and sky blue (right, a spare for later), on chroma green.
   - Add the sheet to `scripts/assets.json` like the tiles of `13_interface.webp` (`mode: "sheet"`, `size: "button"`, the same `coreFrac`/`distFrac`/`edge` as `btn_pink`; names `btn_purple`, `btn_blue`; resident like the other buttons), then run `npm run assets`. The art budget check must stay green.
   - In `src/client/art.js` (the colour → painted-button map), `M.friends` → `btn_purple`. The home Online button and every other button drawn in `M.friends`, including the Friends button of the Character screen, become painted. Keep the `menu_online` icon from SPEC-052 on it.
   - A test: the home buttons Play, Story, Character and Online all draw a painted button sprite with the same height and the same left edge (a screenshot is not needed; read what the draw list or `__bb` reports). Check at 640×360 and at desktop size.
   - `btn_blue` is registered but not used yet.

## Out of scope

- Anything else in online play (except the Online button's look, AC 9).
- The CI changes of SPEC-058. This spec uses today's CI.

## Implementation steps (failing test first)

1. Unit tests (red) for the URL helper and the `SERVERS` form → helper in `net.js` → `deploy.js` addresses without `/ws` → scripts and docs.
2. `live-smoke.js`: the room step (red against the current live site, by running it locally with `--url https://play.bebebe-atrapar.workers.dev/`, which shows the 404) → green after the fix on a local wrangler.
3. Staging smoke step; CORS Node test if missing.
4. Close, merge, watch the release run (AC 7–8).
