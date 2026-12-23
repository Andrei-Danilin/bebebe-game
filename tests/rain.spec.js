// SPEC-051 AC 7, 8, 12: the coin rain after a boss, on the client — the banner and countdown, the coins, the HUD count, pause and leaving, the win line.
// The rules themselves (counts, placement, collecting, the reward part) are in tests/core/rain.test.mjs.
const { test, expect } = require("./pw");
const { openGame, step, frames, LANGS, startBoss } = require("./helpers");

// steps the game until it is in the coin rain (the hug, Dad's walk home): returns the seconds it took
const toRain = (page, max = 8) => page.evaluate(max => { const b = window.__bb; let t = 0; while (b.game.phase !== "rain" && t < max) { b.update(1 / 60); t += 1 / 60; } return t; }, max);
// the scripted walk: every player walks to the nearest coin by the way round (the core's autopilot does it through the players' own inputs, as a kid's stick would) for `sec` of the game
// (it ends with the rain); `_players` is only for the reader: the autopilot plays every player of the game
async function walk(page, sec, _players = 1) {
  return page.evaluate(sec => {
    const b = window.__bb;
    b.autopilot(true, "careful");
    for (let i = 0; i < Math.round(sec * 60) && b.game.phase === "rain"; i++) b.update(1 / 60);
    b.autopilot(false);
    return { phase: b.game.phase, got: { ...b.game.rain.got } };
  }, sec);
}
// a rendered page in the first moment of the rain, paused (the real-time loop does not run in pause: the rain holds at what the test sets); returns the page's errors
async function pausedRain(page) {
  const errors = await openGame(page);
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  await page.evaluate(() => { window.__bb.mode = "pause"; });
  await frames(page);
  return errors;
}
const rainLine = page => page.evaluate(() => { const r = window.__bb.lastReward; return r && (r.parts.find(p => p.reason === "rain") || { amount: 0 }).amount; });

test("level 20: the debug win, Dad walks home, the rain starts, a scripted walk collects coins, the win line equals the collected", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page);
  await step(page, 0.2);
  expect(await page.evaluate(() => window.__bb.game.phase)).toBe("hugEnd");
  await step(page, 1.1);
  expect(await page.evaluate(() => [window.__bb.game.phase, window.__bb.game.big.kind])).toEqual(["kindWalk", true]);
  const t = await toRain(page);
  expect(t, "the rain starts when Dad is home or CFG.RAIN.WAIT after the win").toBeLessThanOrEqual(3.05);
  const s = await page.evaluate(() => {
    const b = window.__bb, g = b.game;
    return { mode: b.mode, wins: b.events.filter(e => e.type === "win").length, results: b.events.filter(e => e.type === "result").length, count: g.rain.count, coins: g.rain.coins.length,
      inside: g.big.inside, items: g.items.length, stars: g.bonusStars.length, states: g.littles.map(l => l.state), rain: b.rain.left };
  });
  expect(s).toMatchObject({ mode: "play", wins: 1, results: 0, count: 20, coins: 20, inside: true, items: 0, stars: 0, states: ["ok", "ok", "ok", "ok", "ok"], rain: 5 });
  const w = await walk(page, 6);
  expect(w.phase, "the rain is over after 5 s").toBe("won");
  const got = w.got.p1;
  expect(got, "the walk collected some coins").toBeGreaterThan(0);
  const d = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, coins: b.progress.coins, ledger: b.ledger().filter(e => e.reason === "rain").map(e => e.amount) }; });
  expect(d.mode).toBe("win");
  expect(await rainLine(page), "the rain line is what he collected").toBe(got);
  expect(d.ledger, "paid into the piggy bank in one line").toEqual([got]);
  expect(await page.evaluate(() => window.__bb.progress.worlds.park.won[20])).toBe(true);
  expect(errors).toEqual([]);
});

