// SPEC-017: the menus — the minimal home screen, the level map and the level card, the story (and "How to play"),
// the shop with the Wardrobe tab, the end-screen flows; desktop and phone 667×375 (fonts ×1 and ×1.15).
const base = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { expect } = base;
const { textFloor, LANGS, openGame, frames, waitWinKeys, sharedPage, resetGame, ROOT, gameSource } = require("./helpers");
const fs = require("fs");
const path = require("path");

// SPEC-018: one game page per screen setup (desktop 960×640, phone 667×375); resetGame() before each test,
// page errors and a changed CFG fail the test. At most one shared page is open (sharedPage closes the other one).
const shared = sharedPage();
const fixture = (key, ctx, query = "") => async ({ browser }, use) => {
  // the art is loaded before the first test (the home layout differs with and without the menu background picture: SPEC-025
  // phase 2 made the start await the save module, which was enough to lose that race on a fresh page)
  const s = await shared.get(browser, key, ctx, async p => { const e = await openGame(p, { query }); await p.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 60_000 }); return e; });
  await resetGame(s.page);
  const cfg = await s.page.evaluate(() => JSON.stringify(window.__bb.CFG));
  await use(s.page);
  expect(s.errors.splice(0)).toEqual([]);
  expect(await s.page.evaluate(() => JSON.stringify(window.__bb.CFG)), "the test restores every CFG value it changed").toBe(cfg);
};
const test = base.test.extend({
  page: fixture("desktop", { viewport: { width: 960, height: 640 } }),
  phonePage: fixture("phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1"),
  phone640: fixture("phone640", { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }, "?phone=1"),   // SPEC-041
  desk1280: fixture("desk1280", { viewport: { width: 1280, height: 720 } })
});
test.afterAll(async () => { await shared.close(); });

const overlaps = (a, b, pad = 0) => a.x < b.x + b.w + pad - 0.01 && a.x + a.w + pad > b.x + 0.01 && a.y < b.y + b.h + pad - 0.01 && a.y + a.h + pad > b.y + 0.01;
const HOME_BUTTONS = ["home:lang", "home:music", "home:online", "home:play", "home:settings", "home:shop", "home:sound", "home:story"];
const all20 = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true]));

// a real click on a button registered this frame (by id), desktop or phone
async function click(page, id) {
  await frames(page);
  const at = await page.evaluate(k => {
    const b = window.__bb, q = b.buttonRects.find(r => r.id === k), c = document.getElementById("game").getBoundingClientRect(), s = c.width / b.uiSize.w;
    return q && { x: c.left + (q.x + q.w / 2) * s, y: c.top + (q.y + q.h / 2) * s };
  }, id);
  expect(at, `button ${id}`).toBeTruthy();
  await page.mouse.click(at.x, at.y);
  await frames(page);
}
const screen = page => page.evaluate(() => { const b = window.__bb; return { mode: b.mode, ids: b.buttonRects.map(q => q.id), texts: b.buttonRects.map(q => q.text), hud: b.hudRects, names: b.buttonNames }; });

// what is wrong with a phone screen: buttons ≥ 44×44 CSS px, ≥ 8 px apart, inside; texts inside their boxes; nothing on anything
function phoneProblems(at, d) {
  const s = d.ui.scale, out = [], inside = r => r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= d.ui.w + 0.01 && r.y + r.h <= d.ui.h + 0.01;
  for (const b of d.buttons) {
    const id = b.id || b.text;
    if (b.w * s < 44 - 0.01 || b.h * s < 44 - 0.01) out.push(`${at}: button ${id} ${b.w * s}×${b.h * s} CSS px`);
    if (!inside(b)) out.push(`${at}: button ${id} outside`);
    if (b.textW !== undefined && b.textW > b.w + 0.5) out.push(`${at}: button ${id} text ${b.textW} wider than ${b.w}`);
    if (/…/.test(b.text || "")) out.push(`${at}: button ${id} text cut "${b.text}"`);
    for (const h of d.hud) if (overlaps(b, h)) out.push(`${at}: button ${id} on ${h.id}`);
  }
  d.buttons.forEach((a, i) => d.buttons.slice(i + 1).forEach(b => { if (overlaps(a, b, 8 / s - 0.01)) out.push(`${at}: ${a.id || a.text} and ${b.id || b.text} closer than 8 CSS px`); }));
  d.hud.forEach((a, i) => {
    if (!inside(a)) out.push(`${at}: ${a.id} outside ${JSON.stringify(a)}`);
    if (a.textW !== undefined && a.textW > a.w + 0.5) out.push(`${at}: ${a.id} text ${a.textW} wider than its box ${a.w}`);
    if (/…/.test(a.text || "")) out.push(`${at}: ${a.id} text cut "${a.text}"`);
    d.hud.slice(i + 1).forEach(b => { if (overlaps(a, b)) out.push(`${at}: ${a.id} on ${b.id}`); });
  });
  for (const [cat, px] of Object.entries(d.texts)) if (px * s < textFloor(d.min, cat) - 0.01) out.push(`${at}: smallest ${cat} text ${px * s} CSS px`);
  return out;
}

// ---------- AC 1: the home screen (SPEC-026: logo, language and sound, three buttons — nothing else) ----------
test("home is minimal: the logo, language and sound, Play · Story · Character", async ({ page }) => {
  // rich progress: coins, items, every main world won — none of it shows on the home screen (SPEC-026: it is on the Progress page)
  await page.evaluate(() => {
    const b = window.__bb, p = b.progress;
    for (const w of b.MAIN_WORLDS) Object.assign(p.worlds[w], { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) });
    Object.assign(p.inv, { mittens: 3, mega: 1, kisses: 2, rescues: 4 }); p.coins = 77;
  });
  await frames(page);
  const d = await page.evaluate(() => {
    const b = window.__bb;
    return { mode: b.mode, ids: b.buttonRects.map(q => q.id), texts: b.buttonRects.map(q => q.text), hud: b.hudRects, modes: b.MODES, home: b.homeInfo, ui: b.uiSize,
      rects: b.buttonRects, hint: b.LANGS.map(l => "installHint" in b.I18N[l]), hintShown: "installHintShown" in b };
  });
  expect(d.mode, "the game opens on the home screen").toBe("home");
  expect([...d.ids].sort(), "buttons: Play, Story, Character and the four small icons — nothing else").toEqual(HOME_BUTTONS);
  expect(d.hud.map(h => h.id), "only the logo: no stars, worlds, bonus worlds, coins or items").toEqual(["home:title"]);
  expect(d.hint, "the install hint is gone (Andrei: remove it completely)").toEqual([false, false, false, false]);
  expect(d.hintShown, "no installHintShown in __bb").toBe(false);
  expect(d.texts.some(t => /Skins|🎨/.test(t)), "no Skins button").toBe(false);
  expect(d.modes, "no skins / names modes").toEqual(["home", "map", "levelCard", "story", "shop", "play", "pause", "win", "lose", "scene", "lang", "online", "settings", "grownups"]);   // SPEC-075: + the Settings and grown-ups screens; SPEC-013: + the online screens; SPEC-022: + the story scenes; SPEC-032: + the language screen
  // one centred column, in this order: Play (green), Story (pink), Character (orange); Play the biggest
  const btn = id => d.rects.find(q => q.id === id), col = ["home:play", "home:story", "home:shop"].map(btn);
  for (const q of col) {
    expect(Math.abs(q.x + q.w / 2 - d.ui.w / 2), `${q.id} centred`).toBeLessThan(0.5);
    expect(q.w, `${q.id} as wide as the column`).toBeCloseTo(col[0].w, 3);
  }
  expect(col[0].y < col[1].y && col[1].y < col[2].y, "Play, Story, Character from the top").toBe(true);
  expect(col[0].h, "Play is the big one").toBeGreaterThan(col[1].h);
  expect(d.home.paper, "paper buttons: green, pink, orange, and violet for Online (SPEC-059: 44_buttons_extra)").toEqual(["btn_green", "btn_pink", "btn_orange", "btn_purple"]);
  // without art the code-drawn buttons have the same colours (hue of the fill: green 90–160°, pink 300–350°, orange 20–45°)
  const hue = hex => { const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), c = mx - mn;
    const h = mx === r ? ((g - b) / c) % 6 : mx === g ? (b - r) / c + 2 : (r - g) / c + 4; return (h * 60 + 360) % 360; };
  const [hp, hs, hc] = d.home.colors.map(hue);
  expect([hp >= 90 && hp <= 160, hs >= 300 && hs <= 350, hc >= 20 && hc <= 45], `fallback colours ${d.home.colors}`).toEqual([true, true, true]);
  expect(btn("home:shop").text, "the Character button").toBe("🎒 Character");
  // the language and sound icons small, in the top right corner
  for (const id of ["home:lang", "home:music", "home:sound", "home:settings"]) {   // SPEC-047: the music switch sits between them; SPEC-075: and the gear is the rightmost
    expect(btn(id).w * btn(id).h, `${id} small`).toBeLessThan(col[1].w * col[1].h);
    expect(btn(id).x, `${id} on the right`).toBeGreaterThan(d.ui.w * 0.65);
    expect(btn(id).y + btn(id).h, `${id} at the top`).toBeLessThan(col[0].y);
  }
  // the label in every language (SPEC-026)
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => { const I = window.__bb.I18N[l]; return [I.play, I.story, I.character, I.map, I.home]; }))).toEqual([
    ["Play", "Story", "Character", "Map", "Home"],
    ["Jugar", "Historia", "Personaje", "Mapa", "Inicio"],
    ["Играть", "История", "Персонаж", "Карта", "Главная"]]);

  // the buttons: Play → the map, Story, Character (→ its Progress page); Escape goes back home; Enter = Play, S = Story, B = Character
  await click(page, "home:play");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  await click(page, "home:story");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("story");
  await page.keyboard.press("Escape");
  await frames(page);                                                      // (a key on the home screen meets the frame that drew it)
  await page.keyboard.press("KeyS");                                       // S = Story
  expect(await page.evaluate(() => window.__bb.mode)).toBe("story");
  await page.keyboard.press("Escape");
  await click(page, "home:shop");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.shopTab])).toEqual(["shop", "progress"]);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  await frames(page);
  await page.keyboard.press("KeyB");                                       // the old shop key opens Character
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.shopTab])).toEqual(["shop", "progress"]);
  await page.keyboard.press("Escape");
  await frames(page);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await click(page, "home:lang");
  expect(await page.evaluate(() => document.documentElement.lang)).toBe("es");
  await frames(page);
  expect(await page.evaluate(() => window.__bb.buttonRects.find(q => q.id === "home:shop").text)).toBe("🎒 Personaje");
  const m0 = await page.evaluate(() => window.__bb.muted);
  await click(page, "home:sound");
  expect(await page.evaluate(() => window.__bb.muted)).toBe(!m0);
  await click(page, "home:sound");
  // the gamepad: A = Play
  await page.evaluate(() => {
    window.__press = k => { window.__pads = [{ index: 0, mapping: "standard", axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === k, value: 0 })) }]; };
    window.__press(-1);
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__pads });
  });
  await frames(page);
  await page.evaluate(() => window.__press(0));
  await frames(page);
  await page.evaluate(() => window.__press(-1));
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
});

