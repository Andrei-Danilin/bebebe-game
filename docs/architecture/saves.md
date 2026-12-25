# Save data

How the game keeps a child's progress: the one save key and its fields, the copies, migration, recovery, the parents' code, erase, the Android store, and the two-window rule.

Part of the code map: [architecture.md](../architecture.md).

## Save data

Progress is player data (CLAUDE.md hard rule 7). The code is `src/client/save.js` (the module that owns every `bebebe-*` key), `storage.js` (the backends, the only code that touches `localStorage`), `progress.js` / `outfits.js` / `names.js` (the pieces of the save the game uses),
`native.js` (the app bridge).

The pure rules live in `src/core/progress-rules.js`: `freshProgress`, `loadProgress`, `cleanWorld`, `cleanOwned`, `cleanSeen`, `cleanFinds`, `cleanSecrets`, `badProgressFields`, `grantRewards`.

### Backend (`storage.js`)

- A backend is `{ get, set, remove, keys, sync, peek }`. Every method but `peek` is a Promise that never rejects.
  - `get` gives the text, `null` (absent) or `undefined` (could not be read).
  - `set` / `remove` give `true` when it worked.
  - `keys` gives the stored `bebebe-*` keys.
  - `peek(key)` is the one synchronous read (the stored text now). Only `localBackend` has it; a wrapped backend answers `undefined` and is never compared.
