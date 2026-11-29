# SPEC-050 — Polish 5: the boss stop off the kids' house, Online hidden until there is a server, the boss pictures, small online fixes

Status: done (merged by "Merge SPEC-050", see git log)
Complexity: M
Branch: SPEC-050-polish-5
Decided by:
- **Andrei (2026-11-29):** agreed with Claude's recommendations after the queue report:
  - the level-map path keeps away from the houses on the backgrounds;
  - the home screen hides "Online" while there is no server;
  - CI reruns of a known flaky test are allowed (AC 9);
  - the boss pictures are redrawn with the world houses, and `10_end` stays as it is.
- Art: the redrawn `art/9_1_boss_park`, `9_2_boss_field`, `9_3_boss_city`, `9_4_boss_school`, `26_1_bonus_beach`, `26_2_bonus_winter` (commit "art: boss pictures with the world houses", on master with this spec).
- Everything else: Claude (spec author), from `specs/BACKLOG.md`.

## Description
Small fixes found by the last queue and Andrei's review, plus the boss pictures that SPEC-049 AC 9b skipped.

## Acceptance criteria
### Menu and art
1. **The boss stop never sits on a house of the background** (BACKLOG, SPEC-049):
   - each world's map background has two keep-out areas: the kids' house at the bottom left and Dad's house at the top right. They go in `MENU_LOOK.map` as fractions of the page, one pair per world (or shared if they match), measured on the six new `18_map_bg_*`;
   - the 20 stops and the path keep out of them: the snake shifts or flips so that no stop and no stop's stars overlap a keep-out area, on desktop and on the 667×375 phone; the boss stop (20, larger) is checked too;
   - a test for every world on both sizes: no stop rectangle intersects a keep-out area; the path still visits 1 → 20 in order;
   - screenshots of the six maps in the report.
2. **"Online" is hidden while there is no server** (BACKLOG, SPEC-013): when `CFG.ONLINE.SERVERS` has no URL for the current mode (the live site until SPEC-014), the home screen shows no Online button, and its key or pad shortcut does nothing. `?server=local` (dev) still shows it. Tests for both.
3. **The boss pictures** (BACKLOG, SPEC-049 AC 9b):
   - regenerate the six story sprites from the redrawn `art/9_1…9_4`, `26_1`, `26_2` with `npm run assets` (same names, crops and size classes, within the art budget);
   - `10_end` and `11_win` stay unchanged (Andrei's decision);
   - screenshots of each boss card and story chapter in the report;
   - strike the BACKLOG row ("done in SPEC-050; `10_end` kept by Andrei").

### Online fixes (local, `wrangler dev`)
4. **The level is not reset when the crown passes** (BACKLOG, SPEC-013 fix check): when ownership passes in the lobby, `fixLevel` waits for the new owner's `setProgress` (it runs when `ownerMap()` arrives, not before). The chosen level stays if it is open on the new owner's map, and goes back to Park 1 only if it isn't. Test.
5. **No one-frame flash before the online win screen** (BACKLOG, SPEC-046 review): the client doesn't end the level on a lobby `roomState` while a result is expected, or the Room sends the results before the lobby broadcast. A frame-recorder test like SPEC-048's.
6. **The lobby map looks like the menu map** (BACKLOG, SPEC-046 review): one data-driven `paintStop` shared by `ui/map.js` and `ui/online-map.js`, so the lobby shows the boss marker on level 20 and the "done" stamp, as SPEC-046 AC 7 asked. The AC 1 keep-out areas apply to both.
7. **A friend left on the win screen joins the next level:** when the host starts the next level while a friend is still on the online win screen, the friend's screen shows "{name} started the next level!" with a 5 s countdown and **Join**. At 0, or on Join, the friend goes into the level; his hero isn't left idle. **Leave** stays possible. Texts in four languages. Test.
8. **Small leftovers:**
   - (SPEC-049 fix check) the frame lock must not hold a whole level on panels 0.2–0.6 % off a 60/120/30 Hz multiple: re-check the lock against the running average every `SNAP_RECHECK` (2 s) and release it when the average drifts out of `SNAP_TOL`. A test with a panel 0.4 % off;
   - (SPEC-049 fix check, LOW) the `;` in `src/client/online/play.js:185` goes before the comment; the resume-card fit test in `tests/tutorial.spec.js` restores the viewport in `try/finally`;
   - (SPEC-013 fix check, LOW) on the online result screen `myHeroes()` doesn't fall back to `littles.slice(0, G.players)` when `onlineSlot` is −1;
   - (SPEC-049 review) one generic card cancel in `errors.js` (the card's `[data-back]` button) for system Back, Escape and pad B, in place of the per-card branches in `input.js`.

### Process
9. **The rerun rule** (Andrei, 2026-11-29), in `CLAUDE.md` and `docs/process/orchestration-rules.md`:
   - a failed CI job may be rerun once (`gh run rerun <id> --failed`) when the red test is listed in BACKLOG as a known flaky test, the build is green, the commit is still the head of `master`, and the report names the test;
   - otherwise the old rule stands (rerun only for a green-tests / red-deploy glitch; a fresh run for anything else).

### Backlog housekeeping
10. **Strike through the rows** of AC 1–8 with "done in SPEC-050".

## Implementation steps (TDD: failing test first in each)
1. AC 1 and AC 6 (stops off the houses, the shared `paintStop`).
2. AC 2 (Online hidden), AC 3 (boss pictures).
3. AC 4, AC 5, AC 7 (online, against `wrangler dev`).
4. AC 8 leftovers.
5. AC 9 docs, BACKLOG, reviews, merge.

## Numbers
| Key | Value |
|---|---|
| join countdown | 5 s |
| `SNAP_RECHECK` | 2 s |

## Texts
| Key | en | es | pt | ru |
|---|---|---|---|---|
| `nextStarted` | {name} started the next level! | ¡{name} empezó el siguiente nivel! | {name} começou o próximo nível! | {name}: начинается следующий уровень! |
| `joinNow` / `joinIn` | Join / Joining in {n}… | Entrar / Entrando en {n}… | Entrar / Entrando em {n}… | Войти / Входим через {n}… |
