// SPEC-078 AC 4: the accessories a progress has earned — from its finds (a full album page) and its secrets (4, 8, 12) — are worked out from the state, never from an event; the load grants them.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, DAD_EXTRAS, EXTRAS, WORLDS, freshProgress, grantRewards, loadProgress, newestReward, pageFull, rewardEarned, rewardItems, rewardsOwed } from "../../src/core/index.js";

const AT = "2026-12-01T10:00:00.000Z";
const stickersOf = w => CFG.FINDS.list.filter(f => f.world === w).map(f => f.id);
const withFinds = (...worlds) => Object.assign(freshProgress(), { finds: Object.fromEntries(worlds.flatMap(stickersOf).map(id => [id, AT])) });
const withSecrets = n => Object.assign(freshProgress(), { secrets: Object.fromEntries(CFG.SECRETS.list.slice(0, n).map(q => [q.id, AT])) });

test("SECRET_REWARDS are the counts the Book gives its three rewards at", () => {
  assert.deepEqual(CFG.SECRET_REWARDS, [4, 8, 12]);
});

test("pageFull: every sticker of the world is in the finds — one short is not full, another world's stickers do not count", () => {
  const p = withFinds("park");
  assert.equal(pageFull(p, "park"), true);
  assert.equal(pageFull(p, "field"), false);
  delete p.finds[stickersOf("park")[0]];
  assert.equal(pageFull(p, "park"), false);
  assert.equal(pageFull(null, "park"), false);
});

test("rewardsOwed: nothing for a fresh progress; a full page gives that world's two items; the secrets give theirs at 4, 8 and 12", () => {
  assert.deepEqual(rewardsOwed(freshProgress()), { extra: [], dadExtra: [] });
  assert.deepEqual(rewardsOwed(null), { extra: [], dadExtra: [] });
  assert.deepEqual(rewardsOwed(withFinds("park")), { extra: ["starshades"], dadExtra: ["partyhat"] });
  assert.deepEqual(rewardsOwed(withSecrets(3)), { extra: [], dadExtra: [] });
  assert.deepEqual(rewardsOwed(withSecrets(4)), { extra: ["clownnose"], dadExtra: [] });
  assert.deepEqual(rewardsOwed(withSecrets(8)), { extra: ["clownnose"], dadExtra: ["curlers"] });
  assert.deepEqual(rewardsOwed(withSecrets(12)), { extra: ["clownnose", "cupcakehat"], dadExtra: ["curlers", "cupcakecrown"] });
});

test("rewardsOwed: all six pages and all twelve secrets give all sixteen items (the none ones are never owed)", () => {
  const p = Object.assign(withFinds(...WORLDS), { secrets: withSecrets(12).secrets });
  const owed = rewardsOwed(p);
  assert.deepEqual(owed.extra, EXTRAS.filter(q => q.from !== "free").map(q => q.id));
  assert.deepEqual(owed.dadExtra, DAD_EXTRAS.filter(q => q.from !== "free").map(q => q.id));
});

test("grantRewards adds what is missing to owned, once, and says what it added; nothing is ever taken away", () => {
  const p = withFinds("park");
  p.owned.extra.push("moustache");   // an item owned beyond what the state earns stays
  assert.deepEqual(grantRewards(p), { extra: ["starshades"], dadExtra: ["partyhat"] });
  assert.deepEqual(p.owned.extra, ["moustache", "starshades"]);
  assert.deepEqual(grantRewards(p), { extra: [], dadExtra: [] }, "idempotent");
  assert.deepEqual(p.owned.dadExtra, ["partyhat"]);
});

test("loadProgress grants from the state: a page complete but the item missing, and a code or a merged copy never leaves a reward out", () => {
  const src = JSON.parse(JSON.stringify(withFinds("field")));
  const p = loadProgress({ ...src, owned: { hats: [], jackets: [], pants: [], big: [] } });
  assert.deepEqual([p.owned.extra, p.owned.dadExtra], [["facepaint"], ["sweatband"]]);
  assert.deepEqual(loadProgress(p).owned, p.owned, "a second load changes nothing");
});

test("loadProgress keeps the extras a save owns (any id of the lists, once), drops unknown ids, the none and a broken field", () => {
  const p = loadProgress({ owned: { extra: ["scarf", "scarf", "nope", "none", 5], dadExtra: ["lei", null] } });
  assert.deepEqual([p.owned.extra, p.owned.dadExtra], [["scarf"], ["lei"]]);
  for (const bad of [null, "x", 7, [], { extra: "scarf", dadExtra: { a: 1 } }]) {
    const q = loadProgress({ owned: bad });
    assert.deepEqual([q.owned.extra, q.owned.dadExtra], [[], []]);
  }
});

test("rewardItems: the items a reward gives, the kid's first — a page gives two, 4 secrets one, 8 one (Dad's), 12 two", () => {
  assert.deepEqual(rewardItems("page:park"), [{ slot: "extra", idx: 1, id: "starshades" }, { slot: "dadExtra", idx: 1, id: "partyhat" }]);
  assert.deepEqual(rewardItems("secrets:4"), [{ slot: "extra", idx: 7, id: "clownnose" }]);
  assert.deepEqual(rewardItems("secrets:8"), [{ slot: "dadExtra", idx: 7, id: "curlers" }]);
  assert.deepEqual(rewardItems("secrets:12").map(q => q.id), ["cupcakehat", "cupcakecrown"]);
});

test("rewardEarned and newestReward: from the state; the time is the date of the find that filled the page, or of the n-th secret", () => {
  const p = withFinds("park");
  assert.equal(rewardEarned(p, "page:park"), true);
  assert.equal(rewardEarned(p, "page:field"), false);
  assert.equal(newestReward(freshProgress()), 0);
  assert.equal(newestReward(null), 0);
  // the page was filled by its last find: 3 days ago for five of them, 1 day ago for the sixth
  const NOW = Date.now(), day = n => new Date(NOW - n * 864e5).toISOString(), ids = stickersOf("park");
  const q = Object.assign(freshProgress(), { finds: Object.fromEntries(ids.map((id, i) => [id, day(i === 5 ? 1 : 3)])) });
  assert.equal(newestReward(q), Date.parse(day(1)));
  // secrets: the fourth earliest date gives the first reward; the eighth the second
  const s = Object.assign(freshProgress(), { secrets: Object.fromEntries(CFG.SECRETS.list.slice(0, 8).map((x, i) => [x.id, day(10 - i)])) });
  assert.equal(newestReward(s), Date.parse(day(10 - 7)), "the eighth secret is the newest reward");
  assert.equal(newestReward(Object.assign(freshProgress(), { secrets: Object.fromEntries(CFG.SECRETS.list.slice(0, 5).map((x, i) => [x.id, day(10 - i)])) })), Date.parse(day(10 - 3)), "the fourth, not the fifth");
});

test("seen.wardrobeAt loads like seen.albumAt: a real date is kept, a broken one is not there", () => {
  const at = "2026-12-01T10:00:00.000Z";
  assert.equal(loadProgress({ seen: { wardrobeAt: at } }).seen.wardrobeAt, at);
  for (const bad of [5, "soon", null, [1], {}]) assert.equal(loadProgress({ seen: { wardrobeAt: bad } }).seen.wardrobeAt, undefined);
  assert.equal(freshProgress().seen.wardrobeAt, undefined);
});
