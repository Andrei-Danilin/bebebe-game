// SPEC-076 AC 10–15, SPEC-077 AC 16: the Character screen's Album tab — one page per world, then the Book of secrets (the last page) (the notebook page, the world's picture and name, "n / 6", six slots in a 3 × 2 grid): a found sticker sits in its slot, slightly tilted, with tape at its
// corners; a missing one is its silhouette with "Level 6" under it (a world the Full game opens: the 🎁 picture instead); a tap shows a sticker big, with its name or where it hides. A full page gets the gold stamp "Complete!" and
// "Reward: soon" (SPEC-078). ◀ ▶, ← →, a swipe, LB / RB and the D-pad turn the pages (the first and last page hand ← → on to the next tab), ↑ ↓ move the ring over the six slots, Enter / A show one big, Escape / B close it, then
// go back (flow.js closeShop). The dot: a red dot on the Character button and on the tab while a find is newer than seen.albumAt. Client module.
import { CFG } from "../../../core/config.js";
import { progress } from "../../../core/economy.js";
import { L } from "../../../i18n.js";
import { worldArt } from "../../art.js";
import { worldOpenNow } from "../../entitlement.js";
import { albumDot, albumPageFull, albumPages, findName, worldFinds, worldStickers } from "../../finds.js";
import { secretName, secretsFound } from "../../secrets.js";
import { albumTurn, closeShop, goBack, lockedText, setShopTab, switchShopTab, tapWorldTab } from "../../flow.js";
import { LOOK } from "../../look.js";
import { ctx, PHONE, UH } from "../../screen.js";
import { ui } from "../../state.js";
import { artOr, drawArtCover, drawArtFit } from "../artdraw.js";
import { fitButton, iconTab } from "../btnlayout.js";
import { fillStroke, regButton, rr } from "../draw.js";
import { progressGeom, px as c } from "../layout.js";
import { dialogCard, dialogGeom } from "../menu.js";
import { M, minHint, minMain, num, pick } from "../panel.js";
import { ringDraw, ringHides, ringKey, ringList, ringPad } from "../ring.js";
import { drawFindSlot, drawStickerPicture, drawStickerShadow } from "../sticker.js";
import { secretPicture } from "../secrets-draw.js";
import { pageDots } from "../story.js";
import { fitLine, lineAt, noteRows, rowsAt } from "../text.js";

const A = () => LOOK.ALBUM_LOOK, own = key => pick(A(), key), st = () => ui.album;
const page = () => albumPages()[st().page];
// a tap hides the ring (the keys put it back); every button of the screen goes through this
const off = fn => ringHides(st(), fn);

