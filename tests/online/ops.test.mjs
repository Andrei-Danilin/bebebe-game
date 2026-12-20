// SPEC-014 step C on the real Worker (wrangler dev --local): AC 8 (the protocol gate: the previous version for 30 days, else updateRequired), AC 6 (GET /metrics from the Stats object:
// open on staging, only with the secret header in production), AC 5 (what the Worker logs: event names and numbers, never a code, a token, a name or an address), and the hello-then-drop
// slot holding (a kid who drops right after joining frees his slot at once). The restart of the Room (AC 4) is tested in play.test.mjs / share.test.mjs / life.test.mjs (the whole
// server restarts mid-lobby, mid-level, with a kept result) and in tests/online.spec.js (the client's screen).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CFG, } from "../../src/core/config.js";
import { I18N } from "../../src/i18n.js";
import { acceptedProtocol, parseClientMessage } from "../../online/src/protocol.js";
import { SlidingLimit, WindowLog, armLeases, dropLease, holdLease, leaseAlarm, loadWindows, saveWindows } from "../../online/src/limits.js";
import { HELLO, connect, drain, issuedTokens, join, newRoom, sleep, startServer, takeOwnerKey, until } from "./harness.mjs";

const DAY = 86_400_000, day = s => Date.parse(s + "T00:00:00Z");
let n = 1;
const ip = () => `10.47.${(n >> 8) & 255}.${n++ & 255}`;
const KEYS = ["roomsLive", "playersLive", "roomsCreatedToday", "slowSteps", "protocolErrors", "rejectedJoins", "compatOld", "compatNew", "levelMismatches"];   // (SPEC-060: the last three)
const STAGING_KEY = "s".repeat(24);   // SPEC-072 AC 11: staging has no METRICS_OPEN any more: its /metrics answers only this key (a test server's own secret)
const metrics = async (srv, headers = srv === staging || srv === counting ? { "X-Metrics-Key": STAGING_KEY } : {}) => fetch(`${srv.http}/metrics`, { headers });
// polls /metrics until `ok(m)`; the counters are batched (TEST_STATS_FLUSH_MS 200 here)
async function metricsUntil(srv, ok, ms = 10_000) {
  const end = Date.now() + ms;
  for (;;) {
    const m = await (await metrics(srv)).json();
    if (ok(m) || Date.now() > end) return m;
    await sleep(150);
  }
}

