// SPEC-054 AC 13: the smoke test of the Android app on an emulator (.github/workflows/android.yml, job `smoke`; the emulator and its adb server are started by the action around this script).
//   node scripts/app-smoke.js
// It installs the debug APK, starts the app, attaches to its WebView with Playwright's Android support (a debug build allows WebView debugging: Capacitor turns `webContentsDebuggingEnabled`
// on by itself for a debuggable app) and runs CHECKS in order, each printing `ok <id>` or `FAIL <id>: <what it checks> — <why>`. Exit 1 on any FAIL; then smoke-out/ holds a screenshot and the logcat
// (the workflow uploads them). tests/core/app-smoke.test.mjs pins the list of checks. Playwright is loaded inside main(): the core job has no node_modules.
/* global window */   // the checks run in the page (page.evaluate / waitForFunction)
const fs = require("fs");
const path = require("path");
const { current: expectedVersionCode } = require("./app-version");

const ROOT = path.resolve(__dirname, "..");
const PKG = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8")).appId;
const APK = path.join(ROOT, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const OUT = path.join(ROOT, "smoke-out");
const LAUNCH_MS = 120_000, READY_MS = 300_000, STEP_MS = 60_000;   // software GL on a CI emulator is slow: generous

const must = (ok, why) => { if (!ok) throw new Error(why); };
const modeIs = (page, mode) => page.waitForFunction(m => window.__bb && window.__bb.mode === m, mode, { timeout: STEP_MS });
// what the Playwright tests do to start a game without the first-launch screens, and a low picture tier for the software renderer
const quietStart = () => { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; };

const CHECKS = [
  { id: "bridge", what: "window.Capacitor.isNativePlatform() is true: the bridge got into the page under our Content Security Policy",
    run: async ({ page }) => must(await page.evaluate(() => window.Capacitor?.isNativePlatform?.() === true), "no native bridge: the app runs as the web build") },
  { id: "ready", fatal: true, what: "the game starts (window.__bbReady) after the first-launch screens are skipped",
    run: async ({ page }) => {
      await page.addInitScript(quietStart);
      await page.reload();
      await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    } },
  { id: "home", what: "the home screen is up (__bb.mode is home)", run: ({ page }) => modeIs(page, "home") },
  { id: "native-save", what: "the save is in Capacitor Preferences (the native backend) and not in localStorage",
    run: async ({ page }) => {
      await page.evaluate(() => { window.__bb.progress.coins = 777; window.__bb.save.queue(); window.__bb.save.flush(); });
      await page.waitForFunction(async () => {
        const { value } = await window.Capacitor.Plugins.Preferences.get({ key: "bebebe-save" });
        return !!value && JSON.parse(value).progress.coins === 777;
      }, null, { timeout: STEP_MS });
      must(await page.evaluate(() => localStorage.getItem("bebebe-save") === null), "bebebe-save is in localStorage too: the native backend is not in use");
    } },
  { id: "level", what: "Play opens a level (__bb.startGame(1): mode play)",
    run: async ({ page }) => { await page.evaluate(() => window.__bb.startGame(1)); await modeIs(page, "play"); } },
  // goBack as pinned by tests/native-phone.spec.js: play → pause, pause → play (the level card → map and the home question are pinned there too)
  { id: "back", what: "the hardware Back (adb input keyevent 4): from play it pauses, a second Back resumes",
    run: async ({ device, page }) => {
      await device.shell("input keyevent 4");
      await modeIs(page, "pause");
      await device.shell("input keyevent 4");
      await modeIs(page, "play");
    } },
  { id: "version", what: "the installed versionCode (dumpsys package) is package.json's (major * 10000 + minor * 100 + patch)",
    run: async ({ device }) => {
      const dump = (await device.shell(`dumpsys package ${PKG}`)).toString();
      const code = Number(/versionCode=(\d+)/.exec(dump)?.[1]);
      must(code === expectedVersionCode(), `installed versionCode ${code}, package.json says ${expectedVersionCode()}`);
    } }
];

// runs the checks in order; a failed fatal one (the game never started) ends the run → the FAIL lines
async function runChecks(ctx) {
  const failed = [];
  for (const c of CHECKS) {
    try {
      await c.run(ctx);
      console.log(`ok ${c.id}`);
    } catch (e) {
      const why = String(e.message || e).split("\n")[0];
      console.log(`FAIL ${c.id}: ${c.what} — ${why}`);
      failed.push(c.id);
      if (c.fatal) break;
    }
  }
  return failed;
}

// a screenshot and the logcat for the failed run (each best effort: the device may be gone)
async function keepEvidence(device) {
  fs.mkdirSync(OUT, { recursive: true });
  await device.screenshot({ path: path.join(OUT, "screen.png") }).catch(e => console.log("no screenshot: " + e.message));
  await device.shell("logcat -d").then(b => fs.writeFileSync(path.join(OUT, "logcat.txt"), b)).catch(e => console.log("no logcat: " + e.message));
}

async function main() {
  const { _android: android } = require("@playwright/test");
  const [device] = await android.devices();
  must(device, "FAIL launch: no Android device or emulator is connected");
  let failed = ["launch"];
  try {
    await device.installApk(APK);
    await device.shell(`am start -n ${PKG}/.MainActivity`);
    const webView = await device.webView({ pkg: PKG }, { timeout: LAUNCH_MS });
    failed = await runChecks({ device, page: await webView.page() });
  } catch (e) {
    console.log(`FAIL launch: the app did not start or its WebView cannot be debugged — ${String(e.message || e).split("\n")[0]}`);
  }
  if (failed.length) await keepEvidence(device);
  await device.close();
  if (failed.length) process.exit(1);
  console.log("app-smoke: all checks passed");
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

module.exports = { CHECKS };
