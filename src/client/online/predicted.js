// SPEC-062 AC 5 / 6 (client): what a kid does on his own screen shows at once, ahead of the Room — his own pickups (a bonus star, an item, a rain coin) and his own hug.
// The world the picture shows is the Room's, drawn from the past (interp.js: the others, the stars, the items and Dad are INTERP_MS + half a round trip old), so a thing the predicted hero
// touches is still there in it. Here the client:
//   - hides it at once and plays this kid's pop, burst and sound (the same pickup check as the core: core/pickup.js, no copy of a radius);
//   - drops the Room's later effects of the same pickup (they carry its key, `pk`: "star#12") so nothing plays twice for this kid — the other kids' effects play as always;
//   - puts the thing back, without a sound, when the Room has not given it to him within CFG.ONLINE.PICK_CONFIRM_MS (someone else was first, or a correction moved him) — and counts it;
//   - a hug: when the hero meets the Dad that is drawn from behind and the core's hug rule allows it (hugContact / hugReady), starts his hug animation and the hug sound; the Room's hearts,
//     Dad's shock and the pop still come from the Room; no hug of the Room within PICK_CONFIRM_MS: the animation stops and the cooldown is given back.
// Coins and the economy are never predicted: they come only from the Room's events (play.js applies them). No drawing here. Client module.
import { CFG } from "../../core/config.js";
import { hugContact, hugReady, pickKey, pickupKind, pickupSound, touchesItem, touchesStar } from "../../core/pickup.js";
import { statsCount } from "./netstats.js";

/** @typedef {{ at: number, confirmed: boolean, lost: boolean, refused: boolean, seen: number, goneAt: number }} Pick */
export const predicted = {
  picks: /** @type {Map<string, Pick>} */ (new Map()),
  hug: /** @type {null | { at: number, confirmed: boolean }} */ (null),
  hugCd: 0,                                                    // the hero's own hug cooldown as the client knows it (the core's hug sets 1.5 + HUG_ANIM; counted down here)
  serverHug: 0                                                 // the hugAnim of the hero in the newest snapshot: > 0 = the Room's own hug is on
};
export function resetPredicted() { predicted.picks = new Map(); predicted.hug = null; predicted.hugCd = 0; predicted.serverHug = 0; }

// the effects the core makes for a pickup (rules.js, rain.js), for this kid only, with the same pk as the Room's
function playPick(g, hero, kind, o) {
  const pk = pickKey(kind, o.id), push = e => { if (g.fx) g.fx.push({ ...e, pk }); };
  if (kind === "star") {
    push({ type: "pop", key: null, args: ["+" + CFG.STAR_COINS], x: o.x, y: o.y - 30, color: "#fde047" });
    push({ type: "burst", kind: "star", x: o.x, y: o.y, n: 16, color: "#fde047" });
    push({ type: "sfx", name: "star", slot: hero.slot });
  } else if (kind === "coin") {
    push({ type: "pop", key: null, args: ["+" + CFG.RAIN.VALUE], x: o.x, y: o.y - 30, color: CFG.RAIN.COLOR });
    push({ type: "burst", kind: "star", x: o.x, y: o.y, n: CFG.RAIN.BURST, color: CFG.RAIN.COLOR });
    push({ type: "sfx", name: "coin", slot: hero.slot });
  } else {
    push({ type: "pop", key: "items", args: [o.kind], x: hero.x, y: hero.y - 40, color: "#c4b5fd" });
    push({ type: "burst", kind: "star", x: hero.x, y: hero.y, n: 10, color: "#fde047" });
    push({ type: "sfx", name: pickupSound(o.kind), slot: hero.slot });
  }
}
/**
 * Every frame, right after the sampled picture (stars, items, rain coins) was put on the view game `g`: hide what the hero picked up (at `pos`, his predicted place — not where the screen
 * still draws him), play it, put back what the Room did not confirm in time. `now` ms; `hero` carries his slot and state.
 */
