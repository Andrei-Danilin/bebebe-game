// SPEC-013 step 2 (AC 3, 5, 6): a level in the Room — start, snapshots at about SNAP_HZ, inputs and ackSeq, joining and leaving during play, and the lobby
// restored after the whole server restarts. Real Worker under `wrangler dev --local` (tests/online/harness.mjs).
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
import { HELLO, INPUT, connect, drain, join, logged, newRoom, sleep, startServer, until } from "./harness.mjs";

let server, idle;
before(async () => { [server, idle] = await Promise.all([startServer(), startServer({ vars: { TEST_PLAY_IDLE_TTL: "3", TEST_PLAY_MAX: "9" } })]); }, { timeout: 120_000 });
after(async () => { await Promise.all([server?.stop(), idle?.stop()]); });

let n = 100;
const ip = () => `10.2.${n >> 8}.${n++ & 255}`;

test("start (owner): the room plays, snapshots come at about SNAP_HZ with growing ticks", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  assert.equal(a.state.owner, 0);
  b.c.send({ type: "start" });
  assert.deepEqual(await b.c.recv("error"), { type: "error", code: "notOwner" });
  a.c.send({ type: "start" });
  const st = await until(a.c, "roomState", m => m.phase === "play");
  assert.deepEqual([st.world, st.n, st.phase], ["park", 1, "play"]);
  drain(a.c, "snapshot");
  await sleep(3000);
  const snaps = drain(a.c, "snapshot");
  const hz = snaps.length / 3;
  assert.ok(hz > CFG.ONLINE.SNAP_HZ * 0.7 && hz < CFG.ONLINE.SNAP_HZ * 1.3, `${snaps.length} snapshots in 3 s = ${hz.toFixed(1)} Hz`);
  const ticks = snaps.map(s => s.tick);
  assert.ok(ticks.every((t, i) => i === 0 || t > ticks[i - 1]), "ticks grow");
  const every = Math.round(1 / CFG.STEP / CFG.ONLINE.SNAP_HZ);
  assert.ok(ticks.every((t, i) => i === 0 || (t - ticks[i - 1]) % every === 0), `a snapshot every ${every}. 1/60 s step`);
  const span = ticks.at(-1) - ticks[0], real = snaps.length - 1;
  assert.ok(span / real >= every && span / real < every * 1.5, `${span} ticks over ${real} snapshots: the game runs at about 60 steps/s`);
  const s = snaps.at(-1);
  assert.equal(s.littles.length, 5);
  assert.deepEqual(s.littles.map(l => l.k), [1, 1, 0, 0, 0], "two kids and three bots");
  assert.deepEqual([s.hud.ph, typeof s.big.x, s.ackSeq], ["play", "number", 0]);
  assert.ok(Math.max(...snaps.map(x => JSON.stringify(x).length)) < CFG.ONLINE.MAX_MSG, "a snapshot fits MAX_MSG");
  assert.ok(snaps.every(x => Array.isArray(x.events) && x.events.every(e => typeof e.type === "string")));
  // a second start is refused while a level plays; the guest sees the same game
  a.c.send({ type: "start" });
  assert.equal((await a.c.recv("error")).code, "badPhase");
  assert.ok(b.c.inbox.some(m => m.type === "snapshot"), "the guest gets the snapshots too");
  a.c.close(); b.c.close();
});

