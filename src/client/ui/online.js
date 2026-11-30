// SPEC-013 AC 13 / 15 / 16 (client): the online screens, one mode ("online") with these views — entry (Create room · Join), joining (the code typed in the
// name-input overlay), connecting, lobby (two pages: the big code, five kid slots and your picked name · the host's map with the share of the coins; Lock, Remove, Start, Share behind the
// parents' gate, Leave), playing (a placeholder until step 5), and the plain screens for an error or being removed, each with "Back to menu".
// Keyboard, gamepad and touch: every button is reachable — ◀ ▶ ▲ ▼ / the D-pad move a ring over the buttons, Enter / A press the ring (or the main button of the
// screen), Escape / B go back. What each view decides is online/lobby.js's; the connection is online/net.js's. Client module.
import { HAIRS, HATS, JACKETS, PANTS } from "../../core/wardrobe.js";
import { L } from "../../i18n.js";
import { openCodeInput } from "../devices.js";
import { hideCard, showCard } from "../errors.js";
import { canHost } from "../entitlement.js";
import { setMode } from "../flow.js";
import { LOOK } from "../look.js";
import * as lobby from "../online/lobby.js";
import { CFG } from "../../core/config.js";
import { cleanCode, configureNet, createRoom, hooks, joinRoom, leaveRoom, net, preflight, rejectLocal, serverChoice, shareLink, validCode } from "../online/net.js";
import { ctx, PHONE, UH, UW } from "../screen.js";
import { playSound } from "../sound.js";
import { EMOJI_ART } from "../art.js";
import { drawArtFit } from "./artdraw.js";
import { mode, ui } from "../state.js";
import { fitButton } from "./buttons.js";
import { drawHostMap, hostMapGeom, textRows } from "./online-map.js";
import { fillStroke, rr } from "./draw.js";
import { parentGate } from "./grownups.js";
import { cpx, hudFont, menuFrameGeom, minPx, phoneFrameGeom } from "./layout.js";
import { menuFrame, phoneFrame } from "./menu.js";
import { fitText, pWrap, scaledW } from "./text.js";

const O = () => LOOK.ONLINE_UI, M = () => LOOK.MENU_LOOK;
const c = n => (PHONE ? cpx(n) : n);
const minMain = () => (PHONE ? minPx("main") : O().minMainDesk);
const minHint = () => (PHONE ? minPx("hint") : O().minHintDesk);   // the smaller text (kid names on the cards, the captions) may go down to the phone hint size
const st = () => ui.online;

// SPEC-050 AC 7 (called by screens.js over the win screen of a friend while ui.onlineNext is set, online/play.js): the card "{name} started the next level!", the countdown ("Joining in 5…") and the
// buttons Join (goes in now) and Leave (leaves the room). The win screen below is dimmed and not pressable (the caller empties the buttons)
export function drawNextStarted() {
  const n = ui.onlineNext, K = O().nextCard;
  if (!n) return;
  const w = Math.min(UW - 2 * c(K.margin), c(PHONE ? K.phoneW : K.w)), pad = c(K.pad), g = c(K.gap), B = c(PHONE ? K.phoneBtn : K.btn);
  const tSize = c(PHONE ? K.phoneText : K.text), cSize = c(PHONE ? K.phoneCount : K.count), textH = 2 * tSize * 1.2, countH = cSize * 1.3;
  const h = pad + textH + g + countH + g + B + pad, x = UW / 2 - w / 2, y = UH / 2 - h / 2;
  ctx.fillStyle = M().dim; ctx.fillRect(0, 0, UW, UH);
  rr(x, y, w, h, c(K.r)); fillStroke(O().card, c(O().cardLine), M().ink);
  textRows("online:next", L().nextStarted(lobby.ownerName()), x + pad, y + pad, w - 2 * pad, textH, tSize, 900, O().ink);
  const left = Math.max(1, Math.ceil(CFG.ONLINE.JOIN_COUNTDOWN - (performance.now() - n.at) / 1000)), cy = y + pad + textH + g;
  const sz = fitText(L().joinIn(left), x + w / 2, cy + countH / 2, cSize, w - 2 * pad, "center", O().soft, 800, minMain());
  rect("online:next:count", x + pad, cy, w - 2 * pad, countH, L().joinIn(left), { size: sz });
  const by = cy + countH + g, bw = (w - 2 * pad - g) / 2;
  mk("online:next:join", x + pad, by, bw, B, L().joinNow, M().ok, n.join, { main: true });
  mk("online:next:leave", x + pad + bw + g, by, bw, B, L().leaveRoom, M().back, n.leave);
}

