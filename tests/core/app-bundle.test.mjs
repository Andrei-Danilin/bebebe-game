// SPEC-061 AC 1 / 2 / 3: scripts/app-bundle.js makes the signed game bundle of the Android app from a built site. One real site build and one real bundle per run, signed with a throwaway key made
// in memory (never written, never printed: the checks below are booleans, so a failure never holds a key).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { createRequire } from "node:module";
import { COMPAT } from "../../src/core/compat.js";
import { parseManifest, verifyManifest } from "../../src/client/app-manifest.js";

const require = createRequire(import.meta.url);
const { makeBundle } = require("../../scripts/app-bundle.js");
const { newKeyPair } = require("../../scripts/app-key.js");
const { buildSite } = require("../../scripts/site.js");
const { read: nativeRead } = require("../../scripts/native-version.js");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-bundle-test-"));
const pair = newKeyPair();
const VERSION = "0123456789abcdef0123456789abcdef01234567", BUILT = 1780000000;
let site, signed, again;

/** the entries of a zip { name → bytes }, read from the central directory and checked against each entry's crc */
function readZip(buf) {
  const end = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06])), count = buf.readUInt16LE(end + 10), out = {};
  let p = buf.readUInt32LE(end + 16);
  for (let i = 0; i < count; i++) {
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), nameLen = buf.readUInt16LE(p + 28), local = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + nameLen), start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28), raw = buf.subarray(start, start + csize);
    out[name] = method === 8 ? zlib.inflateRawSync(raw) : raw;
    assert.equal(zlib.crc32(out[name]), crc, `crc of ${name}`);
    p += 46 + nameLen;
  }
  return out;
}

before(async () => {
  site = path.join(tmp, "site");
  buildSite({ out: site, stamp: VERSION });
  fs.mkdirSync(path.join(site, "app"));   // an earlier bundle on the site (SPEC-061 step 3: the train builds into _site/app): never part of the next one
  fs.writeFileSync(path.join(site, "app", "app-bundle-earlier.zip"), "earlier");
  signed = await makeBundle({ siteDir: site, out: path.join(tmp, "a"), version: VERSION, built: BUILT, key: pair.privateKey, release: true });
  again = await makeBundle({ siteDir: site, out: path.join(tmp, "b"), version: VERSION, built: BUILT, key: pair.privateKey });
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test("AC 1: the manifest names this build, its zip's sha256 and url, the compat version and what the app needs; the app's own parser takes it", async () => {
  const m = signed.manifest, zip = fs.readFileSync(signed.zip);
  assert.deepEqual(parseManifest(fs.readFileSync(signed.manifestFile, "utf8")), m);
  assert.equal(m.version, VERSION);
  assert.equal(m.built, BUILT);
  assert.equal(m.compat, COMPAT.version);
  assert.equal(m.minNative, nativeRead().bundleNeeds);
  assert.equal(m.srcHash, /<meta name="src-hash" content="([^"]+)"/.exec(fs.readFileSync(path.join(site, "index.html"), "utf8"))[1]);
  assert.equal(m.sha256, crypto.createHash("sha256").update(zip).digest("hex"));
  assert.equal(m.url, `https://atrapar.bebebegames.com/app/app-bundle-${VERSION}.zip`, "the zip is named by the sha, next to the manifest");
  assert.equal(path.basename(signed.zip), path.basename(m.url));
  assert.deepEqual(Object.keys(m).sort(), ["built", "compat", "minNative", "sha256", "sig", "srcHash", "url", "version"]);
});

test("AC 1: the zip holds the app's files and nothing the app does not use; the same input makes the same zip", () => {
  const files = readZip(fs.readFileSync(signed.zip)), names = Object.keys(files);
  assert.ok(names.includes("index.html") && names.includes("src/client/main.js") && names.includes("manifest.webmanifest"));
  for (const gone of ["sw.js", "version.txt", "_headers"]) assert.ok(!names.includes(gone), `${gone} is not in the bundle`);
  assert.ok(!names.some(n => /^(v1-2d|tests|online|scripts|android|docs|specs|art|app)\//.test(n)), "no repo folder, and no earlier bundle (/app/ of the site)");
  assert.ok(!/localhost:|127\.0\.0\.1/.test(files["index.html"].toString().match(/http-equiv="Content-Security-Policy"[^>]*>/)[0]), "the CSP is the app's: no dev server");
  assert.deepEqual(fs.readFileSync(signed.zip), fs.readFileSync(again.zip), "fixed times and sorted names: reproducible");
  assert.deepEqual(names, [...names].sort());
});

test("AC 2: the manifest is signed by the key and the app verifies it; a changed field, another key or a removed flag does not", async () => {
  const m = signed.manifest;
  assert.equal(await verifyManifest(m, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...m, minNative: 1 }, pair.publicKey), false, "a changed field");
  assert.equal(await verifyManifest({ ...m, sha256: "0".repeat(64) }, pair.publicKey), false, "a changed zip hash");
  assert.equal(await verifyManifest(m, newKeyPair().publicKey), false, "another public key");
  assert.equal(await verifyManifest({ ...m, hold: true }, pair.publicKey), false, "a flag added after signing");
});

test("AC 2: without a key the manifest is unsigned (the app refuses it); a master or tag deploy (--release) without a key stops; a bad key stops without showing it", async () => {
  const bare = await makeBundle({ siteDir: site, out: path.join(tmp, "c"), version: VERSION, built: BUILT });
  assert.equal(bare.manifest.sig, "");
  assert.equal(parseManifest(JSON.stringify(bare.manifest)), null, "the app's parser refuses an unsigned manifest");
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "d"), version: VERSION, built: BUILT, release: true }), /APP_BUNDLE_SIGNING_KEY is not set/);
  const bad = "not-a-key-" + "x".repeat(20);
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "e"), version: VERSION, built: BUILT, key: bad }), e => /not an Ed25519 PKCS8 key/.test(e.message) && !e.message.includes(bad));
});