// ---------- AC 8: the protocol gate ----------
test("AC 8: the current protocol is served; the previous one for PROTOCOL_GRACE_DAYS after the day the current began; every other number is updateRequired", () => {
  const cfg = { PROTOCOL: 2, PROTOCOL_GRACE_DAYS: 30, PROTOCOL_HISTORY: [{ protocol: 1, since: "2026-01-01" }, { protocol: 2, since: "2026-03-01" }], MAX_MSG: 2048 };
  const at = s => day(s);
  assert.equal(acceptedProtocol(2, at("2030-01-01"), cfg), true, "the current one, always");
  assert.equal(acceptedProtocol(1, at("2026-03-01"), cfg), true, "the day of the bump");
  assert.equal(acceptedProtocol(1, at("2026-03-01") + 30 * DAY - 1, cfg), true, "the last millisecond of the 30 days");
  assert.equal(acceptedProtocol(1, at("2026-03-01") + 30 * DAY, cfg), false, "30 days after: updateRequired");
  assert.equal(acceptedProtocol(1, at("2027-01-01"), cfg), false);
  for (const p of [0, 3, 99, -1, 1.5, NaN, "2", "1", null, undefined, {}]) assert.equal(acceptedProtocol(p, at("2026-03-02"), cfg), false, `unknown ${String(p)}`);
  // only the immediately previous version: with three entries the oldest is out the day the newest began
  const three = { ...cfg, PROTOCOL: 3, PROTOCOL_HISTORY: [...cfg.PROTOCOL_HISTORY, { protocol: 3, since: "2026-03-10" }] };
  assert.deepEqual([1, 2, 3].map(p => acceptedProtocol(p, at("2026-03-11"), three)), [false, true, true]);
  // a history that does not end at PROTOCOL grants nothing but the current one
  assert.equal(acceptedProtocol(1, at("2026-03-02"), { ...cfg, PROTOCOL: 5 }), false);
  // the shipped table: ends at PROTOCOL, in order, real days
  const h = CFG.ONLINE.PROTOCOL_HISTORY;
  assert.equal(h.at(-1).protocol, CFG.ONLINE.PROTOCOL);
  assert.deepEqual(h.map(e => e.protocol), [...h.map(e => e.protocol)].sort((a, b) => a - b));
  for (const e of h) assert.ok(Number.isFinite(day(e.since)) && /^\d{4}-\d{2}-\d{2}$/.test(e.since), e.since);
  assert.equal(CFG.ONLINE.PROTOCOL_GRACE_DAYS, 30);
  // the parser: an accepted older hello passes with its own number; an unknown one is updateRequired
  const hello = p => JSON.stringify({ type: "hello", protocol: p, clientVersion: "1.0.0", platform: "web", entitlement: "free" });
  const ok = parseClientMessage(hello(1), cfg, at("2026-03-05"));
  assert.deepEqual([ok.ok, ok.msg?.protocol], [true, 1]);
  assert.deepEqual(parseClientMessage(hello(1), cfg, at("2026-05-05")), { ok: false, error: "updateRequired" });
  for (const p of [0, 3, 99]) assert.deepEqual(parseClientMessage(hello(p), cfg, at("2026-03-05")), { ok: false, error: "updateRequired" }, String(p));
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: "hello", clientVersion: "1", platform: "web", entitlement: "free" }), cfg).error, "badMessage", "no number at all is a malformed hello");
});

// ---------- SPEC-072 AC 6: the lease book (pure: over a Map, the way a Durable Object's storage is used; `wrangler dev` never evicts, so only here can an eviction be shown) ----------
const mapStorage = m => ({ get: async k => m.get(k), put: async (k, v) => { m.set(k, structuredClone(v)); }, delete: async k => { m.delete(k); } });
const CAP = CFG.ONLINE.ROOMS_OPEN_PER_IP, LEASE_MS = CFG.ONLINE.LEASE_S * 1000;

test("a rebuilt lease book still enforces the cap: the count is in the storage, not in memory (an evicted Limiter forgets nothing)", async () => {
  const m = new Map(), t0 = 5_000_000;
  for (let i = 0; i < CAP; i++) assert.equal(await holdLease(mapStorage(m), `room${i}`, CAP, t0), "new", `room ${i}`);
  assert.equal(await holdLease(mapStorage(m), "one-too-many", CAP, t0 + 1000), false, "built again on the same storage: the next room is still refused");
  assert.equal(await holdLease(mapStorage(m), "room0", CAP, t0 + 2000), "renewed", "a room that holds a place renews it (it takes no new one)");
  await dropLease(mapStorage(m), "room3", t0 + 3000);
  assert.equal(await holdLease(mapStorage(m), "one-too-many", CAP, t0 + 4000), "new", "a released place is free at once");
});

test("a lease that is not renewed expires; one that is renewed does not; a renewal passes the cap; an empty book leaves no row", async () => {
  const m = new Map(), s = mapStorage(m), t0 = 9_000_000;
  for (let i = 0; i < CAP; i++) await holdLease(s, `room${i}`, CAP, t0);
  assert.equal(await holdLease(s, "late", CAP, t0 + LEASE_MS - 1), false, "just before the lease runs out: still held");
  assert.equal(await holdLease(s, "late", CAP, t0 + LEASE_MS), "new", "LEASE_S later every lease that was not renewed is gone");
  await holdLease(s, "room9", Infinity, t0 + LEASE_MS + 10);   // (a renewal of a room whose lease had run out: counted again, whatever the cap says)
  for (let i = 0; i < CAP; i++) await dropLease(s, `room${i}`, t0 + LEASE_MS + 20);
  await dropLease(s, "late", t0 + LEASE_MS + 20); await dropLease(s, "room9", t0 + LEASE_MS + 20);
  assert.equal(m.size, 0, "nothing is kept for an address with no room in play");
});

