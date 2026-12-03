// SPEC-061 AC 1 / 2 / 10: the Android app's signed game bundle, made in two steps so that the signing key never meets code of the ref being deployed (release.yml: `build` has no key, `sign-bundle` has it and runs
// the workflow's own, trusted, copy of this file):
//   node scripts/app-bundle.js build --site _site --out <dir> --version <commit sha> --built <commit time, epoch seconds> [--url-base https://…/app/] [--suffix -r<run id>] [--hold | --rollback --native-version <file>]
//       writes <dir>/app-bundle-<version><suffix>.zip — the files of the site folder minus what a site has and an app does not (sw.js, _headers, version.txt, app/), the CSP of the app, a stamp of the build —
//       and <dir>/app-fields.json: the manifest's fields but `issued` and `sig`
//   node scripts/app-bundle.js sign --dir <dir> --out <dir> [--release]
//       checks that the zip is the one app-fields.json names (sha256), adds `issued` (now) and `sig`, writes <out>/app-update.json. The ECDSA P-256 signing key is only ever read from the environment
//       (APP_BUNDLE_SIGNING_KEY: PKCS8, base64; scripts/app-key.js makes it): never a file, never an argument, never printed. Without a key the manifest is unsigned (sig "": the app refuses it) — for tests;
//       with --release (a master or tag deploy) a missing key is an error.
// AC 10: --hold signs "hold": true (the app keeps what it runs); --rollback signs "rollback": true (the manifest names an OLDER bundle: the version / build time of that tag, --site its built site, --native-version
// its android/native-version.json, --suffix keeps the zip's name apart from an earlier, immutably cached, zip of the same commit). The zip is plain deflate, sorted names, fixed times, written below: no dependency.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { pathToFileURL } = require("url");
const { buildAppWeb } = require("./app-web");
const { PRIVACY_FILE } = require("./privacy");
const nativeVersion = require("./native-version");

const ROOT = path.resolve(__dirname, "..");
const MANIFEST_NAME = "app-update.json", FIELDS_NAME = "app-fields.json", ZIP_PREFIX = "app-bundle-";   // the names under the site's /app/ (tests/core/app-bundle.test.mjs pins CFG.APP_UPDATE.MANIFEST_URL to MANIFEST_NAME)
const zipName = (version, suffix = "") => `${ZIP_PREFIX}${version}${suffix}.zip`;
// what a site folder has and the app does not: the service worker, the headers file, the stamp the live check reads, an earlier bundle, the privacy page (SPEC-086: the app shows the same text from I18N, behind the parents' gate)
const SITE_ONLY = ["sw.js", "_headers", "version.txt", "app", PRIVACY_FILE];
const load = file => import(pathToFileURL(file).href);
const filesUnder = dir => fs.readdirSync(dir, { recursive: true }).filter(f => fs.statSync(path.join(dir, f)).isFile()).map(f => f.split(path.sep).join("/"));

const DOS_DATE = (1 << 5) | 1;   // 1980-01-01, so the same files always make the same zip
const u16 = n => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; };
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };

/** a zip of the files of `dir` (names sorted, forward slashes, UTF-8): deflated, or stored when deflate does not help */
function zipDir(dir) {
  const names = filesUnder(dir).sort(), local = [], central = [];
  let offset = 0;
  for (const name of names) {
    const data = fs.readFileSync(path.join(dir, name)), packed = zlib.deflateRawSync(data, { level: 9 }), deflated = packed.length < data.length;
    const body = deflated ? packed : data, nameBytes = Buffer.from(name, "utf8");
    const shared = [u16(20), u16(0x0800), u16(deflated ? 8 : 0), u16(0), u16(DOS_DATE), u32(zlib.crc32(data)), u32(body.length), u32(data.length), u16(nameBytes.length), u16(0)];
    const head = Buffer.concat([u32(0x04034b50), ...shared, nameBytes]);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), ...shared, u16(0), u16(0), u16(0), u32(0), u32(offset), nameBytes]));
    local.push(head, body);
    offset += head.length + body.length;
  }
  const directory = Buffer.concat(central);
  return Buffer.concat([...local, directory, u32(0x06054b50), u16(0), u16(0), u16(names.length), u16(names.length), u32(directory.length), u32(offset), u16(0)]);
}

