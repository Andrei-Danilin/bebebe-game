# Pre-release deep checks, 2026-12 (SPEC-057 step 2)

Branch `SPEC-057-prerelease-review` off `master` e19f09a. Machine: Windows 11, Node v24.12.0, Chromium 159 (Playwright 1.65.1), Intel UHD GPU (ANGLE / D3D11), wrangler 4.169.0 (`wrangler dev --local`: workerd, no real
edge). Every number below was measured in this run; every test is a file in the repository (names in the table). Nothing in `src/` or `online/src/` was changed in this step: where a check found a
real defect, the test asserts today's behaviour (named "KNOWN LIMIT") or is marked `test.fail` with the note, so the triage decides.

| # | Check | Files | Result |
|---|---|---|---|
| 1 | Protocol fuzzing (16 message types) | `tests/online/fuzz.test.mjs` | pass — no crash, no stuck room, limits as specified; see 1 |
| 2 | Abuse tests | `tests/online/abuse.test.mjs` | pass — 6 limits recorded, 1 reproduced HIGH candidate (R4) |
| 3 | Client input surfaces | `tests/input-surfaces.spec.js` | pass — 21 tests; **1 defect**: `progress.owned.constructor` as an **array** makes `loadSave`, `importSave` and the `#move=` import throw (review 6.3, SPEC-066; three `test.fail` tests that flip there); 1 design note (R7) |
| 4 | Service worker | `tests/sw-hardening.spec.js` | pass — 1 LOW defect found (R11, `test.fail`) |
| 5 | Soak, 30 minutes | `scripts/soak.js` → `reports/soak-2026-12.md` | **borderline** — GPU memory, listeners, meshes flat; JS heap +8 % (one world +10.5 %) and creeping; JS frame cost inconclusive; see 5 |
| 6 | Licences | — | no incompatible licence; 2 open facts for Andrei |
| 7 | Threat model draft | `docs/security/threat-model.md` | written, 14 risks (R1–R14) |

## 1. Protocol fuzzing

**What runs.** `tests/online/fuzz.test.mjs` starts the real Worker (`wrangler dev --local`, `TEST_HOOKS=1`), opens 6 sockets in 6 rooms from fake IPs (a new fake address for every connection, so the per-IP limits do
not get in the way; they are tested in 2), and sends, one at a time with a `ping` marker after each so the answer can be matched, `FUZZ_ITER` messages per type (default 25; 16 types = 400 messages; the long runs below used 1 000 to 3 000). The
generator (fixed seed `FUZZ_SEED` 20261201) makes, per message: a valid one, a mutated one (1–3 fields replaced by `null`, booleans, `0`, `-1`, `2^31`, `2^53`, `1e300`, `Infinity` / `-Infinity` / `1e-999` as number texts,
an imprecise 30-digit integer, strings with NUL / lone surrogates / markup / `__proto__` / `constructor`, arrays, nested objects up to 60 deep, a `{"__proto__":…}` own key), a message with a field removed, a truncated
one, one over the size limit (ASCII, and a few characters but over 2 048 **bytes**), a binary frame, a wrong-shape JSON (`null`, `[]`, `7`, `{"type":123}`, `"__proto__"`, `"constructor"`, `"toString"`, `"PING"`, …),
a deeply nested one (100–380 levels, under the size limit, in the fields the validators read), `[` × 2 000, and plain garbage. Every few messages the owner also sends a valid `start`, so levels run while the
garbage comes. After each message the test checks the answer against the **pure parser** (`parseClientMessage`) for mutated and valid messages and against the exact code for constructed ones (`badJson`,
`tooBig` + close 1009, `badMessage` for binary frames); a message the validator accepts must never be answered with a wire error; a socket the Room closes comes back with its token or in a new room.

