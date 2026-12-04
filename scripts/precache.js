// SPEC-011 AC 9: `npm run precache` — the module versions of the installed app (Node built-ins only). Run it after any change
// to src/ (and after merging master into a branch): it is the step that replaces a manual SW_VERSION bump for module changes.
// From the one site list (scripts/site.js SITE) it writes
//   index.html: the import map — every module URL "./src/…/x.js" → "./src/…/x.js?v=<hash of its bytes>", so a shell only
//               ever asks for its own module versions (import maps remap the modules' relative imports too); SPEC-025 AC 1:
//               "three" → the vendored "./vendor/three/three.module.js?v=<hash>" and "./vendor/three/three.core.js" (which the
//               module imports) → its own "?v=<hash>" (the files of vendor/three/, see THIRD_PARTY_LICENSES.md);
//               <meta name="src-hash" content="<SRC_HASH>"> — the version of the whole module set;
//               the entry script <script type="module" src="./src/client/main.js?v=<hash>"> — an entry script's src is not
//               remapped by the import map, so its version is written into the tag itself (Phase C);
//   sw.js:      between // precache:start / // precache:end — SRC_HASH, the shell files (PRECACHE_LOCAL) and the versioned
//               module URLs (PRECACHE_SRC) the service worker installs into its "src" cache; THREE_VERSION (r<REVISION> of
//               the vendored build) and PRECACHE_THREE, the versioned vendor URLs of its three.js cache (SPEC-025 AC 1).
//               <meta http-equiv="Content-Security-Policy"> — SPEC-053 AC 8, scripts/csp.js: the SHA-256 of the inline import map and start script (they change with every module edit) and the online servers of deploy.js; the site build writes the same text into `_headers`;
// SPEC-025 AC 12: and the versions —
//   index.html: <meta name="game-version" content="<package.json version>"> (SPEC-039: no longer a module, src/version.js: a release
//               changes the shell and the worker only — no module, so the installed app downloads no code again);
//   sw.js (same block): SW_VERSION = "bebebe-<version>-b<SW_BUILD>", derived — SW_BUILD is a build counter that goes up by one
//               whenever SW_STRATEGY changes: the hash of sw.js outside its generated blocks (the cache strategy) and of the
//               shell files the src cache keeps besides index.html (the icons, the manifest). So a strategy change or a
//               redrawn icon can't ship under the old SW_VERSION, and a module- or sprite-only change keeps it.
// SPEC-013 review fix H2: src/core/build.js (CORE_BUILD) is generated too — the hash of src/core/** (itself excluded) and src/i18n.js, the files that decide the level a client
// and the Room both build from a world and a number; the client says it in its hello for logs. Since SPEC-060 it no longer decides who may play: the Room compares COMPAT.version (src/core/compat.js); CORE_BUILD decides whether the release train deploys the server (scripts/release-scope.js) and is in /health.
// A test (tests/pwa.spec.js) fails when the committed hashes, import map or SRC_HASH do not match the files: rerun this.
//   node scripts/precache.js [--check]
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { SITE } = require("./site.js");
const csp = require("./csp.js");
const { flag } = require("./cli");

const ROOT = path.resolve(__dirname, "..");
const INDEX = path.join(ROOT, "index.html"), SW = path.join(ROOT, "sw.js"), BUILD = path.join(ROOT, "src", "core", "build.js"), DEPLOY = path.join(ROOT, "src", "core", "deploy.js");
const MARK = ["// precache:start", "// precache:end"];
const NL = "\n";
const ENTRY = "./src/client/main.js";
const ENTRY_RE = /<script type="module" src="\.\/src\/client\/main\.js(?:\?v=[0-9a-f]*)?"><\/script>/;
const THREE_DIR = "vendor/three";
const THREE_ENTRY = "./vendor/three/three.module.js";
const SW_BLOCKS = [MARK, ["// assets:start", "// assets:end"], ["// audio:start", "// audio:end"]];   // generated: not part of the cache strategy
const TEXT_SHELL = /\.(svg|webmanifest|json)$/;
const hashOf = text => crypto.createHash("sha256").update(text).digest("hex").slice(0, 10);
// a module's hash: of its text with LF line ends (a Windows checkout with CRLF gives the same hash as CI and Pages)
const fileHash = f => hashOf(fs.readFileSync(f, "utf8").split("\r\n").join(NL));
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const rel = f => "./" + path.relative(ROOT, f).replace(/\\/g, "/");

