// Shared helpers for the game tests.
// - openGame(): opens index.html over http (scripts/serve.js, the webServer of playwright.config.js; SPEC-011 AC 8; three.js is
//   vendored since SPEC-025, so nothing comes from the internet), collects page errors, waits until the game says it is ready
//   (window.__bbReady) and seeds the game rng from the test's title (SPEC-011 AC 8d, testSeed()).
// - step(page, seconds): advances the game logic by N seconds at 60 fps, without waiting in real time.
// - openGameHttp(): the same at the site root, for the PWA tests (service worker, manifest).
// The game exposes a debug object window.__bb (mode, littles, big, items, progress, update, startGame, ...).
const path = require("path");
const fs = require("fs");
const { expect, test } = require("@playwright/test");
const { installCiFont, ciFontReady } = require("./ci-font");   // SPEC-033 AC 14

const ROOT = path.resolve(__dirname, "..");
// SPEC-011 AC 8: every test opens the game over http (the webServer of playwright.config.js serves the repo root here);
// scripts outside the Playwright runner (balance.js) start their own makeServer() and pass `base`.
const HTTP_BASE = `http://localhost:${Number(process.env.PORT) || 8123}/`;
// SPEC-028: the game's languages in the globe's order (= __bb.LANGS); fit and coverage loops go over all of them
const LANGS = ["en", "es", "pt", "ru"];

// Init script (runs before every document of the page): clears localStorage once per test and sets the language.
// Every test gets a fresh browser context, so only its first document clears. A reload or a later goto never clears:
// on CI the sessionStorage flag alone was sometimes gone after page.reload(), and saved data vanished
// ("names are saved, cleaned and survive a reload", "star coins are added to the reward"). So the flag is kept in
// localStorage too, and a reload is recognised by its navigation type.
function clearOnce(l) {
  try {
    const nav = performance.getEntriesByType("navigation")[0];
    if (nav && nav.type === "reload") return;
    if (sessionStorage.getItem("bb-test-init") || localStorage.getItem("bb-test-init")) return;
    localStorage.clear(); localStorage.setItem("bebebe-lang", l);
    localStorage.setItem("bb-test-init", "1"); sessionStorage.setItem("bb-test-init", "1");
  } catch (e) { /* ok */ }
}

// SPEC-008 (init script): the level generator and the 3D build must not touch the gameplay rng(). In the tests that
// throws (the game reads window.__bbStrictRng at start); in normal play the game falls back to visual randomness.
function strictRng() { window.__bbStrictRng = true; }
// SPEC-011 AC 8d (init script): the game seeds its rng from window.__bbSeed at start, so its start-up resetWorld is seeded too
function bootSeed(seed) { window.__bbSeed = seed; }

// `query` is appended to the URL (e.g. "?phone=1"). SPEC-023: `sim: true` opens the game in sim mode (adds sim=1 to the
// query, so "?phone=1" + sim → "?phone=1&sim=1"): no 3D, no 2D drawing, no audio, the frame loop does not play — for tests
// that check logic or numbers only; they advance the game with step() / __bb.update / __bb.simRun. Drawing helpers
// (frames(), page.screenshot()) and the per-frame drawn state of __bb (buttonRects, hudRects, …) throw in sim mode.
// SPEC-023: a run at below-normal priority on a busy machine can need longer than 30 s to load the game
const READY_MS = process.env.PW_NICE === "0" ? 30_000 : 60_000;
const withSim = (query, sim) => (sim ? query + (query.includes("?") ? "&" : "?") + "sim=1" : query);
// SPEC-022: the very first launch opens the start comic (mode "scene"); the tests start on the home screen instead — the init
// script sets window.__bbNoIntro, which the game reads at start. `intro: true` = a real first launch (the first-launch test).
function noIntro() { window.__bbNoIntro = true; }
// SPEC-029: the tutorial after the intro on the first launch — skipped the same way (window.__bbNoTutorial); `tutorial: true` = its own tests
function noTutorial() { window.__bbNoTutorial = true; }
// SPEC-042 AC 11: the "New here!" card of a world opens on its level 1 card the first time — tests skip it (window.__bbNoTips) unless they are about it (`tips: true`)
function noTips() { window.__bbNoTips = true; }
// SPEC-040 AC 7: every test draws with the high tier (today's picture) unless it asks for another: on CI (SwiftShader) the start probe would pick low
function pinQuality(q) { window.__bbQuality = q; }
// what a game page skips so a test starts on the home screen: the start comic (`intro`), the first-launch tutorial, the "New here!" cards (`tips`) — each skipped unless the test is about it — and the picture tier pinned
// to `quality` (null: no pin, the saved choice or the start probe decides). openGame, openGameHttp and the app bundle's boot test all start a page this way.
async function firstRunSkips(page, { intro = false, tutorial = false, tips = false, quality = "high" } = {}) {
  if (!intro) await page.addInitScript(noIntro);
  if (!tutorial) await page.addInitScript(noTutorial);
  if (!tips) await page.addInitScript(noTips);
  if (quality) await page.addInitScript(pinQuality, quality);
}

