// SPEC-011: keyboard, touch sticks, pointer buttons, the name input overlay, gamepads, tiptoe keys, deviceInput and fillInputs
// (SPEC-012: the players' input slots). Client module (moved out of index.html in Phase C).

import { CFG } from "../core/config.js";
import { albumTurn, pauseGame, backToWardrobe, chooseStop, closeCard, closeTip, okTip, goBack, closeShop, cycleWorld, mapSelN, moveMapSel, nextLang, nextLevel, openMapTab, openStory, openTip, playCard, pressKiss, pressKit, resumeGame, retryLevel, sceneNext, scenePrev, sceneSkip, setMode, setStoryPage, storyBackKey, storyStep, switchShopTab, toggleMusic, toggleSound, toMap, watchChapter } from "./flow.js";
import { LOOK } from "./look.js";
import { activeStick, closeNameInput, nameInput, stickR, sticks, afterFit } from "./devices.js";
import { randomOutfit } from "./outfits.js";
import { canvas, PHONE, rotateWall, setAfterFit, UH, UW } from "./screen.js";
import { cardCancel, cardOpen, cardStep, moveCardFocus, pressCard } from "./errors.js";
import { clickSound, initAudio, playSound } from "./sound.js";
import { inWardrobe, mode, ui } from "./state.js";
import { openPictures, openPractice, tutorialSkip } from "./tutorial.js";
import { albumKey, albumPad } from "./ui/character/album.js";
import { homeKey, homePad } from "./ui/home.js";
import { chooseLang, moveLangSel } from "./ui/lang.js";
import { onlineKey, onlinePad } from "./ui/online.js";
import { grownupsKey, grownupsPad } from "./ui/grownups-screen.js";
import { settingsKey, settingsPad } from "./ui/settings.js";
import { cpx } from "./ui/layout.js";
import { G } from "../core/active.js";
import { newInput } from "../core/game.js";
import { artHolding } from "./screen-art.js";

// =====================================================================
//  УПРАВЛЕНИЕ: клавиатура, касания (джойстики), геймпад
// =====================================================================
const keys = new Set();

