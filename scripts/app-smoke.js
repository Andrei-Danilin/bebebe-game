// SPEC-054 AC 13: the smoke test of the Android app on an emulator (.github/workflows/android.yml, job `smoke`; the emulator and its adb server are started by the action around this script).
//   node scripts/app-smoke.js
// It installs the debug APK, starts the app, attaches to its WebView with Playwright's Android support (a debug build allows WebView debugging: Capacitor turns `webContentsDebuggingEnabled`
// on by itself for a debuggable app) and runs CHECKS in order, each printing `ok <id>` or `FAIL <id>: <what it checks> — <why>`. Exit 1 on any FAIL; then smoke-out/ holds a screenshot and the logcat
// (the workflow uploads them). tests/core/app-smoke.test.mjs pins the list of checks. The app id is scripts/app-permissions.js's APP_ID (one place). Playwright is loaded inside main(): the core job has no node_modules.
/* global window, document */   // the checks run in the page (page.evaluate / waitForFunction)
const fs = require("fs");
const path = require("path");
const { current: expectedVersionCode } = require("./app-version");
const { APP_ID } = require("./app-permissions");
const { pause } = require("./cli");

const ROOT = path.resolve(__dirname, "..");
const APK = path.join(ROOT, "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk");
const OUT = path.join(ROOT, "smoke-out");
const LAUNCH_MS = 120_000, READY_MS = 300_000, STEP_MS = 60_000;   // software GL on a CI emulator is slow: generous

const SETTLE_MS = 15_000, ATTACHES = 3;   // the quiet the device gets after boot; how often a start that does not attach is tried (the first start and two more)

const must = (ok, why) => { if (!ok) throw new Error(why); };
// every wait on the device has a limit: a hang is a FAIL line of the step within minutes (the step is on the error), never the job's cancel
function bounded(promise, ms, step, what) {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error(`${what} timed out after ${Math.round(ms / 1000)} s`), { step })), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}
const sh = (device, cmd, ms = 30_000) => bounded(device.shell(cmd), ms, "adb", `adb shell ${cmd.split(" ")[0]}`);
const modeIs = (page, mode) => page.waitForFunction(m => window.__bb && window.__bb.mode === m, mode, { timeout: STEP_MS });
// The hardware Back (adb input keyevent 4) once the game is not waiting for the pictures of a screen change. In that wait (up to LOOK.ART_WAIT, 0.6 s) a key goes to nothing by design (SPEC-048 AC 3,
// artHolding: no double press into the next screen), so a Back sent at once after a change was lost on a slow emulator and the mode stayed (SPEC-115). `holding` is true from the change itself.
async function pressBack(device, page) {
  await page.waitForFunction(() => !window.__bb.artInfo.holding, null, { timeout: STEP_MS });
  await sh(device, "input keyevent 4");
}
const waitReady = page => page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
// what the Playwright tests do to start a game without the first-launch screens, and a low picture tier for the software renderer
const quietStart = () => { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; };
async function startQuietly(page) {
  await page.addInitScript(quietStart);
  await page.reload();
  await waitReady(page);
}
// the quiet start on ctx.page: a reload can swap the WebView's page target and close the old page (and the new page has no init script), so a failed try attaches again and starts over —
// ATTACHES tries, each retry on the log; a check never holds a page across it (it reads ctx.page afterwards)
async function quietly(ctx) {
  for (let n = 1; ; n++) {
    try { await startQuietly(ctx.page); return; } catch (e) {
      if (n >= ATTACHES) throw e;
      ctx.say(`quiet start try ${n} failed (${String(e.message || e).split("\n")[0]}); attaching again`);
      ctx.page = await attach(ctx.device);
      if (ctx.onAttach) ctx.onAttach(ctx.page);
    }
  }
}
// the app's start and its WebView as a Playwright page (a debug build allows the debugging); scripts/app-tour.js uses them too
const startApp = device => sh(device, `am start -n ${APP_ID}/.MainActivity`);
const attach = async device => (await bounded(device.webView({ pkg: APP_ID }, { timeout: LAUNCH_MS }), LAUNCH_MS + 15_000, "attach", "attaching to the WebView")).page();
const stopApp = device => sh(device, `am force-stop ${APP_ID}`);
// attach to the app's WebView and wait for `until(page)`; a WebView that does not come, or a page that closes meanwhile (the system recycling the app after a configuration change), starts the app
// again — ATTACHES tries in all, each retry on the log. The page is ctx.page; ctx.onAttach (the tour's console listener) sees every one.
async function attachReady(ctx, until) {
  for (let n = 1; ; n++) {
    try {
      ctx.page = await attach(ctx.device);
      if (ctx.onAttach) ctx.onAttach(ctx.page);
      ctx.say("attached");
      await until(ctx.page);
      ctx.say("ready");
      if (!ctx.webview) { ctx.webview = await bounded(Promise.resolve().then(() => ctx.page.evaluate(() => (/Chrome\/[\d.]+/.exec(navigator.userAgent) ?? ["?"])[0])), STEP_MS, "attach", "reading the WebView version").catch(() => "?"); ctx.say(`WebView ${ctx.webview}`); }   // which WebView this image has (the evidence of a run says it)
      return;
    } catch (e) {
      const why = String(e.message || e).split("\n")[0];
      if (n >= ATTACHES) throw Object.assign(new Error(`${why} (${n} tries)`), { step: "attach" });
      ctx.say(`attach try ${n} failed (${why}); starting the app again`);
      await stopApp(ctx.device);
      await startApp(ctx.device);
    }
  }
}
// the app started again (after an update or a cleared cache): its WebView is a new page, which the later checks read from ctx
async function relaunch(ctx) {
  await stopApp(ctx.device);
  await startApp(ctx.device);
  await attachReady(ctx, () => quietly(ctx));
}
// The emulator's system can kill the app under a step (runs 47094795696 and 47097455769: "Killing ... depends on provider com.google.android.gms ... in dying proc", a few seconds after a start). That one kill — and
// only that one — is no fault of the app: it is started again and attached again. A crash of the app (a FATAL EXCEPTION of its package) or a death logcat does not explain is a failure, never a restart.
const killedByGms = new RegExp(`Killing (\\d+):${APP_ID}[^\\n]*depends on provider[^\\n]*in dying proc`, "g");
const crashed = new RegExp(`FATAL EXCEPTION[^\\n]*\\n[^\\n]*Process: ${APP_ID}`);
/**
 * Is the app gone because the system killed it for the Google-services reason? false = it runs. Throws when it is gone for any other reason (a crash, an unexplained death). Each new kill line of the log counts once
 * (the pid of a kill it handled is remembered in ctx.killed: the log is a ring buffer, a count of its lines would drift), the restarts are counted in ctx.restarts and printed. `api` = { sh } (a test gives a fake).
 */
