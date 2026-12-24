// SPEC-011 / SPEC-012: the client's effects — popText, burst, clientFx (flying texts, particles, shake), bannerTick, and the
// drain of the core's effect events (drainEvents: sounds, particles, translated pop texts, shake, wide-push rings, hints);
// stepGame — one step of the local game by the caller's dt (__bb.update, the sim runs, the tests: devices → step → effects and their
// timers); runFrame — one frame of live play (the accumulator's whole CFG.STEP steps, SPEC-034). Client module.

import { G } from "../core/active.js";
import { CFG, TAU } from "../core/config.js";
import { update } from "../core/game.js";
import { throwKiss, useRescueKit } from "../core/rules.js";
import { frameSteps, noGameRng, vrand } from "../core/util.js";
import { L } from "../i18n.js";
import { foundTick } from "./finds.js";
import { fillInputs } from "./input.js";
import { LOOK } from "./look.js";
import { secretSpot, secretTick } from "./secrets.js";
import { simMode } from "./screen.js";
import { isOther, playSound } from "./sound.js";
import { meetTipOn, tipsTick } from "./tips.js";
import { tutorialNext } from "./tutorial.js";
import { mode, ui } from "./state.js";
import { applyGameEvent } from "./payout.js";
import { syncStock } from "./level.js";

// ---------- Эффекты клиента ----------
// meaning — что случилось (SPEC-020: "bang" | "hug" | "mega" | "kiss" | "out"): под надписью рисуется свой взрыв (POP_ART), необязательно
export function popText(x, y, text, color, meaning) { ui.texts.push({ x, y, text, color, t: 0, meaning, w: undefined }); }
export function burst(x, y, kind, color, n) {
  if (simMode) return;                   // в sim частиц нет (vrand, игровой rng() не трогают)
  for (let i = 0; i < n; i++) {
    const a = vrand(0, TAU), s = vrand(40, 140);
    ui.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - (kind === "heart" ? 60 : 0), t: 0, life: vrand(0.6, 1.1), kind, color });
  }
}
// летящие надписи, частицы, тряска (каждый кадр: в игре и в меню)
function clientFx(dt) {
  for (const t of ui.texts) { t.t += dt; t.y -= 30 * dt; }
  ui.texts = ui.texts.filter(t => t.t < 1.2);
  for (const p of ui.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96; }
  ui.particles = ui.particles.filter(p => p.t < p.life);
  ui.shake = Math.max(0, ui.shake - dt);
}
// SPEC-022: кольца широкого толчка растут WAVE_TIME сек; вместе с надписями, частицами и тряской — вид каждого кадра
export function viewTick(dt) {
  clientFx(dt);
  for (const w of ui.waves) w.t += dt;
  ui.waves = ui.waves.filter(w => w.t < CFG.WAVE_TIME);
  ui.rainFadeT = G.rain && G.rain.over ? ui.rainFadeT + dt : 0;   // SPEC-051: the coins left at the end of the rain fade (RAIN.FADE s) on the client's clock, also under the win screen
}
// надпись уровня гаснет, пока уровень идёт (каждый шаг игры)
export function bannerTick(dt) { if (ui.banner && (ui.banner.t += dt) >= LOOK.BANNER_TIME) ui.banner = null; }
// подсказки «Нажми 🩹» и «Папа услышал топот!» гаснут, пока уровень идёт (каждый шаг игры)
export function hintTick(dt) {
  tipsTick(dt);
  ui.kitHintT = Math.max(0, ui.kitHintT - dt); ui.freezeT = Math.max(0, ui.freezeT - dt);
  if (!meetTipOn()) ui.heardHintT = Math.max(0, ui.heardHintT - dt);   // SPEC-127: while a tip has the place, "Dad heard you" waits
  foundTick(dt);
  const D = LOOK.SECRET_LOOK.drip;
  for (const at of secretTick(dt)) burst(at.x, at.y, "splash", D.color, D.n);   // SPEC-077: the boots of a kid who splashed drip
}

