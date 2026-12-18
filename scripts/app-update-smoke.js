// SPEC-061 AC 12: the emulator smoke of the app's game updates (.github/workflows/android.yml, job `update-smoke`). The job builds ITS OWN debug APK from a test build of the game (never the committed settings):
//   node scripts/app-update-smoke.js prepare <dir>   a throwaway ECDSA P-256 pair made here (only the public key goes into the test build; the private keys stay in this process and sign the bundles, and nothing
//                                                    is printed), the game's files with that key and a manifest address on the emulator's host (app-web/ for `cap sync`), and the bundles B (good), C (signed by ANOTHER key)
//                                                    and D (its boot throws) with their manifests under <dir>/serve/
//   node scripts/app-update-smoke.js configure       the test-only settings of the synced Android project: cleartext to the emulator's host (the manifest server is http://10.0.2.2:8099),
//                                                    mixed content allowed, the updater's httpsOnly off and its logging on — in the CI workspace only, never committed (tests/core/app.test.mjs pins the committed ones)
//   node scripts/app-update-smoke.js run <dir>       on the emulator: start on the built-in bundle A, the checks below (each `ok <id>` or `FAIL <id>: <what> — <why>`), the local manifest server on <dir>/serve
// The checks: C (bad signature) is refused and nothing is downloaded; B is downloaded and the page does not reload at the home screen (SPEC-094); the home screen then shows the note "a new version is ready" (SPEC-097: a game
// update is never started by itself), the smoke TAPS it and B runs, the save is kept and it stays (notifyAppReady reached the plugin); D is downloaded and started the same way (the tap), boots broken, the plugin rolls it back
// after READY_WAIT, it is logged, and it is not tried again.
// The run keeps smoke-out/app-update-evidence.txt: the manifest server's requests and the updater's logcat lines. tests/core/app-update-smoke.test.mjs runs everything that needs no device.
/* global window, document, location */   // the checks run in the page (page.evaluate)
const fs = require("fs");
const http = require("http");
const path = require("path");
const { pathToFileURL } = require("url");
const { newKeyPair } = require("./app-key");
const { MANIFEST_NAME, makeBundle } = require("./app-bundle");
const { buildAppWeb } = require("./app-web");
const { appOrigin, buildSite } = require("./site");
const smoke = require("./app-smoke");
const { pause } = require("./cli");

const ROOT = path.resolve(__dirname, "..");
const PORT = 8099;
const HOST = "10.0.2.2";   // the emulator's alias of its host's loopback; it is not `localhost`, so the app's CSP keeps it (patchCsp adds the test server to connect-src)
const VERSIONS = { B: "smokeb0001", C: "smokec0002", D: "smoked0003" };   // B < C < D by build time: each is newer than the one before
const APP_ORIGIN = appOrigin();   // the app's own page (capacitor.config.json), the only origin the test server answers
const MANIFEST_PATH = `/app/${MANIFEST_NAME}`;

