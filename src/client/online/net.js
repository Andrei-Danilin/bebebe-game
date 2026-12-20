// SPEC-013 AC 13 / 16 (client): the WebSocket client of the online rooms — which server, creating and joining a room, the hello / welcome handshake, the
// session token (kept in this module's memory only: never in localStorage, never a device id — RR-56), the roomState the lobby shows, the auto-reconnect
// with backoff (1, 2, 4, 8 s), the ping badge, `?lag=<ms>` (debug: every message is delayed both ways) and the errors the screen says in words
// (net.error: a code of I18N.onlineErr). No drawing here (ui/online.js draws, online/lobby.js decides what the lobby shows). Client module.
import { CORE_BUILD } from "../../core/build.js";
import { COMPAT } from "../../core/compat.js";
import { CFG } from "../../core/config.js";
import { serverUrls } from "../../core/deploy.js";
import { progress } from "../../core/economy.js";
import { mapOfProgress } from "../../core/progress-rules.js";
import { decodeResult, decodeRoomState } from "../../core/snapshot.js";
import { entitlement, helloFields } from "../entitlement.js";
import { ports } from "../ports.js";
import { ownedFindIds } from "../finds.js";
import { vrand } from "../../core/util.js";
import { makeDelayLine } from "./delay.js";
import { onlineNameField, onlineShareField, setOnlineNameField } from "../save.js";
import { keptLook } from "../outfits.js";
import { debugSearch } from "../native.js";

const BACKOFF = Object.freeze([1, 2, 4, 8]);   // s between reconnect attempts, each lengthened by up to CFG.ONLINE.RECONNECT_JITTER (the last one repeats until REJOIN_TIME has run out)
const PING_EVERY = 4;                          // s between pings of the badge

/**
 * The state the screens read (a copy of it is __bb.online).
 * status: idle (no room) · connecting · open · reconnecting · error (see `error`); error: a key of I18N.onlineErr or null; state: the last roomState; slot: our slot;
 * removed: the owner took us out; result: the last `result` message; snapshot: the last snapshot (step 5 draws from it); ping: ms of the last pong, or null.
 */
export const net = {
  status: "idle", error: /** @type {string | null} */ (null), server: "", code: /** @type {string | null} */ (null), slot: -1,
  state: /** @type {any} */ (null), removed: false, result: /** @type {any} */ (null), snapshot: /** @type {any} */ (null), snapshots: 0,
  ping: /** @type {number | null} */ (null), view: /** @type {number | null} */ (null), notice: /** @type {string | null} */ (null), attempts: 0, sent: 0, lag: 0, jitter: 0,
  sentBy: /** @type {Record<string, number>} */ ({}), dropped: 0, trace: /** @type {string[]} */ ([]),   // SPEC-062: what went out by type, the sends the closed socket refused, and the last messages in and out (a test that times out says what happened)
  netdebug: false,    // SPEC-062 AC 1: the network panel is on (?netdebug=1, or the grown-ups switch; never saved): the hello says so and the Room reports this kid's input queue
  findsOn: false,     // SPEC-076: this connection's welcome said the Room places stickers (a Room of an older build does not: the level shows none)
  resync: false,      // SPEC-063: a (re)welcome came: the next roomState lets the owner's screen tell the Room a step it lost while the socket was closed (lobby.js stepFromRoom)
  econ: { rd: 0, id: 0 },   // SPEC-113 AC 5: the last economy event (round, id) this session applied: an `econ` event at or below it is a copy (a resend after a rejoin) and is not applied again
  awaitLobby: 0   // a result came: the round it ended (rounds count from 1, 0 = none) — until the Room leaves "play" of that round (it says "lobby" right after the result), its old "play" must not start the level again (online/play.js; reset by a welcome and by leaving)
};
// online/play.js asks to be told of the snapshots and the result of the level (set while a level plays)
// SPEC-046 AC 11: the results this session has applied, "<room code>#<id>" — a result is applied once (a rejoin keeps the set: it does not go through fresh(); leaving or a new room clears it)
// SPEC-052: the slots this owner pressed Remove on (lobby.js): their `leave` sound is not played; cleared when a room ends (fresh)
export const removedByMe = /** @type {Set<number>} */ (new Set());
export const applied = /** @type {Set<string>} */ (new Set());
export const hooks = { snapshot: /** @type {null | ((m: any) => void)} */ (null), result: /** @type {null | ((m: any) => void)} */ (null),
  notice: /** @type {null | ((code: string) => void)} */ (null),   // ui/online.js: a refusal the screen says in a toast (levelLocked, notOwner)
  econ: /** @type {null | ((m: any) => void)} */ (null),   // online/play.js (SPEC-113): the Room's economy events (star coins, spent kisses and kits) of this kid
  found: /** @type {null | ((m: { id: string, slot: number }) => void)} */ (null),   // online/play.js (SPEC-076): a kid took the level's sticker (this one: into the save; a friend: a line)
  share: /** @type {null | ((m: { by: number, pct: number }) => void)} */ (null),   // ui/online.js (SPEC-046): the owner changed the share — a toast for everybody
  left: /** @type {null | (() => void)} */ (null),   // ui/online.js (SPEC-063 AC 8b): the room was left (fresh): the lobby's pictures are let go
  roomState: /** @type {null | ((prev: any, next: any) => void)} */ (null) };   // ui/online.js (SPEC-052, SPEC-063): told with the old and the new roomState once the new one is kept — the owner's step first (lobby.stepFromRoom), who joined or left gets its sound
