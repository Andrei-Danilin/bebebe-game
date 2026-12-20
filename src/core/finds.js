// SPEC-076: the hidden stickers ("finds") of the levels. Each world hides one on its levels 3, 6, 9, 12, 15 and 18 (CFG.FINDS.list); the spot is picked from the READY level
// (after the layout, the tricks and the houses) with its own seeded stream, never the game's rng(), so the map and every "same seed, same game" stay what they were. A player on
// his feet who touches the spot takes it (the event "found", which the client writes into the save at once); bots never go for it. Core module.
import { CELL, CFG, COLS, ROWS } from "./config.js";
import { emit, logEcon } from "./events.js";
import { levelSeed } from "./level/generate.js";
import { cellsOf } from "./tricks/kit.js";
import { dist, mulberry32, noGameRng } from "./util.js";
import { canAct, inSafe, los, seeSolidAt } from "./world.js";
import { G } from "./active.js";

const N4 = Object.freeze([[1, 0], [-1, 0], [0, 1], [0, -1]]);
/** the seed of a level's own stream for the hiding spot */
export const findSeed = (world, level) => levelSeed(world, level) * 4721 + 97;
/** the find of a level (CFG.FINDS.list entry) or null */
export const findOf = (world, level) => CFG.FINDS.list.find(f => f.world === world && f.level === level) ?? null;