// ---------- the page ----------
// a piece of tape across the corner at (x, y): one strip of the tape picture (its crossed pair is cut to the one that runs across a corner: dir −1 "/" at the top left, 1 "\\" at the top right), s px long; none yet: a beige strip
function tape(x, y, s, dir) {
  const F = LOOK.FINDS_LOOK;
  ctx.save(); ctx.translate(x, y); ctx.rotate(dir * Math.PI / 4);
  ctx.beginPath(); ctx.rect(-s, -s * F.tapeThick, 2 * s, s * F.tapeThick * 2); ctx.clip();
  ctx.rotate(-dir * Math.PI / 4);
  if (!drawArtFit("sticker_tape", 0, 0, s * F.tapeFit)) { ctx.rotate(dir * Math.PI / 4); ctx.fillStyle = F.tapeColor; ctx.fillRect(-s / 2, -s * F.tapeStrip / 2, s, s * F.tapeStrip); }
  ctx.restore();
}
// a found sticker: its picture a little tilted (each slot its own way), tape at the two top corners
function drawFound(id, x, y, size, i) {
  const t = A().tilt, s = size * A().tape;
  ctx.save(); ctx.translate(x, y); ctx.rotate(t[i % t.length]);
  const { w, h } = drawStickerPicture(id, 0, 0, size);   // (the picture's own shape: the tape sits on its corners)
  for (const d of [-1, 1]) tape(d * w * (0.5 - A().tapeSink), -h * (0.5 - A().tapeSink), s, d);
  ctx.restore();
}
// one slot in its cell: the sticker (or its silhouette), the text under it, and the button over the whole cell (the first is the one Enter presses with no ring)
function drawSlot(f, i, cell, gift, w) {
  const found = !!progress.finds[f.id], labelH = own("label") * 1.5, size = Math.min(cell.w, cell.h - labelH) * A().stickerK, cx = cell.x + cell.w / 2, cy = cell.y + (cell.h - labelH) / 2;
  if (found) drawFound(f.id, cx, cy, size, i); else drawStickerShadow(f.id, cx, cy, size);
  const text = found ? findName(f.id) : L().albumLevel(f.level), ly = cell.y + cell.h - labelH / 2;
  if (gift && !found) artOr("ui_gift", cx, ly, labelH * A().gift, "🎁", M().ink);
  else lineAt(`album:label:${i}`, fitLine(text, own("label"), minHint(), cell.w), cx, ly, M().ink, { plain: true, cat: "hint" });
  const act = gift && !found ? () => tapWorldTab(w) : () => { st().big = i; };   // (a world the Full game opens: its card, as on the map)
  Object.assign(regButton(cell.x, cell.y, cell.w, cell.h, text, off(act), "album:slot:" + i, cell.w), { main: i === 0 });
}
// the notebook page: its picture (a strip of the left page of the spread, with none of its doodles: LOOK.ALBUM_LOOK.paperCut) in a rounded frame; no picture yet — the paper colour
function drawPaper(r) {
  ctx.save(); rr(r.x, r.y, r.w, r.h, c(A().pageR)); ctx.clip();
  if (!drawArtCover("album_page", r.x, r.y, r.w, r.h, ...A().paperCut)) { ctx.fillStyle = A().page; ctx.fillRect(r.x, r.y, r.w, r.h); }
  ctx.restore();
  rr(r.x, r.y, r.w, r.h, c(A().pageR)); fillStroke("rgba(0,0,0,0)", c(A().pageLine), M().ink);
}
// the strip at the bottom of the page: a full page — the gold stamp, "Complete!" and "Reward: soon"; a world the progress keeps shut — what to finish
function drawStrip(r, w, full, wo) {
  const h = own("strip"), g = own("gap");
  if (full) {
    const s = h * A().stamp;
    ctx.save(); ctx.translate(r.x + s / 2, r.y + r.h - h / 2); ctx.rotate(A().stampTilt);
    if (!drawArtFit("stamp_complete", 0, 0, s)) { ctx.fillStyle = A().stampColor; ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    const left = r.x + s + g, half = (r.x + r.w - left - g) / 2;
    lineAt("album:done", fitLine(L().albumDone, own("label") * 1.3, minMain(), half), left, r.y + r.h - h / 2, M().title, { align: "left" });
    lineAt("album:reward", fitLine(L().albumRewardSoon, own("label"), minHint(), half), r.x + r.w, r.y + r.h - h / 2, M().note, { align: "right", plain: true, cat: "hint" });
  } else if (!wo.open && wo.reason !== "purchase") rowsAt("album:lock", { ...noteRows(lockedText(w), own("label"), minHint(), r.w, 2), align: "center" }, r.x + r.w / 2, r.y + r.h - h, M().lockedInk, 700, lockedText(w));
}

// ---------- the Book of secrets (SPEC-077): the last page — twelve cards in a 4 × 3 grid, each a picture on the left and its name (found) or its hint (missing) on the right ----------
// the "?" card of a secret not found yet: its picture on lined paper, until it is in a paper card drawn by code
function drawUnknownCard(x, y, size) {
  if (drawArtFit("secret_unknown", x, y, size)) return;
  rr(x - size / 2, y - size / 2, size, size, c(A().bookCardR)); fillStroke(A().bookCard, 2, A().bookEdge);
  lineAt("album:unknown", { text: "?", sz: size * 0.6, w: size * 0.4 }, x, y + 1, A().bookEdge, { plain: true });
}
// the world's small picture in the card's corner: a world the Full game opens shows the 🎁 instead
function drawCorner(s, x, y, size) {
  if (secretGift(s)) artOr("ui_gift", x, y, size, "🎁", M().ink); else drawArtFit(worldArt(s.world), x, y, size);
}
// a secret not found whose world the purchase keeps shut
const secretGift = s => !!s.world && !progress.secrets[s.id] && worldOpenNow(s.world).reason === "purchase";
// one card in its cell, and the button over the whole cell (a tap shows it big; a 🎁 one opens the Full game card, as on the map)
function drawSecret(s, i, cell) {
  const found = !!progress.secrets[s.id], gift = secretGift(s), pic = Math.min(cell.h, cell.w * A().bookPic), cx = cell.x + pic / 2, cy = cell.y + cell.h / 2;
  if (found) secretPicture(s.id, cx, cy, pic); else drawUnknownCard(cx, cy, pic);
  if (!found && s.world) { const k = pic * A().bookCorner; drawCorner(s, cx + pic / 2 - k / 2, cy + pic / 2 - k / 2, k); }
  const text = found ? secretName(s.id) : L().secretHint[s.id], gap = own("gap"), x = cell.x + pic + gap, tw = cell.w - pic - gap;
  const rows = noteRows(text, own("label"), minHint(), tw, found ? 2 : A().bookLines, { maxH: cell.h });
  rowsAt(`album:label:${i}`, { ...rows, align: "left" }, x, cy - rows.rows.length * rows.sz * 0.6, M().ink, 800, text);
  const act = gift ? () => tapWorldTab(s.world) : () => { st().big = i; };
  Object.assign(regButton(cell.x, cell.y, cell.w, cell.h, text, off(act), "album:slot:" + i, cell.w), { main: i === 0 });
}
// the Book's body: the grid (the strip's room at the bottom stays free: SPEC-078 puts the three secret rewards there) → what the probe reads
function bookBody(inner, g) {
  const list = CFG.SECRETS.list, cols = A().bookCols, rows = A().bookRows, gh = inner.h - own("strip") - g, cw = (inner.w - (cols - 1) * g) / cols, ch = (gh - (rows - 1) * g) / rows;
  list.forEach((s, i) => drawSecret(s, i, { x: inner.x + (i % cols) * (cw + g), y: inner.y + Math.floor(i / cols) * (ch + g), w: cw, h: ch }));
  return { count: secretsFound(), total: list.length, full: secretsFound() === list.length, slots: list.map(s => ({ id: s.id, found: !!progress.secrets[s.id], gift: secretGift(s) })) };
}

// ---------- a world's page ----------
function worldBody(inner, g, w) {
  const list = worldStickers(w), wo = worldOpenNow(w), gift = wo.reason === "purchase", full = albumPageFull(w);
  const cols = A().cols, rows = A().rows, gh = inner.h - own("strip") - g, cw = (inner.w - (cols - 1) * g) / cols, ch = (gh - (rows - 1) * g) / rows;
  list.forEach((f, i) => drawSlot(f, i, { x: inner.x + (i % cols) * (cw + g), y: inner.y + Math.floor(i / cols) * (ch + g), w: cw, h: ch }, gift, w));
  drawStrip(inner, w, full, wo);
  return { world: w, count: worldFinds(w), total: list.length, full, closed: wo.open ? null : wo.reason, slots: list.map(f => ({ id: f.id, level: f.level, found: !!progress.finds[f.id] })) };
}

// ---------- the screen ----------
// the title of a page: its picture and "name  n / total"
const headOf = p => (p.kind === "secrets" ? { art: "ui_secrets", text: `${L().secretsTitle}  ${secretsFound()} / ${CFG.SECRETS.list.length}` } : { art: worldArt(p.world), text: `${L().worlds[p.world]}  ${worldFinds(p.world)} / ${worldStickers(p.world).length}` });
export function albumPage() {
  const G = progressGeom(), B = G.B, g = own("gap"), p = page(), head = headOf(p);
  const area = { x: G.left.x, y: G.left.y, w: G.right.x + G.right.w - G.left.x, h: G.left.h }, nw = PHONE ? B : B * 1.4, icon = B * 0.9, sp = num("sp");
  fitButton(area.x, area.y, nw, B, "◀", M().nav, off(() => albumTurn(-1)), "small").id = "album:prev";
  fitButton(area.x + area.w - nw, area.y, nw, B, "▶", M().nav, off(() => albumTurn(1)), "small").id = "album:next";
  const t = fitLine(head.text, num("head"), minMain(), area.w - 2 * (nw + g) - icon - sp), x0 = area.x + area.w / 2 - (icon + sp + t.w) / 2;
  drawArtFit(head.art, x0 + icon / 2, area.y + B / 2, icon);
  lineAt("album:title", t, x0 + icon + sp, area.y + B / 2, M().ink, { align: "left", plain: true });
  const dotsH = own("strip") * 0.5, top = area.y + B + own("headGap"), sheet = { x: area.x, y: top, w: area.w, h: area.y + area.h - dotsH - top - g };
  drawPaper(sheet);
  const inner = { x: sheet.x + own("pad"), y: sheet.y + own("pad"), w: sheet.w - 2 * own("pad"), h: sheet.h - 2 * own("pad") };
  const info = p.kind === "secrets" ? bookBody(inner, g) : worldBody(inner, g, p.world), n = albumPages().length;
  const dots = pageDots({ n, cur: st().page, cx: area.x + area.w / 2, cy: sheet.y + sheet.h + g + dotsH / 2, colourOf: i => (i === st().page ? M().title : M().panel), pics: { [n - 1]: "ui_secrets" } });
  ui.hudRects.push({ id: "album:dots", ...dots });
  ringDraw(st(), ringList("album:slot:"));
  ui.albumInfo = { page: st().page, kind: p.kind, ...info, big: st().big, ring: st().ring, focus: st().focus };
}

// a card shown big, over the page (screens.js draws it with the card's dim): the title, the picture drawn by draw(cx, cy, size) and the text under it
function bigCard(title, text, draw) {
  const d = dialogGeom(), cw = Math.min(d.cw, own("bigW") * d.k), ch = Math.min(UH - 8 * d.k, cw * A().bigH);
  const card = dialogCard({ ...d, cw }, ch, title, ["album:close", "album:bigTitle"], () => { st().big = null; }), rows = noteRows(text, own("label") * 1.2, minMain(), cw - 2 * d.pad, 3);
  const room = card.y + ch - d.pad - card.body - rows.rows.length * rows.sz * 1.2, size = Math.min(room, cw * A().big), cx = card.x + cw / 2;
  draw(cx, card.body + size / 2, size);
  rowsAt("album:bigText", rows, cx, card.body + size + d.g, M().ink, 800, text);
  ui.albumInfo = { ...ui.albumInfo, bigText: text };
}
// a sticker shown big: the found one with its name, a missing one with where it hides
function drawFindBig(w) {
  const f = worldStickers(w)[st().big], found = !!progress.finds[f.id];
  bigCard(found ? findName(f.id) : L().worlds[w], found ? `${L().worlds[w]} · ${L().albumLevel(f.level)}` : L().albumHint(f.level, L().worlds[w]), (x, y, size) => drawFindSlot(f.id, found, x, y, size));
  ui.albumInfo.bigFound = found;
}
// a secret shown big: the found one with its name and what happened, a missing one as its "?" card with the hint
function drawSecretBig() {
  const s = CFG.SECRETS.list[st().big], found = !!progress.secrets[s.id];
  bigCard(found ? secretName(s.id) : L().secretsTitle, found ? L().secretLine[s.id] : L().secretHint[s.id], (x, y, size) => (found ? secretPicture(s.id, x, y, size) : drawUnknownCard(x, y, size)));
  ui.albumInfo.bigFound = found;
}
export function drawAlbumBig() {
  const p = page();
  if (p.kind === "secrets") drawSecretBig(); else drawFindBig(p.world);
}

// the red dot on a button (its id) while a find is new: the Character button of the home screen and the Album tab
export function drawAlbumDot(id) {
  const b = ui.buttons.find(q => q.id === id);
  if (!b || !albumDot()) return;
  const D = PHONE ? A().phone.dot : A().dot, r = c(D.r);
  ctx.beginPath(); ctx.arc(b.x + b.w - r * 0.7, b.y + r * 0.7, r, 0, Math.PI * 2); ctx.fillStyle = D.fill; ctx.fill();
  ctx.lineWidth = c(D.w); ctx.strokeStyle = D.ring; ctx.stroke();
  ui.dots.push(id);
}

// the "Album: n / 36" button of the Progress page (it opens the tab), under the clothes line of the right column
export function albumLine() {
  const G = progressGeom(), at = ui.hudRects.find(r => r.id === "progress:clothes");
  if (!at) return;
  const n = CFG.FINDS.list.filter(f => progress.finds[f.id]).length, text = L().albumCount(n, CFG.FINDS.list.length);
  iconTab(G.right.x, at.y + at.h + c(A().lineGap), G.right.w, PHONE ? G.B : G.B * A().lineH, { icon: "ui_album", text, full: "📒 " + text, color: M().friends, act: () => setShopTab("album"), id: "progress:album:open" }, "small");
}

// ---------- keyboard and gamepad ----------
// ← → turn the page (past the first or last: the next tab), ↑ ↓ move the ring over the slots, Enter / Space show the ringed one big (with no ring: the first); with a sticker big, Enter / Space close it
// (Escape does too: goBack → closeShop). → whether a press sound goes with it
export function albumKey(code) {
  if (st().big !== null) { if (code === "Enter" || code === "NumpadEnter" || code === "Space") closeShop(); return false; }
  if (code === "ArrowLeft" || code === "ArrowRight") { const d = code === "ArrowLeft" ? -1 : 1; albumTurn(d) || switchShopTab(d); return false; }
  return ringKey(code, st(), "album:slot:");
}
// the D-pad and LB / RB turn the page like the arrows, up / down the ring, A / Start show one big, B closes it or goes back
const PAD_TURN = new Map([[14, -1], [15, 1], [LOOK.PAD_PREV_WORLD, -1], [LOOK.PAD_NEXT_WORLD, 1]]);
export function albumPad(b) {
  if (st().big !== null) { if (b === 0 || b === 1 || b === 9) closeShop(); return false; }
  if (PAD_TURN.has(b)) { const d = PAD_TURN.get(b); albumTurn(d) || switchShopTab(d); return false; }
  return ringPad(b, st(), "album:slot:", goBack);
}
