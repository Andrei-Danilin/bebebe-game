// SPEC-076 AC 10–15 (step 5): the sticker album — a tab of the Character screen with one page per world: the red dot of a new find, paging by keys, pad and swipe, the page of the world played last first, a found sticker and a
// silhouette, a sticker shown big, the stamp of a full page (and the event albumPageDone once), a page of a world the Full game opens (🎁) and of one the progress keeps shut, the line on the Progress page, the Back paths.
const { test, expect } = require("./pw");
const { openGame, frames, padPress, softly, stubPads, storedSave, giveFinds: give } = require("./helpers");

const album = page => page.evaluate(() => window.__bb.albumInfo);
const key = async (page, k) => { await page.keyboard.press(k); await frames(page); };
const openTab = async (page, tab = "album") => { await page.evaluate(t => { window.__bb.resetMenus(); window.__bb.openShop("home", t); }, tab); await frames(page); };
const tapSlot = async (page, i) => { await page.evaluate(k => window.__bb.tapButton(k), "album:slot:" + i); await frames(page); };

test("the dot shows after a find and goes away when the album opens", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.resetMenus(); window.__bb.mode = "home"; });
  await frames(page);
  expect((await album(page)).dots, "no find: no dot").toEqual([]);
  await give(page, ["park-3"]);
  await frames(page);
  expect((await album(page)).dots, "the Character button shows it").toEqual(["home:shop"]);
  await openTab(page, "progress");
  expect((await album(page)).dots.sort(), "the Progress tab and the Album button (a new sticker)").toEqual(["progress:album:open", "tab:progress"]);
  await page.evaluate(() => window.__bb.tapButton("progress:album:open"));
  await frames(page);
  const a = await album(page);
  expect([a.page, a.dots], "the album opens, the dot is gone").toEqual([0, []]);
  expect((await storedSave(page)).progress.seen.albumAt, "seen, and saved").toMatch(/^\d{4}-\d\d-\d\dT/);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await frames(page);
  expect((await album(page)).dots, "home: no dot either").toEqual([]);
  await give(page, ["park-6"], new Date(Date.now() + 5000).toISOString());   // a find after it was seen
  await frames(page);
  expect((await album(page)).dots).toEqual(["home:shop"]);
  expect(errors).toEqual([]);
});

test("the Progress page has the buttons 'Album: n / 36' and 'Secrets: n / 12' and they open the album", async ({ page }) => {
  const errors = await openGame(page);
  await give(page, ["park-3", "field-6", "winter-18"]);
  await openTab(page, "progress");
  const line = await page.evaluate(() => window.__bb.buttonRects.find(r => r.id === "progress:album:open"));
  expect(line.text).toContain("Album: 3 / 36");
  await page.evaluate(() => window.__bb.tapButton("progress:album:open"));
  await frames(page);
  expect(await page.evaluate(() => window.__bb.shopTab)).toBe("album");
  expect(errors).toEqual([]);
});

test("seven pages — one per world, then the Book of secrets: ← → turn them (the first and last hand on to the next tab), the page of the world played last opens first", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.progress.lastWorld = "city"; });
  await openTab(page);
  expect((await album(page)).world, "the last world played").toBe("city");
  await key(page, "ArrowRight");
  expect((await album(page)).world).toBe("school");
  await key(page, "ArrowLeft"); await key(page, "ArrowLeft"); await key(page, "ArrowLeft");
  expect((await album(page)).world).toBe("park");
  await key(page, "ArrowLeft");
  expect(await page.evaluate(() => window.__bb.shopTab), "← on the first page: the view before").toBe("progress");
  await page.evaluate(() => { window.__bb.progress.lastWorld = "winter"; });
  await openTab(page);
  expect((await album(page)).world).toBe("winter");
  await key(page, "ArrowRight");
  expect((await album(page)).kind, "after the six worlds: the Book of secrets").toBe("secrets");
  await key(page, "ArrowRight");
  expect(await page.evaluate(() => window.__bb.shopTab), "→ on the last page: the next tab").toBe("items");
  expect(errors).toEqual([]);
});

