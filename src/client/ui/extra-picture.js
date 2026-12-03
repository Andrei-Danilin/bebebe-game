// SPEC-078: the picture of an accessory (the wardrobe's thumbnail beside the 3D preview, the album's and the Book's reward strips): its sprite `extra_<id>` (a lazy picture) — locked, the sprite's silhouette; until the sprite is in, a paper
// disc with the first letter of its name (a grey disc when locked). Client module.
import { DAD_EXTRAS, EXTRAS } from "../../core/wardrobe.js";
import { lang } from "../../i18n.js";
import { LOOK } from "../look.js";
import { extraArtName } from "../rewards.js";
import { ctx } from "../screen.js";
import { drawArtFit, drawSilhouette, letterDisc } from "./artdraw.js";

/** draws accessory `idx` of `slot` ("extra" or "dadExtra") centred at (x, y), fitted into `size` px; `locked`: not owned — its silhouette
 * @param {string} slot @param {number} idx @param {{ x: number, y: number, size: number, locked: boolean }} at */
export function drawExtraPicture(slot, idx, { x, y, size, locked }) {
  const it = (slot === "dadExtra" ? DAD_EXTRAS : EXTRAS)[idx], name = extraArtName(it.id);
  if (locked) drawSilhouette(name, x, y, size);
  else if (!drawArtFit(name, x, y, size)) letterDisc(ctx, x, y, size, LOOK.EXTRA_LOOK[slot], it.name[lang].charAt(0).toUpperCase());
}
