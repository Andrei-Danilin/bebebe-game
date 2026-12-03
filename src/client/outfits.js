// SPEC-011: the wardrobe state and looks: makeLook, BOSS_LOOKS, skinSel/skinKeep, try-on (tryingOn, endTryOn), buyLook,
// adoptWorn, fitOutfitsToOwned, botOutfit. Client module (moved out of index.html in Phase C).

import { progress, spendCoins } from "../core/economy.js";
import { clamp, vrand } from "../core/util.js";
import { BIG_SKINS, DAD_EXTRAS, EXTRAS, HAIRS, HATS, JACKETS, PANTS, SLOTS, isFree } from "../core/wardrobe.js";
import { saveProgress, writeOutfits } from "./progress.js";
import { playSound } from "./sound.js";
import { screenChanged } from "./state.js";
import { G } from "../core/active.js";
import { ports } from "./ports.js";

export const P_COLORS = ["#3b82f6", "#22c55e"];        // цвет меток игрока 1 и 2
export function makeLook(o) {
  const h = HAIRS[o.hair], hat = HATS[o.hat], j = JACKETS[o.jacket], pn = PANTS[o.pants];
  return { skin: h.skin, hair: h.hair, style: h.style, acc: hat.id, shirt: j.color, pattern: j.pattern, trim: j.trim, pants: pn.color, shorts: pn.shorts,
    bands: j.bands || null, long: !!j.long, overalls: !!pn.overalls, pantStripes: pn.stripes || null,   // SPEC-027: радуга, полы плаща, комбинезон, полоски
    extra: (EXTRAS[o.extra ?? 0] ?? EXTRAS[0]).id };   // SPEC-078: the accessory (a bot's: none)
}
/** a look as the Room holds it ({ hair, hat, jacket, pants } picks, and the ids `extra` / `dadExtra` when an accessory is worn; an id this build does not know is none) → the picks makeLook and the previews read (the accessory as an index) */
export const netLook = v => ({ ...v, extra: Math.max(0, EXTRAS.findIndex(q => q.id === v.extra)) });
/** the id of Dad's accessory in the look of the host as the Room holds it (none when it says none or an id this build does not know) */
export const netDadExtra = v => (DAD_EXTRAS.some(q => q.id === v?.dadExtra) ? v.dadExtra : "none");
/** the Big One as the wardrobe shows him: his look (BIG_SKINS) and Dad's accessory (SPEC-078) */
export const bigSkin = () => ({ ...BIG_SKINS[skinSel.big], extra: DAD_EXTRAS[skinSel.dadExtra].id });
// SPEC-022: образы боссов (Андрей: свой образ у каждого; вид придумал Claude по art/4_papas_bosses, 4_papas_bosses_new,
// 5_papas_main_boss). Строятся на папе (образ "dad", точки m.anchors и свои материалы m.mats): цвета футболки, штанов, обуви
// (legs: "skin" — голые ноги, шорты отдельной деталью) и список деталей (BOSS_PARTS); крупнее на LOOK.BOSS_SCALE (bossScale).
// Босс уровня носит свой образ, какой бы образ Большого ни выбрали в гардеробе
export const BOSS_LOOKS = Object.freeze({
  park: { shirt: "#d7322f", pants: "#c62828", shoes: "#f1f5f9", trim: "#ffffff", parts: ["tracksuit", "whistle"] },          // красный спортивный костюм, свисток
  field: { shirt: "#f8fafc", legs: "skin", shoes: "#1e3a8a", trim: "#2563eb", parts: ["kit", "whistle", "ball"] },             // белая форма, синие шорты, гетры со щитками, мяч
  city: { shirt: "#4d8b3a", pants: "#3b6db5", shoes: "#7c5a33", trim: "#facc15", parts: ["hardhat", "vest", "cone"] },          // оранжевая каска, жилет, конус
  school: { shirt: "#eb3e42", pants: "#3b6db5", shoes: "#5b3a29", trim: "#f8fafc", parts: ["overshirt", "tie", "bag"] }        // рубашка в пятнах поверх футболки, галстук, сумка
});
// SPEC-009: skinSel — что показано (на экране нарядов можно примерить купленное и ещё не купленное), skinKeep — последний
// свой вид (только купленное или бесплатное): его сохраняет bebebe-outfits (форма — индексы, как раньше) и с ним начинается игра
// SPEC-021: папа; SPEC-078: extra — аксессуар малыша (0 = ничего), dadExtra — аксессуар папы (индекс в DAD_EXTRAS)
const DEFAULT_SKINS = { p1: { hair: 0, hat: 1, jacket: 0, pants: 0, extra: 0 }, p2: { hair: 1, hat: 4, jacket: 1, pants: 3, extra: 0 }, big: BIG_SKINS.findIndex(q => q.id === "dad"), dadExtra: 0 };
export const cloneSkins = o => ({ p1: { ...o.p1 }, p2: { ...o.p2 }, big: o.big, dadExtra: o.dadExtra });
// SPEC-021: v — версия формы bebebe-outfits (писали 2; SPEC-025: ключ только читается). В сохранении без неё или с v < DAD_SINCE_V (до SPEC-021) big: 0 —
// почти всегда «не выбирал» (Классика была образом по умолчанию), поэтому такой Большой становится папой (решение координатора,
// BACKLOG: проверить с Андреем); другие номера остаются. Классика, выбранная после этого, сохраняется с v и остаётся Классикой.
const DAD_SINCE_V = 2;   // SPEC-025: the old key is only read now (bebebe-save stores ids)
// чистая функция «сохранение → наряды» (то же при запуске; тесты проверяют формы через __bb.loadOutfits); никогда не бросает
export function loadOutfits(sv) {
  const out = cloneSkins(DEFAULT_SKINS);
  if (!sv || typeof sv !== "object" || !sv.p1 || !sv.p2) return out;
  for (const pk of ["p1", "p2"]) for (const k of Object.keys(SLOTS)) out[pk][k] = clamp((typeof sv[pk] === "object" ? sv[pk][k] : 0) | 0, 0, SLOTS[k].length - 1);
  const big = Number(sv.big) || 0;
  out.big = (Number(sv.v) || 0) < DAD_SINCE_V && big === 0 ? DEFAULT_SKINS.big : clamp(big | 0, 0, BIG_SKINS.length - 1);
  return out;
}
// SPEC-025 AC 3c: in bebebe-save the outfits are stored by item id — { p1: { hair, hat, jacket, pants, extra }, p2: {…}, big, dadExtra } (SPEC-078: `big` stays a plain id, so Dad's accessory is a field of its own) — so a list
// may change its order; an unknown id (or a broken shape) falls back to that slot's default. Pure, never throw
const BIG_SLOT = BIG_SKINS;
export const outfitsToIds = o => ({ p1: Object.fromEntries(Object.keys(SLOTS).map(k => [k, SLOTS[k][o.p1[k]].id])),
  p2: Object.fromEntries(Object.keys(SLOTS).map(k => [k, SLOTS[k][o.p2[k]].id])), big: BIG_SLOT[o.big].id, dadExtra: DAD_EXTRAS[o.dadExtra].id });
