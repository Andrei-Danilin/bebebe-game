// SPEC-064 AC 7: the layout audit. One file, one list of screens (SCREENS below, and the online states of onlineStates / onlineRun — A NEW SCREEN IS ONE LINE IN ONE OF THEM, CLAUDE.md), every screen with its
// sub-states, in en / es / pt / ru, at 640×360, 667×375, 1280×720, 1920×1080 and once at pixel ratio 2. Each case says the mode it must be in and a button it must have (so an audit that drew nothing,
// or the wrong screen, fails). For every button on the screen it checks: the label (and icon) is inside the button with at least padX × 0.8 on each side and is not cut with "…"; the button is inside
// the content box of the card that holds it (a play-HUD icon: the screen); no two buttons overlap; the label is at or above the readable floor. A failure is a row of a table: size | screen | language |
// button | what. NOT HERE: the grown-ups page and the network panel's Copy are DOM, not canvas (their own specs: grownups.spec.js, netpanel in online.spec.js). AC 1 (the hero of a slot is centred at every pixel ratio) is the last test.
// Speed: one rendered page per size; every case of a size is drawn synchronously inside one evaluate (__bb.drawNow). CI runs it with PW_FONT=ci like everything else (locally: PW_FONT=ci too).
const base = require("./pw");   // @playwright/test + failure screenshots
const { expect } = base;
const { LANGS, openGame, frames } = require("./helpers");
const { MOCK, setUrl, mockServer, human, BOT, waitView, drawnOnline, tap } = require("./online-mock");
const test = base.test;

