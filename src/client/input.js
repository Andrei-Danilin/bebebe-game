// SPEC-011: keyboard, touch sticks, pointer buttons, the name input overlay, gamepads, tiptoe keys, deviceInput and fillInputs
// (SPEC-012: the players' input slots). Client module.

import { CFG } from "../core/config.js";
import { albumTurn, chooseStop, closeCard, closeTip, okTip, closeShop, cycleWorld, mapSelN, moveMapSel, nextLevel, openMapTab, openTip, playCard, retryAfterLoss, shopBackKey, switchShopTab, toMap } from "./menus.js";
import { pauseGame, pressKiss, pressKit, resumeGame } from "./level.js";
import { goBack, nextLang, toggleMusic, toggleSound } from "./flow.js";
import { openStory, sceneNext, scenePrev, sceneSkip, setStoryPage, storyBackKey, storyStep, watchChapter } from "./scenes.js";
import { setMode } from "./nav.js";
import { LOOK } from "./look.js";
import { activeStick, closeNameInput, nameInput, stickR, sticks, afterFit, KEYS_ONE, KISS_KEY, TIPTOE_KEYS } from "./devices.js";
import { randomOutfit } from "./outfits.js";
import { closeNewItems, tryNewItems } from "./rewards.js";
import { canvas, PHONE, rotateWall, setAfterFit, simMode, UH, UW } from "./screen.js";
import { cardCancel, cardOpen, cardStep, moveCardFocus, pressCard } from "./ui/card.js";
import { clickSound, initAudio, playSound } from "./sound.js";
import { inWardrobe, mode, onEndScreen, ui } from "./state.js";
import { openPictures, openPractice, tutorialSkip } from "./tutorial.js";
import { albumKey, albumPad } from "./ui/character/album.js";
import { homeKey, homePad } from "./ui/home.js";
import { OK } from "./ui/ring.js";
import { askKey, askPad } from "./ui/story.js";
import { asking } from "./tutorial-data.js";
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

