// SPEC-076 step 4 (AC 7a–7e, 21b): the hidden stickers in an online room. The Room places the level's find with the core's own findSpot (nothing is sent), each kid who said in his hello which stickers he
// owns gets his own copy, the pickup is the Room's step (a `found` message to everybody), the kid who took it is sent it again at his rejoin until he acknowledges, and an old client (a hello with no
// `finds`) plays as before, with nothing placed for him and nothing sent. The pure parts (the hello clamp, the spot, the copies) run without a server; the rest under `wrangler dev --local`.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, findOf } from "../../src/core/index.js";
import { parseClientMessage } from "../../online/src/protocol.js";
import { foundEvents, makeGame, stepGame, warpToFind } from "../../online/src/sim.js";
import { HELLO, INPUT, connect, drain, join, newRoom, sleep, startServer, until } from "./harness.mjs";

const IDS = CFG.FINDS.list.map(f => f.id);
const hello = extra => JSON.stringify({ ...HELLO, ...extra });
const human = (i, finds) => ({ name: { adj: i, animal: i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear: {}, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null, finds });
const lobby = (slots, world = "park", n = 3) => ({ world, n, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null) });

// ---------- the pure parts ----------
test("the hello clamp: known ids only, no repeats, at most as many as there are; no field, or no array, takes no part", () => {
  const finds = v => { const r = parseClientMessage(hello(v === undefined ? {} : { finds: v })); assert.equal(r.ok, true); return r.msg.finds; };
  assert.equal(finds(undefined), undefined, "an old client: no field");
  assert.deepEqual(finds([]), [], "an empty list takes part");
  assert.deepEqual(finds(["park-3", "field-6"]), ["park-3", "field-6"]);
  assert.deepEqual(finds(["park-3", "nope-1", "park-3", 5, null, {}, ["park-6"], "winter-18"]), ["park-3", "winter-18"], "unknown ids, repeats and wrong types dropped");
  assert.equal(finds(Array.from({ length: 150 }, (_, i) => IDS[i % IDS.length])).length, 36, "at most the 36 there are");
  assert.equal(parseClientMessage(hello({ finds: Array.from({ length: 500 }, (_, i) => IDS[i % IDS.length]) })).error, "tooBig", "a hello over MAX_MSG is refused whatever it holds");
  assert.equal(finds(Array.from({ length: 150 }, (_, i) => "x" + i)).length, 0);
  for (const bad of ["park-3", 7, null, true, { 0: "park-3" }]) assert.equal(finds(bad), undefined, `${JSON.stringify(bad)} is no list: no part`);
});

test("foundAck: a known id; anything else is a bad message", () => {
  assert.deepEqual(parseClientMessage(JSON.stringify({ type: "foundAck", id: "park-3" })), { ok: true, msg: { type: "foundAck", id: "park-3" } });
  for (const m of [{}, { id: "nope" }, { id: 3 }, { id: ["park-3"] }]) assert.deepEqual(parseClientMessage(JSON.stringify({ type: "foundAck", ...m })), { ok: false, error: "badMessage" });
});

test("the Room's spot is the client core's for all 36 levels (nothing is sent: both compute it)", () => {
  for (const f of CFG.FINDS.list) {
    const room = makeGame(lobby([human(0, [])], f.world, f.level), { seed: 5 }), client = createGame({ world: f.world, n: f.level, mode: "online-a", seed: 1, findSlots: { p1: [] }, fx: false });
    assert.deepEqual(room.find.cell, client.find.cell, f.id);
    assert.deepEqual(room.find.cell, createGame({ world: f.world, n: f.level, seed: 9, fx: false }).find.cell, `${f.id}: and a single game's`);
  }
});

test("two kids each have their own copy: one takes his, the other's stays; a kid who owns it has none; a kid with no `finds` has none", () => {
  const g = makeGame(lobby([human(0, []), human(1, []), human(2, ["park-3"]), human(3, null)]), { seed: 5 });
  assert.deepEqual(g.find.parts, { p1: "open", p2: "open" }, "p3 owns it, p4 has no part, the bots none");
  assert.equal(warpToFind(g, 2), false, "no copy for the one who owns it");
  assert.equal(warpToFind(g, 3), false, "none for the old client");
  assert.equal(warpToFind(g, 0), true);
  stepGame(g);
  assert.deepEqual(foundEvents(g), [{ slot: 0, id: "park-3" }]);
  assert.deepEqual(g.find.parts, { p1: "taken", p2: "open" });
  g.fx.length = 0;
  warpToFind(g, 1); stepGame(g);
  assert.deepEqual(foundEvents(g), [{ slot: 1, id: "park-3" }]);
  assert.deepEqual(g.find.parts, { p1: "taken", p2: "taken" });
  g.fx.length = 0;
  for (let i = 0; i < 5; i++) stepGame(g);
  assert.deepEqual(foundEvents(g), [], "once each");
});

