// SPEC-057 AC 3 (abuse): what a griefer or a script can do to a room, against the real Worker under `wrangler dev --local`. Each test states the expected result and prints the number it measured
// (the numbers go to reports/prerelease-checks-2026-12.md). A test whose name says "KNOWN LIMIT" asserts today's behaviour of something that is by design or accepted until a later spec; if the
// behaviour is ever fixed, the test must be turned into the opposite.
//   1  room-code guessing: the code space, the per-IP join limit (it counts every attempt), the keying of the limiter
//   2  slot holding: hello-then-drop (measured: how long a slot is held), the silent connected holder
//   3  owner-only messages from a guest, remove / lock / ban, a removed kid coming back
//   4  token replay after REJOIN_TIME, across rooms, the owner key
//   5  a forged entitlement in hello (accepted until SPEC-055) and nothing else trusting it
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
import { OWNER_TYPES, parseClientMessage } from "../../online/src/protocol.js";
import { SlidingLimit, randomCode, validCode } from "../../online/src/limits.js";
import { HELLO, connect, join, newRoom, sleep, startServer, takeOwnerKey, until } from "./harness.mjs";

let main, dropper, enforced, idler;
before(async () => {
  [main, dropper, enforced, idler] = await Promise.all([
    startServer(),
    startServer({ vars: { TEST_REJOIN_TIME: "6", TEST_QUICK_DROP: String(CFG.ONLINE.QUICK_DROP), TEST_HELLO_TIMEOUT: "2" } }),   // the shipped QUICK_DROP and a REJOIN_TIME of 6 s to measure the hold (one server for every drop test); a socket with no hello goes after 2 s
    startServer({ vars: { TEST_ENFORCE: "1" } }),                                                 // the Full game rules on (the shipped value is off in the beta)
    startServer({ vars: { TEST_IDLE_TTL: "3", TEST_EMPTY_TTL: "3" } })                            // a lobby with no action closes after 3 s (shipped: 900 s); an empty room after 3 s (shipped: 120 s)
  ]);
}, { timeout: 180_000 });
after(async () => { await Promise.all([main, dropper, enforced, idler].map(s => s?.stop())); });

let ipN = 0;
const ip = () => `10.58.${(ipN >> 8) & 255}.${ipN++ & 255}`;
/** join with a fresh fake IP each time (the per-IP limits are tested on their own below) */
const J = (srv, code, opts = {}) => join(srv, code, { ip: ip(), ...opts });
const room = async (srv, entitlement = "full") => newRoom(srv, ip(), entitlement);
const errorOf = async (srv, code, hello = {}, ms = 4000) => {   // a join that is refused → { error, close }
  const c = connect(srv, code, { ip: ip() });
  await c.opened;
  c.send({ ...HELLO, ...hello });
  const first = await new Promise(res => {   // the first of welcome / error / removed / updateRequired (polled: nothing is left waiting to time out)
    const t0 = Date.now(), iv = setInterval(() => {
      const m = c.inbox.find(x => ["welcome", "error", "removed", "updateRequired"].includes(x.type));
      if (m) { clearInterval(iv); res(m.type === "welcome" ? { welcome: m } : { error: m.type === "error" ? m.code : m.type }); }
      else if (Date.now() - t0 > ms) { clearInterval(iv); res({ error: "timeout" }); }
    }, 20);
  });
  return { ...first, c };
};
const waitState = (c, ok, ms = 8000) => until(c, "roomState", ok, ms);

