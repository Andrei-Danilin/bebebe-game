// SPEC-014 AC 10: the live site's address, held in ONE place — CFG.ONLINE.SHARE_BASE of src/core/config.js (the same address the room links
// use and whose origin CFG.ONLINE.ORIGINS lists). The release workflow's live check, the live smoke and the docs read it from here.
//   node scripts/site-url.js            → prints https://play.bebebe-atrapar.workers.dev/   (always with a trailing slash)
//   node scripts/site-url.js --server staging|prod|local   → prints that online server's wss:// base address, no path (CFG.ONLINE.SERVERS)
// Node built-ins only (no npm install): the ESM config is loaded with import().
const path = require("path");
const { pathToFileURL } = require("url");

const configUrl = () => pathToFileURL(path.resolve(__dirname, "..", "src", "core", "config.js")).href;
const withSlash = u => (u.endsWith("/") ? u : u + "/");

/** the site's address, with a trailing slash */
async function siteUrl() {
  const { CFG } = await import(configUrl());
  if (!/^https:\/\/[^/]+\/$/.test(withSlash(CFG.ONLINE.SHARE_BASE || ""))) throw new Error("site-url: CFG.ONLINE.SHARE_BASE is not an https address");
  return withSlash(CFG.ONLINE.SHARE_BASE);
}
/** the base address (wss://host, no path; SPEC-059) of an online server (CFG.ONLINE.SERVERS: local, staging, prod); the URLs under it come from serverUrls of src/core/deploy.js */
async function serverUrl(name) {
  const { CFG } = await import(configUrl());
  const u = CFG.ONLINE.SERVERS[name];
  if (!u) throw new Error(`site-url: no server "${name}" in CFG.ONLINE.SERVERS (${Object.keys(CFG.ONLINE.SERVERS).join(", ")})`);
  return u;
}

module.exports = { siteUrl, serverUrl };

if (require.main === module) {
  const i = process.argv.indexOf("--server");
  (i >= 0 ? serverUrl(process.argv[i + 1]) : siteUrl()).then(u => console.log(u), e => { console.error(e.message); process.exit(1); });
}
