// SPEC-060 AC 1 / 2: the online compatibility probe — a JSON of what the Room and a client SHARE, hashed into COMPAT.probe (src/core/compat.js).
//   node scripts/compat-probe.js              the probe's hash (10 hex characters), the number COMPAT.probe must be
//   node scripts/compat-probe.js --json       the probe itself (save it before a change: `… --json > old.json`)
//   node scripts/compat-probe.js --diff old.json   which sections (and which entries) differ from a saved probe; exit 1 when any
//   node scripts/compat-probe.js --write      the lines to paste into src/core/compat.js after a deliberate bump
// Node only, core only, no DOM, deterministic: the same checkout always gives the same probe. What is in it (AC 1):
//   levels      the static map of every level of every world (main and bonus, 1…20): core/compat.js levelSignature, with the level's type and its world trick
//   movement    movePlayer on a fixed input script, in an open layout and against a wall and a tree, for each speed-changing upgrade and gear: positions to a tenth
//   snapshot    encodeSnapshot / encodeTrick of a fixed state with every field set, and the list of fields each decoder reads
//   vocabulary  item kinds, trick kinds, the effect events the core can emit (sfx names, pop keys, burst and hint kinds…), the economy events, and the I18N key paths a pop names (keys, never texts);
//               the data fields of the shared pickup effects (`pk`) and the client messages of online/src/protocol.js (every type, owner-only ones, the field tree of an all-fields example of EACH type)
//   results     the online result message (online/src/sim.js resultsOf) on a fixed won game with an owner, two friends, a bot and coin rain, and on a lost one: the set of line reasons (`lines[].reason`,
//               `reward.parts[].reason`) and the key tree of each result (keys only: values vary) — the client reads them (snapshot.js ONLINE_LINES, ui/win.js RW_TEXT)
//   protocol    CFG.ONLINE.PROTOCOL
// NOT in it: texts, prices, rewards, the Big One's and the bots' decisions, the timings only the Room uses. When unsure whether something is shared, it is in; the per-level check (levelSignature in
// the roomState) catches what the probe misses, but only after a kid has entered a level.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { pathToFileURL } = require("url");

const ROOT = path.resolve(__dirname, "..");
const load = rel => import(pathToFileURL(path.join(ROOT, rel)).href);
const r1 = v => Math.round(v * 10) / 10;

// ---------- levels ----------
async function levelsSection(core) {
  const { WORLDS, createGame, levelSignature, levelsPerWorld } = core;
  const out = {};
  for (const world of WORLDS) {
    for (let n = 1; n <= levelsPerWorld(); n++) {
      const g = createGame({ world, n, seed: 1, fx: false });
      // SPEC-076: the level's sticker and its spot. The Room and every client each compute the spot with the core's own stream; this line is what notices they stopped agreeing (a rule of the spot changed).
      // It is not in levelSignature: that is what a live Room and an older client compare at every level
      out[`${world}:${n}`] = `${levelSignature(g)} ${g.levelInfo.type} ${g.trick ? g.trick.name : "-"}${g.find ? ` find ${g.find.id}@${g.find.cell.x},${g.find.cell.y}` : ""}${g.snake ? ` snake@${g.snake.cell.x},${g.snake.cell.y}` : ""}`;   // SPEC-111: and the banana snake's cell (the Room pops her where the client draws her)
    }
  }
  return out;
}

