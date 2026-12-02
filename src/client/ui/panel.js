// SPEC-075: what the panel screens share — Settings and the grown-ups screen (ui/settings.js, ui/grownups-screen.js; the screens of SPEC-076 / 077 are drawn the same way): the numbers (LOOK.PANEL: a computer's UI px, a phone's CSS px),
// a box (a rounded field with an outline, → its inner box), a heading, and the title row — the ◀ button that goes back, a picture and the title in the middle, a small text at the right. Buttons are btnlayout.js's, the card is menu.js's. Client module.
import { goBack } from "../flow.js";
import { LOOK } from "../look.js";
import { PHONE } from "../screen.js";
import { drawArtFit } from "./artdraw.js";
import { btnWide, fitButton } from "./btnlayout.js";
import { fillStroke, rr } from "./draw.js";
import { minPx, px as c } from "./layout.js";
import { ringHides } from "./ring.js";
import { fitLine, lineAt } from "./text.js";

export const M = () => LOOK.MENU_LOOK;
/** a number of a table with a `phone` part (SETTINGS_LOOK, PANEL): the phone's (CSS px) or the computer's (UI px) */
export const pick = (T, key) => c(PHONE && key in T.phone ? T.phone[key] : T[key]);
export const num = key => pick(LOOK.PANEL, key);
/** the height of a line of the heading's size, and of the small lines' */
export const headH = () => num("head") * num("headK");
export const lineH = () => num("line") * num("headK");
export const minMain = () => (PHONE ? minPx("main") : num("minDesk"));
export const minHint = () => (PHONE ? minPx("hint") : num("minHintDesk"));

/** a box of the screen: a rounded field with an outline → its inner box (the buttons and texts are laid out in it) */
export function box(r, bg) {
  rr(r.x, r.y, r.w, r.h, num("r")); fillStroke(bg, num("outline"), M().ink);
  const p = num("pad");
  return { x: r.x + p, y: r.y + p, w: r.w - 2 * p, h: r.h - 2 * p };
}
/** a heading (or a title): a fitted dark line of its own colour, left-aligned at x (o: id, text, x, cy, w, color, size) */
export const heading = ({ id, text, x, cy, w, color, size }) => lineAt(id, fitLine(text, size, minMain(), w), x, cy, color, { align: "left", plain: true });

/**
 * The title row of a card (menuFrame's box f): the ◀ button that goes back, a picture and the title in the middle, a small text at the right (o: s — the screen's ring state, prefix — its button and line ids, back, icon, title,
 * right — the small text, or none)
 */
export function drawTitle(f, o) {
  const w = Math.min(btnWide(num("backW"), o.back, "normal", f.B), (f.X1 - f.X0) / 3), mid = (f.X0 + f.X1) / 2, cy = f.Y0 + f.B / 2;
  fitButton(f.X0, f.Y0, w, f.B, o.back, M().back, ringHides(o.s, goBack), "normal").id = o.prefix + "back";
  const free = f.X1 - f.X0 - 2 * (w + f.g), icon = num("iconTitle"), sp = num("sp"), t = fitLine(o.title, num("title"), minMain(), free - icon - sp), tw = icon + sp + t.w, x0 = mid - tw / 2;
  drawArtFit(o.icon, x0 + icon / 2, cy, icon);
  lineAt(o.prefix + "title", t, x0 + icon + sp, cy, M().ink, { align: "left", plain: true });
  if (o.right) lineAt(o.prefix + "version", fitLine(o.right, num("line"), minHint(), f.X1 - (x0 + tw) - sp), f.X1, cy, M().note, { align: "right", plain: true });   // (what is right of the title)
}