test("a swipe and the pad (D-pad, LB / RB) turn the page; the buttons ◀ ▶ too", async ({ page }) => {
  const errors = await openGame(page);
  await stubPads(page);
  await openTab(page);
  await page.evaluate(() => window.__bb.tapButton("album:next")); await frames(page);
  expect((await album(page)).page).toBe(1);
  await page.evaluate(() => window.__bb.tapButton("album:prev")); await frames(page);
  expect((await album(page)).page).toBe(0);
  // a swipe to the left: the next page; to the right: the one before
  const box = await page.evaluate(() => { const r = document.getElementById("game").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const swipe = async dx => { await page.mouse.move(box.x + box.w / 2, box.y + box.h * 0.6); await page.mouse.down(); await page.mouse.move(box.x + box.w / 2 + dx, box.y + box.h * 0.6, { steps: 4 }); await page.mouse.up(); await frames(page); };
  await swipe(-200);
  expect((await album(page)).page, "swiped left").toBe(1);
  await swipe(200);
  expect((await album(page)).page, "swiped right").toBe(0);
  await padPress(page, 15);
  expect((await album(page)).page, "D-pad right").toBe(1);
  await padPress(page, 5);
  expect((await album(page)).page, "RB").toBe(2);
  await padPress(page, 4);
  await padPress(page, 14);
  expect((await album(page)).page, "LB, D-pad left").toBe(0);
  expect(errors).toEqual([]);
});

test("a found sticker is drawn with its picture, a missing one is a silhouette with 'Level n' under it; the slots are the six of the world", async ({ page }) => {
  const errors = await openGame(page);
  await give(page, ["park-3", "park-12"]);
  await page.evaluate(() => window.__bb.resetArtUse());
  await openTab(page);
  await page.waitForFunction(() => window.__bb.artUse.sticker_park_3 > 0, null, { timeout: 20000 });
  const a = await album(page);
  expect(a.slots.map(s => [s.id, s.level, s.found])).toEqual([["park-3", 3, true], ["park-6", 6, false], ["park-9", 9, false], ["park-12", 12, true], ["park-15", 15, false], ["park-18", 18, false]]);
  expect([a.count, a.total, a.full]).toEqual([2, 6, false]);
  const used = await page.evaluate(() => window.__bb.artUse);
  expect(used.sticker_park_12, "the found sticker's own picture").toBeGreaterThan(0);
  expect(used.sticker_park_6, "a missing one is not drawn as a picture").toBeUndefined();
  const labels = await page.evaluate(() => window.__bb.hudRects.filter(r => r.id.startsWith("album:label:")).map(r => r.text));
  expect(labels).toEqual(["Ladybug", "Level 6", "Level 9", "Happy snail", "Level 15", "Level 18"]);
  expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "album:title").text)).toBe("Park  2 / 6");
  expect(errors).toEqual([]);
});

test("a tap shows a sticker big: a found one with its name, a missing one with where it hides; Back closes it, then goes back", async ({ page }) => {
  const errors = await openGame(page);
  await give(page, ["park-3"]);
  await openTab(page);
  await tapSlot(page, 0);
  let a = await album(page);
  expect([a.big, a.bigFound, a.bigText]).toEqual([0, true, "Park · Level 3"]);
  expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "album:bigTitle").text), "its name").toBe("Ladybug");
  await page.evaluate(() => window.__bb.goBack()); await frames(page);
  expect((await album(page)).big, "Back closes the big view").toBeNull();
  expect(await page.evaluate(() => window.__bb.mode)).toBe("shop");
  await tapSlot(page, 1);
  a = await album(page);
  expect([a.big, a.bigFound, a.bigText]).toEqual([1, false, "Hidden on level 6 of Park. Look around!"]);
  await page.evaluate(() => window.__bb.tapButton("album:close")); await frames(page);
  expect((await album(page)).big).toBeNull();
  await page.evaluate(() => window.__bb.goBack()); await frames(page);
  expect(await page.evaluate(() => window.__bb.mode), "the second Back leaves the Character screen").toBe("home");
  expect(errors).toEqual([]);
});

