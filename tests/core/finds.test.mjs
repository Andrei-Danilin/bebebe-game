// SPEC-076 AC 1–3, 6, 7: the hidden stickers — the list (36, six per world, fixed levels), the hiding spot (fixed, reachable, hidden), the map that finds do not change, the pickup in the core.
// Core tests: headless games at the fixed step, seeded.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CELL, CFG, COLS, WORLDS, addFind, clearLevelCache, createGame, findOf, findPath, findSeed, findSpot, generateLevel, levelSignature, levelsPerWorld, loadProgress, freshProgress, pathFromKids, progress, setProgress, step, withGame } from "../../src/core/index.js";

const FIND_LEVELS = [3, 6, 9, 12, 15, 18];
const ids = CFG.FINDS.list.map(f => f.id);
const game = (world, n, opts = {}) => createGame({ world, n, seed: 7, fx: false, ...opts });
const cellOf = g => g.find.cell.y * COLS + g.find.cell.x;

test("36 finds, 6 per world, on levels 3, 6, 9, 12, 15 and 18; none on 1 and 20", () => {
  assert.equal(CFG.FINDS.list.length, 36);
  assert.deepEqual(CFG.FINDS.levels, FIND_LEVELS);
  assert.equal(new Set(ids).size, 36, "ids are unique");
  for (const w of WORLDS) assert.deepEqual(CFG.FINDS.list.filter(f => f.world === w).map(f => f.level), FIND_LEVELS, w);
  for (const n of [1, 20]) for (const w of WORLDS) assert.equal(findOf(w, n), null, `${w} ${n}`);
  for (const f of CFG.FINDS.list) {
    assert.equal(f.id, `${f.world}-${f.level}`);
    for (const l of ["en", "es", "pt", "ru"]) assert.ok(f.name[l] && f.name[l].length <= 24, `${f.id} ${l}`);
  }
});

test("a find is placed on its level only, in a local game", () => {
  for (const f of CFG.FINDS.list) {
    const g = game(f.world, f.level);
    assert.equal(g.find.id, f.id);
    assert.equal(g.find.taken, false);
  }
  for (const w of WORLDS) for (let n = 1; n <= levelsPerWorld(); n++) if (!FIND_LEVELS.includes(n)) assert.equal(game(w, n).find, null, `${w} ${n}`);
});

test("the spot is the same twice, and the same for any game seed", () => {
  for (const f of CFG.FINDS.list) {
    const a = game(f.world, f.level, { seed: 1 }), b = game(f.world, f.level, { seed: 99 });
    assert.deepEqual(a.find.cell, b.find.cell, f.id);
    assert.deepEqual(withGame(a, findSpot), withGame(a, findSpot), f.id);
  }
});

// the cell is in a house (the Big One's floor with its walls) or on a door apron, by the generator's own doors
function inHouseOrApron(g, c) {
  const gen = generateLevel(g.world, g.level, g.levelInfo.attempt), boxes = [];
  for (const it of gen.items) {
    if (it.t === "safe") boxes.push([it.x, it.y, it.w, it.h]);
    if (it.t === "danger") boxes.push([it.x - 1, it.y - 1, it.w + 2, it.h + 2]);
  }
  for (const d of [...gen.doors.small, ...gen.doors.big]) for (let k = 0; k <= CFG.DOOR_APRON; k++) boxes.push([d.x + d.dx * k, d.y + d.dy * k, d.w, d.h]);
  return boxes.some(([x, y, w, h]) => c.x >= x && c.x < x + w && c.y >= y && c.y < y + h);
}

test("every find spot is reachable and hidden: outside both houses and door aprons, 8+ cells from the kids' door, a score on 30 of 36", () => {
  let scored = 0;
  const bad = [];
  for (const f of CFG.FINDS.list) {
    const g = game(f.world, f.level), c = g.find.cell, i = cellOf(g), steps = withGame(g, pathFromKids)[i];
    if (inHouseOrApron(g, c)) bad.push(`${f.id}: in a house or an apron`);
    if (g.blocked[i] || !g.reachable[i] || !withGame(g, () => findPath(g.spawns.small[0].x, g.spawns.small[0].y, (c.x + 0.5) * CELL, (c.y + 0.5) * CELL)).length) bad.push(`${f.id}: not on free ground the kids can walk to`);
    if (!(steps >= CFG.FINDS.spot.minFromKids)) bad.push(`${f.id}: only ${steps} steps from the kids' door`);
    if (withGame(g, findSpot).score > 0) scored++;
  }
  assert.deepEqual(bad, []);
  assert.ok(scored >= 30, `${scored} of 36 spots hide by a bush, a dead end or a wall`);
});

