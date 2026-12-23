// SPEC-040 AC 6 / 7 / 8 (RR-43, D-4, D-17): the quality tiers on a rendered page. Every other test pins the high tier (helpers: quality: "high");
// these ask for the tier they check. The numbers and rules (probe thresholds, decor shares, the step-down rule) are in tests/core/quality.test.mjs.
const { test, expect } = require("./pw");
const fs = require("fs");
const path = require("path");
const { openGame, frames, step, reloadGame, storedSave, LANGS } = require("./helpers");

// what the renderer and the scene are doing, read through the modules the game itself imports
const look = page => page.evaluate(async () => {
  const { renderer, sun } = await import("./src/client/three/setup.js");
  const { mapGroup } = await import("./src/client/three/mapstate.js");
  const b = window.__bb;
  let meshes = 0; mapGroup.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.joined) meshes++; });   // the parts the map was made of (batched or not)
  let tris = 0; mapGroup.traverse(o => { if (o.isMesh && !o.userData.batched && o.visible) tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); });
  return { pixelRatio: renderer.getPixelRatio(), msaa: renderer.getContext().getContextAttributes().antialias, shadowType: renderer.shadowMap.type, shadowSize: sun.shadow.mapSize.x,
    grain: b.look3D("paper").paper.shown, canvases: document.querySelectorAll("canvas#gl").length, lost: !!document.getElementById("gl-lost"), meshes, tris: Math.round(tris),
    pieces: b.mapPieces().length, quality: b.quality };
});
const PCF = 1;   // three.js: PCFShadowMap — every tier (SPEC-069)
const SHADOW = { high: 2048, medium: 1024, low: 512 };   // the shadow map of each tier

// one auto game at the high tier (probed fast), a level in play; slow frames are fed as real time: each down() is one step lower
const autoGame = async (page, world = "park", level = 3) => {
  await page.addInitScript(() => { window.__bbQuality = "auto"; window.__bbProbeMs = 3; });
  const errors = await openGame(page, { quality: null });
  await page.evaluate(([w, n]) => { const b = window.__bb; b.world = w; b.level = n; b.startGame(1); }, [world, level]);
  await frames(page);
  return errors;
};
const feed = (page, mode, secs, ms) => page.evaluate(([mode, secs, ms]) => { const b = window.__bb; let t = window.__fakeT || 0; for (let i = 0; i < secs * 1000 / ms; i++) { t += ms; b.qualityFrame(ms / 1000, mode, t); } window.__fakeT = t; return b.quality; }, [mode, secs, ms]);
const down = page => feed(page, "play", 8, 80);   // 8 s of 80 ms frames: one tier lower
test.describe("the tiers on a screen with twice the pixels", () => {
  test.use({ deviceScaleFactor: 2 });
  test("high is today's renderer; medium and low change what D-4 allows and the level goes on", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = await openGame(page);                                    // pinned high, as every test
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); window.__g = b.game; window.__t0 = b.stats.time; });
    await frames(page);
    const hi = await look(page);
    expect(hi.quality).toMatchObject({ tier: "high", mode: "high" });
    expect(hi, "high: today's renderer").toMatchObject({ pixelRatio: 2, msaa: true, shadowType: PCF, shadowSize: 2048, grain: true, canvases: 1, lost: false });
    await page.evaluate(() => { window.__bb.setQuality("medium"); });
    await frames(page);
    const med = await look(page);
    expect(med, "medium: DPR cap 1.5, shadow map 1024, MSAA and grain kept").toMatchObject({ pixelRatio: 1.5, msaa: true, shadowType: PCF, shadowSize: 1024, grain: true, canvases: 1 });
    await page.evaluate(() => { window.__bb.setQuality("low"); });
    await frames(page);
    const low = await look(page);
    expect(low, "low: DPR 1, no MSAA (a new renderer), no grain, a 512 shadow map (the same soft type)").toMatchObject({ pixelRatio: 1, msaa: false, shadowType: PCF, shadowSize: 512, grain: false, canvases: 1, lost: false });
    // the decor outside the fence: 75 % / 50 % (46 pieces: 34 and 23 kept); the play area, the walls and the level are the same
    expect(med.meshes).toBeLessThan(hi.meshes); expect(low.meshes).toBeLessThan(med.meshes);
    expect(low.tris, "fewer triangles").toBeLessThan(hi.tris);
    expect([med.pieces, low.pieces], "the map's pieces (walls, roofs, …) are untouched").toEqual([hi.pieces, hi.pieces]);
    // the level goes on: the same game object, the clock advances, the game is still in play
    await step(page, 1);
    expect(await page.evaluate(() => { const b = window.__bb; return [window.__g === b.game, b.stats.time > window.__t0, b.mode]; })).toEqual([true, true, "play"]);
    // and back to high: everything as it was (the renderer again with MSAA, the decor back)
    await page.evaluate(() => { window.__bb.setQuality("high"); });
    await frames(page);
    const back = await look(page);
    expect(back, "high again").toMatchObject({ pixelRatio: 2, msaa: true, shadowType: PCF, shadowSize: 2048, grain: true, canvases: 1, meshes: hi.meshes });
    expect(errors).toEqual([]);
  });
});

