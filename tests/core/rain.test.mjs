// SPEC-051 AC 1-6, 11: the coin rain after a boss — headless. Plain Node: npm run test:core.
import test from "node:test";
import assert from "node:assert/strict";
import { CELL, CFG, COLS, REWARD, WORLDS, autopilot, computeReward, createGame, freshProgress, inDanger, inSafe, levelsPerWorld, winNow, levelCoinsOf, rainCount, startKindWalk, step, throwKiss, useRescueKit, walkDistances, withGame } from "../../src/core/index.js";

const DT = CFG.STEP, R = CFG.RAIN, LAST = levelsPerWorld();
const mk = (world, n, o = {}) => createGame({ world, n, seed: 5, fx: true, ...o });
// Dad turns kind (the last hug is done), then everything runs until the phase leaves the walk home
function toRain(g, maxSec = 6) {
  withGame(g, () => { g.big.hp = 0; startKindWalk(); });
  for (let i = 0; i < Math.round(maxSec / DT) && g.phase === "kindWalk"; i++) step(g, DT);
  return g;
}
const run = (g, sec) => { for (let i = 0; i < Math.round(sec / DT) && g.phase === "rain"; i++) step(g, DT); };
const cellOf = c => Math.floor(c.y / CELL) * COLS + Math.floor(c.x / CELL);
const distCells = (a, b) => Math.hypot(a.x - b.x, a.y - b.y) / CELL;

test("only level 20 of a world rains", () => {
  for (const n of [1, 10, 19]) { const g = toRain(mk("park", n)); assert.equal(g.phase, "won", `level ${n}: the win is final at once`); assert.equal(g.rain, null); }
  const g = toRain(mk("park", LAST));
  assert.equal(g.phase, "rain");
  assert.equal(LAST, 20);
  const p = createGame({ world: "park", n: LAST, practice: 1, seed: 5 });                // a practice game never rains
  assert.equal(p.tutorialGame > 0, true);
  assert.equal(toRain(p).phase, "won");
});

test("the result is final only after the rain; the win jingle plays at the win, the rain starts with coin_rain", () => {
  const g = mk("city", LAST);
  g.fx.length = 0;
  toRain(g);
  assert.equal(g.phase, "rain");
  assert.equal(g.events.filter(e => e.type === "result").length, 0);
  assert.equal(g.events.filter(e => e.type === "win").length, 1);
  const sfx = g.fx.filter(f => f.type === "sfx").map(f => f.name);
  assert.deepEqual(sfx.filter(n => n === "win" || n === "coin_rain"), ["win", "coin_rain"]);
  run(g, R.TIME - DT * 3);
  assert.equal(g.phase, "rain", "still raining just before the end");
  run(g, 1);
  assert.equal(g.phase, "won");
  assert.equal(g.events.filter(e => e.type === "result").length, 1);
  assert.equal(g.rain.over, true);
});

test("the rain starts at the door or RAIN.WAIT after the win, whichever comes first", () => {
  const g = mk("park", LAST);
  withGame(g, () => { g.big.hp = 0; startKindWalk(); });
  assert.equal(g.pendingWin, R.WAIT);
  let t = 0;
  while (g.phase === "kindWalk" && t < 10) { step(g, DT); t += DT; }
  assert.ok(t <= R.WAIT + 0.05, `the rain started after ${t} s`);
  // Dad at the door at once: no waiting for the timer
  const h = mk("park", LAST);
  withGame(h, () => { h.big.hp = 0; startKindWalk(); Object.assign(h.big, { x: h.big.home.x, y: h.big.home.y }); });
  step(h, DT); step(h, DT);
  assert.equal(h.phase, "rain");
});

