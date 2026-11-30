# SPEC-066 — A hostile or damaged save can never stop the game; newer data survives a rollback

Status: done (merged by "Merge SPEC-066", see git log)
Complexity: M
Branch: SPEC-066-save-hardening
Decided by:
- **Claude (SPEC-057 pre-release review, 2026-11-30):** the findings and the fixes below (`docs/reviews/2026-12-prerelease.md` rows 6.3, 6.4, 6.5, 6.10, 2.9, 2.18).
- **Andrei (2026-11-30):** the follow-up specs run in this order: the save bugs first (this one, then SPEC-071), then SPEC-067, 068, 069, 070, then the server cost limits (SPEC-072). The numbers stay; the order is the order of running.
- Rules of writing: `docs/process/simple-code.md` (the implementer reads it first; the net lines of `src/` are in the final report).

## Description
Today a save with a key named like an object's own method (`constructor`, `__proto__`, `toString`) in the list of owned things makes loading throw: the game does not start, and the grown-ups page (where a copy could be restored) cannot be opened. The same save arriving by a parents' code or a `#move=` link makes the import throw half way and switches saving off for the rest of the session. A save with a very deep unknown field can make every later save throw (found in Node; not reproduced in Chromium, WebKit untested). And a rollback to an older build cuts newer data out of the save (hard rule 7: fields are only ever added). Nothing of this is visible to a kid until it happens, and when it happens he loses everything. The fix keeps hard rule 7 true: **loading never throws**, and what a newer build wrote comes back unchanged.

## Goal
- `loadSave`, `importSave`, `readCode` and the `#move=` reader never throw on any text, and never leave saving switched off.
- Unknown data is kept and written back unchanged, to the depth the game can safely keep.
- A rollback to an older build, and forward again, loses no field.

## Context
- `src/client/save.js:117-118` `holdProgress` looks up `OWN_LISTS[k]` and `k in progress.upgrades` with a key from the save: for `constructor` the lookup finds an inherited function and `.some` throws. `:427-429` `replaceWith` sets `loading = true` and never resets it when the body throws. `:126` holds unknown top-level fields whole; `:199` `JSON.stringify` of the save runs on every write.
- `index.html:72-75` the boot script indexes `BOOT_TEXT[l]` with the stored language: `"constructor"` is truthy, the destructuring throws, `window.__bbBoot` is never set and the early error handlers are lost.
- `src/client/save.js:160` `names: typedNames()` and `outfits` are rebuilt in a fixed shape (`names.js:20-24`, `outfits.js:49-50`): unknown inner keys and extra bot names are cut. `:108` holds levels beyond this build's last only `if (fut)` (a higher version number). `src/core/progress-rules.js:112` rewrites an unknown `lastWorld` to `park`.
- Hard rules 7 and 3 (numbers in `CFG`): `CFG.SAVE_MAX_CHARGES` exists beside; the new depth limit is `CFG.SAVE_HELD_DEPTH`.

## Out of scope
- Two tabs overwriting each other (SPEC-071).
- The save's `FIELDS` table and the split of `save.js` (`docs/reviews/2026-12-simplify.md` S-CL4: it follows this spec and SPEC-071, which edit the same file).
- A gate on `#move=` for a device with no progress, and the privacy text (BACKLOG, security before Play).

