# SPEC-072 — The online server cannot be run out of budget, and says "online is resting" instead of failing

Status: ready
Complexity: L
Branch: SPEC-072-server-cost-limits
Decided by:
- **Andrei (2026-11-30):**
  - build rate limiting, a cap on open connections per address, and the fix that ends idle levels;
  - **stay on Workers Free until the Google Play release** (Free is a hard cap: when the day's quota is used, online stops and nothing is billed);
  - online must **fail gracefully** over a free limit: "online is resting, try again later"; solo play is untouched;
  - the Paid plan, the spending limit and the budget alert are **his steps before production**, in `docs/process/release-gate.md`, not part of this spec.
- **Claude (SPEC-057 pre-release review, 2026-11-30):** the numbers below and rows 5.1, 5.2, 5.6, 5.10, 5.11, 5.12, 5.19 of `docs/reviews/2026-12-prerelease.md` (H1, H7). The numbers are in `CFG` and can be changed without a new spec.
- Rules of writing: `docs/process/simple-code.md`.

## Description
Two things can use up the server's day. First, a level that nobody ends: five sockets that start a level and then say nothing keep a room running its 60 steps and 30 snapshots a second for as long as the connections stay open (reproduced). Second, within today's limits one or two addresses can send enough messages, open enough sockets and guess enough codes to use the whole account's daily quota (100 000 requests and rows, shared by staging and production): every room fails until midnight UTC. This spec ends idle levels, counts messages with a burst so that a stalled Wi-Fi is not punished, caps open sockets per address, keys IPv6 addresses by /64, stops writing a row for every refused request, batches the statistics, closes staging's open `/metrics`, and makes every Durable Object failure (the Free daily limit, a spending cap) answer "busy" in four languages instead of Cloudflare's own error page.

## Goal
- No level lives longer than its players: it ends when nobody has played for a while, and at a hard cap.
- One address cannot use more than a small share of the day's quota.
- A refused or failed online request costs the server as little as possible and tells the kid the truth.
- Solo play never depends on any of it.

## Context
- `online/src/room.js:106,175,466`: the alarm closes only a lobby (`phase !== "play"`); `input` never touches `lastAction`; `startLoop` has no stop. `online/src/sim.js:167` `isOver` is `phase === "won"` only; with five humans and no bots nobody can lose or win by standing still. `reports/prerelease-checks-2026-12.md` §2 and `tests/online/abuse.test.mjs` "KNOWN LIMIT (the review's HIGH candidate…)" reproduce it.
- `online/src/limits.js:50` `MessageRate` is a fixed one-second window of 60 messages counted before parsing, inputs included (30 inputs a second are normal: `INPUT_STEPS` 2, `src/core/config.js:255`). A Wi-Fi stall of about 1.2 s then trips it (`room.js:341-343`: close 1008 "rate", the kid becomes a bot).
- `online/src/worker.js:32` keys the limiter by the whole address; `limits.js:199`. There is no cap on open sockets per address and none on rooms in play. Each `POST /rooms` and `GET /ws` costs a Limiter call before anything is refused; each guess at a code with no lobby costs a Room call, a storage read, a 5 s timer and a `Stats.count` write (2 rows).
- `online/src/stats.js:239-254` writes the whole table on every `report`/`count`.
- `online/src/worker.js:65-68` reads the whole body of `POST /rooms` before checking `text.length > 256`; `online/wrangler.toml:232-234` staging has `METRICS_OPEN = "1"`, which is a public endpoint that writes. `worker.js:36,79,97,127`: the Durable Object calls have no `try/catch`.
- Cloudflare facts (read 2026-11-30): the Free plan stops further Durable Object operations for the day when the quota is used; on Paid with a Spend Management limit, a request through a stub is rejected with "Exceeded the account's spending cap for Durable Objects", open WebSocket messages are not blocked and running requests continue. `docs/process/release-gate.md` has the dashboard steps.
- Numbers: `docs/server-capacity.md` (a room-hour of 5 kids is 27 225 billed requests at 20:1).

## Out of scope
- Switching to Paid, the spending limit, the budget alert (Andrei, before production: `docs/process/release-gate.md`).
- Fewer input messages (`INPUT_STEPS` stays 2; this is not needed once the limits below hold).
- Snapshot deltas, compression, the room-code length (BACKLOG / report only).
- Per-kid identity or bans (R5).

## Acceptance criteria
### A. A level that nobody plays ends
1. **Idle end.** When no human has sent an `input` for `CFG.ONLINE.PLAY_IDLE_TTL` (120 s), the level ends with `endPlay(false)` (no results; the kids are back in the lobby). The Room keeps `lastInputAt`: it is set when an `input` of a human differs from the last one of that slot (a move, a stop, a press), not by a repeated neutral input, `ping` or `netdebug`. → test: `tests/online/play.test.mjs` "a level with idle humans ends after PLAY_IDLE_TTL" (a server with `TEST_PLAY_IDLE_TTL`).
2. **Hard cap.** A level never runs longer than `CFG.ONLINE.PLAY_MAX` (1 800 s of game time, 30 min), even with busy humans: `endPlay(false)`. → test: same file, "a level ends at PLAY_MAX" (`TEST_PLAY_MAX`).
3. **Backstop alarm.** A Room in `play` has an alarm planned for the next check, so the end does not depend on the 16 ms loop being healthy. The idle-lobby TTL (`IDLE_ROOM_TTL`) works after the level ends as before. → test: same file, "a stalled loop is ended by the alarm" and `tests/online/abuse.test.mjs` "a level of silent sockets does not live for ever" (replaces the KNOWN LIMIT test).
4. **A normal level is not touched.** A level with one human who changes his input at least once in `PLAY_IDLE_TTL` (a kid hiding from Dad and stepping once a minute) is not ended. The known edge, written in the docs: all humans standing perfectly still for two minutes are sent back to the lobby; the number is in `CFG`. → test: same file, "one slow human keeps the level".

### B. Limits that cannot punish a normal kid
5. **A token bucket per socket.** `input` messages: refill `INPUT_RATE` 40 per second, burst `INPUT_BURST` 120. All other messages: refill `MSG_RATE` 10 per second, burst `MSG_BURST` 20. A message over the bucket closes the socket with 1008 "rate" (as today). A 3-second stall followed by its buffered inputs passes. → test: `tests/online/server.test.mjs` "a stalled link's burst of inputs is not closed", "a steady 30 inputs a second never closes", "setLook at 59 a second is closed" (also relieves review 3.6) and the flood tests of `fuzz.test.mjs` updated to the new numbers (a burst of 300 other messages is closed within the burst).
6. **Open sockets per address.** At most `CFG.ONLINE.SOCKETS_PER_IP` (10) open WebSockets per address key; the limiter counts on connect and on close; the 11th upgrade is refused with a refusal the client shows as "busy". Trade-off written in the docs: a classroom behind one address (25 kids) shares ten sockets; the number is `CFG` and Andrei can raise it. → test: `tests/online/abuse.test.mjs` "the eleventh socket from one address is refused, a closed one frees its place".
7. **IPv6 by /64.** An IPv6 address is cut to its /64 before the salted hash; IPv4 stays whole. → test: `tests/online/abuse.test.mjs` "three addresses of one /64 share one budget" (replaces the KNOWN LIMIT test) and `tests/online/protocol.test.mjs`/`ops.test.mjs` for the key function.
8. **No row per refused request.** A join to a code with no lobby costs no `Stats.count("rejectedJoins")` and no Room storage write (the Worker already counts its own refusals in `noteCount`). → test: `tests/online/stats-rooms.test.mjs` / `server.test.mjs` "twenty guesses of missing codes write no statistics rows" (count storage writes through the test seam).
9. **Statistics are batched.** `Stats` keeps counters in memory and writes at most every `CFG.ONLINE.STATS_WRITE_MS` (5 000 ms), and on its alarm; the whole table is not rewritten per count. → test: `tests/online/stats-rooms.test.mjs` "a hundred counts make at most two writes".
10. **`POST /rooms` is cheap to refuse.** A missing or larger than 256 `Content-Length` is answered 413 before the body is read; at most 257 bytes are ever read from the stream. → test: `tests/online/server.test.mjs` "an oversized or lengthless POST /rooms is refused unread" (a request whose body stream throws when read).
11. **Staging `/metrics` is closed.** `METRICS_OPEN` is removed from the staging environment of `online/wrangler.toml` (it stays for `npm run online:dev`); staging answers 404 without the key like production. The smoke and `cf-usage` scripts do not need `/metrics` (checked; if one does, it takes the key from an environment variable and never prints it). Andrei puts the secret: `wrangler secret put METRICS_KEY --env staging` (listed in `docs/release.md`). → test: `tests/online/hooks-off.test.mjs` or `ops.test.mjs` "staging's /metrics needs the key" (a config test over `wrangler.toml`) and `tests/online/ops.test.mjs` unchanged for production.

### C. Failing gracefully
12. **The Worker catches every Durable Object failure.** `LIMITER.hit`, `ROOM.create`, `STATS.snapshot`, `ROOM.fetch` are wrapped: an error (including "Exceeded the account's spending cap for Durable Objects" and the Free plan's daily-limit error) makes `POST /rooms` answer `503 {"error":"busy"}` **with the CORS headers**, and a WebSocket upgrade a refused socket "busy"; the log gets one numeric event `do_error`. → test: `tests/online/server.test.mjs` "a Durable Object that throws gives 503 busy with CORS" (a fake env whose stubs throw each of the two messages).
13. **The kid is told.** The client maps `{error:"busy"}` (and a refused socket "busy") to `fail("busy")`, shown as the card text `onlineErr.busy` in en, es, pt, ru, with the normal "OK / Try again" buttons; the menu, practice and solo play work as before. → test: `tests/online.spec.js` "a busy server shows 'online is resting' in every language and solo play still starts" (mock `/rooms` → 503 busy; mock socket refusal).
14. **No protocol change.** No message or snapshot shape changes: no `COMPAT` bump; the old client sees the new 503 as "unreachable" (the existing behaviour) and the new texts are only in the new client. → test: the existing compat tests green.

### D. Numbers, docs, proof
15. **All numbers are in `CFG.ONLINE`** (`PLAY_IDLE_TTL`, `PLAY_MAX`, `INPUT_RATE`, `INPUT_BURST`, `MSG_RATE`, `MSG_BURST`, `SOCKETS_PER_IP`, `STATS_WRITE_MS`); `MAX_MSG_RATE` is removed (simple-code §1: the old thing goes with the change), `npm run docs:numbers`. → test: `tests/modules.spec.js` / the numbers check.
16. **The review's tests now assert the fixed behaviour.** The "KNOWN LIMIT" tests of `abuse.test.mjs` for R4 (a level that never ends), R1 (IPv6 /64) and the floods of `fuzz.test.mjs` are updated; the other KNOWN LIMIT tests (R5: held slots, a removed kid without his token; R6: the forged entitlement) stay as they are. → test: `npm run test:online` green.
17. **Capacity doc.** `docs/server-capacity.md` gets the new per-address budget arithmetic (what one address can cost per day now) and the Free-vs-Paid note; `docs/server-privacy.md`: the idle-level end (a room does not live past its players). → check: doc diff in the review.

## Implementation steps
1. Failing tests for AC 1, 2, 5, 6, 7, 8, 9, 10, 12 (Node, against `wrangler dev` where the Durable Objects matter; the fake-env ones for AC 12).
2. Room: `lastInputAt`, the idle and cap rules, the alarm in `play`; the token bucket in `limits.js` (replaces `MessageRate`).
3. Worker: `try/catch` around stub calls, the `Content-Length` rule, the /64 key, the socket cap in the Limiter, the Stats batching and the no-row rule; `wrangler.toml` staging.
4. Client: `fail("busy")`, the card text, the four languages.
5. Docs, CHANGELOG, `npm run precache`, `npm run docs:numbers`. The server changes, so the release train deploys it (staging → smoke → production → smoke).
6. After the merge Andrei puts the staging `METRICS_KEY` (one command) and, before the Play release, does his billing steps (`docs/process/release-gate.md`).

## Numbers and texts
| CFG / I18N key | value | en | es | pt | ru |
|---|---|---|---|---|---|
| `CFG.ONLINE.PLAY_IDLE_TTL` | 120 (s) | | | | |
| `CFG.ONLINE.PLAY_MAX` | 1800 (s) | | | | |
| `CFG.ONLINE.INPUT_RATE` / `INPUT_BURST` | 40 / s, 120 | | | | |
| `CFG.ONLINE.MSG_RATE` / `MSG_BURST` | 10 / s, 20 | | | | |
| `CFG.ONLINE.SOCKETS_PER_IP` | 10 | | | | |
| `CFG.ONLINE.STATS_WRITE_MS` | 5000 | | | | |
| `onlineErr.busy` | | Online is resting. Please try again later. | El modo online está descansando. Probá de nuevo más tarde. | O modo online está descansando. Tente de novo mais tarde. | Онлайн отдыхает. Попробуй ещё раз позже. |

## Docs to update
`docs/architecture.md` "Online rooms" (the idle and cap rules, the bucket, the socket cap, busy), `docs/server-capacity.md`, `docs/server-privacy.md`, `docs/release.md` (the staging secret), `docs/game-design.md` "Онлайн" if it names a level's length; `CHANGELOG.md`: "Online rooms close levels nobody is playing, and the game says 'online is resting' when the server is busy."
