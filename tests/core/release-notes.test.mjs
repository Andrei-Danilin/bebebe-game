// SPEC-056 review fix: `npm run release -- X.Y.Z` refuses a plain version whose Play release notes (store/notes/X.Y.Z/, four languages) are not all there, before it writes anything; a pre-release version needs none.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { release, checkNotes } = require("../../scripts/release.js");
const clean = () => "";

test("a plain version with no notes folder is refused, naming the folder; a version with the notes passes; a pre-release needs none", () => {
  assert.throws(() => release("9.9.9", { dry: true, status: clean }), /store[\\/]notes[\\/]9\.9\.9: no release notes: .*9\.9\.9 does not exist/);
  assert.doesNotThrow(() => checkNotes("1.0.1"), "the notes this repository has for its first test version");
  assert.doesNotThrow(() => release("9.9.9-dev", { dry: true, status: clean }), "a -dev version is not a release");
  // the notes check is its own step: a stub passes it (right after a release the changelog's Unreleased is empty, which is the next check's error, not a notes one)
  let err = null;
  try { release("9.9.9", { dry: true, status: clean, notes: () => {} }); } catch (e) { err = e; }
  assert.ok(!err || !/store[\\/]notes/.test(err.message), `the stub passed the notes check: ${err && err.message}`);
});

test("the notes are checked before the tree and before anything is written", () => {
  const pkg = fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8");
  assert.throws(() => release("9.9.9", { status: () => " M src/x.js\n" }), /store[\\/]notes/, "the notes error comes first, and a missing one stops the run");
  assert.equal(fs.readFileSync(new URL("../../package.json", import.meta.url), "utf8"), pkg, "nothing was written");
});
