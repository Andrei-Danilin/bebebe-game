// SPEC-062 AC 5 / 6 (client, no browser): a kid's own pickups and hug show at once — hidden and played from the prediction, the Room's later effects of the same pickup dropped, the thing put back
// without a sound when the Room does not confirm it in time; the economy is never touched here.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, withGame } from "../../src/core/index.js";
import { applyHug, applyPickups, filterEvents, predicted, resetPredicted } from "../../src/client/online/predicted.js";
import { netStats, resetNetStats } from "../../src/client/online/netstats.js";

const view = () => {
  const g = createGame({ world: "park", n: 1, seed: 1, mode: "online-a", slots: [{ slot: "p1", kind: "player" }, ...[1, 2, 3, 4].map(i => ({ slot: "bot" + i, kind: "bot" }))], fx: true });
  resetPredicted(); resetNetStats();
  const hero = g.littles[0];
  Object.assign(hero, { x: 200, y: 200, state: "ok" });
  return { g, hero, pos: { x: 200, y: 200 } };
};
const sfx = g => g.fx.filter(e => e.type === "sfx");
const star = (id, x = 200 + 11 + CFG.STAR_PICK - 1, y = 200) => ({ id, x, y, t: 0, life: 99 });
const roomEvents = pk => [{ type: "pop", key: null, args: ["+3"], x: 1, y: 1, color: "#fde047", pk }, { type: "burst", kind: "star", x: 1, y: 1, n: 16, color: "#fde047", pk }, { type: "sfx", name: "star", slot: "p1", pk }, { type: "game", e: { type: "coins", slot: "p1", reason: "star", amount: 3 } }];

test("AC 5: a star the hero touches is hidden at once and plays this kid's pop, burst and sound; the Room's effects of the same star are dropped (the coins event still passes)", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(12)];
  applyPickups(g, hero, pos, 1000);
  assert.equal(g.bonusStars.length, 0, "hidden at once");
  assert.deepEqual(g.fx.map(e => [e.type, e.pk]), [["pop", "star#12"], ["burst", "star#12"], ["sfx", "star#12"]]);
  assert.deepEqual([sfx(g)[0].name, sfx(g)[0].slot], ["star", "p1"]);
  assert.equal(netStats.counts.pick, 1);
  g.fx.length = 0;
  g.bonusStars = [star(12)];                                  // the picture still shows it (drawn from the past)
  applyPickups(g, hero, pos, 1100);
  assert.equal(g.bonusStars.length, 0, "still hidden");
  assert.equal(g.fx.length, 0, "and nothing plays a second time");
  const played = filterEvents(roomEvents("star#12"), "p1");
  assert.deepEqual(played.map(e => e.type), ["game"], "the Room's pop, burst and sound for this kid are not played again; the economy event is");
  assert.equal(predicted.picks.get("star#12").confirmed, true);
  g.bonusStars = [star(12)];
  applyPickups(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS + 200);
  assert.equal(g.bonusStars.length, 0, "confirmed: stays hidden however long the picture shows it");
  assert.equal(netStats.counts.pickUndone, 0);
  // gone from the picture: the entry ends a moment later
  g.bonusStars = [];
  applyPickups(g, hero, pos, 2000); applyPickups(g, hero, pos, 2000 + CFG.ONLINE.PICK_CONFIRM_MS * 2 + 50);
  assert.equal(predicted.picks.size, 0);
});

test("AC 5: the Room did not give it to him in PICK_CONFIRM_MS: the star is back, with no sound, counted — and not taken again while he stands on it", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000);
  g.fx.length = 0;
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS - 10);
  assert.equal(g.bonusStars.length, 0, "inside the wait: hidden");
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS + 10);
  assert.equal(g.bonusStars.length, 1, "after the wait: it is there again");
  assert.equal(g.fx.length, 0, "without a sound");
  assert.equal(netStats.counts.pickUndone, 1);
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS + 60);
  assert.equal(g.bonusStars.length, 1);
  assert.equal(g.fx.length, 0, "not predicted again");
  assert.equal(netStats.counts.pick, 1);
});

test("AC 5: another kid got it first (the Room's sound is his): the star goes back at once and his effects play as always", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(8)];
  applyPickups(g, hero, pos, 1000);
  g.fx.length = 0;
  const theirs = roomEvents("star#8").map(e => (e.type === "sfx" ? { ...e, slot: "p2" } : e));
  const played = filterEvents(theirs, "p1");
  assert.deepEqual(played.map(e => e.type), ["pop", "burst", "sfx", "game"], "the other kid's pickup is played (the sound at the other kids' volume: the client's slot rule)");
  g.bonusStars = [star(8)];
  applyPickups(g, hero, pos, 1050);
  assert.equal(g.bonusStars.length, 1, "back on the screen: it was not his");
  assert.equal(netStats.counts.pickUndone, 1);
});