// SPEC-026 AC 7: the same layout on desktop and phone — a centred column at most 40 % wide, the outer quarter on each side free of
// menu controls (the corner icons excepted: Andrei's "language/sound in the corner"), menu_bg drawn whole enough that its doodles
// on both sides show (desktop 3:2 crops ≤ 10 % per side; the phone sees it all)
async function homeLayoutProblems(page, at) {
  // menu_bg must have loaded first (a fresh phone page on CI's SwiftShader can check before the sprite arrives)
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; });
  await frames(page);
  const d = await page.evaluate(() => { const b = window.__bb; return { home: b.homeInfo, buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize }; });
  const out = [], W = d.ui.w, menu = [...d.buttons.filter(q => ["home:play", "home:story", "home:shop"].includes(q.id)), ...d.hud.filter(h => h.id === "home:title")];
  if (menu.length !== 4) out.push(`${at}: ${menu.length} of the logo + three buttons`);
  if (!d.home || !d.home.bg) { out.push(`${at}: menu_bg not drawn`); return out; }
  if (d.home.col.w > 0.4 * W + 0.01) out.push(`${at}: column ${d.home.col.w} wider than 40 % of ${W}`);
  for (const q of menu) {
    if (q.x < 0.25 * W - 0.01 || q.x + q.w > 0.75 * W + 0.01) out.push(`${at}: ${q.id} reaches the outer quarter (${q.x.toFixed(1)}…${(q.x + q.w).toFixed(1)} of ${W})`);
    if (q.y < 0 || q.y + q.h > d.ui.h) out.push(`${at}: ${q.id} off the screen`);
  }
  if (d.home.bg.w < 0.8) out.push(`${at}: only ${d.home.bg.w} of menu_bg's width shows`);
  if (Math.abs(d.home.bg.x + d.home.bg.w / 2 - 0.5) > 0.001) out.push(`${at}: menu_bg not centred ${JSON.stringify(d.home.bg)}`);
  return out;
}
test("SPEC-026: home is one centred column with the menu page's doodles on both sides (1280×720)", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  try {
    const fails = await homeLayoutProblems(page, "1280×720");
    expect(fails, fails.join("\n")).toEqual([]);
  } finally { await page.setViewportSize({ width: 960, height: 640 }); await frames(page); }
});
test("SPEC-026: home is one centred column with the menu page's doodles on both sides (phone 667×375)", async ({ phonePage: page }) => {
  const fails = await homeLayoutProblems(page, "667×375");
  const bg = await page.evaluate(() => window.__bb.homeInfo.bg);
  expect(fails, fails.join("\n")).toEqual([]);
  expect(bg.w, "the phone (16:9) sees the whole page, not the plain middle").toBeGreaterThan(0.99);
});

test("home fits a phone in every language, also with wider fonts", async ({ phonePage: page }) => {
  const fails = [];
  for (const lang of LANGS) for (const scale of [1, 1.15]) {
    await page.evaluate(([l, s]) => { const b = window.__bb; b.setProgress(null); b.setLang(l); b.CFG.TEXT_TEST_SCALE = s; b.mode = "home"; }, [lang, scale]);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors }; });
    const at = `${lang} ×${scale}`;
    if ([...d.buttons.map(q => q.id)].sort().join() !== HOME_BUTTONS.join()) fails.push(`${at}: buttons ${d.buttons.map(q => q.id)}`);
    fails.push(...phoneProblems(at, d));
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setProgress(null); b.setLang("en"); });
  expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
});

// ---------- AC 10: one shop with tabs Items · Wardrobe · Upgrades ----------
test("the shop holds the wardrobe", async ({ page }) => {
  // no skins / names modes any more
  expect(await page.evaluate(() => { const b = window.__bb; b.mode = "skins"; const a = b.mode; b.mode = "names"; return [a, b.mode]; })).toEqual(["home", "home"]);
  await page.evaluate(() => { window.__bb.mode = "shop"; });
  await frames(page);
  const d = await page.evaluate(() => window.__bb.buttonRects.filter(q => String(q.id).startsWith("tab:")));
  expect(d.map(q => q.id), "four tabs in this order (SPEC-026: Progress first; SPEC-089: the Album is no tab)").toEqual(["tab:progress", "tab:items", "tab:wardrobe", "tab:upgrades"]);
  expect(d.every((q, i) => !i || d[i - 1].x < q.x)).toBe(true);
  expect(d.map(q => q.text)).toEqual(["🏆 Progress", "📦 Items", "👕 Wardrobe", "⭐ Upgrades"]);
  // ← → (and the d-pad) cycle the views (SPEC-089: the Album is no tab of the row, but the keys still walk through it, after Progress; in the Album they turn its pages first: tests/album.spec.js)
  const tabs = [];
  await page.evaluate(() => { window.__bb.progress.lastWorld = "park"; });   // (the Album opens on the page of the world played last: ← on its first page goes to the view before)
  for (const k of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft"]) { await page.keyboard.press(k); await frames(page); tabs.push(await page.evaluate(() => window.__bb.shopTab)); }   // (frames: the Album tab waits for its pictures, and a key meanwhile goes to nothing)
  expect(tabs).toEqual(["wardrobe", "upgrades", "progress", "album", "progress"]);
  expect(await page.evaluate(() => { const b = window.__bb; b.shopTab = "wardrobe"; return b.shopTab; }), "__bb.shopTab accepts wardrobe").toBe("wardrobe");
  // the wardrobe: three previews, cycling arrows, dice, names, the friends button, the coins
  await frames(page);
  let s = await screen(page);
  expect(s.ids).toEqual(expect.arrayContaining(["name:p1", "name:p2", "name:big", "random:p1", "random:p2", "openFriends", "cycle:p1:hat:1", "cycle:p2:pants:-1", "cycle:big:look:1"]));
  expect(s.hud.map(h => h.id)).toContain("coins");
  expect(await page.evaluate(() => window.__bb.skinPanels().map(p => p.key))).toEqual(["p1", "p2", "big"]);
  const hat0 = await page.evaluate(() => window.__bb.outfits.shown.p1.hat);
  await click(page, "cycle:p1:hat:1");
  expect(await page.evaluate(() => window.__bb.outfits.shown.p1.hat)).toBe(hat0 + 1);
  await click(page, "cycle:p1:hat:-1");
  // the SPEC-009 try-on: a locked crown with no coins — "Buy" in place of the name; another tab ends the try-on
  const W = await page.evaluate(() => window.__bb.wardrobe()), crown = W.hat.findIndex(q => q.id === "crown");
  await page.evaluate(n => { const b = window.__bb; b.progress.coins = 0; b.cycleOutfit("p1", "hat", n - b.outfits.shown.p1.hat); }, crown);
  await frames(page);
  s = await screen(page);
  expect(s.ids).toContain("buy-look:p1");
  expect(s.ids).not.toContain("name:p1");
  await click(page, "tab:items");
  expect(await page.evaluate(() => { const o = window.__bb.outfits; return [o.shown.p1.hat, o.saved.p1.hat]; }), "leaving the tab ends the try-on").toEqual([hat0, hat0]);
  // the friends sub-page keeps a try-on; Escape goes back to the outfits, then out of the shop (which ends it)
  await click(page, "tab:wardrobe");
  await page.evaluate(n => { const b = window.__bb; b.cycleOutfit("p1", "hat", n - b.outfits.shown.p1.hat); }, crown);
  await click(page, "openFriends");
  s = await screen(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.shopTab, window.__bb.wardrobePage])).toEqual(["shop", "wardrobe", "friends"]);
  expect(s.ids.filter(id => String(id).startsWith("name:"))).toEqual(["name:bot1", "name:bot2", "name:bot3", "name:bot4"]);
  expect(s.ids).toEqual(expect.arrayContaining(["tab:progress", "tab:items", "tab:wardrobe", "tab:upgrades", "backToWardrobe"]));
  expect(await page.evaluate(() => window.__bb.outfits.shown.p1.hat), "still trying on with Friends open").toBe(crown);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.wardrobePage])).toEqual(["shop", "looks"]);
  await click(page, "openFriends");
  await click(page, "tab:wardrobe");
  expect(await page.evaluate(() => window.__bb.wardrobePage), "the tab button goes back to the outfits").toBe("looks");
  await click(page, "openFriends");
  await click(page, "backToWardrobe");
  expect(await page.evaluate(() => [window.__bb.wardrobePage, window.__bb.outfits.shown.p1.hat])).toEqual(["looks", crown]);
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await page.evaluate(() => { const b = window.__bb; return [b.mode, b.outfits.shown.p1.hat, b.outfits.saved.p1.hat]; }), "leaving the shop ends it").toEqual(["home", hat0, hat0]);
  // the buy flow still works in the tab: tap twice with enough coins
  await page.evaluate(n => { const b = window.__bb; b.mode = "shop"; b.shopTab = "wardrobe"; b.progress.coins = 200; b.cycleOutfit("p1", "hat", n - b.outfits.shown.p1.hat); }, crown);
  await click(page, "buy-look:p1");
  await click(page, "buy-look:p1");
  expect(await page.evaluate(() => [window.__bb.progress.owned.hats, window.__bb.outfits.saved.p1.hat])).toEqual([["crown"], crown]);
  // R = a random outfit (only owned items); the next visit opens on Items
  await page.keyboard.press("KeyR");
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await frames(page);
  await page.evaluate(() => { window.__bb.mode = "shop"; });
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.shopTab, window.__bb.wardrobePage])).toEqual(["items", "looks"]);
  // the new tab's name in every language
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => [window.__bb.I18N[l].progressTab, window.__bb.I18N[l].itemsTab, window.__bb.I18N[l].wardrobeTab, window.__bb.I18N[l].upgradesTab])))
    .toEqual([["Progress", "Items", "Wardrobe", "Upgrades"], ["Progreso", "Cosas", "Ropa", "Mejoras"], ["Прогресс", "Вещи", "Одежда", "Улучшения"]]);
});

test("the wardrobe tab works and fits on a phone, also with wider fonts", async ({ phonePage: page }) => {
  await page.evaluate(() => { const b = window.__bb; b.mode = "shop"; b.shopTab = "wardrobe"; });
  await frames(page);
  const s = await screen(page);
  expect(s.ids).toEqual(expect.arrayContaining(["tab:progress", "tab:items", "tab:wardrobe", "tab:upgrades", "name:p1", "name:big", "random:p1", "openFriends", "cycle:p1:hat:1", "cycle:big:look:-1"]));
  expect(s.ids).not.toContain("name:p2");
  expect(await page.evaluate(() => window.__bb.skinPanels().map(p => p.key))).toEqual(["p1", "big"]);
  const fails = [];
  for (const lang of LANGS) for (const scale of [1, 1.15, 1.3]) for (const st of ["looks", "poor", "armed", "friends"]) {
    await page.evaluate(([l, sc, state]) => {
      const b = window.__bb, W = b.wardrobe(), to = (slot, k, id) => b.cycleOutfit("p1", slot, W[k].findIndex(q => q.id === id) - b.outfits.shown.p1[slot]);
      b.setLang(l); b.CFG.TEXT_TEST_SCALE = sc; b.resetOutfits(); b.mode = "shop"; b.shopTab = "wardrobe"; b.wardrobePage = state === "friends" ? "friends" : "looks";
      b.progress.coins = state === "armed" ? 9999 : 10;
      if (state === "poor" || state === "armed") { to("hat", "hat", "viking"); to("jacket", "jacket", "cape"); b.cycleBig(W.big.findIndex(q => q.id === "captain") - b.outfits.shown.big); }
      if (state === "armed") b.buyLook("p1");
    }, [lang, scale, st]);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors, previews: b.skinPanels(), page: b.wardrobePage }; });
    const at = `${lang} ×${scale} ${st}`;
    fails.push(...phoneProblems(at, d));
    if (st !== "friends") {
      for (const h of d.hud.filter(q => q.id.startsWith("look-note:"))) for (const pv of d.previews) if (overlaps(h, pv)) fails.push(`${at}: ${h.id} covers the ${pv.key} preview`);
      for (const pv of d.previews) for (const b of d.buttons) if (overlaps(pv, b)) fails.push(`${at}: button ${b.id} on the ${pv.key} preview`);
    } else if (d.buttons.filter(q => String(q.id).startsWith("name:bot")).length !== 4) fails.push(`${at}: not four friends`);
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setLang("en"); b.resetOutfits(); b.mode = "home"; });
  expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
});

