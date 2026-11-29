// SPEC-014 (review fix): scripts/release-scope.js — whether the release train deploys the online server is decided from what production runs (GET /health: core, protocol, the commit it was
// deployed from) and not from the diff of the last push; and the guard that keeps the site from going live before its server. The decision is pure; the command is run against a fake
// /health and a throw-away git repository.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { execFile, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CFG } from "../../src/core/config.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const { decide, watched, changedSince, headCoreOf, health } = createRequire(import.meta.url)("../../scripts/release-scope.js");
const CORE = "0123456789", PROTO = CFG.ONLINE.PROTOCOL;
const head = { headCore: CORE, headProtocol: PROTO };
const live = (over = {}) => ({ core: CORE, protocol: PROTO, sha: "a".repeat(40), ...over });

test("which files make the server worth a deploy: online/**, src/core/** (deploy.js too), src/i18n.js — nothing else", () => {
  for (const f of ["online/src/room.js", "online/wrangler.toml", "src/core/game.js", "src/core/deploy.js", "src/core/level/build.js", "src/i18n.js"]) assert.equal(watched(f), true, f);
  for (const f of ["src/client/main.js", "src/story.js", "index.html", "docs/release.md", "tests/online/ops.test.mjs", "scripts/load.js", "wrangler.site.toml", "src/i18n.json", "onlinex/a.js", ".github/workflows/release.yml"]) assert.equal(watched(f), false, f);
  assert.equal(watched("online\\src\\room.js"), true, "a Windows path");
});

test("decide: the server is deployed when prod is unreachable, runs another core or protocol, does not say its commit, or that commit is not in this history", () => {
  assert.deepEqual(decide({ ...head, prod: null }), { online: true, reason: "the live server did not answer /health" });
  assert.match(decide({ ...head, prod: live({ core: "ffffffffff" }), changed: [] }).reason, /runs core ffffffffff, this commit is 0123456789/);
  assert.equal(decide({ ...head, prod: live({ core: null }), changed: [] }).online, true, "an old server that has no core in its health");
  assert.match(decide({ ...head, prod: live({ protocol: PROTO + 1 }), changed: [] }).reason, /speaks protocol/);
  assert.match(decide({ ...head, prod: live({ sha: null }), changed: [] }).reason, /does not say which commit/);
  assert.match(decide({ ...head, prod: live(), changed: null }).reason, /is not in this history/);
});

