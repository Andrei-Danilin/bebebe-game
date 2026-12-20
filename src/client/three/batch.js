// SPEC-040 AC 2 / AC 5 (RR-42, RR-50): fewer draw calls for the map. After buildMap3D has made the whole map as hundreds of small
// meshes, batchMap draws all that stand still as InstancedMeshes: one per (geometry, material, shadow flags), the instance matrices being
// the meshes' world matrices — the outline hulls included (each hull has its own scale and shift, they are just more instances of the
// part's shape). The original meshes stay in the scene graph, hidden (visible = false): tests and probes that walk the graph (look3D)
// still find every part and hull; three.js does not draw an invisible object, nor cast its shadow.
//
// Trees and bushes fade when a Little One or the Big One is behind them. A fading object is drawn from its own transparent materials
// (ownMat(…, true): the same toon colour with alpha), and only while it fades; the rest of the time it is the instanced, opaque twin
// (the same colour from the shared toon(colour) material, the hulls from the shared OUTLINE) — so a tree is transparent "until a fade
// starts, then while fading, and opaque again when it is fully back" (AC 5). Switching is setFading(): the twin's instances are zeroed
// (a zero-scale matrix draws nothing and casts nothing) and the object's own meshes are shown, or the other way round.
// Client module.

import * as THREE from "three";
import { LOOK } from "../look.js";
import { geoKey, gradTex, OUTLINE, sharedGeo, toon } from "./materials.js";
import { shadowsOn } from "./setup.js";

const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
// A part that a batch draws is taken off the camera's layer instead of being hidden: an invisible mesh hides its children too, and a part's outline
// hull is its child — one that was not joined with the others (a lone hull) must go on being drawn. three.js tests the layer of each object on its
// own, in the colour pass and in the shadow pass.
const RETIRED = 5;
const retire = o => { o.layers.set(RETIRED); o.userData.batched = true; };
// SPEC-095 AC 3: a retired original is never drawn and never moves again, so the per-frame matrix update must not walk it. A subtree that holds only
// retired meshes (a part and its hull, or a whole tree's worth of parts) gets a do-nothing updateMatrixWorld on its top node: the walk stops there and
// the nodes keep the matrices they had when they were retired (the graph itself is untouched: tests and probes still find every part and hull). A lone
// hull that is still drawn is not retired, so its parent and the ancestors stay in the walk. Called once the batches of a map or a model are made.
// A frozen node may still be DRAWN (a fading tree's originals are shown again by setFading) — only its matrices stop. So a frozen subtree must never
// move or gain a child: whoever needs to change one first un-freezes its top node (`delete o.updateMatrixWorld`).
const noUpdate = () => {};
// a retired mesh, or a group of such (a mesh still drawn, or an empty group, is not dead; a retired mesh's own hull children must be dead too)
function isDead(o) {
  if (o.userData.bone || (o.isMesh ? !o.userData.batched : o.children.length === 0)) return false;   // (a bone of a model's skeleton moves: its matrix is read every frame)
  return o.children.every(isDead);
}
// SPEC-112: a dead subtree is also hidden at its top (visible = false: the renderer's walk stops there instead of visiting hundreds of retired parts a frame; `retiredTop` marks the node for the tests that draw the originals
// once). What setFading shows again — the originals of a fading tree or bush, `userData.fade` — and the nodes above them stay visible; the rest of such a subtree is hidden node by node.
const hide = o => { o.visible = false; o.userData.retiredTop = true; };   // (the tests that draw the originals once show the nodes marked so)
const holdsFade = o => !!o.userData.fade || o.children.some(holdsFade);
function hideDead(o) {
  if (holdsFade(o)) { for (const c of o.children) hideDead(c); return; }
  hide(o);
}
// a fade object whose parts were not all batched (a mirrored one) stays what it was: its own meshes, shown; the others' originals are hidden until they fade (setFading)
function settleFades(fades) {
  for (const f of fades) {
    if (f.inst.length) { f.own.forEach(hide); continue; }
    f.fading = true;
    for (const o of f.own) o.layers.set(0);
  }
}
function freezeRetired(o) {
  for (const c of o.children) { if (isDead(c)) { c.updateMatrixWorld = noUpdate; hideDead(c); } else freezeRetired(c); }
}
/** whether the per-frame matrix update walks this node (false: it is under a frozen subtree's top node, or is one) */
export const isFrozen = o => o.updateMatrixWorld === noUpdate;
// SPEC-095: with no shadow map (touch devices) every shadow flag of a map or a model is cleared before it is batched: the flags mean nothing there, yet a
// receiving and a non-receiving mesh of one material would be two programs and two batches
function dropShadows(root) {
  if (!shadowsOn()) root.traverse(o => { o.castShadow = false; o.receiveShadow = false; });
}
// the outline's instanced hulls and its plain ones are two programs of one material: two materials keep each kind together in the draw order
const OUTLINE_INST = OUTLINE.clone();
const instMat = m => (m === OUTLINE ? OUTLINE_INST : m);
const INSTANCE_MIN = 6;                         // a shape used at least this often (a tree, a fence post) is instanced; fewer are joined by material with the other parts
const twins = new Map();                        // "colour|side" → the opaque material a fading material goes back to (shared by all objects, never freed)
function opaqueTwin(mat) {
  const hex = "#" + mat.color.getHexString();
  if (mat.side === THREE.FrontSide) return toon(hex);
  const k = hex + "|" + mat.side;
  let m = twins.get(k);
  if (!m) { m = new THREE.MeshToonMaterial({ color: hex, gradientMap: gradTex, side: mat.side }); twins.set(k, m); }
  return m;
}

