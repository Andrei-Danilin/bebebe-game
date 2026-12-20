// SPEC-051 AC 9: the coin rain online. The Room runs the core's rain: every kid collects for himself, each kid's coins go into his own result and never into the friends' share, a kid who is
// away collects nothing, the host's map says first win or replay, and the snapshot carries the clock, the coins and Dad inside. The pure part runs the Room's own sim; the Worker part runs the real
// Worker (`wrangler dev --local`) with the test hook `_win` ({ rain: [coins per kid], rainNow }).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD, decodeRain, encodeSnapshot, splitOnlineReward, startKindWalk, withGame } from "../../src/core/index.js";
import { humanGone, makeGame, pinPlay, resultsOf, slotName, stepGame } from "../../online/src/sim.js";
import { join, newRoom, sleep, startServer, until } from "./harness.mjs";

const R = CFG.RAIN;
const human = (i, gear) => ({ name: { adj: i, animal: i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null });
const fullMap = won => ({ park: { open: true, reason: "start", unlocked: 20, won, stars: "3".repeat(19) } });
const lobby = (slots, extra = {}) => ({ world: "park", n: 20, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null), owner: 0, map: fullMap(0x7ffff), share: 50, resultSeq: 0, ...extra });
// the level's last hug is done: Dad turns kind, the rain starts
function toRain(g) {
  withGame(g, () => { g.big.hp = 0; startKindWalk(); });
  for (let i = 0; i < 400 && g.phase !== "rain"; i++) stepGame(g);
  assert.equal(g.phase, "rain");
}

test("the Room's game: a first win rains the full count, a replay (the host's map has the level won) half; the snapshot carries the rain, the countdown and Dad inside", () => {
  const first = makeGame(lobby([human(0), human(1)]), { seed: 3 }), replay = makeGame(lobby([human(0), human(1)], { map: fullMap(0xfffff) }), { seed: 3 });
  toRain(first); toRain(replay);
  assert.deepEqual([first.rain.count, replay.rain.count], [20, 10]);
  const snap = encodeSnapshot(first, 1, []);
  assert.equal(snap.hud.ph, "rain");
  assert.equal(snap.big.in, 1, "Dad is inside his house");
  assert.deepEqual([snap.rain.n, snap.rain.c.length, snap.rain.t, snap.rain.ov], [20, 20, 0, 0]);
  assert.equal(snap.rain.g.length, 5);
  assert.ok(JSON.stringify(snap).length < 3200, `a rain snapshot stays small (${JSON.stringify(snap).length} bytes)`);
  // the client's view game takes it as the core's own shape
  const view = { littles: first.littles.map(l => ({ slot: l.slot })), rain: null };
  decodeRain(view, JSON.parse(JSON.stringify(snap.rain)));
  assert.equal(view.rain.coins.length, 20);
  assert.deepEqual(view.rain.coins.map(c => [c.id, c.x, c.y]), first.rain.coins.map(c => [c.id, Math.round(c.x * 10) / 10, Math.round(c.y * 10) / 10]));
  decodeRain(view, undefined);
  assert.equal(view.rain, null, "no rain in a snapshot: none in the view game");
  // a taken coin leaves the snapshot's list and counts for its kid
  const c = first.rain.coins[0];
  for (let i = 0; i < 80; i++) { withGame(first, () => { first.littles[1].x = c.x; first.littles[1].y = c.y; }); stepGame(first); if (c.by) break; }
  const next = encodeSnapshot(first, 2, []);
  assert.equal(c.by, "p2");
  assert.deepEqual([next.rain.c.length, next.rain.g[1], next.rain.g[0]], [19, 1, 0]);
});

test("two kids collect separately: each result has his own rain coins, outside the share; an away kid collects nothing and loses nothing else", () => {
  const lob = lobby([human(0), human(1), human(2)]), g = makeGame(lob, { seed: 9 });
  lob.play = pinPlay(lob);                                  // the host (slot 0) is paid as the owner
  toRain(g);
  humanGone(g, 2);                                          // kid 3 drops: his Little One is a bot, who collects nothing
  lob.slots[2].awayUntil = Date.now() + 60_000;
  const take = (i, k) => { for (const c of g.rain.coins.filter(q => !q.by && q.slot === slotName(i)).slice(0, k)) { for (let s = 0; s < 80 && !c.by; s++) { withGame(g, () => { g.littles[i].x = c.x; g.littles[i].y = c.y; }); stepGame(g); } } };
  for (let s = 0; s < 70; s++) stepGame(g);                 // everything has landed
  take(0, 3); take(1, 5);
  for (const c of g.rain.coins.filter(q => q.slot === "p3")) { withGame(g, () => { g.littles[0].x = -999; g.littles[1].x = -999; g.littles[2].x = c.x; g.littles[2].y = c.y; }); stepGame(g); }
  assert.deepEqual([g.rain.got.p1, g.rain.got.p2, g.rain.got.p3], [3, 5, 0], "each kid's own; the bot of the kid who is away took none");
  withGame(g, () => { g.littles[0].x = -999; g.littles[1].x = -999; });
  for (let s = 0; s < Math.round(R.TIME / CFG.STEP) + 5 && g.phase !== "won"; s++) stepGame(g);
  assert.equal(g.phase, "won");
  const { results, owner } = resultsOf(g, lob, { id: 1, now: Date.now() });
  const [ra, rb, rc] = results;
  assert.deepEqual([ra.mine.rainCoins, rb.mine.rainCoins, rc.mine.rainCoins], [3, 5, 0]);
  assert.equal(ra.coins.rain, 3); assert.equal(rb.coins.rain, 5); assert.equal(rc.coins.rain, undefined, "the kid who was away: none, and no line");
  assert.deepEqual(ra.lines.at(-1), { reason: "rain", amount: 3 });
  assert.deepEqual(rb.lines.at(-1), { reason: "rain", amount: 5 });
  assert.ok(!rc.lines.some(l => l.reason === "rain"));
  assert.deepEqual(rb.reward.parts.find(p => p.reason === "rain"), { reason: "rain", amount: 5 });
  assert.equal(ra.coins.total, owner.split.owner + ra.coins.hugs + 3);
  assert.equal(rb.coins.total, rb.coins.share + rb.coins.hugs + (rb.coins.badges ?? 0) + 5);
  // never in the share: the pool and the share are the level's own coins whatever the rain gave
  const again = splitOnlineReward({ levelCoins: ra.coins.level, friends: 2, share: 50 });
  assert.deepEqual([owner.split.each, owner.split.owner], [again.each, again.owner]);
  assert.equal(rb.coins.share, again.each, "his share does not grow with the rain coins (his own or the host's)");
  assert.ok(JSON.stringify(ra).length < CFG.ONLINE.MAX_MSG && JSON.stringify(rb).length < CFG.ONLINE.MAX_MSG);
});