const RING_KEYS = { online: onlineKey, settings: settingsKey, grownups: grownupsKey, album: albumKey }, RING_PADS = { online: onlinePad, settings: settingsPad, grownups: grownupsPad, album: albumPad };   // the screens with a ring (ui/ring.js)
// SPEC-076: the Album is a screen of its own for the keys and the pad (←/→ turn its pages), and for a swipe
const inputMode = () => (mode === "shop" && ui.shopTab === "album" ? "album" : mode);
const SWIPE = { map: cycleWorld, story: storyStep, shop: albumTurn };
const swipes = () => mode === "map" || mode === "story" && ui.storyPage === "chapters" || inputMode() === "album";
const TOGGLE_KEYS = ["KeyM", "KeyN", "KeyL"];   // the keys that change no screen (sounds, music, language): they pass a screen's picture wait (SPEC-048 regression)
function onKey(code) {
  if (code === "KeyM") { toggleSound(); return; }              // SPEC-047 AC 9: M — the sounds, N — the music
  if (code === "KeyN") { toggleMusic(); return; }
  if (code === "KeyL") { if (mode !== "lang") nextLang(); return; }   // SPEC-032: not under the language screen
  if (code === "Escape") { goBack(); return; }                // SPEC-025 AC 14d: the one "back" (flow.js)
  if (mode === "lang") {                                      // SPEC-032: the language screen — arrows move, Enter / Space pick
    if (code === "ArrowLeft") moveLangSel(-1);
    if (code === "ArrowRight") moveLangSel(1);
    if (code === "ArrowUp" || code === "ArrowDown") moveLangSel(2);
    if (code === "Enter" || code === "NumpadEnter" || code === "Space") { tap(); chooseLang(); }
  } else if (RING_KEYS[inputMode()]) {                              // SPEC-013 / SPEC-075: the online and Settings screens — arrows move the ring, Enter / Space press it
    if (RING_KEYS[inputMode()](code)) tap();
  } else if (mode === "home") {
    if (homeKey(code)) tap();                                  // SPEC-017: Enter = «Играть», S — история, B — магазин; SPEC-075: G — Settings
  } else if (mode === "map") {
    // SPEC-017: ←/→ — миры, ↑/↓ — остановка с кольцом, Enter — её карточка (решено в ходе работы, проверить с Андреем)
    if (code === "ArrowLeft") cycleWorld(-1);
    if (code === "ArrowRight") cycleWorld(1);
    if (code === "ArrowUp") moveMapSel(-1);
    if (code === "ArrowDown") moveMapSel(1);
    if (code === "Enter" || code === "NumpadEnter" || code === "Space") { tap(); if (!openMapTab()) chooseStop(mapSelN()); }   // SPEC-045: on a 🎁 tab → the Full game card
  } else if (mode === "levelCard") {
    if (ui.tip) {                                              // SPEC-042: the "New here!" card stands in the level card's place: Enter / Space / H close it (Escape too, goBack), nothing else acts under it
      if (code === "Enter" || code === "NumpadEnter" || code === "Space" || code === "KeyH") { if (ui.tipPlay) tap(); okTip(); }   // SPEC-048: after Play OK starts the level (Escape goes back)
      return;
    }
    if (code === "Enter" || code === "NumpadEnter" || code === "Space" || code === "Digit1" || code === "Numpad1") { tap(); playCard(1); }
    if (code === "Digit2" || code === "Numpad2") { tap(); playCard(2); }
    if (code === "KeyS") openStory(G.world, "levelCard");
    if (code === "KeyH") openTip();                           // SPEC-042: H — what is new in this world (the ? button)
  } else if (mode === "story") {
    if (ui.storyPage === "chapters" && code === "ArrowLeft") storyStep(-1);
    if (ui.storyPage === "chapters" && code === "KeyV") watchChapter();   // SPEC-022: V — посмотреть заставку главы
    if (ui.storyPage === "chapters" && (code === "ArrowRight" || code === "Enter" || code === "Space")) storyStep(1);
    else if (ui.storyPage === "rules" && (code === "Enter" || code === "NumpadEnter" || code === "Space")) openPractice();   // SPEC-029/032: «Тренировка» (только игры)
    else if (ui.storyPage === "rules" && code === "KeyV") openPictures();   // SPEC-032: V — «Картинки» (как «посмотреть» у глав)
  } else if (mode === "scene") {
    // SPEC-022: заставка — Enter / пробел / → дальше, ← назад, Escape пропустить
    if (code === "ArrowLeft") scenePrev();
    else if (code === "Enter" || code === "NumpadEnter" || code === "Space" || code === "ArrowRight") sceneNext();
  } else if (mode === "shop") {
    if (code === "Enter" || code === "Space") closeShop();
    if (code === "ArrowLeft") switchShopTab(-1);
    if (code === "ArrowRight") switchShopTab(1);
    if (code === "KeyR" && inWardrobe() && ui.wardrobePage === "looks") randomOutfit("p1");
  } else if (mode === "play") {
    if (code === "KeyP") pauseGame();
    const kp = kissKeyPlayer(code);
    if (kp >= 0) pressKiss(kp);
    const rp = kitKeyPlayer(code);
    if (rp >= 0) pressKit(rp);
  } else if (mode === "pause") {
    if (code === "KeyP") resumeGame();
    if (code === "KeyQ") (G.tutorialGame ? tutorialSkip : toMap)();   // SPEC-029: в тренировке Q — пропустить обучение
  } else if (mode === "win") {
    if (code === "Enter" || code === "Space") { tap(); nextLevel(); }
    if (code === "KeyQ") toMap();
  } else if (mode === "lose") {
    if (code === "Enter" || code === "Space") { tap(); retryLevel(); }
    if (code === "KeyQ") toMap();
  }
}

// Воздушный поцелуй: один игрок — E или пробел; двое — игрок 1 E, игрок 2 Enter
function kissKeyPlayer(code) {
  if (code === "KeyE") return 0;
  if (G.players === 1) return code === "Space" ? 0 : -1;
  return code === "Enter" || code === "NumpadEnter" ? 1 : -1;
}

