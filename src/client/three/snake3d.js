// SPEC-111: the banana snake in 3D — one standing sticker on the ground at her place, tilted to the camera like the hidden sticker: while she is hidden only the cover of her world (SPEC-118: its own whole picture
// `snake_cover_<world>`: bush, haystack, bin, backpack, sand, snowdrift, with the tip of her tail), when she is out her whole picture `snake_<world>` springs up and sinks back (G.snake.state / .t). Two quads, one drawn at a time:
// one draw call. Without a picture its quad is drawn by code (a mound of the world's colour and a yellow snake). One snake per game; a Retry keeps the meshes. Client module.
import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { G } from "../../core/active.js";
import { art, snakeCoverName, snakeName } from "../art.js";
import { LOOK } from "../look.js";
import { inMenus } from "../state.js";
import { quad, repaint } from "./finds3d.js";
import { disposeTree } from "./materials.js";
import { P, scene } from "./setup.js";

/** @type {null | { world: string, cell: { x: number, y: number }, group: any, cover: any, snake: any, paints: { cover: string | null, snake: string | null } }} */
let built = null;
// the picture, whole, fitted into the square texture and standing on its bottom edge
function drawPicture(c, img) {
  const T = LOOK.SNAKE_LOOK.tex, sc = T / Math.max(img.width, img.height), w = img.width * sc, h = img.height * sc;
  c.drawImage(img, (T - w) / 2, T - h, w, h);
}
// no picture: a mound of the world's colour; with the snake: a yellow body, a round head, eyes and a tongue
function drawCode(c, world, full) {
  const L = LOOK.SNAKE_LOOK, m = L.grid / 2, k = L.tex / L.grid;
  c.scale(k, k);   // (drawn on a grid of L.grid px, whatever the texture)
  c.lineWidth = L.inkW; c.strokeStyle = L.ink;
  if (full) {
    c.fillStyle = L.body;
    c.beginPath(); c.roundRect(m - 11, 34, 22, 70, 11); c.fill(); c.stroke();
    c.beginPath(); c.arc(m, 32, 16, 0, Math.PI * 2); c.fill(); c.stroke();
    c.fillStyle = "#fff";
    for (const dx of [-6, 6]) { c.beginPath(); c.arc(m + dx, 28, 5, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = L.ink;
    for (const dx of [-6, 6]) { c.beginPath(); c.arc(m + dx, 29, 2, 0, Math.PI * 2); c.fill(); }
    c.strokeStyle = L.tongue; c.beginPath(); c.moveTo(m, 40); c.lineTo(m, 50); c.stroke(); c.strokeStyle = L.ink;
  }
  c.fillStyle = L.mound[world];
  c.beginPath(); c.ellipse(m, 100, 52, 26, 0, Math.PI, 0); c.lineTo(m + 52, 112); c.lineTo(m - 52, 112); c.closePath(); c.fill(); c.stroke();
}
const pictureName = (world, full) => (full ? snakeName : snakeCoverName)(world);
const painter = (world, full) => c => { const img = art(pictureName(world, full)); if (img) drawPicture(c, img); else drawCode(c, world, full); };
// the name of the picture a quad is painted from now (null: by code) — asking for it is what loads it
const paintedFrom = (world, full) => { const n = pictureName(world, full); return art(n) ? n : null; };
// a standing quad: its origin is its bottom edge (it turns and squashes from the ground)
function standing(draw) {
  const L = LOOK.SNAKE_LOOK, q = quad(draw, L.size, L.tex);
  q.geometry.translate(0, L.size / 2, 0);
  return q;
}
function build() {
  const L = LOOK.SNAKE_LOOK, c = G.snake.cell, group = new THREE.Group(), world = G.world;
  const cover = standing(painter(world, false)), snake = standing(painter(world, true));
  cover.rotation.x = snake.rotation.x = L.tilt;
  group.add(cover, snake);
  group.position.set(P(G.snake.x), L.lift, P(G.snake.y));
  scene.add(group);
  return { world, cell: { x: c.x, y: c.y }, group, cover, snake, paints: { cover: paintedFrom(world, false), snake: paintedFrom(world, true) } };
}
const sameSnake = b => !!G.snake && b.world === G.world && b.cell.x === G.snake.cell.x && b.cell.y === G.snake.cell.y;
function drop() { if (!built) return; scene.remove(built.group); disposeTree(built.group); built = null; }
// a picture comes in later (lazy): the quad painted without it is painted again
function repaintWhenPictured() {
  for (const key of /** @type {const} */ (["cover", "snake"])) {
    const full = key === "snake";
    if (built.paints[key] || !(built.paints[key] = paintedFrom(built.world, full))) continue;
    repaint(built[key], painter(built.world, full), LOOK.SNAKE_LOOK.tex);
  }
}
const springOut = k => 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2);   // 0 → 1 with a little overshoot
/** every frame (three/sync.js syncScene): t — seconds */
export function syncSnake(t) {
  if (built && !sameSnake(built)) drop();
  if (!G.snake) return;
  built ??= build();
  repaintWhenPictured();
  const L = LOOK.SNAKE_LOOK, s = G.snake, out = s.state === "out", show = !inMenus();
  built.group.visible = show;
  built.cover.visible = !out; built.snake.visible = out;
  if (!show || !out) return;
  const grow = springOut(Math.min(1, (CFG.SNAKE.out - s.t) / L.pop)), sink = Math.min(1, s.t / L.hide);
  built.snake.scale.set(1.15 - 0.15 * grow, Math.max(0.01, grow * sink), 1);
  built.snake.rotation.z = Math.sin(t * L.wobbleSpeed) * L.wobble;
}
/** the probe of the tests (__bb.snakeMeshes): what is drawn now */
export const snakeMeshes = () => ({ cover: !!built && built.group.visible && built.cover.visible, snake: !!built && built.group.visible && built.snake.visible, paints: built ? { ...built.paints } : { cover: null, snake: null }, tex: built ? built.cover.material.map.image.width : 0 });
