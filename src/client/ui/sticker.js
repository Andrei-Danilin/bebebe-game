// SPEC-076: every drawing of a sticker. `drawSticker` paints it on any 2D context (the 3D texture and the flight to the corner use it), the rest draw on the screen's own: the picture counted as art
// (`drawStickerPicture`), the silhouette of a missing one (`drawStickerShadow`) and the sticker slot of a level (`drawFindSlot`: the level card, the map's corner, the lobby's chip, the album's big view).
// Until a picture is in, a sticker is a white paper edge round a coloured circle with the first letter of its name. Client module.
import { findById } from "../../core/config.js";
import { art } from "../art.js";
import { findName, stickerName } from "../finds.js";
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { drawArtFit, fitImage } from "./artdraw.js";
import { ui } from "../state.js";

/** draws the sticker `id` into the 2D context c, centred at (x, y), `size` px wide: its picture, or the paper disc with the letter */
export function drawSticker(c, id, x, y, size) {
  const img = art(stickerName(id));
  if (img) { fitImage(c, img, x, y, size); return; }
  const F = LOOK.FINDS_LOOK, r = size / 2;
  c.save();
  c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fillStyle = F.paper; c.fill(); c.lineWidth = Math.max(1, size * F.outlineW); c.strokeStyle = F.outline; c.stroke();
  c.beginPath(); c.arc(x, y, r * (1 - F.edge * 2), 0, Math.PI * 2); c.fillStyle = F.colors[findById(id).world]; c.fill();
  c.fillStyle = F.ink; c.font = `900 ${Math.round(size * F.letter)}px system-ui, "Segoe UI", sans-serif`; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(findName(id).charAt(0).toUpperCase(), x, y + size * F.letterDrop);
  c.restore();
}
/** a sticker's picture on the screen (counted as art), or — until it is in — the paper disc → the size it was drawn at { w, h } */
export function drawStickerPicture(id, x, y, size) {
  const drawn = drawArtFit(stickerName(id), x, y, size);
  if (drawn) return drawn;
  drawSticker(ctx, id, x, y, size);
  return { w: size, h: size };
}
// the missing stickers' silhouettes, made once per sticker (in ui.album.shadows: openAlbum lets them go): the picture's shape in LOOK.ALBUM_LOOK.silhouette
function silhouette(id) {
  const img = art(stickerName(id));
  if (!img) return null;
  const shadows = ui.album.shadows;
  if (!shadows.has(id)) {
    const cv = document.createElement("canvas"), x = cv.getContext("2d");
    cv.width = img.naturalWidth; cv.height = img.naturalHeight;
    x.drawImage(img, 0, 0);
    x.globalCompositeOperation = "source-in"; x.fillStyle = LOOK.ALBUM_LOOK.silhouette; x.fillRect(0, 0, cv.width, cv.height);
    shadows.set(id, cv);
  }
  return shadows.get(id);
}
/** the silhouette of a missing sticker (while the picture is not in: a plain grey disc) */
export function drawStickerShadow(id, x, y, size) {
  const sh = silhouette(id);
  if (sh) { fitImage(ctx, sh, x, y, size); return; }
  ctx.beginPath(); ctx.arc(x, y, size / 2, 0, Math.PI * 2); ctx.fillStyle = LOOK.ALBUM_LOOK.silhouette; ctx.fill();
}
/** the sticker slot of a level (AC 8, 7e: the level card and the lobby's chip): the sticker in colour once found, its silhouette while it hides — `size` px wide, centred at (x, y) */
export const drawFindSlot = (id, found, x, y, size) => (found ? drawStickerPicture : drawStickerShadow)(id, x, y, size);
