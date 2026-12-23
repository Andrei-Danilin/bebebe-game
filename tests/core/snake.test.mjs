// SPEC-111 (kids' decision 2026-12-19/20): the banana snake pops out of her cover when Dad comes near and scares HIM only; a scared Dad stands, sees and pushes nobody and can be hugged.
// One per level from level 5 of every world, never in a practice game. Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CELL, CFG, COLS, ROWS, WORLDS, bigMark, createGame, findPath, findSpot, keepOut, levelsPerWorld, openNeighbours, pathFromKids, scared, snakeSpot, update, withGame } from "../../src/core/index.js";
import { LOOK } from "../../src/client/look.js";
import { decodeBig, decodeSnake, encodeBig, encodeSnake } from "../../src/core/snapshot.js";

const DT = CFG.STEP, S = CFG.SNAKE;
const game = (world, n, opts = {}) => createGame({ world, n, seed: 7, ...opts });
const tick = (g, seconds) => withGame(g, () => { for (let k = 0; k < Math.round(seconds / DT); k++) update(DT); });
const sfx = (g, name) => g.fx.filter(e => e.type === "sfx" && e.name === name).length;
// Dad calm, a few cells from her, the kids far away (a kid never matters to her, but a test of the scare keeps them out of the way)
function near(g, dx = 60) {
  const s = g.snake;
  Object.assign(g.big, { x: s.x + dx, y: s.y, state: "look", timer: 1e9, stun: 0, slip: 0, blush: 0, noPush: 0, pushCd: 0, hugCd: 0 });
  g.littles.forEach((l, i) => Object.assign(l, g.spawns.small[i]));   // at home: nowhere near her
  g.fx.length = 0;
}

test("the numbers of the snake", () => {
  assert.deepEqual(S, { fromLevel: 5, uses: 2, radius: 2.5, scare: 4, out: 1.8, cooldown: 10, minFromKids: 6, openMin: 3, cover: 2.6, crown: 1.2, room: 1 });
});

test("one snake on levels 5…20 of every world (boss level too), none on 1…4, none in a practice game", () => {
  for (const w of WORLDS) for (let n = 1; n <= levelsPerWorld(); n++) {
    const g = game(w, n, { fx: false });
    if (n >= S.fromLevel) assert.ok(g.snake && g.snake.state === "hidden" && g.snake.uses === 0, `${w} ${n}`);
    else assert.equal(g.snake, null, `${w} ${n}`);
  }
  for (const step of [1, 2, 3, 4]) assert.equal(game("park", 8, { practice: step, fx: false }).snake, null, `practice ${step}`);
});

// what is wrong with the place of the snake of game `a` (the same level of another game seed is `b`)
function placeProblems(a, b, at) {
  const c = a.snake.cell, i = c.y * COLS + c.x, f = withGame(a, findSpot), bad = [];
  if (JSON.stringify(a.snake.cell) !== JSON.stringify(b.snake.cell)) bad.push(`${at}: another game seed moves her`);
  if (JSON.stringify(withGame(a, snakeSpot)) !== JSON.stringify(c)) bad.push(`${at}: snakeSpot again is another cell`);
  if (a.blocked[i]) bad.push(`${at}: on a blocked cell`);
  if (!(withGame(a, pathFromKids)[i] >= S.minFromKids)) bad.push(`${at}: too near the kids' door`);
  if (!withGame(a, () => findPath(a.spawns.small[0].x, a.spawns.small[0].y, a.snake.x, a.snake.y)).length) bad.push(`${at}: kids cannot walk there`);
  if (f && Math.max(Math.abs(c.x - f.x), Math.abs(c.y - f.y)) <= 1) bad.push(`${at}: next to the sticker`);
  if (Math.hypot(a.snake.x - ((c.x + 0.5) * CELL), a.snake.y - (c.y + 0.5) * CELL) > 0.01) bad.push(`${at}: x, y are not the cell's centre`);
  return bad;
}
test("her place is the same twice and for any game seed; it is on free ground, away from the houses, the sticker and the kids' door", () => {
  const bad = [];
  for (const w of WORLDS) for (let n = S.fromLevel; n <= levelsPerWorld(); n++) bad.push(...placeProblems(game(w, n, { seed: 1, fx: false }), game(w, n, { seed: 99, fx: false }), `${w} ${n}`));
  assert.deepEqual(bad, []);
});

