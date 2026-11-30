// SPEC-014 AC 7: scripts/load.js (npm run load) — the option parser, the pace under the per-IP limits, and a tiny real run (2 rooms × 2 kids for a few seconds) against the Worker under
// `wrangler dev --local`: every number of the summary is there and sane, the level was played, the server's own counts (GET /metrics) agree.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { CFG } from "../../src/core/config.js";
import { startServer } from "./harness.mjs";

const { loadTest, parseArgs, addresses, paceFor } = createRequire(import.meta.url)("../../scripts/load.js");
let server;
// TEST_MSG_RATE: this file measures the server's throughput, not its message limit (server.test.mjs and fuzz.test.mjs do). A kid sends ~33 messages a second against a limit of 60 in a fixed one-second
// window, so a stall of the test machine (a Room that catches up, a starved runner) that delivers a second of them at once is the likely reason all four sockets of the tiny run were closed on CI (run 46522612529; the failure message now carries the close code)
before(async () => { server = await startServer({ vars: { TEST_CATCHUP: "1", TEST_MSG_RATE: String(CFG.ONLINE.MAX_MSG_RATE * 10) } }); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

test("the options: --url --rooms --players --minutes / --seconds --out --pace-ms --spread-ips; a wrong one is refused", async () => {
  assert.deepEqual(parseArgs(["--url", "wss://x.example/ws", "--rooms", "50", "--players", "5", "--minutes", "5", "--out", "r.json"]), { url: "wss://x.example/ws", rooms: 50, players: 5, seconds: 300, out: "r.json" });
  assert.deepEqual(parseArgs(["--url", "ws://l:1", "--seconds", "20", "--spread-ips", "--pace-ms", "0", "--ping-ms", "500", "--workers", "3"]), { url: "ws://l:1", seconds: 20, spreadIps: true, paceMs: 0, pingMs: 500, workers: 3 });
  assert.throws(() => parseArgs([]), /--url is required/);
  assert.throws(() => parseArgs(["--url", "ws://l", "--bogus"]), /unknown option --bogus/);
  assert.throws(() => parseArgs(["--url", "ws://l", "--rooms", "0"]), /positive/);
  assert.throws(() => parseArgs(["--url", "ws://l", "--players", "6"]), /at most 5/);
  assert.deepEqual(await addresses("wss://h.example/ws"), { base: "wss://h.example", http: "https://h.example" });
  assert.deepEqual(await addresses("ws://127.0.0.1:8787/"), { base: "ws://127.0.0.1:8787", http: "http://127.0.0.1:8787" });
});

test("the pace keeps one machine under the per-IP limits of a real server: 5 kids a room = 16.5 s a room (20 joins a minute); fake addresses need none", () => {
  const o = CFG.ONLINE;
  assert.equal(paceFor(5, o, false), 16_500);
  assert.equal(paceFor(2, o, false), 13_200, "the room limit (5 a minute) rules with few kids");
  assert.equal(paceFor(5, o, true), 0);
  // in any 60 s window the pace admits no more rooms and joins than the limits
  for (const players of [1, 2, 3, 4, 5]) {
    const pace = paceFor(players, o, false), rooms = Math.ceil(60_000 / pace);
    assert.ok(rooms <= o.ROOMS_PER_IP_MIN && rooms * players <= o.JOINS_PER_IP_MIN + players - 1, `${players} kids: ${rooms} rooms a minute`);
  }
});

test("a tiny run: 2 rooms × 2 kids for 6 s — both rooms are made and played, snapshots flow at about SNAP_HZ, gaps and pings are measured, the server's counts agree", async () => {
  const lines = [];
  const s = await loadTest({ url: server.ws, rooms: 2, players: 2, seconds: 6, spreadIps: true, pingMs: 400, log: m => lines.push(m) });
  assert.deepEqual([s.rooms.made, s.kids.joined, s.joinFailures, s.errorCount], [2, 4, 0, 0], `${JSON.stringify(s.errors)} ${server.logs().split("\n").filter(l => /msg_rate_close/.test(l)).length} rate closes in the server log`);
  assert.deepEqual(s.errors, []);
  assert.match(s.startedAt, /^\d{4}-\d\d-\d\dT/);
  assert.ok(Date.parse(s.endedAt) - Date.parse(s.startedAt) >= 5500, "the play window is the one measured");
  assert.ok(s.snapshots.perSecondPerKid > CFG.ONLINE.SNAP_HZ * 0.6 && s.snapshots.perSecondPerKid < CFG.ONLINE.SNAP_HZ * 1.4, `${s.snapshots.perSecondPerKid} snapshots a second`);
  assert.ok(Math.abs(s.snapshots.gapMs.nominal - 1000 / CFG.ONLINE.SNAP_HZ) < 0.1, "the nominal gap (rounded to a tenth)");
  assert.equal(s.stepRate.nominalPerSecond, 60);
  assert.ok(s.stepRate.kidsMeasured >= 3 && s.stepRate.p50 > 30 && s.stepRate.p50 < 90, `the Room's step rate ${JSON.stringify(s.stepRate)} (a Room that keeps up plays 60 ticks a second)`);
  assert.equal(s.generator.clientLimited, false, JSON.stringify(s.generator));
  assert.equal(s.processes, 1);
  for (const k of ["p50", "p95", "p99", "max"]) assert.ok(Number.isFinite(s.snapshots.gapMs[k]) && s.snapshots.gapMs[k] > 10 && s.snapshots.gapMs[k] < 2000, `gap ${k} ${s.snapshots.gapMs[k]}`);
  assert.ok(s.snapshots.gapMs.p50 <= s.snapshots.gapMs.p95 && s.snapshots.gapMs.p95 <= s.snapshots.gapMs.max);
  assert.ok(s.snapshots.missed >= 0 && s.snapshots.missedPercent >= 0 && s.snapshots.missedPercent < 50);
  assert.ok(s.pingMs.count >= 4 && s.pingMs.p95 >= s.pingMs.p50, JSON.stringify(s.pingMs));
  assert.ok(s.traffic.sentPerSecondPerKid > 20 && s.traffic.sentPerSecondPerKid < CFG.ONLINE.MAX_MSG_RATE, `${s.traffic.sentPerSecondPerKid} messages a second per kid`);
  assert.equal(s.billedRequestsEstimate, Math.round(s.traffic.incomingMessages / 20) + 4, "20 incoming messages = 1 request, plus the connections");
  assert.equal(s.connectionsLostDuringPlay, 0);
  // the server saw what we did (a test server's /metrics is open)
  assert.ok(s.serverMetrics, "GET /metrics answered");
  assert.equal(s.serverMetrics.delta.roomsCreatedToday, 2);
  assert.ok(s.serverMetrics.peak.roomsLive >= 2 && s.serverMetrics.peak.playersLive >= 4, JSON.stringify(s.serverMetrics.peak));
  assert.ok(lines.some(l => /filled 2\/2 rooms/.test(l)) && lines.some(l => /playing/.test(l)), "progress lines");
  assert.ok(!JSON.stringify(s).match(/[A-HJ-NP-Z2-9]{5}\b.*ownerKey/), "no owner key in the summary");
});

test("rooms that cannot be made are failures, not a crash: nothing listens at the address", async () => {
  const s = await loadTest({ url: "ws://127.0.0.1:1", rooms: 2, players: 2, seconds: 1, spreadIps: true });
  assert.deepEqual([s.rooms.made, s.kids.joined, s.joinFailures], [0, 0, 2]);
  assert.equal(s.serverMetrics.delta, null, "no /metrics there");
});

test("--workers: 3 rooms over 2 processes — each fills its share, both start the level together, the raw measurements are merged into one summary", async () => {
  const lines = [];
  const s = await loadTest({ url: server.ws, rooms: 3, players: 2, seconds: 5, spreadIps: true, pingMs: 400, workers: 2, log: m => lines.push(m) });
  assert.deepEqual([s.processes, s.rooms.made, s.kids.joined, s.joinFailures, s.errorCount], [2, 3, 6, 0, 0], JSON.stringify(s.errors));
  assert.ok(s.snapshots.perSecondPerKid > CFG.ONLINE.SNAP_HZ * 0.6 && s.snapshots.perSecondPerKid < CFG.ONLINE.SNAP_HZ * 1.4, `${s.snapshots.perSecondPerKid} snapshots a second`);
  assert.ok(s.stepRate.kidsMeasured >= 4 && s.stepRate.p50 > 30, JSON.stringify(s.stepRate));
  assert.ok(s.pingMs.count >= 6);
  assert.equal(s.serverMetrics.delta.roomsCreatedToday, 3);
  assert.ok(lines.some(l => l.startsWith("[1/2] filled")) && lines.some(l => l.startsWith("[2/2] filled")), "each process reports");
});
