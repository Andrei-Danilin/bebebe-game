// SPEC-013 AC 4: protocol v1 — what the Room accepts from a client. Every incoming text is parsed here and nothing else reads it:
// types and ranges are checked, the input vector is clamped to length 1, unknown fields are dropped (the result holds only the
// fields of the message type), a text over CFG.ONLINE.MAX_MSG bytes is refused. Pure (no Workers API), so Node tests import it.
import { CFG, GLOVES, UPGRADES, WORLDS, findById, levelsPerWorld, upgTop } from "../../src/core/config.js";
import { COMPAT } from "../../src/core/compat.js";
import { validShare } from "../../src/core/online-reward.js";
import { DAD_EXTRAS, EXTRAS, HAIRS, HATS, JACKETS, PANTS } from "../../src/core/wardrobe.js";

export const PROTOCOL = CFG.ONLINE.PROTOCOL;   // defined once, in CFG.ONLINE (the client reads the same number)
/**
 * SPEC-014 AC 8: is a client of this protocol version served? The current one always; the PREVIOUS one (the entry before the last of CFG.ONLINE.PROTOCOL_HISTORY) for
 * PROTOCOL_GRACE_DAYS after the day the current one began (app-store users update slowly); every other number is "updateRequired".
 * @param {unknown} p @param {number} [now] ms @param {{ PROTOCOL: number, PROTOCOL_HISTORY: { protocol: number, since: string }[], PROTOCOL_GRACE_DAYS: number }} [cfg]
 */
export function acceptedProtocol(p, now = Date.now(), cfg = CFG.ONLINE) {
  if (typeof p !== "number") return false;
  if (p === cfg.PROTOCOL) return true;
  const h = cfg.PROTOCOL_HISTORY, last = h.length - 1;
  if (last < 1 || h[last].protocol !== cfg.PROTOCOL || h[last - 1].protocol !== p) return false;
  return now < Date.parse(h[last].since + "T00:00:00Z") + cfg.PROTOCOL_GRACE_DAYS * 86_400_000;
}
/**
 * SPEC-060 AC 4: the online compatibility version this server speaks — COMPAT.version (src/core/compat.js). A test server (TEST_HOOKS=1) may name another with TEST_COMPAT, so a test can make
 * the Room older or newer than a client without editing the core.
 * @param {any} [env]
 */
export function serverCompat(env) {
  const t = env && env.TEST_HOOKS === "1" ? Number(env.TEST_COMPAT) : NaN;
  return Number.isInteger(t) && t >= 1 && t <= 9999 ? t : COMPAT.version;
}
/** SPEC-060 AC 4: a client's compat version (0: none sent, an old client) against the server's → "ok" (equal) | "old" (the client must update: updateRequired) | "new" (the server is older: serverOlder) */
export const compatVerdict = (client, server = COMPAT.version) => (client === server ? "ok" : client < server ? "old" : "new");
/** the compat field of a hello or a POST /rooms body: a whole number 1…9999; absent → 0 (an old client); anything else → undefined (refused) @param {unknown} v */
export const compatOf = v => (v === undefined ? 0 : whole(v, 1, 9999));
export const PLATFORMS = Object.freeze(["web", "ios", "android"]);
export const ENTITLEMENTS = Object.freeze(["free", "full"]);
// the Room is a lobby again as soon as the level's `result` is sent: there is no "result" phase (decided during the run; the client shows its result screen on the message)
export const PHASES = Object.freeze(["lobby", "play"]);
// why a world is open or closed on the owner's map (progress-rules.js worldOpen: start, previous, bonus, played, locked; SPEC-045: purchase)
// SPEC-063 AC 7: the room's steps the owner's screen is on — only these two exist (the Room keeps no other client state); the friends' screen says "choosing a level…" or "waiting for … to start"
export const STEPS = Object.freeze(["choosing", "waiting"]);
export const MAP_REASONS = Object.freeze(["start", "previous", "bonus", "played", "locked", "purchase"]);
export const NAME_PARTS = CFG.ONLINE.NAME_PARTS;   // I18N.onlineAdj / I18N.onlineAnimal: 16 each (SPEC-013 AC 10)
const MAX_SEQ = 2 ** 31 - 1;
const TOKEN_RE = /^[A-Za-z0-9_-]{16,64}$/;
const VERSION_RE = /^[\w.+-]{1,32}$/;
const CORE_RE = /^[0-9a-f]{10}$/;

