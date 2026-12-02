// SPEC-075 AC 7–10 (the approved mock-up, board 3): the grown-ups screen, mode "grownups" — reached from Settings → "For grown-ups" through the gate (ui/grownups.js openGrownUps; once asked, the actions inside pass at once),
// Back (Escape, pad B, the system Back) → Settings. The Settings screen's title row, box and heading (ui/settings.js) in three boxes side by side, each a short title, one line saying what it does (a computer) and the buttons at
// the bottom: "To another device" (blue: Copy code, Paste code), "Progress copies" (green and grey: Restore a copy, Reset progress, and Undo reset while the copy it made exists) and "This device" (pink: Erase everything,
// which asks the gate again); under them one small line — the version, Error log, Network panel on / off. What needs a selectable text area or a question is a DOM card over this screen (ui/grownups.js: the code, the list of
// copies, the log, the reset and erase questions). Keyboard and gamepad: the ring of ui/ring.js. Client module.
import { L } from "../../i18n.js";
import { buildVersion } from "../errors.js";
import { goBack } from "../flow.js";
import { net, setNetdebug } from "../online/net.js";
import { saveInfo } from "../save.js";
import { ctx, PHONE } from "../screen.js";
import { ui } from "../state.js";
import { fitButton } from "./btnlayout.js";
import { askErase, askReset, copyCode, parentGate, pasteCode, restoreAndClose, showCopies, showLog } from "./grownups.js";
import { btnGap, px as c, textFont } from "./layout.js";
import { menuFrame } from "./menu.js";
import { ringDraw, ringHides, ringKey, ringList, ringPad } from "./ring.js";
import { box, drawTitle, heading, M, minHint, num, S } from "./settings.js";
import { regButton } from "./draw.js";
import { fitText, noteRows, rowsAt, scaledW } from "./text.js";

const ID = "grownups:", st = () => ui.grown;
const hide = fn => ringHides(st(), fn);
const adult = fn => hide(() => parentGate(fn));   // an adult action: through the gate (which passes at once on this screen)

// a box (o: key, title, line, ink, bg, buttons [{ id, text, color, act }]): the title, the line (a computer), the buttons stacked at the bottom in reading order
function drawBox(r, f, o) {
  const inner = box(r, o.bg), head = num("head") * 1.3, g = btnGap();
  heading({ id: `${ID}${o.key}Title`, text: o.title, x: inner.x, cy: inner.y + head / 2, w: inner.w, color: o.ink, size: num("head") });
  if (!PHONE) rowsAt(`${ID}${o.key}Line`, { ...noteRows(o.line, num("line"), minHint(), inner.w, 4), align: "left" }, inner.x, inner.y + head + c(4), M().ink, 700, o.line);
  let y = inner.y + inner.h - o.buttons.length * f.B - (o.buttons.length - 1) * g;
  for (const b of o.buttons) { fitButton(inner.x, y, inner.w, f.B, b.text, b.color, b.act, "normal").id = b.id; y += f.B + g; }
}

// the small line under the boxes: the version, then Error log and Network panel (links: underlined, each a button); the three share the width at one size, smaller (down to the least) when they do not fit
function drawFooter(r) {
  const items = [{ id: "version", text: PHONE ? "v" + buildVersion() : `${L().version}: ${buildVersion()}` }, { id: "log", text: L().errorLog, act: adult(showLog) },
    { id: "net", text: net.netdebug ? L().netOn : L().netOff, act: hide(() => setNetdebug(!net.netdebug)) }], gap = c(PHONE ? 12 : 22);
  let sz = num("line");
  const widths = s => { ctx.font = textFont(700, s); return items.map(q => scaledW(q.text)); };
  while (sz > minHint() && widths(sz).reduce((a, w) => a + w, 0) + gap * 2 > r.w) sz = Math.max(minHint(), sz - 0.5);
  const w = widths(sz), cy = r.y + r.h / 2;
  let x = r.x;
  items.forEach((q, i) => {
    fitText(q.text, x, cy, sz, w[i], "left", q.act ? M().ink : S().soft, 700, minHint());
    if (q.act) {
      ctx.fillStyle = M().ink; ctx.fillRect(x, cy + sz * 0.6, w[i], Math.max(1, c(1)));
      regButton(x, r.y, w[i], r.h, q.text, q.act, ID + q.id, w[i]);
    } else ui.hudRects.push({ id: ID + q.id, x, y: r.y, w: w[i], h: r.h, text: q.text, size: sz });
    x += w[i] + gap;
  });
}

export function drawGrownups() {
  const f = menuFrame(), gap = num("gap"), top = f.Y0 + f.B + gap, W = f.X1 - f.X0, M0 = M(), G = S().grownups, undo = !!saveInfo.copies.reset;
  drawTitle(f, { s: st(), prefix: ID, back: "◀ " + L().settings, icon: "ui_key", title: L().forGrownUps });
  const footH = f.B * 0.72, noteH = saveInfo.noSave ? footH : 0, boxH = f.Y1 - footH - gap - top - noteH, w = (W - 2 * gap) / 3;
  const at = i => ({ x: f.X0 + i * (w + gap), y: top, w, h: boxH });
  drawBox(at(0), f, { key: "device", title: L().grownDevice, line: L().grownDeviceLine, ink: G.device.ink, bg: G.device.bg, buttons: [
    { id: ID + "copy", text: L().grownCopy, color: M0.blue, act: adult(copyCode) }, { id: ID + "paste", text: L().grownPaste, color: M0.blue, act: adult(pasteCode) }] });
  drawBox(at(1), f, { key: "copies", title: L().grownCopies, line: L().grownCopiesLine, ink: G.copies.ink, bg: G.copies.bg, buttons: [
    { id: ID + "restore", text: L().grownRestore, color: M0.ok, act: adult(showCopies) }, { id: ID + "reset", text: L().grownReset, color: M0.icon, act: adult(askReset) },
    ...(undo ? [{ id: ID + "undo", text: L().grownUndo, color: M0.shop, act: adult(() => restoreAndClose("reset")) }] : [])] });
  drawBox(at(2), f, { key: "erase", title: L().grownThis, line: L().grownThisLine, ink: G.erase.ink, bg: G.erase.bg, buttons: [
    { id: ID + "erase", text: L().grownErase, color: M0.storyBtn, act: hide(askErase) }] });
  if (noteH) {   // "This device isn't keeping progress" (the save cannot be written): the note of the old page, above the small line
    const z = fitText(L().noSave, f.X0 + W / 2, f.Y1 - footH - noteH / 2, num("line"), W, "center", M0.lockNote, 800, minHint());
    ui.hudRects.push({ id: ID + "noSave", x: f.X0, y: f.Y1 - footH - noteH, w: W, h: noteH, text: L().noSave, size: z });
  }
  drawFooter({ x: f.X0, y: f.Y1 - footH, w: W, h: footH });
  ringDraw(st(), ringList(ID));
}

// keyboard and gamepad: the ring of ui/ring.js (Escape / pad B: goBack → Settings)
export const grownupsKey = code => ringKey(code, st(), ID);
export const grownupsPad = b => ringPad(b, st(), ID, goBack);
