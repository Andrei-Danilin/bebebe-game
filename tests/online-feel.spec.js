// SPEC-062 (online feel): the network panel (AC 1), the lag lab ?lag / ?jitter (AC 3), and what the kid on a 150 ms connection feels — legs, pickups, hugs, pushes (AC 4–8b) in a real
// browser against the real Worker (`wrangler dev --local`, tests/online/harness.mjs). The Node-side parts (the Room's queue and Dad history, the virtual-clock lab) are in tests/online/*.test.mjs.
// Set LAB_OUT=<file> to append the lab's numbers as JSON lines (the final report of SPEC-062 shows them before and after).
const { test, expect } = require("./pw");
const fs = require("fs");
const path = require("path");
const { answerGate, openGame, frames } = require("./helpers");

const PHONE_CTX = { hasTouch: true, isMobile: true };
const SHOTS = process.env.SHOTS_062 || path.join(__dirname, "..", "test-results", "shots062");

const setUrl = (page, url) => page.addInitScript(u => { window.__bbOnlineUrl = u; }, url);
const waitView = (page, v, ms = 20000) => page.waitForFunction(x => window.__bb.online.view === x, v, { timeout: ms });
const tap = async (page, id) => { await page.waitForFunction(k => window.__bb.buttonRects.some(r => r.id === k), id, { timeout: 30000 }); return page.evaluate(k => window.__bb.tapButton(k), id); };
const labs = {};   // the lab's results by name, "… on" / "… off": the OFF test compares itself with the ON one before it (serial)
const BROWSER_STARVED = 8;   // % of starved steps a full-speed browser may show with the adaptive queue on (the bars of AC 7 and SPEC-096 AC 1 are asserted in tests/online/lagcomp.test.mjs and smooth.test.mjs). SPEC-096: the reserve is longer, so each hiccup of a busy test machine (a 150-225 ms gap) costs more starved steps than before (measured 4-6.4 % against 2.4 %), while a jumpy phone network costs less
const SLOW_STARVED = 60;     // % — the ceiling for a run whose client was too slow for the bar (a Room that never plays his inputs would show about 100 %). Measured on SwiftShader at 12–13 fps (4.7 steps a frame): queue on 13–43 %, queue off 2–10 % — the Room that plays a burst down at once then waits for the next one: idle steps, and its queue is 2–4 steps against 9–16 (the lab in tests/online/lagcomp.test.mjs has the same trade at heavy jitter)
const CFG_HZ_FLOOR = 15;   // (snapshots a second: nominal SNAP_HZ 30; a software-GL test page takes the newest of them per frame)
const mean = a => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : 0);

// the Room limits one address to ROOMS_PER_IP_MIN rooms a minute: these tests make more, so each page names its own fake address on the test server (?_ip=, TEST_HOOKS) for POST /rooms
let fakeIp = 1;
const ownAddress = page => page.route("**/rooms", r => r.continue({ url: r.request().url() + "?_ip=10.62." + (fakeIp >> 8) + "." + (fakeIp++ & 255) }));

