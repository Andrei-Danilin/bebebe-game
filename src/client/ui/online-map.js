// SPEC-046 AC 7 (client): the host's map in the online lobby — the owner's world strip (six world chips) and the 20 levels of the chosen world with their stars, as on the menu map
// (ui/map.js: the same colours from LOOK.MENU_LOOK.map, the same world icons and themes), drawn from the Room's roomState (online/lobby.js: `hostMap`), the same for everybody. The owner taps a
// world chip or a level (they are buttons: `online:world:<name>`, `online:stop:<n>`); a guest sees the very same drawing, read-only (no buttons). A locked level or world — also the
// "purchase" lock of the Full game, a 🎁 — looks locked for everybody. The menu map itself (ui/map.js) reads the local progress and the active game, so it is not called here: the lobby shows
// somebody else's map. The pictures of the menu map are not used (the lobby screen has no picture list to wait for): code-drawn chips and cells. Client module.
import { CFG, levelsPerWorld, WORLDS } from "../../core/config.js";
import { LOOK, WORLD_ICONS } from "../look.js";
import * as lobby from "../online/lobby.js";
import { ctx, PHONE } from "../screen.js";
import { ui } from "../state.js";
import { THEMES } from "../three/themes.js";
import { rowsAt } from "./buttons.js";
import { drawStar, fillStroke, regButton, rr } from "./draw.js";
import { cpx, minPx } from "./layout.js";
import { fitText, noteRows, noteText } from "./text.js";
import { textW } from "./measure.js";

const O = () => LOOK.ONLINE_UI, K = () => LOOK.ONLINE_UI.map, A = () => LOOK.MENU_LOOK.map, M = () => LOOK.MENU_LOOK;
const c = n => (PHONE ? cpx(n) : n);

/**
 * A text in at most two rows, centred in [x, y, w, h] (a long kid's name in a long language: one row would shrink below the readable size); recorded in hudRects under `id` (text = the rows
 * joined, rows, size). The size goes down to the phone's main-text floor, and a text that still does not fit is noted as an overflow (the tests fail on it).
 */
export function textRows(id, text, x, y, w, h, size, weight, color) {
  const min = PHONE ? minPx("main") : O().minMainDesk, b = noteRows(text, size, min, w, 2, { maxH: h }), hh = b.rows.length * b.sz * 1.2;
  rowsAt(id, b, x + w / 2, y + (h - hh) / 2, color, weight);
  if (PHONE) noteText("main", b.sz);
}

/**
 * Where the map's parts go in the body [y0, y1] of the lobby: the strip of world chips with the title beside it, the 20 level cells in `cols` columns, and the row below them (the share control).
 * @param {{ X0: number, X1: number, g: number, B: number }} f @param {number} y0 @param {number} y1
 */
export function hostMapGeom(f, y0, y1) {
  const W = f.X1 - f.X0, g = f.g, cols = O().cols, rows = Math.ceil(levelsPerWorld() / cols);
  const s = Math.min(c(PHONE ? O().phoneStop : O().stop), (W - (cols - 1) * g) / cols);
  const total = s + g + rows * s + (rows - 1) * g + g + f.B, top = y0 + Math.max(0, (y1 - y0 - total) / 2);
  const gridW = cols * s + (cols - 1) * g, gx = f.X0 + (W - gridW) / 2, gy = top + s + g;
  return {
    s, g, strip: { x: f.X0, y: top, s, w: WORLDS.length * s + (WORLDS.length - 1) * g },
    title: { x: f.X0 + WORLDS.length * s + WORLDS.length * g, y: top, w: W - WORLDS.length * s - WORLDS.length * g, h: s },
    cells: Array.from({ length: levelsPerWorld() }, (_, i) => ({ n: i + 1, x: gx + (i % cols) * (s + g), y: gy + Math.floor(i / cols) * (s + g), w: s, h: s })),
    row: { x: f.X0, y: gy + rows * s + (rows - 1) * g + g, w: W, h: f.B, g }
  };
}

