// SPEC-077 AC 1–13, 20: the twelve joke secrets in the core — each fires on its trigger and not without it, the once-rules, the kids that count, none in practice / online / after the win, and the hard rule:
// a game plays exactly the same with the secrets on and off. Core tests: headless games at the fixed step, seeded.
import test from "node:test";
import assert from "node:assert/strict";
import { CELL, CFG, WORLDS, checkContacts, createGame, eventsSince, freshProgress, levelsPerWorld, logEvent, orderedEvents, secretsCount, step, updateSecrets, useGame, wavePhase, withGame } from "../../src/core/index.js";

const DT = CFG.STEP, S = CFG.SECRETS;
const IDS = ["sleepy", "dizzy", "grouphug", "doublekiss", "banana2", "closecall", "puddles", "goal", "icecream", "statues", "surf", "snowdad"];
const found = (g, id) => g.events.filter(e => e.type === "secret" && (!id || e.id === id));
const run = (g, sec, each) => { for (let i = 0, n = Math.round(sec / DT); i < n; i++) { each?.(i); step(g, DT); } };
const place = (l, x, y, dir) => Object.assign(l, { x, y, dir: dir ?? l.dir, kx: 0, ky: 0 });
// a calm scene: the bots rest in a corner, Dad stands and looks about and catches nobody, the players stand where the test puts them
function scene(world, n, opts = {}) {
  const g = createGame({ world, n, seed: 5, players: 2, fx: false, ...opts });
  useGame(g);
  for (const l of g.littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 });
  Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, noPush: 1e9 });
  place(g.littles[0], 300, 500, 0); place(g.littles[1], 340, 500, 0);
  return g;
}
const behindDad = (g, l, d = 30) => place(l, g.big.x - Math.cos(g.big.dir) * d, g.big.y - Math.sin(g.big.dir) * d, g.big.dir);
// a step for whatever hits Dad to land, then until he is on his feet again
const lieDown = g => { run(g, 0.1); for (let i = 0; i < 600 && g.big.slip > 0; i++) step(g, DT); run(g, 0.2); };
// the first level of the world whose trick has `ok`
const levelWith = (world, ok) => { for (let n = 1; n <= levelsPerWorld(); n++) { const g = scene(world, n); if (ok(g)) return g; } throw new Error(`no ${world} level`); };

test("twelve secrets: six in any world, one each in the six worlds; the numbers of the spec", () => {
  assert.deepEqual(S.list.map(s => s.id), IDS);
  assert.deepEqual(S.list.filter(s => !s.world).map(s => s.id), IDS.slice(0, 6));
  assert.deepEqual(S.list.filter(s => s.world).map(s => s.world), WORLDS);
  assert.deepEqual([S.sleepy.quietTime, S.dizzy.turns, S.dizzy.spinTime, S.dizzy.cooldown, S.grouphug.groupGap, S.puddles.puddleCount, S.icecream.truckTime, S.statues.bells, S.surf.waves, S.snowdad.hits], [20, 5, 6, 10, 1.5, 5, 3, 3, 3, 3]);
});

test("sleepy: Dad on his patrol with nobody seen or heard for 20 s yawns — once per level", () => {
  const g = createGame({ world: "park", n: 1, seed: 5, players: 1, fx: false });
  useGame(g);
  for (const l of g.littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 });
  run(g, 19);
  assert.equal(found(g).length, 0, "not yet");
  run(g, 3);
  assert.deepEqual(found(g).map(e => [e.id, e.slot]), [["sleepy", "big"]]);
  run(g, 40);
  assert.equal(found(g, "sleepy").length, 1, "once per level");
});

