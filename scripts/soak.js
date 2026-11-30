// SPEC-057 AC 3 (soak): a long play session on the phone profile, rendered (not sim), measured every minute. NOT part of any CI job or test run (a dev script, like scripts/perf.js).
//   node scripts/soak.js [--minutes 30] [--sample 60] [--quality medium] [--no-online] [--out reports/soak-<YYYY-MM-DD>.md]
// What one minute is: the next level of the cycle (the six worlds in turn, the levels in turn) played by the autopilot in real time for `sample` seconds minus the menus' time; then the menus
// (home, map, shop, story, home); every 5th minute an online room against a local `wrangler dev` (create, lobby, leave). Measured at the end of each level part, after a forced garbage collection:
//   JS heap (CDP Runtime.getHeapUsage), three.js geometries / textures / programs (renderer.info), draw calls and the frame time p50 / p95 (window.__bb.perf()), CDP Performance metrics (Nodes,
//   JSEventListeners, Documents), and the event listeners of window, document and both canvases (CDP DOMDebugger.getEventListeners).
// Pass (the exit code is 0 only when every row of the verdict passes; docs/process/release-gate.md line 4 lists the same rules): per world, the last cycle's value is within the tolerance of the
// second cycle's (the first cycle warms the caches up; a world with fewer than 3 cycles is not judged, and a row that judges no world fails): JS heap, geometries, textures, shader programs, listeners, JS listeners, DOM nodes ±10 % plus a small
// slack; the frame interval p95 +10 % (+1.5 ms); the JS cost of a frame p95 +25 % (+0.5 ms); no page error; every online room segment ok. GPU memory is not measured, only three.js object counts (geometries,
// textures, programs). With --no-online the online row fails: that is a development run, not a gate run. It prints a table and writes the Markdown report.
/* global window, document */   // the evaluate bodies run in the page
const fs = require("fs");
const path = require("path");
const { chromium } = require("@playwright/test");
const { browserArgs, glBackend } = require("../tests/test-env");
const { startServer } = require("./serve");

const ROOT = path.resolve(__dirname, "..");
const arg = (name, def) => { const i = process.argv.indexOf(name); return i < 0 ? def : process.argv[i + 1]; };
const MINUTES = Number(arg("--minutes", 30)), SAMPLE_S = Number(arg("--sample", 60)), QUALITY = arg("--quality", "medium");
const ONLINE = !process.argv.includes("--no-online");
const DATE = new Date().toISOString().slice(0, 10);
const OUT = path.resolve(ROOT, arg("--out", `reports/soak-${DATE}.md`));
const WORLDS = ["park", "field", "city", "school", "beach", "winter"], LEVELS = [2, 3, 4, 5, 2, 3];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const mb = v => Math.round((v / 1048576) * 10) / 10;

function initScript([quality, onlineUrl]) {
  try { if (!sessionStorage.getItem("soak")) { localStorage.clear(); localStorage.setItem("bebebe-lang", "en"); sessionStorage.setItem("soak", "1"); } } catch (e) { /* ok */ }
  window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; window.__bbQuality = quality;
  if (onlineUrl) window.__bbOnlineUrl = onlineUrl;
  // the cost of the game's own rAF callback (logic + three.js commands), the last 600 frames: the frame INTERVAL is pinned at 16.7 ms by the display, the callback time is what grows when something leaks
  const raf = window.requestAnimationFrame.bind(window), ring = new Float64Array(600);
  let n = 0;
  window.__ft = { ring, get n() { return n; } };
  window.requestAnimationFrame = cb => raf(now => { const t0 = performance.now(); cb(now); ring[n++ % ring.length] = performance.now() - t0; });
}

// everything `run` starts is put in `res` so that `main`'s finally closes it, whatever fails: the browser, the site server, and wrangler (its stop() kills the whole process tree, workerd included, and removes
// its temp dir of Durable Object state)
async function main() {
  const res = { site: null, wrangler: null, browser: null };
  try { process.exitCode = await run(res); }
  finally {
    for (const [name, close] of [["browser", () => res.browser && res.browser.close()], ["site", () => res.site && res.site.close()], ["wrangler", () => res.wrangler && res.wrangler.stop()]]) {
      try { await close(); } catch (e) { console.error(`soak: closing the ${name} failed: ${e.message}`); }
    }
  }
}

