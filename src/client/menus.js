// The menus' moves: the world choice and the level map (the selection ring, the world tabs, the "opened" banner), the level card and the "New here!" tip, the Character screen's tabs
// and pages. Client module.

import { G } from "../core/active.js";
import { CFG, levelsPerWorld, MAIN_WORLDS, worldIndex, WORLDS } from "../core/config.js";
import { progress, worldProgress } from "../core/economy.js";
import { worldComplete } from "../core/progress-rules.js";
import { trickOf } from "../core/tricks/index.js";
import { clamp } from "../core/util.js";
import { L } from "../i18n.js";
import { closeNameInput } from "./devices.js";
import { isOpenNow, worldOpenNow } from "./entitlement.js";
import { bookPage, openAlbum } from "./finds.js";
import { onlineHolds, playWorld, resetWorld, retryLevel, startGame } from "./level.js";
import { LOOK } from "./look.js";
import { setMode } from "./nav.js";
import { lastReward, leaveLevel, takeUnlockDue } from "./payout.js";
import { ports } from "./ports.js";
import { saveProgress } from "./progress.js";
import { clearTutorial } from "./tutorial-data.js";
import { closeNewItems, openedWardrobe } from "./rewards.js";
import { setLastWorld } from "./save.js";
import { openScene, sceneBefore, withScene } from "./scenes.js";
import { playSound } from "./sound.js";
import { inWardrobe, mode, screenChanged, ui } from "./state.js";

