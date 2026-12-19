// SPEC-061 AC 1 / 2 / 6 / 10: the manifest of an Android app's game bundle (`app-update.json`) and the pure rules about it — no device, no DOM: scripts/app-bundle.js signs with them (it loads this file),
// app-update.js verifies and decides with them, the tests run both ends.
//   { version, srcHash, compat, minNative, built, issued, url, sha256, sig [, hold] [, rollback] }
// `version` is the build's commit sha, `built` its commit time (epoch seconds: a sha has no order, so "older than the running bundle" is decided by `built`), `issued` the signing time (epoch seconds; the app keeps the highest it has accepted and refuses a lower one, so an old signed manifest, a hold included, cannot be replayed: a rollback is a NEWER `issued` naming an older bundle), `minNative` the lowest app versionCode
// that can run it (android/native-version.json bundleNeeds), `sha256` the zip's hash, `sig` the ECDSA P-256 / SHA-256 signature (base64 of r||s, 64 bytes: the form WebCrypto verifies) over canonicalJson of every OTHER field — so hold and rollback are signed too.
// The public key is CFG.APP_UPDATE.PUBLIC_KEY (SPKI DER, base64); an empty key refuses every manifest (fail closed). Client module, depth 0.

const NAME = /^[0-9A-Za-z._-]{1,64}$/;
const uint = v => Number.isSafeInteger(v) && v >= 0;
const FIELDS = {
  version: v => NAME.test(v), srcHash: v => NAME.test(v), compat: uint, minNative: uint, built: uint, issued: uint,
  url: v => typeof v === "string" && /^[^\s"<>]{1,500}$/.test(v),   // where it may point is CFG.APP_UPDATE.BUNDLE_BASE's business (parseManifest's second argument)
  sha256: v => /^[0-9a-f]{64}$/.test(v), sig: v => /^[A-Za-z0-9+/]{86}==$/.test(v)   // a 64-byte signature is 88 base64 characters
};
const FLAGS = ["hold", "rollback"];
const MAX_TEXT = 4096;

/** the text the signature covers: the manifest without `sig`, keys sorted, no spaces (the one definition; the signer and the verifier both call it) */
export function signedText(m) {
  const { sig, ...rest } = m;
  return JSON.stringify(Object.fromEntries(Object.keys(rest).sort().map(k => [k, rest[k]])));
}

/** the checked manifest or null: every field of the format has its type, the url starts with `bundleBase` (when given), the two flags are booleans when present; other fields are kept (they are signed too) */
export function parseManifest(text, bundleBase = "") {
  try {
    if (typeof text !== "string" || text.length > MAX_TEXT) return null;
    const m = JSON.parse(text);
    if (!m || typeof m !== "object" || Array.isArray(m)) return null;
    if (Object.keys(FIELDS).some(k => !FIELDS[k](m[k]))) return null;
    if (FLAGS.some(k => k in m && typeof m[k] !== "boolean")) return null;
    if (!m.url.startsWith(bundleBase)) return null;
    return m;
  } catch { return null; }   // not JSON
}

const bytes = text => Uint8Array.from(atob(text), c => c.charCodeAt(0));

/** is `m.sig` the public key's ECDSA P-256 / SHA-256 signature over signedText(m); false for an empty key, no WebCrypto or any error: nothing unsigned is ever activated */
export async function verifyManifest(m, publicKey) {
  try {
    if (!publicKey) return false;
    const subtle = globalThis.crypto.subtle;
    const key = await subtle.importKey("spki", bytes(publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
    return await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, key, bytes(m.sig), new TextEncoder().encode(signedText(m)));
  } catch { return false; }
}

// the plugin keeps one string per bundle and the built-in files carry one in the page: "<built>-<version>" (the build's time rides in it because a sha has no order)
export const bundleTag = m => `${m.built}-${m.version}`;
/** "<built>-<version>" → { built, version }, or null */
export function parseTag(tag) {
  const t = /^(\d+)-(.+)$/.exec(tag ?? "");
  return t ? { built: Number(t[1]), version: t[2] } : null;
}

/**
 * What a verified manifest asks of this app: "replayed" (its `issued` is older than one the app has accepted: refused, a hold included) · "hold" (keep what runs) · "needsNative" (the bundle needs a newer app: the store's update) ·
 * "current" (this is the running bundle) · "bad" (this version did not start here and was rolled back: never tried again) · "older" (its build is older than the running bundle's and it is no signed rollback) ·
 * "switch" (download it and switch at a safe moment). `running` = { version, built } (the plugin's bundle, or the built-in files' stamp); `bad` = the versions that were rolled back; `issued` = the floor: the highest `issued` accepted so far, or the commit time of the files that run when that is later (a fresh install has accepted none).
 * @param {any} m @param {{ versionCode: number, running: null | { version: string, built: number }, bad?: string[], issued?: number }} app
 */
export function manifestVerdict(m, { versionCode, running, bad = [], issued = 0 }) {
  if (m.issued < issued) return "replayed";
  if (m.hold === true) return "hold";
  if (!(m.minNative <= versionCode)) return "needsNative";   // (not `>`: an app version that is no number — the plugin answered something odd — must not pass every bundle)
  if (running && m.version === running.version) return "current";
  if (bad.includes(m.version)) return "bad";
  if (running && m.built < running.built && m.rollback !== true) return "older";
  return "switch";
}
