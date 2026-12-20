// SPEC-057 AC 3 (protocol fuzzing): the real Worker under `wrangler dev --local`, every client message type of protocol v1 (CLIENT_TYPES) sent as random, mutated, truncated, oversized, wrong-type,
// deeply nested and binary messages, plus floods within and over the per-socket rate limit. What must hold: the Worker never crashes (a fresh valid client still gets a pong and plays a level, /health
// answers), no room is stuck (every room that was fuzzed still answers a ping and tells a newcomer its state, or says why it cannot), the limits answer as specified (tooBig 1009, badJson,
// badMessage, unknownType, the rate close 1008 "rate"), and nothing observable grows without a bound (the workerd process's memory is measured where the OS lets us: it is recorded, and a very
// loose growth bound is asserted).
// Fixed seed (FUZZ_SEED); every session has its own generator, mulberry32(SEED + its id), so a session sends the same messages whatever the other sessions do. The size of a round is FUZZ_ITER messages per
// type (default 25: about 5 s of messages; the whole file well under a minute on CI); the long local run is a documented manual command: `FUZZ_ITER=3000 FUZZ_MEM_SECONDS=60 FUZZ_PROGRESS=1 node --test tests/online/fuzz.test.mjs` (a few minutes
// to 20 minutes), not run in CI. Not a test of the game's rules.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { CFG } from "../../src/core/config.js";
import { CLIENT_TYPES, OWNER_TYPES, parseClientMessage } from "../../online/src/protocol.js";
import { HELLO, INPUT, logged, newRoom, post, sleep, startServer, takeOwnerKey } from "./harness.mjs";

const ITER = Math.max(1, Number(process.env.FUZZ_ITER ?? 25));
const SEED = Number(process.env.FUZZ_SEED ?? 20261201);
const SESSIONS = 6;               // parallel fuzz sockets, each in its own room and from its own fake IP
const PACE = 4;                   // iterations per second per socket (a message + a ping marker each: 8 of the MSG_RATE = 10 messages a second the Room refills; SPEC-072: over the bucket a ping is ignored, and the run would see a Room that never answers)
const MAX = CFG.ONLINE.MAX_MSG;

let server, rssBefore = null;
before(async () => {
  server = await startServer({ vars: { TEST_HELLO_TIMEOUT: "3" } });
  rssBefore = rssMB(server);
}, { timeout: 120_000 });
after(async () => { await server?.stop(); });

