// SPEC-064 (Andrei, 2026-11-30: "reuse one function for all such buttons"): the ONE place that answers how wide a button is, how a row of buttons fits a box and how a label meets a button. Client module.
// SPEC-074 (Andrei, 2026-12-01: "one text size on all buttons, not one that depends on the length of the text"; "two-line labels almost always break the look: rewrite the text instead"): every button has a ROLE
// (LOOK.BTN.text: main, normal, small, homePlay, homeSub) and its label is drawn at the role's size, on one line, never shrunk or cut by the button. A screen says WHAT goes in a row and in which role; this module
// decides WHERE (padding and gap: LOOK.BTN). A row that does not fit gets the room that is free, then two rows, then icons alone; a screen that still does not fit steps EVERY role down together (layoutPass,
// LOOK.BTN.step at a time, never below the readable floor) and says so (layoutShrunk): the layout audit (tests/layout-audit.spec.js) fails on that, so a text that does not fit is rewritten shorter. Text that is not a
// button is fitted by ui/text.js. The audit reads b.role, b.size, b.textW (what is painted inside the button: the label with its outline, and its picture) and b.vis.
import { art, artPick, PAPER_BTN } from "../art.js";
import { LOOK } from "../look.js";
import { PHONE, UH, UW } from "../screen.js";
import { lang } from "../../i18n.js";
import { art9Visible, drawArt9, drawArtFit } from "./artdraw.js";
import { addButton, regButton } from "./draw.js";
import { btnGap, cpx, minPx, px } from "./layout.js";
import { paperUI } from "./paper.js";
import { label, labelInk, labelStroke, noteText, plainText, priceLabel } from "./text.js";

/** the padding at each end of a label, UI px */
const btnPad = () => px(LOOK.BTN.padX);
/** the smallest label size of a button, UI px: the readable floor (the safety net never goes below it) */
export const btnMin = () => (PHONE ? minPx("main") : LOOK.BTN.minDesk);
/** the narrowest a button with only an icon gets, UI px: the touch size on a phone */
const iconMin = () => (PHONE ? cpx(LOOK.PHONE_BTN_MIN) : LOOK.BTN.minIcon);
const padOf = text => (/^\S️?$/u.test(text) ? 0 : btnPad());   // one glyph (✕ ⏭ ?) has no padding: a small square button needs only itself

// ---------- the roles and the safety net (SPEC-074) ----------
const stepPx = () => px(LOOK.BTN.step);   // how far the safety net takes every role down at a time: 0.5 in the platform's own unit (CSS px on a phone)
let steps = 0, fits = true, shrunk = null, naming = null;   // the screen's step-down now, whether this pass fit, what the last pass ended with, the list the pass at the role sizes is filling (only a search's own pass at 0 names: null otherwise)
const memo = new Map();   // screen, size and language → { steps, culprits } the last time: the next frame starts there (SPEC-074 review: a search every frame cost 15 passes)
const rolePx = role => {
  const v = LOOK.BTN.text[role];
  if (!v) throw new Error(`no button role "${role}" (LOOK.BTN.text)`);
  return PHONE ? cpx(v.phone) : v.desk;
};
/** the label size of a button role, UI px: LOOK.BTN.text (phone: CSS px, desktop: UI px), less the screen's safety-net steps, never below the readable floor (a role that is lower already keeps its own value) */
export const roleSize = (role, stepped = steps) => Math.min(rolePx(role), Math.max(btnMin(), rolePx(role) - stepped * stepPx()));
/** something did not fit at the role sizes: `have` px for `need` px of it (a row of buttons, a label in its button); `text`, when it is one label, names it (the pass at the role sizes keeps the list: layoutShrunk().culprits) */
export const noteMisfit = (have, need, text = "") => { fits = false; if (text && naming) naming.push({ text, over: need - have }); };
const maxSteps = () => Math.ceil((Math.max(...Object.keys(LOOK.BTN.text).map(rolePx)) - btnMin()) / stepPx());
/**
 * Draws a screen with `draw()` and, when something did not fit at the role sizes, again with every role stepped down together (LOOK.BTN.step a step) until it fits or every role is at the floor: a bisection over
 * the steps for the fewest that fit. The result is remembered for the screen (mode, size, language): the next frame draws at the remembered steps and at one fewer (that one must not fit), two passes; a
 * remembered 0 is one pass; the search runs again only when that no longer holds. `repeat` false: one pass (the game screen). The result is layoutShrunk(): { screen, steps, culprits } or null.
 * @param {() => void} draw @param {string} screen @param {boolean} repeat
 */
