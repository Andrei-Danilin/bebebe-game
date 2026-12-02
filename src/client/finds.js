// SPEC-076: the hidden stickers on the client — the sticker's picture (a coloured paper circle with the first letter of its name until the art of the
// sheets 45–47 comes), what a pick-up does (kept in the save at once, the banner, the flight to the corner) and what the tests read (`__bb.finds`). Client module.
import { CFG } from "../core/config.js";
import { G } from "../core/active.js";
import { findShown } from "../core/finds.js";
import { addFind, progress } from "../core/economy.js";
import { L, lang } from "../i18n.js";
import { LOOK } from "./look.js";
import { saveProgress } from "./progress.js";
import { ui } from "./state.js";

const find = id => CFG.FINDS.list.find(f => f.id === id);
/** the sticker's name in the language of the game */
const findName = id => find(id).name[lang];
/** draws the sticker `id` into the 2D context c: a white paper edge round a coloured circle and the first letter of the name, centred at (x, y), `size` px wide */
export function drawSticker(c, id, x, y, size) {
  const F = LOOK.FINDS_LOOK, f = find(id), r = size / 2;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = "#fff"; c.fill(); c.lineWidth = Math.max(1, size * 0.04); c.strokeStyle = "#1f2937"; c.stroke();
  c.beginPath(); c.arc(x, y, r * (1 - F.edge * 2), 0, Math.PI * 2); c.fillStyle = F.colors[f.world]; c.fill();
  c.fillStyle = F.ink; c.font = `900 ${Math.round(size * 0.55)}px system-ui, "Segoe UI", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(findName(id).charAt(0).toUpperCase(), x, y + size * 0.04);
  c.restore();
}
/** the stickers this device has (the ids): the core places no find of these again */
export const ownedFindIds = () => Object.keys(progress.finds);
/** the core's event "found": into the save at once (a lost level, the map or a closed tab keep it), then the banner and the flight to the corner */
export function foundFind(id) {
  addFind(id, new Date().toISOString());
  saveProgress();
  ui.found = { id, t: 0 };
}
/** ages the banner and the flight (the client's clock: every step of the game) */
export function foundTick(dt) {
  if (ui.found && (ui.found.t += dt) >= Math.max(LOOK.FINDS_LOOK.bannerTime, LOOK.FINDS_LOOK.flyTime)) ui.found = null;
}
/** the "Found it!" plate is up */
export const foundBannerOn = () => !!ui.found && ui.found.t < LOOK.FINDS_LOOK.bannerTime;
/** the flight of the picked sticker: 0 → 1 while it goes to the corner, null when it is not flying */
export const foundFlight = () => (ui.found && ui.found.t < LOOK.FINDS_LOOK.flyTime ? ui.found.t / LOOK.FINDS_LOOK.flyTime : null);
/** the probe of the tests: the level's find (null: none), what the device has, the list, the banner */
export function findsInfo() {
  const f = G.find;
  return { spot: findShown() ? { ...f.cell } : null, taken: !!f && !findShown(), found: { ...progress.finds }, list: CFG.FINDS.list.map(q => q.id), banner: foundBannerOn() ? L().foundIt : null };
}
