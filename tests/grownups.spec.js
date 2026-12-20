// SPEC-025 phase 2 / SPEC-075: the "For grown-ups" screen and the reset. SPEC-075: the screen is on the canvas (mode "grownups", reached from Settings through the gate; its buttons are the ids "grownups:…"); what needs a
// selectable text area or a question — the code, the copies, the log, the reset and erase questions, the Full game section — is a DOM card over it (#grownups, its buttons data-act="…"); a card's Back closes it.
// - AC 6: one parentGate(onPass) guards every adult-only action — a multiplication in words, CFG.GATE_ANSWERS answers, a new
//   question after a wrong answer; the screen is reached from Settings.
// - AC 6b: "Reset progress" never from one gesture (resetCancel on the armed button, a separate resetConfirm elsewhere that ignores
//   taps for CFG.RESET_CONFIRM_DELAY s); bebebe-save-before-reset and undo; the migration record survives a reset; erase all data.
//   SPEC-033 AC 10: the reset button lives on the grown-ups page (behind the gate), next to undo — no longer on the Progress page.
// - AC 6c: the parents' code — base64url(JSON) + checksum with version; import through the normal schema, importConfirm, a snapshot
//   first; codeBad / codeTooNew; copy to the clipboard with a selectable-text fallback.
// - AC 4: restoring an older copy (the session copy) from the page.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const { LANGS, answerGate, openGame, padPress, reloadGame, frames, storedSave, putOldSave, stubPads } = require("./helpers");

const SRC = path.join(__dirname, "..", "src", "client", "ui", "grownups.js"), SCREEN_SRC = path.join(__dirname, "..", "src", "client", "ui", "grownups-screen.js");
const openPage = async page => {
  await page.evaluate(() => { window.__bb.mode = "settings"; window.__bb.grownUps.open(); });
  await answerGate(page);
  await page.waitForFunction(() => window.__bb.mode === "grownups" && window.__bb.buttonRects.some(b => b.id === "grownups:back"));
};
// the buttons of the screen (canvas) by the names the page had; the others are the DOM cards' (data-act)
const SCREEN_BUTTONS = { copyCode: "grownups:copy", pasteCode: "grownups:paste", restoreCopy: "grownups:restore", resetProgress: "grownups:reset", undoReset: "grownups:undo", eraseAll: "grownups:erase", errorLog: "grownups:log", privacy: "grownups:privacy" };
const tapScreen = async (page, id) => { await page.waitForFunction(i => window.__bb.buttonRects.some(b => b.id === i), id); expect(await page.evaluate(i => window.__bb.tapButton(i), id), id).toBe(true); };
const pageAct = (page, act) => (SCREEN_BUTTONS[act] ? tapScreen(page, SCREEN_BUTTONS[act]) : page.click(`#grownups [data-act="${act}"]`));
const screenIds = page => page.evaluate(() => window.__bb.buttonRects.map(b => b.id).filter(id => id.startsWith("grownups:")));
const onScreen = page => page.evaluate(() => [window.__bb.mode, !!document.getElementById("grownups")]);   // the screen, and whether a DOM card is over it
const bebebeKeys = page => page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("bebebe-")).sort());
// a click on a canvas button of this frame (its centre), as a finger would
async function clickButton(page, id) {
  const at = await page.evaluate(k => {
    const q = window.__bb.buttonRects.find(r => r.id === k), c = document.getElementById("game").getBoundingClientRect(), u = window.__bb.uiSize;
    return q && { x: c.left + (q.x + q.w / 2) * c.width / u.w, y: c.top + (q.y + q.h / 2) * c.height / u.h };
  }, id);
  if (!at) throw new Error("no button " + id);
  await page.mouse.click(at.x, at.y);
}

// ---------- AC 6: the gate ----------
test("the gate: a multiplication in words, four answers; wrong → a new question; right → the screen", async ({ page }) => {
  const errors = await openGame(page, { lang: "es" });
  await page.evaluate(() => { window.__bb.mode = "story"; window.__bb.grownUps.open(); });
  const g1 = await page.evaluate(() => ({ g: window.__bb.grownUps.gate, text: document.querySelector("#gate").textContent, n: document.querySelectorAll("#gate button[data-act=answer]").length, C: [window.__bb.CFG.GATE_MIN, window.__bb.CFG.GATE_MAX, window.__bb.CFG.GATE_ANSWERS], words: window.__bb.I18N.es.numberWords }));
  expect(g1.C).toEqual([3, 9, 4]);
  expect(g1.n).toBe(4);
  expect(g1.g.answers).toContain(g1.g.a * g1.g.b);
  expect(new Set(g1.g.answers).size, "four different answers").toBe(4);
  expect(g1.text).toContain(`Para adultos: ¿cuánto es ${g1.words[g1.g.a - 3]} por ${g1.words[g1.g.b - 3]}?`);
  expect(await page.evaluate(() => window.__bb.mode), "no grown-ups screen before the answer").toBe("story");
  // the wait after a wrong answer is short here (the guessing test has the real 3 s); restored below
  const wait0 = await page.evaluate(() => { const w = window.__bb.CFG.GATE_WRONG_WAIT; window.__bb.CFG.GATE_WRONG_WAIT = 0.05; return w; });
  await answerGate(page, false);
  const g2 = await page.evaluate(() => ({ g: window.__bb.grownUps.gate, text: document.querySelector("#gate").textContent }));
  expect(g2.text, "the wrong-answer note").toContain("No es así. Probá con esta otra");
  expect(g2.g, "a new question object").not.toBe(null);
  expect(await page.evaluate(() => window.__bb.mode)).toBe("story");
  await page.waitForFunction(() => [...document.querySelectorAll("#gate button[data-act=answer]")].every(b => !b.disabled));
  await page.evaluate(w => { window.__bb.CFG.GATE_WRONG_WAIT = w; }, wait0);
  await answerGate(page, true);
  await page.waitForFunction(() => window.__bb.mode === "grownups");
  expect(await page.evaluate(() => window.__bb.grownUps.gate)).toBe(null);
  // SPEC-025 AC 12: the screen shows the game version (package.json = the game-version meta of index.html) with the module set's hash
  const pkgVersion = JSON.parse(require("fs").readFileSync(require("path").join(__dirname, "..", "package.json"), "utf8")).version;
  const srcHash = await page.evaluate(() => document.querySelector("meta[name=src-hash]").content);
  await page.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "grownups:version"));
  expect(await page.evaluate(() => window.__bb.hudRects.find(r => r.id === "grownups:version").text)).toBe(`Versión: ${pkgVersion}+${srcHash}`);
  // ✕ closes a gate without opening anything (Back leaves the screen first: the gate is asked once on entering, not again on the screen)
  await page.evaluate(() => { window.__bb.goBack(); });
  expect(await page.evaluate(() => window.__bb.mode), "Back: Settings").toBe("settings");
  await page.evaluate(() => { window.__bb.grownUps.open(); });
  await page.click("#gate [data-act=close]");
  expect(await page.evaluate(() => [!!document.getElementById("gate"), window.__bb.mode])).toEqual([false, "settings"]);
  expect(errors).toEqual([]);
});

