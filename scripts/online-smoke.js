// SPEC-014 AC 2: the smoke of a deployed online server (the release train runs it after `wrangler deploy --env staging`, and again after production):
//   node scripts/online-smoke.js --env staging|prod        (the address is CFG.ONLINE.SERVERS[env]; `--url wss://…` names another)
// 1. GET /health → { ok: true, protocol, core, sha } with this checkout's CFG.ONLINE.PROTOCOL and CORE_BUILD, and (--sha <commit>) the commit the train just deployed (an old server, a wrong Worker or a deploy that
//    did not take fails here);
// 2. scripts/fake-clients.js plays one short room against it: two kids join, the owner starts a level, snapshots flow, pings come back, no
//    error and no `updateRequired` (the Room and this checkout agree on CORE_BUILD). A level lasts minutes, so the room is played for `--seconds` (8)
//    and then left — the room's own close is covered by the Node tests (tests/online/).
// Exit 0 = healthy. Prints one line per check; never an IP, a name or a token (it knows none). Needs Node 22+ (WebSocket, fetch) and nothing else.
const path = require("path");
const { serverUrl } = require("./site-url.js");
const { run } = require("./fake-clients.js");

const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };

/** → { problems: string[], lines: string[] } */
async function smoke({ url, seconds = 8, rooms = 1, clients = 2, protocol, core, sha }) {
  const problems = [], lines = [];
  const http = url.replace(/^ws/, "http").replace(/\/ws$/, "");
  try {
    const res = await fetch(`${http}/health`);
    const body = await res.json().catch(() => null);
    if (!res.ok || !body || body.ok !== true) problems.push(`GET /health → ${res.status} ${JSON.stringify(body)}`);
    else if (protocol !== undefined && body.protocol !== protocol) problems.push(`/health protocol ${body.protocol}, this checkout speaks ${protocol}`);
    else if (core !== undefined && body.core !== core) problems.push(`/health core ${body.core}, this checkout is ${core}`);
    else if (sha !== undefined && body.sha !== sha) problems.push(`/health sha ${body.sha}, expected ${sha}`);
    else lines.push(`/health ok (protocol ${body.protocol}, core ${body.core}${body.sha ? `, commit ${body.sha.slice(0, 7)}` : ""})`);
  } catch (e) { problems.push(`GET /health failed: ${e.message}`); }
  if (problems.length) return { problems, lines };
  const base = url.replace(/\/ws$/, "");   // fake-clients appends /ws itself
  const r = await run({ rooms, clients, seconds, url: base });
  if (r.errors.length) problems.push(...r.errors);
  if (r.rooms !== rooms) problems.push(`${r.rooms} of ${rooms} rooms were made`);
  if (!r.snapshotsPerSecondPerClient) problems.push("no snapshots arrived: the level did not start");
  if (!r.rttMs.count) problems.push("no ping was answered");
  lines.push(`room played: ${r.clients} kids, ${r.seconds} s, ${r.snapshotsPerSecondPerClient} snapshots/s each, ping p50 ${r.rttMs.p50} ms, p95 ${r.rttMs.p95} ms`);
  return { problems, lines };
}

module.exports = { smoke };

if (require.main === module) {
  (async () => {
    const env = arg("--env");
    const url = arg("--url") || (env ? await serverUrl(env) : null);
    if (!url) { console.error("usage: node scripts/online-smoke.js --env staging|prod  (or --url wss://host/ws)"); process.exit(2); }
    const { CFG } = await import("../src/core/config.js");
    const seconds = Number(arg("--seconds") || 8);
    console.log(`online smoke: ${url}`);
    const sha = arg("--sha");
    const { headCoreOf } = require("./release-scope.js");
    const { problems, lines } = await smoke({ url, seconds, protocol: CFG.ONLINE.PROTOCOL, core: headCoreOf(path.resolve(__dirname, "..")), ...(sha ? { sha } : {}) });
    for (const l of lines) console.log("ok   " + l);
    for (const p of problems) console.log("FAIL " + p);
    process.exitCode = problems.length ? 1 : 0;   // not process.exit(): a piped stdout on Windows lost lines
    setTimeout(() => process.exit(), 3000).unref();
  })().catch(e => { console.error(e); process.exit(2); });
}