// ---------- movement ----------
// the stick: [mx, my, steps, tiptoe] segments; the hero's place is noted every 15 steps (rounded to a tenth)
const SCRIPT = [[1, 0, 90], [0.7, 0.7, 60], [0, 1, 45], [-1, 0, 60, true], [0, -1, 30], [0.6, -0.8, 45], [1, 0, 30, true]];
function movementSection(core) {
  const { CFG, H, W, buildGrids, createGame, movePlayer, withGame } = core;
  const layouts = {
    open: { start: [W / 2, H / 2], obstacles: [] },
    wall: { start: [W / 2 - 150, H / 2], obstacles: [
      { shape: "rect", x: W / 2 + 60, y: H / 2 - 120, w: 32, h: 240, move: true, sight: true, kind: "wall" },
      { shape: "circle", x: W / 2 - 20, y: H / 2 + 110, r: 12, sr: 15, move: true, sight: true, kind: "tree" }] }
  };
  const configs = {
    base: l => l, fastFeet1: l => { l.upg = { fastFeet: 1 }; }, fastFeet3: l => { l.upg = { fastFeet: 3 }; }, boots: l => { l.fx.boots = 99; },
    bootsFastFeet: l => { l.fx.boots = 99; l.upg = { fastFeet: 3 }; }, down: l => { l.state = "down"; }
  };
  const out = {};
  for (const [ln, layout] of Object.entries(layouts)) {
    for (const [cn, setup] of Object.entries(configs)) {
      const g = createGame({ world: "park", n: 1, seed: 5, players: 1, fx: false });
      const trail = [];
      withGame(g, () => {
        g.obstacles = layout.obstacles.map(o => ({ ...o })); g.bushes = []; g.floors = []; g.trick = null;
        buildGrids();
        const l = g.littles[0];
        [l.x, l.y] = layout.start;
        setup(l);
        let k = 0;
        for (const [mx, my, steps, tiptoe] of SCRIPT) {
          for (let i = 0; i < steps; i++) {
            movePlayer(l, { mx, my, kiss: false, kit: false, act: false, tiptoe: !!tiptoe }, undefined, CFG.STEP);
            if (++k % 15 === 0) trail.push(r1(l.x), r1(l.y));
          }
        }
        trail.push(r1(l.dir * 100) / 100);
      });
      out[`${ln}/${cn}`] = trail;
    }
  }
  return out;
}

