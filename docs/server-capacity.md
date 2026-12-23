# Online server: load test, capacity and cost (SPEC-014 AC 7)

How many rooms the online server (`online/`, Cloudflare Durable Objects) carries, what the load test showed, how many room-hours a day the **Free** plan allows, what a room-hour costs on
**Workers Paid**, and when to switch. Measured on 2026-11-29 against staging (`bebebe-online-staging`), from one laptop (Argentina) over home internet.

## Summary

- **50 rooms of 5 kids (250 kids) were made and played at once.** With a generator that could keep up (runs E and F below) the Room kept its clock at **60 game steps a second** (p5 60.0, min 59.9),
  sent **19.8 snapshots a second to every kid** (nominal 20) and **missed none** (no gap in the tick numbering), lost no connection, and `GET /metrics` counted **0 slow steps** (late timer calls),
  0 protocol errors and 0 refused joins. Ping p50 337 ms, p95 719 ms from here (the distance to the Cloudflare location, not load: 10 rooms said 328 / 450).
- **Join failures:** run F made 45 of 50 rooms and 221 of 250 kids; the 9 failures are all this laptop's own connection errors (`socket error`, `fetch failed`) during a 14-minute ramp — the server
  refused nobody (`rejectedJoins` 0). The other five runs had none.
- **The generator is the first thing to run out.** One Node process holding 250 sockets (run A) and five holding 50 each (run C) fell behind: their own event loops were late by 170 ms and the pings
  queued for 13 to 46 s, so those two runs measure the laptop, not the server (they read 5.7 and 17.2 snapshots a second and a Room clock of 51.9). They are kept below as the evidence for that.
- **The Free plan is small:** a room of five kids playing costs **27,225 billed requests an hour** (30 messages a second per kid, 20 messages = 1 request). The Free limit of 100,000 requests a day is
  **3.7 room-hours a day** (about 22 ten-minute games of five kids); duration is not the limit (**24 room-hours a day**: measured 532 GB-s per room-hour against 13,000). **Workers Paid costs about
  $10.7 per 1,000 room-hours** beyond what the $5 includes.
- **Switch to Workers Paid** when usage is above 70 % of a free daily limit (70,000 requests or 9,100 GB-s) on 3 days.
- A load test spends the same account-wide daily budget as the kids: **the six runs below used 58,400 billed requests (58 % of a day) and 1,413 GB-s (11 %)**, read from Cloudflare's analytics. A 5-minute test of
  50 × 5 would use 112,000 requests and stop every Durable Object of the account until 00:00 UTC.

## How it was measured

`npm run load -- --url wss://bebebe-online-staging.bebebe-atrapar.workers.dev --rooms 50 --players 5 --minutes 1 --workers 10` (`scripts/load.js`, tested in `tests/online/load.test.mjs`;
the fake kids are those of `scripts/fake-clients.js`: they join, pick a name and a look, the owner starts the level, then each sends the stick and a 💋 now and then, 30 messages a second, like the game).

1. Every room is made and filled one after the other. **A real server limits one address to 5 rooms and 20 joins a minute** (`CFG.ONLINE.ROOMS_PER_IP_MIN`, `JOINS_PER_IP_MIN`), so one machine can
   bring in 4 rooms of 5 kids a minute: **the ramp takes 14 minutes for 50 rooms** (16.5 s a room; `--workers N` shares the same pace between N processes).
2. All owners start their level together; only the **play window** is measured.
3. Measures: **Room step rate** — the game ticks it played between a kid's first and last snapshot, per second (60 = `CFG.STEP`); **snapshot gap** at each kid (nominal 50 ms); **missed snapshots**
   (jumps in the tick numbering); **ping** p50 / p95; connections lost; **generator health** (its event-loop delay); and the server's own counts from `/metrics` (staging's is open).

A Worker cannot measure its own step time (the clock only moves between events, so `performance.now()` inside a step reads 0). What shows a slow Room is its **clock**: a Room that cannot finish its
steps in time plays fewer than 60 a second, and the Room's late timer calls are counted as `slowSteps`. "Step p95" in the spec is therefore reported as the step rate p5 (the slowest 5 % of kids) and `slowSteps`.
The snapshot gap p95 of about 212 ms is **delivery, not the Room**: p50 is 0 to 12 ms (snapshots arrive in bursts of four) and it reads 211 to 218 ms at 10, 25 and 45 rooms alike.

## Results

