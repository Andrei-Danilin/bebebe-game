// SPEC-054 step 7: the device tour — what Andrei would do on a phone, done on the CI emulator (.github/workflows/android.yml, job `tour`, by hand only; the emulator is started by the action
// around this script).
//   node scripts/app-tour.js
// It installs the debug APK and walks through CHECKS in order (the same attach / relaunch / FAIL lines as scripts/app-smoke.js, which it reuses). tour-out/ holds a screenshot per step
// (`adb screencap -p`, Playwright's device.screenshot), tour.md (every line printed, and the numbers of the rotate and cutout steps) and the logcat; the workflow uploads it, green or red.
// The online step hosts a room on the PRODUCTION server from the app (the app's only choice), and a second player in Playwright's Chromium joins it on the live site (scripts/site-url.js).
// tests/core/app-smoke.test.mjs pins the list of checks. Playwright is loaded inside functions: the core job has no node_modules.
/* global window, document */   // the checks run in the page (page.evaluate / waitForFunction)
const fs = require("fs");
const path = require("path");
const { APP_ID } = require("./app-permissions");
const { siteUrl, serverUrl } = require("./site-url");
const { STEP_MS, READY_MS, bounded, sh, must, modeIs, quietStart, quietly, startApp, attachReady, waitReady, relaunch, execute } = require("./app-smoke");

const OUT = path.join(__dirname, "..", "tour-out");
const LOG = path.join(OUT, "tour.md");
const ONLINE_MS = 90_000;   // an online step on software GL (the lobby, the start of a level) is slow
const CUTOUTS = ["tall", "corner"];   // android's display-cutout emulation overlays, in the order tried; only the first gives a notch on the short edge in both landscape directions
const ROTATIONS = { landscape: 1, "other landscape": 3, "portrait lock": 0 };   // Settings.System user_rotation with the auto-rotate off: the game must stay landscape in all three

const sleep = ms => new Promise(r => setTimeout(r, ms));
const say = line => { console.log(line); fs.appendFileSync(LOG, line + "\n"); };
let shots = 0;
const shotFile = name => { const file = `${String(++shots).padStart(2, "0")}-${name}.png`; say(`  screenshot ${file}`); return path.join(OUT, file); };
// a system dialog (an ANR of the launcher on a slow emulator) is closed first: it would be in the picture
const shot = async (device, name) => {
  await sh(device, "am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS").catch(() => {});
  await bounded(device.screenshot({ path: shotFile(name) }), 30_000, "screenshot", `the screenshot ${name}`);
};
// the app page's console, from attach on: errors and warnings go into tour.md at once (at most 100), and the last lines of everything are dumped with the evidence of a failed step
const consoleTail = [];
let consoleSaid = 0;
function listen(page, who) {
  const note = (type, text) => {
    consoleTail.push(`${who} ${type}: ${text}`.slice(0, 300));
    if (consoleTail.length > 40) consoleTail.shift();
    if (type !== "log" && type !== "info" && type !== "debug" && consoleSaid++ < 100) say(`  [${who} ${type}] ${text}`.slice(0, 300));
  };
  page.on("console", m => note(m.type(), m.text()));
  page.on("pageerror", e => note("pageerror", String(e)));
}
// what the app (or the guest) says about the room, the page's last console lines, a screenshot of the device and of the guest; for a step that failed
async function evidence(ctx, guest, name) {
  for (const [p, who] of [[ctx.page, "app"], [guest, "guest"]]) {
    if (!p) continue;
    const o = await p.evaluate(() => { const b = window.__bb, n = b.online; return { mode: b.mode, status: n.status, error: n.error, notice: n.notice, code: n.code, friends: n.friends, view: n.view, server: n.server, slot: n.slot, attempts: n.attempts, phase: n.state && n.state.phase, trace: n.trace.slice(-8) }; }).catch(e => `unreadable: ${e.message}`);
    say(`  ${who} at the failure: ${JSON.stringify(o)}`);
  }
  say("  the app page's last console lines:");
  for (const l of consoleTail.slice(-15)) say(`    ${l}`);
  await shot(ctx.device, `${name}-app`).catch(e => say(`  no screenshot of the app: ${e.message}`));
  if (guest) await guest.screenshot({ path: shotFile(`${name}-guest`) }).catch(e => say(`  no screenshot of the guest: ${e.message}`));
}
const frames = page => page.evaluate(() => new Promise(r => window.requestAnimationFrame(() => window.requestAnimationFrame(r))));
// the screen is really drawn: the loading screen is gone, every picture it asked for is decoded (no plain fallback menu), and two frames have followed
async function drawn(page) {
  await page.waitForFunction(() => { const a = window.__bb.artInfo; return a.done && !a.loadingShown && !a.holding && a.pending === 0; }, null, { timeout: STEP_MS });
  await frames(page);
}
// a page that answers; otherwise the app is started again and attached (an overlay or a rotation can end the WebView under the tour)
async function live(ctx) {
  const up = ctx.page && !ctx.page.isClosed() && (await ctx.page.evaluate(() => window.__bbReady === true).catch(() => false));
  if (!up) await relaunch(ctx);
  return ctx.page;
}
// to the home screen from wherever the game is; a left room can land on the Online entry screen, whose Back to menu button then goes home
const toHome = async page => {
  await page.evaluate(() => { if (window.__bb.mode !== "home") window.__bb.toHome(); });
  await sleep(500);
  await page.evaluate(() => { if (window.__bb.mode === "online") window.__bb.tapButton("online:back"); });
  await modeIs(page, "home");
};
const settings = (device, ...args) => sh(device, `settings put system ${args.join(" ")}`);
// polls `read()` until `good(value)` or `ms` has run out → the last value
async function settle(read, good, ms = 20_000) {
  for (const end = Date.now() + ms; ; await sleep(500)) {
    const v = await read();
    if (good(v) || Date.now() > end) return v;
  }
}

