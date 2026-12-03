// SPEC-061 AC 1 / 2: the app's bundle on the site Worker — the `_headers` lines of /app/, the app's CSP (connect-src gets the site's origin), the farewell build with no /app/, and the live smoke's bundle check
// (checkBundle) against a fake site with a throwaway key made in memory. No network, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { signedText } from "../../src/client/app-manifest.js";
import { CFG } from "../../src/core/config.js";

const require = createRequire(import.meta.url);
const { headersFile, appOrigin, buildSite } = require("../../scripts/site.js");
const csp = require("../../scripts/csp.js");
const { checkBundle } = require("../../scripts/live-smoke.js");
const { newKeyPair } = require("../../scripts/app-key.js");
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

test("the app's CSP: connect-src = the page's own without localhost, plus the site's origin; the site's own policy does not get it", () => {
  const source = csp.metaPolicy(read("index.html")), site = new URL(CFG.ONLINE.SHARE_BASE).origin;
  const connect = p => p.split("; ").find(d => d.startsWith("connect-src ")).split(" ").slice(1);
  const app = connect(csp.appPolicy(source));
  assert.ok(app.includes(site), "the manifest can be fetched");
  assert.ok(!app.some(csp.isLocalSource), "no dev server");
  assert.deepEqual(app.filter(s => s !== site), connect(csp.headerPolicy(source)), "otherwise the site's header policy, source for source");
  assert.ok(!connect(csp.headerPolicy(source)).includes(site), "the site's own CSP is unchanged ('self' is the site there)");
  assert.equal(csp.appPolicy(source, "https://other.test").includes("https://other.test"), true);
  assert.equal(csp.appPolicy(source).split("; ").filter(d => !d.startsWith("connect-src")).join("; "), csp.stripLocal(source).split("; ").filter(d => !d.startsWith("connect-src")).join("; "), "every other directive unchanged");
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
const pair = newKeyPair();
const SHA = "0123456789abcdef0123456789abcdef01234567", URL_BASE = "https://site.test/";
const ZIP = Buffer.from("zip bytes");
const sha256 = b => crypto.createHash("sha256").update(b).digest("hex");
const manifest = (extra = {}, key = pair.privateKey) => {
  const f = { version: SHA, srcHash: "abc", compat: 1, minNative: 1, built: 5, url: `${URL_BASE}app/app-bundle-${SHA}.zip`, sha256: sha256(ZIP), ...extra };
  const sig = crypto.sign("sha256", Buffer.from(signedText(f)), { key: crypto.createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" }), dsaEncoding: "ieee-p1363" }).toString("base64");
  return { ...f, sig };
};
const ok = { "cache-control": "no-cache", "access-control-allow-origin": "https://localhost" }, zipHeaders = { "cache-control": "public, max-age=31536000, immutable" };
/** a fake site: path → { body, headers, status } */
const fakeFetch = files => async u => {
  const f = files[new URL(u).pathname];
  return { ok: !!f && (f.status ?? 200) < 400, status: f ? f.status ?? 200 : 404, headers: new Headers(f?.headers), text: async () => f.body, arrayBuffer: async () => new Uint8Array(f.body).buffer };
};
const site = (m = manifest(), over = {}) => ({ "/app/app-update.json": { body: JSON.stringify(m), headers: ok }, [new URL(m.url).pathname]: { body: ZIP, headers: zipHeaders }, ...over });
const run = (files, opts = {}) => checkBundle({ url: URL_BASE, expect: SHA, fetchFn: fakeFetch(files), publicKey: pair.publicKey, ...opts });

test("checkBundle: a good live bundle passes — the manifest names this commit, the zip's sha256 matches, the headers are the app's, the signature verifies", async () => {
  const r = await run(site());
  assert.deepEqual(r.problems, []);
  assert.equal(r.lines.length, 3, "the manifest, the hash, the signature");
});

test("checkBundle: another commit, a wrong zip hash, a missing manifest or zip, cacheable files, a wrong CORS origin and a bad signature each fail", async () => {
  assert.match((await run(site(manifest({ version: "f".repeat(40) })))).problems[0], /names f{40}, not 0123/);
  assert.match((await run(site(manifest({ sha256: sha256("other") })))).problems.join(), /sha256 is .* the manifest says/);
  assert.match((await run({})).problems[0], /HTTP 404/);
  const m = manifest();
  assert.match((await run(site(m, { [new URL(m.url).pathname]: { status: 404 } }))).problems.join(), /HTTP 404/);
  assert.match((await run(site(m, { "/app/app-update.json": { body: JSON.stringify(m), headers: { ...ok, "cache-control": "max-age=600" } } }))).problems.join(), /cacheable/);
  assert.match((await run(site(m, { "/app/app-update.json": { body: JSON.stringify(m), headers: { ...ok, "access-control-allow-origin": "*" } } }))).problems.join(), /Allow-Origin/);
  assert.match((await run(site(m, { [new URL(m.url).pathname]: { body: ZIP, headers: { "cache-control": "no-cache" } } }))).problems.join(), /not immutable/);
  assert.match((await run(site(manifest({}, newKeyPair().privateKey)))).problems.join(), /signature does not verify/);
  assert.match((await run(site(manifest({}), { "/app/app-update.json": { body: "<html>", headers: ok } }))).problems[0], /not a manifest/);
});

test("checkBundle: an empty public key is a problem (the app would refuse every manifest), and the hash is still checked; a signed rollback names the older tag", async () => {
  const noKey = await run(site(), { publicKey: "" });
  assert.deepEqual(noKey.problems, ["CFG.APP_UPDATE.PUBLIC_KEY is empty: the app would refuse every manifest"]);
  assert.deepEqual(noKey.warnings, [], "nothing is skipped with a note any more");
  assert.match((await run(site(manifest({ sha256: sha256("other") })), { publicKey: "" })).problems.join(), /sha256/, "the hash is still checked");
  const back = manifest({ version: "a".repeat(40), rollback: true });
  const r = await run({ ...site(back) });
  assert.deepEqual(r.problems, []);
  assert.match(r.lines[0], /rollback/);
});
