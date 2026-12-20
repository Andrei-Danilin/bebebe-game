// SPEC-077: the secrets on the 2D layer, over the 3D — Dad's Zzz cloud and heart eyes while their jokes last, and the "New secret!" note (the first time a secret fires on this device: its card, the words,
// at the top in the place of the level banner; on a phone where the banner's search finds room, never over the hero or the buttons). Client module.
import { G } from "../../core/active.js";
import { L } from "../../i18n.js";
import { LOOK } from "../look.js";
import { jokeOn, noteSlide, secretArt, secretName } from "../secrets.js";
import { ctx, PHONE, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { modelOf } from "../three/characters.js";
import { artOr, drawArtFit } from "./artdraw.js";
import { bigHeadAt, drawHeart, fillStroke, rr } from "./draw.js";
import { placePhoneBanner } from "./hud.js";
import { hudFont, minPx, px } from "./layout.js";
import { textW } from "./measure.js";
import { M } from "./panel.js";
import { fitText, label, SCALED } from "./text.js";

const S = LOOK.SECRET_LOOK;
let drawn = { cloud: false, eyes: false, note: null };   // what this frame drew (the probe of the tests)
/** what the last frame drew of the secrets: the Zzz cloud, the heart eyes, the note's rect */
export const secretDrawn = () => drawn;

/** every frame in play, after drawMood */
export function drawSecretJokes(t) {
  const m = modelOf(G.big), sleepy = jokeOn("sleepy", "big"), kiss = jokeOn("doublekiss", "big");
  drawn = { cloud: !!sleepy && !!m, eyes: !!kiss && !!m, note: drawn.note };
  if (!m || G.big.inside) return;
  if (sleepy) {
    const C = S.cloud, p = bigHeadAt(m, 1);
    ctx.globalAlpha = Math.min(1, (S.jokes.sleepy.time - sleepy.t) / C.fade);
    artOr("ui_sleep", p.x, p.y - p.c * (C.y + Math.sin(t * C.speed) * C.bob), p.c * C.size, "💤", M().ink);
    ctx.globalAlpha = 1;
  }
  if (kiss) {
    const E = S.eyes, p = bigHeadAt(m, E.y);
    for (const k of [-1, 1]) drawHeart(p.x + k * p.c * E.gap, p.y, p.c * E.size, E.color);
  }
}

// the "?" card of a secret not found: its picture on lined paper — until the picture is in, a paper card with ruled lines drawn by code (ALBUM_LOOK.book…)
export function drawUnknownCard(x, y, size) {
  if (drawArtFit("secret_unknown", x, y, size)) return;
  const B = LOOK.ALBUM_LOOK, x0 = x - size / 2, y0 = y - size / 2;
  ctx.save();
  rr(x0, y0, size, size, size * B.bookCardR); fillStroke(B.bookCard, 2, B.bookEdge);
  ctx.clip();
  ctx.strokeStyle = B.bookLine; ctx.lineWidth = 1;
  for (let ly = y0 + size * B.bookGap; ly < y0 + size; ly += size * B.bookGap) { ctx.beginPath(); ctx.moveTo(x0, ly); ctx.lineTo(x0 + size, ly); ctx.stroke(); }
  ctx.restore();
  label("?", x, y + 1, size * B.bookMark, B.bookEdge);
}
// a secret's card picture (the note, the Book): the card, until it is in the "?" card
export function secretPicture(id, x, y, size) {
  if (!drawArtFit(secretArt(id), x, y, size)) drawUnknownCard(x, y, size);
}
// the plate's size: its picture, the two lines and the room between; the lines at their sizes on this screen (a phone: the smallest text of its role)
function noteSize() {
  const n = ui.secretNote, s1 = PHONE ? minPx("hint") : S.noteSize[0], s2 = PHONE ? minPx("title") : S.noteSize[1], h = px(S.noteH), pad = px(S.notePad);
  ctx.font = hudFont(s1); const w1 = textW(L().secretNew);
  ctx.font = hudFont(s2); const w2 = textW(secretName(n.id)), pic = h - 2 * pad;
  const k = PHONE ? LOOK.TEXT_TEST_SCALE : 1, textMax = Math.min(Math.max(w1, w2) * k, PHONE ? UW * S.notePhoneMax : S.noteMax);
  return { s1, s2, h, pad, pic, textMax, fit: textMax / k, w: 3 * pad + pic + textMax };
}
// where the plate stands: desktop — the level banner's place, top centre; phone — the free spot the banner's search finds (once for this note and screen; none: not shown)
function notePlace(z) {
  if (!PHONE) return { x: UW / 2 - z.w / 2, y: LOOK.BANNER_DESK.y };
  const key = `${UW}x${z.w}`, n = ui.secretNote;
  if (!n.place || n.place.key !== key) n.place = { key, spot: placePhoneBanner([[{ text: secretName(n.id), variant: "full", w: z.w }]], z.h) };
  return n.place.spot;
}
/** every frame in play, after the level banner */
export function drawSecretNote() {
  drawn.note = null;
  const n = ui.secretNote, k = noteSlide();
  if (mode !== "play" || !n || k <= 0) return;
  const z = noteSize(), spot = notePlace(z);
  if (!spot) return;
  const x = spot.x, y = spot.y - (1 - k) * (z.h + spot.y);
  ctx.save(); ctx.globalAlpha = k;
  rr(x, y, z.w, z.h, px(S.noteRadius)); fillStroke(S.noteColor, 4, S.noteEdge);
  secretPicture(n.id, x + z.pad + z.pic / 2, y + z.h / 2, z.pic);
  const tx = x + 2 * z.pad + z.pic;
  fitText(L().secretNew, tx, y + z.h * 0.3, z.s1, z.fit, "left", S.noteInk, 900, z.s1, SCALED);
  fitText(secretName(n.id), tx, y + z.h * 0.68, z.s2, z.fit, "left", S.nameInk, 900, z.s2, SCALED);
  ctx.restore();
  drawn.note = { x, y, w: z.w, h: z.h, id: n.id, text: secretName(n.id), title: L().secretNew };
}
