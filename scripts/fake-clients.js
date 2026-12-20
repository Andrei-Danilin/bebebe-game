// SPEC-013 AC 17: fake clients for the online rooms server — N rooms × M clients, each a little "autopilot": it joins a room, picks a name and a look, the first one starts
// the level, then every client walks (a new direction every second or two, now and then a 💋) and answers nothing else — against a URL (default: `npm run online:dev`).
// It is the load generator SPEC-014 uses (Node only, no dependency: Node's own WebSocket and fetch).
//   node scripts/fake-clients.js [--rooms N] [--clients M] [--seconds S] [--url ws://host:port] [--spread-ips]
// --url is the server BASE (wss://host, no path; a trailing /ws is tolerated): the URLs of POST /rooms and the socket come from serverUrls of src/core/deploy.js, the helper the real client
// (src/client/online/net.js) uses (SPEC-059: this tool used to strip a /ws the client could not, so a wrong address passed here and failed in the game).
// Prints: messages per second (sent / received, per client), snapshots per second and their bytes, the round trip time of a ping (p50 / p95) and the errors; exit 1 on any error.
// --spread-ips gives each room its own fake address (?_ip=…): only a test server (TEST_HOOKS=1, wrangler dev --var TEST_HOOKS:1) honours it; without it every room comes from this
// machine's one address and the per-IP limits (CFG.ONLINE.ROOMS_PER_IP_MIN / JOINS_PER_IP_MIN) apply — as they will to a real load test from one machine.
const path = require("path");
const { pathToFileURL } = require("url");
const { pause } = require("./cli");
const { coreBuild } = require("./precache.js");   // the fingerprint of this checkout's core (hello.core: for the Room's logs; SPEC-060: the Room decides on compat)
// SPEC-060: this checkout's COMPAT.version (src/core/compat.js), read as text: the Room accepts exactly its own, in hello.compat and in the POST /rooms body
const compatVersion = () => Number(/version:\s*(\d+)/.exec(require("fs").readFileSync(path.resolve(__dirname, "..", "src", "core", "compat.js"), "utf8"))[1]);
// the protocol this checkout speaks (CFG.ONLINE.PROTOCOL): the Room refuses a hello of one it does not serve (SPEC-014 review fix: it was a literal 1)
// the real client's URL builder (src/core/deploy.js serverUrls: ESM, so loaded with import())
const urlsOf = base => import(pathToFileURL(path.resolve(__dirname, "..", "src", "core", "deploy.js")).href).then(m => m.serverUrls(base));
const loadProtocol = () => import(pathToFileURL(path.resolve(__dirname, "..", "src", "core", "config.js")).href).then(m => m.CFG.ONLINE.PROTOCOL);
const DEFAULTS = { rooms: 1, clients: 2, seconds: 10, url: "ws://localhost:8787", spreadIps: false };
const INPUT_HZ = 30, STEP_MS = Math.round(1000 / INPUT_HZ);   // an input message every 33 ms: 2 game steps (CFG.ONLINE.INPUT_STEPS) each
const STEPS = 2;
const percentile = (list, p) => (list.length ? [...list].sort((a, b) => a - b)[Math.min(list.length - 1, Math.floor(list.length * p))] : null);