// helpers: each returns the normalised value, or `undefined` for a wrong type / out of range (the caller refuses the message)
const plain = v => !!v && typeof v === "object" && !Array.isArray(v);
const whole = (v, min, max) => (Number.isInteger(v) && v >= min && v <= max ? v : undefined);
const finite = v => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const flag = (v, dflt = false) => (v === undefined ? dflt : typeof v === "boolean" ? v : undefined);
const oneOf = (v, list) => (list.includes(v) ? v : undefined);
// SPEC-046 AC 4: the share of the level's coins that goes to the friends — 0…100 in steps of CFG.ONLINE.SHARE_STEP; anything else is undefined
export const shareOf = v => (validShare(v) ? v : undefined);
// a count in a gear field: the shop's maximum clamps it (a trusted client may not be honest; SPEC-013 AC 11)
const count = (v, max) => (typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : undefined);

const maybe = (key, v) => (v === undefined ? {} : { [key]: v });   // a field of the message only when it was sent
// SPEC-076: a sticker id (an id of CFG.FINDS.list) or undefined
const findId = v => (typeof v === "string" && findById(v) ? v : undefined);
// SPEC-076 AC 7b: the sticker ids a client owns, clamped: known ids only, no repeats, at most as many as there are. Anything that is not an array is no field — that kid takes no part in finds
const findsOf = v => (Array.isArray(v) ? [...new Set(v.map(findId).filter(id => id !== undefined))].slice(0, CFG.FINDS.list.length) : undefined);

// the input vector: any direction, never longer than 1 (a client that sends (3, 4) moves like (0.6, 0.8))
export function clampVector(mx, my) {
  const len = Math.hypot(mx, my);
  return len > 1 ? { mx: mx / len, my: my / len } : { mx, my };
}

// SPEC-078: an accessory id of ITS list — the kid's `extra` (EXTRAS), the host's Dad's `dadExtra` (DAD_EXTRAS): an id that is not in that list (unknown, or the other slot's) is none, never a refusal (an old client sends no field); none is no field
const extraId = (v, list) => (typeof v === "string" && v !== "none" && list.some(q => q.id === v) ? v : undefined);
function look(v) {
  if (!plain(v)) return undefined;
  const hair = whole(v.hair, 0, HAIRS.length - 1), hat = whole(v.hat, 0, HATS.length - 1);
  const jacket = whole(v.jacket, 0, JACKETS.length - 1), pants = whole(v.pants, 0, PANTS.length - 1);
  if ([hair, hat, jacket, pants].includes(undefined)) return undefined;
  return { hair, hat, jacket, pants, ...maybe("extra", extraId(v.extra, EXTRAS)), ...maybe("dadExtra", extraId(v.dadExtra, DAD_EXTRAS)) };
}
function upgrades(v) {
  if (v === undefined) return Object.fromEntries(Object.keys(UPGRADES).map(k => [k, 0]));
  if (!plain(v)) return undefined;
  const out = {};
  for (const k of Object.keys(UPGRADES)) {
    const n = v[k] === undefined ? 0 : count(v[k], upgTop(k));
    if (n === undefined) return undefined;
    out[k] = n;
  }
  return out;
}
// the owner's map, compact (SPEC-013 AC 12): per world { open, reason, unlocked, won (a bit mask of the won levels: bit n-1), stars (a string, one
// digit 0…STARS_PER_LEVEL per level) }; unknown worlds and fields are dropped. Six worlds fit in about 400 bytes
function worlds(v) {
  if (!plain(v)) return undefined;
  const out = {}, levels = levelsPerWorld();
  for (const w of WORLDS) {
    if (v[w] === undefined) continue;
    const q = v[w];
    if (!plain(q)) return undefined;
    const open = flag(q.open), reason = oneOf(q.reason, MAP_REASONS), unlocked = whole(q.unlocked, 1, levels), won = whole(q.won, 0, 2 ** levels - 1);
    const stars = typeof q.stars === "string" && q.stars.length <= levels && new RegExp(`^[0-${CFG.STARS_PER_LEVEL}]*$`).test(q.stars) ? q.stars : undefined;
    if ([open, reason, unlocked, won, stars].includes(undefined)) return undefined;
    out[w] = { open, reason, unlocked, won, stars };
  }
  return out;
}

