# SPEC-051 — Coin rain after every boss

Status: done (merged by "Merge SPEC-051", see git log)
Complexity: M
Branch: SPEC-051-coin-rain
Decided by:
- **Kostya (2026-11-29, through Andrei):** after each boss is beaten and the happy Dad walks into his house, the players get 5 seconds to collect coins: many coins appear on the field and the player collects what he can.
- **Andrei and Kostya (2026-11-29):**
  - it happens on level 20 of **all six worlds** (the map marks every level 20 as Boss);
  - a replay of level 20 rains **half** the coins;
  - **bots don't collect**; every player does (player 2 on the same device, every kid online), and each keeps what he collected himself.
- Numbers and look: Claude (spec author), checked by the balance report; the kids may change them.

## Notes from the run (the code differs on purpose)
- `RAIN.RADIUS` is **6.5** walking cells, not 8: tuned by the balance report so the careful autopilot collects 61–79 % of the coins on a first win (target 55–85 %); the radius is measured by walking distance (BFS over the cells a kid can walk), not in a straight line.
- The countdown 5…1 shows from the first moment and the "Coin rain!" banner sits under it for 1 s (AC 7 read: banner, then countdown). On a phone both are centred under the count plate where the mini-map and the team chips leave room; on a very narrow phone the banner is dropped and only the digit shows.
- School and Beach have the same count (32 / 16): both have difficulty index 3.

## Description
Today, after the last hug on a boss level, Dad becomes kind, walks home, and the win screen opens. After this spec, once he is home, **"Coin rain!"** starts:
- gold coins fall from the sky around the heroes and bounce;
- a big countdown 5…4…3…2…1 runs;
- every kid is on his feet and safe;
- the players run and collect, +1 a coin;
- after 5 s the coins left vanish, and the win screen shows a line **"Coin rain +N"**.

## Goal
- Beating a boss feels like a party, and good collecting pays: about +50 % of the level's win line, up to +75 % for a perfect run.
- The economy stays inside its targets (the balance report stays as green as before).

## Context
- Boss levels: level 20 of every world (`levelsPerWorld()`, the map's Boss stop; SPEC-022 bosses, Dad's walk home after the win).
- Rewards: `computeReward` (`src/core/progress-rules.js`), parts `firstWin`/`replay`, `newStars`, `star`, `hugs`, `rests`; bonus stars are picked by players only (`STAR_PICK`, `STAR_COINS`), already in the piggy bank at pickup.
- Online (SPEC-013/046): the Room runs the game; per-slot results; personal coins (hugs, stars) are never shared; the friends' share is only from the level's coins.
- Sound (SPEC-047): `coin` (rate-limited on the win screen), the `win` jingle.
- Autopilot and the balance report (`npm run balance`, `CFG.BALANCE.ECONOMY`).

## Out of scope
- Coin rain on non-boss levels or in the practice games.
- New art: the existing gold coin sprite and effects are enough.

## Acceptance criteria
### The rain (core, headless)
1. **When:**
   - on a win on level 20 of any world, after the last hug, Dad becomes kind and walks home as today;
   - the rain starts when he reaches his door, or `CFG.RAIN.WAIT` (3 s) after the win, whichever comes first;
   - the core gets a `rain` phase between the win and the result. The result (`levelResult`) is final only after the rain.
2. **The phase:**
   - it lasts `CFG.RAIN.TIME` (5 s);
   - Dad is off the field (inside his house);
   - every kid stands up at once where he is (downed, limping home or resting: no rest is counted for this), safe and unpushable;
   - kids in the kids' house may walk out;
   - players move as usual; bots stand and cheer and never collect;
   - items and bonus stars on the map disappear when the rain starts;
   - kisses, kits and gloves do nothing during the rain.
3. **How many coins:**
   - first win: `count = CFG.RAIN.BASE + CFG.RAIN.PER_WORLD × worldDifficulty` = 20 + 4 × d → Park 20, Field 24, City 28, School and Beach 32, Winter 36;
   - replay: `ceil(count × CFG.RAIN.REPLAY_SHARE)` (0.5) → 10, 12, 14, 16, 18;
   - each coin is worth `CFG.RAIN.VALUE` (1).
4. **Where they fall:**
   - on free walkable cells within `CFG.RAIN.RADIUS` (8 cells) of the players, split evenly between the players (the remainder round-robin);
   - not inside either house, not on water or walls, at least `CFG.RAIN.SPACING` (1 cell) apart;
   - with too few free cells in the radius, the radius grows by 2 until the coins fit;
   - deterministic from the level seed (the same run gives the same coins), so tests and the autopilot are stable;
   - they land over the first `CFG.RAIN.DROP` (1 s), staggered: a coin can be picked only once it has landed.