test("sleepy: a Dad who chases, searches, hears, is hearing noise or has just pushed somebody never dozes", () => {
  const marks = [b => { b.state = "chase"; }, b => { b.state = "search"; }, b => { b.hearLook = 1; }, b => { b.noise = 1; }, b => { b.noPush = 1; }];
  for (const mark of marks) {
    const g = createGame({ world: "park", n: 1, seed: 5, players: 1, fx: false });
    withGame(g, () => { for (let i = 0; i < 25 / DT; i++) { g.big.state = "patrol"; mark(g.big); updateSecrets(DT); } });
    assert.equal(found(g).length, 0, String(mark));
  }
});

test("dizzy: five turns in 6 s on the move → stars; slower, or standing still, not; once per 10 s per player", () => {
  const spin = (g, rate, sec, slot = 0) => { let a = 0; run(g, sec, () => { a += rate * DT; Object.assign(g.inputs["p" + (slot + 1)], { mx: Math.cos(a), my: Math.sin(a) }); }); Object.assign(g.inputs["p" + (slot + 1)], { mx: 0, my: 0 }); };
  const a = scene("park", 3);
  spin(a, 3, 8);                                              // 3 rad/s: at most 2.9 turns in 6 s
  assert.equal(found(a).length, 0);
  const b = scene("park", 3);
  spin(b, 8, 6);
  assert.deepEqual(found(b).map(e => [e.id, e.slot]), [["dizzy", "p1"]]);
  spin(b, 8, 6);                                              // 4 s later again five turns, but the 10 s have not passed
  assert.equal(found(b).length, 1, "once per 10 s per player");
  spin(b, 8, 6);
  assert.equal(found(b).length, 2, "after the 10 s again");
  const c = scene("park", 3);
  spin(c, -8, 5);                                             // the other way round counts too
  assert.equal(found(c, "dizzy").length, 1);
  const d = scene("park", 3);
  spin(d, 8, 5, 1);                                           // the second player counts for himself
  assert.deepEqual(found(d).map(e => e.slot), ["p2"]);
});

test("dizzy fires at the same steps for an uneven spin that stops, turns back and speeds up", () => {
  const g = scene("park", 3), fired = [];
  const rateAt = t => {
    if (t % 17 < 9) return 7 + 2 * Math.sin(t);
    if (t % 17 < 11) return -9;
    return -6.5 - Math.cos(t * 3);
  };
  let a = 0, seen = 0;
  for (let i = 0; i < 60 / DT; i++) {
    const t = i * DT;
    a += rateAt(t) * DT;
    Object.assign(g.inputs.p1, t % 23 < 21 ? { mx: Math.cos(a), my: Math.sin(a) } : { mx: 0, my: 0 });
    step(g, DT);
    if (found(g, "dizzy").length > seen) { seen++; fired.push(i); }
  }
  assert.deepEqual(fired, [242, 842, 1803, 2403, 3047]);   // recorded before SPEC-123
});

test("a step with nothing new in the log takes no slice of the event ring", () => {
  const g = scene("park", 3);
  logEvent("noise", {}); updateSecrets(DT);
  let slices = 0;
  g.events.slice = (...a) => { slices++; return Array.prototype.slice.apply(g.events, a); };
  for (let i = 0; i < 100; i++) updateSecrets(DT);
  delete g.events.slice;
  assert.equal(slices, 0);
});

// A hug by `l` (a player, or a bot told to attack) from behind, as the rules do it
function hugBy(g, l) {
  g.big.dir = 0; g.big.state = "look";
  behindDad(g, l);
  withGame(g, () => { l.task = "attack"; checkContacts(); updateSecrets(DT); });
}
// steps until Dad can be hugged again (his shock and rest from the last hug are over)
const untilHuggable = g => { for (let i = 0; i < 600 && g.big.hugCd > 0; i++) step(g, DT); };