Times are UTC, 2026-11-29. The JSON of each run is in `reports/`. "Play" is the measured window; the ramp is the 14 minutes before it (JSON files: `load-staging-50rooms-1proc.json` (A), `load-staging-50rooms-5proc.json` (C), `load-staging-10rooms-2proc.json` (D), `load-staging-25rooms-5proc.json` (E), `load-staging-50rooms-10proc.json` (F); B's JSON was overwritten by D, its numbers are the table's).

| Run | Ramp start → play window | Rooms made / kids | Generator | Room step rate p5 / p50 | Snapshots per kid per second (nominal 20) | Gap p95 | Missed | Ping p50 / p95 | Slow steps | Incoming messages | Billed requests (estimate) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| A: 50 rooms, 1 process, 60 s | 13:55:53 → 14:09:32–14:10:33 | 50 / 250 | **limited** (one process, 250 sockets) | (not measured by the first version of the script) | 5.7 | 378 ms | 0 | 16,579 / 45,884 ms | n/a (`/metrics` timed out) | 215,154 | 11,008 |
| B: 10 rooms, 1 process, 30 s | 14:12:13 → 14:14:51–14:15:22 | 10 / 50 | ok | (not measured by the first version of the script) | 19.9 | 214 ms | 0 | 314 / 404 ms | n/a | 41,443 | 2,122 |
| C: 50 rooms, 5 processes, 60 s | 14:19:00 → 14:32:36–14:33:36 | 50 / 250 | **limited** (50 sockets per process, p99 171 ms) | 51.8 / 51.9 | 17.2 | 218 ms | 0 | 367 / 13,035 ms | n/a (`/metrics` timed out) | 306,900 | 15,595 |
| D: 10 rooms, 2 processes, 40 s | 14:34:23 → 14:37:01–14:37:41 | 10 / 50 | ok | 59.6 / 59.7 | 19.7 | 212 ms | 0 | 328 / 450 ms | 0 | 50,205 | 2,560 |
| E: 25 rooms, 5 processes, 40 s | 14:37:44 → 14:44:56–14:45:36 | 25 / 125 | ok (p99 25 ms) | 60.1 / 60.2 | 19.8 | 214 ms | 0 | 315 / 406 ms | 0 | 135,626 | 6,906 |
| **F: 50 rooms, 10 processes, 40 s** | **14:46:09 → 14:59:52–15:00:32** | **45 / 221** (9 join failures: this laptop's connection) | ok (p99 57 ms) | **60.0 / 60.2** | **19.8** | 211 ms | **0** | **337 / 719 ms** | **0** | 222,113 | 11,327 |

Runs A and C are not evidence about the server: their generators were the bottleneck (the pings queued for 13 to 46 s; a clock measured through a queue that grows reads slow). The first version of the script did
not measure the Room's step rate; it was added after A and B (D to F carry it). Kept: A and B show the same server that D to F show, with the first version's numbers.
All runs: 0 protocol errors, 0 refused joins counted by the server, 0 connections lost during play.

### What was not found

The load did not find the server's limit: 45 rooms playing at once, all in one Cloudflare location (the rooms were made from one machine, so they are all near it), cost the Rooms nothing measurable. Each Room
handles 150 incoming messages a second against the soft limit of 1,000 requests a second for one object. The limit that counts is the **plan's daily budget**, below.

## Cloudflare usage of the load test

Read with `scripts/cf-usage.js` (the Cloudflare GraphQL analytics; staging's script `bebebe-online-staging`; the numbers are the dashboard's):

```
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-usage.js --since 2026-11-29T13:55:00Z --until 2026-11-29T15:01:00Z --script bebebe-online-staging
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-usage.js --since 2026-11-29T14:59:50Z --until 2026-11-29T15:00:35Z --script bebebe-online-staging     # run F's play window only
```

| What | All six runs, 13:55 → 15:01 | Run F's play window, 14:59:50 → 15:00:35 | Production, whole of 2026-11-29 |
|---|---|---|---|
| Durable Object requests (`durableObjectsInvocationsAdaptiveGroups`, by script) | **1,149,198** | **222,835** | 393 |
| of which my count of the kids' messages | 971,441 in play + 176,811 in the lobbies and setup + 946 connections ≈ 1,149,198 | 222,113 + 722 | n/a |
| Billed requests (messages ÷ 20, connections 1 each) | **≈ 58,400** (57,413 + 946) | ≈ 11,400 | ≈ 393 |
| Duration, GB-s (`durableObjectsPeriodicGroups`: the whole account, not by script) | **1,412.7** (active time 11,037 s × 0.128 GB) | 88.9 (active time 695 s) | 1,417 (the account: the same figure, production used almost nothing) |
| CPU time of the objects | 299 s | 19.5 s | 300 s (account) |
| Outgoing WebSocket messages (free) | 1,184,348 | 70,126 | 1,185,420 (account) |
| Exceeded CPU / memory / fatal errors | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 / 0 |
| Workers requests (`workersInvocationsAdaptive`: the HTTP `/rooms`, `/health`, `/metrics`) | 1,299 (0 errors; CPU p50 1.0 ms, p99 2.0 ms) | 2 | 6 |

**How it was read.**
- **`requests` of the Durable Object dataset is raw: every incoming WebSocket message and every connection is one.** The six runs sent 971,441 messages in play (the script's own count), plus 176,811 pings and
  setup messages in the lobbies (the generator pings every 2 s; the game's client every 4 s), plus 946 connections: 1,149,198 — the dataset's figure to the unit of the lobby traffic (run F alone: 222,113 + 722
  against 222,835). It is **not** divided by 20; the 20:1 ratio of the pricing page is applied when billing, so **billed requests ≈ (requests − connections) ÷ 20 + connections ≈ 58,400**, which is 58 % of the Free
  day. That the limit counts the billed figure is confirmed by the day itself: the raw count was 1.15 million and no operation failed.
- **`inboundWebsocketMsgCount` read 0, and that is documented, not a fault:** Cloudflare puts "incoming messages on hibernating connections" in the invocations dataset, and the Rooms use the hibernation API.
  The script therefore divides the invocations' `requests` by 20 when the periodic count is 0 (`durableObjectBilledRequests`) and says so (`billedReading`).
- **The periodic dataset has no script name:** its duration is the whole account's (production's 1,417 GB-s is the same figure as staging's window: production ran nothing). It was 1,417 GB-s by the end of the day,
  11 % of the 13,000.
- **Duration is active time × 0.128 GB** (694.7 s × 0.128 = 88.9, to the digit): a Room is billed for 128 MB read as 0.128 GB. A lobby's Room hibernates and costs no duration: the active time of all six runs
  (11,037 s) is the play time (9,553 room-seconds) and a tail.

### The room-hour model against the measurements

| | Model (before) | Measured |
|---|---|---|
| Billed requests per room-hour of five kids | 27,225 (30 messages a second per kid) | the generator sent 20 to 27 messages a second per kid (its timers slip under load): 101.7 messages a second a room, 18,300 an hour at 20:1; **the game's client sends 30, so 27,225 stays the figure to plan with** |
| Lobby | 225 requests an hour (the game pings every 4 s) | 4 times that in the test (pings every 2 s): 176,811 messages = 8,800 billed requests, which I had put at 2,000 |
| Duration per room-hour | 450 GB-s (128 MB read as 0.125 GB) | **532 GB-s**: 1,412.7 GB-s for 9,553 room-seconds of play (2.65 room-hours). That is 3,600 × 0.128 = 461 and 15 % more for the Room's active time outside the level (start, result, the tail after the kids leave) |
| Free room-hours a day by duration | 28.9 | **24.4** |

The requests are still the limit: 3.7 room-hours a day against 24.4.

## Capacity on the Free plan

Cloudflare's numbers (checked 2026-11-29, see Sources): **Workers Free** — Durable Objects (SQLite only): **100,000 requests a day, 13,000 GB-s of duration a day**, 5 million rows read and 100,000 rows written a day;
the limits reset at 00:00 UTC and **"further operations of that type will fail with an error"** after that. They are **per account**: staging, production and every load test share them.
Billing: an incoming WebSocket message is 1/20 of a request (**20:1**), a connection is one request, **outgoing messages are free**; duration is charged for the **128 MB** of every object while it is active,
whatever it uses.

A room that is being played, from the game's own traffic (the client sends the stick every 2 steps: **30 messages a second per kid**, plus a ping every 4 s):

| Per room-hour of play | 5 kids | 2 kids | 1 kid |
|---|---|---|---|
| Incoming messages | 544,500 | 217,800 | 108,900 |
| Billed requests (÷ 20) | **27,225** | 10,890 | 5,445 |
| Duration (measured) | 532 GB-s | 532 | 532 |
| Room-hours a day on Free by requests (100,000) | **3.7** | 9.2 | 18.4 |
| Room-hours a day on Free by duration (13,000 GB-s) | 24.4 | 24.4 | 24.4 |

**Requests are the limit, not duration: about 3.7 room-hours a day of five kids — about 22 ten-minute games — then every Durable Object of the account fails until midnight UTC**, kids' rooms included.
A lobby costs almost nothing (the Room hibernates: no duration; five kids' pings are about 225 requests an hour). Measured here: 250 kids sent 20 to 27 messages a second each (the fake kids' timers slipped under load);
the game's 30 is the figure to plan with.

**A load test is a day of kids:** the six runs above used **about 58,400 billed requests (58 % of the day's 100,000) and 1,413 GB-s (11 % of 13,000)**, lobbies included. Run load tests on Workers Paid, or keep them
under 20,000 requests (50 rooms × 5 kids for 15 seconds is 5,600, plus the lobbies at 4 s pings), or at the end of the UTC day.

## Cost on Workers Paid

Prices (checked 2026-11-29): **$5 a month** per account, including **1 million requests** (then $0.15 per million) and **400,000 GB-s** (then $12.50 per million GB-s) of Durable Objects, plus SQLite rows
(25 billion read, 50 million written, a room writes a handful) and 5 GB of storage. Rounded up to the billing unit.

Per **1,000 room-hours of five kids**: 27.2 million requests × $0.15 = $4.08, and 532,000 GB-s × $12.50 per million = $6.65 — **about $10.7**, of which the plan's included usage covers the first 36 room-hours of
requests and 752 of duration each month. As a month's bill (the $5 included):

| Room-hours a month (five kids) | Requests | GB-s | Bill |
|---|---|---|---|
| 100 | 2.7 M | 53,200 | $5.26 |
| 1,000 | 27.2 M | 532,000 | **$10.58** |
| 10,000 | 272 M | 5.3 M | $107.19 |

With two kids a room, requests fall to 10,890 an hour and a 1,000-room-hour month costs about $8.1; duration does not depend on the kids. A spending limit can be set in the dashboard.

## When to switch

**Switch to Workers Paid when any daily figure — requests or GB-s — is above 70 % of the Free limit (70,000 requests, 9,100 GB-s) on 3 days.** At 27,225 requests an hour that is about 2.6 room-hours of five kids a
day. Check it from the dashboard (Workers & Pages → Durable Objects → Metrics) or with `scripts/cf-usage.js --since <00:00 UTC> --until <now> --script bebebe-online`. The cost of waiting is real:
at 100 % the rooms fail for the rest of the UTC day. (70 % of the duration limit, 9,100 GB-s, is 17 room-hours at the measured 532 GB-s.) Until then the switch costs $5 a month for 1 million requests and 400,000 GB-s.

## The protocol grace and the core

AC 8's gate accepts the previous protocol for 30 days after a bump, **but** the Room also requires the exact `CORE_BUILD` of the game's rules and texts. A change of the core or the texts therefore refuses older clients whatever the protocol, and the grace matters only once the Room can serve the previous core (BACKLOG, packaging spec). Plan app-store releases around that: an app that falls behind cannot play online until it updates. The web updates itself (the "Update now" button).

## Sources (read 2026-11-29)

- Durable Objects pricing — https://developers.cloudflare.com/durable-objects/platform/pricing/ (page modified 2026-11-13): Free and Paid allowances and prices, the 20:1 incoming-message ratio, 128 MB billing.
- Durable Objects limits — https://developers.cloudflare.com/durable-objects/platform/limits/: about 1,000 requests a second per object; the page does not state the Free daily limits (they are on the pricing page).
- Durable Objects GraphQL analytics — https://developers.cloudflare.com/durable-objects/observability/graphql-analytics/: the datasets `scripts/cf-usage.js` reads; the page recommends introspection for the fields, which is why the script has `--introspect`.
- Workers GraphQL analytics query — https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/.

## SPEC-062: the snapshot at 30 a second, the picture drawn 70 ms behind — shipped; measured locally, to be checked on staging

SPEC-062 AC 8 asked whether `CFG.ONLINE.SNAP_HZ` 30 (a snapshot every 2nd step) with `INTERP_MS` 70 keeps the Room's clock and the message sizes. **It does, locally, and it is now the default** (Andrei's decision after the local numbers; before: 20 and 100). Not run on staging (the quota is shared with the live game): **the Room's CPU on Cloudflare at 30 Hz is a post-release check that Andrei makes** — a staging run of the size the spec names (20 rooms × 5 kids, 3 minutes: about 27,000 billed requests, 27 % of a Free day; better on the Paid plan or at the end of the UTC day) and `scripts/cf-usage.js` for the CPU time of the objects, compared with the 19.5 s CPU of run F's play window above (45 rooms, 40 s at 20 Hz). Measured on a computer with `npm run online:dev` (`wrangler dev --local`, one workerd) and `npm run load -- --url ws://localhost:8787 --rooms 5 --players 5 --seconds 60 --spread-ips` (4 rooms of 5 kids got in: the 5th room's 5 joins hit the per-address join limit):

| | 20 a second, 100 ms (before) | 30 a second, 70 ms (now) |
|---|---|---|
| Room step rate p5 / p50 (60 = nominal) | 60 / 60 | 60 / 60 |
| Snapshots per kid per second | 20.0 | 29.9 |
| Missed snapshots | 0 | 0 |
| Snapshot gap p50 / p95 / p99 (nominal 50 / 33 ms) | 48 / 72 / 79 ms | 31 / 52 / 73 ms |
| Snapshot size, mean / largest (`MAX_MSG` 2,048 limits what the Room accepts from a client; a Room's own message has no cap) | 1,240 / 1,613 bytes | 1,247 / 1,645 bytes |
| Sent by the Room to 20 kids in 60 s | 29.8 MB | 44.9 MB (+50 %) |
| Incoming messages in 60 s (billed ÷ 20) | 28,492 | 28,694 |
| Slow steps counted by `/metrics` | 0 | 0 |
| Generator (event-loop p99) | 23 ms | 24 ms |

**The cost per room-hour of five kids, recalculated for 30 Hz:**

| Per room-hour | At 20 Hz (the table above) | At 30 Hz |
|---|---|---|
| Incoming messages (the kids' inputs and pings) | 544,500 | 544,500 |
| **Billed requests** (÷ 20; outgoing messages are free) | **27,225** | **27,225 — unchanged** |
| Duration (128 MB while active) | 532 GB-s | 532 GB-s — unchanged (active time does not depend on the snapshot rate) |
| Messages sent by the Room (free) | 360,000 (5 kids × 20 × 3,600) | 540,000 |
| Bytes sent (about 1.25 KB a snapshot) | about 450 MB | about 674 MB |
| Room CPU for encoding and sending | 100 messages a second | 150 messages a second — not billed by itself on a Durable Object; a slow Room step shows as `slowSteps` (to check on staging) |
| Free room-hours a day by requests (100,000) | 3.7 | 3.7 |
| Workers Paid, per 1,000 room-hours | $10.7 | $10.7 |

So the bill does not change with the snapshot rate: the requests are the kids' inputs, and those are the same 30 messages a second per kid (`rtt` rides on the ping that was already sent; the new `netdebug` message is one message when a grown-up switches the panel). The only things that grow are bytes sent and the Room's CPU. `SNAP_HZ` and `INTERP_MS` stay in `src/core/config.js` (`CORE_BUILD` changes with them, so every client and the Room are replaced together); if the staging check shows slow steps, set them back to 20 and 100.

- **The `q` field** (the network panel): about 12 bytes of a snapshot (SPEC-096: a third number, the input target, +2), only for a kid who asked.
- **The input queue** (same work, SPEC-062 AC 7): in the lag lab (10 s at lag 75, a software-GL test browser) every kid's queue held **7.2 steps (120 ms) for good** after a hitch of the client's at the start; with the adaptive queue it holds **2.4** steps and the starved steps are 0 % (0.8 % with jitter 40). That is a delay on every pickup, hug and push the Room judges, not a cost.

## Reconnects after silence count as joins (SPEC-068)

A client closes a socket that has said nothing for `CFG.ONLINE.LIVE_MS` in a level (three ping periods in the lobby) and opens a new one with its token. To the server that is a join from the same address, so it counts
against `JOINS_PER_IP_MIN` (20 a minute) like any other: the backoff (1, 2, 4 s, lengthened by up to `RECONNECT_JITTER`) and the end of the session after `LIVE_TRIES` silences in a row keep one kid well under it, but several
kids behind one network that goes quiet at once (a school, a home router) add up, and the busy answer `rateLimited` is one more backoff step for them, not the end.

## What the server does about its own cost (SPEC-072)

Andrei decided on 2026-11-30 to stay on Workers Free until the Google Play release. **On Free nothing a Worker can do stops the day's quota from being used up**; SPEC-072 only makes the quota last and makes a used-up day graceful.
What is limited now (all numbers in `CFG.ONLINE`, one place):

- **A level nobody plays ends** after `PLAY_IDLE_TTL` (120 s with no change of any kid's input) and never runs longer than `PLAY_MAX` (1 800 s). Before this one idle room cost about 12 800 GB-s a day, 98 % of the Free day.
- **A level waits for its last kid** (Andrei, 2026-12-23): when the last connected kid drops, the level stands still with its timer alive until a kid is back or `REJOIN_TIME` (60 s) frees the last slot: one `REJOIN_TIME` per drop, inside `PLAY_MAX`. An abandoned level costs about 60 s × 0.128 GB = 7.7 GB-s more (reasoned, not measured).
- **Messages: a token bucket per socket.** Inputs refill 40 a second (burst 120; the game sends 30), everything else 10 a second (burst 20); over the bucket a message is ignored and counted as a debt that drains at a ninth of that rate (a stall's ignored tail is forgiven within seconds, a steady sender above ~1.1 × the rate is closed, and the balance never goes below zero), and a socket is closed only when the debt reaches 3 × the burst. A text whose `type` key is `"input"` and comes first spends the input bucket (`INPUT_PREFIX`, `protocol.js`); the client writes it that way.
- **Rooms in play per address:** at most `ROOMS_OPEN_PER_IP` (6) rooms made by one network (an IPv6 address counts by its /64). The Limiter of the address keeps one lease per room in its **storage** (so an eviction cannot forget the count). The key is salted with the UTC **day**, so across 00:00 UTC one address can hold 6 rooms under yesterday's key and 6 under today's: up to 12 for at most `LEASE_S` (30 min). A code that is live under the same address renews that room's lease and never releases it.
- **Rows written per room** (the Free plan counts every SQL write and every alarm change as a row; a one-key `put` is one, `setAlarm` / `deleteAlarm` is one). **Limiter:** (SPEC-113) the join and room minute windows are one `put` after every `WINDOW_SAVE_EVERY` (4th) counted hit (a room made or a join, counted from the last write, whatever the window holds), and the alarm is set once, when none is. An address that keeps to its 20 joins a minute (one every 3 s, all day) costs 5 `put`s a minute, plus the three rows of the Limiter's own alarm each minute (the lease key's delete, the windows' `put`, the next alarm): about **8 rows a minute, 11 500 a day, 11.5 % of Free's 100 000 rows**; one that stays under costs one `put` per 4 joins. Nine such addresses (nine IPv6 /64 networks are cheap) would use the day's rows of the whole account, as the room creations of SPEC-072 could already; the checkpoint fails open (the join is still counted in memory) but the Rooms' own writes would fail then too. A refused `put` is tried again at the next hit (`tests/online/ops.test.mjs`, "the Limiter's windows"). A `put` of the lease book and an alarm at each of: the room made, each renewal (every `LEASE_RENEW_S` 600 s, and at once when the Room wakes from hibernation or a restart: its renewal time is kept in memory, not in the lobby), and the release: about **eight rows** for a 30-minute level (made, two renewals, release), **four** for a room made and closed at once, plus one when the Limiter's alarm deletes its rows after the last lease. **Room:** a `put` and an alarm at its creation, at every join, leave, remove, start and end of a level, and at the end of each window of kid choices: a kid's look, name, gear, map, level, lock, step and share go through a **write gate** (`WriteGate`, `LOBBY_WRITE_MS` 10 s): the first change after a quiet window is written at once, the rest wait for one write at the end of the window, so a script that changes a choice four times a second makes **at most 1 row per 10 s** (test: 40 changes in 8 s make at most 3 writes), not four a second. A Room that is evicted with choices not yet written (up to 10 s) forgets them (their clients send look, name and gear again at every welcome). **Stats:** its table is two keys and an alarm: at most **3 rows per `STATS_WRITE_MS` (60 s)**, and a restart of Stats loses at most the counts of that window. The Worker sends its refusal counts at most every `COUNTS_SEND_MS` (60 s) per isolate (what an isolate holds when it is recycled is lost).
- **A refusal costs almost nothing.** A wrong Origin, a code that cannot exist, a body that declares more than 256 bytes are refused by the Worker before any Limiter or Room is called (the Worker counts them in its isolate and sends the count to Stats at most once per `COUNTS_SEND_MS`, 60 s, per isolate: one Stats call a minute, not one per refusal); a body with no `Content-Length` is read, stopping at the first chunk past 256 bytes, and refused as `413` when it is longer than 256; a guessed code that has no room wakes one Room object (one storage read) and writes nothing. **To verify on the first staging deploy:** that a browser's `POST /rooms` reaches the Worker with a `Content-Length` (a `fetch` with a string body sets it), and what the edge does with the header over HTTP/2 and HTTP/3; the Worker answers either way (read, then served or `413`).
- **A Durable Object that fails is `busy`** (a 503 with the CORS headers, or a refused socket); the kid reads "online is resting". The Room goes on from memory when a write or an alarm is refused.

**Still true on Free:** a script that drives **one room** (an input change every ~2 minutes, and a new level after each end) keeps it alive and uses the Free day for as long as it likes: the idle end costs it one input per two minutes, the 30-minute cap only a start again, and the six rooms of an address multiply that; a scripted lobby is bounded by the write gate (one row per 10 s), not by the Free day. Many addresses (an attacker with an IPv6 /64 has as many as he likes), one address with a few rooms in play, or a few real families (3.7 room-hours of five kids a day, above) can use up the day, and every room fails until 00:00 UTC. And **when the Worker's own daily request quota is used up, Cloudflare answers before the Worker runs**
(no CORS headers): the page sees a failed request, which the client now tells from "no internet" by asking the site (assets-only, still served). Threat model R15; closed at the release gate by going Paid with the spending limit and the alert (`docs/process/release-gate.md` section 2).

### Verified for this spec (read 2026-12-01)

- **SPEC-113 (S3), the binding again, read 2026-12-20:** the page still lists only 10 s and 60 s periods, counts per Cloudflare location (so an attacker spread over edges multiplies it) and says the counter is approximate and eventually consistent; it recommends a Durable Object for exact limits, and names no Free-plan availability. Not used: the window is persisted in the Limiter's storage instead (see "Limiter" in `docs/architecture/online.md`), free of any plan change.
- **Workers Rate Limiting binding on Free: not confirmed, so not used.** The binding's page (`developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/`) names no plan requirement and no price, the Workers pricing and limits pages do not list it, and a staging deploy that proves it was not made (that needs the account's deploy rights). It is also an approximate, per-location counter. The Limiter stays in front (its join counts live in memory; its leases in storage), and the refusals the Worker can make by itself never reach it. If a staging deploy later shows the binding works on Free, `POST /rooms` and `GET /ws` can check it before the Limiter: a change of its own.
- **A refused Durable Object write: catchable or a reset?** The docs do not say for a spending cap: the spend-management page lists "SQL reads and writes are rejected" and "new `setAlarm()` calls are rejected" and that open WebSocket messages and running requests are not blocked, but not whether the rejection is a thrown error or breaks the object; the storage API page says that when a write that was **not awaited** (`allowUnconfirmed`) fails to reach the disk "the system will reset the Object, discard all outgoing messages", and that a failed `transactionSync` callback is rolled back. A try on staging with a tiny cap was not made (it needs Andrei's billing steps). So the Room is written for both: every `put` and `setAlarm` is inside a `try/catch` (`room_degraded` is logged once, the level goes on from memory and its results are sent from memory, a refused creation is `busy`, a refused share change keeps the old share and answers `busy`), and if the object is reset instead, its sockets drop, the clients reconnect, and the Worker's `busy` answers become "online is resting" at the client. **To be confirmed on staging once the spending cap exists** (release gate).
- **A refused change in the lobby:** every choice is told to everybody at once and goes through the write gate. Only `setShare` is **undone and answered `busy`**, and only when its write was made at once and the platform refused it; any other choice (look, name, gear, map, level, lock, step), and a `setShare` the gate held back, goes on from memory: the refusal is logged once (`room_degraded`).
- **A room whose creation cannot be finished is not made.** If the lobby cannot be stored, or the alarm that ends it cannot be set, `create` deletes what it wrote (best effort) and the Worker answers `503 busy`: a room with no alarm would live until somebody wiped it. A Room that closes deletes its rows first and its alarm after; if the delete is refused it keeps an alarm one minute on and asks again. The Limiter's alarm prunes expired leases and deletes the object's rows when none is left.
