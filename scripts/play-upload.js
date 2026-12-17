// SPEC-056 AC 10: uploads the signed release bundle to a test track of Google Play with the Google Play Developer API (androidpublisher v3), and nothing else — the `upload` job of android.yml runs it, once the `sign` job made the AAB.
//   node scripts/play-upload.js --aab bundle/app-release.aab [--track internal|closed] [--status completed|draft] [--notes store/notes/<version>]
// Production is never touched: the tracks are `internal` and `closed` (Play's `alpha`); the production release stays a hand step in Play Console (docs/release-android.md). A dependency-free script: node:crypto signs the service
// account's JWT (RS256), fetch does the calls — no third-party Action ever holds the secret.
// The secret: GOOGLE_PLAY_SA, the service account's JSON key, only from the environment (the environment `play-upload` of GitHub; hard rule 9). It is never printed: an error says what failed and which step, and every message is
// scrubbed of the key and the tokens before it is shown. A missing or unreadable secret stops the run with a clear line, not a stack trace.
// The calls (an "edit" is Play's transaction): token → edits.insert → bundles.upload → tracks.update (the release, with its notes) → edits.commit; a failure after the edit was opened deletes it.
// Release notes: store/notes/<X.Y.Z>/{en,es,pt,ru}.txt, at most 500 characters each (Play's limit); the folder is named by package.json's version without a -dev suffix.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { arg, scrubber } = require("./cli");
const { APP_ID } = require("./app-permissions");

const ROOT = path.resolve(__dirname, "..");
const API = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications";
const UPLOAD = "https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SCOPE = "https://www.googleapis.com/auth/androidpublisher";
const TRACKS = { internal: "internal", closed: "alpha" };   // our names → Play's track ids ("alpha" is the closed track every app has)
const STATUSES = ["completed", "draft"];                    // "draft": an app Play still counts as a draft takes nothing else (the first upload, docs/release-android.md)
const LANGUAGES = { en: "en-US", es: "es-419", pt: "pt-BR", ru: "ru-RU" };   // the notes' files → the languages of the store listing (docs/store/listing-*.md)
const NOTE_MAX = 500;
const JWT_LIFETIME = 3600;   // seconds

/** an expected failure: its message is for the person reading the job's log (never a stack trace, never a secret) */
class UploadError extends Error {}

const b64url = data => Buffer.from(data).toString("base64url");
/** package.json's version without a pre-release suffix: the name of the notes' folder */
const plainVersion = v => String(v).replace(/-.*$/, "");
/** the folder of a version's release notes, relative to the repository */
const notesDir = version => path.join("store", "notes", version);

/** the service account from the secret's text: its address and its private key, or an UploadError that names what is wrong and shows none of it */
function parseServiceAccount(text) {
  if (!text || !text.trim()) throw new UploadError("GOOGLE_PLAY_SA is not set: the secret of the GitHub environment play-upload must hold the service account's JSON key (docs/release-android.md, \"Upload to Play\"). Nothing was uploaded.");
  let sa;
  try { sa = JSON.parse(text); } catch { throw new UploadError("GOOGLE_PLAY_SA is not JSON: paste the whole key file of the service account into the secret. Nothing was uploaded."); }
  if (!sa || typeof sa.client_email !== "string" || typeof sa.private_key !== "string" || !sa.private_key.includes("PRIVATE KEY")) throw new UploadError("GOOGLE_PLAY_SA has no client_email or private_key: it is not a service account's JSON key. Nothing was uploaded.");
  if (sa.token_uri && sa.token_uri !== TOKEN_URL) throw new UploadError(`GOOGLE_PLAY_SA names another token address than ${TOKEN_URL}: the key is not sent there. Nothing was uploaded.`);
  return sa;
}

/** the signed JWT (RS256) the token endpoint takes for a service account */
function signJwt(sa, nowSeconds) {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" })), claims = b64url(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSeconds, exp: nowSeconds + JWT_LIFETIME }));
  const signature = crypto.sign("RSA-SHA256", Buffer.from(`${head}.${claims}`), sa.private_key);
  return `${head}.${claims}.${b64url(signature)}`;
}

/** the release notes of a folder: one { language, text } per language of the listing, each 1..NOTE_MAX characters */
function readNotes(dir) {
  if (!fs.existsSync(dir)) throw new UploadError(`no release notes: ${path.relative(ROOT, dir)} does not exist (one file per language: ${Object.keys(LANGUAGES).map(l => l + ".txt").join(", ")}, at most ${NOTE_MAX} characters)`);
  return Object.entries(LANGUAGES).map(([key, language]) => {
    const file = path.join(dir, key + ".txt");
    if (!fs.existsSync(file)) throw new UploadError(`no release notes in ${key}: ${path.relative(ROOT, file)} is missing`);
    const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").trim();
    if (!text) throw new UploadError(`the release notes in ${key} are empty: ${path.relative(ROOT, file)}`);
    if ([...text].length > NOTE_MAX) throw new UploadError(`the release notes in ${key} have ${[...text].length} characters, Play takes ${NOTE_MAX}: ${path.relative(ROOT, file)}`);
    return { language, text };
  });
}

