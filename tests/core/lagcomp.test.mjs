// SPEC-062 AC 5 / 6 / 8a (the core's part): the pickup and hug rules the client also asks are one definition (core/pickup.js); the Room's lag compensation hook (game.rewind) judges a hug
// against Dad as the kid saw him, and a push (and the chase) only when Dad reaches the kid in the Dad the kid saw (SPEC-098: the present Dad does not count). No rewind (a single game, bots): the rules as before.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, GLOVES, catchUpStep, checkContacts, separate, createGame, hugContact, hugPower, hugReady, hugSound, newInput, pickKey, pickupEffects, pickupKind, spawnStar, step, touchesItem, touchesStar, updateItems, updateStars, withGame } from "../../src/core/index.js";

const game = (slots = [{ slot: "p1", kind: "player" }]) => {
  const g = createGame({ world: "park", n: 1, seed: 3, mode: "online-a", slots });
  withGame(g, () => {
    Object.assign(g.big, { x: 500, y: 500, dir: 0, stun: 0, hugCd: 0, slip: 0, pushCd: 0, noPush: 0, blush: 0, state: "look" });
    g.safeZone = null;
    const l = g.littles[0];
    Object.assign(l, { x: 465, y: 500, state: "ok", hugCd: 0, invuln: 0, hugAnim: 0, dizzy: 0 });   // 35 px behind Dad (he faces +x): within reach (33 + 4)
    g.littles.forEach((q, i) => { if (i) { q.x = 80 + 40 * i; q.y = 80; q.state = "rest"; } });
  });
  return g;
};
const run = (g, f) => withGame(g, f);

test("no rewind: a kid behind Dad hugs, a kid in front is pushed — the rules as they were", () => {
  const g = game();
  run(g, checkContacts);
  assert.equal(g.stats.hugs, 1, "behind: a hug");
  const h = game();
  run(h, () => { h.big.dir = Math.PI; checkContacts(); });
  assert.equal(h.littles[0].state, "down", "in front: a push");
  assert.equal(h.stats.hugs, 0);
});

test("AC 6: with game.rewind the hug is judged against Dad as the kid saw him: he saw Dad's back, Dad has turned round since — a hug, no push", () => {
  const g = game();
  g.rewind = () => ({ x: 500, y: 500, dir: 0 });                  // the kid saw Dad facing away
  run(g, () => { g.big.dir = Math.PI; checkContacts(); });          // the present Dad faces the kid
  assert.equal(g.stats.hugs, 1);
  assert.equal(g.littles[0].state, "ok", "not pushed");
  // a Dad who has walked out of reach since is still hugged: the kid saw him within reach
  const h = game();
  h.rewind = () => ({ x: 500, y: 500, dir: 0 });
  run(h, () => { Object.assign(h.big, { x: 700, y: 500 }); checkContacts(); });
  assert.equal(h.stats.hugs, 1, "the kid touched his back on his screen");
  // a kid whose Dad on his screen was far away does not hug the present Dad's back
  const far = game();
  far.rewind = () => ({ x: 900, y: 500, dir: 0 });
  run(far, checkContacts);
  assert.equal(far.stats.hugs, 0, "on his screen Dad was not there");
  // null: Dad as he is (bots, a kid with no estimate)
  const none = game();
  none.rewind = () => null;
  run(none, checkContacts);
  assert.equal(none.stats.hugs, 1);
});

test("AC 8a: a push needs contact in the present AND in Dad as the kid saw him: a kid who ran away on his screen is not pushed; one Dad really reached is", () => {
  const front = () => { const g = game(); run(g, () => { g.big.dir = Math.PI; }); return g; };
  const away = front();
  away.rewind = () => ({ x: 380, y: 500, dir: Math.PI });           // on his screen Dad was 85 px from him
  run(away, checkContacts);
  assert.equal(away.littles[0].state, "ok", "out of reach on his screen: no push this step");
  assert.equal(away.big.pushCd, 0, "Dad keeps trying on the next steps: nothing was spent");
  const reached = front();
  reached.rewind = () => ({ x: 500, y: 500, dir: Math.PI });        // on his screen Dad faced him within reach
  run(reached, checkContacts);
  assert.equal(reached.littles[0].state, "down", "touched on both: the push");
  const turned = front();
  turned.rewind = () => ({ x: 500, y: 500, dir: 0 });               // on his screen Dad had his back to him
  run(turned, checkContacts);
  assert.equal(turned.littles[0].state, "ok", "Dad had not seen him yet on his screen");
});

