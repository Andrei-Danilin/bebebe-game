// SPEC-053 AC 8: the site's Content Security Policy, generated — never typed by hand. ONE policy text, written twice: into index.html as <meta http-equiv="Content-Security-Policy"> (by
// `npm run precache`, scripts/precache.js writeIndex, so the hashes below are never stale) and into the `_headers` file the site build writes (scripts/site.js, for "/" and "/index.html").
//   default-src 'self'            nothing is loaded from another host: no CDN, no font, no analytics (the game runs offline from the first launch, SPEC-025)
//   script-src 'self' + a SHA-256 for each INLINE script of index.html: the import map (it changes with every module edit, so the hash is recomputed by precache) and the small
//                                 non-module start script (SPEC-025's error card). No 'unsafe-inline', no 'unsafe-eval'.
//   style-src 'self' + the SHA-256 of the one inline <style> (the style attribute and element.style from script are separate: the game sets styles through the CSSOM, which a CSP never blocks)
//   connect-src 'self' + every online server of CFG.ONLINE.SERVERS (src/core/deploy.js): its wss:// base (the room socket) and the https:// one of the same host (/health, /rooms) — so a new server
//                                 added to DEPLOY is allowed by the next precache, and nothing else can be contacted by the page
//   img-src 'self', media-src 'self' data: (the empty wav that unlocks the audio elements, music.js), font-src / worker-src / manifest-src 'self', object-src 'none', base-uri and form-action 'self'.
// `frame-ancestors`, `report-uri` and `sandbox` are ignored in a meta tag, so they are left out: the two copies are the same text (tests/csp.spec.js compares them).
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

let cached = null;
/** the online servers of src/core/deploy.js: [{ base: "wss://host", health: "https://host/health", ... }] (serverUrls of each CFG.ONLINE.SERVERS value) */
function deployServers() {
  if (cached) return cached;
  const code = `import { DEPLOY, serverUrls } from ${JSON.stringify(DEPLOY_URL)}; console.log(JSON.stringify(Object.values(DEPLOY.ONLINE.SERVERS).map(serverUrls)));`;
  cached = JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", code], { encoding: "utf8" }));
  return cached;
}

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

module.exports = { policy, writeMeta, metaPolicy, metaTag, cspHash, inlineParts, connectOrigins, deployServers };