test("input moves my kid and ackSeq follows; a stale seq is ignored; the vector is clamped", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  a.c.send(INPUT(1, { mx: 1 }));   // not playing yet: ignored
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  const first = await a.c.recv("snapshot");
  assert.equal(first.ackSeq, 0);
  drain(a.c, "snapshot");
  const x0 = first.littles[0].x;
  for (let seq = 1; seq <= 30; seq++) {
    a.c.send(INPUT(seq, { mx: 30, my: 40 }));   // a wild vector: clamped to length 1 (0.6, 0.8)
    await sleep(33);
  }
  for (let seq = 31; seq <= 30 + CFG.ONLINE.QUEUE_MAX; seq++) { a.c.send(INPUT(seq)); await sleep(33); }   // SPEC-062: the kid stands (a real client goes on sending): the steps he walked leave the queue's cushion
  a.c.send(INPUT(5, { mx: -1 }));   // an old seq: ignored
  await sleep(300);
  const snaps = drain(a.c, "snapshot");
  const acks = snaps.map(s => s.ackSeq);
  assert.ok(acks.every((v, i) => i === 0 || v >= acks[i - 1]), "ackSeq never goes back");
  assert.ok(acks.at(-1) >= 30, "the last input he walked is acknowledged");
  const last = snaps.at(-1).littles[0];
  const moved = Math.hypot(last.x - x0, last.y - first.littles[0].y);
  const secs = (snaps.at(-1).tick - first.tick) / 60;
  assert.ok(moved > 20, `the kid walked ${moved.toFixed(0)} px`);
  assert.ok(moved <= CFG.PLAYER_SPEED * (secs + 0.3) * 1.25, `and no faster than full speed (${moved.toFixed(0)} px in ${secs.toFixed(1)} s)`);
  assert.ok(snaps.some(s => s.littles[0].mv === 1), "he was walking while the steps came");
  a.c.close();
});

test("joining during play takes a bot's slot; a kid leaving or dropping gives it back to a bot at once", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  assert.deepEqual((await a.c.recv("snapshot")).littles.map(l => l.k), [1, 0, 0, 0, 0]);
  const b = await join(server, code, { ip: who });
  assert.equal(b.welcome.slot, 1, "a bot's slot");
  assert.equal(b.state.phase, "play");
  let s = await until(a.c, "snapshot", m => m.littles[1].k === 1);
  assert.deepEqual(s.littles.map(l => l.k), [1, 1, 0, 0, 0]);
  b.c.send({ type: "leave" });
  await b.c.closed;
  s = await until(a.c, "snapshot", m => m.littles[1].k === 0);
  assert.equal(s.littles[1].k, 0, "a bot again at once");
  const c = await join(server, code, { ip: who });
  assert.equal(c.welcome.slot, 1);
  await until(a.c, "snapshot", m => m.littles[1].k === 1);
  c.c.close();                                                       // a dropped socket: the slot waits for the token, a bot plays it
  await until(a.c, "snapshot", m => m.littles[1].k === 0);
  const rs = await until(a.c, "roomState", m => m.slots[1].connected === false);
  assert.deepEqual([rs.slots[1].kind, rs.slots[1].connected], ["human", false]);
  a.c.close();
});

test("the same token takes the slot back; the level goes on with the kid in it", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  b.c.send({ type: "setName", adj: 4, animal: 5 });
  await until(a.c, "roomState", m => m.slots[1].name?.adj === 4);
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  b.c.close();
  await until(a.c, "snapshot", m => m.littles[1].k === 0);
  const back = connect(server, code, { ip: who });
  await back.opened;
  back.send({ ...HELLO, token: b.welcome.token });
  const w = await back.recv("welcome");
  assert.deepEqual([w.slot, w.token], [1, b.welcome.token], "his slot and the same token");
  const rs = await until(back, "roomState", m => m.slots[1].connected === true);
  assert.deepEqual(rs.slots[1].name, { adj: 4, animal: 5 }, "his name is still there");
  assert.equal(rs.phase, "play");
  await until(a.c, "snapshot", m => m.littles[1].k === 1);
  // a token nobody holds is just a new kid
  const stranger = connect(server, code, { ip: who });
  await stranger.opened;
  stranger.send({ ...HELLO, token: "z".repeat(32) });
  const w2 = await stranger.recv("welcome");
  assert.notEqual(w2.token, "z".repeat(32));
  assert.equal(w2.slot, 2);
  a.c.close(); back.close(); stranger.close();
});