// ---------- rotate and cutout: the numbers of the page ----------
// the page's size, the safe-area insets CSS reports (env(safe-area-inset-*) through a probe element) and the biggest canvas
const measure = () => {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px)";
  document.body.appendChild(probe);
  const cs = window.getComputedStyle(probe), px = v => Math.round(parseFloat(v));
  const inset = { t: px(cs.paddingTop), r: px(cs.paddingRight), b: px(cs.paddingBottom), l: px(cs.paddingLeft) };
  probe.remove();
  const rects = [...document.querySelectorAll("canvas")].map(c => c.getBoundingClientRect()).sort((a, b) => b.width * b.height - a.width * a.height);
  const c = rects[0] || { left: 0, top: 0, right: 0, bottom: 0 };
  return { w: window.innerWidth, h: window.innerHeight, screenLong: Math.max(window.screen.width, window.screen.height), dpr: window.devicePixelRatio, inset, canvas: { l: Math.round(c.left), t: Math.round(c.top), r: Math.round(c.right), b: Math.round(c.bottom) } };
};
const insetSum = m => m.inset.t + m.inset.r + m.inset.b + m.inset.l;
// landscape, and the canvas fills the play area (the page inside the insets) on one axis at least, never beyond the page
function fillsLandscape(m) {
  const cw = m.canvas.r - m.canvas.l, ch = m.canvas.b - m.canvas.t;
  const pw = m.w - m.inset.l - m.inset.r, ph = m.h - m.inset.t - m.inset.b;
  return m.w > m.h && (cw >= pw - 2 || ch >= ph - 2) && cw <= m.w + 1 && ch <= m.h + 1;
}
// nothing of the canvas sits under a cutout: it stays inside the insets
const insideInsets = m => m.canvas.l >= m.inset.l - 1 && m.canvas.t >= m.inset.t - 1 && m.canvas.r <= m.w - m.inset.r + 1 && m.canvas.b <= m.h - m.inset.b + 1;
const numbers = (name, m) => say(`  ${name}: page ${m.w}x${m.h} of a ${m.screenLong}-wide screen at ${m.dpr}x, safe-area insets t${m.inset.t} r${m.inset.r} b${m.inset.b} l${m.inset.l}, canvas ${m.canvas.l},${m.canvas.t} to ${m.canvas.r},${m.canvas.b}`);