/** a fade object: { g, mats, a, fading, meshes (its own meshes: the ones drawn while it fades), inst: [{ im, i, mtx }] } */
function fadeMeshesOf(f) {
  const own = new Set(f.mats), outlines = new Set(f.mats.map(m => m.userData.outline));
  const list = [];
  f.g.traverse(o => { if (o.isMesh && (own.has(o.material) || outlines.has(o.material))) list.push(o); });
  return list;
}

// switches one fade object between its two drawings (true: its own transparent meshes; false: the opaque instances)
export function setFading(f, on) {
  if (f.fading === on) return;
  f.fading = on;
  for (const o of f.own) { o.layers.set(on ? 0 : RETIRED); o.visible = on; }   // (SPEC-112: a fade object's originals are hidden while the instances are drawn: the renderer's walk skips them)
  for (const q of f.inst) q.im.setMatrixAt(q.i, on ? ZERO : q.mtx);
  for (const q of f.inst) q.im.instanceMatrix.needsUpdate = true;
}

// a mesh that stands still, opaque, with a material of its own kind (own materials — the roofs' and the fading ones, transparent — never)
const batchable = o => o.isMesh && !o.isInstancedMesh && o.visible && !o.isSkinnedMesh && o.material && !o.material.isShaderMaterial && !Array.isArray(o.material)
  && !o.material.transparent && o.renderOrder === 0 && o.frustumCulled && o.matrixWorld.determinant() > 0;
// the hatching shader (materials.js) reads the world position and normal without the instance matrix: hatched parts are joined, not instanced

/** @param {any} root  @param {{ skip?: Set<any>, fades?: any[] }} opts
 *  skip — subtrees that are animated or have their own rules (the roofs, the water waves); fades — the trees and bushes
 *  @returns {{ instanced: number, batches: number, hidden: number }} */
