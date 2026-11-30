// SPEC-062 AC 5 / 6 (client, no browser): a kid's own pickups and hug show at once — hidden and played from the prediction, the Room's later effects of the same pickup dropped, the thing put back
// without a sound when the Room does not confirm it in time (and its newest snapshot still shows it); a late word hides it again; the economy is never touched here.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, createGame, pickupEffects, withGame } from "../../src/core/index.js";
import { applyHug, applyPickups, confirmMs, filterEvents, latestKeys, predicted, resetPredicted } from "../../src/client/online/predicted.js";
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
const WIN = confirmMs(150);
const shows = (...keys) => ({ win: WIN, latest: new Set(keys) });   // the newest snapshot of the Room shows these things on the ground

test("AC 5: a star the hero touches is hidden at once and plays this kid's pop, burst and sound — exactly the core's effects; the Room's effects of the same star are dropped (the coins event still passes)", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(12)];
  applyPickups(g, hero, pos, 1000, shows("star#12"));
  assert.equal(g.bonusStars.length, 0, "hidden at once");
  assert.deepEqual(g.fx.map(e => [e.type, e.pk]), [["pop", "star#12"], ["burst", "star#12"], ["sfx", "star#12"]]);
  assert.deepEqual(g.fx.map(e => { const { type, ...d } = e; return [type, d]; }), pickupEffects("star", star(12), hero), "the same effects as the core makes (one definition)");
  assert.equal(netStats.counts.pick, 1);
  g.fx.length = 0;
  g.bonusStars = [star(12)];                                  // the picture still shows it (drawn from the past)
  applyPickups(g, hero, pos, 1100, shows("star#12"));
  assert.equal(g.bonusStars.length, 0, "still hidden");
  assert.equal(g.fx.length, 0, "and nothing plays a second time");
  const played = filterEvents(roomEvents("star#12"), "p1", 1200);
  assert.deepEqual(played.map(e => e.type), ["game"], "the Room's pop, burst and sound for this kid are not played again; the economy event is");
  assert.equal(predicted.picks.get("star#12").confirmed, true);
  g.bonusStars = [star(12)];
  applyPickups(g, hero, pos, 1000 + WIN + 200, shows("star#12"));
  assert.equal(g.bonusStars.length, 0, "confirmed: stays hidden however long the picture shows it");
  assert.equal(netStats.counts.pickUndone, 0);
  g.bonusStars = [];
  applyPickups(g, hero, pos, 2000, shows()); applyPickups(g, hero, pos, 2000 + WIN * 2 + 50, shows());
  assert.equal(predicted.picks.size, 0, "gone from the picture: the entry ends a moment later");
});

test("AC 5: the confirm window is at least PICK_CONFIRM_MS and grows with the ping, two snapshot gaps and a margin", () => {
  assert.equal(confirmMs(null), CFG.ONLINE.PICK_CONFIRM_MS);
  assert.equal(confirmMs(100), CFG.ONLINE.PICK_CONFIRM_MS, "a short ping: the floor");
  assert.equal(confirmMs(600), 600 + 2 * 1000 / CFG.ONLINE.SNAP_HZ + CFG.ONLINE.CONFIRM_MARGIN_MS, "a long one: ping + two snapshot gaps + the margin");
});

test("AC 5: no word of the Room after the window AND the newest snapshot still shows the star: it is back, with no sound, counted — and not taken again while he stands on it; a star that is gone from the snapshot was taken by somebody: no undo", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000, shows("star#3"));
  g.fx.length = 0;
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + WIN - 10, shows("star#3"));
  assert.equal(g.bonusStars.length, 0, "inside the wait: hidden");
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + WIN + 10, shows("star#3"));
  assert.equal(g.bonusStars.length, 1, "after the wait, the Room's newest snapshot still has it: it is there again");
  assert.equal(g.fx.length, 0, "without a sound");
  assert.equal(netStats.counts.pickUndone, 1);
  g.bonusStars = [star(3)];
  applyPickups(g, hero, pos, 1000 + WIN + 60, shows("star#3"));
  assert.equal(g.bonusStars.length, 1);
  assert.equal(g.fx.length, 0, "not predicted again");
  assert.equal(netStats.counts.pick, 1);
  // gone from the newest snapshot: somebody took it (or it ran out): nothing is put back
  const b = view();
  b.g.bonusStars = [star(4)];
  applyPickups(b.g, b.hero, b.pos, 1000, shows("star#4"));
  b.g.bonusStars = [star(4)];
  applyPickups(b.g, b.hero, b.pos, 1000 + WIN + 10, shows());
  assert.equal(b.g.bonusStars.length, 0, "the Room's snapshot no longer has it: stays hidden");
  assert.equal(netStats.counts.pickUndone, 0);
});

