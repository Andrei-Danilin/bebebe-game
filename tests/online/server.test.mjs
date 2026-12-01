// SPEC-013 step 1 (AC 1, 2, 4, 8): the real Worker under `wrangler dev --local` — /health, POST /rooms, joining (roomNotFound, roomFull), the
// wire-level validation answers, the message-rate close, the Origin check, the per-IP limits and the log spy. One server for the whole file
// (tests/online/harness.mjs starts it on a free port and kills it in `after`). Each test uses its own fake client IP (?_ip=, a test-only hook).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { connect as netConnect } from "node:net";
import { CFG } from "../../src/core/config.js";
import { CORE_BUILD } from "../../src/core/build.js";
import { COMPAT } from "../../src/core/compat.js";
import { HELLO, INPUT, connect, issuedTokens as tokens, join, logged, newRoom, post, sleep, startServer } from "./harness.mjs";
// the allowed hosts are read from the config (src/core/deploy.js), not repeated here
const SITE_ORIGIN = new URL(CFG.ONLINE.SHARE_BASE).origin, PAGES_ORIGIN = CFG.ONLINE.ORIGINS[0];

let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

const ALPHABET = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/;
const usedIps = new Set();  // every fake IP the tests used
const ip = n => { const v = `10.1.${n >> 8}.${n & 255}`; usedIps.add(v); return v; };

test("GET /health answers { ok, protocol, core, compat, sha }: what this server runs (SPEC-014: the release train decides from it); sha is null unless the deploy gave SERVER_SHA", async () => {
  const r = await fetch(`${server.http}/health`);
  assert.equal(r.status, 200);
  assert.deepEqual(await r.json(), { ok: true, protocol: 1, core: CORE_BUILD, compat: COMPAT.version, sha: null });
  const stamped = await startServer({ vars: { SERVER_SHA: "abc1234def" } });
  try { assert.deepEqual(await (await fetch(`${stamped.http}/health`)).json(), { ok: true, protocol: 1, core: CORE_BUILD, compat: COMPAT.version, sha: "abc1234def" }); } finally { await stamped.stop(); }
});

test("unknown routes and wrong methods are refused", async () => {
  assert.equal((await fetch(`${server.http}/nothing`)).status, 404);
  assert.equal((await fetch(`${server.http}/rooms`)).status, 404, "GET /rooms is not a route");
  assert.equal((await fetch(`${server.http}/ws?room=ABCDE`)).status, 426, "/ws without an upgrade");
});

test("POST /rooms gives a code of the alphabet, and a different one each time", async () => {
  const a = await newRoom(server, ip(1)), b = await newRoom(server, ip(1));
  assert.match(a, ALPHABET);
  assert.match(b, ALPHABET);
  assert.notEqual(a, b);
});

test("POST /rooms retries when the Room is live (up to 5 codes) and gives up after that", async () => {
  const who = ip(2);
  const first = await post(server, "/rooms", { ip: who, query: "_codes=QQQQQ" });
  const made = await first.json();
  assert.equal(made.code, "QQQQQ");
  assert.match(made.ownerKey, /^[A-Za-z0-9_-]{32}$/, "the creator's one-time key");
  const again = await post(server, "/rooms", { ip: who, query: "_codes=QQQQQ,QQQQQ,RRRRR" });
  assert.equal((await again.json()).code, "RRRRR", "QQQQQ is live, the third try is free");
  const none = await post(server, "/rooms", { ip: who, query: "_codes=QQQQQ" });
  assert.equal(none.status, 503, "five live codes in a row");
  assert.deepEqual(await none.json(), { error: "busy" });
});

test("joining an unknown, malformed or never-created code → roomNotFound", async () => {
  for (const code of ["ZZZZZ", "ABC", "ABCDEFG", "AB1DE"]) {
    const c = connect(server, code, { ip: ip(3) });
    await c.opened;
    const err = await c.recv("error");
    assert.deepEqual(err, { type: "error", code: "roomNotFound" }, code);
    assert.equal((await c.closed).code, 1008);
  }
  // a hello to an unknown room never works either
  const c = connect(server, "YYYYY", { ip: ip(3) });
  await c.opened;
  c.send(HELLO);
  assert.equal((await c.recv("error")).code, "roomNotFound");
});