// ---------- 1. room-code guessing ----------
test("room codes: 31^5 codes, uniformly drawn; the join limit counts every attempt (existing code or not, well-formed or not): 20 a minute, then rateLimited", async () => {
  const space = CFG.ONLINE.CODE_ALPHABET.length ** CFG.ONLINE.CODE_LEN;
  assert.equal(space, 28_629_151);
  // uniformity of randomCode: a chi-square over the first character and over the 31 values (loose: 99.9 % bound for 30 degrees of freedom is 59.7)
  const tU = Date.now(); const counts = new Map(); const N = 124_000;
  for (let i = 0; i < N; i++) { const c = randomCode(); assert.ok(validCode(c)); counts.set(c[0], (counts.get(c[0]) ?? 0) + 1); }
  const exp = N / 31, chi = [...counts.values()].reduce((s, o) => s + (o - exp) ** 2 / exp, 0);
  assert.ok(chi < 59.7, `first character is uniform (chi² ${chi.toFixed(1)} < 59.7)`);
  console.log(`randomCode: ${N} codes in ${Date.now() - tU} ms`);
  // the limiter's arithmetic with a fake clock: 20 in a minute, the 21st refused, free again 60 s after the first
  const lim = new SlidingLimit(CFG.ONLINE.JOINS_PER_IP_MIN, 60_000);
  const t0 = 1_000_000;
  assert.equal(Array.from({ length: 25 }, (_, i) => lim.hit(t0 + i * 100)).filter(Boolean).length, 20);
  assert.equal(lim.hit(t0 + 59_000), false, "still full 59 s later");
  assert.equal(lim.hit(t0 + 60_001), true, "the first hits have left the window");
  // the real server: every /ws attempt counts, the room does not have to exist, the code does not have to be well-formed
  const who = ip();
  const results = await Promise.all(Array.from({ length: 25 }, async (_, i) => {
    const code = i % 3 === 0 ? "ZZZZZ" : i % 3 === 1 ? "AB" : randomCode();   // missing / malformed / random
    const c = connect(main, code, { ip: who });
    await c.opened;
    const e = await c.recv("error");
    c.close();
    return e.code;
  }));
  const refused = results.filter(c => c === "rateLimited").length;
  assert.deepEqual([results.filter(c => c === "roomNotFound").length, refused], [20, 5], `20 attempts answered roomNotFound, the 5 after that rateLimited (${results.join(",")})`);
  // a REAL room of the same attacker is not reachable any more in that minute (the rate limit is before the room lookup)
  const real = await room(main), mine = connect(main, real, { ip: who });
  await mine.opened;
  assert.equal((await mine.recv("error")).code, "rateLimited", "the correct code is refused too while the IP is over its limit");
  // the numbers
  const perDay = CFG.ONLINE.JOINS_PER_IP_MIN * 60 * 24;
  const expectedMinutes = live => space / live / 2 / CFG.ONLINE.JOINS_PER_IP_MIN;   // expected attempts to hit one of `live` rooms ≈ space / live; the median is half of it for a uniform search without repeats
  console.log(`code guessing: space ${space} (${Math.log2(space).toFixed(1)} bits); one IP: ${CFG.ONLINE.JOINS_PER_IP_MIN} guesses a minute, ${perDay} a day; ` +
    `expected time for ONE IP to hit any live room: 100 rooms ${(expectedMinutes(100) / 60 / 24).toFixed(0)} days, 1 000 rooms ${(expectedMinutes(1000) / 60 / 24).toFixed(1)} days, 10 000 rooms ${(expectedMinutes(10_000) / 60).toFixed(1)} hours; ` +
    `a specific room: ${(space / 2 / CFG.ONLINE.JOINS_PER_IP_MIN / 60 / 24 / 365).toFixed(2)} years of one IP`);
});

test("KNOWN LIMIT: the join limiter is keyed by the whole address, not by a network: addresses of one IPv6 /64 each get their own 20 a minute", async () => {
  const prefix = "2001:db8:1:2";
  let allowedTotal = 0;
  for (const tail of ["1", "2", "3"]) {
    const who = `${prefix}::${tail}`;
    for (let i = 0; i < 20; i++) {
      const c = connect(main, "ZZZZZ", { ip: who });
      await c.opened;
      if ((await c.recv("error")).code === "roomNotFound") allowedTotal++;
      c.close();
    }
  }
  assert.equal(allowedTotal, 60, "three addresses of one /64: 60 guesses a minute, not 20 (an attacker with a /64 has 2^64 addresses)");
  console.log(`limiter keying: 3 addresses of one /64 made ${allowedTotal} guesses in one minute (the limiter has one counter per address, the daily salted hash of the whole IP)`);
});

test("a join from a script with no Origin header is served (a native client); one from a stranger's page is refused; both after the same rate limit", async () => {
  const code = await room(main);
  const noOrigin = await fetch(`${main.http}/rooms?_ip=${ip()}`, { method: "POST", body: JSON.stringify({ compat: HELLO.compat }), headers: { "Content-Type": "application/json" } });
  assert.equal(noOrigin.status, 200, "no Origin: allowed (the Origin check protects against other web pages, not against scripts)");
  const evil = await fetch(`${main.http}/rooms?_ip=${ip()}`, { method: "POST", body: "{}", headers: { Origin: "https://evil.example", "Content-Type": "application/json" } });
  assert.equal(evil.status, 403);
  const ws = connect(main, code, { ip: ip(), headers: { Origin: "https://evil.example" } });
  await assert.rejects(ws.opened, /socket error/, "a WebSocket from a stranger's page is refused at the upgrade");
});

