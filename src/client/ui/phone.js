// SPEC-011: the phone HUD (SPEC-005): phoneTopBar, team chips, teamRect, phoneOccluders, drawHUDPhone. Client module.

import { L } from "../../i18n.js";
import { LOOK } from "../look.js";
import { ctx, fullscreenShown, OUT, UH, UW } from "../screen.js";
import { mode, onEndScreen, ui } from "../state.js";
import { tutorialSkip } from "../tutorial.js";
import { tutorialHintOn, tutorialHintText } from "../tutorial-data.js";
import { discPicture, drawSticks, hpHeart, iconButton, itemPicture, platePicture, toggleFullscreen } from "./draw.js";
import { fitButton } from "./btnlayout.js";
import { angerLabel, cloudHalf, chipFill, chipInk, chipText, drawBellHud, drawFreeze, noteChip, drawKitHint, drawNotice, heartFill, hintPlate, kissButton, kitButton, noticeOn, restText, timerText, swipeNoteOn, tiptoeBtnRect, tiptoeButton } from "./hud.js";
import { drawEdgeArrows, drawMinimap } from "./minimap.js";
import { fitText, fz, labelFit, noteText, SCALED_STABLE, scaledW, STABLE } from "./text.js";
import { drawHouses } from "./houses.js";
import { cpx, hudFont, minimapRect, minPx, showMinimap, teamRect } from "./layout.js";
import { G } from "../../core/active.js";
import { canKitNow, gloveLeft, kitHintOn, myHeroes, pauseGame } from "../level.js";
import { gloveOf, invOf } from "../../core/rules.js";
import { textW } from "./measure.js";
import { drawRainPlate } from "./rain.js";

