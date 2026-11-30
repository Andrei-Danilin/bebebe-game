// SPEC-051: the coins of the coin rain in 3D — gold discs that fall from the sky, bounce once, spin and glint like the bonus stars; a taken coin is gone, the coins left at the
// end fly up and fade (RAIN.FADE). Only reads the game (G.rain) and the client's fade clock (ui.rainFadeT). Client module.
import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { LOOK } from "../look.js";
import { ui } from "../state.js";
import { coinGroup, coinMeshes } from "./pools.js";
import { art } from "../art.js";
import { disposeTree, sharedTex, toon } from "./materials.js";
import { P } from "./setup.js";
import { G } from "../../core/active.js";

// the game's coin (the hand-drawn gold coin of the HUD, art item_coin) on both faces of a thin disc, a darker gold edge round it, a white glint that flashes and a ring of light on the
// ground; the disc spins on its vertical axis, so the face turns to the camera and away like the bonus stars. The face texture is drawn once, shared by every coin (a code-drawn
// gold face with a darker rim stands in when the picture is not in)
let faceMat = null;
function coinFace() {
  if (faceMat) return faceMat;
  const cv = document.createElement("canvas"); cv.width = cv.height = 128;
  const c = cv.getContext("2d"), img = art("item_coin");
  if (img) c.drawImage(img, 0, 0, 128, 128);
  else {
    const g = c.createRadialGradient(56, 52, 8, 64, 64, 60); g.addColorStop(0, "#fde68a"); g.addColorStop(1, "#f59e0b");
    c.beginPath(); c.arc(64, 64, 58, 0, Math.PI * 2); c.fillStyle = g; c.fill(); c.lineWidth = 8; c.strokeStyle = "#b45309"; c.stroke();
    c.beginPath(); c.arc(64, 64, 38, 0, Math.PI * 2); c.lineWidth = 4; c.stroke();
  }
  const tex = sharedTex(new THREE.CanvasTexture(cv)); tex.colorSpace = THREE.SRGBColorSpace;
  faceMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, alphaTest: 0.3 });   // shared by all coins, never freed (not marked own)
  return faceMat;
}
function makeCoinMesh() {
  const R = LOOK.RAIN_LOOK, g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const spin = new THREE.Group(), mats = []; body.add(spin);
  const edge = new THREE.Mesh(new THREE.CylinderGeometry(R.coin * 0.96, R.coin * 0.96, R.thick, R.seg), toon("#b45309")); edge.rotation.x = Math.PI / 2; spin.add(edge);
  const face = coinFace();
  for (const side of [1, -1]) {
    const fm = face.clone(); fm.userData.own = true; mats.push(fm);   // its own material: the coin fades alone at the end (the texture stays shared)
    const f = new THREE.Mesh(new THREE.CircleGeometry(R.coin, R.seg), fm);
    f.position.z = side * R.face; if (side < 0) f.rotation.y = Math.PI;
    spin.add(f);
  }
  const glint = new THREE.Mesh(new THREE.CircleGeometry(R.coin * 0.22, 8), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false })); glint.material.userData.own = true;
  glint.position.set(-R.coin * 0.4, R.coin * 0.45, 0.06); spin.add(glint);
  const rm = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.5, depthWrite: false }); rm.userData.own = true;
  const ring = new THREE.Mesh(new THREE.RingGeometry(R.coin * 0.9, R.coin * 1.3, 18), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  Object.assign(g.userData, { body, spin, glint, ring, mats });
  body.traverse(o => { if (o.isMesh) o.castShadow = true; });
  return g;
}
// how high a coin is (cells) at seconds t of the rain: it falls from `sky` over RAIN_LOOK.fall s ending at its landing second, then bounces once, small
function heightOf(c, t) {
  const R = LOOK.RAIN_LOOK, k = (t - (c.land - R.fall)) / R.fall;
  if (k <= 0) return R.sky;
  if (k < 1) return R.sky * (1 - k * k);
  const b = (k - 1) * R.bounce[0];                                   // after the landing: one small bounce
  return b < 1 ? Math.sin(b * Math.PI) * R.bounce[1] : 0;
}
// every frame: the coins of the rain (none outside a rain level); t — the frame's visual time
export function syncRain(t) {
  const rain = G.rain, R = LOOK.RAIN_LOOK;
  if (!rain && coinMeshes.size === 0) return;               // nothing outside a rain level: no sets, no arrays
  const fade = rain && rain.over ? Math.min(1, ui.rainFadeT / CFG.RAIN.FADE) : 0;
  const alive = new Set(rain ? rain.coins.filter(c => !c.by && fade < 1).map(c => c.id) : []);
  for (const [id, g] of coinMeshes) if (!alive.has(id)) { coinGroup.remove(g); disposeTree(g); coinMeshes.delete(id); }
  if (!rain) return;
  for (const c of rain.coins) {
    if (!alive.has(c.id)) continue;
    let g = coinMeshes.get(c.id);
    if (!g) { g = makeCoinMesh(); coinGroup.add(g); coinMeshes.set(c.id, g); }
    const u = g.userData, h = heightOf(c, rain.t) + 0.15 + R.y * (rain.t >= c.land ? 1 : 0) + fade * R.rise;
    g.position.set(P(c.x), 0, P(c.y));
    u.body.position.y = h;
    u.spin.rotation.y = t * R.spin * Math.PI * 2 + c.id;
    u.body.rotation.x = R.tilt;                              // tilted to the camera (it looks down at 63°) so the face reads, like the bonus star
    const landed = rain.t >= c.land;
    u.ring.visible = landed && !fade;
    u.ring.material.opacity = R.ringPulse[0] + Math.sin(t * R.ringPulse[2] + c.id) * R.ringPulse[1];
    u.glint.material.opacity = Math.max(0, Math.sin(t * R.glint * Math.PI * 2 + c.id * 1.7)) ** 6;   // a short flash now and then
    for (const m of u.mats) m.opacity = 1 - fade;
    u.body.scale.setScalar(1 - 0.5 * fade);
    g.visible = true;
  }
}