// one normaliser per client message type: (raw object) → the message's own fields, or undefined when refused. `type` is added by the caller
const NORMALISE = {
  hello(m, cfg, now) {
    if (!acceptedProtocol(m.protocol, now, cfg)) return undefined;
    const clientVersion = typeof m.clientVersion === "string" && VERSION_RE.test(m.clientVersion) ? m.clientVersion : undefined;
    const platform = oneOf(m.platform, PLATFORMS), entitlement = oneOf(m.entitlement, ENTITLEMENTS);
    // token (a rejoin) and ownerKey (the creator's one-time key from POST /rooms) are optional, both random strings of the same shape
    const opt = v => (v === undefined ? undefined : typeof v === "string" && TOKEN_RE.test(v) ? v : null);
    const token = opt(m.token), ownerKey = opt(m.ownerKey);
    // core: the fingerprint of the client's game core (core/build.js CORE_BUILD): for logs only since SPEC-060 — the Room decides on compat
    const core = typeof m.core === "string" && CORE_RE.test(m.core) ? m.core : "";
    // compat (SPEC-060): the version of the shared online game (core/compat.js); a missing one is 0 and the Room answers updateRequired, a malformed one is a bad message
    const compat = compatOf(m.compat);
    const netdebug = flag(m.netdebug);   // SPEC-062 AC 2: the client wants its input queue reported in its snapshots (the network panel); absent = no
    const finds = findsOf(m.finds);   // SPEC-076: optional, never refuses the hello (an old client has none)
    if ([clientVersion, platform, entitlement, compat, netdebug].includes(undefined) || token === null || ownerKey === null) return undefined;
    return { protocol: m.protocol, clientVersion, platform, entitlement, core, compat, ...(netdebug ? { netdebug: true } : {}), ...maybe("finds", finds), ...maybe("token", token), ...maybe("ownerKey", ownerKey) };
  },
  foundAck(m) { const id = findId(m.id); return id === undefined ? undefined : { id }; },   // SPEC-076 AC 7d: the client has the sticker of a `found` message in its save
  setLook(m) { const l = look(m.look); return l && { look: l }; },
  setName(m) {
    const adj = whole(m.adj, 0, NAME_PARTS - 1), animal = whole(m.animal, 0, NAME_PARTS - 1);
    return adj === undefined || animal === undefined ? undefined : { adj, animal };
  },
  setGear(m) {
    const glove = m.glove === undefined || m.glove === null ? "none" : oneOf(m.glove, ["none", ...Object.keys(GLOVES)]);
    const gloveCharges = m.gloveCharges === undefined ? 0 : count(m.gloveCharges, CFG.SAVE_MAX_CHARGES);
    const kisses = m.kisses === undefined ? 0 : count(m.kisses, CFG.SAVE_MAX_CHARGES), kits = m.kits === undefined ? 0 : count(m.kits, CFG.SAVE_MAX_CHARGES);
    const up = upgrades(m.upgrades);
    return [glove, gloveCharges, kisses, kits, up].includes(undefined) ? undefined : { glove, gloveCharges, kisses, kits, upgrades: up };
  },
  setProgress(m) { const w = worlds(m.worlds); return w && { worlds: w }; },
  setLevel(m) {
    const world = oneOf(m.world, WORLDS), n = whole(m.n, 1, levelsPerWorld());
    return world === undefined || n === undefined ? undefined : { world, n };
  },
  setShare(m) { const pct = shareOf(m.pct); return pct === undefined ? undefined : { pct }; },
  setStep(m) { const step = oneOf(m.step, STEPS); return step === undefined ? undefined : { step }; },   // SPEC-063 AC 7
  lock(m) { return typeof m.on === "boolean" ? { on: m.on } : undefined; },
  remove(m) { const slot = whole(m.slot, 0, CFG.ONLINE.MAX_LITTLES - 1); return slot === undefined ? undefined : { slot }; },
  start() { return {}; },
  input(m) {
    const seq = whole(m.seq, 0, MAX_SEQ), mx = finite(m.mx), my = finite(m.my);
    const kiss = flag(m.kiss), kit = flag(m.kit), tiptoe = flag(m.tiptoe);
    if ([seq, mx, my, kiss, kit, tiptoe].includes(undefined)) return undefined;
    return { seq, ...clampVector(mx, my), kiss, kit, tiptoe };
  },
  // SPEC-062: the network panel was switched on or off while connected (the hello says it at the start)
  netdebug(m) { const on = flag(m.on); return on === undefined || m.on === undefined ? undefined : { on }; },
  leave() { return {}; },
  mismatch() { return {}; },   // SPEC-060 AC 5: this client's own build of the running level is not the Room's (levelSignature): it is leaving
  // SPEC-062 AC 6: `rtt` — the round trip in ms the client measured on its last pong (the Room keeps a running estimate per kid for its lag compensation).
  // SPEC-096 AC 4: `view` — the ms the client draws the others behind the newest snapshot (optional: an older client sends none and the Room takes INTERP_MS)
  ping(m) {
    const t = m.t === undefined ? undefined : whole(m.t, 0, Number.MAX_SAFE_INTEGER);
    const rtt = m.rtt === undefined ? undefined : whole(m.rtt, 0, 60_000);
    const view = m.view === undefined ? undefined : whole(m.view, 0, 60_000);
    if ((m.t !== undefined && t === undefined) || (m.rtt !== undefined && rtt === undefined) || (m.view !== undefined && view === undefined)) return undefined;
    return { ...(t === undefined ? {} : { t }), ...(rtt === undefined ? {} : { rtt }), ...(view === undefined ? {} : { view }) };
  }
};
export const CLIENT_TYPES = Object.freeze(Object.keys(NORMALISE));
// messages only the room owner may send (SPEC-013 AC 4)
export const OWNER_TYPES = Object.freeze(["setProgress", "setLevel", "setShare", "setStep", "lock", "remove", "start"]);

