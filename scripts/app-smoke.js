// SPEC-054 AC 13: the smoke test of the Android app on an emulator (.github/workflows/android.yml, job `smoke`; the emulator and its adb server are started by the action around this script).
//   node scripts/app-smoke.js
// It installs the debug APK, starts the app, attaches to its WebView with Playwright's Android support (a debug build allows WebView debugging: Capacitor turns `webContentsDebuggingEnabled`
// on by itself for a debuggable app) and runs CHECKS in order, each printing `ok <id>` or `FAIL <id>: <what it checks> — <why>`. Exit 1 on any FAIL; then smoke-out/ holds a screenshot and the logcat
// (the workflow uploads them). tests/core/app-smoke.test.mjs pins the list of checks. The app id is scripts/app-permissions.js's APP_ID (one place). Playwright is loaded inside main(): the core job has no node_modules.
/* global window */   // the checks run in the page (page.evaluate / waitForFunction)
const fs = require("fs");
const path = require("path");
const { current: expectedVersionCode } = require("./app-version");
const { APP_ID } = require("./app-permissions");

const ROOT = path.resolve(__dirname, "..");
const APK = path.join(ROOT, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const OUT = path.join(ROOT, "smoke-out");
const LAUNCH_MS = 120_000, READY_MS = 300_000, STEP_MS = 60_000;   // software GL on a CI emulator is slow: generous

const must = (ok, why) => { if (!ok) throw new Error(why); };
const modeIs = (page, mode) => page.waitForFunction(m => window.__bb && window.__bb.mode === m, mode, { timeout: STEP_MS });
// what the Playwright tests do to start a game without the first-launch screens, and a low picture tier for the software renderer
const quietStart = () => { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; };
async function startQuietly(page) {
  await page.addInitScript(quietStart);
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
}
// the app's start and its WebView as a Playwright page (a debug build allows the debugging); scripts/app-tour.js uses them too
const startApp = device => device.shell(`am start -n ${APP_ID}/.MainActivity`);
const attach = async device => (await device.webView({ pkg: APP_ID }, { timeout: LAUNCH_MS })).page();
// the app started again (after an update or a cleared cache): its WebView is a new page, which the later checks read from ctx
async function relaunch(ctx) {
  await ctx.device.shell(`am force-stop ${APP_ID}`);
  await startApp(ctx.device);
  ctx.page = await attach(ctx.device);
  if (ctx.onAttach) ctx.onAttach(ctx.page);   // (the tour listens to the page's console from here on)
  await startQuietly(ctx.page);
}
const SAVED_COINS = 777;   // what `native-save` stores and the checks after an update and a cleared cache look for
const savedCoins = async page => {
  await page.waitForFunction(c => window.__bb.progress.coins === c, SAVED_COINS, { timeout: STEP_MS });
  await page.waitForFunction(async c => JSON.parse((await window.Capacitor.Plugins.Preferences.get({ key: "bebebe-save" })).value ?? "{}").progress?.coins === c, SAVED_COINS, { timeout: STEP_MS });
};

const CHECKS = [
  { id: "bridge", what: "window.Capacitor.isNativePlatform() is true: the bridge got into the page under our Content Security Policy",
    run: async ({ page }) => must(await page.evaluate(() => window.Capacitor?.isNativePlatform?.() === true), "no native bridge: the app runs as the web build") },
  { id: "ready", fatal: true, what: "the game starts (window.__bbReady) after the first-launch screens are skipped",
    run: ({ page }) => startQuietly(page) },
  { id: "home", what: "the home screen is up (__bb.mode is home)", run: ({ page }) => modeIs(page, "home") },
  // drawn, not only up: the frame recorder (SPEC-048) logs every frame the loop draws
  { id: "home-draws", what: "frames are being drawn on the home screen (__bb.frameLog grows)",
    run: async ({ page }) => {
      await page.evaluate(() => window.__bb.recordFrames(true));
      await page.waitForFunction(() => window.__bb.frameLog.length >= 3, null, { timeout: STEP_MS });
      await page.evaluate(() => window.__bb.recordFrames(false));
    } },
  { id: "native-save", what: "the save is in Capacitor Preferences (the native backend) and not in localStorage",
    run: async ({ page }) => {
      await page.evaluate(c => { window.__bb.progress.coins = c; window.__bb.save.queue(); window.__bb.save.flush(); }, SAVED_COINS);
      await savedCoins(page);
      must(await page.evaluate(() => localStorage.getItem("bebebe-save") === null), "bebebe-save is in localStorage too: the native backend is not in use");
    } },
  // goBack as pinned by tests/native-phone.spec.js: a level card → the map, the map → home
  { id: "map-back", what: "the hardware Back (adb input keyevent 4) on a level card returns to the map, the next Back to the home screen",
    run: async ({ device, page }) => {
      await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.openMap(); b.chooseStop(1); });
      await modeIs(page, "levelCard");
      await device.shell("input keyevent 4");
      await modeIs(page, "map");
      await device.shell("input keyevent 4");
      await modeIs(page, "home");
    } },
  { id: "level", what: "Play opens a level (__bb.startGame(1): mode play)",
    run: async ({ page }) => { await page.evaluate(() => window.__bb.startGame(1)); await modeIs(page, "play"); } },
  // play → pause, pause → play (the home question is pinned by tests/native-phone.spec.js)
  { id: "back", what: "the hardware Back (adb input keyevent 4): from play it pauses, a second Back resumes",
    run: async ({ device, page }) => {
      await device.shell("input keyevent 4");
      await modeIs(page, "pause");
      await device.shell("input keyevent 4");
      await modeIs(page, "play");
    } },
  // AC 5: the save survives an app update (the same APK installed over the app, as the store does) and a cleared cache (the cache, not the data: Settings → Storage → Clear cache)
  { id: "update", what: "installing the APK over the installed app (an update) and starting it again keeps the save: the coins are still there",
    run: async ctx => { await ctx.device.installApk(APK); await relaunch(ctx); await savedCoins(ctx.page); } },
  { id: "clear-cache", what: "clearing the app's cache (run-as rm of cache and code_cache, pm trim-caches) and starting it again keeps the save: the coins are still there",
    run: async ctx => {
      await ctx.device.shell(`am force-stop ${APP_ID}`);
      await ctx.device.shell(`run-as ${APP_ID} sh -c "rm -rf cache code_cache"`);
      await ctx.device.shell("pm trim-caches 999G");
      await relaunch(ctx);
      await savedCoins(ctx.page);
    } },
  { id: "version", what: "the installed versionCode (dumpsys package) is package.json's (major * 10000 + minor * 100 + patch)",
    run: async ({ device }) => {
      const dump = (await device.shell(`dumpsys package ${APP_ID}`)).toString();
      const code = Number(/versionCode=(\d+)/.exec(dump)?.[1]);
      must(code === expectedVersionCode(), `installed versionCode ${code}, package.json says ${expectedVersionCode()}`);
    } }
];

