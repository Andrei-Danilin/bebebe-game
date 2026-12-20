// SPEC-013 AC 4 / 2 / 8 (the pure parts, no server): protocol validation, room codes, the Origin check and the counters.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { INPUT } from "./harness.mjs";
import { CFG, WORLDS, levelsPerWorld } from "../../src/core/config.js";
import { CLIENT_TYPES, INPUT_PREFIX, OWNER_TYPES, PHASES, PROTOCOL, ROUND_MAX, clampVector, parseClientMessage } from "../../online/src/protocol.js";
import { SlidingLimit, TokenBucket, dayKey, ipKey, ipNetwork, normaliseCode, originAllowed, originsFor, randomCode, validCode } from "../../online/src/limits.js";
// the allowed hosts are read from the config (src/core/deploy.js), not repeated here
const SITE_ORIGIN = new URL(CFG.ONLINE.SHARE_BASE).origin, PAGES_ORIGIN = CFG.ONLINE.ORIGINS[0];

const parse = m => parseClientMessage(typeof m === "string" ? m : JSON.stringify(m));
const ok = m => { const r = parse(m); assert.equal(r.ok, true, JSON.stringify(r)); return r.msg; };
const bad = (m, error = "badMessage") => assert.deepEqual(parse(m), { ok: false, error });
const HELLO = { type: "hello", protocol: 1, clientVersion: "1.0.0", platform: "web", entitlement: "free" };

test("CFG.ONLINE holds the spec's numbers", () => {
  const o = CFG.ONLINE;
  assert.equal(o.CODE_LEN, 5);
  assert.equal(o.CODE_ALPHABET, "ABCDEFGHJKMNPQRSTUVWXYZ23456789");
  assert.deepEqual([o.MAX_LITTLES, o.SNAP_HZ, o.INTERP_MS, o.MAX_MSG], [5, 30, 70, 2048]);
  assert.deepEqual([o.REJOIN_TIME, o.EMPTY_ROOM_TTL, o.IDLE_ROOM_TTL, o.ROOMS_PER_IP_MIN, o.JOINS_PER_IP_MIN], [60, 120, 900, 5, 20]);
  assert.ok(o.ORIGINS.includes("capacitor://localhost") && o.ORIGINS.includes("https://localhost") && o.ORIGINS.includes(SITE_ORIGIN));
  assert.ok(!o.ORIGINS.some(x => x.startsWith("http://localhost")), "SPEC-014: localhost is per environment (ORIGINS_EXTRA of wrangler.toml), not in the shared list");
  assert.deepEqual(Object.keys(o.SERVERS), ["local", "staging", "prod"]);
  assert.equal(o.SERVERS.local, "ws://localhost:8787");
});

test("every client message type of AC 4 has a validator, and only the owner ones are owner-only", () => {
  assert.deepEqual([...CLIENT_TYPES].sort(), ["econAck", "foundAck", "hello", "input", "leave", "lock", "mismatch", "netdebug", "ping", "remove", "resultAck", "setGear", "setLevel", "setLook", "setName", "setProgress", "setShare", "setStep", "start"].sort());
  assert.deepEqual([...OWNER_TYPES].sort(), ["lock", "remove", "setLevel", "setProgress", "setShare", "setStep", "start"]);
  assert.equal(PROTOCOL, 1);
  assert.deepEqual([...PHASES], ["lobby", "play"], "no result phase: the Room is a lobby again once the result is sent");
});

test("hello: valid, token optional, unknown fields dropped", () => {
  assert.deepEqual(ok(HELLO), { type: "hello", protocol: 1, clientVersion: "1.0.0", platform: "web", entitlement: "free", core: "", compat: 0 }, "no core: an empty one (logs only); no compat: 0 (the Room answers updateRequired)");
  assert.equal(ok({ ...HELLO, core: "0123abcdef" }).core, "0123abcdef", "the core fingerprint of the client");
  assert.equal(ok({ ...HELLO, core: "NOT-A-HASH!" }).core, "", "a malformed one counts as none");
  const token = "A".repeat(32);
  assert.equal(ok({ ...HELLO, token, extra: "x", platform: "ios", entitlement: "full" }).token, token);
  assert.equal(ok({ ...HELLO, ownerKey: token }).ownerKey, token, "the creator's one-time key");
  bad({ ...HELLO, ownerKey: "short" });
  assert.deepEqual(Object.keys(ok({ ...HELLO, extra: 1, name: "Ann", deviceId: "d" })).sort(), ["clientVersion", "compat", "core", "entitlement", "platform", "protocol", "type"]);
  for (const patch of [{ platform: "tv" }, { entitlement: "gold" }, { clientVersion: 1 }, { clientVersion: "" }, { token: "short" }, { token: 7 }, { token: "!".repeat(32) }, { protocol: undefined }, { protocol: "1" }])
    bad({ ...HELLO, ...patch });
});

