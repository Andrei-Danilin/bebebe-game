// SPEC-013 AC 3 (the pure part, no server): the Room's game — made from a lobby, driven by inputs, read back as compact snapshots.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, REWARD } from "../../src/core/config.js";
import { checkContacts, computeReward, decodeHud, decodeResult, levelResult, moveSolidAt, progressOfMap, splitOnlineReward, updateDowned, withGame, gameOver, slotName } from "../../src/core/index.js";
import { DadTrail, InputQueue, applyControls, calmWorld, drainEvents, dropStar, feedInput, forceLoss, forceWin, humanGone, humanJoined, makeGame, pinPlay, resultsOf, rewindMs, seqCeiling, snapshotOf, snapshotText, stepGame } from "../../online/src/sim.js";
import { Attachments } from "../../online/src/limits.js";

const human = (i, extra = {}) => ({ name: { adj: i, animal: 15 - i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, gear: { glove: "mittens", gloveCharges: 3, kisses: 2, kits: 1, upgrades: { fastFeet: 1 } },
  entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null, ...extra });
const forceWinLevel = g => { const { perSlot, ...l } = withGame(g, () => levelResult(true)); return l; };
const lobby = (slots, extra = {}) => ({ world: "park", n: 1, slots: Array.from({ length: 5 }, (_, i) => slots[i] ?? null), ...extra });

test("the game of a lobby: a player in every held slot, a bot in the rest (a dropped kid's slot too), the humans' gear in one stock", () => {
  const g = makeGame(lobby([human(0), null, human(2), human(3, { awayUntil: Date.now() + 5000 })]), { seed: 3 });
  assert.deepEqual(g.littles.map(l => [l.slot, l.kind]), [["p1", "player"], ["p2", "bot"], ["p3", "player"], ["p4", "bot"], ["p5", "bot"]]);
  assert.deepEqual(Object.keys(g.inputs), ["p1", "p3"]);
  assert.equal(g.net, "online-a");
  assert.deepEqual([g.littles[0].kisses, g.littles[0].kits, g.littles[0].gloveCharges, g.littles[2].kisses], [2, 1, 3, 2], "each kid has his own gear");
  assert.deepEqual([g.stock.kisses, g.stock.kits], [0, 0], "no shared stock online");
  assert.deepEqual(g.littles[0].look, { hair: 0, hat: 1, jacket: 1, pants: 1 });
  assert.equal(g.littles[3].look.hair, 3, "the dropped kid's bot keeps his look");
  assert.deepEqual([g.world, g.level], ["park", 1]);
  assert.equal(g.littles[0].glove, "mittens");
  assert.deepEqual(g.littles[0].upg, { fastFeet: 1 });
  assert.equal(slotName(4), "p5");
});

test("the same lobby and seed play the same game", () => {
  const run = () => { const g = makeGame(lobby([human(0), human(1)]), { seed: 9 }); for (let i = 0; i < 300; i++) stepGame(g); return JSON.stringify(snapshotOf(g, 300, [])); };
  assert.equal(run(), run());
});

test("input: applyControls puts a step's controls into the slot; 💋 and 🩹 stay set until a step consumes them; a bot's slot takes nothing", () => {
  const g = makeGame(lobby([human(0)]), { seed: 4 });
  Object.assign(g.big, { x: 900, y: 600, state: "look", timer: 9999, lookSign: 0, noPush: 999 });
  const c = (mx, my, kiss = false, kit = false, tiptoe = false) => ({ mx, my, kiss, kit, tiptoe });
  assert.equal(applyControls(g, 1, c(1, 0)), false, "slot 2 is a bot");
  assert.equal(applyControls(g, 0, c(0.6, 0.8, true, false, true)), true);
  assert.deepEqual(g.inputs.p1, { mx: 0.6, my: 0.8, kiss: true, kit: false, act: false, tiptoe: true });
  applyControls(g, 0, c(0, 0));
  assert.equal(g.inputs.p1.kiss, true, "a later step without the press does not erase it");
  Object.assign(g.littles[0], { x: 300, y: 300, dir: 0 });   // out of the house (no kisses from home)
  const x0 = g.littles[0].x;
  applyControls(g, 0, c(1, 0));
  stepGame(g);
  assert.equal(g.inputs.p1.kiss, false, "the step consumed the press");
  assert.equal(g.kisses.length, 1, "and the kiss flew");
  assert.ok(g.littles[0].x !== x0);
});

test("InputQueue: a message covers the steps up to its seq; one step each in order; stale ones dropped; a long queue sheds its oldest; a quiet kid stops", () => {
  const m = (seq, mx = 1, kiss = false) => ({ seq, mx, my: 0, kiss, kit: false, tiptoe: false });
  const q = new InputQueue();
  assert.equal(q.push(m(2, 1, true)), true, "two steps (1..2)");
  assert.equal(q.push(m(2)), false, "stale");
  assert.equal(q.push(m(1)), false, "older");
  assert.equal(q.push(m(3, -1)), true, "one step");
  const got = [q.next(), q.next(), q.next()];
  assert.deepEqual(got.map(x => [x.mx, x.kiss]), [[1, true], [1, false], [-1, false]], "the press is on the first step of its entry only");
  assert.equal(q.consumed, 3, "consumed = the ackSeq");
  for (let i = 0; i < 6; i++) assert.deepEqual(q.next(), { mx: 0, my: 0, tiptoe: false, kiss: false, kit: false }, "an empty queue: the kid stands (a stick held past the client's steps is movement it cannot replay)");
  assert.equal(q.consumed, 3, "the steps with nothing to play are not acknowledged");
  // a burst of up to half a second is kept whole (a slow client sends its steps together); beyond INPUT_MAX_QUEUE the oldest are dropped and count as consumed
  const kept = new InputQueue();
  for (let s = 1; s <= 24; s++) kept.push(m(s));
  assert.equal(kept.consumed, 0, "24 steps waiting: nothing is shed");
  const b = new InputQueue();
  for (let s = 1; s <= 60; s++) b.push(m(s));
  assert.ok(b.consumed >= 30, "the oldest were shed: " + b.consumed);
  const first = b.next();
  assert.equal(first.mx, 1);
  assert.equal(b.consumed + b.q.reduce((x, e) => x + e.n, 0) + b.rem, 60, "consumed + still waiting = all 60 steps");
  // a long silence: only INPUT_MAX_STEPS are played, the rest counts as passed
  const s = new InputQueue();
  s.push(m(100));
  assert.equal(s.consumed, 92);
  assert.equal(s.last, 100);
});

test("SPEC-122 AC 8: a 💋 or 🩹 press in an entry shed from a full queue fires with the next kept one", () => {
  const q = new InputQueue(4), m = (seq, patch) => ({ seq, mx: 0, my: 0, kiss: false, kit: false, tiptoe: false, ...patch });
  q.push(m(2, { kiss: true })); q.push(m(4, { kit: true })); q.push(m(6)); q.push(m(8));
  assert.equal(q.consumed, 4, "the two oldest were shed");
  assert.deepEqual([q.next(), q.next()].map(c => [c.kiss, c.kit]), [[true, true], [false, false]], "once");
});

test("a kid dropping or joining mid-level switches his slot between player and bot", () => {
  const g = makeGame(lobby([human(0), human(1)]), { seed: 5 });
  assert.equal(humanGone(g, 1), true);
  assert.deepEqual([g.littles[1].kind, Object.keys(g.inputs)], ["bot", ["p1"]]);
  assert.equal(humanJoined(g, 3, human(3)), true);
  assert.deepEqual([g.littles[3].kind, g.littles[3].name, g.littles[3].upg], ["player", "3.12", { fastFeet: 1 }]);
  assert.deepEqual(Object.keys(g.inputs).sort(), ["p1", "p4"]);
  humanJoined(g, 3, human(3, { look: { hair: 7, hat: 0, jacket: 0, pants: 0 } }));
  assert.equal(g.littles[3].look.hair, 7, "a new look reaches the game");
  for (let i = 0; i < 120; i++) stepGame(g);
});

test("a whole level with five kids: snapshots stay compact, events are keys, the level ends with a result per kid", () => {
  const g = makeGame(lobby([0, 1, 2, 3, 4].map(i => human(i))), { seed: 7, auto: true });
  let max = 0, maxEv = 0, n = 0, steps = 0;
  const kinds = new Set();
  for (; !gameOver(g) && steps < 60 * 300; steps++) {
    stepGame(g);
    if (steps % 3 === 0) {
      const d = drainEvents(g), snap = snapshotOf(g, steps, d.events, d.lost);
      const text = JSON.stringify(snap);
      max = Math.max(max, text.length); maxEv = Math.max(maxEv, d.events.length); n++;
      for (const e of d.events) kinds.add(e.type);
      assert.deepEqual(Object.keys(snap).slice(0, 2), ["type", "tick"]);
    }
  }
  assert.ok(gameOver(g), "the autopilot wins Park 1");
  assert.ok(max < 2048, `the biggest snapshot is ${max} bytes`);
  assert.ok(maxEv <= 24 + 8, "cosmetic capped at 24, a few economy events on top");
  assert.ok(n > 50);
  for (const k of kinds) assert.ok(["sfx", "pop", "burst", "wave", "shake", "mood", "hint", "game"].includes(k), k);
  const snap = snapshotOf(g, 1, []);
  assert.deepEqual(Object.keys(snap).sort(), ["big", "events", "hud", "items", "kisses", "littles", "shots", "stars", "tick", "trick", "type"]);
  assert.equal(snap.trick.n, "puddles", "the Park's trick state travels");
  assert.equal(snap.littles.length, 5);
  assert.equal(snap.hud.ph, "won");
  const r = resultsOf(g, { slots: Array(5).fill(null) }).results[2];
  assert.deepEqual([r.type, r.slot, r.win, r.world, r.n], ["result", 2, true, "park", 1]);
  assert.ok(r.time > 0 && r.mine && "hugs" in r.mine && !("perSlot" in r));
});

test("events: the effect queue becomes pop keys and sounds, capped per snapshot; the log's own events do not travel", () => {
  const g = makeGame(lobby([human(0)]), { seed: 6 });
  g.fx.length = 0;
  for (let i = 0; i < 30; i++) g.fx.push({ type: "sfx", name: "pickup", slot: "p1" });
  g.fx.push({ type: "pop", key: "whee", args: [], x: 10.123, y: 20.987, color: "#fff" });
  g.fx.push({ type: "game", e: { t: 3, type: "spent", slot: "p1", kind: "kiss" } });
  g.fx.push({ type: "game", e: { t: 3, type: "result", win: true } });
  g.fx.push({ type: "weird" });
  const d = drainEvents(g);
  assert.equal(d.events.length, 24);
  assert.deepEqual(d.econ, [{ slot: 0, e: { type: "spent", slot: "p1", kind: "kiss" } }], "the economy event is never capped, and is not a snapshot event (SPEC-113)");
  assert.equal(d.lost, 7, "31 cosmetic events, 24 sent, the rest is counted");
  assert.deepEqual(g.fx, [], "the queue is drained");
  g.fx.push({ type: "pop", key: "whee", args: [], x: 10.123, y: 20.987, color: "#fff" }, { type: "game", e: { t: 3, type: "spent", slot: "p1", kind: "kiss" } }, { type: "game", e: { t: 3, type: "result" } });
  const d2 = drainEvents(g);
  assert.deepEqual(d2.events, [{ type: "pop", key: "whee", args: [], x: 10.1, y: 21, color: "#fff" }]);
  assert.deepEqual(d2.econ, [{ slot: 0, e: { type: "spent", slot: "p1", kind: "kiss" } }]);
  assert.equal(CFG.ONLINE.SLOW_STEP_MS, 8);
});

test("rewards per slot (AC 12, SPEC-046): the owner gets the level's coins with the friends' bonus minus their share and his hugs; a friend his share and his hugs — no stars, no unlocks", () => {
  const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });
  const lob = { ...lobby([human(0), human(1), human(2)]), n: 3, owner: 0, map: { park: world(3, 0b11, "31") } };
  lob.play = pinPlay(lob);   // pinned at Start
  const g = makeGame(lob, { seed: 11 });
  forceWin(g, { hugs: [2, 3, 0], stars: [1, 2, 0] });
  const { results, owner } = resultsOf(g, lob, { id: 7 });
  const [o, a, b, bot] = results, H = REWARD.PER_HUG;   // (SPEC-109: kid a has the most hugs: the badge is his, +REWARD.BADGE)
  assert.deepEqual([o.owner, a.owner, b.owner], [true, false, false]);
  assert.deepEqual([o.id, a.id, o.host, o.friends], [7, 7, 0, 2]);
  assert.equal(o.mine.hugs, 2);
  assert.equal(a.mine.hugs, 3);
  // the owner: computeReward on his own map — level 3 of the Park is new (levels 1 and 2 are won): the level's coins are the first-win line and the new stars
  const r = o.reward, parts = computeReward(progressOfMap(lob.map), { ...forceWinLevel(g), stats: { ...forceWinLevel(g).stats, playerHugs: 2, starCoins: CFG.STAR_COINS } }).reward.parts;
  const levelCoins = parts.filter(p => ["firstWin", "newStars", "rests"].includes(p.reason)).reduce((s, p) => s + p.amount, 0);
  const split = splitOnlineReward({ levelCoins, friends: 2, share: 50 });
  assert.equal(r.win, true);
  assert.equal(r.first, true);
  assert.deepEqual(o.coins, { level: levelCoins, bonus: split.bonusCoins, toFriends: split.each * 2, hugs: 2 * H, total: split.owner + 2 * H });
  assert.deepEqual(o.lines, [{ reason: "onlineLevel", amount: split.owner }, { reason: "hugs", amount: 2 * H }], "no negative line, no zero line");
  assert.equal(r.coins, o.coins.total);
  assert.deepEqual(o.gain, { name: "park", n: 3, stars: o.gain.stars, unlocked: 4 }, "level 3 of the Park: its stars, and the next level opens");
  assert.deepEqual(o.opened, { world: "park", n: 4, by: 0 });
  assert.equal(r.starCoins, CFG.STAR_COINS, "the star coins he picked up (already in his save)");
  assert.equal(owner.slot, 0);
  // the friends: their share and their own hugs, nothing else (the star coins were paid when picked up)
  assert.equal(a.gain, null);
  assert.deepEqual(a.coins, { share: split.each, hugs: 3 * H, badges: REWARD.BADGE, total: split.each + 3 * H + REWARD.BADGE });
  assert.deepEqual(a.lines, [{ reason: "onlineShare", amount: split.each }, { reason: "hugs", amount: 3 * H }, { reason: "badges", amount: REWARD.BADGE }]);
  assert.equal(a.reward.coins, split.each + 3 * H + REWARD.BADGE);
  assert.equal(a.reward.starCoins, 2 * CFG.STAR_COINS);
  assert.deepEqual([a.reward.newStars, a.reward.newBest, a.reward.worldOpened, a.reward.bonusUnlocked, a.reward.first], [0, false, null, false, false]);
  assert.deepEqual(b.lines, [{ reason: "onlineShare", amount: split.each }], "no hugs: the share only");
  assert.equal(b.gain, null);
  assert.deepEqual(a.opened, o.opened, "a friend sees what the host's win opened");
  assert.equal(bot.mine.hugs, 0);
  // the team's stars show on everybody's screen (they are only saved for the owner)
  assert.equal(a.reward.stars, o.reward.stars);
  const lost = resultsOf(makeGame(lob, { seed: 12 }), lob).results[0];
  assert.deepEqual([lost.win, lost.owner, lost.gain, lost.opened, lost.lines, lost.coins.total], [false, false, null, null, [], 0], "SPEC-110: a level not won pays as leaving early (nothing here: no hugs), opens nothing");
});

