// SPEC-025 AC 7 / 7b: friendly errors. reportError — every error the game catches (the guarded frame loop, the window's
// error / unhandledrejection handlers of index.html's non-module script, a failed start) goes into the local error log
// (bebebe-errors: message, stack head, version, mode, level — never names or save content; never sent anywhere) and, once
// the game is running, shows the "Oops" card once: the game pauses; Continue goes on, Restart level starts the level again
// (an online level counts as elsewhere, SPEC-068: it never pauses, there is no Restart, Home asks "Leave the room?").
// The same error repeating (every frame) is counted in its log entry and does not show the card again until Continue.
// showCard / hideCard — the DOM cards over the game (also the context-loss card, lifecycle). failStart — a start that cannot
// go on: logged, and the loading screen says why (index.html's __bbBoot.fail). Client module.

import { G } from "../core/active.js";
import { CFG } from "../core/config.js";
import { L } from "../i18n.js";
import { resumeGame, retryLevel, setMode, toHome } from "./flow.js";
import { LOOK } from "./look.js";
import { mode, ui } from "./state.js";
import { mergeLogs, readErrorLog, writeErrorLog } from "./save.js";
import { restartTutorialGame } from "./tutorial.js";

let log = null;                      // the error log (read on the first error; joined with the stored one by loadSave)
let logDirty = false, logWrittenAt = 0;
let pausedByOops = false, lastShown = null;   // the entry the last card showed (the same one again → also a reload button)
const seen = { version: null };     // the build's version, made once (an error repeating every frame stays cheap)
// SPEC-025 AC 12 / SPEC-039: the game version (<meta name="game-version">) + the module set's SRC_HASH (semver build metadata: "1.0.0-dev+ca4a5e9ae9") — the version
// names the release, the hash the exact modules (a -dev version spans many deploys); the error log and the grown-ups page show it
export function buildVersion() {
  if (seen.version === null) {
    let hash = "?", version = "?";
    try { hash = /** @type {HTMLMetaElement} */ (document.querySelector("meta[name=src-hash]")).content; } catch (e) { /* no shell meta */ }
    try { version = /** @type {HTMLMetaElement} */ (document.querySelector("meta[name=game-version]")).content; } catch (e) { /* no shell meta */ }   // SPEC-039: the shell carries the version, not a module
    seen.version = `${version}+${hash}`;
  }
  return seen.version;
}
const levelOf = () => (G ? `${G.world} ${G.level}` : "-");
// the message of anything thrown: an Error's message, a string or a number as text, any other value only as its type (never its
// content: a rejected object may carry names or save data)
function messageOf(err) {
  if (err instanceof Error) return String(err.message);
  if (typeof err === "string" || typeof err === "number" || typeof err === "boolean") return String(err);
  if (err === null || err === undefined) return String(err);
  const name = err && err.constructor && typeof err.constructor.name === "string" ? err.constructor.name : "";
  return `(${typeof err}${name ? " " + name : ""})`;
}
function entryOf(err) {
  const stack = err instanceof Error && err.stack ? String(err.stack).split("\n").slice(0, CFG.ERROR_STACK_LINES).join("\n") : "";
  return { message: messageOf(err).slice(0, CFG.ERROR_MESSAGE_MAX), stack, version: buildVersion(), mode, level: levelOf(), count: 1 };
}
const sameEntry = (a, b) => !!a && !!b && a.message === b.message && a.stack === b.stack;
// writes the log if a repeat count is waiting (at most every CFG.ERROR_LOG_WRITE_EVERY s; lifecycle.js on hide)
export function flushErrorLog(force = true) {
  if (!log || !logDirty) return;
  if (!force && performance.now() - logWrittenAt < CFG.ERROR_LOG_WRITE_EVERY * 1000) return;
  logDirty = false; logWrittenAt = performance.now();
  writeErrorLog(log);
}
// into the log only (no card): a new entry is written at once; the same error as the last entry only counts there (written at
// most every CFG.ERROR_LOG_WRITE_EVERY s, and on hide). `quiet` (SPEC-097: a failure of the network, like a track that did not load offline): no console line. → the entry
export function logError(err, quiet = false) {
  try {
    if (!log) log = readErrorLog();
    const e = entryOf(err), last = log.at(-1);
    if (sameEntry(last, e)) { last.count = (last.count || 1) + 1; logDirty = true; flushErrorLog(false); return last; }
    log.push(e);
    if (log.length > CFG.ERROR_LOG_MAX) log.splice(0, log.length - CFG.ERROR_LOG_MAX);
    if (!quiet) console.error(err);  // a new error: once to the console (the developers' view)
    logDirty = true; flushErrorLog(true);
    return e;
  } catch (e) { return null; /* the log must never throw */ }
}
// SPEC-025 phase 2: the stored log arrives with loadSave (async storage) — errors logged before it are joined to it
export function adoptErrorLog(stored) { if (log) log = mergeLogs(stored, log); }
export const errorLog = () => { flushErrorLog(true); return (log || readErrorLog()).map(e => ({ ...e })); };
// a card is over the game (Oops, context loss): keys and pad buttons do not reach the game under it (input.js)
export const cardOpen = () => !!document.querySelector(".bb-card");
// Keyboard and gamepad on an open card: ←/→ (D-pad, stick) move the highlight between its buttons (it starts on the first);
// Enter / Space / pad A press the highlighted one — or the button the player focused with Tab — or the card itself (no buttons)
const cardButtons = el => [...el.querySelectorAll("button")].filter(b => !b.disabled);   // a disabled button (the gate's wait) is skipped
function highlighted(el) {
  const bs = cardButtons(el), f = bs.indexOf(document.activeElement);
  return f >= 0 ? f : Math.max(0, bs.findIndex(b => b.classList.contains("hl")));
}
function setHighlight(el, i) {
  const bs = cardButtons(el);
  bs.forEach((b, k) => b.classList.toggle("hl", k === i));
  if (bs[i]) bs[i].focus({ preventScroll: true });
}
export function moveCardFocus(d) {
  const el = document.querySelector(".bb-card"), n = el ? cardButtons(el).length : 0;
  if (n) setHighlight(el, (highlighted(el) + d + n) % n);
}
// SPEC-086: ↑ / ↓ and the D-pad up / down scroll the long text of a card (the Privacy card's .legal-text, else a page card's own scroll box) by about a line
function scrollCard(dir) {
  const box = document.querySelector(".bb-card .legal-text") || document.querySelector(".bb-card.page > div");
  if (box) box.scrollTop += dir * LOOK.CARD_SCROLL;
}
// a direction on an open card — a key (ArrowLeft…) or a D-pad button (14 left, 15 right, 12 up, 13 down): ← / → move the highlight, ↑ / ↓ scroll; false for anything else
const CARD_STEPS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], 14: [-1, 0], 15: [1, 0], 12: [0, -1], 13: [0, 1] };
export function cardStep(key) {
  const step = CARD_STEPS[key];
  if (!step) return false;
  if (step[0]) moveCardFocus(step[0]); else scrollCard(step[1]);
  return true;
}
export function pressCard() {
  const el = document.querySelector(".bb-card");
  if (!el) return false;
  const b = cardButtons(el)[highlighted(el)];
  (b || el).click();
  return true;
}
// an error of the running game: logged, and the Oops card (once while it is open — the DOM is the truth, so a card closed any
// way can show again); before the game is ready only logged
export function reportError(err) {
  const e = logError(err);
  if (window.__bbReady !== true || document.getElementById("oops")) return;
  try { openOops(e); } catch (x) { /* the card itself failed: the log has it */ }
}
// In a local level: Continue and Restart level. Elsewhere (an online level too): Continue and Home — and when the same error opens the card again right
// after it was closed (it repeats on that screen), also Try again (reload; the start's own text, index.html)
function openOops(e) {
  const again = sameEntry(lastShown, e);
  lastShown = e;
  const inLevel = !ui.onlinePlay && (mode === "play" || mode === "pause");   // SPEC-068 AC 2
  pausedByOops = inLevel && mode === "play";
  if (pausedByOops) setMode("pause");
  const close = () => hideCard("oops");
  const buttons = [[L().resume, () => { close(); if (pausedByOops && mode === "pause") resumeGame(); }]];
  if (inLevel) buttons.push([L().restartLevel, () => { close(); if (G.tutorialGame) restartTutorialGame(); else retryLevel(); }]);
  else buttons.push([L().home, () => { close(); toHome(); }]);
  const tryAgain = window.__bbBoot && window.__bbBoot.tryAgain;
  if (again && tryAgain) buttons.push([tryAgain, () => { flushErrorLog(true); location.reload(); }]);
  showCard("oops", L().oops, buttons);
}

