// SPEC-056 AC 10: scripts/play-upload.js — the upload of the signed bundle to Play's internal or closed track. Node only, no network: fetch is a recorder that answers like the Google Play Developer API.
// Checked: the order and the bodies of the calls (token → edits.insert → bundles.upload → tracks.update → edits.commit), the JWT's signature, the release notes read from store/notes/, the closed track being Play's `alpha`,
// a failed call deleting the edit, a missing or broken secret stopping with one clear line, and no secret (the key, the assertion, the token) ever in what the script prints, even when Google's answer repeats it.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { main, readNotes, signJwt, parseServiceAccount, plainVersion, LANGUAGES, NOTE_MAX, TRACKS } = require("../../scripts/play-upload.js");
const ROOT = new URL("../../", import.meta.url);
const pkg = JSON.parse(fs.readFileSync(new URL("package.json", ROOT), "utf8"));

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const SA = { type: "service_account", client_email: "uploader@example-project.iam.gserviceaccount.com", private_key: privateKey, token_uri: "https://oauth2.googleapis.com/token" };
const TOKEN = "ya29.fake-access-token-0123456789";
const NOTES = "store/notes/1.0.1";   // explicit: the default folder follows package.json's version, which a release changes

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "play-upload-"));
const AAB = path.join(dir, "app-release.aab");
fs.writeFileSync(AAB, Buffer.from("not really a bundle, only bytes"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

/** a fetch that records its calls and answers like Play; `fail` — the name of a step that answers 403 with `failBody` */
function fakePlay({ fail = null, failBody = { error: { message: "The caller does not have permission" } } } = {}) {
  const calls = [];
  const STEPS = [["oauth2", "token"], ["/bundles", "upload"], ["/tracks/", "track"], [":commit", "commit"], ["/edits", "insert"]];   // by what the URL holds, the first that does
  const step = (url, method) => (method === "DELETE" ? "delete" : STEPS.find(([part]) => url.includes(part))[1]);
  const fetch = async (url, init = {}) => {
    const what = step(String(url), init.method);
    calls.push({ what, url: String(url), method: init.method, headers: init.headers || {}, body: init.body });
    const answer = fail === what ? [403, failBody] : { token: [200, { access_token: TOKEN, expires_in: 3600 }], insert: [200, { id: "edit-1" }], upload: [200, { versionCode: 10001, sha256: "abc" }], track: [200, {}], commit: [200, { id: "edit-1" }], delete: [204, null] }[what];
    return { ok: answer[0] < 300, status: answer[0], text: async () => (answer[1] ? JSON.stringify(answer[1]) : "") };
  };
  return { fetch, calls };
}
const logger = () => { const out = []; return { out, log: { log: m => out.push(String(m)), error: m => out.push(String(m)) } }; };
const run = (argv, env, fetch, log) => main({ argv: ["node", "play-upload.js", ...argv], env, fetch, log, now: () => 1_800_000_000 });
const GOOD = ["--aab", AAB, "--notes", NOTES];

test("an upload: token, a new edit, the bundle, the release with its notes on the track, the commit — in that order, with the token on every call after the first", async () => {
  const play = fakePlay(), l = logger();
  assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify(SA) }, play.fetch, l.log), 0, l.out.join("\n"));
  assert.deepEqual(play.calls.map(c => c.what), ["token", "insert", "upload", "track", "commit"]);
  const [token, insert, upload, track, commit] = play.calls, app = "https://androidpublisher.googleapis.com/androidpublisher/v3/applications/com.bebebegames.atrapar";
  assert.equal(token.url, "https://oauth2.googleapis.com/token");
  assert.equal(new URLSearchParams(token.body).get("grant_type"), "urn:ietf:params:oauth:grant-type:jwt-bearer");
  assert.equal(insert.url, `${app}/edits`);
  assert.equal(upload.url, "https://androidpublisher.googleapis.com/upload/androidpublisher/v3/applications/com.bebebegames.atrapar/edits/edit-1/bundles?uploadType=media");
  assert.equal(upload.headers["content-type"], "application/octet-stream");
  assert.deepEqual(Buffer.from(upload.body), fs.readFileSync(AAB), "the bundle's own bytes");
  assert.equal(track.url, `${app}/edits/edit-1/tracks/internal`);
  assert.equal(track.method, "PUT");
  assert.equal(commit.url, `${app}/edits/edit-1:commit`);
  for (const c of [insert, upload, track, commit]) assert.equal(c.headers.authorization, `Bearer ${TOKEN}`, c.what);
  const body = JSON.parse(track.body);
  assert.equal(body.track, "internal");
  assert.equal(body.releases.length, 1);
  const { releaseNotes, ...release } = body.releases[0];
  assert.deepEqual(release, { name: plainVersion(pkg.version), versionCodes: ["10001"], status: "completed" });
  assert.deepEqual(releaseNotes.map(n => n.language), ["en-US", "es-419", "pt-BR", "ru-RU"]);
  for (const n of releaseNotes) assert.ok(n.text.length > 20 && [...n.text].length <= NOTE_MAX, n.language);
  assert.match(l.out.join("\n"), /versionCode 10001, is on the internal track/);
});