test("a replay of level 20 rains half the coins (rounded up); only level 20 rains", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page, { world: "field", replay: true });
  await step(page, 1.4); await toRain(page);
  expect(await page.evaluate(() => [window.__bb.rain.count, window.__bb.rain.coins.length])).toEqual([12, 12]);
  // level 19 wins with no rain
  await startBoss(page, { level: 19 });
  await step(page, 0.2);
  await step(page, 5);
  expect(await page.evaluate(() => [window.__bb.game.phase, window.__bb.game.rain, window.__bb.mode])).toEqual(["won", null, "win"]);
  expect(errors).toEqual([]);
});

test("two local players both collect, each count is kept, the line adds both", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page, { players: 2 });
  await step(page, 1.4); await toRain(page);
  const w = await walk(page, 6, 2);
  expect(w.phase).toBe("won");
  expect(w.got.p1, "player 1 collected").toBeGreaterThan(0);
  expect(w.got.p2, "player 2 collected").toBeGreaterThan(0);
  expect(await page.evaluate(() => window.__bb.rain.coins.filter(c => c.slot === "p1").length), "an even split").toBe(10);
  expect(await rainLine(page), "one piggy bank: both players' coins in the line").toBe(w.got.p1 + w.got.p2);
  expect(errors).toEqual([]);
});

test("leaving the level during the rain pays the win and the coins collected so far", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  const w = await walk(page, 2.5);
  expect(w.phase).toBe("rain");
  const got = w.got.p1;
  expect(got).toBeGreaterThan(0);
  await page.evaluate(() => { const b = window.__bb; b.mode = "pause"; b.toMap(); });
  const r = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, wins: b.events.filter(e => e.type === "win").length, won: b.progress.worlds.park.won[20], first: b.ledger().some(e => e.reason === "firstWin"), rain: b.ledger().filter(e => e.reason === "rain").map(e => e.amount) }; });
  expect(r).toEqual({ mode: "map", wins: 1, won: true, first: true, rain: [got] });
  expect(errors).toEqual([]);
});

test("the app hidden in the middle of the rain settles the win with the coins so far; the coins collected after are paid at the end, and the win line shows them all", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  const w1 = await walk(page, 2);
  expect(w1.phase).toBe("rain");
  const a = w1.got.p1;
  expect(a, "some coins before the hide").toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const mid = await page.evaluate(() => { const b = window.__bb; return { paid: b.ledger().filter(e => e.reason === "rain").map(e => e.amount), won: b.progress.worlds.park.won[20], mode: b.mode }; });
  expect(mid).toEqual({ paid: [a], won: true, mode: "pause" });
  const w2 = await walk(page, 6);                                        // the level goes on (the page is shown again) and ends
  expect(w2.phase).toBe("won");
  const total = w2.got.p1;
  expect(total, "more coins after the hide").toBeGreaterThan(a);
  const end = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, paid: b.ledger().filter(e => e.reason === "rain").map(e => e.amount), line: b.lastReward.parts.find(p => p.reason === "rain").amount, coins: b.lastReward.coins, parts: b.lastReward.parts.reduce((s, p) => s + p.amount, 0) }; });
  expect(end.mode).toBe("win");
  expect(end.paid.reduce((x, y) => x + y, 0), "everything collected is paid, nothing twice").toBe(total);
  expect(end.line, "the win line shows the whole count").toBe(total);
  expect(end.coins, "and the reward's total agrees with its lines").toBe(end.parts);
  expect(errors).toEqual([]);
});

test("a win settled on hide in the rain, the kid comes back, collects and leaves through the menu before the rain ends: what he collected is paid", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  const a = (await walk(page, 1.5)).got.p1;
  expect(a).toBeGreaterThan(0);
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
    Object.defineProperty(document, "hidden", { configurable: true, get: () => true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  const b2 = await walk(page, 1.5);                                       // back again, more coins, the rain is still on
  expect(b2.phase).toBe("rain");
  const total = b2.got.p1;
  expect(total).toBeGreaterThan(a);
  await page.evaluate(() => { const b = window.__bb; b.mode = "pause"; b.toMap(); });
  const r = await page.evaluate(() => { const b = window.__bb; return { mode: b.mode, paid: b.ledger().filter(e => e.reason === "rain").map(e => e.amount), wins: b.events.filter(e => e.type === "win").length }; });
  expect(r.mode).toBe("map");
  expect(r.paid.reduce((x, y) => x + y, 0), "all he collected, once").toBe(total);
  expect(r.wins).toBe(1);
  expect(errors).toEqual([]);
});

test("a kiss and a rescue kit do nothing in the rain", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  const r = await page.evaluate(() => { const b = window.__bb, g = b.game; return { kiss: b.throwKiss(0), kit: b.useRescueKit(0), kisses: g.kisses.length, hp: g.big.hp }; });
  expect(r).toEqual({ kiss: false, kit: false, kisses: 0, hp: 0 });
  expect(errors).toEqual([]);
});