// the display turned to `rotation` with the auto-rotate off (the user rotation applies); a screenshot, the numbers, and the page once it has fitted itself
async function rotateTo(ctx, name, rotation) {
  await settings(ctx.device, "user_rotation", rotation);
  await sleep(2500);   // the system turns the display and the page fits itself
  const read = async () => (await live(ctx)).evaluate(measure).catch(() => null);   // (a WebView that died mid-read: the next read attaches to the new one)
  const m = await settle(read, v => !!v && fillsLandscape(v));
  must(m, `${name}: the page cannot be read`);
  await drawn(ctx.page);
  await ctx.shot(name.replace(/ /g, "-"));
  numbers(name, m);
  return m;
}
// `fn` runs with the auto-rotate off; it is on again afterwards
async function rotationLocked(device, fn) {
  await settings(device, "accelerometer_rotation", 0);
  try { return await fn(); } finally { await settings(device, "accelerometer_rotation", 1); }
}
const overlays = async device => [...(await sh(device, "cmd overlay list")).toString().matchAll(/com\.android\.internal\.display\.cutout\.emulation\.(\w+)/g)].map(m => m[1]);
// one cutout emulation turned on, the app started again (the insets are read at start), both landscape directions measured, the emulation turned off, the app started again
async function withCutout(ctx, kind, fn) {
  const pkg = `com.android.internal.display.cutout.emulation.${kind}`;
  await sh(ctx.device, `cmd overlay enable ${pkg}`);
  try { await sleep(3000); await relaunch(ctx); await fn(); } finally { await sh(ctx.device, `cmd overlay disable ${pkg}`); await sleep(2000); await relaunch(ctx); }
}
async function cutoutAround(ctx, kind) {
  await withCutout(ctx, kind, () => rotationLocked(ctx.device, async () => {
    for (const [name, rotation] of [["landscape", 1], ["other landscape", 3]]) {
      const m = await rotateTo(ctx, `${kind} cutout ${name}`, rotation);
      must(fillsLandscape(m), `${kind} cutout, ${name}: the page is ${m.w}x${m.h} and the canvas ${JSON.stringify(m.canvas)}: not landscape or not filling`);
      must(insideInsets(m), `${kind} cutout, ${name}: the canvas ${JSON.stringify(m.canvas)} reaches under the insets ${JSON.stringify(m.inset)}`);
      // Capacitor pads the WebView natively below WebView 140 (insetsHandling native): the page is then narrower than before and env() stays 0; a newer WebView reports env() instead
      must(kind !== CUTOUTS[0] || insetSum(m) > 0 || m.w < (ctx.plainW ?? m.screenLong), `${kind} cutout, ${name}: the page is ${m.w} wide (${ctx.plainW ?? m.screenLong} without it) and reports no inset: the cutout is not known to the page`);
    }
  }));
}

// ---------- the online step: the app hosts, a second player joins from Chromium on the live site ----------
const online = page => page.evaluate(() => window.__bb.online);
// waits until `fn` (a function that reads window.__bb.online itself) is true in the page. Never a string: Playwright evaluates a string predicate in the page, and the page's CSP has no unsafe-eval
const waitOnline = (page, what, fn, ms = ONLINE_MS) => page.waitForFunction(fn, null, { timeout: ms }).catch(() => { throw new Error(`${what}: not within ${ms / 1000} s`); });
const lobbyOf = async (page, who) => {
  await waitOnline(page, `${who}: no lobby`, () => { const o = window.__bb.online; return o.view === "lobby" || !!o.error; });
  const o = await online(page);
  must(!o.error, `${who} got the room error "${o.error}"${o.error === "updateRequired" ? " (the live site's COMPAT is not this build's)" : ""}`);
  return o;
};
const snapshots = async page => (await online(page)).snapshots;