// memory only (AC 5 / RR-56): the session token and the one-time owner key. Nothing here is ever written to a storage
let token = /** @type {string | null} */ (null), ownerKey = /** @type {string | null} */ (null);
let ws = /** @type {WebSocket | null} */ (null), retryTimer = 0, pingTimer = 0, droppedAt = 0, intent = "open";
let welcomed = false;   // this connection got its welcome (the hello was accepted)
let quiet = 0;          // SPEC-068 AC 6: s since the last message of the Room (watchSilence adds the frame times)
let silences = 0;       // SPEC-068: sockets in a row that watchSilence closed; the count (and the backoff step it keeps) is let go once a socket has lived LIVE_STABLE silence limits (`steady`, s)
let steady = 0;
let healthTimer = 0;    // SPEC-060 AC 8: the retry of GET /health while the screen says "the server is updating"
let gen = 0;            // the session's generation: leaving or starting again makes a slow createRoom / socket of the old one drop its answer

// ---------- which server ----------
export { serverUrls };   // SPEC-059: the one builder of /rooms and /ws?room= from a server base (src/core/deploy.js; a Node test and the release smoke use it too)
// ?server=local|staging|prod (debug); else the site and the apps use prod, a page served from localhost over http uses local. An empty address (prod before SPEC-014
// fills it) means "not available yet": the screen says so and nothing connects
export function serverChoice(search = debugSearch(), loc = location) {
  let name = new URLSearchParams(search).get("server");
  if (!name || !Object.hasOwn(CFG.ONLINE.SERVERS, name)) name = loc.protocol === "http:" && (loc.hostname === "localhost" || loc.hostname === "127.0.0.1") ? "local" : "prod";
  // tests (window.__bbOnlineUrl, set by an init script like __bbSeed): the address of the local wrangler they started, in place of CFG.ONLINE.SERVERS.local
  const forced = name === "local" && typeof window !== "undefined" && typeof window.__bbOnlineUrl === "string" ? window.__bbOnlineUrl : "";
  const url = forced || CFG.ONLINE.SERVERS[name] || "";
  return { name, url: serverUrls(url).base };   // the base (a ws or wss address, no path); the URLs of /rooms and /ws come from serverUrls
}

