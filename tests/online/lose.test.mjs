// SPEC-110 (AC 13): the shared rests of a room — the team's 3rd rest loses the level for everyone: after the beat the Room ends the game, every kid gets a result with `win: false` paid as leaving early
// (his hugs and rescues, no owner, no gain, nothing opened), the room is a lobby again, and the log says the level was lost. A test server (TEST_HOOKS=1) takes {"type":"_lose","hugs":[…]}: the 3rd rest now.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD } from "../../src/core/config.js";
import { drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";

let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

test("the 3rd shared rest ends the room's level as a loss: each kid is paid as leaving early, nothing opens, the room is a lobby", async () => {
  const ip = "10.9.0.1", code = await newRoom(server, ip);
  const a = await join(server, code, { ip }), b = await join(server, code, { ip });
  a.c.send({ type: "start" });
  await until(a.c, "snapshot", m => m.hud.ph === "play");
  a.c.send(JSON.stringify({ type: "_lose", hugs: [2, 1], rescues: [1, 0], stars: [0, 2] }));
  const beat = await until(a.c, "snapshot", m => m.hud.ph === "loseBeat");
  assert.equal(beat.hud.rests, CFG.REST_LIMIT, "the snapshot carries the team's rests (the houses)");
  const ra = await a.c.recv("result", 10_000), rb = await b.c.recv("result", 10_000);
  for (const r of [ra, rb]) {
    assert.equal(r.win, false);
    assert.deepEqual([r.owner, r.gain, r.opened], [false, null, null], "a loss opens and saves no stars");
    assert.equal(r.reward.win, false);
  }
  assert.deepEqual(ra.lines, [{ reason: "hugs", amount: 2 * REWARD.PER_HUG }, { reason: "rescues", amount: REWARD.PER_RESCUE }], "his hugs and his rescue, as leaving early pays");
  assert.deepEqual(rb.lines, [{ reason: "hugs", amount: REWARD.PER_HUG }], "no rescues: no line");
  assert.equal(ra.reward.coins, 2 * REWARD.PER_HUG + REWARD.PER_RESCUE);
  assert.equal(rb.reward.starCoins, 2 * CFG.STAR_COINS, "the star coins were paid as picked up: shown, not paid again");
  assert.equal(rb.coins.total, REWARD.PER_HUG);
  await sleep(400);
  const lobby = drain(a.c, "roomState").at(-1);
  assert.equal(lobby.phase, "lobby");
  assert.match(server.logs(), /"ev":"level_end","won":0,[^\n]*"lost":1/);
  a.c.close(); b.c.close();
});
