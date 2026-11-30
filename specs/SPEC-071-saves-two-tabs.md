# SPEC-071 — Two windows of the game never overwrite each other's progress

Status: ready
Complexity: M
Branch: SPEC-071-saves-two-tabs
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** row 6.2 of `docs/reviews/2026-12-prerelease.md` (H8); a known BACKLOG row since SPEC-025 phase 2. Revised after the review of this branch: a window adopts only a stored save that is **valid and newer**; a missing key is **not** an order to erase.
- **Andrei (2026-11-30):** the order of the follow-up specs (SPEC-066 first, this one second; the save bugs go first).
- Rules of writing: `docs/process/simple-code.md`. Hard rule 7 (progress is player data) is the reason this is a HIGH. **This spec amends hard rule 7 in two places** (one new top-level field, one new device key), listed under "Docs to update".

## Description
A kid, or a parent, opens the game in a second window (a second tab, the installed app and the browser, a page restored by the Back button). Both windows keep the whole save in memory and write the **whole** save on every change. So the window that wrote last wins: Park 5 won in window A is gone as soon as window B, opened earlier, changes a hat. The backup copy follows the same writer, so it does not keep the lost progress either. "Erase all data" in one window is undone by the next write of the other. This spec makes a window notice that the stored save is a newer valid save, take it, and never write over a text it did not write. It does **not** make an emptied storage an order to erase: `save.js` writes "even when unchanged (storage may have been cleared behind the game's back)" on purpose, because browsers, cleanups and a parent's "clear site data" can empty storage while a game is open, and the game in memory is then the only copy of the progress. That rule stays, except when the other window says in writing that it erased on purpose.

## Goal
- No window ever overwrites a stored save it has not seen.
- What one window saves, resets or imports is what the other shows next; "Erase all data" in one window is not undone by the other.
- Storage that vanishes under an open page never costs the kid his progress.
- The kid is told, once and kindly, when a window changed because of the other.

## Context
- `src/client/save.js:188-192,197-206`: each write is the whole save from memory (`writeMain`), and `-backup` is the previous text of the same writer. There is no `storage` listener in `src/` and no re-read on `pageshow`. `lastText` (the text this page last wrote or read) exists. `writeMain` writes even an unchanged text, on purpose (the comment at `:189`).
- `src/client/storage.js` is the only code that touches `localStorage`. A `storage` event fires in the **other** windows of the same origin only; clearing storage by hand or by the browser raises `key === null` / `newValue === null`, which looks the same as an erase.
- Reset, erase and import: `eraseAll` (`save.js:476`, called from `ui/grownups.js:235`; it removes every `bebebe-*` key), `reset.js`, `importSave`.
- "Valid": `validSave` (the schema check `loadSave` uses). "Newer": see AC 1.

## Out of scope
- Merging two diverging saves field by field (a stale window that wrote something is told and takes the newer save; the narrow case of a frozen window whose last action is lost is accepted and tested).
- Any server-side save (BACKLOG: progress between devices).

