// SPEC-014 AC 7: the load test of the online server — N rooms × M fake kids (scripts/fake-clients.js's Client) against a deployed server (staging) or a local `wrangler dev`.
//   npm run load -- --url wss://bebebe-online-staging.bebebe-atrapar.workers.dev --rooms 50 --players 5 --minutes 5 [--workers 5] [--out reports/load-staging.json] [--pace-ms N] [--spread-ips]
// Phases: (1) every room is made and filled, one after the other, paced under the per-IP limits (CFG.ONLINE.ROOMS_PER_IP_MIN / JOINS_PER_IP_MIN: from one machine a real server lets
// 4 rooms of 5 kids in per minute, and since SPEC-072 at most CFG.ONLINE.ROOMS_OPEN_PER_IP (6) rooms in play at once: a real server takes no more than that from one address, so a bigger run needs a test server with
// --spread-ips, which gives each room its own fake address instead); (2) all owners start their level at once; (3) the level is played for
// --minutes (--seconds for short runs); (4) the summary. Only the play window is measured:
//   - the Room's step rate: the game ticks it played between a kid's first and last snapshot, per second (60 when it keeps up: CFG.STEP) — what a slow Room step does to the game;
//   - the gap between two snapshots at each kid (nominal 1000 / SNAP_HZ = 50 ms). It also holds the network: a connection that delivers in bursts shows p50 ≈ 0 and a large p95;
//   - snapshots missed (jumps in the tick numbering), join failures, ping p50 / p95 / p99, connections lost;
//   - when GET /metrics answers (an open server, or staging with its key in the METRICS_KEY environment variable): the slow steps (late timer calls), protocol errors and refused joins it counted, and the rooms and kids live at the peak.
// A Worker cannot read its own step time (the clock only moves between events), so those are the measures there are. The generator is one Node process: past a few hundred sockets it
// becomes the bottleneck, which the summary says (generator.clientLimited, from its own event-loop delay); --workers N splits the rooms over N processes (each with its own sockets, all
// starting their level at the same moment, the pace shared so the per-IP limits still hold).
// The messages the kids send are what a Durable Object is billed for (20 incoming WebSocket messages = 1 request): the estimate is in the summary.
// Output: JSON on stdout (and --out), a short readable summary on stderr. Node only; no dependency. Exit 1 when no room could be made.
const fs = require("fs");
const path = require("path");
const { fork } = require("child_process");
const { pathToFileURL } = require("url");
const { monitorEventLoopDelay } = require("perf_hooks");
const { Client, createRoom, rng, percentile } = require("./fake-clients.js");

const CLIENT_LIMIT_MS = 100;   // a generator process whose event loop is late by more than this (p99) in play is itself the bottleneck: its inputs and its readings of the server are late
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round = (v, d = 1) => (v === null || v === undefined || !Number.isFinite(v) ? null : Number(v.toFixed(d)));
const pct = (list, p, d = 0) => (list.length ? round(percentile(list, p), d) : null);
const loadConfig = () => import(pathToFileURL(path.resolve(__dirname, "..", "src", "core", "config.js")).href).then(m => m.CFG);