test("the hug and pickup rules are the functions the core's steps use (one shared definition)", () => {
  const g = game();
  const l = g.littles[0];
  run(g, () => {
    assert.equal(hugContact(l), true);
    assert.equal(hugReady(l), true);
    g.big.stun = 1;
    assert.equal(hugReady(l), false, "Dad is in his shock");
    g.big.stun = 0; l.hugCd = 1;
    assert.equal(hugReady(l), false, "the kid's own cooldown");
    // a star: picked within r + STAR_PICK, by the core's step and by the shared function alike; its effects carry the key
    l.hugCd = 0; l.x = 100; l.y = 100;
    const s = spawnStar(100 + l.r + CFG.STAR_PICK - 0.5, 100);
    assert.equal(touchesStar(l, s), true);
    g.fx.length = 0;
    updateStars(0.01);
    assert.equal(g.bonusStars.length, 0, "the core picked it up");
    assert.ok(g.fx.filter(e => e.pk === pickKey("star", s.id)).length >= 3, "pop, burst and sound carry the pickup's key");
    const t = spawnStar(100 + l.r + CFG.STAR_PICK + 0.5, 100);
    assert.equal(touchesStar(l, t), false);
    updateStars(0.01);
    assert.equal(g.bonusStars.length, 1, "just out of reach: not picked");
    // an item: r + ITEM_PICK
    g.items.push({ id: 77, kind: "boots", x: 100 + l.r + CFG.ITEM_PICK - 0.5, y: 100, t: 0, life: 99 });
    assert.equal(touchesItem(l, g.items[0]), true);
    assert.equal(pickupKind("boots"), true);
    assert.equal(pickupKind("banana"), false);
    g.fx.length = 0;
    updateItems(0.01);
    assert.ok(l.fx.boots > 0, "the core gave him the boots");
    assert.ok(g.fx.some(e => e.type === "sfx" && e.pk === "item#77"));
  });
});

test("SPEC-062 AC 7: catchUpStep is one extra step of a player's own walking — only when the core would move players this step (not in Dad's walk home, not once won)", () => {
  const g = game();
  const l = g.littles[0];
  withGame(g, () => { g.inputs.p1 = { ...newInput(), mx: 1 }; });
  const walk = () => { withGame(g, () => { l.x = 300; l.y = 300; l.hugAnim = 0; l.state = "ok"; }); const ok = catchUpStep(g, 0); return [ok, l.x - 300]; };
  let [ok, dx] = walk();
  assert.equal(ok, true, "a normal level: he moves");
  assert.ok(Math.abs(dx - CFG.PLAYER_SPEED * CFG.STEP) < 1.5, `one step of walking: ${dx.toFixed(2)} px`);
  assert.equal(l.moving, true);
  withGame(g, () => { g.big.kind = true; g.phase = "kindWalk"; });
  [ok, dx] = walk();
  assert.deepEqual([ok, dx], [false, 0], "Dad's walk home: the players stand, so does the extra step");
  withGame(g, () => { g.phase = "rain"; });
  [ok] = walk();
  assert.equal(ok, true, "the coin rain: players walk (Dad is kind and inside, and they still move)");
  withGame(g, () => { g.big.kind = false; g.phase = "won"; });
  [ok, dx] = walk();
  assert.deepEqual([ok, dx], [false, 0], "won: nothing moves");
  withGame(g, () => { g.phase = "hugEnd"; });
  [ok] = walk();
  assert.equal(ok, true, "the last hug's second: the core still walks the players");
  assert.equal(catchUpStep(g, 1), false, "a bot is no player: no input of his to play");
});

