// SPEC-029 / SPEC-126 / SPEC-128: Dad starts with 5 hearts (one fewer on every ordinary level) and the tutorial — after the intro comic on the first launch a choice:
// a playable lesson of seven steps, or the sixteen pictures and then the offer of the lesson; then the "You're ready!" page; Skip, Practice and Pictures on "How to play".
// The lesson's rules are tested in tests/core/practice.test.mjs.
// Logic-only tests use a shared sim page; the first-launch tests open their own rendered page (the intro opens in frame()).
const base = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { expect } = base;
const fs = require("fs");
const path = require("path");
const { openGame, frames, sharedPage, resetGame, softly, putOldSave, storedSave, reloadGame, stubPads, padPress, winLesson, step, stepTo } = require("./helpers");

// a shared sim page (logic) and a shared rendered page (desktop, then phone); order: sim and fresh-page tests first, the rendered
// shared-page tests last (a rendered page left open slows every other test)
const sharedSim = sharedPage(), sharedDesk = sharedPage();
const fixture = (shared, key, opts) => async ({ browser }, use) => {
  const s = await shared.get(browser, key, { viewport: { width: 960, height: 640 } }, p => openGame(p, opts));
  await resetGame(s.page);
  const cfg = await s.page.evaluate(() => JSON.stringify(window.__bb.CFG));
  await use(s.page);
  expect(s.errors.splice(0)).toEqual([]);
  expect(await s.page.evaluate(() => JSON.stringify(window.__bb.CFG)), "the test restores every CFG value it changed").toBe(cfg);
};
// the phone page shares sharedDesk (one rendered page at a time): its tests come after the desktop ones
const fixtureOn = (shared, key, ctx, opts) => async ({ browser }, use) => {
  const s = await shared.get(browser, key, ctx, p => openGame(p, opts));
  await resetGame(s.page);
  const cfg = await s.page.evaluate(() => JSON.stringify(window.__bb.CFG));
  await use(s.page);
  expect(s.errors.splice(0)).toEqual([]);
  expect(await s.page.evaluate(() => JSON.stringify(window.__bb.CFG)), "the test restores every CFG value it changed").toBe(cfg);
};
const test = base.test.extend({ simPage: fixture(sharedSim, "sim", { sim: true }), desk: fixture(sharedDesk, "desk", {}),
  phone: fixtureOn(sharedDesk, "phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, { query: "?phone=1" }) });
test.afterAll(async () => { await sharedSim.close(); await sharedDesk.close(); });

// what the game is showing: the screen, the scene ({ id, page, pages }), the tutorial ({ step, page, game, back }), progress.seen
const state = page => page.evaluate(() => {
  const b = window.__bb;
  return { mode: b.mode, scene: b.scene, tutorial: b.tutorial, seen: { ...b.progress.seen }, players: b.littles.filter(l => l.kind === "player").length, maxHp: b.big.maxHp };
});
const SHEETS = ["a", "b", "c", "d"];
const OLD_STOPS = ["intro", "a", "game1", "b", "c", "d", "game2"];   // what a save may hold: the lesson's own (game1) and the older tutorial's

// ---------- AC 1: Dad starts with 5 hearts — one fewer on every ordinary level, the cap of 12 stays, bosses keep their extras ----------
test("Dad starts with 5 hearts: one fewer on every level", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, C = b.CFG, d = {};
    for (const w of b.WORLDS) d[w] = Array.from({ length: 20 }, (_, i) => b.difficulty(w, i + 1).hearts);
    b.world = "park"; b.level = 1; b.startGame(1);
    const park1 = b.big.maxHp;
    b.world = "park"; b.level = 1; b.resetWorld(1); b.mode = "home";
    return { hp: C.BIG_HP, max: C.BIG_HP_MAX, per: C.HP_LEVELS_PER_HEART, perWorld: C.HP_PER_WORLD, diff: C.WORLD_DIFFICULTY, d, park1,
      worlds: b.WORLDS, bosses: Object.fromEntries(b.WORLDS.map(w => [w, b.bossFor(w, 20)])) };
  });
  expect([r.hp, r.max, r.per, r.perWorld]).toEqual([5, 12, 4, 1]);
  // the four pinned levels (spec): Park 1, Park 20 (boss + 2), Field 1, School 20 (the grumpiest dad + 3, his base at the cap)
  expect([r.d.park[0], r.d.park[19], r.d.field[0], r.d.school[19]]).toEqual([5, 11, 6, 15]);
  expect(r.park1, "the game starts Park 1 with 5").toBe(5);
  // every ordinary level: the old count (6 + one per 4 levels + the world's difficulty) minus one, never above 12
  const soft = softly();
  for (const w of r.worlds) for (let n = 1; n <= 20; n++) {
    const old = 6 + Math.floor((n - 1) / 4) + r.diff[w], extra = r.bosses[w] && n === 20 ? (w === "school" ? 3 : 2) : 0;
    soft(r.d[w][n - 1], `${w} ${n}`).toBe(Math.min(12, old - 1) + extra);
  }
  soft.done();
});

// ---------- SPEC-126 AC 1: the first launch — intro comic → the lesson → the "ready" page → the Park map with level 1 ----------
test("first launch: the intro comic, the choice, Play: the lesson, the ready page, then the Park map with level 1", async ({ page }) => {
  const errors = await openGame(page, { intro: true, tutorial: true });   // the helpers skip both; this test is the first launch
  await page.waitForFunction(() => window.__bb.artInfo.done);
  await frames(page);
  let s = await state(page);
  expect([s.mode, s.scene && s.scene.id, s.tutorial]).toEqual(["scene", "intro", null]);
  await page.keyboard.press("Escape");                   // the intro skipped: the choice
  await frames(page);
  s = await state(page);
  expect([s.mode, s.scene && s.scene.id, s.seen.tutorialPending], "SPEC-049: the stop is in the save").toEqual(["scene", "tutorial_choose", "game1"]);
  await page.keyboard.press("Enter");                    // Play, the first button
  await frames(page);
  s = await state(page);
  expect([s.mode, s.scene, s.players, s.maxHp]).toEqual(["play", null, 1, 6]);
  expect(s.tutorial).toEqual({ step: "game1", page: 0, game: 1, hint: 1, back: "map" });
  expect([s.seen.intro, s.seen.tutorial, s.seen.tutorialPending], "SPEC-049: the stop is in the save").toEqual([true, false, "game1"]);
  await winLesson(page);
  await frames(page);
  s = await state(page);
  expect([s.mode, s.scene, s.tutorial.step, s.seen.tutorial]).toEqual(["scene", { id: "tutorial_ready", page: 0, pages: 1 }, "ready", false]);
  expect(s.seen.tutorialPending, "the last page: nothing is left to finish").toBeUndefined();
  expect(await page.evaluate(() => window.__bb.sceneInfo.caption)).toBe("You're ready! Let's make the dads kind again!");
  await page.keyboard.press("Enter");
  await frames(page);
  s = await state(page);
  expect([s.mode, s.tutorial, s.seen.tutorial]).toEqual(["map", null, true]);
  expect(await page.evaluate(() => { const m = window.__bb.mapInfo; return [m.world, m.sel, m.stops.find(q => q.sel).n]; }), "the Park map, level 1 highlighted").toEqual(["park", 1, 1]);
  // saved: after a reload the game opens on the home screen, no intro and no tutorial
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true && window.__bb.artInfo.done);
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.tutorial, window.__bb.progress.seen.tutorial])).toEqual(["home", null, true]);
  expect(errors).toEqual([]);
});