// the core fingerprint: src/core/**.js (not build.js itself, and not deploy.js: SPEC-014 — the deployment settings: origins, server addresses, the protocol table; changing them must not make every client
// and the Room refuse each other) and src/i18n.js, each file's LF text hash, by posix path
function coreFiles() {
  const files = [...walk(path.join(ROOT, "src", "core")).filter(f => f.endsWith(".js") && f !== BUILD && f !== DEPLOY), path.join(ROOT, "src", "i18n.js")];
  return files.map(f => ({ url: rel(f), hash: fileHash(f) })).sort((x, y) => (x.url < y.url ? -1 : x.url > y.url ? 1 : 0));
}
const coreHashOf = list => hashOf(list.map(f => `${f.url} ${f.hash}`).join(NL));
const coreBuild = () => coreHashOf(coreFiles());
const buildText = () => `// GENERATED by npm run precache (scripts/precache.js) — never edit. The fingerprint of the files that decide a level (src/core/**, src/i18n.js; this file and deploy.js excluded): a client sends it in its
// hello (for the Room's logs only) and /health reports; the release train deploys the server when it changes (scripts/release-scope.js). Who may play online is decided by COMPAT.version
// (src/core/compat.js, SPEC-060), not by this.
export const CORE_BUILD = "${coreBuild()}";
`;

// The site's files by role: the shell (index.html, the manifest, the icons), the ES modules (every src/**/*.js; not
// src/package.json, which only tells Node the files are modules) and the vendored three.js (vendor/three/*.js, SPEC-025;
// its licence file ships with the site but is not cached). sw.js is the worker itself, assets/ has its own list (npm run
// assets), so neither is here.
function lists() {
  const shell = ["./"], modules = [], three = [], shellFiles = [];
  for (const e of SITE) {
    const p = path.join(ROOT, e);
    if (e === "sw.js" || e === "assets") continue;
    if (e === "vendor") {
      for (const f of walk(p).sort()) if (f.endsWith(".js")) three.push({ url: rel(f), hash: fileHash(f) });
      continue;
    }
    const files = fs.statSync(p).isDirectory() ? walk(p).sort() : [p];
    for (const f of files) {
      if (e === "src") { if (f.endsWith(".js")) modules.push({ url: rel(f), hash: fileHash(f) }); }
      else { shell.push(rel(f)); if (e !== "index.html") shellFiles.push(`${rel(f)} ${shellFileHash(f)}`); }
    }
  }
  modules.sort((x, y) => (x.url < y.url ? -1 : x.url > y.url ? 1 : 0));   // by posix path, the same on every system
  shell.sort((x, y) => (x === "./" ? -1 : y === "./" ? 1 : x < y ? -1 : x > y ? 1 : 0));
  const srcHash = hashOf(modules.map(m => `${m.url} ${m.hash}`).join(NL));
  const shellHash = hashOf(shellFiles.sort().join(NL));
  return { shell, modules, srcHash, three, threeVersion: threeVersion(), version: gameVersion(), shellHash };
}
// a cached shell file's hash: text with LF line ends, binary (the png icons) as bytes
const shellFileHash = f => (TEXT_SHELL.test(f) ? fileHash(f) : crypto.createHash("sha256").update(fs.readFileSync(f)).digest("hex").slice(0, 10));
// SPEC-025 AC 12: the game version (package.json "version", semver)
function gameVersion() {
  const v = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).version;
  if (!/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v || "")) throw new Error(`package.json: version "${v}" is not semver`);
  return v;
}
// the cache strategy of a sw.js text: everything outside its generated blocks
function strategyText(sw) {
  let out = sw;
  for (const [a, b] of SW_BLOCKS) {
    const i = out.indexOf(a), j = out.indexOf(b);
    if (i >= 0 && j > i) out = out.slice(0, out.indexOf(NL, i) + 1) + out.slice(j);
  }
  return out;
}
// the version of the vendored build: "r" + three.js REVISION (in three.core.js); its cache is named by it (sw.js)
function threeVersion() {
  const core = path.join(ROOT, THREE_DIR, "three.core.js");
  const m = fs.existsSync(core) && fs.readFileSync(core, "utf8").match(/\bREVISION\s*=\s*"(\d+)"/);
  if (!m) throw new Error(`${THREE_DIR}/three.core.js: no REVISION`);
  return "r" + m[1];
}

const arrayLines = (items, indent) => {
  const out = []; let cur = "";
  for (const it of items.map(x => JSON.stringify(x))) {
    if (cur && (indent + cur + it).length > 118) { out.push(indent + cur.trimEnd()); cur = ""; }
    cur += it + ", ";
  }
  if (cur) out.push(indent + cur.slice(0, -2));
  return out.join(NL);
};

