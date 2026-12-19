// SPEC-011: screens and transitions: world choice, leaveLevel, giveReward, resetWorld (the client wrapper of buildGame), the
// level banner, startGame, nextLevel, the modes, the shop tabs, the map and level card, the story and its scenes,
// resetMenus, toMap, toHome. Client module (moved out of index.html in Phase C).

import { G } from "../core/active.js";
import { BONUS_WORLDS, BOSSES, CFG, levelsPerWorld, MAIN_WORLDS, worldIndex, WORLDS } from "../core/config.js";
import { addCoins, progress, worldProgress } from "../core/economy.js";
import { clearEvents, logEvent } from "../core/events.js";
import { createGame, newInput, teamSize, useGame } from "../core/game.js";
import { levelType } from "../core/level/generate.js";
import { bossFor } from "../core/mood.js";
import { applyGain, computeReward, worldComplete } from "../core/progress-rules.js";
import { trickOf } from "../core/tricks/index.js";
import { canUseKit, levelResult } from "../core/rules.js";
import { clamp, newFrameLock, newRng, seedRandom as seedStream } from "../core/util.js";
import { L, lang, LANGS } from "../i18n.js";
import { SCENE_IDS, STORY, TUTORIAL_SCENES } from "../story.js";
import { STORY_ART } from "./art.js";
import { closeNameInput, nameInput, sticks } from "./devices.js";
import { entitlement, isOpenNow, worldOpenNow } from "./entitlement.js";
import { bookPage, foundFind, openAlbum, ownedFindIds } from "./finds.js";
import { foundSecret, newSecretsView } from "./secrets.js";
import { LOOK } from "./look.js";
import { ports } from "./ports.js";
import { previewDataOf } from "./preview-data.js";
import { botOutfit, endTryOn, makeLook, playBigSkin, playLook } from "./outfits.js";
import { saveProgress, setLang } from "./progress.js";
import { openedWardrobe } from "./rewards.js";
import { adoptStale, answerLang, setLastWorld, setSoundSetting } from "./save.js";
import { PHONE } from "./screen.js";
import { cancelPending, playSound, winCountSounds } from "./sound.js";
import { inWardrobe, mode, ringReset, screenChanged, setModeValue, ui } from "./state.js";
import { camSnap } from "./three/camera.js";
import { practiceStep, setPracticeStep, setTutorial, tutorialPages } from "./tutorial-data.js";
import { rebuild3D } from "./three/characters.js";
import { applyPendingTier } from "./three/tier.js";
import { dropTextPictures } from "./ui/text.js";

// SPEC-012 AC 1c: the screen is the client's (the core has only the game's phase, G.phase). mode — one of MODES; lastReward — the
// reward of the last level paid (payLevel's result: the win screen shows it), null after a new game is built
export let lastReward = null;
// SPEC-012 AC 1f: a screen change resets the menus' state that belongs to the screen left (drawing changes no state): the shop
// tab and wardrobe page outside the shop, the map's hint outside the map, the world page's background outside the map and its
// card, the name input outside the wardrobe
export function setMode(v) {
  if (mode === "win" && v !== "win") cancelPending("win");   // SPEC-047: the stars and coins of the win screen stop with it
  if (v === "lose" && mode !== "lose") playSound("lose");   // SPEC-047: the lose jingle (the game has no loss today: this screen is only opened by tests)
  if (v !== "play") for (const inp of Object.values(G.inputs || {})) { inp.kiss = false; inp.kit = false; inp.act = false; }   // a press never fires after the game left play
  if (v !== "play") sticks.clear();                         // SPEC-038: a finger of the level (a lost pointerup too) never steers the next one
  setModeValue(v);
  screenChanged();                                          // SPEC-025 AC 7d
  if (mode !== "shop") { ui.shopTab = "items"; ui.wardrobePage = "looks"; }
  if (mode !== "map") ui.toast = null;   // SPEC-017: подсказка карты — только пока карта на экране
  if (mode === "levelCard") previewDataOf(G.world, cardLevel);   // SPEC-041: the card's map is made here (logic), drawing only paints it
  if (mode !== "map" && mode !== "levelCard") ui.mapBgCache = null;   // фон страницы мира не держим в памяти вне карты
  if (nameInput && !inWardrobe()) closeNameInput(false);
  return mode;
}
export function setLastReward(v) { return (lastReward = v); }
// a kiss or a kit needs the play screen too (pause: the client does not step the game, and the buttons do nothing)
export const canKitNow = l => mode === "play" && canUseKit(l);
// the Little Ones THIS DEVICE plays (SPEC-013 H3): online, his one hero (the view game's slot — the other kids are drawn from the Room); otherwise the first G.players kids. The buttons, badges
// and hints of the HUD read the kid they are for from here — never littles[0]
// SPEC-050 AC 8: online with no hero of this device on screen (the result screen: onlineSlot is -1 while onlinePlay is still true) — none, not the first G.players kids of the menus' showcase game
export const myHeroes = () => (ui.onlinePlay ? (ui.onlineSlot >= 0 && G.littles[ui.onlineSlot] ? [G.littles[ui.onlineSlot]] : []) : G.littles.slice(0, G.players));
// the charges of the glove a kid holds: online each kid's own count (the Room's, in the snapshot), else the save's
export const gloveLeft = (l, g) => (ui.onlinePlay ? l.gloveCharges : progress.inv[g]);
// SPEC-012 AC 3: the 💋 / 🩹 keys and buttons press the player's input slot; the next step fires them (at its start)
const press = (pi, k) => { if (ui.onlinePress) { if (mode === "play") ui.onlinePress(k); return; } const l = G.littles[pi];   // SPEC-013: online, the Room decides what a press does
   if (mode !== "play" || !l || l.kind !== "player") return; (G.inputs[l.slot] || (G.inputs[l.slot] = newInput()))[k] = true; };