// SPEC-011 AC 8d: every test game is seeded before it starts. The seed is a stable hash (FNV-1a) of the test's file name and
// title path, so a test plays the same game on every run and machine; openGame / openGameHttp / resetGame / reloadGame seed
// with it (openGame / openGameHttp also before the boot: window.__bbSeed), and ./pw prints it when the test fails
// (annotation "seed"). Outside a test (scripts) → null: the script seeds itself.
function titleSeed(file, titles) {
  let h = 0x811c9dc5;
  for (const ch of [path.basename(file), ...titles].join(" › ")) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
function testSeed() {
  let info;
  try { info = test.info(); } catch (e) { return null; }
  const seed = titleSeed(info.file, info.titlePath.slice(1));
  if (!info.annotations.some(a => a.type === "seed")) info.annotations.push({ type: "seed", description: String(seed) });
  return seed;
}
// Seeds the game rng of an open, ready page with the test's seed (no-op outside a test).
async function seedGame(page) {
  const seed = testSeed();
  if (seed != null) await page.evaluate(s => { window.__bb.seedRandom(s); }, seed);
  return seed;
}
// A reload starts the game again with an unseeded rng: reload, wait until it is ready, seed again.
async function reloadGame(page) {
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
  return seedGame(page);
}

// `base` (SPEC-011 AC 8): the site URL with a trailing slash — HTTP_BASE by default; scripts pass their own server's.
async function openGame(page, { lang = "en", clearStorage = true, query = "", sim = false, intro = false, tutorial = false, tips = false, quality = "high", base = HTTP_BASE } = {}) {
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.addInitScript(strictRng);
  await installCiFont(page);   // SPEC-033 AC 14: PW_FONT=ci — the CI runner's font
  if (testSeed() != null) await page.addInitScript(bootSeed, testSeed());
  await firstRunSkips(page, { intro, tutorial, tips, quality });
  if (clearStorage) {
    await page.addInitScript(clearOnce, lang);
  }
  if (sim) guardSim(page);
  await page.goto(base + "index.html" + withSim(query, sim));
  await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
  await ciFontReady(page);
  await seedGame(page);
  return errors;
}

// SPEC-054: the Android app's bridge on a page. Capacitor's WebView puts `Capacitor` on the window before the page's scripts run (src/client/native.js is the one reader:
// isNativePlatform() and Plugins); a test fakes it with init scripts. Each plugin is a page-side function (or [function, arg]) that adds its fake to window.Capacitor.Plugins.
function bridge() { window.Capacitor = window.Capacitor || { isNativePlatform: () => true, Plugins: {} }; }
async function fakeBridge(page, ...plugins) {
  await page.addInitScript(bridge);
  for (const p of plugins) await page.addInitScript(...[].concat(p));
}

// A Preferences plugin like Capacitor's ({ key, value } calls; a write reaches the store inside the call, the answer comes after a delay, as the bridge's do). Its store is kept in sessionStorage so it outlives
// a reload, as the app's SharedPreferences outlive the page; `dead`: it never answers.
function fakePreferences({ dead }) {
  const store = () => JSON.parse(sessionStorage.getItem("prefs") || "{}"), put = o => sessionStorage.setItem("prefs", JSON.stringify(o));
  const later = v => (dead ? new Promise(() => {}) : new Promise(r => setTimeout(() => r(v), window.__prefsDelay ?? 20)));   // a test slows the answers down: the page is gone before any
  window.Capacitor.Plugins.Preferences = {
    get: ({ key }) => later({ value: key in store() ? store()[key] : null }),
    set: ({ key, value }) => { const o = store(); o[key] = value; put(o); return later(); },
    remove: ({ key }) => { const o = store(); delete o[key]; put(o); return later(); },
    keys: () => later({ keys: Object.keys(store()) })
  };
}

// SPEC-008: the game in sim mode — the balance tests and scripts/balance.js open it the same way (SPEC-023: = sim: true)
const openSim = (page, opts = {}) => openGame(page, { ...opts, sim: true });

// SPEC-023 AC 5: a page opened in sim mode draws nothing, so a screenshot of it tests nothing — it throws instead.
// (frames() and the drawn state of __bb check the page itself; see frames() and SIM_DRAWN in src/client/debug.js.)
function guardSim(page) {
  page.screenshot = async () => { throw new Error("sim mode: nothing is drawn — a test that takes a screenshot needs a rendered page (openGame without sim)"); };
}

// Like openGame(), but at the site root (HTTP_BASE + query). SPEC-011 AC 8b: Playwright blocks service workers by default (playwright.config.js); a spec
// that needs the service worker allows it with test.use({ serviceWorkers: "allow" }) (pwa.spec.js does).
// `query` is appended to the URL (e.g. "?standalone=1").
async function openGameHttp(page, { lang = "en", query = "", clearStorage = true, intro = false, tutorial = false, tips = false, quality = "high" } = {}) {
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await page.addInitScript(strictRng);
  await installCiFont(page);   // SPEC-033 AC 14
  if (testSeed() != null) await page.addInitScript(bootSeed, testSeed());
  await firstRunSkips(page, { intro, tutorial, tips, quality });
  if (clearStorage) {
    await page.addInitScript(clearOnce, lang);
  }
  await page.goto(HTTP_BASE + query);
  await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
  await ciFontReady(page);
  await seedGame(page);
  return errors;
}

// SPEC-107: the win screen takes no Space / Enter / Q for LOOK.WIN_KEY_GUARD_MS after it opens: a test that presses a key there waits first
// a screen change that waits for its picture: the map's background answer is held until the returned release(); the hold cannot end before the test acts, however slow the machine
// (a fixed delay could run out before openMap on a slow CI runner). `prepare` runs after the game opened
async function holdMapArt(page, prepare = async () => {}) {
  let release = () => {};
  const gate = new Promise(r => { release = r; });
  await page.route(/\/assets\/map_bg_[a-z]*\.webp$/, async route => { await gate; await route.continue(); });
  await openGame(page);
  await prepare();
  const wait = await page.evaluate(() => window.__bb.CFG.ART_WAIT);
  await page.evaluate(() => { window.__bb.CFG.ART_WAIT = 30; window.__bb.openMap(); });
  await page.waitForFunction(() => window.__bb.artInfo.holding === true, null, { polling: 20, timeout: 15000 });
  return async () => { release(); await page.evaluate(w => { window.__bb.CFG.ART_WAIT = w; }, wait); };
}
// the end screens take no key, tap or pad button for CFG.WIN_KEY_GUARD_MS after they open: wait until they work
const waitWinKeys = page => page.waitForFunction(() => performance.now() - window.__bb.modeAt > window.__bb.CFG.WIN_KEY_GUARD_MS + 50);

// Waits for two animation frames and one draw of the 2D layer, so it has redrawn after a state change.
// SPEC-023 AC 5: in sim mode the frame loop draws nothing (and plays no logic), so waiting for frames there means the
// test checks drawing on a page that does not draw — it throws.
// SPEC-040 AC 1: a sprite that is not resident loads when a screen first draws it (the screen draws its code drawing until then), so
// after the two frames it also waits for the sprites those frames asked for (artInfo.pending) and, if it had to wait, draws two more
// frames with them: what a test sees after frames() is the screen with its pictures, as before.
async function frames(page) {
  await page.evaluate(async () => {
    if (window.__bb && window.__bb.sim().on) throw new Error("sim mode: frames() waits for drawing, but nothing is drawn — this test needs a rendered page (openGame without sim)");
    const raf = () => new Promise(r => requestAnimationFrame(r));
    const drawn = () => (window.__bb ? window.__bb.sim().draws : 0), d0 = drawn();
    await raf(); await raf();
    // SPEC-099: a touch device draws the 2D layer when something changed (a tap, a key, a screen change draw at once) and otherwise at most LOOK.MENU_FPS_TOUCH times a second — wait for one draw
    for (const t0 = performance.now(); window.__bb && drawn() === d0 && !window.__bb.artInfo.holding && performance.now() - t0 < 2000;) await raf();
    let waited = false;
    for (const t0 = performance.now(); window.__bb && (window.__bb.artInfo.pending > 0 || window.__bb.artInfo.holding) && performance.now() - t0 < 20000;) { waited = true; await raf(); }   // SPEC-048: and for a screen change that waits for its pictures (it holds the old canvas ≤ ART_WAIT s)
    if (waited) { await raf(); await raf(); }
  });
}

// SPEC-099: waits until the 2D layer has drawn once more (at most 120 frames): a touch device draws a menu only now and then, so a hook that
// must hold one draw is installed first, then this waits, then the hook is taken off. Returns right after the frame that drew. SPEC-102: it throws when
// nothing was drawn in its bound (a hook that held no draw must not read as "nothing happened"). `after` (a function of the page; `arg` goes to it) runs in the
// same evaluate, right after the draw — the next periodic redraw is a tenth of a second away, so a draw in the frame after `after` is its own — and its result is returned.
async function nextDraw(page, after = null, arg = undefined) {
  return page.evaluate(async ({ src, arg }) => {      // (only `after` is evaluated from its source: a function cannot be sent to the page)
    const raf = () => new Promise(r => requestAnimationFrame(r)), d0 = window.__bb.sim().draws;
    for (let n = 0; window.__bb.sim().draws === d0 && n < 120; n++) await raf();
    if (window.__bb.sim().draws === d0) throw new Error("nextDraw: the 2D layer drew nothing in 120 frames");
    return src ? await (0, eval)(`(${src})`)(arg) : undefined;
  }, { src: after && String(after), arg });
}

async function step(page, seconds) {
  await page.evaluate(sec => { const dt = window.__bb.CFG.STEP; for (let i = 0; i < Math.round(sec / dt); i++) window.__bb.update(dt); }, seconds);
}

// SPEC-018: a cheap expect for checks inside loops. Every Playwright expect() records a test step (with a stack), a few ms
// each; the level-type tests made thousands of them (rooms: 37 s). soft(value, message).toBe(…) etc. only collects the
// failures; soft.done() asserts once with every failure in the message. Same matchers and the same meaning as expect
// (toBe = Object.is, toEqual = deep equality that ignores key order and undefined properties).
function softly() {
  const fails = [];
  const same = (a, b) => {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== "object" || typeof b !== "object" || Array.isArray(a) !== Array.isArray(b)) return false;
    const ka = Object.keys(a).filter(k => a[k] !== undefined), kb = Object.keys(b).filter(k => b[k] !== undefined);
    return ka.length === kb.length && ka.every(k => Object.prototype.hasOwnProperty.call(b, k) && same(a[k], b[k]));
  };
  // like expect().toMatchObject: every key of `want` matches (objects recursively, arrays element by element), extra keys allowed
  const sub = (got, want) => {
    if (!want || typeof want !== "object") return Object.is(got, want);
    if (!got || typeof got !== "object" || Array.isArray(got) !== Array.isArray(want)) return false;
    if (Array.isArray(want) && got.length !== want.length) return false;
    return Object.keys(want).every(k => sub(got[k], want[k]));
  };
  const show = v => { try { return JSON.stringify(v); } catch (e) { return String(v); } };
  const soft = (got, msg = "") => {
    const matchers = neg => {
      const m = (ok, want) => { if (ok === neg) fails.push(`${msg}: got ${show(got)}, want ${neg ? "not " : ""}${want}`); };
      return {
        toBe: v => m(Object.is(got, v), show(v)),
        toEqual: v => m(same(got, v), show(v)),
        toMatchObject: v => m(sub(got, v), `to match ${show(v)}`),
        toBeTruthy: () => m(!!got, "truthy"),
        toBeNull: () => m(got === null, "null"),
        toContain: v => m(got != null && got.includes(v), `to contain ${show(v)}`),
        toBeGreaterThan: v => m(got > v, `> ${v}`),
        toBeGreaterThanOrEqual: v => m(got >= v, `>= ${v}`),
        toBeLessThan: v => m(got < v, `< ${v}`),
        toBeLessThanOrEqual: v => m(got <= v, `<= ${v}`),
        toBeCloseTo: (v, digits = 2) => m(Math.abs(got - v) < Math.pow(10, -digits) / 2, `≈ ${v}`)
      };
    };
    return { ...matchers(false), not: matchers(true) };
  };
  soft.fails = fails;
  soft.done = () => expect(fails, fails.slice(0, 20).join("\n")).toEqual([]);
  return soft;
}