test("keyboard and pad: ↑ ↓ move the ring over the six slots, Enter / A show one big, Enter / Escape close it", async ({ page }) => {
  const errors = await openGame(page);
  await stubPads(page);
  await give(page, ["park-3"]);
  await openTab(page);
  await key(page, "Enter");
  expect((await album(page)).big, "Enter with no ring: the first slot").toBe(0);
  await key(page, "Enter");
  expect((await album(page)).big).toBeNull();
  await key(page, "ArrowDown"); await key(page, "ArrowDown");
  const a = await album(page);
  expect([a.ring, a.focus], "the ring went over the slots").toEqual([true, 1]);
  await key(page, "Enter");
  expect((await album(page)).big).toBe(1);
  await key(page, "Escape");
  expect((await album(page)).big, "Escape closes the big view").toBeNull();
  await key(page, "ArrowUp");
  expect((await album(page)).focus).toBe(0);
  await padPress(page, 13);
  expect((await album(page)).focus, "the D-pad down moves the ring").toBe(1);
  await padPress(page, 0);
  expect((await album(page)).big, "A shows it").toBe(1);
  await padPress(page, 1);
  expect((await album(page)).big, "B closes it").toBeNull();
  await padPress(page, 1);
  expect(await page.evaluate(() => window.__bb.mode), "B again goes back").toBe("home");
  expect(errors).toEqual([]);
});

test("a full page gets the stamp 'Complete!' and 'New in the wardrobe!'; the event albumPageDone is logged once per world", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
  const found = async ids => page.evaluate(async ids => { const m = await import("./src/client/finds.js"); for (const id of ids) m.foundFind(id); }, ids);
  await found(["park-3", "park-6", "park-9", "park-12", "park-15"]);
  expect(await page.evaluate(() => window.__bb.events.filter(e => e.type === "albumPageDone").length), "five of six: not yet").toBe(0);
  await found(["park-18"]);
  await found(["park-18", "park-3"]);                                            // the same stickers again: nothing new
  await found(["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"]);
  const done = await page.evaluate(() => window.__bb.events.filter(e => e.type === "albumPageDone").map(e => e.world));
  expect(done, "once per world").toEqual(["park", "field"]);
  await page.evaluate(() => { window.__bb.mode = "home"; });
  await openTab(page);
  const a = await album(page);
  expect([a.full, a.count]).toEqual([true, 6]);
  const texts = await page.evaluate(() => window.__bb.hudRects.filter(r => r.id === "album:done" || r.id === "album:new").map(r => r.text));
  expect(texts).toEqual(["New in the wardrobe!", "Complete!"]);
  expect(errors).toEqual([]);
});

test("a page filled with no pickup (a merge, a code, a restored copy) has the stamp, and fullPages() lists it: the stamp comes from the save, not from an event", async ({ page }) => {
  const errors = await openGame(page);
  await give(page, ["park-3", "park-6", "park-9", "park-12", "park-15"]);
  expect(await page.evaluate(() => window.__bb.finds.full), "five of six").toEqual([]);
  await give(page, ["park-18"]);
  expect(await page.evaluate(() => [window.__bb.finds.full, window.__bb.events.filter(e => e.type === "albumPageDone").length]), "the log has no line: nothing was picked up").toEqual([["park"], 0]);
  await openTab(page);
  expect((await album(page)).full).toBe(true);
  expect(await page.evaluate(() => window.__bb.hudRects.filter(r => r.id === "album:done" || r.id === "album:new").map(r => r.text))).toEqual(["New in the wardrobe!", "Complete!"]);
  expect(errors).toEqual([]);
});

test("a world the Full game opens shows silhouettes with the 🎁 and opens the Full game card; a world the progress keeps shut says what to finish", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.setProgress(null); window.__bb.CFG.MONETIZATION.enforce = true; });
  try {
    await openTab(page);
    await key(page, "ArrowRight");
    const a = await album(page);
    expect([a.world, a.closed], "the Field is shut by the purchase").toEqual(["field", "purchase"]);
    expect(await page.evaluate(() => window.__bb.hudRects.filter(r => r.id.startsWith("album:label:")).length), "🎁 instead of level numbers").toBe(0);
    await tapSlot(page, 0);
    expect(await page.evaluate(() => !!document.getElementById("fullgame")), "the Full game card").toBe(true);
    expect((await album(page)).big, "no sticker big").toBeNull();
    await page.click("#fullgame [data-act=close]");
    await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = false; });
    await openTab(page);
    await key(page, "ArrowRight");
    const b = await album(page);
    expect([b.world, b.closed], "the Field is shut by the progress").toEqual(["field", "locked"]);
    expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "album:lock").text)).toBe(await page.evaluate(async () => (await import("./src/client/menus.js")).lockedText("field")));
    await tapSlot(page, 1);
    expect((await album(page)).bigText, "a tap still says where it hides").toBe("Hidden on level 6 of Football field. Look around!");
  } finally { await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = false; }); }
  expect(errors).toEqual([]);
});

