// SPEC-039 (from three/sync.js): the 3D meshes of the items on the ground, the flying world items (SPEC-043), the bonus stars, the coins of the coin rain (SPEC-051) and the flying kisses — one group and one id → mesh
// map each, emptied when a game is rebuilt (three/characters.js) and filled each frame (three/sync.js). Held here so the builder and the
// sync need not import each other. Client module.
import * as THREE from "three";
import { disposeTree, sharedTex } from "./materials.js";
import { scene } from "./setup.js";

// SPEC-112: a pickup (an item, a star, a kiss) is a copy of one prototype per kind: built once, copied for each spawn — Object3D.clone shares the geometries and the materials, so nothing is made on the GPU, and nothing freed
// when it is picked up: the prototype's geometries are marked shared (disposeTree skips them) and its materials are not own. `link` points the copy's userData at its own parts (userData is copied as JSON: the prototype holds
// no part). The kinds of a tier with other shadow flags are other prototypes (the caller's key).
const prototypes = new Map();
export function copyOf(key, build, link) {
  let p = prototypes.get(key);
  if (!p) {
    p = build();
    p.traverse(o => {
      if (o.geometry) sharedTex(o.geometry);   // (marks a geometry as well as a texture: disposeTree never frees it)
      if (o.material) o.material.userData.own = false;
      for (const k of Object.keys(o.userData)) if (o.userData[k] && o.userData[k].isObject3D) delete o.userData[k];
    });
    prototypes.set(key, p);
  }
  const g = p.clone(true);
  link(g);
  return g;
}
export let itemGroup = new THREE.Group();
export const itemMeshes = new Map();
export function clearItemMeshes() { scene.remove(itemGroup); disposeTree(itemGroup); itemGroup = new THREE.Group(); scene.add(itemGroup); itemMeshes.clear(); }
export let shotGroup = new THREE.Group();
export const shotMeshes = new Map();
export function clearShotMeshes() { scene.remove(shotGroup); disposeTree(shotGroup); shotGroup = new THREE.Group(); scene.add(shotGroup); shotMeshes.clear(); }
export let starGroup = new THREE.Group();
export const starMeshes = new Map();
export function clearStarMeshes() { scene.remove(starGroup); disposeTree(starGroup); starGroup = new THREE.Group(); scene.add(starGroup); starMeshes.clear(); }
export let kissGroup = new THREE.Group();
export const kissMeshes = new Map();
export function clearKissMeshes() { scene.remove(kissGroup); disposeTree(kissGroup); kissGroup = new THREE.Group(); scene.add(kissGroup); kissMeshes.clear(); }
export let coinGroup = new THREE.Group();   // SPEC-051: the coins of the rain (three/rain3d.js)
export const coins = { parts: null, cap: 0, n: 0 };   // SPEC-112: the four InstancedMeshes of the coins (one per part), the room they were made with and how many coins are drawn (three/rain3d.js)
export function clearCoinMeshes() { scene.remove(coinGroup); disposeTree(coinGroup); coinGroup = new THREE.Group(); scene.add(coinGroup); coins.parts = null; coins.cap = coins.n = 0; }