test("SPEC-109 AC 11: the coins a kid earns pop over his head in the snapshot's events — every client sees a friend's \"+2\", and the coin sound names his slot", () => {
  const g = makeGame(lobby([human(0), human(1)]), { seed: 6 });
  const [l0, l1] = g.littles;
  Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, stun: 0, slip: 0, noPush: 0, pushCd: 0, hugCd: 0, hp: 5 });
  Object.assign(l0, { state: "rest", restTimer: 1e9, restSpot: { x: l0.x, y: l0.y } });
  Object.assign(l1, { state: "ok", x: 450, y: 320, kx: 0, ky: 0, invuln: 0, hugCd: 0 });
  g.fx.length = 0;
  withGame(g, checkContacts);
  const { events } = drainEvents(g), pop = events.find(e => e.type === "pop" && e.args?.[0] === "+" + REWARD.PER_HUG);
  assert.ok(pop && Math.abs(pop.x - 450) < 8 && pop.y < 320 - 40 && !("pk" in pop), "the pop is over the hugger's head, a plain cosmetic event");
  assert.ok(events.some(e => e.type === "sfx" && e.name === "coin" && e.slot === "p2"), "the coin sound of his slot");
});

test("SPEC-109 AC 10: every kid's result carries his own contest lines (hugs, rescues, last hug, medals), the same rows, and a bot's medal pays nobody", () => {
  const lob = lobby([human(0), human(1)]);
  lob.play = pinPlay(lob);
  const g = makeGame(lob, { seed: 11 });
  // kid 1: 5 hugs and the last one, 3 rescues; the bot of slot 3 also 3 rescues and 4 hugs; kid 0: 2 hugs
  forceWin(g, { hugs: [2, 5, 4, 0, 0], rescues: [0, 3, 3, 0, 0], last: 1 });
  const { results } = resultsOf(g, lob, { id: 3, now: Date.now() });
  const [k0, k1] = results, H = REWARD.PER_HUG;
  assert.deepEqual(k1.lines.filter(l => !l.reason.startsWith("online")), [{ reason: "hugs", amount: 6 * H }, { reason: "rescues", amount: 3 * REWARD.PER_RESCUE }, { reason: "lastHug", amount: REWARD.LAST_HUG }, { reason: "badges", amount: 2 * REWARD.BADGE }]);
  assert.deepEqual(k0.lines.map(l => l.reason).filter(r => !r.startsWith("online")), ["hugs"], "the kid with fewer hugs and no rescues: his hugs only");
  const want = { rows: [
    { slot: "p1", paid: true, hugs: 2, rescues: 0, coins: 2 * H, badges: [] },
    { slot: "p2", paid: true, hugs: 6, rescues: 3, coins: 6 * H + 3 * REWARD.PER_RESCUE + REWARD.LAST_HUG + 2 * REWARD.BADGE, badges: ["hugs", "rescues"] },
    { slot: "p3", paid: false, hugs: 4, rescues: 3, coins: 0, badges: ["rescues"] }] };
  assert.deepEqual([k0.reward.contest, k1.reward.contest], [want, want], "everybody gets the same rows; the bot is shown with a medal and no coins");
  assert.equal(k1.coins.total, (k1.coins.share ?? 0) + want.rows[1].coins, "his coins are his own actions and medals, nothing from the bot's medal");
  assert.deepEqual(decodeResult(k1).reward.contest, want, "the Room's result passes the decoder");
});

