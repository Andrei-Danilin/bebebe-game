// SPEC-064 AC 7 / SPEC-074 AC 10: the layout audit. One file; the list of screens is tests/audit-screens.js (screensOf, and the online states of onlineStates / onlineRun — A NEW SCREEN IS ONE LINE IN ONE OF THEM,
// CLAUDE.md; `npm run shots` draws the same list), every screen with its sub-states, in en / es / pt / ru, at 640×360, 667×375, 844×390 (an iPhone, pixel ratio 3), 1280×720, 1920×1080 and once at pixel ratio 2.
// Each case says the mode it must be in and a button it must have (so an audit that drew nothing, or the wrong screen, fails). For every button on the screen it checks: the label (and icon) is inside the button
// with at least padX × 0.9 on each side, measured from the PAPER YOU SEE (b.vis; a plain button: its rectangle), and is not cut with "…" and is on one line; the button is inside the content box of the card that
// holds it (a play-HUD icon: the screen); no two buttons overlap; the label is at or above the readable floor; every button of a role has the same size (on a screen, and on every screen of the size);
// no screen had to shrink its roles (b.layoutShrunk). A failure is a row of a table: size | screen | language | button | what. NOT HERE: the grown-ups page and the network panel's Copy are DOM, not canvas
// (their own specs: grownups.spec.js, netpanel in online.spec.js). AC 1 (the hero of a slot is centred at every pixel ratio) is the last test.
// Speed: one rendered page per size; every case of a size is drawn synchronously inside one evaluate (__bb.drawNow). CI runs it with PW_FONT=ci like everything else (locally: PW_FONT=ci too).
const base = require("./pw");   // @playwright/test + failure screenshots
const { expect } = base;
const { LANGS, openGame, frames } = require("./helpers");
const { MOCK, setUrl, mockServer, human, waitView, drawnOnline, tap } = require("./online-mock");
const { installScreens, onlineRun, ONLINE_KINDS } = require("./audit-screens");
const test = base.test;

