# Online rooms

The online rooms server (`online/`), the wire protocol, online compatibility, snapshots, prediction and lag compensation, rewards per slot and the online client.

Part of the code map: [architecture.md](../architecture.md).

## Online rooms

Kids on separate devices play one level together: friends join the room creator and play through **his** game.

- The server is a Cloudflare Worker with three Durable Objects (`Room`, `Limiter`, `Stats`) in `online/`. It is not part of the site.
  `online/` has its own `package.json`; `wrangler` is its only dev dependency.
- It is deployed by the release train (see [Deployment](deployment.md#deployment)).
  On a developer's computer it runs with `npm run online:dev` (`wrangler dev --local`, port 8787, no account) and in tests.
- The server runs the headless core (`src/core/`, see [Headless core](core-game.md#headless-core)), imported directly and bundled by wrangler.
  `tests/online/core-portable.test.mjs` guards that the core stays free of DOM and Node-only APIs.
- The client draws a "view game" from the Room's snapshots.

### The Worker

Files: `online/src/worker.js` (routes), `limits.js` (codes, Origin check, counters, token buckets, test-variable reader), `protocol.js` (validation), `log.js`, `refuse.js`.

Routes (a table, `ROUTES`):

- `GET /health` → `{ ok, protocol, core, compat, sha }`: what this server runs.
  `core` = `CORE_BUILD`, `compat` = `COMPAT.version`, `sha` = the commit it was deployed from, or `null`. `scripts/release-scope.js` decides from it.
- `POST /rooms` with body `{ entitlement, share, compat }` → `{ code, ownerKey }`.
  - `share` is the creator's saved `online.share`, validated as `setShare` is; missing or wrong = `SHARE_DEFAULT`.
  - `compat` is checked first: `426 updateRequired` for an older or missing one, `409 serverOlder` for a newer one; no Room is made.
  - The code has `CODE_LEN` characters from `CODE_ALPHABET`, tried up to 5 times against live Rooms.
  - Refusals: `403 needFull` (when `CFG.MONETIZATION.enforce` and the creator is free), `403 originRefused`, `413 tooBig`, `429 rateLimited`, `503 busy`.
  - `429` = the minute's limit, or the address already has `ROOMS_OPEN_PER_IP` rooms in play.
  - `413`: a declared `Content-Length` over 256, or not a number, is refused before the body is read.
    A request with no `Content-Length` is read (a proxy may drop the header), and reading any body stops at the first chunk past 256 bytes.
- `GET /ws?room=CODE` (WebSocket upgrade) → the `Room` named by the code.
  A wrong or malformed code, or a client over its limit, gets a plain socket that sends one `error` and closes (`refusedSocket`).
  The code is checked **before** the Limiter is asked, and a Room with no lobby answers a bare 404 that the Worker turns into that socket,
  so a guessed code costs one Room call and one storage read, no write and no alarm.
- `GET /metrics` → Stats (see below).

What the Worker refuses by itself (a wrong Origin, a code that cannot exist, an oversized declared body) makes **no Limiter or Room call**.
It is counted in the isolate's memory and sent to Stats at most once per `COUNTS_SEND_MS` (60 s) per isolate (`noteCount`),
so a refusal storm is one Stats call a minute, not one per refusal.

**Failing gracefully.**
- Every call to a Durable Object goes through `doCall`; a failure (the Free plan's daily limit, "Exceeded the account's spending cap") is a `DoError`.
- A `DoError` is `503 {"error":"busy"}` with the CORS headers, or on a socket upgrade a refused socket that says `busy`, plus one `do_error` log line. Any other Worker failure logs `worker_error` (the name only) and answers `busy` too.
- The client turns `busy` into `onlineErr.resting` ("online is resting").
  A failed request while the site still answers (a probe of `./version.txt?probe=<time>`, never `./`, which the service worker answers from its cache offline) is the same text; with the site silent too it stays `unreachable` ("check the internet").

**Origin and secrets.**
- Every request first passes the Origin check against `CFG.ONLINE.ORIGINS` (`http://localhost:*` = any port). A request with no `Origin` is not a page of another site and passes. CORS answers the allowed origin.
- `ORIGINS_EXTRA` (a var of `online/wrangler.toml`, same entry shape as `ORIGINS`) is what an environment accepts on top: the dev top level and staging add localhost, production adds nothing.
- A missing `IP_SALT` secret outside dev (`DEV=1` from `npm run online:dev`, or `TEST_HOOKS=1`) answers `500 misconfigured` on `/rooms` and `/ws`.
- `GET /metrics` is open only where `METRICS_OPEN` is `"1"` (the dev top level); in staging and production it needs the secret `METRICS_KEY` in the `X-Metrics-Key` header, else `404`.

**Logging.** `log(event, numbers)` only: never an IP, a name, a token or a code (a log spy test checks it). What the server keeps and logs: `docs/server-privacy.md`. Events:
- Rooms and kids: `room_created`, `room_closed`, `player_joined` / `_rejoined` / `_left` / `_removed` (slot numbers), `room_degraded` (a write or an alarm the platform refused; logged once, the Room goes on from memory).
- Levels: `level_start`, `level_end` (fields `won`, `lost` (1 when the players' 3rd rest ended the level), `ticks`, `steps`, `slow_steps` = steps over `SLOW_STEP_MS`, `dropped_steps` = game time the Room dropped after a stall, `ignored_msgs`, `starved_steps`), `play_timeout` (field `cap`: 1 = `PLAY_MAX`, 0 = idle), `start_failed`, `sim_error`.
- `settle_failed` (field `won`): something threw while the level was settled; the room went back to the lobby and that level sent no results.
- Refusals: `origin_refused`, `host_refused`, `rate_limited_rooms` / `_joins`, `msg_rate_close` (field `ignored`), `msg_too_big`, `hello_timeout`.
- Versions: `core_mismatch`, `compat_old`, `compat_new`, `level_mismatch`.
- Platform: `ip_salt_missing`, `do_error`, `worker_error`.

### Limiter

`online/src/limiter.js`: one Durable Object per salted daily hash of the client's network.
- `ipKey` = SHA-256 of salt + UTC day + the address, **an IPv6 address cut to its /64** (`ipNetwork`), so the same child gets a new name each day. The address is `CF-Connecting-IP`.
- Two sliding minutes: `ROOMS_PER_IP_MIN`, `JOINS_PER_IP_MIN`. `WindowLog` writes them down in the storage (one `windows` key `{ rooms, joins }` of millisecond stamps, `saveWindows`) after every `WINDOW_SAVE_EVERY` (4th) counted hit, a room made or a join, counted from the last write; the Limiter reads them back when it wakes (`loadWindows`), so an eviction does not give the address a fresh minute (at most `WINDOW_SAVE_EVERY - 1` counted hits are lost with it: after an eviction an address may make up to 3 more rooms or joins in the same minute; rooms in play stay capped by the stored leases). A write that finds no alarm sets one (`armLeases`, see below). A write the platform refuses (the Free plan's daily rows are used) is not the address's problem: the minute stays in memory and the join goes on.
- **A lease book in its storage:** `openRoom` (`POST /rooms`) takes a place for the room (a record `room id → expiry`, at most `ROOMS_OPEN_PER_IP` live at once, so the count survives an eviction).
  - The Room renews it every `LEASE_RENEW_S` from its alarm (`renewRoom`; the Room keeps the renewal time in memory, so a restarted or woken Room renews at once) and releases it when it closes (`closeRoom`).
  - A place that is not renewed frees itself after `LEASE_S`.
  - The Worker releases a place when the room could not be made, and only a place that attempt took new: `openRoom` answers `"new"` / `"renewed"`, and a code live under the same address renews that room's lease and never releases it.
- **The Limiter has an alarm** just after the last lease runs out or the minute after the last written-down hit, whichever is later: it forgets the expired leases and stamps and, when nothing is left, deletes the object's rows (`armLeases`, `leaseAlarm`).
- The pure helpers are in `limits.js` (`holdLease`, `dropLease`, `armLeases`, `leaseAlarm`, `WindowLog`, `saveWindows`, `loadWindows` over any get / put / delete (/ alarm) storage, `TokenBucket`, `WriteGate`, `Attachments`, `testNum`) and are unit-tested in Node.

### Stats

`online/src/stats.js` (pure room table in `stats-rooms.js`): one Durable Object (named `global`), **counts only**.
- It holds the kids connected in each live room (a room is its Durable Object id, not its code) and today's (UTC) rooms created, slow steps (late timer calls: on Workers the clock only moves between events), protocol errors, refused joins,
  the clients turned away for their version (`compatOld`, `compatNew`) and the kids who left a level on a signature mismatch (`levelMismatches`).
- The Rooms report themselves (`reportPlayers` on create / join / change / close) and batch their counters (`count`, flushed every `STATS_FLUSH_MS` 5 s). The Worker adds the joins it refuses (at most once a minute per isolate).
- A room entry that has not reported for longer than a room can live (`IDLE_ROOM_TTL` + `EMPTY_ROOM_TTL`) is dropped when the numbers are read (`pruneRooms`).
- `GET /metrics` answers `{ roomsLive, playersLive, roomsCreatedToday, slowSteps, protocolErrors, rejectedJoins, compatOld, compatNew, levelMismatches }`.
- Stats writes its table at most every `STATS_WRITE_MS` (60 s) and on its alarm (`WriteGate`), not on every call; a restart of Stats loses the counts of that window.
- Binding `STATS`, migration `v2`.

### Version gates and the release train

There are **two gates, not one**:
- **Protocol.** `acceptedProtocol` in `protocol.js`: `CFG.ONLINE.PROTOCOL_HISTORY` (in `src/core/deploy.js`) lists the versions with the day each began.
  The current one is served, the previous one for `PROTOCOL_GRACE_DAYS` (30) after the day the next began, else `updateRequired`.
  To raise the protocol: `PROTOCOL` + 1 and a new history entry with today's day.
- **Compat version.** The Room compares `COMPAT.version`, **not** `CORE_BUILD` (see [Online compatibility](#online-compatibility)).
  `CFG.ONLINE.PROTOCOL` is in the compat probe, so a `PROTOCOL` bump is always a `COMPAT.version` bump too: the grace no longer keeps an old client online across it, only the protocol gate open.

**Deployment** (`release.yml`):
- `GET /health` answers what the server runs; the commit comes from `wrangler deploy --var SERVER_SHA:<sha>`.
- `scripts/release-scope.js` compares it with the checkout (and `git diff <that sha> HEAD -- online src/core src/i18n.js`) to decide whether the train deploys the server.
  Its `--guard` stops `deploy-site` unless production runs this commit's core **and** server code.
- `src/core/deploy.js` (origins, server addresses, the protocol table, `MOVE_MAX`) is outside `CORE_BUILD` but inside the watched files.
- `scripts/online-smoke.js` also checks `/health.compat` against this checkout's `COMPAT.version` (see "A deploy that keeps the version" below).
- Deploy details: [Deployment](deployment.md#deployment), `docs/release.md`.

### Load test, usage and CI minutes

Node only, no dependency. Results and prices: `docs/server-capacity.md`, `docs/release.md` "CI minutes".
- `npm run load -- --url wss://… --rooms 50 --players 5 --minutes 5 [--workers N]` (`scripts/load.js`, built on the `Client` of `scripts/fake-clients.js`): fills rooms under the per-IP limits (16.5 s a room from one machine), starts every level at once,
  and reports the Room's step rate, snapshot gaps, join failures, ping, `/metrics` counts and the billed-request estimate. `--workers` splits the sockets over processes (one generator process is limited past ~25-50 kids).
- `scripts/cf-usage.js`: Durable Objects and Workers usage of a time window from Cloudflare's GraphQL analytics; token and account id from the environment only.
- `scripts/ci-minutes.js`: Actions minutes as GitHub bills a private repository.

### Restart banner and Update now

- When the connection drops while the device is online, the lobby's pill says `serverRestart` ("The server is updating, back in a moment"); an offline device says `reconnecting`.
  The close code cannot tell a deploy from a dropped network (the browser reports 1006 for both, and a Worker restart sends no close frame), so the wording is a statement about "back in a moment", not a diagnosis.
- `updateRequired` on the web (http/https page) adds an **Update now** button (`ui/online.js` `updateNow`): `registration.update()`, then a reload. `index.html` is network-first, so the new modules come with it.
- In the Android app the same button runs `startAppUpdate` of `app-update.js`: the signed game bundle is downloaded at once, a progress bar (`appUpdateNow()`, `online:progress`) takes the button's place, then the page reloads into it.
  A bundle that needs a newer app opens Google Play's update, and the text says so (`updateRequiredApp`); offline: `updateNeedsInternet`; a failure: `updateFailedNote`.
- The service worker hands the shell out as a plain copy (`plain` in `sw.js`): Cloudflare redirects `/index.html` to `/`, and a redirected response cannot answer a navigation offline (`tests/pwa.spec.js`, `scripts/live-smoke.js`).

### Room

`online/src/room.js`: one Durable Object per code.
- **Hibernation API** (`ctx.acceptWebSocket`, `webSocketMessage` / `webSocketClose` / `webSocketError`); per-socket `{ slot, nd? }` in the socket attachment (`nd`: the network-debug flag; no token; a socket the Room closed is written `{ slot: null, at, closed: 1 }` and every later message from it is ignored). `this.atts` (`Attachments` of `limits.js`) caches the deserialised attachments per socket object, so a tick does not deserialise one per kid; it is rebuilt from the platform after an eviction (every write goes through `atts.set`). A socket the Room closes itself (a flood, a message over `MAX_MSG`, a hello it turns away) goes the way of a dropped one (`cut`: the slot is away at once, a bot plays it, `REJOIN_TIME` and the crown as for any drop); a socket replaced by the same token, `removed` and a closed room stay as they are.
- **Play messages** (the `ON_PLAY` table: `input`, `econAck`, `resultAck`, `foundAck`, `netdebug`) come many times a second and change no lobby choice: they are handled before the Room builds its "before" text of the lobby's choices.
- **SQLite** storage (`new_sqlite_classes` migration in `wrangler.toml`); the lobby is one `lobby` key.
- **Alarms:** one, at the earliest of
  - a dropped slot's expiry (`REJOIN_TIME`);
  - a socket that never says hello (`HELLO_TIMEOUT`);
  - `EMPTY_ROOM_TTL` after the last kid left;
  - `IDLE_ROOM_TTL` after the last action while in the lobby;
  - the play deadline (`PLAY_IDLE_TTL` after the last change of any kid's input, `PLAY_MAX` after the start: the backstop of the 16 ms timer);
  - the next lease renewal at the creator's Limiter (`LEASE_RENEW_S`);
  - the lobby write the gate held back.
- `closeRoom` deletes the rows (`deleteAll`) and then the alarm, and the code is free again; if the delete is refused it keeps an alarm and asks again.
- **Best-effort storage.** Every write and alarm goes through `store(ev, op)`: one the platform refuses is logged once (`room_degraded`) and never throws out of a handler.
  A level goes on from memory and its results are sent. Only a creation (a room whose lobby cannot be stored or whose alarm cannot be set is deleted again and answered `busy`) and a `setShare` that was written at once are refused.
  `alarm()` is the exception: a failed re-plan there is thrown so the platform runs the alarm again.
- **Quick drop** (`CFG.ONLINE.QUICK_DROP`, 5 s): frees only a **bare hello-then-drop** slot at once instead of waiting `REJOIN_TIME`: a kid who drops within that time of joining and sent nothing else.
  The real client sends `setLook` / `setGear` / `setName` right after the `welcome`, and that counts as acting, so a real kid's slot is never freed this way; the owner (the creator) is never freed either.

**Phases.** `lobby` and `play` only (`PHASES` in `protocol.js`); there is no `result` phase: the Room sends each kid his `result` and is a lobby again at once.
- In the lobby there is no timer; the Room hibernates between messages.
- `start` (owner) makes the game from the lobby (`makeGame` in `online/src/sim.js`, mode `"online-a"`, a human in every connected slot, bots in the rest) and steps it from a 16 ms timer.
- The game clock is the elapsed real time in whole `CFG.STEP` steps. One call accounts at most 0.25 s (15 steps); the rest is dropped and counted (`dropped_steps`).
- **The waiting level.** When nobody is connected in a running level and a slot still waits (the last kid dropped, or the last connected one left), the level stands still (`waitFrom`, `awaitKids`): no steps, so no timer of the game, and no play deadline. The interval keeps running, so the Room is not hibernated; an eviction ends the level as after any restart.
  - Any kid who comes in ends the wait (`resume`), also a new one with the code: the level goes on from where it stood, no steps owed and the wait not counted as idle time. `PLAY_MAX` still counts it.
  - The last waiting slot freed with nobody connected ends the level without results. The interval frees expired slots too, if the alarm was refused.
  - In the `level_end` line `ticks` (the snapshots' clock) includes the wait, `steps` does not.

**Slots** (`lobby.slots`, five): `null` (a bot plays it) or `{ name, look, gear, entitlement, joined, tokenHash, awayUntil, finds, pendingFind? }`.
- `finds` = the sticker ids he owns (null for a client that sent none); `pendingFind` = the sticker taken and not yet acknowledged.
- `awayUntil === null` = connected; a number = dropped: the slot waits for his token until then and a bot plays it (the lobby shows 📶). A full room counts a waiting slot as taken.
- A leaving kid (`leave`) frees the slot at once, and with it his token. Joining during play takes a bot's slot (his gear comes with his `setGear`).
- `makeGame` gives every kid in a slot his gear, away or not (an away kid's Little One is a bot's, and bots never spend), so a kid back from a short drop at Start has his stock and `gearBack` writes back what is left.
- `endPlay` runs `leavePlay` / `touch` / `changed()` in a `finally`; a failure of `gearBack` / the last snapshot / `settle` is logged as `settle_failed` and that level sends no results.

**Tokens.**
- The session token the kid gets in `welcome` is random per session and lives only in the client's memory (the Room keeps its SHA-256, `tokenHash`, not the token and not in the socket attachment), never on the device and never a device id.
- The Room stores only its **SHA-256** (`tokenHash`), so a rejoin survives an eviction.
- `ownerKey`: `POST /rooms` returns a one-time key (kept hashed in the lobby until the first `hello` that presents it). Only that hello becomes the owner; a stranger who guesses the code first is a guest.
- `remove` bans the kid's token hash for this room (`lobby.banned`, at most 200).

**Owner.**
- A **leave** passes the crown at once, to the longest-connected kid (`passOwner`, smallest `joined`). A **drop** does not: the crown **waits** `REJOIN_TIME` for the dropped owner and nobody else gets it; he keeps it when he returns in time,
  and after `REJOIN_TIME` the slot is freed (`freeSlot`) and the crown passes to the longest-connected kid. The same after a Room restart: `reconcile` marks every slot away for `REJOIN_TIME` from the restart, the owner's included. So a kid who got the crown while the owner was away can never remove or ban him.
  Meanwhile no owner message is accepted (the owner's socket is gone), the room shows "Waiting for {name} to come back…" (`I18N.ownerAway`, from `roomState.slots[owner].connected === false`; no wire change), and Start is the owner's, so nothing starts.
- When the crown passes and nobody is connected, the room has no owner (`L.owner` null); the next kid who joins or comes back takes it (`helloNow`).
- Owner messages (`OWNER_TYPES`: `setProgress`, `setLevel`, `setShare`, `setStep`, `lock`, `remove`, `start`) from another slot get `notOwner`.
- The owner's map (`lobby.map`, `mapFor` = his token hash) counts only while that kid is the owner (`ownerMap()`).
  When the chosen level is not open on the new owner's map, `fixLevel` sends the room back to Park 1, but only once that map is there:
  while `ownerMap()` is null (the crown has just passed, his `setProgress` is on the way) `fixLevel` does nothing and the choice stays.
  His `setProgress` ends in `changed()` → `fixLevel`, and `start` / `setLevel` still check against `ownerMap()`, so nothing unchecked is played meanwhile.
- A map sent during a level waits (`nextMap`) and becomes the room's when the level ends (`leavePlay`).

**Pinned reward owner (`L.play`).** `start` pins `{ slot, hash, map, entitlement }` (`pinPlay`): the owner slot, his token hash, the map and the host entitlement of that moment.
The crown may pass at once, but the level's owner reward goes to the kid who started it (same slot and same token hash, so a rejoin counts).

**Lock and Remove.**
- `lock { on }` = no new joins (`roomLocked`); kids already in rejoin with their token.
- `remove { slot }` = `removed` to that kid, socket closed, slot a bot (in a level) or empty (in the lobby), token banned. The owner cannot remove himself or an empty slot (`badSlot`).

**Lobby in storage.**
- A choice a kid makes in the lobby (look, name, gear, map, level, step, share, lock) is broadcast at once and written through a **write gate** (`WriteGate`, `LOBBY_WRITE_MS` 10 s).
  The first change after a quiet window is written at once; the others wait for one write by the Room's alarm at the end of the window (a script changing a choice four times a second makes at most 1 row per 10 s).
  A join, leave, remove, start or end writes at once.
- The lobby also holds `share` (the percent of the level's coins for the friends; the creator's `online.share` at `create`), `round` (counts the levels of the room: `roomState.round`), `resultSeq` (the counter behind a result's `id`),
  and `held` (the results of the kids who were in the room at the finish, `[{ hash, msg }]` by token hash: counts and coins only; **kept until the kid's `resultAck`** and sent again with `late` at each rejoin, dropped when the slot is freed, at most `HELD_MAX` newest per kid).
- After an eviction or a deploy the constructor restores the lobby (`reconcile`: slots follow the sockets that are really there, a level in progress is over, everybody is in the lobby, alarms re-planned).

**Hosting.** `CFG.MONETIZATION.enforce` (off in the beta): `POST /rooms` and the creator's first hello need `entitlement: "full"` (`needFull`).
The room's world rules follow the **current owner's** hello entitlement (`hostEntitlement()`). A joining kid never needs the Full game. The server trusts `entitlement` (no receipt check yet).

### Protocol v1

`CFG.ONLINE.PROTOCOL`, defined once and read by both ends. JSON text only.
- `parseClientMessage` in `online/src/protocol.js` is the only reader: types and ranges checked, the input vector clamped to length 1, unknown fields dropped.
- A text over `MAX_MSG` bytes is refused with `tooBig` and the socket closed; a binary frame is `badMessage`.
- **Two token buckets per socket.**
  - A text that begins `{"type":"input"` (`INPUT_PREFIX`: the key `type` first, any spacing; the client writes it so, `play.js`; decided before parsing) spends the **input** bucket: `INPUT_RATE` 40 a second, burst `INPUT_BURST` 120.
  - Every other text spends the **other** bucket: `MSG_RATE` 10 a second, burst `MSG_BURST` 20. A text that claimed input and is not one is `badMessage`.
  - A message over its bucket is ignored and counted as a debt that drains at rate / `FLOOD_FACTOR`² (a ninth of the rate; the balance never goes below zero).
  - The socket is closed with 1008 "rate" when the debt reaches `FLOOD_FACTOR` (3) × the burst. A steady sender above ~1.1 x the rate is closed; 1.2 x in about 1-2 minutes, 1.5 x in 20-30 s.

| Client → server | Fields | Owner only |
|---|---|---|
| `hello` | `protocol`, `core` (logs only), `compat` (`COMPAT.version`, an integer 1…9999; missing = 0 = an old client), `clientVersion`, `platform` (`web` / `ios` / `android`), `entitlement` (`free` / `full`), `token?`, `ownerKey?`, `netdebug?` (the client shows the network panel; the Room adds `q` to its snapshots), `finds?` (the sticker ids the device owns, see "Found stickers online"; kept while the room is open, `docs/server-privacy.md`) | |
| `netdebug` | `on` (boolean): the panel was switched on or off while connected | |
| `setLook` | `look { hair, hat, jacket, pants, extra?, dadExtra? }` (indices; `extra` and `dadExtra` are ids, see "Accessories online") | |
| `setName` | `adj`, `animal` (0…`NAME_PARTS`-1, indices into `I18N.onlineAdj` / `onlineAnimal`) | |
| `setGear` | `glove`, `gloveCharges`, `kisses`, `kits`, `upgrades` (clamped to the shop maximums) | |
| `setProgress` | `worlds`: per world `{ open, reason, unlocked, won (bit mask), stars (digit string) }`, the owner's map, about 400 bytes | yes |
| `setLevel` | `world`, `n` (must be open on the owner's map: `levelLocked`) | yes |
| `setShare` | `pct` (0…100 in `SHARE_STEP` steps; lobby phase only, else `badPhase`; a wrong value is `badMessage`) | yes |
| `setStep` | `step` (`choosing` or `waiting`: the step of the owner's screen; lobby phase only, else `badPhase`; the same value again tells nobody) | yes |
| `lock` | `on` | yes |
| `remove` | `slot` | yes |
| `start` | none | yes |
| `input` | `seq`, `rd` (the `roomState.round` of the level the input is for, 0…`ROUND_MAX`), `mx`, `my`, `kiss`, `kit`, `tiptoe` | |
| `leave`, `ping` | `ping` carries `t` and optionally `rtt` (ms, the client's last measured round trip: the Room's lag compensation keeps a smoothed estimate per kid) and `view` (ms the client draws the others behind the newest snapshot, 0…60000) | |
| `foundAck` | `id` (the sticker of a `found` message is in this kid's save: the Room stops resending it) | |
| `econAck` | `rd`, `id` (the kid has applied his economy events up to this one, the Room forgets them, cumulative) | |
| `resultAck` | `id` (the kid has his result `id`: the Room stops keeping it for him) | |
| `mismatch` | none: this client's own build of the running level is not the Room's, it is leaving; the Room frees his slot like a `leave`, logs `level_mismatch`, counts `levelMismatches`; ignored when no level runs | |

| Server → client | Fields |
|---|---|
| `welcome` | `token`, `slot`, `finds?` (`true` when the hello had `finds`: this Room places stickers) |
| `updateRequired` | `protocol` (a hello of another protocol or an older `compat`; the socket closes) |
| `roomState` | `code`, `owner`, `world`, `n`, `phase`, `round`, `locked`, `share`, `step` (`choosing` or `waiting`, the owner's step; back to `choosing` when a level ends), `map`, `sig?` (`levelSignature` of the Room's level, only while a level runs), `slots[]` = `{ kind: "human", name, look, connected }` or `{ kind: "bot" }`; never tokens, hashes or entitlements |
| `found` | `id`, `slot` (a kid took the level's sticker; to every kid in the room, sent again to him at a rejoin until his `foundAck`) |
| `econ` | `events[]` = `{ rd, id, e }` (this kid's star coins and spent kisses / kits / gloves, `e` = `{ type: "coins", slot, reason: "star", amount }` or `{ type: "spent", slot, kind, glove? }`; `id` counts up from 1 per slot in each round; a new event sends him his **whole unacknowledged queue** (in order), and so does his rejoin, until his `econAck`; the client applies each `(rd, id)` once (`net.econ`, reset when the session token changes) and acknowledges at most every 250 ms) |
| `shareChanged` | `by` (slot), `pct` (to everybody in the room when the owner changes the share) |
| `snapshot` | see [Snapshot](#snapshot) |
| `result` | the level's facts + `id`, `slot`, `mine`, `owner`, `host`, `friends`, `coins { level, bonus, toFriends, share, hugs, rescues?, lastHug?, badges?, rain?, total }`, `reward` (with `contest`, SPEC-109), `lines`, `opened`, `gain`, `late?` (see [Rewards per slot](#rewards-per-slot)). The owner's world change is the field **`gain`** (stars of the level and the next unlock) |
| `removed` | none |
| `error` | `code`: `roomNotFound`, `roomFull`, `roomLocked`, `rateLimited`, `busy`, `needFull`, `roomClosed`, `tooBig`, `badJson`, `badMessage`, `unknownType`, `needHello`, `notOwner`, `badPhase`, `levelLocked`, `badSlot`, `startFailed`, `serverOlder` (a hello of a newer `compat` than the Room's; the socket closes) |
| `pong` | `t` echoed |

`hello.core` is `CORE_BUILD` of `src/core/build.js`, **generated by `npm run precache`**: the hash of `src/core/**` (that file excluded) and `src/i18n.js`.
It is for logs, `/health` and the release train only (`release-scope.js` decides whether the server needs a deploy; the guard that the live site never runs a client newer than the live server).
The Room does not compare it (a stale constant still fails `tests/online/core-build.test.mjs`).

Limits (`CFG.ONLINE`): `MAX_MSG` 2048, `INPUT_RATE` 40 / `INPUT_BURST` 120 and `MSG_RATE` 10 / `MSG_BURST` 20 per socket with `FLOOD_FACTOR` 3, `HELLO_TIMEOUT` 10 s,
`ROOMS_PER_IP_MIN` 5, `ROOMS_OPEN_PER_IP` 6, `JOINS_PER_IP_MIN` 20, `MAX_LITTLES` 5, `PLAY_IDLE_TTL` 120 s, `PLAY_MAX` 1800 s.
The rest of the online numbers (`REJOIN_TIME` 60, `EMPTY_ROOM_TTL` 120, `IDLE_ROOM_TTL` 900, `LOBBY_WRITE_MS`, `LEASE_S`, `LEASE_RENEW_S`, ...) are in `CFG.ONLINE` (`src/core/config.js`, with `src/core/deploy.js` merged in).

## Online compatibility

Files: `src/core/compat.js`, `scripts/compat-probe.js`, `tests/core/compat.test.mjs`, `tests/online/compat.test.mjs`.

The two ends share only:
- **the level** (the client builds it from world + number with its own core),
- **movement** (`movePlayer`, the prediction),
- **the snapshot codec**,
- **the vocabulary** of what it can draw.

Everything else (the Room's rules, numbers, texts, the Big One's and bots' decisions) the client only shows, so changing it must not refuse older clients.
`CORE_BUILD` (the hash of all of `src/core/**` and `src/i18n.js`) is deliberately not the gate: it refused clients on most merges.

### The key

`COMPAT = { version, probe }` in `src/core/compat.js`.
- `hello.compat` and the `POST /rooms` body carry `COMPAT.version`; the Room accepts exactly its own.
  - **Equal:** accepted.
  - **Lower** (or none: an old client counts as 0): `updateRequired` (the socket closes; `POST /rooms` answers `426`), counter `compatOld`, log `compat_old`.
  - **Higher** (the site was deployed before its server, or an app is newer than the server): the error `serverOlder` (`POST /rooms`: `409`), counter `compatNew`, log `compat_new`.
  - Neither takes a slot or makes a Room.
- `protocol.js`: `compatOf` (an integer 1…9999, missing = 0, anything else is a `badMessage`), `compatVerdict`, `serverCompat(env)`.
  `TEST_COMPAT` makes a test server older or newer than a client; it is ignored without `TEST_HOOKS`.

### The probe

`node scripts/compat-probe.js` builds a JSON of what is shared: Node only, core only, deterministic, about a second. Its sha256 (10 hex) is `COMPAT.probe`.
- **levels:** `levelSignature` of every level of every world, main and bonus, 1…20, with its type and trick. The lines also carry each level's sticker id and spot (not `levelSignature`), so a changed spot rule is a visible probe change.
- **movement:** `movePlayer` on a fixed stick script, in an open layout and against a wall and a tree, for each speed-changing upgrade and gear: positions to a tenth.
- **snapshot:** `encodeSnapshot` / `encodeTrick` of a fixed state with every field set, and the fields each decoder reads.
- **vocabulary:** item kinds, trick kinds, the effect events the core can emit, the economy events, and the I18N key paths a pop names (never their texts).
  - Found by scanning `src/core` for `emit(…)` and `logEcon(…)`: sfx names, pop keys, burst and hint kinds, and the economy event types.
  - The effects the shared functions of `core/pickup.js` build (`pickupEffects`, `hugSound`, `pickupSound`) are asked for every kind, since no `emit` names them.
    A new such function shows as `dynamicEmits` ≠ 0 and gets a line in the probe.
  - Also the data fields of those effects (`pk` among them), and the client messages of `online/src/protocol.js`: the types, the owner-only ones, and the field tree of an all-fields example of **every** `CLIENT_TYPES` entry through the Room's own normaliser.
    A type without an example makes the probe throw, so a new one cannot be skipped; a new message or field moves the probe.
- **results:** `resultsOf` of `online/src/sim.js` on a fixed won level 20 with an owner, two friends, a bot and coin rain, and on a lost one:
  the set of line reasons (`lines[].reason`, `reward.parts[].reason`: `onlineLevel`, `onlineBonus`, `onlineToFriends`, `onlineShare`, `hugs`, `rescues`, `lastHug`, `badges`, `rain`) and the key tree of each result, keys only.
  The client words them in `ui/win.js` `RW_TEXT`; the lines that go into a save are `ONLINE_LINES` of `core/snapshot.js` (`decodeResult`).
- **`CFG.ONLINE.PROTOCOL`.**

The Room's other replies (`welcome`, `roomState`, `pong`, errors) are built inline in `room.js`, not by a pure function, so their fields are not derived from code.
The snapshot and the result are in the probe; the rest is held by the Room's and the client's tests, and a changed or removed field there is a bump by the rule below.

Not in the probe: texts, prices, rewards, AI decisions, the Room's timings.

Commands: `--json` prints it, `--diff old.json` names the sections and entries that changed, `--write` prints the lines for a deliberate bump.

### The bump rule

`tests/core/compat.test.mjs` fails when the probe hash is not `COMPAT.probe` ("The shared online game changed … older games can no longer play online with this one").

- **Bump `COMPAT.version`** (set `COMPAT.probe` to the new hash and add the CHANGELOG line "Online: older versions must update") when an older client on the newer Room, or a newer client on the older Room, would
  - draw, walk, settle coins or read a result differently, or
  - send or receive a message or field the other side rejects or drops while relying on it.
  This includes changing or removing a field of any server-to-client message (`result`, `roomState`, `snapshot`, `welcome`) and adding a result line reason.
  A release that bumps it makes every older site tab and app update before playing online (`docs/release.md`).
- **Re-pin `COMPAT.probe` without a bump ONLY** for a strictly additive, optional change both ends tolerate (for example a new optional field the other side ignores), and say why in the commit message.
- A `CFG.ONLINE.PROTOCOL` bump is always a `COMPAT` bump (it is in the probe).
- **Not intended?** `node scripts/compat-probe.js --json > old.json` on `master`, then `--diff old.json` finds what moved.
- The bump is a deliberate, visible act in the diff.

### The per-level check

What the probe misses fails safe.
- `roomState.sig` = `levelSignature` of the Room's built level (14 hex; only while a level runs): the walls, bushes, floors, decor, flowers, zones, spawns, the movement and sight grids and the trick's pieces; not the moving state.
- `startOnlinePlay` builds the view game and compares its own signature. Equal: play on. Different: the client sends `{ type: "mismatch" }`, shows `updateRequired` and leaves the room.
  The Room frees his slot as for a `leave`, logs `level_mismatch`, counts `levelMismatches`; the other kids play on.
- Tests name a different signature with `window.__bbForceSig` (an init script).

### What the player sees

Files: `online/net.js`, `ui/online.js`.
- Opening Online or following a room link asks `GET /health` once (`CFG.ONLINE.HEALTH_TIMEOUT` 4 s; no answer: go on as before; `checkCompat`, `preflight`). A different `compat` shows the error screen at once.
- `updateRequired` has **Update now** on the web (`webPage()`). In an app (`nativeApp()`: Capacitor, `?app=1` in tests) the same button runs the app's own update (`app-update.js`);
  `onlineErr.updateRequiredApp` "Update the game in Google Play" is shown only when Play has to do it.
- `serverOlder` has only Back to menu and asks `/health` again every `CFG.ONLINE.HEALTH_RETRY` 15 s while the screen is open; when the server has caught up the screen turns into the normal entry.
- A `POST /rooms` 426 / 409 and a hello answer give the same two screens.

### Old messages and `PROTOCOL`

The online fields added since are additive (`hello.compat`, `roomState.sig`, the `mismatch` message, `serverOlder`, `/health.compat`, and the finds and accessories fields below).
A client ignores unknown fields and the Room ignores a `sig` it did not send, so **no `PROTOCOL` bump** is needed for them.
An old client that cannot send `compat` is refused by the version check anyway. Were `PROTOCOL` ever raised, `COMPAT.version` goes up with it (the number is in the probe).

### The `secret` event

The vocabulary of the probe lists the economy event types (`logEcon`), including `secret`; it was added with a re-pin and **no `COMPAT.version` bump**.
The event is additive and optional: only a local game logs it (`initSecrets` makes no watchers in a Room), so nothing online sends it and no older client or Room has to read it.

### Found stickers online

No `PROTOCOL` or `COMPAT.version` bump: everything is optional and additive, so an older client plays in a Room with finds, and a newer client in an older Room sees none.
Tests: `tests/online/finds.test.mjs`, `tests/online-compat.spec.js`.

- The Room and every client place the level's find with the same core `findSpot` (`placeFind`); nothing about the map or the spot is sent.
- **Hello:** an optional `finds` (clamped by `findsOf` in `protocol.js`). Only slots whose hello carried an array (an empty one too) take part.
  The Room keeps it as the slot's `finds` (a rejoin's list joins it), and `makeGame` gives the game `findSlots` (slot name → owned ids), so each kid who lacks the sticker has his own copy (`G.find.parts`).
  A slot that owns it, or sent no `finds`, has none and is never sent anything about it.
- **The pickup is the Room's step** (`updateFind` of the core, the same touch rule as a single game).
  `Room.sendSnapshots` turns the core's `found` events (`sim.js foundEvents`) into one message `{ type: "found", id, slot }` to every kid in the room, puts the id on the taker's `finds` and marks it `pendingFind` (stored with the lobby).
- The taker's client (`online/play.js onFound`) writes his save at once (`finds.js foundFind`: the "Found it!" plate and the flight), hides his copy and answers `{ type: "foundAck", id }`. A friend's client shows `I18N.foundBy(name)` in the toast place.
- **Resend:** a slot with a `pendingFind` is sent the `found` again at each rejoin (`resendFind`) until the `foundAck` clears it.
- The **welcome** carries `finds: true` when the hello did (`welcomeOf`); the client draws a copy in its view game only then (`net.findsOn`). The client never decides an online pickup.
- A kid who joins during the level, comes back from away or takes a freed slot gets `sim.js findJoined` → the core's `joinFind(slot, owned)`: his copy is open exactly when his list lacks the sticker.
  An online game makes the level's find at Start whoever takes part (with `parts` {} when nobody does), so the spot never depends on when it is computed.
  `freeSlot` / a removal call `findFreed`; a pickup in the last ticks of a level that is not won is told too (`Room.tellFinds` in `endPlay`).
- Test hook: `_findHere` stands the kid on his sticker (`badFind` when he has none; with `step: true` the Room also steps once, so the pickup is in the game's events before any snapshot).

### Accessories online

No `PROTOCOL` or `COMPAT.version` bump: the fields are optional and additive.
- `setLook`'s `look` also carries `extra` (the kid's, an id of `EXTRAS`) and `dadExtra` (the host's Dad, an id of `DAD_EXTRAS`): by id, never an index, so an older list or a newer one cannot shift them (`net.js lookMsg`).
- `protocol.js` `look()`: an id that is not in **its own** slot's list (unknown, or the other slot's) is no field, never a refusal; `none` is no field.
- The Room keeps the look as it is, and `shownLook` leaves `dadExtra` in the roomState **only for the owner's slot** (the client reads only that one: Dad is the host's).
- The client takes the ids back to picks with `outfits.js netLook` / `netDadExtra` (an id this build does not know is none), so a new client meeting an old one shows none and an old client ignores the fields.
- The look sent is the kept one with only the accessories this device may wear (`keptLook`). The Room does not check them against a joiner's purchase (it has only the host's entitlement; open item in BACKLOG).
- What the room learns: which accessory a kid wears (`docs/server-privacy.md`).
- `scripts/compat-probe.js` EXAMPLES `setLook` has both fields. Tests: `tests/online/protocol.test.mjs`, `tests/online/extras.test.mjs`, `tests/online-compat.spec.js` "an old client and a new one share a room with extras".

### A deploy that keeps the version

A deploy never ends a running level with an update error when `COMPAT.version` is unchanged: after a restart (a deploy or an eviction) a client with the same `compat` rejoins with its token and is accepted (the level's progress is lost on an eviction).
- The release train still deploys the server whenever `CORE_BUILD` changes.
- `scripts/online-smoke.js` checks `/health.compat` against this checkout's `COMPAT.version`, and plays its room again (up to 3 retries, 10 s apart, each logged as "retry n: the Room still runs the previous version")
  when the room is refused with `updateRequired` / `serverOlder`: `/health` can name the new commit seconds before the Room Durable Object runs its code. Any other failure fails at once.

## Snapshot

`src/core/snapshot.js`: ONE codec for both ends.
- The Room side: `encodeSnapshot` and the per-part encoders. The client side: `decodeLittle` / `decodeBig` / `decodeItem` / `decodeStar` / `decodeKiss` / `decodeShot` / `decodeTrick` / `decodeRain` / `decodeSnake` / `decodeHud`.
- Pure; a field is added in one place, and `tests/online/snapshot.test.mjs` round-trips every field the client draws.
- Dad's marks and calm cone (`bigMark`, `bigCalm`) read six optional fields of `big`, left out at 0 and read as 0: `np` (`noPush`), `wt` (`watch`), `ck` (`cake`, the cupcake's id), `ns` (`noise`), `ht` (`hearTurnT`), `hl` (`hearLook`). Timers are rounded up and the noise down, so both ends see the same mark.
- The two other messages the client reads are decoded in the same file, once, in `online/net.js` (SPEC-106): `decodeRoomState(m)` and `decodeResult(m, problems)` return the checked shape or `null` (a message that is no object, or has no world or slots, is dropped); a wrong field is left out or put back to its default, a number is range-checked, a result line of an unknown kind is dropped (`problems` gets `line`), a huge one is cut (`amount`), a world change out of range is dropped (`gain`); `net.js` logs each problem as `online result: <what>`. `lobby.js`, `play.js`, `payout.js applyOnlineResult` and the win screen read only the decoded shape. Nothing changed on the wire (`tests/core/online-decode.test.mjs`). A kid's `look` must be four whole numbers inside the wardrobe's lists (`lookOf`, which the Room's own message check in `online/src/protocol.js` uses too, as it does `mapWorld` for a world of the owner's map: one check, two ends), else it is `null`. **A new field of `roomState` or `result` must also be added to its decoder, or the client never sees it** (the decoder keeps only the fields it names; `tests/online/compat.test.mjs` checks that a real Room's roomState passes `decodeRoomState` unchanged, `tests/online/sim.test.mjs` the same for the results).

Shape: `{ type, tick, ackSeq, q?, littles[], big, items[], stars[], kisses[], shots[], hud { t, hugs, rests, hp, mhp, ph }, trick?, rain?, snake?, events[], lost? }`.
- `ackSeq` is per client, added by the Room.
- `hud.rests` is the players' rests so far (`G.stats.playerRests`: the rests that lose the level, the houses of the HUD; bots' rests are not in it). The key keeps the name `rests` for compatibility: an older client draws its houses from it, so they match the Room's loss; `decodeHud` puts it into the view game's `stats.playerRests`. `decodeHud` (`core/snapshot.js`) puts `hud.t`, `hugs`, `rests` (as `playerRests`) and `ph` on the view game and sets `pendingWin` only for the phases in which the win is decided (`hugEnd`, `kindWalk`, `rain`, `won`), so a `loseBeat` / `lost` view game has none.
- `q` = `[queue depth, starved steps since the last snapshot, target]` for this kid only, only when his hello said `netdebug`.
- **`rain`** (only in the coin rain): `{ t, ov, n, c, g }`: the rain's clock, over, the coins it rained, the coins still lying `[id, x, y, land]` (a taken coin is simply gone), each slot's collected worth in slot order.
  `big.in` = Dad is inside his house (`big.inside`). The client's view game gets `g.rain` of the same shape as the core's (`decodeRain`; a coin has no owner there).
- **`snake`** (SPEC-111, only in a level that has her): `{ s, t, u }`: the state (0 hidden, 1 out), the seconds she has left out, the uses so far. `decodeSnake` checks it (a state other than 0 / 1 is hidden, `t` is clamped to `0…CFG.SNAKE.out`, `u` is a whole number `0…CFG.SNAKE.uses`); her cell is not sent: the client's view game places her by the same core from the READY level (`snake.js snakeSpot`, its own seeded stream), so it equals the Room's. Dad's fright is `big.sc` = 1 (the core's `blush > 0` with `blushBy < 0`); the pop's sounds and its text are `sfx` / `pop` events.
- `trick` is the world trick's moving state (puddles, sprinklers, truck, bell, waves, footprints made since the last snapshot).
- `events` are the effect queue since the last snapshot (`drainEvents` in `sim.js`): sfx names, pop keys (an I18N key and arguments, never text), bursts, waves, hints.
  At most 24 cosmetic events per snapshot (the rest counted in `lost`). The economy events (`coins`, `spent`) are **not in the snapshot**: `drainEvents` takes them out and the Room sends each kid his own as an `econ` message, kept per slot until his `econAck` (`keepEcon`, at most `ECON_KEEP`; a kid who is away keeps the events of the tick in which he dropped; none for a bot's slot).
- The Room makes the snapshot's common part into text once per tick and gives each kid the same JSON with his own head (`ackSeq`, `q`); the `roomState` is made into text once per broadcast.
- Positions are rounded to a tenth, keys are short, a field at its zero is left out. The level itself is not sent (the client builds it from world + n with the same core).
- One snapshot every `SNAP_EVERY` = 2 steps = `SNAP_HZ` 30 a second, under `MAX_MSG`.

## Prediction and reconciliation

- `input.seq` counts the kid's **cumulative steps** since the level began, and `input.rd` names the round (`roomState.round`) the input is for: the Room plays only `rd === lobby.round` and a `seq` not past what the level's real time allows (`seqCeiling` of `sim.js`: elapsed steps + `SEQ_SLACK`), so a late input of the last level or an absurd `seq` can never set `last` for the next one. A message carries the controls of the steps since the previous one (`CFG.ONLINE.INPUT_STEPS` = 2: 30 messages a second).
- The Room plays them back one per game step (`InputQueue` in `sim.js`); `ackSeq` in a snapshot = the steps **consumed**.
  - An empty queue stands the kid still: he never walks on a stale stick, because a stick held past what the client has stepped is movement the client cannot replay.
  - A queue over `INPUT_MAX_QUEUE` (30 steps) sheds its oldest steps, which count as consumed; a 💋 / 🩹 press of a shed entry goes to the next one.
    A backlog under that is played down by the adaptive queue, but only within a budget: a speed hack gains 10 % at most (see [The adaptive input queue](#the-adaptive-input-queue)).
  - One message counts at most `INPUT_MAX_STEPS` (8) steps.
- The client (`online/predict.js`) walks his hero at once with the core's `movePlayer` and keeps the controls of each step.
  On a snapshot it puts him where the Room has him, replays the steps after `ackSeq`, and keeps the difference as an offset that fades. `predictor.log` keeps, with each of the last 600 steps' controls, where he was after it; a snapshot whose place at `ackSeq` agrees with that within `DEAD_ZONE` skips the replay (`predictor.skipped`); a far-off one replays and corrects (`predictor.replays`), and the log's places become the corrected ones.
  - An `ackSeq` that goes back means a new input queue (the kid dropped and is back): the client clears its step log, so no old step is replayed.
  - `CORRECT_RATE` = 5 a second; a difference under `DEAD_ZONE` (3 px) is not corrected at all.
  - Only a difference over `TELEPORT_PX` (96) is a jump (the Room moved him).
- The others are drawn behind the newest snapshot (`online/interp.js`): the snapshot's `tick` is the Room's clock, the offset is the smallest recent arrival delay, smoothed; the delay is `INTERP_MS` (70) or what the network's stalls ask for
  (see [Smooth online at a long ping](#smooth-online-at-a-long-ping)).
- Corrections the client cannot predict (kids pushing each other apart, boots, Dad's contacts) are by design.
- Test: with `?lag=150` the error after reconciling stays under 8 logic px over 10 s (`tests/online/predict.test.mjs`, and `tests/online.spec.js` against the real Worker).

## Online feel

What makes a 150 ms connection feel like a short one (a 150 ms ping is `?lag=75`: `?lag` is per direction).
The distance to the Room cannot be shortened (Cloudflare has no Durable Objects in South America), so the delay is hidden on the screen and the Room judges contacts the way the kid saw them.

### The replay keeps the animation

`reconcile` saves `walk`, `dir`, `moving` and `speedFrac` of the hero before it replays the unacknowledged steps and restores them after.
The replay moves `x`, `y` only; the legs' phase advances in `predictStep`, once per real step (otherwise 9-12 replayed steps on every snapshot make the legs run 3-4 times too fast).

### Own pickups and hug at once

`client/online/predicted.js`; rules and effects in `core/pickup.js`.
- The hero (at `predictor.logic`) touching a bonus star, an item (boots, cloak, shield) or a landed rain coin by the core's own check (`touchesStar`, `touchesItem`, `CFG.ITEM_PICK`) hides it and plays this kid's pop, burst and sound.
  The effects are `pickupEffects(kind, o, l)`, the one list the core's steps (`emitPickup` in `rules.js`, `rain.js`) and the prediction both use.
- The effects of the Room carry the pickup's key (`pk`: `star#12`, `item#3`, `coin#7`, `hug#<slot>`) and the client drops the ones it already played (`filterEvents`).
  The sound of this kid's slot confirms and is dropped with its pop and burst, if it is the sound that was played; the sound of another slot means the thing was not his: it comes back.
- Not confirmed after `confirmMs(ping)` = `max(PICK_CONFIRM_MS (400), ping + two snapshot gaps + CONFIRM_MARGIN_MS)` **and** the newest snapshot still shows the thing: it comes back without a sound (counted, "predicted undone" on the panel).
  A thing gone from the newest snapshot was taken by somebody and stays hidden. A word that comes late (remembered for `LATE_WORD_MUL` x the window) hides it again and plays nothing.
- Coins and the economy stay the Room's (`applyOnlineResult` for a result, the `econ` messages for a star's coins and the spent kisses, kits and gloves).
- **The hug.** The hero meeting the drawn Dad from behind (`hugContact` / `hugReady`; Dad's cooldown `hc` comes in the snapshot, the kid's own is `CFG.HUG_CD + HUG_ANIM` as in the core and is also set when a hug of the Room arrives)
  starts his hug animation and the hug sound (`hugSound(hugPower(hero))`: the mega one with a glove) at once.
  Hearts, Dad's shock and the pop are the Room's. No hug of the Room in the window: the animation stops, the cooldown is given back, and no new try until the hero is off Dad.

### Lag compensation in the Room

`online/src/sim.js`: `DadTrail`, `rewindMs`, `lagCompensate`; `room.js`.
- The Room keeps Dad's x, y, dir after every step for `REWIND_KEEP_MS` (700 ms) and a running round trip per kid (`ping.rtt`: the client's measured ping, smoothed by `RTT_SMOOTH`; cleared when a slot is freed and when a hello takes it).
- `game.rewind(l)` (core hook, `null` in a single game and for bots) gives Dad as kid `l` saw him:
  `min(REWIND_CAP_MS (650), REWIND_RTT_SHARE (1) x rtt + his view delay + his queue depth x STEP)` ago.
  - His view delay is the `view` of his pings (clamped to `INTERP_MS`…`INTERP_MAX_MS`); `INTERP_MS` when his client reports none (an older client).
  - The factor is the whole round trip, not half: the picture is half a round trip old when it arrives and the kid's step needs half a round trip to reach the Room.
    `tests/online/lagcomp.test.mjs` (a virtual-clock lab): hugs in time at a 150 ms ping 4 of 10 with no compensation, 6 with half a round trip, 10 of 10 with the whole one.
- **Everything between a human kid and Dad is judged in the kid's own time frame.**
  - `checkContacts` judges the **hug** and the **push** against that rewound Dad only: a kid who ran away on his screen is not pushed, because the Dad he saw never reached him (Dad keeps trying on the next step).
  - `separate()` keeps a human kid out of that Dad too (`keepOutOf(l, p)` in `rules.js`), not out of the present one.
    Otherwise `separate()` holds the kid at exactly `r + R` = 33 px from the present Dad while the reach is 37 (contact) / 41 (the chase): with a rewind over ~70 ms the rewound Dad never comes near, a standing kid is never pushed and is carried along under Dad.
  - The chase push in `big.js` (reach +8, no facing check) asks `inReach` (the rewound Dad's reach and the hug rule; offline: the present distance), and the wide push the same `inReach` on top of its present arc.
  - The client's own prediction does the same: `predictStep` and the replay of `reconcile` (one `walkStep`) keep the hero `r + R` from the Dad it draws (`keepOutOf(hero, game.big)`), so a contact shows no correction.
- **Deliberate:** a second viewer (another kid's screen) can see the Room's present Dad overlap a standing kid by up to about the rewind x Dad's speed until the push lands.
  It is not corrected, because moving the kid out of the present Dad would be a jump his own client cannot predict.
- `separate()` online never moves a human out of a bot that is on its feet (`firm` in `rules.js`: the bot gives way; a downed bot still lets the human step round him), so a heap of waiting bots does not shove the kid.
- Dad's own decisions (seeing, whom to chase) use the present.
- Known limit: at the cap a kid who moves away steadily faster than about 16 px/s is not pushed until he stops, turns or meets a wall (BACKLOG: for the online balance).

### The adaptive input queue

`InputQueue`, `feedInput` in `sim.js`.
The Room plays one step per game step, so a backlog in a kid's queue (a client hitch or a network burst) would delay every action for ever, and a queue that runs dry stands him still.

- **Target per kid:** the `QUEUE_PCT` (98th) percentile of the gaps between his messages in steps over the last `QUEUE_WINDOW` (5) s, plus `QUEUE_JITTER_K` x their spread, 0…`QUEUE_MAX` (8).
  It starts from `QUEUE_MIN_GAPS` (30) gaps, goes up at once and comes down one step per `QUEUE_DECAY_S` (2 s).
  A steady stream asks for its own 2 steps; a jumpy one for the longest stall it showed, up to 8 steps (133 ms).
  The price is that the others see this kid that much later; the lag compensation counts the queue depth, so his hugs are not worse for it.
- **Dry queue:** a queue that ran dry waits until it holds a small cushion (`QUEUE_RESUME` messages, the target if that is less; counted as starved steps).
- **Catch-up:** a queue over target + `CATCHUP_SLACK` (one message = `INPUT_STEPS`; a test keeps them equal) is played down with one extra step of his per game step.
  - The extra step is the core's `catchUpStep(g, i)`: `movePlayer` (position and legs) as the client's replay moves him, and nothing at all when the core would not move players this step (Dad's walk home, the win).
  - The extra steps are a budget (`CATCHUP_RATE` 6 a second, `CATCHUP_BURST` 30), so a client that sends faster than real time gains 10 % at most.
- `CFG.ONLINE.QUEUE_ADAPT` 0 (or a test server's `TEST_NO_CATCHUP`) turns the adaptive queue off.
- Lab, 10 s (`tests/online-feel.spec.js`): with the adaptive queue 2.4 steps and 0 % starved (lag 75), 2.1 steps and 0.8 % (lag 75 with jitter 40); without it 7.2 and 7.8 steps.
- `moving` / `speedFrac` stay what the rules saw; the client draws another kid as moving when either snapshot around the drawn moment says so (`applySample`), so one snapshot taken in a step with no input does not flicker his legs.

### No Dad lead

Dad is drawn where the snapshots put him, with no lead along his velocity (a lead jumped up to ~7 px with his turns and stops); the Room rewinds 50 ms more instead.
The prediction and the Room keep the kid out of the same Dad, so a lead would have nothing left to hide.

### Push in the kid's own time, measured

`tests/online/pushlab.test.mjs`: the Room with Dad's own AI chasing, the client predicting and drawing through one-way links; a kid at 220 px from Dad who stands or runs at him.
Calm 150 ms: a standing kid is pushed 83 ms after Dad's reach on his screen, carried 0 px. `s20` and `bad` links: pushed 170-370 ms after the reach, carried at most 12 px, at most 4 frames of overlap.
The trail is 43 poses of three numbers; the lab sends a snapshot every `SNAP_EVERY` steps like the Room.

### The network panel

`?netdebug=1` or the switch on the grown-ups screen (behind the gate, off by default, never saved); `setNetdebug` in `net.js`.
The hello says it; a switch while connected sends `netdebug { on }`. Numbers: `client/online/netstats.js`; the DOM box: `client/ui/netpanel.js`; look: `LOOK.NET_PANEL`.
- Shown: ping, jitter (spread of snapshot gaps, ↑ = the largest gap), snapshots/s, frames/s, game steps per frame, the reconcile error (last, largest, jumps),
  the Room's queue for this kid (depth, starved steps, → the depth it aims at), the interpolation (snapshots ahead of the drawn moment, the measured age of the picture: the delay + half the ping, and the delay itself in brackets),
  predicted pickups and hugs with the undone ones.
- Updated twice a second, also while a card covers the level.
- **Copy** puts one line of plain numbers in the clipboard: `ping=… jitter=… snaps/s=… … hugs=… view=<delay ms> qtarget=<the Room's aim, or ->`. New keys go at the end so an old copied line still reads.
- `q: [depth, starvedSinceLast, target]` is added to this kid's snapshots only while he asked for it, and `starved_steps` (a number) goes into the `level_end` line of every level.
- `__bb.online.play.net` has the numbers for tests.

### The lag lab

`?lag=<ms>` delays every message each way (capped at 2000); `?jitter=<ms>` adds a random 0…jitter ms to each (never past the message before it: a socket keeps its order, and `delay.js` keeps it in the delivery too).
`tests/online-feel.spec.js` plays 10 s at lag 75 and at lag 75 with jitter 40, each with the adaptive queue on (starved ≤ 2 % asserted) and off (a second Room with `TEST_NO_CATCHUP`), and prints the panel numbers (`LAB_OUT=<file>` keeps them as JSON lines).

### Snapshot rate

`CFG.ONLINE.SNAP_HZ` 30 (a snapshot every 2nd step) and `INTERP_MS` 70.
Measured locally (4 rooms of 5 kids, 60 s, `docs/server-capacity.md`): the Room's clock stays at 60 steps a second, no snapshot is missed, messages are at most 1,645 bytes.
Outgoing messages are free on Cloudflare; billed requests (incoming) do not depend on the snapshot rate.

### Smooth online at a long ping

Measured on a phone from Argentina: a 230 ms ping and a jumpy network.
Without it the Room's queue had no input for ~10 % of its steps, the buffer of snapshots was empty (the others froze and jumped), and most predicted hugs were undone.
Five parts, each with a number in `CFG.ONLINE`:

- *Input reserve* (`InputQueue.wanted`, `target`): see [The adaptive input queue](#the-adaptive-input-queue).
- *The picture delay* (`interp.js`):
  - `delay` = the `INTERP_PCT` (98th) percentile of the last 90 snapshot gaps + `INTERP_JITTER_K` x their spread, from `INTERP_MS` to `INTERP_MAX_MS` (220); it starts from `INTERP_MIN_GAPS` gaps.
  - The drawn moment is a clock that runs at 1 ± `INTERP_RATE` (5 %) toward `now - offset - delay`, so the delay grows and shrinks as a slow stretch of time, never a jump, never back.
  - `offset` follows the window's smallest arrival delay at `OFFSET_SMOOTH` per snapshot.
  - When the buffer still runs dry a character goes on along his last velocity for `EXTRAP_MS` (100), then holds (`samplePos`; none across a `TELEPORT_PX` jump); `easePos` fades the step back at `EASE_RATE` a second when the next snapshot arrives.
  - `play.js` `applySample` draws the other kids and Dad through them (`samplePos` writes into one scratch place, no object per frame). The items, stars and rain of the snapshot nearest the drawn moment are decoded once, when that snapshot changes (`decodeNear`; `decodes` in `__bb.online.play`), and each frame gets its own copy of those lists.
- *Own corrections:* `DEAD_ZONE` (3 px) is no correction, `CORRECT_RATE` 5 a second.
  The camera follows `predictor.cam` (`hero.focusX / focusY`, read by `camera.js`): his own steps at once, the corrections pulled in at `CAM_PULL` (2 a second), so a correction reaches the background slowly.
- *Hugs at long ping:* the client puts the delay its picture is drawn behind now in the ping (`view` = `interp.view`: `now - offset - rt`, from `INTERP_MS` to `INTERP_MAX_MS`; optional).
  `play.js` `reportView` sends it when it moved by `VIEW_REPORT_MS` since the last report, at most once a `VIEW_REPORT_GAP_MS`, and at once after a welcome in a level.
  The Room keeps it per slot (`views`), and `rewindMs(rtt, depth, view)` uses it instead of `INTERP_MS`. A client that reports none (an older one) gets the `INTERP_MS` formula.
- *The panel:* `view=` and `qtarget=` at the end of the line.

**Measured** (`node tests/online/measure-net.mjs`, the lag lab with a link of its own, 5 seeds of 20 s; `s20` = 230 ms ping ±40 ms and a stall of up to 140 ms every ~1.5 s, `bad` = 340 ms ±60 ms and stalls of up to 220 ms every second):
- `s20`: starved steps 0.58 %, the Room's queue 5.0 steps; `bad`: 2.35 %, queue 6.2; a calm 150 ms link: 0 starved steps.
- Frames with a dry buffer, with the lab's snapshots at 30 Hz: 0.0 / 2.6 / 3.5 % (calm / `s20` / `bad`).
- Hugs that were right on the kid's picture but not counted by the Room (10 hugs): 0 of 10 on all three links.
- The prediction error of a kid walking alone is at most the dead zone (2.5 px).

Tests: `tests/online/smooth.test.mjs`, `lagcomp.test.mjs`, `sim.test.mjs`.

## Per-kid stock

`src/core/rules.js`: `perKid()` = the game's `net` is `online…` and not a tutorial game.
- Then `invOf(l)` is the kid's own Little One (`kisses`, `kits`, `gloveCharges`, `glove`) instead of the one shared stock, and `gloveOf` and the kiss and kit spending read it.
- The Room fills it from each kid's `setGear` (`makeGame`, `humanJoined`), and at the level's end `gearBack` copies what is left of each connected kid's kisses, kits and glove charges back into his slot, so the next level starts with it.
- A kid's spent kiss or kit goes to his own save as it happens (the economy event for his slot only; never below 0).

## Rewards per slot

`resultsOf` in `online/src/sim.js`; the pure parts are in `src/core/online-reward.js`. The split below is for a win; a lost level has its own result (see "A lost level").

**Who is who.**
- The **owner** is the pinned `L.play` kid (same slot and token hash, here or within `REJOIN_TIME`).
- A **friend** is any other human in the room at the finish, connected or within `REJOIN_TIME`. Bots and removed kids do not count.

**The split.**
- `levelCoins` = the owner's `computeReward` parts `firstWin` / `replay` + `newStars` + `rests` on his pinned map (`levelCoinsOf`).
- `splitOnlineReward` gives `pool`, `bonusCoins`, `owner` and `each` from `levelCoins`, the number of friends and `lobby.share`.
- Every result carries `id` (a counter per room), `host` (the owner slot), `friends` and `coins { level, bonus, toFriends, share, hugs, rescues?, lastHug?, badges?, rain?, total }`.
- **Whose counts.** A slot keeps who holds it (`l.kid`, `takeSlot`) and from which event his counts start (`l.countFrom`). A kid's counts are his own actions since he took the slot: not the bot's before him or while he was away, not an earlier kid's. A bot's slot holds the bot's counts.
- **The contest (SPEC-109):** the Room reads every slot's counts from the level's event log (`perSlot`: hugs, rescues, last hugs; bots too) and runs `contestOf`. Each kid's result pays only his own actions, the `ACTION_LINES` in order `hugs` (`REWARD.PER_HUG` each), `rescues`, `lastHug`, `badges` (a line only when not 0; `paid` = a slot a kid sits in); `coins` carries the same fields and `reward.parts` the screen's lines. `reward.contest` = `{ rows: [{ slot, paid, hugs, rescues, coins, badges }] }` is the same for everybody (a row for every kid and for each bot with a medal; a bot's coins are 0 and pay nobody); `decodeResult` keeps it only when well formed. A kid's coin pops (`pop` with a `+N` text and the `coin` sound) travel as cosmetic events of the snapshot.
- **A lost level (the room's 3rd rest):** `isOver(game)` is true for `won` and for `lost`, so the Room's `endPlay(over)` settles a lost level too. `resultsOf` then gives every slot a `lostResult`: `win: false`, no `owner` / `host` / friends, no `gain`, `opened: null`, and the lines of leaving early (the kid's own `hugs` and `rescues` counts through `computeReward`'s loss branch; the star coins were paid when picked up). Nothing moves on anybody's map. The client opens the lose screen with one button back to the room; the coins are applied once by `applyOnlineResult`. `level_end` logs `lost`.
- **The coin rain:** each kid's own rain coins (`perSlot[slot].rainCoins`, `rainOf`) are the `rain` part of `reward.parts`, a `rain` line of `lines` and `coins.rain` (left out at 0), for the owner and every friend alike.
  `rain` is not in `LEVEL_REASONS` (`online-reward.js`), so it is never in `levelCoins`, the pool or the friends' share, and it is not scaled by `WIN_SCALE` or cut by rests.

**The owner** (`owner: true`):
- Gets `level`, `bonus`, `toFriends` and his own hugs.
- `lines` (what the client writes to the coin book) = `onlineLevel` (his part of the pool), then his action lines (see "The contest").
- `reward.parts` (the screen's lines) also hold `onlineBonus` and a negative `onlineToFriends`, which are never written to the ledger.
- `gain` only for a level that was open on the pinned map (`levelOpenOnMap`).
- `opened` = `{ world, n, by }`: the level or world the win opened.

**A friend** (`owner: false`):
- Gets `share` (= `each`) and his own action lines; `lines` = `onlineShare`, then the action lines.
- `gain` is null: no stars, no unlocks, even when the level is open in his own save. `reward` still shows the team's stars.
- `opened` is told to him too ("{name}: level n is open!").

The star coins a kid picked up are already in his piggy bank from the pickup.

**Owner gone for good** at the finish (his slot freed, or past `REJOIN_TIME`): there is no owner result, so nobody gets the level's coins (`share` 0); each kid still gets his own hugs.

**After a win** the Room puts the owner's world change on `roomState.map` at once (`mapAfterGain`, only while the map is still that owner's) and moves the chosen level (`L.world`, `L.n`) to the level the win opened, so every screen back on the map shows it.

**Held results:** a kid away within `REJOIN_TIME` (or with no live socket) gets his result put into `lobby.held` by his token hash; it is sent after the `roomState` when he rejoins with the token, with `late: true`.

**Order** (`endPlay`): results made and stored (`settle`), the lobby back to `lobby` (`leavePlay`, `afterWin`), the lobby written, and only then the live results and the `roomState` go out (`deliver`).
A returning kid gets the write, then the `roomState`, then his result.

## The client

### Mode and handshake

- Mode `online` (`MODES`, `MENU_MODES` in `state.js`); Esc / B go back one step through `ui.onlineBack`.
- `ui/online.js` draws the views (entry, joining, connecting, lobby, error, removed; the playing view is the level itself). `homeActions()` has `home:online` (`O`, LB).
- `online/net.js` is the socket and the handshake:
  - `serverChoice()` → `{ name, url }` (`url` = the server base without a path; the `/rooms` and `/ws?room=` URLs come from `serverUrls`, re-exported here).
    `?server=local|staging|prod`; default `prod`, `local` on http localhost; an empty address in `CFG.ONLINE.SERVERS` = `unavailable`; tests set `window.__bbOnlineUrl`.
  - `createRoom` (`POST /rooms` with `helloFields()`, then the socket with the owner key; a session generation drops an answer that comes after Back), `joinRoom`, `leaveRoom`.
  - The reconnect with the token: backoff 1, 2, 4, 8 s, given up after `REJOIN_TIME`; `rateLimited` while reconnecting is one more step.
  - `?lag=<ms>` (both ways, capped at 2000); the ping badge every 4 s (`PING_EVERY`).
  - After `welcome` it sends `setName`, `setLook`, `setGear` (`ensureName` picks a random name when the kid never opened the lobby).
    The owner sends `setProgress` (`mapOfProgress` of his progress) when he becomes owner and after every result.
  - **A reconnect sends the owner's map and share again** (the flags reset at every welcome).
    The Room stores the lobby `LOBBY_WRITE_MS` after a choice, so a Room that comes back from a deploy (or an eviction) within that time has lost the owner's map (what he can play), and a Start for anything but Park 1 would be refused with no word to the kid.
    Tests: `tests/online.spec.js` "a reconnect: the owner sends his map…" with a mock Room; `tests/online/play.test.mjs` for the Room's side.
- **The silence check** (`watchSilence(dt, inLevel)`, called by `onlineTick(dt)` every frame): no message for `CFG.ONLINE.LIVE_MS` in a level, three ping periods (`LIVE_PINGS`) in the lobby, closes the socket and goes the normal way of a drop. A hidden tab adds no time.
  A Room that welcomes and says nothing again is not knocked at for ever: the backoff step is kept across welcomes, every wait is lengthened by up to `RECONNECT_JITTER`, `LIVE_TRIES` silences in a row end the session as `unreachable`,
  and a socket that lived `LIVE_STABLE` limits clears the count.

### One online level has no local path

A lost gamepad (`padLost` → `pauseGame`), the Oops card, `toMap` / `toHome` / `startGame` (`onlineHolds` in `level.js`) all ask "Leave the room?" (`ui.onlineBack`) or, on the result screen, go back to the room (`ui.onlineDone`, which `showResult` always sets).
`net.awaitLobby` holds the round whose result came, so another round running is joined.

Guards while `ui.onlinePlay`: `lifecycle.js` does not pause on hide (the Room does not wait); `pauseGame()` asks "Leave the room?"; a 💋 / 🩹 press goes to the Room (`ui.onlinePress`);
"next level" and the win buttons go back to the room (`ui.onlineDone`); `rewardDue` is off.

### The view game and results

- `online/lobby.js`: what the lobby shows, the host's map and the share control.
- `online/play.js`: `startOnlinePlay` builds the **view game** (`createGame` of the room's world and level with `fx: true`).
  Only your own hero is a `player`; the other humans are drawn as the bot kind with their picked names, Dad with the default skin. `onlineFrame` replaces `runFrame` while it plays.
- `onResult` puts the result into the save (`applyOnlineResult` in `payout.js`; the message came through `decodeResult` in `net.js` first: a world change that lies, a line of an unknown kind and a huge one are dropped or cut there and logged, SPEC-106) and opens the win screen (`ui/win.js`): the owner's lines Level / Friends bonus / To friends / Hugs / total, a friend's Your share / Hugs / total, and the opened-level note. A result with `win: false` opens the lose screen instead (`setMode("lose")`, one button back to the room).
  - The lines are `onlineLevel` / `onlineShare` / `hugs` / `rescues` / `lastHug` / `badges` / `rain`, positive only, each cut to `CFG.ONLINE.RESULT_LINE_MAX`.
  - A world change that is out of range or names no world is dropped; both are logged. The Room's word is checked where it enters.
  - The owner's world gain goes through `applyWorldGain` = `applyGain` of `progress-rules.js`.
- `backToRoom` ("Back to map") returns to the lobby on step 1 (`ui.online.step = "choosing"`).
- **Results.** `hooks.result` is installed once for the session (`initOnlinePlay`, called by `main.js`), so every result is handled wherever the kid is.
  - A result id is applied once (`applied` of `net.js`: the set of `"<code>#<id>"`, in memory, cleared in `fresh()` = leaving or a new room); a result with an `id` is answered `resultAck` once it is applied (`applyOnlineResult` went through), also one applied before; the Room keeps the others and sends them again at each rejoin.
  - **Economy events.** `hooks.econ` (`onEcon`) applies this kid's `econ` events (a star's coins, a spent kiss, kit or glove) straight into the saves (`applyGameEvent`), each `(rd, id)` once and in order, then `econApplied` sends `econAck` (at most every 250 ms; `flushAcks` also on `backToRoom`).
  - A result of the level on screen shows the win screen (or the lose screen, for a loss).
  - A **late** result (`late: true`, or the kid is not playing that level) is applied at once; then, if the Room is running a level, a toast "From the level you missed: +N coins" shows and the next frame starts that level (`roomState.round`), else the result screen opens.
- **No flash before the win screen.** The Room sends the lobby `roomState` and the live result right after it, so `onlineTick` does not end the level on a lobby phase at once: it stamps `play.lobbyAt` and keeps the level on screen.
  The result ends it itself; only after `CFG.ONLINE.RESULT_WAIT` (2 s) with no result does the tick end it. A lost connection, `net.error`, `removed` or an idle socket still end it at once.
- **A friend left on the win screen.** While `ui.onlineResult` is up, no level is on this device and the Room runs one, `nextOffer` sets `ui.onlineNext` and `ui/online.js` `drawNextStarted` draws the card "{name} started the next level!"
  with a `CFG.ONLINE.JOIN_COUNTDOWN` (5 s) countdown, Join and Leave.
  At 0 or on Join `backToRoom` runs and the next frame starts his level (his hero is never left idle); Leave leaves the room and goes home. B / Q / Escape / the system Back (`toMap`) answer Leave, Enter / A / Start answer Join.
  `RESULT_WAIT` and `JOIN_COUNTDOWN` are in `CFG.ONLINE` (a change moves `CORE_BUILD`).

### Lobby and sharing

- The room's two steps (`ui.online.step` for the owner, `roomState.step` for a friend): on step 1 the owner taps a world chip (its next unplayed level) or a level of the chosen world, then Invite friends → (Start when friends are in already). A friend has no map, only the level's card.
- The share control is saved as `online.share` and sent as `setShare` (and with `create`); `shareChanged` is a toast for everybody (`hooks.share`).
- `myHeroes()` (`level.js`) is the Little Ones this device plays (online his one hero, never `littles[0]`) and feeds the phone buttons (🩹, 💋), the glove badge and the stock badges (`gloveLeft`).
- **Share** (Web Share / copy link) is behind the parents' gate (`parentGate`). The link `…/?room=CODE` is read by `initOnline` and opens the join only when `main.js` is past the first-run screens (language, intro).
- **Save:** the field `online` = `{ name: { adj, animal }, share }`. The picked name is written by `setOnlineNameField`; `share` = the percent for friends, 0…100 in steps of 10, written by `setOnlineShareField`, read by `onlineShareField` as `SHARE_DEFAULT` when missing or damaged. Typed local names are never sent.
  See [Save data](saves.md#save-data).

### The service worker

`sw.js` never answers a request to another origin (the online server included: `if (!local) return`): the page talks to the server directly, nothing of it is cached or remembered by the worker.

## Test-only hooks

The Room and the Worker honour them **only when `TEST_HOOKS=1`** (passed by `tests/online/harness.mjs`).
`wrangler.toml` declares no `TEST_` var, no `DEV` and no `IP_SALT`; `tests/online/hooks-off.test.mjs` checks that, and that a server started with `TEST_HOOKS=0` ignores them.

- **Messages:** `_win` (end the level now as a win with given hugs and stars), `_lose` (the players' 3rd rest now: the loss beat starts and the level is lost after `CFG.LOSE_BEAT`; the same counts; `forceLoss` in `sim.js`, both through `FORCE_END` of `room.js`), `_failSettle` (the next settle throws once; with `"map"` the next afterWin does), `_storageFail` (every write and alarm of this Room is refused; `"off"` ends it),
  `_stall` (the step loop stops, only the alarm can end the level), `_calm` (a world that does nothing to the kid: no items, the others at rest, Dad stunned), `_star` (a star `dx`, `dy` px from the kid; with `step` the Room steps once at once), `_resume` (starts the step loop again after `_stall`),
  `_rewind` (what the lag compensation would use for this kid now), `_findHere` (see "Found stickers online").
- **Per-request:** `?_ip=` (a fake client address for the limiter), `?_codes=` (the codes to try, in order), `?_throw=limiter,room,stats` with `&_msg=cap|daily` (a Durable Object call fails as the platform's refusals do).
- **Variables** (every numeric one is read through `testNum` of `limits.js`, which ignores it without `TEST_HOOKS=1`):
  - Failures: `TEST_DO_THROW=stats` (the Room's calls to Stats fail), `TEST_STORAGE_FAIL` (a comma list of `write_room` / `alarm_room`: refused from the Room's first moment).
  - Limits and timings: `TEST_ROOMS_PER_MIN`, `TEST_ROOMS_OPEN` (lift the room limits; the browser tests make a room each from one address), `TEST_PLAY_IDLE_TTL`, `TEST_PLAY_MAX`, `TEST_LOBBY_WRITE_MS`, `TEST_COUNTS_SEND_MS`, `TEST_STATS_FLUSH_MS`,
    `TEST_REJOIN_TIME`, `TEST_EMPTY_TTL`, `TEST_IDLE_TTL`, `TEST_HELLO_TIMEOUT`, `TEST_QUICK_DROP`, `TEST_SPEED` (game clock multiplier).
  - Behaviour: `TEST_AUTO` (the core's autopilot plays the kids), `TEST_ENFORCE` (the Full game rules on), `TEST_COMPAT` (a server older or newer than the client), `TEST_NO_CATCHUP` (the adaptive queue off),
    `TEST_CATCHUP` (a starved test machine must not make the Room lose game time or shed steps).
- A test server logs `write_room` and `alarm_room`, so a test can count a Room's writes and alarms.

## Tooling and tests

- `npm run online:dev` = `wrangler dev --local --port 8787 --var DEV:1`.
- `npm run test:online` = `node --test --test-concurrency=1 "tests/online/*.test.mjs"`.
  - Units with no server: `protocol`, `snapshot`, `predict`, `sim`, `core-portable` and the like.
  - Tests against the real Worker (`server`, `life`, `owner`, `owner-frozen`, `play`, `result`, `rewards`, `gear`, `hosting`, `hooks-off`, `core-build`, `review-lobby`, `fake-clients`, ...) go through `tests/online/harness.mjs`:
    `startServer({ vars })` starts `wrangler dev --local` on free ports with its own `--persist-to` folder and waits for `/health`; `restart()` kills it and starts it again on the same state (= a deploy or an eviction); plus a small WebSocket client.
- Browser side: `tests/online.spec.js` (Playwright: the menu, the lobby, the result screen, errors and offline, and "against the real Worker …": several contexts against a real Worker), `tests/online-compat.spec.js`, `tests/online-feel.spec.js`.
- CI: the `online` job of `tests.yml` runs `npm ci --prefix online` + `npm run test:online`.
  `wrangler` is installed (`npm ci --prefix online`) only in the shard whose list holds `online.spec.js` or a real-Worker test (`node scripts/shards.js list <n>`); a missing wrangler there is red, never a skip.
  A rollback ref from before `online/` existed has no `online/` folder and skips both steps.
- `npm run setup` also runs `npm ci --prefix online`; Dependabot watches `/online`.
- `scripts/fake-clients.js`: see [Tests and CI](tests-ci.md#tests-and-ci).
