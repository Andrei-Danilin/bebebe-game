// SPEC-046 AC 2 / 4 / 5 / 6 / 14 on the real Worker (wrangler dev --local): the share setting (validation, phases, creation, restart), the per-slot result of the split with
// 0, 1, 2 and 4 friends, who counts as a friend, the owner away (his result is held and delivered on rejoin) or gone (it is dropped, ownership and the map pass), and that a guest
// never gets a world change. A test server (TEST_HOOKS=1) takes {"type":"_win","hugs":[...],"stars":[...]} to end the level now.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD } from "../../src/core/config.js";
import { splitOnlineReward } from "../../src/core/index.js";
import { HELLO, connect, drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";

let server, quick;
before(async () => { server = await startServer(); quick = await startServer({ vars: { TEST_REJOIN_TIME: "2" } }); }, { timeout: 180_000 });
after(async () => { await server?.stop(); await quick?.stop(); });

const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });
const mapA = { park: world(3, 0b11, "31") };                       // the host: Park level 3 is his next
let n = 1;
const ip = () => `10.46.${(n >> 8) & 255}.${n++ & 255}`;

// a room of 1 + `friends` kids; the level (Park 3 on the host's map) is chosen; start -> play unless `start: false`
async function room(friends, { share, start = true, srv = server } = {}) {
  const who = ip(), code = await newRoom(srv, who, "full", share);
  const a = await join(srv, code, { ip: who }), guests = [];
  for (let i = 0; i < friends; i++) guests.push(await join(srv, code, { ip: who }));
  a.c.send({ type: "setProgress", worlds: mapA });
  a.c.send({ type: "setLevel", world: "park", n: 3 });
  await until((guests.at(-1) ?? a).c, "roomState", m => m.n === 3 && m.map?.park);
  if (start) { a.c.send({ type: "start" }); await until((guests.at(-1) ?? a).c, "roomState", m => m.phase === "play"); }
  return { who, code, a, guests, all: [a, ...guests], srv };
}
const win = (c, hugs = []) => c.send(JSON.stringify({ type: "_win", hugs, stars: [] }));
const closeAll = r => r.all.forEach(x => x.c.close());

test("setShare: owner only, 0..100 in steps of 10, lobby only; a change is told to everybody; the same value tells nobody", async () => {
  const r = await room(1, { start: false });
  const [a, b] = r.all;
  assert.equal((await until(a.c, "roomState", m => m.share !== undefined)).share, CFG.ONLINE.SHARE_DEFAULT, "50 by default");
  b.c.send({ type: "setShare", pct: 30 });
  assert.equal((await until(b.c, "error", () => true)).code, "notOwner");
  for (const pct of [15, 110, -10, "30", null]) {
    a.c.send({ type: "setShare", pct });
    assert.equal((await until(a.c, "error", () => true)).code, "badMessage", JSON.stringify(pct));
  }
  drain(a.c, "roomState"); drain(b.c, "roomState");
  a.c.send({ type: "setShare", pct: 30 });
  const [ta, tb] = [await until(a.c, "shareChanged", () => true), await until(b.c, "shareChanged", () => true)];
  assert.deepEqual([ta, tb].map(m => [m.by, m.pct]), [[0, 30], [0, 30]], "the owner's slot and the value, to everybody");
  assert.equal((await until(b.c, "roomState", m => m.share === 30)).share, 30);
  drain(b.c, "shareChanged");
  a.c.send({ type: "setShare", pct: 30 });
  a.c.send({ type: "setShare", pct: 100 });
  assert.equal((await until(b.c, "shareChanged", () => true)).pct, 100, "the repeated 30 told nobody: the next message is 100");
  a.c.send({ type: "setShare", pct: 0 });
  assert.equal((await until(b.c, "roomState", m => m.share === 0)).share, 0);
  await until(b.c, "shareChanged", m => m.pct === 0); await until(a.c, "shareChanged", m => m.pct === 0);
  // not during play
  a.c.send({ type: "start" });
  await until(b.c, "roomState", m => m.phase === "play");
  drain(a.c, "shareChanged");
  a.c.send({ type: "setShare", pct: 20 });
  assert.equal((await until(a.c, "error", () => true)).code, "badPhase");
  assert.deepEqual(drain(b.c, "shareChanged"), []);
  closeAll(r);
});