// ---------- SPEC-049 AC 1: a first-launch tutorial that was left before its end is offered once more ----------
const resumeCard = page => page.evaluate(() => { const el = document.getElementById("tutorialResume"); return el && { text: el.firstChild.firstChild.textContent, buttons: [...el.querySelectorAll("button")].map(b => b.textContent), hl: [...el.querySelectorAll("button")].map(b => b.classList.contains("hl")) }; });
const pendingNow = async page => (await storedSave(page)).progress.seen.tutorialPending;
// the rendered page after a reload: ready, the pictures in, a few frames (the card opens in the frame loop, on the home screen)
async function reloadSettled(page) {
  await reloadGame(page);
  await page.waitForFunction(() => window.__bb.artInfo.done);
  await frames(page); await frames(page);
}
test("a quit first-launch tutorial is offered once more: Yes opens the choice again, it never asks twice", async ({ page }) => {
  const errors = await openGame(page, { intro: true, tutorial: true });
  await page.waitForFunction(() => window.__bb.artInfo.done);
  await frames(page);
  await page.keyboard.press("Escape");                   // the intro skipped → the choice
  await frames(page);
  await page.keyboard.press("Enter");                    // Play → the lesson
  await frames(page);
  expect((await state(page)).tutorial.step).toBe("game1");
  expect(await page.evaluate(() => window.__bb.tapButton("tutorial:skip")), "the corner Skip").toBe(true);
  await frames(page);
  let s = await state(page);
  expect([s.mode, s.seen.tutorial, s.seen.tutorialPending], "left before the end: done for the map, still pending in the save").toEqual(["map", true, "game1"]);
  expect(await pendingNow(page)).toBe("game1");
  // the next launch (the intro is seen, no language question): the card
  await reloadSettled(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("home");
  expect(await resumeCard(page), "the card, the highlight on Yes").toEqual({ text: "Shall we finish learning how to play?", buttons: ["Yes!", "Later"], hl: [true, false] });
  expect(await pendingNow(page), "asked once: the flag is cleared when the card is SHOWN").toBeUndefined();
  await page.keyboard.press("Enter");                    // Yes!
  await frames(page);
  s = await state(page);
  expect([s.mode, s.scene && s.scene.id, s.tutorial && s.tutorial.step, s.seen.tutorialPending], "the choice; the flag is cleared at once").toEqual(["scene", "tutorial_choose", "choose", undefined]);
  expect(await resumeCard(page)).toBe(null);
  expect(await pendingNow(page)).toBeUndefined();
  // leaving it again (the resumed pass is not tracked): never asked twice
  expect(await page.evaluate(() => window.__bb.tapButton("ask:skip"))).toBe(true);
  await frames(page);
  expect((await state(page)).mode).toBe("map");
  await reloadSettled(page);
  expect([await resumeCard(page), await page.evaluate(() => window.__bb.mode), await pendingNow(page)]).toEqual([null, "home", undefined]);
  expect(errors).toEqual([]);
});
test("a reload with the resume card open does not ask again (the flag goes when the card is shown)", async ({ page }) => {
  const errors = await openGame(page, { tutorial: true });
  await page.evaluate(() => { const b = window.__bb; b.progress.seen.intro = true; b.progress.seen.tutorialPending = "b"; b.save.queue(); b.save.flush(); });
  await reloadSettled(page);
  expect((await resumeCard(page)).buttons, "asked").toEqual(["Yes!", "Later"]);
  expect(await pendingNow(page), "the flag is already gone, with the card still open").toBeUndefined();
  await reloadSettled(page);                             // the app closed with the card open
  expect([await resumeCard(page), await page.evaluate(() => window.__bb.mode), await pendingNow(page)], "not asked again").toEqual([null, "home", undefined]);
  expect(errors).toEqual([]);
});
test("the resume card: Later (the button, Escape) clears the flag and leaves the tutorial under How to play → Practice", async ({ page }) => {
  const errors = await openGame(page, { tutorial: true });
  for (const how of ["button", "Escape"]) {
    await page.evaluate(() => { const b = window.__bb; b.progress.seen.intro = true; b.progress.seen.tutorialPending = "c"; b.save.queue(); b.save.flush(); });
    await reloadSettled(page);
    expect((await resumeCard(page)).buttons, `${how}: asked`).toEqual(["Yes!", "Later"]);
    if (how === "button") await page.locator("#tutorialResume button", { hasText: /^Later$/ }).click();
    else await page.keyboard.press("Escape");
    await frames(page);
    expect([await resumeCard(page), await page.evaluate(() => [window.__bb.mode, window.__bb.tutorial]), await pendingNow(page)], `${how}: closed, home, no tutorial, flag cleared`).toEqual([null, ["home", null], undefined]);
    await reloadSettled(page);
    expect(await resumeCard(page), `${how}: not asked again`).toBe(null);
  }
  expect(errors).toEqual([]);
});
test("seen.tutorialPending: every old stop and the new one are kept, anything else is absent; the texts are in four languages", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(stops => {
    const b = window.__bb, at = v => b.loadProgress({ seen: { tutorialPending: v } }).seen.tutorialPending;
    return { none: b.loadProgress(null).seen.tutorialPending, kept: stops.map(at), junk: [true, "ready", "x", 5, null, {}].map(at),
      steps: [...b.TUTORIAL_STEPS], texts: ["en", "es", "pt", "ru"].map(l => [b.I18N[l].tutorialResume, b.I18N[l].tutorialResumeYes, b.I18N[l].tutorialResumeLater]) };
  }, OLD_STOPS);
  expect(r.none, "a save without it: absent, as for every old save").toBeUndefined();
  expect(r.kept, "each stop is kept").toEqual(OLD_STOPS);
  expect(r.junk, "not a stop (the last page included): nothing pending").toEqual(Array(6).fill(undefined));
  expect(r.steps, "the choice, the lesson and the last page; the lesson's step id is one of the stops").toEqual(["choose", "pics", "offer", "game1", "ready"]);
  expect(r.texts[0]).toEqual(["Shall we finish learning how to play?", "Yes!", "Later"]);
  expect(r.texts[1]).toEqual(["¿Terminamos de aprender a jugar?", "¡Sí!", "Después"]);
  expect(r.texts[2]).toEqual(["Vamos terminar de aprender a jogar?", "Sim!", "Depois"]);
  expect(r.texts[3]).toEqual(["Доучимся играть?", "Да!", "Потом"]);
});

// SPEC-128 AC 8: whichever step the older tutorial (or this one) stopped at, Yes opens the choice
test("Yes on the resume card opens the choice for every stop", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(stops => stops.map(at => {
    const b = window.__bb; b.resetMenus(); b.mode = "home"; b.progress.seen.tutorialPending = at; b.askTutorialResume();
    document.querySelector("#tutorialResume button").click();
    const t = b.tutorial, out = [at, t && t.step, b.mode, b.scene && b.scene.id];
    b.tutorialSkip();
    return out;
  }), OLD_STOPS);
  expect(r).toEqual(OLD_STOPS.map(at => [at, "choose", "scene", "tutorial_choose"]));
});

// ---------- AC 6: a missing tutorial picture — each panel is built from existing art on paper (a figure and the item icons) ----------
test("tutorial pages without their pictures: every panel draws a figure and its icons, never the comic-soon placeholder", async ({ page }) => {
  await page.route(/\/assets\/tutorial_[abcd]\.webp$/, route => route.fulfill({ status: 404, body: "" }));
  const errors = await openGame(page, { query: "?phone=1" });
  await page.setViewportSize({ width: 667, height: 375 });
  await page.waitForFunction(() => window.__bb.artInfo.done);
  const soft = softly();
  await page.evaluate(() => { window.__bb.openPictures(); });
  for (const sh of SHEETS) for (let pg = 0; pg < 4; pg++) {
    await frames(page);
    const d = await page.evaluate(() => ({ info: window.__bb.sceneInfo, soon: window.__bb.hudRects.some(h => h.id === "story:soon"), cap: window.__bb.hudRects.find(h => h.id === "scene:caption") }));
    const at = `${sh}${pg + 1}`;
    soft(d.info && d.info.art, `${at}: built from other art`).toBe("fallback");
    soft(d.info && d.info.pieces.length >= 2, `${at}: a figure and an icon (${d.info && d.info.pieces})`).toBe(true);
    soft(d.info && d.info.pieces.some(q => /^(item_|icon_|fx_|ui_|menu_)/.test(q)), `${at}: an item or effect icon`).toBe(true);
    soft(d.info && d.info.pieces.some(q => /^story_|^figure$/.test(q)), `${at}: a kid or Dad figure`).toBe(true);
    soft(d.soon, `${at}: no comic-soon placeholder`).toBe(false);
    soft(!!(d.cap && d.cap.text), `${at}: the caption`).toBe(true);
    await page.evaluate(() => { window.__bb.sceneNext(); });
  }
  soft.done();
  expect(errors.filter(e => !e.includes("Failed to load resource")), "only the 404s of the missing pictures").toEqual([]);
});

// ---------- SPEC-128 AC 5-8: the choice of how to learn, the pictures and the offer of the lesson ----------
const tapped = async (page, id) => { expect(await page.evaluate(k => window.__bb.tapButton(k), id), `button ${id}`).toBe(true); await frames(page); };
const shownNow = page => page.evaluate(() => {
  const b = window.__bb;
  return { scene: b.scene && b.scene.id, step: b.tutorial && b.tutorial.step, pending: b.progress.seen.tutorialPending,
    ids: b.buttonRects.filter(q => q.id.startsWith("ask:") || q.id.startsWith("scene:")).map(q => q.id), title: b.sceneInfo && b.sceneInfo.title };
});
const firstChoice = async page => {
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.progress.seen.tutorial = false; delete b.progress.seen.tutorialPending; b.mode = "home"; b.openFirstTutorial(); });
  await frames(page);
};
const PICS_PAGES = 16;
const readAll = async page => { for (let i = 0; i < PICS_PAGES; i++) await tapped(page, "scene:next"); };

