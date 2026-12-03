// SPEC-061 AC 2: `node scripts/app-key.js --new` makes the Ed25519 key pair that signs the Android app's game bundles and PRINTS it (writes no file). Andrei runs it once, in his own terminal:
//   - the private key (PKCS8, base64) goes into the GitHub secret APP_BUNDLE_SIGNING_KEY (`gh secret set APP_BUNDLE_SIGNING_KEY`, typed or pasted by him) and into his password manager + an offline backup;
//   - the public key (the raw 32 bytes, base64: what the app's WebCrypto verifier imports) goes to DEPLOY.APP_UPDATE.PUBLIC_KEY of src/core/deploy.js (the run does it from the printed text).
// The private key is never in the repository, a test or a log (hard rule 9): tests only call newKeyPair() in memory. Node built-ins only.
const crypto = require("crypto");

/** a fresh pair as base64 text: { privateKey: PKCS8 DER, publicKey: raw 32 bytes }; `generate` is injectable for the tests */
function newKeyPair(generate = crypto.generateKeyPairSync) {
  const { privateKey, publicKey } = generate("ed25519");
  return {
    privateKey: privateKey.export({ type: "pkcs8", format: "der" }).toString("base64"),
    publicKey: publicKey.export({ type: "spki", format: "der" }).subarray(-32).toString("base64")   // the SPKI header is 12 bytes, the raw key the last 32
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
  if (process.argv[2] !== "--new" || process.argv.length > 3) { console.error("usage: node scripts/app-key.js --new   (prints a new Ed25519 pair for the app bundles; writes no file)"); process.exit(2); }
  console.log(instructions(newKeyPair()));
}

module.exports = { newKeyPair, instructions };
