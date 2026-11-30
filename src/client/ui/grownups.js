// SPEC-025 phase 2 (AC 4, 4b, 6, 6b, 6c): the DOM parts of the saves for grown-ups.
// - parentGate(onPass): the one gate of every adult-only action — a multiplication of two factors CFG.GATE_MIN…GATE_MAX written in
//   words in the current language, CFG.GATE_ANSWERS answer buttons, a new question after a wrong answer (no long press, no tap
//   count). While the grown-ups page is open its actions pass at once (the page itself was gated).
// - The "For grown-ups" page (reached from How to play): the version, the parents' code (copy: clipboard + selectable text; paste:
//   a text field, then importConfirm), reset progress (SPEC-033: moved here from the Progress page, with undo right next to it), restore an
//   older copy, the error log with Copy, erase all data, the noSave note; SPEC-040: the picture quality (the tier in use, and Auto / High /
//   Medium / Low to choose one — saved on this device).
// - The save notes (saveRecovered, freshStart, noSave): shown once each, in the menus, as a small note that goes away by itself.
// DOM (class bb-card like the other cards: keys and pad reach it, not the game). Client module.

import { CFG, WORLDS } from "../../core/config.js";
import { vrand } from "../../core/util.js";
import { L, lang } from "../../i18n.js";
import { worldArt } from "../art.js";
import { entitlementInfo } from "../entitlement.js";
import { toggleMusic, toggleSound } from "../flow.js";
import { qualityInfo, setQualityMode } from "../adaptive.js";
import { buildVersion, errorLog, hideCard } from "../errors.js";
import { armReset, confirmReset, progressReplaced, resetConfirmReady } from "../reset.js";
import { eraseAll, importSave, listCopies, readCode, restoreCopy, saveCode, saveInfo, takeNote } from "../save.js";
import { LOOK, WORLD_ICONS } from "../look.js";
import { net, setNetdebug } from "../online/net.js";
import { ui } from "../state.js";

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
// the page is open → an adult action on it passes at once; else the question card
export function parentGate(onPass) {
  if (document.getElementById("grownups")) { onPass(); return; }
  askGate(onPass, false);
}
// Review fix: guessing does not pass — after a wrong answer the new question ignores taps for CFG.GATE_WRONG_WAIT s (its answer
// buttons are disabled), and the highlight (Enter / pad A) starts on ✕, so mashing a key or a pad button only closes the gate.
// onCancel — ✕ (e.g. back to the page that asked)
function askGate(onPass, wrong, onCancel = null) {
  if (gate) clearTimeout(gate.wait);
  gate = newQuestion();
  const el = card("gate", [wrong ? L().gateWrong : null, L().parentsGate(word(gate.a), word(gate.b))]);
  const row = el.querySelector(".row"), answers = [];
  for (const v of gate.answers) answers.push(button(row, String(v), () => {
    if (v === gate.a * gate.b) { closeGate(); onPass(); } else askGate(onPass, true, onCancel);
  }, "answer"));
  const x = button(row, "✕", () => { closeGate(); if (onCancel) onCancel(); }, "close");
  if (wrong) {
    for (const b of answers) b.disabled = true;
    gate.wait = setTimeout(() => { for (const b of answers) b.disabled = false; }, CFG.GATE_WRONG_WAIT * 1000);
  }
  x.classList.add("hl"); x.focus({ preventScroll: true });
}
function closeGate() { if (gate) clearTimeout(gate.wait); gate = null; hideCard("gate"); }
export const gateState = () => (gate && document.getElementById("gate") ? { a: gate.a, b: gate.b, answers: [...gate.answers] } : null);