// ---------- what the screen is showing ----------
export function onlineView() {
  if (net.removed) return "removed";
  if (net.error) return "error";
  if (net.status === "idle") return st().joining ? "joining" : "entry";
  if (!net.state) return "connecting";
  return net.state.phase === "play" ? "playing" : "lobby";
}
let linkCode = /** @type {string | null} */ (null);
// called once by main.js: ?lag / ?server are read by net.js; ?room=CODE (the link a grown-up shares) is opened by main.js's frame when the home screen is up
export function initOnline() {
  configureNet();
  hooks.notice = code => { const text = L().onlineNotice[code]; if (text) st().toast = { text, t: ui.T }; };   // a refused choice: the Room's word in the kid's own language
  hooks.share = m => { st().toast = { text: L().shareChanged(lobby.slotNameText(m.by), m.pct), t: ui.T }; };   // SPEC-046 AC 9: the owner changed the share — everybody is told
  hooks.roomState = (prev, next) => {   // SPEC-052 AC 4: a kid joined / left the lobby — a quiet sound each (a friend's, so AUDIO.OTHERS)
    const c = lobby.presenceChanges(prev, next);
    if (c.joined) playSound("join", { other: true });
    if (c.left) playSound("leave", { other: true });
  };
  ui.onlineBack = onlineBack;
  try { const q = new URLSearchParams(location.search).get("room"); linkCode = q ? cleanCode(q) || null : null; } catch (e) { linkCode = null; }
}
// the link's code, once (then the address forgets it: a reload does not join again)
export function takeOnlineLink() {
  const code = linkCode;
  linkCode = null;
  if (!code) return null;
  try { const u = new URL(location.href); u.searchParams.delete("room"); history.replaceState(history.state, "", u.toString()); } catch (e) { /* no history */ }
  return code;
}
export const hasOnlineLink = () => linkCode !== null;

export function openOnline() {
  if (net.status !== "idle" || net.error || net.removed) leaveRoom();
  Object.assign(st(), { joining: false, focus: null, ring: false, code: "", toast: null, tab: "map" });
  lobby.myName();   // a kid who never picked a name gets one now (stored), so the draw below only reads it
  setMode("online");
  if (!serverChoice().url) rejectLocal("unavailable");   // prod has no server yet: say so, connect to nothing
  else preflight();                                      // SPEC-060 AC 7: one GET /health — the update message comes now, not after a level was picked
}
// the shared link: the version check first (SPEC-060 AC 7), then the join
export function openOnlineLink(code) {
  openOnline();
  if (net.error) return;
  st().code = code;
  preflight(() => joinRoom(code));
}
// Escape / pad B / the back buttons: where "back" leads from this view
export function onlineBack() {
  if (ui.onlinePlay && mode === "play") { askLeaveLevel(); return; }   // an online level does not pause: Escape, P, the pause button ask whether to leave
  const v = onlineView();
  if (v === "joining") { st().joining = false; st().focus = null; return; }
  if (v !== "entry") leaveRoom();
  setMode("home");
}

// "Leave the room?" over the level (a card: Yes / No; Enter and the pad press the highlighted button like on the other cards). Yes frees the kid's slot (a bot plays it) and goes home
function askLeaveLevel() {
  if (document.getElementById("leaveRoom")) return;
  showCard("leaveRoom", L().leaveRoomAsk, [[L().yes, () => { hideCard("leaveRoom"); leaveRoom(); if (ui.onlineStop) ui.onlineStop(); setMode("home"); }], [L().no, () => hideCard("leaveRoom")]]);
}
// the ping in the corner of an online level (the badge of the online HUD), and the toast of a result kept for a kid who was away (SPEC-046: "from the level you missed: +N")
export function drawOnlineBadge() {
  const t = st().toast;
  if (t && ui.T - t.t < O().toast) {
    const w = c(PHONE ? O().phoneToastW : O().toastW), h = c(PHONE ? O().phoneBadgeH + 8 : O().badgeH + 10), x = (UW - w) / 2, y = c(O().badgeX) + c(PHONE ? 4 : 8);
    rr(x, y, w, h, h / 2); fillStroke(O().banner, c(2), M().ink);
    const f = fitText(t.text, x + w / 2, y + h / 2 + 1, c(PHONE ? O().phoneText : O().text - 2), w - c(O().badgePad), "center", O().ink, 800, minMain());
    rect("online:toast", x, y, w, h, t.text, { size: f });
  }
  if (net.ping === null) return;
  const text = L().pingMs(net.ping), sz = c(PHONE ? O().phoneText - 2 : O().badgeSize), w = c(PHONE ? O().phoneBadgeW : O().badgeW), h = c(PHONE ? O().phoneBadgeH : O().badgeH), x = c(O().badgeX), y = c(PHONE ? O().phoneBadgeY : O().badgeY);
  rr(x, y, w, h, h / 2); fillStroke(O().pill, c(1.5), M().ink);
  const f = fitText(text, x + w / 2, y + h / 2 + 1, sz, w - c(O().badgePad), "center", O().soft, 800, minHint());
  rect("online:ping", x, y, w, h, text, { size: f });
}