// SPEC-075 AC 2 / 6: How to play has no For grown-ups button any more — the one entrance is Settings → For grown-ups, which opens the gate
test("the one entrance to the grown-ups screen is Settings → For grown-ups: it opens the gate; How to play has no such button", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.openStory("began", "home"); });
  await frames(page);
  await page.evaluate(() => window.__bb.tapButton("story:rules"));
  await frames(page);
  expect(await page.evaluate(() => window.__bb.buttonRects.some(q => q.id === "story:grownups")), "no button on How to play").toBe(false);
  await page.evaluate(() => { window.__bb.openSettings(); });
  await frames(page);
  await clickButton(page, "settings:grown");
  expect(await page.evaluate(() => [!!window.__bb.grownUps.gate, window.__bb.mode])).toEqual([true, "settings"]);
  expect(errors).toEqual([]);
});

// SPEC-087 AC 3: the console cannot take a player past the gate (the app build already ignores the debug flags)
test("__bb.mode cannot open the grown-ups screen past the gate", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.mode = "settings"; window.__bb.mode = "grownups"; });
  await frames(page);
  expect(await page.evaluate(() => [window.__bb.mode, !!window.__bb.grownUps.gate]), "still on Settings, no gate opened by the setter").toEqual(["settings", false]);
  await page.evaluate(() => window.__bb.grownUps.open());
  await answerGate(page);
  await page.waitForFunction(() => window.__bb.mode === "grownups");
  expect(errors).toEqual([]);
});

// SPEC-075 AC 7: three boxes, each with the buttons that were on the page; the small line; Back goes to Settings; the old page and its quality view are gone
test("the grown-ups screen: three boxes with their buttons, the small line of version, Error log and Network panel; Back goes to Settings", async ({ page }) => {
  const errors = await openGame(page);
  await openPage(page);
  expect(await screenIds(page)).toEqual(["grownups:back", "grownups:copy", "grownups:paste", "grownups:restore", "grownups:reset", "grownups:privacy", "grownups:erase", "grownups:log", "grownups:net"]);
  const texts = await page.evaluate(() => Object.fromEntries(window.__bb.buttonRects.filter(b => b.id.startsWith("grownups:")).map(b => [b.id, b.text])));
  expect(texts).toMatchObject({ "grownups:copy": "Copy code", "grownups:paste": "Paste code", "grownups:restore": "Restore copy", "grownups:reset": "Reset all", "grownups:erase": "Erase all", "grownups:log": "Error log", "grownups:privacy": "Privacy", "grownups:net": "Network panel: off" });
  expect(await page.evaluate(() => window.__bb.hudRects.filter(r => /^grownups:(device|copies|erase)Title$/.test(r.id)).map(r => r.text)), "the boxes' titles").toEqual(["To another device", "Progress copies", "This device"]);
  expect(await page.evaluate(() => window.__bb.hudRects.filter(r => /Line$/.test(r.id) && r.id.startsWith("grownups:")).length), "a line in each box (a computer)").toBe(3);
  // no old page: no DOM card, no quality sub-view or flat row, and its words are retired
  expect(await onScreen(page)).toEqual(["grownups", false]);
  expect(await page.evaluate(() => window.__bb.LANGS.filter(l => ["quality", "qualityLine", "copyCode", "pasteCode", "undoReset", "musicOn", "soundsOn"].some(k => k in window.__bb.I18N[l])))).toEqual([]);
  await tapScreen(page, "grownups:back");
  expect(await page.evaluate(() => window.__bb.mode)).toBe("settings");
  expect(errors).toEqual([]);
});

// the texts of the screen fit in every language, on a computer and the two small phones (the audit checks the buttons; this the lines and the small line)
test.describe("the grown-ups screen's texts fit", () => {
  for (const [name, opts] of [["667×375", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }], ["640×360", { viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }], ["1280×720", { viewport: { width: 1280, height: 720 } }]]) {
    test(`in every language at ${name} (${name})`, async ({ browser }) => {
      test.setTimeout(120_000);
      const ctx = await browser.newContext(opts), page = await ctx.newPage();
      try {
        const errors = await openGame(page, { query: opts.isMobile ? "?phone=1" : "" });
        await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1.15; });
        const fits = async what => {
          for (const l of LANGS) {
            await page.evaluate(lang => window.__bb.setLang(lang), l);
            if (await page.evaluate(() => window.__bb.mode) !== "grownups") await openPage(page);   // (the gate: __bb.mode does not open the screen, SPEC-087)
            await frames(page);
            const r = await page.evaluate(() => { const b = window.__bb, card = b.cards[0]; return { cut: b.hudRects.filter(h => /…/.test(h.text || "")).map(h => h.text), over: b.textOverflows, shrunk: b.layoutShrunk,
              outside: [...b.hudRects, ...b.buttonRects].filter(h => h.id && h.id.startsWith("grownups:") && (h.x < card.x || h.x + h.w > card.x + card.w || h.y + h.h > card.y + card.h)).map(h => h.id) }; });
            expect([r.cut, r.over, r.shrunk, r.outside], `${l} at ${name}, ${what}`).toEqual([[], [], null, []]);
          }
        };
        await fits("no copy of a reset");
        await page.evaluate(() => window.__bb.resetProgress());                 // a real reset: its copy makes the Undo button appear
        await page.waitForFunction(() => window.__bb.save.info.copies.reset);
        await fits("with the Undo");
        await page.evaluate(() => { window.__bb.CFG.TEXT_TEST_SCALE = 1; });
        expect(errors).toEqual([]);
      } finally { await ctx.close(); }
    });
  }
});

// SPEC-086 AC 4: the Privacy button of the "This device" box opens a DOM card with the policy of src/i18n.js in the game's language: scrollable, the page's address as plain text (no link out of the app), a way out
test("the Privacy card shows the text in four languages and scrolls at 640×360", async ({ browser }) => {
  test.setTimeout(120_000);
  const { privacyDoc } = await import(require("url").pathToFileURL(path.join(__dirname, "..", "src", "i18n.js")).href);
  const ctx = await browser.newContext({ viewport: { width: 640, height: 360 }, hasTouch: true, isMobile: true }), page = await ctx.newPage();
  try {
    const errors = await openGame(page, { query: "?phone=1" });
    await stubPads(page);
    for (const l of LANGS) {
      await page.evaluate(lang => window.__bb.setLang(lang), l);
      if (await page.evaluate(() => window.__bb.mode) !== "grownups") await openPage(page);   // the gate: __bb.mode does not open the screen (SPEC-087)
      await frames(page);
      await tapScreen(page, "grownups:privacy");
      const doc = privacyDoc(l), got = await page.evaluate(() => {
        const card = document.getElementById("grownups"), text = card.querySelector(".legal-text"), r = e => e.getBoundingClientRect(), box = r(card.firstChild), ok = r(card.querySelector("[data-act=back]"));
        const before = text.scrollTop; text.scrollTop = text.scrollHeight;
        const last = text.lastElementChild;
        return { blocks: [...text.children].map(c => [c.className, c.textContent]), web: card.querySelector("[data-note=privacyWeb]")?.textContent, links: card.querySelectorAll("a").length,
          scrolls: text.scrollHeight > text.clientHeight, moved: text.scrollTop > before, lastShown: r(last).bottom <= r(text).bottom + 1, inside: box.top >= 0 && box.bottom <= innerHeight && ok.bottom <= innerHeight && ok.top >= box.top };
      });
      expect(got.blocks, `${l}: every heading and paragraph of the I18N text, in order`).toEqual(doc.sections.flatMap(s => [["h", s.h], ...s.p.map(p => ["p", p])]));
      expect(got.web, `${l}: the page's address as plain text`).toBe(await page.evaluate(([k, w]) => window.__bb.I18N[k].privacyWeb(w), [l, doc.web]));
      expect([got.links, got.scrolls, got.moved, got.lastShown, got.inside], `${l}: no link, it scrolls, the end is reachable, the card and its button stay on screen`).toEqual([0, true, true, true, true]);
      // SPEC-086: ↑ / ↓ scroll the text by about a line (a key reaches the card, not the game), and the D-pad does the same (hard rule 5: keyboard and gamepad)
      const top = () => page.evaluate(() => document.querySelector("#grownups .legal-text").scrollTop);
      await page.evaluate(() => { document.querySelector("#grownups .legal-text").scrollTop = 0; });
      const base = await top();
      await page.keyboard.press("ArrowDown");
      const down = await top();
      expect(down - base, `${l}: ArrowDown scrolls a line`).toBeGreaterThan(10);
      await page.keyboard.press("ArrowUp");
      expect(await top(), `${l}: ArrowUp scrolls back`).toBe(base);
      await padPress(page, 13);
      expect(await top(), `${l}: the D-pad down scrolls too`).toBeGreaterThan(base + 10);
      await padPress(page, 12);
      expect(await top(), `${l}: the D-pad up scrolls back`).toBe(base);
      await page.keyboard.press("Escape");   // the card's way out (cardCancel)
      expect(await onScreen(page), `${l}: back on the screen`).toEqual(["grownups", false]);
    }
    expect(errors).toEqual([]);
  } finally { await ctx.close(); }
});

