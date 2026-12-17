// SPEC-056 AC 8: the Play screenshots (scripts/store-shots.js, `npm run store:shots`) — the lists the script works from: a phone set at 1920×1080 and two tablet sets at 1920×1200 (viewport × pixel ratio is the picture's size),
// 6 to 8 pictures a set (the home screen, a level in three worlds, the story, the map, the win screen, the online lobby), the pictures never committed. The pictures themselves are taken by the script, which checks every
// PNG's size against its set: they need a browser, so not here.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const { SETS, SHOTS } = createRequire(import.meta.url)("../../scripts/store-shots.js");
const text = f => readFileSync(new URL("../../" + f, import.meta.url), "utf8");

test("the three sets make the sizes Play takes: phone 1920×1080, 7\" and 10\" tablets 1920×1200", () => {
  assert.deepEqual(SETS.map(s => [s.id, s.size]), [["phone", [1920, 1080]], ["tablet7", [1920, 1200]], ["tablet10", [1920, 1200]]]);
  for (const s of SETS) {
    const [w, h] = [s.ctx.viewport.width * s.ctx.deviceScaleFactor, s.ctx.viewport.height * s.ctx.deviceScaleFactor];
    assert.deepEqual([w, h], s.size, `${s.id}: the viewport at its pixel ratio`);
    assert.ok(w / h >= 1.6 && w / h <= 16 / 9 + 0.001, `${s.id}: 16:9 or 16:10`);
    assert.ok(w >= 320 && w <= 3840 && h >= 320 && h <= 3840, `${s.id}: between 320 and 3840 px`);
  }
  assert.equal(SETS[0].query, "?phone=1", "the phone set is drawn with the phone layout");
  assert.ok(SETS.slice(1).every(s => s.query === "?phone=0"), "the tablets are drawn with the tablet (computer) layout");
});

test("6 to 8 pictures: the home screen, a level in three different worlds, the story, the map, the win screen and the online lobby", () => {
  assert.ok(SHOTS.length >= 6 && SHOTS.length <= 8, `${SHOTS.length} pictures`);
  assert.deepEqual(SHOTS.map(s => s.kind), ["home", "play", "play", "play", "story", "map", "win", "online"]);
  assert.equal(new Set(SHOTS.filter(s => s.kind === "play").map(s => s.world)).size, 3, "three worlds");
  assert.equal(new Set(SHOTS.map(s => s.file)).size, SHOTS.length, "one file each");
  assert.ok(SHOTS.every((s, i) => s.file.startsWith(String(i + 1).padStart(2, "0") + "-")), "numbered in the order of the listing");
});

test("the pictures are not committed, the script is wired to an npm command", () => {
  assert.match(text(".gitignore"), /^store\/shots\/$/m);
  const scripts = JSON.parse(text("package.json")).scripts;
  assert.equal(scripts["store:shots"], "node scripts/store-shots.js");
  assert.equal(scripts["store:assets"], "node scripts/store-assets.js");
});
