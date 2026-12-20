// SPEC-011 AC 2b: the progress rules — the save shape (fresh, clean, load), which worlds are open, the reward of a level.
// SPEC-039: stateless — every function takes the progress it works on (economy.js owns the live one and imports this module, not the
// other way round; no active game here either). Core module.
import { BONUS_WORLDS, CFG, GLOVES, MAIN_WORLDS, REWARD, UPGRADES, WORLDS, findById, levelsPerWorld, secretById, upgTop, worldDifficulty, worldFindList } from "./config.js";
import { actionPay } from "./contest.js";
import { clamp } from "./util.js";
import { BIG_SKINS, EXTRA_SLOTS, HATS, JACKETS, PANTS, isFree } from "./wardrobe.js";
import { SEEN_IDS, TUTORIAL_STOPS } from "../story.js";

// ---------- Прогресс: миры (открытые уровни, звёзды), монетки, рукавицы (хранится в этом браузере) ----------
// SPEC-006: progress.worlds = { [мир из WORLDS]: { unlocked, stars: { [n]: 1..3 } } }, lastWorld — мир в меню
// (SPEC-016: шесть миров; в старом сохранении нет field/city — они приходят новыми)
// SPEC-009: won = { [n]: true } — уровни, уже выигранные хоть раз (первая победа платит всю основу, повтор — половину)
function freshWorld() { return { unlocked: 1, stars: {}, won: {} }; }
// SPEC-022: seen = { [заставка из SCENE_IDS]: true, если уже показана } — все ключи всегда есть (SPEC-029: + tutorial)
// SPEC-025 AC 9: the save schema's progress part (JSDoc for `npm run typecheck`; the checks themselves: loadProgress,
// badProgressFields). Unknown fields, worlds and ids are kept (SPEC-025 AC 3), so every object is open.
/**
 * @typedef {{ unlocked: number, stars: Record<string, number>, won: Record<string, boolean>, [field: string]: any }} WorldProgress
 * @typedef {{ worlds: Record<string, WorldProgress>, lastWorld: string, coins: number,
 *   inv: { mittens: number, mega: number, kisses: number, rescues: number, [item: string]: number },
 *   equip: string[], owned: Record<string, any>, upgrades: Record<string, any>, seen: Record<string, boolean | string>, [field: string]: any }} Progress
 */
