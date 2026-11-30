// SPEC-053 AC 3: turns security/vendored.json (code copied into the repository: three.js) into a throw-away package-lock.json that OSV-Scanner reads like any other lock file.
//   node scripts/vendored-lock.js <out-folder>      → writes <out-folder>/package-lock.json (the folder is named `vendored`: scripts/security-findings.js shows it as such)
// Only the npm ecosystem is supported (every vendored library of the game is a npm package); another ecosystem fails loudly rather than being skipped. Node built-ins only.
const fs = require("fs");
const path = require("path");

/** the lock file's object for a list of { name, version, ecosystem } */
function lockFor(packages) {
  const out = { name: "vendored", lockfileVersion: 3, requires: true, packages: { "": { name: "vendored", version: "0.0.0" } } };
  for (const p of packages || []) {
    if (!p || typeof p.name !== "string" || !/^\d+\.\d+\.\d+/.test(String(p.version))) throw new Error(`vendored.json: ${JSON.stringify(p)} needs a name and a semver version`);
    if (p.ecosystem !== "npm") throw new Error(`vendored.json: ${p.name}: ecosystem "${p.ecosystem}" is not supported (npm only); extend scripts/vendored-lock.js`);
    out.packages[`node_modules/${p.name}`] = { version: p.version };
  }
  return out;
}

module.exports = { lockFor };

if (require.main === module) {
  const dir = process.argv[2];
  if (!dir) { console.error("usage: vendored-lock.js <out-folder>"); process.exit(2); }
  try {
    const list = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "security", "vendored.json"), "utf8")).packages;
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "package-lock.json"), JSON.stringify(lockFor(list), null, 2));
    console.log(`vendored-lock: ${list.length} package(s) → ${path.join(dir, "package-lock.json")}`);
  } catch (e) { console.error("vendored-lock: " + e.message); process.exit(1); }
}
