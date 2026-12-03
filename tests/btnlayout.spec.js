// SPEC-064 AC 4 / SPEC-074 AC 4, 5: the row layout of ui/btnlayout.js (layoutRow, exposed as __bb.layoutRow) — widths, a row that fits, two rows, icon-only, never outside the box; labels are at their role's size and
// never shrink; a screen that still does not fit steps every role down together (layoutPass, __bb.layoutShrunk). The layout is pure: every test gives it its own measure (a label is 0.6 × its size per character,
// plus the padding of both ends), so nothing here depends on a font.
const { test, expect } = require("./pw");
const { openGame, frames } = require("./helpers");
const { installScreens } = require("./audit-screens");

// runs in the page: layoutRow with the fake measure (it also records the sizes it was asked to measure); LOOK.BTN in UI px
function run([x, w, items, o]) {
  const b = window.__bb, pad = b.CFG.BTN.padX * (b.phone ? 1 / b.uiSize.scale : 1), sizes = [];
  const measure = (text, size) => { sizes.push(size); return [...text].length * size * 0.6 + 2 * pad; };
  return { r: b.layoutRow(x, w, items, { role: "normal", ...o, measure }), pad, sizes, role: b.roleSize("normal"), gap: b.CFG.BTN.gap * (b.phone ? 1 / b.uiSize.scale : 1) };
}
test.describe("SPEC-064 AC 4: layoutRow", () => {
  test.beforeEach(async ({ page }) => { await openGame(page, { sim: true }); });
  const lay = (page, x, w, items, o) => page.evaluate(run, [x, w, items, o]);

  test("a row that fits: each button its preferred width, one gap, centred", async ({ page }) => {
    const { r, gap } = await lay(page, 100, 800, [{ text: "Play", pref: 200 }, { text: "Map", pref: 150 }, { text: "Character", pref: 200 }]);
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].map(p => p.w)).toEqual([200, 150, 200]);
    const [a, b2, c] = r.rows[0];
    expect(b2.x - (a.x + a.w), "one gap").toBeCloseTo(gap, 5);
    expect(c.x - (b2.x + b2.w), "one gap").toBeCloseTo(gap, 5);
    expect(a.x - 100, "centred: as much room on the left as on the right").toBeCloseTo(100 + 800 - (c.x + c.w), 5);
  });

  test("a button is never narrower than its label and its padding; a long label widens it past its preferred width", async ({ page }) => {
    const { r, pad, role } = await lay(page, 0, 800, [{ text: "A very long label indeed", pref: 100 }, { text: "OK", pref: 60 }]);
    expect(r.rows[0][0].w).toBeCloseTo("A very long label indeed".length * role * 0.6 + 2 * pad, 5);
    expect(r.rows[0][1].w).toBe(60);
  });

  test("an item that takes the rest gets what the others leave", async ({ page }) => {
    const { r, gap } = await lay(page, 0, 700, [{ text: "◀ Leave", pref: 160 }, { text: "Start", pref: 200, rest: true }]);
    expect(r.rows[0][0].w).toBe(160);
    expect(r.rows[0][1].w).toBeCloseTo(700 - 160 - gap, 5);
  });

  test("SPEC-074 AC 2, 4: labels never shrink — a row that is too wide goes onto two rows with every label measured at its role's size", async ({ page }) => {
    const items = [{ text: "Character" }, { text: "Next level 2" }, { text: "Map" }, { text: "Home" }];
    const { r, gap, sizes, role } = await lay(page, 0, 330, items);
    expect(r.rows.length, "two rows, the labels stay one line").toBe(2);
    expect(r.rows.flat().map(p => p.text), "the order is kept").toEqual(items.map(i => i.text));
    for (const row of r.rows) expect(row.reduce((a, p) => a + p.w, 0) + gap * (row.length - 1)).toBeLessThanOrEqual(330 + 0.01);
    expect([...new Set(sizes)], "every measure was at the role's size, never a smaller one").toEqual([role]);
    const oneRow = await lay(page, 0, 330, items, { oneRow: true });
    expect(oneRow.r.rows, "a row that must stay one row is squeezed, not shrunk").toHaveLength(1);
    expect([...new Set(oneRow.sizes)]).toEqual([role]);
  });

  test("an item has its own role: a main label is measured bigger than a normal one", async ({ page }) => {
    const { sizes } = await lay(page, 0, 800, [{ text: "Back" }, { text: "Start", role: "main" }]);
    const main = await page.evaluate(() => window.__bb.roleSize("main"));
    expect(new Set(sizes), "both roles were measured").toEqual(new Set([sizes[0], main]));
    expect(main).toBeGreaterThan(sizes[0]);
  });

  test("when even one label does not fit, a button with an icon is icon-only; the rest is squeezed inside the box", async ({ page }) => {
    const { r } = await lay(page, 0, 60, [{ text: "🎒 Character", icon: "🎒" }]);
    expect(r.rows[0][0].iconOnly).toBe(true);
    expect(r.rows[0][0].text).toBe("🎒");
    const squeezed = await lay(page, 0, 40, [{ text: "A long label", icon: "🗺" }, { text: "Another label", icon: "🏠" }]);
    for (const p of squeezed.r.rows.flat()) { expect(p.x).toBeGreaterThanOrEqual(-0.01); expect(p.x + p.w).toBeLessThanOrEqual(40.01); }
    const noIcon = await lay(page, 0, 40, [{ text: "A long label" }, { text: "Another label" }], { oneRow: true });
    for (const p of noIcon.r.rows.flat()) { expect(p.x).toBeGreaterThanOrEqual(-0.01); expect(p.x + p.w).toBeLessThanOrEqual(40.01); }
  });

  test("an icon-only button never shrinks below the touch size (the real measure: a bare glyph is narrower than that)", async ({ page }) => {
    const r = await page.evaluate(() => {
      const b = window.__bb, floor = b.phone ? b.CFG.PHONE_BTN_MIN / b.uiSize.scale : b.CFG.BTN.minIcon, gap = b.CFG.BTN.gap * (b.phone ? 1 / b.uiSize.scale : 1);
      const items = [{ text: "🎒 Character", icon: "🎒" }, { text: "🗺 Map", icon: "🗺" }, { text: "? Help", icon: "?" }];
      const roomy = b.layoutRow(0, 3 * floor + 2 * gap + 1, items, { role: "normal", h: 40, oneRow: true });
      return { floor, widths: roomy.rows.flat().map(p => p.w), iconOnly: roomy.rows.flat().map(p => p.iconOnly) };
    });
    expect(r.iconOnly).toEqual([true, true, true]);
    for (const w of r.widths) expect(w, "a finger fits").toBeGreaterThanOrEqual(r.floor - 0.01);
  });

  test("an item with no text is a spacer (no padding, only its min / pref / rest); a toggle's other label (alt) sets the width; an icon-only button forgets alt", async ({ page }) => {
    const spacer = await lay(page, 0, 500, [{ text: "Leave", pref: 100 }, { rest: true }, { text: "Start", pref: 100 }]);
    expect(spacer.r.rows[0].map(p => p.w), "the spacer takes what is left").toEqual([100, 500 - 200 - 2 * spacer.gap, 100]);
    const alt = await lay(page, 0, 800, [{ text: "Lock", alt: "Unlock the room" }]);
    expect(alt.r.rows[0][0].w, "as wide as the longer label").toBeCloseTo("Unlock the room".length * alt.role * 0.6 + 2 * alt.pad, 5);
    const iconOnly = await lay(page, 0, 70, [{ text: "🔓 Unlock the room", alt: "🔒 Lock the room", icon: "🔓" }]);
    expect(iconOnly.r.rows[0][0]).toMatchObject({ iconOnly: true, text: "🔓" });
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
        const items = Array.from({ length: n }, () => { const text = words[Math.floor(rnd() * words.length)]; return { text, pref: rnd() < 0.5 ? 40 + Math.floor(rnd() * 200) : undefined, rest: rnd() < 0.15, icon: rnd() < 0.5 ? text[0] : undefined, alt: rnd() < 0.2 ? words[Math.floor(rnd() * words.length)] : undefined, role: rnd() < 0.3 ? "main" : undefined }; });
        const r = b.layoutRow(x, w, items, { role: "normal", h: 40, measure });
        const tag = `#${t} n=${n} w=${w}`;
        if (r.rows.flat().length !== n) out.push(`${tag}: ${r.rows.flat().length} buttons`);
        for (const row of r.rows) {
          row.forEach((p, i) => {
            if (p.x < x - 0.01 || p.x + p.w > x + w + 0.01) out.push(`${tag}: outside ${p.x.toFixed(1)}+${p.w.toFixed(1)} of ${x}+${w}`);
            if (i && Math.abs(p.x - (row[i - 1].x + row[i - 1].w) - gap) > 0.01) out.push(`${tag}: gap ${(p.x - row[i - 1].x - row[i - 1].w).toFixed(2)}`);
          });
        }
      }
      return out;
    });
    expect(bad).toEqual([]);
  });
});