// ---- the look (rendered) ----
for (const [name, size, touch] of [["desktop", { width: 960, height: 640 }, false], ["phone 667×375", { width: 667, height: 375 }, true]]) {
  test.describe(`coin rain on screen, ${name}`, () => {
    test.use({ viewport: size, hasTouch: touch, isMobile: touch });

    test(`the banner, then the countdown 5…1, the count plate and the coins; pause freezes it (${name})`, async ({ page }) => {
      test.slow();
      const errors = await openGame(page);
      await startBoss(page);
      await step(page, 1.4); await toRain(page);
      await page.evaluate(() => { window.__bb.mode = "pause"; });   // the game's real-time loop does not run in pause: the countdown holds at what the test sets
      await frames(page);
      const at = async t => { await page.evaluate(t => { window.__bb.game.rain.t = t; }, t); await frames(page); return page.evaluate(() => ({ hud: window.__bb.rainHud, rects: window.__bb.hudRects, floors: window.__bb.textFloors, rain: window.__bb.rain, ui: window.__bb.uiSize, buttons: window.__bb.buttonRects })); };
      const hold = await at(0.4);
      expect(hold.hud.rect, "the countdown shows 5 from the first moment").toMatchObject({ kind: "count", text: "5" });
      expect(hold.hud.banner, "the banner sits with the 5 in the first second").toMatchObject({ kind: "banner", text: "Coin rain!" });
      expect(hold.hud.banner.y, "under the digit").toBeGreaterThanOrEqual(hold.hud.rect.y + hold.hud.rect.h - 0.5);
      expect(hold.hud.plate.text, "the count plate").toBe("🪙 0");
      expect(hold.hud.meshes, "the coins are drawn").toBeGreaterThan(0);
      const rects = hold.rects.filter(r => r.id.startsWith("rain")), others = hold.rects.filter(r => !r.id.startsWith("rain"));
      for (const r of rects) {
        for (const o of others) expect(r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h, `${r.id} clear of ${o.id}`).toBe(false);
        expect(r.x, `${r.id} on screen`).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(hold.ui.w);
      }
      if (touch) expect(hold.hud.rect.size * hold.ui.cssW / hold.ui.w, "not below PHONE_TEXT.title").toBeGreaterThanOrEqual(hold.floors.title - 0.01);
      for (const [t, n] of [[0.0, "5"], [0.99, "5"], [1.2, "4"], [1.5, "4"], [2.4, "3"], [3.4, "2"], [4.4, "1"], [4.99, "1"]]) {
        const d = await at(t);
        expect(d.hud.rect, `at ${t} s`).toMatchObject({ kind: "count", text: n });
        expect(!!d.hud.banner, `the banner only in the first second (${t} s)`).toBe(t < 1);
        if (touch) expect(d.hud.rect.size * d.ui.cssW / d.ui.w, `count size at ${t}`).toBeGreaterThanOrEqual(d.floors.title - 0.01);
      }
      // the banner in every language, also 15 % wider than this machine's font (CI's): it shows and nothing is cut
      if (touch) {
        try {
          for (const lg of LANGS) for (const f of [1, 1.15]) {
            await page.evaluate(([lg, f]) => { window.__bb.CFG.TEXT_TEST_SCALE = f; window.__bb.setLang(lg); window.__bb.clearTextOverflows && window.__bb.clearTextOverflows(); }, [lg, f]);
            const d = await at(0.4);
            expect(!!d.hud.banner, `${lg} ×${f}: the banner is shown`).toBe(true);
            expect(d.hud.banner, `${lg} ×${f}`).toMatchObject({ kind: "banner", text: await page.evaluate(lg => window.__bb.I18N[lg].coinRain, lg) });
            expect(await page.evaluate(() => window.__bb.textOverflows.filter(q => q.text.includes("!") || q.text.includes("🪙"))), `${lg} ×${f}: nothing cut`).toEqual([]);
          }
        } finally { await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; window.__bb.setLang("en"); }); }
      }
      expect(errors).toEqual([]);
    });

    test(`pause (the real path) freezes the countdown; resume goes on (${name})`, async ({ page }) => {
      test.slow();
      const errors = await openGame(page);
      await startBoss(page);
      await step(page, 1.4); await toRain(page);
      await page.evaluate(() => { window.__bb.game.rain.t = 0.5; window.__bb.mode = "play"; });   // play: the real-time frames run the game
      await page.waitForFunction(() => window.__bb.rain.t > 0.9, null, { timeout: 20_000 });
      await page.keyboard.press("Escape");   // the real path: Escape pauses
      const t0 = await page.evaluate(() => window.__bb.rain.t);
      await page.waitForTimeout(600);
      expect(await page.evaluate(() => [window.__bb.mode, window.__bb.rain.t]), "paused: the countdown holds").toEqual(["pause", t0]);
      await page.keyboard.press("Escape");   // and resumes
      await page.waitForFunction(t => window.__bb.rain.t > t + 0.2, t0, { timeout: 20_000 });
      expect(errors).toEqual([]);
    });

    test(`the kids stay visible through the rain: no blinking (${name})`, async ({ page }) => {
      test.slow();
      const errors = await openGame(page);
      await startBoss(page);
      await step(page, 1.4); await toRain(page);
      // while PLAYING (real frames: a blink flips every 42 ms of the frame clock): a long rain so it does not end under the samples, the old time put back after
      const time0 = await page.evaluate(() => { const b = window.__bb, t = b.CFG.RAIN.TIME; b.CFG.RAIN.TIME = 60; b.mode = "play"; return t; });
      const seen = [];
      try { for (let i = 0; i < 24; i++) { await frames(page); seen.push(await page.evaluate(() => [0, 1, 4].map(i => window.__bb.model(i).root.visible))); await page.waitForTimeout(17); } }
      finally { await page.evaluate(t => { window.__bb.CFG.RAIN.TIME = t; window.__bb.mode = "pause"; }, time0); }
      expect(await page.evaluate(() => window.__bb.game.phase), "it was raining the whole time").toBe("rain");
      expect(seen.flat().every(v => v === true), `a model blinked: ${JSON.stringify(seen)}`).toBe(true);
      expect(await page.evaluate(() => window.__bb.game.littles.every(l => l.invuln === 0))).toBe(true);
      expect(errors).toEqual([]);
    });

    test(`the win screen shows the line "Coin rain +N" equal to the collected, in ru (${name})`, async ({ page }) => {
      test.slow();
      const errors = await openGame(page, { lang: "ru" });
      await startBoss(page);
      await step(page, 1.4); await toRain(page);
      await page.evaluate(() => { window.__bb.mode = "pause"; });
      const w = await walk(page, 5.5);
      expect(w.phase).toBe("won");
      await frames(page);
      const d = await page.evaluate(() => ({ mode: window.__bb.mode, hud: window.__bb.hudRects, panel: window.__bb.winPanel, buttons: window.__bb.buttonRects, rain: window.__bb.rainHud, ui: window.__bb.uiSize, art: window.__bb.artInfo }));
      expect(d.mode).toBe("win");
      const line = d.hud.find(r => r.id === "win-line:rain"), num = d.hud.find(r => r.id === "win-num:rain"), hugsLine = d.hud.find(r => r.id === "win-line:hugs"), total = d.hud.find(r => r.id === "win-line:total");
      expect(line.text).toContain("Монетный дождь");
      expect(num.text).toBe("+" + w.got.p1);
      expect(num.text).toBe("+" + (await rainLine(page)));
      if (hugsLine) expect(line.y, "after Hugs").toBeGreaterThan(hugsLine.y);
      expect(line.y, "before the total").toBeLessThan(total.y);
      for (const r of d.hud.filter(r => r.id.startsWith("win-"))) expect(r.x + r.w, `${r.id} inside the panel`).toBeLessThanOrEqual(d.panel.x + d.panel.w + 1);
      for (const b of d.buttons.filter(q => q.y > 300)) expect(d.panel.y + d.panel.h <= b.y + 0.5 || b.x + b.w <= d.panel.x || d.panel.x + d.panel.w <= b.x, `panel clear of the button ${b.id}`).toBe(true);
      expect(errors).toEqual([]);
    });
  });
}

