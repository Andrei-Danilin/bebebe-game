// SPEC-013 / SPEC-075: the keyboard and gamepad ring of a canvas screen — the arrows and the D-pad move a ring through the screen's buttons in reading order, Enter / A press the ringed one (or the screen's `main`
// button while no ring is shown). The state is the screen's own `{ focus, ring }` (ui.online, ui.settings); the list is its buttons (those whose id starts with the screen's prefix). Client module.
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { ui } from "../state.js";
import { rr } from "./draw.js";
import { px as c } from "./layout.js";

/** the buttons of the screen: the ones drawn this frame whose id starts with `prefix` */
export const ringList = prefix => ui.buttons.filter(b => typeof b.id === "string" && b.id.startsWith(prefix));
/** the ring starts on the screen's main button (else the first); then it moves by d through the list
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list @param {number} d */
export function ringMove(s, list, d) {
  if (!list.length) return;
  let at = s.focus;
  if (at === null) { at = list.findIndex(b => b.main); if (at < 0) at = 0; if (!s.ring) { s.ring = true; s.focus = at; return; } }
  s.focus = (at + d + list.length) % list.length;
  s.ring = true;
}
/** the button Enter / A press: the ringed one, else the main one (none: the screen has no main button)
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list */
export function ringTarget(s, list) {
  if (!list.length) return undefined;
  return s.ring && s.focus !== null ? list[Math.min(list.length - 1, s.focus)] : list.find(q => q.main);
}
/** the ring drawn round the ringed button (LOOK.ONLINE_UI: focus colour, width, roundness)
 * @param {{ focus: number | null, ring: boolean }} s @param {any[]} list */
export function ringDraw(s, list) {
  if (!s.ring || s.focus === null) return;
  const b = list[Math.max(0, Math.min(list.length - 1, s.focus))];
  if (!b) return;
  const O = LOOK.ONLINE_UI, w = c(O.focusW);
  ctx.save(); ctx.lineWidth = w; ctx.strokeStyle = O.focus; rr(b.x - w, b.y - w, b.w + 2 * w, b.h + 2 * w, Math.min(b.w, b.h) * O.focusR); ctx.stroke(); ctx.restore();
}