test("nobody left in a level and no slot to wait for: it ends at once, the timer stops, the next kid finds a lobby", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  a.c.send({ type: "leave" });                                  // (a drop is waited for: robust.test.mjs)
  await sleep(500);
  const back = connect(server, code, { ip: who });
  await back.opened;
  back.send({ ...HELLO, token: a.welcome.token });
  await back.recv("welcome");
  assert.equal((await back.recv("roomState")).phase, "lobby");
  await sleep(400);
  assert.deepEqual(drain(back, "snapshot"), [], "no timer runs in the lobby");
  back.close();
});

test("only the creator's key makes the owner: a stranger who joins first is a guest", async () => {
  const who = ip(), code = await newRoom(server, who);
  const guest = await join(server, code, { ip: who, guest: true });
  assert.deepEqual([guest.welcome.slot, guest.state.owner], [0, null], "nobody owns the room yet");
  guest.c.send({ type: "start" });
  assert.equal((await guest.c.recv("error")).code, "notOwner");
  const creator = await join(server, code, { ip: who });                // presents the ownerKey from POST /rooms
  assert.equal(creator.welcome.slot, 1);
  assert.equal(creator.state.owner, 1);
  const again = await join(server, code, { ip: who, hello: { ownerKey: "q".repeat(32) } });   // a made-up key does nothing
  assert.equal(again.state.owner, 1);
  guest.c.close(); creator.c.close(); again.c.close();
});

test("the lobby survives the whole server restarting; a level in progress ends; the kids come back with their tokens", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  a.c.send({ type: "setName", adj: 2, animal: 3 });
  a.c.send({ type: "setLook", look: { hair: 2, hat: 3, jacket: 4, pants: 5 } });
  b.c.send({ type: "setName", adj: 7, animal: 8 });
  a.c.send({ type: "setProgress", worlds: { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "3" } } });
  await until(b.c, "roomState", m => m.slots[0].look?.hat === 3 && m.map?.park?.unlocked === 2 && m.slots[1].name?.adj === 7);
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  await a.c.recv("snapshot");
  await server.restart();                                            // the process dies and starts again over the same storage
  await Promise.all([a.c.closed, b.c.closed]);
  const back = connect(server, code, { ip: who });
  await back.opened;
  back.send({ ...HELLO, token: a.welcome.token });
  const w = await back.recv("welcome");
  assert.deepEqual([w.slot, w.token], [0, a.welcome.token]);
  const rs = await until(back, "roomState", () => true);
  assert.equal(rs.phase, "lobby", "the level that was playing is over");
  assert.equal(rs.owner, 0, "the owner is still the owner");
  assert.deepEqual(rs.slots[0].name, { adj: 2, animal: 3 });
  assert.deepEqual(rs.slots[0].look, { hair: 2, hat: 3, jacket: 4, pants: 5 });
  assert.deepEqual(rs.slots[1].name, { adj: 7, animal: 8 });
  assert.equal(rs.slots[1].connected, false, "his friend has not come back yet: his slot waits");
  assert.equal(rs.map.park.unlocked, 2, "the owner's map is kept with the lobby");
  const back2 = connect(server, code, { ip: who });
  await back2.opened;
  back2.send({ ...HELLO, token: b.welcome.token });
  assert.equal((await back2.recv("welcome")).slot, 1);
  await until(back, "roomState", m => m.slots[1].connected === true);
  // and the room works: a new level starts
  back.send({ type: "start" });
  await until(back2, "roomState", m => m.phase === "play");
  assert.equal((await back2.recv("snapshot")).littles[1].k, 1);
  back.close(); back2.close();
});