test("the choice: a title, two buttons of one size, Play first and marked, and Skip", async ({ desk: page }) => {
  await firstChoice(page);
  expect(await shownNow(page)).toEqual({ scene: "tutorial_choose", step: "choose", pending: "game1", ids: ["ask:play", "ask:read", "ask:skip"], title: "How shall we learn?" });
  const [play, read] = await page.evaluate(() => window.__bb.buttonRects.filter(q => q.id.startsWith("ask:")));
  expect([play.text, read.text]).toEqual(["Play", "With pictures"]);
  expect([play.w, play.h], "one size").toEqual([read.w, read.h]);
  expect(play.y, "Play first").toBeLessThan(read.y);
  // a tap beside the buttons picks nothing
  await page.mouse.click(20, 620);
  await frames(page);
  expect((await shownNow(page)).scene).toBe("tutorial_choose");
  await tapped(page, "ask:play");
  expect((await state(page)).tutorial).toEqual({ step: "game1", page: 0, game: 1, hint: 1, back: "map" });
  await page.evaluate(() => { window.__bb.tutorialSkip(); });
});

test("Read: the sixteen pages, Back to the choice, then the offer: Yes is the lesson, Later the ready page", async ({ desk: page }) => {
  await firstChoice(page);
  await tapped(page, "ask:read");
  let s = await shownNow(page);
  expect([s.scene, s.step, s.pending, s.ids.sort()]).toEqual(["tutorial_pics", "pics", "game1", ["scene:back", "scene:next"]]);
  await tapped(page, "scene:back");                      // Back on the first page
  expect((await shownNow(page)).scene).toBe("tutorial_choose");
  await tapped(page, "ask:read");
  for (let i = 1; i < PICS_PAGES; i++) await tapped(page, "scene:next");
  expect(await page.evaluate(() => [window.__bb.scene.page, window.__bb.buttonRects.find(q => q.id === "scene:next").text]), "the last page: more follows").toEqual([15, "Next ▶"]);
  await tapped(page, "scene:next");
  expect(await shownNow(page)).toEqual({ scene: "tutorial_offer", step: "offer", pending: "game1", ids: ["ask:yes", "ask:later"], title: "Now try it yourself?" });
  expect(await page.evaluate(() => window.__bb.buttonRects.filter(q => q.id.startsWith("ask:")).map(q => q.text))).toEqual(["Yes!", "Later"]);
  await page.mouse.click(20, 620);
  await frames(page);
  expect((await shownNow(page)).scene, "a tap beside the buttons answers nothing").toBe("tutorial_offer");
  await tapped(page, "ask:yes");
  expect((await state(page)).tutorial.step).toBe("game1");
  await winLesson(page);
  await frames(page);
  expect((await shownNow(page)).scene, "the lesson, then the ready page").toBe("tutorial_ready");
  await tapped(page, "scene:next");
  expect((await state(page)).mode).toBe("map");
  await firstChoice(page);
  await tapped(page, "ask:read");
  await readAll(page);
  await tapped(page, "ask:later");
  s = await shownNow(page);
  expect([s.scene, s.pending]).toEqual(["tutorial_ready", undefined]);
  await tapped(page, "scene:next");
  expect((await state(page)).mode).toBe("map");
});

test("the choice and the offer by keys and pad; Skip and Escape end or go on as they should", async ({ desk: page }) => {
  const ring = () => page.evaluate(() => window.__bb.sceneInfo.ring);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch" })));
  await firstChoice(page);
  expect(await ring(), "a finger: no ring").toBe(null);
  await page.keyboard.press("Shift");
  await firstChoice(page);
  expect(await ring(), "the keys: the ring is on Play from the start").toBe(0);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await frames(page);
  expect((await shownNow(page)).scene, "Read by keys").toBe("tutorial_pics");
  await page.keyboard.press("Escape");
  await frames(page);
  expect((await shownNow(page)).scene, "Escape on a page: the choice").toBe("tutorial_choose");
  await stubPads(page);
  await padPress(page, 13);
  await padPress(page, 0);
  await frames(page);
  expect((await shownNow(page)).scene, "Read by the pad").toBe("tutorial_pics");
  await readAll(page);
  await padPress(page, 1);                               // B on the offer = Later
  await frames(page);
  expect((await shownNow(page)).scene).toBe("tutorial_ready");
  await firstChoice(page);
  expect(await ring(), "the pad: ringed from the start").toBe(0);
  await padPress(page, 0);                               // A: the first button
  await frames(page);
  expect((await state(page)).tutorial.step).toBe("game1");
  await page.evaluate(() => { delete navigator.getGamepads; window.__pads = []; window.__bb.tutorialSkip(); });
  for (const how of ["button", "Escape"]) {
    await firstChoice(page);
    if (how === "button") await tapped(page, "ask:skip");
    else await page.keyboard.press("Escape");
    await frames(page);
    const s = await state(page);
    expect([s.mode, s.tutorial, s.seen.tutorial, s.seen.tutorialPending], `${how}: Skip on the choice`).toEqual(["map", null, true, "game1"]);
  }
});

test("the words of the choice and the offer in four languages", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => ["en", "es", "pt", "ru"].map(l => { const t = window.__bb.I18N[l].learn; return [t.title, t.play, t.read, t.offer]; }));
  expect(r).toEqual([
    ["How shall we learn?", "Play", "With pictures", "Now try it yourself?"],
    ["¿Cómo aprendemos?", "Jugando", "Con dibujos", "¿Ahora probás vos?"],
    ["Como vamos aprender?", "Jogando", "Com figuras", "Agora quer tentar?"],
    ["Как будем учиться?", "Играя", "По картинкам", "А теперь попробуем в игре?"],
  ]);
});

// ---------- AC 2: an old save that has already seen the intro — the tutorial does not open by itself ----------
test("an old save that has seen the intro does not open the tutorial by itself", async ({ page }) => {
  const errors = await openGame(page, { intro: true, tutorial: true });
  await putOldSave(page, { "bebebe-progress": { coins: 12, seen: { intro: true } } });   // SPEC-025: an old device's save
  await page.reload();
  await page.waitForFunction(() => window.__bbReady === true && window.__bb.artInfo.done);
  await frames(page);
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.scene, window.__bb.tutorial, window.__bb.progress.seen.tutorial])).toEqual(["home", null, null, false]);
  // it is offered on the Story's "How to play" page
  await page.evaluate(() => window.__bb.openStory("began", "home"));
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("story:rules"));
  await frames(page);
  expect(await page.evaluate(() => window.__bb.buttonRects.map(q => q.id))).toContain("story:practice");
  expect(errors).toEqual([]);
});

// ---------- AC 2: the save shape — seen.tutorial merges with the defaults; who gets the tutorial by itself ----------
test("progress.seen.tutorial: old saves load without it, only true counts", { tag: "@fast" }, async ({ simPage: page }) => {
  const old = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "saves", "pre-spec-029.json"), "utf8")).keys["bebebe-progress"];
  const r = await page.evaluate(save => {
    const b = window.__bb, seen = s => b.loadProgress(s).seen;
    return { old: [seen(save).intro, seen(save).tutorial], none: seen(null).tutorial, yes: seen({ seen: { tutorial: true } }).tutorial,
      junk: [seen({ seen: { tutorial: "yes" } }).tutorial, seen({ seen: "oops" }).tutorial],
      // the tutorial opens by itself only on a real first launch: the intro not seen yet and no level won anywhere
      first: [b.firstTutorial(b.loadProgress(null)), b.firstTutorial(b.loadProgress({ seen: { intro: true } })), b.firstTutorial(b.loadProgress(save)),
        b.firstTutorial(b.loadProgress({ ...save, seen: {} })), b.firstTutorial(b.loadProgress({ seen: { tutorial: true } }))],
      steps: b.TUTORIAL_STEPS, cfg: b.CFG.TUTORIAL };
  }, old);
  expect(r.old, "pre-SPEC-029 save: intro seen, tutorial not").toEqual([true, false]);
  expect([r.none, r.yes, ...r.junk]).toEqual([false, true, false, false]);
  expect(r.first, "fresh, seen intro, old save, old save without seen (plays already), tutorial seen").toEqual([true, false, false, false, false]);
  expect(r.steps).toEqual(["choose", "pics", "offer", "game1", "ready"]);
  expect(r.cfg).toMatchObject({ hearts: 6, soloHearts: 3, hearMax: 3, stepMax: 45, speedMult: 0.6, pushCooldownMult: 2, itemEvery: 3, itemMax: 6, bananaShare: 0.4, kisses: 5, kits: 1, bothDownStand: 3 });
});

