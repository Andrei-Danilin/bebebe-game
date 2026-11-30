// SPEC-013 AC 13 / 15 / 16 (client): the online screens, one mode ("online") with these views — entry (Create room · Join), joining (the code typed in the
// name-input overlay), connecting, lobby (two pages: the big code, five kid slots and your picked name · the host's map with the share of the coins; Lock, Remove, Start, Share behind the
// parents' gate, Leave), playing (a placeholder until step 5), and the plain screens for an error or being removed, each with "Back to menu".
// Keyboard, gamepad and touch: every button is reachable — ◀ ▶ ▲ ▼ / the D-pad move a ring over the buttons, Enter / A press the ring (or the main button of the
// screen), Escape / B go back. What each view decides is online/lobby.js's; the connection is online/net.js's. Client module.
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
import { mode, ui } from "../state.js";
import { fitButton, rowsAt } from "./buttons.js";
import { drawHostMap, hostMapGeom, textRows, worldChip } from "./online-map.js";
import { beginSlotFrame, drawFace, drawSlot, freeSlotPics, slotGeom, slotName, slotNameMin } from "./online-slots.js";
import { fillStroke, regButton, rr, tagFit } from "./draw.js";
import { parentGate } from "./grownups.js";
import { cpx, hudFont, menuFrameGeom, minPx, phoneFrameGeom } from "./layout.js";
import { menuFrame, phoneFrame } from "./menu.js";
import { fitText, fz, label, noteRows, noteText, pWrap, scaledW } from "./text.js";
import { textW } from "./measure.js";

const O = () => LOOK.ONLINE_UI, M = () => LOOK.MENU_LOOK;
const c = n => (PHONE ? cpx(n) : n);
const minMain = () => (PHONE ? minPx("main") : O().minMainDesk);
const minHint = () => (PHONE ? minPx("hint") : O().minHintDesk);   // the smaller text (kid names on the cards, the captions) may go down to the phone hint size
const st = () => ui.online;

// SPEC-050 AC 7 (called by screens.js over the win screen of a friend while ui.onlineNext is set, online/play.js): the card "{name} started the next level!", the countdown ("Joining in 5…") and the
// buttons Join (goes in now) and Leave (leaves the room). The win screen below is dimmed and not pressable (the caller empties the buttons)
// the card's width, padding and the text's size and height (the tests measure a name in it: __bb.nameLayout("next"))
function nextGeom() {
  const K = O().nextCard, tSize = c(PHONE ? K.phoneText : K.text);
  return { w: Math.min(UW - 2 * c(K.margin), c(PHONE ? K.phoneW : K.w)), pad: c(K.pad), tSize, textH: 2 * tSize * 1.2 };
}
export function drawNextStarted() {
  const n = ui.onlineNext, K = O().nextCard;
  if (!n) return;
  const { w, pad, tSize, textH } = nextGeom(), g = c(K.gap), B = c(PHONE ? K.phoneBtn : K.btn), cSize = c(PHONE ? K.phoneCount : K.count), countH = cSize * 1.3;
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
    lobby.stepFromRoom(prev, next);   // SPEC-063: first, the owner's step (a new owner stands on the step his friends saw; a level that ended puts the room back to step 1; a lost setStep is told again)
    const c = lobby.presenceChanges(prev, next);
    if (c.joined) playSound("join", { other: true });
    if (c.left) playSound("leave", { other: true });
    if (lobby.friends().length) hideCard("nobodyHere");   // SPEC-063 AC 3: a friend joined while the "Nobody has joined yet" card was open: it closes, the owner stays on step 2 with him in a slot
  };
  hooks.left = () => { freeSlotPics(); hideCard("nobodyHere"); hideCard("leaveRoom"); };   // SPEC-063 AC 8b: the room is left — the heroes' pictures of the slots are let go, and a question about the room is no more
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
  Object.assign(st(), { joining: false, focus: null, ring: false, code: "", toast: null });
  lobby.resetStep();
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
  // SPEC-063 AC 5: in the room Back goes one step back — 2 → 1 → the question "Leave the room?" (a friend has one step: the question)
  if (v === "lobby") { if (lobby.isOwner() && lobby.step() === "waiting") lobby.setStep("choosing"); else askLeaveRoom(); return; }
  if (v !== "entry") leaveRoom();
  setMode("home");
}

