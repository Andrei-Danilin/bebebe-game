// SPEC-013 AC 3: the Room's game — the headless core (src/core) made from the lobby, fed with the clients' inputs, and read back as the compact
// snapshots the clients draw from. No Workers API here (the core runs in Node too), so Node tests import it. The Room (room.js) owns the timer.
// Compactness (snapshot size): positions are rounded to a tenth of a pixel, every key is short, and only what a client draws is sent — the level
// itself is not (a client builds it from world + n with its own core, the same deterministic generator) and neither are the world trick's
// pieces (static: the same generator); the trick's moving state is a later step's decision (measure it first).
import { CFG, FULL, REWARD, computeReward, createGame, freshProgress, levelOpenOnMap, levelResult, logEvent, progressOfMap, setSlotKind, step, winNow, withGame } from "../../src/core/index.js";

export const slotName = i => "p" + (i + 1);
const r1 = v => Math.round(v * 10) / 10;
const r2 = v => Math.round(v * 100) / 100;

// the game of a lobby: the five Little One slots in order, a human in each slot a human holds (a dropped one's slot is a bot while he is away),
// a bot in every other; each kid spends his own gear (kisses, kits, glove charges: fields of his Little One, rules.js invOf — SPEC-013 step 5)
export function makeGame(lobby, { seed, auto = false } = {}) {
  const slots = lobby.slots.map((s, i) => {
    const human = !!s && s.awayUntil === null;
    if (!human) return { slot: slotName(i), kind: "bot", ...(s ? { look: s.look, name: nameOf(s) } : {}) };
    const g = s.gear ?? {};
    return { slot: slotName(i), kind: "player", look: s.look, name: nameOf(s), glove: g.glove === "none" ? null : g.glove ?? null, gloveCharges: g.gloveCharges ?? 0,
      kisses: g.kisses ?? 0, kits: g.kits ?? 0, upgrades: g.upgrades ?? {} };
  });
  const game = createGame({ world: lobby.world, n: lobby.n, seed, mode: "online-a", slots });
  if (auto) game.autoOn = true;   // tests only (TEST_AUTO): the core's autopilot plays the human slots
  return game;
}
const nameOf = s => (s.name ? `${s.name.adj}.${s.name.animal}` : null);   // the picked name's indices; each client words it in its own language

// a slot changes hands in a running game; `gear` (a join, or the first setGear of a kid who has none yet) puts his kisses, kits and glove into his Little One — a look or name
// change never touches his stock
const putGear = (l, g) => { l.glove = g.glove === "none" ? null : g.glove ?? null; l.gloveCharges = g.gloveCharges ?? 0; l.kisses = g.kisses ?? 0; l.kits = g.kits ?? 0; };
export const humanJoined = (game, i, s, { gear = false } = {}) => withGame(game, () => {
  const changed = setSlotKind(game, i, "player", { look: s.look, name: nameOf(s), upgrades: s.gear?.upgrades });
  if (gear) putGear(game.littles[i], s.gear ?? {});
  return changed;
});
// the level is over: what each human kid has left (kisses, kits, glove charges) goes back into his slot, so the next level of the room starts with it, not with what he brought
export function gearBack(game, lobby) {
  lobby.slots.forEach((s, i) => {
    const l = game.littles[i];
    if (!s || s.awayUntil !== null || !l || l.kind !== "player") return;
    s.gear = { ...(s.gear ?? {}), glove: l.glove ?? "none", gloveCharges: Math.max(0, l.gloveCharges), kisses: Math.max(0, l.kisses), kits: Math.max(0, l.kits) };
  });
}
export const humanGone = (game, i) => withGame(game, () => setSlotKind(game, i, "bot"));

