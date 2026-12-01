// SPEC-014 (review fix): the room table of the Stats object (online/src/stats-rooms.js) — { n, at } per room, a room that has not reported for longer than a room can live is dropped when the
// numbers are read, an older table of bare numbers still loads. Pure; the Durable Object itself is exercised by tests/online/ops.test.mjs (/metrics). SPEC-072: the write gate of Stats (pure) and Stats failing under a level (one server).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
import { WriteGate } from "../../online/src/limits.js";
import { join, newRoom, startServer, until } from "./harness.mjs";
import { ROOM_MAX_AGE_MS, entryOf, pruneRooms, totals } from "../../online/src/stats-rooms.js";

const NOW = 1_800_000_000_000;

test("a room can be silent for IDLE_ROOM_TTL + EMPTY_ROOM_TTL at the most (it closes by then, and says so)", () => {
  assert.equal(ROOM_MAX_AGE_MS, (CFG.ONLINE.IDLE_ROOM_TTL + CFG.ONLINE.EMPTY_ROOM_TTL) * 1000);
});

test("entryOf: the current shape, a bare number of the first version, and rubbish", () => {
  assert.deepEqual(entryOf({ n: 3, at: 5 }, NOW), { n: 3, at: 5 });
  assert.deepEqual(entryOf(4, NOW), { n: 4, at: NOW }, "an old entry reads as reporting now");
  for (const bad of [null, undefined, "3", -1, 1.5, { n: -1, at: 1 }, { n: 1 }, { n: "1", at: 1 }, { n: 1, at: NaN }, []]) assert.equal(entryOf(bad, NOW), null, JSON.stringify(bad));
});

test("pruneRooms keeps a room that reported within the limit (the limit itself included) and drops the rest, and the totals add what is left", () => {
  const rooms = { fresh: { n: 5, at: NOW - 1000 }, edge: { n: 2, at: NOW - ROOM_MAX_AGE_MS }, stale: { n: 4, at: NOW - ROOM_MAX_AGE_MS - 1 }, old: 3, junk: "x" };
  const { rooms: kept, pruned } = pruneRooms(rooms, NOW);
  assert.deepEqual(Object.keys(kept).sort(), ["edge", "fresh", "old"]);
  assert.equal(pruned, 2, "the stale one and the junk");
  assert.deepEqual(kept.old, { n: 3, at: NOW }, "a bare number was migrated, as of now");
  assert.deepEqual(totals(kept), { roomsLive: 3, playersLive: 10 });
  assert.deepEqual(totals({}), { roomsLive: 0, playersLive: 0 });
  assert.deepEqual(pruneRooms({}, NOW), { rooms: {}, pruned: 0 });
  assert.deepEqual(pruneRooms({ a: { n: 1, at: 0 } }, NOW, 10), { rooms: {}, pruned: 1 }, "an explicit limit");
});

// SPEC-072 AC 9: Stats writes its table at most every STATS_WRITE_MS and on its alarm (a fake clock plays the Durable Object: "write" writes, "arm" sets the one alarm, the alarm writes what is dirty)
test("a hundred counts make at most two writes, and a quiet table is never written", () => {
  const gate = new WriteGate(CFG.ONLINE.STATS_WRITE_MS);
  let writes = 0, alarms = 0, alarmAt = Infinity;
  const mark = now => {
    const act = gate.mark(now);
    if (act === "write") { writes++; gate.wrote(now); } else if (act === "arm") { alarms++; alarmAt = gate.at; }
  };
  const fire = now => { if (now >= alarmAt) { alarmAt = Infinity; if (gate.dirty) { writes++; gate.wrote(now); } else gate.armed = false; } };
  for (let i = 0; i < 100; i++) { mark(NOW + i * 10); fire(NOW + i * 10); }
  fire(NOW + CFG.ONLINE.STATS_WRITE_MS + 1000);
  assert.deepEqual([writes, alarms], [2, 1], "the first count writes at once, the other ninety-nine wait for one alarm");
  const later = NOW + 2 * CFG.ONLINE.STATS_WRITE_MS + 2000;
  fire(later);
  assert.equal(writes, 2, "nothing is dirty: nothing is written");
  mark(later);
  assert.equal(writes, 3, "a count after a quiet minute writes at once again");
});

// SPEC-072 AC 13: Stats failing (the Free day used up, a spending cap) is no business of a level: a Room's reports and counts are best effort. TEST_DO_THROW=stats makes every call of a Room to the Stats object fail (the Worker's own calls fail by `?_throw=stats` on a request)
test("a failing Stats never touches a level: rooms are made, a level is played to its result, and /metrics says busy", async () => {
  const server = await startServer({ vars: { TEST_DO_THROW: "stats" } });
  try {
    const who = "10.72.0.1", code = await newRoom(server, who);
    const a = await join(server, code, { ip: who }), b = await join(server, code, { ip: who, guest: true });
    a.c.send({ type: "start" });
    await until(a.c, "roomState", m => m.phase === "play");
    a.c.send(JSON.stringify({ type: "_win", hugs: [0, 0], stars: [0, 0] }));
    assert.equal((await a.c.recv("result")).win, true);
    assert.equal((await b.c.recv("result")).win, true);
    assert.equal((await until(a.c, "roomState", m => m.phase === "lobby")).phase, "lobby");
    assert.equal((await fetch(`${server.http}/metrics?_throw=stats`)).status, 503, "the Worker answers busy for the object that fails");
    a.c.close(); b.c.close();
  } finally { await server.stop(); }
});
