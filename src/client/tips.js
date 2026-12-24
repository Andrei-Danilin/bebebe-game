// SPEC-127: the picture tip at the first meeting (boots, cloak, shield, mittens, the hidden sticker): which one is up and for how long, its words and picture;
// once per device (progress.seen.tip_<id>, set once the plate has been up LOOK.TIP_LOOK.read s). It takes the place of the "Dad heard you" plate. Client module.

import { G } from "../core/active.js";
import { CELL, GLOVES } from "../core/config.js";
import { progress } from "../core/economy.js";
import { findShown } from "../core/finds.js";
import { cellCenter } from "../core/grid.js";
import { gloveOf } from "../core/rules.js";
import { dist } from "../core/util.js";
import { L } from "../i18n.js";
import { foundBannerOn, stickerName } from "./finds.js";
import { kitHintOn, myHeroes } from "./level.js";
import { LOOK } from "./look.js";
import { saveProgress } from "./progress.js";
import { mode, ui } from "./state.js";
import { artOr } from "./ui/artdraw.js";
import { itemPicture } from "./ui/draw.js";
import { drawStickerPicture } from "./ui/sticker.js";

const wearing = kind => heroes => heroes.some(l => l.fx[kind] > 0);
const effect = (kind, art, emoji) => ({ id: kind, due: wearing(kind), picture: (value, x, y, s) => artOr(art, x, y, s, emoji) });
// the sticker's tip: the device has none yet and a kid who can still take the level's one is near it (up: the plate goes only farther off, so it does not blink)
function stickerNear(heroes, up) {
  const f = G.find;
  if (!findShown() || Object.keys(progress.finds).length) return null;
  const at = cellCenter(f.cell.x, f.cell.y), near = l => (!f.parts || f.parts[l.slot] === "open") && dist(l, at) <= (up ? LOOK.TIP_LOOK.leave : LOOK.TIP_LOOK.near) * CELL;
  return heroes.some(near) ? f.id : null;
}
// in the order they are told when several are due; due(heroes) → the thing met (mittens: the glove's kind; find: the sticker's id), else a falsy value
const TIPS = Object.freeze([
  { id: "mittens", due: heroes => heroes.map(l => gloveOf(l.id)).find(Boolean), picture: (glove, x, y, s) => itemPicture(glove, x, y, s / 1.25, true) },   // itemPicture draws 1.25 × s
  effect("boots", "item_boots", "👟"), effect("cloak", "item_cape", "👻"), effect("shield", "icon_shield", "🛡"),
  { id: "find", due: stickerNear, picture: (id, x, y, s) => drawStickerPicture(id, x, y, s) }
]);
export const TIP_IDS = Object.freeze(TIPS.map(q => q.id));
const tipOf = id => TIPS.find(q => q.id === id);
const seenKey = id => "tip_" + id;
const busy = () => kitHintOn() || foundBannerOn();   // the 🩹 hint and "Found it!" always win

function nextTip() {
  if (window.__bbNoTips === true || G.tutorialGame) return null;   // the tests skip tips unless they are about them; the lesson teaches by itself
  const heroes = myHeroes();
  for (const { id, due } of TIPS) {
    const value = !progress.seen[seenKey(id)] && due(heroes);
    if (value) return { id, value, t: 0 };
  }
  return null;
}
function age(tip, dt) {
  tip.t += dt;
  if (tip.t >= LOOK.TIP_LOOK.read && !progress.seen[seenKey(tip.id)]) { progress.seen[seenKey(tip.id)] = true; saveProgress(); }
  if (tip.t >= LOOK.TIP_LOOK.time) ui.meetTip = null;
}
// cut short: the 🩹 hint or "Found it!" takes the screen, or the reason ended (the effect ran out, the kid walked away)
const over = tip => busy() || !tipOf(tip.id).due(myHeroes(), true);
/** one step of play (fx.js hintTick): the tip ages or goes down — cut before TIP_LOOK.read it comes at the next meeting; a new one waits for a running "Dad heard you" */
export function tipsTick(dt) {
  if (mode !== "play") return;
  if (ui.meetTip && over(ui.meetTip)) ui.meetTip = null;
  if (ui.meetTip) age(ui.meetTip, dt);
  else if (!busy() && ui.heardHintT <= 0) ui.meetTip = nextTip();
}
/** the tip's plate is up (drawing) */
export const meetTipOn = () => mode === "play" && !!ui.meetTip && !busy();
export function meetTipText() {
  const words = L().tips[ui.meetTip.id];
  return typeof words === "function" ? words(GLOVES[ui.meetTip.value].power) : words;
}
/** the tip's picture, `s` px, centred at (x, y) */
export const drawMeetPicture = (x, y, s) => tipOf(ui.meetTip.id).picture(ui.meetTip.value, x, y, s);
/** the sticker the plate is about, for the ring and the arrow: { o, row } as a target of the lesson, or null */
export function meetTipTarget() {
  if (!meetTipOn() || ui.meetTip.id !== "find" || !findShown()) return null;
  return { o: cellCenter(G.find.cell.x, G.find.cell.y), row: { ...LOOK.TIP_LOOK.mark, item: stickerName(G.find.id) } };
}
