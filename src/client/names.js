// SPEC-011: the players', the Big One's and the bots' names (stored in bebebe-save by save.js; SPEC-025):
// cleanName, namesFrom, nameFor, setName, nameOf.
// Client module (moved out of index.html in Phase C).

import { CFG } from "../core/config.js";
import { L } from "../i18n.js";
import { writeNames } from "./progress.js";

// ---------- Имена: игроки, Большой, боты (bebebe-save; "" = имя по умолчанию на текущем языке) ----------
const NAME_SLOTS = ["p1", "p2", "big", "bot1", "bot2", "bot3", "bot4"];
export const BOT_SLOTS = 4;
export function cleanName(s) {
  if (typeof s !== "string") return "";
  s = s.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim();     // eslint-disable-line no-control-regex -- без управляющих символов
  return Array.from(s).slice(0, CFG.NAME_MAX).join("").trim();      // длина — по кодовым точкам (эмодзи = 1)
}
let namesTyped = { p1: "", p2: "", big: "", bots: ["", "", "", ""] };
// сохранённые имена (names из bebebe-save или старый bebebe-names) → очищенные имена; не объект — null (имена по умолчанию).
// Хранилище читает и пишет save.js (SPEC-025)
export function namesFrom(nv) {
  if (!nv || typeof nv !== "object") return null;
  const bots = Array.isArray(nv.bots) ? nv.bots : [];
  return { p1: cleanName(nv.p1), p2: cleanName(nv.p2), big: cleanName(nv.big), bots: Array.from({ length: BOT_SLOTS }, (_, i) => cleanName(bots[i])) };
}
const saveNames = () => writeNames();
export const typedName = slot => slot.startsWith("bot") ? namesTyped.bots[Number(slot.slice(3)) - 1] : namesTyped[slot];
function defaultName(slot) {
  if (slot === "p1") return L().player1;
  if (slot === "p2") return L().player2;
  if (slot === "big") return L().defaultBig;
  return L().defaultBots[Number(slot.slice(3)) - 1];
}
export const nameFor = slot => typedName(slot) || defaultName(slot);
export function setName(slot, text) {
  if (!NAME_SLOTS.includes(slot)) return;
  const v = cleanName(text);
  if (slot.startsWith("bot")) namesTyped.bots[Number(slot.slice(3)) - 1] = v; else namesTyped[slot] = v;
  saveNames();
}
export const allNames = () => ({ p1: nameFor("p1"), p2: nameFor("p2"), big: nameFor("big"), bots: [1, 2, 3, 4].map(i => nameFor("bot" + i)) });
const slotOf = l => l.isBig ? "big" : l.kind === "player" && l.id < 2 ? "p" + (l.id + 1) : "bot" + (Math.max(0, l.botIndex) % BOT_SLOTS + 1);
export const nameOf = l => l.onlineName || nameFor(slotOf(l));   // SPEC-013: a kid of an online level has his picked name (online/play.js)

// SPEC-025: the typed names as the save stores them (a copy); no names typed
export const typedNames = () => ({ ...namesTyped, bots: [...namesTyped.bots] });
export const noNames = () => ({ p1: "", p2: "", big: "", bots: Array.from({ length: BOT_SLOTS }, () => "") });

// setters (SPEC-011 AC 5: other modules change this module's state only through them)
export function setNamesTyped(v) { namesTyped = v; }
