// SPEC-013 review fix M1: the snapshot has ONE encoder/decoder module (core/snapshot.js). A round trip: a running game of the Room → the compact snapshot (through JSON, as on the wire) → the
// client's view game by the same module — every field the client draws must come out as it went in (to the rounding the encoder says), and the snapshot must stay under MAX_MSG.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame } from "../../src/core/index.js";
import { decodeBig, decodeEcon, decodeHud, decodeItem, decodeKiss, decodeLittle, decodeShot, decodeSnake, decodeStar, decodeTrail, decodeTrick, encodeTrick } from "../../src/core/snapshot.js";
import { bigMark, scared } from "../../src/core/hearing.js";
import { bigCalm } from "../../src/core/vision.js";
import { withGame } from "../../src/core/index.js";
import { drainEvents, makeGame, slotName, snapshotOf, stepGame } from "../../online/src/sim.js";

const human = i => ({ name: { adj: i, animal: i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear: { glove: "mittens", gloveCharges: 3, kisses: 5, kits: 3 }, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null });
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

// the view game as the client builds it: the same world and level, no stepping
function viewOf(world, n) {
  const slots = [0, 1, 2, 3, 4].map(i => ({ slot: slotName(i), kind: i === 0 ? "player" : "bot", look: { hair: i, hat: 1, jacket: 1, pants: 1 } }));
  return createGame({ world, n, mode: "online-a", seed: 1, slots, fx: false });
}
// what the client does with a snapshot (play.js: the pose is sampled, the rest is decoded)
function apply(view, s) {
  s.littles.forEach((q, i) => { const l = view.littles[i]; l.x = q.x; l.y = q.y; l.dir = q.d; l.walk = q.w; l.moving = !!q.mv; l.speedFrac = q.sp; decodeLittle(l, q); });
  const B = view.big; B.x = s.big.x; B.y = s.big.y; B.dir = s.big.d; B.walk = s.big.w; decodeBig(B, s.big);
  view.items = s.items.map(decodeItem); view.bonusStars = s.stars.map(decodeStar); view.kisses = s.kisses.map(decodeKiss); view.shots = s.shots.map(decodeShot);
  decodeHud(view, s.hud);
  if (view.trick && s.trick) { decodeTrail(view.trick, s.trick); decodeTrick(view.trick, s.trick); }   // (arrival, then the drawn frame)
}

for (const [world, n] of [["park", 1], ["city", 2], ["winter", 1], ["beach", 1]]) {
  test(`${world} ${n}: every field the client draws survives the snapshot, and it fits MAX_MSG`, () => {
    const server = makeGame({ world, n, slots: [0, 1, 2, 3, 4].map(i => human(i)), owner: 0 }, { seed: 31, auto: true });
    const view = viewOf(world, n);
    let max = 0;
    const seen = { down: 0, rest: 0, danger: 0, kiss: 0, big: 0, items: 0 };
    for (let step = 1; step <= 60 * 50; step++) {
      stepGame(server);
      if (step % 3) continue;
      const d = drainEvents(server), snap = JSON.parse(JSON.stringify(snapshotOf(server, step, d.events, d.lost)));
      max = Math.max(max, JSON.stringify(snap).length);
      apply(view, snap);
      server.littles.forEach((l, i) => {
        const v = view.littles[i];
        near(v.x, l.x, 0.06, "x"); near(v.y, l.y, 0.06, "y"); near(v.dir, l.dir, 0.006, "dir"); near(v.walk, l.walk, 0.06, "walk"); near(v.speedFrac, l.speedFrac, 0.006, "speedFrac");
        assert.equal(v.moving, !!l.moving, "moving"); assert.equal(v.state, l.state, "state");
        near(v.downTimer, l.downTimer, 0.06, "downTimer"); near(v.restTimer, l.restTimer ?? 0, 0.06, "restTimer"); near(v.rescue, l.rescue, 0.006, "rescue"); near(v.dizzy, l.dizzy, 0.06, "dizzy");
        near(v.hugAnim, l.hugAnim, 0.006, "hugAnim"); assert.equal(v.invuln > 0, l.invuln > 0, "invuln");
        for (const k of ["boots", "cloak", "shield"]) near(v.fx[k], l.fx[k], 0.06, "fx." + k);
        assert.deepEqual([v.kisses, v.kits, v.gloveCharges], [l.kisses, l.kits, l.gloveCharges], "stock");
        near(v.dangerT, l.dangerT, 0.006, "dangerT (the 3-2-1 in Dad's house)"); near(v.kissCd, l.kissCd, 0.006, "kissCd"); assert.equal(v.helped, !!l.helped, "helped");
        if (l.state === "down") seen.down++; if (l.state === "rest") seen.rest++; if (l.dangerT > 0) seen.danger++;
      });
      const b = server.big, B = view.big;
      near(B.x, b.x, 0.06, "big x"); near(B.y, b.y, 0.06, "big y"); near(B.dir, b.dir, 0.006, "big dir"); near(B.walk, b.walk, 0.06, "big walk");
      assert.deepEqual([B.hp, B.maxHp, B.state, B.moving, B.slipKind, B.kind], [b.hp, b.maxHp, b.state, !!b.moving, b.slipKind, !!b.kind], "big");
      for (const k of ["stun", "slip", "blush", "flash"]) near(B[k], b[k], 0.06, "big " + k);
      assert.deepEqual(view.items.map(it => [it.id, it.kind]), server.items.map(it => [it.id, it.kind]), "items");
      assert.deepEqual(view.bonusStars.map(it => it.id), server.bonusStars.map(it => it.id), "stars");
      assert.deepEqual(view.kisses.map(it => it.id), server.kisses.map(it => it.id), "kisses");
      assert.deepEqual(view.shots.map(it => [it.id, it.kind, it.by]), server.shots.map(it => [it.id, it.kind, it.by]), "shots");
      near(view.stats.time, server.stats.time, 0.06, "time"); assert.equal(view.stats.hugs, server.stats.hugs); assert.equal(view.phase, server.phase);
      if (server.trick && view.trick && server.trick.name !== "footprints") assert.deepEqual(JSON.parse(JSON.stringify(encodeTrick(view.trick))), JSON.parse(JSON.stringify(encodeTrick(server.trick))), "trick " + server.trick.name);
      if (server.items.length) seen.items++; if (server.kisses.length) seen.kiss++;
      if (server.phase === "won") break;
    }
    assert.ok(max < CFG.ONLINE.MAX_MSG, `the biggest snapshot is ${max} bytes`);
    assert.ok(seen.items > 0 || seen.down > 0 || seen.danger > 0 || seen.kiss > 0, "the level was lively enough to mean something: " + JSON.stringify(seen));
    console.log(`  ${world} ${n}: biggest snapshot ${max} B, ${JSON.stringify(seen)}`);
  });
}

test("the two fields that drifted: the rest timer and the danger timer are sent when they are not zero", () => {
  const g = makeGame({ world: "park", n: 1, slots: [human(0)] }, { seed: 3 });
  const l = g.littles[0];
  l.state = "rest"; l.restTimer = 12.34; l.dangerT = 1.5; l.helped = true; l.kissCd = 0.5;
  const s = JSON.parse(JSON.stringify(snapshotOf(g, 1, [])));
  assert.deepEqual([s.littles[0].rt, s.littles[0].dg, s.littles[0].he, s.littles[0].kc], [12.3, 1.5, 1, 0.5]);
  assert.equal("rt" in s.littles[1], false, "a zero is left out (the budget)");
});

test("SPEC-062: Dad's hug cooldown goes in the snapshot (`hc`) when it is not zero and the view game's Dad gets it back; at zero the field is left out", () => {
  const g = makeGame({ world: "park", n: 1, slots: [human(0)] }, { seed: 3 });
  g.big.hugCd = 0.3;
  const s = JSON.parse(JSON.stringify(snapshotOf(g, 1, [])));
  assert.equal(s.big.hc, 0.3);
  const view = viewOf("park", 1);
  decodeBig(view.big, s.big);
  assert.equal(view.big.hugCd, 0.3);
  g.big.hugCd = 0;
  const z = JSON.parse(JSON.stringify(snapshotOf(g, 2, [])));
  assert.equal("hc" in z.big, false, "a zero is left out (the budget)");
  decodeBig(view.big, z.big);
  assert.equal(view.big.hugCd, 0);
});

// SPEC-122: what the marks over Dad and his calm cone read
test("Dad's marks and calm cone: the view game shows what the Room's game shows", () => {
  const view = viewOf("park", 1);
  const states = [
    ["💦", true, { noPush: 0.004 }], ["✈", false, { watch: 0.004 }], ["🧁", false, { cake: 3 }], ["👂", false, { noise: CFG.NOISE_WARN }],
    ["", false, { noise: CFG.NOISE_WARN - 0.001 }], ["❓", false, { state: "look", hearTurnT: 0.004 }], ["❓", false, { state: "look", hearLook: 0.004 }], ["", false, {}]];
  for (const [mark, calm, patch] of states) {
    const g = makeGame({ world: "park", n: 1, slots: [human(0)] }, { seed: 3 });
    Object.assign(g.big, { state: "wander" }, patch);
    const s = JSON.parse(JSON.stringify(snapshotOf(g, 1, [])));
    decodeBig(view.big, s.big);
    const read = q => withGame(q, () => [bigMark(), bigCalm()]);
    assert.deepEqual(read(g), [mark, calm], "the Room: " + JSON.stringify(patch));
    assert.deepEqual(read(view), [mark, calm], "the view game: " + JSON.stringify(patch));
  }
});

test("a snapshot without the fields of Dad's marks reads them as 0", () => {
  const g = makeGame({ world: "park", n: 1, slots: [human(0)] }, { seed: 3 }), view = viewOf("park", 1);
  const s = JSON.parse(JSON.stringify(snapshotOf(g, 1, [])));
  for (const k of ["np", "wt", "ck", "ns", "ht", "hl"]) assert.equal(k in s.big, false, k + ": a zero is left out");
  Object.assign(view.big, { noPush: 1, watch: 1, cake: 1, noise: 1, hearTurnT: 1, hearLook: 1 });
  decodeBig(view.big, s.big);
  const B = view.big;
  assert.deepEqual([B.noPush, B.watch, B.cake, B.noise, B.hearTurnT, B.hearLook], [0, 0, 0, 0, 0, 0]);
});

// the client joins a snapshot's prints on arrival (decodeTrail) and decodes the trick again in every drawn frame that shows it (decodeTrick)
test("Winter's footprints: the frames that show a snapshot add no print; every arrived snapshot's prints are in the trail whatever the frames drew", () => {
  const server = makeGame({ world: "winter", n: 1, slots: [0, 1, 2, 3, 4].map(i => human(i)), owner: 0 }, { seed: 31, auto: true });
  const view = viewOf("winter", 1), arrived = [];
  for (let step = 1; step <= 60 * 12; step++) {
    stepGame(server);
    if (step % 3) continue;
    const d = drainEvents(server), snap = JSON.parse(JSON.stringify(snapshotOf(server, step, d.events, d.lost)));
    arrived.push(snap);
    decodeTrail(view.trick, snap.trick);                               // on arrival
    if (arrived.length % 2) for (let i = 0; i < 3; i++) decodeTrick(view.trick, snap.trick);   // the frames that draw it (some snapshots are never drawn: 15 fps)
  }
  const sent = arrived.flatMap(s => s.trick.st.p.map(p => p[2])), kept = view.trick.st.prints.map(p => p.t);
  assert.ok(sent.length > 5, "kids ran: prints were sent");
  const life = CFG.TRICKS.footprints.life, expected = sent.filter(t => view.trick.t - t <= life);
  assert.deepEqual(kept, expected, "each print once, in the order it was made, none lost, none doubled (the old ones aged out)");
});

// SPEC-111: the banana snake is in the Room's game and in the client's view game on the same cell (both place her from the READY level with her own seeded stream); her state, her seconds and her
// uses go over the wire, and Dad's fright (`sc`) with them
test("the banana snake: the view game has her on the Room's cell, her pop and Dad's fright come across, a level without her sends nothing", () => {
  const server = makeGame({ world: "park", n: 5, slots: [0, 1, 2, 3, 4].map(i => human(i)), owner: 0 }, { seed: 7, auto: true });
  const view = viewOf("park", 5);
  assert.ok(server.snake && view.snake, "level 5 has a snake on both sides");
  assert.deepEqual(view.snake.cell, server.snake.cell, "the same cell");
  assert.equal("snake" in snapshotOf(server, 1, []), false, "hidden before her first pop: nothing is sent");
  const g = server.snake;
  Object.assign(server.big, { x: g.x + 40, y: g.y, state: "look", timer: 99 });
  for (const l of server.littles) Object.assign(l, { x: g.x + 300, y: g.y });
  for (let i = 0; i < 20; i++) stepGame(server);
  assert.equal(server.snake.state, "out", "she popped");
  const snap = JSON.parse(JSON.stringify(snapshotOf(server, 2, [])));
  assert.deepEqual([snap.snake.s, snap.snake.u], [1, 1], "state and uses");
  assert.equal(snap.big.sc, 1, "Dad is scared");
  apply(view, snap); decodeSnake(view, snap.snake);
  assert.equal(view.snake.state, "out"); assert.equal(view.snake.uses, 1); near(view.snake.t, server.snake.t, 0.06, "t");
  assert.equal(scared(view.big), true, "the view Dad is scared too");
  assert.equal("sc" in JSON.parse(JSON.stringify(snapshotOf(makeGame({ world: "park", n: 5, slots: [human(0)] }, { seed: 7 }), 1, []))).big, false, "a calm Dad sends no flag");
  const plain = JSON.parse(JSON.stringify(snapshotOf(makeGame({ world: "park", n: 2, slots: [human(0)] }, { seed: 7 }), 1, [])));
  assert.equal("snake" in plain, false, "level 2: no snake in the snapshot");
});

test("SPEC-113 AC 5: decodeEcon keeps only star coins and spent kisses, kits and gloves of a slot p1…p9, with a whole round and id; the rest is dropped", () => {
  const ok = [{ rd: 1, id: 1, e: { type: "coins", slot: "p1", reason: "star", amount: 3 } }, { rd: 1, id: 2, e: { type: "spent", slot: "p2", kind: "kiss" } }, { rd: 2, id: 1, e: { type: "spent", slot: "p1", kind: "glove", glove: "mittens" } }];
  assert.deepEqual(decodeEcon({ type: "econ", events: ok }), ok);
  const junk = [null, 5, {}, { rd: -1, id: 1, e: ok[0].e }, { rd: 1, id: 0, e: ok[0].e }, { rd: 1.5, id: 1, e: ok[0].e }, { rd: 1, id: 1, e: { type: "coins", slot: "p1", reason: "hug", amount: 2 } },
    { rd: 1, id: 1, e: { type: "coins", slot: "p1", reason: "star", amount: 0 } }, { rd: 1, id: 1, e: { type: "coins", slot: "p1", reason: "star", amount: 1e9 } }, { rd: 1, id: 1, e: { type: "coins", slot: "x", reason: "star", amount: 1 } },
    { rd: 1, id: 1, e: { type: "spent", slot: "p1", kind: "rocket" } }, { rd: 1, id: 1, e: { type: "result", slot: "p1" } }, { rd: 1, id: 1, e: "coins" }];
  assert.deepEqual(decodeEcon({ events: junk }), []);
  const odd = decodeEcon({ events: [{ rd: 1, id: 1, e: { type: "spent", slot: "p1", kind: "glove", glove: "constructor" } }] });
  assert.equal("glove" in odd[0].e, false, "a glove id that is no glove is not passed on (it would become a key of the save)");
  assert.deepEqual(decodeEcon({ events: "x" }), []);
  assert.deepEqual(decodeEcon(null), []);
  assert.equal(decodeEcon({ events: Array.from({ length: CFG.ONLINE.ECON_KEEP + 50 }, (_, i) => ({ rd: 1, id: i + 1, e: ok[1].e })) }).length, CFG.ONLINE.ECON_KEEP, "at most ECON_KEEP");
});