test("AC 5: items (boots, cloak, shield) are predicted by the core's own radius; a banana and the world's items are not; a rain coin only once it has landed; the economy is untouched", () => {
  const { g, hero, pos } = view();
  const r = hero.r + CFG.ITEM_PICK;
  g.items = [{ id: 1, kind: "boots", x: 200 + r - 1, y: 200, t: 0, life: 99 }, { id: 2, kind: "banana", x: 200, y: 200 + r - 1, t: 0, life: 99 }, { id: 3, kind: "shield", x: 200 - r - 1, y: 200, t: 0, life: 99 }, { id: 4, kind: "football", x: 200, y: 200, t: 0, life: 99 }];
  applyPickups(g, hero, pos, 1000);
  assert.deepEqual(g.items.map(i => i.kind), ["banana", "shield", "football"], "the boots are his; just out of reach, a banana and a world item stay");
  assert.deepEqual(sfx(g).map(e => e.name), ["boots"]);
  assert.ok(g.fx.some(e => e.type === "pop" && e.key === "items" && e.args[0] === "boots"));
  assert.ok(!g.fx.some(e => e.type === "game"), "no economy event from the prediction");
  const coins = view();
  coins.g.rain = { t: 1, over: false, count: 2, seq: 2, radius: {}, got: {}, coins: [{ id: 5, x: 200, y: 200, land: 2, slot: "", by: "" }, { id: 6, x: 205, y: 200, land: 0.5, slot: "", by: "" }] };
  applyPickups(coins.g, coins.hero, coins.pos, 1000);
  assert.deepEqual(coins.g.rain.coins.map(c => c.id), [5], "the landed coin is picked, the one still in the air is not");
  assert.ok(sfx(coins.g).some(e => e.name === "coin" && e.pk === "coin#6"));
});

const hugGame = () => {
  const v = view();
  withGame(v.g, () => Object.assign(v.g.big, { x: 500, y: 200, dir: 0, stun: 0, hugCd: 0, slip: 0 }));
  Object.assign(v.hero, { x: 465, y: 200 }); v.pos = { x: 465, y: 200 };
  return v;
};

test("AC 6: the hero meets the drawn Dad from behind: his hug starts at once with the hug sound; the Room's hug sound is not played twice, its pop and hearts are", () => {
  const { g, hero, pos } = hugGame();
  const on = withGame(g, () => applyHug(g, hero, pos, 1000, 0.016));
  assert.equal(on, true);
  assert.equal(hero.hugAnim, CFG.HUG_ANIM, "his hug animation");
  assert.deepEqual(sfx(g).map(e => [e.name, e.slot, e.pk]), [["hug", "p1", "hug#0"]]);
  assert.equal(netStats.counts.hug, 1);
  assert.equal(g.big.stun, 0, "Dad's shock is the Room's: nothing of his changed here");
  assert.equal(g.stats.hugs, 0, "and no hug is counted here");
  g.fx.length = 0;
  assert.equal(withGame(g, () => applyHug(g, hero, pos, 1100, 0.1)), true, "meanwhile it goes on, once");
  assert.equal(g.fx.length, 0);
  const room = [{ type: "pop", key: "hug", args: [], x: 1, y: 1, color: "#ff6fa8", meaning: "hug" }, { type: "burst", kind: "heart", x: 1, y: 1, n: 12, color: "#ff4d8d" }, { type: "sfx", name: "hug", slot: "p1", pk: "hug#0" }];
  assert.deepEqual(filterEvents(room, "p1").map(e => e.type), ["pop", "burst"], "the Room's sound is the one already played");
  assert.equal(withGame(g, () => applyHug(g, hero, pos, 1200, 0.1)), false, "confirmed: the Room's own hug takes over");
  assert.equal(netStats.counts.hugUndone, 0);
});

test("AC 6: no hug of the Room within PICK_CONFIRM_MS: the animation stops and nothing else happens; from the front, in Dad's shock, or in his own cooldown there is no predicted hug", () => {
  const { g, hero, pos } = hugGame();
  withGame(g, () => applyHug(g, hero, pos, 1000, 0.016));
  assert.equal(withGame(g, () => applyHug(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS - 10, 0.4)), true);
  assert.equal(withGame(g, () => applyHug(g, hero, pos, 1000 + CFG.ONLINE.PICK_CONFIRM_MS + 10, 0.02)), false);
  assert.equal(hero.hugAnim, 0, "stopped");
  assert.equal(netStats.counts.hugUndone, 1);
  assert.equal(g.stats.hugs, 0);
  // the cooldown was given back: he may try again
  assert.equal(predicted.hugCd, 0);
  const front = hugGame();
  withGame(front.g, () => { front.g.big.dir = Math.PI; });
  assert.equal(withGame(front.g, () => applyHug(front.g, front.hero, front.pos, 1000, 0.016)), false, "he is in front of Dad: no hug");
  const shock = hugGame();
  withGame(shock.g, () => { shock.g.big.stun = 1; });
  assert.equal(withGame(shock.g, () => applyHug(shock.g, shock.hero, shock.pos, 1000, 0.016)), false, "Dad is in his shock");
  const cd = hugGame();
  predicted.hugCd = 1;
  assert.equal(withGame(cd.g, () => applyHug(cd.g, cd.hero, cd.pos, 1000, 0.016)), false, "his own cooldown (as the client knows it)");
});
