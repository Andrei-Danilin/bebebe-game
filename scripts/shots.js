// SPEC-074 AC 11: `npm run shots` — a picture of every screen of the layout audit's list (tests/audit-screens.js: SCREENS and the online states, ONE list: a screen added there is drawn here) in en / es / pt / ru at
// 844×390 ×3 (an iPhone), 667×375 ×2 and 1280×720 ×1, so a person can look at the buttons instead of reading the audit's table. PNGs go to reports/shots/<date>/<size>/<screen>.<lang>.png (.jpg with --format jpg) (ignored by git) and
// reports/shots/<date>/index.html is the contact sheet: one row per screen, one column per language, the size as tabs; a static page with no external resource (open it from the disk).
// Fonts: the machine's own (Segoe UI on Windows, SF on a Mac), so a person sees what a phone shows; PW_FONT=ci draws with CI's DejaVu Sans (the by-hand "Shots" workflow does).
// Options: --out <dir> (instead of reports/shots/<date>) · --sizes 844x390,667x375 · --langs en,ru · --only <text in a screen's name> · --no-online · --format jpg (JPEG at quality 90, a third of the size: the by-hand workflow uses it; the default is PNG). Exit 0 only when every picture was taken.
/* global window */   // the evaluate bodies run in the page
const fs = require("fs");
const path = require("path");
// Playwright and the test helpers are required where they are used, never at the top: tests/core/shots.test.mjs imports this file for buildSheet in the dependency-free `core` job (no npm install)
const lib = () => ({ ...require("../tests/helpers"), ...require("../tests/audit-screens") });

const ROOT = path.resolve(__dirname, "..");
const PHONE = { hasTouch: true, isMobile: true };
const VIEWS = [
  { id: "844x390", label: "844×390 ×3 (iPhone)", query: "?phone=1", ctxOpts: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, ...PHONE } },
  { id: "667x375", label: "667×375 ×2 (phone)", query: "?phone=1", ctxOpts: { viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, ...PHONE } },
  { id: "1280x720", label: "1280×720 ×1 (desktop)", query: "", ctxOpts: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 } }
];
const slug = name => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const arg = (name, def) => { const i = process.argv.indexOf(name); return i < 0 ? def : process.argv[i + 1]; };

/**
 * The contact sheet: a static page, the sizes as tabs, one table per size (a row per screen, a column per language). No script or style comes from elsewhere.
 * @param {{ date: string, views: { id: string, label: string }[], langs: string[], rows: string[], files: Map<string, string>, errors: string[] }} o `files`: "<view>/<lang>/<screen>" → the picture's path from the sheet
 */
