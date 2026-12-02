// SPEC-050 AC 6: one level stop, drawn the same way on the menu map (ui/map.js: a round stop from the picture sheet, the stars under it) and in the online lobby
// (ui/online-map.js: a small square cell of the host's map, the stars inside it). `paintStop(q, info, look)` is data-driven: `look.shape` ("circle" | "cell") picks the body, the
// numbers come from the caller's look (LOOK.MENU_LOOK.map / LOOK.ONLINE_UI.map), and what a stop SAYS is the same on both: the number or a lock, the stars, the boss marker on the boss
// level (a red "Boss" plaque on the menu map, the boss face in the corner of a lobby cell, which is too small for a readable word), the "done" stamp on a won level, the
// ring on the chosen one. The button of a stop is the caller's. Client module.
import { CFG } from "../../core/config.js";
import { L } from "../../i18n.js";
import { drawFit, drawSticker, silhouette, stickerName } from "../finds.js";
import { LOOK } from "../look.js";
import { ctx, PHONE } from "../screen.js";
import { artOr, drawArtFit, emojiAt, fillT } from "./artdraw.js";
import { circle, drawStar, drawStarArt, fillStroke, rr } from "./draw.js";
import { hudFont, minPx, px as c } from "./layout.js";
import { textW } from "./measure.js";
import { fitLine, fitText, noteText, plainText } from "./text.js";

// SPEC-076: a sticker's picture on the screen (counted as art), or — until it is in — the paper disc with its letter
export function drawStickerPicture(id, x, y, size) { if (!drawArtFit(stickerName(id), x, y, size)) drawSticker(ctx, id, x, y, size); }
// a missing sticker: the silhouette of its picture (while the picture is not in: a plain grey disc)
export function drawStickerShadow(id, x, y, size) {
  const sh = silhouette(id);
  if (sh) { drawFit(ctx, sh, x, y, size); return; }
  ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fillStyle = LOOK.ALBUM_LOOK.silhouette; ctx.fill();
}
/** the sticker slot of a level (AC 8, 7e: the level card and the lobby's chip): the sticker in colour once found, its silhouette while it hides — `size` px wide, centred at (x, y) */
export const drawFindSlot = (id, found, x, y, size) => (found ? drawStickerPicture : drawStickerShadow)(id, x, y, size);

// SPEC-076 AC 9: the sticker found on this level, tiny in the stop's top left corner (a level still hiding its sticker shows nothing)
function stickerCorner(id, cx, cy, R, w) {
  const F = LOOK.FINDS_LOOK;
  if (id) drawStickerPicture(id, cx - R * F.corner, cy - R * F.corner, w * F.cornerSize);
}

/** Radius of one star under a menu stop of side `s` (k: CSS px per UI px on a phone, else 1) — the layout of the map needs it to know how far down a stop's stars reach. */
const starRadius = (s, k) => Math.max(4 * k, s / 2 * 0.24);
const STAMP_AT = 0.72;   // the stamp's centre: this part of the radius up and to the right of the stop's centre
/**
 * How far everything a menu stop draws reaches from its centre (UI px): `hw` sideways, `up` and `down` — the largest of the picture, the "done" stamp, the selection ring and
 * the bounce above it, and the stars row below. What the houses of the page picture must stay clear of (SPEC-050 AC 1). @param {number} s the stop's side @param {number} k CSS px per UI px on a phone, else 1
 */
export function stopReach(s, k) {
  const A = LOOK.MENU_LOOK.map, P = LOOK.PAPER, sr = starRadius(s, k), rowW = (CFG.STARS_PER_LEVEL - 1) * sr * 2.2 + 2 * sr;
  const pic = s * P.stop / 2, ring = s / 2 + (A.ringPad + A.ringW / 2) * k, stamp = s * (STAMP_AT + P.stamp) / 2;   // (the stamp is up and to the right; the glow of the next stop is only a soft halo round its picture and is left out)
  const round = Math.max(pic, ring);
  return { hw: Math.max(round, stamp, rowW / 2), up: Math.max(round, stamp) + A.bounce * k, down: Math.max(round, s / 2 + sr * 1.4) };
}
/** The rectangle a menu stop covers with all it draws ({ x, y, w, h }) from its rect q ({ x, y, w, h }) — see stopReach. */
export function stopArea(q, k) {
  const r = stopReach(q.w, k), cx = q.x + q.w / 2, cy = q.y + q.h / 2;
  return { x: cx - r.hw, y: cy - r.up, w: 2 * r.hw, h: r.up + r.down };
}

