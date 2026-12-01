// SPEC-054 AC 12 / 13: the app's version code, derived from package.json the way android/app/build.gradle does it (major * 10000 + minor * 100 + patch of the major.minor.patch prefix; tests/core/app.test.mjs
// runs gradle's own expression and compares it with this one, so the two cannot drift). CI checks the BUILT app against it:
//   node scripts/app-version.js                       prints the code
//   node scripts/app-version.js <AndroidManifest.xml>  exit 1 unless the (merged) manifest says that versionCode — the release job runs it on gradle's merged release manifest
// scripts/app-smoke.js compares the installed app's versionCode (dumpsys) with versionCode() too. Node built-ins only.
const fs = require("fs");
const path = require("path");

function versionCode(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(version);
  if (!m) throw new Error(`app-version: "${version}" is not major.minor.patch`);
  if (Number(m[2]) > 99 || Number(m[3]) > 99) throw new Error(`app-version: "${version}": minor and patch must be below 100 (they take two digits each; android/app/build.gradle checks the same)`);
  return Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3]);
}
const current = () => versionCode(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8")).version);

if (require.main === module) {
  const file = process.argv[2], code = current();
  if (!file) console.log(code);
  else if (!fs.readFileSync(file, "utf8").includes(`android:versionCode="${code}"`)) {
    console.error(`app-version: ${file} does not say versionCode ${code} (package.json's version)`);
    process.exit(1);
  } else console.log(`app-version: ok (versionCode ${code})`);
}

module.exports = { versionCode, current };