// ---------- the world choice and the level map ----------
// the world on the map is G.world; the world choice (a card, ↑/↓, the D-pad) is remembered and shows the world's newest open level. A closed world cannot be chosen (`__bb.world` sets it unchecked, for tests and the balance report)
export function selectWorld(w) {
  ui.mapTab = null;
  if (!WORLDS.includes(w) || w === G.world || !isOpenNow(w)) return;
  G.world = w; ui.toast = null; ui.worldBanner = null; screenChanged();   // the map's hint and the "opened" plate were about the old world
  setLastWorld(G.world); saveProgress();
  G.level = worldProgress().unlocked;
  playWorld(G.players);
}
// ←/→: the next open world of the story (round); closed ones are skipped. A world only the Full game opens (🎁) is not skipped — the ring stands on its tab (ui.mapTab; there is no page to show),
// Enter / A open the "Full game" card (openMapTab); a world closed by progress is skipped
export function cycleWorld(d) {
  const n = WORLDS.length, from = ui.mapTab ?? G.world;
  for (let k = 1; k < n; k++) {
    const w = WORLDS[(worldIndex(from) + d * k + n * n) % n], o = worldOpenNow(w);
    if (o.open) { ui.mapTab = null; selectWorld(w); return; }
    if (o.reason === "purchase") { ui.mapTab = w; ui.toast = null; return; }
  }
}
// Enter / pad A on the map: the tab the ring stands on (a 🎁 one: the Full game card), else the level of the selection (→ false: the caller opens the stop)
export function openMapTab() {
  const w = ui.mapTab;
  if (!w) return false;
  ui.mapTab = null;
  tapWorldTab(w);
  return true;
}
// the next stop of a world: the first open level that is not won yet (0 — none)
export function nextStop(w = G.world) {
  const p = progress.worlds[w];
  for (let n = 1; n <= Math.min(p.unlocked, levelsPerWorld()); n++) if (!p.won[n]) return n;
  return 0;
}
// the map opens on the last world (progress.lastWorld); if it is complete — on the first open world that has a level not won yet
function mapStartWorld() {
  const lw = isOpenNow(progress.lastWorld) ? progress.lastWorld : WORLDS[0];
  return worldComplete(lw, progress) ? WORLDS.find(w => isOpenNow(w) && !worldComplete(w, progress)) ?? lw : lw;
}
// a win opened a main world: the map switches to it when it opens, with the "opened" plate and its sound (a new level alone: the unlock sound)
function showOpenedWorld() {
  const w = ui.openedWorld, unlocked = takeUnlockDue();
  ui.openedWorld = null;
  if (!w || !isOpenNow(w)) { if (unlocked) playSound("unlock"); return; }
  selectWorld(w); ui.mapSel = null;
  ui.worldBanner = { world: w, t: LOOK.MENU_LOOK.map.openedTime };
  playSound("world_open");
}
export function openMap() { selectWorld(mapStartWorld()); ui.mapSel = null; setMode("map"); showOpenedWorld(); }
export const mapSelN = () => (ui.mapSel && ui.mapSel.world === G.world ? ui.mapSel.n : nextStop() || levelsPerWorld());
export function moveMapSel(d) { ui.mapTab = null; ui.mapSel = { world: G.world, n: clamp(mapSelN() + d, 1, levelsPerWorld()) }; }
function showToast(text) { ui.toast = { text, t: LOOK.MENU_LOOK.map.toastTime }; }
// the map's hints fade by themselves (the menu frame; tests step it with __bb.mapTick); "<world> is open!" too, while the map is on screen
export function mapTick(dt) {
  if (ui.toast && (ui.toast.t -= dt) <= 0) ui.toast = null;
  if (ui.worldBanner && mode === "map" && (ui.worldBanner.t -= dt) <= 0) ui.worldBanner = null;
}
// a stop: an open one — the level card, a closed one — "Pass level n − 1 first"
export function chooseStop(n) {
  ui.mapSel = { world: G.world, n };
  if (n > worldProgress().unlocked) { showToast(L().lockedLevel(n - 1)); playSound("nope"); return; }
  openLevelCard(n);
}
// the level card of level n (chooseStop opens it for open levels; a closed level is drawn too: the picture dimmed, with a padlock — a test)
export function openLevelCard(n) {
  ui.cardLevel = n;
  ui.warm = n <= worldProgress().unlocked ? { world: G.world, level: n } : null;   // warm.js builds an open level's 3D while the card is shown (never a closed one)
  setMode("levelCard");   // (builds the card's map data first: it fills the level cache, so the warm-up's game stage does not search the level again)
  ui.tip = null; ui.tipPlay = null;   // the "New here!" card does not come with the level card: it comes after Play (playCard), alone
}
// the world's trick card has not been shown yet (tests set window.__bbNoTips, like __bbNoIntro: only the tests of the card itself see it)
export const tipDue = w => window.__bbNoTips !== true && trickOf(w) !== null && isOpenNow(w) && !progress.seen["trick_" + w];
// the ? button of the level card shows it again; OK / ✕ / Back close it (back to the level card).
// After Play on a world's level 1 (playCard) it comes alone — the level card closed first, the level loads behind it (ui.warm stays): OK
// (okTip) starts the level; Back / Esc / ✕ (closeTip) go to the map and the tip stays due (seen is taken back: the kids did not see it)
// SPEC-111: the banana snake's card — `ui.tip` is "snake" (no world): the comic and one line, over the level card of the first level ≥ CFG.SNAKE.fromLevel a player starts, once per device (seen.snake,
// set as it shows; a Back / Esc / ✕ takes it back like the trick card's). It uses everything the "New here!" card has: the keys, the pad, OK, Back, the tap outside
export const SNAKE_TIP = "snake";
export const snakeTipDue = n => window.__bbNoTips !== true && n >= CFG.SNAKE.fromLevel && !progress.seen.snake;
const tipSeenKey = tip => (tip === SNAKE_TIP ? "snake" : "trick_" + tip);
export function showSnakeTip(players) {
  ui.tip = SNAKE_TIP; ui.tipPlay = players; progress.seen.snake = true; saveProgress(); screenChanged();
}
export function openTip() {
  ui.tip = G.world; ui.tipPlay = null; screenChanged();
  if (!progress.seen["trick_" + G.world]) { progress.seen["trick_" + G.world] = true; saveProgress(); }   // shown through the ? button: seen, so Play does not show it again
}
export function closeTip() {
  if (ui.tipPlay) { const w = ui.tip; ui.tip = null; ui.tipPlay = null; progress.seen[tipSeenKey(w)] = false; saveProgress(); closeCard(); return; }
  ui.tip = null; screenChanged();
}
export function okTip() {
  const players = ui.tipPlay;
  ui.tip = null; ui.tipPlay = null;
  if (players) startCardLevel(players); else screenChanged();
}
// the text of a closed world's tab: a main world needs its predecessor ("Finish <it> to open <this>!"), a bonus world its own line; a world only the Full game opens → "More worlds are waiting! Ask a grown-up." (no price, no word about buying)
export const lockedText = w => { const o = worldOpenNow(w); return o.reason === "purchase" ? L().moreWorlds : o.needs ? L().lockedWorld(o.needs, w) : L().lockedBonus; };
// a world tab: an open world is chosen; a purchase-locked one opens the "Full game" card (ui/grownups.js openFullCard, through the port), not a toast; another closed one shows its hint
export function tapWorldTab(w) {
  const o = worldOpenNow(w);
  if (o.open) selectWorld(w); else if (o.reason === "purchase") ports.openFullCard(); else showToast(lockedText(w));
}
export const closeCard = () => { ui.warm = null; ui.tip = null; ui.tipPlay = null; setMode("map"); showOpenedWorld(); };
// "Play" on the card: startGame (a scene first when it is due)
function startCardLevel(players) {
  G.level = ui.cardLevel;
  if (snakeTipDue(G.level)) { showSnakeTip(players); return; }   // SPEC-111: the first level 5 or later of this device: the snake's card first (OK comes back here)
  withScene(sceneBefore(G.world, G.level), () => startGame(players));
}
export function playCard(players) {
  if (ui.cardLevel > worldProgress().unlocked) { toMap(); return; }
  // "New here!" — the first Play of this world's level 1: the tip card alone first (progress.seen.trick_<world> is set as it shows)
  if (ui.cardLevel === 1 && tipDue(G.world)) { ui.tip = G.world; ui.tipPlay = players; progress.seen["trick_" + G.world] = true; saveProgress(); screenChanged(); return; }
  startCardLevel(players);
}

