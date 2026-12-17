// SPEC-075 AC 7–10 (the approved mock-up, board 3): the grown-ups screen, mode "grownups" — reached from Settings → "For grown-ups" through the gate (ui/grownups.js openGrownUps; once asked, the actions inside pass at once),
// Back (Escape, pad B, the system Back) → Settings. The shared title row, box and heading (ui/panel.js) in three boxes side by side, each a short title, one line saying what it does (a computer) and the buttons at
// the bottom: "To another device" (blue: Copy code, Paste code), "Progress copies" (green and grey: Restore a copy, Reset progress, and Undo reset while the copy it made exists) and "This device" (grey: Privacy, SPEC-086; pink: Erase everything,
// which asks the gate again); under them "Who made the game" (SPEC-056) and one small line — the version, Error log, Network panel on / off. What needs a selectable text area or a question is a DOM card over this screen (ui/grownups.js: the code, the list of
// copies, the log, the reset and erase questions). Keyboard and gamepad: the ring of ui/ring.js. Client module.
import { L } from "../../i18n.js";
import { buildVersion } from "../errors.js";
import { goBack } from "../flow.js";
import { LOOK } from "../look.js";
import { net, setNetdebug } from "../online/net.js";
import { saveInfo } from "../save.js";
import { PHONE } from "../screen.js";
import { ui } from "../state.js";
import { fitButton, layoutRow } from "./btnlayout.js";
import { askErase, askReset, copyCode, parentGate, pasteCode, restoreAndClose, showCopies, showLog, showPrivacy } from "./grownups.js";
import { btnGap } from "./layout.js";
import { menuFrame } from "./menu.js";
import { box, drawTitle, headH, heading, lineH, M, minHint, num, pick } from "./panel.js";
import { ringDraw, ringHides, ringKey, ringList, ringPad } from "./ring.js";
import { fitLine, lineAt, noteRows, rowsAt } from "./text.js";

const ID = "grownups:", st = () => ui.grown, S = () => LOOK.SETTINGS_LOOK;
const hide = fn => ringHides(st(), fn);
const adult = fn => hide(() => parentGate(fn));   // an adult action: through the gate (which passes at once on this screen)

// a box (o: key, title, line, ink, bg, buttons [{ id, text, color, act }]): the title, the line (a computer), the buttons stacked at the bottom in reading order
function drawBox(r, f, o) {
  const inner = box(r, o.bg), g = btnGap();
  heading({ id: `${ID}${o.key}Title`, text: o.title, x: inner.x, cy: inner.y + headH() / 2, w: inner.w, color: o.ink, size: num("head") });
  if (!PHONE) rowsAt(`${ID}${o.key}Line`, { ...noteRows(o.line, num("line"), minHint(), inner.w, 4), align: "left" }, inner.x, inner.y + headH() + pick(S(), "lineGap"), M().ink, 700, o.line);
  let y = inner.y + inner.h - o.buttons.length * f.B - (o.buttons.length - 1) * g;
  for (const b of o.buttons) { fitButton(inner.x, y, inner.w, f.B, b.text, b.color, b.act, "normal").id = b.id; y += f.B + g; }
}

// SPEC-056 AC 14: "Who made the game" — its title, then the idea and the maker, one line each, centred in the strip above the small line (a joined line was cut in Russian on the small phones)
const CREDITS_LINES = ["creditsTitle", "creditsIdea", "creditsMade"];
function drawCredits(r) {
  const cx = r.x + r.w / 2, h = lineH();
  CREDITS_LINES.forEach((key, i) => lineAt(ID + key, fitLine(L()[key], num("line"), minHint(), r.w), cx, r.y + h * (i + 0.5), i ? M().note : M().ink, { plain: true }));
}

// the small line under the boxes: the version (a line, as wide as the room left) and the two links Error log and Network panel (buttons of the small role at the right)
function drawFooter(r, f) {
  const links = [{ id: "log", text: L().errorLog, color: M().icon, act: adult(showLog) }, { id: "net", text: net.netdebug ? L().netOn : L().netOff, color: M().icon, act: hide(() => setNetdebug(!net.netdebug)) }];
  const version = PHONE ? "v" + buildVersion() : `${L().version}: ${buildVersion()}`, [v, ...at] = layoutRow(r.x, r.w, [{ rest: true, min: fitLine(version, minHint(), minHint(), 1e4).w }, ...links], { role: "small", h: f.B, oneRow: true }).rows[0];
  lineAt(ID + "version", fitLine(version, num("line"), minHint(), v.w), v.x, r.y + f.B / 2, M().note, { align: "left", plain: true });
  at.forEach((p, i) => { fitButton(p.x, r.y, p.w, f.B, links[i].text, links[i].color, links[i].act, "small").id = ID + links[i].id; });
}

export function drawGrownups() {
  const f = menuFrame(), gap = num("gap"), top = f.Y0 + f.B + gap, W = f.X1 - f.X0, M0 = M(), G = S().grownups, undo = !!saveInfo.copies.reset;
  drawTitle(f, { s: st(), prefix: ID, back: "◀ " + L().settings, icon: "ui_key", title: L().forGrownUps });
  const noteH = saveInfo.noSave ? lineH() : 0, creditsH = CREDITS_LINES.length * lineH(), boxH = f.Y1 - f.B - gap - top - noteH - creditsH, w = (W - 2 * gap) / 3;
  const at = i => ({ x: f.X0 + i * (w + gap), y: top, w, h: boxH });
  drawBox(at(0), f, { key: "device", title: L().grownDevice, line: L().grownDeviceLine, ink: G.device.ink, bg: G.device.bg, buttons: [
    { id: ID + "copy", text: L().grownCopy, color: M0.blue, act: adult(copyCode) }, { id: ID + "paste", text: L().grownPaste, color: M0.blue, act: adult(pasteCode) }] });
  drawBox(at(1), f, { key: "copies", title: L().grownCopies, line: L().grownCopiesLine, ink: G.copies.ink, bg: G.copies.bg, buttons: [
    { id: ID + "restore", text: L().grownRestore, color: M0.ok, act: adult(showCopies) }, { id: ID + "reset", text: L().grownReset, color: M0.icon, act: adult(askReset) },
    ...(undo ? [{ id: ID + "undo", text: L().grownUndo, color: M0.shop, act: adult(() => restoreAndClose("reset")) }] : [])] });
  drawBox(at(2), f, { key: "erase", title: L().grownThis, line: L().grownThisLine, ink: G.erase.ink, bg: G.erase.bg, buttons: [
    { id: ID + "privacy", text: L().privacyBtn, color: M0.icon, act: adult(showPrivacy) },   // SPEC-086: what this device keeps (the small line has no room for a third link on a phone)
    { id: ID + "erase", text: L().grownErase, color: M0.storyBtn, act: hide(askErase) }] });
  drawCredits({ x: f.X0, y: top + boxH + gap / 2, w: W });
  // "This device isn't keeping progress" (the save cannot be written): the note of the old page, above the small line
  if (noteH) lineAt(ID + "noSave", fitLine(L().noSave, num("line"), minHint(), W), f.X0 + W / 2, f.Y1 - f.B - noteH / 2, M0.lockNote, { plain: true });
  drawFooter({ x: f.X0, y: f.Y1 - f.B, w: W }, f);
  ringDraw(st(), ringList(ID));
}

// keyboard and gamepad: the ring of ui/ring.js (Escape / pad B: goBack → Settings)
export const grownupsKey = code => ringKey(code, st(), ID);
export const grownupsPad = b => ringPad(b, st(), ID, goBack);
