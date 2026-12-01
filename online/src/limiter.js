// SPEC-013 AC 8: the per-IP limits. One Limiter Durable Object per salted daily hash of an IP network (worker.js names it); it counts rooms created and join attempts per minute in memory only (an
// evicted Limiter starts those at zero) and, SPEC-072 AC 6, keeps the leases of the rooms the address has in play in its storage (limits.js: a room id → expiry; nothing else).
import { DurableObject } from "cloudflare:workers";
import { CFG } from "../../src/core/config.js";
import { SlidingLimit, dropLease, holdLease } from "./limits.js";

const MINUTE = 60_000;

export class Limiter extends DurableObject {
  rooms = new SlidingLimit(CFG.ONLINE.ROOMS_PER_IP_MIN, MINUTE);
  joins = new SlidingLimit(CFG.ONLINE.JOINS_PER_IP_MIN, MINUTE);
  cap = CFG.ONLINE.ROOMS_OPEN_PER_IP;   // rooms in play per address
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    // TEST_HOOKS only: a test makes more rooms in a minute than CFG allows, to reach the cap of rooms in play (ROOMS_OPEN_PER_IP > ROOMS_PER_IP_MIN); a browser test that makes a room in each of
    // its tests from one address lifts the cap (TEST_ROOMS_OPEN)
    if (env.TEST_HOOKS === "1" && Number(env.TEST_ROOMS_PER_MIN) > 0) this.rooms = new SlidingLimit(Number(env.TEST_ROOMS_PER_MIN), MINUTE);
    if (env.TEST_HOOKS === "1" && Number(env.TEST_ROOMS_OPEN) > 0) this.cap = Number(env.TEST_ROOMS_OPEN);
  }
  /** a join attempt → true when it is within the limit (and counted) */
  join() { return this.joins.hit(); }
  /** POST /rooms → true when the address may make a room (`first` try of the request: within the minute's limit; fewer than ROOMS_OPEN_PER_IP in play) and the room now holds its place */
  async openRoom(room, first) { return (!first || this.rooms.hit()) && (await holdLease(this.ctx.storage, room, this.cap)); }
  /** the room renews its place (it lives: counted whatever the cap says) */
  renewRoom(room) { return holdLease(this.ctx.storage, room, Infinity); }
  /** the room closed, or could not be made: its place is free */
  closeRoom(room) { return dropLease(this.ctx.storage, room); }
}
