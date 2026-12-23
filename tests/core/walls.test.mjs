// SPEC-123: resolveWalls keeps the walls of a level as numbers, cached per obstacle list — a list that grows or is replaced is read again.
import test from "node:test";
import assert from "node:assert/strict";
import { createGame, resolveWalls, useGame } from "../../src/core/index.js";

const rect = (x, y) => ({ shape: "rect", x, y, w: 32, h: 32, move: true, sight: true });
const pushed = (x, y) => { const e = { x, y, r: 10 }; resolveWalls(e); return [e.x, e.y]; };
function open() {
  const g = createGame({ world: "park", n: 1, seed: 5, players: 1, fx: false });
  useGame(g);
  Object.assign(g, { obstacles: [], safeZone: null });
  return g;
}

test("a wall added to the list after the first call is respected, a circle too", () => {
  const g = open();
  assert.deepEqual(pushed(95, 116), [95, 116]);
  g.obstacles.push(rect(100, 100));
  assert.deepEqual(pushed(95, 116), [90, 116]);
  g.obstacles.push({ shape: "circle", x: 300, y: 300, r: 12, move: true, sight: true });
  assert.deepEqual(pushed(285, 300), [278, 300]);
});

test("a replaced list is read again, and what does not block movement is left out", () => {
  const g = open();
  g.obstacles = [rect(100, 100)];
  assert.deepEqual(pushed(95, 116), [90, 116]);
  g.obstacles = [rect(200, 100), { ...rect(300, 100), move: false }];
  assert.deepEqual([pushed(95, 116), pushed(195, 116), pushed(295, 116)], [[95, 116], [190, 116], [295, 116]]);
});