test("POST /rooms carries the creator's saved share (validated as setShare is; a wrong one is the default)", async () => {
  for (const [sent, want] of [[30, 30], [0, 0], [100, 100], [35, 50], ["x", 50], [undefined, 50]]) {
    const who = ip(), code = await newRoom(server, who, "full", sent), a = await join(server, code, { ip: who });
    assert.equal(a.state.share, want, `sent ${JSON.stringify(sent)}`);
    a.c.close();
  }
});

test("the result per slot with 0, 1, 2 and 4 friends: the owner's level, bonus and share to the friends; each friend his share; everybody his own hugs; no world for a friend", async () => {
  let lastLevel = null;
  const H = REWARD.PER_HUG;
  for (const friends of [0, 1, 2, 4]) {
    const r = await room(friends, { share: 30 });
    win(r.a.c, [2, 1, 0, 3, 0]);
    const res = await Promise.all(r.all.map(x => x.c.recv("result")));
    const [o, ...gs] = res, L = o.coins.level, want = splitOnlineReward({ levelCoins: L, friends, share: 30 });
    lastLevel ??= L;
    assert.equal(L, lastLevel, "the level's coins are the same every time");
    assert.ok(res.every(m => m.id === 1), "the first result of its room");
    assert.deepEqual([o.owner, o.friends, o.host], [true, friends, 0]);
    assert.deepEqual(o.coins, { level: L, bonus: want.bonusCoins, toFriends: want.each * friends, hugs: 2 * H, total: want.owner + 2 * H });
    assert.equal(o.coins.level + o.coins.bonus - o.coins.toFriends + o.coins.hugs, o.coins.total);
    assert.deepEqual(o.lines, [{ reason: "onlineLevel", amount: want.owner }, { reason: "hugs", amount: 2 * H }].filter(l => l.amount > 0), "no negative line, no zero line");
    assert.ok(o.gain && o.gain.unlocked === 4 && o.gain.name === "park", "the owner's world change");
    assert.equal(o.opened.n, 4);
    gs.forEach((m, i) => {
      const hugs = [1, 0, 3, 0][i] * H, badge = friends === 4 && i === 2 ? REWARD.BADGE : 0;   // SPEC-109: the kid with the most hugs (3) holds the medal; below four friends that kid is a bot, whose medal pays nobody
      assert.deepEqual([m.owner, m.gain, m.friends], [false, null, friends], "a friend gets no world change");
      assert.deepEqual(m.coins, { share: want.each, hugs, ...(badge ? { badges: badge } : {}), total: want.each + hugs + badge });
      assert.deepEqual(m.lines, [{ reason: "onlineShare", amount: want.each }, { reason: "hugs", amount: hugs }, { reason: "badges", amount: badge }].filter(l => l.amount > 0));
      assert.deepEqual([m.reward.newStars, m.reward.first, m.reward.worldOpened], [0, false, null]);
      assert.deepEqual(m.opened, o.opened, "he sees what the host's win opened");
    });
    assert.ok(res.every(m => JSON.stringify(m).length < CFG.ONLINE.MAX_MSG), "a result fits MAX_MSG");
    assert.equal(o.coins.total - 2 * H + gs.reduce((s, m) => s + m.coins.share, 0), want.pool, "the host's part and the friends' shares make the pool");
    closeAll(r);
  }
});

test("the result id counts per room; the room's map and chosen level are the owner's new ones at once", async () => {
  const r = await room(1, { share: 50 });
  win(r.a.c, [1, 0]);
  const [o1] = await Promise.all(r.all.map(x => x.c.recv("result")));
  const back = await until(r.guests[0].c, "roomState", m => m.phase === "lobby");
  assert.equal(o1.id, 1);
  assert.deepEqual([back.world, back.n], ["park", 4], "the level the win opened is the chosen one");
  assert.equal(back.map.park.unlocked, 4, "the map says it before the owner's client sends it again");
  assert.ok(back.map.park.stars.length >= 3);
  assert.equal(back.share, 50, "the share stays for the next level");
  r.a.c.send({ type: "start" });
  await until(r.a.c, "roomState", m => m.phase === "play");
  win(r.a.c, [0, 0]);
  const o2 = await r.a.c.recv("result");
  assert.equal(o2.id, 2);
  assert.ok(o2.coins.level > 0 && o2.gain.n === 4 && o2.opened.n === 5);
  closeAll(r);
});