test("SPEC-062 AC 2: a kid who said netdebug in his hello gets `q` [queue depth, starved steps since his last snapshot, target depth] in his snapshots, and only he; the level's log line counts starved_steps", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who, hello: { netdebug: true } }), b = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  drain(a.c, "snapshot"); drain(b.c, "snapshot");
  // a few inputs, then silence: the Room has nothing to play for him and counts it
  for (let seq = 2; seq <= 10; seq += 2) { a.c.send(INPUT(seq, { mx: 1 })); await sleep(30); }
  await sleep(600);
  const snaps = drain(a.c, "snapshot"), others = drain(b.c, "snapshot");
  assert.ok(snaps.length > 5 && snaps.every(s => Array.isArray(s.q) && s.q.length === 3 && s.q.every(Number.isInteger)), "his snapshots carry q: depth, starved, target (SPEC-096 AC 5)");
  assert.ok(snaps.every(s => s.q[2] >= 0 && s.q[2] <= CFG.ONLINE.QUEUE_MAX), "the target is inside 0…QUEUE_MAX");
  assert.ok(others.length > 5 && others.every(s => !("q" in s)), "the other kid's do not: nothing grows without netdebug");
  const starved = snaps.reduce((t, s) => t + s.q[1], 0);
  assert.ok(starved >= 20, `the Room had no input for ${starved} steps of his half second of silence`);
  assert.ok(snaps.every(s => s.q[0] >= 0 && s.q[0] <= 30));
  a.c.send({ type: "_win", hugs: [1, 0], stars: [0, 0] });
  await a.c.recv("result");
  const out = await logged(server, /"ev":"level_end"[^\n]*"starved_steps":\d+/);
  const m = /"ev":"level_end"[^\n]*"starved_steps":(\d+)/.exec(out.split("\n").filter(l => l.includes('"level_end"')).at(-1) ?? "");
  assert.ok(m && Number(m[1]) >= starved, `the level_end line counts the starved steps (${m && m[1]})`);
  a.c.close(); b.c.close();
});

test("SPEC-062 AC 6 (the Room's wiring): a kid's ping with `rtt` becomes his round trip estimate under HIS slot; the rewind hook is on, Dad's history grows with every step, and the estimate goes when the slot is freed", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who });
  b.c.send({ type: "ping", t: 1, rtt: 240, view: 150 });
  b.c.send({ type: "ping", t: 2, rtt: 240, view: 150 });
  await b.c.recv("pong");
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  await sleep(600);
  const ask = async c => { c.send(JSON.stringify({ type: "_rewind" })); return c.recv("_rewound", 4000); };
  const rb = await ask(b.c), ra = await ask(a.c);
  assert.deepEqual([rb.slot, rb.id], [1, 1], "the slot of the socket and the id of his Little One are the same key");
  assert.deepEqual([ra.slot, ra.id], [0, 0]);
  assert.ok(Math.abs(rb.rtt - 240) < 1, `his estimate is his own ping: ${rb.rtt}`);
  assert.equal(ra.rtt, null, "the other kid sent none: no estimate (the rewind is just the interpolation)");
  assert.equal(rb.view, 150, "SPEC-096 AC 4: his view delay is the one his client reported");
  assert.equal(ra.view, null, "the other kid reported none (an older client): the Room takes INTERP_MS");
  b.c.send({ type: "ping", t: 3, rtt: 60_000, view: 50_000 });
  await b.c.recv("pong");
  const rb3 = await ask(b.c);
  assert.equal(rb3.view, 50_000, "the Room keeps what it is told (the protocol bounds it); rewindMs cuts it to what a client can draw behind (sim.test.mjs)");
  assert.ok(rb3.rtt <= CFG.ONLINE.REWIND_CAP_MS, `a round trip beyond the rewind's cap means nothing: ${rb3.rtt}`);
  assert.ok(rb.trail >= 10, `Dad's history is filled step by step: ${rb.trail} entries`);
  assert.ok(rb.rewound && typeof rb.rewound.x === "number" && typeof rb.rewound.dir === "number", "the hook gives a Dad as he was");
  await sleep(300);
  const rb2 = await ask(b.c);
  assert.ok(rb2.trail <= Math.ceil(CFG.ONLINE.REWIND_KEEP_MS / 1000 / CFG.STEP) + 1, "and keeps only REWIND_KEEP_MS");
  // the kid leaves: his estimate goes with the slot; whoever takes it starts with none
  b.c.send({ type: "leave" });
  await until(a.c, "roomState", m => m.slots[1].kind === "bot");
  const c = await join(server, code, { ip: who, guest: true });
  const rc = await ask(c.c);
  assert.equal(rc.slot, 1, "he took the free slot");
  assert.equal(rc.rtt, null, "and not the estimate of the kid who left");
  assert.equal(rc.view, null, "nor his view delay");
  a.c.close(); c.c.close(); b.c.close();
});

