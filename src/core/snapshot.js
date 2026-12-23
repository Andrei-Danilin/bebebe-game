// SPEC-013 (review fix M1): the snapshot of an online level — ONE module for both ends. The Room (online/src/sim.js) ENCODES a running game into the compact form it sends 20 times a second;
// the client (client/online/play.js) DECODES it onto its view game. What one side writes the other reads, so a field is added in one place (and a round-trip test, tests/online/snapshot.test.mjs,
// checks that every field the client draws survives). Compactness: positions are rounded to a tenth of a pixel, keys are short, a field at its zero is left out, and the level itself is
// not sent (a client builds it from world + n with its own core: the same generator) nor are the world trick's pieces — only its moving state. Pure: no Workers API, no client. Core module.
import { CFG, GLOVES, levelsPerWorld, WORLDS } from "./config.js";
import { BADGE_KEYS } from "./contest.js";
import { scared } from "./hearing.js";
import { validShare } from "./online-reward.js";
import { DAD_EXTRAS, EXTRAS, HAIRS, HATS, JACKETS, PANTS } from "./wardrobe.js";

export const r1 = v => Math.round(v * 10) / 10;
export const r2 = v => Math.round(v * 100) / 100;
// a number that is usually 0: left out when it is
const opt = (o, k, v) => { if (v) o[k] = v; };

// ---------- the kids ----------
export function encodeLittle(l) {
  const o = { i: l.id, x: r1(l.x), y: r1(l.y), d: r2(l.dir), st: l.state, k: l.kind === "player" ? 1 : 0, mv: l.moving ? 1 : 0, sp: r2(l.speedFrac), w: r1(l.walk),
    dn: r1(l.downTimer), rs: r2(l.rescue), dz: r1(l.dizzy), ha: r2(l.hugAnim), iv: l.invuln > 0 ? 1 : 0, fx: [r1(l.fx.boots), r1(l.fx.cloak), r1(l.fx.shield)], ks: l.kisses, kt: l.kits, gc: l.gloveCharges };
  opt(o, "rt", r1(l.restTimer ?? 0)); opt(o, "dg", r2(l.dangerT)); opt(o, "kc", r2(l.kissCd)); opt(o, "he", l.helped ? 1 : 0);
  return o;
}
/** the discrete part of a kid (not where he is): state, timers, effects, his own stock — what the HUD and the 3D read besides the pose */
export function decodeLittle(l, s) {
  l.state = s.st; l.downTimer = s.dn; l.restTimer = s.rt ?? 0; l.rescue = s.rs; l.dizzy = s.dz; l.hugAnim = s.ha; l.invuln = s.iv ? 0.5 : 0;
  l.fx.boots = s.fx[0]; l.fx.cloak = s.fx[1]; l.fx.shield = s.fx[2];
  l.kisses = s.ks; l.kits = s.kt; l.gloveCharges = s.gc;                       // per-kid stock (H3: the hero's buttons and badges read it)
  l.dangerT = s.dg ?? 0; l.kissCd = s.kc ?? 0; l.helped = !!s.he;
}

// ---------- Dad ----------
// what his marks (hearing.js bigMark) and the calm cone (vision.js bigCalm) read beside the state: a timer is rounded up and the noise down, so "> 0" and "≥ NOISE_WARN" read the same on both ends; cake is an item's id
const up = v => Math.ceil(Math.max(0, v) * 10) / 10;
function marks(b) {
  const o = {};
  opt(o, "np", up(b.noPush));
  opt(o, "wt", up(b.watch));
  opt(o, "ck", b.cake);
  opt(o, "ns", Math.floor(b.noise * 100) / 100);
  opt(o, "ht", up(b.hearTurnT));
  opt(o, "hl", up(b.hearLook));
  return o;
}
export const encodeBig = b => ({ x: r1(b.x), y: r1(b.y), d: r2(b.dir), hp: b.hp, mhp: b.maxHp, st: b.state, mv: b.moving ? 1 : 0, w: r1(b.walk), stun: r1(b.stun), slip: r1(b.slip), sk: b.slipKind,
  bl: r1(b.blush), kd: b.kind ? 1 : 0, fl: r1(b.flash), ...(b.inside ? { in: 1 } : {}), ...(b.hugCd > 0 ? { hc: r2(b.hugCd) } : {}), ...(scared(b) ? { sc: 1 } : {}), ...marks(b) });   // SPEC-062: hc — Dad's hug cooldown (the client's predicted hug asks it), left out at 0   // SPEC-051: in — inside his house during the coin rain