// ---------- snapshot codec ----------
// a fixed state with every field set. Each field gets a value that is not the zero of its kind, so a field the encoder stops writing (it leaves a zero out) changes the encoded result
function fixedGame(core) {
  const { createGame } = core;
  const g = createGame({ world: "park", n: 1, seed: 3, mode: "online-a", players: 5, fx: false });
  g.littles.forEach((l, i) => {
    Object.assign(l, { x: 100.04 + i, y: 200.06 + i, dir: 1.234 + i / 10, state: ["ok", "down", "rest", "home", "out"][i], kind: i % 2 ? "bot" : "player", moving: true, speedFrac: 0.51 + i / 100,
      walk: 3.14 + i, downTimer: 2.5 + i, rescue: 0.4 + i / 100, dizzy: 1.5 + i, hugAnim: 0.3 + i / 100, invuln: 1, kisses: 2 + i, kits: 1 + i, gloveCharges: 3 + i, restTimer: 4.5 + i, dangerT: 0.7 + i / 100, kissCd: 0.2 + i / 100, helped: true });
    Object.assign(l.fx, { boots: 1.5 + i, cloak: 2.5 + i, shield: 3.5 + i });
  });
  Object.assign(g.big, { x: 300.04, y: 310.06, dir: -1.23, hp: 7, maxHp: 9, state: "chase", moving: true, walk: 5.5, stun: 1.2, slip: 0.8, slipKind: "football", blush: 1.1, kind: true, flash: 0.6, inside: true, hugCd: 1.234 });
  Object.assign(g.big, { blush: 2.2, blushBy: -1 });   // SPEC-111: scared by the banana snake (`sc` goes over the wire)
  Object.assign(g.big, { noPush: 1.5, watch: 0.5, cake: 11, noise: 0.25, hearTurnT: 0.2, hearLook: 1.5 });   // what his marks and calm cone read
  g.snake = { cell: { x: 4, y: 5 }, x: 144, y: 176, state: "out", t: 1.23, cd: 9, uses: 1 };
  g.items = [{ id: 11, kind: "banana", x: 10.04, y: 20.06, t: 1.5, life: 8.25 }];
  g.bonusStars = [{ id: 12, x: 30.04, y: 40.06, t: 2.5, life: 9.25 }];
  g.kisses = [{ id: 13, owner: 2, x: 50.04, y: 60.06, dx: 0.71, dy: -0.71 }];
  g.shots = [{ id: 14, kind: "plane", x: 70.04, y: 80.06, dx: 1, dy: 0, by: 3 }];
  g.stats.time = 12.34; g.stats.hugs = 4; g.phase = "rain";
  g.trick = { name: "puddles", t: 4.4, st: { wet: { 1: 2.5 }, loud: { 2: 1 }, bigWet: true }, fx: { freeze: 1, mark: "bell" }, pieces: [], meta: {} };
  g.rain = { t: 3.25, over: true, count: 6, seq: 6, radius: {}, got: Object.fromEntries(g.littles.map((l, i) => [l.slot, i + 1])),
    coins: [{ id: 1, x: 10.04, y: 20.06, land: 1.5, slot: "p1", by: "" }, { id: 2, x: 30.04, y: 40.06, land: 2.5, slot: "p2", by: "p2" }] };
  return g;
}
const TRICK_STATES = {
  puddles: { wet: { 1: 2.5 }, loud: { 2: 1 }, bigWet: true }, sprinklers: { ph: [0, 1, 2] }, truck: { x: 10.04, y: 20.06, dir: 1.5, horizontal: true, stopped: true },
  bell: { ph: 2, rings: 3 }, waves: { up: true, k: 0.5 }, footprints: { prints: [{ x: 1.04, y: 2.06, t: 3.5, id: 4, dir: 1.2, side: 1 }] }
};
// the fields a decoder reads: the names after `<param>.` in its source (comments removed) — a new `s.field` read means the Room must send it
const DECODERS = { decodeLittle: ["s"], decodeBig: ["nb"], decodeItem: ["it"], decodeStar: ["s"], decodeKiss: ["q"], decodeShot: ["q"], decodeRain: ["rs"], decodeTrick: ["ts", "o"], decodeTrail: ["ts", "o"], decodeHud: ["hud"], decodeSnake: ["o"] };
function decoderFields(core) {
  const out = {};
  for (const [name, params] of Object.entries(DECODERS)) {
    const src = String(core[name]).replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
    const seen = new Set();
    for (const p of params) for (const m of src.matchAll(new RegExp(`\\b${p}\\.([A-Za-z_]\\w*)`, "g"))) seen.add(m[1]);
    out[name] = [...seen].sort();
    if (!out[name].length) throw new Error(`compat probe: decoder ${name} reads no field of ${params.join(", ")} (renamed? update DECODERS in scripts/compat-probe.js)`);
  }
  return out;
}
function snapshotSection(core) {
  const { encodeSnapshot, encodeTrick, withGame } = core;
  const g = fixedGame(core);
  const events = [{ type: "sfx", name: "hug", slot: "p1" }, { type: "pop", key: "hug", args: [], x: 1.5, y: 2.5, color: "#fff", meaning: "hug" }, { type: "game", e: { type: "coins", slot: "p1", reason: "star", amount: 3 } }];
  const tricks = {};
  for (const [name, st] of Object.entries(TRICK_STATES)) tricks[name] = encodeTrick({ name, t: 4.44, st, fx: { freeze: 2, mark: "m" } });
  return { snapshot: withGame(g, () => encodeSnapshot(g, 7, events, 2)), tricks, decoders: decoderFields(core) };
}