test("hello → welcome { token, slot } + roomState; a lower-case code works; the token is random per session", async () => {
  const code = await newRoom(server, ip(4));
  const a = await join(server, code.toLowerCase(), { ip: ip(4) });
  assert.equal(a.welcome.slot, 0);
  assert.match(a.welcome.token, /^[A-Za-z0-9_-]{32}$/);
  assert.equal(a.state.code, code);
  assert.equal(a.state.owner, 0, "the first one in owns the room");
  assert.equal(a.state.phase, "lobby");
  assert.equal(a.state.locked, false);
  assert.equal(a.state.world, "park");
  assert.equal(a.state.n, 1);
  assert.equal(a.state.map, null);
  assert.equal(a.state.slots.length, CFG.ONLINE.MAX_LITTLES);
  assert.deepEqual(a.state.slots.map(s => s.kind), ["human", "bot", "bot", "bot", "bot"]);
  const b = await join(server, code, { ip: ip(4) });
  assert.equal(b.welcome.slot, 1);
  assert.notEqual(a.welcome.token, b.welcome.token);
  const seen = await a.c.recv("roomState");
  assert.deepEqual(seen.slots.map(s => s.kind), ["human", "human", "bot", "bot", "bot"], "the first one sees the second arrive");
  assert.equal(seen.owner, 0);
  // no token or entitlement ever travels in a roomState
  assert.ok(!JSON.stringify([a.state, b.state, seen]).includes(a.welcome.token));
  assert.ok(!JSON.stringify(seen).includes("entitlement"));
  a.c.close(); b.c.close();
});

test("the 6th join → roomFull; a freed slot is taken again", async () => {
  const code = await newRoom(server, ip(5));
  const kids = [];
  for (let i = 0; i < CFG.ONLINE.MAX_LITTLES; i++) kids.push(await join(server, code, { ip: ip(5) }));
  assert.deepEqual(kids.map(k => k.welcome.slot), [0, 1, 2, 3, 4]);
  const sixth = connect(server, code, { ip: ip(5) });
  await sixth.opened;
  sixth.send(HELLO);
  assert.deepEqual(await sixth.recv("error"), { type: "error", code: "roomFull" });
  assert.equal((await sixth.closed).code, 1008);
  // one leaves; the next one gets his slot
  kids[2].c.send({ type: "leave" });
  assert.equal((await kids[2].c.closed).code, 1000);
  const seen = await kids[0].c.recv("roomState");
  let state = seen;
  while (state.slots[2].kind !== "bot") state = await kids[0].c.recv("roomState");
  assert.equal(state.slots[2].kind, "bot", "the leaver's slot is a bot at once");
  const again = await join(server, code, { ip: ip(5) });
  assert.equal(again.welcome.slot, 2);
  for (const k of [...kids, again]) k.c.close();
});

test("the owner leaving passes ownership to the longest-connected player", async () => {
  const code = await newRoom(server, ip(6));
  const a = await join(server, code, { ip: ip(6) }), b = await join(server, code, { ip: ip(6) }), d = await join(server, code, { ip: ip(6) });
  assert.equal(a.state.owner, 0);
  a.c.close();                                   // a socket drop, not a "leave"
  let s = await b.c.recv("roomState");
  while (s.owner !== 1) s = await b.c.recv("roomState");
  assert.equal(s.owner, 1, "slot 1 joined before slot 2");
  assert.deepEqual([s.slots[0].kind, s.slots[0].connected], ["human", false], "the dropped kid's slot waits for his token (a bot plays it in a level)");
  b.c.send({ type: "leave" });
  await b.c.closed;
  s = await d.c.recv("roomState");
  while (s.owner !== 2) s = await d.c.recv("roomState");
  assert.equal(s.owner, 2);
  d.c.close();
});