5. **Collecting:**
   - a player on his feet within the hero radius + `STAR_PICK` of a landed coin takes it: +1, a "+1" pop, the `coin` sound (rate-limited as on the win screen);
   - each player's count is kept per slot;
   - at the end the coins left fly up and fade over 0.3 s.
6. **The reward:**
   - a new reward part `rain` (per slot: the coins that player collected) is paid to that player, in the same way as his own stars and hugs;
   - it is **not** scaled by `WIN_SCALE`, not cut by rests, and **never part of the online friends' share** (SPEC-046);
   - local two players: one shared piggy bank as today, with both players' rain coins in the line;
   - the win screen shows the line "Coin rain +N" with the `ui_coin_rain` icon (SPEC-052; the coin sprite if it is missing), between Hugs and the total; zero → no line.

### Look and sound
7. **On screen:**
   - a big "Coin rain!" banner in the game's style for 1 s, then a big countdown 5…1 in the top middle, readable on phones (not below `PHONE_TEXT.title`), clear of the HUD;
   - the coins spin and glint like the bonus stars;
   - the phone camera follows the hero as usual;
   - the HUD shows the player's rain count beside the coin counter;
   - the `win` jingle plays at the win as today; the rain starts with `coin_rain` (SPEC-052); during the rain the music stays dipped and every pickup plays `coin`;
   - all texts in four languages.
8. **Pause during the rain:** pause works and freezes the countdown. Leaving the level during the rain counts as the win (as today) plus the coins collected so far.

### Online
9. **The Room runs the rain** (SPEC-013/046):
   - every connected kid collects for himself, and each kid's coins go into his own result;
   - a kid away (within `REJOIN_TIME`) collects nothing but loses nothing else;
   - the host's progress, the friends' bonus and the share are unchanged;
   - the snapshot carries the coins and the countdown;
   - the protocol is extended before release, so no version bump is needed if SPEC-014 isn't live yet; else the protocol grace of SPEC-014 applies.

### Balance and tests
10. **Autopilot:**
    - during the rain the autopilot collects greedily (nearest landed coin, paths around obstacles);
    - the balance report gets a section "Coin rain": the median coins collected per world, first win and replay, and the share of `count`;
    - target: a careful player collects 55–85 % of `count` in every world; if below, raise `RADIUS` density or `TIME` (never the count first) and report it;
    - every existing economy target keeps its colour: if "a replay per minute ≤ 60 % of a first win" turns red because of the rain, set `REPLAY_SHARE` lower (down to 0.3) and report it to Andrei.
11. **Core tests:**
    - only level 20 rains;
    - the counts per world for a first win and a replay;
    - placement rules (radius, spacing, no houses, water or walls, the even split between players, determinism by seed);
    - bots never collect;
    - every kid stands and is safe;
    - the rest counter doesn't grow during the rain;
    - the `rain` reward part per slot; not scaled, not cut, not shared online.
12. **Playwright** (phone and desktop):
    - beat a level 20 with the debug win: Dad walks home, the rain starts, the banner and countdown show, a scripted walk collects some coins, and after 5 s the win screen shows "Coin rain +N" with N equal to the collected coins;
    - two local players both collect into the line;
    - pause freezes the countdown;
    - leaving during the rain pays what was collected;
    - an online test against `wrangler dev`: two kids collect separately and each result has his own rain coins, outside the share.
13. **Docs:** `docs/game-design.md` (a "Coin rain" section with the table of counts); `docs/architecture.md` (the rain phase, the online snapshot fields).

## Implementation steps (TDD: failing test first in each)
1. Core: the rain phase, counts, placement, collecting, the reward part (unit tests).
2. Client: banner, countdown, coins, HUD count, sounds, win line, pause and leave.
3. Online: the Room's rain, snapshots, per-slot results.
4. Autopilot and the balance section; tune within AC 10.
5. Docs; reviews; merge.

## Numbers (kids may change)
| Key | Value |
|---|---|
| `RAIN.WAIT` / `RAIN.TIME` / `RAIN.DROP` | 3 s / 5 s / 1 s |
| `RAIN.BASE` / `RAIN.PER_WORLD` / `RAIN.VALUE` | 20 / 4 / 1 |
| `RAIN.REPLAY_SHARE` | 0.5 |
| `RAIN.RADIUS` / `RAIN.SPACING` | 8 cells / 1 cell |
| first win: Park, Field, City, School, Beach, Winter | 20, 24, 28, 32, 32, 36 coins |
| replay | 10, 12, 14, 16, 16, 18 coins |

## Texts
| Key | en | es | pt | ru |
|---|---|---|---|---|
| `coinRain` | Coin rain! | ¡Lluvia de monedas! | Chuva de moedas! | Монетный дождь! |
| `rLineRain` | Coin rain | Lluvia de monedas | Chuva de moedas | Монетный дождь |