// runs the checks in order (`say` prints a line: the tour also keeps it in its log); a failed fatal one (the game never started) ends the run → the FAIL lines
async function runChecks(ctx, checks = CHECKS, say = console.log) {
  const failed = [];
  for (const c of checks) {
    try {
      await c.run(ctx);
      say(`ok ${c.id}`);
    } catch (e) {
      const why = String(e.message || e).split("\n")[0];
      say(`FAIL ${c.id}: ${c.what} — ${why}`);
      failed.push(c.id);
      if (c.fatal) break;
    }
  }
  return failed;
}

// a screenshot and the logcat for the failed run (each best effort: the device may be gone)
async function keepEvidence(device, out = OUT) {
  fs.mkdirSync(out, { recursive: true });
  await device.screenshot({ path: path.join(out, "screen.png") }).catch(e => console.log("no screenshot: " + e.message));
  await device.shell("logcat -d").then(b => fs.writeFileSync(path.join(out, "logcat.txt"), b)).catch(e => console.log("no logcat: " + e.message));
}

// the run both scripts share: the first device, the APK installed, `setup(ctx)` (the smoke attaches here, the tour in its first check), the checks, the evidence (always for the tour), the exit code
async function execute({ name, checks, out = OUT, say = console.log, always = false, extra = () => ({}), setup = async () => {} }) {
  const { _android: android } = require("@playwright/test");
  const [device] = await android.devices();
  must(device, "FAIL launch: no Android device or emulator is connected");
  let failed = ["launch"];
  try {
    await device.installApk(APK);
    const ctx = { device, page: null, ...extra(device) };
    await setup(ctx);
    failed = await runChecks(ctx, checks, say);
  } catch (e) {
    say(`FAIL launch: the app did not install, start or attach to its WebView — ${String(e.message || e).split("\n")[0]}`);
  }
  if (failed.length || always) await keepEvidence(device, out);
  await device.close();
  if (failed.length) process.exit(1);
  console.log(`${name}: all checks passed`);
}

const main = () => execute({ name: "app-smoke", checks: CHECKS, setup: async ctx => { await startApp(ctx.device); ctx.page = await attach(ctx.device); } });

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

module.exports = { CHECKS, STEP_MS, READY_MS, must, modeIs, quietStart, startQuietly, startApp, attach, relaunch, runChecks, execute };
