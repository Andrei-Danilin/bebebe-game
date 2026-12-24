// SPEC-011: the rules — push (and the wide push), hug, win, kisses, items, bonus stars, contacts, the rescue kit, downed,
// danger, resting. Core module.
import { CELL, CFG, COLS, GLOVES, levelsPerWorld, REWARD, ROWS, upgBonus, worldEase } from "./config.js";
import { contestOf } from "./contest.js";
import { angDiff, clamp, dist, normAng, rand, rng, turnToward } from "./util.js";
import { emit, eventsSince, logEcon, logEvent } from "./events.js";
import { cellCenter, cellIdx, exitSpot } from "./grid.js";
import { bigMood, bossPower } from "./mood.js";
import { resolveWalls, steerTo } from "./path.js";
import { fastTarget } from "./progress-rules.js";
import { isRainLevel, startRain } from "./rain.js";
import { trickKeepsDadOut, trickSpeedMul } from "./tricks/query.js";
import { canAct, inDanger, inSafe, los, seeSolidAt } from "./world.js";
import { dadDown, itemLife, touchWorldItem, worldItemKind } from "./worlditems.js";
import { emitPickup, hugContact, hugReady, hugSound, pickKey, pickupKind, touchesItem, touchesStar } from "./pickup.js";
import { bigCanPush } from "./vision.js";
import { dadMayPush, heartFloor, itemRule } from "./practice.js";
import { G } from "./active.js";

