// SPEC-078: the accessories' rewards on the client — what the album's and the Book's strips show (`rewardItems` of the core, the art names of their pictures), the red dot of a new reward (the same mechanism as the album's: a date
// text in the save, seen.wardrobeAt, against the date the newest reward was earned: the core's `newestReward`), and "Try it on" (wear the item, open the wardrobe on its row). Client module.
import { progress } from "../core/economy.js";
import { newestReward, rewardEarned, rewardGift, rewardUsable } from "../core/progress-rules.js";
import { DAD_EXTRAS, EXTRAS, rewardItems } from "../core/wardrobe.js";
import { skinSel } from "./outfits.js";
import { extraArtName } from "./art.js";
import { entitlement } from "./entitlement.js";
import { markSeen, seenAt } from "./progress.js";

/** the items a reward `from` ("page:<world>" | "secrets:<n>") gives; `earned`: this progress has earned it (from its finds and secrets: the same state the grant works from); `usable`: this device may wear it
 * (SPEC-083: not an accessory of a paid world without the Full game); `gift`: earned, but only the Full game opens it (the strips draw 🎁) */
export function rewardOf(from) {
  const earned = rewardEarned(progress, from), usable = rewardUsable(progress, from, entitlement());
  return { items: rewardItems(from), earned, usable, gift: earned && !usable && rewardGift(from, entitlement()) };
}
/** the sprites the wardrobe shows now: what each kid and Dad wear or try on (asked a screen ahead, so no picture pops in) */
export const wardrobeArt = () => [...["p1", "p2"].map(k => EXTRAS[skinSel[k].extra]), DAD_EXTRAS[skinSel.dadExtra]].filter(q => q.from !== "free").map(q => extraArtName(q.id));
/** an accessory has been earned since the wardrobe was last opened (the red dot on the Character button and the Wardrobe tab) */
const newestWearable = () => newestReward(progress, entitlement());   // (SPEC-083: what this device cannot wear is no news)
export const rewardDot = () => newestWearable() > seenAt("wardrobeAt");
/** the wardrobe opens (flow.js setShopTab / openShop): the new rewards are seen (saved) — at the latest date of them, so a find dated ahead by a fast clock cannot keep the dot alive */
export function openedWardrobe() {
  if (rewardDot()) markSeen("wardrobeAt", Math.max(Date.now(), newestWearable()));
}
