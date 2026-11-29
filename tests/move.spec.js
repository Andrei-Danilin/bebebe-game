// SPEC-014 AC 13: moving the kids' saves from the old address (GitHub Pages) to the new site. Saves live in the browser per origin, so the old address ends with a farewell
// page (`npm run site -- --farewell`, scripts/farewell.js) that packs the saves into the URL fragment of the new site (#move=BB1.…) and opens it; the new site validates it with
// the save module's reader, caps it at CFG.MOVE_MAX and either takes it (a device with no progress) or asks behind the grown-ups' gate (a device with progress).
// Two origins = two local ports: the game (the new site) on one, the farewell build (the old address) on the other.
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const fs = require("fs");
const os = require("os");
const path = require("path");
const { openGame, storedSave } = require("./helpers");
const { makeServer, startServer } = require("../scripts/serve");
const { buildSite } = require("../scripts/site");
const { farewellInputs, pageHtml } = require("../scripts/farewell");

const FLAGS = () => { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; };   // as the helpers: no intro, tutorial, tips; the cheap tier
const MOVE_MAX = 65536;
let dirs = [], game, farewell, inputs;
test.beforeAll(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-move-"));
  dirs = [path.join(tmp, "game"), path.join(tmp, "farewell")];
  buildSite({ out: dirs[0] });
  game = await startServer({ root: dirs[0] });
  inputs = { ...(await farewellInputs()), siteUrl: game.base };   // the farewell build opens the LOCAL game, not the real site
  buildSite({ out: dirs[1], farewell: inputs, stamp: "test" });
  farewell = await startServer({ root: dirs[1] });
});
test.afterAll(async () => {
  for (const s of [game, farewell]) if (s) await s.close();
  if (dirs[0]) fs.rmSync(path.dirname(dirs[0]), { recursive: true, force: true });
});

// ---------- helpers ----------
// the parents' code as save.js writes it (FNV-1a over the JSON text, base64url of its UTF-8 bytes), made here independently of the farewell page
const fnv = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, "0"); };
const codeOf = obj => { const json = typeof obj === "string" ? obj : JSON.stringify(obj); return `BB1.${Buffer.from(json, "utf8").toString("base64url")}.${fnv(json)}`; };
// a played game: a default save of the game with stars, coins, wardrobe items, a worn hat, a name and Spanish
const FIRST = { stars: { 1: 3, 2: 3, 3: 2 }, unlocked: 4, coins: 777, hat: "crown", name: "Mila", lang: "es" };
async function playedSave(browser, over = {}) {
  const o = { ...FIRST, ...over }, ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    await openGame(page, { base: game.base, sim: true });
    const s = await storedSave(page);
    s.progress.coins = o.coins;
    Object.assign(s.progress.worlds.park, { stars: o.stars, unlocked: o.unlocked });
    s.progress.owned.hats = [...new Set([...s.progress.owned.hats, o.hat])];
    s.progress.seen.intro = true;
    s.outfits.p1.hat = o.hat; s.names.p1 = o.name; s.lang = o.lang;
    return s;
  } finally { await ctx.close(); }
}
const starsOf = s => Object.values(s.progress.worlds).reduce((a, w) => a + Object.values(w.stars).reduce((x, y) => x + y, 0), 0);
// the old address: its localStorage holds the save (a neutral document of that origin lets the test write it without running the farewell page)
async function plantOld(page, keys) {
  await page.goto(farewell.base + "sw.js");
  await page.evaluate(k => { localStorage.clear(); for (const [n, v] of Object.entries(k)) localStorage.setItem(n, typeof v === "string" ? v : JSON.stringify(v)); }, keys);
}
const bootFlags = page => page.addInitScript(FLAGS);
const ready = page => page.waitForFunction(() => window.__bbReady === true, null, { timeout: 60_000 });
// answers the grown-ups' gate of an open question
async function passGate(page) {
  await page.waitForSelector("#gate button[data-act=answer]");
  const q = await page.evaluate(() => window.__bb.grownUps.gate);
  await page.locator("#gate button[data-act=answer]", { hasText: new RegExp(`^${q.a * q.b}$`) }).click();
}
const moveLabels = page => page.locator("#moveChoice button").allTextContents();