test("closed testing is Play's alpha track, a draft status can be asked for (an app Play still counts as a draft), production is not a choice", async () => {
  const play = fakePlay(), l = logger();
  assert.equal(await run([...GOOD, "--track", "closed", "--status", "draft"], { GOOGLE_PLAY_SA: JSON.stringify(SA) }, play.fetch, l.log), 0);
  const track = play.calls.find(c => c.what === "track");
  assert.ok(track.url.endsWith("/tracks/alpha"));
  assert.equal(JSON.parse(track.body).releases[0].status, "draft");
  assert.deepEqual(Object.keys(TRACKS), ["internal", "closed"]);
  for (const bad of ["production", "beta", ""]) {
    const p = fakePlay(), m = logger();
    assert.equal(await run([...GOOD, "--track", bad], { GOOGLE_PLAY_SA: JSON.stringify(SA) }, p.fetch, m.log), 1);
    assert.equal(p.calls.length, 0, `"${bad}": nothing is sent`);
    assert.match(m.out.join("\n"), /unknown track/);
  }
});

test("the key is only ever sent to Google's own token address: a key that names another one is refused before anything is sent", async () => {
  const play = fakePlay(), l = logger();
  assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify({ ...SA, token_uri: "https://example.com/token" }) }, play.fetch, l.log), 1);
  assert.match(l.out[0], /another token address than https:\/\/oauth2\.googleapis\.com\/token/);
  assert.equal(play.calls.length, 0);
  const ok = fakePlay();
  assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify({ ...SA, token_uri: undefined }) }, ok.fetch, logger().log), 0, "a key with no token_uri works: the address is fixed");
  assert.equal(ok.calls[0].url, "https://oauth2.googleapis.com/token");
});

test("the JWT is RS256, names the service account and the Play scope, lives an hour, and its signature verifies with the public key", () => {
  const jwt = signJwt(SA, 1_800_000_000), [h, c, s] = jwt.split("."), json = x => JSON.parse(Buffer.from(x, "base64url").toString());
  assert.deepEqual(json(h), { alg: "RS256", typ: "JWT" });
  assert.deepEqual(json(c), { iss: SA.client_email, scope: "https://www.googleapis.com/auth/androidpublisher", aud: "https://oauth2.googleapis.com/token", iat: 1_800_000_000, exp: 1_800_003_600 });
  assert.ok(crypto.verify("RSA-SHA256", Buffer.from(`${h}.${c}`), publicKey, Buffer.from(s, "base64url")));
});

test("a missing, empty, unreadable or wrong secret stops with one clear line: no stack, no call, the notes checked first", async () => {
  for (const [secret, expected] of [[undefined, /GOOGLE_PLAY_SA is not set/], ["  ", /GOOGLE_PLAY_SA is not set/], ["{not json", /GOOGLE_PLAY_SA is not JSON/], [JSON.stringify({ client_email: "a@b" }), /no client_email or private_key/], [JSON.stringify({ client_email: "a@b", private_key: "x" }), /not a service account/]]) {
    const play = fakePlay(), l = logger();
    assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: secret }, play.fetch, l.log), 1);
    assert.equal(l.out.length, 1, "one line");
    assert.match(l.out[0], expected);
    assert.match(l.out[0], /Nothing was uploaded/);
    assert.doesNotMatch(l.out[0], /\n\s+at |Error:/, "not a stack trace");
    assert.equal(play.calls.length, 0, "nothing was sent");
  }
  const l = logger();
  assert.equal(await run(["--aab", AAB, "--notes", "store/notes/9.9.9"], { GOOGLE_PLAY_SA: JSON.stringify(SA) }, fakePlay().fetch, l.log), 1);
  assert.match(l.out[0], /no release notes: .*9\.9\.9 does not exist/, "the notes are checked before the secret is used");
  assert.throws(() => parseServiceAccount(undefined), /GOOGLE_PLAY_SA is not set/);
});

