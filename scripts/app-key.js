// SPEC-061 AC 2: `node scripts/app-key.js --new` makes the ECDSA P-256 key pair that signs the Android app's game bundles and PRINTS it (writes no file). Andrei runs it once, in his own terminal:
//   - the private key (PKCS8, base64) goes into the GitHub secret APP_BUNDLE_SIGNING_KEY (`gh secret set APP_BUNDLE_SIGNING_KEY`, typed or pasted by him) and into his password manager + an offline backup;
//   - the public key (SPKI DER, base64: what the app's WebCrypto verifier imports with importKey("spki", …)) goes to DEPLOY.APP_UPDATE.PUBLIC_KEY of src/core/deploy.js (the run does it from the printed text).
// Why P-256 and not Ed25519 (SPEC-061 deviation, 2026-12-03): WebCrypto has ECDSA P-256 on every WebView, Ed25519 only from Chrome 137 (the CI emulator's WebView is Chrome 113): no vendored crypto, no native code.
// The private key is never in the repository, a test or a log (hard rule 9): tests only call newKeyPair() in memory. Node built-ins only.
const crypto = require("crypto");

/** a fresh pair as base64 text: { privateKey: PKCS8 DER, publicKey: SPKI DER }; `generate` is injectable for the tests */
function newKeyPair(generate = crypto.generateKeyPairSync) {
  const { privateKey, publicKey } = generate("ec", { namedCurve: "P-256" });
  return {
    privateKey: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
    publicKey: publicKey.export({ type: "spki", format: "der" }).toString("base64")
  };
}

/** the text the script prints: the pair and what to do with each half */
function instructions({ privateKey, publicKey }) {
  return [
    "PRIVATE KEY (secret: never commit it, never paste it anywhere but the two places below):",
    privateKey,
    "",
    "PUBLIC KEY (not a secret; goes into the app):",
    publicKey,
    "",
    "1. Save the private key now: `gh secret set APP_BUNDLE_SIGNING_KEY` (paste it when asked), and in your password manager plus an offline backup (D-6).",
    "2. Give the public key to the run: it becomes DEPLOY.APP_UPDATE.PUBLIC_KEY in src/core/deploy.js.",
    "3. Close this terminal window or clear its history: the private key was printed here."
  ].join("\n");
}

if (require.main === module) {
  if (process.argv[2] !== "--new" || process.argv.length > 3) { console.error("usage: node scripts/app-key.js --new   (prints a new ECDSA P-256 pair for the app bundles; writes no file)"); process.exit(2); }
  console.log(instructions(newKeyPair()));
}

module.exports = { newKeyPair, instructions };