// ---------- the farewell build ----------
test("the farewell build is self-contained: four files and the icons, relative paths, the three texts in four languages, no game module", { tag: "@fast" }, async () => {
  expect(fs.readdirSync(dirs[1]).sort()).toEqual(["icons", "index.html", "manifest.webmanifest", "sw.js", "version.txt"]);
  const html = fs.readFileSync(path.join(dirs[1], "index.html"), "utf8");
  expect(html, "every placeholder is filled").not.toMatch(/\/\*(TEXTS|SITE|MOVE_MAX)\*\//);
  expect(html, "no game module, no import map, no external file").not.toMatch(/type="module"|importmap|<script[^>]+src=|https?:\/\/(?!localhost)/);
  expect(html, "relative paths only (it works at /bebebe-game/ and anywhere)").not.toMatch(/(?:href|src)="\//);
  expect(html).not.toMatch(/(?<![\w./-])\/bebebe-game\//);
  expect(html).toContain(JSON.stringify(game.base));
  expect(html).toContain(`MOVE_MAX = ${MOVE_MAX}`);
  // the texts are those of the game's own table (I18N), exactly the spec's
  expect(inputs.texts).toEqual({
    en: { siteMoved: "The game has moved!", tapContinue: "Tap to continue", reinstallHint: "Open the new link and add the game to your home screen again" },
    es: { siteMoved: "¡El juego se mudó!", tapContinue: "Toca para continuar", reinstallHint: "Abre el nuevo enlace y vuelve a agregar el juego a tu pantalla de inicio" },
    pt: { siteMoved: "O jogo mudou de endereço!", tapContinue: "Toque para continuar", reinstallHint: "Abra o novo link e adicione o jogo de novo à tela inicial" },
    ru: { siteMoved: "Игра переехала!", tapContinue: "Нажми, чтобы продолжить", reinstallHint: "Открой новую ссылку и снова добавь игру на главный экран" }
  });
  expect(JSON.parse(fs.readFileSync(path.join(dirs[1], "manifest.webmanifest"), "utf8")).start_url).toBe("./");
  expect(fs.readFileSync(path.join(dirs[1], "version.txt"), "utf8")).toBe("test\n");
  // the page cannot be built without the new address, nor with a "</script>" in a text
  expect(() => pageHtml({ ...inputs, siteUrl: "" })).not.toThrow();
  expect(() => buildSite({ out: path.join(dirs[1], "..", "x"), farewell: { ...inputs, siteUrl: "" } })).toThrow(/new site's address/);
  expect(pageHtml({ ...inputs, texts: { en: { siteMoved: "</script><b>" } } })).not.toContain("</script><b>");
});

test("the farewell page shows the saved language (four languages), the browser's when nothing is saved; the reinstall hint only in an installed app", async ({ browser }) => {
  const ctx = await browser.newContext({ locale: "pt-BR" }), page = await ctx.newPage();
  try {
    const I = inputs.texts;
    for (const lang of ["en", "es", "pt", "ru"]) {
      await plantOld(page, { "bebebe-save": { version: 1, progress: {}, lang } });
      await page.goto(farewell.base + "index.html");
      await expect(page.locator("#title")).toHaveText(I[lang].siteMoved);
      await expect(page.locator("#go")).toHaveText(I[lang].tapContinue);
      expect(await page.evaluate(() => document.documentElement.lang)).toBe(lang);
      await expect(page.locator("#hint"), "a plain tab: no reinstall hint").toBeHidden();
    }
    await plantOld(page, {});
    await page.goto(farewell.base + "index.html");
    await expect(page.locator("#title"), "nothing saved: the browser's language (pt-BR)").toHaveText(I.pt.siteMoved);
    const old = await ctx.newPage();
    await old.addInitScript(() => { const q = window.matchMedia.bind(window); window.matchMedia = s => (/display-mode: standalone/.test(s) ? { matches: true, media: s, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : q(s)); });
    await old.goto(farewell.base + "index.html");
    await expect(old.locator("#hint"), "an installed app").toHaveText(I.pt.reinstallHint);
  } finally { await ctx.close(); }
});

test("the farewell page works at the old sub-path /bebebe-game/ (relative paths)", async ({ page }) => {
  const sub = await startServer({ root: dirs[1], prefix: "/bebebe-game/" });
  try {
    const failed = [];
    page.on("response", r => { if (r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
    await page.goto(sub.base + "index.html");
    await expect(page.locator("#title")).toHaveText(inputs.texts.en.siteMoved);
    expect(await page.evaluate(() => document.querySelector("img").naturalWidth), "the icon loads under the sub-path").toBeGreaterThan(0);
    expect(failed).toEqual([]);
  } finally { await sub.close(); }
});

// ---------- the move, end to end over two origins (AC 13 Tests) ----------
test("two origins: a save with stars, coins, wardrobe items, a name and the language moves to a device with no progress; the old address keeps its copy; the fragment is gone", async ({ browser }) => {
  const save = await playedSave(browser), ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    await bootFlags(page);
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    await plantOld(page, { "bebebe-save": save });
    await page.goto(farewell.base + "index.html");
    await expect(page.locator("#title")).toHaveText(inputs.texts.es.siteMoved);
    await page.locator("#go").click();
    await page.waitForURL(u => u.origin === new URL(game.base).origin && u.pathname.endsWith("/"), { timeout: 30_000 });   // the new site, with the fragment …
    await ready(page);
    await page.waitForFunction(() => window.__bb.save.info.loaded === true);
    const r = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, lang: b.lang, coins: b.progress.coins, park: { ...b.progress.worlds.park }, hats: [...b.progress.owned.hats], url: location.href, hash: location.hash }; });
    expect(r.hash, "… and then without it").toBe("");
    expect(r.url).toBe(game.base);
    expect([r.coins, r.park.unlocked, r.park.stars, r.lang]).toEqual([777, 4, FIRST.stars, "es"]);
    expect(r.hats).toEqual(expect.arrayContaining(["crown"]));
    const stored = await storedSave(page);
    expect([stored.progress.coins, starsOf(stored), stored.lang, stored.names.p1, stored.outfits.p1.hat]).toEqual([777, 8, "es", "Mila", "crown"]);
    expect(stored.progress.owned.hats).toContain("crown");
    expect(await page.evaluate(() => window.__bb.save.info.copies.import), "the save before the import is kept (an undo)").toBeTruthy();
    expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
    expect(await page.locator("#gate, #moveChoice").count(), "a device with no progress is not asked").toBe(0);
    expect(errors).toEqual([]);
    // the old address still has its save (the farewell page never writes or deletes it)
    await page.goto(farewell.base + "sw.js");
    expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save")).progress.coins)).toBe(777);
  } finally { await ctx.close(); }
});

test("an old device with only the first build's keys moves too (progress, names, language)", async ({ browser }) => {
  const save = await playedSave(browser), ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    await bootFlags(page);
    await plantOld(page, { "bebebe-progress": save.progress, "bebebe-names": { p1: "Old", p2: "", big: "", bots: ["", "", "", ""] }, "bebebe-lang": "ru" });
    await page.goto(farewell.base + "index.html");
    await page.locator("#go").click();
    await page.waitForURL(u => u.origin === new URL(game.base).origin);
    await ready(page);
    const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, lang: window.__bb.lang, stars: window.__bb.progress.worlds.park.stars }));
    expect([r.coins, r.lang, r.stars]).toEqual([777, "ru", FIRST.stars]);
    expect((await storedSave(page)).names.p1).toBe("Old");
  } finally { await ctx.close(); }
});