test("grouphug: a second kid's hug as soon as Dad can be hugged again → the word; a late one, or the same kid's, not", () => {
  const g = scene("park", 3);
  hugBy(g, g.littles[0]);
  assert.equal(g.stats.hugs, 1);
  untilHuggable(g);
  hugBy(g, g.littles[1]);
  assert.equal(g.stats.hugs, 2);
  assert.deepEqual(found(g).map(e => e.id), ["grouphug"]);
  const late = scene("park", 3);                              // the second hug comes 3 s after Dad was ready: a hug each, no group
  hugBy(late, late.littles[0]);
  untilHuggable(late);
  run(late, S.grouphug.groupGap + 1);
  hugBy(late, late.littles[1]);
  assert.equal(late.stats.hugs, 2);
  assert.equal(found(late).length, 0);
  const same = scene("park", 3);                              // the same kid twice
  hugBy(same, same.littles[0]);
  untilHuggable(same);
  run(same, CFG.HUG_ANIM + 1);
  hugBy(same, same.littles[0]);
  assert.equal(same.stats.hugs, 2);
  assert.equal(found(same).length, 0);
});

test("grouphug: a bot is one of the two kids", () => {
  const g = scene("park", 3);
  hugBy(g, g.littles[0]);
  untilHuggable(g);
  const bot = g.littles.find(l => l.kind === "bot");
  bot.state = "ok";
  hugBy(g, bot);
  assert.equal(bot.hugAnim > 0, true);
  assert.equal(found(g, "grouphug").length, 1);
});

test("grouphug: at least one of the two kids is a player — two bots alone never count", () => {
  const bots = scene("park", 3), [b1, b2] = bots.littles.filter(l => l.kind === "bot");
  b1.state = "ok"; b2.state = "ok";
  hugBy(bots, b1);
  untilHuggable(bots);
  hugBy(bots, b2);
  assert.equal(bots.stats.hugs, 2);
  assert.equal(found(bots).length, 0, "two bots");
  const mixed = scene("park", 3), bot = mixed.littles.find(l => l.kind === "bot");
  bot.state = "ok";
  hugBy(mixed, bot);
  untilHuggable(mixed);
  hugBy(mixed, mixed.littles[0]);
  assert.equal(found(mixed, "grouphug").length, 1, "a bot, then a player");
});

test("doublekiss: a kiss that hits while Dad is red from the one before; a kiss after he is no longer red, not", () => {
  const throwAt = (g, i) => { const l = g.littles[i]; place(l, 400, 320, 0); l.kissCd = 0; g.inputs[l.slot].kiss = true; run(g, 0.5); };
  const g = scene("park", 3, { stock: { kisses: 9 } });
  throwAt(g, 0);
  assert.ok(g.big.blush > 0, "the first kiss makes him red");
  assert.equal(found(g).length, 0);
  throwAt(g, 1);
  assert.deepEqual(found(g).map(e => [e.id, e.slot]), [["doublekiss", "p2"]]);
  const late = scene("park", 3, { stock: { kisses: 9 } });
  throwAt(late, 0);
  run(late, CFG.KISS_BLUSH + 1);
  assert.equal(late.big.blush, 0);
  throwAt(late, 1);
  assert.equal(found(late).length, 0);
});

test("banana2: Dad's second slip of the level (a banana or the watermelon) — not the first, not the third", () => {
  const slip = (g, kind) => { g.items.push({ id: 900 + g.items.length, kind, x: g.big.x, y: g.big.y, t: 0, life: 99 }); lieDown(g); };
  const g = scene("beach", 3);
  slip(g, "banana");
  assert.equal(found(g).length, 0);
  slip(g, "watermelon");
  assert.deepEqual(found(g).map(e => [e.id, e.slot]), [["banana2", "big"]]);
  slip(g, "banana");
  assert.equal(found(g, "banana2").length, 1, "once");
});

