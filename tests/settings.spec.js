// SPEC-075 AC 1, 1b, 3–6, 11, 17: the Settings screen and its button in the home corner. The corner is language, music, sound, settings (the gear the rightmost, the music icon on the sound icon's beige);
// the gear opens Settings by tap, key G and the pad (Back / Select); the screen shows Picture, Music, Sounds and Language as chips and every choice applies and is saved at once; nothing on it asks the gate but
// "For grown-ups → Open"; Escape, pad B and the system Back go home; the keys and the pad move a ring over the buttons. The layout of every state and size is tests/layout-audit.spec.js (tests/audit-screens.js).
const path = require("path");
const { test, expect } = require("./pw");
const { openGame, frames, reloadGame, storedSave, stubPads, LANGS, ROOT } = require("./helpers");

const mode = page => page.evaluate(() => window.__bb.mode);
const rects = page => page.evaluate(() => window.__bb.buttonRects);
const rect = async (page, id) => (await rects(page)).find(r => r.id === id);
const ids = async (page, prefix) => (await rects(page)).map(r => r.id).filter(id => id.startsWith(prefix));
const tap = async (page, id) => { expect(await page.evaluate(i => window.__bb.tapButton(i), id), `a button ${id}`).toBe(true); await frames(page); };
const settings = page => page.evaluate(() => window.__bb.audio.settings);
const open = async page => { await page.evaluate(() => window.__bb.openSettings()); await frames(page); };
// a pad button pressed and released (the pad's first poll fires no buttons, so a released pad is polled first)
async function padPress(page, k) {
  await page.evaluate(() => { window.__pads = [window.__pad(0)]; });
  await frames(page);
  await page.evaluate(b => { window.__pads = [window.__pad(0, [b])]; }, k);
  await frames(page);
  await page.evaluate(() => { window.__pads = [window.__pad(0)]; });
  await frames(page);
}
// a real Back: history.back(), then wait for the popstate to be handled (as tests/back.spec.js)
async function systemBack(page) {
  await page.evaluate(() => { window.__popped = false; window.addEventListener("popstate", () => setTimeout(() => { window.__popped = true; }, 0), { once: true }); history.back(); });
  await page.waitForFunction(() => window.__popped === true);
  await frames(page);
}

test("AC 1: the corner is language, music, sound, settings — the gear the rightmost, as big as the sound icon", async ({ page }) => {
  const errors = await openGame(page);
  await frames(page);
  const r = Object.fromEntries((await rects(page)).filter(q => q.id.startsWith("home:")).map(q => [q.id, q]));
  const order = ["home:lang", "home:music", "home:sound", "home:settings"];
  for (const id of order) expect(r[id], id).toBeTruthy();
  expect(order.map(id => r[id].x), "left to right").toEqual([...order.map(id => r[id].x)].sort((a, b) => a - b));
  expect([r["home:settings"].w, r["home:settings"].h], "the sound icon's size").toEqual([r["home:sound"].w, r["home:sound"].h]);
  expect(r["home:settings"].text, "its test text").toBe("Settings");
  expect(Math.abs(r["home:settings"].y - r["home:sound"].y), "on one line").toBeLessThan(1);
  for (const l of LANGS) expect(await page.evaluate(([l]) => { window.__bb.setLang(l); return window.__bb.I18N[l].settings; }, [l]), `settings in ${l}`).toMatch(/\S/);
  expect(errors).toEqual([]);
});

