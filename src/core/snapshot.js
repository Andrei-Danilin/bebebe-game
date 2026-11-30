// SPEC-013 (review fix M1): the snapshot of an online level — ONE module for both ends. The Room (online/src/sim.js) ENCODES a running game into the compact form it sends 20 times a second;
// the client (client/online/play.js) DECODES it onto its view game. What one side writes the other reads, so a field is added in one place (and a round-trip test, tests/online/snapshot.test.mjs,
// checks that every field the client draws survives). Compactness: positions are rounded to a tenth of a pixel, keys are short, a field at its zero is left out, and the level itself is
// not sent (a client builds it from world + n with its own core: the same generator) nor are the world trick's pieces — only its moving state. Pure: no Workers API, no client. Core module.
import { CFG } from "./config.js";

export const r1 = v => Math.round(v * 10) / 10;
export const r2 = v => Math.round(v * 100) / 100;
// a number that is usually 0: left out when it is
const opt = (o, k, v) => { if (v) o[k] = v; };

// ---------- the kids ----------
export function encodeLittle(l) {
  const o = { i: l.id, x: r1(l.x), y: r1(l.y), d: r2(l.dir), st: l.state, k: l.kind === "player" ? 1 : 0, mv: l.moving ? 1 : 0, sp: r2(l.speedFrac), w: r1(l.walk),
    dn: r1(l.downTimer), rs: r2(l.rescue), dz: r1(l.dizzy), ha: r2(l.hugAnim), iv: l.invuln > 0 ? 1 : 0, fx: [r1(l.fx.boots), r1(l.fx.cloak), r1(l.fx.shield)], ks: l.kisses, kt: l.kits, gc: l.gloveCharges };
  opt(o, "rt", r1(l.restTimer ?? 0)); opt(o, "dg", r2(l.dangerT)); opt(o, "kc", r2(l.kissCd)); opt(o, "he", l.helped ? 1 : 0);
  return o;
}
/** the discrete part of a kid (not where he is): state, timers, effects, his own stock — what the HUD and the 3D read besides the pose */
export function decodeLittle(l, s) {
  l.state = s.st; l.downTimer = s.dn; l.restTimer = s.rt ?? 0; l.rescue = s.rs; l.dizzy = s.dz; l.hugAnim = s.ha; l.invuln = s.iv ? 0.5 : 0;
  l.fx.boots = s.fx[0]; l.fx.cloak = s.fx[1]; l.fx.shield = s.fx[2];
  l.kisses = s.ks; l.kits = s.kt; l.gloveCharges = s.gc;                       // per-kid stock (H3: the hero's buttons and badges read it)
  l.dangerT = s.dg ?? 0; l.kissCd = s.kc ?? 0; l.helped = !!s.he;
}

// ---------- Dad ----------
export const encodeBig = b => ({ x: r1(b.x), y: r1(b.y), d: r2(b.dir), hp: b.hp, mhp: b.maxHp, st: b.state, mv: b.moving ? 1 : 0, w: r1(b.walk), stun: r1(b.stun), slip: r1(b.slip), sk: b.slipKind,
  bl: r1(b.blush), kd: b.kind ? 1 : 0, fl: r1(b.flash), ...(b.inside ? { in: 1 } : {}), ...(b.hugCd > 0 ? { hc: r2(b.hugCd) } : {}) });   // SPEC-062: hc — Dad's hug cooldown (the client's predicted hug asks it), left out at 0   // SPEC-051: in — inside his house during the coin rain
export function decodeBig(B, nb) {
  B.hp = nb.hp; B.maxHp = nb.mhp; B.state = nb.st; B.moving = !!nb.mv; B.stun = nb.stun; B.slip = nb.slip; B.slipKind = nb.sk; B.blush = nb.bl; B.kind = !!nb.kd; B.flash = nb.fl; B.inside = !!nb.in; B.hugCd = nb.hc ?? 0;
}

// ---------- things on the ground and in the air ----------
export const encodeItem = it => ({ id: it.id, k: it.kind, x: r1(it.x), y: r1(it.y), t: r1(it.t), lf: r1(it.life) });
export const decodeItem = it => ({ id: it.id, kind: it.k, x: it.x, y: it.y, t: it.t, life: it.lf });
export const encodeStar = s => ({ id: s.id, x: r1(s.x), y: r1(s.y), t: r1(s.t), lf: r1(s.life) });
export const decodeStar = s => ({ id: s.id, x: s.x, y: s.y, t: s.t, life: s.lf });
export const encodeKiss = k => ({ id: k.id, o: k.owner, x: r1(k.x), y: r1(k.y), dx: r2(k.dx), dy: r2(k.dy) });
export const decodeKiss = q => ({ id: q.id, owner: q.o, x: q.x, y: q.y, dx: q.dx, dy: q.dy, travel: 0 });
export const encodeShot = s => ({ id: s.id, k: s.kind, x: r1(s.x), y: r1(s.y), dx: r2(s.dx), dy: r2(s.dy), by: s.by });
export const decodeShot = q => ({ id: q.id, kind: q.k, x: q.x, y: q.y, dx: q.dx, dy: q.dy, by: q.by, t: 0, left: 0, bounces: 0, seen: true });