test("Privacy is behind the gate: Settings has no such button, the gate comes first, and the card opens only on the grown-ups screen", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.openSettings(); });
  await frames(page);
  expect(await page.evaluate(() => window.__bb.buttonRects.some(b => /privacy/i.test(b.id))), "no Privacy button outside the grown-ups screen").toBe(false);
  await page.evaluate(() => { window.__bb.grownUps.open(); });
  expect(await page.evaluate(() => [!!window.__bb.grownUps.gate, window.__bb.mode, !!document.getElementById("grownups"), window.__bb.buttonRects.some(b => b.id === "grownups:privacy")]), "the gate, not the screen").toEqual([true, "settings", false, false]);
  await answerGate(page);
  await page.waitForFunction(() => window.__bb.mode === "grownups");
  await tapScreen(page, "grownups:privacy");
  expect(await page.evaluate(() => [window.__bb.mode, !!document.querySelector("#grownups .legal-text")])).toEqual(["grownups", true]);
  expect(errors).toEqual([]);
});

test("every adult action calls the gate", { tag: "@fast" }, () => {
  const src = fs.readFileSync(SRC, "utf8"), screen = fs.readFileSync(SCREEN_SRC, "utf8");
  // every button of the screen but Back, the network switch and Erase runs its action through adult(…) = parentGate (which passes at once on the screen: it was gated on entering)
  const adults = [...screen.matchAll(/id: ID \+ "(\w+)",[^}]*?act: adult\(/g)].map(m => m[1]), footer = [...screen.matchAll(/\{ id: "(\w+)", text: [^}]*?act: (adult|hide)\(/g)].map(m => `${m[1]}:${m[2]}`);
  expect(adults.sort(), "the screen's adult actions (SPEC-086: Privacy too)").toEqual(["copy", "paste", "privacy", "reset", "restore", "undo"].sort());
  expect(footer, "the small line: the log is an adult action, the network panel switch is not (SPEC-062: it only shows numbers)").toEqual(["log:adult", "net:hide"]);
  expect(screen).toMatch(/const adult = fn => hide\(\(\) => parentGate\(fn\)\);/);
  // review fix: erasing everything asks the gate again even on the screen (askGate, not the screen's pass)
  expect(screen).toMatch(/id: ID \+ "erase",[^}]*act: hide\(askErase\)/);
  expect(src).toMatch(/export const askErase = \(\) => askGate\(eraseQuestion, false\);/);
  expect(src, "the screen itself is behind the gate").toMatch(/export function openGrownUps\(\) \{ parentGate\(\(\) => \{[^\n]*setMode\("grownups"\)/);
  expect(src, "on the screen an action passes at once").toMatch(/if \(mode === "grownups"\) \{ onPass\(\); return; \}/);
  expect(fs.readFileSync(path.join(__dirname, "..", "src", "client", "ui", "online.js"), "utf8"), "the Share of a room's link asks the gate too (SPEC-056, docs/store/play-console.md)").toMatch(/mk\("online:share",[^\n]*\(\) => parentGate\(doShare\)\)/);
  expect(src, "no long-press or tap-count gate").not.toMatch(/pointerdown[^\n]*setTimeout|longPress|tapCount/);
});

// ---------- AC 6b: the reset ----------
test("reset: two taps 50 ms apart change nothing; the confirm works after the delay (grown-ups page, SPEC-033 AC 10)", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 345; b.progress.worlds.park.unlocked = 5; Object.assign(b.progress.inv, { kisses: 4 }); b.progress.upgrades.fastFeet = 2; b.mode = "story"; });
  const state = () => page.evaluate(() => [window.__bb.progress.coins, window.__bb.progress.worlds.park.unlocked]);
  const acts = () => page.evaluate(() => [...document.querySelectorAll("#grownups button")].map(b => b.dataset.act));
  // the shipped delay; the delay is wall clock (progress.js resetConfirmReady): the taps "within the delay" run with a long one,
  // and the real reset below with the shipped one again
  expect(await page.evaluate(() => window.__bb.CFG.RESET_CONFIRM_DELAY)).toBe(0.8);
  await page.evaluate(() => { window.__bb.CFG.RESET_CONFIRM_DELAY = 60; });
  await openPage(page);
  expect(await screenIds(page), "Reset progress is on the grown-ups screen").toContain("grownups:reset");
  // a double tap: the reset button, then 50 ms later where the confirm appears (another view of the page)
  await pageAct(page, "resetProgress");
  expect(await acts(), "the confirm is elsewhere: Yes, erase everything / No, keep it").toEqual(["resetYes", "resetNo"]);
  await page.waitForTimeout(50);
  await pageAct(page, "resetYes");
  expect(await state(), "a tap on the confirm within the delay").toEqual([345, 5]);
  expect(await acts(), "still asking").toEqual(["resetYes", "resetNo"]);
  // No, keep it: back to the page, nothing reset, the next arming starts the delay again
  await pageAct(page, "resetNo");
  expect(await onScreen(page), "back on the screen, the question card gone").toEqual(["grownups", false]);
  expect(await state()).toEqual([345, 5]);
  // the real reset: arm, then the confirm after CFG.RESET_CONFIRM_DELAY
  await page.evaluate(() => { window.__bb.CFG.RESET_CONFIRM_DELAY = 0.8; });
  await pageAct(page, "resetProgress");
  await page.waitForTimeout(850);
  await pageAct(page, "resetYes");
  await page.waitForFunction(() => window.__bb.progress.coins === 0);
  expect(await state()).toEqual([0, 1]);
  expect(await page.evaluate(() => { const b = window.__bb; return [b.progress.inv, b.progress.upgrades]; }), "fresh bag and upgrades").toEqual([{ mittens: 0, mega: 0, kisses: 0, rescues: 0 }, { fastFeet: 0, longItems: 0, quickHelp: 0 }]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-reset")).save.progress.coins), "the save before the reset").toBe(345);
  // back on the screen, with the undo right next to Reset progress
  await page.waitForFunction(() => window.__bb.buttonRects.some(b => b.id === "grownups:undo"));
  const a = await screenIds(page);
  expect(a.indexOf("grownups:undo"), "undo right after reset").toBe(a.indexOf("grownups:reset") + 1);
  await pageAct(page, "undoReset");
  await page.waitForFunction(() => window.__bb.progress.coins === 345);
  expect(await state(), "undo brings the progress back").toEqual([345, 5]);
  expect(errors).toEqual([]);
});

// SPEC-033 AC 13 (back.js): a system Back on the reset question presses "No, keep it" — disarmed, the grown-ups page stays; a confirm
// tapped after something disarmed it under the view asks again (the delay starts over) instead of resetting
test("reset: a system Back on the question = No, keep it; a disarmed confirm asks again", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 345; b.mode = "story"; });
  const acts = () => page.evaluate(() => [...document.querySelectorAll("#grownups button")].map(b => b.dataset.act));
  const armed = () => page.evaluate(async () => (await import("./src/client/state.js")).ui.resetArmed);   // the game's own instance (import map)
  const delay0 = await page.evaluate(() => window.__bb.CFG.RESET_CONFIRM_DELAY);
  await page.evaluate(() => { window.__bb.CFG.RESET_CONFIRM_DELAY = 60; });
  await openPage(page);
  await pageAct(page, "resetProgress");
  expect([await acts(), await armed()]).toEqual([["resetYes", "resetNo"], true]);
  await page.evaluate(() => { window.dispatchEvent(new PopStateEvent("popstate")); });   // the system Back
  expect([await onScreen(page), await armed(), await page.evaluate(() => window.__bb.progress.coins)], "back on the grown-ups screen, disarmed, nothing reset").toEqual([["grownups", false], false, 345]);
  expect(await page.evaluate(() => [window.__bb.mode, !!document.getElementById("leave")]), "the screen stays; no Leave dialog").toEqual(["grownups", false]);
  // disarmed under the open question (a screen change): the confirm asks again and re-arms, faded for the delay
  await pageAct(page, "resetProgress");
  await page.evaluate(() => { window.__bb.shopTab = "items"; });
  expect(await armed(), "disarmed under the view").toBe(false);
  await pageAct(page, "resetYes");
  expect([await acts(), await armed(), await page.evaluate(() => window.__bb.progress.coins)], "asked again, armed again, nothing reset").toEqual([["resetYes", "resetNo"], true, 345]);
  expect(await page.evaluate(() => document.querySelector("#grownups [data-act=resetYes]").style.opacity), "the delay starts over").toBe("0.5");
  await page.evaluate(() => { window.__bb.CFG.RESET_CONFIRM_DELAY = 0; });
  await pageAct(page, "resetYes");
  await page.waitForFunction(() => window.__bb.progress.coins === 0);
  await page.evaluate(d => { window.__bb.CFG.RESET_CONFIRM_DELAY = d; }, delay0);
  expect(errors).toEqual([]);
});

