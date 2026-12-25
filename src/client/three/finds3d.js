// SPEC-076: the hidden sticker of the level in 3D — an upright paper sticker that turns slowly, drawn only when a player is within LOOK.FINDS_LOOK.showR cells of it;
// farther out (up to glintR) only a sparkle blinks over the spot. One find per game: its meshes are made when a new game has one; a new game with the same find (a Retry) keeps them (nothing is freed and made again, so a Retry builds nothing — the perf test), another find or none frees them. Client module.
import * as THREE from "three";
import { CELL } from "../../core/config.js";
import { G } from "../../core/active.js";
import { findShown } from "../../core/finds.js";
import { art } from "../art.js";
import { stickerName } from "../finds.js";
import { LOOK } from "../look.js";
import { inMenus } from "../state.js";
import { drawSticker } from "../ui/sticker.js";
import { disposeTree } from "./materials.js";
import { P, scene } from "./setup.js";

const TEX = 128;
/** @type {null | { id: string, cell: { x: number, y: number }, group: any, spin: any, sticker: any, sparkle: any }} */
let built = null;
function canvasTex(draw, tex = TEX) {   // tex: the side of the canvas (px)
  const cv = document.createElement("canvas"); cv.width = cv.height = tex;
  draw(cv.getContext("2d"));
  const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
  return map;
}
const paintSticker = cx => drawSticker(cx, G.find.id, TEX / 2, TEX / 2, TEX * 0.96);
// the sticker's picture is lazy: when it comes in, the texture that was painted without it (the paper disc) is painted again
export function repaint(mesh, draw, tex = TEX) {
  const old = mesh.material.map, map = canvasTex(draw, tex);
  map.premultiplyAlpha = old.premultiplyAlpha;
  mesh.material.map = map; mesh.material.needsUpdate = true; old.dispose();
}
// a quad painted without its picture (material.userData.pic false) is painted again, once, when the picture is in (asking for it is what loads it)
export function repaintOnce(mesh, name, draw, tex) {
  if (mesh.material.userData.pic || !art(name)) return;
  repaint(mesh, draw, tex); mesh.material.userData.pic = true;
}
function quad(draw, size, tex = TEX) {
  const mat = new THREE.MeshBasicMaterial({ map: canvasTex(draw, tex), transparent: true, alphaTest: 0.05, side: THREE.DoubleSide, forceSinglePass: true, depthWrite: false }); mat.userData.own = true;   // its own: freed with the mesh; one pass: one draw call
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}
// a picture, whole, fitted into a square texture of `tex` px and standing on its bottom edge
export function drawPicture(c, img, tex) {
  const sc = tex / Math.max(img.width, img.height), w = img.width * sc, h = img.height * sc;
  c.drawImage(img, (tex - w) / 2, tex - h, w, h);
}
// a standing quad: its origin is its bottom edge (it tilts, turns and squashes from the ground)
export function standing(draw, size, tex) {
  const q = quad(draw, size, tex);
  q.geometry.translate(0, size / 2, 0);
  return q;
}
// the sparkle: the picture fx_sparkle, else a four-pointed star
function drawSparkle(c) {
  const F = LOOK.FINDS_LOOK, img = art("fx_sparkle"), m = TEX / 2;
  if (img) { c.drawImage(img, 0, 0, TEX, TEX); return; }
  c.beginPath();
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, r = k % 2 ? m * 0.2 : m * 0.95; c.lineTo(m + Math.cos(a) * r, m + Math.sin(a) * r); }
  c.closePath(); c.fillStyle = F.glow; c.fill(); c.lineWidth = 4; c.strokeStyle = F.glowLine; c.stroke();
}
function build() {
  const F = LOOK.FINDS_LOOK, c = G.find.cell, group = new THREE.Group(), spin = new THREE.Group();
  const sticker = quad(paintSticker, F.size), sparkle = quad(drawSparkle, F.sparkle);
  sticker.material.userData.pic = !!art(stickerName(G.find.id));
  sticker.rotation.x = F.tilt; sparkle.rotation.x = F.sparkleTilt; sparkle.position.y = F.y;   // the sparkle faces the camera like the bonus star
  spin.add(sticker); group.add(spin, sparkle);
  group.position.set(P((c.x + 0.5) * CELL), 0, P((c.y + 0.5) * CELL));
  scene.add(group);
  return { id: G.find.id, cell: { x: c.x, y: c.y }, group, spin, sticker, sparkle };
}
// the meshes are of the level's find as it is now: same sticker, same spot (a Retry; none: no find)
const sameFind = b => !!G.find && b.id === G.find.id && b.cell.x === G.find.cell.x && b.cell.y === G.find.cell.y;
function drop() { if (!built) return; scene.remove(built.group); disposeTree(built.group); built = null; }
// the distance in cells from the nearest player to the find
const nearest = c => Math.min(...G.littles.filter(l => l.kind === "player").map(l => Math.hypot(l.x - (c.x + 0.5) * CELL, l.y - (c.y + 0.5) * CELL) / CELL));
/** every frame (three/sync.js syncScene): t — seconds */
export function syncFind(t) {
  if (built && !sameFind(built)) drop();
  if (!G.find) return;
  built ??= build();
  repaintOnce(built.sticker, stickerName(G.find.id), paintSticker);
  const F = LOOK.FINDS_LOOK, show = findShown() && !inMenus(), d = show ? nearest(G.find.cell) : Infinity;
  built.group.visible = show;
  built.sticker.visible = d <= F.showR;
  built.sparkle.visible = d > F.showR && d <= F.glintR && t % F.glintEvery < F.glintOn;
  if (!show) return;
  built.spin.rotation.y = t * F.spin;
  built.sticker.position.y = F.y + Math.sin(t * F.bobSpeed) * F.bob;
  built.sparkle.scale.setScalar(F.sparklePulse[0] + F.sparklePulse[1] * Math.sin(t * F.sparklePulse[2]));
}
/** the probe of the tests (__bb.findMeshes): is the sticker drawn, is the sparkle */
export const findMeshes = () => ({ sticker: !!built && built.group.visible && built.sticker.visible, sparkle: !!built && built.group.visible && built.sparkle.visible });
