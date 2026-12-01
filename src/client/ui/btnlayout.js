// SPEC-064 (Andrei, 2026-11-30: "reuse one function for all such buttons"): the ONE place that answers how wide a button must be, how a row of buttons fits a box and how a label fits a button.
// A screen says WHAT goes in a row (the labels, the colours, what each does, a preferred width); this module decides WHERE. Padding and gap are LOOK.BTN (padX on both ends of the label, gap between buttons;
// a phone: CSS px, scaled by cpx). A row that does not fit is helped in this order, and never leaves its box: 1) every label of the row shrinks together, down to the readable floor (LOOK.BTN.minDesk, on a phone
// PHONE_TEXT.main); 2) two rows; 3) a button with an icon becomes icon-only; 4) last resort — the widths are squeezed together and the labels are cut with "…". The layout is pure (`measure` can be replaced:
// tests/btnlayout.spec.js); the buttons themselves are drawn by `fitButton` / `rowButtons`, which also write what the layout audit (tests/layout-audit.spec.js) reads: b.size and b.content (where the label
// and icon really are). Text that is not a button (titles, paragraphs) is fitted by ui/text.js. Client module.
import { art, artPick, PAPER_BTN } from "../art.js";
import { LOOK } from "../look.js";
import { ctx, PHONE } from "../screen.js";
import { art9Visible, drawArt9, drawArtFit } from "./artdraw.js";
import { addButton, regButton } from "./draw.js";
import { cpx, hudFont, minPx } from "./layout.js";
import { paperUI } from "./paper.js";
import { fitLine, label, noteText, scaledW } from "./text.js";

const k = n => (PHONE ? cpx(n) : n);
/** the padding at each end of a label, UI px */
export const btnPad = () => k(LOOK.BTN.padX);
/** the gap between two buttons of a row, UI px */
const btnGap = () => k(LOOK.BTN.gap);
/** the smallest label size of a button, UI px */
export const btnMin = () => (PHONE ? minPx("main") : LOOK.BTN.minDesk);
/** the width a button needs for `text` at `size`: the label (measured with LOOK.TEXT_TEST_SCALE) and the padding at both ends */
export function btnNeed(text, size) {
  ctx.font = hudFont(size);
  return scaledW(text) + 2 * btnPad();
}
/** a label fitted into a button `w` wide: shrunk to `min` inside the padding, then cut with "…" → { text, sz, w } */
const fitLabel = (text, size, w, min = btnMin()) => fitLine(text, size, min, w - 2 * btnPad());

// a label that may go on two lines: its last word below the rest (the icon stays with the first word)
const lines2 = t => { const i = t.lastIndexOf(" "); return i < 0 ? [t] : [t.slice(0, i), t.slice(i + 1)]; };
// the texts whose width decides a button: its label (and `alt`, the other label it shows later: a toggle keeps one width), on two lines when `two` allows it
const widest = (it, two) => (two && it.two ? [...lines2(it.text), ...(it.alt ? lines2(it.alt) : [])] : [it.text, ...(it.alt ? [it.alt] : [])]);
// the widths a row of `list` takes at label size `sz`: each its need (not below its `min`), then the room left is shared toward the preferred widths (`rest` items: share what remains)
function widthsAt(list, sz, w, gap, measure, two = false) {
  const need = list.map(it => Math.max(it.min ?? 0, ...widest(it, two).map(t => measure(t, sz)))), room = w - gap * (list.length - 1) - need.reduce((a, v) => a + v, 0);
  if (room < -0.01) return null;
  const out = need.slice();
  let left = room;
  const want = list.map((it, i) => Math.max(0, (it.pref ?? 0) - need[i])), sum = want.reduce((a, v) => a + v, 0);
  if (sum > 0) { const share = Math.min(1, left / sum); list.forEach((it, i) => { out[i] += want[i] * share; }); left -= sum * share; }
  const rests = list.filter(it => it.rest).length;
  list.forEach((it, i) => { if (it.rest) out[i] += left / rests; });
  return out;
}
// places widths side by side from x (centred in the box when they do not take it all), → [{ x, w }]
function placeRow(widths, x, w, gap, align) {
  const total = widths.reduce((a, v) => a + v, 0) + gap * (widths.length - 1);
  let cx = x + (align === "center" ? (w - total) / 2 : 0);
  return widths.map(v => { const r = { x: cx, w: v }; cx += v + gap; return r; });
}
/**
 * Lay out one row of buttons in [x, x + w]: items `{ text, pref?, min?, rest?, icon?, two?, alt? }` (pref: the width it would like; min: the least; rest: shares what is left; icon: the emoji at the front of the text, for icon-only;
 * two: its label may go on two lines when one does not fit; alt: the other label the button shows at times, so that it never changes width).
 * @param {number} x @param {number} w @param {{ text: string, pref?: number, min?: number, rest?: boolean, icon?: string, two?: boolean, alt?: string }[]} items
 * @param {{ size: number, min?: number, align?: "left" | "center", oneRow?: boolean, measure?: (text: string, size: number) => number }} o
 * @returns {{ size: number, rows: { x: number, w: number, text: string, iconOnly: boolean, lines: string[] | null }[][] }} each button's place and the text it shows; `size`: the label size of all of them
 */
