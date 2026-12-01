// SPEC-064 (Andrei, 2026-11-30: "reuse one function for all such buttons"): the ONE place that answers how wide a button is, how a row of buttons fits a box and how a label fits a button. Client module.
// A screen says WHAT goes in a row; this module decides WHERE (padding and gap: LOOK.BTN). Text that is not a button is fitted by ui/text.js. The audit (tests/layout-audit.spec.js) reads b.size, b.textW and b.cut.
import { art, artPick, PAPER_BTN } from "../art.js";
import { LOOK } from "../look.js";
import { ctx, PHONE } from "../screen.js";
import { art9Visible, drawArt9, drawArtFit } from "./artdraw.js";
import { addButton, regButton } from "./draw.js";
import { btnGap, cpx, hudFont, minPx, px } from "./layout.js";
import { paperUI } from "./paper.js";
import { fitLine, label, noteText, plainText, scaledW } from "./text.js";

/** the padding at each end of a label, UI px */
export const btnPad = () => px(LOOK.BTN.padX);
/** the smallest label size of a button, UI px */
export const btnMin = () => (PHONE ? minPx("main") : LOOK.BTN.minDesk);
/** the narrowest a button with only an icon gets, UI px: the touch size on a phone */
const iconMin = () => (PHONE ? cpx(LOOK.PHONE_BTN_MIN) : LOOK.BTN.minIcon);
const padOf = text => (/^\S️?$/u.test(text) ? 0 : btnPad());   // one glyph (✕ ⏭ ?) has no padding: a small square button never shrinks it
/** the width a button needs for `text` at `size`: the label (measured with LOOK.TEXT_TEST_SCALE) and the padding at both ends */
export function btnNeed(text, size) {
  ctx.font = hudFont(size);
  return scaledW(text) + 2 * padOf(text);
}
const fitLabel = (text, size, w, min = btnMin()) => fitLine(text, size, min, w - 2 * padOf(text));

// a label on two lines: its last word below the rest (the icon stays with the first word)
const lines2 = t => { const i = t.lastIndexOf(" "); return i < 0 ? [t] : [t.slice(0, i), t.slice(i + 1)]; };
// the labels whose width decides an item: its text and `alt` (the other label it shows later: a toggle keeps one width), on two lines when `two`; an item with no text (a spacer) has none
const texts = (it, two) => (!it.text ? [] : [it.text, ...(it.alt ? [it.alt] : [])].flatMap(t => (two && it.two ? lines2(t) : [t])));
// the width an item needs for its label at size `sz` (`extra`: room beside the label, for a picture)
const needOf = (it, sz, measure, two) => Math.max(it.min ?? 0, ...texts(it, two).map(t => measure(t, sz) + (it.extra ?? 0)));
const sum = list => list.reduce((a, v) => a + v, 0);
// the widths of `list` in `room` px (the box less the gaps), each item's label at size sizeOf(it): each its need, then the room left is shared toward the preferred widths, then among the `rest` items; null — not enough room
function widthsAt(list, sizeOf, room, measure, two) {
  const out = list.map(it => needOf(it, sizeOf(it), measure, two));
  let left = room - sum(out);
  if (left < -0.01) return null;
  const want = list.map((it, i) => Math.max(0, (it.pref ?? 0) - out[i])), total = sum(want), share = total > 0 ? Math.min(1, left / total) : 0;
  want.forEach((v, i) => { out[i] += v * share; });
  left -= total * share;
  const rests = list.filter(it => it.rest).length;
  return out.map((v, i) => (list[i].rest ? v + left / rests : v));
}
// places the widths side by side in [x, x + w], centred when they do not take it all → [{ x, w }]
function placeRow(widths, x, w, gap) {
  let cx = x + (w - sum(widths) - gap * (widths.length - 1)) / 2;
  return widths.map(v => { const r = { x: cx, w: v }; cx += v + gap; return r; });
}
/**
 * One row of buttons in [x, x + w]; an item is `{ text, pref?, min?, rest?, icon?, two?, alt?, bump?, extra? }` (the width it would like / the least / takes what is left; the icon kept when icon-only; its label may take two lines;
 * the other label it shows at times; its label that much bigger; room beside it for a picture; no text: a spacer). Too wide: 1) labels shrink together to `o.min`; 2) two rows (not with `oneRow`); 3) icon-only; 4) squeezed, cut.
 * @param {number} x @param {number} w @param {any[]} items @param {{ size: number, min?: number, oneRow?: boolean, measure?: (text: string, size: number) => number }} o
 * @returns {{ size: number, rows: { x: number, w: number, text: string, iconOnly: boolean, lines: string[] | null }[][] }}
 */