// ---------- helpers ----------
function mulberry32(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// one generator per session (mulberry32(SEED + id)): a session sets `cur` right before it builds a case (makeCase is synchronous, so no other session runs in between)
const sessionRngs = Array.from({ length: SESSIONS }, (_, id) => mulberry32(SEED + id));
let cur = sessionRngs[0];
const rng = () => cur();
const pick = list => list[Math.floor(rng() * list.length)];
const between = (lo, hi) => lo + Math.floor(rng() * (hi - lo + 1));
let ipN = 0;
const freshIp = () => `10.57.${(ipN >> 8) & 255}.${ipN++ & 255}`;

/** workerd's working set in MB (the process that listens on the server's port); null where the OS does not tell. Best effort: only recorded */
function rssMB(srv) {
  try {
    const port = new URL(srv.http).port;
    if (process.platform === "win32") {
      const out = execFileSync("powershell", ["-NoProfile", "-Command", `$p=(Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction Stop | Select-Object -First 1).OwningProcess; (Get-Process -Id $p).WorkingSet64`], { encoding: "utf8", timeout: 15_000 });
      return Math.round(Number(out.trim()) / 1048576);
    }
    const pid = execFileSync("sh", ["-c", `lsof -ti tcp:${port} -sTCP:LISTEN | head -1`], { encoding: "utf8", timeout: 10_000 }).trim();
    return pid ? Math.round(Number(execFileSync("sh", ["-c", `ps -o rss= -p ${pid}`], { encoding: "utf8" }).trim()) / 1024) : null;
  } catch { return null; }
}

/** a raw WebSocket client: every text message is parsed and kept; binary and unparsable frames are counted; waiters are woken by messages and by the close */
function raw(srv, code, ip) {
  const ws = new WebSocket(`${srv.ws}/ws?room=${code}&_ip=${ip}`);
  const c = { ws, got: [], nonText: 0, nonJson: 0, closed: null, snaps: 0, waiters: [] };
  const wake = () => { for (const w of [...c.waiters]) w(); };
  c.opened = new Promise((res, rej) => { ws.onopen = () => res(); ws.onerror = () => rej(new Error("socket error")); });
  c.opened.catch(() => {});
  ws.onmessage = e => {
    if (typeof e.data !== "string") { c.nonText++; return; }
    let m; try { m = JSON.parse(e.data); } catch { c.nonJson++; return; }
    if (m && m.type === "snapshot") { c.snaps++; if (c.waiters.length) wake(); return; }   // (a level that runs: the snapshots are counted, not kept)
    c.got.push(m); wake();
  };
  ws.onclose = e => { c.closed = { code: e.code, reason: e.reason }; wake(); };
  c.send = m => ws.send(m);
  /** wait until pred(c) (a message or the close) or ms; → true when it held */
  c.until = (pred, ms = 6000) => new Promise(res => {
    if (pred(c)) return res(true);
    const w = () => { if (pred(c)) { done(true); } };
    const t = setTimeout(() => done(false), ms);
    const done = v => { clearTimeout(t); c.waiters.splice(c.waiters.indexOf(w), 1); res(v); };
    c.waiters.push(w);
  });
  c.take = type => { const i = c.got.findIndex(m => m.type === type); return i < 0 ? null : c.got.splice(i, 1)[0]; };
  return c;
}
const jsonSend = (c, o) => c.send(JSON.stringify(o));

/** connect, say hello (the creator presents his key, a returning kid his token) → { c, token, slot } */
async function hello(srv, code, ip, extra = {}) {
  const c = raw(srv, code, ip);
  await c.opened;
  jsonSend(c, { ...HELLO, ...extra });
  const answered = await c.until(x => x.got.some(m => m.type === "welcome" || m.type === "error" || m.type === "removed" || m.type === "updateRequired") || x.closed);
  if (!answered) {   // a hello nobody answered: the Room is stuck or threw — keep what the Worker printed
    c.ws.close();
    return { c, token: undefined, slot: undefined, error: "noAnswer", logs: server.logs().split("\n").filter(l => /error|exception|uncaught|stack/i.test(l)).slice(-6) };
  }
  const w = c.take("welcome");
  return { c, token: w?.token, slot: w?.slot, error: w ? null : (c.got.find(m => m.type === "error")?.code ?? c.closed?.reason ?? "none") };
}

// ---------- the message generator ----------
const LOOK = { hair: 0, hat: 0, jacket: 0, pants: 0 };
const TEMPLATE = {
  hello: () => ({ ...HELLO }),
  setLook: () => ({ type: "setLook", look: { ...LOOK } }),
  setName: () => ({ type: "setName", adj: 1, animal: 2 }),
  setGear: () => ({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 1, kits: 1, upgrades: { speed: 1 } }),
  setProgress: () => ({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 3, won: 3, stars: "21" } } }),
  setLevel: () => ({ type: "setLevel", world: "park", n: 1 }),
  setShare: () => ({ type: "setShare", pct: 50 }),
  setStep: () => ({ type: "setStep", step: "choosing" }),
  lock: () => ({ type: "lock", on: false }),
  remove: () => ({ type: "remove", slot: 3 }),
  start: () => ({ type: "start" }),
  input: () => INPUT(5, { mx: 0.5, my: -0.5 }),
  netdebug: () => ({ type: "netdebug", on: true }),
  leave: () => ({ type: "leave" }),
  mismatch: () => ({ type: "mismatch" }),
  ping: () => ({ type: "ping", t: 7, rtt: 40 }),
  foundAck: () => ({ type: "foundAck", id: "park-3" }),   // SPEC-076
  econAck: () => ({ type: "econAck", rd: 1, id: 1 }),     // SPEC-113
  resultAck: () => ({ type: "resultAck", id: 1 })
};
assert.deepEqual(Object.keys(TEMPLATE).sort(), [...CLIENT_TYPES].sort(), "the generator knows every client message type");

const nested = (depth, leaf = 1) => { let v = leaf; for (let i = 0; i < depth; i++) v = rng() < 0.5 ? [v] : { a: v }; return v; };
const JUNK = [
  () => null, () => true, () => false, () => 0, () => -1, () => 1, () => 0.5, () => 2 ** 31, () => 2 ** 31 - 1, () => 2 ** 53, () => -(2 ** 53), () => 255, () => 1e300,
  () => "", () => "x", () => "0", () => "__proto__", () => "constructor", () => "\u0000", () => "\ud800", () => "é".repeat(between(1, 50)), () => "<img src=x onerror=alert(1)>",
  () => [], () => [1, 2, 3], () => ({}), () => JSON.parse('{"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted":2}}}'),
  () => nested(between(2, 60)), () => "__INF__", () => "__NINF__", () => "__BIGINT__", () => "__EXP__"
];
// JSON.stringify cannot write these: the placeholders become number texts the parser reads as Infinity, -Infinity, an imprecise integer and an underflow to 0
const finishText = text => text.replace(/"__INF__"/g, "1e999").replace(/"__NINF__"/g, "-1e999").replace(/"__BIGINT__"/g, "123456789012345678901234567890").replace(/"__EXP__"/g, "1e-999");