// "wss://host" or "ws://127.0.0.1:8787" (the CFG.ONLINE.SERVERS form; a trailing /ws or / is tolerated, as serverUrls of src/core/deploy.js does) → { base: "wss://host" (what fake-clients wants: it builds /rooms and /ws with serverUrls), http: "https://host" (/metrics)}
async function addresses(url) {
  const { serverUrls } = await import(pathToFileURL(path.resolve(__dirname, "..", "src", "core", "deploy.js")).href);   // SPEC-059: the client's own helper (a trailing / or /ws is dropped)
  const base = serverUrls(url).base;
  return { base, http: base.replace(/^ws/, "http") };
}
// SPEC-072: staging's /metrics needs its key. It comes from the METRICS_KEY environment variable (never an argument, never printed); without it the counts of the server are left out of the summary
async function fetchMetrics(http) {
  try {
    const key = process.env.METRICS_KEY;
    const r = await fetch(`${http}/metrics`, { headers: key ? { "X-Metrics-Key": key } : {}, signal: AbortSignal.timeout(8000) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** the pace that keeps one machine under the per-IP limits: ms between two rooms (with 10 % to spare); 0 with fake addresses */
function paceFor(players, cfg, spreadIps) {
  if (spreadIps) return 0;
  return Math.ceil((Math.max(60_000 / cfg.ROOMS_PER_IP_MIN, (players * 60_000) / cfg.JOINS_PER_IP_MIN) * 11) / 10);
}

/**
 * One process's share: fills its rooms (paced), waits for `go()`, plays `seconds`, and returns the raw measurements (arrays, so several processes can be merged).
 * o: { url, rooms (this share), roomOffset, players, seconds, spreadIps, paceMs, startAfterMs, pingMs, log, go (async: resolves when every process is filled) }
 */
async function measure(o) {
  const CFG = await loadConfig();
  const { base } = await addresses(o.url);
  const snapEvery = Math.max(1, Math.round(1 / CFG.STEP / CFG.ONLINE.SNAP_HZ));
  const stats = { sent: 0, received: 0, bytes: 0, snapshots: 0, snapshotBytes: [], snapshotGaps: [], missedSnapshots: 0, rtt: [], results: 0, errors: [], firstSnapshotAt: 0 };
  const clientOpts = { url: base, pingMs: o.pingMs, snapEvery, protocol: CFG.ONLINE.PROTOCOL };
  const rooms = [], all = [], failures = [], t0 = performance.now();
  let next = performance.now() + (o.startAfterMs || 0);
  for (let r = 0; r < o.rooms; r++) {
    const wait = next - performance.now();
    if (wait > 0) await sleep(wait);
    next = performance.now() + o.paceMs;
    const g = o.roomOffset + r, ip = o.spreadIps ? `10.98.${g >> 8}.${g & 255}` : "";
    let made;
    try { made = await createRoom(base, ip); } catch (e) { failures.push(`room ${g}: ${e.message}`); continue; }
    const clients = Array.from({ length: o.players }, (_, i) => new Client(clientOpts, stats, g, i, i === 0 ? made.ownerKey : null, rng(1000 * g + i + 1)));
    let joined = 0;
    for (let i = 0; i < clients.length; i++) {
      try { await clients[i].open(made.code, ip); joined++; all.push(clients[i]); } catch (e) { failures.push(`room ${g} kid ${i}: ${e.message}`); clients[i].stop(); }
      await sleep(40);
    }
    if (joined && clients[0].ws && !clients[0].done) rooms.push({ room: g, owner: clients[0], kids: joined });
    if ((r + 1) % 5 === 0 || r === o.rooms - 1) o.log(`filled ${r + 1}/${o.rooms} rooms, ${all.length} kids in, ${failures.length} failures, ${Math.round((performance.now() - t0) / 1000)} s`);
  }
  const setupSeconds = (performance.now() - t0) / 1000;
  if (o.go) await o.go();
  await sleep(300);

  // measure from the start of the levels
  Object.assign(stats, { snapshots: 0, snapshotBytes: [], snapshotGaps: [], missedSnapshots: 0, rtt: [], results: 0, firstSnapshotAt: 0 });
  for (const c of all) { c.lastSnapAt = 0; c.lastTick = undefined; c.tickFirst = undefined; c.tickLast = undefined; }
  const errors0 = stats.errors.length, sent0 = stats.sent, received0 = stats.received, bytes0 = stats.bytes;
  const startedAt = new Date().toISOString(), p0 = performance.now();
  const loop = monitorEventLoopDelay({ resolution: 10 });   // this process's own event-loop delay: when it is far above a few ms the generator, not the server, is the bottleneck
  loop.enable();
  for (const r of rooms) r.owner.send({ type: "start" });
  const end = p0 + o.seconds * 1000;
  while (performance.now() < end) {
    await sleep(Math.min(15_000, Math.max(0, end - performance.now())));
    if (o.sample) await o.sample();   // (the kids are still connected here: the server's peak of live rooms and kids)
    o.log(`playing ${Math.round((performance.now() - p0) / 1000)}/${o.seconds} s: ${stats.snapshots} snapshots, gap p95 ${pct(stats.snapshotGaps, 0.95)} ms, ${stats.errors.length - errors0} errors`);
  }
  loop.disable();
  const endedAt = new Date().toISOString(), played = (performance.now() - p0) / 1000;
  const lost = stats.errors.slice(errors0).filter(e => /client \d+: closed/.test(e)).length;
  const tickRates = all.filter(c => c.tickFirst && c.tickLast && c.tickLast.at - c.tickFirst.at > 2000).map(c => (c.tickLast.tick - c.tickFirst.tick) / ((c.tickLast.at - c.tickFirst.at) / 1000));
  for (const c of all) c.stop();
  await sleep(150);
  return {
    startedAt, endedAt, played, setupSeconds, rooms: rooms.length, kids: all.length, failures, lost, results: stats.results,
    snapshots: stats.snapshots, gaps: stats.snapshotGaps, missed: stats.missedSnapshots, rtt: stats.rtt, tickRates,
    bytesSum: stats.snapshotBytes.reduce((a, b) => a + b, 0), bytesCount: stats.snapshotBytes.length, bytesMax: stats.snapshotBytes.reduce((a, b) => Math.max(a, b), 0),
    sent: stats.sent - sent0, received: stats.received - received0, megabytes: (stats.bytes - bytes0) / 1e6,
    loop: { p50: loop.percentile(50) / 1e6, p99: loop.percentile(99) / 1e6, max: loop.max / 1e6 }, errors: stats.errors.slice(errors0)
  };
}

/** the raw measurements of every process (+ what GET /metrics said) → the summary object */
function summarize(raws, { opts, CFG, http, metricsBefore, metricsAfter, peak, paceMs }) {
  const cat = k => raws.flatMap(r => r[k]), sum = k => raws.reduce((a, r) => a + r[k], 0);
  const gaps = cat("gaps"), rtt = cat("rtt"), rates = cat("tickRates"), kids = sum("kids"), played = Math.max(...raws.map(r => r.played)), snapshots = sum("snapshots"), missed = sum("missed");
  const n = Math.max(1, kids), sent = sum("sent"), bytesCount = sum("bytesCount"), loopP99 = Math.max(...raws.map(r => r.loop.p99));
  const failures = cat("failures"), errors = cat("errors"), delta = k => (metricsBefore && metricsAfter ? metricsAfter[k] - metricsBefore[k] : null);
  const starts = raws.map(r => r.startedAt).sort(), ends = raws.map(r => r.endedAt).sort();
  return {
    server: new URL(http).host, startedAt: starts[0], endedAt: ends.at(-1), playSeconds: round(played), setupSeconds: round(Math.max(...raws.map(r => r.setupSeconds))), paceMs, processes: raws.length,
    rooms: { requested: opts.rooms, made: sum("rooms") }, kids: { requested: opts.rooms * opts.players, joined: kids }, joinFailures: failures.length, joinFailureSamples: failures.slice(0, 5),
    connectionsLostDuringPlay: sum("lost"), resultsReceived: sum("results"),
    generator: { eventLoopDelayMs: { p99: round(loopP99), max: round(Math.max(...raws.map(r => r.loop.max))) }, socketsPerProcess: Math.round(kids / raws.length), clientLimited: loopP99 > CLIENT_LIMIT_MS },
    // the Room's own pace: game ticks per second at each kid over the whole window (60 = CFG.STEP when the Room keeps up; below that the game runs slow for everybody in the room)
    stepRate: { nominalPerSecond: round(1 / CFG.STEP), kidsMeasured: rates.length, p5: pct(rates, 0.05, 1), p50: pct(rates, 0.5, 1), min: rates.length ? round(Math.min(...rates), 1) : null },
    snapshots: {
      total: snapshots, perSecondPerKid: round(snapshots / n / played), nominalPerSecond: CFG.ONLINE.SNAP_HZ,
      gapMs: { nominal: round(1000 / CFG.ONLINE.SNAP_HZ), p50: pct(gaps, 0.5), p95: pct(gaps, 0.95), p99: pct(gaps, 0.99), max: gaps.length ? Math.round(gaps.reduce((a, b) => Math.max(a, b), 0)) : null },
      missed, missedPercent: snapshots ? round((100 * missed) / (snapshots + missed), 3) : null,
      bytes: { mean: bytesCount ? Math.round(sum("bytesSum") / bytesCount) : 0, max: Math.max(...raws.map(r => r.bytesMax)) }
    },
    pingMs: { p50: pct(rtt, 0.5), p95: pct(rtt, 0.95), p99: pct(rtt, 0.99), count: rtt.length },
    traffic: { sentPerSecondPerKid: round(sent / n / played), receivedPerSecondPerKid: round(sum("received") / n / played), megabytesReceived: round(sum("megabytes"), 2), incomingMessages: sent },
    // a Durable Object is billed 1 request per 20 incoming WebSocket messages (+ 1 per connection); outgoing messages are free (Cloudflare, Durable Objects pricing)
    billedRequestsEstimate: Math.round(sent / 20) + kids,
    serverMetrics: metricsBefore && metricsAfter ? { before: metricsBefore, after: metricsAfter, peak, delta: { roomsCreatedToday: delta("roomsCreatedToday"), slowSteps: delta("slowSteps"), protocolErrors: delta("protocolErrors"), rejectedJoins: delta("rejectedJoins") } } : { before: metricsBefore, after: metricsAfter, peak, delta: null },
    errors: errors.slice(0, 10), errorCount: errors.length, kidsPlaying: kids
  };
}

/** the whole test in this process (workers 1) or over `opts.workers` child processes → the summary */
async function loadTest(o) {
  const CFG = await loadConfig();
  const opts = { rooms: 50, players: 5, seconds: 300, spreadIps: false, pingMs: 2000, workers: 1, log: () => {}, ...o };
  const { http } = await addresses(opts.url), peak = { roomsLive: 0, playersLive: 0 };
  const basePace = opts.paceMs ?? paceFor(opts.players, CFG.ONLINE, opts.spreadIps), workers = Math.max(1, Math.min(opts.workers, opts.rooms));
  const metricsBefore = await fetchMetrics(http);
  const poll = async () => { const m = await fetchMetrics(http); if (m) { peak.roomsLive = Math.max(peak.roomsLive, m.roomsLive); peak.playersLive = Math.max(peak.playersLive, m.playersLive); } };
  let raws;
  if (workers === 1) {
    const timer = setInterval(poll, 15_000);
    try { raws = [await measure({ ...opts, roomOffset: 0, paceMs: basePace, sample: poll })]; } finally { clearInterval(timer); }
  } else {
    // each process gets its share of the rooms, `workers` times the pace and its own offset: together they keep the pace of one; they all start their levels when the last one is filled
    const share = Array.from({ length: workers }, (_, i) => Math.floor(opts.rooms / workers) + (i < opts.rooms % workers ? 1 : 0));
    const offsets = share.map((_, i) => share.slice(0, i).reduce((a, b) => a + b, 0));
    const kids = Array.from({ length: workers }, () => fork(__filename, ["--child"], { stdio: ["ignore", "inherit", "inherit", "ipc"] }));
    let ready = 0;
    const timer = setInterval(poll, 15_000);
    raws = await new Promise((resolve, reject) => {
      const out = [];
      kids.forEach((k, i) => {
        k.on("message", m => {
          if (m.type === "ready" && ++ready === workers) { kids.forEach(x => x.send({ type: "go" })); setTimeout(poll, Math.min(3000, opts.seconds * 500)); }
          else if (m.type === "log") opts.log(`[${i + 1}/${workers}] ${m.text}`);
          else if (m.type === "result") { out[i] = m.raw; k.disconnect(); if (out.filter(Boolean).length === workers) resolve(out); }
          else if (m.type === "error") reject(new Error(m.message));
        });
        k.on("error", reject);
        k.on("exit", code => { if (code && !out[i]) reject(new Error(`load worker ${i + 1} exited with ${code}`)); });
        k.send({ type: "run", opts: { ...opts, log: undefined, workers: 1, rooms: share[i], roomOffset: offsets[i], paceMs: basePace * workers, startAfterMs: i * basePace } });
      });
    }).finally(() => { clearInterval(timer); for (const k of kids) k.kill(); });
  }
  const metricsAfter = await fetchMetrics(http);
  return summarize(raws, { opts, CFG, http, metricsBefore, metricsAfter, peak, paceMs: basePace });
}

function parseArgs(argv) {
  const out = {}, num = (name, v) => { const x = Number(v); if (!Number.isFinite(x) || x <= 0) throw new Error(`${name} needs a positive number`); return x; };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--url") out.url = argv[++i];
    else if (a === "--rooms") out.rooms = Math.floor(num(a, argv[++i]));
    else if (a === "--players") out.players = Math.floor(num(a, argv[++i]));
    else if (a === "--minutes") out.seconds = num(a, argv[++i]) * 60;
    else if (a === "--seconds") out.seconds = num(a, argv[++i]);
    else if (a === "--workers") out.workers = Math.floor(num(a, argv[++i]));
    else if (a === "--pace-ms") out.paceMs = Number(argv[++i]);
    else if (a === "--ping-ms") out.pingMs = num(a, argv[++i]);
    else if (a === "--out") out.out = argv[++i];
    else if (a === "--spread-ips") out.spreadIps = true;
    else throw new Error(`unknown option ${a} (use --url wss://… --rooms N --players M --minutes T [--seconds S] [--workers N] [--out file] [--pace-ms N] [--spread-ips])`);
  }
  if (!out.url) throw new Error("--url is required (wss://host, or ws://127.0.0.1:8787 for npm run online:dev)");
  if (out.players > 5) throw new Error("a room holds at most 5 kids (CFG.ONLINE.MAX_LITTLES)");
  return out;
}

module.exports = { loadTest, parseArgs, addresses, paceFor, summarize };

// a worker process: told what to do over IPC, answers with its raw measurements
if (process.argv.includes("--child") && process.send) {
  process.once("message", async m => {
    if (m.type !== "run") return;
    const waitGo = new Promise(r => process.on("message", x => { if (x.type === "go") r(); }));
    try {
      const raw = await measure({ ...m.opts, log: text => process.send({ type: "log", text }), go: async () => { process.send({ type: "ready" }); await waitGo; } });
      process.send({ type: "result", raw });
    } catch (e) { process.send({ type: "error", message: String(e && e.message) }); }
  });
} else if (require.main === module) {
  (async () => {
    let o;
    try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
    const err = m => console.error(`[${new Date().toISOString().slice(11, 19)}] ${m}`);
    err(`load: ${o.rooms ?? 50} rooms × ${o.players ?? 5} kids for ${o.seconds ?? 300} s against ${o.url} (${o.workers ?? 1} process${(o.workers ?? 1) > 1 ? "es" : ""})`);
    const s = await loadTest({ ...o, log: err });
    const text = JSON.stringify(s, null, 2);
    if (o.out) { fs.mkdirSync(path.dirname(path.resolve(o.out)), { recursive: true }); fs.writeFileSync(o.out, text + "\n"); }
    console.log(text);
    err(`done: ${s.rooms.made}/${s.rooms.requested} rooms, ${s.kids.joined} kids, ${s.joinFailures} join failures, Room step rate p5 ${s.stepRate.p5}/s (nominal ${s.stepRate.nominalPerSecond}), snapshot gap p95 ${s.snapshots.gapMs.p95} ms (nominal ${s.snapshots.gapMs.nominal}), missed ${s.snapshots.missed}, ping p50 ${s.pingMs.p50} / p95 ${s.pingMs.p95} ms, generator ${s.generator.clientLimited ? "LIMITED" : "ok"}, ~${s.billedRequestsEstimate} billed requests`);
    process.exitCode = s.rooms.made ? 0 : 1;
    setTimeout(() => process.exit(), 2000).unref();
  })().catch(e => { console.error(e); process.exit(2); });
}
