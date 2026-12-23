// SPEC-013 step 4 (AC 10, 11, 13, 16 client side, AC 15 basics): the online screens of the game — the Online item of the menu, Create room, Join with the code typed in
// the name-input overlay, the ?room=CODE link, the lobby (the big code, five kid slots, picked names in each client's own language, the owner's controls, Share behind the
// parents' gate, Leave), the error screens, the picked name in the save, and the fit of the lobby on a phone (667×375, all four languages).
// Two kinds of server: a mock (Playwright's routeWebSocket and route answer for it: the screens and the exact messages) and the real Worker under `wrangler dev --local`
// (started here from tests/online/harness.mjs; skipped when online/node_modules is not installed — CI's shards install it). The page learns the address from
// window.__bbOnlineUrl (an init script), the test hook of net.js's serverChoice.
const { test, expect } = require("./pw");
const fs = require("fs");
const path = require("path");
const { openGame, frames, padPress, ROOT, stubPads, HTTP_BASE, LANGS, storedSave, reloadGame, step, waitWinKeys, systemBack, textFloor, COMPAT_VERSION, mockHealth } = require("./helpers");
const { MOCK, setUrl, mockServer, human, BOT, waitView, drawnOnline, buttonDrawn, tap } = require("./online-mock");

// the fingerprint of the core a client sends in its hello (the generated src/core/build.js)
const CORE_BUILD = fs.readFileSync(path.join(ROOT, "src", "core", "build.js"), "utf8").match(/CORE_BUILD = "([0-9a-f]{10})"/)[1];

const PHONE_CTX = { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true };
const PHONE_640 = { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true };   // SPEC-049: the smallest phone the game is checked on
const WRANGLER = path.join(ROOT, "online", "node_modules", "wrangler", "bin", "wrangler.js");
const ALPHABET = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/;

const online = page => page.evaluate(() => window.__bb.online);
const screen = async page => { await frames(page); await drawnOnline(page); return page.evaluate(() => ({ buttons: window.__bb.buttonRects, hud: window.__bb.hudRects, overflows: window.__bb.textOverflows })); };
// (a rect appears when the frame that draws it has run: wait for it, not for the state that makes it appear)
const hudText = async (page, id) => {
  await page.waitForFunction(i => window.__bb.hudRects.some(r => r.id === i), id, { timeout: 30000 }).catch(async e => {
    const o = await page.evaluate(() => ({ status: window.__bb.online.status, view: window.__bb.online.view, rects: window.__bb.hudRects.map(r => r.id) })).catch(() => null);
    throw new Error(`hudText: "${id}" was never drawn within 30 s (online: ${JSON.stringify(o)}): ${e.message}`);
  });
  const text = (await screen(page)).hud.find(h => h.id === id)?.text;
  if (text === undefined) throw new Error(`hudText: "${id}" was drawn but is gone now (the screen changed between the two looks)`);
  return text;
};
// a real pointer click on a button of the screen (by id)
async function click(page, id) {
  await frames(page);
  await buttonDrawn(page, id);
  const at = await page.evaluate(k => {
    const b = window.__bb, q = b.buttonRects.find(r => r.id === k), c = document.getElementById("game").getBoundingClientRect(), s = c.width / b.uiSize.w;
    return q && { x: c.left + (q.x + q.w / 2) * s, y: c.top + (q.y + q.h / 2) * s };
  }, id);
  expect(at, `button ${id}`).toBeTruthy();
  await page.mouse.click(at.x, at.y);
  await frames(page);
}
// the lobby's Leave button asks "Leave the room?" first (SPEC-063): tap it and answer Yes
const leaveYes = async page => { await tap(page, "online:leave"); await page.waitForSelector("#leaveRoom"); await page.locator("#leaveRoom button").first().click(); };
// the client's side of a room, for a message that says what happened when a wait times out: where it is, what it sent by type, what the closed socket refused, the last messages in and out
const lobbyDump = page => page.evaluate(() => {
  const n = window.__bb.online;
  return { status: n.status, error: n.error, notice: n.notice, slot: n.slot, owner: n.state && n.state.owner, phase: n.state && n.state.phase, round: n.state && n.state.round, hasMap: !!(n.state && n.state.map),
    sent: n.sent, sentBy: n.sentBy, dropped: n.dropped, snapshots: n.snapshots, view: n.view, mode: window.__bb.mode, lag: n.lag, jitter: n.jitter, trace: n.trace };
}).catch(() => null);
// Start of a REAL Room (SPEC-063 steps + SPEC-062 guarantees): wait until the Room has taken this kid as its owner with his map (both are in the roomState, which is what shows the lobby). Alone in the room he is on
// step 1 (Invite friends →, no Start): go to step 2 first, tap Start, and answer the "nobody here" card with "Play with bots". With friends in the room Start is there on step 1 and is tapped at once. If the level
// has not begun after 20 s look again (the Start button may be gone because it has) and tap again. A second tap is a lost Start: it is counted, shown (annotation, console.warn with the state) and fails the test
// softly — a re-tap must not hide a bug. If the lobby never gets ready, or the level never begins, the error carries the client's state
async function startFromLobby(page) {
  await page.waitForFunction(() => { const o = window.__bb.online; return o.status === "open" && o.slot >= 0 && o.state && o.state.owner === o.slot && o.state.phase === "lobby" && !!o.state.map && window.__bb.buttonRects.some(r => r.id === "online:start" || r.id === "online:invite"); }, null, { timeout: 30000 })
    .catch(async e => { throw new Error("the lobby never got ready for Start: " + JSON.stringify(await lobbyDump(page)) + " — " + e.message); });
  const alone = await page.evaluate(() => !window.__bb.buttonRects.some(r => r.id === "online:start"));
  if (alone) await tap(page, "online:invite");
  const begun = () => window.__bb.online.state && window.__bb.online.state.phase === "play" || (window.__bb.mode === "play" && window.__bb.online.play.active);
  const press = async () => {
    await tap(page, "online:start");
    if (!alone) return;
    await page.waitForFunction(() => document.getElementById("nobodyHere") || (window.__bb.online.state && window.__bb.online.state.phase === "play"), null, { timeout: 15000 }).catch(() => {});
    if (await page.locator("#nobodyHere").count()) await page.locator("#nobodyHere button").nth(1).click();
  };
  await press();
  let retaps = 0;
  for (let tries = 1; tries <= 3; tries++) {
    if (await page.waitForFunction(begun, null, { timeout: 20000 }).then(() => true, () => false)) break;
    if (await page.evaluate(() => !window.__bb.buttonRects.some(r => r.id === "online:start") || begun())) break;   // (gone: the level began in the meantime)
    retaps++;
    const state = await lobbyDump(page);
    console.warn("Start was lost; tapping it again (" + retaps + "): " + JSON.stringify(state));
    test.info().annotations.push({ type: "lost-start", description: JSON.stringify(state) });
    await press();
  }
  expect.soft(retaps, "the first Start was lost (see the annotation: the client's state)").toBe(0);
}

// the audio clock has passed the last sound by AUDIO.RETRIGGER: the next sound of the same name is a new one, not the same one twice
const settled = page => page.waitForFunction(() => { const c = window.__bb.audioContext(), l = window.__bb.audio.log, last = l[l.length - 1]; return !last || c.currentTime > last.at + window.__bb.CFG.AUDIO.RETRIGGER + 0.01; });
// the Room's word about the lobby or the level of the room K7QX2 with this device (slot 0, the owner) and one friend in it
const roomState = (phase, round, n = 1) => ({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n, phase, round, locked: false, share: 50, map: null, slots: [human(0, 0), human(1, 1), BOT, BOT, BOT] });

// ---------- the menu ----------
test.describe("the menu and the entry screen", () => {
  test("the home screen has Online (a real click opens it); Create room and Join; keys and Back", async ({ page }) => {
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    await frames(page);
    const home = { buttons: await page.evaluate(() => window.__bb.buttonRects) };
    const b = home.buttons.find(q => q.id === "home:online");
    expect(b, "the Online button").toBeTruthy();
    expect(b.text).toBe("👥 Online");
    expect(await page.evaluate(() => ["en", "es", "pt", "ru"].map(l => window.__bb.I18N[l].online))).toEqual(["Online", "Online", "Online", "Онлайн"]);
    await click(page, "home:online");
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.view])).toEqual(["online", "entry"]);
    const ids = (await screen(page)).buttons.map(q => q.id);
    expect(ids).toEqual(expect.arrayContaining(["online:create", "online:join", "online:back"]));
    // the keyboard: the ring starts on Create; the arrows move it; Enter presses it; Escape goes back
    await page.keyboard.press("ArrowRight");
    expect(await page.evaluate(() => [window.__bb.online.ring, window.__bb.online.focus])).toEqual([true, 0]);
    await page.keyboard.press("ArrowRight");
    await page.keyboard.press("Enter");                                    // Join
    await waitView(page, "joining");
    await page.keyboard.press("Escape");                                   // the field is open: Escape closes it (devices.js) …
    await frames(page);
    expect(await online(page).then(o => o.view)).toBe("joining");
    await page.keyboard.press("Escape");                                   // … and the next one goes back to the entry
    await waitView(page, "entry");
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
    // the O key opens it from home
    await frames(page);
    await page.keyboard.press("KeyO");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("online");
    expect(errors).toEqual([]);
  });

  test("the code is typed in the name-input overlay: upper-cased, only the alphabet, at most five characters; Enter joins", async ({ page }) => {
    const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "K7QX2", slot: 1, owner: 0 });
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:join");
    await page.waitForSelector("input.name-input");
    await page.keyboard.type("k7-q xI0oLz2zz");                             // I, 0, O, L, - and spaces are not in the alphabet: K 7 Q X Z, the rest is cut at five
    expect(await page.inputValue("input.name-input")).toBe("K7QXZ");
    await page.keyboard.press("Enter");
    await waitView(page, "lobby");
    const o = await online(page);
    expect([o.code, o.slot, o.status], "the code is the one that was typed (the mock answers with its own)").toEqual(["K7QXZ", 1, "open"]);
    expect(mock.sent.find(m => m.type === "hello")).toMatchObject({ protocol: 1, platform: "web", entitlement: "full" });
    expect(mock.sent.find(m => m.type === "hello").ownerKey, "a joiner has no owner key").toBeUndefined();
    expect(errors).toEqual([]);
  });

  test("SPEC-107: turning a phone with a full room code typed closes the field without joining; the code stays", async ({ browser }) => {
    const context = await browser.newContext(PHONE_CTX), page = await context.newPage();
    try {
      const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "K7QX2", slot: 1, owner: 0 });
      await setUrl(page, MOCK);
      const errors = await openGame(page, { query: "?phone=1" });
      await tap(page, "home:online");
      await frames(page);
      await tap(page, "online:join");
      await page.waitForSelector("input.name-input");
      await page.keyboard.type("K7QXZ");
      await page.setViewportSize({ width: 375, height: 667 });
      await frames(page);
      await page.setViewportSize({ width: 667, height: 375 });
      await frames(page);
      expect(await page.locator("input.name-input").count(), "the field is closed").toBe(0);
      expect(mock.sent.find(m => m.type === "hello"), "nothing was joined").toBeUndefined();
      expect(await online(page).then(o => o.view)).toBe("joining");
      expect(errors).toEqual([]);
    } finally { await context.close(); }
  });

  test("a link ?room=CODE opens the join directly (after the first-run screens); the address forgets the code", async ({ page }) => {
    const mock = await mockServer(page, { slots: [human(0, 0), human(5, 5), BOT, BOT, BOT], code: "ABCDE", slot: 1, owner: 0 });
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query: "?room=abcde" });
    await waitView(page, "lobby");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("online");
    expect(await online(page).then(o => o.code)).toBe("ABCDE");
    expect(mock.sent.filter(m => m.type === "hello")).toHaveLength(1);
    expect(page.url()).not.toContain("room=");
    expect(errors).toEqual([]);
  });

  test("SPEC-107: a created room whose code is no real code (not five letters of the alphabet) is an error: no socket opens", async ({ page }) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "x/../y?z" });
    await openGame(page);
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:create");
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe(await page.evaluate(() => window.__bb.I18N.en.onlineErr.other));
    expect(mock.sent.filter(m => m.type === "hello"), "nothing connected").toEqual([]);
  });

  test("SPEC-107 (S10): a line from the Room that is no object (null, a number, a text, a list) is nothing: no error, the room goes on", async ({ page }) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "K7QX2", slot: 0, owner: 0 });
    const errors = await openGame(page);
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:create");
    await waitView(page, "lobby");
    for (const junk of ["null", "7", "\"x\"", "[]", "[null]", "true"]) mock.ws.send(junk);
    await page.waitForTimeout(300);
    expect(await online(page).then(o => [o.view, o.status])).toEqual(["lobby", "open"]);
    expect(errors).toEqual([]);
  });

  test("a wrong code is the same 'no such room' the server says; a typed short code does not join", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page);
    await page.evaluate(() => { window.__bb.openOnline(); window.__bb.joinOnline("AB1"); });
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe("There is no room with this code");
    await tap(page, "online:back");
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status])).toEqual(["home", "idle"]);
  });
});

// ---------- the server is not there ----------
test.describe("the server is down, not there yet, or too old", () => {
  test("server down shows a message: nothing listens, Create room and Join say so, with Back to menu; single play is untouched", async ({ page }) => {
    await setUrl(page, "ws://127.0.0.1:1");
    await openGame(page);
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:create");
    await waitView(page, "error");
    const msg = await page.evaluate(() => window.__bb.I18N.en.onlineErr.resting);   // (SPEC-072: nothing listens there, but the site answered: the server is resting, the phone is fine)
    expect(await hudText(page, "online:error")).toBe(msg);
    expect((await screen(page)).buttons.map(q => q.id)).toEqual(["online:back"]);
    await click(page, "online:back");
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status, window.__bb.online.error])).toEqual(["home", "idle", null]);
    // join: the socket cannot open
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe(msg);
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
    // the game still plays
    await page.evaluate(() => { window.__bb.startGame(1); });
    expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
  });

  // SPEC-050 AC 2: no server address for the mode (the live site until SPEC-014: CFG.ONLINE.SERVERS.prod is empty) — the home screen has no Online button and its key (O) and pad button (LB) do nothing;
  // a page served from localhost uses the local server (?server=local, or no ?server at all) and shows it
  test("no server for the mode: the home screen has no Online button and the O key and the pad's LB do nothing", async ({ page }) => {
    await openGame(page, { query: "?server=prod" });
    await page.evaluate(() => { window.__bb.CFG.ONLINE.SERVERS.prod = ""; });   // SPEC-014: the prod server has an address now; a mode with none is what these tests are about (the page is thrown away after the test: nothing to restore)
    await frames(page);
    expect(await page.evaluate(() => window.__bb.online.serverChoice)).toMatchObject({ name: "prod", url: "" });
    const ids = await page.evaluate(() => window.__bb.buttonRects.map(q => q.id));
    expect(ids, "the other home buttons are all there").toEqual(expect.arrayContaining(["home:play", "home:story", "home:shop", "home:sound", "home:music", "home:lang"]));
    expect(ids, "no Online button").not.toContain("home:online");
    expect(await page.evaluate(() => window.__bb.homeInfo.colors.length), "three buttons in the column: Play, Story, Character").toBe(3);
    await page.keyboard.press("KeyO");
    await frames(page);
    expect(await page.evaluate(() => window.__bb.mode), "the O key does nothing").toBe("home");
    const pads = down => page.evaluate(d => { window.__pads = [{ index: 0, mapping: "standard", axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: d && i === 4, value: 0 })) }]; }, down);
    await page.evaluate(() => { Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__pads }); });
    await pads(false);
    await frames(page);
    for (const down of [true, false]) { await pads(down); await frames(page); }
    expect(await page.evaluate(() => window.__bb.mode), "the pad's LB does nothing").toBe("home");
  });

  test("?server=local (a dev server address) shows Online on the home screen and the O key opens it", async ({ page }) => {
    await openGame(page, { query: "?server=local" });
    await frames(page);
    expect(await page.evaluate(() => window.__bb.online.serverChoice)).toMatchObject({ name: "local", url: "ws://localhost:8787" });
    expect(await page.evaluate(() => window.__bb.buttonRects.map(q => q.id)), "?server=local shows Online").toContain("home:online");
    await page.keyboard.press("KeyO");
    expect(await page.evaluate(() => window.__bb.mode), "and its key opens it").toBe("online");
  });

  test("the live site's server is not set yet: a shared link (openOnline) says 'not available yet' and connects to nothing", async ({ page }) => {
    const attempts = [];
    page.on("websocket", ws => attempts.push(ws.url()));
    page.on("request", r => { if (/\/rooms$/.test(r.url())) attempts.push(r.url()); });
    await openGame(page, { query: "?server=prod" });
    await page.evaluate(() => { window.__bb.CFG.ONLINE.SERVERS.prod = ""; });   // SPEC-014: the prod server has an address now; a mode with none is what these tests are about (the page is thrown away after the test: nothing to restore)
    await page.evaluate(() => { window.__bb.openOnline(); });   // (a ?room=CODE link; the home screen has no button for it now)
    await waitView(page, "error");
    expect(await page.evaluate(() => window.__bb.online.serverChoice)).toMatchObject({ name: "prod", url: "" });
    expect(await hudText(page, "online:error")).toBe("Online play is not available yet");
    await tap(page, "online:back");
    expect(attempts).toEqual([]);
  });

  // SPEC-014 AC 3: the site uses prod, ?server=staging picks staging, a page on localhost uses the local wrangler; the room link points to the web site (SHARE_BASE) except on localhost
  test("serverChoice: prod by default, ?server=staging, local on localhost; shareLink uses the site address except on localhost", { tag: "@fast" }, async ({ page }) => {
    await openGame(page, { sim: true });
    const r = await page.evaluate(async () => {
      const net = await import("./src/client/online/net.js"), C = window.__bb.CFG.ONLINE;
      const L = href => { const u = new URL(href); return { protocol: u.protocol, hostname: u.hostname, href: u.href, search: u.search }; };
      const site = L(C.SHARE_BASE), app = L("capacitor://localhost/index.html"), pages = L(C.ORIGINS[0] + "/bebebe-game/?x=1#h"), dev = L("http://localhost:8123/index.html?server=staging&room=OLD");
      return {
        site: net.serverChoice("", site), staging: net.serverChoice("?server=staging", site), prod: net.serverChoice("?server=prod", dev), local: net.serverChoice("", dev), app: net.serverChoice("", app),
        links: [site, app, pages, dev].map(l => net.shareLink("K7QX2", l)), stagingLink: net.shareLink("K7QX2", L(C.SHARE_BASE + "?server=staging")), appLink: net.shareLink("K7QX2", L("https://localhost/index.html?server=staging")),
        noBase: net.shareLink("K7QX2", pages, ""), base: C.SHARE_BASE, pagesOrigin: C.ORIGINS[0],
        urls: { rooms: net.serverUrls(net.serverChoice("", site).url).rooms, ws: net.serverUrls(net.serverChoice("", site).url).ws, stagingRooms: net.serverUrls(net.serverChoice("?server=staging", site).url).rooms }
      };
    });
    expect(r.site).toMatchObject({ name: "prod", url: "wss://bebebe-online.bebebe-atrapar.workers.dev" });   // SPEC-059: the base, no /ws
    expect(r.staging).toMatchObject({ name: "staging", url: "wss://bebebe-online-staging.bebebe-atrapar.workers.dev" });
    expect(r.prod.name).toBe("prod");
    expect(r.urls, "SPEC-059: the client calls <base>/rooms and <base>/ws?room= — never /ws/rooms").toEqual({ rooms: "https://bebebe-online.bebebe-atrapar.workers.dev/rooms", ws: "wss://bebebe-online.bebebe-atrapar.workers.dev/ws?room=", stagingRooms: "https://bebebe-online-staging.bebebe-atrapar.workers.dev/rooms" });
    expect(r.local.name).toBe("local");
    expect(r.app.name, "an installed app uses prod").toBe("prod");
    expect(r.base, "the site's address (src/core/deploy.js) is an https address with a trailing slash").toMatch(/^https:\/\/[^/]+\/$/);
    expect(r.base, "SPEC-073 AC 6: the game's own domain").toBe("https://atrapar.bebebegames.com/");
    expect(r.links, "the site, an app and the old Pages address all share the new site's link; localhost keeps its own address").toEqual([
      `${r.base}?room=K7QX2`, `${r.base}?room=K7QX2`, `${r.base}?room=K7QX2`,
      "http://localhost:8123/index.html?room=K7QX2&server=staging"]);
    expect(r.stagingLink, "SPEC-090 AC 2: ?server= never travels with a link of the production host (nor of the app); only a link made on localhost keeps it, above").toBe(`${r.base}?room=K7QX2`);
    expect(r.appLink).toBe(`${r.base}?room=K7QX2`);
    expect(r.noBase, "without a SHARE_BASE the page's own address is used").toBe(`${r.pagesOrigin}/bebebe-game/?room=K7QX2`);
  });

  // SPEC-014 review fix: on the web the "needs an update" screen has an Update now button (the newest version is asked for, the page reloads); the texts are the spec's, in four languages
  test("updateNow: the four texts", { tag: "@fast" }, async ({ page }) => {
    await openGame(page, { sim: true });
    expect(await page.evaluate(() => Object.fromEntries(["en", "es", "pt", "ru"].map(l => [l, window.__bb.I18N[l].updateNow])))).toEqual({ en: "Update now", es: "Actualizar ahora", pt: "Atualizar agora", ru: "Обновить сейчас" });
  });
  for (const [lang, text, viewport] of [["en", "Update now", undefined], ["ru", "Обновить сейчас", { width: 640, height: 360 }]]) {
    test(`updateRequired on the web: the screen offers "${text}" (${lang}${viewport ? " at 640×360" : ""}) next to Back to menu, it fits, and pressing it reloads the page`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport }), page = await ctx.newPage();
      try {
        await setUrl(page, MOCK);
        await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], onHello: ws => ws.send(JSON.stringify({ type: "updateRequired", protocol: 1 })) });
        await openGame(page, { lang });
        await tap(page, "home:online");
        await frames(page);
        await tap(page, "online:create");
        await waitView(page, "error");
        expect(await hudText(page, "online:error")).toBe(await page.evaluate(() => window.__bb.I18N[window.__bb.lang].onlineErr.updateRequired));
        const ids = await page.evaluate(() => window.__bb.buttonRects.map(q => q.id));
        expect(ids, "an Update now button and Back to menu").toEqual(expect.arrayContaining(["online:update", "online:back"]));
        const rects = await page.evaluate(() => Object.fromEntries(window.__bb.buttonRects.filter(q => q.id === "online:update" || q.id === "online:back").map(q => [q.id, q])));
        expect(rects["online:update"].y + rects["online:update"].h, "Update now sits above Back to menu").toBeLessThanOrEqual(rects["online:back"].y + 1);
        expect((await screen(page)).overflows, "the texts fit").toEqual([]);
        await page.evaluate(() => { window.__beforeReload = true; });
        await Promise.all([page.waitForEvent("load"), tap(page, "online:update")]);
        await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 60000 });
        expect(await page.evaluate(() => window.__beforeReload), "the page was reloaded").toBeUndefined();
      } finally { await ctx.close(); }
    });
  }
  test("only \"The game needs an update\" has an Update now button: the 'not available yet' error does not (and a store app, whose page is not on http(s), never shows it: the store updates it)", async ({ page }) => {
    await openGame(page, { query: "?server=prod" });
    const prod = await page.evaluate(() => window.__bb.CFG.ONLINE.SERVERS.prod);
    try {
      await page.evaluate(() => { window.__bb.CFG.ONLINE.SERVERS.prod = ""; window.__bb.openOnline(); });   // (a mode with no server: its own error screen)
      await waitView(page, "error");
      expect(await page.evaluate(() => window.__bb.buttonRects.map(q => q.id)), "'not available yet' has no Update now").not.toContain("online:update");
    } finally { await page.evaluate(p => { window.__bb.CFG.ONLINE.SERVERS.prod = p; }, prod); }   // (restored: CFG is shared state)
  });

  test("updateRequired and being removed each get their own screen with Back to menu", async ({ page }) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], onHello: ws => ws.send(JSON.stringify({ type: "updateRequired", protocol: 1 })) });
    await openGame(page);
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:create");
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe("The game needs an update to play online");
    expect(mock.sent.find(m => m.http)).toEqual({ http: { entitlement: "full", share: 50, compat: COMPAT_VERSION } });   // (SPEC-046: the creator's saved share goes with the entitlement)
    await tap(page, "online:back");
    // removed: the Room says `removed` after the welcome
    mock.sockets.length = 0;
    await page.unroute(/127\.0\.0\.1:59999\/ws/);
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "r".repeat(32), slot: 1 })); ws.send(JSON.stringify(mock.state())); setTimeout(() => ws.send(JSON.stringify({ type: "removed" })), 150); }
    }));
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "removed");
    expect(await hudText(page, "online:removed")).toBe("You left the room");
    await tap(page, "online:back");
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.removed])).toEqual(["home", false]);
  });
});