test("SPEC-062: the network panel switched on while connected (`netdebug`): his snapshots carry q from then on, and not after it is switched off", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  drain(a.c, "snapshot");
  await sleep(300);
  assert.ok(drain(a.c, "snapshot").every(s => !("q" in s)), "off: no q");
  a.c.send({ type: "netdebug", on: true });
  await sleep(100); drain(a.c, "snapshot");
  await sleep(300);
  const on = drain(a.c, "snapshot");
  assert.ok(on.length > 3 && on.every(s => Array.isArray(s.q)), "on: q in every snapshot");
  a.c.send({ type: "netdebug", on: false });
  await sleep(100); drain(a.c, "snapshot");
  await sleep(300);
  assert.ok(drain(a.c, "snapshot").every(s => !("q" in s)), "off again");
  a.c.close();
});

test("SPEC-062: the owner's map after the server restarts at once (a choice is stored LOBBY_WRITE_MS later): the restored room may or may not have it, and the map sent again after the welcome is there either way", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  const worlds = { park: { open: true, reason: "start", unlocked: 3, won: 3, stars: "321" } };
  a.c.send({ type: "setProgress", worlds });
  await until(a.c, "roomState", m => m.map?.park?.unlocked === 3);
  await server.restart();                                            // at once: a kill that comes before the write loses the choice (how soon the kill comes is the machine's: so both are allowed here)
  await a.c.closed;
  const back = connect(server, code, { ip: who });
  await back.opened;
  back.send({ ...HELLO, token: a.welcome.token });
  assert.equal((await back.recv("welcome")).slot, 0);
  const rs = await until(back, "roomState", () => true);
  assert.ok(rs.map === null || rs.map.park?.unlocked === 3, "the map is either gone (the write had not happened) or whole — never half of it");
  back.send({ type: "setProgress", worlds });                         // what net.js now does after every welcome (the deterministic proof that it does is the mock test of tests/online.spec.js)
  const again = rs.map ? rs : await until(back, "roomState", m => m.map?.park?.unlocked === 3);
  assert.equal(again.owner, 0);
  assert.equal(again.map.park.unlocked, 3);
  back.close();
});

// SPEC-068 AC 8: whatever throws while a level is settled, the room is a lobby again afterwards (the `_failSettle` hook of a TEST_HOOKS server makes the next settle throw once)
test("a throw while settling returns the room to the lobby, sends nothing and keeps no result for a kid who is away", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  const b = await join(server, code, { ip: who, guest: true });
  const token = b.welcome.token;
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  b.c.close();
  await sleep(300);                                                   // (b is away now: a win would keep his result for his return)
  a.c.send(JSON.stringify({ type: "_failSettle" }));
  a.c.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
  const lobby = await until(a.c, "roomState", m => m.phase === "lobby");
  assert.equal(lobby.round, 1);
  await sleep(300);
  assert.equal(a.c.inbox.some(m => m.type === "result"), false, "no result is sent for that level");
  const back = await join(server, code, { ip: who, hello: { token } });
  await sleep(300);
  assert.equal(back.c.inbox.some(m => m.type === "result"), false, "none is kept for the kid who was away");
  a.c.send({ type: "start" });
  const next = await until(a.c, "roomState", m => m.phase === "play");
  assert.equal(next.round, 2, "a second level starts");
  a.c.close(); back.c.close();
});