test("AC 5: a word that comes late (after the star was put back) hides it again and plays nothing; the undone count takes it back", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(5)];
  applyPickups(g, hero, pos, 1000, shows("star#5"));
  g.fx.length = 0;
  g.bonusStars = [star(5)];
  applyPickups(g, hero, pos, 1000 + WIN + 10, shows("star#5"));
  assert.equal(g.bonusStars.length, 1, "put back");
  assert.equal(netStats.counts.pickUndone, 1);
  const played = filterEvents(roomEvents("star#5"), "p1", 1000 + WIN + 40);
  assert.deepEqual(played.map(e => e.type), ["game"], "the late word: no second sound, no second pop");
  g.bonusStars = [star(5)];
  applyPickups(g, hero, pos, 1000 + WIN + 60, shows("star#5"));
  assert.equal(g.bonusStars.length, 0, "it was his: hidden again");
  assert.equal(g.fx.length, 0);
  assert.equal(netStats.counts.pickUndone, 0, "not an undo after all");
});

test("AC 5: another kid got it first (the Room's sound is his): the star goes back at once and his effects play as always", () => {
  const { g, hero, pos } = view();
  g.bonusStars = [star(8)];
  applyPickups(g, hero, pos, 1000, shows("star#8"));
  g.fx.length = 0;
  const theirs = roomEvents("star#8").map(e => (e.type === "sfx" ? { ...e, slot: "p2" } : e));
  const played = filterEvents(theirs, "p1", 1050);
  assert.deepEqual(played.map(e => e.type), ["pop", "burst", "sfx", "game"], "the other kid's pickup is played (the sound at the other kids' volume: the client's slot rule)");
  g.bonusStars = [star(8)];
  applyPickups(g, hero, pos, 1050, shows("star#8"));
  assert.equal(g.bonusStars.length, 1, "back on the screen: it was not his");
  assert.equal(netStats.counts.pickUndone, 1);
});

test("AC 5: items (boots, cloak, shield) are predicted by the core's own radius; a banana and the world's items are not; a rain coin only once it has landed; the economy is untouched; latestKeys reads the snapshot", () => {
  const { g, hero, pos } = view();
  const r = hero.r + CFG.ITEM_PICK;
  g.items = [{ id: 1, kind: "boots", x: 200 + r - 1, y: 200, t: 0, life: 99 }, { id: 2, kind: "banana", x: 200, y: 200 + r - 1, t: 0, life: 99 }, { id: 3, kind: "shield", x: 200 - r - 1, y: 200, t: 0, life: 99 }, { id: 4, kind: "football", x: 200, y: 200, t: 0, life: 99 }];
  applyPickups(g, hero, pos, 1000, shows("item#1"));
  assert.deepEqual(g.items.map(i => i.kind), ["banana", "shield", "football"], "the boots are his; just out of reach, a banana and a world item stay");
  assert.deepEqual(sfx(g).map(e => e.name), ["boots"]);
  assert.ok(g.fx.some(e => e.type === "pop" && e.key === "items" && e.args[0] === "boots"));
  assert.ok(!g.fx.some(e => e.type === "game"), "no economy event from the prediction");
  const coins = view();
  coins.g.rain = { t: 1, over: false, count: 2, seq: 2, radius: {}, got: {}, coins: [{ id: 5, x: 200, y: 200, land: 2, slot: "", by: "" }, { id: 6, x: 205, y: 200, land: 0.5, slot: "", by: "" }] };
  applyPickups(coins.g, coins.hero, coins.pos, 1000, shows());
  assert.deepEqual(coins.g.rain.coins.map(c => c.id), [5], "the landed coin is picked, the one still in the air is not");
  assert.ok(sfx(coins.g).some(e => e.name === "coin" && e.pk === "coin#6"));
  const keys = latestKeys({ stars: [{ id: 1 }], items: [{ id: 2 }], rain: { c: [[3, 0, 0, 0]] } });
  assert.deepEqual([...keys].sort(), ["coin#3", "item#2", "star#1"]);
  assert.equal(latestKeys(null).size, 0);
});

