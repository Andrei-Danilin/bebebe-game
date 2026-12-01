// SPEC-013 AC 8: the per-IP limits. One Limiter Durable Object per salted daily hash of an IP network (worker.js names it); it counts rooms created and join attempts per minute in memory only (an
// evicted Limiter starts those at zero) and, SPEC-072 AC 6, keeps the leases of the rooms the address has in play in its storage (limits.js: a room id → expiry; nothing else). Its alarm falls at the
// latest lease's expiry: it forgets the leases that ran out and, when none is left, deletes the object's rows.
import { DurableObject } from "cloudflare:workers";
import { CFG } from "../../src/core/config.js";
import { SlidingLimit, armLeases, dropLease, holdLease, leaseAlarm, testNum } from "./limits.js";

const MINUTE = 60_000;

export class Limiter extends DurableObject {
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    // TEST_HOOKS only: a test makes more rooms in a minute than CFG allows, to reach the cap of rooms in play (ROOMS_OPEN_PER_IP > ROOMS_PER_IP_MIN); a browser test that makes a room in each of
    // its tests from one address lifts the cap (TEST_ROOMS_OPEN)
    this.rooms = new SlidingLimit(testNum(env, "TEST_ROOMS_PER_MIN", CFG.ONLINE.ROOMS_PER_IP_MIN), MINUTE);
    this.joins = new SlidingLimit(CFG.ONLINE.JOINS_PER_IP_MIN, MINUTE);
    this.cap = testNum(env, "TEST_ROOMS_OPEN", CFG.ONLINE.ROOMS_OPEN_PER_IP);   // rooms in play per address
  }
  /** a join attempt → true when it is within the limit (and counted) */
  join() { return this.joins.hit(); }
  /** POST /rooms → "new" / "renewed" when the address may make a room (`first` try of the request: within the minute's limit; fewer than ROOMS_OPEN_PER_IP in play) and the room now holds its place, false otherwise */
  async openRoom(room, first) {
    const held = (!first || this.rooms.hit()) && (await holdLease(this.ctx.storage, room, this.cap));
    if (held) await armLeases(this.ctx.storage);
    return held;
  }
  /** the room renews its place (it lives: counted whatever the cap says) */
  async renewRoom(room) {
    await holdLease(this.ctx.storage, room, Infinity);
    await armLeases(this.ctx.storage);
  }
  /** the room closed, or could not be made: its place is free */
  async closeRoom(room) {
    await dropLease(this.ctx.storage, room);
    await armLeases(this.ctx.storage);
  }
  alarm() { return leaseAlarm(this.ctx.storage); }
}
