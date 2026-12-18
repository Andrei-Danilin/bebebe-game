# SPEC-096 — Smooth online at long ping

Status: done (merged by "Merge SPEC-096", see git log)
Complexity: L
Branch: SPEC-096-smooth-online
Decided by: Andrei (2026-12-18, playing online on a Samsung S20 from Argentina: "лаги серьёзные, играть почти невозможно"; agreed to the plan: adaptive buffer, softer corrections, hugs at long ping, a server-side input reserve); the numbers are Claude's.

## Description
Online play stays smooth with a ping of 200–400 ms and a jumpy phone network: the other kids and Dad never freeze and jump, the own Little One is not pulled back, and a hug that looked right on the screen counts.

## Goal
On the S20 line below, after this spec: `interp` ahead > 0 nearly always, `starved` under 1 % of steps, hugs undone near 0, no visible freezes.

## Context
- The S20's network panel line (2 minutes online, 2026-12-18): `ping=234 jitter=40.1 maxgap=141 snaps/s=33.8 fps=32 steps/frame=1.9/2 err=0/52.9 jumps=0 queue=0 starved/s=7 starved=460/2244 interp=0/187 picked=1/0 hugs=3/2`. Read: the Room's input queue depth for this kid is 0 and ~10 % of its steps had no fresh input (460 starved steps / 2244 snapshots × 2 steps); the interpolation buffer is empty (others are drawn from the last snapshot = frozen); 2 of 3 predicted hugs were undone; the client draws 32 fps (SPEC-095 handles the frame cost).
- How it works now (`docs/architecture.md` online sections): the Room DO (`online/src/room.js`) steps the core every 16 ms (`TIMER_MS`), snapshots at `SNAP_HZ` 30 (JSON ≈ 1.25 KB); inputs every `INPUT_STEPS` 2 steps with `seq`; a per-kid queue with adaptive depth (p90 of message gaps, up to 4 steps) that holds the last stick when dry; own hero predicted (`src/client/online/predict.js`, `CORRECT_RATE` 10/s, jump over 96 px), pickups/hugs predicted (`predicted.js`); others interpolated (`interp.js`) at now − offset − `INTERP_MS` 70, offset = the smallest arrival delay over 60 snapshots, freeze when dry, no extrapolation; Dad drawn `BIG_LEAD_MS` 50 ahead; lag compensation rewinds rtt + 70 + queue − 50 ms capped at `REWIND_CAP_MS` 250 (history `REWIND_KEEP_MS` 300) (`online/src/sim.js` `rewindMs`); camera follows the drawn hero (`CAM_FOLLOW`).
- The Room is placed in eastern North America (Cloudflare has no Durable Objects in South America; docs "data-location", 2026-06-26): ~230–340 ms from Argentina. A server in South America is out of scope (Andrei's later decision).
- Online compatibility (CLAUDE.md, SPEC-060): `tests/core/compat.test.mjs` + `scripts/compat-probe.js`. A strictly additive optional field is re-pinned without a bump (reason in the commit); anything an older client or Room would misread is a `COMPAT.version` bump with the CHANGELOG line "Online: older versions must update". Prefer client-only and additive changes; if a bump is unavoidable, say why in the report.

## Out of scope
A server outside Cloudflare; the snapshot codec / rate (bandwidth is not the bottleneck); the client frame cost (SPEC-095).

## Acceptance criteria
1. **Input reserve on the Room.** The per-kid queue keeps a minimum depth that grows with the measured jitter of that kid's input messages (e.g. ceil((p90 gap + k·jitter) / step), at least 2 steps when jitter > ~20 ms, cap raised from 4 to ~8), and drains back slowly when the network calms; a dry queue still holds the last stick. → `tests/online/` test: a jittery input stream (gaps 16–120 ms) gives < 1 % starved steps; a steady stream keeps the depth small.
2. **Adaptive interpolation buffer.** The other characters' delay = max(`INTERP_MS`, a high percentile of the snapshot gaps + k·jitter, bounded by a `CFG.ONLINE` max), changed smoothly (time scaled ±5 %, never a jump back in time); the offset is smoothed, not the raw minimum. When the buffer runs dry, positions are extrapolated along the last velocity for up to ~100 ms, then held, and eased back when the next snapshot arrives. → client test (Node or Playwright sim) on a recorded bursty arrival series (bursts of four, gaps up to 220 ms): no frame where a character stands still while the server moved him, no backwards step, the drawn delay stays under the max.
3. **Softer own corrections.** A dead zone of a few px, `CORRECT_RATE` lower (~5/s), and the camera follows the predicted position rather than the drawn corrected one. → existing predict tests adjusted + a test that a 10 px correction moves the camera less than today.
4. **Hugs at long ping.** The client reports the view delay it really uses (an optional field, additive), and the Room rewinds by that, with `REWIND_CAP_MS` / `REWIND_KEEP_MS` raised to ~450 / ~500; a Room without the field from an older client falls back to today's formula. → `tests/online/lagcomp` (or its equivalent): at rtt 340 a hug that was right on the client's picture counts; the cap holds against an absurd reported delay.
5. **Panel.** The network panel line adds the current interpolation delay and the Room's input depth target (only additions at the end of the line, so old copied lines still read). → netstats test.
6. **Measure:** a local run with simulated latency/jitter (the repo's load or online test tools, or a proxy in the scratchpad: 230 ms ± 40 ms, bursts) before and after: starved %, interp dry %, max prediction error, hugs undone; the numbers in the run report and `docs/server-capacity.md` or `docs/architecture.md` (online).
7. Compatibility as in Context; `npm run test:online`, `npm run test:core`, the online Playwright tests green.
8. Docs: `docs/architecture.md` (online: buffer, queue, rewind), `docs/game-design.md` if it states a fairness rule; CHANGELOG: "Online: smoother play on slow or far-away connections".

## Implementation steps
1. A reproducible bad network locally (AC 6) and the baseline numbers.
2. AC 1 (Room), AC 2 (client buffer), AC 3, AC 4, AC 5 — each test first.
3. Measure again; compat probe; docs.