/** the signature (base64, r||s: the IEEE P1363 form WebCrypto verifies, not DER) of `text` by the base64 PKCS8 P-256 key, SHA-256; the key is never part of an error message */
function sign(text, key) {
  try {
    const priv = crypto.createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" });
    if (priv.asymmetricKeyDetails?.namedCurve !== "prime256v1") throw new Error("not P-256");
    return crypto.sign("sha256", Buffer.from(text), { key: priv, dsaEncoding: "ieee-p1363" }).toString("base64");
  } catch (e) {
    throw new Error("app-bundle: APP_BUNDLE_SIGNING_KEY is not an ECDSA P-256 PKCS8 key in base64 (node scripts/app-key.js --new makes one)", { cause: e });   // the OpenSSL text names no key; only e.message is ever printed
  }
}

// Workers static assets: one file may be 25 MiB (wrangler refuses the deploy); the zip is checked before it is written
const MAX_ZIP = 25 * 1024 * 1024;
// the compat version is read as text, not imported: no code of the tree being bundled (a rollback bundles an old tag) runs here
const compatOf = siteDir => Number(/COMPAT = Object\.freeze\(\{ version: (\d+),/.exec(fs.readFileSync(path.join(siteDir, "src", "core", "compat.js"), "utf8"))?.[1]);
const FAKE_SIG = "A".repeat(86) + "==";

/**
 * Step one: writes the zip and app-fields.json into `out`; returns { zip, fields } (fields = the manifest without `issued` and `sig`).
 * hold / rollback (AC 10) are flags of the fields; `nativeFile` = the android/native-version.json of the tree being bundled (a rollback names an older tag's: its own minNative).
 * @param {{ siteDir: string, out: string, version: string, built: number, urlBase?: string, suffix?: string, hold?: boolean, rollback?: boolean, nativeFile?: string }} o
 */
async function buildBundle({ siteDir, out, version, built, urlBase, suffix = "", hold = false, rollback = false, nativeFile }) {
  const { parseManifest } = await load(path.join(ROOT, "src", "client", "app-manifest.js"));
  urlBase ??= (await load(path.join(ROOT, "src", "core", "config.js"))).CFG.APP_UPDATE.BUNDLE_BASE;
  const files = fs.mkdtempSync(path.join(os.tmpdir(), "app-bundle-"));
  try {
    buildAppWeb(files, siteDir, { entries: fs.readdirSync(siteDir).filter(e => !SITE_ONLY.includes(e)), stamp: { version, built } });
    const srcHash = /<meta name="src-hash" content="([^"]+)"/.exec(fs.readFileSync(path.join(files, "index.html"), "utf8"))?.[1];
    if (!srcHash) throw new Error("app-bundle: index.html has no src-hash meta (run npm run precache)");
    const zip = path.join(out, zipName(version, suffix));
    const flags = { ...(hold && { hold: true }), ...(rollback && { rollback: true }) };
    const fields = { version, srcHash, compat: compatOf(siteDir), minNative: nativeVersion.read(nativeFile).bundleNeeds, built, url: urlBase.replace(/\/?$/, "/") + path.basename(zip), sha256: "0".repeat(64), ...flags };
    // everything that can be wrong is found before the zip is made: the manifest must pass the app's own parser
    if (!parseManifest(JSON.stringify({ ...fields, issued: 0, sig: FAKE_SIG }), urlBase)) throw new Error("app-bundle: the manifest does not pass the app's own check (version, urlBase and the numbers: see src/client/app-manifest.js)");
    const bytes = zipDir(files);
    if (bytes.length > MAX_ZIP) throw new Error(`app-bundle: the zip is ${bytes.length} bytes; a Workers static asset may be ${MAX_ZIP} (25 MiB): the site Worker could not publish it`);
    fields.sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(zip, bytes);
    fs.writeFileSync(path.join(out, FIELDS_NAME), JSON.stringify(fields, null, 2) + "\n");
    return { zip, fields };
  } finally { fs.rmSync(files, { recursive: true, force: true }); }
}

