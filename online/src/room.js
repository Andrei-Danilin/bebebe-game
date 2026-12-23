// The Room Durable Object — one per room code. It holds the lobby (five kid slots, the owner, the choices), runs the game while a level
// is played, and sleeps otherwise (WebSocket Hibernation API; no timer in the lobby).
//   lobby    written to storage at once on every real event (join, leave, start, end) and, for a kid's choices, through the gate; restored after a restart or an eviction.
//            A slot is null (a bot plays it) or { name, look, gear, entitlement, joined, tokenHash, awayUntil }: awayUntil null = connected, a number = dropped and
//            waiting for his token until then (REJOIN_TIME).
//   tokens   the session token a kid gets in `welcome` lives only in his client; the Room keeps its SHA-256 only (tokenHash, not in the socket attachment), so a rejoin survives an eviction. Never a device id (RR-56).
//   play     `start` (owner) makes the core game (sim.js) and steps it at CFG.STEP from a timer; a snapshot goes out at CFG.ONLINE.SNAP_HZ; at the end a `result` per kid
//            (kept in lobby.held for a kid who is away until his token comes back) and the Room is a lobby again. When the last connected kid drops, the level stands still
//            (waitFrom; the timer goes on, so the Room keeps the game) until a kid is in the room again, and ends without results when no slot is left to wait for.
//   alarms   one Durable Object alarm at the earliest of: a dropped slot's expiry, the empty / idle room's end, the end of a level nobody plays, the lease renewal, the held-back lobby write.
//   storage  a write or an alarm the platform refuses never throws out of a handler (store(); alarm() throws when its re-plan is refused, so the platform runs it again): logged once
//            (room_degraded), the Room goes on from memory; only a creation and a share change that was written at once are refused, with `busy`.
import { DurableObject } from "cloudflare:workers";
import { CFG } from "../../src/core/config.js";
import { Attachments, DO_ERRORS, TokenBucket, WriteGate, hookThrows, sha256Hex, testNum } from "./limits.js";
import { log } from "./log.js";
import { canHost, levelOpenOnMap, levelSignature, mapAfterGain } from "../../src/core/index.js";
import { INPUT_PREFIX, OWNER_TYPES, PROTOCOL, compatVerdict, errorMsg, parseClientMessage, serverCompat } from "./protocol.js";
import { DadTrail, InputQueue, calmWorld, drainEvents, dropStar, forceLoss, forceWin, foundEvents, gearBack, humanGone, humanJoined, feedInput, findFreed, findJoined, isOver, lagCompensate, makeGame, pinPlay, resultsOf, seqCeiling, slotName, snapshotOf, snapshotText, stepGame, warpToFind } from "./sim.js";

const TIMER_MS = 16;                 // the game timer's period; the steps are counted from the elapsed time, so a late timer catches up (up to MAX_CATCHUP steps)
const MAX_ELAPSED = 0.25;             // one timer call accounts for at most this much real time (a longer stall is dropped)
const MAX_CATCHUP = Math.ceil(MAX_ELAPSED / CFG.STEP);   // = 15 steps: the stall limit above and the steps per call agree — a Room that stalls 130 ms must not lose the time (its kids' queues would grow and shed steps the clients had already walked: SPEC-013 step 6)
const SNAP_EVERY = Math.max(1, Math.round(1 / CFG.STEP / CFG.ONLINE.SNAP_HZ));   // steps per snapshot: 60 / 30 = 2
const STATS_FLUSH_MS = 5000;         // counters for Stats (GET /metrics) are sent in batches this far apart (a test server may shorten it: TEST_STATS_FLUSH_MS)
const FORCE_END = { _win: forceWin, _lose: forceLoss };   // TEST_HOOKS: the messages that end the level now with given counts (sim.js)
// TEST_HOOKS: `_stall` stops the step loop and the level stays (only the alarm can end it, SPEC-072); `_resume` starts it again
const LOOP_HOOKS = { _stall: "stopLoop", _resume: "startLoop" };
const REPORT_REFRESH_MS = 5 * 60_000;  // a room that has not reported for this long reports again at its next change (Stats prunes rooms silent for IDLE_ROOM_TTL + EMPTY_ROOM_TTL)
const ALARM_SLACK_MS = 50;           // an alarm may run a hair before the time it was set for
const WIPE_RETRY_MS = 60_000;        // a closed room whose rows the platform would not delete asks again this far on (SPEC-072)
const PLAY_TYPES = ["input", "econAck", "resultAck", "foundAck", "netdebug"];   // sent by a playing kid, many times a second: they change no lobby choice (takePlay)

// a random string of crypto bytes in URL-safe base64 (24 bytes = 32 characters): tokens, owner keys
function randomString() {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_");
}
const sendText = (ws, text) => { try { ws.send(text); } catch { /* the socket is gone: its close handler cleans up */ } };
const send = (ws, msg) => sendText(ws, JSON.stringify(msg));
// SPEC-078: Dad's accessory (`dadExtra` of a look) is the host's: the roomState tells it of the owner's slot only (the clients read only that one; the others' stays in the Room until the crown comes to them)
function shownLook(look, owner) {
  if (!look || owner || look.dadExtra === undefined) return look;
  const rest = { ...look };
  delete rest.dadExtra;
  return rest;
}
// the times (seconds), from CFG; a test server (TEST_HOOKS=1, never set in wrangler.toml) may shorten them and speed the game up
function timing(env) {
  const o = CFG.ONLINE, t = env.TEST_HOOKS === "1", num = (name, dflt) => testNum(env, name, dflt);
  return { rejoin: num("TEST_REJOIN_TIME", o.REJOIN_TIME), empty: num("TEST_EMPTY_TTL", o.EMPTY_ROOM_TTL), idle: num("TEST_IDLE_TTL", o.IDLE_ROOM_TTL),
    renew: o.LEASE_RENEW_S, playIdle: num("TEST_PLAY_IDLE_TTL", o.PLAY_IDLE_TTL), playMax: num("TEST_PLAY_MAX", o.PLAY_MAX), lobbyWrite: num("TEST_LOBBY_WRITE_MS", o.LOBBY_WRITE_MS), statsFails: t && hookThrows(env.TEST_DO_THROW, "stats"),
    speed: num("TEST_SPEED", 1), auto: t && env.TEST_AUTO === "1", hooks: t, hello: num("TEST_HELLO_TIMEOUT", o.HELLO_TIMEOUT), quick: num("TEST_QUICK_DROP", o.QUICK_DROP), flush: num("TEST_STATS_FLUSH_MS", STATS_FLUSH_MS),
    adapt: CFG.ONLINE.QUEUE_ADAPT > 0 && !(t && env.TEST_NO_CATCHUP === "1"),   // SPEC-062: the adaptive input queue (a test server may switch it off to measure what it does)
    catchup: t && env.TEST_CATCHUP === "1",   // a test machine that starves the Room or the page (SwiftShader beside it) must not make the Room lose game time or shed a burst of steps: it plays every step it owes
    // SPEC-045: the Full game rules; a test server (TEST_HOOKS=1 and TEST_ENFORCE=1) turns enforcement on, the shipped value is CFG.MONETIZATION
    mon: t && env.TEST_ENFORCE === "1" ? { ...CFG.MONETIZATION, enforce: true } : CFG.MONETIZATION };
}

