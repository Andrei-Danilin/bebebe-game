// SPEC-127 (the kids: less reading; numbers and words придуманы Claude): a short picture tip at the first meeting — the boots, the cloak, the shield, the mittens, the first sticker.
// One plate in the place of "Dad heard you", once per device (seen.tip_*), for the device's own kids, never in the lesson.
const { test, expect } = require("./pw");
const { openGame, reloadGame, storedSave, frames, softly, LANGS } = require("./helpers");
const { MOCK, setUrl, human, BOT, waitView, tap } = require("./online-mock");

const IDS = ["boots", "cloak", "shield", "mittens", "find"];
// a level with a calm Dad at home, in play; the tip cards of the worlds are not in the way (startGame passes the level card by)
const start = (page, opts = {}) => page.evaluate(({ players = 1, level = 1, mittens = null }) => {
  const b = window.__bb;
  if (mittens) { b.progress.inv[mittens] = 3; b.progress.equip[0] = mittens; }
  b.world = "park"; b.level = level; b.startGame(players); b.mode = "play";
  Object.assign(b.game.big, { state: "look", timer: 1e9, x: 900, y: 600 });
}, opts);
const run = (page, seconds) => page.evaluate(s => { const b = window.__bb, dt = b.CFG.STEP; for (let i = 0; i < Math.round(s / dt); i++) b.update(dt); }, seconds);
const tip = page => page.evaluate(() => window.__bb.meetTip);
const tipId = async page => (await tip(page))?.id ?? null;
const give = (page, kind, i = 0) => page.evaluate(([k, i]) => { window.__bb.littles[i].fx[k] = 8; }, [kind, i]);
const seen = page => page.evaluate(() => Object.fromEntries(Object.entries(window.__bb.progress.seen).filter(([k]) => k.startsWith("tip_"))));
const TIME = 3.5;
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
    await run(page, 0.1);
    expect(await tipId(page), "nothing without the thing").toBe(null);
    await give(page, kind);
    await run(page, 0.1);
    expect(await tip(page)).toMatchObject({ id: kind, text: await page.evaluate(k => window.__bb.I18N.en.tips[k], kind) });
    expect(await page.evaluate(() => window.__bb.CFG.TIP_LOOK.time)).toBe(TIME);
    await run(page, TIME - 0.3);
    expect(await tipId(page), "still up").toBe(kind);
    await run(page, 0.4);
    expect(await tipId(page), "over").toBe(null);
    expect((await seen(page))["tip_" + kind]).toBe(true);
    await give(page, kind); await run(page, 0.2);
    expect(await tipId(page), "not twice in a level").toBe(null);
    expect((await storedSave(page)).progress.seen["tip_" + kind]).toBe(true);
    await reloadGame(page);
    await start(page); await give(page, kind); await run(page, 0.2);
    expect(await tipId(page), "not after a reload").toBe(null);
    expect(errors).toEqual([]);
  });
}

test("SPEC-127 AC 2: a level begun with mittens on says how many hearts a hug takes", async ({ page }) => {
  for (const [kind, n] of [["mittens", 2], ["mega", 3]]) {
    await openTips(page);                                              // (a second opening keeps the device's save)
    await page.evaluate(() => { window.__bb.progress.seen.tip_mittens = false; });
    await start(page, { mittens: kind });
    await run(page, 0.05);
    expect(await tip(page), kind).toMatchObject({ id: "mittens", text: `A hug takes ${n} hearts!` });
    await run(page, TIME);
    expect((await seen(page)).tip_mittens).toBe(true);
  }
});

test("SPEC-127 AC 3: near the hidden sticker, only while this device has none", async ({ page }) => {
  await openTips(page);
  await start(page, { level: 3 });
  await nearSticker(page, 6); await run(page, 0.05);
  expect(await tipId(page), "too far").toBe(null);
  await page.evaluate(() => { window.__bb.progress.finds["city-1"] = new Date().toISOString(); });
  await nearSticker(page, 3.5); await run(page, 0.05);
  expect(await tipId(page), "a sticker was found before").toBe(null);
  await page.evaluate(() => { delete window.__bb.progress.finds["city-1"]; });
  await run(page, 0.05);
  expect(await tip(page)).toMatchObject({ id: "find", text: "A sticker! Grab it!" });
});

