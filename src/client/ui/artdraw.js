// SPEC-020 / SPEC-039 (from ui/draw.js): drawing the art on the 2D layer — the sprite primitives (drawArt, drawArtFit, drawArtCover, the
// nine-piece paper buttons) and the labels with the emoji replaced by pictures (fillT / strokeT), with the count of what was drawn
// (artUse). They sit below the text, the paper and the screens, which all draw sprites; they need only the art and the screen's
// context. Client module.
import { ARROW_SHAPES, art, artFade, artInset, artPick, EMOJI_ART, EMOJI_RE } from "../art.js";
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { textW } from "./measure.js";

// ---------- SPEC-020: картинки на холсте. Каждая функция рисует картинку name и возвращает true — или false, если картинки нет
// (тогда вызывающий рисует кодом, как раньше). artUse — сколько раз нарисована каждая картинка с последнего resetArtUse()
// (копится, пока тест не сбросит; тесты: «этот экран нарисован картинками» / «без картинок — ни одной»)
export const artUse = {};
export function noteArt(name) { artUse[name] = (artUse[name] || 0) + 1; }
export function resetArtUse() { for (const k in artUse) delete artUse[k]; }
// SPEC-048 AC 3: a picture the screen change stopped waiting for fades in over LOOK.ART_FADE s: fadeIn(name) sets the alpha, fadeOut(a) puts it back
export const fadeIn = name => { const a = ctx.globalAlpha, k = artFade(name); if (k < 1) ctx.globalAlpha = a * k; return a; };
export const fadeOut = a => { ctx.globalAlpha = a; };
// растянуть в прямоугольник
export function drawArt(name, x, y, w, h) {
  const img = art(name);
  if (!img) return false;
  const ga = fadeIn(name);
  ctx.drawImage(img, x, y, w, h); noteArt(name);
  fadeOut(ga);
  return true;
}
// the picture `img` (an image or a canvas) drawn into the context c, fitted into a `size` px square centred at (cx, cy), keeping its shape → the size it was drawn at { w, h }
export function fitImage(c, img, cx, cy, size) {
  const iw = img.naturalWidth ?? img.width, ih = img.naturalHeight ?? img.height, k = size / Math.max(iw, ih), w = iw * k, h = ih * k;
  c.drawImage(img, cx - w / 2, cy - h / 2, w, h);
  return { w, h };
}
// the silhouette of a picture: its shape in the one flat grey (LOOK.ALBUM_LOOK.silhouette), made once per image — a WeakMap, so it goes with the image when a lazy picture is let go
const shadows = new WeakMap();
function silhouetteOf(img) {
  let cv = shadows.get(img);
  if (!cv) {
    cv = document.createElement("canvas");
    const x = cv.getContext("2d");
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in"; x.fillStyle = LOOK.ALBUM_LOOK.silhouette; x.fillRect(0, 0, cv.width, cv.height);
    shadows.set(img, cv);
  }
  return cv;
}
/** the silhouette of the picture `name` (a missing sticker, a locked accessory) centred at (cx, cy) in a `size` px square; the picture not in yet: a plain grey disc */
export function drawSilhouette(name, cx, cy, size) {
  const img = art(name);
  if (img) { fitImage(ctx, silhouetteOf(img), cx, cy, size); return; }
  ctx.beginPath(); ctx.arc(cx, cy, size / 2, 0, Math.PI * 2); ctx.fillStyle = LOOK.ALBUM_LOOK.silhouette; ctx.fill();
}
/** the picture a thing has until its own is in: a white paper edge round a disc of `color` with `letter` on it, drawn into the context c centred at (x, y), `size` px wide (LOOK.FINDS_LOOK)
 * @param {CanvasRenderingContext2D} c @param {{ x: number, y: number, size: number }} at @param {string} color @param {string} letter */
