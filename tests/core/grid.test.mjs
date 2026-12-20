// SPEC-115 AC 3: the one grid fill (src/core/grid.js) — the neighbour tables, the fill of free cells, the nearest free cell. The determinism baseline pins the games; this pins the helpers.
import test from "node:test";
import assert from "node:assert/strict";
import { COLS, N4, N8, ROWS, allReached, createGame, floodFree, withGame, freeCellNear } from "../../src/core/index.js";

test("the neighbour tables: N4 is the four sides in the order every search keeps, N8 adds the four diagonals", () => {
  assert.deepEqual(N4, [[1, 0], [-1, 0], [0, 1], [0, -1]]);
  assert.deepEqual(N8, [...N4, [1, 1], [1, -1], [-1, 1], [-1, -1]]);
  assert.ok(Object.isFrozen(N4) && Object.isFrozen(N8));
});

test("floodFree fills the free cells reachable on foot from a start; a blocked start fills nothing; allReached says whether it was everything", () => {
  const grid = new Uint8Array(COLS * ROWS), count = a => a.reduce((x, y) => x + y, 0);
  assert.equal(count(floodFree(0, grid)), COLS * ROWS, "an empty grid is one room");
  assert.ok(allReached(grid, floodFree(0, grid)));
  for (let y = 0; y < ROWS; y++) grid[y * COLS + 5] = 1;   // a wall across the whole level
  const left = floodFree(0, grid);
  assert.equal(count(left), 5 * ROWS);
  assert.ok(!left[6], "not through the wall");
  assert.ok(!allReached(grid, left), "the far side is not reached");
  assert.ok(allReached(new Uint8Array(COLS * ROWS).fill(1), new Uint8Array(COLS * ROWS)), "a grid with no free cell has nothing to reach");
  assert.equal(count(floodFree(5, grid)), 0, "a blocked start");
  grid[3 * COLS + 5] = 0;   // a gap: the sides are one room again
  assert.ok(allReached(grid, floodFree(0, grid)));
});

test("freeCellNear gives a free, reachable cell for any cell, and most cells are their own answer", () => {
  const g = createGame({ world: "park", n: 1, seed: 7, fx: false });
  withGame(g, () => {
    const ok = i => !g.blocked[i] && g.reachable[i];
    let own = 0;
    for (let i = 0; i < COLS * ROWS; i += 7) {
      const c = freeCellNear(i);
      assert.ok(ok(c), `cell ${i} -> ${c}`);
      if (c === i) own++;
    }
    assert.ok(own > 50, "a cell that is fine is returned as it is");
  });
});
