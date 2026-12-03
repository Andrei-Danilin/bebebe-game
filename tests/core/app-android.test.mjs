// SPEC-054 AC 7 / 8 / 11: the Android project's phone settings, read as text (no gradle, no SDK): landscape in both directions, the immersive code, the device floor, the permissions.
// The plugins' own manifests need node_modules, so that part is in tests/native.spec.js (the core job has none).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url);
const read = f => fs.readFileSync(new URL(f, ROOT), "utf8").replace(/\r\n/g, "\n");
const manifest = read("android/app/src/main/AndroidManifest.xml");
const { ALLOWED, permissionsOf, disallowed } = require("../../scripts/app-permissions.js");

test("AC 7: the activity is landscape in both directions (sensorLandscape)", () => {
  assert.match(manifest, /<activity[^>]*android:screenOrientation="sensorLandscape"/, "a phone held either way up plays; portrait is not offered");
});

test("AC 7: immersive — MainActivity hides the system bars, a swipe shows them for a moment only, and it re-applies on every focus gain; edge to edge with the safe areas", () => {
  const java = read("android/app/src/main/java/com/bebebegames/atrapar/MainActivity.java");
  assert.match(java, /extends BridgeActivity/);
  assert.match(java, /WindowCompat\.setDecorFitsSystemWindows\(getWindow\(\), false\)/, "edge to edge");
  assert.match(java, /BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE/, "a swipe shows the bars for a moment, then they hide again");
  assert.match(java, /\.hide\(WindowInsetsCompat\.Type\.systemBars\(\)\)/, "both bars hidden");
  assert.match(java, /onWindowFocusChanged\(boolean hasFocus\)[\s\S]*?if \(hasFocus\) hideSystemBars\(\)/, "re-applied when the window gets focus back (a dialog, the app switcher, the keyboard)");
  // safe areas: Capacitor's SystemBars plugin, "native" handling (padding for an old WebView, env(safe-area-inset-*) for a new one; index.html's body pads by env() and has viewport-fit=cover)
  assert.equal(JSON.parse(read("capacitor.config.json")).plugins?.SystemBars?.insetsHandling, "native");
  assert.match(read("index.html"), /viewport-fit=cover/);
  assert.match(read("index.html"), /body \{[^}]*padding: env\(safe-area-inset-top, 0px\) env\(safe-area-inset-right, 0px\) env\(safe-area-inset-bottom, 0px\) env\(safe-area-inset-left, 0px\)/);
  // shortEdges is API 28: in values-v28 (lint NewApi fails it in values/, minSdk is 24), on both themes, which extend the Base.* styles of values/
  const v28 = read("android/app/src/main/res/values-v28/styles.xml");
  assert.equal(v28.match(/android:windowLayoutInDisplayCutoutMode">shortEdges</g)?.length, 2, "the game's paper fills the notch side too: in the launch theme (the window is made under it) and in NoActionBar");
  assert.match(v28, /name="AppTheme.NoActionBar" parent="Base.AppTheme.NoActionBar"/);
  assert.match(v28, /name="AppTheme.NoActionBarLaunch" parent="Base.AppTheme.NoActionBarLaunch"/);
  assert.doesNotMatch(read("android/app/src/main/res/values/styles.xml"), /windowLayoutInDisplayCutoutMode/, "not in values/: minSdk 24 is below API 28");
  // the strip Capacitor pads beside the page (the notch side, the bars) shows the window: the game's paper colour, not white
  const base = /<style name="Base\.AppTheme\.NoActionBar"[^>]*>([\s\S]*?)<\/style>/.exec(read("android/app/src/main/res/values/styles.xml"))?.[1] ?? "";
  assert.match(base, /<item name="android:windowBackground">@color\/splash_background<\/item>/, "the post-splash theme's window is paper-coloured");
  assert.match(read("android/app/src/main/res/values/splash_background.xml"), /<color name="splash_background">#FAF4E2<\/color>/);
});

test("AC 8: OpenGL ES 3.0 is required (the Play Store hides the app from older phones) and minSdkVersion stays Capacitor's 24", () => {
  assert.match(manifest, /<uses-feature android:glEsVersion="0x00030000" android:required="true"\s*\/>/);
  assert.match(read("android/variables.gradle"), /minSdkVersion = 24\b/);
});

test("AC 11: the app's own manifest asks for INTERNET only, and takes the update plugin's boot and foreground-service permissions out of the merged manifest", () => {
  assert.deepEqual(permissionsOf(manifest), ["android.permission.INTERNET"]);
  assert.ok(ALLOWED.includes("com.android.vending.BILLING"), "SPEC-055's purchase permission is allowed, though not added here");
  // SPEC-061 (Andrei, 2026-12-03): WorkManager (the update plugin's downloads) brings WAKE_LOCK and ACCESS_NETWORK_STATE, which are allowed, and RECEIVE_BOOT_COMPLETED and FOREGROUND_SERVICE, which are removed
  assert.match(manifest, /<manifest [^>]*xmlns:tools="http:\/\/schemas\.android\.com\/tools"/);
  for (const p of ["RECEIVE_BOOT_COMPLETED", "FOREGROUND_SERVICE"]) assert.ok(manifest.includes(`<uses-permission android:name="android.permission.${p}" tools:node="remove" />`), `${p} is removed from the merged manifest`);
  assert.deepEqual(ALLOWED.filter(p => /NETWORK_STATE|WAKE_LOCK/.test(p)), ["android.permission.ACCESS_NETWORK_STATE", "android.permission.WAKE_LOCK"]);
  assert.ok(!ALLOWED.some(p => /BOOT_COMPLETED|FOREGROUND_SERVICE/.test(p)), "the two removed ones are not allowed back");
});

test("AC 11: scripts/app-permissions.js — the allow-list, what counts as a permission, and the exit code on a merged manifest", () => {
  const xml = perms => `<?xml version="1.0"?><manifest xmlns:android="x" package="com.bebebegames.atrapar"><!-- <uses-permission android:name="android.permission.CAMERA"/> -->${perms}<application/></manifest>`;
  const own = "com.bebebegames.atrapar.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION";
  assert.deepEqual(disallowed(xml(`<uses-permission android:name="android.permission.INTERNET"/><permission android:name="${own}" android:protectionLevel="signature"/><uses-permission android:name="${own}"/>`)), [], "INTERNET and the app's own signature permission");
  assert.deepEqual(disallowed(xml(`<uses-permission android:name="android.permission.ACCESS_FINE_LOCATION"/><uses-permission-sdk-23 android:name="android.permission.CAMERA"/><uses-permission android:maxSdkVersion="32" android:name="android.permission.READ_EXTERNAL_STORAGE"/><uses-permission android:name="com.other.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"/><permission-group android:name="g"/>`)).sort(),
    ["android.permission.ACCESS_FINE_LOCATION", "android.permission.CAMERA", "android.permission.READ_EXTERNAL_STORAGE", "com.other.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION"], "any other, in any attribute order and form; a comment and a <permission-group> are not permissions; another app's DYNAMIC_RECEIVER… is not ours");
  const run = text => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "perm-")), file = path.join(dir, "AndroidManifest.xml");
    fs.writeFileSync(file, text);
    try { return spawnSync(process.execPath, [fileURLToPath(new URL("scripts/app-permissions.js", ROOT)), file], { encoding: "utf8" }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  assert.equal(run(xml('<uses-permission android:name="android.permission.INTERNET"/>')).status, 0);
  const merged = run(xml('<uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.WAKE_LOCK"/><uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>'));
  assert.equal(merged.status, 0, "what the update plugin's WorkManager needs is allowed");
  for (const p of ["RECEIVE_BOOT_COMPLETED", "FOREGROUND_SERVICE", "POST_NOTIFICATIONS", "ACCESS_WIFI_STATE", "READ_PHONE_STATE"]) {
    const r = run(xml(`<uses-permission android:name="android.permission.INTERNET"/><uses-permission android:name="android.permission.${p}"/>`));
    assert.equal(r.status, 1, p);
    assert.match(r.stderr, new RegExp(p));
  }
  assert.deepEqual(permissionsOf(xml('<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" tools:node="remove"/><uses-permission tools:node="remove" android:name="android.permission.FOREGROUND_SERVICE"/>')), [], "a removal asks for nothing, in either attribute order");
  const bad = run(xml('<uses-permission android:name="android.permission.RECORD_AUDIO"/>'));
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /android\.permission\.RECORD_AUDIO/);
  assert.equal(spawnSync(process.execPath, [fileURLToPath(new URL("scripts/app-permissions.js", ROOT)), path.join(os.tmpdir(), "no-such-manifest.xml")], { encoding: "utf8" }).status, 1, "no manifest to read is a failure, not a pass");
});

test("AC 11 / D1: the manifest path is required (no default folder to guess); --release also refuses a debuggable release manifest", () => {
  const script = fileURLToPath(new URL("scripts/app-permissions.js", ROOT)), dir = fs.mkdtempSync(path.join(os.tmpdir(), "perm-dbg-"));
  try {
    const file = path.join(dir, "AndroidManifest.xml");
    const xml = attr => `<?xml version="1.0"?><manifest xmlns:android="x" package="p"><uses-permission android:name="android.permission.INTERNET"/><application ${attr}/></manifest>`;
    const exit = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: "utf8" });
    assert.equal(exit().status, 1, "no argument: a usage message, not a guess");
    assert.match(exit().stderr, /usage/);
    fs.writeFileSync(file, xml('android:debuggable="true"'));
    assert.equal(exit(file).status, 0, "permissions only, without --release");
    assert.equal(exit(file, "--release").status, 1, "a debuggable release build");
    assert.match(exit(file, "--release").stderr, /debuggable/);
    fs.writeFileSync(file, xml('android:allowBackup="true"'));
    assert.equal(exit(file, "--release").status, 0);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  assert.doesNotMatch(read("scripts/app-permissions.js"), /findMerged|MERGED_DIR/, "one way to find the merged manifest: the workflow's find");
});