test("counts: first win 20 / 24 / 28 / 32 / 32 / 36, a replay 10 / 12 / 14 / 16 / 16 / 18", () => {
  assert.deepEqual(WORLDS.map(w => rainCount(w, false)), [20, 24, 28, 32, 32, 36]);
  assert.deepEqual(WORLDS.map(w => rainCount(w, true)), [10, 12, 14, 16, 16, 18]);
  for (const w of WORLDS) for (const replay of [false, true]) {
    const g = toRain(mk(w, LAST, { replay }));
    assert.equal(g.rain.count, rainCount(w, replay), w);
    assert.equal(g.rain.coins.length, g.rain.count, `${w} ${replay ? "replay" : "first"}: all the coins found a place`);
  }
});

test("placement: free cells in the radius, away from the houses and walls, apart, deterministic", () => {
  for (const w of WORLDS) {
    const g = toRain(mk(w, LAST)), cs = g.rain.coins, p = g.littles[0];
    withGame(g, () => {
      const walk = walkDistances(p);
      assert.equal(new Set(cs.map(cellOf)).size, cs.length, `${w}: no two coins on one cell`);
      for (const c of cs) {
        assert.ok(!g.blocked[cellOf(c)], `${w}: not on a wall or water`);
        assert.ok(g.reachable[cellOf(c)], `${w}: walkable`);
        assert.ok(!inSafe(c) && !inDanger(c), `${w}: not inside either house`);
        assert.ok(walk[cellOf(c)] <= g.rain.radius[p.slot], `${w}: within the radius of the player, by walking (${walk[cellOf(c)].toFixed(1)} of ${g.rain.radius[p.slot]})`);
      }
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) assert.ok(distCells(cs[i], cs[j]) >= R.SPACING - 0.01, `${w}: spacing`);
    });
    assert.ok(g.rain.radius[p.slot] >= R.RADIUS && (g.rain.radius[p.slot] - R.RADIUS) % R.RADIUS_GROW === 0, `${w}: the radius is RADIUS grown in steps of RADIUS_GROW (${g.rain.radius[p.slot]})`);
    const again = toRain(mk(w, LAST));
    assert.deepEqual(again.rain.coins.map(c => [c.x, c.y, c.land]), cs.map(c => [c.x, c.y, c.land]), `${w}: the same game gives the same coins`);
    assert.deepEqual(cs.map(c => c.land).sort((a, b) => a - b), cs.map(c => c.land), "the landing order is the list order");
    assert.ok(cs.every(c => c.land > 0 && c.land <= R.DROP + 1e-9), "they land over the first DROP seconds");
  }
});

test("placement: the coins are split evenly between the players (the rest round-robin)", () => {
  for (const [world, players] of [["park", 2], ["field", 2], ["city", 3], ["winter", 5]]) {
    const slots = Array.from({ length: players }, (_, i) => ({ slot: "p" + (i + 1), kind: "player" }));
    const g = toRain(mk(world, LAST, { slots }));
    const per = g.littles.filter(l => l.kind === "player").map(l => g.rain.coins.filter(c => c.slot === l.slot).length), n = g.rain.count;
    assert.equal(per.reduce((a, b) => a + b, 0), n);
    assert.ok(Math.max(...per) - Math.min(...per) <= 1, `${world} ${players}: ${per}`);
    assert.deepEqual(per, per.map((_, k) => Math.floor(n / players) + (k < n % players ? 1 : 0)), "the remainder goes round-robin from the first");
  }
  const g = toRain(mk("park", LAST, { slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] }));
  for (const l of g.littles.filter(q => q.kind === "player")) { const walk = withGame(g, () => walkDistances(l)); for (const c of g.rain.coins.filter(q => q.slot === l.slot)) assert.ok(walk[cellOf(c)] <= g.rain.radius[l.slot], "each coin within the walking radius of the player it fell for"); }
});

