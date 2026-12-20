// SPEC-013 AC 12 / 14 / 15 (client): an online level on this device — ONE kid plays (his hero); everything the Room decides comes from its snapshots.
// - The view game: the same level the Room built (createGame of the room's world and level: the map, bushes, houses and the world trick's pieces are the same), made the
//   active game so the 3D, the HUD, the mini-map, the arrows and the phone buttons draw it as in a single game. Only your hero is a "player" there; the other kids and Dad are
//   drawn from the snapshots (the kind "bot" of a view-game kid is only how he is drawn: his name is his picked name). The client decides nothing: no push, hug, rescue, item or
//   kiss is computed here (the core's step is never run on the view game).
// - Your hero: predict.js walks him at once from your controls and reconciles with each snapshot's ackSeq; the controls go out as `input` messages of CFG.ONLINE.INPUT_STEPS steps.
// - The others, Dad, the kisses and shots: interp.js samples the two snapshots around now − CFG.ONLINE.INTERP_MS.
// - The events of the snapshots (sounds, pops, bursts…) go through the same effect queue as in a single game (fx.js drainEvents); the economy events (stars picked up, kisses and
//   kits spent) are applied only for YOUR kid, so each kid pays from his own save as it happens.
// - The end: the Room's `result` for this kid → his save (the owner: coins, hugs and the world's stars and next level; the others: their own hugs and star coins), the win screen,
//   "Back to the room". Client module.
import { G } from "../../core/active.js";
import { levelSignature } from "../../core/compat.js";
import { CFG, findById } from "../../core/config.js";
import { L } from "../../i18n.js";
import { progress } from "../../core/economy.js";
import { createGame } from "../../core/game.js";
import { foundFind, ownedFindIds } from "../finds.js";
import { decodeBig, decodeEcon, decodeHud, decodeItem, decodeKiss, decodeLittle, decodeRain, decodeShot, decodeSnake, decodeStar, decodeTrail, decodeTrick } from "../../core/snapshot.js";
import { canAct } from "../../core/world.js";
import { frameSteps, vrand } from "../../core/util.js";
import { BIG_SKINS } from "../../core/wardrobe.js";
import { bannerTick, burst, drainEvents, hintTick, viewTick } from "../fx.js";
import { applyGameEvent, applyOnlineResult, setLastReward } from "../payout.js";
import { closeOnlineLevel, openOnlineLevel } from "../level.js";
import { setMode } from "../nav.js";
import { deviceInput } from "../input.js";
import { botOutfit, makeLook, netDadExtra, netLook } from "../outfits.js";
import { mode, onEndScreen, ui } from "../state.js";
import { applied, econApplied, flushAcks, hooks, leaveRoom, levelMismatch, net, send, sendPing, watchSilence } from "./net.js";
import { readNetStats, resetNetStats, statsFrame, statsSnapshot } from "./netstats.js";
import { hideNetPanel, updateNetPanel } from "../ui/netpanel.js";
import { nameText, resetStep, slotNameText } from "./lobby.js";
import { easePos, interp, lerp, lerpAngle, lerpList, pushSnapshot, resetInterp, sample, samplePos } from "./interp.js";
import { applyHug, applyPickups, confirmMs, filterEvents, latestKeys, predicted, resetPredicted } from "./predicted.js";
import { predictStep, predictor, reconcile, resetPredict, shownPosition } from "./predict.js";