test("SPEC-062: the hug cooldown is CFG.HUG_CD; the hug sound and the hearts it takes are one definition (hugPower, hugSound); a pickup's effects are one definition (pickupEffects)", () => {
  const g = game();
  withGame(g, () => {
    const l = g.littles[0];
    checkContacts();
    assert.ok(Math.abs(l.hugCd - (CFG.HUG_CD + CFG.HUG_ANIM)) < 1e-9, "the cooldown after a hug");
    assert.equal(hugPower(l), 1);
    assert.equal(hugSound(1), "hug");
    l.glove = "mittens"; l.gloveCharges = 2;
    assert.equal(hugPower(l), GLOVES.mittens.power, "a glove with charges: its power");
    assert.equal(hugSound(hugPower(l)), "hug_mega");
    l.gloveCharges = 0;
    assert.equal(hugPower(l), 1, "no charges: a plain hug");
    // the core's pickup emits exactly what pickupEffects lists
    l.hugAnim = 0;                                                  // (off Dad's back: he can pick things up)
    const s = spawnStar(l.x + 5, l.y);
    g.fx.length = 0;
    updateStars(0.01);
    assert.deepEqual(g.fx.filter(e => e.type !== "game").map(e => { const { type, ...d } = e; return [type, d]; }), pickupEffects("star", s, l));
  });
});

// SPEC-067: the same rules through the real step — the chase push (reach +8, no facing check) runs in updateBig, before checkContacts, so
// the tests above, which call checkContacts alone, could not see that it pushed by itself. Dad chases (he faces the kid, the kid is in reach).
const chasing = () => { const g = game(); run(g, () => { g.big.dir = Math.PI; }); return g; };
const once = g => step(g, CFG.STEP);

test("SPEC-067 AC 1: the chase push asks the rewound Dad too (the real step): a kid who ran away on his screen is not pushed, one Dad reached on both is", () => {
  const away = chasing();
  away.rewind = () => ({ x: 380, y: 500, dir: Math.PI });           // on his screen Dad was 85 px from him
  once(away);
  assert.equal(away.littles[0].state, "ok", "out of reach on his screen: no push");
  assert.equal(away.big.pushCd, 0, "nothing was spent: Dad tries again on the next step");
  const reached = chasing();
  reached.rewind = () => ({ x: 500, y: 500, dir: Math.PI });        // on his screen Dad faced him within reach
  once(reached);
  assert.equal(reached.littles[0].state, "down", "in reach on both: the push, as today");
  const local = chasing();                                          // no rewind (a local game, bots): the chase push as before
  once(local);
  assert.equal(local.littles[0].state, "down");
});

test("SPEC-067 AC 2: a hug seen on the kid's screen is a hug, not a push (the real step)", () => {
  const g = chasing();                                              // the present Dad faces the kid …
  g.rewind = () => ({ x: 500, y: 500, dir: 0 });                    // … on his screen Dad had his back to him
  once(g);
  assert.equal(g.stats.hugs, 1, "the hug he saw lands");
  assert.equal(g.littles[0].state, "ok", "and no push turned it down");
});

test("SPEC-067 AC 3: the wide push does not hit a kid the rewound Dad could not reach", () => {
  const wide = rewind => {
    const g = game([{ slot: "p1", kind: "player" }, { slot: "p2", kind: "player" }]);
    withGame(g, () => {
      Object.assign(g.big, { dir: Math.PI, boss: "school" });                                            // the widest Dad
      g.littles[0].hugCd = 99;                                                                           // the one he catches (no hug of his own)
      Object.assign(g.littles[1], { x: 430, y: 500, state: "ok", invuln: 0, hugAnim: 0, dizzy: 0, hugCd: 99 });   // another in front of him, inside the wide reach
    });
    g.rewind = rewind;
    once(g);
    return g.littles.map(l => l.state);
  };
  assert.deepEqual(wide(null).slice(0, 2), ["down", "down"], "no rewind: both fall, as before");
  const saw = l => (l.slot === "p2" ? { x: 900, y: 500, dir: Math.PI } : { x: 500, y: 500, dir: Math.PI });
  assert.deepEqual(wide(saw).slice(0, 2), ["down", "ok"], "p2 was out of the rewound Dad's reach: he stays up");
});

