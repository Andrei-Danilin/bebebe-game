// SPEC-048: no flashes between screens. A screen opens only when its big pictures are ready (at most LOOK.ART_WAIT s: then its fallback and a fade-in), the next
// screen's pictures load while the current one is on, the "New here!" card comes after Play and never shares the screen with the level card, the Dad's anger plate has
// the same padding on both sides and Dad's name tag stays off the team chips. The transition tests run on a phone viewport with an empty cache, a 4x CPU slowdown
// (CDP Emulation.setCPUThrottlingRate) and a slow network (each big picture waits SLOW_MS), with the game's frame recorder (__bb.recordFrames / __bb.frameLog).
const { test, expect } = require("./pw");
const { openGame, frames, step } = require("./helpers");

const PHONE = { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true };
const SLOW_MS = 250;                                  // under LOOK.ART_WAIT (600 ms): every picture is reachable within the wait
// the big (lazy) pictures: the sheets, the story comics, the tip sheets, the map pages, the houses of the level card and the tip's icons
const BIG = /\/assets\/(tutorial_|howto_card|story_|tips_|map_bg_|house_|ui_(puddle|sprinkler|truck|bell|wave|snowprints)|item_(football|paperplane|watermelon|snowball))[a-z_]*\.webp$/;

// a slow network for the big pictures (delay, then the file) — set before the page opens
async function slowNet(page, ms = SLOW_MS) {
  await page.route(BIG, async route => { await new Promise(r => setTimeout(r, ms)); await route.continue(); });
}
async function slowCpu(page, rate = 4) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate });
}
// everything that was asked for is in and the held screen (if any) is through, then a few more frames
const settle = page => page.evaluate(async () => {
  const raf = () => new Promise(r => requestAnimationFrame(r));
  await raf(); await raf();
  for (const t0 = performance.now(); performance.now() - t0 < 15000;) { const a = window.__bb.artInfo; if (a.pending === 0 && !a.holding) break; await raf(); }
  for (let i = 0; i < 4; i++) await raf();
});
const press = async (page, key) => { await page.keyboard.press(key); await settle(page); };
// the practice game is won the normal way (as tutorial.spec.js does)
async function winPractice(page) {
  await page.evaluate(() => {
    const b = window.__bb, big = b.big, l = b.littles[0];
    Object.assign(big, { hp: 1, state: "look", timer: 999, stun: 0, hugCd: 0, noPush: 0, slip: 0, pushCd: 0, blush: 0, dir: 0 });
    Object.assign(l, { state: "ok", hugCd: 0, hugAnim: 0, invuln: 0, kx: 0, ky: 0, x: big.x - 34, y: big.y });
  });
  await step(page, 6);
  await page.waitForFunction(() => window.__bb.mode === "scene", null, { timeout: 15000 });
  await settle(page);
}
// the screens the recorder saw, one per change
const changes = log => log.map(f => f.screen).filter((s, i, a) => i === 0 || s !== a[i - 1]);
// the drawn frames that lacked a picture, counted per screen and picture ("scene:tutorial_b:0 lacked tutorial_b × 5")
function missingFrames(log) {
  const n = new Map();
  for (const f of log) if (!f.held && f.missing.length && !f.late) { const k = `${f.screen} lacked ${f.missing.join()}`; n.set(k, (n.get(k) || 0) + 1); }
  return [...n].map(([k, c]) => `${k} × ${c}`);
}

