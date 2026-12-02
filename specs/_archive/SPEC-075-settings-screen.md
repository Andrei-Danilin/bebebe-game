# SPEC-075 — A Settings screen on the home screen, drawn like the game; picture quality in plain sight and never silently low

Status: done (merged by "Merge SPEC-075", see git log)
Blocked: after SPEC-054 (it wires the system Back of the grown-ups page, BACKLOG 2.5 — this spec moves that page) and SPEC-074 (button roles and sizes, which the new screens use)
Complexity: L
Branch: SPEC-075-settings-screen
Decided by:
- **Andrei (2026-12-01):**
  - the picture quality is picked automatically; on his phone it picked a low one and "it felt like something was broken". It is hard to find (only on the grown-ups page). Picture quality is **not a parental-control setting**: it goes where anyone finds it, from the start menu;
  - the same for purchases and the rest: **the entrance must be drawn on the home screen**, so it is clear at once where to go;
  - the grown-ups page itself is **redrawn in the style of the main menus** (the lobby, the level picker), with understandable grouped buttons, not a grid of identical green buttons — "people will go there to make their settings";
  - the Settings button is **the rightmost icon of the home corner, the gear only, no word, on a beige disc like the sound icon; the music icon gets the same beige disc**; quality, music, sounds and language are **not** behind the grown-ups gate;
  - the mock-up, approved by Andrei (2026-12-01: "the rest is excellent") with the corner change above: https://claude.ai/artifact/AjQhcRTUQBJrM3PumF32Qs (three boards: home, Settings, For grown-ups).
- Claude: the grouping, the quality rules, the names.

## What we know (read from SPEC-054-android-app 08af3ca)

