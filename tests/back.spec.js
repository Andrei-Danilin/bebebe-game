// SPEC-033 AC 13 (D-14): the system Back (Android, installed or in the browser) and Escape on the home screen ask "Leave the game?".
// - history.pushState keeps one guard entry on top (pushed at the player's first tap or key but Escape — Chrome skips entries made
//   before a user activation): a real Back (popstate) lands one entry below it; the game handles that Back and
//   puts the guard back, so one Back = one step. On the home screen the dialog opens with the guard back under it (another Back = No).
// - Back anywhere else does what Escape / ◀ does there (goBack): map → home, card → map, play → pause, pause → play, win → map…
// - Yes goes back in history past the guard (the installed app closes); the tests count the leaves with __bb.back.noLeave so nothing
//   really leaves, and one test leaves for real. With nothing behind the game Yes closes the window; refused, the game steps off its guard.
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { openGame, frames, padPress, stubPads, systemBack } = require("./helpers");

const dialog = page => page.evaluate(() => {
  const el = document.getElementById("leave");
  return el ? { text: el.firstChild.firstChild.textContent, buttons: [...el.querySelectorAll("button")].map(b => b.textContent), hl: [...el.querySelectorAll("button")].map(b => b.classList.contains("hl")) } : null;
});
const mode = page => page.evaluate(() => window.__bb.mode);
const guard = page => page.evaluate(() => !!(history.state && history.state.bbGuard));
// the player's first key: puts the guard entry on (a Shift press does nothing in the game; any key but Escape — a user activation)
const touch = page => page.keyboard.press("Shift");
const press = (page, text) => page.locator("#leave button", { hasText: new RegExp(`^${text}$`) }).click();

test("a Back on the home screen asks 'Leave the game?'; No keeps home and the next Back asks again", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  expect(await guard(page), "no guard entry before the first touch").toBe(false);
  await touch(page);
  expect(await guard(page), "the guard entry is on top from the first key on").toBe(true);
  const len = await page.evaluate(() => history.length);
  await systemBack(page);
  expect(await dialog(page)).toMatchObject({ text: "Leave the game?", buttons: ["Yes", "No"] });
  expect(await mode(page), "still home").toBe("home");
  expect((await dialog(page)).hl, "the highlight starts on No (the safe button)").toEqual([false, true]);
  await press(page, "No");
  expect(await dialog(page)).toBe(null);
  expect([await mode(page), await guard(page), await page.evaluate(() => history.length)], "No: home, the guard back on top, no entry added").toEqual(["home", true, len]);
  await systemBack(page);                                   // the next Back asks again
  expect(await dialog(page)).not.toBe(null);
  await systemBack(page);                                   // a Back with the dialog open is a No
  expect([await dialog(page), await guard(page)]).toEqual([null, true]);
  expect(errors).toEqual([]);
});

test("Yes leaves: the path is called once and the dialog closes (nothing really leaves with noLeave)", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.back.noLeave = true; window.__bb.mode = "home"; });
  await touch(page);
  await systemBack(page);
  await press(page, "Yes");
  expect(await page.evaluate(() => window.__bb.back.leaves)).toBe(1);
  expect(await dialog(page)).toBe(null);
  expect(errors).toEqual([]);
});

test("Yes really goes back in history, past our guard entry", async ({ page }) => {
  const errors = await openGame(page);
  await page.goto("about:blank");
  await page.goto("http://localhost:" + (process.env.PORT || 8123) + "/index.html");
  await page.waitForFunction(() => window.__bbReady === true);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await touch(page);
  await systemBack(page);
  await Promise.all([page.waitForURL("about:blank"), press(page, "Yes")]);
  expect(page.url()).toBe("about:blank");
  expect(errors.filter(e => !/closed|destroyed|Execution context/.test(e))).toEqual([]);
});

test("Escape on the home screen asks too; Escape again, or Enter on the highlighted No, closes it", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.back.noLeave = true; window.__bb.mode = "home"; });
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await dialog(page)).toMatchObject({ text: "Leave the game?", buttons: ["Yes", "No"] });
  expect(await guard(page), "Escape is no user activation (Chrome): it puts no guard entry on").toBe(false);
  await page.keyboard.press("Escape");
  expect(await dialog(page), "Escape again = No").toBe(null);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");                 // the highlight starts on No
  expect(await dialog(page)).toBe(null);
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowLeft");             // ← moves to Yes, Enter presses it
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__bb.back.leaves)).toBe(1);
  expect(await mode(page)).toBe("home");
  expect(errors).toEqual([]);
});

