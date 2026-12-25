// SPEC-126: what the lesson draws over the game: the target (a pulsing ring with a bouncing arrow over it; off screen or under a button or a
// plate — an arrow at the edge) and the control cue of the device in use (a finger, key caps, the pad's stick or button). Client module.

import { CELL, CFG } from "../../core/config.js";
import { G } from "../../core/active.js";
import { KEYS_ONE, KISS_KEY, stickR, TIPTOE_KEYS } from "../devices.js";
import { LOOK } from "../look.js";
import { ctx, isTouch, PHONE, UH, UW } from "../screen.js";
import { mode, ui } from "../state.js";
import { meetTipTarget } from "../tips.js";
import { toScreen } from "../three/camera.js";
import { tutorialHintOn } from "../tutorial-data.js";
import { artOr, drawArtFit } from "./artdraw.js";
import { circle, drawKiss, fillStroke, rr, stickBase } from "./draw.js";
import { cpx, phoneOccluders, phoneTopBar, px } from "./layout.js";
import { drawEdgeArrows, inView } from "./minimap.js";
import { label } from "./text.js";

const shown = () => mode === "play" && tutorialHintOn();
const wave = (t, period) => Math.sin(t / period * Math.PI * 2);
const row = () => LOOK.LESSON_LOOK.steps[G.tut.step - 1];
const size = (desk, phone) => (PHONE ? cpx(phone) : desk);
const deviceKind = () => ui.device ?? (isTouch ? "touch" : "keys");

// where the arrow of target o lies: over it, or under its ring (pointing up) when the row says so or it would be under the top bar
function arrowAt(o, look) {
  const L = LOOK.LESSON_LOOK, s = size(L.arrow, L.phoneArrow), top = toScreen(o.x, o.y, look.arrowH * CELL);
  const under = !!look.under || top.y - s * (L.tall + L.bounce) < (PHONE ? phoneTopBar() : L.topBar);
  return { ...(under ? toScreen(o.x, o.y + look.ring * CELL) : top), s, under };
}
// drawn before the names and the HUD: they lie over it
export function drawLessonTarget(t) {
  if (shown() && G.tut.target) drawTarget(G.tut.target, row(), t);
}
// SPEC-127: the same ring and arrow at the sticker of a first-meeting tip
export function drawTipTarget(t) {
  const mark = meetTipTarget();
  if (!mark) return;
  drawTarget(mark.o, mark.row, t);
  ui.meetTipDrawn.mark = toScreen(mark.o.x, mark.o.y);
}
// a pulsing ring at o with a bouncing arrow; look: { ring, arrowH, under?, item? } (LOOK.LESSON_LOOK.steps; item: the picture over the ring — a tip's sticker)
function drawTarget(o, look, t) {
  const L = LOOK.LESSON_LOOK, { ring, item } = look, r = ring * CELL * (1 + L.pulse * wave(t, L.period));
  ctx.beginPath();
  for (let i = 0; i <= L.points; i++) {
    const a = i / L.points * Math.PI * 2, p = toScreen(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r);
    ctx.lineTo(p.x, p.y);
  }
  ctx.lineJoin = "round";
  ctx.strokeStyle = L.edge; ctx.lineWidth = L.ringW + L.outline; ctx.stroke();
  ctx.strokeStyle = L.color; ctx.lineWidth = L.ringW; ctx.stroke();
  if (item) {   // the thing itself over its ring: a bush or a roof may hide the 3D one
    const c = toScreen(o.x, o.y);
    drawArtFit(item, c.x, c.y, px(L.item));
  }
  const at = arrowAt(o, look), away = at.s * L.bounce * (1 + wave(t, L.period / 2)) / 2, up = at.under ? -1 : 1;
  ctx.beginPath();
  for (const [dx, dy] of L.shape) ctx.lineTo(at.x + dx * at.s, at.y + up * (dy * at.s - away));
  ctx.closePath(); fillStroke(L.color, L.line, L.edge);
}