export function layoutRow(x, w, items, o) {
  const gap = btnGap(), min = o.min ?? btnMin(), align = o.align ?? "center", measure = o.measure ?? btnNeed;
  const make = (list, widths, boxX, boxW, iconOnly, two) => placeRow(widths, boxX, boxW, gap, align).map((p, i) => ({ ...p, text: list[i].text, iconOnly: !!iconOnly && !!list[i].iconText, lines: two && list[i].two ? lines2(list[i].text) : null }));
  const anyTwo = items.some(it => it.two);
  for (let sz = o.size; ; sz = Math.max(min, sz - 0.5)) {   // 1) as asked, then every label smaller together, down to the floor; at each size a button marked `two` may take two lines
    const widths = widthsAt(items, sz, w, gap, measure), widths2 = !widths && anyTwo && widthsAt(items, sz, w, gap, measure, true);
    if (widths) return { size: sz, rows: [make(items, widths, x, w)] };
    if (widths2) return { size: sz, rows: [make(items, widths2, x, w, false, true)] };
    if (sz <= min) break;
  }
  for (let cut = 1; cut < items.length && !o.oneRow; cut++) {   // 2) two rows (not for a row that has no room under it: `oneRow`): the first `cut` buttons above the rest (the largest label size at which both fit)
    for (let sz = o.size; sz >= min - 0.01; sz -= 0.5) {
      const a = items.slice(0, cut), b = items.slice(cut), wa = widthsAt(a, sz, w, gap, measure), wb = widthsAt(b, sz, w, gap, measure);
      if (wa && wb) return { size: sz, rows: [make(a, wa, x, w), make(b, wb, x, w)] };
    }
  }
  const shown = items.map(it => (it.icon ? { ...it, text: it.icon, iconText: true } : it));   // 3) icon-only for the buttons that have an icon
  const widths = widthsAt(shown, min, w, gap, measure);
  if (widths) return { size: min, rows: [make(shown, widths, x, w, true)] };
  const need = shown.map(it => Math.max(it.min ?? 0, measure(it.text, min))), avail = w - gap * (items.length - 1), scale = avail / need.reduce((a, v) => a + v, 0);   // 4) squeezed together, labels cut by fitLabel
  return { size: min, rows: [make(shown, need.map(v => v * scale), x, w, true)] };
}

/** a button whose label is fitted to its width (padding at both ends, shrunk to `min`, then cut): the one way a label meets a button. `textW` is the label's width with LOOK.TEXT_TEST_SCALE */
export function fitButton(x, y, w, h, text, color, act, size, min = btnMin(), lines = null) {
  if (lines) return fitLines(x, y, w, h, text, lines, color, act, size, min);
  const f = fitLabel(text, size, w, min);
  const b = addButton(x, y, w, h, f.text, color, act, f.sz);
  b.textW = f.w; b.size = f.sz; b.content = { x: x + (w - f.w) / 2, w: f.w };
  return b;
}
// a label on two lines (`lines`, from layoutRow): each fitted to the button, written one over the other at the smaller size; the button's text for the tests stays the whole label
function fitLines(x, y, w, h, text, lines, color, act, size, min) {
  const fs = lines.map(r => fitLabel(r, size, w, min)), sz = Math.min(...fs.map(f => f.sz)), lh = sz * 1.15, tw = Math.max(...fs.map(f => f.w));
  const b = addButton(x, y, w, h, "", color, act, sz);
  fs.forEach((f, i) => label(f.text, x + w / 2, y + h / 2 + (i - (fs.length - 1) / 2) * lh + 1, sz, "#fff"));
  if (PHONE) noteText("main", sz);
  b.text = text; b.textW = tw; b.size = sz; b.content = { x: x + (w - tw) / 2, w: tw };
  return b;
}
/**
 * A row of buttons: `items` are `{ text, color, act, id, pref?, min?, rest?, icon? }`; they are laid out by layoutRow in [x, x + w] and drawn at `y` (a second row, when one is needed, goes `h + gap` below;
 * with `up`, y is the bottom row's top and the other rows go above it) → the buttons' records.
 * @param {{ x: number, y: number, w: number }} box @param {any[]} items @param {{ size: number, h: number, min?: number, align?: "left" | "center", up?: boolean }} o
 */