export function layoutPass(draw, screen, repeat) {
  const top = repeat ? maxSteps() : 0, key = `${screen}|${UW}|${UH}|${lang}`, known = repeat ? memo.get(key) : null;
  const p = { last: -1, fits: n => { steps = p.last = n; fits = true; draw(); return fits; } };   // a pass at n steps: did it fit?
  const now = known && holds(p, known.steps, top) ? known : search(p, top);
  if (repeat && now !== known) { if (memo.size > 64) memo.clear(); memo.set(key, now); }
  shrunk = now.steps ? { screen, steps: now.steps, culprits: [...now.culprits] } : null;   // (a copy: what is remembered stays as the search made it)
}
// the remembered steps still hold: the pass one below them does not fit and theirs does (at the floor nothing fits better); none remembered: 0 fits. The last pass drawn is the one at `n`
const holds = (p, n, top) => (n ? !p.fits(n - 1) && (p.fits(n) || n === top) : p.fits(0));
// the fewest steps that fit, by bisection over [0, top] (the screen at the floor is the answer when nothing fits); the pass at the role sizes names what did not fit
function search(p, top) {
  const named = [];   // named afresh every search: a text that changed is not reported under its old name
  naming = named;
  const ok = p.fits(0);
  naming = null;
  if (ok) return { steps: 0, culprits: [] };
  let lo = 0, hi = top;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (p.fits(mid)) hi = mid; else lo = mid; }
  if (p.last !== hi) p.fits(hi);
  return { steps: hi, culprits: named };
}
/** the last screen drawn: { screen, steps, culprits: [{ text, over }] (what did not fit at the role sizes, px too wide) } when it had to step every role down, else null */
export const layoutShrunk = () => shrunk;

// ---------- a button's width ----------
// SPEC-074: the paper pictures have a transparent margin; the label's padding is measured from the paper you SEE (art9Visible), so a button of height h also pays for the margin: both sides together, UI px,
// of the widest paper picture (a layout does not know the colour yet; the difference between them is under a px). No paper on the game screen
const PAPERS = [...new Set(Object.values(PAPER_BTN))];
let gapPerH = 0;   // both side margins of the widest paper picture per unit of button height; kept once every paper picture is loaded
export function paperGap(h) {
  if (!paperUI()) return 0;
  const loaded = PAPERS.filter(n => art(n)), perH = gapPerH || Math.max(0, ...loaded.map(n => 4 - art9Visible(n, 0, 0, 4, 1, LOOK.PAPER.btnCorner).w));   // (until all are there: the widest of those that are, worked out each time; a picture that never loads does not make it 0)
  if (!gapPerH && loaded.length === PAPERS.length) gapPerH = perH;
  return perH * h;
}
/** the room from a button's edge to the label's ink at each end: padX from the painted paper and the paper's margin (a single glyph has none: a small square button never shrinks it; `paper` false: a plain
 * button, whose edge is its rectangle; a layout that does not know the colour counts the paper) */
const edgeOf = (text, h, paper = true) => (padOf(text) ? padOf(text) + (paper ? paperGap(h) / 2 : 0) : 0);
const FIT_SLACK = 0.01;   // px: a button made exactly as wide as btnNeed says must not be called too narrow for the rounding of the two sums
const isPaper = color => !!PAPER_BTN[color];
/** the width a button of height h needs for `text` at `size`: the label as painted (labelInk: text and outline) and the room at both ends */
const btnNeed = (text, size, h) => labelInk(text, size) + 2 * edgeOf(text, h);
/** a button of height h that is `w` wide, or as wide as its label needs at `role` (× k: a margin for wider fonts) when that is more: a row with free room hands it out (SPEC-074) */
export const btnWide = (w, text, role, h, k = 1) => Math.max(w, btnNeed(text, roleSize(role), h) * k);
/** the width a label of `role` may take in a button w × h of `color` (what fitButton leaves it): for a text that picks its wording before the button is made (priceLabel) */
const btnRoom = (w, h, color, role) => w - 2 * edgeOf("xx", h, isPaper(color)) - labelStroke(roleSize(role));
/** a button (in the box { x, y, w, h }) with the price wording that fits: "Get for 🪙 N", shortened to "Get 🪙 N" / "🪙 N" when the room (what fitButton leaves a `normal` label) is short; `prefix`: "🔒 " / "✔ " in front (SPEC-033) */
export function priceButton({ x, y, w, h }, price, color, act, prefix = "") {
  return fitButton(x, y, w, h, priceLabel(price, btnRoom(w, h, color, "normal"), roleSize("normal"), prefix), color, act, "normal");
}

