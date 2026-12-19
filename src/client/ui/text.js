// SPEC-011: text drawing and fitting: label, fitText, wrapText, labelFit, noteRows, sideFit, the phone text sizes (cpx,
// minPx, fz, hudFont), the menu text helpers (pLabel, pRows, pWrap), fmtTime, fmtHearts. Client module (moved out of
// index.html in Phase C).

import { clamp } from "../../core/util.js";
import { L } from "../../i18n.js";
import { paperUI } from "./paper.js";
import { artVersion } from "../art.js";
import { LOOK } from "../look.js";
import { CSS_H, CSS_W, ctx, fitCount, OUT, PHONE, VIEW } from "../screen.js";
import { cpx, hudFont, minPx, textFont } from "./layout.js";
import { ui } from "../state.js";
import { fillT, hasArtGlyph, strokeT } from "./artdraw.js";
import { fits, syncTextMemo, textW } from "./measure.js";

export const fmtHearts = n => (Math.floor(n) || (n % 1 ? "" : "0")) + (n % 1 ? "½" : "");   // 2.5 → «2½», 0.5 → «½»
export const fmtTime = sec => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, "0")}`;

export const labelStroke = size => Math.max(3, size / 4.5);   // толщина обводки надписи label()
/** SPEC-074 AC 6: the width a label is painted over at `size`: the text (LOOK.TEXT_TEST_SCALE applies) and the outline label() draws outside it, half of labelStroke at each end (`plain`: a dark label with no outline).
 * The one measure of a button's label: the layout and the audit use it */
export function labelInk(text, size, plain = false) {
  ctx.font = hudFont(size);
  return scaledW(text) + (plain ? 0 : labelStroke(size));
}
// число на белой плашке (монетки, звёзды): тёмный текст без обводки — с обводкой цвета OUT цифры сливаются
export function plainText(text, x, y, size, color = OUT, align = "left") {
  ctx.font = hudFont(size); ctx.textAlign = /** @type {CanvasTextAlign} */ (align); ctx.textBaseline = "middle"; ctx.fillStyle = color;
  fillT(text, x, y);
  if (PHONE) noteText("drawn", size);
}
const INK = new Set(Object.values(LOOK.PAPER.ink));
// яркость цвета 0..1 (#rgb, #rrggbb, rgb()/rgba()); не разобрали — 1 (светлый: обычная обводка)
const lumCache = new Map();
function colorLum(c) {
  let v = lumCache.get(c);
  if (v !== undefined) return v;
  const s = String(c).trim();
  let rgb = null, m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) { const h = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1]; rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  else if ((m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(s))) rgb = [m[1], m[2], m[3]].map(Number);
  v = rgb ? (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255 : 1;
  lumCache.set(c, v);
  return v;
}
// the outline of a label on the context c (and whether it has one): SPEC-020: чернила на бумажном экране (LOOK.PAPER.ink) — без обводки; a dark label (таймер, ×N, имя Большого на плашке) — светлый ореол
function labelPen(c, size, color) {
  if (INK.has(color) && paperUI()) return false;
  const P = LOOK.PAPER, dark = colorLum(color) < P.darkInk;
  c.lineJoin = "round"; c.lineWidth = dark ? size * P.haloW : labelStroke(size); c.strokeStyle = dark ? P.halo : OUT;
  return true;
}
export function label(text, x, y, size, color, align = "center") {
  ctx.font = hudFont(size);
  ctx.textAlign = /** @type {CanvasTextAlign} */ (align); ctx.textBaseline = "middle";
  if (labelPen(ctx, size, color)) strokeT(text, x, y);
  ctx.fillStyle = color; fillT(text, x, y);
  if (PHONE) noteText("drawn", size);
}
// SPEC-102: a name over a head is a picture. A tag is the same text at the same size and colour on every frame of a level, and writing it (an outline and a
// fill of glyphs) was a sixth of a phone's frame: it is written once into a canvas of its own (at the layer's density: one canvas pixel = one device pixel)
// and copied, at a whole device pixel. The pictures are made again when the screen is refitted (VIEW), when a sprite arrives (an emoji of the text may now be
// a picture: label() draws it so), on leaving a level (dropTextPictures) and are never more than LOOK.TAG_PICTURES_MAX. A text with an emoji picture in it
// is drawn as before. Only stable text (a name, a fixed word) goes through here: a changing text (a timer) would make a picture per value.
// Tests that hook fillText / strokeText call dropTextPictures first (every draw is then the first).
const pictures = new Map();   // "size|colour|text" → { cv, w, h } (UI px: cv.width / VIEW, cv.height / VIEW), or null: this text is drawn by label()
let picturesFit = -1, picturesArt = -1;
export const dropTextPictures = () => pictures.clear();
function makePicture(text, size, color) {
  if (hasArtGlyph(text)) return null;
  ctx.font = hudFont(size); ctx.textBaseline = "middle";
  const m = ctx.measureText(text), pad = Math.max(labelStroke(size), size * LOOK.PAPER.haloW);   // the outline: half of pad beyond the glyphs on each side
  const w = Math.ceil(labelInk(text, size) + pad - labelStroke(size) + 2), h = Math.ceil(2 * (Math.max(m.actualBoundingBoxAscent, m.actualBoundingBoxDescent) + pad / 2 + 1));
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(w * VIEW); cv.height = Math.ceil(h * VIEW);
  const pw = cv.width / VIEW, ph = cv.height / VIEW, c = cv.getContext("2d");   // (the picture is drawn at its own size: a canvas pixel is a device pixel, never resampled)
  c.scale(VIEW, VIEW); c.font = ctx.font; c.textAlign = "center"; c.textBaseline = "middle";
  if (labelPen(c, size, color)) c.strokeText(text, pw / 2, ph / 2);
  c.fillStyle = color; c.fillText(text, pw / 2, ph / 2);
  return { cv, w: pw, h: ph };
}
/** label() of the same look, drawn from a picture made once (centred at x, y) */
export function labelPicture(text, x, y, size, color) {
  if (fitCount !== picturesFit || artVersion !== picturesArt || pictures.size >= LOOK.TAG_PICTURES_MAX) { pictures.clear(); picturesFit = fitCount; picturesArt = artVersion; }
  const key = size + "|" + color + "|" + text;
  let p = pictures.get(key);
  if (p === undefined) pictures.set(key, p = makePicture(text, size, color));
  if (!p) return label(text, x, y, size, color);
  ctx.drawImage(p.cv, Math.round((x - p.w / 2) * VIEW) / VIEW, Math.round((y - p.h / 2) * VIEW) / VIEW, p.w, p.h);
  if (PHONE) noteText("drawn", size);
}
export function fitText(text, x, y, size, maxW, align, color, weight, min = 9, scaled = false) {
  // SPEC-040 AC 9: the fit (the size and the width it ends with) is remembered per (text, size, weight, width, min) — see measure.js
  syncTextMemo();
  const key = `f|${weight}|${size}|${maxW}|${min}|${text}`;
  let m = fits.get(key);
  if (!m) {
    let sz = size + 0.5, w;
    do { sz = Math.max(min, sz - 0.5); ctx.font = textFont(weight, sz); w = textW(text); } while (w > maxW && sz > min);
    fits.set(key, m = { sz, w });
  }
  const { sz, w } = m;
  ctx.font = textFont(weight, sz);
  noteOverflow(text, w * min / sz, maxW, scaled);
  ctx.textAlign = /** @type {CanvasTextAlign} */ (align); ctx.textBaseline = "middle"; ctx.fillStyle = color;
  fillT(text, x, y);
  if (PHONE) noteText("drawn", sz);
  return sz;   // размер, которым написано
}
function noteOverflow(text, wMin, maxW, scaled) {
  const k = LOOK.TEXT_TEST_SCALE, w = wMin * k, lim = scaled ? maxW * k : maxW;
  if (w > lim + 0.5 && ui.textOverflows.length < 50) ui.textOverflows.push({ text, w: Math.round(w), maxW: Math.round(lim) });
}
// Текст в несколько строк (по словам), не больше lines строк; не влезает — мельче
export function wrapText(text, x, y, size, maxW, lines, color, weight) {
  syncTextMemo();
  const key = `w|${weight}|${size}|${maxW}|${lines}|${text}`;   // SPEC-040 AC 9: the rows and the size they end with are remembered
  let m = fits.get(key);
  if (!m) {
    m = shrinkFit(size, 9, sz => {
      ctx.font = textFont(weight, sz);
      const rows = wordRows(text, maxW, textW);
      return { rows, sz, fit: rows.length <= lines && rows.every(r => textW(r) <= maxW) };
    });
    fits.set(key, m);
  }
  const { rows, sz, fit } = m;
  ctx.font = textFont(weight, sz);
  if (!fit && sz <= 9) {   // SPEC-028: сдался на самом мелком — лишние строки или строка шире места → textOverflows (every frame: the list is the frame's)
    if (rows.length > lines) noteOverflow(text, maxW * rows.length / lines, maxW);
    for (const r of rows) noteOverflow(r, textW(r), maxW);
  }
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = color;
  const lh = sz * 1.25, y0 = y - (rows.length - 1) * lh / 2 + (lines - 1) * lh / 2;
  rows.forEach((r, i) => fillT(r, x, y0 + i * lh));
}
// Подпись с контуром, которая сжимается под ширину (не мельче 11px), а если не влезает — обрезается «…» → { sz, text, w }: что нарисовано
export function labelFit(text, x, y, size, maxW, color, align = "center", min = 11, scaled = false) {
  syncTextMemo();
  const key = `l|${size}|${maxW}|${min}|${text}`;   // SPEC-040 AC 9: the size, the cut text and the widths are remembered
  let m = fits.get(key);
  if (!m) {
    let sz = size;
    ctx.font = hudFont(sz);
    while (textW(text) > maxW && sz > min) { sz = Math.max(min, sz - 0.5); ctx.font = hudFont(sz); }
    const w0 = textW(text), cut = ellipsize(text, maxW, textW);
    fits.set(key, m = { sz, text: cut, w0, w: textW(cut) });
  }
  ctx.font = hudFont(m.sz);
  if (m.sz <= min || LOOK.TEXT_TEST_SCALE !== 1) noteOverflow(text, m.w0 * min / m.sz, maxW, scaled);   // крупнее min при ×1 — влезло
  label(m.text, x, y, m.sz, color, align);
  return { sz: m.sz, text: m.text, w: m.w };
}
// the longest start of `text` with "…" that is no wider than maxW by `width` (the text itself when it fits)
function ellipsize(text, maxW, width) {
  let chs = Array.from(text);
  while (chs.length > 1 && width(text) > maxW) { chs = chs.slice(0, -1); text = chs.join("").trimEnd() + "…"; }
  return text;
}
// the words of `text` filled into rows no wider than maxW by `width(row)` (a word wider than a row stays alone); hyphens: a hyphenated word may break after its hyphen («Мега-» / «рукавицы»; no lookbehind: Safari before iOS 16.4)
export function wordRows(text, maxW, width, hyphens = false) {
  const rows = [];
  let cur = "";
  for (const wd of text.split(" ")) (hyphens ? wd.match(/[^-]*-|[^-]+/g) ?? [""] : [wd]).forEach((part, j) => {
    const t = !cur ? part : cur + (j ? "" : " ") + part;
    if (width(t) > maxW && cur) { rows.push(cur); cur = part; } else cur = t;
  });
  rows.push(cur);
  return rows;
}
// the first size from `size` down by halves to `min` for which tryAt(sz) → { fit } fits (at `min`: whatever it gives)
export function shrinkFit(size, min, tryAt) {
  for (let sz = size; ; sz = Math.max(min, sz - 0.5)) { const r = tryAt(sz); if (r.fit || sz <= min) return r; }
}

// ---------- Телефон (SPEC-005): размеры в CSS px, крупный HUD ----------
// SPEC-031: масштаб текста истории (главы, подписи заставок, облачка, заголовок главы) от размера экрана — LOOK.STORY_TEXT_SCALE
function textScale() {
  if (!PHONE) return 1;
  const T = LOOK.STORY_TEXT_SCALE;
  return clamp(Math.min(CSS_W / T.ref[0], CSS_H / T.ref[1]), T.min, T.max);
}
export const storyPx = css => cpx(css) * textScale();                       // кегль текста истории на телефоне (CSS px → UI px × масштаб)
export const storyMin = desk => (PHONE ? cpx(LOOK.STORY_TEXT_MIN) : desk);   // его самый мелкий (компьютер — как был: desk)
export const noteText = (cat, s) => { if (!(s >= ui.textSizes[cat])) ui.textSizes[cat] = s; };
// размер текста: на компьютере как задан; на телефоне не мельче PHONE_TEXT[cat] CSS px (записывается там, где рисуется)
export function fz(size, cat) {
  if (!PHONE) return size;
  const s = Math.max(size, minPx(cat));
  noteText(cat, s);
  return s;
}
// SPEC-033: подпись цены «Взять за 🪙 N» в кнопке шириной w: не влезла даже самым мелким кеглем min (с запасом LOOK.PRICE_FIT_MARGIN на шрифты CI,
// шире наших) — «Взять 🪙 N», потом «🪙 N»; prefix — «🔒 » / «✔ » перед надписью. Общая для карточек вещей и кнопок наряда
export function priceLabel(price, w, min, prefix = "") {
  ctx.font = hudFont(min);
  const options = [L().buyFor(price), `${L().buy} 🪙 ${price}`, `🪙 ${price}`].map(t => prefix + t);
  return options.find(t => scaledW(t) * LOOK.PRICE_FIT_MARGIN <= w) || options.at(-1);
}
// название крупной надписью: слова переносятся (не больше lines строк), кегль мельче до min; меряется шрифтом label (hudFont); → { rows, sz, w, fit }
// (SPEC-033: карточка «Как играть» и заголовок победы на компьютере)
export function titleRows(text, size, min, maxW, lines) {
  return shrinkFit(size, min, sz => {
    ctx.font = hudFont(sz);
    const rows = wordRows(text, maxW, scaledW), w = Math.max(...rows.map(scaledW));
    return { rows, sz, w: Math.min(maxW, w), fit: rows.length <= lines && w <= maxW };
  });
}
// ---------- 2D — МЕНЮ (SPEC-017; телефон — SPEC-005, слой UI 420 px высотой): тексты и кнопки телефона, рамка экрана меню, дальше —
// миры, карта уровней и карточка уровня, история, гардероб, вкладки магазина, главный экран, вкладка «Гардероб», итоги, пауза ----------
// размеры в CSS px; текст не мельче PHONE_TEXT своего вида; сжимается под ширину только до этого минимума
export function pLabel(text, x, y, cat, css, color, align = "center", maxW = 1e4) {
  const min = cpx(LOOK.PHONE_TEXT[cat]), sz = labelFit(text, x, y, Math.max(cpx(css), min), maxW, color, align, min).sz;
  noteText(cat, sz);
  return sz;
}
export function pText(text, x, y, cat, css, maxW, align = "center", color = OUT, weight = 800) {
  const min = cpx(LOOK.PHONE_TEXT[cat]), sz = fitText(text, x, y, Math.max(cpx(css), min), maxW, align, color, weight, min);
  noteText(cat, sz);
  return sz;
}
// несколько строк: сначала мерка (pRows: строки, кегль, высота h, ширина w самой длинной строки), потом рисуем (pDraw)
// ширина строки при мерке: × LOOK.TEXT_TEST_SCALE (тесты изображают более широкие шрифты CI и iPhone)
export const scaledW = t => textW(t) * LOOK.TEXT_TEST_SCALE;
export function pRows(text, cat, css, maxW, lines, weight = 700) {
  const min = cpx(LOOK.PHONE_TEXT[cat]), b = shrinkFit(Math.max(cpx(css), min), min, sz => {
    ctx.font = textFont(weight, sz);
    const rows = wordRows(text, maxW, scaledW, true);
    return { rows, sz, fit: rows.length <= lines && rows.every(r => scaledW(r) <= maxW) };
  }), lh = b.sz * 1.25;
  return { rows: b.rows, sz: b.sz, lh, h: b.rows.length * lh, w: Math.max(...b.rows.map(scaledW)), cat, weight, maxW };
}
export function pDraw(b, x, y, color = OUT, align = "center") {
  ctx.font = textFont(b.weight, b.sz);
  ctx.textAlign = /** @type {CanvasTextAlign} */ (align); ctx.textBaseline = "middle"; ctx.fillStyle = color;
  b.rows.forEach((r, i) => fillT(r, x, y + b.lh / 2 + i * b.lh));
  noteText(b.cat, b.sz);
  return b.h;
}
// не больше n строк и каждая не шире b.maxW: лишнее отрезается «…» (магазин телефона, когда места не хватило)
export function clipRows(b, n) {
  ctx.font = textFont(b.weight, b.sz);
  const rows = b.rows.slice(0, Math.max(0, n)), more = b.rows.length > rows.length;
  for (let i = 0; i < rows.length; i++) rows[i] = ellipsize(more && i === rows.length - 1 ? rows[i] + "…" : rows[i], b.maxW, scaledW);
  return { ...b, rows, h: rows.length * b.lh, w: rows.length ? Math.max(...rows.map(scaledW)) : 0 };
}
// несколько строк от верхнего края y; возвращает высоту
export function pWrap(text, x, y, cat, css, maxW, lines, color = OUT, weight = 700, align = "center") {
  return pDraw(pRows(text, cat, css, maxW, lines, weight), x, y, color, align);
}
// строки текста не шире maxW (× TEXT_TEST_SCALE), не больше lines и не выше opts.maxH (шаг строк — 1,2 кегля); не влезает — мельче,
// но не меньше min; fit = false — не влезло и самым мелким. SPEC-031: текст истории (opts.keep) получает все строки — раскладку меняет
// вызывающий; остальные экраны — как раньше, лишние строки отрезаются, но обрезанное попадает в textOverflows (noteUnfit)
export function noteRows(text, size, min, maxW, lines, { maxH = Infinity, keep = false } = {}) {
  const { rows, sz, fit } = shrinkFit(size, min, sz => {
    ctx.font = textFont(800, sz);
    let rows = wordRows(text, maxW, scaledW);
    if (rows.some(q => scaledW(q) > maxW)) rows = wordRows(text, maxW, scaledW, true);   // SPEC-081: only a word wider than the row breaks after its hyphen
    return { rows, sz, fit: rows.length <= lines && rows.length * sz * 1.2 <= maxH + 0.01 && rows.every(q => scaledW(q) <= maxW) };
  });
  const widest = Math.max(...rows.map(scaledW)), b = { rows, sz, w: Math.min(maxW, widest), fit };
  if (!keep && (rows.length > lines || widest > maxW + 0.5)) {   // SPEC-081: a single word wider than the row is a misfit too (the layout audit reads textOverflows)
    noteUnfit(text, { ...b, w: widest }, maxW, lines * sz * 1.2);
    b.rows = rows.slice(0, lines);
  }
  return b;
}
// SPEC-031: картинка слева, текст справа (глава «Истории», заставка на телефоне) — сначала мерим текст: кегль от size до min, пока
// весь текст не влезет в высоту h; не влез и самым мелким — место картинки уже (доля ширины w от share вниз на LOOK.STORY_PIC.step,
// но не меньше LOOK.STORY_PIC.min), текст шире. picW(доля) — ширина места картинки, gap — от картинки до текста.
// → { pw — ширина места картинки, tW — ширина текста, b — строки noteRows (b.fit = false: не влезло и так — в textOverflows) }
export function sideFit(text, w, h, gap, share, picW, size, min) {
  const P = LOOK.STORY_PIC;
  for (let p = share; ; p = Math.max(P.min, p - P.step)) {
    const pw = picW(p), tW = w - pw - gap, b = noteRows(text, size, min, tW, Infinity, { maxH: h, keep: true });
    if (b.fit || p <= P.min) {
      if (!b.fit) noteUnfit(text, b, tW, h);
      return { pw, tW, b };
    }
  }
}
// SPEC-031: текст истории не влез в своё место и самым мелким — в textOverflows этого кадра (ширина и высота строк, место)
/**
 * SPEC-063 AC 8a: where a kid's (online) name goes in a box `maxW` wide. One line at `size` when it fits; else on two lines at `size`, the first word above the rest (the adjective on top in English and Russian,
 * the animal in Spanish and Portuguese, where the game words it that way); only when a word still does not fit is the size lowered, down to `min` — never cut with "…". Measured with LOOK.TEXT_TEST_SCALE
 * (scaledW) in the font the caller DRAWS with: `kind` "slot" (the room's slots: weight 800) or "tag" (a name over a head: `label()`'s font, `hudFont`). The answer is remembered per (kind, size, width, floor, text)
 * like fitText's (SPEC-040 AC 9: a tag is fitted every frame). `fit: false` = a word is wider than the box even at `min` (the caller notes it as an overflow).
 * @param {string} text @param {number} maxW @param {number} size @param {number} min @param {"slot" | "tag"} [kind] @returns {{ rows: string[], sz: number, fit: boolean, w: number, maxW: number }}
 */
export function nameFit(text, maxW, size, min, kind = "slot") {
  syncTextMemo();
  const key = `n|${kind}|${size}|${maxW}|${min}|${text}`, hit = fits.get(key);
  if (hit) return hit;
  const font = sz => (kind === "tag" ? hudFont(sz) : textFont(800, sz));
  const words = text.split(" "), rows2 = words.length > 1 ? [words[0], words.slice(1).join(" ")] : [text];
  const widest = (rows, sz) => { ctx.font = font(sz); return Math.max(...rows.map(scaledW)); };
  let out;
  const w1 = widest([text], size);
  if (w1 <= maxW) out = { rows: [text], sz: size, fit: true, w: w1, maxW };
  else {
    let sz = Math.max(min, size);
    for (;;) {
      const w = widest(rows2, sz);
      if (w <= maxW) { out = { rows: rows2, sz, fit: true, w, maxW }; break; }
      if (sz <= min) { out = { rows: rows2, sz, fit: false, w, maxW }; break; }
      sz = Math.max(min, sz - 0.5);
    }
  }
  fits.set(key, out);
  return out;
}
export function noteUnfit(text, b, maxW, maxH) {
  if (ui.textOverflows.length < 50) ui.textOverflows.push({ text, w: Math.round(b.w), maxW: Math.round(maxW), h: Math.round(b.rows.length * b.sz * 1.2), maxH: Math.round(maxH) });
}
// SPEC-039 (from win.js): a line of text fitted into maxW — measured with LOOK.TEXT_TEST_SCALE, shrunk to min, then cut with «…» → { text, sz, w }
export function fitLine(text, size, min, maxW) {
  let sz = size;
  ctx.font = hudFont(sz);
  while (scaledW(text) > maxW && sz > min) { sz = Math.max(min, sz - 0.5); ctx.font = hudFont(sz); }
  const cut = ellipsize(text, maxW, scaledW);
  return { text: cut, sz, w: scaledW(cut) };
}
// SPEC-064: a fitted line { text, sz, w } (fitLine, labelFit) at (x, y) — x is its centre, left or right edge by `align` — recorded in hudRects → the rect
export function lineRect(id, f, x, y, align = "center") {
  const r = { id, x: x - f.w * { center: 0.5, right: 1, left: 0 }[align], y: y - f.sz * 0.6, w: f.w, h: f.sz * 1.2, text: f.text, size: f.sz };
  ui.hudRects.push(r);
  return r;
}
// a fitted line drawn (label, or plainText) and recorded: the one way a line of text goes on a screen; cat: its kind for the phone's text floors
export function lineAt(id, f, x, y, color, { align = "center", plain = false, cat = "main" } = {}) {
  (plain ? plainText : label)(f.text, x, y, f.sz, color, align);
  if (PHONE) noteText(cat, f.sz);
  return lineRect(id, f, x, y, align);
}
// the rows of a noteRows block from the top edge y, centred on cx (a block with `align` "left" / "right": cx is the left / right edge) (+ their rectangle in hudRects; `text`: what the tests read, the rows joined by
// default); returns the height
export function rowsAt(id, b, cx, y, color, weight = 800, text = b.rows.join(" ")) {
  const lh = b.sz * 1.2, align = b.align ?? "center";
  ctx.font = textFont(weight, b.sz); ctx.textAlign = /** @type {CanvasTextAlign} */ (align); ctx.textBaseline = "middle"; ctx.fillStyle = color;
  b.rows.forEach((q, i) => fillT(q, cx, y + lh * (i + 0.5)));
  ui.hudRects.push({ id, x: cx - b.w * { center: 0.5, right: 1, left: 0 }[align], y, w: b.w, h: b.rows.length * lh, text, rows: b.rows.slice(), size: b.sz });
  return b.rows.length * lh;
}