test("setName, setLook and setGear change the lobby; a bad value is refused and changes nothing", async () => {
  const code = await newRoom(server, ip(7));
  const { c } = await join(server, code, { ip: ip(7) });
  c.send({ type: "setName", adj: 3, animal: 9 });
  let s = await c.recv("roomState");
  assert.deepEqual(s.slots[0].name, { adj: 3, animal: 9 });
  c.send({ type: "setLook", look: { hair: 1, hat: 2, jacket: 3, pants: 4 }, evil: "x" });
  s = await c.recv("roomState");
  assert.deepEqual(s.slots[0].look, { hair: 1, hat: 2, jacket: 3, pants: 4 });
  c.send({ type: "setGear", glove: "mega", gloveCharges: 3, kisses: 5, kits: 1 });
  s = await c.recv("roomState");
  assert.ok(!("gear" in s.slots[0]), "gear is for the game, not for the lobby screen");
  c.send({ type: "setName", adj: 99, animal: 0 });
  assert.deepEqual(await c.recv("error"), { type: "error", code: "badMessage" });
  c.send({ type: "setName", adj: "Fast", animal: "Penguin" });
  assert.equal((await c.recv("error")).code, "badMessage", "a typed name is never accepted");
  c.send({ type: "ping", t: 5 });
  assert.deepEqual(await c.recv("pong"), { type: "pong", t: 5 });
  assert.deepEqual(c.inbox, [], "the refused messages changed nothing: no roomState followed");
  c.close();
});

test("the owner's setProgress becomes roomState.map; others get notOwner", async () => {
  const code = await newRoom(server, ip(8));
  const a = await join(server, code, { ip: ip(8) }), b = await join(server, code, { ip: ip(8) });
  await a.c.recv("roomState");
  const park = { open: true, reason: "start", unlocked: 3, won: 3, stars: "31" };
  b.c.send({ type: "setProgress", worlds: { park } });
  assert.deepEqual(await b.c.recv("error"), { type: "error", code: "notOwner" });
  a.c.send({ type: "setProgress", worlds: { park, moon: park } });
  assert.deepEqual((await b.c.recv("roomState")).map, { park });
  assert.deepEqual((await a.c.recv("roomState")).map, { park });
  for (const t of ["setLevel", "lock", "remove", "start"]) {
    b.c.send(t === "setLevel" ? { type: t, world: "park", n: 1 } : t === "lock" ? { type: t, on: true } : t === "remove" ? { type: t, slot: 0 } : { type: t });
    assert.equal((await b.c.recv("error")).code, "notOwner", t);
  }
  a.c.close(); b.c.close();
});

test("the wire answers of protocol validation (AC 4)", async () => {
  const code = await newRoom(server, ip(9));
  // before hello only ping is allowed
  let c = connect(server, code, { ip: ip(9) });
  await c.opened;
  c.send({ type: "setName", adj: 1, animal: 1 });
  assert.deepEqual(await c.recv("error"), { type: "error", code: "needHello" });
  c.send({ type: "ping" });
  assert.deepEqual(await c.recv("pong"), { type: "pong" });
  c.send("{not json");
  assert.equal((await c.recv("error")).code, "badJson");
  c.send({ type: "teleport" });
  assert.equal((await c.recv("error")).code, "unknownType");
  c.send([1, 2]);
  assert.equal((await c.recv("error")).code, "badMessage");
  c.send({ ...HELLO, platform: "tv" });
  assert.equal((await c.recv("error")).code, "badMessage");
  c.send({ ...HELLO, token: "short" });
  assert.equal((await c.recv("error")).code, "badMessage");
  c.send(new Uint8Array([1, 2, 3]));
  assert.equal((await c.recv("error")).code, "badMessage", "a binary frame");
  // a valid hello still works after all that; a second hello does not
  c.send({ ...HELLO, evil: 1 });
  tokens.push((await c.recv("welcome")).token);
  c.send(HELLO);
  assert.equal((await c.recv("error")).code, "badMessage", "hello twice");
  // an input message is accepted silently (there is no game yet), a wild vector too
  c.send({ type: "input", seq: 1, mx: 30, my: 40, kiss: true });
  c.send({ type: "input", seq: 2, mx: "x", my: 0 });
  assert.equal((await c.recv("error")).code, "badMessage");
  // oversize: tooBig and the socket is closed
  c.send(JSON.stringify({ type: "ping", pad: "x".repeat(CFG.ONLINE.MAX_MSG + 1) }));
  assert.equal((await c.recv("error")).code, "tooBig");
  assert.equal((await c.closed).code, 1009);

  // an unknown protocol version → updateRequired, then closed
  c = connect(server, code, { ip: ip(9) });
  await c.opened;
  c.send({ ...HELLO, protocol: 2 });
  assert.deepEqual(await c.recv("updateRequired"), { type: "updateRequired", protocol: 1 });
  assert.equal((await c.closed).code, 1008);
});