// ---------- actions ----------
function startCreate() {
  if (!canHost()) { rejectLocal("needFull"); return; }
  createRoom();
}
function startJoin() {
  st().joining = true; st().focus = null;
  const g = entryGeom();
  openField(g.field);
}
function openField(rect) {
  openCodeInput(rect, (text, kept) => {
    st().code = cleanCode(text);
    if (kept && validCode(st().code) && onlineView() === "joining") joinRoom(st().code);
  });
}
function submitCode() { if (validCode(st().code)) joinRoom(st().code); }
function doShare() {
  const code = net.code;
  if (!code) return;
  const url = shareLink(code), text = L().shareMsg(code);
  const toast = () => { st().toast = { text: L().linkCopied, t: ui.T }; };
  st().shared = { how: "copy", url, text };
  try { if (navigator.share) { st().shared.how = "share"; navigator.share({ text, url }).catch(() => { /* cancelled */ }); return; } } catch (e) { /* no Web Share */ }
  try { navigator.clipboard.writeText(url).then(toast, () => { /* not allowed */ }); } catch (e) { /* no clipboard */ }
}

// ---------- drawing helpers ----------
const frame = () => (PHONE ? phoneFrame() : menuFrame());
function rect(id, x, y, w, h, text, extra = {}) { ui.hudRects.push({ id, x, y, w, h, text, ...extra }); }
// a button of this screen: the ring and Enter / A find it by its id (all start with "online:"); `main` marks the one Enter / A press when no ring is shown
function mk(id, x, y, w, h, text, color, fn, { size = c(O().btn), main = false } = {}) {
  const b = fitButton(x, y, w, h, text, color, () => { st().ring = false; fn(); }, size, minMain());
  b.id = id; b.main = main;
  return b;
}
function pill(x, y, w, h, text, id) {
  rr(x, y, w, h, h * 0.35); fillStroke(O().pill, c(2), M().ink);
  const sz = fitText(text, x + w / 2, y + h / 2 + 1, c(O().text), w - c(10), "center", O().ink, 800, minMain());
  rect(id, x, y, w, h, text, { size: sz });
}
// the kid's look as a small picture: head and hair, jacket, trousers (a bot or a kid whose look has not come yet: grey)
function drawKid(cx, top, s, look) {
  const hair = look && HAIRS[look.hair], jacket = look && JACKETS[look.jacket], pants = look && PANTS[look.pants], hat = look && HATS[look.hat];
  const headR = s * 0.22, hy = top + headR * 1.05, by = hy + headR * 0.95;
  ctx.save();
  ctx.lineWidth = Math.max(1.5, s * 0.04); ctx.strokeStyle = O().kidInk;
  ctx.fillStyle = pants ? pants.color : O().kidSkin;                       // legs
  rr(cx - s * 0.2, by + s * 0.34, s * 0.15, s * 0.26, s * 0.04); ctx.fill(); ctx.stroke();
  rr(cx + s * 0.05, by + s * 0.34, s * 0.15, s * 0.26, s * 0.04); ctx.fill(); ctx.stroke();
  ctx.fillStyle = jacket ? jacket.color : O().kidSkin;                     // body
  rr(cx - s * 0.27, by, s * 0.54, s * 0.4, s * 0.08); ctx.fill(); ctx.stroke();
  ctx.fillStyle = hair ? hair.skin : O().kidSkin;                          // head
  ctx.beginPath(); ctx.arc(cx, hy, headR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  if (hair && hair.style !== "none") {                                      // hair: a cap over the top of the head (long: down the sides)
    ctx.fillStyle = hair.hair;
    ctx.beginPath(); ctx.arc(cx, hy, headR * 1.02, Math.PI, 0); ctx.closePath(); ctx.fill();
    if (hair.style === "long") { ctx.fillRect(cx - headR * 1.02, hy, headR * 0.28, headR * 1.1); ctx.fillRect(cx + headR * 0.74, hy, headR * 0.28, headR * 1.1); }
    if (hair.style === "bun") { ctx.beginPath(); ctx.arc(cx, hy - headR * 1.15, headR * 0.35, 0, Math.PI * 2); ctx.fill(); }
    if (hair.style === "spiky") { ctx.beginPath(); ctx.moveTo(cx - headR, hy - headR * 0.4); ctx.lineTo(cx - headR * 0.5, hy - headR * 1.5); ctx.lineTo(cx, hy - headR * 0.9); ctx.lineTo(cx + headR * 0.5, hy - headR * 1.5); ctx.lineTo(cx + headR, hy - headR * 0.4); ctx.closePath(); ctx.fill(); }
  }
  if (hat && hat.color) { ctx.fillStyle = hat.color; ctx.beginPath(); ctx.ellipse(cx, hy - headR * 0.85, headR * 1.05, headR * 0.4, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  ctx.fillStyle = O().kidInk;                                              // eyes
  ctx.beginPath(); ctx.arc(cx - headR * 0.38, hy + headR * 0.1, headR * 0.1, 0, Math.PI * 2); ctx.arc(cx + headR * 0.38, hy + headR * 0.1, headR * 0.1, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
const need = (text, size) => { ctx.font = hudFont(size); return scaledW(text) + c(24); };   // the width a button with this label needs
// one row of buttons spread over [x, x + w]: widths as given (numbers; a null takes the rest), gap between
function spread(x, w, gap, widths) {
  const fixed = widths.reduce((a, v) => a + (v ?? 0), 0), free = widths.filter(v => v === null).length, rest = Math.max(0, w - fixed - gap * (widths.length - 1)) / Math.max(1, free);
  let cx = x;
  return widths.map(v => { const ww = v ?? rest, r = { x: cx, w: ww }; cx += ww + gap; return r; });
}
const title = (f, text, id = "online:title") => {
  const h = c(PHONE ? O().phoneTitle * 1.6 : O().title * 1.5), cx = (f.X0 + f.X1) / 2;
  const sz = fitText(text, cx, f.Y0 + h / 2, c(PHONE ? O().phoneTitle : O().title), f.X1 - f.X0, "center", M().ink, 900, minMain());
  rect(id, f.X0, f.Y0, f.X1 - f.X0, h, text, { size: sz });
  return h;
};
const message = (f, y, text, id = "online:msg") => {
  const w = Math.min(f.X1 - f.X0, c(560)), cx = (f.X0 + f.X1) / 2;
  const h = pWrap(text, cx, y, "main", PHONE ? O().phoneText + 2 : O().text + 4, w, 4, M().ink, 800);
  rect(id, cx - w / 2, y, w, h, text);
  return h;
};
const backButton = (f, text = L().backToMenu, main = false) => {
  const w = Math.min(c(PHONE ? 260 : 280), f.X1 - f.X0), h = f.B;
  return mk("online:back", (f.X0 + f.X1) / 2 - w / 2, f.Y1 - h, w, h, text, M().back, onlineBack, { main });
};

// ---------- entry / joining ----------
function entryGeom() {
  const f = PHONE ? phoneFrameGeom() : menuFrameGeom(), W = f.X1 - f.X0, colW = Math.min(W, c(O().colMax)), x = (f.X0 + f.X1) / 2 - colW / 2, g = f.g;
  const th = c(PHONE ? O().phoneTitle * 1.6 : O().title * 1.5), eh = c(PHONE ? O().phoneEntryH : O().entryH), jh = c(PHONE ? O().phoneJoinH : O().joinH), fh = c(PHONE ? O().phoneFieldH : O().fieldH);
  const y0 = f.Y0 + th + g * 2;
  return { f, x, colW, th, create: { x, y: y0, w: colW, h: eh }, join: { x, y: y0 + eh + g, w: colW, h: jh },
    caption: { x, y: y0, w: colW, h: c(PHONE ? 22 : 30) }, field: { x, y: y0 + c(PHONE ? 26 : 36), w: colW, h: fh }, ok: { x, y: y0 + c(PHONE ? 26 : 36) + fh + g, w: colW, h: f.B } };
}
function drawEntry() {
  const f = frame(), g = entryGeom();
  title(f, L().online);
  mk("online:create", g.create.x, g.create.y, g.create.w, g.create.h, "➕ " + L().createRoom, M().play, startCreate, { size: c(PHONE ? O().phoneBtn + 4 : O().btn + 6), main: true });
  mk("online:join", g.join.x, g.join.y, g.join.w, g.join.h, "🔑 " + L().joinRoom, M().storyBtn, startJoin, { size: c(PHONE ? O().phoneBtn + 2 : O().btn + 2) });
  backButton(f, "◀ " + L().backToMenu);
}
function drawJoining() {
  const f = frame(), g = entryGeom(), code = st().code;
  title(f, L().online);
  const cap = fitText(L().joinHint, g.caption.x + g.caption.w / 2, g.caption.y + g.caption.h / 2, c(PHONE ? O().phoneText : O().text), g.caption.w, "center", M().ink, 800, minMain());
  rect("online:hint", g.caption.x, g.caption.y, g.caption.w, g.caption.h, L().joinHint, { size: cap });
  // the field: the HTML input sits over it while it is open (devices.js openCodeInput); closed, it shows what was typed
  const r = g.field;
  rr(r.x, r.y, r.w, r.h, r.h * 0.3); fillStroke(O().pill, c(3), M().ink);
  const shown = code || "_ _ _ _ _";
  const sz = fitText(shown, r.x + r.w / 2, r.y + r.h / 2 + 1, c(PHONE ? O().phoneCode : O().code) * 0.8, r.w - c(16), "center", code ? O().ink : O().soft, 900, minMain());
  rect("online:codeField", r.x, r.y, r.w, r.h, code, { size: sz });
  const fb = { x: r.x, y: r.y, w: r.w, h: r.h, act: () => openField(entryGeom().field), text: code, textW: 0, id: "name:room" };   // a tap on the field types again (the phone keeps the input over this id)
  ui.buttons.push(fb);
  mk("online:go", g.ok.x, g.ok.y, g.ok.w, g.ok.h, "✔ " + L().joinRoom, validCode(code) ? M().play : M().icon, submitCode, { main: true });
  backButton(f, "◀ " + L().backToMenu);
}

// ---------- the plain screens ----------
function drawText(text, id) {
  const f = frame();
  const th = title(f, L().online);
  const mh = message(f, f.Y0 + th + c(PHONE ? 8 : 40), text, id);
  backButton(f, L().backToMenu, true);
  return mh;
}
const drawConnecting = () => drawText(L().connecting, "online:connecting");
// SPEC-014 review fix: on the web (an address the page was fetched from) "The game needs an update" has a way out — the newest version is asked for and the page reloads (index.html is network-first, so the new
// modules come with the reload). An app from a store has none: the store updates it.
const webPage = () => /^https?:$/.test(location.protocol);
// SPEC-060 AC 9: an installed app (SPEC-054: Capacitor's WebView, which also serves https://localhost) has no web page to reload: the store updates it, and until SPEC-061 the screen says so. `?app=1` is the test door
// (like ?standalone=1)
export const nativeApp = () => {
  try { const C = /** @type {any} */ (window).Capacitor; return !!(C && typeof C.isNativePlatform === "function" && C.isNativePlatform()) || new URLSearchParams(location.search).get("app") === "1"; } catch (e) { return false; }
};
export function updateNow() {
  const reload = () => location.reload();
  try { Promise.resolve(navigator.serviceWorker && navigator.serviceWorker.getRegistration()).then(r => r && r.update()).catch(() => { /* no worker: the reload is the update */ }).finally(reload); } catch (e) { reload(); }
}
function drawError() {
  // updateRequired: on the web the Update now button; in an app the words "Update the game in Google Play" and no button (SPEC-061 replaces them with its own Update now)
  const app = nativeApp(), old = net.error === "updateRequired";
  const text = (old && app ? L().onlineErr.updateRequiredApp : L().onlineErr[net.error]) || L().onlineErr.other, update = old && !app && webPage();
  const f = frame(), th = title(f, L().online);
  const mh = message(f, f.Y0 + th + c(PHONE ? 8 : 40), text, "online:error");
  backButton(f, L().backToMenu, !update);
  if (update) {
    const w = Math.min(c(PHONE ? 260 : 280), f.X1 - f.X0), h = f.B;
    mk("online:update", (f.X0 + f.X1) / 2 - w / 2, f.Y1 - h * 2 - c(PHONE ? 8 : 16), w, h, "🔄 " + L().updateNow, M().play, updateNow, { main: true });
  }
  return mh;
}
const drawRemoved = () => drawText(L().removedFromRoom, "online:removed");
function drawPlaying() {
  const f = frame(), th = title(f, L().online);
  const snap = net.snapshot, hud = snap && snap.hud;
  const mh = message(f, f.Y0 + th + c(PHONE ? 8 : 40), L().onlinePlaying + (hud ? `  ${Math.floor(hud.t)}s` : ""), "online:playing");
  rect("online:ticks", f.X0, f.Y0 + th + mh, f.X1 - f.X0, 1, String(net.snapshots));
  banner({ banner: { x: f.X0, y: f.Y0 + th + c(4), w: Math.min(c(220), f.X1 - f.X0), h: c(PHONE ? 30 : 34) } });
  mk("online:leave", (f.X0 + f.X1) / 2 - c(PHONE ? 130 : 140), f.Y1 - f.B, c(PHONE ? 260 : 280), f.B, L().leaveRoom, M().back, onlineBack, { main: true });
}

// ---------- the lobby ----------
// the reconnecting pill and the short toast, each in the spot the view keeps free for it ({ x, y, w, h }: nothing else is drawn there)
function banner(spots) {
  const pillAt = (r, text, id, color) => {
    rr(r.x, r.y, r.w, r.h, r.h / 2); fillStroke(color, c(2), M().ink);
    const sz = fitText(text, r.x + r.w / 2, r.y + r.h / 2 + 1, c(PHONE ? O().phoneText : O().text - 2), r.w - c(10), "center", O().ink, 800, minMain());
    rect(id, r.x, r.y, r.w, r.h, text, { size: sz });
  };
  // SPEC-014 AC 4: a drop while this device is online is the server's (a deploy restarts the Rooms): "The server is updating, back in a moment" — only an offline device says plain "Reconnecting…"
  if (net.status === "reconnecting" && spots.banner) pillAt(spots.banner, "📶 " + (navigator.onLine === false ? L().reconnecting : L().serverRestart), "online:banner", O().banner);
  const t = st().toast;
  if (net.status !== "reconnecting" && t && ui.T - t.t < O().toast && spots.toast) pillAt(spots.toast, t.text, "online:toast", O().banner);
}
// SPEC-052 AC 8: a card's tags (owner, bot, reconnecting) are the pictures of EMOJI_ART in a row from (x, y); no picture (not loaded) — the emoji as text, as before
function drawTags(list, x, y) {
  const sz = c(PHONE ? 15 : 18), pic = sz * O().tagPic, gap = sz * O().tagGap;
  list.forEach((e, i) => {
    const cx = x + i * (pic + gap) + pic / 2;
    if (drawArtFit(EMOJI_ART[e], cx, y + pic / 2, pic)) return;
    ctx.font = `${sz}px system-ui, "Segoe UI Emoji", "Noto Color Emoji", sans-serif`; ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.fillStyle = O().ink; ctx.fillText(e, cx - pic / 2, y);
  });
}
function drawCard(s, x, y, w, h, owner) {
  const own = s.owner, you = s.you;
  rr(x, y, w, h, c(O().cardR)); fillStroke(s.kind === "bot" ? O().cardBot : own ? O().cardOwner : O().card, c(O().cardLine), you ? O().cardYou : M().ink);
  const pad = c(6), nameSz = c(PHONE ? O().phoneText : O().text - 2), lineH = nameSz * 1.2;
  const removable = owner && s.kind === "human" && !you, rows = s.name.split(" ").length > 1 && s.kind === "human" ? 2 : 1;
  const removeH = removable ? c(PHONE ? 44 : 40) : 0, nameH = lineH * rows + c(4);
  const picH = Math.max(c(24), h - pad * 2 - nameH - removeH), pic = Math.min(picH, w * O().preview);
  drawKid(x + w / 2, y + pad, pic, s.kind === "human" ? s.look : null);
  // the tags: 👑 owner, 🤖 bot, 📶 reconnecting
  const tags = (own ? "👑" : "") + (s.kind === "bot" ? "🤖" : "") + (s.away ? "📶" : "");
  if (tags) drawTags([...tags.matchAll(/./gu)].map(m => m[0]), x + pad, y + pad * 0.6);
  // the name, in this client's language
  const ny = y + pad + pic + c(2), words = s.name.split(" ");
  const lines = rows === 2 ? [words[0], words.slice(1).join(" ")] : [s.name];
  let drawn = 0;
  lines.forEach((ln, i) => { drawn = Math.max(drawn, fitText(ln, x + w / 2, ny + lineH * (i + 0.5), nameSz, w - pad, "center", you ? O().cardYou : O().ink, 800, minHint())); });
  rect("online:slot:" + s.i, x + pad / 2, ny, w - pad, lineH * lines.length, s.name, { size: drawn, you, owner: s.owner, bot: s.kind === "bot", away: s.away, tags });
  if (removable) mk("online:remove:" + s.i, x + pad, y + h - pad - removeH, w - 2 * pad, removeH, L().removePlayer, M().back, () => lobby.removeKid(s.i), { size: c(PHONE ? O().phoneBtn : O().btn - 4) });
}
// SPEC-046: the lobby has two pages under a row of two tabs (a phone has no room for the five kids, the picked name AND the host's map at the 44 px button size): Friends (the big code,
// Share, the five kids, the picked name) and Map (the host's world strip and level cells, the share of the level's coins), and the row of Leave · Lock · Start under both.
// The map is the page a room opens on: it is what the room plays, and where a kid sees how the coins will be shared.
function lobbyCodeRow(f, y, codeH, W, g, B) {
  const shareText = "🔗 " + L().shareRoom, shareSize = c(PHONE ? O().phoneBtn : O().btn - 2);
  const code = net.code || "", shareW = Math.min(W * 0.36, Math.max(c(PHONE ? 140 : 170), need(shareText, shareSize))), capW = Math.min(W * 0.3, Math.max(c(PHONE ? 130 : 170), need(L().roomCode, c(PHONE ? O().phoneText : O().text))));
  const reconnecting = net.status === "reconnecting", capH = net.ping !== null && !reconnecting ? codeH / 2 : codeH;
  const toasting = !!(st().toast && ui.T - st().toast.t < O().toast);
  if (!reconnecting && !toasting) {
    const capSz = fitText(L().roomCode, f.X0 + capW / 2, y + capH / 2, c(PHONE ? O().phoneText : O().text), capW, "center", O().soft, 800, minMain());
    rect("online:codeCaption", f.X0, y, capW, capH, L().roomCode, { size: capSz });
    if (net.ping !== null) {
      const ptxt = L().pingMs(net.ping), psz = fitText(ptxt, f.X0 + capW / 2, y + capH * 1.5, c(PHONE ? O().phoneText : O().text - 2), capW, "center", O().soft, 800, minMain());
      rect("online:ping", f.X0, y + capH, capW, codeH - capH, ptxt, { size: psz });
    }
  }
  const codeW = W - capW - shareW - 2 * g;
  const codeSz = fitText(code.split("").join(PHONE ? " " : "  "), f.X0 + capW + g + codeW / 2, y + codeH / 2 + 1, c(PHONE ? O().phoneCode : O().code), codeW, "center", M().ink, 900, minMain());
  rect("online:code", f.X0 + capW + g, y, codeW, codeH, code, { size: codeSz });
  mk("online:share", f.X1 - shareW, y + (codeH - B) / 2, shareW, B, shareText, M().friends, () => parentGate(doShare), { size: shareSize });
  return { x: f.X0, y: y + (codeH - Math.min(codeH, c(34))) / 2, w: capW, h: Math.min(codeH, c(34)) };   // where the toast / reconnecting pill goes
}
function lobbyFriends(f, y0, y1) {
  const W = f.X1 - f.X0, g = f.g, B = f.B, owner = lobby.isOwner(), codeH = c(PHONE ? O().phoneCodeH : O().codeH), avail = y1 - y0;
  let cardH = avail - codeH - B - 2 * g, gap = g;
  const cardCap = c(PHONE ? 200 : 210);
  if (cardH > cardCap) { gap = Math.min(c(26), g + (cardH - cardCap) / 2); cardH = cardCap; }
  let y = y0 + Math.max(0, (avail - (codeH + B + cardH + 2 * gap)) / 2);
  const zone = lobbyCodeRow(f, y, codeH, W, g, B);
  y += codeH + gap;
  const sg = c(O().cardGap), cw = (W - sg * 4) / 5, slots = lobby.slotsView();
  slots.forEach((s, i) => drawCard(s, f.X0 + i * (cw + sg), y, cw, cardH, owner));
  y += cardH + gap;
  // your picked name — 🎲 ◀ adjective ▶ ◀ animal ▶
  const nm = lobby.shownName(), a = B, cols = spread(f.X0, W, g, [a, a, null, a, a, null, a]);
  mk("online:name:dice", cols[0].x, y, a, B, "🎲", M().dice, lobby.diceName, { size: c(PHONE ? O().phoneDiceSize : O().diceSize) });
  mk("online:adj:prev", cols[1].x, y, a, B, "◀", M().icon, () => lobby.cycleName("adj", -1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  pill(cols[2].x, y + (B - c(PHONE ? O().phonePillH : O().pillH)) / 2, cols[2].w, c(PHONE ? O().phonePillH : O().pillH), lobby.namePartText("adj", nm), "online:namepart:adj");
  mk("online:adj:next", cols[3].x, y, a, B, "▶", M().icon, () => lobby.cycleName("adj", 1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  mk("online:animal:prev", cols[4].x, y, a, B, "◀", M().icon, () => lobby.cycleName("animal", -1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  pill(cols[5].x, y + (B - c(PHONE ? O().phonePillH : O().pillH)) / 2, cols[5].w, c(PHONE ? O().phonePillH : O().pillH), lobby.namePartText("animal", nm), "online:namepart:animal");
  mk("online:animal:next", cols[6].x, y, a, B, "▶", M().icon, () => lobby.cycleName("animal", 1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  return zone;
}
// the share row under the host's map: the owner's "Coins for friends: 50 %" with − and +, a guest's line "{name} shares 50% of the level's coins"
function shareRow(r) {
  const B = r.h, g = r.g, pct = lobby.sharePct();
  if (lobby.isOwner()) {
    const w = Math.min(r.w, c(O().shareMax)), x = r.x + (r.w - w) / 2, sz = c(PHONE ? O().phoneArrowSize + 4 : O().arrowSize + 4), off = O().disabled;
    mk("online:share:minus", x, r.y, B, B, "−", pct <= 0 ? off : M().icon, () => lobby.stepShare(-1), { size: sz });
    mk("online:share:plus", x + w - B, r.y, B, B, "+", pct >= 100 ? off : M().icon, () => lobby.stepShare(1), { size: sz });
    const text = `${L().shareLabel}: ${pct} %`, px = x + B + g, pw = w - 2 * B - 2 * g, f2 = fitText(text, px + pw / 2, r.y + r.h / 2 + 1, c(PHONE ? O().phoneText + 2 : O().text + 2), pw, "center", M().ink, 900, minMain());
    rect("online:sharePct", px, r.y, pw, r.h, text, { size: f2, pct });
  } else {
    textRows("online:shareInfo", L().shareInfo(lobby.ownerName(), pct), r.x, r.y, r.w, r.h, c(PHONE ? O().phoneText + 2 : O().text + 2), 800, M().ink);
  }
}
function lobbyMap(f, y0, y1) {
  const G = hostMapGeom(f, y0, y1), reconnecting = net.status === "reconnecting", toasting = !!(st().toast && ui.T - st().toast.t < O().toast);
  drawHostMap(G, { rect, title: L().hostMap(lobby.ownerName()), titleOpen: !reconnecting && !toasting, tapLocked: () => { st().toast = { text: L().onlineNotice.levelLocked, t: ui.T }; } });
  shareRow(G.row);
  return G.title;
}
function drawLobby() {
  const f = frame(), W = f.X1 - f.X0, g = f.g, B = f.B, owner = lobby.isOwner(), bsz = c(PHONE ? O().phoneBtn : O().btn - 2);
  const tab = st().tab === "friends" ? "friends" : "map", tw = (W - g) / 2;
  ui.online.mapInfo = null;
  mk("online:tab:friends", f.X0, f.Y0, tw, B, "👥 " + L().friends, tab === "friends" ? M().play : M().icon, () => { st().tab = "friends"; }, { size: bsz });
  mk("online:tab:map", f.X0 + tw + g, f.Y0, tw, B, "🗺 " + L().map, tab === "map" ? M().play : M().icon, () => { st().tab = "map"; }, { size: bsz });
  const y0 = f.Y0 + B + g, y1 = f.Y1 - B - g;
  const zone = tab === "friends" ? lobbyFriends(f, y0, y1) : lobbyMap(f, y0, y1);

  // the last row: Leave · Lock (owner) · Start (owner); a guest has the wait line beside Leave
  const y = f.Y1 - B, startText = "▶ " + L().startLevel, leaveText = "◀ " + L().leaveRoom;
  let leaveW = Math.max(c(PHONE ? 110 : 160), need(leaveText, bsz)), lockW = 0, startW = 0, lockText = "";
  if (owner) {
    lockText = lobby.locked() ? "🔓 " + L().unlockRoom : "🔒 " + L().lockRoom;
    lockW = Math.max(need("🔓 " + L().unlockRoom, bsz), need("🔒 " + L().lockRoom, bsz), c(PHONE ? 150 : 200));
    startW = Math.max(need(startText, bsz + c(3)), c(PHONE ? 130 : 220));
    const over = leaveW + lockW + startW + 2 * g - W;
    if (over > 0) { const k = (leaveW + lockW + startW - over) / (leaveW + lockW + startW); leaveW *= k; lockW *= k; startW *= k; }
  }
  mk("online:leave", f.X0, y, leaveW, B, leaveText, M().back, onlineBack, { size: bsz, main: !owner });
  if (owner) {
    mk("online:lock", f.X0 + leaveW + g, y, lockW, B, lockText, lobby.locked() ? M().ok : M().shop, lobby.toggleLock, { size: bsz });
    mk("online:start", f.X1 - startW, y, startW, B, startText, M().play, lobby.start, { size: bsz + c(3), main: true });
  } else {
    const w = lobby.ownerName(), text = L().waitOwner(w) + (lobby.locked() ? "  🔒" : ""), x = f.X0 + leaveW + g, ww = f.X1 - x;
    textRows("online:wait", text, x, y, ww, B, c(PHONE ? O().phoneText + 1 : O().text + 2), 800, M().ink);
  }
  banner({ banner: zone, toast: zone });
}

// ---------- the frame ----------
export function drawOnline() {
  const v = onlineView();
  if (st().view !== v) { st().view = v; st().focus = null; st().ring = false; }
  if (v === "entry") drawEntry();
  else if (v === "joining") drawJoining();
  else if (v === "connecting") drawConnecting();
  else if (v === "error") drawError();
  else if (v === "removed") drawRemoved();
  else if (v === "playing") drawPlaying();
  else drawLobby();
  focusRing();
}
const own = () => ui.buttons.filter(b => typeof b.id === "string" && b.id.startsWith("online:"));
function focusRing() {
  if (!st().ring || st().focus === null) return;
  const list = own(), b = list[Math.max(0, Math.min(list.length - 1, st().focus))];
  if (!b) return;
  const w = c(O().focusW);
  ctx.save(); ctx.lineWidth = w; ctx.strokeStyle = O().focus; rr(b.x - w, b.y - w, b.w + 2 * w, b.h + 2 * w, Math.min(b.w, b.h) * O().focusR); ctx.stroke(); ctx.restore();
}

// ---------- keyboard and gamepad ----------
// the ring starts on the screen's main button (Create, Join's OK, Start, Back to menu…); the arrows move it through the buttons in reading order
function moveFocus(d) {
  const list = own();
  if (!list.length) return;
  let at = st().focus;
  if (at === null) { at = list.findIndex(b => b.main); if (at < 0) at = 0; if (!st().ring) { st().ring = true; st().focus = at; return; } }
  st().focus = (at + d + list.length) % list.length;
  st().ring = true;
}
function pressFocus() {
  const list = own();
  if (!list.length) return false;
  let b = st().ring && st().focus !== null ? list[Math.min(list.length - 1, st().focus)] : list.find(q => q.main);
  if (!b) b = list[0];
  b.act();
  return true;
}
export function onlineKey(code) {
  if (code === "ArrowRight" || code === "ArrowDown") moveFocus(1);
  else if (code === "ArrowLeft" || code === "ArrowUp") moveFocus(-1);
  else if (code === "Enter" || code === "NumpadEnter" || code === "Space") return pressFocus();
  return false;
}
export function onlinePad(b) {
  if (b === 15 || b === 13) moveFocus(1);
  else if (b === 14 || b === 12) moveFocus(-1);
  else if (b === 0 || b === 9) return pressFocus();
  else if (b === 1) onlineBack();
  return false;
}