// the keys of the hero (the view game's single player: WASD and the arrows; deviceInput reads l.controls first)
const KEYS = Object.freeze({ up: ["KeyW", "ArrowUp"], down: ["KeyS", "ArrowDown"], left: ["KeyA", "ArrowLeft"], right: ["KeyD", "ArrowRight"] });
const DAD_SKIN = BIG_SKINS.findIndex(q => q.id === "dad");
// what the module keeps (a copy of the readable part is in __bb.online.play)
// called once by main.js: the hook of the results stays for the whole session — a result can come with no level on this screen (a kid still on his win screen, a result kept for a kid who was away)
export function initOnlinePlay() { hooks.result = onResult; hooks.found = onFound; hooks.econ = onEcon; }
const play = { active: false, round: /** @type {any} */ (undefined), game: /** @type {any} */ (null), slot: -1, hero: /** @type {any} */ (null), cur: { mx: 0, my: 0, tiptoe: false }, pk: false, pt: false, pending: /** @type {any} */ (null), latest: /** @type {any} */ (null), frames: 0, lobbyAt: /** @type {number | null} */ (null), viewAt: 0 };
export const onlinePlayInfo = () => ({ active: play.active, slot: play.slot, steps: predictor.n, error: predictor.error, maxError: predictor.maxError, maxWarm: predictor.maxWarm, meanError: predictor.snaps ? predictor.errors / predictor.snaps : 0,
  snaps: predictor.snaps, jumps: predictor.jumps, offset: Math.hypot(predictor.off.x, predictor.off.y), offsetMs: interp.offset, buffered: interp.snaps.length, frames: play.frames, decodes: decoded.count,
  hero: play.hero ? { x: play.hero.x, y: play.hero.y, state: play.hero.state } : null, logic: { ...predictor.logic }, net: readNetStats(performance.now(), net.ping), latestHero: play.latest ? { x: play.latest.littles[play.slot].x, y: play.latest.littles[play.slot].y, ack: play.latest.ackSeq } : null, latestStars: play.latest ? play.latest.stars.map(s => ({ id: s.id, x: s.x, y: s.y })) : [] });   // net: the network panel's numbers (SPEC-062 AC 1)

// SPEC-060 AC 5: this device's signature of the level it built (core/compat.js). Tests may name another one with window.__bbForceSig (an init script, like __bbOnlineUrl), to be the client whose core disagrees
const mySignature = game => (typeof window !== "undefined" && typeof window.__bbForceSig === "string" ? window.__bbForceSig : levelSignature(game));

