// SPEC-014 AC 1 / 2 / 3 (step A): the deployed environments of online/wrangler.toml (names, own Durable Object bindings and migrations, ORIGINS per
// environment), the server addresses of CFG.ONLINE, the Origin check per environment (a real `wrangler dev --local --env …` of staging and production:
// production refuses localhost, staging allows it), and the deploy smoke (scripts/online-smoke.js) against the real Worker. No Cloudflare account.
import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { CFG } from "../../src/core/config.js";
import { OLD_SITE_ORIGIN } from "../../src/core/deploy.js";
import { originAllowed, originsFor } from "../../online/src/limits.js";
import { PROTOCOL } from "../../online/src/protocol.js";
import { CORE_BUILD } from "../../src/core/build.js";
import { COMPAT } from "../../src/core/compat.js";
import { startServer } from "./harness.mjs";
// the allowed hosts are read from the config (src/core/deploy.js), not repeated here
const SITE_ORIGIN = new URL(CFG.ONLINE.SHARE_BASE).origin, PAGES_ORIGIN = CFG.ONLINE.ORIGINS[0];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const require = createRequire(import.meta.url);
const read = f => readFileSync(path.join(ROOT, f), "utf8");

// a small TOML reader for what wrangler.toml uses: [tables], [[arrays of tables]], key = "string" | ["list"] | true/false/number, # comments
export function parseToml(text) {
  const root = {};
  let cur = root;
  const value = v => {
    v = v.trim();
    if (/^".*"$/.test(v) || v.startsWith("[")) return JSON.parse(v);
    if (v === "true" || v === "false") return v === "true";
    if (/^-?\d+(\.\d+)?$/.test(v)) return Number(v);
    throw new Error("toml: cannot read " + v);
  };
  const walk = (parts, last) => parts.reduce((o, p, i) => (i === parts.length - 1 && last ? last(o, p) : (o[p] ??= {})), root);
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*#.*$/, "").replace(/\s+#[^"]*$/, "").trim();
    if (!line) continue;
    let m;
    if ((m = /^\[\[([^\]]+)\]\]$/.exec(line))) cur = walk(m[1].split("."), (o, p) => { (o[p] ??= []).push({}); return o[p][o[p].length - 1]; });
    else if ((m = /^\[([^\]]+)\]$/.exec(line))) cur = walk(m[1].split("."));
    else if ((m = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line))) cur[m[1]] = value(m[2]);
    else throw new Error("toml: cannot read line " + line);
  }
  return root;
}
// the TOML reader itself (so a wrong reader cannot make the checks below pass)
test("the test's TOML reader reads tables, arrays of tables, lists and comments", () => {
  const t = parseToml('a = 1\n# c\nname = "x"  # tail\n[v.w]\nk = ["a", "b"]\n[[v.l]]\nn = "1"\n[[v.l]]\nn = "2"\nflag = true\n');
  assert.deepEqual(t, { a: 1, name: "x", v: { w: { k: ["a", "b"] }, l: [{ n: "1" }, { n: "2", flag: true }] } });
});

const toml = parseToml(read("online/wrangler.toml"));
const ENVS = { staging: "bebebe-online-staging", production: "bebebe-online" };

test("AC 1: wrangler.toml has the staging and production environments, each its own Worker on workers.dev", () => {
  assert.deepEqual(Object.keys(toml.env).sort(), ["production", "staging"]);
  for (const [env, name] of Object.entries(ENVS)) {
    assert.equal(toml.env[env].name, name, env);
    assert.equal(toml.env[env].workers_dev, true, `${env}: on workers.dev`);
  }
  assert.notEqual(toml.name, ENVS.production, "the dev top level is not the production Worker (a bare `wrangler deploy` must never reach production)");
  assert.notEqual(toml.name, ENVS.staging);
  assert.equal(new Set([toml.name, ...Object.values(ENVS)]).size, 3);
  assert.doesNotMatch(read("online/wrangler.toml"), /^\s*(account_id|api_?token|IP_SALT)\s*=/im, "nothing secret, no account in the file");
});