test.describe("on the screen", () => {
  test.use({ viewport: { width: 960, height: 640 } });
  test("SPEC-127 AC 3, 4: the plate and the ring at the sticker while it is up", async ({ page }) => {
    const errors = await openGame(page, { tips: true });
    await start(page, { level: 3 });
    await nearSticker(page, 3.5);
    await page.evaluate(() => { window.__bb.CFG.TIP_LOOK.time = 60; window.__bb.update(1 / 60); });
    await page.waitForFunction(() => window.__bb.meetTipDrawn?.mark);
    const d = await page.evaluate(() => ({ ...window.__bb.meetTipDrawn, plates: window.__bb.hudRects.map(r => r.id), heard: window.__bb.heardHint }));
    expect(d.plates.filter(id => id === "meetTip" || id === "heardHint")).toEqual(["meetTip"]);
    expect(d.heard).toBe(null);
    await page.evaluate(() => { const b = window.__bb; b.CFG.TIP_LOOK.time = 0.01; b.update(1 / 60); });
    await frames(page);
    expect(await page.evaluate(() => window.__bb.meetTipDrawn), "plate and ring gone together").toEqual({ rect: null, mark: null });
    expect(errors).toEqual([]);
  });
});

test("SPEC-127 AC 4: a running heard plate is let finish, a later one waits for the tip", async ({ page }) => {
  await openGame(page, { tips: true });
  await start(page);
  const hint = kind => page.evaluate(k => { window.__bb.game.fx.push({ type: "hint", kind: k, slot: "p1" }); window.__bb.update(1 / 60); }, kind);   // the core's own event
  const heard = () => page.evaluate(() => !!window.__bb.heardHint);
  // the heard plate first: the tip waits, and takes the place when it ends
  await hint("heard"); await give(page, "boots"); await run(page, 0.5);
  expect([await heard(), await tipId(page)], "waits for the heard plate").toEqual([true, null]);
  await run(page, await page.evaluate(() => window.__bb.CFG.HEAR_HINT_TIME));
  expect([await heard(), await tipId(page)]).toEqual([false, "boots"]);
  // the heard hint that comes while the tip is up waits its turn too, and loses no time
  await hint("heard"); await run(page, 1);
  expect([await heard(), await tipId(page)]).toEqual([false, "boots"]);
  await run(page, TIME - 1);
  expect([await heard(), await tipId(page), (await seen(page)).tip_boots]).toEqual([true, null, true]);
  await run(page, await page.evaluate(() => window.__bb.CFG.HEAR_HINT_TIME) - 1);
  expect(await heard(), "its whole time").toBe(true);
});

test("SPEC-127 AC 4: Found it! and the kit hint win, a cut or late tip is not seen", async ({ page }) => {
  await openTips(page);
  await start(page, { level: 3 });
  // the sticker's tip and boots tip are both due: the tip in order, then Found it! cuts it
  await page.evaluate(() => { window.__bb.progress.seen.tip_find = true; });
  await give(page, "boots"); await run(page, 0.05);
  expect(await tipId(page)).toBe("boots");
  await nearSticker(page, 0); await run(page, 0.1);
  expect([await tipId(page), (await seen(page)).tip_boots, await page.evaluate(() => window.__bb.finds.banner)]).toEqual([null, false, "Found it!"]);
  // its reason ends before the place is free: not seen, comes at the next meeting
  await page.evaluate(() => { window.__bb.littles[0].fx.boots = 0.2; });
  await run(page, 4);
  expect([await tipId(page), (await seen(page)).tip_boots]).toEqual([null, false]);
  await give(page, "boots"); await run(page, 0.05);
  expect(await tipId(page)).toBe("boots");
  // the kit hint wins
  await page.evaluate(() => {
    const b = window.__bb; b.progress.inv.rescues = 2; Object.assign(b.littles[0], { state: "down", downTimer: 20 });
    b.game.fx.push({ type: "hint", kind: "kit", slot: "p1" });
  });
  await run(page, 0.05);
  expect([await tipId(page), (await seen(page)).tip_boots]).toEqual([null, false]);
});

test("SPEC-127 AC 5: no tip in the lesson or for a bot's thing; its time stands still in the pause", async ({ page }) => {
  await openTips(page);
  await start(page);
  await give(page, "shield", 1); await run(page, 0.2);
  expect(await tipId(page), "a bot's shield").toBe(null);
  await give(page, "shield"); await run(page, 0.1);
  const t0 = (await tip(page)).t;
  await page.evaluate(() => { const b = window.__bb; b.mode = "pause"; b.frame(1); b.frame(1); });
  expect((await tip(page)).t).toBe(t0);
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.resetMenus(); b.openTutorial("map", "game1"); });
  await page.evaluate(() => { window.__bb.littles[0].fx.cloak = 8; });
  await run(page, 0.2);
  expect([await page.evaluate(() => !!window.__bb.tutorial), await tipId(page)]).toEqual([true, null]);
});

