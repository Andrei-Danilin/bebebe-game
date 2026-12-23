// SPEC-013: the Room's game — the headless core (src/core) made from the lobby, fed with the clients' inputs, and read back as the compact
// snapshots the clients draw from. No Workers API here (the core runs in Node too), so Node tests import it. The Room (room.js) owns the timer.
// Compactness (snapshot size): positions are rounded to a tenth of a pixel, every key is short, and only what a client draws is sent — the level
// itself is not (a client builds it from world + n with its own core, the same deterministic generator) and neither are the world trick's
// pieces (static: the same generator); the trick's moving state is a later step's decision (measure it first).
import { CELL, CFG, FULL, clamp, freeFind, joinFind, catchUpStep, moveSolidAt, spawnStar, actionPay, contestOf, encodeSnapshot, r1, computeReward, createGame, freshProgress, levelCoinsOf, levelOpenOnMap, levelResult, logEvent, loseSoon, progressOfMap, setSlotKind, splitOnlineReward, step, winNow, withGame } from "../../src/core/index.js";

export const slotName = i => "p" + (i + 1);

// a kid's gear as the core's slot and Little One fields (a missing field is none)
const gearFields = g => ({ glove: g.glove === "none" ? null : g.glove ?? null, gloveCharges: g.gloveCharges ?? 0, kisses: g.kisses ?? 0, kits: g.kits ?? 0 });
// the game of a lobby: the five Little One slots in order, a human in each slot a human holds (a dropped one's slot is a bot while he is away),
// a bot in every other; each kid spends his own gear (kisses, kits, glove charges: fields of his Little One, rules.js invOf — SPEC-013 step 5)
export function makeGame(lobby, { seed, auto = false, map = null } = {}) {
  const slots = lobby.slots.map((s, i) => {
    if (!s) return { slot: slotName(i), kind: "bot" };
    // SPEC-068: a kid who is away at Start is a bot for now but carries his gear (bots never spend it), so he has it when he is back
    const g = s.gear ?? {};
    return { slot: slotName(i), kind: s.awayUntil === null ? "player" : "bot", look: s.look, name: nameOf(s), ...gearFields(g), upgrades: g.upgrades ?? {} };
  });
  // SPEC-051: a boss level's coin rain is half on a replay: the host's map says whether he has won this level before (the pinned play's map, else the lobby's)
  const replay = !!(((map ?? lobby.play?.map ?? lobby.map)?.[lobby.world]?.won ?? 0) & (1 << (lobby.n - 1)));
  // SPEC-076: the kids who said in their hello what stickers they own (and are here now) each get their own copy of the level's find
  const findSlots = Object.fromEntries(lobby.slots.flatMap((s, i) => (s && s.awayUntil === null && s.finds ? [[slotName(i), s.finds]] : [])));
  const game = createGame({ world: lobby.world, n: lobby.n, seed, mode: "online-a", slots, replay, findSlots });
  lobby.slots.forEach((s, i) => { if (s) game.littles[i].kid = s.joined; });   // whose counts the slot holds (takeSlot)
  if (auto) game.autoOn = true;   // tests only (TEST_AUTO): the core's autopilot plays the human slots
  return game;
}
const nameOf = s => (s.name ? `${s.name.adj}.${s.name.animal}` : null);   // the picked name's indices; each client words it in its own language

