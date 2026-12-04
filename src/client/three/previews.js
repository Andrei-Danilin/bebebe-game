// SPEC-011: the wardrobe previews (skinPanels, previewCache, renderPreviews), outfitModel. Client module (moved out of
// index.html in Phase C).

import * as THREE from "three";
import { BIG_SKINS, DAD_EXTRAS, EXTRAS } from "../../core/wardrobe.js";
import { bigSkin, makeLook, playPicks, skinSel } from "../outfits.js";
import { CSS_H, CSS_W, PHONE, UH, UW } from "../screen.js";
import { inWardrobe, mode, ui } from "../state.js";
import { buildBigModel, buildLittleModel, modelOf } from "./characters.js";
import { disposeTree, toon } from "./materials.js";
import { renderer } from "./setup.js";
import { phoneSkinCols, progressGeom } from "../ui/layout.js";
import { G } from "../../core/active.js";
import { LOOK } from "../look.js";

// SPEC-027 (тесты): модель маленького — номер в littles или «p1» / «p2» (превью гардероба, из кэша)
// SPEC-040 AC 10: a look is a pure function of the four picks (makeLook), so the cache key is made from the picks — nothing is stringified or
// built per frame; the look itself is made only when its model is (a cache miss)
// SPEC-078: + the accessory (a look with none: 0 — the lobby's look has no such field before step 5)
const lookKey = o => `L${o.hair}|${o.hat}|${o.jacket}|${o.pants}|${o.extra | 0}`;
const bigKey = () => `B${skinSel.big}|${skinSel.dadExtra}`;
// the picks a kid's preview shows: the wardrobe's (a try-on included), on the Progress page what is worn (SPEC-083: a held accessory is none)
const picksOf = pk => (progressTab() ? playPicks(pk) : skinSel[pk]);
export const outfitModel = who => (typeof who === "number" ? modelOf(G.littles[who]) : previewCache.get(who === "big" ? bigKey() : lookKey(picksOf(who))));
// ---------- Превью нарядов (рисуется в «окошки» UI-слоя) ----------
const previewScene = new THREE.Scene();

const pSun = new THREE.DirectionalLight(0xffffff, 2.2);
const pGround = new THREE.Mesh(new THREE.CircleGeometry(1.6, 32), toon("#86cf5c"));
const previewCam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
const previewCache = new Map();
export const previewCount = () => previewCache.size;   // SPEC-025 AC 15 / 15b: the cache size (memory test, __bb.perf)
function previewModel(key, build) {
  let m = previewCache.get(key);
  if (!m) {
    if (previewCache.size > 24) { previewCache.forEach(pm => { previewScene.remove(pm.root); disposeTree(pm.root); }); previewCache.clear(); }
    m = build(); m.root.visible = false; previewScene.add(m.root); previewCache.set(key, m);
  }
  return m;
}
const SKIN_KEYS = ["p1", "p2", "big"];   // компьютер; телефон — phoneSkinCols() (SPEC-017: вкладка «Гардероб» магазина)
export const skinCx = i => UW / 2 - (SKIN_KEYS.length - 1) * 125 + i * 250;   // центр колонки
// SPEC-026: на странице «Прогресс» — одно окошко: игрок 1
export const progressTab = () => mode === "shop" && ui.shopTab === "progress";
// SPEC-040 AC 3: the previews are on screen (the wardrobe's looks page, the Progress page)
export const previewsShown = () => (inWardrobe() && ui.wardrobePage === "looks") || progressTab();
export const skinPanels = () => progressTab() ? [{ key: "p1", ...progressGeom().preview }]
  : PHONE ? phoneSkinCols().map(col => ({ key: col.key, ...col.panel }))
  : SKIN_KEYS.map((key, i) => ({ key, x: skinCx(i) - 95, y: 136, w: 190, h: LOOK.MENU_LOOK.wardrobe.deskPanelH }));