/** @returns {Progress} */
export function freshProgress() {
  return { worlds: Object.fromEntries(WORLDS.map(w => [w, freshWorld()])), lastWorld: WORLDS[0],
    coins: 0, inv: { mittens: 0, mega: 0, kisses: 0, rescues: 0 }, equip: ["none", "none"], owned: cleanOwned(null),
    upgrades: cleanUpgrades(null), seen: cleanSeen(null), finds: {}, secrets: {} };
}
// SPEC-022: показанные заставки из сохранения: только true у известных заставок; нет, испорчено или чужой ключ → не показана
function cleanSeen(v) {
  const ok = !!v && typeof v === "object" && !Array.isArray(v);
  const out = Object.fromEntries(SEEN_IDS.filter(id => id !== "tutorialPending").map(id => [id, ok && v[id] === true]));
  // SPEC-049: tutorialPending is the step the first-launch tutorial stopped at (a string of TUTORIAL_STOPS) — present only while there is one (every other id is always true or false)
  if (ok && typeof v.tutorialPending === "string" && TUTORIAL_STOPS.includes(v.tutorialPending)) out.tutorialPending = v.tutorialPending;
  // SPEC-076: seen.albumAt — when the album was last opened (a date text; absent until it is): the dot on the Character button shows while a find is newer
  // SPEC-078: seen.wardrobeAt — when the wardrobe was last opened, the same way: the dot shows while an accessory was earned later
  for (const k of ["albumAt", "wardrobeAt"]) if (ok && isDate(v[k]) && !tooLate(v[k])) out[k] = v[k];
  return out;
}
// SPEC-009: уровни улучшений { fastFeet, longItems, quickHelp } — целые 0…последний; нет или испорчено → 0
function cleanUpgrades(v) {
  const out = {};
  for (const k of Object.keys(UPGRADES)) {
    const n = Math.floor(Number(v && typeof v === "object" ? v[k] : 0));
    out[k] = Number.isFinite(n) ? clamp(n, 0, upgTop(k)) : 0;
  }
  return out;
}
// the lists of items a save owns: bought ones (SPEC-009) and earned ones (SPEC-078: extra, dadExtra) — the save module holds the ids of a newer build per list
export const OWNED_LISTS = Object.freeze({ hats: HATS, jackets: JACKETS, pants: PANTS, big: BIG_SKINS, ...EXTRA_SLOTS });
// SPEC-009: купленные наряды { hats, jackets, pants, big: [id] } (SPEC-078: + extra, dadExtra — заработанные) — только id не бесплатных вещей своего списка, без повторов; испорченное → пусто
function cleanOwned(v) {
  const out = Object.fromEntries(Object.keys(OWNED_LISTS).map(k => [k, []]));
  if (!v || typeof v !== "object") return out;
  for (const [k, list] of Object.entries(OWNED_LISTS)) if (Array.isArray(v[k])) for (const id of v[k]) {
    const it = list.find(q => q.id === id);
    if (it && !isFree(it) && !out[k].includes(id)) out[k].push(id);
  }
  return out;
}
// один мир из сохранения: испорченное → по умолчанию, уровни за пределами мира отбрасываются
function cleanWorld(v) {
  const max = levelsPerWorld(), out = freshWorld();
  if (!v || typeof v !== "object") return out;
  const u = Math.floor(Number(v.unlocked));
  if (Number.isFinite(u)) out.unlocked = clamp(u, 1, max);
  if (v.stars && typeof v.stars === "object") for (const [k, x] of Object.entries(v.stars)) {
    const n = Number(k), st = Math.floor(Number(x));
    if (Number.isInteger(n) && n >= 1 && n <= max && st > 0) out.stars[n] = Math.min(CFG.STARS_PER_LEVEL, st);
  }
  // won: только true для уровней 1…max; старые сохранения без won — уровень со звёздами считается выигранным
  if (v.won && typeof v.won === "object" && !Array.isArray(v.won)) for (const [k, x] of Object.entries(v.won)) {
    const n = Number(k);
    if (Number.isInteger(n) && n >= 1 && n <= max && x === true) out.won[n] = true;
  }
  for (const n of Object.keys(out.stars)) out.won[n] = true;
  return out;
}
// Сохранение → прогресс. Старое (до SPEC-006: unlocked и stars без миров) переезжает в Парк; если есть и worlds,
// и старые поля (старая вкладка дописала их), они сливаются с Парком: больший unlocked, лучшие звёзды уровня.
// Поля unlocked/stars из объекта убираются. Никогда не бросает.
// монетки из сохранения: целое 0…CFG.SAVE_MAX_COINS (испорченное → 0, дробное → вниз, больше — обрезается); правильное число не меняется
const wholeCoins = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(CFG.SAVE_MAX_COINS, Math.floor(n)) : 0; };
// SPEC-025 AC 3d: заряды запаса — целые 0…CFG.SAVE_MAX_CHARGES (испорченное → 0)
const wholeCharges = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(CFG.SAVE_MAX_CHARGES, Math.floor(n)) : 0; };
const INV_KEYS = Object.freeze(["mittens", "mega", "kisses", "rescues"]);
// SPEC-025 AC 3d: надетые рукавицы — два значения из none / id рукавиц; не список → обе none, чужое значение → none
const EQUIP_IDS = () => ["none", ...Object.keys(GLOVES)];
function cleanEquip(v) {
  if (!Array.isArray(v)) return ["none", "none"];
  return [0, 1].map(i => (EQUIP_IDS().includes(v[i]) ? v[i] : "none"));
}
const plainObj = v => !!v && typeof v === "object" && !Array.isArray(v);
// SPEC-076: found stickers { id: date } from the save: only the ids of CFG.FINDS.list with a date text; a broken field or entry → nothing found there (the ids a newer version knows are held by save.js).
// A find dated later than now + a day (a clock set ahead and put right, a code from a device whose clock is behind) is KEPT with its date clamped to now: a sticker is never lost to a date (hard rule 7).
// The album date is not kept when it is that far ahead: it only brings the red dot back
const isDate = d => typeof d === "string" && Number.isFinite(Date.parse(d));
const tooLate = d => Date.parse(d) > Date.now() + CFG.FINDS.dateSlackDays * 864e5;
// the dated ids of a save (finds, SPEC-077 secrets): the ones `known` names, with a real date (one too far ahead becomes now), stored as ISO text (SPEC-087)
const cleanDated = (v, known) => (plainObj(v) ? Object.fromEntries(Object.entries(v).filter(([id, d]) => isDate(d) && !!known(id)).map(([id, d]) => [id, new Date(tooLate(d) ? Date.now() : Date.parse(d)).toISOString()])) : {});
const cleanFinds = v => cleanDated(v, findById), cleanSecrets = v => cleanDated(v, secretById);
const wholeIn = (v, max) => Number.isInteger(v) && v >= 0 && v <= max;
// SPEC-025 AC 3 / 3d: known fields of a stored progress that fail this version's schema (type and range) → their names. loadProgress
// defaults them; the save module writes them back unchanged in a save from a newer version (its own shape of that field)
export function badProgressFields(pv) {
  if (!plainObj(pv)) return [];
  const bad = [], has = k => Object.hasOwn(pv, k);
  if (has("worlds") && !plainObj(pv.worlds)) bad.push("worlds");
  if (has("lastWorld") && typeof pv.lastWorld !== "string") bad.push("lastWorld");
  if (has("coins") && !wholeIn(pv.coins, CFG.SAVE_MAX_COINS)) bad.push("coins");
  if (has("inv") && (!plainObj(pv.inv) || INV_KEYS.some(k => Object.hasOwn(pv.inv, k) && !wholeIn(pv.inv[k], CFG.SAVE_MAX_CHARGES)))) bad.push("inv");
  if (has("equip") && !(Array.isArray(pv.equip) && pv.equip.length === 2 && pv.equip.every(q => EQUIP_IDS().includes(q)))) bad.push("equip");
  if (has("owned") && (!plainObj(pv.owned) || Object.keys(OWNED_LISTS).some(k => Object.hasOwn(pv.owned, k) && !Array.isArray(pv.owned[k])))) bad.push("owned");
  for (const k of ["upgrades", "seen", "finds", "secrets"]) if (has(k) && !plainObj(pv[k])) bad.push(k);   // SPEC-076: + finds, SPEC-077: + secrets
  return bad;
}
export const hasFlatProgress = pv => !!pv && typeof pv === "object" && ("unlocked" in pv || "stars" in pv);
/** @param {any} pv @returns {Progress} */
export function loadProgress(pv) {
  const p = freshProgress();
  if (!pv || typeof pv !== "object" || Array.isArray(pv)) return p;   // SPEC-025 AC 3d: the root must be a plain object
  const { unlocked, stars, worlds, lastWorld, ...rest } = pv;
  const src = worlds && typeof worlds === "object" ? worlds : {};
  const out = { ...p, ...rest, worlds: {}, lastWorld: WORLDS.includes(lastWorld) ? lastWorld : WORLDS[0],
    inv: { ...p.inv, ...(pv.inv && typeof pv.inv === "object" ? pv.inv : {}) }, equip: cleanEquip(pv.equip), owned: cleanOwned(pv.owned), upgrades: cleanUpgrades(pv.upgrades), coins: wholeCoins(pv.coins), seen: cleanSeen(pv.seen), finds: cleanFinds(pv.finds), secrets: cleanSecrets(pv.secrets) };
  for (const w of WORLDS) out.worlds[w] = cleanWorld(src[w]);
  grantRewards(out);   // SPEC-078 AC 4: recomputed on every load, whatever way the save came (a code, a copy, a merge)
  if (hasFlatProgress(pv)) {
    const old = cleanWorld({ unlocked, stars }), park = out.worlds[WORLDS[0]];
    park.unlocked = Math.max(park.unlocked, old.unlocked);
    for (const [n, st] of Object.entries(old.stars)) park.stars[n] = Math.max(park.stars[n] || 0, st);
    for (const n of Object.keys(old.won)) park.won[n] = true;
  }
  // старые сохранения без поцелуев и спасалок (или испорченные) → 0; SPEC-025 AC 3d: каждый заряд — целый 0…SAVE_MAX_CHARGES
  for (const key of INV_KEYS) out.inv[key] = wholeCharges(out.inv[key]);
  if (!rulesOpen(out.lastWorld, out)) out.lastWorld = WORLDS[0];   // SPEC-016/030: закрытый мир → меню открывается на Парке
  return out;
}
// мир пройден: выиграны все его уровни (20-й, босс, открывается последним — значит, «20-й выигран»); p — прогресс (SPEC-039: всегда явный — модуль без состояния; текущий — progress из economy.js)
// (сохранение может быть неполным — нет мира или полей: значит, не выиграно и прогресса нет)
// SPEC-077: how many of the secrets the progress p has (SPEC-078 grants its rewards from this count)
export const secretsCount = p => CFG.SECRETS.list.filter(q => p?.secrets?.[q.id]).length;
// SPEC-078 (SPEC-077 review): the album page of a world is full — the progress has every sticker of the world (the one definition: the album's stamp and the reward come from it)
export function pageFull(p, world) {
  const list = worldFindList(world);
  return list.length > 0 && list.every(f => p?.finds?.[f.id]);
}
// SPEC-083: the secrets of the Book that count for a device with this entitlement — those of no world and of worlds it may play (all of them with FULL)
const openSecrets = entitlement => CFG.SECRETS.list.filter(q => !shutByPurchase(q.world, entitlement));
// SPEC-078: when the progress p earned the reward `from` of an accessory ("page:<world>" | "secrets:<n>" | "free"): the date (ms) of the find that filled the page, or of the n-th secret (SPEC-083: of those that count for this
// entitlement); null — not earned
function earnedAt(p, from, entitlement = FULL) {
  const [kind, what] = from.split(":"), ms = d => Date.parse(String(d));
  if (kind === "page") return pageFull(p, what) ? Math.max(...worldFindList(what).map(f => ms(p.finds[f.id]))) : null;
  if (kind !== "secrets") return null;
  const dates = openSecrets(entitlement).filter(q => p?.secrets?.[q.id]).map(q => ms(p.secrets[q.id])).sort((a, b) => a - b);
  return dates[Number(what) - 1] ?? null;
}
/** SPEC-078: the progress p has earned the reward `from` of an accessory (from its finds or secrets) */
export const rewardEarned = (p, from) => earnedAt(p, from) !== null;
/** SPEC-078: the accessories the progress p has earned, worked out from its finds and secrets (never from an event): { extra: [id], dadExtra: [id] } */
export const rewardsOwed = p => Object.fromEntries(Object.entries(EXTRA_SLOTS).map(([slot, list]) => [slot, list.filter(q => rewardEarned(p, q.from)).map(q => q.id)]));
/** SPEC-083 (Andrei, 2026-12-03): the accessory reward `from` can be worn on a device with this entitlement — earned, and from worlds the purchase leaves open: a page of a world the Full game opens or a count of secrets
 * (only those of worlds this device may play count) are not. With FULL it is rewardEarned. The save keeps what was earned (grantRewards): buying the Full game opens it with no new find */