test("an unknown protocol version answers updateRequired", () => {
  bad({ ...HELLO, protocol: 2 }, "updateRequired");
  bad({ ...HELLO, protocol: 0 }, "updateRequired");
  bad({ ...HELLO, protocol: 99, platform: "tv" }, "updateRequired");   // before any other check: an old client may send a shape we do not know
});

test("size, JSON and shape limits", () => {
  assert.equal(CFG.ONLINE.MAX_MSG, 2048);
  bad("x".repeat(2049), "tooBig");
  bad(JSON.stringify({ type: "ping", pad: "x".repeat(2100) }), "tooBig");
  assert.equal(parse(JSON.stringify({ type: "ping", pad: "x".repeat(2000) })).ok, true, "just under the limit is fine");
  bad("é".repeat(1100), "tooBig");                                  // 2200 bytes, 1100 characters: the limit is in bytes
  bad("{not json", "badJson");
  bad("", "badJson");
  for (const v of ["[]", "null", "7", "\"ping\"", "{}", "{\"type\":5}"]) bad(v);
  bad({ type: "teleport" }, "unknownType");
  bad({ type: "constructor" }, "unknownType");
  bad({ type: "__proto__" }, "unknownType");
  assert.deepEqual(parseClientMessage(new ArrayBuffer(4)), { ok: false, error: "badMessage" }, "a binary frame");
});

test("setName: indices 0..15 only (names are picked, never typed)", () => {
  assert.deepEqual(ok({ type: "setName", adj: 0, animal: 15, extra: 1 }), { type: "setName", adj: 0, animal: 15 });
  for (const m of [{ adj: 16, animal: 0 }, { adj: -1, animal: 0 }, { adj: 1.5, animal: 0 }, { adj: "3", animal: 0 }, { adj: 0 }, { animal: 0 }, { adj: 0, animal: null }, { adj: "Fast", animal: "Penguin" }])
    bad({ type: "setName", ...m });
});

test("setLook: the four outfit indices inside their lists", () => {
  const look = { hair: 1, hat: 4, jacket: 2, pants: 3 };
  assert.deepEqual(ok({ type: "setLook", look: { ...look, cape: 9 } }), { type: "setLook", look });
  for (const patch of [{ hair: 99 }, { hat: -1 }, { jacket: 1.2 }, { pants: "0" }, { hair: undefined }]) bad({ type: "setLook", look: { ...look, ...patch } });
  bad({ type: "setLook" });
  bad({ type: "setLook", look: [1, 2, 3, 4] });
});

test("setLook (SPEC-078): the accessories by id, each only from its own list — an unknown id or the other list's is none, never a refusal; none is no field", () => {
  const look = { hair: 1, hat: 4, jacket: 2, pants: 3 };
  assert.deepEqual(ok({ type: "setLook", look: { ...look, extra: "starshades", dadExtra: "partyhat" } }), { type: "setLook", look: { ...look, extra: "starshades", dadExtra: "partyhat" } });
  // the kid's slot takes a kid's id only, Dad's slot a Dad's id only
  assert.deepEqual(ok({ type: "setLook", look: { ...look, extra: "partyhat", dadExtra: "starshades" } }).look, look, "the other slot's id is none");
  for (const bad of ["nope", "none", "", 7, null, ["scarf"], { id: "scarf" }, "Scarf", "scarf ", "__proto__", "constructor", "hasOwnProperty", "toString"]) assert.deepEqual(ok({ type: "setLook", look: { ...look, extra: bad, dadExtra: bad } }).look, look, `an id that is ${JSON.stringify(bad)} is none`);
  assert.deepEqual(ok({ type: "setLook", look: { ...look, extra: "scarf" } }).look, { ...look, extra: "scarf" }, "one of them alone");
  assert.deepEqual(ok({ type: "setLook", look }).look, look, "an old client sends none: no field");
});