function mutate(obj) {
  const copy = JSON.parse(JSON.stringify(obj)), keys = Object.keys(copy).filter(k => k !== "type");
  const n = between(1, 3);
  for (let i = 0; i < n; i++) {
    const roll = rng();
    if (!keys.length || roll < 0.15) { copy[pick(["x", "__proto__", "constructor", "name", "deviceId", "token", "slot"])] = pick(JUNK)(); continue; }   // an extra field
    const k = pick(keys);
    if (roll < 0.3) delete copy[k];
    else if (roll < 0.5 && copy[k] && typeof copy[k] === "object" && !Array.isArray(copy[k]) && Object.keys(copy[k]).length) copy[k][pick(Object.keys(copy[k]))] = pick(JUNK)();   // inside a nested object (look, upgrades, worlds)
    else copy[k] = pick(JUNK)();
  }
  return copy;
}

const WRONG_SHAPES = ["null", "true", "7", '"ping"', "[]", "[1,2]", "{}", '{"type":123}', '{"type":null}', '{"type":["ping"]}', '{"type":"__proto__"}', '{"type":"constructor"}', '{"type":"toString"}',
  '{"type":"hasOwnProperty"}', '{"type":"PING"}', '{"type":"ping "}', '{"type":""}', '{"Type":"ping"}'];
/** one test case: { kind, type, data (string | ArrayBuffer), expect } — expect: a protocol error code the Room must answer, "ok" (it must not answer one of the four wire errors), or null (anything but a crash) */
function makeCase(type, i) {
  if (process.env.FUZZ_CONTROL) return { type, kind: "valid", data: JSON.stringify({ type: "ping", t: 5 }) };   // the control run: only valid pings (no churn, no reconnects), to see whether the local server stalls on its own
  const roll = rng();
  const wire = text => ({ type, kind: "", data: text });
  if (roll < 0.18) {   // mutated: the validators decide (the pure parser is the oracle for the wire answer)
    const text = finishText(JSON.stringify(mutate(TEMPLATE[type]())));
    return { ...wire(text), kind: "mutated" };
  }
  if (roll < 0.26) {   // a field removed or the whole message rewritten with another type name
    const o = TEMPLATE[type](); const keys = Object.keys(o).filter(k => k !== "type");
    if (keys.length) delete o[pick(keys)];
    return { ...wire(JSON.stringify(o)), kind: "field-removed" };
  }
  if (roll < 0.36) {   // truncated JSON
    const text = JSON.stringify(TEMPLATE[type]());
    return { ...wire(text.slice(0, between(0, text.length - 1))), kind: "truncated", expect: "badJson" };
  }
  if (roll < 0.40) {   // over the size limit: ASCII
    return { ...wire(JSON.stringify({ ...TEMPLATE[type](), pad: "x".repeat(MAX + between(1, 3000)) })), kind: "oversize", expect: "tooBig" };
  }
  if (roll < 0.43) {   // under it in characters, over in bytes
    return { ...wire(JSON.stringify({ ...TEMPLATE[type](), pad: "é".repeat(Math.floor(MAX / 2) + between(1, 100)) })), kind: "oversize-bytes", expect: "tooBig" };
  }
  if (roll < 0.52) {   // a binary frame: never part of protocol v1
    const bytes = new Uint8Array(between(0, 400)); for (let k = 0; k < bytes.length; k++) bytes[k] = between(0, 255);
    return { ...wire(null), kind: "binary", data: bytes.buffer, expect: "badMessage" };
  }
  if (roll < 0.60) return { ...wire(pick(WRONG_SHAPES)), kind: "wrong-shape" };
  if (roll < 0.66) {   // deep nesting under the size limit, in the fields the validators look into and at the top
    const depth = between(100, 380), deep = nested(depth), o = TEMPLATE[type]();
    const keys = Object.keys(o).filter(k => k !== "type");
    if (keys.length && rng() < 0.7) o[pick(keys)] = deep; else o.deep = deep;
    return { ...wire(JSON.stringify(o)), kind: "nested" };
  }
  if (roll < 0.70) return { ...wire("[".repeat(between(100, 2000))), kind: "nested-array", expect: "badJson" };
  if (roll < 0.74) return { ...wire(pick(["", " ", "\u0000", "{", "}", "{\"type\":", "\"", "undefined", "NaN", "{'type':'ping'}", '{"type":"ping",}', "﻿" + JSON.stringify(TEMPLATE[type]())])), kind: "garbage" };
  return { ...wire(JSON.stringify(TEMPLATE[type]())), kind: "valid" };   // a valid one (a second hello, a start, a lock, … included)
}