// SPEC-092 AC 1: the 2D layer is drawn at the screen's pixel density (up to LOOK.UI_DPR_CAP) at every tier; only the 3D renderer follows the tier's cap
test.describe("a phone with three times the pixels (SPEC-092)", () => {
  test.use({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  test("the 2D canvas keeps the screen's density at every tier, the 3D renderer follows the tier, a tap hits the button that is drawn", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await openGame(page, { query: "?phone=1" });
    const sizes = () => page.evaluate(async () => {
      const { renderer } = await import("./src/client/three/setup.js");
      const c = document.getElementById("game");
      return { ui: c.width, uiH: c.height, gl: renderer.getPixelRatio(), cap: window.__bb.CFG.UI_DPR_CAP };
    });
    for (const [tier, gl] of [["high", 1.5], ["medium", 1.5], ["low", 1]]) {
      await page.evaluate(t => { window.__bb.setQuality(t); }, tier);
      await frames(page);
      const s = await sizes();
      expect(s, tier).toMatchObject({ ui: 667 * 3, uiH: 375 * 3, gl });
    }
    expect((await sizes()).cap, "the cap is a number of the look table").toBeGreaterThanOrEqual(3);
    // the tap lands where the button is drawn: the Play button of the home screen, pressed by a real touch at its CSS-pixel centre
    const at = await page.evaluate(() => {
      const q = window.__bb.buttonRects.find(r => r.id === "home:play"), k = window.__bb.uiSize.scale;
      return { x: (q.x + q.w / 2) * k, y: (q.y + q.h / 2) * k };
    });
    await page.touchscreen.tap(at.x, at.y);
    await frames(page);
    expect(await page.evaluate(() => window.__bb.mode), "the Play button was hit").toBe("map");
    expect(errors).toEqual([]);
  });
});

// auto, the probe's answer given (the tests give it: the tier does not depend on the machine): 5 ms → high, 15 → medium, 40 → medium and never low (SPEC-075 AC 12); the tier's MSAA is in the renderer
for (const [ms, tier] of [[5, "high"], [15, "medium"], [40, "medium"]]) {
  test(`the start probe's ${ms} ms picks the ${tier} tier and the renderer follows`, async ({ page }) => {
    await page.addInitScript(([ms]) => { window.__bbQuality = "auto"; window.__bbProbeMs = ms; }, [ms]);
    const errors = await openGame(page, { quality: null });
    expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier, probeMs: ms, probeTier: "high", pending: tier !== "high" });
    // review fix: the start makes no second renderer and no second map — the shadow map and the pixel ratio follow at once, the MSAA and the decor wait
    expect(await look(page), "the renderer the page started with, the shadow map of the tier").toMatchObject({ msaa: true, shadowSize: SHADOW[tier], canvases: 1, lost: false });
    // the first level build (Play, or the warm-up behind the card) makes them
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
    await frames(page);
    expect(await look(page)).toMatchObject({ msaa: true, shadowSize: SHADOW[tier], canvases: 1, lost: false });
    expect(await page.evaluate(() => window.__bb.quality.pending)).toBe(false);
    expect(errors).toEqual([]);
  });
}

// SPEC-075 AC 13: a medium start is probed once more after the first idle second on the home screen and the better of the two wins; the fakes: __bbProbeMs, __bbProbeMs2; `hold`: the retry waits for a very long idle (__bbRetryIdleS)
const retryAt = async (page, first, second, hold = false) => {
  await page.addInitScript(([a, b, h]) => { window.__bbQuality = "auto"; window.__bbProbeMs = a; window.__bbProbeMs2 = b; if (h) window.__bbRetryIdleS = 1e9; }, [first, second, hold]);
  const errors = await openGame(page, { quality: null });
  expect(errors).toEqual([]);
};
for (const [first, second, tier] of [[40, 3, "high"], [40, 15, "medium"], [15, 40, "medium"], [40, 40, "medium"]]) {
  test(`a start probe of ${first} ms and a retry of ${second} ms end at ${tier}, both numbers on __bb.quality`, async ({ page }) => {
    await retryAt(page, first, second);
    await feed(page, "home", 2, 16.7);                                      // the idle second of the home screen (a real one may have passed already: the result is the same)
    expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier, probeMs: first, probeMs2: second });
  });
}
test("no retry when the start probe said high", async ({ page }) => {
  await retryAt(page, 3, 40);
  await feed(page, "home", 3, 16.7);
  expect(await page.evaluate(() => window.__bb.quality), "high stays, nothing probed again").toMatchObject({ tier: "high", probeMs: 3, probeMs2: null });
});
test("a tier chosen by hand is never changed by the retry", async ({ page }) => {
  await retryAt(page, 40, 3);
  await page.evaluate(() => { window.__bb.setQuality("low"); });            // (if the real home frames already ran the retry, it came first: the hand choice is last)
  await feed(page, "home", 3, 16.7);
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "low", tier: "low" });
});