// ---------- SPEC-026 AC 9–11: Character (the old shop) — Progress · Items · Wardrobe · Upgrades ----------
// a save with mixed progress: the Park all won with 3 stars, Field 1–4 (level 4 won without stars), City 1, School nothing,
// Beach played (so open) and Winter locked; items, upgrades, two paid clothes
const MIXED = {
  worlds: { park: { unlocked: 20, stars: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 3])), won: all20() },
    field: { unlocked: 5, stars: { 1: 3, 2: 2, 3: 1 }, won: { 1: true, 2: true, 3: true, 4: true } }, city: { unlocked: 2, stars: { 1: 2 } },
    beach: { unlocked: 3, stars: { 1: 1, 2: 2 }, won: { 1: true, 2: true } } },
  coins: 345, inv: { mittens: 3, mega: 0, kisses: 12, rescues: 4 }, owned: { hats: ["crown"], jackets: [], pants: [], big: ["captain"] },
  upgrades: { fastFeet: 1, longItems: 3, quickHelp: 0 }
};
test("SPEC-026: Character — tabs Progress · Items · Wardrobe · Upgrades (SPEC-089: no Album tab); home opens Progress, the end screens Items", async ({ page }) => {
  await click(page, "home:shop");
  const d = await page.evaluate(() => ({ tab: window.__bb.shopTab, mode: window.__bb.mode, tabs: window.__bb.buttonRects.filter(q => String(q.id).startsWith("tab:")) }));
  expect([d.mode, d.tab], "home → Character → Progress").toEqual(["shop", "progress"]);
  expect(d.tabs.map(q => q.id), "Progress first, then Items, Wardrobe, Upgrades").toEqual(["tab:progress", "tab:items", "tab:wardrobe", "tab:upgrades"]);
  expect(d.tabs.every((q, i) => !i || q.x > d.tabs[i - 1].x + d.tabs[i - 1].w), "left to right, apart").toBe(true);
  expect(d.tabs.at(-1).x + d.tabs.at(-1).w, "the tabs end before the coins").toBeLessThan((await page.evaluate(() => window.__bb.hudRects.find(h => h.id === "coins"))).x);
  await page.keyboard.press("Escape");
  // a win → Character opens on Items (as before); __bb.mode = "shop" too
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); b.giveReward(true); b.mode = "win"; }); await frames(page);
  expect(await page.evaluate(n => window.__bb.tapButton(n), "shopAfterWin"), "shopAfterWin").toBe(true);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.shopTab]), "shopAfterWin").toEqual(["shop", "items"]);
  await page.keyboard.press("Escape");
  await page.evaluate(() => { window.__bb.mode = "shop"; }); await frames(page);
  expect(await page.evaluate(() => window.__bb.shopTab), "__bb.mode = shop keeps the old default").toBe("items");
  await page.evaluate(() => { window.__bb.mode = "home"; });
});

test("SPEC-026: the Progress page shows the save: look and name, stars, worlds, bag, upgrades, clothes", async ({ page }) => {
  await page.evaluate(save => { const b = window.__bb; b.setProgress(save); b.mode = "home"; }, MIXED);
  await click(page, "home:shop");
  const d = await page.evaluate(() => {
    const b = window.__bb, W = b.wardrobe(), p = b.progress, own = { hat: "hats", jacket: "jackets", pants: "pants", big: "big", extra: "extra", dadExtra: "dadExtra" };
    // clothes counted here from the wardrobe lists, not by the game's clothesCount (SPEC-078: the accessories too — free when nothing earns them, `from` "free")
    const lists = [["hat", W.hat], ["jacket", W.jacket], ["pants", W.pants], ["big", W.big], ["extra", W.extra], ["dadExtra", W.dadExtra]];
    const free = q => (q.from ? q.from === "free" : !q.price);
    const clothes = [lists.reduce((a, [k, l]) => a + l.filter(q => free(q) || p.owned[own[k]].includes(q.id)).length, 0), lists.reduce((a, [, l]) => a + l.length, 0)];
    const I = b.I18N.en;
    return { info: b.progressInfo, hud: b.hudRects, buttons: b.buttonRects, clothes, previews: b.skinPanels(), I: { lockedBonus: I.lockedBonus, clothes: I.clothes(...clothes) } };
  });
  const won = w => { const s = MIXED.worlds[w] || {}; return new Set([...Object.keys(s.won || {}), ...Object.keys(s.stars || {})]).size; };
  const stars = w => Object.values((MIXED.worlds[w] || {}).stars || {}).reduce((a, b) => a + b, 0);
  const i = d.info;
  expect(i, "progressInfo drawn").toBeTruthy();
  expect([i.stars, i.starsMax, i.worldsDone], "main-world stars / 240, worlds finished / 4").toEqual([60 + 6 + 2, 240, 1]);
  // SPEC-030: the School waits for the City (not finished, never played); Winter for all four main worlds
  expect(i.worlds.map(q => [q.world, q.open, q.stars, q.max, q.levels, q.done])).toEqual(["park", "field", "city", "school", "beach", "winter"].map(w =>
    [w, w !== "school" && w !== "winter", stars(w), 60, won(w), won(w) === 20]));
  expect(i.bag, "bag counts").toEqual(MIXED.inv);
  expect(i.upgrades, "upgrade levels").toEqual(MIXED.upgrades);
  expect(i.clothes, "clothes owned / all (free count as owned)").toEqual(d.clothes);
  expect(i.clothes[0], "two paid items owned on top of the free ones").toBeGreaterThan(2);
  const text = id => (d.hud.find(h => h.id === id) || {}).text;
  expect(text("progress:stars")).toBe("68 / 240");
  expect(text("progress:worlds")).toBe("Worlds finished: 1 / 4");
  expect(text("progress:name")).toBe("Player 1");
  expect(text("progress:stars:park")).toBe("60/60");
  expect(text("progress:levels:field")).toBe("🏁 4/20");
  expect(text("progress:bag:kisses")).toBe("×12");
  expect(text("progress:upg:longItems")).toBe("3/3");
  expect(text("progress:clothes")).toBe(d.I.clothes);
  expect(text("progress:bag")).toBe("Bag");
  const ids = d.hud.map(h => h.id);
  expect(ids.filter(id => id.startsWith("progress:done:")), "the done stamp: the Park only").toEqual(["progress:done:park"]);
  expect(ids.filter(id => id.startsWith("progress:lock:")), "the padlock: locked School and Winter").toEqual(["progress:lock:school", "progress:lock:winter"]);
  expect(text("progress:lockText"), "SPEC-030: which world opens the School").toBe("Finish the City to open the School!");
  expect(text("progress:lockNote"), "the existing wording for a locked bonus world").toBe(d.I.lockedBonus);
  expect(d.previews.map(q => q.key), "the 3D look of player 1").toEqual(["p1"]);
  // read-only (SPEC-033 AC 10): only the tabs, OK and the Album and Secrets buttons are buttons — Reset progress moved to the grown-ups page
  expect(d.buttons.map(q => q.id || q.text).filter(id => !String(id).startsWith("tab:")).sort()).toEqual(["closeShop", "progress:album:open", "progress:secrets:open"]);   // (SPEC-076: the Album button; SPEC-089: and the Secrets one)
  await page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.mode = "home"; });
});

test("SPEC-033: Progress, Items, Upgrades and Wardrobe have no reset control (it is on the grown-ups page)", async ({ page }) => {
  const resets = await page.evaluate(() => window.__bb.LANGS.flatMap(l => ["reset", "resetCancel", "resetConfirm"].map(k => window.__bb.I18N[l][k])));
  await page.evaluate(save => { const b = window.__bb; b.setProgress(save); b.mode = "home"; }, MIXED);
  await click(page, "home:shop");
  for (const tab of ["progress", "items", "upgrades", "wardrobe"]) {
    await page.evaluate(t => { window.__bb.shopTab = t; }, tab); await frames(page);
    const d = await page.evaluate(() => window.__bb.buttonRects.map(q => [q.id, q.text]));
    expect(d.map(q => q[1]).filter(x => resets.includes(x)), `no reset text on ${tab}`).toEqual([]);
    expect(d.map(q => q[0]).filter(id => /^progress:(reset|confirm)$/.test(String(id))), `no reset button on ${tab}`).toEqual([]);
  }
  expect(await page.evaluate(() => window.__bb.progress.coins), "nothing was reset").toBe(345);
  await page.evaluate(() => { window.__bb.mode = "home"; });
});

// the Progress page fits with no scrolling: every text in its box and inside the screen, nothing on anything, the 3D window free
async function progressProblems(page, phone, size) {
  const fails = [];
  for (const lang of LANGS) for (const scale of phone ? [1, 1.15] : [1, 1.15, 1.3]) for (const rich of [false, true]) {   // desktop: ×1.3 too (CI fonts)
    await page.evaluate(([l, sc, r, save]) => {
      const b = window.__bb; b.setProgress(r ? save : null); b.setLang(l); b.CFG.TEXT_TEST_SCALE = sc;
      if (r) { b.progress.coins = 12345; Object.assign(b.progress.inv, { mittens: 12, mega: 10, kisses: 15, rescues: 11 }); }
      b.mode = "shop"; b.shopTab = "progress";
    }, [lang, scale, rich, MIXED]);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors, previews: b.skinPanels(), info: b.progressInfo, names: b.I18N[b.lang].worlds }; });
    const at = `${size} ${lang} ×${scale} ${rich ? "rich" : "fresh"}`;
    if (!d.info) { fails.push(`${at}: no Progress page`); continue; }
    if (!phone) for (const w of ["park", "field", "city", "school", "beach", "winter"]) {   // the world names are shown whole (up to two lines)
      const h = d.hud.find(q => q.id === "progress:name:" + w);
      if (!h || h.text !== d.names[w]) fails.push(`${at}: world name ${w} "${h && h.text}"`);
    }
    // SPEC-030: an open world's row has its stars, a locked one its padlock; a locked main world → the "finish … to open" line
    const need = ["progress:name", "progress:stars", "progress:worlds", "progress:bag", "progress:upgrades", "progress:wardrobe", "progress:clothes",
      ...d.info.worlds.map(q => (q.open ? "progress:stars:" : "progress:lock:") + q.world), "progress:bag:rescues", "progress:upg:quickHelp",
      ...(d.info.worlds.some(q => !q.open && ["park", "field", "city", "school"].includes(q.world)) ? ["progress:lockText"] : [])];
    if (d.info.worlds.filter(q => q.open).length < (rich ? 4 : 1)) fails.push(`${at}: open worlds ${d.info.worlds.filter(q => q.open).map(q => q.world)}`);
    for (const id of need) if (!d.hud.some(h => h.id === id)) fails.push(`${at}: no ${id}`);
    if (phone) fails.push(...phoneProblems(at, d));
    else {
      const inside = r => r.x >= -0.01 && r.y >= -0.01 && r.x + r.w <= d.ui.w + 0.01 && r.y + r.h <= d.ui.h + 0.01;
      for (const h of d.hud) {
        if (!inside(h)) fails.push(`${at}: ${h.id} outside`);
        if (h.textW !== undefined && h.textW > h.w + 0.5) fails.push(`${at}: ${h.id} text wider than its box`);
        if (/…/.test(h.text || "")) fails.push(`${at}: ${h.id} text cut "${h.text}"`);
        for (const b of d.buttons) if (overlaps(b, h)) fails.push(`${at}: button ${b.id || b.text} on ${h.id}`);
      }
      d.hud.forEach((a, i) => d.hud.slice(i + 1).forEach(b => { if (overlaps(a, b)) fails.push(`${at}: ${a.id} on ${b.id}`); }));
      for (const b of d.buttons) if (b.textW !== undefined && b.textW > b.w + 0.5) fails.push(`${at}: button ${b.id || b.text} text wider than the button`);
      d.buttons.forEach((a, i) => d.buttons.slice(i + 1).forEach(b => { if (overlaps(a, b)) fails.push(`${at}: ${a.id || a.text} on ${b.id || b.text}`); }));
    }
    for (const pv of d.previews) {
      for (const h of d.hud) if (overlaps(h, pv)) fails.push(`${at}: ${h.id} on the 3D look`);
      for (const b of d.buttons) if (overlaps(b, pv)) fails.push(`${at}: button ${b.id || b.text} on the 3D look`);
    }
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setProgress(null); b.setLang("en"); b.mode = "home"; });
  return fails;
}
test("SPEC-026: the Progress page fits one screen (1280×720), every language, wider fonts", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  try {
    const fails = await progressProblems(page, false, "1280×720");
    expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
  } finally { await page.setViewportSize({ width: 960, height: 640 }); await frames(page); }
});
test("SPEC-026: the Progress page fits one screen (phone 667×375), every language, wider fonts", async ({ phonePage: page }) => {
  const fails = await progressProblems(page, true, "667×375");
  expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
});