test("closecall: out of Dad's house on his feet in the last second of the countdown; earlier, or thrown out, not", () => {
  const z = g => ({ x: g.dangerZone.x + g.dangerZone.w / 2, y: g.dangerZone.y + g.dangerZone.h / 2 });
  const leave = (left, stay) => {
    const g = scene("park", 3), l = g.littles[0];
    Object.assign(g.big, { x: 40, y: 600 });
    place(l, z(g).x, z(g).y); l.dangerT = CFG.DANGER_TIME - left;
    run(g, stay);
    place(l, g.dangerZone.x - 80, g.dangerZone.y - 40);
    run(g, 0.2);
    return g;
  };
  assert.deepEqual(found(leave(0.6, 0.2)).map(e => [e.id, e.slot]), [["closecall", "p1"]]);
  assert.equal(found(leave(2.5, 0.2)).length, 0, "with 2 s left it is no close call");
  assert.equal(found(leave(0.6, 1.5)).length, 0, "thrown out is not on his feet");
});

test("puddles: one player splashes through five different puddles of a level; four, or the same one again, not", () => {
  const g = levelWith("park", q => q.trick.pieces.length >= S.puddles.puddleCount);
  const l = g.littles[0], P = g.trick.pieces;
  const through = p => { place(l, p.cx * CELL, p.cy * CELL); g.inputs.p1.mx = 1; run(g, 0.1); place(l, 300, 560); run(g, 0.1); };
  for (const p of P.slice(0, 4)) through(p);
  through(P[0]);
  assert.equal(found(g).length, 0, "four puddles, one twice");
  through(P[4]);
  assert.deepEqual(found(g).map(e => [e.id, e.slot]), [["puddles", "p1"]]);
  through(P[1]);
  assert.equal(found(g).length, 1, "once per player and level");
});

test("puddles: a splash with the kid out of every puddle (nudged out in the same step) is no puddle of the five", () => {
  const g = levelWith("park", q => q.trick.pieces.length >= S.puddles.puddleCount), l = g.littles[0];
  withGame(g, () => {
    for (const p of g.trick.pieces.slice(0, 4)) { place(l, p.cx * CELL, p.cy * CELL); logEvent("splash", { who: 0, kind: "player" }); updateSecrets(DT); }
    place(l, 300, 560);
    logEvent("splash", { who: 0, kind: "player" }); updateSecrets(DT);
  });
  assert.equal(found(g).length, 0, "four puddles and a nudge");
});

test("goal: a football a player kicked comes to the goal (a pond of the Field) — once per kick; a bot's kick, a ball far from the goal, not", () => {
  const g = levelWith("field", q => q.obstacles.some(o => o.kind === "pond"));
  const net = g.obstacles.find(o => o.kind === "pond"), cx = net.x + net.w / 2, cy = net.y + net.h / 2;
  const ball = (by, x, y, id) => g.shots.push({ id, kind: "football", x, y, dx: 1, dy: 0, left: 500, bounces: 0, t: 0, by, seen: false });
  g.big.x = 40; g.big.y = 600;
  ball(0, net.x - 120, cy, 1); ball(g.littles.findIndex(l => l.kind === "bot"), net.x - 3, cy, 2);
  run(g, 0.05);
  assert.equal(found(g).length, 0, "far from the goal, and a bot's");
  ball(0, net.x - 3, cy, 3);
  run(g, 0.1);
  assert.deepEqual(found(g).map(e => [e.id, e.slot, e.x, e.y]), [["goal", "p1", cx, cy]]);
});

test("icecream: a player standing next to the waiting truck for 3 s; walking about it, or far from it, not", () => {
  const stand = (moving, far) => {
    const g = levelWith("city", q => q.trick.pieces.length > 0), l = g.littles[0];
    run(g, 3.5, () => { const t = g.trick.st; place(l, t.x + (far ? 6 * CELL : 0), t.y); l.moving = moving; if (moving) g.inputs.p1.mx = 0.1; });
    return g;
  };
  assert.deepEqual(found(stand(false, false)).map(e => [e.id, e.slot]), [["icecream", "p1"]]);
  assert.equal(found(stand(false, true)).length, 0, "far from the truck");
  assert.equal(found(stand(true, false)).length, 0, "moving");
});

