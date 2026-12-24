// SPEC-011: the phone mini-map and the edge arrows (SPEC-005, SPEC-010). Client module.

import { H, TAU, W } from "../../core/config.js";
import { bigCalm } from "../../core/vision.js";
import { clamp } from "../../core/util.js";
import { LOOK } from "../look.js";
import { P_COLORS } from "../outfits.js";
import { ctx, UH, UW, VIEW } from "../screen.js";
import { mode, ui } from "../state.js";
import { camHero, camRect, toScreen } from "../three/camera.js";
import { coneBuf } from "../three/sync.js";
import { THEMES } from "../three/themes.js";
import { circle, drawHeart, drawStar, fillStroke } from "./draw.js";
import { circleOn, rrOn } from "./canvas.js";
import { blitPicture } from "./picture.js";
import { label } from "./text.js";
import { cpx, minimapRect, phoneOccluders, showMinimap } from "./layout.js";
import { G } from "../../core/active.js";

// ---------- Мини-карта и стрелки у края (SPEC-005, только телефон) ----------
// mmState — один объект на все кадры; маркеры — переиспользуемые объекты (mmCount штук нарисовано в этом кадре)
export let mmBase = null, mmDraws = 0;
let mmKey = "";
export const mmState = { x: 0, y: 0, w: 0, h: 0, alpha: 1, markers: [] };
export let mmCount = 0;
// смесь двух цветов "#rrggbb" (f = доля второго)
function mixHex(a, b, f) {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const p = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), x = p(a), y = p(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * f)).join(",")})`;
}
// нижний слой (SPEC-010: без заливки земли и полов): стены, домики соседей, стены арены и лабиринта — тёмные силуэты
// своего цвета; вода — голубая; домик маленьких и дом Большого — светлая заливка с контуром; кусты, деревья, камни — точки.
// Рисуется один раз на уровень (номер и попытку из levelInfo), место и размер; перезапуск того же уровня ничего не перерисовывает
const MM_DARK = "#1e293b", MM_WATER = "#38bdf8", MM_BUSH = "#2e8b3e";
function minimapBase(r) {
  const li = G.levelInfo || {}, key = [li.world, li.lv, li.attempt, li.fallback, r.w, VIEW].join(":");
  if (mmBase && key === mmKey) return mmBase;
  mmKey = key; mmDraws++;
  const th = THEMES[li.world || G.world], c = mmBase || (mmBase = document.createElement("canvas"));
  c.width = Math.max(1, Math.round(r.w * VIEW)); c.height = Math.max(1, Math.round(r.h * VIEW));   // новый размер — холст чистый
  const g = c.getContext("2d");
  g.setTransform(c.width / W, 0, 0, c.height / H, 0, 0);          // рисуем в px карты
  paintMapBase(g, G, th, W / r.w);                                 // px карты на UI px
  return c;
}
// SPEC-041 (из minimapBase): те же цвета и фигуры на любом холсте g в px карты (setTransform уже стоит); карта — всё, что читается из
// игры: { safeZone, dangerZone, obstacles, bushes } (G или предпросмотр уровня на карточке); px — px карты на px холста (толщина линий)
export function paintMapBase(g, map, th, px) {
  const L = LOOK.MINIMAP_LOOK, ui = px;
  const dark = col => mixHex(col, MM_DARK, L.dark);
  const zone = (z, col) => {
    if (!z) return;
    const lw = L.zoneLine * ui;
    g.globalAlpha = L.zone; g.fillStyle = col; g.fillRect(z.x, z.y, z.w, z.h); g.globalAlpha = 1;
    g.lineWidth = lw; g.strokeStyle = col; g.strokeRect(z.x + lw / 2, z.y + lw / 2, z.w - lw, z.h - lw);
  };
  zone(map.safeZone, th.walls.home[0]); zone(map.dangerZone, th.walls.bighome[0]);
  for (const o of map.obstacles) {
    // SPEC-016: у места с воротами (deco.goal — Поле) пруд — это ворота: рисуются цветом рамки, не водой
    if (o.kind === "water" || o.kind === "pond") { g.fillStyle = o.kind === "pond" && !o.fountain && th.deco?.goal ? th.deco.goal : MM_WATER; g.fillRect(o.x, o.y, o.w, o.h); continue; }
    if (o.kind === "tree" || o.kind === "rock") {
      g.fillStyle = dark(o.kind === "tree" ? MM_BUSH : "#94a3b8");
      g.beginPath(); g.arc(o.x, o.y, o.r * L.tree, 0, TAU); g.fill(); continue;
    }
    const col = o.kind === "cottage" ? th.cottage?.roof || "#ef4444"
      : o.kind === "maze" || o.kind === "hedge" ? th.maze?.wall || "#3f9a4a"
      : (th.walls[o.kind] || th.walls.build)[0];
    g.fillStyle = dark(col);
    if (o.shape === "circle") { g.beginPath(); g.arc(o.x, o.y, o.r, 0, TAU); g.fill(); }
    else g.fillRect(o.x, o.y, o.w, o.h);
  }
  g.fillStyle = dark(MM_BUSH);
  for (const b of map.bushes) { g.beginPath(); g.arc(b.x, b.y, b.r * L.bush, 0, TAU); g.fill(); }
}
function mark(kind, x, y, r = 0) {
  const m = mmState.markers[mmCount] || (mmState.markers[mmCount] = { kind: "", x: 0, y: 0, r: 0 });
  m.kind = kind; m.x = x; m.y = y; m.r = r; mmCount++;
}
// SPEC-010: герой или Большой (точка ног на экране) под мини-картой с запасом MINIMAP_UNDER_PAD → вся карта бледнеет
export let mmAlpha = 1;
function minimapUnder() {
  const r = minimapRect(), p = LOOK.MINIMAP_UNDER_PAD;
  return [camHero(), G.big].some(o => {
    if (!o) return false;
    const s = toScreen(o.x, o.y);
    return s.x > r.x - p && s.x < r.x + r.w + p && s.y > r.y - p && s.y < r.y + r.h + p;
  });
}
// каждый кадр из главного цикла (после камеры): прозрачность ровно идёт к цели, весь путь — за MINIMAP_FADE_TIME
export function updateMinimapFade(dt) {
  if (!showMinimap()) { mmAlpha = 1; return; }
  const lo = LOOK.MINIMAP_UNDER_ALPHA, to = minimapUnder() ? lo : 1, d = dt * (1 - lo) / LOOK.MINIMAP_FADE_TIME;
  mmAlpha = to < mmAlpha ? Math.max(to, mmAlpha - d) : Math.min(to, mmAlpha + d);
}
// верхний слой: герой, боты, упавшие (мигают), Большой с конусом, звёздочки, предметы, рамка камеры.
// Точки — полной яркости (× mmAlpha) с тонким тёмным контуром, не меньше MINIMAP_LOOK.dot.
// SPEC-112: the mini-map has a canvas of its own (its plate, base, cone, dots and frame), painted at most LOOK.MINIMAP_HZ times a second of the visual clock `t` and of the game's clock — and at once when its place, its
// size, the screen scale, its opacity or the game change — and copied on every frame. The canvas is a little larger than the plate: its border reaches half its width outside.
const MM_PAD = 3;
const painted = { cv: null, pic: null, key: "", game: null, t: -Infinity, gt: -Infinity };
export let mmPaints = 0;   // for the tests (__bb.minimap.paints)
// what the painting steps share: the canvas, the plate, the opacity and the scale of the map
const S = { c: null, r: null, A: 1, sx: 1, sy: 1 };
const X = x => S.r.x + x * S.sx, Y = y => S.r.y + y * S.sy;
// a dot at the place of o (anything with x and y) of at least MINIMAP_LOOK.dot, with a dark outline and, for the hero, a white ring; the touch tests find it by its mark
function dot(kind, o, rad, fill, ring) {
  const { c } = S, L = LOOK.MINIMAP_LOOK, R = Math.max(rad, L.dot), px = X(o.x), py = Y(o.y);
  circleOn(c, px, py, R); c.fillStyle = fill; c.fill();
  if (ring) { circleOn(c, px, py, R - L.outline); c.lineWidth = L.ringW; c.strokeStyle = ring; c.stroke(); }
  circleOn(c, px, py, R); c.lineWidth = L.outline; c.strokeStyle = MM_DARK; c.stroke();
  mark(kind, px, py, R);
}
function paintBackdrop() {
  const { c, r, A } = S;
  rrOn(c, r.x, r.y, r.w, r.h, LOOK.MINIMAP_LOOK.radius); c.globalAlpha = A * LOOK.MINIMAP_BG_ALPHA; c.fillStyle = "#0f172a"; c.fill();
  c.clip();
  c.globalAlpha = A * LOOK.MINIMAP_BASE_ALPHA; c.drawImage(minimapBase(r), r.x, r.y, r.w, r.h);
}
// конус Большого — тот же многоугольник и то же «спокоен», что в 3D
function paintCone() {
  const { c, A } = S, L = LOOK.MINIMAP_LOOK, vp = coneBuf, calm = bigCalm();   // посчитан в этом же кадре для 3D-конуса (updateCone)
  if (G.big.inside) return;                               // SPEC-051: Dad is inside his house during the coin rain — no cone
  c.beginPath(); c.moveTo(X(vp[0]), Y(vp[1]));
  for (let i = 2; i < vp.length; i += 2) c.lineTo(X(vp[i]), Y(vp[i + 1]));
  c.closePath(); c.globalAlpha = A * (calm ? L.coneCalm : L.cone); c.fillStyle = calm ? "#fff" : "#facc15"; c.fill();
  mark("cone", X(G.big.x), Y(G.big.y));
}
function paintPickups() {
  const L = LOOK.MINIMAP_LOOK, D = L.dots;
  S.c.globalAlpha = S.A;
  for (const s of G.bonusStars) dot("star", s, D.star, "#facc15");
  if (G.rain) for (const k of G.rain.coins) if (!k.by && !G.rain.over && G.rain.t >= k.land) dot("star", k, D.star, "#facc15");   // SPEC-051: the coins of the rain, like the bonus stars
  for (const it of G.items) dot("item", it, D.item, "#fb923c");
  if (G.snake) dot("snake", G.snake, D.snake, L.snakeFill, L.snakeRing);   // SPEC-118: where she hides
}
function paintKids(blink) {
  const { c, A } = S, L = LOOK.MINIMAP_LOOK, hero = camHero();
  for (const l of G.littles) {
    if (l === hero) continue;
    if (l.state === "down") { dot("downed", l, L.dots.downed, blink ? "#22c55e" : "#fff"); continue; }
    c.globalAlpha = A * (l.state === "home" || l.state === "rest" ? L.rest : 1);
    dot("bot", l, L.dots.bot, "#fff"); c.globalAlpha = A;
  }
  if (!G.big.inside) dot("big", G.big, L.dots.big, "#ef4444");
  if (hero) dot("hero", hero, L.dots.hero, hero.state === "down" && blink ? "#fff" : P_COLORS[0], "#fff");
}
function paintFrame() {
  const { c, A } = S, L = LOOK.MINIMAP_LOOK, v = camRect();
  c.globalAlpha = A * L.frameShade; c.lineWidth = L.frameShadeW; c.strokeStyle = MM_DARK; c.strokeRect(X(v.x), Y(v.y), v.w * S.sx, v.h * S.sy);
  c.globalAlpha = A * L.frame; c.lineWidth = L.frameW; c.strokeStyle = "#fff"; c.strokeRect(X(v.x), Y(v.y), v.w * S.sx, v.h * S.sy);
  mark("view", X(v.x + v.w / 2), Y(v.y + v.h / 2));
}
function paintMinimap(c, r, t, A) {
  Object.assign(S, { c, r, A, sx: r.w / W, sy: r.h / H });
  mmCount = 0;
  c.setTransform(VIEW, 0, 0, VIEW, 0, 0);
  c.clearRect(0, 0, r.w + 2 * MM_PAD, r.h + 2 * MM_PAD);
  c.translate(MM_PAD - r.x, MM_PAD - r.y);
  c.save();
  paintBackdrop(); paintCone(); paintPickups(); paintKids(Math.sin(t * 10) > 0); paintFrame();
  c.restore();
  const L = LOOK.MINIMAP_LOOK;
  c.globalAlpha = A * L.border;
  rrOn(c, r.x, r.y, r.w, r.h, L.radius); c.lineWidth = L.borderW; c.strokeStyle = "#fff"; c.stroke();
}
export function drawMinimap(t) {
  const r = minimapRect(), A = mmAlpha, key = [r.x, r.y, r.w, r.h, VIEW, A].join(":"), every = 1 / LOOK.MINIMAP_HZ, p = painted;
  if (key !== p.key || G !== p.game || Math.abs(t - p.t) >= every || Math.abs(G.stats.time - p.gt) >= every) {
    const cv = p.cv || (p.cv = document.createElement("canvas")), w = Math.ceil((r.w + 2 * MM_PAD) * VIEW), h = Math.ceil((r.h + 2 * MM_PAD) * VIEW);
    if (!p.pic || cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; p.pic = { cv, w: w / VIEW, h: h / VIEW }; }
    paintMinimap(cv.getContext("2d"), r, t, A);
    Object.assign(p, { key, game: G, t, gt: G.stats.time }); mmPaints++;
  }
  ctx.save(); ctx.globalAlpha = 1;   // (the opacity is in the picture)
  blitPicture(p.pic, r.x - MM_PAD, r.y - MM_PAD);
  ctx.restore();
  Object.assign(mmState, r); mmState.alpha = A; ui.mmShown = true;
}
// стрелки у края экрана: Большой (красная) и упавшие друзья (зелёная с ❗), если их не видно —
// за краем экрана или под мини-картой, кружками команды, верхней полосой; на линии герой → цель,
// в стороне от мини-карты, табличек HUD и кнопок (от идеального места идём по краю в обе стороны)
// a point of the screen that is on it and under none of `hidden`
export const inView = (p, hidden) => p.x >= 0 && p.x <= UW && p.y >= 0 && p.y <= UH && !hidden.some(b => p.x > b.x && p.x < b.x + b.w && p.y > b.y && p.y < b.y + b.h);
// what gets an arrow without being asked for: the Big One and a fallen friend
const dangers = hero => [...(G.big.inside ? [] : [{ kind: "big", o: G.big }]), ...G.littles.filter(l => l !== hero && l.state === "down").map(o => ({ kind: "downed", o }))];
// an arrow's colour and the sign on its disc, by kind
const ARROW_KIND = Object.freeze({
  big: { color: () => "#ef4444", sign: (x, y, r) => drawHeart(x, y - r * 0.45, r * 0.95, "#fff", false) },
  downed: { color: () => "#22c55e", sign: (x, y, r) => label("❗", x, y + 1, r * 1.1, "#fff") },
  lesson: { color: () => LOOK.LESSON_LOOK.color, sign: (x, y, r) => drawStar(x, y, r * 0.7, false) }
});
// the arrows at the edge: the dangers, or — SPEC-126 — the lesson's own target: with what else hides it
export function drawEdgeArrows(more = null, occluded = null) {
  const hero = camHero();
  if (!hero || mode !== "play") return;
  const R = cpx(LOOK.ARROW_D / 2), E = R * 1.55;                      // E — с кончиком стрелки
  const hs = toScreen(hero.x, hero.y), hidden = occluded ?? phoneOccluders();
  const x0 = E + 2, x1 = UW - E - 2, y0 = E + 2, y1 = UH - E - 2, Wd = x1 - x0, Ht = y1 - y0, per = 2 * (Wd + Ht);
  const blocks = [minimapRect(), ...ui.buttons, ...ui.hudRects];
  const free = (x, y) => {
    for (const b of blocks) if (x > b.x - E - 2 && x < b.x + b.w + E + 2 && y > b.y - E - 2 && y < b.y + b.h + E + 2) return false;
    for (const a of ui.edgeArrows) if (Math.abs(x - a.x) < 2 * E && Math.abs(y - a.y) < 2 * E) return false;
    return true;
  };
  // точка на краю по пути вдоль периметра (по часовой от левого верхнего угла)
  let px = 0, py = 0;
  const at = s => {
    s = ((s % per) + per) % per;
    if (s < Wd) { px = x0 + s; py = y0; } else if (s < Wd + Ht) { px = x1; py = y0 + s - Wd; }
    else if (s < 2 * Wd + Ht) { px = x1 - (s - Wd - Ht); py = y1; } else { px = x0; py = y1 - (s - 2 * Wd - Ht); }
  };
  const targets = more ?? dangers(hero);
  for (const { kind, o } of targets) {
    const ts = toScreen(o.x, o.y);
    if (inView(ts, hidden)) continue;
    const a = Math.atan2(ts.y - hs.y, ts.x - hs.x), dx = Math.cos(a), dy = Math.sin(a);
    let k = Infinity;
    if (dx > 1e-6) k = Math.min(k, (x1 - hs.x) / dx); else if (dx < -1e-6) k = Math.min(k, (x0 - hs.x) / dx);
    if (dy > 1e-6) k = Math.min(k, (y1 - hs.y) / dy); else if (dy < -1e-6) k = Math.min(k, (y0 - hs.y) / dy);
    const ix = clamp(hs.x + dx * k, x0, x1), iy = clamp(hs.y + dy * k, y0, y1);
    // идеальное место → координата вдоль периметра
    const s0 = Math.abs(iy - y0) < 0.5 ? ix - x0 : Math.abs(ix - x1) < 0.5 ? Wd + iy - y0 : Math.abs(iy - y1) < 0.5 ? Wd + Ht + x1 - ix : 2 * Wd + Ht + y1 - iy;
    let fx = ix, fy = iy;
    if (!free(ix, iy)) {
      for (let d = 4; d < per / 2; d += 4) {
        at(s0 + d); if (free(px, py)) { fx = px; fy = py; break; }
        at(s0 - d); if (free(px, py)) { fx = px; fy = py; break; }
      }
    }
    const col = ARROW_KIND[kind].color();
    ctx.save(); ctx.translate(fx, fy); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(E, 0); ctx.lineTo(R * 0.75, -R * 0.55); ctx.lineTo(R * 0.75, R * 0.55); ctx.closePath(); fillStroke(col, 2.5, "#fff");
    ctx.restore();
    circle(fx, fy, R); fillStroke(col, 3, "#fff");
    ARROW_KIND[kind].sign(fx, fy, R);
    ui.edgeArrows.push({ kind, x: fx, y: fy, angle: a, r: E });
  }
}
