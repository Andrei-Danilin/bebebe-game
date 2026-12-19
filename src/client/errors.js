// SPEC-025 AC 7 / 7b: friendly errors. reportError — every error the game catches (the guarded frame loop, the window's
// error / unhandledrejection handlers of index.html's non-module script, a failed start) goes into the local error log
// (bebebe-errors: message, stack head, version, mode, level — never names or save content; never sent anywhere) and, once
// the game is running, shows the "Oops" card once: the game pauses; Continue goes on, Restart level starts the level again
// (an online level counts as elsewhere, SPEC-068: it never pauses, there is no Restart, Home asks "Leave the room?").
// The same error repeating (every frame) is counted in its log entry and does not show the card again until Continue.
// The Oops card is a DOM card (ui/card.js). failStart — a start that cannot
// go on: logged, and the loading screen says why (index.html's __bbBoot.fail). Client module.

import { G } from "../core/active.js";
import { CFG } from "../core/config.js";
import { L } from "../i18n.js";
import { resumeGame, retryLevel } from "./level.js";
import { setMode } from "./nav.js";
import { toHome } from "./menus.js";
import { hideCard, showCard } from "./ui/card.js";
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