export const pressKiss = pi => press(pi, "kiss");
export const pressKit = pi => press(pi, "kit");
// ---------- SPEC-012 AC 6 / 6b / 10: the client applies the game's events ----------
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
let unlockDue = false;   // a level opened with the last win: the map's `unlock` sound is due (showOpenedWorld)
const INV_KEY = Object.freeze({ kiss: "kisses", kit: "rescues" });
// the world change a win brings (computeReward's `world`: the level's stars, the next level): into the save, never lowering what is there — the one place a single game and an online result both use
function applyWorldGain(w) {
  if (applyGain(progress, w)) unlockDue = true;   // SPEC-047: the map plays the unlock sound when it shows the new level
  setLastWorld(w.name);
}
// the level ended (the result event, or leaving early): the reward — computeReward, applied to progress and the coin book line by
// line (each saved, as before); → the reward the win screen shows, or null (a practice game pays nothing)
function payLevel(result) {
  if (!adoptStale(true)) return null;                       // SPEC-071: the newest save of another window is taken first and the result is paid on it; an erase on purpose pays nothing (the page reloads)
  G.rewardDue = false;
  if (G.tutorialGame) return null;                          // SPEC-029: тренировка не платит и ничего не открывает
  const c = computeReward(progress, result, entitlement());
  if (c.world) applyWorldGain(c.world);
  for (const ln of c.lines) { addCoins(ln.reason, ln.amount); saveProgress(); }
  return c.reward;
}
// one event of the game (drainEvents hands them over after the step, in order): star coins and spent charges go into the saves at
// once (quitting mid-level keeps them), the result pays the level and opens the win screen, a practice win goes on with the tutorial
export function applyGameEvent(e) {
  if (e.type === "coins") { addCoins(e.reason, e.amount, e); saveProgress(); }
  else if (e.type === "found") foundFind(e.id);   // SPEC-076: a hidden sticker is in the save at once
  else if (e.type === "secret") foundSecret(e);   // SPEC-077: a joke secret is in the save at once
  else if (e.type === "spent") { const k = e.kind === "glove" ? e.glove : INV_KEY[e.kind]; progress.inv[k] = Math.max(0, (progress.inv[k] ?? 0) - 1); saveProgress(); }   // never below 0 (an online level: a Room's count may differ from this save's)
  else if (e.type === "result" && settledGame === G) { payRainLate(e); setMode("win"); }   // SPEC-025 AC 14b: paid when the app was hidden — not again (SPEC-051: but the rain's coins collected since are)
  else if (e.type === "result") { lastReward = payLevel(e); setMode("win"); noteOpenedWorld(lastReward); winCountSounds(lastReward); }   // SPEC-047: the stars and coins are counted in sound
  // SPEC-039: a practice win goes on with the tutorial in fx.js (drainEvents → tutorialNext): flow.js does not import tutorial.js
}