test("AC 1: each environment repeats the Durable Object bindings and the migrations (wrangler does not inherit them) — own namespaces", () => {
  const top = toml.durable_objects.bindings, migTop = toml.migrations;
  assert.deepEqual(top.map(b => [b.name, b.class_name]), [["ROOM", "Room"], ["LIMITER", "Limiter"], ["STATS", "Stats"]]);   // SPEC-014 AC 6: the Stats object behind /metrics
  for (const env of Object.keys(ENVS)) {
    const e = toml.env[env];
    assert.deepEqual(e.durable_objects.bindings, top, `${env}: ROOM and LIMITER bound as at the top level`);
    assert.deepEqual(e.migrations, migTop, `${env}: the same migrations (a fresh Worker applies v1)`);
    assert.deepEqual(e.migrations.map(m => [m.tag, m.new_sqlite_classes]), [["v1", ["Room", "Limiter"]], ["v2", ["Stats"]]], `${env}: SQLite-backed classes; v2 adds Stats (a new migration, never an edit of v1)`);
    assert.equal(e.durable_objects.bindings.every(b => b.script_name === undefined), true, `${env}: the classes live in the environment's own Worker`);
  }
});

test("AC 1: ORIGINS per environment — dev and staging add localhost, production adds nothing; the shared list holds the sites and the apps", () => {
  assert.equal(toml.vars.ORIGINS_EXTRA, "http://localhost:*");
  assert.equal(toml.env.staging.vars.ORIGINS_EXTRA, "http://localhost:*");
  assert.equal(toml.env.production.vars.ORIGINS_EXTRA, "");
  const base = CFG.ONLINE.ORIGINS;
  // SPEC-073 AC 1: the Pages origin, the old site (old installed apps that have not updated yet still play online), the new site, the two Capacitor origins — in this order
  assert.deepEqual(base, [PAGES_ORIGIN, OLD_SITE_ORIGIN, SITE_ORIGIN, "capacitor://localhost", "https://localhost"]);
  assert.ok(!base.some(o => o.startsWith("http://localhost")), "the shared list has no http://localhost: only dev and staging add it");
  const prod = originsFor(toml.env.production.vars), staging = originsFor(toml.env.staging.vars), dev = originsFor(toml.vars);
  assert.equal(originAllowed("http://localhost:5173", prod), false, "production refuses localhost");
  assert.equal(originAllowed("http://localhost", prod), false);
  assert.equal(originAllowed("http://localhost:8123", prod), false, "SPEC-054 AC 10: the app's origin is https://localhost; the dev server's plain http one stays refused");
  for (const list of [staging, dev]) for (const o of ["http://localhost:5173", "http://localhost:8123", "http://localhost"]) assert.equal(originAllowed(o, list), true, o);
  for (const list of [prod, staging, dev]) {
    for (const o of [SITE_ORIGIN, OLD_SITE_ORIGIN, PAGES_ORIGIN, "capacitor://localhost", "https://localhost"]) assert.equal(originAllowed(o, list), true, o);
    for (const o of ["https://evil.example", `${SITE_ORIGIN}.evil.example`, SITE_ORIGIN.replace("https:", "http:")]) assert.equal(originAllowed(o, list), false, o);
  }
  assert.deepEqual(originsFor({}), [...base], "a missing ORIGINS_EXTRA adds nothing");
  assert.deepEqual(originsFor({ ORIGINS_EXTRA: " http://a.example , ,http://b.example:* " }), [...base, "http://a.example", "http://b.example:*"]);
});