test("reset, play a level, undo: the old progress is back; the armed texts sure / sureShort are retired", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 120; b.progress.worlds.park.unlocked = 7; b.progress.worlds.park.won = { 1: true, 6: true }; b.save.queue(); });
  await page.evaluate(() => { window.__bb.resetProgress(); });
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); b.giveReward(true); b.mode = "story"; });
  await openPage(page);
  await pageAct(page, "undoReset");
  await page.waitForFunction(() => window.__bb.progress.coins === 120);
  expect(await page.evaluate(() => [window.__bb.progress.worlds.park.unlocked, window.__bb.level, window.__bb.save.info.copies.reset])).toEqual([7, 7, false]);
  await page.waitForFunction(() => !window.__bb.buttonRects.some(b => b.id === "grownups:undo"));
  expect(await screenIds(page), "undo offered only while the copy exists").not.toContain("grownups:undo");
  expect(await page.evaluate(() => window.__bb.LANGS.filter(l => "sure" in window.__bb.I18N[l] || "sureShort" in window.__bb.I18N[l]))).toEqual([]);
  expect(errors).toEqual([]);
});

test("reset, reload: still reset although bebebe-progress still holds the old progress (the migration record stays)", async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await putOldSave(page, { "bebebe-progress": { coins: 70, worlds: { park: { unlocked: 9, won: { 1: true } } } } });
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.coins)).toBe(70);
  await page.evaluate(() => { window.__bb.resetProgress(); });
  await reloadGame(page);
  expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.progress.worlds.park.unlocked, localStorage.getItem("bebebe-progress") !== null])).toEqual([0, 1, true]);
  expect(Object.keys((await storedSave(page)).migrated).length, "the migration record survives the reset").toBe(4);
  expect(errors).toEqual([]);
});

test("erase all data: every bebebe-* key goes, the old keys too; the game starts as on a new device", async ({ page }) => {
  const errors = await openGame(page, { intro: true });
  await page.waitForFunction(() => window.__bb.mode === "scene", null, { timeout: 30_000 });
  await page.evaluate(() => { window.__bb.sceneSkip(); });
  await putOldSave(page, { "bebebe-progress": { coins: 70 }, "bebebe-names": { p1: "Ana" }, "bebebe-place": "x", "bebebe-skins": "y" });
  await reloadGame(page);
  await page.evaluate(() => { localStorage.setItem("bebebe-future-key", "z"); window.__bb.reportError(new Error("test: for the log")); });
  await page.evaluate(() => { document.getElementById("oops")?.querySelector("button")?.click(); });
  expect((await bebebeKeys(page)).length).toBeGreaterThan(5);
  await openPage(page);
  await pageAct(page, "eraseAll");
  await answerGate(page);                                               // review fix: erase all asks the gate again
  await Promise.all([page.waitForEvent("load"), pageAct(page, "eraseYes")]);
  await page.waitForFunction(() => window.__bbReady === true);
  // a new device again: SPEC-032's language screen first (English highlighted, Enter picks it), then the first-run comic
  await page.waitForFunction(() => window.__bb.mode === "lang", null, { timeout: 30_000 });
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => window.__bb.mode === "scene", null, { timeout: 30_000 });   // the first-run comic again
  const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, intro: window.__bb.progress.seen.intro, name: window.__bb.names.p1,
    keys: Object.keys(localStorage).filter(k => k.startsWith("bebebe-") && k !== "bebebe-save-backup").sort() }));   // the new game's own save (and its backup)
  expect(r).toEqual({ coins: 0, intro: false, name: "Player 1", keys: ["bebebe-save"] });
  expect(errors.filter(e => !e.includes("test: for the log"))).toEqual([]);
});