// выбор мира в меню (карточка, ↑/↓, крестовина геймпада): запоминается, показывается новый открытый уровень мира.
// SPEC-016/030: закрытый мир выбрать нельзя (__bb.world — без проверки, для тестов и отчёта баланса)
export function selectWorld(w) {
  ui.mapTab = null;
  if (!WORLDS.includes(w) || w === G.world || !isOpenNow(w)) return;
  G.world = w; ui.toast = null; ui.worldBanner = null; screenChanged();   // SPEC-017: подсказка карты была про прошлый мир (SPEC-030: и плашка «открыт»)
  setLastWorld(G.world); saveProgress();
  G.level = worldProgress().unlocked;
  playWorld(G.players);
}
// ←/→: следующий открытый мир по сюжету (по кругу), закрытые пропускаются. SPEC-045: мир, закрытый покупкой (🎁), не пропускается — кольцо встаёт на его вкладку
// (ui.mapTab; страницу показать нечего), Enter / A открывают карточку «Полная игра» (openMapTab); а закрытый прогрессом — пропускается, как раньше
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
// выход из идущего уровня до победы (пауза → Меню, перезапуск или другой уровень): платим только обнимашки.
// Последнее сердечко уже снято (pendingWin идёт) — это победа: засчитываем её, как если бы досмотрели (правило детей: обнял — победил)
function leaveLevel() {
  dropTextPictures();   // SPEC-102: the names of this level are not needed any more
  // SPEC-051: a win settled on hide, the rain went on, and the kid leaves in it: what he collected since is paid now (the result event will not come); settledRain makes a second call pay nothing
  if (!G.tutorialGame && settledGame === G && G.phase === "rain" && (mode === "play" || mode === "pause")) payRainLate({ stats: { rainCoins: G.stats.rainCoins } });
  if (G.tutorialGame || !G.rewardDue || (mode !== "play" && mode !== "pause")) return;   // SPEC-029: тренировка не платит
  // SPEC-051: leaving during the coin rain is the win (already logged) plus the coins collected so far (levelResult carries them)
  if (G.phase === "rain") giveReward(true);
  else if (G.pendingWin > 0) { G.pendingWin = 0; logEvent("win", {}); giveReward(true); } else giveReward(false);
}
// SPEC-025 AC 14b: the app is hidden while the win is already decided (the Big One's hearts at 0, the hug end or the kind walk
// running): the win is recorded and saved now, as leaving the level records it (its full reward, hugs line included); the level
// goes on when the app comes back, and its result event then pays nothing (settledGame). Nothing else is settled on hide
let settledGame = null, settledRain = 0;   // settledRain: the rain coins that settling already paid
// SPEC-051: the win was settled in the middle of the kind walk or the rain; the coins the rain gave after that are paid now as one more `rain` line and the win screen's line shows the whole count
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
  if (G.tutorialGame || !G.rewardDue || (mode !== "play" && mode !== "pause") || !(G.pendingWin > 0 || G.phase === "rain") || G.big.hp > 0) return false;   // SPEC-051: or the coin rain is on
  settledGame = G; settledRain = G.stats.rainCoins ?? 0;
  giveReward(true);
  return true;
}
// SPEC-025 AC 14d: the one "back" (Escape, the back buttons, __bb.goBack; later the system Back of a native wrapper) — today's
// Escape per screen: play → pause, pause → play, a menu → its parent, win / lose → the map; the home screen: the Leave dialog (SPEC-033, D-14)
const BACK_TO = { map: "home", settings: "home", grownups: "settings" };   // the screens whose back is one fixed screen (SPEC-075: Settings → home, the grown-ups screen → Settings)
export function goBack() {
  if (mode !== "play" && mode !== "home") playSound("back");   // SPEC-047: a menu goes back, and so does leaving the pause (playing the level is not a back, the home screen opens the Leave dialog)
  if (BACK_TO[mode]) setMode(BACK_TO[mode]);
  else if (mode === "levelCard") { if (ui.tip) closeTip(); else closeCard(); }
  else if (mode === "story") storyBackKey();
  else if (mode === "scene") sceneSkip();
  else if (mode === "shop") { if (inWardrobe() && ui.wardrobePage === "friends") backToWardrobe(); else closeShop(); }
  else if (mode === "play") pauseGame();
  else if (mode === "pause") resumeGame();
  else if (mode === "win" || mode === "lose") toMap();
  else if (mode === "home") { if (ui.homeBack) ui.homeBack(); }   // SPEC-033: "Leave the game?" (back.js)
  else if (mode === "online") { if (ui.onlineBack) ui.onlineBack(); }   // SPEC-013: the online screens go back one step (ui/online.js)
  else if (mode === "lang") { answerLang(); setMode("home"); }   // SPEC-032: Escape on the language screen keeps English (the default) — answered
}
// клиент: награда уровня (payLevel по levelResult) и мир, который она открыла
export function giveReward(win) { lastReward = payLevel(levelResult(win)); noteOpenedWorld(lastReward); }
// SPEC-030: победа открыла главный мир — карта переключится на него, когда откроется
export function noteOpenedWorld(r) { if (r && r.worldOpened) ui.openedWorld = r.worldOpened; }

