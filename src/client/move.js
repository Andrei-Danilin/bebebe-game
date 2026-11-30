// SPEC-014 AC 13: the new site's side of the save move. The old address (GitHub Pages) ends with a farewell page that packs the kids' saves into the URL fragment
// of this site (#move=BB1.<base64url of the JSON>.<checksum>: the parents' code, see save.js; a fragment is never sent to a server) and opens it. Here, once at the start:
// - the fragment is read and removed from the address bar (history.replaceState) whatever it held;
// - it is validated by the save module's own reader (readCode: prefix, checksum, root; a newer version is refused) and capped at CFG.MOVE_MAX bytes of JSON — a broken or
//   oversized one is ignored: no crash, no change;
// - a device with no progress of its own takes it at once (importSave: the -before-import copy, then the normal loaders, so unknown fields and bad values are handled as for
//   any save; the language question counts as answered);
// - a device that has progress asks behind the grown-ups gate "Which progress do we keep?": Keep this one / Use the moved one, each with its stars and coins; the moved one
//   goes through importSave too, so Restore a copy → the before-import copy undoes it. Closing the gate keeps this device's.
// All writes go through save.js (hard rule 7). Client module.

import { G } from "../core/active.js";
import { CFG } from "../core/config.js";
import { progress, worldProgress } from "../core/economy.js";
import { loadProgress } from "../core/progress-rules.js";
import { L } from "../i18n.js";
import { hideCard, showCard } from "./errors.js";
import { progressReplaced } from "./reset.js";
import { answerLang, importSave, progressSummary, readCode, summaryOf } from "./save.js";
import { parentGate } from "./ui/grownups.js";

/** @import { Save } from "./save.js" */
const PREFIX = "#move=", ID = "moveChoice";
let pending = /** @type {null | Save} */ (null);   // a valid moved save waiting for the grown-ups' choice

/**
 * The fragment → { found: it starts with #move=, ok: it holds a valid save within the cap, save }.
 * @param {string} hash  location.hash
 * @param {number} max   the cap in bytes of JSON (base64url is 4/3 of it)
 */
export function readFragment(hash, max = CFG.MOVE_MAX) {
  if (typeof hash !== "string" || !hash.startsWith(PREFIX)) return { found: false, ok: false, save: null };
  const code = hash.slice(PREFIX.length), b64Max = Math.ceil(max / 3) * 4;
  if (code.length > b64Max + 32) return { found: true, ok: false, save: null };      // far over the cap: not even decoded
  const parts = code.split(".");
  if (parts.length === 3 && parts[1].length > b64Max) return { found: true, ok: false, save: null };
  const r = readCode(code);
  return r.ok ? { found: true, ok: true, save: r.save } : { found: true, ok: false, save: null };
}

// no progress of its own = the coins, the worlds (unlocked, stars, won), the owned items, the stock and the upgrades are those of a fresh game
// (what a device holds only because the game was opened — seen scenes, the last world — does not count)
const fresh = () => loadProgress(null);
const shape = p => JSON.stringify([p.coins, p.worlds, p.owned, p.inv, p.upgrades]);
export const hasOwnProgress = () => shape(progress) !== shape(fresh());

const clearFragment = () => { try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* no history API: the fragment stays */ } };

// called once by main.js, right after loadSave() and before the first level is built
export function initMove() {
  let r;
  try { r = readFragment(location.hash); } catch (e) { return; }
  if (!r.found) return;
  clearFragment();
  if (!r.ok || !r.save) return;
  if (hasOwnProgress()) { pending = r.save; return; }
  try {
    if (!importSave(r.save, { withSettings: true })) return;   // a save the loader refuses: this device's game stays
    answerLang();
    G.world = progress.lastWorld;                    // the menu opens on the moved last world, at its next level (as loadSave does)
    G.level = worldProgress().unlocked;
  } catch (e) { /* an import never stops the start */ }
}

// the card is due on the home screen (main.js asks once, after the first-run screens)
export const moveDue = () => pending !== null;
export const moveOpen = () => !!document.getElementById(ID);

// asked once: the grown-ups' gate first (✕ keeps this device's progress), then the choice
export function askMove() {
  const save = pending;
  if (!save || moveOpen()) return;
  pending = null;
  parentGate(() => showChoice(save));
}

function showChoice(save) {
  const own = progressSummary(progress), moved = summaryOf(save);
  const label = (text, s) => `${text}\n⭐ ${s.stars} · 🪙 ${s.coins}`;
  const el = showCard(ID, L().moveTitle, [
    [label(L().keepThis, own), () => hideCard(ID)],
    [label(L().useMoved, moved), () => { hideCard(ID); useMoved(save); }]]);
  const [keep, use] = /** @type {HTMLButtonElement[]} */ ([...el.querySelectorAll("button")]);
  keep.dataset.act = "keepThis"; use.dataset.act = "useMoved";
  keep.dataset.back = "1";                           // back.js: the system Back on a card presses its [data-back] button — keep this one
  for (const b of [keep, use]) b.style.whiteSpace = "pre-line";
}

function useMoved(save) {
  try {
    if (!importSave(save, { withSettings: true })) return;
    answerLang();
    progressReplaced();
  } catch (e) { /* an import never stops the game */ }
}