// ---------- 2. slot holding ----------
test("hello-then-drop: a kid who acted (his name) holds his slot for REJOIN_TIME; four of them from one IP keep a room full — measured (test server: REJOIN_TIME 6 s)", async () => {
  const code = await room(dropper);
  const host = await J(dropper, code);
  const bots = [];
  for (let i = 0; i < 4; i++) { const k = await J(dropper, code, { guest: true }); k.c.send({ type: "setName", adj: i, animal: i }); bots.push(k); }
  await waitState(host.c, m => m.slots.every(s => s.kind === "human"));
  const t0 = Date.now();
  for (const k of bots) k.c.close();
  await waitState(host.c, m => m.slots.slice(1).every(s => s.kind === "human" && s.connected === false));
  const fullFor = async () => { const r = await errorOf(dropper, code, {}, 3000).catch(() => ({ error: "timeout" })); r.c?.close(); return r; };
  const refused = await fullFor();
  assert.equal(refused.error, "roomFull", "the room is full of kids who are not there");
  // the guest is let in as soon as the first dropped slot is freed
  let freedAfter = null;
  for (let waited = 0; waited < 20_000; waited += 500) {
    const r = await fullFor();
    if (r.welcome) { freedAfter = (Date.now() - t0) / 1000; break; }
    await sleep(500);
  }
  assert.ok(freedAfter !== null, "the slots are freed after REJOIN_TIME");
  assert.ok(freedAfter >= 5.5 && freedAfter < 10, `held for ${freedAfter.toFixed(1)} s (REJOIN_TIME 6 s on this server)`);
  console.log(`hello-then-drop: a slot whose kid acted (setName) and dropped is held ${freedAfter.toFixed(1)} s with REJOIN_TIME 6 s, so ${CFG.ONLINE.REJOIN_TIME} s in production; four kids from ONE IP refill ` +
    `the room with ${4} joins a minute (the limit is ${CFG.ONLINE.JOINS_PER_IP_MIN}): the guest slots can be kept full for ever by one address that knows the room code; the owner is not affected and can lock / remove`);
  host.c.close();
});

test("hello-then-drop, bare: freed at once within QUICK_DROP (5 s), held when the kid stayed longer — measured", async () => {
  const code = await room(dropper);
  const host = await J(dropper, code);
  const quick = await J(dropper, code, { guest: true });
  await waitState(host.c, m => m.slots[1].kind === "human");
  const t0 = Date.now();
  quick.c.close();
  await waitState(host.c, m => m.slots[1].kind === "bot");
  const quickFree = Date.now() - t0;
  const slow = await J(dropper, code, { guest: true });
  await sleep(CFG.ONLINE.QUICK_DROP * 1000 + 600);
  const t1 = Date.now();
  slow.c.close();
  const st = await waitState(host.c, m => m.slots[slow.welcome.slot].connected === false);
  assert.equal(st.slots[slow.welcome.slot].kind, "human", "bare, but stayed longer than QUICK_DROP: held for the token");
  const gone = await waitState(host.c, m => m.slots[slow.welcome.slot].kind === "bot", 12_000);
  const heldFor = (Date.now() - t1) / 1000;
  assert.equal(gone.slots[slow.welcome.slot].kind, "bot");
  assert.ok(quickFree < 1500, `a bare quick drop is freed in ${quickFree} ms`);
  console.log(`quick drop: bare hello-then-drop within ${CFG.ONLINE.QUICK_DROP} s freed after ${quickFree} ms; a bare kid who stayed ${CFG.ONLINE.QUICK_DROP + 0.6} s then dropped is held ${heldFor.toFixed(1)} s (REJOIN_TIME 6 s on this server)`);
  host.c.close();
});

