// SPEC-074 AC 6: the margin of the painted paper of every button picture is pinned. The game measures it on the canvas pixels of the loaded picture (src/client/inset.js, via artInset) and puts the label's
// padding inside the paper you see; if a button is redrawn and its margins move, this fails (re-record: node scripts/scan-insets.js, look at the diff). sharp is a dev dependency: where it is missing
// (the dependency-free core job) the scan is skipped; tests/art.spec.js checks the same fixture against what the page draws.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let sharpOk = true;
try { require.resolve("sharp"); } catch { sharpOk = false; }
const { scan, NAMES } = require("../../scripts/scan-insets.js");   // (sharp is required inside scan(), not here)
const fixture = JSON.parse(fs.readFileSync(new URL("../fixtures/button-insets.json", import.meta.url), "utf8"));

test("the fixture has every paper button (the values of PAPER_BTN in art.js) and sane margins", () => {
  const art = fs.readFileSync(new URL("../../src/client/art.js", import.meta.url), "utf8"), block = art.slice(art.indexOf("export const PAPER_BTN"), art.indexOf("})();", art.indexOf("export const PAPER_BTN")));
  const used = [...new Set([...block.matchAll(/"(btn_\w+)"/g)].map(m => m[1]))];
  assert.deepEqual(Object.keys(fixture).sort(), used.sort(), "a paper button of art.js has no scanned margins (node scripts/scan-insets.js, after adding its name to NAMES)");
  assert.deepEqual(NAMES.slice().sort(), used.sort());
  for (const [name, v] of Object.entries(fixture)) for (const k of ["l", "r", "t", "b"]) assert.ok(v[k] > 0 && v[k] < v[k === "l" || k === "r" ? "w" : "h"] * 0.3, `${name}.${k} = ${v[k]} is inside the nine-piece corner`);
});

test("the margins the pictures give are the fixture's (±1 source px)", { skip: !sharpOk && "sharp is not installed" }, async () => {
  const now = await scan(), bad = [];
  for (const [name, v] of Object.entries(now)) for (const k of ["w", "h", "l", "r", "t", "b"]) if (Math.abs(fixture[name][k] - v[k]) > (k === "w" || k === "h" ? 0 : 1)) bad.push(`${name}.${k}: fixture ${fixture[name][k]}, picture ${v[k]}`);
  assert.deepEqual(bad, [], "a button picture changed: node scripts/scan-insets.js");
});

test("insetOf: a scribble in a few rows does not move the edge; a missing or empty picture gives zeros", async () => {
  const { insetOf } = await import("../../src/client/inset.js");
  const W = 20, H = 30, px = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 4; x < 16; x++) px[(y * W + x) * 4 + 3] = 255;   // paper in columns 4..15, all rows
  px[(15 * W + 0) * 4 + 3] = 255;                                                         // one stray stroke at the very left of one row
  const v = insetOf(px, W, H, 128, 0.5);
  assert.deepEqual([v.l, v.r].map(q => Math.round(q * W)), [4, 4], "the edge is where most rows have paper");
  assert.deepEqual(insetOf(new Uint8Array(W * H * 4), W, H, 128, 0.5), { l: 0, r: 0, t: 0, b: 0 });
});
