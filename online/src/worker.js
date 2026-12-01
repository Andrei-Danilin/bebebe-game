// SPEC-013 AC 1 / 2 / 8: the Worker — the only public door. Routes: GET /health, POST /rooms, GET /ws?room=CODE (WebSocket upgrade → the Room
// named by the code). Every request first passes the Origin check (CFG.ONLINE.ORIGINS + the environment's ORIGINS_EXTRA, SPEC-014) and, for rooms and joins, the per-IP limit kept by the
// Limiter Durable Object (named by a salted daily hash of the IP, an IPv6 one cut to its /64: it keeps the joins of the minute in memory and the leases of the rooms the address has in play in its storage).
// What the Worker can refuse by itself (a wrong Origin, a code that cannot exist, a body that is too big) it refuses before any Durable Object is called, and a Durable Object that fails (a spending
// cap, the Free day used up) is answered `busy` with the CORS headers (SPEC-072). Nothing here logs an IP, a name or a token (log.js).
import { CFG } from "../../src/core/config.js";
import { canHost } from "../../src/core/progress-rules.js";
import { Limiter } from "./limiter.js";
import { DO_ERRORS, hookThrows, ipKey, normaliseCode, originAllowed, originsFor, randomCode, testNum, validCode } from "./limits.js";
import { log } from "./log.js";
import { CORE_BUILD } from "../../src/core/build.js";
import { ENTITLEMENTS, PROTOCOL, compatOf, compatVerdict, serverCompat, shareOf } from "./protocol.js";
import { refusedSocket } from "./refuse.js";
import { Room } from "./room.js";
import { Stats } from "./stats.js";

export { Limiter, Room, Stats };

const ROOM_TRIES = 5;           // POST /rooms: codes tried before giving up (a code is refused when its Room is live)
const MAX_BODY = 256;           // POST /rooms: the body is { entitlement, share, compat } — a few dozen bytes; a request that declares more is refused unread, and reading stops at the first chunk past MAX_BODY bytes (SPEC-072 AC 10)
const DEV_SALT = "bebebe-dev-salt";   // deployed environments have the real one as the IP_SALT secret (SPEC-014: put by hand per environment, `wrangler secret put IP_SALT --env <name>`); the hash is only a daily-rotating bucket name
// outside dev (a test server: TEST_HOOKS=1; `npm run online:dev`: DEV=1) a missing IP_SALT is a deployment mistake: the door stays shut rather than limit by a public salt
const isDev = env => env.TEST_HOOKS === "1" || env.DEV === "1";

const json = (body, status = 200, headers = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...headers } });

// CORS for the allowed origin (the web game on Pages calls POST /rooms from its own origin)
function cors(origin) {
  return origin ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type", "Access-Control-Max-Age": "600", Vary: "Origin" } : {};
}

// the client's IP for the limiter only: Cloudflare's header. A test server (TEST_HOOKS=1, never set in wrangler.toml) may name one with ?_ip=
function clientIp(request, url, env) {
  if (env.TEST_HOOKS === "1" && url.searchParams.has("_ip")) return url.searchParams.get("_ip");
  return request.headers.get("CF-Connecting-IP") ?? "unknown";
}
const addressKey = (request, url, env) => ipKey(clientIp(request, url, env), env.IP_SALT ?? DEV_SALT);
const limiterOf = (env, key) => env.LIMITER.get(env.LIMITER.idFromName(key));
// SPEC-072 AC 12: every call to a Durable Object goes through here and fails as a DoError (what the platform said is not kept: the log has the name of the failure only); a test server (TEST_HOOKS=1) can make one
// kind fail the way the platform does — `?_throw=limiter,room,stats` with `&_msg=cap|daily`
class DoError extends Error {}
async function doCall(env, url, kind, call) {
  try {
    if (env.TEST_HOOKS === "1" && hookThrows(url.searchParams.get("_throw"), kind)) throw new Error(DO_ERRORS[url.searchParams.get("_msg") ?? ""] ?? DO_ERRORS.cap);
    return await call();
  } catch { throw new DoError(kind); }
}

