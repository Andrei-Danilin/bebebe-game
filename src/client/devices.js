// SPEC-039: what the fingers and the keyboard leave on the screen — the touch sticks of the players and the
// name input (an HTML <input> over a rectangle of the canvas). The state the frame loop, the screens and the HUD read; the handlers that
// create it (pointer, key, pad events) are in input.js, above these. Client module.
import { CFG } from "../core/config.js";
import { G } from "../core/active.js";
import { L } from "../i18n.js";
import { LOOK } from "./look.js";
import { cleanName, nameFor, setName } from "./names.js";
import { CSS_W, PHONE, UW, wrap } from "./screen.js";

// Касания: левая половина — игрок 1, правая — игрок 2 (в игре на одного — весь экран)
export const sticks = new Map();
export const chipName = l => G.players === 1 ? L().me : String(l.id + 1);   // короткая метка игрока в кружке HUD
const STICK_R = 55;
// SPEC-019: на цыпочках с клавиатуры: один игрок — любой Shift (в подсказке — левый: правый Shift в Windows — залипание);
// двое — игрок 1 левый Shift, игрок 2 «/» (клавиша слева от правого Shift; на русской раскладке «.»). Не Ctrl: с ним клавиши
// игрока 1 — сочетания браузера (Ctrl+W закрывает вкладку). Правый Shift остаётся спасалкой игрока 2.
export const TIPTOE_KEYS = Object.freeze([["ShiftLeft", "ShiftRight"], ["ShiftLeft"], ["Slash"]]);
// the keys of player pi (one player: WASD and the arrows; two: WASD and the arrows each); a test may give a Little One its own l.controls
export const KEYS_ONE = Object.freeze({ up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"] });
export const KISS_KEY = "KeyE";   // the kiss key of player 1 (one player: Space too)
// радиус джойстика в UI px: на телефоне — PHONE_STICK_R в CSS px (под палец), иначе STICK_R
export const stickR = () => PHONE ? LOOK.PHONE_STICK_R * UW / CSS_W : STICK_R;
// SPEC-038: a player's stick is a stack of his pointers (the Map keeps them in the order they landed): the newest finger
// steers; lifting it falls back to the previous one; lifting an older one changes nothing; all lifted — the hero stops
export const activeStick = player => { let a = null; for (const s of sticks.values()) if (s.player === player) a = s; return a; };
export const clearSticks = () => sticks.clear();   // SPEC-038: the fingers are gone (the "turn your device" wall, a level left)
export const activeSticks = () => [0, 1].map(activeStick).filter(Boolean);

// Поле ввода имени: HTML <input> ровно поверх прямоугольника на холсте (rect в логических пикселях)
export let nameInput = null;   // { el, slot, rect, done? }
export function placeNameInput() {
  if (!nameInput) return;
  const k = CSS_W / UW, r = nameInput.rect;
  Object.assign(nameInput.el.style, { left: r.x * k + "px", top: r.y * k + "px", width: r.w * k + "px", height: r.h * k + "px", fontSize: Math.max(LOOK.PHONE_TEXT.input, r.h * k * 0.5) + "px" });
}
export function openNameInput(rect, slot) {
  closeNameInput(true);
  const el = document.createElement("input");
  el.type = "text"; el.className = "name-input"; el.maxLength = CFG.NAME_MAX * 2; el.value = nameFor(slot);   // эмодзи — 2 знака UTF-16; cleanName режет до NAME_MAX
  el.setAttribute("enterkeyhint", "done"); el.setAttribute("autocapitalize", "words"); el.setAttribute("autocomplete", "off"); el.spellcheck = false;
  nameInput = { el, slot, rect };
  placeNameInput();
  el.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); closeNameInput(true); }
    else if (e.key === "Escape") { e.preventDefault(); closeNameInput(false); }
  });
  el.addEventListener("blur", () => closeNameInput(true));
  wrap.appendChild(el);
  el.focus(); el.select();
}
// SPEC-013: the room code is typed in the same overlay (slot "room"): upper-cased and cut to the alphabet as it is typed; done(text, kept) when it closes
// (Enter / a tap beside the field: kept true; Escape: false). The code has no name: nothing is saved here
export function openCodeInput(rect, done) {
  closeNameInput(true);
  const el = document.createElement("input");
  el.type = "text"; el.className = "name-input"; el.maxLength = CFG.ONLINE.CODE_LEN; el.value = "";
  el.setAttribute("enterkeyhint", "go"); el.setAttribute("autocapitalize", "characters"); el.setAttribute("autocomplete", "off"); el.setAttribute("autocorrect", "off"); el.spellcheck = false;
  el.setAttribute("aria-label", L().roomCode);
  nameInput = { el, slot: "room", rect, done };
  placeNameInput();
  el.addEventListener("input", () => { el.value = Array.from(el.value.toUpperCase()).filter(c => CFG.ONLINE.CODE_ALPHABET.includes(c)).join("").slice(0, CFG.ONLINE.CODE_LEN); });
  el.addEventListener("keydown", e => {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); closeNameInput(true); }
    else if (e.key === "Escape") { e.preventDefault(); closeNameInput(false); }
  });
  el.addEventListener("blur", () => closeNameInput(true));
  wrap.appendChild(el);
  el.focus();
}
export function closeNameInput(save) {
  if (!nameInput) return;
  const { el, slot, done } = nameInput;
  nameInput = null;
  if (done) { const text = el.value; el.remove(); done(text, save); return; }
  if (save && cleanName(el.value) !== nameFor(slot)) setName(slot, el.value);   // не менял — имя по умолчанию остаётся «языковым»
  el.remove();
}
// after fit() (screen.js asks input.js's initInput to register it): a phone turned sideways closes the field (a name is kept; a typed room code is not joined), then the field is placed again
export function afterFit(oldCSSW) {
  if (PHONE && nameInput && CSS_W !== oldCSSW) closeNameInput(!nameInput.done);
  placeNameInput();
}