export function rowButtons(box, items, o) {
  items = items.map(it => ({ ...it, icon: it.icon ?? /^(\p{Extended_Pictographic}\S*) /u.exec(it.text)?.[1] }));   // (the emoji in front of a label is its icon)
  const lay = layoutRow(box.x, box.w, items, o), gap = btnGap(), out = [];
  lay.rows.forEach((row, r) => {
    const y = box.y + (o.up ? r - (lay.rows.length - 1) : r) * (o.h + gap);
    row.forEach((p, i) => {
      const it = items[r ? lay.rows[0].length + i : i], b = fitButton(p.x, y, p.w, o.h, p.text, it.color, it.act, lay.size, o.min, p.lines);
      if (it.id) b.id = it.id;
      out.push(b);
    });
  });
  return out;
}
// SPEC-027: a paper button with no label, only an icon picture (icon, or its emoji fallback) on iconOnly of its height; no pictures — a button with the emoji
export function iconOnlyButton(x, y, w, h, icon, emoji, color, act, size, min, id) {
  const paper = PAPER_BTN[color], pic = artPick(icon);
  if (paperUI() && pic && paper && drawArt9(paper, x, y, w, h, Math.min(w, h) * LOOK.PAPER.btnCorner)) {
    drawArtFit(pic, x + w / 2, y + h / 2, Math.min(w, h) * LOOK.PAPER.iconOnly);
    return regButton(x, y, w, h, emoji, act, id, Math.min(w, h) * LOOK.PAPER.iconOnly);
  }
  const b = fitButton(x, y, w, h, emoji, color, act, size, min); b.id = id;
  return b;
}
// SPEC-030 AC 8 / SPEC-032 AC 6: the home screen's button — the icon at the left (btnIconGap × h from the painted button's visible left edge, at the vertical centre; hRef is the common height of the
// story / Character buttons, so the three icons of a column are one size), the label centred on the whole button: first fitted to the whole width (btnlayout's padding), then, if it runs onto the
// icon, moved right by exactly that much; smaller only when the move is not enough either. null — no pictures (the paper or the icon): the caller draws it.
// Returns the geometry for __bb.homeInfo.buttons: { id, x, y, w, h, gap, icon: { x, y, w, h }, label: { x, w, cx, size, shifted } }
export function homeButton(x, y, w, h, a, size, min) {
  const D = LOOK.MENU_LOOK.home, paper = PAPER_BTN[a.color], pic = artPick(a.icon), pad = btnPad();
  if (!paperUI() || !pic || !paper || !art(paper)) return null;
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner, vis = art9Visible(paper, x, y, w, h, corner);
  const gap = h * D.btnIconGap, ic = h * D.btnIcon, ix = vis.x + gap, clear = ix + ic + h * D.btnLabelGap;   // the label does not start left of clear
  const right = vis.x + vis.w - pad;
  let f = fitLabel(a.text, size, w, min);
  if (x + w / 2 - f.w / 2 < clear && clear + f.w > right) f = fitLine(a.text, f.sz, min, right - clear);   // the move is not enough either
  const cx = Math.max(x + w / 2, clear + f.w / 2), shifted = cx > x + w / 2;
  drawArt9(paper, x, y, w, h, corner);
  drawArtFit(pic, ix + ic / 2, y + h / 2, ic);
  label(f.text, cx, y + h / 2 + 1, f.sz, "#fff", "center");
  if (PHONE) noteText("main", f.sz);
  const b = regButton(x, y, w, h, a.emoji + a.text, a.act, a.id, ic + gap + f.w);
  b.size = f.sz; b.content = { x: ix, w: cx + f.w / 2 - ix };
  return { id: a.id, x, y, w, h, gap, vis, icon: { x: ix, y: y + h / 2 - ic / 2, w: ic, h: ic }, label: { x: cx - f.w / 2, w: f.w, cx, size: f.sz, shifted } };
}