test("placement: too few free cells in the radius, the radius grows by 2 until the coins fit", () => {
  const radius0 = R.RADIUS;
  try {
    R.RADIUS = 2;                                          // a disc of radius 2 holds ~12 cells: 20 coins do not fit
    const g = toRain(mk("park", LAST)), p = g.littles[0];
    assert.ok(g.rain.radius[p.slot] > 2 && (g.rain.radius[p.slot] - 2) % R.RADIUS_GROW === 0, `grown by steps of ${R.RADIUS_GROW}: ${g.rain.radius[p.slot]}`);
    assert.equal(g.rain.coins.length, g.rain.count);
    const walk = withGame(g, () => walkDistances(p));
    assert.ok(g.rain.coins.every(c => walk[cellOf(c)] <= g.rain.radius[p.slot]));
  } finally { R.RADIUS = radius0; }
});

test("collecting: a player on his feet takes a landed coin (+1, a pop, coin sound); a coin in the air waits; bots never collect", () => {
  const g = toRain(mk("park", LAST, { slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] }));
  const [p1, , bot] = g.littles, late = g.rain.coins[g.rain.coins.length - 1];
  g.fx.length = 0;
  withGame(g, () => { Object.assign(p1, { x: late.x, y: late.y }); Object.assign(bot, { x: g.rain.coins[0].x, y: g.rain.coins[0].y }); });
  step(g, DT);
  assert.equal(late.by, "", "the last coin lands at DROP: not yet");
  assert.equal(g.rain.coins[0].by, "", "a bot never collects");
  run(g, R.DROP + 0.1);
  assert.equal(late.by, "p1");
  assert.ok(g.rain.got.p1 >= 1);
  assert.equal(g.rain.got[bot.slot], 0);
  assert.equal(g.stats.rainCoins, g.rain.got.p1 + g.rain.got.p2);
  assert.ok(g.fx.some(f => f.type === "sfx" && f.name === "coin" && f.slot === "p1"));
  assert.ok(g.fx.some(f => f.type === "pop" && f.args[0] === "+" + R.VALUE));
});

test("a bot standing on every coin collects nothing, a player taking a whole rain gets them all", () => {
  const g = toRain(mk("park", LAST));
  const [p1, ...bots] = g.littles;
  withGame(g, () => {
    p1.x = -999; p1.y = -999;                              // out of the way (nobody collects)
    bots.forEach((b, i) => { b.x = g.rain.coins[i].x; b.y = g.rain.coins[i].y; });
  });
  run(g, R.DROP + 0.5);
  assert.equal(g.stats.rainCoins, 0);
  assert.ok(g.rain.coins.every(c => c.by === ""));
  // a player collects them all by standing on them one after another
  for (const c of g.rain.coins) { withGame(g, () => { p1.x = c.x; p1.y = c.y; }); step(g, DT); }
  assert.equal(g.rain.got.p1, g.rain.count * R.VALUE);
  assert.equal(g.stats.rainCoins, g.rain.count);
});

test("every kid stands up safe at the start: downed, limping home, resting; no rest is counted; Dad is inside; the map is cleared", () => {
  const g = mk("school", LAST, { slots: [{ slot: "p1", kind: "player", kisses: 3, kits: 2 }, { slot: "p2", kind: "player" }] });
  withGame(g, () => {
    Object.assign(g.littles[0], { state: "down", downTimer: 9, rescue: 1 });
    Object.assign(g.littles[1], { state: "home", restSpot: { ...g.spawns.small[1] } });
    Object.assign(g.littles[2], { state: "rest", restTimer: 9 });
    Object.assign(g.littles[3], { dizzy: 2 });
    g.items.push({ id: 1, kind: "boots", x: 400, y: 300, t: 0, life: 50 });
    g.bonusStars.push({ id: 1, x: 300, y: 300, t: 0, life: 50 });
    g.kisses.push({ id: 1, owner: 0, x: 400, y: 400, dx: 1, dy: 0, travel: 0 });
  });
  const rests = g.stats.rests;
  toRain(g);
  assert.equal(g.phase, "rain");
  assert.ok(g.littles.every(l => l.state === "ok" && l.dizzy === 0 && l.hugAnim === 0 && l.invuln === 0), "everyone on his feet (safe: nothing pushes in the rain)");
  assert.equal(g.stats.rests, rests, "no rest is counted for the standing up");
  assert.deepEqual([g.items.length, g.bonusStars.length, g.kisses.length], [0, 0, 0]);
  assert.equal(g.big.inside, true);
  assert.ok(inDangerOf(g, g.big), "Dad is inside his house");
  run(g, R.TIME + 1);
  assert.equal(g.phase, "won");
  assert.equal(g.stats.rests, rests);
  assert.ok(g.littles.every(l => l.state === "ok"), "nobody is pushed or hurt in the rain");
});
const inDangerOf = (g, p) => withGame(g, () => inDanger(p));