test("AC 2: nothing that looks like a private key is in the zip's files, the zip, or the manifest", () => {
  const zip = fs.readFileSync(signed.zip), parts = [zip, fs.readFileSync(signed.manifestFile), ...Object.values(readZip(zip))];
  const marks = [Buffer.from("PRIVATE KEY"), Buffer.from(pair.privateKey), Buffer.from("MC4CAQAwBQYDK2VwBCIEI"), Buffer.from("302e020100300506032b657004220420", "hex")];   // PEM text, this run's key, PKCS8 base64 and DER heads
  assert.ok(marks.every(mark => parts.every(p => !p.includes(mark))), "no private-key text or bytes");
  const sources = ["scripts/app-bundle.js", "scripts/app-key.js", "src/client/app-update.js", "src/client/app-manifest.js", "src/core/deploy.js"].map(f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8"));
  assert.ok(sources.every(s => !/MC4CAQAwBQYDK2Vw|BEGIN [A-Z ]*PRIVATE KEY/.test(s)), "no key in the code that handles keys");
});

test("the bundle needs a version name the manifest accepts (a path or a space in it is refused before anything is written)", async () => {
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "f"), version: "../evil", built: BUILT, key: pair.privateKey }), /does not pass the app's own check/);
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "g"), version: VERSION, built: NaN, key: pair.privateKey }), /does not pass the app's own check/);
  assert.ok(!fs.existsSync(path.join(tmp, "f")) && !fs.existsSync(path.join(tmp, "g")));
});

test("AC 10: hold and rollback are signed flags; a rollback takes the older tree's own minNative; the compat version is read from the bundled tree", async () => {
  const held = await makeBundle({ siteDir: site, out: path.join(tmp, "h"), version: VERSION, built: BUILT, key: pair.privateKey, hold: true });
  assert.equal(held.manifest.hold, true);
  assert.equal(await verifyManifest(held.manifest, pair.publicKey), true);
  assert.equal(held.manifest.sha256, signed.manifest.sha256, "a hold names the same bundle");
  const older = path.join(tmp, "older-native.json");
  fs.writeFileSync(older, JSON.stringify({ bundleNeeds: 10000, nativeFingerprint: "x" }));
  const back = await makeBundle({ siteDir: site, out: path.join(tmp, "r"), version: "oldsha1", built: BUILT - 1000, key: pair.privateKey, rollback: true, nativeFile: older });
  assert.equal(back.manifest.rollback, true);
  assert.equal(back.manifest.minNative, 10000);
  assert.equal(back.manifest.version, "oldsha1");
  assert.equal(await verifyManifest(back.manifest, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...back.manifest, rollback: undefined }, pair.publicKey), false);
  assert.equal(signed.manifest.hold, undefined);
  assert.equal(signed.manifest.rollback, undefined);
});