// SPEC-072 review: the Limiter's alarm falls just after the last lease runs out, forgets the leases that ran out and, with none left, deletes the object's rows (a storage with an alarm, over a Map)
test("the Limiter's alarm: set for the last lease, prunes what ran out, wipes the object when none is left", async () => {
  const m = new Map(), alarm = { at: null, wiped: 0 }, t0 = 1_000_000;
  const s = { ...mapStorage(m), setAlarm: async at => { alarm.at = at; }, deleteAlarm: async () => { alarm.at = null; }, deleteAll: async () => { m.clear(); alarm.wiped++; } };
  await armLeases(s, t0);
  assert.equal(alarm.at, null, "no lease: no alarm");
  await holdLease(s, "a", CAP, t0); await holdLease(s, "b", CAP, t0 + 5000);
  await armLeases(s, t0 + 5000);
  assert.ok(alarm.at >= t0 + 5000 + LEASE_MS && alarm.at < t0 + 5000 + LEASE_MS + 1000, "the alarm falls when the last lease runs out");
  await leaseAlarm(s, t0 + LEASE_MS + 100);
  assert.deepEqual(Object.keys(m.get("leases")), ["b"], "a was pruned, b is still held");
  assert.ok(alarm.at > t0 + LEASE_MS, "and the alarm is set again for b");
  await leaseAlarm(s, alarm.at);
  assert.deepEqual([m.size, alarm.wiped], [0, 1], "none left: the object's rows are deleted");
});

