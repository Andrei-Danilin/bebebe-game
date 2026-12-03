// SPEC-011 AC 10b: the ONE list of the site's files. `npm run site` copies them into _site/ (gitignored) — what the site Worker `atrapar` serves
// (SPEC-014, SPEC-073: .github/workflows/release.yml, wrangler.site.toml) and what tests/site.spec.js serves and plays. Node built-ins only (no npm install).
//   node scripts/site.js [--out <dir>] [--stamp <text>] [--farewell]
// --out: _site/ (default), _farewell/ (SPEC-073: the farewell build the old Worker `play` serves, wrangler.farewell.toml), a missing or empty folder, or an earlier site build outside the repo (it is emptied first);
// --stamp: writes version.txt with that text (release.yml: the commit sha, which
// the deploy's live check compares); --farewell: the last build the old addresses serve (GitHub Pages, and since SPEC-073 the old Worker `play`; SPEC-014 AC 13: scripts/farewell.js — the "game has moved" page, a
// worker that clears the old caches, the manifest and icons; no game module, no _headers).
// SPEC-014 AC 10: a `_headers` file (Cloudflare's static-assets format; any other host serves it as a plain file) makes the files that name the
// current version never cached: index.html, the worker, version.txt and the manifest.
// A new site file or folder goes into SITE (and, if the installed app needs it offline, into sw.js's precache list).
const fs = require("fs");
const path = require("path");
const { PRIVACY_FILE, writePrivacyPage } = require("./privacy");

const ROOT = path.resolve(__dirname, "..");
// the game itself: shell, PWA files, icons, the art sprites, the ES modules, the vendored three.js (SPEC-025 AC 1)
const SITE = ["index.html", "manifest.webmanifest", "sw.js", "icons", "assets", "src", "vendor"];
// Hook for later folders: entries here are copied only when they exist, so the list can name them before the folder is there;
// move them into SITE once they must exist (SPEC-025 moved "vendor" into SITE).
const SITE_LATER = [];

// the two build folders of the repository (both gitignored): written and emptied without further questions
const OWN_OUTS = ["_site", "_farewell"].map(d => path.join(ROOT, d));
const STAMP = "version.txt";
const HEADERS = "_headers";
// SPEC-014 AC 10: Cache-Control: no-cache (= revalidate every time) on what must always be fresh — the shell and the files that name versions. The modules and
// sprites are cached by their own ?v= hashes, so they are not listed.
const NO_CACHE = ["/", "/index.html", "/sw.js", "/version.txt", "/manifest.webmanifest"];
// SPEC-053 AC 8: the shell document ("/" and "/index.html") also carries the Content Security Policy — the same text as its meta tag (scripts/csp.js; written by npm run precache, read back from index.html, never retyped here)
// The header policy is the meta policy WITHOUT localhost (the live site must never reach a local server) plus frame-ancestors (scripts/csp.js headerPolicy). Cloudflare combines the headers of every block a path
// matches (a header name in two blocks becomes one comma-joined value; the browser enforces each policy of it), so "/" and "/index.html" carry the full policy and the `/*` block (all paths: the worker, the
// manifest) the small base one (object-src, base-uri, frame-ancestors); the full one repeats those three, so the combination is exactly the full one. X-Frame-Options is only in `/*` (twice it would read "DENY, DENY").
const CSP_PATHS = ["/", "/index.html"];
// SPEC-079: the shell document is also served with no-transform, Cloudflare's documented way to keep its proxy from rewriting it (the edge injects its Web Analytics beacon into the HTML of a Workers custom domain although the setting is off); the other files are not HTML and keep the edge's compression
// SPEC-086: the privacy page (scripts/privacy.js) is HTML too, with a policy of its own (default-src 'none', its one inline style by hash), served at both addresses
const PRIVACY_PATHS = ["/privacy", "/privacy.html"];
const cacheControl = p => (CSP_PATHS.includes(p) || PRIVACY_PATHS.includes(p) ? "no-cache, no-transform" : "no-cache");
const ALL = "/*";
// SPEC-061: the Android app's game bundle, published under /app/ by the release train (scripts/app-bundle.js): the manifest is revalidated every time, a zip is named by its commit sha and never changes,
// and the app's WebView page (its origin is capacitor.config.json's server: https://localhost) may read them — that origin only, no other site can fetch a bundle from a page
const appOrigin = () => { const s = JSON.parse(fs.readFileSync(path.join(ROOT, "capacitor.config.json"), "utf8")).server; return `${s.androidScheme}://${s.hostname}`; };
// (the names are scripts/app-bundle.js's, required when the headers are written: that file needs this one for the list of the app's files)
const appBlocks = () => {
  const { MANIFEST_NAME, ZIP_PREFIX } = require("./app-bundle");
  return [
    `/app/*\n  Access-Control-Allow-Origin: ${appOrigin()}\n`,
    `/app/${MANIFEST_NAME}\n  Cache-Control: no-cache\n`,
    `/app/${ZIP_PREFIX}*\n  Cache-Control: public, max-age=31536000, immutable\n`
  ];
};
// meta — the shell's policy, privacyMeta — the privacy page's (each as written into its meta tag; the header form is made here)
const headersFile = (meta = "", privacyMeta = "") => {
  const csp = meta ? require("./csp").headerPolicy(meta) : "", privacyCsp = privacyMeta ? require("./csp").headerPolicy(privacyMeta) : "";
  const policyOf = Object.fromEntries([...CSP_PATHS.map(p => [p, csp]), ...PRIVACY_PATHS.map(p => [p, privacyCsp])]);
  const blocks = [...NO_CACHE, ...PRIVACY_PATHS].map(p => `${p}\n  Cache-Control: ${cacheControl(p)}\n${policyOf[p] ? `  Content-Security-Policy: ${policyOf[p]}\n` : ""}`);
  if (csp) blocks.push(`${ALL}\n  Content-Security-Policy: ${require("./csp").baseHeaderPolicy()}\n  X-Frame-Options: DENY\n`);
  blocks.push(...appBlocks());
  return blocks.join("\n");
};
const inside = (dir, parent) => { const r = path.relative(parent, dir); return r === "" || !(r.startsWith("..") || path.isAbsolute(r)); };
// where the site may be written (it is emptied first): _site/, _farewell/, a missing or empty folder, or an earlier build outside the repo
function checkOut(out) {
  if (OWN_OUTS.includes(out)) return;
  if (inside(ROOT, out)) throw new Error("site: refusing to write into the repo or a folder above it: " + out);
  const have = fs.existsSync(out) ? fs.readdirSync(out) : [];
  if (!have.length) return;
  const known = [...SITE, ...SITE_LATER, STAMP, HEADERS, PRIVACY_FILE];
  if (inside(out, ROOT) || !have.includes("sw.js") || have.some(f => !known.includes(f))) {
    throw new Error("site: refusing to empty " + out + " (not empty and not an earlier site build outside the repo)");
  }
}