test("the rain is only on level 20: a normal level has no rain in the snapshot and no rain line", () => {
  const lob = lobby([human(0)], { n: 3 }), g = makeGame(lob, { seed: 1 });
  assert.equal(g.rain, null);
  assert.equal("rain" in encodeSnapshot(g, 1, []), false);
});

// ---- the real Worker ----
let server;
before(async () => { server = await startServer({ vars: { TEST_SPEED: "2" } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });

test("on the Worker: level 20, two kids — the rain starts after the win (Dad inside, the count and the clock in the snapshot), each kid's result has his own rain coins outside the share", async () => {
  const ip = "10.51.0.1", code = await newRoom(server, ip);
  const a = await join(server, code, { ip }), b = await join(server, code, { ip });
  a.c.send({ type: "setProgress", worlds: { park: world(20, 0x7ffff, "3".repeat(19)) } });
  a.c.send({ type: "setLevel", world: "park", n: 20 });
  await until(b.c, "roomState", m => m.n === 20 && m.map?.park);
  a.c.send({ type: "start" });
  await until(a.c, "snapshot", m => m.tick > 0);
  a.c.send(JSON.stringify({ type: "_win", hugs: [1, 2], stars: [0, 0], rain: [3, 5] }));
  const snap = await until(a.c, "snapshot", m => m.hud.ph === "rain");
  assert.equal(snap.big.in, 1, "Dad is inside");
  assert.equal(snap.rain.n, 20, "a first win: the full count");
  assert.deepEqual(snap.rain.g.slice(0, 2), [3, 5], "each kid's coins");
  assert.ok(snap.rain.c.length <= 20 && snap.rain.c.length > 0);
  assert.deepEqual(snap.littles.slice(0, 5).map(l => l.st), ["ok", "ok", "ok", "ok", "ok"], "every kid is on his feet");
  const ra = await a.c.recv("result", 20_000), rb = await b.c.recv("result", 20_000);
  assert.equal(ra.coins.rain, 3); assert.equal(rb.coins.rain, 5);
  assert.deepEqual(ra.lines.map(l => l.reason), ["onlineLevel", "hugs", "rain"]);
  assert.deepEqual(rb.lines, [{ reason: "onlineShare", amount: rb.coins.share }, { reason: "hugs", amount: 2 * REWARD.PER_HUG }, { reason: "badges", amount: REWARD.BADGE }, { reason: "rain", amount: 5 }]);
  assert.equal(ra.reward.parts.find(p => p.reason === "rain").amount, 3);
  const pool = splitOnlineReward({ levelCoins: ra.coins.level, friends: 1, share: CFG.ONLINE.SHARE_DEFAULT });
  assert.equal(rb.coins.share, pool.each, "the share is the level's coins only: the rain is nobody's to share");
  assert.equal(rb.coins.total, rb.coins.share + 2 * REWARD.PER_HUG + REWARD.BADGE + 5);
  await sleep(300);
  a.c.close(); b.c.close();
});

test("on the Worker: a replay (level 20 already won on the host's map) rains half the coins; the result of a kid who took none has no rain line", async () => {
  const ip = "10.51.0.2", code = await newRoom(server, ip);
  const a = await join(server, code, { ip });
  a.c.send({ type: "setProgress", worlds: { park: world(20, 0xfffff, "3".repeat(20)) } });
  a.c.send({ type: "setLevel", world: "park", n: 20 });
  await until(a.c, "roomState", m => m.n === 20 && m.map?.park);
  a.c.send({ type: "start" });
  await until(a.c, "snapshot", m => m.tick > 0);
  a.c.send(JSON.stringify({ type: "_win", hugs: [0], stars: [0], rain: [0] }));
  const snap = await until(a.c, "snapshot", m => m.hud.ph === "rain");
  assert.equal(snap.rain.n, 10);
  const r = await a.c.recv("result", 20_000);
  assert.ok(!r.lines.some(l => l.reason === "rain") && r.coins.rain === undefined);
  a.c.close();
});