After the run: `/health` answers; no close code 1011 / 1006 / 1005 (a Room that threw); the Worker printed no exception; every fuzzed room still answers a `ping` and tells a newcomer a sane `roomState` (or says why
he cannot join); a fresh room with two kids starts a level, gets snapshots, and ends it with a result.

**Default run** (`npm run test:online`; the file takes 34 s for the fuzz and 24 s for the memory check, plus the server start): 1 602 messages in 23 s over 6 sockets, 196 reconnects, 7–8 rooms; answer time of message + ping on a quiet machine p50 30 ms, p95 89, p99 134, max 179, no exchange over 3 s. By kind: valid 397, mutated 325, truncated 147, binary 151, wrong-shape 107,
nested 91, oversize 69, oversize-in-bytes 54, nested-array 63, garbage 71, field-removed 127. Answers: `badMessage` 612, `badJson` 281, `tooBig` 123 (every one followed by close 1009), `unknownType` 38,
`badPhase` 49, `badSlot` 24; closes 1000 "leave" 69, 1008 "updateRequired" 4 (a mutated `hello` that changed the protocol or compat number: specified). `/metrics` counted 1 026 protocol errors. **Anomalies: none.**

**Floods.** 3 s at 50 messages/s: nobody closed, every `ping` answered. A burst of 300: closed with 1008 "rate" after 60 answers. 100 binary frames in a burst: `badMessage` and then 1008 "rate". An oversized text:
closed with 1009 at once, the 20 that follow are ignored. Frames of 2 049 B, 64 KB, 1 MiB, 1 MiB + 1, 4 MiB: all answered `tooBig` and closed 1009 (the Worker receives the text before it looks at its length, so a megabyte is read once). Twelve sockets that say nothing are all told `badMessage` after HELLO_TIMEOUT (3.0 s on the test server; the close handshake of a hibernating
socket can take longer in wrangler: `review-lobby.test.mjs` says the same); a flood of twelve hellos fills exactly the four free slots, the rest get `roomFull`; a second hello on a joined socket is `badMessage`.

**Long runs.**

Four long runs with the same generator (`FUZZ_ITER` per type; the machine was shared with other work, which matters for the stalls below):

| Run | Messages | Time | Reconnects / rooms | Closes (all expected) | workerd working set | Verdict |
|---|---|---|---|---|---|---|
| A, `FUZZ_ITER=3000` | 48 000 | 1 206 s | 5 625 / 21 | 1009 tooBig 3 324, 1000 leave 2 210, 1008 updateRequired 88, 1008 serverOlder 3 | 62 → 375 MB; flat (375 → 375 MB) while one room took 22 MB of garbage in 60 s | no crash, no 1011 / 1006; the test then hit its own 20-minute timeout, so its final checks did not run (the budget is now proportional to the run) |
| B, `FUZZ_ITER=1500` | 24 000 | 551 s | 2 875 / 16 | 1009 1 744, 1000 1 089, 1008 42 | 114 → 275 MB | 8 "anomalies", all within 40 iterations of each other **while I ran a Semgrep scan on the same machine** (every room answered late at once) — the run was repeated |
| C, `FUZZ_ITER=1000` | 16 002 | 461 s | 1 880 / 15 | 1009 1 116, 1000 740, 1008 24 | 113 → 204 MB (at 2 500 of 2 667 iterations) | answer time of message + ping: **p50 82 ms, p95 246, p99 405**, max 9 962; no 1011 / 1006; **the Worker printed no exception**; 3 anomalies, all stale answers right after a global stall (below) |
| control, valid pings only | 24 000 | 316 s | 0 / 6 | — | **66 → 67 MB, flat** | 23 exchanges over 3 s (max 6.1 s), simultaneous in every room — the stalls are not caused by the fuzz |