const hugGame = () => {
  const v = view();
  withGame(v.g, () => Object.assign(v.g.big, { x: 500, y: 200, dir: 0, stun: 0, hugCd: 0, slip: 0 }));
  Object.assign(v.hero, { x: 465, y: 200 }); v.pos = { x: 465, y: 200 };
  return v;
};
const hug = (v, now, dt = 0.016, win = WIN) => withGame(v.g, () => applyHug(v.g, v.hero, v.pos, now, dt, win));

test("AC 6: the hero meets the drawn Dad from behind: his hug starts at once with the hug sound; the Room's hug sound is not played twice, its pop and hearts are; his cooldown follows the Room's hug", () => {
  const v = hugGame(), { g, hero } = v;
  assert.equal(hug(v, 1000), true);
  assert.equal(hero.hugAnim, CFG.HUG_ANIM, "his hug animation");
  assert.deepEqual(sfx(g).map(e => [e.name, e.slot, e.pk]), [["hug", "p1", "hug#0"]]);
  assert.equal(netStats.counts.hug, 1);
  assert.equal(g.big.stun, 0, "Dad's shock is the Room's: nothing of his changed here");
  assert.equal(g.stats.hugs, 0, "and no hug is counted here");
  assert.ok(Math.abs(predicted.hugCd - (CFG.HUG_CD + CFG.HUG_ANIM)) < 1e-9, "the cooldown of the core's hug");
  g.fx.length = 0;
  assert.equal(hug(v, 1100, 0.1), true, "meanwhile it goes on, once");
  assert.equal(g.fx.length, 0);
  const room = [{ type: "pop", key: "hug", args: [], x: 1, y: 1, color: "#ff6fa8", meaning: "hug" }, { type: "burst", kind: "heart", x: 1, y: 1, n: 12, color: "#ff4d8d" }, { type: "sfx", name: "hug", slot: "p1", pk: "hug#0" }];
  assert.deepEqual(filterEvents(room, "p1", 1150).map(e => e.type), ["pop", "burst"], "the Room's sound is the one already played");
  assert.equal(hug(v, 1200, 0.1), false, "confirmed: the Room's own hug takes over");
  assert.equal(netStats.counts.hugUndone, 0);
  // a hug of the Room that the client did not begin (he was not touching Dad on his screen): the sound plays, and his cooldown runs from it
  resetPredicted();
  assert.deepEqual(filterEvents(room, "p1", 3000).map(e => e.type), ["pop", "burst", "sfx"]);
  assert.ok(predicted.hugCd >= CFG.HUG_CD + CFG.HUG_ANIM - 1e-9, "the cooldown comes from the Room's hug");
});

test("AC 6: a glove with charges: the predicted hug sounds mega; the Room's sound of another name is played (not dropped)", () => {
  const v = hugGame(), { g, hero } = v;
  hero.glove = "mittens"; hero.gloveCharges = 2;
  assert.equal(hug(v, 1000), true);
  assert.deepEqual(sfx(g).map(e => e.name), ["hug_mega"], "the glove's sound at once");
  const v2 = hugGame();
  assert.equal(hug(v2, 1000), true);                              // the client did not know of the glove: a plain hug
  const room = [{ type: "sfx", name: "hug_mega", slot: "p1", pk: "hug#0" }];
  assert.deepEqual(filterEvents(room, "p1", 1100).map(e => e.name), ["hug_mega"], "the names differ: the Room's sound plays");
});