test.describe("phone 667×375, empty cache, 4× CPU, slow network", () => {
  test.use(PHONE);

  test("the first launch path: no frame of a screen without its picture, and one clean change per screen", async ({ page }) => {
    test.setTimeout(180_000);
    await slowNet(page);
    const errors = await openGame(page, { intro: true, tutorial: true, query: "?phone=1", quality: "low" });
    await page.waitForFunction(() => window.__bb.artInfo.resident === window.__bb.artInfo.ok + window.__bb.artInfo.bad || window.__bb.artInfo.done, null, { timeout: 30000 });
    await slowCpu(page);
    await page.evaluate(() => window.__bb.recordFrames(true));
    await page.waitForFunction(() => window.__bb.mode === "scene", null, { timeout: 30000 });   // the intro comic opens by itself
    await settle(page);
    for (let i = 0; i < 4; i++) await press(page, "Enter");             // How it began: four panels → the How to play card
    await press(page, "Enter");                                          // Let's learn! → page A
    for (let i = 0; i < 4; i++) await press(page, "Enter");             // A1…A4 → practice game 1
    await winPractice(page);                                             // → page B
    for (let i = 0; i < 4; i++) await press(page, "Enter");             // B1…B4 → page C (the power-ups page → the kisses page)
    for (let i = 0; i < 4; i++) await press(page, "Enter");             // C1…C4 → page D
    for (let i = 0; i < 4; i++) await press(page, "Enter");             // D1…D4 → practice game 2
    await winPractice(page);                                             // → the last page
    await press(page, "Enter");                                          // → the map
    const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
    expect(missingFrames(log), "frames drawn without a listed picture while it could be had within the wait").toEqual([]);
    const want = ["scene:intro:0", "scene:intro:1", "scene:intro:2", "scene:intro:3", "scene:tutorial_intro:0",
      ...[0, 1, 2, 3].map(i => `scene:tutorial_a:${i}`), "play", ...[0, 1, 2, 3].map(i => `scene:tutorial_b:${i}`), ...[0, 1, 2, 3].map(i => `scene:tutorial_c:${i}`),
      ...[0, 1, 2, 3].map(i => `scene:tutorial_d:${i}`),
      "play", "scene:tutorial_ready:0", "map"];
    const got = changes(log), at = got.indexOf("scene:intro:0");
    expect(got.slice(at), "the screens, each shown once, in order — no third screen between two").toEqual(want);
    expect(errors).toEqual([]);
  });
});

// a real finger on the button `id` of the frame drawn now
async function tap(page, id) {
  const at = await page.evaluate(k => {
    const b = window.__bb, q = b.buttonRects.find(r => r.id === k), c = document.getElementById("game").getBoundingClientRect(), s = b.uiSize.scale;
    return q && { x: c.left + (q.x + q.w / 2) * s, y: c.top + (q.y + q.h / 2) * s };
  }, id);
  expect(at, `button ${id} is on screen`).toBeTruthy();
  await page.touchscreen.tap(at.x, at.y);
}
const shownAt = (log, screen) => log.find(f => f.screen === screen && !f.held);

test.describe("the tip card after Play", () => {
  test.use(PHONE);

  test("level card → Play → the tip card alone and complete in one frame → OK → the level", async ({ page }) => {
    test.setTimeout(120_000);
    await slowNet(page);
    const errors = await openGame(page, { query: "?phone=1", quality: "low", tips: true });
    await page.evaluate(() => { window.__bb.mode = "map"; });
    await settle(page);
    await slowCpu(page);
    await page.evaluate(async () => { window.__bb.recordFrames(true); for (let i = 0; i < 2; i++) await new Promise(r => requestAnimationFrame(r)); });   // (a frame of the map first)
    await page.evaluate(() => window.__bb.showCard(1));
    await settle(page);
    await tap(page, "card:play");
    await settle(page);
    const tip = await page.evaluate(() => ({ open: window.__bb.tipCard.open, play: window.__bb.tipCard.play, mode: window.__bb.mode, card: window.__bb.levelCard, ids: window.__bb.buttonRects.map(q => q.id) }));
    expect([tip.open, tip.play, tip.mode], "Play opens the tip, the level has not started").toEqual(["park", 1, "levelCard"]);
    expect(tip.card, "no level card drawn with it").toBeNull();
    expect(tip.ids.filter(i => i.startsWith("card:")), "none of its buttons").toEqual([]);
    await tap(page, "tip:ok");
    await settle(page);
    const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
    expect(missingFrames(log), "the tip card is never drawn without its picture").toEqual([]);
    const got = changes(log);
    expect(got.slice(got.indexOf("levelCard:park:1")), "one change each: the card, the tip on its own, the level").toEqual(["levelCard:park:1", "tip:park", "play"]);
    expect(errors).toEqual([]);
  });
});

