// SPEC-054 AC 13: the emulator smoke (scripts/app-smoke.js) is not run here — CI runs it on an emulator — but its list of checks is pinned, so a check cannot be dropped by accident.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL("../../scripts/app-smoke.js", import.meta.url), "utf8");
const smoke = require("../../scripts/app-smoke.js");
const { CHECKS } = smoke;

test("AC 5 / 13: the smoke checks, in order — bridge, ready, home (up and drawn), native save, Back from a level card to the map, a level, hardware Back, an update and a cleared cache keep the save, the installed version", () => {
  assert.deepEqual(CHECKS.map(c => c.id), ["bridge", "ready", "home", "home-draws", "native-save", "map-back", "level", "back", "update", "clear-cache", "version"]);
  for (const c of CHECKS) assert.ok(c.what && typeof c.run === "function", `${c.id}: says what it checks and runs`);
  assert.deepEqual(CHECKS.filter(c => c.fatal).map(c => c.id), ["ready"], "only a game that never starts ends the run");
});

test("AC 13: what the checks touch — the native bridge, __bbReady, the Preferences plugin, adb's Back key (4), dumpsys; evidence on failure; Playwright loaded only in main()", () => {
  for (const s of ["Capacitor?.isNativePlatform?.()", "window.__bbReady === true", "Capacitor.Plugins.Preferences.get", "input keyevent 4", "dumpsys package", "window.__bb.startGame(1)", "screenshot", "logcat -d",
    "recordFrames(true)", "frameLog.length", "b.chooseStop(1)", "installApk(APK)", "run-as ${APP_ID}", "rm -rf cache code_cache", "am force-stop"]) assert.ok(source.includes(s), s);
  assert.match(source, /const \{ APP_ID \} = require\("\.\/app-permissions"\);/, "the app id comes from one place");
  assert.doesNotMatch(source, /PKG|capacitor\.config/, "no second copy of the app id");
  assert.equal(source.split("\n").filter(l => /require\("@playwright\/test"\)/.test(l) && !/^\s/.test(l)).length, 0, "no top-level require of Playwright: the core job has no node_modules");
  assert.match(source, /expectedVersionCode\(\)/, "the version check uses scripts/app-version.js");
});

// SPEC-054 step 7: the device tour (scripts/app-tour.js, job `tour` of android.yml, by hand) is not run here either; its checks are pinned
const tourSource = fs.readFileSync(new URL("../../scripts/app-tour.js", import.meta.url), "utf8");
const tour = require("../../scripts/app-tour.js");

test("step 7: the tour's checks, in order — splash, home, rotate, cutout, a level and its win, the app stopped after it, an online room, Back, the launcher icon", () => {
  assert.deepEqual(tour.CHECKS.map(c => c.id), ["splash", "home", "rotate", "cutout", "level", "kill", "online", "back", "icon"]);
  for (const c of tour.CHECKS) assert.ok(c.what && typeof c.run === "function", `${c.id}: says what it checks and runs`);
  assert.deepEqual(tour.CHECKS.filter(c => c.fatal).map(c => c.id), ["home"], "only a game that never starts ends the tour");
});

test("step 7: what the tour touches — one attach / relaunch / FAIL line with the smoke, rotation settings, a cutout overlay, the win shims, force-stop, the live site's address from one place, Back and Home keys", () => {
  for (const s of ["accelerometer_rotation", "user_rotation", "cmd overlay enable", "cmd overlay disable", "cmd overlay list", "env(safe-area-inset-top", "window.__bb.startGame(1)", "big.hp = 1", "b.update(dt)", "worlds.park.won[1]",
    "am force-stop", "tapButton(\"online:create\")", "joinOnline(c)", "leaveOnline()", "siteUrl()", "async function live(ctx)", "await relaunch(ctx)", "async function drawn(page)", "async function evidence(", "page.on(\"pageerror\"", "GET /health of the production server", "setQuality(\"high\")", "onAttach: page => listen(page", "attachReady(ctx, waitReady)", "a.done && !a.loadingShown", "at: \"home\"", "input keyevent 4", "input keyevent 3", "tour.md", "device.screenshot", "chromium.launch"]) assert.ok(tourSource.includes(s), s);
  assert.match(tourSource, /= require\("\.\/app-smoke"\);/, "the smoke's helpers, no second copy of the attach and relaunch code");
  assert.match(tourSource, /= require\("\.\/site-url"\);/, "the site's address is read, never written here");
  assert.doesNotMatch(tourSource, /workers\.dev|https?:\/\/(?!localhost)/, "no address of the live site or the servers in the tour");
  assert.equal(tourSource.split("\n").filter(l => /require\("@playwright\/test"\)/.test(l) && !/^\s/.test(l)).length, 0, "no top-level require of Playwright: the core job has no node_modules");
});

