// SPEC-109 (решение детей, 2026-12-19): the contest of a level — what the kids' actions pay, who wins the two badges, the rows of the win screen. Pure: plain data in, plain data out. Core module.
import { REWARD } from "./config.js";

/** the badges of the contest, each won by the most of the count of the same name (a slot's `hugs`, `rescues`) */
export const BADGE_KEYS = Object.freeze(["hugs", "rescues"]);

/**
 * What a kid's actions pay: `c` = { hugs, rescues, lastHugs, badges } (counts) → the coins of each line of the win screen
 * @param {{ hugs?: number, rescues?: number, lastHugs?: number, badges?: number }} c
 */
export const actionPay = c => ({ hugs: (c.hugs ?? 0) * REWARD.PER_HUG, rescues: (c.rescues ?? 0) * REWARD.PER_RESCUE, lastHug: (c.lastHugs ?? 0) * REWARD.LAST_HUG, badges: (c.badges ?? 0) * REWARD.BADGE });

/** all the coins of an actionPay */
export const paySum = pay => Object.values(pay).reduce((a, b) => a + b, 0);

// the slots with the most `key` (all that are tied); nobody when the best is 0
function leaders(perSlot, key) {
  const slots = Object.keys(perSlot), best = Math.max(0, ...slots.map(s => perSlot[s][key] ?? 0));
  return best > 0 ? slots.filter(s => perSlot[s][key] === best) : [];
}

/**
 * The contest of a won level. `perSlot` = { slot: { hugs, rescues, lastHugs } } of every kid (bots too), `paid(slot)` = does this slot's kid earn coins (a player, a kid of the room).
 * Tie: every kid with the best count gets the badge; no badge at 0. → { rows } — a row for each paid kid and for each bot that holds a badge, in slot order:
 * { slot, paid, hugs, rescues, coins (0 for a bot), badges: ["hugs" | "rescues"] }
 * @param {Record<string, { hugs: number, rescues: number, lastHugs?: number }>} perSlot @param {(slot: string) => boolean} paid
 */
export function contestOf(perSlot, paid) {
  const won = Object.fromEntries(Object.keys(perSlot).map(s => [s, /** @type {string[]} */ ([])]));
  for (const key of BADGE_KEYS) for (const s of leaders(perSlot, key)) won[s].push(key);
  const rows = Object.keys(perSlot).filter(s => paid(s) || won[s].length).map(s => {
    const c = perSlot[s], isPaid = paid(s), coins = isPaid ? paySum(actionPay({ ...c, badges: won[s].length })) : 0;
    return { slot: s, paid: isPaid, hugs: c.hugs, rescues: c.rescues, coins, badges: won[s] };
  });
  return { rows };
}