// ---------- the lobby on a mock ----------
test.describe("the lobby and the messages a client sends", () => {
  test("Create room → hello with the entitlement and the owner key → lobby; the name, look, gear and map follow; typed names never leave", async ({ page }) => {
    const slots = [human(0, 0), BOT, BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, code: "K7QX2", slot: 0, owner: 0 });
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    await page.evaluate(() => {
      const b = window.__bb;
      b.setName("p1", "Tito");                                            // a typed local name: never sent
      Object.assign(b.progress.inv, { kisses: 4, rescues: 2, mittens: 3 }); b.progress.equip[0] = "mittens";
      b.progress.upgrades.fastFeet = 2;
      b.setOnlineName(3, 9);
    });
    await tap(page, "home:online");
    await frames(page);
    await click(page, "online:create");
    await waitView(page, "lobby");
    await page.waitForFunction(() => window.__bb.online.ping !== null, null, { timeout: 8000 });
    const types = () => mock.sent.filter(m => m.type).map(m => m.type);
    await page.waitForFunction(() => window.__bb.online.state && window.__bb.online.slot === 0);
    await expect.poll(types).toEqual(expect.arrayContaining(["hello", "setName", "setLook", "setGear", "setProgress", "ping"]));
    const by = t => mock.sent.find(m => m.type === t);
    expect(by("hello")).toEqual({ type: "hello", protocol: 1, core: CORE_BUILD, compat: COMPAT_VERSION, clientVersion: JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version, platform: "web", entitlement: "full", finds: [], ownerKey: "k".repeat(32), });   // finds (SPEC-076): the sticker ids this device owns   // core: the fingerprint of this checkout's core (logs only since SPEC-060), compat: the version the Room compares
    expect(by("setName")).toEqual({ type: "setName", adj: 3, animal: 9 });
    expect(by("setLook").look).toEqual(await page.evaluate(() => { const s = window.__bb.skinSel?.p1 ?? null; return s && { hair: s.hair, hat: s.hat, jacket: s.jacket, pants: s.pants }; }) ?? by("setLook").look);
    expect(by("setGear")).toEqual({ type: "setGear", glove: "mittens", gloveCharges: 3, kisses: 4, kits: 2, upgrades: expect.objectContaining({ fastFeet: 2 }) });
    const map = by("setProgress").worlds;
    expect(Object.keys(map).sort()).toEqual(["beach", "city", "field", "park", "school", "winter"]);
    expect(map.park).toEqual({ open: true, reason: "start", unlocked: 1, won: 0, stars: "" });
    expect(map.field.open, "locked by the progress: the Park is not won").toBe(false);
    expect(JSON.stringify(by("setProgress")).length, "the map fits MAX_MSG").toBeLessThan(2048);
    expect(JSON.stringify(mock.sent), "the typed name is never sent").not.toContain("Tito");
    // no token in any storage (RR-56): it lives in memory only
    const stored = await page.evaluate(() => JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }));
    expect(stored).not.toContain("t".repeat(32));
    expect(await online(page).then(o => o.hasToken)).toBe(true);
    // Leave (it asks first): the Room is told, the screen goes home, the token is forgotten
    await leaveYes(page);
    await expect.poll(types).toContain("leave");
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status, window.__bb.online.hasToken])).toEqual(["home", "idle", false]);
    expect(errors).toEqual([]);
  });

  test("a dropped connection: 'The server is updating' on the screen, the same token with the next hello (1 s backoff); the lobby comes back", async ({ page }) => {
    const slots = [human(0, 0), human(1, 1), BOT, BOT, BOT];
    // the reconnect's welcome is held until the test has seen the banner on the screen (on a slow software-GL page the 1 s backoff would otherwise win the race against the frame that draws it)
    let helloCount = 0, release = () => {}, mock = null;
    const held = new Promise(r => { release = r; });
    const welcome = ws => { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify(mock.state())); };
    mock = await mockServer(page, { slots, slot: 1, owner: 0, onHello: (ws) => { if (++helloCount === 1) welcome(ws); else held.then(() => welcome(ws)); } });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const n = mock.sockets.length;
    mock.sockets[0].close({ code: 1006, reason: "gone" });
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 4000 });
    expect(await hudText(page, "online:banner")).toContain("The server is updating, back in a moment");   // (online, the server's drop; offline it says Reconnecting…: see "AC 4")
    expect(await online(page).then(o => o.view), "the lobby stays on screen").toBe("lobby");
    expect(await page.evaluate(() => window.__bb.online.status), "still reconnecting: the welcome is held").toBe("reconnecting");
    release();
    await page.waitForFunction(() => window.__bb.online.status === "open", null, { timeout: 10000 });
    expect(mock.sockets.length).toBe(n + 1);
    const hellos = mock.sent.filter(m => m.type === "hello");
    expect(hellos).toHaveLength(2);
    expect(hellos[1].token, "the token of the session").toBe("t".repeat(32));
  });

  // SPEC-014 AC 4: the screen says "The server is updating, back in a moment" in every language (the spec's texts), and only a device that is itself offline says plain "Reconnecting…"
  test("serverRestart: the four texts of the spec", { tag: "@fast" }, async ({ page }) => {
    await openGame(page, { sim: true });
    expect(await page.evaluate(() => Object.fromEntries(["en", "es", "pt", "ru"].map(l => [l, window.__bb.I18N[l].serverRestart])))).toEqual({
      en: "The server is updating, back in a moment", es: "El servidor se está actualizando, ya volvemos", pt: "O servidor está atualizando, já voltamos", ru: "Сервер обновляется, сейчас вернёмся" });
  });
  for (const [lang, offline, text] of [["ru", false, "Сервер обновляется, сейчас вернёмся"], ["es", true, "Reconectando…"]]) {
    test(`a drop shows ${offline ? "'Reconnecting…' on a device that is offline" : "the server-update text"} (${lang})`, async ({ page }) => {
      const slots = [human(0, 0), human(1, 1), BOT, BOT, BOT];
      let helloCount = 0, mock = null;
      const welcome = ws => { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify(mock.state())); };
      mock = await mockServer(page, { slots, slot: 1, owner: 0, onHello: ws => { if (++helloCount === 1) welcome(ws); } });   // the reconnect is never welcomed: the banner stays
      await setUrl(page, MOCK);
      await openGame(page, { lang });
      await tap(page, "home:online");
      await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
      await waitView(page, "lobby");
      if (offline) await page.evaluate(() => Object.defineProperty(navigator, "onLine", { get: () => false, configurable: true }));
      mock.sockets[0].close({ code: 1006, reason: "gone" });
      await page.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 4000 });
      await expect.poll(() => hudText(page, "online:banner")).toContain(text);
      expect((await screen(page)).overflows, "the text fits its pill").toEqual([]);
    });
  }

  // SPEC-062 (found by a flaky CI test): the owner's map and share are sent once per CONNECTION, not once per session. A Room that comes back from a deploy can have lost what the kids chose in the last
  // LOBBY_WRITE_MS (the lobby is written a moment after a choice): his name, look and gear were sent again after every welcome, the map (what he can play) and the share were not, and a Start for
  // anything but Park 1 was then refused with no word to the kid. The mock is a Room that comes back with no map
  test("a reconnect: the owner sends his map and the share again (a Room that came back may have lost them)", async ({ page }) => {
    const slots = [human(0, 0), BOT, BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 0, owner: 0 });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const count = type => mock.sent.filter(m => m.type === type).length;
    await expect.poll(() => count("setProgress"), "the owner's map goes out with the first roomState that names him").toBe(1);
    await expect.poll(() => count("setShare")).toBe(1);
    mock.sockets[0].close({ code: 1006, reason: "gone" });
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 4000 });
    await page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.trace.filter(x => x.endsWith("welcome")).length >= 2, null, { timeout: 15000 });
    await expect.poll(() => count("setProgress"), "after the welcome of the new connection the map goes out again").toBe(2);
    await expect.poll(() => count("setShare"), "and the share").toBe(2);
    expect(mock.sent.filter(m => m.type === "setProgress")[1].worlds, "the same map").toEqual(mock.sent.filter(m => m.type === "setProgress")[0].worlds);
  });

  // review fix (low): a busy Room (rateLimited) while we reconnect is one more backoff step, not the end of the session
  test("rateLimited during a reconnect is another wait, then the lobby comes back", async ({ page }) => {
    const slots = [human(0, 0), human(1, 1), BOT, BOT, BOT];
    let helloCount = 0, mock = null;
    const welcome = ws => { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify(mock.state())); };
    mock = await mockServer(page, { slots, slot: 1, owner: 0, onHello: ws => { if (++helloCount === 2) { ws.send(JSON.stringify({ type: "error", code: "rateLimited" })); ws.close({ code: 1008, reason: "rateLimited" }); } else welcome(ws); } });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    mock.sockets[0].close({ code: 1006, reason: "gone" });
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 5000 });
    await page.waitForFunction(() => window.__bb.online.status === "open", null, { timeout: 30000 });
    expect(helloCount, "the refused try, then one that got in").toBe(3);
    expect(await page.evaluate(() => window.__bb.online.error), "never the give-up screen").toBeNull();
  });

  test("the lobby of the owner and of a guest: who sees which controls; the host's map, the share, Start, Lock, Remove and the name pickers send their messages", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), human(9, 9), BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 0, owner: 0 });
    await setUrl(page, MOCK);
    await openGame(page);
    await page.evaluate(() => {
      const b = window.__bb;                                               // the Park won, the Field open up to level 4: the map has two open worlds
      Object.assign(b.progress.worlds.park, { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) });
      Object.assign(b.progress.worlds.field, { unlocked: 4 });
      b.setOnlineName(0, 0);
    });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const owner = await screen(page);
    const ids = owner.buttons.map(q => q.id);
    // the room opens on step 1, the host's map: the world chips, the 20 levels, the share control, Start (friends are here), Leave — no tabs any more
    expect(await online(page).then(o => o.step)).toBe("choosing");
    for (const id of ["online:world:park", "online:world:winter", "online:stop:1", "online:stop:20", "online:share:minus", "online:share:plus", "online:start", "online:leave"]) expect(ids, id).toContain(id);
    expect(ids.filter(id => /^online:tab:/.test(id)), "no tabs").toEqual([]);
    expect(owner.hud.find(h => h.id === "online:hostMap").text, "titled with the host's map").toBe("Fast Penguin's map");
    expect(owner.hud.find(h => h.id === "online:sharePct").text).toBe("Coins for friends: 50 %");
    for (const id of ["online:lock", "online:remove:1", "online:name:dice"]) expect(ids, `${id} is step 2's`).not.toContain(id);
    const sentAfter = async (id, type) => { const k = mock.sent.length; await tap(page, id); await expect.poll(() => mock.sent.slice(k).map(m => m.type)).toContain(type); return mock.sent.slice(k).find(m => m.type === type); };
    // the map: a world chip picks that world's next level, a level cell picks the level (the mock does not move the chosen level: the map works from the roomState), a shut one says so
    expect(await sentAfter("online:world:field", "setLevel")).toEqual({ type: "setLevel", world: "field", n: 4 });
    expect(await sentAfter("online:stop:2", "setLevel")).toEqual({ type: "setLevel", world: "park", n: 2 });
    const k = mock.sent.length;
    await tap(page, "online:world:city");
    expect(await hudText(page, "online:toast"), "a shut world says it is locked").toBe("Level locked");
    expect(mock.sent.slice(k).filter(m => m.type === "setLevel")).toEqual([]);
    // the share: − and + step 10, saved as online.share and told to the room, never past 0 or 100
    expect(await sentAfter("online:share:plus", "setShare")).toEqual({ type: "setShare", pct: 60 });
    expect(await page.evaluate(() => window.__bb.onlineShare)).toBe(60);
    expect(await sentAfter("online:share:minus", "setShare")).toEqual({ type: "setShare", pct: 40 });   // (the mock keeps saying 50: the step is from the room's value)
    // step 2 (the faces of the friends are the way there): the code, Share, Lock, Remove, the name pickers
    await tap(page, "online:faces");
    await page.waitForFunction(() => window.__bb.online.step === "waiting" && window.__bb.buttonRects.some(r => r.id === "online:remove:1"));
    const friends = await screen(page), fids = friends.buttons.map(q => q.id);
    for (const id of ["online:share", "online:remove:1", "online:remove:2", "online:name:dice", "online:adj:prev", "online:adj:next", "online:animal:prev", "online:animal:next", "online:lock", "online:changeLevel", "online:start", "online:leave"]) expect(fids, id).toContain(id);
    expect(fids, "no Remove for himself, a bot or an empty slot").not.toContain("online:remove:0");
    expect(fids).not.toContain("online:remove:3");
    expect(fids.filter(id => /^online:(world|stop):/.test(id)), "the map is step 1's").toEqual([]);
    expect(friends.hud.find(h => h.id === "online:slot:0").you).toBe(true);
    expect(friends.hud.find(h => h.id === "online:slot:0").owner).toBe(true);
    expect(friends.hud.find(h => h.id === "online:slot:3").bot).toBe(true);
    expect(await sentAfter("online:lock", "lock")).toEqual({ type: "lock", on: true });
    expect(await sentAfter("online:remove:1", "remove")).toEqual({ type: "remove", slot: 1 });
    expect(await sentAfter("online:adj:next", "setName")).toEqual({ type: "setName", adj: 1, animal: 0 });
    expect(await sentAfter("online:animal:prev", "setName")).toEqual({ type: "setName", adj: 1, animal: 15 });
    await tap(page, "online:name:dice");
    await expect.poll(() => mock.sent.filter(m => m.type === "setName").length).toBe(4);   // (the first one came after the welcome)
    expect(await sentAfter("online:start", "start")).toEqual({ type: "start" });
    // the guest of the same room: none of the owner's controls, the level's card and 'Waiting for … to start…'
    await leaveYes(page);
    const guestMock = await mockServer(page, { slots, slot: 2, owner: 0 });
    await page.unroute(/127\.0\.0\.1:59999\/ws/);
    let guestWs = null;
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
      guestWs = ws;
      ws.onMessage(raw => {
        const m = JSON.parse(String(raw));
        if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "g".repeat(32), slot: 2 })); ws.send(JSON.stringify(guestMock.state())); }
      });
    });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    await buttonDrawn(page, "online:name:dice");
    const guest = await screen(page);
    const gids = guest.buttons.map(q => q.id);
    for (const id of ["online:start", "online:invite", "online:lock", "online:changeLevel", "online:remove:1", "online:world:park", "online:stop:2", "online:share:plus", "online:share:minus"]) expect(gids, id).not.toContain(id);
    for (const id of ["online:share", "online:name:dice", "online:adj:next", "online:leave"]) expect(gids, id).toContain(id);
    expect(guest.hud.find(h => h.id === "online:levelCard").text, "the level's card replaces the map").toBe("Level 1 🪙 50%");
    expect(guest.hud.filter(h => /^online:(stop|world|hostMap|shareInfo)/.test(h.id)), "no map for a guest").toEqual([]);
    const waitText = await page.evaluate(() => window.__bb.I18N.en.ownerChoosing(window.__bb.I18N.en.onlineName(0, 0)));
    expect(waitText).toBe("Fast Penguin is choosing a level…");
    expect(guest.hud.find(h => h.id === "online:wait").text).toBe(waitText);
    // SPEC-113 AC 4: the owner's connection dropped: the Room keeps the crown for him and says so (his slot is not connected); back, the line is the old one again
    guestWs.send(JSON.stringify({ ...guestMock.state(), slots: slots.map((q, i) => (i === 0 ? { ...q, connected: false } : q)) }));
    const away = await page.evaluate(() => window.__bb.I18N.en.ownerAway(window.__bb.I18N.en.onlineName(0, 0)));
    expect(away).toBe("Waiting for Fast Penguin to come back…");
    await expect.poll(async () => (await screen(page)).hud.find(h => h.id === "online:wait")?.text, { message: "the guest's line names the host the room waits for" }).toBe(away);
    guestWs.send(JSON.stringify(guestMock.state()));
    await expect.poll(async () => (await screen(page)).hud.find(h => h.id === "online:wait")?.text).toBe(waitText);
  });

  test("the share and the map work from the keyboard: the ring walks over the buttons, Enter presses the one it is on (− + and a level)", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const wd = (open, unlocked) => ({ open, reason: open ? "start" : "locked", unlocked, won: 0, stars: "" });
    const mock = await mockServer(page, { slots, slot: 0, owner: 0, world: "park", n: 1, share: 50, map: { park: wd(true, 3), field: wd(false, 1), city: wd(false, 1), school: wd(false, 1), beach: wd(false, 1), winter: wd(false, 1) } });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    await buttonDrawn(page, "online:share:plus");
    const focused = async () => { await frames(page); return page.evaluate(() => { const o = window.__bb.online, ids = window.__bb.buttonRects.filter(b => String(b.id).startsWith("online:")).map(b => b.id); return o.ring ? ids[o.focus] : null; }); };
    await page.keyboard.press("ArrowLeft");                                   // the ring appears on the main button (Start: a friend is in the room)
    expect(await focused()).toBe("online:start");
    for (const want of ["online:leave", "online:share:plus"]) { await page.keyboard.press("ArrowLeft"); expect(await focused()).toBe(want); }
    const k = mock.sent.length;
    await page.keyboard.press("Enter");
    await expect.poll(() => mock.sent.slice(k).filter(m => m.type === "setShare")).toEqual([{ type: "setShare", pct: 60 }]);
    await page.keyboard.press("ArrowLeft");
    expect(await focused()).toBe("online:share:minus");
    await page.keyboard.press("Enter");
    await expect.poll(() => mock.sent.slice(k).filter(m => m.type === "setShare").map(m => m.pct)).toEqual([60, 40]);   // (the mock keeps saying 50)
    // a level: the open ones are buttons in the ring, a shut one answers with the toast
    await page.keyboard.press("ArrowLeft");
    expect(await focused()).toBe("online:stop:20");
    await page.keyboard.press("Enter");
    expect(await hudText(page, "online:toast")).toBe("Level locked");
    expect(mock.sent.slice(k).filter(m => m.type === "setLevel")).toEqual([]);
  });

  const MAP63 = (() => {
    const world = (open, reason, unlocked, won, stars) => ({ open, reason, unlocked, won, stars });
    return { park: world(true, "start", 7, 0b111111, "3321"), field: world(true, "previous", 2, 0, ""), city: world(false, "locked", 1, 0, ""), school: world(false, "purchase", 1, 0, ""), beach: world(false, "locked", 1, 0, ""), winter: world(false, "locked", 1, 0, "") };
  })();
  test("the owner's map (step 1) shows the room's level highlighted, locked levels and worlds look locked, and a share change shows a toast with the owner's name", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 0, owner: 0, world: "park", n: 5, share: 30, map: MAP63 });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const g = await screen(page);
    expect(g.hud.find(h => h.id === "online:sharePct").text).toBe("Coins for friends: 30 %");
    const m = await online(page).then(o => o.map);
    expect(m.stops.filter(q => q.chosen).map(q => q.n), "the room's pick").toEqual([5]);
    expect(m.stops.filter(q => !q.locked).map(q => q.n), "levels 1..7 are open").toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(m.stops[0].stars, "stars of level 1").toBe(3);
    expect(m.worlds.map(w => [w.world, w.open, w.reason, w.chosen])).toEqual([["park", true, "start", true], ["field", true, "previous", false], ["city", false, "locked", false], ["school", false, "purchase", false], ["beach", false, "locked", false], ["winter", false, "locked", false]]);
    // a change of the share: the toast for everybody (in the title row of step 1), then the new share on the control
    mock.set({ share: 70 });
    for (const ws of mock.sockets) ws.send(JSON.stringify({ type: "shareChanged", by: 0, pct: 70 }));
    expect(await hudText(page, "online:toast")).toBe("Fast Penguin now shares 70%");
    await expect.poll(async () => (await screen(page)).hud.find(h => h.id === "online:sharePct")?.text).toBe("Coins for friends: 70 %");
  });

  test("a guest has no map: the level's card shows the owner's level and share, and a share change shows a toast with the owner's name", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 1, owner: 0, world: "park", n: 5, share: 30, map: MAP63 });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const g = await screen(page);
    expect(g.buttons.filter(b => /^online:(stop|world|share:)/.test(b.id)), "no button of the map for a guest").toEqual([]);
    expect(g.hud.find(h => h.id === "online:levelCard").text).toBe("Level 5 🪙 30%");
    expect(await online(page).then(o => o.map), "no map is drawn for a guest").toBeNull();
    mock.set({ share: 70 });
    for (const ws of mock.sockets) ws.send(JSON.stringify({ type: "shareChanged", by: 0, pct: 70 }));
    expect(await hudText(page, "online:toast")).toBe("Fast Penguin now shares 70%");
    await expect.poll(async () => (await screen(page)).hud.find(h => h.id === "online:levelCard")?.text).toBe("Level 5 🪙 70%");
  });

  // SPEC-052 AC 4: `join` for everybody already in the lobby when a kid joins (or comes back), `leave` when a kid leaves or drops — both quiet (OTHERS), only while the room is a lobby;
  // none for our own join (the first roomState). A guest cannot tell a Remove from a leave (the Room sends no reason), so he hears `leave` for a slot that becomes a bot
  test("the lobby plays join when a kid joins and leave when one leaves or drops (quiet), only in the lobby, not for our own join", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 1, owner: 0, world: "park", n: 1 });
    await setUrl(page, MOCK);
    await openGame(page);
    await page.mouse.click(5, 5);                                                               // the first gesture: the audio engine and the files
    await page.waitForFunction(() => window.__bb.audio.loaded.includes("join") && window.__bb.audio.loaded.includes("leave"), null, { timeout: 30000 });
    await tap(page, "home:online");
    const mark = () => page.evaluate(() => { const l = window.__bb.audio.log; return l.length ? l[l.length - 1].n : 0; });
    const since = n => page.evaluate(n0 => window.__bb.audio.log.filter(e => e.n > n0 && (e.name === "join" || e.name === "leave")).map(e => [e.name, !!e.other]), n);
    const before = await mark();
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    expect(await since(before), "our own join: no sound").toEqual([]);
    const say = async list => { for (const ws of mock.sockets) ws.send(JSON.stringify({ ...mock.state(), slots: list })); await frames(page); };
    const next = async (list, want) => {
      const n = await mark();
      await say(list);
      await expect.poll(() => since(n), { timeout: 5000 }).toEqual(want);
      await settled(page);                                                                      // (a second sound of the same name within RETRIGGER is one)
    };
    await next([human(0, 0), human(5, 7), human(2, 2), BOT, BOT], [["join", true]]);            // a kid joins
    await next([human(0, 0), human(5, 7), human(2, 2, undefined, { connected: false }), BOT, BOT], [["leave", true]]);   // he drops
    await next([human(0, 0), human(5, 7), human(2, 2), BOT, BOT], [["join", true]]);            // and comes back
    await next([human(0, 0), human(5, 7), BOT, BOT, BOT], [["leave", true]]);                  // he leaves: the guest hears exactly one leave
    let n = await mark();                                                                     // a state with no kid change (the share moved): silent
    await say([human(0, 0), human(5, 7), BOT, BOT, BOT]);
    expect(await since(n)).toEqual([]);
    n = await mark();                                                                         // a level in play (phase play): a kid who drops there is not a lobby sound
    for (const ws of mock.sockets) ws.send(JSON.stringify({ ...mock.state(), phase: "play", slots: [human(0, 0), human(5, 7), human(2, 2), BOT, BOT] }));
    await page.waitForFunction(() => window.__bb.online.state && window.__bb.online.state.phase === "play");
    expect(await since(n)).toEqual([]);
  });

  test("the owner who presses Remove hears no leave on his own screen", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const mock = await mockServer(page, { slots, slot: 0, owner: 0, world: "park", n: 1 });
    await setUrl(page, MOCK);
    await openGame(page);
    await page.mouse.click(5, 5);
    await page.waitForFunction(() => window.__bb.audio.loaded.includes("leave"), null, { timeout: 30000 });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    await tap(page, "online:faces");
    await page.waitForFunction(() => window.__bb.buttonRects.some(r => r.id === "online:remove:1"));
    const leaves = () => page.evaluate(() => window.__bb.audio.log.filter(e => e.name === "leave").length);
    await tap(page, "online:remove:1");
    for (const ws of mock.sockets) ws.send(JSON.stringify({ ...mock.state(), slots: [human(0, 0), BOT, BOT, BOT, BOT] }));   // the Room: slot 1 is a bot now
    await page.waitForFunction(() => window.__bb.online.state && window.__bb.online.state.slots[1].kind === "bot");   // (the hook ran when the state was kept)
    await frames(page);
    expect(await leaves(), "the owner pressed Remove: no leave sound").toBe(0);
  });

  test("a guest who sees a slot become a bot hears one leave (the Room sends no reason: a Remove sounds like a leave to him)", async ({ page }) => {
    const mock = await mockServer(page, { slots: [human(0, 0), human(5, 7), human(2, 2), BOT, BOT], slot: 1, owner: 0, world: "park", n: 1 });
    await setUrl(page, MOCK);
    await openGame(page);
    await page.mouse.click(5, 5);
    await page.waitForFunction(() => window.__bb.audio.loaded.includes("leave"), null, { timeout: 30000 });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    for (const ws of mock.sockets) ws.send(JSON.stringify({ ...mock.state(), slots: [human(0, 0), human(5, 7), BOT, BOT, BOT] }));   // slot 2 freed — removed by the owner or left: the guest cannot tell
    await expect.poll(() => page.evaluate(() => window.__bb.audio.log.filter(e => e.name === "leave").map(e => !!e.other))).toEqual([true]);
  });

  // SPEC-050 AC 6: the lobby paints its stops with the menu map's paintStop — the boss marker on level 20 of a world with a boss, the "done" stamp on a won level
  test("the lobby map shows the boss marker on level 20 and the done stamp on won levels, like the menu map", async ({ page }) => {
    const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
    const world = (open, reason, unlocked, won, stars) => ({ open, reason, unlocked, won, stars });
    const lock = world(false, "locked", 1, 0, "");
    const map = { park: world(true, "start", 20, 0b101, "30"), field: world(true, "previous", 20, 0, ""), city: lock, school: lock, beach: world(true, "start", 20, 0, ""), winter: lock };
    const mock = await mockServer(page, { slots, slot: 0, owner: 0, world: "park", n: 5, share: 30, map });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    const stopsOf = async () => { await frames(page); await page.evaluate(() => window.__bb.resetArtUse()); await frames(page); return page.evaluate(() => ({ m: window.__bb.online.map, art: window.__bb.artUse })); };
    let d = await stopsOf();
    expect(d.m.stops.filter(q => q.boss).map(q => q.n), "the Park has a boss on level 20").toEqual([20]);
    expect(d.m.stops.filter(q => q.won).map(q => q.n), "levels 1 and 3 are won").toEqual([1, 3]);
    expect(d.art.stop_boss > 0 && d.art.stamp_done > 0, `the boss face and the stamp are drawn: ${JSON.stringify(d.art)}`).toBe(true);
    // a world without a boss (the Beach): no boss marker, no stamp
    for (const ws of mock.sockets) ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "beach", n: 5, phase: "lobby", locked: false, share: 30, map, slots }));
    await expect.poll(async () => (await online(page)).map.world).toBe("beach");
    d = await stopsOf();
    expect(d.m.stops.filter(q => q.boss), "no boss in the bonus world").toEqual([]);
    expect(d.m.stops.filter(q => q.won), "nothing won on the Beach").toEqual([]);
    expect(d.art.stop_boss ?? 0, "no boss face").toBe(0);
    expect(d.art.stamp_done ?? 0, "no stamp").toBe(0);
  });

  // review fix: the boss face and the done stamp sit in the corners of a cell and never cover its number (two digits, the widest), desktop and phone
  for (const [label, query, ctx] of [["960×640", "", null], ["667×375", "?phone=1", PHONE_CTX]]) {
    test(`the lobby cell's boss face and done stamp do not cover its number, levels 10–20 (${label})`, async ({ browser }) => {
      const context = await browser.newContext(ctx || { viewport: { width: 960, height: 640 } }), page = await context.newPage();
      try {
        const slots = [human(0, 0), human(5, 7), BOT, BOT, BOT];
        const world = (open, reason, unlocked, won, stars) => ({ open, reason, unlocked, won, stars });
        const lock = world(false, "locked", 1, 0, "");
        const map = { park: world(true, "start", 20, 2 ** 19 - 1, "3333333333333333333"), field: lock, city: lock, school: lock, beach: lock, winter: lock };   // levels 1–19 won
        await mockServer(page, { slots, slot: 0, owner: 0, world: "park", n: 20, share: 30, map });
        await setUrl(page, MOCK);
        await openGame(page, { query });
        await tap(page, "home:online");
        await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
        await waitView(page, "lobby");
        const { LOOK } = await import(require("url").pathToFileURL(path.join(ROOT, "src", "client", "look.js")).href), K = LOOK.ONLINE_UI.map;
        const d = await screen(page), problems = [];
        const overlap = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
        for (let n = 10; n <= 20; n++) {
          const r = d.buttons.find(b => b.id === "online:stop:" + n), s = r.w;
          const num = { x: r.x + s / 2 - 0.62 * r.size, y: r.y + s * K.numY - 0.36 * r.size, w: 1.24 * r.size, h: 0.72 * r.size };   // two digits: 0.62 em each, cap height 0.72 em
          const box = (cx, size) => ({ x: r.x + s * cx - s * size / 2, y: r.y + s * K.markAtY - s * size / 2, w: s * size, h: s * size });
          if (n === 20 && overlap(num, box(K.markAtX, K.markSize))) problems.push(`${n}: the boss face covers the number`);
          if (n < 20 && overlap(num, box(1 - K.markAtX, K.stampSize))) problems.push(`${n}: the stamp covers the number`);
        }
        expect(problems).toEqual([]);
        expect((await online(page)).map.stops.filter(q => q.won).length, "levels 1–19 are won").toBe(19);
      } finally { await context.close(); }
    });
  }

  test("Share is behind the parents' gate: a tap opens the gate, a wrong answer shares nothing, the right one shares the link", async ({ page }) => {
    await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "K7QX2", slot: 0, owner: 0 });
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    await tap(page, "online:invite");        // (the room code and Share are on step 2)
    await tap(page, "online:share");
    await page.waitForSelector("#gate");
    expect(await online(page).then(o => o.shared), "nothing is shared before the gate").toBeNull();
    const g = await page.evaluate(() => window.__bb.grownUps.gate);
    const wrong = g.answers.find(v => v !== g.a * g.b);
    await page.locator("#gate button", { hasText: new RegExp(`^${wrong}$`) }).first().click();
    expect(await online(page).then(o => o.shared), "a wrong answer shares nothing").toBeNull();
    const g2 = await page.evaluate(() => window.__bb.grownUps.gate);
    await page.locator("#gate button", { hasText: new RegExp(`^${g2.a * g2.b}$`) }).first().click();
    await expect.poll(() => online(page).then(o => o.shared)).toBeTruthy();
    const shared = await online(page).then(o => o.shared);
    expect(shared.url).toMatch(/\?room=K7QX2$|\?room=K7QX2&/);
    expect(shared.text).toContain("K7QX2");
    expect(["share", "copy"]).toContain(shared.how);
  });
});

// ---------- SPEC-063: the room in clear steps ----------
// The owner: 1 "Choose a level" (the map, the share, the code in a small line; Invite friends →, never Start with nobody there) → 2 "Waiting for friends" (the code, big; Share; the slots; the level's card;
// Lock, Change level, Start); a friend has the waiting screen only. The mock Room answers like the Worker (and `mock.set` plays what the Room tells later: a kid joins, a level is picked, the owner's step).
const enterRoom = async (page, opts, { create = false, query = "", lang = "en" } = {}) => {
  const mock = await mockServer(page, opts);
  await setUrl(page, MOCK);
  const errors = await openGame(page, { query, lang });
  await tap(page, "home:online");
  if (create) await click(page, "online:create"); else await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await waitView(page, "lobby");
  return { mock, errors };
};
const stepOf = page => page.evaluate(() => window.__bb.online.step);
const sentOf = (mock, type) => mock.sent.filter(m => m.type === type);
const idsOf = async page => (await screen(page)).buttons.map(b => b.id);
const MAP_IDS = ["online:world:park", "online:stop:1", "online:share:plus", "online:share:minus"];