test("her place has its own stream: finding it draws nothing from the game's rng, and the game's rng is where a level without her would have it", () => {
  const g = game("city", 9, { fx: false }), draws = g.rng.draws;
  withGame(g, snakeSpot);
  assert.equal(g.rng.draws, draws);
});

test("Dad within the radius: she pops, he is scared — stands, no push, no sight; sound, pop text; then she hides and he looks around", () => {
  const g = game("park", 6); near(g);
  tick(g, DT * 2);
  assert.equal(g.snake.state, "out"); assert.equal(g.snake.uses, 1);
  assert.ok(scared(g.big) && g.big.blush > 0, "he is scared");
  assert.equal(sfx(g, "snake_pop"), 1); assert.equal(sfx(g, "dad_scared"), 1);
  assert.ok(g.fx.some(e => e.type === "pop" && e.key === "scared"), "the Whoa! text");
  const bx = g.big.x, by = g.big.y;
  tick(g, S.scare - 0.5);
  assert.deepEqual([g.big.x, g.big.y], [bx, by], "he stands still");
  assert.equal(g.snake.state, "hidden", "she hid after `out`");
  const kid = g.littles[0]; Object.assign(kid, { x: g.big.x + 2 * CELL, y: g.big.y, invuln: 0 });
  tick(g, DT * 5);
  assert.notEqual(kid.state, "down", "a scared Dad pushes nobody, even one right next to him");
  g.littles.forEach((l, i) => Object.assign(l, g.spawns.small[i]));   // home again: what Dad sees once the fright is over is not a kid at his side
  tick(g, 0.5);
  assert.ok(!scared(g.big), "the fright is over");
  assert.equal(g.big.state, "look", "afterwards he looks around, he does not chase");
});

test("a scared Dad sees nobody (no chase) and can be hugged: the hug takes a heart and ends the fright", () => {
  const g = game("field", 7); near(g);
  tick(g, DT * 2);
  assert.ok(scared(g.big));
  const kid = g.littles[0], hp = g.big.hp;
  Object.assign(kid, { x: g.big.x + 28, y: g.big.y, dir: Math.PI, state: "ok" });   // he turned to her (towards −x): the kid comes from behind
  tick(g, DT * 3);
  assert.equal(g.big.hp, hp - 1, "hugged");
  assert.ok(!scared(g.big) && g.big.blush === 0, "the hug ends the fright, the usual shock follows");
  assert.ok(g.big.stun > 0);
});

test("she touches no Little One: nobody moves, falls or is slowed while she pops", () => {
  const g = game("school", 10); near(g);
  const kid = g.littles[0]; Object.assign(kid, { x: g.snake.x + 5, y: g.snake.y + 5 });   // the player, with no input: he stands where he is
  const before = [kid.x, kid.y, kid.state];
  tick(g, 0.5);
  assert.equal(g.snake.state, "out");
  assert.deepEqual([kid.x, kid.y, kid.state], before);
  assert.ok(g.littles.every(l => l.state === "ok"), "nobody fell");
});

test("at most CFG.SNAKE.uses times, a cooldown between, and not again while Dad is already scared / stunned / lying / kind / in the win", () => {
  const g = game("beach", 12); near(g);
  tick(g, DT * 2);
  assert.equal(g.snake.uses, 1);
  Object.assign(g.big, { blush: 0 }); tick(g, S.out + 1);
  near(g); g.snake.cd = 0;   // back in range with the cooldown over: the second pop
  tick(g, DT * 2); assert.equal(g.snake.uses, 2);
  g.big.blush = 0; tick(g, S.out + 0.5); near(g); g.snake.cd = 0;
  tick(g, 1); assert.equal(g.snake.uses, 2, "the third time never comes");
  for (const [name, patch] of [["stun", { stun: 2 }], ["slip", { slip: 2 }], ["blush", { blush: 1, blushBy: 0 }], ["kind", { kind: true }], ["inside", { inside: true }]]) {
    const h = game("beach", 12); near(h); Object.assign(h.big, patch);
    tick(h, DT * 2); assert.equal(h.snake.uses, 0, name);
  }
  const w = game("beach", 12); near(w); w.pendingWin = 1;
  tick(w, DT * 2); assert.equal(w.snake.uses, 0, "win decided");
  const f = game("beach", 12); near(f); f.snake.cd = 5;
  tick(f, DT * 2); assert.equal(f.snake.uses, 0, "cooldown");
});

