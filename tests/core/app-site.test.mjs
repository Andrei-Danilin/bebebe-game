// SPEC-061 AC 1 / 2: the app's bundle on the site Worker — the `_headers` lines of /app/, the app's CSP (connect-src gets the site's origin), the farewell build with no /app/, and the live smoke's bundle check
// (checkBundle) against a fake site with a throwaway key made in memory. No network, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { CFG } from "../../src/core/config.js";
import { BASE, manifest, newKeyPair, pair } from "./app-fixtures.mjs";

const require = createRequire(import.meta.url);
const { headersFile, appOrigin, buildSite } = require("../../scripts/site.js");
const csp = require("../../scripts/csp.js");
const { checkBundle } = require("../../scripts/live-smoke.js");
const { MANIFEST_NAME, zipName } = require("../../scripts/app-bundle.js");
const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

const block = (text, p) => text.split("\n\n").find(b => b.split("\n")[0] === p);

test("_headers: the manifest is revalidated, a zip is immutable, /app/ is readable by the app's origin only (capacitor.config.json's, not typed twice)", () => {
  const h = headersFile(csp.metaPolicy(read("index.html")));
  const server = JSON.parse(read("capacitor.config.json")).server;
  assert.equal(appOrigin(), `${server.androidScheme}://${server.hostname}`);
  assert.equal(appOrigin(), "https://localhost");
  assert.match(block(h, "/app/*"), /^\/app\/\*\n {2}Access-Control-Allow-Origin: https:\/\/localhost\n?$/);
  assert.match(block(h, "/app/app-update.json"), /^\/app\/app-update\.json\n {2}Cache-Control: no-cache\n?$/);
  assert.match(block(h, "/app/app-bundle-*"), /^\/app\/app-bundle-\*\n {2}Cache-Control: public, max-age=31536000, immutable\n?$/);
  assert.equal((h.match(/Access-Control-Allow-Origin/g) || []).length, 1, "one CORS line, and it is not a wildcard");
  assert.ok(!/Allow-Origin: \*/.test(h));
  assert.match(block(h, "/*"), /Content-Security-Policy/, "the site's own policy block is still there");
});

test("the app's CSP: connect-src = the site's header policy's (self and the production server only), plus the site's origin; the site's own policy does not get it", () => {
  const source = csp.metaPolicy(read("index.html")), site = new URL(CFG.ONLINE.SHARE_BASE).origin;
  const connect = p => p.split("; ").find(d => d.startsWith("connect-src ")).split(" ").slice(1);
  const app = connect(csp.appPolicy(source));
  assert.ok(app.includes(site), "the manifest can be fetched");
  assert.ok(!app.some(s => /localhost|127\.0\.0\.1|\[::1\]|staging/.test(s)), "no dev server, no staging server");
  assert.deepEqual(app.filter(s => s !== site), connect(csp.headerPolicy(source)), "otherwise the site's header policy, source for source");
  assert.ok(!connect(csp.headerPolicy(source)).includes(site), "the site's own CSP is unchanged ('self' is the site there)");
  assert.equal(csp.appPolicy(source, "https://other.test").includes("https://other.test"), true);
  assert.equal(csp.appPolicy(source).split("; ").filter(d => !d.startsWith("connect-src")).join("; "), csp.headerPolicy(source).split("; ").filter(d => !d.startsWith("connect-src") && !d.startsWith("frame-ancestors")).join("; "), "every other directive unchanged");
});

test("the farewell build has no /app/ and no bundle headers", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "farewell-app-"));
  try {
    buildSite({ out: path.join(tmp, "f"), farewell: await require("../../scripts/farewell.js").farewellInputs() });
    assert.ok(!fs.existsSync(path.join(tmp, "f", "app")));
    assert.ok(!fs.existsSync(path.join(tmp, "f", "_headers")), "the farewell build has no _headers");
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});