// "Leave the room?" over the level or the lobby (a card: Yes / No; Enter and the pad press the highlighted button like on the other cards; Escape and B are No). Yes frees the kid's slot (a bot plays it) and goes home
function askLeaveRoom() {
  if (document.getElementById("leaveRoom")) return;
  showCard("leaveRoom", L().leaveRoomAsk, [[L().yes, () => { hideCard("leaveRoom"); leaveRoom(); if (ui.onlineStop) ui.onlineStop(); setMode("home"); }], [L().no, () => hideCard("leaveRoom")]]);
  const no = document.querySelectorAll("#leaveRoom button")[1];
  if (no) /** @type {HTMLElement} */ (no).dataset.back = "1";
}
const askLeaveLevel = askLeaveRoom;
// the ping in the corner of an online level (the badge of the online HUD), and the toast of a result kept for a kid who was away (SPEC-046: "from the level you missed: +N")
export function drawOnlineBadge() {
  const t = st().toast;
  if (t && ui.T - t.t < O().toast) {
    const w = c(PHONE ? O().phoneToastW : O().toastW), h = c(PHONE ? O().phoneBadgeH + 8 : O().badgeH + 10), x = (UW - w) / 2, y = c(O().badgeX) + c(PHONE ? 4 : 8);
    pillAt({ x, y, w: Math.min(w, UW - 2 * c(O().badgeX)), h }, t.text, "online:toast", O().banner);   // SPEC-063 AC 8a: a long toast with a two-word name wraps on two rows instead of shrinking below the floor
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

// ---------- the lobby: the room's steps (SPEC-063) ----------
// The owner goes through two steps — 1 "Choose a level" (the host's map and the share of the coins; Invite friends →, or Start when friends are in the room already) and 2 "Waiting for friends"
// (the code, big; Share; the five slots; the level's card; Lock, Change level, Start) — a friend has the waiting screen only (the same layout, no Start / Lock / Remove / Change level). What is
// on which step is decided by online/lobby.js (`step`, `friends`); this file draws it. The reconnecting pill and the short toast go in the spot the view keeps free for them ({ x, y, w, h }).
const R = () => O().room;
const rgap = () => c(PHONE ? R().phoneRowGap : R().rowGap);
// a pill with a text in at most two rows (a toast with two kids' names in it wraps instead of shrinking below the floor): the pill grows down from the spot's top when it needs two rows
function pillAt(r, text, id, color, size = c(PHONE ? O().phoneText : O().text - 2)) {
  const b = noteRows(text, size, minMain(), r.w - c(10), 2, {}), h = Math.max(r.h, b.rows.length * b.sz * 1.2 + c(PHONE ? 4 : 8));
  rr(r.x, r.y, r.w, h, Math.min(h / 2, c(18))); fillStroke(color, c(2), M().ink);
  const lh = b.sz * 1.2;
  rowsAt(id, b, r.x + r.w / 2, r.y + (h - b.rows.length * lh) / 2, O().ink);
  if (PHONE) noteText("main", b.sz);
}
function banner(spots) {
  // SPEC-014 AC 4: a drop while this device is online is the server's (a deploy restarts the Rooms): "The server is updating, back in a moment" — only an offline device says plain "Reconnecting…"
  if (net.status === "reconnecting" && spots.banner) pillAt(spots.banner, "📶 " + (navigator.onLine === false ? L().reconnecting : L().serverRestart), "online:banner", O().banner);
  const t = st().toast;
  if (net.status !== "reconnecting" && t && ui.T - t.t < O().toast && spots.toast) pillAt(spots.toast, t.text, "online:toast", O().banner);
}
const toasting = () => !!(st().toast && ui.T - st().toast.t < O().toast);
// a lobby spot that is kept free for the pill: while one is up the texts of that spot are not drawn
const pillUp = () => net.status === "reconnecting" || toasting();

// the room code, big, and Share: [the step's title and the ping | the code | Share]
function codeRow(f, y, h, title, big) {
  const W = f.X1 - f.X0, g = f.g, B = f.B, code = net.code || "";
  const shareText = "🔗 " + L().shareRoom, shareSize = c(PHONE ? O().phoneBtn : O().btn - 2);
  const shareW = Math.min(W * 0.36, Math.max(c(PHONE ? 140 : 170), need(shareText, shareSize))), capW = Math.min(W * R().titleW, Math.max(c(PHONE ? 130 : 170), need(title, c(PHONE ? O().phoneText : O().text))));
  const ping = net.ping !== null && net.status !== "reconnecting", capH = ping ? h / 2 : h, tsz = c(PHONE ? O().phoneText : O().text);
  const ts = fitText(title, f.X0 + capW / 2, y + capH / 2, tsz, capW, "center", M().ink, 900, minMain());
  rect("online:title", f.X0, y, capW, capH, title, { size: ts });
  if (ping) {
    const ptxt = L().pingMs(net.ping), psz = fitText(ptxt, f.X0 + capW / 2, y + capH * 1.5, c(PHONE ? O().phoneText : O().text - 2), capW, "center", O().soft, 800, minMain());
    rect("online:ping", f.X0, y + capH, capW, h - capH, ptxt, { size: psz });
  }
  const codeW = W - capW - shareW - 2 * g;
  const cs = fitText(code.split("").join(PHONE ? " " : "  "), f.X0 + capW + g + codeW / 2, y + h / 2 + 1, c(big), codeW, "center", M().ink, 900, minMain());
  rect("online:code", f.X0 + capW + g, y, codeW, h, code, { size: cs });
  mk("online:share", f.X1 - shareW, y + (h - B) / 2, shareW, B, shareText, M().friends, () => parentGate(doShare), { size: shareSize });
}
// the small card of the level the room will play: its world's picture, "Level 3", the share of the coins (the same for the owner and for his friends)
function levelChip(r) {
  const ch = lobby.chosen(), pct = lobby.sharePct(), pad = c(R().chipPad), pic = r.h * R().chipPic;
  rr(r.x, r.y, r.w, r.h, r.h * 0.3); fillStroke(O().pill, c(2), M().ink);
  worldChip(ch.world, r.x + pad, r.y + (r.h - pic) / 2, pic, { open: true }, false);
  const tx = r.x + pad * 2 + pic, tw = r.x + r.w - pad - tx, sz = c(PHONE ? O().phoneText - 2 : O().text - 4), lh = r.h / 2;
  const t1 = `${L().rLevel} ${ch.n}`, t2 = `🪙 ${pct}%`;
  const s1 = fitText(t1, tx + tw / 2, r.y + lh / 2 + 1, sz, tw, "center", O().ink, 900, minHint()), s2 = fitText(t2, tx + tw / 2, r.y + lh * 1.5, sz, tw, "center", O().soft, 800, minHint());
  rect("online:levelCard", r.x, r.y, r.w, r.h, t1 + " " + t2, { size: Math.min(s1, s2), world: ch.world, n: ch.n, pct });
}
// the name picker: 🎲 ◀ adjective ▶ ◀ animal ▶ (a kid changes his picked name here, the room tells the others at once)
function nameRow(f, y) {
  const W = f.X1 - f.X0, g = f.g, B = f.B, nm = lobby.shownName(), a = B, cols = spread(f.X0, W, g, [a, a, null, a, a, null, a]), ph = c(PHONE ? O().phonePillH : O().pillH);
  mk("online:name:dice", cols[0].x, y, a, B, "🎲", M().dice, lobby.diceName, { size: c(PHONE ? O().phoneDiceSize : O().diceSize) });
  mk("online:adj:prev", cols[1].x, y, a, B, "◀", M().icon, () => lobby.cycleName("adj", -1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  pill(cols[2].x, y + (B - ph) / 2, cols[2].w, ph, lobby.namePartText("adj", nm), "online:namepart:adj");
  mk("online:adj:next", cols[3].x, y, a, B, "▶", M().icon, () => lobby.cycleName("adj", 1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  mk("online:animal:prev", cols[4].x, y, a, B, "◀", M().icon, () => lobby.cycleName("animal", -1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
  pill(cols[5].x, y + (B - ph) / 2, cols[5].w, ph, lobby.namePartText("animal", nm), "online:namepart:animal");
  mk("online:animal:next", cols[6].x, y, a, B, "▶", M().icon, () => lobby.cycleName("animal", 1), { size: c(PHONE ? O().phoneArrowSize : O().arrowSize) });
}
// the five kids: a card each (picture area + name band, online-slots.js); the owner has a ✕ Remove on a friend's card
const slotCols = f => { const sg = c(O().cardGap), cw = (f.X1 - f.X0 - sg * 4) / 5; return { sg, cw }; };
function slotsRow(f, y, h, owner) {
  const { sg, cw } = slotCols(f);
  lobby.slotsView().forEach((s, i) => {
    const geo = slotGeom(f.X0 + i * (cw + sg), y, cw, h, owner);
    drawSlot(s, geo);
    if (owner && s.kind === "human" && !s.you && geo.remove) mk("online:remove:" + s.i, geo.remove.x, geo.remove.y, geo.remove.w, geo.remove.h, "✕", lobby.live() ? M().back : O().disabled, () => lobby.removeKid(s.i), { size: c(PHONE ? O().phoneBtn + 2 : O().btn - 2) });
  });
}
// the rows of the waiting screen, top to bottom (the code row, the level chip and the grown-ups' line, the slots, the name picker, the last row): the slots get what the others leave (a phone's frame is short)
export function waitGeom(f) {
  const B = f.B, codeH = c(PHONE ? R().phoneCodeH : R().codeH), chipH = c(PHONE ? R().phoneChipH : R().chipH), rg = rgap(), gaps = [rg / 2, rg, rg, f.g];   // the last gap is between buttons: no closer than the buttons' gap
  const sum = gaps.reduce((a, v) => a + v, 0), avail = f.Y1 - f.Y0 - 2 * B - codeH - chipH - sum;
  const cap = c(PHONE ? 200 : 230), slotsH = Math.min(avail, cap), extra = Math.min(c(16), (avail - slotsH) / 3);   // a tall frame: the slots stop at the cap and the rows get more air, the rest is left over top and bottom
  const gs = gaps.map((v, i) => (i === 3 ? v : v + extra)), top = f.Y0 + (avail - slotsH - 3 * extra) / 2;
  const codeY = top, chipY = codeY + codeH + gs[0], slotsY = chipY + chipH + gs[1], nameY = slotsY + slotsH + gs[2];
  return { codeY, codeH, chipY, chipH, slotsY, slotsH, nameY, bottomY: f.Y1 - B };
}
// the share row under the host's map: "Coins for friends: 50 %" with − and + (the owner's step 1; a friend reads the share on the level's card)
function shareRow(r) {
  const B = r.h, g = r.g, pct = lobby.sharePct(), w = Math.min(r.w, c(O().shareMax)), x = r.x + (r.w - w) / 2, sz = c(PHONE ? O().phoneArrowSize + 4 : O().arrowSize + 4), off = O().disabled;
  mk("online:share:minus", x, r.y, B, B, "−", pct <= 0 || !lobby.live() ? off : M().icon, () => lobby.stepShare(-1), { size: sz });
  mk("online:share:plus", x + w - B, r.y, B, B, "+", pct >= 100 || !lobby.live() ? off : M().icon, () => lobby.stepShare(1), { size: sz });
  const text = `${L().shareLabel}: ${pct} %`, px = x + B + g, pw = w - 2 * B - 2 * g, f2 = fitText(text, px + pw / 2, r.y + r.h / 2 + 1, c(PHONE ? O().phoneText + 2 : O().text + 2), pw, "center", M().ink, 900, minMain());
  rect("online:sharePct", px, r.y, pw, r.h, text, { size: f2, pct });
}
// SPEC-063 AC 8a (the tests, __bb.nameLayout): where a name goes — in a slot of the waiting screen (the owner's view: the strip for ✕ is kept), over a head in the level (a player's own tag, another kid's), in a toast
// (the lobby's and the level's). The same functions the drawing calls, on the geometry of this screen size; `fit: false` = it does not fit even at the floor, `min` = that floor, `rows` = how it is written
export function nameLayout(kind, text) {
  const f = PHONE ? phoneFrameGeom() : menuFrameGeom(), W = f.X1 - f.X0, rows = (b, maxW, max = 2) => ({ rows: b.rows, sz: b.sz, fit: b.fit && b.rows.length <= max, min: minMain(), box: { w: b.w, maxW } });
  if (kind === "slot") {
    const G = waitGeom(f), { cw } = slotCols(f), geo = slotGeom(0, G.slotsY, cw, G.slotsH, true), b = slotName(text, geo);
    return { rows: b.rows, sz: b.sz, fit: b.fit, min: slotNameMin(), box: { w: b.w, maxW: geo.band.w }, name: { x: geo.band.x, y: geo.band.y, w: geo.band.w, h: geo.band.h }, pic: geo.pic };
  }
  if (kind === "tag" || kind === "bot" || kind === "home") {   // a player's own tag, another kid's, and the "🏠 name" of a kid at home (the 🏠 is in front of the first row)
    const own = kind === "tag", size = own ? (PHONE ? Math.max(LOOK.NAME_TAG.size, minPx("main")) : LOOK.NAME_TAG.size) : fz(kind === "home" ? 10 : 11, "hint"), b = tagFit(text, size, own ? "main" : "hint", kind === "home" ? "🏠 " : "");
    return { rows: b.rows, sz: b.sz, fit: b.fit, min: PHONE ? minPx(own ? "main" : "hint") : LOOK.NAME_TAG.minDesk, box: { w: b.w, maxW: b.maxW } };
  }
  const toastSize = c(PHONE ? O().phoneText : O().text - 2);
  if (kind === "toast") return rows(noteRows(text, toastSize, minMain(), W - c(10), 2, {}), W - c(10));                    // step 1: the pill takes the title row (and grows down over the gap when it needs two rows)
  if (kind === "toastWait") return rows(noteRows(text, toastSize, minMain(), W - c(10), 2, {}), W - c(10));              // the waiting screen: the whole row under the code
  if (kind === "toastLevel") { const w = Math.min(c(PHONE ? O().phoneToastW : O().toastW), UW - 2 * c(O().badgeX)) - c(10); return rows(noteRows(text, toastSize, minMain(), w, 2, {}), w); }
  if (kind === "next") { const K = nextGeom(); return rows(noteRows(text, K.tSize, minMain(), K.w - 2 * K.pad, 2, { maxH: K.textH }), K.w - 2 * K.pad); }
  if (kind === "wait") { const w = waitLine(f).w; return rows(noteRows(text, c(PHONE ? O().phoneText + 1 : O().text + 2), minMain(), w, 2, { maxH: f.B }), w); }
  throw new Error("nameLayout: no such kind " + kind);
}
// where a friend's line about the owner goes: beside Leave in the last row
const leaveWidth = (f, bsz) => Math.max(c(PHONE ? 90 : 160), need("◀ " + L().leaveRoom, bsz));
function waitLine(f) { const bsz = PHONE ? minMain() : O().btn - 2, x = f.X0 + leaveWidth(f, bsz) + f.g; return { x, w: f.X1 - x }; }
// step 1's title row: the title (left) and the small code (right)
function chooseGeom(f) {
  const W = f.X1 - f.X0, th = c(PHONE ? O().phoneTitle * 1.3 : O().title * 1.3), cw = Math.min(W * 0.4, c(PHONE ? 170 : 220));
  return { th, title: { x: f.X0, y: f.Y0, w: W - cw - f.g, h: th }, code: { x: f.X1 - cw, y: f.Y0, w: cw, h: th } };
}
// the waiting screen: the owner on step 2 and a friend (who has no Start, Lock, Remove or Change level)
function drawWait(f) {
  const owner = lobby.isOwner(), G = waitGeom(f), W = f.X1 - f.X0, g = f.g, B = f.B, bsz = PHONE ? minMain() : O().btn - 2;   // (the last row has four buttons: a phone writes them at the main text floor)
  codeRow(f, G.codeY, G.codeH, L().stepWait, PHONE ? R().phoneBigCode : R().bigCode);
  const spot = { x: f.X0, y: G.chipY, w: W, h: G.chipH };
  if (!pillUp()) {
    const chipW = c(PHONE ? R().phoneChipW : R().chipW);
    levelChip({ x: f.X0, y: G.chipY, w: chipW, h: G.chipH });
    const hx = f.X0 + chipW + g, hw = f.X1 - hx;
    if (owner) textRows("online:hint", L().tellFriend, hx, G.chipY, hw, G.chipH, c(PHONE ? O().phoneText : O().text - 2), 800, O().soft);
  }
  slotsRow(f, G.slotsY, G.slotsH, owner);
  nameRow(f, G.nameY);
  // the last row: Leave · Lock · Change level · Start (owner); a friend has the line about the owner beside Leave
  const y = G.bottomY, startText = "▶ " + L().startLevel, leaveText = "◀ " + L().leaveRoom, changeText = "✏ " + L().changeLevel;
  let leaveW = leaveWidth(f, bsz), lockW = 0, changeW = 0, startW = 0, lockText = "", changeRows = [changeText], lockRows = [""];
  if (owner) {
    lockText = lobby.locked() ? "🔓 " + L().unlockRoom : "🔒 " + L().lockRoom;
    lockW = Math.max(need("🔓 " + L().unlockRoom, bsz), need("🔒 " + L().lockRoom, bsz), c(PHONE ? 90 : 200));
    changeW = Math.max(need(changeText, bsz), c(PHONE ? 90 : 180));
    startW = Math.max(need(startText, bsz + c(PHONE ? 0 : 3)), c(PHONE ? 100 : 200));
    let over = leaveW + lockW + changeW + startW + 3 * g - W;
    const two = text => { const i = text.lastIndexOf(" "); return [text.slice(0, i), text.slice(i + 1)]; };   // (a long label goes on two rows, its last word below, before anything is squeezed; the icon stays with the first word)
    if (over > 0 && changeText.includes(" ")) {
      changeRows = two(changeText);
      changeW = Math.max(need(changeRows[0], bsz), need(changeRows[1], bsz));
      over = leaveW + lockW + changeW + startW + 3 * g - W;
    }
    if (over > 0 && lockText.split(" ").length > 1) {
      lockRows = two(lockText);
      lockW = Math.max(...["🔓 " + L().unlockRoom, "🔒 " + L().lockRoom].flatMap(t => two(t).map(r => need(r, bsz))));
      over = leaveW + lockW + changeW + startW + 3 * g - W;
    }
    if (over > 0) { const k = (leaveW + lockW + changeW + startW - over) / (leaveW + lockW + changeW + startW); leaveW *= k; lockW *= k; changeW *= k; startW *= k; }
  }
  mk("online:leave", f.X0, y, leaveW, B, leaveText, M().back, askLeaveRoom, { size: bsz });
  if (owner) {
    // a button whose label is on two rows is made with no one-line label, the rows are written over it (its text for the tests stays the whole label)
    const rowsBtn = (id, bx, bw, rowsOf, whole, color, act) => {
      const b = mk(id, bx, y, bw, B, rowsOf.length === 1 ? whole : "", color, act, { size: bsz });
      if (rowsOf.length === 2) {
        let sz = bsz;   // (the rows shrink to the button's width, down to the floor, as a one-line label does)
        for (; sz > minMain(); sz = Math.max(minMain(), sz - 0.5)) { ctx.font = hudFont(sz); if (Math.max(...rowsOf.map(scaledW)) <= bw - c(14)) break; }
        const lh = sz * 1.15;
        rowsOf.forEach((r, i) => label(r, bx + bw / 2, y + B / 2 + (i - 0.5) * lh + 1, sz, "#fff"));
        if (PHONE) noteText("main", sz);
        b.text = whole; b.textW = Math.max(...rowsOf.map(r => textW(r)));
      }
    };
    rowsBtn("online:lock", f.X0 + leaveW + g, lockW, lockRows.length === 2 ? lockRows : [lockText], lockText, !lobby.live() ? O().disabled : lobby.locked() ? M().ok : M().shop, lobby.toggleLock);
    rowsBtn("online:changeLevel", f.X0 + leaveW + lockW + 2 * g, changeW, changeRows, changeText, lobby.live() ? M().icon : O().disabled, () => lobby.setStep("choosing"));
    mk("online:start", f.X1 - startW, y, startW, B, startText, lobby.live() ? M().play : O().disabled, pressStart, { size: bsz + c(PHONE ? 0 : 3), main: true });
  } else {
    const w = lobby.ownerName(), text = (lobby.step() === "choosing" ? L().ownerChoosing(w) : L().waitOwner(w)) + (lobby.locked() ? "  🔒" : ""), L2 = waitLine(f);
    textRows("online:wait", text, L2.x, y, L2.w, B, c(PHONE ? O().phoneText + 1 : O().text + 2), 800, M().ink);
  }
  banner({ banner: spot, toast: spot });
}
// step 1 (the owner): the host's map and the share of the coins, the room's code in a small line at the top; no Start until friends are in the room (Invite friends →)
function drawChoose(f) {
  const g = f.g, B = f.B, bsz = c(PHONE ? O().phoneBtn : O().btn - 2), T = chooseGeom(f), th = T.th, tw = T.title.w, cw = T.code.w, code = L().roomLine(net.code || "");
  if (!pillUp()) {   // (a toast or the reconnecting pill takes the whole title row for itself)
    const ts = fitText(L().stepChoose, f.X0, f.Y0 + th / 2, c(PHONE ? O().phoneTitle : O().title), tw, "left", M().ink, 900, minMain());
    rect("online:title", f.X0, f.Y0, tw, th, L().stepChoose, { size: ts });
    const cs = fitText(code, f.X1, f.Y0 + th / 2, c(PHONE ? R().phoneSmallCode : R().smallCode), cw, "right", O().soft, 800, minMain());
    rect("online:codeSmall", f.X1 - cw, f.Y0, cw, th, code, { size: cs, code: net.code });
  }
  const y0 = f.Y0 + th + g, y1 = f.Y1 - B - g, G = hostMapGeom(f, y0, y1);
  drawHostMap(G, { title: L().hostMap(lobby.ownerName()), titleOpen: !pillUp(), tapLocked: () => { st().toast = { text: L().onlineNotice.levelLocked, t: ui.T }; } });
  shareRow(G.row);
  // the last row: Leave, and the main button — Invite friends →, or Start when friends are here already (their faces beside it, a button to step 2)
  const y = f.Y1 - B, leaveText = "◀ " + L().leaveRoom, friends = lobby.friends(), mainText = friends.length ? "▶ " + L().startLevel : L().inviteFriends + " →";
  const leaveW = Math.max(c(PHONE ? 100 : 160), need(leaveText, bsz)), mainW = Math.max(need(mainText, bsz + c(3)), c(PHONE ? 180 : 260));
  mk("online:leave", f.X0, y, leaveW, B, leaveText, M().back, askLeaveRoom, { size: bsz });
  mk(friends.length ? "online:start" : "online:invite", f.X1 - mainW, y, mainW, B, mainText, lobby.live() ? M().play : O().disabled, friends.length ? lobby.start : () => lobby.setStep("waiting"), { size: bsz + c(3), main: true });
  if (friends.length) drawFaces(friends, f.X1 - mainW - g, y + B / 2, c(PHONE ? R().phoneFaces : R().faces), B);
  banner({ banner: { x: f.X0, y: f.Y0, w: f.X1 - f.X0, h: th }, toast: { x: f.X0, y: f.Y0, w: f.X1 - f.X0, h: th } });
}
// the friends who are in the room, as small faces to the left of xr (the last one nearest), at most R().facesMax
function drawFaces(friends, xr, cy, d, B) {
  const shown = friends.slice(0, R().facesMax), step = d * (1 - R().faceOverlap), w = d + (shown.length - 1) * step;
  shown.forEach((s, i) => drawFace(xr - d / 2 - (shown.length - 1 - i) * step, cy, d / 2, s.look));
  // the faces are a button too: back to step 2 (the code, Lock, Remove) — with friends in the room step 1 has no Invite, and that is the way to the waiting screen; its text is how many friends there are
  const bw = Math.max(w, c(PHONE ? 44 : 48)), bh = Math.max(d, B);
  regButton(xr - bw, cy - bh / 2, bw, bh, String(friends.length), () => { st().ring = false; lobby.setStep("waiting"); }, "online:faces", 0);
}
function drawLobby() {
  const f = frame();
  beginSlotFrame();
  ui.online.mapInfo = null;   // (only step 1 draws the map: drawHostMap writes it)
  if (lobby.isOwner() && lobby.step() === "choosing") drawChoose(f); else drawWait(f);
}

// the owner's Start: with nobody else in the room a card asks first — wait for friends (the default: Enter, A, Back) or play with bots
function pressStart() {
  if (!lobby.live()) return;   // (after a drop nothing is asked or sent: the pill says why)
  if (lobby.friends().length) { lobby.start(); return; }
  showCard("nobodyHere", L().nobodyAsk(net.code || ""), [[L().waitBtn, () => hideCard("nobodyHere")], [L().playBots, () => { if (!lobby.live()) return; hideCard("nobodyHere"); lobby.start(); }]]);   // (a press lost to a drop keeps the card open)
  const first = document.querySelector("#nobodyHere button");
  if (first) /** @type {HTMLElement} */ (first).dataset.back = "1";
}

// ---------- the frame ----------
export function drawOnline() {
  const v = onlineView();
  if (st().view !== v) { st().view = v; st().focus = null; st().ring = false; hideCard("nobodyHere"); if (v !== "lobby" && v !== "playing") hideCard("leaveRoom"); }   // (a card about the room goes with the screen it belonged to)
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
  const b = st().ring && st().focus !== null ? list[Math.min(list.length - 1, st().focus)] : list.find(q => q.main);
  if (!b) return false;   // (a friend's waiting screen has no main button: Enter without the ring does nothing)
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