test("nothing saved on the old address: the new site opens without a fragment and plays as a new device", async ({ browser }) => {
  const ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    await bootFlags(page);
    await plantOld(page, {});
    await page.goto(farewell.base + "index.html");
    await page.locator("#go").click();
    await page.waitForURL(u => u.origin === new URL(game.base).origin);
    expect(page.url()).toBe(game.base);
    await ready(page);
    expect(await page.evaluate(() => window.__bb.progress.coins)).toBe(0);
  } finally { await ctx.close(); }
});

// ---------- a device that has progress of its own: the choice ----------
// a fresh device of the new site with progress of its own (coins 50, one star), then a load with the fragment (a real load: first the neutral document)
async function ownDevice(browser, code, { lang = "en", viewport = undefined } = {}) {
  const ctx = await browser.newContext({ viewport }), page = await ctx.newPage();
  await bootFlags(page);
  const errors = [];
  page.on("pageerror", e => errors.push(String(e)));
  await openGame(page, { base: game.base, sim: !viewport, lang });
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 50; b.progress.worlds.park.stars[1] = 1; b.save.queue(); b.save.flush(); });
  await page.goto(game.base + "sw.js");
  await page.goto(game.base + "index.html#move=" + code);
  await ready(page);
  return { ctx, page, errors };
}
const farewellCode = async (browser, save) => {
  const ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    await plantOld(page, { "bebebe-save": save });
    await page.goto(farewell.base + "index.html");
    return await page.evaluate(() => window.__farewell.pack(window.__farewell.collect()));
  } finally { await ctx.close(); }
};

