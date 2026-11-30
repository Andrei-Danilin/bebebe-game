// SPEC-053 AC 8: the site's Content Security Policy. The policy is generated (scripts/csp.js: `npm run precache` writes the meta tag of index.html, the site build writes the same text into `_headers`),
// so these tests check what must stay true, not a copy of the text:
//   - the meta tag and the `_headers` policy are the same string; every inline script and the inline style have their hash; every server of CFG.ONLINE.SERVERS (the page's own CFG) is in connect-src as wss:// and https://;
//     nothing allows eval, inline script or another host;
//   - the page really runs under the policy: the game starts, a level is played, the menus, the grown-ups gate and page, the online screen (a mock of the live server) show no
//     `securitypolicyviolation` event and no CSP message in the console — and the policy is active (a request to another host IS refused), so "no violation" is not a vacuous truth.
const { test, expect } = require("./pw");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { openGame, step, frames, ROOT } = require("./helpers");
const { buildSite } = require("../scripts/site");
const { metaPolicy } = require("../scripts/csp");

// the config bypasses the policy for the other tests (their mock servers are other hosts); here it is enforced
test.use({ bypassCSP: false });

const INDEX = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/\r\n/g, "\n");
const META = metaPolicy(INDEX);
const sha = text => `'sha256-${crypto.createHash("sha256").update(text).digest("base64")}'`;
const directive = (policy, name) => (policy.split("; ").find(d => d.startsWith(name + " ")) || "").split(" ").slice(1);

