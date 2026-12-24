// SPEC-029 / SPEC-126: the practice game is the playable lesson — its map, its seven steps and what each step lets the game do. Core module.
import { CELL, CFG, COLS, ROWS } from "./config.js";
import { angDiff, dist, mulberry32 } from "./util.js";
import { applyWorld, connectivity } from "./level/build.js";
import { houseDoor, placeSmallHome } from "./level/generate.js";
import { BIG_HOUSE, bigHouse, hWallTo, vWallTo } from "./level/layouts.js";
import { G } from "./active.js";
import { emit, eventsSince } from "./events.js";

// SPEC-012: a game's stock { shared, kisses, kits, gloves: { mittens, mega } } (local play: one pool for p1/p2)
/** @import { Stock } from "./game.js" */
/** @type {(s: any) => Stock} */
export const stockOf = s => ({ shared: s?.shared ?? true, kisses: s?.kisses ?? 0, kits: s?.kits ?? 0, gloves: { mittens: s?.gloves?.mittens ?? 0, mega: s?.gloves?.mega ?? 0 } });
// the lesson's own stock (the real one is never spent)
const lessonStock = () => stockOf({ kisses: CFG.TUTORIAL.kisses, kits: CFG.TUTORIAL.kits });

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

// ---------- SPEC-126: the lesson's steps ----------
// G.tut: step 1…7 (0 — a normal level), t — seconds in the step, from — the events logged before it, face — where Dad looks while he stands,
// heard — how often he turned round, fell — the friend went down, target — { x, y } px or null, done — the steps whose action worked
const LAST = 7;
const player = () => G.littles[0], friend = () => G.littles[1];
const all = () => true, none = () => false;
const angleFrom = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const spot = p => ({ x: p.x, y: p.y });
const cellPoint = (/** @type {number[]} */ c) => ({ x: c[0] * CELL, y: c[1] * CELL });
// a place `gap` px behind a Dad who looks along dir
const behindDad = (dir, gap) => { const d = G.big.r + player().r + gap; return { x: G.big.x - Math.cos(dir) * d, y: G.big.y - Math.sin(dir) * d }; };
const faceAway = () => { G.tut.face = angleFrom(player(), G.big); };
const happened = (type, result) => eventsSince(G.tut.from).some(e => e.type === type && e.result === result);
const hugged = () => G.stats.playerHugs > 0;
const snuck = () => {
  const p = player(), near = G.big.r + p.r + CFG.TUTORIAL.nearCells * CELL;
  return hugged() || (p.state === "ok" && dist(p, G.big) < near && angDiff(G.big.dir, angleFrom(G.big, p)) > CFG.BEHIND_ANGLE);
};
// step 4: until the friend has fallen Dad turns to him, the friend runs at Dad
const baiting = l => !G.tut.fell && l === friend();
const baitPose = () => (G.tut.fell ? { face: null, bait: null } : { face: angleFrom(G.big, friend()), bait: friend() });
const nearestBanana = () => {
  let best = null;
  for (const it of G.items) if (it.kind === "banana" && (!best || dist(it, player()) < dist(best, player()))) best = it;
  return best && spot(best);
};
function startSolo() {
  G.big.hp = CFG.TUTORIAL.soloHearts;
  G.tutorialInv = lessonStock();
  G.itemCd = CFG.TUTORIAL.itemEvery;
}
// What a step lets the game do. pose — Dad stands ({ face, bait }); without it he walks. hears / pushes — whom. alert — he never mishears.
// botHugs, items ("level" — a normal level's, "none", "banana" — one always lies, "mixed"), enter, refill (kisses never run out), target, done
/** @typedef {{ pose?: () => { face: number | null, bait: any }, hears: (l: any) => boolean, pushes: (l: any) => boolean, alert?: boolean, botHugs: boolean,
 *   items: "level" | "none" | "banana" | "mixed", enter?: () => void, refill?: boolean, target?: () => { x: number, y: number } | null, done?: () => boolean }} Step */