// Спасалка 🩹 (SPEC-007): один игрок — Q; двое — игрок 1 Q, игрок 2 правый Shift
function kitKeyPlayer(code) {
  if (code === "KeyQ") return 0;
  return G.players === 2 && code === "ShiftRight" ? 1 : -1;
}

export function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * UW / rect.width, y: (e.clientY - rect.top) * UH / rect.height };
}
// SPEC-025 AC 7d: this frame's buttons belong to an older screen (a tap, key or pad press changed it since it was drawn: state.js
// screenChanged) — a pointer then does nothing until the next frame draws the screen shown now
const staleButtons = () => ui.buttonsGen !== ui.screenSeq;
const hitButton = p => ui.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
export const buttonKey = b => b.id || b.act.name;   // the one name of a button: its id, else its action's (OK, Done have no id) — a press that waits for its release, `__bb.tapButton` and `buttonRects` all use it
// SPEC-047: a key (Enter, Space, a letter) or the pad's A pressing a menu button sounds like a pointer press
const tap = () => playSound("tap");
// SPEC-047: a button press — its click sound (tap / back / page), then its action
const press = hit => { clickSound(hit); hit.act(); };
let pendingUp = null;   // кнопка, которая срабатывает на отпускании (поле имени: iOS даёт фокус только в pointerup/click)