test("a failed call opens no hole: the edit is deleted, Google's reason is shown, and neither the key, the assertion nor the token is — even when Google's answer repeats them", async () => {
  const jwtOf = signJwt(SA, 1_800_000_000);
  for (const fail of ["insert", "upload", "track", "commit"]) {
    const echo = { error: { message: `denied for ${TOKEN} signed ${jwtOf} key ${SA.private_key} oneline ${SA.private_key.replace(/\n/g, "\\n")} account ${SA.client_email}` } };
    const play = fakePlay({ fail, failBody: echo }), l = logger();
    assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify(SA) }, play.fetch, l.log), 1, fail);
    const shown = l.out.join("\n");
    assert.match(shown, new RegExp(`${{ insert: "edits.insert", upload: "bundles.upload", track: "tracks.update", commit: "edits.commit" }[fail]}: Google answered 403: denied for`), fail);
    for (const secret of [TOKEN, jwtOf, SA.private_key, SA.private_key.replace(/\n/g, "\\n"), SA.client_email, "PRIVATE KEY"]) assert.ok(!shown.includes(secret), `${fail}: no ${secret.slice(0, 12)}… in the output`);
    if (fail !== "insert") assert.equal(play.calls.at(-1).what, "delete", `${fail}: the edit is deleted`);
  }
  // the token call itself failing: the reason, and no edit was ever opened
  const play = fakePlay({ fail: "token", failBody: { error: "invalid_grant", error_description: "Invalid JWT Signature." } }), l = logger();
  assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify(SA) }, play.fetch, l.log), 1);
  assert.match(l.out.join("\n"), /the access token: Google answered 403: Invalid JWT Signature\./);
  assert.deepEqual(play.calls.map(c => c.what), ["token"]);
});

test("no answer from the network is a clear line too, without the secret", async () => {
  const l = logger(), fetch = async () => { throw new Error(`connect ECONNREFUSED while sending ${SA.private_key}`); };
  assert.equal(await run(GOOD, { GOOGLE_PLAY_SA: JSON.stringify(SA) }, fetch, l.log), 1);
  assert.match(l.out.join("\n"), /the access token: no answer/);
  assert.ok(!l.out.join("\n").includes("PRIVATE KEY"));
});

test("release notes: one file per language of the listing, 1 to 500 characters each; a missing, empty or long one is named", () => {
  const notes = readNotes(fileURLToPath(new URL(NOTES, ROOT)));
  assert.deepEqual(notes.map(n => n.language), Object.values(LANGUAGES));
  const d = fs.mkdtempSync(path.join(dir, "notes-"));
  assert.throws(() => readNotes(d), /no release notes in en: .*en\.txt is missing/);
  for (const k of Object.keys(LANGUAGES)) fs.writeFileSync(path.join(d, k + ".txt"), "A note.\r\n");
  assert.deepEqual(readNotes(d).map(n => n.text), ["A note.", "A note.", "A note.", "A note."], "trimmed, line ends made plain");
  fs.writeFileSync(path.join(d, "pt.txt"), "x".repeat(NOTE_MAX + 1));
  assert.throws(() => readNotes(d), /notes in pt have 501 characters, Play takes 500/);
  fs.writeFileSync(path.join(d, "pt.txt"), "ж".repeat(NOTE_MAX));
  assert.equal(readNotes(d)[2].text.length, NOTE_MAX, "characters, not bytes");
  fs.writeFileSync(path.join(d, "ru.txt"), "  \n");
  assert.throws(() => readNotes(d), /notes in ru are empty/);
});

test("every release-notes folder in store/notes has the four languages within Play's limit, and is named by a plain version", () => {
  const base = fileURLToPath(new URL("store/notes/", ROOT)), folders = fs.readdirSync(base);
  assert.ok(folders.length >= 1);
  for (const f of folders) {
    assert.match(f, /^\d+\.\d+\.\d+$/, "a plain X.Y.Z (a release is never a -dev version)");
    assert.equal(readNotes(path.join(base, f)).length, 4, f);
  }
  assert.equal(plainVersion("1.0.1-dev"), "1.0.1");
  assert.equal(plainVersion("1.2.3"), "1.2.3");
});

test("the script holds no secret and reads the secret from the environment only", () => {
  const src = fs.readFileSync(new URL("scripts/play-upload.js", ROOT), "utf8");
  assert.ok(!/BEGIN (RSA |EC )?PRIVATE KEY-----\n/.test(src), "no key in the file");
  assert.equal([...src.matchAll(/process\.env|env\.GOOGLE_PLAY_SA/g)].length >= 1, true);
  assert.ok(!/console\.(log|error)\([^)]*(token|private_key|assertion)/i.test(src.replace(/\/\/.*$/gm, "")), "nothing prints the token, the key or the assertion");
  assert.ok(!/require\("(?!crypto|fs|path|\.\/cli|\.\/app-permissions)/.test(src), "dependency-free: node built-ins and our own scripts only");
});