// ---------- AC 5, 7: the pages — four panels per sheet, a caption each (A4 follows the device), the last page ----------
test("Pictures: sixteen pages with captions, and the ready page, in every language", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, out = {};
    for (const l of b.LANGS) {
      b.setLang(l); out[l] = {};
      for (const id of ["tutorial_pics", "tutorial_ready"]) {
        b.openScene(id);
        out[l][id] = { pages: b.scene.pages, texts: b.scenePages(id).map(q => q.text) };
      }
    }
    b.setLang("en"); b.sceneSkip(); b.mode = "home";
    return { out, I: { a4touch: b.I18N.en.tut.a(b.I18N.en.tut.tiptoeTouch)[3], d: b.I18N.en.tut.d } };
  });
  const soft = softly();
  for (const [l, o] of Object.entries(r.out)) {
    soft(o.tutorial_pics.pages, `${l}: sheets A to D, four panels each`).toBe(16);
    for (const t of o.tutorial_pics.texts) soft(typeof t === "string" && t.length > 10, `${l}: caption "${t}"`).toBe(true);
    soft(o.tutorial_ready.pages, `${l} ready: one page`).toBe(1);
  }
  const en = r.out.en.tutorial_pics.texts;
  soft(en[0], "A1").toBe("Sneak up behind Dad and hug him! Every hug takes away one angry heart.");
  soft(en[3], "A4 on the keyboard").toBe("Dad hears running behind him. Close to him, tiptoe! (hold Shift)");
  soft(r.I.a4touch, "A4 on the phone").toBe("Dad hears running behind him. Close to him, tiptoe! (tap 👣)");   // SPEC-032 AC 1: the 👣 button
  soft(en[11], "C4").toBe("Win levels, get coins, and pick all this up in Character!");   // SPEC-033 D-8: nothing is bought
  soft(en.slice(12), "D1…D4 (SPEC-088)").toEqual(r.I.d);
  soft.done();
});

// ---------- SPEC-126 AC 7: the step's words in the hint plate ----------
test("the lesson's seven steps have their words in four languages", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => ["en", "es", "pt", "ru"].map(l => window.__bb.I18N[l].tut.steps));
  expect(r).toEqual([
    ["Run!", "Tiptoe…", "Hug Dad!", "Help your friend!", "Lure him!", "Blow a kiss!", "Your turn!"],
    ["¡Corré!", "En puntitas…", "¡Abrazá a Papá!", "¡Ayudá a tu amigo!", "¡Atraelo!", "¡Mandá un beso!", "¡Te toca!"],
    ["Corra!", "Na ponta dos pés…", "Abrace o Papai!", "Ajude seu amigo!", "Atraia ele!", "Mande um beijo!", "Sua vez!"],
    ["Беги!", "На цыпочках…", "Обними папу!", "Помоги другу!", "Замани папу!", "Пошли поцелуй!", "Теперь сам!"],
  ]);
});

// ---------- SPEC-126 AC 11: Try again restarts the lesson; Skip from the pause menu, Q and pad B leave it ----------
test("pause in the lesson: Try again restarts it, Skip and Q leave it", async ({ desk: page }) => {
  const start = () => page.evaluate(() => {
    const b = window.__bb; b.resetMenus(); b.mode = "home"; b.openTutorial("map", "game1");
    b.game.tut.t = b.CFG.TUTORIAL.stepMax; b.update(1 / 60);
  });
  await start();
  expect((await state(page)).tutorial.hint).toBe(2);
  await page.keyboard.press("KeyP");
  await frames(page);
  expect(await page.evaluate(() => window.__bb.tapButton("restartTutorialGame")), "Try again").toBe(true);
  await frames(page);
  let s = await state(page);
  expect([s.mode, s.tutorial.step, s.tutorial.hint]).toEqual(["play", "game1", 1]);
  await page.keyboard.press("KeyP");
  await frames(page);
  await page.keyboard.press("KeyQ");
  await frames(page);
  s = await state(page);
  expect([s.mode, s.tutorial, s.seen.tutorial]).toEqual(["map", null, true]);
  await start();
  await page.keyboard.press("KeyP");
  await frames(page);
  await stubPads(page);
  await padPress(page, 1);                               // pad B in the pause = Skip
  s = await state(page);
  expect([s.mode, s.tutorial]).toEqual(["map", null]);
  await page.evaluate(() => { delete navigator.getGamepads; window.__pads = []; });
});

test("AC 17: the whole tutorial changes nothing but seen.tutorial; a real Park 1 afterwards has its normal items and cooldowns", async ({ simPage: page }) => {
  const before = await page.evaluate(() => {
    const b = window.__bb; Object.assign(b.progress, { coins: 77 }); Object.assign(b.progress.inv, { kisses: 3, rescues: 1, mittens: 2, mega: 1 });
    b.progress.equip[0] = "mega"; b.progress.worlds.park.unlocked = 4; b.progress.seen.tutorial = false;
    return { p: JSON.parse(JSON.stringify(b.progress)), ledger: b.ledger().length };
  });
  // the whole tutorial: the lesson played by the autopilot for 40 s, then won, and the ready page
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.seedRandom(11); b.openTutorial("map", "game1"); b.autopilot(true, "careful"); for (let i = 0; i < 40 * 60 && b.mode === "play"; i++) b.update(1 / 60); b.autopilot(false); });
  if ((await state(page)).mode === "play") await winLesson(page);
  await page.evaluate(() => { window.__bb.sceneNext(); });
  const after = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, p: JSON.parse(JSON.stringify(b.progress)), ledger: b.ledger().length, stored: (b.save.flush(), JSON.parse(localStorage.getItem("bebebe-save")).progress) }; });
  expect(after.mode).toBe("map");
  expect(after.p.seen.tutorial).toBe(true);
  expect({ ...after.p, seen: { ...after.p.seen, tutorial: false } }, "the save is the same except seen.tutorial").toEqual(before.p);
  expect({ ...after.stored, seen: { ...after.stored.seen, tutorial: false } }, "stored too").toEqual(before.p);
  expect(after.ledger, "no economy entries").toBe(before.ledger);
  // a real Park 1: its own item rate and max, its own push cooldown
  const r = await page.evaluate(() => {
    const b = window.__bb, C = b.CFG; b.seedRandom(5); b.world = "park"; b.level = 1; b.startGame(1); b.seedRandom(5);   // SPEC-011 AC 8d: seeded before the start too
    let most = 0;
    b.littles.forEach(l => { if (l.kind === "bot") { l.kind = "player"; l.controls = { up: [], down: [], left: [], right: [] }; } });
    Object.assign(b.big, { state: "look", timer: 9999, lookSign: 0, noPush: 9999 });
    for (let i = 0; i < 60 * 60; i++) { b.update(1 / 60); most = Math.max(most, b.items.length); }
    const first = b.items.length;
    const l = b.littles[0];
    Object.assign(b.big, { state: "look", timer: 999, stun: 0, slip: 0, blush: 0, pushCd: 0, noPush: 0, hugCd: 0, x: 400, y: 250, dir: 0 });
    Object.assign(l, { state: "ok", invuln: 0, dizzy: 0, x: 400 + 34, y: 250, fx: { boots: 0, cloak: 0, shield: 0 } });
    b.update(1 / 60);
    const out = { most, max: C.ITEM_MAX, noPush: b.big.noPush, recover: C.PUSH_RECOVER * C.WORLD_EASE.park.recover, hp: b.big.maxHp, kinds: b.littles.length, first };
    b.mode = "home";
    return out;
  });
  expect(r.most, "never more than ITEM_MAX items").toBeLessThanOrEqual(r.max);
  expect(r.most, "items do appear").toBeGreaterThan(0);
  expect(r.noPush, "the normal push cooldown (the Park's, SPEC-108)").toBeCloseTo(r.recover, 4);
  expect([r.hp, r.kinds]).toEqual([5, 5]);
});