// SPEC-074 AC 5: a screen that still does not fit steps EVERY role down together (0.5 px a step, the fewest steps that fit, never below the readable floor) and says so; a screen that fits is not touched
test.describe("SPEC-074 AC 5: the safety net", () => {
  test.beforeEach(async ({ page }) => { await openGame(page); });   // (rendered: layoutShrunk is drawn state)
  // runs in the page: a "screen" whose main label needs `need` px at the role's own size, against `have` px; → what layoutPass did
  const net = (page, have, need) => page.evaluate(([hv, nd]) => {
    const b = window.__bb, main = [], normal = [], floor = b.phone ? b.CFG.PHONE_TEXT.main / b.uiSize.scale : b.CFG.BTN.minDesk, base = b.roleSize("main", 0);
    const needNow = () => nd * b.roleSize("main") / base;
    const draw = () => { main.push(b.roleSize("main")); normal.push(b.roleSize("normal")); if (needNow() > hv) b.noteMisfit(hv, needNow()); };
    b.layoutPass(draw, "test", true);
    const res = { shrunk: b.layoutShrunk, first: main[0], last: main.at(-1), floor, base, normalBase: b.roleSize("normal", 0), normalLast: normal.at(-1), passes: main.length, fits: nd * main.at(-1) / base <= hv + 1e-6 };
    b.layoutPass(() => {}, "test", false);
    res.after = b.layoutShrunk;
    return res;
  }, [have, need]);

  test("a screen that fits is drawn once and nothing is recorded", async ({ page }) => {
    const r = await net(page, 100, 90);
    expect(r.passes).toBe(1);
    expect(r.shrunk).toBeNull();
  });

  test("a screen that does not fit steps every role down together by the fewest 0.5 px steps that make it fit, and says so", async ({ page }) => {
    const r = await net(page, 100, 120);
    expect(r.shrunk).toMatchObject({ screen: "test" });
    expect(r.shrunk.steps).toBeGreaterThan(0);
    expect(r.fits, "the last pass fits").toBe(true);
    expect(r.base - r.last, "the main role went down by whole half pixels").toBeCloseTo(r.shrunk.steps * 0.5, 5);
    expect(r.normalBase - r.normalLast, "the normal role went down with it (not more, and down to its own floor)").toBeLessThanOrEqual(r.shrunk.steps * 0.5 + 1e-9);
    expect(120 * (r.last + 0.5) / r.base, "one step less would not fit").toBeGreaterThan(100);
    expect(r.after, "a screen drawn again with nothing wrong clears it").toBeNull();
  });

  test("the search is cheap: a mild misfit that no size fixes costs a handful of passes, and the next frame of a stepped screen two", async ({ page }) => {
    const r = await page.evaluate(() => {
      const b = window.__bb, count = { n: 0 }, floor = b.phone ? b.CFG.PHONE_TEXT.main / b.uiSize.scale : b.CFG.BTN.minDesk;
      const mild = () => { count.n++; b.noteMisfit(100, 103); };   // (nothing scales: it fits at no step)
      b.layoutPass(mild, "mild", true);
      const first = count.n, steps = b.layoutShrunk.steps, again = (count.n = 0, b.layoutPass(mild, "mild", true), count.n);
      const need = 120; const scaled = () => { count.n++; if (need * b.roleSize("main") / b.roleSize("main", 0) > 100) b.noteMisfit(100, need * b.roleSize("main") / b.roleSize("main", 0)); };
      b.layoutPass(scaled, "scaled", true);
      const stepped = b.layoutShrunk.steps, firstS = count.n, second = (count.n = 0, b.layoutPass(scaled, "scaled", true), count.n), stepsAfter = b.layoutShrunk.steps;
      b.layoutPass(() => {}, "scaled", false);
      return { first, steps, again, stepped, firstS, second, stepsAfter, floor, main: b.roleSize("main", 0) };
    });
    expect(r.steps, "it ran to the floor").toBeGreaterThan(0);
    expect(r.first, "a handful of passes, not one per step").toBeLessThanOrEqual(9);
    expect(r.again, "the next frame: the remembered step and the one below it").toBeLessThanOrEqual(2);
    expect(r.stepped).toBeGreaterThan(0);
    expect(r.second, "the second frame of a stepped screen: two passes").toBeLessThanOrEqual(2);
    expect(r.stepsAfter, "the same result").toBe(r.stepped);
  });

  test("the culprits are named once, by the search's own pass at the role sizes: they do not pile up over frames and one screen's list never gets another's text", async ({ page }) => {
    const r = await page.evaluate(() => {
      const b = window.__bb, lens = [];
      const draw = () => { if (b.roleSize("main") === b.roleSize("main", 0)) b.noteMisfit(100, 101, "too long"); };   // (a misfit at 0 steps only: the net settles on 1 step)
      for (let i = 0; i < 5; i++) { b.layoutPass(draw, "probe", true); lens.push(b.layoutShrunk.culprits.length); }
      const steps = b.layoutShrunk.steps;
      b.layoutPass(() => b.noteMisfit(100, 200, "other"), "probe2", true);
      const other = b.layoutShrunk.culprits.map(c => c.text);
      b.layoutPass(draw, "probe", true);
      const back = b.layoutShrunk.culprits.map(c => c.text);
      b.layoutPass(() => b.noteMisfit(100, 200, "other"), "probe2", true);
      return { lens, steps, other, back, otherAfter: b.layoutShrunk.culprits.map(c => c.text) };
    });
    expect(r.steps, "it settled at one step").toBe(1);
    expect(r.lens, "one culprit, every frame").toEqual([1, 1, 1, 1, 1]);
    expect(r.other).toEqual(["other"]);
    expect(r.back).toEqual(["too long"]);
    expect(r.otherAfter).toEqual(["other"]);
  });

  test("a win, lose or pause button that is too long steps its screen down (the end cards are covered), and the text is restored", async ({ page }) => {
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
    await installScreens(page);
    const r = await page.evaluate(() => {
      const b = window.__bb, I = b.I18N.en, long = "A very very long label that cannot fit its button anywhere", out = {};
      const was = { again: I.again, resume: I.resume, next: I.next };
      I.again = long; I.resume = long; I.next = n => long + " " + n;
      try {
        b.setLang("en");
        for (const [name, mode] of [["win", "win"], ["lose", "lose"], ["pause", "pause"]]) {
          window.__auditScreens(b).find(s => s[0] === name)[1](); b.drawNow(); b.drawNow();
          out[name] = { mode: b.mode, shrunk: b.layoutShrunk && { screen: b.layoutShrunk.screen, steps: b.layoutShrunk.steps } };
          if (b.mode !== mode) out[name].wrong = true;
        }
      } finally { Object.assign(I, was); }
      return out;
    });
    for (const m of ["win", "lose", "pause"]) { expect(r[m].wrong, `${m}: the right screen`).toBeUndefined(); expect(r[m].shrunk, m).toMatchObject({ screen: m }); expect(r[m].shrunk.steps, m).toBeGreaterThan(0); }
  });

  test("wired into the real game: a real screen with a label that cannot fit steps every role down, and every label is drawn at the role size less the steps", async ({ page }) => {
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });   // (the painted home buttons, not their plain fallback)
    const r = await page.evaluate(() => {
      const b = window.__bb, I = b.I18N.en, was = I.play, step = b.CFG.BTN.step * (b.phone ? 1 / b.uiSize.scale : 1), floor = b.phone ? b.CFG.PHONE_TEXT.main / b.uiSize.scale : b.CFG.BTN.minDesk;
      I.play = "A very very long label that cannot fit its button anywhere";
      try {
        b.setLang("en"); b.resetMenus(); b.mode = "home"; b.drawNow(); b.drawNow();
        const shrunk = b.layoutShrunk, labelled = b.buttonRects.filter(q => q.role && q.size && /\p{L}/u.test(q.text));
        return { shrunk, floor, step, labelled: labelled.map(q => ({ id: q.id, role: q.role, size: q.size, base: b.roleSize(q.role, 0) })), culprit: shrunk?.culprits.map(c => c.text) };
      } finally { I.play = was; b.drawNow(); }
    });
    expect(r.shrunk).toMatchObject({ screen: "home" });
    expect(r.shrunk.steps, "stepped down").toBeGreaterThan(0);
    expect(r.culprit, "the label that did not fit is named").toContain("A very very long label that cannot fit its button anywhere");
    expect(r.labelled.length, "the home buttons").toBeGreaterThanOrEqual(3);
    for (const q of r.labelled) expect(q.size, `${q.id}: ${q.role} at the role's size less the steps (not below the floor)`).toBeCloseTo(Math.min(q.base, Math.max(r.floor, q.base - r.shrunk.steps * r.step)), 4);
    expect(new Set(r.labelled.map(q => q.role)).size, "several roles went down together").toBeGreaterThan(1);
  });

  test("never below the readable floor: a screen that can never fit ends with every role at its floor, and the net stops", async ({ page }) => {
    const r = await net(page, 10, 120);
    expect(r.last).toBeGreaterThanOrEqual(r.floor - 1e-9);
    expect(r.last).toBeLessThanOrEqual(r.floor + 0.5);
    expect(r.shrunk.steps).toBeGreaterThan(0);
    expect(r.passes, "the search is short: a few passes, not one per step").toBeLessThan(25);
  });
});