test("a device with progress: the grown-ups' gate, then 'Which progress do we keep?' with each one's stars and coins; Use the moved one replaces it (and keeps an undo)", async ({ browser }) => {
  const code = await farewellCode(browser, await playedSave(browser));
  const { ctx, page, errors } = await ownDevice(browser, code);
  try {
    await page.waitForSelector("#gate");
    expect(await page.evaluate(() => location.hash), "the fragment is removed at once").toBe("");
    expect(await page.evaluate(() => window.__bb.progress.coins), "nothing changed behind the gate").toBe(50);
    await passGate(page);
    await page.waitForSelector("#moveChoice");
    await expect(page.locator("#moveChoice > div > div").first(), "the title, in this device's language (English: nothing was imported yet)").toHaveText("Which progress do we keep?");
    const labels = await moveLabels(page);
    expect(labels).toEqual([expect.stringMatching(/Keep this one\s*⭐ 1 · 🪙 50/), expect.stringMatching(/Use the moved one\s*⭐ 8 · 🪙 777/)]);
    await page.locator("#moveChoice [data-act=useMoved]").click();
    await expect(page.locator("#moveChoice")).toHaveCount(0);
    const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, lang: window.__bb.lang, hats: [...window.__bb.progress.owned.hats] }));
    expect([r.coins, r.lang]).toEqual([777, "es"]);
    expect(r.hats).toContain("crown");
    expect((await storedSave(page)).progress.coins).toBe(777);
    // the save before is the before-import copy: Restore a copy → import brings it back
    const kept = await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-import")));
    expect([kept.save.progress.coins, starsOf(kept.save)], "the copy holds this device's own progress").toEqual([50, 1]);
    expect(errors).toEqual([]);
  } finally { await ctx.close(); }
});

