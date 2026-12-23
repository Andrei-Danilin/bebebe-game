// The save module — the one owner of storage. It talks to storage only through a backend (storage.js: Promises; the default is
// localStorage). One key, bebebe-save = { version, progress, outfits (by item id), names, lang, migrated (the fingerprints of the
// old keys), persist, …unknown fields kept }.
// - loadSave() (awaited by main.js's boot before the first level): a storage probe; the old keys (bebebe-progress, -outfits,
//   -names, -lang) migrate once; they are never written or deleted (only "Erase all data"); an old key whose fingerprint changed
//   is merged again (mergeStale). A save from a newer version is played and written back with its version and every field it had (a known field failing this version's schema: unchanged; the default only in memory).
// - Copies: bebebe-save-backup (the previous write), -session (the save as loaded at the start of a session on an earlier day,
//   at most every CFG.SAVE_SESSION_DAYS), snapshots -before-migration / -before-reset / -before-import; a save that fails to parse
//   or validate is kept unchanged in -broken and the newest valid copy is loaded (saveRecovered; with none, the old keys, else
//   a fresh game: freshStart); one-time gifts (adoptWorn) never run after that.
// - Writes: queueSave() keeps the last pending write per key and flushes on a microtask, on hide and pagehide (lifecycle.js);
//   a failed write or probe → the game plays from memory and the menu shows noSave once.
// - The parents' code (base64url(JSON) + checksum, with version), restoring a copy, the reset snapshot and undo, erase all.
// - Two windows (SPEC-071): every write carries `rev` (a counter, raised when the payload changed). Before a write, on a storage event, on pageshow and when the page is
//   visible again the stored text is compared: a valid save with a rev not older than ours is adopted (in a level: at the first safe moment); a missing key is an erase only
//   when the marker bebebe-save-erased (written by "Erase all data") says so, else the window rewrites its memory as before.
// Client module.

import { G } from "../core/active.js";
import { CFG, findById, levelsPerWorld, secretById, WORLDS } from "../core/config.js";
import { progress, setProgress, worldProgress } from "../core/economy.js";
import { validShare } from "../core/online-reward.js";
import { badProgressFields, grantRewards, loadProgress, OWNED_LISTS } from "../core/progress-rules.js";
import { BIG_SKINS, DAD_EXTRAS, SLOTS } from "../core/wardrobe.js";
import { detectLang, HTML_LANG, lang, LANGS, setCurrentLang } from "../i18n.js";
import { SEEN_IDS } from "../story.js";
import { BOT_SLOTS, namesFrom, noNames, setNamesTyped, typedNames } from "./names.js";
import { MODES, TIERS } from "./quality.js";
import { ports } from "./ports.js";
import { inMenus, ui } from "./state.js";
import { adoptWorn, cloneSkins, fitOutfitsToOwned, loadOutfits, outfitsFromIds, outfitsToIds, setSkinKeep, setSkinSel, skinKeep } from "./outfits.js";
import { LOOK } from "./look.js";
import { nativePlugin } from "./native.js";
import { localBackend, moveSave, nativeBackend, silentBackend, wrapBackend } from "./storage.js";

// The save schema (JSDoc for `npm run typecheck`; the checks themselves: validSave, loadProgress). Fields are only
// ever added; unknown fields are kept, so the object is open.
/** @import { Progress } from "../core/progress-rules.js" */
/**
 * @typedef {{ hair?: string, hat?: string, jacket?: string, pants?: string, extra?: string, [slot: string]: any }} OutfitIds   one Little One's outfit by item id
 * @typedef {{ version: number, progress: Progress,
 *   outfits: { p1: OutfitIds, p2: OutfitIds, big: string, dadExtra?: string }, names: { p1: string, p2: string, big: string, bots: string[] },
 *   lang: string, migrated: Record<string, string | null>, persist?: { asked: boolean, granted: boolean }, langAsked?: boolean, quality?: string, qualityAuto?: { tier: string, day: number }, entitlement?: { value: string, source: string, at: number }, online?: { name?: { adj: number, animal: number }, share?: number },
 *   [field: string]: any }} Save   bebebe-save
 */
// the shape of bebebe-save (a schema id, not a tunable number). 2: SPEC-076 progress.finds / seen.albumAt; 3: SPEC-077 progress.secrets — the parents' code carries them, so a build that knows only 1 refuses it ("update the game")
// SPEC-087: an added field never raises it (an older build keeps unknown fields unchanged, hard rule 7); only a spec that says why an older build would misread the save does
export const SAVE_VERSION = 3;
export const SAVE_KEYS = Object.freeze({ save: "bebebe-save", backup: "bebebe-save-backup", broken: "bebebe-save-broken", session: "bebebe-save-session",
  migration: "bebebe-save-before-migration", reset: "bebebe-save-before-reset", reset2: "bebebe-save-before-reset-2", import: "bebebe-save-before-import", restore: "bebebe-save-before-restore", marker: "bebebe-save-erased", errors: "bebebe-errors", probe: "bebebe-probe" });
export const OLD_KEYS = Object.freeze(["bebebe-progress", "bebebe-outfits", "bebebe-names", "bebebe-lang"]);
export const COPY_NAMES = Object.freeze(["backup", "session", "migration", "reset", "reset2", "import", "restore"]);   // backup → session → snapshots (newest first)
const KNOWN_TOP = ["version", "progress", "outfits", "names", "lang", "migrated", "persist", "langAsked", "quality", "qualityAuto", "settings", "entitlement", "online", "rev"];
const WORLD_FIELDS = ["unlocked", "stars", "won"];

