// SPEC-077: the secrets' 3D parts, drawn over the poses syncScene has just set (sync.js) — Dad's yawn and his snow cap, a dizzy head, the ice-cream cone in a kid's hand and the surfboard under his feet. The props are made by code
// the first time they are wanted, belong to the model (freed with it) and are only shown or hidden after. Client module.
import * as THREE from "three";
import { G } from "../../core/active.js";
import { TAU } from "../../core/config.js";
import { LOOK } from "../look.js";
import { capOn, coneOn, jokeOn } from "../secrets.js";
import { modelOf } from "./characters.js";
import { part, sphere } from "./materials.js";

const S = LOOK.SECRET_LOOK;
const props = new WeakMap();   // a model → { cap, cone, board }: the props it has been given
function makeCap() {
  const C = S.cap, g = new THREE.Group(), dome = part(new THREE.SphereGeometry(C.r, 18, 10, 0, TAU, 0, Math.PI * C.arc), C.color, 0.02);
  const band = part(new THREE.TorusGeometry(C.r * C.bandR, 0.04, 6, 24), C.band, 0.012), pom = part(sphere(C.pom, 10, 8), C.color, 0.015);
  band.rotation.x = Math.PI / 2; band.position.y = C.r * C.bandY; pom.position.y = C.r + C.pom * 0.5;
  g.add(dome, band, pom); g.position.y = C.y; g.rotation.x = C.tilt;
  return g;
}
function makeCone() {
  const C = S.cone, g = new THREE.Group(), waffle = part(new THREE.ConeGeometry(0.055, 0.17, 8), C.cone, 0.012), scoop = part(sphere(0.07, 10, 8), C.scoop, 0.012);
  waffle.rotation.x = Math.PI; waffle.position.y = -0.07; scoop.position.y = 0.05;
  g.add(waffle, scoop); g.position.set(0, C.y, C.z);
  return g;
}
function makeBoard() {
  const C = S.board, board = part(new THREE.CapsuleGeometry(C.w / 2, C.l, 4, 10), C.color, 0.015), stripe = part(new THREE.BoxGeometry(0.05, C.l * 0.9, 0.05), C.stripe, 0);
  board.rotation.x = Math.PI / 2; board.scale.set(1, 1, 0.25); stripe.position.z = 0.04; board.add(stripe); board.position.y = 0.03;
  return board;
}
// the prop `key` of model m: made and put on `parent` when wanted, shown while wanted
function want(m, key, on, parent, make) {
  let p = props.get(m);
  if (!p) props.set(m, p = {});
  if (!p[key] && on) parent.add(p[key] = make());
  if (p[key]) p[key].visible = on;
}
function kidParts(m, l, t) {
  const cone = coneOn(l.slot), board = !!jokeOn("surf", l.slot);
  want(m, "cone", cone, m.arms[1], makeCone);
  want(m, "board", board, m.root, makeBoard);
  if (cone) m.arms[1].rotation.x = S.cone.arm;
  if (board) m.rig.position.y += S.board.lift;
  if (!jokeOn("dizzy", l.slot)) return;
  m.dizzyStars.visible = true; m.dizzyStars.rotation.y = t * S.spin;                  // stars over the head and a wobbling head, the same as when a kid is thrown out of Dad's house — but the kid goes on
  m.head.rotation.z = Math.sin(t * S.wobbleSpeed) * S.wobble;
}
function dadParts(m) {
  want(m, "cap", capOn(), m.head, makeCap);
  const yawn = jokeOn("sleepy", "big");
  if (!yawn || yawn.t >= S.yawnTime) return;
  m.head.rotation.x = S.yawnHead;                                                     // the head back and the arms out wide
  m.arms[0].rotation.z = -S.yawnArms; m.arms[1].rotation.z = S.yawnArms;
}
/** every frame (three/sync.js syncScene, after the poses): t — seconds */
export function syncSecrets3D(t) {
  for (const l of G.littles) { const m = modelOf(l); if (m) kidParts(m, l, t); }
  const b = modelOf(G.big);
  if (b) dadParts(b);
}
/** the probe of the tests (__bb.secretMeshes): which props are shown — Dad's cap, the slots with a cone, the slots on a board */
export function secretMeshes() {
  const on = (e, key) => !!props.get(modelOf(e))?.[key]?.visible;
  return { cap: on(G.big, "cap"), cones: G.littles.filter(l => on(l, "cone")).map(l => l.slot), boards: G.littles.filter(l => on(l, "board")).map(l => l.slot) };
}
