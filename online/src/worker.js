// SPEC-013 AC 1 / 2 / 8: the Worker — the only public door. Routes: GET /health, POST /rooms, GET /ws?room=CODE (WebSocket upgrade → the Room
// named by the code). Every request first passes the Origin check (CFG.ONLINE.ORIGINS + the environment's ORIGINS_EXTRA, SPEC-014) and, for rooms and joins, the per-IP limit kept by the
// Limiter Durable Object (named by a salted daily hash of the IP; nothing stored). Nothing here logs an IP, a name or a token (log.js).
import { CFG } from "../../src/core/config.js";
import { canHost } from "../../src/core/progress-rules.js";
import { Limiter } from "./limiter.js";
import { ipKey, normaliseCode, originAllowed, originsFor, randomCode, validCode } from "./limits.js";
import { log } from "./log.js";
import { CORE_BUILD } from "../../src/core/build.js";
import { ENTITLEMENTS, PROTOCOL, compatOf, compatVerdict, serverCompat, shareOf } from "./protocol.js";
import { refusedSocket } from "./refuse.js";
import { Room } from "./room.js";
import { Stats } from "./stats.js";

export { Limiter, Room, Stats };

const ROOM_TRIES = 5;           // POST /rooms: codes tried before giving up (a code is refused when its Room is live)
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
async function allowed(env, request, url, kind) {
  const key = await ipKey(clientIp(request, url, env), env.IP_SALT ?? DEV_SALT);
  return env.LIMITER.get(env.LIMITER.idFromName(key)).hit(kind);
}

// SPEC-014 AC 6: GET /metrics — counts only ({ roomsLive, playersLive, roomsCreatedToday, slowSteps, protocolErrors, rejectedJoins }, from the Stats object). Open where the environment says so
// (METRICS_OPEN=1: dev and staging), in production only with the secret METRICS_KEY in the X-Metrics-Key header; anything else is a plain 404 (the route does not announce itself)
const statsOf = env => env.STATS.get(env.STATS.idFromName("global"));
function metricsAllowed(request, env) {
  if (env.METRICS_OPEN === "1") return true;
  const key = request.headers.get("X-Metrics-Key");
  return typeof env.METRICS_KEY === "string" && env.METRICS_KEY.length >= 16 && typeof key === "string" && key.length === env.METRICS_KEY.length
    && [...key].reduce((diff, ch, i) => diff | (ch.charCodeAt(0) ^ env.METRICS_KEY.charCodeAt(i)), 0) === 0;   // (a comparison that takes the same time whatever the first wrong character)
}
// what this Worker turns away (rate-limited joins, a code that cannot exist, a client of another compat version) is counted in this isolate and sent about once a second: best effort, one Stats
// call per second at most
const pendingCounts = /** @type {Record<string, number>} */ ({});
let countsSent = 0;
function noteCount(env, ctx, kind) {
  pendingCounts[kind] = (pendingCounts[kind] ?? 0) + 1;
  const now = Date.now();
  if (!env.STATS || now - countsSent < 1000) return;
  countsSent = now;
  const add = { ...pendingCounts };
  for (const k of Object.keys(pendingCounts)) delete pendingCounts[k];
  ctx.waitUntil(statsOf(env).count(add).catch(() => { /* metrics are best effort */ }));
}
const noteRejected = (env, ctx) => noteCount(env, ctx, "rejectedJoins");

// the POST body ({ "entitlement": "free" | "full", "share": 0…100, "compat": 1…9999 }): the creator's entitlement (anything else, or no body, is undefined), his saved share of the level's coins for
// friends (SPEC-046 AC 4: validated as setShare is; a missing or wrong one is the default) and the version of the shared online game he runs (SPEC-060: missing or malformed = 0, an old client)
async function readBody(request) {
  try {
    const text = await request.text();
    if (text.length > 256) return { compat: 0 };
    const b = JSON.parse(text), e = b?.entitlement;
    return { entitlement: ENTITLEMENTS.includes(e) ? e : undefined, share: shareOf(b?.share), compat: compatOf(b?.compat) ?? 0 };
  } catch { return { compat: 0 }; }
}

