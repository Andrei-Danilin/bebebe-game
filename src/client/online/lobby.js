// SPEC-013 AC 10 / 13 (client): what the lobby shows and does, decided from the Room's roomState (net.js holds it) — the five kid slots, the picked online name
// (an adjective and an animal: indices, written to the save as online.name, worded by each client in its own language), the host's map every kid sees and the owner picks a level on
// (SPEC-046; the Room checks it), the share of the level's coins for the friends, Lock, Remove, Start. No drawing (ui/online.js, ui/online-map.js). Client module.
import { CFG, levelsPerWorld, WORLDS } from "../../core/config.js";
import { progress } from "../../core/economy.js";
import { vrand } from "../../core/util.js";
import { L } from "../../i18n.js";
import { onlineNameField, setOnlineNameField, setOnlineShareField } from "../save.js";
import { validShare } from "../../core/online-reward.js";
import { freshProgress, levelOpenOnMap, mapOfProgress, progressOfMap } from "../../core/progress-rules.js";
import { entitlement } from "../entitlement.js";
import { netLook } from "../outfits.js";
import { ui } from "../state.js";
import { ensureName, net, nameMsg, removedByMe, send, shareMsg } from "./net.js";

const PARTS = () => CFG.ONLINE.NAME_PARTS;
const wrap = (v, n) => ((v % n) + n) % n;

// ---------- the picked name (AC 10) ----------
// the stored name; none yet → one is picked at random and stored (the kid changes it with 🎲 and ◀ ▶). Typed local names are never sent
export const myName = () => ensureName();
// what the screen draws: the stored name, never a new pick (a name is picked when the online screens open or the hello goes out — see openOnline, afterWelcome — and never while drawing)
export const shownName = () => onlineNameField() ?? { adj: 0, animal: 0 };
// the name in this client's language ("Fast Penguin" / "Pingüino Rápido" / "Pinguim Rápido" / "Быстрый Пингвин"); null (not chosen yet) → "…"
export const nameText = n => (n ? L().onlineName(n.adj, n.animal) : "…");   // (n: a decoded name or null)
export const namePartText = (part, n) => L()[part === "adj" ? "onlineAdj" : "onlineAnimal"][n[part]];
const store = (adj, animal) => { setOnlineNameField(adj, animal); const m = nameMsg(); if (m) send(m); };   // saved, and told to the room when we are in one
export function cycleName(part, d) { const n = myName(); store(part === "adj" ? wrap(n.adj + d, PARTS()) : n.adj, part === "animal" ? wrap(n.animal + d, PARTS()) : n.animal); }
export function diceName() { store(Math.floor(vrand() * PARTS()), Math.floor(vrand() * PARTS())); }

