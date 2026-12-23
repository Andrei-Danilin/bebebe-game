// SPEC-113 on the real Worker (wrangler dev --local): the input's round and the seq ceiling (AC 1), the crown that waits for a dropped owner (AC 2, 3), the economy events and the results that are
// kept until acknowledged (AC 5), a socket the Room closed (AC 6), the Limiter's minute that survives a restart (AC 7). `quick` has REJOIN_TIME 2 s. SPEC-122: a socket the Room
// closes (AC 5), the level that waits for its last kid (AC 6, `idle`: PLAY_IDLE_TTL 3 s), the coins of the tick of a drop (AC 8).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
import { HELLO, INPUT, connect, drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";
import { randomCode } from "../../online/src/limits.js";

let server, quick, idle;
before(async () => { [server, quick, idle] = await Promise.all([startServer(), startServer({ vars: { TEST_REJOIN_TIME: "2" } }), startServer({ vars: { TEST_REJOIN_TIME: "8", TEST_PLAY_IDLE_TTL: "3" } })]); }, { timeout: 180_000 });
after(async () => { await Promise.all([server?.stop(), quick?.stop(), idle?.stop()]); });

let n = 1;
const ip = () => `10.13.${(n >> 8) & 255}.${n++ & 255}`;
const win = (c, hugs = [1, 0, 0]) => c.send(JSON.stringify({ type: "_win", hugs, stars: [0, 0, 0] }));
const ackOf = async (c, ms = 600) => { await sleep(ms); return drain(c, "snapshot").at(-1)?.ackSeq ?? 0; };

test("SPEC-113 AC 1: an input of another round, or with a seq the level's time cannot have reached, changes nothing — the real inputs are still played", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  assert.equal((await until(a.c, "roomState", m => m.phase === "play")).round, 1);
  a.c.send(INPUT(5000, { rd: 1, mx: 1 }));                  // a seq far beyond the level's real time: ignored (it would have set `last` and frozen him)
  a.c.send(INPUT(3, { rd: 0, mx: 1 }));                     // another round's input: ignored
  assert.equal(await ackOf(a.c), 0, "nothing was played");
  for (let seq = 2; seq <= 40; seq += 2) { a.c.send(INPUT(seq, { rd: 1, mx: 0.5 })); await sleep(33); }
  assert.ok(await ackOf(a.c) >= 30, "his own inputs are played and acknowledged");
  // the next level: the late input of the last one (round 1, a seq the new level's clock has not reached) is ignored, the new round's input is played
  win(a.c);
  await a.c.recv("result");
  await until(a.c, "roomState", m => m.phase === "lobby");
  a.c.send({ type: "start" });
  assert.equal((await until(a.c, "roomState", m => m.phase === "play")).round, 2);
  a.c.send(INPUT(900, { rd: 1, mx: 1 }));
  assert.equal(await ackOf(a.c), 0, "the late input of the last level is ignored");
  for (let seq = 2; seq <= 20; seq += 2) { a.c.send(INPUT(seq, { rd: 2, mx: 0.5 })); await sleep(33); }
  assert.ok(await ackOf(a.c) >= 14, "round 2's inputs are played");
  a.c.close();
});

test("SPEC-113 AC 2: the owner drops — the crown waits, a guest cannot act as the owner or remove him; back in time he is still the owner", async () => {
  const who = ip(), code = await newRoom(quick, who);
  const a = await join(quick, code, { ip: who }), b = await join(quick, code, { ip: who });
  a.c.close();
  const away = await until(b.c, "roomState", m => m.slots[0].connected === false);
  assert.equal(away.owner, 0, "slot 0 is still the owner");
  b.c.send({ type: "remove", slot: 0 });
  assert.equal((await until(b.c, "error", () => true)).code, "notOwner");
  const back = await join(quick, code, { ip: who, hello: { token: a.welcome.token } });
  assert.deepEqual([back.welcome.slot, back.state.owner], [0, 0]);
  await sleep(2600);
  assert.equal(drain(b.c, "roomState").some(m => m.owner !== 0), false, "the timer did not pass the crown of a kid who is back");
  back.c.close(); b.c.close();
});