export function layoutRow(x, w, items, o) {
  const gap = btnGap(), min = o.min ?? btnMin(), measure = o.measure ?? btnNeed, sizes = [o.size];
  while (sizes.at(-1) > min) sizes.push(Math.max(min, sizes.at(-1) - 0.5));   // as asked, then smaller by halves down to the floor
  const sizeAt = (it, sz) => Math.max(min, sz + (it.bump ?? 0));   // (`bump` never takes a label below the floor)
  const fit = (list, sz, two) => widthsAt(list, it => sizeAt(it, sz), w - gap * (list.length - 1), measure, two);
  const row = (list, widths, two, iconOnly) => placeRow(widths, x, w, gap).map((p, i) => ({ ...p, text: list[i].text, iconOnly: !!iconOnly && !!list[i].icon, lines: two && list[i].two ? lines2(list[i].text) : null }));
  const twos = items.some(it => it.two) ? [false, true] : [false];
  for (const sz of sizes) for (const two of twos) { const ws = fit(items, sz, two); if (ws) return { size: sz, rows: [row(items, ws, two)] }; }
  for (const sz of sizes) for (let cut = 1; cut < items.length && !o.oneRow; cut++) {   // the largest size at which some cut gives two rows
    const a = items.slice(0, cut), b = items.slice(cut), wa = fit(a, sz), wb = fit(b, sz);
    if (wa && wb) return { size: sz, rows: [row(a, wa), row(b, wb)] };
  }
  const shown = items.map(it => (it.icon ? { ...it, text: it.icon, alt: undefined, two: false, min: Math.max(it.min ?? 0, iconMin()) } : it)), ws = fit(shown, min);
  if (ws) return { size: min, rows: [row(shown, ws, false, true)] };
  const need = shown.map(it => needOf(it, sizeAt(it, min), measure)), scale = (w - gap * (items.length - 1)) / sum(need);
  return { size: min, rows: [row(shown, need.map(v => v * scale), false, true)] };
}

/** a button whose label is fitted to its width (padding at both ends, shrunk to `min`, then cut): the one way a label meets a button. b.textW: the label's width (LOOK.TEXT_TEST_SCALE); b.cut: it was cut with "…" */
export function fitButton(x, y, w, h, text, color, act, size, min = btnMin()) {
  const f = fitLabel(text, size, w, min), b = addButton(x, y, w, h, f.text, color, act, f.sz);
  b.textW = f.w; b.size = f.sz; b.cut = f.text !== text;
  return b;
}
// a label on two lines (p: its place from layoutRow): each fitted to the button, written one over the other at the smaller size; the button's text for the tests stays the whole label
function fitLines(p, y, it, size, o) {
  const fs = p.lines.map(r => fitLabel(r, size, p.w, o.min)), sz = Math.min(...fs.map(f => f.sz)), lh = sz * 1.15, b = addButton(p.x, y, p.w, o.h, "", it.color, it.act, sz);
  fs.forEach((f, i) => label(f.text, p.x + p.w / 2, y + o.h / 2 + (i - (fs.length - 1) / 2) * lh + 1, sz, "#fff"));
  if (PHONE) noteText("main", sz);
  b.text = p.text; b.textW = Math.max(...fs.map(f => f.w)); b.size = sz; b.cut = fs.some((f, i) => f.text !== p.lines[i]); b.lines = fs.length;
  return b;
}
export const iconOf = text => /^(\p{Extended_Pictographic}\S*) /u.exec(text ?? "")?.[1];   // the emoji in front of a label is its icon
/**
 * A row of buttons: items `{ text, color, act, id, main?, …layoutRow's }` laid out by layoutRow in [box.x, box.x + box.w] and drawn at `box.y` (a second row goes `h + gap` below; with `up`, box.y is the bottom row's
 * top and the other rows go above it). The emoji in front of a label is its icon. → the buttons' records (a spacer draws nothing)
 * @param {{ x: number, y: number, w: number }} box @param {any[]} items @param {{ size: number, h: number, min?: number, oneRow?: boolean, up?: boolean }} o
 */
