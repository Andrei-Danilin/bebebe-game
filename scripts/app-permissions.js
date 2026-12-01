// SPEC-054 AC 11: the app asks for INTERNET and nothing else (no location, camera, microphone, contacts, notifications; kids' category). ONE allow-list, used twice:
//   - tests/native.spec.js reads the app's manifest and the manifest of every Capacitor plugin in node_modules (what gradle will merge in);
//   - this script, run by .github/workflows/android.yml after `assembleDebug`, reads gradle's MERGED manifest — the real truth, since an AndroidX library can add a permission of its own.
//   node scripts/app-permissions.js [path/to/AndroidManifest.xml]      (default: the merged debug manifest under android/app/build/intermediates/merged_manifests/debug)
// Exit 0 when every <uses-permission> and every <permission> is allowed, 1 otherwise (a message names each other one). Node built-ins only.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const APP_ID = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8")).appId;
const ALLOWED = [
  "android.permission.INTERNET",
  "com.android.vending.BILLING",   // SPEC-055 adds it with the purchase; allowed here, not in the manifest today
  // AndroidX (core) declares this signature permission in every app that registers a receiver at run time: it guards non-exported receivers and is no user-facing permission
  `${APP_ID}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
];
const MERGED_DIR = path.join(ROOT, "android", "app", "build", "intermediates", "merged_manifests", "debug");

// every permission a manifest names: <uses-permission>, its -sdk-23 / -sdk-m forms and <permission> definitions (a <permission-group> is not one)
const permissionsOf = xml => [...xml.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(?:uses-permission(?:-sdk-23|-sdk-m)?|permission)(?=[\s/>])[^>]*?android:name="([^"]+)"/g)].map(m => m[1]);
const disallowed = xml => [...new Set(permissionsOf(xml).filter(p => !ALLOWED.includes(p)))];

// the merged manifest: AGP keeps it at merged_manifests/debug/AndroidManifest.xml (older) or .../debug/processDebugManifest/AndroidManifest.xml (newer)
function findMerged(dir = MERGED_DIR) {
  if (!fs.existsSync(dir)) return null;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    const found = e.isDirectory() ? findMerged(p) : e.name === "AndroidManifest.xml" ? p : null;
    if (found) return found;
  }
  return null;
}

if (require.main === module) {
  const file = process.argv[2] || findMerged();
  if (!file || !fs.existsSync(file)) { console.error("app-permissions: no merged manifest found (run `./gradlew assembleDebug` in android/ first)"); process.exit(1); }
  const bad = disallowed(fs.readFileSync(file, "utf8"));
  if (bad.length) { console.error(`app-permissions: ${path.relative(ROOT, file)} has permissions the app must not ask for: ${bad.join(", ")}`); process.exit(1); }
  console.log(`app-permissions: ok (${permissionsOf(fs.readFileSync(file, "utf8")).join(", ")})`);
}

module.exports = { ALLOWED, permissionsOf, disallowed };
