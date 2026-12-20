// SPEC-039: the geometry of the screen layers — the HUD and menu boxes as functions of the screen size (UW, UH, CSS_W, PHONE) and LOOK,
// with no drawing (only the team's size and a text measure for the chips): CSS px → UI px (cpx), the phone's top bar, mini-map and team chips, the
// menu frame, the Character screen's columns, the phone's wardrobe columns. The 3D camera (it keeps the hero out from under the HUD)
// and the 3D previews (they sit in the menu boxes) read it, and so do the 2D screens that draw into the same boxes — one source, no
// import of the UI by the 3D. Client module.
import { G } from "../../core/active.js";
import { CFG } from "../../core/config.js";
import { L, lang } from "../../i18n.js";
import { LOOK } from "../look.js";
import { ctx, PHONE, UH, UW, CSS_W } from "../screen.js";
import { mode } from "../state.js";
import { textW } from "./measure.js";

// ---------- CSS px → UI px и шрифт интерфейса ----------
// CSS px → UI px: на телефоне кнопки и шрифты задаются в CSS px (под палец), рисуем в UI px
export const cpx = n => n * UW / CSS_W;
export const px = n => (PHONE ? cpx(n) : n);   // a size in CSS px on a phone, in UI px on a desktop
export const btnGap = () => px(LOOK.BTN.gap);   // the gap between two buttons (SPEC-064: the one)
export const minPx = cat => cpx(LOOK.PHONE_TEXT[cat]);   // самый мелкий текст этого вида в UI px
export const hudFont = sz => `900 ${sz}px system-ui, "Segoe UI", "Arial Rounded MT Bold", Arial, sans-serif`;
export const textFont = (weight, sz) => `${weight} ${sz}px system-ui, "Segoe UI", sans-serif`;   // the font of plain text (a paragraph, a note)

// ---------- Телефон: мини-карта, верхняя полоса, кружки команды ----------
export const showMinimap = () => PHONE && (mode === "play" || mode === "pause");
// правый верхний угол, ширина MINIMAP_W от ширины интерфейса, 3:2 (как карта 30×20)
export function minimapRect() {
  const m = LOOK.MINIMAP_MARGIN, w = Math.round(UW * LOOK.MINIMAP_W), h = w * 2 / 3;
  return { x: UW - m - w, y: m, w, h };
}
// геометрия верхней полосы и кружков команды телефона (их же обходят камера и стрелки)
export const phoneTopBar = () => cpx(6) + cpx(LOOK.PHONE_BTN_MIN);
// кружок не уже любой своей метки («Я», «Б», 1, 2, счёт лежащего, z, !) самым мелким шрифтом подсказок с запасом PHONE_CHIP_FONT
// на более широкие шрифты (SPEC-029: шрифты CI и iPhone шире — «Me» не влезал в 30 CSS px). Запас постоянный, не от
// LOOK.TEXT_TEST_SCALE: раскладка (камера, надпись уровня) не меняется, пока тест расширяет шрифт. Метки — от языка, не от состояния
let chipCache = { key: "", d: 0 };
function chipDiameter() {
  const key = [lang, cpx(1)].join(":");                    // мерка — один раз на язык и размер UI
  if (chipCache.key === key) return chipCache.d;
  const f = ctx.font;
  ctx.font = hudFont(minPx("hint"));
  const need = Math.max(...[L().me, L().botChip, "1", "2", "88", "z", "!"].map(t => textW(t))) * LOOK.PHONE_CHIP_FONT;
  ctx.font = f;
  chipCache = { key, d: Math.max(cpx(30), need + cpx(4)) };
  return chipCache.d;
}
export function teamRect() {
  const mm = minimapRect(), cd = chipDiameter(), cw = cd + cpx(3), w = G.littles.length * cw + cpx(10), h = cd + cpx(8);
  return { x: mm.x + mm.w - w, y: mm.y + mm.h + btnGap(), w, h, cd, cw };
}

// SPEC-110: the three little houses of the rests — under the team's chips, right-aligned with them. Shown in a level (not in a practice game): the game's `rests` of `CFG.REST_LIMIT`
export const showRests = () => !G.tutorialGame && (mode === "play" || mode === "pause");
export function housesRect() {
  const H = LOOK.HOUSES, n = CFG.REST_LIMIT;
  if (PHONE) {
    const tr = teamRect(), cell = cpx(H.phone.cell), w = n * cell + 2 * cpx(H.pad);
    return { x: tr.x + tr.w - w, y: tr.y + tr.h + btnGap(), w, h: cpx(H.phone.h), cell };
  }
  const tr = deskTeamRect(), w = n * H.desk.cell + 2 * H.pad;
  return { x: tr.x + tr.w - w, y: tr.y + tr.h + H.desk.gap, w, h: H.desk.h, cell: H.desk.cell };
}
// the bottom of the top right corner of the phone screen (the chips, and the houses when they show): the camera and the edge arrows keep the hero out from under it
export const cornerBottom = () => { const tr = teamRect(), h = housesRect(); return showRests() ? h.y + h.h : tr.y + tr.h; };