// ---------- the slots ----------
/** @returns {{ i: number, kind: "human" | "bot", name: string, look: any, owner: boolean, you: boolean, away: boolean }[]} */
export function slotsView() {
  const s = net.state;
  if (!s) return [];
  return s.slots.map((q, i) => ({ i, kind: q.kind, name: q.kind === "human" ? nameText(q.name) : L().botName, look: q.look ? netLook(q.look) : null, owner: s.owner === i, you: net.slot === i, away: q.kind === "human" && !q.connected }));
}
export const isOwner = () => !!net.state && net.state.owner === net.slot && net.slot >= 0;
export const ownerName = () => { const s = net.state, q = s && s.owner !== null ? s.slots[s.owner] : null; return q && q.kind === "human" ? nameText(q.name) : "…"; };
// SPEC-113 AC 4: the crown waits for a dropped owner (REJOIN_TIME): the Room says he is not connected and nobody else is owner meanwhile — the guests' screen says so
const ownerAway = () => { const s = net.state, q = s && s.owner !== null ? s.slots[s.owner] : null; return !!q && q.kind === "human" && !q.connected && s.owner !== net.slot; };
// the guest's waiting line: who the room waits for, and why
export function ownerLine(T) {
  const w = ownerName();
  if (ownerAway()) return T.ownerAway(w);
  return step() === "choosing" ? T.ownerChoosing(w) : T.waitOwner(w);
}
export const locked = () => !!(net.state && net.state.locked);
// the owner's actions go to the Room only while the socket is welcomed: after a drop (status "reconnecting") a press would be lost silently, so it does nothing (the screen draws those buttons disabled)
export const live = () => net.status === "open";
export const toggleLock = () => { if (isOwner() && live()) send({ type: "lock", on: !locked() }); };
export function removeKid(i) { if (isOwner() && live() && i !== net.slot && net.state && net.state.slots[i]?.kind === "human") { removedByMe.add(i); send({ type: "remove", slot: i }); } }
// ---------- the room's steps (SPEC-063) ----------
// The owner's screen is on step 1 ("choosing": the map and the share) or step 2 ("waiting": the code and the slots filling). The owner's own step is `ui.online.step` (his screen is the truth for him); every change is
// told to the Room (`setStep`) so a friend's screen says "{owner} is choosing a level…" or "Waiting for {owner} to start…". A friend's step is the owner's, from the Room's roomState. The Room keeps nothing else.
const STEPS = ["choosing", "waiting"];
export const step = () => (isOwner() ? ui.online.step : net.state ? net.state.step : "choosing");
// the owner's own step; another step is another screen, so the ring of the keys and the pad is put back (its index means nothing there)
function setLocal(next) {
  if (ui.online.step === next) return;
  ui.online.step = next; ui.online.focus = null; ui.online.ring = false;
}
export const resetStep = () => setLocal("choosing");   // (a level starts or ends: the room is at the choice of the next one)
export function setStep(next) {
  if (!isOwner() || !live() || !STEPS.includes(next)) return;
  setLocal(next);
  if (net.state && net.state.phase === "lobby") send({ type: "setStep", step: next });
}
// the kids in the room besides me who are there now (a 📶 kid who dropped is not): the faces beside Start, and what decides "Nobody has joined yet"
export const friends = () => slotsView().filter(s => s.kind === "human" && !s.you && !s.away);
// called with every new roomState, first thing (ui/online.js hooks.roomState): a kid who just became the owner (the crown passed, or he joined as owner) stands on the step his friends were shown; after a level (a new
// phase or round) every screen is on step 1 again; and the first state after a (re)welcome puts right a `setStep` that was lost while the socket was closed (the Room's step is not mine: tell it mine)
export function stepFromRoom(prev, next) {
  const resync = net.resync;
  net.resync = false;
  if (!next || next.owner !== net.slot || net.slot < 0) return;
  if (!prev || prev.owner !== next.owner || prev.phase !== next.phase || prev.round !== next.round) { setLocal(next.phase === "lobby" ? next.step : "choosing"); return; }
  if (resync && next.phase === "lobby" && next.step !== step()) send({ type: "setStep", step: step() });
}
export const start = () => { if (isOwner() && live() && net.state && net.state.phase === "lobby") send({ type: "start" }); };

// SPEC-052 AC 4: who came and who went between two roomStates of the LOBBY (both `phase: "lobby"`; a level in play makes no sound) — a kid appears (a bot's slot is a human now, or a dropped
// kid is connected again) → joined; a kid goes (a human slot is a bot now, or a connected kid dropped) → left. Our own slot is never counted. The slot of a kid this owner pressed Remove on is
// not a `left` (his own screen shows it; the Room does not say why a slot was freed, so a guest hears `leave` for it): the entry is dropped when the slot really changes (another kid, a bot).
/** @returns {{ joined: number, left: number }} the counts */
export function presenceChanges(prev, next, me = net.slot) {
  const out = { joined: 0, left: 0 };
  if (!prev || !next || prev.phase !== "lobby" || next.phase !== "lobby") return out;
  const live = q => !!q && q.kind === "human" && q.connected;
  const same = (a, b) => !!a && !!b && a.kind === "human" && b.kind === "human" && JSON.stringify(a.name) === JSON.stringify(b.name);
  for (let i = 0; i < next.slots.length; i++) {
    if (i === me) continue;
    const a = prev.slots[i], b = next.slots[i], mine = removedByMe.has(i) && !same(a, b);
    if (mine) removedByMe.delete(i);
    if (!live(a) && live(b)) out.joined++;
    else if (live(a) && !live(b) && !mine) out.left++;
  }
  return out;
}

