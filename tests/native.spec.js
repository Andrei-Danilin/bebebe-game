// SPEC-054 AC 2 / 4: the game inside the Android app (Capacitor's WebView). There the bridge puts `Capacitor` on the window before the page's scripts run;
// these tests fake it with an init script (src/client/native.js is the one place that reads it).
const { test, expect } = require("./pw");
const { openGame, openGameHttp, reloadGame } = require("./helpers");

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

// ---------- AC 5: the native save backend (Capacitor Preferences) ----------
// A Preferences plugin like Capacitor's ({ key, value } calls, answers after a delay, as the bridge's do). Its store is kept in sessionStorage so it outlives a reload, as the app's SharedPreferences
// outlive the page; `dead`: it never answers.
function fakePreferences({ dead }) {
  const store = () => JSON.parse(sessionStorage.getItem("prefs") || "{}"), put = o => sessionStorage.setItem("prefs", JSON.stringify(o));
  const later = v => (dead ? new Promise(() => {}) : new Promise(r => setTimeout(() => r(v), 20)));
  window.Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { Preferences: {
    get: ({ key }) => later({ value: key in store() ? store()[key] : null }),
    set: ({ key, value }) => { const o = store(); o[key] = value; put(o); return later(); },
    remove: ({ key }) => { const o = store(); delete o[key]; put(o); return later(); },
    keys: () => later({ keys: Object.keys(store()) })
  } } };
}
const withPreferences = (page, opts = {}) => page.addInitScript(fakePreferences, { dead: false, ...opts });
const prefs = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("prefs") || "{}"));
const localKeys = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-save")));
const coins = page => page.evaluate(() => window.__bb.progress.coins);
// write the save now and wait for the plugin to have it
async function saveNow(page) {
  await page.evaluate(() => { window.__bb.save.queue(); window.__bb.save.flush(); });
  await expect.poll(async () => JSON.parse((await prefs(page))["bebebe-save"] ?? "{}").progress?.coins).toBe(await coins(page));
}

test("AC 5: native with Preferences — the game starts, its save goes into the plugin (not localStorage), and a reload reads it back", async ({ page }) => {
  await withPreferences(page);
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 777; });
  await saveNow(page);
  expect(JSON.parse((await prefs(page))["bebebe-save"]).progress.coins).toBe(777);
  expect(await localKeys(page), "no save key in localStorage").toEqual([]);
  await reloadGame(page);
  expect(await coins(page)).toBe(777);
  expect(errors).toEqual([]);
});

// a valid save text (the loader fills in what it lacks) with the given coins and rev
const seedLocal = (page, coins, rev) => page.addInitScript(([c, r]) => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("bebebe-save", JSON.stringify({ version: 1, progress: { coins: c }, ...(r ? { rev: r } : {}) }));
}, [coins, rev]);

test("AC 5: the first native start moves the WebView's localStorage save into Preferences once; the localStorage copy stays; the next start never moves again", async ({ page }) => {
  await withPreferences(page);
  await seedLocal(page, 555);
  await openGame(page, { clearStorage: false });
  expect(await coins(page), "the old save was moved and is the game's").toBe(555);
  await saveNow(page);
  const p = await prefs(page);
  expect(JSON.parse(p["bebebe-save"]).progress.coins).toBe(555);
  expect(p["native-save-moved"], "the marker").toBe("1");
  // the localStorage text is untouched; a newer one appearing there later is not moved (the marker is set)
  await page.evaluate(() => localStorage.setItem("bebebe-save", JSON.stringify({ version: 1, progress: { coins: 999 }, rev: 500 })));
  await reloadGame(page);
  expect(await coins(page)).toBe(555);
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("bebebe-save"))).progress.coins, "localStorage is never written or removed").toBe(999);
});

test("AC 5: a Preferences save is never overwritten by an older localStorage one", async ({ page }) => {
  await withPreferences(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem("prefs")) sessionStorage.setItem("prefs", JSON.stringify({ "bebebe-save": JSON.stringify({ version: 1, progress: { coins: 321 }, rev: 9 }) })); });
  await seedLocal(page, 555, 4);
  await openGame(page, { clearStorage: false });
  expect(await coins(page)).toBe(321);
});