test("SPEC-127 AC 6: two players — the tip comes for either of them, once", async ({ page }) => {
  await openTips(page);
  await start(page, { players: 2 });
  await give(page, "cloak", 1); await run(page, 0.05);
  expect(await tipId(page), "the second player's cloak").toBe("cloak");
  await run(page, TIME);
  await give(page, "cloak"); await run(page, 0.05);
  expect(await tipId(page)).toBe(null);
});

test("SPEC-127 AC 6: online, a kid's own things only", async ({ page }) => {
  test.setTimeout(90_000);
  await setUrl(page, MOCK);
  const errors = await openGame(page, { tips: true, quality: "low" });
  const slots = [human(0, 0), human(1, 1), BOT, BOT, BOT];
  let sock = null;
  await page.routeWebSocket(/127\.0\.0\.1:59999\/ws/, ws => {
    sock = ws;
    ws.onMessage(raw => {
      const m = JSON.parse(String(raw));
      if (m.type === "hello") { ws.send(JSON.stringify({ type: "welcome", token: "t".repeat(32), slot: 1 })); ws.send(JSON.stringify({ type: "roomState", code: "K7QX2", owner: 0, world: "park", n: 1, phase: "play", locked: false, map: null, slots })); }
      else if (m.type === "ping") ws.send(JSON.stringify({ type: "pong", t: m.t }));
    });
  });
  await tap(page, "home:online");
  await page.evaluate(() => window.__bb.joinOnline("K7QX2"));
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 60000 });
  await waitView(page, "lobby").catch(() => {});
  let tick = 1;
  const kid = (i, fx) => ({ i, x: 120 + i * 40, y: 220, d: 0, st: "ok", k: 0, mv: 0, sp: 0, w: 0, dn: 0, rs: 0, dz: 0, ha: 0, iv: 0, fx, ks: 0, kt: 0, gc: 0 });
  const push = (mine, other) => sock.send(JSON.stringify({ type: "snapshot", tick: tick++, ackSeq: 0, littles: [kid(0, other), kid(1, mine), kid(2, [0, 0, 0]), kid(3, [0, 0, 0]), kid(4, [0, 0, 0])],
    big: { x: 700, y: 500, d: 0, hp: 3, mhp: 3, st: "patrol", mv: 0, w: 0, stun: 0, slip: 0, sk: 0, bl: 0, kd: 0, fl: 0 }, items: [], stars: [], kisses: [], shots: [], hud: { t: 5, hugs: 0, hp: 3, mhp: 3, ph: "play" }, events: [] }));
  const feed = async (mine, other) => { for (let i = 0; i < 8; i++) { push(mine, other); await page.waitForTimeout(100); } };
  await feed([0, 0, 0], [8, 8, 8]);
  expect(await tipId(page), "a friend's things").toBe(null);
  await feed([8, 0, 0], [0, 0, 0]);
  await expect.poll(() => tipId(page)).toBe("boots");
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
  b.progress.equip[0] = id === "mittens" ? "mega" : "none"; b.progress.inv.mega = 3;
  b.startGame(1); b.mode = "play";
  const l = b.game.littles[0];
  if (id === "find") { const c = b.game.find.cell; Object.assign(l, { x: (c.x + 0.5) * 32 + (c.x < 15 ? 112 : -112), y: (c.y + 0.5) * 32 }); }
  else if (id !== "mittens") l.fx[id] = 8;
  b.update(1 / 60); b.drawNow();
  return { tip: b.meetTip, r: b.meetTipDrawn.rect, ui: b.uiSize, buttons: b.buttonRects, spilled: b.textOverflows };
};
const hits = (r, q) => r.x < q.x + q.w && q.x < r.x + r.w && r.y < q.y + q.h && q.y < r.y + r.h;
function problems({ tip, r, ui, buttons, spilled }, id) {
  if (tip?.id !== id || !r) return [`no plate (${tip?.id})`];
  const out = buttons.filter(q => hits(r, q)).map(q => `over the button ${q.id}`);
  if (r.x < 0 || r.y < 0 || r.x + r.w > ui.w + 0.01 || r.y + r.h > ui.h + 0.01) out.push("leaves the screen");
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
      for (const lang of LANGS) for (const id of IDS) soft(problems(await page.evaluate(draw, [lang, 1.3, id]), id), `${lang} ${id}`).toEqual([]);
      soft.done();
      expect(errors).toEqual([]);
    });
  });
}