// SPEC-074 AC 3: no label is ever cut with "…" — not even on the smallest phone in the longest language, where the screen has to step down
test("SPEC-074 AC 3: no button of any screen has a cut label on the smallest phone in Russian", async ({ browser }) => {
  test.setTimeout(240_000);
  const context = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await openGame(page, { query: "?phone=1" });
    await page.waitForFunction(() => window.__bb.artInfo.done);
    await installScreens(page);
    await frames(page);
    const cut = await page.evaluate(() => {
      const b = window.__bb, out = [];
      b.setLang("ru");
      for (const [name, go] of window.__auditScreens(b)) {
        try { if (b.tutorial) b.tutorialSkip(); go(); b.drawNow(); b.drawNow(); } catch (e) { continue; }
        for (const q of b.buttonRects) if (/…/.test(q.text || "")) out.push(`${name}: ${q.id} "${q.text}"`);
      }
      return out;
    });
    expect(cut).toEqual([]);
  } finally { await context.close(); }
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
  expect(calls(/\btwo:|\blines2\b|\bfitLines\b/, []), "SPEC-074 AC 3: no two-line labels (`two`, `lines2`, `fitLines` are gone)").toEqual([]);
  // scaledW / textW measure TEXT: outside ui/text.js, ui/measure.js and btnlayout.js a function may call them only for what is not a button's label, and each such place is named here with its reason
  // (a button's own `textW` field is only what it records for the tests); a new place that measures needs a reason here
  const lines = text => text.split("\n"), enclosing = (ls, i) => { for (let j = i; j >= 0; j--) { const m = /^(?:export )?(?:async )?(?:function|const|let) (\w+)/.exec(ls[j]); if (m) return m[1]; } return ""; };
  const measuring = new Set(files.filter(([name]) => !/^(text|measure|btnlayout)\.js$/.test(name)).flatMap(([name, text]) => lines(text).flatMap((l, i) => (/\b(scaledW|textW)\(/.test(l) ? [`${name}#${enclosing(lines(text), i)}`] : []))));
  const NOT_BUTTONS = {
    "artdraw.js#textArt": "an emoji's place inside a text", "character/items.js#itemsPhone": "the width of a heading", "character/tabs.js#phoneShopBar": "the coins plate",
    "character/wardrobe.js#nameLabel": "the pencil name field's text width (a record for the tests)", "draw.js#tagFit": "a name over a head", "draw.js#drawMarkers": "a name over a head", "draw.js#drawFx": "a floating text",
    "draw.js#addButton": "records the label's width (b.textW) for the tests", "home.js#homePill": "the update note's pill", "home.js#drawHome": "the title's rectangle",
    "hud.js#drawHUD": "the Big One's name and the timer plate", "hud.js#bannerTiers": "the banner's plate (measured in bannerTiers since SPEC-077 took it out of placePhoneBanner)", "secrets-draw.js#noteSize": "the \"New secret!\" note's plate (text beside a picture, not a button)", "hud.js#drawBanner": "the banner's plate", "layout.js#chipDiameter": "the team chips",
    "map.js#toastRows": "the map's toast", "online-map.js#drawHostMap": "records the number of a stop for the tests", "online.js#codeRow": "the width of the step's title beside the code (text, drawn by fitText)", "phone.js#drawHUDPhone": "the timer plate, the Big One's name, the hint", "rain.js#rainBox": "the rain banner",
    "stop.js#paintCircle": "the number badge of a stop"
  };
  expect([...measuring].filter(s => !NOT_BUTTONS[s]), "a button's label is measured by btnlayout.js, not here").toEqual([]);
  expect(calls(/\bpButton\b/, []), "pButton is gone (fitButton)").toEqual([]);
});

