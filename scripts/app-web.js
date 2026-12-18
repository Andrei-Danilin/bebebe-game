// SPEC-054 AC 2 (RR-62): `npm run app:web` builds app-web/ (gitignored), the `webDir` of capacitor.config.json that `npx cap sync android` copies into the app.
// The files are the site's (SITE of scripts/site.js, the one list: a new site file reaches the app too) without the service worker: the app has none, offline comes from the bundled files
// (SPEC-054 AC 4), and its index.html carries the Content Security Policy without localhost and staging (scripts/csp.js appPolicy). `v1-2d/`, tests, art sources, audio masters, docs and reports are not in SITE, so they never get in; tests/core/app.test.mjs pins the exact list.
const fs = require("fs");
const path = require("path");
const { SITE } = require("./site");
const csp = require("./csp");
const { execFileSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
const APP_WEB = path.join(ROOT, "app-web");
const APP_FILES = SITE.filter(e => e !== "sw.js");   // SPEC-061: scripts/app-bundle.js builds the signed bundle through buildAppWeb too, so the app's files are listed here once

/** the identity of the files being built: { version: the commit sha, built: its commit time }, from git (the tree of this repository) — the app reads it back from <meta name="app-build"> (src/client/app-update.js) */
function repoStamp() {
  const [built, version] = execFileSync("git", ["log", "-1", "--format=%ct %H"], { cwd: ROOT, encoding: "utf8" }).trim().split(" ");
  return { version, built: Number(built) };
}

/**
 * Copies `entries` (default APP_FILES) of `from` (the repo, or a built _site/: SPEC-061) into `out` (emptied first: only app-web/ or a folder outside the repo); returns the entries. The page gets <meta name="app-build"
 * content="<built>-<version>">: the identity of these files (`stamp`, default the repository's HEAD), so the app can tell "this is the bundle the manifest names" and "this is older" for the built-in files too.
 * @param {string} [out] @param {string} [from] @param {{ entries?: string[], stamp?: { version: string, built: number } | null }} [opts]
 */
function buildAppWeb(out = APP_WEB, from = ROOT, { entries = APP_FILES, stamp = repoStamp() } = {}) {
  out = path.resolve(out);
  const rel = path.relative(ROOT, out);
  if (out !== APP_WEB && !rel.startsWith("..") && !path.isAbsolute(rel)) throw new Error("app-web: refusing to write into the repo: " + out);
  for (const e of entries) if (!fs.existsSync(path.join(from, e))) throw new Error(`app-web: ${e} is missing`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const e of entries) fs.cpSync(path.join(from, e), path.join(out, e), { recursive: true });
  // the app has no `_headers`, so the policy of its meta tag is the only one: the one of index.html without the dev server's localhost sources (like the site's header policy; the inline hashes stay valid)
  const index = path.join(out, "index.html"), html = fs.readFileSync(index, "utf8"), meta = csp.metaPolicy(html);
  if (!meta) throw new Error("app-web: index.html has no Content Security Policy meta");
  const stamped = html.replace(csp.metaTag(meta), csp.metaTag(csp.appPolicy(meta))).replace("</head>", () => `${stamp ? `<meta name="app-build" content="${stamp.built}-${stamp.version}">
` : ""}</head>`);
  fs.writeFileSync(index, stamped);
  return entries;
}

if (require.main === module) {
  try { console.log(`app-web: ${buildAppWeb().join(", ")} → app-web`); } catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { APP_FILES, buildAppWeb };
