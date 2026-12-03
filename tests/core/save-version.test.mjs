// SPEC-087 AC 1: the save-version rule — an added field never raises SAVE_VERSION.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

test("SAVE_VERSION is 3", () => {
  const text = readFileSync(new URL("../../src/client/save.js", import.meta.url), "utf8");
  const version = Number(/export const SAVE_VERSION = (\d+);/.exec(text)?.[1]);
  assert.equal(version, 3, "An added field never raises SAVE_VERSION (CLAUDE.md hard rule 7); a spec that must raise it changes this test.");
});