// the client's side of a room, for a message that says what happened when a wait times out: where it is, what it sent by type, what the closed socket refused, the last messages in and out
const lobbyDump = page => page.evaluate(() => {
  const n = window.__bb.online;
  return { status: n.status, error: n.error, notice: n.notice, slot: n.slot, owner: n.state && n.state.owner, phase: n.state && n.state.phase, round: n.state && n.state.round, hasMap: !!(n.state && n.state.map),
    sent: n.sent, sentBy: n.sentBy, dropped: n.dropped, snapshots: n.snapshots, view: n.view, mode: window.__bb.mode, lag: n.lag, jitter: n.jitter, trace: n.trace };
}).catch(() => null);
// Start of a REAL Room (SPEC-063 steps + SPEC-062 guarantees): wait until the Room has taken this kid as its owner with his map (both are in the roomState, which is what shows the lobby). Alone in the room he is on
// step 1 (Invite friends →, no Start): go to step 2 first, tap Start, and answer the "nobody here" card with "Play with bots". With friends in the room Start is there on step 1 and is tapped at once. If the level
// has not begun after 20 s look again (the Start button may be gone because it has) and tap again. A second tap is a lost Start: it is counted, shown (annotation, console.warn with the state) and fails the test
// softly — a re-tap must not hide a bug. If the lobby never gets ready, or the level never begins, the error carries the client's state
async function startFromLobby(page, server = null) {
  await page.waitForFunction(() => { const o = window.__bb.online; return o.status === "open" && o.slot >= 0 && o.state && o.state.owner === o.slot && o.state.phase === "lobby" && !!o.state.map && window.__bb.buttonRects.some(r => r.id === "online:start" || r.id === "online:invite"); }, null, { timeout: 30000 })
    .catch(async e => { throw new Error("the lobby never got ready for Start: " + JSON.stringify(await lobbyDump(page)) + " — " + e.message + (server ? "\nROOM LOG: " + server.logs().split("\n").filter(l => /dbg_|player_|error/.test(l)).slice(-12).join("\n") : "")); });
  const alone = await page.evaluate(() => !window.__bb.buttonRects.some(r => r.id === "online:start"));
  if (alone) await tap(page, "online:invite");
  const begun = () => window.__bb.online.state && window.__bb.online.state.phase === "play" || (window.__bb.mode === "play" && window.__bb.online.play.active);
  const press = async () => {
    await tap(page, "online:start");
    if (!alone) return;
    await page.waitForFunction(() => document.getElementById("nobodyHere") || (window.__bb.online.state && window.__bb.online.state.phase === "play"), null, { timeout: 15000 }).catch(() => {});
    if (await page.locator("#nobodyHere").count()) await page.locator("#nobodyHere button").nth(1).click();
  };
  await press();
  let retaps = 0;
  for (let tries = 1; tries <= 3; tries++) {
    if (await page.waitForFunction(begun, null, { timeout: 20000 }).then(() => true, () => false)) break;
    if (await page.evaluate(() => !window.__bb.buttonRects.some(r => r.id === "online:start") || begun())) break;   // (gone: the level began in the meantime)
    retaps++;
    const state = await lobbyDump(page);
    console.warn("Start was lost; tapping it again (" + retaps + "): " + JSON.stringify(state));
    test.info().annotations.push({ type: "lost-start", description: JSON.stringify(state) });
    await press();
  }
  expect.soft(retaps, "the first Start was lost (see the annotation: the client's state)").toBe(0);
}