test("SPEC-074 AC 6: a button is as wide as its label as painted (text and outline) plus padX at both ends plus the paper's own margin (the real measure)", async ({ page }) => {
  await openGame(page);   // rendered: the paper pictures give the margin
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
  const r = await page.evaluate(() => {
    const b = window.__bb, h = 40, text = "Cerrar sala", size = b.roleSize("normal"), pad = b.CFG.BTN.padX * (b.phone ? 1 / b.uiSize.scale : 1);
    const w = b.layoutRow(0, 2000, [{ text }], { role: "normal", h }).rows[0][0].w;
    return { w, want: b.labelInk(text, size) + 2 * pad + b.paperGap(h), ink: b.labelInk(text, size), gap: b.paperGap(h), outline: b.labelInk(text, size) - b.labelInk("", size) };
  });
  expect(r.gap, "the paper has a transparent margin").toBeGreaterThan(0);
  expect(r.outline, "the outline is part of the ink").toBeGreaterThanOrEqual(3);
  expect(r.w).toBeCloseTo(r.want, 5);
});

// SPEC-074 review: under the "turn the phone" notice (a portrait phone) a menu is not drawn and the net does not run: one pass a frame, no buttons, the notice up
test("a portrait phone with the rotate notice up: one pass per draw, the notice shown, no buttons", async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await openGame(page, { query: "?phone=1" });
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 15_000 });
    const r = await page.evaluate(() => {
      const b = window.__bb, g = document.getElementById("game").getContext("2d"), cr = g.clearRect, out = [];
      let n = 0; g.clearRect = function (...a) { n++; return cr.apply(this, a); };
      try {
        for (const [mode, go] of [["home", () => { b.mode = "home"; }], ["map", () => { b.world = "park"; b.mode = "map"; }], ["shop", () => b.openShop("home", "upgrades")]]) {
          go(); b.drawNow(); n = 0; b.drawNow();
          out.push({ mode, passes: n, wall: b.rotateShown, buttons: b.buttonRects.length, shrunk: b.layoutShrunk });
        }
      } finally { g.clearRect = cr; }
      return out;
    });
    for (const q of r) { expect(q.passes, `${q.mode}: one pass`).toBe(1); expect(q.wall, q.mode).toBe(true); expect(q.buttons, `${q.mode}: nothing to press under the notice`).toBe(0); expect(q.shrunk, q.mode).toBeNull(); }
  } finally { await context.close(); }
});

