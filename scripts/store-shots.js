// SPEC-056 AC 8: `npm run store:shots` — the screenshots of the Play listing, in en / es / pt / ru, from the real game on seeded states (the same pages the tests open, driven through window.__bb; no debug overlay, no drawn-over UI):
// - phone: 1920×1080 landscape (a 960×540 phone at pixel ratio 2, the game's phone layout), 8 pictures: the home screen, a level in three worlds (Park, City, Winter), the story's first comic page, the map, the win screen, the online lobby;
// - tablet7 and tablet10: the same eight at 1920×1200 (a 960×600 tablet at ratio 2, and a 1280×800 one at ratio 1.5: the tablet layout, which is the computer's, at two sizes of its own).
// PNGs go to store/shots/<lang>/<set>/<NN>-<name>.png (gitignored: the pictures are made again for every release and uploaded by hand in Play Console; the icon and the feature graphic are `npm run store:assets`).
// A level is the autopilot's play for LEVEL_SECONDS of game time at a fixed seed, so the same run gives the same pictures. The online lobby is the real screen drawn against the tests' mock room (tests/online-mock.js): a room with a few friends.
// Fonts: the machine's own. Options: --out <dir> · --langs en,ru · --sets phone,tablet7 · --only <text in a picture's name>. Exit 0 only when every picture was taken at its size.
/* global window */   // the evaluate bodies run in the page
const fs = require("fs");
const path = require("path");
const { arg } = require("./cli");
// Playwright and the test helpers are required where they are used, never at the top: tests/core/store-shots.test.mjs imports this file for the lists in the dependency-free `core` job (no npm install)
const lib = () => ({ ...require("../tests/helpers"), ...require("../tests/audit-screens") });

const ROOT = path.resolve(__dirname, "..");
const SEED = 20261217;
const LEVEL_SECONDS = 12;   // game time the autopilot plays before a level is photographed
const TOUCH = { hasTouch: true, isMobile: true };
// viewport × deviceScaleFactor = the picture's size; Play wants 16:9 or 16:10 between 320 and 3840 px for phone and tablet pictures
const SETS = [
  { id: "phone", size: [1920, 1080], ctx: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, ...TOUCH }, query: "?phone=1" },
  { id: "tablet7", size: [1920, 1200], ctx: { viewport: { width: 960, height: 600 }, deviceScaleFactor: 2, ...TOUCH }, query: "?phone=0" },
  { id: "tablet10", size: [1920, 1200], ctx: { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, ...TOUCH }, query: "?phone=0" }
];
// the pictures in the order the listing shows them: [file name, what the page does] — `kind` is read by `state` below (it runs in the page); "online" is the lobby, made with the mock room of the audit
const SHOTS = [
  ["home", "home"], ["level-park", "play", "park", 6], ["level-city", "play", "city", 8], ["level-winter", "play", "winter", 8],
  ["story", "story"], ["map", "map"], ["win", "win", "park", 7], ["online", "online"]
].map(([name, kind, world, level], i) => ({ file: `${String(i + 1).padStart(2, "0")}-${name}`, name, kind, world, level }));
const ONLINE_SCREEN = "online step 2 (owner)";   // the audit's name for the lobby with friends in the room (tests/audit-screens.js onlineStates)

/** Runs IN THE PAGE: a kid who has played for a while (so the map and the shop look lived in), then the screen of `shot` */
function state([shot, seed, seconds]) {
  const b = window.__bb, stars = [3, 3, 2, 3, 3, 3, 2, 3, 3, 2, 3, 3];
  b.setProgress(null); b.seedRandom(seed);
  const done = (w, n) => { const p = b.progress.worlds[w]; p.unlocked = n + 1; for (let i = 1; i <= n; i++) { p.won[i] = true; p.stars[i] = stars[i - 1]; } };
  done("park", 11); done("field", 5); done("city", 8); done("winter", 8);
  Object.assign(b.progress, { coins: 240 }); Object.assign(b.progress.inv, { kisses: 3, rescues: 2 });
  for (const k of Object.keys(b.progress.seen)) b.progress.seen[k] = true;   // no "New here!" card, no boss scene on top of the picture
  b.resetMenus();
  if (shot.kind === "home") b.mode = "home";
  else if (shot.kind === "map") { b.world = "park"; b.mode = "map"; }
  else if (shot.kind === "story") b.openScene("intro", null, { mark: false });
  else {
    b.world = shot.world; b.level = shot.level; b.startGame(1);
    if (shot.kind === "win") { b.big.hp = 0; b.giveReward(true); b.mode = "win"; }
    else {
      b.mode = "play"; b.autopilot(true, "careful");
      for (let i = 0, n = Math.round(seconds / b.CFG.STEP); i < n && b.mode === "play"; i++) b.update(b.CFG.STEP);
      b.autopilot(false);
    }
  }
  b.drawNow();
  return b.mode;
}
const WANT_MODE = { home: "home", map: "map", story: "scene", win: "win", play: "play" };