const endStick = e => sticks.delete(e.pointerId);
// Геймпады. SPEC-025 AC 7e: by Gamepad.index; padSlots[n] — the pad of player n (players in the order the pads first connected):
// { index, id, connected, prev, x, y }. A pad that comes back (maybe at another index) takes the free slot it had (same id),
// else the first free one; its first poll fires no button edges; only pads with the standard mapping press buttons
const padSlots = [];
export function resetPads() { padSlots.length = 0; }
// кнопки, у которых ловим нажатие: A, B, X, Y, Start, крестовина (+ поцелуй, спасалка и бамперы карты из CFG — читаем каждый раз)
const padEdge = () => [...new Set([0, 1, 2, 3, 9, 12, 13, 14, 15, LOOK.PAD_KISS, LOOK.PAD_KIT, LOOK.PAD_PREV_WORLD, LOOK.PAD_NEXT_WORLD, LOOK.PAD_TIP, LOOK.PAD_SETTINGS])];
export function pollPads() {
  let list = [];
  try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch (e) { /* not allowed */ }
  const edge = padEdge(), seen = new Set();
  list.forEach((p, i) => {
    if (!p || p.connected === false) return;
    const index = Number.isInteger(p.index) ? p.index : i, standard = p.mapping === "standard";
    const btn = standard ? p.buttons.map(b => !!(b && b.pressed)) : [];
    seen.add(index);
    let s = padSlots.find(q => q.connected && q.index === index);
    if (!s) {
      s = padSlots.find(q => !q.connected && q.id === p.id) || padSlots.find(q => !q.connected);
      if (!s) { s = {}; padSlots.push(s); }
      Object.assign(s, { index, id: p.id, connected: true, prev: btn });   // (re)connected: no edges on this poll
    }
    const pi = padSlots.indexOf(s);
    for (const b of edge) if (btn[b] && !s.prev[b]) { ui.redraw = true; onPadButton(b, pi); }   // (SPEC-099)
    s.prev = btn;
    let x = p.axes[0] || 0, y = p.axes[1] || 0;
    if (Math.hypot(x, y) < 0.25) { x = 0; y = 0; }
    if (btn[14]) x = -1; if (btn[15]) x = 1; if (btn[12]) y = -1; if (btn[13]) y = 1;
    // SPEC-025: the stick (not the D-pad: its buttons do it above) pushed half-way left / right also moves a card's highlight
    const side = Math.sign(Math.round(p.axes[0] || 0));
    if (side && side !== s.side && cardOpen()) moveCardFocus(side);
    s.side = side;
    s.x = x; s.y = y;
  });
  padSlots.forEach((s, pi) => { if (s.connected && !seen.has(s.index)) { s.connected = false; s.x = 0; s.y = 0; padLost(pi); } });
}
// a pad gone during play: pause if a player lost his controller (two players: the pad of player 1 or 2; one player: the last pad)
function padLost(pi) {
  if (mode !== "play") return;
  if (G.players === 1 ? !padSlots.some(s => s.connected) : pi < G.players) pauseGame();   // SPEC-068 AC 1: an online level asks "Leave the room?" instead
}
function onPadButton(b, pad = 0) {
  if (nameInput || artHolding()) return;   // SPEC-048 AC 3: nothing while a screen change waits for its pictures
  if (cardOpen()) {                         // SPEC-025: a card over the game — D-pad ←/→ pick its button, A / Start press it, nothing else
    if (cardStep(b)) { /* a D-pad direction: the highlight moves, a long text scrolls */ }
    else if (b === 0 || b === 9) pressCard();
    else if (b === 1) cardCancel();       // SPEC-033: B on the Leave dialog = No; SPEC-050: one cancel for every card (its [data-back] button)
    return;
  }
  initAudio();
  if (mode === "lang") {                                      // SPEC-032: the language screen — the cross moves, A / Start pick
    if (b === 14) moveLangSel(-1);
    if (b === 15) moveLangSel(1);
    if (b === 12 || b === 13) moveLangSel(2);
    if (b === 0 || b === 9) { tap(); chooseLang(); }
  } else if (RING_PADS[inputMode()]) {                              // SPEC-013 / SPEC-075: the cross moves the ring, A / Start press it, B goes back
    if (RING_PADS[inputMode()](b)) tap();
  } else if (mode === "home") {
    if (homePad(b)) tap();                                     // SPEC-017: A — «Играть», X — история, Y — магазин; SPEC-033: B — как Escape; SPEC-075: Back / Select — Settings
  } else if (mode === "map") {
    if (b === 14 || b === LOOK.PAD_PREV_WORLD) cycleWorld(-1);   // крестовина ←/→ и бамперы — миры
    if (b === 15 || b === LOOK.PAD_NEXT_WORLD) cycleWorld(1);
    if (b === 12) moveMapSel(-1);                  // крестовина ↑/↓ — остановки
    if (b === 13) moveMapSel(1);
    if (b === 0) { tap(); if (!openMapTab()) chooseStop(mapSelN()); }
    if (b === 1) setMode("home");
  } else if (mode === "levelCard") {
    if (ui.tip) {                                              // SPEC-042: A / B / Start / the tip button close the "New here!" card, not the level card
      if (b === 0 || b === 9 || b === LOOK.PAD_TIP) { if (ui.tipPlay) tap(); okTip(); } else if (b === 1) closeTip();   // SPEC-048: A / Start / RB — OK (after Play it starts the level), B — back
      return;
    }
    if (b === LOOK.PAD_TIP) openTip();                         // SPEC-042: RB — what is new in this world
    if (b === 0 || b === 9) { tap(); playCard(1); }
    if (b === 2) { tap(); playCard(2); }                      // X — вдвоём (на телефоне startGame сам оставит одного игрока)
    if (b === 3) openStory(G.world, "levelCard"); // Y — 📖 глава мира
    if (b === 1) closeCard();
  } else if (mode === "story") {
    if (b === 1) storyBackKey();
    if (b === 3) setStoryPage(ui.storyPage === "rules" ? "chapters" : "rules");   // Y — «Как играть»
    if (b === 2 && ui.storyPage === "chapters") watchChapter();               // SPEC-022: X — посмотреть заставку главы
    if (ui.storyPage === "chapters") {
      if (b === 14 || b === LOOK.PAD_PREV_WORLD) storyStep(-1);
      if (b === 15 || b === LOOK.PAD_NEXT_WORLD || b === 0) storyStep(1);
    } else if (b === 0) openPractice();            // SPEC-029/032: A на «Как играть» — «Тренировка» (только игры)
    else if (b === 2) openPictures();              // SPEC-032: X — «Картинки»
  } else if (mode === "scene") {
    if (b === 0 || b === 9 || b === 15) sceneNext();   // SPEC-022: A / Start / крестовина → — дальше, ← — назад, B — пропустить
    if (b === 14) scenePrev();
    if (b === 1) sceneSkip();
  } else if (mode === "shop") {
    const friends = inWardrobe() && ui.wardrobePage === "friends";
    if (b === 1 && friends) backToWardrobe();
    else if (b === 0 || b === 1 || b === 9) closeShop();
    if (b === 14) switchShopTab(-1);               // крестовина влево/вправо — вкладки
    if (b === 15) switchShopTab(1);
    if (inWardrobe() && !friends) {
      if (b === 2) randomOutfit("p1");
      if (b === 3 && !PHONE) randomOutfit("p2");   // на телефоне игрока 2 нет
    }
  } else if (mode === "play") {
    if (b === 9) pauseGame();
    if (b === LOOK.PAD_KISS && (G.players === 1 || pad < G.players)) pressKiss(G.players === 1 ? 0 : pad);
    if (b === LOOK.PAD_KIT && (G.players === 1 || pad < G.players)) pressKit(G.players === 1 ? 0 : pad);
  }
  else if (mode === "pause") { if (b === 9 || b === 0) resumeGame(); if (b === 1) (G.tutorialGame ? tutorialSkip : toMap)(); }
  else if (mode === "win") { if (b === 0 || b === 9) { tap(); nextLevel(); } if (b === 1) toMap(); }
  else if (mode === "lose") { if (b === 0 || b === 9) { tap(); retryLevel(); } if (b === 1) toMap(); }
}

