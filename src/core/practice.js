// SPEC-029 / SPEC-126: the practice game is the playable lesson — its seven steps and what each step lets the game do (its map: practice-map.js). Core module.
import { CELL, CFG } from "./config.js";
import { angDiff, dist } from "./util.js";
import { G } from "./active.js";
import { emit, eventsSince } from "./events.js";
import { inDanger, isRunning } from "./world.js";

// SPEC-012: a game's stock { shared, kisses, kits, gloves: { mittens, mega } } (local play: one pool for p1/p2)
/** @import { Stock } from "./game.js" */
/** @type {(s: any) => Stock} */
export const stockOf = s => ({ shared: s?.shared ?? true, kisses: s?.kisses ?? 0, kits: s?.kits ?? 0, gloves: { mittens: s?.gloves?.mittens ?? 0, mega: s?.gloves?.mega ?? 0 } });
// the lesson's own stock (the real one is never spent)
const lessonStock = () => stockOf({ kisses: CFG.TUTORIAL.kisses, kits: CFG.TUTORIAL.kits });

// ---------- SPEC-126: the lesson's steps ----------
// G.tut: step 1…7 (0 — a normal level), t — seconds in the step, from — the events logged before it, face — where Dad looks while he stands,
// heard — how often he turned round, fell — the friend went down,
// quiet — the player's last walk was on tiptoe, lure — Dad's last chase was after the player, target — { x, y } px or null (null: no target), done — the steps whose action worked
const LAST = 7;
const player = () => G.littles[0], friend = () => G.littles[1];
const all = () => true, none = () => false;
const angleFrom = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const spot = p => ({ x: p.x, y: p.y });
const cellPoint = (/** @type {number[]} */ c) => ({ x: c[0] * CELL, y: c[1] * CELL });
// a place `gap` px behind a Dad who looks along dir
const behindDad = (dir, gap) => { const d = G.big.r + player().r + gap; return { x: G.big.x - Math.cos(dir) * d, y: G.big.y - Math.sin(dir) * d }; };
const faceAway = () => { G.tut.face = angleFrom(player(), G.big); };
const hugged = () => G.stats.playerHugs > 0;
const kissedDad = () => eventsSince(G.tut.from).some(e => e.type === "kiss" && e.result === "hit" && e.who === 0);   // the player's own kiss
// step 5: a lured Dad's slip — he was going after the player, or searching after such a chase (not on patrol or a look, not after the bot);
// he keeps that state while he slides
const hunting = () => G.big.state === "chase" || G.big.state === "search";
const lured = () => G.big.slip > 0 && hunting() && G.tut.lure;
// whom Dad is after: told while he chases (in a search the kid may have run home already)
function watchChase() {
  if (!hunting()) G.tut.lure = false;
  else if (G.big.state === "chase" && G.big.slip <= 0) G.tut.lure = dist(G.big.lastSeen, player()) < dist(G.big.lastSeen, friend());
}
// step 2: behind Dad and near, having walked there on tiptoe (he may stand now) — or in any way once he has turned round hearMax times (he hears no more) — or a hug
const snuck = () => {
  const p = player(), near = G.big.r + p.r + CFG.TUTORIAL.nearCells * CELL;
  const behind = p.state === "ok" && dist(p, G.big) < near && angDiff(G.big.dir, angleFrom(G.big, p)) > CFG.BEHIND_ANGLE;
  return hugged() || (behind && (G.tut.heard >= CFG.TUTORIAL.hearMax || G.tut.quiet));
};
// step 4: until the friend has fallen Dad turns to him, the friend runs at Dad (the push: big.js lessonStand)
const baitPose = () => (G.tut.fell ? { face: null, bait: null } : { face: angleFrom(G.big, friend()), bait: friend() });
const nearestBanana = () => {
  let best = null;
  for (const it of G.items) if (it.kind === "banana" && (!best || dist(it, player()) < dist(best, player()))) best = it;
  return best && spot(best);
};
// step 6: Dad stands on the meadow, not in his house
function enterKiss() {
  G.items = [];
  if (inDanger(G.big)) Object.assign(G.big, cellPoint(CFG.TUTORIAL_LOOK.dadStart), { path: [], goal: null });
}
function startSolo() {
  G.big.hp = CFG.TUTORIAL.soloHearts;
  G.tutorialInv = lessonStock();
  G.itemCd = CFG.TUTORIAL.itemEvery;
}
// What a step lets the game do. pose — Dad stands ({ face, bait }); without it he walks. hears / pushes — whom. alert — he never mishears.
// botHugs, items ("any" — by time, as on a level; "none"; "banana" — one always lies), enter, late (the step ran out), refill (kisses never run out),
// target, done
/** @typedef {{ pose?: () => { face: number | null, bait: any }, hears: (l: any) => boolean, pushes: (l: any) => boolean, alert?: boolean, botHugs: boolean,
 *   items: "any" | "none" | "banana", enter?: () => void, late?: () => void, refill?: boolean, target?: () => { x: number, y: number } | null, done?: () => boolean }} Step */