// ---------- the test build (pure text patches, each refuses to run when its target text is gone) ----------
function replaceOnce(text, from, to, what) {
  if (!text.includes(from)) throw new Error(`app-update-smoke: ${what} not found: the test build needs updating`);
  return text.replace(from, () => to);
}
/** deploy.js with the test key (in place of whatever key is committed), the test server's address as the bundle base and the manifest address (a manifest's url must start with the base), and WIFI_ONLY off (SPEC-082: the emulator's WebView may not report Wi-Fi, and this smoke proves a background update; the shipped deploy.js keeps `true`, a core test pins it) */
const patchDeploy = (text, { publicKey, bundleBase }) => {
  const keyed = /PUBLIC_KEY: "[^"]*"/;
  if (!keyed.test(text)) throw new Error("app-update-smoke: PUBLIC_KEY not found: the test build needs updating");
  const withKey = text.replace(keyed, () => `PUBLIC_KEY: "${publicKey}"`);
  const anyNetwork = replaceOnce(withKey, "WIFI_ONLY: true", "WIFI_ONLY: false", "WIFI_ONLY");
  return replaceOnce(anyNetwork, `BUNDLE_BASE: SHARE_BASE + APP_PATH, MANIFEST_URL: SHARE_BASE + APP_PATH + "app-update.json"`, `BUNDLE_BASE: "${bundleBase}", MANIFEST_URL: "${bundleBase}${MANIFEST_NAME}"`, "BUNDLE_BASE and MANIFEST_URL");
};
/** the app page's CSP with the loopback server in connect-src */
const patchCsp = (html, origin) => replaceOnce(html, "connect-src 'self'", `connect-src 'self' ${origin}`, "connect-src");
/** the synced capacitor.config.json: mixed content allowed (an https page asks http://10.0.2.2), the updater's httpsOnly off (it downloads from there) */
const patchAssetsConfig = text => {
  const c = JSON.parse(text);
  c.android = { ...c.android, allowMixedContent: true };
  c.plugins.CapacitorUpdater = { ...c.plugins.CapacitorUpdater, httpsOnly: false, osLogging: true };   // osLogging: the plugin's own lines reach logcat, so the no-cloud check and the evidence file mean something (the shipped config is silent)
  return JSON.stringify(c, null, 2) + "\n";
};
/** SPEC-094: the test build's splash hider also writes the stamp of its own page into sessionStorage (it survives the reload into a bundle), so the check can tell that the page of the old bundle never hid the splash — never a home frame of it */
const patchSplash = text => replaceOnce(text, "  splashDone = true;\n", "  splashDone = true;\n  try { sessionStorage.setItem(\"smoke-splash\", [sessionStorage.getItem(\"smoke-splash\"), document.querySelector(\x27meta[name=\"app-build\"]\x27)?.content].filter(Boolean).join(\",\")); } catch { /* the test build only */ }\n", "splashDone");
/** the app's AndroidManifest.xml with cleartext allowed (Android blocks http from a targetSdk 28+ app) */
const patchManifestXml = xml => replaceOnce(xml, "<application", `<application android:usesCleartextTraffic="true"`, "<application");

/**
 * Builds the test game, the web folder of the APK and the bundles. `out` is a folder outside the repo; `webDir` the app's web folder (default app-web/, what `npx cap sync android` copies).
 * Returns the public key (the only key text that leaves this function) and the manifests' folders.
 */
async function prepare(out, { webDir, port = PORT } = {}) {
  const site = path.join(out, "site"), origin = `http://${HOST}:${port}`;
  buildSite({ out: site, stamp: "update-smoke" });
  const good = newKeyPair(), other = newKeyPair();
  const deploy = path.join(site, "src", "core", "deploy.js");
  const native = path.join(site, "src", "client", "native.js");
  fs.writeFileSync(native, patchSplash(fs.readFileSync(native, "utf8")));
  fs.writeFileSync(deploy, patchDeploy(fs.readFileSync(deploy, "utf8"), { publicKey: good.publicKey, bundleBase: `${origin}/app/` }));
  const shell = path.join(site, "index.html");   // the page's policy lets it ask the server: A and every bundle (made from this site) carry it
  fs.writeFileSync(shell, patchCsp(fs.readFileSync(shell, "utf8"), origin));
  buildAppWeb(webDir, site);   // A: the web folder of the APK
  // D: a copy of the game whose entry module throws at once (it never reaches the home screen, so it never says notifyAppReady)
  const broken = path.join(out, "site-broken");
  fs.cpSync(site, broken, { recursive: true });
  fs.writeFileSync(path.join(broken, "src", "client", "main.js"), 'throw new Error("update smoke: this bundle does not start");\n');
  const built = Math.floor(Date.now() / 1000), serve = path.join(out, "serve");
  const plan = [["B", site, good, 0], ["C", site, other, 1], ["D", broken, good, 2]];   // each is built and issued after the one before: the app takes them in this order
  for (const [id, siteDir, key, later] of plan) await makeBundle({ siteDir, out: path.join(serve, id), version: VERSIONS[id], built: built + later, issued: built + later, urlBase: `${origin}/app/`, key: key.privateKey });
  return { publicKey: good.publicKey, serve };
}

