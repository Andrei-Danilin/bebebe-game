// SPEC-053 AC 8: the site's Content Security Policy, generated — never typed by hand. ONE policy text, written twice: into index.html as <meta http-equiv="Content-Security-Policy"> (by
// `npm run precache`, scripts/precache.js writeIndex, so the hashes below are never stale) and into the `_headers` file the site build writes (scripts/site.js, for "/" and "/index.html").
//   default-src 'self'            nothing is loaded from another host: no CDN, no font, no analytics (the game runs offline from the first launch, SPEC-025)
//   script-src 'self' + a SHA-256 for each INLINE script of index.html: the import map (it changes with every module edit, so the hash is recomputed by precache) and the small
//                                 non-module start script (SPEC-025's error card). No 'unsafe-inline', no 'unsafe-eval'.
//   style-src 'self' + the SHA-256 of the one inline <style> (the style attribute and element.style from script are separate: the game sets styles through the CSSOM, which a CSP never blocks)
//   connect-src 'self' + every online server of CFG.ONLINE.SERVERS (src/core/deploy.js): its wss:// base (the room socket) and the https:// one of the same host (/health, /rooms) — so a new server
//                                 added to DEPLOY is allowed by the next precache, and nothing else can be contacted by the page
//   img-src 'self', media-src 'self' data: (the empty wav that unlocks the audio elements, music.js), font-src / worker-src / manifest-src 'self', object-src 'none', base-uri and form-action 'self'.
// `frame-ancestors`, `report-uri` and `sandbox` are ignored in a meta tag, so the meta tag leaves them out.
// WHY LOCAL IS META-ONLY (Andrei, 2026-11-30): the META policy keeps ws://localhost:8787 and http://localhost:8787 (the `local` server of CFG.ONLINE.SERVERS), because the dev server (`npm run serve`) sends no
// `_headers`, so there the meta tag is the only policy and `?server=local` must work. The HEADER policy (`headerPolicy`, written into `_headers` by the site build) drops every local source and adds
// `frame-ancestors 'none'`. The browser enforces both at once (a page under two policies must pass both), so the LIVE site, which has both, can never reach localhost; a dev page has only the meta.
// SPEC-090: the same holds for staging: the header policy keeps only the production server in connect-src (the live page ignores ?server=, native.js debugSearch), the meta policy keeps every server.
// SPEC-054: the app has no headers, so its meta policy is the only one there: scripts/app-web.js writes it into app-web/index.html with the local sources stripped and the site's origin added to connect-src (appPolicy; SPEC-061: the manifest of the game updates), the dev server's door shut.
// Node built-ins only (precache runs in the core CI job without npm ci); deploy.js is an ES module, read through a short child process so precache stays synchronous.
const crypto = require("crypto");
const path = require("path");
const { execFileSync } = require("child_process");
const { pathToFileURL } = require("url");

const ROOT = path.resolve(__dirname, "..");
const DEPLOY_URL = pathToFileURL(path.join(ROOT, "src", "core", "deploy.js")).href;
const META_RE = /<meta http-equiv="Content-Security-Policy" content="[^"]*">/;

/** 'sha256-<base64>' of a script's or style's text (what the browser hashes: the text with LF line ends) */
const cspHash = text => `'sha256-${crypto.createHash("sha256").update(String(text).replace(/\r\n/g, "\n")).digest("base64")}'`;