// ---------- what the hello and the lobby messages carry ----------
const clientVersion = () => { try { return document.querySelector('meta[name="game-version"]')?.getAttribute("content") || "0"; } catch (e) { return "0"; } };
// the outfit he wears (paid wardrobe items included) and his own gear — the server trusts them, clamped to the shop's maximums (AC 11)
export const lookMsg = () => ({ type: "setLook", look: keptLook() });   // SPEC-078: + the accessories, by id (a Room that does not know them drops the fields); SPEC-083: the kept look, with only the accessories this device may wear
export function gearMsg() {
  const glove = progress.equip[0] ?? "none", inv = progress.inv;
  return { type: "setGear", glove, gloveCharges: glove === "none" ? 0 : inv[glove] ?? 0, kisses: inv.kisses, kits: inv.rescues, upgrades: { ...progress.upgrades } };
}
// the picked online name (indices into I18N.onlineAdj / onlineAnimal); lobby.js writes it into the save when there is none
// (a kid who never opened the lobby screen has none yet: one is picked at random and stored, so everybody in a room has a name)
export function ensureName() {
  let n = onlineNameField();
  if (!n) { n = { adj: Math.floor(vrand() * CFG.ONLINE.NAME_PARTS), animal: Math.floor(vrand() * CFG.ONLINE.NAME_PARTS) }; setOnlineNameField(n.adj, n.animal); }
  return n;
}
export const nameMsg = () => { const n = ensureName(); return { type: "setName", adj: n.adj, animal: n.animal }; };
// the owner's map (AC 12, core/progress-rules.js mapOfProgress: the Room decodes it with the same file) from his progress, as this device sees it
export const progressMsg = () => ({ type: "setProgress", worlds: mapOfProgress(progress, entitlement()) });
// SPEC-046 AC 4: the owner's saved share of the level's coins for the friends (the Room validates it again)
export const shareMsg = (pct = onlineShareField()) => ({ type: "setShare", pct });

// ---------- the connection ----------
// ?lag: both directions are delayed by net.lag ms; SPEC-062 AC 3 ?jitter: each message by a random 0…net.jitter ms more — but never past the one before it (a socket keeps its order)
// (one delay line per direction, not one timer per message: timers cut their delay to whole milliseconds, so two messages released together could run in the other order — delay.js)
const lastAt = { out: 0, in: 0 }, lines = { out: makeDelayLine(), in: makeDelayLine() };
function later(fn, dir) {
  if (net.lag <= 0 && net.jitter <= 0) return fn();
  const now = performance.now(), at = Math.max(lastAt[dir], now + net.lag + vrand() * net.jitter);
  lastAt[dir] = at;
  lines[dir].push(at, fn);
}
const QUIET = new Set(["snapshot", "input", "ping", "pong"]);
function note(mark, type) { if (QUIET.has(type)) return; net.trace.push(`${Math.round(performance.now())} ${mark}${type}`); if (net.trace.length > 16) net.trace.shift(); }
export function send(msg) {
  if (!ws || ws.readyState !== 1) { net.dropped++; note("✗", msg.type); return false; }
  const text = JSON.stringify(msg), sock = ws;
  net.sent++; net.sentBy[msg.type] = (net.sentBy[msg.type] ?? 0) + 1; note("→", msg.type);
  later(() => { if (sock.readyState === 1) sock.send(text); }, "out");
  return true;
}
function stopTimers() { clearTimeout(retryTimer); clearInterval(pingTimer); clearInterval(healthTimer); retryTimer = 0; pingTimer = 0; healthTimer = 0; }
// the room cannot be used (any more): the screen says why (error), the token is forgotten, the socket closed
export function fail(code) {
  net.error = code; net.status = "error";
  intent = "closed"; token = null; ownerKey = null; stopTimers();
  if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) { /* closed */ } }
  if (code === "serverOlder") watchHealth();
}
// SPEC-072 AC 14: "online is resting" — the room server says busy (a Durable Object over its quota or its spending cap), answers something we have no word for, or cannot be reached while the site itself answers.
// The two ways a page learns it: the server's own `busy` (a 503 with the CORS headers, a refused socket, the Room's `error busy`) and, when the platform answers for it with no CORS headers (the Worker's daily
// quota) or not at all, a failed request with a site that is up (siteAnswers)
// serverOlder (SPEC-060): the Room speaks an older version of the shared game than this client (the site was deployed before its server, or an app is newer than the server): nothing to update on this device
const FATAL = new Set(["roomNotFound", "roomFull", "roomLocked", "rateLimited", "needFull", "roomClosed", "serverOlder"]);

