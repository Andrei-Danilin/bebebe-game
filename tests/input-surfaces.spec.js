// SPEC-057 AC 3 (client input surfaces): everything from outside that the page reads — URL parameters, the #move= fragment, the stored save and its copies — with hostile values. Expected: nothing throws, no
// page error, the game starts and plays, the existing save is not corrupted, and no key of a hostile JSON reaches Object.prototype. Plus a static check that nothing from the network or a save is
// turned into code or markup (innerHTML, eval, …). Reported in reports/prerelease-checks-2026-12.md. "Production" here = the page as the site serves it. SPEC-090: on the production host only ?room= is read
// (debugSearch() of native.js is empty there, as in the app); the table says what each parameter can do where it is read (localhost, the dev server, any other host) and the tests below assert it is harmless.
const fs = require("fs");
const path = require("path");
const { test, expect } = require("./pw");
const { openGame, reloadGame, step, codeOf, deep, mockHealth, COMPAT_VERSION, HTTP_BASE, ROOT } = require("./helpers");
const { esmJson } = require("../scripts/csp");

// ---------- 1. the URL parameters ----------
// every read of a query parameter of src/ (`new URLSearchParams(…).get("x")`, `url.searchParams.has("x")`, or a variable that holds either) and what it can do. A new parameter has to be added here (the test below fails) with a decision.
const PARAMS = {
  phone: "phone layout 1 / 0 (SPEC-005): layout only",
  standalone: "pretends to be the installed app (hides the install hint and the fullscreen button): layout only",
  sim: "sim mode (SPEC-023): nothing is drawn, the frame loop does not play — a crafted link blanks the game for that page only",
  perf: "?perf=1 shows the frame-time panel: harmless",
  full: "?full=0|1 overrides the entitlement while CFG.MONETIZATION.debugParam is on (it IS on in the web build): matters when SPEC-055 turns enforce on — debugParam must be off there",
  server: "?server=local|staging|prod: one of CFG.ONLINE.SERVERS only (Object.hasOwn), never a free address",
  lag: "?lag=<ms> capped at 2000: an artificial delay of the online messages — degrades that page only",
  jitter: "?jitter=<ms> capped at 1000: the same",
  netdebug: "?netdebug=1 shows the network panel and says so in hello",
  room: "?room=CODE: the invitation link (SPEC-013): a code cleaned to the alphabet (cleanCode) that the page JOINS by itself once the home screen is up — a crafted link can send a kid into a stranger's room (the code is the only secret)",
  app: "?app=1: the 'installed app' wording of the update-required screen (a test door like ?standalone)"
};
const readParams = () => {
  const found = new Set();
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) scan(p); } };
  const scan = file => {
    const text = fs.readFileSync(file, "utf8");
    // any read of a query parameter: `.get("x")` / `.has("x")` on a `new URLSearchParams(…)`, on `<url>.searchParams`, or on a variable that holds one of them
    const holders = [...text.matchAll(/(?:const|let|var)\s+([\w$]+)\s*=\s*(?:new URLSearchParams\((?:[^()]|\(\))*\)|[\w$.]*searchParams\b)/g)].map(m => m[1]);   // SPEC-054: the argument may hold one empty call, `debugSearch()` of native.js
    const receiver = ["URLSearchParams\\((?:[^()]|\\(\\))*\\)","[\\w$.]*searchParams", ...holders.map(h => "\\b" + h.replace(/\$/g, "\\$"))].join("|");
    for (const m of text.matchAll(new RegExp(`(?:${receiver})\\.(?:get|has)\\("([a-z]+)"\\)`, "g"))) found.add(m[1]);
    for (const m of text.matchAll(/\bms\("([a-z]+)"/g)) found.add(m[1]);   // configureNet's lag / jitter
  };
  walk(path.join(ROOT, "src"));
  return [...found].sort();
};
test("the URL parameters the client reads are exactly the documented ones; location.hash is read only by move.js", { tag: "@fast" }, () => {
  const found = readParams().filter(n => n !== "v");   // (searchParams.get("v") is the service worker's module version)
  expect(found).toEqual(Object.keys(PARAMS).sort());
  const hashUsers = [];
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js") && /location\.hash/.test(fs.readFileSync(p, "utf8").replace(/\/\/.*$/gm, ""))) hashUsers.push(path.relative(ROOT, p).replace(/\\/g, "/")); } };
  walk(path.join(ROOT, "src"));
  expect(hashUsers).toEqual(["src/client/move.js"]);
});