test("Dad far from her: nothing happens", () => {
  const g = game("winter", 6); near(g, (S.radius + 1.5) * CELL);
  tick(g, 0.5);
  assert.equal(g.snake.state, "hidden"); assert.equal(g.snake.uses, 0);
});

test("a kiss blush is no fright: a kiss's blush still ends in a chase, the snake's in a look", () => {
  const g = game("park", 8); near(g);
  g.big.blush = 0.05; g.big.blushBy = 0;
  assert.ok(!scared(g.big));
  tick(g, DT * 4);
  assert.equal(g.big.state, "chase", "the thrower is chased (unchanged)");
});

test("the snapshot: her state and the fright flag round-trip, and what arrives is checked", () => {
  const g = game("park", 6); near(g); tick(g, DT * 2);
  const view = game("park", 6, { fx: false }), sn = JSON.parse(JSON.stringify({ snake: encodeSnake(g.snake), big: encodeBig(g.big) }));
  decodeSnake(view, sn.snake); decodeBig(view.big, sn.big);
  assert.deepEqual([view.snake.state, view.snake.uses], ["out", 1]);
  assert.ok(view.snake.t > 0 && view.snake.t <= S.out);
  assert.ok(scared(view.big), "the fright survives");
  assert.equal(sn.big.sc, 1);
  for (const junk of [null, "x", 5, [], { s: "out", t: "9", u: -4 }, { s: 1, t: 1e9, u: 1e9 }, { s: 1, t: NaN, u: 1.5 }]) {
    decodeSnake(view, junk);
    assert.ok(["hidden", "out"].includes(view.snake.state) && view.snake.t >= 0 && view.snake.t <= S.out && Number.isInteger(view.snake.uses) && view.snake.uses >= 0 && view.snake.uses <= S.uses, JSON.stringify(junk));
  }
  const none = game("park", 2, { fx: false }); decodeSnake(none, { s: 1, t: 1, u: 1 });
  assert.equal(none.snake, null, "a level without her stays without her");
  assert.ok(!("sc" in encodeBig(game("park", 6, { fx: false }).big)), "no flag when calm");
});

test("the mark over a scared Dad is 😱, over a shy one 💗; not for a kind Dad (the walk home, the coin rain) and not under a player's Dad", () => {
  const g = game("park", 6); near(g); tick(g, DT * 2);
  assert.ok(scared(g.big));
  assert.equal(withGame(g, bigMark), "😱");
  Object.assign(g.big, { blushBy: 0 });
  assert.equal(withGame(g, bigMark), "💗");
  const kind = game("park", 6); near(kind); kind.big.kind = true; tick(kind, DT * 5);
  assert.equal(kind.snake.uses, 0, "the kind walk home and the coin rain: nobody is scared");
  const player = game("park", 6); near(player); player.inputs.big = { x: 0, y: 0 }; tick(player, DT * 5);
  assert.equal(player.snake.uses, 0, "a Dad a player moves is not scared (no frozen player)");
});

// ---------- SPEC-125: her cover stands on free ground ----------
test("the footprint of the cover is not smaller than its picture", () => {
  assert.ok(S.cover >= LOOK.SNAKE_LOOK.size, `CFG.SNAKE.cover ${S.cover}, the picture ${LOOK.SNAKE_LOOK.size}`);
});

