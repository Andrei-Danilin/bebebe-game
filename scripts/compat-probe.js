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
//               the data fields of the shared pickup effects (`pk`) and the client messages of online/src/protocol.js (types, owner-only, the fields of hello and ping)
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
      out[`${world}:${n}`] = `${levelSignature(g)} ${g.levelInfo.type} ${g.trick ? g.trick.name : "-"}`;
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
const DECODERS = { decodeLittle: ["s"], decodeBig: ["nb"], decodeItem: ["it"], decodeStar: ["s"], decodeKiss: ["q"], decodeShot: ["q"], decodeRain: ["rs"], decodeTrick: ["ts", "o"], decodeHud: ["hud"] };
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
// knows by name: the sound functions are asked for every kind they know, and `emitPickup`'s `emit(type, data)` is covered by asking `pickupEffects` for each kind of pickup. A new function of this
// kind shows as a `dynamicEmits` count (the probe moves), and gets a line here
const SOUND_PRODUCERS = { hugSound: core => [1, 2].map(core.hugSound), pickupSound: core => ["boots", "cloak", "shield"].map(core.pickupSound) };
const COVERED_EMITS = new Set(["emit(type, data)"]);   // core/pickup.js emitPickup: for (const [type, data] of pickupEffects(...)) emit(type, data)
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
        literals(v[1]).forEach(s => entry[f].add(s));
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
// SPEC-062 / SPEC-063: the messages a client may send (online/src/protocol.js is pure and reads only the core): the types, the owner-only ones, and the fields a hello and a ping carry.
// The Room's own reply fields (the snapshot's ackSeq and q, the roomState's step and sig) are not derived from code: they are additive, and the Room's and the client's tests hold them
async function messagesSection() {
  const P = await load("online/src/protocol.js");
  const fields = msg => { const r = P.parseClientMessage(JSON.stringify(msg)); return r.ok ? Object.keys(r.msg).filter(k => k !== "type").sort() : ["REFUSED"]; };
  const hello = { type: "hello", protocol: P.PROTOCOL, clientVersion: "1.0.0", platform: "web", entitlement: "free", core: "0123456789", compat: 1, token: "A".repeat(32), ownerKey: "B".repeat(32), netdebug: true };
  return { client: [...P.CLIENT_TYPES].sort(), owner: [...P.OWNER_TYPES].sort(), hello: fields(hello), ping: fields({ type: "ping", t: 1, rtt: 2 }), netdebug: fields({ type: "netdebug", on: true }) };
}

// ---------- the probe ----------
async function buildProbe() {
  const core = await load("src/core/index.js");
  return {
    levels: await levelsSection(core), movement: movementSection(core), snapshot: snapshotSection(core), vocabulary: await vocabularySection(core), protocol: core.CFG.ONLINE.PROTOCOL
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
  if (arg.includes("--write")) { console.log(`COMPAT = { version: <the old version + 1>, probe: "${hash}" }   // src/core/compat.js, and a CHANGELOG line "Online: older versions must update"`); return; }
  console.log(hash);
}
module.exports = { buildProbe, probeHash, diffProbes, canonical };
if (require.main === module) main().catch(e => { console.error(e); process.exit(2); });