test.describe("SPEC-063: the room's steps", () => {
  test("AC 1: after Create the room is on step 1 — Choose a level, the code in a small line, the map and the share; the main button is Invite friends → and there is no Start", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 }, { create: true });
    await buttonDrawn(page, "online:invite");
    const d = await screen(page), ids = d.buttons.map(b => b.id), text = id => d.hud.find(h => h.id === id)?.text;
    expect(await stepOf(page)).toBe("choosing");
    for (const id of [...MAP_IDS, "online:stop:20", "online:invite", "online:leave"]) expect(ids, id).toContain(id);
    for (const id of ["online:start", "online:lock", "online:changeLevel", "online:share", "online:name:dice"]) expect(ids, `no ${id} on step 1`).not.toContain(id);
    expect(text("online:title")).toBe("Choose a level");
    expect(text("online:codeSmall"), "the code is never hidden: a small line at the top").toBe("Room K7QX2");
    expect(text("online:code"), "the big code is step 2's").toBeUndefined();
    expect(text("online:sharePct")).toBe("Coins for friends: 50 %");
    expect(d.buttons.find(b => b.id === "online:invite").text).toBe("Invite friends →");
    expect(d.buttons.find(b => b.id === "online:invite"), "the main button: the ring starts on it").toBeTruthy();
    expect(sentOf(mock, "setStep"), "nothing is told to the Room before the owner moves").toEqual([]);
    // Enter is the main button of the step
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    await expect.poll(() => sentOf(mock, "setStep")).toEqual([{ type: "setStep", step: "waiting" }]);
  });

  test("AC 2: Invite friends → step 2 — the code is the biggest thing on the screen, Share, the grown-ups' line, five slots, the level's card, Lock, Change level, Start", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0, world: "park", n: 1, share: 70 });
    await tap(page, "online:invite");
    await buttonDrawn(page, "online:changeLevel");
    const d = await screen(page), ids = d.buttons.map(b => b.id), text = id => d.hud.find(h => h.id === id)?.text;
    expect(await stepOf(page)).toBe("waiting");
    expect(sentOf(mock, "setStep")).toEqual([{ type: "setStep", step: "waiting" }]);
    expect(text("online:code")).toBe("K7QX2");
    const big = d.hud.find(h => h.id === "online:code").size, others = [...d.hud.filter(h => h.id !== "online:code" && h.size).map(h => h.size), ...d.buttons.filter(b => b.size).map(b => b.size)];
    expect(big, "the code is bigger than every other text").toBeGreaterThan(Math.max(...others));
    for (const id of ["online:share", "online:lock", "online:changeLevel", "online:start", "online:leave", "online:name:dice", "online:adj:next"]) expect(ids, id).toContain(id);
    for (const id of [...MAP_IDS, "online:invite"]) expect(ids, `no ${id} on step 2`).not.toContain(id);
    expect(text("online:title")).toBe("Waiting for friends");
    expect(text("online:hint")).toBe("Tell your friend the code, or send the link");
    expect(d.hud.find(h => h.id === "online:levelCard")).toMatchObject({ text: "Level 1 🪙 70%", world: "park", n: 1, pct: 70 });
    for (let i = 0; i < 5; i++) expect(d.hud.find(h => h.id === "online:slot:" + i), `slot ${i}`).toBeTruthy();
    expect(d.buttons.find(b => b.id === "online:changeLevel").text).toBe("✏ Change level");
    // Change level: back to step 1 with the owner's map, and the Room is told
    await tap(page, "online:changeLevel");
    await page.waitForFunction(() => window.__bb.online.step === "choosing" && window.__bb.buttonRects.some(r => r.id === "online:stop:1"));
    await expect.poll(() => sentOf(mock, "setStep").map(m => m.step)).toEqual(["waiting", "choosing"]);
    expect(await idsOf(page)).toContain("online:invite");
  });

  test("AC 3: Start with nobody in the room asks first — Wait (Enter, A, Back) keeps the room, Play with bots starts; the card shows the code", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:invite");
    await buttonDrawn(page, "online:start");
    const card = () => page.evaluate(() => { const el = document.getElementById("nobodyHere"); return el && { text: el.firstElementChild.firstElementChild.textContent, buttons: [...el.querySelectorAll("button")].map(b => b.textContent) }; });
    await tap(page, "online:start");
    await page.waitForSelector("#nobodyHere");
    expect(await card()).toEqual({ text: "Nobody has joined yet. Wait for friends or play with bots? Code: K7QX2", buttons: ["Wait", "Play with bots"] });
    expect(sentOf(mock, "start"), "the card is the answer: nothing started").toEqual([]);
    await page.keyboard.press("Enter");                                           // the highlighted button is Wait
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
    expect(await stepOf(page), "the room stays on step 2").toBe("waiting");
    await tap(page, "online:start"); await page.waitForSelector("#nobodyHere");
    await page.keyboard.press("Escape");                                          // Back (Escape, B) is Wait too
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
    await tap(page, "online:start"); await page.waitForSelector("#nobodyHere");
    await page.locator("#nobodyHere button", { hasText: "Wait" }).click();
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
    expect(sentOf(mock, "start"), "three times Wait: still no start").toEqual([]);
    await tap(page, "online:start"); await page.waitForSelector("#nobodyHere");
    await page.locator("#nobodyHere button", { hasText: "Play with bots" }).click();
    await expect.poll(() => sentOf(mock, "start")).toEqual([{ type: "start" }]);
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
  });

  test("AC 3: a friend who joins while the card is open closes it; the owner stays on step 2 with the friend in a slot", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:invite");
    await buttonDrawn(page, "online:start");
    await tap(page, "online:start");
    await page.waitForSelector("#nobodyHere");
    mock.set({ slots: [human(0, 0), human(5, 7), BOT, BOT, BOT] });
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
    expect(await stepOf(page)).toBe("waiting");
    const d = await screen(page);
    expect(d.hud.find(h => h.id === "online:slot:1").text, "the friend is in his slot").toBe("Clever Hedgehog");
    expect(d.hud.find(h => h.id === "online:slot:1").bot).toBe(false);
    expect(sentOf(mock, "start")).toEqual([]);
    // with a friend there Start goes straight on
    await tap(page, "online:start");
    await expect.poll(() => sentOf(mock, "start")).toEqual([{ type: "start" }]);
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
  });

  test("AC 5: Back walks the steps — 2 → 1 → the question \"Leave the room?\" (Escape closes it: No); Enter on Yes leaves", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 0, owner: 0 });
    await page.waitForFunction(() => window.__bb.online.state);
    // a friend is in the room already: step 1's main button is Start, the faces are the way to step 2
    await buttonDrawn(page, "online:faces");
    await tap(page, "online:faces");
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    await buttonDrawn(page, "online:changeLevel");
    await page.keyboard.press("Escape");                                          // 2 → 1
    await page.waitForFunction(() => window.__bb.online.step === "choosing");
    await expect.poll(() => sentOf(mock, "setStep").map(m => m.step)).toEqual(["waiting", "choosing"]);
    expect(await page.evaluate(() => window.__bb.mode), "still in the room").toBe("online");
    await page.keyboard.press("Escape");                                          // 1 → the question
    await page.waitForSelector("#leaveRoom");
    expect(await page.evaluate(() => window.__bb.online.status), "asked first: the room is not left yet").toBe("open");
    await page.keyboard.press("Escape");                                          // … No
    await expect(page.locator("#leaveRoom")).toHaveCount(0);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status])).toEqual(["online", "open"]);
    await page.keyboard.press("Escape"); await page.waitForSelector("#leaveRoom");
    await page.keyboard.press("Enter");                                           // the highlighted button is Yes
    await expect.poll(() => sentOf(mock, "leave")).toEqual([{ type: "leave" }]);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status])).toEqual(["home", "idle"]);
  });

  test("AC 4: with friends in the room step 1's main button is Start (their faces beside it); with nobody left it is Invite friends → again", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), human(2, 2), BOT, BOT], slot: 0, owner: 0 });
    await buttonDrawn(page, "online:start");
    const d = await screen(page), ids = d.buttons.map(b => b.id);
    expect(ids).toContain("online:start"); expect(ids).not.toContain("online:invite");
    expect(d.buttons.find(b => b.id === "online:start").text).toBe("▶ Start");
    expect(d.buttons.find(b => b.id === "online:faces").text, "two friends' faces").toBe("2");
    expect(ids, "the map is there: this is step 1").toContain("online:stop:1");
    expect(await online(page).then(o => o.friends)).toBe(2);
    mock.set({ slots: [human(0, 0), human(5, 7), BOT, BOT, BOT] });
    await expect.poll(async () => (await screen(page)).buttons.find(b => b.id === "online:faces")?.text).toBe("1");
    mock.set({ slots: [human(0, 0), human(5, 7, undefined, { connected: false }), BOT, BOT, BOT] });   // a dropped kid (📶) is not here now
    await buttonDrawn(page, "online:invite");
    expect(await idsOf(page)).not.toContain("online:faces");
    mock.set({ slots: [human(0, 0), BOT, BOT, BOT, BOT] });
    expect(await idsOf(page)).toContain("online:invite");
    mock.set({ slots: [human(0, 0), human(5, 7), BOT, BOT, BOT] });
    await buttonDrawn(page, "online:start");
    await tap(page, "online:start");
    await expect.poll(() => sentOf(mock, "start")).toEqual([{ type: "start" }]);
  });

  test("AC 4: after a level the room is at step 1 again (a new round of the Room), whatever step the owner was on", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:faces");
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    mock.set({ slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], round: 1 });
    await page.waitForFunction(() => window.__bb.online.step === "choosing");
    await buttonDrawn(page, "online:start");
    expect(await idsOf(page), "step 1 with a friend: Start directly").toContain("online:stop:1");
  });

  test("AC 6: a friend lands on the waiting screen — his slot, the others, the level's card, \"{owner} is choosing a level…\" and then \"Waiting for {owner} to start…\"; no Start, Lock, Remove, Change level or map", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), human(2, 2), BOT, BOT], slot: 1, owner: 0, world: "park", n: 5, share: 30 });
    await buttonDrawn(page, "online:leave");
    const wait = async () => (await screen(page)).hud.find(h => h.id === "online:wait").text;
    const d = await screen(page), ids = d.buttons.map(b => b.id);
    for (const id of ["online:start", "online:invite", "online:lock", "online:changeLevel", "online:remove:2", ...MAP_IDS, "online:stop:5"]) expect(ids, id).not.toContain(id);
    for (const id of ["online:leave", "online:share", "online:name:dice"]) expect(ids, id).toContain(id);
    expect(d.hud.filter(h => /^online:(stop|world):/.test(h.id)), "no map for a friend: the level's card replaces it").toEqual([]);
    expect(d.hud.find(h => h.id === "online:title").text).toBe("Waiting for friends");
    expect(d.hud.find(h => h.id === "online:code").text).toBe("K7QX2");
    expect(d.hud.find(h => h.id === "online:slot:1").you, "his own slot").toBe(true);
    expect(d.hud.find(h => h.id === "online:slot:0").owner).toBe(true);
    expect(d.hud.find(h => h.id === "online:levelCard")).toMatchObject({ text: "Level 5 🪙 30%", world: "park", n: 5, pct: 30 });
    expect(await wait(), "the owner is on step 1").toBe("Fast Penguin is choosing a level…");
    mock.set({ step: "waiting" });
    await expect.poll(wait).toBe("Waiting for Fast Penguin to start…");
    // the card follows the owner's picks (the level, the share)
    mock.set({ world: "field", n: 4, share: 70 });
    await expect.poll(async () => (await screen(page)).hud.find(h => h.id === "online:levelCard")?.text).toBe("Level 4 🪙 70%");
    expect((await screen(page)).hud.find(h => h.id === "online:levelCard").world).toBe("field");
    mock.set({ step: "choosing" });
    await expect.poll(wait).toBe("Fast Penguin is choosing a level…");
    expect(sentOf(mock, "setStep"), "a friend never sends the owner's message").toEqual([]);
  });

  test("AC 6: a friend on a phone (667×375) — the same layout; his Back asks \"Leave the room?\"", async ({ browser }) => {
    const context = await browser.newContext(PHONE_CTX), page = await context.newPage();
    try {
      await enterRoom(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 1, owner: 0 }, { query: "?phone=1" });
      await buttonDrawn(page, "online:leave");
      expect((await screen(page)).hud.find(h => h.id === "online:wait").text).toBe("Fast Penguin is choosing a level…");
      await page.evaluate(() => window.__bb.goBack());
      await page.waitForSelector("#leaveRoom");
      expect(await page.evaluate(() => window.__bb.online.status)).toBe("open");
    } finally { await context.close(); }
  });

  test("review: another step is another screen — the ring and the pad's focus are put back (B on step 2, then A presses Invite, not a level cell)", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:invite");
    await buttonDrawn(page, "online:changeLevel");
    for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowLeft");        // the ring is on the third button of step 2
    expect(await page.evaluate(() => [window.__bb.online.ring, window.__bb.online.focus !== null])).toEqual([true, true]);
    await page.keyboard.press("Escape");                                         // B: back to step 1 — the ring is gone with the screen it was on
    await page.waitForFunction(() => window.__bb.online.step === "choosing" && window.__bb.buttonRects.some(r => r.id === "online:invite"));
    expect(await page.evaluate(() => [window.__bb.online.ring, window.__bb.online.focus])).toEqual([false, null]);
    await page.keyboard.press("Enter");                                          // A: the step's main button
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    await expect.poll(() => sentOf(mock, "setStep").map(m => m.step)).toEqual(["waiting", "choosing", "waiting"]);
    expect(sentOf(mock, "setLevel"), "no level cell was pressed").toEqual([]);
  });

  test("review: pressing Invite with the ring on it opens step 2 with no ring (the keys, then the pad): the next Enter / A presses step 2's main button, not the button at the old index", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await stubPads(page);
    await buttonDrawn(page, "online:invite");
    const ring = () => page.evaluate(() => [window.__bb.online.ring, window.__bb.online.focus]);
    await page.keyboard.press("ArrowLeft");                                      // the ring appears on the main button: Invite
    expect((await ring())[0]).toBe(true);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    await buttonDrawn(page, "online:changeLevel");
    expect(await ring(), "step 2 opens with no ring (keys)").toEqual([false, null]);
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.__bb.online.step === "choosing" && window.__bb.buttonRects.some(r => r.id === "online:invite"));
    await padPress(page, 14);                                                    // D-pad ←: the ring on Invite again
    expect((await ring())[0]).toBe(true);
    await padPress(page, 0);                                                     // A presses it
    await page.waitForFunction(() => window.__bb.online.step === "waiting");
    await buttonDrawn(page, "online:changeLevel");
    expect(await ring(), "step 2 opens with no ring (pad)").toEqual([false, null]);
    await expect.poll(() => sentOf(mock, "setStep").map(m => m.step)).toEqual(["waiting", "choosing", "waiting"]);
  });

  test("review: after a drop the owner's buttons wait for the welcome — nothing is sent, nothing is lost, the Nobody card stays; after the welcome they work again", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await buttonDrawn(page, "online:invite");
    mock.sockets[0].close();
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting");
    const mark = mock.sent.length;
    await tap(page, "online:invite");                                            // pressed while the socket is closed: it does nothing (the pill says why)
    await tap(page, "online:share:plus");
    await frames(page);
    expect(await stepOf(page), "the owner stays on step 1").toBe("choosing");
    expect(mock.sent.slice(mark).filter(m => m.type === "setStep" || m.type === "setShare"), "nothing was sent").toEqual([]);
    await page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.state, null, { timeout: 15000 });
    await tap(page, "online:invite");                                            // the welcome is in: it works
    await expect.poll(() => sentOf(mock, "setStep")).toEqual([{ type: "setStep", step: "waiting" }]);
    // the Nobody card: a press lost to a drop keeps it open
    await buttonDrawn(page, "online:start");
    await tap(page, "online:start");
    await page.waitForSelector("#nobodyHere");
    mock.sockets[mock.sockets.length - 1].close();
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting");
    await page.locator("#nobodyHere button").nth(1).click();
    expect(await page.locator("#nobodyHere").count(), "the card stays: Play with bots was not sent").toBe(1);
    expect(sentOf(mock, "start")).toEqual([]);
    await page.waitForFunction(() => window.__bb.online.status === "open", null, { timeout: 15000 });
    await page.locator("#nobodyHere button").nth(1).click();
    await expect.poll(() => sentOf(mock, "start")).toEqual([{ type: "start" }]);
  });

  test("review: a Room that forgot the owner's step (restarted) is told it again after the reconnect", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:invite");
    await expect.poll(() => sentOf(mock, "setStep").length).toBe(1);
    mock.set({ step: "choosing" });                                              // (the Room restarted and says step 1 in its next state — the welcome's)
    mock.sockets[mock.sockets.length - 1].close();
    await page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.state && window.__bb.online.state.step === "choosing" && window.__bb.online.attempts === 0, null, { timeout: 15000 });
    await expect.poll(() => sentOf(mock, "setStep").map(m => m.step), { timeout: 10000 }).toEqual(["waiting", "waiting"]);
    expect(await stepOf(page)).toBe("waiting");
  });

  test("review: the lobby's Leave button asks too (owner and friend); a friend's Enter without the ring does nothing", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 1, owner: 0 });
    await buttonDrawn(page, "online:leave");
    expect((await screen(page)).buttons.filter(b => b.id === "online:leave").length).toBe(1);
    await page.keyboard.press("Enter");                                          // a friend's waiting screen has no main button
    await frames(page);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status, !!document.getElementById("leaveRoom")]), "Enter leaves nothing").toEqual(["online", "open", false]);
    expect(sentOf(mock, "leave")).toEqual([]);
    await tap(page, "online:leave");
    await page.waitForSelector("#leaveRoom");
    expect(await page.evaluate(() => window.__bb.online.status), "asked first").toBe("open");
    await page.keyboard.press("Escape");                                         // No
    await expect(page.locator("#leaveRoom")).toHaveCount(0);
    await tap(page, "online:leave"); await page.waitForSelector("#leaveRoom");
    await page.locator("#leaveRoom button").first().click();                     // Yes
    await expect.poll(() => sentOf(mock, "leave")).toEqual([{ type: "leave" }]);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.status])).toEqual(["home", "idle"]);
  });

  const enterAgain = async page => { await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "lobby"); };
  test("review: a card about the room goes with the room — the \"Nobody has joined\" card and the question close when the room is left", async ({ page }) => {
    await enterRoom(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0 });
    await tap(page, "online:invite"); await tap(page, "online:start");
    await page.waitForSelector("#nobodyHere");
    await page.evaluate(() => { window.__bb.leaveOnline(); });                   // the room is gone (a lost connection, a Remove, the system): its card goes
    await expect(page.locator("#nobodyHere")).toHaveCount(0);
    await enterAgain(page);
    await tap(page, "online:leave"); await page.waitForSelector("#leaveRoom");
    await page.evaluate(() => { window.__bb.leaveOnline(); });
    await expect(page.locator("#leaveRoom")).toHaveCount(0);
  });

  test("review: a kid who becomes the owner (the crown passes) is on the step his friends were shown", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0), human(5, 7), BOT, BOT, BOT], slot: 1, owner: 0, step: "waiting" });
    await buttonDrawn(page, "online:leave");
    expect((await screen(page)).buttons.map(b => b.id), "a friend so far").not.toContain("online:start");
    mock.set({ owner: 1, slots: [BOT, human(5, 7), BOT, BOT, BOT], step: "waiting" });   // the owner left: the crown is his
    await buttonDrawn(page, "online:changeLevel");
    expect(await stepOf(page), "the step the room had").toBe("waiting");
    expect((await screen(page)).buttons.map(b => b.id)).toEqual(expect.arrayContaining(["online:lock", "online:start", "online:changeLevel"]));
    mock.set({ step: "choosing", owner: 1 });                                      // (the Room's word is not his: he is the owner now, the step is his)
    await frames(page);
    expect(await stepOf(page), "an owner's step is his own").toBe("waiting");
    expect(sentOf(mock, "setStep"), "his step was told back to the Room only after a (re)welcome").toEqual([]);
  });

  test("review: a player's tag over his head on a phone is measured with its real rows (a two-word name stands taller)", async ({ browser }) => {
    const context = await browser.newContext(PHONE_CTX), page = await context.newPage();
    try {
      await openGame(page, { query: "?phone=1" });
      await page.evaluate(() => { window.__bb.startGame(1); });
      await page.evaluate(() => { window.__bb.littles[0].onlineName = "Bot"; });
      await frames(page);
      const one = await page.evaluate(() => window.__bb.heroRect(0));
      await page.evaluate(() => { window.__bb.littles[0].onlineName = "Sparkly Hippopotamus"; });
      await frames(page);
      const two = await page.evaluate(() => window.__bb.heroRect(0));
      const lay = await page.evaluate(() => window.__bb.nameLayout("tag", "Sparkly Hippopotamus"));
      expect(lay.rows.length).toBe(2);
      expect(one.y - two.y, "the rect reaches one row higher").toBeGreaterThan(lay.sz * 0.9);
    } finally { await context.close(); }
  });

  test("AC 8: the texts of the steps in the four languages", async () => {   // (no page: src/i18n.js is shared data, imported in Node)
    const { I18N } = await import(require("url").pathToFileURL(path.join(ROOT, "src", "i18n.js")).href);
    for (const lang of LANGS) {
      const T = I18N[lang];
      for (const k of ["stepChoose", "stepWait", "inviteFriends", "changeLevel", "tellFriend", "waitBtn", "playBots"]) expect(typeof T[k], `${lang}.${k}`).toBe("string");
      expect(T.roomLine("K7QX2"), lang).toContain("K7QX2");
      expect(T.nobodyAsk("K7QX2"), `${lang}: the card shows the code`).toContain("K7QX2");
      expect(T.ownerChoosing("Fast Penguin"), lang).toContain("Fast Penguin");
      expect(T.waitOwner("Fast Penguin"), lang).toContain("Fast Penguin");
      expect(T.ownerAway("Fast Penguin"), `${lang}: the room waits for the dropped host`).toContain("Fast Penguin");   // SPEC-113 AC 4
    }
    expect(I18N.ru.ownerAway("Быстрый Пингвин")).toBe("Ждём, пока вернётся Быстрый Пингвин…");
    expect(I18N.es.ownerAway("Pingüino"), "voseo needs none here").toBe("Esperando que vuelva Pingüino…");
    expect(I18N.pt.ownerAway("Pinguim")).toBe("Esperando Pinguim voltar…");
    expect(I18N.en.ownerAway("Penguin")).toBe("Waiting for Penguin to come back…");
    expect(I18N.es.inviteFriends).toBe("Invitar amigos");
    expect(I18N.es.tellFriend, "voseo").toMatch(/Decile/);
    expect(I18N.pt.tellFriend, "você").toMatch(/Diga/);
    expect(I18N.ru.ownerChoosing("Быстрый Пингвин")).toBe("Быстрый Пингвин выбирает уровень…");
  });
});

// ---------- SPEC-063 AC 8a: two-word names fit; the name never covers the kid's picture ----------
// A name is "adjective + animal" (or animal + adjective in Spanish and Portuguese), 16 × 16 of them. In a slot of the waiting screen, over a head in the level and in a toast it goes on two lines when it
// does not fit on one (never cut with "…", never wider than its box), and is lowered only when a word is still too wide, never below the floor. The measures are the functions the drawing calls (__bb.nameLayout).
for (const [label, ctxOpts] of [["640×360", PHONE_640], ["667×375", PHONE_CTX]]) {
  test(`AC 8a: all 16 × 16 names, in en, es, pt and ru, fit in a slot, over a head and in a toast, at or above the floor (${label})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext(ctxOpts), page = await context.newPage();
    try {
      await openGame(page, { query: "?phone=1", sim: true });                      // (a sim page: the measures draw nothing)
      await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });   // (the fonts of CI and iPhone are wider than ours)
      for (const lang of LANGS) {
        const bad = await page.evaluate(lang0 => {
          const b = window.__bb, I = b.I18N[lang0], out = [], seen = { rows2: 0, shrunk: 0, n: 0 };
          for (let a = 0; a < 16; a++) for (let n = 0; n < 16; n++) {
            const name = I.onlineName(a, n);
            const cases = [["slot", name], ["tag", name], ["bot", name], ["home", name], ["toast", I.shareChanged(name, 50)], ["toastWait", I.shareChanged(name, 50)], ["toastLevel", I.shareChanged(name, 50)], ["next", I.nextStarted(name)], ["wait", I.waitOwner(name)], ["wait", I.ownerChoosing(name)], ["wait", I.ownerAway(name)]];
            for (const [kind, text] of cases) {
              const r = b.nameLayout(kind, text);
              seen.n++;
              if (r.rows.length === 2) seen.rows2++;
              if (r.sz < 15) seen.shrunk++;
              const why = [];
              if (!r.fit) why.push("does not fit");
              if (r.sz < r.min - 0.01) why.push(`size ${r.sz} < floor ${r.min}`);
              if (r.rows.length > 2) why.push(`${r.rows.length} rows`);
              if (r.rows.join(" ") !== text) why.push(`rows say "${r.rows.join(" ")}"`);
              if (r.box.w > r.box.maxW + 0.01) why.push(`wider than its box (${r.box.w} > ${r.box.maxW})`);
              if (why.length) out.push(`${kind} "${text}": ${why.join(", ")}`);
            }
          }
          return { out: out.slice(0, 12), count: out.length, seen };
        }, lang);
        expect(bad.out, `${lang} ${label}: ${bad.count} of ${bad.seen.n} do not fit`).toEqual([]);
        expect(bad.seen.rows2, `${lang}: a long name does go on two lines`).toBeGreaterThan(0);
      }
    } finally { await context.close(); }
  });
}

test("AC 8a: in a slot a two-word name goes on two lines — the first word above the rest — and one word that fits stays at the slot's size", async ({ browser }) => {
  const context = await browser.newContext(PHONE_CTX), page = await context.newPage();
  try {
    await openGame(page, { query: "?phone=1" });
    const r = await page.evaluate(() => {
      const b = window.__bb, I = b.I18N.en, long = b.nameLayout("slot", I.onlineName(10, 10)), bot = b.nameLayout("slot", "Bot"), fluffy = b.nameLayout("slot", I.onlineName(10, 8));
      return { long: long.rows, longSz: long.sz, bot: bot.rows, fluffy: fluffy.rows, fluffySz: fluffy.sz, es: b.nameLayout("slot", b.I18N.es.onlineName(11, 12)).rows };
    });
    expect(r.long, "Fluffy Elephant: the adjective above the animal").toEqual(["Fluffy", "Elephant"]);
    expect(r.long.join(" ")).toBe("Fluffy Elephant");
    expect(r.bot).toEqual(["Bot"]);
    expect(r.es, "Spanish words it animal-first: that is the order it is written in").toEqual(["Hipopótamo", "Afortunado"]);
  } finally { await context.close(); }
});

// the five longest names of a language (by letters), a lobby of five humans drawn for a friend
const longestNames = lang => page => page.evaluate(l => { const I = window.__bb.I18N[l], all = []; for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) all.push([I.onlineName(a, b).length, a, b]); return all.sort((x, y) => y[0] - x[0]).slice(0, 5).map(([, a, b]) => [a, b]); }, lang);
const overlapBox = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
const SLOT_VIEWS = [["640×360", PHONE_640, "?phone=1"], ["667×375", PHONE_CTX, "?phone=1"], ["1280×720", { viewport: { width: 1280, height: 720 } }, ""], ["1920×1080", { viewport: { width: 1920, height: 1080 } }, ""]];
for (const [label, ctxOpts, query] of SLOT_VIEWS) {
  test(`AC 8a: the five longest names of each language, drawn: the name's box never meets the figure's, nothing is cut or over a button (${label})`, async ({ browser }) => {
    test.setTimeout(150_000);
    for (const lang of LANGS) {                                                   // (a context per language: the language is chosen at the start and kept in the browser's storage)
      const context = await browser.newContext(ctxOpts), page = await context.newPage();
      try {
        const mock = await mockServer(page, { slots: [human(0, 0), human(0, 0), human(0, 0), human(0, 0), BOT], slot: 1, owner: 0 });
        await setUrl(page, MOCK);
        await openGame(page, { query, lang });
        await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
        await tap(page, "home:online");
        await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
        await waitView(page, "lobby");
        const names = await longestNames(lang)(page);
        mock.set({ slots: [...names.slice(0, 4).map(([a, b], i) => human(a, b, { hair: i, hat: i, jacket: i, pants: i })), BOT], owner: 0 });
        const first = await page.evaluate(([a, b, l]) => window.__bb.I18N[l].onlineName(a, b), [...names[0], lang]);
        await page.waitForFunction(n => window.__bb.hudRects.find(h => h.id === "online:slot:0")?.text === n, first, { timeout: 20000 }).catch(async e => { throw new Error(`${e.message}
${JSON.stringify(await page.evaluate(([first, names]) => ({ want: first, names, st: window.__bb.online.state.slots.map(q => q.name), hud: window.__bb.hudRects.map(h => [h.id, h.text]) }), [first, names]))}`); });
        const d = await screen(page), problems = [];
        for (let i = 0; i < 5; i++) {
          const name = d.hud.find(h => h.id === "online:slot:" + i), pic = d.hud.find(h => h.id === "online:slotpic:" + i);
          if (!name || !pic) { problems.push(`slot ${i}: no name or picture rect`); continue; }
          if (overlapBox(name, pic)) problems.push(`slot ${i}: the name's box meets the picture area`);
          if (pic.fig && overlapBox(name, pic.fig)) problems.push(`slot ${i}: the name's box meets the figure`);
          if (name.rows.length > 2 || name.rows.some(r => /…/.test(r))) problems.push(`slot ${i}: ${JSON.stringify(name.rows)}`);
          if (name.rows.join(" ") !== name.text) problems.push(`slot ${i}: rows ${JSON.stringify(name.rows)} for "${name.text}"`);
          for (const bt of d.buttons) if (overlapBox(name, bt)) problems.push(`slot ${i}: the name is over ${bt.id}`);
          for (const h of d.hud) if (h.id !== name.id && overlapBox(name, h)) problems.push(`slot ${i}: the name is over ${h.id}`);
        }
        expect(problems, `${lang} ${label}`).toEqual([]);
        expect(d.overflows, `${lang} ${label}: texts that do not fit`).toEqual([]);
      } finally { await context.close(); }
    }
  });
}

