// SPEC-095: soft round shadows ("blobs") under the characters where there is no shadow map — touch devices (setup.js `shadowsOn()` is false there).
// One InstancedMesh (one draw call, one shared flat disc and one radial texture drawn by code) for every Little One, the Big One (a boss too), the
// pickups and the bonus stars; syncBlobs() puts one disc under each visible one every frame, smaller the higher it is off the ground. Trees, walls and
// houses get none. On the computer nothing is made. Client module.

import * as THREE from "three";
import { G } from "../../core/active.js";
import { LOOK } from "../look.js";
import { bossScale, modelOf } from "./characters.js";
import { itemMeshes, starMeshes } from "./pools.js";
import { scene, shadowsOn } from "./setup.js";
import { sharedTex } from "./materials.js";

const MAX = 48;                                // Little Ones, the Big One, pickups and stars on screen at once, with room to spare
let mesh = /** @type {any} */ (null);              // the InstancedMesh (three.js is untyped here)
const mtx = new THREE.Matrix4();

// the radial texture: white, opaque in the middle, soft to nothing at the rim (the material's colour and opacity make the shadow)
function blobTexture() {
  const L = LOOK.BLOB_LOOK, n = L.tex, cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const c = cv.getContext("2d"), g = c.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(1 - L.soft, "rgba(255,255,255,0.85)"); g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g; c.fillRect(0, 0, n, n);
  return sharedTex(new THREE.CanvasTexture(cv));
}
// called by initSync (so once, by main.js), after the renderer exists
export function initBlobs() {
  if (shadowsOn()) return;
  const L = LOOK.BLOB_LOOK, geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);   // a flat disc of radius 1 on the ground
  const mat = new THREE.MeshBasicMaterial({ color: L.color, map: blobTexture(), opacity: L.alpha, transparent: true, depthWrite: false });
  mesh = new THREE.InstancedMesh(geo, mat, MAX);
  mesh.frustumCulled = false; mesh.renderOrder = -1; mesh.count = 0;                   // (before the rings and the cones; instances move every frame)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
}
// the blobs of this frame (called by syncScene once the poses are set)
export function syncBlobs() {
  if (!mesh) return;
  const L = LOOK.BLOB_LOOK;
  let n = 0;
  const put = (x, z, r, rise) => {
    if (n >= MAX) return;
    r /= 1 + Math.max(0, rise) * L.shrink;
    mtx.makeScale(r, 1, r).setPosition(x + L.dx, L.y, z + L.dz);
    mesh.setMatrixAt(n++, mtx);
  };
  for (const l of G.littles) {
    const m = modelOf(l);
    if (m && m.root.visible && l.hugAnim <= 0) put(m.root.position.x, m.root.position.z, L.little, m.rig.position.y);   // (on Dad's back: his own blob is enough)
  }
  const bm = modelOf(G.big);
  if (bm && bm.root.visible) put(bm.root.position.x, bm.root.position.z, L.big * bossScale(G.big), bm.rig.position.y);
  for (const g of itemMeshes.values()) if (g.visible) put(g.position.x, g.position.z, L.item, g.userData.body.position.y);
  for (const g of starMeshes.values()) if (g.visible) put(g.position.x, g.position.z, L.item, g.userData.body.position.y);
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
}
/** the tests: what is under whom this frame (x, z in cells; r the radius drawn), null where the picture has no blobs */
export const blobInfo = () => {
  if (!mesh) return null;
  const out = [], v = new THREE.Vector3();
  for (let i = 0; i < mesh.count; i++) { mesh.getMatrixAt(i, mtx); v.setFromMatrixPosition(mtx); out.push({ x: +v.x.toFixed(3), y: v.y, z: +v.z.toFixed(3), r: +new THREE.Vector3().setFromMatrixScale(mtx).x.toFixed(3) }); }
  return { count: mesh.count, drawn: mesh.visible && mesh.parent === scene, blobs: out };
};