test("a Back elsewhere does what Escape does there, one step per Back", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.openMap(); });
  await touch(page);
  await frames(page);
  const len = await page.evaluate(() => history.length);
  await systemBack(page);
  expect([await mode(page), await dialog(page), await guard(page), await page.evaluate(() => history.length)], "map → home, one step").toEqual(["home", null, true, len]);
  await page.evaluate(() => { const b = window.__bb; b.openMap(); b.chooseStop(1); });
  await frames(page);
  expect(await mode(page)).toBe("levelCard");
  await systemBack(page);
  expect(await mode(page), "card → map").toBe("map");
  await systemBack(page);
  expect(await mode(page), "map → home").toBe("home");
  expect(await dialog(page), "no dialog until the next Back on home").toBe(null);
  await page.evaluate(() => { window.__bb.startGame(1); });
  await frames(page);
  await systemBack(page);
  expect(await mode(page), "play → pause").toBe("pause");
  await systemBack(page);
  expect(await mode(page), "pause → play").toBe("play");
  await page.evaluate(() => { window.__bb.mode = "win"; });
  await systemBack(page);
  expect(await mode(page), "win → map").toBe("map");
  expect(errors).toEqual([]);
});

test("a synthetic popstate on the map goes home; one on home asks", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.openMap(); });
  await frames(page);                                       // (the map's picture is in: a Back before that does nothing, SPEC-107)
  await page.evaluate(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
  expect(await mode(page)).toBe("home");
  await page.evaluate(() => { window.dispatchEvent(new PopStateEvent("popstate")); });
  expect(await dialog(page)).not.toBe(null);
  expect(errors).toEqual([]);
});

test("a reload keeps a single guard entry: one Back asks", async ({ page }) => {
  const errors = await openGame(page, { clearStorage: false });
  await touch(page);
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  expect(await guard(page)).toBe(true);
  await systemBack(page);
  expect(await dialog(page), "one Back after a reload asks").not.toBe(null);
  expect(errors).toEqual([]);
});

test("the Leave texts are in every language; the sim page has no guard", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  expect(await page.evaluate(() => window.__bb.LANGS.map(l => { const I = window.__bb.I18N[l]; return [I.leaveAsk, I.yes, I.no]; }))).toEqual([
    ["Leave the game?", "Yes", "No"], ["¿Salir del juego?", "Sí", "No"], ["Sair do jogo?", "Sim", "Não"], ["Выйти из игры?", "Да", "Нет"]]);
  expect(await guard(page), "sim mode: history untouched").toBe(false);
  expect(errors).toEqual([]);
});

