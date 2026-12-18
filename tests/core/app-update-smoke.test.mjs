// SPEC-061 AC 12: everything of the emulator smoke that needs no emulator — the test build (key, loopback address, CSP, settings), the bundles B / C / D, and the manifest server. The key pair of the test build is made
// inside prepare() and never leaves it but as the public key, so nothing here can print a private key.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { parseManifest, verifyManifest } from "../../src/client/app-manifest.js";
import { CFG } from "../../src/core/config.js";

const require = createRequire(import.meta.url);
const smoke = require("../../scripts/app-update-smoke.js");
const base = require("../../scripts/app-smoke.js");
const { readZip } = require("../../scripts/zip-read.js");
const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

const ANDREI_KEY = /PUBLIC_KEY: "([^"]+)"/.exec(fs.readFileSync(new URL("../../src/core/deploy.js", import.meta.url), "utf8"))[1];   // the committed public key, read from the one place that holds it
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "update-smoke-test-"));
const PORT = 18099, webDir = path.join(tmp, "web");
let made, manifests;
const servers = [];

before(async () => {
  made = await smoke.prepare(path.join(tmp, "out"), { webDir, port: PORT });
  manifests = Object.fromEntries(Object.keys(smoke.VERSIONS).map(id => [id, JSON.parse(fs.readFileSync(path.join(made.serve, id, "app-update.json"), "utf8"))]));
});
after(async () => { for (const s of servers) await s.close(); fs.rmSync(tmp, { recursive: true, force: true }); });

test("the test build: A carries the throwaway public key and the loopback manifest address; the committed deploy.js keeps Andrei's key", () => {
  const deploy = fs.readFileSync(path.join(webDir, "src", "core", "deploy.js"), "utf8");
  assert.ok(deploy.includes(`PUBLIC_KEY: "${made.publicKey}"`));
  assert.ok(deploy.includes(`BUNDLE_BASE: "http://10.0.2.2:${PORT}/app/", MANIFEST_URL: "http://10.0.2.2:${PORT}/app/app-update.json"`), "a manifest's url must start with the bundle base: the test build's base is the test server");
  assert.ok(deploy.includes("WIFI_ONLY: false"), "SPEC-082: the test build downloads on any network; the committed deploy.js keeps true");
  assert.ok(read("src/core/deploy.js").includes("WIFI_ONLY: true"));
  assert.ok(!deploy.includes(ANDREI_KEY), "Andrei's key is not in the test build: it could not verify the test bundles");
  assert.ok(!read("src/core/deploy.js").includes("localhost:" + PORT));
  const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(fs.readFileSync(path.join(webDir, "index.html"), "utf8"))[1];
  assert.match(csp, new RegExp(`connect-src 'self' http://10.0.2.2:${PORT}`), "the page may ask the server");
});

test("B is signed by the test key, C by another key, D by the test key with a main module that throws; each is newer than the one before", async () => {
  assert.equal(await verifyManifest(manifests.B, made.publicKey), true);
  assert.equal(await verifyManifest(manifests.C, made.publicKey), false, "a bad signature: the app must refuse it");
  assert.equal(await verifyManifest(manifests.D, made.publicKey), true);
  for (const m of Object.values(manifests)) assert.ok(parseManifest(JSON.stringify(m), `http://10.0.2.2:${PORT}/app/`), "the app's parser takes the manifest under the test build's base");
  assert.ok(manifests.B.issued < manifests.C.issued && manifests.C.issued < manifests.D.issued, "each is issued after the one before: the app takes no one for a replay");
  assert.ok(manifests.B.built < manifests.C.built && manifests.C.built < manifests.D.built);
  assert.deepEqual(Object.keys(manifests).map(id => manifests[id].version), Object.values(smoke.VERSIONS));
  const files = id => readZip(fs.readFileSync(path.join(made.serve, id, `app-bundle-${smoke.VERSIONS[id]}.zip`)));
  assert.match(files("D")["src/client/main.js"].toString(), /^throw new Error/);
  assert.equal(files("B")["src/client/main.js"].toString(), read("src/client/main.js"), "B is the game");
  assert.ok(files("B")["src/core/deploy.js"].toString().includes(made.publicKey), "B has the same key as A");
  assert.match(files("B")["index.html"].toString(), /<meta name="app-build" content="\d+-smokeb0001">/, "the bundle carries its own stamp");
  for (const id of ["B", "C", "D"]) assert.match(files(id)["index.html"].toString(), new RegExp(`connect-src 'self' http://10.0.2.2:${PORT}`), `${id}: a running bundle can ask the server for the next one`);
});

