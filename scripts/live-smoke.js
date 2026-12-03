/* global window, document, requestAnimationFrame */   // the evaluate bodies run in the page (page.evaluate)
// SPEC-014 AC 11: the Playwright smoke of a deployed site (release.yml runs it after the live check): with a fresh browser profile
//   1. the menu opens (the game is ready and shows the home screen) and the page logged no error;
//   2. (SPEC-059) Online → create a room → the lobby shows its room code → leave: the real client against the real online server (a failure names the URL and the status: `POST …/rooms → 404`);
//   3. a practice level starts (the tutorial's practice game 1) and plays a few seconds;
//   4. the second load works offline: the service worker installed on the first visit, the network is switched off, a reload shows the menu again — and so does a navigation to index.html
//      (Cloudflare redirects /index.html to /: the worker has to hand out the shell as a plain copy; sw.js `plain`).
//   node scripts/live-smoke.js [--url <site address>] [--expect <sha>]
// A console error that is only the CSP refusing Cloudflare's injected analytics beacon is a `warn` line (SPEC-079); a finished request to cloudflareinsights.com fails.
// SPEC-061 AC 1 / 2: with --expect the Android app's game bundle is checked too (checkBundle): the live /app/app-update.json names this commit (a signed rollback names the older tag it was published for),
// its zip's sha256 is the manifest's, the headers are the app's (the manifest revalidated, the zip immutable, CORS for the app's origin only) and the signature verifies with CFG.APP_UPDATE.PUBLIC_KEY
// (an empty key is a problem: the app would refuse every manifest).
// --expect-rollback <sha>: the run published a rollback to that commit's bundle (`-f app_manifest=rollback:<tag>`): the manifest must name it, as a rollback.
// --url: the address to open (default: the live site, scripts/site-url.js); --expect: first checks that its version.txt is this commit's sha.
// Used by tests/site.spec.js against the built site too (a local http address). Browser: Playwright's Chromium (CHROME_PATH names another one).
// Exit 0 = healthy. Prints one line per check. Needs `npm ci` (Playwright) and `npx playwright install chromium`.
const crypto = require("crypto");
const path = require("path");
const { pathToFileURL } = require("url");
const { siteUrl } = require("./site-url.js");
const { appOrigin } = require("./site.js");
const { MANIFEST_NAME } = require("./app-bundle.js");

const arg = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
const READY_MS = 90_000;

// SPEC-079: Cloudflare's edge injects its Web Analytics beacon into the HTML of a Workers custom domain although the setting is off. Our CSP refuses the script (nothing loads, nothing is sent), and Chromium
// logs that refusal as a console error. That one text is a warning; every other console error fails, and so does a finished request to the beacon's host or to the site's own /cdn-cgi/ (the script ran, or an edge
// script the game never asks for: the CSP no longer blocks it).
const BLOCKED_BEACON = /^Loading the script 'https:\/\/static\.cloudflareinsights\.com\/[^']*' violates the following Content Security Policy directive[\s\S]*The action has been blocked\.$/;
const isBlockedBeacon = text => BLOCKED_BEACON.test(text);
function isBeaconRequest(url, origin) {
  try {
    const u = new URL(url), host = u.hostname.replace(/\.$/, "");
    return host === "cloudflareinsights.com" || host.endsWith(".cloudflareinsights.com") || (u.origin === origin && u.pathname.startsWith("/cdn-cgi/"));
  } catch { return false; }
}
/** installs the console and request listeners of the beacon check: `errors` gets every console error that is not the blocked beacon → { verdict(problems, warnings) adds what the page showed } */
function watchBeacon(page, origin, errors) {
  let blocked = false, ran;
  page.on("console", m => { if (m.type() !== "error") return; if (isBlockedBeacon(m.text())) blocked = true; else errors.push("console: " + m.text()); });
  page.on("requestfinished", r => { if (isBeaconRequest(r.url(), origin)) ran ??= r.url(); });
  return { verdict: (problems, warnings) => { if (ran) problems.push(`Cloudflare's analytics beacon or an edge script ran (the CSP did not block it): ${ran}`); else if (blocked) warnings.push("Cloudflare injected its analytics beacon; the CSP blocked it"); } };
}