export function letterDisc(c, { x, y, size }, color, letter) {
  const F = LOOK.FINDS_LOOK, r = size / 2;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = F.paper; c.fill(); c.lineWidth = Math.max(1, size * F.outlineW); c.strokeStyle = F.outline; c.stroke();
  c.beginPath(); c.arc(x, y, r * (1 - F.edge * 2), 0, Math.PI * 2); c.fillStyle = color; c.fill();
  c.fillStyle = F.ink; c.font = `900 ${Math.round(size * F.letter)}px system-ui, "Segoe UI", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(letter, x, y + size * F.letterDrop);
  c.restore();
}
// вписать по центру (cx, cy) в квадрат size, пропорции картинки сохраняются → { w, h } нарисованного (SPEC-076: the tape sits on the corners of a sticker) или false, если картинки нет
export function drawArtFit(name, cx, cy, size) {
  const img = art(name);
  if (!img) return false;
  const ga = fadeIn(name);
  const drawn = fitImage(ctx, img, cx, cy, size);
  noteArt(name);
  fadeOut(ga);
  return drawn;
}

// SPEC-091: ▶ ◀ as a triangle in the current fill (strokeT: the current outline), centred in the place of the glyph (x … x + w) at height cy
function arrow(dir, { x, w, cy, sz }, stroke) {
  const A = LOOK.PAPER.arrow, h = sz * A.h, hw = Math.min(w, h * A.w) / 2, mid = x + w / 2;
  ctx.beginPath();
  ctx.moveTo(mid + dir * hw, cy); ctx.lineTo(mid - dir * hw, cy - h / 2); ctx.lineTo(mid - dir * hw, cy + h / 2);
  ctx.closePath();
  if (stroke) ctx.stroke(); else ctx.fill();
}
// the pieces of a text: runs of plain text, and the arrows and emoji that have a shape or a picture ({ t, dir } / { t, name }); none → []
function artSegs(text) {
  const segs = [];
  let at = 0;
  for (const m of text.matchAll(EMOJI_RE)) {
    const dir = m[2] && ARROW_SHAPES[m[2]], name = dir ? null : artPick(EMOJI_ART[m[1]]);
    if (!dir && !name) continue;
    if (m.index > at) segs.push({ t: text.slice(at, m.index) });
    segs.push({ t: m[0], name, dir });
    at = m.index + m[0].length;
  }
  if (segs.length && at < text.length) segs.push({ t: text.slice(at) });
  return segs;
}
// the middle of a line of text of size sz written at y, by the baseline the context has
const MID_OFFSET = { middle: 0, top: 0.5, hanging: 0.5, bottom: -0.5, ideographic: -0.5 };
const lineMid = (y, sz, baseline) => y + sz * (MID_OFFSET[baseline] ?? -0.35);
function drawSeg(q, at, stroke) {
  if (q.dir) arrow(q.dir, at, stroke);
  else if (q.name) { if (!stroke) drawArtFit(q.name, at.x + at.w / 2, at.cy, Math.min(at.w, at.sz * LOOK.PAPER.emojiArt)); }   // не шире места эмодзи; картинки не обводятся
  else if (stroke) ctx.strokeText(q.t, at.x, at.y);
  else ctx.fillText(q.t, at.x, at.y);
}
/** whether a text has an emoji or an arrow that is drawn as a picture or a shape (fillT / strokeT write it in pieces) */
export const hasArtGlyph = text => artSegs(String(text)).length > 0;
const ALIGN_K = { center: -0.5, right: -1, end: -1 };   // where a line starts, in widths from x, by textAlign (left / start: at x)
function textArt(text, x, y, stroke) {
  text = String(text);
  const segs = artSegs(text);   // SPEC-039: холст земли рисуют своим контекстом (canvas.js), сюда он не попадает
  if (!segs.length) return stroke ? ctx.strokeText(text, x, y) : ctx.fillText(text, x, y);
  const ws = segs.map(q => textW(q.t)), total = ws.reduce((a, b) => a + b, 0), align = ctx.textAlign;
  const sz = parseFloat((/(\d+(?:\.\d+)?)px/.exec(ctx.font) || [])[1]) || 16, cy = lineMid(y, sz, ctx.textBaseline);
  let cx = x + total * (ALIGN_K[align] ?? 0);
  ctx.textAlign = "left";
  segs.forEach((q, i) => { drawSeg(q, { x: cx, w: ws[i], y, cy, sz }, stroke); cx += ws[i]; });
  ctx.textAlign = align;
}
export const fillT = (text, x, y) => textArt(text, x, y, false), strokeT = (text, x, y) => textArt(text, x, y, true);
const EMOJI_FONT = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
/** An emoji (or several) centred at (x, y) — SPEC-052: its picture of EMOJI_ART (the world icons, the padlock, the gift) when it is loaded, the emoji as text in `ink` if not. */
export function emojiAt(text, x, y, size, ink = LOOK.ONLINE_UI.map.ink) {
  const pic = EMOJI_ART[text.replace("\uFE0F", "")];
  if (pic && drawArtFit(pic, x, y, size * LOOK.ONLINE_UI.emojiArt)) return;
  ctx.font = `${size}px system-ui, ${EMOJI_FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = ink; fillT(text, x, y);   // fillT: each emoji of a text with several ("👟👻🛡") is its picture too
}
/** The picture `name` in a square of `size`, else the emoji at the same place (k: its size as a part of `size`) */
export function artOr(name, x, y, size, emoji, ink, k = 1) {
  if (!drawArtFit(name, x, y, size)) emojiAt(emoji, x, y, size * k, ink);
}
/**
 * The part of the picture (fx, fy, fw, fh: fractions of it) that fills a w × h box without distortion, the excess cut evenly: drawImage's source rectangle.
 * @param {{ naturalWidth: number, naturalHeight: number }} img @returns {[number, number, number, number]}
 */
export function coverSrc(img, w, h, fx = 0, fy = 0, fw = 1, fh = 1) {
  const sw = img.naturalWidth * fw, sh = img.naturalHeight * fh, k = Math.min(sw / w, sh / h);
  return [img.naturalWidth * fx + (sw - w * k) / 2, img.naturalHeight * fy + (sh - h * k) / 2, w * k, h * k];
}
// заполнить прямоугольник с обрезкой лишнего (cover); fx, fy, fw, fh — из какой части картинки брать (доли)
export function drawArtCover(name, x, y, w, h, fx = 0, fy = 0, fw = 1, fh = 1) {
  const img = art(name);
  if (!img) return false;
  const ga = fadeIn(name);
  ctx.drawImage(img, ...coverSrc(img, w, h, fx, fy, fw, fh), x, y, w, h); noteArt(name);
  fadeOut(ga);
  return true;
}
// бумажная кнопка «девятью кусками»: углы картинки (доля cut) — в размер c без искажения, края и середина тянутся
// SPEC-032 AC 6: доля картинки в углах «девятки» (видимый край кнопки считается по ней: поле картинки l → l × c / ART9_CUT на экране)
const ART9_CUT = 0.3;
// SPEC-032 AC 6: видимая часть кнопки drawArt9(name, x, y, w, h, c) на экране (без прозрачного поля картинки)
export function art9Visible(name, x, y, w, h, c) {
  const q = artInset(name), k = Math.min(c, w / 2, h / 2) / ART9_CUT;
  return { x: x + q.l * k, y: y + q.t * k, w: w - (q.l + q.r) * k, h: h - (q.t + q.b) * k };
}
export function drawArt9(name, x, y, w, h, c, cut = ART9_CUT) {
  const img = art(name);
  if (!img) return false;
  const iw = img.naturalWidth, ih = img.naturalHeight, sx = iw * cut, sy = ih * cut, ga = fadeIn(name);
  c = Math.min(c, w / 2, h / 2);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const s0 = i === 0 ? 0 : i === 1 ? sx : iw - sx, sw = i === 1 ? iw - 2 * sx : sx;
    const t0 = j === 0 ? 0 : j === 1 ? sy : ih - sy, th = j === 1 ? ih - 2 * sy : sy;
    const d0 = i === 0 ? x : i === 1 ? x + c : x + w - c, dw = i === 1 ? w - 2 * c : c;
    const e0 = j === 0 ? y : j === 1 ? y + c : y + h - c, eh = j === 1 ? h - 2 * c : c;
    if (dw > 0 && eh > 0) ctx.drawImage(img, s0, t0, sw, th, d0, e0, dw, eh);
  }
  noteArt(name);
  fadeOut(ga);
  return true;
}
