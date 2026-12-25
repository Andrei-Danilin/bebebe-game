// SPEC-127 (the kids: less reading; numbers and words придуманы Claude): a short picture tip at the first meeting — the boots, the cloak, the shield, the mittens, the first sticker.
// One plate in the place of "Dad heard you", once per device (seen.tip_*), for the device's own kids, never in the lesson.
const { test, expect } = require("./pw");
const { openGame, reloadGame, storedSave, softly, step, LANGS } = require("./helpers");
const { MOCK, setUrl, mockServer, human, BOT, tap, snapLittle, snapshotOf } = require("./online-mock");

const IDS = ["boots", "cloak", "shield", "mittens", "find"];
// a level with a calm Dad at home, in play; the tip cards of the worlds are not in the way (startGame passes the level card by)
const startLevel = ({ players = 1, level = 1, mittens = null } = {}) => {
  const b = window.__bb;
  if (mittens) { b.progress.inv[mittens] = 3; b.progress.equip[0] = mittens; }
  b.world = "park"; b.level = level; b.startGame(players); b.mode = "play";
  Object.assign(b.game.big, { state: "look", timer: 1e9, x: 900, y: 600 });
};
const start = (page, opts = {}) => page.evaluate(startLevel, opts);
// a rendered page runs on in real time between two evaluates (a slow runner loses seconds there): a test of an exact time on such a page does its whole scenario in one
// evaluate, with these in the page: __start (startLevel) and __step (game seconds, as helpers.js step)
const inPage = page => page.evaluate(`window.__start = ${startLevel}; window.__step = sec => { const b = window.__bb; for (let i = 0; i < Math.round(sec / b.CFG.STEP); i++) b.update(b.CFG.STEP); };`);
const tip = page => page.evaluate(() => window.__bb.meetTip);
const tipId = async page => (await tip(page))?.id ?? null;
const give = (page, kind, i = 0) => page.evaluate(([k, i]) => { window.__bb.littles[i].fx[k] = 8; }, [kind, i]);
const seen = page => page.evaluate(() => Object.fromEntries(Object.entries(window.__bb.progress.seen).filter(([k]) => k.startsWith("tip_"))));
const TIME = 3.5, READ = 1.5;
// beside the level's hidden sticker, `cells` away (towards the middle of the field)
const nearSticker = (page, cells) => page.evaluate(n => {
  const b = window.__bb, c = b.game.find.cell, x = (c.x + 0.5) * 32;
  Object.assign(b.game.littles[0], { x: x + (x < 480 ? n : -n) * 32, y: (c.y + 0.5) * 32, kx: 0, ky: 0 });
}, cells);
const openTips = (page, opts = {}) => openGame(page, { sim: true, tips: true, ...opts });
// (the "Dad heard you" plate is drawn state: its tests need a rendered page)

for (const kind of ["boots", "cloak", "shield"]) {
  test(`SPEC-127 AC 1: the ${kind} tip comes once, for LOOK.TIP_LOOK.time, never again — not after a reload`, { tag: "@fast" }, async ({ page }) => {
    const errors = await openTips(page);
    await start(page);
    await step(page, 0.1);
    expect(await tipId(page), "nothing without the thing").toBe(null);
    await give(page, kind);
    await step(page, 0.1);
    expect(await tip(page)).toMatchObject({ id: kind, text: await page.evaluate(k => window.__bb.I18N.en.tips[k], kind) });
    expect(await page.evaluate(() => window.__bb.CFG.TIP_LOOK.time)).toBe(TIME);
    await step(page, TIME - 0.3);
    expect(await tipId(page), "still up").toBe(kind);
    await step(page, 0.4);
    expect(await tipId(page), "over").toBe(null);
    expect((await seen(page))["tip_" + kind]).toBe(true);
    await give(page, kind); await step(page, 0.2);
    expect(await tipId(page), "not twice in a level").toBe(null);
    expect((await storedSave(page)).progress.seen["tip_" + kind]).toBe(true);
    await reloadGame(page);
    await start(page); await give(page, kind); await step(page, 0.2);
    expect(await tipId(page), "not after a reload").toBe(null);
    expect(errors).toEqual([]);
  });
}