// SPEC-018: one game page shared by the tests of a file (a fresh page costs ~2 s of load per test). At most ONE shared
// rendered page is open: a second open game page keeps rendering 3D in software and makes every other test 3–5× slower, so
// get() with another key closes the old page first, and a spec closes it before any fresh-page test and in afterAll.
// SPEC-023: a page in sim mode draws nothing, so a spec keeps its sim pages in a second sharedPage() next to the rendered one.
// get(browser, key, contextOptions, open) → { page, errors }; open(page) loads the game and returns its error list.
function sharedPage() {
  let cur = null;
  const close = async () => { if (cur) { const c = cur; cur = null; await c.ctx.close(); } };
  const get = async (browser, key, contextOptions, open) => {
    if (cur && cur.key !== key) await close();
    if (!cur) {
      const ctx = await browser.newContext(contextOptions), page = await ctx.newPage();
      cur = { key, ctx, page, errors: await open(page) };
    }
    return cur;
  };
  return { get, close };
}

// SPEC-076: the stickers found (progress.finds) on the page's device, dated a minute ago unless `at` says so — what a pickup, a merge or an import leaves in the save
const giveFinds = (page, ids, at = new Date(Date.now() - 60_000).toISOString()) => page.evaluate(([ids, at]) => { for (const id of ids) window.__bb.progress.finds[id] = at; }, [ids, at]);