export function applyPickups(g, hero, pos, now) {
  const at = { ...hero, x: pos.x, y: pos.y };
  const lists = /** @type {[string, any[] | null, (l: any, o: any) => boolean, ((o: any) => boolean) | null][]} */ ([
    ["star", g.bonusStars, touchesStar, null], ["item", g.items, touchesItem, o => pickupKind(o.kind)], ["coin", g.rain ? g.rain.coins : null, (l, c) => g.rain.t >= c.land && touchesStar(l, c), null]]);
  for (const [kind, list, touches, eligible] of lists) {
    if (!list) continue;
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i], key = pickKey(kind, o.id);
      let p = predicted.picks.get(key);
      if (!p) {
        if ((eligible && !eligible(o)) || !touches(at, o)) continue;
        p = { at: now, confirmed: false, lost: false, refused: false, seen: now, goneAt: 0 };
        predicted.picks.set(key, p);
        statsCount("pick");
        playPick(g, hero, kind, o);
      }
      p.seen = now;
      if (p.refused) continue;                              // put back already: shown, and not predicted again while he stands on it
      if (p.lost || (!p.confirmed && now - p.at > CFG.ONLINE.PICK_CONFIRM_MS)) { p.refused = true; statsCount("pickUndone"); continue; }   // the Room did not give it to him
      list.splice(i, 1);                                    // hidden: the picture still shows it for a moment (it is drawn from the past)
    }
  }
  // what the picture no longer shows is over; the entry stays a moment longer so a late effect of the Room is still recognised
  for (const [key, p] of predicted.picks) {
    if (p.seen === now) continue;
    if (!p.goneAt) p.goneAt = now;
    if (now - p.goneAt > CFG.ONLINE.PICK_CONFIRM_MS * 2) predicted.picks.delete(key);
  }
}
/**
 * The effects of a snapshot, before they go to the game's queue: those of a pickup or hug this client already played are dropped (`mine` = this kid's slot, "p1"…). A pickup the Room gave to
 * another kid is not ours: it is marked lost and the thing goes back. → the events to play
 */
export function filterEvents(events, mine) {
  const mineKeys = new Set(), otherKeys = new Set();
  for (const e of events) if (e.type === "sfx" && e.pk) (e.slot === mine ? mineKeys : otherKeys).add(e.pk);
  const out = [];
  for (const e of events) {
    const k = e.pk;
    if (k && mineKeys.has(k)) {
      const p = predicted.picks.get(k);
      if (p && !p.refused) { p.confirmed = true; continue; }               // played already
      if (k.startsWith("hug#") && predicted.hug) { predicted.hug.confirmed = true; if (e.type === "sfx") continue; }   // the sound was played ahead; the Room's pop and hearts play
    } else if (k && otherKeys.has(k)) { const p = predicted.picks.get(k); if (p && !p.confirmed) p.lost = true; }
    out.push(e);
  }
  return out;
}

// ---------- the hug ----------
/** is the hero touching Dad's back on his screen (`shownBig`: the Dad that is drawn) and may he hug by the core's rule? Runs under the view game (withGame / the active game) */
export const hugTouch = (hero, pos, shownBig) => predicted.hugCd <= 0 && hugReady(hero) && hugContact({ ...hero, x: pos.x, y: pos.y }, shownBig);
/**
 * Every frame (the view game is the active game): the hero's hug begins on his screen at once when he meets the drawn Dad from behind; it stops again when the Room has not confirmed it in time.
 * → true while a predicted hug the Room has not confirmed yet is showing (play.js keeps the hero on Dad's back meanwhile)
 */
export function applyHug(g, hero, pos, now, dt) {
  predicted.hugCd = Math.max(0, predicted.hugCd - dt);
  const h = predicted.hug;
  if (h) {
    if (h.confirmed || predicted.serverHug > 0) { predicted.hug = null; return false; }   // the Room's own hug is on: its picture takes over
    if (now - h.at > CFG.ONLINE.PICK_CONFIRM_MS) {          // no hug of the Room: nothing happened (the cooldown comes back)
      predicted.hug = null; predicted.hugCd = 0; hero.hugAnim = 0;
      statsCount("hugUndone");
      return false;
    }
    hero.hugAnim = Math.max(hero.hugAnim, CFG.HUG_ANIM - (now - h.at) / 1000);
    return true;
  }
  if (hugTouch(hero, pos, g.big)) {
    predicted.hug = { at: now, confirmed: false };
    predicted.hugCd = 1.5 + CFG.HUG_ANIM;
    hero.hugAnim = CFG.HUG_ANIM;
    statsCount("hug");
    if (g.fx) g.fx.push({ type: "sfx", name: "hug", slot: hero.slot, pk: pickKey("hug", hero.id) });
    return true;
  }
  return false;
}