test("requiring app-smoke.js or app-tour.js starts nothing (the tour once ran the smoke's main); runChecks runs the checks it is given, say gets every line, a fatal FAIL ends the run", async () => {
  for (const f of ["app-smoke.js", "app-tour.js"]) {
    const r = spawnSync(process.execPath, ["-e", `require("./scripts/${f}")`], { cwd: fileURLToPath(new URL("../..", import.meta.url)), encoding: "utf8", timeout: 20000 });
    assert.deepEqual([r.status, r.stdout, r.stderr], [0, "", ""], `${f}: no output, no exit code, no device looked for`);
  }
  const lines = [], seen = [];
  const mine = [{ id: "a", what: "wa", run: async ctx => { seen.push(ctx.tag); } }, { id: "b", fatal: true, what: "wb", run: async () => { throw new Error("boom\nsecond line"); } }, { id: "c", what: "wc", run: async () => { seen.push("c"); } }];
  assert.deepEqual(await smoke.runChecks({ tag: "mine" }, mine, l => lines.push(l)), ["b"]);
  assert.deepEqual([lines, seen], [["ok a", "FAIL b: wb — boom"], ["mine"]]);
  assert.notDeepEqual(tour.CHECKS.map(c => c.id), CHECKS.map(c => c.id), "the tour's checks are not the smoke's");
  assert.ok(tour.CHECKS.every(c => !CHECKS.includes(c)), "and share none");
});

