// SPEC-013 AC 8: the per-IP limits. One Limiter Durable Object per salted daily hash of an IP network (worker.js names it); it counts rooms created and join attempts per minute in memory and, SPEC-113 AC 7,
// writes the minute down (limits.js WindowLog: every WINDOW_SAVE_EVERY counted hits, numbers of milliseconds, nothing else) so an eviction does not give the address a fresh minute; SPEC-072
// it keeps the leases of the rooms the address has in play in its storage (limits.js: a room id → expiry). Its alarm falls when the last lease or the last written-down hit has run out: it forgets
// what ran out and, when nothing is left, deletes the object's rows.
import { DurableObject } from "cloudflare:workers";
import { CFG } from "../../src/core/config.js";
import { MINUTE, SlidingLimit, WindowLog, armLeases, dropLease, holdLease, leaseAlarm, loadWindows, testNum } from "./limits.js";

export class Limiter extends DurableObject {
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    // TEST_HOOKS only: a test makes more rooms in a minute than CFG allows, to reach the cap of rooms in play (ROOMS_OPEN_PER_IP > ROOMS_PER_IP_MIN); a browser test that makes a room in each of
    // its tests from one address lifts the cap (TEST_ROOMS_OPEN)
    this.rooms = new SlidingLimit(testNum(env, "TEST_ROOMS_PER_MIN", CFG.ONLINE.ROOMS_PER_IP_MIN), MINUTE);
    this.joins = new SlidingLimit(CFG.ONLINE.JOINS_PER_IP_MIN, MINUTE);
    this.cap = testNum(env, "TEST_ROOMS_OPEN", CFG.ONLINE.ROOMS_OPEN_PER_IP);   // rooms in play per address
    this.log = new WindowLog(ctx.storage, this.rooms, this.joins, CFG.ONLINE.WINDOW_SAVE_EVERY);
    ctx.blockConcurrencyWhile(() => loadWindows(ctx.storage, this.rooms, this.joins));   // SPEC-113 AC 7: a woken Limiter reads back the minute it had written down
  }
  /** a join attempt → true when it is within the limit (and counted) */
  async join() {
    const ok = this.joins.hit();
    if (ok) await this.log.checkpoint();
    return ok;
  }
  /** POST /rooms → "new" / "renewed" when the address may make a room (`first` try of the request: within the minute's limit; fewer than ROOMS_OPEN_PER_IP in play) and the room now holds its place, false otherwise
   *  (a try the cap refuses writes nothing: its hit waits in memory for the next checkpoint) */
  async openRoom(room, first) {
    const counted = !first || this.rooms.hit();
    const held = counted && (await holdLease(this.ctx.storage, room, this.cap));
    if (held && !(first && (await this.log.checkpoint()))) await armLeases(this.ctx.storage);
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