test("AC 5: a plugin that never answers — the game still starts, on localStorage", async ({ page }) => {
  test.setTimeout(60_000);
  await withPreferences(page, { dead: true });
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 444; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("bebebe-save"))).progress.coins).toBe(444);
  expect(errors).toEqual([]);
});

// ---------- AC 5: Android Auto Backup carries the Preferences file ----------
// The file's name is read from the plugin's own source (a plugin that renames its SharedPreferences group fails this test: the backup would miss the save)
test("AC 5: Auto Backup is on and both rule files name exactly the SharedPreferences file @capacitor/preferences writes", async () => {
  const fs = require("fs"), path = require("path"), { ROOT } = require("./helpers");
  const plugin = fs.readFileSync(path.join(ROOT, "node_modules/@capacitor/preferences/android/src/main/java/com/capacitorjs/plugins/preferences/PreferencesConfiguration.java"), "utf8");
  const group = /DEFAULTS\.group = "([^"]+)"/.exec(plugin)?.[1];
  expect(group, "the plugin's default group (its SharedPreferences name)").toBeTruthy();
  expect(fs.readFileSync(path.join(ROOT, "node_modules/@capacitor/preferences/android/src/main/java/com/capacitorjs/plugins/preferences/PreferencesPlugin.java"), "utf8"), "the game never calls configure({ group }), so the default group is the file").toContain("PreferencesConfiguration.DEFAULTS");
  const read = f => fs.readFileSync(path.join(ROOT, "android/app/src/main", f), "utf8");
  const manifest = read("AndroidManifest.xml");
  expect(manifest).toMatch(/android:allowBackup="true"/);
  expect(manifest).toMatch(/android:fullBackupContent="@xml\/backup_rules"/);
  expect(manifest).toMatch(/android:dataExtractionRules="@xml\/data_extraction_rules"/);
  const includes = xml => [...xml.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<include domain="(\w+)" path="([^"]+)"\/>/g)].map(m => `${m[1]}:${m[2]}`);
  const want = [`sharedpref:${group}.xml`];
  expect(includes(read("res/xml/backup_rules.xml")), "Android 11 and older").toEqual(want);
  const ext = read("res/xml/data_extraction_rules.xml");
  expect(ext).toMatch(/<cloud-backup>[\s\S]*<\/cloud-backup>/);
  expect(includes(ext), "Android 12+: cloud backup and device transfer").toEqual([...want, ...want]);
  expect(read("res/xml/backup_rules.xml") + ext, "nothing is excluded: the save is all that is listed").not.toContain("<exclude");
});

// ---------- AC 11: permissions ----------
// gradle merges the app's manifest with the manifest of every library; this reads the sources of those it will merge (what Capacitor's plugins and core declare). The allow-list is the one of
// scripts/app-permissions.js, which android.yml also runs on gradle's merged manifest (the real truth: an AndroidX library can add a permission too)
test("AC 11: the app's manifest and every Capacitor plugin's and core's manifest ask for allowed permissions only (INTERNET)", async () => {
  const fs = require("fs"), path = require("path"), { ROOT } = require("./helpers"), { disallowed, permissionsOf } = require("../scripts/app-permissions");
  const cap = path.join(ROOT, "node_modules", "@capacitor");
  const manifests = [path.join(ROOT, "android/app/src/main/AndroidManifest.xml")];
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== "build" && e.name !== "node_modules") walk(p); } else if (e.name === "AndroidManifest.xml" && p.includes(path.join("src", "main"))) manifests.push(p); } };
  for (const pkg of fs.readdirSync(cap)) {   // a plugin keeps its Android code in <pkg>/android, @capacitor/android is that folder itself
    const dir = pkg === "android" ? path.join(cap, pkg) : path.join(cap, pkg, "android");
    if (fs.existsSync(dir)) walk(dir);
  }
  expect(manifests.length, "the app, @capacitor/android, @capacitor/app, @capacitor/preferences").toBeGreaterThanOrEqual(4);
  for (const m of manifests) expect(disallowed(fs.readFileSync(m, "utf8")), path.relative(ROOT, m)).toEqual([]);
  expect(permissionsOf(fs.readFileSync(manifests[0], "utf8"))).toEqual(["android.permission.INTERNET"]);
});