// ---------- AC 11: the end screens and the pause lead to the map, the shop and home ----------
test("win and pause lead to the map, the shop and home", async ({ page }) => {
  // the screen's own buttons (the desktop HUD's pause and full-screen buttons are drawn under the end screens too)
  const end = async (setup) => {
    await page.evaluate(setup); await frames(page); await waitWinKeys(page);   // (an end screen takes no tap or key at first)
    return page.evaluate(() => { const r = window.__bb.buttonRects.filter(q => q.text !== "II" && q.id !== "toggleFullscreen"); return { mode: window.__bb.mode, names: r.map(q => q.id), texts: r.map(q => q.text) }; });
  };
  // win in the middle of a world: Next level · Map · Shop
  let e = await end(() => { const b = window.__bb; b.world = "city"; b.level = 3; b.startGame(1); b.giveReward(true); b.mode = "win"; });
  // SPEC-032 AC 17: the button reads Character (with the 🎒 → menu_character icon), not Shop
  const I = await page.evaluate(() => { const L = window.__bb.I18N.en; return { next4: L.next(4), map: L.map, character: L.character, again: L.again, resume: L.resume, home: L.home }; });
  expect(e.names).toEqual(["nextLevel", "toMap", "shopAfterWin"]);
  expect(e.texts).toEqual([I.next4, "🗺 " + I.map, "🎒 " + I.character]);
  await click(page, "toMap");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.world])).toEqual(["map", "city"]);
  // win → Shop: the next level is picked, the shop's OK goes back to the map
  await end(() => { const b = window.__bb; b.world = "city"; b.level = 3; b.startGame(1); b.giveReward(true); b.mode = "win"; });
  await click(page, "shopAfterWin");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.level, window.__bb.shopTab])).toEqual(["shop", 4, "items"]);   // the Character screen, Items tab
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode), "back from the shop to the map").toBe("map");
  // the last level of a world: Map · Shop (no next level); Enter = Map
  e = await end(() => { const b = window.__bb; b.world = "city"; b.progress.worlds.city.unlocked = 20; b.level = 20; b.startGame(1); b.giveReward(true); b.mode = "win"; });
  expect(e.names).toEqual(["toMap", "shopAfterWin"]);
  await waitWinKeys(page);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.world])).toEqual(["map", "city"]);
  // pause: Continue · Map · Home; Escape = continue, Q = Map; the Home button goes home
  e = await end(() => { const b = window.__bb; b.startGame(1); b.mode = "pause"; });
  expect(e.names).toEqual(["resumeGame", "toMap", "toHome"]);
  expect(e.texts).toEqual([I.resume, "🗺 " + I.map, "🏠 " + I.home]);
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => window.__bb.I18N[l].resume))).toEqual(["Continue", "Seguir", "Продолжить"]);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
  await page.evaluate(() => { window.__bb.mode = "pause"; });
  await page.keyboard.press("KeyQ");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  await end(() => { const b = window.__bb; b.startGame(1); b.mode = "pause"; });
  await click(page, "toHome");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  // after a level the ring starts on the bouncing next level again (the stop picked before the level is forgotten)
  await page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.world = "park"; b.mode = "map"; });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("stop:1"));
  await click(page, "card:1");
  await end(() => { const b = window.__bb; b.giveReward(true); b.mode = "win"; });
  await click(page, "toMap");
  await page.keyboard.press("Enter");
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.levelCard && window.__bb.levelCard.n]), "win → Map → Enter: the next level's card").toEqual(["levelCard", 2]);
});

// SPEC-106 AC 3: one key table — the numeric keypad's Enter does what Enter does on every screen (it did on most; the Character screen, the win screen and the story chapters ignored it)
test("NumpadEnter does what Enter does on the Character screen, the win screen and the story chapters", async ({ page }) => {
  const press = async (code, setup) => { await page.evaluate(setup); await frames(page); await waitWinKeys(page); await page.keyboard.press(code); await frames(page); return page.evaluate(() => [window.__bb.mode, window.__bb.world, (window.__bb.storyInfo || {}).index]); };
  const shop = () => { const b = window.__bb; b.openShop("home", "items"); };
  const win = () => { const b = window.__bb; b.world = "city"; b.progress.worlds.city.unlocked = 20; b.level = 20; b.startGame(1); b.giveReward(true); b.mode = "win"; };
  const chapters = () => { const b = window.__bb; b.openStory("began", "home"); };
  for (const [name, setup] of [["Character", shop], ["win", win], ["story", chapters]]) {
    const enter = await press("Enter", setup), pad = await press("NumpadEnter", setup);
    expect(pad, `${name}: NumpadEnter = Enter`).toEqual(enter);
  }
  expect((await press("NumpadEnter", shop))[0], "the Character screen is closed").toBe("home");
  expect((await press("NumpadEnter", win))[0], "the win screen of the last level goes to the map").toBe("map");
  expect((await press("NumpadEnter", chapters))[2], "the story chapters turn the page").toBe(1);
});

// ---------- SPEC-012 AC 1f: drawing changes no state ----------
// The menus' resets (shop tab and wardrobe page outside the shop, the map hint outside the map, the world page background outside
// the map and its card, the name input outside the wardrobe) happen on the screen change itself, so a sim page (nothing drawn)
// ends every transition in the same state as a rendered page. Each step sets up what a reset would clear, then changes screen.
const SCREEN_STEPS = [
  ["home → Character", () => { const b = window.__bb; b.mode = "home"; b.openShop("home", "progress"); }],
  ["Character → map", () => { const b = window.__bb; b.openShop("map"); b.shopTab = "wardrobe"; b.openFriends(); b.openNameInput("p1"); b.closeShop(); }],
  ["map → home", () => { const b = window.__bb; b.tapWorldTab("winter"); b.mode = "home"; }],
  ["win → shop", () => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); b.giveReward(true); b.mode = "win"; b.shopAfterWin(); }],
  ["shop → map", () => { const b = window.__bb; b.shopTab = "wardrobe"; b.openFriends(); b.openNameInput("big"); b.closeShop(); }]
];
test("a screen change in sim mode leaves the same state as in a rendered page", async ({ page }) => {
  const run = async sim => {
    await page.evaluate(on => { const b = window.__bb; b.sim(on); b.setProgress(null); b.world = "park"; b.level = 1; b.mode = "home"; }, sim);
    const out = [];
    for (const [name, act] of SCREEN_STEPS) {
      await page.evaluate(act);
      if (!sim) await frames(page);                       // the rendered page draws the new screen before it is read
      const st = await page.evaluate(() => window.__bb.screenState);
      if (st.mode === "map" || st.mode === "levelCard") st.mapBgCache = "on its screen";   // drawing fills the cache there (only a rendered page draws)
      out.push([name, st]);
    }
    return out;
  };
  const drawn = await run(false), simmed = await run(true);
  await page.evaluate(() => { window.__bb.sim(false); window.__bb.mode = "home"; });
  expect(simmed).toEqual(drawn);
  // the resets happened: the screens left behind leave nothing of theirs
  const at = name => drawn.find(([n]) => n === name)[1];
  expect(at("Character → map")).toEqual({ mode: "map", shopTab: "items", wardrobePage: "looks", toast: null, mapBgCache: "on its screen", nameInput: false });
  expect(at("map → home")).toEqual({ mode: "home", shopTab: "items", wardrobePage: "looks", toast: null, mapBgCache: false, nameInput: false });
  expect([at("home → Character").shopTab, at("win → shop").shopTab, at("shop → map").mode]).toEqual(["progress", "items", "map"]);
});

// ---------- AC 3–5: the level map ----------
// __bb.mapInfo (drawn this frame) = { world, sel, done, tabs: [{ world, locked, selected, x, y, w, h }], stops: [{ n, stars, locked,
// next, boss, sel, x, y, w, h, badge }] }; __bb.toast = { text } or null; __bb.levelCard = { world, n, title, type } on the card
const mapInfo = page => page.evaluate(() => window.__bb.mapInfo);
// SPEC-025 AC 7e: the game must see the pad once with nothing pressed (a button held when a pad connects fires nothing), so a
// frame passes before the first press — on CI a frame can be slower than the next evaluate
const padStub = async page => {
  await page.evaluate(() => {
    window.__press = k => { window.__pads = [{ index: 0, mapping: "standard", axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === k, value: 0 })) }]; };
    window.__press(-1);
    Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => window.__pads });
  });
  await frames(page);
};
const pad = async (page, k) => { await page.evaluate(n => window.__press(n), k); await frames(page); await page.evaluate(() => window.__press(-1)); await frames(page); };

test("the map switches worlds", { tag: "@fast" }, async ({ page }) => {
  // opens on progress.lastWorld
  await page.evaluate(() => {
    const b = window.__bb, p = b.progress.worlds;
    // SPEC-030: the Park finished (the Field opens), the School played in "all worlds open" times (stays open), the City locked
    Object.assign(p.park, { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])), stars: { 1: 3, 2: 2 } }); Object.assign(p.school, { unlocked: 4, won: { 1: true }, stars: { 1: 1 } });
    b.progress.lastWorld = "school";
  });
  await click(page, "home:play");
  let m = await mapInfo(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  expect(m.world).toBe("school");
  // six tabs in the story order, the City and the bonus ones locked; the back button and the coins
  expect(m.tabs.map(t => [t.world, t.locked])).toEqual([["park", false], ["field", false], ["city", true], ["school", false], ["beach", true], ["winter", true]]);
  expect(m.tabs.map(t => t.selected)).toEqual([false, false, false, true, false, false]);
  let s = await screen(page);
  expect(s.ids).toEqual(expect.arrayContaining(["back:home", "maptab:park", "maptab:field", "maptab:city", "maptab:school", "maptab:beach", "maptab:winter"]));
  expect(s.hud.map(h => h.id)).toEqual(expect.arrayContaining(["coins", "map:title"]));
  expect(s.hud.find(h => h.id === "map:title").text).toContain("School");
  expect(m.tabs.every((t, i) => !i || t.x > m.tabs[i - 1].x), "tabs left to right").toBe(true);
  // a tab click selects the world (and remembers it); a locked bonus tab only says why
  await click(page, "maptab:park");
  expect(await page.evaluate(() => [window.__bb.world, window.__bb.progress.lastWorld, (window.__bb.save.flush(), JSON.parse(localStorage.getItem("bebebe-save")).progress.lastWorld)])).toEqual(["park", "park", "park"]);
  await click(page, "maptab:beach");
  expect(await page.evaluate(() => [window.__bb.world, window.__bb.toast && window.__bb.toast.text])).toEqual(["park", "Win all levels of the main worlds to open"]);
  await click(page, "maptab:city");
  expect(await page.evaluate(() => [window.__bb.world, window.__bb.toast && window.__bb.toast.text])).toEqual(["park", "Finish the Football field to open the City!"]);
  s = await screen(page);
  expect(s.hud.map(h => h.id)).toContain("toast");
  // ←/→ walk the worlds in the story order (round), skipping the locked ones
  const seq = [];
  for (const k of ["ArrowRight", "ArrowRight", "ArrowLeft", "ArrowLeft", "ArrowLeft"]) { await page.keyboard.press(k); await frames(page); seq.push(await page.evaluate(() => window.__bb.world)); }
  expect(seq).toEqual(["field", "school", "field", "park", "school"]);
  // the gamepad: D-pad ←/→ and the shoulder buttons (CFG.PAD_PREV_WORLD / PAD_NEXT_WORLD)
  const C = await page.evaluate(() => [window.__bb.CFG.PAD_PREV_WORLD, window.__bb.CFG.PAD_NEXT_WORLD]);
  expect(C).toEqual([4, 5]);
  await padStub(page);
  const ps = [];
  for (const k of [15, 14, C[1], C[0], C[0]]) { await pad(page, k); ps.push(await page.evaluate(() => window.__bb.world)); }
  expect(ps).toEqual(["park", "school", "park", "school", "field"]);
  // every main level won: the bonus tabs open, → from the School goes to the Beach
  await page.evaluate(() => { const b = window.__bb; for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) }); b.selectWorld("school"); });
  await frames(page);
  m = await mapInfo(page);
  expect(m.tabs.map(t => t.locked)).toEqual([false, false, false, false, false, false]);
  await page.keyboard.press("ArrowRight");
  expect(await page.evaluate(() => window.__bb.world)).toBe("beach");
  // a finished world: the map opens on the first world with an unwon level instead
  await page.evaluate(() => { const b = window.__bb; b.progress.lastWorld = "park"; b.mode = "home"; });
  await click(page, "home:play");
  expect(await page.evaluate(() => window.__bb.world), "Park, Field, City, School all won: the Beach").toBe("beach");
  // back home: the button and Escape
  await click(page, "back:home");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  await frames(page);
  await page.keyboard.press("Enter");
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  // the gamepad walk: A on home → the map, A → the next level's card, Y → its story chapter, B back to the card, the map, home
  await page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.progress.lastWorld = "park"; b.resetMenus(); b.mode = "home"; });
  await frames(page);
  const walk = [];
  for (const k of [0, 0, 3, 1, 1, 1]) { await pad(page, k); walk.push(await page.evaluate(() => window.__bb.mode)); }
  expect(walk).toEqual(["map", "levelCard", "story", "levelCard", "map", "home"]);
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => window.__bb.I18N[l].lockedBonus))).toEqual([
    "Win all levels of the main worlds to open", "Ganá todos los niveles de los mundos principales para abrirlo", "Пройди все уровни основных миров, чтобы открыть"]);
});