export function decodeBig(B, nb) {
  B.noPush = nb.np ?? 0; B.watch = nb.wt ?? 0; B.cake = nb.ck ?? 0; B.noise = nb.ns ?? 0; B.hearTurnT = nb.ht ?? 0; B.hearLook = nb.hl ?? 0;
  B.hp = nb.hp; B.maxHp = nb.mhp; B.state = nb.st; B.moving = !!nb.mv; B.stun = nb.stun; B.slip = nb.slip; B.slipKind = nb.sk; B.blush = nb.bl; B.kind = !!nb.kd; B.flash = nb.fl; B.inside = !!nb.in; B.hugCd = nb.hc ?? 0; B.blushBy = nb.sc === 1 ? -1 : 0;   // SPEC-111: sc — the blush is a fright (the snake's), not a kiss's
}

// ---------- things on the ground and in the air ----------
export const encodeItem = it => ({ id: it.id, k: it.kind, x: r1(it.x), y: r1(it.y), t: r1(it.t), lf: r1(it.life) });
export const decodeItem = it => ({ id: it.id, kind: it.k, x: it.x, y: it.y, t: it.t, life: it.lf });
export const encodeStar = s => ({ id: s.id, x: r1(s.x), y: r1(s.y), t: r1(s.t), lf: r1(s.life) });
export const decodeStar = s => ({ id: s.id, x: s.x, y: s.y, t: s.t, life: s.lf });
export const encodeKiss = k => ({ id: k.id, o: k.owner, x: r1(k.x), y: r1(k.y), dx: r2(k.dx), dy: r2(k.dy) });
export const decodeKiss = q => ({ id: q.id, owner: q.o, x: q.x, y: q.y, dx: q.dx, dy: q.dy, travel: 0 });
export const encodeShot = s => ({ id: s.id, k: s.kind, x: r1(s.x), y: r1(s.y), dx: r2(s.dx), dy: r2(s.dy), by: s.by });
export const decodeShot = q => ({ id: q.id, kind: q.k, x: q.x, y: q.y, dx: q.dx, dy: q.dy, by: q.by, t: 0, left: 0, bounces: 0, seen: true });

// ---------- the coin rain (SPEC-051) ----------
// t — seconds into the rain, ov — over, n — the coins it rained, c — the coins still lying [id, x, y, land second] (a taken coin is simply gone), g — each slot's collected worth in slot order.
// A snapshot of a level that is not in its rain has none. The client's view game gets `g.rain` of the same shape as the core's (coins have no owner there: nothing reads it)
export const encodeRain = (rain, game) => ({ t: r2(rain.t), ov: rain.over ? 1 : 0, n: rain.count, c: rain.coins.filter(c => !c.by).map(c => [c.id, r1(c.x), r1(c.y), r2(c.land)]), g: game.littles.map(l => rain.got[l.slot] ?? 0) });
export function decodeRain(g, rs) {
  if (!rs) { g.rain = null; return; }
  const got = {};
  g.littles.forEach((l, i) => { got[l.slot] = rs.g[i] ?? 0; });
  g.rain = { t: rs.t, over: !!rs.ov, count: rs.n, seq: rs.n, radius: {}, got, coins: rs.c.map(c => ({ id: c[0], x: c[1], y: c[2], land: c[3], slot: "", by: "" })) };
}