// прибавка улучшения k для этого маленького: его уровень (взят при создании; у ботов нет) × step
const playerBonus = (l, k) => (l.upg ? upgBonus(k, l.upg[k] || 0) : 0);
// скорость маленького-игрока: обычная × «быстрые ноги» × сапоги (CFG.PLAYER_SPEED не меняется — предел Большого от неё)
export const moveSpeed = l => CFG.PLAYER_SPEED * (1 + playerBonus(l, "fastFeet")) * (l.fx.boots > 0 ? CFG.BOOTS_MULT : 1) * trickSpeedMul(l);   // SPEC-042: × the wave
// SPEC-047: a sound event carries the slot of who made it ({ name, slot }: a Little One's slot, "big" for Dad); the client knows which slots are on this device and
// plays the others' sounds at AUDIO.OTHERS (so online play, where a friend's slot is not local, gets it too)
const BIG = "big";
// SPEC-047: every SFX_GROWL_EVERY-th push of a level (a wide push counts once) also growls
function countPush() { G.stats.pushes = (G.stats.pushes ?? 0) + 1; if (G.stats.pushes % CFG.SFX_GROWL_EVERY === 0) emit("sfx", { name: "growl", slot: BIG }); }
export const helps = (o, l) => o !== l && o.state === "ok" && dist(o, l) < o.r + l.r + 12;   // o стоит рядом с упавшим l и поднимает его
// SPEC-067 / SPEC-098: online (G.rewind) a kid sees Dad a little in the past, so a push or a chase reaches him only when it reaches the Dad he saw, and never while he was hugging that Dad's back.
// Dad as the kid saw him ({ x, y, dir }), or null: bots, a single game
const rewound = l => G.rewind?.(l) ?? null;
// does Dad's reach `range` hold on kid l? Online: against the Dad he saw. Offline: `present` < range (his distance to Dad measured before Dad stepped; 0 = the present geometry is already checked)
export const inReach = (l, range, present = 0) => { const rw = rewound(l); return rw ? dist(l, rw) < range && !hugContact(l, rw) : present < range; };
// SPEC-022: толчок того, кого Большой поймал: самый злой папа (Школа 20) толкает широко — всех рядом перед собой
export function pushHit(t) { if (bossPower(G.big.boss) === "wide") widePush(t); else push(t); }
// широкий толчок: все маленькие (ok, могут действовать, не неуязвимы, не невидимки, не в домике) ближе WIDE_PUSH_R клеток в угле
// WIDE_PUSH_ARC перед ним (и тот, кого поймал) — каждому обычный толчок (щит спасает своего хозяина), одно «ВЖУХ!», кольцо; стоит дольше
function widePush(t) {
  const reach = CFG.WIDE_PUSH_R * CELL, half = CFG.WIDE_PUSH_ARC * Math.PI / 360;
  const hit = G.littles.filter(l => l === t || (canAct(l) && l.invuln <= 0 && l.fx.cloak <= 0 && !inSafe(l)
    && dist(l, G.big) <= reach + l.r && angDiff(G.big.dir, Math.atan2(l.y - G.big.y, l.x - G.big.x)) <= half && inReach(l, reach + l.r)));
  for (const l of hit) push(l, true);
  const down = hit.filter(l => l.state === "down").length;
  if (!down) return;                                       // всех спас щит — как обычный толчок в щит (PUSH_STAND), без «ВЖУХ!»
  logEvent("widePush", { n: down });
  G.big.pushCd = CFG.WIDE_PUSH_STAND; G.big.noPush = pushRecover();   // стоит дольше; передышка (правило детей) — как после любого толчка
  emit("wave", { x: G.big.x, y: G.big.y, r: reach });
  emit("pop", { key: "whoosh", args: [], x: G.big.x + Math.cos(G.big.dir) * G.big.r * 2, y: G.big.y + Math.sin(G.big.dir) * G.big.r * 2 - G.big.r * 2, color: "#fde047", meaning: "whoosh" });
  emit("shake", { t: CFG.WIDE_PUSH_SHAKE });
  emit("sfx", { name: "wide_push", slot: BIG });
  countPush();
}
// SPEC-029: передышка папы после толчка; в тренировке он слабее — × TUTORIAL.pushCooldownMult; SPEC-108: в Парке дольше — × WORLD_EASE.recover
const pushRecover = () => CFG.PUSH_RECOVER * worldEase(G.world).recover * (G.tutorialGame ? CFG.TUTORIAL.pushCooldownMult : 1);
function push(t, wide = false) {
  const a = Math.atan2(t.y - G.big.y, t.x - G.big.x);
  for (const l of G.littles) if (l.state === "down" && helps(t, l)) l.rescue = 0;   // помощника толкнули — спасение сначала
  if (t.fx.shield > 0) {                   // щит спасает от одного толчка
    t.fx.shield = 0;
    logEvent("push", { who: t.id, blocked: true });
    t.kx = Math.cos(a) * 280; t.ky = Math.sin(a) * 280;
    G.big.pushCd = CFG.PUSH_STAND; G.big.noPush = pushRecover();
    emit("pop", { key: "blocked", args: [], x: t.x, y: t.y - 40, color: "#7dd3fc" });
    emit("burst", { kind: "star", x: t.x, y: t.y, n: 14, color: "#7dd3fc" });
    emit("sfx", { name: "shield", slot: t.slot });
    return;
  }
  t.state = "down"; t.fellAs = t.kind; t.downTimer = CFG.DOWN_TIME; t.rescue = 0; t.helped = false; t.path = []; t.dangerT = 0;
  logEvent("push", { who: t.id, blocked: false }); logEvent("down", { who: t.id, kind: t.kind });
  t.botWait = rand(CFG.BOT_RESCUE_DELAY[0], CFG.BOT_RESCUE_DELAY[1]);   // боты пойдут спасать чуть позже
  t.kx = Math.cos(a) * 360; t.ky = Math.sin(a) * 360;
  if (G.attackToken === t) G.attackToken = null;
  // первый раз за уровень упал игрок со спасалками — короткая подсказка «Нажми 🩹» (SPEC-007)
  if (t.kind === "player" && !G.kitHintDone && invOf(t).kits > 0) { G.kitHintDone = true; emit("hint", { kind: "kit", slot: t.slot }); }
  G.big.pushCd = CFG.PUSH_STAND;
  G.big.noPush = pushRecover();             // передышка: какое-то время никого не толкает (SPEC-029: в тренировке — дольше)
  emit("burst", { kind: "dust", x: t.x, y: t.y, n: 10, color: "#e5d3a1" });
  emit("sfx", { name: "fall", slot: t.slot });   // SPEC-047: the kid sits down a moment after the push (the client delays it: LOOK.AUDIO.DELAY.fall)
  if (wide) return;                         // SPEC-022: широкий толчок — одно «ВЖУХ!» на всех (widePush)
  emit("shake", { t: 0.25 });
  emit("pop", { key: "bang", args: [], x: t.x, y: t.y - 40, color: "#ffcc00", meaning: "bang" });
  emit("sfx", { name: "push", slot: BIG });
  countPush();
}
// SPEC-062: how many hearts kid l's hug takes (a glove with charges: 2–3) — the online client reads it for the sound of the hug it shows ahead of the Room
export const hugPower = l => { const gl = l.kind === "player" ? gloveOf(l.id) : null; return gl ? GLOVES[gl].power : 1; };
// SPEC-109 (решение детей): the coins a player's action earns pop over his head, one text per amount stacked upward, one coin sound; a bot earns none, a practice game pays and shows nothing
function coinPop(l, amounts) {
  if (l.kind !== "player" || G.tutorialGame) return;
  amounts.forEach((a, i) => emit("pop", { key: null, args: ["+" + a], x: l.x, y: l.y - 46 - i * 24, color: "#fde047" }));
  emit("sfx", { name: "coin", slot: l.slot });
}
const hugCoins = last => (last ? [REWARD.PER_HUG, REWARD.LAST_HUG] : [REWARD.PER_HUG]);   // the hug that takes the last heart earns the extra (a helper: `hug` is at its complexity limit)
const countPlayer = (l, fields) => { if (l.kind === "player") for (const f of fields) G.stats[f]++; };   // the counts that are a player's own (paid, and the rests that lose; a bot's count for the badges, from the log)
function hug(l, a) {
  let power = 1;
  G.big.blush = 0;                                         // обнимашка заканчивает смущение, дальше обычный шок
  const gl = l.kind === "player" ? gloveOf(l.id) : null;
  if (gl) { power = hugPower(l); if (perKid()) l.gloveCharges--; else G.stock.gloves[gl]--; logEcon("spent", { slot: l.slot, kind: "glove", glove: gl }); }   // рукавицы: сразу 2–3 сердечка
  const mood0 = bigMood();
  G.big.hp = Math.max(heartFloor(), G.big.hp - power); G.big.hugCd = CFG.HUG_STUN + 0.3; G.big.stun = CFG.HUG_STUN; G.big.stunFace = a; G.big.flash = 0.3;
  G.big.stunTurn = Math.abs(normAng(a - G.big.dir)) / CFG.HUG_STUN;   // медленно поворачивается, пока в шоке
  G.big.state = "chase"; G.big.lastSeen = { x: l.x, y: l.y };
  G.big.slip = 0; G.big.slideT = 0; G.big.watch = 0; G.big.cake = 0;   // SPEC-043: the hug ends whatever held him (slide, plane look, cupcake walk)
  if (bigMood() !== mood0) emit("mood", { level: bigMood() });
  l.hugCd = CFG.HUG_CD + CFG.HUG_ANIM; l.hugAnim = CFG.HUG_ANIM;   // запрыгивает на спину
  l.path = [];
  G.stats.hugs++;
  const last = G.big.hp <= 0;
  countPlayer(l, last ? ["playerHugs", "lastHugs"] : ["playerHugs"]);
  logEvent("hug", { power, who: l.id, kind: l.kind, last });
  emit("pop", { key: power > 1 ? "megaHug" : "hug", args: power > 1 ? [power] : [], x: G.big.x, y: G.big.y - 70, color: power > 1 ? "#facc15" : "#ff6fa8", meaning: power > 1 ? "mega" : "hug" });
  emit("burst", { kind: "heart", x: G.big.x, y: G.big.y - 30, n: 12 * power, color: "#ff4d8d" });
  if (power > 1) emit("shake", { t: 0.3 });
  emit("sfx", { name: hugSound(power), slot: l.slot, pk: pickKey("hug", l.id) });   // SPEC-062: the key lets the client that began this kid's hug ahead of the Room play the sound once
  coinPop(l, hugCoins(last));
  if (l.kind === "bot") {
    if (G.attackToken === l) G.attackToken = null;
    l.lurkT = rand(3, 6); l.fleeT = 1.3; l.fleeGoal = null;
  }
  if (G.big.hp <= 0) winSoon();   // победа — после последней обнимашки
}
function winSoon() { G.pendingWin = CFG.HUG_ANIM; G.big.stun = 99; G.phase = "hugEnd"; }
// the game is won (phase "won"): the result event (the client pays the reward and shows the win screen)
// the stock the game spends from — a practice game's own, else the game's (local play: the shared pool the client
// keeps equal to the saves); the glove of player pi (his slot's, while the stock has its charges; none in practice)
const gameInv = () => (G.tutorialGame ? G.tutorialInv : G.stock);
// SPEC-013: an online game spends per kid — his own kisses, kits and glove charges are fields of his Little One (the slot's gear); every other game has the one shared stock
const perKid = () => G.net.startsWith("online") && !G.tutorialGame;
export const invOf = l => (perKid() ? l : gameInv());
export const gloveOf = pi => { const l = G.littles[pi], g = l && l.glove; return !G.tutorialGame && g && g !== "none" && (perKid() ? l.gloveCharges : G.stock.gloves[g]) > 0 ? g : null; };
// what a level ended with — plain data for the client and computeReward (progress-rules.js). stats: the counts the
// reward reads; perSlot: per slot hugs, pushes, star coins, kisses / kits / glove charges used, rests. paid(slot): the slot is a
// kid's (the Room: a kid who is away too, though a bot plays for him) — his counts hold his own actions, a bot's slot the bot's
const playerSlot = slot => G.littles.some(l => l.slot === slot && l.kind === "player");
export function levelResult(win, paid = playerSlot) {
  const n = clamp(G.level, 1, levelsPerWorld()), s = G.stats, perSlot = perSlotCounts(paid);
  const contest = win ? contestOf(perSlot, paid) : null;   // SPEC-109: badges only on a win
  return { world: G.world, n, time: s.time, win, nobodyOut: s.rests === 0, fast: s.time <= fastTarget(G.world, n),
    stats: { hugs: s.hugs, playerHugs: s.playerHugs, playerRescues: s.playerRescues, lastHugs: s.lastHugs, badges: contest ? badgesOf(contest) : 0, rests: s.rests, starCoins: s.starCoins, rainCoins: s.rainCoins ?? 0 },
    perSlot, contest };
}
// the badges the paid kids hold (a bot's badge is shown, not paid)
const badgesOf = contest => contest.rows.reduce((n, r) => n + (r.paid ? r.badges.length : 0), 0);
// what each logged event adds to its slot's counts
const USED = Object.freeze({ kiss: "kissesUsed", kit: "kitsUsed", glove: "gloveChargesUsed" });
const COUNTS = Object.freeze({
  hug: (c, e) => { c.hugs++; if (e.last && e.kind === "player") c.lastHugs++; },
  rescued: c => { c.rescues++; },
  push: (c, e) => { if (!e.blocked) c.pushes++; },
  star: c => { c.starCoins += CFG.STAR_COINS; },
  rest: c => { c.rests++; },
  spent: (c, e) => { c[USED[e.kind]]++; } });