/** SPEC-089 (the tests): the room above the cap in the Progress portrait, as a share of the picture's height (the model's top, projected by the camera of the last frame); null: no portrait is drawn */
export function portraitHeadroom() {
  const m = progressTab() ? previewCache.get(lookKey(picksOf("p1"))) : null;
  if (!m) return null;
  let top = -Infinity;
  const v = new THREE.Vector3();
  m.root.traverseVisible(o => {   // (every vertex that is drawn, as the camera projects it: a look builds every part and shows some)
    if (!o.isMesh) return;
    const at = o.geometry.attributes.position;
    for (let i = 0; i < at.count; i++) top = Math.max(top, v.fromBufferAttribute(at, i).applyMatrix4(o.matrixWorld).project(previewCam).y);
  });
  return (1 - top) / 2;
}
export function renderPreviews(t) {
  const defs = {
    p1: [lookKey(picksOf("p1")), () => buildLittleModel(makeLook(picksOf("p1")), false)],
    p2: [lookKey(picksOf("p2")), () => buildLittleModel(makeLook(picksOf("p2")), false)],
    big: [bigKey(), () => buildBigModel(bigSkin())]
  };
  const s = CSS_W / UW;
  renderer.setScissorTest(true);
  skinPanels().forEach(p => {
    previewCache.forEach(m => { m.root.visible = false; });
    const [key, build] = defs[p.key], m = previewModel(key, build), isBig = key.startsWith("B");
    m.root.visible = true;
    m.root.rotation.y = t * 0.9;
    const walk = t * (isBig ? 6 : 8);
    m.legs[0].rotation.x = Math.sin(walk) * 0.5; m.legs[1].rotation.x = -Math.sin(walk) * 0.5;
    m.arms[0].rotation.x = -Math.sin(walk) * 0.4; m.arms[1].rotation.x = Math.sin(walk) * 0.4;
    if (m.cape) m.cape.rotation.x = 0.4 + Math.sin(t * 6) * 0.1;
    pGround.scale.setScalar(isBig ? 1.5 : 0.8);
    if (isBig) { previewCam.position.set(0, 2.0, 6.4); previewCam.lookAt(0, 1.4, 0); }
    else { const cam = LOOK.CAM_PREVIEW_KID[progressTab() ? "progress" : "wardrobe"]; previewCam.position.set(0, cam.y, cam.z); previewCam.lookAt(0, cam.lookY, 0); }
    previewCam.aspect = p.w / p.h; previewCam.updateProjectionMatrix();
    const vx = p.x * s, vy = (UH - p.y - p.h) * s, vw = p.w * s, vh = p.h * s;
    renderer.setViewport(vx, vy, vw, vh); renderer.setScissor(vx, vy, vw, vh);
    renderer.render(previewScene, previewCam);
  });
  renderer.setScissorTest(false);
}