// ---------- the world trick's moving state ----------
// puddles — who is wet; sprinklers — each head's phase; the truck — where it is; the bell — its phase and the rings; the waves — up and how far; the footprints — the prints made since the
// last snapshot of this game (the client keeps them and lets them age out like the core does: a whole trail would not fit). fz / mk: the freeze level and Dad's mark
export function encodeTrick(T) {
  const st = T.st ?? {};
  let o = {};
  if (T.name === "puddles") o = { wet: st.wet, loud: st.loud, bw: st.bigWet ? 1 : 0 };
  else if (T.name === "sprinklers") o = { ph: st.ph };
  else if (T.name === "truck") o = { x: r1(st.x), y: r1(st.y), dir: r2(st.dir), h: st.horizontal ? 1 : 0, sp: st.stopped ? 1 : 0 };
  else if (T.name === "bell") o = { ph: st.ph, rings: st.rings };
  else if (T.name === "waves") o = { up: st.up ? 1 : 0, k: r2(st.k ?? 0) };
  else if (T.name === "footprints") {
    const since = T.printSince ?? -1, fresh = (st.prints ?? []).filter(p => p.t > since);   // (T.printSince: the Room's own mark on the trick object, memory of the last print sent)
    if (fresh.length) T.printSince = fresh[fresh.length - 1].t;
    o = { p: fresh.map(p => [r1(p.x), r1(p.y), r2(p.t), p.id, r2(p.dir), p.side]) };
  }
  return { n: T.name, t: r1(T.t), st: o, fz: T.fx?.freeze ?? 0, mk: T.fx?.mark ?? "" };
}
/** the trick of the view game takes the moving state of a snapshot's `trick` */
export function decodeTrick(T, ts) {
  const o = ts.st || {};
  T.t = ts.t; T.fx.freeze = ts.fz; T.fx.mark = ts.mk;
  if (ts.n === "puddles") { T.st.wet = o.wet ?? {}; T.st.loud = o.loud ?? {}; T.st.bigWet = !!o.bw; }
  else if (ts.n === "sprinklers") T.st.ph = o.ph ?? T.st.ph;
  else if (ts.n === "truck") Object.assign(T.st, { x: o.x, y: o.y, dir: o.dir, horizontal: !!o.h, stopped: !!o.sp });
  else if (ts.n === "bell") { T.st.ph = o.ph; T.st.rings = o.rings; }
  else if (ts.n === "waves") { T.st.up = !!o.up; T.st.k = o.k; }
}
/** the footprints of a snapshot join the trail, once, as the snapshot arrives (not per drawn frame: a frame may skip a snapshot); the old ones age out like the core's */
export function decodeTrail(T, ts) {
  if (ts.n !== "footprints") return;
  const o = ts.st || {}, { life, max } = CFG.TRICKS.footprints, list = T.st.prints ?? (T.st.prints = []);
  for (const p of Array.isArray(o.p) ? o.p : []) if (Array.isArray(p) && p.slice(0, 3).every(Number.isFinite)) list.push({ x: p[0], y: p[1], t: p[2], id: p[3], dir: p[4], side: p[5] });
  while (list.length > max || (list.length && ts.t - list[0].t > life)) list.shift();
}

// ---------- the banana snake (SPEC-111) ----------
// u — how many times she has popped, s — 1 while she is out, t — the seconds she stays out (only then). Her place is not sent (the client's own build of the level makes it); a level without her, or she before her first pop,
// sends nothing (the snapshot is tight: a field at its zero is left out)
// What arrives is checked: a state that is no 0 / 1 is hidden, the seconds are held to 0…CFG.SNAKE.out, the count to 0…CFG.SNAKE.uses
export const encodeSnake = s => ({ ...(s.state === "out" ? { s: 1, t: r1(s.t) } : {}), u: s.uses });
export function decodeSnake(g, o) {
  const s = g.snake;
  if (!s || !isObj(o)) return;
  s.state = o.s === 1 ? "out" : "hidden";
  s.t = Number.isFinite(o.t) ? Math.min(Math.max(o.t, 0), CFG.SNAKE.out) : 0;
  s.uses = wholeOr(o.u, 0, CFG.SNAKE.uses, 0);
}