// ---------- the coin rain (SPEC-051) ----------
// t — seconds into the rain, ov — over, n — the coins it rained, c — the coins still lying [id, x, y, land second] (a taken coin is simply gone), g — each slot's collected worth in slot order.
// A snapshot of a level that is not in its rain has none. The client's view game gets `g.rain` of the same shape as the core's (coins have no owner there: nothing reads it)
export const encodeRain = (rain, game) => ({ t: r2(rain.t), ov: rain.over ? 1 : 0, n: rain.count, c: rain.coins.filter(c => !c.by).map(c => [c.id, r1(c.x), r1(c.y), r2(c.land)]), g: game.littles.map(l => rain.got[l.slot] ?? 0) });
export function decodeRain(g, rs) {
  if (!rs) { g.rain = null; return; }
  const got = {};
  g.littles.forEach((l, i) => { got[l.slot] = rs.g[i] ?? 0; });
  g.rain = { t: rs.t, over: !!rs.ov, count: rs.n, seq: rs.n, radius: {}, got, coins: rs.c.map(c => ({ id: c[0], x: c[1], y: c[2], land: c[3], slot: "", by: "" })) };
}

// ---------- the world trick's moving state ----------
// puddles — who is wet; sprinklers — each head's phase; the truck — where it is; the bell — its phase and the rings; the waves — up and how far; the footprints — the prints made since the
// last snapshot of this game (the client keeps them and lets them age out like the core does: a whole trail would not fit). fz / mk: the freeze level and Dad's mark
export function encodeTrick(T) {
  const st = T.st ?? {};
  let o = {};
  if (T.name === "puddles") o = { wet: st.wet, loud: st.loud, bw: st.bigWet ? 1 : 0 };
  else if (T.name === "sprinklers") o = { ph: st.ph };
  else if (T.name === "truck") o = { x: r1(st.x), y: r1(st.y), dir: r2(st.dir), h: st.horizontal ? 1 : 0, sp: st.stopped ? 1 : 0 };
  else if (T.name === "bell") o = { ph: st.ph, rings: st.rings };
  else if (T.name === "waves") o = { up: st.up ? 1 : 0, k: r2(st.k ?? 0) };
  else if (T.name === "footprints") {
    const since = T.printSince ?? -1, fresh = (st.prints ?? []).filter(p => p.t > since);   // (T.printSince: the Room's own mark on the trick object, memory of the last print sent)
    if (fresh.length) T.printSince = fresh[fresh.length - 1].t;
    o = { p: fresh.map(p => [r1(p.x), r1(p.y), r2(p.t), p.id, r2(p.dir), p.side]) };
  }
  return { n: T.name, t: r1(T.t), st: o, fz: T.fx?.freeze ?? 0, mk: T.fx?.mark ?? "" };
}
/** the trick of the view game takes the moving state of a snapshot's `trick` */
export function decodeTrick(T, ts) {
  const o = ts.st || {};
  T.t = ts.t; T.fx.freeze = ts.fz; T.fx.mark = ts.mk;
  if (ts.n === "puddles") { T.st.wet = o.wet ?? {}; T.st.loud = o.loud ?? {}; T.st.bigWet = !!o.bw; }
  else if (ts.n === "sprinklers") T.st.ph = o.ph ?? T.st.ph;
  else if (ts.n === "truck") Object.assign(T.st, { x: o.x, y: o.y, dir: o.dir, horizontal: !!o.h, stopped: !!o.sp });
  else if (ts.n === "bell") { T.st.ph = o.ph; T.st.rings = o.rings; }
  else if (ts.n === "waves") { T.st.up = !!o.up; T.st.k = o.k; }
  else if (ts.n === "footprints") {                       // the prints made since the last snapshot join the trail; the old ones age out like the core's
    const life = CFG.TRICKS.footprints.life, list = T.st.prints ?? (T.st.prints = []);
    for (const p of o.p ?? []) list.push({ x: p[0], y: p[1], t: p[2], id: p[3], dir: p[4], side: p[5] });
    while (list.length && T.t - list[0].t > life) list.shift();
  }
}

// ---------- the whole picture ----------
/** the common part of a snapshot (the Room adds each client's ackSeq); events are made by the Room (online/sim.js drainEvents) */
export function encodeSnapshot(game, tick, events, lost = 0) {
  const s = game.stats;
  return { type: "snapshot", tick, littles: game.littles.map(encodeLittle), big: encodeBig(game.big), items: game.items.map(encodeItem), stars: game.bonusStars.map(encodeStar),
    kisses: game.kisses.map(encodeKiss), shots: game.shots.map(encodeShot),
    hud: { t: r1(s.time), hugs: s.hugs, hp: game.big.hp, mhp: game.big.maxHp, ph: game.phase },
    ...(game.trick ? { trick: encodeTrick(game.trick) } : {}), ...(game.rain ? { rain: encodeRain(game.rain, game) } : {}), events, ...(lost ? { lost } : {}) };
}
/** the hud part of a snapshot onto the view game */
export function decodeHud(g, hud) {
  g.stats.time = hud.t; g.stats.hugs = hud.hugs; g.phase = hud.ph;
  g.pendingWin = hud.ph === "play" ? 0 : 1;
}
