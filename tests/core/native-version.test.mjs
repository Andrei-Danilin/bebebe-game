// SPEC-061 AC 3: a game bundle may call only what the installed app has. android/native-version.json holds bundleNeeds (the manifest's minNative) and the fingerprint of the plugins (major.minor), the gradle
// dependencies and variables, and the native code; this test fails when they move apart. The fingerprint is checked on small folders made here, the committed one against the real android/ folder.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { nativeFingerprint, read } = require("../../scripts/native-version.js");
const { current } = require("../../scripts/app-version.js");

const CORE = "include ':capacitor-android'\nproject(':capacitor-android').projectDir = new File('../node_modules/@capacitor/android/capacitor')\n";
const SETTINGS = CORE + "include ':capacitor-app'\nproject(':capacitor-app').projectDir = new File('../node_modules/@capacitor/app/android')\ninclude ':capgo-x'\nproject(':capgo-x').projectDir = new File('../node_modules/@capgo/x/android')\n";
const GRADLE = "android {\n  defaultConfig { versionCode 1 }\n}\n\ndependencies {\n    implementation project(':capacitor-android')\n    implementation \"androidx.appcompat:appcompat:$v\"\n}\n\napply from: 'capacitor.build.gradle'\n";
const LOCK = { packages: { "node_modules/@capacitor/android": { version: "8.6.3" }, "node_modules/@capacitor/app": { version: "8.1.2" }, "node_modules/@capgo/x": { version: "8.54.2" } } };

/** a small android/ folder; `o` overrides its parts */
function folder(o = {}) {
  const { settings = SETTINGS, gradle = GRADLE, variables = "ext { minSdkVersion = 24 }", java = { "app/src/main/java/A.java": "class A {}" }, lock = LOCK } = o;
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "native-version-")), dir = path.join(base, "android");
  fs.mkdirSync(path.join(dir, "app"), { recursive: true });
  fs.writeFileSync(path.join(dir, "capacitor.settings.gradle"), settings);
  fs.writeFileSync(path.join(dir, "app", "build.gradle"), gradle);
  fs.writeFileSync(path.join(dir, "variables.gradle"), variables);
  fs.writeFileSync(path.join(base, "package-lock.json"), JSON.stringify(lock));
  for (const [f, body] of Object.entries(java)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), body); }
  return dir;
}
const fp = o => nativeFingerprint(folder(o));
const bump = (v, name = "node_modules/@capgo/x") => ({ packages: { ...LOCK.packages, [name]: { version: v } } });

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
  const base = fp();
  assert.equal(fp(), base, "the same files, the same fingerprint");
  assert.notEqual(fp({ settings: SETTINGS + "include ':capacitor-camera'\n" }), base, "a new plugin");
  assert.notEqual(fp({ settings: "include ':capacitor-app'\nproject(':capacitor-app').projectDir = new File('../node_modules/@capacitor/app/android')\n" }), base, "a plugin removed");
  assert.notEqual(fp({ java: { "app/src/main/java/A.java": "class A { int x; }" } }), base, "native code changed");
  assert.notEqual(fp({ java: { "app/src/main/java/A.java": "class A {}", "app/src/main/java/B.java": "class B {}" } }), base, "native code added");
  assert.notEqual(fp({ java: { "app/src/main/java/A.java": "class A {}", "app/src/main/kotlin/K.kt": "class K" } }), base, "Kotlin code too");
  assert.equal(fp({ settings: SETTINGS.split("\n").join("\r\n") }), base, "CRLF checkout");
  const swapped = CORE + "include ':capgo-x'\nproject(':capgo-x').projectDir = new File('../node_modules/@capgo/x/android')\ninclude ':capacitor-app'\nproject(':capacitor-app').projectDir = new File('../node_modules/@capacitor/app/android')\n";
  assert.equal(fp({ settings: swapped }), base, "plugin order");
});

test("a plugin's patch release does not trip it, its minor or major does", () => {
  const base = fp();
  assert.equal(fp({ lock: bump("8.54.9") }), base, "a patch");
  assert.notEqual(fp({ lock: bump("8.55.0") }), base, "a minor");
  assert.notEqual(fp({ lock: bump("9.0.0") }), base, "a major");
  assert.notEqual(fp({ lock: { packages: { ...LOCK.packages, "node_modules/@capacitor/app": { version: "8.2.0" } } } }), base, "a Capacitor plugin's minor");
});

test("the core bridge is counted too: @capacitor/android's minor moves the fingerprint, its patch does not", () => {
  const base = fp();
  const core = v => ({ packages: { ...LOCK.packages, "node_modules/@capacitor/android": { version: v } } });
  assert.equal(fp({ lock: core("8.6.9") }), base, "a patch");
  assert.notEqual(fp({ lock: core("8.7.0") }), base, "a minor of the bridge a bundle talks through");
  assert.notEqual(fp({ lock: core("9.0.0") }), base, "a major");
});

test("the app's gradle dependencies and variables move it; the rest of build.gradle does not", () => {
  const base = fp();
  assert.notEqual(fp({ gradle: GRADLE.replace("appcompat", "appcompat-resources") }), base, "a library of the app");
  assert.notEqual(fp({ gradle: GRADLE.replace("    implementation \"androidx.appcompat:appcompat:$v\"\n", "    implementation \"androidx.appcompat:appcompat:$v\"\n    implementation 'com.google.android.play:app-update:2.1.0'\n") }), base, "a new library");
  assert.equal(fp({ gradle: GRADLE.replace("versionCode 1", "versionCode 2") }), base, "the version code is the release's business, not a native change");
  assert.notEqual(fp({ variables: "ext { minSdkVersion = 26 }" }), base, "variables.gradle holds the libraries' versions and the minSdk");
});