// ---------- SPEC-063 AC 8b: one hero of a look as a small picture (the online lobby's slots) ----------
// The same model (`previewModel`, the cache and its cap of 24), light and scene as the wardrobe's previews, rendered ONCE into a render target and read back into an offscreen canvas;
// the lobby then draws the canvas like any picture, so a waiting room costs no 3D frames. The hero stands facing the viewer with the idle's arms (no ground disc, a clear background).
// Null: no renderer (no WebGL, sim mode) or the render failed (a lost context) — the caller draws the flat figure.
let heroTarget = null, heroOwner = null;   // one render target for all of them: reused while the renderer and the size are the same
export const heroKey = look => lookKey(look);
/** @param {{ hair: number, hat: number, jacket: number, pants: number, extra?: number }} look @param {number} w @param {number} h px (the picture's own size) @returns {HTMLCanvasElement | null} */
export function renderHeroPicture(look, w, h) {
  if (!renderer || w < 1 || h < 1) return null;
  const H = LOOK.HERO_PIC;
  try {
    if (renderer.getContext().isContextLost()) return null;
    const m = previewModel(lookKey(look), () => buildLittleModel(makeLook(look), false));
    previewCache.forEach(pm => { pm.root.visible = false; });
    m.root.visible = true; m.root.rotation.y = H.turn;
    m.legs[0].rotation.x = 0; m.legs[1].rotation.x = 0; m.arms[0].rotation.x = H.arm; m.arms[1].rotation.x = -H.arm;
    if (m.cape) m.cape.rotation.x = H.cape;
    const bg = previewScene.background, ground = pGround.visible;
    previewScene.background = null; pGround.visible = false;
    previewCam.position.set(0, H.camY, H.camZ); previewCam.lookAt(0, H.lookY, 0);
    previewCam.aspect = w / h; previewCam.updateProjectionMatrix();
    const cv = sceneToCanvas(w, h);
    previewScene.background = bg; pGround.visible = ground; m.root.visible = false;
    return cv;
  } catch (e) { return null; }
}
// the preview scene as the caller has set it (a model shown, the camera placed, background and ground off) drawn ONCE into the shared render target and read back into a new canvas of w × h
function sceneToCanvas(w, h) {
  const H = LOOK.HERO_PIC;
  if (!heroTarget || heroOwner !== renderer || heroTarget.width !== w || heroTarget.height !== h) {
    if (heroTarget) heroTarget.dispose();
    heroTarget = new THREE.WebGLRenderTarget(w, h, { samples: H.samples, colorSpace: THREE.SRGBColorSpace });   // an sRGB target: the card gets the colours of the screen
    heroOwner = renderer;
  }
  const was = { color: renderer.getClearColor(new THREE.Color()).getHex(), alpha: renderer.getClearAlpha(), target: renderer.getRenderTarget() };
  renderer.setRenderTarget(heroTarget); renderer.setClearColor(0x000000, 0); renderer.clear();
  renderer.render(previewScene, previewCam);
  const px = new Uint8Array(w * h * 4);
  renderer.readRenderTargetPixels(heroTarget, 0, 0, w, h, px);
  renderer.setRenderTarget(was.target); renderer.setClearColor(was.color, was.alpha);
  const cv = document.createElement("canvas"), cx = cv.getContext("2d"), img = cx.createImageData(w, h), row = w * 4;
  for (let y = 0; y < h; y++) img.data.set(px.subarray((h - 1 - y) * row, (h - y) * row), y * row);   // rows come bottom-up
  cv.width = w; cv.height = h;
  cx.putImageData(img, 0, 0);
  return cv;
}
// the render target is the one big thing a lobby holds besides the pictures: let it go when the lobby is left
export function freeHeroTarget() { if (heroTarget) { heroTarget.dispose(); heroTarget = null; heroOwner = null; } }

// ---------- SPEC-078 AC 11: the accessories' fit, one picture (`npm run shots`; __bb.extrasSheet) ----------
// A row per look — a kid, then each of the Big One's looks (BIG_SKINS) — and a column per accessory of the list (none first), each cell a model built, drawn once and let go (the cache and its cap are not touched), the
// accessory's name under it. Null: no renderer (sim mode, no WebGL).
export function renderExtrasSheet(cw, ch) {
  if (!renderer) return null;
  const S = LOOK.EXTRAS_SHEET_LOOK, rows = [{ name: "kid", sk: null }, ...BIG_SKINS.map(sk => ({ name: sk.id, sk }))], n = EXTRAS.length;
  const sheet = document.createElement("canvas"), cx = sheet.getContext("2d"), lw = S.labelW;
  sheet.width = lw + n * cw; sheet.height = rows.length * ch;
  cx.fillStyle = S.bg; cx.fillRect(0, 0, sheet.width, sheet.height);
  cx.font = `700 ${S.font}px system-ui, sans-serif`; cx.fillStyle = S.ink; cx.textAlign = "center";
  const bg = previewScene.background, ground = pGround.visible;
  previewScene.background = null; pGround.visible = false;
  previewCache.forEach(pm => { pm.root.visible = false; });
  try {
    rows.forEach((row, r) => {
      cx.textAlign = "left"; cx.fillText(row.name, S.labelX, r * ch + ch / 2);   // (the cell labels sit at the top: Dad's body fills the bottom)
      for (let i = 0; i < n; i++) {
        const item = (row.sk ? DAD_EXTRAS : EXTRAS)[i], cam = row.sk ? S.dad : S.kid;
        const m = row.sk ? buildBigModel({ ...row.sk, extra: item.id }) : buildLittleModel(makeLook({ hair: 0, hat: 0, jacket: 0, pants: 0, extra: i }), false);
        previewScene.add(m.root); m.root.rotation.y = S.turn;
        previewCam.position.set(0, cam.y, cam.z); previewCam.lookAt(0, cam.look, 0); previewCam.aspect = cw / ch; previewCam.updateProjectionMatrix();
        cx.drawImage(sceneToCanvas(cw, ch), lw + i * cw, r * ch);
        previewScene.remove(m.root); disposeTree(m.root);
        cx.textAlign = "center"; cx.fillText(item.name.en, lw + (i + 0.5) * cw, r * ch + S.font + S.pad);
      }
    });
  } finally { previewScene.background = bg; pGround.visible = ground; }
  return sheet;
}