// the "done" stamp: the picture, else a green disc with a tick
function stamp(x, y, size, art = true) {
  if (art && drawArtFit("stamp_done", x, y, size)) return;
  const A = LOOK.MENU_LOOK.map;
  circle(x, y, size / 2); fillStroke(A.done, Math.max(2, size / 10), LOOK.MENU_LOOK.ink);
  ctx.beginPath(); ctx.moveTo(x - size * 0.22, y); ctx.lineTo(x - size * 0.05, y + size * 0.18); ctx.lineTo(x + size * 0.24, y - size * 0.16);
  ctx.lineWidth = Math.max(2, size / 8); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = A.doneBg; ctx.stroke();
}

/**
 * Paint one stop.
 * @param {{ n: number, x: number, y: number, w: number, h: number, cx?: number, cy?: number, boss?: boolean }} q the stop's rectangle (a menu stop has its centre cx, cy)
 * @param {{ locked: boolean, next?: boolean, sel?: boolean, stars: number, won?: boolean, find?: string | null, badge?: any }} info the state (`find`: the id of the sticker found on this level, drawn in the menu stop's corner): `sel` — the ring (the menu's selected stop, the lobby's chosen one), `next` — the level to play
 * @param {{ shape: "circle" | "cell", k?: number, lift?: number, cell?: any }} look `circle` (menu): k = CSS px per UI px, lift = how far the picture jumps up (the next stop bounces); `cell` (lobby): cell = LOOK.ONLINE_UI.map
 * @returns {{ size: number }} the size of the stop's number (the tests read it)
 */
export function paintStop(q, info, look) {
  return look.shape === "cell" ? paintCell(q, info, look.cell) : paintCircle(q, info, look);
}