test("SPEC-046 AC 2 / 6: who counts as a friend, and the owner away or gone", () => {
  const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });
  const mk = (slots, extra = {}) => { const lob = { ...lobby(slots), n: 3, owner: 0, map: { park: world(3, 0b11, "31") }, ...extra }; lob.play = pinPlay(lob); return lob; };
  const play = lob => { const g = makeGame(lob, { seed: 11 }); forceWin(g, { hugs: [0, 0, 0, 0, 0], stars: [0, 0, 0, 0, 0] }); return g; };
  const base = mk([human(0), human(1), human(2), human(3), human(4)]);
  const full = game => resultsOf(game, base, { id: 1 }).results[0];
  const each = n => { const g = play(base); const lob = { ...base, slots: base.slots.map((s, i) => (i <= n ? s : null)) }; return resultsOf(g, lob, { id: 1 }).results[0]; };
  assert.deepEqual([0, 1, 2, 4].map(n => each(n).friends), [0, 1, 2, 4], "0, 1, 2 and 4 friends");
  assert.equal(full(play(base)).friends, 4);
  const lc = each(0).coins.level;
  assert.equal(each(0).coins.total, lc, "0 friends: exactly the level's coins");
  assert.deepEqual([each(1).coins.bonus, each(2).coins.bonus, each(4).coins.bonus], [Math.round(lc * 0.5), lc, lc], "the bonus stops at +100 %");
  // a friend away within REJOIN_TIME counts; one whose time has run out (the alarm is late), a bot and an empty slot do not
  const away = human(1, { awayUntil: Date.now() + 5000 }), gone = human(2, { awayUntil: Date.now() - 5000 });
  const lob2 = mk([human(0), away, gone]);
  assert.equal(resultsOf(play(lob2), lob2, { id: 1 }).results[0].friends, 1);
  // the owner away within REJOIN_TIME: his result is built (the Room holds it); gone for good (the slot is another kid's): no owner reward, no level coins for anybody
  const ownerAway = mk([human(0), human(1), human(2)]);
  ownerAway.slots[0].awayUntil = Date.now() + 5000;
  const ra = resultsOf(play(ownerAway), ownerAway, { id: 1 });
  assert.equal(ra.results[0].owner, true);
  assert.equal(ra.results[0].friends, 2, "the friends are the others");
  assert.equal(ra.results[1].owner, false);
  const gone2 = mk([human(0), human(1), human(2)]);
  gone2.slots[0] = human(0, { tokenHash: "stranger" });   // his slot is another kid's now
  const rg = resultsOf(play(gone2), gone2, { id: 1 });
  assert.equal(rg.owner, null);
  assert.deepEqual([rg.results[1].owner, rg.results[1].gain, rg.results[1].coins.share, rg.results[0].gain], [false, null, 0, null]);
});