// SPEC-014 (review fix): Durable Object migrations are APPEND-ONLY. A tag that is edited, renamed or dropped after it ran on Cloudflare makes the next `wrangler deploy` fail or, worse, lose a class's
// storage; and a rollback to an older commit works only while the migrations did not change since (wrangler rollback / docs/release.md). tests/fixtures/do-migrations.json is the list that has been
// committed: the config may add entries at the end, never touch these (add the new entry to the fixture with its commit).
test("review fix: the three environments carry the same migrations, and the committed list only grows (tests/fixtures/do-migrations.json)", () => {
  const committed = JSON.parse(read("tests/fixtures/do-migrations.json"));
  const lists = { dev: toml.migrations, staging: toml.env.staging.migrations, production: toml.env.production.migrations };
  const plain = l => l.map(m => ({ tag: m.tag, new_sqlite_classes: m.new_sqlite_classes }));
  for (const [name, l] of Object.entries(lists)) {
    assert.deepEqual(plain(l), plain(lists.dev), `${name}: the same migrations as the dev top level`);
    assert.deepEqual(plain(l).slice(0, committed.length), committed, `${name}: the committed migrations are untouched (append-only)`);
    assert.equal(new Set(l.map(m => m.tag)).size, l.length, `${name}: tags are unique`);
    assert.deepEqual(l.map(m => m.tag), l.map((_, i) => "v" + (i + 1)), `${name}: v1, v2, … in order`);
    for (const m of l) assert.ok(Object.keys(m).every(k => ["tag", "new_sqlite_classes"].includes(k)), `${name} ${m.tag}: only new SQLite classes (a rename or delete is a different, deliberate spec)`);
  }
  // every class a binding names has a migration that creates it
  const created = lists.production.flatMap(m => m.new_sqlite_classes);
  for (const b of toml.env.production.durable_objects.bindings) assert.ok(created.includes(b.class_name), `${b.class_name} is created by a migration`);
  // the guard works: a list with a tag edited, dropped or reordered is not a continuation of the committed one
  const edited = [{ tag: "v1", new_sqlite_classes: ["Room"] }, committed[1]], dropped = [committed[1]];
  assert.notDeepEqual(edited.slice(0, committed.length), committed);
  assert.notDeepEqual(dropped.slice(0, committed.length), committed);
});

test("AC 6: GET /metrics is open in dev only (METRICS_OPEN 1; SPEC-072: staging has none), closed in staging and production (only the METRICS_KEY secret opens it); no secret in the file", () => {
  assert.deepEqual([toml.vars.METRICS_OPEN, toml.env.staging.vars.METRICS_OPEN, toml.env.production.vars.METRICS_OPEN], ["1", undefined, "0"]);
  for (const v of [toml.vars, toml.env.staging.vars, toml.env.production.vars]) assert.equal(v.METRICS_KEY, undefined, "METRICS_KEY is a secret (wrangler secret put), never a var");
});

test("AC 3: CFG.ONLINE.SERVERS.staging / prod are the wss:// bases (no path) of the two Workers; the site address is one place", async () => {
  const { staging, prod, local } = CFG.ONLINE.SERVERS;
  assert.equal(staging, "wss://bebebe-online-staging.bebebe-atrapar.workers.dev");   // SPEC-059: no /ws — the client adds /rooms and /ws itself
  assert.equal(prod, "wss://bebebe-online.bebebe-atrapar.workers.dev");
  assert.equal(local, "ws://localhost:8787");
  assert.equal(new URL(staging).hostname, `${ENVS.staging}.bebebe-atrapar.workers.dev`, "the Worker name of wrangler.toml is the host");
  assert.equal(new URL(prod).hostname, `${ENVS.production}.bebebe-atrapar.workers.dev`);
  const { siteUrl, serverUrl } = require("../../scripts/site-url.js");
  assert.equal(await siteUrl(), CFG.ONLINE.SHARE_BASE);
  assert.equal(await serverUrl("prod"), prod);
  assert.equal(await serverUrl("staging"), staging);
  await assert.rejects(serverUrl("nope"), /no server "nope"/);
  assert.ok(CFG.ONLINE.ORIGINS.includes(new URL(await siteUrl()).origin), "the site's own origin is an allowed origin of the servers");
});

// ---------- the real Worker, per environment ----------
let staging, production;
before(async () => {
  [staging, production] = await Promise.all([startServer({ env: "staging" }), startServer({ env: "production" })]);
}, { timeout: 150_000 });
after(async () => { await Promise.all([staging?.stop(), production?.stop()]); });

