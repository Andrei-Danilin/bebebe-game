// SPEC-013 review fix H4: a kid's gear is what he HAS, level after level in one room — what he spent is gone from his slot (gearBack at the end), a kid who comes in during a level gets
// his gear from his first setGear (and a later one never refills him), a look or name change never touches his stock. The client never lets the save's count go below 0.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { calmWorld, gearBack, humanJoined, makeGame, stepGame, applyControls } from "../../online/src/sim.js";
import { join, newRoom, sleep, startServer, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

const human = (i, gear) => ({ name: { adj: i, animal: i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null });
const lobby = slots => ({ world: "park", n: 1, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null) });

test("the pure part: kisses spent in a level are gone from the slot; the next game starts with the rest; gearBack never goes negative", () => {
  const lob = lobby([human(0, { glove: "mittens", gloveCharges: 3, kisses: 2, kits: 1 }), human(1, { kisses: 4 })]);
  const g = makeGame(lob, { seed: 4 });
  calmWorld(g, 0);
  applyControls(g, 0, { mx: 0, my: 0, tiptoe: false, kiss: true, kit: false });
  for (let i = 0; i < 5; i++) stepGame(g);
  assert.equal(g.littles[0].kisses, 1, "one kiss thrown");
  g.littles[1].kisses = -2;   // whatever went wrong in a level: the slot never gets a negative count
  gearBack(g, lob);
  assert.deepEqual([lob.slots[0].gear.kisses, lob.slots[0].gear.kits, lob.slots[0].gear.gloveCharges, lob.slots[0].gear.glove], [1, 1, 3, "mittens"]);
  assert.equal(lob.slots[1].gear.kisses, 0);
  assert.equal(makeGame(lob, { seed: 5 }).littles[0].kisses, 1, "the next level starts with what is left");
});

test("a join during a level brings the gear in; a look or name change keeps the stock; a kid who is away keeps his slot's gear", () => {
  const lob = lobby([human(0, { kisses: 2 })]);
  const g = makeGame(lob, { seed: 6 });
  lob.slots[2] = human(2, { kisses: 3, kits: 2, glove: "mega", gloveCharges: 3 });
  humanJoined(g, 2, lob.slots[2], { gear: true });
  assert.deepEqual([g.littles[2].kisses, g.littles[2].kits, g.littles[2].glove, g.littles[2].gloveCharges], [3, 2, "mega", 3]);
  g.littles[2].kisses = 1;
  humanJoined(g, 2, lob.slots[2]);   // a look or name change
  assert.equal(g.littles[2].kisses, 1, "not refilled");
  lob.slots[3] = human(3, null);
  humanJoined(g, 3, lob.slots[3], { gear: true });
  assert.deepEqual([g.littles[3].kisses, g.littles[3].kits, g.littles[3].glove], [0, 0, null], "no gear yet: nothing");
});

test("on the Room: two levels, kisses spent in the first — the second starts with the rest; a late joiner's first setGear applies, the next never refills", async () => {
  const ip = "10.9.0.1", code = await newRoom(server, ip);
  const a = await join(server, code, { ip });
  a.c.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 2, kits: 0 });
  a.c.send({ type: "start" });
  await until(a.c, "snapshot", m => m.littles[0].ks === 2);
  a.c.send(JSON.stringify({ type: "_calm" }));
  await sleep(100);
  a.c.send({ type: "input", seq: 2, mx: 0, my: 0, kiss: true, kit: false, tiptoe: false });
  await until(a.c, "snapshot", m => m.littles[0].ks === 1);
  // a friend comes in during the level: no gear until his first setGear
  const b = await join(server, code, { ip });
  b.c.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 3, kits: 1 });
  await until(a.c, "snapshot", m => m.littles[1].ks === 3 && m.littles[1].kt === 1);
  b.c.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 5, kits: 5 });
  await sleep(300);
  const s = await until(a.c, "snapshot", () => true);
  assert.deepEqual([s.littles[1].ks, s.littles[1].kt], [3, 1], "a second setGear does not refill him");
  a.c.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
  await a.c.recv("result");
  await until(a.c, "roomState", m => m.phase === "lobby");
  a.c.send({ type: "start" });
  const again = await until(a.c, "snapshot", m => m.tick < 10);
  assert.deepEqual([again.littles[0].ks, again.littles[1].ks, again.littles[1].kt], [1, 3, 1], "the second level starts with what is left");
  a.c.close(); b.c.close();
});

// SPEC-068 AC 7: a phone that drops for a moment just as the owner presses Start — the kid's Little One is a bot's in that game, but it carries his stock (makeGame), so when he is back he has it,
// and what is left of it goes back to his slot at the end, not zeros
test("away at Start, back at once: stock present and kept after the level", async () => {
  const ip = "10.9.0.2", code = await newRoom(server, ip);
  const a = await join(server, code, { ip });
  a.c.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 2, kits: 0 });
  const b = await join(server, code, { ip });
  b.c.send({ type: "setGear", glove: "mittens", gloveCharges: 3, kisses: 3, kits: 1 });
  await sleep(300);   // (the Room has the gear: the lobby is written)
  b.c.close();
  await until(a.c, "roomState", m => m.slots[1].connected === false);
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  const back = await join(server, code, { ip, hello: { token: b.welcome.token } });
  assert.equal(back.welcome.slot, 1, "the same kid, the same slot");
  const s = await until(back.c, "snapshot", m => m.littles[1].k === 1);
  assert.deepEqual([s.littles[1].ks, s.littles[1].kt], [3, 1], "his kisses and kit are there");
  a.c.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
  await a.c.recv("result");
  await until(a.c, "roomState", m => m.phase === "lobby");
  a.c.send({ type: "start" });
  const again = await until(a.c, "snapshot", m => m.tick < 10);
  assert.deepEqual([again.littles[0].ks, again.littles[1].ks, again.littles[1].kt], [2, 3, 1], "the next level starts with what is left, not with zeros");
  a.c.close(); back.c.close();
});