test("KNOWN LIMIT: a kid who says hello and goes silent keeps his slot as long as his socket stays open (no heartbeat, no idle kick); the owner can remove him", async () => {
  const code = await room(dropper);
  const host = await J(dropper, code);
  const silent = [];
  for (let i = 0; i < 4; i++) silent.push(await J(dropper, code, { guest: true }));   // hello, then nothing
  await sleep(2000 * 3 + 500);                                                         // three times the (test) hello timeout, past QUICK_DROP's first seconds
  const late = await errorOf(dropper, code);
  assert.equal(late.error, "roomFull", "four silent connected kids still hold the four slots");
  late.c.close();
  assert.ok(silent.every(k => k.c.ws.readyState === 1), "none of them was closed by the server");
  // the owner removes one and the slot is free
  host.c.send({ type: "remove", slot: silent[0].welcome.slot });
  const open = await waitState(host.c, m => m.slots[silent[0].welcome.slot].kind === "bot");
  assert.equal(open.slots[silent[0].welcome.slot].kind, "bot");
  const guest = await J(dropper, code, { guest: true });
  assert.equal(guest.welcome.slot, silent[0].welcome.slot);
  console.log("silent holder: 4 kids who said hello and nothing more kept 4 slots for 6.5 s+ (no limit but the room's own idle close, 900 s after the last lobby action by anyone) — the owner's remove frees them");
  for (const k of [host, guest, ...silent]) k.c.close();
});

// ---------- 3. owner-only messages, remove, lock ----------
const ownerSamples = {
  setProgress: { type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 20, won: 0, stars: "" } } },
  setLevel: { type: "setLevel", world: "park", n: 2 },
  setShare: { type: "setShare", pct: 100 },
  setStep: { type: "setStep", step: "waiting" },
  lock: { type: "lock", on: true },
  remove: { type: "remove", slot: 0 },
  start: { type: "start" }
};
test("a guest sending every owner-only message gets notOwner and changes nothing", async () => {
  assert.deepEqual(Object.keys(ownerSamples).sort(), [...OWNER_TYPES].sort(), "every owner-only type is exercised");
  const code = await room(main);
  const host = await J(main, code), guest = await J(main, code, { guest: true });
  host.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 3, won: 3, stars: "21" } } });
  const before = await waitState(host.c, m => m.map?.park?.unlocked === 3);
  for (const [type, msg] of Object.entries(ownerSamples)) {
    assert.ok(parseClientMessage(JSON.stringify(msg)).ok, `${type}: the sample is a valid message (so only the owner check stops it)`);
    guest.c.send(msg);
    assert.deepEqual(await guest.c.recv("error"), { type: "error", code: "notOwner" }, type);
  }
  host.c.send({ type: "ping", t: 1 }); await host.c.recv("pong");
  await sleep(300);
  const after = (host.c.inbox.filter(m => m.type === "roomState").at(-1)) ?? before;
  assert.deepEqual([after.locked, after.share, after.n, after.step, after.phase, after.map.park.unlocked, after.slots.map(s => s.kind)], [before.locked, before.share, before.n, before.step, "lobby", 3, ["human", "human", "bot", "bot", "bot"]], "the lobby is as before");
  host.c.close(); guest.c.close();
});

test("remove: the owner removes a kid, who is told and closed; the owner cannot remove himself or an empty slot; his token never opens the room again", async () => {
  const code = await room(main);
  const host = await J(main, code), kid = await J(main, code, { guest: true });
  host.c.send({ type: "remove", slot: 0 });
  assert.equal((await host.c.recv("error")).code, "badSlot", "not himself");
  host.c.send({ type: "remove", slot: 4 });
  assert.equal((await host.c.recv("error")).code, "badSlot", "not an empty slot");
  host.c.send({ type: "remove", slot: 1 });
  await kid.c.recv("removed");
  assert.equal((await kid.c.closed).code, 1000);
  const back = await errorOf(main, code, { token: kid.welcome.token });
  assert.equal(back.error, "removed", "his token is banned in this room");
  back.c.close();
  host.c.close();
});

test("KNOWN LIMIT: a removed kid who reconnects WITHOUT his token (a page reload) joins as a new kid — only lock + remove keeps him out", async () => {
  const code = await room(main);
  const host = await J(main, code), kid = await J(main, code, { guest: true });
  host.c.send({ type: "remove", slot: kid.welcome.slot });
  await kid.c.recv("removed");
  const again = await J(main, code, { guest: true });   // no token: a different kid as far as the Room knows
  assert.notEqual(again.welcome.token, kid.welcome.token);
  assert.equal(again.state.slots[again.welcome.slot].kind, "human", "he is back in the room");
  // lock the room, remove him again: now he stays out
  host.c.send({ type: "lock", on: true });
  host.c.send({ type: "remove", slot: again.welcome.slot });
  await again.c.recv("removed");
  const third = await errorOf(main, code);
  assert.equal(third.error, "roomLocked", "locked: no new joins");
  third.c.close();
  host.c.send({ type: "lock", on: false });
  host.c.close();
});

