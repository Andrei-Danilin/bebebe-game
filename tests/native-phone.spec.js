// SPEC-054 AC 6 / 8 (and the fullscreen button of AC 7): the game inside the Android app, with the bridge faked by an init script (src/client/native.js reads it):
// the system Back is Capacitor's App plugin event, the fullscreen button is hidden, a WebView older than Chrome 94 gets the "can't show the 3D game" screen.
const { test, expect } = require("./pw");
const { openGame, frames, HTTP_BASE, fakeBridge } = require("./helpers");

// the bridge with an App plugin: it keeps the listeners (the tests fire backButton) and counts exitApp
function appPlugin() {
  window.__app = { listeners: [], exits: 0 };
  window.Capacitor.Plugins.App = {
    addListener: (name, fn) => { window.__app.listeners.push([name, fn]); return Promise.resolve({ remove() { /* nothing to remove */ } }); },
    exitApp: () => { window.__app.exits++; return Promise.resolve(); }
  };
}
const fakeApp = page => fakeBridge(page, appPlugin);
// the system Back button, as the App plugin delivers it
async function pressBack(page) {
  await page.evaluate(() => window.__app.listeners.filter(([n]) => n === "backButton").forEach(([, f]) => f({ canGoBack: false })));
  await frames(page);
}
const mode = page => page.evaluate(() => window.__bb.mode);
const leaveCard = page => page.evaluate(() => !!document.getElementById("leave"));

test("AC 6: one backButton listener, no history guard; Back does what Escape does: map to home, a level card to the map, play to pause", async ({ page }) => {
  await fakeApp(page);
  const errors = await openGame(page);
  expect(await page.evaluate(() => window.__app.listeners.map(([n]) => n)), "registered once").toEqual(["backButton"]);
  await page.keyboard.press("Shift");
  expect(await page.evaluate(() => !!(history.state && history.state.bbGuard)), "the app's Back is an event: no history guard").toBe(false);
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.openMap(); b.chooseStop(1); });
  await frames(page);
  expect(await mode(page)).toBe("levelCard");
  await pressBack(page);
  expect(await mode(page), "card to map").toBe("map");
  await pressBack(page);
  expect(await mode(page), "map to home").toBe("home");
  await page.evaluate(() => { window.__bb.startGame(1); });
  await frames(page);
  await pressBack(page);
  expect(await mode(page), "play to pause").toBe("pause");
  await page.evaluate(() => { window.__bb.mode = "win"; });
  await pressBack(page);
  expect(await mode(page), "win to the map").toBe("map");
  expect(errors).toEqual([]);
});

test("AC 6: Back closes a card (the tutorial resume card is Later) and stays on the home screen", async ({ page }) => {
  await fakeApp(page);
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.progress.seen.tutorialPending = "game2"; b.askTutorialResume(); });
  expect(await page.evaluate(() => !!document.getElementById("tutorialResume"))).toBe(true);
  await pressBack(page);
  expect(await page.evaluate(() => [!!document.getElementById("tutorialResume"), !!document.getElementById("leave"), window.__bb.mode, window.__bb.progress.seen.tutorialPending])).toEqual([false, false, "home", undefined]);
  expect(errors).toEqual([]);
});

test("AC 6: Back on the home screen asks 'Leave the game?'; a second Back is No; Yes calls App.exitApp()", async ({ page }) => {
  await fakeApp(page);
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await pressBack(page);
  expect(await leaveCard(page), "the question").toBe(true);
  expect(await page.evaluate(() => document.getElementById("leave").textContent)).toContain("Leave the game?");
  await pressBack(page);
  expect([await leaveCard(page), await mode(page), await page.evaluate(() => window.__app.exits)], "Back on the question is No").toEqual([false, "home", 0]);
  await pressBack(page);
  await page.locator("#leave button", { hasText: /^Yes$/ }).click();
  expect(await page.evaluate(() => window.__app.exits), "Yes leaves the app").toBe(1);
  expect(await leaveCard(page)).toBe(false);
  expect(errors).toEqual([]);
});

test("AC 7: the fullscreen button is hidden in the app (the app is already full screen) and shown on the web", async ({ page }) => {
  const shown = () => page.evaluate(async () => (await import("./src/client/screen.js")).fullscreenShown());
  await openGame(page, { sim: true });
  expect(await shown(), "the web page has the Fullscreen API").toBe(true);
  await fakeApp(page);
  await openGame(page, { clearStorage: false });
  expect(await shown()).toBe(false);
});

// ---------- AC 8: the device floor ----------
const UA = v => `Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/${v}.0.0.0 Mobile Safari/537.36`;
const fakeUa = ua => Object.defineProperty(navigator, "userAgent", { get: () => ua });
async function openRaw(page, init, arg) {
  await page.addInitScript(init, arg);
  await page.goto(HTTP_BASE + "index.html", { waitUntil: "commit" });
}

const CANT = "This device can't show the 3D game";
const loadingText = page => page.evaluate(() => (document.getElementById("loading") || {}).innerText);

test("AC 8: a WebView below Chrome 94 whose modules do load (Chrome 89 to 93) shows the 'can't show the 3D game' screen and never starts", async ({ page }) => {
  await fakeApp(page);
  await openRaw(page, fakeUa, UA(93));
  await expect.poll(() => loadingText(page), { timeout: 5000 }).toContain(CANT);
  await page.waitForTimeout(1500);   // the module graph runs and stops at boot()
  expect(await page.evaluate(() => [window.__bbReady === true, document.getElementById("loading") !== null && document.getElementById("start-failed") !== null])).toEqual([false, true]);
});

