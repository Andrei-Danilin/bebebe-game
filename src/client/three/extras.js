// SPEC-078: the accessories in 3D — the kids' eight (`EXTRAS`, face and neck things, worn with any hat) and Dad's eight (`DAD_EXTRAS`, on top of any of his six looks), made of plain shapes the way the hats are, to match the pictures of art sheets 50 and 51.
// Each one is a group tagged `userData.extra = <id>` (the probe of the tests finds it there); its meshes are joined with the head's or the body's own by mergeModel, so an accessory costs no draw call. Client module.
import * as THREE from "three";
import { TAU } from "../../core/config.js";
import { KID_HEAD_R, LOOK } from "../look.js";
import { part, sphere } from "./materials.js";

const R = KID_HEAD_R;
const add = (g, mesh) => { g.add(mesh); return mesh; };
// a part of the group g: the geometry `geo` in a colour, with an outline of the given thickness, at [x, y, z] of the group's space → the mesh
const put = (g, geo, color, outline, [x, y, z]) => { const m = part(geo, color, outline); m.position.set(x, y, z); return add(g, m); };
// the shapes: a ball of radius r, a cylinder [top radius, bottom radius, height], a box [w, h, d], a torus (radius, tube, segments of the tube round, the arc of the ring)
const ball = (g, r, color, at, outline = 0.01) => put(g, sphere(r, 10, 8), color, outline, at);
const cyl = (g, size, color, at, outline = 0.012) => put(g, new THREE.CylinderGeometry(...size, 14), color, outline, at);
const box = (g, size, color, at, outline = 0.01) => put(g, new THREE.BoxGeometry(...size), color, outline, at);
const torus = (r, tube, segs, arc = TAU) => new THREE.TorusGeometry(r, tube, 6, segs, arc);