// the edge arrow to a target that is not seen: → where the target is, whether it needed one, and whether its arrow is under it
function pointAt(o) {
  const p = toScreen(o.x, o.y), hidden = [...phoneOccluders(), ...ui.buttons, ...ui.hudRects];
  const seen = inView(p, hidden);
  if (!seen) drawEdgeArrows([{ kind: "lesson", o }], hidden);
  return { x: p.x, y: p.y, onScreen: inView(p, []), edge: !seen, below: arrowAt(o, row()).under };
}

// ---------- the control cue ----------
// what the kid is asked to do in this step and is not doing now: "move", "tiptoe", "kiss" or null
function wanted() {
  const kind = row().cue, p = G.littles[0];
  if (!kind) return null;
  if (kind === "kiss") return p.kissCd > 0 ? null : kind;
  const inp = G.inputs[p.slot], m = inp ? Math.hypot(inp.mx, inp.my) : 0;
  if (!m) return kind;
  return kind === "tiptoe" && !inp.tiptoe && m > CFG.TIPTOE_MULT + 0.001 ? kind : null;
}
// a cue w × h in the middle, just above the hint plate
function above(w, h) {
  const m = px(LOOK.LESSON_LOOK.margin), bottom = ui.tutorialHintRect ? ui.tutorialHintRect.y - m / 2 : UH - m;
  return { x: (UW - w) / 2, y: bottom - h, w, h };
}
const finger = () => px(LOOK.LESSON_LOOK.finger);
// a pointing hand drawn in code (no art has one, and no screen writes an emoji), s high: its tip at (x, y), dir 1 — pointing up, -1 — down
function drawFinger(x, y, s, dir) {
  const L = LOOK.LESSON_LOOK;
  const part = q => {
    const [dx, dy, w, h] = q;
    rr(x + dx * s, dir > 0 ? y + dy * s : y - (dy + h) * s, w * s, h * s, Math.min(w, h) * s / 2);
  };
  ctx.strokeStyle = L.edge; ctx.lineWidth = L.outline;
  for (const q of L.hand) { part(q); ctx.stroke(); }
  ctx.fillStyle = L.color;   // over every outline: the parts are one shape
  for (const q of L.hand) { part(q); ctx.fill(); }
}

// touch: a finger over the stick zone, sliding round a stick's base
function touchStick(t) {
  const L = LOOK.LESSON_LOOK, f = finger(), R = stickR(), hint = ui.tutorialHintRect;
  const x = UW * LOOK.STICK_ZONE * L.stickAt, y = (hint ? hint.y : UH) - R - f / 2;
  const a = t / L.slide * Math.PI * 2, kx = x + Math.cos(a) * R * L.orbit, ky = y + Math.sin(a) * R * L.orbit;
  ctx.globalAlpha = L.ghost;
  stickBase(x, y, R);
  ctx.globalAlpha = 1;
  drawFinger(kx, ky, f, 1);
  return { x: x - R, y: y - R, w: R * 2, h: R * 2 };
}
// touch: a finger pointing down at a button of the HUD (its own rectangle of this frame)
function touchButton(id, t) {
  const b = ui.buttons.find(q => q.id === id);
  if (!b) return null;
  const L = LOOK.LESSON_LOOK, f = finger(), cx = b.x + b.w / 2, up = f * L.bounce * (1 + wave(t, L.period)) / 2;
  drawFinger(cx, b.y - up, f, -1);
  return { x: cx - f / 2, y: b.y - f, w: f, h: f + b.h * L.tip };
}
function touchCue(kind, t) {
  const pi = G.littles[0].id;
  if (kind === "kiss") return [["kiss:" + pi, touchButton("kiss:" + pi, t)]];
  const out = [["stick", touchStick(t)]];
  if (kind === "tiptoe" && !ui.tiptoe[pi]) out.push(["tiptoe:" + pi, touchButton("tiptoe:" + pi, t)]);
  return out;
}

