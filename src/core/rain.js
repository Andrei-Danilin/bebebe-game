// SPEC-051: the coin rain after a boss — the "rain" phase between the win and the result. Core module (headless: the online Room runs it too).
// The win on level 20 of any world (the Boss stop of the map): Dad is already kind and home; every kid stands up where he is, coins fall
// around the players, the players collect for CFG.RAIN.TIME s (bots never do), then the result is final and the win screen shows the line.
import { CELL, CFG, COLS, ROWS, levelsPerWorld, worldDifficulty } from "./config.js";
import { cellIdx, freeCellNear, nearestExit } from "./grid.js";
import { emit, logEvent } from "./events.js";
import { levelSeed } from "./level/generate.js";
import { mulberry32 } from "./util.js";
import { pickKey, touchesStar } from "./pickup.js";
import { inDanger, inDangerXY, inSafe, moveSolidAt } from "./world.js";
import { G } from "./active.js";

// the rain falls after the win on level 20 of a world, never in a practice game
export const isRainLevel = () => !G.tutorialGame && G.level === levelsPerWorld();
// AC 3: the coins of a rain: BASE + PER_WORLD × the world's difficulty index on a first win, a share of it (rounded up) on a replay
export function rainCount(world, replay) {
  const R = CFG.RAIN, full = R.BASE + R.PER_WORLD * worldDifficulty(world);
  return replay ? Math.ceil(full * R.REPLAY_SHARE) : full;
}
// the game's rain state while the phase lasts (and after it, for the client's fade): G.rain = { t, over, count, seq, coins: [{ id, x, y, land, slot, by }],
// got: { [slot]: the coins' worth collected }, radius: { [slot]: the radius the coins fell in (cells) } }
// a coin: land — the second of the rain it lands (it can be taken from then on), slot — the player it fell for, by — the slot that took it ("" while it lies)
// AC 4: the walking distance (in cells) from kid l's cell to every cell: a Dijkstra over the cells a kid can walk (not a wall, a tree or water; Dad's house is not walked through),
// 8 ways, a diagonal step √2 and only when both cells beside it are free — so a hedge, a wall or the water lengthen the way; Infinity: no way
const STEPS = Object.freeze([[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]]);
export function walkDistances(l) {
  const N = COLS * ROWS, d = new Float64Array(N).fill(Infinity), done = new Uint8Array(N);
  const mask = new Uint8Array(N);                            // the walkable cells, made once per call
  for (let i = 0; i < N; i++) mask[i] = !G.blocked[i] && !inDangerXY(((i % COLS) + 0.5) * CELL, (((i / COLS) | 0) + 0.5) * CELL) ? 1 : 0;
  const open = i => mask[i] === 1;
  const sx = Math.min(COLS - 1, Math.max(0, Math.floor(l.x / CELL))), sy = Math.min(ROWS - 1, Math.max(0, Math.floor(l.y / CELL)));
  d[sy * COLS + sx] = 0;
  for (;;) {
    let u = -1, best = Infinity;
    for (let i = 0; i < N; i++) if (!done[i] && d[i] < best) { best = d[i]; u = i; }
    if (u < 0) break;
    done[u] = 1;
    const ux = u % COLS, uy = (u / COLS) | 0;
    for (const [dx, dy, w] of STEPS) {
      const x = ux + dx, y = uy + dy;
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      const v = y * COLS + x;
      if (done[v] || !open(v) || (dx && dy && (!open(uy * COLS + x) || !open(y * COLS + ux)))) continue;
      if (best + w < d[v]) d[v] = best + w;
    }
  }
  return d;
}
// the free cells within `radius` cells of WALKING from kid l (dist: his walkDistances), not in `taken`; → [{ x, y, c }] in cell order
const freeCell = (cx, cy) => {
  const i = cy * COLS + cx, p = { x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL };
  return !G.blocked[i] && !inSafe(p) && !inDanger(p);   // not a wall, a tree or water; not inside either house
};
function cellsAround(dist, radius, taken) {
  const out = [];
  for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
    if (dist[cy * COLS + cx] > radius || taken.has(cy * COLS + cx) || !freeCell(cx, cy)) continue;
    out.push({ x: (cx + 0.5) * CELL, y: (cy + 0.5) * CELL, c: cy * COLS + cx });
  }
  return out;
}
// AC 4: the coins for one player: `quota` of them on free cells within the radius of walking (it grows until they fit), at least SPACING cells apart and
// not on a cell another player's coin took; picked in a shuffled order of the rain's own rng (deterministic)
function placeFor(l, quota, placed, rnd, rain) {
  const R = CFG.RAIN, far = (COLS + ROWS) * 2, walk = walkDistances(l);
  let radius = R.RADIUS, picked;
  for (;; radius += R.RADIUS_GROW) {
    const cells = cellsAround(walk, radius, new Set(placed.map(q => q.c)));
    for (let i = cells.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cells[i], cells[j]] = [cells[j], cells[i]]; }
    picked = [];
    for (const c of cells) {
      if (picked.length >= quota) break;
      if ([...placed, ...picked].every(q => Math.hypot(q.x - c.x, q.y - c.y) >= R.SPACING * CELL - 0.001)) picked.push(c);
    }
    if (picked.length >= quota || radius > far) break;
  }
  rain.radius[l.slot] = radius;
  placed.push(...picked);
  return picked;
}
// a kid standing inside Dad's house goes out of the door where he is nearest to it (as throwOut does) — Dad is about to go in, and the coins are placed on what a kid can walk
function leaveDadsHouse(l) {
  const ex = nearestExit(l), c = freeCellNear(cellIdx(ex.x, ex.y));
  const p = c === cellIdx(ex.x, ex.y) && !moveSolidAt(ex.x, ex.y) ? ex : { x: (c % COLS + 0.5) * CELL, y: (((c / COLS) | 0) + 0.5) * CELL };
  l.x = p.x; l.y = p.y;
}
// AC 1 / 2: the rain starts (winNow calls it): Dad goes inside, every kid stands up and is safe, the map is cleared, the coins are placed
export function startRain() {
  const R = CFG.RAIN, B = G.big, z = G.dangerZone;
  G.phase = "rain"; G.pendingWin = 0;
  Object.assign(B, { inside: true, kind: true, moving: false, stun: 0, slip: 0, slideT: 0, watch: 0, cake: 0, pushCd: 0, blush: 0, path: [], state: "look", noise: 0 });
  if (z) { B.x = z.x + z.w / 2; B.y = z.y + z.h / 2; }
  G.attackToken = null; G.prevToken = null;
  for (const l of G.littles) {                                // every kid on his feet where he is: a downed one, one limping home and one resting stand up (no rest is counted for it)
    Object.assign(l, { state: "ok", downTimer: 0, rescue: 0, helped: false, restTimer: 0, hugAnim: 0, dizzy: 0, dangerT: 0, kx: 0, ky: 0, path: [], fleeT: 0, fleeGoal: null, botWait: 0, task: "idle", moving: false, speedFrac: 0 });
    l.invuln = 0;                                             // (nothing pushes in the rain: Dad is inside and checkContacts does not run — so no blinking either)
    if (inDanger(l)) leaveDadsHouse(l);
    if (l.kind !== "player") emit("pop", { key: "cheer", args: [], x: l.x, y: l.y - 40, color: "#facc15" });   // the bots stand and cheer
  }
  G.items = []; G.bonusStars = []; G.kisses = []; G.shots = [];   // what lay on the map disappears
  const players = G.littles.filter(l => l.kind === "player"), count = rainCount(G.world, G.replay);
  const rain = G.rain = { t: 0, over: false, count, coins: [], got: {}, radius: {}, seq: 0 };
  for (const l of G.littles) rain.got[l.slot] = 0;
  const rnd = mulberry32(levelSeed(G.world, G.level) + count);   // the rain's own stream (never the game's rng()): the same level and state give the same coins
  const placed = [], mine = [];
  players.forEach((l, k) => mine.push(placeFor(l, Math.floor(count / players.length) + (k < count % players.length ? 1 : 0), placed, rnd, rain)));
  // the order they fall in: one coin of each player in turn, landing over the first DROP seconds (staggered)
  const total = mine.reduce((s, m) => s + m.length, 0);
  for (let k = 0, n = 0; n < total; k++) players.forEach((l, pi) => { const c = mine[pi][k]; if (c) rain.coins.push({ id: ++rain.seq, x: c.x, y: c.y, land: R.DROP * (++n) / total, slot: l.slot, by: "" }); });
  emit("sfx", { name: "coin_rain" });
}
// one step of the rain: the clock, the landed coins a kid on his feet touches go to him; true when the time is over (the result is final)
export function updateRain(dt) {
  const R = CFG.RAIN, rain = G.rain;
  if (rain.over) return true;
  rain.t += dt;
  for (const c of rain.coins) {
    if (c.by || rain.t < c.land) continue;                      // taken, or still in the air
    const l = G.littles.find(q => touchesStar(q, c));
    if (!l) continue;
    c.by = l.slot; rain.got[l.slot] += R.VALUE; G.stats.rainCoins += R.VALUE;
    logEvent("rainCoin", { who: l.id });
    const pk = pickKey("coin", c.id);   // SPEC-062: the effects carry the coin's key (the client shows its own pickup ahead of the Room)
    emit("pop", { key: null, args: ["+" + R.VALUE], x: c.x, y: c.y - 30, color: R.COLOR, pk });
    emit("burst", { kind: "star", x: c.x, y: c.y, n: R.BURST, color: R.COLOR, pk });
    emit("sfx", { name: "coin", slot: l.slot, pk });
  }
  if (rain.t >= R.TIME) { rain.t = R.TIME; rain.over = true; return true; }
  return false;
}
// the seconds left, for the countdown (a whole number up: 5 … 1)
export const rainLeft = () => (G.rain ? Math.max(0, CFG.RAIN.TIME - G.rain.t) : 0);