/** @type {Step} */
const PLAIN = { hears: all, pushes: all, botHugs: true, items: "level" };
/** @type {Step} */
const STILL = { pose: () => ({ face: G.tut.face, bait: null }), hears: none, pushes: none, botHugs: false, items: "none" };
/** @type {Omit<Step, "items">} */
const WALK = { hears: all, pushes: all, botHugs: false };
/** @type {Step[]} */
const STEPS = [
  PLAIN,
  { ...STILL, enter: faceAway, target: () => cellPoint(CFG.TUTORIAL_LOOK.runTo), done: () => dist(player(), cellPoint(CFG.TUTORIAL_LOOK.runTo)) <= CFG.TUTORIAL.markR * CELL },
  { ...STILL, enter: faceAway, hears: l => l === player() && G.tut.heard < CFG.TUTORIAL.hearMax, alert: true, target: () => behindDad(G.tut.face, CELL / 2), done: snuck },
  { ...STILL, target: () => behindDad(G.big.dir, 2), done: hugged },
  { ...STILL, pose: baitPose, pushes: baiting, target: () => spot(friend()), done: () => G.tut.fell && friend().state === "ok" },
  { ...WALK, items: "banana", target: nearestBanana, done: () => happened("slip") },
  { ...STILL, enter: () => { G.items = []; }, pose: () => ({ face: angleFrom(G.big, player()), bait: null }), refill: true,
    target: () => spot(G.big), done: () => happened("kiss", "hit") },
  { ...WALK, botHugs: true, items: "mixed", enter: startSolo, done: () => G.big.hp <= 0 }
];
const now = () => STEPS[G.tut.step];
// what the other core modules ask about the running step (a normal level: the plain answers)
export const dadPose = () => now().pose?.() ?? null;
export const dadMayPush = l => now().pushes(l);
export const dadHears = l => now().hears(l);
export const hearChance = () => (now().alert ? 1 : CFG.HEAR_CHANCE);
export const botMayHug = () => now().botHugs;
export const botBaits = b => dadPose()?.bait === b;
export const itemRule = () => now().items;
export const heartFloor = () => (G.tut.step > 0 && G.tut.step < LAST ? CFG.TUTORIAL.soloHearts : 0);   // Dad cannot be won early

function enterStep(step) {
  Object.assign(G.tut, { step, t: 0, from: G.eventSeq, fell: false });
  now().enter?.();
}
// built (resetWorld): the lesson's own stock, no kit / heard hints, Dad on the meadow with his back to the player
export function tutorialSetup() {
  G.tut = { step: 0, t: 0, from: 0, face: 0, heard: 0, fell: false, target: null, done: new Array(LAST).fill(false), bothDown: 0 };
  G.tutorialInv = lessonStock();
  G.kitHintDone = true; G.heardHintDone = true;
  Object.assign(G.big, cellPoint(CFG.TUTORIAL_LOOK.dadStart));
  enterStep(1);
  G.big.dir = G.tut.face;
  G.tut.target = now().target();
}
// лежат оба — через bothDownStand сек встают в домике маленьких (проиграть нельзя)
function standUp(dt) {
  if (!G.littles.every(l => l.state === "down")) { G.tut.bothDown = 0; return; }
  G.tut.bothDown += dt;
  if (G.tut.bothDown < CFG.TUTORIAL.bothDownStand) return;
  G.tut.bothDown = 0;
  for (const l of G.littles) {
    const sp = G.spawns.small[l.id];
    Object.assign(l, { state: "ok", x: sp.x, y: sp.y, kx: 0, ky: 0, rescue: 0, helped: false, path: [], moving: false, invuln: CFG.INVULN_AFTER_RESCUE });
    emit("pop", { key: "back", args: [], x: l.x, y: l.y - 40, color: "#7CFC9A" });
  }
}
function cheer() {
  const p = player();
  emit("pop", { key: "superStep", args: [], x: p.x, y: p.y - 64, color: "#fde047" });
  emit("burst", { kind: "star", x: p.x, y: p.y - 10, n: 16, color: "#fde047" });
  emit("sfx", { name: "star", slot: p.slot });
}
// the step is over when its action worked (the last one: the win is on) — or, before the last, after stepMax: nobody gets stuck
function advance() {
  const t = G.tut, step = t.step;
  if (!t.done[step - 1] && now().done()) {
    t.done[step - 1] = true;
    if (step < LAST) { cheer(); enterStep(step + 1); }
  } else if (step < LAST && t.t >= CFG.TUTORIAL.stepMax) enterStep(step + 1);
}
// every step of the lesson, after the contacts and the rescues
export function updateTutorial(dt) {
  standUp(dt);
  G.tut.t += dt;
  if (friend().state === "down") G.tut.fell = true;
  advance();
  if (now().refill) G.tutorialInv.kisses = CFG.TUTORIAL.kisses;
  G.tut.target = now().target?.() ?? null;
}
