// SPEC-061 AC 1 / 2 / 3 / 10: scripts/app-bundle.js makes the signed game bundle of the Android app from a built site, in two steps (build: no key; sign: the key). One real site build and a few real bundles per run,
// signed with a throwaway key made in memory (never written, never printed: the checks below are booleans, so a failure never holds a key).
import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { COMPAT } from "../../src/core/compat.js";
import { CFG } from "../../src/core/config.js";
import { parseManifest, verifyManifest } from "../../src/client/app-manifest.js";
import { BASE, newKeyPair, pair } from "./app-fixtures.mjs";

const require = createRequire(import.meta.url);
const { MANIFEST_NAME, SITE_ONLY, buildBundle, makeBundle, signBundle, zipName } = require("../../scripts/app-bundle.js");
const { APP_FILES } = require("../../scripts/app-web.js");
const { buildSite } = require("../../scripts/site.js");
const { read: nativeRead } = require("../../scripts/native-version.js");
const { readZip } = require("../../scripts/zip-read.js");

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "app-bundle-test-"));
const VERSION = "0123456789abcdef0123456789abcdef01234567", BUILT = 1780000000;
const parse = text => parseManifest(text, CFG.APP_UPDATE.BUNDLE_BASE);
let site, signed, again;

before(async () => {
  site = path.join(tmp, "site");
  buildSite({ out: site, stamp: VERSION });
  fs.mkdirSync(path.join(site, "app"));   // an earlier bundle on the site (the train builds into _site/app): never part of the next one
  fs.writeFileSync(path.join(site, "app", "app-bundle-earlier.zip"), "earlier");
  signed = await makeBundle({ siteDir: site, out: path.join(tmp, "a"), version: VERSION, built: BUILT, key: pair.privateKey, release: true });
  again = await makeBundle({ siteDir: site, out: path.join(tmp, "b"), version: VERSION, built: BUILT, key: pair.privateKey, issued: signed.manifest.issued });
});
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

test("AC 1: the manifest names this build, its zip's sha256 and url, the compat version, what the app needs and when it was signed; the app's own parser takes it", () => {
  const m = signed.manifest, zip = fs.readFileSync(signed.zip);
  assert.deepEqual(parse(fs.readFileSync(signed.manifestFile, "utf8")), m);
  assert.equal(m.version, VERSION);
  assert.equal(m.built, BUILT);
  assert.equal(m.compat, COMPAT.version);
  assert.equal(m.minNative, nativeRead().bundleNeeds);
  assert.ok(Math.abs(m.issued - Date.now() / 1000) < 600, "signed now");
  assert.equal(m.srcHash, /<meta name="src-hash" content="([^"]+)"/.exec(fs.readFileSync(path.join(site, "index.html"), "utf8"))[1]);
  assert.equal(m.sha256, crypto.createHash("sha256").update(zip).digest("hex"));
  assert.equal(m.url, `${CFG.APP_UPDATE.BUNDLE_BASE}${zipName(VERSION)}`, "the zip is named by the sha, next to the manifest");
  assert.equal(path.basename(signed.zip), path.basename(m.url));
  assert.deepEqual(Object.keys(m).sort(), ["built", "compat", "issued", "minNative", "sha256", "sig", "srcHash", "url", "version"]);
  assert.equal(MANIFEST_NAME, path.posix.basename(CFG.APP_UPDATE.MANIFEST_URL), "the site's /app/ and the app agree on the manifest's name (one source: CFG.APP_UPDATE.MANIFEST_URL)");
});