// SPEC-014 AC 6: GET /metrics — counts only ({ roomsLive, playersLive, roomsCreatedToday, slowSteps, protocolErrors, rejectedJoins }, from the Stats object). Open where the environment says so
// (METRICS_OPEN=1: dev only since SPEC-072; staging and production have the secret METRICS_KEY in the X-Metrics-Key header); anything else is a plain 404 (the route does not announce itself)
const statsOf = env => env.STATS.get(env.STATS.idFromName("global"));
function metricsAllowed(request, env) {
  if (env.METRICS_OPEN === "1") return true;
  const key = request.headers.get("X-Metrics-Key");
  return typeof env.METRICS_KEY === "string" && env.METRICS_KEY.length >= 16 && typeof key === "string" && key.length === env.METRICS_KEY.length
    && [...key].reduce((diff, ch, i) => diff | (ch.charCodeAt(0) ^ env.METRICS_KEY.charCodeAt(i)), 0) === 0;   // (a comparison that takes the same time whatever the first wrong character)
}
// what this Worker turns away (rate-limited joins, a code that cannot exist, a client of another compat version) is counted in this isolate and sent at most every COUNTS_SEND_MS: best effort — what an
// isolate still holds when it is recycled is lost, and a refusal storm costs one Stats call a minute per isolate, not one a second
const pendingCounts = /** @type {Record<string, number>} */ ({});
let countsSent = 0;
function noteCount(env, ctx, kind) {
  pendingCounts[kind] = (pendingCounts[kind] ?? 0) + 1;
  const now = Date.now();
  if (!env.STATS || now - countsSent < testNum(env, "TEST_COUNTS_SEND_MS", CFG.ONLINE.COUNTS_SEND_MS)) return;
  countsSent = now;
  const add = { ...pendingCounts };
  for (const k of Object.keys(pendingCounts)) delete pendingCounts[k];
  ctx.waitUntil(statsOf(env).count(add).catch(() => { /* metrics are best effort */ }));
}
const noteRejected = (env, ctx) => noteCount(env, ctx, "rejectedJoins");

// the POST body ({ "entitlement": "free" | "full", "share": 0…100, "compat": 1…9999 }): the creator's entitlement (anything else, or no body, is undefined), his saved share of the level's coins for
// friends (SPEC-046 AC 4: validated as setShare is; a missing or wrong one is the default) and the version of the shared online game he runs (SPEC-060: missing or malformed = 0, an old client).
// SPEC-072 AC 10: reading stops at the first chunk past MAX_BODY bytes; → null when there are more
async function readBody(request) {
  const reader = request.body?.getReader(), chunks = [];
  let n = 0;
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    n += value.length;
    if (n > MAX_BODY) { await reader.cancel().catch(() => { /* gone */ }); return null; }
    chunks.push(value);
  }
  try {
    const b = JSON.parse(await new Blob(chunks).text()), e = b?.entitlement;
    return { entitlement: ENTITLEMENTS.includes(e) ? e : undefined, share: shareOf(b?.share), compat: compatOf(b?.compat) ?? 0 };
  } catch { return { compat: 0 }; }
}

// SPEC-072 AC 6: a room is made only while its address has fewer than ROOMS_OPEN_PER_IP in play: the Limiter of the address holds a lease for it (the Room renews it and frees it), and a room that
// could not be made frees the place again (only a place this attempt took: a code that is live under another room of the address must not release that room's lease). → { code, ownerKey }, "limited" (the
// address has its rooms) or null after ROOM_TRIES live codes
async function createRoom(env, url, key, share = CFG.ONLINE.SHARE_DEFAULT) {
  const forced = env.TEST_HOOKS === "1" ? (url.searchParams.get("_codes") ?? "").split(",").filter(Boolean) : [];   // tests: the codes to try, in order
  for (let i = 0; i < ROOM_TRIES; i++) {
    const code = forced.length ? forced[Math.min(i, forced.length - 1)] : randomCode();
    const id = env.ROOM.idFromName(code), place = id.toString();
    const held = await doCall(env, url, "limiter", () => limiterOf(env, key).openRoom(place, i === 0));   // false | "new" | "renewed"
    if (!held) return "limited";
    let ownerKey = null;
    try { ownerKey = await doCall(env, url, "room", () => env.ROOM.get(id).create(code, share, key)); }
    finally { if (!ownerKey && held === "new") await limiterOf(env, key).closeRoom(place).catch(() => { /* the lease runs out by itself */ }); }
    if (ownerKey) return { code, ownerKey };
  }
  return null;
}

