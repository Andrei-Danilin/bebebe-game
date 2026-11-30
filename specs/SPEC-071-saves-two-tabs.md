# SPEC-071 — Two windows of the game never overwrite each other's progress

Status: ready
Complexity: M
Branch: SPEC-071-saves-two-tabs
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** row 6.2 of `docs/reviews/2026-12-prerelease.md` (H8); a known BACKLOG row since SPEC-025 phase 2.
- **Andrei (2026-11-30):** the order of the follow-up specs (sixth).
- Rules of writing: `docs/process/simple-code.md`. Hard rule 7 (progress is player data) is the reason this is a HIGH.

## Description
A kid, or a parent, opens the game in a second window (a second tab, the installed app and the browser, a page restored by the Back button). Both windows keep the whole save in memory and write the **whole** save on every change. So the window that wrote last wins: Park 5 won in window A is gone as soon as window B, opened earlier, changes a hat. The backup copy follows the same writer, so it does not keep the lost progress either. "Erase all data" or a reset in one window is undone by the next write of the other. This spec makes a window notice that the save changed under it, take the newer one, and never write over a text it did not write.

## Goal
- No window ever overwrites a stored save it has not seen.
- What one window saves, erases, resets or imports is what the other shows next.
- The kid is told, once and kindly, when a window changed because of the other.

## Context
- `src/client/save.js:188-192,197-206`: each write is the whole save from memory (`writeMain`), and `-backup` is the previous text of the same writer. There is no `storage` listener in `src/` and no re-read on `pageshow`. `lastText` (the text this page last wrote or read) exists.
- `src/client/storage.js` is the only code that touches `localStorage`. A `storage` event fires in the **other** windows of the same origin only.
- Reset, erase and import: `grownups.js:235` (`eraseAll`), `reset.js`, `importSave`.

## Out of scope
- Merging two diverging saves field by field (a stale window that wrote something is told and takes the newer save; the narrow case of a frozen window whose last action is lost is accepted and tested).
- Any server-side save (BACKLOG: progress between devices).

## Acceptance criteria
1. **A window adopts the other's save.** When another window writes `bebebe-save`, this window re-reads it at once (`storage` event): progress, outfits, names, settings, language. If this window is in play, the adoption happens at the next safe moment (the level ends, before its result is paid) so a running level is not changed under the kid. → test: `tests/saves.spec.js` "two windows: a win in A shows in B" (two pages of one context; A wins Park 5, B's `__bb.progress` shows it; B then changes a hat and Park 5 is still in `storedSave`).
2. **Never write over a text this page did not write.** Before `writeMain`, the stored text is compared with `lastText`; if it differs (the event did not arrive, a page restored from the Back-forward cache), the page adopts the stored save, drops the pending write and shows the note. → test: `tests/saves.spec.js` "a stale window refuses to overwrite a newer save" (the storage event is blocked in the test, then B writes).
3. **A restored page re-reads.** On `pageshow` with `persisted` and on `visibilitychange` to visible, the page compares and adopts as in AC 2 before it can write. → test: `tests/saves.spec.js` "a page restored from the cache adopts the newer save".
4. **Erase, reset and import are not undone.** "Erase all data" in A: B adopts the empty state and writes nothing back; a reset and an import in A reach B the same way. The backup and the five snapshots are not overwritten by the stale window. → test: `tests/saves.spec.js` "an erase in one window is not undone by the other" (and reset, import).
5. **The kid is told once.** When a window adopted because of the other, a short note appears once per adoption (not per field) with the existing note style: "The game was changed in another window. Showing the newest save." in en, es, pt, ru. → test: `tests/saves.spec.js` "the note appears once" and `tests/i18n.spec.js` (all four languages).
6. **A single window behaves exactly as before.** No extra write, no note: `tests/saves.spec.js` and `tests/modules.spec.js` ("same save loaded") green; the write count of a normal win is unchanged. → test: `tests/saves.spec.js` "one window writes once per change and shows no note".
7. **No loop.** Adopting does not write (or the write is the identical text, which the event does not re-fire); two windows left open do not ping-pong. → test: `tests/saves.spec.js` "two idle windows stay quiet" (count the writes over a few simulated seconds).

## Implementation steps
1. Failing two-page tests for AC 1, 2, 4 first (the Playwright context shares `localStorage`).
2. In `save.js`: one `adoptStored()` (read, `useSave`, set `lastText`, raise the note), called from the `storage` listener, from `pageshow`/`visibilitychange`, and from `writeMain`'s compare. A deferred adopt while `mode === "play"`.
3. The note text and its four languages; docs; CHANGELOG; `npm run precache`.
4. **After this spec** `docs/reviews/2026-12-simplify.md` S-CL4 (the `FIELDS` table and the split of `save.js`) is easy: it is the next edit of the same file.

## Numbers and texts
| I18N key | en | es | pt | ru |
|---|---|---|---|---|
| `savedElsewhere` | The game was changed in another window. Showing the newest save. | El juego se cambió en otra ventana. Mostramos la partida más nueva. | O jogo foi alterado em outra janela. Mostrando o salvamento mais novo. | Игра изменилась в другом окне. Показываем самое новое сохранение. |

## Docs to update
`docs/architecture.md` "Save data" (the adopt rule, the compare before a write); `specs/BACKLOG.md`: close the two-tabs row; `CHANGELOG.md`: "Playing in two windows can no longer lose progress."
