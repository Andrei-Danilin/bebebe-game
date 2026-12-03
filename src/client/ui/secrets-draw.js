// SPEC-077: the secrets on the 2D layer, over the 3D — Dad's Zzz cloud and heart eyes while their jokes last, and the "New secret!" note (the first time a secret fires on this device: its card, the words,
// at the top in the place of the level banner; on a phone where the banner's search finds room, never over the hero or the buttons). Client module.
import { CELL } from "../../core/config.js";
import { G } from "../../core/active.js";
import { L } from "../../i18n.js";
import { LOOK } from "../look.js";
import { jokeOn, noteSlide, secretArt, secretName } from "../secrets.js";
import { ctx, PHONE, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { toScreenTo } from "../three/camera.js";
import { bossScale, modelOf } from "../three/characters.js";
import { BIG_SCALE } from "../three/setup.js";
import { drawArtFit } from "./artdraw.js";
import { circle, drawHeart, fillStroke, rr } from "./draw.js";
import { placePhoneBanner } from "./hud.js";
import { hudFont, minPx, px } from "./layout.js";
import { textW } from "./measure.js";
import { fitText, label } from "./text.js";

const S = LOOK.SECRET_LOOK, A = { x: 0, y: 0 }, B = { x: 0, y: 0 };
let drawn = { cloud: false, eyes: false, note: null };   // what this frame drew (the probe of the tests)
/** what the last frame drew of the secrets: the Zzz cloud, the heart eyes, the note's rect */
export const secretDrawn = () => drawn;

// Dad's head on the screen (his feet at (x, y) game px, the point `at` of his height, 0 … 1 of the top of his head) and the width of a cell there
function bigHead(at, m) {
  const h = m.topH * BIG_SCALE * bossScale(G.big) * CELL * at;
  toScreenTo(A, G.big.x, G.big.y, h); toScreenTo(B, G.big.x + CELL, G.big.y, h);
  return { x: A.x, y: A.y, c: Math.hypot(B.x - A.x, B.y - A.y) };
}
/** every frame in play, after drawMood */
export function drawSecretJokes(t) {
  const m = modelOf(G.big), sleepy = jokeOn("sleepy", "big"), kiss = jokeOn("doublekiss", "big");
  drawn = { cloud: !!sleepy && !!m, eyes: !!kiss && !!m, note: drawn.note };
  if (!m || G.big.inside) return;
  if (sleepy) {
    const C = S.cloud, p = bigHead(1, m);
    ctx.globalAlpha = Math.min(1, (S.jokes.sleepy.time - sleepy.t) / 0.4);
    if (!drawArtFit("ui_sleep", p.x, p.y - p.c * (C.y + Math.sin(t * C.speed) * C.bob), p.c * C.size)) label("Zzz", p.x, p.y - p.c * C.y, p.c * C.size * 0.5, "#e0e7ff");
    ctx.globalAlpha = 1;
  }
  if (kiss) {
    const E = S.eyes, p = bigHead(E.y, m);
    for (const k of [-1, 1]) drawHeart(p.x + k * p.c * E.gap, p.y, p.c * E.size, "#ff3b5c");
  }
}

// a secret's card picture (the note, the Book): the card, until it is in the grey card with its "?", else a gold disc with a star
export function secretPicture(id, x, y, size) {
  if (drawArtFit(secretArt(id), x, y, size) || drawArtFit("secret_unknown", x, y, size)) return;
  circle(x, y, size / 2); fillStroke("#facc15", 3);
  label("★", x, y + 1, size * 0.6, "#fff");
}
// the plate's size: its picture, the two lines and the room between; the lines at their sizes on this screen (a phone: the smallest text of its role)
function noteSize() {
  const n = ui.secretNote, s1 = PHONE ? minPx("hint") : 18, s2 = PHONE ? minPx("title") : 28, h = px(S.noteH), pad = px(S.notePad);
  ctx.font = hudFont(s1); const w1 = textW(L().secretNew);
  ctx.font = hudFont(s2); const w2 = textW(secretName(n.id)), pic = h - 2 * pad;
  const k = PHONE ? LOOK.TEXT_TEST_SCALE : 1, textMax = Math.min(Math.max(w1, w2) * k, PHONE ? UW * 0.55 : 520);
  return { s1, s2, h, pad, pic, textMax, fit: textMax / k, w: 3 * pad + pic + textMax };
}
// where the plate stands: desktop — the level banner's place, top centre; phone — the free spot the banner's search finds (once for this note and screen; none: not shown)
function notePlace(z) {
  if (!PHONE) return { x: UW / 2 - z.w / 2, y: 96 };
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
  fitText(L().secretNew, tx, y + z.h * 0.3, z.s1, z.fit, "left", S.noteInk, 900, z.s1, true);
  fitText(secretName(n.id), tx, y + z.h * 0.68, z.s2, z.fit, "left", S.nameInk, 900, z.s2, true);
  ctx.restore();
  drawn.note = { x, y, w: z.w, h: z.h, id: n.id, text: secretName(n.id), title: L().secretNew };
}
