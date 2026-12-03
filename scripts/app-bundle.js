// SPEC-061 AC 1 / 2: the Android app's signed game bundle. From a built site folder (`npm run site`, the one build the release train deploys) it writes, into --out,
//   app-bundle-<version>.zip — the app's files (the list of scripts/app-web.js: the site's files without sw.js, the CSP without localhost) and
//   app-update.json          — the manifest { version, srcHash, compat, minNative, built, url, sha256, sig } (src/client/app-manifest.js: the format, the one definition of the signed text).
// The Ed25519 signing key is only ever read from the environment (APP_BUNDLE_SIGNING_KEY: PKCS8, base64; scripts/app-key.js makes it): never a file, never an argument, never printed.
// Without a key the manifest is unsigned (sig "": the app refuses it) — for tests; with --release (a master or tag deploy) a missing key is an error.
//   node scripts/app-bundle.js --site _site --out <dir> --version <commit sha> --built <commit time, epoch seconds> [--url-base https://…/app/] [--release]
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

/** the signature (base64) of `text` by the base64 PKCS8 Ed25519 key; the key is never part of an error message */
function sign(text, key) {
  try { return crypto.sign(null, Buffer.from(text), crypto.createPrivateKey({ key: Buffer.from(key, "base64"), format: "der", type: "pkcs8" })).toString("base64"); } catch (e) {
    throw new Error("app-bundle: APP_BUNDLE_SIGNING_KEY is not an Ed25519 PKCS8 key in base64 (node scripts/app-key.js --new makes one)", { cause: e });   // the OpenSSL text names no key; only e.message is ever printed
  }
}

/**
 * Writes the bundle and its manifest into `out`; returns { zip, manifestFile, manifest }.
 * @param {{ siteDir: string, out: string, version: string, built: number, urlBase?: string, key?: string, release?: boolean }} o
 */
async function makeBundle({ siteDir, out, version, built, urlBase, key, release = false }) {
  if (!key && release) throw new Error("app-bundle: APP_BUNDLE_SIGNING_KEY is not set, and a master or tag deploy must sign the bundle (repository secret; node scripts/app-key.js --new makes the key)");
  const { signedText, parseManifest } = await load(path.join(ROOT, "src", "client", "app-manifest.js"));
  const { COMPAT } = await load(path.join(siteDir, "src", "core", "compat.js"));
  urlBase ??= (await load(path.join(ROOT, "src", "core", "config.js"))).CFG.APP_UPDATE.BUNDLE_BASE;
  const files = fs.mkdtempSync(path.join(os.tmpdir(), "app-bundle-"));
  try {
    buildAppWeb(files, siteDir);
    const srcHash = /<meta name="src-hash" content="([^"]+)"/.exec(fs.readFileSync(path.join(files, "index.html"), "utf8"))?.[1];
    if (!srcHash) throw new Error("app-bundle: index.html has no src-hash meta (run npm run precache)");
    const zip = path.join(out, `app-bundle-${version}.zip`);
    const fields = { version, srcHash, compat: COMPAT.version, minNative: nativeVersion.read().bundleNeeds, built, url: urlBase.replace(/\/?$/, "/") + path.basename(zip), sha256: "0".repeat(64) };
    // everything that can be wrong is found before the zip is made: the manifest must pass the app's own parser, the key must be a key
    if (!parseManifest(JSON.stringify({ ...fields, sig: "A".repeat(86) + "==" }))) throw new Error("app-bundle: the manifest does not pass the app's own check (version, urlBase and the numbers: see src/client/app-manifest.js)");
    if (key) sign("", key);
    const bytes = zipDir(files);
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
  if (!opt("--out") || !opt("--version") || !opt("--built")) { console.error("usage: node scripts/app-bundle.js --out <dir> --version <commit sha> --built <epoch seconds> [--site _site] [--url-base https://…/app/] [--release]"); process.exit(2); }
  makeBundle({ siteDir: path.resolve(opt("--site") ?? "_site"), out: path.resolve(opt("--out")), version: opt("--version"), built: Number(opt("--built")), urlBase: opt("--url-base"), key: process.env.APP_BUNDLE_SIGNING_KEY, release: process.argv.includes("--release") })
    .then(r => console.log(`app-bundle: ${path.basename(r.zip)} (${fs.statSync(r.zip).size} bytes), ${r.manifest.sig ? "signed" : "UNSIGNED"} manifest for ${r.manifest.version}`))
    .catch(e => { console.error(e.message); process.exit(1); });
}

module.exports = { makeBundle };