// ---------- vocabulary ----------
const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : e.name.endsWith(".js") ? [path.join(dir, e.name)] : []));
const stripComments = src => src.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
// the text of the call that opens at src[open] === "(" up to its matching ")"
function callText(src, open) {
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "(") depth++;
    else if (src[i] === ")" && --depth === 0) return src.slice(open + 1, i);
  }
  return src.slice(open + 1);
}
const literals = expr => [...expr.matchAll(/"([^"]*)"/g)].map(m => m[1]);
// SPEC-062 moved the pickup and hug effects into functions both ends call (core/pickup.js), so the scan below cannot read their names off an `emit("sfx", { name: "star" })`. These are the producers it
// knows by name: the hug sound function is asked for every kind it knows, and `emitPickup`'s `emit(type, data)` is covered by asking `pickupEffects` for each kind of pickup. A new function of this
// kind shows as a `dynamicEmits` count (the probe moves), and gets a line here
const SOUND_PRODUCERS = { hugSound: core => [1, 2].map(core.hugSound) };
const COVERED_EMITS = new Set(["emit(type, data)"]);   // core/pickup.js emitPickup: for (const [type, data] of pickupEffects(...)) emit(type, data)
const LOCAL_POPS = new Set(["superStep"]);   // SPEC-126: pops of the practice game only (core/practice.js) — no Room ever sends one, so no part of the online game
function producedEffects(core) {
  const out = [], o = { id: 1, x: 10, y: 10, kind: "boots" }, l = { x: 10, y: 10, slot: "p1" };
  for (const [kind, kinds] of [["star", ["star"]], ["coin", ["coin"]], ["item", ["boots", "cloak", "shield"]]]) for (const k of kinds) out.push(...core.pickupEffects(kind, { ...o, kind: k }, l));
  return out;
}
// what the core can say to a client: scans src/core for emit("<type>", { name | key | kind: … }) and logEcon("<type>"), and adds what the shared effect functions produce
function scanVocabulary(core) {
  const events = {}, econ = new Set();
  const entryOf = t => events[t] ?? (events[t] = { name: new Set(), key: new Set(), kind: new Set() });
  let dynamic = 0;
  for (const file of walk(path.join(ROOT, "src", "core")).sort()) {
    const src = stripComments(fs.readFileSync(file, "utf8"));
    for (const m of src.matchAll(/(?<!function )\bemit\(/g)) {
      const args = callText(src, m.index + m[0].length - 1), t = /^\s*"(\w+)"/.exec(args);
      if (!t) { if (!COVERED_EMITS.has(`emit(${args.trim()})`)) dynamic++; continue; }
      const entry = entryOf(t[1]);
      for (const f of ["name", "key", "kind"]) {
        const v = new RegExp(`\\b${f}:\\s*([^,}]+)`).exec(args);
        if (!v) continue;
        literals(v[1]).filter(s => !(f === "key" && LOCAL_POPS.has(s))).forEach(s => entry[f].add(s));
        if (f === "name") for (const [fn, names] of Object.entries(SOUND_PRODUCERS)) if (v[1].includes(fn + "(")) names(core).forEach(s => entry[f].add(s));
      }
    }
    for (const m of src.matchAll(/\blogEcon\(\s*"(\w+)"/g)) econ.add(m[1]);
  }
  for (const [type, data] of producedEffects(core)) {
    const entry = entryOf(type);
    for (const f of ["name", "key", "kind"]) if (typeof data[f] === "string") entry[f].add(data[f]);
  }
  const out = {};
  for (const t of Object.keys(events).sort()) out[t] = Object.fromEntries(Object.entries(events[t]).filter(([, v]) => v.size).map(([k, v]) => [k, [...v].sort()]));
  return { events: out, econ: [...econ].sort(), dynamicEmits: dynamic };
}
async function vocabularySection(core) {
  const { CFG, TRICK_MODS } = core;
  const { I18N } = await load("src/i18n.js");
  const scan = scanVocabulary(core);
  const items = [...new Set(["boots", "cloak", "shield", "banana", ...Object.values(CFG.WORLD_ITEM)])].sort();
  // the I18N paths a pop can name: its key (a path of I18N.<lang>, with the kind of value it is — a text, a function of args, or a table by args[0]), and for the item table the kinds it must hold
  const en = I18N.en, keys = {};
  for (const k of scan.events.pop?.key ?? []) {
    const v = en[k];
    keys[k] = v === undefined ? "missing" : typeof v === "function" ? "function" : typeof v === "object" ? "table:" + Object.keys(v).sort().join(",") : "text";
  }
  return { items, tricks: Object.keys(TRICK_MODS).sort(), ...scan, popKeys: keys, effectFields: effectFields(core), messages: await messagesSection() };
}
// the data fields each kind of effect the shared functions produce carries (the `pk` of SPEC-062 among them): the client reads them
function effectFields(core) {
  const out = {};
  for (const [type, data] of producedEffects(core)) out[type] = [...new Set([...(out[type] ?? []), ...Object.keys(data)])].sort();
  return out;
}
// SPEC-062 / SPEC-063 / SPEC-060 review: the messages a client may send (online/src/protocol.js is pure and reads only the core): the types, the owner-only ones, and the field tree of an
// all-fields example of EACH type, parsed by the Room's own normaliser. EVERY type of CLIENT_TYPES must have an example (a new type fails here until it gets one) and the example must be accepted.
// The Room's own replies (welcome, roomState, pong, errors) are built inline in room.js, not by a pure function, so their fields are not derived from code: the snapshot and the result are in their
// own sections, the rest is additive and the Room's and the client's tests hold it (docs/architecture/online.md "Online compatibility").
const EXAMPLES = {
  hello: P => ({ protocol: P.PROTOCOL, clientVersion: "1.0.0", platform: "web", entitlement: "free", core: "0123456789", compat: 1, token: "A".repeat(32), ownerKey: "B".repeat(32), netdebug: true, finds: ["park-3"] }),
  setLook: () => ({ look: { hair: 0, hat: 0, jacket: 0, pants: 0, extra: "starshades", dadExtra: "partyhat" } }), setName: () => ({ adj: 0, animal: 0 }),
  setGear: () => ({ glove: "none", gloveCharges: 1, kisses: 1, kits: 1, upgrades: {} }),
  setProgress: () => ({ worlds: { park: { open: true, reason: "start", unlocked: 1, won: 0, stars: "" } } }), setLevel: () => ({ world: "park", n: 1 }), setShare: () => ({ pct: 50 }),
  setStep: () => ({ step: "choosing" }), lock: () => ({ on: true }), remove: () => ({ slot: 0 }), start: () => ({}),
  input: () => ({ seq: 1, rd: 1, mx: 0.5, my: 0.5, kiss: true, kit: true, tiptoe: true }), netdebug: () => ({ on: true }), leave: () => ({}), mismatch: () => ({}), ping: () => ({ t: 1, rtt: 2, view: 3 }), foundAck: () => ({ id: "park-3" }), econAck: () => ({ rd: 1, id: 1 }), resultAck: () => ({ id: 1 })
};
async function messagesSection(types) {   // `types`: the list to check (a test names a type that has no example); default the real CLIENT_TYPES
  const P = await load("online/src/protocol.js");
  types ??= P.CLIENT_TYPES;
  const missing = [...types].filter(t => !EXAMPLES[t]), extra = Object.keys(EXAMPLES).filter(t => !types.includes(t));
  if (missing.length || extra.length) throw new Error(`compat probe: EXAMPLES in scripts/compat-probe.js must list exactly the CLIENT_TYPES of online/src/protocol.js (missing: ${missing.join(", ") || "-"}; unknown: ${extra.join(", ") || "-"})`);
  const fields = {};
  for (const type of [...types].sort()) {
    const r = P.parseClientMessage(JSON.stringify({ type, ...EXAMPLES[type](P) }));
    if (!r.ok) throw new Error(`compat probe: the example of the "${type}" message is refused (${r.error}): fix EXAMPLES in scripts/compat-probe.js`);
    const { type: _t, ...rest } = r.msg;
    fields[type] = keyTree(rest);
  }
  return { client: [...types].sort(), owner: [...P.OWNER_TYPES].sort(), fields };
}

// ---------- results ----------
// the shape of a value, keys only: objects → their sorted keys, each with its shape; an array → the union of its elements' shapes; anything else "*"
function keyTree(v) {
  if (Array.isArray(v)) return v.length ? [v.map(keyTree).reduce(mergeTree)] : [];
  if (v && typeof v === "object") return Object.fromEntries(Object.keys(v).sort().map(k => [k, keyTree(v[k])]));
  return "*";
}
function mergeTree(a, b) {
  if (Array.isArray(a) && Array.isArray(b)) return [a.length && b.length ? mergeTree(a[0], b[0]) : a[0] ?? b[0]].filter(x => x !== undefined);
  if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
    const out = {};
    for (const k of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) out[k] = k in a && k in b ? mergeTree(a[k], b[k]) : a[k] ?? b[k];
    return out;
  }
  return a === "*" ? b : a;
}
// SPEC-060 review: what the Room's `result` message carries (online/src/sim.js resultsOf: the line reasons onlineLevel, onlineBonus, onlineToFriends, onlineShare, hugs, rain…, and every field of the
// result) — the client words them (snapshot.js ONLINE_LINES, ui/win.js RW_TEXT) and reads the fields, so a changed or new one is a change of the shared game. Fixed lobby (an owner, two friends, a bot's
// slot), a won level 20 with hugs, stars and coin rain, and a lost level: only keys and reasons are recorded, never values
async function resultsSection() {
  const { forceWin, makeGame, pinPlay, resultsOf } = await load("online/src/sim.js");
  const human = i => ({ name: { adj: i, animal: i }, look: { hair: i, hat: 1, jacket: 1, pants: 1 }, entitlement: "full", joined: i + 1, tokenHash: "h" + i, awayUntil: null });
  const map = { park: { open: true, reason: "start", unlocked: 20, won: 0x7ffff, stars: "3".repeat(19) } };
  const lobby = () => ({ world: "park", n: 20, slots: [human(0), human(1), human(2), null, null], owner: 0, map, share: 50, resultSeq: 0 });
  const NOW = 1e12;   // every kid is here (awayUntil null): the clock is not read for the outcome
  const won = lobby(); won.play = pinPlay(won);
  const gw = makeGame(won, { seed: 3 });
  forceWin(gw, { hugs: [2, 3, 0], stars: [1, 2, 0], rain: [3, 2, 0], rainNow: true });
  const lost = lobby(), gl = makeGame(lost, { seed: 3 });
  const W = resultsOf(gw, won, { id: 1, now: NOW }), L = resultsOf(gl, lost, { id: 1, now: NOW });
  const reasons = new Set();
  for (const r of [...W.results, ...L.results]) for (const l of [...(r.lines ?? []), ...(r.reward?.parts ?? [])]) reasons.add(l.reason);
  const label = ["owner", "friend", "friendNoHugs", "bot", "bot2"];
  return {
    reasons: [...reasons].sort(), won: Object.fromEntries(W.results.map((r, i) => [label[i], keyTree(r)])), lost: keyTree(L.results[0]), ownerInfo: keyTree(W.owner)
  };
}

// ---------- the probe ----------
async function buildProbe() {
  const core = await load("src/core/index.js");
  return {
    levels: await levelsSection(core), movement: movementSection(core), snapshot: snapshotSection(core), vocabulary: await vocabularySection(core), results: await resultsSection(), protocol: core.CFG.ONLINE.PROTOCOL
  };
}
const canonical = v => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x));
const probeHash = probe => crypto.createHash("sha256").update(canonical(probe)).digest("hex").slice(0, 10);