/** @type {Readonly<Step>} */
const PLAIN = Object.freeze({ hears: all, pushes: all, botHugs: true, items: "any" });
/** @type {Readonly<Step>} */
const STILL = Object.freeze({ pose: () => ({ face: G.tut.face, bait: null }), hears: none, pushes: none, botHugs: false, items: "none" });
/** @type {Omit<Step, "items">} */
const WALK = Object.freeze({ hears: all, pushes: all, botHugs: false });
/** @type {readonly Step[]} */
const STEPS = Object.freeze([
  PLAIN,
  { ...STILL, enter: faceAway, target: () => cellPoint(CFG.TUTORIAL_LOOK.runTo), done: () => hugged() || dist(player(), cellPoint(CFG.TUTORIAL_LOOK.runTo)) <= CFG.TUTORIAL.markR * CELL },
  { ...STILL, enter: faceAway, hears: l => l === player() && G.tut.heard < CFG.TUTORIAL.hearMax, alert: true, target: () => behindDad(G.tut.face, CELL / 2), done: snuck },
  { ...STILL, target: () => behindDad(G.big.dir, 2), done: hugged },
  { ...STILL, pose: baitPose, target: () => spot(friend()), done: () => G.tut.fell && friend().state === "ok", late: () => { if (friend().state === "down") standKid(friend()); } },
  { ...WALK, items: "banana", target: nearestBanana, done: lured },
  { ...STILL, enter: enterKiss, pose: () => ({ face: angleFrom(G.big, player()), bait: null }), refill: true,
    target: () => spot(G.big), done: kissedDad },
  { ...WALK, botHugs: true, items: "any", enter: startSolo, done: () => G.big.hp <= 0 }
]);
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
  Object.assign(G.tut, { step, t: 0, from: G.eventSeq, fell: false, quiet: false, lure: false });
  now().enter?.();
}
// built (resetWorld): the lesson's own stock, no kit / heard hints, Dad on the meadow with his back to the player
export function tutorialSetup() {
  G.tut = { step: 0, t: 0, from: 0, face: 0, heard: 0, fell: false, quiet: false, lure: false, target: null, done: new Array(LAST).fill(false), bothDown: 0 };
  G.tutorialInv = lessonStock();
  G.kitHintDone = true; G.heardHintDone = true;
  Object.assign(G.big, cellPoint(CFG.TUTORIAL_LOOK.dadStart));
  enterStep(1);
  G.big.dir = G.tut.face;
  G.tut.target = now().target();
}
// a kid of the lesson is up again, in the home of the Little Ones
function standKid(l) {
  const sp = G.spawns.small[l.id];
  Object.assign(l, { state: "ok", x: sp.x, y: sp.y, kx: 0, ky: 0, rescue: 0, helped: false, path: [], moving: false, invuln: CFG.INVULN_AFTER_RESCUE });
  emit("pop", { key: "back", args: [], x: l.x, y: l.y - 40, color: "#7CFC9A" });
}
// лежат оба — через bothDownStand сек встают в домике маленьких (проиграть нельзя)
function standUp(dt) {
  if (!G.littles.every(l => l.state === "down")) { G.tut.bothDown = 0; return; }
  G.tut.bothDown += dt;
  if (G.tut.bothDown < CFG.TUTORIAL.bothDownStand) return;
  G.tut.bothDown = 0;
  for (const l of G.littles) standKid(l);
}
// the step is over when its action worked (the last one: the win is on) — or, before the last, after stepMax: nobody gets stuck. Steps whose
// action is done already end in the same step of the game, so the client hears of them once
function advance() {
  const t = G.tut;
  if (t.step < LAST && t.t >= CFG.TUTORIAL.stepMax && !now().done()) { now().late?.(); enterStep(t.step + 1); return; }
  while (!t.done[t.step - 1] && now().done()) {
    t.done[t.step - 1] = true;
    if (t.step < LAST) enterStep(t.step + 1);
  }
}
// every step of the lesson, after the contacts and the rescues
export function updateTutorial(dt) {
  standUp(dt);
  G.tut.t += dt;
  if (friend().state === "down") G.tut.fell = true;
  if (player().moving) G.tut.quiet = !isRunning(player());
  watchChase();
  advance();
  if (now().refill) G.tutorialInv.kisses = CFG.TUTORIAL.kisses;
  G.tut.target = now().target?.() ?? null;
}
