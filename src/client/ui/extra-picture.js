// SPEC-078: the picture of an accessory (the wardrobe's thumbnail beside the 3D preview; the album and the Book follow in step 4): its sprite `extra_<id>` when the art has it, else a paper disc with the first letter of its name — a locked one is a grey disc (its silhouette).
// Client module.
import { DAD_EXTRAS, EXTRAS } from "../../core/wardrobe.js";
import { lang } from "../../i18n.js";
import { LOOK } from "../look.js";
import { ctx } from "../screen.js";
import { drawArtFit } from "./artdraw.js";

/** the art name of an accessory's sprite */
const extraArtName = id => "extra_" + id;
/** draws accessory `idx` of `slot` ("extra" or "dadExtra") centred at (x, y), `size` px wide; `locked`: not owned — its silhouette
 * @param {string} slot @param {number} idx @param {{ x: number, y: number, size: number, locked: boolean }} at */
export function drawExtraPicture(slot, idx, { x, y, size, locked }) {
  const it = (slot === "dadExtra" ? DAD_EXTRAS : EXTRAS)[idx], E = LOOK.EXTRA_LOOK, r = size / 2;
  if (!locked && drawArtFit(extraArtName(it.id), x, y, size)) return;
  ctx.save();
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = locked ? E.shadow : E[slot]; ctx.fill();
  ctx.lineWidth = Math.max(1, size * E.outlineW); ctx.strokeStyle = E.outline; ctx.stroke();
  if (!locked) {
    ctx.fillStyle = E.ink; ctx.font = `900 ${Math.round(size * E.letter)}px system-ui, "Segoe UI", sans-serif`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText(it.name[lang].charAt(0).toUpperCase(), x, y + size * E.letterDrop);
  }
  ctx.restore();
}