// flags the game reads before it boots (tests/helpers.js sets the same): no intro comic, no tutorial, no tip cards, the cheap picture tier
function bootFlags() { window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = "low"; }

/** wait until `fn` (run in the page) is truthy, else false after `ms` (never throws) */
const until = (page, fn, arg, ms) => page.waitForFunction(fn, arg, { timeout: ms }).then(() => true, () => false);

/** SPEC-063: the lobby's Leave button asks "Leave the room?" first (an older site leaves at once): tap it and answer Yes when the card comes */
async function leaveRoomNow(page) {
  const tapped = await page.evaluate(() => window.__bb.tapButton("online:leave"));
  if (tapped && (await page.waitForSelector("#leaveRoom button", { timeout: 2000 }).then(() => true, () => false))) await page.locator("#leaveRoom button").first().click();
  return tapped;
}

/** SPEC-059 AC 4: the room step of the smoke → problems. `calls` collects the page's POST /rooms answers (see smokeSite); `lines` gets the ok line. */
async function roomStep(page, lines, calls) {
  const was = calls.length, said = () => (calls.length > was ? ` (${calls.slice(was).join("; ")})` : "");
  // every way out after Create goes through here: the way back to the menu is tried first (a lobby or an error screen both have a leave / back button), then the problem is returned
  const back = async problem => { if (!(await leaveRoomNow(page))) await page.evaluate(() => window.__bb.tapButton("online:back")); await until(page, () => window.__bb.mode === "home", null, 10_000); return [problem]; };
  const tapped = await page.evaluate(() => window.__bb.tapButton("home:online"));
  if (!tapped) return ["there is no Online button on the home screen (or the page has no server address)"];
  if (!(await until(page, () => window.__bb.mode === "online" && window.__bb.buttonRects.some(b => b.id === "online:create"), null, 20_000))) return ["Online opened no screen with a Create room button"];
  await page.evaluate(() => window.__bb.tapButton("online:create"));
  const reached = await until(page, () => { const o = window.__bb.online; return o.view === "lobby" || !!o.error; }, null, 30_000);
  const o = await page.evaluate(() => ({ view: window.__bb.online.view, error: window.__bb.online.error, code: window.__bb.online.code, server: window.__bb.online.server }));
  if (!reached) return back(`creating a room: no lobby after 30 s${said()}`);
  if (o.error || o.view !== "lobby") return back(`creating a room failed: the game says "${o.error}" (server ${o.server})${said() || " (no POST /rooms answer seen)"}`);
  if (!/^[A-Z0-9]{5}$/.test(o.code || "")) return back(`the lobby has no room code: ${JSON.stringify(o.code)}${said()}`);
  const made = calls.slice(was).find(c => c.includes("→ 200"));
  await leaveRoomNow(page);
  const left = await until(page, () => window.__bb.mode === "home" && window.__bb.online.status === "idle", null, 20_000);
  if (!left) return ["leaving the room did not return to the menu"];
  lines.push(`a room is created: the lobby shows its code; left the room (the empty room closes itself after EMPTY_ROOM_TTL)${made ? ` (${made})` : ""}`);
  return [];
}

/**
 * Smoke one site address → { problems: string[], lines: string[], warnings: string[] }.
 * @param {{ url: string, expect?: string | null, onlineUrl?: string | null, room?: boolean }} o  url with a trailing slash; room: the room step (default true — the release's live smoke always makes a room; only a test that serves the site on localhost with no online server, tests/site.spec.js, passes false); onlineUrl: the base of the online server to use in place of the page's own choice
 *   (a site served from localhost reads CFG.ONLINE.SERVERS.local; tests/site.spec.js gives it the address of a local wrangler — the live site uses prod and needs none)
 */
