// SPEC-091: the arrows ▶ ◀ of the buttons are drawn by the game (a triangle in the label's colour and outline), never as text — Android has no glyph for them
// and draws its own blue emoji. The text path is fillT / strokeT (ui/artdraw.js); the guard at the end lists every character that has an emoji look and a text form.
const { test, expect } = require("./pw");
const fs = require("fs");
const path = require("path");
const { openGame, frames, gameSource, ROOT } = require("./helpers");

const SCREENS = {
  scene: () => { const b = window.__bb; b.resetMenus(); b.openScene("intro"); },
  story: () => { window.__bb.openStory("park", "home"); },
  album: () => { const b = window.__bb; b.resetMenus(); b.openShop("home", "album"); },
  map: () => { const b = window.__bb; b.resetMenus(); b.toMap(); },
  win: () => { const b = window.__bb; b.resetMenus(); b.startGame(1); b.giveReward(true); b.mode = "win"; }
};

// what the 2D layer draws in two frames after `setup`: every text (fillText / strokeText) and every triangle filled (a 3-point path) with the colour under its middle
async function drawnIn(page, name) {
  await page.evaluate(SCREENS[name]);
  await frames(page);
  return page.evaluate(() => new Promise(res => {
    const P = CanvasRenderingContext2D.prototype, orig = {};
    const texts = [], triangles = [];
    let pts = [];
    const wrap = (fn, hook) => { orig[fn] = P[fn]; P[fn] = function (...a) { const r = orig[fn].apply(this, a); hook.call(this, ...a); return r; }; };
    const rgba = s => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; };
    wrap("fillText", function (t, x) { texts.push({ t: String(t), x, w: this.measureText(String(t)).width, glyph: this.measureText("\u25B6").width, whole: this.measureText(String(t) + "\u25B6").width, style: this.fillStyle, kind: "fill" }); });
    wrap("strokeText", function (t) { texts.push({ t: String(t), kind: "stroke" }); });
    wrap("beginPath", () => { pts = []; });
    wrap("moveTo", (x, y) => { pts.push([x, y]); });
    wrap("lineTo", (x, y) => { pts.push([x, y]); });
    wrap("fill", function () {
      if (pts.length !== 3) return;
      const m = this.getTransform(), mx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, my = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
      const px = Math.round(m.a * mx + m.c * my + m.e), py = Math.round(m.b * mx + m.d * my + m.f);
      triangles.push({ minX: Math.min(...pts.map(p => p[0])), maxX: Math.max(...pts.map(p => p[0])), style: rgba(this.fillStyle), pixel: [...this.getImageData(px, py, 1, 1).data] });
    });
    requestAnimationFrame(() => requestAnimationFrame(() => { for (const fn in orig) P[fn] = orig[fn]; res({ texts, triangles }); }));
  }));
}

test.describe("SPEC-091 arrows", () => {
  test("AC 1, 4: no text with ▶ or ◀ reaches fillText / strokeText on the scene, story, album, map and win screens", async ({ page }) => {
    const errors = await openGame(page);
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
    const bad = [];
    for (const lang of ["en", "es", "pt", "ru"]) {
      await page.evaluate(l => window.__bb.setLang(l), lang);
      for (const name of Object.keys(SCREENS)) for (const t of (await drawnIn(page, name)).texts) if (/[▶◀]/.test(t.t)) bad.push(`${lang} ${name}: "${t.t}"`);
    }
    expect(bad).toEqual([]);
    expect(errors).toEqual([]);
  });

  test("AC 1: the 'Next ▶' button has the arrow as a triangle in the label's colour, painted on the canvas", async ({ page }) => {
    const errors = await openGame(page);
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
    const d = await drawnIn(page, "scene");
    const label = d.texts.find(t => t.kind === "fill" && t.t.startsWith("Next"));
    expect(label, "the label's words are text").toBeTruthy();
    const colours = await page.evaluate(s => { const c = document.createElement("canvas").getContext("2d"); c.fillStyle = s; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; }, label.style);
    const mine = d.triangles.filter(t => t.minX >= label.x + label.w - 0.01 && t.style.join() === colours.join());
    expect(mine.length, "a triangle after the words is filled with the label's colour").toBeGreaterThan(0);
    expect(mine.every(t => t.pixel.join() === colours.join()), "the pixels under the arrow are the label's colour").toBe(true);
    expect(errors).toEqual([]);
  });

  test("AC 2: the arrow takes the width the glyph measured, so the label is as wide as before", async ({ page }) => {
    const errors = await openGame(page);
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
    const d = await drawnIn(page, "scene");
    const label = d.texts.find(t => t.kind === "fill" && t.t === "Next ");
    const arrow = d.triangles.find(t => t.minX >= label.x + label.w - 0.01);
    expect(arrow, "the arrow follows the words").toBeTruthy();
    const slotStart = label.x + label.w, slotEnd = slotStart + label.glyph, mid = (arrow.minX + arrow.maxX) / 2;
    expect(arrow.minX, "inside the glyph's place").toBeGreaterThanOrEqual(slotStart - 0.01);
    expect(arrow.maxX, "inside the glyph's place").toBeLessThanOrEqual(slotEnd + 0.01);
    expect(mid, "in the middle of it").toBeCloseTo((slotStart + slotEnd) / 2, 1);
    expect(slotEnd - label.x, "words and arrow are as wide as the old text \"Next ▶\" in the same font").toBeCloseTo(label.whole, 0);
    expect(errors).toEqual([]);
  });

  // the characters with an emoji look and a text form (Emoji=Yes, Emoji_Presentation=No; not digits, # *) in the code a player's text comes from:
  // each is a picture of EMOJI_ART, a shape of ARROW_SHAPES, or on this list with the reason
  const TEXT_OK = {
    "⚙": "the settings corner icon's fallback face, drawn only while its picture (ui_gear) is missing",
    "🏚": "the level preview's fallback face of a messy house, drawn only while its picture is missing",
    "↔": "a hint of the debug panel (debug.js), never in the player's screens"
  };
  test("AC 3: every emoji-look character with a text form in src/client and i18n is a picture, a shape or on the list with a reason @fast", async () => {
    const files = [path.join(ROOT, "src", "i18n.js")];
    (function walk(d) { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (p.endsWith(".js")) files.push(p); } })(path.join(ROOT, "src", "client"));
    const found = new Set();
    for (const f of files) for (const m of fs.readFileSync(f, "utf8").matchAll(/(?![0-9#*])[\p{Emoji}--\p{Emoji_Presentation}]/gv)) found.add(m[0]);
    const art = gameSource().match(/export const EMOJI_ART = \{([\s\S]*?)\};/)[1], shapes = gameSource().match(/export const ARROW_SHAPES = \{([\s\S]*?)\};/);
    expect(shapes, "the shape table is beside EMOJI_ART").toBeTruthy();
    const known = new Set([...art.matchAll(/"([^"]+)":/g), ...shapes[1].matchAll(/"([^"]+)":/g)].map(m => m[1].replace(/\uFE0F/g, "")));
    expect([...found].filter(c => !known.has(c) && !TEXT_OK[c]), "left as a system emoji").toEqual([]);
    expect(Object.keys(TEXT_OK).filter(c => !found.has(c)), "a stale entry of the list").toEqual([]);
  });
});