const KEY_NAMES = Object.freeze({ ArrowUp: "↑", ArrowDown: "↓", ArrowLeft: "←", ArrowRight: "→", ShiftLeft: "Shift" });
const keyName = code => KEY_NAMES[code] ?? code.replace("Key", "");
function cap(text, x, y, w, h) {
  const L = LOOK.LESSON_LOOK;
  rr(x, y, w, h, h * L.capRound); fillStroke("#fff", L.line);
  label(text, x + w / 2, y + h / 2 + 1, h * (text.length > 2 ? L.capTextLong : L.capText), L.edge);
}
const tiptoePicture = (x, y, s) => artOr("ui_tiptoe", x, y, s, "👣");
// keyboard: the player's keys as caps — the two move clusters (a row of three under one), and Shift with the feet for tiptoe
function keysCue(kind) {
  const L = LOOK.LESSON_LOOK, k = size(L.cap, L.phoneCap), g = k * L.capGap;
  if (kind === "kiss") {
    const r = above(k * (L.kissAt + 0.5), k);
    cap(keyName(KISS_KEY), r.x, r.y, k, k);
    drawKiss(r.x + k * L.kissAt, r.y + k / 2, k);
    return [[keyName(KISS_KEY), r]];
  }
  const tiptoe = kind === "tiptoe", movesW = L.cluster + 3, shiftAt = movesW + L.shiftGap, feetAt = L.shiftW + L.feetGap;
  const r = above(k * (tiptoe ? shiftAt + feetAt + L.feet / 2 : movesW), k * 2 + g), low = r.y + k + g, names = [];
  for (let c = 0; c < 2; c++) {
    const x = r.x + c * k * L.cluster;
    const at = [[x + k, r.y], [x, low], [x + k, low], [x + k * 2, low]];
    ["up", "left", "down", "right"].forEach((dir, i) => {
      const name = keyName(KEYS_ONE[dir][c]);
      cap(name, at[i][0], at[i][1], k - g, k); names.push(name);
    });
  }
  if (tiptoe) {
    const name = keyName(TIPTOE_KEYS[0][0]), x = r.x + k * shiftAt;
    cap(name, x, low, k * L.shiftW, k); names.push(name);
    tiptoePicture(x + k * feetAt, low + k / 2, k * L.feet);
  }
  return names.map(n => [n, r]);
}
const PAD_NAMES = Object.freeze(["A", "B", "X", "Y"]);
// gamepad: the stick's knob going round (a little way, with the feet, for tiptoe) or the kiss button
function padCue(kind, t) {
  const L = LOOK.LESSON_LOOK, s = size(L.pad, L.phonePad), R = s / 2;
  const r = above(kind === "move" ? s : s * (1 + L.padSide), s), x = r.x + R, y = r.y + R;
  if (kind === "kiss") {
    const name = PAD_NAMES[LOOK.PAD_KISS] ?? String(LOOK.PAD_KISS);
    circle(x, y, R * L.buttonR); fillStroke("#fff", L.line);
    label(name, x, y + 1, R, L.edge);
    drawKiss(x + s * L.padSide, y, s * L.padKiss);
    return [[name, r]];
  }
  circle(x, y, R); fillStroke("rgba(255,255,255,.85)", L.line);
  const a = t / L.slide * Math.PI * 2, far = R * (kind === "tiptoe" ? L.gentle : L.full);
  circle(x + Math.cos(a) * far, y + Math.sin(a) * far, R * L.knob); fillStroke(L.color, L.line, L.edge);
  if (kind === "tiptoe") tiptoePicture(x + s * L.padSide, y, s * L.padFeet);
  return [["stick", r]];
}
const CUES = Object.freeze({ touch: touchCue, keys: keysCue, pad: padCue });

// drawn after the HUD: the edge arrow knows the buttons and plates of this frame, the finger finds its button
export function drawLessonCue(t) {
  if (!shown()) return;
  const o = G.tut.target, kind = wanted(), device = deviceKind();
  const drawn = kind ? CUES[device](kind, t).filter(([, rect]) => rect) : [];
  ui.lessonMarks = { target: o && pointAt(o), cue: kind, device, parts: drawn.map(d => d[0]), rects: drawn.map(d => ({ ...d[1] })) };
}