// ---------- the whole picture ----------
/** the common part of a snapshot (the Room adds each client's ackSeq); events are made by the Room (online/sim.js drainEvents) */
export function encodeSnapshot(game, tick, events, lost = 0) {
  const s = game.stats;
  return { type: "snapshot", tick, littles: game.littles.map(encodeLittle), big: encodeBig(game.big), items: game.items.map(encodeItem), stars: game.bonusStars.map(encodeStar),
    kisses: game.kisses.map(encodeKiss), shots: game.shots.map(encodeShot),
    hud: { t: r1(s.time), hugs: s.hugs, rests: s.playerRests, hp: game.big.hp, mhp: game.big.maxHp, ph: game.phase },   // SPEC-110, SPEC-116: rests — the players' rests so far (the houses of the HUD; the ones that lose the level)
    ...(game.trick ? { trick: encodeTrick(game.trick) } : {}), ...(game.snake?.uses ? { snake: encodeSnake(game.snake) } : {}), ...(game.rain ? { rain: encodeRain(game.rain, game) } : {}), events, ...(lost ? { lost } : {}) };
}
/** the hud part of a snapshot onto the view game */
const WIN_PHASES = Object.freeze(["hugEnd", "kindWalk", "rain", "won"]);   // the phases in which the win is decided (a loss is not one: SPEC-110 "loseBeat", "lost")
export function decodeHud(g, hud) {
  g.stats.time = hud.t; g.stats.hugs = hud.hugs; g.stats.playerRests = wholeOr(hud.rests, 0, CFG.REST_LIMIT, 0); g.phase = hud.ph;
  g.pendingWin = WIN_PHASES.includes(hud.ph) ? 1 : 0;
}

// ---------- the Room's other two messages: roomState and result (SPEC-106) ----------
// The client reads what the Room says through these two decoders, once, in online/net.js: a message that is no object (or has no world or slots) is dropped (null); a field of the wrong kind is
// left out or put back to its default, a number is checked against its range, an unknown line reason is dropped. What the client keeps (`net.state`, `net.result`, the hooks' argument) has only
// the shape below, so lobby.js, play.js and the win screen trust it. Nothing here is on the wire: the Room sends the same messages as before.
export const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
export const isWhole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const COUNT_MAX = 1e9;   // the largest number a counter of a message may hold (a round, a time, a coin amount): anything above is a lie
const SIG_MAX = 128;   // the longest level signature of a roomState (core/compat.js levelSignature)
const wholeOr = (v, lo, hi, d) => (isWhole(v, lo, hi) ? v : d);   // a whole number in range, else the default
const fin = v => typeof v === "number" && Number.isFinite(v) && Math.abs(v) <= COUNT_MAX;
const numbers = (src, names) => Object.fromEntries(names.filter(k => fin(src[k])).map(k => [k, src[k]]));
const flags = (src, names) => Object.fromEntries(names.filter(k => typeof src[k] === "boolean").map(k => [k, src[k]]));
// why a world is open or closed on the owner's map (worldOpen's reasons, progress-rules.js; SPEC-045: purchase)
const MAP_REASONS = Object.freeze(["start", "previous", "bonus", "played", "locked", "purchase"]);
const starsOk = s => new RegExp(`^[0-${CFG.STARS_PER_LEVEL}]*$`).test(s);   // a digit 0…STARS_PER_LEVEL per level
/**
 * One world of the owner's map, as the Room keeps it and the client reads it (the server's message check, online/src/protocol.js, uses it too): { open (absent = false), reason, unlocked,
 * won (a bit per level), stars (a digit per level, the zeros at the end left out) }; anything else → null
 */
