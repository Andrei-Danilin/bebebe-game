// SPEC-013 AC 2 / 8: room codes, the Origin check, and the counters behind the limits (per-IP in the Limiter, per-socket in the Room).
// Pure (no Workers API), so Node tests import it. The counters live in memory and die with their object; the one thing that is stored is the lease book of an address (SPEC-072), over any
// storage-like object with get / put / delete.
import { CFG } from "../../src/core/config.js";

// ---------- room codes ----------
// random code: CODE_LEN characters of CODE_ALPHABET, each from a crypto byte with rejection (no modulo bias)
export function randomCode(cfg = CFG.ONLINE, getRandomValues = n => crypto.getRandomValues(new Uint8Array(n))) {
  const a = cfg.CODE_ALPHABET, limit = 256 - (256 % a.length);
  let out = "";
  while (out.length < cfg.CODE_LEN) for (const b of getRandomValues(cfg.CODE_LEN * 2)) if (b < limit && out.length < cfg.CODE_LEN) out += a[b % a.length];
  return out;
}
// what a player typed (or a link carried) → the code to look for: upper-cased, spaces dropped
export const normaliseCode = v => (typeof v === "string" ? v.trim().toUpperCase() : "");
export function validCode(code, cfg = CFG.ONLINE) {
  return typeof code === "string" && code.length === cfg.CODE_LEN && [...code].every(c => cfg.CODE_ALPHABET.includes(c));
}