// SPEC-075 AC 14: the yellow note on the home screen — "Picture simplified for smooth play · Change" — once per session, for auto below high only; its tap opens Settings on the Picture row
const noteIds = page => page.evaluate(() => window.__bb.homeInfo.notes);
const noteText = page => page.evaluate(() => (window.__bb.hudRects.find(r => r.id === "home:quality") || {}).text);
const toHome = async page => { await page.evaluate(() => { const b = window.__bb; b.toHome(); }); await frames(page); };
test("the note shows for auto below high — after the start's retry, in plain words, with a way to Settings", async ({ page }) => {
  await retryAt(page, 40, 40);
  await feed(page, "home", 2, 16.7);                                       // the idle second: the retry says medium again
  await frames(page);
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier: "medium", probeMs: 40, probeMs2: 40 });
  expect(await noteIds(page)).toContain("home:quality");
  expect(await noteText(page)).toBe("Picture simplified for smooth play · Change");
  expect(await page.evaluate(() => window.__bb.buttonRects.some(r => r.id === "home:quality")), "it is a button").toBe(true);
});
test("no note while the start's retry is pending: it may still bring high", async ({ page }) => {
  await retryAt(page, 40, 40, true);                                        // the retry waits for a very long idle
  await feed(page, "home", 3, 16.7); await frames(page);
  expect(await page.evaluate(() => window.__bb.quality), "medium for now, the retry due").toMatchObject({ tier: "medium", probeMs2: null, retryDue: true });
  expect(await noteIds(page), "pending: no note").toEqual([]);
  await page.evaluate(() => { window.__bbRetryIdleS = 0.5; });             // the idle second comes
  await feed(page, "home", 1, 16.7); await frames(page);
  expect(await page.evaluate(() => window.__bb.quality), "the retry ran, medium again").toMatchObject({ tier: "medium", probeMs2: 40, retryDue: false });
  expect(await noteIds(page), "now the note").toContain("home:quality");
});
test("no note for high: the retry brought it", async ({ page }) => {
  await retryAt(page, 40, 3);
  await feed(page, "home", 2, 16.7);                                       // the retry says high
  await frames(page);
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ tier: "high", probeMs: 40, probeMs2: 3 });
  expect(await noteIds(page), "high: no note").toEqual([]);
});
test("a tier chosen by hand never brings the note — not even after a step-down is simulated", async ({ page }) => {
  await retryAt(page, 40, 40);
  await page.evaluate(() => { window.__bb.setQuality("medium"); });
  await feed(page, "home", 2, 16.7); await frames(page);
  expect(await noteIds(page), "medium chosen by hand").toEqual([]);
  await page.evaluate(() => { window.__bb.setQuality("auto"); });
  await frames(page);
  expect(await noteIds(page), "and the player who chose is not told after choosing auto again").toEqual([]);
});
test("a step-down in play never interrupts it: the note waits for the home screen and comes once per session", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await autoGame(page);                                     // auto at high: no note
  expect(await page.evaluate(() => window.__bb.homeInfo)).toBe(null);      // (a level is in play: the home screen is not drawn)
  expect((await down(page)).tier, "high → medium").toBe("medium");
  expect(await page.evaluate(() => [window.__bb.mode, window.__bb.hudRects.some(r => r.id === "home:quality")]), "play goes on, no note over it").toEqual(["play", false]);
  await toHome(page);
  expect(await noteIds(page), "home: the note").toEqual(["home:quality"]);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });   // leaves the home screen with the note up: it has been shown
  await frames(page);
  await toHome(page);
  expect(await noteIds(page), "not again this session").toEqual([]);
  await feed(page, "play", 16, 90);                                        // a second step-down changes nothing about that
  await toHome(page);
  expect(await noteIds(page)).toEqual([]);
  expect(errors).toEqual([]);
});
// SPEC-097 AC 12: the first frame's time is negative (its rAF stamp is earlier than the start's clock): main.js clamps it once (realS) and gives that to every consumer, so the retry is not postponed by the length of the boot
test("SPEC-097 AC 12: the frame time is clamped at 0 once, in main.js, for the quality rule and the rest; a zero frame adds nothing to the idle second of the start's retry", async ({ page }) => {
  const main = fs.readFileSync(path.join(__dirname, "..", "src", "client", "main.js"), "utf8");
  expect(main).toMatch(/realS = Math\.max\(0, real\)/);
  expect(main, "everything takes realS, nothing clamps again").toMatch(/qualityFrame\(realS, mode, now\)/);
  expect(main.match(/Math\.max\(0, real\)/g)).toHaveLength(1);
  await retryAt(page, 40, 3, true);
  await page.evaluate(() => { window.__bbRetryIdleS = 1; });
  await page.evaluate(() => { window.__bb.qualityFrame(0, "home", 1); });
  await feed(page, "home", 1.5, 16.7);
  expect(await page.evaluate(() => window.__bb.quality), "the retry ran after its own idle second").toMatchObject({ tier: "high", probeMs: 40, probeMs2: 3, retryDue: false });
});
// SPEC-097 AC 13 / 14: on a touch device auto is never probed; it starts at the light picture (decor 0.75) with no retry and no note; a step-down in play to low still tells
test.describe("a touch device starts at the light picture with no probe and no note (SPEC-097)", () => {
  test.use({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  test("AC 13: auto starts at medium, never probed, no retry, no note — whatever a probe would say; choosing auto again does the same", async ({ page }) => {
    await retryAt(page, 3, 3);                                              // (a probing device would say high)
    await feed(page, "home", 3, 16.7); await frames(page);
    expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier: "medium", probeMs: null, probeMs2: null, retryDue: false, simplified: false });
    expect(await noteIds(page), "no note: this is the device's own start tier").toEqual([]);
    await page.evaluate(() => { window.__bb.setQuality("low"); window.__bb.setQuality("auto"); });
    await frames(page);
    expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier: "medium", probeMs: null, simplified: false });
  });
  test("AC 14: a step-down in play to low brings the note on the home screen, once", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await autoGame(page);
    expect((await page.evaluate(() => window.__bb.quality)).tier).toBe("medium");
    expect((await down(page)).tier, "medium → low").toBe("low");
    await toHome(page);
    expect(await noteIds(page), "below the start tier: the note").toEqual(["home:quality"]);
    expect(errors).toEqual([]);
  });
  test("a phone shows one note: the new version's wins, and the picture note it hid is not counted as shown — it comes when the new version's note is gone", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await autoGame(page);
    expect((await down(page)).tier, "medium → low").toBe("low");
    await page.evaluate(() => { window.__bb.setAppUpdateWaiting(true); });
    await toHome(page);
    expect(await noteIds(page), "one note on a phone: the new version's").toEqual(["home:update"]);
    await page.evaluate(() => { window.__bb.toMap(); });                    // leaving home while only the update note was drawn
    await frames(page);
    await page.evaluate(() => { window.__bb.setAppUpdateWaiting(null); });
    await toHome(page);
    expect(await noteIds(page), "the picture note was never shown: it shows now").toEqual(["home:quality"]);
    expect(errors).toEqual([]);
  });
});
test("a tap on the note opens Settings with the ring on the Picture row", async ({ page }) => {
  await retryAt(page, 40, 40);
  await feed(page, "home", 2, 16.7); await frames(page);
  const r = await page.evaluate(() => window.__bb.buttonRects.find(q => q.id === "home:quality"));
  await page.mouse.click(r.x + r.w / 2, r.y + r.h / 2);
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("settings");
  const at = await page.evaluate(() => { const i = window.__bb.settingsInfo, list = window.__bb.buttonRects.map(q => q.id).filter(id => id.startsWith("settings:")); return { ring: i.ring, id: list[i.focus] }; });
  expect(at, "the ring is on the chosen picture chip").toEqual({ ring: true, id: "settings:quality:auto" });
  await page.evaluate(() => { window.__bb.goBack(); });
  await frames(page);
  expect(await noteIds(page), "once: back on home it does not come again").toEqual([]);
});

test("the start probe really measures: auto picks the tier of its own milliseconds", async ({ page }) => {
  await openGame(page, { quality: null });                                  // no pin, no saved choice: auto
  const r = await page.evaluate(() => { const b = window.__bb, q = b.quality, P = b.CFG.QUALITY.probe; return { q, want: Math.min(q.probeMs, q.probeMs2 ?? q.probeMs) <= P.highMs ? "high" : "medium" }; });
  expect(r.q.mode).toBe("auto");
  expect(r.q.probeMs, "the probe ran").toBeGreaterThan(0);
  expect(r.q.tier).toBe(r.want);
});