// the grown-ups page → Erase all data → the gate answered: the question "Erase?" is up
async function askErase(page) { await openPage(page); await pageAct(page, "eraseAll"); await answerGate(page); }
// SPEC-107 (S5): a store that keeps the save after the erase (a silent or failing store) is told, not reloaded as if it were empty
test("erase all data: a store that keeps the save says so and asks again, with no reload; once the store lets go it reloads", async ({ page }) => {
  await page.addInitScript(() => {
    const store = {};
    window.__stuck = true; sessionStorage.setItem("loads", String((Number(sessionStorage.getItem("loads")) || 0) + 1));
    window.__bbSaveBackend = {
      get: k => Promise.resolve(k in store ? store[k] : null),
      set: (k, v) => { store[k] = v; return Promise.resolve(true); },
      remove: k => { if (window.__stuck && k === "bebebe-save") return Promise.resolve(false); delete store[k]; return Promise.resolve(true); },
      keys: () => Promise.resolve(Object.keys(store))
    };
  });
  const errors = await openGame(page);
  await askErase(page);
  await pageAct(page, "eraseYes");
  await page.waitForFunction(() => /Erasing did not work/.test(document.getElementById("grownups")?.textContent || ""));
  expect(await page.evaluate(() => sessionStorage.getItem("loads")), "no reload").toBe("1");
  expect(await page.evaluate(() => [...document.querySelectorAll("#grownups button")].map(b => b.dataset.act)), "the question again").toEqual(["eraseYes", "eraseNo"]);
  await page.evaluate(() => { window.__stuck = false; });
  await Promise.all([page.waitForEvent("load"), pageAct(page, "eraseYes")]);
  expect(errors).toEqual([]);
});

// a store that cannot be read and writes nothing (blocked storage, a dead plugin): there is nothing to keep, so the erase is done and the page reloads, not asks for ever
test("erase all data: a store that cannot be read, where this session saves nothing, counts as erased", async ({ page }) => {
  await page.addInitScript(() => {
    window.__bbSaveBackend = { sync: true, get: () => Promise.resolve(undefined), set: () => Promise.resolve(false), remove: () => Promise.resolve(false), keys: () => Promise.resolve([]) };
  });
  const errors = await openGame(page);
  expect(await page.evaluate(() => window.__bb.save.info.saveOff), "saving is off").toBe(true);
  await askErase(page);
  await Promise.all([page.waitForEvent("load"), pageAct(page, "eraseYes")]);
  void errors;
});

// ---------- AC 6c: the parents' code ----------
test("the code: copy → change → paste → confirm → the progress of the code; a snapshot first; the code carries the version", async ({ page }) => {
  await page.addInitScript(() => { navigator.clipboard.writeText = t => { window.__copied = t; return Promise.resolve(); }; });
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 222; b.progress.worlds.park.unlocked = 6; b.setName("p1", "Lía"); b.save.queue(); });
  await openPage(page);
  await pageAct(page, "copyCode");
  await page.waitForSelector("#grownups [data-note=codeCopied]");
  const code = await page.evaluate(() => window.__copied);
  expect(await page.inputValue("#code-text"), "the selectable-text fallback holds the code").toBe(code);
  expect(code).toMatch(/^BB1\.[A-Za-z0-9_-]+\.[0-9a-f]{8}$/);
  const json = Buffer.from(code.split(".")[1], "base64url").toString("utf8");
  expect(JSON.parse(json).version, "the code carries version").toBe(3);   // SPEC-076: 2 — the finds travel with it; SPEC-077: 3 — and the secrets
  expect(JSON.parse(json).migrated, "not this device's migration record").toBeUndefined();
  await pageAct(page, "back");
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 5; b.progress.worlds.park.unlocked = 1; b.setName("p1", ""); });
  await pageAct(page, "pasteCode");
  await page.fill("#code-text", "  " + code.slice(0, 40) + "\n" + code.slice(40) + "  ");   // pasted with spaces and a line break
  await pageAct(page, "importCode");
  expect(await page.textContent("#grownups")).toContain("Replace the progress on this device with the code?");
  await pageAct(page, "importYes");
  await page.waitForFunction(() => window.__bb.progress.coins === 222);
  expect(await page.evaluate(() => [window.__bb.progress.worlds.park.unlocked, window.__bb.names.p1, JSON.parse(localStorage.getItem("bebebe-save-before-import")).save.progress.coins])).toEqual([6, "Lía", 5]);
  expect(errors).toEqual([]);
});

test("the code: a broken one → codeBad, a newer one → codeTooNew, No keeps the progress, broken fields through the schema", async ({ page }) => {
  const errors = await openGame(page);
  const make = (page2, save) => page2.evaluate(s => {   // a code made the game's way from a save object
    const json = JSON.stringify(s), bin = [...new TextEncoder().encode(json)].map(c => String.fromCharCode(c)).join("");
    return `BB1.${btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}.${window.__bb.save.fingerprint(json)}`;
  }, save);
  const good = await page.evaluate(() => window.__bb.save.code());
  const r = await page.evaluate(([g, n, f]) => { const rc = window.__bb.save.readCode; return [rc(g), rc(g.slice(0, -3) + "zzz"), rc(g.replace("BB1.", "BB1.x")), rc("hello"), rc(""), rc(n), rc(f)]; },
    [good, await make(page, { version: 4, progress: {} }), await make(page, { version: 1, progress: "x" })]);
  expect(r.map(q => q.error)).toEqual([null, "codeBad", "codeBad", "codeBad", "codeBad", "codeTooNew", "codeBad"]);
  await openPage(page);
  for (const [code, text] of [[good.slice(0, -2), "This code doesn't work. Check it and try again"], [await make(page, { version: 4, progress: {} }), "This code is from a newer version of the game"]]) {
    await pageAct(page, "pasteCode");
    await page.fill("#code-text", code);
    await pageAct(page, "importCode");
    expect(await page.textContent("#grownups")).toContain(text);
    await pageAct(page, "back");
  }
  // No: nothing changes
  await page.evaluate(() => { window.__bb.progress.coins = 9; });
  await pageAct(page, "pasteCode");
  await page.fill("#code-text", await make(page, { version: 1, progress: { coins: 50 } }));
  await pageAct(page, "importCode");
  await pageAct(page, "importNo");
  expect(await page.evaluate(() => window.__bb.progress.coins)).toBe(9);
  // AC 3d through a code: broken fields defaulted by the schema
  await pageAct(page, "pasteCode");
  await page.fill("#code-text", await make(page, { version: 1, progress: { coins: -4, inv: { mittens: 1e9, kisses: "x" }, equip: ["mega", "rocket"], owned: { hats: ["crown", 5] }, seen: "no" } }));
  await pageAct(page, "importCode");
  await pageAct(page, "importYes");
  const p = await page.evaluate(() => JSON.parse(JSON.stringify(window.__bb.progress)));
  expect([p.coins, p.inv.mittens, p.inv.kisses, p.equip, p.owned.hats, p.seen.intro]).toEqual([0, 9999, 0, ["mega", "none"], ["crown"], false]);
  expect(errors).toEqual([]);
});

test("the code: a save the loader refuses → the 'doesn't work' note, the progress stays (SPEC-066)", async ({ page }) => {
  const errors = await openGame(page);
  const code = await page.evaluate(() => window.__bb.save.code());
  await page.evaluate(() => { window.__bb.progress.coins = 9; });
  await openPage(page);
  await pageAct(page, "pasteCode");
  await page.fill("#code-text", code);
  await pageAct(page, "importCode");
  // the next write of <html lang> throws once: the loader fails half way
  await page.evaluate(() => { const d = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "lang"); let armed = true; Object.defineProperty(HTMLElement.prototype, "lang", { ...d, set(v) { if (armed) { armed = false; throw new Error("test fault"); } d.set.call(this, v); } }); });
  await pageAct(page, "importYes");
  expect(await page.textContent("#grownups")).toContain("This code doesn't work. Check it and try again");
  expect(await page.evaluate(() => [window.__bb.progress.coins, window.__bb.save.info.noSave])).toEqual([9, false]);
  expect(errors.filter(e => !e.includes("test fault")), "no other page error").toEqual([]);
});

