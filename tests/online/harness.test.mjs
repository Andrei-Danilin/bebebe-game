// SPEC-062 (CI fix): the harness moves on from a taken port. `freePort()` closes its probe before wrangler binds, and node --test runs the files of tests/online in parallel, so two servers could
// land on one port ("Address already in use" → the whole file red). startServer now chooses ports per attempt and tries again on fresh ones (3 tries); here the first attempt's port is held on purpose.
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:net";
import { startServer } from "./harness.mjs";

// a port held by a server that accepts and never answers (what a stranger on the port looks like to the harness's /health probe)
const hold = () => new Promise((resolve, reject) => {
  const conns = new Set(), s = createServer(c => { conns.add(c); c.on("error", () => {}); });
  s.once("error", reject);
  s.listen(0, "127.0.0.1", () => resolve({ s, conns, port: s.address().port }));
});
const release = h => new Promise(resolve => { for (const c of h.conns) c.destroy(); h.s.close(() => resolve()); });

test("a start whose port is taken moves on to other ports and ends with a healthy server on a different one (and says so)", async () => {
  const busy = await hold(), other = await hold();
  let server;
  const lines = [], log = console.log;
  console.log = (...a) => { lines.push(a.join(" ")); log(...a); };
  try {
    server = await startServer({ ports: [busy.port, other.port] });
    assert.ok(lines.some(l => l.includes("was taken before wrangler could bind it") && l.includes(String(busy.port))), "the retry is logged: " + JSON.stringify(lines));
    assert.notEqual(new URL(server.http).port, String(busy.port), "it moved to another port");
    assert.equal((await fetch(`${server.http}/health`)).ok, true, "and that server answers");
    assert.match(server.logs(), /Address already in use/, "(the first attempt's output is kept in the logs)");
    // a restart keeps its port: the same URL answers again
    const url = server.http;
    await server.restart();
    assert.equal((await fetch(`${url}/health`)).ok, true, "the server answers on the same URL after the restart");
  } finally {
    console.log = log;
    if (server) await server.stop();
    await release(busy); await release(other);
  }
});
