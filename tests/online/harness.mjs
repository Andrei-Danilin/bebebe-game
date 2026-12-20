// SPEC-013: the test harness of tests/online — starts the real Worker with `wrangler dev --local` (Miniflare + workerd, no Cloudflare account)
// on a free port, waits for /health, and gives the tests a small WebSocket client. Not a test file (the runner globs *.test.mjs).
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, existsSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const ONLINE = path.join(ROOT, "online");
const WRANGLER = path.join(ONLINE, "node_modules", "wrangler", "bin", "wrangler.js");

const freePort = () => new Promise((resolve, reject) => {
  const s = createServer();
  s.once("error", reject);
  s.listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => resolve(port)); });
});
const BUSY = /Address already in use/i, TRIES = 3;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
// the server writes a log line a moment after the client sees its effect: polls the server's log up to `ms` for a line that matches `re` (the whole log, so a failure shows it)
export async function logged(server, re, ms = 2000) {
  for (const end = Date.now() + ms; Date.now() < end && !re.test(server.logs()); ) await sleep(50);
  return server.logs();
}

/**
 * Start the Worker. `vars` are extra --var values (TEST_HOOKS=1 is always on: ?_ip= and ?_codes= in the tests; with it the Room also reads
 * TEST_REJOIN_TIME / TEST_EMPTY_TTL / TEST_IDLE_TTL in seconds, TEST_SPEED (a game clock multiplier), TEST_AUTO=1 (the autopilot plays the kids) and TEST_QUICK_DROP (seconds; 0 here by default: a kid who drops right after joining keeps his slot, as most tests expect) and TEST_STATS_FLUSH_MS (200 here) and TEST_COUNTS_SEND_MS (1000 here: the Worker sends its refusal counts to Stats at most this often) and TEST_LOBBY_WRITE_MS (the lobby's write window: 250 here, so a restart a moment after a choice finds it stored; the shipped one is CFG.ONLINE.LOBBY_WRITE_MS), TEST_CATCHUP=1 (the Room never drops game time after a stall nor sheds a burst of queued steps: a loaded test machine)).
 * SPEC-014: `env` (staging | production) starts that wrangler.toml environment (its own vars, e.g. ORIGINS_EXTRA) instead of the dev top level.
 * Returns { http, ws, logs() (everything wrangler printed, across restarts), restart() (kills the process and starts it again on the same port with
 * the same Durable Object state: a deploy or an eviction), stop() }. A start whose port was taken in between ("Address already in use") moves on to fresh ports, up to 3 tries.
 */