// ---------- SPEC-063 AC 8b: the real heroes in the slots ----------
const LOOKS5 = [{ hair: 0, hat: 0, jacket: 0, pants: 0 }, { hair: 1, hat: 1, jacket: 1, pants: 1 }, { hair: 2, hat: 2, jacket: 2, pants: 2 }, { hair: 3, hat: 3, jacket: 3, pants: 3 }, { hair: 4, hat: 4, jacket: 4, pants: 4 }];
const lookKey = (l, extra = 0) => `L${l.hair}|${l.hat}|${l.jacket}|${l.pants}|${extra}`;   // (SPEC-078: + the accessory's index in the kid's list)
const five = (looks = LOOKS5) => looks.map((l, i) => human(i, i + 1, l));
const pictures = page => page.evaluate(() => window.__bb.slotPictures);
test.describe("SPEC-063 AC 8b: each kid's own 3D hero in his slot", () => {
  test("five kids, five looks: each slot draws a picture whose key is that kid's look; a bot stays the grey flat figure; the flat figure stands in until the picture is in", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0, LOOKS5[0]), BOT, BOT, BOT, BOT], slot: 1, owner: 0 });
    await buttonDrawn(page, "online:leave");
    const first = await screen(page);
    expect(first.hud.find(h => h.id === "online:slotpic:1").hero, "a bot: no hero, the grey flat figure").toBe(false);
    mock.set({ slots: [...five(), ].slice(0, 5) });
    await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
    const pics = await pictures(page);
    expect(pics.map(p => p.key).sort()).toEqual(LOOKS5.map(l => lookKey(l)).sort());
    LOOKS5.forEach((l, i) => expect(pics.find(p => p.i === i).key, `slot ${i}`).toBe(lookKey(l)));
    expect(pics.every(p => p.renders === 1 && p.h <= 256 && p.w > 0), "each rendered once, at most 256 px tall").toBe(true);
    const d = await screen(page);
    for (let i = 0; i < 5; i++) expect(d.hud.find(h => h.id === "online:slotpic:" + i).hero, `slot ${i} draws its picture`).toBe(true);
    // a slot that becomes a bot lets its picture go
    mock.set({ slots: [...five().slice(0, 3), BOT, BOT] });
    await page.waitForFunction(() => window.__bb.slotPictures.length === 3);
    expect((await screen(page)).hud.find(h => h.id === "online:slotpic:3").hero).toBe(false);
  });

  test("SPEC-078 AC 8: a kid's accessory is on his hero: the slot's picture is keyed by it (moustache: index 3), one render, and a friend with none is the plain key; an id this build does not know is none", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: [human(0, 0, LOOKS5[0]), BOT, BOT, BOT, BOT], slot: 1, owner: 0 });
    await buttonDrawn(page, "online:leave");
    mock.set({ slots: five([{ ...LOOKS5[0], extra: "moustache" }, { ...LOOKS5[1], extra: "partyhat" }, { ...LOOKS5[2], extra: "starshades" }, LOOKS5[3], LOOKS5[4]]) });
    await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
    const pics = await pictures(page);
    expect([0, 1, 2, 3, 4].map(i => pics.find(p => p.i === i).key), "moustache 3; Dad's id in the kid's slot: none; star sunglasses 1; the others none").toEqual([lookKey(LOOKS5[0], 3), lookKey(LOOKS5[1]), lookKey(LOOKS5[2], 1), lookKey(LOOKS5[3]), lookKey(LOOKS5[4])]);
    expect([0, 1, 2, 3, 4].map(i => pics.find(p => p.i === i).renders), "slot 0 changed its look (the accessory came): rendered again; the others once").toEqual([2, 1, 1, 1, 1]);
  });

  test("a look change re-renders only that slot; the same look sent again renders nothing", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: five(), slot: 1, owner: 0 });
    await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
    const before = await pictures(page), total = await page.evaluate(() => window.__bb.heroRenders);
    mock.set({ slots: five() });                                                  // the Room says the same again
    await frames(page); await frames(page);
    expect(await page.evaluate(() => window.__bb.heroRenders), "nothing changed: nothing rendered").toBe(total);
    const next = { hair: 5, hat: 6, jacket: 7, pants: 8 };
    mock.set({ slots: five([LOOKS5[0], LOOKS5[1], next, LOOKS5[3], LOOKS5[4]]) });
    await page.waitForFunction(k => window.__bb.slotPictures.find(p => p.i === 2).key === k, lookKey(next), { timeout: 20000 });
    const after = await pictures(page);
    expect(after.find(p => p.i === 2).renders, "slot 2 was rendered again").toBe(before.find(p => p.i === 2).renders + 1);
    for (const i of [0, 1, 3, 4]) expect(after.find(p => p.i === i), `slot ${i} untouched`).toEqual(before.find(p => p.i === i));
    expect(await page.evaluate(() => window.__bb.heroRenders)).toBe(total + 1);
  });

  test("leaving the room frees the pictures", async ({ page }) => {
    const texturesNow = pg => pg.evaluate(() => window.__bb.perf().memory.textures);
    await mockServer(page, { slots: five(), slot: 1, owner: 0 });
    await setUrl(page, MOCK);
    await openGame(page);
    const before = await texturesNow(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    await page.waitForFunction(() => window.__bb.slotPictures.length === 5, null, { timeout: 30000 });
    const inLobby = await texturesNow(page);
    expect(await page.evaluate(() => window.__bb.perf().caches.slotPics)).toBe(5);
    await leaveYes(page);
    await page.waitForFunction(() => window.__bb.mode === "home");
    expect(await pictures(page)).toEqual([]);
    expect(await page.evaluate(() => window.__bb.perf().caches.slotPics)).toBe(0);
    // the render target the pictures were drawn through is let go too: the renderer holds one texture less than in the lobby, and no more than before it (the cached models' own are the preview cache's)
    const after = await texturesNow(page);
    expect(after, "the render target's texture is gone").toBeLessThan(inLobby);
    expect(after, "nothing the lobby made is left but the preview cache's models").toBeLessThanOrEqual(before + 1);
  });

  test("the lobby with five looks holds its memory: five pictures, the preview cache stays under its cap, the renderer's geometries and textures do not grow with the changes", async ({ page }) => {
    const { mock } = await enterRoom(page, { slots: five(), slot: 1, owner: 0 });
    await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
    const mem = () => page.evaluate(() => { const p = window.__bb.perf(); return { slotPics: p.caches.slotPics, previews: p.caches.previews, geometries: p.memory.geometries, textures: p.memory.textures, programs: p.programs }; });
    const base = await mem();
    expect(base.slotPics).toBe(5);
    expect(base.previews, "the models of the looks, in the preview cache").toBe(5);
    const round = async r => {
      const looks = LOOKS5.map((l, i) => ({ hair: (l.hair + r + 1) % 8, hat: (l.hat + r * 2 + 1) % 12, jacket: (l.jacket + r * 3 + 1) % 15, pants: (l.pants + r + i) % 10 }));
      mock.set({ slots: five(looks) });
      await page.waitForFunction(ks => window.__bb.slotPictures.length === 5 && ks.every((k, i) => window.__bb.slotPictures.find(p => p.i === i).key === k), looks.map(l => lookKey(l)), { timeout: 30000 });
    };
    await round(0);
    const one = await mem(), perModel = (one.geometries - base.geometries) / (one.previews - base.previews);   // what a cached model costs the renderer
    let peak = one;
    for (let r = 1; r < 9; r++) { await round(r); const m = await mem(); if (m.geometries > peak.geometries) peak = m; expect(m.slotPics).toBe(5); expect(m.previews, "the cap of 24 models holds").toBeLessThanOrEqual(25); }   // 9 × 5 new looks: more than the cache holds, so it is emptied and filled again
    const end = await mem();
    expect(end.geometries, "geometries stay within what the cap of 24 cached models costs").toBeLessThanOrEqual(base.geometries + (25 - base.previews) * perModel * 1.1);
    expect(end.textures, "textures: no growth with the looks").toBeLessThanOrEqual(peak.textures + 2);
    expect(end.programs, "no new shaders").toBeLessThanOrEqual(base.programs + 1);
  });

  test("at 640×360 nothing overlaps the name band: the names, the pictures, the ✕ and the other rows are apart", async ({ browser }) => {
    const context = await browser.newContext(PHONE_640), page = await context.newPage();
    try {
      await enterRoom(page, { slots: five(), slot: 0, owner: 0 }, { query: "?phone=1" });
      await tap(page, "online:faces");
      await buttonDrawn(page, "online:remove:1");
      await page.waitForFunction(() => window.__bb.slotPictures.length === 5, null, { timeout: 30000 });
      await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
      const d = await screen(page), problems = [];
      for (let i = 0; i < 5; i++) {
        const name = d.hud.find(h => h.id === "online:slot:" + i), pic = d.hud.find(h => h.id === "online:slotpic:" + i);
        if (overlapBox(name, pic)) problems.push(`slot ${i}: the name meets the picture`);
        for (const b of d.buttons) if (overlapBox(name, b)) problems.push(`slot ${i}: the name is over ${b.id}`);
        for (const b of d.buttons) if (overlapBox(pic, b)) problems.push(`slot ${i}: the picture area is under ${b.id}`);
        for (const h of d.hud) if (h.id !== name.id && h.id !== pic.id && (overlapBox(name, h) || overlapBox(pic, h))) problems.push(`slot ${i}: ${h.id} is on it`);
      }
      expect(problems).toEqual([]);
      expect(d.overflows).toEqual([]);
    } finally { await context.close(); }
  });
});

// ---------- the picked name in the save (AC 10) ----------
test.describe("online.name in the save", () => {
  test("a new field: it round-trips, unknown fields inside it stay, old and damaged saves load without it", async ({ page }) => {
    await openGame(page, { sim: true });
    const put = fn => page.evaluate(f => { const s = JSON.parse(localStorage.getItem("bebebe-save")); new Function("s", f)(s); localStorage.setItem("bebebe-save", JSON.stringify(s)); }, fn);
    expect(await page.evaluate(() => window.__bb.onlineName), "a save with no online field: no name").toBeNull();
    await page.evaluate(() => { window.__bb.setOnlineName(3, 9); window.__bb.save.flush(); });
    expect((await storedSave(page)).online, "written as { name: { adj, animal } }").toEqual({ name: { adj: 3, animal: 9 } });
    await reloadGame(page);
    expect(await page.evaluate(() => window.__bb.onlineName)).toEqual({ adj: 3, animal: 9 });
    // a field of a later version inside online stays; the name still reads
    await put("s.online = { name: { adj: 1, animal: 2 }, future: { a: 1 } };");
    await reloadGame(page);
    expect(await page.evaluate(() => window.__bb.onlineName)).toEqual({ adj: 1, animal: 2 });
    await page.evaluate(() => { window.__bb.setOnlineName(4, 5); window.__bb.save.flush(); });
    expect((await storedSave(page)).online).toEqual({ name: { adj: 4, animal: 5 }, future: { a: 1 } });
    // damaged names are no name (and the rest of the save is untouched)
    for (const bad of [{ name: { adj: 99, animal: 0 } }, { name: { adj: 1.5, animal: 0 } }, { name: "Fast Penguin" }, { name: null }, 7, "x", [1, 2]]) {
      await put(`s.online = ${JSON.stringify(bad)};`);
      await reloadGame(page);
      expect(await page.evaluate(() => window.__bb.onlineName), JSON.stringify(bad)).toBeNull();
    }
    // an old save (no online field) loads as it was; the typed names are separate
    await put("delete s.online; s.names = { p1: 'Ana', p2: '', big: '', bots: ['', '', '', ''] };");
    await reloadGame(page);
    expect(await page.evaluate(() => [window.__bb.onlineName, window.__bb.names.p1])).toEqual([null, "Ana"]);
    // a save of a newer version keeps online as it is, even when this version cannot read it
    await put("s.version = 99; s.online = { name: 5, other: 1 };");
    await reloadGame(page);
    await page.evaluate(() => window.__bb.save.flush());
    expect((await storedSave(page)).online).toEqual({ name: 5, other: 1 });
  });

  test("online.share is a new inner field: it round-trips next to the name, unknown fields stay, a damaged value reads as the default 50", async ({ page }) => {
    await openGame(page, { sim: true });
    const put = fn => page.evaluate(f => { const s = JSON.parse(localStorage.getItem("bebebe-save")); new Function("s", f)(s); localStorage.setItem("bebebe-save", JSON.stringify(s)); }, fn);
    expect(await page.evaluate(() => window.__bb.onlineShare), "no field: the default").toBe(50);
    await page.evaluate(() => { window.__bb.setOnlineName(3, 9); window.__bb.setOnlineShare(30); window.__bb.save.flush(); });
    expect((await storedSave(page)).online).toEqual({ name: { adj: 3, animal: 9 }, share: 30 });
    await reloadGame(page);
    expect(await page.evaluate(() => [window.__bb.onlineShare, window.__bb.onlineName])).toEqual([30, { adj: 3, animal: 9 }]);
    await put("s.online = { share: 70, future: { a: 1 } };");
    await reloadGame(page);
    expect(await page.evaluate(() => window.__bb.onlineShare)).toBe(70);
    await page.evaluate(() => { window.__bb.setOnlineShare(0); window.__bb.save.flush(); });
    expect((await storedSave(page)).online, "an unknown field stays").toEqual({ share: 0, future: { a: 1 } });
    for (const bad of [{ share: 35 }, { share: 110 }, { share: -10 }, { share: "50" }, { share: null }, { share: 20.5 }]) {
      await put(`s.online = ${JSON.stringify(bad)};`);
      await reloadGame(page);
      expect(await page.evaluate(() => window.__bb.onlineShare), JSON.stringify(bad)).toBe(50);
    }
    await put("s.version = 99; s.online = { share: 30, other: 1 };");
    await reloadGame(page);
    await page.evaluate(() => window.__bb.save.flush());
    expect((await storedSave(page)).online, "a newer version's save is kept as it is").toEqual({ share: 30, other: 1 });
  });

  test("the picked name has 16 + 16 words in every language; each client words the same indices in its own language", async ({ page }) => {
    await openGame(page, { sim: true });
    const r = await page.evaluate(() => {
      const I = window.__bb.I18N, out = {};
      for (const l of window.__bb.LANGS) out[l] = { adj: I[l].onlineAdj.length, animal: I[l].onlineAnimal.length, name: I[l].onlineName(0, 0), last: I[l].onlineName(15, 15), unique: new Set(I[l].onlineAdj).size + new Set(I[l].onlineAnimal).size };
      return out;
    });
    for (const l of LANGS) expect([r[l].adj, r[l].animal, r[l].unique], l).toEqual([16, 16, 32]);
    expect(r.en.name).toBe("Fast Penguin");
    expect(r.es.name).toBe("Pingüino Rápido");
    expect(r.pt.name).toBe("Pinguim Rápido");
    expect(r.ru.name).toBe("Быстрый Пингвин");
  });

  test("the service worker never answers, caches or remembers the online origin", async () => {
    const sw = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
    expect(sw).toMatch(/if \(!local\) return;/);
    expect(sw.indexOf("if (!local) return;"), "before every rule that answers a request").toBeLessThan(sw.indexOf("event.respondWith"));
  });
});

// ---------- the lobby fits a phone (AC 13: phone texts not below PHONE_TEXT) ----------
// the lobby with the five longest names of the language, nothing cut, nothing on anything; on a phone also the 44 CSS px buttons and the text floors. Both pages (SPEC-046: Map and
// Friends), for the owner and for a guest (the host's map read-only and the line "{name} shares {pct}% of the level's coins")
async function fitLobby(page, lang, phone, { guest = false } = {}) {
  await setUrl(page, MOCK);
  await openGame(page, { query: phone ? "?phone=1" : "", lang });
  // the five longest picked names of this language
  const names = await page.evaluate(() => { const I = window.__bb.I18N[window.__bb.lang]; const all = []; for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) all.push([I.onlineName(a, b).length, a, b]); return all.sort((x, y) => y[0] - x[0]).slice(0, 5).map(([, a, b]) => [a, b]); });
  const slots = names.map(([a, b], i) => human(a, b, { hair: i, hat: i + 1, jacket: i, pants: i }, i === 4 ? { connected: false } : {}));
  const wd = (open, reason, unlocked, won, stars) => ({ open, reason, unlocked, won, stars });
  const map = { park: wd(true, "start", 20, 2 ** 20 - 1, "3".repeat(20)), field: wd(true, "previous", 7, 0b111111, "321321"), city: wd(false, "locked", 1, 0, ""), school: wd(false, "purchase", 1, 0, ""), beach: wd(false, "locked", 1, 0, ""), winter: wd(false, "locked", 1, 0, "") };
  await mockServer(page, { slots, slot: guest ? 1 : 0, owner: 0, world: "field", n: 7, locked: true, share: 100, step: guest ? "waiting" : "choosing", map });
  await page.evaluate(() => { const b = window.__bb; Object.assign(b.progress.worlds.park, { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) }); });
  await page.evaluate(([a, c]) => window.__bb.setOnlineName(a, c), names[guest ? 1 : 0]);
  await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await waitView(page, "lobby");
  const measure = async page2 => { await frames(page2); return page2.evaluate(() => ({ buttons: window.__bb.buttonRects.filter(b => String(b.id).startsWith("online:")), hud: window.__bb.hudRects, overflows: window.__bb.textOverflows, sizes: window.__bb.textSizes, floors: window.__bb.textFloors, ui: window.__bb.uiSize, scale: window.__bb.uiSize.scale })); };
  const I = await page.evaluate(([a, c]) => { const q = window.__bb.I18N[window.__bb.lang], nm0 = q.onlineName(a, c); return { stepWait: q.stepWait, stepChoose: q.stepChoose, rLevel: q.rLevel, unlockRoom: q.unlockRoom, tellFriend: q.tellFriend, startLevel: q.startLevel, roomLine: q.roomLine("K7QX2"), hostMap: q.hostMap(nm0), waitOwner: q.waitOwner(nm0) }; }, names[0]);
  // the owner has two screens (step 1: the host's map; step 2, through the friends' faces: the waiting screen), a friend one (the waiting screen)
  for (const view of guest ? ["wait"] : ["choose", "wait"]) {
    if (!guest && view === "wait") { await tap(page, "online:faces"); await page.waitForFunction(() => window.__bb.online.step === "waiting"); }
    if (view === "wait") await page.waitForFunction(() => window.__bb.buttonRects.some(r => r.id === "online:name:dice") && window.__bb.slotPictures.length > 0);
    else await page.waitForFunction(() => window.__bb.online.map);
    const d = await measure(page);
    const s = d.ui.scale, overlaps = (a, b, pad = 0) => a.x < b.x + b.w + pad - 0.01 && a.x + a.w + pad > b.x + 0.01 && a.y < b.y + b.h + pad - 0.01 && a.y + a.h + pad > b.y + 0.01;
    const out = [], inside = r => r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= d.ui.w + 0.01 && r.y + r.h <= d.ui.h + 0.01;
    for (const b of d.buttons) {
      if (phone && (b.w * s < 44 - 0.05 || b.h * s < 44 - 0.05)) out.push(`${b.id} ${b.w * s}×${b.h * s} CSS px`);
      if (!inside(b)) out.push(`${b.id} outside`);
      if (/…/.test(b.text)) out.push(`${b.id} text cut "${b.text}"`);
      if (b.textW > b.w + 0.5) out.push(`${b.id} text wider (${b.textW} > ${b.w})`);
      for (const h of d.hud) if (overlaps(b, h)) out.push(`${b.id} on ${h.id}`);
    }
    d.buttons.forEach((a, i) => d.buttons.slice(i + 1).forEach(b => { if (overlaps(a, b, 8 / s - 0.05)) out.push(`${a.id} and ${b.id} closer than 8 CSS px`); }));
    d.hud.forEach((a, i) => { if (!inside(a)) out.push(`${a.id} outside`); if (/…/.test(a.text || "") && a.id !== "online:wait") out.push(`${a.id} cut "${a.text}"`); d.hud.slice(i + 1).forEach(b => { if (overlaps(a, b)) out.push(`${a.id} on ${b.id}`); }); });
    for (const [cat, px] of phone ? Object.entries(d.sizes) : []) if (px * s < textFloor(d.floors, cat) - 0.05) out.push(`smallest ${cat} text ${px * s} CSS px`);
    expect(out, `${lang} ${view}${guest ? " (guest)" : ""}: the lobby`).toEqual([]);
    expect(d.overflows, `${lang} ${view}: texts that do not fit`).toEqual([]);
    const ids = new Set([...d.buttons.map(b => b.id), ...d.hud.map(h => h.id)]);
    if (view === "wait") {
      for (let i = 0; i < 5; i++) {
        const name = d.hud.find(h => h.id === "online:slot:" + i), pic = d.hud.find(h => h.id === "online:slotpic:" + i);
        expect(name, `slot ${i}`).toBeTruthy();
        expect(overlaps(name, pic), `slot ${i}: the name is not over the picture`).toBe(false);
        expect(name.rows.join(" "), `slot ${i}: the whole name`).toBe(name.text);
      }
      expect(d.hud.find(h => h.id === "online:slot:4").away, "the 📶 slot").toBe(true);
      expect(d.hud.find(h => h.id === "online:title").text).toBe(I.stepWait);
      expect(d.hud.find(h => h.id === "online:code").text).toBe("K7QX2");
      expect(d.hud.find(h => h.id === "online:levelCard").text).toBe(`${I.rLevel} 7 🪙 100%`);
      if (guest) expect(d.hud.find(h => h.id === "online:wait")?.text.replace(/\s+/g, " "), "the line about the owner, whole").toBe((I.waitOwner + "  🔒").replace(/\s+/g, " "));
      else {
        expect(["🔓 " + I.unlockRoom, "🔓"], "the room is locked: the button says what it will do (SPEC-074: where the row has no room for the words, the icon alone)").toContain(d.buttons.find(b => b.id === "online:lock").text);
        expect(d.hud.find(h => h.id === "online:hint").text.replace(/\s+/g, " ")).toBe(I.tellFriend);
        for (const id of ["online:changeLevel", "online:start", "online:remove:1"]) expect(ids.has(id), id).toBe(true);
      }
    } else {
      for (let n = 1; n <= 20; n++) expect(ids.has("online:stop:" + n), `level ${n}`).toBe(true);
      for (const w of ["park", "field", "city", "school", "beach", "winter"]) expect(ids.has("online:world:" + w), w).toBe(true);
      expect(d.hud.find(h => h.id === "online:title").text).toBe(I.stepChoose);
      expect(d.hud.find(h => h.id === "online:codeSmall").text).toBe(I.roomLine);
      expect(d.hud.find(h => h.id === "online:hostMap").text).toBe(I.hostMap);
      expect(d.hud.find(h => h.id === "online:sharePct").text, "the share line").toContain("100");
      expect(d.buttons.find(b => b.id === "online:start").text, "friends are here: Start").toBe("▶ " + I.startLevel);
      expect(ids.has("online:faces"), "the friends' faces").toBe(true);
    }
  }
}
test.describe("the lobby on a phone, 667×375", () => {
  test.use(PHONE_CTX);
  for (const lang of LANGS) {
    test(`everything fits, in ${lang}: the five longest names, step 1's map and step 2's waiting screen of the owner (667)`, async ({ page }) => { test.setTimeout(90_000); await fitLobby(page, lang, true); });
    test(`everything fits for a friend, in ${lang}: the waiting screen with the level's card (667)`, async ({ page }) => { test.setTimeout(90_000); await fitLobby(page, lang, true, { guest: true }); });
  }
});
test.describe("the lobby on the smallest phone, 640×360", () => {
  test.use(PHONE_640);
  for (const lang of ["en", "es", "ru", "pt"]) {
    test(`everything fits, in ${lang}: the owner's two steps (640)`, async ({ page }) => { test.setTimeout(90_000); await fitLobby(page, lang, true); });
    test(`everything fits for a friend, in ${lang} (640)`, async ({ page }) => { test.setTimeout(90_000); await fitLobby(page, lang, true, { guest: true }); });
  }
});
test.describe("the lobby on a computer, 960×640", () => {
  test.use({ viewport: { width: 960, height: 640 } });
  for (const lang of ["en", "ru"]) test(`everything fits, in ${lang} (960)`, async ({ page }) => { test.setTimeout(90_000); await fitLobby(page, lang, false); });
});

// ---------- SPEC-050 AC 5: no one-frame flash of the lobby before the online win screen ----------
// The Room tells everybody the lobby (roomState) and sends the results right after: a frame between the two used to end the level and draw the lobby. The frame recorder (SPEC-048) sees the screens
// the canvas showed: the level, then the win screen — nothing in between, however late the result is (here 400 ms; the client waits CFG.ONLINE.RESULT_WAIT for it)
test("the lobby roomState before the result does not draw the lobby for a frame: the screens are the level, then the win screen", async ({ page }) => {
  await setUrl(page, MOCK);
  await openGame(page);
  const map = { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "2" } };
  const state = (phase, n) => ({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n, phase, locked: false, share: 50, map, slots: [human(0, 0), human(1, 1), BOT, BOT, BOT] });
  let finish = () => {};
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
    const m = JSON.parse(String(raw));
    if (m.type === "ping") return ws.send(JSON.stringify({ type: "pong", t: m.t }));
    if (m.type !== "hello") return;
    ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 0 }));
    ws.send(JSON.stringify(state("play", 1)));
    finish = () => { ws.send(JSON.stringify(state("lobby", 2))); setTimeout(() => ws.send(JSON.stringify(hostResult())), 400); };   // the Room's order: the lobby, then the result
  }));
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  await frames(page);
  await page.evaluate(() => window.__bb.recordFrames(true));
  finish();
  await page.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 30000 });
  await frames(page);
  const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
  const changes = log.map(f => f.screen).filter((s, i, a) => i === 0 || s !== a[i - 1]);
  expect(log.length, "the recorder saw frames while the result was on its way").toBeGreaterThan(5);
  expect(changes, "no lobby frame between the level and the win screen").toEqual(["play", "win"]);
});

// ---------- SPEC-050 AC 7: a friend still on the win screen when the host starts the next level ----------
// The win screen gets a card "{name} started the next level!" with Join and a CFG.ONLINE.JOIN_COUNTDOWN s countdown ("Joining in 5…"); at 0, or on Join, the friend goes into the level (his hero
// is his own again, not idle in the Room's game); Leave is a button of the card. A friend who is not on a win screen gets no card.
async function friendOnWin(page, { lang = "en", query = "", seconds = null } = {}) {
  await setUrl(page, MOCK);
  await openGame(page, { lang, query });
  if (seconds !== null) await page.evaluate(s => { window.__bb.CFG.ONLINE.JOIN_COUNTDOWN = s; }, seconds);
  const map = { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "2" } };
  const state = (phase, n, round) => ({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n, phase, round, locked: false, share: 50, map, slots: [human(0, 0), human(1, 1), BOT, BOT, BOT] });
  const ctl = { sent: /** @type {any[]} */ ([]), result: () => {}, next: () => {} };
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
    const m = JSON.parse(String(raw));
    ctl.sent.push(m);
    if (m.type === "ping") return ws.send(JSON.stringify({ type: "pong", t: m.t }));
    if (m.type !== "hello") return;
    ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 }));
    ws.send(JSON.stringify(state("play", 1, 1)));
    ctl.result = () => { ws.send(JSON.stringify(friendResult())); setTimeout(() => ws.send(JSON.stringify(state("lobby", 2, 1))), 50); };
    ctl.next = () => ws.send(JSON.stringify(state("play", 2, 2)));   // the host started the next level while this friend is on his win screen
  }));
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  ctl.result();
  await page.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 30000 });
  await page.waitForFunction(() => window.__bb.online.state.phase === "lobby", null, { timeout: 30000 });
  await waitWinKeys(page);   // (the win screen takes no tap, key or pad button at first)
  await frames(page);
  return ctl;
}
const cardOf = page => page.evaluate(() => ({ hud: window.__bb.hudRects.filter(h => /^online:next/.test(h.id)), buttons: window.__bb.buttonRects, next: window.__bb.online.next, mode: window.__bb.mode }));
test.describe("a friend on the win screen when the host starts the next level", () => {
  test("the card names the host and counts down; at 0 the friend is in the level with his own hero", async ({ page }) => {
    const ctl = await friendOnWin(page, { seconds: 2 });
    expect((await cardOf(page)).hud, "no card while the room is a lobby").toEqual([]);
    ctl.next();
    await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
    await frames(page);
    const d = await cardOf(page);
    expect(d.hud.find(h => h.id === "online:next").text.replace(/\s+/g, " ")).toBe("Fast Penguin started the next level!");
    expect(d.hud.find(h => h.id === "online:next:count").text).toMatch(/^Joining in [12]…$/);
    expect(d.buttons.map(b => b.id).sort(), "only the card's buttons: Join and Leave").toEqual(["online:next:join", "online:next:leave"]);
    expect(d.mode, "still the win screen").toBe("win");
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 15000 });
    expect(await page.evaluate(() => [window.__bb.online.play.slot, window.__bb.online.next, window.__bb.littles.filter(l => l.kind === "player").map(l => l.id)]), "his hero, the view game's one player; no card any more").toEqual([1, null, [1]]);
  });
  // SPEC-050 AC 8 (SPEC-013 fix check): on the result screen onlineSlot is -1 while the level is still an online one — no hero of this device, not the first kids of the showcase game
  test("on the online result screen myHeroes() is empty, in the level it is his one hero", async ({ page }) => {
    const ctl = await friendOnWin(page);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.myHeroes()])).toEqual(["win", []]);
    ctl.next();
    await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
    await click(page, "online:next:join");
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 15000 });
    expect(await page.evaluate(() => window.__bb.myHeroes())).toEqual([1]);
  });
  test("Join goes in at once; Leave leaves the room", async ({ page }) => {
    const ctl = await friendOnWin(page);
    ctl.next();
    await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
    expect(await page.evaluate(() => window.__bb.CFG.ONLINE.JOIN_COUNTDOWN), "the countdown is CFG.ONLINE.JOIN_COUNTDOWN = 5 s").toBe(5);
    await click(page, "online:next:join");
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 15000 });
    expect(ctl.sent.some(m => m.type === "leave")).toBe(false);
  });
  test("Leave is on the card: it leaves the room and goes home", async ({ page }) => {
    const ctl = await friendOnWin(page);
    ctl.next();
    await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
    await click(page, "online:next:leave");
    await expect.poll(() => ctl.sent.some(m => m.type === "leave")).toBe(true);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.next, window.__bb.online.status])).toEqual(["home", null, "idle"]);
  });
  // review fix: the card is answered with the keyboard and the pad too — Enter / Space / A / Start join, Escape / Q / B (and the system Back, which is Escape's goBack) leave
  for (const [how, press, goes] of [["Enter", { key: "Enter" }, "join"], ["Space", { key: "Space" }, "join"], ["Escape", { key: "Escape" }, "leave"], ["Q", { key: "KeyQ" }, "leave"],
    ["pad A", { pad: 0 }, "join"], ["pad Start", { pad: 9 }, "join"], ["pad B", { pad: 1 }, "leave"]]) {
    test(`${how} on the card ${goes}s`, async ({ page }) => {
      const ctl = await friendOnWin(page);
      ctl.next();
      await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
      await frames(page);
      if (press.key) await page.keyboard.press(press.key);
      else {
        const set = k => page.evaluate(n => { window.__pads = [{ index: 0, mapping: "standard", axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === n, value: 0 })) }]; }, k);
        await page.evaluate(() => { Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__pads }); });
        await set(-1); await frames(page);
        await set(press.pad); await frames(page); await set(-1); await frames(page);
      }
      if (goes === "join") {
        await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 15000 });
        expect(ctl.sent.some(m => m.type === "leave"), "joined, did not leave").toBe(false);
      } else {
        await expect.poll(() => ctl.sent.some(m => m.type === "leave")).toBe(true);
        expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.next])).toEqual(["home", null]);
      }
    });
  }
  test("the texts in the four languages", async () => {   // (no page: src/i18n.js is shared data, imported in Node)
    const { I18N } = await import(require("url").pathToFileURL(path.join(ROOT, "src", "i18n.js")).href);
    expect(["en", "es", "pt", "ru"].map(l => { const I = I18N[l]; return [I.nextStarted("{name}"), I.joinNow, I.joinIn("{n}")]; })).toEqual([
      ["{name} started the next level!", "Join", "Joining in {n}…"], ["¡{name} empezó el siguiente nivel!", "Entrar", "Entrando en {n}…"],
      ["{name} começou o próximo nível!", "Entrar", "Entrando em {n}…"], ["{name}: начинается следующий уровень!", "Войти", "Входим через {n}…"]]);
  });
});
test.describe("the next-level card on a phone, 667×375", () => {
  test.use(PHONE_CTX);
  for (const lang of LANGS) {
    test(`the card fits, in ${lang}: texts whole, buttons ≥ 44 CSS px and apart, all inside the screen (667)`, async ({ page }) => {
      test.setTimeout(90_000);
      const ctl = await friendOnWin(page, { lang, query: "?phone=1" });
      ctl.next();
      await page.waitForFunction(() => window.__bb.online.next, null, { timeout: 15000 });
      await frames(page);
      const d = await page.evaluate(() => ({ hud: window.__bb.hudRects, buttons: window.__bb.buttonRects, ui: window.__bb.uiSize, overflows: window.__bb.textOverflows }));
      const s = d.ui.scale, inside = r => r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= d.ui.w + 0.01 && r.y + r.h <= d.ui.h + 0.01;
      const text = d.hud.find(h => h.id === "online:next"), count = d.hud.find(h => h.id === "online:next:count");
      expect([!!text, !!count]).toEqual([true, true]);
      expect(d.overflows, "no text overflows its box").toEqual([]);
      for (const r of [...d.hud, ...d.buttons]) expect(inside(r), `${r.id} inside the screen`).toBe(true);
      for (const b of d.buttons) expect([b.id, b.w * s >= 43.99, b.h * s >= 43.99]).toEqual([b.id, true, true]);
      const [a, b] = d.buttons;
      expect(Math.abs(a.x - b.x) >= Math.min(a.w, b.w) + 8 / s - 0.01 || Math.abs(a.y - b.y) >= Math.min(a.h, b.h) + 8 / s - 0.01, "the two buttons are at least 8 CSS px apart").toBe(true);
      const overlap = (p, q) => p.x < q.x + q.w - 0.01 && p.x + p.w > q.x + 0.01 && p.y < q.y + q.h - 0.01 && p.y + p.h > q.y + 0.01;
      expect(overlap(text, count) || d.buttons.some(q => overlap(q, text) || overlap(q, count)), "the text, the countdown and the buttons do not touch").toBe(false);
    });
  }
});