test("the coins left at the end fade over RAIN.FADE and the meshes are cleared; a taken coin disappears", async ({ page }) => {
  test.slow();
  const errors = await pausedRain(page);
  const n0 = await page.evaluate(() => window.__bb.rainHud.meshes);
  expect(n0, "a mesh per coin on the field").toBe(await page.evaluate(() => window.__bb.rain.coins.length));
  const w = await walk(page, 5.5);
  await frames(page);
  expect(w.phase).toBe("won");
  const during = await page.evaluate(() => ({ over: window.__bb.rain.over, fade: window.__bb.rainHud.fadeT, meshes: window.__bb.rainHud.meshes }));
  expect(during.over).toBe(true);
  await page.waitForTimeout(600);
  await frames(page);
  expect(await page.evaluate(() => window.__bb.rainHud.meshes), "faded away").toBe(0);
  expect(errors).toEqual([]);
});

test("the rain texts exist in all four languages", { tag: "@fast" }, async ({ page }) => {
  await openGame(page, { sim: true });
  const t = await page.evaluate(() => Object.fromEntries(Object.entries(window.__bb.I18N).map(([l, v]) => [l, [v.coinRain, v.rLineRain]])));
  expect(t).toEqual({ en: ["Coin rain!", "Coin rain"], es: ["¡Lluvia de monedas!", "Lluvia de monedas"], pt: ["Chuva de moedas!", "Chuva de moedas"], ru: ["Монетный дождь!", "Монетный дождь"] });
  expect(LANGS).toEqual(["en", "es", "pt", "ru"]);
});

