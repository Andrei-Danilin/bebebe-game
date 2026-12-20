// SPEC-061 AC 2 / 6 / 10 / 11: the manifest of the app's game bundle — the signed text, the parser, the ECDSA P-256 verification and what a verified manifest asks of the app (hold, minNative, current, older, bad, replayed).
// Manifests are signed by the real signer (scripts/app-bundle.js) with a throwaway key made in memory.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { bundleTag, manifestVerdict, parseManifest, parseTag, signedText, verifyManifest } from "../../src/client/app-manifest.js";
import { BASE, FIELDS, manifest, newKeyPair, pair, sign } from "./app-fixtures.mjs";

const APP = { versionCode: 10001, running: null };

test("the signed text is the manifest without sig, keys sorted, no spaces: the key order of the file does not matter", () => {
  const m = manifest({ hold: true });
  assert.equal(signedText(m), `{"built":1000,"compat":1,"hold":true,"issued":5000,"minNative":10001,"sha256":"${FIELDS.sha256}","srcHash":"bbbb2222","url":"${FIELDS.url}","version":"aaaa1111"}`);
  assert.equal(signedText({ version: "x", sig: "s", built: 1 }), signedText({ built: 1, version: "x" }));
});

test("parseManifest takes the format and nothing else: every field is typed, the flags are booleans, the url is under the bundle base, extra fields pass", () => {
  const good = manifest({ rollback: true, note: "kept" });
  assert.deepEqual(parseManifest(JSON.stringify(good), BASE), good);
  const bad = o => parseManifest(JSON.stringify(o), BASE);
  for (const [what, o] of [["no sig", { ...good, sig: undefined }], ["sig of the wrong length", { ...good, sig: "AAAA" }], ["no issued", { ...good, issued: undefined }], ["issued as text", { ...good, issued: "5000" }],
    ["another host", { ...good, url: "https://evil.test/app/app-bundle-aaaa1111.zip" }], ["a look-alike host", { ...good, url: "https://example.test.evil.test/app/a.zip" }], ["plain http", { ...good, url: "http://example.test/app/a.zip" }],
    ["url with a space", { ...good, url: `${BASE}a b.zip` }], ["sha256 in capitals", { ...good, sha256: "AB".repeat(32) }], ["minNative as text", { ...good, minNative: "10001" }],
    ["negative built", { ...good, built: -1 }], ["a path as the version", { ...good, version: "../x" }], ["hold as text", { ...good, hold: "yes" }], ["missing compat", { ...good, compat: undefined }]]) {
    assert.equal(bad(o), null, what);
  }
  for (const text of ["", "null", "[]", "7", "{", "x".repeat(5000), undefined]) assert.equal(parseManifest(text, BASE), null, `not a manifest: ${String(text).slice(0, 10)}`);
});

test("signature: good verifies; a changed field, another key, no signature, an empty or broken public key and a page with no WebCrypto all fail closed", async () => {
  const m = manifest();
  assert.equal(await verifyManifest(m, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...m, version: "cccc3333" }, pair.publicKey), false, "a changed field");
  assert.equal(await verifyManifest({ ...m, issued: 9999 }, pair.publicKey), false, "a changed issued");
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
  const der = crypto.sign("sha256", data, key).toString("base64"), p1363 = sign(signedText(f), pair.privateKey);
  assert.equal(Buffer.from(p1363, "base64").length, 64);
  assert.equal(await verifyManifest({ ...f, sig: p1363 }, pair.publicKey), true, "a Node signature verifies in WebCrypto");
  assert.equal(await verifyManifest({ ...f, sig: der }, pair.publicKey), false);
  assert.equal(await verifyManifest({ ...f, sig: sign(signedText({ ...f, built: 1 }), pair.privateKey) }, pair.publicKey), false);
});

test("the signed flags: hold and rollback are covered by the signature (taking one off, or adding one, breaks it)", async () => {
  const held = manifest({ hold: true }), { hold, ...stripped } = held;
  assert.equal(hold, true);
  assert.equal(await verifyManifest(held, pair.publicKey), true);
  assert.equal(await verifyManifest(stripped, pair.publicKey), false, "a hold that a middleman removed");
  assert.equal(await verifyManifest({ ...manifest(), rollback: true }, pair.publicKey), false, "a rollback that a middleman added");
});

test("manifestVerdict: minNative above the app → needsNative; the running version → current; hold keeps what runs", () => {
  assert.equal(manifestVerdict(manifest(), APP), "switch");
  assert.equal(manifestVerdict(manifest({ minNative: 10002 }), APP), "needsNative");
  for (const bad of [NaN, undefined]) assert.equal(manifestVerdict(manifest({ minNative: 1 }), { ...APP, versionCode: bad }), "needsNative", `an app version of ${bad} is no version: nothing is switched to (SPEC-107)`);
  assert.equal(manifestVerdict(manifest(), { ...APP, running: { version: "aaaa1111", built: 1000 } }), "current");
  assert.equal(manifestVerdict(manifest({ hold: true }), APP), "hold");
  assert.equal(manifestVerdict(manifest({ hold: true, rollback: true }), { ...APP, running: { version: "old", built: 5000 } }), "hold", "hold wins");
  assert.equal(manifestVerdict(manifest({ hold: false }), APP), "switch", "hold:false holds nothing");
});

test("an older build is a rollback only when the manifest says so (signed): otherwise it is refused — for a bundle and for the built-in files alike", () => {
  const running = { version: "newer", built: 2000 };
  assert.equal(manifestVerdict(manifest({ built: 1000 }), { ...APP, running }), "older");
  assert.equal(manifestVerdict(manifest({ built: 1000, rollback: true }), { ...APP, running }), "switch");
  assert.equal(manifestVerdict(manifest({ built: 3000 }), { ...APP, running }), "switch", "a newer build");
});

test("a version that was rolled back is never tried again, even as a signed rollback", () => {
  assert.equal(manifestVerdict(manifest(), { ...APP, bad: ["aaaa1111"] }), "bad");
  assert.equal(manifestVerdict(manifest({ rollback: true }), { ...APP, bad: ["aaaa1111"] }), "bad");
  assert.equal(manifestVerdict(manifest(), { ...APP, bad: ["other"] }), "switch");
});

test("anti-replay: a manifest issued before one the app accepted is refused — a hold and a rollback included; a newer issued naming an older bundle is the way back", () => {
  const seen = { ...APP, issued: 6000 };
  assert.equal(manifestVerdict(manifest({ issued: 5999 }), seen), "replayed");
  assert.equal(manifestVerdict(manifest({ issued: 5999, hold: true }), seen), "replayed", "an old hold cannot stop the app again");
  assert.equal(manifestVerdict(manifest({ issued: 5999, rollback: true, built: 1 }), { ...seen, running: { version: "x", built: 9 } }), "replayed", "nor an old rollback");
  assert.equal(manifestVerdict(manifest({ issued: 6000 }), seen), "switch", "the same issued is the same manifest");
  assert.equal(manifestVerdict(manifest({ issued: 6001, rollback: true, built: 1 }), { ...seen, running: { version: "x", built: 9 } }), "switch", "a rollback is a newer issued");
});

test("the tag the plugin keeps for a bundle and the page keeps for the built-in files: <built>-<version>", () => {
  assert.equal(bundleTag({ built: 1000, version: "aaaa1111" }), "1000-aaaa1111");
  assert.deepEqual(parseTag("1000-aaaa1111"), { built: 1000, version: "aaaa1111" });
  for (const bad of ["builtin", "", undefined, null, "-x", "12"]) assert.equal(parseTag(bad), null, String(bad));
});