test("kisses, kits and gloves do nothing during the rain", () => {
  const g = toRain(mk("park", LAST, { slots: [{ slot: "p1", kind: "player", kisses: 3, kits: 2, glove: "mittens", gloveCharges: 2 }] }));
  g.stock.kisses = 3; g.stock.kits = 2;
  withGame(g, () => { assert.equal(throwKiss(0), false); assert.equal(useRescueKit(0), false); });
  assert.deepEqual([g.stock.kisses, g.stock.kits, g.kisses.length], [3, 2, 0]);
  const hp = g.big.hp;
  g.inputs.p1.kiss = true; g.inputs.p1.kit = true;
  run(g, 0.2);
  assert.deepEqual([g.stock.kisses, g.stock.kits, g.kisses.length, g.big.hp], [3, 2, 0, hp]);
});

test("the player moves as usual in the rain", () => {
  const g = toRain(mk("park", LAST));
  const l = g.littles[0], p0 = { x: l.x, y: l.y };
  g.inputs.p1.mx = 1; g.inputs.p1.my = 1;
  run(g, 0.3);
  assert.ok(Math.hypot(l.x - p0.x, l.y - p0.y) > 20, "he walked");
  const b = g.littles[1], q0 = { x: b.x, y: b.y };
  assert.deepEqual([b.x, b.y, b.moving], [q0.x, q0.y, false], "the bots stand and cheer");
});

test("the result carries the rain coins (total and per slot); the reward part `rain` is paid per slot's coins, not scaled, not cut by rests, not in the online share", () => {
  const g = toRain(mk("park", LAST, { slots: [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }] }));
  withGame(g, () => { g.littles[1].x = -999; });
  for (const c of g.rain.coins.slice(0, 7)) { withGame(g, () => { g.littles[0].x = c.x; g.littles[0].y = c.y; }); run(g, c.land + 0.01 > g.rain.t ? c.land - g.rain.t + 0.02 : DT); }
  const got = g.rain.got.p1;
  assert.ok(got >= 1);
  g.stats.rests = 3;                                       // three rests: the win line is cut, the rain is not
  run(g, R.TIME);
  assert.equal(g.phase, "won");
  const res = g.events.filter(e => e.type === "result").at(-1);
  assert.equal(res.stats.rainCoins, g.rain.got.p1 + g.rain.got.p2);
  assert.deepEqual([res.perSlot.p1.rainCoins, res.perSlot.p2.rainCoins, res.perSlot.bot1.rainCoins], [g.rain.got.p1, g.rain.got.p2, 0]);
  const p = freshProgress(), none = computeReward(p, { ...res, stats: { ...res.stats, rainCoins: 0 } }), c = computeReward(p, res);
  const part = c.reward.parts.find(x => x.reason === "rain");
  assert.equal(part.amount, res.stats.rainCoins * R.VALUE, "paid in full: not × WIN_SCALE");
  assert.equal(none.reward.parts.find(x => x.reason === "rain"), undefined, "zero: no line");
  assert.equal(c.reward.coins - none.reward.coins, part.amount, "the total grows by exactly the rain");
  assert.equal(c.reward.parts.find(x => x.reason === "rests").amount, none.reward.parts.find(x => x.reason === "rests").amount, "not cut by the rests (and does not change their cut)");
  assert.deepEqual(c.lines.map(l => l.reason), c.reward.parts.filter(x => x.reason !== "star").map(x => x.reason), "the rain line is a ledger line");
  const order = c.reward.parts.map(x => x.reason);
  assert.ok(order.indexOf("rain") > order.indexOf("hugs") || !order.includes("hugs"));
  assert.equal(levelCoinsOf(c.reward), levelCoinsOf(none.reward), "never part of the online friends' share");
  assert.ok(REWARD.WIN_SCALE < 1);
});