// SPEC-072 AC 5: the buckets. Messages other than inputs: MSG_RATE a second, a burst of MSG_BURST; over it they are ignored; the socket is closed only when the overdraft reaches FLOOD_FACTOR bursts
const FLOOD_AT = CFG.ONLINE.MSG_BURST * (1 + CFG.ONLINE.FLOOD_FACTOR);
test("a flood of messages closes the socket: the burst is answered, the overdraft is ignored, FLOOD_FACTOR bursts end it", async () => {
  const code = await newRoom(server, ip(10));
  const c = connect(server, code, { ip: ip(10) });
  await c.opened;
  for (let i = 0; i < FLOOD_AT * 2; i++) c.send({ type: "ping", t: i });
  const closed = await c.closed;
  assert.equal(closed.code, 1008);
  assert.equal(closed.reason, "rate");
  const pongs = c.inbox.filter(m => m.type === "pong").length;
  assert.ok(pongs >= CFG.ONLINE.MSG_BURST && pongs <= CFG.ONLINE.MSG_BURST + 2, `${pongs} pongs: the burst is answered, nothing past it`);
  // a calm client is never closed: 20 pings spread over time
  const calm = connect(server, code, { ip: ip(10) });
  await calm.opened;
  for (let i = 0; i < 20; i++) { calm.send({ type: "ping" }); await sleep(30); }
  for (let i = 0; i < 20; i++) await calm.recv("pong");
  calm.close();
});

test("Origin: refused for a stranger, allowed for the game's origins, CORS headers for those", async () => {
  const evil = { Origin: "https://evil.example" };
  for (const [method, p] of [["POST", "/rooms"], ["GET", "/health"], ["GET", "/ws?room=ABCDE"], ["OPTIONS", "/rooms"]]) {
    const r = await fetch(`${server.http}${p}${p.includes("?") ? "&" : "?"}_ip=${ip(11)}`, { method, headers: evil });
    assert.equal(r.status, 403, `${method} ${p}`);
    assert.equal(r.headers.get("access-control-allow-origin"), null);
  }
  for (const origin of ["http://localhost:5173", "http://localhost:8123", "capacitor://localhost", "https://localhost", PAGES_ORIGIN]) {
    const r = await fetch(`${server.http}/rooms?_ip=${ip(11)}`, { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ compat: COMPAT.version }) });
    assert.equal(r.status, 200, origin);
    assert.equal(r.headers.get("access-control-allow-origin"), origin);
    assert.match((await r.json()).code, ALPHABET);
  }
  const site = await fetch(`${server.http}/rooms?_ip=${ip(17)}`, { method: "POST", headers: { Origin: SITE_ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ compat: COMPAT.version }) });   // SPEC-014: the site Worker's own origin
  assert.equal(site.status, 200);
  assert.equal(site.headers.get("access-control-allow-origin"), SITE_ORIGIN);
  const pre = await fetch(`${server.http}/rooms`, { method: "OPTIONS", headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "POST" } });
  assert.equal(pre.status, 204);
  assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  // the WebSocket upgrade: a page of another site cannot open one
  const code = await newRoom(server, ip(16));
  const bad = connect(server, code, { ip: ip(11), headers: { Origin: "https://evil.example" } });
  await assert.rejects(bad.opened);
  const good = connect(server, code, { ip: ip(11), headers: { Origin: "http://localhost:5173" } });
  await good.opened;
  good.send(HELLO);
  tokens.push((await good.recv("welcome")).token);
  good.close();
});

