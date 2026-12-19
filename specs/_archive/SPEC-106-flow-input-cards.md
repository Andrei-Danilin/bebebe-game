# SPEC-106 — Flow split, one input table, one card module, messages decoded once, no lose screen

Status: done (merged by "Merge SPEC-106", see git log)
Complexity: M
Branch: SPEC-106-flow-input-cards
Decided by: Andrei (2026-12-19, from the Fable whole-code review, findings Q4, Q5, Q7, Q8 and Q9 of `docs/reviews/2026-12-fable.md`; the lose screen is removed because "no game over" is a kids' rule and the core has no lost phase). No game rule and no number changes. The one change a player can meet: NumpadEnter now works on every screen where Enter works.

## Description
Nothing changes for the players, except that the second Enter key (the number pad's) does what Enter does on the Character screen, the win screen and the story chapters, as it already did on the other screens. Behind the screens, the biggest client module (`flow.js`, 527 lines, 82 exports, 31 importers) is split into focused modules, the keyboard and gamepad mapping becomes one table per screen, the two builders of the same DOM card become one, the Room's `roomState` and `result` messages are checked once where they arrive, and the lose screen (which no child can reach) is removed with its texts and jingle.

## Goal
- A change to level start, payout or navigation touches one small module, not `flow.js`.
- A new screen picks the one input style; "OK" is written once.
- A card change is made once.
- Whether a server message is trusted does not depend on who reads it.
- Nothing is drawn, audited or translated that no child can see.

## Context
- `flow.js` holds the screen change (`setMode`), the game's life (build, start, pause, banner, online level), the payout (events, `payLevel`, the online result) and the menus' navigation (map, level card, tips, Character tabs, story, scenes).
- `input.js` maps keys (`onKey`) and pad buttons (`onPadButton`) in two long `if` chains; `ui/home.js` already has the table form (`keys` / `pad` per action). The two chains are the top two of the complexity baseline. Enter, NumpadEnter and Space are written three ways; Character, win, lose and the story chapters ignore NumpadEnter.
- `errors.js showCard` and `ui/grownups.js card` + `button` build the same DOM card (`#id.bb-card`, box, row, buttons); `flow.js` exports a second `showCard` (the level card).
- `online/net.js` stores `net.state = m` and `net.result = m` as they arrive; the checks are in `flow.js applyOnlineResult` and in each reader of `lobby.js`.
- The core has no lost phase: `mode "lose"` is only opened by tests.

## Out of scope
- The win screen's own look and keys, other than NumpadEnter. B3 of the review (the win screen acts on Space / Enter / Q from its first frame): no input guard exists today, so it is a BACKLOG row, not invented here.
- A wire change: `COMPAT` and `PROTOCOL` stay (a decoder drops or clamps what a reader would never use; it adds no field and removes none the readers read).
- The `ui` ↔ `three` layers, the other findings of the review.

## Acceptance criteria
1. `flow.js` is split with no behaviour change into `nav.js` (`setMode`, the one writer of the screen through `setModeValue`, and the selection state the screens share), `payout.js` (the game's events, the reward, leaving a level, the online result), `level.js` (the client's games: build, start, pause, banner, press, online level), `scenes.js` (the story and the scenes), `menus.js` (map, level card, tips, Character tabs) and a small `flow.js` (the transitions that cross them: `goBack`, `toMap`, `toHome`, `nextLevel`, `shopAfterWin`, `resetMenus`, the toggles). Every importer imports from the new home; there is no re-export shim; `__bb` keeps every key (`tests/fixtures/bb-keys.json`, `showCard` stays the `__bb` key of the level card); both import graphs stay acyclic; the module table and the depth lists of `docs/architecture.md` follow. → tests: `tests/modules.spec.js` "only nav.js calls setModeValue", "the old flow.js names live in one module each", "the depth lists in architecture.md are the real depths", "the client's import graph has no cycle", "the __bb surface is unchanged"
2. `decodeRoomState(m)` and `decodeResult(m, problems)` sit beside the snapshot decoders (`src/core/snapshot.js`) and are called once, in `online/net.js`. A `roomState` or `result` that is malformed is dropped (`null`), an out-of-range number is clamped or the field dropped, an unknown line reason is dropped; `net.state`, `net.result` and the hooks only ever hold the decoded shape. A `null` or non-object message is dropped too. The result's problems are still logged (`online result: gain | line | amount`). `lobby.js` and `applyOnlineResult` trust the shape. The wire format and `COMPAT` do not change. → tests: `tests/core/snapshot.test.mjs` "decodeRoomState / decodeResult drop or clamp what is malformed", `tests/online.spec.js` "a result that lies is not trusted…" (kept), "a malformed roomState or result never reaches the screens"; `tests/core/compat.test.mjs` unchanged and green
3. One input table: `KEYS[mode]` lists the actions of each screen with `keys` and `pad` (the home screen's form), `OK` is the one set `Enter`, `NumpadEnter`, `Space`. `onKey` and `onPadButton` only look the action up. The Character screen, the win screen and the story chapters accept NumpadEnter; every other key and button does what it did. `onKey` and `onPadButton` leave the top of the complexity baseline (`npm run quality -- --update`). → tests: `tests/menus.spec.js` "NumpadEnter does what Enter does on the Character, win and story screens", the existing key and pad tests unchanged
4. One card module `ui/card.js` builds every DOM card over the game (`showCard`, `hideCard`, the highlight and the keyboard / pad steps); `errors.js`, `ui/grownups.js` (the gate, the grown-ups views, the Full game card) and the other card users call it; the copies are gone. Flow's level card export is renamed `openLevelCard` (the `__bb` key stays `showCard`), so no two exports share a name. The CSP is unchanged (no inline style is added; a changed hash is regenerated by `npm run precache`). → tests: `tests/modules.spec.js` "one module builds the DOM cards", the existing card, gate, grown-ups, back and tip tests unchanged
5. The lose screen is removed: the `lose` mode, its screen (`loseDesktop`, the phone branch, `endActions("lose")`, `shopAfterLose`, `retryLevel`'s lose use), keys and pad buttons, `ui/screens.js` cases, `audio/music.js`, the `lose` / `loseSub` texts in four languages, the `LOSE_TITLE_DESK` and `PAPER.loseBox` numbers, the `lose` jingle (`scripts/audio.json` → `npm run audio`), and every test and fixture that opens or draws it, with `tests/audit-screens.js`. The win screen and every screen a child reaches stay the same. → tests: `tests/modules.spec.js` "the lose screen is gone", `tests/i18n.spec.js`, `tests/layout-audit.spec.js` (the list has no lose screen), `tests/core` audio tests (manifest fresh)
6. Docs: module rows of `docs/architecture.md` (at most 250 characters each) and the reference files under `docs/architecture/` describe the new modules as they are now; `docs/architecture/states.md` has no lose mode; one CHANGELOG line (NumpadEnter works on every screen); BACKLOG: the Q4 / Q5 / Q7 / Q8 / Q9 rows are removed, the B3 row says what is left (the win screen's first-frame guard). → test: `tests/modules.spec.js` "the code map stays a map"

## Implementation steps
1. Spec commit. 2. AC 5 (lose) first: it shrinks `flow.js`, `input.js` and `win.js`. 3. AC 1 (split), then AC 3 (the table is written on the split imports), AC 4, AC 2. 4. Docs, `npm run precache`, `npm run shards`, `npm run quality -- --update`, `npm run prepush`, push, watch the quick run, close.

## Numbers and texts
Removed: `I18N` `lose`, `loseSub` (en, es, pt, ru); `LOOK.LOSE_TITLE_DESK`, `LOOK.PAPER.loseBox`. No new text.

## Docs to update
`docs/architecture.md` (module rows, depth lists, the `setModeValue` line), `docs/architecture/client.md`, `states.md`, `core-game.md`, `core-systems.md`, `online.md`, `look-art.md`, `docs/audio.md` (no lose jingle), `docs/game-design.md` (the generated numbers section: `npm run docs:numbers`), `CHANGELOG.md`, `specs/BACKLOG.md`.
