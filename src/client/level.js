// The client's games and the life of a level: every build makes a new game object (createGame) and makes it the active game G (what the scene shows and __bb reads);
// start, restart and pause; the 💋 / 🩹 presses; the level banner; the stock and the looks of the kids; an online level's view game. Client module.

import { G } from "../core/active.js";
import { CFG } from "../core/config.js";
import { progress, worldProgress } from "../core/economy.js";
import { clearEvents } from "../core/events.js";
import { createGame, newInput, teamSize, useGame } from "../core/game.js";
import { levelType } from "../core/level/generate.js";
import { canUseKit } from "../core/rules.js";
import { clamp, newFrameLock, newRng, seedRandom as seedStream, slotName } from "../core/util.js";
import { L } from "../i18n.js";
import { sticks } from "./devices.js";
import { ownedFindIds } from "./finds.js";
import { LOOK } from "./look.js";
import { setMode } from "./nav.js";
import { botOutfit, endTryOn, makeLook, playBigSkin, playLook } from "./outfits.js";
import { leaveLevel, setLastReward } from "./payout.js";
import { newSecretsView } from "./secrets.js";
import { PHONE } from "./screen.js";
import { mode, ui } from "./state.js";
import { camSnap } from "./three/camera.js";
import { rebuild3D } from "./three/characters.js";
import { applyPendingTier } from "./three/tier.js";
import { lessonDue } from "./tutorial-data.js";

// a kiss or a kit needs the play screen too (pause: the client does not step the game, and the buttons do nothing)
export const canKitNow = l => mode === "play" && canUseKit(l);
// SPEC-007: the "Press 🩹" hint is up (its time runs in fx.js, the kid can still get up with a kit)
export const kitHintOn = () => mode === "play" && ui.kitHintT > 0 && canKitNow(G.littles[ui.kitHintPi]);
// the Little Ones THIS DEVICE plays: online, his one hero (the view game's slot — the other kids are drawn from the Room); otherwise the first G.players kids. The buttons, badges
// and hints of the HUD read the kid they are for from here — never littles[0]. Online with no hero of this device on screen (the result screen: onlineSlot is -1 while onlinePlay is still true) — none
export const myHeroes = () => (ui.onlinePlay ? (ui.onlineSlot >= 0 && G.littles[ui.onlineSlot] ? [G.littles[ui.onlineSlot]] : []) : G.littles.slice(0, G.players));
// the charges of the glove a kid holds: online each kid's own count (the Room's, in the snapshot), else the save's
export const gloveLeft = (l, g) => (ui.onlinePlay ? l.gloveCharges : progress.inv[g]);
// the 💋 / 🩹 keys and buttons press the player's input slot; the next step fires them (at its start); online, the Room decides what a press does
const press = (pi, k) => { if (ui.onlinePress) { if (mode === "play") ui.onlinePress(k); return; } const l = G.littles[pi];
   if (mode !== "play" || !l || l.kind !== "player") return; (G.inputs[l.slot] || (G.inputs[l.slot] = newInput()))[k] = true; };
export const pressKiss = pi => press(pi, "kiss");
export const pressKit = pi => press(pi, "kit");
// the local stock follows the saves (one pool for p1/p2; the shop and the tests change progress between steps), and each player
// wears his saved glove — before every core call (runCore: a step, the shims), every frame and a re-dress; a practice game keeps
// its own stock. Coupling: progress.inv / progress.equip are the truth between steps, G.stock / l.glove inside a step; the spent
// events the client applies after the step bring progress down by what the step spent, so the two stay equal
export function syncStock() {
  if (!G || !G.stock || G.tutorialGame) return;
  const s = G.stock, inv = progress.inv;
  s.kisses = inv.kisses; s.kits = inv.rescues; s.gloves.mittens = inv.mittens; s.gloves.mega = inv.mega;
  for (const l of G.littles) if (l.kind === "player") l.glove = progress.equip[ui.onlinePlay ? 0 : l.id] ?? "none";   // online the one hero is slot k but wears HIS glove (equip[0])
}

