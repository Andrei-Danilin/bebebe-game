// SPEC-062: the pickup and hug rules the online client also asks. The core's steps (rules.js, rain.js) and the client's prediction (client/online/predicted.js: a kid's own pickup and hug shown at
// once, ahead of the Room) call these same functions — ONE definition of each radius and condition, so they can never differ. A leaf over the config, the map rules and the active game. Core module.
import { CFG } from "./config.js";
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
