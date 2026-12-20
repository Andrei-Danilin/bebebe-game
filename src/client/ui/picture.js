// SPEC-112: the pictures of the 2D layer (names, HUD plates and texts): painted once into a canvas of their own at the layer's density (one canvas pixel = one device pixel, never resampled) and copied at a whole device pixel.
// All are dropped when the screen is refitted (VIEW) or a sprite arrives (an emoji of a text may now be a picture: a text with one is not made a picture at all) and on leaving a level (dropPictures); when the store holds
// LOOK.PICTURES_MAX the oldest goes (a timer makes one a second). Tests that hook fillText / strokeText call dropPictures (`__bb.dropTextPictures`) first: every draw is then the first. Client module.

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
  if (fitCount !== picturesFit || artVersion !== picturesArt) { pictures.clear(); picturesFit = fitCount; picturesArt = artVersion; }
  let p = pictures.get(key);
  if (p === undefined) {
    if (pictures.size >= LOOK.PICTURES_MAX) pictures.delete(pictures.keys().next().value);   // (a Map keeps the order of insertion)
    const s = spec(); pictures.set(key, p = s && paintPicture(s));
  }
  return p;
}
/** a picture copied with its top left corner at (x, y), at a whole device pixel */
export function blitPicture(p, x, y) {
  ctx.drawImage(p.cv, Math.round(x * VIEW) / VIEW, Math.round(y * VIEW) / VIEW, p.w, p.h);
}
