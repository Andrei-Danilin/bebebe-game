// SPEC-042 AC 11–13: the "New here!" card of a world — the world's tip picture (a panel of art/40 or 41), "New in the …!", two lines (the world's trick and
// its item, SPEC-043), OK. Opened the first time a world's level 1 card shows (menus.js openLevelCard, `progress.seen.trick_<world>`) and from the level card's
// ? button (openTip). It stands in the level card's place while it is open (ui.tip = the world). Without the tip art it shows the world's map preview
// (SPEC-041) with the trick's icon. Client module.
import { CFG, H, W } from "../../core/config.js";
import { L } from "../../i18n.js";
import { itemEmoji, SNAKE_TIP_ART, TIP_ART, tipPics, TRICK_EMOJI } from "../art.js";   // (the pictures it draws come from tipPics: the one definition screen-art.js lists too)
import { closeTip, okTip, SNAKE_TIP } from "../menus.js";
import { LOOK } from "../look.js";
import { ctx, OUT, PHONE, UH } from "../screen.js";
import { ui } from "../state.js";
import { fitButton } from "./btnlayout.js";
import { dialogCard, dialogGeom } from "./menu.js";
import { artOr, drawArtCover } from "./artdraw.js";
import { fillStroke, rr } from "./draw.js";
import { drawLevelPreview } from "./level-preview.js";
import { cpx } from "./layout.js";
import { label, noteRows, noteText, rowsAt } from "./text.js";

// the paper frame round a picture and the picture cover-fitted into it by `draw` () → whether it was drawn (SPEC-111: the snake's card draws its comic the same way)
function framedArt(x, y, w, h, draw) {
  const TL = LOOK.TIP_LOOK, P = LOOK.LEVEL_PREVIEW_LOOK, r = Math.min(w, h) * TL.corner;
  rr(x - TL.frame, y - TL.frame, w + 2 * TL.frame, h + 2 * TL.frame, r + TL.frame / 2); fillStroke(P.paper, P.line);
  ctx.save(); rr(x, y, w, h, r); ctx.clip();
  const shown = draw();
  ctx.restore();
  return shown;
}
// the picture: the world's panel of the tip sheet (cover-fitted into the frame) or, without the art, the level preview with the trick's icon
function drawTipPicture(world, x, y, w, h) {
  const TL = LOOK.TIP_LOOK, sheet = tipPics(world).sheet, i = TIP_ART[world][1];
  const shown = framedArt(x, y, w, h, () => drawArtCover(sheet, x, y, w, h, ...TL.panels[sheet][i]));
  if (shown) return { x, y, w, h, fallback: false };
  const ph = w * H / W, pr = drawLevelPreview(world, 1, x, y + (h - ph) / 2, w, {});
  const ic = Math.min(w, h) * TL.iconFrac, trick = CFG.WORLD_TRICK[world];
  artOr(tipPics(world).trick, x + w - ic * 0.62, y + ic * 0.62, ic, TRICK_EMOJI[trick], OUT, 0.7);
  return { x: pr.x, y: pr.y, w: pr.w, h: pr.h, fallback: true };
}
export function drawTipCard() {
  const M = LOOK.MENU_LOOK, TL = LOOK.TIP_LOOK, d = dialogGeom(), { k, B, g, BH, pad, cw, minHint } = d, world = ui.tip, trick = CFG.WORLD_TRICK[world], title = L().newIn(world);
  // the picture takes its share of the width but never more height than the screen leaves; the two lines share the rest of the column
  const bodyMax = UH - 8 * k - 2 * pad - B - 2 * g - BH, pw = Math.min(cw * (PHONE ? TL.phoneFrac : TL.deskFrac), (bodyMax - 2 * TL.frame) / TL.ratio), ph = pw * TL.ratio;
  const tw = cw - 3 * pad - pw, ic = Math.min(B * TL.iconBox, tw * 0.2), textW = tw - ic - g, each = (bodyMax - g) / 2;
  const size = PHONE ? cpx(15) : 18;
  const lines = [[L().tipTrick[world], "tip:trick", tipPics(world).trick, TRICK_EMOJI[trick]], [L().tipItem[world], "tip:item", tipPics(world).item, itemEmoji(world)]];
  const blocks = lines.map(([text]) => noteRows(text, size, minHint, textW, TL.lines, { maxH: each }));
  const heights = blocks.map(b => b.rows.length * b.sz * 1.2), used = heights[0] + heights[1] + g;
  const bodyH = Math.min(bodyMax, Math.max(ph + 2 * TL.frame, used));
  const ch = pad + B + g + bodyH + g + BH + pad, { x, y, body } = dialogCard(d, ch, title, ["tip:close", "tip:title"], closeTip);
  const pic = drawTipPicture(world, x + pad, body + (bodyH - ph) / 2, pw, ph);
  ui.hudRects.push({ id: "tip:picture", x: pic.x - TL.frame, y: pic.y - TL.frame, w: pic.w + 2 * TL.frame, h: pic.h + 2 * TL.frame });
  const tx = x + 2 * pad + pw;
  let yy = body + (bodyH - used) / 2;
  blocks.forEach((b, i) => {
    const [text, id, icon, emoji] = lines[i], mid = yy + heights[i] / 2;
    artOr(icon, tx + ic / 2, mid, ic, emoji, OUT, 0.7);
    ui.hudRects.push({ id: id + ":icon", x: tx, y: mid - ic / 2, w: ic, h: ic });
    rowsAt(id, b, tx + ic + g + textW / 2, yy, M.lockedInk, 800, text);
    if (PHONE) noteText("hint", b.sz);
    yy += heights[i] + g;
  });
  fitButton(x + pad, y + ch - pad - BH, cw - 2 * pad, BH, L().ok, M.play, okTip, "main").id = "tip:ok";
  ui.tipInfo = { world, fallback: pic.fallback, title, rect: { x, y, w: cw, h: ch }, picture: { x: pic.x, y: pic.y, w: pic.w, h: pic.h } };
}

