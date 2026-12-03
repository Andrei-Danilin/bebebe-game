// SPEC-061 AC 2: scripts/app-key.js makes the bundle signing pair. The test makes a throwaway pair in memory (nothing is written or printed) and checks the shapes by what they do, so a failure message never holds a key.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import { createRequire } from "node:module";

const { newKeyPair, instructions } = createRequire(import.meta.url)("../../scripts/app-key.js");
const b64 = s => Buffer.from(s, "base64");

test("the pair is a PKCS8 private key and a raw 32-byte public key that belong together", () => {
  const { privateKey, publicKey } = newKeyPair();
  assert.equal(b64(publicKey).length, 32);
  const priv = crypto.createPrivateKey({ key: b64(privateKey), format: "der", type: "pkcs8" });
  assert.equal(priv.asymmetricKeyType, "ed25519");
  const spki = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), b64(publicKey)]);   // the fixed Ed25519 SPKI header + the raw key
  const pub = crypto.createPublicKey({ key: spki, format: "der", type: "spki" });
  const data = Buffer.from("hello");
  assert.equal(crypto.verify(null, data, pub, crypto.sign(null, data, priv)), true);
});

test("the generator is injectable and two calls make two pairs", () => {
  const fake = { export: ({ type }) => Buffer.from(type === "pkcs8" ? "private" : "x".repeat(12) + "y".repeat(32)) };
  const out = newKeyPair(() => ({ privateKey: fake, publicKey: fake }));
  assert.equal(b64(out.privateKey).toString(), "private");
  assert.equal(b64(out.publicKey).toString(), "y".repeat(32));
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
