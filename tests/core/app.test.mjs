// SPEC-054 AC 1 / 2 / 3: the Android app's project files, read as text and built into a temp folder (Node only, no gradle, no Android SDK).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { CFG } from "../../src/core/config.js";

const require = createRequire(import.meta.url);
const ROOT = new URL("../../", import.meta.url);
const read = f => fs.readFileSync(new URL(f, ROOT), "utf8").replace(/\r\n/g, "\n");
const config = JSON.parse(read("capacitor.config.json"));

test("AC 1: the application id and the app name (the id is never changed after the first upload to Google Play)", () => {
  assert.equal(config.appId, "com.bebebegames.atrapar", "the application id is final since the first upload: Google Play knows the app by it");
  assert.equal(config.appName, "BeBeBe Atrapar");
  const gradle = read("android/app/build.gradle");
  assert.match(gradle, /namespace = "com\.bebebegames\.atrapar"/);
  assert.match(gradle, /applicationId "com\.bebebegames\.atrapar"/);
});

// build.gradle reads the root package.json: the semver prefix by a regex and versionCode = major × 10000 + minor × 100 + patch. The test takes both out of the file and runs them in JS, so a changed formula fails here
test("AC 1: versionCode is major × 10000 + minor × 100 + patch of package.json's version (a -dev suffix is dropped for the code), versionName is the version", () => {
  const gradle = read("android/app/build.gradle");
  const regex = /def semver = \(appVersion =~ \/(.+)\/\)/.exec(gradle), code = /^\s*versionCode (.+)$/m.exec(gradle);
  assert.ok(regex && code, "build.gradle names `semver` and `versionCode`");
  assert.match(gradle, /rootProject\.file\('\.\.\/package\.json'\)/, "one source: the root package.json");
  assert.match(gradle, /^\s*versionName appVersion$/m, "versionName is the version of package.json as it is");
  const expr = code[1].replace(/semver\.group\((\d)\)\.toInteger\(\)/g, "Number(m[$1])");
  assert.doesNotMatch(expr, /semver|toInteger/, "the formula is only groups, numbers and * +");
  const versionCode = v => new Function("m", `return ${expr};`)(new RegExp(regex[1]).exec(v));
  assert.equal(versionCode("1.0.1-dev"), 10001);
  assert.equal(versionCode("1.2.3"), 10203);
  assert.equal(versionCode("2.10.7"), 21007);
  // scripts/app-version.js (the release job and the emulator smoke check the built app against it) is the same formula
  const ci = require("../../scripts/app-version.js");
  for (const v of ["1.0.1-dev", "1.2.3", "2.10.7", "0.0.1", "12.34.56-rc.1"]) assert.equal(ci.versionCode(v), versionCode(v), v);
  assert.throws(() => ci.versionCode("one.two"), /not major.minor.patch/);
  assert.equal(versionCode(JSON.parse(read("package.json")).version) > 0, true);
});

test("AC 2: npm run app:web copies the site's files without the service worker and nothing else (no v1-2d, tests, art, audio masters, docs, reports)", () => {
  assert.equal(JSON.parse(read("package.json")).scripts["app:web"], "node scripts/app-web.js");
  assert.equal(config.webDir, "app-web");
  assert.match(read(".gitignore"), /^app-web\/$/m, "app-web/ is a build output");
  const { buildAppWeb } = require("../../scripts/app-web.js");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "app-web-"));
  try {
    buildAppWeb(out);
    assert.deepEqual(fs.readdirSync(out).sort(), ["assets", "icons", "index.html", "manifest.webmanifest", "src", "vendor"], "the allow-list: a new entry is a decision (is it for the app too?)");
    for (const gone of ["sw.js", "v1-2d", "tests", "art", "reports", "audio", "docs", "specs", "online", "scripts", "android"]) assert.equal(fs.existsSync(path.join(out, gone)), false, `${gone} is not in the app`);
    assert.equal(fs.existsSync(path.join(out, "src", "client", "main.js")), true);
    assert.equal(fs.existsSync(path.join(out, "assets", "audio", "manifest.json")), true, "the sounds are in the app: it plays offline from the first start");
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
  assert.throws(() => buildAppWeb(fileURLToPath(new URL("src", ROOT))), /refusing to write into the repo/, "it never empties a folder of the repo");
});

test("AC 3: the pinned origin — server.androidScheme is https and server.hostname is localhost", () => {
  const why = "changing the scheme or the hostname changes the WebView's origin and wipes every child's saved progress (SPEC-054 AC 3, RR-33): never change them after the first release";
  assert.equal(config.server?.androidScheme, "https", why);
  assert.equal(config.server?.hostname, "localhost", why);
  assert.ok(CFG.ONLINE.ORIGINS.includes("https://localhost"), "the online server accepts the app's origin (src/core/deploy.js ORIGINS; SPEC-054 AC 10)");
});


// SPEC-054 step 3 (read in Capacitor's Android sources): on WebViews without addDocumentStartJavaScript the bridge is an inline <script> that WebViewLocalServer inserts right after the FIRST literal
// `<head>` of index.html. The page's Content Security Policy is a <meta> tag, which only governs what comes after it: the injected script runs before it. Were `<head>` ever not the plain tag, or the policy
// moved above it, the fallback would insert after the policy and be blocked: the app would silently run as the web build (no native saves, no Back).
test("index.html: the literal `<head>` comes before the Content Security Policy meta (Capacitor's fallback injection lands after it, before the policy)", () => {
  const html = read("index.html"), head = html.indexOf("<head>"), csp = html.indexOf('http-equiv="Content-Security-Policy"');
  assert.ok(head >= 0, "a literal <head> tag (Capacitor inserts its bridge after it)");
  assert.ok(csp > head, "the policy meta is inside the head, after <head>");
  assert.doesNotMatch(html.slice(0, head), /<script/i, "no script before <head>");
});

