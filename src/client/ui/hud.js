// SPEC-011: the in-game HUD on a computer (drawHUD), the shared HUD texts, the rescue-kit and heard hints, the kiss and kit
// buttons, the level banner (drawBanner, placePhoneBanner). Client module.

import { CFG, TAU } from "../../core/config.js";
import { clamp } from "../../core/util.js";
import { canAct, inSafe } from "../../core/world.js";
import { L } from "../../i18n.js";
import { art, artInset, HEART_ART } from "../art.js";
import { bannerAlpha, canKitNow, gloveLeft, kitHintOn, myHeroes, pauseGame, pressKiss, pressKit } from "../level.js";
import { chipName } from "../devices.js";
import { foundBannerOn } from "../finds.js";
import { LOOK } from "../look.js";
import { nameOf, typedName } from "../names.js";
import { P_COLORS } from "../outfits.js";
import { drawMeetPicture, meetTipOn, meetTipText } from "../tips.js";
import { CSS_W, ctx, fullscreenShown, isTouch, OUT, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { camHero, toScreen } from "../three/camera.js";
import { tutorialSkip } from "../tutorial.js";
import { tutorialHintOn, tutorialHintText } from "../tutorial-data.js";
import { btnWide, fitButton } from "./btnlayout.js";
import { circle, discPicture, drawKiss, drawKit, drawSticks, fillStroke, hpHeart, iconButton, itemPicture, nameTagH, platePicture, playerNameTag, rr, tagFit, toggleFullscreen } from "./draw.js";
import { drawArtFit, emojiAt, fillT } from "./artdraw.js";
import { fitText, fmtTime, fz, label, labelFit, labelPicture, noteRows, noteText, SCALED } from "./text.js";
import { cpx, deskTeamRect, hudFont, minimapRect, minPx, phoneTopBar } from "./layout.js";
import { G } from "../../core/active.js";
import { gloveOf, invOf } from "../../core/rules.js";
import { bellPhase } from "../../core/tricks/bell.js";
import { textW } from "./measure.js";
import { drawRainPlate } from "./rain.js";
import { drawHouses } from "./houses.js";

// Сердечко i в полоске: 1 — целое, 0.5 — половинка, 0 — пустое
export const heartFill = (i, hp) => clamp(hp - i, 0, 1);
// SPEC-048: how far the visible edge of a heart cloud reaches to the right of its centre (the cloud picture is fitted into a square of
// max(size, step) × PAPER.heart and has a transparent margin of artInset(…).r of its width; the code-drawn heart is `size` wide). The anger plate ends
// this far after the last cloud plus the padding it has on the left of its text, so the two paddings are equal
export function cloudHalf(size, step) {
  const name = HEART_ART[2], img = art(name);
  if (!img) return size / 2;
  const w = img.naturalWidth * Math.max(size, step) * LOOK.PAPER.heart / Math.max(img.naturalWidth, img.naturalHeight);
  return w * (0.5 - artInset(name).r);
}
// ---------- Общие тексты HUD (компьютер и телефон) ----------
// the first seconds' line about swiping (touch); not in the lesson: its finger shows it (SPEC-126)
export const swipeNoteOn = () => G.stats.time < 5 && !G.tutorialGame && !meetTipOn();   // SPEC-127: not under a tip, they would cover the lower field
// SPEC-022: подпись злости: «Злость папы»; набранное имя — «<имя> злится» (на всех уровнях, и у боссов)
export const angerLabel = () => (typedName("big") ? L().angerOf(typedName("big")) : L().anger);
export const timerText = () => { if (G.tutorialGame) return L().tut.practice; const s = Math.floor(G.stats.time); return `${L().lvShort} ${G.level}  ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };   // SPEC-029: в тренировке — «Тренировка»
// кружок команды: секунды до «домой» у упавшего, «z» у отдыхающего, иначе метка игрока или бота
export const chipText = l => l.state === "down" ? (G.tutorialGame ? "!" : String(Math.ceil(l.downTimer))) : l.state === "home" || l.state === "rest" ? "z" : l.kind === "player" ? chipName(l) : L().botChip;
// SPEC-036: кружок упавшего, которому помогают (таймер стоит): зелёный с тёмной цифрой; записывается в downDrawn (для тестов)
export const chipFill = l => l.state === "ok" ? l.look.shirt : l.state === "down" && l.helped ? LOOK.HELPED_LOOK.chip : "#9ca3af";
export const chipInk = l => l.state === "down" ? (l.helped ? LOOK.HELPED_LOOK.chipInk : "#fecaca") : "#fff";
export const noteChip = l => { if (l.state === "down") ui.downDrawn.push({ kind: "chip", id: l.id, helped: !!l.helped, color: chipFill(l) }); };
export const restText = l => "💤 " + L().resting(nameOf(l), fmtTime(Math.max(0, l.state === "rest" ? l.restTimer : CFG.REST_TIME)));

export function drawHUD(t) {
  // SPEC-022: злость папы (подпись + облачка-сердечки); полоска не налезает на таймер в центре
  const many = G.big.maxHp > 8, lots = G.big.maxHp > 12, hStep = lots ? 15 : many ? 17 : 21, hSize = lots ? 13 : many ? 15 : 18;   // много облачек — плотнее, чтобы влезла подпись
  // SPEC-048: the plate is 8 px (the left padding, 18 − 10) wider than the last cloud's visible edge, and never reaches the timer's plate (6 px gap)
  const bigName = angerLabel(), lastOff = (G.big.maxHp - 1) * hStep, half = cloudHalf(hSize, hStep), HP = LOOK.HUD_PLATE, padX = HP.padDesk, timerX = UW / 2 - 95;
  ctx.font = hudFont(15);
  const nameW = Math.max(HP.minName, Math.min(textW(bigName), timerX - HP.gapNext - padX - half - lastOff - 18 - 18));
  const hx = 18 + nameW + 18, hpW = hx + lastOff + half + padX - 10;
  rr(10, 8, hpW, 34, 14); fillStroke("rgba(255,255,255,.8)", 3);
  const bf = labelFit(bigName, 18, 25, 15, nameW, "#9b2c3a", "left");
  ui.hudRects.push({ id: "hearts", x: 10, y: 8, w: hpW, h: 34, label: bf.text, labelX: 18, labelW: bf.w, lastX: hx + lastOff, cloud: Math.max(hSize, hStep) * LOOK.PAPER.heart });   // SPEC-022: + подпись злости; SPEC-048: where the last cloud is (the test measures its edge)
  for (let i = 0; i < G.big.maxHp; i++) hpHeart(hx + i * hStep, 25 - hSize / 2 - 1, hSize, heartFill(i, G.big.hp), hStep);

  const chipW = LOOK.HUD_PLATE.chipW, { x: x0, w: totalW } = deskTeamRect();
  rr(x0, 8, totalW, 34, 14); fillStroke("rgba(255,255,255,.8)", 3);
  G.littles.forEach((l, i) => {
    const cx = x0 + 7 + i * chipW + chipW / 2, cy = 25;
    ctx.globalAlpha = l.state === "home" || l.state === "rest" ? 0.45 : 1;
    circle(cx, cy, 11); fillStroke(chipFill(l), 2.5); noteChip(l);
    ctx.globalAlpha = 1;
    const down = l.state === "down", zz = l.state === "home" || l.state === "rest";
    label(chipText(l), cx, cy, down ? 11 : zz ? 12 : l.kind === "player" && G.players === 1 ? 8 : 10, chipInk(l));
  });

  drawHouses();   // SPEC-110: the team's rests under the chips
  const mine = myHeroes(), hero = mine[0];
  const gls = mine.map(l => gloveOf(l.id)).filter(Boolean);
  const inv = hero ? invOf(hero) : { kisses: 0, kits: 0 }, kinds = [...new Set(gls)], showKiss = !isTouch && inv.kisses > 0, showKit = !isTouch && inv.kits > 0;
  if (kinds.length || showKiss || showKit) {               // сколько сильных обнимашек, поцелуев и спасалок осталось
    const n = kinds.length + (showKiss ? 1 : 0) + (showKit ? 1 : 0);
    rr(10, 48, 20 + n * 70, 34, 14); fillStroke("rgba(255,255,255,.8)", 3);
    kinds.forEach((k, i) => { itemPicture(k, 30 + i * 70, 65, 26, true); label("×" + gloveLeft(hero, k), 58 + i * 70, 65, 16, OUT); });
    if (showKiss) { const i = kinds.length; drawArtFit("item_kiss", 30 + i * 70, 65, 34) || drawKiss(30 + i * 70, 67, 26); label("×" + inv.kisses, 58 + i * 70, 65, 16, OUT); }
    if (showKit) { const i = kinds.length + (showKiss ? 1 : 0); drawArtFit("icon_bandaid", 30 + i * 70, 65, 32) || drawKit(30 + i * 70, 65, 30); label("×" + inv.kits, 58 + i * 70, 65, 16, OUT); }
  }
  // кнопка игрока: 💋, а пока он лежит, хромает домой или отдыхает и спасалки есть — 🩹 на том же месте (SPEC-007)
  if (isTouch && mode === "play") for (const l of mine) {
    const pi = l.id;
    if (canKitNow(l)) kitButton(pi, t); else if (invOf(l).kisses > 0) kissButton(pi);
    tiptoeButton(pi, t);                                   // SPEC-032: 👣 рядом
  }
  rr(UW / 2 - 95, 8, 110, 34, 14); fillStroke("rgba(255,255,255,.8)", 3);
  label(timerText(), UW / 2 - 40, 25, 14, OUT);
  drawBellHud(UW / 2 - 95, 48, 110, 34, 14, t, 14, 9);                       // SPEC-042: the school bell under the timer
  drawRainPlate(UW / 2 - 95, 48, 110, 34, 14, 14, 9);                        // SPEC-051: in the coin rain the bell's place shows the rain count
  drawFreeze(UW / 2, 92, 220, 54, 22, 32, 14);
  iconButton("round_pause", UW / 2 + 22, 8, 40, 34, "II", "#64748b", () => { pauseGame(); }, 16).id = "hud:pause";
  if (fullscreenShown()) iconButton("ui_fullscreen", UW / 2 + 68, 8, 40, 34, "⛶", "#64748b", toggleFullscreen, 18).onUp = true;   // на iPhone нет Fullscreen API; SPEC-025: на отпускании (жест)
  // SPEC-029: в тренировке — маленькая «Пропустить» справа от кнопок (обучение целиком; то же есть в паузе)
  if (G.tutorialGame && mode === "play") { const skip = "⏭ " + L().sceneSkip; fitButton(UW / 2 + (fullscreenShown() ? 114 : 68), 8, btnWide(34, skip, "small", 34), 34, skip, LOOK.MENU_LOOK.back, tutorialSkip, "small").id = "tutorial:skip"; }

  drawSticks();
  if (isTouch && swipeNoteOn()) {
    label(G.players === 2 ? L().touch2 : L().touch1, UW / 2, UH - 26, 18, "#fff");
  }
  const resting = G.littles.filter(l => l.kind === "player" && (l.state === "home" || l.state === "rest"));
  resting.forEach((l, i) => {
    rr(UW / 2 - 230, UH - 58 - i * 44, 460, 38, 14); fillStroke("rgba(30,41,59,.75)", 3);
    fitText(restText(l), UW / 2, UH - 39 - i * 44, 17, 440, "center", "#e0e7ff", 800);
  });
  if (kitHintOn()) drawKitHint(UW / 2 - 230, UH - 58 - resting.length * 44, 460, 38, 14, () => {}, 18, 9);   // над плашками «отдыхает»
  // SPEC-019: ещё выше; в первые секунды на сенсорном экране — и над подписью «води пальцем»
  if (noticeOn()) drawNotice({ x: UW / 2 - 300, bottom: UH - 20 - (resting.length + (kitHintOn() ? 1 : 0)) * 44 - (isTouch && swipeNoteOn() ? 30 : 0), w: 600, size: 18, min: 12, pad: 12 }, LOOK.TIP_LOOK.pic);
  if (tutorialHintOn()) ui.tutorialHintRect = hintPlate("tutorialHint", tutorialHintText(), { x: UW / 2 - 300, bottom: UH - 20, w: 600, size: 18, min: 12, pad: 12 });   // SPEC-029
}

// ---------- SPEC-042: the school bell in the HUD ----------
// a code-drawn bell (gold, a clapper), swung by `ang` rad around its hook at (cx, cy); size = its height in px
function drawBellIcon(cx, cy, size, ang) {
  const BL = LOOK.BELL_LOOK, k = size / 20;
  ctx.save(); ctx.translate(cx, cy - size * 0.45); ctx.rotate(ang); ctx.translate(0, size * 0.45);
  if (drawArtFit("ui_bell", 0, 0, size * 1.2)) { ctx.restore(); return; }   // the picture of sheet 37 (the code-drawn bell below is its fallback)
  ctx.beginPath();
  ctx.moveTo(-9 * k, 8 * k); ctx.quadraticCurveTo(-8 * k, -2 * k, -5 * k, -6 * k); ctx.quadraticCurveTo(0, -12 * k, 5 * k, -6 * k);
  ctx.quadraticCurveTo(8 * k, -2 * k, 9 * k, 8 * k); ctx.closePath();
  ctx.fillStyle = BL.gold; ctx.fill(); ctx.lineWidth = Math.max(1.5, 2 * k); ctx.strokeStyle = OUT; ctx.lineJoin = "round"; ctx.stroke();
  ctx.beginPath(); ctx.arc(0, 11 * k, 2.6 * k, 0, TAU); ctx.fillStyle = BL.clapper; ctx.fill(); ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -10 * k, 1.8 * k, 0, TAU); ctx.fillStyle = BL.clapper; ctx.fill();
  ctx.restore();
}
// the bell's plate (x, y, w, h): hidden when the bell is quiet; the warning — a shaking bell and the seconds left (2, 1); the ring — a swinging bell
// and "Freeze!". t — the frame's visual time. Returns the plate's rect for the probe (ui.bellRect) or null. text size and minimum are the caller's
// (the phone's fit rules)
export function drawBellHud(x, y, w, h, r, t, size, min, phone = false) {
  const T = G.trick;
  ui.bellRect = null;
  if (!T || T.name !== "bell" || G.big.kind) return null;
  const { phase, left } = bellPhase(T.t);
  if (phase === "idle") return null;
  const BL = LOOK.BELL_LOOK, ring = phase === "ring", ang = Math.sin(t * (ring ? BL.ringHz : BL.warnHz)) * (ring ? BL.ringSwing : BL.warnSwing);
  platePicture({ x, y, w, h, r, fill: ring ? BL.plateRing : BL.plateWarn });
  drawBellIcon(x + h * 0.62, y + h * 0.56, h * 0.66, ang);
  const text = ring ? L().freeze : String(Math.ceil(left)), tx = x + h * 1.05, tw = w - h * 1.05 - h * 0.25;
  if (phone) noteText("main", fitText(text, tx + tw / 2, y + h / 2 + 1, size, tw / LOOK.TEXT_TEST_SCALE + 0.01, "center", ring ? BL.inkRing : OUT, 900, min, SCALED));
  else fitText(text, tx + tw / 2, y + h / 2 + 1, size, tw, "center", ring ? BL.inkRing : OUT, 900);
  ui.bellRect = { x, y, w, h, phase, count: ring ? 0 : Math.ceil(left), text };
  return ui.bellRect;
}
// the first ring of a level: a big "Freeze!" for a moment (ui.freezeT, set by the bell's hint event), centred at (cx, y)
export function drawFreeze(cx, y, w, h, r, size, min, phone = false) {
  ui.freezeRect = null;
  if (mode !== "play" || ui.freezeT <= 0) return;
  const a = clamp(Math.min(ui.freezeT, LOOK.BELL_LOOK.freezeTime - ui.freezeT + 0.05) / LOOK.BELL_LOOK.freezeFade, 0, 1), text = L().freeze;
  ctx.save(); ctx.globalAlpha = a;
  platePicture({ x: cx - w / 2, y, w, h, r, fill: LOOK.BELL_LOOK.freezePlate, lw: 4 });
  if (phone) noteText("title", fitText(text, cx, y + h / 2 + 1, size, (w - 2 * r) / LOOK.TEXT_TEST_SCALE, "center", LOOK.BELL_LOOK.freezeInk, 900, min, SCALED));
  else fitText(text, cx, y + h / 2 + 1, size, w - 2 * r, "center", LOOK.BELL_LOOK.freezeInk, 900);
  ctx.restore();
  ui.freezeRect = { x: cx - w / 2, y, w, h, text };
}

// Подсказка «Нажми 🩹» (SPEC-007): видна KIT_HINT_TIME сек, пока упавший игрок может встать спасалкой.
// Без сенсорного экрана — ещё и клавиша этого игрока: Q (игрок 2 вдвоём — Shift справа)
const kitHintText = () => L().kitHint + (PHONE || isTouch ? "" : ` (${G.players === 2 && ui.kitHintPi === 1 ? L().kitKey2 : L().kitKey1})`);
export function drawKitHint(x, y, w, h, r, note, size, min) {
  const text = kitHintText();
  platePicture({ x, y, w, h, r, fill: "rgba(255,250,235,.95)" });
  ui.hudRects.push({ id: "kitHint", x, y, w, h });
  note(fitText(text, x + w / 2, y + h / 2 + 1, size, w - 2 * r, "center", "#be185d", 900, min));
  ui.kitHintRect = { x, y, w, h, text };
}

// Подсказка «Папа услышал топот!» (SPEC-019): видна HEAR_HINT_TIME сек после первого за уровень поворота на топот игрока.
// Без сенсорного экрана — клавиша этого игрока (левый Shift; вдвоём у игрока 2 — «/»), иначе — про джойстик
export const heardHintOn = () => mode === "play" && !meetTipOn() && (ui.heardHintT > 0 || foundBannerOn());   // SPEC-076: "Found it!" takes the place of this plate while it is up
const heardKey = () => G.players === 2 && ui.heardHintPi === 1 ? L().heardKey2 : L().heardKey1;
export function heardHintText() {
  if (foundBannerOn()) return L().foundIt;
  return PHONE || isTouch ? L().heardHintTouch(L().tiptoeTap) : L().heardHint(heardKey());
}
// SPEC-127: the one plate of this place — the tip at a first meeting, else "Dad heard you" / "Found it!"
export const noticeOn = () => meetTipOn() || heardHintOn();
// draws it in `box` (hintPlate's; `pic`: the size of a tip's picture) → the font size
export function drawNotice(box, pic) {
  if (!meetTipOn()) return (ui.heardHintRect = hintPlate("heardHint", heardHintText(), box)).size;
  ui.meetTipDrawn.rect = hintPlate("meetTip", meetTipText(), { ...box, picture: { size: pic, draw: drawMeetPicture } });
  return ui.meetTipDrawn.rect.size;
}
// плашка подсказки (SPEC-019; SPEC-029: и подсказки тренировки): нижним краем на bottom, до двух строк (мерка с LOOK.TEXT_TEST_SCALE, не мельче min);
// picture { size, draw(x, y, size) } (SPEC-127) — картинка слева от слов; → { x, y, w, h, text, rows, size }
export function hintPlate(id, text, { x, bottom, w, size, min, pad, picture = null }) {
  const side = picture ? picture.size + pad : 0;
  const b = noteRows(text, size, min, w - 2 * pad - side, 2), lh = b.sz * 1.2, h = Math.max(b.rows.length * lh, picture?.size ?? 0) + pad, y = bottom - h;
  platePicture({ x, y, w, h, r: Math.min(pad * 1.4, h / 2), fill: "rgba(255,250,235,.95)" });
  ctx.font = `800 ${b.sz}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = "#7c3aed";
  const cx = x + (w + side) / 2, top = y + (h - b.rows.length * lh) / 2, wide = Math.max(...b.rows.map(textW));
  b.rows.forEach((q, i) => fillT(q, cx, top + lh * (i + 0.5)));
  if (picture) picture.draw(cx - wide / 2 - side + picture.size / 2, y + h / 2, picture.size);
  ui.hudRects.push({ id, x, y, w, h });
  return { x, y, w, h, text, rows: b.rows, size: b.sz };
}

// Круглая кнопка 💋 игрока pi: внизу справа (один игрок) или на своей стороне (двое); касание здесь — не джойстик
function kissBtnRect(pi) {
  if (PHONE) { const d = cpx(LOOK.PHONE_KISS_BTN), m = cpx(12); return { x: UW - m - d, y: UH - m - d, w: d, h: d }; }   // телефон: один игрок
  const d = LOOK.KISS_BTN, m = 14, left = G.players === 2 && pi === 0;
  return { x: left ? m : UW - m - d, y: UH - m - d, w: d, h: d };
}
export function kissButton(pi) {
  const l = G.littles[pi];
  if (!l) return;
  const rc = kissBtnRect(pi), r = rc.w / 2, cx = rc.x + r, cy = rc.y + r;
  const ready = canAct(l) && !inSafe(l) && l.kissCd <= 0;   // серая: перезарядка, в домике или не может действовать
  ctx.save(); ctx.globalAlpha = ready ? 0.95 : 0.55;
  if (drawArtFit("phone_kiss", cx, cy, rc.w * LOOK.PAPER.hudIcon)) {                 // SPEC-020: кнопка 25_phone_controls
    if (G.players === 2) { circle(cx, cy, r); ctx.lineWidth = 4; ctx.strokeStyle = P_COLORS[pi]; ctx.stroke(); }
  } else {
    ctx.fillStyle = "rgba(0,0,0,.3)"; circle(cx + 2, cy + 4, r); ctx.fill();
    circle(cx, cy, r); fillStroke(ready ? "#ffd1e3" : "#cbd5e1", 4, G.players === 2 ? P_COLORS[pi] : OUT);
    drawKiss(cx, cy + 4, r * 1.15);
  }
  if (l.kissCd > 0) {                                      // перезарядка — дуга
    ctx.lineWidth = 5; ctx.strokeStyle = "#ff4d8d"; ctx.lineCap = "round";
    ctx.beginPath(); ctx.arc(cx, cy, r - 6, -Math.PI / 2, -Math.PI / 2 + TAU * (1 - l.kissCd / CFG.KISS_COOLDOWN)); ctx.stroke(); ctx.lineCap = "butt";
  }
  ctx.restore();
  countBadge(cx + r * 0.72, cy - r * 0.72, invOf(l).kisses, "#ff4d8d");
  ui.buttons.push({ ...rc, act: () => pressKiss(pi), id: "kiss:" + pi });
}
// the count over a round button (the kisses, the kits): a disc of its colour and the number
function countBadge(x, y, n, fill) {
  discPicture({ cx: x, cy: y, r: PHONE ? cpx(15) : 13, fill, lw: 2.5 });
  labelPicture(String(n), x, y + 1, fz(13, "hint"), "#fff");
}
// Круглая кнопка 🩹 игрока pi — на месте 💋 (поцелуй лёжа всё равно не бросить); мигает кольцом, сверху — сколько спасалок
export function kitButton(pi, t) {
  const rc = kissBtnRect(pi), r = rc.w / 2, cx = rc.x + r, cy = rc.y + r, pulse = 0.5 + 0.5 * Math.sin(t * 5.5);
  ctx.save(); ctx.globalAlpha = 0.95;
  const pic = drawArtFit("phone_kit", cx, cy, rc.w * LOOK.PAPER.hudIcon);              // SPEC-020: кнопка 25_phone_controls
  if (!pic) { ctx.fillStyle = "rgba(0,0,0,.3)"; circle(cx + 2, cy + 4, r); ctx.fill(); circle(cx, cy, r); fillStroke("#dcfce7", 4, G.players === 2 ? P_COLORS[pi] : OUT); }
  else if (G.players === 2) { circle(cx, cy, r); ctx.lineWidth = 4; ctx.strokeStyle = P_COLORS[pi]; ctx.stroke(); }
  ctx.globalAlpha = 0.35 + 0.5 * pulse; circle(cx, cy, r - 6); ctx.lineWidth = 4; ctx.strokeStyle = "#22c55e"; ctx.stroke();
  ctx.globalAlpha = 1; if (!pic) drawKit(cx, cy, r * 1.3);
  ctx.restore();
  countBadge(cx + r * 0.72, cy - r * 0.72, invOf(G.littles[pi]).kits, "#16a34a");
  ui.buttons.push({ ...rc, act: () => pressKit(pi), id: "kit:" + pi });
}
// SPEC-032: круглая кнопка 👣 игрока pi рядом с 💋 / 🩹 (касания): переключатель «на цыпочках» (придумал Claude: детям проще, чем
// держать, пока рулишь). Место — со стороны середины экрана от 💋, по той же нижней линии; есть, даже когда 💋 нет
export function tiptoeBtnRect(pi) {
  const T = LOOK.TIPTOE_BTN, k = kissBtnRect(pi), d = PHONE ? cpx(T.phone) : T.desk, gap = k.w * T.gap, right = !PHONE && G.players === 2 && pi === 0;
  return { x: right ? k.x + k.w + gap : k.x - gap - d, y: k.y + k.h - d, w: d, h: d };
}
function toggleTiptoe(pi) { ui.tiptoe[pi] = !ui.tiptoe[pi]; }
export function tiptoeButton(pi, t) {
  const T = LOOK.TIPTOE_BTN, rc = tiptoeBtnRect(pi), r = rc.w / 2, cx = rc.x + r, cy = rc.y + r, on = !!ui.tiptoe[pi];
  ctx.save(); ctx.globalAlpha = on ? 1 : 0.9;
  if (on) {                                               // включена — светится (мягко пульсирует)
    ctx.globalAlpha = T.pulseMin + T.pulseAmp * (0.5 + 0.5 * Math.sin(t * T.pulseSpeed));
    circle(cx, cy, r + rc.w * T.glowW * T.glowOut); ctx.fillStyle = T.glow; ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (!drawArtFit("phone_stick_base", cx, cy, rc.w * LOOK.PAPER.hudIcon)) { circle(cx, cy, r); fillStroke(on ? "#fef9c3" : "#f8fafc", 4, G.players === 2 ? P_COLORS[pi] : OUT); }
  else if (G.players === 2) { circle(cx, cy, r); ctx.lineWidth = 4; ctx.strokeStyle = P_COLORS[pi]; ctx.stroke(); }
  if (!drawArtFit("ui_tiptoe", cx, cy, rc.w * T.icon)) emojiAt("👣", cx, cy, rc.w * T.icon * T.emoji);   // нет картинки — эмодзи (запасной вид)
  if (on) { circle(cx, cy, r - rc.w * T.glowW / 2); ctx.lineWidth = rc.w * T.glowW; ctx.strokeStyle = T.glow; ctx.stroke(); }
  ctx.restore();
  ui.buttons.push({ ...rc, act: () => toggleTiptoe(pi), id: "tiptoe:" + pi, text: "👣", on });
}

// прямоугольник героя на экране (UI px): от ног до имени над головой (playerNameTag, как в drawMarkers), шириной с тело или имя
export function heroScreenRect(l) {
  const P = LOOK.PHONE_BANNER, tag = playerNameTag(l), head = tag.hd, feet = toScreen(l.x, l.y);
  const side = P.heroSide * Math.max(Math.abs(toScreen(l.x + l.r, l.y).x - feet.x), Math.abs(toScreen(l.x + l.r, l.y, nameTagH()).x - head.x));
  const b = tagFit(nameOf(l), tag.size, "main");   // SPEC-063: the tag's real rows — a two-word online name stands on two lines
  ctx.font = hudFont(b.sz);
  const nw = Math.max(...b.rows.map(textW)) + tag.stroke;   // с обводкой
  const x0 = Math.min(feet.x - side, tag.x - nw / 2), x1 = Math.max(feet.x + side, tag.x + nw / 2);
  const y0 = tag.y - tag.size * P.heroText - (b.rows.length - 1) * b.sz * LOOK.NAME_TAG.lineK, y1 = feet.y + side * P.heroFeet;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}
// место надписи уровня на телефоне (SPEC-006): в той половине экрана, где нет героя — сверху под верхней полосой
// или снизу над подсказкой; по центру самого широкого свободного места, в стороне (LOOK.BTN.gap) от мини-карты,
// табличек HUD, кнопок и героя. Ищем от края к середине экрана; на каждой высоте сначала полный текст, потом короткий;
// нигде не влезли — ещё раз с самым коротким (SPEC-016, без имени мира). Нигде не влезло — null: надпись не показываем.
export function placePhoneBanner(tiers, h) {
  const P = LOOK.PHONE_BANNER, m = cpx(8), gap = cpx(LOOK.BTN.gap), step = cpx(P.scan), mid = UH / 2;
  const hero = camHero(), hr = hero && heroScreenRect(hero);
  const blocks = [minimapRect(), ...ui.buttons, ...ui.hudRects];
  if (hr) blocks.push(hr);
  // самый широкий свободный отрезок по x для плашки на высоте y
  const span = y => {
    let segs = [[m, UW - m]];
    for (const b of blocks) {
      if (b.y >= y + h + gap || b.y + b.h <= y - gap) continue;
      const a = b.x - gap, c = b.x + b.w + gap;
      segs = segs.flatMap(([s0, e0]) => [[s0, Math.min(e0, a)], [Math.max(s0, c), e0]]).filter(([s0, e0]) => e0 > s0);
    }
    return segs.reduce((best, sg) => sg[1] - sg[0] > best[1] - best[0] ? sg : best, [0, 0]);
  };
  // низ: над подсказкой «проведи пальцем» и плашками «отдыхает» (они по всей ширине слева от кнопок)
  const low = ui.hudRects.filter(r => ["hint", "rest", "kitHint", "heardHint", "meetTip"].includes(r.id)).reduce((v, r) => Math.min(v, r.y - gap), UH - m);
  const bands = [{ from: phoneTopBar() + gap, to: mid - h, dir: 1 }, { from: low - h, to: mid, dir: -1 }];
  if (hr && hr.y + hr.h / 2 < mid) bands.reverse();          // герой в верхней половине — сначала низ
  for (const texts of tiers) for (const bd of bands) {
    for (let y = bd.from; (y - bd.to) * bd.dir <= 0; y += step * bd.dir) {
      const [s0, e0] = span(y);
      for (const t of texts) if (t.w <= e0 - s0) return { x: (s0 + e0 - t.w) / 2, y, w: t.w, h, text: t.text, variant: t.variant };
    }
  }
  return null;
}
// the plates the level banner may take, widest first: the full text and the short one, then the tiny one, each with the width it needs
function bannerTiers() {
  const measure = (text, variant) => ({ text, variant, w: textW(text) * LOOK.TEXT_TEST_SCALE + 2 * cpx(LOOK.PHONE_BANNER.pad) });
  ctx.font = `900 ${minPx("title")}px system-ui, "Segoe UI", sans-serif`;
  return [[measure(ui.banner.text, "full"), measure(ui.banner.short, "short")], [measure(ui.banner.tiny, "tiny")]];
}
// «Уровень N: тип» — плашка под верхней панелью, плавно появляется и исчезает, кнопок не добавляет
export function drawBanner() {
  const a = bannerAlpha();
  if (a <= 0) return;
  ctx.save(); ctx.globalAlpha = a;
  if (PHONE) {
    // телефон (SPEC-006): место выбирается один раз, при первом показе (не прыгает, пока герой бегает)
    const P = LOOK.PHONE_BANNER, key = `${UW}x${UH}x${CSS_W}`;
    if (!ui.banner.place || ui.banner.place.key !== key) ui.banner.place = { key, spot: placePhoneBanner(bannerTiers(), cpx(P.h)) };
    if (!ui.banner.place.spot) { ctx.restore(); return; }       // нигде не влезло — не показываем
    const { x, y, w, h, text, variant } = ui.banner.place.spot, size = minPx("title");
    rr(x, y, w, h, cpx(P.radius)); fillStroke("rgba(255,250,235,.93)", 3);
    const sz = fitText(text, x + w / 2, y + h / 2 + 1, size, (w - 2 * cpx(P.edge)) / LOOK.TEXT_TEST_SCALE, "center", "#ff6fa8", 900, size, SCALED);
    noteText("title", sz);
    ui.bannerRect = { x, y, w, h, text, size: sz, short: text !== ui.banner.text, variant };   // variant: full | short | tiny
    ctx.restore(); return;
  }
  ctx.font = `900 34px system-ui, "Segoe UI", sans-serif`;
  const w = Math.min(640, textW(ui.banner.text)) + 60;
  rr(UW / 2 - w / 2, LOOK.BANNER_DESK.y, w, 62, 26); fillStroke("rgba(255,250,235,.93)", 4);
  fitText(ui.banner.text, UW / 2, 128, 34, 640, "center", "#ff6fa8", 900);
  ctx.restore();
}