// ----- checkBundle -----
const SHA = "0123456789abcdef0123456789abcdef01234567";
const ZIP = Buffer.from("zip bytes");
const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
const zipUrl = (version, suffix = "") => `${BASE}${zipName(version, suffix)}`;
const live = (extra = {}, key) => manifest({ version: SHA, sha256: sha256(ZIP), url: zipUrl(SHA), ...extra }, key);
const ok = { "cache-control": "no-cache", "access-control-allow-origin": "https://localhost" }, zipHeaders = { "cache-control": "public, max-age=31536000, immutable" };
const PATH = new URL(BASE).pathname;
/** a fake site: path → { body, headers, status } */
const fakeFetch = files => async u => {
  const f = files[new URL(u).pathname];
  return { ok: !!f && (f.status ?? 200) < 400, status: f ? f.status ?? 200 : 404, headers: new Headers(f?.headers), text: async () => f.body, arrayBuffer: async () => new Uint8Array(f.body).buffer };
};
const site = (m = live(), over = {}) => ({ [`${PATH}${MANIFEST_NAME}`]: { body: JSON.stringify(m), headers: ok }, [new URL(m.url).pathname]: { body: ZIP, headers: zipHeaders }, ...over });
const run = (files, opts = {}) => checkBundle({ url: new URL(BASE).origin + "/", expect: SHA, fetchFn: fakeFetch(files), publicKey: pair.publicKey, bundleBase: BASE, ...opts });
const manifestAt = (m, headers = ok) => ({ [`${PATH}${MANIFEST_NAME}`]: { body: JSON.stringify(m), headers } });

test("checkBundle: a good live bundle passes — the manifest names this commit, the zip's sha256 matches, the headers are the app's, the signature verifies", async () => {
  const r = await run(site());
  assert.deepEqual(r.problems, []);
  assert.equal(r.lines.length, 3, "the manifest, the hash, the signature");
});

test("checkBundle: another commit, a wrong zip hash, a missing manifest or zip, cacheable files, a wrong CORS origin and a bad signature each fail", async () => {
  assert.match((await run(site(live({ version: "f".repeat(40), url: zipUrl("f".repeat(40)) })))).problems[0], /names f{40}, not 0123/);
  assert.match((await run(site(live({ sha256: sha256("other") })))).problems.join(), /sha256 is .* the manifest says/);
  assert.match((await run({})).problems[0], /HTTP 404/);
  const m = live();
  assert.match((await run(site(m, { [new URL(m.url).pathname]: { status: 404 } }))).problems.join(), /HTTP 404/);
  assert.match((await run(site(m, manifestAt(m, { ...ok, "cache-control": "max-age=600" })))).problems.join(), /cacheable/);
  assert.match((await run(site(m, manifestAt(m, { ...ok, "access-control-allow-origin": "*" })))).problems.join(), /Allow-Origin/);
  assert.match((await run(site(m, { [new URL(m.url).pathname]: { body: ZIP, headers: { "cache-control": "no-cache" } } }))).problems.join(), /not immutable/);
  assert.match((await run(site(live({}, newKeyPair().privateKey)))).problems.join(), /signature does not verify/);
  assert.match((await run(site(m, { [`${PATH}${MANIFEST_NAME}`]: { body: "<html>", headers: ok } }))).problems[0], /not a manifest/);
});

test("checkBundle: an empty public key is a problem (the app would refuse every manifest) and the hash is still checked", async () => {
  const noKey = await run(site(), { publicKey: "" });
  assert.deepEqual(noKey.problems, ["CFG.APP_UPDATE.PUBLIC_KEY is empty: the app would refuse every manifest"]);
  assert.match((await run(site(live({ sha256: sha256("other") })), { publicKey: "" })).problems.join(), /sha256/, "the hash is still checked");
});

test("checkBundle: a rollback run (--expect-rollback) must publish that older bundle with rollback:true, and a normal run must not publish a rollback", async () => {
  const OLD = "a".repeat(40);
  const back = live({ version: OLD, url: zipUrl(OLD, "-r9"), rollback: true });
  const r = await run(site(back), { expectRollback: OLD });
  assert.deepEqual(r.problems, []);
  assert.match(r.lines[0], /a rollback/);
  assert.match((await run(site(back))).problems[0], /names a{40}, not 0123/, "a run that did not publish a rollback, and a live rollback manifest");
  assert.match((await run(site(live()), { expectRollback: OLD })).problems[0], /names 0123.*, not a{40}/);
  const flagless = live({ version: OLD, url: zipUrl(OLD, "-r9") });
  assert.match((await run(site(flagless), { expectRollback: OLD })).problems[0], /is no rollback, which this run published/);
  const sameSha = live({ rollback: true });
  assert.match((await run(site(sameSha))).problems[0], /is a rollback, which this run did not publish/);
});