const PHONE_SIZES = [[640, 360], [667, 375]];
const DESK_SIZES = [[1280, 720], [1920, 1080]];
const VARIANTS = [
  ["phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1", PHONE_SIZES],
  ["phone, pixel ratio 2", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, "?phone=1", [[667, 375]]],
  ["desktop", { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, "", DESK_SIZES]
];

// runs in the page: the screens of `list` in every language (`current`: only the screen on the canvas now, as it was reached by the test, under that name) → { fails, buttons, cases }
function auditAll([langs, current]) {
  const b = window.__bb, ui = b.uiSize, s = ui.scale, phone = b.phone, out = { fails: [], buttons: 0, cases: 0 };
  const BTN = b.CFG.BTN, CARD = b.CFG.CARD, k = phone ? 1 / s : 1, floor = phone ? b.CFG.PHONE_TEXT.main / s : BTN.minDesk, pad = BTN.padX * k * 0.8, inset = (CARD.border + (phone ? CARD.phonePad : CARD.pad)) * k, tol = 0.5;
  const HUD_IDS = new Set(["hud:pause", "toggleFullscreen"]);   // (the play HUD's icons stay under the pause / win / lose cards: they are the screen's, not the card's)
  const won = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true]));
  const openAll = () => { b.setProgress(null); for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: won() }); };
  const fresh = () => { b.setProgress(null); };
  const win = (world, n, lose) => () => { fresh(); b.progress.seen.ending = true; b.world = world; b.progress.worlds[world].unlocked = 20; b.level = n; b.startGame(1); if (lose) { b.giveReward(false); b.mode = "lose"; } else { b.big.hp = 0; b.giveReward(true); b.mode = "win"; } };
  const card = (world, n, open) => () => { if (open) openAll(); else fresh(); b.resetMenus(); b.world = world; b.mode = "map"; b.showCard(n); };
  // the list: [name, how to get there, { mode: the mode the screen must be in, id: a button it must have, cardless: no paper card on this screen (the page picture is its background, or it is the game itself: its buttons are checked against the screen) }]
  const SCREENS = [
    ["home", () => { fresh(); b.resetMenus(); b.mode = "home"; }, { mode: "home", id: "home:play", cardless: true }],
    ["home (all open)", () => { openAll(); b.resetMenus(); b.mode = "home"; }, { mode: "home", id: "home:play", cardless: true }],
    ["map park", () => { fresh(); b.resetMenus(); b.world = "park"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["map park (all open)", () => { openAll(); b.resetMenus(); b.world = "park"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["map school (closed)", () => { fresh(); b.resetMenus(); b.world = "school"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["level card open", card("park", 1, false), { mode: "levelCard", id: "card:close" }],
    ["level card boss", card("park", 20, true), { mode: "levelCard", id: "card:close" }],
    ["level card locked", card("school", 8, false), { mode: "levelCard", id: "card:close" }],
    ["tip card", () => { card("field", 1, true)(); b.openTip(); }, { mode: "levelCard", id: "tip:ok" }],
    ["pause", () => { fresh(); b.startGame(1); b.mode = "pause"; }, { mode: "pause", id: "resumeGame" }],
    ["win", win("park", 3, false), { mode: "win", id: "nextLevel" }],
    ["win (world done)", win("park", 20, false), { mode: "win", id: "toMap" }],
    ["win (boss, school)", win("school", 20, false), { mode: "win", id: "toMap" }],
    ["win (a friend started the next level)", () => { win("park", 3, false)(); b.setOnlineNext(true); }, { mode: "win", id: "online:next:join" }],
    ["lose", win("park", 3, true), { mode: "lose", id: "retryLevel" }],
    ["shop progress", () => { openAll(); b.resetMenus(); b.openShop("home", "progress"); }, { mode: "shop", id: "closeShop" }],
    ["shop items", () => { openAll(); b.resetMenus(); b.openShop("home", "items"); }, { mode: "shop", id: "closeShop" }],
    ["shop upgrades", () => { openAll(); b.resetMenus(); b.openShop("home", "upgrades"); }, { mode: "shop", id: "closeShop" }],
    ["shop wardrobe", () => { openAll(); b.resetMenus(); b.openShop("home", "wardrobe"); }, { mode: "shop", id: "closeShop" }],
    ["shop wardrobe friends", () => { openAll(); b.resetMenus(); b.openShop("home", "wardrobe"); b.wardrobePage = "friends"; }, { mode: "shop", id: "backToWardrobe" }],
    ["lang", () => { fresh(); b.resetMenus(); b.openLangScreen(); }, { mode: "lang", id: "lang:en", cardless: true }],
    ["play HUD", () => { fresh(); b.startGame(1); b.mode = "play"; }, { mode: "play", id: "hud:pause", cardless: true }],
    ["tutorial HUD", () => { fresh(); b.resetMenus(); b.mode = "home"; b.openTutorial("map", "game1"); }, { mode: "play", id: "tutorial:skip", cardless: true }],
    ...["fresh", "open"].flatMap(o => b.STORY.map(c => [`story ${c.id} (${o})`, () => { if (o === "open") openAll(); else fresh(); b.resetMenus(); b.openStory(c.id, "home"); }, { mode: "story", id: "story:next" }])),
    ...b.SCENE_IDS.slice(0, 3).map(id => [`scene ${id}`, () => { fresh(); b.resetMenus(); b.openScene(id, null, { mark: false }); }, { mode: "scene", id: "scene:skip", cardless: true }])
  ];
  const ov = (p, q) => p.x < q.x + q.w - tol && p.x + p.w > q.x + tol && p.y < q.y + q.h - tol && p.y + p.h > q.y + tol;
  const inside = (p, c) => p.x >= c.x - tol && p.y >= c.y - tol && p.x + p.w <= c.x + c.w + tol && p.y + p.h <= c.y + c.h + tol;
  const screen = { x: 0, y: 0, w: ui.w, h: ui.h }, centreIn = (q, c) => q.x + q.w / 2 >= c.x && q.x + q.w / 2 <= c.x + c.w && q.y + q.h / 2 >= c.y && q.y + q.h / 2 <= c.y + c.h;
  function check(name, lang, opt) {
    const fail = (id, what) => { if (out.fails.length < 400) out.fails.push(`${name} | ${lang} | ${id} | ${what}`); };
    out.cases++;
    const list = b.buttonRects, cards = b.cards, homeBtns = (b.homeInfo && b.homeInfo.buttons) || [];
    if (opt.mode && b.mode !== opt.mode) { fail("-", `wrong screen: mode ${b.mode}, wanted ${opt.mode}`); return; }
    if (!list.length) { fail("-", "no buttons on the screen"); return; }
    if (!opt.cardless && !cards.length) fail("-", "no paper card on a screen that has one");
    if (opt.id && !list.some(q => q.id === opt.id)) fail(opt.id, `the screen's own button is missing (has ${list.map(q => q.id).slice(0, 12).join(", ")})`);
    for (const q of list) {
      out.buttons++;
      if (!(q.w > 0 && q.h > 0)) { fail(q.id, `empty ${q.w}×${q.h}`); continue; }
      if (!inside(q, screen)) fail(q.id, `outside the screen ${Math.round(q.x)},${Math.round(q.y)} ${Math.round(q.w)}×${Math.round(q.h)}`);
      else if (!opt.cardless && !HUD_IDS.has(q.id)) {   // the card that holds the button (the smallest one with its centre in it), and that card's content box
        const own = cards.filter(c => centreIn(q, c)).sort((c1, c2) => c1.w * c1.h - c2.w * c2.h)[0];
        if (!own) fail(q.id, `in no card (${cards.length} cards on the screen)`);
        else {
          const box = { x: own.x + inset, y: own.y + inset, w: own.w - 2 * inset, h: own.h - 2 * inset };
          if (!inside(q, box)) fail(q.id, `outside the card's content box (${Math.round(q.x)},${Math.round(q.y)} ${Math.round(q.w)}×${Math.round(q.h)} in ${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.w)}×${Math.round(box.h)})`);
        }
      }
      if (q.size && q.size < floor - 0.01) fail(q.id, `label ${(q.size * (phone ? s : 1)).toFixed(1)} below the floor ${(floor * (phone ? s : 1)).toFixed(1)}`);
      if (q.cut) fail(q.id, `the label is cut: "${q.text}"`);
      if (q.size && q.textW && /\p{L}/u.test(q.text || "")) {   // (an icon alone has no label to pad); the label is centred in its button, but the home buttons' (icon at the left, label moved off it): from their own geometry
        const h = q.id.startsWith("home:") ? homeBtns.find(x => x.id === q.id) : null, left = h ? h.icon.x - q.x : (q.w - q.textW) / 2, right = h ? q.x + q.w - (h.label.x + h.label.w) : (q.w - q.textW) / 2;
        if (left < pad - tol || right < pad - tol) fail(q.id, `label ${Math.round(q.textW)} in a button ${Math.round(q.w)} wide: ${left.toFixed(1)} px on the left, ${right.toFixed(1)} on the right, needs ${pad.toFixed(1)}`);
      }
    }
    list.forEach((p, i) => list.slice(i + 1).forEach(q => { if (ov(p, q)) fail(p.id + " + " + q.id, "overlap"); }));
  }
  if (current) { b.drawNow(); b.drawNow(); check(current.name, b.lang, current); return out; }
  b.CFG.TEXT_TEST_SCALE = 1.15;   // the margin every fit test keeps: a text that only just fits with these fonts is a red on CI's and the iPhone's wider ones (CLAUDE.md, test gotchas)
  for (const lang of langs) {
    b.setLang(lang);
    for (const [name, go, opt = {}] of SCREENS) {
      try { if (b.tutorial) b.tutorialSkip(); b.setOnlineNext(false); go(); b.drawNow(); b.drawNow(); b.drawNow(); } catch (e) { out.fails.push(`${name} | ${lang} | - | could not be drawn: ${e.message}`); continue; }
      check(name, lang, opt);
    }
  }
  b.CFG.TEXT_TEST_SCALE = 1;
  b.setOnlineNext(false); b.setProgress(null); b.setLang("en"); b.resetMenus(); b.mode = "home";
  return out;
}

async function resize(page, [w, h]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForFunction(([vw, vh]) => window.innerWidth === vw && window.innerHeight === vh, [w, h]);
  await frames(page);
}
const table = fails => fails.length + " failures (size | screen | language | button | what):\n" + fails.slice(0, 60).join("\n");
const report = (label, fails) => { if (process.env.LAYOUT_AUDIT_OUT) require("fs").appendFileSync(process.env.LAYOUT_AUDIT_OUT, ["# " + label, ...fails, ""].join(String.fromCharCode(10))); };   // (the whole table, to read it grouped)

for (const [label, ctxOpts, query, sizes] of VARIANTS) {
  test(`SPEC-064 AC 7: every screen's buttons fit their text, stay inside their cards and never overlap (${label})`, async ({ browser }) => {
    test.slow();
    const context = await browser.newContext(ctxOpts), fails = [];
    let cases = 0, buttons = 0;
    try {
      const page = await context.newPage();
      const errors = await openGame(page, { query });
      await page.waitForFunction(() => window.__bb.artInfo.done);
      for (const sz of sizes) {
        await resize(page, sz);
        const r = await page.evaluate(auditAll, [LANGS, null]);
        cases += r.cases; buttons += r.buttons;
        fails.push(...r.fails.map(f => `${sz.join("×")} | ${f}`));
      }
      expect(errors).toEqual([]);
    } finally { await context.close(); }
    report(label, fails);
    expect(cases, "screens drawn").toBeGreaterThan(100);
    expect(buttons, "buttons checked").toBeGreaterThan(300);
    expect(fails, table(fails)).toEqual([]);
  });
}

// ---------- the online screens: the same checks, on the states the mock Room is taken through ----------
const friends = [human(1, 1, { hair: 1, hat: 1, jacket: 1, pants: 1 }), human(2, 2, { hair: 2, hat: 2, jacket: 2, pants: 2 }), human(3, 3, { hair: 3, hat: 3, jacket: 3, pants: 3 })];
const longNames = (page, lang) => page.evaluate(l => { const I = window.__bb.I18N[l], all = []; for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) all.push([I.onlineName(a, b).length, a, b]); return all.sort((x, y) => y[0] - x[0]).slice(0, 5).map(([, a, b]) => [a, b]); }, lang);
// the states in order: [name, how to get there from the one before, a button it has]. A guest has his own run (the room is somebody else's), and the screens with no room (connecting, an update is needed) theirs
const onlineStates = (page, mock) => [
  ["online entry", async () => { await tap(page, "home:online"); await waitView(page, "entry"); }, "online:create"],
  ["online joining", async () => { await tap(page, "online:join"); await waitView(page, "joining"); }, "online:go"],
  ["online error", async () => { await page.evaluate(() => window.__bb.joinOnline("AB1")); await waitView(page, "error"); }, "online:back"],
  ["online step 1 (alone)", async () => { await tap(page, "online:back"); await tap(page, "home:online"); await tap(page, "online:create"); await waitView(page, "lobby"); }, "online:invite"],
  ["online step 1 (friends)", async () => { mock.set({ slots: [human(0, 0), ...friends.slice(0, 2), BOT, BOT] }); await page.waitForFunction(() => window.__bb.buttonRects.some(r => r.id === "online:faces")); }, "online:start"],
  ["online step 2 (owner)", async () => { await tap(page, "online:faces"); await page.waitForFunction(() => window.__bb.online.step === "waiting"); await page.waitForFunction(() => window.__bb.slotPictures.length > 0); }, "online:start"],
  ["online step 2 (owner, locked)", async () => { mock.set({ locked: true }); await page.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "online:slot:0")); await frames(page); }, "online:lock"]
];
// a run: "owner" (the states above), "guest" (his waiting screen), "other" (a room that never answers: connecting; a server that needs a newer game: the error with Update now)
async function onlineRun(browser, ctxOpts, query, sizes, lang, kind) {
  const context = await browser.newContext(ctxOpts), page = await context.newPage(), fails = [];
  let cases = 0, buttons = 0, hello = "silent";
  try {
    const mock = await mockServer(page, kind === "guest" ? { slots: [human(0, 0), human(5, 7), human(6, 6), BOT, BOT], slot: 1, owner: 0, step: "waiting" } : { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0, onHello: kind === "other" ? ws => { if (hello === "update") ws.send(JSON.stringify({ type: "updateRequired", protocol: 1 })); } : null });
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query, lang });
    await page.waitForFunction(() => window.__bb.artInfo.done);
    const audit = async (name, id) => {
      for (const sz of sizes) {
        await resize(page, sz); await drawnOnline(page); await frames(page);
        const r = await page.evaluate(auditAll, [[lang], { name: `${sz.join("×")} | ${name}`, mode: "online", id }]);
        cases += r.cases; buttons += r.buttons; fails.push(...r.fails);
      }
    };
    if (kind === "guest") {
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "lobby");
      await page.waitForFunction(() => window.__bb.slotPictures.length > 0);
      await audit("online step 2 (guest)", "online:leave");
    } else if (kind === "other") {
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "connecting");
      await audit("online connecting", "online:back");
      hello = "update";
      await tap(page, "online:back"); await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "error");
      await audit("online update required", "online:update");
    } else {
      const names = await longNames(page, lang);
      for (const [name, go, id] of onlineStates(page, mock)) { await go(); await audit(name, id); }
      mock.set({ slots: names.slice(0, 4).map(([a, b], i) => human(a, b, { hair: i, hat: i, jacket: i, pants: i })).concat([BOT]), locked: false });
      await page.waitForFunction(n => window.__bb.hudRects.some(r => r.id === "online:slot:0" && r.text === window.__bb.I18N[window.__bb.lang].onlineName(n[0], n[1])), names[0]);
      await audit("online step 2 (the longest names)", "online:start");
    }
    expect(errors).toEqual([]);
  } finally { await context.close(); }
  return { fails, cases, buttons };
}
for (const [label, ctxOpts, query, sizes] of VARIANTS.filter(v => !/pixel/.test(v[0]))) {
  test(`SPEC-064 AC 7: the online screens' buttons fit their text, stay inside their cards and never overlap (${label})`, async ({ browser }) => {
    test.setTimeout(300_000);
    const fails = [];
    let cases = 0;
    for (const lang of LANGS) for (const kind of ["owner", "guest", "other"]) {
      const r = await onlineRun(browser, ctxOpts, query, sizes, lang, kind);
      cases += r.cases; fails.push(...r.fails);
    }
    report("online " + label, fails);
    expect(cases, "online screens drawn").toBeGreaterThan(60);
    expect(fails, table(fails)).toEqual([]);
  });
}