export function mapWorld(q) {
  const levels = levelsPerWorld(), open = isObj(q) && q.open === undefined ? false : q?.open;
  if (!isObj(q) || typeof open !== "boolean" || !MAP_REASONS.includes(q.reason) || !isWhole(q.unlocked, 1, levels) || !isWhole(q.won, 0, 2 ** levels - 1)) return null;
  return typeof q.stars === "string" && q.stars.length <= levels && starsOk(q.stars) ? { open, reason: q.reason, unlocked: q.unlocked, won: q.won, stars: q.stars } : null;
}
// the owner's map: the worlds that are well formed; none → null
function decodeMap(map) {
  const out = {};
  for (const w of WORLDS) { const q = isObj(map) ? mapWorld(map[w]) : null; if (q) out[w] = q; }
  return Object.keys(out).length ? out : null;
}
const decodeName = n => (isObj(n) && isWhole(n.adj, 0, CFG.ONLINE.NAME_PARTS - 1) && isWhole(n.animal, 0, CFG.ONLINE.NAME_PARTS - 1) ? { adj: n.adj, animal: n.animal } : null);
// an accessory id of ITS list (the kid's `extra`: EXTRAS, the host's Dad's `dadExtra`: DAD_EXTRAS): an id that is not in the list is none (null)
const extraId = (v, list) => (typeof v === "string" && v !== "none" && list.some(q => q.id === v) ? v : null);
/**
 * What a kid wears: four whole numbers inside the lists of the wardrobe and the accessories that exist (the server's message check uses it too); anything else → null
 * @returns {null | { hair: number, hat: number, jacket: number, pants: number, extra?: string, dadExtra?: string }}
 */
export function lookOf(v) {
  if (!isObj(v)) return null;
  const hair = isWhole(v.hair, 0, HAIRS.length - 1), hat = isWhole(v.hat, 0, HATS.length - 1), jacket = isWhole(v.jacket, 0, JACKETS.length - 1), pants = isWhole(v.pants, 0, PANTS.length - 1);
  if (!(hair && hat && jacket && pants)) return null;
  const extra = extraId(v.extra, EXTRAS), dadExtra = extraId(v.dadExtra, DAD_EXTRAS);
  return { hair: v.hair, hat: v.hat, jacket: v.jacket, pants: v.pants, ...(extra ? { extra } : {}), ...(dadExtra ? { dadExtra } : {}) };
}
// a kid of the room: his name, his look (what he wears: netLook reads it) and whether he is here (a kid who dropped is away, his slot is kept for REJOIN_TIME); anything else is a bot
const decodeSlot = q => (isObj(q) && q.kind === "human" ? { kind: "human", name: decodeName(q.name), look: lookOf(q.look), connected: q.connected !== false } : { kind: "bot" });
/** @returns {null | { type: "roomState", code: string, owner: number | null, world: string, n: number, phase: "lobby" | "play", round: number, locked: boolean, share: number, step: "choosing" | "waiting", map: any, sig?: string, slots: any[] }} */
export function decodeRoomState(m) {
  if (!isRoom(m)) return null;
  const slots = m.slots.map(decodeSlot);
  return { type: "roomState", code: typeof m.code === "string" ? m.code.slice(0, CFG.ONLINE.CODE_LEN) : "", owner: wholeOr(m.owner, 0, slots.length - 1, null), world: m.world, n: wholeOr(m.n, 1, levelsPerWorld(), 1),
    phase: m.phase === "play" ? "play" : "lobby", round: wholeOr(m.round, 0, COUNT_MAX, 0), locked: m.locked === true, share: validShare(m.share) ? m.share : CFG.ONLINE.SHARE_DEFAULT,
    step: m.step === "waiting" ? "waiting" : "choosing", map: decodeMap(m.map), ...(isSig(m.sig) ? { sig: m.sig } : {}), slots };
}
const isRoom = m => isObj(m) && WORLDS.includes(m.world) && Array.isArray(m.slots) && m.slots.length <= CFG.ONLINE.MAX_LITTLES;
const isSig = s => typeof s === "string" && s.length <= SIG_MAX;

