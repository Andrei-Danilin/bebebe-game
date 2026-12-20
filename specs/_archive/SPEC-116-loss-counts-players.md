# SPEC-116 — The loss counts only the players' rests, not the bots'

Status: done (merged by "Merge SPEC-116", see git log)
Complexity: M
Branch: SPEC-116-loss-counts-players
Decided by: Andrei, 2026-12-20 ("the bots must not count, their rest is not counted, only the players'"). This changes the kids' rule of SPEC-110 ("Dad wins if the whole team rested 3 times"). Claude decided: what the houses show, what happens to the coins and the star, and the online room.

## Description
SPEC-110 loses a level on the team's third rest, and it counts every Little One: players and bots. From now on **only the players' rests count toward the loss**. A player is a Little One a child controls: P1 and P2 on one device, and each child in an online room. A bot that is not rescued still walks home and rests for `REST_TIME`, exactly as before, but its rest does not count toward the three. The three little houses under the team's chips show the players' rests.

These stay as they are:
- Every rest, a bot's too, still takes `COINS_PER_REST` off the win line.
- The star "nobody went to rest" needs no rest at all, bots included.

Only the loss and its houses change. (Claude's choice: the smallest change that does what Andrei asked.)

## Goal
- A level is never lost because of what a bot did.
- One count decides the loss and the houses. The server (the online Room runs the core) and the client read the same number.

## Context
- `src/core/rules.js`:
  - the rest branch (`l.state = "home"`, `G.stats.rests++`, `checkLoss()`);
  - `checkLoss` compares `G.stats.rests` with `CFG.REST_LIMIT`;
  - `results()` gives `nobodyOut: s.rests === 0` and `stats.rests`.
- How the code tells a player from a bot: see how `countPlayer` / `playerHugs` / `playerRescues` do it, and reuse that test. Never add a second way.
- `src/core/game.js` makes `G.stats` (add a field there).
- `src/core/snapshot.js` sends `hud.rests` to online clients for the houses.
- `src/client/ui/houses.js` and `ui/layout.js` draw the houses from `G.stats.rests`.
- `src/client/debug.js` `__bb.restsUsed` / `restsLeft`.
- `docs/game-design.md` line "Папа побеждает, если вся команда отдохнула 3 раза" and the `REST_LIMIT` row of the numbers table.

## Out of scope
- `REST_TIME`, `COINS_PER_REST`, the reward minimums, the star rule, `REST_LIMIT` (stays 3).
- How a bot rests or comes back.
- Practice, coin rain and the decided-win cases (they still never lose).

## Acceptance criteria
1. **A bot's rest does not count toward the loss.** In a headless game, three bot rests in one level do not lose it, and the phase stays `play`. → `tests/core/` test.
2. **The third player rest loses, as before.** This holds when bots rested too, and in a two-player game where the rests are split between P1 and P2. → `tests/core/` test.
3. **The houses and `__bb` show only the players' rests.** `__bb.restsUsed` / `restsLeft` show the players' rests, and the houses draw that count. → Playwright test (sim where possible) plus the existing houses test, updated.
4. **Online.** The Room loses on the third rest of the children in the room. Bots in the room do not count. Clients draw the houses from what the Room sends.
   - Follow CLAUDE.md "Online compatibility": if the snapshot field changes meaning or a new one is added, decide bump vs re-pin by the rules, and bump `COMPAT.version` plus add the CHANGELOG line if an older client would read it differently. → `tests/core/` or `online` test.
5. **Unchanged.**
   - `COINS_PER_REST` still applies per rest of anyone.
   - `nobodyOut` is still false after a bot's rest.
   - `results().stats.rests` keeps its meaning (all rests). The players' count is a new field, never a changed shape.
   → `tests/core/` test.
6. **Docs.** `game-design.md`'s rule line says only the players' rests count (Andrei's decision 2026-12-20, SPEC-116), and the houses line agrees. `npm run docs:numbers` is updated if the row changes.
7. **Determinism.** Re-record the baseline only if it moves (a seed where bots rested three times now plays on). Read the diff and say so in the commit.

8. **Store listings.** The "no game over" sentence of `docs/store/listing-<lang>.md` (line 26, all four languages) says the game has a loss in words that do not depend on the version: "If Dad wins this time, you can play the level again right away. Nobody gets hurt." (es voseo, pt-BR *você*, ru as the kids' words). `tests/core/listing.test.mjs` stays green. (Andrei, 2026-12-20.)

## Implementation steps
1. Failing core tests for AC 1, 2 and 5.
2. Add `G.stats.playerRests`. Increment it in the rest branch for players only. `checkLoss` reads it. Then the snapshot field, the houses and `__bb`.
3. Run `npm run test:core`, `npm run test:stall`, the houses / loss Playwright files, and the compat probe.
4. Balance: run `balance.yml` on the branch (the loss rate changes) and commit the report.
5. `npm run precache`, `npm run prepush`, push, the Tests run, reviews (tier M, plus `security-reviewer` if the protocol changes), close.
