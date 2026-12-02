// SPEC-075 AC 3–6 / 11 (the approved mock-up, board 2): the Settings screen, mode "settings", drawn on the canvas in the paper style of the lobby and the level picker (one paper card, drawCard through menuFrame) — a title
// row (◀ Home, the gear and "Settings", the version) and below it two bands: the "Game" box (Picture with its "Now: …" line, Music and Sounds side by side, Language: each a picture, a name and chips — the chosen one green
// with ✓, the others grey) and, under it, the "Full game" box (yellow: the crown, one line, an orange button; once owned a ✓ line and no button) and the "For grown-ups" box (the key, one line, a blue button → the gate → the
// grown-ups page). The mock-up has the two boxes in a column beside the Game box; on the card of the game (880 UI px, a phone 600 CSS px) four tier chips and the boxes do not fit side by side in every language, so they
// sit under it (SPEC-075 report); on a phone the two boxes are two paper buttons with their picture (the lines and names do not fit: the pictures say what a row is). A change applies and saves at once, nothing here
// asks the gate (only "For grown-ups" does). Every chip and button is made by btnlayout.js (rowButtons / fitButton / iconTab, the roles of SPEC-074); the keyboard and the gamepad move the ring of ui/ring.js over them
// (Enter / A press, Escape / B go home). Client module.
import { L, lang, LANGS } from "../../i18n.js";
import { qualityInfo, setQualityMode } from "../adaptive.js";
import { fullOwned } from "../entitlement.js";
import { buildVersion } from "../errors.js";
import { goBack, toggleMusic, toggleSound } from "../flow.js";
import { LOOK } from "../look.js";
import { setLang } from "../progress.js";
import { PHONE } from "../screen.js";
import { ui } from "../state.js";
import { drawArtFit } from "./artdraw.js";
import { btnWide, fitButton, iconTab, rowButtons } from "./btnlayout.js";
import { fillStroke, rr } from "./draw.js";
import { openFullCard, openGrownUps } from "./grownups.js";
import { btnGap, minPx, px as c } from "./layout.js";
import { menuFrame } from "./menu.js";
import { ringDraw, ringList, ringMove, ringTarget } from "./ring.js";
import { fitLine, fitText, lineAt, noteRows, rowsAt } from "./text.js";

const S = () => LOOK.SETTINGS_LOOK, M = () => LOOK.MENU_LOOK, st = () => ui.settings;
const num = key => c(PHONE && key in S().phone ? S().phone[key] : S()[key]);   // a number of SETTINGS_LOOK: the phone's (CSS px) or the computer's (UI px)
const minMain = () => (PHONE ? minPx("main") : S().minDesk), minHint = () => (PHONE ? minPx("hint") : S().minHintDesk);
const tierName = t => L()["quality" + t[0].toUpperCase() + t.slice(1)];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// a box of the screen: a rounded paper-white (or yellow) field with an outline → its inner box (the buttons and texts are laid out in it)
function box(r, bg) {
  rr(r.x, r.y, r.w, r.h, num("r")); fillStroke(bg, num("outline"), M().ink);
  const p = num("pad");
  return { x: r.x + p, y: r.y + p, w: r.w - 2 * p, h: r.h - 2 * p };
}
// a heading (or a title) — a fitted dark line of its own colour, left-aligned at x
const heading = ({ id, text, x, cy, w, color, size }) => lineAt(id, fitLine(text, size, minMain(), w), x, cy, color, { align: "left", plain: true });
// a tap hides the ring (the keys put it back: press below); every button of the screen goes through this
const off = fn => () => { st().ring = false; fn(); };
// a chip: its text with ✓ when chosen, green when chosen, else grey
const chip = (id, text, on, act) => ({ id, text: (on ? "✓ " : "") + text, color: on ? M().ok : M().icon, act: off(act), on });

// ---------- the title row ----------
function drawTitle(f) {
  const text = "◀ " + L().home, w = Math.min(btnWide(num("backW"), text, "normal", f.B), (f.X1 - f.X0) / 3), mid = (f.X0 + f.X1) / 2, ver = "v" + buildVersion();
  fitButton(f.X0, f.Y0, w, f.B, text, M().back, off(goBack), "normal").id = "settings:back";
  const free = f.X1 - f.X0 - 2 * (w + f.g), icon = num("iconTitle"), sp = c(8), t = fitLine(L().settings, num("title"), minMain(), free - icon - sp), tw = icon + sp + t.w, x0 = mid - tw / 2;
  drawArtFit("ui_gear", x0 + icon / 2, f.Y0 + f.B / 2, icon);
  lineAt("settings:title", t, x0 + icon + sp, f.Y0 + f.B / 2, M().ink, { align: "left", plain: true });
  const v = fitText(ver, f.X1, f.Y0 + f.B / 2, num("line"), w, "right", S().soft, 700, minHint());
  ui.hudRects.push({ id: "settings:version", x: f.X1 - w, y: f.Y0, w, h: f.B, text: ver, size: v });
}