// ---------- AC 4 / AC 7: restore an older copy, the error log ----------
test("a valid save with all worlds reset by a bug: restored from the session copy on the grown-ups page", async ({ page }) => {
  const errors = await openGame(page);
  const good = { version: 1, progress: { coins: 300, worlds: { park: { unlocked: 12, stars: { 1: 3 }, won: { 1: true } } } }, lang: "en" };
  const bug = { version: 1, progress: { coins: 300 }, lang: "en" };
  await page.evaluate(([g, b]) => {
    localStorage.clear(); localStorage.setItem("bb-test-init", "1");
    localStorage.setItem("bebebe-save", JSON.stringify(b)); localStorage.setItem("bebebe-save-session", JSON.stringify({ at: Date.now(), save: g }));
  }, [good, bug]);
  await reloadGame(page);
  expect(await page.evaluate(() => window.__bb.progress.worlds.park.unlocked)).toBe(1);
  await openPage(page);
  await pageAct(page, "restoreCopy");
  await page.waitForSelector("#grownups [data-act='copy:session']");
  expect(await page.textContent("#grownups [data-act='copy:session']")).toMatch(/⭐ 3 · 🪙 300/);
  await page.click("#grownups [data-act='copy:session']");
  await page.waitForFunction(() => window.__bb.progress.worlds.park.unlocked === 12);
  expect(await page.evaluate(() => [window.__bb.level, (window.__bb.save.flush(), JSON.parse(localStorage.getItem("bebebe-save")).progress.worlds.park.unlocked)])).toEqual([12, 12]);
  expect(errors).toEqual([]);
});

test("the error log on the grown-ups page, with Copy", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.reportError(new Error("test: shown to grown-ups")); });
  await page.evaluate(() => { document.querySelector("#oops button").click(); });
  await openPage(page);
  await pageAct(page, "errorLog");
  expect(await page.inputValue("#code-text")).toContain("test: shown to grown-ups");
  expect(await page.textContent("#grownups [data-act=copyLog]")).toBe("Copy");
  expect(errors.filter(e => !e.includes("test: shown to grown-ups"))).toEqual([]);
});

// ---------- review fixes ----------
test("guessing never passes the gate: random taps after a wrong answer and pad A / Enter mashing never open the page", async ({ page }) => {
  const errors = await openGame(page);
  expect(await page.evaluate(() => window.__bb.CFG.GATE_WRONG_WAIT)).toBe(3);
  await page.evaluate(() => { window.__bb.mode = "story"; window.__bb.grownUps.open(); });
  await answerGate(page, false);                                          // one wrong answer: the new question ignores taps for 3 s
  const t0 = Date.now();
  while (Date.now() - t0 < 2500) {                                     // random answer buttons, as fast as a child taps
    await page.evaluate(() => { const bs = [...document.querySelectorAll("#gate button[data-act=answer]")]; if (bs.length) bs[Math.floor(Math.random() * bs.length)].click(); });
    await page.waitForTimeout(60);
  }
  expect(await page.evaluate(() => [window.__bb.mode === "grownups", !!document.getElementById("gate")]), "taps ignored after a wrong answer").toEqual([false, true]);
  expect(await page.textContent("#gate"), "the new question keeps the wrong-answer note").toContain("Not quite. Here is another one");
  // mashing Enter (and the pad's A presses the same highlighted button): the highlight is on ✕ — the gate closes, no page
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => { window.__bb.grownUps.open(); });
    for (let k = 0; k < 6; k++) await page.keyboard.press("Enter");
    expect(await page.evaluate(() => [window.__bb.mode === "grownups", !!document.getElementById("gate")]), "Enter mashing").toEqual([false, false]);
  }
  await page.evaluate(() => { window.__pads = [{ index: 0, id: "pad", mapping: "standard", connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] }]; navigator.getGamepads = () => window.__pads; window.__bb.grownUps.open(); });
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => { window.__pads[0].buttons[0].pressed = true; }); await frames(page);
    await page.evaluate(() => { window.__pads[0].buttons[0].pressed = false; }); await frames(page);
  }
  expect(await page.evaluate(() => [window.__bb.mode === "grownups", !!document.getElementById("gate")]), "pad A mashing").toEqual([false, false]);
  await page.evaluate(() => { delete navigator.getGamepads; window.__bb.resetPads(); });
  expect(errors).toEqual([]);
});

test("erase all asks the gate again on the screen; Enter on its confirm keeps the data", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { window.__bb.progress.coins = 66; window.__bb.save.queue(); });
  await openPage(page);
  await pageAct(page, "eraseAll");
  expect(await page.evaluate(() => [!!window.__bb.grownUps.gate, window.__bb.mode]), "the gate again, the screen under it").toEqual([true, "grownups"]);
  await page.click("#gate [data-act=close]");                         // ✕ goes back to the screen
  expect(await page.evaluate(() => [!!window.__bb.grownUps.gate, window.__bb.mode])).toEqual([false, "grownups"]);
  await pageAct(page, "eraseAll");
  await answerGate(page);
  expect(await page.evaluate(() => document.activeElement && document.activeElement.dataset.act), "the confirm starts on No").toBe("eraseNo");
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [window.__bb.progress.coins, localStorage.getItem("bebebe-save") !== null, !!document.getElementById("grownups"), window.__bb.buttonRects.some(b => b.id === "grownups:copy")])).toEqual([66, true, false, true]);
  expect(errors).toEqual([]);
});

test("a second reset after a little play keeps the first undo snapshot; undo gives back the first progress", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.progress.coins = 500; b.progress.worlds.park.unlocked = 9; b.progress.worlds.park.stars = { 1: 3, 2: 3, 3: 2 }; b.progress.worlds.park.won = { 1: true, 2: true, 3: true }; b.save.queue(); });
  await page.evaluate(() => window.__bb.resetProgress());
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); b.giveReward(true); b.mode = "home"; });
  // a later day: the same child resets again
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 3 * 86400000; window.__bb.resetProgress(); });
  await page.waitForTimeout(100);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-reset")).save.progress.coins), "the first snapshot kept").toBe(500);
  await page.evaluate(() => { window.__bb.mode = "story"; });
  await openPage(page);
  await pageAct(page, "undoReset");
  await page.waitForFunction(() => window.__bb.progress.coins === 500);
  expect(await page.evaluate(() => window.__bb.progress.worlds.park.unlocked)).toBe(9);
  expect(errors).toEqual([]);
});