// ---------- a row of buttons ----------
// the labels whose width decides an item: its text and `alt` (the other label it shows later: a toggle keeps one width); an item with no text (a spacer) has none
const texts = it => (!it.text ? [] : [it.text, ...(it.alt ? [it.alt] : [])]);
// the width an item needs for its label at size `sz` (`extra`: room beside the label, for a picture)
const needOf = (it, sz, measure) => Math.max(it.min ?? 0, ...texts(it).map(t => measure(t, sz) + (it.extra ?? 0)));
const sum = list => list.reduce((a, v) => a + v, 0);
// the widths of `list` in `room` px (the box less the gaps), each item's label at size sizeOf(it): each its need, then the room left is shared toward the preferred widths, then among the `rest` items; null — not enough room
function widthsAt(list, sizeOf, room, measure) {
  const out = list.map(it => needOf(it, sizeOf(it), measure));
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
 * One row of buttons in [x, x + w]; an item is `{ text, role?, pref?, min?, rest?, icon?, alt?, extra? }` (its label's role, else o.role; the width it would like / the least / takes what is left; the icon kept when
 * icon-only; the other label it shows at times; room beside it for a picture; no text: a spacer). Labels are at their role's size, never smaller. Too wide: 1) the room that is free goes to the buttons (pref, rest);
 * 2) two rows (not with `oneRow`); 3) icon-only; 4) squeezed into the box (noteMisfit: the screen steps every role down). Never outside the box.
 * @param {number} x @param {number} w @param {any[]} items @param {{ role: string, h: number, oneRow?: boolean, measure?: (text: string, size: number) => number }} o (`h`: the buttons' height: their paper's margin is part of what a label needs)
 * @returns {{ rows: { x: number, w: number, text: string, iconOnly: boolean }[][] }}
 */
export function layoutRow(x, w, items, o) {
  const gap = btnGap(), measure = o.measure ?? ((t, sz) => btnNeed(t, sz, o.h)), sizeOf = it => roleSize(it.role ?? o.role);
  const fit = list => widthsAt(list, sizeOf, w - gap * (list.length - 1), measure);
  const row = (list, widths, iconOnly) => placeRow(widths, x, w, gap).map((p, i) => ({ ...p, text: list[i].text, iconOnly: !!iconOnly && !!list[i].icon }));
  const one = fit(items);
  if (one) return { rows: [row(items, one)] };
  for (let cut = 1; cut < items.length && !o.oneRow; cut++) {
    const a = items.slice(0, cut), b = items.slice(cut), wa = fit(a), wb = fit(b);
    if (wa && wb) return { rows: [row(a, wa), row(b, wb)] };
  }
  const shown = items.map(it => (it.icon ? { ...it, text: it.icon, alt: undefined, min: Math.max(it.min ?? 0, iconMin()) } : it)), ws = fit(shown);
  if (ws) return { rows: [row(shown, ws, true)] };
  const need = shown.map(it => needOf(it, sizeOf(it), measure)), room = w - gap * (items.length - 1);
  noteMisfit(room, sum(need));   // (the labels that did not fit name themselves: fitButton, iconGroup, homeButton)
  return { rows: [row(shown, need.map(v => v * room / sum(need)), true)] };
}

/**
 * A button whose label is drawn at its role's size, on one line: the one way a label meets a button. A label wider than its button (padding at both ends from the paper you see) is not shrunk or cut: the
 * screen steps every role down (noteMisfit). b.role, b.size; b.textW: the label as painted (labelInk, LOOK.TEXT_TEST_SCALE).
 */
export function fitButton(x, y, w, h, text, color, act, role) {
  const b = Object.assign(addButton(x, y, w, h, text, color, act, roleSize(role)), { role }), need = b.textW + 2 * edgeOf(text, h, isPaper(color));
  if (need > w + FIT_SLACK) noteMisfit(w, need, text);
  return b;
}
export const iconOf = text => /^(\p{Extended_Pictographic}\S*) /u.exec(text ?? "")?.[1];   // the emoji in front of a label is its icon
/**
 * A row of buttons: items `{ text, color, act, id, role?, …layoutRow's }` laid out by layoutRow in [box.x, box.x + box.w] and drawn at `box.y` (a second row goes `h + gap` below; with `up`, box.y is the bottom row's
 * top and the other rows go above it). The emoji in front of a label is its icon. → the buttons' records (a spacer draws nothing)
 * @param {{ x: number, y: number, w: number }} box @param {any[]} items @param {{ role: string, h: number, oneRow?: boolean, up?: boolean }} o
 */