export function rewardUsable(p, from, entitlement = FULL) {
  const [kind, what] = from.split(":");
  if (kind === "page") return rewardEarned(p, from) && !shutByPurchase(what, entitlement);
  return kind !== "secrets" || earnedAt(p, from, entitlement) !== null;
}
/** SPEC-083: the Full game opens the reward `from` whatever the progress is: a page of a world it opens, or a count of secrets above those of the worlds this device may play (the 🎁 of the wardrobe and the album) */
export function rewardGift(from, entitlement = FULL) {
  const [kind, what] = from.split(":");
  if (kind === "page") return shutByPurchase(what, entitlement);
  return kind === "secrets" && Number(what) > openSecrets(entitlement).length;
}
/** SPEC-078 AC 5: when the newest accessory the progress p has earned was earned (ms; 0 when none) — the red dot shows while it is later than seen.wardrobeAt; SPEC-083: only the accessories this entitlement can wear count */
export const newestReward = (p, entitlement = FULL) => {
  const worn = Object.values(EXTRA_SLOTS).flat().filter(q => rewardUsable(p, q.from, entitlement));
  return Math.max(0, ...worn.map(q => earnedAt(p, q.from, entitlement)).filter(t => t !== null));
};
/** SPEC-078 AC 4: puts the earned accessories missing from p.owned into it (never takes one away) */
export function grantRewards(p) {
  for (const [slot, ids] of Object.entries(rewardsOwed(p))) for (const id of ids) if (!p.owned[slot].includes(id)) p.owned[slot].push(id);
}
export const worldComplete = (w, p) => { const won = p?.worlds?.[w]?.won ?? {}; for (let n = 1; n <= levelsPerWorld(); n++) if (won[n] !== true) return false; return true; };
// SPEC-016: бонусные миры открываются, когда пройдены все главные миры
// SPEC-045: progress only — it knows nothing of the purchase (a free device that finishes the main worlds still gets reward.bonusUnlocked; the bonus worlds then show the gift).
// SPEC-046 will revisit what the bonus announcement says on a free device
export const bonusUnlocked = p => MAIN_WORLDS.every(w => worldComplete(w, p));
// в мире есть прогресс: открыт дальше 1-го уровня или есть победа/звёзды
const worldHasProgress = (w, p) => { const v = p?.worlds?.[w]; return !!v && (v.unlocked > 1 || Object.keys(v.won ?? {}).length > 0 || Object.keys(v.stars ?? {}).length > 0); };
// SPEC-030 (решение Андрея): единственное место, где решается «мир открыт». Главные — по порядку: Парк сразу («start»), следующий —
// когда пройден предыдущий («previous»); бонусные — когда пройдены все главные («bonus»); мир, где уже есть прогресс, открыт всегда
// («played»: старые сохранения времён «все миры открыты» ничего не теряют); иначе «locked» и needs — что пройти: главный мир перед
// ним или null (бонусный — все главные; неизвестный мир). Сюда же — другая причина (и что для неё нужно), если появится
// SPEC-045 (Andrei's model: the Park is free, one purchase opens the rest): the entitlement — "full" | "free" — is what the caller says the device (or, on a
// server, the room's HOST) has; "free" closes every world outside CFG.MONETIZATION.freeWorlds with the reason "purchase", even when the progress would open
// it (the progress keeps counting: buying opens what was earned); `needs` is still what the progress asks for (null when the progress would open it).
// FULL is the default (nothing is bought-only), so a caller that must enforce MUST pass the entitlement itself: the client through entitlement.js
// (worldOpenNow / isOpenNow), the SPEC-013 server with the host's entitlement (a joiner's never enters the check). rulesOpen is the progress-only question.
export const FULL = "full", FREE = "free";
function progressOpen(world, p) {
  const i = MAIN_WORLDS.indexOf(world);
  if (i === 0) return { open: true, reason: "start" };
  if (i > 0 && worldComplete(MAIN_WORLDS[i - 1], p)) return { open: true, reason: "previous" };
  if (BONUS_WORLDS.includes(world) && bonusUnlocked(p)) return { open: true, reason: "bonus" };
  if (WORLDS.includes(world) && worldHasProgress(world, p)) return { open: true, reason: "played" };
  return { open: false, reason: "locked", needs: i > 0 ? MAIN_WORLDS[i - 1] : null };
}
// a world (or none: null) the purchase keeps shut for this entitlement — the one test worldOpen and the accessories' rewards (SPEC-083) share
const shutByPurchase = (world, entitlement) => entitlement !== FULL && WORLDS.includes(world) && !CFG.MONETIZATION.freeWorlds.includes(world);
export function worldOpen(world, p, entitlement = FULL) {
  if (shutByPurchase(world, entitlement)) {
    const by = progressOpen(world, p);
    return { open: false, reason: "purchase", needs: by.open ? null : by.needs };
  }
  return progressOpen(world, p);
}
export const isOpen = (w, p, entitlement = FULL) => worldOpen(w, p, entitlement).open;
export const rulesOpen = (w, p) => progressOpen(w, p).open;   // the progress rules alone (the save's lastWorld, a stored world): never the purchase
// SPEC-045: what the Full game is for a given record. `record` = the stored { value, source, at } (or anything: junk is "free"), `cfg` = CFG.MONETIZATION.
// enforce off (the web beta) → FULL for everyone; else only a stored "full" record from the store counts (and from "test" only while cfg.debugParam is on:
// a build that enforces turns the debug door off). Stateless, so the SPEC-013 server can use it
export function effectiveEntitlement(record, cfg = CFG.MONETIZATION) {
  if (!cfg.enforce) return FULL;
  const sources = cfg.debugParam ? ["store", "test"] : ["store"];
  return record && typeof record === "object" && record.value === FULL && sources.includes(record.source) ? FULL : FREE;
}
// hosting an online room needs the Full game when enforced; joining never asks (the SPEC-013 server passes the HOST's entitlement)
export const canHost = (entitlement, cfg = CFG.MONETIZATION) => !cfg.enforce || entitlement === FULL;
// SPEC-009: основа награды уровня n мира (SPEC-016: по индексу сложности мира, 0–4)
const rewardBase = (world, n) => REWARD.BASE + REWARD.PER_LEVEL * n + REWARD.PER_WORLD * worldDifficulty(world);
// SPEC-026: строка победы × REWARD.WIN_SCALE и округление (toFixed убирает хвост дробей: 45 × 0,7 = 31,4999… → 31,5 → 32)
const winScale = v => Math.round(Number((v * REWARD.WIN_SCALE).toFixed(6)));
// время третьей звезды уровня n мира (сек); его же берёт отчёт баланса (scripts/balance.js)
export const fastTarget = (world, n) => CFG.FAST_TIME(n) + worldDifficulty(world) * CFG.FAST_PER_WORLD;
// Награда (SPEC-009). Строки по порядку экрана победы: первая победа / повтор, новые звёзды, бонусные звёздочки, обнимашки, отдых.
// SPEC-012 AC 6: чистая — computeReward(p, result): прогресс p (не меняется) и итог уровня (levelResult в rules.js) →
// { reward — награда (клиент хранит её как lastReward), lines — строки в книгу (addCoins по порядку; кроме звёздочек — они уже в
// копилке с подбора; нулевых нет), world — что победа меняет в мире { name, n, stars, unlocked } (или null) }. Клиент применяет
// её (payout.js payLevel). Числа те же, что раньше у payReward
export function computeReward(p, result, entitlement = FULL) {   // SPEC-045: entitlement — what worldOpened counts as open (a purchase-locked world is not "opened" by a win)
  const st = result.stats, starCoins = st.starCoins;        // монетки за звёздочки уже в копилке (начислены при подборе)
  const partsOf = list => list.filter(([, a]) => a !== 0).map(([reason, amount]) => ({ reason, amount }));
  const { hugs, rescues, lastHug, badges } = actionPay({ hugs: st.playerHugs, rescues: st.playerRescues, lastHugs: st.lastHugs, badges: st.badges }), rain = st.rainCoins ?? 0;   // SPEC-109: the kids' coins for actions; SPEC-051: the coins the players collected in the boss rain (already worth CFG.RAIN.VALUE each)
  if (!result.win) {
    const lines = partsOf([["hugs", hugs], ["rescues", rescues]]);   // a level left early pays the hugs and the rescues, no last hug (that is a win) and no badge
    return { reward: { win: false, coins: hugs + rescues + starCoins, starCoins, parts: partsOf([["hugs", hugs], ["rescues", rescues], ["star", starCoins]]) }, lines, world: null };
  }
  const q = structuredClone(p), w = result.world, n = result.n, wp = q.worlds[w];
  const nobodyOut = result.nobodyOut, target = fastTarget(w, n), fast = result.fast;
  const stars = 1 + (nobodyOut ? 1 : 0) + (fast ? 1 : 0);
  const first = !wp.won[n], base = rewardBase(w, n);
  const min = first ? REWARD.FIRST_MIN : REWARD.REPLAY_MIN;
  const line = Math.max(winScale(first ? base : Math.floor(base / 2)), min);   // повтор — половина основы; SPEC-026: × WIN_SCALE
  const restCut = Math.min(st.rests * CFG.COINS_PER_REST, line - min);   // отдых срезается до пола: строки всегда сходятся с итогом
  const prevStars = wp.stars[n] || 0, newStars = Math.max(0, stars - prevStars), bonusBefore = bonusUnlocked(q), openBefore = MAIN_WORLDS.filter(x => isOpen(x, q, entitlement));
  const parts = partsOf([[first ? "firstWin" : "replay", line], ["newStars", winScale(newStars * REWARD.NEW_STAR)], ["star", starCoins], ["hugs", hugs], ["rescues", rescues], ["lastHug", lastHug], ["badges", badges], ["rain", rain], ["rests", -restCut]]);   // SPEC-051: rain — not scaled by WIN_SCALE, not cut by rests, never part of the online friends' share (online-reward.js LEVEL_REASONS)
  wp.stars[n] = Math.max(prevStars, stars);
  wp.won[n] = true;
  wp.unlocked = Math.max(wp.unlocked, Math.min(levelsPerWorld(), n + 1));   // только в этом мире
  q.lastWorld = w;
  const reward = { win: true, coins: parts.reduce((s2, x) => s2 + x.amount, 0), starCoins, stars, nobodyOut, fast, target, first, base, newStars,
    newBest: stars > prevStars, world: w, level: n, worldDone: n >= levelsPerWorld(), parts,
    bonusUnlocked: !bonusBefore && bonusUnlocked(q),   // SPEC-016: эта победа открыла бонусные миры — сказать один раз
    worldOpened: MAIN_WORLDS.find(x => !openBefore.includes(x) && isOpen(x, q, entitlement)) ?? null,   // SPEC-030: эта победа открыла следующий главный мир
    contest: result.contest };   // SPEC-109: the win screen's contest block
  return { reward, lines: parts.filter(x => x.reason !== "star"), world: { name: w, n, stars: wp.stars[n], unlocked: wp.unlocked } };
}

