// SPEC-078: the accessories' rewards on the client — what the album's and the Book's strips show (`rewardItems` of the core, the art names of their pictures), the red dot of a new reward (the same mechanism as the album's: a date
// text in the save, seen.wardrobeAt, against the date the newest reward was earned: the core's `newestReward`), and "Try it on" (wear the item, open the wardrobe on its row). Client module.
import { progress } from "../core/economy.js";
import { newestReward, rewardEarned } from "../core/progress-rules.js";
import { DAD_EXTRAS, EXTRAS, rewardItems } from "../core/wardrobe.js";
import { skinSel } from "./outfits.js";
import { saveProgress } from "./progress.js";

/** the art name of an accessory's sprite */
export const extraArtName = id => "extra_" + id;
/** the items a reward `from` ("page:<world>" | "secrets:<n>") gives, and whether this progress has earned it (from its finds and secrets: the same state the grant works from) */
export const rewardOf = from => ({ items: rewardItems(from), earned: rewardEarned(progress, from) });
/** the sprites of these items */
export const rewardArt = items => items.map(it => extraArtName(it.id));
/** the sprites the wardrobe shows now: what each kid and Dad wear or try on (asked a screen ahead, so no picture pops in) */
export const wardrobeArt = () => [...["p1", "p2"].map(k => EXTRAS[skinSel[k].extra]), DAD_EXTRAS[skinSel.dadExtra]].filter(q => q.from !== "free").map(q => extraArtName(q.id));
/** an accessory has been earned since the wardrobe was last opened (the red dot on the Character button and the Wardrobe tab) */
export function rewardDot() {
  const seen = progress.seen.wardrobeAt ? Date.parse(String(progress.seen.wardrobeAt)) : 0;
  return newestReward(progress) > seen;
}
/** the wardrobe opens (flow.js setShopTab / openShop): the new rewards are seen (saved) */
export function openedWardrobe() {
  if (rewardDot()) { progress.seen.wardrobeAt = new Date().toISOString(); saveProgress(); }
}
