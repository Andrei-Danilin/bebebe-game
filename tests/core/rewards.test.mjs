// SPEC-078 AC 4: the accessories a progress has earned — from its finds (a full album page) and its secrets (4, 8, 12) — are worked out from the state, never from an event; the load grants them.
import test from "node:test";
import assert from "node:assert/strict";
import { CFG, DAD_EXTRAS, EXTRAS, WORLDS, freshProgress, grantRewards, loadProgress, pageFull, rewardsOwed } from "../../src/core/index.js";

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
