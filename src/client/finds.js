// SPEC-076: the hidden stickers on the client — the sticker's picture (a coloured paper circle with the first letter of its name until the art of the
// sheets 45–47 comes), what a pick-up does (kept in the save at once, the banner, the flight to the corner) and what the tests read (`__bb.finds`). Client module.
import { CFG, WORLDS } from "../core/config.js";
import { G } from "../core/active.js";
import { findOf, findShown } from "../core/finds.js";
import { addFind, progress } from "../core/economy.js";
import { logEvent } from "../core/events.js";
import { L, lang } from "../i18n.js";
import { art } from "./art.js";
import { LOOK } from "./look.js";
import { saveProgress } from "./progress.js";
import { ui } from "./state.js";

const find = id => CFG.FINDS.list.find(f => f.id === id);
/** the sticker's name in the language of the game */
export const findName = id => find(id).name[lang];
/** the art name of a sticker ("sticker_park_3" for the id "park-3") and its picture: the image, or null while it is not in */
export const stickerName = id => "sticker_" + id.replace("-", "_");
const stickerPicture = id => art(stickerName(id));
/** the pages of the album: one per world (SPEC-077 adds the Book of secrets after them) */
export const albumPages = () => [...WORLDS];
// the picture `img` (an image or a canvas) fitted into a `box` px square centred at (x, y), keeping its shape
export function drawFit(c, img, x, y, box) {
  const w = img.naturalWidth ?? img.width, h = img.naturalHeight ?? img.height, k = box / Math.max(w, h);
  c.drawImage(img, x - w * k / 2, y - h * k / 2, w * k, h * k);
}
/** draws the sticker `id` into the 2D context c, centred at (x, y), `size` px wide: its picture, or — until it is in — a white paper edge round a coloured circle with the first letter of the name */
export function drawSticker(c, id, x, y, size) {
  const img = stickerPicture(id);
  if (img) { drawFit(c, img, x, y, size); return; }
  const F = LOOK.FINDS_LOOK, r = size / 2;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = "#fff"; c.fill(); c.lineWidth = Math.max(1, size * 0.04); c.strokeStyle = "#1f2937"; c.stroke();
  c.beginPath(); c.arc(x, y, r * (1 - F.edge * 2), 0, Math.PI * 2); c.fillStyle = F.colors[find(id).world]; c.fill();
  c.fillStyle = F.ink; c.font = `900 ${Math.round(size * 0.55)}px system-ui, "Segoe UI", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(findName(id).charAt(0).toUpperCase(), x, y + size * 0.04);
  c.restore();
}
// the missing stickers' silhouettes, made once per sticker while the album is open (openAlbum lets them go): the picture's shape in LOOK.ALBUM_LOOK.silhouette
const shadows = new Map();
/** the silhouette of a sticker: a canvas the size of its picture, or null while the picture is not in */
export function silhouette(id) {
  const img = stickerPicture(id);
  if (!img) return null;
  if (!shadows.has(id)) {
    const cv = document.createElement("canvas"), x = cv.getContext("2d");
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in"; x.fillStyle = LOOK.ALBUM_LOOK.silhouette; x.fillRect(0, 0, cv.width, cv.height);
    shadows.set(id, cv);
  }
  return shadows.get(id);
}
/** the sticker a level hides and whether this device has it: { id, found }, or null (no sticker on the level, or FINDS_ON 0) — the level card, the map and the lobby's chip draw by it */
export function levelFind(world, n) {
  const f = CFG.FINDS_ON ? findOf(world, n) : null;
  return f && { id: f.id, found: !!progress.finds[f.id] };
}
/** the picture a level's sticker slot draws, found or not (the silhouette is made of it): the screens list it in screen-art.js */
export const levelFindArt = (world, n) => { const f = levelFind(world, n); return f ? [stickerName(f.id)] : []; };
/** the pictures of a world's map page now: the magnifier of the counter and the stickers found (their corners) — and, to have ready for the level cards, all its stickers */
export const worldFindArt = world => (CFG.FINDS_ON ? ["ui_magnifier", ...CFG.FINDS.list.filter(f => f.world === world && progress.finds[f.id]).map(f => stickerName(f.id))] : []);
export const worldStickerArt = world => (CFG.FINDS_ON ? CFG.FINDS.list.filter(f => f.world === world).map(f => stickerName(f.id)) : []);
/** how many of the world's stickers the device has */
export const worldFinds = w => CFG.FINDS.list.filter(f => f.world === w && progress.finds[f.id]).length;
/** a find the album has not shown yet: the newest find is later than seen.albumAt (the red dot on the Character button and the tab) */
export function albumDot() {
  const newest = Math.max(0, ...Object.values(progress.finds).map(d => Date.parse(d))), seen = progress.seen.albumAt ? Date.parse(String(progress.seen.albumAt)) : 0;
  return newest > seen;
}
/** the album tab opens (flow.js setShopTab / openShop): on the page of the world played last, nothing shown big, the new finds seen (saved) */
export function openAlbum() {
  Object.assign(ui.album, { page: Math.max(0, albumPages().indexOf(progress.lastWorld)), big: null, focus: null, ring: false });
  shadows.clear();
  if (albumDot()) { progress.seen.albumAt = new Date().toISOString(); saveProgress(); }
}
// the pictures of the album tab for the screen gate (screen-art.js): the page's own and the tape, stamp and the stickers of this page now, those of the pages beside it next (a page turn is no screen change: it never waits)
const pageArt = p => (albumPages()[p] ? CFG.FINDS.list.filter(f => f.world === albumPages()[p]).map(f => stickerName(f.id)) : []);
export const albumArt = () => ({ now: ["album_page", "sticker_tape", "stamp_complete", ...pageArt(ui.album.page)], next: [...pageArt(ui.album.page - 1), ...pageArt(ui.album.page + 1)] });
/** the stickers this device has (the ids): the core places no find of these again */
export const ownedFindIds = () => Object.keys(progress.finds);
/** the core's event "found": into the save at once (a lost level, the map or a closed tab keep it), then the banner and the flight to the corner */
export function foundFind(id) {
  const fresh = addFind(id, new Date().toISOString()), world = find(id).world;
  saveProgress();
  ui.found = { id, t: 0 };
  if (fresh && worldFinds(world) === CFG.FINDS.list.filter(f => f.world === world).length) logEvent("albumPageDone", { world });   // SPEC-076 AC 12: the page is full — once, when the sticker that fills it is new (SPEC-078 gives the reward)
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