let backend = localBackend;
let loaded = false, loading = false, erased = false, flushQueued = false;
let lastText = null;                       // the save text last written or loaded — the backup of the next write
let seenRev = 0;                           // SPEC-071: the rev this window last wrote or read (the erase marker's too)
/** @type {false | "save" | "erase"} */
let stale = false;                         // SPEC-071: another window's change waits for a safe moment — "save": a newer save to take, "erase": the device was erased on purpose (reload)
let refused = "";                          // SPEC-071: the stored text the loader threw on — not adopted again, never a backup ("" is no save text)
let lastWrite = Promise.resolve(true);     // the backend's answer to the last write (the start awaits it before the read-back)
const unanswered = new Set();              // the answers still to come of every write (a native bridge answers them in any order)
let mainSeq = 0, mainFailed = false;       // the newest write of the main key (by call order) was not stored
const pending = new Map();                 // key → text: only the last write per key waits
let held = emptyHeld();                    // parts of the stored save written back unchanged (unknown fields, a newer version's shapes)
let future = false, futureVersion = SAVE_VERSION;
let migrated = {};                         // old key → the fingerprint of its raw value at the last migration (null = absent)
let persist = null;                        // { asked, granted } — navigator.storage.persist()
// SPEC-032: the first-launch language screen — false: asked, not answered yet (the first save of a device with
// nothing stored carries it, so an app closed on the screen asks again), true: answered, null: no field (older saves: never asked)
let langAsked = null;
// SPEC-040: the picture quality a grown-up chose on the grown-ups page — "auto" | "high" | "medium" | "low"; null: no field (never chosen: auto).
// A device's setting: a code or an import does not carry it, a restore keeps this device's
let qualityPref = null;
// SPEC-123: the tier auto stepped down to in play on a touch device — { tier: "medium" | "low", starts: the starts begun at it since }; null: nothing remembered. A device's setting like the quality
let qualityAuto = null;
// SPEC-047: the Music and Sounds switches — { music, sfx, … } (default on; null: no field yet, every switch on). A device's setting like the quality: a code or an import
// does not carry it, a restore keeps this device's. An old save with `muted: true` (and no settings) turns both off; its `muted` stays as it was written. ui.music / ui.sfx follow it
let settings = null;
// SPEC-045: the Full game — { value: "full" | "free", source: "beta" | "store" | "test", at } as stored (null: no field = free). A device's purchase like the
// quality: a code or an import does not carry it, a restore keeps this device's. Written by entitlement.js's setEntitlement only (never for the web beta's open access)
let entitlementRaw = null;
// SPEC-013: the online part of the save — { name: { adj, animal } } (the picked online name: two indices into I18N.onlineAdj / onlineAnimal; a typed name is never sent). A NEW field
// (hard rule 7: fields are only added); unknown fields inside it are kept; null: no field. It travels with the save like the names do (a code, a restore, an import)
let onlineRaw = null;
let errCache = null;                       // the stored error log (read by loadSave)
// what the grown-ups page and the tests read: storage failed (noSave), the notes due / shown, the copies stored
// saveOff (review fix): the probe failed or the stored save could not be read — this session never writes bebebe-save or a copy
// (a nearly full storage could take a fresh save over the real one)
export const saveInfo = { noSave: false, notes: [], shown: [], copies: {}, recovered: null, saveOff: false };

const plainObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const parse = t => { if (typeof t !== "string") return undefined; try { return JSON.parse(t); } catch (e) { return undefined; } };
// FNV-1a of a raw stored text (null → null): the fingerprint of an old key, the checksum of a code
export function fingerprint(t) {
  if (typeof t !== "string") return null;
  let h = 0x811c9dc5;
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
// a stored qualityAuto this build can follow (a step down never leads to the first tier), else null
const validAuto = v => (plainObj(v) && TIERS.indexOf(v.tier) > 0 && Number.isSafeInteger(v.day) && v.day >= 0 ? { ...v } : null);
// the root of a save: a plain object with a whole version ≥ 1 and a progress object (else broken)
export const validSave = s => plainObj(s) && Number.isInteger(s.version) && s.version >= 1 && plainObj(s.progress);
const TOP_VALID = { version: v => Number.isInteger(v) && v >= 1, progress: plainObj, outfits: plainObj, names: plainObj, lang: v => LANGS.includes(v), migrated: plainObj, persist: plainObj, langAsked: v => typeof v === "boolean", quality: v => MODES.includes(v), qualityAuto: v => !!validAuto(v), settings: plainObj, entitlement: plainObj, online: plainObj, rev: () => true };   // rev is never held: writeMain stamps it
const navLangs = () => (navigator.languages && navigator.languages.length ? [...navigator.languages] : [navigator.language]);
function applyLang(l) { setCurrentLang(l); document.documentElement.lang = HTML_LANG[l] || l; }
const PLAYERS = ["p1", "p2"];
const DROP_LEVELS = 5;                     // the structure dropDeep looks into: root → progress → map (worlds, owned…) → world → its stars / won map
function emptyProgressHeld() { return { fields: {}, worlds: {}, worldFields: {}, worldOver: {}, owned: {}, ownedKeys: {}, upgrades: {}, seen: {}, finds: {}, secrets: {}, lastWorld: null, outfits: [] }; }
// extra = what names and outfits hold beyond this build's shape: unknown keys of the roots and of each player's outfit, bot names past the fourth (SPEC-066)
function emptyHeld() { return { top: {}, extra: { names: { bots: [] }, outfits: {} }, ...emptyProgressHeld() }; }
// SPEC-066: held maps are built from entries (Object.fromEntries), so a key named __proto__ or constructor is only a key
const pickKeys = (o, keep) => (plainObj(o) ? Object.fromEntries(Object.entries(o).filter(([k]) => keep(k))) : {});
const unknownOf = (o, known) => pickKeys(o, k => !known.includes(k));
// SPEC-066: an unknown value is kept (and written back) only down to CFG.SAVE_HELD_DEPTH levels. A loop, not recursion: the check itself cannot overflow the stack
const isObj = x => !!x && typeof x === "object";
function depthOk(v, max) {
  let level = [v];
  for (let d = 0; d < max; d++) level = level.flatMap(x => (isObj(x) ? Object.values(x) : []));
  return !level.some(isObj);
}
// the entries of a save (DROP_LEVELS of its structure) whose value is deeper than the limit are dropped — what is left cannot make a write throw; an array that holds one goes whole
function dropDeep(o, levels) {
  if (!plainObj(o)) return;
  for (const [k, v] of Object.entries(o)) {
    if (depthOk(v, CFG.SAVE_HELD_DEPTH)) continue;
    if (levels > 1 && plainObj(v)) dropDeep(v, levels - 1); else delete o[k];
  }
}
// the part of a stored world this build does not know (fields) or cannot play (the levels past its last: stars and won entries, unlocked) — written back unchanged;
// unlocked only while this build has not changed it (SPEC-066: every save version)
function holdWorld(h, w, v) {
  if (!plainObj(v)) return;
  const extra = unknownOf(v, WORLD_FIELDS), max = levelsPerWorld(), beyond = o => pickKeys(o, n => Number(n) > max);
  if (Object.keys(extra).length) h.worldFields[w] = extra;
  const over = { stars: beyond(v.stars), won: beyond(v.won) };
  if (Number(v.unlocked) > max) Object.assign(over, { unlocked: v.unlocked, unlockedLoaded: max });
  if (Object.keys(over.stars).length || Object.keys(over.won).length || "unlocked" in over) h.worldOver[w] = over;
}
// what a stored progress has that this version does not know (worlds, world fields, ids, keys) — kept and written back;
// in a newer version's save also its known fields that fail this version's schema (unchanged)
function holdProgress(h, pv, fut) {
  if (!plainObj(pv)) return;
  h.worlds = unknownOf(pv.worlds, WORLDS);
  h.ownedKeys = unknownOf(pv.owned, Object.keys(OWNED_LISTS));
  h.upgrades = unknownOf(pv.upgrades, Object.keys(progress.upgrades));
  h.seen = unknownOf(pv.seen, [...SEEN_IDS, "albumAt", "wardrobeAt"]);
  h.finds = pickKeys(pv.finds, id => !findById(id));   // SPEC-076: the finds of a newer version (ids this build does not know) are written back
  h.secrets = pickKeys(pv.secrets, id => !secretById(id));   // SPEC-077: and its secrets
  for (const w of WORLDS) holdWorld(h, w, pv.worlds?.[w]);
  for (const [k, list] of Object.entries(OWNED_LISTS)) if (Array.isArray(pv.owned?.[k])) h.owned[k] = pv.owned[k].filter(id => !list.some(q => q.id === id));
  if (fut) h.fields = Object.fromEntries(badProgressFields(pv).map(k => [k, pv[k]]));
  // SPEC-066: a world this build does not know is the last world of a newer one — loadProgress opens the Park; written back until play sets the last world (setLastWorld)
  if (typeof pv.lastWorld === "string" && !WORLDS.includes(pv.lastWorld)) h.lastWorld = pv.lastWorld;
}
// an outfit id this version does not know: the slot shows its default and keeps the stored id while it stays on that default; the keys it does not know are held too
function holdOutfits(h, v) {
  const o = outfitsFromIds(v), stored = plainObj(v) ? v : {}, slots = Object.keys(SLOTS);
  const extra = unknownOf(stored, Object.keys(o));
  for (const pk of PLAYERS) {
    const mine = plainObj(stored[pk]) ? stored[pk] : {};
    extra[pk] = unknownOf(mine, slots);
    for (const k of slots) if (typeof mine[k] === "string" && !SLOTS[k].some(q => q.id === mine[k])) h.outfits.push({ pk, k, id: mine[k], idx: o[pk][k] });
  }
  if (typeof stored.big === "string" && !BIG_SKINS.some(q => q.id === stored.big)) h.outfits.push({ pk: "big", id: stored.big, idx: o.big });
  if (typeof stored.dadExtra === "string" && !DAD_EXTRAS.some(q => q.id === stored.dadExtra)) h.outfits.push({ pk: "dadExtra", id: stored.dadExtra, idx: o.dadExtra });   // SPEC-078
  h.extra.outfits = extra;
}
function holdSave(s) {
  const h = emptyHeld(), fut = s.version > SAVE_VERSION;
  h.top = Object.fromEntries(Object.entries(s).filter(([k, v]) => !KNOWN_TOP.includes(k) || (fut && !TOP_VALID[k](v))));
  holdProgress(h, s.progress, fut);
  holdOutfits(h, s.outfits);
  h.extra.names = { ...unknownOf(s.names, Object.keys(noNames())), bots: Array.isArray(s.names?.bots) ? s.names.bots.slice(BOT_SLOTS) : [] };
  return h;
}

// ---------- the save object (what is written) ----------
/** @returns {Save} */
function saveObject() {
  const p = JSON.parse(JSON.stringify(progress));
  p.worlds = { ...held.worlds, ...p.worlds };
  for (const [w, f] of Object.entries(held.worldFields)) if (p.worlds[w]) p.worlds[w] = { ...f, ...p.worlds[w] };
  for (const [w, o] of Object.entries(held.worldOver)) if (p.worlds[w]) {
    const q = p.worlds[w];
    q.stars = { ...q.stars, ...o.stars }; q.won = { ...q.won, ...o.won };
    if ("unlocked" in o && q.unlocked === o.unlockedLoaded) q.unlocked = o.unlocked;
  }
  if (plainObj(p.owned)) {
    for (const [k, ids] of Object.entries(held.owned)) if (Array.isArray(p.owned[k])) p.owned[k] = [...p.owned[k], ...ids.filter(id => !p.owned[k].includes(id))];
    p.owned = { ...held.ownedKeys, ...p.owned };
  }
  p.upgrades = { ...held.upgrades, ...p.upgrades };
  p.seen = { ...held.seen, ...p.seen };
  p.finds = { ...held.finds, ...p.finds };
  p.secrets = { ...held.secrets, ...p.secrets };
  Object.assign(p, held.fields);   // a newer version's known fields that fail this version's schema, unchanged
  if (held.lastWorld !== null) p.lastWorld = held.lastWorld;
  const outfits = outfitsToIds(skinKeep);
  for (const q of held.outfits) {
    if (PLAYERS.includes(q.pk)) { if (skinKeep[q.pk][q.k] === q.idx) outfits[q.pk][q.k] = q.id; } else if (skinKeep[q.pk] === q.idx) outfits[q.pk] = q.id;   // big, dadExtra
  }
  const { outfits: xo, names: xn } = held.extra, names = typedNames();
  for (const pk of PLAYERS) outfits[pk] = { ...xo[pk], ...outfits[pk] };
  const out = /** @type {Save} */ ({ ...held.top, version: future ? futureVersion : SAVE_VERSION, progress: p, outfits: { ...xo, ...outfits },
    names: { ...xn, ...names, bots: [...names.bots, ...xn.bots] }, lang, migrated: { ...migrated } });
  Object.assign(out, fieldsKept({ persist, langAsked, quality: qualityPref, qualityAuto, settings, entitlement: entitlementRaw, online: onlineRaw }));
  if (future) for (const k of KNOWN_TOP) if (Object.hasOwn(held.top, k)) out[k] = held.top[k];
  return out;
}
// the optional fields that have something to keep (null: no field), a record as a copy
function fieldsKept(fields) {
  const kept = Object.entries(fields).filter(([, v]) => v !== null);
  const copied = kept.map(([k, v]) => [k, isObj(v) ? { ...v } : v]);
  return Object.fromEntries(copied);
}
const wrapCopy = text => `{"at":${Date.now()},"save":${text}}`;
function storageFailed() {
  if (saveInfo.noSave) return;
  saveInfo.noSave = true;
  noteDue("noSave");
}
function noteDue(key) { if (!saveInfo.notes.includes(key) && !saveInfo.shown.includes(key)) saveInfo.notes.push(key); }
// review fix: writes are applied in call order — a sync backend writes inside the call, any other one after the previous write
// answered; with saveOff (a failed probe or an unreadable save at the start) nothing of the save or its copies is written
function write(key, text) {
  if (erased || (saveInfo.saveOff && key.startsWith(SAVE_KEYS.save))) return Promise.resolve(false);
  if (key in COPY_KEY_NAME) saveInfo.copies[COPY_KEY_NAME[key]] = true;
  const mine = key === SAVE_KEYS.save ? ++mainSeq : 0;
  const go = () => backend.set(key, text).then(ok => { if (!ok) storageFailed(); if (mine && mine === mainSeq) mainFailed = !ok; return ok; });
  const answer = lastWrite = backend.sync ? go() : lastWrite.then(go);
  unanswered.add(answer);
  answer.then(() => unanswered.delete(answer));
  return answer;
}
const COPY_KEY_NAME = Object.fromEntries(COPY_NAMES.map(n => [SAVE_KEYS[n], n]));
function remove(key) { if (saveInfo.saveOff && key.startsWith(SAVE_KEYS.save)) return Promise.resolve(false); if (key in COPY_KEY_NAME) saveInfo.copies[COPY_KEY_NAME[key]] = false; return backend.remove(key); }
// SPEC-071: a rev is a whole number below this (a counter, never a clock); anything else a file carries is no rev — a hostile 1e308 cannot freeze the counter
const REV_LIMIT = 2 ** 50;
const goodRev = v => Number.isSafeInteger(v) && v >= 0 && v < REV_LIMIT;
const revOf = t => { const v = parse(t); return plainObj(v) && goodRev(v.rev) ? v.rev : 0; };
const stamp = (payload, rev) => `${payload.slice(0, -1)},"rev":${rev}}`;
const EMPTY = Symbol("erased on purpose");
// SPEC-071: what the stored main key says to this window — a save to adopt (valid, its rev missing or not older than ours, its text not ours), EMPTY (the key is
// gone and the erase marker is newer than anything this window saw) or null (nothing to take: a text of ours, a refused or broken one, an older one, storage cleared by accident)
function newerSave(text, markerText) {
  if (lastText === null || text === undefined || text === lastText || text === refused) return null;
  if (text === null) return revOf(markerText) > seenRev ? EMPTY : null;
  const s = parse(text), older = plainObj(s) && goodRev(s.rev) && s.rev < seenRev;
  return validSave(s) && !older ? s : null;
}
// the stored save of another window (the localStorage backend only), taken (no write: loading is on): a menu adopts at once, a level marks it pending (adoptStale)
// → true when there was one (the caller's write is dropped: it would be this window's stale memory over the newer save)
export function checkStored(force = false) {
  const text = backend.peek(SAVE_KEYS.save);
  const found = stale === "erase" ? EMPTY : newerSave(text, backend.peek(SAVE_KEYS.marker));   // an erase once seen is kept: the erasing window's fresh save over the marker is no save to pay on
  if (!found) { stale = false; return false; }
  if (found === EMPTY) { erased = true; stale = "erase"; } else stale = "save";   // erased: nothing is written from now on, whatever the level still does
  if (!force && !inMenus()) return true;
  if (found === EMPTY) { location.reload(); return true; }   // starts as the erasing window did; its start is the first write that clears the marker
  stale = false;
  const taken = takeSave(found);
  seenRev = Math.max(seenRev, revOf(text));   // also when the loader refuses it: it is not ours to rewrite over, the next write is
  if (!taken) refused = text;                 // …but it is never the next backup
  else {
    lastText = text;
    if (!saveInfo.notes.includes("savedElsewhere")) saveInfo.notes.push("savedElsewhere");   // not noteDue: once per adoption
    if (inMenus()) ports.progressReplaced();
  }
  return true;
}
// a pending change of another window is taken in the first frame in a menu (main.js); force (the end of a level, before its result is paid) looks at the stored save first →
// false when the device was erased on purpose: the page reloads and nothing is paid
export function adoptStale(force = false) {
  if (force || (stale && inMenus())) checkStored(true);
  return stale !== "erase";
}
function writeMain(payload) {
  if (checkStored()) return;
  // rev is raised only when the payload changed; written even when unchanged (storage may have been cleared behind the game's back); the backup only when it differs
  const prev = lastText, prevRev = seenRev;
  const rev = stamp(payload, seenRev) === lastText ? seenRev : seenRev + 1, text = stamp(payload, rev);
  seenRev = rev;
  if (lastText !== null && text !== lastText) write(SAVE_KEYS.backup, wrapCopy(lastText));
  lastText = text;                                                       // at once: a second write of this task compares with this text, not with the one before
  write(SAVE_KEYS.save, text).then(ok => { if (!ok && lastText === text) { lastText = prev; seenRev = prevRev; } });   // review fix: only a stored text is the next backup, and its rev the counter
  // SPEC-071: this write has honoured the erase marker. Web only (peek is localStorage's): the app has one window and its marker only lifts the rev counter (a start reads it, the next write is above it), so it stays
  if (backend.peek(SAVE_KEYS.marker)) remove(SAVE_KEYS.marker);
}

// ---------- the write queue ----------
// every change of progress, outfits, names or language: the whole save, written on the next microtask (several changes of one
// task are one write); nothing before loadSave has applied the stored save, nothing after "Erase all data"
export function queueSave() {
  if (!loaded || loading || erased) return;
  const out = saveObject();
  try { pending.set(SAVE_KEYS.save, JSON.stringify(out)); } catch (e) { ports.logError(e); storageFailed(); return; }   // SPEC-066: a value that cannot be written (a cycle): logged, the one-time note, the game plays from memory
  if (!flushQueued) { flushQueued = true; queueMicrotask(() => { flushQueued = false; flushSaves(); }); }
}
// SPEC-061: the highest `issued` (signing time) of a game-update manifest the app has accepted (app-update.js: an older one is a replay). ONE key in the store, with no bebebe-* name ON PURPOSE (like native-save-moved):
// "Erase all data" removes the bebebe-* keys only, so an erase can never reopen a replay of an old signed manifest. Not the player's data, not in the save and not in its copies.
const UPDATE_ISSUED = "native-update-issued";
export const acceptedIssued = async () => { try { return Number(await backend.get(UPDATE_ISSUED)) || 0; } catch { return 0; } };
export const setAcceptedIssued = n => backend.set(UPDATE_ISSUED, String(n));
// every pending key written now → true when every write was stored and the main key is not left unstored (a failed main write is tried again); app-update.js waits for it before it switches bundle
export async function savesSettled() {
  if (mainFailed) queueSave();             // the retry's answer is the one that counts
  flushSaves();
  const answers = await Promise.all([...unanswered]);
  return answers.every(Boolean) && !mainFailed;
}
// writes every pending key now (the localStorage backend is synchronous: done when this returns) — also on hide and pagehide
export function flushSaves() {
  if (erased) { pending.clear(); return; }
  for (const [k, v] of [...pending]) { pending.delete(k); if (k === SAVE_KEYS.save) writeMain(v); else write(k, v); }
}

// ---------- the error log (bebebe-errors, written by errors.js through here) ----------
export const readErrorLog = () => (errCache ? errCache.map(e => ({ ...e })) : []);
const parseLog = t => { const v = parse(t); return Array.isArray(v) ? v.filter(plainObj) : []; };
export function mergeLogs(a, b) {
  const same = (x, y) => x.message === y.message && x.stack === y.stack && x.level === y.level && x.mode === y.mode;
  return [...a, ...b.filter(e => !a.some(x => same(x, e)))].slice(-CFG.ERROR_LOG_MAX);
}
export function writeErrorLog(list) {
  if (erased) return;
  if (loaded) {
    errCache = list.map(e => ({ ...e }));
    pending.set(SAVE_KEYS.errors, JSON.stringify(list));
    flushSaves();                          // an error may be followed by a dead page: written at once (errors.js throttles repeats)
    return;
  }
  // before loadSave (a failed start): joined with what is stored, so the log of earlier sessions stays
  backend.get(SAVE_KEYS.errors).then(t => backend.set(SAVE_KEYS.errors, JSON.stringify(mergeLogs(parseLog(t), list))));
}

// ---------- loading ----------
async function probe() {
  const t = String(Date.now());
  if (!(await backend.set(SAVE_KEYS.probe, t))) return false;
  const back = await backend.get(SAVE_KEYS.probe);
  await backend.remove(SAVE_KEYS.probe);
  return back === t;
}
// SPEC-066: a stored save that makes the loader throw is a broken one — the caller takes the corrupt-save path, the game never stops
function tryUse(s) {
  try { useSave(s); return true; } catch (e) { ports.logError(e); return false; }   // the error log never holds the save (errors.js: the message and the stack head)
}
// a stored save → the game (progress cleaned by the core's schema, outfits by id, names, language)
function useSave(s) {
  future = s.version > SAVE_VERSION; futureVersion = s.version;
  dropDeep(s, DROP_LEVELS);
  held = holdSave(s);
  migrated = plainObj(s.migrated) ? { ...s.migrated } : {};
  persist = plainObj(s.persist) ? { ...s.persist } : null;
  langAsked = typeof s.langAsked === "boolean" ? s.langAsked : null;
  qualityPref = MODES.includes(s.quality) ? s.quality : null;
  qualityAuto = validAuto(s.qualityAuto);
  settings = settingsOf(s);
  // a record that is an object is kept whole (its unknown fields too); anything else of this version (7, "full") is no record — free, and not written back, like a quality that is no tier;
  // a NEWER version's invalid one is held unchanged by holdSave (TOP_VALID)
  entitlementRaw = plainObj(s.entitlement) ? { ...s.entitlement } : null;
  onlineRaw = plainObj(s.online) ? { ...s.online } : null;   // SPEC-013: kept whole (its unknown fields too); an invalid name inside is read as none (onlineNameField)
  applySettings();
  setProgress(s.progress);
  const o = outfitsFromIds(s.outfits);
  setSkinSel(o); setSkinKeep(cloneSkins(o));
  setNamesTyped(namesFrom(s.names) || noNames());
  applyLang(LANGS.includes(s.lang) ? s.lang : detectLang(null, navLangs(), true));
  fitOutfitsToOwned();                     // a copy or a code may wear what its progress does not own: the slot's default
}
// the old keys → the game, in order: the key-presence facts first (a first launch picks the browser's language; a save without
// owned adopts what is worn — gifts, only on a real migration; a flat save moves into the Park; outfits v < 2 with big 0 → Dad)
function migrateOld(old, gifts, first = false) {
  const pv = parse(old["bebebe-progress"]) ?? null, hadOwned = plainObj(pv) && "owned" in pv, played = old["bebebe-progress"] !== null;
  future = false; futureVersion = SAVE_VERSION; persist = null;
  langAsked = first ? false : null;           // SPEC-032: nothing stored at all → the language screen asks (until answered)
  qualityPref = null;
  qualityAuto = null;
  settings = null; applySettings();
  entitlementRaw = null;
  onlineRaw = null;
  held = emptyHeld();
  dropDeep(pv, DROP_LEVELS - 1);               // the old progress is the progress of a save: one level less
  setProgress(pv);
  holdProgress(held, pv, false);
  const o = loadOutfits(parse(old["bebebe-outfits"]) ?? null);
  setSkinSel(o); setSkinKeep(cloneSkins(o));
  setNamesTyped(namesFrom(parse(old["bebebe-names"])) || noNames());
  // SPEC-032: the very first launch (nothing stored) starts in English and asks on the language screen — no detection;
  // an old device (any old key) keeps SPEC-028's rule (its saved language, else English for a player with progress)
  applyLang(first ? "en" : detectLang(old["bebebe-lang"], navLangs(), played));
  if (gifts && !hadOwned) adoptWorn(); else fitOutfitsToOwned();
  migrated = Object.fromEntries(OLD_KEYS.map(k => [k, fingerprint(old[k])]));
}
// SPEC-076 / SPEC-077: the finds (or secrets) of another copy joined to ours: the union, the earliest date of each id
function unionDated(mine, other) {
  for (const [id, at] of Object.entries(other)) if (!mine[id] || Date.parse(at) < Date.parse(mine[id])) mine[id] = at;
}
// an old key written after the migration (an old tab or an old cached build) is merged again: the best stars of each level,
// the higher unlocked, the union of owned items and seen scenes; coins and stock stay bebebe-save's. → something changed
function mergeStale(old) {
  const changed = OLD_KEYS.filter(k => (Object.hasOwn(migrated, k) ? migrated[k] !== fingerprint(old[k]) : old[k] !== null));
  if (!changed.length) return false;
  if (lastText !== null) write(SAVE_KEYS.migration, wrapCopy(lastText));   // the one-off snapshot before a migration
  if (changed.includes("bebebe-progress")) {
    const o = loadProgress(parse(old["bebebe-progress"]) ?? null);
    for (const w of WORLDS) {
      const a = progress.worlds[w], b = o.worlds[w];
      a.unlocked = Math.max(a.unlocked, b.unlocked);
      for (const [n, st] of Object.entries(b.stars)) a.stars[n] = Math.max(a.stars[n] || 0, st);
      for (const n of Object.keys(b.won)) a.won[n] = true;
    }
    for (const k of Object.keys(OWNED_LISTS)) for (const id of o.owned[k]) if (!progress.owned[k].includes(id)) progress.owned[k].push(id);
    for (const k of Object.keys(progress.seen)) if (o.seen[k] === true) progress.seen[k] = true;
    unionDated(progress.finds, o.finds);
    unionDated(progress.secrets, o.secrets);   // (an old key has none: kept in step with the finds, so a later key that does is merged the same way)
    grantRewards(progress);   // SPEC-078: the merged finds and secrets may fill a page
  }
  for (const k of changed) migrated[k] = fingerprint(old[k]);
  return true;
}
// the copies that hold a valid save, in the order a broken save is recovered from: backup, session, then snapshots newest first
function validCopies(raw) {
  const list = COPY_NAMES.map(name => ({ name, c: parse(raw[SAVE_KEYS[name]]) }))
    .filter(({ c }) => plainObj(c) && validSave(c.save)).map(({ name, c }) => ({ name, at: Number(c.at) || 0, save: c.save }));
  const head = list.filter(q => q.name === "backup" || q.name === "session"), snaps = list.filter(q => !head.includes(q)).sort((a, b) => b.at - a.at);
  return [...head, ...snaps];
}
const dayOf = ms => Math.floor((ms - new Date(ms).getTimezoneOffset() * 60000) / 86400000);
// The session copy, the rule: it is replaced only when the copy stored is from an earlier local day (CFG.SAVE_SESSION_DAYS or more
// days ago) — then it becomes the save as loaded at this start. Every later start of the same day keeps it, so a bug that breaks
// the save during the day (later sessions included) never reaches it: it is always the first start of a day
function rotateSession(sessionText, text) {
  const c = parse(sessionText), now = Date.now();
  if (plainObj(c) && Number.isFinite(c.at) && dayOf(now) - dayOf(c.at) < CFG.SAVE_SESSION_DAYS) return;
  write(SAVE_KEYS.session, `{"at":${now},"save":${text}}`);
}
// the game boots with `await loadSave()` before the first level is built: the stored save,
// recovered or migrated, applied to the game; the menu opens on the last world and its newest level
// SPEC-054: in the app the save lives in Capacitor's Preferences (Auto Backup carries it to a new phone) and the WebView's localStorage save moves there once (storage.js moveSave).
// Called by main.js before loadSave. No plugin (the web, an app without it): localStorage stays the backend, as on the web. A plugin that does not answer a read in LOOK.SAVE_NATIVE_TIMEOUT s gets one more
// try with twice the wait; then the game plays from memory (silentBackend: loadSave's probe fails → saveOff and the noSave note) — localStorage is never the store of an app whose plugin exists, or a stale
// copy of it would be played and written over the real save the plugin still holds.
// The rank of a save in the move: a valid save by its rev (an older save has none: 0), anything else below every valid one
const saveRank = t => (validSave(parse(t)) ? revOf(t) : -1);
const NATIVE_MOVED = "native-save-moved";   // the marker in the native backend; no bebebe-* name, so "Erase all data" keeps it and an erased save is never brought back from the old localStorage copy
export async function useNativeStorage() {
  const plugin = nativePlugin("Preferences");
  if (!plugin) return;
  let native = nativeBackend(plugin, LOOK.SAVE_NATIVE_TIMEOUT * 1000);
  if ((await native.get(SAVE_KEYS.probe)) === undefined) {
    native = nativeBackend(plugin, LOOK.SAVE_NATIVE_TIMEOUT * 2000);
    if ((await native.get(SAVE_KEYS.probe)) === undefined) { backend = silentBackend; return; }
  }
  backend = native;
  await moveSave({ to: native, from: localBackend, key: SAVE_KEYS.save, mark: NATIVE_MOVED, rank: saveRank });
}
export async function loadSave() {
  if (window.__bbSaveBackend) backend = wrapBackend(window.__bbSaveBackend);   // the tests' async in-memory store
  loading = true;
  saveInfo.noSave = false;
  const ok = await probe();
  // review fix: the stored keys are read even when the probe failed (a nearly full storage refuses a new key but would take a
  // fresh save over the real one); a failed probe or an unreadable save → no save writes this session, play from memory (noSave)
  const keys = [...Object.values(SAVE_KEYS).filter(k => k !== SAVE_KEYS.probe), ...OLD_KEYS];
  const got = await Promise.all(keys.map(k => backend.get(k)));
  const raw = Object.fromEntries(keys.map((k, i) => [k, got[i] === undefined ? null : got[i]]));
  saveInfo.saveOff = !ok || got[keys.indexOf(SAVE_KEYS.save)] === undefined;
  if (saveInfo.saveOff) storageFailed();
  for (const n of COPY_NAMES) saveInfo.copies[n] = raw[SAVE_KEYS[n]] !== null;
  errCache = parseLog(raw[SAVE_KEYS.errors]);
  const old = Object.fromEntries(OLD_KEYS.map(k => [k, raw[k]]));
  const stored = raw[SAVE_KEYS.save], s = parse(stored);
  seenRev = Math.max(revOf(stored), revOf(raw[SAVE_KEYS.marker]));   // SPEC-071: a fresh game after an erase writes above the marker
  let dirty = true;
  // no bebebe-save yet: the one migration (or a first launch: nothing stored at all — SPEC-032)
  if (stored === null) migrateOld(old, true, OLD_KEYS.every(k => old[k] === null));
  else if (validSave(s) && tryUse(s)) {
    lastText = stored;
    dirty = mergeStale(old);
    rotateSession(raw[SAVE_KEYS.session], stored);
  } else {
    // broken — kept unchanged before anything is written (never overwritten while one is there), then the newest valid copy (no gifts after a failed load)
    if (raw[SAVE_KEYS.broken] === null) write(SAVE_KEYS.broken, stored);
    const copy = validCopies(raw).find(c => tryUse(c.save));
    if (copy) { mergeStale(old); saveInfo.recovered = copy.name; noteDue("saveRecovered"); }
    else if (OLD_KEYS.some(k => old[k] !== null)) { migrateOld(old, false); saveInfo.recovered = "old"; noteDue("saveRecovered"); }
    else { migrateOld(old, false); saveInfo.recovered = "fresh"; noteDue("freshStart"); }
  }
  loading = false; loaded = true;
  // SPEC-039: the stored error log is handed to errors.js by main.js (adoptErrorLog(readErrorLog()) right after loadSave) — save.js
  // must not import errors.js, which imports save.js
  G.world = progress.lastWorld;
  G.level = worldProgress().unlocked;                         // меню открывается на последнем мире, на его новом уровне
  if (dirty && !saveInfo.saveOff) {
    queueSave(); flushSaves();
    await lastWrite;
    // written, read back and validated — the migration record counts only when this worked
    if ((await backend.get(SAVE_KEYS.save)) !== lastText) storageFailed();
  }
  if (!saveInfo.saveOff) requestPersist();
}

// ---------- persistent storage, asked once and only where it never prompts ----------
// Firefox / Gecko shows a permission doorhanger for persist() — skipped there; already persisted → kept without asking
export const promptsForPersist = ua => /Firefox\/|\bGecko\/\d/.test(ua);
function requestPersist() {
  try {
    const st = navigator.storage;
    if (!st || typeof st.persist !== "function" || (persist && persist.asked) || promptsForPersist(navigator.userAgent)) return;
    const done = granted => { persist = { asked: true, granted: !!granted }; queueSave(); };
    const ask = () => st.persist().then(done, () => { /* refused: nothing to keep */ });
    if (typeof st.persisted === "function") st.persisted().then(p => (p ? done(true) : ask()), () => { /* no answer */ });
    else ask();
  } catch (e) { /* no storage manager */ }
}
export const persistState = () => (persist ? { ...persist } : null);
// SPEC-032: the language screen is due while the save says asked-but-not-answered; answered → saved at once
export const langPending = () => langAsked === false;
// SPEC-040: the grown-ups' choice of picture quality (null: never chosen = auto); written through the save queue like everything else
export const qualityChoice = () => qualityPref;
export function setQualityChoice(m) {
  if (!MODES.includes(m)) return;
  if (qualityPref === m && !qualityAuto) return;
  qualityPref = m;
  qualityAuto = null;                                  // a choice by hand forgets the step down
  queueSave();
}
// SPEC-123: what a touch device remembers of an automatic step down (a copy; null: nothing) and its writer (adaptive.js)
export const qualityAutoField = () => qualityAuto && { ...qualityAuto };
export function setQualityAutoField(v) { qualityAuto = v; queueSave(); }
// SPEC-047: the switches of a stored save: settings.music / settings.sfx (anything but false is on); no settings and `muted: true` (an old save): both off
const settingsOf = s => (plainObj(s.settings) ? { ...s.settings, music: s.settings.music !== false, sfx: s.settings.sfx !== false } : s.muted === true ? { music: false, sfx: false } : null);
const applySettings = () => { ui.music = settings ? settings.music !== false : true; ui.sfx = settings ? settings.sfx !== false : true; };
// a grown-up or a child switched the music or the sounds: kept in the save
export function setSoundSetting(key, on) {
  if (key !== "music" && key !== "sfx") return;
  ui[key] = !!on;
  settings = { ...settings, music: ui.music, sfx: ui.sfx };
  queueSave();
}
// SPEC-045: the stored Full-game record (a copy; null: none) and its writer (entitlement.js validates the words)
export const entitlementField = () => (entitlementRaw ? { ...entitlementRaw } : null);
export function setEntitlementField(value, source, at) { entitlementRaw = { ...entitlementRaw, value, source, at }; queueSave(); }
// SPEC-013: the picked online name as stored — { adj, animal } with both in 0…NAME_PARTS-1, else null (no field, or a damaged one) — and its writer (lobby.js picks the values)
export function onlineNameField() {
  const n = onlineRaw && onlineRaw.name;
  return plainObj(n) && Number.isInteger(n.adj) && n.adj >= 0 && n.adj < CFG.ONLINE.NAME_PARTS && Number.isInteger(n.animal) && n.animal >= 0 && n.animal < CFG.ONLINE.NAME_PARTS ? { adj: n.adj, animal: n.animal } : null;
}
export function setOnlineNameField(adj, animal) { onlineRaw = { ...onlineRaw, name: { adj, animal } }; queueSave(); }
// SPEC-046: the share of an online level's coins that goes to the friends (a percent, 0…100 in steps of CFG.ONLINE.SHARE_STEP): a new inner field of online (fields are only added;
// unknown ones stay); a missing or damaged value reads as the default CFG.ONLINE.SHARE_DEFAULT
export function onlineShareField() {
  const v = onlineRaw && onlineRaw.share;
  return validShare(v) ? v : CFG.ONLINE.SHARE_DEFAULT;
}
export function setOnlineShareField(pct) { onlineRaw = { ...onlineRaw, share: pct }; queueSave(); }
export function answerLang() { if (langAsked === false) { langAsked = true; queueSave(); } }

// ---------- copies for the grown-ups page ----------
// the stored copies that hold a valid save: [{ name, at, stars, coins }] in the recovery order
export async function listCopies() {
  const raw = {};
  for (const n of COPY_NAMES) raw[SAVE_KEYS[n]] = await backend.get(SAVE_KEYS[n]);
  return validCopies(raw).map(({ name, at, save }) => ({ name, at, ...summaryOf(save) }));
}
// what a loaded progress holds, for the pages that show it: the stars and the coins (SPEC-014: also the "which progress do we keep?" card, move.js)
export const progressSummary = p => ({ coins: p.coins, stars: Object.values(p.worlds).reduce((a, w) => a + Object.values(w.stars).reduce((x, y) => x + y, 0), 0) });
// the same for a stored save (a copy, a moved save): its progress goes through the loader first (never throws)
export const summaryOf = save => progressSummary(loadProgress(save && save.progress));
// the save of a copy (or null)
async function copySave(name) {
  const c = parse(await backend.get(SAVE_KEYS[name]));
  return plainObj(c) && validSave(c.save) ? c.save : null;
}
// a stored save → the game with saving off while it loads; when the loader throws on it the game goes back to what it was (`before`, built first: a throw there changes nothing) → false
function takeSave(s, before = saveObject()) {
  loading = true;
  const ok = tryUse(s);
  if (!ok) tryUse(before);
  loading = false;
  return ok;
}
// a whole save replaces the game's (restore, undo, import): this device's migration record, persist and language-screen answers stay, and the save before it is kept first as copy `key`.
// SPEC-066: when the loader throws on it, saving stays on and → false
function replaceWith(s, key) {
  flushSaves(); checkStored();             // SPEC-071: the newest save of another window first — the snapshot and the replaced game are not stale memory
  const keepMigrated = migrated, keepPersist = persist, keepAsked = langAsked, keepQuality = qualityPref, keepAuto = qualityAuto, keepSettings = settings, keepEntitlement = entitlementRaw;
  let before, snapshot;
  try { before = saveObject(); snapshot = wrapCopy(JSON.stringify(before)); } catch (e) { ports.logError(e); return false; }   // before anything is replaced: a throw here leaves no flag set
  const ok = takeSave(s, before);
  if (ok) write(key, snapshot);
  migrated = keepMigrated; persist = keepPersist; langAsked = keepAsked; qualityPref = keepQuality; qualityAuto = keepAuto; settings = keepSettings; entitlementRaw = keepEntitlement; applySettings();
  return ok;
}
// a grown-up restored or reset: the broken copy is no longer needed
const clearBroken = () => remove(SAVE_KEYS.broken);
// restoreCopy: → true when the copy was valid and is the save now (the save before it becomes the backup)
// the save before a restore is kept first as bebebe-save-before-restore (the page can restore it back)
export async function restoreCopy(name) {
  const s = await copySave(name);
  if (!s || !replaceWith(s, SAVE_KEYS.restore)) return false;
  clearBroken();
  if (name === "reset") await remove(SAVE_KEYS.reset);       // undoReset: the progress is back, the copy is used
  queueSave(); flushSaves();
  return true;
}
// what a save holds, to compare two copies: the stars, the owned items and the finds and secrets, the coins
function holding(save) {
  const p = loadProgress(save && save.progress);
  const stars = Object.values(p.worlds).reduce((a, w) => a + Object.values(w.stars).reduce((x, y) => x + y, 0), 0);
  const items = Object.values(p.owned).reduce((a, l) => a + l.length, 0) + Object.keys(p.finds).length + Object.keys(p.secrets).length;
  return [stars, items, p.coins];
}
// a holds less than b: fewer stars, or as many and fewer owned items, or as many of both and fewer coins (Claude's order)
const holdsLess = (a, b) => { const x = holding(a), y = holding(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
// before a reset wipes the progress, the save as it is now is kept: two reset copies — bebebe-save-before-reset
// (undo) and -before-reset-2. The save of this reset is always kept; of the older reset copies the one that holds more stays with
// it (the weakest of the three goes); of the pair, the one that holds more is before-reset (undo), the other -2. Both are listed
// under Restore a copy
export async function snapshotBeforeReset() {
  flushSaves(); checkStored();             // SPEC-071: the snapshot holds the newest save, not this window's stale memory
  const now = saveObject(), text = JSON.stringify(now);
  clearBroken();
  const olds = (await Promise.all([copyText("reset"), copyText("reset2")])).filter(Boolean);
  const other = olds.sort((a, b) => (holdsLess(a.save, b.save) ? 1 : holdsLess(b.save, a.save) ? -1 : 0))[0];
  if (!other) return write(SAVE_KEYS.reset, wrapCopy(text));
  const [first, second] = holdsLess(now, other.save) ? [other.text, wrapCopy(text)] : [wrapCopy(text), other.text];
  write(SAVE_KEYS.reset, first);
  return write(SAVE_KEYS.reset2, second);
}
// a copy's stored text and its save (or null)
async function copyText(name) {
  const t = await backend.get(SAVE_KEYS[name]), c = parse(t);
  return plainObj(c) && validSave(c.save) ? { text: t, save: c.save } : null;
}
// a reset (fresh progress): what the stored progress held for newer versions goes too; the migration record stays
// the last world is set by play (a world picked, a level won): the unknown last world of a newer save is no longer written back
export function setLastWorld(w) { progress.lastWorld = w; held.lastWorld = null; }
export function forgetHeldProgress() { held = { ...held, ...emptyProgressHeld() }; }
// "Erase all data on this device" — every bebebe-* key, the old keys included (the one exception); nothing is written after
// SPEC-071: the one key it keeps is the marker { rev } — "erased on purpose", so another open window follows instead of writing its save back
// every key of a store that "Erase all data" removes: the stored bebebe-* keys and every name the game ever wrote
const eraseKeys = async b => new Set([...(await b.keys()), ...Object.values(SAVE_KEYS), ...OLD_KEYS, "bebebe-place", "bebebe-skins"]);
// → true when the save is gone from every store that held it (read back), false when a store kept it: nothing was erased for sure, and the game goes on saving until the next try
export async function eraseAll() {
  erased = true; pending.clear();
  await Promise.all([...unanswered]);     // the writes already started finish first, then everything goes
  const marker = JSON.stringify({ rev: Math.max(seenRev, revOf(await backend.get(SAVE_KEYS.save))) + 1 });
  const keys = await eraseKeys(backend);
  keys.delete(SAVE_KEYS.marker);
  // SPEC-054: in the app the WebView's localStorage is the old store (the move empties it, a start with no plugin answer may have left a copy): it goes too, whole, the erase marker with it (web-only: the app has one window)
  if (backend !== localBackend) await Promise.all([...(await eraseKeys(localBackend))].map(k => localBackend.remove(k)));
  if (await backend.set(SAVE_KEYS.marker, marker)) await Promise.all([...keys].map(k => backend.remove(k)));
  else {
    // no room for one more key: the others go first, then the marker, and the save last — a window that sees the save gone finds the marker
    keys.delete(SAVE_KEYS.save);
    await Promise.all([...keys].map(k => backend.remove(k)));
    await backend.set(SAVE_KEYS.marker, marker);
    await backend.remove(SAVE_KEYS.save);
  }
  // read back: absent is gone; unreadable is gone only when this session writes nothing there (saveOff), else it may still be there
  const gone = await Promise.all([backend, localBackend].map(async b => { const v = await b.get(SAVE_KEYS.save); return v === null || (v === undefined && saveInfo.saveOff); }));
  if (gone.every(Boolean)) return true;
  erased = false; saveInfo.copies = {}; errCache = null;   // (the keys were removed: no copy, no log to show)
  return false;
}

// ---------- the parents' code ----------
// "BB1." + base64url(UTF-8 JSON of the save, without this device's migration record) + "." + its checksum; the JSON carries version
const b64url = s => { let bin = ""; for (const c of new TextEncoder().encode(s)) bin += String.fromCharCode(c); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64url = s => { const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0))); };
export function saveCode() {
  flushSaves();
  const s = saveObject();
  delete s.migrated; delete s.persist; delete s.langAsked; delete s.quality; delete s.qualityAuto; delete s.settings; delete s.entitlement;
  const json = JSON.stringify(s);
  return `BB1.${b64url(json)}.${fingerprint(json)}`;
}
// a pasted code → { ok: true, save } or { ok: false, error: "codeBad" | "codeTooNew" } (spaces and line breaks ignored)
export function readCode(code) {
  const text = String(code || "").replace(/\s+/g, ""), parts = text.split(".");
  // the cap of a moved save (move.js readFragment), in characters of base64url
  if (parts.length !== 3 || parts[0] !== "BB1" || text.length > Math.ceil(CFG.MOVE_MAX / 3) * 4 + 32) return { ok: false, error: "codeBad" };
  let json;
  try { json = unb64url(parts[1]); } catch (e) { return { ok: false, error: "codeBad" }; }
  if (fingerprint(json) !== parts[2]) return { ok: false, error: "codeBad" };
  const s = parse(json);
  if (!validSave(s)) return { ok: false, error: "codeBad" };
  if (s.version > SAVE_VERSION) return { ok: false, error: "codeTooNew" };
  return { ok: true, save: s };
}
// import: a snapshot first (undo through restoreCopy("import")), then the code's save through the normal schema
// `withSettings` (SPEC-014, the move from the old address): the music and sound switches of the imported save are taken too — a parents' code leaves them out (they are a device's), a moved
// save is the same device's game on a new address, so its switches come along
// → false when the save could not be loaded (the game is as it was)
export function importSave(s, { withSettings = false } = {}) {
  if (!replaceWith(s, SAVE_KEYS.import)) return false;
  clearBroken();
  if (withSettings) { const moved = settingsOf(s); if (moved) { settings = moved; applySettings(); } }
  queueSave(); flushSaves();
  return true;
}

// for the tests (__bb.save): outfits by id → indexes, or (toIds) indexes → ids
export const outfitsOf = (v, toIds = false) => (toIds ? outfitsToIds(v) : outfitsFromIds(v));
// for the tests (__bb.save.info): the save module's state as plain data
export const saveState = () => ({ version: SAVE_VERSION, loaded, noSave: saveInfo.noSave, notes: [...saveInfo.notes], shown: [...saveInfo.shown],
  copies: { ...saveInfo.copies }, recovered: saveInfo.recovered, future, persist: persistState(), pending: pending.size, erased, saveOff: saveInfo.saveOff, stale });
// the next note due (and it is shown now: once per session) or null — the grown-ups module shows it in the menus
export function takeNote() {
  const n = saveInfo.notes.shift();
  if (!n) return null;
  saveInfo.shown.push(n);
  return n;
}