// the menu's stop: a circle with the number (a locked one grey with a padlock), the stars under it, the next one jumping, the chosen one in a ring; the boss — larger, with a "Boss" plaque across it
function paintCircle(q, info, look) {
  const A = LOOK.MENU_LOOK.map, M = LOOK.MENU_LOOK, P = LOOK.PAPER, k = look.k || 1, R = q.w / 2, cx = q.cx ?? q.x + R;
  const cy = (q.cy ?? q.y + R) - (info.next ? look.lift || 0 : 0), boss = !!q.boss;
  if (info.sel) { circle(cx, cy, R + A.ringPad * k); ctx.lineWidth = A.ringW * k; ctx.strokeStyle = A.ring; ctx.stroke(); }
  // SPEC-020: the stop is a picture from 20_levelmap_parts (the boss one always its own; a locked boss paler, with a padlock)
  const sprite = boss ? "stop_boss" : info.locked ? "stop_locked" : info.next ? "stop_current" : "stop_empty";
  if (boss && info.locked) ctx.globalAlpha = 0.6;
  const drawn = drawArtFit(sprite, cx, cy, q.w * P.stop * (sprite === "stop_current" ? P.glow : 1));
  ctx.globalAlpha = 1;
  if (!drawn) { circle(cx, cy, R); fillStroke(info.locked ? A.closed : info.next ? A.next : A.open, 3 * k); }
  let numY = cy + 1, numSz = R * 0.85;
  const badge = drawn && (info.locked || boss);                            // SPEC-020: a padlock or the boss's face is in the middle of the picture —
  if (badge) numSz = R * 0.42;                                              // the number goes on a white disc below
  if (boss) {                                                              // the "Boss" plaque across the top of the circle
    const min = PHONE ? minPx("hint") : A.badgeMin, bh = R * 0.62, bw = q.w * 0.96;
    const f = fitLine(L().boss, Math.max(min, bh * 0.72), min, bw - 6 * k);
    rr(cx - bw / 2, cy - R * 0.92, bw, bh, bh / 2); fillStroke(A.badge, 2 * k);
    ctx.font = hudFont(f.sz); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = A.badgeInk; fillT(f.text, cx, cy - R * 0.92 + bh / 2 + 1);
    if (PHONE) noteText("hint", f.sz);
    info.badge = { text: f.text, w: bw, textW: f.w + 6 * k, size: f.sz };
    numY = cy + R * 0.22; numSz = R * 0.62;
  }
  numSz = Math.max(numSz, PHONE ? minPx("main") : 14);
  let numX = cx;
  if (badge) {
    numX = cx + R * 0.66; numY = cy + R * 0.66;
    ctx.font = hudFont(numSz);
    const br = Math.max(numSz * 0.72, textW(String(q.n)) * 0.62);
    circle(numX, numY, br); fillStroke(M.pill, 2 * k);
  }
  plainText(String(q.n), numX, numY + (badge ? 1 : 0), numSz, info.locked && !badge ? M.lockedInk : M.ink, "center");
  if (PHONE) noteText("main", numSz);
  if (info.locked) {
    if (drawn && !boss) { /* the padlock is on the picture */ }
    else artOr("padlock", cx - R * 0.7, cy + R * 0.55, R * 0.62, "🔒", M.ink);
  } else {
    const sr = starRadius(q.w, k), step = sr * 2.2, sy = q.y + q.h + sr * 0.4;
    for (let i = 0; i < CFG.STARS_PER_LEVEL; i++) (drawn ? drawStarArt : drawStar)(cx + (i - (CFG.STARS_PER_LEVEL - 1) / 2) * step, sy, sr, i < info.stars);
    if (info.won) stamp(cx + R * STAMP_AT, cy - R * STAMP_AT, q.w * P.stamp, drawn);   // SPEC-020: the "done" stamp
    stickerCorner(info.find, cx, cy, R, q.w);
  }
  return { size: numSz };
}

// the lobby's cell: a rounded square with the number, the stars inside it (a locked one shows a padlock instead), the ring on the chosen one, the "next to play" colour on the level the host has just
// opened; the boss face in the top-left corner of the boss cell (its line red), the "done" stamp in the top-right corner of a won one
function paintCell(q, info, K) {
  const A = LOOK.MENU_LOOK.map, M = LOOK.MENU_LOOK, s = q.w, min = PHONE ? minPx("main") : LOOK.ONLINE_UI.minMainDesk, boss = !!q.boss;
  rr(q.x, q.y, s, s, s * K.r); fillStroke(info.locked ? A.closed : info.next ? A.next : A.open, c(K.line), boss ? A.badge : M.ink);
  const sz = fitText(String(q.n), q.x + s / 2, q.y + s * K.numY, Math.max(s * K.num, min), s - c(K.numPad), "center", info.locked ? M.lockedInk : M.ink, 900, min);
  if (info.locked) emojiAt("🔒", q.x + s / 2, q.y + s * K.lowY, s * K.lock, K.ink);
  else for (let i = 0; i < CFG.STARS_PER_LEVEL; i++) drawStar(q.x + s / 2 + (i - (CFG.STARS_PER_LEVEL - 1) / 2) * s * K.starDx, q.y + s * K.lowY, s * K.starR, i < info.stars);
  if (boss) {
    const bx = q.x + s * K.markAtX, by = q.y + s * K.markAtY, bs = s * K.markSize;
    if (!drawArtFit("stop_boss", bx, by, bs)) { circle(bx, by, bs / 2); fillStroke(A.badge, c(K.line) * 0.7, M.ink); }
  }
  if (info.won && !info.locked) stamp(q.x + s * (1 - K.markAtX), q.y + s * K.markAtY, s * K.stampSize);
  if (info.sel) { const p = c(K.ringPad); rr(q.x - p, q.y - p, s + 2 * p, s + 2 * p, s * K.ringR); ctx.lineWidth = c(A.ringW); ctx.strokeStyle = A.ring; ctx.stroke(); }
  return { size: sz };
}