// SPEC-046: the world change a win brings (computeReward's `world`: { name, n, stars, unlocked }) applied to a progress, never lowering what is there — the one copy for the client's save
// (payout.js applyWorldGain) and the Room's map of the host (online-reward.js mapAfterGain). → true when the win unlocked a level that was not open before
export function applyGain(p, w) {
  const wp = p.worlds[w.name], more = w.unlocked > wp.unlocked;
  wp.stars[w.n] = Math.max(wp.stars[w.n] || 0, w.stars); wp.won[w.n] = true; wp.unlocked = Math.max(wp.unlocked, w.unlocked);
  return more;
}

// SPEC-013 (online rooms, the owner's level choice; SPEC-046's seam): the owner's progress as a compact MAP the Room can keep — per world { open, reason, unlocked, won (a bit mask
// of the won levels: bit n-1), stars (a digit per level, trailing zeros cut) } — and back. One copy of each, for the client that encodes it, the Room that decodes it and the picker
// that asks "may this level be played?" with the Room's own rule (levelOpenOnMap). Pure.
export function mapOfProgress(p, entitlement = FULL) {
  const worlds = {}, levels = levelsPerWorld();
  for (const w of WORLDS) {
    const o = worldOpen(w, p, entitlement), wp = p.worlds[w];
    let won = 0, stars = "";
    for (let n = 1; n <= levels; n++) { if (wp.won[n]) won |= 1 << (n - 1); stars += String(Math.max(0, Math.min(CFG.STARS_PER_LEVEL, wp.stars[n] || 0))); }
    worlds[w] = { open: o.open, reason: o.reason, unlocked: wp.unlocked, won, stars: stars.replace(/0+$/, "") };
  }
  return worlds;
}
// the map as the core's progress, so the core's own rules decide what is open — never the map's word alone
export function progressOfMap(map) {
  const p = freshProgress(), levels = levelsPerWorld();
  for (const w of WORLDS) {
    const m = map?.[w];
    if (!m) continue;
    const wp = p.worlds[w];
    wp.unlocked = m.unlocked;
    for (let n = 1; n <= levels; n++) {
      if (m.won & (1 << (n - 1))) wp.won[n] = true;
      const st = Number(m.stars[n - 1]);
      if (st > 0) { wp.stars[n] = st; wp.won[n] = true; }
    }
  }
  return p;
}
// may a room play level n of a world? The map must call the world open and the level unlocked, and the core must agree for the HOST's entitlement (a free host has only the free
// worlds when the Full game is enforced; a joiner's never enters). No map yet: a fresh progress (the Park, level 1)
export function levelOpenOnMap(map, world, n, entitlement = FULL) {
  if (!WORLDS.includes(world) || !Number.isInteger(n) || n < 1 || n > levelsPerWorld()) return false;
  const claim = map?.[world];
  if (claim && !claim.open) return false;
  if (n > (claim ? claim.unlocked : 1)) return false;
  return worldOpen(world, progressOfMap(map), entitlement).open;
}
