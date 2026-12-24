// SPEC-029: the fixed map of the lesson (split from practice.js: that one is asked by hearing.js, which level/build.js reaches through the tricks).
import { CELL, CFG, COLS, ROWS } from "./config.js";
import { mulberry32 } from "./util.js";
import { applyWorld, connectivity } from "./level/build.js";
import { houseDoor, placeSmallHome } from "./level/generate.js";
import { BIG_HOUSE, bigHouse, hWallTo, vWallTo } from "./level/layouts.js";
import { G } from "./active.js";

// ---------- SPEC-029: карта тренировок обучения ----------
// Своя, всегда одна и та же (без случайности): поляна в левом верхнем углу ≈ CFG.TUTORIAL.mapArea площади карты (21 × 14 клеток
// из 30 × 20), за живой изгородью — деревья. Домик маленьких слева вверху (как везде), дом папы в правом нижнем углу поляны;
// на поляне — кусты, пара деревьев, камень и лужа (места — CFG.TUTORIAL_LOOK). Уровень Парка 1 и остальные не меняются.
export function tutorialMapRect() {
  const k = Math.sqrt(CFG.TUTORIAL.mapArea);
  return { x: 0, y: 0, w: Math.round(COLS * k), h: Math.round(ROWS * k) };
}
function tutorialLevelGen() {
  const items = [], R = tutorialMapRect(), T = CFG.TUTORIAL_LOOK;
  const lc = { items, hWall: (x1, x2, y, kind, gaps = []) => hWallTo(items, x1, x2, y, kind, gaps), vWall: (x, y1, y2, kind, gaps = []) => vWallTo(items, x, y1, y2, kind, gaps),
    small: null, doors: { small: [], big: [] } };
  placeSmallHome(lc);
  const x0 = R.w - BIG_HOUSE, y0 = R.h - BIG_HOUSE, bigDoors = [{ side: "top", at: 2 }, { side: "left", at: 2 }];
  bigHouse(items, x0, y0, bigDoors);
  hWallTo(items, 0, R.w, R.h, "hedge"); vWallTo(items, R.w, 0, R.h - 1, "hedge");   // изгородь по краю поляны
  for (const [x, y] of T.bushes) items.push({ t: "bush", x, y });
  for (const [x, y] of T.trees) items.push({ t: "tree", x, y, v: "round", s: 1 });
  for (const [x, y] of T.rocks) items.push({ t: "rock", x, y, s: 1 });
  for (const [x, y, w] of T.ponds) items.push({ t: "pond", x, y, w, h: 2 });
  // за изгородью — деревья через одну клетку (просто вид: туда никто не ходит)
  for (let y = 0; y < ROWS; y += T.outStep) for (let x = R.w + 2 + (y / T.outStep) % 2; x < COLS; x += T.outStep) items.push({ t: "tree", x, y, v: (x + y) % 3 ? "pine" : "round", s: 1 });
  for (let y = R.h + 2; y < ROWS; y += T.outStep) for (let x = (y % 2); x < R.w + 2; x += T.outStep) items.push({ t: "tree", x, y, v: (x + y) % 3 ? "round" : "pine", s: 1 });
  const fr = mulberry32(T.flowerSeed), fl = [];
  for (let i = 0; i < T.flowers; i++) fl.push({ x: fr() * R.w * CELL, y: fr() * R.h * CELL, c: T.flowerColors[Math.floor(fr() * T.flowerColors.length)] });
  return { type: "meadow", items, small: lc.small, big: [x0 + 3, y0 + 2], flowers: fl,
    doors: { small: lc.doors.small, big: bigDoors.map(d => houseDoor(x0, y0, BIG_HOUSE, BIG_HOUSE, d)) }, meta: {} };
}
export function applyTutorialMap() {
  applyWorld(tutorialLevelGen());
  G.reachable = connectivity().seen;
  G.levelInfo = { world: G.world, lv: G.level, type: "tutorial", attempt: 0, fallback: false, cached: false, ms: 0 };
}