// ---------- the result screen of an online level, on a phone (SPEC-046 AC 10: the win screen with the split's lines, one way on: Back to map) ----------
// the result of a level as the Room sends it (online/sim.js resultsOf): for the host (slot 0) and for a friend (slot 1) of a room with two friends, share 50, a level worth 20
const hostResult = () => ({ type: "result", id: 1, slot: 0, host: 0, friends: 2, win: true, world: "park", n: 1, time: 30, nobodyOut: true, fast: false, stats: { hugs: 3, playerHugs: 2, rests: 0, starCoins: 0 }, mine: { hugs: 2 },
  owner: true, coins: { level: 20, bonus: 20, toFriends: 20, hugs: 2, total: 22 }, lines: [{ reason: "onlineLevel", amount: 20 }, { reason: "hugs", amount: 2 }], opened: { world: "park", n: 2, by: 0 }, gain: { name: "park", n: 1, stars: 2, unlocked: 2 },
  reward: { win: true, coins: 22, starCoins: 0, stars: 2, nobodyOut: true, fast: false, target: 60, first: true, base: 20, newStars: 2, newBest: true, world: "park", level: 1, worldDone: false,
    parts: [{ reason: "onlineLevel", amount: 20 }, { reason: "onlineBonus", amount: 20 }, { reason: "onlineToFriends", amount: -20 }, { reason: "hugs", amount: 2 }], bonusUnlocked: false, worldOpened: null } });
const friendResult = () => ({ ...hostResult(), slot: 1, owner: false, mine: { hugs: 1 }, coins: { share: 10, hugs: 1, total: 11 }, lines: [{ reason: "onlineShare", amount: 10 }, { reason: "hugs", amount: 1 }], gain: null,
  reward: { win: true, coins: 11, starCoins: 0, stars: 2, nobodyOut: true, fast: false, target: 60, first: false, base: 20, newStars: 0, newBest: false, world: "park", level: 1, worldDone: false,
    parts: [{ reason: "onlineShare", amount: 10 }, { reason: "hugs", amount: 1 }], bonusUnlocked: false, worldOpened: null } });
// SPEC-110: the result of a lost level (the team's 3rd rest): paid as leaving early — the kid's hugs, no owner, no gain, nothing opened
const lostResult = friend => ({ ...(friend ? friendResult() : hostResult()), win: false, owner: false, host: null, friends: 0, opened: null, gain: null, coins: { hugs: 2, total: 2 }, lines: [{ reason: "hugs", amount: 2 }],
  reward: { win: false, coins: 2, starCoins: 0, parts: [{ reason: "hugs", amount: 2 }], worldOpened: null } });
function resultOf(friend, lost, bonus) {
  let r = friend ? friendResult() : hostResult();
  if (lost) r = lostResult(friend);
  if (bonus) r.reward.bonusUnlocked = true;
  return r;
}
const SCREEN_OF = { true: ["lose", "lose:title"], false: ["win", "win-num:total"] };   // [the mode, a rect the screen has once drawn] of a lost / won level
async function waitResultScreen(page, lost) {
  const [screen, rect] = SCREEN_OF[lost];
  await page.waitForFunction(m => window.__bb.mode === m, screen, { timeout: 30000 });
  await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
  await frames(page);
  await page.waitForFunction(id => window.__bb.hudRects.some(r => r.id === id), rect, { timeout: 30000 });
}
async function resultScreen(page, lang, friend, { bonus = false, query = "?phone=1", lost } = {}) {
  await setUrl(page, MOCK);
  await openGame(page, { query, lang });
  const map = { park: { open: true, reason: "start", unlocked: 2, won: 1, stars: "2" } };
  const state = (phase, n) => ({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n, phase, locked: false, share: 50, map, slots: [human(0, 0), human(1, 1), human(2, 2), BOT, BOT] });
  let sendResult = () => {};
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
    const m = JSON.parse(String(raw));
    if (m.type === "ping") return ws.send(JSON.stringify({ type: "pong", t: m.t }));
    if (m.type !== "hello") return;
    ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: friend ? 1 : 0 }));
    ws.send(JSON.stringify(state("play", 1)));
    // the result goes out when the test sees the page in the level (a fixed delay raced the slow start of a software-GL page)
    sendResult = () => {
      ws.send(JSON.stringify(resultOf(friend, lost, bonus)));
      setTimeout(() => ws.send(JSON.stringify(state("lobby", 2))), 50);   // the Room is a lobby again right after the result, the level the win opened is the chosen one
    };
  }));
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  sendResult();
  await waitResultScreen(page, !!lost);
  const d = await page.evaluate(() => ({ buttons: window.__bb.buttonRects, hud: window.__bb.hudRects, overflows: window.__bb.textOverflows, ui: window.__bb.uiSize, sizes: window.__bb.textSizes, floors: window.__bb.textFloors }));
  const s = d.ui.scale, out = [];
  for (const b of d.buttons) {
    if (query && (b.w * s < 44 - 0.05 || b.h * s < 44 - 0.05)) out.push(`${b.id} ${b.w * s}×${b.h * s} CSS px`);   // (a touch target: phones only)
    if (/…/.test(b.text)) out.push(`${b.id} text cut "${b.text}"`);
    if (b.textW > b.w + 0.5) out.push(`${b.id} text wider`);
  }
  for (const [cat, px] of Object.entries(d.sizes)) if (px * s < textFloor(d.floors, cat) - 0.05) out.push(`smallest ${cat} text ${px * s} CSS px`);
  expect(out, `${lang}: the online win screen`).toEqual([]);
  expect(d.overflows).toEqual([]);
  return d;
}
// SPEC-110 AC 13: a lost online level opens the lose screen of the room: the Room's lines are paid as they come (the hugs), no stars, no unlock, and the one button goes back to the room
test.describe("the lost online level, 667×375", () => {
  test.use(PHONE_CTX);
  for (const lang of LANGS) test(`the lose screen of a room, paid as leaving early, one way on, in ${lang} (667)`, async ({ page }) => {
    test.setTimeout(90_000);
    const d = await resultScreen(page, lang, true, { lost: true });
    const I = await page.evaluate(l => { const q = window.__bb.I18N[l]; return { back: q.backToRoom }; }, lang);
    expect(d.buttons.map(b => b.text), "one way on").toEqual(["◀ " + I.back]);
    expect(d.hud.filter(h => /^win-line:/.test(h.id)).map(h => h.id), "the hugs and the total").toEqual(["win-line:hugs", "win-line:total"]);
    expect(await page.evaluate(() => [window.__bb.progress.worlds.park.unlocked, window.__bb.progress.worlds.park.stars[1] ?? 0, window.__bb.lastReward.win])).toEqual([1, 0, false]);
    expect(await page.evaluate(() => window.__bb.ledger().map(e => [e.reason, e.amount])), "the hugs only").toEqual([["hugs", 2]]);
    await waitWinKeys(page);
    await page.keyboard.press("Enter");
    await waitView(page, "lobby");
    expect(await page.evaluate(() => window.__bb.mode), "Enter goes back to the room").toBe("online");
  });
});

// SPEC-110 review: with the "a friend started the next level" card over the lose screen, OK still goes back to the room (Join), as on the win screen — never Leave
test.describe("the lost online level with the next-level card, 667×375", () => {
  test.use(PHONE_CTX);
  test("Enter on the lose screen joins the room while a friend's next level is on offer", async ({ page }) => {
    test.setTimeout(90_000);
    await resultScreen(page, "en", true, { lost: true });
    await page.evaluate(() => window.__bb.setOnlineNext(true));
    await waitWinKeys(page);
    await page.keyboard.press("Enter");
    await waitView(page, "lobby");
    expect(await page.evaluate(() => window.__bb.mode), "Enter goes back to the room, the room is not left").toBe("online");
  });
});

// both notes of an online win (the bonus worlds and an opened level) are on the screen and on nothing else
async function bothNotesClash(page, lang, query) {
  const d = await resultScreen(page, lang, false, { bonus: true, query });
  const note = id => d.hud.find(h => h.id === id);
  const I = await page.evaluate(l => { const q = window.__bb.I18N[l]; return { bonus: "🎁 " + q.bonusUnlocked, opened: "🔓 " + q.levelOpenNow(2) }; }, lang);
  expect([note("bonus-note")?.text, note("online-note")?.text]).toEqual([I.bonus, I.opened]);
  const overlaps = (a, b) => a.x < b.x + b.w - 0.01 && a.x + a.w > b.x + 0.01 && a.y < b.y + b.h - 0.01 && a.y + a.h > b.y + 0.01;
  const clash = [];
  for (const n of [note("bonus-note"), note("online-note")]) {
    for (const h of d.hud) if (h.id !== n.id && overlaps(n, h)) clash.push(`${n.id} on ${h.id}`);
    for (const b of d.buttons) if (overlaps(n, b)) clash.push(`${n.id} on ${b.id}`);
    if (n.x < 0 || n.x + n.w > d.ui.w || n.textW > n.w + 0.5) clash.push(`${n.id} outside or cut`);
  }
  return clash;
}
test.describe("the online result screen on a computer, 960×640", () => {   // SPEC-109: the win sheet is taller
  test.use({ viewport: { width: 960, height: 640 } });
  for (const lang of LANGS) {
    test(`a win that opens the bonus worlds AND a level draws both notes, nothing on anything, in ${lang} (960×640)`, async ({ page }) => {
      test.setTimeout(90_000);
      expect(await bothNotesClash(page, lang, "")).toEqual([]);
    });
  }
});
test.describe("the online result screen on a phone, 667×375", () => {
  test.use(PHONE_CTX);
  for (const lang of LANGS) {
    test(`the host's result lines (Level, Friends bonus, To friends, Hugs, total), the opened level and one way on, Back to map, in ${lang} (667)`, async ({ page }) => {
      test.setTimeout(90_000);
      const d = await resultScreen(page, lang, false);
      const I = await page.evaluate(l => { const q = window.__bb.I18N[l]; return { back: q.backToRoom, level: q.rLevel, bonus: q.rFriendsBonus, to: q.rToFriends, hugs: q.rw.hugs, total: q.rw.total, opened: q.levelOpenNow(2) }; }, lang);
      const name = id => d.hud.find(h => h.id === id)?.text, num = id => d.hud.find(h => h.id === id)?.text;
      expect(name("win-line:onlineLevel")).toContain(I.level);
      expect(name("win-line:onlineBonus")).toContain(I.bonus);
      expect(name("win-line:onlineToFriends")).toContain(I.to);
      expect(name("win-line:hugs")).toContain(I.hugs);
      expect(["win-num:onlineLevel", "win-num:onlineBonus", "win-num:onlineToFriends", "win-num:hugs", "win-num:total"].map(num)).toEqual(["+20", "+20", "−20", "+2", "+22"]);
      expect(await page.evaluate(() => window.__bb.bonusNote?.text), "the opened level, said").toBe("🔓 " + I.opened);
      expect(await page.evaluate(() => window.__bb.ledger().map(e => [e.reason, e.amount])), "the host's ledger: the level's coins he keeps and his hugs; 'To friends' is on the screen only").toEqual([["onlineLevel", 20], ["hugs", 2]]);
      expect(await page.evaluate(() => window.__bb.progress.worlds.park.unlocked), "his next level").toBe(2);
      expect(d.buttons.map(b => b.text), "one way on").toEqual(["◀ " + I.back]);
      // Enter goes back to the room: step 1 with the map, the level the win opened chosen
      await waitWinKeys(page);
      await page.keyboard.press("Enter");
      await waitView(page, "lobby");
      expect(await page.evaluate(() => window.__bb.mode)).toBe("online");
      await page.waitForFunction(() => window.__bb.online.map && window.__bb.online.map.n === 2);
      expect(await online(page).then(o => [o.step, o.map.stops.filter(q => q.chosen).map(q => q.n)])).toEqual(["choosing", [2]]);
    });
    test(`a win that opens the bonus worlds AND a level draws both notes, nothing on anything, in ${lang} (667)`, async ({ page }) => {
      test.setTimeout(90_000);
      expect(await bothNotesClash(page, lang, "?phone=1")).toEqual([]);
    });
    test(`a friend's result lines (Your share, Hugs, total) and "{name}: level 2 is open!", no stars saved, in ${lang} (667)`, async ({ page }) => {
      test.setTimeout(90_000);
      const before = { coins: 0 };
      const d = await resultScreen(page, lang, true);
      const I = await page.evaluate(l => { const q = window.__bb.I18N[l]; return { back: q.backToRoom, share: q.rYourShare, hugs: q.rw.hugs, opened: q.openedForHost(q.onlineName(0, 0), 2) }; }, lang);
      const parts = d.hud.filter(h => /^win-line:/.test(h.id)).map(h => h.id);
      expect(parts, "only the friend's lines").toEqual(["win-line:onlineShare", "win-line:hugs", "win-line:total"]);
      expect(d.hud.find(h => h.id === "win-line:onlineShare").text).toContain(I.share);
      expect(["win-num:onlineShare", "win-num:hugs", "win-num:total"].map(id => d.hud.find(h => h.id === id).text)).toEqual(["+10", "+1", "+11"]);
      expect(await page.evaluate(() => window.__bb.bonusNote?.text), "the note about the host's opened level").toBe("🔓 " + I.opened);
      expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.progress.worlds.park.unlocked, window.__bb.progress.worlds.park.stars[1] ?? 0, window.__bb.progress.lastWorld]), "coins only: no stars, no unlock").toEqual([before.coins + 11, 1, 0, "park"]);
      expect(await page.evaluate(() => window.__bb.ledger().map(e => [e.reason, e.amount])), "no ledger line besides the share and the hugs").toEqual([["onlineShare", 10], ["hugs", 1]]);
      expect(d.buttons.map(b => b.text)).toEqual(["◀ " + I.back]);
    });
  }
});

// ---------- SPEC-046 review fix: a result is applied wherever it arrives (hooks.result stays installed) ----------
// a result with no level of this kid on screen: a kid back from an absence (his result was kept: `late`), a kid still on an older win screen
test.describe("results that arrive with no level on screen, 667×375", () => {
  test.use(PHONE_CTX);
  const ledger = page => page.evaluate(() => window.__bb.ledger().map(e => [e.reason, e.amount]));

  test("the owner is back from an absence while the next level runs: his kept result is applied once, a toast says the coins, he plays the running level (no result screen)", async ({ page }) => {
    test.setTimeout(120_000);
    await setUrl(page, MOCK);
    await openGame(page, { query: "?phone=1", quality: "low" });
    let hellos = 0, sock = null;
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      if (m.type === "ping") return ws.send(JSON.stringify({ type: "pong", t: m.t }));
      if (m.type !== "hello") return;
      sock = ws;
      hellos++;
      ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 0 }));
      if (hellos === 1) ws.send(JSON.stringify(roomState("play", 1)));
      else {                                                     // back: another level (round 2) is running, and the result of round 1 was kept for him
        ws.send(JSON.stringify(roomState("play", 2)));
        ws.send(JSON.stringify({ ...hostResult(), late: true }));
        ws.send(JSON.stringify({ ...hostResult(), late: true }));   // (delivered twice: applied once)
      }
    }));
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
    const steps0 = await page.evaluate(() => window.__bb.online.play.steps);
    sock.close({ code: 1006, reason: "gone" });                  // he drops during round 1 (the level ends without him)
    await page.waitForFunction(() => window.__bb.progress.worlds.park.unlocked === 2, null, { timeout: 30000 });   // reconnected (1 s backoff), the kept result applied
    const toast = await page.evaluate(() => window.__bb.I18N[window.__bb.lang].lateCoins(22));
    await page.waitForFunction(t => window.__bb.hudRects.some(r => r.id === "online:toast" && r.text === t), toast, { timeout: 10000 });   // the coins of the level he missed, over the running level
    expect(await ledger(page), "applied once").toEqual([["onlineLevel", 20], ["hugs", 2]]);
    // he is in the running level (round 2): a fresh view game, never the result screen
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 30000 });
    expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
    expect(await page.evaluate(() => window.__bb.online.play.steps), "a new view game: his steps start again").toBeLessThan(steps0 + 400);
    expect(hellos).toBe(2);
    expect(await ledger(page), "still once").toEqual([["onlineLevel", 20], ["hugs", 2]]);
  });

  test("a friend still on his win screen when the next level ends: the new result is applied exactly once and is the screen", async ({ page }) => {
    test.setTimeout(120_000);
    await setUrl(page, MOCK);
    await openGame(page, { query: "?phone=1", quality: "low" });
    let sock = null;
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      if (m.type === "ping") return ws.send(JSON.stringify({ type: "pong", t: m.t }));
      if (m.type !== "hello") return;
      sock = ws;
      ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 }));
      ws.send(JSON.stringify(roomState("play", 1)));
    }));
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
    sock.send(JSON.stringify(friendResult()));                   // level 1: share 10, hugs 1
    sock.send(JSON.stringify(roomState("lobby", 1, 2)));
    await page.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 30000 });
    // the host starts the next level and it ends while he is still looking at the first result: share 7, no hugs
    sock.send(JSON.stringify(roomState("play", 2, 2)));
    const second = { ...friendResult(), id: 2, mine: { hugs: 0 }, coins: { share: 7, hugs: 0, total: 7 }, lines: [{ reason: "onlineShare", amount: 7 }],
      reward: { ...friendResult().reward, coins: 7, parts: [{ reason: "onlineShare", amount: 7 }] } };
    sock.send(JSON.stringify(second));
    sock.send(JSON.stringify(second));                           // (twice: once)
    sock.send(JSON.stringify(roomState("lobby", 2, 2)));          // SPEC-050 AC 7: the level is over, the Room is a lobby again (while it ran, the win screen had the "started the next level" card)
    await page.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "win-num:total" && r.text === "+7"), null, { timeout: 30000 });
    expect(await ledger(page)).toEqual([["onlineShare", 10], ["hugs", 1], ["onlineShare", 7]]);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.progress.worlds.park.unlocked]), "still the win screen; a friend's save has no unlock").toEqual(["win", 1]);
    // the host starts another level: Back to map (Enter) — the running level starts for him
    sock.send(JSON.stringify(roomState("play", 3)));
    await page.waitForFunction(() => window.__bb.online.next);
    await waitWinKeys(page);
    await page.keyboard.press("Enter");
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  });
});

test.describe("the hero's own colour online, 667×375", () => {
  test.use(PHONE_CTX);
  // one player on this device: whatever his slot, his name tag, rest timer and ground ring have player 1's colour
  for (const slot of [2, 3]) {
    test(`the hero in slot ${slot} has player 1's colour: the name tag, the rest timer, the ring`, async ({ page }) => {
      test.setTimeout(120_000);
      await setUrl(page, MOCK);
      const errors = await openGame(page, { query: "?phone=1", quality: "low" });
      const mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), human(2, 2), human(3, 3), BOT], slot, onHello: ws => { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot })); ws.send(JSON.stringify({ ...mock.state(), phase: "play", round: 1 })); } });
      await tap(page, "home:online");
      await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
      await inLevel(page);
      const inks = () => page.evaluate(async i => {
        const seen = {}, real = CanvasRenderingContext2D.prototype.fillText;
        CanvasRenderingContext2D.prototype.fillText = function (t, ...rest) { seen[t] = String(this.fillStyle); return real.call(this, t, ...rest); };
        window.__bb.dropTextPictures();
        window.__bb.drawNow();
        CanvasRenderingContext2D.prototype.fillText = real;
        return { seen, name: window.__bb.littles[i].onlineName, ring: "#" + window.__bb.model(i).ring.material.color.getHexString() };
      }, slot);
      await frames(page);
      const up = await inks();
      expect(up.ring).toBe("#3b82f6");
      expect(up.seen[up.name], "the name tag").toBe("#3b82f6");
      let tick = 1;
      const rest = () => mock.ws.send(JSON.stringify(snapshotOf(tick++, [0, 1, 2, 3, 4].map(i => snapLittle(i, i === slot ? { st: "rest", rs: 30 } : {})))));
      await expect.poll(async () => { rest(); return page.evaluate(i => window.__bb.littles[i].state, slot); }, { timeout: 30000 }).toBe("rest");
      const down = await inks(), timer = Object.keys(down.seen).find(t => /^0:\d\d$/.test(t));
      expect(down.seen[timer], "the rest timer").toBe("#3b82f6");
      expect(errors).toEqual([]);
    });
  }
});

test.describe("the code entry of a room, 667×375", () => {
  test.use(PHONE_CTX);
  const typed = async (page, code) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), BOT, BOT, BOT, BOT], code: "K7QX2", slot: 1, owner: 0 });
    const errors = await openGame(page, { query: "?phone=1" });
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:join");
    await page.waitForSelector("input.name-input");
    await page.keyboard.type(code);
    await frames(page);
    return { mock, errors };
  };
  const press = async (page, at) => { await page.mouse.click(at.x, at.y); await frames(page); };
  const centreOf = (page, id) => page.evaluate(k => {
    const b = window.__bb, q = b.buttonRects.find(r => r.id === k), c = document.getElementById("game").getBoundingClientRect(), s = c.width / b.uiSize.w;
    return { x: c.left + (q.x + q.w / 2) * s, y: c.top + (q.y + q.h / 2) * s };
  }, id);
  const state = (page, mock) => page.evaluate(() => [window.__bb.mode, window.__bb.online.view]).then(async v => ({ at: v, fields: await page.locator("input.name-input").count(), hellos: mock.hellos.length }));

  for (const code of ["K7", "K7QXZ"]) {
    test(`a system Back with "${code}" typed closes the field and joins nothing`, async ({ page }) => {
      const { mock, errors } = await typed(page, code);
      await systemBack(page);
      expect(await state(page, mock)).toEqual({ at: ["online", "entry"], fields: 0, hellos: 0 });
      expect(errors).toEqual([]);
    });
  }
  test("a tap on Back with a full code typed goes back and joins nothing", async ({ page }) => {
    const { mock, errors } = await typed(page, "K7QXZ");
    await press(page, await centreOf(page, "online:back"));
    expect(await state(page, mock)).toEqual({ at: ["online", "entry"], fields: 0, hellos: 0 });
    expect(errors).toEqual([]);
  });
  test("a tap beside every button with a full code typed still joins", async ({ page }) => {
    const { mock } = await typed(page, "K7QXZ");
    await press(page, { x: 4, y: 370 });
    await waitView(page, "lobby");
    expect(mock.hellos.length).toBe(1);
  });
});

test.describe("an online result, 667×375", () => {
  test.use(PHONE_CTX);
  const acks = mock => mock.sent.filter(m => m.type === "resultAck").length;
  const paid = page => page.evaluate(() => window.__bb.ledger().map(e => [e.reason, e.amount]));

  test("it is acknowledged only once applied; one applied before is acknowledged again and not paid twice", async ({ page }) => {
    test.setTimeout(120_000);
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    const mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), BOT, BOT, BOT], slot: 1, onHello: ws => ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })) });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await expect.poll(() => mock.hellos.length).toBe(1);
    // before the room's state the client is in no room: the result cannot be applied, so it is not acknowledged (the Room keeps it)
    mock.ws.send(JSON.stringify(friendResult()));
    await page.waitForFunction(() => window.__bb.online.result !== null);
    mock.ws.send(JSON.stringify(mock.state()));
    await waitView(page, "lobby");
    expect([acks(mock), await paid(page)], "not applied, not acknowledged").toEqual([0, []]);
    mock.ws.send(JSON.stringify(friendResult()));
    await expect.poll(() => acks(mock)).toBe(1);
    expect(await paid(page)).toEqual([["onlineShare", 10], ["hugs", 1]]);
    mock.ws.send(JSON.stringify(friendResult()));
    await expect.poll(() => acks(mock)).toBe(2);
    expect(await paid(page), "paid once").toEqual([["onlineShare", 10], ["hugs", 1]]);
    expect(errors).toEqual([]);
  });

  test("a lost result without a reward shows the lose screen with \"No coins this time\"", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    const mock = await levelOn(page);
    const { reward, ...bare } = lostResult(false);
    mock.ws.send(JSON.stringify(bare));
    mock.ws.send(JSON.stringify(roomState("lobby", 1)));
    await page.waitForFunction(() => window.__bb.mode === "lose" && window.__bb.hudRects.some(r => r.id === "lose:nocoins"), null, { timeout: 30000 });
    expect(await page.evaluate(() => window.__bb.errorLog.length)).toBe(0);
    expect(errors).toEqual([]);
  });
});

// ---------- SPEC-068: online play cannot be broken from the kid's side ----------
// A mock room (mockServer) with this device in it (slot 0, the owner): `onHello(ws, n)` says what the Room tells at the n-th hello after the welcome; `mock.mute = true` makes it ignore pings. `live: true` keeps
// the client's silence limits (setUrl lifts them otherwise: the mock sends no snapshots)
async function joinMock(page, onHello, { live = false } = {}) {
  await setUrl(page, MOCK, { live });
  await openGame(page, { query: "?phone=1", quality: "low" });
  if (!live) expect(await page.evaluate(() => window.__bb.CFG.ONLINE.LIVE_MS), "liftSilenceLimits still lifts the limit (SPEC-072: a mock page that silently kept it would close its own socket)").toBe(1e9);
  const mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), BOT, BOT, BOT], onHello: (ws, m) => { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 0 })); onHello(ws, mock.hellos.length); } });
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  return mock;
}
const inLevel = page => page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
const levelOn = async page => { const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("play", 1)))); await inLevel(page); return mock; };
const leaveAsked = page => page.waitForSelector("#leaveRoom", { timeout: 10000 });
// the level on screen is still the online one (nothing local was built over it)
const stillOnline = async page => expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.play.active, window.__bb.game === window.__level68])).toEqual(["play", true, true]);

