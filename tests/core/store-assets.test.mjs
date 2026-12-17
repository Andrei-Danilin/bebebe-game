// SPEC-056 AC 9: the pictures of the Play listing that are not screenshots (scripts/store-assets.js): the committed 512×512 icon is what Play takes, the feature graphic is made when the banner is there and skipped when it is
// not, and the title over it is the game's name. The icon file is read as PNG bytes (the core job has no node_modules); the graphic is made with sharp where sharp is installed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { ICON, GRAPHIC, TITLE, titleSvg, featureGraphic } = require("../../scripts/store-assets.js");
const ROOT = new URL("../../", import.meta.url);
let sharp = null;
try { sharp = require("sharp"); } catch { /* the dependency-free core job: the sharp tests skip */ }

test("the app icon is a 512×512, 32-bit PNG under 1 MB, committed", () => {
  const b = fs.readFileSync(new URL("store/" + ICON.file, ROOT));
  assert.equal(b.subarray(1, 4).toString(), "PNG");
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [512, 512]);
  assert.equal(b[24], 8, "8 bits a channel");
  assert.equal(b[25], 6, "colour type 6: red, green, blue and alpha");
  assert.ok(b.length < 1024 * 1024, `${b.length} bytes`);
});

test("the title over the graphic is the game's name, centred, the size of the picture", () => {
  const svg = titleSvg(GRAPHIC).toString();
  assert.match(svg, /^<svg [^>]*width="1024" height="500"/);
  assert.ok(svg.includes(">BeBeBe Atrapar</text>") && TITLE.text === "BeBeBe Atrapar");
  assert.ok(svg.includes('x="512"') && svg.includes('text-anchor="middle"'));
});

test("with no banner the graphic is skipped (null), not an error", async () => {
  assert.equal(await featureGraphic(path.join(os.tmpdir(), "no-such-banner.webp")), null);
});

test("with a banner the graphic is 1024×500, whatever the banner's size", { skip: sharp ? false : "sharp is not installed" }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-assets-")), banner = path.join(dir, "banner.png");
  try {
    await sharp({ create: { width: 1500, height: 700, channels: 3, background: "#3b82f6" } }).png().toFile(banner);
    const meta = await sharp(await featureGraphic(banner)).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [GRAPHIC.w, GRAPHIC.h, "png"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
