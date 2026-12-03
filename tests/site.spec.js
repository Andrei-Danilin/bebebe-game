// SPEC-011 AC 10b: the site is built from ONE list (scripts/site.js, `npm run site` → _site/, what Pages publishes). This test
// builds the site into a temp folder, serves it with scripts/serve.js and plays it: the game starts, every file sw.js
// precaches is in the site, and every same-origin file the game asks for during the start and one level is in the site.
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const fs = require("fs");
const os = require("os");
const path = require("path");
const { openGame, step, frames } = require("./helpers");
const { startServer } = require("../scripts/serve");
const { buildSite, SITE } = require("../scripts/site");
const { headerPolicy } = require("../scripts/csp");
const { siteUrl } = require("../scripts/site-url");

let out, site, entries;
test.beforeAll(async () => {
  out = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-site-"));
  entries = buildSite({ out });
  site = await startServer({ root: out });
});
test.afterAll(async () => {
  if (site) await site.close();
  if (out) fs.rmSync(out, { recursive: true, force: true });
});

// "./assets/x.webp" → its path in the built site ("./" = index.html)
const fileOf = rel => path.join(out, rel === "./" ? "index.html" : rel.replace(/^\.\//, ""));
// the string items of a `const NAME = [ … ];` list in sw.js
const swList = (src, name) => {
  const m = src.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\];`));
  return m ? [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]) : null;
};

test("the built site has the listed files and everything sw.js precaches", { tag: "@fast" }, () => {
  for (const e of SITE) expect(fs.existsSync(path.join(out, e)), e).toBe(true);
  // SPEC-079: the old 2D game is not on the game's origin (it had no script-src, and Cloudflare injects its beacon into every HTML page of the domain)
  expect(fs.existsSync(path.join(out, "v1-2d")), "no v1-2d in the built site").toBe(false);
  expect(fs.readdirSync(out).sort(), "nothing else in the site").toEqual([...entries].sort());
  const sw = fs.readFileSync(path.join(out, "sw.js"), "utf8");
  const local = swList(sw, "PRECACHE_LOCAL"), art = swList(sw, "PRECACHE_ASSETS");
  expect(local && local.length, "PRECACHE_LOCAL read from sw.js").toBeGreaterThan(3);
  expect(art && art.length, "PRECACHE_ASSETS read from sw.js").toBeGreaterThan(10);
  expect([...local, ...art].filter(rel => !fs.existsSync(fileOf(rel))), "precached but missing from the site").toEqual([]);
  // SPEC-047: the sounds (and manifest.json) the worker caches at install, and every track the manifest names, are in the site
  const audio = swList(sw, "PRECACHE_AUDIO"), tracks = JSON.parse(fs.readFileSync(fileOf("./assets/audio/manifest.json"), "utf8")).files.map(f => "./assets/audio/" + f.file);
  expect(audio && audio.length, "PRECACHE_AUDIO read from sw.js").toBeGreaterThan(30);
  expect([...audio, ...tracks].filter(rel => !fs.existsSync(fileOf(rel))), "audio missing from the site").toEqual([]);
  // SPEC-011 AC 10: the ES modules are deployed — every versioned module sw.js precaches and every module the shell's import
  // map names is a file of the site
  const mods = swList(sw, "PRECACHE_SRC");
  expect(mods && mods.length, "PRECACHE_SRC read from sw.js").toBeGreaterThan(20);
  const map = JSON.parse(fs.readFileSync(path.join(out, "index.html"), "utf8").match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
  const mapped = Object.entries(map).filter(([k]) => k.startsWith("./src/")).map(([, v]) => v);
  expect(mapped.length).toBe(mods.length);
  // SPEC-025 AC 1: and the vendored three.js the import map points at, which sw.js precaches into its three.js cache
  const three = swList(sw, "PRECACHE_THREE"), vendored = Object.entries(map).filter(([k]) => k === "three" || k.startsWith("./vendor/")).map(([, v]) => v);
  expect(three && [...three].sort(), "PRECACHE_THREE = the vendored files of the import map").toEqual([...vendored].sort());
  expect([...mods, ...mapped, ...three].map(u => u.replace(/\?v=.*$/, "")).filter(rel => !fs.existsSync(fileOf(rel))), "modules missing from the site").toEqual([]);
});

test("the game runs from the built site and asks only for files that are in it", async ({ page }) => {
  const asked = new Set(), failed = [];
  page.on("request", r => { const u = new URL(r.url()); if (u.origin === new URL(site.base).origin) asked.add(decodeURIComponent(u.pathname)); });
  page.on("response", r => { if (r.url().startsWith(site.base) && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
  const errors = await openGame(page, { base: site.base });
  await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 30_000 });
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
  await step(page, 3);
  await frames(page);
  for (const m of ["home", "map", "story", "shop"]) { await page.evaluate(v => { window.__bb.mode = v; }, m); await frames(page); }
  const info = await page.evaluate(() => window.__bb.artInfo);
  expect(info.bad, "every sprite loaded").toBe(0);
  expect(asked.size, "the game asked the site for files").toBeGreaterThan(5);
  expect([...asked].filter(p => !fs.existsSync(path.join(out, p === "/" ? "index.html" : p))), "asked for but not in the site").toEqual([]);
  expect(failed).toEqual([]);
  expect(errors).toEqual([]);
});

// ---------- SPEC-086 AC 3: the privacy page, written from the I18N text of the game ----------
test("privacy.html has the I18N text in four languages and opens at /privacy", async ({ page }) => {
  const { LANGS, HTML_LANG, LANG_NAMES, privacyDoc } = await import(require("url").pathToFileURL(path.join(__dirname, "..", "src", "i18n.js")).href);
  expect(entries, "the page is written by the site build").toContain("privacy.html");
  for (const p of ["privacy", "privacy.html"]) expect((await page.goto(site.base + p)).status(), "/" + p).toBe(200);
  await page.goto(site.base + "privacy");
  const got = await page.evaluate(() => ({
    nav: [...document.querySelectorAll("nav a")].map(a => [a.getAttribute("href"), a.textContent]),
    sections: [...document.querySelectorAll("main > section")].map(s => ({ id: s.id, lang: s.lang, h1: s.querySelector("h1").textContent, h2: [...s.querySelectorAll("h2")].map(h => h.textContent), p: [...s.querySelectorAll("p")].map(p => p.textContent) })),
    scripts: document.scripts.length, wide: document.documentElement.scrollWidth > innerWidth
  }));
  expect(got.nav, "a link row to switch the language: an anchor for each, named in itself").toEqual(LANGS.map(l => ["#" + l, LANG_NAMES[l]]));
  expect(got.sections.map(s => [s.id, s.lang]), "one section per language, with its own lang").toEqual(LANGS.map(l => [l, HTML_LANG[l] || l]));
  for (const [i, l] of LANGS.entries()) {
    const doc = privacyDoc(l), s = got.sections[i];
    expect(s.h1, l).toBe(doc.title);
    expect(s.h2, l).toEqual(doc.sections.map(x => x.h));
    expect(s.p, `${l}: every paragraph of the I18N text, in order`).toEqual(doc.sections.flatMap(x => x.p));
  }
  expect(got.scripts, "no script").toBe(0);
  expect(await page.locator('a[href^="mailto:support@bebebegames.com"]').count(), "the contact is a mail link").toBe(LANGS.length);
  await page.setViewportSize({ width: 360, height: 640 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "readable on a phone: no sideways scroll").toBe(true);
});

test("the privacy page is a site-only file: the app's bundle leaves it out, the app has its own copy in the grown-ups card", { tag: "@fast" }, () => {
  expect(require("../scripts/app-bundle").SITE_ONLY).toContain("privacy.html");
});

// ---------- SPEC-014 AC 10: the site Worker `atrapar` — _headers, the assets-only config, relative paths, a sub-path ----------
// a small TOML reader for the root wrangler.site.toml (tables and key = value; the fuller one is in tests/online/deploy.test.mjs)
const parseToml = text => {
  const root = {}; let cur = root;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/^\s*#.*$/, "").trim();
    if (!line) continue;
    let m;
    if ((m = /^\[([^\]]+)\]$/.exec(line))) cur = m[1].split(".").reduce((o, p) => (o[p] ??= {}), root);
    else if ((m = /^([A-Za-z0-9_.-]+)\s*=\s*(.+)$/.exec(line))) cur[m[1]] = /^(".*"|true|false|\d+)$/.test(m[2].trim()) ? JSON.parse(m[2].trim()) : m[2];
  }
  return root;
};
const TEXT_FILES = [".html", ".js", ".mjs", ".json", ".webmanifest", ".css", ".svg", ".txt", ".md"];
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));

test("AC 10: _headers gives the files that name the version Cache-Control: no-cache (SPEC-079: the shell, / and /index.html, also no-transform); the site Worker config is assets only; a farewell build without its inputs fails loudly", { tag: "@fast" }, async () => {
  const headers = fs.readFileSync(path.join(out, "_headers"), "utf8");
  // SPEC-053 AC 8: the shell document also carries the Content Security Policy (its meta policy without the local sources, plus frame-ancestors: tests/csp.spec.js); a /* block covers every path; the others only Cache-Control
  const meta = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8"))[1];
  const header = headerPolicy(meta);
  for (const p of ["/", "/index.html", "/sw.js", "/version.txt", "/manifest.webmanifest"]) {
    const csp = p === "/" || p === "/index.html" ? `\n  Content-Security-Policy: ${header}` : "";
    const cc = csp ? "no-cache, no-transform" : "no-cache";   // SPEC-079: no-transform on the HTML only
    expect(headers.split("\n\n").some(block => block === `${p}\n  Cache-Control: ${cc}${csp}` || block === `${p}\n  Cache-Control: ${cc}${csp}\n`), p).toBe(true);
  }
  expect(headers.split("\n\n").some(block => block.trim() === "/*\n  Content-Security-Policy: object-src 'none'; base-uri 'self'; frame-ancestors 'none'\n  X-Frame-Options: DENY"), "the all-paths block").toBe(true);
  expect(headers.match(/Cache-Control/g), "those five, the privacy page twice (/privacy and /privacy.html: SPEC-086, its policy is tested in tests/csp.spec.js), and the manifest and the zips of /app/ (SPEC-061: tests/core/app-site.test.mjs)").toHaveLength(9);
  expect(headers, "the hashed modules and sprites keep the default").not.toMatch(/\/src|\/assets/);
  expect(entries).toContain("_headers");
  // a stamped build
  const out2 = fs.mkdtempSync(path.join(os.tmpdir(), "bebebe-site2-"));
  try {
    const e = buildSite({ out: out2, stamp: "abc" });
    expect(e).toEqual(expect.arrayContaining(["_headers", "version.txt"]));
    expect(fs.readFileSync(path.join(out2, "version.txt"), "utf8")).toBe("abc\n");
    expect(() => buildSite({ out: out2, farewell: true }), "a farewell build needs its inputs (tests/move.spec.js builds it)").toThrow(/--farewell needs its inputs/);
    expect(fs.existsSync(path.join(out2, "index.html")), "a refused build changes nothing").toBe(true);
  } finally { fs.rmSync(out2, { recursive: true, force: true }); }
  const cfg = parseToml(fs.readFileSync(path.join(__dirname, "..", "wrangler.site.toml"), "utf8"));
  // SPEC-073 AC 2: the site Worker `atrapar` lives only on the custom domain of SHARE_BASE (no workers.dev address of its own)
  expect(cfg.name, "the site Worker is `atrapar`").toBe("atrapar");
  expect(cfg.workers_dev).toBe(false);
  expect(cfg.preview_urls, "no workers.dev preview address either").toBe(false);
  const route = /^\[\{ pattern = "([^"]+)", custom_domain = true \}\]$/.exec(String(cfg.routes));
  expect(route, "one route, a custom domain").not.toBeNull();
  expect(route[1], "the host of the route is the host of SHARE_BASE").toBe(new URL(await siteUrl()).host);
  expect(cfg.main, "no Worker script: every request is a free static one").toBeUndefined();
  expect(cfg.assets).toEqual({ directory: "./_site" });
  expect(cfg.compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // Cloudflare's Free plan: 20,000 files per version, 25 MiB per file
  const files = walk(out);
  expect(files.length, "files in the site").toBeLessThan(20_000);
  expect(Math.max(...files.map(f => fs.statSync(f).size)), "the biggest file").toBeLessThan(25 * 1024 * 1024);
});

// SPEC-073 AC 3: the old Worker `play` (workers.dev) serves only the farewell build, which is deployed after the new site is live (release.yml `deploy-farewell`)
test("SPEC-073: the old Worker play serves the farewell build", { tag: "@fast" }, () => {
  const cfg = parseToml(fs.readFileSync(path.join(__dirname, "..", "wrangler.farewell.toml"), "utf8"));
  expect(cfg.name, "the old Worker keeps its name, so its workers.dev address stays").toBe("play");
  expect(cfg.workers_dev).toBe(true);
  expect(cfg.main, "no Worker script: a free static-asset request").toBeUndefined();
  expect(cfg.routes, "no custom domain: the old address is the workers.dev one").toBeUndefined();
  expect(cfg.assets).toEqual({ directory: "./_farewell" });
  expect(cfg.compatibility_date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(fs.readFileSync(path.join(__dirname, "..", ".gitignore"), "utf8"), "the built farewell folder is not committed").toMatch(/^_farewell\/$/m);
});

test("AC 10: the site works at the root and at a sub-path — no absolute /bebebe-game/ (or any root-absolute) path in the site files", { tag: "@fast" }, () => {
  const bad = [];
  for (const f of walk(out)) {
    if (!TEXT_FILES.includes(path.extname(f))) continue;
    const rel = path.relative(out, f).split(path.sep).join("/"), text = fs.readFileSync(f, "utf8");
    // an absolute path of the old Pages sub-path: "/bebebe-game/…" not part of a longer address (https://host/bebebe-game/ in prose is the old site, not a path of this one)
    if (/(?<![\w./-])\/bebebe-game\//.test(text)) bad.push(`${rel}: absolute /bebebe-game/ path`);
    if (/\.(html|webmanifest)$/.test(f)) for (const m of text.matchAll(/\b(?:href|src|action|start_url|scope)["']?\s*[=:]\s*["']\/(?!\/)([^"']*)["']/g)) bad.push(`${rel}: root-absolute reference /${m[1]}`);
  }
  expect(bad).toEqual([]);
  const manifest = JSON.parse(fs.readFileSync(path.join(out, "manifest.webmanifest"), "utf8"));
  expect([manifest.start_url, manifest.scope, ...manifest.icons.map(i => i.src)].filter(u => u.startsWith("/")), "the manifest is relative").toEqual([]);
  const sw = fs.readFileSync(path.join(out, "sw.js"), "utf8");
  const listed = ["PRECACHE_LOCAL", "PRECACHE_ASSETS", "PRECACHE_SRC", "PRECACHE_THREE", "PRECACHE_AUDIO"].flatMap(n => swList(sw, n) || []);
  expect(listed.length, "the worker's precache lists were read").toBeGreaterThan(100);
  expect(listed.filter(u => !u.startsWith("./")), "the worker's precache lists are relative ('./…')").toEqual([]);
});

test("AC 10: the built site plays from a sub-path (http://host/games/bebebe/): the game starts and every file it asks for is found under the sub-path", async ({ page }) => {
  const sub = await startServer({ root: out, prefix: "/games/bebebe/" });
  try {
    expect(sub.base).toMatch(/\/games\/bebebe\/$/);
    const asked = new Set(), failed = [], origin = new URL(sub.base).origin;
    page.on("request", r => { const u = new URL(r.url()); if (u.origin === origin) asked.add(u.pathname); });
    page.on("response", r => { if (r.url().startsWith(origin) && r.status() >= 400) failed.push(`${r.status()} ${r.url()}`); });
    const errors = await openGame(page, { base: sub.base });
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 30_000 });
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); });
    await step(page, 2);
    await frames(page);
    expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
    expect(asked.size, "the game asked the site for files").toBeGreaterThan(5);
    expect([...asked].filter(p => !p.startsWith("/games/bebebe/")), "everything is asked for under the sub-path").toEqual([]);
    expect(failed).toEqual([]);
    expect(errors).toEqual([]);
  } finally { await sub.close(); }
});

test("AC 11: scripts/live-smoke.js passes on the built site over http, with the host redirecting /index.html to / as Cloudflare does: the menu opens, a practice level starts, the second load works offline, and so does a navigation to index.html", async () => {
  test.setTimeout(240_000);
  const { smokeSite } = require("../scripts/live-smoke");
  const host = await startServer({ root: out, redirects: { "/index.html": "/" } });
  try {
    const r = await smokeSite({ url: host.base, room: false });   // SPEC-059: no online server runs behind this localhost build; the room step has its own test (online.spec.js, against a local Worker) and always runs in the release's live smoke
    expect(r.problems).toEqual([]);
    expect(r.lines.join("\n")).toMatch(/the menu opens[\s\S]*a practice level starts[\s\S]*works offline[\s\S]*navigation to index\.html/);
  } finally { await host.close(); }
});
