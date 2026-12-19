// SPEC-025 phase 2 (AC 4, 4b, 6, 6b, 6c): the DOM parts of the saves for grown-ups.
// - parentGate(onPass): the one gate of every adult-only action — a multiplication of two factors CFG.GATE_MIN…GATE_MAX written in
//   words in the current language, CFG.GATE_ANSWERS answer buttons, a new question after a wrong answer (no long press, no tap
//   count). While the grown-ups page is open its actions pass at once (the page itself was gated).
// - SPEC-075: the "For grown-ups" screen is a canvas mode (ui/grownups-screen.js, reached from Settings through the gate; the gate is asked once, its actions pass at once). What needs a selectable text
//   area or a question stays DOM, a card over the canvas (id "grownups", paper buttons): the parents' code (copy: clipboard + selectable text; paste: a text field, then importConfirm), reset progress
//   (SPEC-033: the question, with undo offered next to it afterwards), the list of older copies, the error log with Copy, the erase question, and the Full game section (SPEC-045). Their Back closes the card:
//   the screen is under it.
// - The save notes (saveRecovered, freshStart, noSave): shown once each, in the menus, as a small note that goes away by itself.
// DOM (class bb-card like the other cards: keys and pad reach it, not the game). Client module.

import { CFG, WORLDS } from "../../core/config.js";
import { vrand } from "../../core/util.js";
import { L, lang, privacyDoc } from "../../i18n.js";
import { worldArt } from "../art.js";
import { fullOwned } from "../entitlement.js";
import { setMode } from "../nav.js";
import { errorLog } from "../errors.js";
import { armReset, confirmReset, progressReplaced, resetConfirmReady } from "../reset.js";
import { eraseAll, importSave, listCopies, readCode, restoreCopy, saveCode, takeNote } from "../save.js";
import { LOOK, WORLD_ICONS } from "../look.js";
import { mode, ringReset, ui } from "../state.js";
import { hideCard, setHighlight, showCard } from "./card.js";

// ---------- the gate ----------
let gate = null;                             // the open question { a, b, answers, wait } (or null)
const word = n => L().numberWords[n - CFG.GATE_MIN] || String(n);
const randInt = (a, b) => a + Math.floor(vrand() * (b - a + 1));
// a question: the product and CFG.GATE_ANSWERS - 1 other products near it, shuffled
function newQuestion() {
  const a = randInt(CFG.GATE_MIN, CFG.GATE_MAX), b = randInt(CFG.GATE_MIN, CFG.GATE_MAX), right = a * b, answers = [right];
  const near = [a * (b + 1), a * (b - 1), (a + 1) * b, (a - 1) * b, right + 10, right - 10, right + 2, right - 2];
  for (const v of near) if (answers.length < CFG.GATE_ANSWERS && v > 0 && !answers.includes(v)) answers.push(v);
  for (let i = answers.length - 1; i > 0; i--) { const j = Math.floor(vrand() * (i + 1)); [answers[i], answers[j]] = [answers[j], answers[i]]; }
  return { a, b, answers };
}
// the grown-ups screen is open → an adult action on it passes at once (the screen itself was gated); else the question card
export function parentGate(onPass) {
  if (mode === "grownups") { onPass(); return; }
  askGate(onPass, false);
}
// Review fix: guessing does not pass — after a wrong answer the new question ignores taps for CFG.GATE_WRONG_WAIT s (its answer
// buttons are disabled), and the highlight (Enter / pad A) starts on ✕, so mashing a key or a pad button only closes the gate.
function askGate(onPass, wrong) {
  if (gate) clearTimeout(gate.wait);
  gate = newQuestion();
  const buttons = gate.answers.map(v => [String(v), () => {
    if (v === gate.a * gate.b) { closeGate(); onPass(); } else askGate(onPass, true);
  }, "answer"]);
  const el = showCard("gate", [wrong ? L().gateWrong : null, L().parentsGate(word(gate.a), word(gate.b))], [...buttons, ["✕", closeGate, "close"]], { hl: -1 });
  if (wrong) {
    const answers = [...el.querySelectorAll("[data-act=answer]")];
    for (const b of answers) /** @type {HTMLButtonElement} */ (b).disabled = true;
    gate.wait = setTimeout(() => { for (const b of answers) /** @type {HTMLButtonElement} */ (b).disabled = false; }, CFG.GATE_WRONG_WAIT * 1000);
  }
  setHighlight(el, wrong ? 0 : buttons.length);   // on ✕ (while the answers wait it is the only enabled button)
}
function closeGate() { if (gate) clearTimeout(gate.wait); gate = null; hideCard("gate"); }
export const gateState = () => (gate && document.getElementById("gate") ? { a: gate.a, b: gate.b, answers: [...gate.answers] } : null);

