// SPEC-111: the banana snake. One per level from CFG.SNAKE.fromLevel of every world (never in the tutorial or a practice game): she sits hidden in her cover (a bush, a sports bag, a bin, a backpack,
// sand, a snowdrift — the client draws it) and, when Dad comes within CFG.SNAKE.radius cells, pops out and scares HIM — only him, no kid is ever touched. A scared Dad is the blushing Dad
// of SPEC-022 (`blush` > 0: he stands, sees and pushes nobody, bots do not flee, he can be hugged) with `blushBy` −1 = no thrower: when it runs out he looks around instead of chasing
// the one who threw a kiss. The spot is picked from the READY level with its own seeded stream, like the hidden sticker (finds.js), so the map and every "same seed, same game" stay as they were. Core module.
import { CELL, CFG, COLS, ROWS } from "./config.js";
import { emit, logEvent } from "./events.js";
import { findSpot, keepOut, openNeighbours, pathFromKids } from "./finds.js";
import { cellCenter } from "./grid.js";
import { bigReach } from "./grid.js";
import { levelSeed } from "./level/generate.js";
import { dist, distToRect, mulberry32, noGameRng } from "./util.js";
import { G } from "./active.js";

/** the seed of a level's own stream for the snake's place */
const snakeSeed = (world, level) => levelSeed(world, level) * 6113 + 41;

// SPEC-125: the ground of the cover is free — a square of CFG.SNAKE.cover cells round the cell's centre, `behind` rows longer up the screen (the tall picture rises there) and `beside` cells
// wider on each side (the camera leans a picture out from the screen's middle): no cell there is outside the map, blocked or kept out (houses, door aprons, trick pieces), and no bush or tree
// crown reaches in, and `fence` cells more lie between it and the side fences (a picture by them leans over them). `out`: keepOut()
/** @param {number} x @param {number} y @param {number[]} want [behind, beside, fence] @param {ArrayLike<number|boolean>} out keepOut() */
function coverFree(x, y, [behind, beside, fence], out) {
  const S = CFG.SNAKE, half = S.cover / 2, ring = Math.ceil(half - 0.5);   // ring: the cells each way the square reaches into
  if (x - ring - fence < 0 || x + ring + fence >= COLS) return false;
  for (let j = y - ring - behind; j <= y + ring; j++) for (let i = x - ring - beside; i <= x + ring + beside; i++) {
    if (i < 0 || j < 0 || i >= COLS || j >= ROWS || G.blocked[j * COLS + i] || out[j * COLS + i]) return false;
  }
  const c = cellCenter(x, y), w = (half + beside) * CELL, up = (half + behind) * CELL;
  const ground = { x: c.x - w, y: c.y - up, w: 2 * w, h: up + half * CELL };
  return !G.bushes.some(b => distToRect(b, ground) < b.r) && !G.trees.some(t => distToRect(t, ground) < S.crown * t.s * CELL);
}
// the cells to choose from, the first that has any: room round the picture (CFG.SNAKE.room cells each side, twice that behind); the rows behind alone; `room` rows behind; its ground free — all
// four also `room` cells off the side fences; its ground free wherever it is; all of them (she is never lost)
function roomiest(cells, out) {
  const room = CFG.SNAKE.room;
  for (const want of [[2 * room, room, room], [2 * room, 0, room], [room, 0, room], [0, 0, room], [0, 0, 0]]) {
    const list = cells.filter(c => coverFree(c.x, c.y, want, out));
    if (list.length) return list;
  }
  return cells;
}
// the cell of the level now built (the active game): { x, y } or null when no cell is fit. Fit: Dad can walk there and the kids can (minFromKids steps from their door), outside the houses, their
// door aprons and the trick's pieces, not on or next to the sticker's spot, not a dead end (Dad passes by); among the fit cells the cover stands free (roomiest). Its own stream: snakeSeed
export function snakeSpot() {
  return noGameRng("snakeSpot", () => {
    const S = CFG.SNAKE, path = pathFromKids(), out = keepOut(), reach = bigReach(), find = findSpot(), cells = [];
    path.forEach((d, i) => {
      if (d < S.minFromKids || out[i] || !reach[i] || G.blocked[i] || openNeighbours(i).length < S.openMin) return;
      const x = i % COLS, y = (i / COLS) | 0;
      if (!find || Math.max(Math.abs(x - find.x), Math.abs(y - find.y)) > 1) cells.push({ x, y });
    });
    const picks = roomiest(cells, out);
    return picks.length ? picks[Math.floor(mulberry32(snakeSeed(G.world, G.level))() * picks.length)] : null;
  });
}
/** buildGame's call: the level's snake — { cell, x, y (px), state: "hidden" | "out", t (s left out), cd (s until she can pop again), uses }, or null (a practice game, a level before fromLevel) */
export function placeSnake() {
  G.snake = null;
  if (G.tutorialGame || G.level < CFG.SNAKE.fromLevel) return;
  const cell = snakeSpot();
  if (cell) G.snake = { cell, ...cellCenter(cell.x, cell.y), state: "hidden", t: 0, cd: 0, uses: 0 };
}
// Dad can be scared: he is up to something of his own (not lying, stunned, red from a kiss, on the kind walk, in his house for the rain, moved by a player) and the win is not decided
const canScare = b => !(b.kind || b.inside || b.stun > 0 || b.slip > 0 || b.blush > 0 || G.inputs.big) && G.phase === "play" && G.pendingWin <= 0;
function pop(s) {
  const S = CFG.SNAKE, b = G.big;
  s.state = "out"; s.t = S.out; s.cd = S.out + S.cooldown; s.uses++;
  b.blush = S.scare; b.blushBy = -1; b.pushCd = 0; b.path = []; b.moving = false; b.flash = 0.2;
  b.dir = Math.atan2(s.y - b.y, s.x - b.x);                // he jumps and turns to her
  logEvent("snake", { n: s.uses });
  emit("sfx", { name: "snake_pop", slot: null });
  emit("sfx", { name: "dad_scared", slot: "big" });
  emit("pop", { key: "scared", args: [], x: b.x, y: b.y - 112, color: "#fde047" });
}
/** update's call, each step of a normal level (never the coin rain): she hides again after `out`, pops when Dad is near and she may */
export function updateSnake(dt) {
  const s = G.snake, S = CFG.SNAKE;
  if (!s) return;
  s.cd = Math.max(0, s.cd - dt);
  if (s.state === "out") { s.t = Math.max(0, s.t - dt); if (s.t <= 0) s.state = "hidden"; return; }
  if (s.uses < S.uses && s.cd <= 0 && canScare(G.big) && dist(G.big, s) <= S.radius * CELL) pop(s);
}