// review fix: a re-pick from the grown-ups page draws its probe at the high tier, whatever tier the game was in (the tests give no probe answer: the real probe runs)
test("auto after a lower tier probes at the high tier", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page, { quality: null });
  await page.evaluate(() => { delete window.__bbProbeMs; window.__bb.setQuality("low"); });
  await frames(page);
  expect(await look(page)).toMatchObject({ pixelRatio: 1, msaa: false, canvases: 1 });
  await page.evaluate(() => { window.__bb.setQuality("auto"); });
  await frames(page);
  const q = await page.evaluate(() => { const b = window.__bb, P = b.CFG.QUALITY.probe, q = b.quality; return { q, want: q.probeMs <= P.highMs ? "high" : "medium" }; });
  expect(q.q, "the probe drew at the high tier").toMatchObject({ mode: "auto", probeTier: "high" });
  expect(q.q.probeMs).toBeGreaterThan(0);
  expect(q.q.tier, "the tier of its own milliseconds").toBe(q.want);
  expect(await look(page), "one canvas, not lost").toMatchObject({ canvases: 1, lost: false });
  expect(errors).toEqual([]);
});

test("in play the p95 over 45 ms for 5 s steps one tier down; it never steps up; pause and menus do not count", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await autoGame(page);                       // auto, probed as a fast device: high
  await page.evaluate(() => { window.__g = window.__bb.game; });
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ tier: "high", mode: "auto", steps: 0 });
  // 12 s of 80 ms frames in the pause menu and on the home screen: nothing
  expect((await feed(page, "pause", 12, 80)).tier).toBe("high");
  expect((await feed(page, "home", 12, 80)).tier).toBe("high");
  // 4 s of slow play: not yet; 4 more: one step
  expect((await feed(page, "play", 4, 80)).tier).toBe("high");
  expect(await feed(page, "play", 4, 80), "high → medium").toMatchObject({ tier: "medium", steps: 1 });
  expect((await look(page)).shadowSize, "medium: the shadow map at once").toBe(1024);
  expect((await look(page)).pixelRatio, "medium: the pixel ratio at once").toBeLessThanOrEqual(1.5);
  // good frames never bring it back up
  expect((await feed(page, "play", 30, 16.7)).tier).toBe("medium");
  // slow again: medium → low (a new renderer without MSAA), and the level has gone on all the time
  await feed(page, "play", 8, 80);
  const q = await feed(page, "play", 8, 80);
  expect(q).toMatchObject({ tier: "low", steps: 2, pending: true });
  // review fix: in play only the pixel ratio and the shadow map change; the new renderer (MSAA) and the decor wait for a pause — no frame of play is lost to them
  expect(await look(page), "in play: DPR and the shadow map, not the renderer").toMatchObject({ msaa: true, shadowType: PCF, pixelRatio: 1, canvases: 1, lost: false });
  expect((await feed(page, "pause", 1, 16.7)).pending, "the pause applies what waited").toBe(false);
  const l = await look(page);
  expect(l).toMatchObject({ msaa: false, shadowType: PCF, pixelRatio: 1, canvases: 1, lost: false });
  expect((await feed(page, "play", 30, 90)).tier, "nothing below low").toBe("low");
  expect(await page.evaluate(() => window.__g === window.__bb.game && window.__bb.mode)).toBe("play");
  // a chosen tier is not stepped down
  await page.evaluate(() => { window.__bb.setQuality("high"); window.__fakeT = 0; });
  expect((await feed(page, "play", 20, 90)).tier).toBe("high");
  expect(errors).toEqual([]);
});

test("the choice is saved on this device, survives a reload, and an old save without it loads", async ({ page }) => {
  test.setTimeout(120_000);
  await openGame(page, { quality: null });
  expect(await page.evaluate(() => window.__bb.quality.mode), "never chosen: auto").toBe("auto");
  expect((await storedSave(page)).quality, "nothing written until it is chosen").toBeUndefined();
  await page.evaluate(() => { window.__bb.setQuality("low"); });
  expect((await storedSave(page)).quality).toBe("low");
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.quality), "after a reload: low, no probe").toMatchObject({ mode: "low", tier: "low", probeMs: null });
  expect((await look(page)).msaa).toBe(false);
  // an old save (no field) with a field this version does not know: loads as auto; the unknown field is written back unchanged
  await page.evaluate(() => { window.__bb.save.flush(); const s = JSON.parse(localStorage.getItem("bebebe-save")); delete s.quality; s.futureThing = { a: [1, 2] }; localStorage.setItem("bebebe-save", JSON.stringify(s)); localStorage.removeItem("bebebe-save-backup"); localStorage.removeItem("bebebe-save-session"); });
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.quality.mode)).toBe("auto");
  await page.evaluate(() => { window.__bb.setQuality("medium"); });
  const s = await storedSave(page);
  expect([s.quality, s.futureThing]).toEqual(["medium", { a: [1, 2] }]);
  // a field that is not one of the four modes is dropped as invalid and the game starts on auto
  await page.evaluate(() => { window.__bb.save.flush(); const s = JSON.parse(localStorage.getItem("bebebe-save")); s.quality = "ultra"; localStorage.setItem("bebebe-save", JSON.stringify(s)); localStorage.removeItem("bebebe-save-backup"); localStorage.removeItem("bebebe-save-session"); });
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.quality.mode)).toBe("auto");
});

// ---------- the picture quality on the Settings screen (SPEC-075: it was a sub-view of the grown-ups page) ----------
const openSettings = async page => { await page.evaluate(() => { window.__bb.openSettings(); }); await frames(page); };
const tapChip = async (page, id) => { await page.evaluate(i => window.__bb.tapButton(i), id); await frames(page); };
test("Settings shows the tier and has Auto / High / Medium / Low", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { window.__bbProbeMs = 15; });             // the probe says medium
  await openGame(page, { quality: null });
  await openSettings(page);
  const now = () => page.evaluate(() => window.__bb.hudRects.find(r => r.id === "settings:now").text);
  expect(await now()).toBe("Now: Medium · simplified for smooth play");
  expect(await page.evaluate(() => window.__bb.buttonRects.filter(b => b.id.startsWith("settings:quality:")).map(b => [b.id.split(":")[2], b.text]))).toEqual(
    [["auto", "✓ Auto"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]]);
  await tapChip(page, "settings:quality:high");
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "high", tier: "high" });
  expect(await page.evaluate(() => window.__bb.buttonRects.find(b => b.id === "settings:quality:high").text)).toBe("✓ High");
  expect(await now()).toBe("Now: High");
  expect((await storedSave(page)).quality).toBe("high");
  await tapChip(page, "settings:quality:auto");
  expect(await page.evaluate(() => window.__bb.quality)).toMatchObject({ mode: "auto", tier: "medium", probeMs: 15 });
});

