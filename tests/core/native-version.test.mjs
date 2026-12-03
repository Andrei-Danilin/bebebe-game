// SPEC-061 AC 3: a game bundle may call only what the installed app has. android/native-version.json holds bundleNeeds (the manifest's minNative) and the fingerprint of the plugins and native code;
// this test fails when they move apart. The fingerprint is checked on small folders made here, the committed one against the real android/ folder.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { nativeFingerprint, read } = require("../../scripts/native-version.js");
const { current } = require("../../scripts/app-version.js");

const folder = (settings, java = { "app/src/main/java/A.java": "class A {}" }) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "native-version-"));
  fs.writeFileSync(path.join(dir, "capacitor.settings.gradle"), settings);
  for (const [f, body] of Object.entries(java)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  return dir;
};
const SETTINGS = "include ':capacitor-app'\nproject(':capacitor-app').projectDir = new File('x')\ninclude ':capacitor-preferences'\n";

test("the committed fingerprint matches android/: a changed plugin or native code needs a new bundleNeeds", () => {
  const v = read();
  assert.equal(nativeFingerprint(), v.nativeFingerprint,
    "The android/ plugins or native code changed, but android/native-version.json did not: a bundle that calls a missing plugin must not reach an old app. " +
    "Run `node scripts/native-version.js --update` (it sets bundleNeeds to the current versionCode and records the fingerprint) and ship the change in a store release.");
});

test("bundleNeeds is a whole number the app's own versionCode reaches", () => {
  const { bundleNeeds } = read();
  assert.ok(Number.isInteger(bundleNeeds) && bundleNeeds > 0 && bundleNeeds <= current(), "bundleNeeds is a versionCode of this app or an earlier one");
});

test("the fingerprint moves with a plugin, a native source, or a plugin removed; not with line endings or the order of the plugin lines", () => {
  const base = nativeFingerprint(folder(SETTINGS));
  assert.equal(nativeFingerprint(folder(SETTINGS)), base, "the same files, the same fingerprint");
  assert.notEqual(nativeFingerprint(folder(SETTINGS + "include ':capacitor-camera'\n")), base, "a new plugin");
  assert.notEqual(nativeFingerprint(folder("include ':capacitor-app'\n")), base, "a plugin removed");
  assert.notEqual(nativeFingerprint(folder(SETTINGS, { "app/src/main/java/A.java": "class A { int x; }" })), base, "native code changed");
  assert.notEqual(nativeFingerprint(folder(SETTINGS, { "app/src/main/java/A.java": "class A {}", "app/src/main/java/B.java": "class B {}" })), base, "native code added");
  assert.equal(nativeFingerprint(folder(SETTINGS.split("\n").join("\r\n"), { "app/src/main/java/A.java": "class A {}" })), base, "CRLF checkout");
  assert.equal(nativeFingerprint(folder("include ':capacitor-preferences'\nproject(':capacitor-app').projectDir = new File('x')\ninclude ':capacitor-app'\n")), base, "plugin order");
});