test("Keep this one changes nothing, and it is not asked again; closing the gate keeps this device's progress too", async ({ browser }) => {
  const code = await farewellCode(browser, await playedSave(browser));
  const keep = await ownDevice(browser, code);
  try {
    await keep.page.waitForSelector("#gate");
    await passGate(keep.page);
    await keep.page.waitForSelector("#moveChoice");
    await keep.page.locator("#moveChoice [data-act=keepThis]").click();
    await expect(keep.page.locator("#moveChoice")).toHaveCount(0);
    const stored = await storedSave(keep.page);
    expect([stored.progress.coins, starsOf(stored), stored.lang]).toEqual([50, 1, "en"]);
    expect(stored.progress.owned.hats).not.toContain("crown");
    expect(await keep.page.evaluate(() => window.__bb.save.info.copies.import), "no import, no copy").toBeFalsy();
    await keep.page.reload();
    await ready(keep.page);
    await keep.page.waitForTimeout(500);
    expect(await keep.page.locator("#gate, #moveChoice").count(), "the fragment is gone: nothing is asked again").toBe(0);
  } finally { await keep.ctx.close(); }
  const close = await ownDevice(browser, code);
  try {
    await close.page.waitForSelector("#gate");
    await close.page.locator("#gate button[data-act=close]").click();
    await expect(close.page.locator("#gate")).toHaveCount(0);
    await close.page.waitForTimeout(500);
    expect(await close.page.locator("#moveChoice").count()).toBe(0);
    expect((await storedSave(close.page)).progress.coins).toBe(50);
  } finally { await close.ctx.close(); }
});

// the card fits the smallest checked phone (640×360, SPEC-049) in every language, with the labels of the CI font's width margin (×1.3 is the project's text margin)
for (const lang of ["en", "es", "pt", "ru"]) test(`the choice card fits a 640×360 phone in ${lang}`, async ({ browser }) => {
  const code = await farewellCode(browser, await playedSave(browser, { coins: 123456 }));   // the longest numbers
  const own = await ownDevice(browser, code, { lang, viewport: { width: 640, height: 360 } });
  try {
    await own.page.waitForSelector("#gate");
    await passGate(own.page);
    await own.page.waitForSelector("#moveChoice");
    const fit = await own.page.evaluate(() => {
      const w = document.getElementById("wrap").getBoundingClientRect(), box = document.querySelector("#moveChoice > div"), r = box.getBoundingClientRect();
      const bs = [...document.querySelectorAll("#moveChoice button")].map(b => { const q = b.getBoundingClientRect(); return { left: q.left - r.left, right: r.right - q.right, w: q.width, h: q.height, over: b.scrollWidth > b.clientWidth + 1 }; });
      return { inside: r.left >= w.left - 1 && r.right <= w.right + 1 && r.top >= w.top - 1 && r.bottom <= w.bottom + 1, scrolls: box.scrollHeight > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1, bs };
    });
    expect(fit.inside, "the card is inside the screen").toBe(true);
    expect(fit.scrolls, "the card does not scroll").toBe(false);
    for (const b of fit.bs) { expect(b.left, "a button inside the card").toBeGreaterThanOrEqual(0); expect(b.right).toBeGreaterThanOrEqual(0); expect(b.over, "no clipped text").toBe(false); expect(b.h, "a button big enough to tap").toBeGreaterThanOrEqual(44); }
  } finally { await own.ctx.close(); }
});