// ---------- start and end ----------
export function startOnlinePlay() {
  const st = net.state, me = net.slot;
  if (!st || me < 0) return;
  const slots = st.slots.map((s, i) => ({ slot: "p" + (i + 1), kind: i === me ? "player" : "bot", look: makeLook(s.kind === "human" && s.look ? netLook(s.look) : botOutfit(i)), glove: i === me ? progress.equip[0] ?? "none" : "none", upgrades: i === me ? { ...progress.upgrades } : undefined }));
  slots.push(/** @type {any} */ ({ slot: "big", kind: "bot", skin: { ...BIG_SKINS[DAD_SKIN], extra: netDadExtra(st.slots[st.owner]?.look) } }));   // SPEC-078: the host's Dad wears the host's accessory
  // SPEC-076: this kid's own copy of the level's sticker — only when the Room places stickers (its welcome said so) and his save lacks it; the Room decides the pickup (never this device)
  const findSlots = net.findsOn ? { ["p" + (me + 1)]: ownedFindIds() } : undefined;
  const game = createGame({ world: st.world, n: st.n, mode: "online-a", seed: 1, slots, fx: true, findSlots });
  // SPEC-060 AC 5: the Room names the level it built; a client whose own build of the same level is not the same one (a shared part changed that the version key did not catch) must not draw it
  if (st.sig && mySignature(game) !== st.sig) { levelMismatch(); return; }
  const hero = game.littles[me];
  hero.controls = KEYS;
  st.slots.forEach((s, i) => { game.littles[i].onlineName = s.kind === "human" ? nameText(s.name) : undefined; });
  Object.assign(play, { active: true, game, slot: me, hero, cur: { mx: 0, my: 0, tiptoe: false }, pk: false, pt: false, pending: null, latest: null, frames: 0, lobbyAt: null, viewAt: 0 });
  resetPredict(hero.x, hero.y);
  resetInterp();
  net.view = interp.view;
  resetNetStats();
  resetPredicted();
  sendPing();                  // SPEC-062 AC 6: the Room learns this kid's round trip (the ping carries the last one) before the first hug
  play.round = st.round;
  hooks.snapshot = onSnapshot;
  resetStep();   // (back from this level the owner is at the choice of the next one)
  ui.onlinePlay = true; ui.onlineSlot = me; ui.onlineResult = false; ui.onlinePress = k => { if (k === "kiss") play.pk = true; else play.pt = true; };
  ui.onlineDone = backToRoom; ui.onlineStop = endOnlinePlay;
  openOnlineLevel(game);
}
// the level is over for this screen (the result, a lost connection, everybody left): the view game goes, the menus' showcase comes back
function stopPlay() {
  play.active = false; play.game = null; play.hero = null; play.pending = null; play.lobbyAt = null;
  hooks.snapshot = null; net.view = null;
  hideNetPanel();
  ui.onlinePlay = false; ui.onlineSlot = -1; ui.onlinePress = null;
}
export function endOnlinePlay() { if (!play.active) return; stopPlay(); closeOnlineLevel(); }
// "Back to map" on the result screen
export function backToRoom() {
  ui.onlineResult = false; ui.onlineDone = null; ui.onlineNote = null; ui.onlineNext = null;
  resetStep();   // SPEC-063 AC 4: the room is at the choice of the next level again (SPEC-046 AC 10: the level the win opened is highlighted)
  stopPlay();
  closeOnlineLevel();
}
// every frame (main.js): the lobby screen turns into the level when the Room says "play", and back when the level is over for another reason than a result
export function onlineTick(dt) {
  watchSilence(dt, play.active);   // SPEC-068 AC 6
  flushAcks(performance.now());    // SPEC-113 AC 5
  nextOffer();
  if (!net.state && !play.active) return;
  const phase = net.state ? net.state.phase : "lobby";
  // SPEC-068 AC 5: the old "play" is the round the result ended; another round running is a level to join
  if (net.awaitLobby) {
    if (phase === "play" && net.state.round === net.awaitLobby) return;
    net.awaitLobby = 0;
  }
  if (!play.active && mode === "online" && phase === "play" && !ui.onlineResult && net.status === "open") startOnlinePlay();
  else if (play.active && (net.error || net.removed || net.status === "idle")) endOnlinePlay();
  // SPEC-050 AC 5: the Room tells the lobby and sends the result right after: the level stays on screen for the result (it ends the level itself); only a result that never comes ends it here
  else if (play.active && phase !== "play") { play.lobbyAt ??= performance.now(); if (performance.now() - play.lobbyAt >= CFG.ONLINE.RESULT_WAIT * 1000) endOnlinePlay(); }
  else if (play.active && net.state && net.state.round !== play.round && net.status === "open") endOnlinePlay();   // another level of the room is running (a kid back from an absence): the next frame starts it
}

// SPEC-050 AC 7: a friend still on his win screen when the host starts the next level: the card "{name} started the next level!" (ui/online.js) counts CFG.ONLINE.JOIN_COUNTDOWN s down, then he goes
// in (Join: at once); Leave leaves the room. The win screen is the one of an online level (ui.onlineResult) with the Room running a level — his own level is over, so it is a new one
function nextOffer() {
  const on = onEndScreen() && ui.onlineResult && !play.active && !!net.state && net.state.phase === "play" && net.status === "open" && !net.error && !net.removed;
  if (!on) { ui.onlineNext = null; return; }
  if (!ui.onlineNext) ui.onlineNext = { at: performance.now(), join: backToRoom, leave: leaveNext };
  else if (performance.now() - ui.onlineNext.at >= CFG.ONLINE.JOIN_COUNTDOWN * 1000) backToRoom();   // → the online screen with the Room playing: the next frame starts his level (onlineTick)
}
// the card's Leave: out of the room and home (as Back on the lobby)
function leaveNext() { backToRoom(); leaveRoom(); setMode("home"); }

