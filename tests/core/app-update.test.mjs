// SPEC-061 AC 4 / 6 / 10 / 11: the app's update rules without a device — the manifest (parse, signed text, Ed25519 verification), what a verified manifest asks (hold, minNative, current, older, rollback),
// and the checker (interval, download, the safe moment, hold and rollback) with a fake plugin. Manifests are signed by the real scripts/app-bundle.js signing rule with a throwaway key made in memory.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { manifestVerdict, parseManifest, signedText, verifyManifest } from "../../src/client/app-manifest.js";
import { capgoAdapter, createUpdater, safeMoment } from "../../src/client/app-update.js";
import { mode, setModeValue, ui } from "../../src/client/state.js";

const { newKeyPair } = createRequire(import.meta.url)("../../scripts/app-key.js");
const pair = newKeyPair();
const sign = (fields, key = pair.privateKey) => crypto.sign(null, Buffer.from(signedText(fields)), crypto.createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" })).toString("base64");
const FIELDS = { version: "aaaa1111", srcHash: "bbbb2222", compat: 1, minNative: 10001, built: 1000, url: "https://example.test/app/app-bundle-aaaa1111.zip", sha256: "ab".repeat(32) };
/** a signed manifest: `extra` fields are signed with the rest; `key` signs */
const manifest = (extra = {}, key) => { const f = { ...FIELDS, ...extra }; return { ...f, sig: sign(f, key) }; };
const CFG = { MANIFEST_URL: "https://example.test/app/app-update.json", CHECK_EVERY: 3600, PUBLIC_KEY: pair.publicKey };
const APP = { versionCode: 10001, running: null };

afterEach(() => { setModeValue("home"); ui.onlinePlay = false; });

test("the signed text is the manifest without sig, keys sorted, no spaces: the key order of the file does not matter", () => {
  const m = manifest({ hold: true });
  assert.equal(signedText(m), `{"built":1000,"compat":1,"hold":true,"minNative":10001,"sha256":"${FIELDS.sha256}","srcHash":"bbbb2222","url":"${FIELDS.url}","version":"aaaa1111"}`);
  assert.equal(signedText({ version: "x", sig: "s", built: 1 }), signedText({ built: 1, version: "x" }));
});

test("parseManifest takes the format and nothing else: every field is typed, the flags are booleans, the url is https, extra fields pass", () => {
  const good = manifest({ rollback: true, note: "kept" }), text = JSON.stringify(good);
  assert.deepEqual(parseManifest(text), good);
  const bad = o => parseManifest(JSON.stringify(o));
  for (const [what, o] of [["no sig", { ...good, sig: undefined }], ["sig of the wrong length", { ...good, sig: "AAAA" }], ["http url", { ...good, url: "http://example.test/a.zip" }],
    ["url with a space", { ...good, url: "https://example.test/a b.zip" }], ["sha256 in capitals", { ...good, sha256: "AB".repeat(32) }], ["minNative as text", { ...good, minNative: "10001" }],
    ["negative built", { ...good, built: -1 }], ["a path as the version", { ...good, version: "../x" }], ["hold as text", { ...good, hold: "yes" }], ["missing compat", { ...good, compat: undefined }]]) {
    assert.equal(bad(o), null, what);
  }
  for (const text of ["", "null", "[]", "7", "{", "x".repeat(5000), undefined]) assert.equal(parseManifest(text), null, `not a manifest: ${String(text).slice(0, 10)}`);
});

test("signature: good verifies; a changed field, another key, no signature, an empty or broken public key and a missing WebCrypto Ed25519 all fail closed", async () => {
  const m = manifest();
  assert.equal(await verifyManifest(m, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...m, version: "cccc3333" }, pair.publicKey), false, "a changed field");
  assert.equal(await verifyManifest(manifest({}, newKeyPair().privateKey), pair.publicKey), false, "signed by another key");
  assert.equal(await verifyManifest({ ...m, sig: "" }, pair.publicKey), false, "unsigned");
  assert.equal(await verifyManifest({ ...m, sig: undefined }, pair.publicKey), false, "no sig field");
  assert.equal(await verifyManifest(m, ""), false, "an empty public key refuses even a good signature");
  assert.equal(await verifyManifest(m, undefined), false);
  assert.equal(await verifyManifest(m, "not base64 !"), false, "a broken key");
  const real = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  Object.defineProperty(globalThis, "crypto", { value: { subtle: { importKey: () => Promise.reject(new Error("Ed25519 is not supported")) } }, configurable: true });
  try { assert.equal(await verifyManifest(m, pair.publicKey), false, "a WebView without Ed25519"); } finally { Object.defineProperty(globalThis, "crypto", real); }
  assert.equal(await verifyManifest(m, pair.publicKey), true, "and it works again");
});