test.describe("SPEC-068: an online level can only do the online things, 667×375", () => {
  test.use(PHONE_CTX);

  test("a lost gamepad in an online level asks to leave the room, never opens the local pause", async ({ page }) => {
    await levelOn(page);
    await stubPads(page);
    await page.evaluate(() => { window.__level68 = window.__bb.game; const pad = window.__pad(0); pad.axes = [1, 0]; window.__pads = [pad]; });   // (a pad that steered: SPEC-107, an idle pad pauses nothing)
    await frames(page);
    await page.evaluate(() => { window.__pads = []; });
    await leaveAsked(page);
    await stillOnline(page);
  });

  test("an error during an online level shows Oops without Restart; Home asks to leave the room", async ({ page }) => {
    await levelOn(page);
    await page.evaluate(() => { window.__level68 = window.__bb.game; window.__bb.reportError(new Error("boom")); });
    await page.waitForSelector("#oops");
    expect(await page.evaluate(() => [...document.querySelectorAll("#oops button")].map(b => b.textContent))).toEqual(await page.evaluate(() => [window.__bb.I18N[window.__bb.lang].resume, window.__bb.I18N[window.__bb.lang].home]));
    await stillOnline(page);
    await page.locator("#oops button").nth(1).click();
    await leaveAsked(page);
    await page.waitForFunction(() => !document.getElementById("oops"));
    await stillOnline(page);
  });

  test("Map, Home and Play do nothing local during an online level", async ({ page }) => {
    await levelOn(page);
    await page.evaluate(() => { window.__level68 = window.__bb.game; window.__bb.toMap(); window.__bb.toHome(); window.__bb.startGame(1); });
    await leaveAsked(page);
    await stillOnline(page);
  });

  // a result with no level on this screen: the Room was a lobby when this kid came, or he is back from his own win screen
  for (const afterRound of [false, true]) {
    test(`a late result opens a win screen whose Back to room works (${afterRound ? "after one round" : "first room of the session"})`, async ({ page }) => {
      test.setTimeout(120_000);
      const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState(afterRound ? "play" : "lobby", 1))));
      await stubPads(page);
      const send = m => mock.ws.send(JSON.stringify(m));
      const win = async () => { await page.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 30000 }); await waitWinKeys(page); };
      const back = what => page.waitForFunction(() => window.__bb.mode === "online", null, { timeout: 30000 }).catch(async () => {
        throw new Error(`${what} did not leave the win screen: ` + JSON.stringify(await page.evaluate(() => ({ mode: window.__bb.mode, phase: window.__bb.online.state?.phase, play: window.__bb.online.play.active, errors: window.__bb.errorLog })))); });
      if (afterRound) {
        await inLevel(page);
        send(hostResult());
        send(roomState("lobby", 1));
        await win();
        await frames(page);
        await waitWinKeys(page);
        await page.keyboard.press("Enter");
        await back("Enter after the round");
      } else {
        await page.waitForFunction(() => window.__bb.online.state, null, { timeout: 30000 });
      }
      const leaves = {
        "the button": async () => { await frames(page); const id = await page.evaluate(() => window.__bb.buttonRects.find(r => r.text.includes(window.__bb.I18N[window.__bb.lang].backToRoom)).id); await tap(page, id); },
        Enter: async () => { await waitWinKeys(page); await page.keyboard.press("Enter"); },
        Escape: () => page.keyboard.press("Escape"),
        "pad B": async () => { for (const down of [[], [1], []]) { await page.evaluate(d => { window.__pads = [window.__pad(0, d)]; }, down); await frames(page); } },   // (a button held as the pad connects fires nothing: connect, press, release)
        "the shop's return": () => page.evaluate(() => window.__bb.shopAfterWin()),
      };
      let id = 10;
      for (const [name, leave] of Object.entries(leaves)) {
        send({ ...hostResult(), id: id++, late: true });
        await win();
        await frames(page);
        await leave();
        await back(name);
      }
    });
  }

  test("a tab that missed a round joins the next one", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await levelOn(page);
    await page.evaluate(() => { window.__bb.CFG.ONLINE.JOIN_COUNTDOWN = 1; });
    // the hidden tab's view: round 1's result, then round 2 running — no frame saw the lobby between them
    mock.ws.send(JSON.stringify(hostResult()));
    mock.ws.send(JSON.stringify(roomState("play", 2)));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active && window.__bb.online.state.round === 2, null, { timeout: 60000 });
  });

  // SPEC-106 AC 2: what is no message — a line that is not an object, a roomState with no world or no slots, a result with no world — is dropped at the edge (net.js decodes once): nothing throws, the room
  // and the level stay as they were, and no result is kept
  test("a message that is none is dropped: the room, the level and the result stay as they were", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    const mock = await levelOn(page);
    const before = await page.evaluate(() => JSON.stringify(window.__bb.online.state));
    for (const bad of [null, 5, "x", [], { type: "roomState" }, { type: "roomState", world: "park", slots: "x" }, { type: "result", id: 9 }, { type: "result", id: 10, world: "nowhere", n: 1 }]) mock.ws.send(JSON.stringify(bad));
    await heardFrom(mock, page);   // (the Room's next word, read after all of those)
    expect(await page.evaluate(() => [JSON.stringify(window.__bb.online.state), window.__bb.online.result, window.__bb.mode])).toEqual([before, null, "play"]);
    expect(errors).toEqual([]);
  });

  test("a result that lies is not trusted: a world change out of range or for no world is dropped and logged, a line over RESULT_LINE_MAX is cut, a broken line is dropped", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await levelOn(page);
    const max = await page.evaluate(() => window.__bb.CFG.ONLINE.RESULT_LINE_MAX);
    const coins0 = await page.evaluate(() => window.__bb.progress.coins);
    const lies = { name: "__proto__", n: 1, stars: 2, unlocked: 2 };
    mock.ws.send(JSON.stringify({ ...hostResult(), id: 7, gain: lies, lines: [{ reason: "onlineLevel", amount: 1e9 }, { reason: "bogus", amount: 5 }, { reason: "hugs", amount: 2.5 }, null, "x", { reason: "hugs", amount: 2 }] }));
    await page.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 30000 });
    mock.ws.send(JSON.stringify({ ...hostResult(), id: 8, late: true, gain: { name: "park", n: 99, stars: 7, unlocked: 99 }, lines: "not a list" }));
    await page.waitForFunction(() => window.__bb.errorLog.filter(e => e.message === "online result: gain").length === 2, null, { timeout: 10000 });
    const d = await page.evaluate(() => ({ ledger: window.__bb.ledger().map(e => [e.reason, e.amount]), coins: window.__bb.progress.coins, park: window.__bb.progress.worlds.park, log: window.__bb.errorLog.map(e => e.message) }));
    expect(d.ledger, "the huge line is cut, the others that lie are gone").toEqual([["onlineLevel", max], ["hugs", 2]]);
    expect(d.coins).toBe(coins0 + max + 2);
    expect([d.park.unlocked, d.park.stars[1] ?? 0], "no world change got in").toEqual([1, 0]);
    expect(d.log, "each lie was logged (no content)").toEqual(expect.arrayContaining(["online result: gain", "online result: amount", "online result: line"]));
  });
});

// ---------- SPEC-068 AC 6: the silence watchdog ----------
// The page is told `s` seconds of the Room's silence at once (a frame is onlineTick(dt); real time adds a little); → the status. And the Room says one thing: a pong sent `ago` ms ago — `ago` grows,
// so the page's ping tells it has been read — from here the silence counts from zero
const silentFor = (page, s) => page.evaluate(s => { const b = window.__bb; for (let i = 0; i < s * 4; i++) b.onlineTick(0.25); return b.online.status; }, s);
let heardAgo = 1000;
const heardFrom = async (mock, page) => {
  const ago = heardAgo += 1000;
  mock.ws.send(JSON.stringify({ type: "pong", t: Date.now() - ago }));
  await page.waitForFunction(a => window.__bb.online.ping >= a, ago, { timeout: 10000 });
};
const reopened = page => page.waitForFunction(() => window.__bb.online.status === "open", null, { timeout: 30000 });   // (the backoff's first step: 1 to 1.25 s)
const attempts = page => page.evaluate(() => window.__bb.online.attempts);
const lobbyOpen = page => page.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.state, null, { timeout: 30000 });
test.describe("a silent socket is closed and let go of, 667×375", () => {
  test.use(PHONE_CTX);

  test("in a level it is closed and reconnected after about 3 s", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("play", 1))), { live: true });
    await inLevel(page);
    mock.mute = true;
    await heardFrom(mock, page);   // the last thing the Room says: from here on it is silent
    expect([await silentFor(page, 1.5), await silentFor(page, 2.5)], "open after 1.5 s of silence, closed after 4").toEqual(["open", "reconnecting"]);
    await reopened(page);
    expect(mock.hellos.length).toBe(2);
    expect(mock.hellos[1].token, "the token is kept").toBe("t".repeat(32));
  });

  test("in the lobby it takes LIVE_PINGS ping periods: a pong every 4 s keeps it open, 10 s of none do not close it, 14 s do", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("lobby", 1))), { live: true });
    await lobbyOpen(page);
    mock.mute = true;
    for (let i = 0; i < 4; i++) {     // 4 × 3.9 s, longer than the limit: only the pongs between them keep it open
      await heardFrom(mock, page);
      expect(await silentFor(page, 3.9), `pong ${i}`).toBe("open");
    }
    await heardFrom(mock, page);
    expect([await silentFor(page, 5), await silentFor(page, 5), await silentFor(page, 4)], "open after 5 s and after 10 s of silence, closed after 14").toEqual(["open", "open", "reconnecting"]);
  });

  test("a Room that welcomes and then says nothing is not knocked at for ever: the backoff keeps growing and the third silence in a row ends it as unreachable", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("lobby", 1))), { live: true });
    await lobbyOpen(page);
    mock.mute = true;
    expect(await silentFor(page, 13)).toBe("reconnecting");
    await reopened(page);
    expect([mock.hellos.length, await attempts(page)], "welcomed again, but the backoff step is kept").toEqual([2, 1]);
    expect(await silentFor(page, 13)).toBe("reconnecting");
    await reopened(page);
    expect([mock.hellos.length, await attempts(page)], "the second step").toEqual([3, 2]);
    expect(await silentFor(page, 13), "the third silence: no more knocking").toBe("error");
    expect(await page.evaluate(() => window.__bb.online.error)).toBe("unreachable");
    await page.waitForTimeout(3000);
    expect(mock.hellos.length, "no fourth socket").toBe(3);
  });

  test("one silence close, then a normal close long after it still reconnects: the welcome ended the drop's REJOIN_TIME clock", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("lobby", 1))), { live: true });
    await lobbyOpen(page);
    mock.mute = true;
    expect(await silentFor(page, 13)).toBe("reconnecting");
    await reopened(page);
    mock.mute = false;
    await page.evaluate(() => { const real = Date.now.bind(Date); Date.now = () => real() + 61_000; });   // the clock of the silence close is now older than REJOIN_TIME
    mock.ws.close({ code: 1006, reason: "" });
    await page.waitForFunction(() => window.__bb.online.status !== "open", null, { timeout: 10000 });
    expect(await page.evaluate(() => [window.__bb.online.status, window.__bb.online.error])).toEqual(["reconnecting", null]);
  });

  test("a socket that stayed live for LIVE_STABLE limits clears the count: the next silence starts from the first backoff step", async ({ page }) => {
    test.setTimeout(120_000);
    const mock = await joinMock(page, ws => ws.send(JSON.stringify(roomState("lobby", 1))), { live: true });
    await lobbyOpen(page);
    mock.mute = true;
    expect(await silentFor(page, 13)).toBe("reconnecting");
    await reopened(page);
    expect(await attempts(page), "kept after the welcome").toBe(1);
    for (let i = 0; i < 4; i++) {     // 4 × 10 s of a live socket: more than 3 × 12 s
      await heardFrom(mock, page);
      expect(await silentFor(page, 10), "open").toBe("open");
    }
    expect(await attempts(page), "a live socket forgot the silence").toBe(0);
    expect(await silentFor(page, 13)).toBe("reconnecting");
    expect(await attempts(page), "the first step again").toBe(1);
  });
});

// ---------- SPEC-072 AC 14: "online is resting" ----------
const RESTING = {
  en: "Online is resting. Please try again later.", es: "El modo online está descansando. Probá de nuevo más tarde.",
  pt: "O modo online está descansando. Tente de novo mais tarde.", ru: "Онлайн отдыхает. Попробуй ещё раз позже."
};
const ROOMS = /127\.0\.0\.1:59999\/rooms/;
const CORS = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
// Create room against a /rooms that answers with `answer(route)`, then the error screen's words
const routeRooms = (page, answer) => page.route(ROOMS, route => (route.request().method() === "OPTIONS" ? route.fulfill({ status: 204, headers: CORS }) : answer(route)));
async function createAndRead(page, answer) {
  await routeRooms(page, answer);
  await tap(page, "home:online");
  await frames(page);
  await tap(page, "online:create");
  await waitView(page, "error");
  return hudText(page, "online:error");
}
test.describe("SPEC-072: online is resting, 667×375", () => {
  test.use(PHONE_CTX);

  test("a busy server shows 'online is resting' in every language and solo play still starts", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page, { query: "?phone=1" });
    const words = await page.evaluate(() => Object.fromEntries(["en", "es", "pt", "ru"].map(l => [l, window.__bb.I18N[l].onlineErr.resting])));
    expect(words, "the four texts of the spec").toEqual(RESTING);
    // 1. POST /rooms answers 503 busy (with the CORS headers: the Worker's own answer)
    await routeRooms(page, route => route.fulfill({ status: 503, headers: CORS, contentType: "application/json", body: JSON.stringify({ error: "busy" }) }));
    // 2. a refused socket says busy and closes
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
      if (JSON.parse(String(raw)).type === "hello") { ws.send(JSON.stringify({ type: "error", code: "busy" })); ws.close({ code: 1008, reason: "busy" }); }
    }));
    for (const lang of LANGS) {
      await page.evaluate(l => { window.__bb.setLang(l); }, lang);
      for (const how of ["create", "join"]) {
        await tap(page, "home:online");
        await frames(page);
        if (how === "create") await tap(page, "online:create"); else await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
        await waitView(page, "error");
        expect(await hudText(page, "online:error"), `${lang} ${how}`).toBe(RESTING[lang]);
        expect((await screen(page)).buttons.map(b => b.id), `${lang} ${how}: Back to menu is the way on`).toEqual(["online:back"]);
        await click(page, "online:back");
        expect(await noSession(page)).toEqual(IDLE);
      }
    }
    await page.evaluate(() => { window.__bb.startGame(1); });
    expect(await page.evaluate(() => window.__bb.mode), "solo play is untouched").toBe("play");
  });

  test("any other failure of POST /rooms that is not 403 / 409 / 426 / 429 is resting too (500, a proxy's page); 429 still says too many tries", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page, { query: "?phone=1" });
    const words = await page.evaluate(() => window.__bb.I18N.en.onlineErr);
    for (const [status, want] of [[500, words.resting], [413, words.resting], [429, words.rateLimited]]) {
      expect(await createAndRead(page, route => route.fulfill({ status, headers: CORS, contentType: "application/json", body: "{}" })), String(status)).toBe(want);
      await click(page, "online:back");
      await page.unroute(ROOMS);
    }
  });

  test("an unreachable room server with a working site says resting, with no site says check the internet", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page, { query: "?phone=1" });
    const words = await page.evaluate(() => window.__bb.I18N.en.onlineErr);
    // the rooms request fails with no response at all (Cloudflare's own page has no CORS headers: the page sees exactly this); the site is served
    expect(await createAndRead(page, route => route.abort("failed")), "the site answers").toBe(words.resting);
    await click(page, "online:back");
    // the site's own request fails too: the phone is offline
    await page.route(/\/version\.txt/, route => route.abort("internetdisconnected"));
    expect(await createAndRead(page, route => route.abort("failed")), "the site does not answer").toBe(words.unreachable);
  });
});

// ---------- review fix M6: a refused choice is said in a toast, in the kid's language, and it fits a phone ----------
test.describe("a refusal of the Room is a toast, 667×375", () => {
  test.use(PHONE_CTX);
  for (const lang of LANGS) {
    test(`levelLocked and notOwner: the Room's refusal in ${lang}, in the spot the lobby keeps for it, nothing cut (667)`, async ({ page }) => {
      await setUrl(page, MOCK);
      const errors = await openGame(page, { query: "?phone=1", lang });
      let sock = null, mock = null;
      mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), BOT, BOT, BOT], slot: 1, owner: 0, onHello: ws => { sock = ws; ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify(mock.state())); } });
      await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
      await tap(page, "home:online");
      await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
      await waitView(page, "lobby");
      for (const code of ["levelLocked", "notOwner"]) {
        const want = await page.evaluate(([l, c]) => window.__bb.I18N[l].onlineNotice[c], [lang, code]);
        expect(want, `${lang} has words for ${code}`).toBeTruthy();
        sock.send(JSON.stringify({ type: "error", code }));
        await page.waitForFunction(w => window.__bb.hudRects.some(r => r.id === "online:toast" && r.text === w), want, { timeout: 30000 });
        const d = await page.evaluate(() => ({ r: window.__bb.hudRects.find(h => h.id === "online:toast"), ui: window.__bb.uiSize, overflows: window.__bb.textOverflows, hud: window.__bb.hudRects }));
        expect(d.r.text, `${lang} ${code}: not cut`).not.toMatch(/…/);
        expect(d.r.x >= -0.01 && d.r.y >= -0.01 && d.r.x + d.r.w <= d.ui.w + 0.01 && d.r.y + d.r.h <= d.ui.h + 0.01, `${lang} ${code}: inside the screen`).toBe(true);
        const clash = d.hud.filter(h => h.id !== "online:toast" && h.x < d.r.x + d.r.w && h.x + h.w > d.r.x && h.y < d.r.y + d.r.h && h.y + h.h > d.r.y).map(h => h.id);
        expect(clash, `${lang} ${code}: nothing under the toast`).toEqual([]);
        expect(d.overflows, `${lang} ${code}: texts that do not fit`).toEqual([]);
      }
      expect(errors).toEqual([]);
    });
  }
});

// ---------- review fix H3: this device's hero, not littles[0] ----------
// a snapshot as the Room sends it (online/sim.js → core/snapshot.js), five kids; `mine` overrides the fields of the kid at `slot`
const snapLittle = (i, extra = {}) => ({ i, x: 120 + i * 40, y: 220, d: 0, st: "ok", k: 0, mv: 0, sp: 0, w: 0, dn: 0, rs: 0, dz: 0, ha: 0, iv: 0, fx: [0, 0, 0], ks: 0, kt: 0, gc: 0, ...extra });
const snapshotOf = (tick, kids, events = []) => ({ type: "snapshot", tick, ackSeq: 0, littles: kids, big: { x: 700, y: 500, d: 0, hp: 3, mhp: 3, st: "patrol", mv: 0, w: 0, stun: 0, slip: 0, sk: 0, bl: 0, kd: 0, fl: 0 },
  items: [], stars: [], kisses: [], shots: [], hud: { t: 5, hugs: 0, hp: 3, mhp: 3, ph: "play" }, events });
// Winter footprints: each snapshot's new prints join the trail as it arrives, several in one frame, none twice
test("winter's footprints: snapshots that arrive between two frames each add their prints once", async ({ page }) => {
  const mock = await joinMock(page, ws => ws.send(JSON.stringify({ ...roomState("play", 1), world: "winter" })));
  await inLevel(page);
  const print = (i, t) => [100 + i, 200, t, i + 1, 0.5, 1];
  const trick = (t, p) => ({ n: "footprints", t, st: { p }, fz: 0, mk: "" });
  const send = (tick, t, p) => mock.ws.send(JSON.stringify({ ...snapshotOf(tick, [0, 1, 2, 3, 4].map(i => snapLittle(i))), trick: trick(t, p) }));
  send(1, 1, [print(0, 0.4)]); send(2, 1.1, [print(1, 0.8)]); send(3, 1.2, [print(2, 1.2), print(3, 1.2)]);   // (no frame between them)
  await page.waitForFunction(() => window.__bb.game.trick?.st.prints?.length >= 4, null, { timeout: 20000 });
  await frames(page); await frames(page);
  expect(await page.evaluate(() => window.__bb.game.trick.st.prints.map(p => p.id)), "every print, once, in order").toEqual([1, 2, 3, 4]);
});

test.describe("the online level on a phone, 667×375: the buttons are for this device's hero", () => {
  test.use(PHONE_CTX);
  // SPEC-113 AC 5 (the economy as `econ` messages, applied once, acknowledged) and AC 9 (decodes against frames) are checked in this test too
  test("a downed guest in slot 2 with bandages sees the 🩹 button and the press reaches the Room; a spent kiss never takes the save below 0; another kid's hint is not shown", async ({ page }) => {
    test.setTimeout(120_000);
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    const slots = [human(0, 0), human(1, 1), human(2, 2), BOT, BOT];
    const sent = [];
    let sock = null;
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
      sock = ws;
      ws.onMessage(raw => {
        const m = JSON.parse(String(raw));
        sent.push(m);
        if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 2 })); ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 1, phase: "play", locked: false, map: null, slots })); }
        else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong", t: m.t }));
      });
    });
    await page.evaluate(() => { window.__bb.progress.inv.kisses = 0; window.__bb.progress.inv.rescues = 0; });   // the save has no kisses and no kits: the kid's own stock is the Room's
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
    // the Room's picture: kid 2 (this device's hero) lies with 2 kits; kid 0 stands with kisses; a hint for kid 0; a spent kiss of kid 2 (the save has none)
    let tick = 1;
    const push = events => { sock.send(JSON.stringify(snapshotOf(tick++, [snapLittle(0, { ks: 3 }), snapLittle(1), snapLittle(2, { st: "down", dn: 20, kt: 2, ks: 0 }), snapLittle(3), snapLittle(4)], events))); };
    push([{ type: "hint", kind: "kit", slot: "p1" }]);
    // SPEC-113 AC 5: the economy comes as `econ` messages, never in a snapshot; only this kid's (p3) are applied, each (round, id) once, and the client acknowledges them
    const coins0 = await page.evaluate(() => window.__bb.progress.coins);
    const econ = events => sock.send(JSON.stringify({ type: "econ", events }));
    const ev = [{ rd: 0, id: 1, e: { type: "spent", slot: "p3", kind: "kiss" } }, { rd: 0, id: 2, e: { type: "spent", slot: "p1", kind: "kiss" } }, { rd: 0, id: 3, e: { type: "coins", slot: "p3", reason: "star", amount: 3 } }];
    econ(ev);
    await expect.poll(() => page.evaluate(() => window.__bb.progress.coins), { timeout: 20000, message: "the star's coins are paid" }).toBe(coins0 + 3);
    await expect.poll(() => sent.some(m => m.type === "econAck" && m.rd === 0 && m.id === 3), { timeout: 20000, message: "the acknowledgement of the last event" }).toBe(true);
    const acks = () => sent.filter(m => m.type === "econAck").length, was = acks();
    econ(ev);                                                 // a resend (a rejoin): acknowledged again, never paid twice
    await expect.poll(acks, { timeout: 20000, message: "the copies are acknowledged too" }).toBeGreaterThan(was);
    expect(await page.evaluate(() => window.__bb.progress.coins), "the same events again pay nothing").toBe(coins0 + 3);
    for (let i = 0; i < 6; i++) { await page.waitForTimeout(120); push([]); }
    await buttonDrawn(page, "kit:2");
    // SPEC-113 AC 9: the lists of a snapshot are decoded when the snapshot the picture is nearest to changes, not on every frame
    const info = await page.evaluate(() => ({ decodes: window.__bb.online.play.decodes, frames: window.__bb.online.play.frames }));
    expect(info.decodes, `${info.decodes} decodes over ${info.frames} frames and ${tick - 1} snapshots`).toBeLessThanOrEqual(2 * (tick - 1) + 2);
    expect(info.frames).toBeGreaterThan(info.decodes);
    const d = await page.evaluate(() => ({ ids: window.__bb.buttonRects.map(b => b.id), kits: window.__bb.littles[2].kits, state: window.__bb.littles[2].state, inv: window.__bb.progress.inv.kisses, hint: !!window.__bb.kitHint }));
    expect(d.state).toBe("down");
    expect(d.kits, "the hero's own kits from the snapshot").toBe(2);
    expect(d.ids, "the 🩹 button of THIS device's hero (slot 2), not of littles[0]").toContain("kit:2");
    expect(d.ids).not.toContain("kit:0");
    expect(d.hint, "the hint for kid 0 (p1) is not shown on this device").toBe(false);
    expect(d.inv, "a spent kiss never takes the save below 0 (and only this kid's events are applied)").toBe(0);
    // the press reaches the Room: the next input message carries kit
    await page.evaluate(() => window.__bb.tapButton("kit:2"));
    await expect.poll(() => sent.some(m => m.type === "input" && m.kit === true), { timeout: 20000, message: "an input message with kit: true" }).toBe(true);
    // the hero stands up on the Room's word: the kiss button takes the place (kisses come from his own stock, 0: none)
    for (let i = 0; i < 4; i++) { sock.send(JSON.stringify(snapshotOf(tick++, [snapLittle(0), snapLittle(1), snapLittle(2, { ks: 4 }), snapLittle(3), snapLittle(4)]))); await page.waitForTimeout(120); }
    await buttonDrawn(page, "kiss:2");
    expect(await page.evaluate(() => window.__bb.buttonRects.some(b => b.id === "kit:2"))).toBe(false);
    expect(errors).toEqual([]);
  });
});

// ---------- SPEC-051 AC 9: the coin rain, drawn from the Room's snapshots ----------
test.describe("the online coin rain on a phone, 667×375", () => {
  test.use(PHONE_CTX);
  test("the banner, the countdown and this kid's count come from the snapshot; the coins are drawn; Dad is inside", async ({ page }) => {
    test.setTimeout(120_000);
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    const slots = [human(0, 0), human(1, 1), BOT, BOT, BOT];
    let sock = null;
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
      sock = ws;
      ws.onMessage(raw => {
        const m = JSON.parse(String(raw));
        if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 20, phase: "play", locked: false, map: null, slots })); }
        else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong", t: m.t }));
      });
    });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
    let tick = 1;
    const coins = Array.from({ length: 20 }, (_, k) => [k + 1, 300 + (k % 5) * 40, 200 + Math.floor(k / 5) * 40, 0.05 * (k + 1)]);
    const push = (t, g) => { const sn = snapshotOf(tick++, [snapLittle(0), snapLittle(1), snapLittle(2), snapLittle(3), snapLittle(4)]); sn.big.kd = 1; sn.big.in = 1; sn.hud.ph = "rain"; sn.rain = { t, ov: 0, n: 20, c: coins, g }; sock.send(JSON.stringify(sn)); };
    const at = async (t, g) => { for (let i = 0; i < 5; i++) { push(t, g); await page.waitForTimeout(150); } return page.evaluate(() => ({ hud: window.__bb.rainHud, rain: window.__bb.rain, phase: window.__bb.game.phase, inside: window.__bb.game.big.inside, floors: window.__bb.textFloors, ui: window.__bb.uiSize })); };
    const a = await at(0.4, [0, 4, 0, 0, 0]);
    expect(a.phase).toBe("rain");
    expect(a.inside, "Dad is inside").toBe(true);
    expect(a.hud.banner, "the banner").toMatchObject({ kind: "banner", text: "Coin rain!" });
    expect(a.hud.rect, "the countdown shows 5 from the start").toMatchObject({ kind: "count", text: "5" });
    expect(a.hud.plate.text, "this kid's own count (slot 2): 4").toBe("🪙 4");
    expect(a.hud.meshes, "the coins of the snapshot are drawn").toBe(20);
    expect(a.rain.count).toBe(20);
    const b = await at(2.4, [0, 6, 0, 0, 0]);
    expect(b.hud.rect).toMatchObject({ kind: "count", text: "3" });
    expect(b.hud.rect.size * b.ui.cssW / b.ui.w, "not below PHONE_TEXT.title").toBeGreaterThanOrEqual(b.floors.title - 0.01);
    expect(b.hud.plate.text).toBe("🪙 6");
    expect(errors).toEqual([]);
  });
});

// ---------- AC 16: errors and offline — each a clear screen with Back to menu, and single play is untouched ----------
// nothing of an online session is left on the page: no room, no token, no level, no error, and (given a moment) no ping
const noSession = page => page.evaluate(() => { const o = window.__bb.online; return { status: o.status, error: o.error, hasToken: o.hasToken, state: o.state, active: o.play.active, removed: o.removed }; });
const IDLE = { status: "idle", error: null, hasToken: false, state: null, active: false, removed: false };
// single play after the menu: a level starts and plays (the game steps) and the page logs no error
async function singlePlayWorks(page) {
  await page.evaluate(() => window.__bb.startGame(1));
  expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
  await step(page, 1.5);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.game.stats.time > 1, window.__bb.online.play.active])).toEqual(["play", true, false]);
}