// SPEC-048 AC 8: the team's chips plate of the desktop HUD (top right): the chips are CHIP_W wide, 7 px of plate on each side
export function deskTeamRect() {
  const w = G.littles.length * LOOK.HUD_PLATE.chipW + 14;
  return { x: UW - w - 10, y: 8, w, h: 34 };
}
// места экрана, где героя не видно: верхняя полоса и угол мини-карты с кружками (pad — запас);
// sides — ещё полосы у левого и правого края (для камеры: герой с именем целиком на экране)
export function phoneOccluders(pad = 0, sides = 0) {
  const mm = minimapRect(), tr = teamRect(), top = phoneTopBar(), bottom = cornerBottom();
  // ways — куда камере уводить героя из-под этого места, по порядку: сначала первый, второй — когда первый упёрся
  const r = [{ x: -1e4, y: -1e4, w: 2e4, h: 1e4 + top + pad, ways: ["down"] },
    { x: Math.min(mm.x, tr.x) - pad, y: -1e4, w: 2e4, h: 1e4 + bottom + pad, ways: ["down", "left"] }];   // SPEC-010: кружки шире маленькой мини-карты
  if (sides) r.push({ x: -1e4, y: -1e4, w: 1e4 + sides, h: 2e4, ways: ["right"] }, { x: UW - sides, y: -1e4, w: 2e4, h: 2e4, ways: ["left"] });
  return r;
}

// ---------- Рамки экранов меню и колонки Персонажа ----------
// SPEC-064 AC 6: a card's content box — the paper minus its line minus LOOK.CARD.pad (a phone: phonePad, CSS px). The ONE place that says how far from the edge of a card its rows and buttons start:
// the frames below, the level and tip cards and the end cards take their insets from here; drawCard (paper.js) draws the paper and returns this box
export const cardInset = () => (PHONE ? cpx(LOOK.CARD.border + LOOK.CARD.phonePad) : LOOK.CARD.border + LOOK.CARD.pad);
export const cardBox = (x, y, w, h) => { const i = cardInset(); return { x: x + i, y: y + i, w: w - 2 * i, h: h - 2 * i }; };
// SPEC-039: the geometry of a menu screen's frame, without drawing it (menuFrame / phoneFrame of menu.js draw the card on top of it)
export function phoneFrameGeom() {
  const m = cpx(8), c = cardBox(m, m, UW - 2 * m, UH - 2 * m);
  return { X0: c.x, X1: c.x + c.w, Y0: c.y, Y1: c.y + c.h, g: btnGap(), B: cpx(LOOK.PHONE_BTN_MIN) };
}
/** @param {any} [box] */
export function menuFrameGeom(box = LOOK.MENU_LOOK.frame) {
  if (PHONE) return phoneFrameGeom();
  const F = LOOK.MENU_LOOK.frame, x = UW / 2 - box.w / 2, c = cardBox(x, box.y, box.w, box.h);
  return { X0: c.x, X1: c.x + c.w, Y0: c.y, Y1: c.y + c.h, g: btnGap(), B: F.B, x, y: box.y, w: box.w, h: box.h };
}
// наряды: колонка игрока 1 (шире: 4 строки нарядов) и колонка Большого; окошки 3D-превью
// SPEC-017: под верхней полосой магазина (вкладки), без заголовков колонок — имя на подписи под превью
export function phoneSkinCols() {
  const { X0, X1, Y0, g, B } = phoneFrameGeom(), gap = cpx(16), inner = X1 - X0 - gap, w1 = inner * 0.62, w2 = inner - w1;
  const pv = cpx(LOOK.MENU_LOOK.wardrobe.preview), py = Y0 + B + g + cpx(6);
  return [
    { key: "p1", x: X0, w: w1, panel: { x: X0, y: py, w: pv, h: pv } },
    { key: "big", x: X0 + w1 + gap, w: w2, panel: { x: X0 + w1 + gap, y: py, w: pv, h: pv * LOOK.MENU_LOOK.wardrobe.bigK } }   // SPEC-078: at the column's left and lower (his two rows and the name need the room), the line about his accessory beside it
  ];
}
// раскладка: три колонки под вкладками (компьютер — до ряда «Готово»): слева вид и имя игрока 1, посередине
// звёзды и миры, справа рюкзак, улучшения, гардероб; preview — окошко 3D-вида (его же берёт skinPanels для рендера)
export function progressGeom() {
  const L0 = LOOK.MENU_LOOK.progress, P = PHONE ? L0.phone : L0, c = px;
  let x0, x1, y0, y1, B;
  if (PHONE) { const f = phoneFrameGeom(); x0 = f.X0; x1 = f.X1; y0 = f.Y0 + f.B + f.g; y1 = f.Y1; B = f.B; }
  else { const f = menuFrameGeom(); x0 = f.X0; x1 = f.X1; y0 = LOOK.MENU_LOOK.tabRow.y + LOOK.MENU_LOOK.tabRow.h + btnGap(); y1 = L0.bottom; B = f.B; }
  const g = c(P.gap), lw = c(P.left), rest = x1 - x0 - lw - 2 * g, mw = rest * P.mid, h = y1 - y0, pv = Math.min(lw, c(P.pv));
  return { P, c, g, B, left: { x: x0, y: y0, w: lw, h }, mid: { x: x0 + lw + g, y: y0, w: mw, h }, right: { x: x0 + lw + 2 * g + mw, y: y0, w: rest - mw, h },
    card: { x: x0 - c(P.frame), y: y0, w: lw + 2 * c(P.frame), h: pv + c(P.nameH) + 3 * c(P.frame) },   // SPEC-089: the portrait's card starts at the top of the page; the picture and the name sit in it
    preview: { x: x0 + (lw - pv) / 2, y: y0 + c(P.frame), w: pv, h: pv } };
}