/** one call of the API: the JSON it answers, or an UploadError with Google's own message (`secrets` is read on every call: the access token joins it after the first) */
async function call(fetchFn, secrets, what, url, init) {
  const scrub = scrubber(secrets);
  let res;
  try { res = await fetchFn(url, init); } catch (e) { throw new UploadError(`${what}: no answer (${scrub(e.message)})`); }
  const body = await res.text();
  let json = null;
  try { json = body ? JSON.parse(body) : {}; } catch { /* not JSON */ }
  if (!res.ok) {
    const error = json?.error;
    const reason = error?.message || json?.error_description || error || body.slice(0, 200);
    const text = typeof reason === "string" ? reason : JSON.stringify(reason);
    throw new UploadError(`${what}: Google answered ${res.status}${reason ? ": " + scrub(text) : ""}`);
  }
  return json ?? {};
}

/** the options the run takes, checked once: Play's track id for `track` (internal or closed); `status` must be one Play takes */
function checkOptions(track, status) {
  if (!TRACKS[track]) throw new UploadError(`unknown track "${track}": internal or closed (production is a hand step in Play Console)`);
  if (!STATUSES.includes(status)) throw new UploadError(`unknown status "${status}": ${STATUSES.join(" or ")}`);
  return TRACKS[track];
}

/**
 * The whole upload. `o`: { fetch, sa, aab (the bundle's bytes), track (Play's track id, from checkOptions), status, notes, version, packageName, now (seconds) }
 * @returns {Promise<{ versionCode: number, track: string }>}
 */
async function upload(o) {
  const track = o.track;
  const assertion = signJwt(o.sa, o.now);
  const secrets = [o.sa.private_key, o.sa.private_key.replace(/\n/g, "\\n"), o.sa.client_email, assertion];
  const form = new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion });
  const { access_token: token } = await call(o.fetch, secrets, "the access token", TOKEN_URL, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: form.toString() });
  if (!token) throw new UploadError("the access token: Google answered without a token");
  secrets.push(token);
  const auth = { authorization: `Bearer ${token}` }, app = `${API}/${o.packageName}`;
  const api = (what, url, init) => call(o.fetch, secrets, what, url, { ...init, headers: { ...auth, ...(init?.headers) } });
  const { id } = await api("edits.insert", `${app}/edits`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  if (!id) throw new UploadError("edits.insert: Google answered without an edit id");
  try {
    const bundle = await api("bundles.upload", `${UPLOAD}/${o.packageName}/edits/${id}/bundles?uploadType=media`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: o.aab });
    if (!Number.isInteger(bundle.versionCode)) throw new UploadError("bundles.upload: Google answered without a versionCode");
    const release = { name: o.version, versionCodes: [String(bundle.versionCode)], status: o.status, releaseNotes: o.notes };
    await api("tracks.update", `${app}/edits/${id}/tracks/${track}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ track, releases: [release] }) });
    await api("edits.commit", `${app}/edits/${id}:commit`, { method: "POST" });
    return { versionCode: bundle.versionCode, track };
  } catch (e) {
    await api("edits.delete", `${app}/edits/${id}`, { method: "DELETE" }).catch(() => { /* the edit expires by itself */ });
    throw e;
  }
}

/** the command: reads the arguments and the environment, uploads, says what it did; returns the exit code (a test drives it with its own env, fetch and log) */
async function main({ argv = process.argv, env = process.env, fetch: fetchFn = globalThis.fetch, log = console, now = () => Math.floor(Date.now() / 1000) } = {}) {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
    const version = plainVersion(pkg.version);
    const aabPath = arg("--aab", null, argv);
    if (!aabPath) throw new UploadError("--aab <the signed bundle> is needed");
    const trackName = arg("--track", "internal", argv);
    const status = arg("--status", "completed", argv);
    const track = checkOptions(trackName, status);
    const notes = readNotes(path.resolve(ROOT, arg("--notes", notesDir(version), argv)));   // before the secret is read: a missing note stops the run first
    if (!fs.existsSync(aabPath)) throw new UploadError(`the bundle ${aabPath} does not exist`);
    const sa = parseServiceAccount(env.GOOGLE_PLAY_SA);
    const done = await upload({ fetch: fetchFn, sa, aab: fs.readFileSync(aabPath), track, status, notes, version, packageName: APP_ID, now: now() });
    log.log(`play-upload: version ${version}, versionCode ${done.versionCode}, is on the ${trackName} track (${done.track}) of ${APP_ID} with notes in ${notes.map(n => n.language).join(", ")}`);
    return 0;
  } catch (e) {
    if (!(e instanceof UploadError)) throw e;
    log.error("play-upload: " + e.message);
    return 1;
  }
}

if (require.main === module) main().then(code => { process.exitCode = code; }, e => { console.error("play-upload: unexpected failure: " + (e && e.name)); process.exitCode = 1; });
module.exports = { notesDir, TRACKS, LANGUAGES, NOTE_MAX, UploadError, plainVersion, parseServiceAccount, signJwt, readNotes, upload, main };