test("SPEC-112 AC 6: the coins of the rain are four draw calls of coins, whatever their number, and build no geometry per coin", async ({ page }) => {
  test.slow();
  const errors = await pausedRain(page);
  const probe = () => page.evaluate(async () => {
    const b = window.__bb, { coinGroup } = await import("./src/client/three/pools.js"), { renderer } = await import("./src/client/three/setup.js");
    const drawn = coinGroup.children.filter(o => o.visible && o.isInstancedMesh && o.count > 0);
    return { coins: b.rainHud.meshes, field: b.game.rain.coins.length, objects: coinGroup.children.length, drawn: drawn.length, counts: drawn.map(o => o.count), geometries: renderer.info.memory.geometries };
  });
  const a = await probe();
  expect(a.field, "the rain has its coins").toBeGreaterThanOrEqual(20);
  expect(a.coins, "the probe counts the coins drawn").toBe(a.field);
  expect(a.objects, "the coins are four objects, not a group each").toBe(4);
  expect(a.drawn).toBe(4);
  expect(a.counts.sort((x, y) => x - y), "an instance per coin for the edge, the glint and the ring, two for the faces").toEqual([a.field, a.field, a.field, 2 * a.field]);
  // twice the coins: the same objects, the same geometries
  await page.evaluate(() => { const r = window.__bb.game.rain; r.coins.push(...r.coins.map(c => ({ ...c, id: c.id + 1000 }))); window.__bb.mode = "play"; window.__bb.mode = "pause"; });   // a paused scene that has settled is drawn again only for a new screen
  await frames(page); await frames(page);
  const d = await probe();
  expect(d.coins).toBe(2 * a.field);
  expect(d.objects).toBe(4);
  expect(d.drawn).toBe(4);
  expect(d.geometries, "twice the coins build no more geometry").toBe(a.geometries);
  expect(errors).toEqual([]);
});