// SPEC-113 AC 7: the minute windows are written down by a WindowLog — after every WINDOW_SAVE_EVERY counted hits, however full the window is — read back by a woken Limiter, kept alive by the alarm and
// deleted with the rest when nothing is left
const windowStorage = (m, count) => ({
  ...mapStorage(m), put: async (k, v) => { count.puts++; m.set(k, structuredClone(v)); },
  setAlarm: async at => { count.alarms++; count.at = at; }, getAlarm: async () => count.at, deleteAlarm: async () => { count.at = null; }, deleteAll: async () => { m.clear(); count.wiped++; }
});
test("the Limiter's windows: one write per WINDOW_SAVE_EVERY hits and one alarm — also for an address that stays at its limit, whose every hit finds the window full; a refused write is not the address's problem", async () => {
  const limit = CFG.ONLINE.JOINS_PER_IP_MIN, every = CFG.ONLINE.WINDOW_SAVE_EVERY, t0 = 3_000_000;
  const mk = () => {
    const m = new Map(), count = { puts: 0, alarms: 0, at: null, wiped: 0 }, rooms = new SlidingLimit(5, 60_000), joins = new SlidingLimit(limit, 60_000);
    return { m, count, rooms, joins, log: new WindowLog(windowStorage(m, count), rooms, joins, every) };
  };
  const steady = mk();                                          // one join every 3 s for 5 minutes: 20 a minute, every one the one that makes the window full
  let took = 0;
  for (let t = t0; t < t0 + 300_000; t += 3000) if (steady.joins.hit(t)) { took++; await steady.log.checkpoint(t); }
  assert.equal(took, 100);
  assert.equal(steady.count.puts, took / every, `${steady.count.puts} writes for ${took} accepted joins`);
  assert.equal(steady.count.alarms, 1, "the alarm is set once: it sets itself again when it runs");
  const burst = mk();                                           // 20 joins in two seconds, then the Limiter is evicted: at most every - 1 are lost
  for (let i = 0; i < limit; i++) { burst.joins.hit(t0 + i * 100); await burst.log.checkpoint(t0 + i * 100); }
  assert.equal(burst.m.get("windows").joins.length, limit, "the full minute is what is on disk");
  const odd = mk();
  for (let i = 0; i < 7; i++) { odd.joins.hit(t0 + i); await odd.log.checkpoint(t0 + i); }
  assert.ok(odd.joins.stamps.length - odd.m.get("windows").joins.length < every, "an eviction loses fewer than WINDOW_SAVE_EVERY hits");
  const failing = mk();
  failing.log.storage.put = async () => { throw new Error("Exceeded allowed rows written in Durable Objects free tier."); };
  for (let i = 0; i < every; i++) failing.joins.hit(t0 + i);
  for (let i = 0; i < every - 1; i++) await failing.log.checkpoint(t0 + i);
  assert.equal(await failing.log.checkpoint(t0 + every), false, "no throw: the join goes on, counted in memory");
});
test("the Limiter's windows: a rebuilt Limiter reads the minute back; the alarm keeps it a minute and then wipes the object", async () => {
  const limit = CFG.ONLINE.JOINS_PER_IP_MIN, t0 = 3_000_000;
  const m = new Map(), alarm = { at: null, wiped: 0 };
  const s = { ...mapStorage(m), setAlarm: async at => { alarm.at = at; }, deleteAlarm: async () => { alarm.at = null; }, deleteAll: async () => { m.clear(); alarm.wiped++; } };
  const rooms = new SlidingLimit(5, 60_000), joins = new SlidingLimit(limit, 60_000);
  for (let i = 0; i < 12; i++) joins.hit(t0 + i * 1000);
  rooms.hit(t0 + 500);
  await saveWindows(s, rooms, joins);
  await armLeases(s, t0 + 12_000);
  assert.ok(alarm.at >= t0 + 11_000 + 60_000 && alarm.at < t0 + 11_000 + 61_000, "the alarm falls a minute after the last hit");
  const back = { rooms: new SlidingLimit(5, 60_000), joins: new SlidingLimit(limit, 60_000) };
  await loadWindows(s, back.rooms, back.joins, t0 + 30_000);                                 // an evicted Limiter wakes 30 s later
  assert.equal(back.joins.stamps.length, 12);
  let accepted = 0;
  for (let i = 0; i < 20; i++) if (back.joins.hit(t0 + 30_000 + i)) accepted++;
  assert.equal(accepted, limit - 12, "the minute goes on: only the rest of the budget is left");
  const late = { rooms: new SlidingLimit(5, 60_000), joins: new SlidingLimit(limit, 60_000) };
  await loadWindows(s, late.rooms, late.joins, t0 + 11_000 + 60_000 + 10);                  // a minute after the last hit: nothing counts any more
  assert.deepEqual([late.joins.stamps.length, late.rooms.stamps.length], [0, 0]);
  await leaseAlarm(s, t0 + 11_000 + 60_000 + 100);
  assert.deepEqual([m.size, alarm.wiped], [0, 1], "nothing left (no lease, no live hit): the object's rows are deleted");
  await loadWindows(mapStorage(new Map([["windows", { rooms: "x", joins: [t0 + "", "a", null, t0 - 1, t0 + 5] }]])), late.rooms, late.joins, t0);   // a damaged row: only the numbers inside the minute count
  assert.deepEqual([late.joins.stamps, late.rooms.stamps], [[t0 - 1, t0 + 5], []]);
});

// ---------- the servers ----------
let staging, prod, noKey, quick, counting;   // `counting`: the server of the counts test alone — a room another test made would be counted in its own time (the Rooms batch their counters), and a delta of one would read two
before(async () => {
  [staging, prod, noKey, quick, counting] = await Promise.all([
    startServer({ env: "staging", vars: { TEST_EMPTY_TTL: "1", METRICS_KEY: STAGING_KEY } }),
    startServer({ env: "production", vars: { METRICS_KEY: "k".repeat(24) } }),
    startServer({ env: "production" }),
    startServer({ vars: { TEST_QUICK_DROP: String(CFG.ONLINE.QUICK_DROP) } }),   // the shipped value (the harness default is 0)
    startServer({ env: "staging", vars: { TEST_EMPTY_TTL: "1", METRICS_KEY: STAGING_KEY } })]);
}, { timeout: 240_000 });
after(async () => { await Promise.all([staging, prod, noKey, quick, counting].map(s => s?.stop())); });