test.describe("the quality chips at the phone size", () => {
  test.use({ viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true });
  for (const lang of LANGS) {
    test(`the Settings picture row fits at 667×375 in ${lang} (667)`, async ({ page }) => {
      test.setTimeout(90_000);
      await openGame(page, { lang, query: "?phone=1", quality: null });
      await openSettings(page);
      const r = await page.evaluate(() => {
        const b = window.__bb, chips = b.buttonRects.filter(q => q.id.startsWith("settings:quality:")), card = b.cards[0];
        return { n: chips.length, cut: chips.filter(q => /…/.test(q.text)).map(q => q.text), outside: chips.filter(q => q.x < card.x || q.x + q.w > card.x + card.w).map(q => q.id), shrunk: b.layoutShrunk, overflows: b.textOverflows };
      });
      expect(r.n).toBe(4);
      expect([r.cut, r.outside, r.shrunk, r.overflows], `settings ${lang}`).toEqual([[], [], null, []]);
    });
  }
});

// ---------- SPEC-069: a quality step in play compiles nothing; a failed build or swap breaks nothing ----------
// the compiled programs (their cache keys), and a counter of every material told to build its shader again (needsUpdate = true, from now on)
const programs = page => page.evaluate(async () => (await import("./src/client/three/setup.js")).renderer.info.programs.map(p => p.cacheKey).sort());
// one step down (8 s of slow frames in one evaluate, so no game frame runs in between) → { quality, how many materials were told to build their shader again }
const downCounting = page => page.evaluate(async () => {
  const T = await import("three"), d = Object.getOwnPropertyDescriptor(T.Material.prototype, "needsUpdate"), b = window.__bb;
  let n = 0, t = window.__fakeT || 0;
  Object.defineProperty(T.Material.prototype, "needsUpdate", { ...d, set(v) { if (v === true) n++; d.set.call(this, v); } });
  try { for (let i = 0; i < 8000 / 80; i++) { t += 80; b.qualityFrame(0.08, "play", t); } } finally { Object.defineProperty(T.Material.prototype, "needsUpdate", d); }
  window.__fakeT = t;
  return { quality: b.quality, needsUpdate: n };
});
// a frame drawn now and read back: the share of pixels that are the scene's background colour (nothing drawn there); 1 = a blank canvas
const blank = page => page.evaluate(async () => {
  const { renderer, scene, camera } = await import("./src/client/three/setup.js");
  renderer.render(scene, camera);
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, px = new Uint8Array(w * h * 4), bg = scene.background.getHex();
  gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
  let same = 0, n = 0;
  for (let i = 0; i < px.length; i += 4 * 7) { n++; if (Math.abs(px[i] - (bg >> 16)) + Math.abs(px[i + 1] - ((bg >> 8) & 255)) + Math.abs(px[i + 2] - (bg & 255)) < 8) same++; }
  return same / n;
});
// the hatched walls in view: the pixel at the centre of each, with the map drawn and with it hidden (a frame rendered now, read back). A wall that is drawn
// changes its pixel; one that is not (a broken program, a skipped draw) leaves what is behind it. → the share of walls whose pixel changed (0: nothing is drawn)
const wallShare = page => page.evaluate(async () => {
  const { renderer, scene, camera } = await import("./src/client/three/setup.js"), { mapGroup } = await import("./src/client/three/mapstate.js"), T = await import("three");
  const gl = renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, c = new T.Vector3(), walls = [], at = [];
  mapGroup.updateMatrixWorld(true);
  mapGroup.traverse(o => {
    if (!o.isMesh || !o.material.userData?.hatch || o.isInstancedMesh) return;
    new T.Box3().setFromObject(o).getCenter(c).project(camera);
    if (Math.abs(c.x) <= 0.9 && Math.abs(c.y) <= 0.9) { walls.push(o); at.push([Math.round((c.x + 1) / 2 * (w - 1)), Math.round((c.y + 1) / 2 * (h - 1))]); }
  });
  const read = () => { renderer.render(scene, camera); return at.map(([x, y]) => { const px = new Uint8Array(4); gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; }); };
  const shown = read();
  mapGroup.visible = false;                                      // (the walls are batched: the map is hidden as a whole)
  const hidden = read();
  mapGroup.visible = true;
  const changed = shown.filter((p, i) => Math.abs(p[0] - hidden[i][0]) + Math.abs(p[1] - hidden[i][1]) + Math.abs(p[2] - hidden[i][2]) >= 8).length;
  return { n: walls.length, drawn: changed / walls.length };
});
// WebGL warnings the browser prints to the console (INVALID_OPERATION, a texture/sampler mismatch ...): the pages' error list does not hold them
const glWarnings = page => { const w = []; page.on("console", m => { if (/GL_INVALID|WebGL:/.test(m.text())) w.push(m.text()); }); return w; };
test("an automatic step-down in play compiles no new program and wakes no material", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await autoGame(page);
  expect((await down(page)).tier, "high → medium").toBe("medium");
  await frames(page);
  const before = await programs(page);
  const low = await downCounting(page);
  expect(low.quality.tier, "medium → low").toBe("low");
  expect(low.needsUpdate, "no material was told to build its shader again").toBe(0);
  await frames(page); await frames(page);
  expect(await programs(page), "the same programs after a drawn frame").toEqual(before);
  expect(await look(page), "low: a smaller shadow map of the same soft type").toMatchObject({ shadowType: PCF, shadowSize: SHADOW.low });
  expect(errors).toEqual([]);
});