// SPEC-025 phase 2: storage as a device had it before bebebe-save existed — every bebebe-save* key removed, the given old keys
// written (an object as JSON, a string as is; null removes the key) — so the next reload migrates them like a first start of the
// new build. The caller reloads (reloadGame).
async function putOldSave(page, keys) {
  await page.evaluate(k => {
    for (const n of Object.keys(localStorage)) if (n.startsWith("bebebe-save")) localStorage.removeItem(n);
    for (const [n, v] of Object.entries(k)) { if (v === null) localStorage.removeItem(n); else localStorage.setItem(n, typeof v === "string" ? v : JSON.stringify(v)); }
  }, keys);
}
// SPEC-025 phase 2: the stored save (bebebe-save, parsed) after the pending writes
const storedSave = page => page.evaluate(() => { window.__bb.save.flush(); return JSON.parse(localStorage.getItem("bebebe-save")); });
// SPEC-071: every localStorage.setItem whose key matches the regexp source `match` is recorded in window.__writes (the written texts, in order) from now on; read them with `page.evaluate(() => window.__writes)`
const spyWrites = (page, match) => page.evaluate(m => {
  window.__writes = [];
  const set = Storage.prototype.setItem, re = new RegExp(m);
  Storage.prototype.setItem = function (k, v) { if (re.test(k)) window.__writes.push(v); return set.call(this, k, v); };
}, match);