// кружки команды под мини-картой (SPEC-110: под ними — три домика отдыха)
function teamPlate(plate, hint) {
  const tr = teamRect();
  plate("team", tr.x, tr.y, tr.w, tr.h);
  G.littles.forEach((l, i) => {
    const cx = tr.x + cpx(5) + i * tr.cw + tr.cw / 2, cy = tr.y + tr.h / 2;
    ctx.globalAlpha = l.state === "home" || l.state === "rest" ? 0.45 : 1;
    discPicture({ cx, cy, r: tr.cd / 2, fill: chipFill(l), lw: 2.5 }); noteChip(l);
    ctx.globalAlpha = 1;
    noteText("hint", labelFit(chipText(l), cx, cy, hint, tr.cd - cpx(4), chipInk(l), "center", hint, STABLE).sz);
  });
  drawHouses();
}
// верхняя полоса телефона: слева имя Большого и сердечки, дальше уровень/время, пауза, «во весь экран»;
// справа сверху мини-карта, под ней кружки команды; внизу справа 💋 и рядом рукавицы
export function drawHUDPhone(t) {
  if (onEndScreen()) return;   // итоги — свой экран
  const m = cpx(8), gap = cpx(LOOK.BTN.gap), bh = cpx(LOOK.PHONE_BTN_MIN), top = cpx(6), pad = cpx(10);
  const mm = minimapRect(), main = minPx("main"), hint = minPx("hint"), fsOn = fullscreenShown();   // SPEC-038
  const plate = (id, x, y, w, h) => { platePicture({ x, y, w, h, r: cpx(14), fill: "rgba(255,255,255,.85)" }); ui.hudRects.push({ id, x, y, w, h }); };
  // уровень и время + кнопки
  const timeTxt = timerText();
  ctx.font = hudFont(main);
  const tw = (G.tutorialGame ? scaledW(timeTxt) : textW(timeTxt)) + 2 * pad, nBtn = (fsOn ? 2 : 1) + (G.tutorialGame ? 1 : 0), gw = tw + nBtn * (gap + bh);   // SPEC-029: «Тренировка» — с запасом на широкие шрифты; + ⏭
  // SPEC-022: злость папы (подпись) и облачка-сердечки. Подпись — вся (ширина с LOOK.TEXT_TEST_SCALE: шрифты CI и iPhone шире);
  // не влезает — облачка плотнее (до PHONE_HEART_MIN), и только потом подпись короче
  const bigName = angerLabel(), room = mm.x - gap - m - gw - gap;
  let hStep = cpx(21), hSize = cpx(18), nameW = scaledW(bigName);
  // SPEC-048: the plate ends `pp` (the padding left of the text) after the last cloud's visible edge. Not enough room: the clouds come closer
  // (to PHONE_HEART_MIN), then the padding (both sides alike, to phonePadMin), then the clouds again (to phoneHeartFloor of that), and only then the name is cut
  const HP = LOOK.HUD_PLATE;
  let pp = pad;
  const plateW = () => pp + nameW + pp * 0.6 + hStep / 2 + (G.big.maxHp - 1) * hStep + cloudHalf(hSize, hStep) + pp;
  const closer = floor => { for (; plateW() > room && hStep > cpx(floor); ) { hStep = Math.max(cpx(floor), hStep - cpx(HP.phoneStep)); hSize = Math.min(hSize, hStep * 0.95); } };
  closer(LOOK.PHONE_HEART_MIN);
  for (; plateW() > room && pp > cpx(HP.phonePadMin); ) pp = Math.max(cpx(HP.phonePadMin), pp - cpx(HP.phoneStep));
  closer(LOOK.PHONE_HEART_MIN * HP.phoneHeartFloor);
  if (plateW() > room) nameW = Math.max(cpx(36), nameW - (plateW() - room));
  const pw = plateW();
  plate("hearts", m, top, pw, bh);
  const bf = labelFit(bigName, m + pp, top + bh / 2, main, nameW / LOOK.TEXT_TEST_SCALE + 0.01, "#9b2c3a", "left", main, SCALED_STABLE);
  noteText("main", bf.sz);   // + 0.01: × и ÷ масштаба не точны
  const hx = m + pp + nameW + pp * 0.6 + hStep / 2;
  Object.assign(ui.hudRects.find(r => r.id === "hearts"), { label: bf.text, labelX: m + pp, labelW: bf.w * LOOK.TEXT_TEST_SCALE, lastX: hx + (G.big.maxHp - 1) * hStep, cloud: Math.max(hSize, hStep) * LOOK.PAPER.heart });   // SPEC-022: подпись злости — в плашке hearts; SPEC-048: where the last cloud is
  for (let i = 0; i < G.big.maxHp; i++) hpHeart(hx + i * hStep, top + bh / 2 - hSize / 2 - 1, hSize, heartFill(i, G.big.hp), hStep);
  // группа по центру свободного места
  const gx = m + pw + Math.max(gap, (mm.x - gap - (m + pw) - gw) / 2);
  plate("timer", gx, top, tw, bh);
  noteText("main", fitText(timeTxt, gx + tw / 2, top + bh / 2 + 1, main, tw, "center", OUT, 900, main, STABLE));
  drawBellHud(gx, top + bh + gap, tw + gap + bh, bh, cpx(14), t, main, main, true);   // SPEC-042: the school bell under the timer
  drawRainPlate(gx, top + bh + gap, tw, bh, cpx(14), main, main, true);   // SPEC-051: in the coin rain the bell's place shows the rain count (as wide as the timer plate above: the team plate may be near on a wide font)
  drawFreeze(UW / 2, top + 2 * (bh + gap), Math.min(UW * 0.55, cpx(260)), cpx(46), cpx(18), minPx("title"), minPx("title"), true);
  iconButton("phone_pause", gx + tw + gap, top, bh, bh, "II", "#64748b", () => { pauseGame(); }, fz(main, "main")).id = "hud:pause";
  if (fsOn) iconButton("ui_fullscreen", gx + tw + gap + bh + gap, top, bh, bh, "⛶", "#64748b", toggleFullscreen, fz(main, "main")).onUp = true;   // SPEC-025: на отпускании (жест)
  // SPEC-029: в тренировке — кнопка ⏭ «Пропустить» (обучение целиком; то же со словом — в паузе) в ряду кнопок, после «во весь экран»
  if (G.tutorialGame && mode === "play") fitButton(gx + tw + gap + (fsOn ? 2 : 1) * (bh + gap), top, bh, bh, "⏭", LOOK.MENU_LOOK.back, tutorialSkip, "small").id = "tutorial:skip";
  teamPlate(plate, hint);   // кружки команды под мини-картой и домики отдыха под ними
  // внизу справа: 💋 (или 🩹, пока герой лежит, хромает домой или отдыхает — SPEC-007) и рукавицы рядом
  const hero = myHeroes()[0], pi = hero ? hero.id : 0;   // SPEC-013 H3: online the one hero is not littles[0]
  const kitOn = !!hero && canKitNow(hero), kissOn = !!hero && mode === "play" && !kitOn && invOf(hero).kisses > 0;
  if (kitOn) kitButton(pi, t); else if (kissOn) kissButton(pi);
  if (mode === "play") tiptoeButton(pi, t);               // SPEC-032: 👣 левее 💋 (его место — и когда 💋 нет)
  const gl = hero ? gloveOf(pi) : null, gh = cpx(44), gEach = cpx(80);
  let rightEdge = mode === "play" ? tiptoeBtnRect(0).x - gap : UW - m;
  if (gl) {
    const gx0 = rightEdge - gEach, gy0 = UH - m - gh;
    plate("gloves", gx0, gy0, gEach, gh);
    itemPicture(gl, gx0 + cpx(22), gy0 + gh / 2, cpx(28), true);
    noteText("main", fitText("×" + gloveLeft(hero, gl), gx0 + cpx(54), gy0 + gh / 2 + 1, main, gEach - cpx(40), "center", OUT, 900, main, STABLE));
    rightEdge = gx0 - gap;
  }
  drawSticks();
  // подсказка (первые секунды) и «отдыхает» — внизу, левее кнопок
  const bw = rightEdge - m, bcx = m + bw / 2;
  if (swipeNoteOn()) {
    const hy = UH - m - cpx(16), hs = labelFit(L().touch1, bcx, hy, cpx(17), bw, "#fff", "center", hint).sz, tw2 = Math.min(bw, textW(L().touch1));
    noteText("hint", hs); ui.hudRects.push({ id: "hint", x: bcx - tw2 / 2, y: hy - hs * 0.7, w: tw2, h: hs * 1.4 });
  }
  const resting = G.littles.filter(l => l.kind === "player" && (l.state === "home" || l.state === "rest"));
  resting.forEach((l, i) => {
    const rh = cpx(40), ry = UH - m - rh - i * (rh + gap) - (swipeNoteOn() ? cpx(36) : 0);
    platePicture({ x: m, y: ry, w: bw, h: rh, r: cpx(14), fill: "rgba(30,41,59,.8)" }); ui.hudRects.push({ id: "rest", x: m, y: ry, w: bw, h: rh });
    noteText("main", fitText(restText(l), bcx, ry + rh / 2, cpx(17), bw - 2 * pad, "center", "#e0e7ff", 800, main));
  });
  if (kitHintOn()) {                                     // «Нажми 🩹» — над плашками «отдыхает»
    const rh = cpx(40), ry = UH - m - rh - resting.length * (rh + gap) - (swipeNoteOn() ? cpx(36) : 0);
    drawKitHint(m, ry, bw, rh, cpx(14), sz => noteText("main", sz), cpx(17), main);
  }
  if (noticeOn()) {                                      // SPEC-019: «Папа услышал топот!» (SPEC-127: or a first-meeting tip) — над ними, до двух строк
    const n = resting.length + (kitHintOn() ? 1 : 0), bottom = UH - m - n * (cpx(40) + gap) - (swipeNoteOn() ? cpx(36) : 0);
    noteText("main", drawNotice({ x: m, bottom, w: bw, size: cpx(17), min: main, pad: cpx(10) }, cpx(LOOK.TIP_LOOK.phonePic)));
  }
  if (tutorialHintOn()) {                                // SPEC-029: подсказка тренировки — там же, внизу левее кнопок (в тренировке нет ни отдыха, ни тех подсказок)
    ui.tutorialHintRect = hintPlate("tutorialHint", tutorialHintText(), { x: m, bottom: UH - m, w: bw, size: cpx(17), min: main, pad: cpx(10) });
    noteText("main", ui.tutorialHintRect.size);
  }
  if (showMinimap()) { drawMinimap(t); drawEdgeArrows(); }
}