test("SPEC-127 AC 2: a level begun with mittens on says how many hearts a hug takes", async ({ page }) => {
  for (const [kind, n] of [["mittens", 2], ["mega", 3]]) {
    await openTips(page);                                              // (a second opening keeps the device's save)
    await page.evaluate(() => { window.__bb.progress.seen.tip_mittens = false; });
    await start(page, { mittens: kind });
    await step(page, 0.05);
    expect(await tip(page), kind).toMatchObject({ id: "mittens", text: `A hug takes ${n} hearts!` });
    await step(page, TIME);
    expect((await seen(page)).tip_mittens).toBe(true);
  }
});

test("SPEC-127 AC 3: near the hidden sticker, only while this device has none", async ({ page }) => {
  await openTips(page);
  await start(page, { level: 3 });
  await nearSticker(page, 6); await step(page, 0.05);
  expect(await tipId(page), "too far").toBe(null);
  await page.evaluate(() => { window.__bb.progress.finds["city-1"] = new Date().toISOString(); });
  await nearSticker(page, 3.5); await step(page, 0.05);
  expect(await tipId(page), "a sticker was found before").toBe(null);
  await page.evaluate(() => { delete window.__bb.progress.finds["city-1"]; });
  await step(page, 0.05);
  expect(await tip(page)).toMatchObject({ id: "find", text: "A sticker! Grab it!" });
});

test.describe("on the screen", () => {
  test.use({ viewport: { width: 960, height: 640 } });
  test("SPEC-127 AC 3, 4: the plate and the ring at the sticker while it is up", async ({ page }) => {
    const errors = await openGame(page, { tips: true });
    await start(page, { level: 3 });
    await page.waitForFunction(() => window.__bb.artInfo.pending === 0);   // (the sticker's picture, asked for by its 3D quad)
    await inPage(page);
    const d = await page.evaluate(() => {
      const b = window.__bb, c = b.game.find.cell, x = (c.x + 0.5) * 32, n = "sticker_" + b.game.find.id.replace("-", "_");
      Object.assign(b.game.littles[0], { x: x + (x < 480 ? 3.5 : -3.5) * 32, y: (c.y + 0.5) * 32, kx: 0, ky: 0 });
      b.update(1 / 60); b.resetArtUse(); b.drawNow();
      const up = { ...b.meetTipDrawn, drawn: b.artUse[n] || 0, plates: b.hudRects.map(r => r.id), heard: b.heardHint };
      Object.assign(b.CFG.TIP_LOOK, { time: 0.01, read: 0 }); b.update(1 / 60); b.drawNow();
      return { ...up, after: b.meetTipDrawn };
    });
    expect(!!d.mark, "the ring at the sticker").toBe(true);
    expect(d.plates.filter(id => id === "meetTip" || id === "heardHint")).toEqual(["meetTip"]);
    expect(d.heard).toBe(null);
    expect(d.drawn, "the sticker's picture on the plate and over its ring (a bush or a roof may hide the 3D one)").toBe(2);
    expect(d.after, "plate and ring gone together").toEqual({ rect: null, mark: null });
    expect(errors).toEqual([]);
  });
});

test("SPEC-127 AC 4: a running heard plate is let finish, a later one waits for the tip", async ({ page }) => {
  await openGame(page, { tips: true });
  await inPage(page);
  const r = await page.evaluate(time => {
    window.__start();
    const b = window.__bb, step = window.__step, HEAR = b.CFG.HEAR_HINT_TIME, now = () => [!!b.heardHint, b.meetTip?.id ?? null];
    const hint = () => { b.game.fx.push({ type: "hint", kind: "heard", slot: "p1" }); b.update(1 / 60); };   // the core's own event
    hint(); b.littles[0].fx.boots = 8; step(0.5);
    const waits = now();
    step(HEAR);
    const after = now();
    hint(); step(1);
    const held = now();
    step(time - 1);
    const then = [...now(), b.progress.seen.tip_boots];
    step(HEAR - 1);
    return { waits, after, held, then, last: !!b.heardHint };
  }, TIME);
  // the heard plate first: the tip waits, and takes the place when it ends
  expect(r.waits, "waits for the heard plate").toEqual([true, null]);
  expect(r.after).toEqual([false, "boots"]);
  // the heard hint that comes while the tip is up waits its turn too, and loses no time
  expect(r.held).toEqual([false, "boots"]);
  expect(r.then).toEqual([true, null, true]);
  expect(r.last, "its whole time").toBe(true);
});