// SPEC-066: a parents' code (BB1.<base64url of the JSON>.<checksum>) of a JSON text or an object, with a VALID checksum (the checksum is FNV: anyone can make it) — for #move= and readCode
const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const codeOf = obj => { const json = typeof obj === "string" ? obj : JSON.stringify(obj); return `BB1.${Buffer.from(json, "utf8").toString("base64url")}.${fnv(json)}`; };

// SPEC-018: puts a shared game page back to the state of a freshly opened one: localStorage as openGame leaves it
// (only the language), English, fresh progress and names, no gamepad stubs, an empty level cache, Park 1 on the home screen,
// the gameplay randomness seeded from the test's title (SPEC-011 AC 8d) and the autopilot off (SPEC-008), the skin picker back to the default looks (SPEC-009),
// the menu screens' own state as at start (SPEC-017 resetMenus: shop tab, wardrobe page, where the shop goes back to).
// Tests still restore any CFG value they change (the fixtures check CFG is unchanged after each test). Not reset: held
// gamepad buttons (a gamepad test releases its buttons at the end), mute and the phone camera zoom.
async function resetGame(page) {
  await page.evaluate(seed => {
    const b = window.__bb;
    document.querySelectorAll(".bb-card").forEach(e => e.remove());   // SPEC-033: no card (the Leave dialog…) left over from the test before
    b.resetMenus();                                            // SPEC-029: no tutorial left running (resetWorld below builds a normal level)
    delete navigator.getGamepads; window.__pads = []; b.resetPads();   // gamepad stubs some tests leave behind (SPEC-025: and the pads' players)
    b.setLang("en"); b.clearLevelCache(); b.resetBannerTimer(); b.mode = "home"; b.seedRandom(seed); b.autopilot(false, "careful");   // SPEC-011 AC 8d: seeded; no autopilot, default style
    for (const s of ["p1", "p2", "big", "bot1", "bot2", "bot3", "bot4"]) b.setName(s, "");
    b.world = "park"; b.resetProgress();                      // fresh progress, level 1 (SPEC-025: the reset itself, no arming)
    b.resetOutfits();                                          // SPEC-009: default looks, nothing tried on
    b.world = "park"; b.level = 1; b.resetWorld(1); b.mode = "home"; b.resetMenus();   // SPEC-017: home, the menus' state as at start
    for (let i = 0; i < 60; i++) b.updateMinimapFade(1 / 60);    // phone: the mini-map fully back (no-op on desktop)
    b.seedRandom(seed);                                         // again: the test's first game starts from the seed itself
    try { localStorage.clear(); localStorage.setItem("bebebe-lang", "en"); localStorage.setItem("bb-test-init", "1"); } catch (e) { /* ok */ }
  }, testSeed());
}

