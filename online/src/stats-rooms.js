// SPEC-014 (review fix): the room table of the Stats object, as pure functions (Node tests import them; stats.js needs the Workers runtime). Each live room is { n: kids connected, at: when it last
// reported }. A Room reports on every change of its kids and says `closed` when it closes; a Room that died without saying so (a bug, a deleted object) must not count as live for ever, so an
// entry that has not reported for longer than a room can live — IDLE_ROOM_TTL + EMPTY_ROOM_TTL — is dropped when the numbers are read.
import { CFG } from "../../src/core/config.js";

/** the longest a live room can go without reporting: it closes at the latest IDLE_ROOM_TTL after the last action, EMPTY_ROOM_TTL after the last kid left */
export const ROOM_MAX_AGE_MS = (CFG.ONLINE.IDLE_ROOM_TTL + CFG.ONLINE.EMPTY_ROOM_TTL) * 1000;

/** a stored entry in the current shape: a bare number (the first version of the table) becomes { n, at: now } */
export const entryOf = (v, now) => (typeof v === "number" && Number.isInteger(v) && v >= 0 ? { n: v, at: now } : v && Number.isInteger(v.n) && v.n >= 0 && Number.isFinite(v.at) ? { n: v.n, at: v.at } : null);

/** → { rooms: the table without the stale entries, pruned: how many went } */
export function pruneRooms(rooms, now, maxAgeMs = ROOM_MAX_AGE_MS) {
  const kept = {};
  let pruned = 0;
  for (const [id, v] of Object.entries(rooms)) {
    const e = entryOf(v, now);
    if (e && now - e.at <= maxAgeMs) kept[id] = e; else pruned++;
  }
  return { rooms: kept, pruned };
}

/** → { roomsLive, playersLive } */
export function totals(rooms) {
  const live = Object.values(rooms);
  return { roomsLive: live.length, playersLive: live.reduce((a, e) => a + e.n, 0) };
}