test("AC 8: a hello with an unknown protocol gets updateRequired and the socket closes; a hello with the current one does not", async () => {
  const code = await newRoom(staging, ip());
  const old = connect(staging, code, { ip: ip() });
  await old.opened;
  old.send({ ...HELLO, protocol: 99 });
  assert.deepEqual(await old.recv("updateRequired"), { type: "updateRequired", protocol: CFG.ONLINE.PROTOCOL });
  assert.equal((await old.closed).reason, "updateRequired");
  const gone = connect(staging, code, { ip: ip() });
  await gone.opened;
  gone.send({ ...HELLO, protocol: 0 });
  assert.equal((await gone.recv("updateRequired")).type, "updateRequired");
  const { welcome } = await join(staging, code, { ip: ip() });
  assert.equal(typeof welcome.slot, "number");
});

// ---------- AC 6: GET /metrics ----------
test("AC 6: /metrics on staging (with its key) counts only: rooms and kids live now, today's rooms created, slow steps, protocol errors, refused joins", async () => {
  const base = await (await metrics(counting)).json();
  assert.deepEqual(Object.keys(base).sort(), [...KEYS].sort());
  for (const k of KEYS) assert.ok(Number.isInteger(base[k]) && base[k] >= 0, `${k} is a count`);
  assert.equal((await metrics(counting)).headers.get("cache-control"), "no-store");
  const who = ip(), code = await newRoom(counting, who);
  const kids = [];
  for (let i = 0; i < 5; i++) kids.push(await join(counting, code, { ip: who }));
  let m = await metricsUntil(counting, x => x.playersLive >= base.playersLive + 5 && x.roomsCreatedToday >= base.roomsCreatedToday + 1);
  assert.deepEqual([m.roomsLive - base.roomsLive, m.playersLive - base.playersLive, m.roomsCreatedToday - base.roomsCreatedToday], [1, 5, 1], "one room, five kids, one created");
  // a sixth kid is turned away (roomFull), a message that is no protocol is an error
  const sixth = connect(counting, code, { ip: who });
  await sixth.opened;
  sixth.send({ ...HELLO });
  assert.equal((await sixth.recv("error")).code, "roomFull");
  kids[0].c.send("not json at all");
  assert.equal((await kids[0].c.recv("error")).code, "badJson");
  m = await metricsUntil(counting, x => x.rejectedJoins >= base.rejectedJoins + 1 && x.protocolErrors >= base.protocolErrors + 1);
  assert.ok(m.rejectedJoins >= base.rejectedJoins + 1, "the refused join is counted");
  assert.ok(m.protocolErrors >= base.protocolErrors + 1, "the bad message is counted");
  // a kid leaves: the count follows; the room empties and closes: the room goes
  kids[4].c.send({ type: "leave" });
  m = await metricsUntil(counting, x => x.playersLive === base.playersLive + 4);
  assert.equal(m.playersLive - base.playersLive, 4);
  for (const k of kids) k.c.close();
  m = await metricsUntil(counting, x => x.roomsLive === base.roomsLive && x.playersLive === base.playersLive, 15_000);
  assert.deepEqual([m.roomsLive, m.playersLive], [base.roomsLive, base.playersLive], "the room closed (TEST_EMPTY_TTL 1): nothing is live");
  // the numbers are the only thing it says
  const body = JSON.stringify(m);
  assert.ok(!body.includes(code), "no room code");
  assert.deepEqual(Object.values(m).filter(v => typeof v !== "number"), []);
});

