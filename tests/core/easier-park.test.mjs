// SPEC-108: the Park is gentler — Dad is slower and rests longer after a push (WORLD_EASE, one table keyed like WORLD_DIFFICULTY);
// every other world is exactly as it was (the kids' numbers: the 2026-12-19 decision). Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, WORLDS, createGame, difficulty, step, worldEase } from "../../src/core/index.js";

const DT = CFG.STEP;
// Dad's [chase, search, patrol] before SPEC-108 at levels 1 / 10 / 20 (20 is the boss), recorded from master
const BEFORE = {
  park: [[112, 95.2, 70], [122.8, 106, 75.4], [139.8, 123, 86.4]], field: [[117, 100.2, 72.5], [127.8, 111, 77.9], [142.5, 128, 88.9]],
  city: [[122, 105.2, 75], [132.8, 116, 80.4], [142.5, 133, 91.4]], school: [[127, 110.2, 77.5], [137.8, 121, 82.9], [142.5, 138, 93.9]],
  beach: [[127, 110.2, 77.5], [137.8, 121, 82.9], [142.5, 133, 88.9]], winter: [[130, 113.2, 79], [140.8, 124, 84.4], [142.5, 136, 90.4]],
};
const LEVELS = [1, 10, 20];
test("only the Park has an ease, and it is gentler than 1 on both numbers", () => {
  assert.deepEqual(Object.keys(CFG.WORLD_EASE), ["park"]);
  const { speed, recover } = worldEase("park");
  assert.ok(speed < 1 && speed >= 0.8, `Dad's speed in the Park × ${speed}`);
  assert.ok(recover > 1, `the rest after a push in the Park × ${recover}`);
  for (const w of WORLDS.filter(x => x !== "park")) assert.deepEqual(worldEase(w), { speed: 1, recover: 1 }, w);
  assert.deepEqual(worldEase("nowhere"), { speed: 1, recover: 1 });
});

test("Park Dad is slower on every checked level (the boss too), the other worlds keep their speeds exactly", () => {
  for (const w of WORLDS) {
    const mul = w === "park" ? CFG.WORLD_EASE.park.speed : 1;
    LEVELS.forEach((n, i) => {
      const d = difficulty(w, n);
      [d.chase, d.search, d.patrol].forEach((v, k) => assert.ok(Math.abs(v - BEFORE[w][i][k] * mul) < 1e-6, `${w} ${n} #${k}: ${v}`));
    });
  }
  assert.ok(difficulty("park", 1).chase < 100 && difficulty("park", 1).patrol < 62, "Park 1: chase 112 → under 100, patrol 70 → under 62");
});

// Dad at (1500,900) facing +x pushes the kid standing in front of him; the rest after that push is noPush
function restAfterPush(world) {
  const g = createGame({ world, n: 1, seed: 11, fx: false });
  const [l0, ...rest] = g.littles;
  for (const o of rest) Object.assign(o, { state: "rest", restTimer: 1e9, restSpot: { x: o.x, y: o.y } });
  Object.assign(g.big, { x: 1500, y: 900, dir: 0, state: "look", timer: 1e9, stun: 0, slip: 0, noPush: 0, pushCd: 0, hugCd: 0 });
  Object.assign(l0, { kind: "player", state: "ok", x: 1500 + g.big.r + l0.r, y: 900, invuln: 0, kx: 0, ky: 0 });
  for (let i = 0; i < 10 && l0.state === "ok"; i++) step(g, DT);
  assert.equal(l0.state, "down", `${world}: the kid was pushed`);
  return g.big.noPush;
}

test("the rest after a push is longer in the Park only", () => {
  const park = restAfterPush("park"), field = restAfterPush("field");
  assert.ok(Math.abs(field - CFG.PUSH_RECOVER) < 3 * DT, `field rests ${field}`);
  assert.ok(Math.abs(park - CFG.PUSH_RECOVER * CFG.WORLD_EASE.park.recover) < 3 * DT, `park rests ${park}`);
});