// ---------- AC 1: the hero of a slot is centred in its picture area at every pixel ratio ----------
for (const [where, view, query] of [["phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1"], ["desktop", { viewport: { width: 1280, height: 720 } }, ""]]) for (const ratio of [1, 1.25, 1.5, 2, 3]) {
  test(`SPEC-064 AC 1: the kid's hero is centred in the picture area of his slot, never over the name band (${where}, pixel ratio ${ratio})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ ...view, deviceScaleFactor: ratio }), page = await context.newPage();
    try {
      const looks = [[8, 5], [9, 13], [3, 14], [6, 5], [10, 13]].map(([hat, jacket], i) => ({ hair: i, hat, jacket, pants: i }));   // the tallest: top hat, viking horns, crown, kitty ears, pirate hat, and the capes (Superhero, Magic cape, Detective coat)
      await mockServer(page, { slots: looks.map((l, i) => human(i, i + 1, l)), slot: 1, owner: 0, step: "waiting" });
      await setUrl(page, MOCK);
      await openGame(page, { query });
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "lobby");
      await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
      await drawnOnline(page); await frames(page);
      const found = await page.evaluate(() => {
        const b = window.__bb, cv = document.getElementById("game"), g = cv.getContext("2d"), k = cv.width / b.uiSize.w, out = [];
        b.drawNow();
        for (let i = 0; i < 5; i++) {
          const pic = b.hudRects.find(h => h.id === "online:slotpic:" + i), name = b.hudRects.find(h => h.id === "online:slot:" + i);
          const x0 = Math.round(pic.x * k), y0 = Math.round(pic.y * k), w = Math.round(pic.w * k), h = Math.round(pic.h * k), px = g.getImageData(x0, y0, w, h).data;
          const o0 = (h - 1) * w * 4, bg = [px[o0], px[o0 + 1], px[o0 + 2]];   // the card's own colour: the bottom corner of the picture area is empty (its top corner can be the card's line; the ruled paper shows through the card a little: only strong ink counts)
          let minX = w, minY = h, maxX = -1, maxY = -1;
          const xa = Math.max(0, Math.floor((pic.fig.x - pic.x) * k) - 2), xb = Math.min(w, Math.ceil((pic.fig.x + pic.fig.w - pic.x) * k) + 2);   // (the box's columns: the corners of the area can be the card's line)
          for (let y = 0; y < h; y++) for (let x = xa; x < xb; x++) {
            const o = (y * w + x) * 4;
            if (Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 200) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
          }
          out.push({ i, hero: pic.hero, pic: { x: pic.x, y: pic.y, w: pic.w, h: pic.h }, fig: pic.fig, name: { y: name.y }, ink: maxX < 0 ? null : { x: pic.x + minX / k, y: pic.y + minY / k, w: (maxX - minX + 1) / k, h: (maxY - minY + 1) / k } });
        }
        return out;
      });
      const problems = [];
      for (const q of found) {
        if (!q.hero) { problems.push(`slot ${q.i}: no hero picture`); continue; }
        if (!q.ink) { problems.push(`slot ${q.i}: nothing drawn in the picture area`); continue; }
        const dx = Math.abs(q.ink.x + q.ink.w / 2 - (q.pic.x + q.pic.w / 2)), fx = Math.abs(q.fig.x + q.fig.w / 2 - (q.pic.x + q.pic.w / 2)), fy = Math.abs(q.fig.y + q.fig.h / 2 - (q.pic.y + q.pic.h / 2));
        if (dx > 2) problems.push(`slot ${q.i}: the hero is ${dx.toFixed(1)} px off the centre of the picture area`);
        if (fx > 1 || fy > 1) problems.push(`slot ${q.i}: the drawn box is off the centre by ${fx.toFixed(1)}, ${fy.toFixed(1)}`);
        const e = 1.5;   // UI px of margin for the picture's soft edge
        if (q.ink.x < q.fig.x - e || q.ink.y < q.fig.y - e || q.ink.x + q.ink.w > q.fig.x + q.fig.w + e || q.ink.y + q.ink.h > q.fig.y + q.fig.h + e) problems.push(`slot ${q.i}: the hero leaves the box it is drawn in (ink ${JSON.stringify(q.ink)}, box ${JSON.stringify(q.fig)})`);
        const dy = Math.abs(q.ink.y + q.ink.h / 2 - (q.fig.y + q.fig.h / 2));
        if (dy > q.fig.h * 0.06) problems.push(`slot ${q.i}: the hero is ${dy.toFixed(1)} px off the vertical centre of his box (ink ${q.ink.y.toFixed(1)}–${(q.ink.y + q.ink.h).toFixed(1)}, box ${q.fig.y.toFixed(1)}–${(q.fig.y + q.fig.h).toFixed(1)})`);
        if (q.ink.y < q.fig.y + 1 || q.ink.x < q.fig.x + 1 || q.ink.x + q.ink.w > q.fig.x + q.fig.w - 1) problems.push(`slot ${q.i}: the hero is cut by the edge of his picture (ink ${JSON.stringify(q.ink)}, box ${JSON.stringify(q.fig)})`);
        if (q.fig.y + q.fig.h > q.name.y) problems.push(`slot ${q.i}: the drawn box reaches the name band`);
      }
      if (process.env.HERO_SHOT) await page.screenshot({ path: `${process.env.HERO_SHOT}/hero-${where}-${ratio}.png` });
      expect(problems, `pixel ratio ${ratio}`).toEqual([]);
    } finally { await context.close(); }
  });
}