// SPEC-113: the economy events of an `econ` message → [{ rd, id, e }] with only the shapes the client pays from (a star coin, a spent kiss / kit / glove); anything else is dropped, at most CFG.ONLINE.ECON_KEEP
const ECON_KIND = Object.freeze(["kiss", "kit", "glove"]);
const econEvent = e => {
  if (!isObj(e) || typeof e.slot !== "string" || !/^p[1-9]$/.test(e.slot)) return null;
  if (e.type === "coins") return e.reason === "star" && isWhole(e.amount, 1, CFG.ONLINE.RESULT_LINE_MAX) ? { type: "coins", slot: e.slot, reason: "star", amount: e.amount } : null;
  if (e.type === "spent") return ECON_KIND.includes(e.kind) ? { type: "spent", slot: e.slot, kind: e.kind, ...(e.kind === "glove" && typeof e.glove === "string" && Object.hasOwn(GLOVES, e.glove) ? { glove: e.glove } : {}) } : null;
  return null;
};
/** @param {any} m the `econ` message @returns {{ rd: number, id: number, e: any }[]} */
export function decodeEcon(m) {
  const list = isObj(m) && Array.isArray(m.events) ? m.events.slice(0, CFG.ONLINE.ECON_KEEP) : [];
  return list.flatMap(x => { const e = isObj(x) && isWhole(x.rd, 0, COUNT_MAX) && isWhole(x.id, 1, COUNT_MAX) ? econEvent(x.e) : null; return e ? [{ rd: x.rd, id: x.id, e }] : []; });
}