// ---------- the kids' (the head's own space: radius R, eyes at (±0.1, 0.04), the smile at y −0.08) ----------
// puts a part on the kid's face at (x, y), `out` off the skin, turned to lie on the head
function onFace(mesh, x, y, out = 0) {
  mesh.position.set(x, y, Math.sqrt(Math.max(0, R * R - x * x - y * y)) + out);
  mesh.rotation.set(-Math.asin(y / R), Math.asin(x / R), 0, "YXZ");
  return mesh;
}
// … and on the face, at [x, y, out]: a part lying on the head
const putFace = (g, geo, color, outline, [x, y, out]) => add(g, onFace(part(geo, color, outline), x, y, out));
// a ball may be squashed to `scale`, a ring is [radius, tube], a box may be tilted
const faceBall = (g, r, color, at, scale = [1, 1, 1]) => { const m = putFace(g, sphere(r, 10, 8), color, 0.008, at); m.scale.set(...scale); return m; };
const faceRing = (g, [r, tube], color, at) => putFace(g, torus(r, tube, 18), color, 0.006, at);
const faceBox = (g, size, color, at, tilt = 0) => { const m = putFace(g, new THREE.BoxGeometry(...size), color, 0.006, at); m.rotation.z = tilt; return m; };
// a star of ten points as a path: `r` the outer radius, `inner` the inner
function starPath(r, inner) {
  const path = new THREE.Path();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? inner : r;
    if (i) path.lineTo(Math.cos(a) * k, Math.sin(a) * k); else path.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  path.closePath();
  return path;
}
// a star-shaped frame (a star with a star-shaped hole), flat
function starFrame(ro, ri, depth) {
  const shape = new THREE.Shape(starPath(ro, ro * 0.45).getPoints());
  shape.holes.push(new THREE.Path(starPath(ri, ri * 0.45).getPoints().reverse()));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false });
}
const KID = {
  starshades: { at: "head", build(g) {                    // magenta star frames, a bridge
    for (const k of [-1, 1]) putFace(g, starFrame(0.09, 0.056, 0.02), "#d946a8", 0.008, [k * 0.105, 0.045, 0.012]);
    faceBox(g, [0.06, 0.014, 0.014], "#d946a8", [0, 0.055, 0.03]);
  } },
  facepaint: { at: "head", build(g) {                     // two stripes on each cheek: the world's green over white
    for (const k of [-1, 1]) {
      faceBall(g, 0.05, "#22c55e", [k * 0.15, 0.004, 0.012], [1.6, 0.3, 0.4]).rotation.z = k * 0.35;
      faceBall(g, 0.05, "#f8fafc", [k * 0.15, -0.058, 0.012], [1.6, 0.3, 0.4]).rotation.z = k * 0.35;
    }
  } },
  moustache: { at: "head", build(g) {                     // a brown curly moustache above the smile
    const c = "#6b3f23";
    for (const k of [-1, 1]) {
      faceBall(g, 0.06, c, [k * 0.056, -0.045, 0.014], [1.3, 0.55, 0.6]).rotation.z = k * 0.22;
      faceBall(g, 0.026, c, [k * 0.122, -0.022, 0.012]);
    }
  } },
  noseglasses: { at: "head", build(g) {                   // black round frames, bushy brows, a big pink nose
    for (const k of [-1, 1]) {
      faceRing(g, [0.062, 0.012], "#111111", [k * 0.1, 0.04, 0.02]);
      faceBox(g, [0.1, 0.03, 0.022], "#4a2f1a", [k * 0.1, 0.13, 0.014], -k * 0.12);
    }
    faceBox(g, [0.05, 0.014, 0.014], "#111111", [0, 0.05, 0.03]);
    faceBall(g, 0.055, "#f9a8b8", [0, -0.02, 0.05], [1, 1.2, 1.1]);
  } },
  snorkel: { at: "head", build(g, look) {                 // blue goggle frames, a yellow tube up the side, a strap over the forehead (the pirate's bandana covers the strap)
    for (const k of [-1, 1]) faceRing(g, [0.068, 0.017], "#2b86c5", [k * 0.1, 0.04, 0.02]);
    faceBox(g, [0.07, 0.03, 0.03], "#2b86c5", [0, 0.035, 0.03]);
    cyl(g, [0.018, 0.018, 0.34], "#facc15", [0.215, 0.14, 0.1]).rotation.z = -0.12;
    ball(g, 0.026, "#ef4444", [0.24, 0.31, 0.1]);
    if (look.acc !== "pirate") {
      const strap = put(g, torus(R + 0.005, 0.014, 24), "#1d4ed8", 0.006, [0, 0.075, 0]);
      strap.rotation.x = Math.PI / 2 + 0.25;
    }
  } },
  scarf: { at: "rig", build(g) {                          // a red and white striped scarf round the neck, one end hanging down the back
    const N = 6, y = 0.745;
    for (let i = 0; i < N; i++) {
      const stripe = put(g, torus(0.17, 0.056, 4, TAU / N + 0.03), i % 2 ? "#f8fafc" : "#dc2626", 0.008, [0, y, 0]);
      stripe.rotation.set(Math.PI / 2, 0, i * TAU / N);
    }
    box(g, [0.1, 0.25, 0.04], "#dc2626", [0.07, 0.63, -0.23]);
    for (const dy of [0.7, 0.62, 0.54]) box(g, [0.1, 0.035, 0.042], "#f8fafc", [0.07, dy, -0.23], 0.004);
  } },
  clownnose: { at: "head", build(g) {                     // a red ball
    faceBall(g, 0.058, "#ef4444", [0, -0.012, 0.05]);
    faceBall(g, 0.016, "#fecaca", [0.02, 0.012, 0.095]);
  } },
  cupcakehat: { at: "head", build(g, look) {               // a mini cupcake leaning out from the top of the head, beside any hat
    const C = LOOK.KID_EXTRA_LOOK.cupcake, a = C.angle, d = C.dome[look.acc] ?? C.bare;
    const c = add(g, new THREE.Group()); c.position.set(-Math.sin(a) * d, Math.cos(a) * d, 0); c.rotation.z = a;
    cyl(c, [0.055, 0.04, 0.06], "#f9a8d4", [0, 0.03, 0]);
    ball(c, 0.052, "#fff1f2", [0, 0.075, 0]).scale.y = 0.8;
    ball(c, 0.034, "#fff1f2", [0, 0.115, 0]);
    ball(c, 0.02, "#ef4444", [0, 0.15, 0]);
  } }
};
/** the kid's accessory: its group in the head or the rig (userData.extra = the id), or null for none */
export function addKidExtra(head, rig, look) {
  const item = Object.hasOwn(KID, look.extra) ? KID[look.extra] : null;   // (an own key only: an id such as "constructor" is none)
  if (!item) return null;
  const g = new THREE.Group(); g.userData.extra = look.extra;
  item.build(g, look);
  (item.at === "rig" ? rig : head).add(g);
  return g;
}