test("restoring a copy keeps the save before it as bebebe-save-before-restore, which the page restores back", async ({ page }) => {
  const errors = await openGame(page);
  const old = { version: 1, progress: { coins: 40, worlds: { park: { unlocked: 2, stars: { 1: 1 }, won: { 1: true } } } }, lang: "en" };
  await page.evaluate(o => { localStorage.setItem("bebebe-save-session", JSON.stringify({ at: Date.now(), save: o })); const b = window.__bb; b.progress.coins = 900; b.save.queue(); }, old);
  await page.evaluate(() => { window.__bb.mode = "story"; });
  await openPage(page);
  await pageAct(page, "restoreCopy");
  await page.click("#grownups [data-act='copy:session']");
  await page.waitForFunction(() => window.__bb.progress.coins === 40);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-restore")).save.progress.coins)).toBe(900);
  await pageAct(page, "restoreCopy");
  await page.click("#grownups [data-act='copy:restore']");
  await page.waitForFunction(() => window.__bb.progress.coins === 900);
  expect(errors).toEqual([]);
});

test("numberWords cover every gate factor in all four languages", { tag: "@fast" }, async ({ page }) => {
  await openGame(page, { sim: true });
  const r = await page.evaluate(() => { const b = window.__bb, n = b.CFG.GATE_MAX - b.CFG.GATE_MIN + 1; return b.LANGS.map(l => [l, b.I18N[l].numberWords.length === n && b.I18N[l].numberWords.every(w => typeof w === "string" && w.length > 0)]); });
  expect(r).toEqual([["en", true], ["es", true], ["pt", true], ["ru", true]]);
});

test("two reset copies: a 60-star reset, play to 30 stars, reset again — both can be restored", async ({ page }) => {
  const errors = await openGame(page);
  const stars = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [i + 1, 3]));
  await page.evaluate(s => { const b = window.__bb, w = b.progress.worlds.park; w.unlocked = 20; w.stars = s; w.won = Object.fromEntries(Object.keys(s).map(k => [k, true])); b.save.queue(); }, stars(20));
  await page.evaluate(() => window.__bb.resetProgress());
  await page.waitForTimeout(100);
  await page.evaluate(s => { const b = window.__bb, w = b.progress.worlds.park; w.unlocked = 11; w.stars = s; w.won = Object.fromEntries(Object.keys(s).map(k => [k, true])); b.save.queue(); }, stars(10));
  await page.evaluate(() => window.__bb.resetProgress());
  await page.waitForTimeout(100);
  const starsOf = k => page.evaluate(n => Object.values(JSON.parse(localStorage.getItem(n)).save.progress.worlds.park.stars).reduce((a, b) => a + b, 0), k);
  expect([await starsOf("bebebe-save-before-reset"), await starsOf("bebebe-save-before-reset-2")], "undo = the bigger, -2 = this reset").toEqual([60, 30]);
  const parkStars = () => page.evaluate(() => Object.values(window.__bb.progress.worlds.park.stars).reduce((a, b) => a + b, 0));
  await page.evaluate(() => { window.__bb.mode = "story"; });
  await openPage(page);
  await pageAct(page, "restoreCopy");
  await page.waitForSelector("#grownups [data-act='copy:reset2']");
  await page.click("#grownups [data-act='copy:reset2']");
  await page.waitForFunction(() => window.__bb.progress.worlds.park.unlocked === 11);
  expect(await parkStars()).toBe(30);
  await pageAct(page, "restoreCopy");
  await page.click("#grownups [data-act='copy:reset']");
  await page.waitForFunction(() => window.__bb.progress.worlds.park.unlocked === 20);
  expect(await parkStars()).toBe(60);
  expect(errors).toEqual([]);
});

test("during the gate's wait, ←/→ and the highlight skip the disabled answers: Enter only closes", async ({ page }) => {
  const errors = await openGame(page);
  // the wait is wall clock: a long one, so slow (software-rendered) key presses all land inside it
  await page.evaluate(() => { window.__bb.CFG.GATE_WRONG_WAIT = 60; window.__bb.mode = "story"; window.__bb.grownUps.open(); });
  await answerGate(page, false);
  for (const k of ["ArrowLeft", "ArrowRight", "ArrowRight", "ArrowLeft", "ArrowRight"]) {
    await page.keyboard.press(k);
    expect(await page.evaluate(() => { const h = document.querySelector("#gate button.hl"); return h && h.dataset.act; }), k).toBe("close");
  }
  await page.keyboard.press("Enter");
  expect(await page.evaluate(() => [!!document.getElementById("gate"), window.__bb.mode])).toEqual([false, "story"]);
  await page.evaluate(() => { window.__bb.CFG.GATE_WRONG_WAIT = 3; });
  expect(errors).toEqual([]);
});

// SPEC-075 AC 8: the DOM cards over the screen look like it — paper buttons (btn_green, btn_grey for the way out) as border-image and the label at SPEC-074's "normal" size (20 px on a computer, 16 CSS px on a phone)
test.describe("the DOM cards' paper buttons", () => {
  for (const [name, opts, size] of [["a computer", { viewport: { width: 960, height: 640 } }, "20px"], ["a phone", { viewport: { width: 667, height: 375 }, hasTouch: true, isMobile: true }, "16px"]]) {
    test(`are paper at the role size on ${name} (${name})`, async ({ browser }) => {
      const ctx = await browser.newContext(opts), page = await ctx.newPage();
      try {
        const errors = await openGame(page, { query: opts.isMobile ? "?phone=1" : "" });
        await openPage(page);
        await pageAct(page, "pasteCode");
        const r = await page.evaluate(() => {
          const look = b => { const s = getComputedStyle(b); return { image: s.borderImageSource, size: s.fontSize, h: b.getBoundingClientRect().height }; };
          return { ok: look(document.querySelector("#grownups [data-act=importCode]")), back: look(document.querySelector("#grownups [data-act=back]")) };
        });
        expect(r.ok.image, "the green paper").toContain("assets/btn_green.webp");
        expect(r.back.image, "the grey paper for the way out").toContain("assets/btn_grey.webp");
        expect([r.ok.size, r.back.size], "the role size").toEqual([size, size]);
        expect(Math.min(r.ok.h, r.back.h), "a button of a finger's size").toBeGreaterThanOrEqual(44);
        expect(errors).toEqual([]);
      } finally { await ctx.close(); }
    });
  }
});

// the note of the old page: a device that cannot keep the save says so on the screen, above the small line (saveInfo.noSave; the game's own module instance, as the import map gives it)
test("a device that is not keeping progress says so on the grown-ups screen, and nothing sticks out", async ({ page }) => {
  const errors = await openGame(page);
  await openPage(page);
  expect(await page.evaluate(() => window.__bb.hudRects.some(r => r.id === "grownups:noSave")), "no note while the save works").toBe(false);
  await page.evaluate(async () => { (await import("./src/client/save.js")).saveInfo.noSave = true; });
  await frames(page);
  const r = await page.evaluate(() => { const b = window.__bb, n = b.hudRects.find(h => h.id === "grownups:noSave"), card = b.cards[0]; return { text: n && n.text, inside: n && n.y + n.h <= card.y + card.h, over: b.textOverflows, shrunk: b.layoutShrunk, boxes: b.buttonRects.filter(q => q.id.startsWith("grownups:")).every(q => !n || q.y + q.h <= n.y + n.h || q.y >= n.y + n.h || q.y + q.h <= n.y + 1) }; });
  expect([r.text, r.inside, r.over, r.shrunk]).toEqual(["This device isn't keeping progress", true, [], null]);
  await page.evaluate(async () => { (await import("./src/client/save.js")).saveInfo.noSave = false; });
  expect(errors).toEqual([]);
});

