// SPEC-051: the coins of the coin rain in 3D — gold discs that fall from the sky, bounce once, spin and glint like the bonus stars; a taken coin is gone, the coins left at the
// end fly up and fade (RAIN.FADE). Only reads the game (G.rain) and the client's fade clock (ui.rainFadeT). Client module.
import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { LOOK } from "../look.js";
import { ui } from "../state.js";
import { clearCoinMeshes, coinGroup, coins } from "./pools.js";
import { art } from "../art.js";
import { instanceAlphaMat, sharedTex, toon } from "./materials.js";
import { P, shadowsOn } from "./setup.js";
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
// SPEC-112: the rain's coins are four InstancedMeshes (the edge, the two faces, the glint, the ring), made when the rain starts for as many coins as it has: the same shapes, colours and motion as a coin of five meshes of its own,
// in four draw calls and with no geometry made per coin. The glint and the ring flash each in its own phase: their opacity is read per instance (instanceAlphaMat). A coin's body is spun, tilted to the camera and shrunk
// at the end; each part has its own place on it (edgeLocal … glintLocal); the ring lies on the ground under the coin.
const glintMat = instanceAlphaMat("#ffffff"), ringMat = instanceAlphaMat("#fde047");
const edgeLocal = new THREE.Matrix4().makeRotationX(Math.PI / 2), faceLocal = [new THREE.Matrix4(), new THREE.Matrix4()], glintLocal = new THREE.Matrix4();
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), ONE = new THREE.Vector3(1, 1, 1);
const body = new THREE.Matrix4(), part = new THREE.Matrix4(), at = new THREE.Vector3(), turn = new THREE.Euler(), rot = new THREE.Quaternion(), size = new THREE.Vector3();
function buildCoins(n) {
  clearCoinMeshes();
  const R = LOOK.RAIN_LOOK;
  faceLocal[0].makeTranslation(0, 0, R.face); faceLocal[1].makeRotationY(Math.PI).setPosition(0, 0, -R.face);
  glintLocal.makeTranslation(-R.coin * 0.4, R.coin * 0.45, 0.06);
  const mk = (geo, mat, count, flashes) => {
    if (flashes) geo.setAttribute("instanceAlpha", new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
    const im = new THREE.InstancedMesh(geo, mat, count);
    im.frustumCulled = false; im.count = 0; coinGroup.add(im);
    return im;
  };
  const parts = { edge: mk(new THREE.CylinderGeometry(R.coin * 0.96, R.coin * 0.96, R.thick, R.seg), toon("#b45309"), n, false), faces: mk(new THREE.CircleGeometry(R.coin, R.seg), coinFace(), 2 * n, false),
    glint: mk(new THREE.CircleGeometry(R.coin * 0.22, 8), glintMat, n, true), ring: mk(new THREE.RingGeometry(R.coin * 0.9, R.coin * 1.3, 18), ringMat, n, true) };
  parts.edge.castShadow = parts.faces.castShadow = shadowsOn();
  parts.glint.renderOrder = 1; parts.ring.renderOrder = 2;   // (the faces write depth: the glint is drawn after them, the ring last)
  Object.assign(coins, { parts, cap: n, n: 0 });
}
// the coin i drawn from `body` (its place, spin, tilt to the camera and size) and its place on the ground (x, z) for the ring
function placeCoin(i, x, z) {
  const { edge, faces, glint, ring } = coins.parts;
  edge.setMatrixAt(i, part.multiplyMatrices(body, edgeLocal));
  glint.setMatrixAt(i, part.multiplyMatrices(body, glintLocal));
  faces.setMatrixAt(2 * i, part.multiplyMatrices(body, faceLocal[0])); faces.setMatrixAt(2 * i + 1, part.multiplyMatrices(body, faceLocal[1]));
  ring.setMatrixAt(i, part.compose(at.set(x, 0.03, z), FLAT, ONE));
}
// how many coins are drawn (the first n of each part's instances), and the buffers that changed go up
function showCoins(n) {
  const { edge, faces, glint, ring } = coins.parts;
  coins.n = n;
  edge.count = glint.count = ring.count = n; faces.count = 2 * n;
  for (const im of [edge, faces, glint, ring]) im.instanceMatrix.needsUpdate = true;
  glint.geometry.attributes.instanceAlpha.needsUpdate = ring.geometry.attributes.instanceAlpha.needsUpdate = true;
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
  if (!rain) { if (coins.n) showCoins(0); return; }       // nothing outside a rain level
  if (!coins.parts || coins.cap < rain.coins.length) buildCoins(rain.coins.length);
  const fade = rain.over ? Math.min(1, ui.rainFadeT / CFG.RAIN.FADE) : 0;
  const glintA = coins.parts.glint.geometry.attributes.instanceAlpha.array, ringA = coins.parts.ring.geometry.attributes.instanceAlpha.array;
  let i = 0;
  for (const c of rain.coins) {
    if (c.by || fade >= 1) continue;
    const landed = rain.t >= c.land, h = heightOf(c, rain.t) + 0.15 + R.y * (landed ? 1 : 0) + fade * R.rise;
    body.compose(at.set(P(c.x), h, P(c.y)), rot.setFromEuler(turn.set(R.tilt, t * R.spin * Math.PI * 2 + c.id, 0)), size.setScalar(1 - 0.5 * fade));   // tilted to the camera (it looks down at 63°) so the face reads, like the bonus star
    placeCoin(i, P(c.x), P(c.y));
    ringA[i] = landed && !fade ? R.ringPulse[0] + Math.sin(t * R.ringPulse[2] + c.id) * R.ringPulse[1] : 0;
    glintA[i] = Math.max(0, Math.sin(t * R.glint * Math.PI * 2 + c.id * 1.7)) ** 6;   // a short flash now and then
    i++;
  }
  coinFace().opacity = 1 - fade;
  showCoins(i);
}
