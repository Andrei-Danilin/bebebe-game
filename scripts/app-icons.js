// SPEC-054 AC 9 (RR-40): the Android launcher icons and the splash picture, made from the same drawn icon as the PWA's (art/2_icon.webp, scripts/make-icons.js: its crop and its edge colour).
//   npm run app:icons        (sharp; deterministic: a second run changes no byte)
// Writes into android/app/src/main/res/:
// - mipmap-<density>/ic_launcher_foreground.png: the adaptive icon's foreground, a 108 dp layer; the picture takes PICTURE of it, centred (the dad and the kid sit well inside the 66 % safe zone, the blue of the
//   picture's edge runs on into the background layer, which is that blue);
// - mipmap-<density>/ic_launcher_monochrome.png: the same layer as one colour (alpha only), the subject cut from the blue — Android 13's themed icon paints it in the user's colour;
// - mipmap-<density>/ic_launcher.png and ic_launcher_round.png: the icons of Android 7 and older (a rounded square, a circle);
// - mipmap-anydpi-v26/ic_launcher.xml and ic_launcher_round.xml: background + foreground + monochrome; values/ic_launcher_background.xml: the blue;
// - drawable-nodpi/splash_icon.png (the picture in a circle, in the middle two thirds of its canvas, which is what the Android 12 splash shows) and values/splash_background.xml: the game's paper colour
//   (manifest.webmanifest background_color — the one place that names it for the shell).
// tests/core/app-icons.test.mjs checks that every file the XML names is there at the right size.
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { square, edgeColor, roundMask, masked } = require("./make-icons");

const ROOT = path.resolve(__dirname, "..");
const RES = path.join(ROOT, "android", "app", "src", "main", "res");
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
const LAYER_DP = 108, LEGACY_DP = 48;
const PICTURE = 0.72;                 // share of the 108 dp layer the picture takes (the visible mask is 72 dp = two thirds)
const FAR = 90;                       // colour distance from the edge blue above which a pixel is the subject (monochrome)
const SPLASH_PX = 960, SPLASH_CIRCLE = 2 / 3;
const PNG = { compressionLevel: 9, palette: true, quality: 90, effort: 10 };
const hex = c => "#" + [c.r, c.g, c.b].map(v => v.toString(16).padStart(2, "0")).join("");

const circle = size => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`);
const onLayer = (picture, layer) => { const pad = Math.floor((layer - picture) / 2); return { top: pad, bottom: layer - picture - pad, left: pad, right: layer - picture - pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }; };
const foreground = async layer => { const inner = Math.round(layer * PICTURE); return (await square(inner)).ensureAlpha().extend(onLayer(inner, layer)).png(PNG).toBuffer(); };

// the subject of the picture as a one-channel mask, size `inner`: not the blue of the edge, smoothed so that specks fill in and the edge is soft
async function subject(inner) {
  const bg = await edgeColor();
  const { data, info } = await (await square(inner)).raw().toBuffer({ resolveWithObject: true });
  const alpha = Buffer.alloc(info.width * info.height);
  for (let p = 0; p < alpha.length; p++) {
    const i = p * info.channels;
    alpha[p] = Math.hypot(data[i] - bg.r, data[i + 1] - bg.g, data[i + 2] - bg.b) > FAR ? 255 : 0;
  }
  return sharp(alpha, { raw: { width: info.width, height: info.height, channels: 1 } }).blur(4).threshold(90).blur(1).extractChannel(0).raw().toBuffer();
}
async function monochrome(layer) {
  const inner = Math.round(layer * PICTURE);
  const alpha = await sharp(await subject(inner), { raw: { width: inner, height: inner, channels: 1 } }).extend({ ...onLayer(inner, layer), background: "#000000" }).extractChannel(0).raw().toBuffer();
  return sharp({ create: { width: layer, height: layer, channels: 3, background: "#000000" } }).joinChannel(alpha, { raw: { width: layer, height: layer, channels: 1 } }).png({ compressionLevel: 9 }).toBuffer();   // no palette: the colour stays black, only the alpha is the shape
}
async function splashIcon() {
  const inner = Math.round(SPLASH_PX * SPLASH_CIRCLE), pad = (SPLASH_PX - inner) / 2;
  const disc = await masked(inner, circle(inner));
  return sharp(disc).extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } }).png(PNG).toBuffer();
}

const adaptive = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/ic_launcher_background"/>
    <foreground android:drawable="@mipmap/ic_launcher_foreground"/>
    <monochrome android:drawable="@mipmap/ic_launcher_monochrome"/>
</adaptive-icon>
`;
const colorFile = (name, value) => `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="${name}">${value}</color>\n</resources>\n`;

async function files() {
  const out = new Map();
  for (const [d, f] of Object.entries(DENSITIES)) {
    const dir = "mipmap-" + d, legacy = Math.round(LEGACY_DP * f), layer = Math.round(LAYER_DP * f);
    out.set(`${dir}/ic_launcher.png`, await masked(legacy, roundMask(legacy)));
    out.set(`${dir}/ic_launcher_round.png`, await masked(legacy, circle(legacy)));
    out.set(`${dir}/ic_launcher_foreground.png`, await foreground(layer));
    out.set(`${dir}/ic_launcher_monochrome.png`, await monochrome(layer));
  }
  out.set("mipmap-anydpi-v26/ic_launcher.xml", adaptive);
  out.set("mipmap-anydpi-v26/ic_launcher_round.xml", adaptive);
  out.set("values/ic_launcher_background.xml", colorFile("ic_launcher_background", hex(await edgeColor()).toUpperCase()));
  out.set("values/splash_background.xml", colorFile("splash_background", JSON.parse(fs.readFileSync(path.join(ROOT, "manifest.webmanifest"), "utf8")).background_color.toUpperCase()));
  out.set("drawable-nodpi/splash_icon.png", await splashIcon());
  return out;
}

async function main() {
  const out = await files();
  for (const [file, data] of out) {
    fs.mkdirSync(path.dirname(path.join(RES, file)), { recursive: true });
    fs.writeFileSync(path.join(RES, file), data);
  }
  console.log(`app-icons: ${out.size} files in android/app/src/main/res/`);
}

if (require.main === module) main().catch(e => { console.error(e); process.exit(1); });