// SPEC-072 AC 5: the wire rule of the input bucket — a text that begins with the object's `type` key set to "input" (any spacing) spends the input bucket, before it is parsed; every other text spends the
// bucket of the other messages. The client writes `type` first (src/client/online/play.js); a message that claims input and is not one is answered badMessage
export const INPUT_PREFIX = /^\{\s*"type"\s*:\s*"input"/;

const bytes = text => new TextEncoder().encode(text).length;

/**
 * Parse and validate one client text. `ok: true` → { msg } with `type` and only that type's fields; `ok: false` → { error } = the code of the
 * `error` message to answer ("tooBig", "badJson", "badMessage", "unknownType") or "updateRequired" (a hello of another protocol version).
 * @param {unknown} text @param {any} [cfg] (CFG.ONLINE: MAX_MSG, the protocol history) @param {number} [now]
 * @returns {{ ok: true, msg: any } | { ok: false, error: string }}
 */
export function parseClientMessage(text, cfg = CFG.ONLINE, now = Date.now()) {
  if (typeof text !== "string") return { ok: false, error: "badMessage" };       // a binary frame is never part of protocol v1
  if (text.length > cfg.MAX_MSG || bytes(text) > cfg.MAX_MSG) return { ok: false, error: "tooBig" };
  let raw;
  try { raw = JSON.parse(text); } catch { return { ok: false, error: "badJson" }; }
  if (!plain(raw) || typeof raw.type !== "string") return { ok: false, error: "badMessage" };
  if (!Object.hasOwn(NORMALISE, raw.type)) return { ok: false, error: "unknownType" };
  if (raw.type === "hello" && typeof raw.protocol === "number" && !acceptedProtocol(raw.protocol, now, cfg)) return { ok: false, error: "updateRequired" };
  const fields = NORMALISE[raw.type](raw, cfg, now);
  return fields === undefined ? { ok: false, error: "badMessage" } : { ok: true, msg: { type: raw.type, ...fields } };
}

export const errorMsg = code => ({ type: "error", code });