test("AC 1: the production Worker refuses a page on localhost and answers the site; staging allows localhost too (wrangler dev --env …)", async () => {
  const site = SITE_ORIGIN, local = "http://localhost:5173";
  for (const method of ["GET", "OPTIONS", "POST"]) {
    const p = method === "POST" ? "/rooms?_ip=10.0.0.1" : "/health";
    const bad = await fetch(production.http + p, { method, headers: { Origin: local } });
    assert.equal(bad.status, 403, `production ${method} ${p} from localhost`);
    assert.equal(bad.headers.get("access-control-allow-origin"), null);
  }
  const ws = new WebSocket(`${production.ws}/ws?room=ABCDE`, { headers: { Origin: local } });
  await assert.rejects(new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = () => reject(new Error("refused")); }), /refused/);
  for (const app of ["https://localhost", "capacitor://localhost"]) {   // SPEC-054 AC 10: the Android app (Capacitor's https://localhost) and the iOS one reach production
    const r = await fetch(production.http + "/health", { headers: { Origin: app } });
    assert.equal(r.status, 200, `production from the app origin ${app}`);
    assert.equal(r.headers.get("access-control-allow-origin"), app);
  }
  const good = await fetch(production.http + "/health", { headers: { Origin: site } });
  assert.equal(good.status, 200);
  assert.equal(good.headers.get("access-control-allow-origin"), site);
  assert.deepEqual(await good.json(), { ok: true, protocol: PROTOCOL, core: CORE_BUILD, compat: COMPAT.version, sha: null });
  for (const origin of [local, site, PAGES_ORIGIN, "capacitor://localhost"]) {
    const r = await fetch(staging.http + "/health", { headers: { Origin: origin } });
    assert.equal(r.status, 200, `staging from ${origin}`);
    assert.equal(r.headers.get("access-control-allow-origin"), origin);
  }
  assert.equal((await fetch(staging.http + "/health", { headers: { Origin: "https://evil.example" } })).status, 403);
});

test("AC 2: the deploy smoke (scripts/online-smoke.js) plays one short room against the Worker and is green; a wrong address or protocol fails", async () => {
  const { smoke } = require("../../scripts/online-smoke.js");
  const ok = await smoke({ url: staging.ws, seconds: 4, protocol: PROTOCOL, compat: COMPAT.version });   // SPEC-059: the server base, as CFG.ONLINE.SERVERS holds it
  assert.deepEqual(ok.problems, []);
  assert.match(ok.lines.join("\n"), new RegExp(`/health ok \\(protocol 1, core [0-9a-f]{10}, compat ${COMPAT.version}\\)[\\s\\S]*room played: 2 kids`));
  const wrongCompat = await smoke({ url: staging.ws, seconds: 1, protocol: PROTOCOL, compat: COMPAT.version + 1, healthWaitMs: 0 });   // SPEC-060 AC 11: a server of another version of the shared game
  assert.match(wrongCompat.problems.join(), new RegExp(`/health compat ${COMPAT.version}, this checkout is ${COMPAT.version + 1}`));
  const wrongProtocol = await smoke({ url: staging.ws, seconds: 1, protocol: PROTOCOL + 1, healthWaitMs: 0 });
  assert.match(wrongProtocol.problems.join(), /\/health protocol 1, this checkout speaks 2/);
  const gone = await smoke({ url: "ws://127.0.0.1:1", seconds: 1, healthWaitMs: 0 });
  assert.match(gone.problems.join(), /GET \/health failed/);
});