test("setGear: types checked, counts clamped to the shop maximums", () => {
  const big = ok({ type: "setGear", glove: "mega", gloveCharges: 1e12, kisses: 99999, kits: -5, upgrades: { fastFeet: 99, longItems: 2, quickHelp: -1, bogus: 3 }, extra: 1 });
  assert.deepEqual(big, { type: "setGear", glove: "mega", gloveCharges: CFG.SAVE_MAX_CHARGES, kisses: CFG.SAVE_MAX_CHARGES, kits: 0, upgrades: { fastFeet: 3, longItems: 2, quickHelp: 0 } });
  assert.deepEqual(ok({ type: "setGear" }), { type: "setGear", glove: "none", gloveCharges: 0, kisses: 0, kits: 0, upgrades: { fastFeet: 0, longItems: 0, quickHelp: 0 } });
  for (const m of [{ glove: "rocket" }, { glove: 5 }, { kisses: "3" }, { kits: null }, { gloveCharges: {} }, { upgrades: [] }, { upgrades: { fastFeet: "1" } }]) bad({ type: "setGear", ...m });
});

test("input: the vector is clamped to length 1, the rest is typed", () => {
  const m = ok({ type: "input", seq: 7, rd: 2, mx: 3, my: 4, kiss: true, hax: "x" });
  assert.deepEqual(m, { type: "input", seq: 7, rd: 2, mx: 0.6, my: 0.8, kiss: true, kit: false, tiptoe: false });
  const far = ok({ type: "input", seq: 0, rd: 1, mx: -50, my: 50 });
  assert.equal(Math.hypot(far.mx, far.my).toFixed(9), "1.000000000");
  assert.deepEqual(ok({ type: "input", seq: 1, rd: 1, mx: 0.3, my: -0.4 }), { type: "input", seq: 1, rd: 1, mx: 0.3, my: -0.4, kiss: false, kit: false, tiptoe: false }, "short vectors stay as they are");
  assert.deepEqual(clampVector(0, 0), { mx: 0, my: 0 });
  for (const patch of [{ seq: -1 }, { seq: 1.5 }, { seq: 2 ** 31 }, { seq: "1" }, { mx: "0" }, { my: null }, { kiss: 1 }, { kit: "yes" }, { tiptoe: null }, { mx: undefined }])
    bad({ type: "input", seq: 1, rd: 1, mx: 0, my: 0, ...patch });
  bad("{\"type\":\"input\",\"seq\":1,\"rd\":1,\"mx\":1e999,\"my\":0}");   // a JSON number that overflows is Infinity
});

// SPEC-113 AC 1: an input names the round of the level it is for (roomState.round); the acknowledgements of the economy events and of a result are whole numbers
test("an input needs a round; econAck and resultAck are typed", () => {
  bad({ type: "input", seq: 1, mx: 0, my: 0 });
  for (const rd of [-1, 1.5, "1", null, ROUND_MAX + 1]) bad({ type: "input", seq: 1, rd, mx: 0, my: 0 });
  assert.equal(ok({ type: "input", seq: 1, rd: 0, mx: 0, my: 0 }).rd, 0);
  assert.equal(ok({ type: "input", seq: 1, rd: ROUND_MAX, mx: 0, my: 0 }).rd, ROUND_MAX);
  assert.deepEqual(ok({ type: "econAck", rd: 3, id: 9, junk: 1 }), { type: "econAck", rd: 3, id: 9 });
  for (const m of [{ rd: 3 }, { id: 9 }, { rd: -1, id: 1 }, { rd: 1, id: 0 }, { rd: "1", id: 1 }, { rd: 1, id: 1.5 }]) bad({ type: "econAck", ...m });
  assert.deepEqual(ok({ type: "resultAck", id: 4 }), { type: "resultAck", id: 4 });
  for (const m of [{}, { id: 0 }, { id: "1" }, { id: 2 ** 31 }]) bad({ type: "resultAck", ...m });
});