// ---------- SPEC-012 AC 1d: the client's games ----------
// Every build makes a new game object (createGame) and makes it the active game G (what the scene shows and __bb reads). A
// playable game (startGame, selectWorld, the end of a practice game) draws the local rng stream localRng — one stream for
// all local games, seeded by seedRandom (window.__bbSeed, __bb.seedRandom); any other build (the menus' backdrop: the
// showcase, made by resetWorld) takes a copy of that stream's state, so it never draws it. The new game carries over what
// the session keeps from game to game (KEEP: the event log until the next level starts, the ids, the practice game and
// the autopilot switches). Wardrobe, glove and try-on changes re-dress the shown game (redress) instead of a build.
const localRng = newRng();
export function seedRandom(n) { seedStream(n, localRng); }
export const rngDraws = () => localRng.draws;
const KEEP = Object.freeze(["events", "eventsHead", "rewardDue", "itemSeq", "starSeq", "kissSeq", "autoOn", "autoStyle"]);
// the looks of n players, the bots and the Big One from the wardrobe (the game only carries them)
const looksFor = (n, practice = G.practice) => ({ players: [playLook("p1"), playLook("p2")], bots: Array.from({ length: teamSize(practice) - n }, (_, bi) => makeLook(botOutfit(bi))), big: playBigSkin() });
// SPEC-012 AC 2: the slots of a local game — n players p1…pn (look, glove, upgrades from the saves), the bots with their looks,
// the Big One (a bot) in the wardrobe's look; the shared stock of local play (one pool for p1/p2)
function localSlots(n) {
  const looks = looksFor(n, practiceStep);
  return [...Array.from({ length: n }, (_, i) => ({ slot: "p" + (i + 1), kind: "player", look: looks.players[i], glove: progress.equip[i] ?? "none", upgrades: progress.upgrades })),
    ...looks.bots.map((look, bi) => ({ slot: "bot" + (bi + 1), kind: "bot", look })), { slot: "big", kind: "bot", skin: looks.big }];
}
const localStock = () => ({ shared: true, kisses: progress.inv.kisses, kits: progress.inv.rescues, gloves: { mittens: progress.inv.mittens, mega: progress.inv.mega } });
// the client's per-game view state from scratch: texts, particles, shake, sticks, the reset button, the menu spin of the Big One
export function clearView() { ui.texts = []; ui.particles = []; ui.shake = 0; sticks.clear(); ui.resetArmed = false; ui.menuSpin = 0; ui.waves = []; ui.kitHintT = 0; ui.heardHintT = 0; ui.freezeT = 0; ui.rainFadeT = 0; ui.found = null; ui.secretNote = null; }
function buildLocal(n, playable) {
  if (PHONE) n = 1;                  // на телефоне играет один (SPEC-005)
  clearView();
  ui.frameLock = newFrameLock();
  ui.acc = CFG.STEP_PHASE * CFG.STEP;   // SPEC-034: a new game — the accumulator starts a quarter step in (away from the step boundary: no stalls at 60 Hz)
  ui.tiptoe = [false, false];        // SPEC-032 AC 1: кнопка 👣 — выключена в начале каждого уровня
  ui.secrets = newSecretsView();     // SPEC-077: the jokes that last (cone, cap, poses) start from nothing with every game
  const keep = Object.fromEntries(KEEP.map(k => [k, G[k]]));
  lastReward = null;
  useGame(createGame({ world: G.world, n: G.level, mode: "local", slots: localSlots(n), stock: localStock(), finds: ownedFindIds(), practice: practiceStep, replay: !!worldProgress(G.world)?.won?.[G.level], rng: playable ? localRng : { s: localRng.s, draws: 0 }, keep }));
}
// новая игра мира и уровня меню (G.world, G.level): правило телефона (играет один), виды из гардероба; надписи, частицы, тряска и
// джойстики — с нуля. resetWorld — витрина меню (showcase), playWorld — игра, в которую играют
export function resetWorld(n) { buildLocal(n, false); }
export function playWorld(n) { buildLocal(n, true); }
// SPEC-012 AC 1d: the wardrobe, a glove or a try-on changed — the shown game wears the new looks (models rebuilt), nothing else changes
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
  // short — короткий вариант для телефона, если полный не влез (SPEC-006 AC 13); tiny — самый короткий, без мира (SPEC-016: с длинным
  // именем мира — «Футбольное поле» — и широким шрифтом не влезал и короткий); place — место на телефоне, выбирается при первом показе
  ui.banner = { text: L().levelIntro(wn, G.level, tn), short: L().levelIntroShort(wn, G.level, tn), tiny: L().levelIntroTiny(wn, G.level, tn), t: 0, place: null };
}
export const bannerAlpha = () => !ui.banner ? 0 : clamp(Math.min(ui.banner.t, LOOK.BANNER_TIME - ui.banner.t) / LOOK.BANNER_FADE, 0, 1);
// camSnap: начало уровня — камера телефона сразу у героя (в resetWorld нельзя: он же открывает меню, где камера показывает всю карту)
// SPEC-030: начатый уровень снимает плашку и несостоявшийся переход карты в открытый мир (не показывать их игрой позже)
// SPEC-049 AC 6: the pending switch is cleared BEFORE leaveLevel — a win still pending (Retry from the pause) is paid there and opens the world: its banner shows when the map comes
export function startGame(n) { if (onlineHolds()) return; ui.warm = null; applyPendingTier(false); ui.openedWorld = null; ui.worldBanner = null; leaveLevel(); endTryOn(); clearEvents(); playWorld(n); setMode("play"); G.rewardDue = true; mapSel = null; showBanner(); camSnap(); }
// следующий уровень того же мира; после последнего мир пройден — на карту уровней
// SPEC-025 AC 7d: never past the open level (a stale double tap, a test that set the level) — then the map
export function nextLevel() { if (ui.onlineResult) { if (ui.onlineDone) ui.onlineDone(); return; }   // SPEC-013: the online result screen goes back to the room
  if (G.level >= levelsPerWorld() || G.level + 1 > worldProgress().unlocked) { toMap(); return; } G.level = G.level + 1; withScene(sceneBefore(G.world, G.level), () => startGame(G.players)); }