// a level of one kid (the Room plays his game, Dad calmed with the hook _calm) → the page, in play
async function startLevel(browser, server, query, { calm = true, viewport = { width: 480, height: 320 }, lang = "en", ctxOpts = {}, before = null } = {}) {
  const ctx = await browser.newContext({ viewport, ...ctxOpts }), page = await ctx.newPage();
  await setUrl(page, server.ws);
  await ownAddress(page);
  const errors = await openGame(page, { quality: "low", query, lang });
  if (before) await before(page);
  await tap(page, "home:online"); await frames(page);
  await tap(page, "online:create");
  await waitView(page, "lobby");
  await startFromLobby(page, server);
  await page.waitForFunction(() => window.__bb.mode === "play" && window.__bb.online.play.active, null, { timeout: 90000 }).catch(async e => { throw new Error("the level did not start: " + JSON.stringify(await lobbyDump(page)) + " — " + e.message); });

  if (calm) {
    await page.evaluate(() => window.__bb.sendOnline({ type: "_calm" }));
    await page.waitForFunction(() => window.__bb.big.stun > 1e5, null, { timeout: 30000 });
  }
  return { ctx, page, errors };
}
// walk for `ms` of wall time (a short walk in each direction over and over), sampling the panel's numbers twice a second → what the lab reports
async function walkAndSample(page, ms) {
  const samples = [], keys = ["KeyD", "KeyS", "KeyA", "KeyW"], start = Date.now();
  let next = 0;
  for (let i = 0; Date.now() - start <= ms; i++) {
    await page.keyboard.down(keys[i % 4]);
    for (let w = 0; w < 4 && Date.now() - start <= ms; w++) {
      await page.waitForTimeout(155);
      if (Date.now() - start >= next) { samples.push(await page.evaluate(() => window.__bb.online.play.net)); next += 500; }
    }
    await page.keyboard.up(keys[i % 4]);
  }
  return samples;
}
function summarize(samples, label, extra = {}, snapHz = 30) {
  const last = samples[samples.length - 1], good = f => samples.map(f).filter(v => v !== null && v !== undefined);
  const ticksPerSnap = 60 / snapHz;
  const r = {
    label, samples: samples.length, ping: Math.round(mean(good(s => s.ping))), jitter: +mean(good(s => s.jitter)).toFixed(1), maxGap: Math.max(...good(s => s.maxGap)),
    snapsPerSec: +mean(good(s => s.snapsPerSec).filter(v => v > 0)).toFixed(1), fps: Math.round(mean(good(s => s.fps).filter(v => v > 0))), stepsPerFrame: +mean(good(s => s.stepsPerFrame).filter(v => v > 0)).toFixed(2),
    maxErr: last.maxErr, meanErr: +mean(good(s => s.err)).toFixed(2), jumps: last.jumps, starved: last.starvedTotal, snaps: last.snapTotal,
    starvedPct: +(100 * last.starvedTotal / Math.max(1, last.snapTotal * ticksPerSnap)).toFixed(2), buffer: +mean(good(s => s.buffer)).toFixed(1), delay: last.delay, queueMean: +mean(good(s => s.queue).filter(v => v >= 0)).toFixed(1), queueMax: Math.max(...good(s => s.queue)), ...extra
  };
  if (process.env.LAB_OUT) fs.appendFileSync(process.env.LAB_OUT, JSON.stringify(r) + "\n");
  return r;
}