test("SPEC-113 AC 2: the owner and then the only other kid drop; the owner's minute runs out with nobody connected — the kid who comes back is the owner (never a room with no crown)", async () => {
  const who = ip(), code = await newRoom(quick, who);
  const a = await join(quick, code, { ip: who }), b = await join(quick, code, { ip: who });
  a.c.close();
  await until(b.c, "roomState", m => m.slots[0].connected === false);
  b.c.close();                                                // nobody is connected any more; the room still waits for both
  await sleep(2700);                                          // REJOIN_TIME is 2 s here: the owner's slot is freed with nobody to pass the crown to
  const back = await join(quick, code, { ip: who, hello: { token: b.welcome.token } });
  assert.equal(back.state.owner, back.welcome.slot, "the kid who came back is the owner");
  back.c.send({ type: "lock", on: true });
  assert.equal((await until(back.c, "roomState", m => m.locked === true)).locked, true, "and can act as one");
  back.c.close();
});

test("SPEC-113 AC 3: after a Room restart the crown waits for the owner too, then passes after REJOIN_TIME", async () => {
  const who = ip(), code = await newRoom(quick, who);
  const a = await join(quick, code, { ip: who }), b = await join(quick, code, { ip: who });
  a.c.send({ type: "setName", adj: 2, animal: 2 });
  await until(a.c, "roomState", m => m.slots[0].name?.adj === 2);
  await sleep(400);                                           // (the lobby is written)
  await quick.restart();                                      // both sockets die with the process: no close handler runs, the restored lobby says they are connected
  const kid = await join(quick, code, { ip: who, hello: { token: b.welcome.token } });
  assert.equal(kid.state.owner, 0, "slot 0 is still the owner after the restart");
  assert.equal(kid.state.slots[0].connected, false, "and he is away");
  kid.c.send({ type: "lock", on: true });
  assert.equal((await until(kid.c, "error", () => true)).code, "notOwner");
  assert.equal((await until(kid.c, "roomState", m => m.owner === 1, 7000)).slots[0].kind, "bot", "after REJOIN_TIME the crown passed and the slot is free");
  kid.c.close();
});

test("SPEC-113 AC 5: a star's coins reach the kid as an `econ` message (not in a snapshot), again at a rejoin until he acknowledges, never twice once acknowledged", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  a.c.send({ type: "_star", dx: 0, dy: 0 });
  const m = await until(a.c, "econ", x => x.events.length > 0);
  assert.deepEqual(m.events, [{ rd: 1, id: 1, e: { type: "coins", slot: "p1", reason: "star", amount: CFG.STAR_COINS } }]);
  await sleep(300);
  assert.equal(a.c.inbox.concat(b.c.inbox).filter(x => x.type === "snapshot").some(s => s.events.some(e => e.type === "game")), false, "no economy event in a snapshot");
  assert.equal(b.c.inbox.some(x => x.type === "econ"), false, "and none for the other kid");
  a.c.close();                                                // a message he never acknowledged
  await until(b.c, "roomState", s => s.slots[0].connected === false);
  const again = await join(server, code, { ip: who, hello: { token: a.welcome.token } });
  assert.deepEqual((await again.c.recv("econ")).events.map(e => [e.rd, e.id]), [[1, 1]], "sent again at the rejoin");
  again.c.send({ type: "_star", dx: 0, dy: 0 });                // a new event: the kid gets his whole unacknowledged queue, oldest first, so a resend never overtakes it
  const both = await until(again.c, "econ", x => x.events.length > 1);
  assert.deepEqual(both.events.map(e => [e.rd, e.id]), [[1, 1], [1, 2]]);
  again.c.send({ type: "econAck", rd: 1, id: 2 });
  await sleep(300);
  again.c.close();
  const last = await join(server, code, { ip: who, hello: { token: a.welcome.token } });
  await sleep(500);
  assert.deepEqual(drain(last.c, "econ"), [], "acknowledged: not sent again");
  last.c.close(); b.c.close();
});