export function batchMap(root, { skip = new Set(), fades = [] } = {}) {
  dropShadows(root);
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map();                      // key → [{ o, mat, mtx, fade }]
  const add = (o, mat, fade) => {
    o.geometry = sharedGeo(o.geometry);
    const gk = geoKey(o.geometry) || o.geometry.uuid;
    const key = [gk, mat.uuid, o.castShadow ? 1 : 0, o.receiveShadow ? 1 : 0].join("|");
    let a = groups.get(key);
    if (!a) groups.set(key, a = []);
    a.push({ o, mat, mtx: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), fade });
  };
  const fadeOf = new Map();                      // mesh → its fade object
  for (const f of fades) { f.meshes = fadeMeshesOf(f); f.own = []; f.inst = []; f.fading = false; for (const o of f.meshes) fadeOf.set(o, f); }
  const visit = o => {
    if (skip.has(o)) return;
    if (o.isMesh) {
      const f = fadeOf.get(o);
      if (f) { if (o.matrixWorld.determinant() > 0) { add(o, o.userData.hull ? OUTLINE : opaqueTwin(o.material), f); f.own.push(o); o.userData.fade = true; } }
      else if (batchable(o)) add(o, o.material, null);
    }
    for (const c of o.children) visit(c);                       // a part's outline hull is its child
  };
  visit(root);
  let instanced = 0, batches = 0;
  const singles = new Map();                     // (material, shadow flags) → the lone meshes, joined below
  for (const list of groups.values()) {
    const fadeList = list.some(q => q.fade), hatched = !!list[0].mat.userData.hatch;
    if (hatched || (list.length < INSTANCE_MIN && !fadeList)) {   // a few static parts of a shape (and any hatched one) are joined with the others of their material; a fading one must have its opaque twin
      for (const q of list) {
        const k = joinKey(q.o);
        let a = singles.get(k);
        if (!a) singles.set(k, a = []);
        a.push(q.o);
      }
      continue;
    }
    const first = list[0], im = new THREE.InstancedMesh(first.o.geometry, instMat(first.mat), list.length);
    im.castShadow = first.o.castShadow; im.receiveShadow = first.o.receiveShadow;
    list.forEach((q, i) => {
      im.setMatrixAt(i, q.mtx);
      if (q.fade) q.fade.inst.push({ im, i, mtx: q.mtx });
      retire(q.o);
    });
    im.instanceMatrix.needsUpdate = true;
    root.add(im);
    instanced += list.length; batches++;
  }
  for (const list of singles.values()) if (list.length > 1) instanced += joinMeshes(root, list, inv) && list.length;
  settleFades(fades);
  freezeRetired(root);
  return { instanced, batches, hidden: instanced };
}

// SPEC-112: a small thing that is made once and copied (a pickup's prototype): the parts of `root` of one material are joined into one mesh and the hulls into another (batchMap), then the originals — retired, hidden,
// never drawn — are cut off, so the copies carry only what is drawn. The vertices are in root's own space: root may move, turn and scale afterwards.
function dropRetired(o) {
  for (const c of [...o.children]) { if (isDead(c)) o.remove(c); else dropRetired(c); }
}
export function joinParts(root) {
  batchMap(root);
  dropRetired(root);
}

/** the opacity a fade object shows, for the probes: drawn from which material */
export function fadeState(f) {
  const drawn = f.fading ? f.meshes[0] && f.meshes[0].material : f.inst[0] && f.inst[0].im.material;
  return { a: +f.a.toFixed(3), fading: !!f.fading, transparent: !!(drawn && drawn.transparent), instanced: !f.fading && f.inst.length > 0 };
}