/** what the pure parser says about a text message: the wire error code, or "ok" */
const oracle = data => {
  if (typeof data !== "string") return "badMessage";
  const r = parseClientMessage(data);
  return r.ok ? "ok" : r.error;
};
const WIRE_ERRORS = new Set(["tooBig", "badJson", "badMessage", "unknownType", "updateRequired"]);
const KNOWN_ERRORS = new Set([...WIRE_ERRORS, "notOwner", "needHello", "badPhase", "levelLocked", "badSlot", "roomNotFound", "roomFull", "roomLocked", "serverOlder", "needFull", "startFailed", "rateLimited"]);
const stats = { sent: 0, perType: Object.fromEntries(CLIENT_TYPES.map(t => [t, 0])), perKind: /** @type {Record<string, number>} */ ({}), closes: /** @type {Record<string, number>} */ ({}), errors: /** @type {Record<string, number>} */ ({}), reconnects: 0, newRooms: 0, snaps: 0, rss: /** @type {number[][]} */ ([]), latency: /** @type {number[]} */ ([]), stalls: /** @type {number[][]} */ ([]) };
const anomalies = /** @type {string[]} */ ([]);
const note = (what, why) => { if (anomalies.length < 40) anomalies.push(`${what}: ${why}`); };
const bump = (o, k) => { o[k] = (o[k] ?? 0) + 1; };