test("SPEC-060 review: the smoke tries a room again when the Room still runs the previous version (refused twice, then accepted: green with retry lines); always refused: red; any other failure: at once", async () => {
  const { smoke } = require("../../scripts/online-smoke.js");
  const good = { rooms: 1, clients: 2, seconds: 1, snapshotsPerSecondPerClient: 20, rttMs: { count: 3, p50: 5, p95: 9 }, errors: [] };
  const refused = { ...good, errors: ["room 0 client 0: updateRequired", "room 0 client 0: closed", "room 0: closed before the welcome"] };
  const sequence = results => { const calls = []; return { calls, runRoom: async () => { calls.push(1); return results[Math.min(calls.length, results.length) - 1]; } }; };
  const slept = [];
  const common = { url: staging.ws, protocol: PROTOCOL, compat: COMPAT.version, retryMs: 10_000, sleep: async ms => { slept.push(ms); } };
  // refused twice, then accepted
  slept.length = 0;
  let t = sequence([refused, refused, good]);
  let r = await smoke({ ...common, runRoom: t.runRoom });
  assert.deepEqual(r.problems, []);
  assert.equal(t.calls.length, 3);
  assert.deepEqual(r.lines.filter(l => l.startsWith("retry")).map(l => l.slice(0, 8)), ["retry 1:", "retry 2:"]);
  assert.match(r.lines.join(" | "), /retry 1: the Room still runs the previous version/);
  assert.deepEqual(slept.filter(ms => ms === 10_000), [10_000, 10_000], "10 s apart");
  // a serverOlder error counts too (the Worker's POST /rooms code, shown by createRoom)
  t = sequence([{ ...good, errors: ["room 0: POST http://x/rooms → 409 serverOlder"] }, good]);
  assert.deepEqual((await smoke({ ...common, runRoom: t.runRoom })).problems, []);
  assert.equal(t.calls.length, 2);
  // always refused: the first try and three retries, then red with the reason
  t = sequence([refused]);
  r = await smoke({ ...common, runRoom: t.runRoom });
  assert.equal(t.calls.length, 4);
  assert.equal(r.lines.filter(l => l.startsWith("retry")).length, 3);
  assert.match(r.problems.join(), /updateRequired/);
  // anything else fails at once: no retry
  t = sequence([{ ...good, errors: ["room 0 client 1: error roomFull"] }, good]);
  r = await smoke({ ...common, runRoom: t.runRoom });
  assert.equal(t.calls.length, 1);
  assert.match(r.problems.join(), /roomFull/);
  t = sequence([{ ...good, errors: ["room 0 client 0: updateRequired", "room 0 client 1: error badMessage"] }, good]);
  await smoke({ ...common, runRoom: t.runRoom });
  assert.equal(t.calls.length, 1, "a refusal mixed with another failure is not retried");
});

test("SPEC-059 AC 5: the smoke still takes an old address that ends in /ws (the same room is played)", async () => {
  const { smoke } = require("../../scripts/online-smoke.js");
  const ok = await smoke({ url: staging.ws + "/ws", seconds: 2, protocol: PROTOCOL });
  assert.deepEqual(ok.problems, []);
});

test("SPEC-059 AC 5: the smoke makes its room with the client's own URLs: a server whose /rooms is a 404 (what the live site saw as /ws/rooms) fails it with the URL and the status", async () => {
  const { smoke } = require("../../scripts/online-smoke.js");
  const seen = [];
  const fake = createServer((req, res) => {
    seen.push(`${req.method} ${req.url}`);
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/health") res.end(JSON.stringify({ ok: true, protocol: PROTOCOL, core: CORE_BUILD, sha: null }));
    else { res.statusCode = 404; res.end(JSON.stringify({ error: "notFound" })); }   // the Worker's answer to any other path, /ws/rooms included
  });
  await new Promise(r => fake.listen(0, "127.0.0.1", r));
  try {
    const base = `ws://127.0.0.1:${fake.address().port}`;
    const r = await smoke({ url: base, seconds: 1, protocol: PROTOCOL, healthWaitMs: 0 });
    assert.match(r.problems.join(" "), /POST http:\/\/127\.0\.0\.1:\d+\/rooms → 404/);
    assert.deepEqual(seen, ["GET /health", "POST /rooms"], "the room is asked for at <base>/rooms, never under /ws/");
  } finally { await new Promise(r => fake.close(r)); }
});

test("SPEC-073 AC 1: SHARE_BASE is the game's own domain; the old site address is a named constant, and the production Worker still answers an old installed app from it", async () => {
  assert.equal(CFG.ONLINE.SHARE_BASE, "https://atrapar.bebebegames.com/");
  assert.match(OLD_SITE_ORIGIN, /^https:\/\/play\.[a-z0-9-]+\.workers\.dev$/, "the old site Worker `play` on workers.dev (the host itself is written once, in deploy.js)");
  assert.equal(await require("../../scripts/site-url.js").oldSiteUrl(), `${OLD_SITE_ORIGIN}/`, "the release train's farewell check reads the old address from deploy.js (site-url.js --old)");
  const r = await fetch(production.http + "/rooms?_ip=10.0.0.73", { method: "POST", headers: { Origin: OLD_SITE_ORIGIN, "Content-Type": "application/json" }, body: JSON.stringify({ entitlement: "full", compat: COMPAT.version }) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), OLD_SITE_ORIGIN);
});