test("every world's trick fits the snapshot budget with five kids over a whole level", () => {
  for (const [world, n] of [["park", 1], ["field", 1], ["city", 1], ["school", 1], ["beach", 1], ["winter", 1], ["winter", 8], ["city", 8]]) {
    const g = makeGame({ ...lobby([0, 1, 2, 3, 4].map(i => human(i))), world, n }, { seed: 21, auto: true });
    let max = 0, name = null, steps = 0;
    for (; !gameOver(g) && steps < 60 * 80; steps++) {
      stepGame(g);
      if (steps % 3 === 0) { const d = drainEvents(g), snap = snapshotOf(g, steps, d.events, d.lost); max = Math.max(max, JSON.stringify(snap).length); name = snap.trick?.n ?? name; }
    }
    assert.ok(max < CFG.ONLINE.MAX_MSG, `${world} ${n} (${name}): the biggest snapshot is ${max} bytes`);
    assert.ok(name, `${world} has a trick`);
  }
});

test("the test hook _calm: no items, the other kids at rest, Dad stunned for good — nothing but the kid's own input moves him over 20 s", () => {
  const g = makeGame(lobby([human(0)]), { seed: 5 });
  calmWorld(g, 0);
  const start = [g.littles[0].x, g.littles[0].y];
  for (let i = 0; i < 20 * 60; i++) { stepGame(g); if (g.items.length) assert.fail("an item appeared"); }
  assert.deepEqual([g.littles[0].x, g.littles[0].y], start, "nobody moved him, and with no input he stands");
  assert.ok(g.littles.slice(1).every(l => l.state === "rest" && !l.moving), "the others rest");
  assert.ok(g.big.stun > 1e5 && !g.big.moving, "Dad is stunned");
});

