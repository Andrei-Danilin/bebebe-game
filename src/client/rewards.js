// SPEC-078: the accessories' rewards on the client — what the album's and the Book's strips show (`rewardItems` of the core, the art names of their pictures), the red dot of a new reward (the same mechanism as the album's: a date
// text in the save, seen.wardrobeAt, against the dates the rewards were earned: the core's `rewardsSince`), and "Try it on" (wear the item, open the wardrobe on its row). Client module.
import { progress } from "../core/economy.js";
import { rewardEarned, rewardGift, rewardsSince, rewardUsable } from "../core/progress-rules.js";
import { DAD_EXTRAS, EXTRAS, rewardItems } from "../core/wardrobe.js";
import { skinSel, wearExtra } from "./outfits.js";
import { extraArtName } from "./art.js";
import { entitlement } from "./entitlement.js";
import { markSeen, seenAt } from "./progress.js";
import { screenChanged, ui } from "./state.js";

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
/** the wardrobe opens (menus.js setShopTab / openShop): the new rewards are listed for the "New in the wardrobe!" card (SPEC-120: `ui.newItems`, the newest first, the card is open while it holds any) and all are seen (saved) — at the
 * latest date of them, so a find dated ahead by a fast clock cannot keep the dot alive; a later opening of the tab finds nothing new */
export function openedWardrobe() {
  const fresh = newlyEarned();
  if (!fresh.length) return;
  ui.newItems = fresh;
  markSeen("wardrobeAt", Math.max(Date.now(), fresh[0].at));
}
/** the card's OK, ✕, Back and a tap beside it: it closes, what is worn stays */
export function closeNewItems() { ui.newItems = []; screenChanged(); }
/** the card's "Try it on": the newest item is put on (as the album's button does) and the card closes */
export function tryNewItems() {
  const [newest] = ui.newItems;
  if (!newest) return;
  closeNewItems();
  wearExtra(newest.slot, newest.idx);
}
