// SPEC-011: Character → Wardrobe: locks, Buy, captions, the looks columns and the friends page, the name labels
// (SPEC-009/017). Client module.

import { progress } from "../../../core/economy.js";
import { rewardGift } from "../../../core/progress-rules.js";
import { BIG_SKINS, DAD_EXTRAS, EXTRA_SLOTS, SLOTS } from "../../../core/wardrobe.js";
import { L, lang } from "../../../i18n.js";
import { art, WARDROBE_ART } from "../../art.js";
import { entitlement } from "../../entitlement.js";
import { newBadge, newItemOf } from "../../rewards.js";
import { paperUI } from "../paper.js";
import { openNameInput } from "../../devices.js";
import { LOOK } from "../../look.js";
import { BOT_SLOTS, nameFor } from "../../names.js";
import { botOutfit, buyArmed, buyLook, cycleBig, cycleOutfit, lockedItems, lockedPrice, makeLook, ownsItem, P_COLORS, randomOutfit, skinSel } from "../../outfits.js";
import { ctx, OUT, PHONE, UW } from "../../screen.js";
import { ui } from "../../state.js";
import { skinCx, skinPanels } from "../../three/previews.js";
import { fitButton, iconOnlyButton, priceButton } from "../btnlayout.js";
import { circle, drawCoin, fillStroke, rr } from "../draw.js";
import { drawExtraPicture } from "../extra-picture.js";
import { drawArtFit, fillT, noteArt } from "../artdraw.js";
import { fitLine, fitText, label, noteRows, noteUnfit, noteText, pLabel, plainText, pText, pWrap, rowsAt } from "../text.js";
import { cpx, phoneSkinCols } from "../layout.js";
import { textW } from "../measure.js";