// why the cell i, j cannot lie under a cover ("" = it can)
function cellUnder(g, out, i, j) {
  if (i < 0 || j < 0 || i >= COLS || j >= ROWS) return "outside";
  const k = j * COLS + i;
  if (g.blocked[k]) return "blocked";
  return out[k] ? "house, door apron or trick piece" : "";
}
// what stands on the cover's ground at cell c of the game g (`behind` rows longer up the screen, `beside` cells wider on each side, `fence` cells more off the side fences): blocked or kept-out
// cells, bushes, tree crowns
function onTheCover(g, c, [behind, beside, fence] = [0, 0, 0]) {
  const out = withGame(g, keepOut), bad = [], half = LOOK.SNAKE_LOOK.size / 2, x = (c.x + 0.5) * CELL, y = (c.y + 0.5) * CELL;
  for (let j = c.y - 1 - behind; j <= c.y + 1; j++) for (let i = c.x - 1 - beside; i <= c.x + 1 + beside; i++) {
    const why = cellUnder(g, out, i, j);
    if (why) bad.push(`${why} ${i},${j}`);
  }
  const reaches = (o, r) => Math.hypot(Math.max(0, Math.abs(o.x - x) - (half + beside) * CELL), Math.max(0, y - (half + behind) * CELL - o.y, o.y - y - half * CELL)) < r;
  for (const b of g.bushes) if (reaches(b, b.r)) bad.push(`bush at ${b.x},${b.y}`);
  for (const t of g.trees) if (reaches(t, S.crown * t.s * CELL)) bad.push(`tree crown at ${t.x},${t.y}`);
  if (c.x < 1 + fence || c.x > COLS - 2 - fence) bad.push("by a side fence");
  return bad;
}
const allSnakeLevels = () => WORLDS.flatMap(w => Array.from({ length: levelsPerWorld() - S.fromLevel + 1 }, (_, k) => [w, k + S.fromLevel]));

test("all 96 levels: a snake, nothing stands on her cover's ground, nothing lies there from the start", () => {
  const bad = [], levels = allSnakeLevels();
  assert.equal(levels.length, 96);
  for (const [w, n] of levels) {
    const g = game(w, n, { fx: false });
    if (!g.snake) { bad.push(`${w} ${n}: no snake`); continue; }
    assert.deepEqual([g.items, g.shots, g.bonusStars], [[], [], []], `${w} ${n}: nothing on the map at the start`);
    bad.push(...onTheCover(g, g.snake.cell).map(p => `${w} ${n}: ${p}`));
  }
  assert.deepEqual(bad, []);
});

// the camera looks down at an angle: a tall picture rises up the screen and leans out from its middle, so the cover keeps room round it
test("room round the picture (beside and twice that behind) wherever a level has such a place, else less room behind, else its ground alone", () => {
  const r = S.room, tiers = [[2 * r, r, r], [2 * r, 0, r], [r, 0, r], [0, 0, r], [0, 0, 0]], got = tiers.map(() => []);
  for (const [w, n] of allSnakeLevels()) {
    const g = game(w, n, { fx: false });
    got[tiers.findIndex(want => !onTheCover(g, g.snake.cell, want).length)].push(`${w} ${n}`);
  }
  assert.deepEqual(got.map(l => l.length), [77, 14, 1, 2, 2]);   // facts of today's levels: fewer with room = the rule or the generator changed
});

test("a level too crowded for any free place still has her, by today's rule", () => {
  const g = game("park", 9, { fx: false });
  g.bushes = [];
  for (let y = 0; y < ROWS; y += 2) for (let x = 0; x < COLS; x += 2) g.bushes.push({ x: (x + 1) * CELL, y: (y + 1) * CELL, r: 30 });
  const c = withGame(g, snakeSpot), i = c.y * COLS + c.x;
  assert.ok(onTheCover(g, c).length > 0, "no free place in this level");
  assert.ok(!g.blocked[i] && withGame(g, pathFromKids)[i] >= S.minFromKids && !withGame(g, keepOut)[i] && withGame(g, () => openNeighbours(i)).length >= S.openMin, "still a fit cell");
});