test("owner messages: setLevel, lock, remove, start, setProgress", () => {
  assert.deepEqual(ok({ type: "setLevel", world: "city", n: 20, x: 1 }), { type: "setLevel", world: "city", n: 20 });
  for (const m of [{ world: "moon", n: 1 }, { world: "park", n: 0 }, { world: "park", n: levelsPerWorld() + 1 }, { world: "park", n: 1.5 }, { world: 1, n: 1 }, { world: "park" }]) bad({ type: "setLevel", ...m });
  assert.deepEqual(ok({ type: "lock", on: true }), { type: "lock", on: true });
  bad({ type: "lock", on: 1 });
  bad({ type: "lock" });
  assert.deepEqual(ok({ type: "remove", slot: 4 }), { type: "remove", slot: 4 });
  for (const slot of [5, -1, 1.5, "2", null]) bad({ type: "remove", slot });
  assert.deepEqual(ok({ type: "start", extra: 1 }), { type: "start" });
  assert.deepEqual(ok({ type: "leave" }), { type: "leave" });

  const world = { open: true, reason: "previous", unlocked: 5, won: 0b1111, stars: "3213" };
  const msg = ok({ type: "setProgress", worlds: { park: { ...world, junk: 1 }, city: { ...world, open: false, reason: "purchase" }, moon: world } });
  assert.deepEqual(Object.keys(msg.worlds).sort(), ["city", "park"], "unknown worlds are dropped");
  assert.deepEqual(msg.worlds.park, world, "unknown fields are dropped");
  for (const patch of [{ open: 1 }, { reason: "gift" }, { unlocked: 0 }, { unlocked: 21 }, { won: -1 }, { won: 2 ** 20 }, { stars: "4" }, { stars: "x" }, { stars: "3".repeat(21) }, { stars: [3] }])
    bad({ type: "setProgress", worlds: { park: { ...world, ...patch } } });
  bad({ type: "setProgress", worlds: [] });
  bad({ type: "setProgress", worlds: { park: 1 } });
  const all = Object.fromEntries(WORLDS.map(w => [w, { open: true, reason: "played", unlocked: levelsPerWorld(), won: 2 ** levelsPerWorld() - 1, stars: "3".repeat(levelsPerWorld()) }]));
  assert.ok(JSON.stringify({ type: "setProgress", worlds: all }).length < CFG.ONLINE.MAX_MSG, "a full map fits MAX_MSG");
  assert.equal(parse({ type: "setProgress", worlds: all }).ok, true);
});

test("ping may carry a number back", () => {
  assert.deepEqual(ok({ type: "ping" }), { type: "ping" });
  assert.deepEqual(ok({ type: "ping", t: 123456 }), { type: "ping", t: 123456 });
  bad({ type: "ping", t: "now" });
  bad({ type: "ping", t: -1 });
});

test("room codes: the alphabet, the length, no bias, typed text is normalised", () => {
  const seen = new Set();
  for (let i = 0; i < 2000; i++) {
    const code = randomCode();
    assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{5}$/);
    assert.equal(validCode(code), true);
    for (const c of code) seen.add(c);
  }
  assert.equal(seen.size, CFG.ONLINE.CODE_ALPHABET.length, "every character of the alphabet turns up");
  for (const c of "IL10O") assert.equal(CFG.ONLINE.CODE_ALPHABET.includes(c), false, `${c} is not in the alphabet`);
  assert.equal(normaliseCode(" k7qx2 "), "K7QX2");
  assert.equal(normaliseCode(null), "");
  for (const v of ["K7QX", "K7QX22", "K7Q10", "k7qx2", "", "K7 X2", null, 12345]) assert.equal(validCode(v), false, String(v));
  // rejection sampling: bytes at or above the cut are skipped, so a stream of 255s still gives a valid code from the next bytes
  let calls = 0;
  const code = randomCode(CFG.ONLINE, n => (++calls === 1 ? new Uint8Array(n).fill(255) : new Uint8Array(n).fill(0)));
  assert.equal(code, "AAAAA");
});