test("AC 1b: the music icon's disc has the beige of the sound icon's badge (one LOOK colour, sampled from the picture)", async ({ page }) => {
  const errors = await openGame(page);
  await frames(page);
  const badge = await page.evaluate(() => window.__bb.CFG.MENU_LOOK.badge), hex = n => [1, 3, 5].map(i => parseInt(n.slice(i, i + 2), 16));
  // the modal opaque colour of ui_sound_on is the badge (what the colour was sampled from)
  const sharp = require("sharp"), { data } = await sharp(path.join(ROOT, "assets", "ui_sound_on.webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const count = new Map();
  for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250) { const k = [data[i], data[i + 1], data[i + 2]].map(v => v >> 3).join(); count.set(k, (count.get(k) || 0) + 1); }
  const modal = [...count.entries()].sort((a, b) => b[1] - a[1])[0][0].split(",").map(v => v * 8 + 4);
  expect(Math.max(...hex(badge).map((v, i) => Math.abs(v - modal[i]))), "the LOOK colour is the picture's beige").toBeLessThan(12);
  // the music button's disc, drawn: most of the disc round the note is that beige
  const m = await rect(page, "home:music"), dm = Math.min(m.w, m.h);
  const shot = await page.screenshot({ clip: { x: m.x, y: m.y, width: m.w, height: m.h } });
  const px = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
  let inDisc = 0, beige = 0;
  for (let y = 0; y < px.info.height; y++) for (let x = 0; x < px.info.width; x++) {
    const dx = x - px.info.width / 2, dy = y - px.info.height / 2;
    if (Math.hypot(dx, dy) > dm * 0.5 * 0.96) continue;
    inDisc++;
    const o = (y * px.info.width + x) * px.info.channels;
    if (hex(badge).every((v, i) => Math.abs(v - px.data[o + i]) < 10)) beige++;
  }
  expect(beige / inDisc, "the share of the disc that is the badge colour").toBeGreaterThan(0.35);
  expect(errors).toEqual([]);
});

test("AC 1: the gear opens Settings by a tap, by the G key and by the pad's Back button", async ({ page }) => {
  const errors = await openGame(page);
  await stubPads(page);
  await frames(page);
  const g = await rect(page, "home:settings");
  await page.mouse.click(g.x + g.w / 2, g.y + g.h / 2);
  await frames(page);
  expect(await mode(page), "a tap").toBe("settings");
  expect(await page.evaluate(() => window.__bb.settingsInfo), "the screen is drawn").toBeTruthy();
  await page.keyboard.press("Escape"); await frames(page);
  expect(await mode(page)).toBe("home");
  await page.keyboard.press("KeyG"); await frames(page);
  expect(await mode(page), "the G key").toBe("settings");
  await page.keyboard.press("Escape"); await frames(page);
  await padPress(page, await page.evaluate(() => window.__bb.CFG.PAD_SETTINGS));
  expect(await mode(page), "the pad").toBe("settings");
  expect(await page.evaluate(() => window.__bb.CFG.PAD_SETTINGS), "not Play's button").not.toBe(9);
  expect(errors).toEqual([]);
});

test("AC 4: Picture, Music, Sounds and Language are chips — every choice applies and is saved at once, and is still there after a reload", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page, { quality: null });   // (no pinned tier: the choice is saved)
  await open(page);
  const chosen = async () => (await rects(page)).filter(r => r.id.startsWith("settings:") && r.on).map(r => r.id);
  expect(await chosen(), "the start: auto, music and sounds on, English").toEqual(["settings:quality:auto", "settings:music:on", "settings:sounds:on", "settings:lang:en"]);
  expect(await ids(page, "settings:quality:"), "the picture chips").toEqual(["settings:quality:auto", "settings:quality:high", "settings:quality:medium", "settings:quality:low"]);
  expect((await rect(page, "settings:quality:auto")).text, "the chosen chip says ✓").toMatch(/^✓ /);
  for (const m of ["high", "medium", "low", "auto"]) {
    await tap(page, "settings:quality:" + m);
    expect(await page.evaluate(() => window.__bb.quality.mode), m).toBe(m);
    expect((await storedSave(page)).quality, `${m} saved`).toBe(m);
    expect((await chosen())[0]).toBe("settings:quality:" + m);
  }
  await tap(page, "settings:quality:medium");
  await tap(page, "settings:music:off");
  expect(await settings(page)).toEqual({ music: false, sfx: true });
  await tap(page, "settings:sounds:off");
  expect(await settings(page)).toEqual({ music: false, sfx: false });
  expect((await storedSave(page)).settings, "saved").toEqual({ music: false, sfx: false });
  await tap(page, "settings:music:on");
  expect(await settings(page), "On again").toEqual({ music: true, sfx: false });
  await tap(page, "settings:lang:ru");
  expect(await page.evaluate(() => window.__bb.lang)).toBe("ru");
  expect((await storedSave(page)).lang).toBe("ru");
  expect((await rect(page, "settings:back")).text, "the screen is in Russian at once").toBe("◀ Главная");
  expect(await chosen(), "what is chosen").toEqual(["settings:quality:medium", "settings:music:on", "settings:sounds:off", "settings:lang:ru"]);
  await reloadGame(page);
  await open(page);
  expect(await chosen(), "after a reload").toEqual(["settings:quality:medium", "settings:music:on", "settings:sounds:off", "settings:lang:ru"]);
  expect(await page.evaluate(() => window.__bb.quality.mode)).toBe("medium");
  expect(errors).toEqual([]);
});

