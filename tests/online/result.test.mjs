// SPEC-013 step 2 (AC 3): a level to its end — the core's autopilot plays the kids on a test server whose game clock runs 10 times faster (TEST_AUTO, TEST_SPEED:
// the Room reads them only with TEST_HOOKS=1). At the end every kid gets a `result` (a placeholder until step 5), the Room is a lobby again and the timer stops.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";
import { CFG, REWARD } from "../../src/core/config.js";
import { logEvent, withGame } from "../../src/core/index.js";
import { drainEvents, forceWin, humanGone, humanJoined, makeGame, pinPlay, resultsOf } from "../../online/src/sim.js";

let server;
before(async () => { server = await startServer({ vars: { TEST_AUTO: "1", TEST_SPEED: "10" } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

test("the level ends with a result per kid, then the lobby; the timer stops; a new level can start", async () => {
  const ip = "10.3.0.1", code = await newRoom(server, ip);
  const a = await join(server, code, { ip }), b = await join(server, code, { ip });
  a.c.send({ type: "start" });
  const ra = await a.c.recv("result", 30_000), rb = await b.c.recv("result", 30_000);
  assert.deepEqual([ra.slot, rb.slot], [0, 1], "each kid gets his own slot's result");
  for (const r of [ra, rb]) {
    assert.deepEqual([r.win, r.world, r.n], [true, "park", 1]);
    assert.ok(r.time > 3 && r.stats.hugs >= 3, `${r.time.toFixed(1)} s, ${r.stats.hugs} hugs`);
    assert.ok(r.mine && typeof r.mine.hugs === "number", "his own counts");
  }
  assert.ok(ra.mine.hugs + rb.mine.hugs <= ra.stats.hugs);
  // the last snapshot says the level is won, then the room is a lobby again
  const lobby = await until(a.c, "roomState", m => m.phase === "lobby");
  assert.equal(lobby.owner, 0);
  assert.equal(drain(a.c, "snapshot").at(-1).hud.ph, "won");
  drain(a.c, "snapshot");
  await sleep(700);
  assert.deepEqual(drain(a.c, "snapshot"), [], "the timer stopped: no snapshot in the lobby");
  // the log counts the level and its slow steps, numbers only
  const out = server.logs();
  assert.match(out, /"ev":"level_end","won":1,"ticks":\d+,"steps":\d+,"slow_steps":\d+/);
  // and again
  a.c.send({ type: "start" });
  assert.equal((await until(b.c, "roomState", m => m.phase === "play")).phase, "play");
  assert.ok((await b.c.recv("snapshot")).tick > 0);
  assert.equal((await a.c.recv("result", 30_000)).win, true);
  a.c.close(); b.c.close();
});

// SPEC-122 (the pure part): what a kid is paid for
const kid = (joined, awayUntil = null) => ({ name: null, look: null, gear: null, joined, tokenHash: "h" + joined, awayUntil });
const lobbyOf = (...slots) => ({ world: "park", n: 1, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null) });
const hugBy = (g, i) => withGame(g, () => logEvent("hug", { who: i, kind: g.littles[i].kind }));
const mineOf = (g, lobby) => { lobby.play = pinPlay(lobby); forceWin(g); return resultsOf(g, lobby).results; };

test("SPEC-122 AC 4: a kid who joins mid-level is not paid for the bot that played there before him", () => {
  const lobby = lobbyOf(kid(1)), g = makeGame(lobby, { seed: 4 });
  hugBy(g, 1); hugBy(g, 1);                                   // the bot of slot 2
  lobby.slots[1] = kid(2);
  humanJoined(g, 1, lobby.slots[1]);
  hugBy(g, 1);
  const r = mineOf(g, lobby)[1];
  assert.equal(r.mine.hugs, 1);
  assert.equal(r.lines.find(l => l.reason === "hugs").amount, REWARD.PER_HUG);
  assert.equal(r.reward.contest.rows.find(q => q.slot === "p2").hugs, 1);
});

test("SPEC-122 AC 4: a bot's hugs while the kid is away are not his; the same kid back keeps his own; another kid in the slot starts at nothing", () => {
  const lobby = lobbyOf(kid(1), kid(2)), g = makeGame(lobby, { seed: 4 });
  hugBy(g, 1);
  lobby.slots[1].awayUntil = Date.now() + 60_000;
  humanGone(g, 1);
  hugBy(g, 1);                                                // the bot plays for him
  assert.equal(mineOf(g, lobby)[1].mine.hugs, 1, "away at the end: his own only");
  lobby.slots[1].awayUntil = null;
  humanJoined(g, 1, lobby.slots[1]);
  assert.equal(resultsOf(g, lobby).results[1].mine.hugs, 1, "back: still his own");
  humanGone(g, 1);
  lobby.slots[1] = kid(3);
  humanJoined(g, 1, lobby.slots[1]);
  const mine = resultsOf(g, lobby).results[1].mine;
  assert.deepEqual([mine.hugs, mine.starCoins], [0, 0], "another kid");
});

test("SPEC-122 AC 4: a new kid in a slot gets neither the last one's rain coins nor his coins still on the way", () => {
  const lobby = lobbyOf(kid(1), kid(2)), g = makeGame(lobby, { seed: 4 });
  g.rain = { got: { p2: 7 * CFG.RAIN.VALUE } };
  g.fx.push({ type: "game", e: { type: "coins", slot: "p2", reason: "star", amount: CFG.STAR_COINS } });
  humanGone(g, 1);
  lobby.slots[1] = kid(3);
  humanJoined(g, 1, lobby.slots[1]);
  assert.equal(g.rain.got.p2, 0);
  assert.deepEqual(drainEvents(g).econ, []);
});