*Stalls.* In run C and in the control, every room of the local server stopped answering at the same moment for 4–10 s, a few times in 5–8 minutes (for example 17:54:44: four rooms, 6.2 s; 18:03:08: five rooms, 4.1 s). A level
costs the Worker little (measured: a room in play uses about 5 ms of CPU per second of wall time, 6 rooms 44 ms; `makeGame` ≤ 120 ms, a step 0.5 ms median / 2.8 ms max, a snapshot ≤ 1 ms), so the cause is the machine or
the local dev mode of workerd, not a room. The test therefore gives every message 30 s and counts a late answer; only no answer at all is a stuck Room.

*Memory.* The working set rises about 55 KB per **new fake address** (every connection of the test comes from a new address, so a Limiter Durable Object each; the control with 6 sockets and no reconnects stays at 66 MB).
The local server keeps idle Durable Objects; Cloudflare evicts them. In production the same churn costs requests, not memory.

*What the default run keeps checking* (`npm run test:online`, `FUZZ_ITER` 25): the same assertions on about 400 messages in about 10 s. The runs above are from `FUZZ_ITER` 100 and more; the default was lowered in the review fixes to keep the `online` job short, and every session has its own generator, `mulberry32(FUZZ_SEED + id)`.

**Memory: what could and could not be observed.** Observable: the working set of the workerd process (Windows `Get-Process`, via the listening port), sampled at the start, during and after. It stays flat while one
room is flooded (22 MB of 2 KB garbage in 60 s over 5 sockets: 375 → 375 MB in the first long run, 251 → 253 MB in the second) and grows only with the number of *different addresses and rooms seen* (about 55 KB per
fresh fake address: a Limiter Durable Object each, plus the socket and the room) — a property of the local server, which keeps idle Durable Objects; Cloudflare evicts them. Not observable from outside: the
heap of one Room, the size of its stored lobby, per-socket buffers. By reading `room.js`: the lobby has a fixed shape (five slots, a validated map, ≤ 200 banned hashes, `held` results bounded by a level's
length and `REJOIN_TIME`), a socket's own state is a rate counter and an attachment, and nothing a client sends is appended to a list without a cap.

## 2. Abuse tests

All in `tests/online/abuse.test.mjs` (15 tests, 4 servers with different `TEST_*` timings: `main`, `dropper` (REJOIN_TIME 6 s, the shipped QUICK_DROP, HELLO_TIMEOUT 2 s; it serves every drop and token test), `enforced`, `idler`). Production numbers are the shipped `CFG.ONLINE` values.