test("who is a friend: a kid who left (a bot plays his slot) and a removed kid do not count; one away within REJOIN_TIME counts", async () => {
  const r = await room(4, { share: 40 });
  const [a, b, c, d, e] = r.all;
  d.c.send({ type: "leave" });                      // left: a bot
  await until(a.c, "roomState", m => m.slots[3].kind === "bot");
  a.c.send({ type: "remove", slot: 4 });            // removed
  await until(a.c, "roomState", m => m.slots[4].kind === "bot");
  c.c.close();                                      // dropped: away, waiting for his token
  await until(a.c, "roomState", m => m.slots[2].connected === false);
  win(a.c, [0, 0, 0, 0, 0]);
  const [o, rb] = [await a.c.recv("result"), await b.c.recv("result")];
  assert.equal(o.friends, 2, "b (connected) and c (away), not d (left) and not e (removed)");
  const want = splitOnlineReward({ levelCoins: o.coins.level, friends: 2, share: 40 });
  assert.equal(rb.coins.share, want.each);
  assert.equal(o.coins.toFriends, want.each * 2);
  // c comes back with his token: his share was kept for him
  const back = await join(server, r.code, { ip: r.who, hello: { token: c.welcome.token } });
  const late = await back.c.recv("result");
  assert.deepEqual([late.late, late.id, late.coins.share, late.owner], [true, 1, want.each, false]);
  for (const x of [a, b, d, e, back]) x.c.close();
});

test("the owner away at the finish: the friends get their shares at once, his result waits and comes when he rejoins with his token", async () => {
  const r = await room(2, { share: 50 });
  const [a, b, c] = r.all;
  a.c.close();
  await until(b.c, "roomState", m => m.slots[0].connected === false);
  win(b.c, [3, 1, 0]);                              // (the hook works from any socket of the room)
  const [rb, rc] = [await b.c.recv("result"), await c.c.recv("result")];
  assert.deepEqual([rb.owner, rb.friends, rb.gain], [false, 2, null], "the owner is away: the other two are his friends");
  assert.ok(rb.coins.share > 0 && rb.coins.share === rc.coins.share, "the friends get their equal shares at once");
  const lobby = await until(b.c, "roomState", m => m.phase === "lobby");
  assert.equal(lobby.owner, 0, "the crown waits for the away owner (SPEC-113)");
  // the old owner is back with his token: the kept result
  const back = await join(server, r.code, { ip: r.who, hello: { token: a.welcome.token } });
  const m = await back.c.recv("result");
  assert.deepEqual([m.late, m.owner, m.id, m.slot, m.host], [true, true, 1, 0, 0]);
  assert.deepEqual(m.gain, { name: "park", n: 3, stars: m.gain.stars, unlocked: 4 }, "his stars and the next level");
  assert.equal(m.coins.toFriends, rb.coins.share * 2);
  assert.equal(m.coins.hugs, 3 * REWARD.PER_HUG);
  assert.deepEqual(drain(back.c, "result"), [], "delivered once");
  back.c.send({ type: "resultAck", id: m.id });     // SPEC-113: the Room keeps a result until it is acknowledged
  await sleep(300);
  back.c.close();
  const again = await join(server, r.code, { ip: r.who, hello: { token: a.welcome.token } });   // the same token again: nothing is kept any more
  await sleep(300);
  assert.deepEqual(drain(again.c, "result"), []);
  for (const x of [b, c, again]) x.c.close();
});