test("the signed flags: hold and rollback are covered by the signature (taking one off, or adding one, breaks it)", async () => {
  const held = manifest({ hold: true }), { hold, ...stripped } = held;
  assert.equal(hold, true);
  assert.equal(await verifyManifest(held, pair.publicKey), true);
  assert.equal(await verifyManifest(stripped, pair.publicKey), false, "a hold that a middleman removed");
  assert.equal(await verifyManifest({ ...manifest(), rollback: true }, pair.publicKey), false, "a rollback that a middleman added");
});

test("manifestVerdict: minNative above the app → needsNative; the running version → current; hold keeps what runs; the built-in files take any bundle", () => {
  assert.equal(manifestVerdict(manifest(), APP), "switch");
  assert.equal(manifestVerdict(manifest({ minNative: 10001 }), { ...APP, versionCode: 10001 }), "switch", "equal is enough");
  assert.equal(manifestVerdict(manifest({ minNative: 10002 }), APP), "needsNative");
  assert.equal(manifestVerdict(manifest(), { ...APP, running: { version: "aaaa1111", built: 1000 } }), "current");
  assert.equal(manifestVerdict(manifest({ hold: true }), APP), "hold");
  assert.equal(manifestVerdict(manifest({ hold: true, rollback: true }), { ...APP, running: { version: "old", built: 5000 } }), "hold", "hold wins");
  assert.equal(manifestVerdict(manifest({ hold: false }), APP), "switch", "hold:false holds nothing");
});

test("an older build is a rollback only when the manifest says so (signed): otherwise it is refused", () => {
  const running = { version: "newer", built: 2000 };
  assert.equal(manifestVerdict(manifest({ built: 1000 }), { ...APP, running }), "older");
  assert.equal(manifestVerdict(manifest({ built: 1000, rollback: true }), { ...APP, running }), "switch");
  assert.equal(manifestVerdict(manifest({ built: 3000 }), { ...APP, running }), "switch", "a newer build");
  assert.equal(manifestVerdict(manifest({ built: 1000, rollback: false }), { ...APP, running }), "older");
});

// ----- the checker, with a fake plugin -----
const rig = ({ answer = JSON.stringify(manifest()), running = null, cfg = CFG, shipped = false, failDownload = null, failSet = false } = {}) => {
  const log = [], clock = { t: 0 }, texts = [answer];
  const adapter = {
    current: async () => running,
    download: async m => { log.push(`download ${m.version}`); if (failDownload) throw failDownload; return `id-${m.version}`; },
    set: async id => { log.push(`set ${id}`); if (failSet) throw new Error("no"); }
  };
  const get = async url => { log.push(`get ${url}`); const t = texts[Math.min(log.filter(l => l.startsWith("get")).length - 1, texts.length - 1)]; if (t instanceof Error) throw t; return t; };
  const u = createUpdater({ adapter, versionCode: async () => 10001, get, flush: () => log.push("flush"), now: () => clock.t, cfg: shipped ? undefined : cfg });
  return { u, log, clock, texts };
};
const sets = log => log.filter(l => l.startsWith("set"));

test("a good manifest: downloaded once in the background, switched to at the home screen after the saves were flushed", async () => {
  const { u, log } = rig();
  await u.check();
  assert.deepEqual(log, [`get ${CFG.MANIFEST_URL}`, "download aaaa1111"]);
  assert.deepEqual(u.status(), { result: "switch", pending: "aaaa1111" });
  u.tick();
  assert.deepEqual(log.slice(2), ["flush", "set id-aaaa1111"], "flush first, then the switch");
  u.tick(); u.tick();
  assert.equal(sets(log).length, 1, "once");
});

test("nothing is switched in a level, paused, the story, a scene, the shop, an online room or the lobby; the map and the home screen are the safe moments", async () => {
  const { u, log } = rig();
  await u.check();
  for (const m of ["play", "pause", "win", "lose", "story", "scene", "shop", "levelCard", "online", "settings", "grownups", "lang"]) { setModeValue(m); u.tick(); assert.equal(safeMoment(), false, m); }
  setModeValue("home"); ui.onlinePlay = true; u.tick();
  assert.equal(safeMoment(), false, "an online level on the home screen's mode");
  assert.deepEqual(sets(log), [], "no switch so far");
  ui.onlinePlay = false; setModeValue("map");
  u.tick();
  assert.equal(sets(log).length, 1, "the map");
  assert.equal(mode, "map");
});

test("the check runs at most once per CHECK_EVERY, a failed GET counts, two checks at once make one", async () => {
  const { u, log, clock, texts } = rig({ answer: new Error("offline") });
  await Promise.all([u.check(), u.check()]);
  assert.equal(log.length, 1, "one GET");
  assert.equal(u.status().result, "failed", "offline is not an error the kid sees");
  clock.t = 3599 * 1000; await u.check();
  assert.equal(log.length, 1, "inside the hour");
  texts.push(JSON.stringify(manifest()));
  clock.t = 3600 * 1000; await u.check();
  assert.equal(log.filter(l => l.startsWith("get")).length, 2, "an hour later");
  assert.equal(u.status().result, "switch");
  clock.t = 2 * 3600 * 1000; await u.check();
  assert.equal(log.filter(l => l.startsWith("download")).length, 1, "the same bundle is not downloaded twice");
});

