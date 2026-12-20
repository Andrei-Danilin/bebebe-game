// SPEC-013 step 5 (AC 12) on the real Worker: the result of a level comes per kid with his own reward — the owner's save gets the level's coins, his hugs and the world change,
// the others only the coins of their own hugs and the star coins they picked up. Each kid brings his own gear into the level (per-kid stock). A test server (TEST_HOOKS=1)
// takes {"type":"_win","hugs":[…],"stars":[…]} to end the level now with given counts.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD } from "../../src/core/config.js";
import { drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });

test("each kid's gear travels with him, the result comes per kid: the owner's reward and gain, the friends' hugs and star coins only", async () => {
  const ip = "10.7.0.1", code = await newRoom(server, ip);
  const a = await join(server, code, { ip }), b = await join(server, code, { ip });
  a.c.send({ type: "setGear", glove: "mittens", gloveCharges: 3, kisses: 3, kits: 2 });
  b.c.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 1, kits: 0 });
  a.c.send({ type: "setProgress", worlds: { park: world(3, 0b11, "31") } });
  a.c.send({ type: "setLevel", world: "park", n: 3 });
  await until(b.c, "roomState", m => m.n === 3 && m.map?.park);
  a.c.send({ type: "start" });
  const snap = await until(a.c, "snapshot", m => m.littles[0].ks === 3 && m.littles[1].ks === 1);
  assert.deepEqual(snap.littles.slice(0, 2).map(l => [l.ks, l.kt, l.gc]), [[3, 2, 3], [1, 0, 0]], "per kid: kisses, kits, glove charges");
  assert.equal("ks" in snap.hud, false, "no shared stock in the hud");
  assert.ok(snap.trick && snap.trick.n === "puddles", "the Park's trick state is in the snapshot");
  assert.ok(JSON.stringify(snap).length < CFG.ONLINE.MAX_MSG);
  // the level ends: the owner did 2 hugs and picked 1 star, his friend 3 hugs and 2 stars
  a.c.send(JSON.stringify({ type: "_win", hugs: [2, 3], stars: [1, 2] }));
  const ra = await a.c.recv("result"), rb = await b.c.recv("result");
  assert.deepEqual([ra.owner, rb.owner], [true, false]);
  assert.deepEqual([ra.slot, rb.slot], [0, 1]);
  assert.equal(ra.mine.hugs, 2);
  assert.equal(rb.mine.hugs, 3);
  assert.deepEqual(ra.gain, { name: "park", n: 3, stars: ra.gain.stars, unlocked: 4 }, "the owner's world change: stars and the next level");
  assert.ok(ra.lines.some(l => l.reason === "hugs" && l.amount === 2 * REWARD.PER_HUG));
  assert.deepEqual(ra.lines[0], { reason: "onlineLevel", amount: ra.coins.level + ra.coins.bonus - ra.coins.toFriends }, "the owner's level coins with the friends' bonus minus their share");
  assert.equal(ra.reward.win, true);
  assert.equal(rb.gain, null, "no stars and no unlock for a friend, whatever his own save says");
  assert.deepEqual(rb.lines, [{ reason: "onlineShare", amount: rb.coins.share }, { reason: "hugs", amount: 3 * REWARD.PER_HUG }, { reason: "badges", amount: REWARD.BADGE }], "SPEC-046: his share of the level's coins, then his own hugs; SPEC-109: and the medal of the most hugs");
  assert.ok(rb.coins.share > 0 && rb.coins.total === rb.coins.share + 3 * REWARD.PER_HUG + REWARD.BADGE && rb.reward.coins === rb.coins.total, "the star coins were paid when picked up: not in this result's coins");
  assert.equal(rb.reward.starCoins, 2 * CFG.STAR_COINS);
  assert.equal(rb.reward.newStars, 0);
  assert.equal(rb.reward.stars, ra.reward.stars, "the team's stars are shown to both");
  await sleep(400);
  const back = drain(a.c, "roomState").at(-1);
  assert.deepEqual([back.phase, back.n], ["lobby", 4], "the room is a lobby again, and the level the win opened (4) is the chosen one (SPEC-046)");
  assert.ok(JSON.stringify(ra).length < 2048 && JSON.stringify(rb).length < 2048, "a result fits MAX_MSG");
  // the log counts the level, numbers only
  assert.match(server.logs(), /"ev":"level_end","won":1/);
  a.c.close(); b.c.close();
});

test("the hook works only on a test server's game: a client without TEST_HOOKS cannot end a level (the message is an unknown type)", async () => {
  const ip = "10.7.0.2", code = await newRoom(server, ip);
  const a = await join(server, code, { ip });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  a.c.send({ type: "winnow" });
  assert.equal((await until(a.c, "error", () => true)).code, "unknownType");
  assert.deepEqual(drain(a.c, "result"), []);
  a.c.close();
});
