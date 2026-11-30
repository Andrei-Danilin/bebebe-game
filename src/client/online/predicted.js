// SPEC-062 AC 5 / 6 (client): what a kid does on his own screen shows at once, ahead of the Room — his own pickups (a bonus star, an item, a rain coin) and his own hug.
// The world the picture shows is the Room's, drawn from the past (interp.js: the others, the stars, the items and Dad are INTERP_MS + half a round trip old), so a thing the predicted hero
// touches is still there in it. Here the client:
//   - hides it at once and plays this kid's pop, burst and sound (the same pickup check and the same effects as the core: core/pickup.js, no copy of a radius, a colour or a sound name);
//   - drops the Room's later effects of the same pickup (they carry its key, `pk`: "star#12") so nothing plays twice for this kid — the other kids' effects play as always;
//   - puts the thing back, without a sound, when the Room has not given it to him after confirmMs(ping) — at least CFG.ONLINE.PICK_CONFIRM_MS, and long enough for his ping, two snapshots and a margin —
//     AND the newest snapshot still shows it (a thing that is gone from it was taken by somebody); counts it. A confirmation that comes late hides it again and plays nothing;
//   - a hug: when the hero meets the Dad that is drawn from behind and the core's hug rule allows it (hugContact / hugReady; Dad's cooldown comes in the snapshot), starts his hug animation and the
//     sound of the hug (hugPower: the mega one with a glove); the Room's hearts, Dad's shock and the pop still come from the Room; no hug of the Room in time: the animation stops, the cooldown is given
//     back, and the hug is not tried again until he has moved off Dad (no hug flashing on and off while he leans on him).
// Coins and the economy are never predicted: they come only from the Room's events (play.js applies them). No drawing here. Client module.
import { CFG } from "../../core/config.js";
import { hugContact, hugReady, hugSound, pickKey, pickupEffects, pickupKind, touchesItem, touchesStar } from "../../core/pickup.js";
import { hugPower } from "../../core/rules.js";
import { statsCount } from "./netstats.js";

/** @typedef {{ at: number, confirmed: boolean, lost: boolean, refused: boolean, seen: number, goneAt: number, sound: string }} Pick */
export const predicted = {
  picks: /** @type {Map<string, Pick>} */ (new Map()),
  hug: /** @type {null | { at: number, confirmed: boolean, sound: string }} */ (null),
  undoneHug: /** @type {null | { at: number, sound: string }} */ (null),   // a hug the animation of which was stopped for want of the Room's word: if the word comes late, its sound is not played again
  blocked: false,                                              // after an undone hug: not tried again until the hero is off Dad's back
  hugCd: 0,                                                    // the hero's own hug cooldown as the client knows it (the core's hug sets HUG_CD + HUG_ANIM; counted down here, also set when a hug of the Room's arrives)
  serverHug: 0                                                 // the hugAnim of the hero in the newest snapshot: > 0 = the Room's own hug is on
};
export function resetPredicted() { predicted.picks = new Map(); predicted.hug = null; predicted.undoneHug = null; predicted.blocked = false; predicted.hugCd = 0; predicted.serverHug = 0; }

/** how long the client waits for the Room's word on a pickup or a hug: never under PICK_CONFIRM_MS, and not under his ping + two snapshot gaps + a margin (the word cannot come sooner) */
export const confirmMs = ping => Math.max(CFG.ONLINE.PICK_CONFIRM_MS, (ping ?? 0) + 2 * 1000 / CFG.ONLINE.SNAP_HZ + CFG.ONLINE.CONFIRM_MARGIN_MS);
let keysOf = /** @type {any} */ (null), keysCache = /** @type {Set<string>} */ (new Set());
/** the keys ("star#12", "item#3", "coin#7") of what the newest snapshot of the Room shows on the ground (cached per snapshot) */
export function latestKeys(snap) {
  if (snap === keysOf) return keysCache;
  keysOf = snap; keysCache = new Set();
  if (!snap) return keysCache;
  for (const s of snap.stars ?? []) keysCache.add(pickKey("star", s.id));
  for (const it of snap.items ?? []) keysCache.add(pickKey("item", it.id));
  for (const c of snap.rain?.c ?? []) keysCache.add(pickKey("coin", c[0]));
  return keysCache;
}
// the hero stands at `pos` (where the Room will have him), not where the screen still draws him, while `fn` asks the rules (no object made per frame)
function at(hero, pos, fn) {
  const x = hero.x, y = hero.y;
  hero.x = pos.x; hero.y = pos.y;
  try { return fn(); } finally { hero.x = x; hero.y = y; }
}
/**
 * Every frame, right after the sampled picture (stars, items, rain coins) was put on the view game `g`: hide what the hero picked up (at `pos`, his predicted place), play it, put back what the Room
 * did not confirm in time. `now` ms; `ctx` = { win: confirmMs(ping), latest: latestKeys(newest snapshot) }.
 */
