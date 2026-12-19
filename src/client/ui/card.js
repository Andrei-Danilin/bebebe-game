// The DOM cards over the game (SPEC-106: one builder instead of two; the keys and the pad of an open card live here too). A card is `<div id class=bb-card><div>lines… <div class=row>buttons</div></div></div>`:
// the Oops and context-loss cards, the Leave dialog, the room questions, the parents' gate, the grown-ups' sub-views and the Full game card. Keys and pad reach the open card, not the game under it (input.js). Client module.

import { LOOK } from "../look.js";

// showCard(id, lines, buttons, opts): a card (#id) with its text — a string or lines (an empty line is skipped) — and buttons [[label, act, name?]] (the `name` is `data-act`, what tests and cardCancel find).
// opts: page — a long card (`.page`); title — the first line is its title; back — the names of the buttons that are the card's way out (`data-back`: Escape, pad B and the system Back press it);
// onTap — a tap on the card itself; hl — the button the highlight starts on (0; -1: none) and focus — false: only the highlight, no DOM focus (a card opened by a key press: a focused button would take that key's own click)
export function showCard(id, lines, buttons = [], opts = {}) {
  hideCard(id);
  const o = { page: false, title: false, back: [], onTap: null, hl: 0, focus: true, ...opts };
  const el = div("bb-card" + (o.page ? " page" : "")), box = div(), texts = [].concat(lines).filter(Boolean).map(t => div("", t));
  el.id = id;
  if (o.title && texts[0]) texts[0].className = "title";
  box.append(...texts);
  if (buttons.length) box.append(div("row", "", buttons.map(b => button(b, o.back))));
  el.append(box);
  if (o.onTap) el.addEventListener("click", o.onTap);
  el.addEventListener("pointerdown", e => e.stopPropagation());
  (document.getElementById("wrap") || document.body).append(el);
  if (o.hl >= 0) setHighlight(el, o.hl, o.focus);   // keyboard / gamepad: the highlight starts on the first button
  return el;
}
function div(className = "", text = "", children = []) {
  const d = document.createElement("div");
  d.className = className; d.textContent = text; d.append(...children);
  return d;
}
function button([label, act, name], back) {
  const b = document.createElement("button");
  b.textContent = label;
  if (name) b.dataset.act = name;
  if (back.includes(name)) b.dataset.back = "1";
  b.addEventListener("click", e => { e.stopPropagation(); act(); });
  return b;
}
export function hideCard(id) { const el = document.getElementById(id); if (el) el.remove(); }

// a card is over the game (Oops, context loss, Leave, the room questions, the gate…): keys and pad buttons do not reach the game under it (input.js)
export const cardOpen = () => !!document.querySelector(".bb-card");
// Keyboard and gamepad on an open card: ←/→ (D-pad, stick) move the highlight between its buttons (it starts on the first);
// Enter / Space / pad A press the highlighted one — or the button the player focused with Tab — or the card itself (no buttons)
const cardButtons = el => [...el.querySelectorAll("button")].filter(b => !b.disabled);   // a disabled button (the gate's wait) is skipped
function highlighted(el) {
  const bs = cardButtons(el), f = bs.indexOf(document.activeElement);
  return f >= 0 ? f : Math.max(0, bs.findIndex(b => b.classList.contains("hl")));
}
// the highlight on the i-th enabled button; `focus` also puts the DOM focus there
export function setHighlight(el, i, focus = true) {
  const bs = cardButtons(el);
  bs.forEach((b, k) => b.classList.toggle("hl", k === i));
  if (focus && bs[i]) bs[i].focus({ preventScroll: true });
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
// SPEC-050 AC 8: Escape, pad B (input.js) and the system Back (back.js) on an open card press the way out of the TOP card (the last .bb-card: the one drawn over the others) — its [data-back]
// button ("No", "Later", "No, keep it") or its ✕ / OK ([data-act=close]); one place instead of a branch per card. False when the top card has neither (the Oops card has none and stays, even over a card that has).
// A card marks its way out with `opts.back` of showCard
export function cardCancel() {
  const cards = document.querySelectorAll(".bb-card"), top = cards[cards.length - 1];
  const b = /** @type {HTMLElement | null} */ (top ? top.querySelector("[data-act=close], [data-back]") : null);
  if (!b) return false;
  b.click();
  return true;
}
