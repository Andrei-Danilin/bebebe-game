// SPEC-054 AC 9 (RR-40): the launcher icons, the monochrome layer and the splash — files and wiring, read as text and PNG headers (no sharp: the core job has no node_modules; the script's own run is
// `npm run app:icons`, and its determinism is checked here by the committed files matching the sizes it writes).
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const ROOT = new URL("../../", import.meta.url);
const text = f => fs.readFileSync(new URL(f, ROOT), "utf8").replace(/\r\n/g, "\n");
const RES = "android/app/src/main/res/";
const pngSize = f => { const b = fs.readFileSync(new URL(RES + f, ROOT)); assert.equal(b.subarray(1, 4).toString(), "PNG", f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

test("AC 9: the adaptive icon has a background, a foreground and a monochrome layer, for the square and the round icon", () => {
  for (const f of ["ic_launcher.xml", "ic_launcher_round.xml"]) {
    const xml = text(RES + "mipmap-anydpi-v26/" + f);
    assert.match(xml, /<background android:drawable="@color\/ic_launcher_background"\/>/, f);
    assert.match(xml, /<foreground android:drawable="@mipmap\/ic_launcher_foreground"\/>/, f);
    assert.match(xml, /<monochrome android:drawable="@mipmap\/ic_launcher_monochrome"\/>/, f + ": Android 13's themed icon");
  }
  assert.match(text(RES + "values/ic_launcher_background.xml"), /<color name="ic_launcher_background">#[0-9A-F]{6}<\/color>/);
  const m = text("android/app/src/main/AndroidManifest.xml");
  assert.match(m, /android:icon="@mipmap\/ic_launcher"/);
  assert.match(m, /android:roundIcon="@mipmap\/ic_launcher_round"/);
});

test("AC 9: every density has the layers at 108 dp and the legacy icons at 48 dp, and no other file is in a mipmap folder", () => {
  for (const [d, f] of Object.entries(DENSITIES)) {
    const layer = Math.round(108 * f), legacy = Math.round(48 * f);
    for (const n of ["ic_launcher_foreground", "ic_launcher_monochrome"]) assert.deepEqual(pngSize(`mipmap-${d}/${n}.png`), [layer, layer], `${d}/${n}`);
    for (const n of ["ic_launcher", "ic_launcher_round"]) assert.deepEqual(pngSize(`mipmap-${d}/${n}.png`), [legacy, legacy], `${d}/${n}`);
    assert.deepEqual(fs.readdirSync(new URL(RES + "mipmap-" + d, ROOT)).sort(), ["ic_launcher.png", "ic_launcher_foreground.png", "ic_launcher_monochrome.png", "ic_launcher_round.png"], `${d}: nothing of Capacitor's stock is left`);
  }
  assert.deepEqual(fs.readdirSync(new URL(RES + "mipmap-anydpi-v26", ROOT)).sort(), ["ic_launcher.xml", "ic_launcher_round.xml"]);
});

test("AC 9: Capacitor's stock icon vectors, splash pictures and sample tests are gone", () => {
  for (const gone of ["drawable-v24", "drawable-land-hdpi", "drawable-port-hdpi", "drawable-land-xxxhdpi", "drawable-port-mdpi", "drawable/splash.png", "drawable/ic_launcher_background.xml"]) assert.equal(fs.existsSync(new URL(RES + gone, ROOT)), false, gone);
  for (const gone of ["android/app/src/test", "android/app/src/androidTest"]) assert.equal(fs.existsSync(new URL(gone, ROOT)), false, gone + " (the template's placeholder tests)");
  const gradle = text("android/app/build.gradle");
  assert.doesNotMatch(gradle, /testImplementation|androidTestImplementation|testInstrumentationRunner/, "no test dependency without a test");
});

test("AC 9: the native splash — the game's paper colour and the picture, kept until the page hides it (or the backstop does)", () => {
  const manifest = JSON.parse(text("manifest.webmanifest"));
  assert.match(text(RES + "values/splash_background.xml"), new RegExp(`<color name="splash_background">${manifest.background_color.toUpperCase()}</color>`), "the paper colour of the web manifest");
  assert.deepEqual(pngSize("drawable-nodpi/splash_icon.png"), [960, 960]);
  const styles = text(RES + "values/styles.xml"), launch = /<style name="Base\.AppTheme\.NoActionBarLaunch" parent="Theme\.SplashScreen">([\s\S]*?)<\/style>/.exec(styles)?.[1] ?? "";
  assert.match(launch, /<item name="windowSplashScreenBackground">@color\/splash_background<\/item>/);
  assert.match(launch, /<item name="windowSplashScreenAnimatedIcon">@drawable\/splash_icon<\/item>/);
  assert.match(launch, /<item name="postSplashScreenTheme">@style\/AppTheme\.NoActionBar<\/item>/);
  assert.equal(JSON.parse(text("capacitor.config.json")).plugins.SplashScreen.launchAutoHide, true, "the page hides it at __bbReady; the native auto-hide (launchShowDuration, tests/core/native-splash.test.mjs) is the backstop");
  assert.equal(JSON.parse(text("package.json")).scripts["app:icons"], "node scripts/app-icons.js");
});

test("AC 9: manifest.webmanifest has an id and a language", () => {
  const m = JSON.parse(text("manifest.webmanifest"));
  assert.equal(m.id, "./");
  assert.equal(m.lang, "en");
});