test("statues: still through three bells in a row → the word; one move in between starts the count again", () => {
  const bells = (moveAt) => {
    const g = scene("school", 3);
    for (let k = 0; k < 3; k++) {
      g.trick.t = 30 * k + 26;
      run(g, 5, () => { g.inputs.p1.mx = k === moveAt && g.trick.st.ph === "ring" ? 1 : 0; });
    }
    return g;
  };
  assert.deepEqual(found(bells(-1)).map(e => [e.id, e.slot]), [["statues", "p1"], ["statues", "p2"]]);
  assert.deepEqual(found(bells(1)).map(e => [e.id, e.slot]), [["statues", "p2"]], "only the one that stood still");
});

test("surf: a player in the water strip when three waves cover it; two, or standing on the sand, not", () => {
  const waves = (n, inside) => {
    const g = levelWith("beach", q => q.trick.pieces.length > 0), p = g.trick.pieces[0], off = g.trick.meta.off ?? 0;
    for (let k = 0; k < n; k++) {
      g.trick.t = 20 * (k + 1) - off - 7;                     // 7 s before the wave of this cycle is gone: it comes up in 1 s
      assert.equal(wavePhase(g.trick.t, off).up, false);
      run(g, 8, () => place(g.littles[0], inside ? (p.x + p.w / 2) * CELL : 40, inside ? (p.y + p.h / 2) * CELL : 40));
    }
    return g;
  };
  assert.deepEqual(found(waves(3, true)).map(e => [e.id, e.slot]), [["surf", "p1"]]);
  assert.equal(found(waves(2, true)).length, 0);
  assert.equal(found(waves(3, false)).length, 0);
});

test("snowdad: the third snowball that hits Dad in a level — not the second", () => {
  const g = scene("winter", 3);
  const throwBall = i => { g.shots.push({ id: 700 + i, kind: "snowball", x: g.big.x - 10, y: g.big.y, dx: 1, dy: 0, left: 200, bounces: 0, t: 0, by: 0, seen: false }); lieDown(g); };
  throwBall(0); throwBall(1);
  assert.equal(found(g).length, 0);
  throwBall(2);
  assert.deepEqual(found(g).map(e => [e.id, e.slot]), [["snowdad", "big"]]);
});

test("bots count only for the group hug, and Dad's slips and snowballs: a bot's splash or kiss records nothing", () => {
  const g = scene("park", 3), bot = g.littles.findIndex(l => l.kind === "bot");
  withGame(g, () => {
    logEvent("kiss", { who: bot, result: "hit", blush: false });
    for (let i = 0; i < 6; i++) logEvent("splash", { who: bot, kind: "bot" });
    g.big.blush = 1; updateSecrets(DT); g.big.blush = 1;
    logEvent("kiss", { who: bot, result: "hit", blush: false }); updateSecrets(DT);
  });
  assert.equal(found(g).length, 0);
});

test("no secrets in a practice game, an online room, or once the level is won", () => {
  assert.equal(createGame({ world: "park", n: 1, practice: 1, seed: 1, fx: false }).secrets, null);
  assert.equal(createGame({ world: "park", n: 1, mode: "online-a", seed: 1, fx: false }).secrets, null);
  assert.ok(createGame({ world: "park", n: 1, seed: 1, fx: false }).secrets);
  const spin = phase => { const g = scene("park", 3); g.phase = phase; g.pendingWin = 99; let a = 0; run(g, 6, () => { a += 8 * DT; Object.assign(g.inputs.p1, { mx: Math.cos(a), my: Math.sin(a) }); }); return found(g).length; };
  assert.equal(spin("play"), 1);
  assert.equal(spin("hugEnd"), 0);
});