test("trick pieces are never the spot (puddles, sprinklers, the truck's lane, the wave strip)", () => {
  for (const f of CFG.FINDS.list) {
    const g = game(f.world, f.level), c = g.find.cell;
    for (const p of g.trick ? g.trick.pieces : []) {
      if (p.cells) assert.ok(!p.cells.some(([x, y]) => x === c.x && y === c.y), f.id);
      else if (p.shape === "rect") assert.ok(!(c.x >= p.x && c.x < p.x + p.w && c.y >= p.y && c.y < p.y + p.h), f.id);
      else assert.ok(Math.hypot(c.x + 0.5 - p.cx, c.y + 0.5 - p.cy) >= p.r - 0.5, f.id);
    }
  }
});

test("the map is unchanged by finds: the grid, the tricks, the items and the stars of all 36 levels and the game's rng are what they were before the spec", () => {
  const base = JSON.parse(readFileSync(new URL("../fixtures/finds-map-baseline.json", import.meta.url), "utf8")), keep = CFG.BOT_SPREAD_ON;
  CFG.BOT_SPREAD_ON = 0;   // SPEC-100: recorded with the bots of the time (they pick up the stars and items)
  try {
    for (const f of CFG.FINDS.list) {
      const g = game(f.world, f.level), want = base[`${f.world}:${f.level}`];
      const map = { sig: levelSignature(g), blocked: Array.from(g.blocked).join(""), trick: g.trick && { name: g.trick.name, pieces: g.trick.pieces, meta: g.trick.meta }, bushes: g.bushes };
      for (let i = 0; i < 2400; i++) step(g, CFG.STEP);
      const now = { ...map, items: g.items.map(it => [it.kind, Math.round(it.x), Math.round(it.y)]), stars: g.bonusStars.map(s => [Math.round(s.x), Math.round(s.y)]), rng: g.rng.s };
      assert.deepEqual(JSON.parse(JSON.stringify(now)), want, f.id);
    }
  } finally { CFG.BOT_SPREAD_ON = keep; }
});

test("finds touch no rng: a game with CFG.FINDS_ON 0 draws the same stream and has no find", () => {
  const a = game("park", 3);
  CFG.FINDS_ON = 0;
  try {
    clearLevelCache();
    const b = game("park", 3);
    assert.equal(b.find, null);
    assert.equal(b.rng.draws, a.rng.draws);
    assert.equal(b.rng.s, a.rng.s);
  } finally { CFG.FINDS_ON = 1; clearLevelCache(); }
});

test("findSeed is a number per world and level", () => {
  assert.notEqual(findSeed("park", 3), findSeed("park", 6));
  assert.notEqual(findSeed("park", 3), findSeed("field", 3));
});

// ---- the pickup ----
const standOn = (g, l, c = g.find.cell) => { l.x = (c.x + 0.5) * CELL; l.y = (c.y + 0.5) * CELL; };
const found = g => g.events.filter(e => e.type === "found");

test("a player on his feet who touches the find takes it: event found { slot, id } once", () => {
  const g = game("park", 3, { fx: true });
  step(g, CFG.STEP);
  assert.equal(found(g).length, 0);
  standOn(g, g.littles[0]);
  step(g, CFG.STEP);
  assert.deepEqual(found(g).map(e => [e.slot, e.id]), [["p1", "park-3"]]);
  assert.equal(g.find.taken, true);
  assert.ok(g.fx.some(e => e.type === "game" && e.e.type === "found"));
  step(g, CFG.STEP); step(g, CFG.STEP);
  assert.equal(found(g).length, 1, "once");
});

test("a bot does not take it", () => {
  const g = game("park", 3);
  standOn(g, g.littles.find(l => l.kind === "bot"));
  step(g, CFG.STEP);
  assert.equal(found(g).length, 0);
  assert.equal(g.find.taken, false);
});

test("a kid who is down or dizzy does not take it (canAct)", () => {
  for (const set of [l => { l.state = "down"; l.downTimer = 9; }, l => { l.dizzy = 5; }]) {
    const g = game("park", 3), p = g.littles[0];
    set(p); standOn(g, p);
    step(g, CFG.STEP);
    assert.equal(g.find.taken, false);
  }
});

test("a sticker the device owns is not placed again; another one is", () => {
  assert.equal(game("park", 3, { finds: ["park-3"] }).find, null);
  assert.equal(game("park", 3, { finds: ["field-3", "park-6"] }).find.id, "park-3");
});