/** which entries differ between two probes: ["levels: park:3", "snapshot.decoders.decodeBig", …] (a section's top-level entries; deeper for snapshot and vocabulary) */
function diffProbes(a, b) {
  const out = [];
  const same = (x, y) => canonical(x) === canonical(y);
  const walkDiff = (x, y, prefix, depth) => {
    if (same(x, y)) return;
    if (depth > 0 && x && y && typeof x === "object" && typeof y === "object" && !Array.isArray(x) && !Array.isArray(y)) {
      for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) walkDiff(x[k], y[k], `${prefix}.${k}`, depth - 1);
    } else out.push(prefix);
  };
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) walkDiff(a[k], b[k], k, k === "levels" || k === "movement" ? 1 : 2);
  return out;
}

async function main() {
  const arg = process.argv.slice(2), probe = await buildProbe(), hash = probeHash(probe);
  if (arg.includes("--json")) { process.stdout.write(JSON.stringify(probe, null, 1) + "\n"); return; }
  const d = arg.indexOf("--diff");
  if (d >= 0) {
    const old = JSON.parse(fs.readFileSync(arg[d + 1], "utf8")), changed = diffProbes(old, probe);
    console.log(changed.length ? `changed:\n  ${changed.join("\n  ")}` : "no difference");
    process.exitCode = changed.length ? 1 : 0;
    return;
  }
  if (arg.includes("--write")) { console.log(`probe: "${hash}"   // src/core/compat.js COMPAT.probe
` +
    `A bump (version = the old one + 1, and a CHANGELOG line "Online: older versions must update") when an older client on the newer Room, or the other way round, would draw, walk, settle coins or read a result differently, or send/receive a message or field the other side rejects or drops.
` +
    `The probe alone, no bump, ONLY for a strictly additive, optional change both ends tolerate; say why in the commit message.`); return; }
  console.log(hash);
}
module.exports = { buildProbe, probeHash, diffProbes, canonical, messagesSection };
if (require.main === module) main().catch(e => { console.error(e); process.exit(2); });
