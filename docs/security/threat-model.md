# Threat model — BeBeBe Atrapar (draft, SPEC-057 step 2)

Status: **draft**, written from the code at `master` e19f09a (+ SPEC-057's branch) and from the checks of `reports/prerelease-checks-2026-12.md`. The area reviews
(`docs/reviews/2026-12-prerelease.md`) and the triage may add or change entries; the final version is part of the release gate (`docs/process/release-gate.md`).
Scope: what exists today — the web game and PWA, the online Worker, the saves, the service worker, the scripts and CI. The Android wrapper and the purchase
(SPEC-054 / 055 / 056 / 061) do not exist yet; their entry points are listed in section 4 as "later" so the gate of SPEC-056 can extend this file.

How to read it: every entry point names who can reach it, the defence (file:line, test), and the **risk that stays**. A risk has an id (`R…`, section 5) and a first
severity guess; the decision (fix, spec, accept) is made in the triage of SPEC-057, not here.

## 1. What we protect

| # | Asset | Why it matters | Where it lives |
|---|---|---|---|
| A1 | **A child's save** — progress, coins, stars, wardrobe, picked online name, language, settings | Kids' work (hours of play). Hard rule 7: one save key and its copies, fields only ever added. Losing it is the worst thing the game can do to a child. | the device only (`localStorage` through `src/client/storage.js`); never sent anywhere; moved between addresses only by the `#move=` fragment or the parents' code |
| A2 | **A child's privacy** — no account, no typed name, no address, no analytics | The audience is children; the privacy text of the future policy is written from `docs/server-privacy.md` | nothing leaves the device but the room traffic (picked-name indices, outfit, gear counts, entitlement claim); the server logs event names and numbers only |
| A3 | **The online rooms** — a session of 1–5 kids with their friends | integrity of the lobby and the level; a room must not be taken over, emptied or frozen by a stranger; nothing frightening reaches a child (no free text, no chat: names are two indices into word lists) | Room Durable Objects (`online/src/room.js`) |
| A4 | **The server's cost and availability** | Cloudflare Workers + Durable Objects are billed by requests and duration; a script must not turn one phone's budget into a bill or take the rooms down for the kids | `online/` (Worker, Room, Limiter, Stats); the site is static files (free requests) |
| A5 | **The future entitlement** (the Full game) | SPEC-055: a purchase must not be forged or shared by editing a flag | today a client-held record (`src/client/entitlement.js`, the save's `entitlement` field) and a claim in `hello` / `POST /rooms` |
| A6 | **The release channel** — the deploy token, the secrets, the repository, the site's files | a tampered site reaches every kid at once; a leaked `IP_SALT` / `METRICS_KEY` / deploy token lets someone act as the operator | GitHub Actions secrets, Cloudflare secrets (SPEC-014, SPEC-053) |
| A7 | **Kid-friendly content** | nothing from outside may put text, markup or pictures on a kid's screen | `innerHTML`-free client; CSP |

## 2. Who might cause harm

| Actor | Can | Cannot (by design) |
|---|---|---|
| **T1 A curious kid** (or a sibling) on the device | open devtools, use `window.__bb`, edit `localStorage`, add URL parameters, paste a code | reach another child's device; harm anyone but his own game (the save is client-side) — except through the online room (a tampered client, T4) |
| **T2 A griefer in a room** who knows the room code (a link was shared, a code was guessed) | join as a guest while slots are free; hold slots; flood the room with valid messages; stay silent; leave and come back; try owner-only messages | act as the owner (`ownerKey` is one-time, owner-only messages are refused), see anything but picked names and looks, read another room |
| **T3 Someone scripting the Worker** (no browser, no `Origin`, many IPs) | call `/health`, `POST /rooms`, `/ws` at will; send any bytes; rotate addresses (IPv6) | beat the per-socket message limit or the message validation; read another kid's token (only its hash is stored) |
| **T4 A tampered or old client** | send valid-looking messages with false claims (entitlement, map, gear), rejoin without its token, speak an old protocol | make the Room accept a field outside its schema (every message is rebuilt from its own fields in `protocol.js`) |
| **T5 A malicious link or page** | send a kid a link with `?room=`, `?server=`, other parameters, or a `#move=` fragment; make a page navigate to our address (in an iframe or popup) | run script in our page (no `innerHTML`, CSP `script-src` hashes), frame us (`frame-ancestors 'none'`), open a socket to any host but ours (`connect-src`) |
| **T6 The supply chain / CI** (a dependency, an action, a leaked token) | publish code to the repository's pipelines | — handled by SPEC-053 (pinned actions, `audit`, OSV, Semgrep, gitleaks; `docs/process/maintenance.md`), not repeated here |

Out of scope: a compromised Cloudflare or GitHub account, malware on the device, a rooted phone, and the grown-up who owns the device.

## 3. Trust boundaries (what is believed)

```
 device (trusted by itself only)                         network                    Cloudflare
 ┌───────────────────────────┐                                                  ┌──────────────────────────┐
 │ page = index.html + src/  │ ── GET (static, CSP header, no-cache shell) ──▶  │ site Worker `play`       │
 │ save in localStorage      │                                                  │ (assets only)            │
 │ service worker (sw.js)    │ ── POST /rooms · wss /ws?room= · GET /health ──▶ │ Worker → Limiter → Room  │
 └───────────────────────────┘                                                  └──────────────────────────┘
```

- **The client is not trusted by the server.** Every client message is parsed and rebuilt from its type's own fields (`online/src/protocol.js:166`); sizes, ranges and
  enumerations are checked; counts are clamped to the shop's maximums; the owner's map and entitlement are **claims** the Room uses to choose what the room may play
  (`room.js` `hostEntitlement`, `fixLevel`). A false claim lets a tampered client play what it could play anyway on its own device; it gives it nothing of another kid's.
- **The server is trusted by the client** only as one of three configured addresses (`CFG.ONLINE.SERVERS`); a URL parameter cannot name another host (`net.js:55`).
- **The save is trusted by the client**, after the schema (types and ranges defaulted, unknown fields kept as data, loading never throws).
- **The device owner is trusted** with his own save and entitlement until SPEC-055 puts a receipt check on the server.

## 4. Entry points

"Test" names the checks of SPEC-057 step 2 (`tests/online/fuzz.test.mjs`, `abuse.test.mjs`, `tests/input-surfaces.spec.js`, `tests/sw-hardening.spec.js`, `scripts/soak.js`) or
an older test that already covers it.

### 4.1 The online Worker (`online/src/`)

| ID | Entry point | Who reaches it | Defence | Risk that stays |
|---|---|---|---|---|
| E1 | **WebSocket messages** (16 client types of protocol v1: `hello`, `setLook`, `setName`, `setGear`, `setProgress`, `setLevel`, `setShare`, `setStep`, `lock`, `remove`, `start`, `input`, `netdebug`, `leave`, `mismatch`, `ping`) | anyone with a room code who has said `hello` (T2, T3, T4) | one parser for everything (`protocol.js:166-181`): text only (binary → `badMessage`), ≤ `MAX_MSG` 2048 **bytes** (`tooBig`, close 1009; `:170-171`), JSON → plain object with a string `type` that is an own key of the table (`Object.hasOwn`, `:175`), unknown fields dropped, ranges and enumerations checked, vectors clamped; 60 messages/s per socket then close 1008 (`room.js:343`, `limits.js:50`); owner-only types refused with `notOwner` (`room.js:367`, `protocol.js:159`); a second `hello` is `badMessage` (`room.js:239`); a socket that never says `hello` is told and closed after 10 s (`room.js:104,172`). **Tested:** `fuzz.test.mjs` — 16 types × random / mutated / truncated / oversized / wrong-type / nested / binary messages, floods within and over the limit, frames up to 4 MB: no crash, no stuck room, every answer the specified one | R3 (a valid message flood costs a broadcast to ≤ 5 sockets each), R4 (a running level never ends by itself), R9 (the fixed one-second window lets 2×60 through at a boundary) |
| E2 | **WebSocket upgrade** `GET /ws?room=CODE` | anyone | `Origin` check (`worker.js:89`, `limits.js:21`: a stranger's page is refused at the upgrade — `abuse.test.mjs`); per-IP join limit 20/min counted **before** the room lookup, for existing and missing codes alike (`worker.js:124`, `limiter.js`); the code must be 5 characters of the 31-letter alphabet, else `roomNotFound` (`:126`); the Room refuses a full room, a locked room, a banned token | R1 (limiter keyed by the whole address), R2 (24.8-bit code space), R5 (slot holding) |
| E3 | **`POST /rooms`** | anyone (a script has no `Origin`; a browser page of another site is refused) | `Origin` check; body ≤ 256 characters (`worker.js:68`); `compat` version must equal the server's (426 / 409); `entitlement` claim must pass `canHost` when enforced (403); per-IP 5 rooms/min (`:117`); a live code is never reused (`create` returns null; 5 tries then 503) | R1, R4 (rooms made are free until idle 900 s / empty 120 s; a level in play never closes), R6 (the entitlement is a claim) |
| E4 | **`GET /health`** | anyone | answers `{ ok, protocol, core, compat, sha }` — no room, kid or address data | none (what the server runs is public by design: the release train reads it) |
| E5 | **`GET /metrics`** | operator | 404 unless `METRICS_OPEN=1` (dev, staging) or the secret `METRICS_KEY` (≥ 16 characters) in `X-Metrics-Key`, compared in constant time (`worker.js:42-52`); counts only | a staging that is open leaks counts only (accepted) |
| E6 | **CORS preflight and headers** | browsers | the allowed origin is echoed with `Vary: Origin`; others get 403 before any work | none |
| E7 | **Test hooks** (`TEST_HOOKS=1`: `?_ip=`, `?_codes=`, `_win`, `_calm`, `_rewind`, `_star`, `TEST_*` timings) | whoever can set a Worker variable | never in `wrangler.toml`; a deployed Worker without `IP_SALT` refuses (500) instead of limiting by a public salt (`worker.js:101`); `hooks-off.test.mjs` proves each hook is dead without the variable; the Semgrep rule `bebebe-test-hook-branch-has-no-else` (SPEC-053) | R10 (one wrongly set variable switches off the rate limit and adds a force-win message) |
| E8 | **Room identity** — the session token, the owner key | the kid who got them | random 24 bytes, stored only as SHA-256 (`room.js:245`, `docs/server-privacy.md`); the owner key is shown once to the creator and cleared when he joins; a token is bound to one room; after `REJOIN_TIME` (60 s) the slot and token are forgotten; `remove` bans the token's hash (≤ 200) | R5 (a removed kid comes back without a token), the token is a bearer secret (a second socket with it replaces the first: tested) |
| E9 | **Limiter** (per-IP counters, memory only) | the Worker | named by `SHA-256(IP_SALT \| UTC day \| IP)`; the address is never stored or logged | R1 |

### 4.2 The client

| ID | Entry point | Who reaches it | Defence | Risk that stays |
|---|---|---|---|---|
| E10 | **URL parameters** — 11 are read: `phone`, `standalone`, `sim`, `perf`, `full`, `server`, `lag`, `jitter`, `netdebug`, `room`, `app` (`input-surfaces.spec.js` keeps the list exact). There is **no `?debug` switch**: in production every one of them works | T1, T5 | each parameter is compared with a fixed value or clamped (`lag` ≤ 2000, `jitter` ≤ 1000); `server` is checked with `Object.hasOwn` against `CFG.ONLINE.SERVERS` (`net.js:55-64`) so a link cannot name a host; `room` is cleaned to the alphabet (`ui/online.js:80`, `cleanCode`); nothing is written to the page as HTML. **Tested:** hostile values (markup, NUL, `__proto__`, `constructor`, huge, repeated, arrays) — no error, `Object.prototype` untouched, bounds held | R7 (`?room=` joins the room by itself: a crafted link sends a kid to a stranger's room), R6 (`?full=0|1` while `CFG.MONETIZATION.debugParam` is true), `?sim=1` blanks that page only |
| E11 | **`#move=` fragment** (the move from the old address, SPEC-014 AC 13) | T5 (a link) | read once, removed from the address at once; prefix, base64url, FNV checksum, root shape, version ≤ 1, ≤ `MOVE_MAX` 64 KB of JSON (`move.js:38-60`, `save.js:495`); a device with progress asks behind the grown-ups' gate; the import goes through the normal loaders (types defaulted, unknown fields kept as data) and a `-before-import` copy; the device keeps its own entitlement and quality (`save.js:425`). **Tested:** valid-checksum hostile payloads (prototype-pollution keys everywhere, wrong types, out-of-range numbers, 60 KB strings, markup, 30 000-deep nesting, 1 200 unknown worlds, forged entitlement, newer / invalid version) — no throw, no pollution, a playable game, a valid stored save | the checksum is FNV, not a signature (anyone can make a valid one): a crafted link gives a fresh device a chosen save (R8, accepted: a save is the player's own data) |
| E12 | **The stored save and its copies** (`bebebe-save`, `-backup`, `-session`, five snapshots, `-broken`) | T1, a bug, a full disk | `validSave` + schema per field; a broken main save is kept unchanged in `-broken`, the newest valid copy is loaded, else a fresh start with a note; loading never throws (`save.js:316-361`); writes only through `save.js`. **Tested:** 15 shapes of a corrupt main save, each copy corrupt in turn, everything corrupt | R8 (a numeric string is accepted as a number: harmless) |
| E13 | **The parents' code** (paste on the grown-ups page) | a grown-up | the same `readCode` as `#move=` but with no size cap (it is typed or pasted by the owner of the device; behind the grown-ups' gate) | a multi-megabyte code fills `localStorage` (self-inflicted; the game then plays from memory with a note) |
| E14 | **`window.__bb`** and the test doors (`__bbSaveBackend`, `__bbOnlineUrl`, `__bbSeed`, `__bbQuality`, …) | any script of our own origin; T1 in devtools | no third-party script and no `innerHTML`/`eval` in the client (checked by `input-surfaces.spec.js` and the Semgrep rules); CSP `script-src 'self'` + two hashes (`index.html:5`, `scripts/csp.js`) and `frame-ancestors 'none'` in the header; `__bbOnlineUrl` works only for `server=local`; `entitlement.set("full","test")` needs `debugParam` | R6 (`__bb.entitlement.set("full","store")` and an edited `entitlement` field are accepted by the client), R7 (cheating on one's own device is possible and is not defended) |
| E15 | **The service worker** (`sw.js`) | navigations (T5 can cause them), the page's own requests, page messages | answers only its own origin (`sw.js:402`); a versioned module is cache-first and never written at runtime; an unversioned `src/` URL is network-only; the online origin is never cached (`pwa.spec.js`, `sw-hardening.spec.js`); the update, rollback and half-installed paths are tested (`pwa.spec.js`, `sw-hardening.spec.js`: rollback to the previous build and forward again downloads nothing) | R11 (the shell is cached under every query string a navigation carries: ~22 KB a time) |
| E16 | **The page's own network** | the game | `connect-src` lists the three online servers (the header policy drops `localhost`); no other host is requested (`tests/offline.spec.js`, `tests/csp.spec.js`) | the committed **meta** policy still allows `localhost:8787` (the installed app will have only the meta policy: SPEC-054 must decide) |

### 4.3 Later (named so the gate of SPEC-056 extends this file)

| Entry point | Where it will be | What to add |
|---|---|---|
| `/verify` (receipt check, SPEC-055) | the Worker | replay, forged token, rate, the key in a secret, the entitlement in `hello` becoming a signed proof; **R6 ends here** |
| The Android wrapper (SPEC-054) | Capacitor WebView | origins (`capacitor://localhost`, `https://localhost` are already allowed by `CFG.ONLINE.ORIGINS`), no `_headers` (meta CSP only), deep links with `?room=`, the update path of SPEC-061, `file:`-like origins for `#move=` |
| Dependabot / release pipeline | GitHub | SPEC-053; the Play signing key is a new asset (A6) |

## 5. Risk register (first severity guesses, to be decided in the triage)

Severity guess: **H**igh / **M**edium / **L**ow, from impact on a child or on the service × how easy it is.

| Id | Risk | Evidence | Guess | Fix idea (not decided) |
|---|---|---|---|---|
| R1 | The per-IP limits are keyed by the whole address: an IPv6 /64 gives an attacker 2^64 addresses (3 addresses of one /64 made 60 guesses in a minute); a classroom behind one NAT shares one budget of 20 joins/min | `abuse.test.mjs` "KNOWN LIMIT: the join limiter is keyed by the whole address" | M | key IPv6 by /64; consider a looser limit for known school NATs or per-room join throttles |
| R2 | Room codes are 24.8 bits. One address: 28 800 guesses/day — one specific room in ~1.4 years, any of 1 000 live rooms in ~12 hours, of 10 000 in ~1.2 hours (and IPv6 rotation multiplies it). A hit lets a stranger join as a guest (four slots) unless the room is locked | `abuse.test.mjs` "room codes" | L–M | 6-character codes or a per-room join throttle; show the lock earlier |
| R3 | A valid-message flood: 60/s per socket × up to 5 sockets; each lobby change broadcasts to every socket and the writes are debounced to 250 ms | `fuzz.test.mjs` floods | L | accept |
| R4 | **A level that is running is never closed by the idle TTL** (the alarm closes only a lobby, `room.js:175`), so one socket that starts a level and stands still keeps a Room Durable Object running its 60 steps/s timer and 20 snapshots/s for as long as the connection stays open; 5 rooms/min/IP can be made (more with IPv6 rotation). Reproduced: 9 s with a 3 s idle TTL, still `play` | `abuse.test.mjs` "KNOWN LIMIT (the review's HIGH candidate…)" | **H** (cost, availability) | close a level with no `input` from any kid for N seconds; cap the rooms per IP that are in play |
| R5 | Slot holding. A kid who acted and dropped holds his slot 60 s (4 joins a minute from one address keep a room's four guest slots full for ever); a kid who says `hello` and goes silent holds it as long as his socket stays open (no heartbeat); a **removed** kid who reconnects without his token joins as a new kid (only lock + remove keeps him out) | `abuse.test.mjs` hello-then-drop tests, "KNOWN LIMIT: a removed kid…" | L–M | server-side idle kick for a socket with no message for N seconds; a `ban` that survives a token loss is not possible without an identity — document it; "lock" is the answer |
| R6 | **The entitlement is a claim** until SPEC-055: a `full` claim in `hello` / `POST /rooms` is believed (and the room rules follow the owner's claim); the client keeps a `store` record in the save that an edit or `__bb.entitlement.set("full","store")` creates; `?full=1` works while `debugParam` is on (it is on in the web build) | `abuse.test.mjs` "KNOWN LIMIT (until SPEC-055)", `input-surfaces.spec.js` parameter table | accepted now (the beta enforces nothing); **H the day `enforce` is turned on without SPEC-055's check** | SPEC-055: server-verified receipt → signed proof; `debugParam` off in every enforcing build |
| R7 | `?room=CODE` joins the room by itself once the home screen is up (`main.js:144`): a crafted link sends a kid into a stranger's room. What he can meet there: picked names and outfits, no text, no chat | `input-surfaces.spec.js` "?room= is the invitation link" | L | ask once ("Join K7QX2?") behind a tap |
| R8 | `#move=` and corrupt saves: the FNV checksum is not a signature, so a link gives a fresh device a chosen save; a numeric string is read as a number (`"coins":"9999"` → 9999). No throw, no pollution, no change on a device with progress without the grown-ups' choice | `input-surfaces.spec.js` | L | accept |
| R9 | The message window is fixed (1 s from the first message): 2×60 messages pass at a boundary | `limits.js:50` | L | accept or sliding |
| R10 | `TEST_HOOKS` in the Worker's code: if the variable were ever set on a deployed Worker, `?_ip=` switches the rate limit off and `_win` forces a win | `hooks-off.test.mjs`, SPEC-053 Semgrep rule | L (needs a deploy mistake) | keep both guards |
| R11 | The service worker stores the shell under the **full request URL**, so every distinct `?query` a navigation carries adds a copy of `index.html` (~22 KB) to the cache; another site can cause navigations to our origin (iframe, popup) | `sw-hardening.spec.js` "a navigation with a query string…": 8 queries → 8 new entries | L | `put` under the scope root key |
| R12 | Memory in the local server grows with the number of addresses seen (about 55 KB per fresh address: a Limiter object each) — **not observable on Cloudflare, which evicts idle objects**; room-level floods (22 MB of garbage in 60 s) leave the working set flat | `fuzz.test.mjs` | L | none |
| R13 | The committed meta CSP lists `localhost:8787` and the installed app will have only the meta policy | `index.html:5`, `scripts/csp.js` | L (for SPEC-054) | strip localhost in the app build |
| R14 | Security headers beyond CSP / frame / cache are not set on the site (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`); the site sets no cookie and loads nothing third-party | `scripts/site.js:34-38` | L | add them to `_headers` |

## 6. What this draft did not check

- The area reviews of SPEC-057 (code, architecture, security per area): their findings are added to this register when triaged.
- Cloudflare's own limits and prices (`docs/server-capacity.md`) against R1 / R4: a cost estimate of an attacker who rotates addresses is not made.
- The behaviour of the Worker on Cloudflare itself (the checks run on `wrangler dev --local`: workerd, the same runtime, but no real edge, no real eviction).
- WebKit / iOS Safari: the client tests run in Chromium.