// SPEC-106: ONE table of what a key and a pad button do on each screen. An action is { keys, pad, act, tap?, when? }: the key codes and pad buttons that press it, what it does (act(code | button, pad)),
// whether the press sounds like a menu button, and when it applies. onKey and onPadButton only look it up. The Enter keys are one set (OK, ui/ring.js): the numeric keypad's Enter works wherever Enter does.
// The screens with a ring (and the home screen) are not in this table: they use RINGS below.
const padPlays = pad => G.players === 1 || pad < G.players;   // the pad of player n presses for player n (one player: any pad)
const padPlayer = pad => (G.players === 1 ? 0 : pad);
// a kid still pressing play's keys, pad or buttons must not skip the stars: the win and lose screens take no key, pad button or tap for their first LOOK.WIN_KEY_GUARD_MS
const endOpen = () => !onEndScreen() || performance.now() - ui.modeAt >= LOOK.WIN_KEY_GUARD_MS;
// the end screens' keys: OK and the pad's A / Start take `ok`, Q and the pad's B the map
const endKeys = ok => [{ keys: OK, pad: [0, 9], when: endOpen, tap: true, act: ok }, { keys: ["KeyQ"], pad: [1], when: endOpen, act: toMap }];
const inLooks = () => inWardrobe() && ui.wardrobePage === "looks";
const mapOk = () => { if (!openMapTab()) chooseStop(mapSelN()); };
const okTipCard = () => { if (ui.tipPlay) tap(); okTip(); };   // SPEC-048: after Play OK starts the level (the sound is the Play press's)
const actionsOf = () => ({   // (built at each press: the pad numbers are read from LOOK then, not when the module loads)
  // the keys that change no screen and Escape, on every screen (M, N: the sounds and the music, L: the language — not under the language screen; Escape: the one back)
  "*": [
    { keys: ["KeyM"], toggle: true, act: toggleSound }, { keys: ["KeyN"], toggle: true, act: toggleMusic },
    { keys: ["KeyL"], toggle: true, when: () => mode !== "lang", act: nextLang }, { keys: ["Escape"], act: goBack }],
  lang: [   // SPEC-032: the arrows and the cross move, Enter / Space / A / Start pick
    { keys: ["ArrowLeft"], pad: [14], act: () => moveLangSel(-1) }, { keys: ["ArrowRight"], pad: [15], act: () => moveLangSel(1) },
    { keys: ["ArrowUp", "ArrowDown"], pad: [12, 13], act: () => moveLangSel(2) }, { keys: OK, pad: [0, 9], tap: true, act: () => chooseLang() }],   // (chooseLang takes a language: not the key)
  map: [   // SPEC-017: ←/→ and the bumpers — worlds, ↑/↓ — the stop with the ring, Enter / A — its card (on a 🎁 tab, SPEC-045: the Full game card), B — home
    { keys: ["ArrowLeft"], pad: [14, LOOK.PAD_PREV_WORLD], act: () => cycleWorld(-1) }, { keys: ["ArrowRight"], pad: [15, LOOK.PAD_NEXT_WORLD], act: () => cycleWorld(1) },
    { keys: ["ArrowUp"], pad: [12], act: () => moveMapSel(-1) }, { keys: ["ArrowDown"], pad: [13], act: () => moveMapSel(1) },
    { keys: OK, pad: [0], tap: true, act: mapOk }, { pad: [1], act: () => setMode("home") }],
  levelCard: [   // Play (1 player), the two-player Play (on a phone startGame keeps one), the world's chapter (📖), what is new in this world (?)
    { keys: [...OK, "Digit1", "Numpad1"], pad: [0, 9], tap: true, act: () => playCard(1) }, { keys: ["Digit2", "Numpad2"], pad: [2], tap: true, act: () => playCard(2) },
    { keys: ["KeyS"], pad: [3], act: () => openStory(G.world, "levelCard") }, { keys: ["KeyH"], pad: [LOOK.PAD_TIP], act: openTip }, { pad: [1], act: closeCard }],
  tip: [   // SPEC-042: the "New here!" card stands in the level card's place: OK closes it, B goes back; nothing else acts under it
    { keys: [...OK, "KeyH"], pad: [0, 9, LOOK.PAD_TIP], act: okTipCard }, { pad: [1], act: closeTip }],
  newItems: [   // SPEC-120: the wardrobe's "New in the wardrobe!" card: Enter / A / Start / B close it, T / X put the newest on; nothing else acts under it
    { keys: OK, pad: [0, 9], tap: true, act: closeNewItems }, { keys: ["KeyT"], pad: [2], tap: true, act: tryNewItems }, { pad: [1], act: closeNewItems }],
  story: [   // SPEC-017 / 022: ←/→ the chapters, V / X — watch the chapter's scene, Y — How to play
    { keys: ["ArrowLeft"], pad: [14, LOOK.PAD_PREV_WORLD], act: () => storyStep(-1) }, { keys: ["ArrowRight", ...OK], pad: [15, LOOK.PAD_NEXT_WORLD, 0], act: () => storyStep(1) },
    { keys: ["KeyV"], pad: [2], act: watchChapter }, { pad: [1], act: storyBackKey }, { pad: [3], act: () => setStoryPage("rules") }],
  storyRules: [   // SPEC-029 / 032: How to play — Enter / A: the practice (the games only), V / X: the pictures, Y: the chapters
    { keys: OK, pad: [0], act: openPractice }, { keys: ["KeyV"], pad: [2], act: openPictures }, { pad: [1], act: storyBackKey }, { pad: [3], act: () => setStoryPage("chapters") }],
  scene: [   // SPEC-022: the comic — Enter / Space / → / A / Start: on, ← : back, B: skip
    { keys: ["ArrowLeft"], pad: [14], act: scenePrev }, { keys: [...OK, "ArrowRight"], pad: [0, 9, 15], act: sceneNext }, { pad: [1], act: sceneSkip }],
  shop: [   // the Character screen: Enter / A / Start / B — done (B in the friends' names — back to the wardrobe), ←/→ the tabs, R / X (Y: player 2, not on a phone) — a random outfit
    { keys: OK, pad: [0, 9], act: closeShop }, { pad: [1], act: shopBackKey },
    { keys: ["ArrowLeft"], pad: [14], act: () => switchShopTab(-1) }, { keys: ["ArrowRight"], pad: [15], act: () => switchShopTab(1) },
    { keys: ["KeyR"], pad: [2], when: inLooks, act: () => randomOutfit("p1") }, { pad: [3], when: () => inLooks() && !PHONE, act: () => randomOutfit("p2") }],
  play: [   // P / Start — pause; a kiss: E (one player: Space too; two players: player 2 Enter) / X; a kit: Q (player 2 right Shift) / Y — the pad of player n presses for player n
    { keys: ["KeyP"], pad: [9], act: pauseGame },
    { keys: [KISS_KEY], act: () => pressKiss(0) }, { keys: ["Space"], when: () => G.players === 1, act: () => pressKiss(0) }, { keys: ["Enter", "NumpadEnter"], when: () => G.players !== 1, act: () => pressKiss(1) },
    { keys: ["KeyQ"], act: () => pressKit(0) }, { keys: ["ShiftRight"], when: () => G.players === 2, act: () => pressKit(1) },
    { pad: [LOOK.PAD_KISS], when: padPlays, act: (b, pad) => pressKiss(padPlayer(pad)) }, { pad: [LOOK.PAD_KIT], when: padPlays, act: (b, pad) => pressKit(padPlayer(pad)) }],
  pause: [   // P / Start / A — continue, Q / B — the map (in the practice: skip it, SPEC-029)
    { keys: ["KeyP"], pad: [9, 0], act: resumeGame }, { keys: ["KeyQ"], pad: [1], act: () => (G.tutorialGame ? tutorialSkip : toMap)() }],
  win: endKeys(nextLevel),
  lose: endKeys(retryAfterLoss),   // SPEC-110: Enter / A: try again (online: back to the room), Q / B: the map
});
// the screens that have a ring (ui/ring.js: the arrows move it, Enter / Space press it) and the home screen: [keys, pad] — each answers true when it pressed something
const RINGS = { home: [homeKey, homePad], online: [onlineKey, onlinePad], settings: [settingsKey, settingsPad], grownups: [grownupsKey, grownupsPad], album: [albumKey, albumPad], ask: [askKey, askPad] };
// the table's name of the screen: the Album is a screen of its own for the keys and the pad (←/→ turn its pages) and for a swipe (SPEC-076); the "New here!" card, the wardrobe's "New" card and How to play too
function inputMode() {
  if (mode === "shop" && ui.newItems.length) return "newItems";
  if (mode === "shop" && ui.shopTab === "album") return "album";
  if (mode === "levelCard" && ui.tip) return "tip";
  if (asking()) return "ask";                             // SPEC-128: a question has a ring, not the comic's keys
  return mode === "story" && ui.storyPage === "rules" ? "storyRules" : mode;
}
function cardBack() {   // what a tap beside the card on screen closes (null: no card)
  if (mode === "levelCard") return ui.tip ? closeTip : closeCard;
  return inputMode() === "newItems" ? closeNewItems : null;
}
const SWIPE = { map: cycleWorld, story: storyStep, shop: albumTurn };
const swipes = () => mode === "map" || mode === "story" && ui.storyPage === "chapters" || inputMode() === "album";
const toggleKeys = () => actionsOf()["*"].filter(a => a.toggle).flatMap(a => a.keys);   // the keys that change no screen (sounds, music, language): they pass a screen's picture wait (SPEC-048 regression)
// the actions of `list` that `field` (keys / pad) names for `v` and whose `when` holds; → whether one ran
function fire(list, field, v, pad) {
  let ran = false;
  for (const a of list) if (a[field]?.includes(v) && (!a.when || a.when(pad))) { if (a.tap) tap(); a.act(v, pad); ran = true; }
  return ran;
}
// the ring's buttons are those of the drawn frame: a press never meets the buttons of an older screen
const pressRing = (press, v) => { if (!staleButtons() && press(v)) tap(); };
function onKey(code) {
  const actions = actionsOf();
  if (fire(actions["*"], "keys", code)) return;
  const ring = RINGS[inputMode()];
  if (ring) pressRing(ring[0], code); else fire(actions[inputMode()] ?? [], "keys", code);
}