test("review fix M4: a flood of cosmetic events never drops an economy event (coins, spent) — those are a kid's save", () => {
  const g = makeGame(lobby([human(0)]), { seed: 8 });
  g.fx.length = 0;
  for (let i = 0; i < 60; i++) g.fx.push({ type: "sfx", name: "pickup", slot: "p1" });
  for (let i = 0; i < 30; i++) g.fx.push({ type: "game", e: { t: 1, type: i % 2 ? "coins" : "spent", slot: "p1", reason: "star", amount: 1, kind: "kiss" } });
  const d = drainEvents(g);
  assert.equal(d.econ.length, 30, "all 30 economy events are kept");
  assert.equal(d.events.filter(e => e.type === "sfx").length, 24);
  assert.equal(d.lost, 36);
});

test("SPEC-062 AC 2: the input queue counts starved steps (no input to play) and reports its depth; nothing is starved before the kid's first input", () => {
  const q = new InputQueue();
  assert.equal(q.next(), null);
  assert.equal(q.takeStarved(), 0, "the level has only begun: not a starved step");
  q.push({ seq: 4, mx: 1, my: 0, kiss: false, kit: false, tiptoe: false });
  assert.equal(q.depth(), 4);
  q.next();
  assert.equal(q.depth(), 3, "one step played, three waiting");
  for (let i = 0; i < 3; i++) q.next();
  assert.equal(q.depth(), 0);
  assert.equal(q.takeStarved(), 0, "every step so far had an input");
  for (let i = 0; i < 5; i++) assert.deepEqual(q.next(), { mx: 0, my: 0, tiptoe: false, kiss: false, kit: false });
  assert.equal(q.takeStarved(), 5, "five steps with nothing to play: he stood still on the Room");
  assert.equal(q.takeStarved(), 0, "taken: counted from zero again");
  assert.equal(q.starvedTotal, 5, "the level's total stays");
});

test("SPEC-062 AC 6: Dad's history gives his place N ms ago (at least one step back, never beyond what is kept); the kid's view delay is the round trip + INTERP_MS + his queue, capped", () => {
  const trail = new DadTrail();
  assert.equal(trail.at(100), null, "nothing recorded yet");
  for (let i = 1; i <= 60; i++) trail.push({ x: i, y: 0, dir: 0 });          // 60 steps: x = step number
  const step = CFG.STEP * 1000;
  assert.equal(trail.at(0).x, 60, "at least one step back is the newest recorded place (the present Dad is the one being judged)");
  assert.equal(trail.at(100).x, 60 - Math.round(100 / step) + 1);
  assert.equal(trail.list.length, Math.ceil(CFG.ONLINE.REWIND_KEEP_MS / step) + 1, "only REWIND_KEEP_MS ms are kept");
  assert.equal(trail.at(5000).x, trail.list[0].x, "asked for more than is kept: the oldest");
  const o = CFG.ONLINE;
  assert.equal(rewindMs(0), o.INTERP_MS, "no estimate yet: the interpolation");
  assert.equal(rewindMs(150), 150 * o.REWIND_RTT_SHARE + o.INTERP_MS);
  assert.equal(rewindMs(150, 3), Math.min(o.REWIND_CAP_MS, 150 * o.REWIND_RTT_SHARE + o.INTERP_MS + 3 * step), "his waiting steps count");
  assert.equal(rewindMs(5000, 30), o.REWIND_CAP_MS, "never more than REWIND_CAP_MS");
  // SPEC-096 AC 4: the delay his client really draws behind (`view`) takes the place of INTERP_MS; the cap and the history are raised for a 340 ms round trip; an absurd view is no way round the cap
  assert.equal(rewindMs(150, 0, 150), 150 * o.REWIND_RTT_SHARE + 150, "his view delay counts");
  assert.equal(rewindMs(340, 1, 120), 340 * o.REWIND_RTT_SHARE + 120 + step, "a 340 ms ping with a stretched picture and a short queue is inside the cap");
  assert.ok(rewindMs(340, 1, 120) > 250, "beyond the old cap of 250 ms");
  assert.equal(o.REWIND_CAP_MS, 650, "SPEC-098 AC 5: the cap");
  assert.equal(o.REWIND_KEEP_MS, 700, "SPEC-098 AC 5: the history kept");
  assert.equal(rewindMs(100, 0, 1e9), Math.min(o.REWIND_CAP_MS, 100 * o.REWIND_RTT_SHARE + o.INTERP_MAX_MS), "an absurd view is cut at INTERP_MAX_MS");
  assert.equal(rewindMs(5000, 0, 1e9), o.REWIND_CAP_MS, "and the cap holds");
  const trail2 = new DadTrail();
  for (let i = 1; i <= 100; i++) trail2.push({ x: i, y: 0, dir: 0 });
  assert.equal(trail2.at(o.REWIND_CAP_MS).x, 100 - Math.round(o.REWIND_CAP_MS / step) + 1, "the history reaches back to the cap");
});

const msg = (seq, mx = 1) => ({ seq, mx, my: 0, kiss: false, kit: false, tiptoe: false });
const mkGame = () => { const g = makeGame(lobby([human(0)]), { seed: 4 }); calmWorld(g, 0); return g; };

