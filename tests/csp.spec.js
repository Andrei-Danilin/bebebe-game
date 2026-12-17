// SPEC-053 AC 8: the site's Content Security Policy. The policy is generated (scripts/csp.js: `npm run precache` writes the meta tag of index.html, the site build writes the same text into `_headers`),
// so these tests check what must stay true, not a copy of the text:
//   - the `_headers` policy is the meta policy without the local sources (the dev server has no _headers; the live site must never reach localhost) plus frame-ancestors; a `/*` block adds the base policy and X-Frame-Options; every inline script and the inline style have their hash; every server of CFG.ONLINE.SERVERS (the page's own CFG) is in connect-src as wss:// and https://;
//     nothing allows eval, inline script or another host;
//   - the page really runs under the policy: the game starts, a level is played, the menus, the grown-ups gate and page, the online screen (a mock of the live server) show no
//     `securitypolicyviolation` event and no CSP message in the console — and the policy is active (a request to another host IS refused), so "no violation" is not a vacuous truth.
const { test, expect } = require("./pw");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { answerGate, openGame, step, frames, ROOT } = require("./helpers");
const { buildSite } = require("../scripts/site");
const { esmJson, headerPolicy, inlineParts, metaPolicy } = require("../scripts/csp");
// CFG.ONLINE.SERVERS by name, read from src/core/deploy.js (an ES module: through a short Node child, as scripts/csp.js does)
const deployServersByName = () => esmJson(`import { DEPLOY } from ${JSON.stringify(require("url").pathToFileURL(path.join(ROOT, "src", "core", "deploy.js")).href)}; console.log(JSON.stringify(DEPLOY.ONLINE.SERVERS));`);

// the config bypasses the policy for the other tests (their mock servers are other hosts); here it is enforced
test.use({ bypassCSP: false });

const INDEX = fs.readFileSync(path.join(ROOT, "index.html"), "utf8").replace(/\r\n/g, "\n");
const META = metaPolicy(INDEX);
const sha = text => `'sha256-${crypto.createHash("sha256").update(text).digest("base64")}'`;
const directive = (policy, name) => (policy.split("; ").find(d => d.startsWith(name + " ")) || "").split(" ").slice(1);