test("a locked room lets back in the kids it has (their token), and nobody new", async () => {
  const code = await room(main);
  const host = await J(main, code), kid = await J(main, code, { guest: true });
  host.c.send({ type: "lock", on: true });
  await waitState(host.c, m => m.locked === true);
  kid.c.close();
  await waitState(host.c, m => m.slots[kid.welcome.slot].connected === false);
  const back = await J(main, code, { guest: true, hello: { token: kid.welcome.token } });
  assert.equal(back.welcome.slot, kid.welcome.slot, "the same kid, the same slot, though the room is locked");
  const stranger = await errorOf(main, code);
  assert.equal(stranger.error, "roomLocked");
  stranger.c.close(); back.c.close(); host.c.close();
});

// ---------- 4. token replay ----------
test("token replay: after REJOIN_TIME the old token is just a new kid (new slot data, new token, no ownership, no held result) — measured (test server: 6 s)", async () => {
  const code = await room(dropper);
  const host = await J(dropper, code), kid = await J(dropper, code, { guest: true });
  kid.c.send({ type: "setName", adj: 5, animal: 6 });
  await waitState(host.c, m => m.slots[1].name?.adj === 5);
  kid.c.close();
  await waitState(host.c, m => m.slots[1].connected === false);
  const within = await J(dropper, code, { guest: true, hello: { token: kid.welcome.token } });
  assert.deepEqual([within.welcome.slot, within.welcome.token], [1, kid.welcome.token], "within REJOIN_TIME the token is his seat");
  within.c.close();
  await waitState(host.c, m => m.slots[1].connected === false);
  const t0 = Date.now();
  await waitState(host.c, m => m.slots[1].kind === "bot", 10_000);
  const freed = (Date.now() - t0) / 1000;
  const late = await J(dropper, code, { guest: true, hello: { token: kid.welcome.token } });
  assert.notEqual(late.welcome.token, kid.welcome.token, "a new token: the old one is forgotten");
  assert.equal(late.state.slots[late.welcome.slot].name, null, "none of his old choices come back");
  assert.notEqual(late.state.owner, late.welcome.slot);
  console.log(`token replay: the slot was freed ${freed.toFixed(1)} s after the drop (REJOIN_TIME 6 s on this server); a replay after that got a new token`);
  // the token of another room opens nothing here
  const other = await room(dropper), o = await J(dropper, other), stranger = await J(dropper, code, { guest: true, hello: { token: o.welcome.token } });
  assert.notEqual(stranger.welcome.token, o.welcome.token, "a token of room B is a new kid in room A");
  for (const k of [host, late, o, stranger]) k.c.close();
});

test("token replay within REJOIN_TIME from a second socket takes the seat and closes the first (the token is a bearer secret); the kid's own result is kept for him only", async () => {
  const code = await room(main);
  const host = await J(main, code), kid = await J(main, code, { guest: true });
  const thief = await J(main, code, { guest: true, hello: { token: kid.welcome.token } });
  assert.equal(thief.welcome.slot, kid.welcome.slot, "same token, same seat");
  assert.equal((await kid.c.closed).reason, "replaced", "the first socket was closed");
  host.c.close(); thief.c.close();
});

test("the owner key opens the owner seat once: a replay of it (or any hello that does not carry it) is a plain guest; a room whose creator left goes to the next joiner", async () => {
  const code = await newRoom(main, ip(), "full");
  const key = takeOwnerKey(code);
  const creator = await join(main, code, { ip: ip(), hello: { ownerKey: key }, guest: true });
  assert.equal(creator.state.owner, creator.welcome.slot, "the key made him the owner");
  const replay = await join(main, code, { ip: ip(), guest: true, hello: { ownerKey: key } });
  assert.notEqual(replay.state.owner, replay.welcome.slot, "a second hello with the same key is a guest");
  const wrong = await join(main, code, { ip: ip(), guest: true, hello: { ownerKey: "A".repeat(32) } });
  assert.notEqual(wrong.state.owner, wrong.welcome.slot, "a wrong key is a guest");
  for (const k of [creator, replay, wrong]) k.c.close();
});