// → { code, ownerKey } (the key is shown to the creator once: the hello that presents it becomes the owner), or null after ROOM_TRIES live codes
async function createRoom(env, url, share = CFG.ONLINE.SHARE_DEFAULT) {
  const forced = env.TEST_HOOKS === "1" ? (url.searchParams.get("_codes") ?? "").split(",").filter(Boolean) : [];   // tests: the codes to try, in order
  for (let i = 0; i < ROOM_TRIES; i++) {
    const code = forced.length ? forced[Math.min(i, forced.length - 1)] : randomCode();
    const ownerKey = await env.ROOM.get(env.ROOM.idFromName(code)).create(code, share);
    if (ownerKey) return { code, ownerKey };
  }
  return null;
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), origin = request.headers.get("Origin");
    // a browser always sends Origin on a cross-origin request or an upgrade; a request without one (a native client, curl) is not a page of another site
    if (origin !== null && !originAllowed(origin, originsFor(env))) { log("origin_refused"); return json({ error: "originRefused" }, 403); }
    const headers = cors(origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });

    if (url.pathname === "/health" && request.method === "GET") return json({ ok: true, protocol: PROTOCOL, core: CORE_BUILD, compat: serverCompat(env), sha: typeof env.SERVER_SHA === "string" && env.SERVER_SHA ? env.SERVER_SHA : null }, 200, headers);   // SPEC-014: what this server runs — the release train decides from it (scripts/release-scope.js)

    if (url.pathname === "/metrics" && request.method === "GET") {
      if (!metricsAllowed(request, env)) return json({ error: "notFound" }, 404, headers);
      return json(await statsOf(env).snapshot(), 200, { ...headers, "Cache-Control": "no-store" });
    }

    if ((url.pathname === "/rooms" && request.method === "POST") || (url.pathname === "/ws" && request.method === "GET")) {
      if (!env.IP_SALT && !isDev(env)) { log("ip_salt_missing"); return json({ error: "misconfigured" }, 500, headers); }
    }

    if (url.pathname === "/rooms" && request.method === "POST") {
      // AC 7: hosting needs the Full game when CFG.MONETIZATION.enforce (off in the beta). POST /rooms has no hello, so the body says { entitlement }; the creator's
      // first hello says it again (room.js). Trusted for now: a store receipt check is a later spec
      const mon = env.TEST_HOOKS === "1" && env.TEST_ENFORCE === "1" ? { ...CFG.MONETIZATION, enforce: true } : CFG.MONETIZATION;
      const body = await readBody(request);
      // SPEC-060 AC 4: a client of another version of the shared online game never makes a room: an older one must update (426), a newer one (the site was deployed first) waits for this server (409)
      const verdict = compatVerdict(body.compat ?? 0, serverCompat(env));
      if (verdict !== "ok") {
        log(verdict === "old" ? "compat_old" : "compat_new");
        noteCount(env, ctx, verdict === "old" ? "compatOld" : "compatNew");
        return verdict === "old" ? json({ error: "updateRequired" }, 426, headers) : json({ error: "serverOlder" }, 409, headers);
      }
      if (!canHost(body.entitlement, mon)) { log("host_refused"); return json({ error: "needFull" }, 403, headers); }
      if (!(await allowed(env, request, url, "room"))) { noteRejected(env, ctx); log("rate_limited_rooms"); return json({ error: "rateLimited" }, 429, headers); }
      const room = await createRoom(env, url, body.share);
      return room ? json(room, 200, headers) : json({ error: "busy" }, 503, headers);
    }

    if (url.pathname === "/ws" && request.method === "GET") {
      if (request.headers.get("Upgrade") !== "websocket") return json({ error: "upgradeRequired" }, 426, headers);
      if (!(await allowed(env, request, url, "join"))) { noteRejected(env, ctx); log("rate_limited_joins"); return refusedSocket("rateLimited"); }
      const code = normaliseCode(url.searchParams.get("room"));
      if (!validCode(code)) { noteRejected(env, ctx); return refusedSocket("roomNotFound"); }
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(request);
    }

    return json({ error: "notFound" }, 404, headers);
  }
};