test("the _headers policy is the meta policy minus the local and staging sources plus frame-ancestors (for / and /index.html); /* carries the base policy and X-Frame-Options; localhost is meta-only", { tag: "@fast" }, () => {
  expect(META, "index.html carries the policy").toBeTruthy();
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-csp-"));
  try {
    buildSite({ out });
    const headers = fs.readFileSync(path.join(out, "_headers"), "utf8").replace(/\r\n/g, "\n");
    const blocks = headers.split("\n\n").map(b => b.trim().split("\n"));
    const line = (b, name) => (b.find(l => l.trim().startsWith(name + ":")) || "").trim().slice(name.length + 1).trim();
    const withCsp = blocks.filter(b => b.some(l => l.trim().startsWith("Content-Security-Policy:")));
    expect(withCsp.map(b => b[0]), "the shell document, the privacy page (SPEC-086: its own policy, tested below) and the all-paths block; the worker, version.txt and the manifest keep just Cache-Control (+ the /* block's)").toEqual(["/", "/index.html", "/privacy", "/privacy.html", "/*"]);
    const want = headerPolicy(META);
    for (const b of withCsp.filter(b => b[0] === "/" || b[0] === "/index.html")) expect(line(b, "Content-Security-Policy"), `${b[0]}: the meta policy minus the local and staging servers plus frame-ancestors`).toBe(want);
    // the header policy, by hand: the meta text without the local and staging sources of connect-src, and frame-ancestors 'none' at the end
    const metaDirs = META.split("; "), headDirs = want.split("; ");
    const others = Object.entries(deployServersByName()).filter(([name]) => name !== "prod").flatMap(([, s]) => [s, s.replace(/^ws/, "http")]);   // the local and staging servers: meta only (SPEC-090)
    expect(headDirs.at(-1)).toBe("frame-ancestors 'none'");
    expect(headDirs.slice(0, -1).map(d => d.split(" ")[0]), "the same directives in the same order").toEqual(metaDirs.map(d => d.split(" ")[0]));
    for (let i = 0; i < metaDirs.length; i++) {
      const [name, ...vals] = metaDirs[i].split(" ");
      const kept = name === "connect-src" ? vals.filter(v => !others.includes(v)) : vals;
      expect(headDirs[i], name).toBe([name, ...kept].join(" "));
    }
    // localhost: in the META policy (the dev server has no _headers), in no header at all
    expect(META, "the meta policy lets the dev page reach the local server").toMatch(/ws:\/\/localhost:8787 http:\/\/localhost:8787/);
    expect(headers.split("\n").filter(l => !l.includes("Access-Control-Allow-Origin")).join("\n"), "no localhost and no 127.0.0.1 in the site's headers (but /app/'s CORS line names the app's own page, https://localhost: SPEC-061)").not.toMatch(/localhost|127\.0\.0\.1|\[::1\]/);
    // the all-paths block: the base policy (a subset of the full one) and X-Frame-Options, once
    const all = blocks.find(b => b[0] === "/*");
    expect(line(all, "Content-Security-Policy")).toBe("object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
    expect(line(all, "X-Frame-Options")).toBe("DENY");
    expect(headers.match(/X-Frame-Options/g), "once: two blocks would be joined into 'DENY, DENY'").toHaveLength(1);
    for (const d of line(all, "Content-Security-Policy").split("; ")) expect(want.split("; "), "the full policy repeats the base one: the combination of the two is the full policy").toContain(d);
    expect(blocks.find(b => b[0] === "/sw.js"), "no policy of its own on the worker").toEqual(["/sw.js", "  Cache-Control: no-cache"]);
    // every server of CFG.ONLINE.SERVERS is in the meta policy (the dev server and the tests may use any), as wss:// and https://; SPEC-090 AC 4: the header policy of the live site has only the production server
    for (const [name, s] of Object.entries(deployServersByName())) {
      for (const src of [s, s.replace(/^ws/, "http")]) {
        expect(directive(META, "connect-src"), `${name} ${src}: in the meta policy`).toContain(src);
        if (name === "prod") expect(directive(want, "connect-src"), `${name} ${src}: in the header policy`).toContain(src);
        else expect(directive(want, "connect-src"), `${name} ${src}: not in the header policy (local and staging are for the dev server and the tests)`).not.toContain(src);
      }
    }
    expect(directive(want, "connect-src"), "the header policy's connect-src is 'self' and the production server, nothing else").toHaveLength(3);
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
  expect(META, "frame-ancestors and sandbox do nothing in a meta tag: only the header policy has frame-ancestors").not.toMatch(/frame-ancestors|sandbox|report-uri/);
});

// SPEC-086 AC 3: the privacy page is a static page with no script: nothing is loaded (default-src 'none'), its one inline <style> runs by hash, and the header policy is the meta policy plus frame-ancestors
test("the privacy page's policy: nothing loads, the one inline style by its hash, no script; the headers repeat it with frame-ancestors; the page runs under it with its style applied", async ({ page }) => {
  const { startServer } = require("../scripts/serve");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-csp-privacy-"));
  let site;
  try {
    buildSite({ out });
    const html = fs.readFileSync(path.join(out, "privacy.html"), "utf8").replace(/\r\n/g, "\n"), meta = metaPolicy(html);
    const { scripts, styles } = inlineParts(html);
    expect(meta, "the page carries its policy").toBeTruthy();
    expect(scripts, "no inline script").toEqual([]);
    expect(styles.length, "one inline style").toBe(1);
    expect(directive(meta, "default-src")).toEqual(["'none'"]);
    expect(directive(meta, "style-src")).toEqual(styles.map(sha));
    expect(directive(meta, "script-src"), "no script-src of its own: default-src 'none' covers it").toEqual([]);
    expect(html, "no script, no inline handler or style attribute, nothing loaded").not.toMatch(/<script|<link|<img|<iframe|<form|\s(on[a-z]+|style)="/);
    expect(meta.split("; ").flatMap(d => d.split(" ").slice(1)), "no unsafe-inline").not.toContain("'unsafe-inline'");
    const headers = fs.readFileSync(path.join(out, "_headers"), "utf8").replace(/\r\n/g, "\n");
    for (const p of ["/privacy", "/privacy.html"]) {
      const block = headers.split("\n\n").find(b => b.startsWith(p + "\n"));
      // no-transform: the edge must not inject its beacon into the HTML (SPEC-079)
      expect(block.trim(), p).toBe(`${p}\n  Cache-Control: no-cache, no-transform\n  Content-Security-Policy: ${headerPolicy(meta)}`);
    }
    expect(headerPolicy(meta).split("; ").at(-1)).toBe("frame-ancestors 'none'");
    site = await startServer({ root: out });
    const messages = [];
    page.on("console", m => { if (/content security policy|refused to/i.test(m.text())) messages.push(m.text()); });
    expect((await page.goto(site.base + "privacy")).status(), "served at /privacy").toBe(200);
    expect(await page.evaluate(() => getComputedStyle(document.querySelector("main")).maxWidth), "the inline style was applied under its hash").not.toBe("none");
    expect(messages.filter(m => !/^Applying inline style/.test(m)), "no violation by the page itself (PW_FONT=ci's own injected style is not the page's)").toEqual([]);
  } finally { if (site) await site.close(); fs.rmSync(out, { recursive: true, force: true }); }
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
  // the grown-ups gate, the canvas screen and a DOM card over it (its own styles: the paper buttons' border-image from assets/)
  await page.evaluate(() => { window.__bb.mode = "settings"; window.__bb.grownUps.open(); });
  await answerGate(page);
  await page.waitForFunction(() => window.__bb.mode === "grownups" && window.__bb.buttonRects.some(b => b.id === "grownups:copy"));
  await page.evaluate(() => window.__bb.tapButton("grownups:copy"));
  await expect(page.locator("#grownups")).toBeVisible();
  await page.click("#grownups [data-act=back]");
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