| Question | Expected | Measured |
|---|---|---|
| **Room-code guessing**: code space and uniformity | 31^5 codes, uniform | 28 629 151 codes = 24.8 bits; 124 000 `randomCode()` calls in 1.2 s, first-character χ² under its 99.9 % bound (59.7) |
| the join limit counts every attempt | existing code or not, well-formed or not | 25 attempts from one address: 20 × `roomNotFound`, 5 × `rateLimited`; then the **right** code of a real room is `rateLimited` too (the limit is before the lookup) |
| time to find a room with one address | 20 guesses/min = 28 800/day | one specific room: **1.4 years**; any of 100 live rooms: 5 days; of 1 000: 12 hours; of 10 000: 1.2 hours (expected attempts ≈ space / live rooms) |
| limiter keying | per address | **KNOWN LIMIT:** three addresses of one IPv6 /64 made 60 guesses in the same minute (the key is the salted hash of the whole address, so a /64 has 2^64 budgets) — R1 |
| `Origin` | a stranger's page refused; a script with no `Origin` served | `POST /rooms` and the WebSocket upgrade from `https://evil.example`: 403 / refused; no `Origin`: 200 |
| **hello-then-drop**, a kid who acted (his name) | holds his slot REJOIN_TIME | 6.3 s with REJOIN_TIME 6 s (= 60 s shipped); four such kids from one address (4 joins a minute, limit 20) keep a room's four guest slots full for ever — R5 |
| bare hello-then-drop within QUICK_DROP (5 s) | freed at once | 21 ms; a bare kid who stayed 5.6 s then dropped: held 6.0 s |
| hello and silence (socket open) | — | **KNOWN LIMIT:** four silent kids held four slots for 6.5 s+ with nothing closing them (no heartbeat, no idle kick); the owner's `remove` frees a slot at once |
| **owner-only messages from a guest** (all 7: `setProgress`, `setLevel`, `setShare`, `setStep`, `lock`, `remove`, `start`) | `notOwner`, no change | all 7 refused; `locked`, `share`, `n`, `step`, `phase`, the map and the slots unchanged |
| `remove` | owner only; not himself, not an empty slot | `badSlot` for both; the removed kid gets `removed`, closes 1000; his **token** is told `removed` at the next hello |
| a removed kid reconnecting **without** his token | — | **KNOWN LIMIT:** he joins as a new kid; lock + remove keeps him out (`roomLocked`) — R5 |
| a locked room | token holders back in, strangers out | both as specified |
| **token replay after REJOIN_TIME** | a new kid | slot freed 3.0 s after the drop (REJOIN_TIME 3 s on the test server); the old token then gets a **new** token, none of the old choices, no ownership; a token of room B in room A is a new kid |
| token replay within the time from a second socket | takes the seat | same slot, the first socket closed "replaced" (the token is a bearer secret, by design) |
| the owner key | once | a second hello with the same key, and a wrong key, are plain guests |
| **forged entitlement** (enforcement on in the test server) | accepted until SPEC-055 | `POST /rooms` and `hello` with `free` or none: 403 `needFull`; with a forged `full`: accepted, the host plays a world outside the free ones on his claimed map; a guest's `full` changes nothing; **no `entitlement` appears in any message the Room sends or in a log line** — R6 |
| **a level that never ends** | — | **KNOWN LIMIT, a reproduced HIGH candidate (R4):** an idle lobby is closed after the TTL (3 s on the test server), but a room whose owner started a level and stands still is still in `play` after 3× the TTL, the step loop and 20 snapshots/s running (tick 2 → 304 in 9 s) for as long as the socket is open. The alarm closes only `phase !== "play"` rooms (`room.js:175`) |

## 3. Client input surfaces