/** one fuzzing session: a room, a creator socket; on a close it comes back with the token, or in a new room */
async function session(srv, id, iterations) {
  const ip = freshIp();
  const open = async () => {
    const code = await newRoom(srv, freshIp());
    const key = takeOwnerKey(code);
    const h = await hello(srv, code, freshIp(), { ownerKey: key });
    assert.ok(h.token, `a session starts: ${h.error}`);
    stats.newRooms++;
    jsonSend(h.c, TEMPLATE.setProgress());   // the owner has a map: a fuzzed `start` really starts a level
    return { code, ...h };
  };
  let s = await open();
  const rooms = new Set([s.code]);
  const tag = `s${id}`;
  /** the socket was closed (by a limit or a Room's answer): the kid comes back with his token, or in a new room */
  const reconnect = async i => {
    bump(stats.closes, `${s.c.closed.code}:${s.c.closed.reason || "-"}`);
    stats.reconnects++;
    const back = await hello(srv, s.code, freshIp(), { token: s.token });
    if (back.error === "noAnswer") note(`${tag} #${i} reconnect`, `a hello with the old token got no answer in 6 s (room ${s.code}); the Worker printed: ${JSON.stringify(back.logs)}`);
    if (!back.token) { s = await open(); rooms.add(s.code); }
    else s = { code: s.code, ...back };
  };
  for (let i = 0; i < iterations; i++) {
    const type = CLIENT_TYPES[i % CLIENT_TYPES.length];
    cur = sessionRngs[id];
    const cs = makeCase(type, i);
    bump(stats.perKind, cs.kind); stats.perType[type]++; stats.sent++;
    const t0 = Date.now();
    s.c.got.length = 0;
    if (i % 25 === 12) { try { jsonSend(s.c, { type: "start" }); } catch { /* closing */ } }   // some levels run while the garbage comes
    try { s.c.send(cs.data); jsonSend(s.c, { type: "ping", t: 900_000_000 + i }); } catch { /* the socket is closing */ }
    const marker = x => x.got.some(m => m.type === "pong" && m.t === 900_000_000 + i) || x.closed;
    const tSend = Date.now();
    const answered = await s.c.until(marker, 30_000);   // (a machine busy with something else can hold every room of the local server for seconds: a late answer is counted, only none in 30 s is a stuck Room)
    const took = Date.now() - tSend;
    stats.latency.push(took);
    if (took > 3000) stats.stalls.push([tSend, took, id]);
    if (!answered) note(`${tag} #${i} ${type}/${cs.kind}`, "no answer (not even a pong) in 30 s: the Room is stuck");
    if (took > 3000) { s.c.got.length = 0; if (s.c.closed) await reconnect(i); continue; }   // (a stalled exchange: its answers are not matched against the message; a socket that closed meanwhile still comes back)
    const errs = s.c.got.filter(m => m.type === "error").map(m => m.code);
    for (const m of s.c.got) if (m.type !== "pong" && m.type !== "error" && typeof m.type !== "string") note(`${tag} #${i}`, `a message without a type: ${JSON.stringify(m).slice(0, 80)}`);
    for (const e of errs) { bump(stats.errors, e); if (!KNOWN_ERRORS.has(e)) note(`${tag} #${i} ${type}/${cs.kind}`, `unknown error code ${e}`); }
    if (s.c.nonJson) note(`${tag} #${i}`, "the Room sent a text that is not JSON");
    // the wire answer must be the one the validator gives (mutated, constructed and valid cases alike)
    const want = cs.expect ?? oracle(cs.data);
    if (typeof cs.data === "string" || cs.kind === "binary") {
      if (want !== "ok" && type !== "hello") {
        if (!(errs.includes(want) || (want === "updateRequired" && s.c.got.some(m => m.type === "updateRequired")))) note(`${tag} #${i} ${type}/${cs.kind}`, `expected ${want}, got [${errs}] closed=${JSON.stringify(s.c.closed)} data=${typeof cs.data === "string" ? JSON.stringify(cs.data.slice(0, 120)) : "binary"}`);
      } else if (want === "ok" && type !== "hello") {
        const bad = errs.filter(e => WIRE_ERRORS.has(e));
        if (bad.length) note(`${tag} #${i} ${type}/${cs.kind}`, `a message the validator accepts was answered ${bad}: ${cs.data.slice(0, 120)}`);
      }
      if (cs.expect === "tooBig" && s.c.closed?.code !== 1009) note(`${tag} #${i} ${type}/${cs.kind}`, `an oversized message must close with 1009, closed=${JSON.stringify(s.c.closed)}`);
    }
    // not-owner types from a (still) non-owner never succeed; the creator is the owner here, so nothing to assert for them
    void OWNER_TYPES;
    if (s.c.closed) await reconnect(i);
    if (id === 0 && i % 500 === 499) {   // the long run's memory curve: workerd's working set against the work done so far (every session has done about the same)
      const mem = rssMB(srv);
      stats.rss.push([i + 1, stats.newRooms, stats.reconnects, mem]);
      if (process.env.FUZZ_PROGRESS) console.log(`fuzz progress: session 0 at ${i + 1}/${iterations}: ${stats.reconnects} reconnects, ${stats.newRooms} rooms, workerd ${mem} MB`);
    }
    const wait = 1000 / PACE - (Date.now() - t0);
    if (wait > 0) await sleep(wait);
  }
  stats.snaps += s.c.snaps;
  return { ...s, rooms: [...rooms], ip };
}

/** a fresh valid client in a fresh room plays a short level (the test server's `_win` hook): the Worker is not broken, whatever was fuzzed */
async function freshLevel(srv, label) {
  const ip = freshIp(), code = await newRoom(srv, ip), key = takeOwnerKey(code);
  const a = await hello(srv, code, ip, { ownerKey: key }), b = await hello(srv, code, ip);
  assert.ok(a.token && b.token, `${label}: two kids join a fresh room (${a.error}, ${b.error})`);
  jsonSend(a.c, { type: "setName", adj: 3, animal: 4 });
  jsonSend(a.c, TEMPLATE.setProgress());
  jsonSend(a.c, { type: "start" });
  assert.ok(await a.c.until(c => c.snaps > 5, 8000), `${label}: a level runs and snapshots come`);
  a.c.send(JSON.stringify({ type: "_win", hugs: [1, 1], stars: [0, 0] }));
  assert.ok(await a.c.until(c => c.got.some(m => m.type === "result"), 8000), `${label}: the level ends with a result`);
  a.c.ws.close(); b.c.ws.close();
}
async function healthOk(srv) { const r = await fetch(`${srv.http}/health`); const j = await r.json(); return r.status === 200 && j.ok === true; }