// SPEC-011 AC 8c: the game's code as one text — every src/**/*.js file (index.html is only the shell since Phase C) — for the
// tests that scan the source (art names, Math.random, lookbehind, …).
function gameSource() {
  const walk = d => !fs.existsSync(d) ? [] : fs.readdirSync(d, { withFileTypes: true })
    .flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []);
  return walk(path.join(ROOT, "src")).sort().map(f => fs.readFileSync(f, "utf8")).join("\n");
}

// Puts player 1 right behind a calm Big One so the next update() makes a hug.
async function setupHug(page) {
  await page.evaluate(() => {
    const b = window.__bb, big = b.big, l = b.littles[0];
    Object.assign(big, { state: "look", timer: 999, stun: 0, hugCd: 0, noPush: 0, slip: 0, pushCd: 0, x: 500, y: 320, dir: 0 });
    Object.assign(l, { state: "ok", hugCd: 0, hugAnim: 0, invuln: 0, kx: 0, ky: 0, x: 500 - 34, y: 320 });
  });
}

// SPEC-031: the floor (CSS px) of a textSizes kind on the phone; floors = __bb.textFloors (CFG.PHONE_TEXT + story = STORY_TEXT_MIN);
// "drawn" (label/fitText) counts against the hint floor. A kind with no floor throws, so a new kind cannot slip past the checks.
// SPEC-111: the parts of a card (`parts`: rects { id, x, y, w, h }) are inside the screen `ui` and the card `rect`, and none is on another; the problems go into `fails`, each starting with `at`
const overlap = (a, b) => a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01;
function partsFit(parts, rect, ui, at, fails) {
  for (const h of parts) {
    if (h.x < -0.01 || h.y < -0.01 || h.x + h.w > ui.w + 0.01 || h.y + h.h > ui.h + 0.01) fails.push(`${at}: ${h.id} leaves the screen`);
    if (h.x < rect.x - 0.01 || h.x + h.w > rect.x + rect.w + 0.01 || h.y < rect.y - 0.01 || h.y + h.h > rect.y + rect.h + 0.01) fails.push(`${at}: ${h.id} leaves the card`);
  }
  parts.forEach((a, i) => parts.slice(i + 1).forEach(b => { if (overlap(a, b)) fails.push(`${at}: ${a.id} on ${b.id}`); }));
}
function textFloor(floors, cat) {
  const v = cat === "drawn" ? floors.hint : floors[cat];
  if (typeof v !== "number") throw new Error(`no phone text floor for the kind "${cat}" (add it to __bb.textFloors)`);
  return v;
}