test("leaving the level keeps the rain out of a lost level's reward; a win without rain coins has no rain part", () => {
  const p = freshProgress();
  const lost = computeReward(p, { world: "park", n: LAST, time: 90, win: false, nobodyOut: true, fast: false, stats: { hugs: 1, playerHugs: 2, rests: 0, starCoins: 0, rainCoins: 5 }, perSlot: {} });
  assert.deepEqual(lost.lines.map(l => l.reason), ["hugs"]);
});

test("placement: by walking, not in a straight line — no coin lands behind a wall out of reach", () => {
  // the walking distance of a cell is never less than the straight one, and at least one level has cells whose way round is longer than the radius
  let longer = 0;
  for (const w of WORLDS) {
    const g = toRain(mk(w, LAST)), p = g.littles[0], walk = withGame(g, () => walkDistances(p));
    for (const c of g.rain.coins) {
      assert.ok(walk[cellOf(c)] >= distCells(c, p) - 1.5, `${w}: a way is never shorter than the straight line (± the cell the kid stands in)`);
      assert.ok(Number.isFinite(walk[cellOf(c)]), `${w}: every coin can be walked to`);
    }
    withGame(g, () => { for (let cy = 0; cy < 20; cy++) for (let cx = 0; cx < COLS; cx++) { const i = cy * COLS + cx; if (!g.blocked[i] && Math.hypot(cx + 0.5 - p.x / CELL, cy + 0.5 - p.y / CELL) <= R.RADIUS && walk[i] > R.RADIUS) longer++; } });
  }
  assert.ok(longer > 0, "somewhere a cell inside the straight-line radius is farther than the radius by walking (the old rule would have put a coin there)");
});

test("the autopilot collects in the rain, greedily: the coin nearest by walking, kept until it is taken; only through the players' inputs", () => {
  for (const style of ["careful", "reckless"]) {
    const g = mk("beach", LAST);
    withGame(g, () => autopilot(true, style));
    toRain(g);
    const walk = withGame(g, () => walkDistances(g.littles[0])), rain = g.rain;
    run(g, DT);
    const t0 = g.autoNavs[0].rainTarget, c0 = rain.coins.find(c => c.id === t0);
    assert.ok(c0 && !c0.by, `${style}: he has a target`);
    const nearest = Math.min(...rain.coins.map(c => walk[cellOf(c)]));
    assert.equal(walk[cellOf(c0)], nearest, `${style}: the target is a coin nearest by walking`);
    run(g, R.TIME);
    assert.equal(g.phase, "won");
    assert.ok(g.rain.got.p1 >= 0.3 * g.rain.count, `${style}: collected ${g.rain.got.p1} of ${g.rain.count}`);
    assert.ok(g.littles.slice(1).every(l => !l.moving && g.rain.got[l.slot] === 0), "the bots stand and collect nothing");
  }
  // a target is kept until taken: the nearest-by-walking coin of the first look is the one he goes for first
  const g = mk("park", LAST);
  withGame(g, () => autopilot(true, "careful"));
  toRain(g);
  run(g, 1.2);
  const id = g.autoNavs[0].rainTarget;
  run(g, 0.2);
  const still = g.rain.coins.find(c => c.id === id);
  assert.ok(!still || still.by || g.autoNavs[0].rainTarget === id, "no dithering: the target changes only when it is taken");
});