// ---------- the tests ----------
test("fuzz: every message type, mutated / truncated / oversized / wrong-type / nested / binary — no crash, the wire errors are the specified ones", { timeout: 120_000 + ITER * CLIENT_TYPES.length * 60 }, async () => {   // (the long run: about 25 ms of wall time per message)
  const total = ITER * CLIENT_TYPES.length, per = Math.ceil(total / SESSIONS);
  const t0 = Date.now();
  const done = await Promise.all(Array.from({ length: SESSIONS }, (_, i) => session(server, i, per)));
  const secs = (Date.now() - t0) / 1000;
  console.log(`fuzz: ${stats.sent} messages in ${secs.toFixed(1)} s over ${SESSIONS} sockets (seed ${SEED}); ${stats.newRooms} rooms, ${stats.reconnects} reconnects`);
  console.log(`fuzz: per kind ${JSON.stringify(stats.perKind)}`);
  console.log(`fuzz: per type ${JSON.stringify(stats.perType)}`);
  console.log(`fuzz: workerd working set (session-0 iteration, rooms, reconnects, MB): ${JSON.stringify(stats.rss)}`);
  console.log(`fuzz: errors answered ${JSON.stringify(stats.errors)}; closes ${JSON.stringify(stats.closes)}; snapshots seen ${stats.snaps}`);
  assert.ok(CLIENT_TYPES.every(t => stats.perType[t] >= Math.floor(ITER * 0.9)), "every type was fuzzed about ITER times");
  const lat = [...stats.latency].sort((a, b) => a - b), q = f => lat[Math.min(lat.length - 1, Math.floor(f * lat.length))];
  console.log(`fuzz: answer time of message + ping (ms): p50 ${q(0.5)}, p95 ${q(0.95)}, p99 ${q(0.99)}, max ${lat.at(-1)}; ${stats.stalls.length} exchanges over 3 s: ${JSON.stringify(stats.stalls.slice(0, 12).map(([t, ms, id]) => [new Date(t).toISOString().slice(11, 19), ms, id]))}`);
  assert.ok(await healthOk(server), "/health still answers");
  assert.ok(!Object.keys(stats.closes).some(k => /^(1011|1006|1005)/.test(k)), `no socket was dropped by a Room error (1011/1006): ${JSON.stringify(stats.closes)}`);
  const crash = server.logs().split("\n").filter(l => /exception|uncaught|TypeError|ReferenceError|RangeError|SyntaxError|Durable Object reset|\[ERROR\]/i.test(l));
  assert.deepEqual(crash, [], "the Worker printed no exception");
  assert.deepEqual(anomalies, [], "no anomaly: every answer is the specified one, no room stuck");
  // every fuzzed room still answers: a ping from its fuzz socket, and a newcomer gets a roomState (or the reason he cannot come in)
  for (const s of done) {
    jsonSend(s.c, { type: "ping", t: 1 });
    assert.ok(await s.c.until(c => c.got.some(m => m.type === "pong") || c.closed, 5000), "the fuzz socket still gets its pong");
    for (const code of s.rooms.slice(-1)) {
      const g = await hello(server, code, s.ip);
      if (g.token) {
        assert.ok(await g.c.until(c => c.got.some(m => m.type === "roomState"), 5000), `room ${code}: the newcomer is told the state`);
        const st = g.c.take("roomState");
        assert.equal(st.slots.length, CFG.ONLINE.MAX_LITTLES, "five slots, whatever was fuzzed");
        assert.ok(["lobby", "play"].includes(st.phase) && typeof st.locked === "boolean" && Number.isInteger(st.n) && st.n >= 1, `a sane roomState: ${JSON.stringify(st).slice(0, 200)}`);
        g.c.ws.close();
      } else assert.ok(["roomLocked", "roomFull", "roomNotFound", "needFull"].includes(g.error), `room ${code}: a refused newcomer is told why (${g.error})`);
    }
    s.c.ws.close();
  }
  const m = await (await fetch(`${server.http}/metrics`)).json();   // (the fresh level that proves the Worker is not broken runs once, in the last test, after every kind of abuse)
  console.log(`fuzz: /metrics ${JSON.stringify(m)}`);
  assert.ok(m.protocolErrors > 0, "the protocol errors were counted");
});

