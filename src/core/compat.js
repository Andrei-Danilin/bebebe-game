// SPEC-060: the online compatibility key. The Room and a client share only a few things: the level (the client builds it from world + number with its own core), movement
// (the client walks its own hero with movePlayer), the snapshot codec and the vocabulary of what it can draw. Everything else the client only shows, so a release that changes only
// the Room's rules, numbers or texts must not lock older clients out of online play (CORE_BUILD, the hash of the whole core, did).
//   COMPAT.version — a small whole number the hello carries; the Room accepts exactly its own (online/src/room.js). Bumped by hand, on purpose, when the shared game changes.
//   COMPAT.probe   — the hash of the probe `scripts/compat-probe.js` builds from what both ends share (levels, movement, snapshot codec, vocabulary, result lines and fields, protocol). tests/core/compat.test.mjs fails
//                    when the probe moves and this value does not: that is the moment to decide "intended: bump the version" or "not intended: find what changed".
//   levelSignature(game) — a short fingerprint of ONE built level's static map: the Room sends its own in the roomState of a running level and the client compares its own
//                    (online/play.js): a missed dependency fails safe, per level, instead of drawing the wrong walls. Pure: reads the game it is given. Core module.

/**
 * SPEC-060 AC 2. When the probe test fails (`node scripts/compat-probe.js --diff <old.json>` says what moved):
 *  - BUMP `version` (and set `probe` to the new hash, `--write`; CHANGELOG line "Online: older versions must update") when an older client on the newer Room, or a newer client on the older Room,
 *    would draw, walk, settle coins or read a result differently, or would send or receive a message or field the other side rejects or drops while relying on it. That includes changing or
 *    removing a field of any server→client message (result, roomState, snapshot, welcome) and adding a result line reason. A CFG.ONLINE.PROTOCOL bump is always a bump (it is in the probe).
 *  - set only `probe`, NO bump, when the change is strictly additive and optional, so both ends tolerate it (a new optional field the other side ignores); say why in the commit message.
 */
export const COMPAT = Object.freeze({ version: 1, probe: "48df1041b7" });

// a 53-bit string hash (cyrb53): enough to tell two levels apart, no crypto API (the Room and the browser both run this)
function hash53(text) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, "0");
}
const r1 = v => Math.round(v * 10) / 10;
const cells = grid => Array.from(grid).join("");   // a typed grid as one string (0/1 per cell)

/**
 * The static map of a built level as plain data: what the client builds itself and draws or walks on without a snapshot — walls and every other obstacle, bushes, floors, decor,
 * flowers, the two houses' zones, the spawn points, the movement and sight grids, the world trick's pieces — and the level's type. Not the level's moving state (Dad, kids, items, the trick's
 * timers) and not what only the Room decides (Dad's own grid).
 * @param {any} g a built game (createGame) @returns {any}
 */
export function levelShape(g) {
  const o = g.obstacles.map(/** @param {any} q */ q => [q.shape, q.kind ?? "", r1(q.x), r1(q.y), r1(q.w ?? 0), r1(q.h ?? 0), r1(q.r ?? 0), r1(q.sr ?? 0), q.v ?? 0, q.s ?? 0, q.move ? 1 : 0, q.sight ? 1 : 0, q.fountain ? 1 : 0]);
  const zone = /** @param {any} z */ z => (z ? [r1(z.x), r1(z.y), r1(z.w ?? 0), r1(z.h ?? 0), ...(z.exits ?? []).map(/** @param {any} e */ e => [r1(e.x), r1(e.y)])] : null);
  const T = g.trick;
  return {
    world: g.world, n: g.level, type: g.levelInfo ? g.levelInfo.type : null,
    obstacles: o, bushes: g.bushes.map(/** @param {any} b */ b => [r1(b.x), r1(b.y), r1(b.r)]),
    floors: g.floors.map(/** @param {any} f */ f => [r1(f.x), r1(f.y), r1(f.w), r1(f.h), f.kind ?? "", f.across ?? 0]),
    decor: g.decor.map(/** @param {any} d */ d => [r1(d.x), r1(d.y), r1(d.w), r1(d.h), d.kind ?? "", d.c ?? ""]),
    flowers: (g.flowers ?? []).map(/** @param {any} f */ f => [r1(f.x), r1(f.y), f.c]),
    safe: zone(g.safeZone), danger: zone(g.dangerZone),
    spawns: { small: g.spawns.small.map(/** @param {any} p */ p => [r1(p.x), r1(p.y)]), big: [r1(g.spawns.big.x), r1(g.spawns.big.y)] },
    grids: { blocked: cells(g.blocked), move: cells(g.moveGrid), see: cells(g.seeGrid) },
    trick: T ? { name: T.name, keepsOut: !!T.keepsOut, pieces: T.pieces, meta: T.meta } : null
  };
}
/** the signature of one built level: 14 hex characters (AC 5) @param {any} g */
export const levelSignature = g => hash53(JSON.stringify(levelShape(g)));
