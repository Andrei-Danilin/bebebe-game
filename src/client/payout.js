// What a level pays: the game's events into the saves (`applyGameEvent`: star coins, spent charges, found stickers and secrets, the result), the reward of a level
// (`payLevel` by `computeReward`), leaving a level early, a win settled when the app is hidden, and an online result (`applyOnlineResult`). `lastReward` is what the win and lose screens show
// Client module.

import { G } from "../core/active.js";
import { addCoins, progress } from "../core/economy.js";
import { logEvent } from "../core/events.js";
import { applyGain, computeReward } from "../core/progress-rules.js";
import { levelResult } from "../core/rules.js";
import { entitlement } from "./entitlement.js";
import { foundFind } from "./finds.js";
import { setMode } from "./nav.js";
import { saveProgress } from "./progress.js";
import { adoptStale, setLastWorld } from "./save.js";
import { foundSecret } from "./secrets.js";
import { winCountSounds } from "./sound.js";
import { mode, ui } from "./state.js";
import { dropPictures } from "./ui/picture.js";

// the reward of the last level paid (payLevel's result: the win screen shows it), null after a new game is built
export let lastReward = null;
export function setLastReward(v) { return (lastReward = v); }
let unlockDue = false;   // a level opened with the last win: the map's `unlock` sound is due (menus.js showOpenedWorld)
// the map asks once: was a level unlocked since it last looked?
export function takeUnlockDue() { const d = unlockDue; unlockDue = false; return d; }
const INV_KEY = Object.freeze({ kiss: "kisses", kit: "rescues" });
// the world change a win brings (computeReward's `world`: the level's stars, the next level): into the save, never lowering what is there — the one place a single game and an online result both use
function applyWorldGain(w) {
  if (applyGain(progress, w)) unlockDue = true;
  setLastWorld(w.name);
}
// the level ended (the result event, or leaving early): the reward — computeReward, applied to progress and the coin book line by
// line (each saved); → the reward the win screen shows, or null (a practice game pays nothing)
function payLevel(result) {
  if (!adoptStale(true)) return null;                       // the newest save of another window is taken first and the result is paid on it; an erase on purpose pays nothing (the page reloads)
  G.rewardDue = false;
  if (G.tutorialGame) return null;                          // the practice game pays nothing and opens nothing
  const c = computeReward(progress, result, entitlement());
  if (c.world) applyWorldGain(c.world);
  for (const ln of c.lines) { addCoins(ln.reason, ln.amount); saveProgress(); }
  return c.reward;
}
// one event of the game (drainEvents hands them over after the step, in order): star coins and spent charges go into the saves at
// once (quitting mid-level keeps them), the result pays the level and opens the win screen. A practice win goes on with the tutorial in fx.js (drainEvents → tutorialNext)
export function applyGameEvent(e) {
  if (e.type === "coins") { addCoins(e.reason, e.amount, e); saveProgress(); }
  else if (e.type === "found") foundFind(e.id);   // a hidden sticker is in the save at once
  else if (e.type === "secret") foundSecret(e);   // a joke secret is in the save at once
  else if (e.type === "spent") { const k = e.kind === "glove" ? e.glove : INV_KEY[e.kind]; progress.inv[k] = Math.max(0, (progress.inv[k] ?? 0) - 1); saveProgress(); }   // never below 0 (an online level: a Room's count may differ from this save's)
  else if (e.type === "result" && settledGame === G) { payRainLate(e); setMode("win"); }   // paid when the app was hidden — not again (but the coins the rain gave since are)
  else if (e.type === "result" && !e.win) { lastReward = payLevel(e); setMode("lose"); }   // SPEC-110: a lost level (the team's 3rd rest) pays as leaving early (computeReward's loss branch) and opens the lose screen
  else if (e.type === "result") { lastReward = payLevel(e); setMode("win"); noteOpenedWorld(lastReward); winCountSounds(lastReward); }
}
// the kid leaves a running level before the win (pause → Menu, restart or another level): the hugs and the rescues are paid.
// The last heart is already taken (pendingWin runs) — that is a win and counts as if the kid had watched it (the kids' rule: hug him, you win)
export function leaveLevel() {
  dropPictures();   // the names of this level are not needed any more
  // a win settled on hide, the rain went on, and the kid leaves in it: what he collected since is paid now (the result event will not come); settledRain makes a second call pay nothing
  if (!G.tutorialGame && settledGame === G && G.phase === "rain" && (mode === "play" || mode === "pause")) payRainLate({ stats: { rainCoins: G.stats.rainCoins } });
  if (G.tutorialGame || !G.rewardDue || (mode !== "play" && mode !== "pause")) return;
  // leaving during the coin rain is the win (already logged) plus the coins collected so far (levelResult carries them)
  if (G.phase === "rain") giveReward(true);
  else if (G.pendingWin > 0) { G.pendingWin = 0; logEvent("win", {}); giveReward(true); } else giveReward(false);
}
// the app is hidden while the win is already decided (the Big One's hearts at 0, the hug end or the kind walk running): the win is recorded and saved now,
// as leaving the level records it (its full reward, hugs line included); the level goes on when the app comes back, and its result event then pays nothing (settledGame)
let settledGame = null, settledRain = 0;   // settledRain: the rain coins that settling already paid
// the win was settled in the middle of the kind walk or the rain; the coins the rain gave after that are paid now as one more `rain` line and the win screen's line shows the whole count
function payRainLate(e) {
  const extra = (e.stats.rainCoins ?? 0) - settledRain, r = lastReward;
  if (extra <= 0 || !r) return;
  addCoins("rain", extra); saveProgress();
  const parts = r.parts.map(p => (p.reason === "rain" ? { ...p, amount: p.amount + extra } : p));
  if (!r.parts.some(p => p.reason === "rain")) { const at = parts.findIndex(p => p.reason === "rests"); parts.splice(at < 0 ? parts.length : at, 0, { reason: "rain", amount: extra }); }   // computeReward's order: …, hugs, rain, rests
  lastReward = { ...r, parts, coins: r.coins + extra };   // the reward is replaced, not changed: the win screen reads the new one (as giveReward sets it)
  settledRain += extra;
}
export function settleDecidedWin() {
  if (G.tutorialGame || !G.rewardDue || (mode !== "play" && mode !== "pause") || !(G.pendingWin > 0 || G.phase === "rain") || G.big.hp > 0) return false;   // or the coin rain is on
  settledGame = G; settledRain = G.stats.rainCoins ?? 0;
  giveReward(true);
  return true;
}
// the reward of the level (payLevel by levelResult) and the world it opened
export function giveReward(win) { lastReward = payLevel(levelResult(win)); noteOpenedWorld(lastReward); }
// a win that opened a main world: the map switches to it when it opens
function noteOpenedWorld(r) { if (r && r.worldOpened) ui.openedWorld = r.worldOpened; }
// the result of an online level for this kid (online/sim.js resultOf): the coin lines into his save, and for the owner the world's stars and the next level (m.gain). The owner applies `gain`
// through the single-play path and adds "onlineLevel" and "hugs"; a friend adds "onlineShare" and "hugs". The star coins were paid as picked up. `m` is the decoded result (core/snapshot.js decodeResult, called once in
// online/net.js: what the Room says that lies is already dropped there)
export function applyOnlineResult(m) {
  if (!adoptStale(true)) return false;                      // as payLevel
  if (m.gain) { applyWorldGain(m.gain); saveProgress(); }
  for (const ln of m.lines) { addCoins(ln.reason, ln.amount); saveProgress(); }
  if (m.owner) noteOpenedWorld(m.reward);
  return true;
}
