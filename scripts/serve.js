// Tiny static server for the game, the tests and the scripts (Node built-ins only).
// Serves the repo root on http://localhost:$PORT (default 8123) with the MIME types the PWA needs.
//   node scripts/serve.js        → then open http://localhost:8123/
// Tests may also require() it: makeServer({ override, root }) where override(urlPath) returns a body
// (string) or { status, body } to serve instead of the file, or null; root (default: the repo root) is the folder served;
// SPEC-014: redirects (path → target, answered 307) mimics a host that redirects /index.html to /.
// SPEC-014 AC 10: prefix ("/some/sub/path/") serves the root under that sub-path only (anything outside it is a 404), as a host with the game in a folder does.
// SPEC-011 AC 8b: startServer({ root }) → { base, close } listens on a free port — scripts/balance.js and scripts/perf.js
// open the game over http with it.
const http = require("http");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".json": "application/json",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".mp3": "audio/mpeg"
};

// SPEC-011 review: every response says which tree it serves (X-Bebebe-Root: a short hash of the served folder), so the test
// run can refuse a server it reuses on the port that serves another checkout (tests/global-setup.js)
const rootIdOf = root => crypto.createHash("sha1").update(process.platform === "win32" ? path.resolve(root).toLowerCase() : path.resolve(root)).digest("hex").slice(0, 12);

function makeServer({ override = null, root = ROOT, prefix = "", redirects = null } = {}) {
  root = path.resolve(root);
  const rootId = rootIdOf(root);
  return http.createServer((req, res) => {
    res.setHeader("X-Bebebe-Root", rootId);
    let rel;
    try { rel = decodeURIComponent(new URL(req.url, "http://localhost").pathname); } catch (e) { rel = "/"; }
    // SPEC-014: redirects { "/index.html": "/" } → a 307 with Location, as Cloudflare's static assets answer /index.html (the service worker has to cope: tests/pwa.spec.js, scripts/live-smoke.js)
    if (redirects && Object.hasOwn(redirects, rel)) { res.writeHead(307, { Location: redirects[rel], "Cache-Control": "no-cache" }); res.end(); return; }
    if (prefix) {
      if (!rel.startsWith(prefix) && rel + "/" !== prefix) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("not found"); return; }
      rel = "/" + rel.slice(prefix.length);
    }
    if (rel.endsWith("/")) rel += "index.html";
    const asked = path.join(root, path.normalize(rel));
    // never leave the served root
    if (asked !== root && !asked.startsWith(root + path.sep)) { res.writeHead(403); res.end("forbidden"); return; }
    // SPEC-086: /privacy is privacy.html, as the site Worker answers a path with no extension (its assets handling)
    const file = !path.extname(asked) && fs.existsSync(asked + ".html") ? asked + ".html" : asked;
    const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
    const o = override ? override(rel) : null;
    if (o != null) {
      const { status = 200, body = "" } = typeof o === "string" ? { body: o } : o;
      res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-cache" });
      res.end(req.method === "HEAD" ? undefined : body);
      return;
    }
    fs.stat(file, (err, st) => {
      // SPEC-072: version.txt exists only in the built site (npm run site -- --stamp); the client's site probe asks for it, so a checkout answers "dev" like the real site answers (a 404 is a console error to the tests)
      if ((err || !st.isFile()) && rel === "/version.txt") { res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-cache" }); res.end(req.method === "HEAD" ? undefined : "dev\n"); return; }
      if (err || !st.isFile()) { res.writeHead(404, { "Content-Type": "text/plain" }); res.end("not found"); return; }
      // SPEC-047: byte ranges, as every real host answers them — an audio element seeks and streams with them
      const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
      if (m && (m[1] || m[2])) {
        const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2])), end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
        if (start > end || start >= st.size) { res.writeHead(416, { "Content-Range": "bytes */" + st.size }); res.end(); return; }
        res.writeHead(206, { "Content-Type": type, "Content-Length": end - start + 1, "Content-Range": `bytes ${start}-${end}/${st.size}`, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" });
        if (req.method === "HEAD") { res.end(); return; }
        fs.createReadStream(file, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, { "Content-Type": type, "Content-Length": st.size, "Accept-Ranges": "bytes", "Cache-Control": "no-cache" });
      if (req.method === "HEAD") { res.end(); return; }
      fs.createReadStream(file).pipe(res);
    });
  });
}

// Starts a server on a free port; base = its URL with a trailing slash
function startServer(opts = {}) {
  const server = makeServer(opts);
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, () => resolve({
      server, base: `http://localhost:${server.address().port}${opts.prefix || "/"}`,
      close: () => new Promise(done => { server.close(() => done()); server.closeAllConnections(); })
    }));
  });
}

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 8123;
  makeServer().listen(PORT, () => console.log(`bebebe-game: http://localhost:${PORT}/`));
}

module.exports = { makeServer, startServer, rootIdOf, ROOT, TYPES };