test("an unsigned, wrongly signed, damaged or empty-key manifest is never downloaded or activated", async () => {
  for (const [what, answer, cfg] of [
    ["unsigned", JSON.stringify({ ...manifest(), sig: "A".repeat(86) + "==" })],
    ["another key", JSON.stringify(manifest({}, newKeyPair().privateKey))],
    ["not json", "<html>"],
    ["a changed field", JSON.stringify({ ...manifest(), minNative: 1 })],
    ["the right signature, an empty public key (the state until the key is given)", JSON.stringify(manifest()), { ...CFG, PUBLIC_KEY: "" }]]) {
    const { u, log } = rig({ answer, cfg });
    await u.check(); u.tick();
    assert.ok(!log.some(l => /^(download|set|flush)/.test(l)), what);
    assert.ok(["badSignature", "badManifest"].includes(u.status().result), what);
  }
});

test("the shipped config refuses a manifest signed by a key of its own making (whatever public key it holds, even none)", async () => {
  const { u, log } = rig({ shipped: true });
  await u.check(); u.tick();
  assert.ok(!log.some(l => /^(download|set)/.test(l)));
  assert.equal(u.status().result, "badSignature");
});

test("the manifest of a newer app: no download, and the checker says so (the store's update, step 4)", async () => {
  const { u, log } = rig({ answer: JSON.stringify(manifest({ minNative: 10002 })) });
  await u.check(); u.tick();
  assert.equal(u.status().result, "needsNative");
  assert.ok(!log.some(l => /^(download|set)/.test(l)));
});

test("hold: a held app downloads nothing and, with a bundle already waiting, drops it instead of switching", async () => {
  const { u, log } = rig({ answer: JSON.stringify(manifest({ hold: true })) });
  await u.check(); u.tick();
  assert.equal(u.status().result, "hold");
  assert.ok(!log.some(l => /^(download|set)/.test(l)));
  const waiting = rig();
  await waiting.u.check();
  assert.equal(waiting.u.status().pending, "aaaa1111");
  waiting.texts.push(JSON.stringify(manifest({ hold: true })));
  waiting.clock.t = 3600 * 1000; await waiting.u.check(); waiting.u.tick();
  assert.deepEqual(waiting.u.status(), { result: "hold", pending: null });
  assert.deepEqual(sets(waiting.log), []);
});

test("rollback: an older build is refused unless the signed manifest says rollback; the same version again is current", async () => {
  const running = { version: "newer", built: 2000 };
  const refused = rig({ running, answer: JSON.stringify(manifest({ built: 1000 })) });
  await refused.u.check(); refused.u.tick();
  assert.equal(refused.u.status().result, "older");
  assert.ok(!refused.log.some(l => /^(download|set)/.test(l)));
  const back = rig({ running, answer: JSON.stringify(manifest({ built: 1000, rollback: true })) });
  await back.u.check(); back.u.tick();
  assert.deepEqual(back.log.slice(1), ["download aaaa1111", "flush", "set id-aaaa1111"]);
  const same = rig({ running: { version: "aaaa1111", built: 1000 } });
  await same.u.check();
  assert.equal(same.u.status().result, "current");
});

test("a download the plugin refuses (the zip's sha256 is not the manifest's) or a switch that fails activates nothing and the checker goes on", async () => {
  const bad = rig({ failDownload: new Error("checksum") });
  await bad.u.check(); bad.u.tick();
  assert.deepEqual(bad.u.status(), { result: "failed", pending: null });
  assert.deepEqual(sets(bad.log), []);
  const broken = rig({ failSet: true });
  await broken.u.check(); broken.u.tick();
  await new Promise(r => setTimeout(r, 5));
  assert.deepEqual(broken.u.status(), { result: "failed", pending: null });
});

test("capgoAdapter: the plugin's calls — the zip's sha256 as the checksum, the build time rides in the bundle's version, the built-in files have none", async () => {
  const calls = [], raw = {
    download: async o => { calls.push(["download", o]); return { id: "b1" }; },
    set: async o => { calls.push(["set", o]); },
    current: async () => ({ bundle: { id: "b1", version: "1000-aaaa1111" } })
  };
  const a = capgoAdapter(raw), m = manifest();
  assert.equal(await a.download(m), "b1");
  assert.deepEqual(calls[0], ["download", { url: FIELDS.url, version: "1000-aaaa1111", checksum: FIELDS.sha256 }]);
  await a.set("b1");
  assert.deepEqual(calls[1], ["set", { id: "b1" }]);
  assert.deepEqual(await a.current(), { built: 1000, version: "aaaa1111" });
  for (const bundle of [{ id: "builtin", version: "builtin" }, undefined, { version: "" }]) assert.equal(await capgoAdapter({ current: async () => ({ bundle }) }).current(), null);
});
