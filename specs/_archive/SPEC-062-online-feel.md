# SPEC-062 — Online feel: fast legs, late stars and hugs, fair pushes on a 150 ms connection

Status: done (merged by "Merge SPEC-062", see git log)
Complexity: M
Branch: SPEC-062-online-feel
Decided by:
- **Andrei and the kids (2026-11-29):** first real test on two phones, ping badge 150–160 ms on both. Everything works, but:
  - **for the kid who joined, actions and picture differ by a fraction of a second**: you run past a star and it is taken a moment later; the same with hugging Dad. The host felt fine;
  - **the running legs move 2–3 times too fast.**
- Queue: right after SPEC-051, before SPEC-060. This is what the kids feel; it comes before the version work.

## What we know (read from master e5c9cfd)

- **150 ms is the distance to the Room, and we cannot shorten it.** Cloudflare does not run Durable Objects in South America: a room hinted to South America spawns in Eastern North America (Cloudflare docs, "Data location"). So the fix is to **hide** the delay on screen, not to reduce it.
- **The fast legs are a bug, and it hits every predicting client.**
  - `reconcile` in `src/client/online/predict.js` replays the not-yet-acknowledged steps with `movePlayer` on every snapshot (20 a second).
  - `movePlayer` also advances the animation: `l.walk += dt * 12 * m` (`src/core/game.js`), plus `dir`, `moving` and `speedFrac`.
  - At 150 ms each snapshot replays about 9–12 steps on top of the 3 real ones, so the walk phase runs about 3–4 times too fast.
  - The replay must move the position only.
- **Stars, items and Dad are drawn from the past.** `applySample` takes `g.bonusStars`, `g.items` and Dad from the snapshot sampled at now − `INTERP_MS` (100 ms). Your own hero is predicted, so he is drawn **now**. A star you touch disappears only after:
  - the server's copy of you reaches it (half the round trip);
  - the snapshot comes back (the other half, plus up to 50 ms between snapshots);
  - another 100 ms of interpolation.

  That is about 250–300 ms. A hug is judged by the Room against where Dad really is, while you see Dad 100 ms plus half a round trip in the past. You touch his back on your screen, and the Room may still see a gap.
- **Why the host felt better is not known yet.** The code has no host-only path: prediction, input and snapshots are the same for every slot. Suspects:
  - the friend's network was less steady (jitter on mobile data empties the Room's input queue, and an empty queue stands the kid still on the server, by design);
  - a slower phone (frame rate);
  - or the difference was only noticed on one device.

  This spec measures it first (AC 1–2) and fixes the server side only if the numbers show it (AC 7).

## Acceptance criteria

### Measure

1. **A network panel for grown-ups and for us.** `?netdebug=1`, also a switch on the grown-ups page (behind the gate, off by default, not saved), shows a small panel in the corner during an online level, updated twice a second:

   | Row | What it shows |
   |---|---|
   | ping | |
   | jitter | spread of snapshot arrival gaps |
   | snapshots/s | |
   | frames/s | |
   | game steps per frame | |
   | corrections | the last and the largest reconcile error in px, plus the jumps |
   | Room input queue | for **this** kid: depth and **starved steps** in the last second (steps the Room had no input for) |
   | interpolation | buffer length and delay |

   A **Copy** button copies the numbers as one line of text, so Andrei can paste them into chat. Plain numbers only: no names, no codes.
2. **The Room reports the input queue to each kid.**
   - Each kid's snapshot carries a small field `q: [depth, starvedSinceLast]` for that kid only.
   - It is sent only when the client said `netdebug` in `hello`; otherwise the field is left out and nothing grows.
   - The Room also counts starved steps per level into the `level_end` log line (`starved_steps`, numbers only).
3. **A lag lab for tests and for developers.** Next to the existing `?lag=<ms>`, `?jitter=<ms>` delays each message by an extra random 0..jitter ms. A test plays 10 s in each setting:
   - lag 75 (150 round trip), no jitter;
   - lag 75 with jitter 40.

   The test records the panel's numbers, and the final report shows them, before and after this spec.

### Fix what we already know

4. **The legs.** The replay in `reconcile` keeps the animation state. Before the replay it saves `walk`, `dir`, `moving` and `speedFrac`, and after it restores them, so the replay changes only `x` and `y`. The walk phase advances only in `predictStep`, once per real step, as in a single game.

   Test: with `?lag=150` the hero's `walk` grows in 3 s of running by the same amount as offline (±10 %). Before the fix it is about 3× larger.
5. **Your own pickups show at once (predicted, then confirmed).**
   - When the predicted hero touches a bonus star, an item, a coin or anything else the core would let him pick up, the client **hides it at once** and plays its sound and pop for this kid. It uses the **same pickup check as the core** (one shared function; no copy of the radius).
   - The server's later event for the same pickup does **not** play the sound or pop a second time for this kid (match by kind and id; the other kids still see and hear it from the snapshot as now).
   - If the snapshots still show the thing `CFG.ONLINE.PICK_CONFIRM_MS` (400 ms) after the touch, the Room did not give it to this kid (someone else got it first, or a correction moved him). The thing comes back for him without a sound. That should be rare; count it on the panel.
   - Coins and the economy still come **only** from the Room's events (`applyOnlineResult` and the economy events), never from the prediction.