async function appGone(ctx, api = { sh }) {
  if ((await api.sh(ctx.device, `pidof ${APP_ID}`).catch(() => "")).toString().trim()) return false;
  const log = (await api.sh(ctx.device, "logcat -d", 60_000).catch(() => "")).toString();
  if (crashed.test(log)) throw new Error(`the app crashed (FATAL EXCEPTION in ${APP_ID}): it is not started again`);
  const pids = [...log.matchAll(killedByGms)].map(m => m[1]), handled = (ctx.killed ??= new Set());
  if (!pids.some(pid => !handled.has(pid))) throw new Error("the app is gone and logcat shows no new Google-services kill: it is not started again");
  for (const pid of pids) handled.add(pid);
  ctx.restarts = (ctx.restarts ?? 0) + 1;
  ctx.say(`restart ${ctx.restarts}: the system killed the app (Google's services died), starting it again`);
  return true;
}
// a dead app is started again and attached again; `api` = { sh, startApp, attach } (a test gives fakes). Returns whether it had to.
async function ensureAlive(ctx, api = { sh, startApp, attach }) {
  if (!(await appGone(ctx, api))) return false;
  await api.startApp(ctx.device);
  ctx.page = await api.attach(ctx.device).catch(() => ctx.page);
  return true;
}
/** runs `step`; when it fails because the system killed the app, the app is started again (the quiet start) and the step runs once more — `tries` in all. A step that fails with the app alive fails as it did */
async function survivingKill(ctx, step, { tries = 3, api = { sh, relaunch } } = {}) {
  for (let n = 1; ; n++) {
    try { return await step(); } catch (e) {
      if (n >= tries || !(await appGone(ctx, api))) throw e;
      await api.relaunch(ctx);
    }
  }
}
// once, before the first start: the emulator has booted, the launcher has the focus (the system is done with its own start-up), and it has had SETTLE_MS of quiet (a configuration change
// right after boot recycles the app's process under a test that has just attached)
async function settleDevice(device, say) {
  say("waiting for the device to settle");
  const until = async (ms, test) => { for (const end = Date.now() + ms; Date.now() < end; await pause(2000)) if (await test().catch(() => false)) return true; return false; };
  if (!(await until(180_000, async () => (await sh(device, "getprop sys.boot_completed")).toString().trim() === "1"))) throw Object.assign(new Error("the emulator did not report sys.boot_completed=1 within 180 s"), { step: "boot" });
  const focused = await until(90_000, async () => /mCurrentFocus=.*launcher/i.test((await sh(device, "dumpsys window | grep mCurrentFocus")).toString()));
  say(focused ? "the launcher has the focus" : "the launcher never had the focus within 90 s: going on");
  await pause(SETTLE_MS);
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
    run: ctx => quietly(ctx) },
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
      await pressBack(device, page);
      await modeIs(page, "map");
      await pressBack(device, page);
      await modeIs(page, "home");
    } },
  { id: "level", what: "Play opens a level (__bb.startGame(1): mode play)",
    run: async ({ page }) => { await page.evaluate(() => window.__bb.startGame(1)); await modeIs(page, "play"); } },
  // play → pause, pause → play (the home question is pinned by tests/native-phone.spec.js)
  { id: "back", what: "the hardware Back (adb input keyevent 4): from play it pauses, a second Back resumes",
    run: async ({ device, page }) => {
      await pressBack(device, page);
      await modeIs(page, "pause");
      await pressBack(device, page);
      await modeIs(page, "play");
    } },
  // AC 5: the save survives an app update (the same APK installed over the app, as the store does) and a cleared cache (the cache, not the data: Settings → Storage → Clear cache)
  { id: "update", what: "installing the APK over the installed app (an update) and starting it again keeps the save: the coins are still there",
    run: async ctx => { await bounded(ctx.device.installApk(APK), 180_000, "install", "installing the APK over the app"); await relaunch(ctx); await survivingKill(ctx, () => savedCoins(ctx.page)); } },
  { id: "clear-cache", what: "clearing the app's cache (run-as rm of cache and code_cache) and starting it again keeps the save: the coins are still there",
    run: async ctx => {
      await sh(ctx.device, `am force-stop ${APP_ID}`);
      await sh(ctx.device, `run-as ${APP_ID} sh -c "rm -rf cache code_cache"`);
      await relaunch(ctx);
      await survivingKill(ctx, () => savedCoins(ctx.page));
    } },
  { id: "version", what: "the installed versionCode (dumpsys package) is package.json's (major * 10000 + minor * 100 + patch)",
    run: async ({ device }) => {
      const dump = (await sh(device, `dumpsys package ${APP_ID}`)).toString();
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
  await bounded(device.screenshot({ path: path.join(out, "screen.png") }), 30_000, "evidence", "the screenshot").catch(e => console.log("no screenshot: " + e.message));
  await sh(device, "logcat -d", 60_000).then(b => fs.writeFileSync(path.join(out, "logcat.txt"), b)).catch(e => console.log("no logcat: " + e.message));
}

// the run both scripts share: the device (settled), the APK installed, `setup(ctx)` (the smoke attaches here; the tour sets the screen), the checks, `teardown(device)` after the evidence, the evidence (always for the tour), the exit code.
// Every step is bounded and logs its progress (devices, settling, installing, installed, launching, attached, ready); a watchdog ends a run that hangs anyway, `maxMin` minutes after the start, with the evidence.
async function execute({ name, checks, out = OUT, say = console.log, always = false, maxMin = 38, extra = () => ({}), setup = async () => {}, teardown = async () => {} }) {
  const { _android: android } = require("@playwright/test");
  let device = null;
  const dog = setTimeout(() => {
    say(`FAIL watchdog: ${name} was still running after ${maxMin} min`);
    const stop = () => process.exit(1);
    setTimeout(stop, 90_000);
    (device ? keepEvidence(device, out) : Promise.resolve()).then(stop, stop);
  }, maxMin * 60_000);
  let failed = ["launch"];
  try {
    say("looking for the device");
    [device] = await bounded(android.devices(), 60_000, "devices", "looking for the device");
    must(device, "no Android device or emulator is connected");
    await settleDevice(device, say);
    say("installing");
    await bounded(device.installApk(APK), 180_000, "install", "installing the APK");
    say("installed");
    const ctx = { device, page: null, say, ...extra(device) };
    say("launching");
    await setup(ctx);
    failed = await runChecks(ctx, checks, say);
    if (ctx.restarts) say(`the system killed the app ${ctx.restarts} time(s) and it was started again`);
  } catch (e) {
    say(`FAIL ${e.step || "launch"}: the app did not install, start or attach to its WebView — ${String(e.message || e).split("\n")[0]}`);
  }
  clearTimeout(dog);
  if (device && (failed.length || always)) await keepEvidence(device, out);
  if (device) await teardown(device).catch(e => say(`teardown: ${String(e.message || e).split("\n")[0]}`));   // (the tour puts the screen settings back)
  if (device) await bounded(device.close(), 30_000, "close", "closing the device").catch(() => {});
  if (failed.length) process.exit(1);
  console.log(`${name}: all checks passed`);
}

const main = () => execute({ name: "app-smoke", checks: CHECKS, setup: async ctx => { await startApp(ctx.device); await attachReady(ctx, page => page.waitForFunction(() => document.readyState === "complete", null, { timeout: STEP_MS })); } });

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });

module.exports = { CHECKS, STEP_MS, READY_MS, must, modeIs, pressBack, quietStart, quietly, startApp, stopApp, attach, attachReady, waitReady, relaunch, ensureAlive, survivingKill, appGone, crashed, runChecks, execute, bounded, sh, savedCoins };
