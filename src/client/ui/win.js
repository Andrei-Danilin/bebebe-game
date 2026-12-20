// SPEC-011: the end screens: win title and lines, bonus note, reward lines, the end and pause buttons, pause / win on
// a phone and a computer. Client module (moved out of index.html in Phase C).

import { CFG, levelsPerWorld } from "../../core/config.js";
import { bossFor } from "../../core/mood.js";
import { L } from "../../i18n.js";
import { art } from "../art.js";
import { drawCard, paperUI } from "./paper.js";
import { lastReward } from "../payout.js";
import { nextLevel, shopAfterWin, toHome, toMap } from "../menus.js";
import { resumeGame, retryLevel } from "../level.js";
import { LOOK } from "../look.js";
import { nameFor, nameOf } from "../names.js";
import { ctx, OUT, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { restartTutorialGame, tutorialSkip } from "../tutorial.js";
import { rowButtons } from "./btnlayout.js";
import { drawArtFit } from "./artdraw.js";
import { coinIcon, drawStarArt, fillStroke, rr } from "./draw.js";
import { phoneFrame } from "./menu.js";
import { clipRows, fitLine, fitText, fmtTime, label, labelFit, lineRect, noteText, pDraw, pLabel, pRows, titleRows } from "./text.js";
import { cpx, px } from "./layout.js";
import { G } from "../../core/active.js";
import { textW as measuredW } from "./measure.js";

// =====================================================================
//  ЛОГИКА
// =====================================================================
// SPEC-022: заголовок экрана победы: «<имя> снова добрый!» — босс уровня по имени босса, иначе набранное имя или «Папа»
export const winTitle = () => L().kindAgain(bossFor(G.world, G.level) ? L().bossNames[G.world] : nameFor("big"));
// SPEC-110: the lose screen's title — "<Dad> won this time!": the boss of the level by his name, else the typed name or "Dad" (as winTitle)
const loseTitle = () => L().lose(bossFor(G.world, G.level) ? L().bossNames[G.world] : nameFor("big"));
// Ширина текста меряется с LOOK.TEXT_TEST_SCALE (тесты изображают более широкие шрифты CI и iPhone): плашка всегда шире текста
// SPEC-046: a win can say two things — the bonus worlds opened (SPEC-016) and, in an online room, what it opened for the room ("Level 4 is open!"): both are drawn (a phone has no room beside each other:
// the pills are lower (WIN_NOTES_TWO of the height) and stacked: on a phone the pair ends where the single note ends, on a computer it begins where the single note begins
const winNotes = () => [...(lastReward?.bonusUnlocked ? [["bonus-note", "🎁 " + L().bonusUnlocked]] : []), ...(ui.onlineResult && ui.onlineNote ? [["online-note", "🔓 " + ui.onlineNote]] : [])];
function drawBonusNote(cx, cy, maxW, h, css) {
  const notes = winNotes();
  if (!notes.length) return;
  const two = notes.length === 2, gap = px(3), padX = PHONE ? cpx(24) : 28, min = PHONE ? cpx(LOOK.PHONE_TEXT.main) : 14, start = PHONE ? Math.max(cpx(css), min) : css;
  notes.forEach(([id, text], i) => {
    const nh = two ? h * LOOK.WIN_NOTES_TWO : h, nmax = maxW, ncx = cx;
    const ncy = !two ? cy : PHONE ? cy + h / 2 - nh / 2 - (1 - i) * (nh + gap) : cy - h / 2 + nh / 2 + i * (nh + gap);
    const size = fitText(text, -9999, -9999, start, (nmax - padX) / LOOK.TEXT_TEST_SCALE, "center", OUT, 900, min, true);
    const textW = measuredW(text) * LOOK.TEXT_TEST_SCALE, w = Math.min(nmax, textW + padX), x = ncx - w / 2, y = ncy - nh / 2;
    rr(x, y, w, nh, nh / 2); fillStroke("#fde047", PHONE ? cpx(3) : 4, "#db2777");
    fitText(text, ncx, ncy + 1, size, Infinity, "center", "#831843", 900, size);
    if (PHONE) noteText("main", size);
    if (i === 0) ui.bonusNote = { text, x, y, w, h: nh, size, textW };
    ui.hudRects.push({ id, x, y, w, h: nh, text, size, textW });
  });
}
function winText() {
  ui.winLine = lastReward && lastReward.worldDone ? L().worldDone(L().worlds[lastReward.world], lastReward.world) : L().winSub;
  return ui.winLine;
}
// SPEC-009: строки награды на экране победы (компьютер и телефон): значок и название слева, сумма справа, итог с монеткой внизу.
// Каждый текст меряется с LOOK.TEXT_TEST_SCALE, сжимается не мельче min, потом режется «…»; части — в hudRects
// (win-line:<reason> — название, win-num:<reason> — сумма; итог — :total), рамка всех строк — winPanel (для тестов).
const RW_ICONS = { firstWin: "🏆", replay: "🔁", newStars: "⭐", star: "✨", hugs: "🤗", rescues: "🩹", lastHug: "❤", badges: "🏅", rests: "😴", onlineLevel: "🏆", onlineBonus: "👫", onlineToFriends: "🎁", onlineShare: "🤝", rain: "🌧" };   // SPEC-051: 🌧 is drawn as the ui_coin_rain picture (the coin sprite if it is missing)
// SPEC-046 AC 10: the lines of an online result (play.js → server/sim.js resultsOf): the I18N key of each
const RW_ONLINE = Object.freeze({ onlineLevel: "rLevel", onlineBonus: "rFriendsBonus", onlineToFriends: "rToFriends", onlineShare: "rYourShare" });
const RW_TEXT = Object.freeze({ ...RW_ONLINE, rain: "rLineRain" });   // SPEC-051: "Coin rain" is a top-level text (rLineRain), not a key of rw
const rwName = reason => (RW_TEXT[reason] ? L()[RW_TEXT[reason]] : L().rw[reason] || reason);
// x, y — левый верхний угол, w — ширина; rowH — шаг строк (SPEC-109: меньше, когда строк много — все строки и итог в maxH); size/min — кегль строк; big/bigMin — кегль суммы итога (UI px)
function drawRewardLines(rw, x, y, w, { rowH: rowMax, maxH }, size, min, big, bigMin) {
  const parts = rw.parts || [], gap = size * 0.6, r = size * 0.55;
  big = Math.max(bigMin, Math.min(big, (rowMax * 1.4) / 1.2));
  const totalH = Math.max(Math.min(rowMax, (maxH - gap) / (parts.length + 1.4)) * 1.4, big * 1.2), rowH = Math.min(rowMax, (maxH - gap - totalH) / parts.length);
  size = Math.max(min, Math.min(size, rowH / 1.2));
  const note = (cat, sz) => { if (PHONE) noteText(cat, sz); };
  const put = (id, f, xx, yy, h = f.sz * 1.2) => ui.hudRects.push({ id, x: xx, y: yy - h / 2, w: f.w, h, text: f.text });
  ui.winPanel = { x, y, w, h: rowH * parts.length + gap + totalH };
  parts.forEach((p, i) => {
    const yy = y + rowH * (i + 0.5), neg = p.amount < 0, col = neg ? endInk("bad", "#fca5a5") : endInk("gold", "#fde047");
    const num = fitLine((neg ? "−" : "+") + Math.abs(p.amount), size, min, w / 3);
    label(num.text, x + w, yy, num.sz, col, "right"); note("main", num.sz); put("win-num:" + p.reason, num, x + w - num.w, yy);
    const name = fitLine(`${RW_ICONS[p.reason] || "•"} ${rwName(p.reason)}`, size, min, w - num.w - gap);
    label(name.text, x, yy, name.sz, neg ? endInk("bad", "#fca5a5") : endInk("text", "#fff"), "left"); note("main", name.sz); put("win-line:" + p.reason, name, x, yy);
  });
  const ly = y + rowH * parts.length + gap / 2, ty = ly + gap / 2 + totalH / 2;
  ctx.strokeStyle = endInk("line", "rgba(255,255,255,.55)"); ctx.lineWidth = Math.max(1, size / 9);
  ctx.beginPath(); ctx.moveTo(x, ly); ctx.lineTo(x + w, ly); ctx.stroke();
  const num = fitLine("+" + rw.coins, big, bigMin, w / 2);
  label(num.text, x + w, ty, num.sz, endInk("gold", "#fde047"), "right"); note("title", num.sz); put("win-num:total", num, x + w - num.w, ty);
  coinIcon(x + r, ty, r);
  const name = fitLine(L().rw.total, size, min, w - num.w - 2 * gap - 2 * r);
  label(name.text, x + 2 * r + gap, ty, name.sz, endInk("text", "#fff"), "left"); note("main", name.sz);
  const h = Math.max(name.sz * 1.2, 2 * r);
  ui.hudRects.push({ id: "win-line:total", x, y: ty - h / 2, w: 2 * r + gap + name.w, h, text: name.text });
}
// SPEC-109: the contest block — a row for each kid that matters (rw.contest.rows): name, 🤗 hugs, 🩹 rescues, 🪙 coins (a player only) and the medals he won, drawn from the right edge. This device's kid
// comes first online (the Room's result names his slot: rw.slot), then the other players, then the bots; a "+N" ends the block when the rest do not fit at the readable size.
// box = { x, y, w, h }: the room it has; text = { size, min, rowMax }: the row's text size, its floor and its tallest pitch
const MEDAL_ART = Object.freeze({ hugs: "badge_hugs", rescues: "badge_rescue" }), MEDAL_EMOJI = Object.freeze({ hugs: "🏅", rescues: "🩹" });   // (the emoji when the picture is not there)
const slotLabel = slot => { const l = G.littles.find(q => q.slot === slot); return l ? nameOf(l) : nameFor(slot); };
function contestOrder(rw) {
  const mine = ui.onlineResult ? "p" + (rw.slot + 1) : null, rank = r => { if (r.slot === mine) return 0; return r.paid ? 1 : 2; };
  return rw.contest.rows.map((r, i) => [r, i]).sort((p, q) => rank(p[0]) - rank(q[0]) || p[1] - q[1]).map(p => p[0]);
}
function drawContestRow(r, { x, y, w }, { size, min }) {
  const gap = size * 0.5, medal = size * 1.25, items = [["🤗", r.hugs], ["🩹", r.rescues], ...(r.paid ? [["🪙", "+" + r.coins]] : [])];
  let cur = x + w;
  r.badges.slice().reverse().forEach(b => {
    cur -= medal;
    if (!drawArtFit(MEDAL_ART[b], cur + medal / 2, y, medal)) label(MEDAL_EMOJI[b], cur + medal / 2, y, size, endInk("gold", "#fde047"), "center");
    cur -= gap / 2;
  });
  const tail = [];
  for (const [icon, n] of items.slice().reverse()) {
    const t = fitLine(icon + n, size, min, w / 3), gold = icon === "🪙";
    label(t.text, cur, y, t.sz, endInk(gold ? "gold" : "text", gold ? "#fde047" : "#fff"), "right"); cur -= t.w + gap; tail.unshift(t.text);
  }
  const name = fitLine(slotLabel(r.slot), size, min, Math.max(0, cur - x));
  label(name.text, x, y, name.sz, endInk("text", "#fff"), "left");
  ui.hudRects.push({ id: "contest:" + r.slot, x, y: y - size * 0.6, w, h: size * 1.2, text: [name.text, ...tail].join(" "), size: Math.min(name.sz, size) });
}
function drawContest(rw, { x, y, w, h }, { size, min, rowMax }) {
  const list = contestOrder(rw);
  if (!list.length) return;
  const pitch = Math.min(rowMax, h / list.length), floor = min * 1.2, fits = pitch >= floor;
  const shown = fits ? list.length : Math.max(0, Math.floor(h / floor) - 1), rowH = fits ? pitch : floor, text = { size: Math.max(min, Math.min(size, rowH / 1.2)), min };
  list.slice(0, shown).forEach((r, i) => drawContestRow(r, { x, y: y + rowH * (i + 0.5), w }, text));
  if (shown < list.length) {
    const t = fitLine("+" + (list.length - shown), text.size, min, w), yy = y + rowH * (shown + 0.5);
    label(t.text, x, yy, t.sz, endInk("text", "#fff"), "left"); ui.hudRects.push({ id: "contest:more", x, y: yy - t.sz * 0.6, w: t.w, h: t.sz * 1.2, text: t.text, size: t.sz });
  }
}
// кнопки экрана итогов (компьютер и телефон): [надпись, цвет, действие]. SPEC-017: победа — «Дальше» · Карта · Персонаж (SPEC-032: был «Магазин»)
// (после последнего уровня мира — Карта · Персонаж)
function endActions() {
  const M = LOOK.MENU_LOOK, map = ["🗺 " + L().map, M.back, toMap];
  if (ui.onlineResult) return [["◀ " + L().backToRoom, M.ok, () => { if (ui.onlineDone) ui.onlineDone(); }]];   // SPEC-013: an online level ends back in the room
  if (mode === "lose") return [["🔁 " + L().again, M.ok, retryLevel], map];   // SPEC-110: Try again (the same level) · Map
  const shop = ["🎒 " + L().character, M.shop, shopAfterWin];   // SPEC-032 AC 17: «Персонаж» (значок menu_character), не «Магазин»
  if (G.level >= levelsPerWorld()) return [["🗺 " + L().map, M.ok, toMap], shop];   // мир пройден: дальше — карта
  return [[L().next(G.level + 1), M.ok, nextLevel], map, shop];
}
// what the win screen shows when there is no reward yet; its three ✔ / ✘ lines
const NO_REWARD = { stars: 1, coins: 0, nobodyOut: false, fast: false, target: 0, parts: [] };
const winChecks = rw => [[true, L().victory], [rw.nobodyOut, L().nobodyOut], [rw.fast, L().fast(fmtTime(rw.target))]];
// пауза (SPEC-017): Продолжить · Карта · Главная
// SPEC-029: в тренировке — Продолжить · Ещё раз · Пропустить (обучение)
const pauseActions = () => (G.tutorialGame ? [[L().resume, LOOK.MENU_LOOK.ok, resumeGame], ["🔁 " + L().again, LOOK.MENU_LOOK.back, restartTutorialGame], ["⏭ " + L().sceneSkip, LOOK.MENU_LOOK.back, tutorialSkip]]
  : [[L().resume, LOOK.MENU_LOOK.ok, resumeGame], ["🗺 " + L().map, LOOK.MENU_LOOK.back, toMap], ["🏠 " + L().home, LOOK.MENU_LOOK.back, toHome]]);
// SPEC-017: пауза на телефоне — Продолжить · Карта · Главная (в тренировке — Продолжить · Ещё раз · Пропустить)
export function pausePhone() {
  const c = cpx, f = phoneFrame(paperUI() && !!art("menu_bg"));         // SPEC-020: бумажный лист (без картинок — как раньше, без листа)
  pLabel(L().pause, UW / 2, UH / 2 - c(56), "title", 44, "#fff");
  endRow(f.X0, f.X1 - f.X0, UH / 2, c(60), pauseActions().map(a => [...a, c(170)]));
}
// the buttons of an end card in one row inside the card's content box [x, x + w]: [label, colour, action, preferred width] each, the first one the card's main button (btnlayout decides the rest); `up`: y is the bottom row's top
const endRow = (x, w, y, h, acts, up = false) => rowButtons({ x, y, w }, acts.map(([text, color, act, pref], i) => ({ text, color, act, pref, role: i ? "normal" : "main" })), { role: "normal", h, up });
// SPEC-009/017: победа на телефоне
export function endPhone() {
  const c = cpx;
  // слева — заголовок и звёзды, справа — итоги и монетки, внизу — кнопки
  const onPaper = paperUI() && !!art("menu_bg"), { X0, X1, Y0, Y1, g } = phoneFrame(onPaper), lx = X0 + (X1 - X0) * 0.27, rx = X0 + (X1 - X0) * 0.72, colW = (X1 - X0) * 0.44;
  const rw = lastReward || NO_REWARD, bh = c(56);
  // слева: заголовок, строка под ним, звёзды и за что они; справа — строки награды и итог (SPEC-009)
  // SPEC-022: «Папа снова добрый!» — до двух строк, строка под ним — сразу под заголовком
  // SPEC-033 AC 12: между заголовком и строкой — не меньше WIN_GAP × кегль строки; заголовок мельчает первым (до своего самого мелкого,
  // потом остаётся как есть) так, чтобы заголовок, зазор и строка уместились над звёздами
  const sub = pRows(winText(), "main", 16, colW, 2, 900), ty0 = Y0 + c(4), gap = Math.max(c(2), LOOK.WIN_GAP * sub.sz), room = Y0 + c(LOOK.WIN_STARS.y) - c(LOOK.WIN_STARS.r) - c(LOOK.WIN_STARS.gap) - ty0 - sub.h - gap;
  let tb = pRows(winTitle(), "title", 32, colW, 2, 900);
  for (let css = 31; tb.h > room && css >= LOOK.PHONE_TEXT.title; css--) tb = pRows(winTitle(), "title", css, colW, 2, 900);
  tb.rows.forEach((r, i) => label(r, lx, ty0 + tb.lh * (i + 0.5), tb.sz, "#ffcf33"));
  noteText("title", tb.sz);
  ui.hudRects.push({ id: "win:title", x: lx - tb.w / 2, y: ty0, w: tb.w, h: tb.h, text: tb.rows.join(" ") });
  const sy = ty0 + tb.h + gap;
  pDraw(sub, lx, sy, endInk("text", "#fff"));
  ui.hudRects.push({ id: "win:sub", x: lx - sub.w / 2, y: sy, w: sub.w, h: sub.h, text: sub.rows.join(" "), size: sub.sz });
  const W = LOOK.WIN_PHONE;
  for (let k = 0; k < CFG.STARS_PER_LEVEL; k++) drawStarArt(lx - c(W.starStep) + k * c(W.starStep), Y0 + c(LOOK.WIN_STARS.y), c(LOOK.WIN_STARS.r), k < rw.stars);
  winChecks(rw).forEach(([okk, txt], i) => {
    pLabel((okk ? "✔ " : "✘ ") + txt, lx, Y0 + c(W.checksY) + i * c(W.checksStep), "main", 15, okk ? endInk("good", "#bbf7d0") : endInk("off", "#cbd5e1"), "center", colW);
  });
  // SPEC-016: под строками звёзд и наградой, над кнопками, по центру экрана — во всю ширину (испанский текст в левую колонку не влезал); SPEC-109: звёзды, награда и состязание кончаются над ней
  const noteY = Math.min(Y0 + c(262), Y1 - bh - g - c(15)), bottom = (winNotes().length ? noteY - c(15) : Y1 - bh - g) - c(4);
  drawRewardLines(rw, rx - colW / 2, Y0 + c(14), colW, { rowH: c(28), maxH: bottom - Y0 - c(14) }, c(17), cpx(LOOK.PHONE_TEXT.main), c(26), cpx(LOOK.PHONE_TEXT.title));
  const cy = Y0 + c(W.contestY);
  if (rw.contest) drawContest(rw, { x: lx - colW / 2, y: cy, w: colW, h: bottom - cy }, { size: c(16), min: cpx(LOOK.PHONE_TEXT.main), rowMax: c(24) });
  drawBonusNote(UW / 2, noteY, X1 - X0 - 2 * g, c(28), 15);
  const acts = endActions().map((a, i) => [...a, c([200, 150, 150][i])]);
  endRow(X0, X1 - X0, Y1 - bh, bh, acts, true);
}

// SPEC-110: the lose screen's picture (Dad flexing, the kids laughing on the bench; assets/lose_scene.webp) — or, without it, two big emoji — in a `side` px square centred at (cx, cy)
function drawLoseScene(cx, cy, side) {
  if (drawArtFit("lose_scene", cx, cy, side)) return;
  label("💪", cx - side * 0.2, cy, side * 0.45, "#fff"); label("😆", cx + side * 0.22, cy + side * 0.1, side * 0.35, "#fff");
}
// SPEC-110: what the lost level paid (exactly what leaving early pays: the hugs, the rescues, the star coins) as the reward lines, or "No coins this time"; `box` { x, y, w, h }: the room it has, `T` the sizes of drawRewardLines
function drawLoseCoins(box, T) {
  const rw = lastReward;
  if (rw && rw.parts.length) { drawRewardLines(rw, box.x, box.y, box.w, { rowH: T.row, maxH: box.h }, T.size, T.min, T.big, T.bigMin); return; }
  const t = fitLine(L().loseNoCoins, T.size, T.min, box.w);
  label(t.text, box.x + box.w / 2, box.y + t.sz * 0.7, t.sz, endInk("off", "#cbd5e1"), "center");
  if (PHONE) noteText("main", t.sz);
  ui.hudRects.push({ id: "lose:nocoins", x: box.x + (box.w - t.w) / 2, y: box.y + t.sz * 0.1, w: t.w, h: t.sz * 1.2, text: t.text, size: t.sz });
}
// SPEC-110: the lose screen on a phone: left — the title, the line and what was earned, right — the picture; the buttons at the bottom
export function losePhone() {
  const c = cpx, P = LOOK.LOSE_PHONE, onPaper = paperUI() && !!art("menu_bg"), { X0, X1, Y0, Y1, g } = phoneFrame(onPaper), lx = X0 + (X1 - X0) * 0.27, colW = (X1 - X0) * 0.44, bh = c(56);
  const ty0 = Y0 + c(4), min = cpx(LOOK.PHONE_TEXT.title);
  const tb = clipRows(pRows(loseTitle(), "title", P.title, colW, 2, 900), 2);
  tb.rows.forEach((r, i) => label(r, lx, ty0 + tb.lh * (i + 0.5), tb.sz, "#ffcf33"));
  noteText("title", tb.sz);
  ui.hudRects.push({ id: "lose:title", x: lx - tb.w / 2, y: ty0, w: tb.w, h: tb.h, text: tb.rows.join(" "), size: tb.sz });
  const sub = pRows(L().loseSub, "main", P.sub, colW, 2, 900), sy = ty0 + tb.h + Math.max(c(2), LOOK.WIN_GAP * sub.sz);
  pDraw(sub, lx, sy, endInk("text", "#fff"));
  ui.hudRects.push({ id: "lose:sub", x: lx - sub.w / 2, y: sy, w: sub.w, h: sub.h, text: sub.rows.join(" "), size: sub.sz });
  const top = sy + sub.h + c(P.linesGap), bottom = Y1 - bh - g - c(4);
  drawLoseCoins({ x: lx - colW / 2, y: top, w: colW, h: bottom - top }, { row: c(24), size: c(16), min: cpx(LOOK.PHONE_TEXT.main), big: c(22), bigMin: min });
  const side = Math.min((X1 - X0) * P.picSide, bottom - Y0);
  drawLoseScene(X0 + (X1 - X0) * 0.72, (Y0 + bottom) / 2, side);
  endRow(X0, X1 - X0, Y1 - bh, bh, endActions().map((a, i) => [...a, c([200, 150][i] ?? 150)]), true);
}
// SPEC-110: the lose screen on a computer: the title and the line over the picture (left) and the earned lines (right)
export function loseDesktop() {
  const f = endPaper(LOOK.PAPER.loseBox), D = LOOK.LOSE_DESK, T = LOOK.WIN_TITLE_DESK, maxW = f.w - 60;
  const tr = titleRows(loseTitle(), T.size, T.min, maxW, 2), lh = tr.sz * 1.2, top = f.y + D.titleY;
  tr.rows.forEach((r, i) => label(r, UW / 2, top + lh * (i + 0.5), tr.sz, "#ffcf33"));
  ui.hudRects.push({ id: "lose:title", x: UW / 2 - tr.w / 2, y: top, w: tr.w, h: tr.rows.length * lh, text: tr.rows.join(" "), size: tr.sz });
  const sy = top + tr.rows.length * lh + D.subGap, sub = lineRect("lose:sub", labelFit(L().loseSub, UW / 2, sy + 12, 22, maxW, endInk("text", "#fff"), "center", 14), UW / 2, sy + 12);
  const y0 = sy + sub.size + D.subGap, bottom = f.y + f.h - D.buttonsH - 14, side = Math.min(D.pic, bottom - y0);
  drawLoseScene(UW / 2 - D.pic / 2 - 10, (y0 + bottom) / 2, side);
  drawLoseCoins({ x: UW / 2 + 40, y: y0, w: D.linesW, h: bottom - y0 }, { row: 30, size: 19, min: 12, big: 26, bigMin: 16 });
  const acts = endActions(), widths = acts.length === 1 ? [340] : [260, 200];
  endRow(f.x, f.w, f.y + f.h - D.buttonsH, D.buttonsH, acts.map((a, i) => [...a, widths[i]]));
}

// SPEC-020: на бумаге надписи итогов — чернилами (LOOK.PAPER.ink[key]), без картинок — светлые, как раньше (dark)
const endInk = (key, dark) => (paperUI() && art("menu_bg") ? LOOK.PAPER.ink[key] : dark);
// SPEC-020: бумажный лист под экраном паузы / победы на компьютере: box = [ширина, верх, высота] (UI px) → the card's content box
const endPaper = box => drawCard(UW / 2 - box[0] / 2, box[1], box[0], box[2], 30, true);
// пауза и победа на компьютере
export function pauseDesktop() {
  const f = endPaper(LOOK.PAPER.pauseBox);
  label(L().pause, UW / 2, UH / 2 - 70, 56, "#fff");
  endRow(f.x, f.w, UH / 2, 66, pauseActions().map(a => [...a, 200]));
}
export function winDesktop() {
  const f = endPaper(LOOK.PAPER.winBox);
  // SPEC-033 AC 12: строка под заголовком рисуется первой, заголовок не выше, чем оставляет зазор LOOK.WIN_GAP × её кегль
  const sub = lineRect("win:sub", labelFit(winText(), UW / 2, 146, 22, LOOK.PAPER.winBox[0] - 60, endInk("text", "#fff"), "center", 14), UW / 2, 146);
  // SPEC-022: «Папа снова добрый!» — одна строка, мельчает до 30; не влезла и такой (длинный босс, широкий шрифт) — две строки над зазором
  const title = winTitle(), maxW = LOOK.PAPER.winBox[0] - 60;
  const T = LOOK.WIN_TITLE_DESK, tr = titleRows(title, T.size, T.min, maxW, 2);
  if (tr.rows.length === 1) {                      // one row: as big as the gap allows, down to T.min / the box width
    lineRect("win:title", labelFit(title, UW / 2, 92, Math.min(60, (sub.y - LOOK.WIN_GAP * sub.size - 92) / 0.6), maxW, "#ffcf33", "center", T.size), UW / 2, 92);
  } else {                                         // too long for one row even at T.size: two rows above the gap
    const lh = tr.sz * 1.2, top = sub.y - LOOK.WIN_GAP * sub.size - tr.rows.length * lh;
    tr.rows.forEach((r, i) => label(r, UW / 2, top + lh * (i + 0.5), tr.sz, "#ffcf33"));
    ui.hudRects.push({ id: "win:title", x: UW / 2 - tr.w / 2, y: top, w: tr.w, h: tr.rows.length * lh, text: title });
  }
  const rw = lastReward || NO_REWARD;
  // слева — звёзды и за что они, справа — строки награды и итог (SPEC-009)
  const lx = UW / 2 - 190;
  for (let k = 0; k < CFG.STARS_PER_LEVEL; k++) drawStarArt(lx - 80 + k * 80, 214, 32, k < rw.stars);
  winChecks(rw).forEach(([okk, txt], i) => {
    labelFit((okk ? "✔ " : "✘ ") + txt, lx, 274 + i * 30, 18, 340, okk ? endInk("good", "#bbf7d0") : endInk("off", "#cbd5e1"));
  });
  const D = LOOK.WIN_DESK;
  drawRewardLines(rw, UW / 2 + 20, 186, 340, { rowH: 30, maxH: D.bottom - 186 }, 19, 12, 26, 16);
  if (rw.contest) drawContest(rw, { x: lx - 180, y: D.contestY, w: 360, h: D.bottom - D.contestY }, { size: 18, min: 12, rowMax: 28 });
  drawBonusNote(UW / 2, D.noteY, LOOK.PAPER.winBox[0] - 60, 40, 20);   // SPEC-016: под строками, над кнопками
  const acts = endActions();
  endRow(f.x, f.w, D.buttonsY, 66, acts.map((a, i) => [...a, acts.length === 1 ? 340 : i ? 200 : 260]));
}