// ---------- the manifest server the emulator reaches at 10.0.2.2 (its alias of this runner's loopback) ----------
/** serves <root>/<phase>/app-update.json for the current phase and every zip under <root>; `requests` = "<phase> <path>" in order */
function startServer(root, port = PORT) {
  let phase = "C";
  const requests = [], zips = {};
  for (const id of Object.keys(VERSIONS)) for (const f of fs.readdirSync(path.join(root, id)).filter(n => n.endsWith(".zip"))) zips[f] = path.join(root, id, f);
  const server = http.createServer((req, res) => {
    const name = path.posix.basename(new URL(req.url, "http://x").pathname), isManifest = req.url.split("?")[0] === MANIFEST_PATH;
    requests.push(`${phase} ${req.url.split("?")[0]}`);
    const file = isManifest ? path.join(root, phase, "app-update.json") : zips[name];
    res.setHeader("Access-Control-Allow-Origin", APP_ORIGIN);
    res.setHeader("Cache-Control", "no-cache");
    if (!file) { res.statusCode = 404; res.end(); return; }
    res.setHeader("Content-Type", isManifest ? "application/json" : "application/zip");
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(resolve => server.listen(port, "127.0.0.1", () => resolve({ setPhase: p => { phase = p; }, requests, close: () => new Promise(done => server.close(done)) })));
}

// ---------- on the emulator ----------
const FAIL_MS = 150_000;
const STAYS_MS = 35_000;   // how long B must stay once it runs: more than CFG.APP_UPDATE.READY_WAIT (30 s; tests/core/app-update-smoke.test.mjs pins it)
/** polls `test(page)` until it is truthy; a page that went away (the WebView reloads into a bundle) is attached again, an app the system killed is started again (app-smoke's ensureAlive) */
async function until(ctx, ms, test, api = smoke) {
  for (const end = Date.now() + ms; Date.now() < end; await pause(3000)) {
    try { const v = await test(ctx.page); if (v) return v; } catch (e) { ctx.page = await api.attach(ctx.device).catch(() => ctx.page); }
    await smoke.ensureAlive(ctx, api);
  }
  throw new Error(`not true within ${Math.round(ms / 1000)} s`);
}
const current = page => page.evaluate(async () => (await window.Capacitor.Plugins.CapacitorUpdater.current()).bundle);
// `current()` says B before the WebView reloads into it, so the page proves itself: its own <meta name="app-build"> (written into every bundle and into A) names the bundle it was built as.
const pageState = page => page.evaluate(async () => ({ stamp: document.querySelector('meta[name="app-build"]')?.content ?? "", ready: window.__bbReady === true, home: window.__bb?.mode === "home", version: (await window.Capacitor.Plugins.CapacitorUpdater.current()).bundle.version }));
/** a page state (pageState) is the page of bundle `id`: its own stamp and the plugin's current bundle both name it, and it is ready at home */
const switchedTo = (state, id) => [state.stamp, state.version].every(v => v?.endsWith(`-${VERSIONS[id]}`)) && state.ready && state.home;
// SPEC-094: a bundle of version `id` that the plugin finished downloading and does not run
const downloaded = (page, id) => page.evaluate(async v => (await window.Capacitor.Plugins.CapacitorUpdater.list()).bundles.some(b => b.version?.endsWith(`-${v}`) && ["pending", "success"].includes(b.status)), VERSIONS[id]);
/** the stamps of the pages that hid the native splash since the app started, in order (the test build's patchSplash) */
const splashHiders = page => page.evaluate(() => (sessionStorage.getItem("smoke-splash") ?? "").split(",").filter(Boolean));
/** SPEC-097: the home note of a waiting bundle is drawn (the page is the old bundle's, at home) */
const noteShown = page => page.evaluate(() => window.__bb?.mode === "home" && window.__bb.hudRects.some(h => h.id === "home:update"));
/** the kid's tap on the note: the page reloads into the bundle, so a context that goes away under the call is the expected end of it */
const pressNote = page => page.evaluate(() => window.__bb.tapButton("home:update")).catch(() => { /* the WebView reloaded under the call */ });
/** bundle `id` is downloaded and, over the home screen's safe moments, nothing switches to it (SPEC-094): the same bundle still runs; the home note shows (SPEC-097) and the tap on it starts the bundle */
async function downloadedThenPressed(ctx, id, was) {
  await until(ctx, FAIL_MS, page => downloaded(page, id));
  await pause(10_000);   // the home screen has had its safe moments: the old way would have reloaded by now
  smoke.must((await current(ctx.page)).id === was && !(await pageState(ctx.page)).stamp.endsWith(`-${VERSIONS[id]}`), `the page changed to ${id} in the session that downloaded it: the update reloaded under the kid`);
  await until(ctx, FAIL_MS, noteShown);
  await pressNote(ctx.page);
}
const failedBundles = page => page.evaluate(async () => (await window.Capacitor.Plugins.CapacitorUpdater.list()).bundles.filter(b => b.status === "error").map(b => b.version));
const errorLog = page => page.evaluate(async () => (await window.Capacitor.Plugins.Preferences.get({ key: "bebebe-errors" })).value ?? "");
const manifestAsked = (server, phase) => server.requests.some(r => r === `${phase} ${MANIFEST_PATH}`);
const zipsAsked = (server, phase) => server.requests.filter(r => r.startsWith(`${phase} `) && r.endsWith(".zip"));

/** the lines of a logcat that tell what the updater did: the plugin, the page's console, the WebView's own refusals */
const updaterLines = text => text.split("\n").filter(l => /CapgoUpdater|Capacitor\/Console|chromium|cr_WebViewApkApp|AndroidRuntime|FATAL/.test(l)).join("\n");

/** the type says the Network Information API does not work (a working one reports wifi, ethernet, cellular, ...) */
const networkBroken = type => !type || ["unknown", "none"].includes(type);

const checksOf = server => [
  ...smoke.CHECKS.filter(c => ["bridge", "ready", "home", "native-save"].includes(c.id)),
  { id: "network-type", what: "SPEC-082: the emulator's WebView reports a network type (navigator.connection.type), so the Network Information API works on the device; it is printed, with a note that this test build has WIFI_ONLY off",
    run: async ctx => {
      const type = await ctx.page.evaluate(() => navigator.connection?.type);
      const { BACKGROUND_NETWORKS } = await import(pathToFileURL(path.join(ROOT, "src", "core", "deploy.js")).href);
      console.log(`app-update-smoke: navigator.connection.type = ${type ?? "missing"}; test build: WIFI_ONLY off (the shipped app downloads on ${BACKGROUND_NETWORKS.join(" or ")} only)`);
      smoke.must(!networkBroken(type), `navigator.connection.type is ${type ?? "missing"}: the API does not work on this device, the shipped rule could never allow a download`);
    } },
  { id: "bad-signature", what: "a manifest signed by another key is fetched and refused: nothing is downloaded, the app stays on its built-in files, the error log says so",
    run: async ctx => {
      server.setPhase("C");
      await smoke.relaunch(ctx);
      await until(ctx, FAIL_MS, () => manifestAsked(server, "C"));
      await pause(10_000);
      smoke.must(zipsAsked(server, "C").length === 0, "the bundle of a refused manifest was downloaded");
      smoke.must((await current(ctx.page)).id === "builtin", "the app left its built-in files");
      await until(ctx, 30_000, async page => /signature was refused/.test(await errorLog(page)));
    } },
  { id: "switch", what: "a signed bundle B is downloaded in the background and the page does not reload at the home screen; the home note appears, a tap on it starts B (the splash was hidden by B's page last); the save is kept, the origin is the same, and it stays (notifyAppReady reached the plugin)",
    run: async ctx => {
      server.setPhase("B");
      await smoke.relaunch(ctx);   // the built-in page A is running; the check finds B and downloads it
      await downloadedThenPressed(ctx, "B", "builtin");
      await until(ctx, FAIL_MS + smoke.READY_MS, async page => switchedTo(await pageState(page), "B"));
      const hid = await splashHiders(ctx.page);
      smoke.must(hid.length > 1 && hid.at(-1).endsWith(`-${VERSIONS.B}`) && hid.slice(0, -1).every(s => !s.endsWith(`-${VERSIONS.B}`)), `the splash was hidden by ${hid.join(" then ")}: the old page, then B's expected`);
      console.log(`app-update-smoke: the splash was hidden by ${hid.join(" then ")}`);
      smoke.must(await ctx.page.evaluate(() => location.origin) === APP_ORIGIN, "the bundle runs on another origin");
      await smoke.savedCoins(ctx.page);
      await pause(STAYS_MS);   // longer than READY_WAIT: a bundle that never said it was ready would be rolled back by now
      smoke.must((await current(ctx.page)).version?.endsWith(`-${VERSIONS.B}`), "bundle B was rolled back although the home screen drew");
    } },
  { id: "rollback", what: "a bundle whose boot throws is rolled back by the plugin after READY_WAIT, the rollback is in the error log, the save is kept, and the bundle is not tried again",
    run: async ctx => {
      server.setPhase("D");
      await smoke.relaunch(ctx);   // starts bundle B; its check finds D and downloads it, the note waits for the tap
      await downloadedThenPressed(ctx, "D", (await current(ctx.page)).id);
      await until(ctx, FAIL_MS, async page => (await failedBundles(page)).some(v => v.endsWith(`-${VERSIONS.D}`)));
      await until(ctx, smoke.READY_MS, page => page.evaluate(() => window.__bbReady === true));
      smoke.must(!(await current(ctx.page)).version?.endsWith(`-${VERSIONS.D}`), "the broken bundle is still the running one");
      await smoke.savedCoins(ctx.page);
      await until(ctx, 30_000, async page => /rolled back/.test(await errorLog(page)));
      const asked = zipsAsked(server, "D").length;
      await smoke.relaunch(ctx);
      await until(ctx, FAIL_MS, () => server.requests.filter(r => r === `D ${MANIFEST_PATH}`).length >= 2);
      await pause(10_000);
      smoke.must(zipsAsked(server, "D").length === asked, "the rolled-back bundle was downloaded again");
    } },
  { id: "no-crash", what: "the app never crashed during the whole run: logcat has no FATAL EXCEPTION of its package (a restart after the system's Google-services kill is the only restart the smoke accepts)",
    run: async ctx => smoke.must(!smoke.crashed.test((await smoke.sh(ctx.device, "logcat -d", 60_000)).toString()), "a FATAL EXCEPTION of the app is in logcat") },
  { id: "no-cloud", what: "the updater plugin never talked to its cloud (Capgo): logcat of the whole run names no capgo address — the plugin's addresses are empty in capacitor.config.json, tests/core/app-updater-config.test.mjs pins them",
    run: async ctx => {
      const log = (await smoke.sh(ctx.device, "logcat -d", 60_000)).toString();
      const hit = log.split("\n").find(l => /https?:\/\/[^\s"']*capgo\.(app|dev)/i.test(l));
      smoke.must(!hit, `a Capgo address in logcat: ${String(hit).replace(/^.{0,40}/, "").slice(0, 120)}`);
    } }
];

async function main(dir) {
  const server = await startServer(path.join(dir, "serve"));
  const setup = async ctx => {
    await smoke.startApp(ctx.device);
    await smoke.attachReady(ctx, page => page.waitForFunction(() => document.readyState === "complete", null, { timeout: smoke.STEP_MS }));
  };
  // what the run kept for a failure (green or red, a few KB): the updater's logcat lines, the app's own error log and the requests the manifest server saw
  const out = path.join(ROOT, "smoke-out");
  const teardown = async device => {
    fs.mkdirSync(out, { recursive: true });
    const log = updaterLines((await smoke.sh(device, "logcat -d", 60_000)).toString());
    fs.writeFileSync(path.join(out, "app-update-evidence.txt"), `server requests:\n${server.requests.join("\n")}\n\nupdater logcat:\n${log}\n`);
  };
  try { await smoke.execute({ name: "app-update-smoke", checks: checksOf(server), setup, teardown, out }); } finally { await server.close(); }
}

if (require.main === module) {
  const [cmd, dir] = process.argv.slice(2);
  const run = async () => {
    if (cmd === "prepare") { if (!dir) throw new Error("usage: app-update-smoke.js prepare <dir outside the repo>"); await prepare(path.resolve(dir)); console.log("app-update-smoke: test build, bundles B C D prepared"); return; }
    if (cmd === "configure") {
      const assets = path.join(ROOT, "android", "app", "src", "main", "assets", "capacitor.config.json"), manifest = path.join(ROOT, "android", "app", "src", "main", "AndroidManifest.xml");
      fs.writeFileSync(assets, patchAssetsConfig(fs.readFileSync(assets, "utf8")));
      fs.writeFileSync(manifest, patchManifestXml(fs.readFileSync(manifest, "utf8")));
      console.log("app-update-smoke: test settings written into the synced Android project");
      return;
    }
    if (cmd !== "run" || !dir) throw new Error("usage: app-update-smoke.js prepare <dir> | configure | run <dir>");
    await main(path.resolve(dir));
  };
  run().catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { patchSplash, switchedTo, PORT, VERSIONS, STAYS_MS, updaterLines, until, patchDeploy, patchCsp, patchAssetsConfig, patchManifestXml, prepare, startServer, checksOf, networkBroken };
