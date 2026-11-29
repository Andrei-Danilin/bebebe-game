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
  **3.7 room-hours a day** (about 22 ten-minute games of five kids); duration (28.9 room-hours a day) is not the limit. **Workers Paid costs about $9.7 per 1,000 room-hours** beyond what the $5 includes.
- **Switch to Workers Paid** when usage is above 70 % of a free daily limit (70,000 requests or 9,100 GB-s) on 3 days.
- A load test spends the same account-wide daily budget as the kids (see "Free plan"): **the six runs of the table below together used about half of a day** (about 49,000 billed requests); a 5-minute test of 50 × 5 would use 112,000 requests
  and stop every Durable Object of the account until 00:00 UTC.

## How it was measured

`npm run load -- --url wss://bebebe-online-staging.bebebe-atrapar.workers.dev/ws --rooms 50 --players 5 --minutes 1 --workers 10` (`scripts/load.js`, tested in `tests/online/load.test.mjs`;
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

`TODO(orchestrator)`: run `scripts/cf-usage.js` for these windows and paste its output here (the runs above, UTC):

```
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-usage.js --since 2026-11-29T13:55:00Z --until 2026-11-29T15:01:00Z --script bebebe-online-staging
CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-usage.js --since 2026-11-29T14:59:50Z --until 2026-11-29T15:00:35Z --script bebebe-online-staging     # run F's play window only
```

| What | Window (UTC) | Durable Object requests | Incoming WebSocket messages | Billed requests (requests + messages / 20) | Duration (GB-s) | Workers requests |
|---|---|---|---|---|---|---|
| All six runs | 13:55 → 15:01 | `TODO(orchestrator)` | `TODO(orchestrator)` | `TODO(orchestrator)` (the script's estimate for the six runs: about 49,000 from the play windows plus about 2,000 for the lobbies) | `TODO(orchestrator)` | `TODO(orchestrator)` |
| Run F's play window | 14:59:50 → 15:00:35 | `TODO(orchestrator)` | `TODO(orchestrator)` | `TODO(orchestrator)` (the script says 11,327) | `TODO(orchestrator)` | `TODO(orchestrator)` |

`TODO(orchestrator)`: say whether the dashboard's figures agree with the 20:1 estimate (the script's `billedRequestsEstimate` counts the kids' messages, not the pings of the lobby or Limiter and Stats calls),
and what share of the Free daily limits (100,000 requests, 13,000 GB-s) 2026-11-29 used in total.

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
| Duration | 450 GB-s (128 MB × 3,600 s) | 450 | 450 |
| Room-hours a day on Free by requests (100,000) | **3.7** | 9.2 | 18.4 |
| Room-hours a day on Free by duration (13,000 GB-s) | 28.9 | 28.9 | 28.9 |

**Requests are the limit, not duration: about 3.7 room-hours a day of five kids — about 22 ten-minute games — then every Durable Object of the account fails until midnight UTC**, kids' rooms included.
A lobby costs almost nothing (the Room hibernates; five kids' pings are about 225 requests an hour). Measured here: 250 kids sent 20 to 27 messages a second each (the fake kids' timers slipped under load);
the game's 30 is the figure to plan with.

**A load test is a day of kids:** the runs above (about 49,000 billed requests from the play windows, more with the lobbies) used about half of the day's 100,000. Run load tests on Workers Paid, or keep them
under 20,000 requests (50 rooms × 5 kids for 15 seconds is 5,600), or at the end of the UTC day.

## Cost on Workers Paid

Prices (checked 2026-11-29): **$5 a month** per account, including **1 million requests** (then $0.15 per million) and **400,000 GB-s** (then $12.50 per million GB-s) of Durable Objects, plus SQLite rows
(25 billion read, 50 million written, a room writes a handful) and 5 GB of storage. Rounded up to the billing unit.

Per **1,000 room-hours of five kids**: 27.2 million requests × $0.15 = $4.08, and 450,000 GB-s × $12.50 per million = $5.63 — **about $9.7**, of which the plan's included usage covers the first 36 room-hours of
requests and 889 of duration each month. As a month's bill (the $5 included):

| Room-hours a month (five kids) | Requests | GB-s | Bill |
|---|---|---|---|
| 100 | 2.7 M | 45,000 | $5.26 |
| 1,000 | 27.2 M | 450,000 | **$9.56** |
| 10,000 | 272 M | 4.5 M | $96.94 |

With two kids a room, requests fall to 10,890 an hour and a 1,000-room-hour month costs about $7.3; duration does not depend on the kids. A spending limit can be set in the dashboard.

## When to switch

**Switch to Workers Paid when any daily figure — requests or GB-s — is above 70 % of the Free limit (70,000 requests, 9,100 GB-s) on 3 days.** At 27,225 requests an hour that is about 2.6 room-hours of five kids a
day. Check it from the dashboard (Workers & Pages → Durable Objects → Metrics) or with `scripts/cf-usage.js --since <00:00 UTC> --until <now> --script bebebe-online`. The cost of waiting is real:
at 100 % the rooms fail for the rest of the UTC day. Until then the switch costs $5 a month for 1 million requests and 400,000 GB-s.

## Sources (read 2026-11-29)

- Durable Objects pricing — https://developers.cloudflare.com/durable-objects/platform/pricing/ (page modified 2026-11-13): Free and Paid allowances and prices, the 20:1 incoming-message ratio, 128 MB billing.
- Durable Objects limits — https://developers.cloudflare.com/durable-objects/platform/limits/: about 1,000 requests a second per object; the page does not state the Free daily limits (they are on the pricing page).
- Durable Objects GraphQL analytics — https://developers.cloudflare.com/durable-objects/observability/graphql-analytics/: the datasets `scripts/cf-usage.js` reads; the page recommends introspection for the fields, which is why the script has `--introspect`.
- Workers GraphQL analytics query — https://developers.cloudflare.com/analytics/graphql-api/tutorials/querying-workers-metrics/.