test("level stops show number, stars and locks", async ({ page }) => {
  await page.evaluate(() => {
    const b = window.__bb, p = b.progress.worlds.park;
    Object.assign(p, { unlocked: 5, won: { 1: true, 2: true, 3: true, 4: true }, stars: { 1: 3, 2: 2, 3: 1, 4: 2 } });
    b.world = "park"; b.mode = "map";
  });
  await frames(page);
  let m = await mapInfo(page);
  expect(m.stops.map(q => q.n)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
  expect(m.stops.map(q => q.stars)).toEqual([3, 2, 1, 2, ...Array(16).fill(0)]);
  expect(m.stops.filter(q => q.locked).map(q => q.n)).toEqual(Array.from({ length: 15 }, (_, i) => i + 6));
  expect(m.stops.filter(q => q.next).map(q => q.n), "the next unwon level bounces").toEqual([5]);
  expect(m.stops.filter(q => q.boss).map(q => q.n)).toEqual([20]);
  expect(m.stops[19].w).toBeGreaterThan(m.stops[0].w * 1.1);
  expect(m.stops[19].badge.text).toBe("Boss");
  expect(m.done).toBe(false);
  // serpentine: four rows of five; the 1st and 3rd go left to right, the 2nd and 4th right to left
  const cx = q => q.x + q.w / 2, cy = q => q.y + q.h / 2, st = m.stops, layout = [];
  for (let r = 0; r < 4; r++) for (let i = 1; i < 5; i++) {
    const a = st[r * 5 + i - 1], b = st[r * 5 + i];
    if (Math.abs(cy(a) - cy(b)) > 0.5) layout.push(`${b.n} not on the row of ${a.n}`);
    if (r % 2 === 0 ? cx(b) <= cx(a) : cx(b) >= cx(a)) layout.push(`${b.n} on the wrong side of ${a.n}`);
  }
  for (let r = 1; r < 4; r++) if (cy(st[r * 5]) <= cy(st[r * 5 - 1])) layout.push(`row ${r + 1} not under row ${r}`);
  st.forEach((a, i) => st.slice(i + 1).forEach(b => { if (overlaps(a, b)) layout.push(`${a.n} on ${b.n}`); }));
  expect(layout).toEqual([]);
  // the keyboard: ↑/↓ move a ring between the stops (it starts on the next level); Enter opens the card, a locked stop says why
  expect(m.sel).toBe(5);
  await page.keyboard.press("ArrowUp");
  await frames(page);
  expect((await mapInfo(page)).sel).toBe(4);
  await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
  await frames(page);
  expect((await mapInfo(page)).stops.find(q => q.sel).n).toBe(6);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.toast && window.__bb.toast.text])).toEqual(["map", "Win level 5 first"]);
  await page.keyboard.press("ArrowUp"); await page.keyboard.press("Enter");
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.levelCard && window.__bb.levelCard.n])).toEqual(["levelCard", 5]);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  // a tap on a locked stop: "Win level n − 1 first", no card; on an open one: the card, and its Play starts that level
  await click(page, "stop:7");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.toast.text])).toEqual(["map", "Win level 6 first"]);
  await click(page, "stop:3");
  const card = await page.evaluate(() => ({ mode: window.__bb.mode, card: window.__bb.levelCard, ids: window.__bb.buttonRects.map(q => q.id) }));
  expect(card.mode).toBe("levelCard");
  expect(card.card).toMatchObject({ world: "park", n: 3, title: "Park · Level 3", type: "Meadow" });
  expect(card.ids, "only the card's buttons while it is open").toEqual(expect.arrayContaining(["card:1", "card:2", "card:close"]));
  expect(card.ids.some(id => String(id).startsWith("stop:"))).toBe(false);
  await click(page, "card:close");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("map");
  await click(page, "stop:3");
  await click(page, "card:2");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.world, window.__bb.level, window.__bb.littles.filter(l => l.kind === "player").length])).toEqual(["play", "park", 3, 2]);
  // a finished world: the "done" stamp, nothing bounces
  await page.evaluate(() => { const b = window.__bb; Object.assign(b.progress.worlds.park, { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) }); b.mode = "map"; });
  await frames(page);
  m = await mapInfo(page);
  const hud = await page.evaluate(() => window.__bb.hudRects);
  expect(m.done).toBe(true);
  expect(m.stops.filter(q => q.next)).toEqual([]);
  expect(hud.find(h => h.id === "map:done").text).toBe("✔ Done!");
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => { const I = window.__bb.I18N[l]; return [I.lockedLevel(6), I.boss, I.done]; }))).toEqual([
    ["Win level 6 first", "Boss", "✔ Done!"], ["Primero ganá el nivel 6", "Jefe", "✔ ¡Listo!"], ["Сначала пройди уровень 6", "Босс", "✔ Пройдено!"]]);
});

test("the map fits a phone and swipes between worlds", async ({ phonePage: page }) => {
  test.setTimeout(180_000);   // 27 map screens in software WebGL (~70 s locally)
  const fails = [];
  // ×1.3 for the toast: CI's Linux fonts are wider than ×1.15 of the local ones (the long lockedBonus line wraps, never cut)
  const runs = LANGS.flatMap(l => [1, 1.15].flatMap(s => ["fresh", "done", "toast", "card"].map(st => [l, s, st])).concat([[l, 1.3, "toast"]]));
  for (const [lang, scale, st] of runs) {
    await page.evaluate(([l, s, state]) => {
      const b = window.__bb; b.setProgress(null); b.setLang(l); b.CFG.TEXT_TEST_SCALE = s; b.resetMenus();
      const all = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true]));
      Object.assign(b.progress.worlds.field, { unlocked: 9, won: { 1: true, 2: true }, stars: { 1: 3, 2: 1 } });
      if (state === "done") for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: all(), stars: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 3])) });
      b.world = "field"; b.mode = "map";
    }, [lang, scale, st]);
    await frames(page);
    if (st === "toast") await page.evaluate(() => window.__bb.tapButton("maptab:winter"));
    if (st === "card") await page.evaluate(() => window.__bb.tapButton("stop:2"));
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors, m: b.mapInfo, toast: b.toast }; });
    const at = `${lang} ×${scale} ${st}`;
    fails.push(...phoneProblems(at, d));
    if (st === "card") { if (d.mode !== "levelCard" || !d.buttons.some(q => q.id === "card:play") || d.buttons.some(q => q.id === "card:2")) fails.push(`${at}: the phone card has one Play button`); continue; }
    if (d.m.stops.length !== 20) fails.push(`${at}: ${d.m.stops.length} stops`);
    for (const q of d.m.stops) {
      if (q.w * d.ui.scale < 44 - 0.01 || q.h * d.ui.scale < 44 - 0.01) fails.push(`${at}: stop ${q.n} ${q.w * d.ui.scale} CSS px`);
      if (q.badge && (q.badge.textW > q.badge.w + 0.5 || q.badge.size * d.ui.scale < d.min.hint - 0.01)) fails.push(`${at}: boss badge ${JSON.stringify(q.badge)}`);
    }
    const th = d.hud.find(h => h.id === "toast");
    if (st === "toast" && !(d.toast && th)) fails.push(`${at}: no toast`);
    else if (st === "toast" && (th.text !== d.toast.text || (th.rows || [th.text]).length > 2)) fails.push(`${at}: toast ${JSON.stringify(th)}: the whole text in one or two rows`);
    if (st === "done" && !d.hud.some(h => h.id === "map:done")) fails.push(`${at}: no done stamp`);
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setProgress(null); b.setLang("en"); b.resetMenus(); b.mode = "map"; b.world = "park"; b.progress.worlds.field.unlocked = 9; });   // SPEC-030: a played Field is open
  expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
  // a swipe left goes to the next world, right to the previous one; a short move is a tap
  const swipe = async (x0, x1, y) => {
    await page.evaluate(([a, b, yy]) => {
      const c = document.getElementById("game"), bb = c.getBoundingClientRect(), s = window.__bb.uiSize.scale;
      const ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { clientX: bb.left + x * s, clientY: bb.top + yy * s, pointerId: 9, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true }));
      ev("pointerdown", a); ev("pointermove", (a + b) / 2); ev("pointermove", b); ev("pointerup", b);
    }, [x0, x1, y]);
    await frames(page);
    return page.evaluate(() => window.__bb.world);
  };
  const ui = await page.evaluate(() => window.__bb.uiSize);
  expect(await swipe(ui.w * 0.7, ui.w * 0.3, ui.h * 0.6)).toBe("field");
  expect(await swipe(ui.w * 0.3, ui.w * 0.7, ui.h * 0.6)).toBe("park");
  // SPEC-030: only the Park and the Field (played) are open — round, past the locked ones
  expect(await swipe(ui.w * 0.3, ui.w * 0.7, ui.h * 0.6), "round, past the locked worlds").toBe("field");
  expect(await swipe(ui.w * 0.5, ui.w * 0.5 + 3, ui.h * 0.6)).toBe("field");
});