// SPEC-072 AC 14: the room server could not be reached: the phone or the server? The site is asked once (a request of its own origin; any HTTP answer, a 404 too, says the site is there). The URL is
// `version.txt?probe=<time>`, never `./`: the service worker answers `./` from its cache when the network is gone, which would make an offline phone say "resting"; this one it passes to the network,
// where it fails with the phone's own connection (SPEC-054: inside the native app the page is served from the device, so the probe proves nothing there and SPEC-054 decides another check)
async function siteAnswers() {
  try { await fetchQuick(`./version.txt?probe=${Date.now()}`, { cache: "no-store" }); return true; } catch (e) { return false; }
}
// a request that gives up after CFG.ONLINE.HEALTH_TIMEOUT s → the response; it throws when the request fails or times out
async function fetchQuick(url, opts = {}, fetchImpl = fetch) {
  const ctl = typeof AbortController === "function" ? new AbortController() : null, timer = setTimeout(() => { if (ctl) ctl.abort(); }, CFG.ONLINE.HEALTH_TIMEOUT * 1000);
  try { return await fetchImpl(url, ctl ? { ...opts, signal: ctl.signal } : opts); } finally { clearTimeout(timer); }
}
async function unreachable() {
  const mine = gen, up = await siteAnswers();
  if (mine === gen && intent === "open" && !net.error) fail(up ? "resting" : "unreachable");   // (left the screen, or something else ended the session, meanwhile: nothing to say)
}

// ---------- the version check (SPEC-060 AC 7, 8) ----------
/**
 * GET /health once, with a short timeout (CFG.ONLINE.HEALTH_TIMEOUT): the server's COMPAT version against ours →
 * "ok" (the same) · "updateRequired" (the server's is newer: this game must update) · "serverOlder" (the server's is older, or says none: it is being updated) · null (no answer, a wrong one: go on as before).
 * @param {string} base the server base (serverChoice().url) @param {typeof fetch} [fetchImpl]
 * @returns {Promise<"ok" | "updateRequired" | "serverOlder" | null>}
 */
export async function checkCompat(base, fetchImpl = fetch) {
  const url = serverUrls(base).health;
  if (!url) return null;
  try {
    const res = await fetchQuick(url, {}, fetchImpl);
    const body = res.ok ? await res.json() : null;
    if (!body || body.ok !== true) return null;
    const theirs = Number.isInteger(body.compat) ? body.compat : 0;
    return theirs === COMPAT.version ? "ok" : theirs > COMPAT.version ? "updateRequired" : "serverOlder";
  } catch (e) { return null; }
}
/**
 * Called when the Online screen opens or a room link is followed: ask /health first, so the update message comes at once instead of after the kid picked a level. A mismatch ends the session
 * in `error` (updateRequired / serverOlder); otherwise `go` (the link's joinRoom) runs. `go` given: the screen says "connecting" until the answer. A session started meanwhile (Create, Join, Back) drops the answer.
 * @param {(() => void) | null} [go]
 */
export async function preflight(go = null) {
  const mine = gen, srv = serverChoice();
  if (!srv.url) return;
  if (go) net.status = "connecting";
  const verdict = await checkCompat(srv.url);
  if (mine !== gen) return;
  if (verdict === "updateRequired" || verdict === "serverOlder") { fail(verdict); return; }
  if (go) go();
}
// AC 8: "the server is updating" asks /health again every CFG.ONLINE.HEALTH_RETRY s while the screen is open: when the server has caught up the screen turns into the normal entry
function watchHealth() {
  clearInterval(healthTimer);
  const mine = gen;
  const id = healthTimer = setInterval(async () => {   // cleared by its own id: a later watchHealth (or stopTimers) may have put another timer in healthTimer while the check was in flight
    const verdict = await checkCompat(serverChoice().url);
    if (mine !== gen || net.error !== "serverOlder") { clearInterval(id); return; }
    if (verdict === "ok") fresh();                                   // the normal entry (Create room · Join)
    else if (verdict === "updateRequired") fail("updateRequired");   // the other way round now: this game is the old one
  }, CFG.ONLINE.HEALTH_RETRY * 1000);
}
// SPEC-060 AC 5: the level this device built is not the one the Room built (levelSignature): say so, leave the room cleanly (the Room frees the slot, a bot plays it, the others play on), show the update message
export function levelMismatch() {
  // straight on the socket, not through the ?lag delay line (`send` → `later`): fail() closes the socket at once, and a delayed "mismatch" would find it closed and never reach the Room
  if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify({ type: "mismatch" })); net.sent++; net.sentBy.mismatch = (net.sentBy.mismatch ?? 0) + 1; note("→", "mismatch"); } catch (e) { /* closed */ } }
  fail("updateRequired");
}

