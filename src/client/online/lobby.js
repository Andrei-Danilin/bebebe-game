// SPEC-013 AC 10 / 13 (client): what the lobby shows and does, decided from the Room's roomState (net.js holds it) — the five kid slots, the picked online name
// (an adjective and an animal: indices, written to the save as online.name, worded by each client in its own language), the owner's world / level picker
// (only levels open on his own map, the check the Room makes), Lock, Remove, Start. No drawing (ui/online.js). Client module.
import { CFG, levelsPerWorld, WORLDS } from "../../core/config.js";
import { progress } from "../../core/economy.js";
import { vrand } from "../../core/util.js";
import { L } from "../../i18n.js";
import { onlineNameField, setOnlineNameField } from "../save.js";
import { levelOpenOnMap, mapOfProgress } from "../../core/progress-rules.js";
import { entitlement } from "../entitlement.js";
import { ensureName, net, nameMsg, send } from "./net.js";

const PARTS = () => CFG.ONLINE.NAME_PARTS;
const wrap = (v, n) => ((v % n) + n) % n;

// ---------- the picked name (AC 10) ----------
// the stored name; none yet → one is picked at random and stored (the kid changes it with 🎲 and ◀ ▶). Typed local names are never sent
export const myName = () => ensureName();
// what the screen draws: the stored name, never a new pick (a name is picked when the online screens open or the hello goes out — see openOnline, afterWelcome — and never while drawing)
export const shownName = () => onlineNameField() ?? { adj: 0, animal: 0 };
// the name in this client's language ("Fast Penguin" / "Pingüino Rápido" / "Pinguim Rápido" / "Быстрый Пингвин"); null (not chosen yet) → "…"
export const nameText = n => (n && Number.isInteger(n.adj) && Number.isInteger(n.animal) ? L().onlineName(n.adj, n.animal) : "…");
export const namePartText = (part, n) => L()[part === "adj" ? "onlineAdj" : "onlineAnimal"][n[part]];
const store = (adj, animal) => { setOnlineNameField(adj, animal); const m = nameMsg(); if (m) send(m); };   // saved, and told to the room when we are in one
export function cycleName(part, d) { const n = myName(); store(part === "adj" ? wrap(n.adj + d, PARTS()) : n.adj, part === "animal" ? wrap(n.animal + d, PARTS()) : n.animal); }
export function diceName() { store(Math.floor(vrand() * PARTS()), Math.floor(vrand() * PARTS())); }

// ---------- the slots ----------
/** @returns {{ i: number, kind: "human" | "bot", name: string, look: any, owner: boolean, you: boolean, away: boolean }[]} */
export function slotsView() {
  const s = net.state;
  if (!s) return [];
  return s.slots.map((q, i) => ({ i, kind: q.kind, name: q.kind === "human" ? nameText(q.name) : L().botName, look: q.look ?? null, owner: s.owner === i, you: net.slot === i, away: q.kind === "human" && q.connected === false }));
}
export const isOwner = () => !!net.state && net.state.owner === net.slot && net.slot >= 0;
export const ownerName = () => { const s = net.state, q = s && s.owner !== null ? s.slots[s.owner] : null; return q && q.kind === "human" ? nameText(q.name) : "…"; };
export const locked = () => !!(net.state && net.state.locked);
export const toggleLock = () => { if (isOwner()) send({ type: "lock", on: !locked() }); };
export function removeKid(i) { if (isOwner() && i !== net.slot && net.state && net.state.slots[i]?.kind === "human") send({ type: "remove", slot: i }); }
export const start = () => { if (isOwner() && net.state && net.state.phase === "lobby") send({ type: "start" }); };

// ---------- the level (the owner's picker) ----------
// the picker offers exactly what the Room accepts: the Room's own rule (core levelOpenOnMap) on the map this device sends (mapOfProgress of his progress) for his entitlement
const myMap = () => mapOfProgress(progress, entitlement());
export const levelOpenForMe = (w, n) => levelOpenOnMap(myMap(), w, n, entitlement());
// the worlds the owner may pick: those whose first level is open
export const openWorlds = () => WORLDS.filter(w => levelOpenForMe(w, 1));
// how far level numbers go in a world: the levels he has unlocked there
export const unlockedIn = w => Math.max(1, Math.min(levelsPerWorld(), progress.worlds[w].unlocked));
export const chosen = () => ({ world: net.state ? net.state.world : WORLDS[0], n: net.state ? net.state.n : 1 });
export function pickWorld(d) {
  const open = openWorlds(), c = chosen(), at = open.indexOf(c.world);
  if (!open.length) return;
  const w = open[wrap((at < 0 ? 0 : at) + d, open.length)];
  send({ type: "setLevel", world: w, n: Math.min(c.n, unlockedIn(w)) });
}
export function pickLevel(d) {
  const c = chosen(), top = unlockedIn(c.world);
  send({ type: "setLevel", world: c.world, n: wrap(c.n - 1 + d, top) + 1 });
}
