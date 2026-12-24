// SPEC-011: movement and collisions along the paths — resolveWalls, moveEntity and the steering (steerPoint / steerTo) that follows the A* of
// grid.js and keeps out of the Big One's cone (vision.js). SPEC-039: the grid queries live in grid.js, the seeing in vision.js. Core module.
import { CFG, H, W } from "./config.js";
import { clamp, rand } from "./util.js";
import { bigGrid, detourCost, findPath, wallOn } from "./grid.js";
import { trickDadSolid, trickKidCost } from "./tricks/query.js";
import { inCone } from "./vision.js";
import { inDangerXY, losWide, moveSolidAt, moveSolidBigAt } from "./world.js";
import { G } from "./active.js";

// ---------- Движение ----------
// the walls that block movement, as plain numbers for the hottest loop of a step: WALL = [shape, x, y, w or r, h]. Cached per obstacle
// list; a replaced or grown list is read again (a wall already in a list is never moved or swapped)
const RECT = 0, CIRCLE = 1, WALL = 5;
const wallCache = new WeakMap();
function wallsOf(list) {
  let walls = wallCache.get(list);
  if (walls && walls.count === list.length) return walls;
  const solid = list.filter(o => o.move), a = new Float64Array(solid.length * WALL);
  solid.forEach((o, i) => a.set(o.shape === "rect" ? [RECT, o.x, o.y, o.w, o.h] : [CIRCLE, o.x, o.y, o.r, 0], i * WALL));
  walls = { a, count: list.length };
  wallCache.set(list, walls);
  return walls;
}
// the point resolveWalls is pushing out of the walls: its own x, y, so the entity is written once
const at = new Float64Array(2);
function pushOutRect(r, ox, oy, w, h) {
  const x = at[0], y = at[1], nx = clamp(x, ox, ox + w), ny = clamp(y, oy, oy + h);
  const dx = x - nx, dy = y - ny, d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return;
  if (d2 > 1e-6) { const d = Math.sqrt(d2); at[0] = x + dx / d * (r - d); at[1] = y + dy / d * (r - d); return; }
  const left = x - ox, right = ox + w - x, top = y - oy, bottom = oy + h - y, m = Math.min(left, right, top, bottom);
  if (m === left) at[0] = ox - r; else if (m === right) at[0] = ox + w + r; else if (m === top) at[1] = oy - r; else at[1] = oy + h + r;
}
function pushOutCircle(r, ox, oy, or) {
  const dx = at[0] - ox, dy = at[1] - oy, d = Math.hypot(dx, dy) || 0.01, min = r + or;
  if (d < min) { at[0] += dx / d * (min - d); at[1] += dy / d * (min - d); }
}
export function resolveWalls(e) {
  const { a } = wallsOf(G.obstacles), r = e.r;
  at[0] = e.x; at[1] = e.y;
  for (let k = 0; k < a.length; k += WALL) {
    if (a[k] === RECT) pushOutRect(r, a[k + 1], a[k + 2], a[k + 3], a[k + 4]);
    else pushOutCircle(r, a[k + 1], a[k + 2], a[k + 3]);
  }
  const zone = e.isBig && G.safeZone;
  if (zone) pushOutRect(r, zone.x, zone.y, zone.w, zone.h);
  e.x = clamp(at[0], r, W - r);
  e.y = clamp(at[1], r, H - r);
}
export function moveEntity(e, vx, vy, dt) { e.x += vx * dt; e.y += vy * dt; resolveWalls(e); }


// SPEC-037: лежащий друг (state "down") не сдвигается (separate()) — для Большого он стена: расстояние от точки до отрезка и «близко к лежащему»
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, t = l2 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
  return Math.hypot(px - ax - dx * t, py - ay - dy * t);
}
// is there a spot on the straight way from e to (x, y), sampled at every fifth of it, where hit(x, y) holds
function onWay(e, x, y, hit) {
  for (let t = 0.2; t <= 1.001; t += 0.2) if (hit(e.x + (x - e.x) * t, e.y + (y - e.y) * t)) return true;
  return false;
}
function clearTo(e, x, y, avoidCone) {
  if (!losWide(e.x, e.y, x, y, e.r - 1, e.isBig ? moveSolidBigAt : moveSolidAt)) return false;
  // лежащий друг на отрезке — не прямо (кроме самой цели: к нему идут, поиск начинается у него)
  if (e.isBig && wallOn() && G.littles.some(l => l.state === "down" && Math.hypot(l.x - x, l.y - y) >= e.r + l.r && segDist(l.x, l.y, e.x, e.y, x, y) < e.r + l.r)) return false;
  if (!e.isBig && G.trick && onWay(e, x, y, trickKidCost)) return false;   // SPEC-042: not straight through a wave: A* goes round
  return !(avoidCone && G.big.stun <= 0 && G.big.blush <= 0 && onWay(e, x, y, inCone));
}
// Куда идти к цели (gx, gy): сама цель, если путь прямой, иначе следующая точка пути A*. e.path/e.repath — память пути;
// repathIn — через сколько пересчитать (боты и Большой — случайно; автопилот — своё число, игровой rng() не трогает)
export function steerPoint(e, gx, gy, dt, avoidCone, repathIn = () => rand(0.3, 0.45)) {
  e.repath -= dt;
  let tx = gx, ty = gy;
  if (!clearTo(e, gx, gy, avoidCone)) {
    if (e.repath <= 0 || !e.path.length) {
      const cost = e.isBig ? ((x, y) => (avoidCone && inCone(x, y) ? 20 : 0) + detourCost(x, y))
        : (x, y) => (avoidCone && inCone(x, y) ? 20 : 0) + (inDangerXY(x, y) ? CFG.BOT_DANGER_COST : 0) + trickKidCost(x, y);   // дом Большого — «дорогой»; SPEC-042: волна — тоже
      e.path = findPath(e.x, e.y, gx, gy, cost, e.isBig ? bigGrid() : G.blocked);
      e.repath = repathIn();
    }
    while (e.path.length && Math.hypot(e.path[0].x - e.x, e.path[0].y - e.y) < 8) e.path.shift();
    while (e.path.length > 1 && clearTo(e, e.path[1].x, e.path[1].y, avoidCone)) e.path.shift();
    if (e.path.length) { tx = e.path[0].x; ty = e.path[0].y; }
    else if (e.isBig && trickDadSolid(gx, gy)) { tx = e.x; ty = e.y; }   // SPEC-042: no way to a goal inside a spray / a wave (he is already at its edge): he waits, he does not walk in
  } else e.path = [];
  return { tx, ty };
}
export function steerTo(e, gx, gy, speed, dt, avoidCone) {
  const { tx, ty } = steerPoint(e, gx, gy, dt, avoidCone);
  const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy);
  if (d < 1.5) return false;
  const sp = Math.min(speed, d / dt);
  moveEntity(e, dx / d * sp, dy / d * sp, dt);
  e.moveDir = Math.atan2(dy, dx);
  e.walk += dt * sp / 14;
  return true;
}