// ---------- the host's map (SPEC-046 AC 7) ----------
// everybody sees the OWNER's map (the Room's roomState.map: the one he sent, with his wins applied at once); the owner taps a level of it and then Start. Before the owner's map has come (or
// when the Room has none) the owner sees his own progress and a guest a fresh one (the Park, level 1). The Room checks every choice again with the core's rule (levelOpenOnMap)
const myMap = () => mapOfProgress(progress, entitlement());
export const hostMap = () => (net.state && net.state.map) || (isOwner() ? myMap() : mapOfProgress(freshProgress()));
export const chosen = () => ({ world: net.state ? net.state.world : WORLDS[0], n: net.state ? net.state.n : 1 });
// the map and the core's progress of it, made ONCE per draw (or per tap): the core decides what is open (levelOpenOnMap), the map only brings the reason of a shut world
export const mapView = (map = hostMap()) => ({ map, p: progressOfMap(map) });
/** @returns {{ open: boolean, reason: string, unlocked: number }} */
export function worldInfo(w, view = mapView()) {
  return { open: levelOpenOnMap(view.map, w, 1), reason: view.map[w] ? view.map[w].reason : "previous", unlocked: Math.max(1, Math.min(levelsPerWorld(), view.p.worlds[w].unlocked)) };
}
/** @returns {{ locked: boolean, stars: number, won: boolean }} */
export function stopInfo(w, n, view = mapView()) {
  const wp = view.p.worlds[w];
  return { locked: !levelOpenOnMap(view.map, w, n), stars: Math.max(0, Math.min(CFG.STARS_PER_LEVEL, wp.stars[n] || 0)), won: !!wp.won[n] };
}
const inLobby = () => isOwner() && live() && !!net.state && net.state.phase === "lobby";
// the owner taps a world chip: that world's next level to play; false: it is shut (the screen says so)
export function pickWorld(w) {
  if (!inLobby()) return true;
  const wi = worldInfo(w);
  if (!wi.open) return false;
  send({ type: "setLevel", world: w, n: wi.unlocked });
  return true;
}
// the owner taps a level of the chosen world; false: it is locked
export function pickStop(n) {
  if (!inLobby()) return true;
  const w = chosen().world;
  if (stopInfo(w, n).locked) return false;
  send({ type: "setLevel", world: w, n });
  return true;
}

// ---------- the coins for friends (SPEC-046 AC 8 / 9) ----------
// the share the Room holds (0…100, steps of CFG.ONLINE.SHARE_STEP; before the first roomState: the default)
export const sharePct = () => (net.state ? net.state.share : CFG.ONLINE.SHARE_DEFAULT);
// − / +: one step, saved as online.share and told to the Room (the lobby only: a level in play has its split already; the Room refuses it too)
export function stepShare(d) {
  if (!inLobby()) return;
  const p = sharePct() + d * CFG.ONLINE.SHARE_STEP;
  if (!validShare(p) || p === sharePct()) return;   // (past 0 or 100 there is nothing to do)
  setOnlineShareField(p);
  send(shareMsg(p));
}
// the name of the kid in slot i, in this client's language ("…" when nobody is there)
export const slotNameText = i => { const q = net.state && net.state.slots[i]; return q && q.kind === "human" ? nameText(q.name) : "…"; };