test("AC 1: the zip holds the app's files and nothing the app does not use, and the page carries the identity of the build; the same input makes the same zip", () => {
  const files = readZip(fs.readFileSync(signed.zip)), names = Object.keys(files);
  assert.ok(names.includes("index.html") && names.includes("src/client/main.js"));
  assert.ok(names.includes("manifest.webmanifest") && names.some(n => n.startsWith("icons/")), "the page links the manifest and the icons (and a 404 is a console error): the app keeps them");
  for (const gone of SITE_ONLY) assert.ok(!names.includes(gone) && !names.some(n => n.startsWith(gone + "/")), `${gone} is not in the bundle`);
  assert.ok(!names.some(n => /^(v1-2d|tests|online|scripts|android|docs|specs|art)\//.test(n)), "no repo folder");
  assert.deepEqual([...new Set(names.map(n => n.split("/")[0]))].sort(), [...APP_FILES].sort(), "the same files the built-in app has (scripts/app-web.js)");
  const html = files["index.html"].toString();
  assert.ok(!/localhost:|127\.0\.0\.1/.test(html.match(/http-equiv="Content-Security-Policy"[^>]*>/)[0]), "the CSP is the app's: no dev server");
  assert.match(html, new RegExp(`<meta name="app-build" content="${BUILT}-${VERSION}">`), "the stamp: the bundle knows which build it is");
  assert.deepEqual(fs.readFileSync(signed.zip), fs.readFileSync(again.zip), "fixed times and sorted names: reproducible");
  assert.deepEqual(names, [...names].sort());
});

test("the zip reader reads what the bundle writer wrote: every file back, byte for byte, a damaged entry or a non-zip refused", () => {
  const bytes = fs.readFileSync(signed.zip), files = readZip(bytes);
  assert.ok(Object.keys(files).length > 50, "the whole site, not a prefix");
  for (const [name, data] of Object.entries(files)) if (name !== "index.html") assert.ok(data.equals(fs.readFileSync(path.join(site, name))), `${name} comes back as it went in`);
  const damaged = Buffer.from(bytes);
  damaged[damaged.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 16] ^= 0xff;   // a byte of the first entry's crc in the central directory
  assert.throws(() => readZip(damaged), /crc of /);
  assert.throws(() => readZip(Buffer.from("not a zip")), /not a zip/);
});

test("a rollback bundles what the old tag's site really holds, not today's list: a file it lacks is not demanded, one it has is kept", async () => {
  const old = path.join(tmp, "old-site");
  fs.cpSync(site, old, { recursive: true });
  fs.rmSync(path.join(old, "vendor"), { recursive: true });   // an older site without a folder today's has
  fs.mkdirSync(path.join(old, "legacy"));
  fs.writeFileSync(path.join(old, "legacy", "x.txt"), "old");
  const { zip } = await buildBundle({ siteDir: old, out: path.join(tmp, "old"), version: "oldsha1", built: BUILT - 100, rollback: true, suffix: "-r77" });
  const names = Object.keys(readZip(fs.readFileSync(zip)));
  assert.ok(names.includes("legacy/x.txt") && !names.some(n => n.startsWith("vendor/")));
  assert.equal(path.basename(zip), zipName("oldsha1", "-r77"));
  assert.notEqual(zipName("oldsha1", "-r77"), zipName("oldsha1"), "its own name: a cached immutable zip of the same commit never mismatches");
});

test("AC 2: the manifest is signed by the key and the app verifies it; a changed field, another key or a removed flag does not", async () => {
  const m = signed.manifest;
  assert.equal(await verifyManifest(m, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...m, minNative: 1 }, pair.publicKey), false, "a changed field");
  assert.equal(await verifyManifest({ ...m, sha256: "0".repeat(64) }, pair.publicKey), false, "a changed zip hash");
  assert.equal(await verifyManifest({ ...m, issued: m.issued + 1 }, pair.publicKey), false, "a changed signing time");
  assert.equal(await verifyManifest(m, newKeyPair().publicKey), false, "another public key");
  assert.equal(await verifyManifest({ ...m, hold: true }, pair.publicKey), false, "a flag added after signing");
});

test("AC 2: the two steps — build makes the zip and the fields, no signature; sign takes the zip it names and nothing else, and refuses a url outside the bundle base", async () => {
  const built = await buildBundle({ siteDir: site, out: path.join(tmp, "two"), version: VERSION, built: BUILT });
  const fields = JSON.parse(fs.readFileSync(path.join(tmp, "two", "app-fields.json"), "utf8"));
  assert.ok(!("sig" in fields) && !("issued" in fields), "nothing signed, nothing dated yet: the signing step does both");
  assert.equal(fields.sha256, crypto.createHash("sha256").update(fs.readFileSync(built.zip)).digest("hex"));
  const out = await signBundle({ dir: path.join(tmp, "two"), out: path.join(tmp, "two-signed"), key: pair.privateKey, release: true, issued: 4242 });
  assert.equal(out.manifest.issued, 4242);
  assert.equal(await verifyManifest(out.manifest, pair.publicKey), true);
  fs.appendFileSync(built.zip, "x");   // the zip is changed after the fields were written: what is published is not what the build made
  await assert.rejects(signBundle({ dir: path.join(tmp, "two"), out: path.join(tmp, "two-x"), key: pair.privateKey }), /not the one app-fields\.json names/);
  fs.writeFileSync(path.join(tmp, "two", "app-fields.json"), JSON.stringify({ ...fields, url: "https://evil.test/app/" + path.basename(built.zip) }));
  await assert.rejects(signBundle({ dir: path.join(tmp, "two"), out: path.join(tmp, "two-y"), key: pair.privateKey }), /not a manifest the app accepts/);
});

test("AC 2: without a key the manifest is unsigned (the app refuses it); a master or tag deploy (--release) without a key stops; a bad key or another curve stops without showing it", async () => {
  const bare = await makeBundle({ siteDir: site, out: path.join(tmp, "c"), version: VERSION, built: BUILT });
  assert.equal(bare.manifest.sig, "");
  assert.equal(parse(JSON.stringify(bare.manifest)), null, "the app's parser refuses an unsigned manifest");
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "d"), version: VERSION, built: BUILT, release: true }), /APP_BUNDLE_SIGNING_KEY is not set/);
  const other = crypto.generateKeyPairSync("ec", { namedCurve: "P-384" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "e2"), version: VERSION, built: BUILT, key: other }), e => /not an ECDSA P-256 PKCS8 key/.test(e.message) && !e.message.includes(other), "another curve would sign what the app cannot verify");
  const bad = "not-a-key-" + "x".repeat(20);
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "e"), version: VERSION, built: BUILT, key: bad }), e => /not an ECDSA P-256 PKCS8 key/.test(e.message) && !e.message.includes(bad));
});

