// SPEC-054 AC 2 / 4: the game inside the Android app (Capacitor's WebView). There the bridge puts `Capacitor` on the window before the page's scripts run;
// these tests fake it with an init script (src/client/native.js is the one place that reads it).
const { test, expect } = require("./pw");
const { openGame, openGameHttp, reloadGame, fakeBridge, fakePreferences } = require("./helpers");
const { browserArgs } = require("./test-env");

// (the browser lets a page play without a gesture, as the app's WebView does: SPEC-097 AC 11)
test.use({ serviceWorkers: "allow", launchOptions: { args: [...browserArgs(), "--autoplay-policy=no-user-gesture-required"] } });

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
  await fakeBridge(page);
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
  await fakeBridge(page);
  await openGameHttp(page);
  expect(await page.evaluate(() => window.__swRegister)).toEqual([]);
});

test("AC 4: native unregisters a worker an earlier version registered", async ({ page }) => {
  await openGameHttp(page, { clearStorage: false });
  await page.evaluate(() => navigator.serviceWorker.ready);
  expect(await page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length))).toBe(1);
  await fakeBridge(page);
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true);
  await expect.poll(() => page.evaluate(() => navigator.serviceWorker.getRegistrations().then(r => r.length)), { timeout: 10_000 }).toBe(0);
});

// ---------- AC 5: the native save backend (Capacitor Preferences) ----------
const withPreferences = (page, opts = {}) => fakeBridge(page, [fakePreferences, { dead: false, ...opts }]);
const prefs = page => page.evaluate(() => JSON.parse(sessionStorage.getItem("prefs") || "{}"));
const localKeys = (page, prefix = "bebebe-save") => page.evaluate(p => Object.keys(localStorage).filter(k => k.startsWith(p)), prefix);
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

test("AC 5: writes are handed to the plugin inside the flush — a flush, or a hide, followed at once by a reload keeps the last save (the plugin answers late, in order)", async ({ page }) => {
  await withPreferences(page);
  await openGame(page);
  await page.evaluate(() => { window.__prefsDelay = 5000; });
  // two saves in one task, then the page is gone before any answer: with the writes chained on the answers only the first would have been sent
  await Promise.all([page.waitForEvent("load"), page.evaluate(() => {
    window.__bb.progress.coins = 111; window.__bb.save.queue(); window.__bb.save.flush();
    window.__bb.progress.coins = 222; window.__bb.save.queue(); window.__bb.save.flush();
    location.reload();
  })]);
  await page.waitForFunction(() => window.__bbReady === true);
  expect(await coins(page), "the last save survived the reload").toBe(222);
  await page.evaluate(() => { window.__prefsDelay = 5000; });
  await Promise.all([page.waitForEvent("load"), page.evaluate(() => {
    window.__bb.progress.coins = 333; window.__bb.save.queue();   // queued, not flushed: the hide (lifecycle.js onHide) flushes
    window.dispatchEvent(new Event("pagehide"));
    location.reload();
  })]);
  await page.waitForFunction(() => window.__bbReady === true);
  expect(await coins(page), "a hide hands its write over before the page can go").toBe(333);
});

// a valid save text (the loader fills in what it lacks) with the given coins and rev, and a copy of it
const seedLocal = (page, coins, rev) => page.addInitScript(([c, r]) => {
  if (sessionStorage.getItem("seeded")) return;
  sessionStorage.setItem("seeded", "1");
  localStorage.setItem("bebebe-save", JSON.stringify({ version: 1, progress: { coins: c }, ...(r ? { rev: r } : {}) }));
  localStorage.setItem("bebebe-save-backup", "{}");
}, [coins, rev]);

test("AC 5: the first native start moves the WebView's localStorage save into Preferences once and empties the old store (the save and its copies); the next start never moves again", async ({ page }) => {
  await withPreferences(page);
  await seedLocal(page, 555);
  await openGame(page, { clearStorage: false });
  expect(await coins(page), "the old save was moved and is the game's").toBe(555);
  await saveNow(page);
  const p = await prefs(page);
  expect(JSON.parse(p["bebebe-save"]).progress.coins).toBe(555);
  expect(p["native-save-moved"], "the marker").toBe("1");
  expect(await localKeys(page), "the old store holds no save and no copy").toEqual([]);
  // a newer one appearing there later is not moved (the marker is set)
  await page.evaluate(() => localStorage.setItem("bebebe-save", JSON.stringify({ version: 1, progress: { coins: 999 }, rev: 500 })));
  await reloadGame(page);
  expect(await coins(page)).toBe(555);
});