test("SPEC-062 AC 7 / SPEC-096 AC 1: the target of a kid's queue is the QUEUE_PCT percentile of the gaps between his messages in steps over the last QUEUE_WINDOW s plus QUEUE_JITTER_K times their spread, from 0 to QUEUE_MAX; it comes down one step per QUEUE_DECAY_S", () => {
  const run = gaps => { const q = new InputQueue(); let seq = 0; q.tick(); q.push(msg(seq += 2)); for (const g of gaps) { for (let i = 0; i < g; i++) q.tick(); q.push(msg(seq += 2)); } return q; };
  assert.equal(new InputQueue().target(), CFG.ONLINE.INPUT_STEPS, "no gaps known: the nominal one");
  assert.equal(run([2, 2, 2]).target(), CFG.ONLINE.INPUT_STEPS, "fewer than QUEUE_MIN_GAPS gaps: still the nominal one");
  assert.equal(run(Array(40).fill(2)).target(), 2, "a steady 2 steps between messages (30 messages a second)");
  const late = run([...Array(36).fill(2), 4, 4, 4, 4]).target();
  assert.ok(late >= 4 && late <= CFG.ONLINE.QUEUE_MAX, `one message in five late by two steps: the longest gap (4) and a little more for the spread: ${late}`);
  assert.equal(run([...Array(10).fill(2), ...Array(30).fill(10)]).target(), CFG.ONLINE.QUEUE_MAX, "a very jittery kid: clamped at QUEUE_MAX");
  assert.equal(run(Array(40).fill(0)).wanted(), 0, "everything in one burst: no cushion needed (the target itself would come down at its own pace)");
  // the window: old gaps age out of what is asked for; the target itself comes down one step per QUEUE_DECAY_S, not at once
  const q = run(Array(40).fill(10));
  assert.equal(q.target(), CFG.ONLINE.QUEUE_MAX);
  for (let i = 0; i < Math.round(CFG.ONLINE.QUEUE_WINDOW / CFG.STEP) + 10; i++) q.tick();
  let seq = q.last;
  const calm = n => { for (let k = 0; k < n; k++) { q.tick(); q.tick(); q.push(msg(seq += 2)); } };
  calm(12);
  assert.equal(q.target(), CFG.ONLINE.QUEUE_MAX, "a few steady messages after the stall: its gap is still in the window");
  calm(30 * Math.round(CFG.ONLINE.QUEUE_WINDOW));
  assert.equal(q.wanted(), 2, "after QUEUE_WINDOW s of steady messages the old jitter is forgotten");
  assert.ok(q.target() > 2 && q.target() < CFG.ONLINE.QUEUE_MAX, `but the target is only ${q.target()}: it comes down one step per QUEUE_DECAY_S, not at once`);
  calm(30 * 60);
  assert.equal(q.target(), 2, "and a steady stream gets back to its own gap");
});

test("SPEC-062 AC 7: a backlog over target + CATCHUP_SLACK is played down with extra steps (the core's catchUpStep) until the queue is at the target; the kid ends where a replay of every step puts him", () => {
  const g = mkGame(), q = new InputQueue();
  const x0 = g.littles[0].x;
  q.tick(); for (let s = 2; s <= 24; s += 2) q.push(msg(s));           // 24 steps arrive at once (a hitch of the client's)
  assert.equal(q.depth(), 24);
  const depths = [];
  for (let i = 0; i < 14; i++) { feedInput(g, 0, q); stepGame(g); depths.push(q.depth()); }
  const top = q.target() + CFG.ONLINE.CATCHUP_SLACK;
  assert.ok(depths[0] <= 22 && depths[13] <= top, `the queue shrinks by two a step down to the target (${q.target()}) + the slack: ${depths.join(",")}`);
  for (let i = 0; i < 14; i++) { feedInput(g, 0, q); stepGame(g); }
  const ref = mkGame(), rq = new InputQueue();                        // the same 24 steps played one per game step, as a kid with no backlog
  rq.tick(); for (let s = 2; s <= 24; s += 2) rq.push(msg(s));
  for (let i = 0; i < 40; i++) { feedInput(ref, 0, rq, false); stepGame(ref); }
  assert.equal(q.consumed, 24, "every step was played");
  assert.ok(Math.abs((g.littles[0].x - x0) - (ref.littles[0].x - x0)) < 0.5, `he moved ${(g.littles[0].x - x0).toFixed(2)} px; played one by one: ${(ref.littles[0].x - x0).toFixed(2)}`);
});

test("SPEC-062 AC 7: a queue that ran dry is refilled to the target before anything is played again (counted as starved steps); with adapt off every step is played as it comes", () => {
  const g = mkGame(), q = new InputQueue();
  q.tick(); for (let s = 2; s <= 20; s += 2) { for (let i = 0; i < 2; i++) q.tick(); q.push(msg(s)); }   // gaps of 2: the target is 2
  while (q.depth() > 0) { feedInput(g, 0, q); stepGame(g); }            // played down to nothing: the queue is dry
  q.takeStarved();
  feedInput(g, 0, q); stepGame(g);                                       // a step with nothing: starved, and the queue now waits for its cushion
  assert.equal(q.waiting, true);
  q.push(msg(q.last + 1));                                               // one step arrives: under the target — held
  const before = q.consumed;
  feedInput(g, 0, q); stepGame(g);
  assert.equal(q.consumed, before, "one step is under the target of 2: nothing is played yet");
  q.push(msg(q.last + 2));
  feedInput(g, 0, q); stepGame(g);
  assert.equal(q.consumed, before + 1, "the cushion is there: he plays again");
  assert.ok(q.takeStarved() >= 2, "the waiting steps are starved steps");
  // adapt off: as before this spec
  const h = mkGame(), p = new InputQueue();
  p.tick(); for (let s = 2; s <= 24; s += 2) p.push(msg(s));
  for (let i = 0; i < 5; i++) { feedInput(h, 0, p, false); stepGame(h); }
  assert.equal(p.consumed, 5, "one step per game step: the backlog stays");
});