test("decide: a server that already runs this code stays; a changed server file deploys it — also when the last push touched nothing of it", () => {
  const stay = decide({ ...head, prod: live(), changed: [] });
  assert.equal(stay.online, false);
  assert.match(stay.reason, /already runs this server code/);
  assert.equal(decide({ ...head, prod: live(), changed: ["docs/release.md", "src/client/main.js"] }).online, false, "only files the server is not built from changed");
  const go = decide({ ...head, prod: live(), changed: ["docs/a.md", "online/src/room.js", "src/core/deploy.js", "src/i18n.js", "src/core/game.js"] });
  assert.equal(go.online, true);
  assert.match(go.reason, /4 server files changed since the live server's commit aaaaaaa \(online\/src\/room\.js, src\/core\/deploy\.js, src\/i18n\.js, …\)/);
  // a red train that never deployed the server: prod still runs the older commit, so the next push (which touched only docs) still deploys it
  assert.equal(decide({ ...head, prod: live({ sha: "b".repeat(40) }), changed: ["online/src/room.js"] }).online, true);
});

test("decide: a dispatch obeys server=force and server=skip, otherwise the same check; a push is always the check", () => {
  assert.deepEqual(decide({ ...head, event: "workflow_dispatch", server: "force", prod: live(), changed: [] }), { online: true, reason: "forced by hand (server=force)" });
  assert.deepEqual(decide({ ...head, event: "workflow_dispatch", server: "skip", prod: null }), { online: false, reason: "skipped by hand (server=skip)" });
  assert.equal(decide({ ...head, event: "workflow_dispatch", server: "auto", prod: live(), changed: [] }).online, false, "a re-run of what is live: nothing to deploy");
  assert.equal(decide({ ...head, event: "workflow_dispatch", prod: live({ core: "ffffffffff" }) }).online, true, "a rollback to a commit with another core: the server goes back too");
  assert.equal(decide({ ...head, event: "push", server: "skip", prod: null }).online, true, "a push ignores the input");
});

// ---------- the command, against a fake /health and a throw-away repository ----------
let server, base, answer = { ok: true, core: CORE, protocol: PROTO, sha: null }, repo, shaA, shaB, shaC;
const sh = (...a) => execFileSync("git", a, { cwd: repo, encoding: "utf8", env: { ...process.env, GIT_AUTHOR_NAME: "t", GIT_AUTHOR_EMAIL: "t@t", GIT_COMMITTER_NAME: "t", GIT_COMMITTER_EMAIL: "t@t" } }).trim();
before(async () => {
  server = http.createServer((req, res) => { if (answer === null) { res.writeHead(500); res.end(); return; } res.setHeader("content-type", "application/json"); res.end(JSON.stringify(answer)); });
  await new Promise(r => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}/health`;
  repo = mkdtempSync(path.join(tmpdir(), "bebebe-scope-"));
  mkdirSync(path.join(repo, "src", "core"), { recursive: true }); mkdirSync(path.join(repo, "docs"), { recursive: true });
  writeFileSync(path.join(repo, "src", "core", "build.js"), `export const CORE_BUILD = "${CORE}";\n`);
  sh("init", "-q"); sh("config", "commit.gpgsign", "false");
  writeFileSync(path.join(repo, "src", "core", "x.js"), "export const x = 1;\n"); sh("add", "-A"); sh("commit", "-qm", "A"); shaA = sh("rev-parse", "HEAD");
  writeFileSync(path.join(repo, "docs", "a.md"), "docs\n"); sh("add", "-A"); sh("commit", "-qm", "B (docs only)"); shaB = sh("rev-parse", "HEAD");
  writeFileSync(path.join(repo, "src", "core", "x.js"), "export const x = 2;\n"); sh("add", "-A"); sh("commit", "-qm", "C (core)"); shaC = sh("rev-parse", "HEAD");
});
after(() => { server?.close(); if (repo) rmSync(repo, { recursive: true, force: true }); });

// (asynchronous: the fake /health is served by this very process, which a synchronous spawn would block)
const exec = args => new Promise(resolve => execFile(process.execPath, [path.join(ROOT, "scripts", "release-scope.js"), ...args], { encoding: "utf8" }, (err, stdout, stderr) => resolve({ status: err ? err.code : 0, stdout, stderr })));
const run = (...args) => exec(["--health-url", base, "--cwd", repo, ...args]);
const out = r => Object.fromEntries(r.stdout.trim().split("\n").map(l => [l.slice(0, l.indexOf("=")), l.slice(l.indexOf("=") + 1)]));

test("changedSince: the watched files between a commit and HEAD; a commit that is not in the history is null", () => {
  assert.deepEqual(changedSince(repo, shaA), ["src/core/x.js"]);
  assert.deepEqual(changedSince(repo, shaC), []);
  assert.equal(changedSince(repo, "f".repeat(40)), null);
  assert.equal(changedSince(repo, "not a sha; rm -rf"), null, "nothing but a hex sha reaches git");
  assert.equal(headCoreOf(repo), CORE);
  assert.equal(headCoreOf(ROOT), readFileSync(path.join(ROOT, "src", "core", "build.js"), "utf8").match(/"([0-9a-f]{10})"/)[1]);
});

test("the command: prints online=… and reason=… (for $GITHUB_OUTPUT), from the live /health and the repository", async () => {
  answer = { ok: true, core: CORE, protocol: PROTO, sha: shaC };
  const r = await run("--event", "push"); let o = out(r);
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual([o.online, /already runs this server code/.test(o.reason)], ["false", true]);
  answer = { ok: true, core: CORE, protocol: PROTO, sha: shaB };           // prod is behind: core files changed in C
  o = out(await run("--event", "push"));
  assert.equal(o.online, "true");
  assert.match(o.reason, /src\/core\/x\.js/);
  answer = { ok: true, core: CORE, protocol: PROTO, sha: shaA };
  assert.equal(out(await run("--event", "push")).online, "true");
  answer = { ok: true, core: "ffffffffff", protocol: PROTO, sha: shaC };
  assert.match(out(await run("--event", "push")).reason, /runs core ffffffffff/);
  answer = { ok: true, core: CORE, protocol: PROTO, sha: "e".repeat(40) };
  assert.match(out(await run("--event", "push")).reason, /not in this history/);
  answer = { ok: true, core: CORE, protocol: PROTO };                       // an old server: no sha
  assert.match(out(await run("--event", "push")).reason, /does not say which commit/);
  answer = null;                                                              // 500
  assert.equal(out(await run("--event", "push")).online, "true", "unreachable: deploy");
  answer = { ok: true, core: CORE, protocol: PROTO, sha: shaC };
  assert.equal(out(await run("--event", "workflow_dispatch", "--server", "force")).online, "true");
  assert.equal(out(await run("--event", "workflow_dispatch", "--server", "skip")).online, "false");
  assert.equal((await run("--event", "push", "--server", "maybe")).status, 2, "an unknown --server");
  const dead = await exec(["--health-url", "http://127.0.0.1:1/health", "--cwd", repo, "--event", "push"]);
  assert.equal(out(dead).online, "true", "nothing listens: deploy");
});

test("the guard: the site may go live only when the live server runs this commit's core", async () => {
  answer = { ok: true, core: CORE, protocol: PROTO, sha: shaC };
  assert.equal((await run("--guard")).status, 0);
  answer = { ok: true, core: "ffffffffff", protocol: PROTO, sha: shaC };
  const bad = await run("--guard");
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /runs core ffffffffff but this commit is 0123456789.*server=force/);
  answer = { ok: true, protocol: PROTO };
  assert.equal((await run("--guard")).status, 1, "an old server with no core");
  answer = null;
  assert.equal((await run("--guard")).status, 1, "no answer");
});

test("health(): a good answer is read, a bad one is null", async () => {
  const fake = body => async () => ({ ok: true, json: async () => body });
  assert.deepEqual(await health("x", fake({ ok: true, core: "c", protocol: 1, sha: "s" })), { core: "c", protocol: 1, sha: "s" });
  assert.deepEqual(await health("x", fake({ ok: true, protocol: 1 })), { core: null, protocol: 1, sha: null });
  assert.equal(await health("x", fake({ ok: false })), null);
  assert.equal(await health("x", async () => { throw new Error("down"); }), null);
});
