// SPEC-087 AC 1: the save-version rule — an added field never raises SAVE_VERSION.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

test("SAVE_VERSION is 3", () => {
  const text = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "src", "client", "save.js"), "utf8")   // (a path, not new URL(…): knip would count it as an import of every export);
  const version = Number(/export const SAVE_VERSION = (\d+);/.exec(text)?.[1]);
  assert.equal(version, 3, "An added field never raises SAVE_VERSION (CLAUDE.md hard rule 7); a spec that must raise it changes this test.");
});
