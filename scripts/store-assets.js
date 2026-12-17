// SPEC-056 AC 9: `npm run store:assets` — the two pictures of the Play listing that are not screenshots, into store/ (committed: they change only when the art does):
// - store/icon-512.png: the 512×512 app icon (Play's size, a PNG under 1 MB), the same cropped square of art/2_icon.webp (32-bit, with an alpha channel as Play asks) the PWA and launcher icons are made from (scripts/make-icons.js `square`), full bleed: Play rounds it itself;
// - store/feature-graphic-1024x500.png: the 1024×500 feature graphic, art/27_banner.webp (art brief prompt 27, no text in the art) covered to that size with the game's name drawn over it by this script. Andrei has not made the
//   banner yet: while art/27_banner.webp is missing the graphic is skipped with a message (exit 0), and the script makes it the day the file appears.
// The screenshots are `npm run store:shots`. sharp is needed only when a picture is made (a test imports the settings above it without it).
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "store");
const BANNER = path.join(ROOT, "art", "27_banner.webp");
const ICON = { file: "icon-512.png", size: 512 };
const GRAPHIC = { file: "feature-graphic-1024x500.png", w: 1024, h: 500 };
// the title over the banner: its words, size (a share of the height), its width (a share of the width: the line is stretched or squeezed to it, so any font fills the same room), the middle of the line (a share of the height), the game's yellow with the dark outline of its titles (LOOK.MENU_LOOK title / ink)
const TITLE = { text: "BeBeBe Atrapar", size: 0.2, width: 0.8, y: 0.8, fill: "#ffcf33", stroke: "#3d2b1f", strokeW: 0.045, font: "'Arial Black', 'Segoe UI Black', Arial, sans-serif" };

/** the title as an SVG the size of the graphic, drawn over the banner (a Buffer) */
function titleSvg({ w, h }, t = TITLE) {
  const size = Math.round(h * t.size), y = Math.round(h * t.y);
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><text x="${w / 2}" y="${y}" text-anchor="middle" dominant-baseline="middle" font-family="${t.font}" font-weight="900" font-size="${size}" textLength="${Math.round(w * t.width)}" lengthAdjust="spacingAndGlyphs" `
    + `fill="${t.fill}" stroke="${t.stroke}" stroke-width="${Math.round(h * t.strokeW)}" stroke-linejoin="round" paint-order="stroke">${t.text}</text></svg>`);
}

/** the 512×512 icon (a Buffer): the PWA icon's square, no palette (Play asks for a 32-bit PNG) */
async function iconPng(size = ICON.size) {
  const { square } = require("./make-icons");
  return (await square(size)).ensureAlpha().png({ compressionLevel: 9 }).toBuffer();
}

/** the feature graphic (a Buffer) from `banner`, or null while the banner is not there */
async function featureGraphic(banner = BANNER) {
  if (!fs.existsSync(banner)) return null;
  const sharp = require("sharp");
  return sharp(banner).removeAlpha().resize(GRAPHIC.w, GRAPHIC.h, { fit: "cover", position: "centre" }).composite([{ input: titleSvg(GRAPHIC) }]).png({ compressionLevel: 9 }).toBuffer();
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const icon = await iconPng();
  fs.writeFileSync(path.join(OUT, ICON.file), icon);
  console.log(`store/${ICON.file} ${(icon.length / 1024).toFixed(0)} KB`);
  const graphic = await featureGraphic();
  if (!graphic) { console.log(`store/${GRAPHIC.file}: skipped, ${path.relative(ROOT, BANNER)} is not there yet (art brief prompt 27); run this again when it is`); return; }
  fs.writeFileSync(path.join(OUT, GRAPHIC.file), graphic);
  console.log(`store/${GRAPHIC.file} ${(graphic.length / 1024).toFixed(0)} KB`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
module.exports = { ICON, GRAPHIC, TITLE, titleSvg, iconPng, featureGraphic };
