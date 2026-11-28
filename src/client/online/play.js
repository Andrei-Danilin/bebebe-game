// SPEC-013 AC 12 / 14 / 15 (client): an online level on this device — ONE kid plays (his hero); everything the Room decides comes from its snapshots.
// - The view game: the same level the Room built (createGame of the room's world and level: the map, bushes, houses and the world trick's pieces are the same), made the
//   active game so the 3D, the HUD, the mini-map, the arrows and the phone buttons draw it as in a single game. Only your hero is a "player" there; the other kids and Dad are
//   drawn from the snapshots (the kind "bot" of a view-game kid is only how he is drawn: his name is his picked name). The client decides nothing: no push, hug, rescue, item or
//   kiss is computed here (the core's step is never run on the view game).
// - Your hero: predict.js walks him at once from your controls and reconciles with each snapshot's ackSeq; the controls go out as `input` messages of CFG.ONLINE.INPUT_STEPS steps.
// - The others, Dad, the kisses and shots: interp.js samples the two snapshots around now − CFG.ONLINE.INTERP_MS.
// - The events of the snapshots (sounds, pops, bursts…) go through the same effect queue as in a single game (fx.js drainEvents); the economy events (stars picked up, kisses and
//   kits spent) are applied only for YOUR kid, so each kid pays from his own save as it happens.
// - The end: the Room's `result` for this kid → his save (the owner: coins, hugs and the world's stars and next level; the others: their own hugs and star coins), the win screen,
//   "Back to the room". Client module.
import { G } from "../../core/active.js";
import { CFG } from "../../core/config.js";
import { progress } from "../../core/economy.js";
import { createGame } from "../../core/game.js";
import { canAct } from "../../core/world.js";
import { frameSteps, vrand } from "../../core/util.js";
import { BIG_SKINS } from "../../core/wardrobe.js";
import { bannerTick, burst, drainEvents, hintTick, viewTick } from "../fx.js";
import { applyOnlineResult, closeOnlineLevel, openOnlineLevel, setLastReward, setMode } from "../flow.js";
import { deviceInput } from "../input.js";
import { botOutfit, makeLook } from "../outfits.js";
import { mode, ui } from "../state.js";
import { hooks, net, send } from "./net.js";
import { nameText } from "./lobby.js";
import { interp, lerp, lerpAngle, lerpList, pushSnapshot, resetInterp, sample } from "./interp.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "./predict.js";

