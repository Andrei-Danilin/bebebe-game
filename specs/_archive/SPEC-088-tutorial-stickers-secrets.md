# SPEC-088 — Tutorial page D: look for stickers and secrets

Status: done (merged by "Merge SPEC-088", see git log)
Complexity: S
Branch: SPEC-088-tutorial-stickers-secrets
Decided by:
- Andrei (2026-12-03, project thread): the tutorial gets pictures about the Album and the jokes, "enough to show the idea, so the kids know there is something to look for"; he drew the sheet `art-inbox/54_tutorial_d.webp` from Claude's prompts and approved it ("пойдет?" → put it in).
- Claude: the page's place (after page C, before the second practice game), the four captions below, the fallback page.

## Description
The tutorial explains the rules and the items, but nothing tells a child that the levels hide stickers for the Album (SPEC-076) and that funny things done to Dad unlock secrets in the Book of secrets (SPEC-077). A fourth sheet, D, with four panels, shows it: a kid with a magnifier finds a sticker; the sticker flies into the album; Dad snores "Zzz" on a bench while a kid peeks with "?"; the Book of secrets with "?" cards.

## Goal
The first-launch tutorial, its replay and "Pictures" on How to play show page D (four panels with captions in four languages) after page C; nothing else in the tutorial changes.

## Context and acceptance criteria
1. **The picture.** Copy `art-inbox/54_tutorial_d.webp` (1200×896, the same 4:3 four-panel layout as `33_tutorial_c`) to `art/54_tutorial_d.webp` (Andrei's source folder; `art-inbox/` is not committed), add `{ "src": "54_tutorial_d.webp", "resident": false, "mode": "paper", "size": "background", "name": "tutorial_d" }` to `scripts/assets.json` next to the other tutorial sheets, `npm run assets` (writes `assets/tutorial_d.webp`, `ART_NAMES`, the sprite list and hash of `sw.js`, then precache). Check the four panel crops `LOOK.MENU_LOOK.scene.panels` cut this sheet's panels cleanly (it was drawn in the same grid; if a crop cuts a panel, the sheet gets its own crops, one data entry, not a second code path). → test: the asset/art tests that list every `ART_NAMES` entry stay green; `tests/tutorial.spec.js` "page D draws the tutorial_d sheet".
2. **The step.** `TUTORIAL_STEPS` becomes `["a", "game1", "b", "c", "d", "game2", "ready"]`; every list of the sheets in `src/client/tutorial-data.js` (`stepArt`, `SHEET_ORDER`, `"pics"`, `tutorialArtNames`) reads one shared list of the sheet letters (`["a", "b", "c", "d"]` written once) instead of three copies. "Pictures" shows A1…D4. The practice-only path (`PRACTICE_STEPS`) is unchanged. A saved resume point of an older build (SPEC-049, the step index of a quit first-launch tutorial) must still resume at the same step or a sane one: check how it is stored (index or name) and, if it is an index, map it so nobody who quit at `game2` lands on page D's place by accident (a name needs nothing). → tests: `tests/tutorial.spec.js` "the first-launch tutorial goes A, practice 1, B, C, D, practice 2, ready"; "Pictures shows sixteen pages"; the existing resume test stays green (add a resume-from-old-index case if the index is stored).
3. **The captions** (`I18N.*.tut.d`, four lines each; use the game's existing words for the Album and the Book of secrets: `albumTab`, `secretsTitle`):
   - en: "Look closely on the levels: a sticker is hiding somewhere!" / "Every sticker goes into your Album. Fill a page to get a surprise!" / "Dad can be very funny! Try odd things and see what happens…" / "Every funny moment is a secret in the Book of secrets. Find them all!"
   - es (Argentina, voseo; a sticker is a "figurita", as in `foundBy`): "¡Mirá bien en los niveles: en algún lado se esconde una figurita!" / "Cada figurita va a tu Álbum. ¡Completá una página y llevate una sorpresa!" / "¡Papá puede ser muy gracioso! Probá cosas raras y mirá qué pasa…" / "Cada momento gracioso es un secreto del Libro de secretos. ¡Encontralos todos!"
   - pt (Brazil, você; a sticker is a "figurinha" — use the word `foundBy` uses in `pt`): "Olhe bem nas fases: tem uma figurinha escondida em algum lugar!" / "Cada figurinha vai para o seu Álbum. Complete uma página e ganhe uma surpresa!" / "O papai pode ser muito engraçado! Tente coisas diferentes e veja o que acontece…" / "Cada momento engraçado é um segredo do Livro de segredos. Encontre todos!"
   - ru: "Смотри внимательно на уровнях: где-то спряталась наклейка!" / "Каждая наклейка попадает в Альбом. Собери страницу — получишь сюрприз!" / "Папа бывает очень смешным! Пробуй странные штуки и смотри, что будет…" / "Каждый смешной момент — секрет в Книге секретов. Найди их все!"
   If a line misfits the page's caption box at 640×360 in some language (the audit fails), shorten the text, never the size. → tests: `tests/i18n.spec.js` (all four keys); the layout audit.
4. **The fallback page** (SPEC-029 AC 6: a page with no picture draws a figure and icons): `CFG.TUTORIAL_LOOK.pages.d` with four entries from existing sprites (for example `["kids", "<a find/sticker icon>", "fx_sparkle"]`, `["kids", "<album icon>", "fx_hearts"]`, `["dad", "<snore or zzz fx if one exists>", "fx_dust"]`, `["kids", "<book/secret icon>", "fx_sparkle"]`; pick names that exist in `ART_NAMES`, the art test fails otherwise). → test: the existing "a page without its picture draws the fallback" test covers D (extend its sheet list if it names the sheets).
5. **Audit.** One line per new screen state in `tests/audit-screens.js` (page D1 and D4 of the tutorial, like the C pages are listed, if they are listed); `PW_FONT=ci npx playwright test tests/layout-audit.spec.js` green. `tests/shards/plan.json` re-packed (`npm run shards`) for the added tests.

## Out of scope
New practice-game steps or hints about stickers and secrets in a practice game; any change to the Album, the Book or the secrets themselves; redrawing sheets A–C.

## Implementation steps
1. Picture + assets (AC 1). 2. One sheet list + the step + resume check (AC 2). 3. Captions (AC 3). 4. Fallback (AC 4). 5. Audit + shards (AC 5). `npm run precache` after the src changes; `npm run prepush` before each push.

## Docs to update
`docs/game-design.md` (the tutorial's order of pages); `docs/architecture.md` only if a structure changed (the sheet list); CHANGELOG `## [Unreleased]`: "The tutorial has a new page: look for stickers and secrets"; BACKLOG: nothing to strike unless a row asks for it.
