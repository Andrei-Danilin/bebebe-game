// SPEC-046 AC 1-3: the coins of an online level — the split between the host and his friends. Pure and headless (no client imports): the Room computes it, the tests
// check it. The host's reward is the single-play one (computeReward); `levelCoins` is the part that comes from the level itself, and every friend adds a bonus to it.
import { CFG } from "./config.js";
import { FULL, applyGain, mapOfProgress, progressOfMap } from "./progress-rules.js";

// the reasons of computeReward's parts that come from the level itself (not from one kid's hugs or picked-up stars): the win line, the new stars and the rests
const LEVEL_REASONS = Object.freeze(["firstWin", "replay", "newStars", "rests"]);

/** SPEC-046 AC 4: the share of the level's coins that goes to the friends — a whole percent 0…100 in steps of CFG.ONLINE.SHARE_STEP (the Room, the protocol, the save and the lobby all ask this one) */
export const validShare = v => Number.isInteger(v) && v >= 0 && v <= 100 && v % CFG.ONLINE.SHARE_STEP === 0;

/**
 * The level's coins from a computeReward `reward` ({ win, parts }): firstWin / replay + newStars + rests (rests are negative). 0 on a loss.
 * @param {{ win?: boolean, parts?: { reason: string, amount: number }[] } | null | undefined} reward
 */
export function levelCoinsOf(reward) {
  if (!reward || !reward.win) return 0;
  return Math.max(0, (reward.parts ?? []).reduce((s, p) => s + (LEVEL_REASONS.includes(p.reason) ? p.amount : 0), 0));
}

/**
 * AC 1: `bonus = min(friends × FRIEND_BONUS, FRIEND_BONUS_MAX)`, `pool = round(levelCoins × (1 + bonus))`, `friendsPool = floor(pool × share / 100)`,
 * `each = friends ? floor(friendsPool / friends) : 0`, `owner = pool − each × friends` (the rounding stays with the host).
 * @param {{ levelCoins: number, friends: number, share: number }} a
 * @returns {{ pool: number, bonusCoins: number, owner: number, each: number }}
 */
export function splitOnlineReward({ levelCoins, friends, share }) {
  const o = CFG.ONLINE, base = Math.max(0, Math.floor(levelCoins) || 0), n = Math.max(0, Math.floor(friends) || 0);
  const pct = Math.max(0, Math.min(100, Number(share) || 0));
  const bonus = Math.min(n * o.FRIEND_BONUS, o.FRIEND_BONUS_MAX);
  const pool = Math.round(base * (1 + bonus));
  const friendsPool = Math.floor(pool * pct / 100);
  const each = n ? Math.floor(friendsPool / n) : 0;
  return { pool, bonusCoins: pool - base, owner: pool - each * n, each };
}

/**
 * The host's compact map (mapOfProgress) after a win's world change `gain` ({ name, n, stars, unlocked }, computeReward's `world`): the stars never go down, the level is won, the
 * next one is unlocked, and the worlds the win opened are open (the core's own rule decides, for the host's entitlement). The Room uses it to keep `roomState.map` right at once.
 * @param {any} map @param {{ name: string, n: number, stars: number, unlocked: number }} gain
 */
export function mapAfterGain(map, gain, entitlement = FULL) {
  const p = progressOfMap(map);
  applyGain(p, gain);
  return mapOfProgress(p, entitlement);
}
