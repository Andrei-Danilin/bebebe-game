// SPEC-076 step 4 (AC 7a–7e, 21b): the hidden stickers in an online room. The Room places the level's find with the core's own findSpot (nothing is sent), each kid who said in his hello which stickers he
// owns gets his own copy, the pickup is the Room's step (a `found` message to everybody), the kid who took it is sent it again at his rejoin until he acknowledges, and an old client (a hello with no
// `finds`) plays as before, with nothing placed for him and nothing sent. The pure parts (the hello clamp, the spot, the copies) run without a server; the rest under `wrangler dev --local`.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, findOf, findShown } from "../../src/core/index.js";
import { parseClientMessage } from "../../online/src/protocol.js";
import { findFreed, findJoined, foundEvents, humanJoined, makeGame, stepGame, warpToFind } from "../../online/src/sim.js";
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

test("nobody takes part: the find is there with no copies; a kid who is away at Start is not in; bots never take it", () => {
  for (const l of [lobby([human(0, null), human(1, null)]), lobby([human(0, ["park-3"])])]) {
    const g = makeGame(l, { seed: 5 });
    assert.deepEqual(g.find.parts, {}, "no kid lacks it: no copy");
    assert.equal(findShown(g.find), false);
  }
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

// SPEC-076 AC 7b (review fix): every kid who lacks the sticker sees it and can take it, whenever he comes
test("a kid who joins during the level gets his own copy and can take it; the others' copies stay as they are", () => {
  const g = makeGame(lobby([human(0, [])]), { seed: 5 });
  g.find.parts.p1 = "taken";
  humanJoined(g, 1, human(1, []));
  findJoined(g, 1, human(1, []));
  assert.deepEqual(g.find.parts, { p1: "taken", p2: "open" }, "his copy is open; the first kid's taken stays");
  assert.equal(warpToFind(g, 1), true);
  stepGame(g);
  assert.deepEqual(foundEvents(g), [{ slot: 1, id: "park-3" }]);
});

test("a kid who was away at Start comes back and gets his copy", () => {
  const away = { ...human(1, []), awayUntil: Date.now() + 9999 };
  const g = makeGame(lobby([human(0, []), away]), { seed: 5 });
  assert.deepEqual(g.find.parts, { p1: "open" });
  findJoined(g, 1, { ...away, awayUntil: null });
  assert.deepEqual(g.find.parts, { p1: "open", p2: "open" });
});

test("nobody took part at Start: the first kid who joins and lacks it adds his copy to the find made at Start, on the client's spot, without wiping anything", () => {
  const g = makeGame(lobby([human(0, null)]), { seed: 5 });
  assert.deepEqual(g.find.parts, {});
  findJoined(g, 1, human(1, ["field-6"]));
  assert.equal(g.find.parts.p2, "open");
  const client = createGame({ world: "park", n: 3, mode: "online-a", seed: 1, findSlots: { p2: [] }, fx: false });
  assert.deepEqual(g.find.cell, client.find.cell);
  findJoined(g, 2, human(2, []));
  assert.deepEqual(g.find.parts, { p2: "open", p3: "open" });
  const none = makeGame(lobby([human(0, null)]), { seed: 5 });
  findJoined(none, 1, human(1, ["park-3"]));
  assert.deepEqual(none.find.parts, {}, "a kid who owns it: no copy");
  findJoined(none, 2, human(2, null));
  assert.deepEqual(none.find.parts, {}, "an old client: none");
});

test("the spot never depends on when it is made: a kid joins late, after the level's tricks have moved, and his spot is the one every client made at the start (all 36 levels)", () => {
  for (const f of CFG.FINDS.list) {
    const g = makeGame(lobby([human(0, null)], f.world, f.level), { seed: 5 }), start = { ...g.find.cell };
    for (let i = 0; i < 900; i++) stepGame(g);
    humanJoined(g, 1, human(1, []));
    findJoined(g, 1, human(1, []));
    const client = createGame({ world: f.world, n: f.level, mode: "online-a", seed: 1, findSlots: { p2: [] }, fx: false });
    assert.deepEqual(g.find.cell, start, `${f.id}: not moved`);
    assert.deepEqual(g.find.cell, client.find.cell, `${f.id}: the client's start spot`);
    assert.deepEqual(g.find.parts, { p2: "open" }, f.id);
  }
});

test("a freed slot: its copy goes; the kid who takes the slot and owns the sticker has none and takes nothing; one who lacks it gets his own", () => {
  const g = makeGame(lobby([human(0, []), human(1, [])]), { seed: 5 });
  findFreed(g, 1);
  assert.deepEqual(g.find.parts, { p1: "open" });
  findJoined(g, 1, human(1, ["park-3"]));
  assert.deepEqual(g.find.parts, { p1: "open" }, "the owner of the sticker has no copy");
  assert.equal(warpToFind(g, 1), false);
  g.fx.length = 0;
  const l = g.littles[1];
  Object.assign(l, { x: (g.find.cell.x + 0.5) * 32, y: (g.find.cell.y + 0.5) * 32 });
  stepGame(g);
  assert.deepEqual(foundEvents(g), [], "standing on the spot he gets nothing");
  g.find.parts.p3 = "taken";
  findFreed(g, 2);
  findJoined(g, 2, human(2, []));
  assert.equal(g.find.parts.p3, "open", "a slot that had taken it and was freed is a new kid's: open again");
});

test("a kid who rejoins before the snapshot that tells his pickup keeps his copy taken (his slot's list does not hold the id yet): he cannot take it twice", () => {
  const g = makeGame(lobby([human(0, [])]), { seed: 5 });
  warpToFind(g, 0); stepGame(g);
  assert.deepEqual(g.find.parts, { p1: "taken" });
  assert.deepEqual(foundEvents(g), [{ slot: 0, id: "park-3" }]);
  findJoined(g, 0, human(0, []));   // back from away at once: the Room has not run found() yet, his list still lacks it
  assert.deepEqual(g.find.parts, { p1: "taken" });
  g.fx.length = 0;
  warpToFind(g, 0);
  stepGame(g);
  assert.deepEqual(foundEvents(g), [], "no second pickup");
});

// ---------- the Room ----------
let server, slow, idle;
before(async () => { [server, slow, idle] = await Promise.all([startServer(), startServer({ vars: { TEST_REJOIN_TIME: "30" } }), startServer({ vars: { TEST_PLAY_IDLE_TTL: "3" } })]); }, { timeout: 120_000 });
after(async () => { await Promise.all([server?.stop(), slow?.stop(), idle?.stop()]); });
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

// SPEC-076 AC 7b (review fix): the Room holds the copy of a kid who comes during the level, as his client places it
test("a kid who joins during the level gets his own copy: he stands on it and takes it, and everybody hears", async () => {
  const { code, who, kids } = await level(server, [{ finds: [] }]);
  const late = await join(server, code, { ip: who, guest: true, hello: { finds: [] } });
  here(late, late.welcome.slot);
  assert.deepEqual(await kids[0].c.recv("found"), { type: "found", id: "park-3", slot: late.welcome.slot });
  late.c.close(); kids[0].c.close();
});

test("a kid who owns the sticker and takes a freed slot has no copy; the one who lacks it has his own", async () => {
  const { code, who, kids } = await level(server, [{ finds: [] }, { finds: [] }]);
  kids[1].c.send({ type: "leave" });
  await sleep(300);
  const owner = await join(server, code, { ip: who, guest: true, hello: { finds: ["park-3"] } });
  owner.c.send('{"type":"_findHere"}');
  assert.equal((await owner.c.recv("error")).code, "badFind", "he cannot see it, so he cannot take it");
  owner.c.send({ type: "leave" });
  await sleep(300);
  const lacking = await join(server, code, { ip: who, guest: true, hello: { finds: [] } });
  here(lacking, lacking.welcome.slot);
  assert.equal((await kids[0].c.recv("found")).slot, lacking.welcome.slot);
  lacking.c.close(); kids[0].c.close();
});

test("a pickup in the last ticks of a level that is not won is still told (the level ends by the alarm, no snapshot comes)", async () => {
  const { kids } = await level(idle, [{ finds: [] }]), c = kids[0].c;
  drain(c, "found");
  c.send('{"type":"_stall"}');                  // no snapshot will ever be sent
  await sleep(200);
  c.send('{"type":"_findHere","step":true}');   // he stands on it and the Room steps once: the pickup is in the game's events only
  await until(c, "roomState", m => m.phase === "lobby", 9000);
  assert.deepEqual(await c.recv("found"), { type: "found", id: "park-3", slot: 0 });
  c.close();
});