test("School after a step-down draws its walls", async ({ page }) => {
  test.setTimeout(150_000);
  const warnings = glWarnings(page);
  const errors = await autoGame(page, "school", 3);              // hatched walls, drawn at the high tier
  const before = await wallShare(page);
  expect(before.n, "hatched walls are in view").toBeGreaterThan(2);
  expect(before.drawn, "School's walls are drawn before the step-down (most centres change; a few lie under something else)").toBeGreaterThan(0.5);
  await down(page); await down(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
  await frames(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "school"; b.level = 3; b.startGame(1); });   // back to the world seen before the step-down
  await frames(page); await frames(page);
  expect(await page.evaluate(() => window.__bb.quality.tier)).toBe("low");
  const after = await wallShare(page);
  expect(after.n, "hatched walls are in view again").toBeGreaterThan(2);
  expect(after.drawn, "School's walls are drawn after it").toBeGreaterThan(0.5);
  expect(errors, "no page error").toEqual([]);
  expect(warnings, "no WebGL error (INVALID_OPERATION, a texture/sampler mismatch)").toEqual([]);
});

test("choosing a higher tier on the grown-ups page draws every world", async ({ page }) => {
  test.setTimeout(240_000);
  const warnings = glWarnings(page);
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.setQuality("low"); });
  await frames(page);
  await page.evaluate(() => { window.__bb.setQuality("medium"); });
  for (const w of await page.evaluate(() => window.__bb.WORLDS)) {
    await page.evaluate(world => { const b = window.__bb; b.world = world; b.level = 2; b.startGame(1); }, w);
    await frames(page);
    expect(await blank(page), `${w} draws`).toBeLessThan(0.5);
  }
  expect(errors).toEqual([]);
  expect(warnings, "no WebGL error").toEqual([]);
});

test("a map builder that throws is rebuilt next time", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
  await frames(page);
  const whole = await page.evaluate(() => window.__bb.mapPieces().length);
  const r = await page.evaluate(async () => {
    const { THEMES } = await import("./src/client/three/themes.js"), map = await import("./src/client/three/map3d.js"), park = THEMES.park;
    THEMES.park = null;                                          // the builder reads the theme first: it throws
    let threw = false;
    try { map.buildMap3D(); } catch { threw = true; } finally { THEMES.park = park; }
    const T = await import("three"), { sharedGeo } = await import("./src/client/three/materials.js"), one = new T.BoxGeometry(1, 2, 3), two = new T.BoxGeometry(1, 2, 3);
    sharedGeo(one);
    return { threw, key: map.builtKey, scopeEnded: sharedGeo(two) === two };   // inside a geometry scope the second equal box would come back as the first
  });
  expect(r.threw, "the builder threw").toBe(true);
  expect(r.key, "no key for a map that was not finished").toBe("");
  expect(r.scopeEnded, "the geometry scope ended with the throw").toBe(true);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });   // the same level again: it is built again
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mapPieces().length), "the whole level is there again").toBe(whole);
  expect(errors).toEqual([]);
});

test("a renderer that cannot be made leaves the old canvas", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); window.__gl0 = document.getElementById("gl"); });
  await frames(page);
  const swap = await page.evaluate(async () => {
    const { renderer } = await import("./src/client/three/setup.js"), proto = HTMLCanvasElement.prototype, get = proto.getContext;
    proto.getContext = function (type, ...rest) { return /webgl/.test(type) ? null : get.call(this, type, ...rest); };   // no new WebGL context can be had
    try { window.__bb.setQuality("low"); } finally { proto.getContext = get; }
    const now = (await import("./src/client/three/setup.js")).renderer;
    return { same: now === renderer, canvases: document.querySelectorAll("canvas#gl").length, kept: document.getElementById("gl") === window.__gl0, lost: renderer.getContext().isContextLost() };
  });
  expect(swap, "the old canvas and renderer stay").toEqual({ same: true, canvases: 1, kept: true, lost: false });
  await step(page, 1);
  await frames(page);
  expect(await page.evaluate(() => window.__bb.mode), "the game goes on").toBe("play");
  expect(await blank(page)).toBeLessThan(0.5);
  expect(errors.filter(e => !/WebGL renderer cannot be created|Error creating WebGL context/.test(e)), "(the failure is only logged to the console)").toEqual([]);
});

test("a pending tier waits while the context is lost", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await autoGame(page);
  await down(page);
  expect(await down(page)).toMatchObject({ tier: "low", pending: true });
  await page.evaluate(() => { window.__loseExt = document.getElementById("gl").getContext("webgl2").getExtension("WEBGL_lose_context"); window.__gl0 = document.getElementById("gl"); window.__loseExt.loseContext(); });
  await page.waitForFunction(() => !!document.getElementById("gl-lost"));
  expect((await feed(page, "pause", 1, 16.7)).pending, "the pause the loss caused applies nothing").toBe(true);
  expect(await page.evaluate(() => document.getElementById("gl") === window.__gl0), "the same canvas").toBe(true);
  await page.evaluate(() => { window.__loseExt.restoreContext(); });
  await page.waitForFunction(() => window.__bb.glRestored === true);
  expect((await feed(page, "pause", 1, 16.7)).pending, "after the restore the pause applies it").toBe(false);
  expect(errors.filter(e => !/CONTEXT_LOST|context lost|WebGL/i.test(e))).toEqual([]);
});

