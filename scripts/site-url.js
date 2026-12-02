// SPEC-014 AC 10: the live site's address, held in ONE place — CFG.ONLINE.SHARE_BASE of src/core/config.js (the same address the room links
// use and whose origin CFG.ONLINE.ORIGINS lists). The release workflow's live check, the live smoke and the docs read it from here.
//   node scripts/site-url.js            → prints https://atrapar.bebebegames.com/   (always with a trailing slash)
//   node scripts/site-url.js --old      → prints the old site's address (OLD_SITE_ORIGIN of src/core/deploy.js, SPEC-073: the Worker `play`, which serves only the farewell build), with a trailing slash
//   node scripts/site-url.js --server staging|prod|local   → prints that online server's wss:// base address, no path (CFG.ONLINE.SERVERS)
// Node built-ins only (no npm install): the ESM config is loaded with import().
const path = require("path");
const { pathToFileURL } = require("url");

const coreUrl = file => pathToFileURL(path.resolve(__dirname, "..", "src", "core", file)).href;
const withSlash = u => (u.endsWith("/") ? u : u + "/");

/** the site's address, with a trailing slash */
async function siteUrl() {
  const { CFG } = await import(coreUrl("config.js"));
  if (!/^https:\/\/[^/]+\/$/.test(withSlash(CFG.ONLINE.SHARE_BASE || ""))) throw new Error("site-url: CFG.ONLINE.SHARE_BASE is not an https address");
  return withSlash(CFG.ONLINE.SHARE_BASE);
}
/** SPEC-073: the old site's address (the farewell Worker `play`), with a trailing slash */
async function oldSiteUrl() {
  const { OLD_SITE_ORIGIN } = await import(coreUrl("deploy.js"));
  if (!/^https:\/\/[^/]+$/.test(OLD_SITE_ORIGIN)) throw new Error("site-url: OLD_SITE_ORIGIN is not an https origin");
  return withSlash(OLD_SITE_ORIGIN);
}
/** the base address (wss://host, no path; SPEC-059) of an online server (CFG.ONLINE.SERVERS: local, staging, prod); the URLs under it come from serverUrls of src/core/deploy.js */
async function serverUrl(name) {
  const { CFG } = await import(coreUrl("config.js"));
  const u = CFG.ONLINE.SERVERS[name];
  if (!u) throw new Error(`site-url: no server "${name}" in CFG.ONLINE.SERVERS (${Object.keys(CFG.ONLINE.SERVERS).join(", ")})`);
  return u;
}

module.exports = { siteUrl, oldSiteUrl, serverUrl };

if (require.main === module) {
  const i = process.argv.indexOf("--server");
  const pick = () => {
    if (i >= 0) return serverUrl(process.argv[i + 1]);
    if (process.argv.includes("--old")) return oldSiteUrl();
    return siteUrl();
  };
  pick().then(u => console.log(u), e => { console.error(e.message); process.exit(1); });
}