// POST /rooms after the Origin and the salt: the body, the version, the Full game, then the Durable Objects
async function postRooms(request, url, env, ctx, headers) {
  const length = request.headers.get("Content-Length");   // (a request with no length is read, until the first chunk past MAX_BODY bytes: a proxy may drop the header)
  if (length !== null && !(/^\d{1,3}$/.test(length) && Number(length) <= MAX_BODY)) return json({ error: "tooBig" }, 413, headers);   // nothing is read of a body that says it is big
  const body = await readBody(request);
  if (body === null) return json({ error: "tooBig" }, 413, headers);
  // AC 7: hosting needs the Full game when CFG.MONETIZATION.enforce (off in the beta). POST /rooms has no hello, so the body says { entitlement }; the creator's
  // first hello says it again (room.js). Trusted for now: a store receipt check is a later spec
  const mon = env.TEST_HOOKS === "1" && env.TEST_ENFORCE === "1" ? { ...CFG.MONETIZATION, enforce: true } : CFG.MONETIZATION;
  // SPEC-060 AC 4: a client of another version of the shared online game never makes a room: an older one must update (426), a newer one (the site was deployed first) waits for this server (409)
  const verdict = compatVerdict(body.compat ?? 0, serverCompat(env));
  if (verdict !== "ok") {
    log(verdict === "old" ? "compat_old" : "compat_new");
    noteCount(env, ctx, verdict === "old" ? "compatOld" : "compatNew");
    return verdict === "old" ? json({ error: "updateRequired" }, 426, headers) : json({ error: "serverOlder" }, 409, headers);
  }
  if (!canHost(body.entitlement, mon)) { log("host_refused"); return json({ error: "needFull" }, 403, headers); }
  const room = await createRoom(env, url, await addressKey(request, url, env), body.share);
  if (room === "limited") { noteRejected(env, ctx); log("rate_limited_rooms"); return json({ error: "rateLimited" }, 429, headers); }
  return room ? json(room, 200, headers) : json({ error: "busy" }, 503, headers);
}

// GET /ws after the Origin and the salt: the code is checked before anything is asked of a Durable Object, then the address's joins of the minute, then the Room (a Room that does not exist answers 404 and
// writes nothing; the plain socket that says so is made here)
async function upgrade(request, url, env, ctx, headers) {
  if (request.headers.get("Upgrade") !== "websocket") return json({ error: "upgradeRequired" }, 426, headers);
  const code = normaliseCode(url.searchParams.get("room"));
  if (!validCode(code)) { noteRejected(env, ctx); return refusedSocket("roomNotFound"); }
  const key = await addressKey(request, url, env);
  if (!(await doCall(env, url, "limiter", () => limiterOf(env, key).join()))) { noteRejected(env, ctx); log("rate_limited_joins"); return refusedSocket("rateLimited"); }
  const res = await doCall(env, url, "room", () => env.ROOM.get(env.ROOM.idFromName(code)).fetch(request));
  if (res.status !== 404) return res;
  noteRejected(env, ctx);
  return refusedSocket("roomNotFound");
}

async function metrics(request, url, env, ctx, headers) {
  if (!metricsAllowed(request, env)) return json({ error: "notFound" }, 404, headers);
  return json(await doCall(env, url, "stats", () => statsOf(env).snapshot()), 200, { ...headers, "Cache-Control": "no-store" });
}

const ROUTES = new Map([["GET /metrics", metrics], ["POST /rooms", postRooms], ["GET /ws", upgrade]]);

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), origin = request.headers.get("Origin");
    // a browser always sends Origin on a cross-origin request or an upgrade; a request without one (a native client, curl) is not a page of another site
    if (origin !== null && !originAllowed(origin, originsFor(env))) { log("origin_refused"); return json({ error: "originRefused" }, 403); }
    const headers = cors(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, protocol: PROTOCOL, core: CORE_BUILD, compat: serverCompat(env), sha: typeof env.SERVER_SHA === "string" && env.SERVER_SHA ? env.SERVER_SHA : null }, 200, headers);   // SPEC-014: what this server runs — the release train decides from it (scripts/release-scope.js)

    const route = ROUTES.get(`${request.method} ${url.pathname}`);
    if (!route) return json({ error: "notFound" }, 404, headers);
    if (route !== metrics && !env.IP_SALT && !isDev(env)) { log("ip_salt_missing"); return json({ error: "misconfigured" }, 500, headers); }
    try { return await route(request, url, env, ctx, headers); }
    catch (e) {   // SPEC-072 AC 12: a Durable Object that fails is `busy`, never the platform's own page; anything else of ours is logged by its kind and is `busy` too
      log(e instanceof DoError ? "do_error" : "worker_error");
      return route === upgrade ? refusedSocket("busy") : json({ error: "busy" }, 503, headers);
    }
  }
};
