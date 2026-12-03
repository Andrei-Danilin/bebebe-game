// SPEC-061 AC 1 / 2 / 6 / 10: the manifest of an Android app's game bundle (`app-update.json`) and the pure rules about it — no device, no DOM: scripts/app-bundle.js signs with them (it loads this file),
// app-update.js verifies and decides with them, the tests run both ends.
//   { version, srcHash, compat, minNative, built, url, sha256, sig [, hold] [, rollback] }
// `version` is the build's commit sha, `built` its commit time (epoch seconds: a sha has no order, so "older than the running bundle" is decided by `built`), `minNative` the lowest app versionCode
// that can run it (android/native-version.json bundleNeeds), `sha256` the zip's hash, `sig` the Ed25519 signature (base64) over canonicalJson of every OTHER field — so hold and rollback are signed too.
// The public key is CFG.APP_UPDATE.PUBLIC_KEY (the raw 32 bytes, base64); an empty key refuses every manifest (fail closed). Client module, depth 0.

const NAME = /^[0-9A-Za-z._-]{1,64}$/;
const uint = v => Number.isSafeInteger(v) && v >= 0;
const FIELDS = {
  version: v => NAME.test(v), srcHash: v => NAME.test(v), compat: uint, minNative: uint, built: uint,
  url: v => typeof v === "string" && /^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2):\d+\/)[^\s"<>]{1,500}$/.test(v),   // https, or the emulator smoke's own server (loopback, or the emulator's alias of its host: the manifest is signed, the address cannot change on the way)
  sha256: v => /^[0-9a-f]{64}$/.test(v), sig: v => /^[A-Za-z0-9+/]{86}==$/.test(v)   // a 64-byte signature is 88 base64 characters
};
const FLAGS = ["hold", "rollback"];
const MAX_TEXT = 4096;

/** the text the signature covers: the manifest without `sig`, keys sorted, no spaces (the one definition; the signer and the verifier both call it) */
export function signedText(m) {
  const { sig, ...rest } = m;
  return JSON.stringify(Object.fromEntries(Object.keys(rest).sort().map(k => [k, rest[k]])));
}

/** the checked manifest or null: every field of the format has its type, the two flags are booleans when present; other fields are kept (they are signed too) */
export function parseManifest(text) {
  try {
    if (typeof text !== "string" || text.length > MAX_TEXT) return null;
    const m = JSON.parse(text);
    if (!m || typeof m !== "object" || Array.isArray(m)) return null;
    if (Object.keys(FIELDS).some(k => !FIELDS[k](m[k]))) return null;
    if (FLAGS.some(k => k in m && typeof m[k] !== "boolean")) return null;
    return m;
  } catch (e) { return null; }   // not JSON
}

const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/** is `m.sig` the public key's signature over signedText(m); false for an empty key, a missing WebCrypto Ed25519 (an old WebView) or any error: nothing unsigned is ever activated */
export async function verifyManifest(m, publicKey) {
  try {
    if (!publicKey) return false;
    const subtle = globalThis.crypto.subtle;
    const key = await subtle.importKey("raw", bytes(publicKey), { name: "Ed25519" }, false, ["verify"]);
    return await subtle.verify({ name: "Ed25519" }, key, bytes(m.sig), new TextEncoder().encode(signedText(m)));
  } catch (e) { return false; }
}

/** does this WebView's WebCrypto know Ed25519 (Chrome 137 and newer do): false is why every manifest is refused there */
export async function ed25519Supported() {
  try { await globalThis.crypto.subtle.generateKey({ name: "Ed25519" }, false, ["sign", "verify"]); return true; } catch (e) { return false; }
}

/**
 * What a verified manifest asks of this app: "hold" (keep what runs) · "needsNative" (the bundle needs a newer app: the store's update) · "current" (this is the running bundle) ·
 * "bad" (this version did not start here and was rolled back: never tried again) · "older" (its build is older than the running bundle's and it is no signed rollback) · "switch" (download it and switch at a safe moment).
 * `running` = { version, built }: null for the app's built-in files (every bundle is newer than them); `bad` = the versions that were rolled back.
 * @param {any} m @param {{ versionCode: number, running: null | { version: string, built: number }, bad?: string[] }} app
 */
export function manifestVerdict(m, { versionCode, running, bad = [] }) {
  if (m.hold === true) return "hold";
  if (m.minNative > versionCode) return "needsNative";
  if (running && m.version === running.version) return "current";
  if (bad.includes(m.version)) return "bad";
  if (running && m.built < running.built && m.rollback !== true) return "older";
  return "switch";
}