test("SPEC-059 AC 6: the production Worker answers POST /rooms from the live site's exact origin with the allow-origin header (the browser's CORS check), and a preflight too", async () => {
  const origin = SITE_ORIGIN;   // SPEC-073: the live site's own domain (CFG.ONLINE.SHARE_BASE)
  const r = await fetch(production.http + "/rooms?_ip=10.0.0.59", { method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: JSON.stringify({ entitlement: "full", compat: COMPAT.version }) });
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), origin);
  assert.match((await r.json()).code, /^[A-Z0-9]{5}$/);
  const pre = await fetch(production.http + "/rooms", { method: "OPTIONS", headers: { Origin: origin, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), origin);
  assert.match(pre.headers.get("access-control-allow-methods"), /POST/);
  assert.match(pre.headers.get("access-control-allow-headers") || "", /content-type/i);
});

// SPEC-073 AC 7: the old address of the site (play.<account>.workers.dev) has ONE home, OLD_SITE_ORIGIN of src/core/deploy.js; src/, scripts/ and tests/ read it from there. A mention in a comment
// (history) is fine: the comments of a source text are cut out first (// and /* */ outside strings, <!-- -->, a leading # line), so a "//<host>" inside a string still counts.
function codeOnly(text) {
  let out = "", quote = "";
  const src = text.replace(/<!--[\s\S]*?-->/g, "").replace(/^#.*$/gm, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i], two = src.slice(i, i + 2);
    if (quote) {
      out += c;
      if (c === "\\") out += src[++i] ?? "";
      else if (c === quote || (c === "\n" && quote !== "`")) quote = "";   // a quote of '…' or "…" ends with its line (a regex with a quote in it cannot hide the rest of the file)
    } else if (two === "//") { while (i < src.length && src[i] !== "\n") i++; out += "\n"; }
    else if (two === "/*") { const end = src.indexOf("*/", i + 2); i = end < 0 ? src.length : end + 1; }
    else { if (c === '"' || c === "'" || c === "`") quote = c; out += c; }
  }
  return out;
}

test("SPEC-073 AC 7: the old site address is written only in deploy.js (and in comments)", () => {
  const host = new URL(OLD_SITE_ORIGIN).host, found = [];
  // the comment cutter: comments go, a "//" inside a string stays and is caught
  assert.equal(codeOnly(`// ${host}\n/* ${host} */ const a = 1; // ${host}\n<!-- ${host} -->\n# ${host}\n`).includes(host), false, "comments are cut");
  assert.equal(codeOnly(`const a = "//${host}";`).includes(host), true, "a //host inside a string is code");
  assert.equal(codeOnly(`const a = "https://${host}/" // ${host}`).includes(host), true, "an address in a string with a comment after it is code");
  assert.equal(codeOnly(`const r = /["']/; const b = "${host}";`).includes(host), true, "a quote in a regex does not hide the line after it");
  const walk = d => readdirSync(d, { withFileTypes: true, recursive: true }).filter(e => e.isFile() && !e.parentPath.includes("node_modules")).map(e => path.join(e.parentPath, e.name));
  for (const dir of ["src", "scripts", "tests"]) {
    for (const f of walk(path.join(ROOT, dir)).filter(x => /\.(m?js|cjs|html|json|webmanifest)$/.test(x))) {
      const rel = path.relative(ROOT, f).split(path.sep).join("/");
      if (rel !== "src/core/deploy.js" && codeOnly(readFileSync(f, "utf8")).includes(host)) found.push(rel);
    }
  }
  assert.deepEqual(found, [], `${host} is OLD_SITE_ORIGIN of src/core/deploy.js: import it, or say it in a comment`);
});
