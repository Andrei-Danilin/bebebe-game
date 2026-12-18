// SPEC-062 AC 1: the network panel — a small box in the corner of an online level (?netdebug=1, or the switch on the grown-ups page; off by default, never saved), updated twice a second, with a
// Copy button that puts the numbers into the clipboard as one line of plain numbers. A DOM overlay (the rows are I18N texts of the four languages); the numbers are online/netstats.js's.
// Not part of what a kid sees: nothing here is drawn unless net.netdebug is on. Client module.
import { L } from "../../i18n.js";
import { LOOK } from "../look.js";
import { net } from "../online/net.js";
import { netLine, readNetStats } from "../online/netstats.js";
import { PHONE } from "../screen.js";

const P = () => LOOK.NET_PANEL;
let box = /** @type {HTMLElement | null} */ (null), rows = /** @type {HTMLElement | null} */ (null), copyBtn = /** @type {HTMLButtonElement | null} */ (null);
let readAt = -1e9, copiedAt = -1e9;
const KEYS = ["ping", "jitter", "snaps", "frames", "steps", "corr", "queue", "interp", "pred"];

function build() {
  const wrap = document.getElementById("wrap") || document.body, p = P();
  box = document.createElement("div");
  box.id = "netpanel";
  Object.assign(box.style, { position: "absolute", left: p.left + "px", top: (PHONE ? p.phoneTop : p.top) + "px", width: (PHONE ? p.phoneWidth : p.width) + "px", zIndex: "9", boxSizing: "border-box", padding: "4px 6px",
    background: p.bg, color: p.ink, font: `${PHONE ? p.phoneFont : p.font}px/1.25 ui-monospace, monospace`, borderRadius: "6px", pointerEvents: "none", userSelect: "none" });
  rows = document.createElement("div");
  copyBtn = document.createElement("button");
  copyBtn.dataset.act = "netCopy";
  Object.assign(copyBtn.style, { pointerEvents: "auto", font: "inherit", marginTop: "3px", padding: "1px 8px", minHeight: "0", border: "1px solid " + p.ink, borderRadius: "4px", background: "transparent", color: p.ink, cursor: "pointer" });
  copyBtn.addEventListener("pointerdown", e => e.stopPropagation());
  copyBtn.addEventListener("click", e => { e.stopPropagation(); copyNow(); });
  box.append(rows, copyBtn);
  wrap.append(box);
}
// the numbers as one line of text → the clipboard (a failing clipboard is not an error: the line stays in `data-line` for a test, and on the panel)
function copyNow() {
  const line = netLine(readNetStats(performance.now(), net.ping));
  try { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(line).catch(() => { /* no clipboard */ }); } catch (e) { /* no clipboard */ }
  if (box) box.dataset.copied = line;
  copiedAt = performance.now();
  readAt = -1e9;
}
const f = v => String(v);
/** the values of the rows, in the order of KEYS */
function values(n) {
  return [n.ping === null ? "-" : L().pingMs(n.ping), `${n.jitter} (↑${n.maxGap})`, f(n.snapsPerSec), f(n.fps), `${n.stepsPerFrame} (↑${n.maxSteps})`,
    `${n.err} / ${n.maxErr} / ${n.jumps}`, n.queue < 0 ? "-" : `${n.queue} / ${n.starved1s}${n.qtarget < 0 ? "" : ` → ${n.qtarget}`}`, `${n.buffer} / ${n.delay} (${n.view})`, `${n.pick} ✗${n.pickUndone} / ${n.hug} ✗${n.hugUndone}`];
}
// every frame of an online level: shows the panel when it is on, refreshes its numbers every P().refresh seconds
export function updateNetPanel(nowMs) {
  if (!net.netdebug) { if (box) hideNetPanel(); return; }
  if (!box) build();
  if (nowMs - readAt < P().refresh * 1000) return;
  readAt = nowMs;
  const n = readNetStats(nowMs, net.ping), v = values(n), names = L().netRows;
  const text = KEYS.map((k, i) => `${names[k]}: ${v[i]}`).join("\n");
  if (rows) rows.textContent = text;
  if (rows) rows.style.whiteSpace = "pre-wrap";
  if (copyBtn) copyBtn.textContent = nowMs - copiedAt < P().copiedFor * 1000 ? L().netCopied : L().netCopy;
  if (box) box.dataset.line = netLine(n);
}
export function hideNetPanel() { if (box) { box.remove(); box = null; rows = null; copyBtn = null; } readAt = -1e9; }