export function rowButtons(box, items, o) {
  items = items.map(it => ({ ...it, role: it.role ?? o.role, icon: it.icon ?? iconOf(it.text) }));
  const lay = layoutRow(box.x, box.w, items, o), gap = btnGap(), out = [];
  lay.rows.forEach((row, r) => row.forEach((p, i) => {
    const it = items[r ? lay.rows[0].length + i : i], y = box.y + (o.up ? r - (lay.rows.length - 1) : r) * (o.h + gap);
    if (!it.text) return;
    out.push(Object.assign(fitButton(p.x, y, p.w, o.h, p.text, it.color, it.act, it.role), { id: it.id, main: it.main, on: it.on }));   // (on: a chip that is chosen — SPEC-075)
  }));
  return out;
}
// SPEC-027: a paper button with no label, only an icon picture (icon, or its emoji fallback) on iconOnly of its height; no pictures — a button with the emoji
export function iconOnlyButton(x, y, w, h, icon, emoji, color, act, role, id) {
  const paper = PAPER_BTN[color], pic = artPick(icon);
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner;
  if (paperUI() && pic && paper && drawArt9(paper, x, y, w, h, corner)) {
    drawArtFit(pic, x + w / 2, y + h / 2, Math.min(w, h) * LOOK.PAPER.iconOnly);
    return Object.assign(regButton(x, y, w, h, emoji, act, id, Math.min(w, h) * LOOK.PAPER.iconOnly), { role, paper: true, vis: art9Visible(paper, x, y, w, h, corner) });
  }
  const b = fitButton(x, y, w, h, emoji, color, act, role); b.id = id;
  return b;
}
const picGap = () => px(4);   // the space between a picture and its label
const tabPic = h => h * 0.82, tabPicMin = h => h * 0.4;   // the picture of a tab of height h, and the least it gives way to (SPEC-074: the label keeps its role size, the picture is what gives)
/** the room a tab's picture needs beside its label: the `extra` of its layoutRow item (iconTab draws the picture at least that big); `tabWanted`: what it would like, the item's `pref` less the label */
const tabExtra = h => tabPicMin(h) + picGap(), tabWanted = h => tabPic(h) + picGap();
/**
 * A row of icon tabs (SPEC-089: the tabs of the Character screen and the Album and Secrets buttons of Progress): items `{ text, full, art, icon?, color, act, id, …layoutRow's }` — `art`: the picture, `icon`: the emoji
 * a tab shows alone when the words do not fit (the chosen one has none); laid out by layoutRow, a second row goes `h + gap` below. Each takes the room its label and picture need (tabExtra), toward tabWanted.
 * @param {{ x: number, y: number, w: number }} box @param {any[]} items @param {{ role: string, h: number, oneRow?: boolean }} o
 */
export function iconTabRow(box, items, o) {
  items = items.map(it => ({ extra: tabExtra(o.h), pref: btnWide(0, it.text, o.role, o.h) + tabWanted(o.h), min: o.h, ...it }));
  const lay = layoutRow(box.x, box.w, items, o), gap = btnGap();
  lay.rows.forEach((row, r) => row.forEach((p, i) => {
    const it = items[r ? lay.rows[0].length + i : i], y = box.y + r * (o.h + gap);
    if (p.iconOnly) iconOnlyButton(p.x, y, p.w, o.h, it.art, p.text, it.color, it.act, o.role, it.id);
    else iconTab(p.x, y, p.w, o.h, { icon: it.art, text: it.text, full: it.full, color: it.color, act: it.act, id: it.id }, o.role);
  }));
}
/**
 * An icon picture (size ic; with icMin it gives way first, down to icMin, when the label needs the room) with the label of `role` on its right, the pair centred in the box r with btnPad at both ends (a paper
 * button: r is its visible box; the label counts with its outline, SPEC-074); ink: a plain dark label (else the white outlined one of a coloured button) → { size, tw: the pair's ink width }
 * @param {{ x: number, y: number, w: number, h: number }} r @param {{ icon: string, ic: number, icMin?: number, text: string, role: string, ink?: string }} o
 */