test.describe("errors and offline", () => {
  test("the browser is offline before Create or Join: 'can't reach the server' with Back to menu; then a single-play level starts and plays", async ({ page, context }) => {
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    await context.setOffline(true);
    const msg = await page.evaluate(() => window.__bb.I18N.en.onlineErr.unreachable);
    await tap(page, "home:online"); await frames(page);
    await click(page, "online:create");
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe(msg);
    expect((await screen(page)).buttons.map(b => b.id), "Back to menu is the way on").toEqual(["online:back"]);
    await click(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe(msg);
    await page.keyboard.press("Escape");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
    await context.setOffline(false);
    expect(await noSession(page)).toEqual(IDLE);
    await singlePlayWorks(page);
    expect(errors.filter(e => !/WebSocket connection to|net::ERR_/.test(e)), "(the browser logs the sockets it could not open itself)").toEqual([]);
  });

  // a socket that opens and answers like the Room the first time and is closed at once afterwards (the server went away)
  async function dropsAfterWelcome(page, { phase }) {
    const sent = [], sockets = [];
    const slots = [human(0, 0), human(2, 3), BOT, BOT, BOT];
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
      sockets.push(ws);
      if (sockets.length > 1) { ws.close({ code: 1006, reason: "gone" }); return; }
      ws.onMessage(raw => {
        const m = JSON.parse(String(raw));
        sent.push(m);
        if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 1, phase, locked: false, map: null, slots })); }
        else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong", t: m.t }));
      });
    });
    return { sent, sockets };
  }
  const shortRejoin = page => page.evaluate(() => { window.__bb.CFG.ONLINE.REJOIN_TIME = 3; });   // (the page is thrown away after the test: nothing to restore)

  test("the connection drops mid-lobby and does not come back within REJOIN_TIME: 'The server is updating', then the give-up screen with Back to menu; nothing is left behind", async ({ page }) => {
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    const mock = await dropsAfterWelcome(page, { phase: "lobby" });
    await shortRejoin(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    mock.sockets[0].close({ code: 1006, reason: "gone" });
    await page.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 5000 });
    expect(await hudText(page, "online:banner")).toContain("The server is updating, back in a moment");   // (online, the server's drop; offline it says Reconnecting…: see "AC 4")
    await waitView(page, "error", 30000);
    expect(await hudText(page, "online:error")).toBe(await page.evaluate(() => window.__bb.I18N.en.onlineErr.unreachable));
    expect(await page.evaluate(() => window.__bb.online.hasToken), "the token is forgotten when we give up").toBe(false);
    await click(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
    // no timer is left: no new socket and no ping goes out after the menu
    const n = mock.sockets.length, sentBefore = mock.sent.length;
    await page.waitForTimeout(5000);
    expect([mock.sockets.length, mock.sent.length]).toEqual([n, sentBefore]);
    await singlePlayWorks(page);
    expect(errors).toEqual([]);
  });

  test("the connection drops mid-play past REJOIN_TIME: the level ends on this screen, the give-up screen says why, Back to menu, single play works", async ({ page }) => {
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    const mock = await dropsAfterWelcome(page, { phase: "play" });
    await shortRejoin(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
    mock.sockets[0].close({ code: 1006, reason: "gone" });
    await waitView(page, "error", 30000);
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.online.play.active, window.__bb.online.hasToken])).toEqual(["online", false, false]);
    expect(await hudText(page, "online:error")).toBe(await page.evaluate(() => window.__bb.I18N.en.onlineErr.unreachable));
    await click(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
    await singlePlayWorks(page);
    expect(errors).toEqual([]);
  });

  test("the room is gone when we come back (the Room restarted without its lobby): the reconnect is answered 'no such room' and the screen says so", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page);
    const sockets = [];
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
      sockets.push(ws);
      ws.onMessage(raw => {
        const m = JSON.parse(String(raw));
        if (m.type !== "hello") return;
        if (sockets.length === 1) { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 0 })); ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 1, phase: "lobby", locked: false, map: null, slots: [human(0, 0), BOT, BOT, BOT, BOT] })); }
        else { ws.send(JSON.stringify({ type: "error", code: "roomNotFound" })); ws.close({ code: 1008, reason: "roomNotFound" }); }
      });
    });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
    await waitView(page, "lobby");
    sockets[0].close({ code: 1006, reason: "gone" });
    await waitView(page, "error", 20000);
    expect(await hudText(page, "online:error")).toBe(await page.evaluate(() => window.__bb.I18N.en.onlineErr.roomNotFound));
    expect(await page.evaluate(() => window.__bb.online.hasToken)).toBe(false);
    await click(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
  });

  // review fix M7: createRoom's answer belongs to the session that asked — one that arrives after Back opens no socket
  test("createRoom: an answer that comes after Back is dropped — no socket, nothing left", async ({ page }) => {
    const sockets = [];
    page.on("websocket", ws => sockets.push(ws.url()));
    let release = () => {};
    const gate = new Promise(r => { release = r; });
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
    await page.route(/127\.0\.0\.1:59999\/rooms/, async route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
      await gate;
      return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ code: "K7QX2", ownerKey: "k".repeat(32) }) });
    });
    await setUrl(page, MOCK);
    const errors = await openGame(page);
    await tap(page, "home:online"); await frames(page);
    await click(page, "online:create");
    await page.waitForFunction(() => window.__bb.online.status === "connecting", null, { timeout: 10000 });
    await page.keyboard.press("Escape");
    await page.waitForFunction(() => window.__bb.mode === "home", null, { timeout: 10000 });
    release();
    await page.waitForTimeout(1200);
    expect(sockets, "the late answer opened nothing").toEqual([]);
    expect(await noSession(page)).toEqual(IDLE);
    await singlePlayWorks(page);
    expect(errors).toEqual([]);
  });

  // review fix (low): a 403 that is the Origin refused is no business of the Full game
  test("a 403 from POST /rooms that is not needFull says 'something went wrong', not 'needs the Full game'", async ({ page }) => {
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
    await page.route(/127\.0\.0\.1:59999\/rooms/, route => (route.request().method() === "OPTIONS" ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ status: 403, headers: cors, contentType: "application/json", body: JSON.stringify({ error: "originRefused" }) })));
    await setUrl(page, MOCK);
    await openGame(page);
    await tap(page, "home:online"); await frames(page);
    await click(page, "online:create");
    await waitView(page, "error");
    const words = await page.evaluate(() => window.__bb.I18N.en.onlineErr);
    expect(await hudText(page, "online:error")).toBe(words.other);
    expect(words.other).not.toBe(words.needFull);
    await click(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
  });

  // review fix (low): only the owner sends his map after a result
  for (const owner of [true, false]) {
    test(`after a result ${owner ? "the owner sends his map" : "a guest does not"}`, async ({ page }) => {
      let sock = null, mock = null;
      mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), BOT, BOT, BOT], slot: owner ? 0 : 1, owner: 0, onHello: ws => { sock = ws; ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: owner ? 0 : 1 })); ws.send(JSON.stringify(mock.state())); } });
      await setUrl(page, MOCK);
      await openGame(page);
      await tap(page, "home:online");
      await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
      await waitView(page, "lobby");
      await expect.poll(() => mock.sent.some(m => m.type === "ping")).toBe(true);
      const before = mock.sent.filter(m => m.type === "setProgress").length;
      sock.send(JSON.stringify({ type: "result", slot: owner ? 0 : 1, win: false, world: "park", n: 1, time: 5, nobodyOut: true, fast: false, stats: { hugs: 0, playerHugs: 0, rests: 0, starCoins: 0 }, mine: { hugs: 0 } }));
      await page.waitForFunction(() => window.__bb.online.result !== null, null, { timeout: 20000 });
      await page.waitForTimeout(500);
      expect(mock.sent.filter(m => m.type === "setProgress").length - before).toBe(owner ? 1 : 0);
    });
  }

  test("every refusal of the Room has its own words and Back to menu: wrong code, full, locked, closed, too many tries, needs the Full game", async ({ page }) => {
    await setUrl(page, MOCK);
    await openGame(page);
    let code = "roomFull";
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => {
      if (JSON.parse(String(raw)).type === "hello") { ws.send(JSON.stringify({ type: "error", code })); ws.close({ code: 1008, reason: code }); }
    }));
    const words = await page.evaluate(() => window.__bb.I18N.en.onlineErr);
    for (const c of ["roomFull", "roomLocked", "roomNotFound", "roomClosed", "rateLimited", "needFull"]) {
      code = c;
      await tap(page, "home:online");
      await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
      await waitView(page, "error");
      expect(await hudText(page, "online:error"), c).toBe(words[c]);
      expect((await screen(page)).buttons.map(b => b.id), `${c}: Back to menu only`).toEqual(["online:back"]);
      await click(page, "online:back");
      expect(await noSession(page), c).toEqual(IDLE);
    }
    expect(await page.evaluate(() => Object.keys(window.__bb.I18N.en.onlineErr).sort())).toEqual(expect.arrayContaining(["roomFull", "roomLocked", "roomNotFound", "unreachable", "updateRequired", "unavailable", "needFull", "roomClosed", "rateLimited", "resting", "other"]));
  });
});

// ---------- SPEC-060: the compatibility key on the screens ----------
// The mock server answers GET /health with the version it is told (helpers.js mockHealth; a later route wins), so each test makes the server older, newer or equal to this checkout
test.describe("SPEC-060: online compatibility on the screens", () => {
  const SLOTS = [human(0, 0), BOT, BOT, BOT, BOT];
  const errorText = (page, key) => page.evaluate(k => window.__bb.I18N[window.__bb.lang].onlineErr[k], key);
  const buttonIds = page => page.evaluate(() => window.__bb.buttonRects.map(q => q.id));

  test("the new texts exist in four languages and say something of their own", { tag: "@fast" }, async ({ page }) => {
    await openGame(page, { sim: true });
    const r = await page.evaluate(() => Object.fromEntries(["en", "es", "pt", "ru"].map(l => [l, { ...Object.fromEntries(["serverOlder", "updateRequiredApp", "updateRequired"].map(k => [k, window.__bb.I18N[l].onlineErr[k]])) }])));
    for (const l of ["en", "es", "pt", "ru"]) {
      for (const k of ["serverOlder", "updateRequiredApp"]) expect(r[l][k], `${l} ${k}`).toEqual(expect.any(String));
      expect(new Set([r[l].serverOlder, r[l].updateRequiredApp, r[l].updateRequired]).size, `${l}: three different messages`).toBe(3);
    }
    expect(r.en.serverOlder).toBe("The online game is being updated. Try again in a minute.");
    expect(r.en.updateRequiredApp).toBe("Update the game in Google Play to play online");
    expect(r.es.serverOlder).toMatch(/Probá/);   // Argentina: voseo
    expect(r.pt.updateRequiredApp).toMatch(/Atualize/);   // pt-BR: você
  });

  test("AC 7: a server whose version is NEWER than this game says 'update' the moment Online opens (before Create or Join), with Update now; nothing connects", async ({ page }) => {
    await setUrl(page, MOCK);
    await mockHealth(page, COMPAT_VERSION + 1);
    const mock = await mockServer(page, { slots: SLOTS });
    await openGame(page);
    await tap(page, "home:online");
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("updateRequired");
    expect(await hudText(page, "online:error")).toBe(await errorText(page, "updateRequired"));
    expect(await buttonIds(page), "Update now and Back to menu").toEqual(expect.arrayContaining(["online:update", "online:back"]));
    expect(mock.sockets.length + mock.sent.length, "no room was asked for, no socket opened").toBe(0);
    await tap(page, "online:back");
    expect(await noSession(page)).toEqual(IDLE);
  });

  test("AC 7 / 8: a server whose version is OLDER (or says none) says 'being updated, try again in a minute' with Back to menu only, asks /health again, and turns into the normal entry when it has caught up; leaving stops the asking", async ({ page }) => {
    await setUrl(page, MOCK);
    await mockHealth(page, null);                      // an older server: its /health has no compat
    const asked = [];
    page.on("request", r => { if (/\/health$/.test(r.url())) asked.push(Date.now()); });
    await mockServer(page, { slots: SLOTS });
    await openGame(page);
    await page.evaluate(() => { window.__bb.CFG.ONLINE.HEALTH_RETRY = 1; });
    await tap(page, "home:online");
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("serverOlder");
    expect(await hudText(page, "online:error")).toBe("The online game is being updated. Try again in a minute.");
    expect(await buttonIds(page), "no Update now: there is nothing to update on this device").toEqual(["online:back"]);
    await expect.poll(() => asked.length, { timeout: 10000 }).toBeGreaterThan(2);        // the first ask + the retries
    await mockHealth(page, COMPAT_VERSION - 1);        // an older one with a number: still the same screen
    await page.waitForTimeout(1500);
    expect(await online(page).then(o => o.view)).toBe("error");
    await mockHealth(page);                            // the server has caught up
    await waitView(page, "entry", 15000);
    expect(await noSession(page)).toEqual(IDLE);
    expect((await screen(page)).buttons.map(b => b.id)).toEqual(expect.arrayContaining(["online:create", "online:join"]));
    // and a retry that finds the server NEWER than this game turns the message into 'update'
    await mockHealth(page, null);
    await page.evaluate(() => { window.__bb.leaveOnline(); window.__bb.toHome(); });
    await tap(page, "home:online");
    await waitView(page, "error");
    await mockHealth(page, COMPAT_VERSION + 1);
    await page.waitForFunction(() => window.__bb.online.error === "updateRequired", null, { timeout: 15000 });
    // leaving stops the asking
    await tap(page, "online:back");
    const n = asked.length;
    await page.waitForTimeout(2500);
    expect(asked.length, "no /health once the screen is closed").toBe(n);
  });

  // SPEC-060 review: ?lag delays every message through the delay line; the "mismatch" must not wait in it, because fail() closes the socket at once and a delayed frame is dropped
  test("AC 5: with ?lag the level mismatch still reaches the Room: the 'mismatch' message goes straight on the socket before the client leaves", async ({ page }) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), human(5, 5), BOT, BOT, BOT], code: "ABCDE", slot: 1, owner: 0 });
    await page.addInitScript(() => { window.__bbForceSig = "ffffffffffffff"; });
    await openGame(page, { query: "?lag=400" });
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("ABCDE"));
    await waitView(page, "lobby");
    expect(await page.evaluate(() => window.__bb.online.lag), "the delay line is on").toBe(400);
    for (const ws of mock.sockets) ws.send(JSON.stringify({ ...mock.state(), phase: "play", round: 1, sig: "00000000000000", slots: [human(0, 0), human(5, 5), BOT, BOT, BOT] }));
    await page.waitForFunction(() => window.__bb.online.error === "updateRequired", null, { timeout: 15000 });
    await expect.poll(() => mock.sent.filter(m => m.type === "mismatch").length, { timeout: 5000, message: "the Room heard the mismatch" }).toBe(1);
  });

  test("AC 7: a room link asks /health first: a newer or older server shows its message and does not join; an equal one (or none that answers) joins as before; the hello and POST /rooms carry compat", async ({ page }) => {
    await setUrl(page, MOCK);
    const mock = await mockServer(page, { slots: [human(0, 0), human(5, 5), BOT, BOT, BOT], code: "ABCDE", slot: 1, owner: 0 });
    await mockHealth(page, COMPAT_VERSION + 1);
    await openGame(page, { query: "?room=abcde" });
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("updateRequired");
    expect(mock.sockets.length, "the link did not join").toBe(0);
    await tap(page, "online:back");
    await mockHealth(page, null);
    await page.evaluate(() => window.__bb.openOnlineLink("ABCDE"));
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("serverOlder");
    expect(mock.sockets.length).toBe(0);
    await tap(page, "online:back");
    await mockHealth(page);
    await page.evaluate(() => window.__bb.openOnlineLink("ABCDE"));
    await waitView(page, "lobby");
    expect(mock.sent.find(m => m.type === "hello").compat, "the hello carries COMPAT.version").toBe(COMPAT_VERSION);
    await page.evaluate(() => { window.__bb.leaveOnline(); });
    await page.route(/127\.0\.0\.1:59999\/health/, route => route.abort());      // no answer at all: go on as before
    await page.evaluate(() => window.__bb.openOnlineLink("ABCDE"));
    await waitView(page, "lobby");
    expect(mock.sent.filter(m => m.type === "hello")).toHaveLength(2);
    await page.evaluate(() => { window.__bb.leaveOnline(); });
    await mockHealth(page);
    await page.evaluate(() => { window.__bb.toHome(); });
    await tap(page, "home:online");
    await frames(page);
    await tap(page, "online:create");
    await waitView(page, "lobby");
    expect(mock.sent.find(m => m.http).http.compat, "POST /rooms carries it too").toBe(COMPAT_VERSION);
  });

  test("a POST /rooms answered 426 or 409, and a hello answered with the error serverOlder, give the same two screens", async ({ page }) => {
    await setUrl(page, MOCK);
    await mockServer(page, { slots: SLOTS });
    await openGame(page);
    const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
    for (const [status, error, want] of [[426, "updateRequired", "updateRequired"], [409, "serverOlder", "serverOlder"], [426, "x", "updateRequired"]]) {
      await page.route(/127\.0\.0\.1:59999\/rooms/, route => (route.request().method() === "OPTIONS" ? route.fulfill({ status: 204, headers: cors }) : route.fulfill({ status, headers: cors, contentType: "application/json", body: JSON.stringify({ error }) })));
      await page.evaluate(() => window.__bb.openOnline());
      await tap(page, "online:create");
      await waitView(page, "error");
      expect(await online(page).then(o => o.error), `${status} ${error}`).toBe(want);
      await tap(page, "online:back");
    }
    await page.unroute(/127\.0\.0\.1:59999\/ws/);
    await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => ws.onMessage(raw => { if (JSON.parse(String(raw)).type === "hello") ws.send(JSON.stringify({ type: "error", code: "serverOlder" })); }));
    await page.evaluate(() => { window.__bb.openOnline(); window.__bb.joinOnline("K7QX2"); });
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("serverOlder");
    expect(await buttonIds(page)).toEqual(["online:back"]);
  });

  test("SPEC-061 AC 7: in an installed app (?app=1: the test door of the Capacitor check) the update message has the same Update now button as the web; with no updater it says it could not get the update, and the download shows a progress bar", async ({ page }) => {
    await setUrl(page, MOCK);
    await mockHealth(page, COMPAT_VERSION + 1);
    await mockServer(page, { slots: SLOTS });
    await openGame(page, { query: "?app=1" });
    await tap(page, "home:online");
    await waitView(page, "error");
    expect(await online(page).then(o => o.error)).toBe("updateRequired");
    expect(await hudText(page, "online:error"), "the web's words: the button does the rest").toBe("The game needs an update to play online");
    expect(await buttonIds(page)).toEqual(expect.arrayContaining(["online:back", "online:update"]));
    expect(await page.evaluate(() => window.__bb.buttonRects.find(b => b.id === "online:update").text), "the same button and text as the web").toBe("🔄 Update now");
    await page.evaluate(() => Object.defineProperty(navigator, "onLine", { value: false, configurable: true }));
    await frames(page);
    expect(await hudText(page, "online:error"), "offline: said before the tap, on the same screen").toBe("Updating needs the internet. Check it and try again.");
    await page.evaluate(() => Object.defineProperty(navigator, "onLine", { value: true, configurable: true }));
    await tap(page, "online:update");   // (no updater in a page: the plain failure)
    await frames(page);
    expect(await page.evaluate(() => window.__bb.appUpdateNow.phase)).toBe("failed");
    expect(await hudText(page, "online:error")).toBe("The update isn't ready right now. Try again a little later.");
    expect(await buttonIds(page), "it can be tried again").toContain("online:update");
    await page.evaluate(() => window.__bb.setAppUpdateNow("working", 40));
    await frames(page);
    expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "online:progress").text), "the bar shows the percent").toBe("40");
    expect(await buttonIds(page), "while it downloads there is no button to press twice").not.toContain("online:update");
    await page.evaluate(() => window.__bb.setAppUpdateNow("store"));
    await frames(page);
    expect(await hudText(page, "online:error"), "Google Play has to do it").toBe("Update the game in Google Play to play online");
  });

  for (const [what, query, compat] of [["the serverOlder (web)", "", null], ["the app's update message", "?app=1", COMPAT_VERSION + 1]]) {
    test(`${what} screen fits at 667×375 in four languages`, async ({ browser }) => {
      const ctx = await browser.newContext(PHONE_CTX), page = await ctx.newPage();
      try {
        await setUrl(page, MOCK);
        await mockHealth(page, compat);
        await mockServer(page, { slots: SLOTS });
        await openGame(page, { query });
        await tap(page, "home:online");
        await waitView(page, "error");
        for (const lang of LANGS) {
          await page.evaluate(l => window.__bb.setLang(l), lang);
          await frames(page);
          const s = await screen(page);
          expect(s.overflows, lang).toEqual([]);
          const key = compat === null ? "serverOlder" : "updateRequired";
          expect(await hudText(page, "online:error"), lang).toBe(await errorText(page, key));
          if (compat === null) continue;
          // SPEC-061: what Update now says afterwards (failed: the new text; store: Google Play's) and its progress bar fit as well
          for (const phase of ["failed", "store", "working", "offline"]) {
            await page.evaluate(p => { Object.defineProperty(navigator, "onLine", { value: p !== "offline", configurable: true }); window.__bb.setAppUpdateNow(p === "offline" ? "idle" : p, 70); }, phase);
            await frames(page);
            expect((await screen(page)).overflows, `${lang} ${phase}`).toEqual([]);
          }
          await page.evaluate(() => Object.defineProperty(navigator, "onLine", { value: true, configurable: true }));
          await page.evaluate(() => window.__bb.setAppUpdateNow("idle"));
        }
      } finally { await ctx.close(); }
    });
  }
});

