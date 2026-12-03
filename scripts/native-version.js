// SPEC-061 AC 3: the Android app's native side, as far as a game bundle depends on it. `android/native-version.json` = { bundleNeeds, nativeFingerprint }:
//   bundleNeeds       — the lowest app versionCode a bundle can run on (the manifest's `minNative`). A bundle that calls a plugin an old app does not have must not reach that app;
//   nativeFingerprint — the hash of what a bundle can call: the Capacitor plugins of android/capacitor.settings.gradle and the app's own Java / Kotlin code. tests/core/native-version.test.mjs fails when it moves
//                       and bundleNeeds did not.
// A spec that adds or changes a plugin or native code runs `node scripts/native-version.js --update` (bundleNeeds = the versionCode of package.json, the fingerprint re-read) and the app ships in a store release.
// (The app's versionCode is not copied here: it comes from package.json, scripts/app-version.js.) Node built-ins only.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { current } = require("./app-version");

const ANDROID = path.resolve(__dirname, "..", "android");
const FILE = path.join(ANDROID, "native-version.json");
const SOURCES = ["app/src/main/java"];   // the app's own native code (Java or Kotlin)

const text = file => fs.readFileSync(file, "utf8").split("\r\n").join("\n");   // a checkout with CRLF hashes like one with LF
const filesUnder = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? filesUnder(path.join(dir, e.name)) : [path.join(dir, e.name)]));

/** the plugins (the `include ':name'` lines of capacitor.settings.gradle, sorted: a Capacitor sync may reorder them) and the native sources, as one hash */
function nativeFingerprint(root = ANDROID) {
  const plugins = [...text(path.join(root, "capacitor.settings.gradle")).matchAll(/^include ':([^']+)'/gm)].map(m => m[1]).sort();
  const sources = SOURCES.flatMap(d => filesUnder(path.join(root, d))).map(f => path.relative(root, f).split(path.sep).join("/")).sort();
  const hash = crypto.createHash("sha256");
  hash.update(JSON.stringify({ plugins, sources: sources.map(f => [f, text(path.join(root, f))]) }));
  return hash.digest("hex");
}

const read = (file = FILE) => JSON.parse(fs.readFileSync(file, "utf8"));

function update() {
  const v = { bundleNeeds: current(), nativeFingerprint: nativeFingerprint() };
  fs.writeFileSync(FILE, JSON.stringify(v, null, 2) + "\n");
  return v;
}

if (require.main === module) {
  if (process.argv[2] === "--update") console.log("native-version: " + JSON.stringify(update()));
  else console.log(JSON.stringify(read()));
}

module.exports = { nativeFingerprint, read, FILE };