// SPEC-115: the hardware Back of map-back failed on slow emulators (android.yml runs 50650065002, 50627923258, 50626269716, 50564982427): a screen change waits up to LOOK.ART_WAIT for its pictures and a key
// in that wait goes to nothing by design (SPEC-048 AC 3, artHolding), so a Back sent at once after the change was lost and the mode stayed. The smoke sends Back only when the game is not holding.
test("SPEC-115: pressBack sends the hardware Back only after the screen has stopped waiting for its pictures (a Back in that wait is dropped by design), and both Backs of map-back go through it", async () => {
  assert.equal(typeof smoke.pressBack, "function");
  const bb = { artInfo: { holding: true } }, keys = [];
  globalThis.window = { __bb: bb };
  try {
    const page = { waitForFunction: async fn => { for (let i = 0; i < 200; i++) { if (fn()) return; await new Promise(r => setTimeout(r, 5)); } throw new Error("timeout"); } };
    const device = { shell: async cmd => { keys.push([cmd, bb.artInfo.holding]); return ""; } };
    setTimeout(() => { bb.artInfo.holding = false; }, 40);
    await smoke.pressBack(device, page);
    assert.deepEqual(keys, [["input keyevent 4", false]], "the key went out after the hold ended, not before");
  } finally { delete globalThis.window; }
  const mapBack = CHECKS.find(c => c.id === "map-back").run.toString(), back = CHECKS.find(c => c.id === "back").run.toString();
  assert.equal(mapBack.match(/pressBack\(/g)?.length, 2, "map-back: both Backs");
  assert.equal(back.match(/pressBack\(/g)?.length, 2, "back: both Backs");
  assert.doesNotMatch(mapBack + back, /keyevent 4/, "no Back that skips the wait");
});

test("robustness: a wait that hangs becomes an error of its step; an attach that fails or a page that closes is tried again (3 tries, each on the log) and then fails as `attach`", async () => {
  await assert.rejects(smoke.bounded(new Promise(() => {}), 30, "install", "installing the APK"), e => e.step === "install" && /^installing the APK timed out after \d+ s$/.test(e.message));
  assert.equal(await smoke.bounded(Promise.resolve(7), 1000, "x", "x"), 7);
  const page = { tag: "page" }, lines = [];
  const deviceOf = fails => { let n = 0; return { shell: async () => "", webView: async () => { if (++n <= fails) throw new Error("no WebView yet"); return { page: async () => page }; } }; };
  const ctx = { device: deviceOf(2), say: l => lines.push(l) };
  await smoke.attachReady(ctx, async () => {});
  assert.equal(ctx.page, page);
  assert.deepEqual(lines, ["attach try 1 failed (no WebView yet); starting the app again", "attach try 2 failed (no WebView yet); starting the app again", "attached", "ready", "WebView ?"]);   // (the fake page has no user agent: the run says which WebView it had, "?" when it cannot)
  let closed = 0;   // the page attaches, then closes while the game is awaited: the same retry
  const ctx2 = { device: deviceOf(0), say: () => {} };
  await smoke.attachReady(ctx2, async () => { if (++closed === 1) throw new Error("Target page, context or browser has been closed"); });
  assert.equal(closed, 2);
  await assert.rejects(smoke.attachReady({ device: deviceOf(9), say: () => {} }, async () => {}), e => e.step === "attach" && /no WebView yet \(3 tries\)/.test(e.message));
});

test("both scripts: no string code goes to the page (the app's CSP has no unsafe-eval: Playwright evaluates a string in the page), and no adb shell call is unbounded", () => {
  for (const [name, text] of [["app-smoke.js", source], ["app-tour.js", tourSource]]) {
    const code = text.split("\n").filter(l => !/^\s*\/\//.test(l)).join("\n");
    assert.doesNotMatch(code, /\.(evaluate|evaluateHandle|waitForFunction|addInitScript|evaluateOnNewDocument)\(\s*[`"']/, `${name}: a function goes to the page, never a string`);
    assert.doesNotMatch(code, /\.(evaluate|waitForFunction)\(\s*`?\$\{/, `${name}: no function turned into a string`);
    assert.equal(code.match(/\.shell\(/g)?.length ?? 0, name === "app-smoke.js" ? 1 : 0, `${name}: adb shell only through sh() (bounded), whose one use is in app-smoke.js`);
  }
  assert.ok(!source.includes("trim-caches"), "pm trim-caches can take minutes on an emulator: the cache is cleared by run-as rm");
});

test("step 7: the tour's screen is a phone's on the default profile (wm size, density), ANR dialogs hidden and closed before a screenshot, all put back at the end", () => {
  for (const s of ["wm size ${SCREEN.size}", "wm density ${SCREEN.density}", "wm size reset", "wm density reset", "hide_error_dialogs 1", "hide_error_dialogs 0", "CLOSE_SYSTEM_DIALOGS", "setup: ctx => setScreen(ctx.device)", "teardown: resetScreen"]) assert.ok(tourSource.includes(s), s);
  assert.match(tourSource, /const SCREEN = \{ size: "1600x720", density: 280 \};/);
});

test("robustness: a reload that closes the page (a swapped WebView target) is followed by an attach and a new quiet start; the smoke's ready check and relaunch both go through it", async () => {
  const fake = reloads => { const log = []; return { log, addInitScript: async () => { log.push("init"); }, reload: async () => { log.push("reload"); if (reloads.shift()) throw new Error("Target page, context or browser has been closed"); }, waitForFunction: async () => { log.push("ready"); } }; };
  const dead = fake([true]), fresh = fake([false]), lines = [];
  const ctx = { page: dead, device: { webView: async () => ({ page: async () => fresh }) }, say: l => lines.push(l) };
  await smoke.quietly(ctx);
  assert.equal(ctx.page, fresh, "the new page is on ctx: a check reads it from there");
  assert.deepEqual([dead.log, fresh.log], [["init", "reload"], ["init", "reload", "ready"]], "the init script goes on the new page too");
  assert.match(lines.join("\n"), /quiet start try 1 failed \(Target page, context or browser has been closed\); attaching again/);
  assert.match(source, /id: "ready"[^\n]*\n\s*run: ctx => quietly\(ctx\)/, "the ready check re-attaches after its reload");
  assert.match(source, /await attachReady\(ctx, \(\) => quietly\(ctx\)\);/, "so does relaunch");
});