// SPEC-072 AC 11: staging writes (and shares the account's quota with production): its /metrics is behind its key like production's
test("staging's /metrics needs its key: no METRICS_OPEN in the staging environment of wrangler.toml, a plain 404 without the key, the counts with it", async () => {
  const toml = readFileSync(new URL("../../online/wrangler.toml", import.meta.url), "utf8");
  const stagingVars = toml.slice(toml.indexOf("[env.staging.vars]"), toml.indexOf("[env.staging.observability]"));
  assert.ok(!stagingVars.includes("METRICS_OPEN"), "the staging environment sets no METRICS_OPEN");
  const none = await metrics(staging, {});
  assert.deepEqual([none.status, await none.json()], [404, { error: "notFound" }]);
  assert.equal((await metrics(staging, { "X-Metrics-Key": "x".repeat(24) })).status, 404, "a wrong key");
  const ok = await metrics(staging);
  assert.equal(ok.status, 200);
  assert.deepEqual(Object.keys(await ok.json()).sort(), [...KEYS].sort());
});

test("AC 6: slow steps are counted from a late timer on Workers, where the clock only moves between events (a level is played and ended)", async () => {
  const base = await (await metrics(staging)).json();
  const who = ip(), code = await newRoom(staging, who), a = await join(staging, code, { ip: who });
  a.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "3" } } });
  await until(a.c, "roomState", m => m.map?.park);
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  await a.c.recv("snapshot");
  a.c.send(JSON.stringify({ type: "_win", hugs: [], stars: [] }));
  await a.c.recv("result");
  await sleep(300);
  assert.match(staging.logs(), /"ev":"level_end"[^\n]*"late_steps":\d+/, "the level's log line carries the late timer count (it replaces slow_steps, which reads 0 on Workers)");
  const m = await metricsUntil(staging, x => x.slowSteps >= base.slowSteps, 3000);
  assert.ok(Number.isInteger(m.slowSteps) && m.slowSteps >= base.slowSteps, "slowSteps is a count that only grows");
  a.c.close();
});

test("AC 6: /metrics in production is a plain 404 without the secret header, with a wrong or short one, and when no METRICS_KEY is set at all; with the right key it answers", async () => {
  const key = "k".repeat(24);
  for (const [name, h] of [["no header", {}], ["wrong key", { "X-Metrics-Key": "j".repeat(24) }], ["a prefix", { "X-Metrics-Key": key.slice(0, 23) }], ["longer", { "X-Metrics-Key": key + "k" }], ["empty", { "X-Metrics-Key": "" }]]) {
    const r = await metrics(prod, h);
    assert.equal(r.status, 404, name);
    assert.deepEqual(await r.json(), { error: "notFound" }, `${name}: it says nothing about being there`);
  }
  const ok = await metrics(prod, { "X-Metrics-Key": key });
  assert.equal(ok.status, 200);
  assert.deepEqual(Object.keys(await ok.json()).sort(), [...KEYS].sort());
  // no secret set (a deployment that forgot it): nothing opens it, not even a header that names nothing
  for (const h of [{}, { "X-Metrics-Key": "" }, { "X-Metrics-Key": "undefined" }, { "X-Metrics-Key": "k".repeat(24) }]) assert.equal((await metrics(noKey, h)).status, 404, JSON.stringify(h));
  // and the route obeys the Origin check like every other
  assert.equal((await metrics(prod, { "X-Metrics-Key": key, Origin: "https://evil.example" })).status, 403);
});