// ---------- SPEC-050 AC 1: the stops keep off the two houses of the map picture ----------
// __bb.mapInfo also has page (the page rect), keep: { kids, dad } (the houses of this world's picture, UI px) and, per stop, area (the
// circle + its stars row: what must stay clear of the houses). The 1 → 20 order: 4 rows of 5, the snake: a row's stops go left to right
// on the odd rows and right to left on the even ones, and the path (through the stop centres) goes on from stop n to stop n + 1.
async function keepOutProblems(page, size) {
  const fails = [], scale = await page.evaluate(() => window.__bb.uiSize.scale);
  for (const w of ["park", "field", "city", "school", "beach", "winter"]) {
    await page.evaluate(w2 => {
      const b = window.__bb, all = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true]));
      b.setProgress(null);
      for (const x of b.WORLDS) Object.assign(b.progress.worlds[x], { unlocked: 20, won: all, stars: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, 3])) });
      b.world = w2; b.mode = "map";
    }, w);
    await frames(page);
    const m = await mapInfo(page), at = `${size} ${w}`, st = m.stops;
    if (st.length !== 20 || !m.keep || !m.keep.kids || !m.keep.dad) { fails.push(`${at}: ${st.length} stops, keep ${JSON.stringify(m.keep)}`); continue; }
    for (const q of st) {
      // what is drawn: the picture (0.56 side from the centre), the "done" stamp (0.67 up and right), the ring, the bounce above, the stars below — the area covers them all (the soft glow of the next stop is a halo and is left out)
      const mid = q.x + q.w / 2;
      const half = 0.66, vert = 0.05;
      if (q.area.x > mid - half * q.w || q.area.x + q.area.w < mid + half * q.w || q.area.y > q.y - vert * q.w || q.area.y + q.area.h < q.y + q.h + vert * q.w) fails.push(`${at}: stop ${q.n}: the area does not cover the glow and the stamp`);
      for (const [name, k] of Object.entries(m.keep)) if (overlaps(q.area, k)) fails.push(`${at}: stop ${q.n} (with its stars) on ${name}'s house`);
      if (q.area.x < m.page.x - 0.01 || q.area.y < m.page.y - 0.01 || q.area.x + q.area.w > m.page.x + m.page.w + 0.01 || q.area.y + q.area.h > m.page.y + m.page.h + 0.01) fails.push(`${at}: stop ${q.n} outside the page`);
    }
    st.forEach((a, i) => st.slice(i + 1).forEach(b => { if (overlaps(a, b)) fails.push(`${at}: ${a.n} on ${b.n}`); }));
    // the boss stop (the main worlds only) is the larger one and is checked like the others
    if (!["beach", "winter"].includes(w) && !(st[19].boss && st[19].w > st[0].w * 1.1)) fails.push(`${at}: stop 20 is not the larger boss stop`);
    const cx = q => q.x + q.w / 2, cy = q => q.y + q.h / 2;
    for (let i = 1; i < 20; i++) {
      const a = st[i - 1], b = st[i], row = Math.floor((i - 1) / 5), same = Math.floor(i / 5) === row;
      const gapCss = (Math.abs(cx(a) - cx(b)) - a.w / 2 - b.w / 2) * scale;   // the buttons of two neighbours: at least 8 CSS px apart (phone.spec checks it on every screen too)
      if (same && gapCss < 8) fails.push(`${at}: stops ${a.n} and ${b.n} are ${gapCss.toFixed(1)} CSS px apart`);
      if (same ? Math.abs(cy(a) - cy(b)) > 0.5 || (row % 2 ? cx(b) >= cx(a) : cx(b) <= cx(a)) : cy(b) <= cy(a)) fails.push(`${at}: the path from ${a.n} to ${b.n} goes the wrong way`);
    }
  }
  return fails;
}
test("the level stops and their stars keep off the houses of the map picture, every world (desktop)", async ({ page }) => {
  test.setTimeout(120_000);
  expect(await keepOutProblems(page, "desktop")).toEqual([]);
});
test("the level stops and their stars keep off the houses of the map picture, every world (667×375)", async ({ phonePage: page }) => {
  test.setTimeout(120_000);
  expect(await keepOutProblems(page, "667×375")).toEqual([]);
});
test("the keep-out areas are measured on the map pictures (their size, two houses per world)", async () => {   // (no page: look.js is imported in Node)
  const A = (await import(require("url").pathToFileURL(path.join(ROOT, "src", "client", "look.js")).href)).LOOK.MENU_LOOK.map;
  const sharp = require("sharp");
  for (const w of ["park", "field", "city", "school", "beach", "winter"]) {
    const meta = await sharp(path.join(ROOT, "assets", `map_bg_${w}.webp`)).metadata();
    expect([meta.width, meta.height], `${w}: the picture size in MENU_LOOK.map.bg`).toEqual(A.bg);
    const k = A.keep[w];
    expect(Object.keys(k).sort(), w).toEqual(["dad", "kids"]);
    for (const r of [k.kids, k.dad]) { expect(r.length).toBe(4); expect(r[0] >= 0 && r[1] >= 0 && r[2] <= 1 && r[3] <= 1 && r[0] < r[2] && r[1] < r[3], `${w} ${r}`).toBe(true); }
    expect(k.kids[0] < 0.5 && k.kids[1] > 0.5, `${w}: the kids' house is at the bottom left`).toBe(true);
    expect(k.dad[0] > 0.5 && k.dad[3] < 0.5, `${w}: Dad's house is at the top right`).toBe(true);
  }
});

// ---------- AC 6, 7, 2: the level card ----------
// __bb.levelCard = { world, n, title, type, line } (the card drawn this frame); hudRects card:title, card:type, card:line
test("the level card starts the level", async ({ page }) => {
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.unlocked = 20; b.progress.worlds.park.stars = { 8: 2 }; b.world = "park"; b.mode = "map"; });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("stop:8"));
  await frames(page);
  let d = await page.evaluate(() => ({ card: window.__bb.levelCard, ids: window.__bb.buttonRects.map(q => q.id), hud: window.__bb.hudRects, lines: window.__bb.I18N.en.typeLines, boss: window.__bb.I18N.en.bossLine }));
  expect(d.card).toEqual({ world: "park", n: 8, title: "Park · Level 8", type: "River with bridges", line: d.lines.river, stars: 2, find: null, preview: { boss: false, locked: false } });
  expect(d.hud.find(h => h.id === "card:line").text).toBe(d.lines.river);
  expect([...d.ids].sort(), "desktop: 1 or 2 players, the story, the ? (SPEC-042), close").toEqual(["card:1", "card:2", "card:close", "card:story", "card:tip"]);
  // level 20: the boss line
  await page.keyboard.press("Escape");
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("stop:20"));
  await frames(page);
  d = await page.evaluate(() => ({ card: window.__bb.levelCard }));
  expect(d.card).toMatchObject({ n: 20, type: "Maze", line: await page.evaluate(() => window.__bb.I18N.en.bossLine.park) });   // SPEC-022: the world's boss
  // 📖 opens the world's story chapter; back from the story returns to the card
  await click(page, "card:story");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.chapter])).toEqual(["story", "park"]);
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.levelCard.n])).toEqual(["levelCard", 20]);
  // Play = startGame: that world and level, the level banner, one or two players (SPEC-022: the boss level shows its boss picture first)
  await click(page, "card:1");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.scene && window.__bb.scene.id])).toEqual(["scene", "boss_park"]);
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.world, window.__bb.level, window.__bb.littles.filter(l => l.kind === "player").length, window.__bb.banner.text]))
    .toEqual(["play", "park", 20, 1, "Park · Level 20: Maze"]);
  // the texts: a line for every level type and the boss line, in every language
  const T = await page.evaluate(() => window.__bb.LANGS.map(l => { const I = window.__bb.I18N[l]; return { keys: Object.keys(I.typeLines).sort(), types: Object.keys(I.types).sort(), ok: Object.values(I.typeLines).every(s => typeof s === "string" && s.length > 8), boss: I.bossLine }; }));
  for (const t of T) { expect(t.keys).toEqual(t.types); expect(t.ok).toBe(true); expect(Object.values(t.boss).every(s => s.length > 8)).toBe(true); }
});

// ---------- SPEC-041 AC 6–9: the picture on the level card — a top-down preview of the very level ----------
// The map is the core's levelPreview (tests/core/level-preview.test.mjs: its cells equal the game's, it never touches a running game);
// here: it is painted from that data (walls dark, ponds blue, the ground of the place elsewhere), the card draws it with the houses
// (and the boss face on level 20, the dimming and padlock of a closed level), the cache, and the layout.
test("the level card's preview paints the generated level's map (every world: walls dark, water blue, free ground the place's colour)", async ({ page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, out = [], hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
    b.clearLevelPreviews();
    for (const world of b.WORLDS.slice(0, 6)) for (const lv of [1, 7, 13, 20]) {
      const { canvas, data } = b.levelPreview(world, lv), g = canvas.getContext("2d"), k = canvas.width / 960, C = 32;
      const px = (x, y) => Array.from(g.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data);
      const lum = c => 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2], ground = hex(b.THEMES[world].g1), at = `${world} ${lv}`, bad = [];
      if (canvas.height !== Math.round(canvas.width * 640 / 960)) bad.push(`${at}: the canvas is not 3:2`);
      let walls = 0, ponds = 0;
      for (const o of data.obstacles) {
        if (o.shape !== "rect" || o.w < C || o.h < C) continue;
        const c = px(o.x + o.w / 2, o.y + o.h / 2);
        if (o.kind === "pond" && !o.fountain && b.THEMES[world].deco?.goal) { ponds++; if (Math.abs(c[0] - hex(b.THEMES[world].deco.goal)[0]) > 6) bad.push(`${at}: the goal at ${o.x},${o.y} is not the goal colour ${c}`); }   // the Field's "ponds" are goals (SPEC-016)
        else if (o.kind === "water" || o.kind === "pond") { ponds++; if (!(c[2] > c[0] + 40)) bad.push(`${at}: ${o.kind} at ${o.x},${o.y} is not blue ${c}`); } else { walls++; if (!(lum(c) < 0.5 * lum(ground) + 20 || lum(c) < 110)) bad.push(`${at}: ${o.kind} at ${o.x},${o.y} is not dark ${c}`); }
      }
      // a free cell (no obstacle, bush or house on it) shows the ground of the place
      let free = 0;
      for (let cy = 0; cy < 20 && free < 3; cy++) for (let cx = 0; cx < 30 && free < 3; cx++) {
        const x = cx * C + C / 2, y = cy * C + C / 2, inZone = z => z && x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
        const hit = data.obstacles.some(o => (o.shape === "circle" ? Math.hypot(o.x - x, o.y - y) < o.r + 6 : x >= o.x - 6 && x <= o.x + o.w + 6 && y >= o.y - 6 && y <= o.y + o.h + 6)) || data.bushes.some(q => Math.hypot(q.x - x, q.y - y) < 40) || inZone(data.safeZone) || inZone(data.dangerZone);
        if (hit) continue;
        free++;
        const c = px(x, y);
        if (Math.abs(c[0] - ground[0]) + Math.abs(c[1] - ground[1]) + Math.abs(c[2] - ground[2]) > 6) bad.push(`${at}: free cell ${cx},${cy} is ${c}, the ground is ${ground}`);
      }
      if (!free) bad.push(`${at}: no free cell found`);
      if (!walls && !ponds && !data.bushes.length) bad.push(`${at}: nothing drawn`);
      out.push(...bad);
    }
    return out;
  });
  expect(r, r.slice(0, 8).join("\n")).toEqual([]);
});

test("the level card draws the preview with both houses; level 20 has the boss face; a closed level is dimmed with the padlock", async ({ page }) => {
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.unlocked = 6; b.world = "park"; b.mode = "map"; });
  await frames(page);
  // one UI draw each time, art counted for that draw only
  // (the houses and the boss face are lazy sprites: the first draw asks for them, so wait until nothing is pending, then count one draw)
  const draw = async n => {
    await page.evaluate(k => { window.__bb.showCard(k); window.__bb.drawNow(); }, n);
    await page.waitForFunction(() => window.__bb.artInfo.pending === 0, null, { timeout: 60_000 });
    return page.evaluate(k => { const b = window.__bb; b.drawNow(); b.resetArtUse(); b.drawNow(); return { card: b.levelCard, use: b.artUse, hud: b.hudRects.find(h => h.id === "card:preview"), ui: b.uiSize }; }, n);
  };
  const open = await draw(5), closed = await draw(15);
  expect(open.card.preview, "an open level: no boss, not closed").toEqual({ boss: false, locked: false });
  expect(open.hud, "the picture has its rectangle on the card").toBeTruthy();
  expect(open.hud.w / open.hud.h, "3:2 (the map is 30 × 20 cells) plus the frame").toBeGreaterThan(1.3);
  const world = await page.evaluate(() => window.__bb.world);   // SPEC-044: the houses of the card's world (tests/houses.spec.js: the fallback)
  expect(open.use[`house_${world}_kids`], "the kids' house on the map").toBeGreaterThanOrEqual(1);
  expect(open.use[`house_${world}_dad`], "Dad's house on the map").toBeGreaterThanOrEqual(1);
  expect(closed.card.preview).toEqual({ boss: false, locked: true });
  expect(closed.use.padlock, "a closed level: the padlock over its preview (the map's closed stops draw theirs too)").toBeGreaterThan(open.use.padlock || 0);
  // the boss level: the boss face (stop_boss) one more time than the map alone draws it
  await page.evaluate(() => { window.__bb.progress.worlds.park.unlocked = 20; });
  const plain = await draw(8), boss = await draw(20);
  expect(boss.card.preview).toEqual({ boss: true, locked: false });
  expect(plain.card.preview.boss).toBe(false);
  expect(boss.use.stop_boss, "the boss face over Dad's house on level 20").toBe((plain.use.stop_boss || 0) + 1);
  await page.evaluate(() => { window.__bb.mode = "home"; });
});