test("Origin: the game's sites, the Capacitor origins; localhost on any port only where the environment adds it (dev, staging)", () => {
  const dev = originsFor({ ORIGINS_EXTRA: "http://localhost:*" });
  for (const o of [PAGES_ORIGIN, SITE_ORIGIN, "capacitor://localhost", "https://localhost"]) assert.equal(originAllowed(o), true, o);
  for (const o of ["http://localhost:5173", "http://localhost:8123", "http://localhost"]) { assert.equal(originAllowed(o), false, "not in the shared list: " + o); assert.equal(originAllowed(o, dev), true, o); }
  for (const o of [PAGES_ORIGIN, SITE_ORIGIN, "capacitor://localhost", "https://localhost"]) assert.equal(originAllowed(o, dev), true, o);
  for (const o of ["https://evil.example", "http://evil.localhost:3000", "http://localhost.evil.example:80", `${PAGES_ORIGIN}.evil.example`, PAGES_ORIGIN.replace("https:", "http:"),
    "https://other.github.io", "capacitor://evil", "null", "", "http://localhost:99999x", "http://localhost/path", "https://localhost:8443/x"])
    assert.equal(originAllowed(o, dev), false, o);
  assert.equal(originAllowed(null), false);
  assert.equal(originAllowed("http://127.0.0.1:8787", dev), false, "only localhost, as the spec says");
});

test("SlidingLimit counts in memory", () => {
  const l = new SlidingLimit(3, 60_000);
  assert.deepEqual([0, 10, 20, 30].map(t => l.hit(t)), [true, true, true, false]);
  assert.equal(l.hit(59_999), false);
  assert.equal(l.hit(60_001), true, "the first hit left the window");
});

// SPEC-072 AC 5: the token bucket (the Room has one per socket for inputs and one for everything else)
test("TokenBucket: the burst passes, the rest is ignored, a flood (overdraft of FLOOD_FACTOR bursts) is closed, and it refills at the rate", () => {
  const o = CFG.ONLINE, run = (b, n, at = 1000, gap = 0) => Array.from({ length: n }, (_, i) => b.take(at + i * gap));
  const b = new TokenBucket(o.MSG_RATE, o.MSG_BURST);
  const first = run(b, o.MSG_BURST + 1);
  assert.deepEqual([first.filter(r => r === "ok").length, first.at(-1)], [o.MSG_BURST, "ignore"], "the burst passes, the next is ignored");
  const flood = run(new TokenBucket(o.MSG_RATE, o.MSG_BURST), 300);
  assert.equal(flood.indexOf("flood"), o.MSG_BURST + o.FLOOD_FACTOR * o.MSG_BURST - 1, "closed when the overdraft reaches FLOOD_FACTOR × the burst");
  const steady = new TokenBucket(o.INPUT_RATE, o.INPUT_BURST);
  assert.ok(run(steady, 30 * 60, 1000, 1000 / 30).every(r => r === "ok"), "30 inputs a second for a minute never run out");
  const stall = new TokenBucket(o.INPUT_RATE, o.INPUT_BURST);
  run(stall, 30 * 5, 1000, 1000 / 30);
  assert.ok(run(stall, 3 * 30 + 30, 10_000).every(r => r !== "flood"), "a 3-second stall's buffered inputs, then the live ones, are never a flood");
  const drained = new TokenBucket(10, 20);
  run(drained, 20, 0);
  assert.equal(drained.take(0), "ignore");
  assert.equal(drained.take(2000), "ok", "two seconds refill twenty tokens");
});

// SPEC-072 review: the ignored tail of a stall is a debt that drains at the rate, never a negative balance: after a 5-second stall's burst the live inputs are "ok" again within a second
test("TokenBucket: after a stall's burst the steady 30 inputs a second are ok again within a second", () => {
  const o = CFG.ONLINE, b = new TokenBucket(o.INPUT_RATE, o.INPUT_BURST), at = 1000;
  const burst = Array.from({ length: 5 * 30 }, () => b.take(at));   // five seconds of inputs delivered at once
  assert.equal(burst.filter(r => r === "ignore").length, 5 * 30 - o.INPUT_BURST, "the burst passes, the rest is ignored");
  assert.ok(!burst.includes("flood"), "and is not a flood");
  const live = Array.from({ length: 30 }, (_, i) => b.take(at + (i + 1) * (1000 / 30)));
  assert.equal(live.filter(r => r !== "ok").length, 0, "the next second of live inputs is all ok: no debt is carried as a negative balance");
  assert.ok(b.tokens >= 0 && b.debt < 5 * 30 - o.INPUT_BURST, `tokens ${b.tokens.toFixed(1)}, debt ${b.debt}`);
  const later = Array.from({ length: 10 * 30 }, (_, i) => b.take(at + 1000 + i * (1000 / 30)));
  assert.equal(later.filter(r => r !== "ok").length, 0, "and the debt left over is forgiven within ten more seconds of live inputs");
  assert.equal(b.debt, 0);
});

