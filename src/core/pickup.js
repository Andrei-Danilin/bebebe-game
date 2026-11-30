// SPEC-062: the pickup and hug rules the online client also asks. The core's steps (rules.js, rain.js) and the client's prediction (client/online/predicted.js: a kid's own pickup and hug shown at
// once, ahead of the Room) call these same functions — ONE definition of each radius and condition, so they can never differ. A leaf over the config, the map rules and the active game. Core module.
import { CFG } from "./config.js";
import { emit } from "./events.js";
import { angDiff, dist } from "./util.js";
import { WORLD_KINDS } from "./worlditems.js";
import { canAct } from "./world.js";
import { G } from "./active.js";

/** the key of a pickup in the effects it makes: "star#12", "item#3", "coin#7" — the client that showed the pickup ahead of the Room does not play those effects a second time */
export const pickKey = (kind, id) => kind + "#" + id;
/** does kid l pick up the bonus star s (or a rain coin: the same radius) */
export const touchesStar = (l, s) => l.kind === "player" && canAct(l) && dist(l, s) < l.r + CFG.STAR_PICK;
/** an item kind a kid picks up by walking over it (boots, cloak, shield): not the banana (Dad's trap) and not the world's own items */
export const pickupKind = kind => kind !== "banana" && !WORLD_KINDS.includes(kind);
/** does kid l pick up the item it (of a pickupKind) */
export const touchesItem = (l, it) => l.state === "ok" && l.hugAnim <= 0 && dist(l, it) < l.r + CFG.ITEM_PICK;
/** the sound of picking up an item (the shield is a plain pickup) */
export const pickupSound = kind => (kind === "boots" ? "boots" : kind === "cloak" ? "cloak" : "pickup");
/**
 * The effects of a pickup, ONE definition for the core's steps (rules.js, rain.js: emitPickup) and the online client's prediction (predicted.js): [[type, data], …] — the text, the burst and
 * the sound, all carrying the pickup's key. kind "star" | "coin" | "item"; o the thing; l the kid (his place is where an item's effects appear)
 * @param {string} kind @param {any} o @param {any} l @returns {[string, any][]}
 */
export function pickupEffects(kind, o, l) {
  const pk = pickKey(kind, o.id), R = CFG.RAIN;
  if (kind === "star") return [["pop", { key: null, args: ["+" + CFG.STAR_COINS], x: o.x, y: o.y - 30, color: "#fde047", pk }], ["burst", { kind: "star", x: o.x, y: o.y, n: 16, color: "#fde047", pk }], ["sfx", { name: "star", slot: l.slot, pk }]];
  if (kind === "coin") return [["pop", { key: null, args: ["+" + R.VALUE], x: o.x, y: o.y - 30, color: R.COLOR, pk }], ["burst", { kind: "star", x: o.x, y: o.y, n: R.BURST, color: R.COLOR, pk }], ["sfx", { name: "coin", slot: l.slot, pk }]];
  return [["pop", { key: "items", args: [o.kind], x: l.x, y: l.y - 40, color: "#c4b5fd", pk }], ["burst", { kind: "star", x: l.x, y: l.y, n: 10, color: "#fde047", pk }], ["sfx", { name: pickupSound(o.kind), slot: l.slot, pk }]];   // SPEC-047: the shield is a plain pickup
}
/** the core's own pickup: the same effects, into the effect queue */
export function emitPickup(kind, o, l) { for (const [type, data] of pickupEffects(kind, o, l)) emit(type, data); }
/** the sound of a hug: with a glove (power over 1) the mega one */
export const hugSound = power => (power > 1 ? "hug_mega" : "hug");

// SPEC-062: kid l touches Dad from behind — the geometry of a hug: within reach of Dad as he stands at `p` ({ x, y, dir }; default: where he is), and behind him (or Dad lies after a banana).
// The online client asks it with the Dad it draws (predicted hug); the Room asks it with the Dad as the kid saw him (lag compensation, G.rewind)
/** @param {any} l @param {{ x: number, y: number, dir: number }} [p] */
export function hugContact(l, p = G.big) {
  const dx = l.x - p.x, dy = l.y - p.y;
  if (Math.hypot(dx, dy) > G.big.r + l.r + 4) return false;
  return angDiff(p.dir, Math.atan2(dy, dx)) > CFG.BEHIND_ANGLE || G.big.slip > 0;
}
/** is kid l able to hug now (the cooldowns, Dad not in his shock) — the other half of the hug rule; `wants` (a player, or a bot who decided to) is the caller's */
export const hugReady = l => canAct(l) && G.big.hugCd <= 0 && l.hugCd <= 0 && G.big.stun <= 0;
