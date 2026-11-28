// SPEC-013 review fixes M3 (the hello race), M5 (lobby messages that change nothing; the debounced write), M6 (a new owner: the level follows his map) and the hello timeout, on the
// real Worker. TEST_HELLO_TIMEOUT 1: a socket that says nothing is closed after about a second.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { HELLO, connect, drain, join, newRoom, sleep, startServer, takeOwnerKey, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer({ vars: { TEST_HELLO_TIMEOUT: "1" } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });
let n = 1;
const ip = () => `10.11.0.${n++}`;
const world = (open, unlocked, won = 0, stars = "") => ({ open, reason: open ? "start" : "locked", unlocked, won, stars });

test("M3: two hellos in a row on one socket take ONE slot; the second is refused", async () => {
  const who = ip(), code = await newRoom(server, who);
  const c = connect(server, code, { ip: who });
  await c.opened;
  c.send({ ...HELLO, ownerKey: takeOwnerKey(code) }); c.send(HELLO);
  assert.equal((await c.recv("welcome")).slot, 0);
  assert.equal((await c.recv("error")).code, "badMessage", "a hello while the first one is hashing");
  const b = await join(server, code, { ip: who, guest: true });
  assert.equal(b.welcome.slot, 1, "no second slot was taken by the double hello");
  assert.equal(b.state.slots.filter(s => s.kind === "human").length, 2);
  c.close(); b.c.close();
});

test("M3: a socket that closes while its hello is being hashed does not keep a slot", async () => {
  const who = ip(), code = await newRoom(server, who);
  for (let i = 0; i < 3; i++) {
    const dead = connect(server, code, { ip: who });
    await dead.opened;
    dead.send(HELLO); dead.close();   // the close follows the hello at once
  }
  await sleep(600);
  const a = await join(server, code, { ip: who });
  a.c.send({ type: "setName", adj: 1, animal: 1 });
  const live = (await until(a.c, "roomState", m => m.slots[a.welcome.slot].name?.adj === 1)).slots;
  // (a kid who said hello and dropped keeps his slot for REJOIN_TIME, as designed — but never as a CONNECTED one: nobody is behind it)
  assert.equal(live.filter(s => s.kind === "human" && s.connected).length, 1, JSON.stringify(live));
  a.c.close();
});

test("M5: a lobby message that changes nothing is neither broadcast nor stored; a change is broadcast at once", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  b.c.send({ type: "setName", adj: 3, animal: 4 });
  const first = await until(a.c, "roomState", m => m.slots[1].name?.adj === 3);
  assert.deepEqual(first.slots[1].name, { adj: 3, animal: 4 });
  await sleep(100); drain(a.c, "roomState");
  for (let i = 0; i < 10; i++) b.c.send({ type: "setName", adj: 3, animal: 4 });
  b.c.send({ type: "lock", on: false });   // (a guest: refused with notOwner, no state change)
  a.c.send({ type: "lock", on: false });   // the room is not locked: no change
  a.c.send({ type: "setLevel", world: "park", n: 1 });   // the level it already is
  await sleep(400);
  assert.deepEqual(drain(a.c, "roomState"), [], "nothing changed: nobody is told");
  b.c.send({ type: "setName", adj: 5, animal: 6 });
  assert.equal((await until(a.c, "roomState", m => m.slots[1].name?.adj === 5)).slots[1].name.animal, 6, "a real change reaches everybody at once");
  a.c.close(); b.c.close();
});

test("M5: choices made in a burst are stored a moment later (LOBBY_WRITE_MS) and survive a restart of the Room", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  const token = a.welcome.token;
  for (let i = 0; i < 8; i++) a.c.send({ type: "setName", adj: i, animal: 15 - i });
  await until(a.c, "roomState", m => m.slots[0].name?.adj === 7);
  await sleep(700);   // the debounced write has happened
  a.c.close();
  await server.restart();
  const back = await join(server, code, { ip: who, hello: { token } });
  assert.deepEqual(back.state.slots[0].name, { adj: 7, animal: 8 }, "the last choice was stored");
  back.c.close();
});

test("M6: when the owner changes the level goes back to one open on the new owner's map; his own map then decides what he may choose", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  const park = world(true, 20, 2 ** 20 - 1, "3".repeat(20));
  a.c.send({ type: "setProgress", worlds: { park, field: world(true, 12, 0b111, "3") } });
  a.c.send({ type: "setLevel", world: "field", n: 5 });
  await until(b.c, "roomState", m => m.world === "field" && m.n === 5);
  a.c.send({ type: "leave" });
  const s = await until(b.c, "roomState", m => m.owner === 1);
  assert.deepEqual([s.world, s.n, s.map], ["park", 1, null], "A's Field level 5 means nothing for B: back to the Park, and A's map is not B's");
  b.c.send({ type: "setLevel", world: "field", n: 5 });
  assert.equal((await b.c.recv("error")).code, "levelLocked", "B has not sent a map: a fresh save");
  b.c.send({ type: "setProgress", worlds: { park: world(true, 3, 0b11, "31") } });
  b.c.send({ type: "setLevel", world: "park", n: 3 });
  const t = await until(b.c, "roomState", m => m.n === 3);
  assert.deepEqual([t.world, t.map.park.unlocked], ["park", 3]);
  b.c.close();
});

test("a socket that never says hello is closed after HELLO_TIMEOUT; one that does is not", async () => {
  const who = ip(), code = await newRoom(server, who);
  const silent = connect(server, code, { ip: who });
  await silent.opened;
  const a = await join(server, code, { ip: who });
  const t0 = Date.now();
  assert.equal((await silent.recv("error", 5000)).code, "badMessage", "told why");   // (the close handshake of a hibernating socket can take ten seconds in wrangler: the message is the sign)
  assert.ok(Date.now() - t0 < 4000, `told after ${Date.now() - t0} ms`);
  assert.match(server.logs(), /"ev":"hello_timeout"/);
  await sleep(1500);
  a.c.send({ type: "ping", t: 1 });
  assert.equal((await a.c.recv("pong")).t, 1, "the kid who said hello is still here");
  a.c.close();
});