// ---------- SPEC-077 AC 16: the Book of secrets ----------
const secretsOf = ids => page => page.evaluate(ids => { const b = window.__bb; for (const k of Object.keys(b.progress.secrets)) delete b.progress.secrets[k]; for (const id of ids) b.progress.secrets[id] = new Date(Date.now() - 6e4).toISOString(); b.progress.seen.albumAt = new Date().toISOString(); }, ids);
const book = async (page, ids = []) => { await secretsOf(ids)(page); await openTab(page); await page.evaluate(() => window.__bb.showAlbumPage(window.__bb.WORLDS.length)); await frames(page); return album(page); };

test("the Book of secrets: the last page, 'Book of secrets  n / 12', twelve cards of the list; found ones are told from missing ones", async ({ page }) => {
  const errors = await openGame(page);
  const a = await book(page, ["sleepy", "goal"]);
  expect([a.kind, a.count, a.total, a.slots.length]).toEqual(["secrets", 2, 12, 12]);
  expect(a.slots.filter(s => s.found).map(s => s.id)).toEqual(["sleepy", "goal"]);
  expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "album:title").text)).toBe("Book of secrets  2 / 12");
  expect(await page.evaluate(() => window.__bb.hudRects.filter(r => /^album:label:/.test(r.id)).map(r => r.text))).toEqual(await page.evaluate(() => window.__bb.CFG.SECRETS.list.map(s => { const I = window.__bb.I18N.en, f = ["sleepy", "goal"].includes(s.id); return f ? I.secretName[s.id] : I.secretHint[s.id]; })));
  expect(await page.evaluate(() => window.__bb.textOverflows), "every text fits").toEqual([]);
  expect(errors).toEqual([]);
});

test("a found card shown big: its name and what happened; a missing one: the '?' card with the hint; Escape closes it", async ({ page }) => {
  const errors = await openGame(page);
  await book(page, ["goal"]);
  await tapSlot(page, 7);
  let a = await album(page);
  expect([a.big, a.bigFound, a.bigText]).toEqual([7, true, "The ball is in the net!"]);
  await key(page, "Escape");
  expect((await album(page)).big, "closed").toBeNull();
  await tapSlot(page, 6);
  a = await album(page);
  expect([a.big, a.bigFound, a.bigText]).toEqual([6, false, "Splash through many puddles"]);
  expect(errors).toEqual([]);
});

test("a secret of a world the Full game opens shows the 🎁 and its tap opens the Full game card; one of any world is a normal card", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; });
  const a = await book(page, []);
  expect(a.slots.filter(s => s.gift).map(s => s.id), "the world secrets of the closed worlds").toEqual(["goal", "icecream", "statues", "surf", "snowdad"]);
  await tapSlot(page, 7);
  expect(await page.evaluate(() => !!document.getElementById("fullgame")), "the Full game card").toBe(true);
  expect((await album(page)).big, "and no card big").toBeNull();
  await page.click("#fullgame [data-act=close]");
  await tapSlot(page, 0);
  expect((await album(page)).big, "an any-world secret opens its card").toBe(0);
  expect(errors).toEqual([]);
});

test("the twelve cards are lazy: none is resident (the sprites at home do not grow); the Book's art list asks only for what it draws", async ({ page }) => {
  const errors = await openGame(page);
  const r = await page.evaluate(() => ({ resident: window.__bb.ART_RESIDENT.filter(n => /^secret_|^ui_secrets$/.test(n)), all: window.__bb.ART_NAMES.filter(n => /^secret_/.test(n)).length }));
  expect(r.resident, "nothing of the secrets is resident").toEqual([]);
  expect(r.all, "the twelve cards and the '?' card are known").toBe(13);
  expect(errors).toEqual([]);
});