// SPEC-033 review: "Yes" with nothing behind the game (an installed app, a tab with no earlier entry) closes the window. Chrome refuses
// window.close() for a window no script opened unless its history has one entry, and our guard makes it two: so when the page is still
// there after LOOK.BACK_CLOSE_WAIT, the game steps off its guard (back to its own entry: no dialog, no new guard) and the next system
// Back leaves (the Android app closes, the tab goes back). The next tap or key puts the guard back: a kid who stays is asked again.
const isOff = () => !(history.state && history.state.bbGuard);
// "Yes" pressed and the state read in one evaluate (one task): nothing of the close wait can pass in between, however slow the
// runner (CI software rendering, no retries); hide = a pagehide right after the press (the window is going away)
const yesNow = (page, hide = false) => page.evaluate(h => {
  /** @type {HTMLElement} */ (document.querySelector("#leave button")).click();   // the first button is Yes
  if (h) window.dispatchEvent(new PageTransitionEvent("pagehide"));
  return { closed: window.__closed, dialog: !!document.getElementById("leave"), guard: !!(history.state && history.state.bbGuard) };
}, hide);
// SPEC-038: the timed part of these tests (the close wait, the step off the guard) runs with the game quiet: sim mode draws no 3D
// and no 2D (the home screen's showcase game is the heaviest thing on a software-rendered CI page and starved the page's main thread
// — the timer, the history traversal, the polling — by seconds). The Back logic does not depend on drawing (back.js reads simMode
// at its start only). quiet(false) draws again (the 3D is rebuilt), for the steps that wait for frames.
const quiet = (page, on) => page.evaluate(v => { window.__bb.sim(v); }, on);
// waits (polled by time, not by animation frames: a slow software-rendered frame must not stretch the wait) for the step off the guard;
// a timeout says what the page looked like
async function steppedOff(page, wait) {
  try { await page.waitForFunction(isOff, null, { timeout: wait + 5000, polling: 50 }); }
  catch (e) {
    const state = await page.evaluate(() => ({ state: history.state, length: history.length, closed: window.__closed, dialog: !!document.getElementById("leave"), mode: window.__bb.mode })).catch(x => String(x));
    throw new Error(`no step off the guard within ${wait + 5000} ms: ${JSON.stringify(state)}`, { cause: e });
  }
}
async function refusedClose(page, query, { oneEntry = false, reopen = false } = {}) {
  await page.addInitScript(() => { window.__closed = 0; window.close = () => { window.__closed++; }; });
  // a tab with no earlier entry has history.length 2 (the game + our guard)
  if (oneEntry) await page.addInitScript(() => { Object.defineProperty(History.prototype, "length", { configurable: true, get: () => 2 }); });
  const errors = await openGame(page, { query });
  if (reopen) {                                       // a real page behind the game, to see where the next Back goes
    await page.goto("about:blank");
    await page.goto("http://localhost:" + (process.env.PORT || 8123) + "/index.html" + query);
    await page.waitForFunction(() => window.__bbReady === true);
  }
  const wait = await page.evaluate(() => window.__bb.CFG.BACK_CLOSE_WAIT * 1000);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await touch(page);
  await systemBack(page);
  await quiet(page, true);
  const t0 = Date.now();
  expect(await yesNow(page), "window.close() called; the dialog is closed; the window gets BACK_CLOSE_WAIT to close, the guard waits on top").toEqual({ closed: 1, dialog: false, guard: true });
  await steppedOff(page, wait);
  expect(Date.now() - t0, "stepped off only after BACK_CLOSE_WAIT").toBeGreaterThanOrEqual(wait - 50);
  await quiet(page, false);
  await frames(page);
  expect([await dialog(page), await mode(page), await guard(page), await page.evaluate(() => window.__bb.back.leaves)], "still here: off the guard, no dialog").toEqual([null, "home", false, 1]);
  return errors;
}
test("Yes in an installed app closes the window; if it stays open the game steps off its guard, a new tap puts it back", async ({ page }) => {
  const errors = await refusedClose(page, "?standalone=1");
  const len = await page.evaluate(() => history.length);
  await page.evaluate(() => { window.dispatchEvent(new Event("touchend")); });   // a new tap (touchend is a user activation)
  expect([await guard(page), await page.evaluate(() => history.length)], "the guard is back, in place of the old one").toEqual([true, len]);
  await touch(page);
  expect(await page.evaluate(() => history.length), "once").toBe(len);
  await systemBack(page);
  expect(await dialog(page), "the next Back asks again").not.toBe(null);
  expect(errors).toEqual([]);
});
test("Yes in a tab with no earlier entry closes the window; if it stays open the next Back leaves unasked", async ({ page }) => {
  const errors = await refusedClose(page, "", { oneEntry: true, reopen: true });
  await Promise.all([page.waitForURL("about:blank"), page.evaluate(() => { setTimeout(() => history.back(), 0); })]);   // after evaluate returns: the page goes away
  expect(page.url(), "the next Back is not intercepted").toBe("about:blank");
  expect(errors.filter(e => !/closed|destroyed|Execution context/.test(e))).toEqual([]);
});
test("a pagehide while the window closes keeps the guard; pageshow (back from the cache) steps off again after a refusal", async ({ page }) => {
  await page.addInitScript(() => { window.__closed = 0; window.close = () => { window.__closed++; }; });
  const errors = await openGame(page, { query: "?standalone=1" });
  const wait = await page.evaluate(() => window.__bb.CFG.BACK_CLOSE_WAIT * 1000);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await touch(page);
  await systemBack(page);
  await quiet(page, true);
  expect(await yesNow(page, true), "Yes, then at once a pagehide").toEqual({ closed: 1, dialog: false, guard: true });
  // proving that nothing happens: no flag tells "timer pending", so wait the close wait out (+ margin) and see the guard still there
  await page.waitForTimeout(wait + 300);                // (quiet: nothing draws while the wait runs out)
  expect(await guard(page), "closing: the guard is left alone").toBe(true);
  await quiet(page, false);
  await page.evaluate(() => { window.dispatchEvent(new PageTransitionEvent("pageshow", { persisted: true })); });
  await systemBack(page);
  await quiet(page, true);
  await press(page, "Yes");
  await steppedOff(page, wait);
  await quiet(page, false);
  expect([await page.evaluate(() => window.__closed), await dialog(page)]).toEqual([2, null]);
  expect(errors).toEqual([]);
});