test("limits: at most ROOMS_PER_IP_MIN rooms per minute per client", async () => {
  const who = ip(12), other = ip(13);
  for (let i = 0; i < CFG.ONLINE.ROOMS_PER_IP_MIN; i++) assert.equal((await post(server, "/rooms", { ip: who })).status, 200, `room ${i + 1}`);
  const r = await post(server, "/rooms", { ip: who });
  assert.equal(r.status, 429);
  assert.deepEqual(await r.json(), { error: "rateLimited" });
  assert.equal((await post(server, "/rooms", { ip: other })).status, 200, "another client is not affected");
});

test("limits: at most JOINS_PER_IP_MIN join attempts per minute per client, then rateLimited", async () => {
  const who = ip(14);
  for (let i = 0; i < CFG.ONLINE.JOINS_PER_IP_MIN; i++) {
    const c = connect(server, "ZZZZZ", { ip: who });
    await c.opened;
    assert.equal((await c.recv("error")).code, "roomNotFound", `attempt ${i + 1} is let through`);
  }
  const c = connect(server, "ZZZZZ", { ip: who });
  await c.opened;
  assert.deepEqual(await c.recv("error"), { type: "error", code: "rateLimited" });
  assert.equal((await c.closed).code, 1008);
  const fine = connect(server, "ZZZZZ", { ip: ip(15) });
  await fine.opened;
  assert.equal((await fine.recv("error")).code, "roomNotFound", "another client is not affected");
});

// ---------- SPEC-072 AC 5: the token buckets (inputs and everything else), on the real Worker ----------
const open = async n => { const who = ip(n), a = await join(server, await newRoom(server, who), { ip: who }); return a.c; };
const alive = async c => { c.send({ type: "ping", t: 1 }); return (await c.recv("pong", 3000)).type === "pong"; };

test("a stalled link's burst of inputs is not closed: three seconds of them at once, then the live ones", async () => {
  const c = await open(100);
  for (let seq = 1; seq <= 90; seq++) c.send(INPUT(seq));   // 3 s at 30 a second, delivered together
  for (let seq = 91; seq <= 150; seq++) { c.send(INPUT(seq)); await sleep(33); }
  assert.equal(await alive(c), true, "still open and answering");
  assert.equal(c.ws.readyState, 1);
  c.close();
});

test("a steady 30 inputs a second never closes", async () => {
  const c = await open(101);
  for (let seq = 1; seq <= 120; seq++) { c.send(INPUT(seq)); await sleep(1000 / 30); }
  assert.equal(await alive(c), true);
  c.close();
});

test("twenty taps in a second beyond the burst are ignored and the socket stays", async () => {
  const c = await open(102);
  for (let i = 0; i < CFG.ONLINE.MSG_BURST + 20; i++) c.send({ type: "ping", t: i });
  await sleep(500);
  const pongs = c.inbox.filter(m => m.type === "pong").length;
  assert.ok(pongs >= CFG.ONLINE.MSG_BURST - 3 && pongs < CFG.ONLINE.MSG_BURST + 8, `${pongs} answers: the burst, not the twenty beyond it`);
  c.inbox.length = 0;
  await sleep(2200);   // (the bucket refills)
  assert.equal(await alive(c), true, "the socket stayed");
  c.close();
});

