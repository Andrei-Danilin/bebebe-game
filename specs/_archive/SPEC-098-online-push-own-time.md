# SPEC-098 — Online: Dad pushes a kid in the kid's own time

Status: done (merged by "Merge SPEC-098", see git log)
Complexity: M
Branch: SPEC-098-online-push-own-time
Decided by: Andrei (2026-12-18, S20 at 230–340 ms ping: "иногда папа просто проталкивает игрока непонятно почему не бьет"); the kids' rule "he sees you, he pushes you" is restored, not changed; the numbers are Claude's.

## Description
Online with a long ping, Dad pushes a kid over when he catches him, as he does offline. Today he sometimes walks into a kid and carries him along without pushing him over, and the kid is jerked by things his own screen could not know.

## Goal
At calm, S20 and bad links a kid who stands in front of Dad, or runs at him, is pushed (falls); he is carried by Dad at most a few pixels; Dad is never drawn overlapping the kid for more than a few frames; the Room moves the kid by nothing his client cannot predict (a bot, a Dad he sees).

## Context
- Cause, measured with the lab scripts (SPEC-096's `tests/online/lab.mjs` + a Room with Dad's own AI): SPEC-067's push needs contact with the present Dad AND with the rewound Dad (`src/core/rules.js` `checkContacts`, `seenInReach` used by `src/core/big.js`), but `separate()` keeps an ok kid at exactly `r + R = 33` px from the present Dad while the reach is 37 (contact) / 41 (the chase). With a rewind over about 70 ms the rewound Dad (further back along his walk) never comes within reach: a standing kid is never pushed and is carried 281–373 px at every ping; Dad is drawn over the kid for about 3 s. Offline (no rewind) is fine.
- Other sources of jumps: `separate()` between a human kid and a bot (13–17 corrections a minute with six bots in a heap); `bigLead` (`src/client/online/interp.js`, the lead of Dad's drawing switching on and off, up to ~7 px); `REWIND_CAP_MS` 450 is too small at a 340 ms ping with a stretched picture (6 of 10 hugs undone in the bad scenario of `tests/online/measure-net.mjs`); the lab sent a snapshot every 3rd step while the Room sends every 2nd (`SNAP_HZ` 30; the comment at `online/src/room.js` `SNAP_EVERY` said 20 / 3).
- The pure geometry: if the kid is out of the rewound Dad's reach, the present Dad is within reach + what Dad walks in the rewind, by the triangle inequality, so the present contact check of SPEC-067 adds nothing a kid could be protected by; what protects a kid who ran away is that the Dad he saw never reached him.
- Online compatibility (CLAUDE.md, SPEC-060): an older client draws Dad with a lead and predicts without the push-out, an older Room judges by the two-Dad rule: the change is a `COMPAT.version` bump with the CHANGELOG line "Online: older versions must update".

## Out of scope
- Spreading the bots' waiting spots (lurk offsets, `src/core/bots.js`; about 30 % of the time in a heap): a BACKLOG row.
- The kid having authority over his own position (a protocol change) and a South American Durable Object placement test: BACKLOG rows.
- Offline play (a single game has no `G.rewind`).

## Acceptance criteria
1. **The kid's own time frame.** Online (`G.rewind(l)` set for a human kid `l`), `separate()` pushes that kid out of the rewound Dad (the one he sees), not the present one; `checkContacts` and the chase push need contact with the rewound Dad only (reach and facing as SPEC-062, the hug still wins), with no present-Dad contact. Offline and for bots nothing changes (`tests/fixtures/events-baseline.json` test green, `npm run test:stall` green). → test: `tests/core/` rewind unit tests (a Dad that walked 300 ms: a standing kid is pushed; a kid who ran from the rewound Dad's reach is not; a kid behind Dad is hugged, not pushed) + `tests/online/lab` Room lab.
2. **Own prediction.** `predictStep` (`src/client/online/predict.js`) pushes the own kid out of the Dad the client draws, so a contact shows no correction. → test: `tests/online/predict.test.mjs` (a kid walking into the drawn Dad stops at `r + R`) and the client lab (below).
3. **Bots never move a human.** Online (`G.rewind` set), `separate()` moves only the bot of a human + bot pair that is on its feet (a downed bot still gives way to the human, who is not stuck on him); human + human and bot + bot as now. → test: `tests/core/`.
4. **No Dad lead.** `bigLead`, `BIG_LEAD_MS`, `BIG_LEAD_MAX_TURN`, `BIG_LEAD_SPEED_DIFF` and its use in `rewindMs` are removed with their tests and doc lines; the client lab of AC 1/2 shows no worse overlap without it.
5. **Longer rewind.** `REWIND_CAP_MS` 650, `REWIND_KEEP_MS` 700 (a trail of 43 poses; the view bound `INTERP_MAX_MS` is unchanged); the bad scenario of `tests/online/measure-net.mjs` has at most 2 of 10 hugs undone (was 6). The lab sends snapshots every `SNAP_EVERY` steps like the Room; the comment of `SNAP_EVERY` says 60 / 30 = 2.
6. **Lab acceptance.** The full client + Room lab (the Room with Dad's AI chasing, the client predicting and drawing through `makeLink` at calm 150 ms, S20 230 ms and bad 340 ms): a standing kid and a kid running at Dad are pushed within 1 s of Dad's first reach on the kid's screen; the kid is carried at most 40 px before the push; the drawn Dad overlaps the drawn kid at most 6 frames. → test: `tests/online/pushlab.test.mjs`.
7. **Compatibility.** `COMPAT.version` bumped, `COMPAT.probe` re-pinned (`node scripts/compat-probe.js`), CHANGELOG line "Online: older versions must update".
8. **Docs.** The measure-net before / after table in `docs/architecture.md` "Lag compensation"; `docs/game-design.md` online lines (the cap); `docs/security/threat-model.md` R42 notes the larger cap (lag compensation trusts a client's `rtt` / `view`; the cap bounds the claim).

## Implementation steps
1. Failing core tests (AC 1, 3) and the Room lab test (AC 6); then `separate()`, `checkContacts`, `inReach` for the chase.
2. `predictStep` push-out (AC 2); remove `bigLead` (AC 4).
3. Cap and keep, the lab's snapshot cadence, the `room.js` comment (AC 5).
4. `COMPAT`, `npm run precache`, docs, CHANGELOG.

## Numbers
| CFG key | before | after |
|---|---|---|
| `ONLINE.REWIND_CAP_MS` | 450 | 650 |
| `ONLINE.REWIND_KEEP_MS` | 500 | 700 |
| `ONLINE.BIG_LEAD_MS`, `BIG_LEAD_MAX_TURN`, `BIG_LEAD_SPEED_DIFF` | 50, π, 0.5 | removed |

## Docs to update
`architecture.md` (lag compensation, measure-net table), `game-design.md` (the cap), `threat-model.md` (R42), `CHANGELOG.md`.