// SPEC-080: the Album tab turns on swipes (a press waits for its release, `ui.mapSwipe`), and OK, a button with no id of its own, was never pressed there: the release matched the button by id (undefined)
const okCentre = page => page.evaluate(() => {
  const b = window.__bb, q = b.buttonRects.find(r => r.id === "closeShop"), c = document.getElementById("game").getBoundingClientRect(), u = b.uiSize;
  return q ? { x: c.left + (q.x + q.w / 2) * c.width / u.w, y: c.top + (q.y + q.h / 2) * c.height / u.h } : null;
});
for (const [name, size, query] of [["desktop", { width: 1400, height: 930 }, ""], ["phone 667", { width: 667, height: 375 }, "?phone=1"]]) {
  test(`the Album's OK closes the Character screen: a world page, a full page, the Book, by mouse and Escape (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openGame(page, { query });
    const cases = [["one find", ["park-3"], 0], ["a full page", ["park-3", "park-6", "park-9", "park-12", "park-15", "park-18"], 0], ["the Book", [], 6]];
    const soft = softly();
    for (const [what, finds, pg] of cases) {
      for (const how of ["mouse", "Escape"]) {
        await page.evaluate(() => window.__bb.resetMenus());
        await give(page, finds);
        await openTab(page);
        await page.evaluate(n => window.__bb.showAlbumPage(n), pg);
        await frames(page);
        const at = await okCentre(page);
        soft(at, `${what}: OK is drawn`).not.toBeNull();
        if (how === "mouse" && at) await page.mouse.click(at.x, at.y); else await page.keyboard.press("Escape");
        await frames(page);
        soft(await page.evaluate(() => window.__bb.mode), `${what}/${how}: the screen it closes to`).toBe("home");
      }
    }
    soft.done();
    expect(errors).toEqual([]);
  });
}

// SPEC-081 AC 2: the ru "Плюх-вечеринка" is one long hyphenated word and ran past its card; the notes now break after a hyphen
test("the Book's card names fit their cells on a phone (667×375, ru)", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openGame(page, { query: "?phone=1" });
  try {
    await page.evaluate(() => { window.__bb.setLang("ru"); window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });   // (CI's wider fonts: the margin every fit test keeps)
    await book(page, await page.evaluate(() => window.__bb.CFG.SECRETS.list.map(s => s.id)));
    const r = await page.evaluate(() => { const b = window.__bb, i = b.CFG.SECRETS.list.findIndex(s => s.id === "puddles"); return { over: b.textOverflows, puddles: b.hudRects.find(h => h.id === `album:label:${i}`).rows }; });
    expect(r.over, "no card name is wider than its cell").toEqual([]);
    expect(r.puddles, "the long word breaks after its hyphen").toEqual(["Плюх-", "вечеринка"]);
  } finally { await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; window.__bb.setLang("en"); }); }
  expect(errors).toEqual([]);
});

// ---------- SPEC-089: no Album tab (the Album is a view of Progress, opened by two buttons), a centred title on the big card, room for the portrait ----------
const SIZES = [["1280×720", { width: 1280, height: 720 }, ""], ["667×375", { width: 667, height: 375 }, "?phone=1"]];
const btn = (page, id) => page.evaluate(id => window.__bb.buttonRects.find(r => r.id === id) ?? null, id);
// a picture of one button, as the player sees it (the tabs are paper art: the chosen one is another colour)
const buttonShot = async (page, id) => {
  const clip = await page.evaluate(id => {
    const b = window.__bb, q = b.buttonRects.find(r => r.id === id), c = document.getElementById("game").getBoundingClientRect(), k = c.width / b.uiSize.w;
    return { x: c.left + q.x * k, y: c.top + q.y * k, width: q.w * k, height: q.h * k };
  }, id);
  return page.screenshot({ clip });
};

for (const [name, size, query] of SIZES) {
  test(`the big sticker card and the big secret card centre their title, clear of the ✕ (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openGame(page, { query });
    const soft = softly();
    const cases = [["sticker", async () => { await give(page, ["park-3"]); await openTab(page); await page.evaluate(() => window.__bb.showAlbumSlot(0)); }],
      ["secret", async () => { await secretsOf(["goal"])(page); await openTab(page); await page.evaluate(() => { window.__bb.showAlbumPage(window.__bb.WORLDS.length); window.__bb.showAlbumSlot(7); }); }]];
    for (const [what, open] of cases) {
      await page.evaluate(() => window.__bb.resetMenus());
      await open(); await frames(page);
      const r = await page.evaluate(() => { const b = window.__bb; return { card: b.cardRect, title: b.hudRects.find(h => h.id === "album:bigTitle"), close: b.buttonRects.find(q => q.id === "album:close") }; });
      const mirror = r.card.x + r.card.w - (r.close.x + r.close.w) + r.card.x;   // the ✕ as it would sit at the left edge: its left side
      soft(Math.abs(r.title.x + r.title.w / 2 - (r.card.x + r.card.w / 2)), `${what}: the title's middle is the card's middle`).toBeLessThanOrEqual(2);
      soft(r.title.x + r.title.w, `${what}: the title ends before the ✕`).toBeLessThanOrEqual(r.close.x);
      soft(r.title.x, `${what}: and leaves the same room at the left`).toBeGreaterThanOrEqual(mirror + r.close.w);
    }
    soft.done();
    expect(errors).toEqual([]);
  });

  test(`no Album tab: the Album opens from Progress, and Progress is the chosen tab while it is open (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openGame(page, { query });
    await openTab(page, "progress");
    expect(await page.evaluate(() => window.__bb.buttonRects.filter(q => /^tab:/.test(q.id)).map(q => q.id)), "four tabs").toEqual(["tab:progress", "tab:items", "tab:wardrobe", "tab:upgrades"]);
    const onProgress = await buttonShot(page, "tab:progress");
    await page.evaluate(() => window.__bb.tapButton("progress:album:open")); await frames(page); await frames(page);
    expect(await page.evaluate(() => window.__bb.shopTab), "the Album opened").toBe("album");
    expect(await page.evaluate(() => window.__bb.buttonRects.some(q => q.id === "tab:album")), "still no Album tab").toBe(false);
    expect((await buttonShot(page, "tab:progress")).equals(onProgress), "Progress is drawn as chosen").toBe(true);
    await page.evaluate(() => window.__bb.tapButton("tab:items")); await frames(page); await frames(page);
    expect((await buttonShot(page, "tab:progress")).equals(onProgress), "(and as not chosen on another tab)").toBe(false);
    await page.evaluate(() => window.__bb.tapButton("tab:progress")); await frames(page);
    await page.evaluate(() => window.__bb.openShop("home", "album")); await frames(page);
    await page.evaluate(() => window.__bb.tapButton("tab:progress")); await frames(page);
    expect(await page.evaluate(() => window.__bb.shopTab), "pressing Progress in the Album goes back to the Progress page").toBe("progress");
    expect(errors).toEqual([]);
  });

  test(`Progress: the portrait card has a gap below the tab row, the head has room in the picture, the name stays in the card (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openGame(page, { query });
    await openTab(page, "progress"); await frames(page); await frames(page);
    const r = await page.evaluate(() => {
      const b = window.__bb, u = b.uiSize, tab = b.buttonRects.find(q => q.id === "tab:progress"), I = b.progressInfo;
      return { card: I.card, tabBottom: tab.y + tab.h, gap: b.CFG.BTN.gap * (b.phone ? u.w / u.cssW : 1), head: b.portraitHeadroom(), name: b.hudRects.find(h => h.id === "progress:name"), pv: I.preview };
    });
    expect(r.card.y - r.tabBottom, "the card is the gap below the tab row at least").toBeGreaterThanOrEqual(r.gap - 0.01);
    expect(r.head, "the cap's top is at least 6 % of the picture's height below its top").toBeGreaterThanOrEqual(0.06);
    expect(r.head, "and the figure is not shrunk to nothing").toBeLessThanOrEqual(0.25);
    expect([r.name.y >= r.pv.y + r.pv.h, r.name.y + r.name.h <= r.card.y + r.card.h, r.name.x >= r.card.x, r.name.x + r.name.w <= r.card.x + r.card.w], "the name is under the picture, inside the card").toEqual([true, true, true, true]);
    expect(errors).toEqual([]);
  });

  test(`Album and Secrets on Progress open the page of the world played last and the Book of secrets; the new dot goes to the one that leads to what is new (${name})`, async ({ page }) => {
    await page.setViewportSize(size);
    const errors = await openGame(page, { query });
    const dots = async () => (await album(page)).dots.filter(id => id !== "tab:wardrobe").sort();   // (a new secret also earns an accessory: the Wardrobe's own dot)
    await give(page, ["park-3", "field-6"]); await secretsOf(["sleepy", "goal", "dizzy"])(page);
    await page.evaluate(() => { window.__bb.progress.seen.albumAt = new Date().toISOString(); });   // (all seen)
    await openTab(page, "progress");
    const [a, s] = [await btn(page, "progress:album:open"), await btn(page, "progress:secrets:open")];
    expect([a.text, s.text], "the counts").toEqual([expect.stringContaining("Album: 2 / 36"), expect.stringContaining("Secrets: 3 / 12")]);
    expect(await dots(), "nothing new: no dot").toEqual([]);
    await page.evaluate(() => { window.__bb.progress.lastWorld = "city"; });
    await page.evaluate(() => window.__bb.tapButton("progress:album:open")); await frames(page);
    expect([(await album(page)).kind, (await album(page)).world, await page.evaluate(() => window.__bb.shopTab)], "Album: the page of the world played last").toEqual(["world", "city", "album"]);
    await openTab(page, "progress");
    await page.evaluate(() => window.__bb.tapButton("progress:secrets:open")); await frames(page);
    expect([(await album(page)).kind, await page.evaluate(() => window.__bb.shopTab)], "Secrets: the Book of secrets").toEqual(["secrets", "album"]);
    // a new secret: the dot on Progress and on Secrets; a new sticker (later): on Progress and on Album
    await page.evaluate(() => { const b = window.__bb; b.progress.seen.albumAt = new Date(Date.now() - 10_000).toISOString(); b.progress.secrets.surf = new Date(Date.now() - 5000).toISOString(); });
    await openTab(page, "progress");
    expect(await dots(), "a new secret").toEqual(["progress:secrets:open", "tab:progress"]);
    await page.evaluate(() => { const b = window.__bb; b.progress.finds["park-6"] = new Date(Date.now() - 2000).toISOString(); });
    await frames(page);
    expect(await dots(), "a new sticker").toEqual(["progress:album:open", "tab:progress"]);
    await page.evaluate(() => window.__bb.tapButton("progress:album:open")); await frames(page);
    expect(await dots(), "the Album seen: no dot").toEqual([]);
    expect(errors).toEqual([]);
  });
}