// the field of an event that says who acted, "player" or "bot"
const ACTOR = Object.freeze({ hug: "kind", rescued: "by" });
// the slot an event counts for: the one that spent, the helper who rescued (SPEC-109), else the kid it is about
function eventSlot(e) {
  if (e.type === "spent") return e.slot;
  return G.littles[e.type === "rescued" ? e.helper : e.who]?.slot;
}
function perSlotCounts(paid) {
  const out = {};
  for (const l of G.littles) {
    const c = out[l.slot] = { hugs: 0, pushes: 0, starCoins: 0, kissesUsed: 0, kitsUsed: 0, gloveChargesUsed: 0, rests: 0, rescues: 0, lastHugs: 0, rainCoins: (G.rain && G.rain.got[l.slot]) || 0 };   // SPEC-051: the rain's coins per slot are paid (the Room), so they come from the rain itself, not the ring log
    const kid = paid(l.slot), actor = kid ? "player" : "bot";
    for (const e of eventsSince(kid ? l.countFrom ?? 0 : 0)) {   // countFrom: the events logged before the slot's kid took it are not his
      if (eventSlot(e) === l.slot && (!ACTOR[e.type] || e[ACTOR[e.type]] === actor)) COUNTS[e.type]?.(c, e);
    }
  }
  return out;
}
export function winNow() {
  G.pendingWin = 0;
  if (G.phase === "won" || G.phase === "rain") return;
  if (G.tutorialGame) { G.phase = "won"; logEcon("practiceWin"); return; }   // SPEC-029: тренировка — без экрана победы и награды, дальше по обучению (клиент)
  // SPEC-051: a boss level's win is final only after the coin rain (the win is logged and the jingle plays now, as always)
  const rain = isRainLevel();
  logEvent("win", {});
  if (!rain) finishWin();
  emit("sfx", { name: "win" }); emit("burst", { kind: "heart", x: G.big.x, y: G.big.y - 30, n: 40, color: "#ff4d8d" });
  if (rain) startRain();
}
// the result is final (the win screen pays it): at the win, or SPEC-051: when the coin rain is over
export function finishWin() {
  if (G.phase === "won") return;
  G.phase = "won";
  logEcon("result", levelResult(true));
}
// ---------- Воздушные поцелуи: летят прямо, полсердечка, Большой краснеет ----------
export function throwKiss(pi) {
  const l = G.littles[pi];
  if (G.phase !== "play" || G.pendingWin > 0 || !l || l.kind !== "player" || !canAct(l) || invOf(l).kisses <= 0) return false;   // SPEC-051: no kisses in the coin rain
  if (inSafe(l)) { emit("pop", { key: "noKissHome", args: [], x: l.x, y: l.y - 40, color: "#fca5a5" }); return false; }   // из домика нельзя
  if (l.kissCd > 0) return false;
  invOf(l).kisses--;
  if (!G.tutorialGame) logEcon("spent", { slot: l.slot, kind: "kiss" });   // SPEC-029: запас тренировки — свой
  l.kissCd = CFG.KISS_COOLDOWN;
  const dx = Math.cos(l.dir), dy = Math.sin(l.dir);
  G.kisses.push({ id: (G.kissSeq = G.kissSeq + 1), owner: pi, x: l.x + dx * l.r, y: l.y + dy * l.r, dx, dy, travel: 0 });
  emit("sfx", { name: "kiss", slot: l.slot });
  return true;
}
function kissHit(k) {
  emit("sfx", { name: "kiss_hit", slot: (G.littles[k.owner] || {}).slot });                       // SPEC-047: every hit, with or without the blush
  emit("burst", { kind: "heart", x: G.big.x, y: G.big.y - 30, n: 10, color: "#ff4d8d" });
  const blush = !(G.pendingWin > 0 || G.big.stun > 0 || G.big.hugCd > 0 || G.big.blush > 0);   // SPEC-022: победа уже идёт — только сердечки
  logEvent("kiss", { who: k.owner, result: "hit", blush });
  if (!blush) return;   // в шоке (и 0.3 с после него) или уже красный — только сердечки
  const mood0 = bigMood();
  G.big.hp = Math.max(heartFloor(), G.big.hp - CFG.KISS_DAMAGE);
  if (bigMood() !== mood0) emit("mood", { level: bigMood() });
  G.big.blush = CFG.KISS_BLUSH; G.big.blushBy = k.owner;
  G.big.pushCd = 0; G.big.path = []; G.big.moving = false; G.big.flash = 0.2;
  emit("pop", { key: "kissHit", args: [], x: G.big.x, y: G.big.y - 40, color: "#ff6fa8", meaning: "kiss" });
  emit("pop", { key: "blush", args: [], x: G.big.x, y: G.big.y - 112, color: "#fda4af" });   // выше имени Большого
  if (G.big.hp <= 0) winSoon();                            // последнее полсердечка — победа, как после обнимашки
}
// a kiss that met a wall or flew its whole way: it ends with a puff of n stars at (x, y)
function kissMiss(k, x, y, n, color) { k.done = true; logEvent("kiss", { who: k.owner, result: "miss" }); emit("burst", { kind: "star", x, y, n, color }); }
export function updateKisses(dt) {
  for (const k of G.kisses) {
    let left = CFG.KISS_SPEED * dt;
    while (left > 0 && !k.done) {
      const s = Math.min(CFG.KISS_STEP, left, CFG.KISS_RANGE - k.travel);
      k.x += k.dx * s; k.y += k.dy * s; k.travel += s; left -= s;
      if (seeSolidAt(k.x, k.y)) kissMiss(k, k.x - k.dx * CFG.KISS_STEP, k.y - k.dy * CFG.KISS_STEP, 8, "#ff9ecb");   // стена, дерево, камень, край карты
      else if (dist(k, G.big) < G.big.r + CFG.KISS_HIT_PAD && los(k.x, k.y, G.big.x, G.big.y, seeSolidAt)) { k.done = true; kissHit(k); }   // сквозь стену не попадает
      else if (k.travel >= CFG.KISS_RANGE) kissMiss(k, k.x, k.y, 5, "#ffd1e3");
    }
  }
  G.kisses = G.kisses.filter(k => !k.done);
}
// where a hugging kid l hangs: on Dad's back (`back` — the way out of it)
export function hugSpot(big, l) {
  const back = big.dir + Math.PI;
  return { x: big.x + Math.cos(back) * (big.r + l.r + 2), y: big.y + Math.sin(back) * (big.r + l.r + 2), back };
}
export function updateHugAnim(dt) {
  for (const l of G.littles) {
    if (l.hugAnim <= 0) continue;
    l.hugAnim -= dt;
    const { x, y, back } = hugSpot(G.big, l);
    l.x = x; l.y = y;
    l.dir = G.big.dir; l.moving = false;
    if (l.hugAnim <= 0) {                  // спрыгивает назад
      l.hugAnim = 0;
      l.kx = Math.cos(back) * 230; l.ky = Math.sin(back) * 230;
      resolveWalls(l);
    }
  }
}
// ---------- Предметы ----------
// SPEC-043: the kind of a normal item from one draw r: boots, cloak, shield, banana — and in a world with its own item (the top `world` share) that item
function normalKind(r) {
  const S = CFG.WORLD_ITEMS.shares, own = worldItemKind();
  if (r < S.boots) return "boots";
  if (r < S.boots + S.cloak) return "cloak";
  if (r < S.boots + S.cloak + S.shield) return "shield";
  return own && r >= 1 - S.world ? own : "banana";
}
// SPEC-029: в тренировке — бананов bananaShare, остальное поровну (сапоги, плащ, щит); бананов меньше bananaMin — сразу банан
function lessonKind(r) {
  const T = CFG.TUTORIAL, o = (1 - T.bananaShare) / 3;
  if (itemRule() === "banana" || r < T.bananaShare || G.items.filter(it => it.kind === "banana").length < T.bananaMin) return "banana";
  if (r < T.bananaShare + o) return "boots";
  return r < T.bananaShare + 2 * o ? "cloak" : "shield";
}
// no item at p: the home, too near somebody or another item; SPEC-126: the lure's banana never in Dad's house; SPEC-043: not where a spray or a wave keeps Dad out
const itemSpotTaken = p => inSafe(p) || dist(p, G.big) < 90 || G.littles.some(l => dist(l, p) < 50) || G.items.some(it => dist(it, p) < 64) || trickKeepsDadOut(p.x, p.y) || (itemRule() === "banana" && inDanger(p));
export function spawnItem() {
  const r = rng(), kind = G.tutorialGame ? lessonKind(r) : normalKind(r);
  for (let k = 0; k < 80; k++) {
    const cx = 1 + Math.floor(rng() * (COLS - 2)), cy = 1 + Math.floor(rng() * (ROWS - 2));
    if (G.blocked[cy * COLS + cx] || (G.tutorialGame && !G.reachable[cy * COLS + cx])) continue;   // SPEC-029: не за изгородь тренировки
    const p = cellCenter(cx, cy);
    if (itemSpotTaken(p)) continue;
    G.items.push({ id: (G.itemSeq = G.itemSeq + 1), kind, x: p.x, y: p.y, t: 0, life: itemLife(kind) });
    return;
  }
}
// ---------- Бонусные звёздочки: только игроки, +CFG.STAR_COINS монеток ----------
function starSpotOk(cx, cy) {
  const i = cy * COLS + cx;
  if (G.blocked[i] || !G.reachable[i]) return false;
  const p = cellCenter(cx, cy);
  if (inSafe(p) || inDanger(p)) return false;
  if (G.dangerZone) {                                      // и не в стенах/дверях дома Большого, и не прямо перед ними
    const m = CFG.STAR_HOUSE_MARGIN * CELL, z = G.dangerZone;
    if (p.x > z.x - m && p.x < z.x + z.w + m && p.y > z.y - m && p.y < z.y + z.h + m) return false;
  }
  if (G.safeZone) {                                        // далеко от домика (от стен, значит и от любой двери)
    const dx = Math.max(G.safeZone.x - p.x, 0, p.x - G.safeZone.x - G.safeZone.w), dy = Math.max(G.safeZone.y - p.y, 0, p.y - G.safeZone.y - G.safeZone.h);
    if (Math.hypot(dx, dy) < CFG.STAR_MIN_FROM_HOME * CELL) return false;
  }
  return !G.items.some(it => cellIdx(it.x, it.y) === i) && !G.bonusStars.some(s => cellIdx(s.x, s.y) === i);
}
export function spawnStar(x, y) {
  let p;
  if (typeof x === "number" && typeof y === "number") p = { x, y };   // для тестов: в заданной точке
  else {
    const spots = [];
    for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) if (starSpotOk(cx, cy)) spots.push([cx, cy]);
    if (!spots.length) return null;
    const [cx, cy] = spots[Math.floor(rng() * spots.length)];
    p = cellCenter(cx, cy);
  }
  const s = { id: (G.starSeq = G.starSeq + 1), x: p.x, y: p.y, t: 0, life: CFG.STAR_LIFE };
  G.bonusStars.push(s);
  return s;
}
export function updateStars(dt) {
  if (G.tutorialGame) return;                                // SPEC-029: в тренировках звёздочек нет
  G.starCd = G.starCd - (dt);
  if (G.starCd <= 0) { if (G.bonusStars.length < CFG.STAR_MAX) spawnStar(); G.starCd = rand(CFG.STAR_EVERY[0], CFG.STAR_EVERY[1]); }
  for (const s of G.bonusStars) {
    s.t += dt;
    const l = G.littles.find(q => touchesStar(q, s));
    if (!l) continue;
    s.t = s.life;
    G.stats.starCoins += CFG.STAR_COINS;
    logEvent("star", { who: l.id });
    logEcon("coins", { slot: l.slot, reason: "star", amount: CFG.STAR_COINS });   // клиент кладёт их в копилку сразу: остаются, даже если уровень не выигран
    emitPickup("star", s, l);   // SPEC-062: the effects (pop, burst, sound) carry the pickup's key — one definition with the online client's prediction (pickup.js)
  }
  G.bonusStars = G.bonusStars.filter(s => s.t < s.life);
}