// the owner is the app, the guest a Chromium page
async function playRoom(ctx, guest) {
  const { page, device } = ctx;
  await page.evaluate(() => { window.__bb.tapButton("home:online"); });
  await modeIs(page, "online");
  await page.waitForFunction(() => window.__bb.buttonRects.some(b => b.id === "online:create"), null, { timeout: STEP_MS });
  await page.evaluate(() => { window.__bb.tapButton("online:create"); });
  const { code } = await lobbyOf(page, "the app");
  must(/^[A-Z0-9]{5}$/.test(code || ""), `the lobby has no room code: ${JSON.stringify(code)}`);
  say(`  room ${code} on the production server`);
  await guest.evaluate(c => { window.__bb.openOnline(); window.__bb.joinOnline(c); }, code);
  await lobbyOf(guest, "the guest");
  await waitOnline(page, "the app does not see the guest", () => window.__bb.online.friends === 1);
  await waitOnline(guest, "the guest does not see the app", () => window.__bb.online.friends === 1);
  await waitOnline(page, "the lobby's Start is not ready", () => { const o = window.__bb.online; return !!o.state && !!o.state.map && o.view === "lobby"; });
  await frames(page);
  await shot(device, "online-lobby");
  await page.waitForFunction(() => window.__bb.buttonRects.some(b => b.id === "online:start"), null, { timeout: STEP_MS });
  await page.evaluate(() => { window.__bb.tapButton("online:start"); });
  for (const [p, who] of [[page, "the app"], [guest, "the guest"]]) await p.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: ONLINE_MS }).catch(() => { throw new Error(`${who} is not in play after Start`); });
  const [a0, g0] = [await snapshots(page), await snapshots(guest)];
  await sleep(5000);
  await frames(page);
  await shot(device, "online-play");
  const [a1, g1] = [await snapshots(page), await snapshots(guest)];
  must(a1 > a0 && g1 > g0, `no snapshots arrived in 5 s of play (app ${a0} to ${a1}, guest ${g0} to ${g1})`);
}
async function leaveRoom(ctx, guest) {
  const { page } = ctx;
  await page.evaluate(() => { window.__bb.leaveOnline(); });
  await page.waitForFunction(() => window.__bb.online.status === "idle", null, { timeout: STEP_MS }).catch(() => { throw new Error("the app left the room but its online status did not become idle"); });
  await toHome(page);
  await sleep(3000);
  const { status, error, notice } = await online(guest);
  say(`  after the app left, the guest sees: ${JSON.stringify({ status, error, notice })}`);
  await guest.evaluate(() => { window.__bb.leaveOnline(); });
}
// can the app's page reach the production server at all (the network of the emulator, CORS from https://localhost, the page's CSP)? and the device itself (ping)
async function reach(ctx) {
  const base = (await serverUrl("prod")).replace(/^wss:/, "https:");
  const host = new URL(base).host;
  const got = await ctx.page.evaluate(async url => {
    try { const r = await fetch(url + "/health"); return r.status + " " + (await r.text()).slice(0, 120); } catch (e) { return "fetch failed: " + e.message; }
  }, base);
  say(`  GET /health of the production server from the app page: ${got}`);
  const ping = String(await sh(ctx.device, `ping -c 1 -W 3 ${host}`).catch(e => e.message)).trim();
  say(`  ping of ${host} from the device: ${ping.split(/\r?\n/).slice(-2).join(" | ")}`);
}
async function onlineRoom(ctx) {
  const { chromium } = require("@playwright/test");
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  let guest = null;
  try {
    await reach(ctx);
    const context = await browser.newContext({ viewport: { width: 960, height: 640 } });
    await context.addInitScript(quietStart);
    guest = await context.newPage();
    await guest.goto(await siteUrl(), { waitUntil: "load", timeout: READY_MS });
    await guest.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    await playRoom(ctx, guest);
    await leaveRoom(ctx, guest);
  } catch (e) {
    await evidence(ctx, guest, "online-fail");
    await ctx.page.evaluate(() => { window.__bb.leaveOnline(); window.__bb.toHome(); }).catch(() => {});   // the app leaves whatever state the room was in: the next steps start from home
    throw e;
  } finally { await browser.close(); }
}

// the screen size of the device (portrait numbers), for the launcher swipe
async function screenSize(device) {
  const m = [...(await sh(device, "wm size")).toString().matchAll(/(\d+)x(\d+)/g)].pop();   // (an override, when there is one, is listed last)
  return m ? [Math.min(+m[1], +m[2]), Math.max(+m[1], +m[2])] : [1080, 1920];
}

// the picture tier: quietStart pins "low" (cheap on a software renderer); a second shot of the same play at "high" and what "auto" would pick here, with the GPU's own name
async function tierShots(page, take) {
  const gpu = await page.evaluate(() => { const gl = document.createElement("canvas").getContext("webgl2"), x = gl && gl.getExtension("WEBGL_debug_renderer_info"); return gl && x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : "unknown"; });
  const auto = await page.evaluate(() => { const b = window.__bb; b.setQuality("auto"); return b.quality; });
  say(`  GPU ${gpu}; the tier the game would pick by itself here: ${JSON.stringify(auto)}`);
  await page.evaluate(() => window.__bb.setQuality("high"));
  await sleep(2000);
  await drawn(page);
  await take("level-play-high");
  await page.evaluate(() => window.__bb.setQuality("low"));
}