// SPEC-060: the online compatibility version of this checkout (src/core/compat.js COMPAT.version) and the mock online server's GET /health: the page asks it when the Online screen opens (and a refused fetch is a
// console error, which a test that checks the page's errors would count), so every mock Room answers it like the Worker, with the version it is told (default: the checkout's)
const COMPAT_VERSION = Number(fs.readFileSync(path.join(ROOT, "src", "core", "compat.js"), "utf8").match(/version:\s*(\d+)/)[1]);
async function mockHealth(page, compat = COMPAT_VERSION, host = /127\.0\.0\.1:59999\/health/) {
  const core = fs.readFileSync(path.join(ROOT, "src", "core", "build.js"), "utf8").match(/CORE_BUILD = "([0-9a-f]{10})"/)[1];
  await page.route(host, route => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, contentType: "application/json", body: JSON.stringify({ ok: true, protocol: 1, core, ...(compat === null ? {} : { compat }), sha: null }) }));
}
// SPEC-068: the client closes a Room that is silent (CFG.ONLINE.LIVE_MS in a level, LIVE_PINGS ping periods in the lobby) and a mock Room sends no snapshots. Every mock-room page lifts both limits the moment
// window.__bb exists (an init script: `__bb` is assigned twice, both go through the setter), so no test depends on a mock's silence — a test about silence opens its page with `live: true` instead
async function liftSilenceLimits(page) {
  await page.addInitScript(() => {
    let bb;
    Object.defineProperty(window, "__bb", { configurable: true, get: () => bb, set: v => { bb = v; v.CFG.ONLINE.LIVE_MS = 1e9; v.CFG.ONLINE.LIVE_PINGS = 1e9; } });
  });
}
// SPEC-051: level `level` (20: a boss) of `world` running with `players` players, Dad one hug from the kind walk on an open spot with the kid right behind him; `replay`: the level was won before
async function startBoss(page, { world = "park", players = 1, replay = false, level = 20 } = {}) {
  await page.evaluate(([world, players, replay, level]) => {
    const b = window.__bb;
    b.progress.worlds[world].won[20] = replay; b.progress.worlds[world].unlocked = 20;
    b.world = world; b.level = level; b.startGame(players);
    // an open spot (free, walkable cells around it, away from both houses) for Dad, the kid right behind him
    const g = b.game, free = (cx, cy) => { const i = cy * 30 + cx; return !g.blocked[i] && !!g.reachable[i]; };
    let spot = null;
    for (const [rx, ry] of [[2, 1], [1, 1], [1, 0]]) for (let cy = 4; cy < 17 && !spot; cy++) for (let cx = 8; cx < 24 && !spot; cx++) {
      const p = { x: (cx + 0.5) * 32, y: (cy + 0.5) * 32 };
      let ok = !b.inSafe(p) && !b.inDanger(p);
      for (let dx = -rx; dx <= 1 && ok; dx++) for (let dy = -ry; dy <= ry && ok; dy++) ok = free(cx + dx, cy + dy);
      if (ok) spot = p;
    }
    Object.assign(b.big, { hp: 1, state: "look", timer: 999, stun: 0, hugCd: 0, noPush: 0, slip: 0, pushCd: 0, x: spot.x, y: spot.y, dir: 0 });
    Object.assign(b.littles[0], { state: "ok", hugCd: 0, hugAnim: 0, invuln: 0, kx: 0, ky: 0, x: spot.x - 34, y: spot.y });
  }, [world, players, replay, level]);
}
// SPEC-066: a JSON text of n nested arrays (a value as deep as the hostile saves make it)
const deep = n => "[".repeat(n) + "]".repeat(n);
// SPEC-068: the stubbed gamepad list navigator.getGamepads() returns (window.__pads); window.__pad(index, pressed buttons, mapping, id) makes one pad
async function stubPads(page) {
  await page.evaluate(() => {
    window.__pad = (index, down = [], mapping = "standard", id = "pad") => ({ index, id, mapping, connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, k) => ({ pressed: down.includes(k), value: down.includes(k) ? 1 : 0 })) });
    window.__pads = [];
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__pads });
  });
}

// SPEC-075: a gamepad button pressed and released on the stubbed pad (stubPads first); the pad's first poll fires no buttons, so a released pad is polled first
async function padPress(page, k) {
  await page.evaluate(() => { window.__pads = [window.__pad(0)]; });
  await frames(page);
  await page.evaluate(b => { window.__pads = [window.__pad(0, [b])]; }, k);
  await frames(page);
  await page.evaluate(() => { window.__pads = [window.__pad(0)]; });
  await frames(page);
}
// SPEC-075: a real system Back (Android, the browser): history.back(), then waits for the popstate to be handled
async function systemBack(page) {
  await page.evaluate(() => { window.__popped = false; window.addEventListener("popstate", () => setTimeout(() => { window.__popped = true; }, 0), { once: true }); history.back(); });
  await page.waitForFunction(() => window.__popped === true);
  await frames(page);
}
// SPEC-075: the parents' gate is open: answer it right (ok) or with a wrong number
// (through a locator: a hidden or disabled answer button fails the test — it waits for it to be pressable)
async function answerGate(page, ok = true) {
  const g = await page.evaluate(() => window.__bb.grownUps.gate), want = g.a * g.b, pick = g.answers.find(v => (v === want) === ok);
  await page.locator("#gate button[data-act=answer]", { hasText: new RegExp(`^${pick}$`) }).click();
}