test("AC 5: a Preferences save is never overwritten by an older localStorage one (and the older one is gone)", async ({ page }) => {
  await withPreferences(page);
  await page.addInitScript(() => { if (!sessionStorage.getItem("prefs")) sessionStorage.setItem("prefs", JSON.stringify({ "bebebe-save": JSON.stringify({ version: 1, progress: { coins: 321 }, rev: 9 }) })); });
  await seedLocal(page, 555, 4);
  await openGame(page, { clearStorage: false });
  expect(await coins(page)).toBe(321);
  expect(await localKeys(page)).toEqual([]);
});

test("AC 5: an app with no Preferences plugin keeps localStorage as its store, like the web", async ({ page }) => {
  await fakeBridge(page);
  await openGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 444; window.__bb.save.queue(); window.__bb.save.flush(); });
  expect(JSON.parse(await page.evaluate(() => localStorage.getItem("bebebe-save"))).progress.coins).toBe(444);
  expect(await page.evaluate(() => window.__bb.save.info.noSave)).toBe(false);
});

test("AC 5: a plugin that never answers — the game still starts and plays from memory: the stale localStorage save is not played, nothing is written to it, and the 'progress isn't saved' note is due", async ({ page }) => {
  test.setTimeout(90_000);
  await withPreferences(page, { dead: true });
  await page.addInitScript(() => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1"); localStorage.setItem("bebebe-save", JSON.stringify({ version: 1, progress: { coins: 5 }, rev: 3 })); } });
  const errors = await openGame(page, { clearStorage: false });
  const text = await page.evaluate(() => localStorage.getItem("bebebe-save"));
  await page.evaluate(() => { window.__bb.progress.coins = 444; window.__bb.save.queue(); window.__bb.save.flush(); });
  const info = await page.evaluate(() => window.__bb.save.info);
  expect([info.noSave, info.saveOff, info.notes.includes("noSave") || info.shown.includes("noSave")]).toEqual([true, true, true]);
  expect(await page.evaluate(() => window.__bb.progress.coins), "the game plays from memory: not the stale 5 coins, and the new coins stay in memory").toBe(444);
  expect(await page.evaluate(() => localStorage.getItem("bebebe-save")), "the old text is untouched").toBe(text);
  expect(await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-"))), "nothing new is written").toEqual(["bebebe-save"]);
  expect(errors).toEqual([]);
});

// "Erase all data on this device" (grown-ups page): the app's store AND the WebView's old one
test("AC 5: Erase all data in the app removes every bebebe-* key and every old key from localStorage and from Preferences — the move marker and the erase marker (SPEC-071) excepted", async ({ page }) => {
  await withPreferences(page);
  await seedLocal(page, 555);
  await openGame(page, { clearStorage: false });
  await page.evaluate(() => { for (const k of ["bebebe-progress", "bebebe-outfits", "bebebe-names", "bebebe-lang", "bebebe-save"]) localStorage.setItem(k, "{}"); });   // an old tab's keys, and a save that came back
  await saveNow(page);
  await page.evaluate(async () => { await (await import("./src/client/save.js")).eraseAll(); });
  expect(await localKeys(page, "bebebe-"), "nothing of the game is left in localStorage").toEqual([]);
  expect(Object.keys(await prefs(page)).sort()).toEqual(["bebebe-save-erased", "native-save-moved"]);
  await reloadGame(page);
  expect(await coins(page), "a fresh game: the erased save does not come back").not.toBe(555);
});

// SPEC-061 AC 4: the highest `issued` of a game-update manifest the app accepted is kept in the native store under a key with no bebebe-* name, so "Erase all data" keeps it and an erase can never reopen a replay
test("SPEC-061: the accepted issued of the game updates is kept in Preferences outside the bebebe-* keys — Erase all data keeps it, and a reload reads it back", async ({ page }) => {
  await withPreferences(page);
  await openGame(page);
  const save = fn => page.evaluate(async f => { const m = await import("./src/client/save.js"); return { set: () => m.setAcceptedIssued(7000), get: () => m.acceptedIssued(), erase: () => m.eraseAll() }[f](); }, fn);
  expect(await save("get"), "nothing accepted yet").toBe(0);
  await save("set");
  expect((await prefs(page))["native-update-issued"]).toBe("7000");
  expect(await save("get")).toBe(7000);
  await save("erase");
  expect(Object.keys(await prefs(page)).sort(), "the erase removed every bebebe-* key and left this one").toEqual(["bebebe-save-erased", "native-save-moved", "native-update-issued"]);
  await reloadGame(page);
  expect(await save("get"), "after a reload").toBe(7000);
});

// SPEC-061 AC 6: the app waits for savesSettled() before it switches bundle or installs an update: it is the backend's answer to the last write (the bridge's calls answer late), not the flush's return
test("SPEC-061: savesSettled() resolves when the plugin has answered the last write, not when the write was only handed over", async ({ page }) => {
  await withPreferences(page);
  await openGame(page);
  const waited = await page.evaluate(async () => {
    window.__prefsDelay = 300;
    window.__bb.progress.coins += 1; window.__bb.save.queue();
    const t0 = performance.now();
    await (await import("./src/client/save.js")).savesSettled();
    return performance.now() - t0;
  });
  expect(waited, "it waited for the plugin's answer (300 ms)").toBeGreaterThan(250);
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
  walk(path.join(ROOT, "node_modules", "@capgo", "capacitor-updater", "android"));   // SPEC-061: the updater plugin (its Play in-app update library's own manifest is merged by gradle: android.yml checks the merged one)
  expect(manifests.length, "the app, @capacitor/android, @capacitor/app, @capacitor/preferences, @capgo/capacitor-updater").toBeGreaterThanOrEqual(5);
  for (const m of manifests) expect(disallowed(fs.readFileSync(m, "utf8")), path.relative(ROOT, m)).toEqual([]);
  expect(permissionsOf(fs.readFileSync(manifests[0], "utf8"))).toEqual(["android.permission.INTERNET"]);
});

// SPEC-061 AC 4: the updater plugin's licence is the one THIRD_PARTY_LICENSES.md says (MPL-2.0: its files stay as they are, built into the app unchanged), and node_modules has the pinned version
test("SPEC-061 AC 4: @capgo/capacitor-updater in node_modules is the pinned version under MPL-2.0", async () => {
  const fs = require("fs"), path = require("path"), { ROOT } = require("./helpers");
  const installed = JSON.parse(fs.readFileSync(path.join(ROOT, "node_modules/@capgo/capacitor-updater/package.json"), "utf8"));
  expect(installed.license).toBe("MPL-2.0");
  expect(installed.version).toBe(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).devDependencies["@capgo/capacitor-updater"]);
});

// ---------- the debug door of the Full game (SPEC-045's "test" source) is shut in the store app ----------
test("AC 2: with the purchase enforced, a 'test' Full-game record counts on the web but never in the app (a store app accepts only the store's)", async ({ page }) => {
  const probe = () => page.evaluate(async () => {
    const b = window.__bb, save = await import("./src/client/save.js");
    b.CFG.MONETIZATION.enforce = true;   // a fresh page per test: nothing to restore
    const set = b.entitlement.set("full", "test");
    save.setEntitlementField("full", "test", 1);   // a record planted straight into the save, as an old build or an edited file would
    return { set, value: b.entitlement.value, source: b.entitlement.info.source, canHost: b.entitlement.canHost() };
  });
  await openGame(page);
  expect(await probe(), "the web: the debug door is open").toEqual({ set: true, value: "full", source: "test", canHost: true });
  await page.close();
  const app = await page.context().newPage();
  await fakeBridge(app);
  await openGame(app);
  expect(await app.evaluate(async () => {
    const b = window.__bb, save = await import("./src/client/save.js");
    b.CFG.MONETIZATION.enforce = true;
    const set = b.entitlement.set("full", "test");
    save.setEntitlementField("full", "test", 1);
    return { set, value: b.entitlement.value, source: b.entitlement.info.source, canHost: b.entitlement.canHost() };
  }), "the app: refused, and a planted record is no Full game").toEqual({ set: false, value: "free", source: null, canHost: false });
});

// ---------- SPEC-097 AC 3: a game update waits for the kid's button on the home screen ----------
const updateNote = page => page.evaluate(() => { const b = window.__bb; return { hud: b.hudRects.find(h => h.id === "home:update")?.text ?? null, button: b.buttonRects.some(r => r.id === "home:update"), mode: b.mode }; });
test("SPEC-097 AC 3: a verified bundle that waits shows the home note (the web's words), only on the home screen; its tap starts the update, once; no bundle, no note", async ({ page }) => {
  await fakeBridge(page);
  const errors = await openGame(page);
  await page.waitForFunction(() => window.__bb.hudRects.some(h => h.id === "home:title"));
  expect((await updateNote(page)).hud, "nothing waits: no note").toBeNull();
  await page.evaluate(() => window.__bb.setAppUpdateWaiting(true));
  await page.waitForFunction(() => window.__bb.hudRects.some(h => h.id === "home:update"));
  expect(await updateNote(page)).toEqual({ hud: "A new version is ready — tap to update", button: true, mode: "home" });
  await page.evaluate(() => { window.__bb.mode = "map"; });
  await page.waitForFunction(() => window.__bb.mode === "map" && !window.__bb.hudRects.some(h => h.id === "home:update"), null, { timeout: 5000 });   // not on the map
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await page.waitForFunction(() => window.__bb.buttonRects.some(r => r.id === "home:update"));
  await page.evaluate(() => window.__bb.tapButton("home:update"));
  // this bridge has no updater plugin: the press reaches the update path and says "later" (the core tests drive the switch itself)
  expect(await page.evaluate(() => window.__bb.appUpdateHome)).toMatchObject({ phase: "failed", why: "later" });
  expect(await page.evaluate(() => window.__bb.appUpdateNow), "the online refusal screen's own view is not touched").toMatchObject({ phase: "idle" });
  await page.waitForFunction(() => window.__bb.hudRects.some(h => h.id === "home:update" && h.text === "Didn't work — tap to try again"));   // the note says so (a hint, not silence)
  await page.evaluate(() => window.__bb.setAppUpdateWaiting(null));
  await page.waitForFunction(() => !window.__bb.hudRects.some(h => h.id === "home:update"));
  expect(errors).toEqual([]);
});

// ---------- SPEC-097 AC 11: the music starts with the home screen in the app ----------
test("SPEC-097 AC 11: in the app the audio engine starts at boot, with no gesture: the theme really plays; Music off means no theme (also after a restart)", async ({ page }) => {
  await fakeBridge(page);
  const errors = await openGame(page);
  await page.waitForFunction(() => window.__bb.audioContext() !== null, null, { timeout: 10_000 });
  await page.waitForFunction(() => window.__bb.audio.track === "theme" && window.__bb.audio.music.playing >= 1, null, { timeout: 20_000 });
  await page.evaluate(() => window.__bb.tapButton("home:music"));   // the Music switch off
  await page.waitForFunction(() => window.__bb.audio.track === null && window.__bb.audio.music.playing === 0, null, { timeout: 10_000 });
  await reloadGame(page);   // the app starts again with the music off: the engine runs, the theme does not start
  await page.waitForFunction(() => window.__bb.audioContext() !== null, null, { timeout: 10_000 });
  await page.waitForTimeout(1500);
  expect(await page.evaluate(() => [window.__bb.audio.track, window.__bb.audio.music.playing]), "Music off: no theme").toEqual([null, 0]);
  expect(errors).toEqual([]);
});
test("SPEC-097 AC 11: on the web nothing starts before a gesture", async ({ page }) => {
  await openGame(page);
  await page.waitForTimeout(1000);
  expect(await page.evaluate(() => window.__bb.audioContext()), "the web: nothing before a gesture").toBeNull();
});