test.describe("a picture that is slow, late or gone", () => {
  test.use(PHONE);

  test("a failed picture never blocks: howto_card 404 shows the card with its fallback within ART_WAIT", async ({ page }) => {
    await page.route(/\/assets\/howto_card\.webp$/, route => route.fulfill({ status: 404, body: "" }));
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    const r = await page.evaluate(async () => {
      const b = window.__bb, wait = b.CFG.ART_WAIT * 1000;
      b.recordFrames(true);
      const t0 = performance.now();
      b.openFirstTutorial();
      for (let i = 0; i < 400 && !b.frameLog.some(f => f.screen === "scene:tutorial_intro:0" && !f.held); i++) await new Promise(r => requestAnimationFrame(r));
      const log = b.frameLog, f = log.find(q => q.screen === "scene:tutorial_intro:0" && !q.held);
      return { ms: f ? f.t - t0 : null, wait, f, art: b.sceneInfo && b.sceneInfo.art, artName: b.sceneInfo && b.sceneInfo.artName, gap: Math.max(...log.slice(1).map((q, i) => q.t - log[i].t)) };
    });
    expect(r.f, "the card was drawn").toBeTruthy();
    expect(r.ms, `shown ${r.ms} ms after the change`).toBeLessThanOrEqual(r.wait + 2 * r.gap + 200);   // (+ the frames: a software-GL frame can take a second)
    expect(r.f.missing, "a failed picture is not missing: the screen has its fallback").toEqual([]);
    // without howto_card the card draws the A1 cell of tutorial_a (SPEC-033 AC 2): an "image" once that sheet is in (a fast runner), else the code-drawn fallback
    expect(["fallback", "placeholder", "image"]).toContain(r.art);
    expect(r.artName, "never the failed picture").not.toBe("howto_card");
    if (r.art === "image") expect(r.artName).toBe("tutorial_a");
    expect(errors.filter(e => !/howto_card|Failed to load resource|404/.test(e))).toEqual([]);
  });

  test("a picture later than ART_WAIT: the new screen shows with its fallback at ART_WAIT, then the picture fades in over ART_FADE (never a hard pop)", async ({ page }) => {
    await slowNet(page, 1400);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    const r = await page.evaluate(async () => {
      const b = window.__bb, wait = b.CFG.ART_WAIT * 1000;
      b.recordFrames(true);
      const t0 = performance.now();
      b.openFirstTutorial();
      // (until howto_card is in and faded in: sceneInfo.art is "image" already when the A1 cell of tutorial_a, the card's fallback, arrives first; by time: software frames can be slow)
      const done = () => { const l = b.frameLog.at(-1); return b.sceneInfo && b.sceneInfo.art === "image" && !l.held && l.screen === "scene:tutorial_intro:0" && l.missing.length === 0 && l.fade === 1; };
      for (const t1 = performance.now(); performance.now() - t1 < 30000 && !done();) await new Promise(r => requestAnimationFrame(r));
      const log = b.frameLog;
      return { wait, fade: b.CFG.ART_FADE * 1000, t0, log, art: b.sceneInfo && b.sceneInfo.art, gap: Math.max(...log.slice(1).map((q, i) => q.t - log[i].t)) };
    });
    const first = shownAt(r.log, "scene:tutorial_intro:0");
    expect(first, "the card was drawn").toBeTruthy();
    // (a frame has to fall into the wait to see the picture missing: when software frames are longer than the wait, none does)
    if (r.gap < r.wait) expect(first.late, "drawn when the wait ran out, with the picture missing").toBe(true);
    // the wait runs from the first frame that held the old screen (the game takes the time of its frames, not of this test's clock: a frame's own timestamp can lie before t0 by a long software frame)
    const held0 = r.log.find(f => f.held), from = held0 ? held0.t : r.t0;
    expect(first.t - from, "after ART_WAIT, not before and not much after").toBeGreaterThanOrEqual(r.wait - 50);
    expect(first.t - from).toBeLessThanOrEqual(r.wait + 2 * r.gap + 200);   // (+ the frames: a software-GL frame can take a second)
    expect(r.log.filter(f => f.held).length, "the old screen stayed on meanwhile").toBeGreaterThan(0);
    expect(r.art, "the picture came").toBe("image");
    const fades = r.log.filter(f => !f.held && f.screen === "scene:tutorial_intro:0" && f.missing.length === 0).map(f => f.fade);
    // (a frame between nothing and full needs frames shorter than the fade: a software-GL frame on CI can take longer than ART_FADE, then no frame can fall inside it)
    if (r.gap <= r.fade) expect(fades.some(f => f > 0 && f < 1), `a frame between nothing and full (${fades.join()})`).toBe(true);
    expect(fades, "it only grows").toEqual([...fades].sort((a, b) => a - b));
    expect(errors).toEqual([]);
  });

  test("a double tap or key during a wait goes to nothing: no page is skipped", async ({ page }) => {
    test.setTimeout(90_000);
    await page.route(/\/assets\/tutorial_c\.webp$/, async route => { await new Promise(r => setTimeout(r, 3000)); await route.continue(); });   // the wait (ART_WAIT, set to 5 s below) ends when it arrives: the test does not depend on a 600 ms window on a loaded runner
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    await page.evaluate(() => { window.__bb.CFG.ART_WAIT = 5; });
    await page.evaluate(() => { const b = window.__bb; b.openTutorial("map", "b"); for (let i = 0; i < 3; i++) b.sceneNext(); });   // B4 (the sheet of C is on its way)
    await page.waitForFunction(() => window.__bb.sceneInfo && window.__bb.sceneInfo.art === "image" && window.__bb.artInfo.holding === false, null, { timeout: 30000 });   // B4 is drawn (not frames(): it would wait for C's slow sheet too)
    const page0 = await page.evaluate(() => window.__bb.scene);
    expect([page0.id, page0.page]).toEqual(["tutorial_b", 3]);
    await tap(page, "scene:next");                                     // → C1: the sheet is not in, the wait starts
    await page.waitForFunction(() => window.__bb.artInfo.holding, null, { timeout: 30000, polling: 20 });
    await tap(page, "scene:next");                                     // the double tap: goes to nothing
    await page.keyboard.press("Enter");                                // and so does a key
    await page.keyboard.press("Space");
    await settle(page);
    const s = await page.evaluate(() => ({ scene: window.__bb.scene, art: window.__bb.sceneInfo.art }));
    expect([s.scene.id, s.scene.page], "still on the first page of C").toEqual(["tutorial_c", 0]);
    await press(page, "Enter");                                        // a press after the change goes on as usual
    expect(await page.evaluate(() => window.__bb.scene.page)).toBe(1);
    await page.evaluate(() => { window.__bb.CFG.ART_WAIT = 0.6; });   // restored
    expect(errors).toEqual([]);
  });
});

