// SPEC-057 AC 3 (the service worker): what tests/pwa.spec.js does not already say — a rollback to an older worker and forward again, no cache growth from query strings on the shell (a
// navigation is the one request an outside page can make us answer), no write of a versioned module or an arbitrary URL at runtime, and nothing of the online origin in sw.js.
// Covered elsewhere (tests/pwa.spec.js): the update path with an open tab ("a new worker with other modules taking over a running page", "a first visit sees a later update", "a new shell never loads an
// old module"), old caches removed, a half-installed update, an online request is never served from a cache. Results: reports/prerelease-checks-2026-12.md.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("./pw");
const { step, ROOT } = require("./helpers");
const { makeServer } = require("../scripts/serve");

test.use({ serviceWorkers: "allow" });
const SW_SRC = fs.readFileSync(path.join(ROOT, "sw.js"), "utf8");
const SW_BUILD = Number((SW_SRC.match(/const SW_BUILD\s*=\s*(\d+)/) || [])[1]);
const SRC_HASH = (SW_SRC.match(/const SRC_HASH\s*=\s*"([^"]+)"/) || [])[1];
const SW_VERSION = (SW_SRC.match(/const SW_VERSION\s*=\s*"([^"]+)"/) || [])[1];

const waitForSW = page => page.waitForFunction(() => !!(navigator.serviceWorker && navigator.serviceWorker.controller), null, { timeout: 30_000 });
// a game page on its own server (so a test can swap sw.js and index.html), the page idle (sim) before the test starts — as pwa.spec.js does
async function withServer(page, override, fn) {
  const server = makeServer({ override: p => override.fn(p) });
  await new Promise(r => server.listen(0, r));
  try {
    const base = `http://localhost:${server.address().port}/`;
    await page.addInitScript(() => { window.__bbQuality = "high"; window.__bbNoIntro = true; window.__bbNoTutorial = true; window.__bbNoTips = true; });
    await page.goto(base);
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 30_000 });
    await waitForSW(page);
    await page.waitForFunction(() => window.__bb.artInfo.done, null, { timeout: 60_000 });
    await page.evaluate(() => { window.__bb.sim(true); });
    await fn(base);
  } finally { server.close(); }
}
const version = page => page.evaluate(() => new Promise(res => {
  const ch = new MessageChannel();
  ch.port1.onmessage = e => res(e.data.version);
  navigator.serviceWorker.getRegistration().then(r => r.active.postMessage({ type: "VERSION" }, [ch.port2]));
}));
const cacheNames = page => page.evaluate(async () => (await caches.keys()).sort());
const update = page => page.evaluate(async () => { await (await navigator.serviceWorker.getRegistration()).update(); });

test("rollback: an older worker (the previous build) installs over the current one, the game still starts offline, and rolling forward again downloads nothing", async ({ page, context }) => {
  test.slow();
  const ov = { fn: () => null }, asked = [];
  await withServer(page, ov, async () => {
    const names = await cacheNames(page);
    const older = SW_SRC.replace(/const SW_BUILD\s*=\s*\d+/, `const SW_BUILD = ${SW_BUILD - 1}`).replace(/const SW_VERSION\s*=\s*"[^"]+"/, 'const SW_VERSION = "bebebe-0.0.1-rollback"');
    ov.fn = p => (p === "/sw.js" ? older : null);
    await update(page);
    await expect.poll(() => version(page), { timeout: 60_000 }).toBe("bebebe-0.0.1-rollback");
    const during = await cacheNames(page);
    // the rollback's own caches are complete and the newer ones are still there (the last one of each kind is kept), so the next roll forward is free
    expect(during.filter(n => n.startsWith(`bebebe-b${SW_BUILD - 1}-`)).length, "the older build's caches").toBeGreaterThanOrEqual(3);
    for (const n of names) expect(during, `the newer cache ${n} survives the rollback`).toContain(n);
    // offline: the rolled-back page runs
    await context.setOffline(true);
    await page.reload();
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 30_000 });
    await page.evaluate(() => { window.__bb.seedRandom(2); window.__bb.startGame(1); });
    await step(page, 1);
    expect(await page.evaluate(() => window.__bb.mode)).toBe("play");
    await context.setOffline(false);
    // forward again
    ov.fn = p => { if (p !== "/sw.js") asked.push(p); return null; };
    await update(page);
    await expect.poll(() => version(page), { timeout: 60_000 }).toBe(SW_VERSION);
    expect([...new Set(asked)].filter(p => p !== "/" && p !== "/index.html"), "downloaded when rolling forward").toEqual([]);
  });
});