test("SPEC-127 AC 4: Found it! and the kit hint win, a cut or late tip is not seen", async ({ page }) => {
  await openTips(page);
  await start(page, { level: 3 });
  // the sticker's tip and boots tip are both due: the tip in order, then Found it! cuts it
  await page.evaluate(() => { window.__bb.progress.seen.tip_find = true; });
  await give(page, "boots"); await step(page, 0.05);
  expect(await tipId(page)).toBe("boots");
  await nearSticker(page, 0); await step(page, 0.1);
  expect([await tipId(page), (await seen(page)).tip_boots, await page.evaluate(() => window.__bb.finds.banner)]).toEqual([null, false, "Found it!"]);
  // its reason ends before the place is free: not seen, comes at the next meeting
  await page.evaluate(() => { window.__bb.littles[0].fx.boots = 0.2; });
  await step(page, 4);
  expect([await tipId(page), (await seen(page)).tip_boots]).toEqual([null, false]);
  await give(page, "boots"); await step(page, 0.05);
  expect(await tipId(page)).toBe("boots");
  // the kit hint wins
  await page.evaluate(() => {
    const b = window.__bb; b.progress.inv.rescues = 2; Object.assign(b.littles[0], { state: "down", downTimer: 20 });
    b.game.fx.push({ type: "hint", kind: "kit", slot: "p1" });
  });
  await step(page, 0.05);
  expect([await tipId(page), (await seen(page)).tip_boots]).toEqual([null, false]);
});

for (const [kind, end] of [["cloak", l => { l.fx.cloak = 0; }], ["shield", l => { l.fx.shield = 0; }]]) {
  test(`SPEC-127 AC 4: the plate goes down when the ${kind} ends, not seen before LOOK.TIP_LOOK.read`, async ({ page }) => {
    await openTips(page);
    await start(page);
    for (const [up, isSeen] of [[READ - 0.2, false], [READ + 0.2, true]]) {
      await give(page, kind); await step(page, up);
      expect(await tipId(page)).toBe(kind);
      await page.evaluate(`(${end})(window.__bb.littles[0])`);   // a push pops the shield, the cloak runs out
      await step(page, 0.05);
      expect([await tipId(page), (await seen(page))["tip_" + kind]], `ended after ${up} s`).toEqual([null, isSeen]);
    }
    expect((await storedSave(page)).progress.seen["tip_" + kind]).toBe(true);
  });
}

test("SPEC-127 AC 4: walking away from the sticker takes its plate down", async ({ page }) => {
  await openTips(page);
  await start(page, { level: 3 });
  await nearSticker(page, 3.5); await step(page, 0.5);
  expect(await tipId(page)).toBe("find");
  await nearSticker(page, 5); await step(page, 0.05);
  expect(await tipId(page), "past TIP_LOOK.near, inside TIP_LOOK.leave: it stays").toBe("find");
  await nearSticker(page, 6.5); await step(page, 0.05);
  expect([await tipId(page), (await seen(page)).tip_find]).toEqual([null, false]);
});

test("SPEC-127 AC 4: two tips due at once come one after the other, in the table's order", async ({ page }) => {
  await openTips(page);
  await start(page);
  await give(page, "shield"); await give(page, "boots"); await step(page, 0.05);
  expect(await tipId(page)).toBe("boots");
  await step(page, TIME);
  expect(await tipId(page)).toBe("shield");
});

test("SPEC-127 AC 7, 8: every tip of the table has its seen id and its words in four languages", { tag: "@fast" }, async ({ page }) => {
  await openTips(page);
  const r = await page.evaluate(() => { const b = window.__bb; return { ids: b.tipIds, seen: Object.keys(b.progress.seen), words: b.LANGS.map(l => Object.keys(b.I18N[l].tips)) }; });
  expect([...r.ids].sort()).toEqual([...IDS].sort());
  for (const id of r.ids) expect(r.seen).toContain("tip_" + id);
  for (const words of r.words) expect(words.sort()).toEqual([...r.ids].sort());
});

test.describe("touch", () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  test("SPEC-127 AC 8: while a tip is up the drag-your-finger line is not drawn", async ({ page }) => {
    const errors = await openGame(page, { tips: true, query: "?phone=1" });
    await inPage(page);
    const [up, after] = await page.evaluate(time => {
      window.__start({ mittens: "mittens" });
      const b = window.__bb, plates = () => { b.drawNow(); return b.hudRects.map(r => r.id).filter(id => id === "hint" || id === "meetTip"); };
      b.update(1 / 60);
      const first = plates();
      window.__step(time + 0.1);   // (a tick more than its time: the plate ages from the tick after it comes)
      return [first, plates()];
    }, TIME);
    expect(up).toEqual(["meetTip"]);
    expect(after, "the line comes back while its own time runs").toEqual(["hint"]);
    expect(errors).toEqual([]);
  });
});