test("floods: within the rate limit nothing is closed; over it the socket is closed with 1008 'rate' and the Room goes on", async () => {
  const ip = freshIp(), code = await newRoom(server, ip), key = takeOwnerKey(code);
  const a = await hello(server, code, ip, { ownerKey: key });
  // 3 s at MSG_RATE messages a second (the bucket's refill rate): never closed, all answered
  for (let s = 0; s < 3; s++) { for (let i = 0; i < CFG.ONLINE.MSG_RATE; i++) { jsonSend(a.c, { type: "ping", t: s * 10 + i }); await sleep(1000 / CFG.ONLINE.MSG_RATE); } }
  assert.equal(a.c.closed, null, "MSG_RATE messages a second is within the limit");
  assert.ok(a.c.got.filter(m => m.type === "pong").length >= 3 * CFG.ONLINE.MSG_RATE - 3, "and they were answered");
  // a burst of 300 in one go: answered up to the burst, ignored past it, closed once the overdraft passes FLOOD_FACTOR bursts
  const b = await hello(server, code, ip);
  for (let i = 0; i < 300; i++) jsonSend(b.c, { type: "ping", t: i });
  assert.ok(await b.c.until(c => c.closed, 5000), "the burst closes the socket");
  assert.deepEqual(b.c.closed, { code: 1008, reason: "rate" });
  assert.ok(b.c.got.filter(m => m.type === "pong").length <= CFG.ONLINE.MSG_BURST, `no more than MSG_BURST answers (${b.c.got.filter(m => m.type === "pong").length})`);
  // a flood of binary frames and of oversized texts: the first oversized text closes (1009); binary frames are answered badMessage until the rate closes it
  const d = await hello(server, code, ip);
  for (let i = 0; i < 100; i++) d.c.send(new Uint8Array(64).buffer);
  assert.ok(await d.c.until(c => c.closed, 5000));
  assert.equal(d.c.closed.code, 1008, "100 binary frames in a burst: closed by the rate");
  assert.ok(d.c.got.filter(m => m.type === "error" && m.code === "badMessage").length >= 1);
  const e = await hello(server, code, ip);
  e.c.send("x".repeat(MAX + 1));
  assert.ok(await e.c.until(c => c.closed, 5000));
  assert.equal(e.c.closed.code, 1009, "an oversized text closes the socket at once: tooBig");
  for (let i = 0; i < 20; i++) { try { e.c.send("y".repeat(5000)); } catch { /* closed */ } }
  // the room and its owner are untouched by all this
  jsonSend(a.c, { type: "ping", t: 4242 });
  assert.ok(await a.c.until(c => c.got.some(m => m.type === "pong" && m.t === 4242), 5000), "the owner still plays");
  a.c.ws.close();
});