// SPEC-089: the Album is no tab of the row, but the keys and the pad still walk from Progress into it, through its pages and the Book, and on to Items
test("← → and the D-pad go from Progress into the Album, through its pages to the Book of secrets, and on to Items; ← goes back the same way", async ({ page }) => {
  const errors = await openGame(page);
  await stubPads(page);
  await page.evaluate(() => { window.__bb.progress.lastWorld = "park"; });
  for (const [how, forward, back] of [["keyboard", () => key(page, "ArrowRight"), () => key(page, "ArrowLeft")], ["gamepad", () => padPress(page, 15), () => padPress(page, 14)]]) {
    await openTab(page, "progress");
    await forward();
    expect([await page.evaluate(() => window.__bb.shopTab), (await album(page)).page], `${how}: → from Progress opens the Album on its first page`).toEqual(["album", 0]);
    for (let i = 0; i < 6; i++) await forward();
    expect([(await album(page)).kind, (await album(page)).page], `${how}: six more → reach the Book of secrets`).toEqual(["secrets", 6]);
    await forward();
    expect(await page.evaluate(() => window.__bb.shopTab), `${how}: → on the Book: Items`).toBe("items");
    await back();
    expect([await page.evaluate(() => window.__bb.shopTab), (await album(page)).kind], `${how}: ← from Items: the Album`).toEqual(["album", "world"]);
  }
  expect(errors).toEqual([]);
});
