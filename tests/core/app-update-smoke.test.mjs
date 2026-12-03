// SPEC-061 AC 12: everything of the emulator smoke that needs no emulator — the test build (key, loopback address, CSP, settings), the bundles B / C / D, and the manifest server. The key pair of the test build is made
// inside prepare() and never leaves it but as the public key, so nothing here can print a private key.
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { parseManifest, verifyManifest } from "../../src/client/app-manifest.js";
import { readZip } from "./zip-reader.mjs";

const require = createRequire(import.meta.url);
const smoke = require("../../scripts/app-update-smoke.js");
const base = require("../../scripts/app-smoke.js");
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
  assert.ok(deploy.includes(`MANIFEST_URL: "http://10.0.2.2:${PORT}/app/app-update.json"`));
  assert.ok(!deploy.includes(ANDREI_KEY), "Andrei's key is not in the test build: it could not verify the test bundles");
  assert.ok(!read("src/core/deploy.js").includes("localhost:" + PORT));
  const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(fs.readFileSync(path.join(webDir, "index.html"), "utf8"))[1];
  assert.match(csp, new RegExp(`connect-src 'self' http://10.0.2.2:${PORT}`), "the page may ask the server");
});

test("B is signed by the test key, C by another key, D by the test key with a main module that throws; each is newer than the one before", async () => {
  assert.equal(await verifyManifest(manifests.B, made.publicKey), true);
  assert.equal(await verifyManifest(manifests.C, made.publicKey), false, "a bad signature: the app must refuse it");
  assert.equal(await verifyManifest(manifests.D, made.publicKey), true);
  for (const m of Object.values(manifests)) assert.ok(parseManifest(JSON.stringify(m)), "the app's parser takes the loopback address");
  assert.ok(manifests.B.built < manifests.C.built && manifests.C.built < manifests.D.built);
  assert.deepEqual(Object.keys(manifests).map(id => manifests[id].version), Object.values(smoke.VERSIONS));
  const files = id => readZip(fs.readFileSync(path.join(made.serve, id, `app-bundle-${smoke.VERSIONS[id]}.zip`)));
  assert.match(files("D")["src/client/main.js"].toString(), /^throw new Error/);
  assert.equal(files("B")["src/client/main.js"].toString(), read("src/client/main.js"), "B is the game");
  assert.ok(files("B")["src/core/deploy.js"].toString().includes(made.publicKey), "B has the same key as A");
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
  assert.equal(cfg.plugins.CapacitorUpdater.autoUpdate, false, "the rest of the updater's settings stay");
  assert.deepEqual(cfg.server, { androidScheme: "https", hostname: "localhost" });
  assert.match(smoke.patchManifestXml(read("android/app/src/main/AndroidManifest.xml")), /<application android:usesCleartextTraffic="true"/);
  assert.ok(!smoke.patchDeploy(read("src/core/deploy.js"), { publicKey: "TESTKEY", manifestUrl: "http://x:1/m" }).includes(ANDREI_KEY), "the patch replaces the committed key whatever it is");
  for (const bad of [() => smoke.patchDeploy("nothing", { publicKey: "k", manifestUrl: "u" }), () => smoke.patchCsp("nothing", "o"), () => smoke.patchManifestXml("nothing")]) assert.throws(bad, /not found/);
  const committed = JSON.parse(read("capacitor.config.json"));
  assert.equal(committed.android, undefined, "the committed config has no mixed-content switch (tests/core/app.test.mjs)");
  assert.equal(committed.plugins.CapacitorUpdater.httpsOnly, undefined);
  assert.ok(!read("android/app/src/main/AndroidManifest.xml").includes("usesCleartextTraffic"));
});

test("the checks: bad signature, switch, rollback, after the shared start (bridge, ready, home, native save)", () => {
  assert.deepEqual(smoke.checksOf({}).map(c => c.id), ["bridge", "ready", "home", "native-save", "bad-signature", "switch", "rollback"]);
  for (const c of smoke.checksOf({})) assert.ok(c.what.length > 20 && typeof c.run === "function");
});

test("the evidence keeps the updater's lines of a logcat — the plugin, the page's console, the WebView — and nothing else", () => {
  const log = ["01 I CapgoUpdater: Auto update is disabled", "02 I SystemServer: boot", "03 E Capacitor/Console: app update: a manifest signature was refused", "04 D chromium: [INFO:CONSOLE] x", "05 V ActivityManager: Start proc"].join("\n");
  assert.deepEqual(smoke.updaterLines(log).split("\n").map(l => l.slice(0, 2)), ["01", "03", "04"]);
});

test("an app the system killed under a check is started again and attached again (run 47094795696: Android killed it when Google's services died)", async () => {
  const calls = [], say = [];
  let alive = false;
  const api = {
    sh: async (_d, cmd) => { calls.push(cmd); return alive ? "4321\n" : ""; },
    startApp: async () => { calls.push("start"); alive = true; },
    attach: async () => { calls.push("attach"); return "new page"; }
  };
  const ctx = { device: "d", page: "old page", say: line => say.push(line) };
  assert.equal(await base.ensureAlive(ctx, api), true);
  assert.deepEqual(calls, ["pidof com.bebebegames.atrapar", "start", "attach"]);
  assert.equal(ctx.page, "new page");
  assert.match(say[0], /process is gone/);
  assert.equal(await base.ensureAlive(ctx, api), false, "a running app is left alone");
  assert.deepEqual(calls.slice(3), ["pidof com.bebebegames.atrapar"]);
  // `until` keeps waiting through the restart: the test is false until the new process has done its work
  alive = false; calls.length = 0;
  let asked = 0;
  assert.equal(await smoke.until(ctx, 20_000, async () => ++asked >= 2, api), true);
  assert.ok(calls.includes("start"));
});

test("a step the system killed the app under is run again after a quiet restart — and a step that fails with the app alive fails as before (run 47097455769, clear-cache)", async () => {
  const say = [], restarts = [];
  let alive = false;
  const api = { sh: async () => (alive ? "4321\n" : ""), relaunch: async ctx => { restarts.push(ctx.page); alive = true; } };
  const ctx = { device: "d", page: "p", say: line => say.push(line) };
  let tries = 0;
  const step = async () => { tries++; if (!alive) throw new Error("Target page, context or browser has been closed"); return "coins kept"; };
  assert.equal(await base.survivingKill(ctx, step, { api }), "coins kept");
  assert.deepEqual([tries, restarts.length], [2, 1]);
  assert.match(say[0], /process is gone/);
  const wrong = async () => { throw new Error("the coins are 5"); };
  await assert.rejects(base.survivingKill(ctx, wrong, { api }), /the coins are 5/, "the save check is not softened: a live app that has lost the coins fails");
  alive = false; restarts.length = 0;
  await assert.rejects(base.survivingKill(ctx, async () => { throw new Error("dead again"); }, { api: { ...api, relaunch: async () => { restarts.push(1); } }, tries: 3 }), /dead again/);
  assert.equal(restarts.length, 2, "tries are limited");
});
