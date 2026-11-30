// SPEC-062 AC 5 / 6 / 8a (the core's part): the pickup and hug rules the client also asks are one definition (core/pickup.js); the Room's lag compensation hook (game.rewind) judges a hug
// against Dad as the kid saw him, and a push only when Dad touches the kid in the present AND in the Dad the kid saw. No rewind (a single game, bots): the rules as before.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, checkContacts, createGame, hugContact, hugReady, pickKey, pickupKind, spawnStar, touchesItem, touchesStar, updateItems, updateStars, withGame } from "../../src/core/index.js";

const game = () => {
  const g = createGame({ world: "park", n: 1, seed: 3, mode: "online-a", slots: [{ slot: "p1", kind: "player" }] });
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