export function rowButtons(box, items, o) {
  items = items.map(it => ({ ...it, icon: it.icon ?? iconOf(it.text) }));
  const lay = layoutRow(box.x, box.w, items, o), gap = btnGap(), out = [];
  lay.rows.forEach((row, r) => row.forEach((p, i) => {
    const it = items[r ? lay.rows[0].length + i : i], y = box.y + (o.up ? r - (lay.rows.length - 1) : r) * (o.h + gap), size = Math.max(o.min ?? btnMin(), lay.size + (it.bump ?? 0));
    if (!it.text) return;
    const b = p.lines ? fitLines(p, y, it, size, o) : fitButton(p.x, y, p.w, o.h, p.text, it.color, it.act, size, o.min);
    out.push(Object.assign(b, { id: it.id, main: it.main }));
  }));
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
const picGap = () => px(4);   // the space between a picture and its label
const tabPic = h => h * 0.82;   // the picture of a tab of height h
/** the room a tab's picture takes beside its label: the `extra` of its layoutRow item (iconTab draws the same) */
export const tabExtra = h => tabPic(h) + picGap();
/**
 * An icon picture (size ic; with icMin it gives way first, down to icMin, when the label needs the room) with the label on its right, the pair centred in the box r with btnPad at both ends; ink: a plain dark label
 * (else the white outlined one of a coloured button) → { f: the fitted label, tw: the pair's width }
 * @param {{ x: number, y: number, w: number, h: number }} r @param {{ icon: string, ic: number, icMin?: number, text: string, size: number, min: number, ink?: string }} o
 */
export function iconGroup(r, { icon, ic, icMin = ic, text, size, min, ink }) {
  const sp = picGap(), room = r.w - 2 * btnPad() - sp;
  const f = fitLine(text, size, min, room - icMin), d = Math.max(icMin, Math.min(ic, room - f.w)), tw = d + sp + f.w, x0 = r.x + (r.w - tw) / 2;
  drawArtFit(icon, x0 + d / 2, r.y + r.h / 2, d);
  (ink ? plainText : label)(f.text, x0 + d + sp, r.y + r.h / 2 + 1, f.sz, ink ?? "#fff", "left");
  if (PHONE) noteText("main", f.sz);
  return { f, tw };
}
// SPEC-020: a paper tab with its picture left of the label (`a`: { icon, text, full (for the tests), color, act, id }); no pictures — the plain button with `full`
export function iconTab(x, y, w, h, a, size, min = btnMin()) {
  const paper = PAPER_BTN[a.color], pic = artPick(a.icon);   // SPEC-027: the new picture or the old one (ART_FALLBACK)
  if (!paperUI() || !paper || !pic || !art(paper)) { fitButton(x, y, w, h, a.full, a.color, a.act, size, min).id = a.id; return; }
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner;
  drawArt9(paper, x, y, w, h, corner);
  const { f, tw } = iconGroup({ x, y, w, h }, { icon: pic, ic: tabPic(h), text: a.text, size, min });
  Object.assign(regButton(x, y, w, h, a.full, a.act, a.id, tw), { size: f.sz, cut: f.text !== a.text, vis: art9Visible(paper, x, y, w, h, corner) });
}
// SPEC-030 AC 8 / SPEC-032 AC 6: the home screen's button — the icon at the left (btnIconGap × h from the painted button's visible left edge, so the icons of a column are one size), the label centred on the whole
// button: fitted to the whole width, then, if it runs onto the icon, moved right by exactly that much; smaller only when the move is not enough either. Without pictures a plain button.
// Returns the geometry for __bb.homeInfo.buttons: { id, x, y, w, h, gap, icon: { x, y, w, h }, label: { x, w, cx, size, shifted } }, or null for the plain one
export function homeButton(x, y, w, h, a, size, min = btnMin()) {
  const D = LOOK.MENU_LOOK.home, paper = PAPER_BTN[a.color], pic = artPick(a.icon), pad = btnPad();
  if (!paperUI() || !pic || !paper || !art(paper)) { fitButton(x, y, w, h, a.emoji + a.text, a.color, a.act, size, min).id = a.id; return null; }
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner, vis = art9Visible(paper, x, y, w, h, corner);
  const gap = h * D.btnIconGap, ic = h * D.btnIcon, ix = vis.x + gap, clear = ix + ic + h * D.btnLabelGap, right = vis.x + vis.w - pad;   // the label does not start left of clear
  let f = fitLabel(a.text, size, w, min);
  if (x + w / 2 - f.w / 2 < clear && clear + f.w > right) f = fitLine(a.text, f.sz, min, right - clear);   // the move is not enough either
  const cx = Math.max(x + w / 2, clear + f.w / 2);
  drawArt9(paper, x, y, w, h, corner);
  drawArtFit(pic, ix + ic / 2, y + h / 2, ic);
  label(f.text, cx, y + h / 2 + 1, f.sz, "#fff", "center");
  if (PHONE) noteText("main", f.sz);
  Object.assign(regButton(x, y, w, h, a.emoji + a.text, a.act, a.id, ic + gap + f.w), { size: f.sz, cut: f.text !== a.text, vis });
  return { id: a.id, x, y, w, h, gap, vis, icon: { x: ix, y: y + h / 2 - ic / 2, w: ic, h: ic }, label: { x: cx - f.w / 2, w: f.w, cx, size: f.sz, shifted: cx > x + w / 2 } };
}
