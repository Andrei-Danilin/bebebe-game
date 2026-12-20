# Online server: what it keeps (SPEC-014 AC 5, RR-57)

What the BeBeBe Atrapar online server (`online/`, Cloudflare Workers + Durable Objects) knows, where it runs, how long it keeps it, and who processes it. Written from
the code; the tests that check each claim are named. When the server changes what it keeps, this file changes in the same spec.

## In one paragraph

A room is a few kids' choices (a picked name made of two numbers, an outfit with up to two accessory ids, some counts, which hidden stickers a kid already has, and from the owner the map of the levels opened and won with their stars) kept for as long as the room lives, at most 15 minutes after the last action.
The server never receives a typed name, a save file, an account or a device id, never writes an IP address anywhere, and logs only event names and numbers.
There is no analytics and no third-party script in the game. Cloudflare runs it and processes the connections.

## What the client sends

The `hello` carries the protocol version, the game's version and platform (the client always says `web` today, the Android app included; the wire has `web`, `ios`, `android`), the core build (a hash of the game rules), and the kid's entitlement
claim (`free` or `full`), plus the session token when he comes back. After it: a **picked** name (two indices into the game's own word lists, `setName`), the outfit
(four indices and up to two accessory ids from the game's fixed lists, SPEC-078), the gear counts (kisses, kits, glove charges, upgrade levels), his own stick and button presses while a level is played, the ids of the hidden stickers his device already has (SPEC-076, the hello's optional `finds`: so the room does not hide a sticker he owns; a list of at most 36 fixed ids, nothing else from his save), and — from the room's owner — the compact
map of progress (`setProgress`, `mapOfProgress`: per world the levels unlocked, a bitmask of the levels won and the stars of each, sent again after every result, so that every kid sees the same map) and the choices of level, share and lock. A name a child types on his device is **never sent** (`tests/online/ops.test.mjs`: a name where the
picked indices belong is a refused message and appears in no log). The save, the progress code and the wardrobe stay on the device; what the room learns from the save is that list of sticker ids, the gear counts and upgrade levels of every kid, the owner's map of levels opened and won with their stars, and the accessory a kid wears (SPEC-078: one id of a fixed list of eight per slot, only the worn one, never the list of what he owns; an accessory is earned from an album page or from 4, 8 or 12 secrets, so the room can see that he has completed that page or found that many).

## What the server keeps

| Where | What | How long |
|---|---|---|
| **Room** Durable Object (one per room code), storage | The lobby: the code, who owns the room, per kid: picked name (two numbers), outfit (four indices and up to two accessory ids), gear counts, entitlement claim, **the ids of the stickers he owns and the one he just picked up until his device says it has it** (SPEC-076; a list of fixed sticker ids, at most 36), join order and join time, the **SHA-256 of his random session token** (never the token), a "waiting for him" time after a drop; the owner's compact map, the chosen level, the lock flag, the share of the level's coins for friends, a counter, up to 200 hashes of kids the owner removed, the hash of the creator's one-time key | until the room closes: 2 minutes after the last kid left, 15 minutes after the last action in the lobby; storage and alarm are then deleted (`closeRoom`), and the code is free again |
| Room, storage | **Held results**: a level's coins, hugs and stars of each kid until he has acknowledged his result (SPEC-046 AC 6, SPEC-113: also for a kid who was there), keyed by the hash of his token | for every kid, at most `HELD_MAX` (3) of them, until he acknowledges it (`resultAck`), or his slot is freed (he leaves, his 60 s run out, he is removed), or the room closes; a kid who rejoins gets the unacknowledged ones again |
| Room, memory only | The level being played (the core game, the kids' queued inputs), the sockets | until the level ends; a restart of the Room ends it. Nothing of a level is stored |
| **Limiter** Durable Object (one per salted daily hash of an IP network: an IPv6 address by its /64) | Two counters (rooms made, joins tried in the last minute) in memory, **SPEC-113: written down at checkpoints in storage** (the millisecond times of the accepted hits of the last minute, nothing else); **SPEC-072: a lease per room the address has in play, in storage** — a salted daily hash of the address (the object's name), the hash of the room's name (its Durable Object id) and an expiry; nothing else | the counters a minute (an evicted object reads the written-down minute back). A lease is deleted when its room closes or fails to be created, and expires on its own `LEASE_S` (30 min) after the last renewal; the object's own alarm (set just after the last lease runs out) forgets the expired leases and **deletes the object's rows** when none is left, so nothing of an address stays after its last room plus 30 min. The IP is never stored: the object is *named* by `SHA-256(IP_SALT \| UTC day \| network)`, so the same address gets a new name every day |
| **Stats** Durable Object, storage | Counts only: how many kids each live room has (the room is known by the hash that is its Durable Object id, not by its code), and today's (UTC) number of rooms created, slow steps, protocol errors, refused joins | the room's entry goes when it closes; the day's counts when the day changes. Read by `GET /metrics` (staging and production: only with the secret `METRICS_KEY` header; open only on a local `npm run online:dev`) |
| Logs | Event names and numbers (`room_created`, `player_joined` with a slot number, `level_end` with counts, `rate_limited_joins`, …) | **Production: Workers Logs are off.** Staging: on, without per-request invocation logs (the request address contains the room code). `wrangler tail` shows the same lines |

The session token a kid gets in `welcome` lives in his browser's memory for the session; it is not written to his device, and the server keeps only its SHA-256. The server can recognise a
returning kid after a deploy or a short drop only by comparing the hash. It is a random value per session, not an identifier of a person or a device.

**Never kept, never logged:** an IP address, a typed name, a room code in a log line, a session token or its raw value, the owner's key, a save, an email, an account, a
location, a cookie. `tests/online/ops.test.mjs` plays a room (create, join, names, rejoin with the token, leave), then reads everything the Worker printed and fails if the code,
a token, the owner key, a picked-name word, a typed name or the client address is in it; it also checks that every Worker log line is `{ ev, numbers }` and nothing else.
`tests/online/server.test.mjs` ("log spy") does the same for the limits. The game itself loads no third-party script and talks to no host but its own and the online server
(`tests/offline.spec.js`: the shipped files name no other host, and the request audit blocks every other host while the game is played).

**What the server says about itself:** `GET /health` returns the protocol, the core fingerprint and the commit the server was deployed from — no data of any room or kid.

## The Android app's game updates (SPEC-061)

The installed Android app asks our site (`https://atrapar.bebebegames.com/app/`, static files of the site Worker, the same host as the game) whether there is a newer game version, and downloads it when there is. This is the site, not the online server: no room, Durable Object or counter is involved, and nothing is written to a log by us.

- **What the app sends:** a plain `GET` of `app-update.json` (the WebView's default User-Agent) and, for a newer version, a `GET` of the zip made by the update plugin (the plugin's own User-Agent: the app id and the Android version). No account, no name, no save, no query string, no cookie, no device or install id, no header of ours.
- **What we do not say:** "nothing about your device". The two User-Agent lines above are what any download from the app carries, and Cloudflare, like any network provider, sees the connection (address, size, time) as under "Where it runs". We do not receive or store those.
- **The plugin's on-device id.** The update plugin makes a random id for itself on the phone. It is never sent (the plugin's statistics and cloud addresses are empty in `capacitor.config.json`, its logging is off), it is not in Auto Backup and "Erase all data" does not touch it.
- The only thing the app keeps for this is a number on the device (`native-update-issued`, the signing time of the newest accepted update; no personal data).

## Where it runs, and who processes it

- **Cloudflare, Inc.** runs everything (Workers, Durable Objects, static hosting of the site) as our **processor**. We use the standard Cloudflare terms and its data processing
  addendum; no other processor or sub-processor is added by us. The account holder is Andrei Danilin.
- A room's Durable Object runs in the Cloudflare data centre nearest to the request that created it (Cloudflare decides; there is no choice of country and no guarantee of one).
  A kid in another region connects to that location.
- Cloudflare, like any network provider, sees the connections that reach it (addresses, request sizes and times) to deliver them and protect the service. We do not receive,
  store or log those addresses; the Worker reads the address only to name the Limiter object above, and discards it.
- The site (`https://atrapar.bebebegames.com/`, SPEC-073) is static files. It sets no cookie. The save stays in the browser's own storage.

## Retention in short

| Data | Kept for |
|---|---|
| A room's lobby | until the room closes (≤ 2 min empty, ≤ 15 min idle), then deleted. **SPEC-072: with it the Room keeps the creator's salted address hash** (the same daily hash that names his Limiter, nothing more) so it can renew and release its lease; it goes with the room. A level nobody plays (no change of any kid's input for 2 min) ends without a result; nothing is kept of it. A kid's choices in the lobby (look, name, level, lock) are written at most once every 10 s, so the Room's rows lag them by that much |
| A held result | until the kid returns or his slot is freed or the room closes |
| Limiter counters | one minute (memory, and storage at checkpoints; the object's alarm deletes the rows a minute after the last hit) |
| Limiter leases (SPEC-072) | until the room closes, at most 30 min after its last renewal, then the Limiter's alarm deletes them and its rows; salted address hash + room-name hash + expiry |
| Stats counts | today (UTC), plus a count of live rooms; written to storage at most once a minute |
| Logs | none in production; staging: Cloudflare's Workers Logs retention for event names and numbers only |
| Backups | none |

## Secrets

`IP_SALT` (per environment) keys the daily address hash; `METRICS_KEY` (production) opens `/metrics`. Both are Cloudflare secrets (`wrangler secret put … --env <name>`),
never in the repository. The deploy token lives only in the repository's secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).

## The privacy policy (SPEC-086)

The text a parent reads is `privacyText` of `src/i18n.js` (en, es, pt, ru), filled with the publisher, contact and date of `DEPLOY.PRIVACY` (`src/core/deploy.js`) by `privacyDoc()`. It is the one source: the page `https://atrapar.bebebegames.com/privacy` (`scripts/privacy.js`, written into the site by `npm run site`) and the Privacy card of the grown-ups screen show it, and every paragraph (`<section id>.<n>`) has a row in the facts table of `docs/store/play-console.md` that names the code or the test that makes it true (`tests/core/privacy.test.mjs` checks the rows). This file is the detail behind it: **when the server changes what it keeps or logs, change this file, `privacyText` and `DEPLOY.PRIVACY.DATE` in the same spec.**

What the text says about names, so no copy drifts back to the old draft: the game has a name field, and a name a child **types** stays on his device (it is in the save, and so in the Android backup into the family's own Google account, and in the `#move=` fragment of the one-time move from the old address — a fragment no browser sends to a server); the server never receives it. Online a kid is shown under a **picked** name (two list indices).