// ---------- the Character screen (mode `shop`) ----------
// tabs: the shelf of the Character screen; the page of the wardrobe (looks or the friends' names); where "Done" leads
const SHOP_TABS = Object.freeze(["progress", "album", "items", "wardrobe", "upgrades"]);   // the views of the screen, the order the keys and the pad step through
// the Album is no tab of the row: the buttons of Progress open it, and Progress is drawn as the chosen tab while it is open
export const ROW_TABS = Object.freeze(SHOP_TABS.filter(k => k !== "album"));
export const rowTab = () => (ui.shopTab === "album" ? "progress" : ui.shopTab);   // the tab of the row that is chosen
let shopBack = "home";
export function setShopTab(k) {
  if (!SHOP_TABS.includes(k)) return;
  closeNameInput(true); screenChanged(); ui.shopTab = k; ui.wardrobePage = "looks"; ui.resetArmed = false; ui.album.big = null; ui.newItems = [];
  if (k === "album") openAlbum(); else if (k === "wardrobe") openedWardrobe();   // (a new reward is seen)
}
// the album's page turns by d (one page per world): → false at the first / last page (a key then moves on to the next tab)
export function albumTurn(d) {
  const to = clamp(ui.album.page + d, 0, bookPage());
  if (to === ui.album.page) return false;
  Object.assign(ui.album, { page: to, big: null, focus: null }); screenChanged();
  return true;
}
// ←/→ and the D-pad: the tabs round
export const switchShopTab = (d = 1) => setShopTab(SHOP_TABS[(SHOP_TABS.indexOf(ui.shopTab) + d + SHOP_TABS.length) % SHOP_TABS.length]);
// the Album at the Book of secrets (the "Secrets" button of Progress)
export function openSecretsBook() { setShopTab("album"); ui.album.page = bookPage(); }
// `tab`: the home button's "Character" opens Progress; from everywhere else (a win) the screen opens on Items
export function openShop(back = "home", tab = "items") { setMode("shop"); ui.shopTab = SHOP_TABS.includes(tab) ? tab : "items"; ui.wardrobePage = "looks"; shopBack = back; ui.resetArmed = false; ui.album.big = null; ui.newItems = []; if (ui.shopTab === "album") openAlbum(); else if (ui.shopTab === "wardrobe") openedWardrobe(); }
export function closeShop() { if (ui.album.big !== null) { ui.album.big = null; screenChanged(); return; }   // (a sticker shown big closes first: Back, Escape, B)
  if (ui.newItems.length) { closeNewItems(); return; }   // (SPEC-120: so does the wardrobe's "New in the wardrobe!" card)
  closeNameInput(true); if (shopBack === "map") { ui.mapSel = null; setMode("map"); showOpenedWorld(); } else setMode("home"); }