test("setLook at 60 a second is ignored past the burst and closed at three times it", async () => {
  const c = await open(103);
  const look = { hair: 1, hat: 1, jacket: 1, pants: 1 };
  const t0 = Date.now();
  let sent = 0;
  while (Date.now() - t0 < 6000 && c.ws.readyState === 1) { for (let k = 0; k < 3; k++) { c.send({ type: "setLook", look }); sent++; } await sleep(50); }   // (3 every 50 ms: the timer's own granularity cannot change the rate)
  const closed = await Promise.race([c.closed, sleep(2000).then(() => null)]);
  assert.deepEqual(closed, { code: 1008, reason: "rate" });
  assert.ok(sent > CFG.ONLINE.MSG_BURST, `${sent} sent: more than the burst went by before the close`);
  assert.ok(Date.now() - t0 < 4500, "closed within seconds");
});

// ---------- SPEC-072 AC 8 / 10 / 12: what the Worker refuses by itself, and a Durable Object that fails ----------
const ALL = "_throw=limiter,room,stats";
test("refusals the Worker can make by itself make no Durable Object call: a wrong Origin, a malformed code, an oversized POST each get their own answer, never busy", async () => {
  for (const msg of ["cap", "daily"]) {
    const q = `${ALL}&_msg=${msg}`;
    const evil = await fetch(`${server.http}/rooms?${q}&_ip=${ip(110)}`, { method: "POST", headers: { Origin: "https://evil.example", "Content-Type": "application/json" }, body: "{}" });
    assert.equal(evil.status, 403, `${msg}: a wrong Origin`);
    const c = connect(server, `AB&${q}`, { ip: ip(110) });
    await c.opened;
    assert.deepEqual(await c.recv("error"), { type: "error", code: "roomNotFound" }, `${msg}: a malformed code`);
    const big = await fetch(`${server.http}/rooms?${q}&_ip=${ip(110)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pad: "x".repeat(400) }) });
    assert.equal(big.status, 413, `${msg}: an oversized body`);
  }
});

// a raw HTTP request: the answer's first line
function rawRequest(port, lines, body = "") {
  return new Promise((resolve, reject) => {
    const s = netConnect(Number(port), "127.0.0.1"), t = setTimeout(() => { s.destroy(); reject(new Error("no answer in 4 s: the Worker waited for the body")); }, 4000);
    let out = "";
    s.on("data", d => { out += d; if (out.includes("\r\n")) { clearTimeout(t); s.destroy(); resolve(out); } });
    s.on("error", reject);
    s.write(lines.join("\r\n") + "\r\n\r\n" + body);
  });
}
// (`wrangler dev`'s own proxy waits for the whole request body before it hands the request to the Worker, so a body that is declared and never sent cannot be run here; on Cloudflare the Worker answers
// as soon as it has the headers. What the test can show: a declared length over the limit is refused whatever follows; a request with NO length (chunked: a proxy may drop the header over h2/h3) is
// read, up to 257 bytes, and served when it is small and refused when it is not; an honest small body is read as before)
test("POST /rooms: a declared length over 256 is refused 413 unread; a request with no Content-Length is read (small: served, over 256 bytes: 413); an honest small body is read as before", async () => {
  const port = new URL(server.http).port, head = ["POST /rooms HTTP/1.1", "Host: localhost", "Content-Type: application/json"];
  const chunk = text => `${text.length.toString(16)}\r\n${text}\r\n0\r\n\r\n`;
  assert.match(await rawRequest(port, [...head, "Content-Length: 100000"], "x".repeat(100000)), /^HTTP\/1\.1 413/, "a declared 100000 bytes");
  assert.match(await rawRequest(port, [...head, "Transfer-Encoding: chunked"], chunk(JSON.stringify({ compat: COMPAT.version }))), /^HTTP\/1\.1 200/, "no length at all (chunked), a small body: served");
  assert.match(await rawRequest(port, [...head, "Transfer-Encoding: chunked"], chunk(JSON.stringify({ pad: "x".repeat(400) }))), /^HTTP\/1\.1 413/, "no length at all (chunked), 400 bytes: refused after 257 bytes");
  assert.match(await rawRequest(port, [...head, "Content-Length: 2"], "{}"), /^HTTP\/1\.1 (200|426)/, "a small honest body is read as before");
});

test("a Durable Object that throws gives 503 busy with CORS (the Limiter, the Room, Stats), a refused socket says busy, and a failed creation keeps no place", async () => {
  const server = await startServer({ vars: { TEST_ROOMS_PER_MIN: "1000" } });   // (more rooms a minute than CFG allows: the cap of rooms in play must be what counts)
  try { await failingObjects(server); } finally { await server.stop(); }
});
async function failingObjects(server) {
  const origin = { Origin: SITE_ORIGIN, "Content-Type": "application/json" }, body = JSON.stringify({ compat: COMPAT.version });
  for (const msg of ["cap", "daily"]) {
    for (const kind of ["limiter", "room"]) {
      for (let i = 0; i < CFG.ONLINE.ROOMS_OPEN_PER_IP + 2; i++) {   // (more failures than the cap of rooms in play: none of them may keep a place)
        const r = await fetch(`${server.http}/rooms?_throw=${kind}&_msg=${msg}&_ip=${ip(111)}`, { method: "POST", headers: origin, body });
        if (i === 0) {
          assert.equal(r.status, 503, `${kind} / ${msg}`);
          assert.equal(r.headers.get("access-control-allow-origin"), SITE_ORIGIN, "with the CORS headers");
          assert.deepEqual(await r.json(), { error: "busy" });
        } else assert.notEqual(r.status, 429, "a creation that failed does not count as a room in play");
      }
      const code = await newRoom(server, ip(113 + (msg === "daily" ? 4 : 0) + (kind === "room" ? 1 : 0)));
      const c = connect(server, `${code}&_throw=${kind}&_msg=${msg}`, { ip: ip(112) });
      await c.opened;
      assert.deepEqual(await c.recv("error"), { type: "error", code: "busy" }, `a socket: ${kind} / ${msg}`);
    }
    const m = await fetch(`${server.http}/metrics?_throw=stats&_msg=${msg}`, { headers: { Origin: SITE_ORIGIN } });
    assert.equal(m.status, 503, `stats / ${msg}`);
    assert.equal(m.headers.get("access-control-allow-origin"), SITE_ORIGIN);
  }
  const fine = await fetch(`${server.http}/rooms?_ip=${ip(111)}`, { method: "POST", headers: origin, body });
  assert.equal(fine.status, 200, "and the same address makes a room when nothing fails");
  assert.match(await logged(server, /"ev":"do_error"/), /"ev":"do_error"/);
}

// SPEC-072 review: a Room that gets no alarm after its lobby was stored would live for ever with no way to end: it is not made
test("a room that cannot get its alarm is not made: 503 busy, no place kept, no lobby left", async () => {
  const server = await startServer({ vars: { TEST_ROOMS_PER_MIN: "1000", TEST_STORAGE_FAIL: "alarm_room" } });
  try {
    for (let i = 0; i < CFG.ONLINE.ROOMS_OPEN_PER_IP + 2; i++) {
      const r = await post(server, "/rooms", { ip: ip(130), query: "_codes=ZZZZ2", body: { entitlement: "full" } });
      assert.deepEqual([r.status, await r.json()], [503, { error: "busy" }], `attempt ${i + 1}: busy, not rateLimited (no place was kept)`);
    }
    const c = connect(server, "ZZZZ2", { ip: ip(131) });
    await c.opened;
    assert.deepEqual(await c.recv("error"), { type: "error", code: "roomNotFound" }, "the lobby was deleted");
    assert.match(await logged(server, /"ev":"room_degraded"/), /"ev":"room_degraded"/);
  } finally { await server.stop(); }
});

// SPEC-072 review: a script that changes a lobby choice four times a second would write four rows a second; the write gate makes it one a window (LOBBY_WRITE_MS), the alarm writes the last
test("40 lobby changes in 8 seconds make at most three Room writes (the write gate)", async () => {
  const server = await startServer({ vars: { TEST_LOBBY_WRITE_MS: String(CFG.ONLINE.LOBBY_WRITE_MS) } });
  try {
    const who = ip(140), a = await join(server, await newRoom(server, who), { ip: who });
    await sleep(300);
    const writes = () => server.logs().match(/"ev":"write_room"/g)?.length ?? 0, before = writes();
    const look = { hair: 1, hat: 1, jacket: 1, pants: 1 };
    for (let i = 0; i < 40; i++) {
      a.c.send([{ type: "setStep", step: i % 2 ? "choosing" : "waiting" }, { type: "lock", on: i % 2 === 0 }, { type: "setLook", look: { ...look, hair: 1 + (i % 2) } }][i % 3]);
      await sleep(200);
    }
    await sleep(300);
    const first = writes() - before;
    assert.ok(first <= 1, `${first} writes in the 8 seconds of changes (the join wrote a moment before: the window is still open, the alarm writes at its end)`);
    await sleep(CFG.ONLINE.LOBBY_WRITE_MS - 8000 + 1500);   // (the window ends: the alarm writes the last choices)
    for (const end = Date.now() + 3000; writes() - before < 1 && Date.now() < end; ) await sleep(50);   // (wrangler's output arrives a little late)
    const all = writes() - before;
    assert.ok(all >= 1 && all <= 3, `${all} writes in all (the alarm wrote the last choices)`);
    assert.ok(a.c.inbox.filter(m => m.type === "roomState").length >= 30, "and every change was told to the room at once");
    a.c.close();
  } finally { await server.stop(); }
});

// SPEC-072 AC 9: a join to a code with no lobby is one Room call and one storage read: no storage row, no alarm
test("nineteen guesses of missing codes write nothing: no Room writes a row or sets an alarm", async () => {
  const quiet = await startServer();   // (a server of its own: another test's Room may be writing meanwhile)
  try {
    const writes = () => quiet.logs().match(/"ev":"(write_room|alarm_room)"/g)?.length ?? 0, before = writes(), who = ip(120);
    for (let i = 0; i < 19; i++) {
      const c = connect(quiet, ["ZZZZZ", "YYYYY", "XXXXX", "WWWWW"][i % 4], { ip: who });
      await c.opened;
      assert.equal((await c.recv("error")).code, "roomNotFound");
      c.close();
    }
    await sleep(300);
    assert.equal(writes(), before, "nothing was written");
  } finally { await quiet.stop(); }
});

test("log spy: no IP, token or code in anything the server printed (AC 8)", async () => {
  await sleep(300);
  // wrangler's own banner names the address it listens on; that is the server's, not a client's
  const out = server.logs().replaceAll(server.http, "<server>").replaceAll(server.ws, "<server>");
  assert.match(out, /"ev":"room_created"/, "the server logs its events (the spy is not blind)");
  assert.match(out, /"ev":"origin_refused"/);
  assert.match(out, /"ev":"msg_rate_close"/);
  assert.match(out, /"ev":"rate_limited_rooms"/);
  assert.match(out, /"ev":"rate_limited_joins"/);
  assert.match(out, /"ev":"player_joined"/);
  assert.ok(tokens.length >= 10, `${tokens.length} tokens were issued`);
  for (const t of tokens) assert.ok(!out.includes(t), "a session token is in the log");
  for (const v of usedIps) assert.ok(!out.includes(v), `the IP ${v} is in the log`);
  for (const v of ["127.0.0.1", "::1", "::ffff:127.0.0.1"]) assert.ok(!out.includes(v), `${v} (a client address) is in the log`);
  for (const code of ["QQQQQ", "RRRRR", "ZZZZZ", "YYYYY"]) assert.ok(!out.replace(/GET \/ws\?[^\n]*|POST \/rooms\?[^\n]*/g, "").includes(code), `room code ${code} in a log line`);
  assert.ok(!/entitlement|clientVersion|"adj"|"animal"/.test(out), "no client data in the log");
});