// the inputs of one kid (SPEC-013 step 5): a message `input` carries the stick and the presses of the client's steps up to its `seq` — seq counts the kid's
// steps since the level began, so a message covers (the last seq .. seq] steps (1 when it comes every step, 2 at 30 messages a second). The Room plays them back one
// per game step, in order, so the server walks the kid exactly as the client predicted he would (the client replays the steps after `consumed`, the ackSeq of the
// snapshot). So the Room moves the kid by acknowledged steps ONLY: when the queue runs dry (a client with slow frames sends its steps in bursts) he stands still — a stick
// held on the Room past what the client has stepped would be movement the client cannot replay (a 250 ms frame gap made a 30 px error: SPEC-013 step 6). A queue longer than
// MAX_QUEUE steps (half a second: a long network burst) drops its oldest steps, which count as consumed (a runaway client does not build a delay for ever).
export const INPUT_MAX_STEPS = 8, INPUT_MAX_QUEUE = 30;
export class InputQueue {
  constructor(maxQueue = INPUT_MAX_QUEUE) { this.max = maxQueue; this.q = []; this.cur = null; this.rem = 0; this.first = false; this.last = 0; this.consumed = 0; }
  /** @param {{ seq: number, mx: number, my: number, kiss: boolean, kit: boolean, tiptoe: boolean }} m → false: stale (a seq not beyond the last) */
  push(m) {
    const n = m.seq - this.last;
    if (n <= 0) return false;
    const steps = Math.min(n, INPUT_MAX_STEPS);
    this.consumed += n - steps;                  // a long silence: only the last steps are played, the rest counts as passed
    this.last = m.seq;
    this.q.push({ mx: m.mx, my: m.my, tiptoe: m.tiptoe, kiss: m.kiss, kit: m.kit, n: steps });
    let queued = this.q.reduce((x, e) => x + e.n, 0) + this.rem;
    while (queued > this.max && this.q.length > 1) { const e = this.q.shift(); this.consumed += e.n; queued -= e.n; }
    return true;
  }
  /** the controls for the next game step: { mx, my, tiptoe, kiss, kit } or null (nothing to apply: stopped) */
  next() {
    if (this.rem === 0) { const e = this.q.shift(); if (e) { this.cur = e; this.rem = e.n; this.first = true; } }
    if (this.rem > 0) {
      this.rem--; this.consumed++;
      const e = this.cur, out = { mx: e.mx, my: e.my, tiptoe: e.tiptoe, kiss: this.first && e.kiss, kit: this.first && e.kit };
      this.first = false;
      return out;
    }
    return this.cur ? { mx: 0, my: 0, tiptoe: false, kiss: false, kit: false } : null;   // nothing to play: he stands (never walks on a stale stick)
  }
}
// one step's controls into the kid's input slot: the stick as given, the 💋 / 🩹 presses stay set until the step consumes them
export function applyControls(game, i, c) {
  const inp = game.inputs[slotName(i)];
  if (!inp || !c) return false;
  inp.mx = c.mx; inp.my = c.my; inp.tiptoe = c.tiptoe;
  inp.kiss ||= c.kiss; inp.kit ||= c.kit;
  return true;
}

export const stepGame = (game, dt = CFG.STEP) => step(game, dt);
export const isOver = game => game.phase === "won";

// ---------- snapshots ----------
const little = l => ({ i: l.id, x: r1(l.x), y: r1(l.y), d: r2(l.dir), st: l.state, k: l.kind === "player" ? 1 : 0, mv: l.moving ? 1 : 0, sp: r2(l.speedFrac), w: r1(l.walk),
  dn: r1(l.downTimer), rs: r2(l.rescue), dz: r1(l.dizzy), ha: r2(l.hugAnim), iv: l.invuln > 0 ? 1 : 0, fx: [r1(l.fx.boots), r1(l.fx.cloak), r1(l.fx.shield)], ks: l.kisses, kt: l.kits, gc: l.gloveCharges });
const big = b => ({ x: r1(b.x), y: r1(b.y), d: r2(b.dir), hp: b.hp, mhp: b.maxHp, st: b.state, mv: b.moving ? 1 : 0, w: r1(b.walk), stun: r1(b.stun), slip: r1(b.slip), sk: b.slipKind,
  bl: r1(b.blush), kd: b.kind ? 1 : 0, fl: r1(b.flash) });