// SPEC-072 (carry-over of SPEC-068 review): a map that cannot be moved on after a win (afterWin throws) is not a results failure: the kid who stayed and the kid who was away both get the result
test("a throw while the map is moved on after a win still gives the result to the kid who stayed and to the kid who was away", async () => {
  const who = ip(), code = await newRoom(server, who);
  const a = await join(server, code, { ip: who });
  const b = await join(server, code, { ip: who, guest: true });
  const token = b.welcome.token;
  a.c.send({ type: "start" });
  await until(a.c, "roomState", m => m.phase === "play");
  b.c.close();
  await sleep(300);
  a.c.send(JSON.stringify({ type: "_failSettle", where: "map" }));
  a.c.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
  await until(a.c, "roomState", m => m.phase === "lobby");
  assert.equal((await a.c.recv("result")).type, "result", "the kid who stayed gets his result");
  const back = await join(server, code, { ip: who, hello: { token } });
  assert.equal((await back.c.recv("result")).late, true, "the kid who was away gets his result when he is back");
  assert.match(await logged(server, /"ev":"settle_failed"/), /"ev":"settle_failed"/, "the failure is logged");
  a.c.close(); back.c.close();
});

// ---------- SPEC-072 AC 1-4: a level that nobody plays ends ----------
// `idle`: PLAY_IDLE_TTL 3 s and PLAY_MAX 9 s (shipped: 120 s and 1 800 s)
const startLevel = async (srv, count = 2) => {
  const who = ip(), code = await newRoom(srv, who), kids = [];
  for (let i = 0; i < count; i++) kids.push(await join(srv, code, { ip: who, guest: i > 0 }));
  kids[0].c.send({ type: "start" });
  await until(kids[0].c, "roomState", m => m.phase === "play");
  return kids;
};
// every `ms` the kid sends an input: `pick(i)` is the stick (the same value is no activity, only `seq` grows); → { stop() }
const sending = (c, ms, pick) => {
  let seq = 0;
  const t = setInterval(() => { seq++; const mx = pick(seq); c.send(INPUT(seq, { mx })); }, ms);
  return { stop: () => clearInterval(t) };
};
const resultsOf = kids => kids.flatMap(k => k.c.inbox.filter(m => m.type === "result"));

test("a level with idle humans ends after PLAY_IDLE_TTL: their identical inputs with a growing seq are no activity; no results, the kids are in the lobby", async () => {
  const kids = await startLevel(idle), t0 = Date.now();
  const timers = kids.map(k => sending(k.c, 100, () => 0));
  const lobby = await until(kids[0].c, "roomState", m => m.phase === "lobby", 9000);
  timers.forEach(t => t.stop());
  const took = (Date.now() - t0) / 1000;
  assert.ok(took >= 2.5 && took < 6, `ended after ${took.toFixed(1)} s (PLAY_IDLE_TTL 3 s)`);
  assert.equal(lobby.round, 1);
  assert.deepEqual(resultsOf(kids), [], "an idle level has no results");
  assert.match(await logged(idle, /"ev":"play_timeout","cap":0/), /"ev":"play_timeout","cap":0/);
  kids.forEach(k => k.c.close());
});

