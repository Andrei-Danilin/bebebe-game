// SPEC-085: the Android app's update bundle, booted the way the app boots it, without an emulator. The real zip (scripts/app-bundle.js build, on the real site build) is unpacked in memory and every request to
// https://localhost (the origin Capacitor serves the app at) is answered from it, with the app's own Content Security Policy enforced (bypassCSP: false) and a fake app bridge.
// "Home screen" is `__bb.mode === "home"` with `__bbReady`: the app keeps window.__bb (installDebug runs there, scripts/app-smoke.js waits for the same mode). The updater must tell the plugin the game is ready
// (notifyAppReady, once) before CFG.APP_UPDATE.READY_WAIT, or the plugin rolls the bundle back; this test waits for it much less than that. The emulator smokes (scripts/app-smoke.js, app-update-smoke.js) stay behind it.
const { test, expect } = require("./pw");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { fakeBridge, fakePreferences, firstRunSkips, softly } = require("./helpers");
const { buildSite } = require("../scripts/site");
const { buildBundle } = require("../scripts/app-bundle");
const { readZip } = require("../scripts/zip-read");
const { metaPolicy, inlineParts, cspHash } = require("../scripts/csp");
const { TYPES } = require("../scripts/serve");
const { ciFont } = require("./ci-font");
const { pathToFileURL } = require("url");

// the config bypasses the policy for the other tests; the app has the one of its index.html
test.use({ bypassCSP: false });

const ORIGIN = "https://localhost";
const VERSION = "0123456789abcdef0123456789abcdef01234567", BUILT = 1780000000;
const SETTLE_MS = 1500;   // a quiet moment after home shows a late violation or a second notifyAppReady
let tmp, files, readyWaitMs;

test.beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-boot-"));
  buildSite({ out: path.join(tmp, "site"), stamp: VERSION });
  const { zip } = await buildBundle({ siteDir: path.join(tmp, "site"), out: path.join(tmp, "bundle"), version: VERSION, built: BUILT });
  files = readZip(fs.readFileSync(zip));
  readyWaitMs = (await import(pathToFileURL(path.join(__dirname, "..", "src", "core", "config.js")).href)).CFG.APP_UPDATE.READY_WAIT * 1000;   // what the plugin gives a bundle before it rolls it back
});
test.afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));
// PW_FONT=ci puts the CI font in a page as an inline style, which the app's CSP refuses (that is what is enforced here)
test.skip(ciFont, "the CI font is an inline style the app's CSP refuses");

// page side, before any script of the page: the bridge's plugins the game calls (Preferences: fakePreferences), and what the test reads back
function fakeApp() {
  window.Capacitor.getPlatform = () => "android";
  window.__app = { ready: 0, violations: [] };
  document.addEventListener("securitypolicyviolation", e => window.__app.violations.push(`${e.violatedDirective} ${e.blockedURI}`));
  const listener = () => Promise.resolve({ remove() {} });
  Object.assign(window.Capacitor.Plugins, {
    SplashScreen: { hide: () => Promise.resolve() },
    App: { exitApp() {}, addListener: listener, getInfo: () => Promise.resolve({ build: "1" }) },
    CapacitorUpdater: {
      notifyAppReady: () => { window.__app.ready++; return Promise.resolve({}); },
      current: () => Promise.resolve({ bundle: { id: "builtin", version: "builtin" } }),
      list: () => Promise.resolve({ bundles: [] }),
      getFailedUpdate: () => Promise.resolve({}),
      addListener: listener,
      getAppUpdateInfo: () => Promise.reject(new Error("no Google Play here"))
    }
  });
}

const outsideHost = url => /^(https?|wss?):/.test(url) && new URL(url).origin !== ORIGIN;
// the page's state: on the home screen, how often the plugin was told the game is ready, the CSP violations so far (a page that is gone or has not started: nothing yet)
const appState = page => page.evaluate(() => ({ home: window.__bbReady === true && window.__bb?.mode === "home", ready: window.__app.ready, violations: window.__app.violations })).catch(() => ({ home: false, ready: 0, violations: [] }));

/**
 * Opens https://localhost/index.html in `page` with every request answered from `served` ({ name → bytes }; 404 for anything else), then waits for home (or a failure) and reads what happened.
 * Requests to any other host are refused (no host is needed to reach home) and listed.
 */