// the keys of the hero (the view game's single player: WASD and the arrows; deviceInput reads l.controls first)
const KEYS = Object.freeze({ up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"] });
const DAD_SKIN = BIG_SKINS.findIndex(q => q.id === "dad");
// what the module keeps (a copy of the readable part is in __bb.online.play)
const play = { active: false, game: /** @type {any} */ (null), slot: -1, hero: /** @type {any} */ (null), cur: { mx: 0, my: 0, tiptoe: false }, pk: false, pt: false, pending: /** @type {any} */ (null), latest: /** @type {any} */ (null), frames: 0 };
export const onlinePlayInfo = () => ({ active: play.active, slot: play.slot, steps: predictor.n, error: predictor.error, maxError: predictor.maxError, maxWarm: predictor.maxWarm, meanError: predictor.snaps ? predictor.errors / predictor.snaps : 0,
  snaps: predictor.snaps, jumps: predictor.jumps, offset: Math.hypot(predictor.off.x, predictor.off.y), offsetMs: interp.offset, buffered: interp.snaps.length, frames: play.frames,
  hero: play.hero ? { x: play.hero.x, y: play.hero.y, state: play.hero.state } : null, logic: { ...predictor.logic } });
export const onlinePlaying = () => play.active;
let awaitLobby = false;   // a result came: the Room says "lobby" right after it — until then its old "play" must not start the level again

// ---------- start and end ----------
export function startOnlinePlay() {
  const st = net.state, me = net.slot;
  if (!st || me < 0) return;
  const slots = st.slots.map((s, i) => ({ slot: "p" + (i + 1), kind: i === me ? "player" : "bot", look: makeLook(s.kind === "human" && s.look ? s.look : botOutfit(i)), glove: "none", upgrades: i === me ? { ...progress.upgrades } : undefined }));
  slots.push(/** @type {any} */ ({ slot: "big", kind: "bot", skin: BIG_SKINS[DAD_SKIN] }));
  const game = createGame({ world: st.world, n: st.n, mode: "online-a", seed: 1, slots, fx: true });
  const hero = game.littles[me];
  hero.controls = KEYS;
  st.slots.forEach((s, i) => { game.littles[i].onlineName = s.kind === "human" ? nameText(s.name) : undefined; });
  Object.assign(play, { active: true, game, slot: me, hero, cur: { mx: 0, my: 0, tiptoe: false }, pk: false, pt: false, pending: null, latest: null, frames: 0 });
  resetPredict(hero.x, hero.y);
  resetInterp();
  hooks.snapshot = onSnapshot;
  hooks.result = onResult;
  ui.onlinePlay = true; ui.onlineResult = false; ui.onlinePress = k => { if (k === "kiss") play.pk = true; else play.pt = true; };
  ui.onlineDone = backToRoom; ui.onlineStop = endOnlinePlay;
  openOnlineLevel(game);
}
// the level is over for this screen (the result, a lost connection, everybody left): the view game goes, the menus' showcase comes back
function stopPlay() {
  play.active = false; play.game = null; play.hero = null; play.pending = null;
  hooks.snapshot = null; hooks.result = null;
  ui.onlinePlay = false; ui.onlinePress = null;
}
export function endOnlinePlay() { if (!play.active) return; stopPlay(); closeOnlineLevel(); }
// "Back to the room" on the result screen
export function backToRoom() {
  ui.onlineResult = false; ui.onlineDone = null;
  stopPlay();
  closeOnlineLevel();
}
// every frame (main.js): the lobby screen turns into the level when the Room says "play", and back when the level is over for another reason than a result
export function onlineTick() {
  if (!net.state && !play.active) return;
  const phase = net.state ? net.state.phase : "lobby";
  if (awaitLobby) { if (phase !== "play") awaitLobby = false; else return; }
  if (!play.active && mode === "online" && phase === "play" && !ui.onlineResult && net.status === "open") startOnlinePlay();
  else if (play.active && (net.error || net.removed || net.status === "idle" || phase !== "play")) endOnlinePlay();
}

// ---------- what arrives ----------
function onSnapshot(m) {
  if (!play.active) return;
  pushSnapshot(m, performance.now());
  play.pending = m; play.latest = m;
  const mine = "p" + (play.slot + 1), g = play.game;
  if (!g.fx) return;
  for (const e of m.events) {
    if (e.type === "game") { if (e.e.slot === mine) g.fx.push({ type: "game", e: { t: 0, ...e.e } }); }   // the economy of YOUR kid only
    else g.fx.push(e);
  }
}
function onResult(m) {
  if (!play.active && !ui.onlinePlay) return;
  stopPlay();
  awaitLobby = true;
  ui.onlinePlay = true;                       // the win screen belongs to this online level until "Back to the room"
  applyOnlineResult(m);
  setLastReward(m.reward ?? null);
  ui.onlineResult = true;
  setMode("win");
}

// ---------- the state of the view game from a snapshot ----------
// discrete things of a kid (not where he is): state, timers, effects
function kidState(l, s) {
  l.state = s.st; l.downTimer = s.dn; l.restTimer = s.rt ?? 0; l.rescue = s.rs; l.dizzy = s.dz; l.hugAnim = s.ha; l.invuln = s.iv ? 0.5 : 0;
  l.fx.boots = s.fx[0]; l.fx.cloak = s.fx[1]; l.fx.shield = s.fx[2];
}
// the others and everything that moves, sampled at now − INTERP_MS
function applySample(s) {
  const g = play.game, { a, b, k } = s;
  g.littles.forEach((l, i) => {
    const la = a.littles[i], lb = b.littles[i];
    if (!la || !lb) return;
    if (i === play.slot) return;                          // your hero is predicted
    l.x = lerp(la.x, lb.x, k); l.y = lerp(la.y, lb.y, k); l.dir = lerpAngle(la.d, lb.d, k);
    const n = k < 0.5 ? la : lb;
    kidState(l, n); l.moving = !!n.mv; l.speedFrac = n.sp; l.walk = lerp(la.w, lb.w, k);
  });
  const ba = a.big, bb = b.big, B = g.big;
  B.x = lerp(ba.x, bb.x, k); B.y = lerp(ba.y, bb.y, k); B.dir = lerpAngle(ba.d, bb.d, k);
  const nb = k < 0.5 ? ba : bb;
  B.hp = nb.hp; B.maxHp = nb.mhp; B.state = nb.st; B.moving = !!nb.mv; B.walk = lerp(ba.w, bb.w, k); B.stun = nb.stun; B.slip = nb.slip; B.slipKind = nb.sk; B.blush = nb.bl; B.kind = !!nb.kd; B.flash = nb.fl;
  const near = k < 0.5 ? a : b;
  g.items = near.items.map(it => ({ id: it.id, kind: it.k, x: it.x, y: it.y, t: it.t, life: it.lf }));
  g.bonusStars = near.stars.map(st => ({ id: st.id, x: st.x, y: st.y, t: st.t, life: st.lf }));
  g.kisses = lerpList(a.kisses, b.kisses, k).map(q => ({ id: q.id, owner: q.o, x: q.x, y: q.y, dx: q.dx, dy: q.dy, travel: 0 }));
  g.shots = lerpList(a.shots, b.shots, k).map(q => ({ id: q.id, kind: q.k, x: q.x, y: q.y, dx: q.dx, dy: q.dy, by: q.by, t: 0, left: 0, bounces: 0, seen: true }));
  g.stats.time = near.hud.t; g.stats.hugs = near.hud.hugs; g.phase = near.hud.ph;
  g.pendingWin = near.hud.ph === "play" ? 0 : 1;
  const T = g.trick, ts = near.trick;
  if (T && ts) { T.t = ts.t; applyTrick(T, ts); T.fx.freeze = ts.fz; T.fx.mark = ts.mk; }
}
// the world trick's moving state (online/sim.js trickSnap says what each trick sends)
function applyTrick(T, ts) {
  const o = ts.st || {};
  if (ts.n === "puddles") { T.st.wet = o.wet ?? {}; T.st.loud = o.loud ?? {}; T.st.bigWet = !!o.bw; }
  else if (ts.n === "sprinklers") T.st.ph = o.ph ?? T.st.ph;
  else if (ts.n === "truck") Object.assign(T.st, { x: o.x, y: o.y, dir: o.dir, horizontal: !!o.h, stopped: !!o.sp });
  else if (ts.n === "bell") { T.st.ph = o.ph; T.st.rings = o.rings; }
  else if (ts.n === "waves") { T.st.up = !!o.up; T.st.k = o.k; }
  else if (ts.n === "footprints") {                       // the prints made since the last snapshot join the trail; the old ones age out like the core's
    const life = CFG.TRICKS.footprints.life, list = T.st.prints ?? (T.st.prints = []);
    for (const p of o.p ?? []) list.push({ x: p[0], y: p[1], t: p[2], id: p[3], dir: p[4], side: p[5] });
    while (list.length && T.t - list[0].t > life) list.shift();
  }
}

// ---------- the frame ----------
function readInput() {
  const hero = play.hero, v = deviceInput(hero, 0);
  return { mx: v.x, my: v.y, tiptoe: !!(ui.tiptoe[0] || ui.tiptoe[hero.id]) };
}
// one game step of this device: the controls (read once per INPUT_STEPS steps and held), the predicted walk, and the message that goes out after the last step of a group
function clientStep() {
  const k = predictor.n + 1;
  if ((k - 1) % CFG.ONLINE.INPUT_STEPS === 0) play.cur = readInput();
  predictStep(play.game, play.hero, play.cur);
  if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) {
    send({ type: "input", seq: predictor.n, mx: play.cur.mx, my: play.cur.my, kiss: play.pk, kit: play.pt, tiptoe: play.cur.tiptoe });
    play.pk = false; play.pt = false;
  }
}
// one frame of an online level (main.js calls it instead of runFrame): the steps of this device, the newest snapshot (your kid's state, the reconciliation), the sampled rest of
// the picture, the effects of the snapshots, the view's own timers
export function onlineFrame(frameTime) {
  if (!play.active || mode !== "play" || G !== play.game) return;
  const g = play.game, hero = play.hero, dt = Math.min(0.1, Math.max(0, frameTime));
  play.frames++;
  const { n, acc } = frameSteps(ui.acc, frameTime);
  ui.acc = acc;
  for (let i = 0; i < n; i++) clientStep();
  const snap = play.pending;
  if (snap) {
    play.pending = null;
    const me = snap.littles[play.slot];
    if (me) {
      kidState(hero, me);
      if (!canAct(hero)) { hero.dir = me.d; hero.moving = false; hero.speedFrac = 0; }
      reconcile(g, hero, { x: me.x, y: me.y }, snap.ackSeq);
    }
  }
  const s = sample(performance.now());
  if (s) applySample(s);
  const shown = shownPosition(dt);
  hero.x = shown.x; hero.y = shown.y;
  g.littles.forEach((l, i) => { if (l.hugAnim > 0 && i !== play.slot && vrand() < dt * 6) burst(g.big.x, g.big.y - 20, "heart", "#ff4d8d", 1); });
  drainEvents();
  bannerTick(dt); hintTick(dt); viewTick(dt);
}
// the test hook of __bb (sim pages do not run the frame loop): frames of `frameTime` seconds, `count` of them
export function onlineFrames(frameTime, count) { for (let i = 0; i < count; i++) onlineFrame(frameTime); }