// ---------- SPEC-054 review fix: the config and the manifest stay hardened ----------
test("D1: capacitor.config.json — server is exactly { androidScheme, hostname }; no debug or mixed-content switch, no logging (a store build has none of them)", () => {
  assert.deepEqual(Object.keys(config.server).sort(), ["androidScheme", "hostname"], "no cleartext, no allowNavigation, no url: the app loads only its own bundled files");
  assert.deepEqual(Object.keys(config).sort(), ["appId", "appName", "plugins", "server", "webDir"], "a new top-level key is a decision (an `android` block carries allowMixedContent and webContentsDebuggingEnabled)");
  assert.equal(config.android, undefined, "no android.allowMixedContent, no android.webContentsDebuggingEnabled");
  assert.ok(config.loggingBehavior === undefined || config.loggingBehavior === "none", "no plugin logging");
  const manifest = read("android/app/src/main/AndroidManifest.xml");
  for (const bad of ["usesCleartextTraffic", "android:debuggable", "networkSecurityConfig"]) assert.ok(!manifest.includes(bad), `the manifest has no ${bad}`);
  assert.ok(!fs.existsSync(new URL("android/app/src/main/res/xml/network_security_config.xml", ROOT)));
});

test("D2: the template leftovers are gone — no FileProvider (its file_paths.xml too), no google-services plugin, no signing config in gradle (CI signs in its own job)", () => {
  assert.ok(!read("android/app/src/main/AndroidManifest.xml").includes("<provider"), "no FileProvider: the app shares no file");
  assert.ok(!fs.existsSync(new URL("android/app/src/main/res/xml/file_paths.xml", ROOT)));
  for (const f of ["android/build.gradle", "android/app/build.gradle"]) assert.doesNotMatch(read(f), /google-services|gms|servicesJSON/, `${f}: no Firebase / push plumbing (the kids' category has none)`);
  assert.doesNotMatch(read("android/app/build.gradle"), /signingConfig|storeFile|storePassword|keyPassword|ANDROID_UPLOAD/, "gradle never sees the upload key");
});

test("D4: the app's index.html carries the site's policy without the dev server's localhost (it has no _headers); the inline hashes still match", () => {
  const { buildAppWeb } = require("../../scripts/app-web.js"), csp = require("../../scripts/csp.js");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "app-web-csp-"));
  try {
    buildAppWeb(out);
    const html = fs.readFileSync(path.join(out, "index.html"), "utf8"), source = csp.metaPolicy(read("index.html")), meta = csp.metaPolicy(html);
    assert.ok(source.includes("localhost"), "the source index.html (the dev server's meta) has localhost: the test means something");
    assert.ok(!/localhost|127\.0\.0\.1|staging/.test(meta), "no local source and no staging server in the app (SPEC-090)");
    assert.equal(meta, csp.appPolicy(source), "the same policy: connect-src loses its local sources and gains the site's origin (SPEC-061: the game updates' manifest; tests/core/app-site.test.mjs)");
    assert.equal(meta.split("; ").filter(d => !d.startsWith("connect-src")).join("; "), csp.headerPolicy(source).split("; ").filter(d => !d.startsWith("connect-src") && !d.startsWith("frame-ancestors")).join("; "), "every other directive is the page's own");
    assert.equal(csp.policy(html).split("; ").filter(d => !d.startsWith("connect-src")).join("; "), meta.split("; ").filter(d => !d.startsWith("connect-src")).join("; "), "the hashes are those of the inline scripts and style of the app's page");
    assert.ok(!meta.includes("frame-ancestors"), "a meta tag cannot carry frame-ancestors");
    assert.equal((html.match(/http-equiv="Content-Security-Policy"/g) || []).length, 1);
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

test("AC 1: the version code has two digits for minor and patch — a version past 99 is refused by scripts/app-version.js and by gradle", () => {
  const ci = require("../../scripts/app-version.js");
  for (const v of ["1.100.0", "1.2.100", "1.0.1000"]) assert.throws(() => ci.versionCode(v), /below 100/, v);
  assert.equal(ci.versionCode("1.99.99"), 19999);
  assert.match(read("android/app/build.gradle"), /if \(semver\.group\(2\)\.toInteger\(\) > 99 \|\| semver\.group\(3\)\.toInteger\(\) > 99\) throw new GradleException/, "gradle's copy of the check");
});

test("AC 8: the floor number of index.html's start script is LOOK.WEBVIEW_MIN_CHROME (one source, pinned) — the WebView check lives in the start script, not in a module (below Chrome 89 no module runs)", () => {
  const html = read("index.html"), look = read("src/client/look.js");
  const literal = /\|\| \[\]\)\[1\]\) < (\d+)/.exec(html)?.[1], source = /WEBVIEW_MIN_CHROME: (\d+)/.exec(look)?.[1];
  assert.ok(literal && source, "both numbers are there");
  assert.equal(literal, source);
  assert.doesNotMatch(read("src/client/native.js") + read("src/client/main.js"), /webViewTooOld/);
});