test("SPEC-113 AC 5: a result is kept for every kid until his resultAck: a rejoin brings it again (late), and not after the acknowledgement", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(b.c, "roomState", m => m.phase === "play");
  win(a.c, [1, 1, 0]);
  const live = await b.c.recv("result");
  assert.notEqual(live.late, true);
  b.c.close();                                                // the result reached a socket that was dead: he never acknowledged
  await until(a.c, "roomState", m => m.slots[1].connected === false);
  const back = await join(server, code, { ip: who, hello: { token: b.welcome.token } });
  const late = await back.c.recv("result");
  assert.deepEqual([late.late, late.id], [true, live.id]);
  back.c.send({ type: "resultAck", id: late.id });
  await sleep(300);
  back.c.close();
  const again = await join(server, code, { ip: who, hello: { token: b.welcome.token } });
  await sleep(400);
  assert.deepEqual(drain(again.c, "result"), []);
  again.c.close(); a.c.close();
});

test("SPEC-113 AC 6: a message a socket sends after its leave changes nothing", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  b.c.send({ type: "leave" });
  b.c.send({ type: "setName", adj: 7, animal: 7 });
  b.c.send({ type: "setLook", look: { hair: 1, hat: 1, jacket: 1, pants: 1 } });
  const s = await until(a.c, "roomState", m => m.slots[1].kind === "bot");
  await sleep(300);
  const last = drain(a.c, "roomState").at(-1) ?? s;
  assert.equal(last.slots[1].kind, "bot", "his slot is still free: nothing he sent after the leave came back to life");
  a.c.close();
});

test("SPEC-113 AC 7: the join limit's minute survives a restart of the server (the Limiter reads its written-down window)", async () => {
  const who = ip();
  const tries = async k => {
    const out = [];
    for (let i = 0; i < k; i++) {
      const c = connect(server, randomCode(), { ip: who });
      await c.opened;
      out.push((await c.recv("error")).code);
      c.close();
    }
    return out;
  };
  const first = await tries(CFG.ONLINE.JOINS_PER_IP_MIN);
  assert.equal(first.filter(c => c === "roomNotFound").length, CFG.ONLINE.JOINS_PER_IP_MIN, "the whole minute's budget is spent");
  await server.restart();                                       // the Limiter is evicted: before SPEC-113 the address had a fresh minute
  assert.deepEqual(await tries(2), ["rateLimited", "rateLimited"], "the same minute goes on");
  const kid = connect(server, randomCode(), { ip: ip() });      // another address is not touched
  await kid.opened;
  assert.equal((await kid.recv("error")).code, "roomNotFound");
  kid.close();
});

// SPEC-122
const playing = async (srv, guests = 0) => {
  const who = ip(), code = await newRoom(srv, who);
  const a = await join(srv, code, { ip: who }), more = [];
  for (let i = 0; i < guests; i++) more.push(await join(srv, code, { ip: who }));
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  return { who, code, a, more, rejoin: k => join(srv, code, { ip: who, hello: { token: k.welcome.token } }) };
};
const lastHud = async (c, ms = 500) => { await sleep(ms); return drain(c, "snapshot").at(-1)?.hud; };

test("SPEC-122 AC 5: a socket the Room closes (flood, too big, a bad second hello) goes the way of a dropped one: away at once, a bot after REJOIN_TIME, the crown passes", async () => {
  const closes = {
    flood: c => { for (let i = 0; i < CFG.ONLINE.MSG_BURST * (CFG.ONLINE.FLOOD_FACTOR + 2); i++) c.send({ type: "ping" }); },
    tooBig: c => c.send("x".repeat(CFG.ONLINE.MAX_MSG + 1)),
    secondHello: c => c.send({ ...HELLO, compat: HELLO.compat + 1 })
  };
  for (const [what, close] of Object.entries(closes)) {
    const { a, more: [b] } = await playing(quick, 1);
    close(a.c);
    await a.c.closed;
    const away = await until(b.c, "roomState", m => m.slots[0].connected === false);
    assert.deepEqual([away.owner, away.phase], [0, "play"], what + ": away, the crown waits, the level goes on");
    const gone = await until(b.c, "roomState", m => m.slots[0].kind === "bot", 6000);
    assert.equal(gone.owner, 1, what + ": freed after REJOIN_TIME, the crown passed");
    b.c.close();
  }
});