// ---- SPEC-095: the light picture of a touch device — no shadow map, blob shadows, no matrix update of the retired originals ----
const shadows = page => page.evaluate(() => window.__bb.look3D("shadows").shadows);
const littlesAt = page => page.evaluate(() => window.__bb.game.littles.map(l => ({ x: l.x / window.__bb.grid.CELL, z: l.y / window.__bb.grid.CELL, hidden: !window.__bb.model(l.id).root.visible })));
// opens the game (the phone layout when `query` is "?phone=1") on Park 3 with a frame drawn; returns the page's errors
async function parkGame(page, query) {
  const errors = await openGame(page, query ? { query } : {});
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); });
  await frames(page);
  return errors;
}
test.describe("a touch device draws the light picture (SPEC-095)", () => {
  test.use({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  test("AC 1: no shadow map at any tier, the sun casts none, nothing casts or receives; a new renderer keeps it so", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await parkGame(page, "?phone=1");
    for (const tier of ["high", "medium", "low", "high"]) {                  // (low has no MSAA: a new renderer is made, and again at the way back)
      await page.evaluate(t => { window.__bb.setQuality(t); }, tier);
      await frames(page);
      expect(await shadows(page), tier).toMatchObject({ map: false, sun: false, casters: 0, receivers: 0 });
    }
    expect(errors).toEqual([]);
  });
  test("AC 2: every Little One, the Big One and the pickups have a blob that follows them; it shrinks as the character rises", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await parkGame(page, "?phone=1");
    const read = async () => ({ lit: await littlesAt(page), big: await page.evaluate(() => { const g = window.__bb.game.big, c = window.__bb.grid.CELL; return { x: g.x / c, z: g.y / c }; }), info: (await shadows(page)).blobs });
    const near = (list, p) => list.find(q => Math.abs(q.x - p.x) < 0.6 && Math.abs(q.z - p.z) < 0.6);
    const a = await read(), blobs = a.info.blobs;
    expect(a.info.drawn).toBe(true);
    expect(a.info.count, "a blob for each Little One and the Big One").toBeGreaterThanOrEqual(a.lit.length + 1);
    for (const l of a.lit) expect(near(blobs, l), `a blob under the Little One at ${l.x.toFixed(1)}, ${l.z.toFixed(1)}`).toBeTruthy();
    expect(near(blobs, a.big), "a blob under the Big One").toBeTruthy();
    // one soft round disc each, flat on the ground, bigger under the Big One
    expect(blobs.every(q => q.y > 0 && q.y < 0.1 && q.r > 0.2)).toBe(true);
    expect(Math.max(...blobs.map(q => q.r))).toBeGreaterThan(Math.min(...blobs.map(q => q.r)));
    // it follows: a Little One moved 2 cells to the right has his blob 2 cells to the right
    const before = near(blobs, a.lit[1]);
    await page.evaluate(() => { const g = window.__bb.game; g.littles[1].x += 2 * window.__bb.grid.CELL; });
    await frames(page);
    const b = await read(), moved = near(b.info.blobs, b.lit[1]);
    const walked = b.lit[1].x - a.lit[1].x;   // (a bot walks on its own while the frames pass: the blob is compared with the model, not with the 2 cells)
    expect(walked, "he was moved").toBeGreaterThan(0.8);
    expect(moved, "the blob went with him").toBeTruthy();
    expect(Math.abs(moved.x - before.x - walked), "by the same way").toBeLessThan(0.5);
    // it shrinks when the character rises: a Little One lying down (his body is lifted) has a smaller blob than one standing
    // (the two kids are put 3 cells apart, so each blob is found under its own kid, and the lie pose gets a few frames to lift the body)
    await page.evaluate(() => { const g = window.__bb.game, c = window.__bb.grid.CELL; g.littles[2].state = "down"; g.littles[3].state = "ok"; g.littles[3].x = g.littles[2].x + 3 * c; g.littles[3].y = g.littles[2].y; });
    const closest = (list, p) => {   // the blob nearest the kid, none farther than 0.6 cell (it is his own, not a neighbour's)
      const b = list.reduce((m, q) => (!m || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? q : m), null);
      return b && Math.hypot(b.x - p.x, b.z - p.z) <= 0.6 ? b : null;
    };
    let lie = null;
    for (let i = 0; i < 5; i++) { await frames(page); lie = await read(); if ((closest(lie.info.blobs, lie.lit[2])?.r ?? Infinity) < (closest(lie.info.blobs, lie.lit[3])?.r ?? 0)) break; }
    const standing = closest(lie.info.blobs, lie.lit[3]), down = closest(lie.info.blobs, lie.lit[2]);
    expect([!!standing, !!down], "each kid has his own blob within 0.6 cell").toEqual([true, true]);
    expect(down.r, "lying: the lifted body casts a smaller blob").toBeLessThan(standing.r);
    expect(errors).toEqual([]);
  });
  test("the blob does not blink with the invulnerability blink, and is gone with Dad inside his house or a kid on his back", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await parkGame(page, "?phone=1");
    const count = async () => (await shadows(page)).blobs.count;
    const all = await count();
    await page.evaluate(() => { const g = window.__bb.game; for (const l of g.littles) l.invuln = 100; });
    const seen = new Set();
    for (let i = 0; i < 6; i++) { await step(page, 0.04); await frames(page); seen.add(await count()); }   // (the model blinks every 1/12 s)
    expect([...seen], "the model blinks, the blob count stays").toEqual([all]);
    await page.evaluate(() => { window.__bb.game.big.inside = true; });
    await frames(page);
    expect(await count(), "Dad inside his house: his blob is gone").toBe(all - 1);
    await page.evaluate(() => { const g = window.__bb.game; g.big.inside = false; g.littles[1].hugAnim = 1; });
    await frames(page);
    expect(await count(), "a kid on Dad's back has none").toBe(all - 1);
    expect(errors).toEqual([]);
  });
  test("AC 3: the retired originals take no part in the per-frame matrix update", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = await parkGame(page, "?phone=1");
    const r = await page.evaluate(async () => {
      const { scene } = await import("./src/client/three/setup.js");
      const b = window.__bb.look3D("batch").batch, O3 = Object.getPrototypeOf(Object.getPrototypeOf(scene));
      const old = O3.updateMatrixWorld; let walked = 0, total = 0;
      O3.updateMatrixWorld = function (force) { walked++; return old.call(this, force); };
      scene.updateMatrixWorld();                                              // what the renderer does before every frame
      O3.updateMatrixWorld = old;
      scene.traverse(() => { total++; });
      return { ...b, walked, total };
    });
    expect(r.retired, "the map and the models leave many originals behind").toBeGreaterThan(300);
    expect(r.walked, "the update walks exactly what look3D says it walks").toBe(r.updating);
    expect(r.total - r.walked, "and leaves nearly all the retired originals alone").toBeGreaterThan(r.retired * 0.9);
    expect(errors).toEqual([]);
  });
  test("a retired original is still where the tests look for it (its parts and hulls are in the graph)", async ({ page }) => {
    const errors = await parkGame(page, "?phone=1");
    const o = await page.evaluate(() => { const b = window.__bb.look3D("batch").batch; return { hidden: b.hidden, drawn: b.drawn, instanced: b.instanced, hulls: window.__bb.look3D("outline").outline.hulls }; });
    expect(o.hidden).toBeGreaterThan(300); expect(o.instanced).toBeGreaterThan(0); expect(o.hulls).toBeGreaterThan(100);
    expect(errors).toEqual([]);
  });
});
test("SPEC-095 AC 1 / 2: the computer keeps the tier's shadow map, its casters, and has no blobs", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await parkGame(page);
  const s = await shadows(page);
  expect(s).toMatchObject({ map: true, sun: true, blobs: null });
  expect(s.casters, "the characters and the map cast").toBeGreaterThan(20);
  expect(s.receivers).toBeGreaterThan(0);
  expect((await look(page)).shadowSize).toBe(2048);
  expect(errors).toEqual([]);
});