// ---------- the anger plate (AC 7) and Dad's name tag (AC 8) ----------
// the plate's padding left of its text equals the padding right of the last heart cloud's visible edge (measured here from the picture's own alpha, not from the game's
// number), at every heart count — halves included — in all four languages, on desktop and phone; the plate never reaches the timer's plate
async function plateProblems(page, phone) {
  return page.evaluate(([phoneMode]) => {
    const b = window.__bb, out = [], ui = b.uiSize;
    const visibleRight = name => {   // the share of the picture's width right of its last visible pixel (alpha above PAPER.insetAlpha), of all rows
      const img = b.art(name), cv = document.createElement("canvas");
      cv.width = img.naturalWidth; cv.height = img.naturalHeight;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, cv.width, cv.height).data;
      let r = -1;
      for (let y = 0; y < cv.height; y++) for (let x = cv.width - 1; x > r; x--) if (d[(y * cv.width + x) * 4 + 3] > b.CFG.PAPER.insetAlpha) { r = x; break; }
      return { share: (cv.width - 1 - r) / cv.width, w: cv.width, h: cv.height };
    };
    b.world = "park"; b.level = 1; b.startGame(1);
    for (const lang of ["en", "es", "pt", "ru"]) for (const [n, hp] of [[6, 6], [6, 5.5], [9, 9], [10, 9.5], [12, 12], [12, 2.5], [15, 15]]) {
      b.setLang(lang);
      b.big.maxHp = n; b.big.hp = hp;
      b.drawNow();
      const h = b.hudRects.find(r => r.id === "hearts"), t = b.hudRects.find(r => r.id === "timer"), at = `${phoneMode ? "phone" : "desktop"} ${lang} ${n} hearts, hp ${hp}`;
      if (!h) { out.push(`${at}: no plate`); continue; }
      const fill = Math.max(0, Math.min(1, hp - (n - 1))), name = ["cloud_heart_empty", "cloud_heart_half", "cloud_heart_full"][fill >= 1 ? 2 : fill > 0 ? 1 : 0];
      const v = visibleRight(name), drawnW = v.w * h.cloud / Math.max(v.w, v.h);
      const edge = h.lastX - drawnW / 2 + drawnW * (1 - v.share), left = h.labelX - h.x, right = h.x + h.w - edge;
      if (Math.abs(left - right) > 1) out.push(`${at}: left ${left.toFixed(1)} right ${right.toFixed(1)}`);
      const next = phoneMode ? t.x : ui.w / 2 - 95;
      if (h.x + h.w > next - 0.01) out.push(`${at}: the plate (to ${(h.x + h.w).toFixed(1)}) reaches the next plate (${next.toFixed(1)})`);
    }
    b.setLang("en");
    return out;
  }, [phone]);
}
test.describe("the Dad's anger plate has the same padding on both sides", () => {
  test.describe("desktop 960×640", () => {
    test.use({ viewport: { width: 960, height: 640 } });
    test("6 to 15 hearts, halves, all four languages", async ({ page }) => {
      const errors = await openGame(page, { quality: "low" });
      await frames(page);
      const fails = await plateProblems(page, false);
      expect(fails, fails.join("\n")).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
  test.describe("phone 667×375", () => {
    test.use(PHONE);
    test("6 to 15 hearts, halves, all four languages", async ({ page }) => {
      const errors = await openGame(page, { quality: "low", query: "?phone=1" });
      await frames(page);
      const fails = await plateProblems(page, true);
      expect(fails, fails.join("\n")).toEqual([]);
      expect(errors).toEqual([]);
    });
  });
});

// Dad's name tag never sits on the team's chips or the mini-map: wherever he stands, the tag drawn above his head (or, over them, below his feet) misses them
async function tagProblems(page, phone) {
  return page.evaluate(([phoneMode]) => {
    const b = window.__bb, out = [], ui = b.uiSize, C = b.CFG;
    b.world = "park"; b.level = 1; b.startGame(1);
    b.setLang("ru");   // the widest name
    const hit = (a, r) => a.x < r.x + r.w - 0.01 && r.x < a.x + a.w - 0.01 && a.y < r.y + r.h - 0.01 && r.y < a.y + a.h - 0.01;
    let below = 0, above = 0;
    for (let y = 40; y < 640; y += 40) for (let x = 40; x < 960; x += 40) {
      Object.assign(b.big, { x, y, state: "look", timer: 999, stun: 0, slip: 0 });
      b.drawNow();
      const tag = b.bigTag;
      if (!tag) continue;
      const m = C.MINIMAP_MARGIN, mw = Math.round(ui.w * C.MINIMAP_W);
      const blocks = phoneMode ? [b.hudRects.find(r => r.id === "team"), { x: ui.w - m - mw, y: m, w: mw, h: mw * 2 / 3 }] : [{ x: ui.w - (b.littles.length * 32 + 14) - 10, y: 8, w: b.littles.length * 32 + 14, h: 34 }];
      if (tag.below) below++; else above++;
      for (const r of blocks) if (r && hit(tag, r)) out.push(`Dad at ${x},${y}: the tag (${tag.below ? "below" : "above"}) is on ${JSON.stringify(r)}`);
    }
    if (!below) out.push("no position put the tag below his feet (the test would prove nothing)");
    if (!above) out.push("the tag is never above his head");
    b.setLang("en");
    return out;
  }, [phone]);
}
test.describe("Dad's name tag stays off the team chips and the mini-map", () => {
  test.describe("desktop 960×640", () => {
    test.use({ viewport: { width: 960, height: 640 } });
    test("every place he can stand", async ({ page }) => {
      const errors = await openGame(page, { quality: "low" });
      await frames(page);
      const fails = await tagProblems(page, false);
      expect(fails.slice(0, 8), fails.length + " problems").toEqual([]);
      expect(errors).toEqual([]);
    });
  });
  test.describe("phone 667×375", () => {
    test.use(PHONE);
    test("every place he can stand", async ({ page }) => {
      const errors = await openGame(page, { quality: "low", query: "?phone=1" });
      await frames(page);
      const fails = await tagProblems(page, true);
      expect(fails.slice(0, 8), fails.length + " problems").toEqual([]);
      expect(errors).toEqual([]);
    });
  });
});

// ---------- AC 4: prefetch one step ahead ----------
// The network is slower (1 s) than ART_WAIT (0.6 s), so only a picture asked for BEFORE its screen opens can be there in time: showing a screen long enough
// for its `next` pictures to arrive and then changing to the next one shows no held frame, no late picture and no missing one. (Without the `next` lists
// every change below waits ART_WAIT and then shows its fallback.)
const noWait = log => [...log.filter(f => f.held).map(f => `held ${f.screen} -> ${f.target}`), ...log.filter(f => f.late).map(f => `late ${f.screen}`), ...missingFrames(log)];
const nextMissing = page => page.evaluate(() => { const b = window.__bb; return b.screenArt.next.filter(n => !b.art(n)); });
test.describe("prefetch one step ahead", () => {
  test.use(PHONE);

  test("the tutorial: card, A, practice, B, C each open in one clean change, their pictures asked for a screen before", async ({ page }) => {
    test.setTimeout(120_000);
    await slowNet(page, 1000);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    await page.evaluate(() => window.__bb.openFirstTutorial());          // the How to play card: it waits for its own picture (not recorded)
    await settle(page);
    expect(await nextMissing(page), "on the card page A is already in").toEqual([]);
    await page.evaluate(() => window.__bb.recordFrames(true));
    await press(page, "Enter");                                           // A1
    expect(await nextMissing(page), "on A1 the next sheet is already in").toEqual([]);
    for (let i = 0; i < 3; i++) await press(page, "Enter");              // A2..A4
    await press(page, "Enter");                                           // practice game 1
    await winPractice(page);                                              // B1 (its sheet came while A and the game were on)
    expect(await nextMissing(page)).toEqual([]);
    for (let i = 0; i < 3; i++) await press(page, "Enter");              // B2..B4
    await press(page, "Enter");                                           // C1
    const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
    expect(noWait(log), "no wait, no late or missing picture").toEqual([]);
    expect(changes(log).filter(s => s.startsWith("scene:tutorial_") && !s.startsWith("scene:tutorial_intro")).length, "the pages were shown (A1-A4, B1-B4, C1)").toBe(4 + 4 + 1);
    expect(errors).toEqual([]);
  });

  test("the map, the level card, the tip, the level: the card's, the tip's and the level start's pictures asked for a screen before", async ({ page }) => {
    test.setTimeout(120_000);
    await slowNet(page, 1000);
    const errors = await openGame(page, { query: "?phone=1", quality: "low", tips: true });
    await page.evaluate(() => { window.__bb.mode = "map"; });
    await settle(page);
    expect(await nextMissing(page), "on the map the card's, the tip's and the level start's pictures are in").toEqual([]);
    await page.evaluate(() => window.__bb.recordFrames(true));
    await page.evaluate(() => window.__bb.showCard(1));
    await settle(page);
    expect(await nextMissing(page), "on the card the tip and the level start's pictures are in").toEqual([]);
    await tap(page, "card:play");                                         // the tip
    await settle(page);
    await tap(page, "tip:ok");                                            // the level
    await settle(page);
    const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
    expect(noWait(log), "no wait, no late or missing picture").toEqual([]);
    const got = changes(log);
    expect(got.slice(got.indexOf("levelCard:park:1")), "the card, the tip, the level").toEqual(["levelCard:park:1", "tip:park", "play"]);
    // a level that is not the first: the level start's pictures (the trick's and the item's icon) are in on its card too
    await page.evaluate(() => { const b = window.__bb; b.resetMenus(); b.mode = "map"; b.showCard(2); });
    await settle(page);
    expect(await page.evaluate(() => { const b = window.__bb; return b.screenArt.next.length > 0 && b.screenArt.next.every(n => !!b.art(n)); }), "level 2's card: the level start's pictures are listed and in").toBe(true);
    expect(errors).toEqual([]);
  });

  test("the story: the neighbouring chapters' pictures are asked for, and a flip of the chapter is no screen change", async ({ page }) => {
    test.setTimeout(120_000);
    await slowNet(page, 1000);
    const errors = await openGame(page, { query: "?phone=1", quality: "low" });
    await page.evaluate(() => { const b = window.__bb; for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: { 1: true } }); b.openStory("park", "home"); });
    await settle(page);
    expect(await nextMissing(page), "the chapter before and the one after are in").toEqual([]);
    expect(await page.evaluate(() => window.__bb.screenArt.next.length), "and listed").toBe(2);
    await page.evaluate(() => window.__bb.recordFrames(true));
    await press(page, "ArrowRight");                                      // the next chapter: its picture is there
    await press(page, "ArrowLeft");
    const log = await page.evaluate(() => { const b = window.__bb; b.recordFrames(false); return b.frameLog; });
    expect(noWait(log), "no wait, no late or missing picture").toEqual([]);
    expect(changes(log), "the story stays one screen").toEqual(["story:chapters"]);
    expect(errors).toEqual([]);
  });
});

// ---------- one definition per screen: what a screen draws is what screenArt lists ----------
test.describe("the list of a screen covers what it draws", () => {
  test.use({ viewport: { width: 960, height: 640 } });
  test("every lazy picture a listed screen drew is in screenArt().now", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await openGame(page, { quality: "low", tips: true });
    const fails = [];
    const lazy = await page.evaluate(() => { const b = window.__bb, r = new Set(b.ART_RESIDENT); return b.ART_NAMES.filter(n => !r.has(n)); });
    const cases = await page.evaluate(() => {
      const b = window.__bb, out = [];
      for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true])) });
      for (const c of b.STORY) out.push(["story", c.id]);
      out.push(["rules", ""]);
      for (const id of b.SCENE_IDS) out.push(["scene", id]);
      for (const s of ["intro", ...b.TUTORIAL_STEPS.filter(st => !st.startsWith("game") && st !== "ready"), "ready"]) out.push(["tutorial", s]);   // the sheets come from the steps: a new sheet is covered without an edit
      for (const w of b.WORLDS) out.push(["map", w], ["card", w + ":1"], ["card", w + ":2"], ["tip", w]);
      return out;
    });
    for (const [kind, arg] of cases) {
      await page.evaluate(([k, a]) => {
        const b = window.__bb;
        b.resetMenus(); b.mode = "home";
        if (k === "story") b.openStory(a, "home");
        else if (k === "rules") { b.openStory("park", "home"); b.tapButton("story:rules"); }
        else if (k === "scene") b.openScene(a, null, { mark: false });
        else if (k === "tutorial") b.openTutorial("map", a);
        else if (k === "map") { b.world = a; b.mode = "map"; }
        else if (k === "card") { const [w, n] = a.split(":"); b.world = w; b.mode = "map"; b.showCard(Number(n)); }
        else if (k === "tip") { b.world = a; b.mode = "map"; b.showCard(1); b.openTip(); }
      }, [kind, arg]);
      await frames(page);
      const r = await page.evaluate(() => { const b = window.__bb; b.resetArtUse(); b.drawNow(); return { now: b.screenArt.now, used: Object.keys(b.artUse) }; });
      const strays = r.used.filter(n => lazy.includes(n) && !r.now.includes(n));
      if (strays.length) fails.push(`${kind} ${arg}: drew ${strays.join()}, listed ${r.now.join() || "nothing"}`);
    }
    expect(fails, fails.join("\n")).toEqual([]);
    expect(errors).toEqual([]);
  });
});