// SPEC-072 fix check: the debt drains slower than the bucket refills, so a script that stays above the rate (not only above twice the rate) is closed in bounded time; an honest steady rate never is
test("TokenBucket: a steady sender at 1.5 x the rate is closed within 30 s, one at the rate never is (600 s)", () => {
  const o = CFG.ONLINE, sim = (rate, burst, mult, seconds) => {
    const b = new TokenBucket(rate, burst), gap = 1000 / (rate * mult);
    for (let t = 0; t <= seconds * 1000; t += gap) { if (b.take(1000 + t) === "flood") return t / 1000; }
    return null;
  };
  for (const [name, rate, burst] of [["other", o.MSG_RATE, o.MSG_BURST], ["input", o.INPUT_RATE, o.INPUT_BURST]]) {
    const at = sim(rate, burst, 1.5, 600);
    assert.ok(at !== null && at <= 30, `${name} at 1.5x closed after ${at} s`);
    const slow = sim(rate, burst, 1.2, 600);
    assert.ok(slow !== null && slow <= 150, `${name} at 1.2x closed after ${slow} s`);
    assert.equal(sim(rate, burst, 1.0, 600), null, `${name} at 1.0x never closes`);
    assert.equal(sim(rate, burst, 0.75, 600), null, `${name} at 0.75x never closes`);
  }
});

