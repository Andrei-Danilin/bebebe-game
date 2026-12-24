// SPEC-126: what the lesson draws over the game: the target (a pulsing ring with a bouncing arrow over it; off screen or under a button or a
// plate — an arrow at the edge) and the control cue of the device in use (a finger, key caps, the pad's stick or button). Client module.

import { CELL, CFG } from "../../core/config.js";
import { G } from "../../core/active.js";
import { KEYS_ONE, KISS_KEY, stickR, TIPTOE_KEYS } from "../devices.js";
import { LOOK } from "../look.js";
import { ctx, isTouch, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { toScreen } from "../three/camera.js";
import { tutorialHintOn } from "../tutorial-data.js";
import { drawArtFit, emojiAt } from "./artdraw.js";
import { circle, drawKiss, fillStroke, rr } from "./draw.js";
import { cpx, phoneOccluders } from "./layout.js";
import { drawEdgeArrows, inView } from "./minimap.js";
import { label } from "./text.js";

const shown = () => mode === "play" && tutorialHintOn();
const wave = (t, period) => Math.sin(t / period * Math.PI * 2);
// the step's target, while there is one (the last step has none)
const target = () => (G.tut.step <= LOOK.LESSON_LOOK.arrowH.length ? G.tut.target : null);
const deviceKind = () => ui.device ?? (isTouch ? "touch" : "keys");

// drawn before the names and the HUD: they lie over it
export function drawLessonTarget(t) {
  const o = shown() ? target() : null;
  if (!o) return;
  const L = LOOK.LESSON_LOOK, r = L.ring[G.tut.step - 1] * CELL * (1 + L.pulse * wave(t, L.period));
  ctx.beginPath();
  for (let i = 0; i <= L.points; i++) {
    const a = i / L.points * Math.PI * 2, p = toScreen(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
    ctx.lineTo(p.x, p.y);
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = LOOK.LESSON_LOOK.edge; ctx.lineWidth = L.ringW + 4; ctx.stroke();
  ctx.strokeStyle = L.color; ctx.lineWidth = L.ringW; ctx.stroke();
  if (LOOK.LESSON_LOOK.items[G.tut.step - 1]) {   // the thing itself over its ring: a bush or a roof may hide the 3D one
    const c = toScreen(o.x, o.y);
    drawArtFit(LOOK.LESSON_LOOK.items[G.tut.step - 1], c.x, c.y, size(L.item, L.item));
  }
  const top = toScreen(o.x, o.y, L.arrowH[G.tut.step - 1] * CELL), s = PHONE ? cpx(L.phoneArrow) : L.arrow;
  const y = top.y - s * L.bounce * (1 + wave(t, L.period / 2)) / 2;
  ctx.beginPath();
  for (const [dx, dy] of L.shape) ctx.lineTo(top.x + dx * s, y + dy * s);
  ctx.closePath(); fillStroke(L.color, 3, L.edge);
}

// the edge arrow to a target that is not seen: → whether one was needed, and where the target is
function pointAt(o) {
  const p = toScreen(o.x, o.y), hidden = [...phoneOccluders(), ...ui.buttons, ...ui.hudRects];
  const seen = inView(p, hidden);
  if (!seen) drawEdgeArrows([{ kind: "lesson", o }], hidden);
  return { x: p.x, y: p.y, onScreen: inView(p, []), edge: !seen };
}

// ---------- the control cue ----------
// what the kid is asked to do in this step and is not doing now: "move", "tiptoe", "kiss" or null
function wanted() {
  const kind = LOOK.LESSON_LOOK.cues[G.tut.step - 1], p = G.littles[0];
  if (!kind) return null;
  if (kind === "kiss") return p.kissCd > 0 ? null : kind;
  const inp = G.inputs[p.slot], m = inp ? Math.hypot(inp.mx, inp.my) : 0;
  if (!m) return kind;
  return kind === "tiptoe" && !inp.tiptoe && m > CFG.TIPTOE_MULT + 0.001 ? kind : null;
}
const size = (desk, phone) => (PHONE ? cpx(phone) : desk);
// a cue w × h at the bottom left: on the edge, or over the hint plate when it would lie on it
function corner(w, h) {
  const m = size(LOOK.LESSON_LOOK.margin, LOOK.LESSON_LOOK.margin), hint = ui.tutorialHintRect;
  const bottom = hint && m + w > hint.x ? hint.y - m / 2 : UH - m;
  return { x: m, y: bottom - h, w, h };
}
const finger = () => size(LOOK.LESSON_LOOK.finger, LOOK.LESSON_LOOK.phoneFinger);

// touch: a finger over the stick zone, sliding round a stick's base
function touchStick(t) {
  const L = LOOK.LESSON_LOOK, f = finger(), R = stickR(), hint = ui.tutorialHintRect;
  const x = UW * LOOK.STICK_ZONE * L.stickAt, y = (hint ? hint.y : UH) - R - f / 2;
  const a = t / L.slide * Math.PI * 2, kx = x + Math.cos(a) * R / 2, ky = y + Math.sin(a) * R / 2;
  ctx.globalAlpha = L.ghost;
  if (!drawArtFit("phone_stick_base", x, y, R * 2)) { circle(x, y, R); fillStroke("#fff", 3); }
  ctx.globalAlpha = 1;
  emojiAt("👆", kx, ky + f * 0.4, f);
  return { x: x - R, y: y - R, w: R * 2, h: R * 2 };
}
// touch: a finger pointing down at a button of the HUD (its own rectangle of this frame)
function touchButton(id, t) {
  const b = ui.buttons.find(q => q.id === id);
  if (!b) return null;
  const L = LOOK.LESSON_LOOK, f = finger(), cx = b.x + b.w / 2, up = f * L.bounce * (1 + wave(t, L.period)) / 2;
  emojiAt("👇", cx, b.y - f / 2 - up, f);
  return { x: cx - f / 2, y: b.y - f, w: f, h: f + b.h * L.tip };
}
function touchCue(kind, t) {
  const pi = G.littles[0].id;
  if (kind === "kiss") return [["kiss:" + pi, touchButton("kiss:" + pi, t)]];
  const out = [["stick", touchStick(t)]];
  if (kind === "tiptoe" && !ui.tiptoe[pi]) out.push(["tiptoe:" + pi, touchButton("tiptoe:" + pi, t)]);
  return out;
}

const KEY_NAMES = Object.freeze({ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", ShiftLeft: "Shift", Space: "Space" });
const keyName = code => KEY_NAMES[code] ?? code.replace("Key", "");
function cap(text, x, y, w, h) {
  rr(x, y, w, h, h * 0.2); fillStroke("#fff", 3);
  label(text, x + w / 2, y + h / 2 + 1, h * (text.length > 2 ? 0.34 : 0.5), LOOK.LESSON_LOOK.edge);
}
const tiptoePicture = (x, y, s) => { if (!drawArtFit("ui_tiptoe", x, y, s)) emojiAt("👣", x, y, s * 0.8); };
// keyboard: the player's keys as caps — the two move clusters (a row of three under one), and Shift with the feet for tiptoe
function keysCue(kind) {
  const k = size(LOOK.LESSON_LOOK.cap, LOOK.LESSON_LOOK.phoneCap), g = k * 0.12;
  if (kind === "kiss") {
    const r = corner(k * 2.4, k);
    cap(keyName(KISS_KEY), r.x, r.y, k, k);
    drawKiss(r.x + k * 1.9, r.y + k / 2, k);
    return [[keyName(KISS_KEY), r]];
  }
  const tiptoe = kind === "tiptoe", r = corner(k * 6.5 + (tiptoe ? k * 3.6 : 0), k * 2 + g), names = [];
  for (let c = 0; c < 2; c++) {
    const x = r.x + c * k * 3.5;
    const at = [[x + k, r.y], [x, r.y + k + g], [x + k, r.y + k + g], [x + k * 2, r.y + k + g]];
    ["up", "left", "down", "right"].forEach((dir, i) => {
      const name = keyName(KEYS_ONE[dir][c]);
      cap(name, at[i][0], at[i][1], k - g, k); names.push(name);
    });
  }
  if (tiptoe) {
    const name = keyName(TIPTOE_KEYS[0][0]), x = r.x + k * 6.8;
    cap(name, x, r.y + k + g, k * 2, k); names.push(name);
    tiptoePicture(x + k * 2.7, r.y + k * 1.5 + g, k * 1.2);
  }
  return names.map(n => [n, r]);
}
const PAD_NAMES = Object.freeze(["A", "B", "X", "Y"]);
// gamepad: the stick's knob going round (a little way, with the feet, for tiptoe) or the kiss button
function padCue(kind, t) {
  const L = LOOK.LESSON_LOOK, s = size(L.pad, L.phonePad), R = s / 2;
  const r = corner(kind === "move" ? s : s * 2.1, s), x = r.x + R, y = r.y + R;
  if (kind === "kiss") {
    const name = PAD_NAMES[LOOK.PAD_KISS] ?? String(LOOK.PAD_KISS);
    circle(x, y, R * 0.8); fillStroke("#fff", 3);
    label(name, x, y + 1, R, L.edge);
    drawKiss(x + s * 1.1, y, s * 0.8);
    return [[name, r]];
  }
  circle(x, y, R); fillStroke("rgba(255,255,255,.85)", 3);
  const a = t / L.slide * Math.PI * 2, far = R * (kind === "tiptoe" ? L.gentle : L.full);
  circle(x + Math.cos(a) * far, y + Math.sin(a) * far, R * 0.42); fillStroke(L.color, 3, L.edge);
  if (kind === "tiptoe") tiptoePicture(x + s * 1.1, y, s * 0.9);
  return [["stick", r]];
}
const CUES = Object.freeze({ touch: touchCue, keys: keysCue, pad: padCue });

// drawn after the HUD: the edge arrow knows the buttons and plates of this frame, the finger finds its button
export function drawLessonCue(t) {
  if (!shown()) return;
  const o = target(), kind = wanted(), device = deviceKind();
  const drawn = kind ? CUES[device](kind, t).filter(([, rect]) => rect) : [];
  ui.lessonMarks = { target: o && pointAt(o), edge: false, cue: kind, device, parts: drawn.map(d => d[0]), rects: drawn.map(d => ({ ...d[1] })) };
  ui.lessonMarks.edge = !!ui.lessonMarks.target?.edge;
}
