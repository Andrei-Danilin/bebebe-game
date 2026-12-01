// SPEC-054 AC 2 / 4: the game inside the Android app (Capacitor's WebView). There the bridge puts `Capacitor` on the window before the page's scripts run;
// these tests fake it with an init script (src/client/native.js is the one place that reads it).
const { test, expect } = require("./pw");
const { openGame, openGameHttp } = require("./helpers");

test.use({ serviceWorkers: "allow" });

const fakeNative = page => page.addInitScript(() => { window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android" }; });
// every worker the page asked for (the spy sits before the game's scripts)
const spyRegister = page => page.addInitScript(() => {
  const register = ServiceWorkerContainer.prototype.register;
  window.__swRegister = [];
  ServiceWorkerContainer.prototype.register = function (...a) { window.__swRegister.push(String(a[0])); return register.apply(this, a); };
});

const FLAGS = "?sim=1&phone=1&standalone=1&server=prod&full=0";
const flags = page => page.evaluate(() => ({ sim: window.__bb.sim().on, phone: window.__bb.phone, standalone: window.__bb.isStandalone(), server: window.__bb.online.serverChoice.name, full: window.__bb.entitlement.info.source }));

test("AC 2: the debug flags (?sim, ?phone, ?standalone, ?server, ?full) work on the web", async ({ page }) => {
  await openGame(page, { query: FLAGS });
  expect(await flags(page)).toEqual({ sim: true, phone: true, standalone: true, server: "prod", full: "test" });
});

test("AC 2: the same flags are ignored when native (Capacitor.isNativePlatform())", async ({ page }) => {
  await fakeNative(page);
  await openGame(page, { query: FLAGS });
  // a desktop page on http://localhost (the dev server): no sim, not a phone, not standalone, the local server, no ?full override
  expect(await flags(page)).toEqual({ sim: false, phone: false, standalone: false, server: "local", full: "beta" });
});

test("AC 4: on the web the service worker is registered", async ({ page }) => {
  await spyRegister(page);
  await openGameHttp(page);
  expect(await page.evaluate(() => window.__swRegister)).toEqual(["sw.js"]);
});

test("AC 4: native never registers it", async ({ page }) => {
  await spyRegister(page);
  await fakeNative(page);
  await openGameHttp(page);
  expect(await page.evaluate(() => window.__swRegister)).toEqual([]);
});

test("AC 4: native unregisters a worker an earlier version registered", async ({ page }) => {
  await openGameHttp(page, { clearStorage: false });
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))).toBe(1);
  await fakeNative(page);
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), { timeout: 10_000 }).toBe(0);
});
