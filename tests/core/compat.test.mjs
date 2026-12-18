// SPEC-060 AC 1 / 2: the online compatibility key. The probe (scripts/compat-probe.js) is a JSON of what the Room and a client share — levels, movement, the snapshot codec, the vocabulary,
// the protocol — and COMPAT.probe (src/core/compat.js) is its hash. A change of the shared game moves the probe and fails the first test below, on purpose: the author then decides,
// visibly, to bump COMPAT.version (older games must update) or finds what moved by accident. Also here: levelSignature (the per-level check, AC 5) and the script's own contract.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { COMPAT, WORLDS, createGame, levelSignature, levelsPerWorld } from "../../src/core/index.js";

const require = createRequire(import.meta.url);
const probeTool = require("../../scripts/compat-probe.js");
const SCRIPT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "scripts", "compat-probe.js");
const copy = v => JSON.parse(JSON.stringify(v));

const t0 = Date.now();
const probe = await probeTool.buildProbe();
const probeMs = Date.now() - t0;

test("the probe hash is COMPAT.probe: the shared online game did not change without a bump", () => {
  const hash = probeTool.probeHash(probe);
  assert.equal(hash, COMPAT.probe,
    `The shared online game changed (levels, movement, snapshot, vocabulary or result). Older games can no longer play online with this one, or this one with an older Room. ` +
    `If an older client on the newer Room (or a newer client on the older Room) would draw, walk, settle coins or read a result differently, or would send or receive a message or field the other side rejects: ` +
    `bump COMPAT.version, set COMPAT.probe to ${hash}, and add a CHANGELOG line "Online: older versions must update". ` +
    `If the change is strictly additive and optional (a new optional field the other side ignores): set COMPAT.probe to ${hash} without a bump, and say why in the commit message. ` +
    `If it is not intended: find which part of the probe changed (\`node scripts/compat-probe.js --diff <old.json>\`).`);
});

test("COMPAT is a small whole version and a 10-character hash", () => {
  assert.ok(Number.isInteger(COMPAT.version) && COMPAT.version >= 1 && COMPAT.version <= 9999, "protocol.js accepts 1…9999");
  assert.match(COMPAT.probe, /^[0-9a-f]{10}$/);
  assert.equal(Object.isFrozen(COMPAT), true);
});

test("the probe holds every level of every world, the movement script, the snapshot codec, the vocabulary and the protocol — and is deterministic", async () => {
  assert.deepEqual(Object.keys(probe), ["levels", "movement", "snapshot", "vocabulary", "results", "protocol"]);
  assert.equal(Object.keys(probe.levels).length, WORLDS.length * levelsPerWorld(), "main and bonus worlds, every level");
  assert.ok(probe.levels["beach:20"] && probe.levels["winter:1"] && probe.levels["park:1"]);
  // SPEC-076 (review): a level that hides a sticker names it and its spot — a changed spot rule moves the probe; the levels without one say nothing, and levelSignature is not touched by it
  const hiding = Object.entries(probe.levels).filter(([, line]) => line.includes(" find "));
  assert.equal(hiding.length, 36, "the 36 stickers");
  assert.match(probe.levels["park:3"], / find park-3@\d+,\d+$/);
  assert.doesNotMatch(probe.levels["park:1"], / find /);
  assert.equal(probe.levels["park:3"].split(" ")[0], levelSignature(createGame({ world: "park", n: 3, seed: 1, fx: false })), "the signature itself is the old one");
  assert.ok(Object.keys(probe.movement).some(k => k.startsWith("open/")) && Object.keys(probe.movement).some(k => k.startsWith("wall/")), "an open layout and a wall");
  assert.ok(probe.movement["open/boots"].some((v, i) => v !== probe.movement["open/base"][i]), "the speed-changing gear moves the walk");
  assert.ok(probe.movement["open/fastFeet3"].some((v, i) => v !== probe.movement["open/base"][i]), "an upgrade level moves the walk");
  assert.equal(probe.protocol, 1);
  for (const f of Object.values(probe.snapshot.decoders)) assert.ok(f.length > 0);
  // no text is in the vocabulary: I18N key paths only, with the kind of value each is
  assert.ok(Object.values(probe.vocabulary.popKeys).every(v => v === "text" || v === "function" || v.startsWith("table:")));
  assert.equal(Object.values(probe.vocabulary.popKeys).includes("missing"), false, "every pop key the core names exists in I18N");
  assert.equal(probe.vocabulary.dynamicEmits, 0, "every emit names its type as a literal: the scan sees it");
  // the same checkout twice (the second run builds from the level cache) gives the same probe
  assert.equal(probeTool.canonical(await probeTool.buildProbe()), probeTool.canonical(probe));
});

