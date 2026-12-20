// SPEC-013 review fix H1: the reward of a level belongs to the kid who STARTED it. The crown passes when the owner leaves, or when a dropped owner's REJOIN_TIME (4 s here) ran out (SPEC-113:
// until then it waits for him), but the owner's reward (stars, the next level, computed on his own map) is pinned at Start (L.play) and paid only to that same kid — a rejoin with his token
// counts — and only for a level open on that pinned map. A guest who becomes owner mid-level and sends his own map changes nothing for this level (the map is kept for the next lobby).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { REWARD } from "../../src/core/config.js";
import { drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer({ vars: { TEST_REJOIN_TIME: "4" } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

const world = (open, unlocked, won, stars = "") => ({ open, reason: open ? "start" : "locked", unlocked, won, stars });
const mapA = { park: world(true, 3, 0b11, "31") };                                              // the real owner: the Park, level 3 is the next
const mapB = { park: world(true, 20, 2 ** 20 - 1, "3".repeat(20)), field: world(true, 12, 0b111, "3") };   // the guest: much further on (a Field level he could unlock)
let n = 1;
const ip = () => `10.8.0.${n++}`;

// A owns the room, B and C are guests; the level is Park 3 on A's map
async function room() {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who }), c = await join(server, code, { ip: who });
  a.c.send({ type: "setProgress", worlds: mapA });
  a.c.send({ type: "setLevel", world: "park", n: 3 });
  await until(b.c, "roomState", m => m.n === 3 && m.map?.park);
  a.c.send({ type: "start" });
  await until(b.c, "roomState", m => m.phase === "play");
  return { who, code, a, b, c };
}

test("the owner drops mid-level: the crown waits for him, a guest's map is not the room's, and back with his token he gets the level's gain", async () => {
  const { who, code, a, b, c } = await room();
  const token = a.welcome.token;
  a.c.close();
  const away = await until(b.c, "roomState", m => m.slots[0].connected === false);
  assert.equal(away.owner, 0, "the crown waits for the dropped owner");
  b.c.send({ type: "setProgress", worlds: mapB });
  assert.equal((await until(b.c, "error", () => true)).code, "notOwner", "a guest cannot send the room's map meanwhile");
  const a2 = await join(server, code, { ip: who, hello: { token } });
  assert.equal(a2.welcome.slot, 0, "the same kid, the same slot");
  assert.equal(a2.state.owner, 0, "and still the owner");
  a2.c.send(JSON.stringify({ type: "_win", hugs: [2, 1, 0], stars: [0, 0, 0] }));
  const [ra, rb, rc] = [await a2.c.recv("result"), await b.c.recv("result"), await c.c.recv("result")];
  assert.equal(ra.owner, true, "the kid who started the level is paid as the owner");
  assert.deepEqual(ra.gain, { name: "park", n: 3, stars: ra.gain.stars, unlocked: 4 }, "on HIS map");
  assert.equal(rb.owner, false, "a guest");
  assert.equal(rb.gain, null, "no stars and no unlock");
  assert.equal(rc.gain, null);
  assert.deepEqual([rb.mine.hugs, rb.lines.filter(l => l.reason === "hugs")], [1, [{ reason: "hugs", amount: REWARD.PER_HUG }]]);
  for (const x of [a2, b, c]) x.c.close();
});

test("the owner drops, REJOIN_TIME passes, a guest becomes owner and sends his own map: the level's gain is not his", async () => {
  const { a, b, c } = await room();
  a.c.close();
  assert.equal((await until(b.c, "roomState", m => m.owner === 1, 9000)).owner, 1, "the crown passed after REJOIN_TIME");
  b.c.send({ type: "setProgress", worlds: mapB });
  b.c.send({ type: "setLevel", world: "field", n: 7 });
  assert.equal((await until(b.c, "error", () => true)).code, "badPhase", "no level choice during a level");
  b.c.send(JSON.stringify({ type: "_win", hugs: [0, 1, 0], stars: [0, 0, 0] }));
  const [rb, rc] = [await b.c.recv("result"), await c.c.recv("result")];
  assert.equal(rb.owner, false, "the new owner is a guest for this level");
  assert.equal(rb.gain, null, "no stars and no unlock, whatever his own map says");
  assert.equal(rc.gain, null);
  // the lobby again: B's map is the room's map from now on
  await sleep(300);
  const back = drain(b.c, "roomState").at(-1);
  assert.equal(back.phase, "lobby");
  assert.equal(back.map.field?.unlocked, 12, "his map, kept for the next lobby");
  for (const x of [b, c]) x.c.close();
});

test("the owner dropped and did not come back: nobody gets the owner's reward", async () => {
  const { a, b, c } = await room();
  a.c.close();
  await until(b.c, "roomState", m => m.owner === 1, 9000);
  b.c.send({ type: "setProgress", worlds: mapB });
  b.c.send(JSON.stringify({ type: "_win", hugs: [0, 2, 0], stars: [0, 0, 0] }));
  const [rb, rc] = [await b.c.recv("result"), await c.c.recv("result")];
  assert.deepEqual([rb.owner, rb.gain, rc.owner, rc.gain], [false, null, false, null]);
  assert.equal(rb.reward.newStars, 0);
  b.c.close(); c.c.close();
});

test("the owner leaves for good and a stranger takes his slot: the slot's new kid is not the owner of the level either", async () => {
  const { code, who, a, b, c } = await room();
  a.c.send({ type: "leave" });
  await until(b.c, "roomState", m => m.owner === 1);
  const d = await join(server, code, { ip: who, guest: true });
  assert.equal(d.welcome.slot, 0, "he got the freed slot");
  b.c.send(JSON.stringify({ type: "_win", hugs: [3, 0, 0], stars: [0, 0, 0] }));
  const rd = await d.c.recv("result");
  assert.deepEqual([rd.owner, rd.gain], [false, null]);
  assert.equal((await b.c.recv("result")).gain, null);
  for (const x of [b, c, d]) x.c.close();
});

test("a level that was open on the pinned map pays its gain; a map claim that changes during the level does not matter (the pin is the one at Start)", async () => {
  const { a, b, c } = await room();
  a.c.send({ type: "setProgress", worlds: { park: world(true, 1, 0, "") } });   // the owner's map shrinks mid-level (a new save): the level is already paid on the pinned map
  a.c.send(JSON.stringify({ type: "_win", hugs: [1, 0, 0], stars: [0, 0, 0] }));
  const ra = await a.c.recv("result");
  assert.deepEqual(ra.gain, { name: "park", n: 3, stars: ra.gain.stars, unlocked: 4 });
  for (const x of [a, b, c]) x.c.close();
});