test("AC 4: the Picture row's line says what is in use, and 'simplified for smooth play' when auto is below high", async ({ page }) => {
  await page.addInitScript(() => { window.__bbProbeMs = 15; });   // the start probe says medium
  const errors = await openGame(page, { quality: null });
  const now = async () => (await page.evaluate(() => window.__bb.hudRects)).find(r => r.id === "settings:now")?.text;
  await open(page);
  expect(await now(), "auto at medium").toBe("Now: Medium · simplified for smooth play");
  await tap(page, "settings:quality:high");
  expect(await now(), "a tier by hand").toBe("Now: High");
  await tap(page, "settings:quality:medium");
  expect(await now(), "medium by hand: nothing was simplified").toBe("Now: Medium");
  await page.evaluate(() => { window.__bbProbeMs = 3; });
  await tap(page, "settings:quality:auto");
  expect(await now(), "auto at high").toBe("Now: High");
  expect(errors).toEqual([]);
});

test("AC 5: the Full game box — a button until the game is owned, then a ✓ line and no button", async ({ page }) => {
  const errors = await openGame(page);
  await open(page);
  expect(await ids(page, "settings:full"), "not owned: the button").toEqual(["settings:full"]);
  const line = async () => (await page.evaluate(() => window.__bb.hudRects)).find(r => r.id === "settings:fullLine")?.text;
  expect(await line()).toBe("All worlds and levels, forever");
  await tap(page, "settings:full");
  expect(await page.evaluate(() => [!!document.getElementById("fullgame"), !!document.getElementById("gate")]), "the child's card (no price), not the gate").toEqual([true, false]);
  await page.click("#fullgame [data-act=close]");
  try {
    await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = true; window.__bb.entitlement.set("full", "test"); });
    await frames(page);
    expect(await ids(page, "settings:full"), "owned: no button").toEqual([]);
    expect(await line()).toMatch(/^✓ /);
    expect(await page.evaluate(() => window.__bb.settingsInfo.owned)).toBe(true);
  } finally { await page.evaluate(() => { window.__bb.CFG.MONETIZATION.enforce = false; }); }
  expect(errors).toEqual([]);
});

test("AC 4 / 6: nothing on Settings asks the gate but 'For grown-ups → Open', which opens the grown-ups page after it", async ({ page }) => {
  const errors = await openGame(page, { quality: null });
  await open(page);
  const gate = () => page.evaluate(() => !!document.getElementById("gate"));
  for (const id of await ids(page, "settings:")) {
    if (id === "settings:back" || id === "settings:grown" || id === "settings:full") continue;
    await tap(page, id);
    expect(await gate(), `${id} asked the gate`).toBe(false);
  }
  expect(await mode(page), "still Settings").toBe("settings");
  expect((await rect(page, "settings:grown")).text, "the grown-ups button says Open (the chip loop above left the game in Russian)").toBe(await page.evaluate(() => window.__bb.I18N.ru.settingsOpen));
  await tap(page, "settings:grown");
  expect(await gate(), "Open asks the gate").toBe(true);
  expect(await mode(page), "and shows nothing before it").toBe("settings");
  await page.evaluate(() => { const g = window.__bb.grownUps.gate, want = g.a * g.b; [...document.querySelectorAll("#gate button[data-act=answer]")].find(b => Number(b.textContent) === want).click(); });
  expect(await mode(page), "the right answer opens the grown-ups screen").toBe("grownups");
  expect(errors).toEqual([]);
});

test("AC 3: Escape, the pad's B and the system Back go from Settings to the home screen", async ({ page }) => {
  const errors = await openGame(page);
  await stubPads(page);
  await frames(page);
  await page.keyboard.press("Shift");   // (the first key puts the history guard on: tests/back.spec.js)
  await open(page);
  await page.keyboard.press("Escape"); await frames(page);
  expect(await mode(page), "Escape").toBe("home");
  await open(page);
  await padPress(page, 1);
  expect(await mode(page), "pad B").toBe("home");
  await open(page);
  await systemBack(page);
  expect(await mode(page), "the system Back").toBe("home");
  expect(await page.evaluate(() => !!document.getElementById("leave")), "Back from Settings is no 'Leave the game?'").toBe(false);
  await open(page);
  await tap(page, "settings:back");
  expect(await mode(page), "the ◀ Home button").toBe("home");
  expect(errors).toEqual([]);
});

