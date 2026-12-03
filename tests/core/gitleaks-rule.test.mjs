// SPEC-061: the custom gitleaks rule for a bare base64 EC P-256 PKCS8 private key (the form scripts/app-key.js prints). The sample is made at run time: no key, real-looking or not, is a literal in the repository.
import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";

const toml = fs.readFileSync(new URL("../../.gitleaks.toml", import.meta.url), "utf8");
const rule = /\[\[rules\]\]\nid = "ec-p256-pkcs8-base64"\ndescription = "[^"]+"\nregex = '''([^\n]+)'''\nkeywords = \[([^\]]+)\]/.exec(toml);
const regex = new RegExp(rule?.[1] ?? "(?!)");

test("the rule is in .gitleaks.toml, with its keyword", () => {
  assert.ok(rule, "[[rules]] id ec-p256-pkcs8-base64");
  assert.match(rule[2], /MIGHAgEAMBMGByqGSM49AgEG/);
});

test("it matches a P-256 PKCS8 key as scripts/app-key.js prints it, alone or inside text, and nothing public or foreign", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const secret = privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  assert.ok(regex.test(secret), "the bare key");
  assert.ok(regex.test(`gh secret set X --body "${secret}" # oops`), "inside a line of text");
  assert.ok(!regex.test(publicKey.export({ type: "spki", format: "der" }).toString("base64")), "the public key is not a secret");
  const p384 = crypto.generateKeyPairSync("ec", { namedCurve: "P-384" }).privateKey.export({ type: "pkcs8", format: "der" }).toString("base64");
  assert.ok(!regex.test(p384), "another curve's key has another header (and is not ours)");
  assert.ok(!regex.test("MIGHAgEAMBMGByqGSM49AgEG"), "the header alone is not a key");
});