test("the meta policy is the _headers policy (for / and /index.html only); every inline script and style has its hash; no eval, no inline script, no other host", { tag: "@fast" }, () => {
  expect(META, "index.html carries the policy").toBeTruthy();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-csp-"));
  try {
    buildSite({ out });
    const headers = fs.readFileSync(path.join(out, "_headers"), "utf8").replace(/\r\n/g, "\n");
    const blocks = headers.split("\n\n").map(b => b.trim().split("\n"));
    const withCsp = blocks.filter(b => b.some(l => l.trim().startsWith("Content-Security-Policy:")));
    expect(withCsp.map(b => b[0]), "the shell document only: the worker, version.txt and the manifest keep just Cache-Control").toEqual(["/", "/index.html"]);
    for (const b of withCsp) expect(b.find(l => l.trim().startsWith("Content-Security-Policy:")).trim().slice("Content-Security-Policy:".length).trim(), `${b[0]}: the same text as the meta tag`).toBe(META);
    expect(blocks.find(b => b[0] === "/sw.js"), "no policy on the worker").toEqual(["/sw.js", "  Cache-Control: no-cache"]);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }

  // hashes of the inline parts as the browser sees them (the text between the tags)
  const scripts = [...INDEX.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const styles = [...INDEX.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  expect(scripts.length, "the start script and the import map").toBe(2);
  expect(directive(META, "script-src")).toEqual(["'self'", ...scripts.map(sha)]);
  expect(directive(META, "style-src")).toEqual(["'self'", ...styles.map(sha)]);
  expect(INDEX, "no inline event handler or style attribute that a hash cannot cover").not.toMatch(/\s(on[a-z]+|style)="/);

  const all = META.split("; ").flatMap(d => d.split(" ").slice(1));
  expect(all, "no unsafe-inline / unsafe-eval").not.toEqual(expect.arrayContaining(["'unsafe-inline'"]));
  expect(all).not.toContain("'unsafe-eval'");
  expect(all, "no wildcard and no plain scheme but data:, ws(s)/http(s) hosts of our own servers").not.toContain("*");
  expect(directive(META, "default-src")).toEqual(["'self'"]);
  expect(directive(META, "object-src")).toEqual(["'none'"]);
  expect(directive(META, "base-uri")).toEqual(["'self'"]);
  expect(directive(META, "form-action")).toEqual(["'self'"]);
  expect(META, "frame-ancestors and sandbox do nothing in a meta tag: the two copies stay the same text").not.toMatch(/frame-ancestors|sandbox|report-uri/);
});

test("connect-src is the game's own origin and exactly the online servers of CFG.ONLINE.SERVERS (the socket and the https side of each)", { tag: "@fast" }, async ({ page }) => {
  await openGame(page);
  const servers = await page.evaluate(() => Object.values(window.__bb.CFG.ONLINE.SERVERS));
  expect(servers.length, "local, staging, prod").toBeGreaterThanOrEqual(3);
  const want = servers.flatMap(s => { const u = new URL(s.replace(/^ws/, "http")); return [`${u.protocol === "https:" ? "wss" : "ws"}://${u.host}`, u.origin]; });
  expect(directive(META, "connect-src")).toEqual(["'self'", ...new Set(want)]);
  for (const s of servers) {
    expect(directive(META, "connect-src"), s).toContain(s);
    expect(directive(META, "connect-src"), s + " https side").toContain(s.replace(/^ws/, "http"));
  }
  expect(directive(META, "img-src")).toEqual(["'self'"]);
  expect(directive(META, "media-src"), "the empty wav that unlocks the audio elements").toEqual(["'self'", "data:"]);
});

test("the game runs under its policy: start, a level, the menus, the grown-ups page, the online screen — no violation, no CSP message; and another host IS refused", async ({ page }) => {
  const live = "bebebe-online.bebebe-atrapar.workers.dev";
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", e => window.__csp.push(`${e.violatedDirective} ${e.blockedURI} ${e.sourceFile || ""}:${e.lineNumber || 0}`));
  });
  const cspMessages = [];
  page.on("console", m => { if (/content security policy|refused to (load|connect|execute|apply)/i.test(m.text())) cspMessages.push(m.text()); });
  // the live server, answered here: the health check, a created room (CORS: the page is on localhost) and its socket
  const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type", "access-control-allow-methods": "GET, POST, OPTIONS" };
  await page.route(`https://${live}/**`, route => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (req.url().endsWith("/health")) return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ ok: true }) });
    return route.fulfill({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify({ code: "K7QX2", ownerKey: "k".repeat(32) }) });
  });
  await page.routeWebSocket(new RegExp(`wss://${live.replace(/\./g, "\\.")}/ws`), () => { /* the socket opens and stays quiet */ });

  const errors = await openGame(page, { query: "?server=prod" });
  await frames(page);
  // the screens: map, character shop, story, home — the drawing and the DOM overlays
  for (const mode of ["map", "shop", "story", "home"]) { await page.evaluate(m => { window.__bb.mode = m; }, mode); await frames(page); }
  // the grown-ups gate and page (DOM with its own styles)
  await page.evaluate(() => { window.__bb.mode = "story"; window.__bb.grownUps.open(); });
  await page.evaluate(() => { const g = window.__bb.grownUps.gate, want = g.a * g.b; [...document.querySelectorAll("#gate button[data-act=answer]")].find(b => Number(b.textContent) === want).click(); });
  await expect(page.locator("#grownups")).toBeVisible();
  await page.click("#grownups [data-act=close]");
  // a level, with sound and the 3D scene
  await page.evaluate(() => { const b = window.__bb; b.mode = "home"; b.world = "park"; b.level = 1; b.startGame(1); });
  await step(page, 3);
  await frames(page);
  // the online screen: its health check goes to the live server (connect-src), Create room posts to it and opens its socket
  await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.openOnline(); });
  await frames(page);
  await page.evaluate(() => window.__bb.createOnline());
  await page.waitForFunction(() => window.__bb.online.status === "open" || window.__bb.online.status === "connecting" || window.__bb.online.view !== "entry", null, { timeout: 15000 });
  await frames(page);
  // styles set from script through the CSSOM (element.style, cssText: what perf.js and three/setup.js do) are not blocked by style-src; the attribute form would be, and nothing uses it
  await page.evaluate(() => { const d = document.body.appendChild(document.createElement("div")); d.style.cssText = "color:red"; d.style.top = "1px"; d.remove(); });
  // the policy is on: a request to a host that is not ours is refused (and tells the listener), a same-origin one is not
  const blocked = await page.evaluate(async () => {
    try { await fetch("https://example.com/", { mode: "no-cors" }); return "allowed"; } catch (e) { return "blocked"; }
  });
  expect(blocked, "connect-src refuses a host that is not the game's or its servers'").toBe("blocked");
  const violations = await page.evaluate(() => window.__csp);
  expect(violations, "exactly the one probe above").toHaveLength(1);
  expect(violations[0]).toMatch(/^connect-src https:\/\/example\.com\//);
  expect(cspMessages.filter(m => !/example\.com/.test(m)), "no CSP message of the game itself").toEqual([]);
  expect(errors.filter(e => !/example\.com|Failed to fetch|net::ERR|Content Security Policy directive|WebSocket|ERR_/i.test(e)), "no other page error").toEqual([]);
});

test("the shell's CSP lets the SPEC-025 error card work: a module file that fails to load shows the card (the inline start script runs under its hash)", async ({ page }) => {
  await page.addInitScript(() => {
    window.__csp = [];
    document.addEventListener("securitypolicyviolation", e => window.__csp.push(e.violatedDirective + " " + e.blockedURI));
  });
  await page.route("**/src/client/main.js*", route => route.abort());   // the entry module never loads
  await page.goto(`http://localhost:${Number(process.env.PORT) || 8123}/index.html`);
  await expect(page.locator("#start-failed")).toBeVisible({ timeout: 30000 });
  expect(await page.evaluate(() => window.__csp), "the inline script ran without a violation").toEqual([]);
  await expect(page.locator("#try-again")).toBeVisible();
});
