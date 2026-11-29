// SPEC-051 AC 7, 8, 12: the coin rain after a boss, on the client — the banner and countdown, the coins, the HUD count, pause and leaving, the win line.
// The rules themselves (counts, placement, collecting, the reward part) are in tests/core/rain.test.mjs.
const { test, expect } = require("./pw");
const { openGame, step, frames, LANGS } = require("./helpers");

// level 20 of `world` running with `n` players, Dad one hug from the kind walk; `replay`: the level was won before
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
// steps the game until it is in the coin rain (the hug, Dad's walk home): returns the seconds it took
const toRain = (page, max = 8) => page.evaluate(max => { const b = window.__bb; let t = 0; while (b.game.phase !== "rain" && t < max) { b.update(1 / 60); t += 1 / 60; } return t; }, max);
// the scripted walk (player 1 on WASD, player 2 on the arrows when two play): each player walks (keys) to the nearest landed coin that fell for him, else any, for `sec` of the game (it ends with the rain)
async function walk(page, sec, players = 1) {
  return page.evaluate(([sec, players]) => {
    const b = window.__bb, down = new Set();
    const key = (code, on) => { if (on === down.has(code)) return; if (on) down.add(code); else down.delete(code); window.dispatchEvent(new KeyboardEvent(on ? "keydown" : "keyup", { code })); };
    for (let i = 0; i < Math.round(sec * 60) && b.game.phase === "rain"; i++) {
      const r = b.game.rain, K = [{ up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" }, { up: "ArrowUp", down: "ArrowDown", left: "ArrowLeft", right: "ArrowRight" }];
      for (let p = 0; p < players; p++) {
        const l = b.game.littles[p], k = players === 1 ? { up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" } : K[p];
        const lying = r.coins.filter(c => !c.by && r.t >= c.land), own = lying.filter(c => c.slot === l.slot), pool = own.length ? own : lying;
        const c = pool.sort((a, z) => Math.hypot(a.x - l.x, a.y - l.y) - Math.hypot(z.x - l.x, z.y - l.y))[0];
        const dx = c ? c.x - l.x : 0, dy = c ? c.y - l.y : 0;
        key(k.left, dx < -6); key(k.right, dx > 6); key(k.up, dy < -6); key(k.down, dy > 6);
      }
      b.update(1 / 60);
    }
    for (const code of [...down]) key(code, false);
    return { phase: b.game.phase, got: { ...b.game.rain.got } };
  }, [sec, players]);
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
      expect(hold.hud.rect, "the banner").toMatchObject({ kind: "banner", text: "Coin rain!" });
      expect(hold.hud.plate.text, "the count plate").toBe("🪙 0");
      expect(hold.hud.meshes, "the coins are drawn").toBeGreaterThan(0);
      const rects = hold.rects.filter(r => r.id.startsWith("rain")), others = hold.rects.filter(r => !r.id.startsWith("rain"));
      for (const r of rects) {
        for (const o of others) expect(r.x < o.x + o.w && o.x < r.x + r.w && r.y < o.y + o.h && o.y < r.y + r.h, `${r.id} clear of ${o.id}`).toBe(false);
        expect(r.x, `${r.id} on screen`).toBeGreaterThanOrEqual(0); expect(r.x + r.w).toBeLessThanOrEqual(hold.ui.w);
      }
      if (touch) expect(hold.hud.rect.size * hold.ui.cssW / hold.ui.w, "not below PHONE_TEXT.title").toBeGreaterThanOrEqual(hold.floors.title - 0.01);
      for (const [t, n] of [[1.2, "4"], [1.5, "4"], [2.4, "3"], [3.4, "2"], [4.4, "1"], [4.99, "1"]]) {
        const d = await at(t);
        expect(d.hud.rect, `at ${t} s`).toMatchObject({ kind: "count", text: n });
        if (touch) expect(d.hud.rect.size * d.ui.cssW / d.ui.w, `count size at ${t}`).toBeGreaterThanOrEqual(d.floors.title - 0.01);
      }
      // the banner in every language, also 15 % wider than this machine's font (CI's): it shows and nothing is cut
      if (touch) {
        try {
          for (const lg of LANGS) for (const f of [1, 1.15]) {
            await page.evaluate(([lg, f]) => { window.__bb.CFG.TEXT_TEST_SCALE = f; window.__bb.setLang(lg); window.__bb.clearTextOverflows && window.__bb.clearTextOverflows(); }, [lg, f]);
            const d = await at(0.4);
            expect(d.hud.rect, `${lg} ×${f}`).toMatchObject({ kind: "banner", text: await page.evaluate(lg => window.__bb.I18N[lg].coinRain, lg) });
            expect(await page.evaluate(() => window.__bb.textOverflows.filter(q => q.text.includes("!") || q.text.includes("🪙")).length), `${lg} ×${f}: nothing cut`).toBe(0);
          }
        } finally { await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; window.__bb.setLang("en"); }); }
      }
      // pause freezes: the clock holds while the real time runs
      const t0 = (await at(2.2)).rain.t;
      await page.waitForTimeout(500);
      expect(await page.evaluate(() => window.__bb.rain.t), "paused: the countdown holds").toBe(t0);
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
  const errors = await openGame(page);
  await startBoss(page);
  await step(page, 1.4); await toRain(page);
  await page.evaluate(() => { window.__bb.mode = "pause"; });
  await frames(page);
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