// ---------- AC 5, 6: the pictures — one panel of tutorial_a/b/c/d per page (the intro's quarters), the ready page shows story_win ----------
test("Pictures show their panel of tutorial_a/b/c/d (page D draws the tutorial_d sheet, with its captions); the ready page a picture", async ({ desk: page }) => {
  await page.waitForFunction(() => window.__bb.artInfo.done);
  const soft = softly();
  const panels = await page.evaluate(() => window.__bb.CFG.MENU_LOOK.scene.panels);
  await page.evaluate(() => { window.__bb.openPictures(); });
  for (const sh of SHEETS) for (let pg = 0; pg < 4; pg++) {
    await page.evaluate(() => { window.__bb.resetArtUse(); });
    await frames(page);
    const d = await page.evaluate(([s, p]) => { const T = window.__bb.I18N.en.tut[s]; return { info: window.__bb.sceneInfo, use: window.__bb.artUse, text: Array.isArray(T) ? T[p] : null }; }, [sh, pg]);   // A's lines depend on the device: only the list sheets
    soft([d.info.art, d.info.crop], `${sh}${pg + 1}`).toEqual(["image", panels[pg]]);
    if (sh !== "a") soft(d.info.caption, `${sh}${pg + 1}: its caption`).toBe(d.text);
    soft(!!d.use["tutorial_" + sh], `${sh}${pg + 1}: tutorial_${sh} drawn`).toBe(true);
    await page.evaluate(() => { window.__bb.sceneNext(); });
  }
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "home"; b.openTutorial("map", "ready"); b.resetArtUse(); });
  await frames(page);
  const r = await page.evaluate(() => ({ info: window.__bb.sceneInfo, use: window.__bb.artUse, names: window.__bb.artTableNames(), all: window.__bb.ART_NAMES }));
  soft([r.info.art, !!r.use.story_win], "ready: story_win").toEqual(["image", true]);
  for (const n of [...SHEETS.map(sh => "tutorial_" + sh), "story_win"]) { soft(r.names.includes(n), `artTableNames has ${n}`).toBe(true); soft(r.all.includes(n), `ART_NAMES has ${n}`).toBe(true); }
  await page.evaluate(() => { window.__bb.tutorialSkip(); });
  soft.done();
});

// ---------- AC 3 / SPEC-126 AC 11, 14: Skip in the lesson (corner, pause menu) and on the ready page → the Park map, seen; the old steps are gone ----------
test("Skip from the lesson and from the ready page goes to the Park map and sets seen.tutorial", async ({ desk: page }) => {
  const soft = softly();
  const at = async from => {
    await page.evaluate(f => { const b = window.__bb; b.progress.seen.tutorial = false; b.mode = "home"; b.openTutorial("map", f); }, from);
    await frames(page);
  };
  const ended = async how => {
    await frames(page);
    const s = await state(page);
    soft([s.mode, s.tutorial, s.seen.tutorial], how).toEqual(["map", null, true]);
    soft(await page.evaluate(() => window.__bb.mapInfo && [window.__bb.mapInfo.world, window.__bb.mapInfo.sel]), `${how}: the Park map, level 1`).toEqual(["park", 1]);
  };
  await at("ready");
  soft(await page.evaluate(() => window.__bb.buttonRects.find(q => q.id === "scene:next").text), "ready: the last button").toBe("OK");
  soft(await page.evaluate(() => window.__bb.tapButton("scene:skip")), "ready: Skip").toBe(true);
  await ended("Skip on the last page");
  await at("ready");
  await page.keyboard.press("Escape");                   // Escape on a page = Skip
  await ended("Escape on the ready page");
  await at("game1");
  soft((await state(page)).mode, "the lesson plays").toBe("play");
  soft(await page.evaluate(() => window.__bb.tapButton("tutorial:skip")), "the corner Skip button").toBe(true);
  await ended("corner Skip");
  await at("game1");
  await page.keyboard.press("Escape");                   // pause
  await frames(page);
  soft(await page.evaluate(() => window.__bb.buttonRects.filter(q => q.text !== "II" && q.id !== "toggleFullscreen").map(q => q.id)), "pause menu").toEqual(["resumeGame", "restartTutorialGame", "tutorialSkip"]);
  soft(await page.evaluate(() => window.__bb.tapButton("tutorialSkip")), "Skip in the pause menu").toBe(true);
  await ended("pause Skip");
  soft(await page.evaluate(() => ["tutorial_intro", "tutorial_a", "tutorial_d"].map(id => { window.__bb.openScene(id); return window.__bb.scene; })), "no card scene, no sheet steps").toEqual([null, null, null]);
  soft.done();
});

// ---------- SPEC-126 AC 13: Practice on the "How to play" page runs the lesson only, back on the Story ----------
test("Practice on the How-to-play page runs the lesson alone and ends back on the Story", async ({ desk: page }) => {
  const before = await page.evaluate(() => {
    const b = window.__bb; b.progress.seen.tutorial = true; b.progress.coins = 40; b.progress.inv.kisses = 2;
    b.world = "city"; b.level = 3; b.resetWorld(2); b.openStory("began", "home");
    return { progress: JSON.stringify(b.progress), ledger: b.ledger().length, world: b.world, level: b.level };
  });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("story:rules"));
  await frames(page);
  const btn = await page.evaluate(() => window.__bb.buttonRects.find(q => q.id === "story:practice"));
  expect(btn && btn.text).toContain("Practice");
  await page.evaluate(() => window.__bb.tapButton("story:practice"));
  await frames(page);
  const s = await state(page);
  expect([s.mode, s.scene, s.tutorial.game, s.tutorial.back, s.players], "the lesson at once, one player, also with two players set").toEqual(["play", null, 1, "story", 1]);
  await winLesson(page);
  await frames(page);
  const after = await page.evaluate(() => {
    const b = window.__bb;
    return { mode: b.mode, page: b.storyInfo && b.storyInfo.page, tutorial: b.tutorial, progress: JSON.stringify(b.progress), ledger: b.ledger().length,
      world: b.world, level: b.level, players: b.littles.filter(l => l.kind === "player").length };
  });
  expect([after.mode, after.page, after.tutorial], "back on the How to play page").toEqual(["story", "rules", null]);
  expect(after.progress, "AC 17: no coins, stars, levels or stock changed").toBe(before.progress);
  expect(after.ledger, "AC 17: no economy entries").toBe(before.ledger);
  expect([after.world, after.level, after.players], "the menu's world, level and players are back").toEqual([before.world, before.level, 2]);
  // Skip works as today: from the game's corner button, back on the Story
  await page.evaluate(() => window.__bb.tapButton("story:practice"));
  await frames(page);
  expect((await state(page)).tutorial.game).toBe(1);
  await page.evaluate(() => window.__bb.tapButton("tutorial:skip"));
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.page, window.__bb.tutorial])).toEqual(["story", "rules", null]);
});

// ---------- SPEC-032 AC 8: Pictures — the tutorial picture pages A1…C4 as a viewer (Next / Back / dots), back to How to play ----------
test("Pictures shows sixteen pages with Next and Back, then returns to How to play", async ({ desk: page }) => {
  await page.evaluate(() => { const b = window.__bb; b.progress.seen.tutorial = true; b.openStory("began", "home"); });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("story:rules"));
  await frames(page);
  const btn = await page.evaluate(() => window.__bb.buttonRects.find(q => q.id === "story:pictures"));
  expect(btn && btn.text).toContain(await page.evaluate(() => window.__bb.I18N.en.pictures));
  await page.evaluate(() => window.__bb.tapButton("story:pictures"));
  await frames(page);
  const s = await state(page);
  expect([s.mode, s.scene, s.tutorial]).toEqual(["scene", { id: "tutorial_pics", page: 0, pages: 16 }, null]);
  // the pages are the sheets' panels in order: A1…A4 … D1…D4 (the captions of the first launch)
  const want = await page.evaluate(sheets => sheets.flatMap(sh => window.__bb.tutorialPages(sh).map(p => p.text)), SHEETS);
  const seen = [], drawn = [];
  for (let i = 0; i < 16; i++) {
    await frames(page);
    const d = await page.evaluate(() => ({ info: window.__bb.sceneInfo, ids: window.__bb.buttonRects.map(q => q.id) }));
    seen.push(d.info.caption); drawn.push(d.ids.includes("scene:back") && d.ids.includes("scene:next") && !d.ids.includes("scene:skip"));
    if (i < 15) await page.evaluate(() => window.__bb.tapButton("scene:next"));
  }
  expect(seen).toEqual(want);
  expect(drawn.every(Boolean), "Back and Next on every page, no Skip").toBe(true);
  // Back: the page before; on the first page it returns to How to play
  await page.evaluate(() => window.__bb.tapButton("scene:back"));
  expect((await state(page)).scene.page).toBe(14);
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("scene:next"));
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("scene:next"));   // the last page's Next: back to How to play
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.page, window.__bb.scene])).toEqual(["story", "rules", null]);
  await page.evaluate(() => window.__bb.tapButton("story:pictures"));
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("scene:back"));
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.page])).toEqual(["story", "rules"]);
  // Escape returns too
  await page.evaluate(() => window.__bb.tapButton("story:pictures"));
  await frames(page);
  await page.keyboard.press("Escape");
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.storyInfo.page])).toEqual(["story", "rules"]);
});