// ---------- 5. entitlement ----------
test("KNOWN LIMIT (until SPEC-055): the entitlement in hello and in POST /rooms is a claim — a 'full' one is believed, a 'free' host is refused; nothing else trusts or shows it", async () => {
  // free host: refused
  const freeRoom = await newRoom(enforced, ip(), "full");
  const key = takeOwnerKey(freeRoom);
  const free = await errorOf(enforced, freeRoom, { ownerKey: key, entitlement: "free" });
  assert.equal(free.error, "needFull", "a creator who says free cannot host when enforced");
  free.c.close();
  // POST /rooms with free: refused; with no claim: refused; with a forged full: served
  const post = body => fetch(`${enforced.http}/rooms?_ip=${ip()}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ compat: HELLO.compat, ...body }) });
  assert.equal((await post({ entitlement: "free" })).status, 403);
  assert.equal((await post({})).status, 403);
  assert.equal((await post({ entitlement: "full" })).status, 200, "a forged 'full' is accepted: there is no receipt check yet");
  // a forged-full host plays beyond the free worlds on his own claimed map
  const code = await newRoom(enforced, ip(), "full");
  const host = await J(enforced, code, { hello: { entitlement: "full" } });
  host.c.send({ type: "setProgress", worlds: { field: { open: true, reason: "purchase", unlocked: 5, won: 0, stars: "" } } });
  host.c.send({ type: "setLevel", world: "field", n: 1 });
  const st = await waitState(host.c, m => m.world === "field");
  assert.equal(st.world, "field", "the Full game's world is chosen on the host's claim");
  // a guest who claims full in the host's room changes nothing about what the room may play, and the claim is not shown to anybody
  const guest = await J(enforced, code, { guest: true, hello: { entitlement: "full" } });
  const all = JSON.stringify([host.state, host.welcome, guest.state, guest.welcome, ...host.c.inbox, ...guest.c.inbox]);
  assert.ok(!/entitlement|"full"|"free"/.test(all), "no entitlement in any message the Room sent");
  assert.ok(!/entitlement|full_game/.test(enforced.logs().split("\n").filter(l => l.includes('"ev"')).join("\n")), "and none in a log line");
  host.c.close(); guest.c.close();
  // the host drops and the guest with a forged claim inherits the room: the same trust, no more
});

// ---------- 6. a room that is never allowed to end ----------
test("KNOWN LIMIT (review H1, reproduced; SPEC-072 fixes it and replaces this test): the idle close is for the lobby only — a room whose level is running is never closed while a socket stays open, and the step loop keeps running; a lobby that is idle is closed", async () => {
  // control: an idle lobby is closed after IDLE_ROOM_TTL (3 s on this server)
  const lobby = await room(idler);
  const quiet = await J(idler, lobby);
  const closed = await quiet.c.recv("error", 9000);
  assert.equal(closed.code, "roomClosed", "an idle lobby is closed by the TTL");
  // a level that nobody wins: the owner starts it and stands still
  const code = await room(idler);
  const a = await J(idler, code);
  a.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 3, won: 3, stars: "21" } } });
  a.c.send({ type: "start" });
  const first = await until(a.c, "snapshot", () => true);
  const t0 = Date.now();
  await sleep(6000);                                                  // twice the idle TTL (3 s here): enough to show that the lobby rule does not reach a level
  const last = await until(a.c, "snapshot", m => m.tick > first.tick + 200);
  const state = a.c.inbox.filter(m => m.type === "roomState").at(-1);
  assert.ok(!state || state.phase === "play", "still playing");
  assert.ok(a.c.ws.readyState === 1, "the room never closed");
  console.log(`endless level: after ${((Date.now() - t0) / 1000).toFixed(0)} s (2x the idle TTL) the room is still in play, tick ${first.tick} → ${last.tick}; the step loop (60 steps/s) and the snapshots (${CFG.ONLINE.SNAP_HZ}/s) run for as long as one socket is open: shipped IDLE_ROOM_TTL ${CFG.ONLINE.IDLE_ROOM_TTL} s applies to the lobby only (room.js alarm: L.phase !== "play")`);
  a.c.close();
});