test("SPEC-122 AC 6: the last kid drops — the level stands still, and goes on from there when he is back (no burst of steps)", async () => {
  const room = await playing(quick);
  const before = await lastHud(room.a.c, 800);
  room.a.c.close();
  await sleep(1500);
  const back = await room.rejoin(room.a);
  assert.deepEqual([back.state.phase, back.state.round, back.welcome.slot], ["play", 1, 0]);
  const first = await back.c.recv("snapshot"), tick = first.tick;
  assert.ok(first.hud.t - before.t < 0.5, `the level stood: ${before.t} then ${first.hud.t}`);
  assert.deepEqual([first.hud.hugs, first.hud.hp], [before.hugs, before.hp]);
  const after = await lastHud(back.c, 1000);
  assert.ok(after.t > first.hud.t + 0.5 && after.t < first.hud.t + 1.6, `and goes on in real time: ${first.hud.t} then ${after.t}`);
  assert.ok(tick >= 1.5 / CFG.STEP, "the snapshots' clock ran on: " + tick);
  back.c.close();
});

test("SPEC-122 AC 6: the wait is no idle time of the level; a new kid with the code ends the wait too", async () => {
  const room = await playing(idle);
  await sleep(1000);
  room.a.c.close();
  await sleep(3500);                                          // longer than PLAY_IDLE_TTL (3 s)
  const back = await room.rejoin(room.a);
  await sleep(500);
  assert.equal(drain(back.c, "roomState").some(m => m.phase === "lobby"), false, "still playing");
  back.c.close();
  await sleep(500);
  const other = await join(idle, room.code, { ip: room.who });
  assert.equal(other.state.phase, "play");
  assert.ok(await other.c.recv("snapshot"), "he plays: the level goes on");
  other.c.close();
});

test("SPEC-122 AC 6: the last waiting slot is freed with nobody connected — the level ends without results", async () => {
  const room = await playing(quick, 1), [b] = room.more;
  room.a.c.close();
  await until(b.c, "roomState", m => m.slots[0].connected === false);
  b.c.close();
  await sleep(2700);                                          // REJOIN_TIME is 2 s here
  const late = await room.rejoin(b);
  assert.equal(late.state.phase, "lobby");
  await sleep(300);
  assert.deepEqual(drain(late.c, "result"), []);
  late.c.close();
});

test("SPEC-122 AC 6: the last connected kid leaves while another one's slot waits — the level waits for that one", async () => {
  const room = await playing(quick, 1), [b] = room.more;
  b.c.close();
  await until(room.a.c, "roomState", m => m.slots[1].connected === false);
  room.a.c.send({ type: "leave" });
  await sleep(500);
  const back = await room.rejoin(b);
  assert.deepEqual([back.state.phase, back.state.round, back.state.owner], ["play", 1, 1]);
  assert.ok(await back.c.recv("snapshot"));
  back.c.close();
});

test("SPEC-122 AC 8: a star of the tick in which the kid's line dropped is in his economy queue when he is back", async () => {
  const room = await playing(server, 1), [b] = room.more;
  b.c.send({ type: "_stall" });                               // the loop stands, so no snapshot takes the event before the drop
  await sleep(200);
  room.a.c.send({ type: "_star", dx: 0, dy: 0, step: true });
  await sleep(200);
  room.a.c.close();
  await until(b.c, "roomState", m => m.slots[0].connected === false);
  b.c.send({ type: "_resume" });
  await sleep(500);
  const back = await room.rejoin(room.a);
  assert.deepEqual((await back.c.recv("econ", 3000)).events.map(e => [e.e.type, e.e.amount]), [["coins", CFG.STAR_COINS]]);
  back.c.close(); b.c.close();
});

test("SPEC-122 AC 6: a refused alarm cannot keep a waiting level alive — the loop frees the expired slot itself and the level ends", async () => {
  const room = await playing(quick);
  room.a.c.send({ type: "_storageFail" });                    // no write and no new alarm from here on
  await sleep(200);
  room.a.c.close();
  await sleep(3500);                                          // REJOIN_TIME is 2 s here
  const other = await join(quick, room.code, { ip: room.who });
  assert.deepEqual([other.welcome.slot, other.state.phase], [0, "lobby"]);
  other.c.close();
});