// ---------- what arrives ----------
// SPEC-076 AC 7c: the Room says a kid took the level's sticker. Ours: into the save at once (the "Found it!" plate, the flight), our copy hidden, and the Room is told it has arrived (it resends until then, AC 7d).
// A friend's: a line "… found a sticker!" in the toast place. An id that is no sticker of the list is nothing (the Room is trusted, the message is not)
function onFound(m) {
  if (!findById(m.id) || !Number.isInteger(m.slot)) return;
  if (m.slot !== net.slot) { ui.online.toast = { text: L().foundBy(slotNameText(m.slot)), t: ui.T }; return; }
  foundFind(m.id);
  const own = play.game && play.game.find;
  if (own && own.parts) own.parts["p" + (m.slot + 1)] = "taken";
  send({ type: "foundAck", id: m.id });
}
// SPEC-113 AC 5: the economy of THIS kid (star coins, spent kisses, kits and gloves) comes as `econ` messages, not in the snapshots; each (round, id) is applied once, in order — a message the Room sends again after a rejoin
// is acknowledged and not paid twice — straight into the saves (the level need not be on screen). Only events of this kid's slot are paid
function onEcon(m) {
  if (net.slot < 0) return;
  const mine = "p" + (net.slot + 1), seen = net.econ;
  for (const { rd, id, e } of decodeEcon(m)) {
    if (rd < seen.rd || (rd === seen.rd && id <= seen.id)) continue;
    seen.rd = rd; seen.id = id;
    if (e.slot === mine) applyGameEvent({ t: 0, ...e });
  }
  econApplied();
}
function onSnapshot(m) {
  if (!play.active) return;
  pushSnapshot(m, performance.now());
  statsSnapshot(performance.now(), m.q);
  play.pending = m; play.latest = m;
  const mine = "p" + (play.slot + 1), g = play.game;
  if (g.trick && m.trick) decodeTrail(g.trick, m.trick);   // the prints join the trail once, as the snapshot arrives
  if (!g.fx) return;
  for (const e of filterEvents(m.events, mine, performance.now(), confirmMs(net.ping))) {   // (SPEC-062: what this device already played ahead of the Room — his pickups and hug — is not played twice)
    if (e.type === "game") continue;   // (the economy is not in a snapshot any more: onEcon)
    else if (e.type === "hint" && e.slot !== undefined && e.slot !== mine) continue;   // a hint (🩹, heard) is for the kid it names: this device shows only its own
    else g.fx.push(e);
  }
}
// SPEC-046 AC 11: each result id is applied once per session (net.js `applied`, in memory: the token is not stored either, so a rejoin only happens within the same session); the key has the
// room's code because every room counts its results from 1
// what the win opened for the room, in words (a level of this world, or the first level of the next world)
function openedNote(m) {
  const o = m.opened;
  if (!o) return null;
  if (o.world !== m.world) return L().worldOpened(o.world);
  return m.owner ? L().levelOpenNow(o.n) : L().openedForHost(slotNameText(m.host), o.n);
}
const showResult = m => {
  ui.onlinePlay = true;                       // the win screen belongs to this online level until "Back to map"
  ui.onlineDone ||= backToRoom;               // SPEC-068 AC 4: a result with no level on this screen has its way back too
  ui.onlineNote = openedNote(m);
  setLastReward({ ...m.reward, slot: m.slot });   // SPEC-109: the win screen's contest block puts this kid's row first
  ui.onlineResult = true;
  setMode(m.win ? "win" : "lose");   // SPEC-110: a lost level (the team's 3rd rest) has the lose screen, paid as leaving early
};
// every result of the Room comes here (hooks.result stays installed). A level of this kid is on screen: today's way — its win screen, the lobby follows. Otherwise (the kid sits on an older win
// screen, or the result was kept for him while he was away: `late`) the coins and the world change are applied at ONCE, never waiting for a level; then: the Room is running a level → a toast with
// the coins (the next frame starts that level; his result screen would keep him out of it); the Room is in the lobby, or he is on a win screen → this result is the screen
function onResult(m) {
  if (!play.active && !(net.state && net.slot >= 0)) return;   // not in a room
  const key = net.code + "#" + m.id;
  if (m.id !== undefined && applied.has(key)) return;
  applied.add(key);
  if (play.active && !m.late) {
    stopPlay();
    net.awaitLobby = net.state?.round ?? 0;
    applyOnlineResult(m);
    showResult(m);
    return;
  }
  applyOnlineResult(m);
  if (net.state && net.state.phase === "play" && !onEndScreen()) {
    if (m.coins.total > 0) ui.online.toast = { text: L().lateCoins(m.coins.total), t: ui.T };
    return;
  }
  if (play.active) stopPlay();
  showResult(m);
}