// ---------- SPEC-032 AC 7: the How to play page — rules with art icons on the left, tutorial_a on the right, controls under them ----------
async function rulesLayout(page, phone) {
  const soft = softly();
  for (const l of ["en", "es", "pt", "ru"]) for (const scale of [1, 1.15]) {
    await page.evaluate(([lang, sc]) => { const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = sc; b.openStory("began", "home"); }, [l, scale]);
    await frames(page);
    await page.evaluate(() => window.__bb.tapButton("story:rules"));
    await frames(page);
    await page.evaluate(() => window.__bb.resetArtUse());
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { info: b.storyInfo, hud: b.hudRects, buttons: b.buttonRects, use: b.artUse, over: b.textOverflows, ui: b.uiSize, n: b.I18N[b.lang].rules(b.CFG.DOWN_TIME).length, iconMin: b.CFG.MENU_LOOK.story.rules.iconMin }; });
    const at = `${l} ×${scale}`, hit = (a, q) => a.x < q.x + q.w - 0.5 && q.x < a.x + a.w - 0.5 && a.y < q.y + q.h - 0.5 && q.y < a.y + a.h - 0.5;
    const rules = d.hud.filter(h => /^rules:\d+$/.test(h.id)), icons = d.hud.filter(h => h.id.startsWith("rulesIcon:")), pic = d.info.picBox;
    soft([rules.length, icons.length], `${at}: every rule with its icon`).toEqual([d.n, d.n]);
    for (const n of ["heart_full", "ui_eyes", "shop_quick_help", "ui_timer", "house_kids", "item_banana", "ui_tiptoe", "tutorial_a"]) soft(!!d.use[n], `${at}: ${n} drawn`).toBe(true);
    soft(d.info.art, `${at}: the picture`).toBe("tutorial_a");
    for (const ic of icons) {
      const r = rules.find(q => q.id === "rules:" + ic.id.split(":")[1]);
      // about 1.6 × the text; at the text floor (wide fonts, a phone) it may shrink to CFG.MENU_LOOK.story.rules.iconMin
      soft(ic.h / r.size < 1.65 && (ic.h / r.size > 1.55 || ic.h / r.size >= d.iconMin - 0.01), `${at}: ${ic.id} ${ic.h.toFixed(1)} ≈ 1.6 × ${r.size}`).toBe(true);
      soft(ic.x + ic.w <= r.x + 0.5, `${at}: ${ic.id} left of its text`).toBe(true);
    }
    for (const r of [...rules, ...icons]) soft(r.x + r.w <= pic.x + 0.5, `${at}: ${r.id} left of the picture`).toBe(true);
    const ctl = d.hud.filter(h => h.id.startsWith("controls:"));
    soft(ctl.map(h => h.id), `${at}: controls`).toEqual(phone ? ["controls:touch"] : ["controls:0", "controls:1"]);
    const lastRule = rules.at(-1);
    for (const c of ctl) soft(c.y >= Math.min(lastRule.y + lastRule.h, pic.y + pic.h) - 0.5, `${at}: ${c.id} under the rules or the picture`).toBe(true);
    const pics = d.buttons.find(q => q.id === "story:pictures"), prac = d.buttons.find(q => q.id === "story:practice");
    soft(!!pics && !!prac && pics.x + pics.w <= prac.x + 0.5 && prac.x + prac.w > d.ui.w * 0.75, `${at}: Pictures, Practice at the bottom right`).toBe(true);
    const boxes = [...rules, ...icons, ...ctl, { id: "picture", ...pic }, ...d.buttons.filter(q => q.id.startsWith("story:"))];
    for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) soft(hit(boxes[i], boxes[j]), `${at}: ${boxes[i].id} over ${boxes[j].id}`).toBe(false);
    for (const q of boxes) soft(q.x >= -0.5 && q.y >= -0.5 && q.x + q.w <= d.ui.w + 0.5 && q.y + q.h <= d.ui.h + 0.5, `${at}: ${q.id} on screen`).toBe(true);
    soft(d.over, `${at}: every text fits`).toEqual([]);
  }
  await page.evaluate(() => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = 1; b.setLang("en"); });
  soft.done();
}
test("How to play: rules with art icons, the tutorial picture, controls, Pictures and Practice (desktop)", async ({ desk: page }) => {
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
  await rulesLayout(page, false);
});

// SPEC-032 AC 7: the How to play page fits the phone 667×375 (touch line only, no keyboard line)
test("How to play fits the phone 667×375: rules with art icons, the picture, the touch line, Pictures and Practice", async ({ phone: page }) => {
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
  await rulesLayout(page, true);
});

// the hint banner: every step's words drawn (desktop and phone 667×375), clear of the corner Skip and the HUD, with wide fonts (×1.3)
async function hintBanner(page, skip = () => false) {
  const soft = softly(), scale0 = await page.evaluate(() => window.__bb.CFG.TEXT_TEST_SCALE);
  for (const l of ["en", "es", "pt", "ru"]) {
    await page.evaluate(lang => { const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = 1.3; b.resetMenus(); b.mode = "home"; b.openTutorial("map", "game1"); }, l);
    for (let n = 1; n <= 7; n++) {
      await stepTo(page, n);
      await frames(page);
      const d = await page.evaluate(() => { const b = window.__bb; return { hint: b.tutorialHint, buttons: b.buttonRects, hud: b.hudRects, over: b.textOverflows, h: b.tutorial.hint, I: b.I18N[b.lang].tut, anger: b.I18N[b.lang].anger }; });
      const at = `${l} step ${n}`, hit = (a, q) => a.x < q.x + q.w && q.x < a.x + a.w && a.y < q.y + q.h && q.y < a.y + a.h;
      soft(d.h >= n, `${at}: the step`).toBe(true);
      soft(d.hint && d.hint.text, `${at}: the words`).toBe(d.I.steps[d.h - 1]);
      soft(!!d.buttons.find(q => q.id === "tutorial:skip"), `${at}: Skip`).toBe(true);
      if (d.hint) for (const q of [...d.buttons, ...d.hud.filter(r => r.id !== "tutorialHint")]) soft(hit(d.hint, q), `${at}: hint on ${q.id}`).toBe(false);
      soft(d.over.filter(o => !skip(o, d)), `${at}: text fits`).toEqual([]);
    }
  }
  await page.evaluate(s => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = s; b.setLang("en"); b.tutorialSkip(); }, scale0);
  soft.done();
}
test("lesson hint banners on the desktop: they fit, clear of the buttons", async ({ desk: page }) => { await hintBanner(page); });
test("lesson hint banners on the phone 667×375: they fit, clear of the buttons", async ({ phone: page }) => { await hintBanner(page); });
// ---------- AC 7–9: the hint at the three sizes, the control cue and the target ----------
// the desktop (1280×720) and the phone 667×375 above; here the smallest phone, on the phone's layout
async function atSmallest(page, check) {
  await page.setViewportSize({ width: 640, height: 360 });
  try { await check(); } finally { await page.setViewportSize({ width: 667, height: 375 }); }
}
test("lesson hint banners on the phone 640×360: they fit, clear of the buttons", async ({ phone: page }) => { await atSmallest(page, () => hintBanner(page, (o, d) => o.text === d.anger)); });   // at 640 the HUD bar's own label (every level's) has no 1.3 margin