test("levelSignature: the same level is the same signature whoever builds it (seed, kids, mode, fx); another level is another; a moved wall is another", () => {
  const sig = (world, n, o = {}) => levelSignature(createGame({ world, n, ...o }));
  assert.equal(sig("park", 3, { seed: 1, fx: false }), sig("park", 3, { seed: 99, mode: "online-a", players: 5, fx: true }), "the Room's game and a client's view game of one level");
  assert.match(sig("park", 3), /^[0-9a-f]{14}$/);
  const all = new Set();
  for (const w of WORLDS) for (let n = 1; n <= levelsPerWorld(); n++) all.add(sig(w, n, { seed: 1 }));
  assert.equal(all.size, WORLDS.length * levelsPerWorld(), "no two levels share a signature");
  const g = createGame({ world: "park", n: 3, seed: 1 }), before = levelSignature(g);
  g.big.x += 40; g.littles[0].x += 40; g.items.push({ id: 1, kind: "banana", x: 1, y: 1, t: 0, life: 1 }); g.stats.time = 50;
  assert.equal(levelSignature(g), before, "the moving state is not the level");
  g.obstacles[0].x += 1;
  assert.notEqual(levelSignature(g), before, "a moved wall is another level");
  const h = createGame({ world: "park", n: 3, seed: 1 }), spawn = h.spawns.small[0].x;
  h.spawns.small[0].x += 5;
  assert.notEqual(levelSignature(h), before, `a moved spawn (${spawn}) is another level`);
  const k = createGame({ world: "park", n: 3, seed: 1 });
  k.moveGrid[10] ^= 1;
  assert.notEqual(levelSignature(k), before, "the movement grid is part of it");
});

test("the probe holds the result vocabulary: every line reason and the key tree of each result (SPEC-060 review, AC 1)", () => {
  const r = probe.results;
  for (const reason of ["onlineLevel", "onlineBonus", "onlineToFriends", "onlineShare", "hugs", "rain"]) assert.ok(r.reasons.includes(reason), `the result reason ${reason}`);
  assert.deepEqual(Object.keys(r.won), ["owner", "friend", "friendNoHugs", "bot", "bot2"]);
  assert.deepEqual(Object.keys(r.won.owner.coins), ["bonus", "hugs", "level", "rain", "toFriends", "total"], "the owner's coins, with the rain");
  assert.ok(r.won.owner.reward.parts[0].reason && r.won.owner.lines[0].reason, "line and part shapes");
  assert.ok(r.lost.win && r.lost.mine && r.ownerInfo.split, "a lost result and the owner info are there");
  // keys only: no value is in it (a number, a text, a slot would vary)
  assert.equal(JSON.stringify(r).match(/"[0-9]+(\.[0-9]+)?"/g), null, "no numbers recorded");
  assert.equal(r.won.owner.slot, "*");
});

test("the probe holds the field tree of an all-fields example of EVERY client message type, and a type without an example fails the probe", async () => {
  const P = await import("../../online/src/protocol.js");
  const m = probe.vocabulary.messages;
  assert.deepEqual(Object.keys(m.fields), [...P.CLIENT_TYPES].sort(), "one entry per type");
  assert.deepEqual(Object.keys(m.fields.hello), ["clientVersion", "compat", "core", "entitlement", "finds", "netdebug", "ownerKey", "platform", "protocol", "token"]);
  assert.deepEqual(Object.keys(m.fields.ping), ["rtt", "t", "view"]);
  assert.ok(m.fields.setProgress.worlds.park.reason && m.fields.setGear.upgrades && m.fields.setLook.look.hat, "nested fields are in the tree");
  // a new type in CLIENT_TYPES without an EXAMPLES entry cannot be skipped: the probe throws
  await assert.rejects(probeTool.messagesSection([...P.CLIENT_TYPES, "newKind"]), /must list exactly the CLIENT_TYPES.*missing: newKind/);
  await assert.rejects(probeTool.messagesSection(P.CLIENT_TYPES.filter(t => t !== "ping")), /unknown: ping/);
});

test("diffProbes names the section and the entry that changed; the --diff command prints them and exits 1 (0 when nothing changed)", () => {
  const old = copy(probe), now = copy(probe);
  now.levels["park:3"] = "x"; now.snapshot.decoders.decodeBig.push("newField"); now.vocabulary.items.push("kite"); now.protocol = 2; now.movement["open/base"][0] += 1;
  assert.deepEqual(probeTool.diffProbes(old, now).sort(), ["levels.park:3", "movement.open/base", "protocol", "snapshot.decoders.decodeBig", "vocabulary.items"]);
  assert.deepEqual(probeTool.diffProbes(old, old), []);
  const dir = mkdtempSync(path.join(tmpdir(), "bebebe-compat-")), file = path.join(dir, "old.json");
  writeFileSync(file, JSON.stringify(probe));
  assert.match(execFileSync(process.execPath, [SCRIPT, "--diff", file], { encoding: "utf8" }), /no difference/);
  old.levels["park:1"] = "changed";
  writeFileSync(file, JSON.stringify(old));
  let out = "", code = 0;
  try { execFileSync(process.execPath, [SCRIPT, "--diff", file], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }); } catch (e) { code = e.status; out = String(e.stdout); }
  assert.equal(code, 1);
  assert.match(out, /levels\.park:1/);
  assert.match(execFileSync(process.execPath, [SCRIPT, "--write"], { encoding: "utf8" }), new RegExp(`probe: "${COMPAT.probe}"`));
});

test("the probe is quick enough for a unit test", () => {
  assert.ok(probeMs < 10_000, `the probe took ${probeMs} ms`);
  console.log(`# compat probe built in ${probeMs} ms`);
});