export function iconGroup(r, { icon, ic, icMin = ic, text, role, ink }) {
  const size = roleSize(role), sp = picGap(), room = r.w - 2 * btnPad() - sp, tw0 = labelInk(text, size, !!ink), edge = ink ? 0 : labelStroke(size);   // (the outline's half at each end of the label)
  const d = Math.max(icMin, Math.min(ic, room - tw0)), tw = d + sp + tw0, x0 = r.x + (r.w - tw) / 2;
  if (icMin + tw0 > room + FIT_SLACK) noteMisfit(room, icMin + tw0, text);
  drawArtFit(icon, x0 + d / 2, r.y + r.h / 2, d);
  (ink ? plainText : label)(text, x0 + d + sp + edge / 2, r.y + r.h / 2 + 1, size, ink ?? "#fff", "left");
  if (PHONE) noteText("main", size);
  return { size, tw };
}
// SPEC-020: a paper tab with its picture left of the label (`a`: { icon, text, full (for the tests), color, act, id }); no pictures — the plain button with `full`
export function iconTab(x, y, w, h, a, role) {
  const paper = PAPER_BTN[a.color], pic = artPick(a.icon);   // SPEC-027: the new picture or the old one (ART_FALLBACK)
  if (!paperUI() || !paper || !pic || !art(paper)) { fitButton(x, y, w, h, a.full, a.color, a.act, role).id = a.id; return; }
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner;
  drawArt9(paper, x, y, w, h, corner);
  const vis = art9Visible(paper, x, y, w, h, corner), { size, tw } = iconGroup(vis, { icon: pic, ic: tabPic(h), icMin: tabPicMin(h), text: a.text, role });
  Object.assign(regButton(x, y, w, h, a.full, a.act, a.id, tw), { size, role, vis, paper: true });
}
/** the width a homeButton of height h needs for `text`: the label's need and the icon with its gaps beside it */
export const homeBtnWide = (text, role, h) => btnWide(0, text, role, h) + h * (LOOK.MENU_LOOK.home.btnIconGap + LOOK.MENU_LOOK.home.btnIcon + LOOK.MENU_LOOK.home.btnLabelGap);
// SPEC-074: the home screen's button — the icon at the left (btnIconGap × h from the painted button's visible left edge, so the icons of a column are one size), the label centred
// in the painted (visible) button with its outline and padX at both ends, or, if it runs onto the icon, moved right by exactly that much (a label that does not fit even then: noteMisfit). Without pictures a plain
// button. Returns the geometry for __bb.homeInfo.buttons: { id, x, y, w, h, gap, vis, icon: { x, y, w, h }, label: { x, w (the painted width), cx, size, shifted } }, or null for the plain one
export function homeButton(x, y, w, h, a, role) {
  const D = LOOK.MENU_LOOK.home, paper = PAPER_BTN[a.color], pic = artPick(a.icon), pad = btnPad();
  if (!paperUI() || !pic || !paper || !art(paper)) { fitButton(x, y, w, h, a.emoji + a.text, a.color, a.act, role).id = a.id; return null; }
  const corner = Math.min(w, h) * LOOK.PAPER.btnCorner, vis = art9Visible(paper, x, y, w, h, corner), size = roleSize(role), ink = labelInk(a.text, size);
  const gap = h * D.btnIconGap, ic = h * D.btnIcon, ix = vis.x + gap, clear = ix + ic + h * D.btnLabelGap, right = vis.x + vis.w - pad;   // the label does not start left of clear
  const mid = vis.x + vis.w / 2, cx = Math.max(mid, clear + ink / 2);
  if (cx + ink / 2 > right + FIT_SLACK) noteMisfit(right - clear, ink, a.text);
  drawArt9(paper, x, y, w, h, corner);
  drawArtFit(pic, ix + ic / 2, y + h / 2, ic);
  label(a.text, cx, y + h / 2 + 1, size, "#fff", "center");
  if (PHONE) noteText("main", size);
  Object.assign(regButton(x, y, w, h, a.emoji + a.text, a.act, a.id, ic + gap + ink), { size, role, vis, paper: true });
  return { id: a.id, x, y, w, h, gap, vis, icon: { x: ix, y: y + h / 2 - ic / 2, w: ic, h: ic }, label: { x: cx - ink / 2, w: ink, cx, size, shifted: cx > mid } };
}
