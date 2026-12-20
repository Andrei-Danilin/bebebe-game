// SPEC-111: the banana snake in 3D — one standing sticker on the ground at her place, tilted to the camera like the hidden sticker: while she is hidden only the cover of her world (the lower part of
// the world's picture `snake_<world>`: bush, haystack, bin, backpack, sand, snowdrift), when she is out the whole picture springs up and sinks back (G.snake.state / .t). Two quads, one drawn at a time:
// one draw call. Without the picture both are drawn by code (a mound of the world's colour and a yellow snake). One snake per game; a Retry keeps the meshes. Client module.
import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { G } from "../../core/active.js";
import { art, snakeName } from "../art.js";
import { LOOK } from "../look.js";
import { inMenus } from "../state.js";
import { canvasTex, quad } from "./finds3d.js";
import { disposeTree } from "./materials.js";
import { P, scene } from "./setup.js";

const TEX = 128;
/** @type {null | { world: string, cell: { x: number, y: number }, group: any, cover: any, snake: any, pic: boolean }} */
let built = null;
// the picture fitted into the square texture, standing on its bottom edge; from the fraction `from` of its height down (the cover alone) or all of it
function drawPicture(c, img, from) {
  const sc = TEX / Math.max(img.width, img.height), w = img.width * sc, top = img.height * from;
  c.drawImage(img, 0, top, img.width, img.height - top, (TEX - w) / 2, TEX - (img.height - top) * sc, w, (img.height - top) * sc);
}
// no picture: a mound of the world's colour; with the snake: a yellow body with spots, a round head, eyes and a tongue
function drawCode(c, world, full) {
  const L = LOOK.SNAKE_LOOK, m = TEX / 2;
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
const painter = (world, full) => c => { const img = art(snakeName(world)); if (img) drawPicture(c, img, full ? 0 : LOOK.SNAKE_LOOK.cover[world]); else drawCode(c, world, full); };
// a standing quad: its origin is its bottom edge (it turns and squashes from the ground)
function standing(draw) {
  const q = quad(draw, LOOK.SNAKE_LOOK.size), L = LOOK.SNAKE_LOOK;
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
  return { world, cell: { x: c.x, y: c.y }, group, cover, snake, pic: !!art(snakeName(world)) };
}
const sameSnake = b => !!G.snake && b.world === G.world && b.cell.x === G.snake.cell.x && b.cell.y === G.snake.cell.y;
function drop() { if (!built) return; scene.remove(built.group); disposeTree(built.group); built = null; }
// the picture comes in later (lazy): the textures painted without it are painted again
function repaintWhenPictured() {
  if (built.pic || !(built.pic = !!art(snakeName(built.world)))) return;   // (asking for the picture is what loads it)
  for (const [mesh, full] of [[built.cover, false], [built.snake, true]]) { const old = mesh.material.map; mesh.material.map = canvasTex(painter(built.world, full)); mesh.material.needsUpdate = true; old.dispose(); }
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
export const snakeMeshes = () => ({ cover: !!built && built.group.visible && built.cover.visible, snake: !!built && built.group.visible && built.snake.visible, picture: !!built && built.pic });