// ---------- the state of the view game from a snapshot ----------
// the decoders are core/snapshot.js (the Room encodes with the same file); here only what is sampled between two snapshots is blended
// the others and everything that moves, sampled at the moment drawn (interp.js: now − offset − delay); past the newest snapshot a character goes on along his last velocity (SPEC-096 AC 2), and the step back fades
// SPEC-113 AC 9: the lists of the snapshot a sample is nearest to are decoded once, when that snapshot changes (a frame between two snapshots takes them as they are); `scratch` is the place a character is sampled into
// (easePos copies it at once), `littleGet` the getters of the littles' places (one closure per slot for the session)
const decoded = { near: /** @type {any} */ (null), items: /** @type {any[]} */ ([]), stars: /** @type {any[]} */ ([]), rain: /** @type {any} */ (null), count: 0 };
const scratch = { x: 0, y: 0 }, littleGet = /** @type {((sn: any) => any)[]} */ ([]);
const bigGet = sn => sn.big;
const own = list => (list.length ? list.slice() : list);   // (applyPickups takes what the hero picked up out of the list it is given: each frame gets its own copy of the decoded one)
function decodeNear(g, near) {
  if (decoded.near === near) return;
  decoded.near = near; decoded.count++;
  decoded.items = near.items.map(decodeItem); decoded.stars = near.stars.map(decodeStar);
  decodeRain(g, near.rain);                                // SPEC-051: the coin rain's clock, coins and each kid's count (none outside it)
  decoded.rain = g.rain;
}
function applySample(s, dt) {
  const g = play.game, { a, b, k } = s, extrapolating = s.ex > 0;
  g.littles.forEach((l, i) => {
    const la = a.littles[i], lb = b.littles[i];
    if (!la || !lb) return;
    if (i === play.slot) return;                          // your hero is predicted
    const at = easePos("l" + i, samplePos(s, littleGet[i] ??= sn => sn.littles[i], scratch), extrapolating, dt);
    l.x = at.x; l.y = at.y; l.dir = lerpAngle(la.d, lb.d, k);
    const n = k < 0.5 ? la : lb;
    decodeLittle(l, n); l.moving = !!(la.mv || lb.mv); l.speedFrac = Math.max(la.sp, lb.sp); l.walk = lerp(la.w, lb.w, k);   // (moving in either of the two snapshots: one snapshot taken in the step a queue ran dry does not make his legs flicker)
  });
  const ba = a.big, bb = b.big, B = g.big;
  const bp = samplePos(s, bigGet, scratch);
  B.dir = lerpAngle(ba.d, bb.d, k); B.walk = lerp(ba.w, bb.w, k);
  decodeBig(B, k < 0.5 ? ba : bb);
  const bat = easePos("big", bp, extrapolating, dt);
  B.x = bat.x; B.y = bat.y;
  const near = k < 0.5 ? a : b;
  decodeNear(g, near);
  g.items = own(decoded.items); g.bonusStars = own(decoded.stars);
  g.rain = decoded.rain && { ...decoded.rain, coins: own(decoded.rain.coins) };
  g.kisses = lerpList(a.kisses, b.kisses, k).map(decodeKiss);
  g.shots = lerpList(a.shots, b.shots, k).map(decodeShot);
  decodeHud(g, near.hud);
  if (g.trick && near.trick) decodeTrick(g.trick, near.trick);
  decodeSnake(g, near.snake);                              // SPEC-111: out or hidden, and how often she has popped (none: a level without her)
}