`tests/input-surfaces.spec.js` (21 tests: the three `test.fail` tests of the `owned.constructor` array case, one for the stored save, one for a `#move=` link and one for the parents' code, are the one defect of this section; SPEC-066 flips them). "Production" here is the page as the site serves it: **there is no `?debug` switch in this game, so all 11 parameters work in production** — the table is the list of what
each can do. A test fails when a parameter is added or removed without this list.

| Parameter | What it does in production | Hostile values tested | Verdict |
|---|---|---|---|
| `phone=1|0` | phone layout | markup, array form `phone[a]=1`, repeated | harmless |
| `standalone=1` | pretends to be the installed app | NUL | harmless |
| `sim=1` | sim mode: nothing is drawn | `'"` | blanks that page only |
| `perf=1` | frame-time panel | `1%00` | harmless |
| `full=0|1` | overrides the entitlement while `CFG.MONETIZATION.debugParam` is true (**it is true in the web build**) | `2`, NUL | harmless today (nothing is enforced); **must be off in every enforcing build** (R6) |
| `server=` | `local` / `staging` / `prod` only (`Object.hasOwn` on the configured table) | `evil.example`, `__proto__`, `constructor`, `toString`, repeated | never a free address; falls back to `local` / `prod` |
| `lag`, `jitter` | an artificial delay, capped at 2 000 / 1 000 ms | `-5`, `NaN`, `1e309`, `Infinity`, `9999999999` | clamped to 0…cap |
| `netdebug=1` | network panel | `[]` form, NUL | harmless |
| `room=` | the invitation link: **the page joins that room by itself** once the home screen is up | `<img src=x onerror=…>` → cleaned to `MGSRC`; 5 000 characters; line breaks | cleaned to the alphabet, ≤ 5 characters; the socket goes to a configured server only; R7 |
| `app=1` | wording of the update-required screen | markup | harmless |
| `#move=` | see below | | |

Every hostile query: no page error, `Object.prototype` untouched, the game ready.

**`#move=` with hostile data** (checksum valid: the checksum is FNV, anyone can compute it; 64 KB cap held): prototype-pollution keys at every level (`__proto__`, `constructor.prototype` in progress, worlds, owned,
upgrades, seen, outfits, names and the root) — imported (coins 7), **no key reached `Object.prototype`**; wrong types in every field (coins `"9999"` → **read as 9 999**: a numeric string is accepted, harmless); numbers out of
range (`1e999`, `-1e9`, `1e308`, stars 99) → coins 0; negative / fractional coins → 0; a 60 KB name and a markup name and a markup language → stored as data, never shown as HTML; 30 000-deep nesting in an unknown field
→ imported and saved (**not reproducible**: the review's candidate "deep nesting breaks saving" did not fail in Chromium at 30 000 levels in any of 11 places of the save, nor at 2 000 000 levels through the parents'
code; WebKit's JSON may differ, not tested); 1 200 unknown worlds; a **forged `entitlement` and `settings`** → the device keeps its own entitlement (`replaceWith`), the stored save has none; a newer version and
versions `0.5`: refused, nothing changes. In every case: no throw, the fragment removed from the address, a level can be started, the stored save is valid and loads again after a reload. `summaryOf` and
`loadProgress` of each hostile save do not throw (the card on a device with progress).

**Corrupted saves** (15 shapes of the main save, 5 of them also with a valid backup beside; then each of 7 copies broken in turn with 4 shapes of corruption; then everything broken): the game opens in every
case; the broken text is kept unchanged in `bebebe-save-broken`; a valid copy is used (coins 41) and the note shown; with nothing valid it starts fresh with "freshStart"; a broken copy next to a valid main save
changes nothing and shows no note; a 4 MB string, `1e999`, 50 000-deep nesting, `__proto__` keys: no crash, no pollution. Unknown fields of a valid hostile save are written back as plain data.

**Nothing from the network or a save becomes markup or code.** No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function`, string timer in `src/`, `online/src/` or `sw.js` (a scan in
the test; the inline script of `index.html` is clean too). **Semgrep** (installed on this machine, run by hand over `src/ online/src/ scripts/ sw.js`, 197 files): the project rules of SPEC-053 (`security/semgrep.yml`, 7 rules: no `innerHTML` with data, no
`eval`, the WebSocket message must go through `parseClientMessage`, the test-hook branch has no `else`, no PII in logs / console) — **0 findings**. With the registry packs `p/javascript`, `p/nodejsscan`, `p/secrets`
added: 24 findings, **none at ERROR** (all WARNING: `regex_dos` ×14 on literals and on `new RegExp("^[0-" + STARS_PER_LEVEL + "]*$")` in `protocol.js:104,110`, `node_timing_attack` ×2 at `room.js:262-263` (a `===` on
the SHA-256 of a token, not on the token), `join_resolve_path_traversal` ×2 in build scripts, `node_sha1` ×1 in `scripts/serve.js:30` (a folder id), `node_username` ×4 false positives on `characters.js` /
`map3d.js`, `node_insecure_random_generator` ×1 at `src/core/util.js:64` (`vrand`, visual randomness)). 10 rule timeouts of the njsscan pack on this loaded machine (not parse errors).

## 4. Service worker

`tests/sw-hardening.spec.js` (6 tests, 36 s). Already covered by `tests/pwa.spec.js` and cited, not repeated: update with an open tab ("a new worker with other modules taking over a running page…", "a first visit
sees a later update"), "a new shell never loads an old module", old caches removed on a new build, a release with the same files downloads only `index.html` and `sw.js`, a half-installed update, and "an online request is
never served from a cache".

- **Rollback.** An older worker (the previous `SW_BUILD`) installs over the current one, becomes active, its own four caches are complete and the newer caches are kept (the last of each kind), the game starts **offline**
  on it; rolling forward again downloads nothing (only `/` and `/index.html`). Pass.
- **Query-string poisoning of the shell — DEFECT (R11, LOW).** `rememberShell` stores the shell under the request's full URL: 8 navigations with distinct `?query` strings added **8 entries** (158 → 166) to the src
  cache, ~22 KB each. A navigation is the one request another site can make our worker answer (an iframe or a popup), so a page can grow a visitor's cache of our origin. Nothing wrong is ever *served* (the cached shell is
  matched with `ignoreSearch`). Marked `test.fail`; fix idea: `put` under the scope root.
- **No runtime writes.** Fetches of a versioned module nobody precached, with and without a 2 000-character query, an unversioned module, a bogus vendor URL, an icon / manifest with a query, a missing file: **no cache
  changed**. A sprite asked for with an extra query **is** stored under that URL (5 fetches → 5 entries; only the page's own code can ask: documented).
- **Offline with a query:** a shell URL with `?room=…&server=staging&nonsense=<b>` opens the cached game offline with the right `src-hash`.
- **The online origin:** `sw.js` names no `workers.dev` address, no `/rooms`, `/ws` or `wss:`; the fetch handler returns for every other origin (`sw.js:402`); the existing test proves an online request reaches the
  network each time and no cache holds it.

## 5. Soak

`node scripts/soak.js` (not a test, not in CI): 30 minutes, one sample a minute, rendered on the GPU (ANGLE / D3D11, Intel UHD) in Chromium 159 at 667×375 @2× with `?phone=1`, quality pinned to `medium`, the autopilot
playing the six worlds in turn (the same levels every cycle), the menus between, an online room against a local `wrangler dev` every 5th minute. Full table per minute, the verdict and a hand-written reading:
**`reports/soak-2026-12.md`** (data: `reports/soak-2026-12.json`).

| Measure | Cycle 2 → cycle 5 (per world) | Verdict |
|---|---|---|
| three.js geometries | 160–196, no growth (city 194 → 174) | flat |
| three.js textures / programs | 6 / 26–29 from minute 7 on | flat |
| listeners (window, document, 2 canvases / CDP metric) | 40 / 41 in every sample | flat |
| DOM nodes, decoded sprite cache | 170–176; 202 sprites | flat |
| frame interval p95 | 16.7–16.8 ms (60 fps) from minute 2 | flat |
| page errors, the game's error log | none, empty | pass |
| JS heap after GC | mean 17.9 → 19.4 MB, **+8.3 %** (park +10.5 %, city +5.5 %); +0.13 MB/min over the run, not flattened | **borderline: inside ±10 % on average, one world over; a slow creep, cause not found** |
| JS cost of a frame (p95 of the rAF callback) | median of the six 7.9 → 11.0 ms; not monotone per world; shared machine | **inconclusive** (the script's per-world rule says FAIL) |

Pass criteria of the spec (heap and GPU memory flat ±10 %, frame time p95 not growing, no listeners or meshes piling up): GPU memory, listeners and meshes pass; the JS heap passes on average and not in one world, with
an unexplained creep; the frame time is not shown to grow. **A repeat on a quiet machine at the gate is recommended** (what the script cannot tell apart from the other work on the machine). Two follow-up
experiments (one level repeated for 10 minutes, heap snapshots compared at iteration 3 and 10) found +0.3 and +0.85 MB with no single culprit.

## 6. Licences

What ships (`npm run site` → 431 files, 20 MB): the game's own code (`src/`, `sw.js`, `index.html`, `v1-2d/index.html`), `assets/*.webp` (203 sprites), `assets/audio/*.mp3` (64), `icons/`, `manifest.webmanifest`,
and **`vendor/three/`** — nothing else third-party. No font file is shipped (the CSS names system fonts: `system-ui`, Segoe UI, Arial); the DejaVu test fonts are in `tests/fonts/` and never in the site. No other file of
the site carries a copyright, `@license` or SPDX header than the two three.js files.

| Item | `THIRD_PARTY_LICENSES.md` says | What ships | Result |
|---|---|---|---|
| three.js r187 | MIT, `vendor/three/LICENSE`, files `three.module.js`, `three.core.js` | exactly those two files + `vendor/three/LICENSE` + `package.json`; the files' header names "Copyright 2010-2026 Three.js Authors, SPDX-License-Identifier: MIT"; the licence text ships beside them (the MIT condition) | **matches** |
| Fonts | none | none | matches |
| Music (Suno Pro) | "made on a paid plan — commercial use allowed" | `theme`, `theme_song`, 7 covers | matches `audio/src/SOURCES.md`; MP3s carry no tags |
| Sound effects (ElevenLabs, paid plan) | "**the plan is to be confirmed by Andrei**" | all effects and 4 jingles + the 14 of SPEC-052 | **OPEN** — an unconfirmed tier is the one fact standing between the sounds and the store release; the free tier does not allow commercial use |
| Pictures (`art/` → `assets/`) | "Andrei's source pictures" (CLAUDE.md), `LICENSE`: the artwork is Andrei's | 203 webp | **OPEN (a question, not a finding):** how the pictures were made is written nowhere in the repository; if any image tool was used, its terms belong in this file as the audio's do (Google Play also asks whether content is AI-generated) |
| Build and dev dependencies | not shipped, not listed | none of them in `_site/` | correct |
| `v1-2d/index.html` | — | ships on the site (the build is run without `--no-pages`); own code, no external reference | fine |
| `THIRD_PARTY_LICENSES.md` itself | — | not in the site (and not needed: the licence file ships with the code) | note for SPEC-054: the store listing / an in-app credits page may want the three.js notice |

No licence incompatible with a proprietary, store-distributed game was found: the only third-party code is MIT.

## 7. Suspected defects found in this step

| Id | Where | Repro | Guess |
|---|---|---|---|
| R4 | `online/src/room.js:175` (`alarm()`: `if (L.phase !== "play" && …) closeRoom("idle")`), `:466` (`startLoop` has no stop) | `abuse.test.mjs` "KNOWN LIMIT (review H1, reproduced; SPEC-072 fixes it…)": `TEST_IDLE_TTL=3`, owner sends `setProgress` + `start`, stands still 9 s: still `play`, tick 2 → 304; with the shipped TTL a level of silent sockets lives as long as the sockets do | **HIGH** (cost: a running Room is a billed, ticking Durable Object; 5 rooms/min/IP, no cap on rooms in play) |
| R1 | `online/src/limiter.js`, `worker.js:23-36` (`ipKey`) | `abuse.test.mjs` "KNOWN LIMIT: the join limiter is keyed by the whole address": 3 addresses of one /64 → 60 guesses/min | MEDIUM |
| R5 | `online/src/room.js:323` (quick drop), `:430` (`banned` by token only), no heartbeat | `abuse.test.mjs` hello-then-drop / silent / removed-kid tests | LOW–MEDIUM |
| R11 | `sw.js:289` (`rememberShell`: `put(request, copy)` under the full URL) | `sw-hardening.spec.js` "a navigation with a query string…": 8 queries → 8 entries | LOW |
| R7 | `src/client/main.js:144`, `src/client/ui/online.js:80` | `input-surfaces.spec.js` "?room= is the invitation link": `?room=<img…>` → the page opens `ws://…/ws?room=MGSRC` | LOW (design) |
| R6 | `src/client/entitlement.js:25-28`, `online/src/worker.js:107-116`, `room.js:257` | `abuse.test.mjs` entitlement test; `?full=1`; `__bb.entitlement.set("full","store")` | accepted now; HIGH when `enforce` is switched on without SPEC-055 |
| — | `src/client/save.js` numeric strings | `#move=` with `"coins":"9999"` → 9 999 | LOW |
| S1 | the client, cause not found (`reports/soak-2026-12.md`) | `node scripts/soak.js`: heap after GC +8.3 % from cycle 2 to cycle 5, +0.13 MB/min, not flattened | LOW–MEDIUM (a 2-hour session = +16 MB) |

Not reproduced (the reviewers' candidates I was asked to check): "`#move=` deep nesting breaks saving" — a 30 000-deep unknown field (the 64 KB cap's limit) in 11 places of the save, and a 2 000 000-deep one through the parents'
code, import and save without an error in Chromium (WebKit untested).

## 8. What was not done, and why

- **Semgrep CE as the CI job runs it** (hash-pinned install, the `semgrep --test` fixtures): run by hand with the installed version; 10 rule timeouts of the njsscan pack on a loaded machine.
- **WebKit / iOS Safari and Firefox:** every browser check runs in Chromium; the soak ran on one Intel GPU (no phone). The soak's quality tier was pinned (`medium`); the adaptive step-down mid-play (a reviewer's HIGH candidate for
  `three/tier.js`) is not exercised by it.
- **The real edge:** `wrangler dev --local` is workerd with the real Worker code, but with no real eviction of Durable Objects, no real billing, no Cloudflare frame limit, and a local clock. The cost side of R1 / R4 is reasoned,
  not priced (`docs/server-capacity.md` has the price model).
- **Memory of one Room:** not observable from outside (no endpoint reports a lobby's size, no heap per object); see 1.
- **The soak's drift was not isolated** (S1) and the JS frame cost was not separated from the machine's other work.
- **A hostile server** (the client against a Worker that sends garbage) was not tested; the client trusts the three configured servers.
- **CI time:** after the review fixes (fuzz default `FUZZ_ITER` 25 instead of 100, `FUZZ_MEM_SECONDS` 5 instead of 10, the fresh-level check once instead of twice, `abuse.test.mjs` on 4 servers instead of 5 and a 2x-TTL wait in the endless-level test) the two new Node files take, measured on a busy Windows machine, about 61 s (`fuzz.test.mjs`, of which about 20 s are the Windows-only PowerShell memory probe) and 73 s (`abuse.test.mjs`, mostly real waits: REJOIN_TIME 6 s, QUICK_DROP 5 s, HELLO_TIMEOUT, the join-limit test) of the 11.6 minutes of the whole `npm run test:online` (244 tests, all green). On the Linux runner that is about 1 minute 45 s, against about 3 minutes before the fixes; it is still about 1 minute 15 s more than the 30 s the review fixes aimed for, because the abuse waits are the measurement itself. `input-surfaces.spec.js` (21 tests) and `sw-hardening.spec.js` (36 s) are two more files in the shard plan (`npm run shards` was run). The long fuzz runs (`FUZZ_ITER=1000`, 8 minutes) and `scripts/soak.js` are local only.

## 9. How to repeat

```
npm run test:online                                              # fuzz (FUZZ_ITER=25) and abuse, with the rest of the online tests
FUZZ_ITER=1000 FUZZ_MEM_SECONDS=60 FUZZ_PROGRESS=1 node --test tests/online/fuzz.test.mjs   # the long run, manual only (8 minutes; FUZZ_SEED, FUZZ_CONTROL=1 for valid pings only)
PORT=8125 npx playwright test tests/input-surfaces.spec.js tests/sw-hardening.spec.js
node scripts/soak.js [--minutes 30] [--quality medium] [--no-online]     # 32 minutes; writes reports/soak-<YYYY-MM-DD>.md and .json (the first run's report is reports/soak-2026-12.md)
semgrep scan --config security/semgrep.yml --metrics=off src online/src scripts sw.js
```