test("opening a level's card twice uses the cached preview; the cache keeps at most LEVEL_PREVIEW_LOOK.cache levels", async ({ page }) => {
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.unlocked = 20; b.world = "park"; b.clearLevelPreviews(); b.mode = "map"; });
  await frames(page);
  const info = () => page.evaluate(() => ({ ...window.__bb.previewInfo, cache: window.__bb.CFG.LEVEL_PREVIEW_LOOK.cache }));
  const i0 = await info();
  expect([i0.built, i0.hits, i0.size], "cleared").toEqual([i0.built, i0.hits, 0]);
  await page.evaluate(() => { window.__bb.showCard(8); window.__bb.drawNow(); });
  const i1 = await info();
  expect([i1.built - i0.built, i1.size], "the first time: built").toEqual([1, 1]);
  await page.evaluate(() => { window.__bb.mode = "map"; window.__bb.showCard(8); window.__bb.drawNow(); window.__bb.drawNow(); });
  const i2 = await info();
  expect(i2.built, "the second time: not built again").toBe(i1.built);
  expect(i2.hits - i1.hits, "taken from the cache when the card opens").toBeGreaterThanOrEqual(1);
  const canvas = await page.evaluate(() => { const b = window.__bb; return [b.levelPreview("park", 8).canvas === b.levelPreview("park", 8).canvas, b.levelPreview("park", 8).canvas === b.levelPreview("park", 9).canvas]; });
  expect(canvas, "the same canvas for the same level, another for another").toEqual([true, false]);
  await page.evaluate(() => { const b = window.__bb; for (let n = 1; n <= 20; n++) b.levelPreview("park", n); });
  const i3 = await info();
  expect(i3.size, "the oldest go first").toBe(i3.cache);
  await page.evaluate(() => { window.__bb.mode = "home"; });
});

// SPEC-012 AC 1f: drawing builds no level — the map is made when the card OPENS (setMode), the draw only paints what it finds; the previews
// live with the level cache (__bb.clearLevelCache clears both); Play on a closed level's card goes back to the map
test("the card's map is made when it opens, never by drawing; clearLevelCache clears the previews; Play on a closed level does nothing", async ({ page }) => {
  await page.evaluate(() => { const b = window.__bb; b.setProgress(null); b.progress.worlds.park.unlocked = 3; b.world = "park"; b.clearLevelCache(); b.mode = "map"; });
  await frames(page);
  const info = () => page.evaluate(() => ({ ...window.__bb.previewInfo }));
  const i0 = await info();
  expect(i0.size, "clearLevelCache cleared the previews too").toBe(0);
  await page.evaluate(() => window.__bb.showCard(2));
  const i1 = await info();
  expect(i1.built - i0.built, "opening the card builds the map").toBe(1);
  await page.evaluate(() => { const b = window.__bb; for (let i = 0; i < 3; i++) b.drawNow(); });
  expect((await info()).built, "drawing builds nothing").toBe(i1.built);
  // a card with no data (the previews cleared under it): the draw only shows the empty frame — still no build, no error
  await page.evaluate(() => { const b = window.__bb; b.clearLevelPreviews(); b.drawNow(); });
  const i2 = await info();
  expect([i2.built, i2.size], "still nothing built by drawing").toEqual([i1.built, 0]);
  // the cache is the level cache's: clearing the level cache drops the previews
  await page.evaluate(() => { const b = window.__bb; b.showCard(2); b.clearLevelCache(); });
  expect((await info()).size).toBe(0);
  // a closed level: Play does nothing (back to the map), the same as the next-level button
  await page.evaluate(() => { window.__bb.showCard(9); window.__bb.drawNow(); });
  expect(await page.evaluate(() => window.__bb.levelCard.preview.locked)).toBe(true);
  await page.evaluate(() => window.__bb.tapButton("card:1"));
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode), "Play on a closed level's card").toBe("map");
  await page.evaluate(() => { window.__bb.mode = "home"; });
});

// the card fits in every language: the preview on the left, the type / line / stars on the right, the buttons below; nothing overlaps
// or leaves the screen. Levels: 1 (classic), 20 (the boss, the longest line), a closed one. Fonts ×1 and ×1.15 (CI's font is wider).
async function cardProblems(page, phone, scales) {
  const fails = [];
  for (const lang of LANGS) for (const scale of scales) for (const [n, unlocked] of [[1, 20], [20, 20], [9, 3]]) {
    const at = `${lang} ×${scale} level ${n}${unlocked < n ? " closed" : ""}`;
    // (one UI draw instead of waiting for frames: this loop draws 24 cards)
    const d = await page.evaluate(([l, s, k, u]) => { const b = window.__bb; b.setProgress(null); b.setLang(l); b.CFG.TEXT_TEST_SCALE = s; b.progress.worlds.school.unlocked = u; b.world = "school"; b.mode = "map"; b.showCard(k); b.drawNow(); return { card: b.levelCard, hud: b.hudRects, buttons: b.buttonRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors, over: b.textOverflows, rect: b.cardRect }; }, [lang, scale, n, unlocked]);
    const pic = d.hud.find(h => h.id === "card:preview"), parts = d.hud.filter(h => h.id !== "card:preview");
    if (!pic) { fails.push(`${at}: no preview`); continue; }
    if (!!d.card.preview.locked !== (unlocked < n)) fails.push(`${at}: locked flag ${d.card.preview.locked}`);
    if (pic.x < -0.01 || pic.y < -0.01 || pic.x + pic.w > d.ui.w + 0.01 || pic.y + pic.h > d.ui.h + 0.01) fails.push(`${at}: the preview leaves the screen`);
    if (pic.w < d.ui.w * 0.18) fails.push(`${at}: the preview is small: ${pic.w} of ${d.ui.w}`);
    for (const h of parts) { if (overlaps(pic, h)) fails.push(`${at}: preview on ${h.id}`); if (h.x < -0.01 || h.y < -0.01 || h.x + h.w > d.ui.w + 0.01 || h.y + h.h > d.ui.h + 0.01) fails.push(`${at}: ${h.id} outside`); }
    for (const q of d.buttons) { if (overlaps(pic, q)) fails.push(`${at}: preview on button ${q.id}`); if (q.x < -0.01 || q.y < -0.01 || q.x + q.w > d.ui.w + 0.01 || q.y + q.h > d.ui.h + 0.01) fails.push(`${at}: button ${q.id} outside`); }
    d.buttons.forEach((a, i) => d.buttons.slice(i + 1).forEach(b => { if (overlaps(a, b)) fails.push(`${at}: ${a.id} on ${b.id}`); }));
    const text = parts.filter(h => h.id !== "card:title");
    text.forEach((a, i) => text.slice(i + 1).forEach(b => { if (overlaps(a, b)) fails.push(`${at}: ${a.id} on ${b.id}`); }));
    if (d.over.length) fails.push(`${at}: text overflows ${JSON.stringify(d.over)}`);
    const c = d.rect;
    if (c && [pic, ...parts, ...d.buttons].some(h => h.x < c.x - 0.01 || h.x + h.w > c.x + c.w + 0.01 || h.y < c.y - 0.01 || h.y + h.h > c.y + c.h + 0.01)) fails.push(`${at}: something leaves the card`);
    // the preview is left of the text column (desktop and phone alike; the buttons are below both)
    const txt = parts.filter(h => ["card:type", "card:line"].includes(h.id));
    if (txt.some(h => h.x < pic.x + pic.w - 0.01)) fails.push(`${at}: the text is not right of the preview`);
    if (phone) for (const cat of ["main", "hint"]) if (!(d.texts[cat] * d.ui.scale >= d.min[cat] - 0.01) && d.texts[cat]) fails.push(`${at}: smallest ${cat} text ${d.texts[cat] * d.ui.scale}`);
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setProgress(null); b.setLang("en"); b.mode = "home"; });
  return fails;
}
test("the level card with its preview fits (desktop 960×640, fonts ×1 / ×1.15 / ×1.3)", async ({ page }) => {
  const fails = await cardProblems(page, false, [1, 1.15, 1.3]);
  expect(fails, fails.slice(0, 10).join("\n")).toEqual([]);
});
test("the level card with its preview fits (phone 667×375, fonts ×1 / ×1.15)", async ({ phonePage: page }) => {
  const fails = await cardProblems(page, true, [1, 1.15]);
  expect(fails, fails.slice(0, 10).join("\n")).toEqual([]);
});
test("the level card with its preview fits (phone 640×360, fonts ×1 / ×1.15)", async ({ phone640: page }) => {
  const fails = await cardProblems(page, true, [1, 1.15]);
  expect(fails, fails.slice(0, 10).join("\n")).toEqual([]);
});
test("the level card with its preview fits (desktop 1280×720, fonts ×1 / ×1.15 / ×1.3)", async ({ desk1280: page }) => {
  const fails = await cardProblems(page, false, [1, 1.15, 1.3]);
  expect(fails, fails.slice(0, 10).join("\n")).toEqual([]);
});

// ---------- AC 8, 9: the story ----------
// __bb.STORY — the chapters { id, image, text: { en, es, pt, ru } }; __bb.storyInfo = { chapter, index, locked, page, title, text, art }
test("story chapters unlock with progress", async ({ page }) => {
  const S = await page.evaluate(() => window.__bb.STORY.map(c => ({ id: c.id, image: c.image, langs: Object.keys(c.text).sort() })));
  expect(S.map(c => c.id)).toEqual(["began", "park", "field", "city", "school", "beach", "winter", "ended"]);
  for (const c of S) expect(c.langs, c.id).toEqual([...LANGS].sort());
  await click(page, "home:story");
  const walk = async () => {
    const out = [];
    for (let i = 0; i < 8; i++) {
      await frames(page);
      const s = await page.evaluate(() => window.__bb.storyInfo);
      out.push([s.chapter, s.locked]);
      await page.keyboard.press("ArrowRight");
    }
    return out;
  };
  // fresh: the beginning and the Park (SPEC-030: the other worlds open in order); the later worlds and the ending show 🔒
  expect(await walk()).toEqual([["began", false], ["park", false], ["field", true], ["city", true], ["school", true], ["beach", true], ["winter", true], ["ended", true]]);
  await frames(page);
  let s = await page.evaluate(() => window.__bb.storyInfo);
  expect(s.chapter, "→ on the last chapter stays there").toBe("ended");
  expect(s.text, "a hidden chapter does not tell its text").not.toBe(await page.evaluate(() => window.__bb.STORY[7].text.en));
  expect(s.title).toContain("🔒");
  // School 20 won: the ending opens (the bonus worlds still locked)
  await page.evaluate(() => { window.__bb.progress.worlds.school.won[20] = true; });
  await frames(page);
  s = await page.evaluate(() => window.__bb.storyInfo);
  expect([s.chapter, s.locked, s.text]).toEqual(["ended", false, await page.evaluate(() => window.__bb.STORY[7].text.en)]);
  // SPEC-030: the Park finished — the Field's chapter opens with the Field; the City's waits for the Field
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.school.won = {}; Object.assign(b.progress.worlds.park, { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) }); });
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowLeft");
  expect((await walk()).map(x => x[1])).toEqual([false, false, false, true, true, true, true, true]);
  // every main level won: the bonus chapters open
  await page.evaluate(() => { const b = window.__bb; for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) }); });
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowLeft");
  expect((await walk()).map(x => x[1])).toEqual(Array(8).fill(false));
  // the picture (SPEC-020): the chapter's comic from assets/ (art); a chapter's own image path wins: broken → the placeholder, no error
  for (let i = 0; i < 7; i++) await page.keyboard.press("ArrowLeft");
  await frames(page);
  s = await page.evaluate(() => ({ info: window.__bb.storyInfo, hud: window.__bb.hudRects }));
  expect([s.info.chapter, s.info.art]).toEqual(["began", "image"]);
  expect(s.hud.some(h => h.id === "story:soon"), "no placeholder while the comic is there").toBe(false);
  // storyInfo.load: the picture loader's state ("none" — no picture yet, "loading", "bad", "ok")
  const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";
  try {
    await page.evaluate(() => { window.__bb.STORY[0].image = "data:image/webp;base64,AAAA"; });
    await page.waitForFunction(() => { const s = window.__bb.storyInfo; return s && s.load === "bad"; });
    s = await page.evaluate(() => ({ info: window.__bb.storyInfo, hud: window.__bb.hudRects }));
    expect(s.info.art, "a broken picture: the placeholder").toBe("placeholder");
    expect(s.hud.some(h => h.id === "story:soon")).toBe(true);
    await page.evaluate(p => { window.__bb.STORY[0].image = p; }, PNG);
    await page.waitForFunction(() => { const s = window.__bb.storyInfo; return s && s.load === "ok" && s.art === "image"; });
  } finally { await page.evaluate(() => { window.__bb.STORY[0].image = null; }); }
  // the rules page: every rules line and the controls; back to the chapters; Escape goes home
  await click(page, "story:rules");
  s = await page.evaluate(() => ({ info: window.__bb.storyInfo, hud: window.__bb.hudRects, rules: window.__bb.I18N.en.rules(window.__bb.CFG.DOWN_TIME), I: window.__bb.I18N.en }));
  expect(s.info.page).toBe("rules");
  expect(s.hud.filter(h => h.id.startsWith("rules:")).map(h => h.text)).toEqual(s.rules);
  expect(s.hud.filter(h => h.id.startsWith("controls:")).map(h => h.text)).toEqual([s.I.controls1, s.I.controls2]);
  expect(s.hud.find(h => h.id === "story:title").text).toContain(s.I.howToPlay);
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.page]), "Escape on the rules page: back to the chapters").toEqual(["story", "chapters"]);
  await page.keyboard.press("Escape");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  // the titles in every language
  expect(await page.evaluate(() => ["en", "es", "ru"].map(l => { const I = window.__bb.I18N[l]; return [I.chapters.began, I.chapters.ended, I.howToPlay]; }))).toEqual([
    ["How it began", "How it ended", "How to play"], ["Cómo empezó", "Cómo terminó", "Cómo se juega"], ["Как всё началось", "Как всё закончилось", "Как играть"]]);
});