// ---------- the cards ----------
// a card over the game (#id, class bb-card): its text and its buttons [[label, act]]; tapping the card itself → onTap
export function showCard(id, text, buttons = [], onTap = null) {
  hideCard(id);
  const wrap = document.getElementById("wrap") || document.body;
  const el = document.createElement("div"), box = document.createElement("div"), row = document.createElement("div");
  el.id = id; el.className = "bb-card"; row.className = "row";
  const msg = document.createElement("div"); msg.textContent = text;
  box.append(msg);
  for (const [label, act] of buttons) {
    const b = document.createElement("button");
    b.textContent = label;
    b.addEventListener("click", e => { e.stopPropagation(); act(); });
    row.append(b);
  }
  if (buttons.length) box.append(row);
  el.append(box);
  if (onTap) el.addEventListener("click", onTap);
  el.addEventListener("pointerdown", e => e.stopPropagation());
  wrap.append(el);
  setHighlight(el, 0);                      // keyboard / gamepad: the highlight starts on the first button
  return el;
}
export function hideCard(id) { const el = document.getElementById(id); if (el) el.remove(); }
// SPEC-050 AC 8: Escape, pad B (input.js) and the system Back (back.js) on an open card press the way out of the TOP card (the last .bb-card: the one drawn over the others) — its [data-back]
// button ("No", "Later", "No, keep it") or its ✕ / OK ([data-act=close]); one place instead of a branch per card. False when the top card has neither (the Oops card has none and stays, even over a card that has).
// A card marks its way out with `button.dataset.back = "1"`
export function cardCancel() {
  const cards = document.querySelectorAll(".bb-card"), top = cards[cards.length - 1];
  const b = /** @type {HTMLElement | null} */ (top ? top.querySelector("[data-act=close], [data-back]") : null);
  if (!b) return false;
  b.click();
  return true;
}

// a start that cannot go on (kind: "noWebGL" | "startFailed"): logged, and the loading screen says it (index.html)
export function failStart(kind, err) {
  if (err) logError(err);
  try { if (window.__bbBoot) window.__bbBoot.fail(kind); } catch (e) { /* no start screen */ }
}

// called once by main.js, in the start order of the one-file game
export function initErrors() {
  const B = window.__bbBoot;
  if (!B) return;
  for (const [err] of B.early.splice(0)) logError(err);   // errors before this module ran
  B.onError = err => reportError(err);
}