// SPEC-074 close fix: waits (without touching the page's worker) for another service worker to take the page over. A test that polled the new worker's arrival with a message to the active worker (`version`) or a
// fetch through it (`bytesOf`) kept that worker busy: sw.js calls skipWaiting() at the end of its install, and Chromium did not act on it while the old worker was handling an event, so the new worker stayed
// "installed" and waiting for the whole minute (tests/sw-hardening.spec.js "rollback", 3 of 8 runs under PW_GPU=0, 24 of 24 green without the messages; the close run 46810474978 of the branch lost this and
// pwa.spec.js "after an icon change"). Start it BEFORE the update that brings the worker; `await` it after.
const nextController = page => page.evaluate(() => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error("no worker took the page over in 60 s")), 60_000);
  navigator.serviceWorker.addEventListener("controllerchange", () => { clearTimeout(t); res(); }, { once: true });
}));

// SPEC-109: the events and counts of a contest in the running game (the win screen's rows read the event log, the reward reads the stats): hugs[i] / rescues[i] of Little One i, `last` = the kid whose hug took the last heart
async function playContest(page, spec) {
  await page.evaluate(({ hugs = [], rescues = [], last = null }) => {
    const g = window.__bb.game, push = (type, d) => { g.events.push({ t: 1, type, ...d }); g.eventSeq = (g.eventSeq ?? 0) + 1; }, ls = g.littles, sum = (list, pick) => list.reduce((s, n, i) => s + (pick(ls[i]) ? n : 0), 0);
    hugs.forEach((n, i) => { for (let k = 0; k < n; k++) push("hug", { who: i, kind: ls[i].kind, last: last === i && k === n - 1 }); });
    rescues.forEach((n, i) => { for (let k = 0; k < n; k++) push("rescued", { who: (i + 1) % ls.length, by: ls[i].kind, helper: i }); });
    const player = l => l.kind === "player";
    Object.assign(g.stats, { hugs: sum(hugs, () => true), playerHugs: sum(hugs, player), playerRescues: sum(rescues, player), lastHugs: last !== null && player(ls[last]) ? 1 : 0 });
  }, spec);
}
// SPEC-126: the lesson's steps run out by their time until step n runs
async function stepTo(page, n) {
  await page.evaluate(to => {
    const b = window.__bb;
    for (let i = 0; i < 7 && b.game.tut.step < to; i++) { b.game.tut.t = b.CFG.TUTORIAL.stepMax; b.update(1 / 60); }
  }, n);
}
// the lesson is won the normal way: its steps run out by their time (stepMax), then the player hugs Dad's last heart from behind
async function winLesson(page) {
  await stepTo(page, 7);
  await page.evaluate(() => {
    const b = window.__bb, big = b.big, l = b.littles[0];
    Object.assign(big, { hp: 1, state: "look", timer: 999, stun: 0, hugCd: 0, noPush: 0, slip: 0, pushCd: 0, blush: 0, dir: 0 });
    Object.assign(l, { state: "ok", hugCd: 0, hugAnim: 0, invuln: 0, kx: 0, ky: 0, x: big.x - 34, y: big.y });
  });
  await step(page, 6);
}
module.exports = { stepTo, winLesson, partsFit, playContest, fakePreferences, firstRunSkips, giveFinds, answerGate, padPress, systemBack, nextController, fakeBridge, stubPads, holdMapArt, COMPAT_VERSION, mockHealth, liftSilenceLimits, startBoss, putOldSave, storedSave, spyWrites, fnv, codeOf, deep, gameSource, textFloor, LANGS, openGame, openSim, openGameHttp, frames, waitWinKeys, nextDraw, step, setupHug, softly, sharedPage, resetGame, reloadGame, titleSeed, HTTP_BASE, ROOT };