test("a level ends at PLAY_MAX: humans who keep changing their input are cut off at the cap, no results", async () => {
  const kids = await startLevel(idle, 1), t0 = Date.now();
  const timer = sending(kids[0].c, 400, i => (i % 2 ? 1 : -1));   // a change at every message: busy all the time
  const lobby = await until(kids[0].c, "roomState", m => m.phase === "lobby", 14_000);
  timer.stop();
  const took = (Date.now() - t0) / 1000;
  assert.ok(took >= 8.5 && took < 12, `ended after ${took.toFixed(1)} s (PLAY_MAX 9 s)`);
  assert.equal(lobby.round, 1);
  assert.deepEqual(resultsOf(kids), []);
  assert.match(await logged(idle, /"ev":"play_timeout","cap":1/), /"ev":"play_timeout","cap":1/);
  kids[0].c.close();
});

test("one slow human keeps the level: a step once in two seconds is activity within PLAY_IDLE_TTL; when he stops, it ends", async () => {
  const kids = await startLevel(idle, 1), t0 = Date.now();
  const timer = sending(kids[0].c, 100, i => (Math.floor(i / 20) % 2 ? 1 : -1));   // the stick changes once in 2 s
  await sleep(7000);
  assert.equal(kids[0].c.inbox.some(m => m.type === "roomState" && m.phase === "lobby"), false, "still playing after 7 s: more than twice PLAY_IDLE_TTL");
  timer.stop();
  const lobby = await until(kids[0].c, "roomState", m => m.phase === "lobby", 9000);
  assert.equal(lobby.phase, "lobby");
  assert.ok(Date.now() - t0 < 12_500);
  kids[0].c.close();
});

test("a stalled loop is ended by the alarm: the step loop stops (no snapshots), the level still ends after PLAY_IDLE_TTL", async () => {
  const kids = await startLevel(idle, 1), c = kids[0].c;
  c.send(JSON.stringify({ type: "_stall" }));
  await sleep(300);
  drain(c, "snapshot");
  await sleep(500);
  assert.deepEqual(drain(c, "snapshot"), [], "no step runs any more");
  const lobby = await until(c, "roomState", m => m.phase === "lobby", 9000);
  assert.equal(lobby.phase, "lobby", "only the alarm was left to end it");
  c.close();
});

// ---------- SPEC-072 AC 13: the Room never throws in the middle of a level because storage or an alarm said no ----------
test("a level goes on and ends when storage and setAlarm throw: the results are sent from memory", async () => {
  const kids = await startLevel(server, 2), [a, b] = kids.map(k => k.c);
  a.send(JSON.stringify({ type: "_storageFail" }));
  await sleep(300);
  drain(a, "snapshot");
  await sleep(500);
  assert.ok(drain(a, "snapshot").length > 5, "the level goes on");
  a.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
  const ra = await a.recv("result"), rb = await b.recv("result");
  assert.deepEqual([ra.slot, rb.slot], [0, 1], "both kids get their results");
  const lobby = await until(a, "roomState", m => m.phase === "lobby");
  assert.equal(lobby.phase, "lobby");
  assert.match(await logged(server, /"ev":"room_degraded"/), /"ev":"room_degraded"/, "the refusal is logged (once per Room, as a number)");
  kids.forEach(k => k.c.close());
});

test("a lobby change answers busy when storage throws, and keeps the old state", async () => {
  const who = ip(), code = await newRoom(server, who), a = await join(server, code, { ip: who });
  assert.equal(a.state.share, CFG.ONLINE.SHARE_DEFAULT);
  a.c.send(JSON.stringify({ type: "_storageFail" }));
  await sleep(400);   // (past the write gate's window of this test server, 250 ms: the change is written at once, and refused)
  a.c.send({ type: "setShare", pct: 20 });
  assert.deepEqual(await a.c.recv("error"), { type: "error", code: "busy" });
  assert.equal(a.c.inbox.some(m => m.type === "shareChanged"), false, "nobody was told of a change that did not happen");
  a.c.send(JSON.stringify({ type: "_storageFail", off: true }));
  await sleep(400);
  a.c.send({ type: "setShare", pct: 30 });
  assert.equal((await a.c.recv("shareChanged")).pct, 30, "the old share was kept, and the write works again");
  a.c.close();
});