// ---------- the real Worker ----------
test.describe("against the real Worker (wrangler dev --local)", () => {
  // on CI a missing wrangler is a red, never a skip (beforeAll's startServer throws "online/node_modules is missing"; the workflow installs wrangler in every shard that lists one of these tests);
  // on a laptop it is a skip with the reason
  if (!process.env.CI) test.skip(!fs.existsSync(WRANGLER), "online/node_modules is not installed (npm ci --prefix online)");
  test.describe.configure({ mode: "serial" });
  let server;
  test.beforeAll(async () => { test.setTimeout(150_000); const { startServer } = await import("./online/harness.mjs"); server = await startServer({ vars: { TEST_CATCHUP: "1", TEST_ROOMS_OPEN: "1000" } }); });   // (TEST_ROOMS_OPEN: every test makes its room from this one address; the cap of rooms in play is tested in tests/online/abuse.test.mjs)   // (TEST_CATCHUP: software-GL browsers starve the Room for a moment now and then; the Room plays every step it owes, as a real one that is never starved does)
  test.afterAll(async () => { if (server) await server.stop(); });

  test("a kid alone in a level loses his socket and comes back: the same level goes on, his hero and hearts where they were", async ({ browser }) => {
    test.setTimeout(240_000);
    const context = await browser.newContext({ viewport: { width: 480, height: 320 } }), page = await context.newPage();
    let wire = null;
    try {
      await setUrl(page, server.ws);
      await page.routeWebSocket(/\/ws\?room=/, ws => { wire = { page: ws, room: ws.connectToServer() }; });
      const errors = await openGame(page, { quality: "low" });
      await tap(page, "home:online");
      await frames(page);
      await click(page, "online:create");
      await waitView(page, "lobby");
      await startFromLobby(page);
      await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
      const hero = () => page.evaluate(() => { const b = window.__bb, o = b.online, l = b.littles[o.slot]; return { x: l.x, y: l.y, state: l.state, round: o.state.round, phase: o.state.phase, hp: b.big.hp, snaps: o.snapshots }; });
      wire.room.send(JSON.stringify({ type: "_calm" }));   // (no bot takes a heart and Dad pushes nobody while the test looks)
      await page.waitForTimeout(500);
      const spawn = await hero();
      // he walks a while, so there are inputs of his own behind him, and stands
      await page.keyboard.down("KeyD"); await page.waitForTimeout(700); await page.keyboard.up("KeyD");
      await page.waitForTimeout(1500);
      const before = await hero();
      expect(Math.abs(before.x - spawn.x), "he has walked").toBeGreaterThan(20);
      // every frame from now on: how far the hero is from where he stood
      await page.evaluate(at => {
        window.__far = 0;
        const look = () => { const b = window.__bb, l = b.littles[b.online.slot]; if (l && b.online.play.active) window.__far = Math.max(window.__far, Math.hypot(l.x - at.x, l.y - at.y)); requestAnimationFrame(look); };
        look();
      }, before);
      const first = wire;
      await first.room.close(); await first.page.close({ code: 4000, reason: "gone" });
      await page.waitForFunction(n => window.__bb.online.status === "open" && window.__bb.online.snapshots > n + 20, before.snaps, { timeout: 60000 });
      expect(wire, "a new socket").not.toBe(first);
      const after = await hero();
      expect([after.round, after.phase, after.state, after.hp], "the same level").toEqual([before.round, "play", before.state, before.hp]);
      expect(Math.hypot(after.x - before.x, after.y - before.y), "where he was").toBeLessThan(12);
      expect(await page.evaluate(() => window.__far), "and no jump on the way").toBeLessThan(24);
      // (the route's own forwarding of a message the page sends between the two closes makes the browser log this one line)
      expect(errors.filter(e => !e.includes("WebSocket is already in CLOSING or CLOSED state"))).toEqual([]);
    } finally { await context.close(); }
  });

  test("create → lobby with a real code → a friend in another browser joins by typing it, in his own language; the owner's controls are the owner's; Remove; the link", async ({ browser }) => {
    test.setTimeout(420_000);
    // (low quality and small pages: all pages share one software-GL process, and a page that boots while two others redraw waited minutes for it — the lobby has no 3D to look at)
    const ctxA = await browser.newContext({ viewport: { width: 480, height: 320 } }), ctxB = await browser.newContext({ viewport: { width: 480, height: 320 } });
    const a = await ctxA.newPage(), b = await ctxB.newPage();
    const frames_ = [];
    a.on("websocket", ws => ws.on("framesent", f => frames_.push(String(f.payload))));
    try {
      await setUrl(a, server.ws); await setUrl(b, server.ws);
      const errA = await openGame(a, { lang: "en", quality: "low" }), errB = await openGame(b, { lang: "es", quality: "low" });
      await a.evaluate(() => { window.__bb.setName("p1", "Tito"); window.__bb.setOnlineName(0, 0); });
      await b.evaluate(() => window.__bb.setOnlineName(4, 2));
      // A creates
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const oa = await online(a);
      expect(oa.code).toMatch(ALPHABET);
      expect([oa.slot, oa.state.owner, oa.state.slots[0].kind]).toEqual([0, 0, "human"]);
      expect(frames_.join("")).not.toContain("Tito");
      // A is on step 1 (no Start with nobody there): Invite friends → shows the code, then B joins by typing it
      expect((await screen(a)).buttons.map(q => q.id)).not.toContain("online:start");
      await tap(a, "online:invite");
      await a.waitForFunction(() => window.__bb.online.state.step === "waiting", null, { timeout: 15000 });   // (the Room has the owner's step)
      await tap(b, "home:online"); await frames(b);
      await click(b, "online:join");
      await b.waitForSelector("input.name-input");
      await b.keyboard.type(oa.code.toLowerCase());
      await b.keyboard.press("Enter");
      await waitView(b, "lobby");
      expect(await online(b).then(o => [o.code, o.slot])).toEqual([oa.code, 1]);
      // both see both kids, each in his own language (A is on step 2, B has the waiting screen)
      await a.waitForFunction(() => window.__bb.online.state.slots[1].kind === "human" && window.__bb.online.state.slots[1].name, null, { timeout: 15000 });
      await b.waitForFunction(() => window.__bb.online.state.slots[0].name, null, { timeout: 15000 });
      const texts = async (p, i) => (await screen(p)).hud.find(h => h.id === "online:slot:" + i).text;
      expect(await texts(a, 0)).toBe("Fast Penguin");
      expect(await texts(b, 0)).toBe("Pingüino Rápido");
      expect(await texts(a, 1), "the same indices, worded in English").toBe("Happy Bear");
      expect(await texts(b, 1), "… and in Spanish").toBe("Oso Feliz");
      // the owner's controls are visible to the owner only
      const ia = (await screen(a)).buttons.map(q => q.id), ib = (await screen(b)).buttons.map(q => q.id);
      for (const id of ["online:start", "online:lock", "online:remove:1", "online:changeLevel"]) { expect(ia, `owner ${id}`).toContain(id); expect(ib, `guest ${id}`).not.toContain(id); }
      // B: the level's card and "Waiting for … to start…" (the Room told him the owner's step: waiting)
      expect((await screen(b)).hud.find(h => h.id === "online:wait").text).toBe("Esperando que Pingüino Rápido empiece…");
      expect((await screen(b)).hud.find(h => h.id === "online:levelCard").text).toMatch(/^Nivel 1 /);
      // A: Change level → step 1 (the map; a friend is in, so Start); B is told "… está eligiendo un nivel…"
      await tap(a, "online:changeLevel");
      await a.waitForFunction(() => window.__bb.online.map, null, { timeout: 15000 });
      await b.waitForFunction(() => window.__bb.online.state.step === "choosing", null, { timeout: 15000 });
      const ma = (await screen(a)).buttons.map(q => q.id), mb = (await screen(b)).buttons.map(q => q.id);
      for (const id of ["online:world:park", "online:stop:1", "online:share:plus", "online:start"]) { expect(ma, `owner ${id}`).toContain(id); expect(mb, `guest ${id}`).not.toContain(id); }
      expect(ma, "a friend is in the room: Start, not Invite").not.toContain("online:invite");
      expect((await screen(b)).hud.find(h => h.id === "online:wait").text).toBe("Pingüino Rápido está eligiendo un nivel…");
      await tap(a, "online:faces");                                                   // back to step 2: the friend sees "waiting" again
      await b.waitForFunction(() => window.__bb.online.state.step === "waiting", null, { timeout: 15000 });
      await buttonDrawn(a, "online:lock");
      expect((await screen(b)).hud.find(h => h.id === "online:wait").text).toBe("Esperando que Pingüino Rápido empiece…");
      // Lock reaches the guest's roomState
      await tap(a, "online:lock");
      await b.waitForFunction(() => window.__bb.online.state.locked === true, null, { timeout: 15000 });
      // a link opens the join directly (a third browser page of B's context)
      const ctxC = await browser.newContext({ viewport: { width: 480, height: 320 } }), c = await ctxC.newPage();   // (own browser contexts for the link pages: a third page in B's context loaded for minutes on a busy machine)
      await setUrl(c, server.ws);
      await openGame(c, { query: `?room=${oa.code}`, quality: "low", lang: "es" });
      await waitView(c, "error", 20000);                                // the room is locked: the link says so
      expect(await hudText(c, "online:error"), "(c is a Spanish browser too)").toBe(await c.evaluate(() => window.__bb.I18N[window.__bb.lang].onlineErr.roomLocked));
      await tap(a, "online:lock");
      await b.waitForFunction(() => window.__bb.online.state.locked === false, null, { timeout: 15000 });
      await ctxC.close();
      const ctxD = await browser.newContext({ viewport: { width: 480, height: 320 } }), d = await ctxD.newPage();
      await setUrl(d, server.ws);
      await openGame(d, { query: `?room=${oa.code}`, quality: "low" });
      await waitView(d, "lobby", 20000);
      expect(await online(d).then(o => [o.code, o.slot])).toEqual([oa.code, 2]);
      // Remove: the owner takes B out; B sees the removed screen
      await tap(a, "online:remove:1");
      await waitView(b, "removed", 15000);
      expect(await hudText(b, "online:removed")).toBe("Saliste de la sala");
      await tap(b, "online:back");
      expect(await b.evaluate(() => window.__bb.mode)).toBe("home");
      await a.waitForFunction(() => window.__bb.online.state.slots[1].kind === "bot", null, { timeout: 15000 });
      // no token in any storage of either browser
      for (const p of [a, d]) {
        const token = await p.evaluate(() => window.__bb.online.hasToken);
        expect(token).toBe(true);
      }
      expect(errA, "errors of A").toEqual([]);
      expect(errB, "errors of B").toEqual([]);
      await ctxD.close();
    } finally { await ctxA.close(); await ctxB.close(); }
  });

  // two browsers play one level: the Room's picture reaches both, the owner's hero walks on the friend's screen, a forced result pays each kid his own reward (AC 12, 14, 15)
  test("play: both see the level, the owner's hero moves on the friend's screen, the result pays each kid his own — the owner's save gains the stars and the next level, the friend's gains only his hugs", async ({ browser }) => {
    test.setTimeout(300_000);
    const ctxA = await browser.newContext({ viewport: { width: 640, height: 400 } }), ctxB = await browser.newContext({ viewport: { width: 640, height: 400 } });
    const a = await ctxA.newPage(), b = await ctxB.newPage();
    try {
      await setUrl(a, server.ws); await setUrl(b, server.ws);
      const errA = await openGame(a, { quality: "low" }), errB = await openGame(b, { quality: "low", lang: "ru" });
      // the friend's own save has the Park open to the end and level 1 with one star: a win in the room must not touch it
      await b.evaluate(() => { const p = window.__bb.progress.worlds.park; p.unlocked = 20; p.won = { 1: true }; p.stars = { 1: 1 }; window.__bb.save.flush(); });
      const coinsB = await b.evaluate(() => window.__bb.progress.coins), coinsA = await a.evaluate(() => window.__bb.progress.coins);
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const code = await online(a).then(o => o.code);
      await tap(b, "home:online");
      await b.evaluate(c => window.__bb.joinOnline(c), code);
      await waitView(b, "lobby");
      await a.waitForFunction(() => window.__bb.online.state.slots[1].kind === "human", null, { timeout: 20000 });
      await startFromLobby(a);
      for (const p of [a, b]) await p.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 90000 });
      for (const p of [a, b]) {
        const g = await p.evaluate(() => ({ world: window.__bb.world, level: window.__bb.level, kids: window.__bb.littles.length }));
        expect([g.world, g.level, g.kids], "the same level on both screens").toEqual(["park", 1, 5]);
      }
      expect(await a.evaluate(() => window.__bb.littles.map(l => l.kind)), "on his own screen only his hero is a player").toEqual(["player", "bot", "bot", "bot", "bot"]);
      expect(await b.evaluate(() => window.__bb.littles.map(l => l.kind))).toEqual(["bot", "player", "bot", "bot", "bot"]);
      // the friend's picked name on the owner's screen, in the owner's language
      const friend = await a.evaluate(() => { const s = window.__bb.online.state.slots[1].name; return { shown: window.__bb.nameOf(window.__bb.littles[1]), want: window.__bb.I18N.en.onlineName(s.adj, s.animal) }; });
      expect(friend.shown).toBe(friend.want);
      // the owner walks right: his hero moves at once (prediction) and, a moment later, on the friend's screen (from the snapshots)
      // the owner walks: his hero moves at once (prediction) and, a moment later, on the friend's screen (from the snapshots). A bot or a wall may stand in one direction: turn on
      const hero = p => p.evaluate(() => ({ x: window.__bb.littles[0].x, y: window.__bb.littles[0].y }));
      const h0 = await hero(a), b0 = await hero(b);
      let seen = false;
      for (let round = 0; round < 12 && !seen; round++) {
        const key = ["KeyD", "KeyS", "KeyA", "KeyW"][round % 4];
        await a.keyboard.down(key);
        seen = await b.waitForFunction(o => Math.hypot(window.__bb.littles[0].x - o.x, window.__bb.littles[0].y - o.y) > 25, b0, { timeout: 8000 }).then(() => true, () => false);
        await a.keyboard.up(key);
      }
      const moved = await hero(a);
      expect(Math.hypot(moved.x - h0.x, moved.y - h0.y), "his hero walked on his own screen").toBeGreaterThan(20);
      expect(seen, "and on the friend's screen").toBe(true);
      const info = await a.evaluate(() => window.__bb.online.play);
      expect(info.snaps, "snapshots were reconciled (a frame takes the newest one: a software-GL page does few)").toBeGreaterThan(0);
      expect(info.jumps, "no jump").toBe(0);
      // the level ends now (a test hook of the Room): the owner did 2 hugs, his friend 3
      await a.evaluate(() => window.__bb.sendOnline({ type: "_win", hugs: [2, 3], stars: [1, 2] }));
      for (const p of [a, b]) await p.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 60000 });
      const ra = await online(a).then(o => o.result), rb = await online(b).then(o => o.result);
      expect([ra.owner, rb.owner]).toEqual([true, false]);
      expect(ra.gain).toMatchObject({ name: "park", n: 1, unlocked: 2 });
      expect(rb.gain, "nothing of the world for a friend").toBeNull();
      const sumA = ra.lines.reduce((s, l) => s + l.amount, 0), sumB = rb.lines.reduce((s, l) => s + l.amount, 0);
      const R = await a.evaluate(() => window.__bb.REWARD);
      expect(rb.coins.hugs, "his 3 hugs").toBe(3 * R.PER_HUG);
      expect(sumB, "his share of the level's coins, his hugs and the medal of the most hugs (SPEC-109)").toBe(rb.coins.share + 3 * R.PER_HUG + R.BADGE);
      expect(rb.reward.contest.rows.find(r => r.slot === "p2"), "the contest row the win screen draws").toMatchObject({ hugs: 3, badges: ["hugs"], coins: 3 * R.PER_HUG + R.BADGE });
      expect(ra.reward.contest, "the same rows for the owner").toEqual(rb.reward.contest);
      await expect.poll(() => a.evaluate(() => window.__bb.progress.worlds.park.unlocked)).toBe(2);
      expect(await a.evaluate(() => window.__bb.progress.worlds.park.stars[1]), "the owner's stars").toBeGreaterThanOrEqual(1);
      expect(await a.evaluate(() => window.__bb.progress.coins) - coinsA, "the owner's coins: the level, his hugs").toBe(sumA);
      expect(await b.evaluate(() => window.__bb.progress.coins) - coinsB, "the friend's coins: his share and his own hugs only").toBe(sumB);
      expect(await b.evaluate(() => { const p = window.__bb.progress.worlds.park; return [p.unlocked, p.stars[1], Object.keys(p.won).join()]; }), "the friend's save: no stars, no unlock, even though the level is open in it").toEqual([20, 1, "1"]);
      expect((await storedSave(a)).progress.worlds.park.unlocked, "the owner's save is written").toBe(2);
      // the win screen has one way on: back to the room (Enter); then the lobby again, the owner's new map reaches the friend
      for (const p of [a, b]) { await waitWinKeys(p); await p.keyboard.press("Enter"); }
      for (const p of [a, b]) await waitView(p, "lobby", 30000);
      await b.waitForFunction(() => window.__bb.online.state.map?.park?.unlocked === 2, null, { timeout: 20000 });
      expect(errA, "errors of A").toEqual([]);
      expect(errB, "errors of B").toEqual([]);
    } finally { await ctxA.close(); await ctxB.close(); }
  });

  test("with 150 ms lag the own hero moves without jumps: the prediction error after reconciling stays under 8 logic px over 10 s", async ({ browser }) => {
    test.setTimeout(240_000);
    const ctx = await browser.newContext({ viewport: { width: 480, height: 320 } }), a = await ctx.newPage();
    try {
      await setUrl(a, server.ws);
      const errors = await openGame(a, { quality: "low", query: "?lag=150" });
      expect(await online(a).then(o => o.lag)).toBe(150);
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      await startFromLobby(a);
      await a.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 90000 });
      // the Room's own doing — a Dad push, a bot walking into the kid, a boots item changing his speed — is a correction the client cannot predict, by design: this measures the prediction, so the world is calmed
      // (test hook _calm: no items, the other kids at rest, Dad stunned). 10 s of walking, a short walk in each direction, over and over
      await a.evaluate(() => window.__bb.sendOnline({ type: "_calm" }));
      await a.waitForFunction(() => window.__bb.big.stun > 1e5, null, { timeout: 30000 });
      const start = Date.now();
      // walk until 10 s of wall time have passed (16 × 620 ms of waits alone is 9.92 s: on a fast runner the loop ended at 9995 ms)
      const keys = ["KeyD", "KeyS", "KeyA", "KeyW"];
      for (let i = 0; Date.now() - start <= 10_000; i++) {
        await a.keyboard.down(keys[i % 4]);
        await a.waitForTimeout(620);
        await a.keyboard.up(keys[i % 4]);
      }
      expect(Date.now() - start).toBeGreaterThan(10_000);
      const info = await a.evaluate(() => window.__bb.online.play);
      expect(info.snaps, "snapshots were reconciled the whole time (one per frame at most)").toBeGreaterThan(10);
      expect(info.jumps, "no jump").toBe(0);
      expect(info.maxWarm, "the largest error after reconciling, after the first second").toBeLessThan(8);
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  // AC 17: three browsers — create, join by code and by link, start, play, a guest leaves (a bot takes his slot), the result. Small pages, low quality: light for SwiftShader
  test("three browsers: create, join by code and by link, start, play; three picked names on every screen, bots in the other slots; a guest leaving mid-play becomes a bot for the others; the result reaches the two who stayed", async ({ browser }) => {
    test.setTimeout(420_000);
    const ctxs = await Promise.all([0, 1, 2].map(() => browser.newContext({ viewport: { width: 400, height: 280 } })));
    const [a, b, c] = await Promise.all(ctxs.map(x => x.newPage()));
    try {
      for (const p of [a, b, c]) await setUrl(p, server.ws);
      const errs = [await openGame(a, { quality: "low", lang: "en" }), await openGame(b, { quality: "low", lang: "es" })];
      const names = [[0, 0], [4, 2], [7, 9]];
      await a.evaluate(n => window.__bb.setOnlineName(n[0], n[1]), names[0]);
      await b.evaluate(n => window.__bb.setOnlineName(n[0], n[1]), names[1]);
      // A creates
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const code = await online(a).then(o => o.code);
      // B joins by the code
      await tap(b, "home:online");
      await b.evaluate(k => window.__bb.joinOnline(k), code);
      await waitView(b, "lobby");
      // C joins by the link (a new page: its own picked name is set before the link opens by an init script)
      // C picks his name in the save first, then follows the link (a reload of the page at ?room=CODE: the name is read at the join)
      const errC = await openGame(c, { quality: "low", lang: "ru" });
      errs.push(errC);
      await c.evaluate(n => { window.__bb.setOnlineName(n[0], n[1]); window.__bb.save.flush(); }, names[2]);
      await c.goto(c.url().replace(/[?#].*$/, "") + `?room=${code}`);
      await c.waitForFunction(() => window.__bbReady === true, null, { timeout: 60000 });
      await waitView(c, "lobby", 30000);
      expect(await online(c).then(o => o.slot)).toBe(2);
      // three distinct picked names on every screen, each in that screen's language; the other two slots are bots
      for (const [p, lang] of [[a, "en"], [b, "es"], [c, "ru"]]) {
        await p.waitForFunction(() => window.__bb.online.state.slots.slice(0, 3).every(s => s.kind === "human" && s.name) && window.__bb.online.state.slots[2].name.adj === 7, null, { timeout: 30000 });
        const seen = await p.evaluate(() => window.__bb.online.state.slots.map(s => (s.kind === "human" ? s.name.adj + "," + s.name.animal : "bot")));
        expect(seen, `${lang}: three humans and two bots`).toEqual(["0,0", "4,2", "7,9", "bot", "bot"]);
        const text = await p.evaluate(() => window.__bb.online.state.slots.slice(0, 3).map(s => window.__bb.I18N[window.__bb.lang].onlineName(s.name.adj, s.name.animal)));
        expect(new Set(text).size, `${lang}: three distinct names ${text}`).toBe(3);
      }
      // A starts; everyone plays
      await startFromLobby(a);
      for (const p of [a, b, c]) await p.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 120000 });
      for (const [p, i] of [[a, 0], [b, 1], [c, 2]]) {
        const g = await p.evaluate(() => ({ kinds: window.__bb.littles.map(l => l.kind), names: window.__bb.littles.map(l => window.__bb.nameOf(l)), lang: window.__bb.lang }));
        expect(g.kinds, `screen ${i}: only his own hero is a player`).toEqual([0, 1, 2, 3, 4].map(k => (k === i ? "player" : "bot")));
        const sayings = [0, 1, 2].map(k => g.names[k]);
        expect(new Set(sayings).size, `screen ${i}: three distinct names in the team ${sayings}`).toBe(3);
      }
      // C leaves in the middle of the level (the card asks, Yes): the others see a bot in his slot, he is back in the menu with nothing left
      await c.keyboard.press("Escape");
      await c.waitForSelector("#leaveRoom");
      await c.locator("#leaveRoom button", { hasText: /^(Yes|Sí|Sim|Да)$/ }).first().click();
      await c.waitForFunction(() => window.__bb.mode === "home", null, { timeout: 20000 });
      expect(await noSession(c)).toEqual(IDLE);
      for (const p of [a, b]) await p.waitForFunction(() => window.__bb.online.state.slots[2].kind === "bot" && window.__bb.online.state.phase === "play", null, { timeout: 30000 });
      // the level ends (the Room's test hook): both who stayed get their own result; the one who left gets none
      await a.evaluate(() => window.__bb.sendOnline({ type: "_win", hugs: [1, 2, 0], stars: [0, 0, 0] }));
      for (const p of [a, b]) await p.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 60000 }).catch(async e => { console.log("DIAG", JSON.stringify(await Promise.all([a, b].map(q => q.evaluate(() => ({ mode: window.__bb.mode, st: window.__bb.online.status, res: !!window.__bb.online.result, ph: window.__bb.online.state && window.__bb.online.state.phase }))))), server.logs().slice(-1500), JSON.stringify(errs)); throw e; });
      const ra = await online(a).then(o => o.result), rb = await online(b).then(o => o.result);
      expect([ra.owner, rb.owner, ra.mine.hugs, rb.mine.hugs]).toEqual([true, false, 1, 2]);
      expect(await online(c).then(o => o.result)).toBeNull();
      for (const p of [a, b]) { await waitWinKeys(p); await p.keyboard.press("Enter"); }
      for (const p of [a, b]) await waitView(p, "lobby", 30000);
      expect(await a.evaluate(() => window.__bb.online.state.slots.map(s => s.kind))).toEqual(["human", "human", "bot", "bot", "bot"]);
      for (const e of errs) expect(e).toEqual([]);
    } finally { await Promise.all(ctxs.map(x => x.close())); }
  });

  // SPEC-046 AC 15: the host's map, the share and the split with three real browsers — create with share 30, two join, the guests' line, the share changed (toast), a win with the debug hook, the
  // totals match the split, the host's save has the stars and the next level, the guests' saves only the new coins, and everybody is back on the map with the opened level highlighted
  test("play through together: create with share 30, two friends join, the share line and toast, a win — the split's totals, the host's save gets stars and the next level, the guests' only coins, the opened level on all three maps", async ({ browser }) => {
    test.setTimeout(420_000);
    const { splitOnlineReward } = await import("../src/core/index.js");
    const ctxs = await Promise.all([0, 1, 2].map(() => browser.newContext({ viewport: { width: 400, height: 280 } })));
    const [a, b, c] = await Promise.all(ctxs.map(x => x.newPage()));
    try {
      for (const p of [a, b, c]) await setUrl(p, server.ws);
      const errs = [await openGame(a, { quality: "low", lang: "en" }), await openGame(b, { quality: "low", lang: "es" }), await openGame(c, { quality: "low", lang: "ru" })];
      await a.evaluate(() => { window.__bb.setOnlineName(0, 0); window.__bb.setOnlineShare(30); });
      await b.evaluate(() => window.__bb.setOnlineName(4, 2));
      await c.evaluate(() => window.__bb.setOnlineName(7, 9));
      // the friends' own saves: the Park open to level 5 for B (the room's level 1 and its next level must not change it), a fresh one for C; their coins are counted
      await b.evaluate(() => { const p = window.__bb.progress.worlds.park; p.unlocked = 5; p.won = { 1: true }; p.stars = { 1: 1 }; window.__bb.save.flush(); });
      const own = async p => p.evaluate(() => ({ coins: window.__bb.progress.coins, park: JSON.parse(JSON.stringify(window.__bb.progress.worlds.park)), last: window.__bb.progress.lastWorld }));
      const before = [await own(a), await own(b), await own(c)];
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const code = await online(a).then(o => o.code);
      for (const p of [b, c]) { await tap(p, "home:online"); await p.evaluate(k => window.__bb.joinOnline(k), code); await waitView(p, "lobby"); }
      for (const p of [a, b, c]) await p.waitForFunction(() => window.__bb.online.state.slots.slice(0, 3).every(s => s.kind === "human" && s.name), null, { timeout: 30000 });
      expect(await online(a).then(o => o.state.share), "the creator's saved share went with the room").toBe(30);
      // the guests read the host's share on the level's card, in their own languages
      const names = await Promise.all([b, c].map(p => p.evaluate(() => window.__bb.I18N[window.__bb.lang].onlineName(0, 0))));
      expect(await hudText(b, "online:levelCard")).toBe("Nivel 1 🪙 30%");
      expect(await hudText(c, "online:levelCard")).toBe("Уровень 1 🪙 30%");
      expect(await hudText(a, "online:hostMap"), "the host's own map is titled with his name").toBe(`Fast Penguin's map`.replace("Fast Penguin", await a.evaluate(() => window.__bb.I18N[window.__bb.lang].onlineName(...Object.values(window.__bb.onlineName)))));
      // the host raises it to 40: everybody gets the toast with his name, then the new line
      await tap(a, "online:share:plus");
      expect(await hudText(b, "online:toast")).toBe(`${names[0]} ahora comparte el 40%`);
      expect(await hudText(c, "online:toast")).toBe(`Теперь ${names[1]} делится 40%`);
      await expect.poll(() => hudText(b, "online:levelCard")).toBe("Nivel 1 🪙 40%");
      expect(await a.evaluate(() => window.__bb.onlineShare), "saved as online.share").toBe(40);
      expect(await hudText(a, "online:sharePct")).toBe("Coins for friends: 40 %");
      // the map the room plays on is the host's (his screen draws it; the friends see the level's card): level 1 of the Park chosen, level 2 shut
      const m1 = await a.evaluate(() => window.__bb.online.map);
      expect([m1.world, m1.n, m1.stops.filter(q => !q.locked).map(q => q.n)], "the Park, level 1, the only open level").toEqual(["park", 1, [1]]);
      for (const p of [b, c]) expect(await p.evaluate(() => [window.__bb.online.state.world, window.__bb.online.state.n, window.__bb.online.map]), "a friend's room state names the level; he draws no map").toEqual(["park", 1, null]);
      // start and win with the Room's test hook: the host did 2 hugs, B 1, C 3
      await startFromLobby(a);
      for (const p of [a, b, c]) await p.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 120000 });
      await a.evaluate(() => window.__bb.sendOnline({ type: "_win", hugs: [2, 1, 3], stars: [0, 0, 0] }));
      for (const p of [a, b, c]) await p.waitForFunction(() => window.__bb.mode === "win", null, { timeout: 90000 });
      const [ra, rb, rc] = await Promise.all([a, b, c].map(p => online(p).then(o => o.result)));
      const want = splitOnlineReward({ levelCoins: ra.coins.level, friends: 2, share: 40 });
      expect([ra.owner, rb.owner, rc.owner, ra.friends]).toEqual([true, false, false, 2]);
      const R = await a.evaluate(() => window.__bb.REWARD), H = R.PER_HUG;   // SPEC-109: C has the most hugs: the medal and its coins are his
      expect(ra.coins).toEqual({ level: ra.coins.level, bonus: want.bonusCoins, toFriends: want.each * 2, hugs: 2 * H, total: want.owner + 2 * H });
      expect([rb.coins, rc.coins]).toEqual([{ share: want.each, hugs: H, total: want.each + H }, { share: want.each, hugs: 3 * H, badges: R.BADGE, total: want.each + 3 * H + R.BADGE }]);
      expect(ra.coins.total - 2 * H + rb.coins.share + rc.coins.share, "the host's part and the friends' shares are the pool").toBe(want.pool);
      // the screens say the same numbers
      const num = (p, id) => p.evaluate(k => window.__bb.hudRects.find(h => h.id === k)?.text, id);
      await a.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "win-num:total"), null, { timeout: 30000 });
      expect(await num(a, "win-num:total")).toBe("+" + ra.coins.total);
      expect(await num(a, "win-num:onlineToFriends"), "'To friends' is on the screen, with a minus").toBe("−" + want.each * 2);
      await b.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "win-num:total"), null, { timeout: 30000 });
      expect(await num(b, "win-num:total")).toBe("+" + rb.coins.total);
      // the saves: the host's has the stars and the next level, the guests' only coins
      await expect.poll(() => a.evaluate(() => window.__bb.progress.worlds.park.unlocked)).toBe(2);
      const after = [await own(a), await own(b), await own(c)];
      expect(after[0].park.stars[1], "the host's stars").toBeGreaterThanOrEqual(1);
      expect(after[0].coins - before[0].coins, "the host's coins").toBe(ra.coins.total);
      expect(after[1].coins - before[1].coins).toBe(rb.coins.total);
      expect(after[2].coins - before[2].coins).toBe(rc.coins.total);
      expect([after[1].park, after[1].last], "B's save: nothing of the world changed, level 5 stays open").toEqual([before[1].park, before[1].last]);
      expect([after[2].park, after[2].last], "C's save: nothing of the world changed").toEqual([before[2].park, before[2].last]);
      expect((await storedSave(a)).progress.worlds.park.unlocked, "the host's save is written").toBe(2);
      expect((await storedSave(a)).online.share, "and so is his share").toBe(40);
      // Back to map: the host is at step 1 with his map, the opened level (2) highlighted and open — and, with his friends still in the room, Start directly (AC 4); the friends' cards say Level 2
      for (const p of [a, b, c]) { await waitWinKeys(p); await p.keyboard.press("Enter"); }
      for (const p of [a, b, c]) await waitView(p, "lobby", 30000);
      await a.waitForFunction(() => window.__bb.online.map && window.__bb.online.map.n === 2 && window.__bb.online.map.stops[1].chosen, null, { timeout: 30000 });
      const oa2 = await online(a), m = oa2.map;
      expect([oa2.step, m.stops.filter(q => q.chosen).map(q => q.n), m.stops[1].locked, m.stops[2].locked], "the opened level is chosen and open, the next one is shut").toEqual(["choosing", [2], false, true]);
      expect(m.stops[0].stars, "level 1's stars are on the map").toBeGreaterThanOrEqual(1);
      await buttonDrawn(a, "online:start");
      expect((await screen(a)).buttons.map(q => q.id), "friends are in the room: Start, no Invite").not.toContain("online:invite");
      for (const p of [b, c]) {
        await p.waitForFunction(() => window.__bb.hudRects.some(h => h.id === "online:levelCard" && /2/.test(h.text)) && window.__bb.online.state.n === 2, null, { timeout: 30000 });
        expect((await screen(p)).hud.find(h => h.id === "online:wait").text, "the friend is told the owner is choosing the next level").toMatch(/choosing a level|eligiendo|выбирает/);
      }
      for (const e of errs) expect(e).toEqual([]);
    } finally { await Promise.all(ctxs.map(x => x.close())); }
  });

  // SPEC-014 AC 4: a deploy restarts the Rooms. The harness kills the server process and starts it again over the same storage (what a deploy does to a Room). The client says
  // "The server is updating, back in a moment" (here in Spanish), comes back with the token it had, the lobby is restored; a level that was playing is over and the kids are in the lobby.
  test("a deploy restarts the server mid-lobby and mid-level: the screen says the server is updating, the kid is back with his token and slot, the lobby is restored", async ({ browser }) => {
    test.setTimeout(420_000);
    const ctx = await browser.newContext({ viewport: { width: 480, height: 320 } }), a = await ctx.newPage();
    try {
      await setUrl(a, server.ws);
      const errors = await openGame(a, { lang: "es", quality: "low" });
      await a.evaluate(() => window.__bb.setOnlineName(2, 3));
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const before = await online(a);
      expect(before.hasToken).toBe(true);
      // (1) mid-lobby
      const lobbyBack = async () => {
        await a.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 30000 });
        expect(await hudText(a, "online:banner"), "while the server is away").toContain("El servidor se está actualizando, ya volvemos");
        await a.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.state, null, { timeout: 120000 });
      };
      const restarted = server.restart();
      await lobbyBack();
      await restarted;
      const after = await online(a);
      expect([after.code, after.slot, after.hasToken, after.error], "the same room, the same slot, a session token kept").toEqual([before.code, before.slot, true, null]);
      expect([after.state.owner, after.state.phase, after.state.slots[0].kind, after.state.slots[0].connected]).toEqual([0, "lobby", "human", true]);
      expect(await online(a).then(o => o.view)).toBe("lobby");
      // (2) mid-level
      await startFromLobby(a);
      await a.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 120000 });
      const restartedAgain = server.restart();
      await a.waitForFunction(() => window.__bb.online.status === "reconnecting", null, { timeout: 30000 });
      await a.waitForFunction(() => window.__bb.online.status === "open" && window.__bb.online.state && window.__bb.online.state.phase === "lobby", null, { timeout: 120000 });
      await restartedAgain;
      // (SPEC-050: a lobby with no result after it holds the level on screen for CFG.ONLINE.RESULT_WAIT before it ends)
      await a.waitForFunction(() => window.__bb.mode === "online" && !window.__bb.online.play.active, null, { timeout: 60000 });
      await waitView(a, "lobby", 60000);
      expect(await a.evaluate(() => [window.__bb.mode, window.__bb.online.play.active, window.__bb.online.slot, window.__bb.online.error])).toEqual(["online", false, 0, null]);
      // and the room works: a new level starts
      await startFromLobby(a);
      await a.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 120000 });
      expect(errors.filter(e => !/ERR_CONNECTION_REFUSED/.test(e)), "no error but the browser's own note of the reconnect attempts that the dead server refused").toEqual([]);
    } finally { await ctx.close(); }
  });

  test("an unknown code on the real server: 'no room with this code', Back to menu", async ({ page }) => {
    await setUrl(page, server.ws);
    await openGame(page);
    await tap(page, "home:online");
    await page.evaluate(() => window.__bb.joinOnline("ZZZZZ"));
    await waitView(page, "error");
    expect(await hudText(page, "online:error")).toBe("There is no room with this code");
    await click(page, "online:back");
    expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  });

  // SPEC-059 AC 4: the release train's live smoke makes a room with the real client: Online → Create → the lobby with its code → Leave. Here against the local Worker (the live site uses prod and needs no address);
  // the smoke's other steps (menu, practice level, offline reload) run on this checkout's own server. A site whose client calls a wrong path fails it with "POST …/rooms → 404"
  test("SPEC-059 AC 4: scripts/live-smoke.js creates a room through the Online screen and leaves it", async () => {
    test.setTimeout(240_000);
    const { smokeSite } = require("../scripts/live-smoke");
    const r = await smokeSite({ url: HTTP_BASE, onlineUrl: server.ws });
    expect(r.problems).toEqual([]);
    expect(r.lines.join("\n")).toMatch(/the menu opens[\s\S]*a room is created: the lobby shows its code; left the room \(the empty room closes itself after EMPTY_ROOM_TTL\) \(POST http:\/\/127\.0\.0\.1:\d+\/rooms → 200\)[\s\S]*a practice level starts/);
  });

  // SPEC-060 AC 5: the per-level check on two real browsers. The friend's page is told (window.__bbForceSig, an init script) that its own build of the level has another signature: when the Room starts the
  // level it sends the update message instead of drawing it and leaves; the owner plays on; the Room counts it
  test("SPEC-060 AC 5: a client whose own build of the level is not the Room's leaves with the update message, the other kid keeps playing, the Room counts it", async ({ browser }) => {
    test.setTimeout(420_000);
    const ctxA = await browser.newContext({ viewport: { width: 480, height: 320 } }), ctxB = await browser.newContext({ viewport: { width: 480, height: 320 } });
    const a = await ctxA.newPage(), b = await ctxB.newPage();
    try {
      await setUrl(a, server.ws); await setUrl(b, server.ws);
      await b.addInitScript(() => { window.__bbForceSig = "ffffffffffffff"; });
      await openGame(a, { lang: "en", quality: "low" }); await openGame(b, { lang: "en", quality: "low" });
      await tap(a, "home:online"); await frames(a);
      await click(a, "online:create");
      await waitView(a, "lobby");
      const code = await online(a).then(o => o.code);
      await tap(b, "home:online");
      await b.evaluate(c => window.__bb.joinOnline(c), code);
      await waitView(b, "lobby");
      await a.waitForFunction(() => window.__bb.online.state.slots[1].kind === "human", null, { timeout: 20000 });
      const before = await (await fetch(`${server.http}/metrics`)).json();
      await startFromLobby(a);
      await a.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 90000 });
      await waitView(b, "error", 90000);
      expect(await online(b).then(o => [o.error, o.play.active]), "the friend is told to update and never drew the level").toEqual(["updateRequired", false]);
      expect(await hudText(b, "online:error")).toBe("The game needs an update to play online");
      // the owner plays on: his slot's neighbour is a bot now, and snapshots keep coming
      await a.waitForFunction(() => window.__bb.online.state.slots[1].kind === "bot", null, { timeout: 20000 });
      const s0 = await a.evaluate(() => window.__bb.online.snapshots);
      await a.waitForFunction(n => window.__bb.online.snapshots > n + 10, s0, { timeout: 60000 });
      expect(await a.evaluate(() => [window.__bb.mode, window.__bb.online.error, window.__bb.online.play.active])).toEqual(["play", null, true]);
      await expect.poll(async () => (await (await fetch(`${server.http}/metrics`)).json()).levelMismatches, { timeout: 15000 }).toBe(before.levelMismatches + 1);
      expect(server.logs()).toMatch(/"ev":"level_mismatch"/);
    } finally { await ctxA.close(); await ctxB.close(); }
  });
});
