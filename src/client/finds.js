// SPEC-076: the hidden stickers on the client — the state of the album and the art lists of its screens, what a pick-up does (kept in the save at once, the banner, the flight to the corner) and what the tests read
// (`__bb.finds`). The drawing is ui/sticker.js (a coloured paper circle with the first letter of the name is the code-drawn fallback while a picture is not in). Client module.
import { CFG, findById, WORLDS, worldFindList } from "../core/config.js";
import { G } from "../core/active.js";
import { findOf, findShown } from "../core/finds.js";
import { addFind, progress } from "../core/economy.js";
import { pageFull } from "../core/progress-rules.js";
import { rewardItems } from "../core/wardrobe.js";
import { logEvent } from "../core/events.js";
import { L, lang } from "../i18n.js";
import { rewardArt } from "./art.js";
import { LOOK } from "./look.js";
import { markSeen, saveProgress, seenAt } from "./progress.js";
import { bookArt } from "./secrets.js";
import { ui } from "./state.js";

/** the picture of the Book of secrets: its page dot and title, the Secrets button of Progress */
export const SECRETS_ART = "ui_secrets";   // nosemgrep: node_secret — a picture name of the Book of secrets (a game feature), not a credential
/** the sticker's name in the language of the game */
export const findName = id => findById(id).name[lang];
/** the art name of a sticker ("sticker_park_3" for the id "park-3") */
export const stickerName = id => "sticker_" + id.replace("-", "_");
/**
 * the pages of the album: one per world, then the Book of secrets (SPEC-077); `dot`: the picture the page has in the row of page dots (and as its title's picture), none: the world's own
 * @typedef {{ kind: "world", world: string, dot?: undefined } | { kind: "secrets", dot: string, world?: undefined }} AlbumPage
 * @returns {AlbumPage[]}
 */
export const albumPages = () => [...WORLDS.map(world => /** @type {const} */ ({ kind: "world", world })), /** @type {const} */ ({ kind: "secrets", dot: SECRETS_ART })];
/** the sticker a level hides and whether this device has it: { id, found }, or null (no sticker on the level, or FINDS_ON 0) — the level card, the map and the lobby's chip draw by it */
export function levelFind(world, n) {
  const f = CFG.FINDS_ON ? findOf(world, n) : null;
  return f && { id: f.id, found: !!progress.finds[f.id] };
}
/** the picture a level's sticker slot draws, found or not (the silhouette is made of it): the screens list it in screen-art.js */
export const levelFindArt = (world, n) => { const f = levelFind(world, n); return f ? [stickerName(f.id)] : []; };
/** the pictures of a world's map page now: the magnifier of the counter and the stickers found (their corners) — and, to have ready for the level cards, all its stickers */
export const worldFindArt = world => (CFG.FINDS_ON ? ["ui_magnifier", ...worldFindList(world).filter(f => progress.finds[f.id]).map(f => stickerName(f.id))] : []);
export const worldStickerArt = world => (CFG.FINDS_ON ? worldFindList(world).map(f => stickerName(f.id)) : []);
/** how many of the world's stickers the device has */
export const worldFinds = w => worldFindList(w).filter(f => progress.finds[f.id]).length;
/** the worlds whose page is full (`__bb.finds.full`): from the save, whatever way the stickers came (a pickup, a merge, a code, a restored copy) — SPEC-078 grants the accessories from the same state (`grantRewards`, in `addFind` and at every load) */
const fullPages = () => WORLDS.filter(w => pageFull(progress, w));
// the newest dated find or secret: its date (ms; 0 when the device has none) and whether it is a secret
function newestEntry() {
  const newest = { at: 0, secret: false };
  for (const [dated, secret] of [[progress.finds, false], [progress.secrets, true]]) {
    for (const d of Object.values(dated)) if (Date.parse(d) > newest.at) Object.assign(newest, { at: Date.parse(d), secret });
  }
  return newest;
}
/** what the album's red dot points at (SPEC-089: the Album or the Secrets button of Progress): a find or a secret (SPEC-077: the Book of secrets is the album's last page) the album has not shown yet — the newest of them is later than seen.albumAt — "secrets" when that is a secret, else "album"; null: nothing new */
export function albumDotAt() {
  const newest = newestEntry();
  if (newest.at <= seenAt("albumAt")) return null;
  return newest.secret ? "secrets" : "album";
}
/** something new in the album (the red dot on the Character button and the Progress tab) */
export const albumDot = () => albumDotAt() !== null;
/** the Book of secrets: the album's last page */
export const bookPage = () => albumPages().length - 1;
/** the page the album opens on: the world played last — the Book when the dot points at it */
export function albumStartPage() {
  return albumDotAt() === "secrets" ? bookPage() : Math.max(0, albumPages().findIndex(p => p.world === progress.lastWorld));
}
/** the Album opens (flow.js setShopTab / openShop): on its start page, nothing shown big, the new finds seen (saved) */
export function openAlbum() {
  Object.assign(ui.album, { page: albumStartPage(), big: null, focus: null, ring: false });
  if (albumDot()) markSeen("albumAt");
}
// the pictures of the Album for the screen gate (screen-art.js): the page's own and the tape, stamp and the stickers of this page now, those of the pages beside it next (a page turn is no screen change: it never waits)
function pageArt(i) {
  const p = albumPages()[i];
  if (!p) return [];
  return p.kind === "secrets" ? [...bookArt(), ...CFG.SECRET_REWARDS.flatMap(n => rewardArt(rewardItems("secrets:" + n)))] : [...worldStickerArt(p.world), ...rewardArt(rewardItems("page:" + p.world))];   // (SPEC-078: and the sprites of its rewards)
}
// (`page`: the one shown — or the one the tab would open on: the other tabs of the Character screen ask for it ahead, so opening the Album never waits for a picture and swallows a tap)
export const albumArt = (page = ui.album.page) => ({ now: ["album_page", "sticker_tape", "stamp_complete", ...albumPages().map(p => p.dot).filter(Boolean), ...pageArt(page)], next: [...pageArt(page - 1), ...pageArt(page + 1)] });
/** the stickers this device has (the ids): the core places no find of these again */
export const ownedFindIds = () => Object.keys(progress.finds);
/** the core's event "found": into the save at once (a lost level, the map or a closed tab keep it), then the banner and the flight to the corner */
export function foundFind(id) {
  const fresh = addFind(id, new Date().toISOString()), world = findById(id).world;
  saveProgress();
  ui.found = { id, t: 0 };
  if (fresh && pageFull(progress, world)) logEvent("albumPageDone", { world });   // telemetry only (the log of this game): the page is full, once, when the sticker that fills it is new — what the album shows and the grant comes from the state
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
  return { spot: findShown() ? { ...f.cell } : null, taken: !!f && !findShown(), found: { ...progress.finds }, list: CFG.FINDS.list.map(q => q.id), full: fullPages(), banner: foundBannerOn() ? L().foundIt : null };
}