## Acceptance criteria
1. **A stored save with prototype-named keys loads.** Keys `constructor`, `__proto__`, `toString`, `hasOwnProperty` in `progress.owned`, `progress.upgrades`, `progress.worlds` and the other keyed maps of the save: `loadSave()` returns, the game starts, the keys are treated as unknown data (kept as plain own properties and written back unchanged), and `Object.prototype` is untouched. Lookups use `Object.hasOwn`. → test: `tests/saves.spec.js` "a stored save with prototype-named keys loads and is written back".
2. **Import never throws and never leaves saving off.** The same save through `importSave`, the parents' code (`readCode`) and the `#move=` reader: no throw, the card or the note is the normal one, and `loading` is reset by `try/finally` in `replaceWith`. After the import a coin change **is written** (`storedSave(page)` shows it). → test: `tests/saves.spec.js` "an imported hostile save does not switch saving off" (three entries in a table).
3. **A loader that does throw falls back, never crashes.** In `loadSave`, if `useSave(s)` throws for any reason, the broken text is copied to `bebebe-save-broken`, then the newest valid copy is tried, else a fresh start with the existing "freshStart" note (the path of the corrupt-save tests). → test: `tests/saves.spec.js` "a save that makes the loader throw is recovered" (a test hook that makes `useSave` throw once).
4. **The boot script is safe.** `BOOT_TEXT` is read with `Object.hasOwn`; with the stored language equal to `constructor` or `__proto__` the page still sets `window.__bbBoot`, and a thrown error in a module still shows the boot error card. Both places a language can come from are tested: **the save's own `lang`** (the boot script's read, `index.html:72-75`) and **the old key `bebebe-lang`** (read once at the migration; `putOldSave` then `reloadGame`). → test: `tests/saves.spec.js` "a stored language named constructor does not break the boot" (a table of two entries: `lang` in `bebebe-save`, and the old `bebebe-lang`, each with `constructor` and `__proto__`).
5. **Held unknown values are bounded — this amends hard rule 7.** Hard rule 7 says "unknown fields … are written back unchanged"; from this spec on that holds **to a depth of `CFG.SAVE_HELD_DEPTH`**: an unknown value (top level, in `progress`, in `names`/`outfits`) deeper than that is **not held** (dropped at load, import and `readCode`), and so is a value whose `JSON.stringify` throws. (The rule's text is changed in `CLAUDE.md`, see "Docs to update".) The limit is `CFG.SAVE_HELD_DEPTH` (32 levels). A save with a 6 000-level unknown field imports, the field is gone from the stored save, and the rest of the save is intact. → test: `tests/saves.spec.js` "an unknown field deeper than the limit is dropped, the rest stays" (deterministic in every browser, because it checks the limit and not the engine's stack).
6. **A write that cannot be made does not throw.** `queueSave` wraps the stringify: a throw is treated as `storageFailed()` (the existing one-time note); the page keeps playing from memory. → test: `tests/saves.spec.js` "a value that cannot be written shows the note once and the game goes on" (a cycle put into an unknown field through `__bb`).
7. **Unknown inner keys of `names` and `outfits` come back.** Unknown keys in the `names` root and in each player's names object, in the `outfits` root and in each player's outfit object, and bot names beyond the fixed count, are held and written back unchanged by this build. → test: `tests/saves.spec.js` "a same-version save with extra names and outfit keys survives a write" with a new fixture `tests/fixtures/saves/rollback-same-version.json`.
8. **Out-of-range levels come back for every save version.** Stars and wins of levels beyond this build's last level of a world are held whatever the save's version number, and written back unchanged. → test: same file, "levels 21-25 of a same-version save survive a write".
9. **An unknown `lastWorld` is kept** while this build did not change it (the world itself is already held); `tests/fixtures/saves/future-version.json` gets `lastWorld: "moon"`. → test: `tests/saves.spec.js` "an unknown last world is written back".
10. **Valid saves behave as before.** `tests/fixtures/saves-loaded.json` and `events-baseline.json` stay green and are not re-recorded. → test: the existing `tests/modules.spec.js` "same seed, same game after the split" and the whole `saves.spec.js`.

## Implementation steps
1. Write the failing tests for AC 1–9 (hostile table + fixtures). For AC 5 the test builds the deep value as text, so it does not depend on the engine.
2. `Object.hasOwn` in `holdProgress` (and in every lookup of a key from a save in `save.js`, `progress-rules.js`, `names.js`, `outfits.js`); `try/finally` in `replaceWith`; the fallback in `loadSave`; `BOOT_TEXT` in `index.html` (then `npm run precache`: the inline script's CSP hash is regenerated).
3. `CFG.SAVE_HELD_DEPTH` and one `depthOk(value, max)` helper used where a value is held (a loop, not recursion, so the check itself cannot overflow); `queueSave`'s try/catch.
4. Hold the inner keys of `names` / `outfits`, the out-of-range levels and `lastWorld`; extend the fixtures.
5. `npm run precache`, `npm run docs:numbers` (a new CFG number), docs, CHANGELOG.

## Numbers and texts
| CFG / I18N key | value | note |
|---|---|---|
| `CFG.SAVE_HELD_DEPTH` | 32 | the deepest unknown value that is kept; far above anything the game writes (the deepest known value is 4) |

No new player-visible text (the notes `noSave` and `freshStart` already exist in en, es, pt, ru).

## Docs to update
`CLAUDE.md` hard rule 7 (the amended sentence: unknown fields are written back unchanged **down to `CFG.SAVE_HELD_DEPTH`**; AC 5); `docs/architecture.md` "Save data" (the held values and their depth limit, loading never throws, the rollback fixture); `CHANGELOG.md` `## [Unreleased]`: "A damaged or odd save can no longer stop the game from starting, and a rollback keeps newer data."