export const cellCenter = (x, y) => ({ x: (x + 0.5) * CELL, y: (y + 0.5) * CELL });
const cellIn = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
// marks the cells of the zone (px rect) widened by `pad` cells
function markZone(mark, z, pad) {
  if (!z) return;
  const x0 = Math.floor(z.x / CELL) - pad, y0 = Math.floor(z.y / CELL) - pad, x1 = Math.ceil((z.x + z.w) / CELL) + pad, y1 = Math.ceil((z.y + z.h) / CELL) + pad;
  for (let y = Math.max(0, y0); y < Math.min(ROWS, y1); y++) for (let x = Math.max(0, x0); x < Math.min(COLS, x1); x++) mark[y * COLS + x] = 1;
}
const insideKidsHouse = i => inSafe(cellCenter(i % COLS, (i / COLS) | 0));
// the cells next to cell i that the kids can walk on
export function openNeighbours(i) {
  const x = i % COLS, y = (i / COLS) | 0;
  return N4.map(([dx, dy]) => [x + dx, y + dy]).filter(([nx, ny]) => cellIn(nx, ny) && !G.blocked[ny * COLS + nx]).map(([nx, ny]) => ny * COLS + nx);
}
/** the steps of a walk from the kids' house (the free cells inside it: its doors are among them) to every cell, −1 where they cannot walk */
export function pathFromKids() {
  const out = new Int16Array(COLS * ROWS).fill(-1), q = [];
  out.forEach((_, i) => { if (!G.blocked[i] && insideKidsHouse(i)) { out[i] = 0; q.push(i); } });
  for (const i of q) for (const j of openNeighbours(i)) if (out[j] < 0) { out[j] = out[i] + 1; q.push(j); }
  return out;
}
// the cells a spot never takes: the houses (the Big One's floor with its walls) and their door aprons, and the pieces of the world's trick
export function keepOut() {
  const m = new Uint8Array(COLS * ROWS);
  markZone(m, G.safeZone, CFG.DOOR_APRON);
  markZone(m, G.dangerZone, 1 + CFG.DOOR_APRON);
  for (const p of G.trick ? G.trick.pieces : []) for (const i of cellsOf(p)) m[i] = 1;
  return m;
}
// how well the cell hides a sticker: in or next to a bush, in a dead end or a corner, out of sight of the kids' doors (CFG.FINDS.spot)
function score(x, y, fronts) {
  const S = CFG.FINDS.spot, c = cellCenter(x, y);
  let s = 0;
  if (G.bushes.some(b => dist(b, c) < b.r + S.bushReach)) s += S.bush;
  if (4 - openNeighbours(y * COLS + x).length >= S.walls) s += S.deadEnd;
  if (!fronts.some(f => los(f.x, f.y, c.x, c.y, seeSolidAt))) s += S.behind;
  return s;
}
// the spot of the level now built (the active game): { x, y (cell), score } or null when no cell is fit. Its own stream: findSeed
export function findSpot() {
  return noGameRng("findSpot", () => {
    const path = pathFromKids(), out = keepOut(), rng = mulberry32(findSeed(G.world, G.level)), cells = [], fronts = [];
    path.forEach((d, i) => { if (d === 1) fronts.push(cellCenter(i % COLS, (i / COLS) | 0)); });
    path.forEach((d, i) => { if (d >= CFG.FINDS.spot.minFromKids && !out[i]) cells.push({ x: i % COLS, y: (i / COLS) | 0, d }); });
    if (!cells.length) return null;
    for (const c of cells) c.score = score(c.x, c.y, fronts);
    const key = cells.some(c => c.score > 0) ? "score" : "d", top = Math.max(...cells.map(c => c[key])), picks = cells.filter(c => c[key] === top);   // no cell hides: the one farthest from the door
    const c = picks[Math.floor(rng() * picks.length)];
    return { x: c.x, y: c.y, score: c.score };
  });
}
// the kids of an online game a find is placed for, each with his own copy: the slots whose hello said what they own (game.findSlots: slot name → ids) and who do not own this one → { slot: "open" }
const openSlots = id => Object.fromEntries(Object.entries(G.findSlots ?? {}).filter(([, owned]) => !owned.includes(id)).map(([slot]) => [slot, "open"]));
/** is the sticker still there for somebody: a local game has one shared copy (`taken`), an online one a copy per kid (`parts`: slot → "open" | "taken") */
export const findShown = (f = G.find) => !!f && (f.parts ? Object.values(f.parts).includes("open") : !f.taken);
// buildGame's call: the level's find, unless there is none to place (a practice game, a sticker the device owns; an online game of a side that does not place stickers: no `findSlots`).
// An online game always has the find of its level, at the spot of the level as it is built — whoever takes part, even nobody (`parts` {}): the spot never depends on when it is computed, so a kid who comes later only adds his part
export function placeFind() {
  const f = findOf(G.world, G.level), online = G.net !== "local", parts = online ? openSlots(f?.id) : null;
  G.find = null;
  if (!f || G.tutorialGame || (online ? !G.findSlots : G.ownedFinds.includes(f.id))) return;
  const spot = findSpot();
  if (spot) G.find = { id: f.id, cell: { x: spot.x, y: spot.y }, taken: false, ...(parts ? { parts } : {}) };
}
// online, the active game: a kid takes a slot during the level (a friend who joins, a kid back from away, one in a freed slot). His copy is open exactly when his own list (`owned`, null: no part) lacks the
// sticker, else he has none. Only the part changes: the find and its spot were made at Start (placeFind)
export function joinFind(slot, owned) {
  const f = G.find;
  if (!f?.parts || f.parts[slot] === "taken") return;   // (a copy taken since the last snapshot is not in his list yet: a quick rejoin never opens it again; a slot given to another kid was freed first, freeFind)
  if (owned && !owned.includes(f.id)) f.parts[slot] = "open"; else delete f.parts[slot];
}
/** online, the active game: the kid of the slot is gone for good — his copy goes with him (the next kid in the slot has his own, joinFind) */
export function freeFind(slot) { if (G.find?.parts) delete G.find.parts[slot]; }
// update's call, each step of a normal level (never the coin rain: its steps do not come here): a player on his feet within reach takes the sticker. The core only says so (the event "found"): the client keeps it in the save
export function updateFind() {
  const f = G.find;
  if (!findShown(f)) return;
  const p = cellCenter(f.cell.x, f.cell.y), mine = q => (f.parts ? f.parts[q.slot] === "open" : true);   // online: his own copy, never a friend's
  const l = G.littles.find(q => q.kind === "player" && mine(q) && canAct(q) && dist(q, p) < q.r + CFG.FINDS.pick);
  if (!l) return;
  if (f.parts) f.parts[l.slot] = "taken"; else f.taken = true;
  logEcon("found", { slot: l.slot, id: f.id });
  emit("burst", { kind: "star", x: p.x, y: p.y, n: 14, color: "#fde047" });
  emit("sfx", { name: "star", slot: l.slot });
}