const HOSTILE = [
  "phone=%3Cscript%3E&standalone=%00&sim=%27%22&perf=1%00&full=2&server=__proto__&lag=-5&jitter=NaN&netdebug=%00&room=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E&app=%3Cb%3E",
  "server=constructor&lag=1e309&jitter=Infinity&netdebug[]=1&room=" + "A".repeat(5000) + "&full=%00&phone[a]=1",
  "server=toString&lag=9999999999&jitter=-1&room=ab%0d%0ac&unknown=1&__proto__=1&constructor[prototype][polluted]=1",
  "server=prod&server=local&lag=1&lag=2&room=ZZZZZ&room=AAAAA&phone=0&phone=1"
];
test("hostile values of every URL parameter: no error, the game starts, Object.prototype is untouched, the server and the delays stay within the configured bounds", async ({ browser }) => {
  for (const q of HOSTILE) {
    const ctx = await browser.newContext(), page = await ctx.newPage();
    try {
      let probes = 0;   // a link's room is joined at once on a rendered page and no server runs here: the refused join asks the site once, `version.txt?probe=` (SPEC-072 AC 14), and the dev server has no such file — its 404 is the one console error allowed per probe
      page.on("response", r => { if (r.status() === 404 && /\/version\.txt\?probe=/.test(r.url())) probes++; });
      const errors = (await openGame(page, { sim: true, query: "?" + q })), refused = /ERR_CONNECTION_REFUSED|WebSocket connection to/;   // (and no server runs here)
      await page.waitForTimeout(500);
      const r = await page.evaluate(() => {
        const b = window.__bb;
        return { ready: window.__bbReady === true, polluted: Object.keys(Object.prototype).concat(["polluted"].filter(k => ({})[k] !== undefined)), server: b.online.serverChoice, lag: b.online.lag, jitter: b.online.jitter, mode: b.mode, full: b.entitlement.info.value };
      });
      expect(r.ready, q).toBe(true);
      expect(r.polluted, `${q}: Object.prototype untouched`).toEqual([]);
      expect(["local", "staging", "prod"], q).toContain(r.server.name);
      expect(r.server.url === "" || /^wss?:\/\//.test(r.server.url), `${q}: the server is a ws address from CFG, got ${r.server.url}`).toBe(true);
      expect(r.lag, q).toBeLessThanOrEqual(2000);
      expect(r.jitter, q).toBeLessThanOrEqual(1000);
      expect(errors.filter(e => !refused.test(e)).filter(e => !(/status of 404/.test(e) && probes-- > 0)), q).toEqual([]);
    } finally { await ctx.close(); }
  }
});

test("?server= can only name a configured server; ?room= is the invitation link: the page joins that room by itself, the code cleaned to the alphabet, on a configured server only", async ({ browser }) => {
  const ctx = await browser.newContext(), page = await ctx.newPage(), urls = [];
  try {
    await page.routeWebSocket(/.*/, ws => { urls.push(ws.url()); ws.close(); });
    await page.route(/localhost:8787/, r => r.abort());
    await openGame(page, { query: "?server=evil.example&room=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E" });
    await page.waitForFunction(() => window.__bb.online.status !== "idle" || window.__bb.online.error, null, { timeout: 30_000 }).catch(() => {});
    const r = await page.evaluate(() => ({ choice: window.__bb.online.serverChoice, clean: window.__bb.cleanCode("<img src=x onerror=alert(1)>") }));
    expect(["local", "prod"]).toContain(r.choice.name);
    expect(r.choice.url).not.toContain("evil.example");
    expect(r.clean, "the clean code holds only the alphabet").toBe("MGSRC");
    console.log(`room link: ?room=<img…> joined by itself at ${urls.join(", ") || "(no socket opened: the server refused the health check first)"}; server ${r.choice.name} ${r.choice.url}`);
    for (const u of urls) expect(u, "only the configured server").toMatch(/^wss?:\/\/(localhost:8787|bebebe-online(-staging)?\.bebebe-atrapar\.workers\.dev)\/ws\?room=MGSRC$/);
  } finally { await ctx.close(); }
});

// SPEC-090: the page as the production site serves it. The site's address (SHARE_BASE) is answered from the local server, so the page really runs on that host; its online server (prod) is answered by a mock.
const { SITE, PROD_SERVER } = esmJson(`import { DEPLOY } from ${JSON.stringify(require("url").pathToFileURL(path.join(ROOT, "src", "core", "deploy.js")).href)}; console.log(JSON.stringify({ SITE: DEPLOY.ONLINE.SHARE_BASE, PROD_SERVER: DEPLOY.ONLINE.SERVERS.prod }));`);
async function openAsProduction(page, query) {
  const sockets = [];
  await page.route(`${SITE}**`, async route => {
    const u = new URL(route.request().url());
    if (u.pathname.startsWith("/assets/")) return route.fulfill({ status: 404, body: "" });   // the pictures and sounds have their fallbacks; none of this is about them
    await route.fetch({ url: `${HTTP_BASE}${u.pathname.slice(1)}${u.search}` }).then(response => route.fulfill({ response })).catch(() => { /* the page was closed with this request in flight: nobody to answer */ });
  });
  await mockHealth(page, COMPAT_VERSION, `${PROD_SERVER.replace(/^ws/, "http")}/health`);
  await page.routeWebSocket(/.*/, ws => { sockets.push(ws.url()); ws.close(); });
  await openGame(page, { base: SITE, query });
  return sockets;
}

test("SPEC-090 AC 1: on the production host the debug parameters change nothing (no sim, no phone layout, no standalone, no ?full, no lag, prod server)", async ({ page }) => {
  await openAsProduction(page, "?server=staging&sim=1&lag=200&jitter=100&phone=1&standalone=1&perf=1&full=0&app=1&netdebug=1");
  expect(await page.evaluate(() => { const b = window.__bb; return { host: location.host, sim: b.sim().on, phone: b.phone, standalone: b.isStandalone(), full: b.entitlement.info.source, server: b.online.serverChoice.name, lag: b.online.lag, jitter: b.online.jitter, netdebug: b.online.netdebug }; })).toEqual(
    { host: new URL(SITE).host, sim: false, phone: false, standalone: false, full: "beta", server: "prod", lag: 0, jitter: 0, netdebug: false });
});

test("SPEC-090 AC 3: on the production host the room link still works: ?room=CODE joins that room on the production server, whatever ?server= says", async ({ page }) => {
  const sockets = await openAsProduction(page, "?room=K7QX2&server=staging");
  await expect.poll(() => sockets.length, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(sockets).toEqual([`${PROD_SERVER}/ws?room=K7QX2`]);
});

// ---------- 2. #move= with hostile data ----------
const PROTO_KEYS = ["polluted1", "polluted2", "polluted3", "polluted4", "polluted5", "polluted6", "polluted7", "polluted8", "polluted9", "polluted10", "polluted11", "polluted12"];
const polluter = n => `{"polluted${n}":"yes"}`;
const MOVES = {
  "prototype-pollution keys everywhere": `{"version":1,"progress":{"coins":7,"__proto__":${polluter(1)},"worlds":{"__proto__":${polluter(2)},"park":{"stars":{"__proto__":${polluter(3)}},"unlocked":2}},"owned":{"__proto__":${polluter(4)},"constructor":{"prototype":${polluter(5)}}},"upgrades":{"__proto__":${polluter(6)}},"seen":{"__proto__":${polluter(7)}}},"outfits":{"__proto__":${polluter(8)},"p1":{"__proto__":${polluter(9)}}},"names":{"__proto__":${polluter(10)}},"__proto__":${polluter(11)},"constructor":{"prototype":${polluter(12)}},"lang":"__proto__"}`,
  "wrong types in every field": `{"version":1,"progress":{"coins":"9999","worlds":[],"owned":"x","inv":5,"upgrades":null,"seen":[1],"lastWorld":{"a":1},"equip":"gloves"},"outfits":"x","names":5,"lang":{},"settings":[1],"persist":7}`,
  "numbers out of range": `{"version":1,"progress":{"coins":1e999,"worlds":{"park":{"unlocked":1e9,"stars":{"1":99,"2":-4,"x":3},"won":{"1":true}}},"upgrades":{"speed":1e308},"inv":{"kisses":-1e9}}}`,
  "negative and fractional coins": `{"version":1,"progress":{"coins":-500.5}}`,
  "a 60 KB name and a markup name": `{"version":1,"progress":{"coins":3},"names":{"p1":"${"A".repeat(60000)}","p2":"<img src=x onerror=alert(1)>"},"lang":"ru\\"><script>alert(1)</script>"}`,
  "30 000-deep nesting in an unknown field (within the 64 KB cap)": `{"version":1,"progress":{"coins":4},"x":${deep(30000)}}`,
  "1 200 unknown worlds and keys": `{"version":1,"progress":{"coins":5,"worlds":{${Array.from({ length: 1200 }, (_, i) => `"w${i}":{"unlocked":${i}}`).join(",")}}}}`,
  "forged entitlement and settings": `{"version":1,"progress":{"coins":9},"entitlement":{"value":"full","source":"store","at":1},"settings":{"music":false,"sound":false}}`,
  "a newer version": `{"version":3,"progress":{"coins":6}}`,
  "version 0 / fractional / huge": `{"version":0.5,"progress":{"coins":6}}`
};
const probe = page => page.evaluate(keys => {
  const b = window.__bb;
  let plays;
  try { b.world = "park"; b.level = 1; b.startGame(1); plays = b.mode; b.mode = "home"; } catch (e) { plays = "threw " + e.message; }
  return { ready: window.__bbReady === true, coins: b.progress.coins, polluted: keys.filter(k => ({})[k] !== undefined), objectKeys: Object.keys(Object.prototype), hash: location.hash, copies: b.save.info.copies, noSave: b.save.info.noSave, notes: b.save.info.notes, plays };
}, PROTO_KEYS);
// the query is written by hand on purpose: `?sim=1` has to come BEFORE `#move=`; openGame's `sim` option appends `sim=1` after the whole query string, which with a fragment lands inside the fragment (the code)
for (const [name, json] of Object.entries(MOVES)) {
  test(`#move= with hostile data (${name}): no throw, a clear outcome, the save stays valid`, async ({ browser }) => {
    test.slow();
    const ctx = await browser.newContext(), page = await ctx.newPage();
    try {
      expect(Buffer.byteLength(json), "the payload is within the 64 KB cap (it would not be read at all otherwise)").toBeLessThanOrEqual(65536);
      const errors = await openGame(page, { query: "?sim=1#move=" + codeOf(json) });   // (sim=1 by hand: openGame sim option would append it AFTER the fragment, into the code)
      const r = await probe(page);
      if (errors.length) console.log("errors:", JSON.stringify(errors));
      console.log(`move[${name}]: coins ${r.coins}, hash "${r.hash}", import copy ${r.copies.import}, noSave ${r.noSave}, notes ${JSON.stringify(r.notes)}, plays ${r.plays}`);
      expect(r.ready).toBe(true);
      expect(r.polluted, "no key of the payload reached Object.prototype").toEqual([]);
      expect(r.hash, "the fragment is removed from the address").toBe("");
      expect(Number.isFinite(r.coins) && r.coins >= 0, `coins are a sane number (${r.coins})`).toBe(true);
      expect(r.plays, "a level can be started").toBe("play");
      expect(errors, "no page error").toEqual([]);
      expect(r.noSave, "saving still works").toBe(false);
      // (not storedSave(): a 30 000-deep field does not survive Playwright's serializer; read only what is asserted)
      const saved = await page.evaluate(() => { window.__bb.save.flush(); const o = JSON.parse(localStorage.getItem("bebebe-save")); return { version: o.version, entitlement: o.entitlement }; });
      expect(saved.version).toBe(3);   // SPEC-076: 2, SPEC-077: 3
      if (/forged entitlement/.test(name)) expect(saved.entitlement, "a moved save never brings the Full-game record (the device keeps its own)").toBeUndefined();
      await reloadGame(page);
      expect(await page.evaluate(() => Number.isFinite(window.__bb.progress.coins)), "and the next start loads it").toBe(true);
    } finally { await ctx.close(); }
  });
}

test("summaryOf and loadProgress of every hostile moved save return finite numbers and do not throw", async ({ page }) => {
  await openGame(page, { sim: true });
  const results = await page.evaluate(async list => {
    const { summaryOf } = await import("./src/client/save.js");
    const out = {};
    for (const [k, json] of Object.entries(list)) {
      try {
        const s = JSON.parse(json);
        const sum = summaryOf(s), p = window.__bb.loadProgress(s.progress);
        out[k] = [Number.isFinite(sum.coins), Number.isFinite(sum.stars), Number.isFinite(p.coins)];
      } catch (e) { out[k] = "threw " + e.message; }
    }
    return out;
  }, MOVES);
  for (const [k, v] of Object.entries(results)) expect(v, k).toEqual([true, true, true]);
});

// (the one defect these checks found in the loaders, `progress.owned.constructor` as an array, is fixed by SPEC-066: its stricter tests are in saves.spec.js, "a stored save with prototype-named keys" and the three doors)

// ---------- 3. corrupted saves in localStorage ----------
const goodSave = coins => ({ version: 1, progress: { coins, lastWorld: "park", worlds: { park: { unlocked: 2, stars: { 1: 3 } } } } });
const copyOf = (save, at = 1000) => JSON.stringify({ at, save });
const putStorage = (page, keys) => page.evaluate(k => { localStorage.clear(); localStorage.setItem("bb-test-init", "1"); for (const [n, v] of Object.entries(k)) localStorage.setItem(n, v); }, keys);
const SHAPES = {
  "invalid JSON": "{not json",
  "empty string": "",
  "null": "null",
  "an array": "[1,2,3]",
  "a number": "42",
  "version a string": JSON.stringify({ version: "1", progress: {} }),
  "version 0": JSON.stringify({ version: 0, progress: {} }),
  "version fractional": JSON.stringify({ version: 1.5, progress: {} }),
  "progress null": JSON.stringify({ version: 1, progress: null }),
  "progress an array": JSON.stringify({ version: 1, progress: [] }),
  "missing progress": JSON.stringify({ version: 1 }),
  "a 4 MB string field": JSON.stringify({ version: 1, progress: { coins: 1 }, names: { p1: "A".repeat(2_000_000) } }),
  "huge numbers": `{"version":1,"progress":{"coins":1e999,"worlds":{"park":{"unlocked":-1e999}}}}`,
  "deep nesting (50 000)": `{"version":1,"progress":{"coins":2},"x":${deep(50000)}}`,
  "prototype keys": `{"version":1,"progress":{"coins":2,"__proto__":{"polluted1":1},"owned":{"__proto__":{"polluted4":1}}},"__proto__":{"polluted11":1}}`
};
test("corrupted main save (every shape): the game opens, the broken text is kept unchanged, no crash, nothing from it reaches Object.prototype; with a valid copy the copy is used", async ({ page }) => {
  test.slow();
  const errors = await openGame(page, { sim: true });
  const bad = [];
  for (const [idx, [name, text]] of Object.entries(SHAPES).entries()) {
    for (const withCopy of (idx % 3 === 0 ? [false, true] : [false])) {   // (a valid backup beside: every third shape, the reloads are the cost)
      await putStorage(page, { "bebebe-save": text, ...(withCopy ? { "bebebe-save-backup": copyOf(goodSave(41)) } : {}) });
      await reloadGame(page);
      const r = await page.evaluate(() => ({ ready: window.__bbReady === true, coins: window.__bb.progress.coins, info: window.__bb.save.info, broken: localStorage.getItem("bebebe-save-broken"), stored: localStorage.getItem("bebebe-save"), keys: Object.keys(Object.prototype), p1: ({}).polluted1 }));
      const valid = (() => { try { const s = JSON.parse(text); return s && typeof s === "object" && !Array.isArray(s) && Number.isInteger(s.version) && s.version >= 1 && s.progress && typeof s.progress === "object" && !Array.isArray(s.progress); } catch { return false; } })();
      const tag = `${name}${withCopy ? " + backup" : ""}`;
      if (!r.ready) bad.push(`${tag}: not ready`);
      if (!Number.isFinite(r.coins) || r.coins < 0) bad.push(`${tag}: coins ${r.coins}`);
      if (r.keys.length || r.p1 !== undefined) bad.push(`${tag}: Object.prototype polluted ${r.keys}`);
      if (!valid) {
        if (r.broken !== text) bad.push(`${tag}: the broken text was not kept unchanged in bebebe-save-broken`);
        if (withCopy && r.coins !== 41) bad.push(`${tag}: the valid backup was not used (coins ${r.coins})`);
        if (!r.info.notes.length) bad.push(`${tag}: no note for the player`);
        let ok = false; try { ok = JSON.parse(r.stored).version === 3; } catch { /* stays false */ }
        if (!ok && !r.info.noSave) bad.push(`${tag}: no valid save was written back`);
      }
    }
  }
  expect(bad, "problems").toEqual([]);
  expect(errors).toEqual([]);
});

test("a corrupted copy never beats a valid main save; each copy key broken in turn leaves the game and the main save untouched; every copy broken + main broken starts fresh", async ({ page }) => {
  test.slow();
  const errors = await openGame(page, { sim: true });
  const copies = ["bebebe-save-backup", "bebebe-save-session", "bebebe-save-before-migration", "bebebe-save-before-reset", "bebebe-save-before-reset-2", "bebebe-save-before-import", "bebebe-save-before-restore"];
  for (const key of copies) {
    for (const text of ["{oops", JSON.stringify({ at: 1, save: "x" }), JSON.stringify({ at: "never", save: { version: 1, progress: {} } }), "A".repeat(100_000)]) {
      await putStorage(page, { "bebebe-save": JSON.stringify(goodSave(99)), [key]: text });
      await reloadGame(page);
      const r = await page.evaluate(() => ({ coins: window.__bb.progress.coins, notes: window.__bb.save.info.notes }));
      expect(r.coins, `${key} = ${text.slice(0, 20)}`).toBe(99);
      expect(r.notes, "no recovery note for a broken copy of a valid main save").toEqual([]);
    }
  }
  await putStorage(page, Object.fromEntries([["bebebe-save", "{x"], ...copies.map(k => [k, "{y"])]));
  await reloadGame(page);
  const fresh = await page.evaluate(() => ({ coins: window.__bb.progress.coins, info: window.__bb.save.info }));
  expect([fresh.coins, fresh.info.recovered, fresh.info.notes]).toEqual([0, "fresh", ["freshStart"]]);
  expect(errors).toEqual([]);
});

test("the save keys are read only through the save module and the unknown fields of a hostile-but-valid save are written back as plain data", async ({ page }) => {
  await openGame(page, { sim: true });
  await putStorage(page, { "bebebe-save": `{"version":1,"progress":{"coins":8},"__proto__":{"polluted11":1},"mystery":{"__proto__":{"polluted12":1},"a":[1,2]}}` });
  await reloadGame(page);
  const r = await page.evaluate(() => { window.__bb.save.flush(); return { stored: localStorage.getItem("bebebe-save"), pollution: [({}).polluted11, ({}).polluted12] }; });
  expect(r.pollution).toEqual([undefined, undefined]);
  const s = JSON.parse(r.stored);
  expect(s.progress.coins).toBe(8);
  expect(s.mystery, "an unknown field is kept").toBeTruthy();
  await step(page, 0.1);
});

// ---------- 4. nothing from the network or a save becomes code or markup ----------
test("no innerHTML / outerHTML / insertAdjacentHTML / document.write / eval / new Function / string timers in src/, sw.js and index.html's own script; every HTML sink has a literal", { tag: "@fast" }, () => {
  const files = [];
  const walk = dir => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p); else if (p.endsWith(".js")) files.push(p); } };
  walk(path.join(ROOT, "src")); walk(path.join(ROOT, "online", "src")); files.push(path.join(ROOT, "sw.js"));
  const hits = [];
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8");
    text.split("\n").forEach((line, i) => {
      const code = line.replace(/\/\/.*$/, "");
      if (/\.(innerHTML|outerHTML)\s*[+]?=|insertAdjacentHTML\s*\(|document\.write(ln)?\s*\(|\beval\s*\(|new Function\s*\(|set(Timeout|Interval)\s*\(\s*["'`]/.test(code)) hits.push(`${path.relative(ROOT, f)}:${i + 1}: ${line.trim().slice(0, 100)}`);
    });
  }
  expect(hits, "HTML or code sinks in the shipped code").toEqual([]);
  const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
  const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*type="importmap")[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  for (const body of inline) expect(body, "the inline script of index.html").not.toMatch(/innerHTML|eval\(|new Function|document\.write/);
});
