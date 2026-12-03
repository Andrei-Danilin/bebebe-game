# Online server: what it keeps (SPEC-014 AC 5, RR-57)

What the BeBeBe Atrapar online server (`online/`, Cloudflare Workers + Durable Objects) knows, where it runs, how long it keeps it, and who processes it. Written from
the code; the tests that check each claim are named. When the server changes what it keeps, this file changes in the same spec.

## In one paragraph

A room is a few kids' choices (a picked name made of two numbers, an outfit with up to two accessory ids, some counts, which hidden stickers a kid already has) kept for as long as the room lives, at most 15 minutes after the last action.
The server never receives a typed name, a save file, an account or a device id, never writes an IP address anywhere, and logs only event names and numbers.
There is no analytics and no third-party script in the game. Cloudflare runs it and processes the connections.

## What the client sends

The `hello` carries the protocol version, the game's version and platform (`web`, `ios`, `android`), the core build (a hash of the game rules), and the kid's entitlement
claim (`free` or `full`), plus the session token when he comes back. After it: a **picked** name (two indices into the game's own word lists, `setName`), the outfit
(four indices and up to two accessory ids from the game's fixed lists, SPEC-078), the gear counts (kisses, kits, glove charges, upgrade levels), his own stick and button presses while a level is played, the ids of the hidden stickers his device already has (SPEC-076, the hello's optional `finds`: so the room does not hide a sticker he owns; a list of at most 36 fixed ids, nothing else from his save), and — from the room's owner — the compact
map of what he may play and the choices of level, share and lock. A name a child types on his device is **never sent** (`tests/online/ops.test.mjs`: a name where the
picked indices belong is a refused message and appears in no log). The save, the progress code and the wardrobe stay on the device; the two things the room learns from the save are that list of sticker ids and the accessory a kid wears (SPEC-078: one id of a fixed list of eight per slot, only the worn one, never the list of what he owns; an accessory is earned from an album page or from 4, 8 or 12 secrets, so the room can see that he has completed that page or found that many).

## What the server keeps

| Where | What | How long |
|---|---|---|
| **Room** Durable Object (one per room code), storage | The lobby: the code, who owns the room, per kid: picked name (two numbers), outfit (four indices and up to two accessory ids), gear counts, entitlement claim, **the ids of the stickers he owns and the one he just picked up until his device says it has it** (SPEC-076; a list of fixed sticker ids, at most 36), join order and join time, the **SHA-256 of his random session token** (never the token), a "waiting for him" time after a drop; the owner's compact map, the chosen level, the lock flag, the share of the level's coins for friends, a counter, up to 200 hashes of kids the owner removed, the hash of the creator's one-time key | until the room closes: 2 minutes after the last kid left, 15 minutes after the last action in the lobby; storage and alarm are then deleted (`closeRoom`), and the code is free again |
| Room, storage | **Held results**: a level's coins, hugs and stars for a kid who was away when it ended, keyed by the hash of his token (SPEC-046 AC 6) | until he comes back with his token (then it is sent and deleted), or his slot is freed (he leaves, his 60 s run out, he is removed), or the room closes |
| Room, memory only | The level being played (the core game, the kids' queued inputs), the sockets | until the level ends; a restart of the Room ends it. Nothing of a level is stored |
| **Limiter** Durable Object (one per salted daily hash of an IP network: an IPv6 address by its /64) | Two counters in memory (rooms made, joins tried in the last minute); **SPEC-072: a lease per room the address has in play, in storage** — a salted daily hash of the address (the object's name), the hash of the room's name (its Durable Object id) and an expiry; nothing else | the counters a minute, an evicted object starts them at zero. A lease is deleted when its room closes or fails to be created, and expires on its own `LEASE_S` (30 min) after the last renewal; the object's own alarm (set just after the last lease runs out) forgets the expired leases and **deletes the object's rows** when none is left, so nothing of an address stays after its last room plus 30 min. The IP is never stored: the object is *named* by `SHA-256(IP_SALT \| UTC day \| network)`, so the same address gets a new name every day |
| **Stats** Durable Object, storage | Counts only: how many kids each live room has (the room is known by the hash that is its Durable Object id, not by its code), and today's (UTC) number of rooms created, slow steps, protocol errors, refused joins | the room's entry goes when it closes; the day's counts when the day changes. Read by `GET /metrics` (staging and production: only with the secret `METRICS_KEY` header; open only on a local `npm run online:dev`) |
| Logs | Event names and numbers (`room_created`, `player_joined` with a slot number, `level_end` with counts, `rate_limited_joins`, …) | **Production: Workers Logs are off.** Staging: on, without per-request invocation logs (the request address contains the room code). `wrangler tail` shows the same lines |

The session token a kid gets in `welcome` lives in his browser's memory for the session and in the open socket; it is not written to his device. The server can recognise a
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
- The site (`https://play.bebebe-atrapar.workers.dev/`) is static files. It sets no cookie. The save stays in the browser's own storage.

## Retention in short

| Data | Kept for |
|---|---|
| A room's lobby | until the room closes (≤ 2 min empty, ≤ 15 min idle), then deleted. **SPEC-072: with it the Room keeps the creator's salted address hash** (the same daily hash that names his Limiter, nothing more) so it can renew and release its lease; it goes with the room. A level nobody plays (no change of any kid's input for 2 min) ends without a result; nothing is kept of it. A kid's choices in the lobby (look, name, level, lock) are written at most once every 10 s, so the Room's rows lag them by that much |
| A held result | until the kid returns or his slot is freed or the room closes |
| Limiter counters | one minute, memory only |
| Limiter leases (SPEC-072) | until the room closes, at most 30 min after its last renewal, then the Limiter's alarm deletes them and its rows; salted address hash + room-name hash + expiry |
| Stats counts | today (UTC), plus a count of live rooms; written to storage at most once a minute |
| Logs | none in production; staging: Cloudflare's Workers Logs retention for event names and numbers only |
| Backups | none |

## Secrets

`IP_SALT` (per environment) keys the daily address hash; `METRICS_KEY` (production) opens `/metrics`. Both are Cloudflare secrets (`wrangler secret put … --env <name>`),
never in the repository. The deploy token lives only in the repository's secrets (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`).

## Text for the future privacy policy (D-13)

*Draft in plain English; the Spanish, Portuguese and Russian versions follow it when the policy is written. Change "we" to the publisher's name there.*

> **Playing together online**
> You can play with friends in a room. To make that work, our server keeps, for the time of the room only, the choices you make in it: the name you picked from the lists in the game
> (we never ask for a name you type), your outfit (including a funny accessory you wear; the room can tell from it that you completed a page of the album or found 4, 8 or 12 secrets), the items you bring to the level, which level you are playing, and which of the game's hidden stickers you already have (so the room does not hide one you own again). The room is deleted when everybody has left or after
> 15 minutes without activity. If you lose your connection for a short time, a random code kept only for your visit lets you come back to your place; the server keeps a scrambled
> version of it, not the code itself.
>
> **What we do not collect**
> We do not ask for your name, e-mail, location or any account. We do not store your internet address and we do not write it in any log. We do not use cookies, advertising or analytics,
> and the game shows no third-party content. Your progress, coins, stars and clothes stay on your own device; they are not sent to the server. The only parts of your progress the room sees are which hidden stickers you already have and which accessory you wear (a worn accessory shows that you completed an album page or found 4, 8 or 12 secrets; the room never sees the list of what you own), and it keeps that only while the room is open.
>
> **Who runs it**
> The online server and this website run on Cloudflare, which acts for us as a service provider. Cloudflare sees the connections that reach its network in order to deliver and
> protect the service; we do not receive that information. A room runs in the Cloudflare location nearest to the person who made it.
>
> **Game updates in the Android app**
> The app checks our server for game updates. It sends nothing that identifies you or your child. (The download carries what any app download carries, such as the app's name and the Android version.)
>
> **Counts**
> To keep the service healthy we count, without any personal information, how many rooms and players are online, how many rooms were made today, and how many times a connection was
> turned away or sent something the game could not read.
>
> **Children**
> The game is made for children and for families to play together. Grown-ups decide what is stored on the device (the progress code, the copies and "Erase all data" are on the
> grown-ups' page), and nothing a child types is sent to the server.
