// SPEC-013 / SPEC-075: the keyboard and gamepad ring of a canvas screen — the arrows and the D-pad move a ring through the screen's buttons in reading order, Enter / A press the ringed one (or the screen's `main`
// button while no ring is shown). The state is the screen's own `{ focus, ring }` (ui.online, ui.settings); the list is its buttons (those whose id starts with the screen's prefix). Client module.
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { ui } from "../state.js";
import { rr } from "./draw.js";
import { px as c } from "./layout.js";

/** the buttons of the screen: the ones drawn this frame whose id starts with `prefix` */
export const ringList = prefix => ui.buttons.filter(b => typeof b.id === "string" && b.id.startsWith(prefix));
/** a button's act that hides the ring first: a tap shows no ring (a key press puts it back: ringPress)
 * @param {{ ring: boolean }} s @param {() => void} fn */
export const ringHides = (s, fn) => () => { s.ring = false; fn(); };
/** the ring starts on the screen's main button (else the first); then it moves by d through the list
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list @param {number} d */
function ringMove(s, list, d) {
  if (!list.length) return;
  let at = s.focus;
  if (at === null) { at = list.findIndex(b => b.main); if (at < 0) at = 0; if (!s.ring) { s.ring = true; s.focus = at; return; } }
  s.focus = (at + d + list.length) % list.length;
  s.ring = true;
}
/** the button Enter / A press: the ringed one, else the main one (none: the screen has no main button)
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list */
function ringTarget(s, list) {
  if (!list.length) return undefined;
  return s.ring && s.focus !== null ? list[Math.min(list.length - 1, s.focus)] : list.find(q => q.main);
}
/** Enter / Space / A on a screen whose buttons have the ids `prefix…`: the ringed (or main) button is pressed and the ring stays where it was (the tap that a press is hid it), so a keyboard player goes on to the
 * next choice — unless the press reset the ring (a new screen) → whether a button was pressed
 * @param {{ focus: number | null, ring: boolean }} s @param {string} prefix */
function ringPress(s, prefix) {
  const b = ringTarget(s, ringList(prefix));
  if (!b) return false;
  const { focus, ring } = s;
  b.act();
  if (s.focus === focus) s.ring = ring;   // (an act that moved the ring — another step is another screen — has put it where it wants it: not put back)
  return true;
}
/** the keys that press: Enter, the numeric keypad's Enter and Space — one set for every screen */
export const OK = Object.freeze(["Enter", "NumpadEnter", "Space"]);
/** a key on such a screen: the arrows move the ring, Enter / Space press → whether a button was pressed
 * @param {string} code @param {{ focus: number | null, ring: boolean }} s @param {string} prefix */
export function ringKey(code, s, prefix) {
  if (code === "ArrowRight" || code === "ArrowDown") ringMove(s, ringList(prefix), 1);
  else if (code === "ArrowLeft" || code === "ArrowUp") ringMove(s, ringList(prefix), -1);
  else if (OK.includes(code)) return ringPress(s, prefix);
  return false;
}
/** a gamepad button on such a screen: the D-pad moves the ring, A / Start press, B does `back` → whether a button was pressed
 * @param {number} b @param {{ focus: number | null, ring: boolean }} s @param {string} prefix @param {() => void} back */
export function ringPad(b, s, prefix, back) {
  if (b === 15 || b === 13) ringMove(s, ringList(prefix), 1);
  else if (b === 14 || b === 12) ringMove(s, ringList(prefix), -1);
  else if (b === 0 || b === 9) return ringPress(s, prefix);
  else if (b === 1) back();
  return false;
}
/** the ring drawn round the ringed button (LOOK.RING_LOOK: colour, width, roundness)
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list */
export function ringDraw(s, list) {
  if (!s.ring || s.focus === null) return;
  const b = list[Math.max(0, Math.min(list.length - 1, s.focus))];
  if (!b) return;
  const R = LOOK.RING_LOOK, w = c(R.w);
  ctx.save(); ctx.lineWidth = w; ctx.strokeStyle = R.color; rr(b.x - w, b.y - w, b.w + 2 * w, b.h + 2 * w, Math.min(b.w, b.h) * R.r); ctx.stroke(); ctx.restore();
}