export async function startServer({ vars = {}, env = null, ports = null } = {}) {
  if (!existsSync(WRANGLER)) throw new Error("online/node_modules is missing: run `npm ci --prefix online`");
  const state = mkdtempSync(path.join(tmpdir(), "bebebe-online-"));   // a fresh Durable Object state per server: no room survives from an earlier run
  let port = 0, inspector = 0, http = "", args = /** @type {string[]} */ ([]);
  // freePort() asks the system for a port, closes it, and wrangler binds it a moment later. `npm run test:online` runs one file at a time (--test-concurrency=1), but a Playwright run beside it, an
  // earlier wrangler / workerd that has not let go yet, or the two picks themselves (the port and the inspector's) can take the port in between. So the ports are chosen per attempt (the two always
  // different), and a start that dies with "Address already in use" is tried again on fresh ones (`ports`: the first attempt's [port, inspector], for the test of exactly that)
  const choose = async first => {
    if (first && ports) [port, inspector] = ports;
    else { port = await freePort(); do inspector = await freePort(); while (inspector === port); }
    args = [WRANGLER, "dev", "--local", "--port", String(port), "--inspector-port", String(inspector), "--persist-to", state, ...(env ? ["--env", env] : [])];
    for (const [k, v] of Object.entries({ TEST_HOOKS: "1", TEST_QUICK_DROP: "0", TEST_STATS_FLUSH_MS: "200", TEST_LOBBY_WRITE_MS: "250", TEST_COUNTS_SEND_MS: "1000", ...vars })) args.push("--var", `${k}:${v}`);
    http = `http://127.0.0.1:${port}`;
  };
  let out = "", child = null, exited = true;
  // the whole process tree of wrangler (workerd is its child): a process that is already gone is not an error (ESRCH)
  const killTree = c => {
    if (!c || !c.pid) return;
    try {
      if (process.platform === "win32") execFileSync("taskkill", ["/pid", String(c.pid), "/T", "/F"], { stdio: "ignore" });
      else process.kill(-c.pid, "SIGKILL");
    } catch { /* already gone */ }
  };
  const kill = async () => {
    if (child && !exited) killTree(child);
    await sleep(500);
  };
  // → true when it answers /health; false when wrangler exited at once because its port was taken (the caller tries again); anything else throws
  const launch = async () => {
    exited = false;
    const c = child = spawn(process.execPath, args, {
      cwd: ONLINE, stdio: ["ignore", "pipe", "pipe"], windowsHide: true, detached: process.platform !== "win32",
      env: { ...process.env, NO_COLOR: "1", WRANGLER_SEND_METRICS: "false", CI: "1" }
    });
    const mark = out.length;
    c.stdout.on("data", d => { out += d; });
    c.stderr.on("data", d => { out += d; });
    c.on("close", () => { if (c === child) exited = true; });
    c.on("exit", () => { if (process.platform === "win32" && c === child) killTree(c); });   // (wrangler gone: on Windows its workerd child does not follow it, and would hold the ports)   // (close, not exit: exit can come before the last of stdout / stderr has been read, and the reason is in it)
    const deadline = Date.now() + 90_000;
    // the probe of /health is never cancelled: the first request of a (re)started Worker starts it, which takes seconds on a busy machine, and cancelling it again and again (a short timeout) kept it from
    // ever finishing. One probe is in flight at a time; the loop looks at the process every turn, so a stranger that holds the port and never answers is no hang either
    let ready = false, probing = false;
    for (;;) {
      if (exited) {
        if (BUSY.test(out.slice(mark))) { killTree(c); return false; }   // (wrangler's children may still hold the ports)
        await stop(); throw new Error(`wrangler exited early:
${out}`);
      }
      if (ready) return true;
      if (!probing) { probing = true; fetch(`${http}/health`).then(r => { if (r.ok) ready = true; }, () => { /* not listening yet */ }).finally(() => { probing = false; }); }
      if (Date.now() > deadline) { await stop(); throw new Error(`wrangler did not start in 90 s:
${out}`); }
      await sleep(300);
    }
  };
  const stop = async () => {
    await kill();
    try { rmSync(state, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a locked temp dir is not a test failure */ }
  };
  // a restart keeps its port (a test that restarts expects the same URL); if it is still held (the old process is slow to let go) it waits and tries again — up to 3 tries, then the error is loud
  const restart = async () => {
    await kill();
    for (let t = 1; t <= TRIES; t++) {
      if (await launch()) return;
      console.log(`harness: port ${port} is still taken at the restart (try ${t} of ${TRIES}): waiting`);
      await sleep(700 * t);
    }
    await stop(); throw new Error(`wrangler could not take its port ${port} again after ${TRIES} tries:
${out}`);
  };
  const server = { http: "", ws: "", logs: () => out, restart, stop };
  for (let t = 1; t <= TRIES; t++) {
    await choose(t === 1);
    if (await launch()) { server.http = http; server.ws = `ws://127.0.0.1:${port}`; return server; }
    console.log(`harness: port ${port} (or ${inspector}) was taken before wrangler could bind it (try ${t} of ${TRIES}): trying other ports`);
  }
  await stop(); throw new Error(`wrangler found its ports taken ${TRIES} times:
${out}`);
}

// SPEC-060: POST /rooms carries the client's compat version, like the real client (a body given as a TEXT is sent as it is: a test of a client that sends none passes a string); an object body
// without a `compat` key, and no body at all, get this checkout's COMPAT.version
export const post = (server, p, { ip, headers = {}, query = "", body } = {}) => {
  if (p === "/rooms" && (body === undefined || (body && typeof body === "object" && !("compat" in body)))) body = { ...(body ?? {}), compat: COMPAT.version };
  return fetch(`${server.http}${p}?${ip ? `_ip=${ip}&` : ""}${query}`, { method: "POST", headers: body === undefined ? headers : { "Content-Type": "application/json", ...headers }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
};

const ownerKeys = new Map();   // room code → the creator's one-time key (the first join() of that code presents it)
/** POST /rooms → the code (the room is created); its ownerKey is kept for the first join() */
export async function newRoom(server, ip, entitlement = "full", share = undefined, compat = COMPAT.version) {
  const r = await post(server, "/rooms", { ip, body: { entitlement, compat, ...(share === undefined ? {} : { share }) } });
  if (r.status !== 200) throw new Error(`POST /rooms ${r.status}`);
  const { code, ownerKey } = await r.json();
  ownerKeys.set(code, ownerKey);
  return code;
}
// a client's `input` message (seq, and the fields that differ from standing still; SPEC-113: `rd`, the round of the level — the first one unless the patch says another)
export const INPUT = (seq, patch = {}) => ({ type: "input", seq, rd: 1, mx: 0, my: 0, kiss: false, kit: false, tiptoe: false, ...patch });

export const takeOwnerKey = code => { const k = ownerKeys.get(code); ownerKeys.delete(code); return k; };

/**
 * A WebSocket client: send(obj | text), recv(type?, ms) → the next message (of that type), closed → { code, reason }.
 * Messages are kept in order; recv takes the first unread match.
 */
export function connect(server, room, { ip, headers } = {}) {
  const url = `${server.ws}/ws?room=${room}${ip ? `&_ip=${ip}` : ""}`;
  const ws = headers ? new WebSocket(url, { headers }) : new WebSocket(url);
  const inbox = [], waiters = [];
  const c = {
    ws, inbox,
    opened: new Promise((resolve, reject) => { ws.onopen = () => resolve(); ws.onerror = e => reject(new Error(`socket error ${e.message ?? ""}`)); }),
    closed: new Promise(resolve => { ws.onclose = e => resolve({ code: e.code, reason: e.reason }); }),
    send: m => ws.send(typeof m === "string" ? m : JSON.stringify(m)),
    recv(type, ms = 8000) {
      const take = () => { const i = inbox.findIndex(m => !type || m.type === type); return i < 0 ? null : inbox.splice(i, 1)[0]; };
      const got = take();
      if (got) return Promise.resolve(got);
      return new Promise((resolve, reject) => {
        const w = { try: () => { const m = take(); if (m) { clearTimeout(w.t); waiters.splice(waiters.indexOf(w), 1); resolve(m); } } };
        w.t = setTimeout(() => { waiters.splice(waiters.indexOf(w), 1); reject(new Error(`no "${type ?? "message"}" in ${ms} ms (inbox: ${JSON.stringify(inbox)})`)); }, ms);
        waiters.push(w);
      });
    },
    close: () => { try { ws.close(); } catch { /* closed */ } }
  };
  ws.onmessage = e => { inbox.push(JSON.parse(e.data)); for (const w of [...waiters]) w.try(); };
  c.closed.catch(() => {});
  return c;
}
export const issuedTokens = [];   // every session token a test was given (the log spy looks for them)
import { CORE_BUILD } from "../../src/core/build.js";
import { COMPAT } from "../../src/core/compat.js";
export const HELLO = { type: "hello", protocol: 1, core: CORE_BUILD, compat: COMPAT.version, clientVersion: "1.0.0", platform: "web", entitlement: "full" };

/** connect and say hello → { c, welcome, state }; the first join of a room created by newRoom() is the creator (it presents the ownerKey) unless `guest` */
export async function join(server, room, { ip, hello = {}, guest = false } = {}) {
  const c = connect(server, room, { ip });
  await c.opened;
  const ownerKey = guest ? undefined : takeOwnerKey(room.toUpperCase());
  c.send({ ...HELLO, ...(ownerKey ? { ownerKey } : {}), ...hello });
  const welcome = await c.recv("welcome");
  issuedTokens.push(welcome.token);
  const state = await c.recv("roomState");
  return { c, welcome, state };
}

/** take every message of `type` out of the client inbox (the others stay) */
export function drain(c, type) {
  const out = c.inbox.filter(m => m.type === type);
  for (const m of out) c.inbox.splice(c.inbox.indexOf(m), 1);
  return out;
}
/** wait until a message of `type` that `ok` accepts arrives (messages that do not match are dropped on the way) */
export async function until(c, type, ok, ms = 8000) {
  const end = Date.now() + ms;
  for (;;) {
    const m = await c.recv(type, Math.max(50, end - Date.now()));
    if (ok(m)) return m;
    if (Date.now() > end) throw new Error(`no matching ${type} in ${ms} ms`);
  }
}