// SPEC-019: на цыпочках с клавиатуры: один игрок — любой Shift (в подсказке — левый: правый Shift в Windows — залипание);
// двое — игрок 1 левый Shift, игрок 2 «/» (клавиша слева от правого Shift; на русской раскладке «.»). Не Ctrl: с ним клавиши
// игрока 1 — сочетания браузера (Ctrl+W закрывает вкладку). Правый Shift остаётся спасалкой игрока 2.
const TIPTOE_KEYS = [["ShiftLeft", "ShiftRight"], ["ShiftLeft"], ["Slash"]];
const tiptoeKey = pi => (G.players === 1 ? TIPTOE_KEYS[0] : TIPTOE_KEYS[pi + 1] || []).some(k => keys.has(k));
// Длина вектора — доля скорости. Геймпад: наклон t < TIPTOE_MAX — на цыпочках (до TIPTOE_MULT), больше — бегом (t); Shift — не быстрее TIPTOE_MULT.
// Экранный стик (SPEC-093): любой наклон за мёртвой зоной — бегом на полной скорости, на цыпочках — только кнопка 👣. Автопилот — как есть (его длина и есть доля скорости).
// SPEC-011 AC 3b / SPEC-012 AC 3: ввод игрока l с устройств (клавиши, Shift — на цыпочках; геймпады; джойстики касаний) — в
// слот игрока (fillInputs); автопилот добавляет игра
// the keys of player pi (one player: WASD and the arrows; two: WASD and the arrows each); a test may give a Little One its own l.controls
const KEYS_ONE = Object.freeze({ up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"] });
const KEYS_TWO = Object.freeze([{ up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"] }, { up: ["ArrowUp"], down: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"] }]);
const NO_KEYS = Object.freeze({ up: [], down: [], left: [], right: [] });
const controlsOf = l => l.controls || (G.players === 1 ? (l.id === 0 ? KEYS_ONE : NO_KEYS) : KEYS_TWO[l.id] || NO_KEYS);
export function deviceInput(l, pi = l.id) {   // SPEC-013: an online hero is player 0 of this device whatever his slot (his controls: l.controls)
  let x = 0, y = 0;
  const c = controlsOf(l), pressed = arr => arr.some(k => keys.has(k));
  x += (pressed(c.right) ? 1 : 0) - (pressed(c.left) ? 1 : 0);
  y += (pressed(c.down) ? 1 : 0) - (pressed(c.up) ? 1 : 0);
  padSlots.forEach((p, i) => { if (p.connected && (G.players === 1 || i === pi)) { x += p.x; y += p.y; } });
  const s = activeStick(pi);                   // SPEC-038 AC 1: the newest finger of this player's stack
  if (s) {
    const R = stickR(), dx = (s.x - s.ox) / R, dy = (s.y - s.oy) / R, m = Math.hypot(dx, dy);
    if (m > 0.15) { x += dx / m; y += dy / m; }
  }
  const t = Math.min(1, Math.hypot(x, y));
  if (t > 0) {
    let f = t < CFG.TIPTOE_MAX ? CFG.TIPTOE_MULT * t / CFG.TIPTOE_MAX : t;
    if (tiptoeKey(pi)) f = Math.min(f, CFG.TIPTOE_MULT);
    const k = f / Math.hypot(x, y);
    x *= k; y *= k;
  }
  return { x, y };
}
// SPEC-012 AC 3: the device sticks of every player into the input slots (before each step; the flags stay until the step fires them)
export function fillInputs() {
  for (const l of G.littles) {
    if (l.kind !== "player") continue;
    const inp = G.inputs[l.slot] || (G.inputs[l.slot] = newInput()), v = deviceInput(l);
    inp.mx = v.x; inp.my = v.y;
    inp.tiptoe = !!ui.tiptoe[l.id];          // SPEC-032 AC 1: кнопка 👣 включена — не быстрее TIPTOE_MULT (ядро режет стик), тихо
  }
}

// a button that waits for its release (`onUp`): pressed by the same gesture, over the same button; a press with no key presses nothing (SPEC-087)
function pressOnRelease(e, stale) {
  const pu = pendingUp; pendingUp = null;
  if (!pu || !pu.id || pu.pointerId !== e.pointerId || stale) return;
  const hit = hitButton(toGame(e));
  if (hit && buttonKey(hit) === pu.id) press(hit);              // тот же жест — фокус в поле, клавиатура на iOS открывается
}
// called once by main.js, in the start order of the one-file game
export function initInput() {
  setAfterFit(afterFit);                                      // SPEC-039: fit() keeps the name input in place (the hook, so screen.js imports no input)
  // SPEC-099: the 2D layer shows what an input changed in its next frame (a touch device draws a menu screen only when something changed: cadence.js uiCadence)
  for (const type of ["pointerdown", "pointermove", "pointerup", "keydown", "keyup", "wheel"]) window.addEventListener(type, () => { ui.redraw = true; }, { capture: true, passive: true });
  window.addEventListener("keydown", e => {
    if (nameInput) return;                     // печатают имя: игровые клавиши (WASD, M, L, Esc…) не трогаем
    if (cardOpen()) {                          // SPEC-025: a card over the game — keys do not reach the game; Enter / Space press the card
      if (e.code === "Escape" && !e.repeat && cardCancel()) { keys.add(e.code); return; }   // SPEC-033: Escape on the Leave dialog = No (holding it must not close what it just opened); SPEC-050: any card with a [data-back] button
      if (cardStep(e.code)) e.preventDefault();
      else if (e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space") { e.preventDefault(); if (!keys.has(e.code)) pressCard(); }   // the highlighted (or Tab-focused) button
      keys.add(e.code);
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (e.code === "Slash" && mode === "play") e.preventDefault();   // SPEC-019: «/» — на цыпочках игрока 2 (в Firefox «/» — быстрый поиск)
    initAudio();
    if (!keys.has(e.code) && (!artHolding() || TOGGLE_KEYS.includes(e.code))) onKey(e.code);   // SPEC-048 AC 3: a screen change is waiting for its pictures — a key goes to nothing (no double press into the next screen); M / N / L change no screen, so they always work
    keys.add(e.code);
  });
  window.addEventListener("keyup", e => keys.delete(e.code));
  window.addEventListener("blur", () => { keys.clear(); sticks.clear(); });
  window.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (rotateWall()) return;                          // SPEC-038 AC 2: the "turn your device" overlay is on — nothing under it reacts
    if (artHolding()) return;   // SPEC-048 AC 3: a screen change waits for its pictures — a tap goes to nothing
    initAudio();
    if (nameInput) { closeNameInput(true); return; }   // тап мимо поля — имя сохраняется
    // SPEC-025 AC 7d: in the frame that changed the screen the drawn buttons (and the screen-wide taps: next comic page, resume,
    // close the card) belong to the old screen — they do nothing; a stick, a swipe or a drag still starts
    const stale = staleButtons();
    const p = toGame(e);
    const hit = stale ? null : hitButton(p);
    // SPEC-017: на карте и в главах истории кнопки срабатывают на отпускании — палец, сдвинутый вбок, листает миры / главы
    if (swipes()) {
      ui.mapSwipe = { id: e.pointerId, x: p.x, y: p.y, hit: hit ? buttonKey(hit) : null, mode };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }   // отпускание за краем холста — тоже наше
      return;
    }
    if (stale && mode !== "play") return;
    if (mode === "levelCard" && !hit && ui.cardRect && !(p.x >= ui.cardRect.x && p.x <= ui.cardRect.x + ui.cardRect.w && p.y >= ui.cardRect.y && p.y <= ui.cardRect.y + ui.cardRect.h)) { if (ui.tip) closeTip(); else closeCard(); return; }   // SPEC-042: a tap beside the "New here!" card closes only it
    if (hit && hit.onUp) { pendingUp = { id: buttonKey(hit), pointerId: e.pointerId }; return; }
    if (hit) { press(hit); return; }
    if (mode === "scene") { sceneNext(); return; }      // SPEC-022: тап по заставке — дальше
    if (mode === "play" && e.pointerType !== "mouse") {
      if (PHONE && p.x > UW * LOOK.STICK_ZONE) return;   // телефон: справа — только кнопки
      const player = G.players === 2 && p.x > UW / 2 ? 1 : 0;
      const mine = [...sticks].filter(([, q]) => q.player === player);   // SPEC-038 AC 1: the stack grows; only its depth is capped (a lost pointerup must not pile up)
      for (const [id] of mine.slice(0, Math.max(0, mine.length + 1 - LOOK.STICK_STACK_MAX))) sticks.delete(id);
      sticks.set(e.pointerId, { player, ox: p.x, oy: p.y, x: p.x, y: p.y });
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }
    } else if (mode === "pause") resumeGame();
  });
  canvas.addEventListener("pointermove", e => {
    const s = sticks.get(e.pointerId);
    if (!s) return;
    const p = toGame(e);
    s.x = p.x; s.y = p.y;
    const dx = s.x - s.ox, dy = s.y - s.oy, d = Math.hypot(dx, dy);
    const R = stickR();
    if (d > R * 1.6) { s.ox = s.x - dx / d * R * 1.6; s.oy = s.y - dy / d * R * 1.6; }  // джойстик «едет» за пальцем
  });
  canvas.addEventListener("pointerup", e => {
    initAudio();                                       // SPEC-025 AC 14: WebKit unlocks audio on the release
    endStick(e);
    if (rotateWall()) { pendingUp = null; ui.mapSwipe = null; return; }   // SPEC-038 AC 2: a release under the overlay presses nothing
    const stale = staleButtons();                      // SPEC-025 AC 7d: a swipe still works; a button of an older screen does not
    const sw = ui.mapSwipe;
    if (sw && sw.id === e.pointerId) {
      ui.mapSwipe = null;
      if (mode !== sw.mode) return;
      const p = toGame(e), dx = p.x - sw.x, dy = p.y - sw.y;
      if (Math.abs(dx) >= cpx(LOOK.MENU_LOOK.map.swipe) && Math.abs(dx) > Math.abs(dy)) {   // влево — следующий мир / глава
        SWIPE[mode](dx < 0 ? 1 : -1);
        return;
      }
      const h = stale ? null : hitButton(p);
      if (h && sw.hit && buttonKey(h) === sw.hit) press(h);
      return;
    }
    pressOnRelease(e, stale);
  });
  canvas.addEventListener("pointercancel", e => { endStick(e); ui.mapSwipe = null; });
  canvas.addEventListener("lostpointercapture", endStick);   // SPEC-038 AC 1: a pointer the browser no longer follows leaves the stack
}