// a slot changes hands in a running game; `gear` (a join, or the first setGear of a kid who has none yet) puts his kisses, kits and glove into his Little One — a look or name
// change never touches his stock
const putGear = (l, g) => Object.assign(l, gearFields(g));
// a slot passes to another kid than the one whose counts it holds: his start here; the last one's rain coins and the events still to be sent are not his
function takeSlot(game, i, s) {
  const l = game.littles[i];
  if (l.kid === s.joined) return;
  Object.assign(l, { kid: s.joined, countFrom: game.eventSeq ?? 0 });
  if (game.rain) game.rain.got[l.slot] = 0;
  if (game.fx) game.fx = game.fx.filter(e => !(e.type === "game" && e.e.slot === l.slot));
}
export const humanJoined = (game, i, s, { gear = false } = {}) => withGame(game, () => {
  takeSlot(game, i, s);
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
// SPEC-076: the stickers follow the kids who come and go during a level (the client of a kid who arrives places his own copy when he starts drawing, so the Room must hold the same one)
export const findJoined = (game, i, s) => withGame(game, () => joinFind(slotName(i), s.finds));
export const findFreed = (game, i) => withGame(game, () => freeFind(slotName(i)));

// the inputs of one kid (SPEC-013 step 5): a message `input` carries the stick and the presses of the client's steps up to its `seq` — seq counts the kid's
// steps since the level began, so a message covers (the last seq .. seq] steps (1 when it comes every step, 2 at 30 messages a second). The Room plays them back one
// per game step, in order, so the server walks the kid exactly as the client predicted he would (the client replays the steps after `consumed`, the ackSeq of the
// snapshot). So the Room moves the kid by acknowledged steps ONLY: when the queue runs dry (a client with slow frames sends its steps in bursts) he stands still — a stick
// held on the Room past what the client has stepped would be movement the client cannot replay (a 250 ms frame gap made a 30 px error: SPEC-013 step 6). A queue longer than
// MAX_QUEUE steps (half a second: a long network burst) drops its oldest steps, which count as consumed (a runaway client does not build a delay for ever).
export const INPUT_MAX_STEPS = 8, INPUT_MAX_QUEUE = 30;
export class InputQueue {
  constructor(maxQueue = INPUT_MAX_QUEUE) {
    this.max = maxQueue; this.q = []; this.cur = null; this.rem = 0; this.first = false; this.last = 0; this.consumed = 0; this.starved = 0; this.starvedTotal = 0; this.played = 0;
    // SPEC-062: the adaptive part — the Room's step clock (tick), the gaps between this kid's messages in steps over the last CFG.ONLINE.QUEUE_WINDOW s, the target they give, the budget of extra steps,
    // and whether the queue is refilling (it ran dry: nothing is played until the target is there again)
    // SPEC-096: `shrunk` — the clock of the last time the target went up or down (it comes down one step per QUEUE_DECAY_S, never at once)
    this.clock = 0; this.lastPush = -1; this.shrunk = 0; this.gaps = /** @type {{ at: number, bucket: number }[]} */ ([]); this.hist = new Array(CFG.ONLINE.QUEUE_MAX + 2).fill(0);   // (hist: how many gaps of each size 0…QUEUE_MAX + 1 are in the window: the percentile needs no sort)
     this.tgt = CFG.ONLINE.INPUT_STEPS; this.credit = CFG.ONLINE.CATCHUP_BURST; this.waiting = true;
  }
  /** SPEC-062: the steps waiting to be played (the network panel's "queue depth") */
  depth() { return this.q.reduce((x, e) => x + e.n, 0) + this.rem; }
  /** SPEC-062: the steps the Room had no input for since the last call (the kid stood still on the Room for them) */
  takeStarved() { const n = this.starved; this.starved = 0; return n; }
  /** one game step of the Room passed (feedInput calls it): the clock the arrival gaps are counted in */
  tick() { this.clock++; }
  /** SPEC-062 / SPEC-096: the depth this kid's queue should keep, in steps, from 0 to QUEUE_MAX (before QUEUE_MIN_GAPS gaps are known: the nominal gap, INPUT_STEPS) */
  target() { return this.tgt; }
  /** SPEC-096: what the gaps of the last QUEUE_WINDOW s ask for — their QUEUE_PCT percentile plus QUEUE_JITTER_K times their spread (a steady stream asks for its own gap, a jumpy one for the longest stall it has) */
  wanted() {
    const n = this.gaps.length, rank = Math.ceil(CFG.ONLINE.QUEUE_PCT * n);
    let sum = 0, pct = -1, cum = 0;
    this.hist.forEach((h, b) => { sum += h * b; if (pct < 0 && (cum += h) >= rank) pct = b; });
    const mean = sum / n, spread = Math.sqrt(this.hist.reduce((v, h, b) => v + h * (b - mean) ** 2, 0) / n);
    return clamp(Math.ceil(pct + CFG.ONLINE.QUEUE_JITTER_K * spread - 1e-9), 0, CFG.ONLINE.QUEUE_MAX);   // (the 1e-9: a spread of 0 that float error makes 1e-15 must not ask for one more step)
  }
  noteArrival() {
    if (this.lastPush >= 0) {
      const bucket = Math.min(this.clock - this.lastPush, CFG.ONLINE.QUEUE_MAX + 1);   // (a gap over QUEUE_MAX clamps the target at QUEUE_MAX anyway)
      this.gaps.push({ at: this.clock, bucket }); this.hist[bucket]++;
      const from = this.clock - Math.round(CFG.ONLINE.QUEUE_WINDOW / CFG.STEP);
      while (this.gaps.length && this.gaps[0].at < from) this.hist[this.gaps.shift().bucket]--;
      if (this.gaps.length >= CFG.ONLINE.QUEUE_MIN_GAPS) {                              // (a second of gaps before the percentile means anything) up at once, down one step per QUEUE_DECAY_S
        const want = this.wanted();
        if (want >= this.tgt) { this.tgt = want; this.shrunk = this.clock; }
        else if (this.clock - this.shrunk >= Math.round(CFG.ONLINE.QUEUE_DECAY_S / CFG.STEP)) { this.tgt--; this.shrunk = this.clock; }
      }
    }
    this.lastPush = this.clock;
  }
  /** @param {{ seq: number, mx: number, my: number, kiss: boolean, kit: boolean, tiptoe: boolean }} m → false: stale (a seq not beyond the last) */
  push(m) {
    const n = m.seq - this.last;
    if (n <= 0) return false;
    const steps = Math.min(n, INPUT_MAX_STEPS);
    this.consumed += n - steps;                  // a long silence: only the last steps are played, the rest counts as passed
    this.last = m.seq;
    this.noteArrival();
    this.q.push({ mx: m.mx, my: m.my, tiptoe: m.tiptoe, kiss: m.kiss, kit: m.kit, n: steps });
    let queued = this.q.reduce((x, e) => x + e.n, 0) + this.rem;
    while (queued > this.max && this.q.length > 1) {
      const e = this.q.shift(), next = this.q[0];
      this.consumed += e.n; queued -= e.n;
      next.kiss ||= e.kiss; next.kit ||= e.kit;   // a press is not lost with its steps
    }
    return true;
  }
  /** a step with no input to play: counted (per snapshot for the panel, per level for the log); he does not move (never walks on a stale stick). null before his first input (the level has only begun) */
  idle() {
    if (!this.cur) return null;
    this.starved++; this.starvedTotal++;
    return { mx: 0, my: 0, tiptoe: false, kiss: false, kit: false };
  }
  /** the controls for the next game step: { mx, my, tiptoe, kiss, kit } — the next step of his queue, or (nothing to play) idle() */
  next() {
    if (this.rem === 0) { const e = this.q.shift(); if (e) { this.cur = e; this.rem = e.n; this.first = true; } }
    if (this.rem > 0) {
      this.rem--; this.consumed++; this.played++;   // played: steps really walked (consumed also counts the ones shed from a too long queue)
      const e = this.cur, out = { mx: e.mx, my: e.my, tiptoe: e.tiptoe, kiss: this.first && e.kiss, kit: this.first && e.kit };
      this.first = false;
      return out;
    }
    return this.idle();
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

// SPEC-062: the lag compensation — the Room keeps where Dad was at each of the last REWIND_KEEP_MS ms (x, y, dir after every step) and, when it judges a hug or a push of kid i, looks at Dad
// as that kid saw him: the kid's view delay ago (rewindMs). Pure data, no Workers API (Node tests import it)
export class DadTrail {
  constructor(keepMs = CFG.ONLINE.REWIND_KEEP_MS) { this.max = Math.ceil(keepMs / 1000 / CFG.STEP) + 1; this.list = []; }
  /** Dad after a step: call once per game step, after it */
  push(b) { this.list.push({ x: b.x, y: b.y, dir: b.dir }); if (this.list.length > this.max) this.list.shift(); }
  /** Dad as he was `ms` ago (at least one step), or the oldest kept; null when nothing is recorded yet */
  at(ms) {
    if (!this.list.length) return null;
    const k = Math.max(1, Math.round(ms / 1000 / CFG.STEP));
    return this.list[Math.max(0, this.list.length - k)];
  }
}
// how long ago a kid saw Dad when the Room plays his step: his picture was half a round trip old when it arrived and he draws the others INTERP_MS behind that, and his step took half a round trip
// to reach the Room and waited `depth` steps in his queue — so (CFG.ONLINE.REWIND_RTT_SHARE × round trip) + the delay he draws the others behind + the queue, never more than REWIND_CAP_MS. SPEC-096: that delay is the `view` his client reports (it grows with the stalls of his network, INTERP_MS at least); a client that
// reports none (an older one) is drawn INTERP_MS behind
export const rewindMs = (rtt = 0, depth = 0, view = CFG.ONLINE.INTERP_MS) => Math.min(CFG.ONLINE.REWIND_CAP_MS, rtt * CFG.ONLINE.REWIND_RTT_SHARE + clamp(view, CFG.ONLINE.INTERP_MS, CFG.ONLINE.INTERP_MAX_MS) + depth * CFG.STEP * 1000);

// the Room's hook (game.rewind, rules.js checkContacts): Dad as kid l saw him — his view delay ago, from `trail`; `rttOf(slotIndex)` → his smoothed round trip or undefined (then just INTERP_MS),
// `depthOf(slotIndex)` → the steps waiting in his queue, `viewOf(slotIndex)` → his reported view delay or undefined; a bot gets null (Dad as he is)
export const lagCompensate = (game, trail, rttOf, depthOf = () => 0, viewOf = () => undefined) => { game.rewind = l => (l.kind === "player" ? trail.at(rewindMs(rttOf(l.id) ?? 0, depthOf(l.id) ?? 0, viewOf(l.id))) : null); };
// the next step's controls of kid i from his queue (SPEC-062). The Room plays one step per game step, so a backlog in a kid's queue (a client hitch, a burst on the network) would delay every one of
// his actions for good, and a queue that runs dry stands him still. Adaptive, per kid (q.target(): the QUEUE_PCT percentile of the gaps between his messages in steps plus QUEUE_JITTER_K spreads of them, 0…QUEUE_MAX; SPEC-096):
//   - a queue that ran dry is refilled before anything is played again: it waits until it holds a small cushion, QUEUE_RESUME messages (the target if that is less), and fills up to the target as it plays (counted as starved steps; the long wait for the whole target cost more starved steps than it saved);
//   - a queue over target + CATCHUP_SLACK (one message) is played down with one extra step of his per game step — the core's catchUpStep, which moves him as the client's replay moves him and does
//     nothing when the core would not move players this step — until it is at the target. The extra steps are a budget (CATCHUP_RATE a second, CATCHUP_BURST saved up): a client that sends
//     steps faster than real time gains 10 % at most, never twice the speed.
// adapt false (CFG.ONLINE.QUEUE_ADAPT 0, or a test server's TEST_NO_CATCHUP): one step per game step, whatever is in the queue
export function feedInput(game, i, q, adapt = CFG.ONLINE.QUEUE_ADAPT > 0) {
  q.tick();
  if (!adapt) return applyControls(game, i, q.next());
  q.credit = Math.min(CFG.ONLINE.CATCHUP_BURST, q.credit + CFG.ONLINE.CATCHUP_RATE * CFG.STEP);
  const target = q.target();
  // (a client gone quiet — a card over his level, a background tab — never brings the target: after QUEUE_MAX steps without a message the steps that are there are played, a press in them included)
  if (q.waiting) { if (q.depth() >= Math.max(1, Math.min(target, CFG.ONLINE.QUEUE_RESUME * CFG.ONLINE.INPUT_STEPS)) || (q.depth() > 0 && q.clock - q.lastPush > CFG.ONLINE.QUEUE_MAX)) q.waiting = false; else return applyControls(game, i, q.idle()); }
  if (q.depth() > target + CFG.ONLINE.CATCHUP_SLACK && q.credit >= 1) {
    q.credit -= 1;
    const c = q.next();
    if (c && applyControls(game, i, c)) catchUpStep(game, i);
  }
  if (q.depth() === 0) { q.waiting = true; return applyControls(game, i, q.idle()); }
  return applyControls(game, i, q.next());
}

export const stepGame = (game, dt = CFG.STEP) => step(game, dt);
export const isOver = game => game.phase === "won" || game.phase === "lost";   // SPEC-110: a lost level (the team's 3rd rest) ends the room's game too

// ---------- snapshots ----------
// the encoders are core/snapshot.js (the client decodes with the same file); the Room adds the events and each client's ackSeq
// the effect queue since the last snapshot, as the events a client plays: sfx names, pop keys (an I18N key and its arguments, never text), bursts,
// waves, hints. At most MAX_EVENTS COSMETIC events per snapshot (the rest is dropped and counted in `lost`). SPEC-113: the economy events a client applies (coins, spent) are not in the snapshot:
// they come back as `econ` (`{ slot: index, e }`), which the Room keeps for the kid until he acknowledges them — a coin or a spent kiss that vanished would be a wrong save
const MAX_EVENTS = 24;
const KEEP = new Set(["sfx", "pop", "burst", "wave", "shake", "mood", "hint"]);
const slotIndex = name => Number(name.slice(1)) - 1;
export function drainEvents(game) {
  const fx = game.fx ? game.fx.splice(0) : [], out = [], econ = [];
  let cosmetic = 0, lost = 0;
  for (const e of fx) {
    if (KEEP.has(e.type)) { if (cosmetic++ < MAX_EVENTS) out.push({ ...e, ...("x" in e ? { x: r1(e.x), y: r1(e.y) } : {}) }); else lost++; }
    else if (e.type === "game" && (e.e.type === "coins" || e.e.type === "spent")) { const { t, ...rest } = e.e; econ.push({ slot: slotIndex(rest.slot), e: rest }); }
  }
  return { events: out, econ, lost };
}
// SPEC-113: the highest step number (`seq`) a client can honestly have reached `elapsedMs` after the level began — a clock that runs a little fast gets SEQ_SLACK steps of grace; a larger one is not
// a kid (a wrong or hostile number freezes only its sender, so it is ignored)
export const seqCeiling = (elapsedMs, speed = 1) => Math.ceil(elapsedMs / 1000 * speed / CFG.STEP) + CFG.ONLINE.SEQ_SLACK;

// SPEC-076: the stickers kids took since the last snapshot — the core logs each as an economy event; the Room tells everybody in a `found` message of its own (the snapshots carry no `found`)
export const foundEvents = game => (game.fx ?? []).filter(e => e.type === "game" && e.e.type === "found").map(e => ({ slot: slotIndex(e.e.slot), id: e.e.id }));

// SPEC-113: the part of a tick's snapshot every kid gets is made into text once; each kid's message is its own head (`ackSeq`, and `q` for the network panel) and that text — the same JSON as
// JSON.stringify({ type, tick, ackSeq, q?, ...rest }), key order included
export function snapshotText(snap) {
  const { type, tick, ...rest } = snap, common = JSON.stringify(rest);
  const head = `{"type":${JSON.stringify(type)},"tick":${tick},"ackSeq":`, tail = common === "{}" ? "}" : "," + common.slice(1);
  return (ackSeq, q = null) => head + ackSeq + (q ? `,"q":${JSON.stringify(q)}` : "") + tail;
}

/** the common part of a snapshot (the Room adds each client's ackSeq) */
export const snapshotOf = encodeSnapshot;

// the result of the level for each kid (SPEC-013, SPEC-046): the level's facts, his own counts, and what his save gets.
//  - the OWNER (pinned at Start: pinPlay → lobby.play, the kid who started the level, the same kid at the end — his slot holds his token hash, so a rejoin counts): computeReward on his
//    own pinned map gives the level's coins (levelCoinsOf), his stars and the next level (`gain`); splitOnlineReward turns them into the pool every friend adds to and the share the
//    friends get (CFG.ONLINE). `coins` { level, bonus, toFriends, hugs, total } is his piggy bank's gain from the result, `lines` its ledger lines.
//  - a FRIEND (every other human in the room at the end: connected, or away within his REJOIN_TIME; bots and removed kids are no friends): `coins` { share, hugs, total }, no stars, no unlocks,
//    even when the level is open in his own save.
//  - the star coins every kid picked up are already in his save (paid as picked up) and are not in `coins`. `reward` is what the result screen draws (the team's stars for everybody).
//  - the owner away or gone: away within REJOIN_TIME → his result is built the same (the Room holds it for his return); gone for good → no owner reward and no level coins for anybody.
//  - `opened` { world, n, by } is what the win opened for the room (the next level, or the first of the next world); `by` is the owner's slot. Display only: only the owner's `gain` changes a save.
const ACTION_LINES = Object.freeze(["hugs", "rescues", "lastHug", "badges"]);   // SPEC-109: the lines a kid's own actions pay, in the order of the win screen
const here = (s, now) => !!s && (s.awayUntil === null || s.awayUntil > now);
// SPEC-110: the result of a lost level for one kid: what leaving early pays (computeReward's loss: his hugs and rescues as lines; the star coins were paid as picked up), no owner, no gain, nothing opened.
// `base` is the result's common part (a slot's message with his counts in `mine`)
function lostResult(base, level) {
  const m = base.mine, stats = { ...level.stats, playerHugs: m ? m.hugs : 0, playerRescues: m ? m.rescues : 0, lastHugs: 0, badges: 0, starCoins: m ? m.starCoins : 0, rainCoins: 0 };
  const { reward, lines } = computeReward(freshProgress(), { ...level, stats });
  const coins = { hugs: 0, ...Object.fromEntries(lines.map(ln => [ln.reason, ln.amount])), total: lines.reduce((s, ln) => s + ln.amount, 0) };
  return { ...base, owner: false, host: null, friends: 0, coins, lines, opened: null, gain: null, reward: { ...reward, worldOpened: null } };
}
export const pinPlay = (lobby, entitlement = FULL) => ({ slot: lobby.owner, hash: lobby.owner === null ? null : lobby.slots[lobby.owner]?.tokenHash ?? null, map: lobby.map ?? null, entitlement });
/**
 * @param {any} game @param {any} lobby @param {{ id?: number, now?: number }} [o]
 * @returns {{ results: any[], owner: null | { slot: number, hash: string, gain: any, opened: any, entitlement: string, split: any } }} results[i] is slot i's message (the Room sends the ones of kids in the room)
 */
export function resultsOf(game, lobby, { id = 0, now = Date.now() } = {}) {
  const count = lobby.slots.length, slots = Array.from({ length: count }, (_, i) => i);
  // the kids of the room (here): their counts are their own actions, and they are paid
  const paidSlots = new Set(slots.filter(i => here(lobby.slots[i], now)).map(slotName));
  const r = withGame(game, () => levelResult(game.phase === "won", l => paidSlots.has(l.slot)));   // (a game that ends is won or lost: SPEC-110)
  const { perSlot, contest: _core, ...level } = r;
  const base = i => ({ type: "result", id, slot: i, ...level, mine: perSlot[slotName(i)] ?? null });
  if (!level.win) return { results: slots.map(i => lostResult(base(i), level)), owner: null };   // SPEC-110: a lost level pays every kid as leaving early; it opens nothing
  // SPEC-109: the contest — every kid of the level takes part (the bots too); the kids of the room are paid, a bot's badge is shown only
  const contest = contestOf(perSlot, s => paidSlots.has(s));
  const badgesOf = i => contest.rows.find(q => q.slot === slotName(i))?.badges.length ?? 0;
  const play = lobby.play ?? null, entitlement = play?.entitlement ?? FULL;
  const ownerSlot = play && play.hash !== null && here(lobby.slots[play.slot], now) && lobby.slots[play.slot].tokenHash === play.hash ? play.slot : null;
  const friends = slots.filter(i => i !== ownerSlot && here(lobby.slots[i], now)).length;
  const statsOf = i => { const m = perSlot[slotName(i)]; return { ...level.stats, playerHugs: m ? m.hugs : 0, playerRescues: m ? m.rescues : 0, lastHugs: m ? m.lastHugs : 0, badges: badgesOf(i), starCoins: m ? m.starCoins : 0, rainCoins: m ? m.rainCoins ?? 0 : 0 }; };
  const rainOf = i => (perSlot[slotName(i)] ? perSlot[slotName(i)].rainCoins ?? 0 : 0);   // SPEC-051: the coin rain's coins each kid collected himself: his own, never in the share
  const payOf = i => { const s = statsOf(i); return actionPay({ hugs: s.playerHugs, rescues: s.playerRescues, lastHugs: s.lastHugs, badges: s.badges }); };   // SPEC-109: a kid's coins for his actions, per line
  const team = computeReward(freshProgress(), { ...level, contest, stats: level.stats }, entitlement).reward;   // the team's stars, for the screens of the friends
  let oc = null, split = null, owner = null;
  if (ownerSlot !== null) {
    oc = computeReward(progressOfMap(play.map), { ...level, contest, stats: statsOf(ownerSlot) }, entitlement);
    split = splitOnlineReward({ levelCoins: levelCoinsOf(oc.reward), friends, share: lobby.share ?? CFG.ONLINE.SHARE_DEFAULT });
  }
  const open = ownerSlot !== null && levelOpenOnMap(play.map, level.world, level.n, entitlement), gain = open ? oc.world : null;
  let opened = null;
  if (gain && ownerSlot !== null) {
    if (gain.unlocked > progressOfMap(play.map).worlds[gain.name].unlocked) opened = { world: gain.name, n: gain.unlocked, by: ownerSlot };
    else if (oc.reward.worldOpened) opened = { world: oc.reward.worldOpened, n: 1, by: ownerSlot };
  }
  if (ownerSlot !== null) owner = { slot: ownerSlot, hash: play.hash, gain, opened, entitlement, split };
  const results = slots.map(i => {
    const pay = payOf(i), actions = Object.values(pay).reduce((x, y) => x + y, 0), m = base(i), starCoins = statsOf(i).starCoins;
    const line = (reason, amount) => (amount > 0 ? [{ reason, amount }] : []), part = (reason, amount) => (amount ? [{ reason, amount }] : []);
    const actionLines = ACTION_LINES.flatMap(r => line(r, pay[r])), actionParts = ACTION_LINES.flatMap(r => part(r, pay[r]));
    const actionCoins = Object.fromEntries(ACTION_LINES.filter(r => r === "hugs" || pay[r]).map(r => [r, pay[r]]));   // (the hugs always, the others when not 0)
    if (i === ownerSlot) {
      const rain = rainOf(i), toFriends = split.each * friends, coins = { level: levelCoinsOf(oc.reward), bonus: split.bonusCoins, toFriends, ...actionCoins, ...(rain ? { rain } : {}), total: split.owner + actions + rain };
      const parts = [...part("onlineLevel", coins.level), ...part("onlineBonus", coins.bonus), ...part("onlineToFriends", -toFriends), ...actionParts, ...part("rain", rain)];
      return { ...m, owner: true, host: ownerSlot, friends, coins, lines: [...line("onlineLevel", split.owner), ...actionLines, ...line("rain", rain)], opened, gain,
        reward: { ...oc.reward, parts, coins: coins.total, starCoins } };
    }
    const rain = rainOf(i), share = split ? split.each : 0, coins = { share, ...actionCoins, ...(rain ? { rain } : {}), total: share + actions + rain };
    return { ...m, owner: false, host: ownerSlot, friends, coins, lines: [...line("onlineShare", share), ...actionLines, ...line("rain", rain)], opened, gain: null,
      reward: { ...team, coins: coins.total, starCoins, parts: [...part("onlineShare", share), ...actionParts, ...part("rain", rain)], newStars: 0, newBest: false, first: false, bonusUnlocked: false, worldOpened: null } };
  });
  return { results, owner };
}
// tests only: what a level's play left behind — hugs[i] hugs, rescues[i] rescues, stars[i] star pickups of kid i, as the events and counts the result reads
function logCounts(game, spec) {
  const times = (n, fn) => { for (let k = 0; k < Math.min(n, CFG.ONLINE.RESULT_LINE_MAX); k++) fn(); }, kind = i => (game.littles[i]?.kid === undefined ? "bot" : "player");   // (a kid's counts are his, away or not)
  (spec.hugs ?? []).forEach((n, i) => times(n, () => { logEvent("hug", { who: i, kind: kind(i) }); game.stats.hugs++; game.stats.playerHugs++; }));
  (spec.rescues ?? []).forEach((n, i) => times(n, () => { logEvent("rescued", { who: i, by: kind(i), helper: i }); game.stats.playerRescues++; }));
  (spec.stars ?? []).forEach((n, i) => times(n, () => { logEvent("star", { who: i }); game.stats.starCoins += CFG.STAR_COINS; }));
}
// TEST HOOK (TEST_HOOKS=1 only; room.js): the players' 3rd rest now — the loss beat starts, the level is lost after CFG.LOSE_BEAT s (SPEC-110); `spec` as forceWin's; only in a level that is being played
export function forceLoss(game, spec = {}) {
  if (game.phase !== "play") return;
  withGame(game, () => { logCounts(game, spec); game.stats.rests = game.stats.playerRests = CFG.REST_LIMIT; loseSoon(); });
}
// TEST HOOK (TEST_HOOKS=1 only; room.js): end the level now as a win with the given counts — hugs[i] hugs, rescues[i] rescues, stars[i] star pickups for kid i, `last`: the kid whose hug took the last heart — so a test can check the
// rewards without playing a level
// tests only (TEST_HOOKS, the message _calm): a world that does nothing to the kid in `slot` — no items to pick up, the other kids at rest, Dad stunned for good — so a test can measure what the
// client predicts against what the Room plays without the Room's own pushes and contacts (those are corrections the client cannot know of, by design)
export function calmWorld(game, slot) {
  withGame(game, () => {
    game.items = []; game.itemCd = 1e9;
    game.safeZone = null;   // (a kiss cannot be thrown from the kids' house: a test that spends one needs the house to be no house)
    game.littles.forEach((l, i) => { if (i !== slot) { l.state = "rest"; l.restTimer = 999; l.moving = false; } });
    Object.assign(game.big, { stun: 1e6, stunFace: game.big.dir, stunTurn: 0, moving: false });
  });
}
// tests only (TEST_HOOKS, the message _star): a bonus star `dx`, `dy` px from where the kid in `slot` stands, so a test can walk onto one and watch the pickup on his screen and on the Room
// → the star, or null when there is no such kid or the place is outside the map or inside something solid (a wall, a house, water): a star nobody can walk onto is a mistake of the test, and the
// Room says so (error "badStar") instead of placing it
export function dropStar(game, slot, { dx = 0, dy = 0 } = {}) {
  return withGame(game, () => {
    const l = game.littles[slot];
    if (!l || moveSolidAt(l.x + dx, l.y + dy)) return null;
    return spawnStar(l.x + dx, l.y + dy);
  });
}
// tests only (TEST_HOOKS, the message _findHere, SPEC-076): the kid in `slot` stands on the cell of the level's sticker → true when he has one to take (his copy is open)
export function warpToFind(game, slot) {
  const f = game.find, l = game.littles[slot];
  if (!f || !l || !f.parts || f.parts[slotName(slot)] !== "open") return false;
  Object.assign(l, { x: (f.cell.x + 0.5) * CELL, y: (f.cell.y + 0.5) * CELL, state: "ok", dizzy: 0, hugAnim: 0 });
  return true;
}
export function forceWin(game, spec = {}) {
  withGame(game, () => {
    logCounts(game, spec);
    if (spec.last !== undefined) { logEvent("hug", { who: spec.last, kind: "player", last: true }); game.stats.hugs++; game.stats.playerHugs++; game.stats.lastHugs++; }   // SPEC-109: kid `last` took the last heart
    winNow();
    // SPEC-051: a boss level starts its coin rain (the level is over after it): `rain[i]` coins taken by kid i at once, the rain itself plays on (`rainNow`: end it now)
    if (game.rain) {
      (spec.rain ?? []).forEach((n, i) => { const slot = slotName(i); for (let k = 0; k < n; k++) { game.rain.got[slot] += CFG.RAIN.VALUE; game.stats.rainCoins += CFG.RAIN.VALUE; } });
      if (spec.rainNow) { game.rain.t = CFG.RAIN.TIME; step(game, CFG.STEP); }
    }
  });
}
