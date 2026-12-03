// SPEC-076: every drawing of a sticker. `drawSticker` paints it on any 2D context (the 3D texture and the flight to the corner use it), the rest draw on the screen's own: the picture counted as art
// (`drawStickerPicture`), the silhouette of a missing one (`drawStickerShadow`) and the sticker slot of a level (`drawFindSlot`: the level card, the map's corner, the lobby's chip, the album's big view).
// Until a picture is in, a sticker is a white paper edge round a coloured circle with the first letter of its name. Client module.
import { findById } from "../../core/config.js";
import { art } from "../art.js";
import { findName, stickerName } from "../finds.js";
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { drawArtFit, drawSilhouette, fitImage, letterDisc } from "./artdraw.js";

/** draws the sticker `id` into the 2D context c, centred at (x, y), `size` px wide: its picture, or the paper disc with the letter */
export function drawSticker(c, id, x, y, size) {
  const img = art(stickerName(id));
  if (img) { fitImage(c, img, x, y, size); return; }
  letterDisc(c, { x, y, size }, LOOK.FINDS_LOOK.colors[findById(id).world], findName(id).charAt(0).toUpperCase());
}
/** a sticker's picture on the screen (counted as art), or — until it is in — the paper disc → the size it was drawn at { w, h } */
export function drawStickerPicture(id, x, y, size) {
  const drawn = drawArtFit(stickerName(id), x, y, size);
  if (drawn) return drawn;
  drawSticker(ctx, id, x, y, size);
  return { w: size, h: size };
}
/** the silhouette of a missing sticker (while the picture is not in: a plain grey disc) */
export const drawStickerShadow = (id, x, y, size) => drawSilhouette(stickerName(id), x, y, size);
/** the sticker slot of a level (AC 8, 7e: the level card and the lobby's chip): the sticker in colour once found, its silhouette while it hides — `size` px wide, centred at (x, y) */
export const drawFindSlot = (id, found, x, y, size) => (found ? drawStickerPicture : drawStickerShadow)(id, x, y, size);