// ---------- a broken or oversized fragment is ignored ----------
test("readFragment: only #move= counts; a wrong prefix, checksum, base64, root or version, and anything over the cap, are refused (no throw)", { tag: "@fast" }, async ({ page }) => {
  await openGame(page, { base: game.base, sim: true });
  const good = { version: 1, progress: { coins: 5 } };
  const huge = { version: 1, progress: {}, junk: "x".repeat(MOVE_MAX) };
  const atCap = JSON.stringify({ version: 1, progress: {}, junk: "" });
  const exact = { version: 1, progress: {}, junk: "y".repeat(MOVE_MAX - atCap.length) };   // exactly MOVE_MAX bytes of JSON
  expect(JSON.stringify(exact).length).toBe(MOVE_MAX);
  const over = { version: 1, progress: {}, junk: "y".repeat(MOVE_MAX - atCap.length + 3) };
  const cases = {
    good: "#move=" + codeOf(good), noHash: "", other: "#room=ABCDE", empty: "#move=", garbage: "#move=BB1.!!!.zz", prefix: "#move=" + codeOf(good).replace("BB1", "BB2"),
    checksum: "#move=" + codeOf(good).replace(/\.[0-9a-f]{8}$/, ".00000000"), notBase64: "#move=BB1.%%%.00000000", notJson: "#move=" + codeOf("not json"), notSave: "#move=" + codeOf({ version: 1 }), arrayRoot: "#move=" + codeOf([1]),
    newer: "#move=" + codeOf({ version: 2, progress: {} }), huge: "#move=" + codeOf(huge), exact: "#move=" + codeOf(exact), over: "#move=" + codeOf(over), enormous: "#move=BB1." + "A".repeat(500_000) + ".00000000"
  };
  const r = await page.evaluate(async c => {
    const { readFragment } = await import("./src/client/move.js"), out = {};
    for (const [k, h] of Object.entries(c)) { try { const x = readFragment(h); out[k] = [x.found, x.ok]; } catch (e) { out[k] = "threw " + e.message; } }
    return out;
  }, cases);
  expect(r).toEqual({
    good: [true, true], noHash: [false, false], other: [false, false], empty: [true, false], garbage: [true, false], prefix: [true, false], checksum: [true, false], notBase64: [true, false], notJson: [true, false],
    notSave: [true, false], arrayRoot: [true, false], newer: [true, false], huge: [true, false], exact: [true, true], over: [true, false], enormous: [true, false]
  });
});

test("a broken or oversized fragment: no crash, no data change, no question — on a fresh device and on one with progress", async ({ browser }) => {
  const huge = codeOf({ version: 1, progress: { coins: 9999 }, junk: "x".repeat(MOVE_MAX + 10) });
  for (const code of ["BB1.garbage.00000000", codeOf({ version: 1, progress: { coins: 9999 } }).replace(/\.[0-9a-f]{8}$/, ".00000000"), huge]) {
    const fresh = await browser.newContext(), page = await fresh.newPage(), errors = [];
    page.on("pageerror", x => errors.push(String(x)));
    try {
      await openGame(page, { base: game.base, sim: true, query: "#move=" + code });
      expect(await page.evaluate(() => [window.__bb.progress.coins, location.hash])).toEqual([0, ""]);
      expect((await storedSave(page)).progress.coins).toBe(0);
      expect(await page.evaluate(() => window.__bb.save.info.copies.import), "no import happened").toBeFalsy();
      expect(errors).toEqual([]);
    } finally { await fresh.close(); }
    const own = await ownDevice(browser, code);
    try {
      await own.page.waitForTimeout(800);
      expect(await own.page.locator("#gate, #moveChoice").count(), "nothing to choose").toBe(0);
      expect(await own.page.evaluate(() => [window.__bb.progress.coins, location.hash])).toEqual([50, ""]);
      expect((await storedSave(own.page)).progress.coins).toBe(50);
      expect(own.errors).toEqual([]);
    } finally { await own.ctx.close(); }
  }
});

test("the farewell page drops a device's own records and never sends a save over the cap; a save that is only too big with extras still moves", async ({ browser }) => {
  const save = await playedSave(browser), ctx = await browser.newContext(), page = await ctx.newPage();
  try {
    const big = { ...save, junk: "z".repeat(MOVE_MAX), quality: "low", entitlement: { value: "full", source: "test", at: 1 } };   // over the cap only because of an extra field
    await plantOld(page, { "bebebe-save": big });
    await page.goto(farewell.base + "index.html");
    const code = await page.evaluate(() => window.__farewell.pack(window.__farewell.collect()));
    expect(code).toMatch(/^BB1\./);
    const json = Buffer.from(code.split(".")[1], "base64url").toString("utf8");
    expect(code.split(".")[2], "the checksum is the game's").toBe(fnv(json));
    expect(Object.keys(JSON.parse(json)).sort(), "only what a move carries").toEqual(["lang", "names", "outfits", "progress", "version"]);
    expect(Object.keys(save).filter(k => !["lang", "names", "outfits", "progress", "version", "settings", "online"].includes(k)), "the device's own records were in the save").toEqual(expect.arrayContaining(["migrated"]));
    await plantOld(page, { "bebebe-save": { ...save, progress: { ...save.progress, junk: "z".repeat(MOVE_MAX) } } });
    await page.goto(farewell.base + "index.html");
    expect(await page.evaluate(() => window.__farewell.pack(window.__farewell.collect())), "too big even slim: nothing is sent").toBeNull();
  } finally { await ctx.close(); }
});

