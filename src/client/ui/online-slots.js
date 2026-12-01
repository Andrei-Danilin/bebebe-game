// SPEC-063 AC 8a / 8b (client): the five kids' slots of the online room (step 2 and the friends' waiting screen). A slot is split into a PICTURE AREA on top and a NAME BAND below it, tall enough for
// two lines at the slot's text size: the kid's hero (the flat figure of `drawKid`, or his own 3D hero once its picture is in), the crown and the bot badge are drawn in the picture area, the name only
// in the band — never over the figure, at every screen size. A two-word name that does not fit on one line goes on two (nameFit: the first word above the rest), and is lowered to the floor only when
// a word does not fit. The heroes are pictures made ONCE per look change (three/previews.js renderHeroPicture, the wardrobe's model and light) and kept per slot in `pics`; they are let go when the
// room is left (freeSlotPics). Geometry (slotGeom) and the name layout (slotName) are pure: the tests measure them for every name. Client module.
import { HAIRS, HATS, JACKETS, PANTS } from "../../core/wardrobe.js";
import { EMOJI_ART } from "../art.js";
import { LOOK } from "../look.js";
import { canvas, ctx, PHONE, UW } from "../screen.js";
import { ui } from "../state.js";
import { freeHeroTarget, heroKey, renderHeroPicture } from "../three/previews.js";
import { drawArtFit, fillT } from "./artdraw.js";
import { fillStroke, rr } from "./draw.js";
import { cpx, minPx } from "./layout.js";
import { nameFit, noteText } from "./text.js";

const O = () => LOOK.ONLINE_UI, S = () => LOOK.ONLINE_UI.slot, M = () => LOOK.MENU_LOOK;
const c = n => (PHONE ? cpx(n) : n);
export const slotNameSize = () => c(PHONE ? O().phoneText : O().text - 2);
export const slotNameMin = () => (PHONE ? minPx("hint") : O().minHintDesk);
const lineH = () => slotNameSize() * S().lineK;

/**
 * The parts of a slot card at (x, y, w, h): the picture area, the name band (two lines tall) and — for the owner's view, where `strip` is kept free beside the picture — the place of the ✕ Remove button.
 * @param {number} x @param {number} y @param {number} w @param {number} h @param {boolean} [owner] the viewer is the room's owner (the strip for Remove is kept in every slot, so the heroes line up)
 */
export function slotGeom(x, y, w, h, owner = false) {
  const p = c(S().pad), g = c(S().gap), nb = 2 * lineH() + g, strip = owner ? c(PHONE ? S().phoneStrip : S().strip) : 0;
  const band = { x: x + p, y: y + h - p - nb, w: w - 2 * p, h: nb };
  const pic = { x: x + p, y: y + p, w: w - 2 * p - strip, h: Math.max(c(S().picMin), band.y - g - (y + p)) };
  return { card: { x, y, w, h }, pic, band, remove: strip ? { x: pic.x + pic.w, y: y + p, w: strip, h: Math.min(strip, pic.h) } : null };
}
/** the name's layout in a slot of this geometry (the rows, the size, whether it fits at the floor) */
export const slotName = (text, geo) => nameFit(text, geo.band.w, slotNameSize(), slotNameMin());

