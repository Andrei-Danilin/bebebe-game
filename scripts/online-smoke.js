// SPEC-014 AC 2: the smoke of a deployed online server (the release train runs it after `wrangler deploy --env staging`, and again after production):
//   node scripts/online-smoke.js --env staging|prod        (the address is CFG.ONLINE.SERVERS[env], the server base without a path; `--url wss://host` names another, a trailing /ws is tolerated)
// 1. GET /health → { ok: true, protocol, core, compat, sha } with this checkout's CFG.ONLINE.PROTOCOL, CORE_BUILD and COMPAT.version (SPEC-060 AC 11: a server that speaks another version of the shared online game would refuse
//    or be refused by every client of this commit), and (--sha <commit>) the commit the train just deployed (an old server, a wrong Worker or a deploy that
//    did not take fails here);
// 2. scripts/fake-clients.js plays one short room against it — the room is made with POST <base>/rooms and joined over <base>/ws?room=, both URLs built by serverUrls of src/core/deploy.js, the helper the
//    real client uses (SPEC-059: this smoke used to strip a /ws the client could not, and passed while the site called /ws/rooms): two kids join, the owner starts a level, snapshots flow, pings come back, no
//    error and no `updateRequired` (the Room and this checkout agree on CORE_BUILD). A level lasts minutes, so the room is played for `--seconds` (8)
//    and then left — the room's own close is covered by the Node tests (tests/online/).
// Exit 0 = healthy. Prints one line per check; never an IP, a name or a token (it knows none). Needs Node 22+ (WebSocket, fetch) and nothing else.
const path = require("path");
const { serverUrl } = require("./site-url.js");
const { run } = require("./fake-clients.js");
const { pathToFileURL } = require("url");
// the real client's URL builder (src/core/deploy.js, SPEC-059)
const serverUrls = base => import(pathToFileURL(path.resolve(__dirname, "..", "src", "core", "deploy.js")).href).then(m => m.serverUrls(base));

const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };

const pause = ms => new Promise(r => setTimeout(r, ms));
/**
 * GET /health until it says what is expected (protocol, core, sha), asking every `everyMs` for up to `waitMs`: a new Worker version needs seconds to reach every location, so the first answer after a
 * deploy may still be the old server's. → { body } when it matches, else { problem } (the last thing it said). `waitMs: 0` asks once.
 */
async function waitHealth({ http, protocol, core, compat, sha, waitMs = 60_000, everyMs = 5000, fetchImpl = fetch, sleep = pause }) {
  let problem;
  for (let waited = 0; ; waited += everyMs) {
    try {
      const res = await fetchImpl(`${http}/health`);
      const body = await res.json().catch(() => null);
      if (!res.ok || !body || body.ok !== true) problem = `GET /health → ${res.status} ${JSON.stringify(body)}`;
      else if (protocol !== undefined && body.protocol !== protocol) problem = `/health protocol ${body.protocol}, this checkout speaks ${protocol}`;
      else if (core !== undefined && body.core !== core) problem = `/health core ${body.core}, this checkout is ${core}`;
      else if (compat !== undefined && body.compat !== compat) problem = `/health compat ${body.compat}, this checkout is ${compat}`;
      else if (sha !== undefined && body.sha !== sha) problem = `/health sha ${body.sha}, expected ${sha}`;
      else return { body };
    } catch (e) { problem = `GET /health failed: ${e.message}`; }
    if (waited + everyMs > waitMs) return { problem: waitMs > 0 ? `${problem} (still so after ${Math.round(waited / 1000)} s: the new server version did not reach this location, or the deploy did not take)` : problem };
    await sleep(everyMs);
  }
}

// SPEC-060 review: /health already says this commit while a Room Durable Object can still run the previous code for several seconds after a deploy (seen: the fake kids got `updateRequired` ~9 s after
// it, and passed minutes later). A room that was REFUSED for the version (updateRequired / serverOlder, or the socket closed before the welcome after such a message) is tried again; any other failure is final.
const isRefusal = e => /updateRequired|serverOlder/.test(e);
const refusedOnly = errors => errors.some(isRefusal) && errors.every(e => /updateRequired|serverOlder|closed/.test(e));

/** → { problems: string[], lines: string[] }; `runRoom` is the room player (fake-clients `run`), `retries` × `retryMs`: see above */
async function smoke({ url, seconds = 8, rooms = 1, clients = 2, protocol, core, compat, sha, healthWaitMs = 60_000, healthEveryMs = 5000, fetchImpl = fetch, sleep = pause, runRoom = run, retries = 3, retryMs = 10_000 }) {
  const problems = [], lines = [];
  const base = (await serverUrls(url)).base, http = base.replace(/^ws/, "http");   // /health is on the same host
  const h = await waitHealth({ http, protocol, core, compat, sha, waitMs: healthWaitMs, everyMs: healthEveryMs, fetchImpl, sleep });
  if (h.problem) problems.push(h.problem);
  else lines.push(`/health ok (protocol ${h.body.protocol}, core ${h.body.core}, compat ${h.body.compat}${h.body.sha ? `, commit ${h.body.sha.slice(0, 7)}` : ""})`);
  if (problems.length) return { problems, lines };
  let r = await runRoom({ rooms, clients, seconds, url: base });
  for (let n = 1; n <= retries && refusedOnly(r.errors); n++) {
    lines.push(`retry ${n}: the Room still runs the previous version (${[...new Set(r.errors.filter(isRefusal))].join("; ")}); trying again in ${Math.round(retryMs / 1000)} s`);
    await sleep(retryMs);
    r = await runRoom({ rooms, clients, seconds, url: base });
  }
  if (r.errors.length) problems.push(...r.errors);
  if (r.rooms !== rooms) problems.push(`${r.rooms} of ${rooms} rooms were made`);
  if (!r.snapshotsPerSecondPerClient) problems.push("no snapshots arrived: the level did not start");
  if (!r.rttMs.count) problems.push("no ping was answered");
  lines.push(`room played: ${r.clients} kids, ${r.seconds} s, ${r.snapshotsPerSecondPerClient} snapshots/s each, ping p50 ${r.rttMs.p50} ms, p95 ${r.rttMs.p95} ms`);
  return { problems, lines };
}

module.exports = { smoke, waitHealth };

if (require.main === module) {
  (async () => {
    const env = arg("--env");
    const url = arg("--url") || (env ? await serverUrl(env) : null);
    if (!url) { console.error("usage: node scripts/online-smoke.js --env staging|prod  (or --url wss://host)"); process.exit(2); }
    const { CFG } = await import("../src/core/config.js");
    const { COMPAT } = await import("../src/core/compat.js");
    const seconds = Number(arg("--seconds") || 8);
    console.log(`online smoke: ${url}`);
    const sha = arg("--sha");
    const { headCoreOf } = require("./release-scope.js");
    const { problems, lines } = await smoke({ url, seconds, protocol: CFG.ONLINE.PROTOCOL, core: headCoreOf(path.resolve(__dirname, "..")), compat: COMPAT.version, ...(sha ? { sha } : {}) });
    for (const l of lines) console.log("ok   " + l);
    for (const p of problems) console.log("FAIL " + p);
    process.exitCode = problems.length ? 1 : 0;   // not process.exit(): a piped stdout on Windows lost lines
    setTimeout(() => process.exit(), 3000).unref();
  })().catch(e => { console.error(e); process.exit(2); });
}