// ---------- the farewell worker replaces the old game's ----------
test.describe("the farewell worker", () => {
  test.use({ serviceWorkers: "allow" });
  test("an old game's service worker is replaced: its caches are deleted and it unregisters; the open page shows the farewell", async ({ browser }) => {
    const listen = (srv, port = 0) => new Promise((resolve, reject) => { srv.once("error", reject); srv.listen(port, () => resolve(srv.address().port)); });
    const old = makeServer({ root: dirs[0] });
    const port = await listen(old);
    const ctx = await browser.newContext(), page = await ctx.newPage();
    let next = null;
    try {
      await bootFlags(page);
      await page.goto(`http://localhost:${port}/index.html`);
      await ready(page);
      // the old game registered its worker and filled its caches
      await page.waitForFunction(async () => { const r = await navigator.serviceWorker.getRegistration(); return !!(r && r.active) && (await caches.keys()).length > 0; }, null, { timeout: 60_000 });
      const before = await page.evaluate(async () => ({ caches: (await caches.keys()).length, scope: (await navigator.serviceWorker.getRegistration()).scope }));
      expect(before.caches).toBeGreaterThan(0);
      // the address now serves the farewell build (same origin: the same port)
      old.closeAllConnections(); await new Promise(r => old.close(r));
      next = makeServer({ root: dirs[1] });
      await listen(next, port);
      await page.goto(`http://localhost:${port}/index.html`);   // a navigation: the browser fetches sw.js, finds the farewell one, installs and activates it
      // the browser checks sw.js on a navigation and at least every 24 h; a headless test does not wait for its schedule, so the check is asked for until it has run (the same fetch and install)
      // the farewell worker installs and activates at once, clears the old game's caches, unregisters and reloads the open page (a page that is being reloaded
      // makes an evaluate throw: that poll counts as "not yet")
      await expect.poll(() => page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update().catch(() => {}); return !!(await navigator.serviceWorker.getRegistration()); }).catch(() => "navigating"),
        { timeout: 60_000, message: "the old game's worker was replaced and unregistered" }).toBe(false);
      await expect(page.locator("#title"), "the open page shows the farewell").toHaveText(inputs.texts.en.siteMoved, { timeout: 30_000 });
      expect(await page.evaluate(async () => (await caches.keys()).length), "the old game's caches are gone").toBe(0);
      expect(await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())), "and nothing is registered").toBe(false);
      let last = null;
      try {
        await expect.poll(async () => (last = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); if (r) await r.update().catch(() => {}); return { reg: !!(await navigator.serviceWorker.getRegistration()), caches: (await caches.keys()).length }; })), { timeout: 40_000, message: "caches cleared and unregistered" }).toEqual({ reg: false, caches: 0 });
      } catch (e) { console.log("DEBUGSW", JSON.stringify({ last, url: page.url(), body: await page.evaluate(() => document.body.innerText.slice(0, 80)).catch(String) })); throw e; }
      await expect(page.locator("#title")).toHaveText(inputs.texts.en.siteMoved);
    } finally {
      await ctx.close();
      if (next) { next.closeAllConnections(); await new Promise(r => next.close(r)); } else { old.closeAllConnections(); old.close(); }
    }
  });
});