// SPEC-072 review: the wire rule of the input bucket — the text of the client's input, in the key order it writes it, spends the input bucket; spacing does not matter; a message that is not an input does not
test("INPUT_PREFIX: the client's input text matches (and any spacing of it), nothing else does", () => {
  const src = readFileSync(new URL("../../src/client/online/play.js", import.meta.url), "utf8");
  assert.match(src, /send\(\{ type: "input", seq:/, "play.js writes `type` first");
  const text = JSON.stringify(INPUT(1));
  assert.ok(INPUT_PREFIX.test(text), text);
  for (const spaced of ['{ "type": "input", "seq": 1 }', '{"type" :"input"}', '{\n  "type": "input"\n}']) assert.ok(INPUT_PREFIX.test(spaced), spaced);
  for (const other of ['{"type":"ping"}', '{"seq":1,"type":"input"}', '{"type":"inputs"}', "input", '[{"type":"input"}]']) assert.equal(INPUT_PREFIX.test(other), false, other);
});

// SPEC-072 AC 7: an IPv6 address is one network of its /64, IPv4 stays whole
test("ipNetwork: IPv6 by its /64 (compressed or not), IPv4 whole, an IPv4-mapped address as its IPv4", async () => {
  assert.equal(ipNetwork("203.0.113.9"), "203.0.113.9");
  const net = "2001:0db8:0001:0002";
  for (const ip of ["2001:db8:1:2::1", "2001:db8:1:2:aaaa:bbbb:cccc:dddd", "2001:DB8:1:2::", "2001:db8:1:2:0:0:0:5"]) assert.equal(ipNetwork(ip), net, ip);
  assert.notEqual(ipNetwork("2001:db8:1:3::1"), net, "another /64");
  assert.equal(ipNetwork("::ffff:203.0.113.9"), "203.0.113.9");
  assert.equal(ipNetwork("::1"), "0000:0000:0000:0000");
  assert.equal(ipNetwork("unknown"), "unknown");
  const t = Date.UTC(2026, 10, 28, 12);
  assert.equal(await ipKey("2001:db8:1:2::1", "salt", t), await ipKey("2001:db8:1:2::ffff", "salt", t), "one key for the /64");
});

test("the IP key is a salted hash that rotates daily and never holds the address", async () => {
  const t = Date.UTC(2026, 10, 28, 12), next = t + 86_400_000;
  const a = await ipKey("203.0.113.9", "salt", t);
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, await ipKey("203.0.113.9", "salt", t + 3_600_000), "same day, same key");
  assert.notEqual(a, await ipKey("203.0.113.9", "salt", next), "a new day, a new key");
  assert.notEqual(a, await ipKey("203.0.113.9", "other", t), "another salt, another key");
  assert.notEqual(a, await ipKey("203.0.113.10", "salt", t));
  assert.ok(!a.includes("203"), "no address in the key");
  assert.equal(dayKey(t), "2026-11-28");
});

test("SPEC-046 AC 4: setShare takes 0…100 in steps of SHARE_STEP and nothing else", () => {
  for (let pct = 0; pct <= 100; pct += 10) assert.deepEqual(ok({ type: "setShare", pct, extra: 1 }), { type: "setShare", pct });
  for (const pct of [5, 15, 101, -10, 110, 33.5, "50", null, undefined, NaN, 1e9]) bad({ type: "setShare", pct });
  assert.ok(OWNER_TYPES.includes("setShare"), "owner only");
});

test("SPEC-062: hello may say netdebug (a flag, only true is kept); ping may carry the client's measured round trip `rtt` (0…60000 ms)", () => {
  assert.equal(ok({ ...HELLO, netdebug: true }).netdebug, true);
  assert.equal("netdebug" in ok(HELLO), false, "left out: nothing grows");
  assert.equal("netdebug" in ok({ ...HELLO, netdebug: false }), false);
  bad({ ...HELLO, netdebug: "yes" });
  assert.deepEqual(ok({ type: "ping", t: 5, rtt: 150 }), { type: "ping", t: 5, rtt: 150 });
  assert.deepEqual(ok({ type: "ping", rtt: 0 }), { type: "ping", rtt: 0 });
  // SPEC-096 AC 4: and `view`, the ms the client draws the others behind the newest snapshot (optional, additive: an older client sends none)
  assert.deepEqual(ok({ type: "ping", t: 5, rtt: 150, view: 120 }), { type: "ping", t: 5, rtt: 150, view: 120 });
  assert.deepEqual(ok({ type: "ping", view: 0 }), { type: "ping", view: 0 });
  bad({ type: "ping", view: -1 }); bad({ type: "ping", view: 1.5 }); bad({ type: "ping", view: "120" }); bad({ type: "ping", view: 60_001 });
  bad({ type: "ping", t: 5, rtt: -1 }); bad({ type: "ping", rtt: 1.5 }); bad({ type: "ping", rtt: "150" }); bad({ type: "ping", rtt: 60_001 });
});

test("SPEC-062: netdebug — the panel switched on or off while connected: a boolean `on`, nothing else", () => {
  assert.deepEqual(ok({ type: "netdebug", on: true }), { type: "netdebug", on: true });
  assert.deepEqual(ok({ type: "netdebug", on: false }), { type: "netdebug", on: false });
  bad({ type: "netdebug" }); bad({ type: "netdebug", on: 1 });
});

test("SPEC-063 AC 7: setStep takes choosing or waiting and nothing else; owner only", () => {
  for (const step of ["choosing", "waiting"]) assert.deepEqual(ok({ type: "setStep", step, extra: 1 }), { type: "setStep", step });
  for (const step of ["start", "play", "", "Choosing", 1, null, undefined, true]) bad({ type: "setStep", step });
  assert.ok(OWNER_TYPES.includes("setStep"), "owner only");
});

// SPEC-107 (S7): docs/server-privacy.md says the session token is never kept: not in the socket's attachment either (only its hash is in the slot)
test("the Room puts no session token in a socket's attachment", () => {
  const src = readFileSync(new URL("../../online/src/room.js", import.meta.url), "utf8");
  const calls = [...src.matchAll(/atts\.set\([^,]+, ([^;]*)\);/g)].map(m => m[1]);   // (SPEC-113: every attachment is written through `this.atts.set`)
  assert.ok(calls.length >= 3, "the attachment calls were found");
  assert.ok(!/serializeAttachment/.test(src), "no attachment is written behind the cache's back");
  for (const c of calls) assert.ok(!/\btoken\b/.test(c), `an attachment with the token: ${c}`);
});