test("no private key is in anything the preparation wrote", () => {
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
  const files = [...walk(path.join(tmp, "out")), ...walk(webDir)];
  for (const f of files) {
    const parts = f.endsWith(".zip") ? Object.values(readZip(fs.readFileSync(f))) : [fs.readFileSync(f)];
    assert.ok(parts.every(p => !p.includes("PRIVATE KEY") && !p.includes("MIGHAgEAMBMGByqGSM49AgEG")), `a private key in ${path.basename(f)}`);
  }
});

test("the server answers the manifest of the current phase and the zips, for the app's origin only, and keeps the order of the requests", async () => {
  const server = await smoke.startServer(made.serve, PORT);
  servers.push(server);
  const get = async p => fetch(`http://localhost:${PORT}${p}`);
  server.setPhase("B");
  const m = await get("/app/app-update.json?x=1");
  assert.equal(m.headers.get("access-control-allow-origin"), "https://localhost");
  assert.equal((await m.json()).version, smoke.VERSIONS.B);
  server.setPhase("D");
  assert.equal((await (await get("/app/app-update.json")).json()).version, smoke.VERSIONS.D);
  const zip = await get(`/app/app-bundle-${smoke.VERSIONS.D}.zip`);
  assert.equal(zip.status, 200);
  assert.equal(zip.headers.get("content-type"), "application/zip");
  assert.equal((await get("/app/nothing.zip")).status, 404);
  assert.deepEqual(server.requests, ["B /app/app-update.json", "D /app/app-update.json", `D /app/app-bundle-${smoke.VERSIONS.D}.zip`, "D /app/nothing.zip"]);
});

test("the test-only settings: cleartext to localhost, mixed content, the updater's httpsOnly off — and each patch refuses a file it does not recognise", () => {
  const cfg = JSON.parse(smoke.patchAssetsConfig(read("capacitor.config.json")));
  assert.equal(cfg.android.allowMixedContent, true);
  assert.equal(cfg.plugins.CapacitorUpdater.httpsOnly, false);
  assert.equal(cfg.plugins.CapacitorUpdater.osLogging, true, "the test build only: the plugin's lines reach logcat, so the no-cloud check reads something");
  assert.equal(JSON.parse(read("capacitor.config.json")).plugins.CapacitorUpdater.osLogging, false, "the shipped config stays silent");
  assert.equal(cfg.plugins.CapacitorUpdater.autoUpdate, false, "the rest of the updater's settings stay");
  assert.deepEqual(cfg.server, { androidScheme: "https", hostname: "localhost" });
  assert.match(smoke.patchManifestXml(read("android/app/src/main/AndroidManifest.xml")), /<application android:usesCleartextTraffic="true"/);
  assert.ok(!smoke.patchDeploy(read("src/core/deploy.js"), { publicKey: "TESTKEY", bundleBase: "http://x:1/app/" }).includes(ANDREI_KEY), "the patch replaces the committed key whatever it is");
  for (const bad of [() => smoke.patchDeploy("nothing", { publicKey: "k", bundleBase: "u" }), () => smoke.patchCsp("nothing", "o"), () => smoke.patchManifestXml("nothing")]) assert.throws(bad, /not found/);
  const committed = JSON.parse(read("capacitor.config.json"));
  assert.equal(committed.android, undefined, "the committed config has no mixed-content switch (tests/core/app.test.mjs)");
  assert.equal(committed.plugins.CapacitorUpdater.httpsOnly, undefined);
  assert.ok(!read("android/app/src/main/AndroidManifest.xml").includes("usesCleartextTraffic"));
});