// SPEC-052: the sound hook hears the old and the new roomState once the new one is kept; a failure there never touches the lobby
function tellRoomState(prev, m) {
  try { if (hooks.roomState) hooks.roomState(prev, m); } catch (e) { /* a sound is not worth the room */ }
}
const FORWARD = new Map([["shareChanged", "share"], ["found", "found"], ["econ", "econ"]]);   // message type → the hook that gets it (SPEC-063 AC 9 the owner's share, SPEC-076 a kid took the level's sticker)
function forward(m) { const hook = FORWARD.get(m.type); if (hook && hooks[hook]) hooks[hook](m); }
// (the owner's map and share go out with the first roomState that names him after EACH welcome: a Room that came back from a deploy may have lost the last choices — it stores the lobby a moment after them —
// and the Room ignores a message that changes nothing; a new owner (the crown passed) says his map and his share, SPEC-046 AC 6)
let progressSent = false, shareSent = false;
// what the Room says goes through the decoders of core/snapshot.js once (SPEC-106): a message that is none is dropped, and everything after reads a checked shape
function onRoomState(raw) {
  const m = decodeRoomState(raw);
  if (!m) return;
  const prev = net.state;
  net.state = m; tellRoomState(prev, m);
  if (m.owner !== net.slot) { progressSent = false; shareSent = false; return; }
  if (!progressSent) { progressSent = true; send(progressMsg()); }
  if (!shareSent && m.phase === "lobby") { shareSent = true; send(shareMsg()); }
}
// a result that lies is dropped in part and told (SPEC-068: each lie is logged, with no content); the OWNER's map goes after every result (the reward is applied first); a guest's map is of no use to the room
function takeResult(raw) {
  const problems = [], m = decodeResult(raw, problems);
  for (const what of problems) ports.logError(new Error("online result: " + what));
  if (!m) return;
  if (m.id) send({ type: "resultAck", id: m.id });   // SPEC-113 AC 5: the Room keeps a result until it is acknowledged (and sends it again at a rejoin); one applied before is acknowledged again, never applied twice (play.js onResult)
  net.result = m;
  if (hooks.result) hooks.result(m);
  if (net.state && net.state.owner === net.slot) send(progressMsg());
}
function onMessage(m) {
  if (!m || typeof m !== "object") return;   // (a line that is no message: nothing)
  note("←", m.type);
  switch (m.type) {
    case "welcome": progressSent = false; shareSent = false; welcomed = true; net.resync = true; token = m.token; net.slot = m.slot; net.findsOn = m.finds === true; net.status = "open"; net.error = null; ownerKey = null; net.awaitLobby = 0; droppedAt = 0; if (!silences) net.attempts = 0; afterWelcome(); break;   // (a welcome ends the drop's REJOIN_TIME clock; only the backoff step is kept while silences count)
    case "roomState": onRoomState(m); break;
    case "snapshot": net.snapshot = m; net.snapshots++; if (hooks.snapshot) hooks.snapshot(m); break;
    case "result": takeResult(m); break;
    case "pong": if (typeof m.t === "number") net.ping = Math.max(0, Math.round(Date.now() - m.t)); break;
    case "removed": net.removed = true; net.state = null; net.status = "error"; net.error = null; intent = "closed"; token = null; stopTimers(); break;
    case "updateRequired": fail("updateRequired"); break;
    case "error":
      if (m.code === "rateLimited" && token) { net.attempts++; net.notice = m.code; }   // busy while we reconnect: one more backoff step, not the end of the session
      else if (m.code === "busy") fail("resting");
      else if (FATAL.has(m.code)) fail(m.code);
      else { net.notice = m.code; if (hooks.notice) hooks.notice(m.code); }
      break;
    default: forward(m); break;   // (a type of a newer Room is nothing: no hook, no error)
  }
}
// after the welcome: who we are in the lobby — name, look, gear (the Room keeps them for the lobby and the level)
let econFor = null;   // the token the economy events counted in net.econ belong to
function afterWelcome() {
  if (token !== econFor) { net.econ = { rd: 0, id: 0 }; econFor = token; }   // SPEC-113 AC 5: the Room counts a kid's event ids from 1 in each slot: a new kid (a new token, maybe another slot) starts again
  const n = nameMsg();
  if (n) send(n);
  send(lookMsg());
  send(gearMsg());
  if (net.view !== null) sendPing();   // a welcome in the middle of a level (the line came back): the Room has no round trip or view of this kid yet
}
// SPEC-062 AC 6: a ping carries the round trip of the last pong (`rtt`): the Room keeps a running estimate per kid for its lag compensation. play.js pings once as a level starts.
// SPEC-096 AC 4: and, in a level, `view` — the ms the other characters are drawn behind the newest snapshot (interp.js delay): the Room rewinds Dad by what this kid really sees
export function sendPing() { send({ type: "ping", t: Date.now(), ...(net.ping !== null ? { rtt: net.ping } : {}), ...(net.view !== null ? { view: net.view } : {}) }); }
function startPing() {
  clearInterval(pingTimer);
  pingTimer = setInterval(sendPing, PING_EVERY * 1000);
  sendPing();
}
function open(code) {
  if (ws) { const old = ws; ws = null; try { old.close(); } catch (e) { /* closed */ } }   // never two sockets of one session
  const srv = serverChoice();
  net.server = srv.name;
  if (!srv.url) { fail("unavailable"); return; }
  let sock;
  try { sock = new WebSocket(serverUrls(srv.url).ws + code); } catch (e) { fail("unreachable"); return; }
  ws = sock; welcomed = false;
  sock.onopen = () => {
    if (ws !== sock) return;
    quiet = 0; steady = 0;
    send({ type: "hello", protocol: CFG.ONLINE.PROTOCOL, core: CORE_BUILD, compat: COMPAT.version, clientVersion: clientVersion(), platform: "web", ...helloFields(), finds: ownedFindIds(), ...(net.netdebug ? { netdebug: true } : {}), ...(token ? { token } : {}), ...(ownerKey ? { ownerKey } : {}) });
    startPing();
  };
  sock.onmessage = e => { quiet = 0; let m; try { m = JSON.parse(e.data); } catch (x) { return; } later(() => { if (ws === sock) onMessage(m); }, "in"); };
  sock.onerror = () => { /* onclose follows */ };
  sock.onclose = () => lose(sock);
}
// the socket is gone (it closed, or it went silent): reconnect with the token
function lose(sock) { if (ws !== sock) return; ws = null; clearInterval(pingTimer); closed(); }
// SPEC-068 AC 6: a phone that changes network keeps a socket that never closes: in a level the Room's snapshots are the heartbeat, in the lobby its pongs (a ping every PING_EVERY s).
// Called every frame with its time (a hidden tab adds none, so coming back is not silence); the limit passed, the socket is closed from here and goes the normal way of a drop.
// A Room that welcomes and then says nothing must not be knocked at for ever: a silence close keeps the backoff growing (welcome does not reset it), LIVE_TRIES of them in a row end the session
// ("unreachable"), and only a socket that has lived LIVE_STABLE limits clears the count
// SPEC-113 AC 5: the acknowledgement of the economy events goes out at most every ACK_GAP_MS (the Room's bucket for messages other than input is 10 a second)
const ACK_GAP_MS = 250;
let ackDue = false, ackAt = 0;
export function econApplied() { ackDue = true; flushAcks(performance.now()); }   // (at once when the gap allows: a hidden tab runs no frames, and the Room sends the whole unacknowledged queue with each new event)
export function flushAcks(nowMs) {
  if (!ackDue || !welcomed || nowMs - ackAt < ACK_GAP_MS) return;
  ackDue = false; ackAt = nowMs;
  send({ type: "econAck", rd: net.econ.rd, id: net.econ.id });
}
export function watchSilence(dt, inLevel) {
  if (!ws || ws.readyState !== 1) return;
  quiet += dt;
  const limit = inLevel ? CFG.ONLINE.LIVE_MS : CFG.ONLINE.LIVE_PINGS * PING_EVERY * 1000;
  if (quiet * 1000 > limit) {
    const sock = ws;
    silences++;
    try { sock.close(); } catch (e) { /* closed */ }
    lose(sock);
  } else if (silences && welcomed && (steady += dt) * 1000 >= CFG.ONLINE.LIVE_STABLE * limit) {
    silences = 0; net.attempts = 0; droppedAt = 0;
  }
}
// the socket closed without our asking: never connected → the server is unreachable (or told us why just before: net.error); had a session → reconnect with the token
function closed() {
  if (intent !== "open" || net.error || net.removed) return;
  if (!token || !welcomed && net.status === "connecting") { unreachable(); return; }   // never connected: the phone, or the server?
  if (silences >= CFG.ONLINE.LIVE_TRIES) { fail("unreachable"); return; }
  if (!droppedAt) droppedAt = Date.now();
  if (Date.now() - droppedAt > CFG.ONLINE.REJOIN_TIME * 1000) { fail("unreachable"); return; }   // the Room has given our slot away by now
  net.status = "reconnecting";
  const wait = BACKOFF[Math.min(net.attempts, BACKOFF.length - 1)] * (1 + vrand() * CFG.ONLINE.RECONNECT_JITTER);   // (jitter: many clients cut at once do not knock at once)
  net.attempts++;
  retryTimer = setTimeout(() => { if (intent === "open" && token) { net.status = "reconnecting"; open(net.code); } }, wait * 1000);
}

