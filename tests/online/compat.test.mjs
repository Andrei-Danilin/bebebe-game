// SPEC-060 AC 4 / 5 / 6 / 10 on the real Worker (wrangler dev --local): the compatibility handshake (hello.compat, POST /rooms, /health), the per-level check (roomState.sig, the `mismatch`
// message, the counters) and a restart that keeps the version. The server runs as COMPAT version 5 (TEST_COMPAT, test servers only), so "older" and "newer" clients are real numbers.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { COMPAT, CORE_BUILD, createGame, decodeRoomState } from "../../src/core/index.js";
import { levelSignature } from "../../src/core/compat.js";
import { compatOf, compatVerdict, parseClientMessage, serverCompat } from "../../online/src/protocol.js";
import { HELLO, connect, drain, join, newRoom, post, sleep, startServer, until } from "./harness.mjs";

const SERVER = 5;   // the Room's version in this file
let server;
before(async () => { server = await startServer({ vars: { TEST_COMPAT: SERVER } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });
const hello = (over = {}) => ({ compat: SERVER, ...over });
let n = 10;
const ip = () => `10.60.${n >> 8}.${n++ & 255}`;
const metrics = async () => (await fetch(`${server.http}/metrics`)).json();
async function metricsUntil(ok, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) { const m = await metrics(); if (ok(m) || Date.now() > end) return m; await sleep(150); }
}

// ---------- the pure parts ----------
test("compatVerdict / compatOf / serverCompat: equal, older, newer; a missing field is 0; only 1…9999 is a version; TEST_COMPAT counts only on a test server", () => {
  assert.deepEqual([compatVerdict(5, 5), compatVerdict(4, 5), compatVerdict(0, 5), compatVerdict(6, 5), compatVerdict(9999, 5)], ["ok", "old", "old", "new", "new"]);
  assert.deepEqual([compatOf(undefined), compatOf(1), compatOf(9999), compatOf(0), compatOf(10000), compatOf(1.5), compatOf("1"), compatOf(null), compatOf(-3)], [0, 1, 9999, undefined, undefined, undefined, undefined, undefined, undefined]);
  assert.equal(serverCompat({}), COMPAT.version);
  assert.equal(serverCompat({ TEST_HOOKS: "1", TEST_COMPAT: "7" }), 7);
  assert.equal(serverCompat({ TEST_COMPAT: "7" }), COMPAT.version, "without TEST_HOOKS the variable is ignored: production cannot be told another version");
  assert.equal(serverCompat({ TEST_HOOKS: "1", TEST_COMPAT: "0" }), COMPAT.version);
  assert.equal(serverCompat({ TEST_HOOKS: "1", TEST_COMPAT: "x" }), COMPAT.version);
});

test("protocol: hello.compat is an integer 1…9999 (missing = 0, anything else is a bad message); `mismatch` is a message with no fields", () => {
  const ok = o => parseClientMessage(JSON.stringify(o));
  assert.equal(ok({ ...HELLO, compat: 3 }).msg.compat, 3);
  assert.equal(ok({ ...HELLO, compat: undefined }).msg.compat, 0);
  for (const compat of [0, 10000, 2.5, "3", null, [], {}, -1]) assert.deepEqual(ok({ ...HELLO, compat }), { ok: false, error: "badMessage" }, JSON.stringify(compat));
  assert.deepEqual(ok({ type: "mismatch", sig: "x", extra: 1 }), { ok: true, msg: { type: "mismatch" } });
});

// ---------- /health and POST /rooms ----------
test("GET /health tells the Room's compat version (beside core and protocol)", async () => {
  const body = await (await fetch(`${server.http}/health`)).json();
  assert.equal(body.compat, SERVER);
  assert.equal(body.core, CORE_BUILD, "the core hash stays: the release train decides from it");
});

test("POST /rooms: the same version makes a room; an older (or no) version is 426 updateRequired, a newer one 409 serverOlder — and neither makes a room", async () => {
  const who = ip();
  const forced = "_codes=KKKKK";
  const old = await post(server, "/rooms", { ip: who, query: forced, body: { entitlement: "full", compat: SERVER - 1 } });
  assert.deepEqual([old.status, await old.json()], [426, { error: "updateRequired" }]);
  await sleep(1100);                      // the Worker batches its counts: one Stats call a second
  const none = await post(server, "/rooms", { ip: who, query: forced, body: JSON.stringify({ entitlement: "full" }) });
  assert.deepEqual([none.status, await none.json()], [426, { error: "updateRequired" }], "an old client sends no compat: version 0");
  const bad = await post(server, "/rooms", { ip: who, query: forced, body: { entitlement: "full", compat: "5" } });
  assert.equal(bad.status, 426, "a malformed compat counts as none");
  await sleep(1100);
  const newer = await post(server, "/rooms", { ip: who, query: forced, body: { entitlement: "full", compat: SERVER + 1 } });
  assert.deepEqual([newer.status, await newer.json()], [409, { error: "serverOlder" }]);
  // no room was made by any of them: the forced code is still free (a taken code would have been busy after five tries)
  const good = await post(server, "/rooms", { ip: who, query: forced, body: { entitlement: "full", compat: SERVER } });
  assert.equal(good.status, 200);
  assert.equal((await good.json()).code, "KKKKK");
  const m = await metricsUntil(x => x.compatOld >= 2 && x.compatNew >= 1);
  assert.ok(m.compatOld >= 2 && m.compatNew >= 1, JSON.stringify(m));
  assert.match(server.logs(), /"ev":"compat_old"/);
  assert.match(server.logs(), /"ev":"compat_new"/);
});

// ---------- the hello ----------
test("hello: the Room's version is welcome; an older or missing one gets updateRequired and a closed socket; a newer one gets the error serverOlder — none takes a slot", async () => {
  const who = ip(), code = await newRoom(server, who, "full", undefined, SERVER), base = await metrics();
  for (const compat of [SERVER - 1, undefined]) {
    const c = connect(server, code, { ip: who });
    await c.opened;
    c.send({ ...HELLO, compat });
    assert.deepEqual(await c.recv("updateRequired"), { type: "updateRequired", protocol: 1 }, String(compat));
    assert.equal((await c.closed).code, 1008);
  }
  const newer = connect(server, code, { ip: who });
  await newer.opened;
  newer.send({ ...HELLO, compat: SERVER + 1 });
  assert.deepEqual(await newer.recv("error"), { type: "error", code: "serverOlder" });
  assert.equal((await newer.closed).code, 1008);
  const bad = connect(server, code, { ip: who });
  await bad.opened;
  bad.send({ ...HELLO, compat: 0 });
  assert.deepEqual(await bad.recv("error"), { type: "error", code: "badMessage" }, "compat 0 is not a version a client can send");
  const a = await join(server, code, { ip: who, hello: hello() });
  assert.equal(a.welcome.slot, 0, "the refused ones took no slot");
  assert.equal(a.state.slots.filter(s => s.kind === "human").length, 1);
  const m = await metricsUntil(x => x.compatOld >= base.compatOld + 2 && x.compatNew >= base.compatNew + 1);
  assert.ok(m.compatOld >= base.compatOld + 2 && m.compatNew >= base.compatNew + 1, JSON.stringify([base, m]));
  a.c.close();
});

// ---------- the per-level check ----------
test("roomState.sig is the signature of the level the Room built — the one a client computes for the same world and number; only while a level runs", async () => {
  const who = ip(), code = await newRoom(server, who, "full", undefined, SERVER);
  const a = await join(server, code, { ip: who, hello: hello() });
  assert.equal("sig" in a.state, false, "no level, no signature");
  assert.deepEqual(decodeRoomState(a.state), a.state, "SPEC-106: the client's decoder keeps every field of what the Room sends (a new field must be added to it)");
  a.c.send({ type: "start" });
  const st = await until(a.c, "roomState", m => m.phase === "play");
  assert.deepEqual(decodeRoomState(st), st);
  assert.match(st.sig, /^[0-9a-f]{14}$/);
  assert.equal(st.sig, levelSignature(createGame({ world: st.world, n: st.n, seed: 1, players: 1, fx: true })), "another seed, another kids: the same level");
  a.c.close();
});

test("mismatch: the kid who sends it leaves cleanly (a bot plays his slot, the socket closes), the other kid keeps playing, the counter and the log move; in a lobby it is ignored", async () => {
  const who = ip(), code = await newRoom(server, who, "full", undefined, SERVER);
  const a = await join(server, code, { ip: who, hello: hello() }), b = await join(server, code, { ip: who, hello: hello() });
  b.c.send({ type: "mismatch" });
  await sleep(300);
  assert.equal(b.c.ws.readyState, 1, "in the lobby there is no level to disagree about: nothing happens");
  const base = (await metrics()).levelMismatches;
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  b.c.send({ type: "mismatch" });
  assert.deepEqual(await b.c.closed, { code: 1000, reason: "leave" });
  const rs = await until(a.c, "roomState", m => m.slots[1].kind === "bot");
  assert.equal(rs.slots[0].kind, "human");
  assert.equal(rs.phase, "play", "the level goes on for the others");
  drain(a.c, "snapshot");
  await sleep(600);
  assert.ok(drain(a.c, "snapshot").length > 5, "the snapshots keep coming");
  const m = await metricsUntil(x => x.levelMismatches >= base + 1);
  assert.equal(m.levelMismatches, base + 1);
  assert.match(server.logs(), /"ev":"level_mismatch"/);
  a.c.close();
});

// ---------- a deploy that keeps the version ----------
test("AC 10: after a restart (a deploy or an eviction) a kid with the same version rejoins with his token and is not told to update; an older version still is", async () => {
  const who = ip(), code = await newRoom(server, who, "full", undefined, SERVER);
  const a = await join(server, code, { ip: who, hello: hello() });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  await a.c.recv("snapshot");
  await server.restart();
  await a.c.closed;
  const back = connect(server, code, { ip: who });
  await back.opened;
  back.send({ ...HELLO, ...hello(), token: a.welcome.token });
  const w = await back.recv("welcome");
  assert.equal(w.slot, 0);
  assert.equal((await until(back, "roomState", () => true)).phase, "lobby", "the level is gone (an eviction ends it, as before), the kid is in his room and nobody says update");
  assert.equal(back.inbox.some(m => m.type === "updateRequired" || m.code === "serverOlder"), false);
  const older = connect(server, code, { ip: who });
  await older.opened;
  older.send({ ...HELLO, compat: SERVER - 1, token: a.welcome.token });
  assert.equal((await older.recv("updateRequired")).type, "updateRequired");
  back.close();
});
