// SPEC-061 AC 3: the Android app's native side, as far as a game bundle depends on it. `android/native-version.json` = { bundleNeeds, nativeFingerprint }:
//   bundleNeeds       — the lowest app versionCode a bundle can run on (the manifest's `minNative`). A bundle that calls a plugin an old app does not have must not reach that app;
//   nativeFingerprint — the hash of what a bundle can call: the Capacitor plugins of android/capacitor.settings.gradle (each with its major.minor from package-lock.json: a patch release does not change what a
//                       bundle may call, a minor one may), the app's gradle `dependencies` and variables.gradle (the versions of its libraries), and the app's own Java / Kotlin code.
//                       tests/core/native-version.test.mjs fails when it moves and bundleNeeds did not.
// A spec that adds or changes a plugin or native code runs `node scripts/native-version.js --update` (bundleNeeds = the versionCode of package.json, the fingerprint re-read) and the app ships in a store release.
// (The app's versionCode is not copied here: it comes from package.json, scripts/app-version.js.) Node built-ins only.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { current } = require("./app-version");

const ANDROID = path.resolve(__dirname, "..", "android");
const FILE = path.join(ANDROID, "native-version.json");
const SOURCES = ["app/src/main/java", "app/src/main/kotlin"];   // the app's own native code (Java or Kotlin), where it exists

const text = file => fs.readFileSync(file, "utf8").split("\r\n").join("\n");   // a checkout with CRLF hashes like one with LF
const filesUnder = dir => fs.readdirSync(dir, { recursive: true }).map(f => path.join(dir, f)).filter(f => fs.statSync(f).isFile());

/** the text of the `dependencies { … }` block of a gradle file (balanced braces), "" when there is none */
function dependenciesOf(gradle) {
  const start = gradle.search(/^dependencies\s*\{/m);
  if (start < 0) return "";
  let depth = 0;
  for (let i = gradle.indexOf("{", start); i < gradle.length; i++) {
    if (gradle[i] === "{") depth++;
    if (gradle[i] === "}") depth--;
    if (depth === 0) return gradle.slice(start, i + 1);
  }
  return gradle.slice(start);
}

/** "major.minor" of an installed package from package-lock.json, "?" when the lock does not know it */
const majorMinor = (lock, name) => (/^(\d+\.\d+)\./.exec(lock.packages?.[`node_modules/${name}`]?.version ?? "") ?? [])[1] ?? "?";

/** the Capacitor plugins of capacitor.settings.gradle as "<gradle project>@<major.minor>", sorted (a sync may reorder them) */
function pluginsOf(settings, lock) {
  return [...settings.matchAll(/^include ':([^']+)'/gm)].map(m => {
    const dir = new RegExp(`^project\\(':${m[1]}'\\)\\.projectDir = new File\\('[^']*node_modules/([^']+?)/(?:android|capacitor)'\\)`, "m").exec(settings)?.[1];
    return `${m[1]}@${dir ? majorMinor(lock, dir) : "-"}`;
  }).sort();
}

function nativeFingerprint(root = ANDROID, lockFile = path.join(root, "..", "package-lock.json")) {
  const lock = fs.existsSync(lockFile) ? JSON.parse(fs.readFileSync(lockFile, "utf8")) : {};
  const gradle = file => (fs.existsSync(path.join(root, file)) ? text(path.join(root, file)) : "");
  const sources = SOURCES.filter(d => fs.existsSync(path.join(root, d))).flatMap(d => filesUnder(path.join(root, d))).map(f => path.relative(root, f).split(path.sep).join("/")).sort();
  return crypto.createHash("sha256").update(JSON.stringify({
    plugins: pluginsOf(text(path.join(root, "capacitor.settings.gradle")), lock),
    deps: dependenciesOf(gradle("app/build.gradle")),
    variables: gradle("variables.gradle"),
    sources: sources.map(f => [f, text(path.join(root, f))])
  })).digest("hex");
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

module.exports = { nativeFingerprint, read };