test("none in a practice game, an online room, or on the boss level (the coin rain)", () => {
  assert.equal(game("park", 3, { practice: 1 }).find, null);
  assert.equal(game("park", 3, { mode: "online-a" }).find, null);
  assert.equal(game("park", 20).find, null);
});

// ---- the save field (the full save work — merge, code, reset — is SPEC-076 step 3) ----
test("progress.finds: a fresh one has none, a stored one loads, a broken field or a value that is not a date means nothing found", () => {
  assert.deepEqual(freshProgress().finds, {});
  assert.deepEqual(loadProgress({ finds: { "park-3": "2026-12-02T10:00:00.000Z" } }).finds, { "park-3": "2026-12-02T10:00:00.000Z" });
  for (const bad of ["x", 5, null, [], ["park-3"], true]) assert.deepEqual(loadProgress({ finds: bad }).finds, {}, JSON.stringify(bad));
  assert.deepEqual(loadProgress({ finds: { "park-3": 5, "park-6": "2026-12-02", "park-9": "yesterday", "nope-1": "2026-12-02" } }).finds, { "park-6": "2026-12-02T00:00:00.000Z" });
  assert.deepEqual(loadProgress({}).finds, {});
});

// SPEC-087 AC 9: a date text of a find or a secret is stored as ISO text (an odd but parseable text is not kept as it came: the code and the save carry one shape); the field's shape is the same, so no new name, no version raise
test("a date text is stored as ISO (finds and secrets); a text Date.parse refuses is still dropped", () => {
  const odd = { a: "2026-12-02", b: "Dec 2, 2026 10:00:00 UTC", c: "2026-12-02T10:00:00+02:00", d: "2026-12-02T10:00:00.000Z" }, iso = { a: "2026-12-02T00:00:00.000Z", b: "2026-12-02T10:00:00.000Z", c: "2026-12-02T08:00:00.000Z", d: "2026-12-02T10:00:00.000Z" };
  const finds = loadProgress({ finds: { "park-3": odd.a, "park-6": odd.b, "park-9": odd.c, "park-12": odd.d, "park-15": "yesterday" } }).finds;
  assert.deepEqual(finds, { "park-3": iso.a, "park-6": iso.b, "park-9": iso.c, "park-12": iso.d });
  const secrets = loadProgress({ secrets: { sleepy: odd.b, dizzy: odd.c, grouphug: "never", nope: odd.a } }).secrets;
  assert.deepEqual(secrets, { sleepy: iso.b, dizzy: iso.c });
});

test("a find dated later than now + a day keeps the sticker with the date clamped to now (hard rule 7: nothing is lost); only the album date is dropped", () => {
  const at = days => new Date(Date.now() + days * 864e5).toISOString(), soon = at(0.5), past = at(-3), t0 = Date.now();
  const finds = loadProgress({ finds: { "park-3": soon, "park-6": at(2), "park-9": at(400), "park-12": past, "park-15": "yesterday", "park-18": 5 } }).finds;
  assert.deepEqual(Object.keys(finds).sort(), ["park-12", "park-3", "park-6", "park-9"], "a non-date means no find; a far date still means a find");
  assert.equal(finds["park-3"], soon);
  assert.equal(finds["park-12"], past);
  for (const id of ["park-6", "park-9"]) assert.ok(Date.parse(finds[id]) >= t0 && Date.parse(finds[id]) <= Date.now(), `${id}: clamped to now`);
  assert.equal(loadProgress({ seen: { albumAt: at(400) } }).seen.albumAt, undefined, "the album date: dropped, it only brings the dot back");
  assert.equal(loadProgress({ seen: { albumAt: soon } }).seen.albumAt, soon);
});

test("a find with a far-future date survives load → write → load (the next write must not lose the sticker)", () => {
  const far = new Date(Date.now() + 400 * 864e5).toISOString();
  const first = loadProgress({ finds: { "park-3": far } }), again = loadProgress(JSON.parse(JSON.stringify(first)));
  assert.deepEqual(Object.keys(first.finds), ["park-3"]);
  assert.deepEqual(again.finds, first.finds);
});

test("addFind keeps the first date and says whether the sticker is new", () => {
  setProgress(null);
  assert.equal(addFind("park-3", "2026-12-01"), true);
  assert.equal(addFind("park-3", "2026-12-02"), false);
  assert.equal(progress.finds["park-3"], "2026-12-01");
  setProgress(null);
});