// ---------- the actions of the screens ----------
function fresh() {
  stopTimers();
  removedByMe.clear();
  if (ws) { const s = ws; ws = null; try { s.close(); } catch (e) { /* closed */ } }
  Object.assign(net, { econ: { rd: 0, id: 0 }, findsOn: false, status: "idle", error: null, code: null, slot: -1, state: null, removed: false, result: null, snapshot: null, snapshots: 0, ping: null, view: null, notice: null, attempts: 0, awaitLobby: 0, resync: false });
  gen++;
  try { if (hooks.left) hooks.left(); } catch (e) { /* the pictures are not worth the room */ }
  applied.clear();
  ackDue = false;
  token = null; ownerKey = null; intent = "open"; droppedAt = 0; progressSent = false; shareSent = false; welcomed = false; silences = 0; steady = 0;
}
// a failure the page knows without asking the server (no server address yet, the Full game missing): the error screen at once
export function rejectLocal(code) { fresh(); net.status = "connecting"; fail(code); }
// a room to join by its code (typed, or from a link): upper-cased and cut to the alphabet by the caller (cleanCode); a wrong shape is the same "no such room" the server says
export function joinRoom(code) {
  fresh();
  net.code = code; net.status = "connecting";
  if (!validCode(code)) { fail("roomNotFound"); return; }
  open(code);
}
// a new room: POST /rooms with what the hello says about us (the Full game, AC 7), then the socket with the one-time owner key
export async function createRoom() {
  fresh();
  const mine = gen;                                  // an answer that comes after we left (or started another room) is not ours any more
  net.status = "connecting";
  const srv = serverChoice();
  net.server = srv.name;
  if (!srv.url) { fail("unavailable"); return; }
  let res;
  try { res = await fetch(serverUrls(srv.url).rooms, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...helloFields(), share: onlineShareField(), compat: COMPAT.version }) }); }   // SPEC-046 AC 4: the creator's saved share travels with the entitlement
  catch (e) { if (mine === gen && net.status === "connecting") await unreachable(); return; }
  if (mine !== gen || net.status !== "connecting" || intent !== "open") return;   // left the screen meanwhile
  if (res.status === 403) { const why = await res.json().then(b => b && b.error, () => null); if (mine === gen) fail(why === "needFull" ? "needFull" : "other"); return; }   // 403: the Full game is missing — or the Origin was refused, which is no business of the Full game
  if (res.status === 429) { fail("rateLimited"); return; }
  if (res.status === 426 || res.status === 409) { const why = await res.json().then(b => b && b.error, () => null); if (mine === gen) fail(why === "serverOlder" ? "serverOlder" : "updateRequired"); return; }   // SPEC-060: this game is older / the server is older than this game
  if (!res.ok) { fail("resting"); return; }   // anything else that is no success (503 busy, 413, 500, a proxy's page) is the server resting
  const body = await res.json().catch(() => null);
  if (!body || !validCode(body.code)) { fail("other"); return; }   // (the code goes into the socket address and the share link: only a real one)
  if (mine !== gen || net.status !== "connecting" || intent !== "open") return;
  ownerKey = typeof body.ownerKey === "string" ? body.ownerKey : null;
  net.code = body.code;
  open(body.code);
}
// leave the room (the Leave button, Back): the Room frees the slot at once; everything of the session is forgotten
export function leaveRoom() {
  if (ws && ws.readyState === 1 && welcomed) { try { ws.send(JSON.stringify({ type: "leave" })); } catch (e) { /* closing */ } }
  intent = "closed";
  fresh();
  intent = "open";
}
export const alphabet = () => CFG.ONLINE.CODE_ALPHABET;
// what a player typed: upper-cased, the characters outside the alphabet dropped, at most CODE_LEN
export const cleanCode = s => Array.from(String(s ?? "").toUpperCase()).filter(c => alphabet().includes(c)).slice(0, CFG.ONLINE.CODE_LEN).join("");
export const validCode = c => typeof c === "string" && c.length === CFG.ONLINE.CODE_LEN && Array.from(c).every(ch => alphabet().includes(ch));
// the room has a link a grown-up can share: the site's address (CFG.ONLINE.SHARE_BASE, SPEC-014) with ?room=CODE — also from an installed app, so the link opens the web
// game. A page on localhost over http (development, the tests) and a missing SHARE_BASE use the page's own address. `loc` / `base`: the page's location and the site address
export function shareLink(code = net.code, loc = location, base = CFG.ONLINE.SHARE_BASE) {
  const own = loc.protocol === "http:" && (loc.hostname === "localhost" || loc.hostname === "127.0.0.1");
  const u = new URL(base && !own ? base : loc.href);
  u.search = ""; u.hash = "";
  u.searchParams.set("room", code);
  const srv = own ? new URLSearchParams(loc.search).get("server") : null;   // SPEC-090: a debug server travels only with a link made on localhost, never from the site or the app
  if (srv) u.searchParams.set("server", srv);
  return u.toString();
}
// called once by ui/online.js's initOnline: ?lag=<ms> (debug)
export function configureNet(search = debugSearch()) {
  const q = new URLSearchParams(search), ms = (name, max) => { const v = Number(q.get(name)); return Number.isFinite(v) && v > 0 ? Math.min(max, Math.round(v)) : 0; };
  net.lag = ms("lag", 2000);
  net.jitter = ms("jitter", 1000);          // SPEC-062 AC 3: the lag lab — an extra random 0…jitter ms on every message
  net.netdebug = q.get("netdebug") === "1";   // SPEC-062 AC 1
}
// SPEC-062 AC 1: the network panel on or off (the grown-ups switch; ?netdebug=1 at the start): the hello says it when the socket opens, a switch while connected tells the Room with `netdebug`
export function setNetdebug(on) {
  net.netdebug = !!on;
  if (welcomed) send({ type: "netdebug", on: net.netdebug });
}
// the last message of the Room the game may need again (a test or the debug object reads a copy)
export const netInfo = () => ({ status: net.status, error: net.error, server: net.server, code: net.code, slot: net.slot, removed: net.removed, ping: net.ping, lag: net.lag, jitter: net.jitter, netdebug: net.netdebug,
  notice: net.notice, attempts: net.attempts, sent: net.sent, sentBy: { ...net.sentBy }, dropped: net.dropped, trace: [...net.trace], snapshots: net.snapshots, hasToken: token !== null, state: net.state ? JSON.parse(JSON.stringify(net.state)) : null,
  result: net.result ? JSON.parse(JSON.stringify(net.result)) : null });