// the lesson at step n; a later step is reached by the earlier ones running out
async function lessonAt(page, n) {
  await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "home"; b.openTutorial("map", "game1"); });
  await stepTo(page, n);
}
const marks = async page => { await frames(page); return page.evaluate(() => window.__bb.lessonMarks); };
const inside = (a, q) => a.x < q.x + q.w && q.x < a.x + a.w && a.y < q.y + q.h && q.y < a.y + a.h;
// the cue of every step; nothing of it lies on the hint or (the finger's tip aside) over a button's middle
async function cues(page, device) {
  const soft = softly(), want = [null, "move", "tiptoe", "move", null, null, "kiss", null];
  for (let n = 1; n <= 7; n++) {
    await lessonAt(page, n);
    const m = await marks(page), ui = await page.evaluate(() => ({ hint: window.__bb.tutorialHint, buttons: window.__bb.buttonRects }));
    soft(m.cue, `step ${n}: the cue`).toBe(want[n]);
    if (!m.cue) continue;
    soft(m.device, `step ${n}: the device`).toBe(device);
    soft(m.rects.length > 0, `step ${n}: drawn`).toBe(true);
    for (const r of m.rects) {
      soft(inside(r, ui.hint), `step ${n}: cue on the hint`).toBe(false);
      for (const b of ui.buttons) soft(inside(r, { x: b.x + b.w * 0.3, y: b.y + b.h * 0.3, w: b.w * 0.4, h: b.h * 0.4 }), `step ${n}: cue over ${b.id}`).toBe(false);
    }
  }
  soft.done();
}
test("the control cue on the phone 640×360", async ({ phone: page }) => { await atSmallest(page, () => cues(page, "touch")); });
test("the keys, the kiss key and the pad cue: big, in the middle just above the hint", async ({ desk: page }) => {
  for (const n of [1, 6]) {
    await lessonAt(page, n);
    const m = await marks(page), d = await page.evaluate(() => ({ hint: window.__bb.tutorialHint, w: window.__bb.uiSize.w }));
    const r = m.rects[0];
    expect(r.x + r.w / 2, `step ${n}: centred`).toBeCloseTo(d.w / 2, 0);
    expect(d.hint.y - (r.y + r.h), `step ${n}: just above the hint`).toBeGreaterThanOrEqual(0);
    expect(d.hint.y - (r.y + r.h)).toBeLessThan(30);
    expect(r.h, `step ${n}: big`).toBeGreaterThanOrEqual(n === 1 ? 100 : 52);
  }
});
test("the control cue on a keyboard: steps 1-3 and 6 have one, with the real keys", async ({ desk: page }) => {
  await cues(page, "keys");
  await lessonAt(page, 2);
  expect((await marks(page)).parts).toEqual(["W", "A", "S", "D", "↑", "←", "↓", "→", "Shift"]);
  await lessonAt(page, 6);
  expect((await marks(page)).parts).toEqual(["E"]);
});
test("the control cue on a phone: a finger over the stick zone, the 👣 and the 💋 buttons", async ({ phone: page }) => {
  await cues(page, "touch");
  expect(await page.evaluate(() => window.__bb.hudRects.some(r => r.id === "hint")), "no line about swiping: the finger shows it").toBe(false);
  for (const [n, parts] of [[1, ["stick"]], [2, ["stick", "tiptoe:0"]], [6, ["kiss:0"]]]) {
    await lessonAt(page, n);
    const m = await marks(page), d = await page.evaluate(() => ({ buttons: window.__bb.buttonRects, zone: window.__bb.CFG.STICK_ZONE, w: window.__bb.uiSize.w }));
    expect(m.parts).toEqual(parts);
    if (n === 1) expect(m.rects[0].x + m.rects[0].w).toBeLessThan(d.w * d.zone);
    else {
      const b = d.buttons.find(q => q.id === parts[parts.length - 1]), r = m.rects[m.rects.length - 1];
      expect(r.x + r.w / 2, "over its button").toBeCloseTo(b.x + b.w / 2, 0);
      expect(r.y).toBeLessThan(b.y);
    }
  }
});
test("the control cue: hidden while the kid does it, and follows the device at once", async ({ desk: page }) => {
  await lessonAt(page, 1);
  expect((await marks(page)).cue).toBe("move");
  await page.keyboard.down("KeyA");
  await step(page, 0.1);
  expect((await marks(page)).cue, "walking").toBe(null);
  await page.keyboard.up("KeyA");
  await step(page, 0.1);
  expect((await marks(page)).cue).toBe("move");
  await lessonAt(page, 2);
  await page.keyboard.down("KeyA");
  await step(page, 0.1);
  expect((await marks(page)).cue, "running is not tiptoe").toBe("tiptoe");
  await page.keyboard.down("ShiftLeft");
  await step(page, 0.1);
  expect((await marks(page)).cue, "on tiptoe").toBe(null);
  await page.keyboard.up("ShiftLeft");
  await page.keyboard.up("KeyA");
  await lessonAt(page, 6);
  await page.evaluate(() => { const b = window.__bb; Object.assign(b.littles[0], { x: b.big.x + 96, y: b.big.y }); });   // out of the house: a kiss flies
  await page.keyboard.press("KeyE");
  await step(page, 0.1);
  expect((await marks(page)).cue, "the kiss flies").toBe(null);
  await lessonAt(page, 1);
  await stubPads(page);
  await padPress(page, 5);
  expect((await marks(page)).device).toBe("pad");
  expect((await marks(page)).parts).toEqual(["stick"]);
  await lessonAt(page, 6);
  expect((await marks(page)).parts).toEqual(["X"]);
  await page.keyboard.press("KeyN");
  expect((await marks(page)).device).toBe("keys");
  await page.evaluate(() => { window.__pads = []; });
  expect((await marks(page)).device, "an idle pad that goes away changes nothing").toBe("keys");
});
test("the target: a ring and an arrow over it on the screen, an edge arrow off it, none in step 7", async ({ phone: page }) => {
  const soft = softly();
  for (let n = 1; n <= 6; n++) {
    await lessonAt(page, n);
    const m = await marks(page);
    soft(!!m.target, `step ${n}: a target`).toBe(true);
  }
  await lessonAt(page, 1);
  await page.evaluate(() => { const b = window.__bb, p = b.littles[0]; Object.assign(p, { x: 960 - 64, y: 640 - 64 }); b.camSnap(); });
  const off = await marks(page), arrows = await page.evaluate(() => window.__bb.edgeArrows);
  expect([off.target.onScreen, off.target.edge, arrows.some(a => a.kind === "lesson")]).toEqual([false, true, true]);
  await lessonAt(page, 7);
  const last = await marks(page);
  expect([last.target, last.cue]).toEqual([null, null]);
  soft.done();
});
// SPEC-128 AC 4: the banana of step 5 is the one on the ground (tests/banana.spec.js): no second picture over the ring
test("lesson step 5: the ring and the arrow round the banana, no picture of it on the 2D layer", async ({ desk: page }) => {
  await lessonAt(page, 5);
  expect((await marks(page)).target, "the target").toBeTruthy();
  const drawn = await page.evaluate(async () => {
    const { art } = await import("./src/client/art.js"), img = art("item_banana"), P = CanvasRenderingContext2D.prototype, real = P.drawImage, b = window.__bb;
    let n = 0;
    b.dropTextPictures();
    P.drawImage = function (src, ...rest) { if (src === img && this.canvas.id === "game") n++; return real.call(this, src, ...rest); };
    try { b.drawNow(); } finally { P.drawImage = real; }
    return { has: !!img, n };
  });
  expect(drawn).toEqual({ has: true, n: 0 });
});
test("the target under a touch button: the edge arrow points to it", async ({ phone: page }) => {
  await lessonAt(page, 5);
  await marks(page);
  const found = await page.evaluate(() => {
    const b = window.__bb, kiss = b.buttonRects.find(q => q.id === "kiss:0"), cx = kiss.x + kiss.w / 2, cy = kiss.y + kiss.h / 2;
    let best = null;
    for (let x = 0; x < 960; x += 4) for (let y = 0; y < 640; y += 4) {
      const p = b.toScreen(x, y), d = Math.hypot(p.x - cx, p.y - cy);
      if (!best || d < best.d) best = { x, y, d };
    }
    b.game.items = [{ id: 900, kind: "banana", x: best.x, y: best.y, t: 0, life: 99 }];
    b.update(1 / 60);
    return best.d;
  });
  expect(found).toBeLessThan(10);
  const m = await marks(page);
  expect([m.target.onScreen, m.target.edge]).toEqual([true, true]);
  expect(await page.evaluate(() => window.__bb.edgeArrows.some(a => a.kind === "lesson"))).toBe(true);
});
test("the target's arrow goes under the ring when it would lie under the top bar, or under Dad's name", async ({ phone: page }) => {
  const below = async n => { await lessonAt(page, n); return (await marks(page)).target.below; };
  expect([await below(1), await below(4), await below(6)]).toEqual([false, true, true]);
});
// CI fonts are wider: the team chips leave room for labels ("Me", "B", 1, 2, a count, z, !) up to CFG.PHONE_CHIP_FONT (1.3) wider
test("team chips fit their labels with wide fonts (phone 667×375, a level and the practice)", async ({ phone: page }) => {
  const soft = softly(), scale0 = await page.evaluate(() => window.__bb.CFG.TEXT_TEST_SCALE);
  for (const l of ["en", "es", "pt", "ru"]) for (const where of ["park", "practice"]) {
    await page.evaluate(([lang, w]) => {
      const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = b.CFG.PHONE_CHIP_FONT; b.resetMenus(); b.mode = "home";
      if (w === "park") { b.world = "park"; b.level = 1; b.startGame(1); } else b.openTutorial("map", "game1");
      Object.assign(b.big, { state: "look", timer: 999 });
    }, [l, where]);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb, I = b.I18N[b.lang]; return { over: b.textOverflows, labels: [I.me, I.botChip, "!", "z", "1", "2"] }; });
    soft(d.over.filter(o => d.labels.includes(o.text) || /^\d+$/.test(o.text)), `${l} ${where}: chip labels`).toEqual([]);
  }
  // the chips' size does not follow the test's font scale (the camera and the level banner keep their room while a test widens fonts)
  const teamW = [];
  for (const k of [1, 1.5]) {
    await page.evaluate(kk => { const b = window.__bb; b.setLang("en"); b.CFG.TEXT_TEST_SCALE = kk; b.resetMenus(); b.mode = "home"; b.world = "park"; b.level = 1; b.startGame(1); }, k);
    await frames(page);
    teamW.push(await page.evaluate(() => window.__bb.hudRects.find(h => h.id === "team").w));
  }
  soft(teamW[1], "team chips at font ×1.5 = at ×1").toBe(teamW[0]);
  await page.evaluate(s => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = s; b.setLang("en"); b.resetMenus(); b.mode = "home"; }, scale0);
  soft.done();
});