test("SPEC-127 AC 5: no tip in the lesson or for a bot's thing; its time stands still in the pause", async ({ page }) => {
  await openTips(page);
  await start(page);
  await give(page, "shield", 1); await step(page, 0.2);
  expect(await tipId(page), "a bot's shield").toBe(null);
  await give(page, "shield"); await step(page, 0.1);
  const t0 = (await tip(page)).t;
  await page.evaluate(() => { const b = window.__bb; b.mode = "pause"; b.frame(1); b.frame(1); });
  expect((await tip(page)).t).toBe(t0);
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.resetMenus(); b.openTutorial("map", "game1"); });
  await page.evaluate(() => { window.__bb.littles[0].fx.cloak = 8; });
  await step(page, 0.2);
  expect([await page.evaluate(() => !!window.__bb.tutorial), await tipId(page)]).toEqual([true, null]);
});

test("SPEC-127 AC 6: two players — the tip comes for either of them, once", async ({ page }) => {
  await openTips(page);
  await start(page, { players: 2 });
  await give(page, "cloak", 1); await step(page, 0.05);
  expect(await tipId(page), "the second player's cloak").toBe("cloak");
  await step(page, TIME);
  await give(page, "cloak"); await step(page, 0.05);
  expect(await tipId(page)).toBe(null);
});

// a level of an online room as kid p2 (slot 1), the Room placing stickers; `feed(mine, other)` sends snapshots: fields of this kid and of the friend in slot 0
async function onlineLevel(page) {
  await setUrl(page, MOCK);
  const errors = await openGame(page, { tips: true, quality: "low" });
  const mock = await mockServer(page, { slots: [human(0, 0), human(1, 1), BOT, BOT, BOT], slot: 1, onHello: ws => {
    ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1, finds: true }));
    ws.send(JSON.stringify({ ...mock.state(), phase: "play", world: "park", n: 3 }));   // (a level with a sticker)
  } });
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  let tick = 1;
  const feed = async (mine, other = {}) => {
    for (let i = 0; i < 8; i++) { mock.ws.send(JSON.stringify(snapshotOf(tick++, [0, 1, 2, 3, 4].map(k => snapLittle(k, [other, mine][k]))))); await page.waitForTimeout(100); }
  };
  return { errors, feed };
}
test("SPEC-127 AC 6: online, a kid's own things only", async ({ page }) => {
  test.setTimeout(90_000);
  const { errors, feed } = await onlineLevel(page);
  await feed({}, { fx: [8, 8, 8] });
  expect(await tipId(page), "a friend's things").toBe(null);
  await feed({ fx: [8, 0, 0] });
  await expect.poll(() => tipId(page)).toBe("boots");
  expect(errors).toEqual([]);
});

test("SPEC-127 AC 3, 6: online, the sticker counts only while this kid's own part is open", async ({ page }) => {
  test.setTimeout(90_000);
  const { errors, feed } = await onlineLevel(page);
  const cell = await page.evaluate(() => window.__bb.game.find.cell), beside = { x: (cell.x + 0.5) * 32 + (cell.x < 15 ? 64 : -64), y: (cell.y + 0.5) * 32 };
  const part = state => page.evaluate(s => { window.__bb.game.find.parts.p2 = s; }, state);
  await part("taken"); await feed(beside);
  expect(await tipId(page), "his part is taken").toBe(null);
  await part("open"); await feed(beside);
  await expect.poll(() => tipId(page)).toBe("find");
  await part("taken"); await feed(beside);
  expect(await tipId(page), "taken while the plate is up").toBe(null);
  expect(errors).toEqual([]);
});

test("SPEC-127 AC 7: an old save has no tip seen, a broken value counts as not seen, a fresh progress brings them back", async ({ page }) => {
  await openTips(page);
  const r = await page.evaluate(ids => {
    const b = window.__bb, flags = p => ids.map(id => p.seen["tip_" + id]);
    const old = flags(b.loadProgress({ coins: 5, seen: { snake: true } }));
    const broken = flags(b.loadProgress({ seen: { tip_boots: "yes", tip_cloak: 1, tip_shield: {}, tip_mittens: null, tip_find: true } }));
    for (const id of ids) b.progress.seen["tip_" + id] = true;
    b.resetProgress();                                     // "Erase all data" starts from the same fresh progress
    return { old, broken, fresh: flags(b.progress), version: JSON.parse((b.save.flush(), localStorage.getItem("bebebe-save"))).version };
  }, IDS);
  expect(r.old).toEqual([false, false, false, false, false]);
  expect(r.broken).toEqual([false, false, false, false, true]);
  expect(r.fresh).toEqual([false, false, false, false, false]);
  expect(r.version).toBe(3);
});

