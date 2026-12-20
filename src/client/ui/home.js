// SPEC-011: the home screen (SPEC-017/026): title, language and sound, Play · Story · Character. Client module (moved out of
// index.html in Phase C).

import { MAIN_WORLDS } from "../../core/config.js";
import { progress } from "../../core/economy.js";
import { worldComplete } from "../../core/progress-rules.js";
import { L, lang } from "../../i18n.js";
import { art, PAPER_BTN } from "../art.js";
import { goBack, nextLang, toggleMusic, toggleSound } from "../flow.js";
import { openMap, openShop } from "../menus.js";
import { openSettings } from "../nav.js";
import { openStory } from "../scenes.js";
import { serverChoice } from "../online/net.js";
import { openOnline } from "./online.js";
import { isNative } from "../native.js";
import { LOOK } from "../look.js";
import { ctx, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { qualityNoteDrawn, qualityNoteOn } from "../adaptive.js";
import { appUpdateHome, appUpdateWaiting, startHomeUpdate } from "../app-update.js";
import { applyUpdate, updateReady } from "../update.js";
import { fitButton, homeButton, iconGroup } from "./btnlayout.js";
import { OK } from "./ring.js";
import { fillStroke, regButton, rr } from "./draw.js";
import { drawArt, drawArtCover, drawArtFit } from "./artdraw.js";
import { menuFrame, phoneFrame, worldStarsOf } from "./menu.js";
import { fitLine, labelFit, lineRect, noteText, pLabel, plainText, scaledW } from "./text.js";
import { cpx, hudFont, minPx, px as c } from "./layout.js";
import { textW } from "./measure.js";

// ---------- SPEC-017/026: главный экран — название, язык и звук в углу, три кнопки столбиком: Играть · История · Персонаж ----------
// SPEC-026 (решение Андрея): звёзды, миры, бонусные миры, монетки и подсказка «установить на iPhone» ушли с главного (прогресс — на
// странице «Прогресс» персонажа); страница тетради menu_bg видна целиком и на телефоне — рисунки слева и справа, как на компьютере.
// звёзды основных миров (из STARS_PER_LEVEL × уровней × основных миров) и сколько основных миров пройдено целиком — страница «Прогресс»
export const mainStars = () => MAIN_WORLDS.reduce((a, w) => a + worldStarsOf(w), 0);
export const worldsFinished = () => MAIN_WORLDS.filter(w => worldComplete(w, progress)).length;
// плашка: { id, text, pic(x, y, s) — картинка слева, open }. Ширина = картинка + текст × LOOK.TEXT_TEST_SCALE + поля (шрифты CI шире)
export function homePill(id, text, h, size, min, pic, extra = {}) {
  const M = LOOK.MENU_LOOK, pad = PHONE ? cpx(M.phoneHome.pad) : M.home.pad, ps = h * 0.55, picW = pic ? ps * 1.3 + pad * 0.5 : 0;
  ctx.font = hudFont(size);
  return { id, text, h, size, min, pic, ps, picW, pad, extra, w: picW + scaledW(text) + 2 * pad };
}
// рисует плашку (текст сжимается не мельче min, потом «…»); в hudRects — { id, text, textW, …extra }
export function drawPill(p, x, y, maxW) {
  const M = LOOK.MENU_LOOK, w = Math.min(p.w, maxW), dim = p.extra.open === false;
  rr(x, y, w, p.h, p.h * 0.4); fillStroke(p.bg || (dim ? M.locked : M.pill), (c(1)) * M.pillLine, M.ink);
  if (p.pic) p.pic(x + p.pad + p.ps * 0.65, y + p.h / 2, p.ps);
  const f = fitLine(p.text, p.size, p.min, w - p.picW - 2 * p.pad);
  plainText(f.text, x + p.pad + p.picW, y + p.h / 2 + 1, f.sz, p.ink || (dim ? M.lockedInk : M.ink));
  if (PHONE) noteText("main", f.sz);
  const rect = { id: p.id, x, y, w, h: p.h, text: f.text, textW: p.picW + f.w + 2 * p.pad, ...p.extra };
  ui.hudRects.push(rect);
  return rect;
}
// SPEC-017: кнопки главного экрана — первая крупная («Играть»), остальные под ней; key — клавиши, pad — кнопки геймпада.
// Одно место для обеих раскладок и для клавиатуры/геймпада (SPEC-013 добавит сюда «Онлайн»). SPEC-026: «Магазин» стал «Персонажем»
// (та же клавиша B и кнопка Y; id «home:shop» прежний — переименовано только то, что видит игрок); icon — картинка слева от надписи
// (SPEC-027: 28_menu_icons; не загрузилась — прежняя 21_icons_ui, ART_FALLBACK), emoji — вместо неё, когда картинок нет
const homeActions = () => {
  const M = LOOK.MENU_LOOK;
  return [
    { id: "home:play", icon: "menu_play", emoji: "▶ ", text: L().play, color: M.play, act: openMap, keys: OK, pad: [0, 9] },
    { id: "home:story", icon: "menu_story", emoji: "📖 ", text: L().story, color: M.storyBtn, act: () => openStory(), keys: ["KeyS"], pad: [2] },
    { id: "home:shop", icon: "menu_character", emoji: "🎒 ", text: L().character, color: M.shop, act: () => openShop("home", "progress"), keys: ["KeyB"], pad: [3] },
    { id: "home:online", icon: "menu_online", emoji: "👥 ", text: L().online, color: M.friends, act: openOnline, keys: ["KeyO"], pad: [4] }   // SPEC-013: Online (O, LB)
  ].filter(a => a.id !== "home:online" || serverChoice().url);   // SPEC-050 AC 2: no server for this mode (the live site until SPEC-014) — no Online button, and its key and pad button do nothing
};
// маленькие значки настроек (справа, w × h), звука (слева от них), музыки (ещё левее) и языка (самый левый, langW × h); x1 — правый край. SPEC-047: два переключателя — 🎵 музыка и 🔊 звуки; выключенный зачёркнут
// SPEC-020: с картинками — круглые значки 21_icons_ui; у языка рядом с глобусом код языка. SPEC-075: самый правый — шестерёнка «Настройки» (на бежевом круге картинки, как звук)
// a round picture button of the corner (the sound and settings icons: the picture carries its own beige badge): the picture and the button over it; no picture — the plain button with `face` (o: pic, text, face, act, id)
function cornerIcon(r, o) {
  if (drawArtFit(o.pic, r.x + r.w / 2, r.y + r.h / 2, Math.min(r.w, r.h) * 1.05)) regButton(r.x, r.y, r.w, r.h, o.text, o.act, o.id, Math.min(r.w, r.h));
  else fitButton(r.x, r.y, r.w, r.h, o.face, LOOK.MENU_LOOK.icon, o.act, "small").id = o.id;
}
function homeIcons(x1, y, langW, w, h) {
  const M = LOOK.MENU_LOOK, gap = PHONE ? cpx(LOOK.BTN.gap) : M.home.gap, gx = x1 - w, sx = gx - gap - w, sound = ui.sfx ? "🔊" : "🔇";
  cornerIcon({ x: gx, y, w, h }, { pic: "ui_gear", text: L().settings, face: "⚙", act: openSettings, id: "home:settings" });
  cornerIcon({ x: sx, y, w, h }, { pic: ui.sfx ? "ui_sound_on" : "ui_sound_off", text: sound, face: sound, act: toggleSound, id: "home:sound" });
  // the music switch (SPEC-049: ui_music_on, and ui_music_off — the note crossed out in its own picture; no picture yet: the emoji, crossed out with a red stroke when off)
  const mx = sx - gap - w, K = M.home.musicIcon, mus = ui.music ? "ui_music_on" : "ui_music_off";
  if (art(mus)) {
    // the note has no round badge of its own like the globe and the sound icon: a disc of their beige (M.badge, SPEC-075) with a thin ink ring (K.disc, K.discLine), the note inside (K.noteK)
    const dm = Math.min(w, h), cx = mx + w / 2, cy = y + h / 2;
    ctx.save(); ctx.fillStyle = M.badge; ctx.strokeStyle = M.ink; ctx.lineWidth = Math.max(K.discLineMin, dm * K.discLine);
    ctx.beginPath(); ctx.arc(cx, cy, dm * K.disc / 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
    drawArtFit(mus, cx, cy, dm * K.noteK);
    regButton(mx, y, w, h, "🎵", toggleMusic, "home:music", dm);
  } else {
    fitButton(mx, y, w, h, "🎵", M.icon, toggleMusic, "small").id = "home:music";
    if (!ui.music) {
      ctx.save(); ctx.strokeStyle = K.ink; ctx.lineWidth = Math.max(K.lineMin, h * K.line); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(mx + w * K.x0, y + h * K.y0); ctx.lineTo(mx + w * K.x1, y + h * K.y1); ctx.stroke(); ctx.restore();
    }
  }
  const lx = mx - gap - langW, code = lang.toUpperCase();
  if (art("ui_globe")) {
    // the globe (it gives way first, down to 0.6 of the height) and the code, centred in the button with btnlayout's padding at both ends
    const { size, tw } = iconGroup({ x: lx, y, w: langW, h }, { icon: "ui_globe", ic: h, icMin: h * 0.6, text: code, role: "small", ink: M.ink });
    Object.assign(regButton(lx, y, langW, h, "🌐 " + code, nextLang, "home:lang", tw), { size, role: "small" });
  } else fitButton(lx, y, langW, h, "🌐 " + code, M.icon, nextLang, "small").id = "home:lang";
}
// SPEC-114: the Android app's exit button (top left, opposite the corner icons): it asks "Leave the game?" the way the system Back and Escape do (ui.homeBack, back.js: one dialog, one way out); the web has none
function homeExit(x, y, w, h) {
  if (isNative()) fitButton(x, y, w, h, "🚪 " + L().exit, LOOK.MENU_LOOK.back, () => ui.homeBack?.(), "small").id = "home:exit";
}
// the corners: the icons at the top right, the app's exit button at the top left (a phone: the frame's corners; a computer: the screen's with the page picture, else the card's)
function homeCorners(f, bg) {
  const D = LOOK.MENU_LOOK.home;
  if (PHONE) { const H = LOOK.MENU_LOOK.phoneHome; homeIcons(f.X1, f.Y0, c(H.langW), f.B, f.B); homeExit(f.X0, f.Y0, c(H.exitW), f.B); return; }
  const y = bg ? D.iconPad : D.y + D.iconPad;
  homeIcons(bg ? UW - D.iconPad : f.x + D.w - D.iconPad, y, D.langW, D.iconW, D.iconH);
  homeExit(bg ? D.iconPad : f.x + D.iconPad, y, D.exitW, D.iconH);
}
// keys and pad buttons of the home screen: the column's buttons (Enter / A Play, S / X Story, B / Y Character, O / LB Online), G / Back — Settings, pad B — as Escape (SPEC-033); true: a press sound goes with it
export function homeKey(code) {
  const act = homeActions().find(q => q.keys.includes(code))?.act ?? (code === "KeyG" ? openSettings : null);
  act?.();
  return !!act;
}
export function homePad(b) {
  const act = homeActions().find(q => q.pad.includes(b))?.act ?? (b === LOOK.PAD_SETTINGS ? openSettings : null);
  if (act) act(); else if (b === 1) goBack();
  return !!act;
}
// SPEC-038 AC 5: плашка внизу главного экрана (жёлтая бумажка): целиком, шире не LOOK.UPDATE_NOTE.maxW экрана; нажатие — n.act. Две плашки — друг над другом. «Готова новая версия» (applyUpdate, update.js: рабочий воркер берёт
// управление и страница перезагружается); SPEC-075: «Картинка упрощена…» (откроет Настройки на строке «Картинка»), с глазами слева
// the same yellow note for both: the web's (a newer service worker, a tap reloads) and the app's (SPEC-097: a verified game bundle waits; a tap flushes the saves and switches to it, only here on the home screen;
// a press that did not work says so in the note's words, and the next tap tries again)
function updateNote() {
  const app = appUpdateWaiting();
  if (!app && !updateReady()) return null;
  return { id: "home:update", text: app && appUpdateHome().phase === "failed" ? L().updateAgain : L().updateReady, act: app ? () => startHomeUpdate(() => mode === "home") : applyUpdate };
}
const homeNotes = () => {   // (top to bottom)
  const all = [
    qualityNoteOn() && { id: "home:quality", text: L().qualityNote, act: () => openSettings("picture"), pic: (x, y, s) => drawArtFit("ui_eyes", x, y, s) },
    updateNote()
  ].filter(Boolean);
  return PHONE ? all.slice(-1) : all;   // SPEC-097: a phone has room under the buttons for one note: the new version's (the lowest) wins, the picture note waits
};
function drawNote(n, y, h) {
  if (n.id === "home:quality") qualityNoteDrawn();
  const U = LOOK.UPDATE_NOTE, p = homePill(n.id, n.text, h, PHONE ? cpx(U.phoneSize) : U.size, PHONE ? minPx("main") : U.min, n.pic);
  p.bg = U.bg; p.ink = U.ink;
  const w = Math.min(p.w, UW * U.maxW), x = UW / 2 - w / 2;
  const r = drawPill(p, x, y, w);
  regButton(x, y, w, h, r.text, n.act, n.id, r.textW);
}
// одна раскладка для компьютера и телефона (SPEC-026): фон — страница menu_bg «cover» (лишнее срезается поровну), значки в углу,
// по центру столбиком логотип и три кнопки (не шире col экрана); тесно по высоте — сначала ниже логотип, потом кнопки (не ниже 44 CSS px)
export function drawHome() {
  const M = LOOK.MENU_LOOK, H = PHONE ? M.phoneHome : M.home, D = M.home, img = art("menu_bg");
  let bg = null;
  if (drawArtCover("menu_bg", 0, 0, UW, UH)) { const k = Math.min(img.naturalWidth / UW, img.naturalHeight / UH), w = UW * k / img.naturalWidth; bg = { x: (1 - w) / 2, w }; }
  // без картинки фона — бумажная карточка, как раньше (значки — в её углу)
  const f = PHONE ? phoneFrame(!bg) : menuFrame(D, !bg);
  // SPEC-038 AC 5: «Готова новая версия» (SPEC-075: и «Картинка упрощена») — плашки внизу по центру, нижняя — новая версия; колонке остаётся место над ними
  const U = LOOK.UPDATE_NOTE, notes = homeNotes(), oneH = PHONE ? cpx(U.phoneH) : U.h, noteH = notes.length ? notes.length * oneH + (notes.length - 1) * c(U.gap) : 0, noteGap = noteH ? c(U.gap) : 0;
  const top = PHONE ? f.Y0 : bg ? D.top : D.y + D.top, edge = PHONE ? f.Y1 : bg ? UH - D.top : D.y + D.h - D.top, bottom = edge - noteH - noteGap;
  homeCorners(f, bg);
  const acts = homeActions(), gap = PHONE ? f.g : D.btnGap, minH = PHONE ? f.B : D.subH, colW = Math.min(UW * H.col, PHONE ? c(H.colMax) : D.colW);
  const logo = art("logo"), ratio = logo ? logo.naturalWidth / logo.naturalHeight : 4;
  let lh = logo ? (PHONE ? c(LOOK.PAPER.phoneLogoH) : LOOK.PAPER.logoH) : (PHONE ? c(H.titleSize) : D.titleSize) * 1.3;
  let playH = c(H.playH), subH = c(H.subH);
  const need = () => lh + c(H.logoGap) + playH + (acts.length - 1) * (gap + subH), room = bottom - top;
  if (logo && need() > room) lh = Math.max(PHONE ? c(H.logoMin) : D.titleSize, lh - (need() - room));
  if (need() > room) subH = Math.max(minH, subH - (need() - room) / (acts.length - 1));
  if (need() > room) playH = Math.max(minH, playH - (need() - room));
  const titleW = Math.min(colW * D.logoW, UW * D.logoBand);               // логотип не шире колонки с запасом и середины экрана
  if (logo) lh = Math.min(lh, titleW / ratio);
  let y = top + Math.max(0, (room - need()) / 2);
  if (logo) {                                                              // SPEC-020: нарисованное название
    const lw = lh * ratio;
    drawArt("logo", UW / 2 - lw / 2, y, lw, lh);
    ui.hudRects.push({ id: "home:title", x: UW / 2 - lw / 2, y, w: lw, h: lh, text: "BeBeBe Atrapar" });
  } else {
    const sz = PHONE ? pLabel("BeBeBe Atrapar", UW / 2, y + lh / 2, "title", H.titleSize, M.title, "center", titleW)
      : labelFit("BeBeBe Atrapar", UW / 2, y + lh / 2, D.titleSize, titleW, M.title, "center", 24).sz;
    ctx.font = hudFont(sz);
    lineRect("home:title", { text: "BeBeBe Atrapar", sz, w: Math.min(titleW, textW("BeBeBe Atrapar")) }, UW / 2, y + lh / 2);
  }
  y += lh + c(H.logoGap);
  const x = UW / 2 - colW / 2;
  const btns = [];
  acts.forEach((a, i) => {
    const h = i ? subH : playH;
    const q = homeButton(x, y, colW, h, a, i ? "homeSub" : "homePlay");
    if (q) btns.push(q);
    y += h + gap;
  });
  notes.forEach((n, i) => drawNote(n, edge - oneH * (notes.length - i) - c(U.gap) * (notes.length - 1 - i), oneH));   // (the last one is the lowest)
  ui.homeInfo = { bg, col: { x, w: colW }, paper: acts.map(a => PAPER_BTN[a.color]), colors: acts.map(a => a.color), buttons: btns, notes: notes.map(n => n.id) };
}