const ONLINE_LINES = Object.freeze(["onlineLevel", "onlineShare", "hugs", "rescues", "lastHug", "badges", "rain"]);   // the lines that go into a save (the coin book's reasons of an online result)
const PART_REASONS = Object.freeze(["firstWin", "replay", "newStars", "star", "hugs", "rescues", "lastHug", "badges", "rain", "rests", "onlineLevel", "onlineBonus", "onlineToFriends", "onlineShare"]);   // computeReward's and the Room's parts
const goodGain = w => isObj(w) && WORLDS.includes(w.name) && isWhole(w.n, 1, levelsPerWorld()) && isWhole(w.unlocked, 1, levelsPerWorld()) && isWhole(w.stars, 0, CFG.STARS_PER_LEVEL);
// the world change of a win (null: none); one that lies is dropped and told ("gain")
function decodeGain(w, problems) {
  if (!w) return null;
  if (goodGain(w)) return { name: w.name, n: w.n, stars: w.stars, unlocked: w.unlocked };
  problems.push("gain");
  return null;
}
// the coin lines of a save: an unknown reason or an amount that is no whole number is dropped and told (`problems`: "line"), no zero or negative line ("To friends" is on the screen only), an amount over
// CFG.ONLINE.RESULT_LINE_MAX (no honest level pays so much) is cut to it and told ("amount")
function decodeLines(lines, problems) {
  const out = [];
  for (const ln of Array.isArray(lines) ? lines : []) {   // (the Room sends one line per reason: more than that are not honest)
    if (!isObj(ln) || !ONLINE_LINES.includes(ln.reason) || !Number.isInteger(ln.amount) || out.length >= ONLINE_LINES.length) problems.push("line");
    else if (ln.amount > 0) { if (ln.amount > CFG.ONLINE.RESULT_LINE_MAX) problems.push("amount"); out.push({ reason: ln.reason, amount: Math.min(ln.amount, CFG.ONLINE.RESULT_LINE_MAX) }); }
  }
  return out;
}
const decodeParts = parts => (Array.isArray(parts) ? parts.slice(0, PART_REASONS.length).filter(p => isObj(p) && PART_REASONS.includes(p.reason) && fin(p.amount)).map(p => ({ reason: p.reason, amount: p.amount })) : []);
// SPEC-109: the contest block of the win screen: a row per kid that matters ({ slot, hugs, rescues, coins, badges }); anything else is dropped, no row at all → null
const ROWS_MAX = CFG.ONLINE.MAX_LITTLES + 4;   // the kids of a room and the bots that hold a badge
function decodeContest(c) {
  const rows = isObj(c) && Array.isArray(c.rows) ? c.rows.slice(0, ROWS_MAX).filter(r => isObj(r) && typeof r.slot === "string" && /^(p|bot)[1-9]$/.test(r.slot)) : [];
  if (!rows.length) return null;
  return { rows: rows.map(r => ({ slot: r.slot, paid: r.paid === true, hugs: wholeOr(r.hugs, 0, COUNT_MAX, 0), rescues: wholeOr(r.rescues, 0, COUNT_MAX, 0), coins: wholeOr(r.coins, 0, COUNT_MAX, 0),
    badges: BADGE_KEYS.filter(k => Array.isArray(r.badges) && r.badges.includes(k)) })) };
}
const contestField = c => { const contest = decodeContest(c); return contest ? { contest } : {}; };
// what the result screen draws (computeReward's reward, with the online parts): a lost game has only the coins and the parts
function decodeReward(r) {
  if (!isObj(r)) return null;
  return { ...numbers(r, ["coins", "starCoins", "stars", "target", "base", "newStars", "level"]), ...flags(r, ["win", "nobodyOut", "fast", "first", "newBest", "worldDone", "bonusUnlocked"]), parts: decodeParts(r.parts), ...contestField(r.contest),
    ...(WORLDS.includes(r.world) ? { world: r.world } : {}), worldOpened: WORLDS.includes(r.worldOpened) ? r.worldOpened : null };
}
const RESULT_COINS = Object.freeze(["level", "bonus", "toFriends", "hugs", "rescues", "lastHug", "badges", "rain", "share", "total"]);
const RESULT_STATS = Object.freeze(["hugs", "playerHugs", "playerRescues", "lastHugs", "badges", "rests", "starCoins", "rainCoins"]);   // the level's counts (levelResult)
const RESULT_MINE = Object.freeze(["hugs", "pushes", "starCoins", "kissesUsed", "kitsUsed", "gloveChargesUsed", "rests", "rescues", "lastHugs", "rainCoins"]);   // this kid's own counts
const decodeOpened = o => (isObj(o) && WORLDS.includes(o.world) && isWhole(o.n, 1, levelsPerWorld()) ? { world: o.world, n: o.n, by: wholeOr(o.by, 0, CFG.ONLINE.MAX_LITTLES - 1, null) } : null);
/**
 * The result of a level for this kid (online/sim.js resultsOf) → what the client keeps, or null. A world change that names no world or a level, unlock or star count out of range is dropped and
 * told (`problems` gets "gain"), like the lines (see decodeLines): the client logs each one.
 * @param {any} m @param {string[]} [problems]
 */
export function decodeResult(m, problems = []) {
  if (!isObj(m) || !WORLDS.includes(m.world) || !isWhole(m.n, 1, levelsPerWorld())) return null;
  const gain = decodeGain(m.gain, problems);   // (before the lines: the problems are told in the order of the message)
  return { type: "result", ...(isWhole(m.id, 0, COUNT_MAX) ? { id: m.id } : {}), slot: wholeOr(m.slot, 0, CFG.ONLINE.MAX_LITTLES - 1, 0), world: m.world, n: m.n, ...numbers(m, ["time", "friends"]), ...flags(m, ["win", "nobodyOut", "fast", "owner", "late"]),
    host: wholeOr(m.host, 0, CFG.ONLINE.MAX_LITTLES - 1, null), coins: numbers(isObj(m.coins) ? m.coins : {}, RESULT_COINS), stats: numbers(isObj(m.stats) ? m.stats : {}, RESULT_STATS), mine: isObj(m.mine) ? numbers(m.mine, RESULT_MINE) : null, lines: decodeLines(m.lines, problems), opened: decodeOpened(m.opened), gain, reward: decodeReward(m.reward) };
}