test("a kid inside Dad's house when the rain starts is put out of the door: his quota is placed, each coin within the radius of walking", () => {
  const slots = [{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }];
  for (const world of ["park", "city", "beach"]) {
    const g = mk(world, LAST, { slots });
    withGame(g, () => { g.big.hp = 0; startKindWalk(); });
    const z = g.dangerZone;
    for (let i = 0; i < 400 && g.phase === "kindWalk"; i++) {
      withGame(g, () => { Object.assign(g.littles[1], { x: z.x + z.w / 2, y: z.y + z.h / 2, dangerT: 0 }); });   // kid 2 stands in the middle of Dad's house all the way
      step(g, DT);
    }
    assert.equal(g.phase, "rain");
    const kid = g.littles[1];
    assert.ok(!withGame(g, () => inDanger(kid)), `${world}: he is out of Dad's house`);
    const mine = g.rain.coins.filter(c => c.slot === "p2"), want = g.rain.count / 2;
    assert.equal(mine.length, want, `${world}: his full quota is placed (${mine.length} of ${want})`);
    const walk = withGame(g, () => walkDistances(kid));
    assert.ok(mine.every(c => walk[cellOf(c)] <= g.rain.radius.p2), `${world}: each within the radius of walking`);
    assert.ok(withGame(g, () => inDanger(g.big)), "Dad is inside his house");
  }
});

// a guard test: the step the rain starts in used to go on as a play step (a hug next to Dad made a second win); it must not
test("the rain starts once: a kid touching Dad at that moment makes no second hug, win or rain", () => {
  const g = mk("park", LAST);
  withGame(g, () => { g.big.hp = 0; startKindWalk(); });
  const near = () => withGame(g, () => { const b = g.big, back = b.dir + Math.PI; Object.assign(g.littles[0], { x: b.x + Math.cos(back) * (b.r + 14), y: b.y + Math.sin(back) * (b.r + 14), hugCd: 0, hugAnim: 0 }); b.hugCd = 0; b.stun = 0; });
  for (let i = 0; i < 400 && g.phase === "kindWalk"; i++) { near(); step(g, DT); }
  assert.equal(g.phase, "rain");
  const rain = g.rain, hugs = g.events.filter(e => e.type === "hug").length, wins = g.events.filter(e => e.type === "win").length;
  for (let i = 0; i < 30; i++) { near(); step(g, DT); }
  assert.equal(g.rain, rain, "the same rain, not a new one");
  assert.deepEqual([g.events.filter(e => e.type === "hug").length, g.events.filter(e => e.type === "win").length], [hugs, wins], "no hug, no second win");
  assert.equal(wins, 1);
  assert.equal(g.bonusStars.length, 0, "no star on the cleared map");
  assert.equal(g.big.stun, 0);
});

test("the rain also keeps the clock still when the win skips the walk (a debug win): Dad is kind, the fast star holds", () => {
  const g = mk("park", LAST);
  withGame(g, () => winNow());
  assert.equal(g.phase, "rain");
  assert.equal(g.big.kind, true);
  const t0 = g.stats.time;
  run(g, 2);
  assert.equal(g.stats.time, t0);
});

test("at the start: no kid is invulnerable (no blinking), the bots cheer once each", () => {
  const g = mk("park", LAST, { fx: true });
  withGame(g, () => { for (const l of g.littles) l.invuln = 3; });
  withGame(g, () => { g.big.hp = 0; startKindWalk(); });
  for (let i = 0; i < 400 && g.phase === "kindWalk"; i++) { g.fx.length = 0; step(g, DT); }   // the fx of the very step the rain starts in
  assert.equal(g.phase, "rain");
  assert.ok(g.littles.every(l => l.invuln === 0), "invuln 0: the models do not blink");
  const cheers = g.fx.filter(f => f.type === "pop" && f.key === "cheer");
  assert.equal(cheers.length, g.littles.filter(l => l.kind !== "player").length, "one cheer per bot");
});
