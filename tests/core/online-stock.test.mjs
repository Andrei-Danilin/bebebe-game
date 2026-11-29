// SPEC-013 step 5: an online game (mode "online-a") spends per kid — his own kisses, kits and glove charges are fields of his Little One; the local games keep the one
// shared stock. Also movePlayer: the walking step of a player, the code the online client predicts his hero with.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, movePlayer, newInput, step, withGame } from "../../src/core/index.js";

const DT = CFG.STEP;
const calm = g => Object.assign(g.big, { x: 900, y: 600, state: "look", timer: 9999, dir: Math.PI / 2, lookSign: 0, noPush: 999 });
const slots = [
  { slot: "p1", kind: "player", kisses: 2, kits: 1, glove: "mittens", gloveCharges: 2 },
  { slot: "p2", kind: "player", kisses: 0, kits: 0, glove: "none", gloveCharges: 0 },
  { slot: "bot1", kind: "bot" }, { slot: "bot2", kind: "bot" }, { slot: "bot3", kind: "bot" }
];

test("a kiss is spent from the thrower's own stock, not a friend's", () => {
  const g = createGame({ world: "park", n: 1, seed: 3, mode: "online-a", slots });
  calm(g);
  Object.assign(g.littles[0], { x: 300, y: 300, dir: 0, state: "ok" });
  Object.assign(g.littles[1], { x: 400, y: 400, dir: 0, state: "ok" });
  g.inputs.p2.kiss = true;                                 // he has none: nothing flies
  step(g, DT);
  assert.equal(g.kisses.length, 0);
  assert.deepEqual([g.littles[0].kisses, g.littles[1].kisses], [2, 0]);
  g.inputs.p1.kiss = true;
  step(g, DT);
  assert.equal(g.kisses.length, 1);
  assert.deepEqual([g.littles[0].kisses, g.littles[1].kisses], [1, 0], "p1 spent his own");
  assert.deepEqual(g.events.filter(e => e.type === "spent").map(e => [e.slot, e.kind]), [["p1", "kiss"]]);
  assert.equal(g.stock.kisses, 0, "the shared stock is not touched");
});

test("a kit and a glove charge are the kid's own too", () => {
  const g = createGame({ world: "park", n: 1, seed: 4, mode: "online-a", slots });
  calm(g);
  Object.assign(g.littles[1], { state: "down", downTimer: 5 });
  g.inputs.p2.kit = true;                                  // no kit: stays down
  step(g, DT);
  assert.equal(g.littles[1].state, "down");
  Object.assign(g.littles[0], { state: "down", downTimer: 5 });
  g.inputs.p1.kit = true;
  step(g, DT);
  assert.equal(g.littles[0].state, "ok");
  assert.deepEqual([g.littles[0].kits, g.littles[1].kits], [0, 0]);
  // the glove: p1's charges go down by his hug, nobody else's
  const h = createGame({ world: "park", n: 1, seed: 5, mode: "online-a", slots });
  assert.equal(withGame(h, () => h.littles[0].gloveCharges), 2);
  assert.equal(h.littles[1].gloveCharges, 0);
});

test("a local game still has the one shared stock", () => {
  const g = createGame({ world: "park", n: 1, seed: 3, slots: [{ slot: "p1", kind: "player", kisses: 9 }], stock: { kisses: 1 } });
  calm(g);
  Object.assign(g.littles[0], { x: 300, y: 300, dir: 0, state: "ok" });
  g.inputs.p1.kiss = true;
  step(g, DT);
  assert.equal(g.stock.kisses, 0, "the shared stock was spent");
  assert.equal(g.littles[0].kisses, 9, "the slot's own number is not used");
});

test("movePlayer: the walking step alone, the same as the game's step", () => {
  const a = createGame({ world: "park", n: 1, seed: 6, slots: [{ slot: "p1", kind: "player" }] }), b = createGame({ world: "park", n: 1, seed: 6, slots: [{ slot: "p1", kind: "player" }] });
  calm(a); calm(b);
  for (const g of [a, b]) Object.assign(g.littles[0], { x: 300, y: 300, state: "ok" });
  const inp = { ...newInput(), mx: 0.6, my: 0.8 };
  for (let i = 0; i < 30; i++) { Object.assign(a.inputs.p1, inp); step(a, DT); withGame(b, () => movePlayer(b.littles[0], inp, undefined, DT)); }
  assert.ok(Math.abs(a.littles[0].x - b.littles[0].x) < 1e-9 && Math.abs(a.littles[0].y - b.littles[0].y) < 1e-9);
  assert.ok(a.littles[0].moving && b.littles[0].moving);
});