// Back / B / Escape on the Character screen: the friends' names go back to the wardrobe, anything else is done
export const shopBackKey = () => (inWardrobe() && ui.wardrobePage === "friends" ? backToWardrobe() : closeShop());
export function openFriends() { closeNameInput(true); ui.wardrobePage = "friends"; screenChanged(); }
export function backToWardrobe() { closeNameInput(true); ui.wardrobePage = "looks"; screenChanged(); }
// the menus start again as at launch (tests: resetGame)
export function resetShopAndMap() { ui.tip = null; ui.tipPlay = null; ui.shopTab = "items"; ui.wardrobePage = "looks"; ui.newItems = []; shopBack = "home"; ui.mapSel = null; ui.toast = null; ui.cardLevel = 1; ui.mapSwipe = null; ui.openedWorld = null; ui.worldBanner = null; }

// ---------- to the map, to the home screen, to the next level ----------
// the ending: after the first win of level 20 of the School (the win screen, or leaving through the pause that counted the win) — "How it all ended" and "Thanks" before the map, the home screen or the Character screen
const endingDue = () => !!lastReward && lastReward.win && lastReward.world === MAIN_WORLDS.at(-1) && lastReward.worldDone && !progress.seen.ending;
// the level is left (a win settled or paid), the ending scene first when it is due, then the showcase game is built and the screen opens
export function toMap() {
  if (onlineHolds()) return;
  leaveLevel(); clearTutorial();
  if (endingDue()) { openScene("ending", toMap); return; }
  const w = ui.openedWorld;                                     // a win opened a world: the map goes to it (selectWorld builds its level)
  if (!(w && w !== G.world && isOpenNow(w))) resetWorld(G.players);
  ui.mapSel = null; setMode("map");                             // the ring is on the next level again
  showOpenedWorld();
}
export function toHome() {
  if (onlineHolds()) return;
  leaveLevel(); clearTutorial();   // a practice left this way must not come back as the next level
  if (endingDue()) { openScene("ending", toHome); return; }
  resetWorld(G.players); setMode("home"); ui.worldBanner = null;
}
// SPEC-110: OK on the lose screen — Try again; the online lose screen goes back to the room (as the win screen's OK: a "next level started" card there is Join, never Leave)
export function retryAfterLoss() { if (ui.onlineResult) { if (ui.onlineDone) ui.onlineDone(); return; } retryLevel(); }
// the next level of the same world; after the last one the world is complete — the level map. Never past the open level (a stale double tap, a test that set the level) — then the map
export function nextLevel() { if (ui.onlineResult) { if (ui.onlineDone) ui.onlineDone(); return; }   // the online result screen goes back to the room
  if (G.level >= levelsPerWorld() || G.level + 1 > worldProgress().unlocked) { toMap(); return; } G.level = G.level + 1;
  if (snakeTipDue(G.level)) { openLevelCard(G.level); showSnakeTip(G.players); return; }   // SPEC-111: Next into the first level 5: the level's card, with the snake's over it
  withScene(sceneBefore(G.world, G.level), () => startGame(G.players)); }
// the result screen → the Character screen; "Done" there leads to the map. After a win — already the next level (as "Next")
export function shopAfterWin() {
  if (ui.onlineResult) { if (ui.onlineDone) ui.onlineDone(); return; }
  if (endingDue()) { openScene("ending", shopAfterWin); return; }
  G.level = clamp(G.level + 1, 1, worldProgress().unlocked); resetWorld(G.players); openShop("map");
}