test("AC 2: nothing that looks like a private key is in the zip's files, the zip, or the manifest", () => {
  const zip = fs.readFileSync(signed.zip), parts = [zip, fs.readFileSync(signed.manifestFile), ...Object.values(readZip(zip))];
  const marks = [Buffer.from("PRIVATE KEY"), Buffer.from(pair.privateKey), Buffer.from("MIGHAgEAMBMGByqGSM49AgEG"), Buffer.from("308187020100301306072a8648ce3d020106082a8648ce3d030107046d306b0201010420", "hex")];   // PEM text, this run's key, the P-256 PKCS8 head in base64 and as DER
  assert.ok(marks.every(mark => parts.every(p => !p.includes(mark))), "no private-key text or bytes");
  const sources = ["scripts/app-bundle.js", "scripts/app-key.js", "src/client/app-update.js", "src/client/app-manifest.js", "src/core/deploy.js"].map(f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8"));
  assert.ok(sources.every(s => !/MIGHAgEAMBMGByqGSM49AgEG|BEGIN [A-Z ]*PRIVATE KEY/.test(s)), "no key in the code that handles keys");
});

test("the bundle needs a version name and a url base the manifest accepts (a path or a space in it is refused before anything is written)", async () => {
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "f"), version: "../evil", built: BUILT, key: pair.privateKey }), /does not pass the app's own check/);
  await assert.rejects(makeBundle({ siteDir: site, out: path.join(tmp, "g"), version: VERSION, built: NaN, key: pair.privateKey }), /does not pass the app's own check/);
  assert.ok(!fs.existsSync(path.join(tmp, "f")) && !fs.existsSync(path.join(tmp, "g")));
  assert.ok(BASE.startsWith("https://"));
});

test("AC 10: hold and rollback are signed flags; a rollback takes the older tree's own minNative", async () => {
  const held = await makeBundle({ siteDir: site, out: path.join(tmp, "h"), version: VERSION, built: BUILT, key: pair.privateKey, hold: true });
  assert.equal(held.manifest.hold, true);
  assert.equal(await verifyManifest(held.manifest, pair.publicKey), true);
  assert.equal(held.manifest.sha256, signed.manifest.sha256, "a hold names the same bundle");
  const older = path.join(tmp, "older-native.json");
  fs.writeFileSync(older, JSON.stringify({ bundleNeeds: 10000, nativeFingerprint: "x" }));
  const back = await makeBundle({ siteDir: site, out: path.join(tmp, "r"), version: "oldsha1", built: BUILT - 1000, key: pair.privateKey, rollback: true, nativeFile: older, suffix: "-r1" });
  assert.equal(back.manifest.rollback, true);
  assert.equal(back.manifest.minNative, 10000);
  assert.equal(back.manifest.version, "oldsha1");
  assert.match(back.manifest.url, /app-bundle-oldsha1-r1\.zip$/);
  assert.equal(await verifyManifest(back.manifest, pair.publicKey), true);
  assert.equal(await verifyManifest({ ...back.manifest, rollback: undefined }, pair.publicKey), false);
  assert.equal(signed.manifest.hold, undefined);
  assert.equal(signed.manifest.rollback, undefined);
});