- The default `localBackend` is `sync`: each write is done inside the call, so a flush on hide completes before the page can be killed. Every error is caught.
- `wrapBackend` makes any other backend safe: a throw or a rejection becomes a failed read (`undefined`) or write (`false`). The tests swap in an async in-memory store through `window.__bbSaveBackend` (read by `loadSave`).
- In the Android app `useNativeStorage()` (`save.js`) swaps in `nativeBackend` (see [The Android app's store](#the-android-apps-store)).

### The one key `bebebe-save`

Owned by `save.js`: `{ version, progress, outfits, names, lang, rev, migrated, persist, langAsked, quality, qualityAuto, settings, entitlement, online, ... }` (`KNOWN_TOP`; each field is checked by `TOP_VALID`).

- `version` = `SAVE_VERSION` (3; a schema id in `save.js`, not a `CFG` number).
- `progress` = the shape in [progress](#progress) (`seen`, `finds`, `secrets` inside it).
- `outfits` by item id: `{ p1: { hair, hat, jacket, pants, extra }, p2: {...}, big, dadExtra }` (`outfitsToIds` / `outfitsFromIds` in `outfits.js`). An unknown id gives that slot's default, so a list may change its order.
- `names` = the typed names ([names](#names)).
- `lang` = `en|es|pt|ru`.
- `rev` = the two-window counter ([Two windows](#two-windows)).
- `migrated` = old key to the FNV-1a fingerprint (hex) of its raw value at the last migration (`null` = absent).
- `persist` = `{ asked, granted }`.
- `langAsked` = `false` on the first save of a device with nothing stored (the language screen is due, `langPending()`), `true` after a choice or Escape (`answerLang()` queues the save at once). Older saves have no field and never see the screen.
- `quality` = the picture quality chosen on the grown-ups page: `"auto" | "high" | "medium" | "low"`; no field = never chosen = auto.
- `qualityAuto` = `{ tier, day }`: the tier Auto stepped down to in play on a touch device, and the day of it ([look-art.md](look-art.md#quality-tiers)). No field = nothing remembered. A start does not write it, a choice by hand clears it, junk is dropped. Android Auto Backup carries it to a new phone like `quality`.
- `settings` = the Music and Sounds switches `{ music, sfx, ... }` (anything but `false` is on; no field = every switch on). An old save with `muted: true` and no `settings` turns both off; its `muted` stays as written.
- `entitlement` = `{ value: "full" | "free", source: "store" | "test", at }`, written only by `setEntitlement`. `"beta"` is never stored. No field = free.
- `online` = `{ name: { adj, animal }, share }`. `name` is the picked online name, two indices below `CFG.ONLINE.NAME_PARTS`
  (read by `onlineNameField`, written by `setOnlineNameField`). 
  `share` is the percent of an online level's coins for the friends, 0-100 in steps of `CFG.ONLINE.SHARE_STEP` (read by `onlineShareField`, missing or damaged = `SHARE_DEFAULT`; written by `setOnlineShareField`). Unknown fields inside it are kept. It travels with the progress code like `names`.
- **A device's own fields** are `migrated`, `persist`, `langAsked`, `quality`, `qualityAuto`, `settings`, `entitlement`: a restore and an import keep this device's, and the parents' code leaves them out.

**`SAVE_VERSION` rule:** an added field never raises `SAVE_VERSION`, because an older build keeps unknown fields unchanged (hard rule 7) and a raise makes it refuse the parents' code (`codeTooNew`). A changed shape is not allowed (a new field name instead). Only a spec that says why an older build would misread the save raises it, and it then changes `tests/core/save-version.test.mjs`.

**Version history that still matters:** version 2 added the finds, version 3 the secrets. A build that knows only 1 or 2 refuses a newer code (`codeTooNew`, "update the game"), plays a stored save of 3 as a newer version's (`future`) and writes back the fields it does not know (`held`). Codes and saves of version 1 import with no finds; of 1 and 2 with no secrets.

### Schema rule and unknown data

Fields are only ever added; a field whose shape changes gets a new name.

- **Held data.** What this version does not know is kept and written back (`holdSave` / `holdProgress` fill `held`, merged in `saveObject`): top-level fields, worlds, world fields, owned lists and ids, upgrade keys, seen keys, and outfit ids (while that slot stays on its default).
- **A newer save (`future`).** A save with a higher `version` is played and written back with its own `version` and every field it had, never downgraded. A known field that fails this version's check (`TOP_VALID`, `badProgressFields`) is written back unchanged; the default is used only in memory.
- **Held for every version** (a rollback to this build and forward again loses nothing):
  - the unknown inner keys of `names` and `outfits` (the roots and each player's outfit);
  - bot names past the fourth (`held.extra`);
  - the levels past this build's last one (`worldOver`: stars, won, and `unlocked` while this build has not changed it);
  - an unknown `lastWorld` (written back until play sets the last world: `setLastWorld`, called by a world pick and a won level).
  - Fixture: `tests/fixtures/saves/rollback-same-version.json`.
- **Known fields** are validated and defaulted by `loadProgress`.
- **`rev`** is never held (`KNOWN_TOP`, `TOP_VALID`).

**Loading never throws:**

- `held`'s maps are built from entries (`unknownOf` / `pickKeys`: a key named `__proto__` or `constructor` is only a key), and a key from a save is looked up with `Object.hasOwn`.
- `useSave` and the migration of the old `bebebe-progress` first drop (`dropDeep`, `depthOk`: a loop, not recursion) every entry of the root, `progress`, their maps, each world and its stars / won map (`DROP_LEVELS` = 5 levels of the structure) whose value is nested deeper than `CFG.SAVE_HELD_DEPTH` (32; the known data is at most 4 deep).
  - The entry that is too deep goes, not its map; an array holding a too-deep value goes whole. So no write can overflow the stack.
  - A `JSON.stringify` that throws anyway is caught in `queueSave`: it logs the error, sets `storageFailed` (the one-time note) and the game plays from memory.
- A loader that throws anyway (`tryUse`, which logs through `ports.logError`: message and stack head, never the save) makes the save a broken one in `loadSave` (see [Recovery](#recovery)).
- A restore or an import that throws (`replaceWith`) puts the game back as it was (`saveObject()` taken first, loaded again), keeps `loading` off and returns `false`. The grown-ups page shows the "doesn't work" note; `move.js` leaves this device's game.
- `readCode` refuses a code longer than a moved save may be (`CFG.MOVE_MAX`, in base64url characters).
- The inline script of `index.html` looks the language up with `Object.prototype.hasOwnProperty.call` (no `Object.hasOwn`: the card for an old browser must show on one) and only for a string.

### progress

`progress` is `{ worlds: { park|field|city|school|beach|winter: { unlocked: 1..20, stars: { [n]: 1..3 }, won: { [n]: true } } }, lastWorld, coins, inv: { mittens, mega, kisses, rescues }, equip: [p1, p2], owned: { hats, jackets, pants, big, extra, dadExtra: [id] }, upgrades: { fastFeet, longItems, quickHelp }, seen, finds, secrets }`.

Defaults come from `freshProgress()` (every world `freshWorld()` = `{ unlocked: 1, stars: {}, won: {} }`; `owned` empty lists; `upgrades` all 0). `resetProgress` uses it too and keeps `lastWorld` = the shown world. The old key is `bebebe-progress`.

**`loadProgress(pv)`** never throws:

- Each world goes through `cleanWorld` (broken gives the default; `unlocked` clamped to 1..20; stars only for n 1..20, capped at `CFG.STARS_PER_LEVEL`). A missing world of `WORLDS` becomes `freshWorld()`.
- `won` keeps only `true` for n 1..20, and **every level with stars counts as won** (old saves).
- An unknown `lastWorld`, or a locked one (`worldOpen` gives `locked`), becomes `park`.
- `inv` is merged with the defaults; `inv.kisses` / `inv.rescues` are forced to whole numbers >= 0 (missing = 0).
- `coins` becomes a whole number >= 0 (`wholeCoins`).
- `owned` goes through `cleanOwned` (only ids of paid items of that list, no repeats, broken = empty).
- `upgrades` go through `cleanUpgrades` (whole numbers 0..top, broken = 0).
- A save that was bought at old prices loads its kits, upgrade levels and clothes unchanged: nothing is refunded or re-charged (fixture `pre-spec-026.json`).

**Flat-progress migration.** A save with the old flat `unlocked` / `stars` (`hasFlatProgress`) moves them into the Park
(`unlocked` = min(20, old), stars for n <= 20, higher levels dropped).
If it also has `worlds` (an old tab wrote the flat fields back), they merge into the Park: the larger `unlocked`, the best stars per level. The flat fields are left out of the result. They can come only from an old `bebebe-progress` read by the migration or the stale-tab merge. Coins, inventory, equip and names are untouched.

**World lock** has no save field: it is computed from `won` and per-world progress (`worldOpen`; fixture `pre-spec-030.json`: Park 3 / Field 5 / City 1 gives Park, Field, City open, School locked). 
`giveReward` writes stars / `won` / `unlocked` only into `worldProgress()` (the current world) and sets `lastWorld`. 
The fast time is `fastTarget(world, n)` (by the difficulty index). Coins: see [Coins economy](core-systems.md#coins-economy).

**`seen`** is `{ intro, boss_park, boss_field, boss_city, boss_school, bonus_beach, bonus_winter, ending, trick_<world>, tip_boots, tip_cloak, tip_shield, tip_mittens, tip_find, snake, tutorial, albumAt, wardrobeAt, tutorialPending }`.

- `tip_<id>`: the first-meeting tip of that thing has been up `LOOK.TIP_LOOK.read` s (`client/tips.js`).
- `cleanSeen` works over `SEEN_IDS` (`story.js`). Only `true` counts, unknown keys are dropped, a missing or broken value becomes all `false`. Fixtures: `pre-spec-022.json`, `pre-spec-029.json`.
- `albumAt` and `wardrobeAt` are ISO date texts, absent until the album / wardrobe is opened. A date later than now + `CFG.FINDS.dateSlackDays` (1 day) is dropped, because it would keep the red dot off for ever.
- `tutorialPending` is the one `seen` entry that is a string: a stop of `TUTORIAL_STOPS` (`story.js`: `intro`, `a`, `game1`, `b`, `c`, `d`, `game2`), present while a first-launch tutorial was left before its end, **absent** otherwise (`cleanSeen` adds it only for a valid stop, so every other save loads exactly as before).
  - Only `game1` (the lesson's stop) is written, whichever way the learning goes; an older build understands it. The other stops come from older saves and resume the same way, so none is ever removed.
  - The flag is cleared when the card is **shown**, and the stop is kept in `resume.js` for Yes, so a reload with the card open never asks again.
  - An older build keeps it as an unknown `seen` key.

### Found stickers (`progress.finds`)

`progress.finds = { <id of CFG.FINDS.list>: <ISO date> }`.

- `cleanFinds` / `cleanSeen` (`progress-rules.js`) keep only listed ids with a date text. An old save, a broken field or a wrong value means nothing found.
- `badProgressFields` lists a `finds` that is no object (a newer version's save keeps it unchanged). `save.js` holds the ids of a newer build (`held.finds`) and writes them back.
- **The only merge** is the old-key merge (`mergeStale`, `unionDated`): the union, the earliest date of each id. Two windows never merge; they adopt the newer whole save.
- A find dated later than now + `CFG.FINDS.dateSlackDays` (1 day: a clock set ahead, or a code from a device whose clock is behind) keeps the sticker with its date clamped to now (hard rule 7: never lose it to a date).
- Every kept date is stored as ISO text, `new Date(Date.parse(d)).toISOString()` (the same for `secrets`).
- The copy comparison `holding()` is `[stars, owned items + finds + secrets, coins]`.
- The code carries the finds with their dates (it is the whole save). Reset clears them and `albumAt`; its copy holds them (undo brings them back). Erase removes them with the save.

### Secrets (`progress.secrets`)

`progress.secrets = { <id of CFG.SECRETS.list>: <ISO date> }`: the same shape and rules as `finds`.

- `cleanSecrets` (one `cleanDated` with `cleanFinds`) keeps only listed ids with a date text; a date too far ahead becomes now.
- `badProgressFields` lists a `secrets` that is no object. `save.js` holds the ids of a newer build (`held.secrets`). `mergeStale` uses the same `unionDated` (the union, the earliest date of each id).
- `economy.js addSecret` records one at the moment it fires (`secrets.js foundSecret`, then `saveProgress()`), so a lost level, a pause or a closed tab keeps it.
- The code carries the secrets (version 3); reset clears them (the reset copy holds them); erase removes them with the save. There is no online record (a secret never fires in a Room).

### Accessories

- **Owned:** `progress.owned.extra` and `progress.owned.dadExtra` are the ids of the earned accessories. `cleanOwned` over `OWNED_LISTS` keeps only ids of their list that are not free; a missing or broken list is empty.
- **Worn:** `outfits.p1.extra` / `p2.extra` (an id of `EXTRAS`) and `outfits.dadExtra` (an id of `DAD_EXTRAS`).
  - `outfits.big` stays a plain id (an older build reads it as one), so Dad's accessory is a sibling field (a changed shape gets a new name).
  - A missing or unknown id (`indexOfId`) is none. An id of a newer build is held (`h.outfits`) and written back while the kept one is unchanged.
- **The grant is never an event.** `grantRewards(progress)` (`progress-rules.js`) puts every id `rewardsOwed` names (the item's `from`: a full album page or n secrets) into `owned`.
  - It runs at the end of `loadProgress` (so a load, a merge of the old key, a parents' code, a restored copy and an import all go through it) and after `addFind` / `addSecret`.
  - It only adds: an item is never taken away except by Reset (the reset copy holds the lists: undo brings them back) and Erase.
  - `mergeStale` unions `owned` per list of `OWNED_LISTS` and calls `grantRewards` after it. Ids of a newer build are held per list and written back.
- No old key knows these fields, and they raised no `SAVE_VERSION`.

### outfits

- Read at start into `skinSel` and copied to `skinKeep`; the save always stores `skinKeep`, so never a locked item.
- The old key `bebebe-outfits` (`{ p1: { hair, hat, jacket, pants }, p2: {...}, big, v }`, **indexes** into `HAIRS` / `HATS` / `JACKETS` / `PANTS` / `BIG_SKINS`) is read only by the migration.
- **Outfit adoption** (at the migration only): an old progress **without** an `owned` field (`hadOwned` false: everything was free then) gets the worn paid items added to `owned` (`adoptWorn`). Every other start goes through `fitOutfitsToOwned` (a worn item not owned is taken off, not given away). It needs a real reload: outfits are not part of `loadProgress`.
- **`loadOutfits(save)`** (`__bb.loadOutfits`) is the pure merge the start code runs and never throws. The old key was written with `v: 2`; a save with `v` < `DAD_SINCE_V` (or none) and `big: 0` gets the dad (Classic was the old default).
- `bebebe-place` is no longer read (the place is the world); old saves may still have it. `lang` (old key `bebebe-lang`) is `en|es|pt|ru`.

### names

`names` (old key `bebebe-names`) is `{ p1, p2, big, bots: [b1, b2, b3, b4] }`. Only typed names are stored; `""` = the language default. Every field is cleaned on load; missing or broken data becomes the defaults.

### Migration

`loadSave` with no `bebebe-save`, in order:

1. Read every old key raw (`OLD_KEYS` = `bebebe-progress`, `bebebe-outfits`, `bebebe-names`, `bebebe-lang`).
2. The key-presence facts first:
   - no `bebebe-progress` = a first launch: with nothing stored at all, the language is English and `langAsked: false`, with no browser detection; otherwise `detectLang`;
   - a progress without `owned` gets the worn paid clothes (`adoptWorn`; only on a real migration, never after a failed load);
   - a flat save moves into the Park;
   - outfits with `v` < 2 and `big: 0` become the dad.
3. Build `bebebe-save`, write it, read it back.
4. Store the fingerprints in `migrated` with it, so the record exists only if the write was intact.

**Old keys are never written or deleted** (only by "Erase all data"). `bebebe-place` and `bebebe-skins` (v1-2d) are not read. Every known old save shape is a fixture in `tests/fixtures/saves/`.

**Stale-tab merge** (`mergeStale`, every start): an old key whose fingerprint differs from `migrated` (an old tab or an old cached build wrote it) is merged again after a `-before-migration` snapshot.

- Merged: best stars per level, the higher `unlocked`, `won`, owned items and seen scenes joined.
- Not merged: coins, stock and upgrades stay `bebebe-save`'s; a changed old outfits / names / lang key is ignored (`bebebe-save` wins).
- Then the new fingerprints are stored. A reset keeps `migrated`, so the old keys are not migrated again.

The inline (non-module) script of `index.html` reads the language from `bebebe-save`'s `lang`, then `bebebe-lang`, then the browser.

### Copies

Each copy is stored as `{ at, save }`.

- `bebebe-save-backup`: the previous save, written when a write changes it.
- `bebebe-save-session`: the save as loaded at the first start of a local day. It is replaced only when the stored copy is `CFG.SAVE_SESSION_DAYS` or more days old, so a bug later that day never reaches it.
- Snapshots: `bebebe-save-before-migration`; `-before-import`; `-before-restore` (one slot: each restore replaces it).
- Two reset copies, `-before-reset` and `-before-reset-2`.
  - The save of a reset is always kept. Of the older reset copies the one that holds more stays with it: fewer stars, then fewer owned items, then fewer coins = holds less (`holdsLess`). So a second reset after a little play loses neither progress.
  - Of the pair, the one that holds more is `-before-reset` (the undo). Both are listed under Restore a copy.
- `bebebe-save-broken`: a stored save that fails to parse or validate, kept as raw text before anything is written. It is never overwritten while one is there, and is cleared by a restore or an import.
- `COPY_NAMES` = `backup`, `session`, `migration`, `reset`, `reset2`, `import`, `restore`: the recovery order is backup, session, then the snapshots newest first.

### Recovery

- A broken `bebebe-save` loads the newest valid copy (note `saveRecovered`), else the old keys as frozen at the migration (`saveRecovered`, no gifts), else a fresh game (`freshStart`). The `-broken` copy of a save the loader threw on is kept only while that slot is free.
- The grown-ups screen lists the valid copies (`listCopies`) and restores one (`restoreCopy`): the save before it becomes `-before-restore`. Restoring `reset` is the undo; that copy is then removed.

### Writes

- `queueSave()` puts the whole save into `pending` (only the last write per key waits) and flushes on a microtask (several changes of one task = one write).
- `flushSaves()` also runs on hide / `pagehide` (`lifecycle.js`) and before a WebGL reload.
- Writes are applied in call order: a `sync` backend writes inside the call, any other is chained after the previous write answered (`lastWrite`).
- Nothing is queued before `loadSave` applied the stored save (`loading`, `loaded`) or after "Erase all data" (`erased`).
- `savesSettled()` flushes the pending writes and answers when every write has been answered: `true` when each was stored and the main key is not left unstored, else `false` (the app updater waits for it; `false` means "not safe": no bundle switch, no Play install).

### Failed storage

The probe at start (`bebebe-probe`: write, read back, remove), or any failed `set`, sets `saveInfo.noSave`: the game plays from memory and the menus show `noSave` once per session (no error card).

A failed probe or an unreadable `bebebe-save` also sets `saveInfo.saveOff`: the stored keys are still read and played, but this session writes no `bebebe-save*` key (a nearly full storage could otherwise take a fresh save over the real one).

### `persist()`

`navigator.storage.persist()` is asked once, after a start that can write, only where it never prompts: it is skipped on a Firefox / Gecko user agent (`promptsForPersist`). If `persisted()` is already true it is recorded as granted without asking. The answer is the `persist` field.

### Save states

`saveState()` = `__bb.save.info`:

- `loading` (inside `loadSave`), then `loaded`.
- `erased`: after "Erase all data"; nothing more is written, and the page reloads.
- `future`: the save is from a newer version.
- `noSave` / `saveOff`: see Failed storage.
- `recovered`: `backup` | `session` | a snapshot name | `old` | `fresh` | `null`.
- `notes` (due) / `shown`; `copies` (stored); `pending` (writes waiting); `persist`.
- `stale`: `false` | `"save"` | `"erase"` (see Two windows).

### The parents' code

`BB1.<base64url of the UTF-8 JSON save>.<FNV-1a hex of that JSON>` (no `CompressionStream`).

- The JSON carries `version` and leaves out this device's `migrated`, `persist`, `langAsked`, `quality`, `qualityAuto`, `settings` and `entitlement`.
- `readCode` ignores spaces and line breaks. A wrong prefix, part count, base64, checksum or root gives `codeBad`; a higher `version` gives `codeTooNew`.
- `importSave` takes the `-before-import` snapshot, then the code's save goes through the normal schema (`replaceWith`): this device's migration record and persist answer stay, so its old keys are not merged in.
- Import accepts codes of every save version: the code is the way to move progress from the web / PWA to a store app (another origin).

### Erase all (`eraseAll`)

It waits for the writes already started, writes the marker `bebebe-save-erased` = `{ rev }`, then removes every other `bebebe-*` key (the backend's `keys()` + `SAVE_KEYS` + `OLD_KEYS` + `bebebe-place`, `bebebe-skins`). This is the one place old keys are deleted. It then reads the save key back from the store (and the WebView's `localStorage`): when it is gone, `eraseAll` answers `true` and the page reloads as on a new device (the first-launch flow); its start is the first write and clears the marker. When a store kept it (or cannot be read) it answers `false`, writing resumes, and the grown-ups screen asks the question again with a line on top (`eraseFailed`), without a reload.

If a full storage refuses the marker key first, `eraseAll` removes the other keys, writes the marker, and removes the save last.

### The Android app's store

In the app every key above (the save, its copies, the erase marker, `bebebe-errors`) lives in Capacitor Preferences (SharedPreferences `CapacitorStorage`, which Auto Backup carries). `useNativeStorage()` swaps in `nativeBackend`: `sync` (each write is posted at once; the bridge keeps call order), no `peek`, so the two-window guard is off (the app has one window).

- **Backup.** Auto Backup carries the plugin's `CapacitorStorage.xml` (`res/xml/backup_rules.xml`, `data_extraction_rules.xml`); `tests/native.spec.js` pins the name against the plugin's source. On a device the save survives an app update and a clear-cache.
- **The move** (`moveSave`, once, behind the marker `native-save-moved`):
  - The marker is written in the native backend and has no `bebebe-*` name, so Erase keeps it: an erased save is never brought back.
  - The WebView `localStorage` main save goes in when Preferences has none or a lower `rev`, is read back and compared, then the marker is written and every local `bebebe-save*` key is removed.
  - A failed step leaves both stores and no marker (the next start retries).
- **A silent plugin.** A plugin that does not answer a probe read (`LOOK.SAVE_NATIVE_TIMEOUT` s, one retry at twice that) puts the game on `silentBackend` (plays from memory, `saveOff`), never back on `localStorage`.
- `eraseAll` also clears the WebView's `localStorage`.
- **The update replay floor:** the native store also holds `native-update-issued`, the highest `issued` (signing time) of a game-update manifest the app accepted (`acceptedIssued` / `setAcceptedIssued` of `save.js`, used by `app-update.js` through `main.js`).
  - It has no `bebebe-*` name, so "Erase all data" keeps it (a test pins it), and it is not in the save or its copies.
  - The updater waits for `savesSettled()` (bounded by `CFG.APP_UPDATE.FLUSH_WAIT`) before it switches bundle or installs an update. A downloaded Play update whose saves were not written tries again after `CFG.APP_UPDATE.FLUSH_RETRY` s.
- Tests: `tests/core/native-storage.test.mjs` (fake plugin), `tests/native.spec.js` (a faked `Capacitor.Plugins.Preferences`).

### Two windows

The save carries the top-level integer `rev`, a counter, so two open windows never overwrite each other's progress.

- **Stamping.** `writeMain` stamps `rev` (`stamp`) as the text is written: `seenRev + 1` when the payload (the save without `rev`) changed since this window last wrote or read it, else the same `rev` and the same text.
- **`seenRev`** (the rev this window last wrote or read) starts at `loadSave` as `max(rev of the stored save, rev of the marker)`.
- **Adopt rule** (`newerSave`): the stored text is taken when it parses, passes `validSave`, differs from `lastText`, and its `rev` is missing or not older than `seenRev` (an equal `rev` with another text is newer: an old build rewrote it).
  - A missing key is an erase only when the marker's `rev` is greater than `seenRev` (then the window reloads and starts as the erasing one did). Otherwise storage was cleared by accident and the next write brings the memory back.
- **When it runs** (`checkStored`): before every `writeMain` (a newer save drops the write), on a `storage` event of the main key or `clear()`, on `pageshow` with `persisted`, and on `visibilitychange` to visible (`lifecycle.js`).
- **In a menu** the save is taken at once (`takeSave`: the loader with saving off, put back on a throw; `ports.progressReplaced` rebuilds the menu; the note `savedElsewhere` is queued).
- **In a level** (not `inMenus()`) it is only marked (`stale`, `info.stale`) and writes are dropped. `payLevel` and `applyOnlineResult` call `adoptStale(true)`, which first looks at the stored save whether or not one is marked (a newer save first seen at the result is adopted too), so the result is paid on the newest save. `main.js`'s frame calls `adoptStale()` for the first menu frame.
- **Transitions:** `loaded` to `stale` in a level (a `storage` event, a write's compare), taken by `adoptStale` at `payLevel` / `applyOnlineResult` (a forced look first) or in the first menu frame, back to `loaded`. An erase is never downgraded by what the other window writes after it.
- **An erase seen in a level.** A missing key with a newer marker sets `erased` at once (nothing more is written, the error log included) and keeps the decision (`stale` is `"erase"`). At the result the page reloads and pays nothing, even when the other window has written a fresh save over the marker since.
- **Restore, import, reset** call `checkStored()` first, so the grown-up's action and the `-before-*` snapshot are built on the newest save.
- **Hostile numbers:** a `rev` that is not a whole number in `0..2^50` is no rev (`goodRev`; a missing one counts as newer), so a stored `1e308` cannot freeze the counter.
- A stored text the loader throws on is `refused`: not adopted again, never the next backup.
- **The marker** keeps its `rev` through "Erase all data" (one number, so other open windows follow; not an identifier). It is cleared by the first write made after it was read.
- **Web only:** a native backend answers `peek` with `undefined` and has no `storage` event, so none of this runs there.
- **Lost on purpose while pending:** the star coins that level's events added, and the pause menu's sound switches (stale memory).
- **Limits:**
  - An old build's write after this window's first write is refused (today's last writer wins).
  - An old build that is open undoes an erase (it does not know the marker).
  - The mirror: an erase made in an OLD build (it writes no marker) is undone by an open new window, which sees only a missing key.
  - If an adopted save is in a world this build shows as closed (a reset made in the other window), the result of the running level is paid into that world's record as it is.

### The error log

`bebebe-errors` is its own key (read by `loadSave`, written through `save.js` `writeErrorLog`): the local error log, an array of `{ message, stack, version, mode, level, count }` (at most `CFG.ERROR_LOG_MAX`). A broken value or a non-array is empty. It never holds names or save content, and it is never sent.

### Tests

- `tests/saves.spec.js`: migration, copies, recovery, held fields, the code, erase, two windows, persist (uses `window.__bbSaveBackend`).
- `tests/core/save-version.test.mjs`: the `SAVE_VERSION` rule.
- `tests/core/native-storage.test.mjs` and `tests/native.spec.js`: the Android store.
- `tests/fixtures/saves/`: every known old save shape plus `current`, `future-version`, `rollback-same-version`, `stale-tab`.
- Helpers (see [Tests and CI](tests-ci.md#tests-and-ci)): `storedSave(page)`, `putOldSave(page, keys)`, `reloadGame(page)`, `__bb.loadProgress(save)`, `__bb.loadOutfits(save)`, `__bb.save.flush()` before reading `localStorage` directly.