test("SPEC-062 AC 7: the catch-up is a budget — a client that sends steps faster than real time for a long while gains at most CATCHUP_RATE a second, never twice the speed", () => {
  const g = mkGame(), q = new InputQueue();
  let sent = 0;
  const seconds = 20;
  for (let i = 0; i < seconds * 60; i++) {
    sent += 2; q.push(msg(sent));                                        // 120 steps a second
    feedInput(g, 0, q); stepGame(g);
  }
  const played = q.played, real = seconds * 60, o = CFG.ONLINE;
  assert.ok(played <= real + o.CATCHUP_BURST + o.CATCHUP_RATE * seconds + 1, `${played} steps played in ${real} game steps (allowed ${real + o.CATCHUP_BURST + o.CATCHUP_RATE * seconds})`);
  assert.ok(played >= real - 5, "never fewer than real time");
});

test("SPEC-062 AC 7: a client gone quiet (a card over his level, a background tab): the refill wait does not hold his last steps for ever — after QUEUE_MAX steps without a message the steps that are there are played", () => {
  const g = mkGame(), q = new InputQueue();
  let seq = 0;
  q.tick(); q.push(msg(seq += 2));
  for (let n = 0; n < 30; n++) { q.tick(); q.tick(); q.push(msg(seq += 2)); }
  for (let n = 0; n < 6; n++) { for (let i = 0; i < 10; i++) q.tick(); q.push(msg(seq += 2)); }   // a jittery stretch: the target is QUEUE_MAX
  assert.equal(q.target(), CFG.ONLINE.QUEUE_MAX);
  while (q.depth() > 0) { feedInput(g, 0, q); stepGame(g); }
  feedInput(g, 0, q); stepGame(g);                                       // dry: waiting for the cushion
  assert.equal(q.waiting, true);
  const last = { seq: seq + 2, mx: 1, my: 0, kiss: true, kit: false, tiptoe: false };
  q.push(last);                                                          // one message of two steps (under the target of 4), then silence
  for (let i = 0; i < CFG.ONLINE.QUEUE_MAX; i++) { feedInput(g, 0, q); stepGame(g); }
  assert.equal(q.consumed, seq, "inside QUEUE_MAX steps of quiet: still waiting for a cushion that is not coming");
  for (let i = 0; i < 4; i++) { feedInput(g, 0, q); stepGame(g); }
  assert.equal(q.consumed, last.seq, "then what he sent is played: his last steps leave the queue");
  assert.equal(CFG.ONLINE.CATCHUP_SLACK, CFG.ONLINE.INPUT_STEPS, "the slack is one message (INPUT_STEPS steps)");
});

test("SPEC-062 (test hook): dropStar puts a star on open ground and refuses one outside the map or inside something solid — a bad call fails loudly (the Room answers `badStar`) instead of placing an unreachable star", () => {
  const g = makeGame(lobby([human(0)]), { seed: 4 });
  const l = g.littles[0];
  const open = withGame(g, () => { for (const d of [[70, 0], [-70, 0], [0, 70], [0, -70]]) if (!moveSolidAt(l.x + d[0], l.y + d[1])) return d; return null; });
  assert.ok(open, "somewhere around the spawn is open");
  const s = dropStar(g, 0, { dx: open[0], dy: open[1] });
  assert.ok(s && Math.abs(s.x - (l.x + open[0])) < 1e-9, "a star on open ground is placed");
  assert.equal(dropStar(g, 0, { dx: -l.x - 27, dy: 0 }), null, "off the map (x −27): refused");
  assert.equal(dropStar(g, 0, { dx: 0, dy: 5000 }), null, "far below the map: refused");
  assert.equal(dropStar(g, 9, { dx: 1, dy: 1 }), null, "no such kid: null");
  const wall = withGame(g, () => { for (let y = 8; y < 640; y += 16) for (let x = 8; x < 960; x += 16) if (moveSolidAt(x, y)) return [x, y]; return null; });
  assert.ok(wall, "the level has a solid cell");
  assert.equal(dropStar(g, 0, { dx: wall[0] - l.x, dy: wall[1] - l.y }), null, "inside a wall, a house or the water: refused");
});

// SPEC-106 AC 2: what the Room really sends passes the client's decoder unchanged in everything the client reads (a decoder that dropped a real field would show here, not in a live room)
test("the Room's results pass decodeResult as they are (no problem told)", () => {
  const world = (unlocked, won, stars) => ({ open: true, reason: "start", unlocked, won, stars });
  const lob = { ...lobby([human(0), human(1), human(2)]), n: 3, owner: 0, map: { park: world(3, 0b11, "31") } };
  lob.play = pinPlay(lob);
  const g = makeGame(lob, { seed: 11 });
  forceWin(g, { hugs: [2, 3, 0], stars: [1, 2, 0] });
  const { results } = resultsOf(g, lob, { id: 7 });
  for (const r of [...results.slice(0, 3), ...resultsOf(makeGame(lob, { seed: 12 }), lob).results.slice(0, 1)]) {
    const problems = [], d = decodeResult(JSON.parse(JSON.stringify(r)), problems);
    assert.deepEqual(problems, []);
    for (const k of ["id", "slot", "world", "n", "win", "owner", "host", "friends", "coins", "lines", "opened", "gain", "reward", "mine", "stats"]) assert.deepEqual(d[k], r[k] ?? { lines: [], coins: {}, host: null, opened: null, gain: null, reward: null }[k], `${k} of slot ${r.slot}`);
  }
});