/**
 * Step two: the manifest of the built bundle in `dir`, signed → written to `out`/app-update.json. The zip must be the one the fields name (sha256), so what is signed is what is published.
 * `bundleBase` = where a bundle's url must start (default CFG.APP_UPDATE.BUNDLE_BASE of this checkout; the emulator smoke's test build has its own).
 * @param {{ dir: string, out: string, key?: string, release?: boolean, issued?: number, bundleBase?: string }} o
 */
async function signBundle({ dir, out, key, release = false, issued = Math.floor(Date.now() / 1000), bundleBase }) {
  if (!key && release) throw new Error("app-bundle: APP_BUNDLE_SIGNING_KEY is not set, and a master or tag deploy must sign the bundle. Add it as a secret of the environment app-signing (node scripts/app-key.js --new makes the key; `gh secret set APP_BUNDLE_SIGNING_KEY --env app-signing --repo Andrei-Danilin/bebebe-game`; then `gh secret delete APP_BUNDLE_SIGNING_KEY --repo Andrei-Danilin/bebebe-game` for any repository-level copy; docs/release-android.md)");
  const { signedText, parseManifest } = await load(path.join(ROOT, "src", "client", "app-manifest.js"));
  const { CFG } = await load(path.join(ROOT, "src", "core", "config.js"));
  const fields = JSON.parse(fs.readFileSync(path.join(dir, FIELDS_NAME), "utf8"));
  if (!parseManifest(JSON.stringify({ ...fields, issued: 0, sig: FAKE_SIG }), bundleBase ?? CFG.APP_UPDATE.BUNDLE_BASE)) throw new Error("app-bundle: app-fields.json is not a manifest the app accepts (its url must be under CFG.APP_UPDATE.BUNDLE_BASE): nothing is signed");
  const zip = path.join(dir, path.basename(new URL(fields.url).pathname));
  if (crypto.createHash("sha256").update(fs.readFileSync(zip)).digest("hex") !== fields.sha256) throw new Error("app-bundle: the zip is not the one app-fields.json names (sha256): nothing is signed");
  const signed = { ...fields, issued };
  const manifest = { ...signed, sig: key ? sign(signedText(signed), key) : "" };
  fs.mkdirSync(out, { recursive: true });
  const manifestFile = path.join(out, MANIFEST_NAME);
  fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
  return { manifestFile, manifest };
}

/** both steps in one (the emulator smoke and the tests): { zip, manifestFile, manifest } */
async function makeBundle({ key, release = false, issued, ...build }) {
  const { zip } = await buildBundle(build);
  return { zip, ...(await signBundle({ dir: build.out, out: build.out, key, release, issued, bundleBase: build.urlBase })) };
}

if (require.main === module) {
  const [cmd] = process.argv.slice(2), flag = n => process.argv.includes(n);
  const opt = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
  const run = async () => {
    if (cmd === "build" && opt("--out") && opt("--version") && opt("--built")) {
      const { zip } = await buildBundle({ siteDir: path.resolve(opt("--site") ?? "_site"), out: path.resolve(opt("--out")), version: opt("--version"), built: Number(opt("--built")), urlBase: opt("--url-base"), suffix: opt("--suffix"), hold: flag("--hold"), rollback: flag("--rollback"), nativeFile: opt("--native-version") });
      console.log(`app-bundle: ${path.basename(zip)} (${fs.statSync(zip).size} bytes) built, not signed`);
    } else if (cmd === "sign" && opt("--dir") && opt("--out")) {
      const { manifest } = await signBundle({ dir: path.resolve(opt("--dir")), out: path.resolve(opt("--out")), key: process.env.APP_BUNDLE_SIGNING_KEY, release: flag("--release") });
      console.log(`app-bundle: ${manifest.sig ? "signed" : "UNSIGNED"} manifest for ${manifest.version}`);
    } else {
      console.error("usage: node scripts/app-bundle.js build --out <dir> --version <commit sha> --built <epoch seconds> [--site _site] [--url-base https://…/app/] [--suffix -r1] [--hold | --rollback --native-version <file>]\n       node scripts/app-bundle.js sign --dir <dir> --out <dir> [--release]");
      process.exit(2);
    }
  };
  run().catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { MANIFEST_NAME, ZIP_PREFIX, SITE_ONLY, zipName, sign, buildBundle, signBundle, makeBundle };
