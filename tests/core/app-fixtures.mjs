// What the tests of the app's game updates share: a throwaway P-256 key pair made in memory (never written, never printed), the fields of a manifest and a function that signs one with the REAL signer
// (scripts/app-bundle.js sign) — so a test of the app's rules and the script that signs cannot drift apart.
import { createRequire } from "node:module";
import { signedText } from "../../src/client/app-manifest.js";

const require = createRequire(import.meta.url);
const { newKeyPair } = require("../../scripts/app-key.js");
const { sign } = require("../../scripts/app-bundle.js");

export { newKeyPair, sign };
export const pair = newKeyPair();
export const BASE = "https://example.test/app/";
export const FIELDS = { version: "aaaa1111", srcHash: "bbbb2222", compat: 1, minNative: 10001, built: 1000, issued: 5000, url: `${BASE}app-bundle-aaaa1111.zip`, sha256: "ab".repeat(32) };
/** a signed manifest: `extra` fields are signed with the rest; `key` signs (default: the pair above) */
export const manifest = (extra = {}, key = pair.privateKey) => {
  const fields = { ...FIELDS, ...extra };
  return { ...fields, sig: sign(signedText(fields), key) };
};