test("AC 11: the arrows and the pad move a ring over the chips and buttons; Enter and A press the ringed one", async ({ page }) => {
  const errors = await openGame(page, { quality: null });
  await stubPads(page);
  await frames(page);
  await open(page);
  const info = () => page.evaluate(() => window.__bb.settingsInfo);
  const ringOn = async () => { const i = await info(), list = await ids(page, "settings:"); return i.ring ? list[i.focus] : null; };
  expect(await ringOn(), "no ring until a key").toBe(null);
  await page.keyboard.press("Enter"); await frames(page);
  expect(await mode(page), "Enter with no ring presses nothing").toBe("settings");
  await page.keyboard.press("ArrowRight"); await frames(page);
  expect(await ringOn(), "the ring starts on the first button").toBe("settings:back");
  const list = await ids(page, "settings:"), music = list.indexOf("settings:music:off");
  for (let i = 0; i < music; i++) await page.keyboard.press("ArrowRight");
  await frames(page);
  expect(await ringOn()).toBe("settings:music:off");
  await page.keyboard.press("Enter"); await frames(page);
  expect(await settings(page), "Enter presses the ringed chip").toMatchObject({ music: false });
  expect(await ringOn(), "and the ring stays for the next choice").toBe("settings:music:off");
  await page.keyboard.press("ArrowLeft"); await page.keyboard.press("ArrowLeft"); await frames(page);
  expect(await ringOn()).toBe("settings:quality:low");
  await padPress(page, 15); expect(await ringOn(), "the D-pad right moves it").toBe("settings:music:on");
  await padPress(page, 0);
  expect(await settings(page), "A presses it").toMatchObject({ music: true });
  await padPress(page, 14); await padPress(page, 14);
  expect(await ringOn(), "the D-pad left").toBe("settings:quality:medium");
  // a tap hides the ring
  await tap(page, "settings:sounds:off");
  expect(await ringOn(), "a tap hides the ring").toBe(null);
  expect(errors).toEqual([]);
});

// SPEC-075 AC 10 (and BACKLOG 2.5 of the SPEC-057 review: a card's exit is its [data-back]): Back goes one step at a time — a DOM card over the grown-ups screen → the screen → Settings → home — by Escape, the pad's B and the system Back
test("AC 10: Escape, the pad's B and the system Back go card → grown-ups screen → Settings → home", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await openGame(page);
  await stubPads(page);
  await frames(page);
  await page.keyboard.press("Shift");   // (the first key puts the history guard on: tests/back.spec.js)
  const where = () => page.evaluate(() => [window.__bb.mode, !!document.getElementById("grownups"), !!document.getElementById("leave")]);
  for (const [name, back] of [["Escape", () => page.keyboard.press("Escape").then(() => frames(page))], ["pad B", () => padPress(page, 1)], ["system Back", () => systemBack(page)]]) {
    await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.openSettings(); });
    await frames(page);
    await tap(page, "settings:grown");
    await page.evaluate(() => { const g = window.__bb.grownUps.gate, want = g.a * g.b; [...document.querySelectorAll("#gate button[data-act=answer]")].find(b => Number(b.textContent) === want).click(); });
    await page.waitForFunction(() => window.__bb.mode === "grownups" && window.__bb.buttonRects.some(b => b.id === "grownups:copy"));
    for (const card of ["grownups:copy", "grownups:restore"]) {   // the code card and the list of copies: both close by Back
      await tap(page, card);
      await page.waitForSelector("#grownups");
      expect(await where(), `${name}: the card is over the screen`).toEqual(["grownups", true, false]);
      await back();
      expect(await where(), `${name}: the card closes, the screen stays`).toEqual(["grownups", false, false]);
    }
    await back();
    expect(await where(), `${name}: the screen goes back to Settings`).toEqual(["settings", false, false]);
    await back();
    expect(await where(), `${name}: Settings goes home, with no Leave dialog`).toEqual(["home", false, false]);
  }
  expect(errors).toEqual([]);
});
