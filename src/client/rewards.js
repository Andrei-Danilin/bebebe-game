// SPEC-078: the accessories' rewards on the client — what the album's and the Book's strips show (`rewardItems` of the core, the art names of their pictures), the red dot of a new reward (the same mechanism as the album's: a date
// text in the save, seen.wardrobeAt, against the dates the rewards were earned: the core's `rewardsSince`), and "Try it on" (wear the item, open the wardrobe on its row). Client module.
import { progress } from "../core/economy.js";
import { rewardEarned, rewardGift, rewardsSince, rewardUsable } from "../core/progress-rules.js";
import { DAD_EXTRAS, EXTRA_SLOTS, EXTRAS, rewardItems } from "../core/wardrobe.js";
import { L, lang } from "../i18n.js";
import { skinSel, wearExtra } from "./outfits.js";
import { extraArtName } from "./art.js";
import { entitlement } from "./entitlement.js";
import { markSeen, seenAt } from "./progress.js";
import { ui } from "./state.js";

/** the items a reward `from` ("page:<world>" | "secrets:<n>") gives; `earned`: this progress has earned it (from its finds and secrets: the same state the grant works from); `usable`: this device may wear it
 * (SPEC-083: not an accessory of a paid world without the Full game); `gift`: only the Full game opens it, earned or not (the strips draw 🎁, as the wardrobe does) */
export function rewardOf(from) {
  const ent = entitlement();
  return { items: rewardItems(from), earned: rewardEarned(progress, from), usable: rewardUsable(progress, from, ent), gift: rewardGift(from, ent) };
}
/** the sprites the wardrobe shows now: what each kid and Dad wear or try on (asked a screen ahead, so no picture pops in) */
export const wardrobeArt = () => [...["p1", "p2"].map(k => EXTRAS[skinSel[k].extra]), DAD_EXTRAS[skinSel.dadExtra]].filter(q => q.from !== "free").map(q => extraArtName(q.id));
/** the accessories earned since the wardrobe was last opened, the newest first (SPEC-083: what this device cannot wear is no news) */
const newlyEarned = () => rewardsSince(progress, seenAt("wardrobeAt"), entitlement());
/** an accessory has been earned since the wardrobe was last opened (the red dot on the Character button and the Wardrobe tab) */
export const rewardDot = () => newlyEarned().length > 0;
/** the wardrobe opens (menus.js setShopTab / openShop): the new rewards are listed for the badges (SPEC-119), the newest is tried on as the album's "Try it on" does, and all are seen (saved) — at the latest date of them,
 * so a find dated ahead by a fast clock cannot keep the dot alive; a later opening of the tab while the shop stays open finds nothing new and leaves the list */
export function openedWardrobe() {
  const fresh = newlyEarned();
  if (!fresh.length) return;
  const [newest] = fresh;
  ui.newItems = fresh;
  wearExtra(newest.slot, newest.idx);
  markSeen("wardrobeAt", Math.max(Date.now(), newest.at));
}
/** the newest new accessory ({ slot, idx, at }) of a wardrobe column ("p1", "p2", "big"), undefined when it has none */
export const newItemOf = key => ui.newItems.find(n => n.slot === (key === "big" ? "dadExtra" : "extra"));
/** the badge text of a wardrobe column ("p1", "p2", "big"): "★ New: <the newest new accessory of its kind>", null when it has none */
export function newBadge(key) {
  const q = newItemOf(key);
  return q ? L().wardrobeNew(EXTRA_SLOTS[q.slot][q.idx].name[lang]) : null;
}