// ---------- the "Game" box ----------
// the settings: key, picture, name, chips
function gameRows() {
  const q = qualityInfo();
  const pair = (key, now, set) => [[L().on, now, () => set(true)], [L().off, !now, () => set(false)]].map(([t, on, act], i) => chip(`settings:${key}:${i ? "off" : "on"}`, t, on, act));
  return {
    quality: { key: "quality", pic: "ui_eyes", name: L().settingsPicture, chips: ["auto", "high", "medium", "low"].map(m => chip("settings:quality:" + m, tierName(m), q.mode === m, () => setQualityMode(m))) },
    music: { key: "music", pic: ui.music ? "ui_music_on" : "ui_music_off", name: L().settingsMusic, chips: pair("music", ui.music, on => { if (ui.music !== on) toggleMusic(); }) },
    sounds: { key: "sounds", pic: ui.sfx ? "ui_sound_on" : "ui_sound_off", name: L().settingsSounds, chips: pair("sounds", ui.sfx, on => { if (ui.sfx !== on) toggleSound(); }) },
    lang: { key: "lang", pic: "ui_globe", name: L().settingsLanguage, chips: LANGS.map(l => chip("settings:lang:" + l, l.toUpperCase(), l === lang, () => setLang(l))) }
  };
}
// one setting in the room `cell` ({ x, y, w }): its picture, on a computer its name, and the chips side by side (each as wide as the room allows, at most chipMax) at the left of the rest
function drawCell(row, cell, f) {
  const icon = num("icon"), nameW = PHONE ? 0 : num("nameW"), nameX = cell.x + icon + c(6), chipsX = nameX + (nameW ? nameW + c(6) : 0), g = btnGap();
  drawArtFit(row.pic, cell.x + icon / 2, cell.y + f.B / 2, icon);
  if (nameW) {
    const sz = fitText(row.name, nameX, cell.y + f.B / 2, num("name"), nameW, "left", M().ink, 900, minMain());
    ui.hudRects.push({ id: "settings:name:" + row.key, x: nameX, y: cell.y + f.B / 2 - sz * 0.6, w: nameW, h: sz * 1.2, text: row.name, size: sz });
  }
  const n = row.chips.length, cw = Math.min(num("chipMax"), (cell.x + cell.w - chipsX - (n - 1) * g) / n);
  rowButtons({ x: chipsX, y: cell.y, w: n * cw + (n - 1) * g }, row.chips.map(q => ({ ...q, pref: cw })), { role: "small", h: f.B, oneRow: true });
}
function drawGame(r, f) {
  const inner = box(r, S().game.bg), head = PHONE ? 0 : num("head") * 1.3, lineH = num("line") * 1.3 + c(4), rows = gameRows(), q = qualityInfo();
  if (head) heading({ id: "settings:gameTitle", text: L().settingsGame, x: inner.x, cy: inner.y + head / 2, w: inner.w, color: S().game.ink, size: num("head") });
  const free = inner.h - head - 3 * f.B - lineH, gap = clamp(free / 3, c(2), num("rowGap") * 3), pair = (inner.w - btnGap() * 2) / 2;
  let y = inner.y + head + Math.max(0, free - 3 * gap) / 2 + gap / 2;
  drawCell(rows.quality, { x: inner.x, y, w: inner.w }, f);
  y += f.B;
  const now = L().qualityNow(tierName(q.tier), q.mode === "auto" && q.tier !== "high");   // "Now: Medium · simplified for smooth play" (auto below high), under the picture row
  const z = fitText(now, inner.x, y + lineH - num("line") * 0.65, num("line"), inner.w, "left", S().soft, 700, minHint());
  ui.hudRects.push({ id: "settings:now", x: inner.x, y, w: inner.w, h: lineH, text: now, size: z });
  y += lineH + gap;
  drawCell(rows.music, { x: inner.x, y, w: pair }, f);
  drawCell(rows.sounds, { x: inner.x + pair + btnGap() * 2, y, w: pair }, f);
  y += f.B + gap;
  drawCell(rows.lang, { x: inner.x, y, w: inner.w }, f);
  return rows;
}