// SPEC-081 AC 1: a note breaks after a hyphen, and a word longer than the row is a misfit the screen reports (the audit reads __bb.textOverflows)
test("noteRows breaks after a hyphen and reports a word longer than the row", async ({ page }) => {
  await openGame(page);
  const r = await page.evaluate(async () => {
    const { noteRows } = await import("./src/client/ui/text.js"), b = window.__bb, size = 20;
    const width = text => noteRows(text, size, size, 1e4, 1).w;   // (the measure of this machine's font)
    const whole = width("Mwah-mwah-mwah"), first = width("Mwah-mwah-"), long = width("Antidisestablishmentarianism");
    const hyphen = noteRows("Mwah-mwah-mwah", size, size, first + 1, 3), fits = noteRows("Ask a grown-up.", size, size, width("Ask a grown-up.") - 1, 3);
    b.drawNow();   // (a new frame: the list of misfits starts empty)
    const word = noteRows("Antidisestablishmentarianism", size, size, long * 0.5, 3);
    return { whole, first, hyphen, fits, word, over: b.textOverflows.map(q => q.text) };
  });
  expect(r.first + 1, "the row is narrower than the whole word").toBeLessThan(r.whole);
  expect(r.fits.rows, "a word that fits a row of its own is not broken at its hyphen").toEqual(["Ask a", "grown-up."]);
  expect(r.hyphen.rows, "the long hyphenated word breaks after a hyphen").toEqual(["Mwah-mwah-", "mwah"]);
  expect(r.hyphen.fit, "and so it fits").toBe(true);
  expect([r.word.rows.length, r.word.fit], "a single word wider than the row is a misfit").toEqual([1, false]);
  expect(r.over, "and the frame says so").toEqual(["Antidisestablishmentarianism"]);
});
