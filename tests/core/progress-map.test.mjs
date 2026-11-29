// SPEC-013 review fix M2: the owner's compact map has ONE encoder, ONE decoder and ONE "may this level be played?" rule (core/progress-rules.js), used by the client that sends
// it, the picker that offers levels and the Room that checks them
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, WORLDS, freshProgress, levelOpenOnMap, levelsPerWorld, mapOfProgress, progressOfMap, worldOpen } from "../../src/core/index.js";

const progressWith = () => {
  const p = freshProgress(), L = levelsPerWorld();
  for (let n = 1; n <= L; n++) { p.worlds.park.won[n] = true; p.worlds.park.stars[n] = 1 + (n % CFG.STARS_PER_LEVEL); }
  p.worlds.park.unlocked = L;
  p.worlds.field.unlocked = 4; p.worlds.field.won[1] = true; p.worlds.field.stars[1] = 2;
  return p;
};

test("map → progress → map is stable, and the decoded progress says the same about every world", () => {
  const p = progressWith(), map = mapOfProgress(p);
  const back = progressOfMap(map);
  assert.deepEqual(mapOfProgress(back), map);
  for (const w of WORLDS) assert.equal(worldOpen(w, back).open, worldOpen(w, p).open, w);
  assert.ok(JSON.stringify(map).length < 700, "six worlds stay small");
});

test("levelOpenOnMap: the map's claim, the unlocked level and the core's rule must all agree; the host's entitlement closes bought worlds", () => {
  const p = progressWith(), map = mapOfProgress(p);
  assert.equal(levelOpenOnMap(map, "park", 7), true);
  assert.equal(levelOpenOnMap(map, "field", 4), true);
  assert.equal(levelOpenOnMap(map, "field", 5), false, "not unlocked yet");
  assert.equal(levelOpenOnMap(map, "city", 1), false, "the Field is not finished");
  assert.equal(levelOpenOnMap(map, "nowhere", 1), false);
  assert.equal(levelOpenOnMap(map, "park", 0), false);
  assert.equal(levelOpenOnMap(null, "park", 1), true, "no map yet: a fresh save has the Park");
  assert.equal(levelOpenOnMap(null, "park", 2), false);
  assert.equal(levelOpenOnMap(map, "field", 1, "free"), false, "a free host: the Field is a purchase");
  assert.equal(levelOpenOnMap({ ...map, city: { ...map.city, open: true, unlocked: 1 } }, "city", 1), false, "an open claim with no progress behind it: the core's rules decide");
  // the picker (client) asks the same function with the map of its own progress: what it offers is what the Room accepts
  for (const w of WORLDS) for (let n = 1; n <= levelsPerWorld(); n++) assert.equal(levelOpenOnMap(mapOfProgress(p, "free"), w, n, "free"), levelOpenOnMap(map, w, n, "free"), `${w} ${n}`);
});
