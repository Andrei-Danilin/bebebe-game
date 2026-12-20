# SPEC-113 — Online robustness: rounds in input, the crown that waits, acked coins, a cheaper tick

Status: ready
Complexity: L
Branch: SPEC-113-online-robust
Decided by: Andrei (2026-12-19, S1: when the owner's connection drops, the crown waits `REJOIN_TIME` for him; nobody else gets it meanwhile; only after that it passes to the longest-connected kid). Everything else is Claude's, from the Fable review (`docs/reviews/2026-12-fable.md` rows B2, B5, B6, S1, S3, S4, P7, P8, P9); no kids' rule changes.

## Description
Kids on separate devices play as before. What changes is what happens when the network misbehaves: a late message of the last level can no longer freeze a kid in the next one; the host who drops for a moment gets his room back (nobody takes the crown, nobody can remove or ban him); a star coin or a spent kiss, and the coins of a result, are never lost with a socket that died; the Room and the phone do less work in every tick.

## Goal
- An `input` belongs to a round; the Room plays the input of the running round only and ignores a step number no honest clock can reach.
- The crown of a dropped owner waits `REJOIN_TIME` (also after a Room restart), then passes as before; the other kids see "Waiting for <name> to come back…" and nobody can Start meanwhile.
- The economy events (`coins`, `spent`) and the results are kept per kid until the client says it has them, and sent again at his rejoin; the client applies each once.
- A socket the Room closed stays closed, also across a hibernation.
- The per-address windows of the Limiter survive an eviction (within a bound that is written down).
- One `JSON.stringify` of a snapshot per tick, one deserialised attachment per socket; the client decodes a snapshot's lists once and does not replay when the prediction agrees.

## Context (Fable review rows, what was read)
- **B2** `online/src/sim.js` `InputQueue.push` drops `seq <= last`; `input` has no round; seq restarts at 0 each level (`predictor.n`). A late seq ~5000 of level 1 reaching level 2's queue freezes that kid (the next honest seqs 1.. are stale) for about 80 s; a wrong large seq freezes its sender for the whole level.
- **S1** `room.js` `drop` passes the crown at once (`passOwner`), so a guest who holds the room's code can take it while the host blips, `remove` him (ban of his token hash, his held result dropped). BACKLOG rows 401 and 732 record it as a product choice; not in the threat model.
- **B5** `reconcile` after a Room restart: the owner's slot without a socket gets `awayUntil = now + REJOIN_TIME` and the crown stays: nobody can start for up to `REJOIN_TIME`, and then it passes by the alarm. With S1 this is the intended behaviour, made explicit and tested.
- **B6** `drainEvents` puts `coins` and `spent` into the snapshot's `events` for every kid; a snapshot in flight when the socket dies is gone. Results are sent to a socket that may be dead (`settle`: `awayUntil === null && ws`) and kept (`lobby.held`) only for kids known to be away.
- **S4** `refuse`, `removeKid`, a replaced socket and a flood close the socket and add it to `closing` (memory only); the attachment is `{ slot: null }` (no `at`), so after a hibernation the hello timeout never applies and the socket may say `hello` again without the join limiter.
- **S3** `Limiter` counts `ROOMS_PER_IP_MIN` / `JOINS_PER_IP_MIN` in memory; an eviction resets them (threat model R2 assumes 20 a minute).
- **P9** `sendSnapshots` stringifies the whole snapshot for every client and calls `deserializeAttachment` per socket per tick; `broadcast` stringifies the same `roomState` per socket.
- **P7** `applySample` decodes the item, star, rain, hud lists with `map` each frame and allocates position objects.
- **P8** `reconcile` replays the 25–30 unacknowledged steps on every snapshot.

## Decisions
- **S3: the Workers rate-limiting binding is not used.** Cloudflare's page (https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/, read 2026-12-20) gives only 10 s or 60 s periods, counts per location, says it is approximate and eventually consistent ("requests can exceed the limit") and recommends a Durable Object for a strict limit; it does not say the binding is free on the Workers Free plan (only a community answer does). It would also need `wrangler` ≥ 4.36 and a second code path in the local tests. So the window is persisted in the Limiter's own storage (no new binding, no new plan).
- **S3 cost.** A hit is written only at a checkpoint: every `WINDOW_SAVE_EVERY` (4) accepted joins and at the limit, and every accepted room (5 a minute at most). An address that saturates its limit costs at most 5 rows written a minute (about 7 200 a day, of the Free plan's 100 000 shared by everybody) instead of none; an address that does not reach 4 joins writes nothing. After an eviction the window is read back (1 row read); at most `WINDOW_SAVE_EVERY - 1` accepted joins are lost per eviction. Workers Paid stays Andrei's decision.
- **S1: the crown waits.** `L.owner` stays the dropped owner's slot while his slot is `awayUntil`; the alarm that frees the slot after `REJOIN_TIME` (`freeSlot`) passes it (`passOwner`: the connected kid with the smallest `joined`). A kid who **leaves** (the Leave button, `mismatch`) frees the slot at once and the crown passes at once: he said goodbye. While the crown waits no owner message is accepted from anybody (`notOwner`), so nobody can start a level, change it, lock or remove; the guests' screen says "Waiting for {name} to come back…" (no countdown, nothing new on the wire: `roomState.slots[owner].connected` is false). A level already running goes on (a bot plays his slot, his result is held, the pinned reward owner is unchanged).
- **B6 shape.** Economy events leave the snapshot: the Room sends each kid his own as a message `econ { rd, events: [{ id, e }] }` the tick they happen, keeps them per slot until `econAck { rd, id }` (cumulative, in order of `(rd, id)`), and sends the unacknowledged ones again after the welcome of a rejoin (as `found` is). The client applies an event once (it keeps the last `(rd, id)` it applied) and acknowledges. Results: a result sent to a live socket is also kept in `lobby.held` until `resultAck { id }`; a rejoin sends the held ones again (`late: true`); the client already ignores a result id it applied. The unacknowledged economy events are in memory only: a Room that restarts ends the level anyway.
- **B2 shape.** `input` gets `rd` (a whole number 0…1 000 000, the `roomState.round` the client started its level for). The Room plays an input only when `rd === lobby.round` and `seq` is not past what real time allows: `ceil((now - playStart) × speed / STEP) + SEQ_SLACK` (`CFG.ONLINE.SEQ_SLACK` 180 steps). A message that fails either is ignored (not a protocol error: a late message is honest). `COMPAT.version` 5 → 6.

## Out of scope
The rules of the game; the look of any screen except the one new line of the guests' waiting screen; the Workers plan; the Stats object; `PROTOCOL` (stays 1); the snapshot's fields.

## Acceptance criteria
1. **Input has a round.** `parseClientMessage` of an `input` without a whole `rd` in 0…1 000 000 is `badMessage`; the client sends `rd` = the round of the level it plays; the Room ignores an input whose `rd` is not the running round, and one whose `seq` is above the ceiling, and still plays honest ones. A stale seq 5000 of round 1 arriving in round 2 does not stop the kid: his own seqs from 1 are acknowledged. → tests: `tests/online/protocol.test.mjs` "an input needs a round…", `tests/online/robust.test.mjs` "SPEC-113 AC 1: …", `tests/online/sim.test.mjs` "SPEC-113 AC 1: seqCeiling …".
2. **The crown waits.** The owner's socket drops: nobody else is owner (`roomState.owner` unchanged, his slot `connected: false`); a guest's owner message gets `notOwner`; a guest's `remove` of him cannot happen; he rejoins with his token within `REJOIN_TIME` and is the owner (his map, his share and his choice kept); after `REJOIN_TIME` the crown passes to the longest-connected kid; an owner who leaves (`leave`) passes it at once; an owner who is alone keeps the room as before. → tests: `tests/online/robust.test.mjs` "SPEC-113 AC 2: …", `tests/online/life.test.mjs` "SPEC-113 AC 2: …" (three), `tests/online/owner-frozen.test.mjs` (the pinned reward with the crown waiting / passed), `tests/online/ops.test.mjs` (the quick drop keeps the creator's crown).
3. **After a restart.** The Room restarts (`restart()` of the harness) with the owner's socket gone: the crown waits `REJOIN_TIME` from the restart, then passes; a rejoin in time keeps it. → test: `tests/online/robust.test.mjs` "SPEC-113 AC 3: …" (the sockets die with the process, so the restored lobby says they are connected: `reconcile` marks them away from the restart).
4. **The guests see it.** The guest's lobby line says who the room waits for, in en, es, pt, ru; it fits at the checked sizes. → tests: `tests/online.spec.js` "the lobby of the owner and of a guest…" (the line, away and back), "AC 8: the texts of the steps…" and "AC 8a: all 16 × 16 names…" (four languages, fit), the layout audit (`online step 2 (guest, the owner is away)` of `tests/audit-screens.js`).
5. **Economy events are acked.** `coins` and `spent` reach the kid as `econ` messages (never in `snapshot.events`); an `econ` lost with a dead socket is sent again at the rejoin and applied once; the client never applies the same `(rd, id)` twice; results are kept until `resultAck`; a result sent to a socket that died is delivered after the rejoin. → tests: `tests/online/robust.test.mjs` "SPEC-113 AC 5: …" (two), `tests/online/share.test.mjs` (a result kept until `resultAck`), `tests/online.spec.js` "a downed guest in slot 2 with bandages…" (client idempotence and the acknowledgement of `econ`), `tests/online/snapshot.test.mjs` "SPEC-113 AC 5: decodeEcon …", `tests/online/sim.test.mjs` (the economy events leave the snapshot).
6. **A closed socket stays closed.** A socket the Room closed has `{ slot: null, closed: 1, at }` in its attachment and its messages are ignored (a `hello` from it is not processed), also in a Room that was woken from hibernation (a fresh `Room` over the same attachments). → tests: `tests/online/robust.test.mjs` "SPEC-113 AC 6: …", `tests/online/sim.test.mjs` "SPEC-113 AC 8: Attachments …", `tests/online/protocol.test.mjs` (no attachment is written behind the cache).
7. **The Limiter's windows survive an eviction.** After `restart()` an address that had reached its join limit is still refused, and one that was at 12 of 20 has at most 3 more than the 8 left; the rows are deleted by the alarm when the minute is over. → tests: `tests/online/robust.test.mjs` "SPEC-113 AC 7: …" (a real restart), `tests/online/ops.test.mjs` "the Limiter's windows …" (checkpoints, read back, the alarm).
8. **One stringify per tick.** `sendSnapshots` makes one JSON text of the common part per tick whatever the number of kids, each message is exactly what `{ type, tick, ackSeq, q?, ...rest }` was, and `broadcast` makes the roomState text once; `att(ws)` deserialises a socket once. → tests: `tests/online/sim.test.mjs` "SPEC-113 AC 8: …" (the same messages as the per-client form), the existing snapshot and play tests.
9. **applySample decodes once per snapshot.** The item, star, hud, rain, trick and snake of a sample are decoded when the snapshot they come from changes, not each frame; a pickup the hero hid is still put back when the Room does not confirm it. → tests: `tests/online.spec.js` "a downed guest in slot 2 with bandages…" (decodes against frames and snapshots), `tests/online/predicted.test.mjs`.
10. **No replay when the prediction agrees.** `reconcile` replays the unacknowledged steps only when the Room's position at `ack` is farther than `DEAD_ZONE` from where the client predicted he was at that step; a far-off prediction still corrects (error, offset and a jump past `TELEPORT_PX` as before). → tests: `tests/online/predict.test.mjs` "SPEC-113 AC 10: …" (steps replayed; a far-off prediction still corrects), the `?lag=150` error bound stays.
11. **Compat.** `COMPAT.version` 6, `COMPAT.probe` re-pinned, the CHANGELOG line "Online: older versions must update"; an older client is refused with `updateRequired`. → tests: `tests/core/compat.test.mjs`, `tests/online/compat.test.mjs`.
12. **Nothing else moved.** `npm run test:core` (determinism) unchanged; `docs/architecture/online.md`, `docs/server-privacy.md`, `docs/server-capacity.md`, the threat model (R2, a new row for the crown), `specs/BACKLOG.md` rows 401 and 732 updated. The load test is run before and after P9 (numbers in the final report).

## Implementation steps
1. Protocol first: `rd` in `input`, `econ` / `econAck` / `resultAck` (probe EXAMPLES), `COMPAT` 6; failing tests for AC 1, 5, 11.
2. Room: the round and seq checks (AC 1); the crown waits (AC 2, 3); `econ`, `econAck`, held results (AC 5); `shut()` and the attachment cache (AC 6, 8).
3. Limiter windows (AC 7).
4. Client: `rd`, `econ` / acks, the waiting line and its four texts (AC 4, 5); `applySample` (AC 9); `reconcile` (AC 10).
5. Load test before/after; docs; reviews; close.

## Numbers and texts
| CFG / I18N key | value | en | es | pt | ru |
|---|---|---|---|---|---|
| `CFG.ONLINE.SEQ_SLACK` | 180 steps | | | | |
| `CFG.ONLINE.WINDOW_SAVE_EVERY` | 4 | | | | |
| `CFG.ONLINE.HELD_MAX` | 3 results per kid | | | | |
| `CFG.ONLINE.ECON_KEEP` | 200 unacknowledged economy events per kid (the `econ` message and `decodeEcon` take at most that many) | | | | |
| `I18N.ownerAway(name)` | | `Waiting for {name} to come back…` | `Esperando que vuelva {name}…` | `Esperando {name} voltar…` | `Ждём, пока вернётся {name}…` |

## Docs to update
`docs/architecture/online.md` (the protocol tables, Owner, Room, Limiter, Prediction), `docs/architecture/client.md` if a module row changes, `docs/server-privacy.md`, `docs/server-capacity.md`, `docs/security/threat-model.md`, `docs/game-design.md` (the room's crown), `CHANGELOG.md`, `specs/BACKLOG.md`.
