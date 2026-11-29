/* global window, document, requestAnimationFrame */   // the evaluate bodies run in the page (page.evaluate)
// SPEC-014 AC 11: the Playwright smoke of a deployed site (release.yml runs it after the live check): with a fresh browser profile
//   1. the menu opens (the game is ready and shows the home screen) and the page logged no error;
//   2. a practice level starts (the tutorial's practice game 1) and plays a few seconds;
//   3. the second load works offline: the service worker installed on the first visit, the network is switched off, a reload shows the menu again — and so does a navigation to index.html
//      (Cloudflare redirects /index.html to /: the worker has to hand out the shell as a plain copy; sw.js `plain`).
//   node scripts/live-smoke.js [--url <site address>] [--expect <sha>]
// --url: the address to open (default: the live site, scripts/site-url.js); --expect: first checks that its version.txt is this commit's sha.
// Used by tests/site.spec.js against the built site too (a local http address). Browser: Playwright's Chromium (CHROME_PATH names another one).
// Exit 0 = healthy. Prints one line per check. Needs `npm ci` (Playwright) and `npx playwright install chromium`.
const { siteUrl } = require("./site-url.js");

const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const READY_MS = 90_000;

// flags the game reads before it boots (tests/helpers.js sets the same): no intro comic, no tutorial, no tip cards, the cheap picture tier
function bootFlags() { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; }

/**
 * Smoke one site address → { problems: string[], lines: string[] }.
 * @param {{ url: string, expect?: string | null }} o  url with a trailing slash
 */
async function smokeSite({ url, expect = null }) {
  const { chromium } = require("@playwright/test");
  const problems = [], lines = [];
  if (expect) {
    const live = (await (await fetch(`${url}version.txt?smoke=${Date.now()}`, { headers: { "Cache-Control": "no-cache" } })).text()).trim();
    if (live !== expect) { problems.push(`version.txt is '${live}', not ${expect}`); return { problems, lines }; }
    lines.push(`version.txt = ${expect.slice(0, 7)}`);
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: "allow" });
    await context.addInitScript(bootFlags);
    const page = await context.newPage();
    const errors = [], thrown = [];   // console errors; uncaught exceptions
    page.on("pageerror", e => thrown.push(String(e)));
    page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text()); });
    // 1. the menu opens
    await page.goto(url, { waitUntil: "load", timeout: READY_MS });
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    const first = await page.evaluate(() => ({ mode: window.__bb.mode, version: document.querySelector('meta[name="game-version"]')?.content }));
    if (first.mode !== "home") problems.push(`the first screen is "${first.mode}", not the menu`);
    else lines.push(`the menu opens (game ${first.version})`);
    // 2. a practice level starts
    const play = await page.evaluate(async () => {
      const b = window.__bb;
      b.seedRandom(29); b.resetWorld(1); b.mode = "home"; b.seedRandom(29); b.openTutorial("map", "game1");
      for (let i = 0; i < 180; i++) b.update(b.CFG.STEP);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { mode: b.mode, step: b.tutorial && b.tutorial.step, littles: b.littles.length };
    });
    if (play.mode !== "play" || play.step !== "game1" || !play.littles) problems.push(`the practice level did not start: ${JSON.stringify(play)}`);
    else lines.push("a practice level starts and plays");
    // 3. the second load works offline: wait for the service worker to control the page, cut the network, load again
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.__bbReady === true && !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: READY_MS });
    await page.waitForFunction(() => window.__bb.artInfo && window.__bb.artInfo.done, null, { timeout: READY_MS }).catch(() => {});
    const onlineErrors = errors.slice();   // console errors of the network-on loads only: a switched-off network logs failed requests that are not the game's
    await context.setOffline(true);
    await page.reload({ waitUntil: "load" });
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    const offline = await page.evaluate(() => window.__bb.mode);
    if (offline !== "home") problems.push(`offline, the second load shows "${offline}", not the menu`);
    else lines.push("the second load works offline (service worker)");
    await page.goto("about:blank");
    await page.goto(`${url}index.html`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    const offlineIndex = await page.evaluate(() => window.__bb.mode);
    if (offlineIndex !== "home") problems.push(`offline, a navigation to index.html shows "${offlineIndex}", not the menu`);
    else lines.push("offline, a navigation to index.html opens the menu too");
    await context.setOffline(false);
    const pageErrors = [...onlineErrors, ...thrown];
    if (pageErrors.length) problems.push(`page errors: ${pageErrors.slice(0, 3).join(" | ")}`);
  } catch (e) { problems.push(`smoke failed: ${e.message}`); }
  finally { await browser.close(); }
  return { problems, lines };
}

module.exports = { smokeSite };

if (require.main === module) {
  (async () => {
    const url = arg("--url") ? arg("--url").replace(/\/?$/, "/") : await siteUrl();
    console.log(`live smoke: ${url}`);
    const { problems, lines } = await smokeSite({ url, expect: arg("--expect") });
    for (const l of lines) console.log("ok   " + l);
    for (const p of problems) console.log("FAIL " + p);
    process.exitCode = problems.length ? 1 : 0;   // not process.exit(): a piped stdout on Windows lost lines
    setTimeout(() => process.exit(), 3000).unref();
  })().catch(e => { console.error(e); process.exit(2); });
}