function buildSheet({ date, views, langs, rows, files, errors }) {
  const cell = (v, l, name) => { const f = files.get(`${v.id}/${l}/${name}`); return `<td>${f ? `<a href="${esc(f)}"><img loading="lazy" src="${esc(f)}" alt="${esc(name)} ${l}"></a>` : "<span class=\"none\">no picture</span>"}</td>`; };
  const table = v => `<section id="s-${v.id}" hidden><table><thead><tr><th>screen</th>${langs.map(l => `<th>${l}</th>`).join("")}</tr></thead><tbody>\n${rows.map(r => `<tr><th>${esc(r)}</th>${langs.map(l => cell(v, l, r)).join("")}</tr>`).join("\n")}\n</tbody></table></section>`;
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>BeBeBe screens ${esc(date)}</title>
<style>
body{font:14px system-ui,sans-serif;margin:0;background:#f4f1ea;color:#222}
header{position:sticky;top:0;background:#fff;border-bottom:1px solid #ccc;padding:8px 12px;z-index:2}
h1{font-size:16px;margin:0 0 6px}
nav button{font:inherit;padding:6px 12px;margin-right:6px;border:1px solid #888;border-radius:6px;background:#eee;cursor:pointer}
nav button[aria-pressed="true"]{background:#2b6;color:#fff;border-color:#2b6}
table{border-collapse:collapse;margin:8px}
th,td{border:1px solid #ccc;padding:4px;vertical-align:top;background:#fff}
thead th{position:sticky;top:64px;background:#eee}
tbody th{text-align:left;max-width:140px;font-weight:600}
img{display:block;width:420px;max-width:100%;height:auto}
.none{color:#a00}
.errors{margin:8px 12px;color:#a00}
</style></head><body>
<header><h1>BeBeBe screens, ${esc(date)}: ${rows.length} screens, ${langs.join(" / ")}</h1><nav>${views.map(v => `<button data-t="${v.id}" aria-pressed="false">${esc(v.label)}</button>`).join("")}</nav></header>
${errors.length ? `<ul class="errors">${errors.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
${views.map(table).join("\n")}
<script>
(() => {
  const tabs = document.querySelectorAll("nav button"), secs = document.querySelectorAll("section");
  const show = id => { secs.forEach(s => { s.hidden = s.id !== "s-" + id; }); tabs.forEach(t => t.setAttribute("aria-pressed", String(t.dataset.t === id))); location.hash = id; };
  tabs.forEach(t => { t.onclick = () => show(t.dataset.t); });
  show(location.hash.slice(1) || tabs[0].dataset.t);
})();
</script>
</body></html>
`;
}

// one run of the picture-taking: `shot(view, lang, name)` writes a picture and remembers its path
function recorder(outDir, only, format) {
  const files = new Map(), rows = [], errors = [];
  const wanted = name => !only || name.toLowerCase().includes(only.toLowerCase());
  async function shot(page, view, lang, name) {
    if (!wanted(name)) return;
    if (!rows.includes(name)) rows.push(name);
    const rel = `${view.id}/${slug(name)}.${lang}.${format}`;
    fs.mkdirSync(path.join(outDir, view.id), { recursive: true });
    await page.screenshot({ path: path.join(outDir, rel), ...(format === "jpg" ? { type: "jpeg", quality: 90 } : {}) });
    files.set(`${view.id}/${lang}/${name}`, rel);
  }
  // a picture that is not a screenshot (bytes in hand), the same for every language
  function save(view, langs, name, bytes) {
    if (!rows.includes(name)) rows.push(name);
    const rel = `${view.id}/${slug(name)}.png`;
    fs.mkdirSync(path.join(outDir, view.id), { recursive: true });
    fs.writeFileSync(path.join(outDir, rel), bytes);
    for (const l of langs) files.set(`${view.id}/${l}/${name}`, rel);
  }
  return { files, rows, errors, shot, save, wanted };
}

// one screen in one language: got to the way the audit gets to it (tests/audit-screens.js), drawn, shot; a screen that cannot be drawn is a problem of the sheet, not the end of the run
async function shootScreen(page, rec, view, lang, [i, name]) {
  try {
    await page.evaluate(([n, l]) => { const b = window.__bb; b.setLang(l); const go = window.__auditScreens(b)[n][1]; if (b.tutorial) b.tutorialSkip(); b.setOnlineNext(false); go(); b.drawNow(); b.drawNow(); b.drawNow(); }, [i, lang]);
    await lib().frames(page);
    await rec.shot(page, view, lang, name);
  } catch (e) { rec.errors.push(`${view.id} | ${name} | ${lang}: ${e.message.split("\n")[0]}`); }
}

// SPEC-078 AC 11: every accessory on a kid and on each of Dad's six looks, one picture (a canvas the page draws in 3D: __bb.extrasSheet — a row per look, a column per accessory), so the fit can be looked at; the same in every language
const SHEET = "3D extras on a kid and on Dad's six looks";
async function shootExtrasSheet(page, rec, view, langs) {
  if (!rec.wanted(SHEET)) return;
  try {
    const url = await page.evaluate(() => window.__bb.extrasSheet(220, 220).toDataURL("image/png"));
    rec.save(view, langs, SHEET, Buffer.from(url.split(",")[1], "base64"));
  } catch (e) { rec.errors.push(`${view.id} | ${SHEET}: ${e.message.split("\n")[0]}`); }
}

// the canvas screens of one size, every language: the same way the audit gets to each of them (tests/audit-screens.js)
async function offlineView(browser, site, view, langs, rec) {
  const context = await browser.newContext({ ...view.ctxOpts, bypassCSP: true, serviceWorkers: "block" }), page = await context.newPage();
  try {
    const { openGame, installScreens } = lib(), errors = await openGame(page, { query: view.query, base: site.base });
    await page.waitForFunction(() => window.__bb.artInfo.done);
    await installScreens(page);
    const names = await page.evaluate(() => window.__auditScreens(window.__bb).map(s => s[0]));
    for (const lang of langs) for (const [i, name] of names.entries()) if (rec.wanted(name)) await shootScreen(page, rec, view, lang, [i, name]);
    await shootExtrasSheet(page, rec, view, langs);
    if (errors.length) rec.errors.push(`${view.id}: page errors: ${errors.slice(0, 3).join("; ")}`);
  } finally { await context.close(); }
}

async function onlineView(browser, site, view, langs, rec) {
  const { onlineRun, ONLINE_KINDS } = lib();
  for (const lang of langs) for (const kind of ONLINE_KINDS) {
    try { await onlineRun(browser, { ctxOpts: { ...view.ctxOpts, bypassCSP: true, serviceWorkers: "block" }, query: view.query, base: site.base }, lang, kind, (page, name) => rec.shot(page, view, lang, name)); }
    catch (e) { rec.errors.push(`${view.id} | online ${kind} | ${lang}: ${e.message.split("\n")[0]}`); }
  }
}

async function run(site, browser) {
  const date = new Date().toISOString().slice(0, 10), outDir = path.resolve(ROOT, arg("--out", `reports/shots/${date}`));
  const ids = arg("--sizes", null)?.split(","), langs = arg("--langs", null)?.split(",") ?? lib().LANGS, only = arg("--only", "");
  const views = ids ? VIEWS.filter(v => ids.includes(v.id)) : VIEWS, rec = recorder(outDir, only, arg("--format", "png") === "jpg" ? "jpg" : "png");
  fs.mkdirSync(outDir, { recursive: true });
  for (const view of views) {
    const t0 = Date.now();
    await offlineView(browser, site, view, langs, rec);
    if (!process.argv.includes("--no-online")) await onlineView(browser, site, view, langs, rec);
    console.log(`shots: ${view.id} done in ${Math.round((Date.now() - t0) / 1000)} s (${rec.files.size} pictures so far)`);
  }
  fs.writeFileSync(path.join(outDir, "index.html"), buildSheet({ date, views, langs, rows: rec.rows, files: rec.files, errors: rec.errors }));
  for (const e of rec.errors) console.error("shots: " + e);
  console.log(`shots: ${rec.files.size} pictures, ${rec.rows.length} screens, ${rec.errors.length} problems → ${path.relative(ROOT, path.join(outDir, "index.html"))}`);
  return rec.errors.length ? 1 : 0;
}

async function main() {
  const { chromium } = require("@playwright/test"), { browserArgs } = require("../tests/test-env"), { startServer } = require("./serve");
  const site = await startServer(), browser = await chromium.launch({ headless: true, args: browserArgs() });
  try { return await run(site, browser); }
  finally { await Promise.all([browser.close(), site.close()]); }
}

if (require.main === module) main().then(code => { process.exitCode = code; }, e => { console.error(e); process.exitCode = 1; });
module.exports = { buildSheet, slug, VIEWS };
