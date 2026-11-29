// SPEC-051: the coins of the coin rain in 3D — gold discs that fall from the sky, bounce once, spin and glint like the bonus stars; a taken coin is gone, the coins left at the
// end fly up and fade (RAIN.FADE). Only reads the game (G.rain) and the client's fade clock (ui.rainFadeT). Client module.
import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { LOOK } from "../look.js";
import { ui } from "../state.js";
import { coinGroup, coinMeshes } from "./pools.js";
import { disposeTree, ownMat, part, sphere, toon } from "./materials.js";
import { P } from "./setup.js";
import { G } from "../../core/active.js";

// a coin: a gold disc standing on its edge (it faces the camera a little), a lighter rim, a white glint that flashes, a ring of light on the ground
function makeCoinMesh() {
  const R = LOOK.RAIN_LOOK, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const gold = ownMat("#facc15", true); gold.emissive = new THREE.Color("#a16207"); gold.emissiveIntensity = 0.4;
  const spin = new THREE.Group(); body.add(spin);
  const disc = part(new THREE.CylinderGeometry(R.coin, R.coin, 0.08, 22), "", 0.03, gold); disc.rotation.x = Math.PI / 2; spin.add(disc);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R.coin * 0.82, 0.025, 6, 22), toon("#fde68a")); spin.add(rim);
  const glint = new THREE.Mesh(sphere(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false })); glint.material.userData.own = true;
  glint.position.set(-R.coin * 0.4, R.coin * 0.45, 0.07); spin.add(glint);
  const rm = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.5, depthWrite: false }); rm.userData.own = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(R.coin * 0.9, R.coin * 1.3, 18), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  Object.assign(g.userData, { body, spin, glint, ring, gold });
  body.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// how high a coin is (cells) at seconds t of the rain: it falls from `sky` over RAIN_LOOK.fall s ending at its landing second, then bounces once, small
function heightOf(c, t) {
  const R = LOOK.RAIN_LOOK, k = (t - (c.land - R.fall)) / R.fall;
  if (k <= 0) return R.sky;
  if (k < 1) return R.sky * (1 - k * k);
  const b = (k - 1) * 2.2;                                   // after the landing: one small bounce
  return b < 1 ? Math.sin(b * Math.PI) * 0.35 : 0;
}
// every frame: the coins of the rain (none outside a rain level); t — the frame's visual time
export function syncRain(t) {
  const rain = G.rain, R = LOOK.RAIN_LOOK;
  const fade = rain && rain.over ? Math.min(1, ui.rainFadeT / CFG.RAIN.FADE) : 0;
  const alive = new Set(rain ? rain.coins.filter(c => !c.by && fade < 1).map(c => c.id) : []);
  for (const [id, g] of coinMeshes) if (!alive.has(id)) { coinGroup.remove(g); disposeTree(g); coinMeshes.delete(id); }
  if (!rain) return;
  for (const c of rain.coins) {
    if (!alive.has(c.id)) continue;
    let g = coinMeshes.get(c.id);
    if (!g) { g = makeCoinMesh(); coinGroup.add(g); coinMeshes.set(c.id, g); }
    const u = g.userData, h = heightOf(c, rain.t) + 0.15 + R.y * (rain.t >= c.land ? 1 : 0) + fade * 2.5;
    g.position.set(P(c.x), 0, P(c.y));
    u.body.position.y = h;
    u.spin.rotation.y = t * R.spin * Math.PI * 2 + c.id;
    u.body.rotation.x = -0.5;
    const landed = rain.t >= c.land;
    u.ring.visible = landed && !fade;
    u.ring.material.opacity = 0.35 + Math.sin(t * 5 + c.id) * 0.2;
    u.glint.material.opacity = Math.max(0, Math.sin(t * R.glint * Math.PI * 2 + c.id * 1.7)) ** 6;   // a short flash now and then
    u.gold.opacity = 1 - fade; u.gold.userData.outline.opacity = 1 - fade;
    g.visible = true;
  }
}
