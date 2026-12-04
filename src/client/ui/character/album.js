// SPEC-076 AC 10–15, SPEC-077 AC 16: the Character screen's Album (SPEC-089: a view of Progress, opened by its Album and Secrets buttons, no tab of the row) — one page per world, then the Book of secrets (the last page) (the notebook page, the world's picture and name, "n / 6", six slots in a 3 × 2 grid): a found sticker sits in its slot, slightly tilted, with tape at its
// corners; a missing one is its silhouette with "Level 6" under it (a world the Full game opens: the 🎁 picture instead); a tap shows a sticker big, with its name or where it hides. A full page gets the gold stamp "Complete!" and
// "Reward: soon" (SPEC-078). ◀ ▶, ← →, a swipe, LB / RB and the D-pad turn the pages (the first and last page hand ← → on to the next tab), ↑ ↓ move the ring over the six slots, Enter / A show one big, Escape / B close it, then
// go back (flow.js closeShop). The dot: a red dot on the Character button, the Progress tab and the Album or Secrets button of Progress while a find or secret is newer than seen.albumAt. Client module.
import { CFG, worldFindList } from "../../../core/config.js";
import { progress } from "../../../core/economy.js";
import { pageFull } from "../../../core/progress-rules.js";
import { wearExtra } from "../../outfits.js";
import { ports } from "../../ports.js";
import { rewardOf } from "../../rewards.js";
import { drawExtraPicture } from "../extra-picture.js";
import { L } from "../../../i18n.js";
import { worldArt } from "../../art.js";
import { worldOpenNow } from "../../entitlement.js";
import { albumPages, findName, worldFinds } from "../../finds.js";
import { secretName, secretsFound } from "../../secrets.js";
import { albumTurn, closeShop, goBack, lockedText, openSecrets, setShopTab, switchShopTab, tapWorldTab } from "../../flow.js";
import { LOOK } from "../../look.js";
import { ctx, PHONE, UH } from "../../screen.js";
import { ui } from "../../state.js";
import { artOr, drawArtCover, drawArtFit } from "../artdraw.js";
import { btnWide, fitButton, iconOnlyButton, iconTab, layoutRow, tabExtra, tabWanted } from "../btnlayout.js";
import { fillStroke, regButton, rr } from "../draw.js";
import { btnGap, progressGeom, px as c } from "../layout.js";
import { dialogCard, dialogGeom } from "../menu.js";
import { M, minHint, minMain, num, pick } from "../panel.js";
import { ringDraw, ringHides, ringKey, ringList, ringPad } from "../ring.js";
import { drawFindSlot, drawStickerPicture, drawStickerShadow } from "../sticker.js";
import { drawUnknownCard, secretPicture } from "../secrets-draw.js";
import { pageDots } from "../story.js";
import { fitLine, lineAt, noteRows, noteText, rowsAt } from "../text.js";