// a new item every so often; SPEC-029: in the lesson's last step often (every TUTORIAL.itemEvery s, while fewer than TUTORIAL.itemMax)
function spawnByTime(dt) {
  const T = CFG.TUTORIAL;
  G.itemCd = G.itemCd - (dt);
  if (G.itemCd <= 0) { if (G.items.length < (G.tutorialGame ? T.itemMax : CFG.ITEM_MAX)) spawnItem(); G.itemCd = G.tutorialGame ? T.itemEvery : rand(CFG.ITEM_EVERY[0], CFG.ITEM_EVERY[1]); }
}
export function updateItems(dt) {
  const rule = itemRule();
  // SPEC-022: пока подобревший папа идёт домой, новых вещей нет
  if (!G.big.kind && rule === "any") spawnByTime(dt);
  for (const l of G.littles) for (const k of ["boots", "cloak", "shield"]) l.fx[k] = Math.max(0, l.fx[k] - dt);
  for (const it of G.items) {
    it.t += dt;
    if (it.kind === "banana") {
      if (!G.big.kind && G.big.slip <= 0 && G.big.stun <= 0 && dist(G.big, it) < G.big.r + 8) {   // SPEC-022: по дороге домой не поскальзывается
        it.t = 999;
        dadDown("banana", CFG.SLIP_STUN, 1);
        logEvent("slip", {});
        emit("pop", { key: "slip", args: [], x: G.big.x, y: G.big.y - 70, color: "#fde047" });
        emit("burst", { kind: "star", x: G.big.x, y: G.big.y, n: 12, color: "#fde047" });
        emit("shake", { t: 0.2 });
        emit("sfx", { name: "slip", slot: BIG });
      }
      continue;
    }
    if (!pickupKind(it.kind)) { touchWorldItem(it); continue; }   // SPEC-043: the world's own item (the banana was handled above)
    const l = G.littles.find(q => touchesItem(q, it));
    if (l) {
      it.t = 999;
      logEvent("item", { kind: it.kind, who: l.id });
      const base = it.kind === "boots" ? CFG.BOOTS_TIME : it.kind === "cloak" ? CFG.CLOAK_TIME : CFG.SHIELD_TIME;
      l.fx[it.kind] = base * (1 + playerBonus(l, "longItems"));   // SPEC-009: игроку дольше («долгие вещи»)
      emitPickup("item", it, l);
    }
  }
  G.items = G.items.filter(it => it.t < it.life);
  if (rule === "banana" && !G.items.some(it => it.kind === "banana")) spawnItem();   // SPEC-126: the banana step always has one
}

