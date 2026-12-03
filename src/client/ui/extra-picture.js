// SPEC-078: the picture of an accessory (the wardrobe's thumbnail beside the 3D preview, the album's and the Book's reward strips): its sprite `extra_<id>` (a lazy picture) — locked, the sprite's silhouette; until the sprite is in, a paper disc
// with the first letter of its name (a grey disc when locked). Client module.
import { DAD_EXTRAS, EXTRAS } from "../../core/wardrobe.js";
import { lang } from "../../i18n.js";
import { art } from "../art.js";
import { LOOK } from "../look.js";
import { extraArtName } from "../rewards.js";
import { ctx } from "../screen.js";
import { drawArtFit, fitImage } from "./artdraw.js";

// the silhouettes, made once per sprite (a lazy sprite that was let go and came back is a new image: the silhouette is made of it again)
const shadows = new Map();
function silhouette(name, img) {
  const old = shadows.get(name);
  if (old && old.img === img) return old.canvas;
  const canvas = document.createElement("canvas"), x = canvas.getContext("2d");
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  x.drawImage(img, 0, 0);
  x.globalCompositeOperation = "source-in"; x.fillStyle = LOOK.EXTRA_LOOK.shadow; x.fillRect(0, 0, canvas.width, canvas.height);
  shadows.set(name, { img, canvas });
  return canvas;
}
/** draws accessory `idx` of `slot` ("extra" or "dadExtra") centred at (x, y), fitted into `size` px; `locked`: not owned — its silhouette
 * @param {string} slot @param {number} idx @param {{ x: number, y: number, size: number, locked: boolean }} at */
export function drawExtraPicture(slot, idx, { x, y, size, locked }) {
  const it = (slot === "dadExtra" ? DAD_EXTRAS : EXTRAS)[idx], E = LOOK.EXTRA_LOOK, name = extraArtName(it.id), img = art(name), r = size / 2;
  if (img) { if (locked) fitImage(ctx, silhouette(name, img), x, y, size); else drawArtFit(name, x, y, size); return; }
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = locked ? E.shadow : E[slot]; ctx.fill();
  ctx.lineWidth = Math.max(1, size * E.outlineW); ctx.strokeStyle = E.outline; ctx.stroke();
  if (!locked) {
    ctx.fillStyle = E.ink; ctx.font = `900 ${Math.round(size * E.letter)}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(it.name[lang].charAt(0).toUpperCase(), x, y + size * E.letterDrop);
  }
  ctx.restore();
}
