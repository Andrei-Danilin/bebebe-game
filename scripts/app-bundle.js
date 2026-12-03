// SPEC-061 AC 1 / 2: the Android app's signed game bundle. From a built site folder (`npm run site`, the one build the release train deploys) it writes, into --out,
//   app-bundle-<version>.zip — the app's files (the list of scripts/app-web.js: the site's files without sw.js, the CSP without localhost) and
//   app-update.json          — the manifest { version, srcHash, compat, minNative, built, url, sha256, sig } (src/client/app-manifest.js: the format, the one definition of the signed text).
// The ECDSA P-256 signing key is only ever read from the environment (APP_BUNDLE_SIGNING_KEY: PKCS8, base64; scripts/app-key.js makes it): never a file, never an argument, never printed.
// Without a key the manifest is unsigned (sig "": the app refuses it) — for tests; with --release (a master or tag deploy) a missing key is an error.
//   node scripts/app-bundle.js --site _site --out <dir> --version <commit sha> --built <commit time, epoch seconds> [--url-base https://…/app/] [--release]
// AC 10: --hold signs "hold": true (the app keeps what it runs); --rollback signs "rollback": true (the manifest names an OLDER bundle: version / built of that tag, --site its built site, --native-version its android/native-version.json).
// The zip is plain deflate, sorted names, fixed times, written by the function below: no dependency. Node built-ins only.
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const zlib = require("zlib");
const { pathToFileURL } = require("url");
const { buildAppWeb } = require("./app-web");
const nativeVersion = require("./native-version");

const ROOT = path.resolve(__dirname, "..");
const load = file => import(pathToFileURL(file).href);
const filesUnder = (dir, base = dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? filesUnder(path.join(dir, e.name), base) : [path.relative(base, path.join(dir, e.name)).split(path.sep).join("/")]));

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
// the compat version is read as text, not imported: the process that holds the signing key never runs the code of the tree it bundles (a rollback bundles an old tag)
const compatOf = siteDir => Number(/COMPAT = Object\.freeze\(\{ version: (\d+),/.exec(fs.readFileSync(path.join(siteDir, "src", "core", "compat.js"), "utf8"))?.[1]);

/**
 * Writes the bundle and its manifest into `out`; returns { zip, manifestFile, manifest }.
 * hold / rollback (SPEC-061 AC 10) are signed flags of the manifest; `nativeFile` = the android/native-version.json of the tree being bundled (a rollback names an older tag's: its own minNative).
 * @param {{ siteDir: string, out: string, version: string, built: number, urlBase?: string, key?: string, release?: boolean, hold?: boolean, rollback?: boolean, nativeFile?: string }} o
 */
async function makeBundle({ siteDir, out, version, built, urlBase, key, release = false, hold = false, rollback = false, nativeFile }) {
  if (!key && release) throw new Error("app-bundle: APP_BUNDLE_SIGNING_KEY is not set, and a master or tag deploy must sign the bundle. Add the repository secret (node scripts/app-key.js --new makes the key; docs/release-android.md)");
  const { signedText, parseManifest } = await load(path.join(ROOT, "src", "client", "app-manifest.js"));
  urlBase ??= (await load(path.join(ROOT, "src", "core", "config.js"))).CFG.APP_UPDATE.BUNDLE_BASE;
  const files = fs.mkdtempSync(path.join(os.tmpdir(), "app-bundle-"));
  try {
    buildAppWeb(files, siteDir);
    const srcHash = /<meta name="src-hash" content="([^"]+)"/.exec(fs.readFileSync(path.join(files, "index.html"), "utf8"))?.[1];
    if (!srcHash) throw new Error("app-bundle: index.html has no src-hash meta (run npm run precache)");
    const zip = path.join(out, `app-bundle-${version}.zip`);
    const flags = { ...(hold && { hold: true }), ...(rollback && { rollback: true }) };
    const fields = { version, srcHash, compat: compatOf(siteDir), minNative: nativeVersion.read(nativeFile).bundleNeeds, built, url: urlBase.replace(/\/?$/, "/") + path.basename(zip), sha256: "0".repeat(64), ...flags };
    // everything that can be wrong is found before the zip is made: the manifest must pass the app's own parser, the key must be a key
    if (!parseManifest(JSON.stringify({ ...fields, sig: "A".repeat(86) + "==" }))) throw new Error("app-bundle: the manifest does not pass the app's own check (version, urlBase and the numbers: see src/client/app-manifest.js)");
    if (key) sign("", key);
    const bytes = zipDir(files);
    if (bytes.length > MAX_ZIP) throw new Error(`app-bundle: the zip is ${bytes.length} bytes; a Workers static asset may be ${MAX_ZIP} (25 MiB): the site Worker could not publish it`);
    fields.sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
    const manifest = { ...fields, sig: key ? sign(signedText(fields), key) : "" };
    fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(zip, bytes);
    const manifestFile = path.join(out, "app-update.json");
    fs.writeFileSync(manifestFile, JSON.stringify(manifest, null, 2) + "\n");
    return { zip, manifestFile, manifest };
  } finally { fs.rmSync(files, { recursive: true, force: true }); }
}

if (require.main === module) {
  const opt = name => { const i = process.argv.indexOf(name); return i < 0 ? undefined : process.argv[i + 1]; };
  if (!opt("--out") || !opt("--version") || !opt("--built")) { console.error("usage: node scripts/app-bundle.js --out <dir> --version <commit sha> --built <epoch seconds> [--site _site] [--url-base https://…/app/] [--release] [--hold | --rollback --native-version <file>]"); process.exit(2); }
  makeBundle({ siteDir: path.resolve(opt("--site") ?? "_site"), out: path.resolve(opt("--out")), version: opt("--version"), built: Number(opt("--built")), urlBase: opt("--url-base"), key: process.env.APP_BUNDLE_SIGNING_KEY, release: process.argv.includes("--release"),
    hold: process.argv.includes("--hold"), rollback: process.argv.includes("--rollback"), nativeFile: opt("--native-version") })
    .then(r => console.log(`app-bundle: ${path.basename(r.zip)} (${fs.statSync(r.zip).size} bytes), ${r.manifest.sig ? "signed" : "UNSIGNED"} manifest for ${r.manifest.version}`))
    .catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { makeBundle };