// ---------- SPEC-012: the core's effect events ----------
// the text of a pop: an I18N key in the player's language (a function gets the args; a table gets args[0]); key null — args[0] itself
function popWords(e) {
  if (e.key == null) return e.args[0];
  const v = L()[e.key];
  return typeof v === "function" ? v(...e.args) : v && typeof v === "object" ? v[e.args[0]] : v;
}
// SPEC-126: a finished step of the lesson: "Super!" over the kid, a burst and a sound (the core only says that the action worked)
function cheerStep(l) {
  popText(l.x, l.y - 64, L().tut.super, "#fde047");
  burst(l.x, l.y - 10, "star", "#fde047", 16);
  playSound("star");
}
// SPEC-077: the one-off part of a joke — the comic word, the burst, the sound (the record, the note and the long part: secrets.js)
function jokeFx(e) {
  const J = LOOK.SECRET_LOOK.jokes[e.id], at = secretSpot(e), word = L().secretWord[e.id];
  if (word) popText(at.x, at.y - J.up, word, J.color);
  if (J.burst) for (const c of [].concat(J.burst[2])) burst(at.x, at.y, J.burst[0], c, J.burst[1]);
  if (J.sfx) playSound(J.sfx, { other: isOther(e.slot) });
}
function playHint(e) {
  const pi = G.littles.findIndex(l => l.slot === e.slot);
  if (e.kind === "kit") { ui.kitHintT = CFG.KIT_HINT_TIME; ui.kitHintPi = pi; }
  else if (e.kind === "kitOff" && ui.kitHintPi === pi) ui.kitHintT = 0;
  else if (e.kind === "heard") { ui.heardHintT = CFG.HEAR_HINT_TIME; ui.heardHintPi = pi; }
  else if (e.kind === "freeze") ui.freezeT = LOOK.BELL_LOOK.freezeTime;   // SPEC-042: the first ring of the level
  else if (e.kind === "practice" && e.done) cheerStep(G.littles[pi]);   // the HUD reads the lesson's step from the game (G.tut.step)
}
function playEvent(e) {
  if (e.type === "sfx") playSound(e.name, { delay: e.delay, other: isOther(e.slot) });   // SPEC-047: the file, else its beep; a bot's sound quieter, a delayed one (fall) a moment later
  else if (e.type === "burst") burst(e.x, e.y, e.kind, e.color, e.n);
  else if (e.type === "pop") popText(e.x, e.y, popWords(e), e.color, e.meaning);
  else if (e.type === "shake") ui.shake = e.t;
  else if (e.type === "wave") ui.waves.push({ x: e.x, y: e.y, t: 0, r: e.r });
  else if (e.type === "hint") playHint(e);
  // "mood": the 3D face and the mood sprites read Dad's mood from the game every frame
}
// empty the active game's queue in order: effects into sounds, particles, texts, shake, rings and hints (client code: under
// noGameRng); the game's events ({ type: "game" }) applied outside it — a practice win builds the next practice game, which draws
// the gameplay rng on purpose
export function drainEvents() {
  const g = G;
  if (!g || !g.fx || !g.fx.length) return;
  const list = g.fx;
  g.fx = [];
  for (const e of list) {
    if (e.type === "game") {                                // SPEC-012: coins, spent, result; a practice win goes on with the tutorial
      if (e.e.type === "practiceWin") tutorialNext(); else applyGameEvent(e.e);
      // a secret has two handlers: applyGameEvent records it (the save, the note, the long part), and the one-off part (word, burst, sound) is drawn here, in the client's visual randomness
      if (e.e.type === "secret") noGameRng("fx", () => jokeFx(e.e));
    }
    else noGameRng("fx", () => playEvent(e));
  }
}
// SPEC-012: every call into the local game goes the same way — the stock follows the saves (syncStock), the core runs, then
// (afterCore: the step's hint timers) its events are played and applied. stepGame, the __bb shims (throwKiss, useRescueKit,
// autoThink) use it
export function runCore(fn, afterCore = null) {
  syncStock();
  const r = fn();
  if (afterCore) afterCore();
  drainEvents();
  return r;
}
// shims for the tests (__bb.throwKiss / useRescueKit): the rule at once, past the input slot
export const kissNow = pi => runCore(() => mode === "play" && throwKiss(pi));
export const kitNow = pi => runCore(() => mode === "play" && useRescueKit(pi));
// one core step of the local game: the banner timer, the step, the hints' timers (they age before the new ones arrive), the step's
// effects, the hearts while hugging. No device reading and no view timers: runFrame and stepGame add them
function coreStep(dt) {
  runCore(() => { bannerTick(dt); update(dt); }, () => hintTick(dt));
  // (the loops of the level follow the game in sound.js audioTick, called by main.js every frame)
  for (const l of G.littles) if (l.hugAnim > 0 && vrand() < dt * 6) burst(G.big.x, G.big.y - 20, "heart", "#ff4d8d", 1);   // сердечки, пока обнимает
}
// one step of the local game by the dt the caller gives (__bb.update and the tests): the players' devices into their slots, the
// step, then its effects and their timers (texts, particles and rings age after, as when the core played them inside the step)
export function stepGame(dt) {
  runCore(() => { fillInputs(); });
  coreStep(dt);
  viewTick(dt);
}
// SPEC-034: one frame of live play — the one function the frame loop calls in play (__bb.frame feeds it simulated frame times).
// The accumulator takes the frame time and gives n whole CFG.STEP steps; the devices are read once and apply to all n steps (the
// 💋 / 🩹 flags fire at the first); the game time moves by n × STEP only. The view (texts, particles, rings, shake) is client-only
// and ages by the frame time. A step that leaves play or builds another game (a win, a practice win) ends the frame's stepping; outside play it does nothing.
export function runFrame(frameTime) {
  if (mode !== "play") return;                                // pause, menus: nothing is added, nothing steps
  const { n, acc } = frameSteps(ui.acc, frameTime, ui.frameLock);
  ui.acc = acc;
  if (n > 0) {
    const game = G;
    runCore(() => { fillInputs(); });
    for (let i = 0; i < n && mode === "play" && G === game; i++) coreStep(CFG.STEP);   // a win, a result or a next practice game ends the frame's stepping
  }
  viewTick(Math.min(LOOK.VIEW_DT_MAX, Math.max(0, frameTime)));
}