// Copies the site into `out` (emptied first); returns the copied entries (relative paths). stamp → version.txt
function buildSite({ out = path.join(ROOT, "_site"), stamp = null, farewell = null } = {}) {
  // farewell: the inputs of scripts/farewell.js (farewellInputs(): the texts, the new address, the cap — read asynchronously, so the caller passes them in)
  if (farewell === true) throw new Error("site: --farewell needs its inputs (farewellInputs() of scripts/farewell.js)");
  out = path.resolve(out);
  checkOut(out);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  if (farewell) return require("./farewell").writeFarewell(out, farewell, stamp);
  const entries = [...SITE];
  for (const e of entries) if (!fs.existsSync(path.join(ROOT, e))) throw new Error(`site: ${e} is missing`);
  entries.push(...SITE_LATER.filter(e => fs.existsSync(path.join(ROOT, e))));
  for (const e of entries) fs.cpSync(path.join(ROOT, e), path.join(out, e), { recursive: true });
  if (stamp != null) { fs.writeFileSync(path.join(out, STAMP), String(stamp) + "\n"); entries.push(STAMP); }
  const privacy = writePrivacyPage(out);   // SPEC-086: generated, not copied: it is not a file of the repository
  entries.push(privacy.file);
  fs.writeFileSync(path.join(out, HEADERS), headersFile(require("./csp").metaPolicy(fs.readFileSync(path.join(ROOT, "index.html"), "utf8")) || "", privacy.meta));
  entries.push(HEADERS);
  return entries;
}

module.exports = { SITE, SITE_LATER, STAMP, HEADERS, NO_CACHE, CSP_PATHS, headersFile, buildSite, appOrigin };   // (before the command below: headersFile requires scripts/app-bundle.js, which requires this file back)

if (require.main === module) {
  const opt = name => {
    const i = process.argv.indexOf(name);
    if (i < 0) return null;
    const v = process.argv[i + 1];
    if (!v || v.startsWith("--")) { console.error(`site: ${name} needs a value`); process.exit(2); }
    return v;
  };
  const o = opt("--out"), out = o ? path.resolve(o) : path.join(ROOT, "_site");
  (async () => {
    const farewell = process.argv.includes("--farewell") ? await require("./farewell").farewellInputs() : null;
    const entries = buildSite({ out, stamp: opt("--stamp"), farewell });
    console.log(`site${farewell ? " (farewell)" : ""}: ${entries.join(", ")} → ${path.relative(process.cwd(), out) || "."}`);
  })().catch(e => { console.error(e.message); process.exit(1); });
}

