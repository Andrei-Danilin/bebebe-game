// SPEC-061 AC 2: scripts/app-key.js makes the bundle signing pair. The test makes a throwaway pair in memory (nothing is written or printed) and checks the shapes by what they do, so a failure message never holds a key.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";

const { newKeyPair, instructions } = createRequire(import.meta.url)("../../scripts/app-key.js");
const b64 = s => Buffer.from(s, "base64");

test("the pair is a PKCS8 P-256 private key and an SPKI public key that belong together, and the signature form is the one WebCrypto verifies", async () => {
  const { privateKey, publicKey } = newKeyPair();
  const priv = crypto.createPrivateKey({ key: b64(privateKey), format: "der", type: "pkcs8" });
  assert.equal(priv.asymmetricKeyType, "ec");
  assert.equal(priv.asymmetricKeyDetails.namedCurve, "prime256v1", "P-256");
  const pub = crypto.createPublicKey({ key: b64(publicKey), format: "der", type: "spki" });
  assert.equal(pub.asymmetricKeyDetails.namedCurve, "prime256v1");
  const data = Buffer.from("hello"), sig = crypto.sign("sha256", data, { key: priv, dsaEncoding: "ieee-p1363" });
  assert.equal(sig.length, 64, "r||s");
  assert.equal(crypto.verify("sha256", data, { key: pub, dsaEncoding: "ieee-p1363" }, sig), true);
  // the page imports the same text with WebCrypto (SPKI) and verifies the same bytes
  const subtle = globalThis.crypto.subtle, imported = await subtle.importKey("spki", b64(publicKey), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]);
  assert.equal(await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, imported, sig, data), true);
  const der = crypto.sign("sha256", data, priv);
  assert.equal(await subtle.verify({ name: "ECDSA", hash: "SHA-256" }, imported, der, data), false, "a DER signature (Node's default) does not verify in WebCrypto: the form matters");
});

test("the generator is injectable and two calls make two pairs", () => {
  const fake = { export: ({ type }) => Buffer.from(type === "pkcs8" ? "private" : "public") };
  const asked = [];
  const out = newKeyPair((...args) => { asked.push(args); return { privateKey: fake, publicKey: fake }; });
  assert.deepEqual(asked, [["ec", { namedCurve: "P-256" }]]);
  assert.equal(b64(out.privateKey).toString(), "private");
  assert.equal(b64(out.publicKey).toString(), "public");
  assert.notEqual(newKeyPair().publicKey, newKeyPair().publicKey);
});

test("the printed text names the secret, the password manager, the public key's place, and carries both halves", () => {
  const text = instructions({ privateKey: "PRIV-X", publicKey: "PUB-X" });
  assert.ok(text.includes("PRIV-X") && text.includes("PUB-X"));
  for (const word of ["gh secret set APP_BUNDLE_SIGNING_KEY", "password manager", "DEPLOY.APP_UPDATE.PUBLIC_KEY"]) assert.ok(text.includes(word), `the text says ${word}`);
});

test("the script writes no file and takes only --new (no key is made without it)", () => {
  const src = fs.readFileSync(new URL("../../scripts/app-key.js", import.meta.url), "utf8");
  assert.ok(!/writeFile|appendFile|createWriteStream/.test(src), "app-key.js never writes a file");
  assert.match(src, /process\.argv\[2\] !== "--new"/);
});