export function outfitsFromIds(v) {
  const out = cloneSkins(DEFAULT_SKINS), at = (list, id, d) => { const i = list.findIndex(q => q.id === id); return i >= 0 ? i : d; };
  if (!v || typeof v !== "object") return out;
  for (const pk of ["p1", "p2"]) if (v[pk] && typeof v[pk] === "object") for (const k of Object.keys(SLOTS)) out[pk][k] = at(SLOTS[k], v[pk][k], out[pk][k]);
  out.big = at(BIG_SLOT, v.big, out.big);
  out.dadExtra = at(DAD_EXTRAS, v.dadExtra, out.dadExtra);
  return out;
}
export let skinSel = cloneSkins(DEFAULT_SKINS);   // из сохранения — loadSave (save.js)
export let skinKeep = cloneSkins(skinSel);
// SPEC-025: the whole save is written by the save module (save.js reads skinKeep, stored by id)
const saveSkins = () => writeOutfits();
// гардероб (SPEC-009): купленное — в progress.owned по id; ключ списка для слота; бесплатное (price 0, причёски) — всегда своё
const OWN_KEY = { hat: "hats", jacket: "jackets", pants: "pants", big: "big", extra: "extra", dadExtra: "dadExtra" };
/** the items of every slot of the wardrobe (the kids' four and the accessory, the Big One's look and his accessory) */
export const LISTS = { ...SLOTS, big: BIG_SKINS, dadExtra: DAD_EXTRAS };
const itemOf = (slot, idx) => LISTS[slot][idx];
export const LOOK_SLOTS = ["hat", "jacket", "pants"];   // платные слоты маленьких (причёски бесплатные)
export const ownsItem = (slot, idx) => {
  const it = itemOf(slot, idx);
  return isFree(it) || progress.owned[OWN_KEY[slot]].includes(it.id);   // SPEC-078: an accessory is earned (owned.extra), never bought
};
let tryingOn = false;  // на экране нарядов примерено некупленное (skinSel ≠ skinKeep)
// SPEC-078: an accessory worn that is not earned is a try-on too (lockedItems is what the Buy button sells, and an accessory is never sold: it is not in it)
const wornUnearned = () => ["p1", "p2"].some(k => !ownsItem("extra", skinSel[k].extra)) || !ownsItem("dadExtra", skinSel.dadExtra);
const updateTryOn = () => { tryingOn = ["p1", "p2", "big"].some(k => lockedItems(k).length > 0) || wornUnearned(); };
// SPEC-025 AC 7d: arming or disarming «Купить» makes it another button — the screen changed (setBuyArmed)
function setBuyArmed(v) { if (v !== buyArmed) { buyArmed = v; screenChanged(); } }
export let buyArmed = null;   // колонка («p1» | «p2» | «big»), где кнопку «Купить» уже нажали раз: второе нажатие покупает
// примеренные некупленные вещи колонки: [{ slot, idx, id, price }]
export function lockedItems(key) {
  const pick = (slot, idx) => { const it = itemOf(slot, idx); return { slot, idx, id: it.id, price: it.price }; };
  if (key === "big") return ownsItem("big", skinSel.big) ? [] : [pick("big", skinSel.big)];
  return LOOK_SLOTS.filter(sl => !ownsItem(sl, skinSel[key][sl])).map(sl => pick(sl, skinSel[key][sl]));
}
export const lockedPrice = key => lockedItems(key).reduce((a, it) => a + it.price, 0);
export function cycleOutfit(pk, slot, d) {
  const n = SLOTS[slot].length;
  skinSel[pk][slot] = (skinSel[pk][slot] + d + n) % n;
  if (ownsItem(slot, skinSel[pk][slot])) skinKeep[pk][slot] = skinSel[pk][slot];   // своё — сразу запоминается; чужое — только примерка
  setBuyArmed(null); updateTryOn(); saveSkins(); ports.redress();
}
// случайный вид — только из своего (SPEC-078: и аксессуар — из заработанных и «ничего»; у папы кубик меняет только аксессуар, образ он выбирает сам)
export function randomOutfit(pk) {
  const big = pk === "big", sel = big ? skinSel : skinSel[pk], keep = big ? skinKeep : skinKeep[pk];
  for (const k of big ? ["dadExtra"] : Object.keys(SLOTS)) {
    const mine = LISTS[k].map((_, i) => i).filter(i => ownsItem(k, i));
    sel[k] = keep[k] = mine[Math.floor(vrand() * mine.length)];
  }
  setBuyArmed(null); updateTryOn(); saveSkins(); ports.redress();
}
// SPEC-078: Dad's accessory, the same listing and try-on (an accessory is never bought: a locked one is only tried on)
export function cycleDadExtra(d) {
  skinSel.dadExtra = (skinSel.dadExtra + d + DAD_EXTRAS.length) % DAD_EXTRAS.length;
  if (ownsItem("dadExtra", skinSel.dadExtra)) skinKeep.dadExtra = skinSel.dadExtra;
  setBuyArmed(null); updateTryOn(); saveSkins(); ports.redress();
}
// SPEC-078 "Try it on": the accessory `idx` of `slot` ("extra": player 1's, "dadExtra": Dad's) worn now — an earned one is the look that is kept
export function wearExtra(slot, idx) {
  if (slot === "dadExtra") skinSel.dadExtra = idx; else skinSel.p1.extra = idx;
  if (ownsItem(slot, idx)) { if (slot === "dadExtra") skinKeep.dadExtra = idx; else skinKeep.p1.extra = idx; }
  setBuyArmed(null); updateTryOn(); saveSkins(); ports.redress();
}
export function cycleBig(d) {
  skinSel.big = (skinSel.big + d + BIG_SKINS.length) % BIG_SKINS.length;
  if (ownsItem("big", skinSel.big)) skinKeep.big = skinSel.big;
  setBuyArmed(null); updateTryOn(); saveSkins(); ports.redress();
}
// кнопка «Купить N» колонки: не хватает монеток — звук «нет»; первое нажатие только спрашивает, второе покупает всё примеренное
export function buyLook(key) {
  const items = lockedItems(key), total = lockedPrice(key);
  if (!items.length) return;
  if (progress.coins < total) { setBuyArmed(null); playSound("nope"); return; }
  if (buyArmed !== key) { setBuyArmed(key); return; }
  setBuyArmed(null);
  for (const it of items) if (spendCoins(it.slot + ":" + it.id, it.price)) progress.owned[OWN_KEY[it.slot]].push(it.id);
  for (const it of items) if (ownsItem(it.slot, it.idx)) { if (key === "big") skinKeep.big = it.idx; else skinKeep[key][it.slot] = it.idx; }
  updateTryOn(); saveProgress(); saveSkins(); playSound("buy");
}
// конец примерки (ушли с экрана нарядов, началась игра): снова последний свой вид. true — что-то поменялось
export function endTryOn() {
  setBuyArmed(null);
  if (!tryingOn) return false;
  skinSel = cloneSkins(skinKeep); tryingOn = false;
  return true;
}
// некупленное (после сброса прогресса) → стартовый вид этого слота; SPEC-078: и аксессуар, которого нет → ничего
export function fitOutfitsToOwned() {
  for (const pk of ["p1", "p2"]) for (const sl of [...LOOK_SLOTS, "extra"]) if (!ownsItem(sl, skinKeep[pk][sl])) skinKeep[pk][sl] = DEFAULT_SKINS[pk][sl];
  for (const sl of ["big", "dadExtra"]) if (!ownsItem(sl, skinKeep[sl])) skinKeep[sl] = DEFAULT_SKINS[sl];
  skinSel = cloneSkins(skinKeep); setBuyArmed(null); tryingOn = false; saveSkins();
}
// для тестов: стартовые виды, ничего не примерено
export function resetOutfits() { skinSel = cloneSkins(DEFAULT_SKINS); skinKeep = cloneSkins(DEFAULT_SKINS); setBuyArmed(null); tryingOn = false; saveSkins(); ports.redress(); }

export const botOutfit = i => ({ hair: (i * 3 + G.level) % HAIRS.length, hat: (i * 5 + G.level * 2 + 1) % HATS.length, jacket: (i * 3 + 2 + G.level) % JACKETS.length, pants: (i * 2 + G.level) % PANTS.length });
// SPEC-009: надетое в bebebe-outfits становится своим — только для сохранений без owned (до SPEC-009 всё было бесплатно), один раз
export function adoptWorn() {
  let changed = false;
  const own = (slot, idx) => { if (!ownsItem(slot, idx)) { progress.owned[OWN_KEY[slot]].push(itemOf(slot, idx).id); changed = true; } };
  for (const pk of ["p1", "p2"]) for (const sl of LOOK_SLOTS) own(sl, skinSel[pk][sl]);
  own("big", skinSel.big);
  if (changed) saveProgress();
}

// setters (SPEC-011 AC 5: other modules change this module's state only through them)
export function setSkinSel(v) { skinSel = v; }
export function setSkinKeep(v) { skinKeep = v; }
