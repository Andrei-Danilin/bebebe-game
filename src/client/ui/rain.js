// SPEC-051: the coin rain's HUD — the big countdown 5…1 in the top middle from the start, "Coin rain!" under it for the first second, and the plate with the player's rain count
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
// the phone's boxes under the count plate, the top middle: the countdown's digit first, the banner (while it is up) right under it — both centred on the plate as far as the free space allows
// (the mini-map, the team chips, the HUD plates and buttons are blocks to the left and right; the hero is not: the digit is only ever a moment on him).
// kind "count": the digit's box; "banner": the banner's box, below the digit's. → { x, y, w, h } or null (no room)
function rainBox(kind) {
  const pl = ui.rainPlate, R = LOOK.RAIN_LOOK;
  if (!pl) return null;
  const m = cpx(8), gap = cpx(LOOK.PHONE_BTN_GAP), cx = pl.x + pl.w / 2, hd = cpx(R.phoneCount) * 1.25, hb = cpx(R.phoneBanner) * 1.25;
  const y0 = pl.y + pl.h + gap, y = kind === "count" ? y0 : y0 + hd, h = kind === "count" ? hd : hb;
  let left = m, right = UW - m;
  for (const b of [minimapRect(), ...ui.buttons, ...ui.hudRects.filter(r => !r.id.startsWith("rain:"))]) {   // (the rain's own texts are no blocks of each other)
    if (b.y >= y + h + gap || b.y + b.h <= y - gap + 0.5) continue;   // (+ 0.5: what ends where this box begins is no block)
    if (b.x >= cx) right = Math.min(right, b.x - gap); else if (b.x + b.w <= cx) left = Math.max(left, b.x + b.w + gap); else return null;
  }
  ctx.font = hudFont(kind === "banner" ? minPx("title") : cpx(R.phoneCount));   // the banner shrinks to the floor of the title size to fit (labelFit): the box must hold it at that size
  const w = textW(kind === "banner" ? L().coinRain : "5") * LOOK.TEXT_TEST_SCALE + 2 * cpx(LOOK.PHONE_BANNER.pad);
  if (w > right - left) return null;
  const c = Math.min(Math.max(cx, left + w / 2), right - w / 2);
  return { x: c - w / 2, y, w, h };
}
// one text of the rain (the countdown's digit or the banner), centred in `spot` (a phone) or at (UW / 2, cy) (a computer); → its rect, also in hudRects as rain:<kind>
function rainText(kind, text, size, spot, cy, alpha, swell) {
  const R = LOOK.RAIN_LOOK, min = PHONE ? minPx("title") : R.deskMin;
  const cx = PHONE ? spot.x + spot.w / 2 : UW / 2, y = PHONE ? spot.y + spot.h / 2 : cy;
  const maxW = PHONE ? (spot.w - 2 * cpx(LOOK.PHONE_BANNER.pad)) / LOOK.TEXT_TEST_SCALE + 0.01 : UW * 0.8;
  ctx.save(); ctx.globalAlpha = alpha;
  labelFit(text, cx, y, size * swell, maxW, R.gold, "center", min, PHONE);   // (PHONE: the fit is judged ×TEXT_TEST_SCALE, as the box was made)
  ctx.restore();
  if (PHONE) noteText("title", lastFit.sz / swell);
  const r = { kind, text, x: cx - lastFit.w / 2, y: y - lastFit.sz * 0.6, w: lastFit.w, h: lastFit.sz * 1.2, size: lastFit.sz };
  ui.hudRects.push({ id: "rain:" + kind, x: r.x, y: r.y, w: r.w, h: r.h, text });
  return r;
}
// the countdown 5 … 1 from the first moment (the whole seconds left); for the first RAIN_LOOK.banner s "Coin rain!" sits right under the digit. On a computer at the top middle under the HUD; on a phone
// in the top middle boxes (rainBox). ui.rainRect is the digit's rect, ui.rainBanner the banner's (null when it is not up)
export function drawRainBanner() {
  ui.rainRect = null; ui.rainBanner = null;
  if (!rainOn()) return;
  const R = LOOK.RAIN_LOOK, up = G.rain.t < R.banner, size = PHONE ? cpx(R.phoneCount) : R.countSize;
  const count = PHONE ? rainBox("count") : null;
  if (!PHONE || count) {
    const k = 1 - (G.rain.t % 1);                           // the digit swells at each new second
    ui.rainRect = rainText("count", String(rainSeconds()), size, count, R.deskY + size * 0.62, 1, 1 + R.swell.count * k * k);
  }
  if (!up) return;
  const bsize = PHONE ? cpx(R.phoneBanner) : R.bannerSize, box = PHONE ? rainBox("banner") : null;
  if (PHONE && !box) return;                                // no room for the banner: the digit alone (the plate still counts)
  const k = clamp(G.rain.t / R.swell.banner[0], 0, 1), alpha = clamp(Math.min(G.rain.t, R.banner - G.rain.t) / 0.2, 0, 1);   // the banner pops in and out
  ui.rainBanner = rainText("banner", L().coinRain, bsize, box, R.deskY + size * 1.25 + bsize * 0.62, alpha, R.swell.banner[1] + (1 - R.swell.banner[1]) * k);
}