// A playable game (startGame, selectWorld, the end of a practice game) draws the local rng stream localRng — one stream for
// all local games, seeded by seedRandom (window.__bbSeed, __bb.seedRandom); any other build (the menus' backdrop: the
// showcase, made by resetWorld) takes a copy of that stream's state, so it never draws it. The new game carries over what
// the session keeps from game to game (KEEP: the event log until the next level starts, the ids, the practice game and
// the autopilot switches). Wardrobe, glove and try-on changes re-dress the shown game (redress) instead of a build.
const localRng = newRng();
export function seedRandom(n) { seedStream(n, localRng); }
export const rngDraws = () => localRng.draws;
const KEEP = Object.freeze(["events", "eventsHead", "rewardDue", "itemSeq", "starSeq", "kissSeq", "autoOn", "autoStyle"]);
// the looks of n players, the bots and the Big One from the wardrobe (the game only carries them)
const looksFor = (n, practice = G.tutorialGame) => ({ players: [playLook("p1"), playLook("p2")], bots: Array.from({ length: teamSize(practice) - n }, (_, bi) => makeLook(botOutfit(bi))), big: playBigSkin() });
// the slots of a local game — n players p1…pn (look, glove, upgrades from the saves), the bots with their looks,
// the Big One (a bot) in the wardrobe's look; the shared stock of local play (one pool for p1/p2)
function localSlots(n) {
  const looks = looksFor(n, lessonDue);
  return [...Array.from({ length: n }, (_, i) => ({ slot: slotName(i), kind: "player", look: looks.players[i], glove: progress.equip[i] ?? "none", upgrades: progress.upgrades })),
    ...looks.bots.map((look, bi) => ({ slot: "bot" + (bi + 1), kind: "bot", look })), { slot: "big", kind: "bot", skin: looks.big }];
}
const localStock = () => ({ shared: true, kisses: progress.inv.kisses, kits: progress.inv.rescues, gloves: { mittens: progress.inv.mittens, mega: progress.inv.mega } });
// the client's per-game view state from scratch: texts, particles, shake, sticks, the reset button, the menu spin of the Big One
function clearView() { ui.texts = []; ui.particles = []; ui.shake = 0; sticks.clear(); ui.resetArmed = false; ui.menuSpin = 0; ui.waves = []; ui.kitHintT = 0; ui.heardHintT = 0; ui.freezeT = 0; ui.rainFadeT = 0; ui.found = null; ui.secretNote = null; ui.meetTip = null; }
function buildLocal(n, playable) {
  if (PHONE) n = 1;                  // on a phone one kid plays
  clearView();
  ui.frameLock = newFrameLock();
  ui.acc = CFG.STEP_PHASE * CFG.STEP;   // a new game — the accumulator starts a quarter step in (away from the step boundary: no stalls at 60 Hz)
  ui.tiptoe = [false, false];        // the 👣 button is off at the start of every level
  ui.secrets = newSecretsView();     // the jokes that last (cone, cap, poses) start from nothing with every game
  const keep = Object.fromEntries(KEEP.map(k => [k, G[k]]));
  setLastReward(null);
  useGame(createGame({ world: G.world, n: G.level, mode: "local", slots: localSlots(n), stock: localStock(), finds: ownedFindIds(), practice: lessonDue, replay: !!worldProgress(G.world)?.won?.[G.level], rng: playable ? localRng : { s: localRng.s, draws: 0 }, keep }));
}
// a new game of the menus' world and level (G.world, G.level): one kid on a phone, looks from the wardrobe; texts, particles, shake and
// sticks from nothing. resetWorld — the menus' showcase, playWorld — a game to play
export function resetWorld(n) { buildLocal(n, false); }
export function playWorld(n) { buildLocal(n, true); }
// the wardrobe, a glove or a try-on changed — the shown game wears the new looks (models rebuilt), nothing else changes
export function redress() {
  clearView();
  const looks = looksFor(G.players);
  for (const l of G.littles) l.look = l.kind === "player" ? looks.players[l.id] : looks.bots[l.botIndex];
  G.big.skin = looks.big;
  syncStock();                                              // the saved glove of each player (and the stock's charges) before the models
  rebuild3D();
}
export function showBanner() {
  const now = performance.now() / 1000;
  if (now - ui.bannerShownAt < LOOK.BANNER_REPEAT) { ui.banner = null; return; }
  ui.bannerShownAt = now;
  const wn = L().worlds[G.world], tn = L().types[levelType(G.world, G.level)];
  // short — the phone's short text when the full one does not fit; tiny — the shortest, without the world (a long world name in a wide font did not fit even the short one); place — the phone's place, chosen at the first show
  ui.banner = { text: L().levelIntro(wn, G.level, tn), short: L().levelIntroShort(wn, G.level, tn), tiny: L().levelIntroTiny(wn, G.level, tn), t: 0, place: null };
}
export const bannerAlpha = () => !ui.banner ? 0 : clamp(Math.min(ui.banner.t, LOOK.BANNER_TIME - ui.banner.t) / LOOK.BANNER_FADE, 0, 1);
// no local game is built over an online one. The online result screen goes back to the room; with the "started the next level" card up, B / Q / Escape / the system Back
// (all end here) answer it — Leave (Enter / A / Start are nextLevel: Join). In the level: "Leave the room?"
export function onlineHolds() {
  if (!ui.onlinePlay) return false;
  if (!ui.onlineResult) ui.onlineBack?.();
  else if (ui.onlineNext) ui.onlineNext.leave();
  else ui.onlineDone?.();
  return true;
}
// camSnap: the start of a level — the phone's camera at the hero at once (not in resetWorld: it opens the menus, where the camera shows the whole map).
// A level that starts drops the banner and an unmade map switch to an opened world. The pending switch is cleared BEFORE leaveLevel — a win still pending (Retry from the pause) is paid there and opens the world: its banner shows when the map comes
export function startGame(n) { if (onlineHolds()) return; ui.warm = null; applyPendingTier(false); ui.openedWorld = null; ui.worldBanner = null; leaveLevel(); endTryOn(); clearEvents(); playWorld(n); setMode("play"); G.rewardDue = true; ui.mapSel = null; showBanner(); camSnap(); }
export const retryLevel = () => startGame(G.players);
export const resumeGame = () => { setMode("play"); };
// pause — or, in an online level, the question whether to leave (the Room does not wait for anyone): onlineHolds asks it
export function pauseGame() { if (!onlineHolds()) setMode("pause"); }
// the view game of an online level becomes the active game and the play screen opens (nothing of it is paid locally: rewardDue is off)
export function openOnlineLevel(game) {
  ui.warm = null; applyPendingTier(false); endTryOn();
  clearView();
  ui.frameLock = newFrameLock(); ui.acc = CFG.STEP_PHASE * CFG.STEP; ui.tiptoe = [false, false]; ui.secrets = newSecretsView();
  setLastReward(null);
  useGame(game);
  game.rewardDue = false;
  ui.openedWorld = null; ui.worldBanner = null; ui.mapSel = null;
  setMode("play"); showBanner(); camSnap();
}
// the level is over on this screen: the menus' showcase game is back and the online screens show the lobby
export function closeOnlineLevel() { setLastReward(null); resetWorld(1); setMode("online"); }