test("SPEC-110 AC 12: the team's 3rd rest ends the Room's game as lost — gameOver after the beat, each kid's result is paid as leaving early with his own counts", () => {
  const lob = { ...lobby([human(0), human(1)]), n: 3, owner: 0, map: { park: { open: true, reason: "start", unlocked: 3, won: 0b11, stars: "31" } } };
  lob.play = pinPlay(lob);
  const g = makeGame(lob, { seed: 11 });
  forceLoss(g, { hugs: [2, 1], rescues: [1, 0], stars: [0, 1] });
  assert.equal(g.phase, "loseBeat");
  assert.equal(gameOver(g), false, "the beat is on: the level is not over yet");
  for (let i = 0; i < Math.ceil((CFG.LOSE_BEAT + 0.2) / CFG.STEP); i++) stepGame(g);
  assert.equal(gameOver(g), true);
  const { results, owner } = resultsOf(g, lob, { id: 3 });
  assert.equal(owner, null, "a loss changes no map");
  const [a, b] = results;
  assert.deepEqual([a.win, a.owner, a.gain, a.opened], [false, false, null, null]);
  assert.deepEqual(a.lines.map(l => l.reason), ["hugs", "rescues"]);
  assert.deepEqual(b.lines.map(l => l.reason), ["hugs"]);
  assert.equal(a.coins.total, a.lines.reduce((s, l) => s + l.amount, 0));
  assert.equal(b.reward.starCoins, CFG.STAR_COINS);
  const problems = [], d = decodeResult(JSON.parse(JSON.stringify(a)), problems);
  assert.deepEqual(problems, []);
  assert.deepEqual([d.win, d.lines], [false, a.lines]);
  const snap = snapshotOf(g, 1, []);
  assert.equal(snap.hud.rests, CFG.REST_LIMIT);
});

test("SPEC-116 AC 4: the Room loses on the third rest of the kids in the room, a bot's rest is not counted, and the snapshot's houses say the same", () => {
  const g = makeGame({ ...lobby([human(0), human(1)]), n: 3 }, { seed: 11 });   // p1, p2 are kids; p3…p5 are bots
  Object.assign(g.big, { x: 1700, y: 1000, state: "look", timer: 1e9, stun: 1e9, slip: 0, noPush: 0, pushCd: 0 });
  g.littles.forEach((l, i) => Object.assign(l, { state: "rest", restTimer: 1e9, x: 100 + i * 250, y: 500, restSpot: { x: 100 + i * 250, y: 500 } }));
  const rest = i => withGame(g, () => { Object.assign(g.littles[i], { state: "down", downTimer: CFG.STEP / 2, rescue: 0, helped: false }); updateDowned(CFG.STEP); });
  const view = { stats: { time: 0, hugs: 0, playerRests: 0 }, phase: "play", pendingWin: 0 };
  for (const i of [2, 3, 4]) rest(i);
  assert.deepEqual([g.stats.rests, g.stats.playerRests, g.phase], [3, 0, "play"], "three bots rested: no loss");
  rest(0); rest(1);
  decodeHud(view, snapshotOf(g, 1, []).hud);
  assert.deepEqual([g.phase, view.stats.playerRests, view.phase], ["play", 2, "play"], "the client draws the kids' rests: two houses");
  withGame(g, () => { g.littles[0].state = "ok"; });
  rest(0);
  decodeHud(view, snapshotOf(g, 2, []).hud);
  assert.deepEqual([g.phase, g.stats.rests, view.stats.playerRests, view.phase], ["loseBeat", 6, CFG.REST_LIMIT, "loseBeat"], "the third kid's rest loses");
});

test("SPEC-113 AC 1: seqCeiling is the steps the level's real time allows plus SEQ_SLACK, scaled by the test speed", () => {
  assert.equal(seqCeiling(0), CFG.ONLINE.SEQ_SLACK);
  assert.equal(seqCeiling(10_000), 600 + CFG.ONLINE.SEQ_SLACK);
  assert.equal(seqCeiling(10_000, 4), 2400 + CFG.ONLINE.SEQ_SLACK);
  assert.ok(seqCeiling(1) > seqCeiling(0), "a step begun counts");
});

test("SPEC-113 AC 8: snapshotText(snap)(ackSeq, q) is the JSON of { type, tick, ackSeq, q?, ...rest } — the same text, byte for byte", () => {
  const g = makeGame({ world: "park", n: 1, slots: [{ name: null, look: null, gear: null, entitlement: "full", joined: 1, tokenHash: "h", awayUntil: null }, null, null, null, null] }, { seed: 3 });
  for (let i = 0; i < 90; i++) stepGame(g);
  const d = drainEvents(g), snap = snapshotOf(g, 90, d.events, d.lost), { type, tick, ...rest } = snap, text = snapshotText(snap);
  assert.equal(text(7), JSON.stringify({ type, tick, ackSeq: 7, ...rest }));
  assert.equal(text(0, [3, 1, 4]), JSON.stringify({ type, tick, ackSeq: 0, q: [3, 1, 4], ...rest }));
  const bare = snapshotText({ type: "snapshot", tick: 2 });
  assert.equal(bare(5), '{"type":"snapshot","tick":2,"ackSeq":5}');
  assert.deepEqual(JSON.parse(bare(5, [1, 2, 3])), { type: "snapshot", tick: 2, ackSeq: 5, q: [1, 2, 3] });
});

test("SPEC-113 AC 8: Attachments deserialises a socket once; set caches and serialises; a fresh cache (a woken Room) reads the stored one", () => {
  let reads = 0, stored = { slot: 2, nd: true };
  const ws = { deserializeAttachment: () => { reads++; return stored; }, serializeAttachment: a => { stored = a; } };
  const atts = new Attachments();
  assert.deepEqual(atts.get(ws), { slot: 2, nd: true });
  atts.get(ws); atts.get(ws);
  assert.equal(reads, 1, "read once");
  atts.set(ws, { slot: null, at: 5, closed: 1 });
  assert.deepEqual(atts.get(ws), { slot: null, at: 5, closed: 1 });
  assert.equal(reads, 1);
  assert.deepEqual(stored, { slot: null, at: 5, closed: 1 }, "and written to the socket");
  assert.deepEqual(new Attachments().get(ws), { slot: null, at: 5, closed: 1 }, "a woken Room reads what was written (hibernation)");
  assert.deepEqual(new Attachments().get({ deserializeAttachment: () => null }), { slot: null }, "a socket with nothing stored is a socket with no slot");
});
