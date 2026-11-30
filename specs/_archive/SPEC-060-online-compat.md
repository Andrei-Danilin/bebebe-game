# SPEC-060 — Online compatibility: refuse an older game only when the shared game really changed

Status: done (merged by "Merge SPEC-060", see git log)
Complexity: M
Branch: SPEC-060-online-compat
Decided by:
- **Andrei (2026-11-29)**, after a research pass in the claude.ai project. The comparison is in `claude/multiplayer-online.md` "Versions and updates".
- **Not chosen:**
  - keeping old server versions running (one Durable Object runs one version; old code would need backports);
  - forcing every update through Google Play.
- **Chosen:**
  - a **narrow compatibility key** plus a per-level safety check (this spec);
  - an app that **updates its own game files** like the site does (SPEC-061, after SPEC-054).
- Queue: after SPEC-051, before the v1.0.0 release branch.

## Why

Today the Room refuses any client whose `CORE_BUILD` differs. `CORE_BUILD` is the hash of **all** of `src/core/**` and **all** of `src/i18n.js`. So each of these refuses every older client, even though the Room alone decides them:
- a text fix;
- a reward number;
- a change in how the Big One walks;
- a bot tweak.

In November, 24 of 61 spec merges did that. The cost:
- **Installed apps** (SPEC-054) update days after the site, so they would lose online after almost every release.
- **On every server deploy,** kids in a room are reconnected and get "The game needs an update" in the middle of a level.

What the two ends really share (`docs/architecture.md` "Online"):

| Shared part | Why both ends need it |
|---|---|
| The level | The client builds the level from world + number with its own core |
| Movement | The client walks its own hero with `movePlayer` (prediction) |
| The snapshot codec | `src/core/snapshot.js` |
| The kinds of things it can draw | items, tricks, events, I18N keys of pops |

Everything else the client only shows.

## Goal

| Change | Online for older clients |
|---|---|
| A release that changes only server-side rules, numbers or texts | keeps working |
| A change of the shared game | is refused **before** a room starts, with a clear "update" (and "the server is updating, try again in a minute" when the client is the newer one) |

A missed dependency fails safe, per level, instead of drawing the wrong walls.

## Acceptance criteria

### The compatibility key

1. **`scripts/compat-probe.js`** (Node, core only, deterministic, no DOM) builds the **probe**: a JSON of what both ends share, hashed into `COMPAT_PROBE` (sha256, 10 hex chars like `CORE_BUILD`). The probe holds:
   - **the level geometry of every level of every world** (main and bonus, levels 1–20): what the client builds itself and draws without a snapshot. That is the grid and walls, houses and keep-out zones, spawn points, the fixed parts of world items and tricks (e.g. sprinkler and puddle places), and the level type. Use one function, `levelSignature(game)` in `src/core/compat.js`, so the Room and the client can compute the same signature for one level (AC 5);
   - **movement:** `movePlayer` on a fixed input script (a few seconds of stick input, with and without each speed-changing upgrade or gear) in an open test layout and against a wall, as positions rounded to a tenth;
   - **the snapshot codec:** `encodeSnapshot` of a fixed game state (every field set), plus the list of fields each decoder reads;
   - **the vocabulary:** item kinds, trick kinds, event types, sfx names an event can name, and the **set of I18N key paths** a snapshot or result can name (keys only, never the texts);
   - `CFG.ONLINE.PROTOCOL`.

   Texts, prices, rewards, the Big One's and bots' decisions, timings the Room alone uses: **not in the probe**. When unsure whether something is shared, put it in. The level check (AC 5) catches what the probe misses, but only after a kid has entered a level.
2. **`src/core/compat.js`** exports `COMPAT = { version: <integer>, probe: "<hash>" }` and `levelSignature`. `COMPAT.version` starts at 1.

   A test (`tests/core/compat.test.mjs`) runs the probe and **fails when the probe hash differs from `COMPAT.probe`**, with this message:

   > The shared online game changed (levels, movement, snapshot or vocabulary). Older games can no longer play online with this one. If that is intended: bump COMPAT.version, set COMPAT.probe to <new>, and add a CHANGELOG line "Online: older versions must update". If not: find which part of the probe changed (`node scripts/compat-probe.js --diff <old.json>`).

   `--diff` prints which section changed.

   The bump is a deliberate, visible act in the diff. It also tells Andrei which releases will make apps update.
3. **`src/core/compat.js` goes into `CORE_BUILD` as usual.** `CORE_BUILD` stays what it is today:
   - the release train's decision whether the server needs a deploy (`release-scope.js`);
   - the guard that the live site never runs a client newer than the live server;
   - `/health`.

   **The Room no longer compares `CORE_BUILD`.**