test("the owner never came back: his result is dropped with his slot, ownership and the map pass to the new owner", async () => {
  const r = await room(2, { share: 50, srv: quick });
  const [a, b, c] = r.all;
  a.c.close();
  await until(b.c, "roomState", m => m.slots[0].connected === false);
  win(b.c, [0, 0, 0]);
  const [rb] = [await b.c.recv("result"), await c.c.recv("result")];
  assert.equal(rb.gain, null);
  await until(b.c, "roomState", m => m.owner === 1 && m.slots[0].kind === "bot", 8000);   // REJOIN_TIME (2 s) ran out: his slot is free and the crown passed (SPEC-113)
  b.c.send({ type: "setProgress", worlds: { park: world(20, 2 ** 20 - 1, "3".repeat(20)), field: world(5, 0b1, "3") } });
  const free = await until(b.c, "roomState", m => m.slots[0].kind === "bot" && m.map?.field?.unlocked === 5, 8000);
  assert.equal(free.owner, 1);
  assert.equal(free.map.park.unlocked, 20, "the new owner's map is the room's");
  const back = await join(quick, r.code, { ip: r.who, hello: { token: a.welcome.token } });
  assert.notEqual(back.welcome.token, a.welcome.token, "a new kid: his token was forgotten");
  assert.equal(back.welcome.slot, 0);
  await sleep(300);
  assert.deepEqual(drain(back.c, "result"), [], "no kept result for a kid whose slot was freed");
  for (const x of [b, c, back]) x.c.close();
});

test("a Room restart keeps the share", async () => {
  const r = await room(1, { start: false });
  r.a.c.send({ type: "setShare", pct: 70 });
  await until(r.a.c, "roomState", m => m.share === 70);
  await sleep(400);
  await server.restart();
  const back = await join(server, r.code, { ip: r.who, hello: { token: r.a.welcome.token } });
  assert.equal(back.state.share, 70, "restored from storage");
  back.c.close();
});

test("SPEC-046 review fix: a kid away at the finish, the owner starts the next level, the kid rejoins — the room as it is NOW comes first (a running round 2), then his kept result (round 1's id), once", async () => {
  const r = await room(1, { share: 50 });
  const [a, b] = r.all;
  b.c.close();
  await until(a.c, "roomState", m => m.slots[1].connected === false);
  win(a.c, [1, 1]);
  await a.c.recv("result");
  const lobby = await until(a.c, "roomState", m => m.phase === "lobby");
  assert.deepEqual([lobby.owner, lobby.round], [0, 1]);
  a.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 20, won: 0, stars: "" } } });
  await until(a.c, "roomState", m => m.map?.park);
  a.c.send({ type: "start" });
  assert.equal((await until(a.c, "roomState", m => m.phase === "play")).round, 2, "the next level is round 2");
  const c = connect(server, r.code, { ip: r.who });
  await c.opened;
  c.send({ ...HELLO, token: b.welcome.token });
  const order = [];
  for (let i = 0; i < 3; i++) order.push(await c.recv());
  assert.deepEqual(order.map(m => m.type), ["welcome", "roomState", "result"], "welcome, the room now, the kept result");
  assert.deepEqual([order[1].phase, order[1].round], ["play", 2]);
  assert.deepEqual([order[2].late, order[2].id, order[2].owner], [true, 1, false]);
  c.send({ type: "resultAck", id: order[2].id });
  await sleep(300);
  assert.deepEqual(drain(c, "result"), [], "once");
  a.c.close(); c.close();
});

test("SPEC-046 review fix: the counter and the kept results are written before anybody is told (a restart right after the result keeps both)", async () => {
  const r = await room(1, { share: 50 });
  const [a, b] = r.all;
  b.c.close();
  await until(a.c, "roomState", m => m.slots[1].connected === false);
  win(a.c, [1, 0]);
  await a.c.recv("result");
  await until(a.c, "roomState", m => m.phase === "lobby");
  await server.restart();
  const back = await join(server, r.code, { ip: r.who, hello: { token: b.welcome.token } });
  const m = await back.c.recv("result");
  assert.deepEqual([m.late, m.id], [true, 1], "his share was kept in the storage");
  back.c.close(); a.c.close();
});

test("SPEC-063 AC 4 / 7: the level ends and the room is at the choice of the next level again (step choosing), the owner's waiting step is forgotten", async () => {
  const r = await room(1, { start: false });
  const [a, b] = r.all;
  a.c.send({ type: "setStep", step: "waiting" });
  await until(b.c, "roomState", m => m.step === "waiting");
  a.c.send({ type: "start" });
  await until(b.c, "roomState", m => m.phase === "play");
  win(a.c);
  const back = await until(b.c, "roomState", m => m.phase === "lobby");
  assert.equal(back.step, "choosing", "after the level: step 1 for everybody");
  closeAll(r);
});
