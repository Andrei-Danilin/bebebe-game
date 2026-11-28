// SPEC-013 AC 17: scripts/fake-clients.js (the load generator SPEC-014 uses) — a light run, 1 room × 2 clients for a few seconds against the harness Worker: the level starts, snapshots
// flow at about SNAP_HZ to both, pings come back, nothing errors. And the CLI's option parser.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { CFG } from "../../src/core/config.js";
import { startServer } from "./harness.mjs";

const { run, args, DEFAULTS } = createRequire(import.meta.url)("../../scripts/fake-clients.js");
let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

test("the CLI: --rooms --clients --seconds --url --spread-ips; an unknown flag is refused", () => {
  assert.deepEqual(args(["--rooms", "3", "--clients", "4", "--seconds", "20", "--url", "ws://x:1", "--spread-ips"]), { rooms: 3, clients: 4, seconds: 20, url: "ws://x:1", spreadIps: true });
  assert.deepEqual(args([]), {});
  assert.throws(() => args(["--bogus"]), /unknown option/);
  assert.deepEqual([DEFAULTS.rooms, DEFAULTS.clients, DEFAULTS.url], [1, 2, "ws://localhost:8787"]);
});

test("1 room × 2 clients for 4 seconds: both play, snapshots at about SNAP_HZ within MAX_MSG, pings answered, no errors", async () => {
  const r = await run({ rooms: 1, clients: 2, seconds: 4, url: server.ws, spreadIps: true });
  assert.deepEqual(r.errors, []);
  assert.deepEqual([r.rooms, r.clients], [1, 2]);
  assert.ok(r.snapshotsPerSecondPerClient > CFG.ONLINE.SNAP_HZ * 0.6 && r.snapshotsPerSecondPerClient < CFG.ONLINE.SNAP_HZ * 1.4, `${r.snapshotsPerSecondPerClient} snapshots per second`);
  assert.ok(r.snapshotBytes.max > 200 && r.snapshotBytes.max < CFG.ONLINE.MAX_MSG, `snapshots up to ${r.snapshotBytes.max} B`);
  assert.ok(r.rttMs.count >= 4 && r.rttMs.p50 !== null && r.rttMs.p95 >= r.rttMs.p50, `ping ${JSON.stringify(r.rttMs)}`);
  assert.ok(r.sentPerSecondPerClient > 20 && r.sentPerSecondPerClient < CFG.ONLINE.MAX_MSG_RATE, `${r.sentPerSecondPerClient} messages sent per second per client (under the limit of ${CFG.ONLINE.MAX_MSG_RATE})`);
  assert.ok(r.receivedPerSecondPerClient > 15);
  assert.match(server.logs(), /"ev":"level_start"/);
});

test("a room that cannot be made is an error, not a crash", async () => {
  const r = await run({ rooms: 1, clients: 1, seconds: 1, url: "ws://127.0.0.1:1" });
  assert.equal(r.rooms, 0);
  assert.equal(r.errors.length, 1);
  assert.match(r.errors[0], /room 0/);
});
