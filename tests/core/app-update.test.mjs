// SPEC-061 AC 4 / 6 / 10 / 11: the app's update rules without a device — the manifest (parse, signed text, ECDSA P-256 verification), what a verified manifest asks (hold, minNative, current, older, rollback),
// and the checker (interval, download, the safe moment, hold and rollback) with a fake plugin. Manifests are signed by the real scripts/app-bundle.js signing rule with a throwaway key made in memory.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { manifestVerdict, parseManifest, signedText, verifyManifest } from "../../src/client/app-manifest.js";
import { appUpdateNow, appUpdateTick, capgoAdapter, createUpdater, initAppUpdate, safeMoment, startAppUpdate } from "../../src/client/app-update.js";
import { mode, setModeValue, ui } from "../../src/client/state.js";
import { CFG as SHIPPED } from "../../src/core/config.js";

const { newKeyPair } = createRequire(import.meta.url)("../../scripts/app-key.js");
const pair = newKeyPair();
const sign = (fields, key = pair.privateKey) => crypto.sign("sha256", Buffer.from(signedText(fields)), { key: crypto.createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" }), dsaEncoding: "ieee-p1363" }).toString("base64");
const FIELDS = { version: "aaaa1111", srcHash: "bbbb2222", compat: 1, minNative: 10001, built: 1000, url: "https://example.test/app/app-bundle-aaaa1111.zip", sha256: "ab".repeat(32) };
/** a signed manifest: `extra` fields are signed with the rest; `key` signs */
const manifest = (extra = {}, key) => { const f = { ...FIELDS, ...extra }; return { ...f, sig: sign(f, key) }; };
const CFG = { MANIFEST_URL: "https://example.test/app/app-update.json", CHECK_EVERY: 3600, PLAY_HIGH_PRIORITY: 4, PUBLIC_KEY: pair.publicKey };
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
    ["http url of another host", { ...good, url: "http://example.test:80/a.zip" }], ["url with a space", { ...good, url: "https://example.test/a b.zip" }], ["sha256 in capitals", { ...good, sha256: "AB".repeat(32) }], ["minNative as text", { ...good, minNative: "10001" }],
    ["negative built", { ...good, built: -1 }], ["a path as the version", { ...good, version: "../x" }], ["hold as text", { ...good, hold: "yes" }], ["missing compat", { ...good, compat: undefined }]]) {
    assert.equal(bad(o), null, what);
  }
  for (const host of ["localhost", "127.0.0.1", "10.0.2.2"]) assert.ok(parseManifest(JSON.stringify(manifest({ url: `http://${host}:8099/app/a.zip` }))), `the emulator smoke's server at ${host}`);
  assert.equal(parseManifest(JSON.stringify(manifest({ url: "http://localhost.evil.test:80/a.zip" }))), null, "only the loopback itself");
  for (const text of ["", "null", "[]", "7", "{", "x".repeat(5000), undefined]) assert.equal(parseManifest(text), null, `not a manifest: ${String(text).slice(0, 10)}`);
});

test("signature: good verifies; a changed field, another key, no signature, an empty or broken public key and a page with no WebCrypto all fail closed", async () => {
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
  Object.defineProperty(globalThis, "crypto", { value: { subtle: { importKey: () => Promise.reject(new Error("no WebCrypto here")) } }, configurable: true });
  try { assert.equal(await verifyManifest(m, pair.publicKey), false, "a page with no WebCrypto"); } finally { Object.defineProperty(globalThis, "crypto", real); }
  assert.equal(await verifyManifest(m, pair.publicKey), true, "and it works again");
});