async function bootApp(page, served) {
  const seen = { errors: [], missing: [], outside: new Set() };
  page.on("pageerror", e => seen.errors.push(String(e)));
  // a refused outside host logs "Failed to load resource" with its own url: that is this test's doing (no host is needed), not the bundle's
  page.on("console", m => { if (m.type() === "error" && !outsideHost(m.location().url)) seen.errors.push(`console: ${m.text()} ${m.location().url}`); });
  page.on("request", r => { if (outsideHost(r.url())) seen.outside.add(new URL(r.url()).origin); });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== ORIGIN) return route.abort();
    const name = decodeURIComponent(url.pathname).slice(1) || "index.html", body = served[name];   // the ?v=<hash> of a module is not part of its name
    if (!body) { seen.missing.push(url.pathname); return route.fulfill({ status: 404, body: "not found" }); }
    return route.fulfill({ body, contentType: TYPES[path.extname(name).toLowerCase()] ?? "application/octet-stream" });
  });
  await firstRunSkips(page, { quality: "low" });
  await fakeBridge(page, [fakePreferences, { dead: false }], fakeApp);
  const started = Date.now();
  await page.goto(`${ORIGIN}/index.html`);
  // a poll, not waitForFunction: it also stops at the first error or missing file, so a broken bundle fails at once and not after the whole wait
  let state = await appState(page);
  while (Date.now() - started < readyWaitMs && !(state.home && state.ready > 0) && !seen.errors.length && !seen.missing.length) { await page.waitForTimeout(200); state = await appState(page); }
  const ms = Date.now() - started;
  await page.waitForTimeout(SETTLE_MS);
  return { ...seen, ...(await appState(page)), outside: [...seen.outside], ms, allowed: allowedOrigins(served["index.html"]) };
}

// the origins the app's CSP lets the page connect to besides itself (wss:// sockets and https:// requests of the online servers, the site's update manifest)
const allowedOrigins = html => (/connect-src ([^;]*)/.exec(metaPolicy(html.toString()))?.[1] ?? "").split(" ").filter(v => /^(https|wss):/.test(v)).map(v => new URL(v).origin);

/** what is wrong with a boot, in words ([] = the bundle starts) */
function problems(boot) {
  const out = [];
  if (!boot.home) out.push(`the game did not reach the home screen (waiting at most ${readyWaitMs / 1000} s, and no longer once something failed)`);
  if (boot.ready !== 1) out.push(`notifyAppReady was called ${boot.ready} times, once is right (the plugin rolls the bundle back without it)`);
  for (const v of boot.violations) out.push(`the app's CSP blocked: ${v}`);
  for (const e of boot.errors) out.push(`error: ${e}`);
  for (const m of boot.missing) out.push(`the page asked for ${m} and the bundle does not have it`);
  for (const o of boot.outside) if (!boot.allowed.includes(o)) out.push(`a request left https://localhost for ${o}, which the app's CSP does not allow`);
  return out;
}

test("the bundle boots at https://localhost under the app's CSP", async ({ page }) => {
  const boot = await bootApp(page, files);
  test.info().annotations.push({ type: "boot", description: `${boot.ms} ms from the first request to home and notifyAppReady` });
  console.log(`app bundle boot: home and notifyAppReady after ${boot.ms} ms`);
  expect(problems(boot), "a bundle that starts has nothing wrong with it").toEqual([]);
  expect(boot.allowed.length, "the app's CSP names the hosts it may reach").toBeGreaterThan(0);
});

test("a broken bundle is caught", async ({ context }) => {
  const html = files["index.html"].toString();
  const importMapHash = cspHash(inlineParts(html).scripts.find(text => text.includes('"imports"')));   // without it the browser refuses the import map and "three" cannot be found
  const cases = {
    "a module missing from the zip": [Object.fromEntries(Object.entries(files).filter(([n]) => n !== "src/client/native.js")), ["/src/client/native.js and the bundle does not have it"]],
    "the app's CSP without the hash of the import map": [{ ...files, "index.html": Buffer.from(html.replace(` ${importMapHash}`, "")) }, ["the app's CSP blocked: script-src"]],
    "a module that throws, so boot never reaches notifyAppReady": [{ ...files, "src/client/app-update.js": Buffer.concat([Buffer.from('throw new Error("boom: a module of the bundle throws"); '), files["src/client/app-update.js"]]) }, ["notifyAppReady was called 0 times", "boom: a module of the bundle throws"]]
  };
  const soft = softly();
  for (const [name, [served, want]] of Object.entries(cases)) {
    const page = await context.newPage();
    const found = problems(await bootApp(page, served)).join("; ");
    await page.close();
    soft(found.length > 0, `${name}: the check fails`).toBe(true);
    for (const w of want) soft(found.includes(w), `${name}: it says "${w}", it said: ${found}`).toBe(true);
  }
  soft.done();
});