test("nobody takes part: no find at all; a kid who is away at Start is not in; bots never take it", () => {
  assert.equal(makeGame(lobby([human(0, null), human(1, null)]), { seed: 5 }).find, null);
  assert.equal(makeGame(lobby([human(0, ["park-3"])]), { seed: 5 }).find, null, "everybody owns it");
  const away = makeGame(lobby([human(0, []), { ...human(1, []), awayUntil: Date.now() + 9999 }]), { seed: 5 });
  assert.deepEqual(away.find.parts, { p1: "open" });
  const g = makeGame(lobby([human(0, [])]), { seed: 5 });
  g.littles[3].x = (g.find.cell.x + 0.5) * 32; g.littles[3].y = (g.find.cell.y + 0.5) * 32;
  stepGame(g);
  assert.deepEqual(foundEvents(g), []);
});

test("a level without a find (level 1, level 20) places none online either", () => {
  for (const n of [1, 20]) assert.equal(findOf("park", n), null);
  assert.equal(makeGame(lobby([human(0, [])], "park", 1), { seed: 5 }).find, null);
});

// ---------- the Room ----------
let server, slow;
before(async () => { [server, slow] = await Promise.all([startServer(), startServer({ vars: { TEST_REJOIN_TIME: "30" } })]); }, { timeout: 120_000 });
after(async () => { await Promise.all([server?.stop(), slow?.stop()]); });
let n = 40;
const ip = () => `10.7.${n >> 8}.${n++ & 255}`;
const OPEN = { type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 20, won: 0, stars: "" } } };
// a room on Park 3 with a kid for each hello given (the first is the owner), in play
async function level(srv, helloFor) {
  const who = ip(), code = await newRoom(srv, who), kids = [];
  for (let i = 0; i < helloFor.length; i++) kids.push(await join(srv, code, { ip: who, guest: i > 0, hello: helloFor[i] }));
  kids[0].c.send(OPEN);
  kids[0].c.send({ type: "setLevel", world: "park", n: 3 });
  await until(kids[0].c, "roomState", m => m.world === "park" && m.n === 3);
  kids[0].c.send({ type: "start" });
  await until(kids[0].c, "roomState", m => m.phase === "play");
  await sleep(150);
  return { code, kids, who };
}
const here = (k, slot) => { k.c.send('{"type":"_findHere"}'); return slot; };

test("the welcome says a kid who sent `finds` takes part; an old client's welcome says nothing", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who, hello: { finds: [] } }), b = await join(server, code, { ip: who, guest: true });
  assert.equal(a.welcome.finds, true);
  assert.equal(b.welcome.finds, undefined);
  a.c.close(); b.c.close();
});

test("two slots each pick up their own copy: both are told each pickup; a slot that owns it gets none; a slot with no `finds` gets none and is told as a friend only", async () => {
  const { kids } = await level(server, [{ finds: [] }, { finds: [] }, { finds: ["park-3"] }, {}]);
  const [a, b, c, d] = kids;
  drain(a.c, "found");
  here(a, 0);
  const got = await Promise.all(kids.map(k => k.c.recv("found")));
  for (const m of got) assert.deepEqual(m, { type: "found", id: "park-3", slot: 0 }, "everybody hears slot 0 took it");
  d.c.send('{"type":"_findHere"}');
  assert.equal((await d.c.recv("error")).code, "badFind", "the old client has no copy to stand on");
  c.c.send('{"type":"_findHere"}');
  assert.equal((await c.c.recv("error")).code, "badFind", "nor the kid who owns it");
  here(b, 1);
  for (const k of kids) assert.deepEqual(await k.c.recv("found"), { type: "found", id: "park-3", slot: 1 });
  await sleep(400);
  for (const k of kids) assert.equal(drain(k.c, "found").length, 0, "nothing more: one each");
  kids.forEach(k => k.c.close());
});

test("an old client (a hello with no `finds`) joins and plays: no find placed for him, nothing sent, the snapshots flow", async () => {
  const { kids } = await level(server, [{}, {}]);
  drain(kids[0].c, "snapshot");
  kids[0].c.send(INPUT(1, { mx: 1 }));
  await sleep(600);
  assert.ok(drain(kids[0].c, "snapshot").length > 5, "he plays");
  for (const k of kids) assert.equal(k.c.inbox.some(m => m.type === "found"), false);
  kids.forEach(k => k.c.close());
});

test("a sticker he took stays owed until he acknowledges: sent again at his rejoin; not again after the acknowledgement", async () => {
  const { code, who, kids } = await level(slow, [{ finds: [] }, { finds: [] }]);
  const [a, b] = kids, token = a.welcome.token;
  here(b, 1);
  assert.equal((await a.c.recv("found")).slot, 1, "a friend's pickup, told to the other kid");
  await b.c.recv("found");
  b.c.send({ type: "foundAck", id: "park-3" });
  here(a, 0);
  await a.c.recv("found");                       // he never acknowledges
  a.c.close();
  await sleep(400);
  const back = connect(slow, code, { ip: who });
  await back.opened;
  back.c = back;
  back.send({ ...HELLO, token, finds: [] });
  await back.recv("welcome");
  assert.deepEqual(await back.recv("found"), { type: "found", id: "park-3", slot: 0 }, "owed: sent again");
  back.send({ type: "foundAck", id: "park-3" });
  await sleep(300);
  back.close();
  await sleep(300);
  const again = connect(slow, code, { ip: who });
  await again.opened;
  again.send({ ...HELLO, token, finds: ["park-3"] });
  await again.recv("welcome");
  await sleep(500);
  assert.equal(again.inbox.some(m => m.type === "found"), false, "acknowledged: not sent again");
  again.close(); b.c.close();
});