export class Room extends DurableObject {
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    this.t = timing(env);
    this.lobby = null;                  // null = no such room (never created, or closed)
    this.buckets = new WeakMap();       // socket → { input, other }: its token buckets (memory only; a hibernated Room starts them full)
    this.ignored = 0;                   // the messages the buckets dropped (logged with the level and with a flood's close)
    this.degraded = false;              // a write or an alarm was refused and not yet accepted again (room_degraded is logged once)
    this.failing = new Set(this.t.hooks ? String(env.TEST_STORAGE_FAIL ?? "").split(",") : []);   // TEST_HOOKS only: the kinds of store (write_room, alarm_room) the platform "refuses" — from the start (TEST_STORAGE_FAIL) or from `_storageFail` on
    this.atts = new Attachments();      // SPEC-113: the sockets' attachments, deserialised once each (a hibernated Room starts empty and reads them again); a closed socket's says `closed` and its messages are ignored
    this.econ = [];                     // SPEC-113: per slot, the economy events (coins, spent) sent to the kid and not yet acknowledged: [{ rd, id, e }], sent again at his rejoin
    this.econId = [];                   // per slot, the last event id of the running level (ids count from 1 in each round)
    this.helloing = new WeakSet();      // sockets whose hello is being processed (it hashes, which waits): a second hello meanwhile is refused
    this.gate = new WriteGate(this.t.lobbyWrite);   // the lobby's write gate (LOBBY_WRITE_MS): a kid's choices are broadcast at once and stored at most once a window (the alarm writes the last ones)
    this.renewedAt = 0;                 // when this Room last renewed its lease at the Limiter (memory only: a restarted Room renews at once)
    this.game = null;                   // the running level (memory only: a restart ends it)
    this.failSettle = null;             // TEST_HOOKS only (`_failSettle`): the next settle() ("results") or afterWin() ("map") throws once
    this.sigFor = null; this.sigValue = ""; // SPEC-060: the level signature of this.game (levelSig)
    this.loop = null; this.last = 0; this.acc = 0; this.tick = 0;
    this.waitFrom = 0;                  // when the running level began to wait for a kid (nobody connected); 0: it runs
    this.playStart = 0; this.lastInputAt = 0; this.inputKeys = [];   // SPEC-072: when the level began, when any kid last changed his input, and each kid's last input (a change of it is activity)
    this.trail = new DadTrail();        // SPEC-062: where Dad was at each of the last REWIND_KEEP_MS ms (the hug and push checks look at Dad as a kid saw him)
    this.rtts = [];                     // SPEC-062: per slot, the running estimate of the kid's round trip in ms (from the `rtt` of his pings)
    this.views = [];                    // SPEC-096: per slot, the ms the kid's screen draws the others behind the newest snapshot (the `view` of his pings; none from an older client)
    this.queues = [];                   // per slot: the kid's inputs waiting to be played, one per game step (sim.js InputQueue); its `consumed` is the ackSeq of his snapshots
    this.metrics = { steps: 0, slow: 0, late: 0, dropped: 0, starved: 0 };
    this.pend = {};                     // counters waiting to go to the Stats object (batched: flushed at most every STATS_FLUSH_MS)
    this.pendTimer = null;
    this.reported = -1;                 // the number of connected kids Stats was last told, and when
    this.reportedAt = 0;
    ctx.blockConcurrencyWhile(async () => {
      this.lobby = (await ctx.storage.get("lobby")) ?? null;
      if (this.lobby) await this.reconcile();
    });
  }

  // ---------- storage, alarms ----------
  // every write and alarm of this Room goes through here (SPEC-072): one the platform refuses is logged once (room_degraded) and never throws out of a handler (except alarm(), which throws so the platform retries a refused re-plan) → true when it went through. A test server
  // counts them (`ev`: write_room | alarm_room) and can refuse them (`TEST_STORAGE_FAIL`, `_storageFail`)
  async store(ev, op) {
    try {
      if (this.failing.has(ev)) throw new Error("test");
      if (this.t.hooks) log(ev);
      await op();
      this.degraded = false;
      return true;
    } catch { return this.degrade(); }
  }
  degrade() { if (!this.degraded) { this.degraded = true; log("room_degraded"); } return false; }
  // → true when the lobby is stored. A save is what the gate counts, tried or not: its window starts again (a refused write is not retried by the alarm in a tight loop)
  save() { this.gate.wrote(Date.now()); return this.store("write_room", () => this.ctx.storage.put("lobby", this.lobby)); }
  // the rows go, then the alarm; a refused delete keeps an alarm that asks again (alarm() with no lobby comes here)
  async wipe() {
    if (await this.store("write_room", () => this.ctx.storage.deleteAll())) return this.store("alarm_room", () => this.ctx.storage.deleteAlarm());
    return this.store("alarm_room", () => this.ctx.storage.setAlarm(Date.now() + WIPE_RETRY_MS));
  }
  connected() { return this.lobby.slots.filter(s => s && s.awayUntil === null).length; }
  // a restart or an eviction: the slots follow the sockets that are really there (a kid whose socket is gone waits for his token), and a level that was
  // in progress is over — everybody is in the lobby again
  async reconcile() {
    const L = this.lobby, now = Date.now(), live = new Set(this.ctx.getWebSockets().map(ws => this.att(ws).slot).filter(s => s !== null));
    let changed = false;
    if (!L.banned) { L.banned = []; changed = true; }
    if (L.share === undefined) { L.share = CFG.ONLINE.SHARE_DEFAULT; changed = true; }
    if (!L.held) { L.held = []; L.resultSeq ??= 0; changed = true; }
    if (L.round === undefined) { L.round = 0; changed = true; }
    if (L.step === undefined) { L.step = "choosing"; changed = true; }   // SPEC-063: a lobby stored before the owner's step existed
    L.slots.forEach((s, i) => {
      if (!s) return;
      if (live.has(i) && s.awayUntil !== null) { s.awayUntil = null; changed = true; }
      else if (!live.has(i) && s.awayUntil === null) { s.awayUntil = now + this.t.rejoin * 1000; changed = true; }
    });
    if (L.phase !== "lobby") { this.leavePlay(L); L.lastAction = now; changed = true; }
    if (this.connected() === 0 && !L.emptySince) { L.emptySince = now; changed = true; }
    if (changed) { await this.save(); this.broadcast(); }
    await this.schedule();
    this.reportPlayers();
  }
  // the time of the earliest thing the Room has to do (Infinity: nothing)
  alarmAt(L) {
    const T = this.t, times = [this.leaseDue(L)];
    for (const s of L.slots) if (s && s.awayUntil !== null) times.push(s.awayUntil);
    for (const ws of this.ctx.getWebSockets()) { const a = this.att(ws); if (a.slot === null && !a.closed && a.at) times.push(a.at + T.hello * 1000); }   // a socket that never says hello
    if (this.connected() === 0 && L.emptySince) times.push(L.emptySince + T.empty * 1000);
    if (L.phase !== "play") times.push(L.lastAction + T.idle * 1000);
    if (this.game) times.push(this.playDeadline());   // SPEC-072: the backstop of the 16 ms loop
    if (this.gate.dirty) times.push(this.gate.at);    // SPEC-072: the lobby write the gate held back
    return Math.min(...times);
  }
  // → true when the alarm is set (or none is needed)
  schedule() {
    const at = this.lobby ? this.alarmAt(this.lobby) : Infinity;
    return this.store("alarm_room", () => (at === Infinity ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(at)));
  }
  // SPEC-072: a level ends when no kid has changed his input for PLAY_IDLE_TTL, and at the latest PLAY_MAX after it began
  playDeadline() { return this.waitFrom ? Infinity : Math.min(this.playStart + this.t.playMax * 1000, this.lastInputAt + this.t.playIdle * 1000); }   // (a level that waits has none)
  playOver(now) { return now >= this.playDeadline(); }
  // SPEC-072: the lease this room holds at its creator's Limiter is renewed every LEASE_RENEW_S (a room made before leases existed has none)
  leaseDue(L) { return L.creator ? this.renewedAt + this.t.renew * 1000 : Infinity; }
  limiter(L) { return this.env.LIMITER.get(this.env.LIMITER.idFromName(L.creator)); }
  renewLease(L) {
    this.renewedAt = Date.now();
    this.tell(this.limiter(L).renewRoom(this.ctx.id.toString()));
  }
  // the owner's map: what the CURRENT owner sent (L.mapFor = his token hash) — when the crown passes, the previous owner's map says nothing about the new one
  ownerMap() {
    const L = this.lobby, o = L.owner === null ? null : L.slots[L.owner];
    return o && L.mapFor && o.tokenHash === L.mapFor ? L.map : null;
  }
  // the chosen level must be open on the owner's map; when the owner changed (or his map did) and it is not, the room goes back to the first level of the Park (always open).
  // SPEC-050: while the current owner's map has not arrived (the crown has just passed: ownerMap() is null) there is nothing to check against — the choice stays, and the check
  // runs when his setProgress comes (that message ends in changed() → fixLevel). Start and setLevel still check against ownerMap(), so nothing unchecked is played meanwhile
  fixLevel() {
    const L = this.lobby, map = this.ownerMap();
    if (L.phase !== "lobby" || map === null || levelOpenOnMap(map, L.world, L.n, this.hostEntitlement())) return false;
    L.world = "park"; L.n = 1;
    return true;
  }
  // a lobby change: persist, re-plan the alarm, tell everybody. `gated`: a choice that costs nothing to lose for a moment (look, name, gear, map, level, lock, step, share): everybody is told at once and
  // the write goes through the gate — at most one a window, the alarm writes the last ones (SPEC-072: a script that changes a choice ten times a second makes two rows in a window, not a hundred).
  // → false only when a write made at once was refused and `undo` took the change back
  async changed({ gated = false, undo = null } = {}) {
    this.fixLevel();
    const act = gated ? this.gate.mark(Date.now()) : "write";
    if (act === "write" && !(await this.save()) && undo) { undo(); return false; }
    if (act === "arm" || !gated) await this.schedule();
    this.broadcast();
    this.reportPlayers();
    return true;
  }
  touch() { this.lobby.lastAction = Date.now(); }

  // ---------- counts for GET /metrics (SPEC-014): numbers only, sent to the Stats object; a failure never touches a game ----------
  stats() {
    const failing = () => Promise.reject(new Error(DO_ERRORS.cap));   // TEST_HOOKS: `TEST_DO_THROW=stats`
    return this.t.statsFails ? { count: failing, report: failing, closed: failing } : this.env.STATS.get(this.env.STATS.idFromName("global"));
  }
  tell(promise) { this.ctx.waitUntil(Promise.resolve(promise).catch(() => { /* metrics are best effort */ })); }
  // counters (roomsCreated, slowSteps, protocolErrors, rejectedJoins) wait a few seconds and go in one call
  count(kind, n = 1) {
    if (!this.env.STATS || n <= 0) return;
    this.pend[kind] = (this.pend[kind] ?? 0) + n;
    if (this.pendTimer === null) this.pendTimer = setTimeout(() => this.flushCounts(), this.t.flush);
  }
  flushCounts() {
    clearTimeout(this.pendTimer); this.pendTimer = null;
    if (!this.env.STATS || !Object.keys(this.pend).length) return;
    const add = this.pend; this.pend = {};
    this.tell(this.stats().count(add));
  }
  // how many kids are connected: told when it changed (and at the first change after a restart), and again after REPORT_REFRESH_MS without a change — Stats forgets a room that has not reported for
  // longer than a room can live (stats-rooms.js), so a room that has been quiet this long says it is still here at its next lobby change
  reportPlayers() {
    if (!this.env.STATS || !this.lobby) return;
    const n = this.connected(), now = Date.now();
    if (n === this.reported && now - this.reportedAt < REPORT_REFRESH_MS) return;
    this.reported = n; this.reportedAt = now;
    this.tell(this.stats().report(this.ctx.id.toString(), n));
  }

  async alarm() {
    const L = this.lobby;
    if (!L) return this.wipe();
    const now = Date.now() + ALARM_SLACK_MS;
    const freed = await this.expireSlots(now);
    await this.refuseSilentSockets(now);
    if (this.connected() === 0 && L.emptySince && now >= L.emptySince + this.t.empty * 1000) return this.closeRoom("empty");
    if (L.phase !== "play" && now >= L.lastAction + this.t.idle * 1000) return this.closeRoom("idle");
    if (now >= this.leaseDue(L)) this.renewLease(L);
    if (this.game && this.playOver(now)) return this.endIdle();
    if (freed) await this.changed();
    else if (this.gate.dirty && now >= this.gate.at) await this.save();
    if (!(await this.schedule())) throw new Error("alarm");   // not set: the platform runs this alarm again
  }
  // the slots whose kid's time ran out are freed → true when one was
  async expireSlots(now) {
    let freed = false;
    this.lobby.slots.forEach((s, i) => { if (s && s.awayUntil !== null && s.awayUntil <= now) { this.freeSlot(i); freed = true; } });
    if (freed) await this.awaitKids();
    return freed;
  }
  async refuseSilentSockets(now) {
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.att(ws);
      if (a.slot === null && !a.closed && !this.helloing.has(ws) && a.at && now >= a.at + this.t.hello * 1000) { log("hello_timeout"); await this.refuse(ws, "badMessage", 1008); }
    }
  }
  // a level nobody plays (or one that reached PLAY_MAX) ends without results: the kids are back in the lobby (SPEC-072)
  endIdle() {
    log("play_timeout", { cap: Date.now() - this.playStart >= this.t.playMax * 1000 ? 1 : 0 });
    return this.endPlay(false);
  }
  async closeRoom(why) {
    if (this.lobby.creator) this.tell(this.limiter(this.lobby).closeRoom(this.ctx.id.toString()));   // the place the room held at its creator's Limiter is free again
    this.stopLoop();
    this.game = null;
    for (const ws of this.ctx.getWebSockets()) this.shut(ws, 1000, "closed", errorMsg("roomClosed"));
    this.lobby = null;
    await this.wipe();
    this.flushCounts();
    if (this.env.STATS) { this.reported = -1; this.tell(this.stats().closed(this.ctx.id.toString())); }
    log("room_closed", { idle: why === "idle" ? 1 : 0 });
  }

  // ---------- creating, joining ----------
  // POST /rooms asks for this code: the creator's one-time ownerKey, or null when the room is already live. Only the hello that presents the key
  // becomes the owner (SPEC-013 step 2: a stranger who guesses the code first cannot take the room)
  async create(code, share = CFG.ONLINE.SHARE_DEFAULT, creator = null) {
    if (this.lobby) return null;
    const ownerKey = randomString(), now = Date.now();
    this.lobby = { code, owner: null, slots: Array(CFG.ONLINE.MAX_LITTLES).fill(null), world: "park", n: 1, locked: false, phase: "lobby", map: null, seq: 0,
      lastAction: now, emptySince: now, ownerKeyHash: await sha256Hex(ownerKey), banned: [],
      share, resultSeq: 0, held: [], round: 0, step: "choosing", creator };   // creator: the salted address hash of the Limiter that holds this room's lease (nothing else of him)
    this.renewedAt = now;               // (the Worker has just taken the lease)
    if (!(await this.save()) || !(await this.schedule())) { this.lobby = null; await this.wipe(); throw new Error("storage"); }   // a room that cannot be stored, or has no alarm to end it, is not made: the Worker answers busy
    log("room_created");
    this.count("roomsCreated");
    this.reportPlayers();
    return ownerKey;
  }

  // GET /ws?room=CODE after the Worker's checks: accept the socket (hibernating); an unknown code gets its error at once on a plain socket
  async fetch(request) {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("expected a WebSocket", { status: 426 });
    if (!this.lobby) return new Response(null, { status: 404 });   // no such room: the Worker says so on a plain socket and counts it (this object writes and sets nothing)
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server);
    this.atts.set(server, { slot: null, at: Date.now() });
    await this.schedule();                // the alarm that closes a socket that never says hello
    return new Response(null, { status: 101, webSocket: client });
  }

  // SPEC-113: the Room closes a socket for good — it is told why (`msg`), its attachment says `closed` (a Room woken from hibernation still ignores it, and its hello timeout is over), the close is sent
  att(ws) { return this.atts.get(ws); }
  shut(ws, closeCode, reason, msg = null) {
    if (msg) send(ws, msg);
    this.markClosed(ws);
    try { ws.close(closeCode, reason); } catch { /* already closed */ }
  }
  // the Room closes a socket for what it did (a flood, a message too big, a bad hello): its kid's slot goes the way of a dropped one
  cut(ws, closeCode, reason, msg = null) {
    const gone = this.drop(ws, "cut");   // (reads the slot and marks the socket closed before anything waits)
    this.shut(ws, closeCode, reason, msg);
    return gone;
  }
  // SPEC-113: a socket the Room closed (or that dropped) is closed for good: no slot, and what it sends is ignored — also after hibernation (the attachment is stored)
  markClosed(ws) { this.atts.set(ws, { slot: null, at: Date.now(), closed: 1 }); }
  refuse(ws, code, closeCode = 1008) { return this.cut(ws, closeCode, code, errorMsg(code)); }

  // a join the Room turns away (full, locked, needs the Full game, gone): counted for GET /metrics, answered as before
  rejectJoin(ws, code) { this.count("rejectedJoins"); return this.refuse(ws, code); }

  async hello(ws, me, msg) {
    // SPEC-060: only the shared online game must agree (COMPAT.version, core/compat.js), not the whole core: an older client is told to update, a NEWER one (the site was deployed before this
    // server) that the server is being updated; neither takes a slot
    const verdict = compatVerdict(msg.compat, serverCompat(this.env));
    if (verdict !== "ok") {
      log(verdict === "old" ? "compat_old" : "compat_new");
      this.count(verdict === "old" ? "compatOld" : "compatNew");
      if (verdict === "old") await this.cut(ws, 1008, "updateRequired", { type: "updateRequired", protocol: PROTOCOL });
      else await this.refuse(ws, "serverOlder");
      return;
    }
    if (me.slot !== null || this.helloing.has(ws)) return send(ws, errorMsg("badMessage"));   // a second hello on the same socket (also one that arrives while the first is hashing)
    this.helloing.add(ws);
    try { await this.helloNow(ws, msg); } finally { this.helloing.delete(ws); }
  }
  async helloNow(ws, msg) {
    // everything that waits (hashing) comes first; from the slot choice to the first storage write there is no await, so two joins at once never share a slot
    const hash = msg.token ? await sha256Hex(msg.token) : null, fresh = randomString();
    const freshHash = await sha256Hex(fresh), keyHash = msg.ownerKey ? await sha256Hex(msg.ownerKey) : null;
    const L = this.lobby;
    const a = this.att(ws);
    if (a.closed || a.slot !== null) return;       // the socket closed (or was taken over) while the hello waited: no slot for a socket that is gone
    if (!L) return this.rejectJoin(ws, "roomNotFound");
    if (hash && L.banned.includes(hash)) {                              // the owner removed this kid: his token does not open this room again
      this.count("rejectedJoins");
      this.shut(ws, 1000, "removed", { type: "removed" });
      return;
    }
    if (keyHash && keyHash === L.ownerKeyHash && !canHost(msg.entitlement, this.t.mon)) return this.rejectJoin(ws, "needFull");   // the host needs the Full game when enforced
    let slot = hash ? L.slots.findIndex(s => s && s.tokenHash === hash) : -1, token = msg.token;
    const rejoined = slot >= 0;
    let late = [];
    if (rejoined) {                                                   // the same kid back, within REJOIN_TIME (or from a second tab: the old socket goes)
      late = L.held.filter(h => h.hash === hash).map(h => h.msg);   // SPEC-046: the result(s) of a level that ended while he was away; SPEC-113: and any he has not acknowledged (they stay held until `resultAck`)
      for (const other of this.ctx.getWebSockets()) if (other !== ws && this.att(other).slot === slot) this.shut(other, 1000, "replaced");
      L.slots[slot].awayUntil = null;
      log("player_rejoined", { slot });
    } else {
      if (L.locked) return this.rejectJoin(ws, "roomLocked");
      slot = L.slots.findIndex(s => s === null);
      if (slot < 0) return this.rejectJoin(ws, "roomFull");
      token = fresh;
      L.slots[slot] = { name: null, look: null, gear: null, entitlement: msg.entitlement, joined: ++L.seq, joinedAt: Date.now(), tokenHash: freshHash, awayUntil: null, finds: null };   // finds (SPEC-076): the sticker ids he owns (mergeFinds below); null — he takes no part (an old client)
      if (keyHash && keyHash === L.ownerKeyHash) { L.owner = slot; L.ownerKeyHash = null; }       // the creator
      log("player_joined", { slot });
    }
    if (L.owner === null && L.ownerKeyHash === null) L.owner = slot;   // the creator is gone and nobody else owns the room: the next kid who comes (new, or back after the crown passed with nobody connected)
    this.mergeFinds(L.slots[slot], msg.finds);
    L.emptySince = null;
    this.resume();
    this.touch();
    this.forgetClient(slot);                    // SPEC-062: a kid who takes a slot (new or back) brings his own round trip: his first pings tell it
    this.atts.set(ws, { slot, ...(msg.netdebug ? { nd: 1 } : {}) });   // nd: SPEC-062 — the client wants its input queue in its snapshots
    this.fixLevel();                                                  // a new owner has another map
    if (this.game) {   // joining during play takes a bot's slot (and his gear is not there yet: setGear brings it)
      this.freshQueue(slot);
      humanJoined(this.game, slot, L.slots[slot], { gear: !rejoined });
      findJoined(this.game, slot, L.slots[slot]);   // SPEC-076: his own copy of the sticker, as his client places it
    }
    await this.save();
    await this.schedule();
    send(ws, this.welcomeOf(token, slot, msg));
    this.broadcast();
    for (const m of late) send(ws, { ...m, late: true });             // after the roomState: a returning kid knows whether a level is running when his result comes
    this.resendFind(ws, slot);
    this.resendEcon(ws, slot);
    this.reportPlayers();
  }

  // SPEC-076: the welcome; `finds: true` tells a client that takes part (its hello had `finds`) that this Room places stickers — an older Room says nothing
  welcomeOf(token, slot, msg) { return { type: "welcome", token, slot, ...(msg.finds ? { finds: true } : {}) }; }
  // a rejoining kid's hello list joins the Room's own (a sticker he took here and has not acknowledged is not in his save yet; the Room's list keeps it); no list: nothing changes
  mergeFinds(s, finds) { if (finds) s.finds = [...new Set([...(s.finds ?? []), ...finds])]; }
  // SPEC-076: a sticker he took and never acknowledged (the connection dropped with the message) is sent again
  resendFind(ws, slot) { const id = this.lobby.slots[slot].pendingFind; if (id) send(ws, { type: "found", id, slot }); }
  // SPEC-113: the economy events (star coins, spent kisses / kits) the kid has not acknowledged are sent (again) with each new one and at his rejoin; the client applies each (round, id) once
  resendEcon(ws, slot) { const q = this.econ[slot]; if (q && q.length) send(ws, { type: "econ", events: q }); }
  // the events of this tick for the kids of the room (a kid away keeps what he made before he dropped; a bot's slot has no kid to pay), kept until `econAck` → the slots that have news. A kid is sent his whole unacknowledged queue (in order, small:
  // acknowledged every 250 ms), so a resend and a new event never reach him the wrong way round
  keepEcon(list) {
    const L = this.lobby, news = new Set();
    for (const { slot, e } of list) {
      const s = L.slots[slot];
      if (!s) continue;
      const ev = { rd: L.round, id: (this.econId[slot] = (this.econId[slot] ?? 0) + 1), e }, q = this.econ[slot] ??= [];
      q.push(ev);
      if (q.length > CFG.ONLINE.ECON_KEEP) q.shift();
      news.add(slot);
    }
    return news;
  }
  // SPEC-113: an input is played back one per game step (feedInputs) — one of another round (a late one of the last level) or past what the level's real time allows is nobody's honest step: ignored
  takeInput(slot, msg) {
    if (!this.game || msg.rd !== this.lobby.round || msg.seq > seqCeiling(Date.now() - this.playStart, this.t.speed)) return;
    this.noteInput(slot, msg);
    this.queues[slot]?.push(msg);   // (a stale seq is dropped by the queue)
  }
  // `econAck`: the kid has applied his economy events up to (rd, id): those are not sent again. `resultAck`: he has his result `id`: it is no longer kept for him (in memory; the lobby's next write
  // drops it from the storage — a result sent again after an eviction is applied once by the client anyway)
  ack(slot, mine, msg) {
    const L = this.lobby;
    if (msg.type === "resultAck") L.held = L.held.filter(h => !(h.hash === mine.tokenHash && h.msg.id === msg.id));
    else if (this.econ[slot]) this.econ[slot] = this.econ[slot].filter(x => x.rd > msg.rd || (x.rd === msg.rd && x.id > msg.id));
  }
  // a slot becomes a bot for good (the kid left, or his waiting time ran out): his token is forgotten, ownership moves on
  freeSlot(i) {
    const L = this.lobby;
    this.forgetKid(i);
    L.slots[i] = null;
    if (this.game) findFreed(this.game, i);                              // SPEC-076: his copy of the sticker goes with him
    this.forgetClient(i);                         // SPEC-062: the next kid in this slot has his own round trip
    if (L.owner === i) this.passOwner();
  }
  // the kid's token is forgotten: a result kept for him (SPEC-046) and his economy events not yet acknowledged go with it
  forgetKid(i) {
    const L = this.lobby, s = L.slots[i];
    if (s && L.held.length) L.held = L.held.filter(h => h.hash !== s.tokenHash);
    delete this.econ[i];
  }
  // ownership to the longest-connected kid (the one who joined first among those connected); nobody connected → nobody (the next kid to join or come back takes it: helloNow). Called when a slot is
  // freed — a kid who left, or whose REJOIN_TIME ran out — never when one only dropped: his crown waits for him
  passOwner() {
    const L = this.lobby;
    let best = null;
    L.slots.forEach((s, i) => { if (s && s.awayUntil === null && (best === null || s.joined < L.slots[best].joined)) best = i; });
    L.owner = best;
  }

  // a kid left on purpose or his socket dropped: a bot plays his slot at once; on purpose, the slot is free (and so is his token, and the crown passes if he had it); dropped, it waits
  // REJOIN_TIME for the token (and so does the crown). Idempotent per socket
  async drop(ws, why) {
    const me = this.att(ws);
    this.markClosed(ws);
    if (why === "leave") { try { ws.close(1000, "leave"); } catch { /* already closed */ } }
    const L = this.lobby;
    if (me.slot === null || !L || !L.slots[me.slot]) return;
    const i = me.slot;
    if (this.game) { humanGone(this.game, i); this.freshQueue(i); }
    // SPEC-014: a kid who says hello and drops within QUICK_DROP seconds, having sent nothing (no name, look, gear, input, …), never really played: his slot is free at once (five fast joins and drops must
    // not fill a room for REJOIN_TIME). Never the owner (the creator who switches to the messenger to fetch the link comes back to his room), never a slot that did anything, never a kid who stayed
    const quick = why !== "leave" && this.t.quick > 0 && L.owner !== i && !L.slots[i].acted && typeof L.slots[i].joinedAt === "number" && Date.now() - L.slots[i].joinedAt < this.t.quick * 1000;
    if (why === "leave" || quick) this.freeSlot(i);
    else {
      L.slots[i].awayUntil = Date.now() + this.t.rejoin * 1000;   // SPEC-113: the crown stays with him for REJOIN_TIME (nobody else is owner meanwhile); the alarm that frees the slot passes it (freeSlot)
    }
    if (this.connected() === 0) {
      L.emptySince = Date.now();
      await this.awaitKids();
    }
    this.touch();
    log("player_left", { slot: i, leave: why === "leave" ? 1 : 0, quick: quick ? 1 : 0 });
    await this.changed();
  }

  // nobody is connected: a running level stands still while a slot waits for its kid (no steps, so no timer of the game runs); with no slot left it ends without results
  awaitKids() {
    if (!this.game || this.connected() > 0) return;
    if (!this.lobby.slots.some(Boolean)) return this.endPlay(false);
    this.waitFrom ||= Date.now();
  }
  // a kid is in the room again: the wait was no game time (no steps owed, no idle time), while the snapshots' clock (tick) ran on, as the kids' clocks did; PLAY_MAX still counts the wait
  resume() {
    if (!this.waitFrom) return;
    const now = Date.now(), waited = now - this.waitFrom;
    this.tick += Math.round(waited / 1000 / CFG.STEP);
    this.lastInputAt += waited;
    this.last = now; this.waitFrom = 0;
  }

  // ---------- messages ----------
  // SPEC-072: the socket's token bucket for this kind of message → true when the message may be handled; an ignored one is counted, a flood closes the socket
  admit(ws, claimsInput) {
    let b = this.buckets.get(ws);
    if (!b) this.buckets.set(ws, b = { input: new TokenBucket(CFG.ONLINE.INPUT_RATE, CFG.ONLINE.INPUT_BURST), other: new TokenBucket(CFG.ONLINE.MSG_RATE, CFG.ONLINE.MSG_BURST) });
    const verdict = (claimsInput ? b.input : b.other).take();
    if (verdict === "flood") { log("msg_rate_close", { ignored: this.ignored }); this.cut(ws, 1008, "rate").catch(() => log("sim_error")); }
    else if (verdict === "ignore") this.ignored++;
    return verdict === "ok";
  }
  // TEST_HOOKS only: the `{"type":"_…"}` messages a test sends to steer the Room → true when the message was one (a hook that needs a level is no hook when none runs)
  testHook(ws, message) {
    const type = /^\{"type":"(_\w+)"/.exec(message)?.[1], g = this.game, me = this.att(ws), slot = me.slot ?? -1;
    if (type === "_failSettle") this.failSettle = message.includes('"map"') ? "map" : "results";   // the next settle() (or, with "map", the next afterWin()) throws once (SPEC-068)
    else if (type === "_storageFail") this.failing = new Set(message.includes('"off"') ? [] : ["write_room", "alarm_room"]);   // every write and alarm of this Room is refused (SPEC-072)
    else if (!g) return false;
    else if (Object.hasOwn(LOOP_HOOKS, type)) this[LOOP_HOOKS[type]]();
    else if (type === "_calm") calmWorld(g, slot);
    else if (Object.hasOwn(FORCE_END, type)) { try { FORCE_END[type](g, JSON.parse(message)); } catch { /* a bad hook message */ } }   // the level ends now: _win, _lose (SPEC-110)
    else if (type === "_star") this.hookStar(ws, g, slot, message);
    else if (type === "_findHere") this.hookFind(ws, g, slot, message);
    else if (type === "_rewind") {                                                                // what the lag compensation would use for this kid now
      const l = me.slot === null ? null : g.littles[me.slot];
      send(ws, this.rewoundReply(me.slot, l, g));
    } else return false;
    return true;
  }
  // TEST_HOOKS only: a bonus star beside the kid (badStar when it cannot be placed; `step`: the Room steps once at once); SPEC-076: the kid stands on his sticker (badFind when he has none; the pickup is the Room's own step)
  hookStar(ws, g, slot, message) {
    let ok = false, now = false;
    try { const m = JSON.parse(message); now = m.step === true; ok = dropStar(g, slot, m); } catch { /* a bad hook message */ }
    if (!ok) send(ws, errorMsg("badStar"));
    else if (now) stepGame(g);
  }
  // (`step`: the Room steps once at once, so the pickup is in the game's events before any snapshot)
  hookFind(ws, g, slot, message) {
    let now = false;
    try { now = JSON.parse(message).step === true; } catch { /* a bad hook message */ }
    if (!warpToFind(g, slot)) send(ws, errorMsg("badFind"));
    else if (now) stepGame(g);
  }
  async webSocketMessage(ws, message) {
    if (this.att(ws).closed) return;
    const claimsInput = typeof message === "string" && INPUT_PREFIX.test(message);   // (decided before parsing: a message over its bucket is never parsed)
    if (!this.admit(ws, claimsInput)) return;
    if (this.t.hooks && typeof message === "string" && message.startsWith('{"type":"_') && this.testHook(ws, message)) return;
    const parsed = parseClientMessage(message);
    if (!parsed.ok) {
      this.count("protocolErrors");
      if (parsed.error === "updateRequired") await this.cut(ws, 1008, "updateRequired", { type: "updateRequired", protocol: PROTOCOL });
      else if (parsed.error === "tooBig") { log("msg_too_big"); await this.refuse(ws, "tooBig", 1009); }
      else send(ws, errorMsg(parsed.error));
      return;
    }
    const msg = parsed.msg, me = this.att(ws);
    if (claimsInput && msg.type !== "input") return send(ws, errorMsg("badMessage"));   // (a message that spent the input bucket must be one)
    if (msg.type === "ping") {
      this.noteClientView(me.slot, msg);
      return send(ws, { type: "pong", ...(msg.t === undefined ? {} : { t: msg.t }) });
    }
    if (!this.lobby) return this.refuse(ws, "roomNotFound");
    if (msg.type === "hello") return this.hello(ws, me, msg);
    if (me.slot === null) return send(ws, errorMsg("needHello"));
    const L = this.lobby, mine = L.slots[me.slot];
    if (!mine) return send(ws, errorMsg("needHello"));
    if (msg.type !== "leave") mine.acted = true;                      // he did something beyond hello and ping: his slot is not a hello-then-drop (see drop)
    if (OWNER_TYPES.includes(msg.type) && me.slot !== L.owner) return send(ws, errorMsg("notOwner"));
    // input and the acks come many times a second and change no lobby choice: handled before the "before" text below is built
    if (PLAY_TYPES.includes(msg.type)) return this.takePlay(ws, me, mine, msg);
    // a lobby message that changes nothing writes nothing and tells nobody: the lobby's choices before and after
    const before = JSON.stringify([mine.look, mine.name, mine.gear, L.map, L.mapFor, L.nextMap, L.world, L.n, L.locked, L.step]);
    switch (msg.type) {
      case "setLook": mine.look = msg.look; break;
      case "setName": mine.name = { adj: msg.adj, animal: msg.animal }; break;
      case "setGear": this.takeGear(me.slot, mine, msg); break;
      // what the owner can play. During a level it waits (nextMap): this level's reward was pinned at Start, and the map is the next lobby's
      case "setProgress": if (L.phase === "play") { L.nextMap = msg.worlds; L.nextFor = mine.tokenHash; } else { L.map = msg.worlds; L.mapFor = mine.tokenHash; } break;
      case "leave": return this.drop(ws, "leave");
      case "mismatch":                                                // SPEC-060: this client's own build of the level is not the Room's: it leaves, the others play on
        if (!this.game) return;                                       // no level is running: nothing to say about a level
        log("level_mismatch"); this.count("levelMismatches");
        return this.drop(ws, "leave");
      case "start": return this.startPlay(ws);
      case "setLevel":
        if (L.phase !== "lobby") return send(ws, errorMsg("badPhase"));
        if (!levelOpenOnMap(this.ownerMap(), msg.world, msg.n, this.hostEntitlement())) return send(ws, errorMsg("levelLocked"));
        L.world = msg.world; L.n = msg.n;
        break;
      // SPEC-046: the share of the level's coins for the friends — the lobby only (the level's result is computed with it); everybody is told
      case "setShare": {
        if (L.phase !== "lobby") return send(ws, errorMsg("badPhase"));
        if (msg.pct === L.share) return;
        const old = L.share;
        L.share = msg.pct;
        this.touch();
        if (!(await this.changed({ gated: true, undo: () => { L.share = old; } }))) return send(ws, errorMsg("busy"));   // a write made at once was refused: the old share stays (SPEC-072)
        this.shout({ type: "shareChanged", by: me.slot, pct: msg.pct });
        return;
      }
      // SPEC-063: the step the owner's screen is on (choosing a level / waiting for friends) — the friends' screen says it; the Room only keeps and tells it (Start works from either)
      case "setStep":
        if (L.phase !== "lobby") return send(ws, errorMsg("badPhase"));
        L.step = msg.step;
        break;
      case "lock": L.locked = msg.on; break;   // no new joins; the kids who are in rejoin with their token as before
      case "remove": return this.removeKid(ws, msg.slot);
      default: return;
    }
    if (JSON.stringify([mine.look, mine.name, mine.gear, L.map, L.mapFor, L.nextMap, L.world, L.n, L.locked, L.step]) === before) return;   // nothing changed
    this.touch();
    if (this.game && (msg.type === "setLook" || msg.type === "setName")) humanJoined(this.game, me.slot, mine);   // the game carries the look and name
    await this.changed({ gated: true });
  }

  // the PLAY_TYPES of a joined kid
  takePlay(ws, me, mine, msg) {
    switch (msg.type) {
      case "input": return this.takeInput(me.slot, msg);
      case "netdebug": this.atts.set(ws, { ...me, nd: msg.on ? 1 : 0 }); return;   // SPEC-062: the network panel was switched on or off while connected
      case "foundAck": return this.ackFind(mine, msg.id);            // SPEC-076: his save has it: no more resending
      default: return this.ack(me.slot, mine, msg);                   // econAck, resultAck
    }
  }

  // the HOST's entitlement (the owner's hello): the Full game's rules apply to the room through him, a joiner's never counts; everything is open unless enforced
  hostEntitlement() {
    const L = this.lobby, owner = L.owner === null ? null : L.slots[L.owner];
    return this.t.mon.enforce ? owner?.entitlement ?? "free" : "full";
  }
  // the owner takes a kid out: he gets `removed` and his socket closes, his slot is a bot (in a level) or empty (in the lobby), and his token is banned for
  // this room. The owner cannot remove himself, nor an empty slot
  async removeKid(ws, slot) {
    const L = this.lobby, target = L.slots[slot];
    if (!target || slot === L.owner) return send(ws, errorMsg("badSlot"));
    L.banned.push(target.tokenHash);
    this.forgetKid(slot);
    if (L.banned.length > 200) L.banned.shift();
    for (const other of this.ctx.getWebSockets()) {
      if (this.att(other).slot !== slot) continue;
      this.shut(other, 1000, "removed", { type: "removed" });
    }
    if (this.game) { humanGone(this.game, slot); findFreed(this.game, slot); this.freshQueue(slot); }
    L.slots[slot] = null;
    this.touch();
    log("player_removed", { slot });
    await this.changed();
  }

  // ---------- play ----------
  async startPlay(ws) {
    const L = this.lobby;
    if (L.phase !== "lobby" || this.game) return send(ws, errorMsg("badPhase"));
    if (!levelOpenOnMap(this.ownerMap(), L.world, L.n, this.hostEntitlement())) return send(ws, errorMsg("levelLocked"));   // the map may have changed since the choice
    try { this.game = makeGame(L, { seed: crypto.getRandomValues(new Uint32Array(1))[0], auto: this.t.auto, map: this.ownerMap() }); }
    catch { log("start_failed"); this.game = null; return send(ws, errorMsg("startFailed")); }
    this.tick = 0; this.acc = 0; this.playStart = this.lastInputAt = Date.now(); this.inputKeys = []; this.econId = []; this.ignored = 0; this.trail = new DadTrail(); lagCompensate(this.game, this.trail, i => this.rtts[i], i => this.queues[i]?.depth() ?? 0, i => this.views[i]); this.queues = L.slots.map(() => this.newQueue()); this.metrics = { steps: 0, slow: 0, late: 0, dropped: 0, starved: 0 };
    L.phase = "play";
    L.round++;                                                        // which level of the room this is: a client whose level view is from an earlier round starts the running one
    L.play = pinPlay({ ...L, map: this.ownerMap() }, this.hostEntitlement());   // who is paid as the owner at the end, on which map (H1)
    this.touch();
    await this.changed();
    this.startLoop();
    log("level_start");
  }
  startLoop() {
    this.stopLoop();
    this.last = Date.now();
    this.loop = setInterval(() => { try { if (this.waitFrom) this.waitTimer(); else this.onTimer(); } catch { log("sim_error"); this.endPlay(false).catch(() => {}); } }, TIMER_MS);
  }
  // the wait's own backstop: an alarm the platform refuses must not keep the Room alive — the loop frees the slots whose time ran out (whoever comes first, the alarm or this, frees them: the other finds none)
  waitTimer() { this.expireSlots(Date.now()).then(freed => freed && this.changed()).catch(() => log("sim_error")); }
  stopLoop() { this.waitFrom = 0; if (this.loop !== null) { clearInterval(this.loop); this.loop = null; } }
  // SPEC-072: a kid's input is activity when it differs from his last one in the stick or a press (`seq` grows with every message and says nothing)
  noteInput(slot, m) {
    const key = `${m.mx},${m.my},${m.kiss},${m.kit},${m.tiptoe}`;
    if (key === this.inputKeys[slot]) return;
    this.inputKeys[slot] = key;
    this.lastInputAt = Date.now();
  }
  // a slot's queue starts again (a kid joined, left or was removed): what it counted of starved steps stays in the level's total (SPEC-062)
  freshQueue(i) { this.metrics.starved += this.queues[i]?.starvedTotal ?? 0; this.queues[i] = this.newQueue(); this.forgetClient(i); }
  // a slot's next kid has his own round trip and view: his first pings tell them
  forgetClient(i) { delete this.rtts[i]; delete this.views[i]; }
  // SPEC-062 / SPEC-096: what a kid's ping tells the Room — his round trip (smoothed) and the delay his screen draws the others behind (rewindMs cuts it to what a client can draw behind at most)
  noteClientView(slot, msg) {
    if (slot === null) return;
    if (msg.rtt !== undefined) this.noteRtt(slot, msg.rtt);
    if (msg.view !== undefined) this.views[slot] = msg.view;
  }
  // TEST_HOOKS: the answer of `_rewind`
  rewoundReply(slot, l, g) {
    return { type: "_rewound", slot, id: l ? l.id : -1, rtt: this.rtts[slot] ?? null, view: this.views[slot] ?? null, trail: this.trail.list.length, depth: this.queues[slot]?.depth() ?? -1, rewound: l && g.rewind ? g.rewind(l) : null, present: { x: g.big.x, y: g.big.y, dir: g.big.dir } };
  }
  // SPEC-062: a kid's round trip, smoothed (CFG.ONLINE.RTT_SMOOTH of each new reading); SPEC-098: a reading beyond what the rewind can use (REWIND_CAP_MS) is taken as that, so the protocol's bound means nothing
  noteRtt(i, rtt) { rtt = Math.min(rtt, CFG.ONLINE.REWIND_CAP_MS); const old = this.rtts[i]; this.rtts[i] = old === undefined ? rtt : old + (rtt - old) * CFG.ONLINE.RTT_SMOOTH; }
  newQueue() { return new InputQueue(this.t.catchup ? Infinity : undefined); }   // (TEST_CATCHUP: a stalled test page's burst of steps is kept, not shed)
  // the timer: the game's clock is the elapsed real time (× TEST_SPEED in tests) in whole steps of CFG.STEP; a backlog beyond MAX_CATCHUP steps is dropped
  onTimer() {
    if (!this.game) return this.stopLoop();
    const now = Date.now();
    if (this.playOver(now)) { this.endIdle().catch(() => log("sim_error")); return; }
    const dt = (now - this.last) / 1000;
    if (dt * 1000 > TIMER_MS + CFG.ONLINE.SLOW_STEP_MS) this.metrics.late++;   // a late timer is what a slow step looks like on Workers, where the clock only moves between events (performance.now() inside a step reads 0)
    if (dt > MAX_ELAPSED && !this.t.catchup) this.metrics.dropped += Math.round((dt - MAX_ELAPSED) / CFG.STEP);
    this.acc += (this.t.catchup ? dt : Math.min(dt, MAX_ELAPSED)) * this.t.speed;
    this.last = now;
    for (let n = 0; this.acc >= CFG.STEP && this.game; n++) {
      if (n >= MAX_CATCHUP * Math.max(1, this.t.speed) && !this.t.catchup) { this.metrics.dropped += Math.round(this.acc / CFG.STEP); this.acc = 0; break; }
      this.acc -= CFG.STEP;
      this.feedInputs();
      const t0 = performance.now();
      stepGame(this.game);
      this.trail.push(this.game.big);   // SPEC-062: Dad after this step, for the hug and push checks of the next ones
      this.metrics.steps++;
      if (performance.now() - t0 > CFG.ONLINE.SLOW_STEP_MS) this.metrics.slow++;   // a step over 8 ms is counted (the clock only moves between events in Workers, so this is best-effort there)
      this.tick++;
      if (isOver(this.game)) { this.endPlay(true).catch(() => log("sim_error")); return; }
      if (this.tick % SNAP_EVERY === 0) this.sendSnapshots();
    }
  }
  // the next step's controls of every kid who plays: one entry of his queue each (the queue holds his last stick for a moment when it runs dry)
  feedInputs() {
    this.queues.forEach((q, i) => { if (this.game.inputs[slotName(i)]) feedInput(this.game, i, q, this.t.adapt); });
  }
  // a kid's gear (setGear): kept; one who came in during the level and had none yet has it applied now (never again: his stock is the game's)
  takeGear(slot, mine, msg) {
    const { type, ...gear } = msg, first = !mine.gear;
    mine.gear = gear;
    if (this.game && first) humanJoined(this.game, slot, mine, { gear: true });
  }
  // SPEC-076: the kid says his save has the sticker of a `found` message: it is not sent again
  ackFind(mine, id) {
    if (mine.pendingFind !== id) return;
    delete mine.pendingFind;
    this.tell(this.save());
  }
  // SPEC-076: a kid took the sticker: everybody in the room hears it (the kid writes his save, the friends read "… found a sticker!"); his own list holds it from now on and it stays pending until he
  // acknowledges (a `found` is sent again at his rejoin)
  found({ slot, id }) {
    const s = this.lobby?.slots[slot];
    if (!s) return;
    this.mergeFinds(s, [id]); s.pendingFind = id;
    this.shout({ type: "found", id, slot });
    this.tell(this.save());
  }
  // SPEC-076: the stickers kids took since the last time are told (and kept in the kids' slots) — each snapshot, and the end of a level that was not won too: a pickup in its last ticks is never lost
  tellFinds(game) { for (const f of foundEvents(game)) this.found(f); }
  sendSnapshots(game = this.game) {
    this.tellFinds(game);
    const { events, econ, lost } = drainEvents(game), news = this.keepEcon(econ), text = snapshotText(snapshotOf(game, this.tick, events, lost));   // SPEC-113: made into text once per tick
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.att(ws);
      if (a.slot === null) continue;
      const q = this.queues[a.slot];
      // SPEC-062: `q` [steps waiting, steps the Room had no input for since this kid's last snapshot, SPEC-096: the depth it aims at] — only for a client that said netdebug in its hello
      sendText(ws, text(q?.consumed ?? 0, a.nd && q ? [q.depth(), q.takeStarved(), q.target()] : null));
      if (news.has(a.slot)) this.resendEcon(ws, a.slot);
    }
  }
  // the level is over (won or, SPEC-110, lost) or nobody is left: the timer off and the lobby again; a win or a loss (`over`) also sends a last snapshot and makes the results (kept in the lobby for the kids who are away; afterWin moves the owner's
  // map on) and sends them once the lobby is written
  async endPlay(over) {
    const game = this.game, L = this.lobby, won = game?.phase === "won";
    if (!game) return;
    this.stopLoop();
    this.game = null; this.sigFor = null; this.sigValue = "";   // the level's signature goes with it (levelSig caches per game: an ended game must not be held)
    log("level_end", { won: won ? 1 : 0, ticks: this.tick, steps: this.metrics.steps, slow_steps: this.metrics.slow, late_steps: this.metrics.late, dropped_steps: this.metrics.dropped, starved_steps: this.queues.reduce((s, q) => s + q.starvedTotal, 0) + this.metrics.starved, ignored_msgs: this.ignored, lost: game.phase === "lost" ? 1 : 0 });
    this.count("slowSteps", this.metrics.slow + this.metrics.late);
    if (!L) return;
    let settled = null;
    const failed = () => log("settle_failed", { won: won ? 1 : 0 });
    // SPEC-068: whatever fails while the level is settled (gear, last snapshot, results, the map), the room still goes back to the lobby; that level sends no results
    try {
      gearBack(game, L);   // what is left of each kid's kisses, kits and glove charges goes back into his slot
      if (!over) this.tellFinds(game);
      else {
        this.sendSnapshots(game);
        settled = this.settle(game, L);   // results made and the kept ones stored in the lobby (no sending yet)
      }
    } catch { failed(); }
    finally {
      this.leavePlay(L);
      if (settled) { try { this.afterWin(L, settled); } catch { failed(); } }   // a map that cannot be moved on is no reason to take the results from the kids
      this.touch();
      await this.changed();                                           // the counter, the kept results and the map are written before anybody is told
    }
    if (settled) this.deliver(settled);
  }
  // SPEC-046: a result per kid in the room — made here, stored for the kids who cannot get it now (lobby.held: away within REJOIN_TIME, or no live socket), sent by deliver()
  settle(game, L) {
    const id = ++L.resultSeq, out = resultsOf(game, L, { id, now: Date.now() }), live = new Map(), now = Date.now(), sendTo = [], held = [];
    for (const ws of this.ctx.getWebSockets()) { const a = this.att(ws); if (a.slot !== null) live.set(a.slot, ws); }
    L.slots.forEach((s, i) => {
      if (!s) return;
      const ws = live.get(i);
      if (s.awayUntil === null && ws) sendTo.push([ws, out.results[i]]);
      if (s.awayUntil === null || s.awayUntil > now) held.push({ hash: s.tokenHash, msg: out.results[i] });   // SPEC-113: every kid in the room keeps his result until `resultAck` (one sent to a socket that was dead is delivered at his rejoin)
    });
    if (this.failSettle === "results") { this.failSettle = null; throw new Error("test"); }   // (set only by the TEST_HOOKS message `_failSettle`)
    L.held.push(...held);   // only once everything above went through: a throw stores nothing for this level
    this.capHeld(L);
    return { ...out, sendTo };
  }
  // a kid who never acknowledges (a client that cannot) keeps his HELD_MAX newest results
  capHeld(L) {
    const n = new Map();
    L.held = L.held.reverse().filter(h => { const k = (n.get(h.hash) ?? 0) + 1; n.set(h.hash, k); return k <= CFG.ONLINE.HELD_MAX; }).reverse();
  }
  // the results of the kids who are connected, after the lobby has been written
  deliver(out) { for (const [ws, msg] of out.sendTo) send(ws, msg); }
  // the lobby after a win: the owner's world change is on the room's map at once (when the map is still his), and the level just opened is the chosen one, so every screen back on
  // the map shows it highlighted
  afterWin(L, out) {
    if (this.failSettle === "map") { this.failSettle = null; throw new Error("test"); }   // (TEST_HOOKS: `_failSettle` with "map")
    const o = out.owner;
    if (!o || !o.gain || L.mapFor !== o.hash || !L.map) return;
    L.map = mapAfterGain(L.map, o.gain, o.entitlement);
    if (o.opened) { L.world = o.opened.world; L.n = o.opened.n; }
  }
  // back to the lobby: the pin goes, the map sent during the level becomes the room's
  leavePlay(L) {
    L.phase = "lobby";
    L.step = "choosing";   // SPEC-063: after a level the room is back at the choice of the next one
    delete L.play;
    if (L.nextMap) { L.map = L.nextMap; L.mapFor = L.nextFor; }
    delete L.nextMap; delete L.nextFor;
  }

  // SPEC-113: the roomState is the same for every kid: made into text once
  broadcast() {
    const text = this.stateText();
    if (text === null) return;
    for (const ws of this.ctx.getWebSockets()) if (this.att(ws).slot !== null) sendText(ws, text);
  }
  // one message to everybody who is in the room
  shout(msg) { for (const ws of this.ctx.getWebSockets()) if (this.att(ws).slot !== null) send(ws, msg); }
  // the roomState: slots hold names and looks only — never tokens, hashes or entitlements
  stateText() {
    const L = this.lobby;
    if (!L) return null;
    const sig = this.levelSig();
    return JSON.stringify({ type: "roomState", code: L.code, owner: L.owner, world: L.world, n: L.n, phase: L.phase, round: L.round, locked: L.locked, share: L.share, step: L.step, map: this.ownerMap(), ...(sig ? { sig } : {}),
      slots: L.slots.map((s, i) => (s ? { kind: "human", name: s.name, look: shownLook(s.look, i === L.owner), connected: s.awayUntil === null } : { kind: "bot" })) });
  }

  // SPEC-060: the signature of the level that is running (core/compat.js levelSignature of the Room's own built level), told in the roomState so each client can compare the level IT built. Cached per game
  levelSig() {
    if (!this.game) return null;
    if (this.sigFor !== this.game) { this.sigFor = this.game; this.sigValue = levelSignature(this.game); }
    return this.sigValue;
  }

  async webSocketClose(ws) {
    try { ws.close(1000, "bye"); } catch { /* already closed */ }
    await this.drop(ws, "close");
  }
  async webSocketError(ws) { await this.drop(ws, "error"); }
}
