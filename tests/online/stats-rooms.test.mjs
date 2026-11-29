// SPEC-014 (review fix): the room table of the Stats object (online/src/stats-rooms.js) — { n, at } per room, a room that has not reported for longer than a room can live is dropped when the
// numbers are read, an older table of bare numbers still loads. Pure; the Durable Object itself is exercised by tests/online/ops.test.mjs (/metrics).
import test from "node:test";
import assert from "node:assert/strict";
import { CFG } from "../../src/core/config.js";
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
