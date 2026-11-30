// SPEC-059 AC 2 / 3: the one helper that builds an online server's URLs (serverUrls of src/core/deploy.js, which src/client/online/net.js uses for the room POST and the socket)
// and the one form of CFG.ONLINE.SERVERS: the server base without a path. The live site once called /ws/rooms (404) because the two addresses ended in /ws and the client added its own paths.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CFG, serverUrls } from "../../src/core/index.js";

const SERVERS = Object.entries(CFG.ONLINE.SERVERS);

test("AC 3: every entry of CFG.ONLINE.SERVERS is a base without a path (no /ws, no trailing slash)", () => {
  assert.deepEqual(SERVERS.map(([k]) => k).sort(), ["local", "prod", "staging"]);
  for (const [name, base] of SERVERS) {
    assert.match(base, /^wss?:\/\/[^/]+$/, `${name}: scheme and host, nothing after them`);
    assert.ok(!/\/ws\/?$/.test(base), `${name} does not end in /ws`);
  }
});

test("AC 3: for every server the rooms URL ends in /rooms with no /ws/ before it, and the socket URL has exactly one /ws", () => {
  for (const [name, base] of SERVERS) {
    const u = serverUrls(base);
    assert.match(u.rooms, /^https?:\/\/[^/]+\/rooms$/, `${name}: ${u.rooms}`);
    assert.ok(!u.rooms.includes("/ws/"), `${name}: ${u.rooms} has /ws/`);
    assert.match(u.ws, /^wss?:\/\/[^/]+\/ws\?room=$/, `${name}: ${u.ws}`);
    assert.equal(u.ws.split("/ws").length - 1, 1, `${name}: exactly one /ws in ${u.ws}`);
    assert.equal(new URL(u.rooms).host, new URL(u.ws.replace(/^ws/, "http")).host, `${name}: both on one host`);
    assert.equal(u.rooms.startsWith("https") === base.startsWith("wss"), true, `${name}: https for wss, http for ws`);
  }
  assert.equal(serverUrls(CFG.ONLINE.SERVERS.prod).rooms, "https://bebebe-online.bebebe-atrapar.workers.dev/rooms");
  assert.equal(serverUrls(CFG.ONLINE.SERVERS.staging).ws, "wss://bebebe-online-staging.bebebe-atrapar.workers.dev/ws?room=");
  assert.equal(serverUrls(CFG.ONLINE.SERVERS.local).rooms, "http://localhost:8787/rooms");
});

test("AC 2: a base that ends in / or /ws gives the same URLs (a wrong address fails safe instead of 404), an http base too", () => {
  const want = serverUrls("wss://host.example");
  for (const b of ["wss://host.example/", "wss://host.example/ws", "wss://host.example/ws/", "wss://host.example//", " wss://host.example/ws "]) assert.deepEqual(serverUrls(b), want, JSON.stringify(b));
  assert.deepEqual(serverUrls("https://host.example"), want);
  assert.deepEqual(serverUrls("ws://127.0.0.1:59999/ws"), { base: "ws://127.0.0.1:59999", rooms: "http://127.0.0.1:59999/rooms", health: "http://127.0.0.1:59999/health", ws: "ws://127.0.0.1:59999/ws?room=" });
  assert.deepEqual(serverUrls(""), { base: "", rooms: "", health: "", ws: "" }, "no server: no URLs");
  assert.equal(serverUrls("wss://host.example/ws").health, "https://host.example/health", "SPEC-060: GET /health, the early version check");
});

test("AC 2: net.js builds its URLs only through serverUrls (the two paths cannot drift)", () => {
  const net = readFileSync(new URL("../../src/client/online/net.js", import.meta.url), "utf8");
  assert.match(net, /export \{ serverUrls \}|export \{[^}]*serverUrls[^}]*\}/, "net.js exports the helper");
  assert.ok(!/\$\{srv\.(?:url|http)\}\//.test(net), "no URL is built from srv.url / srv.http by hand");
  assert.ok(!/["'`]\/ws\?room=/.test(net.replace(/\/\/.*$/gm, "")) && !/\/rooms[`"']/.test(net.replace(/\/\/.*$/gm, "")), "the path literals live in deploy.js only");
});

test("SPEC-059 AC 4: the live smoke makes a room by default and its command line cannot skip the step (only a test passes room: false)", () => {
  const smoke = readFileSync(new URL("../../scripts/live-smoke.js", import.meta.url), "utf8");
  assert.match(smoke, /async function smokeSite\(\{[^}]*\broom = true\b/, "the room step is on by default");
  const cli = smoke.slice(smoke.indexOf("require.main === module"));
  assert.ok(!/\broom\b/.test(cli.replace(/\/\/.*$/gm, "")), "the command line (the release train's live-smoke job) has no way to turn the room step off");
  const workflow = readFileSync(new URL("../../.github/workflows/release.yml", import.meta.url), "utf8");
  assert.ok(!/live-smoke\.js[^\n]*--no-room|live-smoke\.js[^\n]*room/.test(workflow), "release.yml runs the live smoke whole");
});