// ---------- SPEC-017: экраны и переходы между ними ----------
// home — главный экран; map — карта уровней (levelCard — карточка уровня поверх неё); story — история; shop — магазин с вкладками
// SPEC-022: scene — заставка истории (комикс в начале, босс, бонусный мир, конец) поверх меню
// SPEC-032: lang — the language screen of the very first launch (ui/lang.js)
// магазин: вкладка (вне магазина снова «items»), страница гардероба (наряды или имена друзей), куда ведёт «Готово»
const SHOP_TABS = Object.freeze(["progress", "album", "items", "wardrobe", "upgrades"]);   // SPEC-026: «Прогресс» персонажа — первая; SPEC-076: the Album second — the views of the screen, the order the keys and the pad step through
// SPEC-089: the Album is no tab of the row: the buttons of Progress open it, and Progress is drawn as the chosen tab while it is open
export const ROW_TABS = Object.freeze(SHOP_TABS.filter(k => k !== "album"));
export const rowTab = () => (ui.shopTab === "album" ? "progress" : ui.shopTab);   // the tab of the row that is chosen
let shopBack = "home";
export function setShopTab(k) {
  if (!SHOP_TABS.includes(k)) return;
  closeNameInput(true); screenChanged(); ui.shopTab = k; ui.wardrobePage = "looks"; ui.resetArmed = false; ui.album.big = null;
  if (k === "album") openAlbum(); else if (k === "wardrobe") openedWardrobe();   // (SPEC-078: a new reward is seen)
}
// SPEC-076 AC 11: the album's page turns by d (one page per world): → false at the first / last page (a key then moves on to the next tab)
export function albumTurn(d) {
  const to = clamp(ui.album.page + d, 0, bookPage());
  if (to === ui.album.page) return false;
  Object.assign(ui.album, { page: to, big: null, focus: null }); screenChanged();
  return true;
}
// ←/→ и крестовина: вкладки по кругу
export const switchShopTab = (d = 1) => setShopTab(SHOP_TABS[(SHOP_TABS.indexOf(ui.shopTab) + d + SHOP_TABS.length) % SHOP_TABS.length]);
// SPEC-089: the Album at the Book of secrets (the "Secrets" button of Progress)
export function openSecretsBook() { setShopTab("album"); ui.album.page = bookPage(); }
// SPEC-026: tab — с какой вкладки: с главного (кнопка «Персонаж») — «Прогресс»; отовсюду ещё (победа, проигрыш) — «Вещи», как раньше
export function openShop(back = "home", tab = "items") { setMode("shop"); ui.shopTab = SHOP_TABS.includes(tab) ? tab : "items"; ui.wardrobePage = "looks"; shopBack = back; ui.resetArmed = false; ui.album.big = null; if (ui.shopTab === "album") openAlbum(); else if (ui.shopTab === "wardrobe") openedWardrobe(); }
export function closeShop() { if (ui.album.big !== null) { ui.album.big = null; screenChanged(); return; }   // (a sticker shown big closes first: Back, Escape, B)
  closeNameInput(true); if (shopBack === "map") { mapSel = null; setMode("map"); showOpenedWorld(); } else setMode("home"); }