// ---------- SPEC-009: гардероб — замки, «Купить», подписи (вкладка «Гардероб» магазина, компьютер и телефон) ----------
// цена замочка в строке слота (0 — вещь своя); sl = слот или «look» (Большой)
const rowLock = (sl, list, sel) => (list[sel].price && !ownsItem(sl === "look" ? "big" : sl, sel) ? list[sel].price : 0);
// SPEC-078: an accessory is earned, never bought — a locked one has no price: its row says what earns it (SPEC-083: what only the Full game opens — a paid world's page, the Book's counts above the free secrets — 🎁, earned or not)
const slotName = sl => (EXTRA_SLOTS[sl] ? L().extraRow : L().slots[sl]);
function extraLock(sl, sel) {
  const it = EXTRA_SLOTS[sl]?.[sel];
  if (!it || ownsItem(sl, sel)) return null;
  const [kind, what] = it.from.split(":");
  return { mark: rewardGift(it.from, entitlement()) ? "🎁" : "🔒", text: kind === "page" ? L().extraFromPage(L().worlds[what]) : L().extraFromSecrets(Number(what)) };
}
function slotText(sl, lock, ex) {
  if (ex) return `${ex.mark} ${slotName(sl)}`;
  return lock ? `🔒 ${lock} · ${slotName(sl)}` : slotName(sl);
}
const lockedExtra = key => (key === "big" ? extraLock("dadExtra", skinSel.dadExtra) : extraLock("extra", skinSel[key].extra));
// монетки игрока: белая плашка с монеткой (hudRects «coins»)
export function coinPlate(x, y, w, h) {
  const r = h * 0.3, min = PHONE ? cpx(LOOK.PHONE_TEXT.main) : 12, img = paperUI() && art("coin_badge");
  if (img) {                                                               // SPEC-020: плашка с монеткой из 13_interface (3 куска)
    const P = LOOK.PAPER, iw = img.naturalWidth, ih = img.naturalHeight, kk = h / ih;
    const lw = Math.min(w / 2, iw * P.coinLeft * kk), rw = Math.min(w / 4, iw * P.coinRight * kk);
    ctx.drawImage(img, 0, 0, iw * P.coinLeft, ih, x, y, lw, h);
    ctx.drawImage(img, iw * P.coinLeft, 0, iw * (1 - P.coinLeft - P.coinRight), ih, x + lw, y, w - lw - rw, h);
    ctx.drawImage(img, iw * (1 - P.coinRight), 0, iw * P.coinRight, ih, x + w - rw, y, rw, h);
    noteArt("coin_badge");
  } else {
    rr(x, y, w, h, h * 0.4); fillStroke("#fff", 3);
    drawCoin(x + h * 0.2 + r, y + h / 2, r);
  }
  const f = fitLine(String(progress.coins), Math.max(min, h * 0.5), min, w - 2 * r - h * 0.6);
  plainText(f.text, x + h * 0.4 + 2 * r, y + h / 2 + 1, f.sz);
  if (PHONE) noteText("main", f.sz);
  ui.hudRects.push({ id: "coins", x, y, w, h });
}
// подпись «не хватает монеток» / «нажми ещё раз» (hudRects «look-note:<колонка>»): box = { x, y, w, lines } — y верх плашки,
// или низ, если bottom (компьютер: поверх низа превью); телефон — под превью или под строкой «Вид», чтобы не закрывать примерку
function previewNote(key, box, text, color) {
  const pad = PHONE ? cpx(2) : 4, min = PHONE ? cpx(LOOK.PHONE_TEXT.hint) : 11;
  const b = noteRows(text, PHONE ? min : 14, min, box.w - 4 * pad, box.lines), lh = b.sz * 1.2, h = b.rows.length * lh + 2 * pad;
  const x = box.x, y = box.bottom ? box.y - h : box.y, w = box.w;
  rr(x, y, w, h, Math.min(10, h / 3)); ctx.fillStyle = "rgba(15,23,42,.78)"; ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.font = `800 ${b.sz}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = color;
  b.rows.forEach((q, i) => fillT(q, x + w / 2, y + pad + lh * (i + 0.5)));
  ctx.restore();
  if (PHONE) noteText("hint", b.sz);
  ui.hudRects.push({ id: "look-note:" + key, x, y, w, h });
}
// на месте подписи с именем, пока в колонке примерено некупленное: «🔒 Купить за N» (второе нажатие — «✔ …», красная)
// the note of a column's Buy button while it is up (SPEC-009: not enough coins; tapped once: tap again), or null
const buyNote = key => {
  if (!lockedItems(key).length) return null;
  if (progress.coins < lockedPrice(key)) return { text: L().notEnough, color: "#fecaca" };
  return buyArmed === key ? { text: L().tapAgain, color: "#fde047" } : null;
};
function lookBuy(key, r, note) {
  const total = lockedPrice(key), poor = progress.coins < total, armed = buyArmed === key;
  priceButton(r, total, poor ? "#94a3b8" : armed ? "#ef4444" : "#f59e0b", () => buyLook(key), armed ? "✔ " : "🔒 ").id = "buy-look:" + key;   // SPEC-033: «Взять за 🪙 N» / короче, если не влезает
  const n = buyNote(key);
  if (n) previewNote(key, note, n.text, n.color);
}
// a rounded plate with the text in up to `rows` rows, in the box r (`snug`: as high as its text only); id: its hudRects id
function textPlate(id, r, text, { ink, fill = LOOK.MENU_LOOK.wardrobe.plate.fill, rows = LOOK.MENU_LOOK.wardrobe.plate.rows, snug = false, deskMin = LOOK.MENU_LOOK.wardrobe.plate.min }) {
  const P = LOOK.MENU_LOOK.wardrobe.plate, pad = PHONE ? cpx(P.pad) : P.pad, min = PHONE ? cpx(LOOK.PHONE_TEXT.hint) : deskMin;
  const b = noteRows(text, PHONE ? min : P.size, min, r.w - 2 * pad, rows, { maxH: r.h - pad });
  const textH = b.rows.length * b.sz * 1.2, h = snug ? textH + 2 * pad : r.h, y = r.y + r.h - h;   // (snug: only as high as its text, standing on the box's bottom edge)
  if (textH > r.h - pad + 0.01) noteUnfit(text, b, r.w - 2 * pad, r.h - pad);   // (the rows are too many for the box: the layout audit reads it)
  rr(r.x, y, r.w, h, P.radius); fillStroke(fill, P.line);
  if (PHONE) noteText("hint", b.sz);
  rowsAt(id, b, r.x + r.w / 2, y + (h - textH) / 2, ink, 800, text);
}
// SPEC-078: instead of the name label (the Big One on a phone: beside his preview) — a plate that says what earns the accessory that is tried on, in the box r (no buy button: it is only earned) → true when drawn
function extraPlate(key, r) {
  const ex = lockedExtra(key);
  if (!ex) return false;
  textPlate("extra-lock:" + key, r, `${ex.mark} ${ex.text}`, { ink: LOOK.MENU_LOOK.lockNote });
  return true;
}
// SPEC-119: the "★ New: <item>" badge of a column that has a new accessory, a gold plate in the box r (opts: `rows`, `snug` of textPlate) → true when drawn
function newBadgeAt(key, r, opts = {}) {
  const text = newBadge(key), B = LOOK.MENU_LOOK.wardrobe.badge;
  if (!text) return false;
  textPlate("new-item:" + key, r, text, { ink: B.ink, fill: B.fill, deskMin: B.deskMin, ...opts });
  return true;
}
// ---------- SPEC-017: вкладка «Гардероб» магазина — бывший экран нарядов (SPEC-003/009) и имена друзей ----------
const LOOK_TITLES = () => ({ p1: [L().player1, P_COLORS[0]], p2: [L().player2, P_COLORS[1]], big: [L().big, LOOK.MENU_LOOK.bigInk] });
// стрелки ◀ ▶ строки наряда: id «cycle:<колонка>:<слот>:±1»
function cycleButtons(key, sl, act, x, y, w, h, rightX) {
  fitButton(x, y, w, h, "◀", LOOK.MENU_LOOK.nav, () => act(-1), "small").id = `cycle:${key}:${sl}:-1`;
  fitButton(rightX, y, w, h, "▶", LOOK.MENU_LOOK.nav, () => act(1), "small").id = `cycle:${key}:${sl}:1`;
}
const lookRows = key => key === "big" ? [["look", BIG_SKINS, skinSel.big, d => cycleBig(d)], ["dadExtra", DAD_EXTRAS, skinSel.dadExtra, d => cycleBig(d, "dadExtra")]]
  : Object.keys(SLOTS).map(sl => [sl, SLOTS[sl], skinSel[key][sl], d => cycleOutfit(key, sl, d)]);
const THUMB_SLOTS = ["hat", "jacket", "pants"];
// рисунки надетых вещей столбиком у правого края окошка 3D-превью (у Большого — нет)
// SPEC-078: and the accessory's (a locked one as its silhouette; none has no picture); the Big One shows only his accessory
function lookThumbs(key, pnl) {
  if (!paperUI()) return;
  const things = key === "big" ? [["dadExtra", skinSel.dadExtra]] : [...THUMB_SLOTS.map(sl => [sl, skinSel[key][sl]]), ["extra", skinSel[key].extra]];
  const sz = Math.min(pnl.w * 0.27, pnl.h / (things.length + 0.3)), x = pnl.x + pnl.w - sz / 2 - 3;
  let y = pnl.y + sz / 2 + 3;
  for (const [sl, idx] of things) {
    if (EXTRA_SLOTS[sl]) { if (idx) { drawExtraPicture(sl, idx, { x, y, size: sz, locked: !ownsItem(sl, idx) }); y += sz + 2; } continue; }
    const name = WARDROBE_ART[sl][SLOTS[sl][idx].id];
    if (name && drawArtFit(name, x, y, sz)) y += sz + 2;
  }
}
export function wardrobeDesktop() {
  const W = LOOK.MENU_LOOK.wardrobe;
  if (ui.wardrobePage === "friends") {
    label("👥 " + L().friends, UW / 2, 124, 34, LOOK.MENU_LOOK.friendsTitle);
    fitText(L().tapToRename, UW / 2, 162, 16, 520, "center", LOOK.MENU_LOOK.note, 700);
    for (let i = 0; i < BOT_SLOTS; i++) {
      const y = 190 + i * 80, look = makeLook(botOutfit(i));
      circle(UW / 2 - 200, y + 28, 24); fillStroke(look.shirt, 3);
      circle(UW / 2 - 200, y + 18, 13); fillStroke(look.skin, 2.5);
      nameLabel({ x: UW / 2 - 160, y, w: 360, h: 56 }, "bot" + (i + 1), LOOK.MENU_LOOK.ink);
    }
    return;
  }
  const cols = LOOK_TITLES();
  skinPanels().forEach((pnl, i) => {
    const key = pnl.key, [title, color] = cols[key], cx = skinCx(i);
    rr(cx - 115, 88, 230, W.colBottom - 88, 22); fillStroke(LOOK.MENU_LOOK.panel, 3.5);
    label(title, cx - 18, 112, 20, color);
    iconOnlyButton(cx + 62, 96, 42, 32, "ui_dice", "🎲", LOOK.MENU_LOOK.dice, () => randomOutfit(key), "small", "random:" + key);   // SPEC-027: кубик картинкой (SPEC-078: у папы он меняет только аксессуар)
    ctx.clearRect(pnl.x, pnl.y, pnl.w, pnl.h);              // окошко: здесь видно 3D-превью
    ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.strokeRect(pnl.x, pnl.y, pnl.w, pnl.h);
    lookThumbs(key, pnl);
    // имя под превью — тап, чтобы поменять; пока примерено некупленное — на его месте «Купить N» (SPEC-009)
    const nr = { x: pnl.x, y: pnl.y + pnl.h + 8, w: pnl.w, h: 36 };
    if (lockedItems(key).length) lookBuy(key, nr, { x: pnl.x + 4, y: pnl.y + pnl.h - 4, w: pnl.w - 8, lines: 3, bottom: true });
    else if (!extraPlate(key, { ...nr, h: W.plateH })) nameLabel(nr, key, color);
    lookRows(key).forEach(([sl, list, sel, act], r) => {
      const y = W.rowTop + r * W.rowPitch, lock = rowLock(sl, list, sel), ex = extraLock(sl, sel);
      const B = W.badge, badged = EXTRA_SLOTS[sl] && newBadgeAt(key, { x: cx - B.deskW / 2, y: y - B.deskH / 2, w: B.deskW, h: B.deskH }, { rows: 1 });   // (the new accessory's badge takes the place of the row's caption)
      if (!badged) fitText(slotText(sl, lock, ex), cx, y, 12, 200, "center", lock || ex ? LOOK.MENU_LOOK.lockNote : LOOK.MENU_LOOK.nav, 800);
      cycleButtons(key, sl, act, cx - 108, y + 10, 40, 34, cx + 68);
      fitText(list[sel].name[lang], cx, y + 28, 15, 130, "center", OUT, 900);
    });
  });
}
// SPEC-078: one column of the phone's wardrobe, from K = { col, pnl (the 3D window), B (a button), g (the gap), Y1 (the bottom), color }
/** @param {any} K @param {number} x @param {number} y @param {number} w @param {any[]} r */
function phoneRow(K, x, y, w, [sl, list, sel, act]) {         // ◀ подпись и название ▶
  const { B } = K, c = cpx, lock = rowLock(sl, list, sel), ex = extraLock(sl, sel);
  cycleButtons(K.col.key, sl, act, x, y, B, B, x + w - B);
  pText(slotText(sl, lock, ex), x + w / 2, y + c(11), "hint", 13, w - 2 * B - c(8), "center", lock || ex ? LOOK.MENU_LOOK.lockNote : LOOK.MENU_LOOK.nav, 800);
  pText(list[sel].name[lang], x + w / 2, y + c(31), "main", 15, w - 2 * B - c(8), "center", OUT, 900);
}
const phoneDice = (K, x, y, pk) => iconOnlyButton(x, y, K.B, K.B, "ui_dice", "🎲", LOOK.MENU_LOOK.dice, () => randomOutfit(pk), "small", "random:" + pk);   // SPEC-027: кубик картинкой (квадрат: справа от имени)
// the Big One: the preview and, beside it, the line that says what earns the accessory (or the hint, or a note); under them the name with the dice, and his two rows
function phoneBigColumn(K) {
  const { col, pnl, B, g, color } = K, c = cpx, R = { x: pnl.x + pnl.w + c(12), y: pnl.y, w: col.x + col.w - pnl.x - pnl.w - c(12), h: pnl.h };
  const ny = pnl.y + pnl.h + g, nr = { x: col.x, y: ny, w: col.w - B - g, h: B };
  phoneDice(K, col.x + col.w - B, ny, "big");
  if (lockedItems("big").length) lookBuy("big", nr, { x: R.x, y: R.y, w: R.w, lines: 4 }); else nameLabel(nr, "big", color);
  const noted = !!buyNote("big");
  lookRows("big").forEach((r, i) => phoneRow(K, col.x, ny + (i + 1) * (B + g), col.w, r));
  const bx = pnl.x + pnl.w * LOOK.MENU_LOOK.wardrobe.badge.bigFrom;   // (the badge is wider than his room beside the preview: it stands on the foot of the preview's right side)
  if (noted || extraPlate("big", R) || newBadgeAt("big", { x: bx, y: pnl.y, w: col.x + col.w - bx, h: pnl.h }, { rows: 4, snug: true })) return;
  pWrap(L().tapToRename, R.x + R.w / 2, R.y + c(4), "hint", 13, R.w, 4, LOOK.MENU_LOOK.note, 700);
}
// player 1: the right column has the name with the dice and the four rows of clothes; the Extra row has no room there — it stands under the preview: its label, the two arrows, and below them its name, or what earns it
function phoneKidColumn(K) {
  const { col, pnl, B, g, Y1, color } = K, c = cpx, x = pnl.x + pnl.w + c(12), w = col.x + col.w - x, nr = { x, y: pnl.y, w: w - B - g, h: B };
  const [sl, list, sel, act] = lookRows("p1")[4], ex = extraLock(sl, sel), cx = pnl.x + pnl.w / 2, ey = pnl.y + pnl.h + g, noted = !!buyNote("p1"), labelled = !ex && !newBadge("p1"), by = ey + (labelled ? c(15) : 0);   // (a locked one: no label above the arrows, SPEC-081; nor with the badge below, which needs the room)
  const area = { x: pnl.x, y: by + B + g / 2, w: pnl.w, h: Y1 - (by + B + g / 2) - c(2) };
  phoneDice(K, x + w - B, pnl.y, "p1");
  if (lockedItems("p1").length) lookBuy("p1", nr, { x: area.x, y: area.y, w: area.w, lines: 3 }); else nameLabel(nr, "p1", color);
  lookRows("p1").slice(0, 4).forEach((r, i) => phoneRow(K, x, pnl.y + (i + 1) * (B + g), w, r));
  if (labelled) pText(slotName(sl), cx, ey + c(7), "hint", 13, pnl.w, "center", LOOK.MENU_LOOK.nav, 800);
  cycleButtons("p1", sl, act, pnl.x, by, B, B, pnl.x + pnl.w - B);
  if (noted || extraPlate("p1", area)) return;
  if (newItemOf("p1")?.idx === sel && newBadgeAt("p1", area, { rows: 4 })) return;   // (the badge names the item that is worn: no second name)
  const nameH = c(2) + pWrap(list[sel].name[lang], cx, area.y + c(2), "main", 15, pnl.w, 2, OUT, 900);
  newBadgeAt("p1", { ...area, y: area.y + nameH, h: area.h - nameH }, { rows: 3 });
}
// телефон: под верхней полосой — колонка игрока 1 (превью, под ним имя или «Купить» или что даёт аксессуар, 🎲; справа 5 строк нарядов)
// и колонка Большого (превью, справа имя и 🎲; под ним строки «Вид» и «Аксессуар», под ними что даёт аксессуар или подсказка); SPEC-078; на странице друзей — четыре имени в два столбца
export function wardrobePhone(f) {
  const c = cpx, { X0, X1, Y0, Y1, g, B } = f;
  if (ui.wardrobePage === "friends") {
    const y0 = Y0 + B + g;
    pLabel("👥 " + L().friends, UW / 2, y0 + c(16), "title", 26, LOOK.MENU_LOOK.friendsTitle);
    pText(L().tapToRename, UW / 2, y0 + c(44), "hint", 14, X1 - X0, "center", LOOK.MENU_LOOK.note, 700);
    const cw = (X1 - X0 - c(16)) / 2;
    for (let i = 0; i < BOT_SLOTS; i++) {
      const x = X0 + (i % 2) * (cw + c(16)), y = y0 + c(66) + Math.floor(i / 2) * (B + c(16)), look = makeLook(botOutfit(i));
      circle(x + c(20), y + B / 2 + c(4), c(17)); fillStroke(look.shirt, 3);
      circle(x + c(20), y + B / 2 - c(4), c(9)); fillStroke(look.skin, 2.5);
      nameLabel({ x: x + c(48), y, w: cw - c(48), h: B }, "bot" + (i + 1), LOOK.MENU_LOOK.ink);
    }
    return;
  }
  const cols = LOOK_TITLES();
  phoneSkinCols().forEach(col => {
    const pnl = col.panel, isBig = col.key === "big", color = cols[col.key][1];
    rr(col.x - c(6), pnl.y - c(6), col.w + c(12), Y1 - pnl.y + c(12), c(16)); fillStroke(LOOK.MENU_LOOK.panel, 3);
    ctx.clearRect(pnl.x, pnl.y, pnl.w, pnl.h);              // окошко: здесь видно 3D-превью
    ctx.lineWidth = 3; ctx.strokeStyle = OUT; ctx.strokeRect(pnl.x, pnl.y, pnl.w, pnl.h);
    lookThumbs(col.key, pnl);
    (isBig ? phoneBigColumn : phoneKidColumn)({ col, pnl, B, g, Y1, color });
  });
}

// Подпись с именем: прямоугольник-кнопка с ✏️; тап открывает поле ввода ровно на её месте
function nameLabel(rect, slot, color) {
  rr(rect.x, rect.y, rect.w, rect.h, 12); fillStroke("#f8fafc", 3);
  if (PHONE) {
    const min = cpx(LOOK.PHONE_TEXT.main);
    noteText("main", fitText(nameFor(slot) + " ✏️", rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, Math.max(min, Math.min(cpx(20), rect.h * 0.5)), rect.w - cpx(12), "center", color, 900, min));
    ui.buttons.push({ ...rect, act: () => openNameInput(rect, slot), id: "name:" + slot, onUp: true, textW: textW(nameFor(slot) + " ✏️") });
    return;
  } else fitText(nameFor(slot) + " ✏️", rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, Math.min(22, rect.h * 0.5), rect.w - 16, "center", color, 900);
  ui.buttons.push({ ...rect, act: () => openNameInput(rect, slot), id: "name:" + slot, onUp: true });
}
