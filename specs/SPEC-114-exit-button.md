# SPEC-114 — An exit button on the home screen of the Android app

Status: ready
Complexity: S
Branch: SPEC-114-exit-button
Decided by: Andrei, 2026-12-20 ("may we add an exit button? There is none now and it is not always convenient to leave") — that the app has the button. Claude: where it sits, its look and its words.

## Description
On the home screen of the **Android app** a small button "🚪 Exit" sits in the top left corner (the corner icons — language, music, sound, settings — are in the top right). It asks the same question the system Back button asks, "Leave the game?", with the same Yes and No: Yes closes the app, No closes the question. In a browser or the installed web app (PWA) the button is not there: a web page can not close itself reliably, and the browser has its own way out.

## Goal
- A kid or a parent can leave the app from the home screen without the system Back button.
- One question, one way out: the button opens the dialog that Back and Escape open; nothing new decides whether the app closes.

## Context
- `src/client/back.js`: `askLeave()` opens the "leave?" card (Yes → `leave()` → `exitApp()` of the app's App plugin, SPEC-054 AC 6; No → `stay()`). `initBack` puts `ui.homeBack` = "ask, or, with the dialog open, No"; `flow.js goBack` calls it on the home screen (Escape, pad B, the system Back).
- `src/client/native.js` `isNative()` is the one reader of the app bridge (true only in the app's WebView; the debug flags are ignored there).
- `src/client/ui/home.js`: the corner icons are `cornerIcon` / `homeIcons` (round pictures, touch and mouse only — none of them has a key); every button has a role of `LOOK.BTN.text` (SPEC-074) and is made by `fitButton` of `ui/btnlayout.js`.
- Keyboard and gamepad: Escape and pad B on the home screen already open the question (SPEC-033); the new button adds no key of its own (like the other corner buttons), so nothing is taken from the keys of Play, Story, Character and Online.

## Out of scope
- A close button on the web or the PWA (`window.close()` is refused for a page no script opened).
- Exit buttons on other screens (the map, the pause card): the pause card's own way out is unchanged.
- Any gameplay, core, protocol or save change: no `COMPAT` bump, no balance run.

## Acceptance criteria
1. In a browser (not the app) the home screen has no exit button. → test: `tests/native-phone.spec.js` "AC 114-1: the web has no exit button"
2. In the app (`isNative()`) the home screen draws the button `home:exit` in the top left corner, label "🚪 Exit" (a role of `LOOK.BTN.text`, one line, never cut), on a phone (667×375) and on a computer, clear of the corner icons and of the column. → test: `tests/native-phone.spec.js` "AC 114-2: the app's home screen has the exit button, top left, clear of the others"
3. Pressing it opens the "Leave the game?" card, the one back.js opens (the same card id, no second dialog); No closes it and the app stays; Yes calls `App.exitApp()` once. A second press while the card is open does nothing new. → test: `tests/native-phone.spec.js` "AC 114-3: the exit button asks 'Leave the game?'; No stays, Yes calls App.exitApp()"
4. The label is in `en`, `es` (voseo), `pt` and `ru` and fits its role size in all four at the five audited sizes: the layout audit has the screen "home (app)" (the audit fakes the bridge in the page). → tests: `tests/i18n.spec.js` (keys in four languages), `tests/layout-audit.spec.js` "home (app)"
5. Touch, mouse, keyboard and gamepad: the button is pressed by tap and click; Escape and pad B on the home screen open the same question as before (unchanged, still tested by `tests/back.spec.js`). → test: `tests/back.spec.js` (existing)
6. `tests/modules.spec.js` and the `__bb` fixture are unchanged (no new `__bb` key; the tests read `buttonRects`).

## Implementation steps
1. Failing tests for AC 1–3 (`tests/native-phone.spec.js`, its `fakeApp`), the audit line for AC 4.
2. `I18N.exit` in four languages; `LOOK.MENU_LOOK` `home.exitW` / `phoneHome.exitW`; `homeExit()` in `ui/home.js` drawn by `drawHome` only when `isNative()`; its action is `ui.homeBack`.
3. `npm run precache`, `npm run prepush`, push, the Tests run.

## Numbers and texts
| key | value | en | es | pt | ru |
|---|---|---|---|---|---|
| `I18N.exit` | — | Exit | Salir | Sair | Выйти |
| `LOOK.MENU_LOOK.home.exitW` | 110 UI px | | | | |
| `LOOK.MENU_LOOK.phoneHome.exitW` | 96 CSS px | | | | |

## Docs to update
`architecture.md` (the home screen's buttons and `isNative`), `CHANGELOG.md` (Unreleased), `docs/android.md` if it lists the app's screens.