// ---------- Dad's (his head's own space; `P` = LOOK.DAD_EXTRA_LOOK of his look) ----------
const WHITE = "#f8fafc", GOLD = "#facc15", PINK = "#f472b6";
// a ring round the head at the band's height, as wide and deep as the band (rx × rz, `grow` more), a tube `tube` thick, squashed to `flat` of its height
function ring(g, P, { color, tube, flat, grow = 0 }) {
  const b = P.band, rx = b.rx + grow, rz = b.rz + grow, k = (rx + rz) / 2;
  const m = put(g, torus(1, tube / k, 28), color, 0.01, [0, b.y, 0]);
  m.rotation.x = Math.PI / 2; m.scale.set(rx, rz, k * flat);
  return m;
}
// the party hat's dots: colour, angle round the cone, height up it
const DOTS = /** @type {[string, number, number][]} */ ([["#ef4444", 0.8, 0.12], ["#3b82f6", 2.2, 0.22], ["#facc15", 3.6, 0.1], ["#22c55e", 5.0, 0.2], ["#14b8a6", 0.2, 0.32], ["#ef4444", 2.9, 0.34]]);
const DAD = {
  partyhat: { at: "head", build(g) {                       // a white cone with coloured dots and a pink pompom
    cyl(g, [0.005, 0.21, 0.5], WHITE, [0, 0.25, 0], 0.015);
    for (const [c, a, h] of DOTS) {
      const r = 0.21 * (1 - h / 0.5) + 0.01;
      ball(g, 0.036, c, [Math.cos(a) * r, h, Math.sin(a) * r], 0.004);
    }
    ball(g, 0.065, PINK, [0, 0.53, 0]);
  } },
  sweatband: { at: "head", build(g, P) {        // a thick red band with a white stripe
    ring(g, P, { color: "#dc2626", tube: 0.07, flat: 0.8 });
    ring(g, P, { color: WHITE, tube: 0.035, flat: 0.7, grow: 0.045 });
  } },
  chefhat: { at: "head", build(g) {                         // a white band and a puffy top
    cyl(g, [0.27, 0.26, 0.16], WHITE, [0, 0.04, 0], 0.015);
    ball(g, 0.2, WHITE, [0, 0.3, 0], 0.015);
    for (const a of [0.4, 1.97, 3.54, 5.11]) ball(g, 0.15, WHITE, [Math.cos(a) * 0.17, 0.2, Math.sin(a) * 0.17], 0.012);
  } },
  gradcap: { at: "head", build(g) {                          // a black cap with a flat board and a gold tassel
    cyl(g, [0.25, 0.27, 0.2], "#1f2937", [0, 0.06, 0]);
    const b = box(g, [0.78, 0.05, 0.78], "#111827", [0, 0.18, 0], 0.012); b.rotation.y = 0.5;
    ball(g, 0.03, GOLD, [0, 0.215, 0], 0.004);
    cyl(g, [0.008, 0.008, 0.26], GOLD, [0.33, 0.04, 0.12], 0.004);
    ball(g, 0.032, GOLD, [0.33, -0.1, 0.12], 0.004);
  } },
  lei: { at: "body", build(g, P) {                           // a garland of pink and yellow flowers over the chest (the body's own space: a capsule of radius 0.46)
    const L = P.lei;
    for (let i = 0; i < L.n; i++) {
      const a = i / L.n * TAU, y = L.y - L.dip * Math.max(0, Math.cos(a)), over = Math.max(0, Math.abs(y) - 0.175), r = Math.sqrt(0.46 * 0.46 - over * over) + 0.035;
      ball(g, 0.07, i % 2 ? GOLD : "#ec4899", [Math.sin(a) * r, y, Math.cos(a) * r], 0.01).scale.z = 0.65;
    }
  } },
  earmuffs: { at: "head", build(g, P) {                       // a navy band over the top and two fluffy blue muffs
    const e = P.ears + 0.06, band = put(g, torus(e, 0.03, 24, Math.PI), "#1e3a8a", 0.008, [0, 0, 0]);
    band.scale.y = (P.top + 0.08) / e;
    for (const k of [-1, 1]) {
      ball(g, 0.15, "#60a5fa", [k * (P.ears + 0.04), 0, 0], 0.015).scale.set(0.6, 1, 0.9);
      ball(g, 0.1, "#93c5fd", [k * (P.ears + 0.075), 0, 0.02], 0.006);
    }
  } },
  curlers: { at: "head", build(g, P) {                        // four pink rollers in a row over the forehead
    [0.05, 0.28, 0.5, 0.72].forEach(f => {
      const y = (P.top + 0.05) * Math.cos(f), z = (P.band.rz + 0.05) * Math.sin(f);
      cyl(g, [0.07, 0.07, 0.3], PINK, [0, y, z]).rotation.z = Math.PI / 2;
      cyl(g, [0.075, 0.075, 0.07], "#f9a8d4", [0, y, z], 0.006).rotation.z = Math.PI / 2;
    });
  } },
  cupcakecrown: { at: "head", build(g) {                       // a gold crown holding a pink cupcake with a cherry
    cyl(g, [0.27, 0.25, 0.12], GOLD, [0, 0.02, 0]);
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU, x = Math.cos(a) * 0.24, z = Math.sin(a) * 0.24;
      put(g, new THREE.ConeGeometry(0.06, 0.2, 6), GOLD, 0.01, [x, 0.17, z]);
      ball(g, 0.026, GOLD, [x, 0.29, z], 0.004);
    }
    cyl(g, [0.17, 0.12, 0.16], "#f9a8d4", [0, 0.14, 0]);
    ball(g, 0.2, PINK, [0, 0.27, 0]).scale.y = 0.8;
    ball(g, 0.11, "#fff1f2", [0, 0.39, 0]);
    ball(g, 0.05, "#ef4444", [0, 0.48, 0]);
  } }
};
const HATS_ON_TOP = new Set(["partyhat", "chefhat", "gradcap", "cupcakecrown"]);
/** Dad's accessory on the head `head` (his torso `body` for the garland): its group (userData.extra = the id), or null for none. `look` is the id of his look (BIG_SKINS) */
export function addDadExtra(head, body, look, id) {
  const item = Object.hasOwn(DAD, id) ? DAD[id] : null;
  if (!item) return null;
  const P = { ...LOOK.DAD_EXTRA_LOOK.base, ...LOOK.DAD_EXTRA_LOOK[look] }, g = new THREE.Group(); g.userData.extra = id;
  item.build(g, P);
  if (HATS_ON_TOP.has(id)) { g.position.y = P.top - 0.03; g.scale.setScalar(P.hat); }
  (item.at === "body" ? body : head).add(g);
  return g;
}
