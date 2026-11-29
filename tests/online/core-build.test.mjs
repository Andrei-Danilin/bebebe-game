// SPEC-013 review fix H2: the client and the Room must run the same core (both build the level from world + n). npm run precache writes src/core/build.js — CORE_BUILD, the hash of
// src/core/** (itself excluded) and src/i18n.js; the client sends it in its hello; the Room answers updateRequired to any other. Here: the constant is fresh (a stale one fails), it
// moves with any core file, and the real Worker refuses a hello with another core or none.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { CORE_BUILD } from "../../src/core/build.js";
import { HELLO, connect, join, newRoom, startServer } from "./harness.mjs";

const precache = createRequire(import.meta.url)("../../scripts/precache.js");
let server;
before(async () => { server = await startServer(); }, { timeout: 120_000 });
after(async () => { await server?.stop(); });

test("CORE_BUILD is the hash of src/core/** and src/i18n.js now: a stale constant fails (rerun npm run precache)", () => {
  assert.equal(CORE_BUILD, precache.coreBuild(), "src/core/build.js is stale: run npm run precache");
  assert.equal(precache.run({ check: true }).stale.includes("build.js"), false);
  const files = precache.coreFiles();
  assert.ok(files.some(f => f.url === "./src/i18n.js") && files.some(f => f.url === "./src/core/game.js"));
  assert.equal(files.some(f => f.url === "./src/core/build.js"), false, "its own file is not part of its hash");
  assert.equal(files.some(f => f.url === "./src/core/deploy.js"), false, "SPEC-014: the deployment settings (origins, server addresses, the protocol table) are not part of it: moving the site refuses nobody");
});

test("the fingerprint moves with any core file or the texts, and with nothing else", () => {
  const files = precache.coreFiles(), base = precache.coreHashOf(files);
  assert.match(base, /^[0-9a-f]{10}$/);
  for (const i of [0, Math.floor(files.length / 2), files.length - 1]) {
    const changed = files.map((f, k) => (k === i ? { ...f, hash: "ffffffffff" } : f));
    assert.notEqual(precache.coreHashOf(changed), base, files[i].url);
  }
  assert.equal(precache.coreHashOf(files.map(f => ({ ...f }))), base, "the same files: the same hash");
});

test("the Room refuses a client whose core is not its own, or who sends none: updateRequired, then closed; the right one is welcome", async () => {
  const who = "10.12.0.1", code = await newRoom(server, who);
  for (const core of ["0123456789", undefined]) {
    const c = connect(server, code, { ip: who });
    await c.opened;
    c.send({ ...HELLO, ...(core ? { core } : { core: undefined }) });
    assert.deepEqual(await c.recv("updateRequired"), { type: "updateRequired", protocol: 1 }, String(core));
    assert.equal((await c.closed).code, 1008);
  }
  assert.match(server.logs(), /"ev":"core_mismatch"/);
  const a = await join(server, code, { ip: who });
  assert.equal(a.welcome.slot, 0, "the refused ones took no slot");
  a.c.close();
});