export function toGame(e) {
  const rect = canvas.getBoundingClientRect();
  return { x: (e.clientX - rect.left) * UW / rect.width, y: (e.clientY - rect.top) * UH / rect.height };
}
// SPEC-025: this frame's buttons belong to an older screen (a tap, key or pad press changed it since it was drawn: state.js
// screenChanged) — a pointer then does nothing until the next frame draws the screen shown now
const staleButtons = () => !simMode && ui.buttonsGen !== ui.screenSeq;   // (sim draws nothing: no list is older than the screen)
const deadTap = () => staleButtons() || !endOpen();   // a tap that presses no button: an older screen's list, or an end screen that has just opened
const hitButton = p => ui.buttons.find(b => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
export const buttonKey = b => b.id || b.act.name;   // the one name of a button: its id, else its action's (OK, Done have no id) — a press that waits for its release, `__bb.tapButton` and `buttonRects` all use it
// SPEC-047: a key (Enter, Space, a letter) or the pad's A pressing a menu button sounds like a pointer press
const tap = () => playSound("tap");
// SPEC-047: a button press — its click sound (tap / back / page), then its action
const press = hit => { clickSound(hit); hit.act(); };
// SPEC-022: тап по заставке — дальше (SPEC-128: вопрос ждёт кнопку)
const sceneTap = () => { if (!asking()) sceneNext(); };
let pendingUp = null;   // кнопка, которая срабатывает на отпускании (поле имени: iOS даёт фокус только в pointerup/click)

const endStick = e => sticks.delete(e.pointerId);
// Геймпады. SPEC-025: by Gamepad.index; padSlots[n] — the pad of player n (players in the order the pads first connected):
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
    steerPad(pi, x, y);
  });
  padSlots.forEach((s, pi) => { if (s.connected && !seen.has(s.index)) { s.connected = false; s.x = 0; s.y = 0; padLost(pi); } });
}
// a pad that steers or presses in a level plays in it; an idle one pauses nothing when it goes. The level's number: one per game that is active
let levelNo = 0, levelGame = null;
const levelToken = () => { if (G !== levelGame) { levelGame = G; levelNo++; } return levelNo; };
function usePad(pi) { if (mode === "play") padSlots[pi].usedIn = levelToken(); }
function steerPad(pi, x, y) { const s = padSlots[pi]; s.x = x; s.y = y; if (x || y) { ui.device = "pad"; usePad(pi); } }
// a pad gone during play: pause if a player lost the controller he plays with (two players: the pad of player 1 or 2; one player: the last pad)
function padLost(pi) {
  if (ui.device === "pad" && !padSlots.some(s => s.connected)) ui.device = null;
  if (mode !== "play" || padSlots[pi].usedIn !== levelToken()) return;
  if (G.players === 1 ? !padSlots.some(s => s.connected) : pi < G.players) pauseGame();   // SPEC-068: an online level asks "Leave the room?" instead
}
function onPadButton(b, pad = 0) {
  if (nameInput || artHolding()) return;   // SPEC-048: nothing while a screen change waits for its pictures
  ui.device = "pad";
  usePad(pad);
  if (cardOpen()) {                         // SPEC-025: a card over the game — D-pad ←/→ pick its button, A / Start press it, nothing else
    if (cardStep(b)) { /* a D-pad direction: the highlight moves, a long text scrolls */ }
    else if (b === 0 || b === 9) pressCard();
    else if (b === 1) cardCancel();       // SPEC-033: B on the Leave dialog = No; SPEC-050: one cancel for every card (its [data-back] button)
    return;
  }
  initAudio();
  const ring = RINGS[inputMode()];
  if (ring) pressRing(ring[1], b); else fire(actionsOf()[inputMode()] ?? [], "pad", b, pad);
}

