// SPEC-014 AC 7: scripts/cf-usage.js without a network — the query it builds, the fields the API refuses being dropped, the totals and the billed numbers it derives, and that the token and the
// account id never leave it (an error, a message or the output). `fetchImpl` is a fake of the Cloudflare GraphQL endpoint.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url), cf = require("../../scripts/cf-usage.js"), { scrubber } = require("../../scripts/cli.js");
const TOKEN = "tok_0123456789abcdefghijklmnopqrstuvwxyz", ACCOUNT = "0123456789abcdef0123456789abcdef";
const WIN = { since: "2026-11-29T10:00:00Z", until: "2026-11-29T10:30:00.000Z" };

test("the window: ISO times with a zone, in order; anything else is refused", () => {
  assert.deepEqual(cf.window(WIN.since, WIN.until), { since: "2026-11-29T10:00:00.000Z", until: "2026-11-29T10:30:00.000Z" });
  for (const [a, b] of [["2026-11-29", WIN.until], [WIN.since, "yesterday"], [WIN.until, WIN.since], [WIN.since, WIN.since], [undefined, WIN.until], ["2026-11-29T10:00:00", WIN.until]]) assert.throws(() => cf.window(a, b), /ISO|after/, `${a} ${b}`);
});

test("buildQuery: the account, the window and the script name are variables, never part of the text; a name outside letters, digits, - and _ is refused", () => {
  const ctx = { ...cf.window(WIN.since, WIN.until), accountTag: ACCOUNT, scriptName: "bebebe-online-staging" };
  const q = cf.buildQuery("durableObjectsInvocationsAdaptiveGroups", { dims: ["scriptName"], sum: ["requests", "wallTime"], filterScript: true }, ctx);
  assert.match(q.query, /durableObjectsInvocationsAdaptiveGroups\(filter: \{ datetime_geq: \$since, datetime_leq: \$until, scriptName: \$script \}, limit: 1000\)/);
  assert.match(q.query, /dimensions \{ scriptName \}\s+sum \{ requests wallTime \}/);
  assert.deepEqual(q.variables, { account: ACCOUNT, since: "2026-11-29T10:00:00.000Z", until: "2026-11-29T10:30:00.000Z", script: "bebebe-online-staging" });
  assert.ok(!q.query.includes(ACCOUNT) && !q.query.includes("bebebe-online-staging"), "values travel as variables");
  const noScript = cf.buildQuery("workersInvocationsAdaptive", { sum: ["requests"], quantiles: ["cpuTimeP50"], filterScript: true }, { ...ctx, scriptName: undefined });
  assert.doesNotMatch(noScript.query, /scriptName|\$script/);
  assert.match(noScript.query, /quantiles \{ cpuTimeP50 \}/);
  const st = cf.buildQuery("durableObjectsStorageGroups", { max: ["storedBytes"] }, ctx);
  assert.match(st.query, /date_geq: \$day/);
  assert.equal(st.variables.day, "2026-11-29");
  for (const bad of ['x"} { evil', "a b", "a".repeat(64), "../x"]) assert.throws(() => cf.buildQuery("workersInvocationsAdaptive", { sum: ["requests"] }, { ...ctx, scriptName: bad }), /script name|letters/, bad);
  assert.throws(() => cf.buildQuery("nope", {}, ctx), /unknown dataset/);
});

test("totals add the sums, take the largest max and quantile", () => {
  const t = cf.totals([{ sum: { requests: 10, errors: 1 }, quantiles: { cpuTimeP50: 5 }, max: { storedBytes: 100 } }, { sum: { requests: 5 }, quantiles: { cpuTimeP50: 9 }, max: { storedBytes: 50 } }, {}]);
  assert.deepEqual(t, { rows: 3, sum: { requests: 15, errors: 1 }, max: { storedBytes: 100 }, quantiles: { cpuTimeP50: 9 } });
});

// a fake endpoint: answers each query from `answer({ query, variables })`; checks what is sent
function fake(answer) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    assert.equal(url, cf.ENDPOINT);
    assert.equal(init.method, "POST");
    assert.equal(init.headers.Authorization, `Bearer ${TOKEN}`, "the token goes in the header only");
    const body = JSON.parse(init.body);
    assert.ok(!init.body.includes(TOKEN), "the token is not in the body");
    calls.push(body);
    const r = answer(body);
    return { ok: r.status === undefined || r.status < 400, status: r.status ?? 200, json: async () => r.json };
  };
  return { fetchImpl, calls };
}
const dataOf = (name, rows) => ({ data: { viewer: { accounts: [{ [name]: rows }] } } });