// SPEC-123: a touch device remembers that it stepped down (bebebe-save.qualityAuto) and starts there; nothing pins the tier in these tests (a pinned one is never stored)
test.describe("a touch device remembers its automatic tier (SPEC-123)", () => {
  test.use({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const stepDown = async page => {
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); });
    await frames(page);
    expect((await down(page)).tier).toBe("low");
  };
  const quality = page => page.evaluate(() => window.__bb.quality);
  const remembered = async page => (await storedSave(page)).qualityAuto;
  // the stored save changed by hand (its copies dropped, so the start reads it), then a new start
  const startWith = async (page, change) => {
    await page.evaluate(c => {
      window.__bb.save.flush();
      const s = { ...JSON.parse(localStorage.getItem("bebebe-save")), ...c };
      localStorage.setItem("bebebe-save", JSON.stringify(s)); localStorage.removeItem("bebebe-save-backup"); localStorage.removeItem("bebebe-save-session");
    }, change);
    await reloadGame(page);
  };

  const today = page => page.evaluate(() => Math.floor(Date.now() / 86400000));
  const written = page => page.evaluate(() => { window.__bb.save.flush(); return [JSON.parse(localStorage.getItem("bebebe-save")).rev, localStorage.getItem("bebebe-save-backup")]; });

  test("a step down in play is stored, and the next start begins there: nothing waits, nothing changes mid-play, the note and Settings say so", async ({ page }) => {
    test.setTimeout(150_000);
    const errors = await openGame(page, { quality: null });
    expect(await remembered(page), "nothing until a step down").toBeUndefined();
    await stepDown(page);
    const stored = { tier: "low", day: await today(page) };
    expect(await remembered(page)).toEqual(stored);
    await reloadGame(page);
    expect(await quality(page)).toMatchObject({ mode: "auto", tier: "low", steps: 0, pending: false, simplified: true });
    expect(await look(page), "the renderer was made without MSAA").toMatchObject({ msaa: false, pixelRatio: 1, canvases: 1 });
    expect(await remembered(page)).toEqual(stored);
    expect(errors).toEqual([]);
  });

  test("a start at the remembered tier writes nothing: rev and the backup stay", async ({ page }) => {
    test.setTimeout(150_000);
    await openGame(page, { quality: null });
    await startWith(page, { qualityAuto: { tier: "low", day: await today(page) } });
    const before = await written(page);
    await reloadGame(page);
    expect((await quality(page)).tier).toBe("low");
    expect(await written(page)).toEqual(before);
  });

  test("after retryDays, or with a day ahead of the clock, the start tier is tried again", async ({ page }) => {
    test.setTimeout(150_000);
    await openGame(page, { quality: null });
    const n = await page.evaluate(() => window.__bb.CFG.QUALITY.retryDays), now = await today(page);
    await startWith(page, { qualityAuto: { tier: "low", day: now - n + 1 } });
    expect((await quality(page)).tier, "the last remembered day").toBe("low");
    for (const day of [now - n, now + 2]) {
      await startWith(page, { qualityAuto: { tier: "low", day } });
      expect(await quality(page), String(day - now)).toMatchObject({ mode: "auto", tier: "medium", simplified: false });
      expect(await remembered(page), String(day - now)).toBeUndefined();
    }
  });

  test("a choice by hand forgets it, auto chosen again too", async ({ page }) => {
    test.setTimeout(150_000);
    await openGame(page, { quality: null });
    await startWith(page, { qualityAuto: { tier: "low", day: await today(page) } });
    await page.evaluate(() => { window.__bb.setQuality("auto"); });
    expect(await quality(page)).toMatchObject({ mode: "auto", tier: "medium" });
    expect(await remembered(page)).toBeUndefined();
  });

  test("the parents' code does not carry it, an import and junk leave it as this device has it", async ({ page }) => {
    test.setTimeout(150_000);
    await openGame(page, { quality: null });
    const now = await today(page), mine = { tier: "low", day: now };
    await startWith(page, { qualityAuto: mine });
    const json = await page.evaluate(() => atob(window.__bb.save.code().split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    expect(json).not.toContain("qualityAuto");
    await page.evaluate(async day => { window.__bb.save.flush(); (await import("./src/client/save.js")).importSave({ ...JSON.parse(localStorage.getItem("bebebe-save")), qualityAuto: { tier: "medium", day } }); }, now);
    expect(await remembered(page), "the import keeps this device's").toEqual(mine);
    for (const junk of ["low", ["low", now], { tier: "high", day: now }, { tier: "low", day: -1 }, { tier: "low", day: 1e308 }, { tier: "low", day: [now] }, { tier: "low" }]) {
      await startWith(page, { qualityAuto: junk });
      expect((await quality(page)).tier, JSON.stringify(junk)).toBe("medium");
      await page.evaluate(() => { window.__bb.save.queue(); });             // the next write drops it
      expect(await remembered(page), JSON.stringify(junk)).toBeUndefined();
    }
  });
});

test("a computer remembers no step down", async ({ page }) => {
  test.setTimeout(120_000);
  await page.addInitScript(() => { window.__bbProbeMs = 3; });
  await openGame(page, { quality: null });
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); });
  await frames(page);
  expect((await down(page)).tier).toBe("medium");
  expect((await storedSave(page)).qualityAuto).toBeUndefined();
});
