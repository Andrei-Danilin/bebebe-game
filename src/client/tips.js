// SPEC-127: the picture tip at the first meeting (boots, cloak, shield, mittens, the hidden sticker): which one is up and for how long, its words and picture;
// once per device (progress.seen.tip_<id>, set when the plate has had its whole time). It takes the place of the "Dad heard you" plate. Client module.

import { G } from "../core/active.js";
import { CELL, GLOVES } from "../core/config.js";
import { progress } from "../core/economy.js";
import { findShown } from "../core/finds.js";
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

const centre = cell => ({ x: (cell.x + 0.5) * CELL, y: (cell.y + 0.5) * CELL });
const wearing = kind => heroes => heroes.some(l => l.fx[kind] > 0);
const effect = (kind, art, emoji) => ({ id: kind, due: wearing(kind), picture: (value, x, y, s) => artOr(art, x, y, s, emoji) });
// the sticker's tip: the device has none yet and a kid who can still take the level's one is near it
function stickerNear(heroes) {
  const f = G.find;
  if (!findShown() || Object.keys(progress.finds).length) return null;
  const at = centre(f.cell), near = l => (!f.parts || f.parts[l.slot] === "open") && dist(l, at) <= LOOK.TIP_LOOK.near * CELL;
  return heroes.some(near) ? f.id : null;
}
// in the order they are told when several are due; due(heroes) → the thing met (mittens: the glove's kind; find: the sticker's id), else a falsy value
const TIPS = Object.freeze([
  { id: "mittens", due: heroes => heroes.map(l => gloveOf(l.id)).find(Boolean), picture: (glove, x, y, s) => itemPicture(glove, x, y, s / 1.25, true) },   // itemPicture draws 1.25 × s
  effect("boots", "item_boots", "👟"), effect("cloak", "item_cape", "👻"), effect("shield", "icon_shield", "🛡"),
  { id: "find", due: stickerNear, picture: (id, x, y, s) => drawStickerPicture(id, x, y, s) }
]);
const seenKey = id => "tip_" + id;
const busy = () => kitHintOn() || foundBannerOn();   // the 🩹 hint and "Found it!" always win

function nextTip() {
  if (window.__bbNoTips === true || G.tutorialGame) return null;   // the tests skip tips unless they are about them; the lesson teaches by itself
  const heroes = myHeroes();
  for (const { id, due } of TIPS) {
    const value = !progress.seen[seenKey(id)] && due(heroes);
    if (value) return { id, value, t: 0, game: G };
  }
  return null;
}
function age(tip, dt) {
  tip.t += dt;
  if (tip.t < LOOK.TIP_LOOK.time) return;
  progress.seen[seenKey(tip.id)] = true; saveProgress();
  ui.meetTip = null;
}
/** one step of play (fx.js hintTick): a tip that is cut short (🩹, "Found it!", another level) is not seen and comes at the next meeting; a new one waits for a running "Dad heard you" */
export function tipsTick(dt) {
  if (mode !== "play") return;
  if (ui.meetTip && (ui.meetTip.game !== G || busy())) ui.meetTip = null;
  if (ui.meetTip) age(ui.meetTip, dt);
  else if (!busy() && ui.heardHintT <= 0) ui.meetTip = nextTip();
}
/** the tip's plate is up (drawing) */
export const meetTipOn = () => mode === "play" && ui.meetTip?.game === G && !busy();
export function meetTipText() {
  const words = L().tips[ui.meetTip.id];
  return typeof words === "function" ? words(GLOVES[ui.meetTip.value].power) : words;
}
/** the tip's picture, `s` px, centred at (x, y) */
export const drawMeetPicture = (x, y, s) => TIPS.find(q => q.id === ui.meetTip.id).picture(ui.meetTip.value, x, y, s);
/** the sticker the plate is about, for the ring and the arrow: { o, row } as a target of the lesson, or null */
export function meetTipTarget() {
  if (!meetTipOn() || ui.meetTip.id !== "find" || !findShown()) return null;
  return { o: centre(G.find.cell), row: { ...LOOK.TIP_LOOK.mark, item: stickerName(G.find.id) } };
}