/** the text of every inline <script> (no src) and every <style> of an html string */
function inlineParts(html) {
  const scripts = [...html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  const styles = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map(m => m[1]);
  return { scripts, styles };
}

/** runs an ES module snippet in a short child Node and parses the JSON it prints (src/ is ES modules; these scripts are synchronous CommonJS): the one way scripts and tests read the game's data */
const esmJson = code => JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" }));

let cached = null;
/** what src/core/deploy.js says: { servers: [{ base: "wss://host", health: "https://host/health", ... }] (serverUrls of each CFG.ONLINE.SERVERS value), prod: the production server's serverUrls, site: the site's origin (SHARE_BASE) } */
function deployFacts() {
  if (cached) return cached;
  const code = `import { DEPLOY, serverUrls } from ${JSON.stringify(DEPLOY_URL)}; console.log(JSON.stringify({ servers: Object.values(DEPLOY.ONLINE.SERVERS).map(serverUrls), prod: serverUrls(DEPLOY.ONLINE.SERVERS.prod), site: new URL(DEPLOY.ONLINE.SHARE_BASE).origin }));`;
  cached = esmJson(code);
  return cached;
}
const deployServers = () => deployFacts().servers;

/** the connect-src origins of a server list: the socket's (wss:// or ws://) and the http(s):// one of the same host and port, in the list's order, once each */
function connectOrigins(servers) {
  const out = [];
  for (const s of servers) {
    if (!s.base) continue;
    const u = new URL(s.base.replace(/^ws/, "http"));
    for (const o of [`${u.protocol === "https:" ? "wss" : "ws"}://${u.host}`, u.origin]) if (!out.includes(o)) out.push(o);
  }
  return out;
}

/**
 * The policy text for an index.html string.
 * @param {string} html
 * @param {{ base: string }[]} [servers]
 */
function policy(html, servers = deployServers()) {
  const { scripts, styles } = inlineParts(html);
  if (!scripts.length) throw new Error("csp: index.html has no inline script (the import map): nothing to hash");
  const dirs = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", ...scripts.map(cspHash)]],
    ["style-src", ["'self'", ...styles.map(cspHash)]],
    ["img-src", ["'self'"]],
    ["media-src", ["'self'", "data:"]],
    ["font-src", ["'self'"]],
    ["connect-src", ["'self'", ...connectOrigins(servers)]],
    ["worker-src", ["'self'"]],
    ["manifest-src", ["'self'"]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
  ];
  return dirs.map(([k, v]) => `${k} ${v.join(" ")}`).join("; ");
}

/**
 * SPEC-086: the policy of a static page with no script (the privacy page): nothing is loaded and nothing runs but its one inline <style>, allowed by its hash. Its header form is headerPolicy(meta) (adds frame-ancestors).
 * @param {string} html
 */
function pagePolicy(html) {
  const { scripts, styles } = inlineParts(html);
  if (scripts.length) throw new Error("csp: a static page has no inline script");
  return ["default-src 'none'", ...(styles.length ? [`style-src ${styles.map(cspHash).join(" ")}`] : []), "base-uri 'none'", "form-action 'none'"].join("; ");
}

/** is this connect-src source a local one (the dev server of `?server=local`) */
const isLocalSource = src => { try { const h = new URL(src.replace(/^ws/, "http")).hostname; return h === "localhost" || h === "127.0.0.1" || h === "[::1]"; } catch { return false; } };

/**
 * The policy with the sources of connect-src that `keep` says yes to (the inline hashes and every other directive unchanged).
 * @param {string} meta @param {(src: string) => boolean} keep
 */
const filterConnect = (meta, keep) => meta.split("; ").map(d => {
  const [name, ...vals] = d.split(" ");
  return name === "connect-src" ? [name, ...vals.filter(keep)].join(" ") : d;
}).join("; ");

/** the meta policy without the local sources of connect-src */
const stripLocal = meta => filterConnect(meta, v => !isLocalSource(v));

/**
 * SPEC-061: the app's meta policy — no local sources, and the site's origin joins connect-src: the app (https://localhost) fetches the manifest of the game updates from the site (the zip is fetched
 * by the updater plugin natively, no CSP). The site's own policy is not changed: there the site is 'self'.
 * @param {string} meta @param {string} [site] the site's origin
 */
const appPolicy = (meta, site = deployFacts().site) => stripLocal(meta).split("; ").map(d => (d.startsWith("connect-src ") ? `${d} ${site}` : d)).join("; ");

/**
 * The policy of the `_headers` file, made from the meta policy: connect-src keeps 'self' and the production server only (SPEC-090: the local and staging servers are for the dev server and the tests, which have the meta
 * policy alone; the live page ignores ?server= anyway), plus `frame-ancestors 'none'` (the one directive a meta tag cannot carry).
 * @param {string} meta
 */
const headerPolicy = meta => {
  const prod = connectOrigins([deployFacts().prod]);
  return `${filterConnect(meta, v => v === "'self'" || prod.includes(v))}; frame-ancestors 'none'`;
};

/** the policy of the `/*` block of `_headers` (every path, so the worker and the manifest too): no plugin, no <base> hijack, no framing. It is combined with the shell's full policy, never in its place */
const baseHeaderPolicy = () => "object-src 'none'; base-uri 'self'; frame-ancestors 'none'";

const metaTag = p => `<meta http-equiv="Content-Security-Policy" content="${p}">`;

/** index.html with the CSP meta for its own inline scripts (replaces the old one, else goes right after <meta charset>, before any script) */
function writeMeta(html, servers) {
  const without = html.replace(META_RE, "");
  const tag = metaTag(policy(without, servers));
  if (META_RE.test(html)) return html.replace(META_RE, tag);
  const charset = /<meta charset="[^"]*">/;
  if (!charset.test(html)) throw new Error("csp: index.html has no <meta charset> to put the policy after");
  return html.replace(charset, m => `${m}\n${tag}`);
}

/** the policy an index.html carries in its meta tag (null when it has none) */
const metaPolicy = html => { const m = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/.exec(html); return m ? m[1] : null; };

module.exports = { esmJson, pagePolicy, appPolicy, stripLocal, headerPolicy, baseHeaderPolicy, isLocalSource, policy, writeMeta, metaPolicy, metaTag, cspHash, inlineParts, connectOrigins, deployServers };
