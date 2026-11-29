# SPEC-052 — Real sounds for the world tricks and items, online sounds, online icons

Status: done (merged by "Merge SPEC-052", see git log)
Complexity: S
Branch: SPEC-052-world-sounds-icons
Decided by:
- **Andrei (2026-11-29):**
  - the world tricks and items get real sounds instead of the synth placeholders;
  - **the puddle sound must be a real splash and louder** (it is quiet today);
  - online and the coin rain get their own sounds;
  - the online screens get icons in the game's style instead of emoji.
- Files from Andrei (2026-11-29), on master with this spec:
  - `audio/src/{splash,sprinkler,truck,bell,wave,crunch,kick,bonk,whee,munch,freeze,join,leave,coin_rain}.mp3` (WAV masters in the gitignored `audio/wav/`);
  - `art/43_online_icons.webp`.
- Everything else: Claude (spec author).

## Context
- SPEC-050 added `PENDING_SPEC_052` in tests/audio/manifest.test.mjs; remove it when the sounds are mapped.
- SPEC-047 pipeline: `scripts/audio.json`, `npm run audio`, `assets/audio/`, `playSound(name)` in `src/client/audio/sfx.js`. A name with a file plays the file, else its beep (`SYNTH_OF` / `SFX`).
- SPEC-042/043 already call these names, and today they are beeps of their own name: `munch`, `kick`, `bonk`, `whee`, `freeze`, `bell`, `sprinkler`, `truck`, `wave`, `crunch`, `splash`. With a manifest entry they play the files with no code change.
- New names with no caller yet: `join` and `leave` (online lobby), `coin_rain` (SPEC-051's rain start).
- Emoji still drawn as text on the online screens: 👑 owner, 🤖 bot, 📶 reconnecting, 🔓 unlocked, 🔗 link, 🔑 join, ➕ create, 👫 the friends bonus line; the home Online button uses 👥 (`ui_friends`).
- Measured (Claude, from the WAV masters):
  - no clipping;
  - lengths close to the asked ones;
  - quiet: `sprinkler` (peak −23 dBFS), `crunch` (−14), `wave` (−11), `whee` (−10), `munch` (−8) — the pipeline's peak normalisation fixes these;
  - `splash` peaks at −2 dBFS but is short and thin.

## Acceptance criteria
### Sounds
1. **Config:**
   - `scripts/audio.json` gets the 14 entries: kind `sfx` for all (`sprinkler`, `truck` and `wave` play once per event, not as loops);
   - `npm run audio` makes them;
   - the budgets of SPEC-047 AC 12 hold (each ≤ 60 KB).
2. **The splash is louder:**
   - `splash` gets `gain` +4 dB and a new per-entry option `limit: true`: after the gain, a true-peak limiter holds the peak at −1 dBFS instead of clipping;
   - the option is part of the entry, so only `splash` is remade;
   - the local player's splash plays at full volume (others × `AUDIO.OTHERS` as today);
   - one splash per kid at most every 0.25 s while running through a puddle;
   - a test reads the splash's level from the manifest report: louder than before by at least 3 dB RMS, peak ≤ −1 dBFS.
3. **The trick and item names** play their files where SPEC-042/043 already call them: munch, kick, bonk, whee, freeze, bell, sprinkler, truck, wave, crunch, splash. Their beeps stay as the fallback.
4. **Online:**
   - `join` plays for everybody in the lobby when a kid joins (not for the joining kid himself);
   - `leave` plays when a kid leaves or drops (not when he is removed by the owner, which already shows its message);
   - both are quiet UI sounds (`AUDIO.OTHERS`).
5. **Coin rain:**
   - `coin_rain` is in the manifest for SPEC-051, which plays it when the rain starts;
   - if SPEC-051 is already merged when this runs, play it there.
6. **Docs:** `audio/src/SOURCES.md` lists the 14 new files (made by Andrei, same tool as the other sound effects); `docs/audio.md` gets the new rows of the "which sound plays when" table.

### Icons
7. **`art/43_online_icons.webp`:**
   - the sheet has three rows, and the **third row is a duplicate of the second: ignore it** (map only the top two rows, 10 sprites, left to right);
   - the names: `menu_online` (the big menu icon: two kids waving from two houses), `ui_crown`, `ui_bot`, `ui_reconnect`, `ui_unlock`, `ui_link`, `ui_key`, `ui_plus`, `ui_friends_bonus`, `ui_coin_rain`;
   - keep small pieces with their icon: the heart and the dotted line of `menu_online`, the crown's sparkle lines, the dotted arrow of `ui_reconnect`, the heart of `ui_friends_bonus`, the falling coins of `ui_coin_rain`;
   - `menu_online` uses the menu icon size class of sheet 28; the rest the small icon class of sheet 34;
   - within the art budget.
8. **Use them:**
   - `EMOJI_ART` gets 👑 → `ui_crown`, 🤖 → `ui_bot`, 📶 → `ui_reconnect`, 🔓 → `ui_unlock`, 🔗 → `ui_link`, 🔑 → `ui_key`, ➕ → `ui_plus`, 👫 → `ui_friends_bonus`;
   - the home screen's Online button uses `menu_online` like Play, Story and Character use theirs;
   - SPEC-051's "Coin rain" win line uses `ui_coin_rain`;
   - 👥 keeps `ui_friends` elsewhere.
9. **The no-emoji test** (`tests/art.spec.js`, SPEC-032) also covers:
   - the Online menu, Create and Join, the lobby's Map and Friends tabs (owner, bot, reconnecting and locked states);
   - the online win screen with the friends bonus line;
   - no emoji drawn as text there with the art loaded.

## Implementation steps (TDD: failing test first in each)
1. Audio config and the `limit` option; `npm run audio`; manifest and budget tests; the splash level test.
2. `join` / `leave` in the lobby; the splash rate limit.
3. Icons: the sheet mapping (top two rows), `EMOJI_ART`, the home button; the no-emoji test on the online screens.
4. Docs, reviews, merge.