export function applyPickups(g, hero, pos, now, ctx = { win: confirmMs(null), latest: new Set() }) {
  const lists = /** @type {[string, any[] | null, (l: any, o: any) => boolean, ((o: any) => boolean) | null][]} */ ([
    ["star", g.bonusStars, touchesStar, null], ["item", g.items, touchesItem, o => pickupKind(o.kind)], ["coin", g.rain ? g.rain.coins : null, (l, c) => g.rain.t >= c.land && touchesStar(l, c), null]]);
  for (const [kind, list, touches, eligible] of lists) {
    if (!list) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i], key = pickKey(kind, o.id);
      let p = predicted.picks.get(key);
      if (!p) {
        if ((eligible && !eligible(o)) || !at(hero, pos, () => touches(hero, o))) continue;
        const fx = at(hero, pos, () => pickupEffects(kind, o, hero));
        p = { at: now, confirmed: false, lost: false, refused: false, seen: now, goneAt: 0, sound: fx.find(e => e[0] === "sfx")?.[1].name ?? "" };
        predicted.picks.set(key, p);
        statsCount("pick");
        if (g.fx) for (const [type, data] of fx) g.fx.push({ type, ...data });
      }
      p.seen = now;
      if (p.refused) continue;                              // put back already: shown, and not predicted again while he stands on it
      // not given to him: another kid was first (the Room's sound was his), or no word of the Room after the window while its newest snapshot still shows the thing
      if (p.lost || (!p.confirmed && now - p.at > ctx.win && ctx.latest.has(key))) { p.refused = true; statsCount("pickUndone"); continue; }
      list.splice(i, 1);                                    // hidden: the picture still shows it for a moment (it is drawn from the past)
    }
  }
  // what the picture no longer shows is over; the entry stays a moment longer so a late effect of the Room is still recognised
  for (const [key, p] of predicted.picks) {
    if (p.seen === now) continue;
    if (!p.goneAt) p.goneAt = now;
    if (now - p.goneAt > ctx.win * 2) predicted.picks.delete(key);
  }
}
/**
 * The effects of a snapshot, before they go to the game's queue: those of a pickup or hug this client already played are dropped (`mine` = this kid's slot, "p1"…; `now` ms). A pickup the Room gave to
 * another kid is not ours: it is marked lost and the thing goes back. The Room's sound is dropped only when it is the sound that was played (a hug with a glove that the client did not know of plays
 * the Room's). A word that comes late (after the thing was put back, or the hug animation stopped) is still the Room's confirmation: the thing is hidden again, nothing plays twice. → the events to play
 */
export function filterEvents(events, mine, now = 0, win = confirmMs(null)) {
  const mineKeys = new Map(), otherKeys = new Set();
  for (const e of events) if (e.type === "sfx" && e.pk) { if (e.slot === mine) mineKeys.set(e.pk, e.name); else otherKeys.add(e.pk); }
  const out = [];
  for (const e of events) {
    const k = e.pk;
    if (k && mineKeys.has(k)) {
      const p = predicted.picks.get(k);
      if (p) {
        if (p.refused) { p.refused = false; statsCount("pickUndone", -1); }   // late: he had it after all — hidden again
        p.confirmed = true;
        if (e.type !== "sfx" || e.name === p.sound) continue;                  // played already (a sound of another name is the Room's to play)
      } else if (k.startsWith("hug#")) {
        predicted.hugCd = Math.max(predicted.hugCd, CFG.HUG_CD + CFG.HUG_ANIM);   // the Room's hug of this kid: his cooldown runs from now whether or not the client began it
        const h = predicted.hug, late = predicted.undoneHug;
        if (h) { h.confirmed = true; if (e.type === "sfx" && e.name === h.sound) continue; }
        else if (late && now - late.at < CFG.ONLINE.LATE_WORD_MUL * win && e.type === "sfx") { predicted.undoneHug = null; statsCount("hugUndone", -1); if (e.name === late.sound) continue; }
      }
    } else if (k && otherKeys.has(k)) { const p = predicted.picks.get(k); if (p && !p.confirmed) p.lost = true; }
    out.push(e);
  }
  return out;
}

// ---------- the hug ----------
/** is the hero touching Dad's back on his screen (`shownBig`: the Dad that is drawn) and may he hug by the core's rule? Runs under the view game (the active game) */
export const hugTouch = (hero, pos, shownBig) => predicted.hugCd <= 0 && at(hero, pos, () => hugReady(hero) && hugContact(hero, shownBig));
/**
 * Every frame (the view game is the active game): the hero's hug begins on his screen at once when he meets the drawn Dad from behind; it stops again when the Room has not confirmed it in time
 * (`win`: confirmMs). → true while a predicted hug the Room has not confirmed yet is showing (play.js keeps the hero on Dad's back meanwhile)
 */
export function applyHug(g, hero, pos, now, dt, win = confirmMs(null)) {
  predicted.hugCd = Math.max(0, predicted.hugCd - dt);
  const h = predicted.hug;
  if (h) {
    if (h.confirmed || predicted.serverHug > 0) { predicted.hug = null; return false; }   // the Room's own hug is on: its picture takes over
    if (now - h.at > win) {                                  // no hug of the Room: nothing happened (the cooldown comes back; no new try until he is off Dad)
      predicted.hug = null; predicted.hugCd = 0; hero.hugAnim = 0; predicted.blocked = true;
      predicted.undoneHug = { at: now, sound: h.sound };
      statsCount("hugUndone");
      return false;
    }
    hero.hugAnim = Math.max(hero.hugAnim, CFG.HUG_ANIM - (now - h.at) / 1000);
    return true;
  }
  if (predicted.blocked) { if (!at(hero, pos, () => hugContact(hero, g.big))) { predicted.blocked = false; predicted.undoneHug = null; } return false; }   // (off Dad: a hug of the Room's from now on is a new one, whose sound plays)
  if (hugTouch(hero, pos, g.big)) {
    const sound = hugSound(hugPower(hero));
    predicted.hug = { at: now, confirmed: false, sound };
    predicted.hugCd = CFG.HUG_CD + CFG.HUG_ANIM;
    hero.hugAnim = CFG.HUG_ANIM;
    statsCount("hug");
    if (g.fx) g.fx.push({ type: "sfx", name: sound, slot: hero.slot, pk: pickKey("hug", hero.id) });
    return true;
  }
  return false;
}
