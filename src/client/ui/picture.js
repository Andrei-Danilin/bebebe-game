// SPEC-112 (from ui/text.js, SPEC-102): a piece of the 2D layer that is the same on every frame — a name over a head, the HUD's plates and texts — is a picture: painted once into a canvas of its own at the layer's density
// (one canvas pixel = one device pixel, so it is never resampled) and copied at a whole device pixel. One store for all of them. It is emptied when the screen is refitted (VIEW) or a sprite arrives (an emoji of a text
// may now be a picture: a text with one is not made a picture at all), on leaving a level (dropPictures) and when it holds LOOK.PICTURES_MAX. Only stable things go through here: a changing value would make a picture per value.
// Tests that hook fillText / strokeText call dropPictures (`__bb.dropTextPictures`) first: every draw is then the first. Client module.

import { artVersion } from "../art.js";
import { LOOK } from "../look.js";
import { ctx, fitCount, VIEW } from "../screen.js";

/** @typedef {{ w: number, h: number, paint: (c: CanvasRenderingContext2D, w: number, h: number) => void }} PictureSpec  the UI-px size and the painter (UI px, origin at the top left corner) */
/** @typedef {{ cv: HTMLCanvasElement, w: number, h: number }} Picture */
const pictures = new Map();   // key → Picture, or null: this thing is not a picture (drawn directly by its caller)
let picturesFit = -1, picturesArt = -1;
export let picturesMade = 0;   // for the tests: how many pictures were painted
export const dropPictures = () => pictures.clear();
function paintPicture(spec) {
  const cv = document.createElement("canvas");
  cv.width = Math.ceil(spec.w * VIEW); cv.height = Math.ceil(spec.h * VIEW);
  const w = cv.width / VIEW, h = cv.height / VIEW, c = cv.getContext("2d");   // (the picture is painted at its own size: a canvas pixel is a device pixel)
  c.scale(VIEW, VIEW);
  spec.paint(c, w, h);
  picturesMade++;
  return { cv, w, h };
}
/** the picture made under `key` — `spec()` runs only the first time (→ a PictureSpec, or null: not a picture) → a Picture or null */
export function pictureOf(key, spec) {
  if (fitCount !== picturesFit || artVersion !== picturesArt || pictures.size >= LOOK.PICTURES_MAX) { pictures.clear(); picturesFit = fitCount; picturesArt = artVersion; }
  let p = pictures.get(key);
  if (p === undefined) { const s = spec(); pictures.set(key, p = s && paintPicture(s)); }
  return p;
}
/** a picture copied with its top left corner at (x, y), at a whole device pixel */
export function blitPicture(p, x, y) {
  ctx.drawImage(p.cv, Math.round(x * VIEW) / VIEW, Math.round(y * VIEW) / VIEW, p.w, p.h);
}