// the first screen of a fresh install as a kid sees it, then the home screen (the quiet start of the smoke)
async function firstScreens(ctx) {
  await waitReady(ctx.page);
  await drawn(ctx.page);
  say(`  the first launch shows mode "${await ctx.page.evaluate(() => window.__bb.mode)}"`);
  await ctx.shot("first-launch");
  await quietly(ctx);
  await modeIs(ctx.page, "home");
  await drawn(ctx.page);
  await ctx.shot("home");
}

const STEPS = [
  // a cold start: the native splash shows while the game loads; the WebView is attached after the screenshot
  { id: "splash", what: "a screenshot 1.5 s after a cold start: the splash is up (look at splash.png)",
    run: async ctx => { await startApp(ctx.device); await sleep(1500); await ctx.shot("splash"); await attachReady(ctx, waitReady); } },
  // the first launch as a kid sees it (the language screen or the comic), then the home screen with the quiet-start flags of the smoke
  { id: "home", fatal: true, what: "the game starts on a fresh install (__bbReady); the first screen and then the home screen are photographed",
    run: async ctx => {
      for (let n = 1; ; n++) {   // (a page that closes under the tour — the system recycling the app after boot — gets one more start)
        try { await firstScreens(ctx); return; } catch (e) {
          if (n >= 2) throw e;
          say(`  home: ${String(e.message || e).split("\n")[0]}; starting the app again`);
          await relaunch(ctx);
        }
      }
    } },
  { id: "rotate", what: "with the auto-rotate off the game stays landscape and fills the screen in both landscape directions and with the display locked to portrait",
    run: ctx => rotationLocked(ctx.device, async () => {
      for (const [name, rotation] of Object.entries(ROTATIONS)) {
        const m = await rotateTo(ctx, name, rotation);
        must(fillsLandscape(m), `${name}: not landscape, or the canvas does not fill the page (numbers in tour.md)`);
      }
    }) },
  { id: "cutout", what: "with a display-cutout emulation the canvas stays inside the safe-area insets in both landscape directions (numbers in tour.md)",
    run: async ctx => {
      const have = await overlays(ctx.device);
      const kinds = CUTOUTS.filter(k => have.includes(k));
      must(kinds.length, `the emulator offers no cutout overlay (cmd overlay list: ${have.join(", ") || "none"})`);
      // on the plain screen: under the phone-sized override of setScreen the overlay does not change the page. The width without a cutout is measured first; the override comes back after
      await resetScreen(ctx.device);
      await sleep(3000);
      try {
        await relaunch(ctx);
        ctx.plainW = (await rotationLocked(ctx.device, () => rotateTo(ctx, "plain screen landscape", 1))).w;
        for (const kind of kinds) await cutoutAround(ctx, kind);
      } finally { await setScreen(ctx.device); await relaunch(ctx); }
    } },
  // a level and its win, through the shims the tests use: the Big One on his last heart and the Little One behind him
  { id: "level", what: "a level starts (a screenshot in play) and is won through a real hug (the win screen, the level marked won)",
    run: async ({ page, shot: take }) => {
      await page.evaluate(() => window.__bb.startGame(1));
      await modeIs(page, "play");
      await sleep(2000);
      await drawn(page);
      await take("level-play");
      await tierShots(page, take);
      await page.evaluate(() => {
        const b = window.__bb, big = b.big, l = b.littles[0], dt = b.CFG.STEP;
        big.hp = 1;
        Object.assign(big, { state: "look", timer: 999, stun: 0, hugCd: 0, noPush: 0, slip: 0, pushCd: 0, x: 500, y: 320, dir: 0 });
        Object.assign(l, { state: "ok", hugCd: 0, hugAnim: 0, invuln: 0, kx: 0, ky: 0, x: 466, y: 320 });
        for (let i = 0; i < Math.round(4.5 / dt); i++) b.update(dt);
      });
      await modeIs(page, "win");
      await sleep(1500);
      await frames(page);
      await take("level-win");
      must(await page.evaluate(() => window.__bb.progress.worlds.park.won[1] === true), "the win screen is up but progress does not mark level 1 won");
    } },
  { id: "kill", what: "the app stopped right after the win (am force-stop) and started again: progress still shows the level won",
    run: async ctx => {
      await sh(ctx.device, `am force-stop ${APP_ID}`);
      await relaunch(ctx);
      must(await ctx.page.evaluate(() => window.__bb.progress.worlds.park.won[1] === true), "the win was lost: level 1 is not won after the app was stopped right after it");
    } },
  { id: "online", at: "home", what: "the app hosts a room on the production server, a Chromium guest joins from the live site: two kids in the lobby, both in play for 5 s, the app leaves",
    run: onlineRoom },
  { id: "back", at: "home", what: "the hardware Back on the home screen asks 'Leave the game?' (a screenshot), the next Back closes the question",
    run: async ctx => {
      const { device, page } = ctx;
      try {
        await sh(device, "input keyevent 4");
        await page.waitForSelector("#leave", { state: "attached", timeout: STEP_MS });   // (the DOM card of tests/native-phone.spec.js: document.getElementById("leave"))
        await frames(page);
        await ctx.shot("back-leave-question");
        await sh(device, "input keyevent 4");
        await page.waitForSelector("#leave", { state: "detached", timeout: STEP_MS });
        must((await page.evaluate(() => window.__bb.mode)) === "home", "after the second Back the game is not on the home screen");
      } catch (e) {
        const o = await page.evaluate(() => ({ mode: window.__bb.mode, online: window.__bb.online.status, cards: [...document.body.children].filter(c => c.id).map(c => c.id) })).catch(x => `unreadable: ${x.message}`);
        say(`  the app at the failure: ${JSON.stringify(o)}`);
        await evidence(ctx, null, "back-fail");
        throw e;
      }
    } },
  // best effort: Home, then the app drawer, to see the launcher icon; nothing is asserted
  { id: "icon", what: "the launcher icon: Home and the app drawer photographed (look at the pictures; nothing is asserted)",
    run: async ({ device, shot: take }) => {
      const [w, h] = await screenSize(device);
      await sh(device, "input keyevent 3");
      await sleep(2500);
      await take("icon-home-screen");
      await sh(device, `input swipe ${w / 2} ${Math.round(h * 0.85)} ${w / 2} ${Math.round(h * 0.2)} 300`);
      await sleep(2000);
      await take("icon-app-drawer");
    } }
];

