// SPEC-064 AC 4: the row layout of ui/btnlayout.js (layoutRow, exposed as __bb.layoutRow) — widths, a row that fits, the labels shrinking together, two rows, icon-only, never outside the box.
// The layout is pure: every test gives it its own measure (a label is 0.6 × its size per character, plus the padding of both ends), so nothing here depends on a font.
const { test, expect } = require("./pw");
const { openGame } = require("./helpers");

// runs in the page: layoutRow with the fake measure; `phone` false: LOOK.BTN in UI px
function run([x, w, items, o]) {
  const b = window.__bb, pad = b.CFG.BTN.padX * (b.phone ? 1 / b.uiSize.scale : 1);
  const measure = (text, size) => [...text].length * size * 0.6 + 2 * pad;
  return { r: b.layoutRow(x, w, items, { ...o, measure }), pad, gap: b.CFG.BTN.gap * (b.phone ? 1 / b.uiSize.scale : 1) };
}
test.describe("SPEC-064 AC 4: layoutRow", () => {
  test.beforeEach(async ({ page }) => { await openGame(page, { sim: true }); });
  const lay = (page, x, w, items, o) => page.evaluate(run, [x, w, items, { min: 12, ...o }]);

  test("a row that fits: each button its preferred width, one gap, centred; the label size as asked", async ({ page }) => {
    const { r, gap } = await lay(page, 100, 800, [{ text: "Play", pref: 200 }, { text: "Map", pref: 150 }, { text: "Character", pref: 200 }], { size: 20 });
    expect(r.size).toBe(20);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].map(p => p.w)).toEqual([200, 150, 200]);
    const [a, b2, c] = r.rows[0];
    expect(b2.x - (a.x + a.w), "one gap").toBeCloseTo(gap, 5);
    expect(c.x - (b2.x + b2.w), "one gap").toBeCloseTo(gap, 5);
    expect(a.x - 100, "centred: as much room on the left as on the right").toBeCloseTo(100 + 800 - (c.x + c.w), 5);
  });

  test("a button is never narrower than its label and its padding; a long label widens it past its preferred width", async ({ page }) => {
    const { r, pad } = await lay(page, 0, 800, [{ text: "A very long label indeed", pref: 100 }, { text: "OK", pref: 60 }], { size: 20 });
    expect(r.rows[0][0].w).toBeCloseTo("A very long label indeed".length * 20 * 0.6 + 2 * pad, 5);
    expect(r.rows[0][1].w).toBe(60);
  });

  test("an item that takes the rest gets what the others leave", async ({ page }) => {
    const { r, gap } = await lay(page, 0, 700, [{ text: "◀ Leave", pref: 160 }, { text: "Start", pref: 200, rest: true }], { size: 20 });
    expect(r.rows[0][0].w).toBe(160);
    expect(r.rows[0][1].w).toBeCloseTo(700 - 160 - gap, 5);
  });

  test("when the row is too wide every label shrinks together (one size), not below the floor", async ({ page }) => {
    const items = [{ text: "Character" }, { text: "Next level 2" }, { text: "Map" }];
    const { r, gap } = await lay(page, 0, 330, items, { size: 24 });
    expect(r.rows).toHaveLength(1);
    expect(r.size, "smaller than asked").toBeLessThan(24);
    expect(r.size, "not below the floor").toBeGreaterThanOrEqual(12);
    const row = r.rows[0], used = row.reduce((a, p) => a + p.w, 0) + gap * 2;
    expect(used).toBeLessThanOrEqual(330 + 0.01);
    expect(row.map(p => p.text)).toEqual(["Character", "Next level 2", "Map"]);
  });

  test("below the floor the row goes onto two rows, each inside the box", async ({ page }) => {
    const items = [{ text: "Character" }, { text: "Next level 2" }, { text: "Map" }, { text: "Home" }];
    const { r, gap } = await lay(page, 0, 250, items, { size: 24 });
    expect(r.rows.length).toBe(2);
    expect(r.rows.flat().map(p => p.text), "the order is kept").toEqual(items.map(i => i.text));
    for (const row of r.rows) expect(row.reduce((a, p) => a + p.w, 0) + gap * (row.length - 1)).toBeLessThanOrEqual(250 + 0.01);
    expect(r.size).toBeGreaterThanOrEqual(12);
  });

  test("when even one label does not fit, a button with an icon is icon-only; the rest is squeezed inside the box", async ({ page }) => {
    const { r } = await lay(page, 0, 60, [{ text: "🎒 Character", icon: "🎒" }], { size: 24 });
    expect(r.rows[0][0].iconOnly).toBe(true);
    expect(r.rows[0][0].text).toBe("🎒");
    const squeezed = await lay(page, 0, 40, [{ text: "A long label", icon: "🗺" }, { text: "Another label", icon: "🏠" }], { size: 24 });
    for (const p of squeezed.r.rows.flat()) { expect(p.x).toBeGreaterThanOrEqual(-0.01); expect(p.x + p.w).toBeLessThanOrEqual(40.01); }
  });

  test("an icon-only button never shrinks below the touch size (the real measure: a bare glyph is narrower than that)", async ({ page }) => {
    const r = await page.evaluate(() => {
      const b = window.__bb, floor = b.phone ? b.CFG.PHONE_BTN_MIN / b.uiSize.scale : b.CFG.BTN.minIcon, gap = b.CFG.BTN.gap * (b.phone ? 1 / b.uiSize.scale : 1);
      const items = [{ text: "🎒 Character", icon: "🎒" }, { text: "🗺 Map", icon: "🗺" }, { text: "? Help", icon: "?" }];
      const roomy = b.layoutRow(0, 3 * floor + 2 * gap + 1, items, { size: 24, h: 40, min: 12, oneRow: true });
      return { floor, widths: roomy.rows.flat().map(p => p.w), iconOnly: roomy.rows.flat().map(p => p.iconOnly) };
    });
    expect(r.iconOnly).toEqual([true, true, true]);
    for (const w of r.widths) expect(w, "a finger fits").toBeGreaterThanOrEqual(r.floor - 0.01);
  });

  test("an item with no text is a spacer (no padding, only its min / pref / rest); a toggle's other label (alt) sets the width; an icon-only button forgets both alt and two", async ({ page }) => {
    const spacer = await lay(page, 0, 500, [{ text: "Leave", pref: 100 }, { rest: true }, { text: "Start", pref: 100 }], { size: 20 });
    expect(spacer.r.rows[0].map(p => p.w), "the spacer takes what is left").toEqual([100, 500 - 200 - 2 * spacer.gap, 100]);
    const alt = await lay(page, 0, 800, [{ text: "Lock", alt: "Unlock the room" }], { size: 20 });
    expect(alt.r.rows[0][0].w, "as wide as the longer label").toBeCloseTo("Unlock the room".length * 20 * 0.6 + 2 * alt.pad, 5);
    const iconOnly = await lay(page, 0, 70, [{ text: "🔓 Unlock the room", alt: "🔒 Lock the room", icon: "🔓", two: true }], { size: 20 });
    expect(iconOnly.r.rows[0][0]).toMatchObject({ iconOnly: true, text: "🔓", lines: null });
    expect(iconOnly.r.rows[0][0].w, "as wide as the icon needs, not the long alt").toBeLessThanOrEqual(70.01);
  });

  test("never outside the box, never overlapping, one gap: 400 random rows", async ({ page }) => {
    const bad = await page.evaluate(() => {
      const b = window.__bb, pad = b.CFG.BTN.padX * (b.phone ? 1 / b.uiSize.scale : 1), gap = b.CFG.BTN.gap * (b.phone ? 1 / b.uiSize.scale : 1);
      const measure = (text, size) => [...text].length * size * 0.6 + 2 * pad;
      let seed = 12345;
      const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
      const words = ["OK", "Map", "Play", "Character", "Next level 12", "Back to the room", "Choose a level", "Sí", "Jogar de novo", "Продолжить игру"], out = [];
      for (let t = 0; t < 400; t++) {
        const n = 1 + Math.floor(rnd() * 5), x = Math.floor(rnd() * 100), w = 60 + Math.floor(rnd() * 700);
        const items = Array.from({ length: n }, () => { const text = words[Math.floor(rnd() * words.length)]; return { text, pref: rnd() < 0.5 ? 40 + Math.floor(rnd() * 200) : undefined, rest: rnd() < 0.15, icon: rnd() < 0.5 ? text[0] : undefined, alt: rnd() < 0.2 ? words[Math.floor(rnd() * words.length)] : undefined, two: rnd() < 0.2 }; });
        const r = b.layoutRow(x, w, items, { size: 24, min: 12, measure });
        const tag = `#${t} n=${n} w=${w}`;
        if (r.rows.flat().length !== n) out.push(`${tag}: ${r.rows.flat().length} buttons`);
        for (const row of r.rows) {
          row.forEach((p, i) => {
            if (p.x < x - 0.01 || p.x + p.w > x + w + 0.01) out.push(`${tag}: outside ${p.x.toFixed(1)}+${p.w.toFixed(1)} of ${x}+${w}`);
            if (i && Math.abs(p.x - (row[i - 1].x + row[i - 1].w) - gap) > 0.01) out.push(`${tag}: gap ${(p.x - row[i - 1].x - row[i - 1].w).toFixed(2)}`);
          });
        }
        if (r.size < 12 - 0.01 || r.size > 24 + 0.01) out.push(`${tag}: size ${r.size}`);
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

// AC 5: one way to make a button. A screen states what goes in a row; btnlayout.js decides where (no private `need` / `spread`, no measuring of a label for a button outside btnlayout.js and ui/text.js).
test("SPEC-064 AC 5: buttons are made through btnlayout.js only — no private label measuring or row spreading in ui/**", () => {
  const fs = require("fs"), path = require("path"), { ROOT } = require("./helpers");
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []));
  const files = walk(path.join(ROOT, "src", "client", "ui")).map(f => [path.relative(path.join(ROOT, "src", "client", "ui"), f).split(path.sep).join("/"), fs.readFileSync(f, "utf8")]);
  const calls = (re, allowed) => files.filter(([name, text]) => re.test(text) && !allowed.includes(name)).map(([name]) => name);
  expect(calls(/\baddButton\(/, ["btnlayout.js", "draw.js"]), "addButton is the paint layer's: screens call fitButton / rowButtons").toEqual([]);
  expect(calls(/\bmeasureText\(/, ["measure.js"]), "ctx.measureText only in the text memo").toEqual([]);
  expect(calls(/\bfunction spread\b|\bconst need = \(text,/, []), "no private need() / spread()").toEqual([]);
  // scaledW / textW measure TEXT: outside ui/text.js, ui/measure.js and btnlayout.js a function may call them only for what is not a button's label, and each such place is named here with its reason
  // (a button's own `textW` field is only what it records for the tests); a new place that measures needs a reason here
  const lines = text => text.split("\n"), enclosing = (ls, i) => { for (let j = i; j >= 0; j--) { const m = /^(?:export )?(?:async )?(?:function|const|let) (\w+)/.exec(ls[j]); if (m) return m[1]; } return ""; };
  const measuring = new Set(files.filter(([name]) => !/^(text|measure|btnlayout)\.js$/.test(name)).flatMap(([name, text]) => lines(text).flatMap((l, i) => (/\b(scaledW|textW)\(/.test(l) ? [`${name}#${enclosing(lines(text), i)}`] : []))));
  const NOT_BUTTONS = {
    "artdraw.js#textArt": "an emoji's place inside a text", "character/items.js#itemsPhone": "the width of a heading", "character/tabs.js#phoneShopBar": "the coins plate",
    "character/wardrobe.js#nameLabel": "the pencil name field's text width (a record for the tests)", "draw.js#tagFit": "a name over a head", "draw.js#drawMarkers": "a name over a head", "draw.js#drawFx": "a floating text",
    "draw.js#addButton": "records the label's width (b.textW) for the tests", "home.js#homePill": "the update note's pill", "home.js#drawHome": "the title's rectangle",
    "hud.js#drawHUD": "the Big One's name and the timer plate", "hud.js#placePhoneBanner": "the banner's plate", "hud.js#drawBanner": "the banner's plate", "layout.js#chipDiameter": "the team chips",
    "map.js#toastRows": "the map's toast", "online-map.js#drawHostMap": "records the number of a stop for the tests", "phone.js#drawHUDPhone": "the timer plate, the Big One's name, the hint", "rain.js#rainBox": "the rain banner",
    "stop.js#paintCircle": "the number badge of a stop"
  };
  expect([...measuring].filter(s => !NOT_BUTTONS[s]), "a button's label is measured by btnlayout.js, not here").toEqual([]);
  expect(calls(/\bpButton\b/, []), "pButton is gone (fitButton)").toEqual([]);
});

test("SPEC-074 AC 6: a button is as wide as its label as painted (text and outline) plus padX at both ends plus the paper's own margin (the real measure)", async ({ page }) => {
  await openGame(page);   // rendered: the paper pictures give the margin
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const b = window.__bb, h = 40, text = "Cerrar sala", size = 20, pad = b.CFG.BTN.padX * (b.phone ? 1 / b.uiSize.scale : 1);
    const w = b.layoutRow(0, 2000, [{ text }], { size, h }).rows[0][0].w;
    return { w, want: b.labelInk(text, size) + 2 * pad + b.paperGap(h), ink: b.labelInk(text, size), gap: b.paperGap(h), outline: b.labelInk(text, size) - b.labelInk("", size) };
  });
  expect(r.gap, "the paper has a transparent margin").toBeGreaterThan(0);
  expect(r.outline, "the outline is part of the ink").toBeGreaterThanOrEqual(3);
  expect(r.w).toBeCloseTo(r.want, 5);
});
