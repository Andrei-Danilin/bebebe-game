// SPEC-110: the players' rests as three little houses under the team's chips (the kids' rule: a house with Zzz is a rest used, a grey house is a rest still left; the 3rd rest of a player loses the level, a bot's rest is not counted: SPEC-116).
// Pictures `ui_house_rest` / `ui_house_free` (sheet 56), a code-drawn house without them. Drawn by the computer HUD and the phone HUD. Client module.

import { CFG } from "../../core/config.js";
import { G } from "../../core/active.js";
import { LOOK } from "../look.js";
import { ctx, PHONE } from "../screen.js";
import { ui } from "../state.js";
import { drawArtFit } from "./artdraw.js";
import { fillStroke, platePicture } from "./draw.js";
import { cpx, housesRect, showRests } from "./layout.js";
import { label } from "./text.js";

// a house drawn by code (no picture yet): a body and a roof; `used` is warm with a "z", a free one is grey
function codeHouse(cx, cy, side, used) {
  const w = side * 0.7, h = side * 0.45, top = cy - side * 0.05;
  ctx.beginPath(); ctx.moveTo(cx - w / 2 - side * 0.05, top); ctx.lineTo(cx, cy - side * 0.4); ctx.lineTo(cx + w / 2 + side * 0.05, top); ctx.closePath();
  fillStroke(used ? "#f59e0b" : "#94a3b8", 2);
  ctx.beginPath(); ctx.rect(cx - w / 2, top, w, h); fillStroke(used ? "#fde68a" : "#e2e8f0", 2);
  if (used) label("z", cx, cy + side * 0.15, side * 0.4, "#7c2d12");
}
export function drawHouses() {
  if (!showRests()) return;
  const r = housesRect(), n = CFG.REST_LIMIT, used = Math.min(n, G.stats.playerRests ?? 0), pad = PHONE ? cpx(LOOK.HOUSES.pad) : LOOK.HOUSES.pad, side = Math.min(r.cell, r.h) * 0.92;
  platePicture({ x: r.x, y: r.y, w: r.w, h: r.h, r: r.h / 2.2, fill: "rgba(255,255,255,.8)" });
  for (let i = 0; i < n; i++) {
    const cx = r.x + pad + i * r.cell + r.cell / 2, cy = r.y + r.h / 2, isUsed = i < used;
    if (!drawArtFit(isUsed ? "ui_house_rest" : "ui_house_free", cx, cy, side)) codeHouse(cx, cy, side, isUsed);
  }
  ui.hudRects.push({ id: "houses", x: r.x, y: r.y, w: r.w, h: r.h, used, left: n - used });
}
