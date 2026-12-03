// SPEC-054 AC 2 (RR-62): `npm run app:web` builds app-web/ (gitignored), the `webDir` of capacitor.config.json that `npx cap sync android` copies into the app.
// The files are the site's (SITE of scripts/site.js, the one list: a new site file reaches the app too) without the service worker: the app has none, offline comes from the bundled files
// (SPEC-054 AC 4), and its index.html carries the Content Security Policy without localhost (scripts/csp.js stripLocal). `v1-2d/`, tests, art sources, audio masters, docs and reports are not in SITE, so they never get in; tests/core/app.test.mjs pins the exact list.
const fs = require("fs");
const path = require("path");
const { SITE } = require("./site");
const csp = require("./csp");

const ROOT = path.resolve(__dirname, "..");
const APP_WEB = path.join(ROOT, "app-web");
const APP_FILES = SITE.filter(e => e !== "sw.js");   // SPEC-061: scripts/app-bundle.js builds the signed bundle through buildAppWeb too, so the app's files are listed here once

/** Copies APP_FILES of `from` (the repo, or a built _site/: SPEC-061) into `out` (emptied first: only app-web/ or a folder outside the repo); returns the entries */
function buildAppWeb(out = APP_WEB, from = ROOT) {
  out = path.resolve(out);
  const rel = path.relative(ROOT, out);
  if (out !== APP_WEB && !rel.startsWith("..") && !path.isAbsolute(rel)) throw new Error("app-web: refusing to write into the repo: " + out);
  for (const e of APP_FILES) if (!fs.existsSync(path.join(from, e))) throw new Error(`app-web: ${e} is missing`);
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out, { recursive: true });
  for (const e of APP_FILES) fs.cpSync(path.join(from, e), path.join(out, e), { recursive: true });
  // the app has no `_headers`, so the policy of its meta tag is the only one: the one of index.html without the dev server's localhost sources (like the site's header policy; the inline hashes stay valid)
  const index = path.join(out, "index.html"), html = fs.readFileSync(index, "utf8"), meta = csp.metaPolicy(html);
  if (!meta) throw new Error("app-web: index.html has no Content Security Policy meta");
  fs.writeFileSync(index, html.replace(csp.metaTag(meta), csp.metaTag(csp.stripLocal(meta))));
  return APP_FILES;
}

if (require.main === module) {
  try { console.log(`app-web: ${buildAppWeb().join(", ")} → app-web`); } catch (e) { console.error(e.message); process.exit(1); }
}

module.exports = { APP_FILES, buildAppWeb };