// ---------- Origin ----------
// an allowed origin is written in full ("https://host"); `:*` in place of the port allows any port ("http://localhost:*" also allows no port)
export function originAllowed(origin, list = CFG.ONLINE.ORIGINS) {
  if (typeof origin !== "string") return false;
  const m = /^([a-z][a-z0-9+.-]*):\/\/([^/:?#]+)(?::(\d{1,5}))?$/i.exec(origin);
  if (!m) return false;
  return list.some(entry => {
    if (entry === origin) return true;
    const w = /^(.*):\*$/.exec(entry);
    return !!w && w[1].toLowerCase() === `${m[1]}://${m[2]}`.toLowerCase();
  });
}

// SPEC-014 AC 1: the origins one environment accepts — the shared list (CFG.ONLINE.ORIGINS: the game's own sites and the app origins) plus the
// environment's own ORIGINS_EXTRA var of wrangler.toml (comma-separated): localhost in dev and staging, nothing in production. A missing var adds nothing.
export const originsFor = (env, base = CFG.ONLINE.ORIGINS) => [...base, ...String(env?.ORIGINS_EXTRA ?? "").split(",").map(s => s.trim()).filter(Boolean)];

// ---------- counters ----------
// at most `limit` hits in any `windowMs`: true when this hit is allowed (and counted)
export class SlidingLimit {
  /** @param {number} limit @param {number} windowMs */
  constructor(limit, windowMs) { this.limit = limit; this.windowMs = windowMs; this.stamps = []; }
  hit(now = Date.now()) {
    const from = now - this.windowMs;
    while (this.stamps.length && this.stamps[0] <= from) this.stamps.shift();
    if (this.stamps.length >= this.limit) return false;
    this.stamps.push(now);
    return true;
  }
}
// SPEC-072 AC 5: a token bucket per kind of message of one socket — `rate` messages a second refill it, `burst` is how many it holds. take() → "ok" (a token was there), "ignore" (the bucket
// is empty: the message is dropped) or "flood" (the overdraft has reached `factor` × the burst: the socket is closed). A stalled link's buffered inputs fit the burst; a script does not.
export class TokenBucket {
  /** @param {number} rate @param {number} burst @param {number} [factor] */
  constructor(rate, burst, factor = CFG.ONLINE.FLOOD_FACTOR) { this.rate = rate; this.burst = burst; this.floor = -factor * burst; this.tokens = burst; this.at = null; }
  take(now = Date.now()) {
    if (this.at !== null) this.tokens = Math.min(this.burst, this.tokens + (now - this.at) / 1000 * this.rate);
    this.at = now;
    this.tokens -= 1;
    if (this.tokens >= 0) return "ok";
    return this.tokens <= this.floor ? "flood" : "ignore";
  }
}

// SPEC-072 AC 9: a store that is written at most every `ms`, and on an alarm. mark(now) says what to do about a change: "write" (now), "arm" (set the alarm for `at`) or "none" (the alarm is set)
export class WriteGate {
  /** @param {number} ms */
  constructor(ms) { this.ms = ms; this.last = -Infinity; this.dirty = false; this.armed = false; }
  mark(now) {
    this.dirty = true;
    if (now - this.last >= this.ms) return "write";
    if (this.armed) return "none";
    this.armed = true;
    return "arm";
  }
  wrote(now) { this.dirty = false; this.armed = false; this.last = now; }
  get at() { return this.last + this.ms; }
}

// ---------- rooms in play per address (SPEC-072 AC 6) ----------
// The Limiter of an address keeps one record in its storage — { room id → expiry } — so the count survives an eviction. A room holds its place for `ttl` s and renews it while it lives;
// one that dies without saying so frees its place when the lease runs out. `storage`: anything with async get / put / delete (a Durable Object's, or a Map wrapper in a test)
const LEASES = "leases";
async function liveLeases(storage, now) {
  const live = {};
  for (const [room, until] of Object.entries((await storage.get(LEASES)) ?? {})) if (until > now) live[room] = until;
  return live;
}
const keepLeases = (storage, live) => (Object.keys(live).length ? storage.put(LEASES, live) : storage.delete(LEASES));
/** the room holds (or renews) a place until now + ttl → false when the address already has `cap` other rooms (a renewal passes Infinity: a room that lives is counted whatever the cap says) */
export async function holdLease(storage, room, cap, now = Date.now(), ttl = CFG.ONLINE.LEASE_S) {
  const live = await liveLeases(storage, now);
  if (!(room in live) && Object.keys(live).length >= cap) return false;
  live[room] = now + ttl * 1000;
  await keepLeases(storage, live);
  return true;
}
export async function dropLease(storage, room, now = Date.now()) {
  const live = await liveLeases(storage, now);
  delete live[room];
  await keepLeases(storage, live);
}

// ---------- test hooks (TEST_HOOKS=1 only) ----------
// what a Durable Object call fails with: the two messages Cloudflare gives (the spending cap of a Paid plan, the Free plan's daily limit); `kinds` is a comma list of limiter | room | stats
export const DO_ERRORS = Object.freeze({ cap: "Exceeded the account's spending cap for Durable Objects", daily: "Exceeded allowed rows written in Durable Objects free tier." });
export const hookThrows = (kinds, kind) => String(kinds ?? "").split(",").includes(kind);

// ---------- the IP key ----------
// the Limiter is named by a salted hash of the client IP that changes every UTC day: the same child gets a new name each day, and the
// address itself is never stored or logged (SPEC-013 AC 8, RR-56)
export const dayKey = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);
export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, "0")).join("");
}
// SPEC-072 AC 7: what one "address" is — an IPv4 address whole, an IPv6 address by its /64 (a home gets a whole /64: it has as many addresses as it likes). An IPv4-mapped one is its IPv4.
export function ipNetwork(ip) {
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (mapped) return mapped[1];
  if (!ip.includes(":")) return ip;
  const [head, tail] = ip.split("::"), h = head ? head.split(":") : [], t = tail ? tail.split(":") : [];
  const groups = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t];
  return groups.slice(0, 4).map(g => g.toLowerCase().padStart(4, "0")).join(":");
}
export const ipKey = (ip, salt, now = Date.now()) => sha256Hex(`${salt}|${dayKey(now)}|${ipNetwork(ip)}`);