// SPEC-049 AC 4: the desktop's Alt+Left and the mouse back button send an Alt keydown / a pointerup with button 3 first. They are no
// activation: they must not put the guard back (after a refused window.close the game stands off its guard, and the Back that follows must leave)
test("a modifier key, Alt+Left, BrowserBack and a mouse back button put no guard; a plain tap or key does", async ({ page }) => {
  const errors = await openGame(page);
  const fire = (type, init) => page.evaluate(([t, i]) => { window.dispatchEvent(t === "pointerup" ? new PointerEvent(t, i) : new KeyboardEvent(t, i)); }, [type, init]);
  await page.keyboard.press("Alt");
  await page.keyboard.press("Control");
  await page.keyboard.press("Meta");
  await fire("keydown", { key: "BrowserBack" });
  await fire("keydown", { key: "ArrowLeft", altKey: true });
  await fire("keydown", { key: "[", metaKey: true });
  await fire("keydown", { key: "a", repeat: true });
  await fire("pointerup", { button: 3 });
  await fire("pointerup", { button: 4 });
  expect(await guard(page), "none of these is a user activation: no guard").toBe(false);
  await fire("pointerup", { button: 0 });
  expect(await guard(page), "a plain tap puts the guard on").toBe(true);
  expect(errors).toEqual([]);
});
test("a tap during the close wait cancels the step off the guard (the player is still playing)", async ({ page }) => {
  await page.addInitScript(() => { window.__closed = 0; window.close = () => { window.__closed++; }; });
  const errors = await openGame(page, { query: "?standalone=1" });
  const wait = await page.evaluate(() => window.__bb.CFG.BACK_CLOSE_WAIT * 1000);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await touch(page);
  await systemBack(page);
  await quiet(page, true);
  expect(await yesNow(page), "Yes: window.close() called, the guard waits on top").toEqual({ closed: 1, dialog: false, guard: true });
  await page.evaluate(() => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "Alt" })); });   // not a tap: the wait goes on
  await page.evaluate(() => { window.dispatchEvent(new Event("touchend")); });                          // a tap: the wait ends
  await page.waitForTimeout(wait + 300);              // proving that nothing happens: the wait is over and the guard is still there (quiet: nothing draws meanwhile)
  expect([await guard(page), await dialog(page)], "no step off the guard").toEqual([true, null]);
  await quiet(page, false);
  await systemBack(page);
  expect(await dialog(page), "the next Back asks again").not.toBe(null);
  expect(errors).toEqual([]);
});

// SPEC-049 review: the system Back on the tutorial resume card counts as Later (back.js presses the card's [data-back] button), it is not swallowed
test("a system Back on the tutorial resume card is Later: the card closes, home stays, the flag is gone", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.progress.seen.tutorialPending = "game2"; b.askTutorialResume(); });
  expect(await page.evaluate(() => !!document.getElementById("tutorialResume")), "the card is open").toBe(true);
  await touch(page);                                  // the guard goes on at the first activation
  await systemBack(page);
  expect(await page.evaluate(() => [!!document.getElementById("tutorialResume"), !!document.getElementById("leave"), window.__bb.mode, window.__bb.progress.seen.tutorialPending, window.__bb.tutorial]),
    "Back = Later: no card, no Leave dialog, still home, no tutorial").toEqual([false, false, "home", undefined, null]);
  expect(await guard(page), "the guard is back on top").toBe(true);
  expect(errors).toEqual([]);
});
test("the guard is pushed at the first touch, not before; a pointer does it too, on its release", async ({ page }) => {
  const errors = await openGame(page);
  expect(await guard(page)).toBe(false);
  await page.mouse.move(5, 5);
  await page.mouse.down();
  await page.evaluate(() => { window.dispatchEvent(new Event("touchstart")); });
  expect(await guard(page), "a press is not yet a user activation for a touch: the release arms").toBe(false);
  await page.mouse.up();
  expect(await guard(page)).toBe(true);
  const len = await page.evaluate(() => history.length);
  await page.keyboard.press("Shift");
  expect(await page.evaluate(() => history.length), "once").toBe(len);
  expect(errors).toEqual([]);
});