// every check after `home` starts from a page that answers (one that died with the app does not take the rest down), and one marked `at: "home"` from the home screen
const CHECKS = STEPS.map(c => (c.id === "splash" || c.id === "home" ? c : { ...c, run: async ctx => { await live(ctx); if (c.at === "home") await toHome(ctx.page); return c.run(ctx); } }));

// a phone's screen on the emulator's default profile: 1600x720 at density 280 is about 914x411 CSS px (a pixel_6 profile at 2400x1080 was too heavy for the software renderer: ANRs of the launcher);
// ANR dialogs are hidden; the app is not running yet (the first check starts it), so no configuration change reaches it
const SCREEN = { size: "1600x720", density: 280 };
async function setScreen(device) {
  await sh(device, "settings put global hide_error_dialogs 1");
  await sh(device, `wm size ${SCREEN.size}`);
  await sh(device, `wm density ${SCREEN.density}`);
  await sleep(3000);
  say(`  screen set to ${SCREEN.size} at density ${SCREEN.density}`);
}
async function resetScreen(device) {
  await sh(device, "wm size reset");
  await sh(device, "wm density reset");
  await sh(device, "settings put global hide_error_dialogs 0");
}

async function main() {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(LOG, "# Device tour (SPEC-054 step 7)\n\n");   // every line `say` prints is appended at once: the log is whole even when the run dies
  await execute({ name: "app-tour", checks: CHECKS, out: OUT, say, always: true, maxMin: 52, setup: ctx => setScreen(ctx.device), teardown: resetScreen, extra: device => ({ shot: name => shot(device, name), onAttach: page => listen(page, "app") }) });
}

if (require.main === module) main().catch(e => { say(`FAIL tour: ${e.stack || e}`); process.exit(1); });

module.exports = { CHECKS };
