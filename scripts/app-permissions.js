// SPEC-054 AC 11: the app asks for INTERNET and nothing else (no location, camera, microphone, contacts, notifications; kids' category). ONE allow-list, used twice:
//   - tests/native.spec.js reads the app's manifest and the manifest of every Capacitor plugin in node_modules (what gradle will merge in);
//   - this script, run by .github/workflows/android.yml on gradle's MERGED manifest of the debug and of the release build — the real truth, since an AndroidX library can add a permission of its own.
//   node scripts/app-permissions.js <path/to/AndroidManifest.xml> [--release]      (the path is required: the workflow finds it with `find`; --release also fails a manifest that says android:debuggable="true")
// Exit 0 when every <uses-permission> and every <permission> is allowed, 1 otherwise (a message names each other one). Node built-ins only.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const APP_ID = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8")).appId;   // scripts/app-smoke.js uses it too
const ALLOWED = [
  "android.permission.INTERNET",
  "com.android.vending.BILLING",   // SPEC-055 adds it with the purchase; allowed here, not in the manifest today
  // AndroidX (core) declares this signature permission in every app that registers a receiver at run time: it guards non-exported receivers and is no user-facing permission
  `${APP_ID}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`
];

// every permission a manifest names: <uses-permission>, its -sdk-23 / -sdk-m forms and <permission> definitions (a <permission-group> is not one)
const permissionsOf = xml => [...xml.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<(?:uses-permission(?:-sdk-23|-sdk-m)?|permission)(?=[\s/>])[^>]*?android:name="([^"]+)"/g)].map(m => m[1]);
const disallowed = xml => [...new Set(permissionsOf(xml).filter(p => !ALLOWED.includes(p)))];

// a release build must not be debuggable (WebView debugging and run-as would open the app's files): the merged release manifest never says android:debuggable="true"
const debuggable = xml => /android:debuggable="true"/.test(xml.replace(/<!--[\s\S]*?-->/g, ""));

if (require.main === module) {
  const [file, flag] = process.argv.slice(2);
  if (!file || !fs.existsSync(file)) { console.error("app-permissions: usage: node scripts/app-permissions.js <AndroidManifest.xml> [--release] — the merged manifest of gradle's build (find android/app/build/intermediates/merged_manifests/<variant> -name AndroidManifest.xml)"); process.exit(1); }
  const xml = fs.readFileSync(file, "utf8"), bad = disallowed(xml);
  if (bad.length) { console.error(`app-permissions: ${path.relative(ROOT, file)} has permissions the app must not ask for: ${bad.join(", ")}`); process.exit(1); }
  if (flag === "--release" && debuggable(xml)) { console.error(`app-permissions: ${path.relative(ROOT, file)} is debuggable: a release build must not be`); process.exit(1); }
  console.log(`app-permissions: ok (${permissionsOf(xml).join(", ")})`);
}

module.exports = { APP_ID, ALLOWED, permissionsOf, disallowed, debuggable };