test.describe("SPEC-062 against the real Worker (wrangler dev --local)", () => {
  test.describe.configure({ mode: "serial" });
  let server, plain;
  test.beforeAll(async () => {
    test.setTimeout(240_000);
    const { startServer } = await import("./online/harness.mjs");
    server = await startServer({ vars: { TEST_CATCHUP: "1" } });
    plain = await startServer({ vars: { TEST_CATCHUP: "1", TEST_NO_CATCHUP: "1" } });   // the same Room with the adaptive input queue off (as before SPEC-062): the lab's other column
  });
  test.afterAll(async () => { if (server) await server.stop(); if (plain) await plain.stop(); });

  // AC 1 / 2: the panel — off by default; on with ?netdebug=1 it shows its rows in the page's language, the Room's queue for this kid, and Copy gives one line of plain numbers
  test("AC 1 / 2: no panel and no `q` without netdebug; with ?netdebug=1 the panel shows the numbers, the Room reports this kid's queue, and Copy puts one line of plain numbers away", async ({ browser }) => {
    test.setTimeout(200_000);
    const off = await startLevel(browser, server, "?lag=40");
    try {
      await off.page.waitForTimeout(1500);
      expect(await off.page.locator("#netpanel").count(), "the panel is off by default").toBe(0);
      expect(await off.page.evaluate(() => window.__bb.online.play.net.queue), "the Room sent no q: nothing grows").toBe(-1);
      expect(off.errors).toEqual([]);
    } finally { await off.ctx.close(); }
    const on = await startLevel(browser, server, "?lag=40&netdebug=1", { lang: "es" });
    try {
      await on.page.waitForFunction(() => { const el = document.getElementById("netpanel"); return el && el.dataset.line && window.__bb.online.play.net.snapsPerSec > 0; }, null, { timeout: 20000 });
      await on.page.waitForTimeout(1200);
      const view = await on.page.evaluate(() => { const el = document.getElementById("netpanel"), I = window.__bb.I18N.es.netRows; return { text: el.querySelector("div").textContent, names: Object.values(I), copy: el.querySelector("button").textContent, want: window.__bb.I18N.es.netCopy, queue: window.__bb.online.play.net.queue }; });
      for (const name of view.names) expect(view.text, "every row has its Spanish label").toContain(name);
      expect(view.text.split("\n")).toHaveLength(9);
      expect(view.copy).toBe(view.want);
      expect(view.queue, "this kid's queue depth came with the snapshots").toBeGreaterThanOrEqual(0);
      await on.page.click("#netpanel button");
      const line = await on.page.evaluate(() => document.getElementById("netpanel").dataset.copied);
      expect(line, "plain numbers: keys and numbers only, no names, no codes").toMatch(/^(ping|jitter|maxgap|snaps\/s|fps|steps\/frame|err|jumps|queue|starved\/s|starved|interp|picked|hugs|view|qtarget)=[-\d./]+( (ping|jitter|maxgap|snaps\/s|fps|steps\/frame|err|jumps|queue|starved\/s|starved|interp|picked|hugs|view|qtarget)=[-\d./]+){15}$/);   // (SPEC-096 AC 5: view= and qtarget= at the end)
      const net = await on.page.evaluate(() => window.__bb.online.play.net);
      expect(net.ping, "the ping shows the lag both ways").toBeGreaterThanOrEqual(70);
      expect(on.errors).toEqual([]);
    } finally { await on.ctx.close(); }
  });

  // the switch of the grown-ups page: off by default, not saved, and the hello says so
  test("AC 1: the grown-ups screen has the panel switch (off by default, not saved); on, the next room's snapshots carry q", async ({ browser }) => {
    test.setTimeout(200_000);
    const { ctx, page, errors } = await startLevel(browser, server, "", { calm: false, before: async p => {
      await p.evaluate(() => { window.__bb.mode = "story"; window.__bb.grownUps.open(); });
      await answerGate(p);
      // SPEC-075: the switch is the small line of the grown-ups screen (canvas): "Network panel: off" → tap → "Network panel: on"
      const label = async () => { await p.waitForFunction(() => window.__bb.mode === "grownups" && window.__bb.buttonRects.some(b => b.id === "grownups:net")); return p.evaluate(() => window.__bb.buttonRects.find(b => b.id === "grownups:net").text); };
      expect(await label()).toBe("Network panel: off");
      await p.evaluate(() => window.__bb.tapButton("grownups:net"));
      await p.waitForFunction(() => window.__bb.buttonRects.find(b => b.id === "grownups:net").text === "Network panel: on");
      expect(await label()).toBe("Network panel: on");
      expect(await p.evaluate(() => window.__bb.online.netdebug)).toBe(true);
      await p.evaluate(() => { window.__bb.mode = "home"; });
    } });
    try {
      await page.waitForFunction(() => window.__bb.online.play.net.queue >= 0, null, { timeout: 20000 });
      expect(await page.locator("#netpanel").count()).toBe(1);
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
    const again = await browser.newContext(), p2 = await again.newPage();
    try { await openGame(p2, { clearStorage: false }); expect(await p2.evaluate(() => window.__bb.online.netdebug), "not saved: a new page starts with it off").toBe(false); } finally { await again.close(); }
  });

  // the panel on a phone: it fits the screen and covers no button (667×375, Russian); a picture for the report
  test("AC 1: the panel on a phone, 667×375, Russian: inside the screen, a screenshot", async ({ browser }) => {
    test.setTimeout(200_000);
    const { ctx, page, errors } = await startLevel(browser, server, "?lag=75&netdebug=1", { viewport: { width: 667, height: 375 }, ctxOpts: PHONE_CTX, lang: "ru" });
    try {
      await page.waitForFunction(() => { const el = document.getElementById("netpanel"); return el && el.dataset.line && window.__bb.online.play.net.snapsPerSec > 0; }, null, { timeout: 20000 });
      await page.waitForTimeout(1200);
      const r = await page.evaluate(() => { const b = document.getElementById("netpanel").getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, W: innerWidth, H: innerHeight, over: document.getElementById("netpanel").scrollWidth > document.getElementById("netpanel").clientWidth + 1 }; });
      expect(r.x).toBeGreaterThanOrEqual(0); expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w, "inside the screen on the right").toBeLessThanOrEqual(r.W);
      expect(r.y + r.h, "inside the screen at the bottom").toBeLessThanOrEqual(r.H);
      expect(r.over, "no text pushed out of the box").toBe(false);
      fs.mkdirSync(SHOTS, { recursive: true });
      await page.screenshot({ path: path.join(SHOTS, "netpanel-667x375-ru.png") });
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  // AC 4: the legs — the walk phase of the hero grows by the same amount per step with a 150 ms lag as without any (before the fix it was about 3 times as much)
  test("AC 4: with ?lag=150 the hero's walk phase in 3 s of running grows by the same amount per step as without lag (±10 %)", async ({ browser }) => {
    test.setTimeout(240_000);
    const per = {};
    for (const query of ["", "?lag=150"]) {
      const { ctx, page, errors } = await startLevel(browser, server, query);
      try {
        const before = await page.evaluate(() => ({ walk: window.__bb.littles[0].walk, steps: window.__bb.online.play.steps }));
        await page.keyboard.down("KeyD");
        await page.waitForTimeout(3000);
        await page.keyboard.up("KeyD");
        const after = await page.evaluate(() => ({ walk: window.__bb.littles[0].walk, steps: window.__bb.online.play.steps }));
        per[query || "none"] = (after.walk - before.walk) / (after.steps - before.steps);
        expect(after.steps - before.steps, "he stepped for about 3 s").toBeGreaterThan(100);
        expect(errors).toEqual([]);
      } finally { await ctx.close(); }
    }
    expect(per.none, "full stick: 12 × CFG.STEP of phase per step while he moves").toBeGreaterThan(0.1);
    expect(per["?lag=150"] / per.none, `walk per step with lag ${per["?lag=150"].toFixed(3)} against ${per.none.toFixed(3)} without`).toBeGreaterThan(0.9);
    expect(per["?lag=150"] / per.none).toBeLessThan(1.1);
  });

  // AC 5: a star on the kid's way, with a 150 ms round trip: it disappears and sounds on his screen when he touches it — before the Room's snapshot shows it gone — once, the coins come
  // from the Room's event exactly once, and nothing is undone
  test("AC 5: a star the hero walks onto is hidden at once with one sound (the Room's snapshot still shows it), the coins arrive once from the Room, nothing is put back", async ({ browser }) => {
    test.setTimeout(240_000);
    const { ctx, page, errors } = await startLevel(browser, server, "?lag=75&netdebug=1");
    try {
      const coins0 = await page.evaluate(() => window.__bb.progress.coins), mark = await page.evaluate(() => { const l = window.__bb.audio.log; return l.length ? l[l.length - 1].n : 0; });
      // the place of the star comes from the level, not from a timed walk: from where the Room has the kid (nothing has moved yet), the first direction in which every point of the way out to 90 px
      // is open for him — inside the map, clear of every wall and bush that stops a kid (the circle of his radius against the level's obstacles, as the core's resolveWalls does) and of Dad's house —
      // gets the star 70 px out; then he holds that key
      const room = await page.evaluate(() => window.__bb.online.play.latestHero);
      const way = await page.evaluate(([x0, y0]) => {
        const g = window.__bb.game, r = g.littles[0].r, W = 960, H = 640;
        const open = (x, y) => x >= r && y >= r && x <= W - r && y <= H - r && !window.__bb.inDanger({ x, y }) && g.obstacles.every(o => {
          if (!o.move) return true;
          if (o.shape === "rect") { const nx = Math.min(Math.max(x, o.x), o.x + o.w), ny = Math.min(Math.max(y, o.y), o.y + o.h); return (x - nx) ** 2 + (y - ny) ** 2 >= r * r; }
          return Math.hypot(x - o.x, y - o.y) >= r + o.r;
        });
        for (const [key, dx, dy] of [["KeyD", 1, 0], ["KeyA", -1, 0], ["KeyS", 0, 1], ["KeyW", 0, -1]]) {
          let ok = true;
          for (let d = 0; d <= 90 && ok; d += 3) ok = open(x0 + dx * d, y0 + dy * d);
          if (ok) return { key, dx, dy };
        }
        return null;
      }, [room.x, room.y]);
      expect(way, "somewhere 90 px of open ground lie in a straight line from the kid").not.toBeNull();
      const want = { x: room.x + way.dx * 70, y: room.y + way.dy * 70 };
      await page.evaluate(([dx, dy]) => window.__bb.sendOnline({ type: "_star", dx, dy }), [way.dx * 70, way.dy * 70]);
      await page.evaluate(w => { window.__want = w; }, want);
      await page.waitForFunction(() => window.__bb.online.notice === "badStar" || window.__bb.online.play.latestStars.some(s => Math.abs(s.x - window.__want.x) < 2 && Math.abs(s.y - window.__want.y) < 2), null, { timeout: 20000 });
      expect(await page.evaluate(() => window.__bb.online.notice), "the Room refused the star (the place is not open ground)").not.toBe("badStar");
      const id = await page.evaluate(() => window.__bb.online.play.latestStars.find(s => Math.abs(s.x - window.__want.x) < 2 && Math.abs(s.y - window.__want.y) < 2).id);
      // what the screen and the Room's newest snapshot show is read in the page, in the first frame after the predicted pick — not after a round trip of the test, which on a slow machine is long enough
      // for the snapshot to have caught up (that made this check flaky on SwiftShader)
      await page.evaluate(id => { window.__atPick = null; const look = () => { const p = window.__bb.online.play; if (p.net.pick >= 1) window.__atPick = { shown: window.__bb.game.bonusStars.some(s => s.id === id), room: p.latestStars.some(s => s.id === id), pick: p.net.pick }; else requestAnimationFrame(look); }; requestAnimationFrame(look); }, id);
      await page.keyboard.down(way.key);
      await page.waitForFunction(() => !!window.__atPick, null, { timeout: 8000 }).catch(async e => { throw new Error("no predicted pick: " + JSON.stringify(await page.evaluate(() => ({ hero: [window.__bb.littles[0].x, window.__bb.littles[0].y, window.__bb.littles[0].state], stars: window.__bb.online.play.latestStars, shown: window.__bb.game.bonusStars.map(s => [s.id, s.x, s.y]), net: window.__bb.online.play.net.pick, logic: window.__bb.online.play.logic, latestHero: window.__bb.online.play.latestHero, steps: window.__bb.online.play.steps })))); });
      await page.keyboard.up(way.key);
      const at = await page.evaluate(() => window.__atPick);
      expect(at.shown, "hidden on his screen at the moment of the touch").toBe(false);
      expect(at.room, "while the newest snapshot of the Room still shows it").toBe(true);
      await page.waitForFunction(i => !window.__bb.online.play.latestStars.some(s => s.id === i), id, { timeout: 20000 });   // the Room took it
      await page.waitForTimeout(1500);
      const end = await page.evaluate(() => ({ undone: window.__bb.online.play.net.pickUndone, coins: window.__bb.progress.coins, stars: window.__bb.audio.log.filter(e => e.name === "star").length, since: window.__bb.audio.log.length }));
      expect(end.undone, "nothing put back").toBe(0);
      expect(end.coins - coins0, "the star's coins come once, from the Room's event").toBe(await page.evaluate(() => window.__bb.CFG.STAR_COINS));
      expect(await page.evaluate(m => window.__bb.audio.log.filter(e => e.n > m && e.name === "star").length, mark), "one star sound, not two").toBe(1);
      expect(errors).toEqual([]);
    } finally { await ctx.close(); }
  });

  // AC 3 / 7: the lag lab — 10 s in each setting, with the adaptive input queue on (the Room as it ships) and off; the panel's numbers recorded. With it ON the Room must have had input for
  // 98 % of the steps: starved ≤ 2 % in both settings (the bar of AC 7)
  for (const [name, query, minPing] of [["lag 75 (150 ms ping)", "?lag=75&netdebug=1", 140], ["lag 75 with jitter 40", "?lag=75&jitter=40&netdebug=1", 140]]) {
    for (const on of [true, false]) {
      test(`AC 3 / 7: the lag lab, 10 s at ${name}, adaptive queue ${on ? "ON" : "OFF"}: the panel's numbers are recorded${on ? " and starved steps are bounded (the 2 % bar is in the virtual lab)" : ""}`, async ({ browser }) => {
        test.setTimeout(240_000);
        const { ctx, page, errors } = await startLevel(browser, on ? server : plain, query);
        try {
          const samples = await walkAndSample(page, 10_000);
          const hz = await page.evaluate(() => window.__bb.CFG.ONLINE.SNAP_HZ);
          const r = summarize(samples, name + (on ? ", queue on" : ", queue off"), { queueAdapt: on }, hz);
          test.info().annotations.push({ type: "lab", description: JSON.stringify(r) });
          console.log("LAB " + JSON.stringify(r));
          expect(r.ping, "the ping shows the round trip of the lag").toBeGreaterThanOrEqual(minPing);
          expect(r.snaps, "snapshots came").toBeGreaterThan(0);
          if (r.fps >= 50) expect(r.snapsPerSec, "snapshots a second").toBeGreaterThan(CFG_HZ_FLOOR);   // (a page that draws 5 frames a second measures them badly)
          expect(r.jumps, "no jump").toBe(0);
          const o = await page.evaluate(() => window.__bb.CFG.ONLINE);
          labs[name + (on ? " on" : " off")] = r;
          // The AC 7 bar (starved ≤ 2 %, the queue near its target) is checked deterministically in tests/online/lagcomp.test.mjs (a virtual clock, the client at 60 fps). A browser on CI (SwiftShader) can
          // run at 17 fps with 4 steps per frame: the CLIENT then sends its inputs in bursts and the Room starves for a reason that is not the network's, so here the bar is asserted only when the client ran
          // at full speed, and otherwise the run says why it was not. Even then a real browser on a busy machine has a hiccup now and then (one run: a 154 ms gap, 2.4 %), so the browser's bound is
          // the looser BROWSER_STARVED (5 %: the fixed-target queue this replaced showed 7–13 %); the 2 % is the virtual lab's.
          const full = r.fps >= 50 && r.stepsPerFrame <= 1.2;
          if (on && full) {
            expect(r.queueMean, `the Room holds his queue near the target (at most QUEUE_MAX + the slack = ${o.QUEUE_MAX + o.CATCHUP_SLACK} steps)`).toBeLessThanOrEqual(o.QUEUE_MAX + o.CATCHUP_SLACK);
            expect(r.starvedPct, `starved steps with the adaptive queue (${r.starved} of ${r.snaps} snapshots' steps)`).toBeLessThanOrEqual(BROWSER_STARVED);
          } else if (on) {
            // (a slow client sends its inputs in bursts and the Room starves for its sake: a loose ceiling, so that a disaster still fails on CI)
            test.info().annotations.push({ type: "note", description: `client too slow for the AC 7 bar (fps ${r.fps}, ${r.stepsPerFrame} steps per frame): starved ${r.starvedPct} % is recorded, only a ceiling of ${SLOW_STARVED} % is asserted` });
            expect(r.starvedPct, `a slow client (fps ${r.fps}): starved steps stay under the disaster ceiling`).toBeLessThanOrEqual(SLOW_STARVED);
          }
          r.full = full;
          // (the backlog without the queue comes from a hitch of the client's at the start; the two runs are two browsers with their own hitches, so the comparison is made between full-speed runs only, and as "not longer":
          // the strict version, with the same hitch in both, is in tests/online/lagcomp.test.mjs)
          if (!on && full && labs[name + " on"].full) expect(labs[name + " on"].queueMean, "the adaptive queue never leaves the queue longer than the Room without it does (a hitch at the start stays as a backlog there)").toBeLessThanOrEqual(r.queueMean + 0.3);
          else if (!on) test.info().annotations.push({ type: "note", description: "queue on / off not compared: a run was too slow or did not start with a hitch" });
          expect(errors).toEqual([]);
        } finally { await ctx.close(); }
      });
    }
  }
});
