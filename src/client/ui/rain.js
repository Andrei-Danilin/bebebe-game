// SPEC-051: the coin rain's HUD — the "Coin rain!" banner for the first second, then the big countdown 5…1 in the top middle, and the plate with the player's rain count
// beside the timer. All of it reads the core's clock (G.rain.t), so a pause freezes it. Client module.
import { CFG } from "../../core/config.js";
import { clamp } from "../../core/util.js";
import { G } from "../../core/active.js";
import { L } from "../../i18n.js";
import { myHeroes } from "../flow.js";
import { LOOK } from "../look.js";
import { ctx, PHONE, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { fillStroke, rr } from "./draw.js";
import { textW } from "./measure.js";
import { cpx, hudFont, minimapRect, minPx } from "./layout.js";
import { fitText, labelFit, lastFit, noteText } from "./text.js";

// is the coin rain on screen (the phase, in play or its pause)
export const rainOn = () => !!G.rain && G.phase === "rain" && (mode === "play" || mode === "pause");
// the seconds shown by the countdown: 5, 4, … 1 (the whole seconds left, rounded up)
export const rainSeconds = () => Math.max(1, Math.ceil(CFG.RAIN.TIME - G.rain.t - 1e-9));
// what the rain plate says: the coins the players of this device collected, "🪙 3" (two local players: "🪙 3 · 5")
export const rainPlateText = () => "🪙 " + myHeroes().map(l => (G.rain ? G.rain.got[l.slot] || 0 : 0)).join(" · ");
// the plate "🪙 N" at (x, y, w, h): the player's rain count beside the timer; text size and minimum are the caller's (the phone's fit rules)
export function drawRainPlate(x, y, w, h, r, size, min, phone = false) {
  ui.rainPlate = null;
  if (!rainOn()) return;
  const text = rainPlateText(), R = LOOK.RAIN_LOOK;
  rr(x, y, w, h, r); fillStroke(R.plate, 3);
  ui.hudRects.push({ id: "rainPlate", x, y, w, h, text });
  const sz = fitText(text, x + w / 2, y + h / 2 + 1, size, (w - 2 * r) / (phone ? LOOK.TEXT_TEST_SCALE : 1) + 0.01, "center", R.ink, 900, min, phone);
  if (phone) noteText("main", sz);
  ui.rainPlate = { x, y, w, h, text, size: sz };
}
// the phone's box for the banner (kind "banner") or the countdown's digit (kind "count"): the top middle — right under the count plate, centred on it as far as the free space allows
// (the mini-map, the team chips, the HUD plates and buttons are blocks to its left and right; the hero is not: the digit is only ever a moment on him) → { x, y, w, h } or null (no room)
function rainBox(kind) {
  const pl = ui.rainPlate, R = LOOK.RAIN_LOOK;
  if (!pl) return null;
  const m = cpx(8), gap = cpx(LOOK.PHONE_BTN_GAP), cx = pl.x + pl.w / 2, y0 = pl.y + pl.h + gap, h = cpx(R.phoneCount) * 1.25;
  let left = m, right = UW - m;
  for (const b of [minimapRect(), ...ui.buttons, ...ui.hudRects]) {
    if (b.y >= y0 + h + gap || b.y + b.h <= y0 - gap + 0.5) continue;   // (+ 0.5: the count plate just above is no block)
    if (b.x >= cx) right = Math.min(right, b.x - gap); else if (b.x + b.w <= cx) left = Math.max(left, b.x + b.w + gap); else return null;
  }
  ctx.font = hudFont(kind === "banner" ? minPx("title") : cpx(R.phoneCount));   // the banner shrinks to the floor of the title size to fit (labelFit): the box must hold it at that size
  const w = textW(kind === "banner" ? L().coinRain : "5") * LOOK.TEXT_TEST_SCALE + 2 * cpx(LOOK.PHONE_BANNER.pad);
  if (w > right - left) return null;
  const c = Math.min(Math.max(cx, left + w / 2), right - w / 2);
  return { x: c - w / 2, y: y0, w, h };
}
// the banner / countdown: on a computer centred at the top middle under the HUD; on a phone in the top middle box (rainBox)
export function drawRainBanner() {
  ui.rainRect = null;
  if (!rainOn()) return;
  const R = LOOK.RAIN_LOOK, banner = G.rain.t < R.banner, spot = PHONE ? rainBox(banner ? "banner" : "count") : null;
  if (PHONE && !spot) return;                                            // nowhere free: not shown (the count plate still counts)
  const text = banner ? L().coinRain : String(rainSeconds());
  const size = PHONE ? cpx(banner ? R.phoneBanner : R.phoneCount) : banner ? R.bannerSize : R.countSize, min = PHONE ? minPx("title") : 20;
  const cx = PHONE ? spot.x + spot.w / 2 : UW / 2, cy = PHONE ? spot.y + spot.h / 2 : 96 + size * 0.62;
  const maxW = PHONE ? (spot.w - 2 * cpx(LOOK.PHONE_BANNER.pad)) / LOOK.TEXT_TEST_SCALE + 0.01 : UW * 0.8;
  // the banner pops in (a short swell), the countdown's number swells at each new second
  const k = banner ? clamp(G.rain.t / 0.25, 0, 1) : 1 - (G.rain.t % 1), swell = banner ? 0.7 + 0.3 * k : 1 + 0.18 * k * k;
  ctx.save(); ctx.globalAlpha = banner ? clamp(Math.min(G.rain.t, R.banner - G.rain.t) / 0.2, 0, 1) : 1;
  labelFit(text, cx, cy, size * swell, maxW, R.gold, "center", min, PHONE);   // (PHONE: the fit is judged ×TEXT_TEST_SCALE, as the box was made)
  ctx.restore();
  if (PHONE) noteText("title", lastFit.sz / swell);
  ui.rainRect = { kind: banner ? "banner" : "count", text, x: cx - lastFit.w / 2, y: cy - lastFit.sz * 0.6, w: lastFit.w, h: lastFit.sz * 1.2, size: lastFit.sz };
  ui.hudRects.push({ id: "rain:" + ui.rainRect.kind, x: ui.rainRect.x, y: ui.rainRect.y, w: ui.rainRect.w, h: ui.rainRect.h, text });
}