const LINE_H = 1.2;   // (the line height rowsAt uses, in sizes of the text)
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
// ---------- the rewards (SPEC-078): the accessories a page or a count of secrets gives ----------
const rewardWidth = (items, pic) => items.length * pic + (items.length - 1) * own("picGap");
// the pictures of a reward (the kid's, then Dad's) from x (their left edge) on the line cy, `pic` px each; in colour once this device may wear it or only the Full game keeps it from the kid (SPEC-083: earned, 🎁), else their silhouettes
function rewardPictures(reward, x, cy, pic) {
  const locked = !(reward.usable || (reward.earned && reward.gift));
  reward.items.forEach((it, i) => drawExtraPicture(it.slot, it.idx, { x: x + pic / 2 + i * (pic + own("picGap")), y: cy, size: pic, locked }));
}
const tryWidth = h => btnWide(0, L().rewardTry, "small", h);
// "Try it on": wears the first item (the kid's if there is one) and opens the wardrobe on its row; `icon`: only the wardrobe's picture (the Book's three slots, when their words do not all fit)
function tryButton(items, box, id, icon = false) {
  const [it] = items, act = off(() => { wearExtra(it.slot, it.idx); setShopTab("wardrobe"); });
  if (icon) return iconOnlyButton(box.x, box.y, box.w, box.h, "shop_wardrobe", "👕", M().friends, act, "small", id);
  return Object.assign(fitButton(box.x, box.y, box.w, box.h, L().rewardTry, M().friends, act, "small"), { id });
}
// SPEC-083: 🎁 in place of "Try it on" — only the Full game opens this reward: a tap opens its card, as the map's 🎁 does
const giftButton = (box, id) => iconOnlyButton(box.x, box.y, box.w, box.h, "ui_gift", "🎁", M().friends, off(() => ports.openFullCard()), "small", id);
// "New in the wardrobe!" in up to two rows, its right edge at x, centred on the line cy → its width
function newLine(id, x, cy, maxW) {
  const rows = noteRows(L().rewardNew, own("label"), minHint(), maxW, 2);
  if (PHONE) noteText("hint", rows.sz);
  rowsAt(id, { ...rows, align: "right" }, x, cy - rows.rows.length * rows.sz * LINE_H / 2, M().ink, 800);
  return rows.w;
}
// the right end of a strip, from the edge `right` on the line cy: "New in the wardrobe!" and "Try it on" (the reward can be worn), or the 🎁 (only the Full game opens it), or nothing → where the pictures end
function rewardEnd(reward, right, cy, maxW) {
  const h = own("strip"), g = own("gap");
  if (reward.usable) {
    const bw = tryWidth(h);
    tryButton(reward.items, { x: right - bw, y: cy - h / 2, w: bw, h }, "album:try");
    return right - bw - g - newLine("album:new", right - bw - g, cy, maxW) - g;
  }
  if (!reward.gift) return right;
  giftButton({ x: right - h, y: cy - h / 2, w: h, h }, "album:gift");
  return right - h - g;
}
// the strip at the bottom of a world's page, from the right: its two accessories (silhouettes until the page is full and the device may wear them) and "New in the wardrobe!" and "Try it on" beside them (🎁 when only the Full game opens them); at the left the gold stamp and
// "Complete!" (a full page), or what to finish (a world the progress keeps shut)
function drawStrip(r, w, full, wo, reward) {
  const h = own("strip"), g = own("gap"), cy = r.y + r.h - h / 2, pic = h * A().rewardPic, pw = rewardWidth(reward.items, pic);
  const picsAt = rewardEnd(reward, r.x + r.w, cy, r.w * A().newW) - pw;
  rewardPictures(reward, picsAt, cy, pic);
  const left = full ? r.x + h * A().stamp + g : r.x, room = picsAt - g - left;
  if (full) {
    const s = h * A().stamp;
    ctx.save(); ctx.translate(r.x + s / 2, cy); ctx.rotate(A().stampTilt);
    if (!drawArtFit("stamp_complete", 0, 0, s)) { ctx.fillStyle = A().stampColor; ctx.beginPath(); ctx.arc(0, 0, s / 2, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
    lineAt("album:done", fitLine(L().albumDone, own("label") * 1.3, minMain(), room), left, cy, M().title, { align: "left" });
  } else if (!wo.open && wo.reason !== "purchase") {
    const rows = noteRows(lockedText(w), own("label"), minHint(), room, 2);
    rowsAt("album:lock", { ...rows, align: "center" }, left + room / 2, cy - rows.rows.length * rows.sz * LINE_H / 2, M().lockedInk, 700, lockedText(w));
  }
}

// ---------- the Book of secrets (SPEC-077): the last page — twelve cards in a 4 × 3 grid, each a picture on the left and its name (found) or its hint (missing) on the right ----------
// the world's small picture in the card's corner: a world the Full game opens shows the 🎁 instead
function drawCorner(s, x, y, size) {
  if (secretGift(s)) artOr("ui_gift", x, y, size, "🎁", M().ink); else drawArtFit(worldArt(s.world), x, y, size);
}
// a secret not found whose world the purchase keeps shut
const secretGift = s => !!s.world && !progress.secrets[s.id] && worldOpenNow(s.world).reason === "purchase";
// one card in its cell, and the button over the whole cell (a tap shows it big; a 🎁 one opens the Full game card, as on the map)
function drawSecret(s, i, cell) {
  const found = !!progress.secrets[s.id], gift = secretGift(s), pic = Math.min(cell.h, cell.w * (PHONE ? A().phone : A()).bookPic), cx = cell.x + pic / 2, cy = cell.y + cell.h / 2;
  if (found) secretPicture(s.id, cx, cy, pic); else drawUnknownCard(cx, cy, pic);
  if (!found && s.world) { const k = pic * A().bookCorner; drawCorner(s, cx + pic / 2 - k / 2, cy + pic / 2 - k / 2, k); }
  const text = found ? secretName(s.id) : L().secretHint[s.id], gap = own("gap"), x = cell.x + pic + gap, tw = cell.w - pic - gap;
  const rows = noteRows(text, own("label"), minHint(), tw, found ? 2 : A().bookLines, { maxH: cell.h });
  rowsAt(`album:label:${i}`, { ...rows, align: "left" }, x, cy - rows.rows.length * rows.sz * LINE_H / 2, M().ink, 800, text);
  const act = gift ? () => tapWorldTab(s.world) : () => { st().big = i; };
  Object.assign(regButton(cell.x, cell.y, cell.w, cell.h, secretName(s.id), off(act), "album:slot:" + i, cell.w), { main: i === 0 });   // (the button's name is the secret's, hint or not: the hint is drawn text, and ends with "…" in one language)
}
// the three slots of the Book's strip with the Try-it-on button of width `btn`: each its reward, what leads (the button or the 🎁) and, unless earned, its need line — which shares what the other parts leave of the strip's width (never less than
// LOOK.ALBUM_LOOK.needW of it), so a long language's line takes one row or two, not three
function bookSlots(r, btn, pic) {
  const h = own("strip"), g = own("gap");
  const slots = CFG.SECRET_REWARDS.map(n => {
    const reward = rewardOf("secrets:" + n), lead = reward.usable ? btn : h * Number(reward.gift);
    return { n, reward, lead, needed: !(reward.usable || (reward.earned && reward.gift)) };
  });
  const fixed = slots.reduce((a, s) => a + rewardWidth(s.reward.items, pic) + g + s.lead + (s.needed && s.lead ? g : 0), 0), needers = slots.filter(s => s.needed).length;
  const room = Math.max(r.w * A().needW, (r.w - 2 * g - fixed) / Math.max(1, needers));
  return slots.map(s => {
    const need = s.needed ? noteRows(L().extraFromSecrets(s.n), own("label"), minHint(), room, 2) : null;
    return { ...s, need, w: rewardWidth(s.reward.items, pic) + g + s.lead + (need ? (s.lead ? g : 0) + need.w : 0) };
  });
}
// the strip of the Book (SPEC-078): a slot for each count of CFG.SECRET_REWARDS — its accessories (silhouettes until the count of secrets is found) and, beside them, "Try it on" once it is (SPEC-083: 🎁 when only the Full game opens
// it, with what it takes while it is not earned), else what it takes; the slots share the width by what they hold → what the probe reads
function bookRewards(r) {
  const h = own("strip"), g = own("gap"), cy = r.y + r.h - h / 2, pic = h * A().rewardPic, make = btn => bookSlots(r, btn, pic);
  const width = list => list.reduce((a, s) => a + s.w, 0) + 2 * g;
  const words = make(tryWidth(h)), icon = width(words) > r.w, slots = icon ? make(h) : words;   // (all three earned in a long language: the buttons shrink to the wardrobe's picture)
  let x = r.x + Math.max(0, (r.w - width(slots)) / 2);   // (the slots go in the middle, g apart: a little room left over is no reason to spread them)
  slots.forEach((s, i) => {
    const { items, usable, gift } = s.reward, bx = x + rewardWidth(items, pic) + g;
    rewardPictures(s.reward, x, cy, pic);
    if (usable) tryButton(items, { x: bx, y: cy - h / 2, w: s.lead, h }, "album:try:" + i, icon);
    else if (gift) giftButton({ x: bx, y: cy - h / 2, w: h, h }, "album:gift:" + i);
    if (s.need) {
      if (PHONE) noteText("hint", s.need.sz);
      rowsAt("album:need:" + i, { ...s.need, align: "left" }, bx + (s.lead ? s.lead + g : 0), cy - s.need.rows.length * s.need.sz * LINE_H / 2, M().lockedInk, 800, L().extraFromSecrets(s.n));
    }
    x += s.w + g;
  });
  return { rewards: slots.map(s => ({ n: s.n, items: s.reward.items.map(q => q.id), earned: s.reward.earned })), giftSlots: slots.filter(s => s.reward.gift).map(s => s.n) };
}
// the Book's body: the grid, then the strip of the rewards → what the probe reads
function bookBody(inner, g) {
  const list = CFG.SECRETS.list, cols = A().bookCols, rows = A().bookRows, gh = inner.h - own("strip") - g, cw = (inner.w - (cols - 1) * g) / cols, ch = (gh - (rows - 1) * g) / rows;
  list.forEach((s, i) => drawSecret(s, i, { x: inner.x + (i % cols) * (cw + g), y: inner.y + Math.floor(i / cols) * (ch + g), w: cw, h: ch }));
  return { count: secretsFound(), total: list.length, full: secretsFound() === list.length, ...bookRewards(inner), slots: list.map(s => ({ id: s.id, found: !!progress.secrets[s.id], gift: secretGift(s) })) };
}

// ---------- a world's page ----------
function worldBody(inner, g, w) {
  const list = worldFindList(w), wo = worldOpenNow(w), gift = wo.reason === "purchase", full = pageFull(progress, w), reward = rewardOf("page:" + w);
  const cols = A().cols, rows = A().rows, gh = inner.h - own("strip") - g, cw = (inner.w - (cols - 1) * g) / cols, ch = (gh - (rows - 1) * g) / rows;
  list.forEach((f, i) => drawSlot(f, i, { x: inner.x + (i % cols) * (cw + g), y: inner.y + Math.floor(i / cols) * (ch + g), w: cw, h: ch }, gift, w));
  drawStrip(inner, w, full, wo, reward);
  return { world: w, count: worldFinds(w), total: list.length, full, reward: { items: reward.items.map(q => q.id), earned: reward.earned }, gift: reward.gift, closed: wo.open ? null : wo.reason, slots: list.map(f => ({ id: f.id, level: f.level, found: !!progress.finds[f.id] })) };
}

// ---------- the screen ----------
// the title of a page: its picture and "name  n / total"
function headOf(p) {
  if (p.kind === "secrets") return { art: p.dot, text: `${L().secretsTitle}  ${secretsFound()} / ${CFG.SECRETS.list.length}` };
  return { art: worldArt(p.world), text: `${L().worlds[p.world]}  ${worldFinds(p.world)} / ${worldFindList(p.world).length}` };
}
export function albumPage() {
  const G = progressGeom(), B = G.B, g = own("gap"), p = page(), head = headOf(p);
  const area = { x: G.left.x, y: G.left.y, w: G.right.x + G.right.w - G.left.x, h: G.left.h }, nw = PHONE ? B : B * 1.4, icon = B * 0.9, sp = num("sp");
  fitButton(area.x, area.y, nw, B, "◀", M().nav, off(() => albumTurn(-1)), "small").id = "album:prev";
  fitButton(area.x + area.w - nw, area.y, nw, B, "▶", M().nav, off(() => albumTurn(1)), "small").id = "album:next";
  const t = fitLine(head.text, num("head"), minMain(), area.w - 2 * (nw + g) - icon - sp), x0 = area.x + area.w / 2 - (icon + sp + t.w) / 2;
  drawArtFit(head.art, x0 + icon / 2, area.y + B / 2, icon);
  lineAt("album:title", t, x0 + icon + sp, area.y + B / 2, M().ink, { align: "left", plain: true });
  const dotsH = own("dots"), top = area.y + B + own("headGap"), sheet = { x: area.x, y: top, w: area.w, h: area.y + area.h - dotsH - top - g };
  drawPaper(sheet);
  const inner = { x: sheet.x + own("pad"), y: sheet.y + own("pad"), w: sheet.w - 2 * own("pad"), h: sheet.h - 2 * own("pad") };
  const info = p.kind === "secrets" ? bookBody(inner, g) : worldBody(inner, g, p.world), n = albumPages().length;
  const dots = pageDots({ n, cur: st().page, cx: area.x + area.w / 2, cy: sheet.y + sheet.h + g + dotsH / 2, colourOf: i => (i === st().page ? M().title : M().panel), pics: albumPages().map(q => q.dot) });
  ui.hudRects.push({ id: "album:dots", ...dots });
  ringDraw(st(), ringList("album:slot:"));
  ui.albumInfo = { page: st().page, kind: p.kind, ...info, big: st().big, ring: st().ring, focus: st().focus };
}

// a card shown big, over the page (screens.js draws it with the card's dim): the title, the picture drawn by draw(cx, cy, size) and the text under it
function bigCard(title, text, found, draw) {
  const d = dialogGeom(), cw = Math.min(d.cw, own("bigW") * d.k), ch = Math.min(UH - 8 * d.k, cw * A().bigH);
  const card = dialogCard({ ...d, cw, center: true }, ch, title, ["album:close", "album:bigTitle"], () => { st().big = null; }), rows = noteRows(text, own("label") * 1.2, minMain(), cw - 2 * d.pad, 3);
  const room = card.y + ch - d.pad - card.body - rows.rows.length * rows.sz * 1.2, size = Math.min(room, cw * A().big), cx = card.x + cw / 2;
  draw(cx, card.body + size / 2, size);
  rowsAt("album:bigText", rows, cx, card.body + size + d.g, M().ink, 800, text);
  ui.albumInfo = { ...ui.albumInfo, bigText: text, bigFound: found };
}
// a sticker shown big: the found one with its name, a missing one with where it hides
function drawFindBig(w) {
  const f = worldFindList(w)[st().big], found = !!progress.finds[f.id];
  bigCard(found ? findName(f.id) : L().worlds[w], found ? `${L().worlds[w]} · ${L().albumLevel(f.level)}` : L().albumHint(f.level, L().worlds[w]), found, (x, y, size) => drawFindSlot(f.id, found, x, y, size));
}
// a secret shown big: the found one with its name and what happened, a missing one as its "?" card with the hint
function drawSecretBig() {
  const s = CFG.SECRETS.list[st().big], found = !!progress.secrets[s.id];
  bigCard(found ? secretName(s.id) : L().secretsTitle, found ? L().secretLine[s.id] : L().secretHint[s.id], found, (x, y, size) => (found ? secretPicture(s.id, x, y, size) : drawUnknownCard(x, y, size)));
}
export function drawAlbumBig() {
  const p = page();
  if (p.kind === "secrets") drawSecretBig(); else drawFindBig(p.world);
}

// the red dot on a button (its id) while `on` — a find or secret is new (the Progress tab and its Album or Secrets button), an accessory is (the Wardrobe tab), either (the Character button of the home screen)
export function drawNewDot(id, on) {
  const b = ui.buttons.find(q => q.id === id);
  if (!b || !on) return;
  const D = PHONE ? A().phone.dot : A().dot, r = c(D.r);
  ctx.beginPath(); ctx.arc(b.x + b.w - r * 0.7, b.y + r * 0.7, r, 0, Math.PI * 2); ctx.fillStyle = D.fill; ctx.fill();
  ctx.lineWidth = c(D.w); ctx.strokeStyle = D.ring; ctx.stroke();
  ui.dots.push(id);
}

// the buttons of the Progress page, under the clothes line of the right column (SPEC-089): "Album: n / 36" opens the Album, "Secrets: n / 12" the Book of secrets; side by side when both fit the column, else one under the other
export function albumButtons() {
  const G = progressGeom(), at = ui.hudRects.find(r => r.id === "progress:clothes");
  if (!at) return;
  const h = PHONE ? G.B : G.B * A().lineH, top = at.y + at.h + c(A().lineGap), finds = CFG.FINDS.list.filter(f => progress.finds[f.id]).length;
  const buttons = [
    { id: "progress:album:open", icon: "ui_album", emoji: "📒", text: L().albumCount(finds, CFG.FINDS.list.length), act: () => setShopTab("album") },
    { id: "progress:secrets:open", icon: "ui_secrets", emoji: "🤫", text: L().secretsCount(secretsFound(), CFG.SECRETS.list.length), act: openSecrets }];
  const items = buttons.map(b => ({ text: b.text, extra: tabExtra(h), pref: btnWide(0, b.text, "small", h) + tabWanted(h), min: h, rest: true }));
  let i = 0;
  layoutRow(G.right.x, G.right.w, items, { role: "small", h }).rows.forEach((row, r) => row.forEach(p => {
    const b = buttons[i++];
    iconTab(p.x, top + r * (h + btnGap()), p.w, h, { icon: b.icon, text: b.text, full: b.emoji + " " + b.text, color: M().friends, act: b.act, id: b.id }, "small");
  }));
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
