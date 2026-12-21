// SPEC-011: menu building blocks: menuFrame, phoneFrame, phoneSkinCols, worldPicture. Client module.

import { progress } from "../../core/economy.js";
import { drawCard } from "./paper.js";
import { LOOK } from "../look.js";
import { ctx, OUT, PHONE, UH, UW } from "../screen.js";
import { ui } from "../state.js";
import { THEMES } from "../three/themes.js";
import { fitButton } from "./btnlayout.js";
import { rr } from "./draw.js";
import { btnGap, cardInset, cpx, menuFrameGeom, minPx, phoneFrameGeom, px } from "./layout.js";
import { fitLine, lineAt } from "./text.js";
// SPEC-017: рамка экрана меню — карточка и её поля из LOOK.MENU_LOOK (телефон — phoneFrame); box — своя карточка (главный экран)
/** @param {any} [box] @param {boolean} [card] */
export function menuFrame(box = LOOK.MENU_LOOK.frame, card = true) {
  if (PHONE) return phoneFrame(card);
  if (card) drawCard(UW / 2 - box.w / 2, box.y, box.w, box.h, box.r);   // SPEC-020: бумага
  return menuFrameGeom(box);                                // SPEC-039: the geometry is layout.js's
}
// рамка экрана: отступы и светлая карточка на весь экран
export function phoneFrame(card = true) {
  const m = cpx(8);
  if (card) drawCard(m, m, UW - 2 * m, UH - 2 * m, cpx(22));
  return phoneFrameGeom();
}
// SPEC-064: the shell the level card and the "New here!" card share. dialogGeom: what their body is measured with → { k (CSS px per UI px on a phone), B (the ✕ and the title row), g, BH (the bottom buttons), pad, cw, minMain, minHint, bodyMax, cardH }
export function dialogGeom() {
  const A = LOOK.MENU_LOOK.map, k = px(1), B = PHONE ? cpx(LOOK.PHONE_BTN_MIN) : A.cardB;
  const g = btnGap(), BH = PHONE ? B + 6 * k : A.cardBtn, pad = cardInset();
  // bodyMax: the height the screen leaves a card's body; cardH(bodyH): the card's height round a body of bodyH
  return { k, B, g, BH, pad, cw: Math.min(UW - 40 * k, (PHONE ? A.phoneCardW : A.cardW) * k), minMain: PHONE ? minPx("main") : 13, minHint: PHONE ? minPx("hint") : 12,
    bodyMax: UH - 8 * k - 2 * pad - B - 2 * g - BH, cardH: bodyH => pad + B + g + bodyH + g + BH + pad };
}
// dialogCard: the dim, the card of height ch in the middle, the ✕ (ids[0], does `onClose`) and the title (ids[1]) in its top row → { x, y, body: where the body starts }; `d.center` (SPEC-089): the title in the middle of the card, with the ✕'s room on both sides
export function dialogCard(d, ch, title, ids, onClose) {
  const M = LOOK.MENU_LOOK, { k, B, g, pad, cw, minMain, center } = d, x = UW / 2 - cw / 2, y = Math.max(4 * k, UH / 2 - ch / 2), side = 2 * pad + B;
  ctx.fillStyle = M.dim; ctx.fillRect(0, 0, UW, UH);
  drawCard(x, y, cw, ch, M.map.cardR * k);
  ui.cardRect = { x, y, w: cw, h: ch };
  fitButton(x + cw - pad - B, y + pad, B, B, "✕", M.back, onClose, "small").id = ids[0];
  const room = cw - side - (center ? side : pad), tx = center ? x + cw / 2 : x + pad;   // (centred: the ✕'s room at both ends)
  lineAt(ids[1], fitLine(title, PHONE ? cpx(22) : 26, minMain, room), tx, y + pad + B / 2, M.title, { align: center ? "center" : "left" });
  return { x, y, body: y + pad + B + g };
}
// ---------- Миры (SPEC-006): звёзды мира, маленькая картинка из цветов THEMES (плашки бонусных миров на главном экране) ----------
export const worldStarsOf = w => Object.values(progress.worlds[w].stars).reduce((a, b) => a + b, 0);
// маленькая картинка мира: земля, вода, домик и куст в цветах темы (снежинки зимой)
export function worldPicture(w, x, y, sz) {
  const th = THEMES[w], r = sz * 0.2;
  ctx.save(); rr(x, y, sz, sz, r); ctx.clip();
  ctx.fillStyle = th.g1; ctx.fillRect(x, y, sz, sz);
  ctx.fillStyle = th.water.c; ctx.fillRect(x, y + sz * 0.72, sz, sz * 0.28);
  ctx.fillStyle = th.cottage.wall; ctx.fillRect(x + sz * 0.14, y + sz * 0.42, sz * 0.34, sz * 0.27);
  ctx.fillStyle = th.cottage.roof; ctx.beginPath();
  ctx.moveTo(x + sz * 0.07, y + sz * 0.44); ctx.lineTo(x + sz * 0.31, y + sz * 0.18); ctx.lineTo(x + sz * 0.55, y + sz * 0.44); ctx.closePath(); ctx.fill();
  ctx.fillStyle = th.maze.wall; ctx.beginPath(); ctx.arc(x + sz * 0.75, y + sz * 0.5, sz * 0.16, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(1, sz * 0.04); ctx.strokeStyle = OUT; ctx.stroke();
  if (th.snow) { ctx.fillStyle = "#fff"; for (const [a, b] of [[0.2, 0.1], [0.62, 0.14], [0.88, 0.28], [0.45, 0.62]]) { ctx.beginPath(); ctx.arc(x + sz * a, y + sz * b, sz * 0.045, 0, Math.PI * 2); ctx.fill(); } }
  ctx.restore();
  rr(x, y, sz, sz, r); ctx.lineWidth = 2; ctx.strokeStyle = OUT; ctx.stroke();
}