test("usage: asks the four datasets, drops a field the API refuses (and a filter), and derives the billed numbers", async () => {
  const { fetchImpl, calls } = fake(({ query }) => {
    if (query.includes("durableObjectsInvocationsAdaptiveGroups")) return { json: dataOf("durableObjectsInvocationsAdaptiveGroups", [{ dimensions: { scriptName: "s" }, sum: { requests: 1000, responseBodySize: 5, wallTime: 7 } }]) };
    if (query.includes("durableObjectsPeriodicGroups")) {
      if (query.includes("storageReadUnits")) return { json: { errors: [{ message: 'unknown field "storageReadUnits" on type "AccountDurableObjectsPeriodicGroupsSum"' }] } };
      if (query.includes("$script")) return { json: { errors: [{ message: 'cannot filter by "scriptName": unknown field' }] } };
      return { json: dataOf("durableObjectsPeriodicGroups", [{ sum: { activeTime: 8_000_000, duration: 3, inboundWebsocketMsgCount: 200_000, outboundWebsocketMsgCount: 400_000, cpuTime: 1 } }]) };
    }
    if (query.includes("workersInvocationsAdaptive")) return { json: dataOf("workersInvocationsAdaptive", [{ sum: { requests: 70, errors: 0, subrequests: 70 }, quantiles: { cpuTimeP50: 1, cpuTimeP99: 4 } }]) };
    return { json: { errors: [{ message: "storage is not available to this token" }] } };
  });
  const out = await cf.usage({ ...WIN, script: "bebebe-online-staging", token: TOKEN, account: ACCOUNT, fetchImpl });
  assert.equal(out.script, "bebebe-online-staging");
  assert.deepEqual(Object.keys(out.datasets), Object.keys(cf.CANDIDATES));
  const per = out.datasets.durableObjectsPeriodicGroups;
  assert.equal(per.ok, true);
  assert.deepEqual(per.dropped, ["sum:storageReadUnits", "filter:scriptName"], "the refused field and the refused filter were dropped, in order");
  assert.equal(per.filteredByScript, false, "said so: the periodic numbers are of the whole account");
  assert.doesNotMatch(per.query, /storageReadUnits|\$script/);
  assert.equal(out.datasets.durableObjectsInvocationsAdaptiveGroups.filteredByScript, true);
  assert.equal(out.datasets.durableObjectsStorageGroups.ok, false, "a dataset that fails does not stop the others");
  assert.deepEqual(out.datasets.durableObjectsStorageGroups.errors, ["storage is not available to this token"]);
  assert.deepEqual([out.derived.durableObjectRequests, out.derived.inboundWebSocketMessages, out.derived.durableObjectBilledRequests, out.derived.workerRequests], [1000, 200_000, 11_000, 70], "1000 + 200000 / 20 (a periodic inbound count above 0: the messages are not in the invocations)");
  assert.equal(out.derived.durableObjectGbSecondsFromActiveTime, 1.02, "8 s of active time × 0.128 GB");
  assert.match(out.derived.billedReading, /inbound/);
  assert.deepEqual(out.derived.freeDailyLimits, { durableObjectRequests: 100_000, durableObjectGbSeconds: 13_000 });
  assert.ok(calls.length >= 6);
  assert.ok(!JSON.stringify(out).includes(TOKEN) && !JSON.stringify(out).includes(ACCOUNT), "nothing secret in the output");
});

test("derive: hibernating Rooms (the periodic inbound count is 0) are billed at requests / 20; the free limits are stated; a missing dataset gives no number", () => {
  const ok = totals => ({ ok: true, totals: { sum: totals } });
  const d = cf.derive({ durableObjectsInvocationsAdaptiveGroups: ok({ requests: 1_149_198 }), durableObjectsPeriodicGroups: ok({ inboundWebsocketMsgCount: 0, activeTime: 11_037_078_215, duration: 1412.7 }), workersInvocationsAdaptive: ok({ requests: 1299 }) });
  assert.deepEqual([d.durableObjectRequests, d.durableObjectBilledRequests, d.workerRequests], [1_149_198, 57_460, 1299]);
  assert.equal(d.durableObjectGbSecondsFromActiveTime, 1412.75, "11,037 s × 0.128 = the dataset's own 1,412.7");
  assert.match(d.billedReading, /requests \/ 20/);
  const none = cf.derive({ durableObjectsInvocationsAdaptiveGroups: { ok: false, errors: ["x"] } });
  assert.equal(none.durableObjectBilledRequests, undefined);
});

test("the token and the account id never leave: an API message that echoes them, a network error and a missing variable are scrubbed or refused", async () => {
  const echo = fake(() => ({ status: 403, json: { errors: [{ message: `bad token ${TOKEN} for account ${ACCOUNT}` }] } }));
  const out = await cf.usage({ ...WIN, token: TOKEN, account: ACCOUNT, fetchImpl: echo.fetchImpl, only: ["workersInvocationsAdaptive"] });
  const text = JSON.stringify(out);
  assert.ok(!text.includes(TOKEN) && !text.includes(ACCOUNT), text);
  assert.match(text, /<secret>/);
  assert.equal(out.datasets.workersInvocationsAdaptive.ok, false);
  const down = await cf.usage({ ...WIN, token: TOKEN, account: ACCOUNT, fetchImpl: async () => { throw new Error(`connect to ${ACCOUNT} failed with ${TOKEN}`); }, only: ["workersInvocationsAdaptive"] });
  assert.ok(!JSON.stringify(down).includes(TOKEN) && !JSON.stringify(down).includes(ACCOUNT));
  await assert.rejects(cf.usage({ ...WIN, token: undefined, account: ACCOUNT }), /must be set in the environment/);
  await assert.rejects(cf.usage({ ...WIN, token: TOKEN, account: "" }), /must be set in the environment/);
  assert.equal(scrubber([TOKEN, ACCOUNT])(`x ${TOKEN} y ${ACCOUNT} z`), "x <secret> y <secret> z");
  assert.throws(() => cf.parseArgs(["--token", "abc"]), e => /unknown option --token/.test(e.message) && !e.message.includes("abc"), "no secret is taken from an argument");
  assert.deepEqual(cf.parseArgs(["--since", "a", "--until", "b", "--script", "s", "--introspect"]), { since: "a", until: "b", script: "s", introspect: true });
});

test("the script reads nothing from a file and writes nothing: no fs, no token or account literal", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../../scripts/cf-usage.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /require\(["']fs["']\)|writeFile|appendFile/);
  assert.match(src, /process\.env\.CLOUDFLARE_API_TOKEN/);
  assert.doesNotMatch(src, /\b[0-9a-f]{32}\b/, "no account id in the file");
});