async function run(res) {
  const site = res.site = await startServer();
  let wrangler = null;
  if (ONLINE) {
    // the online segments are part of the soak: when the local server cannot start, the run stops here, loudly (a run without them is not a pass)
    try { wrangler = res.wrangler = await (await import("../tests/online/harness.mjs")).startServer({ vars: { TEST_CATCHUP: "1" } }); }
    catch (e) { throw new Error("soak: the online segments need a local `wrangler dev` and it did not start (use --no-online for a development run without them): " + e.message.split("\n")[0], { cause: e }); }
  }
  const browser = res.browser = await chromium.launch({ headless: true, args: browserArgs() });
  const ctx = await browser.newContext({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, bypassCSP: true, serviceWorkers: "block" });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", e => errors.push("pageerror: " + String(e).slice(0, 300)));
  page.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 300)); });
  await page.addInitScript(initScript, [QUALITY, wrangler ? wrangler.ws : null]);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Performance.enable");
  await cdp.send("HeapProfiler.enable");
  await cdp.send("DOMDebugger.enable").catch(() => {});
  await page.goto(site.base + "index.html?phone=1");
  await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 60_000 });
  const gl = await page.evaluate(() => { const c = document.createElement("canvas"), g = c.getContext("webgl2"); const e = g && g.getExtension("WEBGL_debug_renderer_info"); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "?"; });
  const env = { backend: glBackend(), renderer: gl, viewport: "667×375 @2x, ?phone=1", quality: QUALITY, minutes: MINUTES, chromium: browser.version(), node: process.version, started: new Date().toISOString() };
  console.log("soak:", JSON.stringify(env));

  const listenersOf = async expr => {
    try {
      const { result } = await cdp.send("Runtime.evaluate", { expression: expr });
      if (!result.objectId) return null;
      const { listeners } = await cdp.send("DOMDebugger.getEventListeners", { objectId: result.objectId });
      return listeners.length;
    } catch (e) { return null; }
  };
  const sample = async minute => {
    await cdp.send("HeapProfiler.collectGarbage");
    const heap = await cdp.send("Runtime.getHeapUsage");
    const metrics = Object.fromEntries((await cdp.send("Performance.getMetrics")).metrics.map(m => [m.name, m.value]));
    const p = await page.evaluate(() => {
      const r = window.__bb.perf(), b = window.__bb;
      const ft = Array.from(window.__ft.ring.subarray(0, Math.min(window.__ft.n, 600))).sort((x, y) => x - y), at = q => (ft.length ? Math.round(ft[Math.min(ft.length - 1, Math.floor(q * ft.length))] * 100) / 100 : 0);
      return { jsP50: at(0.5), jsP95: at(0.95), jsMax: at(1), hugs: b.stats ? b.stats.hugs : null, mode: b.mode, level: r.level, frames: r.frames, fps: r.fps, p50: r.frameMs.p50, p95: r.frameMs.p95, max: r.frameMs.max, calls: r.draw.calls, tris: r.draw.triangles, geo: r.memory && r.memory.geometries, tex: r.memory && r.memory.textures,
        programs: r.programs, caches: r.caches, artMB: Math.round(r.artBytes / 1048576 * 10) / 10, tier: r.tier.name, ratio: r.gameRealRatio };
    });
    const ls = { window: await listenersOf("window"), document: await listenersOf("document"), game: await listenersOf("document.getElementById('game')"), gl: await listenersOf("document.getElementById('gl')") };
    const s = { minute, heapMB: mb(heap.usedSize), heapTotalMB: mb(heap.totalSize), nodes: metrics.Nodes, jsListeners: metrics.JSEventListeners, documents: metrics.Documents, ...p, listeners: ls,
      listenersSum: [ls.window, ls.document, ls.game, ls.gl].reduce((a, v) => a + (v || 0), 0) };
    return s;
  };

  const samples = [], events = [];
  const playLevel = async (world, level) => {
    await page.evaluate(([w, n]) => { const b = window.__bb; b.autopilot(true, "careful"); b.world = w; b.level = n; b.startGame(1); }, [world, level]);
  };
  const restartIfOver = async (world, level) => {
    const mode = await page.evaluate(() => window.__bb.mode);
    if (mode !== "play") { events.push(`${world} ${level}: level ended early (${mode})`); await playLevel(world, level); }
    return mode;
  };
  const menus = async () => {
    for (const m of ["home", "map", "shop", "story", "home"]) { await page.evaluate(x => { window.__bb.mode = x; }, m); await sleep(1500); }
  };
  const onlineSegment = async () => {
    if (!wrangler) return "skipped";
    await page.evaluate(() => { window.__bb.mode = "home"; window.__bb.openOnline(); window.__bb.createOnline(); });
    const ok = await page.waitForFunction(() => { const o = window.__bb.online; return o.status === "open" && o.state && o.slot >= 0; }, null, { timeout: 20_000 }).then(() => true, () => false);
    await sleep(4000);
    await page.evaluate(() => { window.__bb.leaveOnline(); window.__bb.mode = "home"; });
    await sleep(1000);
    return ok ? "ok" : "no lobby";
  };

  const t0 = Date.now();
  for (let k = 0; k < MINUTES; k++) {
    const world = WORLDS[k % WORLDS.length], level = LEVELS[k % WORLDS.length];   // the same level of a world each cycle: the cycles are comparable
    const minuteStart = Date.now();
    await playLevel(world, level);
    const playMs = Math.max(10_000, SAMPLE_S * 1000 - 20_000);
    const until = Date.now() + playMs;
    while (Date.now() < until) { await sleep(Math.min(5000, until - Date.now())); await restartIfOver(world, level); }
    const s = await sample(k + 1);
    s.world = world; s.lvl = level;
    samples.push(s);
    console.log(`soak ${String(k + 1).padStart(2)}/${MINUTES} ${world.padEnd(6)} L${level} heap ${s.heapMB} MB geo ${s.geo} tex ${s.tex} prog ${s.programs} listeners ${s.listenersSum} (js ${s.jsListeners}) nodes ${s.nodes} calls ${s.calls} interval p95 ${s.p95} ms, JS p50 ${s.jsP50} p95 ${s.jsP95} ms, hugs ${s.hugs}`);
    await page.evaluate(() => { window.__bb.autopilot(false); window.__bb.mode = "home"; });
    await menus();
    if ((k + 1) % 5 === 0) events.push(`minute ${k + 1}: online room ${await onlineSegment()}`);
    const rest = SAMPLE_S * 1000 - (Date.now() - minuteStart);
    if (rest > 0) await sleep(rest);
  }
  const elapsedMin = (Date.now() - t0) / 60000;
  const errLog = await page.evaluate(() => { try { return window.__bb.errorLog.length; } catch (e) { return -1; } });

  // ---------- verdict ----------
  const verdict = [];
  const byWorld = Object.fromEntries(WORLDS.map(w => [w, samples.filter(s => s.world === w)]));
  const cmp = (name, get, tolerance = 0.1, slack = 0) => {
    const bad = [];
    let judged = 0;
    for (const w of WORLDS) {
      const list = byWorld[w];
      if (list.length < 3) continue;            // at least: warm-up cycle, a reference cycle and a last one
      const ref = list[1], last = list[list.length - 1], a = get(ref), b = get(last);
      if (a == null || b == null) continue;
      judged++;
      if (b > a * (1 + tolerance) + slack) bad.push(`${w}: ${a} → ${b}`);
    }
    // a row that judged no world (too few cycles, a metric missing) is not a pass
    if (judged === 0) bad.push("no world judged (fewer than 3 cycles, or the metric is missing)");
    verdict.push({ name, pass: bad.length === 0, detail: bad.length ? bad.join("; ") : `last cycle ≤ second cycle +${tolerance * 100} %` });
  };
  cmp("JS heap", s => s.heapMB, 0.1, 1);
  cmp("geometries", s => s.geo, 0.1, 5);
  cmp("textures", s => s.tex, 0.1, 5);
  cmp("shader programs", s => s.programs, 0.1, 2);
  cmp("event listeners (window + document + canvases)", s => s.listenersSum, 0.1, 3);
  cmp("JS listeners (CDP metric)", s => s.jsListeners, 0.1, 5);
  cmp("DOM nodes", s => s.nodes, 0.1, 50);
  cmp("frame interval p95", s => s.p95, 0.1, 1.5);
  cmp("JS frame cost p95", s => s.jsP95, 0.25, 0.5);
  const roomRuns = events.filter(e => /online room/.test(e)), roomBad = roomRuns.filter(e => !/online room ok$/.test(e));
  verdict.push({ name: "online room segments", pass: ONLINE && roomRuns.length > 0 && roomBad.length === 0, detail: !ONLINE ? "skipped by --no-online (a development run, not a gate run)" : roomRuns.length === 0 ? "none ran (the run is shorter than 5 minutes)" : roomBad.length ? roomBad.join("; ") : `${roomRuns.length} of ${roomRuns.length} ok` });
  verdict.push({ name: "page errors", pass: errors.length === 0 && errLog <= 0, detail: errors.length ? errors.slice(0, 5).join(" | ") : `none (the game's own error log: ${errLog})` });
  // a straight-line fit of the heap over the whole run (MB per minute), for the record
  const n = samples.length, xs = samples.map(s => s.minute), ys = samples.map(s => s.heapMB), mx = xs.reduce((a, v) => a + v, 0) / n, my = ys.reduce((a, v) => a + v, 0) / n;
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / xs.reduce((a, x) => a + (x - mx) ** 2, 0);

  const lines = [];
  lines.push(`# Soak test, ${DATE} (docs/process/release-gate.md line 4)`, "");
  lines.push(`Run: ${env.started}; ${MINUTES} samples, one a minute, ${elapsedMin.toFixed(1)} minutes of wall time. ${env.chromium}, ${env.node}.`);
  lines.push(`GL backend: ${env.backend} — ${env.renderer}. Page: \`index.html?phone=1\`, ${env.viewport}, quality pinned to \`${env.quality}\`, served by \`scripts/serve.js\`; autopilot "careful"; online room against a local \`wrangler dev\` every 5th minute.`, "");
  lines.push("| min | world | lvl | heap MB | geo | tex | prog | listeners | JS listeners | nodes | calls | interval p95 ms | JS p50 ms | JS p95 ms | hugs |", "|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const s of samples) lines.push(`| ${s.minute} | ${s.world} | ${s.lvl} | ${s.heapMB} | ${s.geo} | ${s.tex} | ${s.programs} | ${s.listenersSum} | ${s.jsListeners} | ${s.nodes} | ${s.calls} | ${s.p95} | ${s.jsP50} | ${s.jsP95} | ${s.hugs} |`);
  lines.push("", `Heap trend over the run: ${slope >= 0 ? "+" : ""}${slope.toFixed(3)} MB per minute (least squares, all samples; the worlds differ, so look at the per-world verdicts).`, "");
  lines.push("## Verdict", "", "| check | result | detail |", "|---|---|---|");
  for (const v of verdict) lines.push(`| ${v.name} | ${v.pass ? "pass" : "**FAIL**"} | ${v.detail} |`);
  lines.push("", "Events: " + (events.length ? events.join("; ") : "none"));
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, lines.join("\n") + "\n");
  fs.writeFileSync(OUT.replace(/\.md$/, ".json"), JSON.stringify({ env, samples, verdict, events, errors: errors.slice(0, 20), slope }, null, 1));
  console.log(lines.join("\n"));
  return verdict.every(v => v.pass) ? 0 : 1;
}
main().catch(e => { console.error(e); process.exitCode = 2; });