export function openFriends() { closeNameInput(true); ui.wardrobePage = "friends"; screenChanged(); }
export function backToWardrobe() { closeNameInput(true); ui.wardrobePage = "looks"; screenChanged(); }
// ---------- SPEC-017: карта уровней ----------
// мир карты — G.world (выбор мира — selectWorld, он же запоминает progress.lastWorld); mapSel — остановка с кольцом выбора
// (клавиатура, геймпад) в этом мире, null — следующий уровень; toast — короткая подсказка внизу карты { text, t };
// cardLevel — уровень открытой карточки; mapSwipe — палец/мышь, нажатые на карте (смена мира — на отпускании)
export let mapSel = null, cardLevel = 1;
function showOpenedWorld() {
  const w = ui.openedWorld, unlocked = unlockDue;
  ui.openedWorld = null; unlockDue = false;
  if (!w || !isOpenNow(w)) { if (unlocked) playSound("unlock"); return; }   // SPEC-047: a new level (unlock) or a new world (world_open) on the map
  selectWorld(w); mapSel = null;
  ui.worldBanner = { world: w, t: LOOK.MENU_LOOK.map.openedTime };
  playSound("world_open");
}
// следующий уровень мира: первый открытый, ещё не выигранный (0 — такого нет)
export function nextStop(w = G.world) {
  const p = progress.worlds[w];
  for (let n = 1; n <= Math.min(p.unlocked, levelsPerWorld()); n++) if (!p.won[n]) return n;
  return 0;
}
// карта открывается на последнем мире (progress.lastWorld); если он пройден целиком — на первом открытом мире с невыигранным уровнем
function mapStartWorld() {
  const lw = isOpenNow(progress.lastWorld) ? progress.lastWorld : WORLDS[0];
  return worldComplete(lw, progress) ? WORLDS.find(w => isOpenNow(w) && !worldComplete(w, progress)) ?? lw : lw;
}
export function openMap() { selectWorld(mapStartWorld()); mapSel = null; setMode("map"); showOpenedWorld(); }
export const mapSelN = () => (mapSel && mapSel.world === G.world ? mapSel.n : nextStop() || levelsPerWorld());
export function moveMapSel(d) { ui.mapTab = null; mapSel = { world: G.world, n: clamp(mapSelN() + d, 1, levelsPerWorld()) }; }
function showToast(text) { ui.toast = { text, t: LOOK.MENU_LOOK.map.toastTime }; }
// время подсказок карты (кадр меню; тесты шагают его __bb.mapTick): подсказка гаснет сама; SPEC-030: «<мир> открыт!» — тоже, пока видна карта
export function mapTick(dt) {
  if (ui.toast && (ui.toast.t -= dt) <= 0) ui.toast = null;
  if (ui.worldBanner && mode === "map" && (ui.worldBanner.t -= dt) <= 0) ui.worldBanner = null;
}
// остановка: открытая — карточка уровня, закрытая — «Сначала пройди уровень n − 1»
export function chooseStop(n) {
  mapSel = { world: G.world, n };
  if (n > worldProgress().unlocked) { showToast(L().lockedLevel(n - 1)); playSound("nope"); return; }   // SPEC-047: locked
  showCard(n);
}
// SPEC-041: открыть карточку уровня n (chooseStop — для открытых; закрытый уровень карточка тоже умеет нарисовать — затемнённая картинка с замком; тест)
export function showCard(n) {
  cardLevel = n;
  ui.warm = n <= worldProgress().unlocked ? { world: G.world, level: n } : null;   // SPEC-040 AC 4: warm.js builds an open level's 3D while the card is shown (never a closed one)
  setMode("levelCard");   // (builds the card's map data first: it fills the level cache, so the warm-up's game stage does not search the level again)
  ui.tip = null; ui.tipPlay = null;   // SPEC-048 AC 6: the "New here!" card no longer comes with the level card: it comes after Play (playCard), alone
}
// SPEC-042 AC 11: the world's trick card has not been shown yet (tests set window.__bbNoTips, like __bbNoIntro: only the tests of the card itself see it)
export const tipDue = w => window.__bbNoTips !== true && trickOf(w) !== null && isOpenNow(w) && !progress.seen["trick_" + w];   // (TRICKS_ON 0: no trick, no card)
// the ? button of the level card shows it again; OK / ✕ / Back close it (back to the level card)
// SPEC-048 AC 6: after Play on a world's level 1 (playCard) it comes alone — the level card closed first, the level loads behind it (ui.warm stays): OK
// (okTip) starts the level; Back / Esc / ✕ (closeTip) go to the map and the tip stays due (seen is taken back: the kids did not see it)
export function openTip() {
  ui.tip = G.world; ui.tipPlay = null; screenChanged();
  if (!progress.seen["trick_" + G.world]) { progress.seen["trick_" + G.world] = true; saveProgress(); }   // shown through the ? button: seen (AC 6), so Play does not show it again
}
export function closeTip() {
  if (ui.tipPlay) { const w = ui.tip; ui.tip = null; ui.tipPlay = null; progress.seen["trick_" + w] = false; saveProgress(); closeCard(); return; }
  ui.tip = null; screenChanged();
}
export function okTip() {
  const players = ui.tipPlay;
  ui.tip = null; ui.tipPlay = null;
  if (players) startCardLevel(players); else screenChanged();
}
// вкладка мира: закрытый мир не выбирается — только подсказка (SPEC-030: главный — какой мир пройти)
// подсказка закрытого мира (по worldOpen): нужен главный мир — «Пройди <его>, чтобы открыть <этот>!», иначе — прежняя строка бонусных
// SPEC-045: a world only the Full game opens → "More worlds are waiting! Ask a grown-up." (no price, no word about buying)
export const lockedText = w => { const o = worldOpenNow(w); return o.reason === "purchase" ? L().moreWorlds : o.needs ? L().lockedWorld(o.needs, w) : L().lockedBonus; };
// SPEC-045 AC 3: a purchase-locked tab opens the "Full game" card (ui/grownups.js openFullCard, through the port), not a toast
export function tapWorldTab(w) {
  const o = worldOpenNow(w);
  if (o.open) selectWorld(w); else if (o.reason === "purchase") ports.openFullCard(); else showToast(lockedText(w));
}
export const closeCard = () => { ui.warm = null; ui.tip = null; ui.tipPlay = null; setMode("map"); };
// «Играть» на карточке: тот же startGame, что и раньше (resetWorld → loadLevel, надпись уровня, камера телефона)
function startCardLevel(players) { G.level = cardLevel; withScene(sceneBefore(G.world, G.level), () => startGame(players)); }   // SPEC-022: сначала заставка, если пора
export function playCard(players) {
  if (cardLevel > worldProgress().unlocked) { toMap(); return; }
  // SPEC-048 AC 6 (SPEC-042 AC 11): "New here!" — the first Play of this world's level 1: the tip card alone first (progress.seen.trick_<world> is set as it shows)
  if (cardLevel === 1 && tipDue(G.world)) { ui.tip = G.world; ui.tipPlay = players; progress.seen["trick_" + G.world] = true; saveProgress(); screenChanged(); return; }
  startCardLevel(players);
}
// ---------- SPEC-017: история — главы по порядку и страница «Как играть» ----------
// storyCh — глава на экране; storyBack — куда ведёт «назад» (главный экран или карточка уровня); storyPage — «chapters» или «rules»
export let storyCh = 0, storyBack = "home";
// SPEC-075: the Settings screen; `pick`: the row the ring starts on ("picture", from the quality note) — null: no ring until a key is pressed
export function openSettings(pick = null) { ringReset(ui.settings); ui.settings.pick = pick; setMode("settings"); }
export function openStory(id = STORY[0].id, back = "home") { storyCh = Math.max(0, STORY.findIndex(c => c.id === id)); storyBack = back; ui.storyPage = "chapters"; setMode("story"); }
const closeStory = () => { setMode(storyBack === "levelCard" ? "levelCard" : "home"); };
export const storyStep = d => { storyCh = clamp(storyCh + d, 0, STORY.length - 1); screenChanged(); };
// the story's page: "chapters" or "rules" (How to play)
export function setStoryPage(p) { ui.storyPage = p; screenChanged(); }
export const storyBackKey = () => { if (ui.storyPage === "rules") setStoryPage("chapters"); else closeStory(); };
// глава видна: начало — всегда; мир — когда он открыт (SPEC-030: worldOpen); конец — после 20-го уровня Школы
export function chapterOpen(c) {
  if (WORLDS.includes(c.id)) return isOpenNow(c.id);
  return c.id === "ended" ? progress.worlds.school.won[levelsPerWorld()] === true : true;
}
const storyOf = id => STORY.find(c => c.id === id);
// страницы: { art, crop ([x, y, w, h] — доли картинки или null — вся), text, bubbles? } или { thanks: true } (карточка «Спасибо» после финала)
export function scenePages(id) {
  if (TUTORIAL_SCENES.includes(id)) return tutorialPages(id.slice("tutorial_".length));   // SPEC-029
  if (id === "intro") return LOOK.MENU_LOOK.scene.panels.map((crop, i) => ({ art: STORY_ART.began, crop, text: storyOf("began").captions[lang][i],
    bubbles: [{ i, text: storyOf("began").bubbles[lang][i] }] }));   // SPEC-026: слова папы в облачке этой клетки
  if (id === "ending") return [{ art: STORY_ART.ended, crop: null, text: storyOf("ended").text[lang] }, { thanks: true }];
  const [kind, w] = id.split("_");
  return [{ art: STORY_ART[w], crop: null, text: kind === "boss" ? storyOf(w).boss[lang] : storyOf(w).text[lang] }];
}
// opts.mark — отметить показанной, когда с неё уходят (сама открылась: запуск, уровень, финал; пересмотр из «Истории» — нет);
// opts.play — перед уровнем: на последней странице «▶ Играть»
// SPEC-029: opts.skip — своё «Пропустить» (обучение: сразу в конец; кнопка на каждой странице), а «Дальше» после последней — then
export function openScene(id, then = null, opts = {}) {
  if (!SCENE_IDS.includes(id) && !TUTORIAL_SCENES.includes(id)) return false;
  if (id.startsWith("boss_")) playSound("boss_sting");   // SPEC-047: the card before a boss
  ui.storyScene = { id, page: 0, then, mark: opts.mark !== false && SCENE_IDS.includes(id), play: !!opts.play, skip: opts.skip || null, back: !!opts.back };
  setMode("scene");
  return true;
}
export const scenePageCount = () => (ui.storyScene ? scenePages(ui.storyScene.id).length : 0);
// заставка досмотрена (или пропущена): отметить показанной и — к тому, что дальше
function sceneDone() {
  const sc = ui.storyScene;
  ui.storyScene = null; setMode("home");                       // без заставки — просто на главный экран
  if (!sc) return;
  if (sc.mark && !progress.seen[sc.id]) { progress.seen[sc.id] = true; saveProgress(); }   // показана — отмечаем, когда с неё ушли
  if (sc.then) sc.then();
}
// пропустить (Escape, B, «Пропустить») — сразу к тому, что дальше (SPEC-029: или своё skip — обучение пропускается целиком)
export function sceneSkip() {
  const sc = ui.storyScene;
  if (sc && sc.skip) { ui.storyScene = null; sc.skip(); } else sceneDone();
}
// дальше (Enter, пробел, A, тап, «Дальше» / «Играть» / «Готово»): следующая страница, после последней — к тому, что дальше
export function sceneNext() { if (ui.storyScene && ui.storyScene.page < scenePageCount() - 1) { ui.storyScene.page++; screenChanged(); playSound("page"); } else sceneDone(); }
export function scenePrev() { if (ui.storyScene && ui.storyScene.page > 0) { ui.storyScene.page--; screenChanged(); playSound("page"); } }
// SPEC-032 AC 8: «◀ Назад» листалки (opts.back): страница назад, на первой — выход (как «Пропустить»)
export function sceneBack() { if (ui.storyScene && ui.storyScene.page > 0) scenePrev(); else sceneSkip(); }
// заставка перед уровнем (мир, n), если её ещё не показывали: босс — перед 20-м уровнем основного мира, бонусный мир — перед
// любым своим уровнем (первый раз это его первый уровень)
function sceneBefore(world, n) {
  const id = bossFor(world, n) ? "boss_" + world : BONUS_WORLDS.includes(world) ? "bonus_" + world : null;
  return id && !progress.seen[id] ? id : null;
}
function withScene(id, go) { if (id) openScene(id, go, { play: true }); else go(); }
// финал: после первой победы 20-го уровня Школы (экран победы или выход через паузу, который засчитал победу) — «Как всё закончилось»
// и «Спасибо» перед картой, главным экраном или магазином
const endingDue = () => !!lastReward && lastReward.win && lastReward.world === MAIN_WORLDS.at(-1) && lastReward.worldDone && !progress.seen.ending;
// глава истории → её заставка (посмотреть ещё раз); после неё — снова эта глава
const chapterScene = c => (c.id === "began" ? "intro" : c.id === "ended" ? "ending" : Object.hasOwn(BOSSES, c.id) ? "boss_" + c.id : "bonus_" + c.id);
export function watchChapter() {
  const c = STORY[storyCh], ch = storyCh;
  if (!chapterOpen(c)) return;
  openScene(chapterScene(c), () => { setMode("story"); storyCh = ch; ui.storyPage = "chapters"; }, { mark: false });
}
// всё состояние экранов меню — как при запуске (тесты: resetGame); SPEC-029: и обучения нет
export function resetMenus() {
  document.getElementById("leave")?.remove();   // SPEC-033: the Leave dialog (back.js) is not left over a reset menu
  closeNameInput(false); ui.tip = null; ui.tipPlay = null; ui.shopTab = "items"; ui.wardrobePage = "looks"; shopBack = "home"; mapSel = null; ui.toast = null; cardLevel = 1; ui.mapSwipe = null; ui.openedWorld = null; ui.worldBanner = null;
  storyCh = 0; storyBack = "home"; ui.storyPage = "chapters"; ui.storyScene = null; setTutorial(null); setPracticeStep(0);
  ringReset(ui.settings); ui.settings.pick = null; ringReset(ui.grown);
}
// SPEC-068 AC 3: no local game is built over an online one. SPEC-013: the online result screen goes back to the room; SPEC-050: with the "started the next level" card up, B / Q / Escape / the system Back
// (all end here) answer it — Leave (Enter / A / Start are nextLevel: Join). In the level: "Leave the room?"
function onlineHolds() {
  if (!ui.onlinePlay) return false;
  if (!ui.onlineResult) ui.onlineBack?.();
  else if (ui.onlineNext) ui.onlineNext.leave();
  else ui.onlineDone?.();
  return true;
}
export function toMap() {
  if (onlineHolds()) return;
  leaveLevel();
  if (endingDue()) { openScene("ending", toMap); return; }   // SPEC-022: сначала финал истории
  const w = ui.openedWorld;                                     // SPEC-030: победа открыла мир — карта переходит в него (selectWorld строит его уровень)
  if (!(w && w !== G.world && isOpenNow(w))) resetWorld(G.players);
  mapSel = null; setMode("map");                               // кольцо — снова на следующем уровне
  showOpenedWorld();
}
export function toHome() {
  if (onlineHolds()) return;
  leaveLevel();
  if (endingDue()) { openScene("ending", toHome); return; }  // SPEC-022: сначала финал истории
  resetWorld(G.players); setMode("home"); ui.worldBanner = null;
}
export const resumeGame = () => { setMode("play"); };
export const retryLevel = () => startGame(G.players);
// экран итогов → магазин; «Готово» в магазине ведёт на карту. После победы — уже следующий уровень (как «Дальше»)
export function shopAfterWin() {
  if (ui.onlineResult) { if (ui.onlineDone) ui.onlineDone(); return; }
  if (endingDue()) { openScene("ending", shopAfterWin); return; }   // SPEC-022: сначала финал истории
  G.level = clamp(G.level + 1, 1, worldProgress().unlocked); resetWorld(G.players); openShop("map");
}
export function shopAfterLose() { resetWorld(G.players); openShop("map"); }
export const nextLang = () => setLang(LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]);
export const toggleSound = () => setSoundSetting("sfx", !ui.sfx);     // SPEC-047 AC 9: the Sounds switch (key M)
export const toggleMusic = () => setSoundSetting("music", !ui.music);   // the Music switch (key N)