// SPEC-098: everything between a human kid and Dad is judged in the kid's own time frame (the Dad he sees), and a bot never moves a human.
const walked = () => { const g = chasing(); g.rewind = l => (l.kind === "player" ? { x: 420, y: 500, dir: 0 } : null); return g; };   // Dad as the kid saw him: 45 px back, facing him

test("SPEC-098 AC 1: separate() pushes a human kid out of the Dad he sees, not out of the present one", () => {
  const g = walked();
  run(g, () => { g.littles[0].x = 440; separate(); });
  assert.ok(Math.abs(g.littles[0].x - (420 + g.big.r + g.littles[0].r)) < 1e-6, `${g.littles[0].x}: r + R from the rewound Dad`);
  const local = chasing();
  run(local, () => { local.littles[0].x = 480; separate(); });
  assert.ok(Math.abs(local.littles[0].x - (500 - local.big.r - local.littles[0].r)) < 1e-6, "no rewind: out of the present Dad, as before");
});

test("SPEC-098 AC 1: a kid who stands is pushed by a Dad who walks up to him in the rewound time (the real step), and is not carried", () => {
  const g = chasing(), x0 = g.littles[0].x;
  let rx = 400;                                                     // the Dad the kid sees walks up from 65 px; the present one is already on top of him (15 px)
  g.big.x = 480;
  g.rewind = l => (l.kind === "player" ? { x: rx, y: 500, dir: 0 } : null);
  let steps = 0;
  while (g.littles[0].state === "ok" && steps < 40) { rx += 3; once(g); steps++; }
  assert.equal(g.littles[0].state, "down", "Dad reached him on the kid's screen: the push");
  assert.ok(Math.abs(g.littles[0].x - x0) < 5, `moved ${Math.abs(g.littles[0].x - x0)} px before the push`);
  const never = chasing();
  never.rewind = l => (l.kind === "player" ? { x: 380, y: 500, dir: Math.PI } : null);
  for (let i = 0; i < 10; i++) once(never);
  assert.equal(never.littles[0].state, "ok", "a kid the Dad he saw never reached is not pushed");
});

test("SPEC-098 AC 1: a hug seen on the kid's screen still wins over the push", () => {
  const g = chasing();
  g.rewind = l => (l.kind === "player" ? { x: 500, y: 500, dir: 0 } : null);
  once(g);
  assert.equal(g.stats.hugs, 1);
  assert.equal(g.littles[0].state, "ok");
});

test("SPEC-098 AC 3: online a bot never moves a human in separate(); a downed bot still gives way; offline both move", () => {
  const pair = (rewind, botState = "ok") => {
    const g = game([{ slot: "p1", kind: "player" }]);
    withGame(g, () => {
      Object.assign(g.big, { x: 1500, y: 1500 });
      const bot = g.littles[1];
      Object.assign(g.littles[0], { x: 300, y: 300 });
      Object.assign(bot, { x: 310, y: 300, state: botState, hugAnim: 0 });
      g.littles.forEach((q, i) => { if (i > 1) { q.x = 80 + 40 * i; q.y = 80; q.state = "rest"; } });
      g.rewind = rewind;
      separate();
    });
    return [g.littles[0].x, g.littles[1].x];
  };
  const online = pair(() => null);
  assert.equal(online[0], 300, "the human keeps his place");
  assert.ok(online[1] > 310, "the bot gave way");
  const offline = pair(null);
  assert.ok(offline[0] < 300 && offline[1] > 310, "offline: both move");
  const down = pair(() => null, "down");
  assert.ok(down[0] < 300 && down[1] === 310, "a downed bot does not move: the human gives way");
});