test("frames bigger than MAX_MSG, up to megabytes (workerd's own frame limit may close first): the Room answers tooBig or the socket closes; the Room lives", async () => {
  const ip = freshIp(), code = await newRoom(server, ip), key = takeOwnerKey(code);
  const a = await hello(server, code, ip, { ownerKey: key });
  const results = {};
  for (const size of [MAX + 1, 64 * 1024, 1024 * 1024, 1024 * 1024 + 1, 4 * 1024 * 1024]) {
    const c = await hello(server, await (async () => { const k = await newRoom(server, freshIp()); const o = takeOwnerKey(k); const x = await hello(server, k, freshIp(), { ownerKey: o }); x.c.ws.close(); return k; })(), freshIp());
    if (!c.token) { results[size] = `no join: ${c.error}`; continue; }
    try { c.c.send("z".repeat(size)); } catch (err) { results[size] = `send failed ${err.message}`; continue; }
    await c.c.until(x => x.closed, 6000);
    results[size] = `${c.c.got.find(m => m.type === "error")?.code ?? "no error"} / close ${JSON.stringify(c.c.closed)}`;
    c.c.ws.close();
  }
  console.log(`frame sizes: ${JSON.stringify(results)}`);
  for (const [size, r] of Object.entries(results)) assert.ok(/tooBig|close \{"code":(1009|1008|1006|1011)/.test(r), `${size}: ${r}`);
  jsonSend(a.c, { type: "ping", t: 1 });
  assert.ok(await a.c.until(c => c.got.some(m => m.type === "pong"), 5000), "the room answers after the big frames");
  assert.ok(await healthOk(server));
  a.c.ws.close();
});

test("sockets that never say hello are closed after HELLO_TIMEOUT; a hello flood fills at most the five slots; a second hello is refused", async () => {
  const ip = freshIp(), code = await newRoom(server, ip), key = takeOwnerKey(code);
  const a = await hello(server, code, ip, { ownerKey: key });
  const silent = [];
  for (let i = 0; i < 12; i++) { const c = raw(server, code, freshIp()); await c.opened; silent.push(c); }   // twelve strangers that say nothing
  const t0 = Date.now();
  await Promise.all(silent.map(c => c.until(x => x.got.some(m => m.type === "error" && m.code === "badMessage"), 12_000)));
  const took = (Date.now() - t0) / 1000;
  console.log(`hello timeout (test server: 3 s; shipped ${CFG.ONLINE.HELLO_TIMEOUT} s): 12 silent sockets all told badMessage after ${took.toFixed(1)} s`);
  assert.ok(silent.every(c => c.got.some(m => m.type === "error" && m.code === "badMessage")), "every one is told badMessage (the close handshake of a hibernating socket can be slow in wrangler: review-lobby.test.mjs)");
  assert.ok(took < 8, "within about HELLO_TIMEOUT");
  assert.match(await logged(server, /"ev":"hello_timeout"/), /"ev":"hello_timeout"/);
  // a flood of hellos at once: five slots, the rest roomFull
  const sockets = await Promise.all(Array.from({ length: 12 }, async () => { const c = raw(server, code, freshIp()); await c.opened; jsonSend(c, HELLO); return c; }));
  await Promise.all(sockets.map(c => c.until(x => x.got.some(m => m.type === "welcome" || m.type === "error"), 6000)));
  const welcomed = sockets.filter(c => c.got.some(m => m.type === "welcome")).length;
  assert.equal(welcomed, CFG.ONLINE.MAX_LITTLES - 1, "four free slots filled, the others told roomFull");
  assert.ok(sockets.filter(c => !c.got.some(m => m.type === "welcome")).every(c => c.got.some(m => m.type === "error" && m.code === "roomFull")));
  // a second hello on a joined socket
  const joined = sockets.find(c => c.got.some(m => m.type === "welcome"));
  jsonSend(joined, HELLO);
  assert.ok(await joined.until(c => c.got.some(m => m.type === "error" && m.code === "badMessage"), 4000), "a second hello is badMessage");
  for (const c of sockets) c.ws.close();
  a.c.ws.close();
});

test("an unbounded memory check: 5 s (FUZZ_MEM_SECONDS) of 2 KB garbage at the rate limit on fifteen sockets; the workerd working set is recorded (growth beyond a loose bound fails)", async () => {
  const before = rssMB(server);
  const kids = [];   // SPEC-072: MSG_RATE messages a second a socket: three rooms of five sockets carry the same load as the five sockets of 30 a second did
  for (let r = 0; r < 3; r++) {
    const ip = freshIp(), code = await newRoom(server, ip), key = takeOwnerKey(code);
    kids.push(await hello(server, code, ip, { ownerKey: key }), ...await Promise.all([1, 2, 3, 4].map(() => hello(server, code, ip))));
  }
  const junk = JSON.stringify({ type: "setName", adj: 1, animal: 1, pad: "q".repeat(1900) });
  const seconds = Number(process.env.FUZZ_MEM_SECONDS ?? 5);
  let sentBytes = 0;
  const marks = [];
  for (let s = 0; s < seconds; s++) {
    for (const k of kids) for (let i = 0; i < CFG.ONLINE.MSG_RATE; i++) { try { k.c.send(i % 2 ? junk : JSON.stringify({ type: "setLook", look: { hair: s % 2, hat: i % 3, jacket: 1, pants: 1 } })); sentBytes += junk.length; } catch { /* closed */ } }
    await sleep(1000);
    for (const k of kids) { k.c.got.length = 0; k.c.snaps = 0; }
    if (s % 5 === 4) marks.push(rssMB(server));
  }
  const after = rssMB(server);
  console.log(`memory: workerd working set before the fuzz ${rssBefore} MB, before this test ${before} MB, ${marks.join(" / ")} MB during, after ${after} MB; ${(sentBytes / 1048576).toFixed(1)} MB sent in ${seconds} s`);
  assert.ok(kids.every(k => !k.c.closed), "MSG_RATE messages a second is within the rate limit: nobody was closed");
  if (before !== null && after !== null) assert.ok(after - before < 150, `the working set did not run away (${before} → ${after} MB)`);
  for (const k of kids) k.c.ws.close();
  await sleep(500);
});

test("after everything (the fuzz, the floods, the big frames, the memory run): a fresh room, two kids and a level; /health; the room-state sizes cannot be observed from outside (see the report)", async () => {
  await freshLevel(server, "at the end");
  assert.ok(await healthOk(server));
  const m = await (await fetch(`${server.http}/metrics`)).json();
  console.log(`end: /metrics ${JSON.stringify(m)}; workerd ${rssBefore} MB at the start → ${rssMB(server)} MB now`);
  const r = await post(server, "/rooms", { ip: freshIp(), body: "x".repeat(300) });
  assert.equal(r.status, 413, "POST /rooms with a body over 256 characters is refused unread (SPEC-072 AC 10)");
});
