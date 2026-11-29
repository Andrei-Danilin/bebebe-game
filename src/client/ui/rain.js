// SPEC-051: the coin rain's HUD — the "Coin rain!" banner for the first second, then the big countdown 5…1 in the top middle, and the plate with the player's rain count
// beside the timer. All of it reads the core's clock (G.rain.t), so a pause freezes it. Client module.
import { CFG } from "../../core/config.js";
import { clamp } from "../../core/util.js";
import { G } from "../../core/active.js";
import { L } from "../../i18n.js";
import { myHeroes } from "../flow.js";
import { LOOK } from "../look.js";
import { CSS_W, ctx, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { fillStroke, rr } from "./draw.js";
import { textW } from "./measure.js";
import { cpx, hudFont, minPx } from "./layout.js";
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
// the box of the phone's banner and countdown, found once per rain (it does not jump while the hero runs): free of the HUD plates, the mini-map, the buttons and the hero, like the level banner
// (hud.js placePhoneBox, handed in by screens.js: hud.js imports this module for the count plate). Tier 1: wide enough for the banner text; tier 2: only the digit of the countdown (the banner is then not shown). null: nowhere
function rainSpot(placePhoneBox) {
  const R = LOOK.RAIN_LOOK, key = `${UW}x${UH}x${CSS_W}x${LOOK.TEXT_TEST_SCALE}:${G.rain.seq}`;
  if (!ui.rainPlace || ui.rainPlace.key !== key) {
    const h = cpx(R.phoneCount) * 1.25, pad = 2 * cpx(LOOK.PHONE_BANNER.pad);
    ctx.font = hudFont(cpx(R.phoneBanner));
    const wide = { text: L().coinRain, variant: "banner", w: textW(L().coinRain) * LOOK.TEXT_TEST_SCALE + pad };
    ctx.font = hudFont(cpx(R.phoneCount));
    const digit = { text: "5", variant: "count", w: textW("5") * LOOK.TEXT_TEST_SCALE + pad };
    ui.rainPlace = { key, spot: placePhoneBox([[wide], [digit]], h) };
  }
  return ui.rainPlace.spot;
}
// the banner / countdown: on a computer centred at the top middle under the HUD; on a phone in the free box (rainSpot)
export function drawRainBanner(placePhoneBox) {
  ui.rainRect = null;
  if (!rainOn()) return;
  const R = LOOK.RAIN_LOOK, banner = G.rain.t < R.banner, spot = PHONE ? rainSpot(placePhoneBox) : null;
  if (PHONE && (!spot || (banner && spot.variant !== "banner"))) return;   // nowhere free: not shown (the count plate still counts); a box for the digit only: no banner
  const text = banner ? L().coinRain : String(rainSeconds());
  const size = PHONE ? cpx(banner ? R.phoneBanner : R.phoneCount) : banner ? R.bannerSize : R.countSize, min = PHONE ? minPx("title") : 20;
  const cx = PHONE ? spot.x + spot.w / 2 : UW / 2, cy = PHONE ? spot.y + spot.h / 2 : 96 + size * 0.62;
  const maxW = PHONE ? (spot.w - 2 * cpx(LOOK.PHONE_BANNER.pad)) / LOOK.TEXT_TEST_SCALE + 0.01 : UW * 0.8;
  // the banner pops in (a short swell), the countdown's number swells at each new second
  const k = banner ? clamp(G.rain.t / 0.25, 0, 1) : 1 - (G.rain.t % 1), swell = banner ? 0.7 + 0.3 * k : 1 + 0.18 * k * k;
  ctx.save(); ctx.globalAlpha = banner ? clamp(Math.min(G.rain.t, R.banner - G.rain.t) / 0.2, 0, 1) : 1;
  labelFit(text, cx, cy, size * swell, maxW, R.gold, "center", min);
  ctx.restore();
  if (PHONE) noteText("title", lastFit.sz / swell);
  ui.rainRect = { kind: banner ? "banner" : "count", text, x: cx - lastFit.w / 2, y: cy - lastFit.sz * 0.6, w: lastFit.w, h: lastFit.sz * 1.2, size: lastFit.sz };
  ui.hudRects.push({ id: "rain:" + ui.rainRect.kind, x: ui.rainRect.x, y: ui.rainRect.y, w: ui.rainRect.w, h: ui.rainRect.h, text });
}
