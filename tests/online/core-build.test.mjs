// SPEC-013 review fix H2: npm run precache writes src/core/build.js — CORE_BUILD, the hash of src/core/** (itself excluded) and src/i18n.js; the client sends it in its hello. Since SPEC-060 the Room
// does not compare it any more (COMPAT.version decides: tests/online/compat.test.mjs); the release train and /health still use it. Here: the constant is fresh (a stale one fails), it moves with
// any core file, and the real Worker does not refuse a hello for it.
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

test("SPEC-060 AC 3: the Room no longer compares CORE_BUILD — a client of another core (or none) is welcome when its compat version is the Room's; one with no compat is refused", async () => {
  const who = "10.12.0.1", code = await newRoom(server, who);
  const a = await join(server, code, { ip: who, hello: { core: "0123456789" } });
  assert.equal(a.welcome.slot, 0, "another core: welcome (the core hash is for logs and the release train, not for the Room)");
  const b = await join(server, code, { ip: who, hello: { core: undefined }, guest: true });
  assert.equal(b.welcome.slot, 1, "no core at all: welcome too");
  const c = connect(server, code, { ip: who });
  await c.opened;
  c.send({ ...HELLO, compat: undefined });
  assert.deepEqual(await c.recv("updateRequired"), { type: "updateRequired", protocol: 1 }, "no compat (an old client)");
  assert.equal((await c.closed).code, 1008);
  assert.doesNotMatch(server.logs(), /"ev":"core_mismatch"/);
  a.c.close(); b.c.close();
});