test("AC 8: a WebView below Chrome 89 never runs a module (no import maps): the start script of index.html shows the same screen by itself", async ({ page }) => {
  await fakeApp(page);
  await page.route(u => u.pathname.endsWith("/src/client/main.js"), route => route.abort());   // what an engine without import maps does to the entry module
  await openRaw(page, fakeUa, UA(80));
  await expect.poll(() => loadingText(page), { timeout: 5000 }).toContain(CANT);
  expect(await page.evaluate(() => window.__bbReady === true)).toBe(false);
  // the card is the floor's, not "Something went wrong": the failed module load came after it
  expect(await loadingText(page)).not.toContain("Something went wrong");
});

test("AC 8: Chrome 94 (the floor) starts in the app; Chrome 93 on the web is not asked (the check is native only)", async ({ page }) => {
  await fakeApp(page);
  await page.addInitScript(fakeUa, UA(94));
  const errors = await openGame(page);
  expect(errors).toEqual([]);
  await page.close();
  const web = await page.context().newPage();
  await web.addInitScript(fakeUa, UA(93));
  expect(await openGame(web)).toEqual([]);
});

// ---------- AC 9: the native splash is hidden once, when the game is ready or the start failed ----------
function splashPlugin() {
  window.__splash = { hides: 0, readyAtHide: [] };
  window.Capacitor.Plugins.SplashScreen = { hide: () => { window.__splash.hides++; window.__splash.readyAtHide.push(window.__bbReady === true); return Promise.resolve(); } };
}
const splash = page => page.evaluate(() => window.__splash);

test("AC 9: the splash is hidden once, when the game is ready (not before)", async ({ page }) => {
  await fakeApp(page);
  await page.addInitScript(splashPlugin);
  await openGame(page);
  expect(await splash(page), "once, and __bbReady was already true").toEqual({ hides: 1, readyAtHide: [true] });
});

test("AC 9: a start that cannot go on (a WebView below Chrome 94) hides the splash too, so the 'can't show the 3D game' screen is seen", async ({ page }) => {
  await fakeApp(page);
  await page.addInitScript(splashPlugin);
  await openRaw(page, fakeUa, UA(93));
  await expect.poll(() => page.evaluate(() => (document.getElementById("loading") || {}).innerText), { timeout: 5000 }).toContain("This device can't show the 3D game");
  expect(await splash(page)).toEqual({ hides: 1, readyAtHide: [false] });
});

test("AC 9: a game file that does not load (no module ran at all) hides the splash: the failure card is shown", async ({ page }) => {
  await fakeApp(page);
  await page.addInitScript(splashPlugin);
  await page.route(u => u.pathname === "/src/client/look.js", route => route.abort());
  await page.goto(HTTP_BASE + "index.html", { waitUntil: "commit" });
  await expect.poll(() => page.evaluate(() => !!document.getElementById("start-failed")), { timeout: 5000 }).toBe(true);
  expect(await splash(page)).toEqual({ hides: 1, readyAtHide: [false] });
});

// ---------- SPEC-114: the exit button of the home screen (the app only) ----------
const homeButtons = page => page.evaluate(() => Object.fromEntries(window.__bb.buttonRects.map(r => [r.id, r])));
const openHome = async page => { const errors = await openGame(page); await page.evaluate(() => { window.__bb.resetMenus(); window.__bb.mode = "home"; }); await frames(page); return errors; };
const touches = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("AC 114-1: the web has no exit button on the home screen", async ({ page }) => {
  expect(await openHome(page)).toEqual([]);
  expect(Object.keys(await homeButtons(page)), "the web's home buttons").not.toContain("home:exit");
});

for (const [where, view] of [["computer", {}], ["phone 667×375", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }]]) {
  test.describe(where, () => {
    test.use(view);
    test(`AC 114-2: the app's home screen has the exit button, top left, clear of the others (${where})`, async ({ page }) => {
      await fakeApp(page);
      expect(await openHome(page)).toEqual([]);
      const all = await homeButtons(page), e = all["home:exit"], ui = await page.evaluate(() => window.__bb.uiSize);
      expect(e?.text, "its label").toBe("🚪 Exit");
      expect([e.x >= 0, e.y >= 0, e.x + e.w <= ui.w * 0.35, e.y + e.h <= ui.h * 0.25], "in the top left corner, inside the screen").toEqual([true, true, true, true]);
      expect(Object.values(all).filter(o => o !== e && touches(e, o)).map(o => o.id), "overlaps").toEqual([]);
    });
  });
}

test("AC 114-3: the exit button asks 'Leave the game?'; No stays, Yes calls App.exitApp()", async ({ page }) => {
  await fakeApp(page);
  expect(await openHome(page)).toEqual([]);
  const tapExit = async () => { expect(await page.evaluate(() => window.__bb.tapButton("home:exit")), "the button is there").toBe(true); await frames(page); };
  await tapExit();
  expect(await page.evaluate(() => [...document.querySelectorAll("#leave")].map(q => q.textContent)), "one question").toEqual([expect.stringContaining("Leave the game?")]);
  await page.locator("#leave button", { hasText: /^No$/ }).click();
  expect([await leaveCard(page), await mode(page), await page.evaluate(() => window.__app.exits)], "No stays").toEqual([false, "home", 0]);
  await tapExit();
  await page.locator("#leave button", { hasText: /^Yes$/ }).click();
  expect([await page.evaluate(() => window.__app.exits), await leaveCard(page)], "Yes leaves the app").toEqual([1, false]);
});