async function smokeSite({ url, expect = null, onlineUrl = null, room = true }) {
  const { chromium } = require("@playwright/test");
  const problems = [], lines = [], warnings = [];
  if (expect) {
    const live = (await (await fetch(`${url}version.txt?smoke=${Date.now()}`, { headers: { "Cache-Control": "no-cache" } })).text()).trim();
    if (live !== expect) { problems.push(`version.txt is '${live}', not ${expect}`); return { problems, lines, warnings }; }
    lines.push(`version.txt = ${expect.slice(0, 7)}`);
  }
  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined });
  try {
    const context = await browser.newContext({ viewport: { width: 960, height: 640 }, serviceWorkers: "allow" });
    await context.addInitScript(bootFlags);
    if (onlineUrl) await context.addInitScript(u => { window.__bbOnlineUrl = u; }, onlineUrl);
    const page = await context.newPage();
    const errors = [], thrown = [];   // console errors; uncaught exceptions
    const calls = [];                 // the page's requests to the online server (POST /rooms…): "POST <url> → <status>" or "POST <url> failed: <why>"
    page.on("response", r => { if (r.request().method() === "POST" && /\/rooms(\?|$)/.test(r.url())) calls.push(`POST ${r.url()} → ${r.status()}`); });
    page.on("requestfailed", r => { if (r.method() === "POST" && /\/rooms(\?|$)/.test(r.url())) calls.push(`POST ${r.url()} failed: ${r.failure()?.errorText}`); });
    page.on("pageerror", e => thrown.push(String(e)));
    const beacon = watchBeacon(page, new URL(url).origin, errors);
    // 1. the menu opens
    await page.goto(url, { waitUntil: "load", timeout: READY_MS });
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: READY_MS });
    const first = await page.evaluate(() => ({ mode: window.__bb.mode, version: document.querySelector('meta[name="game-version"]')?.content }));
    if (first.mode !== "home") problems.push(`the first screen is "${first.mode}", not the menu`);
    else lines.push(`the menu opens (game ${first.version})`);
    // 2. SPEC-059 AC 4: Online → create a room the way a player does → the lobby with its room code → leave (the room is closed by leaving: no test data stays). A site whose client
    //    cannot reach its server fails here with the URL and the status (`POST …/rooms → 404`, the way the live site once could not make a room)
    if (room) problems.push(...(await roomStep(page, lines, calls)));
    // 3. a practice level starts
    const play = await page.evaluate(async () => {
      const b = window.__bb;
      b.seedRandom(29); b.resetWorld(1); b.mode = "home"; b.seedRandom(29); b.openTutorial("map", "game1");
      for (let i = 0; i < 180; i++) b.update(b.CFG.STEP);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { mode: b.mode, step: b.tutorial && b.tutorial.step, littles: b.littles.length };
    });
    if (play.mode !== "play" || play.step !== "game1" || !play.littles) problems.push(`the practice level did not start: ${JSON.stringify(play)}`);
    else lines.push("a practice level starts and plays");
    // 4. the second load works offline: wait for the service worker to control the page, cut the network, load again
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
    beacon.verdict(problems, warnings);
  } catch (e) { problems.push(`smoke failed: ${e.message}`); }
  finally { await browser.close(); }
  return { problems, lines, warnings };
}

const load = file => import(pathToFileURL(path.join(__dirname, "..", file)).href);
const header = (res, name) => res.headers.get(name) || "";

/**
 * SPEC-061 AC 1 / 2 / 10: the live game bundle → { problems, lines }. The manifest names this commit (`expect`) — or, when the run published a rollback (`expectRollback` = the tag's sha), that older bundle with `rollback: true`
 * and nothing else — its zip's sha256 is the manifest's, the headers are the app's and the signature verifies. `fetchFn`, `publicKey` and `bundleBase` are injectable (the test gives a fake site and a throwaway key).
 * @param {{ url: string, expect: string, expectRollback?: string, fetchFn?: typeof fetch, publicKey?: string, bundleBase?: string }} o
 */