// ---------- AC 5: what the Worker logs ----------
test("AC 5: after a played room the log holds event names and numbers only — no room code, token, owner key, picked or typed name, or address", async () => {
  const who = ip(), code = await newRoom(staging, who);
  const ownerKey = takeOwnerKey(code);   // (taken back: the first join below is then a plain kid — this test is about the log, not the crown)
  const a = await join(staging, code, { ip: who, guest: true }), b = await join(staging, code, { ip: who, guest: true });
  // names are two indices (picked); a typed name never leaves the device — a client that sent one anyway is refused as a bad message and the text is not logged
  a.c.send({ type: "setName", adj: 3, animal: 5 });
  b.c.send({ type: "setName", adj: 7, animal: 9 });
  a.c.send({ type: "setName", adj: "Tito", animal: "Mila" });
  assert.equal((await a.c.recv("error")).code, "badMessage");
  a.c.send({ type: "setLook", look: { hair: 1, hat: 2, jacket: 3, pants: 4 } });
  a.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "3" } } });   // (a guest: notOwner)
  drain(a.c, "error");
  b.c.close();
  await until(a.c, "roomState", m => m.slots[1].connected === false);
  const back = await join(staging, code, { ip: who, guest: true, hello: { token: b.welcome.token } });   // a rejoin with the token
  assert.equal(back.welcome.token, b.welcome.token);
  a.c.send({ type: "leave" });
  await sleep(600);
  const out = staging.logs().replaceAll(staging.http, "<server>").replaceAll(staging.ws, "<server>").replace(/GET \/ws\?[^\n]*|POST \/rooms\?[^\n]*/g, "");
  assert.match(out, /"ev":"room_created"/);
  assert.match(out, /"ev":"player_rejoined"/);
  const secrets = [code, ownerKey, a.welcome.token, b.welcome.token, ...issuedTokens, who, "Tito", "Mila", "127.0.0.1", "::1"];
  for (const s of secrets) if (s) assert.ok(!out.includes(s), `a secret (${s.length > 8 ? s.slice(0, 4) + "…" : s}) is in the log`);
  // every name a kid could have picked, in every language
  const words = Object.values(I18N).flatMap(l => [...l.onlineAdj, ...l.onlineAnimal]);
  // the Worker's own lines (they start with "{") are { ev, numbers }: no text field can carry anything
  const lines = out.split("\n").map(l => l.trim()).filter(l => l.startsWith('{"ev"'));
  const logged = lines.join(String.fromCharCode(10));
  for (const w of words) assert.ok(!logged.includes(w), `the picked-name word "${w}" is in a log line`);
  assert.ok(lines.length > 10, `${lines.length} log lines of the Worker`);
  for (const l of lines) {
    const o = JSON.parse(l);
    assert.equal(typeof o.ev, "string", l);
    assert.match(o.ev, /^[a-z_]+$/, l);
    for (const [k, v] of Object.entries(o)) if (k !== "ev") assert.equal(typeof v, "number", `${k} in ${l}`);
  }
  back.c.close();
});

test("AC 5: production has Workers Logs off and staging has them without invocation logs (the URL holds the room code); no third-party script is ever given to the client", async () => {
  const { readFileSync } = await import("node:fs");
  const toml = readFileSync(new URL("../../online/wrangler.toml", import.meta.url), "utf8").replace(/\r/g, "");
  assert.match(toml, /\[env\.production\.observability\]\nenabled = false\n/, "production: Workers Logs off");
  assert.match(toml, /\[env\.staging\.observability\]\nenabled = true\n\n\[env\.staging\.observability\.logs\]\ninvocation_logs = false\n/, "staging: logs on, no invocation logs");
  assert.doesNotMatch(toml.slice(0, toml.indexOf("[env.staging]")), /observability/, "the dev top level sets none");
  // the client never loads a third-party script: tests/offline.spec.js (the shipped files name no other host, and the request audit blocks every other host) and tests/modules.spec.js
  const offline = readFileSync(new URL("../offline.spec.js", import.meta.url), "utf8");
  assert.match(offline, /the shipped files name no other host/);
  assert.match(offline, /A request to any other host\s*\/\/\s*fails the test|every\s*\/\/\s*other host blocked from the start/);
});