test("AC 6: no hug of the Room within the window: the animation stops, nothing else happens, the hug is not tried again until he is off Dad; a late word is not a second sound", () => {
  const v = hugGame(), { g, hero } = v;
  hug(v, 1000);
  assert.equal(hug(v, 1000 + WIN - 10, 0.4), true);
  assert.equal(hug(v, 1000 + WIN + 10, 0.02), false);
  assert.equal(hero.hugAnim, 0, "stopped");
  assert.equal(netStats.counts.hugUndone, 1);
  assert.equal(g.stats.hugs, 0);
  assert.equal(predicted.hugCd, 0, "the cooldown was given back");
  g.fx.length = 0;
  assert.equal(hug(v, 1000 + WIN + 40, 0.02), false, "still leaning on Dad's back: not tried again");
  assert.equal(netStats.counts.hug, 1);
  assert.equal(g.fx.length, 0);
  v.pos = { x: 300, y: 200 }; Object.assign(hero, { x: 300 });   // he steps away: contact breaks
  assert.equal(hug(v, 1000 + WIN + 80, 0.02), false);
  assert.equal(predicted.blocked, false, "free again");
  v.pos = { x: 465, y: 200 };
  assert.equal(hug(v, 1000 + WIN + 120, 0.02), true, "and a new contact is a new hug");
  // the Room's word for the first one comes late: its sound was played already
  resetPredicted();
  const w = hugGame();
  hug(w, 1000); hug(w, 1000 + WIN + 10, 0.02);
  assert.equal(netStats.counts.hugUndone, 1);
  const room = [{ type: "pop", key: "hug", args: [], x: 1, y: 1, color: "#ff6fa8", meaning: "hug" }, { type: "sfx", name: "hug", slot: "p1", pk: "hug#0" }];
  assert.deepEqual(filterEvents(room, "p1", 1000 + WIN + 100).map(e => e.type), ["pop"], "the sound is not played twice");
  assert.equal(netStats.counts.hugUndone, 0, "and it was a hug after all");
});

test("AC 6: from the front, in Dad's shock, in his hug cooldown (it comes in the snapshot) or in the kid's own cooldown there is no predicted hug", () => {
  const front = hugGame();
  withGame(front.g, () => { front.g.big.dir = Math.PI; });
  assert.equal(hug(front, 1000), false, "he is in front of Dad: no hug");
  const shock = hugGame();
  withGame(shock.g, () => { shock.g.big.stun = 1; });
  assert.equal(hug(shock, 1000), false, "Dad is in his shock");
  const cool = hugGame();
  withGame(cool.g, () => { cool.g.big.hugCd = 0.3; });
  assert.equal(hug(cool, 1000), false, "Dad's own cooldown after the shock (the snapshot's hc)");
  const cd = hugGame();
  predicted.hugCd = 1;
  assert.equal(hug(cd, 1000), false, "his own cooldown (as the client knows it)");
});

test("AC 6: the late-word memory of an undone hug lasts LATE_WORD_MUL × the window and ends when he is off Dad: a NEW hug of the Room's after that plays its sound", () => {
  const v = hugGame();
  hug(v, 1000); hug(v, 1000 + WIN + 10, 0.02);                    // undone
  assert.ok(predicted.undoneHug, "remembered");
  v.pos = { x: 300, y: 200 }; Object.assign(v.hero, { x: 300 });   // he steps off Dad: contact breaks
  hug(v, 1000 + WIN + 50, 0.02);
  assert.equal(predicted.undoneHug, null, "forgotten with the block");
  const room = [{ type: "sfx", name: "hug", slot: "p1", pk: "hug#0" }];
  assert.deepEqual(filterEvents(room, "p1", 1000 + WIN + 100, WIN).map(e => e.name), ["hug"], "a new hug of the Room's: its sound plays");
  // still on Dad (blocked) inside the window: the late word of the first hug is not played again; outside LATE_WORD_MUL × window it is a new hug
  const w = hugGame();
  hug(w, 1000); hug(w, 1000 + WIN + 10, 0.02);
  assert.equal(filterEvents(room, "p1", 1000 + WIN * CFG.ONLINE.LATE_WORD_MUL + 500, WIN).length, 1, "too late to be the same hug: played");
});