async function checkBundle({ url, expect, expectRollback, fetchFn = fetch, publicKey, bundleBase }) {
  const problems = [], lines = [];
  const { parseManifest, verifyManifest } = await load("src/client/app-manifest.js");
  const { CFG } = await load("src/core/config.js");
  publicKey ??= CFG.APP_UPDATE.PUBLIC_KEY;
  bundleBase ??= CFG.APP_UPDATE.BUNDLE_BASE;
  const get = (u, init) => fetchFn(`${u}${u.includes("?") ? "&" : "?"}smoke=${Date.now()}`, { headers: { "Cache-Control": "no-cache" }, ...init });
  const res = await get(`${url}${CFG.APP_UPDATE.APP_PATH}${MANIFEST_NAME}`);
  if (!res.ok) return { problems: [`${CFG.APP_UPDATE.APP_PATH}${MANIFEST_NAME}: HTTP ${res.status}`], lines };
  const m = parseManifest(await res.text(), bundleBase);
  if (!m) return { problems: [`${MANIFEST_NAME} is not a manifest the app accepts`], lines };
  const want = expectRollback ?? expect;
  if (m.version !== want) problems.push(`the manifest names ${m.version}, not ${want}`);
  else if (Boolean(m.rollback) !== Boolean(expectRollback)) problems.push(`the manifest ${m.rollback ? "is a rollback, which this run did not publish" : "is no rollback, which this run published"}`);
  else lines.push(`the app manifest names ${want.slice(0, 7)}${expectRollback ? " (a rollback)" : ""}`);
  if (!header(res, "cache-control").includes("no-cache")) problems.push(`the manifest is cacheable: Cache-Control "${header(res, "cache-control")}"`);
  if (header(res, "access-control-allow-origin") !== appOrigin()) problems.push(`the manifest's Access-Control-Allow-Origin is "${header(res, "access-control-allow-origin")}", not ${appOrigin()}`);
  const zip = await get(m.url);
  if (!zip.ok) problems.push(`the bundle ${m.url}: HTTP ${zip.status}`);
  else {
    const sha = crypto.createHash("sha256").update(Buffer.from(await zip.arrayBuffer())).digest("hex");
    if (sha !== m.sha256) problems.push(`the bundle's sha256 is ${sha}, the manifest says ${m.sha256}`);
    else lines.push("the bundle's sha256 is the manifest's");
    if (!/immutable/.test(header(zip, "cache-control"))) problems.push(`the bundle is not immutable: Cache-Control "${header(zip, "cache-control")}"`);
  }
  if (!publicKey) problems.push("CFG.APP_UPDATE.PUBLIC_KEY is empty: the app would refuse every manifest");
  else if (await verifyManifest(m, publicKey)) lines.push("the manifest's signature verifies");
  else problems.push("the manifest's signature does not verify with CFG.APP_UPDATE.PUBLIC_KEY");
  return { problems, lines };
}

module.exports = { smokeSite, checkBundle, isBlockedBeacon, isBeaconRequest };

if (require.main === module) {
  (async () => {
    const url = arg("--url") ? arg("--url").replace(/\/?$/, "/") : await siteUrl();
    console.log(`live smoke: ${url}`);
    const expect = arg("--expect"), { problems, lines, warnings } = await smokeSite({ url, expect });
    if (expect) { const b = await checkBundle({ url, expect, expectRollback: arg("--expect-rollback") }); problems.push(...b.problems); lines.push(...b.lines); }
    for (const l of lines) console.log("ok   " + l);
    for (const w of warnings) console.log("warn " + w);
    for (const p of problems) console.log("FAIL " + p);
    process.exitCode = problems.length ? 1 : 0;   // not process.exit(): a piped stdout on Windows lost lines
    setTimeout(() => process.exit(), 3000).unref();
  })().catch(e => { console.error(e); process.exit(2); });
}
