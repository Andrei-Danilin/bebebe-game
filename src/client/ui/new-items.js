// SPEC-120: the "New in the wardrobe!" card — opens over the Wardrobe tab the first time it is opened after a reward accessory was earned (ui.newItems, rewards.js openedWardrobe): for each of the newest items
// (LOOK.NEW_ITEMS_LOOK.max) its picture, its name and whose it is (the kids' or Dad's), "+K more" for the rest, and two buttons: "Try it on" (the newest is put on) and OK. Built like the "New here!" card
// (ui/tip.js): dialogCard over the dimmed screen, which is not pressable under it (screens.js overCard). Client module.
import { L, lang } from "../../i18n.js";
import { EXTRA_SLOTS } from "../../core/wardrobe.js";
import { closeNewItems, tryNewItems } from "../rewards.js";
import { LOOK } from "../look.js";
import { PHONE, UH } from "../screen.js";
import { ui } from "../state.js";
import { rowButtons } from "./btnlayout.js";
import { fillStroke, rr } from "./draw.js";
import { drawExtraPicture } from "./extra-picture.js";
import { cpx } from "./layout.js";
import { dialogCard, dialogGeom } from "./menu.js";
import { fitLine, lineAt } from "./text.js";

// one row in the box { x, y, w, h }: the plate, the item's picture and its two lines (name, owner) from x on the line of its middle
function drawRow(i, it, { x, y, w, h }, textSize) {
  const M = LOOK.MENU_LOOK, P = M.wardrobe.plate, NL = LOOK.NEW_ITEMS_LOOK, pic = h * NL.pic, g = (h - pic) / 2, tx = x + h + g, tw = x + w - g - tx;
  rr(x, y, w, h, P.radius); fillStroke(P.fill, P.line);
  drawExtraPicture(it.slot, it.idx, { x: x + h / 2, y: y + h / 2, size: pic, locked: false });
  ui.hudRects.push({ id: `new-items:pic:${i}`, x: x + (h - pic) / 2, y: y + g, w: pic, h: pic });
  const name = fitLine(EXTRA_SLOTS[it.slot][it.idx].name[lang], Math.min(textSize.name, h * 0.4), textSize.minName, tw);
  const owner = fitLine(L().rewardFor[it.slot === "dadExtra" ? "dad" : "kid"], Math.min(textSize.owner, h * 0.3), textSize.minOwner, tw), top = y + (h - (name.sz + owner.sz) * 1.2) / 2;
  lineAt(`new-items:name:${i}`, name, tx, top + name.sz * 0.6, M.ink, { align: "left", plain: true });
  lineAt(`new-items:owner:${i}`, owner, tx, top + name.sz * 1.2 + owner.sz * 0.6, M.lockedInk, { align: "left", plain: true, cat: "hint" });
}
export function drawNewItemsCard() {
  const M = LOOK.MENU_LOOK, NL = LOOK.NEW_ITEMS_LOOK, d = dialogGeom(), { k, B, g, BH, pad, cw, minMain, minHint } = d, shown = ui.newItems.slice(0, NL.max), more = ui.newItems.length - shown.length;
  const textSize = { name: PHONE ? cpx(NL.phoneName) : NL.name, owner: PHONE ? cpx(NL.phoneOwner) : NL.owner, minName: minMain, minOwner: minHint };
  const moreLine = more ? fitLine(L().rewardMore(more), textSize.owner, minHint, cw - 2 * pad) : null, moreH = moreLine ? moreLine.sz * 1.2 + g : 0;
  // the rows share the height the screen leaves, none higher than NL.row of the title row
  const bodyMax = UH - 8 * k - 2 * pad - B - 2 * g - BH - moreH, rowH = Math.min(B * NL.row, (bodyMax - (shown.length - 1) * g) / shown.length), bodyH = shown.length * rowH + (shown.length - 1) * g + moreH;
  const ch = pad + B + g + bodyH + g + BH + pad, { x, y, body } = dialogCard(d, ch, L().rewardNew, ["new-items:close", "new-items:title"], closeNewItems);
  shown.forEach((it, i) => drawRow(i, it, { x: x + pad, y: body + i * (rowH + g), w: cw - 2 * pad, h: rowH }, textSize));
  if (moreLine) lineAt("new-items:more", moreLine, x + cw / 2, body + bodyH - moreLine.sz * 0.6, M.lockedInk, { plain: true, cat: "hint" });
  rowButtons({ x: x + pad, y: y + ch - pad - BH, w: cw - 2 * pad }, [{ text: L().rewardTry, color: M.friends, act: tryNewItems, id: "new-items:try", rest: true }, { text: L().ok, color: M.ok, act: closeNewItems, id: "new-items:ok", rest: true }], { role: "main", h: BH, oneRow: true });
}