test("a held Escape opens the Leave dialog and leaves it open; pad B on home asks like Escape", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await page.keyboard.down("Escape");
  await page.keyboard.down("Escape");                 // auto-repeat
  await page.keyboard.down("Escape");
  await page.keyboard.up("Escape");
  await frames(page);
  expect(await dialog(page), "still open after the repeats").not.toBe(null);
  await page.keyboard.press("Escape");
  expect(await dialog(page)).toBe(null);
  await stubPads(page);
  await padPress(page, 1);
  await page.waitForFunction(() => !!document.getElementById("leave"), null, { timeout: 5000 });
  expect(await dialog(page)).toMatchObject({ text: "Leave the game?" });
  await page.evaluate(() => { window.__pads = []; delete navigator.getGamepads; });
  expect(errors).toEqual([]);
});

test("a closed shop menu or a reset leaves no Leave dialog behind (resetMenus)", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.goBack(); });
  expect(await dialog(page)).not.toBe(null);
  await page.evaluate(() => window.__bb.resetMenus());
  expect(await dialog(page)).toBe(null);
  expect(errors).toEqual([]);
});

// SPEC-050 AC 8 (review fix): one generic card cancel (ui/card.js cardCancel) — Escape presses the way out of the TOP card
test("Escape closes the top card: a grown-ups card (its ✕), and an Oops card over a Leave dialog does nothing (it has no way out)", async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.grownUps.open(); });
  await page.waitForFunction(() => !!window.__bb.grownUps.gate);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.grownUps.gate), "the parents' gate: Escape is its ✕").toBe(null);
  // the Leave dialog (its No has the way out), then an Oops card over it (no way out): Escape does not reach the card below
  await touch(page);
  await systemBack(page);
  expect(await dialog(page)).not.toBe(null);
  await page.evaluate(() => window.__bb.reportError(new Error("review fix")));
  await page.waitForSelector("#oops");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => [!!document.getElementById("oops"), !!document.getElementById("leave")]), "both cards stay").toEqual([true, true]);
  await page.evaluate(() => document.getElementById("oops").remove());
  await page.keyboard.press("Escape");
  expect(await dialog(page), "Escape on the Leave dialog alone is its No").toBe(null);
});

// SPEC-107 (B11): Escape and the pad drop a press while a screen change waits for its pictures; the system Back did not
test("a system Back while a screen waits for its picture does nothing (as Escape does), and works once the picture is there", async ({ page }) => {
  let release = () => {};
  const gate = new Promise(r => { release = r; });
  await page.route(/\/assets\/map_bg_[a-z]*\.webp$/, async route => { await gate; await route.continue(); });
  await openGame(page);
  await touch(page);
  const wait = await page.evaluate(() => window.__bb.CFG.ART_WAIT);
  await page.evaluate(() => { window.__bb.CFG.ART_WAIT = 30; window.__bb.openMap(); });
  try {
    await page.waitForFunction(() => window.__bb.artInfo.holding === true, null, { polling: 20, timeout: 15000 });
    await page.evaluate(() => { window.__popped = false; window.addEventListener("popstate", () => setTimeout(() => { window.__popped = true; }, 0), { once: true }); history.back(); });
    await page.waitForFunction(() => window.__popped === true);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.artInfo.holding]), "held: the Back changed no screen").toEqual(["map", true]);
    expect(await guard(page), "and the guard is back").toBe(true);
  } finally { release(); await page.evaluate(w => { window.__bb.CFG.ART_WAIT = w; }, wait); }
  await frames(page);
  await systemBack(page);
  expect(await mode(page), "the picture is there: Back goes home").toBe("home");
});