// ---------- SPEC-040 AC 3: the previews without the world ----------
// The Character pages cover the 3D, so the world is not drawn there; but the previews are drawn into the same canvas, and a canvas
// that is drawn into only in some windows shows nothing in the rest (its buffer is cleared after each frame). So the last picture of
// the world is saved (snapshotWorld: a copy of the framebuffer, taken by the world frame that opens the page) and each preview frame
// first puts it back with one full-screen draw (blitSnapshot), then draws the previews on it. A resize or a rebuilt scene drops it
// (invalidateSnapshot: main.js asks cadence.js for a world frame again, which saves a new one).
let snapTex = null, snapW = 0, snapH = 0, snapValid = false;
const snapSize = new THREE.Vector2();
export const snapshotValid = () => snapValid;
export function invalidateSnapshot() { snapValid = false; }
export function snapshotWorld() {
  renderer.getDrawingBufferSize(snapSize);
  const w = Math.max(1, Math.floor(snapSize.x)), h = Math.max(1, Math.floor(snapSize.y));
  if (!snapTex || w !== snapW || h !== snapH) {
    if (snapTex) snapTex.dispose();
    snapTex = new THREE.FramebufferTexture(w, h); snapTex.minFilter = snapTex.magFilter = THREE.NearestFilter; snapW = w; snapH = h;
  }
  renderer.copyFramebufferToTexture(snapTex);
  snapValid = true;
}
// the saved picture drawn as it is (raw colour values: it came out of the framebuffer already encoded)
const blitMat = new THREE.ShaderMaterial({
  uniforms: { tMap: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false,
  vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
  fragmentShader: "uniform sampler2D tMap; varying vec2 vUv; void main() { gl_FragColor = texture2D(tMap, vUv); }"
});
const blitScene = new THREE.Scene(), blitQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blitMat), blitCam = new THREE.Camera();
// one frame of the Character pages' previews on the saved world (main.js, when cadence.js says "previews")
export function previewsOverSnapshot(t) {
  blitMat.uniforms.tMap.value = snapTex;
  renderer.setViewport(0, 0, CSS_W, CSS_H);
  renderer.render(blitScene, blitCam);
  renderPreviews(t);
}

// called once by main.js, in the start order of the one-file game
export function initPreviews() {
  blitQuad.frustumCulled = false; blitScene.add(blitQuad);
  previewScene.background = new THREE.Color("#9be06f");
  previewScene.add(new THREE.HemisphereLight(0xffffff, 0x5d7f45, 1.7));
  pSun.position.set(2, 5, 4);
  previewScene.add(pSun);
  pGround.rotation.x = -Math.PI / 2;
  previewScene.add(pGround);
}