// index.html with the import map and the src-hash meta for these modules (and the vendored three.js)
function writeIndex(html, { modules, srcHash, three, version }) {
  const re = /<script type="importmap">([\s\S]*?)<\/script>/;
  if (!re.test(html)) throw new Error("index.html: no <script type=\"importmap\">");
  if (!three.some(x => x.url === THREE_ENTRY)) throw new Error(`${THREE_ENTRY} is missing`);
  const entries = [...three.map(x => [x.url === THREE_ENTRY ? "three" : x.url, `${x.url}?v=${x.hash}`]), ...modules.map(x => [x.url, `${x.url}?v=${x.hash}`])];
  const map = "<script type=\"importmap\">" + NL + "{ \"imports\": {" + NL +
    entries.map(([k, v], i) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}${i < entries.length - 1 ? "," : ""}`).join(NL) + NL + "} }" + NL + "</script>";
  html = html.replace(re, map);
  const entry = modules.find(x => x.url === ENTRY);
  if (entry) {
    if (!ENTRY_RE.test(html)) throw new Error(`index.html: no <script type="module" src="${ENTRY}"> entry script`);
    html = html.replace(ENTRY_RE, `<script type="module" src="${ENTRY}?v=${entry.hash}"></script>`);
  }
  const meta = `<meta name="src-hash" content="${srcHash}">`;
  if (/<meta name="src-hash" content="[^"]*">/.test(html)) html = html.replace(/<meta name="src-hash" content="[^"]*">/, meta);
  else html = html.replace(/(<meta name="theme-color"[^>]*>)/, `$1${NL}${meta}`);
  // SPEC-039: the game version, shown on the grown-ups page and kept in the error log as <version>+<src-hash> (errors.js buildVersion)
  const ver = `<meta name="game-version" content="${version}">`;
  html = /<meta name="game-version" content="[^"]*">/.test(html) ? html.replace(/<meta name="game-version" content="[^"]*">/, ver) : html.replace(/(<meta name="src-hash"[^>]*>)/, `$1${NL}${ver}`);
  // SPEC-053 AC 8: the Content Security Policy (meta tag) — the hashes of the inline scripts (the import map above changes with every module) and the servers of src/core/deploy.js; scripts/csp.js
  return csp.writeMeta(html);
}

function writeSw(sw, { shell, modules, srcHash, three, threeVersion: tv, version, shellHash }) {
  const a = sw.indexOf(MARK[0]), b = sw.indexOf(MARK[1]);
  if (a < 0 || b < a) throw new Error(`sw.js: markers ${MARK[0]} … ${MARK[1]} not found`);
  // SPEC-025 AC 12: the build counter goes up when the strategy (or a cached shell file) changed since the block was written;
  // the first run continues the hand-bumped "bebebe-v<N>"
  const strategy = hashOf(strategyText(sw) + NL + shellHash);
  const oldStrategy = (sw.match(/const SW_STRATEGY = "([0-9a-f]+)";/) || [])[1];
  const oldBuild = Number((sw.match(/const SW_BUILD = (\d+);/) || sw.match(/const SW_VERSION = "bebebe-v(\d+)";/) || [0, 0])[1]);
  const build = oldStrategy === strategy ? oldBuild : oldBuild + 1;
  const block = [`const SW_BUILD = ${build};`, `const SW_STRATEGY = "${strategy}";`, `const SW_VERSION = "bebebe-${version}-b${build}";`,
    `const SRC_HASH = "${srcHash}";`, "const PRECACHE_LOCAL = [", arrayLines(shell, "  "), "];",
    "const PRECACHE_SRC = [", arrayLines(modules.map(x => `${x.url}?v=${x.hash}`), "  "), "];",
    `const THREE_VERSION = "${tv}";`, "const PRECACHE_THREE = [", arrayLines(three.map(x => `${x.url}?v=${x.hash}`), "  "), "];"].join(NL);
  return sw.slice(0, sw.indexOf(NL, a) + 1) + block + NL + sw.slice(b);
}

// what the files should be now (LF); the caller keeps a file's line ends
function expected() {
  const lf = f => (fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\r\n").join(NL) : ""), L = lists();
  return { lists: L, index: writeIndex(lf(INDEX), L), sw: writeSw(lf(SW), L) };
}

function run({ check = false } = {}) {
  const stale = [], wantBuild = buildText(), haveBuild = fs.existsSync(BUILD) ? fs.readFileSync(BUILD, "utf8").split("\r\n").join(NL) : "";
  if (haveBuild !== wantBuild) { stale.push("build.js"); if (!check) fs.writeFileSync(BUILD, wantBuild); }   // first: the module hashes below include it
  const e = expected();
  for (const [file, next] of [[INDEX, e.index], [SW, e.sw]]) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "", eol = text.includes("\r\n") ? "\r\n" : NL;
    if (text.split("\r\n").join(NL) === next) continue;
    stale.push(path.basename(file));
    if (!check) fs.writeFileSync(file, next.split(NL).join(eol));
  }
  return { stale, srcHash: e.lists.srcHash, modules: e.lists.modules.length };
}

module.exports = { coreFiles, coreHashOf, coreBuild, lists, expected, run, writeIndex, writeSw, hashOf, fileHash, threeVersion, gameVersion, strategyText, MARK, ENTRY, THREE_ENTRY };

if (require.main === module) {
  const check = flag("--check");
  const r = run({ check });
  if (check && r.stale.length) { console.error(`precache: ${r.stale.join(", ")} out of date — run npm run precache`); process.exit(1); }
  console.log(`precache: ${r.modules} modules, SRC_HASH ${r.srcHash}${r.stale.length ? (check ? "" : " — wrote " + r.stale.join(", ")) : " — up to date"}`);
}