test("SPEC-127 AC 8: the words are short (5 words at most in en and ru)", { tag: "@fast" }, async ({ page }) => {
  await openTips(page);
  const r = await page.evaluate(() => ["en", "ru"].flatMap(l => Object.entries(window.__bb.I18N[l].tips).flatMap(([id, t]) => (id === "mittens" ? [t(2), t(3)] : [t]))));
  expect(r).toHaveLength(12);
  for (const t of r) expect(t.split(/\s+/).length, t).toBeLessThanOrEqual(5);
});

// every tip's plate, drawn by a real game (in the page), on the screen and clear of the buttons
const draw = ([lang, scale, id]) => {
  const b = window.__bb; b.setLang(lang); b.CFG.TEXT_TEST_SCALE = scale;
  for (const k of Object.keys(b.progress.seen)) if (k.startsWith("tip_")) b.progress.seen[k] = false;
  b.world = "park"; b.level = id === "find" ? 3 : 1;
  b.progress.equip[0] = id === "mittens" ? "mega" : "none"; b.progress.inv.mega = 3; b.progress.inv.kisses = 3;
  b.startGame(1); b.mode = "play";
  const l = b.game.littles[0];
  if (id === "find") { const c = b.game.find.cell; Object.assign(l, { x: (c.x + 0.5) * 32 + (c.x < 15 ? 112 : -112), y: (c.y + 0.5) * 32 }); }
  else if (id !== "mittens") l.fx[id] = 8;
  b.update(1 / 60); b.drawNow();
  return { tip: b.meetTip, r: b.meetTipDrawn.rect, ui: b.uiSize, buttons: b.buttonRects, plates: b.hudRects, spilled: b.textOverflows };
};
const hits = (r, q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h;
// the plate's room: nothing under it (on a phone the 💋 button is there to keep clear of), all of it on the screen
function placeProblems({ r, ui, buttons, plates }, phone) {
  const out = [...buttons, ...plates.filter(q => q.id !== "meetTip")].filter(q => hits(r, q)).map(q => `over ${q.id}`);
  if (phone && !buttons.some(q => q.id === "kiss:0")) out.push("no 💋 button to keep clear of");
  if (r.x < 0 || r.y < 0 || r.x + r.w > ui.w + 0.01 || r.y + r.h > ui.h + 0.01) out.push("leaves the screen");
  return out;
}
function problems(shot, id, phone) {
  const { tip, r, spilled } = shot;
  if (tip?.id !== id || !r) return [`no plate (${tip?.id})`];
  const out = placeProblems(shot, phone);
  if (r.text !== tip.text || r.rows.join(" ").replace(/\s+/g, " ") !== tip.text) out.push(`cut "${r.rows}"`);
  const over = spilled.filter(q => tip.text.includes(q.text));   // (the plate's own words; the other HUD texts have their tests)
  if (over.length) out.push(`overflow ${JSON.stringify(over)}`);
  return out;
}
for (const [label, vp, query, phone] of [["desktop 1280×720", { width: 1280, height: 720 }, "", false], ["phone 667×375", { width: 667, height: 375 }, "?phone=1", true], ["phone 640×360", { width: 640, height: 360 }, "?phone=1", true]]) {
  test.describe(label, () => {
    test.use({ viewport: vp, ...(phone ? { hasTouch: true, isMobile: true } : {}) });
    test(`SPEC-127 AC 8: the plates fit in every language with wide fonts (${label})`, async ({ page }) => {
      test.setTimeout(120_000);
      const errors = await openGame(page, { tips: true, query });
      await page.waitForFunction(() => window.__bb.artInfo.done);
      const soft = softly();
      for (const lang of LANGS) for (const id of IDS) soft(problems(await page.evaluate(draw, [lang, 1.3, id]), id, phone), `${lang} ${id}`).toEqual([]);
      soft.done();
      expect(errors).toEqual([]);
    });
  });
}