const item = it => ({ id: it.id, k: it.kind, x: r1(it.x), y: r1(it.y), t: r1(it.t), lf: r1(it.life) });
const star = s => ({ id: s.id, x: r1(s.x), y: r1(s.y), t: r1(s.t), lf: r1(s.life) });
const kiss = k => ({ id: k.id, o: k.owner, x: r1(k.x), y: r1(k.y), dx: r2(k.dx), dy: r2(k.dy) });
const shot = s => ({ id: s.id, k: s.kind, x: r1(s.x), y: r1(s.y), dx: r2(s.dx), dy: r2(s.dy), by: s.by });

// the effect queue since the last snapshot, as the events a client plays: sfx names, pop keys (an I18N key and its arguments, never text), bursts,
// waves, hints and the economy events a client applies (coins, spent). At most MAX_EVENTS COSMETIC events per snapshot (the rest is dropped and counted in `lost`); the economy
// events (`game`) are never dropped: a coin or a spent kiss that vanished would be a wrong save
const MAX_EVENTS = 24;
const KEEP = new Set(["sfx", "pop", "burst", "wave", "shake", "mood", "hint"]);
export function drainEvents(game) {
  const fx = game.fx ? game.fx.splice(0) : [], out = [];
  let cosmetic = 0, lost = 0;
  for (const e of fx) {
    if (KEEP.has(e.type)) { if (cosmetic++ < MAX_EVENTS) out.push({ ...e, ...("x" in e ? { x: r1(e.x), y: r1(e.y) } : {}) }); else lost++; }
    else if (e.type === "game" && (e.e.type === "coins" || e.e.type === "spent")) { const { t, ...rest } = e.e; out.push({ type: "game", e: rest }); }
  }
  return { events: out, lost };
}

/** the common part of a snapshot (the Room adds each client's ackSeq) */
export function snapshotOf(game, tick, events, lost = 0) {
  const s = game.stats;
  return { type: "snapshot", tick, littles: game.littles.map(little), big: big(game.big), items: game.items.map(item), stars: game.bonusStars.map(star),
    kisses: game.kisses.map(kiss), shots: game.shots.map(shot),
    hud: { t: r1(s.time), hugs: s.hugs, hp: game.big.hp, mhp: game.big.maxHp, ph: game.phase },
    ...(game.trick ? { trick: trickSnap(game.trick) } : {}), events, ...(lost ? { lost } : {}) };
}
// the world trick's moving state, as little as the 3D needs it (the pieces themselves come from the level both sides build): puddles — who is wet; sprinklers — each head's phase;
// the truck — where it is; the bell — its phase and the rings; the waves — up and how far; the footprints — the prints made since the last snapshot. fz / mk: the freeze level and Dad's mark
// the footprints are sent as the prints made since the last snapshot of this game (the client keeps them and lets them age out like the core does): a whole trail would not fit
const printMemo = new WeakMap();
export function trickSnap(T) {
  const st = T.st ?? {};
  let o = {};
  if (T.name === "puddles") o = { wet: st.wet, loud: st.loud, bw: st.bigWet ? 1 : 0 };
  else if (T.name === "sprinklers") o = { ph: st.ph };
  else if (T.name === "truck") o = { x: r1(st.x), y: r1(st.y), dir: r2(st.dir), h: st.horizontal ? 1 : 0, sp: st.stopped ? 1 : 0 };
  else if (T.name === "bell") o = { ph: st.ph, rings: st.rings };
  else if (T.name === "waves") o = { up: st.up ? 1 : 0, k: r2(st.k ?? 0) };
  else if (T.name === "footprints") {
    const since = printMemo.get(T) ?? -1, fresh = (st.prints ?? []).filter(p => p.t > since);
    if (fresh.length) printMemo.set(T, fresh[fresh.length - 1].t);
    o = { p: fresh.map(p => [r1(p.x), r1(p.y), r2(p.t), p.id, r2(p.dir), p.side]) };
  }
  return { n: T.name, t: r1(T.t), st: o, fz: T.fx?.freeze ?? 0, mk: T.fx?.mark ?? "" };
}