test("story, rules and the level card fit a phone, also with wider fonts", async ({ phonePage: page }) => {
  const fails = [];
  for (const lang of LANGS) for (const scale of [1, 1.15]) for (const st of ["began", "park", "ended", "rules", "card8", "card20"]) {
    await page.evaluate(([l, s, state]) => {
      const b = window.__bb; b.setProgress(null); b.setLang(l); b.CFG.TEXT_TEST_SCALE = s; b.resetMenus();
      b.progress.worlds.park.unlocked = 20; b.world = "park";
      if (state.startsWith("card")) b.mode = "map";
      else b.openStory(state === "rules" ? "began" : state, "home");
    }, [lang, scale, st]);
    await frames(page);
    if (st === "rules") await page.evaluate(() => window.__bb.tapButton("story:rules"));
    if (st.startsWith("card")) await page.evaluate(n => window.__bb.tapButton("stop:" + n), st.slice(4));
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, buttons: b.buttonRects, hud: b.hudRects, ui: b.uiSize, texts: b.textSizes, min: b.textFloors, info: b.storyInfo, card: b.levelCard, rules: b.I18N[b.lang].rules(b.CFG.DOWN_TIME).length }; });
    const at = `${lang} ×${scale} ${st}`;
    fails.push(...phoneProblems(at, d));
    if (st.startsWith("card")) {
      if (!d.card || [...d.buttons.map(q => q.id)].sort().join() !== "card:close,card:play,card:story,card:tip") fails.push(`${at}: card buttons ${d.buttons.map(q => q.id)}`);
      if (!d.hud.some(h => h.id === "card:line")) fails.push(`${at}: no type line`);
    } else if (st === "rules") {
      if (d.hud.filter(h => h.id.startsWith("rules:")).length !== d.rules) fails.push(`${at}: not ${d.rules} rules lines`);
      if (!d.hud.some(h => h.id === "controls:touch")) fails.push(`${at}: no touch hint`);
    } else {
      if (!d.info || d.info.chapter !== st) fails.push(`${at}: chapter ${d.info && d.info.chapter}`);
      if (st !== "ended" && !d.hud.some(h => h.id === "story:text")) fails.push(`${at}: no text`);
    }
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setProgress(null); b.setLang("en"); b.resetMenus(); b.openStory("began", "home"); });
  expect(fails, fails.slice(0, 15).join("\n")).toEqual([]);
  // a swipe left: the next chapter; right: back
  await frames(page);
  const ui = await page.evaluate(() => window.__bb.uiSize);
  const swipe = async (x0, x1) => {
    await page.evaluate(([a, b, yy]) => {
      const c = document.getElementById("game"), bb = c.getBoundingClientRect(), s = window.__bb.uiSize.scale;
      const ev = (type, x) => c.dispatchEvent(new PointerEvent(type, { clientX: bb.left + x * s, clientY: bb.top + yy * s, pointerId: 9, pointerType: "touch", isPrimary: true, bubbles: true, cancelable: true }));
      ev("pointerdown", a); ev("pointermove", b); ev("pointerup", b);
    }, [x0, x1, ui.h * 0.5]);
    await frames(page);
    return page.evaluate(() => window.__bb.storyInfo.chapter);
  };
  expect(await swipe(ui.w * 0.7, ui.w * 0.3)).toBe("park");
  expect(await swipe(ui.w * 0.3, ui.w * 0.7)).toBe("began");
});

// review fix: an object literal keeps only the last of two equal keys, silently (MENU_LOOK had a colour `story` and the
// story-screen sizes `story`: the buttons got an object for a colour). No key twice on any level of CFG.MENU_LOOK.
test("CFG.MENU_LOOK has no key twice", () => {
  const src = fs.readFileSync(path.join(ROOT, "src", "client", "look.js"), "utf8"), at = src.indexOf("MENU_LOOK: {");   // SPEC-011 AC 2c
  expect(at).toBeGreaterThan(0);
  const dups = [], stack = [new Set()];
  let i = src.indexOf("{", at) + 1, expectKey = true;
  for (; i < src.length && stack.length; i++) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === "`") { const q = ch; i++; while (i < src.length && src[i] !== q) i += src[i] === "\\" ? 2 : 1; expectKey = false; continue; }
    if (ch === "/" && src[i + 1] === "/") { i = src.indexOf("\n", i); continue; }
    if (ch === "{") { stack.push(new Set()); expectKey = true; continue; }
    if (ch === "}") { stack.pop(); expectKey = false; continue; }
    if (ch === "[" || ch === "(") { let d = 1; i++; while (i < src.length && d) { if ("[(".includes(src[i])) d++; else if ("])".includes(src[i])) d--; i++; } i--; expectKey = false; continue; }
    if (ch === ",") { expectKey = true; continue; }
    if (expectKey && /[A-Za-z_$]/.test(ch)) {
      const m = /^([A-Za-z_$][\w$]*)\s*:/.exec(src.slice(i, i + 64));
      if (m) { const top = stack[stack.length - 1]; if (top.has(m[1])) dups.push(m[1]); top.add(m[1]); i += m[0].length - 1; }
      expectKey = false;
    }
  }
  expect(dups).toEqual([]);
});

// SPEC-033 AC 9: every price — Items, Upgrades, a locked look of a kid and of the Big One — reads "Get for 🪙 N" and the 🪙 is drawn as the
// item_coin picture (EMOJI_ART); a price is never written as bare "Buy N" (a narrow phone card may shorten it: "Get 🪙 N", "🪙 N" — with the
// wider CI font, PW_FONT=ci, even the English line does)
async function pricesAt(page) {
  const fails = [];
  const price = async (at, setup, ids) => {
    await page.evaluate(setup);
    await frames(page);
    await page.evaluate(() => window.__bb.resetArtUse());
    await frames(page);
    const d = await page.evaluate(ids => {
      const b = window.__bb;
      return { b: b.buttonRects.filter(q => ids.some(i => q.id.startsWith(i))).map(q => ({ id: q.id, text: q.text, ok: ["", "🔒 ", "✔ "].flatMap(p => { const n = (/(\d+)$/.exec(q.text) || [])[1]; return [b.I18N.en.buyFor(n), `${b.I18N.en.buy} 🪙 ${n}`, `🪙 ${n}`].map(t => p + t); }) })), use: b.artUse };
    }, ids);
    if (!d.b.length) fails.push(`${at}: no price button`);
    for (const q of d.b) if (!q.ok.includes(q.text)) fails.push(`${at}: ${q.id} reads "${q.text}"`);
    if (!(d.use.item_coin >= d.b.length)) fails.push(`${at}: item_coin drawn ${d.use.item_coin} times for ${d.b.length} prices`);
  };
  await price("items", () => { const b = window.__bb; b.progress.coins = 500; b.mode = "shop"; b.shopTab = "items"; }, ["buy:"]);
  await price("upgrades", () => { const b = window.__bb; b.mode = "shop"; b.shopTab = "upgrades"; }, ["upg:"]);
  await price("wardrobe kid", () => { const b = window.__bb, W = b.wardrobe(); b.mode = "shop"; b.shopTab = "wardrobe"; b.wardrobePage = "looks"; b.cycleOutfit("p1", "hat", W.hat.findIndex(q => q.id === "crown") - b.outfits.shown.p1.hat); }, ["buy-look:p1"]);
  await price("wardrobe big one", () => { const b = window.__bb, W = b.wardrobe(); b.cycleOutfit("p1", "hat", 0); b.cycleBig(W.big.findIndex(q => q.id === "robot") - b.outfits.shown.big); }, ["buy-look:big"]);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  return fails;
}
test("every price shows the coin picture: Items, Upgrades, kid looks and Big One looks (desktop)", async ({ page }) => {
  const fails = await pricesAt(page);
  expect(fails).toEqual([]);
});
test("every price shows the coin picture (phone 667×375)", async ({ phonePage: page }) => {
  const fails = await pricesAt(page);
  expect(fails).toEqual([]);
  // the narrow phone cards of the Items and Upgrades tabs, in every language: always the coin and the number, the text inside its button
  // (a long "Conseguir por 🪙 30" gives way to "Conseguir 🪙 30" or "🪙 30"); also with 15 % / 30 % wider fonts
  await priceFits(page, [1, 1.15, 1.3]);
});

// SPEC-032 AC 17: no player-visible "Shop" is left — no L().shop and no 🛒 + text in the client code (the Items tab's 🛒 is its
// shop_items picture), and I18N has no `shop` string any more
test("no Shop left: the client never writes L().shop or a 🛒 button, I18N has no shop string", { tag: "@fast" }, async ({ page }) => {
  const src = gameSource();
  expect(src.match(/L\(\)\.shop\b/g), "L().shop in the client").toBe(null);
  expect((src.match(/"🛒 " \+/g) || []).length, "a 🛒 + text button").toBe(0);
  expect(await page.evaluate(() => Object.keys(window.__bb.I18N).filter(l => "shop" in window.__bb.I18N[l]))).toEqual([]);
});

// SPEC-033 review: every price button of Items and Upgrades reads "… 🪙 N" and its text fits the button, in every language and with wider
// fonts (the wording is built by one helper, priceLabel); b.textW is the real drawn width (scaled by TEXT_TEST_SCALE for fitButton, as
// measured for the Items buttons — those shrink by the real font: PW_FONT=ci shows the CI font there)
async function priceFits(page, scales) {
  for (const [tab, prefix, n] of [["items", "buy:", 4], ["upgrades", "upg:", 3]]) for (const l of ["en", "es", "pt", "ru"]) for (const scale of scales) {
    await page.evaluate(([lang, sc, t]) => { const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = sc; b.setProgress(null); b.progress.coins = 500; b.mode = "shop"; b.shopTab = t; }, [l, scale, tab]);
    await frames(page);
    const d = await page.evaluate(p => window.__bb.buttonRects.filter(q => q.id.startsWith(p)).map(q => ({ id: q.id, text: q.text, textW: q.textW, w: q.w })), prefix);
    expect(d.length, `${tab} ${l} ×${scale}: ${n} prices`).toBe(n);
    for (const q of d) {
      expect(q.text, `${tab} ${l} ×${scale} ${q.id}`).toMatch(/🪙 \d+$/);
      expect(q.textW, `${tab} ${l} ×${scale} ${q.id}: the text fits its button`).toBeLessThanOrEqual(q.w + 0.5);
    }
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setLang("en"); b.mode = "home"; });
}
test("every price button of Items and Upgrades fits in every language, also with wider fonts (desktop)", async ({ page }) => {
  await priceFits(page, [1, 1.15, 1.3]);
});