// ---------- SPEC-013 step 5: an online level (online/play.js) ----------
// pause — or, in an online level, the question whether to leave (the Room does not wait for anyone): onlineHolds asks it
export function pauseGame() { if (!onlineHolds()) setMode("pause"); }
// the view game of an online level becomes the active game and the play screen opens (nothing of it is paid locally: rewardDue is off)
export function openOnlineLevel(game) {
  ui.warm = null; applyPendingTier(false); endTryOn();
  clearView();
  ui.frameLock = newFrameLock(); ui.acc = CFG.STEP_PHASE * CFG.STEP; ui.tiptoe = [false, false]; ui.secrets = newSecretsView();
  lastReward = null;
  useGame(game);
  game.rewardDue = false;
  ui.openedWorld = null; ui.worldBanner = null; mapSel = null;
  setMode("play"); showBanner(); camSnap();
}
// the level is over on this screen: the menus' showcase game is back and the online screens show the lobby
export function closeOnlineLevel() { lastReward = null; resetWorld(1); setMode("online"); }
// the result of an online level for this kid (online/sim.js resultOf): the coin lines into his save, and for the owner the world's stars and the next level (m.gain)
// SPEC-046 AC 11: the owner applies `gain` through the single-play path and adds "onlineLevel" and "hugs"; a friend adds "onlineShare" and "hugs"; no negative line ("To friends" is on the screen only),
// no zero line. The star coins were paid as picked up
const ONLINE_LINES = Object.freeze(["onlineLevel", "onlineShare", "hugs", "rain"]);   // SPEC-051: + the coin rain's own coins
// What the Room says is checked here, once, before it touches the save (SPEC-068): a world change that names no world or a level, unlock or star count out of range, and a line of an unknown kind
// or an amount that is no whole number, are dropped and logged; an amount over CFG.ONLINE.RESULT_LINE_MAX (no honest level pays so much) is cut to it
const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const goodGain = w => !!w && WORLDS.includes(w.name) && whole(w.n, 1, levelsPerWorld()) && whole(w.unlocked, 1, levelsPerWorld()) && whole(w.stars, 0, CFG.STARS_PER_LEVEL);
const badResult = what => ports.logError(new Error("online result: " + what));
export function applyOnlineResult(m) {
  if (!adoptStale(true)) return;                            // SPEC-071: as payLevel
  if (m.gain) {
    if (goodGain(m.gain)) { applyWorldGain(m.gain); saveProgress(); } else badResult("gain");
  }
  for (const ln of Array.isArray(m.lines) ? m.lines : []) {
    if (!ONLINE_LINES.includes(ln?.reason) || !Number.isInteger(ln.amount)) { badResult("line"); continue; }
    if (ln.amount <= 0) continue;                           // (no zero line, no negative one: "To friends" is on the screen only)
    if (ln.amount > CFG.ONLINE.RESULT_LINE_MAX) badResult("amount");
    addCoins(ln.reason, Math.min(ln.amount, CFG.ONLINE.RESULT_LINE_MAX)); saveProgress();
  }
  if (m.owner) noteOpenedWorld(m.reward);
}