// SPEC-098: online (G.rewind) a human keeps his place against a bot that is on its feet: the bot gives way, never the kid (the Room moving him is a jump his client cannot predict)
const firm = (a, b) => !!G.rewind && a.kind === "player" && b.kind !== "player" && b.state === "ok";
function separatePair(a, b) {
  const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, min = a.r + b.r;
  const am = a.state === "ok" && !firm(a, b) ? 1 : 0, bm = b.state === "ok" && !firm(b, a) ? 1 : 0, s = am + bm;
  if (d >= min || !s) return;
  const o = min - d;
  a.x -= dx / d * o * am / s; a.y -= dy / d * o * am / s;
  b.x += dx / d * o * bm / s; b.y += dy / d * o * bm / s;
  resolveWalls(a); resolveWalls(b);
}
// move m straight away from p until they are `min` apart (nothing if they already are), then out of the walls
function nudge(m, p, min) {
  const dx = m.x - p.x, dy = m.y - p.y, d = Math.hypot(dx, dy) || 0.01;
  if (d >= min) return;
  m.x += dx / d * (min - d); m.y += dy / d * (min - d); resolveWalls(m);
}
// a downed kid is a wall for himself and pushes the present Dad away; a standing one is kept out of the Dad he sees online (SPEC-098: his own time frame)
function separateBig(l) {
  if (l.state === "ok") return keepOutOf(l, rewound(l) ?? G.big);
  nudge(G.big, l, l.r + G.big.r);
}
export function separate(withBig = true) {
  const all = G.littles.filter(l => (l.state === "ok" || l.state === "down") && l.hugAnim <= 0);
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) separatePair(all[i], all[j]);
  if (withBig) all.forEach(separateBig);                     // SPEC-051: Dad is inside his house during the coin rain
}
// SPEC-098: kid l stays r + R from Dad's place p (the present Dad, or online the Dad he sees); the client's own prediction asks it with the Dad it draws
export function keepOutOf(l, p) { nudge(l, p, l.r + G.big.r); }
// may Dad push kid l at all: not just rescued, not invisible, not at home, and (SPEC-126) the lesson's step lets him
const pushable = l => l.invuln <= 0 && l.fx.cloak <= 0 && !inSafe(l) && dadMayPush(l);
// SPEC-062: the push geometry of kid l against Dad at `p`: within reach and in front of him
const pushContact = (l, p) => Math.hypot(l.x - p.x, l.y - p.y) <= G.big.r + l.r + 4 && angDiff(p.dir, Math.atan2(l.y - p.y, l.x - p.x)) < 1.9;
export function checkContacts() {
  if (G.pendingWin > 0) return;                              // SPEC-022: злость кончилась — ни обнимашек, ни толчков (он добреет)
  for (const l of G.littles) {
    if (G.phase === "won") return;
    if (!canAct(l)) continue;   // голова кружится: не обнимает, толкнуть нельзя
    // SPEC-062: the Room gives a kid he sees Dad a little in the past (his connection): the hug is judged against that Dad (G.rewind(l): { x, y, dir } or null — bots, a single game: Dad as he is);
    // SPEC-098: and a push too — the contact is in the Dad the kid saw only (no "I ran away and he pushed me"; separate() keeps the kid out of that Dad, so he is reached)
    const rw = rewound(l), pose = rw ?? G.big;
    if (!rw && Math.hypot(l.x - G.big.x, l.y - G.big.y) > G.big.r + l.r + 4) continue;
    if (hugContact(l, pose)) {                                          // сзади — или Большой лежит после банана
      const wants = l.kind === "player" || l.task === "attack";   // боты обнимают только когда сами решили
      if (wants && hugReady(l)) hug(l, Math.atan2(l.y - G.big.y, l.x - G.big.x));
    }
    else if (pushContact(l, pose) && bigCanPush() && pushable(l)) pushHit(l);
  }
}
// ---------- Спасалка 🩹 (SPEC-007): игрок сразу встаёт там, где он есть — лёжа, по дороге в домик или отдыхая ----------
const KIT_STATES = Object.freeze(["down", "home", "rest"]);
// одно правило для кнопки, подсказки и useRescueKit: идёт игра (победа ещё не наступает), игрок лежит/хромает/отдыхает;
// пауза — у клиента (SPEC-012: canKitNow, kitNow в level.js)
export const canUseKit = l => G.phase === "play" && G.pendingWin <= 0 && !!l && l.kind === "player" && KIT_STATES.includes(l.state) && invOf(l).kits > 0;
export function useRescueKit(pi) {
  const l = G.littles[pi];
  if (!canUseKit(l)) return false;                       // боты, игрок на ногах, нет спасалок, пауза — ничего
  invOf(l).kits--;
  if (!G.tutorialGame) logEcon("spent", { slot: l.slot, kind: "kit" });
  logEvent("kit", { who: l.id });
  emit("hint", { kind: "kitOff", slot: l.slot });            // встал — его подсказка «Нажми 🩹» больше не нужна
  // лёжа (таймер ещё не кончился) — это не отдых: stats.rests не растёт; дома — уже засчитанный отдых остаётся
  l.state = "ok"; l.invuln = CFG.KIT_INVULN; l.rescue = 0; l.helped = false; l.downTimer = 0; l.restTimer = 0; l.path = [];
  l.kx = 0; l.ky = 0; l.moving = false; l.botWait = 0; l.fleeT = 0;
  l.kissCd = Math.max(l.kissCd, CFG.KIT_SLOT_LOCK);      // второй тап по тому же месту (там уже 💋) не бросает поцелуй
  emit("pop", { key: "kitUsed", args: [], x: l.x, y: l.y - 40, color: "#7CFC9A" });
  emit("burst", { kind: "star", x: l.x, y: l.y - 10, n: 14, color: "#fde68a" });
  emit("sfx", { name: "kit", slot: l.slot });
  return true;
}
// SPEC-110 (решение детей, 2026-12-19): the 3rd rest of the players loses the level (SPEC-116, Andrei: a bot's rest does not count). A beat first (the game stands still, the jingle plays: the kids see it), then the result: a loss, paid as leaving early
export function loseSoon() { G.phase = "loseBeat"; G.loseT = CFG.LOSE_BEAT; emit("sfx", { name: "lose" }); }
export function updateLoseBeat(dt) {
  if (G.phase !== "loseBeat") return;   // (a lost game stands)
  G.loseT -= dt;
  if (G.loseT > 0) return;
  G.phase = "lost";
  logEvent("lose", {}); logEcon("result", levelResult(false));
}
// the level has ended: won, or lost (the Room closes, the sim stops)
export const gameOver = (g = G) => g.phase === "won" || g.phase === "lost";
// the loss is on: the beat or the lost game (nothing moves, nothing is pressed)
export const lossOn = () => G.phase === "loseBeat" || G.phase === "lost";
// SPEC-067: the win is decided (the last hug's end, Dad's kind walk, the coin rain's wait): nothing that happens to a kid is timed any more
export const winDecided = () => G.pendingWin > 0;
const downTimed = () => !G.tutorialGame && !winDecided() && G.phase === "play";   // SPEC-110: a lost level (the beat) counts no more rests either
const checkLoss = () => { if (G.stats.playerRests >= CFG.REST_LIMIT && G.phase === "play") loseSoon(); };
export const timersStopped = () => winDecided() || lossOn();   // nothing that happens to a kid is timed any more (the win is decided, or the level is lost)
export function updateDowned(dt) {
  const timed = downTimed;   // SPEC-029: в тренировке лежат без времени — пока не поднимут; SPEC-110: и когда уже проиграли — отдыхов больше не считаем
  for (const l of G.littles) {
    if (l.state !== "down") continue;
    l.botWait = Math.max(0, l.botWait - dt);
    // SPEC-009: рядом игрок — он и поднимает (с «быстрой помощью» быстрее); бот — всегда за RESCUE_TIME
    const helper = G.littles.find(o => o.kind === "player" && helps(o, l)) || G.littles.find(o => helps(o, l));
    l.helped = !!helper;                                    // SPEC-036: клиент рисует «ему помогают» (зелёное кольцо, свечение)
    // SPEC-036 (решение детей): пока помощник рядом — таймер «домой» стоит; отошёл — идёт дальше с того же места
    if (timed() && !helper) l.downTimer -= dt;
    l.rescueNeed = CFG.RESCUE_TIME * (1 - (helper ? playerBonus(helper, "quickHelp") : 0));
    l.rescue = helper ? l.rescue + dt : Math.max(0, l.rescue - CFG.RESCUE_DRAIN * dt);   // отошёл — прогресс тает
    if (l.rescue >= l.rescueNeed) {
      l.state = "ok"; l.invuln = CFG.INVULN_AFTER_RESCUE; l.rescue = 0; l.helped = false;
      logEvent("rescued", { who: l.id, by: helper.kind, helper: helper.id });
      countPlayer(helper, ["playerRescues"]);
      coinPop(helper, [REWARD.PER_RESCUE]);
      emit("pop", { key: "saved", args: [], x: l.x, y: l.y - 40, color: "#7CFC9A" });
      emit("burst", { kind: "star", x: l.x, y: l.y - 10, n: 10, color: "#7CFC9A" });
      emit("sfx", { name: "rescue", slot: helper.slot });
    } else if (timed() && l.downTimer <= 0) sendHome(l);   // никто не помог (after the 3rd rest of this step nobody else is sent home)
  }
}
// nobody helped in time: he gets up and limps to the kids' house to rest
function sendHome(l) {
  l.state = "home"; l.path = []; l.rescue = 0; l.helped = false;
  l.restSpot = { ...G.spawns.small[l.id] };
  G.stats.rests++;
  if ((l.fellAs ?? l.kind) === "player") G.stats.playerRests++;   // by who fell: the slot may have changed hands
  logEvent("rest", { who: l.id });
  if (G.attackToken === l) G.attackToken = null;
  emit("pop", { key: "out", args: [], x: l.x, y: l.y - 40, color: "#e5e7eb" });
  emit("sfx", { name: "out", slot: l.slot });
  checkLoss();
}
// Дом Большого: кто в состоянии ok простоял внутри DANGER_TIME — вылетает за дверь, голова кружится (нога цела)
export function updateDanger(dt) {
  for (const l of G.littles) {
    if (l.state !== "ok" || !inDanger(l)) { l.dangerT = 0; continue; }
    if (l.hugAnim > 0) continue;                            // на плечах у Большого — время стоит
    l.dangerT += dt;
    if (l.dangerT >= CFG.DANGER_TIME) throwOut(l);
  }
}
function throwOut(l) {
  const p = exitSpot(l);
  l.x = p.x; l.y = p.y; l.kx = 0; l.ky = 0; l.path = []; l.fleeGoal = null;
  l.dangerT = 0; l.dizzy = CFG.DIZZY_TIME; l.moving = false;
  logEvent("thrownOut", { who: l.id });
  if (G.attackToken === l) G.attackToken = null;
  emit("shake", { t: 0.2 });
  emit("pop", { key: "thrownOut", args: [], x: l.x, y: l.y - 40, color: "#fca5a5", meaning: "out" });
  emit("burst", { kind: "star", x: l.x, y: l.y - 10, n: 10, color: "#fde047" });
  emit("sfx", { name: "thrown_out", slot: l.slot });
}
export function updateResting(dt) {
  for (const l of G.littles) {
    if (l.state === "home") {
      l.moving = steerTo(l, l.restSpot.x, l.restSpot.y, CFG.HOME_SPEED, dt, false);
      if (l.moving) l.dir = turnToward(l.dir, l.moveDir, 8 * dt);
      if (!l.moving || dist(l, l.restSpot) < 6) { l.state = "rest"; l.restTimer = CFG.REST_TIME; l.moving = false; l.dir = Math.PI / 2; }
    } else if (l.state === "rest") {
      l.restTimer -= dt; l.moving = false;
      if (l.restTimer <= 0) {
        l.state = "ok"; l.invuln = 2; l.fleeT = 0;
        logEvent("back", { who: l.id });
        emit("pop", { key: "back", args: [], x: l.x, y: l.y - 40, color: "#7CFC9A" });
        emit("burst", { kind: "star", x: l.x, y: l.y - 10, n: 10, color: "#7CFC9A" });
        emit("sfx", { name: "rescue", slot: l.slot });
      }
    }
  }
}