// ---------- the flat figure: the kid's colours as a small picture (before his hero's picture is in; a bot: grey) ----------
const FLAT_H = 1.15, FLAT_TOP = 0.1;   // the figure drawn at scale s is about FLAT_W·s wide and FLAT_H·s tall (its hair and hat reach FLAT_TOP·s above `top`)
/** SPEC-064 AC 1: the box a kid's figure is drawn in — LOOK.HERO_PIC.aspect (the flat figure's own), as big as the picture area allows, centred in it. The flat figure and the 3D picture both cover exactly this box, so one replaces the other with no jump. */
function heroBox(pic) {
  const h = Math.min(pic.h, pic.w / LOOK.HERO_PIC.aspect), w = h * LOOK.HERO_PIC.aspect;
  return { x: pic.x + (pic.w - w) / 2, y: pic.y + (pic.h - h) / 2, w, h };
}
function drawKid(cx, top, s, look) {
  const hair = look && HAIRS[look.hair], jacket = look && JACKETS[look.jacket], pants = look && PANTS[look.pants], hat = look && HATS[look.hat];
  const headR = s * 0.22, hy = top + headR * 1.05, by = hy + headR * 0.95;
  ctx.save();
  ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.strokeStyle = O().kidInk;
  ctx.fillStyle = pants ? pants.color : O().kidSkin;                       // legs
  rr(cx - s * 0.2, by + s * 0.34, s * 0.15, s * 0.26, s * 0.04); ctx.fill(); ctx.stroke();
  rr(cx + s * 0.05, by + s * 0.34, s * 0.15, s * 0.26, s * 0.04); ctx.fill(); ctx.stroke();
  ctx.fillStyle = jacket ? jacket.color : O().kidSkin;                     // body
  rr(cx - s * 0.27, by, s * 0.54, s * 0.4, s * 0.08); ctx.fill(); ctx.stroke();
  ctx.fillStyle = hair ? hair.skin : O().kidSkin;                          // head
  ctx.beginPath(); ctx.arc(cx, hy, headR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (hair && hair.style !== "none") {                                      // hair: a cap over the top of the head (long: down the sides)
    ctx.fillStyle = hair.hair;
    ctx.beginPath(); ctx.arc(cx, hy, headR * 1.02, Math.PI, 0); ctx.closePath(); ctx.fill();
    if (hair.style === "long") { ctx.fillRect(cx - headR * 1.02, hy, headR * 0.28, headR * 1.1); ctx.fillRect(cx + headR * 0.74, hy, headR * 0.28, headR * 1.1); }
    if (hair.style === "bun") { ctx.beginPath(); ctx.arc(cx, hy - headR * 1.15, headR * 0.35, 0, Math.PI * 2); ctx.fill(); }
    if (hair.style === "spiky") { ctx.beginPath(); ctx.moveTo(cx - headR, hy - headR * 0.4); ctx.lineTo(cx - headR * 0.5, hy - headR * 1.5); ctx.lineTo(cx, hy - headR * 0.9); ctx.lineTo(cx + headR * 0.5, hy - headR * 1.5); ctx.lineTo(cx + headR, hy - headR * 0.4); ctx.closePath(); ctx.fill(); }
  }
  if (hat && hat.color) { ctx.fillStyle = hat.color; ctx.beginPath(); ctx.ellipse(cx, hy - headR * 0.85, headR * 1.05, headR * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = O().kidInk;                                              // eyes
  ctx.beginPath(); ctx.arc(cx - headR * 0.38, hy + headR * 0.1, headR * 0.1, 0, Math.PI * 2); ctx.arc(cx + headR * 0.38, hy + headR * 0.1, headR * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
/** the flat figure drawn into `box` (a bot or a kid whose look has not come: grey) */
function flatFigure(box, look) {
  const s = box.h / FLAT_H;
  drawKid(box.x + box.w / 2, box.y + FLAT_TOP * s, s, look);
}

/** a friend's face: head, hair and hat of his look, as a small round picture (the faces beside Start on step 1) */
export function drawFace(cx, cy, r, look) {
  const hair = look && HAIRS[look.hair], hat = look && HATS[look.hat];
  ctx.save();
  ctx.lineWidth = Math.max(1.5, r * 0.12); ctx.strokeStyle = O().kidInk;
  ctx.fillStyle = hair ? hair.skin : O().kidSkin; ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  if (hair && hair.style !== "none") { ctx.fillStyle = hair.hair; ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.closePath(); ctx.fill(); }
  if (hat && hat.color) { ctx.fillStyle = hat.color; ctx.beginPath(); ctx.ellipse(cx, cy - r * 0.55, r * 0.95, r * 0.3, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = O().kidInk; ctx.beginPath(); ctx.arc(cx - r * 0.35, cy + r * 0.1, r * 0.1, 0, Math.PI * 2); ctx.arc(cx + r * 0.35, cy + r * 0.1, r * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// ---------- the heroes' pictures (AC 8b): one per slot, made once per look, kept until the room is left ----------
/** @type {Map<number, { i: number, key: string, w: number, h: number, canvas: HTMLCanvasElement | null, renders: number, at: number }>} */
const pics = new Map();
let budget = 0, totalRenders = 0;
/** the pictures a frame may make: LOOK.HERO_PIC.perFrame (all five slots, so the lobby's first frame already shows the heroes: no flat → 3D swap; a look that comes later costs one picture) */
export const beginSlotFrame = () => { budget = 0; };
// the picture of the hero of `look` for slot i in a picture area (the pixels: its size × the screen's pixel ratio, at most LOOK.HERO_PIC.maxH tall); null while it is not ready
function heroPicture(i, look, box) {
  const k = canvas.width / UW, cap = Math.min(1, LOOK.HERO_PIC.maxH / Math.max(1, box.h * k));
  const w = Math.max(1, Math.round(box.w * k * cap)), h = Math.max(1, Math.round(box.h * k * cap)), key = heroKey(look);
  const e = pics.get(i);
  if (e && e.key === key && e.w === w && e.h === h && (e.canvas || performance.now() - e.at < LOOK.HERO_PIC.retryMs)) return e.canvas;   // (a picture that failed is tried again after retryMs)
  if (budget >= LOOK.HERO_PIC.perFrame) return e ? e.canvas : null;                                                       // over the budget: the old picture stands one more frame
  budget++;
  const cv = renderHeroPicture(look, w, h), renders = (e ? e.renders : 0) + 1;
  if (e && e.canvas) { e.canvas.width = e.canvas.height = 0; }
  pics.set(i, { i, key, w, h, canvas: cv, renders, at: performance.now() });
  totalRenders++;
  return cv;
}
const dropPic = i => { const e = pics.get(i); if (e && e.canvas) { e.canvas.width = e.canvas.height = 0; } pics.delete(i); };
/** the room is left (or the lobby is not on screen any more): the pictures go */
export function freeSlotPics() { [...pics.keys()].forEach(dropPic); freeHeroTarget(); }   // (the render target the pictures were drawn through goes too)
/** what the slots hold now (the tests, __bb.slotPictures, the perf report): the look's key, the size and how many times it was rendered */
export const slotPictures = () => [...pics.values()].map(e => ({ i: e.i, key: e.key, w: e.w, h: e.h, ready: !!e.canvas, renders: e.renders }));
export const slotPictureCount = () => pics.size;
export const heroRenders = () => totalRenders;

// ---------- the card ----------
// SPEC-052 AC 8: a card's tags (owner, bot, reconnecting) are the pictures of EMOJI_ART in a row from (x, y); no picture (not loaded) — the emoji as text, as before
function drawTags(list, x, y, sz) {
  const pic = sz * O().tagPic, gap = sz * O().tagGap;
  list.forEach((e, i) => {
    const cx = x + i * (pic + gap) + pic / 2;
    if (EMOJI_ART[e] && drawArtFit(EMOJI_ART[e], cx, y + pic / 2, pic)) return;
    ctx.font = `${sz}px system-ui, "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = O().ink; ctx.fillText(e, cx - pic / 2, y);
  });
}
/**
 * Draw one slot (`s` = a lobby.slotsView() entry) into the card of `geo` (slotGeom) and record, in hudRects, `online:slotpic:<i>` (the picture area: the figure and the marks are inside it) and `online:slot:<i>`
 * (the name's text box, inside the band). @param {any} s @param {ReturnType<typeof slotGeom>} geo
 */
export function drawSlot(s, geo) {
  const { card, pic, band } = geo, you = s.you, human = s.kind === "human";
  rr(card.x, card.y, card.w, card.h, c(O().cardR)); fillStroke(s.kind === "bot" ? O().cardBot : s.owner ? O().cardOwner : O().card, c(O().cardLine), you ? O().cardYou : M().ink);
  // the figure, in ONE box (heroBox): the kid's own hero once his picture is in, else the flat one in his colours (a bot, or a look that has not come: grey)
  const box = heroBox(pic), img = human && s.look ? heroPicture(s.i, s.look, box) : null;
  if (!human) dropPic(s.i);
  if (img) ctx.drawImage(img, box.x, box.y, box.w, box.h);
  else flatFigure(box, human ? s.look : null);
  // the tags — 👑 owner, 🤖 bot, 📶 reconnecting — on the picture, as big as the area allows
  const tags = (s.owner ? "👑" : "") + (human ? "" : "🤖") + (s.away ? "📶" : "");
  if (tags) drawTags([...tags.matchAll(/./gu)].map(m => m[0]), pic.x + c(2), pic.y + c(1), Math.max(c(S().markMin), Math.min(c(PHONE ? 15 : 18), Math.min(pic.w, pic.h) * S().markPic)));
  ui.hudRects.push({ id: "online:slotpic:" + s.i, x: pic.x, y: pic.y, w: pic.w, h: pic.h, text: "", hero: !!img, fig: box });
  // the name, in this client's language, in the band only: centred on one or two lines
  const b = slotName(s.name, geo), lh = lineH(), top = band.y + (band.h - c(S().gap) - b.rows.length * lh) / 2 + c(S().gap) / 2;
  if (!b.fit && ui.textOverflows.length < 50) ui.textOverflows.push({ text: s.name, w: Math.round(b.w), maxW: Math.round(band.w) });
  ctx.font = `800 ${b.sz}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillStyle = you ? O().cardYou : O().ink;
  b.rows.forEach((r, i) => fillT(r, band.x + band.w / 2, top + lh * (i + 0.5)));
  if (PHONE) noteText("drawn", b.sz);
  const wBox = Math.min(band.w, b.w / LOOK.TEXT_TEST_SCALE);
  ui.hudRects.push({ id: "online:slot:" + s.i, x: band.x + (band.w - wBox) / 2, y: top, w: wBox, h: b.rows.length * lh, text: s.name, size: b.sz, rows: b.rows.slice(), you, owner: s.owner, bot: s.kind === "bot", away: s.away, tags });
}