const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
const emojiAt = (text, x, y, size) => { ctx.font = `${size}px system-ui, ${EMOJI}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = K().ink; ctx.fillText(text, x, y); };
const ring = (x, y, s) => { const p = c(K().ringPad); rr(x - p, y - p, s + 2 * p, s + 2 * p, s * K().ringR); ctx.lineWidth = c(A().ringW); ctx.strokeStyle = A().ring; ctx.stroke(); };
// one world chip: the world's icon on its ground colour, a lock (🔒) or a gift (🎁, the Full game) on a world that is shut, a ring on the chosen world
function worldChip(w, x, y, s, info, sel) {
  rr(x, y, s, s, s * K().r); fillStroke(info.open ? THEMES[w].g1 : A().closed, c(K().line), M().ink);
  ctx.globalAlpha = info.open ? 1 : K().dim; emojiAt(WORLD_ICONS[w], x + s / 2, y + s / 2 + s / K().ref, s * K().icon); ctx.globalAlpha = 1;
  if (!info.open) emojiAt(info.reason === "purchase" ? "🎁" : "🔒", x + s * K().markAt, y + s * K().markAt, s * K().mark);
  if (sel) ring(x, y, s);
}
// one level cell: its number, the stars under it (a locked level shows a 🔒 instead), the ring on the chosen level, the "next to play" colour on the level the host has just opened
function levelCell(q, info, chosen, next) {
  const s = q.w, min = PHONE ? minPx("main") : O().minMainDesk;
  rr(q.x, q.y, s, s, s * K().r); fillStroke(info.locked ? A().closed : next ? A().next : A().open, c(K().line), M().ink);
  const sz = fitText(String(q.n), q.x + s / 2, q.y + s * K().numY, Math.max(s * K().num, min), s - c(K().numPad), "center", info.locked ? M().lockedInk : M().ink, 900, min);
  if (info.locked) emojiAt("🔒", q.x + s / 2, q.y + s * K().lowY, s * K().lock);
  else for (let i = 0; i < CFG.STARS_PER_LEVEL; i++) drawStar(q.x + s / 2 + (i - (CFG.STARS_PER_LEVEL - 1) / 2) * s * K().starDx, q.y + s * K().lowY, s * K().starR, i < info.stars);
  if (chosen) ring(q.x, q.y, s);
  return sz;
}

/**
 * Draw the host's map into the geometry `G` (hostMapGeom). The owner's chips and cells are buttons (`act`), a guest's are only drawn; `rect(id, x, y, w, h, text, extra)` records a text for the tests.
 * Writes `ui.online.mapInfo` (what is drawn: for tests and __bb.online.map). `titleOpen`: the title may be drawn (no toast or reconnecting pill is using its place).
 * @param {ReturnType<typeof hostMapGeom>} G @param {{ rect: Function, title: string, titleOpen: boolean, tapLocked: () => void }} io
 */
export function drawHostMap(G, io) {
  const owner = lobby.isOwner(), ch = lobby.chosen(), view = lobby.mapView();   // (the map is decoded once per frame)
  const stops = [], worlds = [], winfo = Object.fromEntries(WORLDS.map(w => [w, lobby.worldInfo(w, view)]));
  WORLDS.forEach((w, i) => {
    const info = winfo[w], x = G.strip.x + i * (G.s + G.g), sel = w === ch.world;
    worldChip(w, x, G.strip.y, G.s, info, sel);
    if (owner) regButton(x, G.strip.y, G.s, G.s, WORLD_ICONS[w], () => { ui.online.ring = false; if (!lobby.pickWorld(w)) io.tapLocked(); }, "online:world:" + w, G.s);
    else io.rect("online:world:" + w, x, G.strip.y, G.s, G.s, WORLD_ICONS[w], { open: info.open, chosen: sel });
    worlds.push({ world: w, open: info.open, reason: info.reason, chosen: sel });
  });
  if (io.titleOpen) textRows("online:hostMap", io.title, G.title.x + c(K().titlePad), G.title.y, G.title.w - c(K().titlePad), G.title.h, c((PHONE ? O().phoneText : O().text) + K().titleBoost), 900, M().ink);
  G.cells.forEach(q => {
    const info = lobby.stopInfo(ch.world, q.n, view), isChosen = q.n === ch.n, next = !info.locked && q.n === winfo[ch.world].unlocked && !info.won;
    const sz = levelCell(q, info, isChosen, next);
    if (owner) {
      const b = regButton(q.x, q.y, q.w, q.h, String(q.n), () => { ui.online.ring = false; if (!lobby.pickStop(q.n)) io.tapLocked(); }, "online:stop:" + q.n, textW(String(q.n)));
      b.size = sz;
    } else io.rect("online:stop:" + q.n, q.x, q.y, q.w, q.h, String(q.n), { size: sz });
    stops.push({ n: q.n, locked: info.locked, stars: info.stars, chosen: isChosen, next });
  });
  ui.online.mapInfo = { world: ch.world, n: ch.n, readOnly: !owner, host: lobby.ownerName(), worlds, stops };
}