// ---------- the grown-ups screen's way in and out ----------
// from Settings, behind the gate: the canvas screen (ui/grownups-screen.js)
export function openGrownUps() { parentGate(() => { ringReset(ui.grown); setMode("grownups"); }); }
// a sub-view's Back (and the end of what it did): the card goes, the screen is under it
const closeSub = () => hideCard("grownups");
// a sub-view over the screen: its lines, a text area (optional) and buttons [[label, name, act]]; a button named back, importNo, resetNo or eraseNo is the card's way out (Escape, pad B, the system Back: card.js cardCancel);
// `hl`: the button the highlight (Enter / pad A) starts on
const WAYS_OUT = ["back", "importNo", "resetNo", "eraseNo"];
function subView(lines, buttons, text = null, hl = 0) {
  const el = showCard("grownups", [L().forGrownUps, ...lines], buttons, { page: true, title: true, back: WAYS_OUT, hl }), box = el.firstChild, row = el.querySelector(".row");
  let area = null;
  if (text !== null) {
    area = document.createElement("textarea");
    area.id = "code-text"; area.rows = 4; area.value = text; area.spellcheck = false;
    area.addEventListener("pointerdown", e => e.stopPropagation());
    area.addEventListener("keydown", e => { if (e.code !== "Escape") e.stopPropagation(); });   // typing: the arrows, Enter and Space stay in the field (not the card's keys); Escape is the card's way out (SPEC-075)
    box.insertBefore(area, row);
  }
  return { el, area, box, row };
}
// copy: the code into the clipboard (codeCopied) and always as selected text to copy by hand (the fallback)
export function copyCode() {
  const code = saveCode(), v = subView([], [[L().ok, closeSub, "back"]], code);
  v.area.readOnly = true; v.area.select();
  const done = () => { if (v.el.isConnected) { const m = document.createElement("div"); m.className = "note"; m.dataset.note = "codeCopied"; m.textContent = L().codeCopied; v.el.firstChild.insertBefore(m, v.area); } };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => { /* the selected text is the fallback */ }); } catch (e) { /* no clipboard */ }
}
// paste: a text field (navigator.clipboard.readText would prompt on iOS), then the code is checked and confirmed
export function pasteCode(msg = null) {
  const v = subView(msg ? [msg] : [], [[L().ok, () => checkCode(v.area.value), "importCode"], ["✕", closeSub, "back"]], "");
  v.area.focus();
}
function checkCode(text) {
  const r = readCode(text);
  if (!r.ok) { pasteCode(L()[r.error]); return; }
  subView([L().importConfirm], [[L().ok, () => { if (importSave(r.save)) { progressReplaced(); closeSub(); } else pasteCode(L().codeBad); }, "importYes"], [L().resetCancel, closeSub, "importNo"]]);
}
const when = at => { try { return new Date(at).toLocaleString(lang === "pt" ? "pt-BR" : lang === "es" ? "es-AR" : lang); } catch (e) { return String(at); } };
// the stored copies (newest kinds first) → a button each: the date, the stars and the coins it holds
export async function showCopies() {
  const list = await listCopies();
  const v = subView([L().restoreCopy], /** @type {any[]} */ (list.map(q => [`📅 ${when(q.at)} · ⭐ ${q.stars} · 🪙 ${q.coins}`, () => restoreAndClose(q.name), "copy:" + q.name])).concat([["✕", closeSub, "back"]]));
  v.el.dataset.copies = list.map(q => q.name).join(",");
}
export async function restoreAndClose(name) {
  if (await restoreCopy(name)) progressReplaced();
  closeSub();
}
export function showLog() {
  const text = errorLog().map(e => `${e.message}${e.count > 1 ? " ×" + e.count : ""} · ${e.mode} · ${e.level} · ${e.version}${e.stack ? "\n" + e.stack : ""}`).join("\n\n");
  const v = subView([L().errorLog], [[L().copy, () => { v.area.select(); try { navigator.clipboard.writeText(text).catch(() => { /* selected */ }); } catch (e) { /* no clipboard */ } }, "copyLog"], [L().ok, closeSub, "back"]], text);
  v.area.readOnly = true;
}
// SPEC-086: the privacy policy — the text of src/i18n.js (privacyDoc: the site's page and the facts table copy the same text), scrollable, with the page's address as plain text (no link out of the app: Families policy). Reached only from the grown-ups screen
export function showPrivacy() {
  const doc = privacyDoc(lang), v = subView([doc.title], [[L().ok, closeSub, "back"]]);
  const text = document.createElement("div"), web = document.createElement("div");
  text.className = "legal-text"; text.tabIndex = 0;   // (index.html: .bb-card .legal-text; focusable; ↑ / ↓ and the D-pad scroll it: ui/card.js scrollCard)
  const add = (kind, t) => { const d = document.createElement("div"); d.className = kind; d.textContent = t; text.append(d); };
  for (const s of doc.sections) {
    add("h", s.h);
    for (const p of s.p) add("p", p);
  }
  web.className = "small"; web.dataset.note = "privacyWeb"; web.textContent = L().privacyWeb(doc.web);
  v.box.insertBefore(text, v.row); v.box.insertBefore(web, v.row);
  v.el.classList.add("legal");
}
// ---------- SPEC-045: the Full game ----------
// the child's card (a locked world was tapped): the pictures of the worlds waiting, a friendly line, no price, no buy button — one button to the grown-ups, behind the gate
export function openFullCard() {
  // the highlight only, no DOM focus: this card can open on a key press (Enter / Space on a 🎁 tab) and a focused button would take that key's own click (straight into the gate)
  const el = showCard("fullgame", [L().fullGame, L().moreWorlds], [[L().forGrownUps, () => { hideCard("fullgame"); parentGate(showFullGame); }, "forGrownUps"], ["✕", () => hideCard("fullgame"), "close"]], { title: true, focus: false }), box = /** @type {HTMLElement} */ (el.firstChild);
  const pics = document.createElement("div");
  pics.className = "worlds";   // (index.html: .bb-card .worlds)
  for (const w of WORLDS.filter(x => !CFG.MONETIZATION.freeWorlds.includes(x))) {
    const img = document.createElement("img"), fallback = () => { const s = document.createElement("span"); s.textContent = WORLD_ICONS[w]; img.replaceWith(s); };
    img.src = LOOK.ART.dir + worldArt(w) + ".webp"; img.alt = ""; img.dataset.world = w;
    img.addEventListener("error", fallback);
    pics.append(img);
  }
  box.insertBefore(pics, box.children[1]);
}
// the grown-ups' section (behind the gate): what it opens, the terms, and the two store buttons — disabled until the store spec ("Available in the app soon")
function showFullGame() {
  const owned = fullOwned();
  const lines = [L().fullGame, L().fullGameOpens.map(t => "✔ " + t).join("   "), L().fullGameTerms, L().fullGameFriends];   // (the three things on one line: the phone page must not scroll)
  if (owned) lines.push(L().fullGameOwned);
  const v = subView(lines, [[L().getFull, () => { /* the store comes later */ }, "getFull"], [L().restorePurchase, () => { /* the store comes later */ }, "restorePurchase"], [L().ok, closeSub, "back"]]);
  for (const name of ["getFull", "restorePurchase"]) {
    const b = /** @type {HTMLButtonElement} */ (v.el.querySelector(`[data-act=${name}]`));
    b.disabled = true;   // (index.html: .bb-card.tight button:disabled)
  }
  const box = /** @type {HTMLElement} */ (v.el.firstElementChild);
  v.el.classList.add("tight");   // (index.html: .bb-card.tight)
  [...box.children].find(d => d.textContent === L().fullGameFriends)?.classList.add("small");   // the friends line: small, and the gaps tighter (the phone page must not scroll)
  const note = document.createElement("div");
  note.className = "small"; note.dataset.note = "soonInApp"; note.textContent = L().soonInApp;
  v.el.firstChild.insertBefore(note, v.el.querySelector(".row"));
  const ok = v.el.querySelector("[data-act=back]");
  v.el.querySelectorAll("button").forEach(b => b.classList.remove("hl")); ok.classList.add("hl"); /** @type {HTMLElement} */ (ok).focus({ preventScroll: true });
}
// ---------- reset progress (SPEC-025 AC 6b, moved here by SPEC-033 AC 10) ----------
// the first tap arms the reset (progress.js: armReset) and shows the question on its own view — the confirm is at another place and
// ignores taps for CFG.RESET_CONFIRM_DELAY s (faded until it listens: a double tap never resets); "No, keep it" disarms
function cancelReset() { if (ui.resetArmed) armReset(); }
export function askReset() {
  cancelReset();
  armReset();
  const v = subView([L().resetAsk], [[L().resetConfirm, doReset, "resetYes"], [L().resetCancel, () => { cancelReset(); closeSub(); }, "resetNo"]], null, 1);   // the highlight (Enter / pad A) starts on "No, keep it"
  const yes = /** @type {HTMLElement} */ (v.el.querySelector("[data-act=resetYes]"));
  yes.style.opacity = "0.5";
  setTimeout(() => { yes.style.opacity = ""; }, CFG.RESET_CONFIRM_DELAY * 1000);   // a detached card just ignores it
}
// the confirm: ignored while resetConfirmReady() is false; then the progress is wiped (a copy is kept first) and the page comes back with the undo
function doReset() {
  if (!ui.resetArmed) { askReset(); return; }   // a screen change disarmed it under the view: ask again, the delay starts over
  if (!resetConfirmReady()) return;
  Promise.resolve(confirmReset()).then(closeSub, closeSub);
}
// erasing everything always asks the gate again (also on the grown-ups screen); ✕ on the gate goes back to the screen
export const askErase = () => askGate(confirmErase, false);
const confirmErase = () => eraseQuestion(false);
// a store that kept the save: the same question again with what happened on top, and no reload (it would bring the save back as if nothing was erased); the highlight (Enter / pad A) starts on "No, keep it"
function eraseQuestion(failed) {
  const lines = failed ? [L().eraseFailed, L().eraseAll + "?"] : [L().eraseAll + "?"];
  subView(lines, [[L().resetConfirm, () => { eraseAll().then(done => (done ? location.reload() : eraseQuestion(true))); }, "eraseYes"], [L().resetCancel, closeSub, "eraseNo"]], null, 1);
}

// ---------- the save notes ----------
// called by main.js's frame while the menus are on screen: the next note due, once, for LOOK.BANNER_SAVE_NOTE s
let noteUntil = 0;
export function showDueNote(now) {
  const el = document.getElementById("save-note");
  if (el && now < noteUntil) return;
  if (el) el.remove();
  const key = takeNote();
  if (!key) return;
  const n = document.createElement("div");
  n.id = "save-note"; n.className = "bb-note"; n.dataset.note = key; n.textContent = L()[key];
  (document.getElementById("wrap") || document.body).append(n);
  noteUntil = now + LOOK.BANNER_SAVE_NOTE * 1000;
}