### The handshake

4. **`hello.compat`** = `COMPAT.version` (`hello.core` stays, for logs and metrics only). The Room (`room.js` `hello`) checks it:
   - **equal:** accepted;
   - **lower than the Room's:** `updateRequired` (as today), counter `compat_old`;
   - **higher than the Room's:** a new error `serverOlder`, counter `compat_new`. The client shows "The online game is being updated. Try again in a minute." It happens between a site deploy and its server deploy, or with an app newer than the server.

   `GET /health` adds `compat` (the version). `POST /rooms` takes `compat` in its body and answers the same two errors **before** a room is made, so a mismatch never creates a Room. `protocol.js` validates the field: an integer from 1 to 9999. A missing field (an old client) counts as version 0 and gets `updateRequired`.
5. **The per-level safety check.** When the Room starts a level, the `roomState` that carries the round also carries `sig` = `levelSignature` of the Room's built level. The client builds its view game (`startOnlinePlay`) and compares its own signature:
   - **equal:** play on;
   - **different:** the client sends `{ type: "mismatch" }` (new message, validated, rate-limited like the others), shows the update error (`updateRequired`) and leaves the room cleanly. The Room logs `level_mismatch` (numbers only) and counts it in `/metrics` (`levelMismatches`). The other kids play on.

   A test forces a different signature on one client (a test hook) and checks:
   - that client leaves with the update error;
   - the others keep playing;
   - the counter moves.
6. **Old messages keep working:** the client ignores unknown fields; the Room ignores `sig` it did not send. Note in `docs/architecture.md` whether this needs a `PROTOCOL` bump. It should not: the fields are additive, and an old client that cannot send `compat` is refused by AC 4 anyway.

### What the player sees

7. **Errors come early.** Opening Online or following a room link asks `GET /health` once (a short timeout; on failure just go on as today). If `compat` differs, the entry screen shows the update or the server-updating message at once, instead of after the kid has picked a level.
8. **Web:** the update error keeps the existing **Update now** button (`updateNow` in `ui/online.js`). `serverOlder` has no button, only Back to menu and an automatic retry of `/health` every 15 s while the screen is open: when the server catches up, the screen turns into the normal entry.

   Texts in en, es, pt, ru, in the kids' plain style. Two keys, `onlineErr.serverOlder` and the entry-screen variant if one is needed. Have them checked like the other online texts. Pictures, not emoji (SPEC-052's icons).
9. **App (SPEC-054 builds) until SPEC-061 lands:** the update error says "Update the game in Google Play", with no Update now button (that button reloads a web page). SPEC-061 replaces this with its own Update now.

### Deploys and checks

10. **A deploy that keeps `COMPAT.version` must not end a running level with an update error.** Test with the harness's `restart()` (a deploy or an eviction): a client in a level reconnects after a restart with the same version and is accepted. Losing the level's progress on an eviction is today's behaviour and out of scope; the client must not be told to update. With a changed version, the reconnect gets `updateRequired` as now.
11. **The release train** keeps deploying the server whenever `CORE_BUILD` changes (no change). `scripts/online-smoke.js` also checks that `/health.compat` equals this checkout's `COMPAT.version`.
12. **Docs:**
    - `docs/architecture.md` "Online": the key, the probe, the bump rule, the level check, the new errors and counters;
    - `docs/release.md`: "A release that bumps COMPAT.version makes every older site tab and app update before playing online; plan it, and say it in the CHANGELOG";
    - `CLAUDE.md`: one line in the online section about the probe test and what to do when it fails;
    - BACKLOG: remove "serve the previous core", replaced by this spec and SPEC-061.

## Out of scope

- The app updating itself (SPEC-061).
- Sending the level from the server instead of building it on both ends. That is the next step only if level changes force a bump too often; note it in BACKLOG as "option: thin client".
- Keeping a running level alive through a Durable Object eviction.

## Implementation steps (failing test first)

1. `tests/core/compat.test.mjs` (red) → `src/core/compat.js` (`levelSignature`, `COMPAT`) + `scripts/compat-probe.js` (+ `--diff`, `--write` to print the new hash).
2. Online tests (red): hello with equal, lower, higher and missing compat; `POST /rooms` with each; the mismatch message; the restart reconnect → `room.js`, `worker.js`, `protocol.js`, `/health`.
3. Client: `hello.compat`, the early `/health` check, `serverOlder`, the level signature check → `net.js`, `online/play.js`, `ui/online.js`, I18N.
4. The smoke check, docs, CHANGELOG line ("Online: a new version no longer locks out older ones unless the shared game changed").
