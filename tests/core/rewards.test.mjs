// SPEC-078 AC 4: the accessories a progress has earned — from its finds (a full album page) and its secrets (4, 8, 12) — are worked out from the state, never from an event; the load grants them.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, DAD_EXTRAS, EXTRAS, FREE, FULL, WORLDS, freshProgress, grantRewards, loadProgress, pageFull, rewardEarned, rewardGift, rewardItems, rewardUsable, rewardsOwed, rewardsSince } from "../../src/core/index.js";

// the date of the newest reward the device can wear (0: none)
const newestReward = (p, entitlement) => rewardsSince(p, 0, entitlement)[0]?.at ?? 0;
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

test("grantRewards adds what is missing to owned, once; nothing is ever taken away", () => {
  const p = withFinds("park");
  p.owned.extra.push("moustache");   // an item owned beyond what the state earns stays
  grantRewards(p);
  assert.deepEqual([p.owned.extra, p.owned.dadExtra], [["moustache", "starshades"], ["partyhat"]]);
  grantRewards(p);
  assert.deepEqual([p.owned.extra, p.owned.dadExtra], [["moustache", "starshades"], ["partyhat"]], "idempotent");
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

// SPEC-083 AC 1: with the purchase enforced a free device wears only what it earned from the worlds it may play
const worldOfSecret = id => CFG.SECRETS.list.find(q => q.id === id).world;
const FREE_SECRETS = CFG.SECRETS.list.filter(q => !q.world || CFG.MONETIZATION.freeWorlds.includes(q.world));
const secretsOf = list => Object.assign(freshProgress(), { secrets: Object.fromEntries(list.map(q => [q.id, AT])) });

test("a paid world's accessory is usable only with the Full game", () => {
  const p = withFinds("park", "field");
  assert.equal(rewardEarned(p, "page:field"), true);
  assert.equal(rewardUsable(p, "page:park", FREE), true, "the Park's page is free");
  assert.equal(rewardUsable(p, "page:field", FREE), false, "earned, but the Football field is a paid world");
  assert.equal(rewardUsable(p, "page:field", FULL), true);
  assert.equal(rewardUsable(freshProgress(), "page:park", FREE), false, "not earned is not usable either");
  assert.equal(rewardUsable(p, "free", FREE), true, "none is always usable");
});

test("the Book counts only the secrets of worlds this device may play", () => {
  assert.equal(FREE_SECRETS.length, 7, "six of no world and the Park's");
  const all = secretsOf(CFG.SECRETS.list);
  assert.equal(rewardUsable(all, "secrets:4", FREE), true);
  assert.equal(rewardUsable(all, "secrets:8", FREE), false, "all twelve found, but only seven count here");
  assert.equal(rewardUsable(all, "secrets:12", FREE), false);
  assert.equal(rewardUsable(all, "secrets:8", FULL), true);
  const paidFirst = secretsOf(CFG.SECRETS.list.filter(q => worldOfSecret(q.id) && !FREE_SECRETS.includes(q)).concat(FREE_SECRETS.slice(0, 3)));
  assert.equal(rewardEarned(paidFirst, "secrets:4"), true, "earned by the count of all");
  assert.equal(rewardUsable(paidFirst, "secrets:4", FREE), false, "only three of them count on a free device");
  assert.equal(rewardUsable(secretsOf(FREE_SECRETS), "secrets:4", FREE), true);
  assert.equal(rewardUsable(secretsOf(FREE_SECRETS), "secrets:8", FREE), false, "seven is all a free device can find");
});

test("FULL: usable = earned (and the default entitlement is FULL)", () => {
  const p = Object.assign(withFinds(...WORLDS), { secrets: withSecrets(12).secrets }), none = freshProgress();
  for (const q of [...EXTRAS, ...DAD_EXTRAS].filter(q => q.from !== "free")) {
    assert.equal(rewardUsable(p, q.from, FULL), rewardEarned(p, q.from), q.id);
    assert.equal(rewardUsable(none, q.from), rewardEarned(none, q.from), q.id + " (fresh)");
  }
  assert.equal(rewardUsable(withFinds("city"), "page:city"), true);
});

test("rewardGift: the Full game opens a paid world's page and the Book's counts above the free secrets; never with FULL", () => {
  assert.deepEqual(["page:park", "page:field", "secrets:4", "secrets:8", "secrets:12", "free"].map(f => rewardGift(f, FREE)), [false, true, false, true, true, false]);
  assert.deepEqual(["page:field", "secrets:12"].map(f => rewardGift(f, FULL)), [false, false]);
});

test("the new-reward date counts only what the device can wear, and the save still grants everything earned", () => {
  const p = Object.assign(withFinds("park", "field"), { finds: { ...withFinds("park").finds, ...Object.fromEntries(stickersOf("field").map(id => [id, "2026-12-02T10:00:00.000Z"])) } });
  assert.equal(newestReward(p), Date.parse("2026-12-02T10:00:00.000Z"));
  assert.equal(newestReward(p, FREE), Date.parse(AT), "the Football field's accessories are not wearable: only the Park's date");
  assert.equal(newestReward(freshProgress(), FREE), 0);
  grantRewards(p);
  assert.deepEqual(p.owned.extra, ["starshades", "facepaint"], "nothing is taken from the save");
});

test("the new-reward date of a secrets reward is the n-th of the secrets that count on this device", () => {
  const at = (ids, day) => ids.map((id, i) => [id, `2026-12-0${day}T0${i + 1}:00:00.000Z`]);
  const p = Object.assign(freshProgress(), { secrets: Object.fromEntries([...at(["goal", "icecream", "statues"], 1), ...at(["sleepy", "dizzy", "grouphug", "doublekiss"], 2)]) });
  assert.equal(newestReward(p, FULL), Date.parse("2026-12-02T01:00:00.000Z"), "all seven count: the 4th is the first free one");
  assert.equal(newestReward(p, FREE), Date.parse("2026-12-02T04:00:00.000Z"), "only the four free ones count: the 4th of them");
});

// SPEC-119 AC 1: the wearable rewards earned after a time — the wardrobe's badge list
test("rewardsSince: the wearable rewards earned after the time, the newest first, the kid's before Dad's at one time; a device lists only what it can wear", () => {
  const park = Date.parse(AT), field = Date.parse("2026-12-02T10:00:00.000Z");
  const p = Object.assign(withFinds("park", "field"), { finds: { ...withFinds("park").finds, ...Object.fromEntries(stickersOf("field").map(id => [id, "2026-12-02T10:00:00.000Z"])) } });
  const ids = list => list.map(q => (q.slot === "extra" ? EXTRAS : DAD_EXTRAS)[q.idx].id);
  assert.deepEqual(rewardsSince(p, 0).map(q => q.at), [field, field, park, park]);
  assert.deepEqual(ids(rewardsSince(p, 0)), ["facepaint", "sweatband", "starshades", "partyhat"]);
  assert.deepEqual(ids(rewardsSince(p, park)), ["facepaint", "sweatband"], "after, not at: the time it was seen is not new");
  assert.deepEqual(rewardsSince(p, field), []);
  assert.deepEqual(ids(rewardsSince(p, 0, FREE)), ["starshades", "partyhat"], "the Football field's page is not wearable on a free device");
  assert.deepEqual(rewardsSince(freshProgress(), 0), []);
  assert.deepEqual(rewardsSince(null, 0), []);
});