const PHONE_SIZES = [[640, 360], [667, 375]];
const DESK_SIZES = [[1280, 720], [1920, 1080]];
const VARIANTS = [
  ["phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1", PHONE_SIZES],
  ["phone, pixel ratio 2", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, "?phone=1", [[667, 375]]],
  ["phone, pixel ratio 3", { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, "?phone=1", [[844, 390]]],   // SPEC-074 AC 10: Andrei's iPhone, landscape
  ["desktop", { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, "", DESK_SIZES]
];

// runs in the page: the screens of `list` in every language (`current`: only the screen on the canvas now, as it was reached by the test, under that name) → { fails, buttons, cases }
function auditAll([langs, current]) {
  const b = window.__bb, ui = b.uiSize, s = ui.scale, phone = b.phone, out = { fails: [], buttons: 0, cases: 0, sizes: {} };
  const BTN = b.CFG.BTN, CARD = b.CFG.CARD, k = phone ? 1 / s : 1, floor = phone ? b.CFG.PHONE_TEXT.main / s : BTN.minDesk, pad = BTN.padX * k * 0.9, inset = (CARD.border + (phone ? CARD.phonePad : CARD.pad)) * k, tol = 0.5;
  const HUD_IDS = new Set(["hud:pause", "toggleFullscreen"]);   // (the play HUD's icons stay under the pause / win / lose cards: they are the screen's, not the card's)
  const ov = (p, q) => p.x < q.x + q.w - tol && p.x + p.w > q.x + tol && p.y < q.y + q.h - tol && p.y + p.h > q.y + tol;
  const inside = (p, c) => p.x >= c.x - tol && p.y >= c.y - tol && p.x + p.w <= c.x + c.w + tol && p.y + p.h <= c.y + c.h + tol;
  const screen = { x: 0, y: 0, w: ui.w, h: ui.h }, centreIn = (q, c) => q.x + q.w / 2 >= c.x && q.x + q.w / 2 <= c.x + c.w && q.y + q.h / 2 >= c.y && q.y + q.h / 2 <= c.y + c.h;
  // the role of a button: its own (SPEC-074 step 3: q.role, one fixed size each in CFG.BTN.text); until the roles exist the data says what they will be: the home column's Play and its other buttons, a screen's
  // main call to action (b.main), the rest
  function roleOf(q) {
    if (q.role) return q.role;
    if (q.id.startsWith("home:")) return q.id === "home:play" ? "homePlay" : "homeSub";
    return q.main ? "main" : "normal";
  }
  const css = v => v * (phone ? s : 1);   // a label size: CSS px on the phone, UI px on the desktop (LOOK.BTN.text is in these)
  const round = v => Math.round(v);
  // the button is inside the screen, and (a screen with cards) inside the content box of the card that holds it: the smallest one with its centre in it
  function checkPlace(q, opt, fail) {
    const cards = b.cards, at = `${round(q.x)},${round(q.y)} ${round(q.w)}×${round(q.h)}`;
    if (!inside(q, screen)) return fail(q.id, `outside the screen ${at}`);
    if (opt.cardless || HUD_IDS.has(q.id)) return;
    const own = cards.filter(c => centreIn(q, c)).sort((c1, c2) => c1.w * c1.h - c2.w * c2.h)[0];
    if (!own) return fail(q.id, `in no card (${cards.length} cards on the screen)`);
    const box = { x: own.x + inset, y: own.y + inset, w: own.w - 2 * inset, h: own.h - 2 * inset };
    if (!inside(q, box)) fail(q.id, `outside the card's content box (${at} in ${round(box.x)},${round(box.y)} ${round(box.w)}×${round(box.h)})`);
  }
  function checkLabel(q, fail) {
    if (q.size && q.size < floor - 0.01) fail(q.id, `label ${css(q.size).toFixed(1)} below the floor ${css(floor).toFixed(1)}`);
    if (q.cut || /…/.test(q.text || "")) fail(q.id, `the label is cut or has "…": "${q.text}"`);
    if (q.lines > 1 || /\n/.test(q.text || "")) fail(q.id, `the label is on ${q.lines || 2} lines: "${q.text}"`);
  }
  // SPEC-074 AC 6 / 10: the label's padding from the paper you see (b.vis; the home buttons' own vis), a plain button from its rectangle. The label is centred in its button, but the home buttons' (icon at the
  // left, label moved off it): from their own geometry
  function checkPadding(q, fail) {
    const h = q.id.startsWith("home:") ? (b.homeInfo?.buttons || []).find(x => x.id === q.id) : null, v = (h ? h.vis : q.vis) || q, mid = v.x + v.w / 2;   // (the label is centred in the paper you see)
    const left = (h ? h.icon.x : mid - q.textW / 2) - v.x, right = v.x + v.w - (h ? h.label.x + h.label.w : mid + q.textW / 2);
    if (left < pad - tol || right < pad - tol) fail(q.id, `label "${q.text}" ${round(q.textW)} in ${q.vis || h ? "the paper" : "the button"} ${round(v.w)} wide: ${left.toFixed(1)} px on the left, ${right.toFixed(1)} on the right, needs ${pad.toFixed(1)}`);
  }
  // one size per role (AC 10): the role's own size once CFG.BTN.text has it; on one screen (roles: role → size → button ids), on every screen of the size in the test (out.sizes)
  function checkRole(q, fail, roles) {
    const role = roleOf(q), sz = css(q.size).toFixed(1), want = BTN.text?.[role];
    if (want != null && Math.abs(css(q.size) - want) > 0.25) fail(q.id, `the ${role} label is ${sz}, the role's size is ${want}`);
    ((roles[role] ??= {})[sz] ??= []).push(q.id);
    (out.sizes[role] ??= {})[sz] = (out.sizes[role][sz] || 0) + 1;
  }
  function checkButton(q, opt, fail, roles) {
    out.buttons++;
    if (!(q.w > 0 && q.h > 0)) return fail(q.id, `empty ${q.w}×${q.h}`);
    checkPlace(q, opt, fail);
    checkLabel(q, fail);
    if (q.size && q.textW && /\p{L}/u.test(q.text || "")) { checkPadding(q, fail); checkRole(q, fail, roles); }   // (an icon alone has no label to pad)
    if (q.layoutShrunk) fail(q.id, `the screen shrank its roles (${JSON.stringify(q.layoutShrunk)})`);
  }
  function check(name, lang, opt) {
    const fail = (id, what) => { if (out.fails.length < 4000) out.fails.push(`${name} | ${lang} | ${id} | ${what}`); };
    out.cases++;
    const list = b.buttonRects, roles = {};
    if (opt.mode && b.mode !== opt.mode) return fail("-", `wrong screen: mode ${b.mode}, wanted ${opt.mode}`);
    if (!list.length) return fail("-", "no buttons on the screen");
    if (!opt.cardless && !b.cards.length) fail("-", "no paper card on a screen that has one");
    if (opt.id && !list.some(q => q.id === opt.id)) fail(opt.id, `the screen's own button is missing (has ${list.map(q => q.id).slice(0, 12).join(", ")})`);
    for (const q of list) checkButton(q, opt, fail, roles);
    for (const [role, bySz] of Object.entries(roles)) if (Object.keys(bySz).length > 1) fail("-", `the ${role} buttons of this screen have ${Object.keys(bySz).length} sizes: ${Object.entries(bySz).map(([z, ids]) => `${z} (${ids.slice(0, 3).join(", ")})`).join("; ")}`);
    list.forEach((p, i) => list.slice(i + 1).forEach(q => { if (ov(p, q)) fail(p.id + " + " + q.id, "overlap"); }));
  }
  if (current) { b.drawNow(); b.drawNow(); check(current.name, b.lang, current); return out; }
  b.CFG.TEXT_TEST_SCALE = 1.15;   // the margin every fit test keeps: a text that only just fits with these fonts is a red on CI's and the iPhone's wider ones (CLAUDE.md, test gotchas)
  for (const lang of langs) {
    b.setLang(lang);
    for (const [name, go, opt = {}] of window.__auditScreens(b)) {
      try { if (b.tutorial) b.tutorialSkip(); b.setOnlineNext(false); go(); b.drawNow(); b.drawNow(); b.drawNow(); } catch (e) { out.fails.push(`${name} | ${lang} | - | could not be drawn: ${e.message}`); continue; }
      check(name, lang, opt);
    }
  }
  b.CFG.TEXT_TEST_SCALE = 1;
  b.setOnlineNext(false); b.setProgress(null); b.setLang("en"); b.resetMenus(); b.mode = "home";
  return out;
}

async function resize(page, [w, h]) {
  await page.setViewportSize({ width: w, height: h });
  await page.waitForFunction(([vw, vh]) => window.innerWidth === vw && window.innerHeight === vh, [w, h]);
  await frames(page);
}
const table = fails => fails.length + " failures (size | screen | language | button | what):\n" + fails.slice(0, 60).join("\n");
// SPEC-074 AC 10: one size per role on every screen of a size — auditAll counts label sizes (role → size → buttons); a role with two sizes is one row
const mergeSizes = (into, from) => { for (const [role, bySz] of Object.entries(from)) for (const [z, n] of Object.entries(bySz)) ((into[role] ??= {})[z] = (into[role][z] || 0) + n); };
const sizeRows = (size, agg) => Object.entries(agg).filter(([, bySz]) => Object.keys(bySz).length > 1).map(([role, bySz]) => `${size} | all screens | all | ${role} | the ${role} labels have ${Object.keys(bySz).length} sizes: ${Object.entries(bySz).sort((p, q) => q[1] - p[1]).map(([z, n]) => `${z} (${n})`).join(", ")}`);
const report = (label, fails) => { if (process.env.LAYOUT_AUDIT_OUT) require("fs").appendFileSync(process.env.LAYOUT_AUDIT_OUT, ["# " + label, ...fails, ""].join(String.fromCharCode(10))); };   // (the whole table, to read it grouped)

for (const [label, ctxOpts, query, sizes] of VARIANTS) {
  test(`SPEC-064 AC 7: every screen's buttons fit their text, stay inside their cards and never overlap (${label})`, async ({ browser }) => {
    test.slow();
    const context = await browser.newContext(ctxOpts), fails = [];
    let cases = 0, buttons = 0;
    try {
      const page = await context.newPage();
      const errors = await openGame(page, { query });
      await page.waitForFunction(() => window.__bb.artInfo.done);
      await installScreens(page);
      for (const sz of sizes) {
        await resize(page, sz);
        const r = await page.evaluate(auditAll, [LANGS, null]);
        cases += r.cases; buttons += r.buttons;
        fails.push(...r.fails.map(f => `${sz.join("×")} | ${f}`), ...sizeRows(sz.join("×"), r.sizes));
      }
      expect(errors).toEqual([]);
    } finally { await context.close(); }
    report(label, fails);
    expect(cases, "screens drawn").toBeGreaterThan(100);
    expect(buttons, "buttons checked").toBeGreaterThan(300);
    expect(fails, table(fails)).toEqual([]);
  });
}

// ---------- the online screens: the same checks, on the states the mock Room is taken through (tests/audit-screens.js) ----------
for (const [label, ctxOpts, query, sizes] of VARIANTS.filter(v => !/pixel ratio 2/.test(v[0]))) {
  test(`SPEC-064 AC 7: the online screens' buttons fit their text, stay inside their cards and never overlap (${label})`, async ({ browser }) => {
    test.setTimeout(300_000);
    const fails = [], agg = {};
    let cases = 0;
    for (const lang of LANGS) for (const kind of ONLINE_KINDS) {
      await onlineRun(browser, { ctxOpts, query }, lang, kind, async (page, name, id) => {
        for (const sz of sizes) {
          await resize(page, sz); await drawnOnline(page); await frames(page);
          const r = await page.evaluate(auditAll, [[lang], { name: `${sz.join("×")} | ${name}`, mode: "online", id }]);
          cases += r.cases; fails.push(...r.fails); mergeSizes(agg[sz.join("×")] ??= {}, r.sizes);
        }
      });
    }
    for (const [sz, a] of Object.entries(agg)) fails.push(...sizeRows(sz, a));
    report("online " + label, fails);
    expect(cases, "online screens drawn").toBeGreaterThan(60);
    expect(fails, table(fails)).toEqual([]);
  });
}

// ---------- AC 1: the hero of a slot is centred in its picture area at every pixel ratio ----------
for (const [where, view, query] of [["phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "?phone=1"], ["desktop", { viewport: { width: 1280, height: 720 } }, ""]]) for (const ratio of [1, 1.25, 1.5, 2, 3]) {
  test(`SPEC-064 AC 1: the kid's hero is centred in the picture area of his slot, never over the name band (${where}, pixel ratio ${ratio})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const context = await browser.newContext({ ...view, deviceScaleFactor: ratio }), page = await context.newPage();
    try {
      const looks = [[8, 5], [9, 13], [3, 14], [6, 5], [10, 13]].map(([hat, jacket], i) => ({ hair: i, hat, jacket, pants: i }));   // the tallest: top hat, viking horns, crown, kitty ears, pirate hat, and the capes (Superhero, Magic cape, Detective coat)
      await mockServer(page, { slots: looks.map((l, i) => human(i, i + 1, l)), slot: 1, owner: 0, step: "waiting" });
      await setUrl(page, MOCK);
      await openGame(page, { query });
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "lobby");
      await page.waitForFunction(() => window.__bb.slotPictures.length === 5 && window.__bb.slotPictures.every(p => p.ready), null, { timeout: 30000 });
      await drawnOnline(page); await frames(page);
      const found = await page.evaluate(() => {
        const b = window.__bb, cv = document.getElementById("game"), g = cv.getContext("2d"), k = cv.width / b.uiSize.w, out = [];
        b.drawNow();
        for (let i = 0; i < 5; i++) {
          const pic = b.hudRects.find(h => h.id === "online:slotpic:" + i), name = b.hudRects.find(h => h.id === "online:slot:" + i);
          const x0 = Math.round(pic.x * k), y0 = Math.round(pic.y * k), w = Math.round(pic.w * k), h = Math.round(pic.h * k), px = g.getImageData(x0, y0, w, h).data;
          const o0 = (h - 1) * w * 4, bg = [px[o0], px[o0 + 1], px[o0 + 2]];   // the card's own colour: the bottom corner of the picture area is empty (its top corner can be the card's line; the ruled paper shows through the card a little: only strong ink counts)
          let minX = w, minY = h, maxX = -1, maxY = -1;
          const xa = Math.max(0, Math.floor((pic.fig.x - pic.x) * k) - 2), xb = Math.min(w, Math.ceil((pic.fig.x + pic.fig.w - pic.x) * k) + 2);   // (the box's columns: the corners of the area can be the card's line)
          for (let y = 0; y < h; y++) for (let x = xa; x < xb; x++) {
            const o = (y * w + x) * 4;
            if (Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 200) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
          }
          out.push({ i, hero: pic.hero, pic: { x: pic.x, y: pic.y, w: pic.w, h: pic.h }, fig: pic.fig, name: { y: name.y }, ink: maxX < 0 ? null : { x: pic.x + minX / k, y: pic.y + minY / k, w: (maxX - minX + 1) / k, h: (maxY - minY + 1) / k } });
        }
        return out;
      });
      const problems = [];
      for (const q of found) {
        if (!q.hero) { problems.push(`slot ${q.i}: no hero picture`); continue; }
        if (!q.ink) { problems.push(`slot ${q.i}: nothing drawn in the picture area`); continue; }
        const dx = Math.abs(q.ink.x + q.ink.w / 2 - (q.pic.x + q.pic.w / 2)), fx = Math.abs(q.fig.x + q.fig.w / 2 - (q.pic.x + q.pic.w / 2)), fy = Math.abs(q.fig.y + q.fig.h / 2 - (q.pic.y + q.pic.h / 2));
        if (dx > 2) problems.push(`slot ${q.i}: the hero is ${dx.toFixed(1)} px off the centre of the picture area`);
        if (fx > 1 || fy > 1) problems.push(`slot ${q.i}: the drawn box is off the centre by ${fx.toFixed(1)}, ${fy.toFixed(1)}`);
        const e = 1.5;   // UI px of margin for the picture's soft edge
        if (q.ink.x < q.fig.x - e || q.ink.y < q.fig.y - e || q.ink.x + q.ink.w > q.fig.x + q.fig.w + e || q.ink.y + q.ink.h > q.fig.y + q.fig.h + e) problems.push(`slot ${q.i}: the hero leaves the box it is drawn in (ink ${JSON.stringify(q.ink)}, box ${JSON.stringify(q.fig)})`);
        const dy = Math.abs(q.ink.y + q.ink.h / 2 - (q.fig.y + q.fig.h / 2));
        if (dy > q.fig.h * 0.06) problems.push(`slot ${q.i}: the hero is ${dy.toFixed(1)} px off the vertical centre of his box (ink ${q.ink.y.toFixed(1)}–${(q.ink.y + q.ink.h).toFixed(1)}, box ${q.fig.y.toFixed(1)}–${(q.fig.y + q.fig.h).toFixed(1)})`);
        if (q.ink.y < q.fig.y + 1 || q.ink.x < q.fig.x + 1 || q.ink.x + q.ink.w > q.fig.x + q.fig.w - 1) problems.push(`slot ${q.i}: the hero is cut by the edge of his picture (ink ${JSON.stringify(q.ink)}, box ${JSON.stringify(q.fig)})`);
        if (q.fig.y + q.fig.h > q.name.y) problems.push(`slot ${q.i}: the drawn box reaches the name band`);
      }
      if (process.env.HERO_SHOT) await page.screenshot({ path: `${process.env.HERO_SHOT}/hero-${where}-${ratio}.png` });
      expect(problems, `pixel ratio ${ratio}`).toEqual([]);
    } finally { await context.close(); }
  });
}