- The grown-ups page is **DOM** (`src/client/ui/grownups.js`: `card("grownups", …)`, class `bb-card page`, one `.row` of CSS buttons styled in `index.html`). It holds, in one flat row: copy / paste code, reset progress (+ undo), music, sounds, network panel, picture quality (sub-view Auto / High / Medium / Low), full game (`showFullGame`), restore an older copy, error log, erase all, OK; lines: version, the quality line, notes. Everything except the music / sound / network switches passes the multiplication gate (`parentGate`); erase always asks it again.
- The only way in: **"For grown-ups"** on the "How to play" page (`story.js`, id `story:grownups`).
- The home corner (`home.js` `homeIcons`): language (globe + code), music, sound.
- Quality (`adaptive.js`, `quality.js`, `LOOK.QUALITY`): in auto mode a start probe draws the home scene 8 times at the high tier (2 skipped for shader compiling, at most 600 ms) and picks by the median: ≤ 10 ms high, ≤ 22 ms medium, else **low**. In play the p95 over 3 s above 45 ms for 5 s steps down one tier. Low = pixel ratio 1 (a third of an iPhone's pixels per side), no MSAA, 512 shadow map, no paper grain, half the decor: blurry and bare. Nothing tells the player; the choice is saved per device (`qualityChoice`).
- The full game: `openFullCard` / `showFullGame` (SPEC-045 AC 5); the purchase itself is SPEC-055.

## Acceptance criteria

### A. The entrance on the home screen

1. **A Settings button in the home corner, the rightmost one** (right of the sound icon): the `ui_gear` picture alone, no word, on its own beige disc, the same size as the sound icon (`id: "home:settings"`, `aria`/test text "Settings"). Keyboard: **`KeyG`** (Escape stays "back", `KeyS` is Story); gamepad: a free button the implementer picks (9 is Play) and writes in `LOOK`. Corner order, left to right: language, music, sound, settings.
1b. **The music icon gets the same beige disc as the sound icon** (Andrei, 2026-12-01): today `homeIcons` draws a white disc (`MENU_LOOK.pill`) behind `ui_music_on/off`; the disc takes the beige of the `ui_sound_on` badge (a `LOOK` colour sampled from that picture), so the four corner icons look like one set.
2. The "For grown-ups" button on the "How to play" page is removed (one entrance).

### B. The Settings screen (no gate)

3. **A new menu mode `settings`** (in `MENU_MODES`, `resetMenus`, Esc / pad B / system Back → home), drawn on the canvas in the paper style of the lobby and the level picker: the paper card with tape (`ui/paper.js` content box), a title row (◀ Back on the left, gear + "Settings" in the middle, the version small on the right), two columns as on the mock-up's board 2.
4. **Left: "Game"** (white box, one row per setting: picture, name, choices as paper chips — the chosen one green with ✓, the others grey):
   - **Picture**: Auto / High / Medium / Low, and one line under it: "Now: <tier>" (in auto the tier in use; it also says "simplified for smooth play" when auto is below high);
   - **Music**: On / Off; **Sounds**: On / Off (the same switches as the home icons, `toggleMusic` / `toggleSound`);
   - **Language**: EN / ES / PT / RU (the same as the home globe).
   A change applies and saves at once, as today; nothing here asks the gate.
5. **Right, top: "Full game"** (a yellow box: crown, one line "All worlds and levels, forever", one orange button). Until SPEC-055 the button opens what `showFullGame` opens today; once the game is owned the box says so with ✓ and no button. **The purchase itself always passes the gate** (SPEC-055 keeps that rule).
6. **Right, below: "For grown-ups"** (key picture, one line "Moving progress, copies, reset", one blue button "Open") → the gate → the grown-ups screen.

### C. The grown-ups screen (behind the gate)

7. **A canvas screen in the same style** (mock-up board 3), mode `grownups`, Back → Settings. Three boxes side by side, each a short title, one line saying what it does, the buttons at the bottom:
   - **"To another device"** (blue): Copy code, Paste code;
   - **"Progress copies"** (green / grey): Restore a copy, Reset progress (with its undo next to it while it is armed, the SPEC-033 flow unchanged);
   - **"This device"** (pink): Erase everything (asks the gate again, as today).
   A small line at the bottom: version, Error log, Network panel: on / off.
8. **The text field stays DOM**: the code copy / paste, the error log and the list of copies open as today's DOM sub-views over the canvas (they need a selectable text area); their buttons get the paper look in CSS (`btn_*` as `border-image`) and the role sizes of SPEC-074, so they do not look like another app. Their Back returns to the grown-ups screen.
9. The gate is asked once when entering; actions inside pass at once (as today: "the page itself was gated"), except Erase.
10. **Back everywhere**: system Back (Android, SPEC-054's wiring), Esc, pad B: sub-view → grown-ups → Settings → home. The SPEC-054 test of BACKLOG 2.5 is moved to the new screens, not deleted.
11. Keyboard and gamepad move a highlight over the chips and buttons (as on the other menus); Enter / A presses.

### D. Picture quality that does not look broken

12. **Auto never starts at low.** The start probe picks high or medium only (`pickTier` at start: ≤ `highMs` high, else medium). Low comes only from a step-down in play or by hand.
13. **One retry before stepping below high at start**: if the first probe says medium, it probes once more after the first idle second on the home screen (shader compiling and page load are over) and takes the better result. Both numbers go to `__bb.quality` (`probeMs`, `probeMs2`).
14. **The player is told, once, in plain words.** When auto runs below high (from the start or after a step-down), the home screen shows a yellow note at the bottom (the place and look of the "new version" note, SPEC-038): "Picture simplified for smooth play · Change". A tap opens Settings with the Picture row highlighted. It shows once per session, and not again after the player chose a tier by hand. A step-down during a level does not interrupt play: the note waits for the home screen.
15. The quality sub-view on the old page and `qualityLine` go away with the page; the four names keep their i18n keys (`qualityAuto` …), new keys for the note and "Now: …" in all four languages, each fitting its role size (SPEC-074 audit).

### E. Tests

16. `tests/layout-audit.spec.js`: the Settings screen (auto at high / auto at medium with the note line / a tier by hand; full game owned and not), the grown-ups screen (reset armed and not), the home with the quality note — each one line in `SCREENS`, in all languages and sizes; `npm run shots` (SPEC-074) shows them.
17. `tests/grownups.spec.js` moves to the new screens: the gate on entering, erase asks again, copy / paste / restore / reset / undo work as before, the version and the error log. New `tests/settings.spec.js`: the home button opens Settings (tap, key, pad), every choice applies and is saved (quality, music, sounds, language), nothing on Settings asks the gate, Back paths of AC 10.
18. `tests/quality.spec.js`: the start never picks low (`__bbProbeMs` = 40 → medium); the retry of AC 13 takes the better result; the note appears for auto below high, not for a tier chosen by hand, once per session, and its tap opens Settings on the Picture row.

### Docs

19. CHANGELOG: "Settings on the home screen: picture quality, music, sounds, language; the full game and the grown-ups' tools in one place, drawn like the rest of the game; the game tells you when it simplifies the picture". `docs/architecture.md`: the two modes, what is DOM and why. Store screenshots are not part of this spec.

## Out of scope

- The purchase flow and restore purchases (SPEC-055); any change to the gate itself.
- New art: the screens use existing pictures (`ui_gear`, `ui_key`, `ui_crown`, `ui_eyes`, `ui_globe`, `ui_music_on`, `ui_sound_on`, the `btn_*` papers). A drawn "Settings" icon by the kids can replace `ui_gear` later (BACKLOG).
- Changing what the tiers drop (D-4) or the step-down thresholds.

## Implementation steps (failing test first)

1. Tests of AC 16–18, red.
2. Quality rules (AC 12–14) — small and separate, can merge first if the rest takes long.
3. The Settings mode and the home button (AC 1–6).
4. The grown-ups screen, the DOM sub-views restyled, Back (AC 7–11); remove the old page and the How-to-play button.
5. i18n (all four languages, fitting), docs, CHANGELOG, the shots sheet in the report.
