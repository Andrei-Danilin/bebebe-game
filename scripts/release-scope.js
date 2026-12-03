// SPEC-014 (review fix): does the release train have to deploy the online server for this commit? Decided from what PRODUCTION RUNS, not from the diff of the last push: a red train, a skipped
// run or a squashed series of pushes must never leave the live site newer than the live server.
//   node scripts/release-scope.js --event push|workflow_dispatch [--server auto|skip|force] [--env prod] [--health-url <https://…/health>] [--cwd <repo>]
//     → prints `online=true|false` and `reason=…` (the workflow appends them to $GITHUB_OUTPUT); the reasoning goes to stderr.
//   node scripts/release-scope.js --guard [--env prod] [--health-url …] [--cwd …] [--wait-ms 60000] [--every-ms 5000]
//     → exit 1 unless the live server runs this commit's core AND its server code (the same rule as above: no watched file differs since its commit; needs the whole history): the first step of `deploy-site` (the site never goes live before the server it needs).
// The server says what it runs in GET /health: { ok, protocol, core (CORE_BUILD), sha (the commit `wrangler deploy --var SERVER_SHA:<sha>` was given) }. The server is deployed when
//   - it is unreachable, or does not answer a health check (a rollback to a commit that was never deployed, a first deploy);
//   - its core or its protocol is not this commit's (a client of this commit would be refused with updateRequired);
//   - it does not say which commit it runs, or that commit is not in this history;
//   - a file the server is built from changed since that commit: online/**, src/core/** (deploy.js too: origins and addresses), src/i18n.js.
// A dispatch (a rollback, a re-run) follows the same rule unless `--server skip` (never) or `force` (always) says otherwise; a push is always automatic.
// Node built-ins only (no npm install): it runs in the `resolve` job before anything is installed.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { pathToFileURL } = require("url");

const ROOT = path.resolve(__dirname, "..");
const WATCHED = /^(online\/|src\/core\/|src\/i18n\.js$)/;
/** the files a change of which makes the server worth a deploy */
const watched = file => WATCHED.test(file.replace(/\\/g, "/"));

/**
 * The decision, pure. prod: what /health said ({ core, protocol, sha }) or null when it could not be read; changed: the watched files that differ between prod's commit and this one,
 * or null when prod's commit is not in this history.
 * @returns {{ online: boolean, reason: string }}
 */
function decide({ event = "push", server = "auto", prod = null, headCore, headProtocol, changed = null }) {
  if (event === "workflow_dispatch" && server === "force") return { online: true, reason: "forced by hand (server=force)" };
  if (event === "workflow_dispatch" && server === "skip") return { online: false, reason: "skipped by hand (server=skip)" };
  if (!prod) return { online: true, reason: "the live server did not answer /health" };
  if (prod.core !== headCore) return { online: true, reason: `the live server runs core ${prod.core ?? "(none)"}, this commit is ${headCore}` };
  if (prod.protocol !== headProtocol) return { online: true, reason: `the live server speaks protocol ${prod.protocol ?? "(none)"}, this commit speaks ${headProtocol}` };
  if (!prod.sha) return { online: true, reason: "the live server does not say which commit it runs" };
  if (changed === null) return { online: true, reason: `the live server's commit ${String(prod.sha).slice(0, 7)} is not in this history` };
  const files = changed.filter(watched);
  if (files.length) return { online: true, reason: `${files.length} server file${files.length > 1 ? "s" : ""} changed since the live server's commit ${String(prod.sha).slice(0, 7)} (${files.slice(0, 3).join(", ")}${files.length > 3 ? ", …" : ""})` };
  return { online: false, reason: `the live server already runs this server code (commit ${String(prod.sha).slice(0, 7)}, core ${headCore})` };
}

