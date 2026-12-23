// SPEC-013 review fixes M8 and M10: the test hooks are dead without TEST_HOOKS (a deployed Worker must not honour ?_ip=, ?_codes=, _win, _calm, _star or the TEST_* timings), wrangler.toml never
// declares a TEST_ var, and a missing IP_SALT outside dev answers 500 (a deployment mistake must not limit by a public salt).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CFG } from "../../src/core/config.js";
import { testNum } from "../../online/src/limits.js";
import path from "node:path";
import { ONLINE, connect, join, post, sleep, startServer } from "./harness.mjs";

test("wrangler.toml declares no TEST_ var and no DEV: the hooks and the dev mode exist only where a test or `npm run online:dev` passes them", () => {
  const toml = readFileSync(path.join(ONLINE, "wrangler.toml"), "utf8");
  assert.doesNotMatch(toml.replace(/^\s*#.*$/gm, ""), /TEST_|\bDEV\b|IP_SALT/);
  assert.match(readFileSync(path.join(ONLINE, "package.json"), "utf8"), /"dev": "wrangler dev --local --port 8787 --var DEV:1"/);
});

test("without TEST_HOOKS: _win, _calm, _star, _rewind, _failSettle, _storageFail, _stall and _resume are unknown types, ?_ip does not split the limiter, ?_codes picks nothing, ?_throw and TEST_DO_THROW fail no Durable Object, the TEST_ timings are ignored", async () => {
  const server = await startServer({ vars: { TEST_HOOKS: "0", IP_SALT: "a-real-secret", TEST_REJOIN_TIME: "1", TEST_SPEED: "50", TEST_PLAY_IDLE_TTL: "1", TEST_PLAY_MAX: "1", TEST_DO_THROW: "limiter,room,stats", TEST_ROOMS_PER_MIN: "1000", TEST_ROOMS_OPEN: "1000" } });
  try {
    // ?_ip is ignored: six rooms from "different" fake addresses are one address and the sixth is over the limit (5 a minute)
    const codes = [], keys = [];
    for (let i = 0; i < 6; i++) {
      const r = await post(server, "/rooms", { ip: `10.20.0.${i}`, body: { entitlement: "full" }, query: i === 0 ? "_codes=AAAAA" : "_throw=limiter,room,stats" });   // (?_throw would make every Durable Object call fail on a test server)
      if (i < 5) { assert.equal(r.status, 200, `room ${i}`); const b = await r.json(); codes.push(b.code); keys.push(b.ownerKey); }
      else assert.equal(r.status, 429, "the sixth: the fake addresses did not split the limiter");
    }
    assert.notEqual(codes[0], "AAAAA", "?_codes picked nothing");
    // the hook messages are not hooks
    const a = await join(server, codes[1], { hello: { ownerKey: keys[1] } });
    a.c.send({ type: "start" });
    await a.c.recv("roomState");
    for (const m of ['{"type":"_win","hugs":[1],"stars":[0]}', '{"type":"_calm"}', '{"type":"_star","dx":5}', '{"type":"_findHere"}', '{"type":"_failSettle"}', '{"type":"_rewind"}', '{"type":"_storageFail"}', '{"type":"_stall"}', '{"type":"_resume"}', '{"type":"_star","dx":0,"step":true}']) {
      a.c.send(m);
      assert.equal((await a.c.recv("error")).code, "unknownType", m);
    }
    // TEST_PLAY_IDLE_TTL 1 and TEST_PLAY_MAX 1 are ignored: the level of two kids with no input at all is still running after 1.8 s (the shipped idle end is 120 s)
    const kid = await join(server, codes[1], { guest: true });
    await sleep(1800);
    assert.equal(a.c.inbox.some(m => m.type === "roomState" && m.phase === "lobby"), false, "the level was not ended by TEST_PLAY_IDLE_TTL / TEST_PLAY_MAX");
    assert.ok(a.c.inbox.some(m => m.type === "snapshot"), "and it is running");
    kid.c.close();
    // TEST_REJOIN_TIME 1 and TEST_SPEED 50 are ignored: a dropped kid still holds his slot after 2 s, and the level does not run at 50 times
    const token = a.welcome.token;
    a.c.close();
    await sleep(2500);
    const back = await join(server, codes[1], { hello: { token } });
    assert.equal(back.welcome.slot, 0, "REJOIN_TIME is the shipped 60 s");
    for (let i = 0; i < (1 + CFG.ONLINE.FLOOD_FACTOR) * CFG.ONLINE.MSG_BURST * 2; i++) back.c.send({ type: "ping", t: i });   // the shipped bucket still closes a flood
    const closed = await Promise.race([back.c.closed, sleep(5000).then(() => "the socket was not closed in 5 s")]);
    assert.deepEqual(closed, { code: 1008, reason: "rate" });
  } finally { await server.stop(); }
});

// every numeric TEST_ var is read through one gate (testNum): the tests of the Room's timings and of the Limiter's caps (TEST_ROOMS_OPEN, TEST_ROOMS_PER_MIN) rest on it, the cap's 7th room needs a minute of waiting
test("testNum reads a TEST_ number only when TEST_HOOKS is 1 and the value is a number", () => {
  assert.equal(testNum({ TEST_HOOKS: "1", TEST_X: "5" }, "TEST_X", 1), 5);
  assert.equal(testNum({ TEST_HOOKS: "0", TEST_X: "5" }, "TEST_X", 1), 1, "hooks off");
  assert.equal(testNum({ TEST_X: "5" }, "TEST_X", 1), 1, "no TEST_HOOKS");
  assert.equal(testNum({ TEST_HOOKS: "1", TEST_X: "five" }, "TEST_X", 1), 1, "not a number");
  assert.equal(testNum({ TEST_HOOKS: "1" }, "TEST_X", 1), 1, "not set");
});

test("a missing IP_SALT outside dev answers 500 on /rooms and /ws (a log line, no limiter by a public salt); /health still answers", async () => {
  const server = await startServer({ vars: { TEST_HOOKS: "0" } });
  try {
    assert.equal((await fetch(`${server.http}/health`)).status, 200);
    const r = await post(server, "/rooms", { body: { entitlement: "full" } });
    assert.equal(r.status, 500);
    assert.deepEqual(await r.json(), { error: "misconfigured" });
    const c = connect(server, "AAAAA", {});
    await assert.rejects(c.opened, "the upgrade is refused (500), not answered");
    await sleep(600);   // (wrangler prints the log a moment later)
    assert.match(server.logs(), /"ev":"ip_salt_missing"/);
  } finally { await server.stop(); }
});

test("with DEV=1 a missing IP_SALT is fine (npm run online:dev)", async () => {
  const server = await startServer({ vars: { TEST_HOOKS: "0", DEV: "1" } });
  try {
    const r = await post(server, "/rooms", { body: { entitlement: "full" } });
    assert.equal(r.status, 200);
  } finally { await server.stop(); }
});
