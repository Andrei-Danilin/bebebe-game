// SPEC-014 AC 6: the Stats Durable Object — one for the whole service (worker.js names it "global"). Counts only: how many rooms and kids are live now, and today's (UTC) number of rooms
// created, slow steps, protocol errors and refused joins. No code, no name, no token, no address: a room is known by the id of its Durable Object (a hash, not its code) and is
// only a number of kids. The Rooms report themselves (Room.report: on create, on every lobby change, on close) and batch their counters; the Worker adds the refused joins it sees.
// GET /metrics (worker.js) reads snapshot(). Written to storage on every call, so a restart of Stats loses nothing.
import { DurableObject } from "cloudflare:workers";
import { dayKey } from "./limits.js";
import { entryOf, pruneRooms, totals } from "./stats-rooms.js";

export const COUNTERS = Object.freeze(["roomsCreated", "slowSteps", "protocolErrors", "rejectedJoins"]);
const emptyDay = day => ({ day, roomsCreated: 0, slowSteps: 0, protocolErrors: 0, rejectedJoins: 0 });

export class Stats extends DurableObject {
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    this.rooms = {};                  // room id (a hash) → { n: kids connected now, at: when it last reported } (stats-rooms.js)
    this.today = emptyDay(dayKey());
    ctx.blockConcurrencyWhile(async () => {
      const stored = (await ctx.storage.get("rooms")) ?? {};
      this.rooms = pruneRooms(stored, Date.now()).rooms;   // (an older table of bare numbers is read as reporting now)
      this.today = (await ctx.storage.get("today")) ?? this.today;
    });
  }
  roll(now) { const day = dayKey(now); if (this.today.day !== day) this.today = emptyDay(day); }
  async write() { await this.ctx.storage.put({ rooms: this.rooms, today: this.today }); }
  /** a Room says how many kids are connected (it is live) */
  async report(id, players, now = Date.now()) {
    this.roll(now);
    if (!Number.isInteger(players) || players < 0) return;
    this.rooms[String(id)] = entryOf(players, now);
    await this.write();
  }
  /** a Room closed */
  async closed(id) { delete this.rooms[String(id)]; await this.write(); }
  /** counters to add: { roomsCreated, slowSteps, protocolErrors, rejectedJoins } (whole numbers; unknown names are ignored) */
  async count(add, now = Date.now()) {
    this.roll(now);
    for (const k of COUNTERS) { const n = add?.[k]; if (Number.isInteger(n) && n > 0) this.today[k] += n; }
    await this.write();
  }
  /** what GET /metrics returns */
  async snapshot(now = Date.now()) {
    this.roll(now);
    const { rooms, pruned } = pruneRooms(this.rooms, now);   // a room that has not reported for longer than a room can live is gone (it died without saying so)
    if (pruned) { this.rooms = rooms; await this.write(); }
    return { ...totals(this.rooms), roomsCreatedToday: this.today.roomsCreated, slowSteps: this.today.slowSteps,
      protocolErrors: this.today.protocolErrors, rejectedJoins: this.today.rejectedJoins };
  }
}
