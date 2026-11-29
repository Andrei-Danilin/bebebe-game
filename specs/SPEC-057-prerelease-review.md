# SPEC-057 — Pre-release review: the whole code checked for security, bugs and bottlenecks, with a release gate

Status: ready (needs SPEC-053: its scans, the security-reviewer agent and `RUN_REVIEW.md`)
Complexity: L
Branch: SPEC-057-prerelease-review
Decided by:
- **Andrei (2026-11-29):** before even the first public version, the code must be architecturally and technically safe and of good quality. The first whole-code review runs right after the current queue.
- Method and criteria: Claude (spec author).

## Description
The first quarterly review of SPEC-053's routine, done once now and deeper, because nothing has been reviewed as a whole since the release review (SPEC-024). It covers everything that exists when it runs: core, client, 3D, audio, online Worker, saves, service worker, scripts and CI. It ends with a **release gate** that the Google Play specs must pass.

The Android wrapper and the purchase (SPEC-054/055) don't exist yet. SPEC-056 gets its own gate for them (SPEC-056 AC 13).

## Goal
- No open CRITICAL or HIGH finding anywhere.
- A written threat model.
- A long play session that neither leaks memory nor slows down.
- Every finding recorded, with a decision.

## Acceptance criteria
### Review
1. **By area, per `RUN_REVIEW.md`:** core rules and level generation; client UI and menus; 3D; audio; online Worker and protocol; saves, the service worker and offline; scripts, CI and the security jobs. For each area, code-reviewer (bugs), architect-reviewer (structure, bottlenecks, memory, frame time) and security-reviewer run in parallel on Opus. Each reads the code itself, not only the docs.
2. **Threat model** `docs/security/threat-model.md`:
   - **what we protect:** a child's saves and privacy, the online rooms, the server's cost and availability, the future entitlement;
   - **who might cause harm:** a curious kid, a griefer in a room, someone scripting the Worker, a tampered or old client;
   - **every entry point:** WebSocket messages, `POST /rooms`, URL parameters, the `#move=` save import (SPEC-014), the service worker, the stored save, later `/verify`;
   - **for each:** the defence and the risk that stays.
3. **Targeted deep checks** (each a test or a measured result in the report):
   - **protocol fuzzing** against `wrangler dev`: random, truncated, oversized and wrong-type messages for every message type. No crash, no stuck room, no unbounded memory; limits answer as specified;
   - **abuse:**
     - room-code guessing (rate limits, code space);
     - hello-then-drop slot holding (BACKLOG);
     - remove/lock bypass;
     - token replay after `REJOIN_TIME`;
     - a forged entitlement in `hello` (documented as accepted until SPEC-055);
   - **client input surfaces:**
     - URL parameters in production (debug flags ignored where they must be);
     - `#move=` import with hostile data;
     - corrupted saves;
     - nothing from the network reaches `innerHTML` or `eval` (Semgrep rules + review);
   - **the service worker:** update and rollback paths, no caching of the online origin, no cache poisoning by query strings;
   - **soak:** 30 minutes of autopilot play across worlds, with menus and online rooms in between, on the phone profile. Heap and GPU memory stay flat (±10 %), frame time p95 does not grow, no listeners or meshes pile up;
   - **licences:** `THIRD_PARTY_LICENSES.md` matches what ships (three.js, fonts, the audio sources per `audio/src/SOURCES.md`), and nothing ships under an incompatible licence.
4. **The backlog's open technical items** are each closed, fixed or moved with a reason. In particular:
   - the core's named server API (`src/core/index.js`);
   - the classic houses builder;
   - the `endActions` table;
   - the shared `paintStop`, if SPEC-050 didn't finish it;
   - saves in two tabs;
   - the service worker waiting on weak phones;
   - the "Next" level hitch;
   - CI time margin;
   - the known-flaky test list.

### Fixing
5. **CRITICAL and HIGH** findings are fixed in this spec when the whole fix list fits in about a day of work. Otherwise each becomes a follow-up spec (SPEC-058+) written by the run, and the queue stops for Andrei to order them. **MEDIUM** go to BACKLOG with "from the pre-release review"; LOW to the report only.
6. **Report** `docs/reviews/2026-12-prerelease.md`: findings by area and severity, each with file and line, decision, fix commit or follow-up spec; the soak numbers; the fuzzing summary; what was not checked and why.

### The release gate
7. **The gate is passed** when:
   - 0 open CRITICAL / HIGH;
   - SPEC-053's push and weekly security jobs are green on `master`;
   - the threat model is written;
   - the soak passes;
   - the fast test set has no known flaky test that isn't quarantined with an issue.

   `docs/process/release-gate.md` records the gate as a checklist that SPEC-056 and every later release repeat.
8. **Docs:** the threat model, the report, the gate checklist, and `CLAUDE.md` (where the gate lives and when to run it).

## Implementation steps
1. Area reviews in parallel (Opus), the threat model draft.
2. Fuzzing, abuse tests, the soak; measured results.
3. Triage with severities. Fix CRITICAL/HIGH, or write follow-up specs and stop.
4. Backlog cleanup; licences.
5. The report, the gate checklist; reviews of the fix commits; merge.