// ---------- the frame ----------
function readInput() {
  const hero = play.hero, v = deviceInput(hero, 0);
  return { mx: v.x, my: v.y, tiptoe: !!(ui.tiptoe[0] || ui.tiptoe[hero.id]) };
}
// SPEC-096 AC 4: the Room rewinds Dad by what this kid sees, so it is told when the delay of the picture (interp.js) has moved by VIEW_REPORT_MS since the last time (at most once a second); the next ping says it
function reportView(now) {
  const view = interp.view;
  if (Math.abs(view - (net.view ?? 0)) < CFG.ONLINE.VIEW_REPORT_MS || now - play.viewAt < CFG.ONLINE.VIEW_REPORT_GAP_MS) return;
  net.view = view; play.viewAt = now; sendPing();
}
// one game step of this device: the controls (read once per INPUT_STEPS steps and held), the predicted walk, and the message that goes out after the last step of a group
function clientStep() {
  const k = predictor.n + 1;
  if ((k - 1) % CFG.ONLINE.INPUT_STEPS === 0) play.cur = readInput();
  predictStep(play.game, play.hero, play.cur);
  if (predictor.n % CFG.ONLINE.INPUT_STEPS === 0) {
    send({ type: "input", seq: predictor.n, rd: play.round, mx: play.cur.mx, my: play.cur.my, kiss: play.pk, kit: play.pt, tiptoe: play.cur.tiptoe });
    play.pk = false; play.pt = false;
  }
}
// one frame of an online level (main.js calls it instead of runFrame): the steps of this device, the newest snapshot (your kid's state, the reconciliation), the sampled rest of
// the picture, the effects of the snapshots, the view's own timers
export function onlineFrame(frameTime) {
  if (!play.active) return;
  if (mode !== "play" || G !== play.game) { updateNetPanel(performance.now()); return; }   // (a card over the level: the panel goes on showing the connection)
  const g = play.game, hero = play.hero, dt = Math.min(0.1, Math.max(0, frameTime));
  play.frames++;
  if (predicted.hug && predicted.serverHug <= 0) hero.hugAnim = 0;   // SPEC-062: a hug only the screen knows of does not stop his predicted walk (it is shown again after the steps)
  const { n, acc } = frameSteps(ui.acc, frameTime, null);   // SPEC-049: no frame lock online — the Room steps in real time, a snapped 59.94 Hz client would run ~0.1 % fast and its input queue would drift
  ui.acc = acc;
  const s = sample(performance.now());   // SPEC-098: first, so his steps keep him out of the Dad drawn now (the Room keeps him out of the Dad he sees)
  if (s) applySample(s, dt);
  for (let i = 0; i < n; i++) clientStep();
  statsFrame(performance.now(), n);
  const snap = play.pending;
  if (snap) {
    play.pending = null;
    const me = snap.littles[play.slot];
    if (me) {
      decodeLittle(hero, me);
      predicted.serverHug = me.ha ?? 0;
      if (!canAct(hero)) { hero.dir = me.d; hero.moving = false; hero.speedFrac = 0; }
      reconcile(g, hero, { x: me.x, y: me.y }, snap.ackSeq);
    }
  }
  const shown = shownPosition(dt);
  hero.x = shown.x; hero.y = shown.y;
  hero.focusX = predictor.cam.x; hero.focusY = predictor.cam.y;   // SPEC-096 AC 3: the camera follows his own steps, not the corrected drawing
  reportView(performance.now());
  // SPEC-062 AC 5 / 6: his own pickups and hug show at once (he is at predictor.logic: where the Room will have him a moment later; Dad is the one that is drawn)
  const now = performance.now();
  const win = confirmMs(net.ping);
  applyPickups(g, hero, predictor.logic, now, { win, latest: latestKeys(play.latest) });
  if (applyHug(g, hero, predictor.logic, now, dt, win) && predicted.serverHug <= 0) {   // on Dad's back, as the core puts a hugging kid (rules.js updateHugAnim)
    const B = g.big, back = B.dir + Math.PI;
    hero.x = B.x + Math.cos(back) * (B.r + hero.r + 2); hero.y = B.y + Math.sin(back) * (B.r + hero.r + 2); hero.dir = B.dir; hero.moving = false;
    hero.focusX = hero.x; hero.focusY = hero.y;
  }
  g.littles.forEach((l, i) => { if (l.hugAnim > 0 && i !== play.slot && vrand() < dt * 6) burst(g.big.x, g.big.y - 20, "heart", "#ff4d8d", 1); });
  drainEvents();
  bannerTick(dt); hintTick(dt); viewTick(dt);
  updateNetPanel(performance.now());
}
// the test hook of __bb (sim pages do not run the frame loop): frames of `frameTime` seconds, `count` of them
export function onlineFrames(frameTime, count) { for (let i = 0; i < count; i++) onlineFrame(frameTime); }