// the owner's compact map (setProgress) as the core's progress, level choice … (above); the result of the level for each kid (AC 12): the level's facts, his own counts, and
// what his save gets — the OWNER: computeReward on his own progress (the map he sent) with the level's coins, his own hugs and the stars he picked up, and the world change
// (stars, the next level's unlock); everybody else: only the coins of his own hugs and the star coins he picked up — no stars, no unlocks, even when the level is open
// in his own save. `lines` are the coin lines to put into the save (the star coins are already in it: they were paid as they were picked up), `gain` the world change
// (the owner's only), `reward` what the result screen shows (the team's stars for everybody)
// the reward owner is pinned when the level STARTS (pinPlay → lobby.play): the crown may pass at once when the owner drops, the level's reward stays with the kid who started it — the
// same kid at the end (his slot holds his token hash, so a rejoin counts), on the map and the host entitlement of that moment; anybody else gets the guest rule
export const pinPlay = (lobby, entitlement = FULL) => ({ slot: lobby.owner, hash: lobby.owner === null ? null : lobby.slots[lobby.owner]?.tokenHash ?? null, map: lobby.map ?? null, entitlement });
export function resultOf(game, i, lobby = null) {
  const r = withGame(game, () => levelResult(game.phase === "won"));
  const { perSlot, ...level } = r, mine = perSlot[slotName(i)] ?? null;
  const base = { type: "result", slot: i, ...level, mine };
  if (!lobby || !level.win) return base;
  const stats = { ...level.stats, playerHugs: mine ? mine.hugs : 0, starCoins: mine ? mine.starCoins : 0 };
  const play = lobby.play ?? null, owner = !!play && play.hash !== null && play.slot === i && lobby.slots[i]?.tokenHash === play.hash;
  const entitlement = play?.entitlement ?? FULL;
  if (owner) {
    const c = computeReward(progressOfMap(play.map), { ...level, stats }, entitlement);
    return { ...base, owner: true, reward: c.reward, lines: c.lines, gain: levelOpenOnMap(play.map, level.world, level.n, entitlement) ? c.world : null };   // a gain only for a level that was open on the pinned map
  }
  const team = computeReward(freshProgress(), { ...level, stats }, entitlement).reward, hugs = (mine ? mine.hugs : 0) * REWARD.PER_HUG, sc = stats.starCoins;
  const parts = [...(hugs ? [{ reason: "hugs", amount: hugs }] : []), ...(sc ? [{ reason: "star", amount: sc }] : [])];
  return { ...base, owner: false, reward: { ...team, coins: hugs + sc, starCoins: sc, parts, newStars: 0, newBest: false, first: false, bonusUnlocked: false, worldOpened: null },
    lines: hugs ? [{ reason: "hugs", amount: hugs }] : [], gain: null };
}
// TEST HOOK (TEST_HOOKS=1 only; room.js): end the level now as a win with the given counts — hugs[i] hugs and stars[i] star pickups for kid i — so a test can check the
// rewards without playing a level
// tests only (TEST_HOOKS, the message _calm): a world that does nothing to the kid in `slot` — no items to pick up, the other kids at rest, Dad stunned for good — so a test can measure what the
// client predicts against what the Room plays without the Room's own pushes and contacts (those are corrections the client cannot know of, by design)
export function calmWorld(game, slot) {
  withGame(game, () => {
    game.items = []; game.itemCd = 1e9;
    game.safeZone = null;   // (a kiss cannot be thrown from the kids' house: a test that spends one needs the house to be no house)
    game.littles.forEach((l, i) => { if (i !== slot) { l.state = "rest"; l.restTimer = 1e9; l.moving = false; } });
    Object.assign(game.big, { stun: 1e6, stunFace: game.big.dir, stunTurn: 0, moving: false });
  });
}
export function forceWin(game, spec = {}) {
  withGame(game, () => {
    (spec.hugs ?? []).forEach((n, i) => { for (let k = 0; k < n; k++) { logEvent("hug", { who: i }); game.stats.hugs++; game.stats.playerHugs++; } });
    (spec.stars ?? []).forEach((n, i) => { for (let k = 0; k < n; k++) { logEvent("star", { who: i }); game.stats.starCoins += CFG.STAR_COINS; } });
    winNow();
  });
}
