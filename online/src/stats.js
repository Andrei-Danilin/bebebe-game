// SPEC-014 AC 6: the Stats Durable Object — one for the whole service (worker.js names it "global"). Counts only: how many rooms and kids are live now, and today's (UTC) number of rooms
// created, slow steps, protocol errors, refused joins, and (SPEC-060) the clients turned away for their version (compatOld: the client must update; compatNew: the server is older) and the kids who
// left a level because their own build of it was not the Room's (levelMismatches). No code, no name, no token, no address: a room is known by the id of its Durable Object (a hash, not its code) and is
// only a number of kids. The Rooms report themselves (Room.report: on create, on every lobby change, on close) and batch their counters; the Worker adds the refused joins it sees.
// GET /metrics (worker.js) reads snapshot(). SPEC-072 AC 9: written to storage at most every STATS_WRITE_MS (and on its alarm), not on every call: the counters are batched by their senders already,
// and a restart of Stats loses at most the counts of the last STATS_WRITE_MS (a minute).
import { DurableObject } from "cloudflare:workers";
import { CFG } from "../../src/core/config.js";
import { WriteGate, dayKey } from "./limits.js";
import { entryOf, pruneRooms, totals } from "./stats-rooms.js";

export const COUNTERS = Object.freeze(["roomsCreated", "slowSteps", "protocolErrors", "rejectedJoins", "compatOld", "compatNew", "levelMismatches"]);
const emptyDay = day => ({ day, roomsCreated: 0, slowSteps: 0, protocolErrors: 0, rejectedJoins: 0, compatOld: 0, compatNew: 0, levelMismatches: 0 });

export class Stats extends DurableObject {
  /** @param {DurableObjectState} ctx @param {any} env */
  constructor(ctx, env) {
    super(ctx, env);
    this.rooms = {};                  // room id (a hash) → { n: kids connected now, at: when it last reported } (stats-rooms.js)
    this.today = emptyDay(dayKey());
    this.gate = new WriteGate(CFG.ONLINE.STATS_WRITE_MS);
    ctx.blockConcurrencyWhile(async () => {
      const stored = (await ctx.storage.get("rooms")) ?? {};
      this.rooms = pruneRooms(stored, Date.now()).rooms;   // (an older table of bare numbers is read as reporting now)
      this.today = (await ctx.storage.get("today")) ?? this.today;
    });
  }
  roll(now) { const day = dayKey(now); if (this.today.day !== day) this.today = emptyDay(day); }
  async write(now) { this.gate.wrote(now); await this.ctx.storage.put({ rooms: this.rooms, today: this.today }); }
  // the table changed: written now, or (written less than STATS_WRITE_MS ago) by the one alarm that is set for the end of the window
  async changed(now = Date.now()) {
    const act = this.gate.mark(now);
    if (act === "write") await this.write(now);
    else if (act === "arm") await this.ctx.storage.setAlarm(this.gate.at);
  }
  async alarm() { if (this.gate.dirty) await this.write(Date.now()); else this.gate.armed = false; }
  /** a Room says how many kids are connected (it is live) */
  async report(id, players, now = Date.now()) {
    this.roll(now);
    if (!Number.isInteger(players) || players < 0) return;
    this.rooms[String(id)] = entryOf(players, now);
    await this.changed(now);
  }
  /** a Room closed */
  async closed(id) { delete this.rooms[String(id)]; await this.changed(); }
  /** counters to add: { roomsCreated, slowSteps, protocolErrors, rejectedJoins, compatOld, compatNew, levelMismatches } (whole numbers; unknown names are ignored) */
  async count(add, now = Date.now()) {
    this.roll(now);
    for (const k of COUNTERS) { const n = add?.[k]; if (Number.isInteger(n) && n > 0) this.today[k] = (this.today[k] ?? 0) + n; }   // (a day stored before a counter existed has none)
    await this.changed(now);
  }
  /** what GET /metrics returns */
  async snapshot(now = Date.now()) {
    this.roll(now);
    const { rooms, pruned } = pruneRooms(this.rooms, now);   // a room that has not reported for longer than a room can live is gone (it died without saying so)
    if (pruned) { this.rooms = rooms; await this.changed(now); }
    return { ...totals(this.rooms), roomsCreatedToday: this.today.roomsCreated, slowSteps: this.today.slowSteps,
      protocolErrors: this.today.protocolErrors, rejectedJoins: this.today.rejectedJoins,
      compatOld: this.today.compatOld ?? 0, compatNew: this.today.compatNew ?? 0, levelMismatches: this.today.levelMismatches ?? 0 };
  }
}