// a small deterministic generator, so a run walks the same way twice
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** POST <base>/rooms → { code, ownerKey }; `base` is the server base (CFG.ONLINE.SERVERS form) */
async function createRoom(base, ip) {
  const { rooms } = await urlsOf(base);
  const res = await fetch(`${rooms}${ip ? `?_ip=${ip}` : ""}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entitlement: "full", compat: compatVersion() }) });
  if (!res.ok) { const why = await res.json().then(b => (b && typeof b.error === "string" ? ` ${b.error}` : ""), () => ""); throw new Error(`POST ${rooms} → ${res.status}${why}`); }   // the Worker's error code (updateRequired, serverOlder) tells a refused version from a broken server
  return res.json();
}

class Client {
  constructor(opts, stats, room, index, ownerKey, rand) {
    Object.assign(this, { opts, stats, room, index, ownerKey, rand, seq: 0, dir: [0, 0], dirUntil: 0, ws: null, playing: false, done: false });
  }
  async open(code, ip) {
    const { ws: wsUrl } = await urlsOf(this.opts.url);
    return new Promise((resolve, reject) => {
      const ws = this.ws = new WebSocket(`${wsUrl}${code}${ip ? `&_ip=${ip}` : ""}`);
      ws.onopen = () => this.send({ type: "hello", protocol: this.opts.protocol, core: coreBuild(), compat: compatVersion(), clientVersion: "fake", platform: "web", entitlement: "full", ...(this.ownerKey ? { ownerKey: this.ownerKey } : {}) });
      ws.onerror = () => reject(new Error("socket error"));
      ws.onmessage = e => { this.stats.received++; this.stats.bytes += String(e.data).length; this.onMessage(JSON.parse(e.data), String(e.data).length, resolve); };
      // a close before the welcome (updateRequired, a refusal) settles the join too: without it the run waited for nothing and Node exited silently (SPEC-014 smoke)
      ws.onclose = e => { if (!this.done) { this.stats.errors.push(`room ${this.room} client ${this.index}: closed${e.code ? ` ${e.code} ${e.reason}` : ""}`); this.stop(); } reject(new Error("closed before the welcome")); };
    });
  }
  send(m) { if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(m)); this.stats.sent++; } }
  onMessage(m, size, joined) {
    if (m.type === "welcome") {
      this.slot = m.slot;
      this.send({ type: "setName", adj: this.index % 16, animal: (this.room + this.index) % 16 });
      this.send({ type: "setLook", look: { hair: this.index % 8, hat: 1, jacket: this.index % 6, pants: 0 } });
      this.send({ type: "setGear", glove: "none", gloveCharges: 0, kisses: 3, kits: 1 });
      // the server echoes a whole number back: microseconds
      this.pingTimer = setInterval(() => { this.send({ type: "ping", t: Math.round(performance.now() * 1000) }); }, this.opts.pingMs || 1000);
      joined(this);
    } else if (m.type === "roomState") {
      this.state = m;
      if (m.phase === "play" && !this.playing) this.begin();
      if (m.phase === "lobby" && this.playing) { this.playing = false; clearInterval(this.walkTimer); }
    } else if (m.type === "snapshot") {
      this.stats.snapshots++; this.stats.snapshotBytes.push(size);
      // SPEC-014 AC 7: the gap between two snapshots of this client (nominal 1000 / SNAP_HZ ms; a late Room timer or a slow network makes it longer) and the snapshots that never came
      // (the Room numbers them by game tick: SNAP_EVERY ticks apart, so a jump of more than that is a snapshot lost on the way or never sent)
      const now = performance.now();
      if (this.lastSnapAt) this.stats.snapshotGaps.push(now - this.lastSnapAt);
      if (typeof m.tick === "number" && this.lastTick !== undefined) { const every = this.opts.snapEvery || 3, d = m.tick - this.lastTick; if (d > every && d % every === 0) this.stats.missedSnapshots += d / every - 1; }   // (the Room sends one every SNAP_EVERY = 3 ticks)
      this.lastSnapAt = now; this.lastTick = typeof m.tick === "number" ? m.tick : this.lastTick;
      if (typeof m.tick === "number") { this.tickFirst ??= { tick: m.tick, at: now }; this.tickLast = { tick: m.tick, at: now }; }   // the game ticks the Room has played between the first and the last snapshot: its step rate (60 a second when it keeps up)
      if (!this.stats.firstSnapshotAt) this.stats.firstSnapshotAt = performance.now();
    } else if (m.type === "pong") {
      if (typeof m.t === "number") this.stats.rtt.push(performance.now() - m.t / 1000);
    } else if (m.type === "result") this.stats.results++;
    else if (m.type === "error") this.stats.errors.push(`room ${this.room} client ${this.index}: error ${m.code}`);
    else if (m.type === "updateRequired") this.stats.errors.push(`room ${this.room} client ${this.index}: updateRequired`);
  }
  // the autopilot of a fake kid: a new direction every 1–2 s (sometimes standing still), a 💋 every few seconds
  begin() {
    this.playing = true;
    this.seq = 0; this.round = this.state.round;   // SPEC-113: the steps count from the level's start, and every input names the round it is for
    this.walkTimer = setInterval(() => {
      const now = performance.now();
      if (now > this.dirUntil) {
        const a = this.rand() * Math.PI * 2, still = this.rand() < 0.15;
        this.dir = still ? [0, 0] : [Math.cos(a), Math.sin(a)];
        this.dirUntil = now + 1000 + this.rand() * 1000;
      }
      this.seq += STEPS;
      this.send({ type: "input", seq: this.seq, rd: this.round, mx: this.dir[0], my: this.dir[1], kiss: this.rand() < 0.01, kit: false, tiptoe: false });
    }, STEP_MS);
  }
  stop() { this.done = true; clearInterval(this.walkTimer); clearInterval(this.pingTimer); try { this.ws && this.ws.close(); } catch { /* closed */ } }
}

/** run the load: resolves with the summary (see the header). opts as the CLI flags: rooms, clients, seconds, url, spreadIps */
async function run(options = {}) {
  const opts = { ...DEFAULTS, ...options };
  opts.protocol ??= await loadProtocol();
  const stats = { sent: 0, received: 0, bytes: 0, snapshots: 0, snapshotBytes: [], snapshotGaps: [], missedSnapshots: 0, rtt: [], results: 0, errors: [], firstSnapshotAt: 0 };
  const all = [], started = [];
  for (let r = 0; r < opts.rooms; r++) {
    const ip = opts.spreadIps ? `10.99.${r >> 8}.${r & 255}` : "";
    let made;
    try { made = await createRoom(opts.url, ip); } catch (e) { stats.errors.push(`room ${r}: ${e.message}`); continue; }
    const clients = Array.from({ length: opts.clients }, (_, i) => new Client(opts, stats, r, i, i === 0 ? made.ownerKey : null, rng(1000 * r + i + 1)));
    all.push(...clients);
    try { await Promise.all(clients.map((c, i) => pause(i * 40).then(() => c.open(made.code, ip)))); }   // the owner first, the others a moment later
    catch (e) { stats.errors.push(`room ${r}: ${e.message}`); continue; }
    started.push({ room: r, code: made.code, owner: clients[0] });
  }
  // everybody is in: each owner starts his level (a moment for the last roomState to arrive)
  await pause(300);
  for (const s of started) s.owner.send({ type: "start" });
  const t0 = performance.now();
  await pause(opts.seconds * 1000);
  const playedSeconds = stats.firstSnapshotAt ? (performance.now() - stats.firstSnapshotAt) / 1000 : (performance.now() - t0) / 1000;
  for (const c of all) c.stop();
  await pause(100);
  const n = Math.max(1, all.length), bytes = stats.snapshotBytes, gap = p => (percentile(stats.snapshotGaps, p) === null ? null : Math.round(percentile(stats.snapshotGaps, p)));
  return {
    rooms: started.length, clients: all.length, seconds: Number(playedSeconds.toFixed(1)),
    sentPerSecondPerClient: Number((stats.sent / n / playedSeconds).toFixed(1)), receivedPerSecondPerClient: Number((stats.received / n / playedSeconds).toFixed(1)),
    snapshotsPerSecondPerClient: Number((stats.snapshots / n / playedSeconds).toFixed(1)),
    snapshotGapMs: { p50: gap(0.5), p95: gap(0.95), p99: gap(0.99), max: stats.snapshotGaps.length ? Math.round(Math.max(...stats.snapshotGaps)) : null }, missedSnapshots: stats.missedSnapshots,
    snapshotBytes: { mean: bytes.length ? Math.round(bytes.reduce((a, b) => a + b, 0) / bytes.length) : 0, max: bytes.length ? Math.max(...bytes) : 0 },
    megabytesReceived: Number((stats.bytes / 1e6).toFixed(2)),
    rttMs: { p50: percentile(stats.rtt, 0.5) === null ? null : Math.round(percentile(stats.rtt, 0.5)), p95: percentile(stats.rtt, 0.95) === null ? null : Math.round(percentile(stats.rtt, 0.95)), count: stats.rtt.length },
    results: stats.results, errors: stats.errors
  };
}

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--spread-ips") out.spreadIps = true;
    else if (a === "--url") out.url = argv[++i];
    else if (["--rooms", "--clients", "--seconds"].includes(a)) out[a.slice(2)] = Number(argv[++i]);
    else throw new Error(`unknown option ${a} (use --rooms N --clients M --seconds S --url ws://… [--spread-ips])`);
  }
  return out;
}

module.exports = { run, args, DEFAULTS, Client, createRoom, rng, percentile };

if (require.main === module) {
  let opts;
  try { opts = args(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  const o = { ...DEFAULTS, ...opts };
  console.log(`fake clients: ${o.rooms} room(s) × ${o.clients} client(s) for ${o.seconds} s against ${o.url}${o.spreadIps ? " (fake addresses)" : ""}`);
  run(o).then(r => {
    console.log(JSON.stringify(r, null, 2));
    console.log(`messages/s per client: sent ${r.sentPerSecondPerClient}, received ${r.receivedPerSecondPerClient}; snapshots/s ${r.snapshotsPerSecondPerClient}, ${r.snapshotBytes.mean} B mean / ${r.snapshotBytes.max} B max; ping p50 ${r.rttMs.p50} ms, p95 ${r.rttMs.p95} ms; errors ${r.errors.length}`);
    process.exit(r.errors.length || !r.rooms ? 1 : 0);
  }).catch(e => { console.error(e); process.exit(2); });
}