test("the signature is r||s (IEEE P1363), the form WebCrypto verifies: the same signature in DER (Node's default) is refused, and so is a signature over another message", async () => {
  const f = { ...FIELDS }, data = Buffer.from(signedText(f)), key = crypto.createPrivateKey({ key: Buffer.from(pair.privateKey, "base64"), format: "der", type: "pkcs8" });
  const der = crypto.sign("sha256", data, key).toString("base64"), p1363 = sign(f);
  assert.equal(Buffer.from(p1363, "base64").length, 64);
  assert.equal(await verifyManifest({ ...f, sig: p1363 }, pair.publicKey), true, "a Node signature verifies in WebCrypto");
  assert.equal(await verifyManifest({ ...f, sig: der }, pair.publicKey), false);
  assert.equal(await verifyManifest({ ...f, sig: sign({ ...f, built: 1 }) }, pair.publicKey), false);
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
// log = the calls that decide what the app runs (get, download, set, flush); more = the plugin's other calls (ready, drop, Play), kept apart so those assertions stay short
const unavailable = { available: false, priority: 0, flexible: false, immediate: false, downloaded: false };
const fakeAdapter = (log, more, { running, failDownload, failSet, bad, rolledBack, store }) => {
  const adapter = {
    current: async () => running,
    download: async (m, onPercent) => { log.push(`download ${m.version}`); onPercent(40); if (failDownload) throw failDownload; return `id-${m.version}`; },
    set: async id => { log.push(`set ${id}`); if (failSet) throw new Error("no"); },
    drop: async id => { more.push(`drop ${id}`); },
    ready: async () => { more.push("ready"); },
    bad: async () => bad,
    rolledBack: async () => rolledBack,
    store: {
      info: async () => ({ ...unavailable, ...store }),
      flexible: async () => { more.push("flexible"); }, immediate: async () => { more.push("immediate"); }, complete: async () => { log.push("complete"); },
      onDownloaded: async cb => { more.push("listen"); adapter.store.downloaded = cb; }
    }
  };
  return adapter;
};
const RIG = { cfg: CFG, shipped: false, drawn: () => true, running: null, failDownload: null, failSet: false, bad: [], rolledBack: null, store: {} };
const rig = (options = {}) => {
  const { answer = JSON.stringify(manifest()), cfg, shipped, drawn, lines = [], ...plugin } = { ...RIG, ...options };
  const log = [], more = [], clock = { t: 0 }, texts = [answer];
  const adapter = fakeAdapter(log, more, plugin);
  const get = async url => { log.push(`get ${url}`); const t = texts[Math.min(log.filter(l => l.startsWith("get")).length - 1, texts.length - 1)]; if (t instanceof Error) throw t; return t; };
  const u = createUpdater({ adapter, versionCode: async () => 10001, get, flush: () => log.push("flush"), log: t => lines.push(t), drawn, now: () => clock.t, cfg: shipped ? undefined : cfg });
  return { u, log, more, clock, texts, adapter, lines };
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

test("the shipped key is a P-256 SPKI public key, and the shipped config refuses a manifest signed by a key of its own making", async () => {
  const key = SHIPPED.APP_UPDATE.PUBLIC_KEY;
  const spki = crypto.createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
  assert.equal(spki.asymmetricKeyType, "ec");
  assert.equal(spki.asymmetricKeyDetails.namedCurve, "prime256v1");
  assert.ok(await globalThis.crypto.subtle.importKey("spki", Buffer.from(key, "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), "the page can import it");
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

test("a version that was rolled back is never tried again: the verdict is bad, nothing is downloaded, even for a signed rollback", async () => {
  assert.equal(manifestVerdict(manifest(), { ...APP, bad: ["aaaa1111"] }), "bad");
  assert.equal(manifestVerdict(manifest({ rollback: true }), { ...APP, bad: ["aaaa1111"] }), "bad");
  assert.equal(manifestVerdict(manifest(), { ...APP, bad: ["other"] }), "switch");
  const { u, log } = rig({ bad: ["aaaa1111"] });
  await u.check(); u.tick();
  assert.equal(u.status().result, "bad");
  assert.ok(!log.some(l => /^(download|set)/.test(l)));
});

test("notifyAppReady: sent once, when the home screen has been drawn — not before, and whether or not any check works", async () => {
  let up = false;
  const { u, more } = rig({ drawn: () => up, answer: new Error("offline") });
  u.tick(); u.tick();
  assert.deepEqual(more.filter(m => m === "ready"), [], "the loading screen is still up");
  await u.check();
  up = true; u.tick(); u.tick(); u.tick();
  assert.deepEqual(more.filter(m => m === "ready"), ["ready"], "once");
});

test("a rollback is written to the error log once, with the bundle's version and numbers only; a signature that is refused is logged once too", async () => {
  const one = rig({ rolledBack: "1000-aaaa1111" });
  await one.u.start(); await one.u.start();
  assert.deepEqual(one.lines.filter(l => /rolled back/.test(l)), ["app update: bundle 1000-aaaa1111 did not start and was rolled back"]);
  assert.ok(!one.lines.join().match(/https?:|key|name/i), "no address, key or name in it");
  const none = rig({ rolledBack: null });
  await none.u.start();
  assert.deepEqual(none.lines, []);
  const refused = rig({ answer: JSON.stringify(manifest({}, newKeyPair().privateKey)) });
  await refused.u.check();
  assert.deepEqual(refused.lines, ["app update: a manifest signature was refused (or this page has no WebCrypto)"]);
});

test("hold drops the bundle that waits (the plugin's own copy goes too), and nothing switches", async () => {
  const { u, more, texts, clock } = rig();
  await u.check();
  texts.push(JSON.stringify(manifest({ hold: true })));
  clock.t = 3600 * 1000; await u.check();
  assert.deepEqual(more.filter(m => m.startsWith("drop")), ["drop id-aaaa1111"]);
  assert.equal(u.status().pending, null);
});

// ----- Update now (AC 7) -----
const view = () => ({ phase: "idle", percent: 0 });

test("Update now: the signature is checked first, then the bundle comes down with its progress, the saves are flushed, then the switch", async () => {
  const { u, log } = rig(), v = view();
  await u.updateNow(v);
  assert.deepEqual(log.slice(1), ["download aaaa1111", "flush", "set id-aaaa1111"]);
  assert.equal(v.percent, 40, "the progress the plugin reported");
  assert.equal(v.phase, "working", "the page reloads: nothing more to show");
  const refused = rig({ answer: JSON.stringify(manifest({}, newKeyPair().privateKey)) }), w = view();
  await refused.u.updateNow(w);
  assert.equal(w.phase, "failed");
  assert.ok(!refused.log.some(l => /^(download|set)/.test(l)), "an unsigned bundle is never downloaded");
});

test("Update now: a bundle this app cannot run opens Google Play's immediate update; no internet, a refused download or a held app is failed; a second tap while it works does nothing", async () => {
  const needs = rig({ answer: JSON.stringify(manifest({ minNative: 10002 })) }), v = view();
  await needs.u.updateNow(v);
  assert.deepEqual(needs.more, ["immediate"]);
  assert.equal(v.phase, "store");
  assert.ok(!needs.log.some(l => /^(download|set)/.test(l)));
  const offline = rig({ answer: new Error("offline") }), o = view();
  await offline.u.updateNow(o);
  assert.equal(o.phase, "failed");
  const bad = rig({ failDownload: new Error("checksum") }), b = view();
  await bad.u.updateNow(b);
  assert.deepEqual([b.phase, bad.log.filter(l => l.startsWith("set"))], ["failed", []]);
  const held = rig({ answer: JSON.stringify(manifest({ hold: true })) }), h = view();
  await held.u.updateNow(h);
  assert.equal(h.phase, "failed");
  const busy = rig(), w = { phase: "working", percent: 10 };
  await busy.u.updateNow(w);
  assert.deepEqual(busy.log, [], "already working");
});

test("Update now after a failure can be tried again", async () => {
  const { u, texts, log } = rig({ answer: new Error("offline") }), v = view();
  await u.updateNow(v);
  assert.equal(v.phase, "failed");
  texts.push(JSON.stringify(manifest()));
  await u.updateNow(v);
  assert.ok(log.some(l => l.startsWith("set")));
});

// ----- Play in-app updates (AC 9) -----
const PLAY = { available: true, flexible: true, immediate: true, priority: 0 };
// the game files are the newest (no bundle waits), so only Play has something to say
const playRig = o => rig({ running: { version: "aaaa1111", built: 1000 }, ...o });

test("Play: a newer app in Play is a flexible update, asked once, when the bundle is fine and the kid is at the home screen or the map", async () => {
  const { u, more } = playRig({ store: PLAY });
  await u.check();
  setModeValue("play"); u.tick();
  assert.ok(!more.includes("flexible"), "never in a level");
  setModeValue("home"); u.tick(); u.tick();
  assert.deepEqual(more.filter(m => m === "flexible" || m === "immediate"), ["flexible"], "once");
  const early = playRig({ store: PLAY, drawn: () => false });
  await early.u.check(); early.u.tick();
  assert.ok(!early.more.includes("flexible"), "not before the home screen was drawn (the bundle is not known to be fine)");
});

test("Play: immediate when Play marks the update high priority; nothing when there is none or the update is not allowed; an online room blocks it", async () => {
  const high = playRig({ store: { ...PLAY, priority: 5 } });
  await high.u.check(); high.u.tick();
  assert.deepEqual(high.more.filter(m => m === "flexible" || m === "immediate"), ["immediate"]);
  const mid = playRig({ store: { ...PLAY, priority: 3 } });
  await mid.u.check(); mid.u.tick();
  assert.ok(mid.more.includes("flexible") && !mid.more.includes("immediate"), "below CFG.APP_UPDATE.PLAY_HIGH_PRIORITY it is flexible");
  const none = playRig({ store: { ...PLAY, available: false } });
  await none.u.check(); none.u.tick();
  assert.ok(!none.more.some(m => m === "flexible" || m === "immediate"));
  const denied = playRig({ store: { available: true, flexible: false, immediate: false, priority: 5 } });
  await denied.u.check(); denied.u.tick();
  assert.ok(!denied.more.some(m => m === "flexible" || m === "immediate"));
  const room = playRig({ store: PLAY });
  await room.u.check(); ui.onlinePlay = true; room.u.tick();
  assert.ok(!room.more.includes("flexible"), "not in an online room");
});

test("Play: a flexible update that came down is installed at the next safe moment, after the saves are flushed", async () => {
  const { u, log, adapter } = playRig({ store: PLAY });
  await u.start();
  adapter.store.downloaded();
  setModeValue("shop"); u.tick();
  assert.ok(!log.includes("complete"));
  setModeValue("map"); u.tick(); u.tick();
  assert.deepEqual(log.slice(-2), ["flush", "complete"]);
  assert.equal(log.filter(l => l === "complete").length, 1);
  const kept = playRig({ store: { ...PLAY, downloaded: true } });
  await kept.u.check(); kept.u.tick();
  assert.ok(kept.log.includes("complete"), "a download Play kept from an earlier run");
});

test("on the web nothing runs: no updater, the tick is a no-op, and Update now is a plain failure the screen says", () => {
  assert.equal(globalThis.Capacitor, undefined);
  initAppUpdate({ flush() { throw new Error("never"); }, log() { throw new Error("never"); } });
  appUpdateTick();
  startAppUpdate();
  assert.equal(appUpdateNow.phase, "failed");
  appUpdateNow.phase = "idle";
});

test("capgoAdapter: the plugin's calls — checksum, the build time in the version, progress through a listener that is removed, the failed bundles, Play", async () => {
  const calls = [], removed = [];
  let onProgress;
  const raw = {
    addListener: async (name, cb) => { calls.push(["listen", name]); onProgress = cb; return { remove: () => removed.push(name) }; },
    download: async o => { calls.push(["download", o]); onProgress({ percent: 55 }); return { id: "b1" }; },
    set: async o => { calls.push(["set", o]); },
    delete: async o => { calls.push(["delete", o]); },
    notifyAppReady: async () => { calls.push(["ready"]); },
    current: async () => ({ bundle: { id: "b1", version: "1000-aaaa1111" } }),
    list: async () => ({ bundles: [{ version: "900-bad00001", status: "error" }, { version: "1000-aaaa1111", status: "success" }, { version: "junk", status: "error" }] }),
    getFailedUpdate: async () => ({ bundle: { version: "900-bad00001" } }),
    getAppUpdateInfo: async () => ({ updateAvailability: 2, updatePriority: 5, flexibleUpdateAllowed: true, immediateUpdateAllowed: false, installStatus: 11 }),
    startFlexibleUpdate: async () => { calls.push(["flexible"]); }, performImmediateUpdate: async () => { calls.push(["immediate"]); }, completeFlexibleUpdate: async () => { calls.push(["complete"]); }
  };
  const a = capgoAdapter(raw), m = manifest(), seen = [];
  assert.equal(await a.download(m, p => seen.push(p)), "b1");
  assert.deepEqual(calls.find(c => c[0] === "download"), ["download", { url: FIELDS.url, version: "1000-aaaa1111", checksum: FIELDS.sha256 }]);
  assert.deepEqual([seen, removed], [[55], ["download"]], "the listener is taken off");
  await a.set("b1"); await a.drop("b1"); await a.ready();
  assert.deepEqual(calls.filter(c => ["set", "delete", "ready"].includes(c[0])), [["set", { id: "b1" }], ["delete", { id: "b1" }], ["ready"]]);
  assert.deepEqual(await a.current(), { built: 1000, version: "aaaa1111" });
  assert.deepEqual(await a.bad(), ["bad00001"], "only the rolled-back bundles of our own naming");
  assert.equal(await a.rolledBack(), "900-bad00001");
  assert.deepEqual(await a.store.info(), { available: true, priority: 5, flexible: true, immediate: false, downloaded: true });
  await a.store.flexible(); await a.store.immediate(); await a.store.complete();
  assert.deepEqual(calls.slice(-3), [["flexible"], ["immediate"], ["complete"]]);
  for (const bundle of [{ id: "builtin", version: "builtin" }, undefined, { version: "" }]) assert.equal(await capgoAdapter({ current: async () => ({ bundle }) }).current(), null);
});
