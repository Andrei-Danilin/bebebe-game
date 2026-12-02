// SPEC-074 AC 6: where the painted paper of each button picture starts, scanned from assets/*.webp with sharp (a dev dependency) by the same function the game runs on the canvas pixels (src/client/inset.js).
//   node scripts/scan-insets.js   writes tests/fixtures/button-insets.json (run it after a button is redrawn: `npm run assets`, then this, and look at the diff); tests/core/art-insets.test.mjs is the check
// The numbers are source pixels of each picture: { w, h, l, r, t, b } (the margin left / right / top / bottom of the opaque paper). tests/core/art-insets.test.mjs and tests/art.spec.js read the fixture.
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const FIXTURE = path.join(ROOT, "tests", "fixtures", "button-insets.json");
const NAMES = ["btn_green", "btn_pink", "btn_orange", "btn_grey", "btn_purple", "btn_blue"];   // the paper buttons: the values of PAPER_BTN in src/client/art.js (the test checks it)

/** the margins of every paper button picture in source pixels → { name: { w, h, l, r, t, b } } */
async function scan() {
  const sharp = require("sharp");
  const { insetOf } = await import("../src/client/inset.js");
  const { LOOK } = await import("../src/client/look.js");
  const out = {};
  for (const name of NAMES) {
    const { data, info } = await sharp(path.join(ROOT, "assets", name + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const v = insetOf(data, info.width, info.height, LOOK.PAPER.insetAlpha, LOOK.PAPER.insetCover);
    out[name] = { w: info.width, h: info.height, l: Math.round(v.l * info.width), r: Math.round(v.r * info.width), t: Math.round(v.t * info.height), b: Math.round(v.b * info.height) };
  }
  return out;
}

async function main() {
  fs.writeFileSync(FIXTURE, JSON.stringify(await scan(), null, 1) + String.fromCharCode(10));
  console.log("button insets: written " + path.relative(ROOT, FIXTURE));
}

if (require.main === module) main().catch(e => { console.error(e); process.exitCode = 1; });
module.exports = { scan, NAMES, FIXTURE };