// ---------- SPEC-076 AC 18 / 19, SPEC-077 AC 18: the finds and the secrets in the code, the reset and its undo, the erase ----------
const FOUND = { "park-3": "2026-12-01T10:00:00.000Z", "winter-18": "2026-12-02T08:30:00.000Z" };
const SECRET = { sleepy: "2026-12-02T07:00:00.000Z", goal: "2026-12-02T08:00:00.000Z" };
const withFinds = page => page.evaluate(([f, s]) => { const b = window.__bb; Object.assign(b.progress.finds, f); Object.assign(b.progress.secrets, s); b.progress.seen.albumAt = "2026-12-02T09:00:00.000Z"; b.save.queue(); }, [FOUND, SECRET]);
const finds = page => page.evaluate(() => JSON.parse(JSON.stringify([window.__bb.progress.finds, window.__bb.progress.seen.albumAt ?? null, window.__bb.progress.secrets])));

test("the code carries the finds (save version 2); an old code (version 1, no finds) imports with none; a newer one is refused", async ({ page }) => {
  const errors = await openGame(page);
  await withFinds(page);
  const code = await page.evaluate(() => window.__bb.save.code());
  const json = await page.evaluate(c => { const b = c.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"); return new TextDecoder().decode(Uint8Array.from(atob(b), ch => ch.charCodeAt(0))); }, code);
  expect(JSON.parse(json)).toMatchObject({ version: 3, progress: { finds: FOUND, secrets: SECRET, seen: { albumAt: "2026-12-02T09:00:00.000Z" } } });
  const make = (save) => page.evaluate(s => {
    const j = JSON.stringify(s), bin = [...new TextEncoder().encode(j)].map(c => String.fromCharCode(c)).join("");
    return `BB1.${btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}.${window.__bb.save.fingerprint(j)}`;
  }, save);
  const read = c => page.evaluate(t => window.__bb.save.readCode(t).error, c);
  expect([await read(code), await read(await make({ version: 1, progress: { coins: 5 } })), await read(await make({ version: 4, progress: {} }))], "this build's code and an old one are read, a newer is too new").toEqual([null, null, "codeTooNew"]);
  // import: this device's finds go and the code's come (an old code has none: nothing found afterwards)
  const importCode = async text => { await openPage(page); await pageAct(page, "pasteCode"); await page.fill("#code-text", text); await pageAct(page, "importCode"); await pageAct(page, "importYes"); };
  await page.evaluate(() => { window.__bb.progress.finds["field-3"] = "2026-11-30T00:00:00.000Z"; });
  await importCode(await make({ version: 1, progress: { coins: 5 } }));
  expect(await finds(page), "an old code imports with no finds or secrets").toEqual([{}, null, {}]);
  await importCode(code);
  expect(await finds(page), "a new code brings its finds, secrets and album date").toEqual([FOUND, "2026-12-02T09:00:00.000Z", SECRET]);
  expect(errors).toEqual([]);
});

test("reset progress clears the finds and the album date, its copy holds them, undo brings them back; the erase removes them", async ({ page }) => {
  const errors = await openGame(page);
  await withFinds(page);
  await page.evaluate(() => window.__bb.resetProgress());
  expect(await finds(page), "the reset clears them").toEqual([{}, null, {}]);
  expect([(await storedSave(page)).progress.finds, (await storedSave(page)).progress.secrets], "and the stored save").toEqual([{}, {}]);
  const copy = await page.evaluate(() => JSON.parse(localStorage.getItem("bebebe-save-before-reset")).save.progress);
  expect([copy.finds, copy.seen.albumAt, copy.secrets], "the copy before the reset holds them").toEqual([FOUND, "2026-12-02T09:00:00.000Z", SECRET]);
  await openPage(page);
  await pageAct(page, "undoReset");
  await page.waitForFunction(() => Object.keys(window.__bb.progress.finds).length === 2);
  expect(await finds(page), "undo brings them back").toEqual([FOUND, "2026-12-02T09:00:00.000Z", SECRET]);
  expect([(await storedSave(page)).progress.finds, (await storedSave(page)).progress.secrets], "and the stored save").toEqual([FOUND, SECRET]);
  // erase all data: no save, so a fresh start has none
  await pageAct(page, "eraseAll");
  await answerGate(page);
  await Promise.all([page.waitForEvent("load"), pageAct(page, "eraseYes")]);
  await page.waitForFunction(() => window.__bbReady === true);
  expect(await finds(page), "erased").toEqual([{}, null, {}]);
  expect(errors).toEqual([]);
});

// SPEC-056 AC 14: the "Who made the game" block of the grown-ups screen (the title, then the idea and the maker, one line each): whole, on the screen and clear of every button, in four languages, at 640×360 and on a computer,
// also with Undo offered (the Copies box has three buttons then, the tightest the screen gets)
// runs in the page: the credits' three lines of this frame, what they should say, and what they touch
function creditsNow() {
  const b = window.__bb, I = b.I18N[b.lang], find = id => b.hudRects.find(h => h.id === id), rects = ["creditsTitle", "creditsIdea", "creditsMade"].map(k => find("grownups:" + k));
  const hit = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
  return { texts: rects.map(r => r && r.text), want: [I.creditsTitle, I.creditsIdea, I.creditsMade], rects, undo: b.buttonRects.some(q => q.id === "grownups:undo"), w: b.uiSize.w, h: b.uiSize.h, over: b.textOverflows.length,
    hits: b.buttonRects.filter(q => q.id.startsWith("grownups:") && rects.some(r => r && hit(r, q))).map(q => q.id) };
}
const creditsProblems = (got, at, undo) => {
  if (got.undo !== undo) return [`${at}: Undo is ${got.undo ? "" : "not "}offered`];
  if (got.texts.some((t, i) => t !== got.want[i])) return [`${at}: the lines are not whole: ${JSON.stringify(got.texts)}`];
  const out = [];
  if (got.rects.some(r => r.x < 0 || r.x + r.w > got.w || r.y < 0 || r.y + r.h > got.h)) out.push(`${at}: a line leaves the screen`);
  if (got.hits.length) out.push(`${at}: the credits overlap ${got.hits.join(", ")}`);
  if (got.over) out.push(`${at}: a text is wider than its room`);
  return out;
};
async function creditsCase(page, l, undo) {
  await page.evaluate(lang => window.__bb.setLang(lang), l);
  if (await page.evaluate(() => window.__bb.mode) !== "grownups") await openPage(page);
  await frames(page);
  return creditsProblems(await page.evaluate(creditsNow), `${l}${undo ? " (undo)" : ""}`, undo);
}
for (const [name, size, phone] of [["640×360", { width: 640, height: 360 }, true], ["computer", { width: 1280, height: 720 }, false]]) {
  test(`the credits block is whole and clear of the buttons in four languages (${name})`, async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: size, hasTouch: phone, isMobile: phone }), page = await ctx.newPage();
    try {
      const errors = await openGame(page, { query: phone ? "?phone=1" : "" }), problems = [];
      for (const undo of [false, true]) {
        if (undo) { await page.evaluate(() => window.__bb.resetProgress()); await page.waitForFunction(() => window.__bb.save.info.copies.reset); }
        for (const l of LANGS) problems.push(...await creditsCase(page, l, undo));
      }
      expect(problems).toEqual([]);
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });
}