// AC 5: every tutorial caption fits on the phone with wide fonts (×1.3), inside its column and clear of the buttons
test("tutorial captions fit the phone 667×375 in every language (×1.3)", async ({ phone: page }) => {
  const soft = softly(), scale0 = await page.evaluate(() => window.__bb.CFG.TEXT_TEST_SCALE);
  for (const l of ["en", "es", "pt", "ru"]) for (const [st, n] of [["pics", 16], ["ready", 1]]) for (let pg = 0; pg < n; pg++) {
    await page.evaluate(([lang, s, p]) => {
      const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = 1.3; b.resetMenus(); b.mode = "home";
      if (s === "pics") b.openPictures(); else b.openScene("tutorial_ready", null, { mark: false, skip: () => {} });
      for (let i = 0; i < p; i++) b.sceneNext();
    }, [l, st, pg]);
    await frames(page);
    const d = await page.evaluate(() => { const b = window.__bb; return { over: b.textOverflows, cap: b.hudRects.find(h => h.id === "scene:caption"), buttons: b.buttonRects, ui: b.uiSize, info: b.sceneInfo }; });
    const at = `${l} ${st}${pg + 1}`, c = d.cap;
    soft(d.over, `${at}: fits`).toEqual([]);
    soft(!!c && c.text === d.info.caption, `${at}: the caption`).toBe(true);
    if (c) {
      soft(c.x >= 0 && c.y >= 0 && c.x + c.w <= d.ui.w && c.y + c.h <= d.ui.h, `${at}: on the screen`).toBe(true);
      soft(!d.info.panel || c.x >= d.info.panel.x + d.info.panel.w, `${at}: right of the picture`).toBe(true);
      for (const q of d.buttons) soft(c.x < q.x + q.w && q.x < c.x + c.w && c.y < q.y + q.h && q.y < c.y + c.h, `${at}: on ${q.id}`).toBe(false);
    }
  }
  await page.evaluate(s => { const b = window.__bb; b.CFG.TEXT_TEST_SCALE = s; b.setLang("en"); b.resetMenus(); b.mode = "home"; }, scale0);
  soft.done();
});

// SPEC-049 AC 1: the resume card fits the phone at 667×375 and 640×360 in every language, with the fonts 15 % wider as a margin (CI's font is that much wider; run with PW_FONT=ci too):
// inside the screen, its two buttons inside it and apart
test("the tutorial resume card fits the phones 667×375 and 640×360 in every language (fonts ×1 and ×1.15)", async ({ phone: page }) => {
  const soft = softly();
  try {   // SPEC-050 AC 8: a failure must not leave the shared phone page at 640×360 for the later tests
  for (const sz of [[667, 375], [640, 360]]) {
    await page.setViewportSize({ width: sz[0], height: sz[1] });
    await page.waitForFunction(([w, h]) => innerWidth === w && innerHeight === h, sz);
    await frames(page);
    for (const l of ["en", "es", "pt", "ru"]) for (const scale of [1, 1.15]) {
      const d = await page.evaluate(([lang, k]) => {
        const b = window.__bb; b.setLang(lang); b.mode = "home"; b.progress.seen.tutorialPending = "game1"; b.askTutorialResume();
        const el = document.getElementById("tutorialResume"), box = /** @type {HTMLElement} */ (el.firstChild), r = e => { const q = e.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height }; };
        box.style.fontSize = 26 * k + "px"; for (const x of el.querySelectorAll("button")) /** @type {HTMLElement} */ (x).style.fontSize = 22 * k + "px";   // index.html: .bb-card > div 26px, .bb-card button 22px
        const out = { win: [innerWidth, innerHeight], box: r(box), msg: r(box.firstChild), buttons: [...el.querySelectorAll("button")].map(r), clip: [...el.querySelectorAll("button")].map(x => x.scrollWidth > x.clientWidth + 1) };
        el.remove(); delete b.progress.seen.tutorialPending;
        return out;
      }, [l, scale]);
      const at = `${sz.join("×")} ${l} ×${scale}`, inside = (q, o) => q.x >= o.x - 0.5 && q.y >= o.y - 0.5 && q.x + q.w <= o.x + o.w + 0.5 && q.y + q.h <= o.y + o.h + 0.5;
      soft(inside(d.box, { x: 0, y: 0, w: d.win[0], h: d.win[1] }), `${at}: the card is on the screen`).toBe(true);
      soft(inside(d.msg, d.box), `${at}: the question is in the card`).toBe(true);
      for (const q of d.buttons) soft(inside(q, d.box), `${at}: a button is in the card`).toBe(true);
      soft(d.buttons.length === 2 && d.buttons[0].x + d.buttons[0].w <= d.buttons[1].x + 0.5, `${at}: the buttons are apart`).toBe(true);
      soft(d.clip, `${at}: no clipped button text`).toEqual([false, false]);
    }
  }
  } finally {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.evaluate(() => { window.__bb.setLang("en"); });
  }
  soft.done();
});

// AC 18: phone 667×375 pictures of one page per sheet and of the lesson's first and last step (attached to the report)
test("tutorial screenshots for the report (phone 667×375)", async ({ phone: page }, testInfo) => {
  for (const [name, pg, steps] of [["a1", 0], ["b1", 4], ["c1", 8], ["d1", 12], ["lesson1", null, 1], ["lesson7", null, 7]]) {
    await page.evaluate(([p, n]) => {
      const b = window.__bb; b.resetMenus(); b.mode = "home"; b.seedRandom(8);
      if (p !== null) { b.openPictures(); for (let i = 0; i < p; i++) b.sceneNext(); return; }
      b.openTutorial("map", "game1");
      for (let i = 1; i < n; i++) { b.game.tut.t = b.CFG.TUTORIAL.stepMax; b.update(1 / 60); }
    }, [pg, steps]);
    await frames(page);
    const file = testInfo.outputPath(`tutorial-${name}-667.png`);
    await page.screenshot({ path: file });
    await testInfo.attach(`tutorial-${name}-667`, { path: file, contentType: "image/png" });
  }
  await page.evaluate(() => { window.__bb.tutorialSkip(); });
});

// SPEC-107 (B13): the Oops card's Home (and the pause menu's Home / Map) leaves a practice game without tutorialEnd
test("Home or Map from a practice game forgets the tutorial: no steps, no practice game in the next level", async ({ simPage: page }) => {
  for (const leave of ["toHome", "toMap"]) {
    await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.openPractice(); });
    expect(await page.evaluate(() => [window.__bb.mode, window.__bb.tutorial && window.__bb.tutorial.step, window.__bb.game.tutorialGame])).toEqual(["play", "game1", 1]);
    await page.evaluate(l => { window.__bb[l](); }, leave);
    expect(await page.evaluate(() => [window.__bb.tutorial, window.__bb.game.tutorialGame]), `${leave}: forgotten`).toEqual([null, 0]);
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
    expect(await page.evaluate(() => window.__bb.game.tutorialGame), `${leave}: the next level is an ordinary one`).toBe(0);
  }
});

test("leaving a practice through the Oops card keeps the world the kid was in", async ({ page }) => {
  await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.worlds.park.won[20] = true; b.world = "field"; b.level = 3; b.mode = "story"; b.openTutorial("story", "game1"); b.openTutorial("story", "ready"); b.reportError(new Error("test: a broken page")); });
  await page.click("#oops button:has-text('Home')");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.world, window.__bb.level, window.__bb.tutorial])).toEqual(["home", "field", 3, null]);
});

// SPEC-126 AC 10: the client draws "Super!" from the core's hint event: for a finished step, not for one that timed out
test("a finished lesson step shows Super! once; a step that times out does not", { tag: "@fast" }, async ({ simPage: page }) => {
  const r = await page.evaluate(() => {
    const b = window.__bb, T = b.CFG.TUTORIAL;
    const supers = () => b.texts.filter(t => t.text === b.I18N.en.tut.super).length;
    b.mode = "home"; b.openTutorial("map", "game1");
    b.game.tut.t = T.stepMax; b.update(1 / 60);
    const timedOut = [b.game.tut.step, supers()];
    // a hug from behind: the two steps left of the hugging part end together
    const big = b.big, p = b.littles[0];
    Object.assign(p, { x: big.x - Math.cos(big.dir) * (big.r + p.r), y: big.y - Math.sin(big.dir) * (big.r + p.r) });
    b.update(1 / 60);
    return { timedOut, done: [b.game.tut.step, supers()] };
  });
  expect(r).toEqual({ timedOut: [2, 0], done: [4, 1] });
});