// blocked above AND below (below is moved onto the chips here): the tag stands beside them, to their left. The chips' rect and the tag's size are the drawer's own (bigTag.blocks / .sz)
test.describe("Dad's name tag blocked above and below", () => {
  test.use({ viewport: { width: 960, height: 640 } });
  test("stands beside the team chips", async ({ page }) => {
    const errors = await openGame(page, { quality: "low" });
    await frames(page);
    const r = await page.evaluate(() => {
      const b = window.__bb, T = b.CFG.NAME_TAG, keep = T.below, out = { found: false };
      b.world = "park"; b.level = 1; b.startGame(1);
      const hit = (t, c) => t.x < c.x + c.w && c.x < t.x + t.w && t.y < c.y + c.h && c.y < t.y + t.h;
      for (let y = 40; y < 640 && !out.found; y += 40) for (let x = 600; x < 960 && !out.found; x += 40) {
        Object.assign(b.big, { x, y, state: "look", timer: 999, stun: 0, slip: 0 });
        b.drawNow();
        if (!b.bigTag || !b.bigTag.below) continue;                       // here the tag above is on the chips
        const chips = b.bigTag.blocks[0], feet = b.toScreen(x, y, 0), sz = b.bigTag.sz;
        if (feet.x < chips.x || feet.x > chips.x + chips.w) continue;      // (his feet are under the chips too, not only his head: the tag below stands at his feet)
        T.below = (chips.y + chips.h / 2 - feet.y) / sz;                  // now the place below is on them too
        b.drawNow();
        const tag = b.bigTag;
        out.found = true; out.tag = tag; out.chips = chips; out.below = tag.below; out.overlap = hit(tag, chips);
      }
      T.below = keep;
      return out;
    });
    expect(r.found, "a place where the tag above is on the chips").toBe(true);
    expect(r.below, `not below (that is on them too): ${JSON.stringify(r)}`).toBe(false);
    expect(r.overlap, `beside them: ${JSON.stringify(r.tag)} vs ${JSON.stringify(r.chips)}`).toBe(false);
    expect(errors).toEqual([]);
  });
});