// ---------- the Full game and For grown-ups boxes ----------
// a box (o: key, pic, title, text, ink, bg) with a picture and a heading in its first row, one line of words under it (up to two rows) → its inner box (its button goes on the bottom row)
function infoBox(r, o) {
  const inner = box(r, o.bg), icon = num("iconBig"), sp = c(8), rowH = Math.max(icon, num("head") * 1.3);
  drawArtFit(o.pic, inner.x + icon / 2, inner.y + rowH / 2, icon);
  heading({ id: `settings:${o.key}Title`, text: o.title, x: inner.x + icon + sp, cy: inner.y + rowH / 2, w: inner.w - icon - sp, color: o.ink, size: num("head") });
  const b = noteRows(o.text, num("line"), minHint(), inner.w, 2);
  rowsAt(`settings:${o.key}Line`, { ...b, align: "left" }, inner.x, inner.y + rowH + c(4), M().ink, 700, o.text);
  return inner;
}
// the height the boxes need, so the Game box takes the rest: the first row, the line's rows, a button
const boxesNeed = (w, f, line) => 2 * num("pad") + Math.max(num("iconBig"), num("head") * 1.3) + c(4) + noteRows(line, num("line"), minHint(), w - 2 * num("pad"), 2).rows.length * num("line") * 1.2 + c(6) + f.B;
function drawBoxes(r, f, owned, line) {
  const w = (r.w - num("gap")) / 2, a = { x: r.x, y: r.y, w, h: r.h }, b = { x: r.x + w + num("gap"), y: r.y, w, h: r.h };
  const full = infoBox(a, { key: "full", pic: "ui_crown", title: L().fullGame, text: line, ink: S().full.ink, bg: S().full.bg });
  if (!owned) fitButton(full.x, full.y + full.h - f.B, full.w, f.B, L().settingsUnlock, M().shop, off(openFullCard), "normal").id = "settings:full";
  const grown = infoBox(b, { key: "grown", pic: "ui_key", title: L().forGrownUps, text: L().settingsGrownLine, ink: S().grown.ink, bg: S().grown.bg });
  fitButton(grown.x, grown.y + grown.h - f.B, grown.w, f.B, L().settingsOpen, M().blue, off(openGrownUps), "normal").id = "settings:grown";
}
// a phone: two paper buttons side by side, each with its picture (iconTab); owned: the Full game's is a ✓ line, not a button
function drawButtons(r, f, owned) {
  const w = (r.w - btnGap()) / 2, M0 = M();
  if (owned) {
    rr(r.x, r.y, w, f.B, num("r")); fillStroke(S().full.bg, num("outline"), M0.ink);
    const text = "✓ " + L().fullGame, sz = fitText(text, r.x + w / 2, r.y + f.B / 2, num("name"), w - 2 * c(8), "center", S().full.ink, 900, minMain());
    ui.hudRects.push({ id: "settings:fullLine", x: r.x, y: r.y, w, h: f.B, text, size: sz });
  } else iconTab(r.x, r.y, w, f.B, { icon: "ui_crown", text: L().fullGame, full: L().fullGame, color: M0.shop, act: off(openFullCard), id: "settings:full" }, "normal");
  iconTab(r.x + w + btnGap(), r.y, w, f.B, { icon: "ui_key", text: L().forGrownUps, full: L().forGrownUps, color: M0.blue, act: off(openGrownUps), id: "settings:grown" }, "normal");
}

// ---------- the screen ----------
export function drawSettings() {
  const f = menuFrame(), gap = num("gap"), top = f.Y0 + f.B + gap, W = f.X1 - f.X0, H = f.Y1 - top, owned = fullOwned();
  drawTitle(f);
  const line = owned ? L().fullGameOwned : L().settingsFullLine, bandH = PHONE ? f.B : Math.min(boxesNeed((W - gap) / 2, f, line), H / 2);
  const rows = drawGame({ x: f.X0, y: top, w: W, h: H - bandH - gap }, f);
  const band = { x: f.X0, y: f.Y1 - bandH, w: W, h: bandH };
  if (PHONE) drawButtons(band, f, owned); else drawBoxes(band, f, owned, line);
  const list = ringList("settings:");
  if (st().pick) pickRow(list);
  ringDraw(st(), list);
  ui.settingsInfo = { rows: Object.values(rows).map(r => ({ key: r.key, chosen: r.chips.filter(q => q.on).map(q => q.id) })), owned, ring: st().ring, focus: st().focus, version: buildVersion() };
}
// the ring starts on the chosen chip of the row the note's tap named (ui.settings.pick, "picture": the quality row)
function pickRow(list) {
  const key = st().pick === "picture" ? "quality" : st().pick;
  const at = list.findIndex(b => b.id.startsWith(`settings:${key}:`) && b.on);
  st().pick = null;
  if (at >= 0) Object.assign(st(), { focus: at, ring: true });
}

// ---------- keyboard and gamepad ----------
// the ring (ui/ring.js): the arrows / the D-pad move it, Enter / Space / A press the ringed button — it stays where it is, so a keyboard player goes on to the next choice
function press() {
  const b = ringTarget(st(), ringList("settings:"));
  if (!b) return false;
  const { focus, ring } = st();
  b.act();
  Object.assign(st(), { focus, ring });   // (the tap's act hid the ring)
  return true;
}
const move = d => ringMove(st(), ringList("settings:"), d);
export function settingsKey(code) {
  if (code === "ArrowRight" || code === "ArrowDown") move(1);
  else if (code === "ArrowLeft" || code === "ArrowUp") move(-1);
  else if (code === "Enter" || code === "NumpadEnter" || code === "Space") return press();
  return false;
}
export function settingsPad(b) {
  if (b === 15 || b === 13) move(1);
  else if (b === 14 || b === 12) move(-1);
  else if (b === 0 || b === 9) return press();
  else if (b === 1) goBack();
  return false;
}