## Acceptance criteria
1. **A window adopts a valid, newer save.** A save is **newer** when it parses, passes `validSave`, its text differs from `lastText`, and its top-level `savedAt` (a new field: `Date.now()` of the write, added by `writeMain`) is missing or **greater than** the `savedAt` this window last wrote or read. A missing `savedAt` (written by an older build) counts as newer when the text differs. When another window writes `bebebe-save`, this window re-reads it at once (`storage` event) and adopts it if newer: progress, outfits, names, settings, language. If this window is in play, the adoption happens at the next safe moment (the level ends, before its result is paid) so a running level is not changed under the kid. → test: `tests/saves.spec.js` "two windows: a win in A shows in B" (two pages of one context; A wins Park 5, B's `__bb.progress` shows it; B then changes a hat and Park 5 is still in `storedSave`).
2. **Never adopted: anything not valid and newer.** A stored text that does not parse, fails `validSave`, equals `lastText`, or has an older or equal `savedAt` than this window's is **not adopted**: the window keeps its memory and, at its next write, rewrites the main key from memory (as today). A corrupt text is left for the existing copy logic of the next start, not read as an order. → test: `tests/saves.spec.js` "a corrupt stored save, or an older one, is not adopted" (B's storage is set to broken text, then to an older valid save; A's `__bb.progress` is unchanged and A's next change rewrites a good save).
3. **Storage cleared under an open page keeps progress.** When the main key (or all of storage) is removed behind a window's back and **no erase marker** (AC 5) says it was on purpose, the window does nothing at the event and its next write rewrites the whole save from memory, copies included: the kid keeps his stars. → test: `tests/saves.spec.js` "storage cleared under an open page keeps progress" (page A has Park 3 won; the test clears `localStorage` through page B, both for `removeItem("bebebe-save")` and for `clear()`; A fires no note, its `__bb.progress` still has Park 3, and after one hat change `storedSave(A)` has Park 3 again).
4. **Never write over a text this page did not write.** Before `writeMain`, the stored text is compared with `lastText`; if it differs and is newer (AC 1: the event did not arrive, or the page was restored from the Back-forward cache), the page adopts the stored save, drops the pending write and shows the note. If it differs and is not newer (AC 2), the write goes on. → test: `tests/saves.spec.js` "a stale window refuses to overwrite a newer save" (the storage event is blocked in the test, then B writes, then A changes something).
5. **Erase on purpose is told by a marker.** `eraseAll` first writes the key `bebebe-save-erased` = `{ at: <ms> }` (a number only, no progress, no name; it is the one `bebebe-*` key the erase keeps), then removes the rest. A window that sees its main key gone **and** a marker with `at` greater than the time it last wrote or read the save adopts the empty state and writes nothing back; a marker older than that is ignored (a window that wrote after the erase has a newer save than the marker). Any new write by the erasing window's game clears the marker. → test: `tests/saves.spec.js` "an erase in one window is not undone by the other" (A erases, B adopts the empty state and `storedSave` stays empty after B's next tick) and "an old erase marker does not empty a window that wrote since".
6. **Reset and import reach the other window as saves.** A reset writes a valid empty-progress save and an import a valid imported one (both with a new `savedAt`), so AC 1 carries them; the backup and the five snapshots are not overwritten by the stale window. → test: `tests/saves.spec.js` "a reset and an import in one window reach the other" (two entries).
7. **A restored page re-reads.** On `pageshow` with `persisted` and on `visibilitychange` to visible, the page compares and adopts as in AC 4 before it can write. → test: `tests/saves.spec.js` "a page restored from the cache adopts the newer save".
8. **The kid is told once.** When a window adopted because of the other, a short note appears once per adoption (not per field) with the existing note style: "The game was changed in another window. Showing the newest save." in en, es, pt, ru. → test: `tests/saves.spec.js` "the note appears once" and `tests/i18n.spec.js` (all four languages).
9. **A single window behaves exactly as before.** No extra write, no note: `tests/saves.spec.js` and `tests/modules.spec.js` ("same save loaded") green; the write count of a normal win is unchanged (the only new content is `savedAt`; `saves-loaded.json` is compared without it, and is not re-recorded). → test: `tests/saves.spec.js` "one window writes once per change and shows no note".
10. **No loop.** Adopting does not write (or the write is the identical text, which the event does not re-fire); two windows left open do not ping-pong. → test: `tests/saves.spec.js` "two idle windows stay quiet" (count the writes over a few simulated seconds).
11. **Rollback keeps the new field.** An older build that does not know `savedAt` or `bebebe-save-erased` keeps the field (unknown top-level fields are held whole) and ignores the key (hard rule 7). → test: `tests/saves.spec.js` "an older build keeps savedAt" (the future-version fixture shape).

## Implementation steps
1. Failing two-page tests for AC 1, 2, 3, 4, 5 first (the Playwright context shares `localStorage`).
2. In `save.js`: `savedAt` in `writeMain`; one `adoptStored()` (read, check valid and newer, `useSave`, set `lastText` and `savedAt`, raise the note), called from the `storage` listener, from `pageshow`/`visibilitychange`, and from `writeMain`'s compare. A deferred adopt while `mode === "play"`. `eraseAll` writes the marker first; the listener reads the marker when the main key is gone.
3. The note text and its four languages; docs; CHANGELOG; `npm run precache`.
4. **After this spec** `docs/reviews/2026-12-simplify.md` S-CL4 (the `FIELDS` table and the split of `save.js`) is easy: it is the next edit of the same file.

## Numbers and texts
| I18N key | en | es | pt | ru |
|---|---|---|---|---|
| `savedElsewhere` | The game was changed in another window. Showing the newest save. | El juego se cambió en otra ventana. Mostramos la partida más nueva. | O jogo foi alterado em outra janela. Mostrando o salvamento mais novo. | Игра изменилась в другом окне. Показываем самое новое сохранение. |

## Docs to update
`CLAUDE.md` hard rule 7 (the new top-level field `savedAt` and the one extra device key `bebebe-save-erased`, which "Erase all data" keeps on purpose; the list of keys); `docs/architecture.md` "Save data" (the adopt rule: valid and newer; a missing key is not an erase; the marker; the compare before a write); `specs/BACKLOG.md`: close the two-tabs row; `CHANGELOG.md`: "Playing in two windows can no longer lose progress."