test("SPEC-094: the splash patch of the test build writes the stamp of the page that hides the splash, and refuses a native.js it does not recognise", () => {
  const patched = smoke.patchSplash(read("src/client/native.js"));
  assert.match(patched, /splashDone = true;\n {2}try \{ sessionStorage\.setItem\("smoke-splash"/);
  assert.equal(patched.split("splashDone = true;").length, read("src/client/native.js").split("splashDone = true;").length, "one line added, nothing replaced");
  assert.throws(() => smoke.patchSplash("nothing"), /not found/);
});

test("the network-type check fails when the Network Information API is broken (missing, unknown, none) and passes for wifi, ethernet, cellular", () => {
  for (const type of [undefined, "", "unknown", "none"]) assert.equal(smoke.networkBroken(type), true, String(type));
  for (const type of ["wifi", "ethernet", "cellular"]) assert.equal(smoke.networkBroken(type), false, type);
});

test("the checks: bad signature, switch, rollback, after the shared start (bridge, ready, home, native save)", () => {
  assert.deepEqual(smoke.checksOf({}).map(c => c.id), ["bridge", "ready", "home", "native-save", "network-type", "bad-signature", "switch", "rollback", "no-crash", "no-cloud"]);
  for (const c of smoke.checksOf({})) assert.ok(c.what.length > 20 && typeof c.run === "function");
});

test("the switch is done only on the page of bundle B itself: the old page A, which the plugin already calls B a moment before the reload (runs 47242334667, 50117227849), is not it", () => {
  const stamp = id => `1797529540-${smoke.VERSIONS[id]}`, page = { stamp: stamp("B"), ready: true, home: true, version: stamp("B") };
  assert.equal(smoke.switchedTo(page, "B"), true, "the reloaded page: its own stamp is B's, the plugin says B, ready at home");
  assert.equal(smoke.switchedTo({ ...page, stamp: "1797529000-built-in" }, "B"), false, "page A with current() = B already: the reload has not happened yet");
  for (const [what, change] of [["not ready", { ready: false }], ["not at home", { home: false }], ["the plugin still says built-in", { version: "1.0.1-dev" }], ["the page of D", { stamp: stamp("D"), version: stamp("D") }], ["no stamp", { stamp: "" }], ["no version", { version: undefined }]]) assert.equal(smoke.switchedTo({ ...page, ...change }, "B"), false, what);
  // the check waits on the state of a page in one `until`, never on current() alone and never on a mark put on a page
  const code = fs.readFileSync(new URL("../../scripts/app-update-smoke.js", import.meta.url), "utf8"), sw = code.slice(code.indexOf('{ id: "switch"'), code.indexOf('{ id: "rollback"'));
  assert.match(sw, /await smoke\.relaunch\(ctx\);[^\n]*\n\s*await downloadedThenPressed\(ctx, "B", "builtin"\);\r?\n\s*await until\(ctx, [^\n]*switchedTo\(await pageState\(page\), "B"\)/, "SPEC-097 AC 6: B is downloaded, nothing reloads, the home note is tapped, and only then B\x27s page is waited for");
  assert.match(code, /tapButton\("home:update"\)/, "the smoke taps the note itself");
  assert.match(sw, /splashHiders\(ctx\.page\)/, "and the splash was hidden by B\x27s page last");
  assert.ok(!/downloadedThenRestarted|async function restart/.test(code), "SPEC-097: nothing is started by a restart any more");
  assert.ok(!/markPage|__smokeOld/.test(code), "no mark on a page");
  const stampOf = html => /<meta name="app-build" content="([^"]*)">/.exec(html)?.[1];
  const zipB = readZip(fs.readFileSync(path.join(made.serve, "B", `app-bundle-${smoke.VERSIONS.B}.zip`)));
  assert.ok(stampOf(zipB["index.html"].toString()).endsWith(`-${smoke.VERSIONS.B}`), "B's own page says it is B");
  assert.ok(!stampOf(fs.readFileSync(path.join(webDir, "index.html"), "utf8")).endsWith(`-${smoke.VERSIONS.B}`), "the built-in page A does not");
});

test("the evidence keeps the updater's lines of a logcat — the plugin, the page's console, the WebView — and nothing else", () => {
  const log = ["01 I CapgoUpdater: Auto update is disabled", "02 I SystemServer: boot", "03 E Capacitor/Console: app update: a manifest signature was refused", "04 D chromium: [INFO:CONSOLE] x", "05 V ActivityManager: Start proc"].join("\n");
  assert.deepEqual(smoke.updaterLines(log).split("\n").map(l => l.slice(0, 2)), ["01", "03", "04"]);
});

const GMS_KILL = (pid, t = "11:24:37.015") => `12-03 ${t}   521   904 I ActivityManager: Killing ${pid}:com.bebebegames.atrapar/u0a192 (adj 0): depends on provider com.google.android.gms/.fonts.provider.FontsProvider in dying proc com.google.android.gms.persistent (adj -10000)`;
const CRASH = "12-03 11:24:37.015  5688  5688 E AndroidRuntime: FATAL EXCEPTION: main\n12-03 11:24:37.015  5688  5688 E AndroidRuntime: Process: com.bebebegames.atrapar, PID: 5688";
/** a fake device: pidof says whether the app lives, logcat says `log` */
function device(o = {}) {
  const calls = [], me = { alive: false, log: "", calls };
  me.sh = async (_d, cmd) => {
    if (!cmd.startsWith("pidof")) return me.log;
    return me.alive ? "4321\n" : "";
  };
  Object.assign(me, o);
  return me;
}

test("appGone: a dead app is restarted only for the Google-services kill, each kill line once; a crash or an unexplained death is a failure; restarts are counted and printed", async () => {
  const dev = device(), say = [], ctx = { device: "d", say: line => say.push(line) };
  dev.alive = true;
  assert.equal(await base.appGone(ctx, dev), false, "it runs");
  dev.alive = false;
  await assert.rejects(base.appGone(ctx, dev), /no new Google-services kill/, "gone, and logcat explains nothing");
  dev.log = GMS_KILL(5688);
  assert.equal(await base.appGone(ctx, dev), true);
  assert.match(say[0], /restart 1: the system killed the app/);
  await assert.rejects(base.appGone(ctx, dev), /no new Google-services kill/, "the same kill line is not a second reason");
  dev.log += "\n" + GMS_KILL(6001, "11:30:00.000");
  assert.equal(await base.appGone(ctx, dev), true);
  assert.equal(ctx.restarts, 2);
  dev.log += "\n" + CRASH;
  await assert.rejects(base.appGone(ctx, dev), /the app crashed \(FATAL EXCEPTION/, "our own crash is never hidden by a restart, whatever else logcat says");
  assert.equal(ctx.restarts, 2);
});

test("an app the system killed under a check is started again and attached again (run 47094795696: Android killed it when Google's services died)", async () => {
  const dev = device({ log: GMS_KILL(5688) }), say = [];
  const api = { sh: dev.sh, startApp: async () => { dev.calls.push("start"); dev.alive = true; }, attach: async () => { dev.calls.push("attach"); return "new page"; } };
  const ctx = { device: "d", page: "old page", say: line => say.push(line) };
  assert.equal(await base.ensureAlive(ctx, api), true);
  assert.deepEqual(dev.calls.filter(c => c === "start" || c === "attach"), ["start", "attach"]);
  assert.equal(ctx.page, "new page");
  assert.equal(await base.ensureAlive(ctx, api), false, "a running app is left alone");
  // `until` keeps waiting through the restart: the test is false until the new process has done its work
  dev.alive = false; dev.log += "\n" + GMS_KILL(6001, "11:31:00.000");
  let asked = 0;
  assert.equal(await smoke.until(ctx, 20_000, async () => ++asked >= 2, api), true);
  assert.equal(ctx.restarts, 2);
});

test("a step the system killed the app under is run again after a quiet restart — a step that fails with the app alive, or after a crash, fails as before (run 47097455769, clear-cache)", async () => {
  const dev = device({ log: GMS_KILL(5688) }), say = [], restarts = [];
  const api = { sh: dev.sh, relaunch: async () => { restarts.push(1); dev.alive = true; } };
  const ctx = { device: "d", page: "p", say: line => say.push(line) };
  let tries = 0;
  const step = async () => { tries++; if (!dev.alive) throw new Error("Target page, context or browser has been closed"); return "coins kept"; };
  assert.equal(await base.survivingKill(ctx, step, { api }), "coins kept");
  assert.deepEqual([tries, restarts.length, ctx.restarts], [2, 1, 1]);
  assert.match(say[0], /restart 1/);
  const wrong = async () => { throw new Error("the coins are 5"); };
  await assert.rejects(base.survivingKill(ctx, wrong, { api }), /the coins are 5/, "the save check is not softened: a live app that has lost the coins fails");
  dev.alive = false; dev.log = CRASH; restarts.length = 0;
  await assert.rejects(base.survivingKill(ctx, async () => { throw new Error("page closed"); }, { api }), /the app crashed/);
  assert.equal(restarts.length, 0, "a crash is not restarted");
  dev.alive = false; dev.log = GMS_KILL(1); delete ctx.killed; restarts.length = 0;
  const killedAgain = { ...api, relaunch: async () => { restarts.push(1); dev.log += "\n" + GMS_KILL(10 + restarts.length, "11:3" + restarts.length + ":00.000"); } };   // the app is killed again after every start
  await assert.rejects(base.survivingKill(ctx, async () => { throw new Error("dead again"); }, { api: killedAgain, tries: 3 }), /dead again/);
  assert.equal(restarts.length, 2, "tries are limited");
});

test("the bundle B must stay longer than the plugin waits for notifyAppReady", () => {
  assert.ok(smoke.STAYS_MS > CFG.APP_UPDATE.READY_WAIT * 1000);
});

test("appGone remembers the pid of a kill, not how many kill lines logcat has: when the ring buffer has dropped the old line, a new kill is still new", async () => {
  const dev = device({ log: GMS_KILL(5688) }), ctx = { device: "d", say() {} };
  assert.equal(await base.appGone(ctx, dev), true);
  dev.log = GMS_KILL(6001, "11:50:00.000");   // one line again, but another process
  assert.equal(await base.appGone(ctx, dev), true, "the count of lines is the same (1), the pid is new");
  dev.log = GMS_KILL(6001, "11:50:00.000");
  await assert.rejects(base.appGone(ctx, dev), /no new Google-services kill/);
  assert.deepEqual([...ctx.killed].sort(), ["5688", "6001"]);
});