// SPEC-111: the banana snake's card (ui.tip = "snake"): the comic of assets/snake_tip.webp (without it a big 🐍) over one line of text, OK. The picture takes the width the screen leaves it after the text
export function drawSnakeTip() {
  const M = LOOK.MENU_LOOK, TL = LOOK.TIP_LOOK, d = dialogGeom(), { k, B, g, BH, pad, cw, minHint } = d, title = L().snakeTitle;
  const bodyMax = UH - 8 * k - 2 * pad - B - 2 * g - BH, size = PHONE ? cpx(15) : 18, textW = cw - 2 * pad;
  const text = noteRows(L().snakeTip, size, minHint, textW, TL.lines, { maxH: bodyMax * TL.snakeTextFrac }), th = text.rows.length * text.sz * 1.2;
  const ph = Math.min(bodyMax - th - g - 2 * TL.frame, (textW - 2 * TL.frame) * TL.snakeRatio), pw = ph / TL.snakeRatio;
  const bodyH = ph + 2 * TL.frame + g + th, ch = pad + B + g + bodyH + g + BH + pad, { x, y, body } = dialogCard(d, ch, title, ["tip:close", "tip:title"], closeTip);
  const px = x + cw / 2 - pw / 2, py = body + TL.frame, shown = framedArt(px, py, pw, ph, () => drawArtCover(SNAKE_TIP_ART[0], px, py, pw, ph));
  if (!shown) label("🐍", px + pw / 2, py + ph / 2, ph * 0.6, "#fff");
  ui.hudRects.push({ id: "tip:picture", x: px - TL.frame, y: py - TL.frame, w: pw + 2 * TL.frame, h: ph + 2 * TL.frame });
  rowsAt("tip:snake", text, x + cw / 2, py + ph + TL.frame + g, M.lockedInk, 800, L().snakeTip);
  if (PHONE) noteText("hint", text.sz);
  fitButton(x + pad, y + ch - pad - BH, cw - 2 * pad, BH, L().ok, M.play, okTip, "main").id = "tip:ok";
  ui.tipInfo = { world: SNAKE_TIP, fallback: !shown, title, rect: { x, y, w: cw, h: ch }, picture: { x: px, y: py, w: pw, h: ph } };
}