// a PNG's size from its header (no image library: the script needs sharp nowhere)
const pngSize = file => { const b = fs.readFileSync(file); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

// one picture: where it goes, taken, and its size checked against the set's
async function take(page, set, lang, shot, outDir, problems) {
  const file = path.join(outDir, lang, set.id, shot.file + ".png");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await page.screenshot({ path: file });
  const got = pngSize(file);
  if (got[0] !== set.size[0] || got[1] !== set.size[1]) problems.push(`${lang}/${set.id}/${shot.name}: ${got.join("×")} instead of ${set.size.join("×")}`);
}

async function offlineShots(browser, site, set, lang, shots, outDir, problems) {
  const { openGame, frames } = lib(), context = await browser.newContext({ ...set.ctx, bypassCSP: true, serviceWorkers: "block" }), page = await context.newPage();
  try {
    const errors = await openGame(page, { query: set.query, lang, base: site.base });
    await page.waitForFunction(() => window.__bb.artInfo.done);
    for (const shot of shots.filter(s => s.kind !== "online")) {
      const mode = await page.evaluate(state, [shot, SEED, LEVEL_SECONDS]);
      if (mode !== WANT_MODE[shot.kind]) { problems.push(`${lang}/${set.id}/${shot.name}: the game is in "${mode}", not "${WANT_MODE[shot.kind]}"`); continue; }
      await frames(page);
      await take(page, set, lang, shot, outDir, problems);
    }
    if (errors.length) problems.push(`${lang}/${set.id}: page errors: ${errors.slice(0, 3).join("; ")}`);
  } finally { await context.close(); }
}

async function onlineShot(browser, site, set, lang, shot, outDir, problems) {
  const { onlineRun } = lib();
  await onlineRun(browser, { ctxOpts: { ...set.ctx, bypassCSP: true, serviceWorkers: "block" }, query: set.query, base: site.base }, lang, "owner",
    async (page, name) => { if (name === ONLINE_SCREEN) await take(page, set, lang, shot, outDir, problems); });
}

async function run(site, browser) {
  const outDir = path.resolve(ROOT, arg("--out", "store/shots")), { LANGS } = lib();
  const langs = arg("--langs")?.split(",") ?? LANGS, ids = arg("--sets")?.split(","), only = arg("--only", "").toLowerCase();
  const sets = ids ? SETS.filter(s => ids.includes(s.id)) : SETS, shots = SHOTS.filter(s => s.name.includes(only)), problems = [];
  let n = 0;
  for (const lang of langs) for (const set of sets) {
    const t0 = Date.now();
    await offlineShots(browser, site, set, lang, shots, outDir, problems);
    const shot = shots.find(s => s.kind === "online");
    if (shot) await onlineShot(browser, site, set, lang, shot, outDir, problems);
    n += shots.length;
    console.log(`store:shots ${lang} ${set.id}: ${shots.length} pictures in ${Math.round((Date.now() - t0) / 1000)} s`);
  }
  for (const p of problems) console.error("store:shots: " + p);
  console.log(`store:shots: ${n} pictures, ${problems.length} problems → ${path.relative(ROOT, outDir)}`);
  return problems.length ? 1 : 0;
}

async function main() {
  const { chromium } = require("@playwright/test"), { browserArgs } = require("../tests/test-env"), { startServer } = require("./serve");
  const site = await startServer(), browser = await chromium.launch({ headless: true, args: browserArgs() });
  try { return await run(site, browser); }
  finally { await Promise.all([browser.close(), site.close()]); }
}

if (require.main === module) main().then(code => { process.exitCode = code; }, e => { console.error(e); process.exitCode = 1; });
module.exports = { SETS, SHOTS };