// ---------- the hard rule: nothing changes in the game ----------
// what the rules read and the picture shows of a game, as plain text
const stateOf = g => JSON.stringify({
  t: g.stats.time, rng: g.rng, hugs: g.stats.hugs, pushes: g.stats.pushes, phase: g.phase, hp: g.big.hp, items: g.items.length, shots: g.shots.length,
  big: ["x", "y", "dir", "state", "stun", "slip", "blush", "timer", "noPush", "pushCd", "hugCd", "noise", "hearCd", "patrolT"].map(k => g.big[k]),
  kids: g.littles.map(l => ["x", "y", "dir", "state", "speedFrac", "downTimer", "dizzy", "invuln", "dangerT", "hugCd", "kissCd", "hugAnim", "rescue", "moving"].map(k => l[k]))
});
// the same ~10 s (`steps`) twice, with the secrets on and off (no watchers: g.secrets null): the game state at every half second must be the same
function playTwice(world, n, script, steps = 600) {
  const states = on => {
    const g = createGame({ world, n, seed: 9, players: 2, fx: false, stock: { kisses: 9 } });
    if (!on) g.secrets = null;
    useGame(g);
    const out = [];
    for (let i = 0; i < steps && g.phase !== "won"; i++) { script(g, i); step(g, DT); if (i % 30 === 0) out.push(stateOf(g)); }
    return { out, found: found(g).length };
  };
  return { on: states(1), off: states(0) };
}

test("the game is the same with the secrets on and off: p1 spins (a secret fires), the rest plays on its own", () => {
  const { on, off } = playTwice("park", 3, (g, i) => { const a = i * 0.14; Object.assign(g.inputs.p1, { mx: Math.cos(a), my: Math.sin(a) }); });
  assert.ok(on.found >= 1 && off.found === 0, `${on.found} / ${off.found}`);
  assert.deepEqual(on.out, off.out);
});

for (const world of WORLDS) {
  test(`the game is the same with the secrets on and off: ${world}, both players on the autopilot`, () => {
    const { on, off } = playTwice(world, 5, g => { g.autoOn = true; }, 1800);   // 30 s: long enough for the players' hugs to make a group hug in every world
    assert.ok(on.found >= 1 && off.found === 0, `${on.found} / ${off.found} secrets`);
    assert.deepEqual(on.out, off.out);
  });
}

test("eventsSince reads the tail of the ring in time order, wrapped or not, and an empty one when nothing is new", () => {
  const max = CFG.EVENT_LOG_MAX;
  CFG.EVENT_LOG_MAX = 5;
  try {
    const g = createGame({ world: "park", n: 1, seed: 1, fx: false });
    withGame(g, () => {
      g.events.length = 0; g.eventsHead = 0; g.eventSeq = 0;
      for (let i = 1; i <= 12; i++) {
        logEvent("t", { i });
        for (let from = 0; from <= i; from++) {
          const n = Math.min(i - from, 5), want = n > 0 ? orderedEvents().slice(-n) : [];
          assert.deepEqual(eventsSince(from).map(e => e.i), want.map(e => e.i), `after ${i} events, from ${from}`);
        }
      }
      assert.deepEqual(eventsSince(12), []);
    });
  } finally { CFG.EVENT_LOG_MAX = max; }
});

test("secretsCount is the secrets a progress has — the ones of the list only", () => {
  const p = freshProgress();
  assert.equal(secretsCount(p), 0);
  Object.assign(p.secrets, { sleepy: "2026-12-01T10:00:00.000Z", goal: "2026-12-01T10:00:00.000Z", nope: "2026-12-01T10:00:00.000Z" });
  assert.equal(secretsCount(p), 2);
  assert.equal(secretsCount(null), 0);
});

// SPEC-111: the banana snake's fright is `blush` too, but no kiss made it: a kiss that hits then is no double kiss
test("doublekiss: a kiss at a Dad the banana snake scared is no double kiss", () => {
  const g = scene("park", 6, { stock: { kisses: 9 } });
  Object.assign(g.big, { blush: 3, blushBy: -1 });
  const l = g.littles[0]; place(l, 400, 320, 0); l.kissCd = 0; g.inputs[l.slot].kiss = true; run(g, 0.5);
  assert.equal(found(g).length, 0);
});