// ---------- SPEC-040 AC 2, SPEC-102: a character is a few skinned meshes ----------
// A model is a few moving nodes (the rig, two legs, two arms, the head, the cape, the mouth, the brows) each carrying a dozen small meshes
// — a part and its outline hull each, a mesh per colour of the face, the hair, the hat, the outfit. mergeModel (SPEC-040) joined, per moving node,
// the meshes of one material into one mesh in that node's own space: a draw call per node and material (13 for a Little One). SPEC-102 joins them
// across the nodes: the moving nodes are the bones of one skeleton, every vertex belongs to the node its part was on (weight 1: a rigid part, as
// it moved before), so the model costs a draw call per material — the colours of all its parts (one vertex-coloured toon mesh) and the outline hulls
// of all of them (one mesh). The materials are the very same objects (the cloak, the blush and the colour changes of a boss still work on them) and
// the original meshes stay in the graph, hidden. What is not joined: a part that is hidden when the model is built (boots, the cast, the shield, the
// ghost: switched on and off during play), the things the game switches or moves by themselves (m.dyn: gloves, the dizzy stars, the blush, the sweat,
// the blink light), transparent ones, mirrored ones.
const normalM = new THREE.Matrix3(), vv = new THREE.Vector3();
// Parts of different colours are joined into one mesh when their material is a plain toon one (toon(colour): the shared 2-tone gradient, front
// faces, no emission, not changed during play): the colour of each part goes into a vertex colour and the mesh is drawn with this one
// material — the same colour times the same light, one draw call (and one shadow draw) instead of one per colour.
const VERTEX_TOON = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradTex });
// a skinned mesh has materials of its own: three.js keeps one program per material, and a material drawn by skinned and by plain meshes in one frame would
// have its program looked up again at every change of kind (the same reason as OUTLINE_INST). A model's own materials (the cloak's, the boss's) are used by skinned meshes only.
const SKIN_MAT = new Map([[VERTEX_TOON, VERTEX_TOON.clone()], [OUTLINE, OUTLINE.clone()]]);
const plainToon = m => m.isMeshToonMaterial && !m.userData.own && !m.userData.hatch && !m.transparent && m.side === THREE.FrontSide && m.gradientMap === gradTex && m.emissive.getHex() === 0 && !m.map;
const joinKey = o => (plainToon(o.material) ? "vc" : o.material.uuid) + "|" + (o.castShadow ? 1 : 0) + "|" + (o.receiveShadow ? 1 : 0);
// joins the meshes of one material into one mesh of `parent` (inv: the inverse of the parent's world matrix: the vertices go into its space); the originals are hidden.
// `skin` (the pending skinning of mergeModels: bone — mesh → the index of its bone, meshes — the SkinnedMeshes made, bound later): a SkinnedMesh, each part's vertices weighted to its own bone.
// Returns the number of meshes joined
function joinMeshes(parent, list, inv, skin = null) {
  const first = list[0], vc = plainToon(first.material), geo = joinedGeometry(list, inv, vc);
  const material = vc ? VERTEX_TOON : first.material;
  let mesh;
  if (skin) {
    weigh(geo, list, skin.bone);
    mesh = new THREE.SkinnedMesh(geo, SKIN_MAT.get(material) || material);
    skin.meshes.push(mesh);
  } else mesh = new THREE.Mesh(geo, material);
  parent.add(mesh);
  mesh.castShadow = first.castShadow; mesh.receiveShadow = first.receiveShadow; mesh.userData.joined = list.length;
  for (const o of list) retire(o);
  return list.length;
}
// the parts' geometries in one, in the space of the parent (inv: the inverse of its world matrix); `vc`: each part's colour goes into the vertices
function joinedGeometry(list, inv, vc) {
  const lit = list[0].material.side !== THREE.BackSide && !list[0].material.isMeshBasicMaterial;
  const parts = list.map(o => { const tmp = !!o.geometry.index, g = tmp ? o.geometry.toNonIndexed() : o.geometry; return { g, tmp, mtx: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld) }; });
  const n = parts.reduce((s, p) => s + p.g.attributes.position.count, 0), out = { pos: new Float32Array(n * 3), nor: lit ? new Float32Array(n * 3) : null, col: vc ? new Float32Array(n * 3) : null };
  let at = 0;
  parts.forEach((part, pi) => { at = copyPart(part, vc ? list[pi].material.color : null, out, at); });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(out.pos, 3));
  if (out.nor) geo.setAttribute("normal", new THREE.BufferAttribute(out.nor, 3));
  if (out.col) geo.setAttribute("color", new THREE.BufferAttribute(out.col, 3));
  return geo;
}
// one part's vertices (and normals, and its colour `cl`) into the joined arrays from vertex `at`; returns the next free vertex
function copyPart({ g, tmp, mtx }, cl, { pos, nor, col }, at) {
  const p = g.attributes.position, nr = g.attributes.normal;
  normalM.getNormalMatrix(mtx);
  for (let i = 0; i < p.count; i++, at++) {
    vv.fromBufferAttribute(p, i).applyMatrix4(mtx); pos[at * 3] = vv.x; pos[at * 3 + 1] = vv.y; pos[at * 3 + 2] = vv.z;
    if (nor && nr) { vv.fromBufferAttribute(nr, i).applyMatrix3(normalM).normalize(); nor[at * 3] = vv.x; nor[at * 3 + 1] = vv.y; nor[at * 3 + 2] = vv.z; }
    if (col) { col[at * 3] = cl.r; col[at * 3 + 1] = cl.g; col[at * 3 + 2] = cl.b; }
  }
  if (tmp) g.dispose();
  return at;
}
// skin weights of a joined geometry: the vertices of each part (in the order of `list`) belong fully to the bone of that part (`bone`: mesh → bone index)
function weigh(geo, list, bone) {
  const idx = new Uint16Array(geo.attributes.position.count * 4), wgt = new Float32Array(idx.length);
  let at = 0;
  for (const o of list) {
    const end = at + (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count);
    for (; at < end; at++) { idx[at * 4] = bone.get(o); wgt[at * 4] = 1; }
  }
  geo.setAttribute("skinIndex", new THREE.BufferAttribute(idx, 4));
  geo.setAttribute("skinWeight", new THREE.BufferAttribute(wgt, 4));
}
// one skeleton for all the models (a bone texture is uploaded once a frame, not once a model): mergeModels binds every skinned mesh to it at the end
function mergeModel(m, skin) {
  dropShadows(m.root);
  m.root.updateMatrixWorld(true);
  const bones = new Map();                          // bone → its number among this model's bones
  for (const b of [m.rig, ...m.legs, ...m.arms, m.head, m.cape, m.face && m.face.mouth, ...(m.face ? m.face.brows : [])]) if (b && !bones.has(b)) bones.set(b, bones.size);
  const dyn = new Set([m.cast, m.ghost, m.bubble, m.ring, m.dizzyStars, m.stars, m.sweat, m.blink, m.cheeks, ...(m.gloveParts || []), ...(m.boots || [])].filter(Boolean));
  const lists = new Map();                          // key → [mesh]
  const first = skin.bones.length;                  // (this model's bones are the ones from here)
  const visit = (o, d) => {
    if (dyn.has(o) || !o.visible) return;
    if (bones.has(o)) d = o;
    if (o.isMesh && d && !o.isInstancedMesh && o.material && !Array.isArray(o.material) && !o.material.transparent && !o.material.isShaderMaterial
        && o.matrixWorld.determinant() > 0 && o.geometry.attributes.position) {
      const key = joinKey(o);
      let a = lists.get(key);
      if (!a) lists.set(key, a = []);
      a.push(o);
      skin.bone.set(o, first + bones.get(d));
    }
    for (const c of o.children) visit(c, d);
  };
  visit(m.root, null);
  for (const b of bones.keys()) { b.userData.bone = true; skin.bones.push(b); skin.inverses.push(new THREE.Matrix4().copy(b.matrixWorld).invert()); }
  const inv = new THREE.Matrix4().copy(m.root.matrixWorld).invert();
  let joined = 0;
  for (const list of lists.values()) {
    if (list.length < 2) continue;
    joined += joinMeshes(m.root, list, inv, skin);
  }
  return joined;
}
// the pose a skinned mesh can reach is not the pose of the build: its sphere (the one three.js culls it by) is a fixed one in the space of the model's root, centred on the root
// and big enough for the farthest vertex of the build pose lifted by the rig's largest offset (on Dad's back, a hop) and its pulse (LOOK.CHAR_SPHERE)
function poseSphere(mesh) {
  mesh.geometry.computeBoundingSphere();
  const g = mesh.geometry.boundingSphere, { lift, scale } = LOOK.CHAR_SPHERE;
  return new THREE.Sphere(new THREE.Vector3(), (g.center.length() + g.radius + lift) * scale);
}
// called once by buildCharacters with ALL the models of the level: a model never joins or leaves the shared skeleton alone (the bones and their inverses are one list; rebuild them all)
export function mergeModels(models) {
  const skin = { bones: [], inverses: [], bone: new Map(), meshes: [] };
  let joined = 0;
  for (const m of models) joined += mergeModel(m, skin);
  const skeleton = new THREE.Skeleton(skin.bones, skin.inverses);
  for (const mesh of skin.meshes) {
    mesh.bind(skeleton, mesh.parent.matrixWorld);   // (the vertices are in the space of the model's root; the bone inverses are those of the build pose)
    mesh.boundingSphere = poseSphere(mesh);
  }
  for (const m of models) freezeRetired(m.root);
  return joined;
}