test("a navigation with a query string on the shell: how many cache entries it adds (an outside page can navigate us to any query) — BUG if each distinct query is stored", async ({ page }) => {
  test.slow();
  const ov = { fn: () => null };
  await withServer(page, ov, async base => {
    const srcName = (await cacheNames(page)).find(n => /-src-/.test(n));
    const count = () => page.evaluate(async n => { const keys = (await (await caches.open(n)).keys()).map(r => r.url); return { all: keys.length, withQuery: keys.filter(u => u.includes("?") && !/\?v=/.test(u)).length }; }, srcName);
    const before = await count();
    for (let i = 0; i < 8; i++) {
      await page.goto(`${base}?room=ABCDE&x=${i}`);
      await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 30_000 });
    }
    await page.goto(base);                                      // (a navigation that is not a query: no entry either way)
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 30_000 });
    await page.waitForTimeout(500);                             // the writes are waitUntil'd: let them finish
    const after = await count();
    console.log(`shell cache entries: ${before.all} before, ${after.all} after 8 navigations with distinct query strings (${after.withQuery} of them with a query)`);
    test.fail(after.withQuery > 0, "KNOWN BUG (SPEC-057 step 2, LOW): sw.js rememberShell() puts the shell under the request's full URL, so every distinct ?query a navigation carries adds a copy of index.html to the src cache (sw.js rememberShell, put(request, copy)); fix: put under the scope root / index.html key");
    expect(after.withQuery, "no entry with a query string").toBe(0);
    expect(after.all - before.all).toBeLessThanOrEqual(1);
  });
});

test("a versioned module or an arbitrary URL asked for at runtime is never written to a cache (modules and vendor: never written)", async ({ page }) => {
  const ov = { fn: () => null };
  await withServer(page, ov, async () => {
    const snapshot = () => page.evaluate(async () => { const out = {}; for (const k of (await caches.keys()).sort()) out[k] = (await (await caches.open(k)).keys()).map(r => r.url).sort(); return out; });
    const before = await snapshot();
    await page.evaluate(async () => {
      await fetch("./src/core/util.js?v=deadbeef00").catch(() => {});               // a versioned module URL nobody precached
      await fetch("./src/core/util.js?v=deadbeef00&x=" + "A".repeat(2000)).catch(() => {});
      await fetch("./src/core/util.js").catch(() => {});                             // unversioned: network only
      await fetch("./vendor/three/three.module.js?v=bogus").catch(() => {});
      await fetch("./icons/icon-192.png?junk=1").catch(() => {});
      await fetch("./manifest.webmanifest?x=1").catch(() => {});
      await fetch("./nothing-here?x=1").catch(() => {});
    });
    await page.waitForTimeout(400);
    expect(await snapshot(), "no cache changed").toEqual(before);
  });
});

test("KNOWN LIMIT: a sprite asked for with an extra query string IS stored under that URL (the assets rule keeps what the page asked for) — only the page's own code asks, an outside page cannot", async ({ page }) => {
  const ov = { fn: () => null };
  await withServer(page, ov, async () => {
    const assets = (await cacheNames(page)).find(n => /-assets-/.test(n));
    const n0 = await page.evaluate(async n => (await (await caches.open(n)).keys()).length, assets);
    await page.evaluate(async () => { for (let i = 0; i < 5; i++) await fetch("./assets/main_tile.webp?q=" + i).catch(() => {}); });
    await page.waitForTimeout(400);
    const n1 = await page.evaluate(async n => (await (await caches.open(n)).keys()).length, assets);
    console.log(`sprite cache: ${n0} → ${n1} entries after 5 fetches of one sprite with different queries (same-origin script only)`);
    expect(n1 - n0, "documented: the assets rule stores each URL").toBe(5);
  });
});

test("offline: a shell URL with any query string opens the cached game (ignoreSearch), and a room link keeps its code", async ({ page, context }) => {
  const ov = { fn: () => null };
  await withServer(page, ov, async base => {
    await context.setOffline(true);
    await page.goto(`${base}?room=ZZZZZ&nonsense=%3Cb%3E`);   // (no `server=` here: this test must never name a real server, even though the page is offline)
    await page.waitForFunction(() => window.__bbReady === true, null, { timeout: 30_000 });
    expect(await page.evaluate(() => document.querySelector("meta[name=src-hash]").content)).toBe(SRC_HASH);
    // the link's code reached the game: once the home screen is up it tries the room (offline: it fails as unreachable, but the code is the link's)
    await expect.poll(() => page.evaluate(() => window.__bb.online.code), { timeout: 20_000 }).toBe("ZZZZZ");
    await context.setOffline(false);
  });
});

test("sw.js names no online host or route: the worker's fetch handler leaves every other origin alone, and the source holds no workers.dev address, /rooms, /ws or wss:", { tag: "@fast" }, () => {
  const code = SW_SRC.replace(/\/\/.*$/gm, "");
  expect(code).not.toMatch(/workers\.dev|wss?:|["'`]\/(rooms|ws)\b|bebebe-online/);
  expect(code).toMatch(/if \(!local\) return;/);
  // and the Worker's addresses are in no precache list either
  const deploy = fs.readFileSync(path.join(ROOT, "src", "core", "deploy.js"), "utf8");
  const hosts = [...deploy.matchAll(/(?:wss?|https?):\/\/([a-z0-9.-]+)/g)].map(m => m[1]).filter(h => !/^localhost$|^127\./.test(h));
  for (const h of hosts) expect(SW_SRC, `sw.js mentions ${h}`).not.toContain(h);
});