const tiptoeKey = pi => (G.players === 1 ? TIPTOE_KEYS[0] : TIPTOE_KEYS[pi + 1] || []).some(k => keys.has(k));
// Длина вектора — доля скорости. Геймпад: наклон t < TIPTOE_MAX — на цыпочках (до TIPTOE_MULT), больше — бегом (t); Shift — не быстрее TIPTOE_MULT.
// Экранный стик (SPEC-093): любой наклон за мёртвой зоной — бегом на полной скорости, на цыпочках — только кнопка 👣. Автопилот — как есть (его длина и есть доля скорости).
// SPEC-011 / SPEC-012: ввод игрока l с устройств (клавиши, Shift — на цыпочках; геймпады; джойстики касаний) — в
// слот игрока (fillInputs); автопилот добавляет игра
const KEYS_TWO = Object.freeze([{ up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"] }, { up: ["ArrowUp"], down: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"] }]);
const NO_KEYS = Object.freeze({ up: [], down: [], left: [], right: [] });
const controlsOf = l => l.controls || (G.players === 1 ? (l.id === 0 ? KEYS_ONE : NO_KEYS) : KEYS_TWO[l.id] || NO_KEYS);
export function deviceInput(l, pi = l.id) {   // SPEC-013: an online hero is player 0 of this device whatever his slot (his controls: l.controls)
  let x = 0, y = 0;
  const c = controlsOf(l), pressed = arr => arr.some(k => keys.has(k));
  x += (pressed(c.right) ? 1 : 0) - (pressed(c.left) ? 1 : 0);
  y += (pressed(c.down) ? 1 : 0) - (pressed(c.up) ? 1 : 0);
  padSlots.forEach((p, i) => { if (p.connected && (G.players === 1 || i === pi)) { x += p.x; y += p.y; } });
  const s = activeStick(pi);                   // SPEC-038: the newest finger of this player's stack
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
// SPEC-012: the device sticks of every player into the input slots (before each step; the flags stay until the step fires them)
export function fillInputs() {
  for (const l of G.littles) {
    if (l.kind !== "player") continue;
    const inp = G.inputs[l.slot] || (G.inputs[l.slot] = newInput()), v = deviceInput(l);
    inp.mx = v.x; inp.my = v.y;
    inp.tiptoe = !!ui.tiptoe[l.id];          // SPEC-032: кнопка 👣 включена — не быстрее TIPTOE_MULT (ядро режет стик), тихо
  }
}

// a button that waits for its release (`onUp`): pressed by the same gesture, over the same button; a press with no key presses nothing (SPEC-087)
function pressOnRelease(e, stale) {
  const pu = pendingUp; pendingUp = null;
  if (!pu || !pu.id || pu.pointerId !== e.pointerId || stale) return;
  const hit = hitButton(toGame(e));
  if (hit && buttonKey(hit) === pu.id) press(hit);              // тот же жест — фокус в поле, клавиатура на iOS открывается
}
// a tap on the canvas while a field is open closes it and keeps what was typed (a name is saved, a full room code is joined), and is spent; on a button of the room's code screen the field closes without
// joining and the button does its own thing. → true: the tap is spent
function tapAway(hit) {
  if (!nameInput) return false;
  const spent = !(hit && nameInput.slot === "room");
  closeNameInput(spent);
  return spent;
}
// SPEC-126: the device in use (the lesson's control cue shows its controls); a mouse says nothing
function noteDevice(e) {
  if (e.type === "keydown" && !nameInput) ui.device = "keys";
  else if (e.type === "pointerdown" && e.pointerType !== "mouse") ui.device = "touch";
}
// before every handler: the 2D layer is drawn again (SPEC-099: it shows what an input changed in its next frame, cadence.js uiCadence), the device is noted
function watchInput() {
  for (const type of ["pointerdown", "pointermove", "pointerup", "keydown", "keyup", "wheel"]) window.addEventListener(type, e => { ui.redraw = true; noteDevice(e); }, { capture: true, passive: true });
}
// called once by main.js, in the start order of the one-file game
export function initInput() {
  setAfterFit(afterFit);                                      // SPEC-039: fit() keeps the name input in place (the hook, so screen.js imports no input)
  watchInput();
  window.addEventListener("keydown", e => {
    if (nameInput) return;                     // печатают имя: игровые клавиши (WASD, M, L, Esc…) не трогаем
    if (cardOpen()) {                          // SPEC-025: a card over the game — keys do not reach the game; Enter / Space press the card
      if (e.code === "Escape" && !e.repeat && cardCancel()) { keys.add(e.code); return; }   // SPEC-033: Escape on the Leave dialog = No (holding it must not close what it just opened); SPEC-050: any card with a [data-back] button
      if (cardStep(e.code)) e.preventDefault();
      else if (OK.includes(e.code)) { e.preventDefault(); if (!keys.has(e.code)) pressCard(); }   // the highlighted (or Tab-focused) button
      keys.add(e.code);
      return;
    }
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
    if (e.code === "Slash" && mode === "play") e.preventDefault();   // SPEC-019: «/» — на цыпочках игрока 2 (в Firefox «/» — быстрый поиск)
    initAudio();
    if (!keys.has(e.code) && (!artHolding() || toggleKeys().includes(e.code))) onKey(e.code);   // SPEC-048: a screen change is waiting for its pictures — a key goes to nothing (no double press into the next screen); M / N / L change no screen, so they always work
    keys.add(e.code);
  });
  window.addEventListener("keyup", e => keys.delete(e.code));
  window.addEventListener("blur", () => { keys.clear(); sticks.clear(); });
  window.addEventListener("contextmenu", e => e.preventDefault());
  canvas.addEventListener("pointerdown", e => {
    e.preventDefault();
    if (rotateWall()) return;                          // SPEC-038: the "turn your device" overlay is on — nothing under it reacts
    if (artHolding()) return;   // SPEC-048: a screen change waits for its pictures — a tap goes to nothing
    initAudio();
    // SPEC-025: in the frame that changed the screen the drawn buttons (and the screen-wide taps: next comic page, resume,
    // close the card) belong to the old screen — they do nothing; a stick, a swipe or a drag still starts
    const stale = deadTap(), p = toGame(e);
    const hit = stale ? null : hitButton(p);
    if (tapAway(hit)) return;
    // SPEC-017: на карте и в главах истории кнопки срабатывают на отпускании — палец, сдвинутый вбок, листает миры / главы
    if (swipes()) {
      ui.mapSwipe = { id: e.pointerId, x: p.x, y: p.y, hit: hit ? buttonKey(hit) : null, mode };
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ok */ }   // отпускание за краем холста — тоже наше
      return;
    }
    if (stale && mode !== "play") return;
    if (!hit && ui.cardRect && !(p.x >= ui.cardRect.x && p.x <= ui.cardRect.x + ui.cardRect.w && p.y >= ui.cardRect.y && p.y <= ui.cardRect.y + ui.cardRect.h)) { const close = cardBack(); if (close) { close(); return; } }   // SPEC-042: a tap beside the "New here!" card closes only it (SPEC-120: and the wardrobe's)
    if (hit && hit.onUp) { pendingUp = { id: buttonKey(hit), pointerId: e.pointerId }; return; }
    if (hit) { press(hit); return; }
    if (mode === "scene") { sceneTap(); return; }
    if (mode === "play" && e.pointerType !== "mouse") {
      if (PHONE && p.x > UW * LOOK.STICK_ZONE) return;   // телефон: справа — только кнопки
      const player = G.players === 2 && p.x > UW / 2 ? 1 : 0;
      const mine = [...sticks].filter(([, q]) => q.player === player);   // SPEC-038: the stack grows; only its depth is capped (a lost pointerup must not pile up)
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
    initAudio();                                       // SPEC-025: WebKit unlocks audio on the release
    endStick(e);
    if (rotateWall()) { pendingUp = null; ui.mapSwipe = null; return; }   // SPEC-038: a release under the overlay presses nothing
    const stale = staleButtons();                      // SPEC-025: a swipe still works; a button of an older screen does not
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
  canvas.addEventListener("lostpointercapture", endStick);   // SPEC-038: a pointer the browser no longer follows leaves the stack
}