6. **Hugs feel right.**
   - **Lag compensation in the Room.** When the Room checks whether kid *i* hugs Dad (the contact and the "from behind" angle), it uses Dad's position and direction **as kid *i* saw them**: Dad's state from `min(kid's view delay, 250 ms)` ago, from a short history the Room keeps (the last 300 ms of Dad's x, y and dir, at every step). The kid's view delay = half his measured round trip + `INTERP_MS`. The Room keeps a running round-trip estimate per kid from the ping it already answers.
   - Only the hug check uses the rewound Dad. Dad's own decisions (seeing, pushing) use the present.
   - A test with `?lag=150`: a kid who runs into Dad's back on his screen gets the hug in at least 9 of 10 tries. Before the fix, measure and report.
   - **The hug starts on your screen at once.** When the predicted hero meets the shown Dad from behind and the core's hug rules would allow it (cooldowns as the client knows them), the client starts this kid's hug animation and hug sound at once. Hearts, Dad's stun and the pop still come from the Room. If the Room's `hug` event does not come within 400 ms, the animation stops and nothing else happens.
7. **Steadier input on the server (only if AC 1–3 show starvation).** If the lag lab with jitter, or Andrei's panel numbers from mobile data, show more than 2 % starved steps for a kid, add an **adaptive input buffer** per kid in the Room:
   - the Room starts consuming a kid's steps only when his queue holds a target depth;
   - the target = the 90th percentile of his input gaps in steps over the last 5 s, from 0 to 4 steps;
   - the existing caps (`INPUT_MAX_QUEUE`, `INPUT_MAX_STEPS`) and the "no walking on a stale stick" rule stay.

   Report the starved steps with and without the buffer in the jitter test. If starvation is under 2 %, do not build it: write the numbers in the final report and a BACKLOG row.
8. **Dad and the others a little closer to now.**
   - Measure whether `SNAP_HZ` 30 (`SNAP_EVERY` 2) with `INTERP_MS` 70 keeps:
     - the load test's step rate (`npm run load` against staging, 20 rooms × 5 kids, 3 minutes);
     - messages under `MAX_MSG`.
   - If it does, switch to it. The cost per room-hour from `docs/server-capacity.md` must be recalculated and written down.
   - If it does not, keep 20/100 and say why.

### Check

8a. **Pushes count only if Dad really got the kid, on the kid's screen as well** (Andrei, 2026-11-29: "I already ran away and he pushed me" must not happen). The Room's push contact check for kid *i* needs contact in **both**:
    - the present (as now);
    - Dad rewound to kid *i*'s view, from the same history and with the same cap as AC 6.

    If only the present touches, there is no push this step; Dad keeps trying on the next steps as usual. This makes Dad a little weaker online. Note it in BACKLOG for the online balance spec (Dad's hearts online). A test with `?lag=150`: a kid running straight away from Dad, who on his screen is out of reach, is not pushed.
8b. **Dad drawn a little ahead.** After the interpolation, Dad's shown position is pushed forward along his last velocity by `CFG.ONLINE.BIG_LEAD_MS` (50 ms, never more):
    - not while he is stunned, sliding or turning faster than `BIG_LEAD_MAX_TURN` (e.g. 180°/s);
    - with no lead when his speed in the last two snapshots differs by more than half.

    Only drawing changes; the predicted hug (AC 6) uses the shown Dad. A test: Dad running straight is drawn about 50 ms ahead of the plain interpolation, and a stunned Dad is not.

9. **Andrei's play test after the merge,** written in the final report as the next step: two phones, one on Wi-Fi and one on mobile data, both with the network panel on. Both play the same level for a minute, then send the copied lines. The run does not wait for it.
10. **Docs:**
    - `docs/architecture.md` "Online": the replay rule, predicted pickups and hugs, the rewound hug check, the panel, the `q` field, the buffer (if built), the snapshot rate;
    - `docs/server-capacity.md`: the new numbers;
    - CHANGELOG: "Online: legs run at the right speed, stars and hugs answer at once, Dad pushes only when he really reaches you".

## Out of scope

- Moving rooms closer (Cloudflare has no Durable Objects in South America today).
- Predicting Dad's moves, other kids' pickups, or anything about coins.
- SPEC-060's compatibility key. The new snapshot field and the messages here are additive, and SPEC-060's probe will include them.

## Implementation steps (failing test first)

1. The leg test (red) → the replay keeps the animation state (AC 4).
2. The `q` field, the `?jitter` lab, the panel and its Copy (AC 1–3). Record the numbers before any other change.
3. Predicted pickups with confirm and undo (AC 5), then the hug: the Room's Dad history and rewound check, then the instant hug animation (AC 6), then the fair push (AC 8a) and Dad's lead (AC 8b).
4. The snapshot rate measurement (AC 8), then the buffer if the numbers ask for it (AC 7).
5. The lag lab numbers after the changes, docs, CHANGELOG.