// ---------- hello-then-drop ----------
// The server of these tests has the SHIPPED QUICK_DROP (CFG.ONLINE.QUICK_DROP, 5 s). A slot is freed at once only when its kid said hello and dropped having sent NOTHING (no name, look, gear, input), within
// those seconds, and is not the owner: the real client sends its name, look and gear the moment it is welcomed, so only a bare hello-then-drop (the attack: five of them fill a room for REJOIN_TIME) is caught.
test("a bare hello-then-drop frees its slot at once (five of them cannot fill a room for REJOIN_TIME); the owner, a kid who sent anything, and a kid who stayed keep theirs for the token", async () => {
  assert.equal(CFG.ONLINE.QUICK_DROP, 5);
  const who = ip(), code = await newRoom(quick, who);
  const host = await join(quick, code, { ip: who });                      // the creator: the owner
  const bare = [];
  for (let i = 0; i < 4; i++) bare.push(await join(quick, code, { ip: who }));
  await until(host.c, "roomState", m => m.slots.every(s => s.kind === "human"));
  for (const k of bare) k.c.close();                                      // four kids say hello and drop, nothing sent
  const open = await until(host.c, "roomState", m => m.slots.slice(1).every(s => s.kind === "bot"));
  assert.deepEqual(open.slots.map(s => s.kind), ["human", "bot", "bot", "bot", "bot"], "their slots are free at once, not waiting for a token");
  const fresh = await join(quick, code, { ip: who });
  assert.equal(fresh.welcome.slot, 1, "a newcomer takes a free slot (the room is not full)");

  // a kid who did anything (here: picked a name, as the real client does at once) keeps his slot when he drops within the seconds
  fresh.c.send({ type: "setName", adj: 1, animal: 2 });
  await until(host.c, "roomState", m => m.slots[1].name?.adj === 1);
  fresh.c.close();
  const wait = await until(host.c, "roomState", m => m.slots[1].kind === "human" && m.slots[1].connected === false);
  assert.equal(wait.slots[1].connected, false, "he sent a name: his slot waits for REJOIN_TIME, not freed");
  const back = await join(quick, code, { ip: who, hello: { token: fresh.welcome.token } });
  assert.equal(back.welcome.slot, 1, "and his token still opens it");

  // a bare kid who stays past QUICK_DROP is not freed either
  const stayer = await join(quick, code, { ip: who });
  await sleep(CFG.ONLINE.QUICK_DROP * 1000 + 400);
  stayer.c.close();
  const waits = await until(host.c, "roomState", m => m.slots[stayer.welcome.slot].connected === false && m.slots[stayer.welcome.slot].kind === "human");
  assert.equal(waits.slots[stayer.welcome.slot].connected, false, "he stayed longer than QUICK_DROP: his slot waits for his token");
  back.c.close();
  host.c.close();
});

test("the owner is never freed by the quick drop: the creator who switches to the messenger to fetch the link (a bare hello, then a drop) comes back to his room, still the owner", async () => {
  const who = ip(), code = await newRoom(quick, who);
  const creator = await join(quick, code, { ip: who });                   // bare: nothing sent after the hello
  const guest = await join(quick, code, { ip: who, guest: true });
  creator.c.close();                                                      // the page goes to the background: the socket drops
  const away = await until(guest.c, "roomState", m => m.slots[0].kind === "human" && m.slots[0].connected === false);
  assert.deepEqual([away.slots[0].kind, away.slots[0].connected], ["human", false], "his slot waits for him: it is not freed");
  assert.equal(away.owner, 0, "the crown waits for him (SPEC-113): the kid who is here is not the owner");
  const back = await join(quick, code, { ip: who, guest: true, hello: { token: creator.welcome.token } });   // he is back with his token
  assert.equal(back.welcome.slot, 0, "the same slot");
  const state = await until(guest.c, "roomState", m => m.slots[0].connected === true);
  assert.equal(state.slots[0].kind, "human");
  // alone: the creator drops with nobody else in the room — he is the owner again when he is back, and a newcomer does not take his room
  guest.c.send({ type: "leave" });
  await until(back.c, "roomState", m => m.slots[1].kind === "bot");
  back.c.close();
  await sleep(300);
  const next = await join(quick, code, { ip: who, guest: true });
  assert.notEqual(next.welcome.slot, 0, "the creator's slot is still his");
  assert.equal(next.state.owner, 0, "and the owner is still the creator");
  const again = await join(quick, code, { ip: who, guest: true, hello: { token: creator.welcome.token } });
  assert.equal(again.welcome.slot, 0);
  again.c.close(); next.c.close(); guest.c.close();
});
