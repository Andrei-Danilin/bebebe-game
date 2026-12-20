// SPEC-056 AC 9: the pictures of the Play listing that are not screenshots (scripts/store-assets.js): the committed 512×512 icon is what Play takes, the feature graphic is made from the artist's titled banner when it is there (no overlay), else from the plain banner with the game's name over it, and skipped when neither is there. The icon file is read as PNG bytes (the core job has no node_modules); the graphic is made with sharp where sharp is installed.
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

const NONE = path.join(os.tmpdir(), "no-such-banner.webp");

test("with no banner the graphic is skipped (null), not an error", async () => {
  assert.equal(await featureGraphic(NONE, NONE), null);
});

async function withBanners(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "store-assets-"));
  try { await fn(dir); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const solid = (file, background) => sharp({ create: { width: 1500, height: 700, channels: 3, background } }).png().toFile(file);

test("with a plain banner the graphic is 1024×500 with the title over it, whatever the banner's size", { skip: sharp ? false : "sharp is not installed" }, async () => {
  await withBanners(async dir => {
    const banner = path.join(dir, "banner.png");
    await solid(banner, "#3b82f6");
    const out = await featureGraphic(banner, NONE);
    const meta = await sharp(out).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [GRAPHIC.w, GRAPHIC.h, "png"]);
    const plain = await sharp(banner).resize(GRAPHIC.w, GRAPHIC.h).png().toBuffer();
    assert.notDeepEqual(out, plain, "the script drew its title");
  });
});

test("with a titled banner the graphic is that picture covered to 1024×500, no overlay of ours", { skip: sharp ? false : "sharp is not installed" }, async () => {
  await withBanners(async dir => {
    const banner = path.join(dir, "banner.png"), titled = path.join(dir, "titled.png");
    await solid(banner, "#3b82f6");
    await solid(titled, "#ef4444");
    const out = await featureGraphic(banner, titled);
    const meta = await sharp(out).metadata();
    assert.deepEqual([meta.width, meta.height, meta.format], [GRAPHIC.w, GRAPHIC.h, "png"]);
    const { data } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const px = (x, y) => [...data.subarray((y * GRAPHIC.w + x) * 3, (y * GRAPHIC.w + x) * 3 + 3)];
    assert.deepEqual([px(512, 400), px(512, 250)], [[239, 68, 68], [239, 68, 68]], "the titled picture only, the title's place included");
  });
});