// this checkout's core fingerprint (the generated src/core/build.js)
function headCoreOf(cwd) {
  const m = /CORE_BUILD = "([0-9a-f]{10})"/.exec(fs.readFileSync(path.join(cwd, "src", "core", "build.js"), "utf8"));
  if (!m) throw new Error("release-scope: src/core/build.js has no CORE_BUILD");
  return m[1];
}
const git = (cwd, args) => spawnSync("git", args, { cwd, encoding: "utf8" });
/** the files of the server's sources that differ between `sha` and HEAD, or null when `sha` is not a commit of this history */
function changedSince(cwd, sha) {
  if (!/^[0-9a-f]{7,40}$/.test(String(sha))) return null;
  if (git(cwd, ["cat-file", "-e", `${sha}^{commit}`]).status !== 0) return null;
  const r = git(cwd, ["diff", "--name-only", sha, "HEAD", "--", "online", "src/core", "src/i18n.js"]);
  return r.status === 0 ? r.stdout.split("\n").map(s => s.trim()).filter(Boolean) : null;
}
/** GET /health of a server → { core, protocol, sha } or null (two tries, 10 s each) */
async function health(url, fetchImpl = fetch) {
  for (let i = 0; i < 2; i++) {
    try {
      const r = await fetchImpl(url, { signal: AbortSignal.timeout(10_000) });
      const b = r.ok ? await r.json() : null;
      if (b && b.ok === true) return { core: typeof b.core === "string" ? b.core : null, protocol: typeof b.protocol === "number" ? b.protocol : null, sha: typeof b.sha === "string" && b.sha ? b.sha : null };
    } catch { /* tried again, then null */ }
  }
  return null;
}

const pause = ms => new Promise(r => setTimeout(r, ms));
/**
 * Ask /health every `everyMs` for up to `waitMs` until `decideFor(prod)` says the live server needs no deploy: a new Worker version needs seconds to reach every location, and its first answers come from the old one
 * (waitMs 0 asks once) → { ok, prod, d (the last decision), waited }.
 */
async function waitForServer({ url, decideFor, waitMs = 60_000, everyMs = 5000, healthImpl = health, sleep = pause }) {
  for (let waited = 0; ; waited += everyMs) {
    const prod = await healthImpl(url);
    const d = decideFor(prod);
    if (!d.online) return { ok: true, prod, d, waited };
    if (waited + everyMs > waitMs) return { ok: false, prod, d, waited };
    await sleep(everyMs);
  }
}

module.exports = { decide, watched, headCoreOf, changedSince, health, waitForServer };

if (require.main === module) {
  (async () => {
    const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
    const num = (n, min) => { if (arg(n) === null) return undefined; const v = Number(arg(n)); if (!Number.isFinite(v) || v < min) { console.error(`${n} is a number of at least ${min}, not "${arg(n)}"`); process.exit(2); } return v; };
    const cwd = path.resolve(arg("--cwd") || ROOT), env = arg("--env") || "prod", log = m => console.error(`release-scope: ${m}`);
    const { serverUrl } = require("./site-url.js");
    const serverUrls = base => import(pathToFileURL(path.join(ROOT, "src", "core", "deploy.js")).href).then(m => m.serverUrls(base));   // SPEC-059: the client's own helper
    const url = arg("--health-url") || (await serverUrls(await serverUrl(env))).base.replace(/^ws/, "http") + "/health";
    const { CFG } = await import(pathToFileURL(path.join(ROOT, "src", "core", "config.js")).href);
    const headCore = headCoreOf(cwd), headProtocol = CFG.ONLINE.PROTOCOL;
    const decideFor = (prod, more) => decide({ ...more, prod, headCore, headProtocol, changed: prod?.sha ? changedSince(cwd, prod.sha) : null });
    if (process.argv.includes("--guard")) {
      // polled (SPEC-079): the train's own rule (decide: core, protocol AND the commit's server code) is asked on every answer (--wait-ms / --every-ms shorten the wait for tests)
      const waitMs = num("--wait-ms", 0), everyMs = num("--every-ms", 1);
      const g = await waitForServer({ url, decideFor, waitMs, everyMs });
      if (g.ok) { log(`the live server runs this commit's server code (core ${headCore}): the site may go live`); return; }
      log(`the live server still does not run this commit's server code after ${Math.round(g.waited / 1000)} s (${g.d.reason}): the site must not go live before its server. Deploy the server (run the workflow with server=force), then again.${g.prod ? "" : ` Asked ${url}: no answer — is production up, is the address right, does the runner's network reach it?`}`);
      process.exit(1);
    }
    const event = arg("--event") || "push", server = arg("--server") || "auto";
    if (!["auto", "skip", "force"].includes(server)) { console.error(`--server is auto, skip or force, not "${server}"`); process.exit(2); }
    const { d } = await waitForServer({ url, decideFor: prod => decideFor(prod, { event, server }), waitMs: 0 });
    log(`${d.online ? "deploy the server" : "the server stays"}: ${d.reason}`);
    console.log(`online=${d.online}`);
    console.log(`reason=${d.reason.replace(/[\r\n]+/g, " ")}`);
  })().catch(e => { console.error(e && e.message); process.exit(2); });
}