// ---------- DOM helpers ----------
// a card (#id, class bb-card) with lines of text and an empty button row
function card(id, lines, page = false) {
  hideCard(id);
  const wrap = document.getElementById("wrap") || document.body;
  const el = document.createElement("div"), box = document.createElement("div"), row = document.createElement("div");
  el.id = id; el.className = "bb-card" + (page ? " page" : ""); row.className = "row";
  for (const t of lines) if (t) { const m = document.createElement("div"); m.textContent = t; box.append(m); }
  box.append(row); el.append(box);
  el.addEventListener("pointerdown", e => e.stopPropagation());
  wrap.append(el);
  return el;
}
function button(parent, label, act, act2) {
  const b = document.createElement("button");
  b.textContent = label;
  if (act2) b.dataset.act = act2;
  b.addEventListener("click", e => { e.stopPropagation(); act(); });
  parent.append(b);
  return b;
}
function focusFirst(el) { const b = el.querySelector("button:not(:disabled)"); if (b) { b.classList.add("hl"); b.focus({ preventScroll: true }); } }

// ---------- the grown-ups page ----------
// opened from How to play, behind the gate
export function openGrownUps() { parentGate(showPage); }
function showPage(note = null) {
  const el = card("grownups", [L().forGrownUps], true), box = el.firstChild, row = el.querySelector(".row");
  /** @type {HTMLElement} */ (box.firstChild).className = "title";
  const line = (t, cls) => { const d = document.createElement("div"); d.textContent = t; if (cls) d.className = cls; box.insertBefore(d, row); return d; };
  line(`${L().version}: ${buildVersion()}`, "small");
  line(qualityText(), "small").dataset.note = "quality";   // SPEC-040 AC 7: the tier in use
  if (saveInfo.noSave) line(L().noSave, "note");
  if (note) line(note, "note");
  const act = (label, name, fn) => button(row, label, () => parentGate(fn), name);
  act(L().copyCode, "copyCode", copyCode);
  act(L().pasteCode, "pasteCode", pasteCode);
  act(L().reset, "resetProgress", askReset);   // SPEC-033 AC 10: the same safe flow as before — arm, confirm elsewhere after a delay, undo
  if (saveInfo.copies.reset) act(L().undoReset, "undoReset", () => restoreAndShow("reset"));
  // SPEC-047 AC 9: the Music and Sounds switches (the home screen has them too); the page is drawn again with the new words
  button(row, ui.music ? L().musicOn : L().musicOff, () => { toggleMusic(); showPage(note); }, "music");
  button(row, ui.sfx ? L().soundsOn : L().soundsOff, () => { toggleSound(); showPage(note); }, "sounds");
  // SPEC-062 AC 1: the network panel of an online level — a switch for grown-ups and for us; off by default, not saved (a new page load starts it off, unless ?netdebug=1)
  button(row, net.netdebug ? L().netOn : L().netOff, () => { setNetdebug(!net.netdebug); showPage(note); }, "netdebug");
  act(L().quality, "quality", showQuality);
  act(L().fullGame, "fullGame", showFullGame);   // SPEC-045 AC 5: what the Full game opens (the purchase itself comes with the app packaging spec)
  act(L().restoreCopy, "restoreCopy", showCopies);
  act(L().errorLog, "errorLog", showLog);
  // review fix: erasing everything always asks the gate again (also with the page open)
  button(row, L().eraseAll, () => { closePage(); askGate(confirmErase, false, () => showPage()); }, "eraseAll");
  button(row, L().ok, closePage, "close");
  focusFirst(el);
}
function closePage() { cancelReset(); hideCard("grownups"); }
// SPEC-040 AC 7: "Picture quality: Auto (now Medium)"; the sub-view: Auto / High / Medium / Low (the one in force marked), the choice applied and saved at once
const tierName = t => L()["quality" + t[0].toUpperCase() + t.slice(1)];
function qualityText() { const q = qualityInfo(); return L().qualityLine(tierName(q.mode), q.mode === "auto" ? tierName(q.tier) : ""); }
function showQuality() {
  const q = qualityInfo();
  subView([qualityText()], [...["auto", "high", "medium", "low"].map(m => [(q.mode === m ? "✓ " : "") + tierName(m), "quality" + m[0].toUpperCase() + m.slice(1), () => { setQualityMode(m); showQuality(); }]), [L().ok, "back", () => showPage()]]);
}
// a sub-view of the page: its lines, a text area (optional) and buttons [[label, name, act]]
function subView(lines, buttons, text = null) {
  const el = card("grownups", [L().forGrownUps, ...lines], true), box = el.firstChild, row = el.querySelector(".row");
  /** @type {HTMLElement} */ (box.firstChild).className = "title";
  let area = null;
  if (text !== null) {
    area = document.createElement("textarea");
    area.id = "code-text"; area.rows = 4; area.value = text; area.spellcheck = false;
    area.addEventListener("pointerdown", e => e.stopPropagation());
    area.addEventListener("keydown", e => e.stopPropagation());   // typing: the arrows, Enter and Space stay in the field (not the card's keys)
    box.insertBefore(area, row);
  }
  for (const [label, name, fn] of buttons) button(row, label, fn, name);
  focusFirst(el);
  return { el, area };
}
// copy: the code into the clipboard (codeCopied) and always as selected text to copy by hand (the fallback)
function copyCode() {
  const code = saveCode(), v = subView([], [[L().ok, "back", () => showPage()]], code);
  v.area.readOnly = true; v.area.select();
  const done = () => { if (v.el.isConnected) { const m = document.createElement("div"); m.className = "note"; m.dataset.note = "codeCopied"; m.textContent = L().codeCopied; v.el.firstChild.insertBefore(m, v.area); } };
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code).then(done, () => { /* the selected text is the fallback */ }); } catch (e) { /* no clipboard */ }
}
// paste: a text field (navigator.clipboard.readText would prompt on iOS), then the code is checked and confirmed
function pasteCode(msg = null) {
  const v = subView(msg ? [msg] : [], [[L().ok, "importCode", () => checkCode(v.area.value)], ["✕", "back", () => showPage()]], "");
  v.area.focus();
}
function checkCode(text) {
  const r = readCode(text);
  if (!r.ok) { pasteCode(L()[r.error]); return; }
  subView([L().importConfirm], [[L().ok, "importYes", () => { if (importSave(r.save)) { progressReplaced(); showPage(); } else pasteCode(L().codeBad); }], [L().resetCancel, "importNo", () => showPage()]]);
}
const when = at => { try { return new Date(at).toLocaleString(lang === "pt" ? "pt-BR" : lang === "es" ? "es-AR" : lang); } catch (e) { return String(at); } };
// the stored copies (newest kinds first) → a button each: the date, the stars and the coins it holds
async function showCopies() {
  const list = await listCopies();
  const v = subView([L().restoreCopy], /** @type {any[]} */ (list.map(q => [`📅 ${when(q.at)} · ⭐ ${q.stars} · 🪙 ${q.coins}`, "copy:" + q.name, () => restoreAndShow(q.name)])).concat([["✕", "back", () => showPage()]]));
  v.el.dataset.copies = list.map(q => q.name).join(",");
}
async function restoreAndShow(name) {
  if (await restoreCopy(name)) progressReplaced();
  showPage();
}
function showLog() {
  const text = errorLog().map(e => `${e.message}${e.count > 1 ? " ×" + e.count : ""} · ${e.mode} · ${e.level} · ${e.version}${e.stack ? "\n" + e.stack : ""}`).join("\n\n");
  const v = subView([L().errorLog], [[L().copy, "copyLog", () => { v.area.select(); try { navigator.clipboard.writeText(text).catch(() => { /* selected */ }); } catch (e) { /* no clipboard */ } }], [L().ok, "back", () => showPage()]], text);
  v.area.readOnly = true;
}
// ---------- SPEC-045: the Full game ----------
// the child's card (a locked world was tapped): the pictures of the worlds waiting, a friendly line, no price, no buy button — one button to the grown-ups, behind the gate
export function openFullCard() {
  const el = card("fullgame", [L().fullGame, L().moreWorlds]), box = /** @type {HTMLElement} */ (el.firstChild), row = el.querySelector(".row");
  /** @type {HTMLElement} */ (box.firstChild).className = "title";
  const pics = document.createElement("div");
  pics.className = "worlds";   // (index.html: .bb-card .worlds)
  for (const w of WORLDS.filter(x => !CFG.MONETIZATION.freeWorlds.includes(x))) {
    const img = document.createElement("img"), fallback = () => { const s = document.createElement("span"); s.textContent = WORLD_ICONS[w]; img.replaceWith(s); };
    img.src = LOOK.ART.dir + worldArt(w) + ".webp"; img.alt = ""; img.dataset.world = w;
    img.addEventListener("error", fallback);
    pics.append(img);
  }
  box.insertBefore(pics, box.children[1]);
  button(row, L().forGrownUps, () => { hideCard("fullgame"); parentGate(showFullGame); }, "forGrownUps");
  button(row, "✕", () => hideCard("fullgame"), "close");
  // the highlight only, no DOM focus: this card can open on a key press (Enter / Space on a 🎁 tab) and a focused button would take that key's own click (straight into the gate)
  el.querySelector("button").classList.add("hl");
}
// the grown-ups' section (behind the gate): what it opens, the terms, and the two store buttons — disabled until the store spec ("Available in the app soon")
function showFullGame() {
  const info = entitlementInfo(), owned = info.value === "full" && info.source !== "beta";
  const lines = [L().fullGame, L().fullGameOpens.map(t => "✔ " + t).join("   "), L().fullGameTerms, L().fullGameFriends];   // (the three things on one line: the phone page must not scroll)
  if (owned) lines.push(L().fullGameOwned);
  const v = subView(lines, [[L().getFull, "getFull", () => { /* the store comes later */ }], [L().restorePurchase, "restorePurchase", () => { /* the store comes later */ }], [L().ok, "back", () => showPage()]]);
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
function askReset() {
  cancelReset();
  armReset();
  const v = subView([L().resetAsk], [[L().resetConfirm, "resetYes", doReset], [L().resetCancel, "resetNo", () => { cancelReset(); showPage(); }]]);
  const yes = /** @type {HTMLElement} */ (v.el.querySelector("[data-act=resetYes]")), no = /** @type {HTMLElement} */ (v.el.querySelector("[data-act=resetNo]"));
  no.dataset.back = "1";                       // a system Back presses "No, keep it" (back.js)
  yes.style.opacity = "0.5";
  setTimeout(() => { yes.style.opacity = ""; }, CFG.RESET_CONFIRM_DELAY * 1000);   // a detached card just ignores it
  v.el.querySelectorAll("button").forEach(b => b.classList.toggle("hl", b === no));   // the highlight (Enter / pad A) starts on "No, keep it"
  no.focus({ preventScroll: true });
}
// the confirm: ignored while resetConfirmReady() is false; then the progress is wiped (a copy is kept first) and the page comes back with the undo
function doReset() {
  if (!ui.resetArmed) { askReset(); return; }   // a screen change disarmed it under the view: ask again, the delay starts over
  if (!resetConfirmReady()) return;
  Promise.resolve(confirmReset()).then(() => showPage(), () => showPage());
}
// the highlight (Enter / pad A) starts on "No, keep it"
function confirmErase() {
  const v = subView([L().eraseAll + "?"], [[L().resetConfirm, "eraseYes", () => { eraseAll().then(() => location.reload()); }], [L().resetCancel, "eraseNo", () => showPage()]]);
  const no = /** @type {HTMLElement} */ (v.el.querySelector("[data-act=eraseNo]"));
  v.el.querySelectorAll("button").forEach(b => b.classList.toggle("hl", b === no));
  no.dataset.back = "1";                       // a system Back = No (back.js)
  no.focus({ preventScroll: true });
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
