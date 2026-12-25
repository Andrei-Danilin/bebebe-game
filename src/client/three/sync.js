// SPEC-011: the view cone and hug zone, items / stars / kisses in 3D, the per-frame copy of the game into the scene
// (syncScene), render3D. Client module.

import * as THREE from "three";
import { CFG } from "../../core/config.js";
import { bigMood } from "../../core/mood.js";
import { scared } from "../../core/hearing.js";
import { bigCalm, visionPoly } from "../../core/vision.js";
import { vrand } from "../../core/util.js";
import { LOOK } from "../look.js";
import { CSS_H, CSS_W, PHONE } from "../screen.js";
import { inMenus, mode, ui } from "../state.js";
import { cam, camDist } from "./camera.js";
import { bossScale, modelOf, setBigFace, setCloak } from "./characters.js";
import { joinParts, setFading } from "./batch.js";
import { initBlobs, syncBlobs } from "./blobs.js";
import { fadeRoofs } from "./houses.js";
import { bigHomeMats, fadeBushes, fadeTrees, safeGlow, snow } from "./map3d.js";
import { waves } from "./mapstate.js";
import { syncTrick3D } from "./tricks3d.js";
import { disposeTree, ownMat, part, sphere, syncPaper, toon } from "./materials.js";
import { coinGroup, copyOf, itemGroup, itemMeshes, kissGroup, kissMeshes, starGroup, starMeshes } from "./pools.js";
import { jokeOn } from "../secrets.js";
import { drawPicture, repaintOnce, standing, syncFind } from "./finds3d.js";
import { art } from "../art.js";
import { syncSnake } from "./snake3d.js";
import { syncSecrets3D } from "./secrets3d.js";
import { syncRain } from "./rain3d.js";
import { bigWorldPose, LYING_KINDS, lyingPose, makeWorldItemMesh, syncShots } from "./worlditems3d.js";
import { previewsShown, renderPreviews, snapshotWorld } from "./previews.js";
import { BIG_SCALE, camBase, camera, LITTLE_SCALE, P, renderer, scene, shadowsOn } from "./setup.js";
import { G } from "../../core/active.js";
import { gloveOf, timersStopped } from "../../core/rules.js";

// SPEC-012: where the Big One faces on screen — his dir, plus the client's menu spin while a menu is shown
const shakeV = new THREE.Vector3();   // SPEC-040: the camera shake offset, one scratch vector
const bigFacing = () => G.big.dir + (inMenus() ? ui.menuSpin : 0);
// ---------- Конус обзора и «зона обнимашек» ----------
const CONE_N = 48;
export const coneBuf = [];
/** the probe of the tests (__bb.dadPose): what Dad's model shows now (SPEC-111: the fright pose) */
export const dadPose = b => { const m = modelOf(b); return { sweat: m.sweat.visible, cheeks: m.cheeks.visible, armsUp: m.arms[0].rotation.x < -2 && m.arms[1].rotation.x < -2 }; };
const coneGeo = new THREE.BufferGeometry();

const coneIdx = [];
const coneMat = new THREE.MeshBasicMaterial({ color: LOOK.CONE_LOOK.look, transparent: true, opacity: LOOK.CONE_LOOK.lookA, depthWrite: false, side: THREE.DoubleSide });
const coneMesh = new THREE.Mesh(coneGeo, coneMat);
function updateCone() {
  const pos = coneGeo.attributes.position.array, vp = visionPoly(CONE_N, coneBuf, bigFacing());
  for (let i = 0; i <= CONE_N + 1; i++) { pos[i * 3] = P(vp[2 * i]); pos[i * 3 + 1] = 0.05; pos[i * 3 + 2] = P(vp[2 * i + 1]); }
  coneGeo.attributes.position.needsUpdate = true;
  const calm = bigCalm();
  const C = LOOK.CONE_LOOK;                                // SPEC-021: цвета в CFG (жёлтый гуще — виден и на песке Пляжа)
  coneMat.color.set(calm ? C.calm : (G.big.state === "chase" ? C.chase : C.look));
  coneMat.opacity = calm ? C.calmA : (G.big.state === "chase" ? C.chaseA : C.lookA);
}
const backMat = new THREE.MeshBasicMaterial({ color: "#ff78aa", transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide });
const backMesh = new THREE.Mesh(new THREE.CircleGeometry(P(22 + 20), 20, -(Math.PI - CFG.BEHIND_ANGLE), 2 * (Math.PI - CFG.BEHIND_ANGLE)), backMat);

const backPivot = new THREE.Group();
// ---------- Предметы в 3D ----------
// SPEC-112: a pickup is a copy of its kind's prototype (pools.js copyOf): the parts of an item's body are joined once into a mesh of colours and a mesh of outlines, and the ring is one material of all the items' rings
const hoverRing = () => {
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.4, 24), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.name = "ring";
  return ring;
};
// the parts of the pickups without a picture of their own (a world's own item is makeWorldItemMesh's)
const ITEM_PARTS = {
  boots(body) {
    const shaft = part(new THREE.BoxGeometry(0.2, 0.32, 0.18), "#ef4444", 0.025); shaft.position.y = 0.05; body.add(shaft);
    const foot = part(new THREE.BoxGeometry(0.22, 0.12, 0.34), "#ef4444", 0.025); foot.position.set(0, -0.12, 0.08); body.add(foot);
    for (const k of [-1, 1]) { const w = part(new THREE.ConeGeometry(0.06, 0.22, 4), "#ffffff", 0.012); w.rotation.z = k * 1.2; w.position.set(k * 0.15, 0.12, -0.04); body.add(w); }
  },
  cloak(body) {
    const bottle = part(sphere(0.18, 14, 10), "#a855f7", 0.025); body.add(bottle);
    const neck = part(new THREE.CylinderGeometry(0.06, 0.08, 0.14, 10), "#c4b5fd", 0.015); neck.position.y = 0.2; body.add(neck);
    const cork = part(new THREE.CylinderGeometry(0.065, 0.065, 0.06, 10), "#a16207", 0.012); cork.position.y = 0.3; body.add(cork);
    const hl = new THREE.Mesh(sphere(0.05, 8, 6), toon("#ffffff")); hl.position.set(-0.08, 0.07, 0.12); body.add(hl);
  },
  shield(body) {
    const sh = part(new THREE.CylinderGeometry(0.27, 0.27, 0.07, 22), "#3b82f6", 0.025); sh.rotation.x = Math.PI / 2; body.add(sh);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.035, 6, 24), toon("#facc15")); body.add(rim);
    const star = part(new THREE.OctahedronGeometry(0.11), "#facc15", 0.012); star.scale.z = 0.35; star.position.z = 0.05; body.add(star);
  }
};
function buildItem(kind) {
  const own = makeWorldItemMesh(kind);                   // SPEC-043: the world's own item
  const g = own || new THREE.Group(), body = own ? own.userData.body : new THREE.Group();
  if (!own) { g.add(body); ITEM_PARTS[kind](body); }
  if (!LYING_KINDS.includes(kind)) g.add(hoverRing());   // the ones you run into hover on a ring, like the pickups
  body.name = "body";
  g.traverse(o => { if (o.isMesh) o.castShadow = shadowsOn(); });
  joinParts(body);
  return g;
}
const linkItem = g => { g.userData.body = g.getObjectByName("body"); g.userData.ring = g.getObjectByName("ring"); };
// SPEC-128: a banana peel is no model but the drawn one (item_banana) standing on the grass, tilted to the camera; without the picture the code paints a simple peel. All bananas share the prototype's quad and texture
const BANANA_ART = "item_banana";
function paintBanana(c) {
  const B = LOOK.BANANA_LOOK, img = art(BANANA_ART), t = B.tex;
  if (img) { drawPicture(c, img, t); return; }
  c.lineWidth = t * B.inkW; c.strokeStyle = B.ink; c.fillStyle = B.peel; c.lineJoin = "round";
  c.beginPath();
  B.shape.forEach(([x, y], i) => c[i ? "lineTo" : "moveTo"](x * t, y * t));
  c.closePath(); c.fill(); c.stroke();
}
function buildBanana() {
  const B = LOOK.BANANA_LOOK, g = new THREE.Group(), picture = !!art(BANANA_ART), body = standing(paintBanana, B.size, B.tex), mat = body.material;
  body.name = "body"; body.rotation.x = B.tilt; body.position.set(0, B.lift, B.fore);
  g.userData.noBlob = true;                               // (a sticker on the grass: a soft disc under it would lie beside it)
  // clean edges: the texture's colours come multiplied by their alpha and are blended so, else the see-through pixels round the sticker would darken its white outline
  mat.map.premultiplyAlpha = true; mat.blending = THREE.CustomBlending; mat.blendSrc = THREE.OneFactor; mat.blendDst = THREE.OneMinusSrcAlphaFactor;
  mat.depthWrite = true; mat.fog = false; mat.userData.pic = picture;   // (depth: nothing on the ground behind is drawn over it; no fog: its colours stay the picture's)
  g.add(body);
  return g;
}
const makeBanana = () => copyOf("item|banana", buildBanana, linkItem);   // (one for every tier: it casts no shadow)
const makeItemMesh = kind => (kind === "banana" ? makeBanana() : copyOf(`item|${kind}|${shadowsOn()}`, () => buildItem(kind), linkItem));
/** warm.js, at the start: the banana's prototype is built and its shader compiled, so the first peel in play is no hitch */
export const warmBanana = () => renderer.compileAsync(makeBanana(), camera, scene);
function syncItems(t) {
  const alive = new Set(G.items.map(it => it.id));
  for (const [id, g] of itemMeshes) if (!alive.has(id)) { itemGroup.remove(g); disposeTree(g); itemMeshes.delete(id); }
  for (const it of G.items) {
    let g = itemMeshes.get(it.id);
    if (!g) { g = makeItemMesh(it.kind); itemGroup.add(g); itemMeshes.set(it.id, g); }
    g.position.set(P(it.x), 0, P(it.y));
    const body = g.userData.body;
    if (it.kind === "banana") repaintOnce(body, BANANA_ART, paintBanana, LOOK.BANANA_LOOK.tex);   // (it stands as built: no turning)
    else if (LYING_KINDS.includes(it.kind)) { body.position.y = 0; body.rotation.y = it.id; }
    else { body.position.y = 0.5 + Math.sin(t * 3 + it.id) * 0.08; body.rotation.y = t * 2; }
    if (g.userData.ring) g.userData.ring.material.opacity = 0.35 + Math.sin(t * 4) * 0.2;
    g.visible = !(it.life - it.t < 3 && Math.floor(t * 8) % 2);
  }
}

// ---------- Бонусные звёздочки в 3D: золотая пятиконечная, крутится и подпрыгивает ----------
function buildStar() {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const sh = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? 0.19 : 0.44; if (k) sh.lineTo(Math.cos(a) * r, Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
  geo.center();
  const sm = ownMat("#facc15"); sm.emissive = new THREE.Color("#a16207"); sm.emissiveIntensity = 0.35;
  // звезда смотрит в камеру (камера сверху под 63°), крутится в своей плоскости и покачивается
  const tilt = new THREE.Group(); tilt.rotation.x = -0.95; body.add(tilt);
  const spin = new THREE.Group(); spin.name = "spin"; tilt.add(spin);
  spin.add(part(geo, "", 0.03, sm));
  const hl = new THREE.Mesh(sphere(0.05, 8, 6), toon("#fff7c2")); hl.position.set(-0.1, 0.12, 0.1); spin.add(hl);
  const rm = new THREE.MeshBasicMaterial({ color: "#fde047", transparent: true, opacity: 0.6, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.48, 5), rm); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.name = "ring"; g.add(ring);
  body.name = "body";
  body.traverse(o => { if (o.isMesh) o.castShadow = shadowsOn(); });
  return g;
}
const linkStar = g => { g.userData.body = g.getObjectByName("body"); g.userData.spin = g.getObjectByName("spin"); g.userData.ring = g.getObjectByName("ring"); };
const makeStarMesh = () => copyOf(`star|${shadowsOn()}`, buildStar, linkStar);
function syncStars(t) {
  const alive = new Set(G.bonusStars.map(s => s.id));
  for (const [id, g] of starMeshes) if (!alive.has(id)) { starGroup.remove(g); disposeTree(g); starMeshes.delete(id); }
  for (const s of G.bonusStars) {
    let g = starMeshes.get(s.id);
    if (!g) { g = makeStarMesh(); starGroup.add(g); starMeshes.set(s.id, g); }
    g.position.set(P(s.x), 0, P(s.y));
    g.userData.body.position.y = 0.62 + Math.sin(t * 3.2 + s.id) * 0.1;
    g.userData.body.rotation.y = Math.sin(t * 2.2 + s.id) * 0.5;
    g.userData.spin.rotation.z = t * 2.4;
    g.userData.ring.rotation.z = -t * 1.5;
    g.userData.ring.material.opacity = 0.4 + Math.sin(t * 5) * 0.2;
    g.visible = !(s.life - s.t < LOOK.STAR_BLINK && Math.floor(t * 8) % 2);   // мигает перед исчезновением
  }
}

// ---------- Воздушные поцелуи в 3D: розовое сердечко на высоте груди и искристый хвостик ----------
const KISS_Y = 0.8;                       // высота полёта (грудь маленького)
function buildKiss() {
  const g = new THREE.Group();
  const sh = new THREE.Shape();                          // сердечко
  sh.moveTo(0, -0.2);
  sh.bezierCurveTo(-0.05, -0.12, -0.24, -0.02, -0.24, 0.1);
  sh.bezierCurveTo(-0.24, 0.24, -0.06, 0.26, 0, 0.14);
  sh.bezierCurveTo(0.06, 0.26, 0.24, 0.24, 0.24, 0.1);
  sh.bezierCurveTo(0.24, -0.02, 0.05, -0.12, 0, -0.2);
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.025, bevelSegments: 1 });
  geo.center();
  const hm = ownMat("#ff4d8d"); hm.emissive = new THREE.Color("#ff2d75"); hm.emissiveIntensity = 0.45;
  const tilt = new THREE.Group(); tilt.rotation.x = -0.95; g.add(tilt);   // смотрит в камеру
  const heart = part(geo, "", 0.025, hm); heart.name = "heart"; tilt.add(heart);
  for (let i = 0; i < 5; i++) {                          // хвостик из искорок
    const sm = new THREE.MeshBasicMaterial({ color: i % 2 ? "#ffffff" : "#ff8fb8", transparent: true, opacity: 0.95 - i * 0.15, depthWrite: false });
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.12 - i * 0.017), sm); s.name = "trail"; g.add(s);
  }
  heart.castShadow = shadowsOn();
  return g;
}
const linkKiss = g => { g.userData.heart = g.getObjectByName("heart"); g.userData.trail = g.children.filter(o => o.name === "trail"); };
const makeKissMesh = () => copyOf(`kiss|${shadowsOn()}`, buildKiss, linkKiss);
function syncKisses(t) {
  if (!G.kisses.length && !kissMeshes.size) return;
  const alive = new Set(G.kisses.map(k => k.id));
  for (const [id, g] of kissMeshes) if (!alive.has(id)) { kissGroup.remove(g); disposeTree(g); kissMeshes.delete(id); }
  for (const k of G.kisses) {
    let g = kissMeshes.get(k.id);
    if (!g) { g = makeKissMesh(); kissGroup.add(g); kissMeshes.set(k.id, g); }
    g.position.set(P(k.x), KISS_Y + Math.sin(t * 14 + k.id) * 0.04, P(k.y));
    g.userData.heart.rotation.z = Math.sin(t * 10 + k.id) * 0.25;
    g.userData.heart.scale.setScalar(1.25 + Math.sin(t * 16) * 0.1);
    g.userData.trail.forEach((s, i) => {
      const back = Math.min(k.travel, (i + 1) * 8);       // искорки позади, в пределах пройденного пути
      s.position.set(P(-k.dx * back) + Math.sin(t * 20 + i) * 0.04, Math.cos(t * 18 + i * 2) * 0.05, P(-k.dy * back));
      s.rotation.y = t * 6 + i;
    });
  }
}

// ---------- Анимация каждый кадр ----------
const swing = (m, a) => { m.legs[0].rotation.x = a; m.legs[1].rotation.x = -a; m.arms[0].rotation.x = -a * 0.8; m.arms[1].rotation.x = a * 0.8; };
// the kid's head is spinning: thrown out of Dad's house (the game's own dizzy), or SPEC-077's "Round and round" secret (the same look, the kid goes on)
const dizzyLook = l => l.dizzy > 0 || !!jokeOn("dizzy", l.slot);
function syncLittle(l, t) {
  const m = modelOf(l), down = l.state === "down", going = l.state === "home", resting = l.state === "rest";
  m.root.visible = !(l.invuln > 0 && Math.floor(t * 12) % 2);
  m.ghost.visible = false;
  m.root.position.set(P(l.x), 0, P(l.y));
  m.cast.visible = down || going || resting;
  if (going || resting) {
    if (m.ring) m.ring.visible = false;
    m.bubble.visible = false; for (const bt of m.boots) bt.visible = false;
    m.dizzyStars.visible = false; m.head.rotation.z = 0;
    setCloak(m, false);
    m.arms[0].rotation.z = -0.18; m.arms[1].rotation.z = 0.18;
    m.root.rotation.y = Math.PI / 2 - l.dir;
    if (going) {                                          // хромает к домику
      m.rig.rotation.set(0, 0, Math.sin(l.walk) * 0.12);
      m.rig.position.set(0, Math.abs(Math.sin(l.walk)) * 0.04, 0);
      m.legs[0].rotation.x = Math.sin(l.walk) * 0.5; m.legs[1].rotation.x = 0.1;
      m.arms[0].rotation.x = 0; m.arms[1].rotation.x = 0;
      m.head.rotation.x = 0.25;
      m.face.mouth.rotation.z = 0;
    } else {                                              // сидит и отдыхает
      m.rig.rotation.set(0, 0, 0);
      m.rig.position.set(0, -0.2, 0);
      m.legs[0].rotation.x = -1.45; m.legs[1].rotation.x = -1.45;
      m.arms[0].rotation.x = -0.5; m.arms[1].rotation.x = -0.5;
      m.head.rotation.x = 0.35 + Math.sin(t * 1.5 + l.id) * 0.08;
      m.face.mouth.rotation.z = Math.PI;
    }
    return;
  }
  m.head.rotation.x = 0;
  const dizzy = !down && dizzyLook(l);   // выкинули из дома Большого: звёздочки вокруг головы (SPEC-077: и секрет «Кругом-кругом» — тот же вид, а ребёнок идёт дальше)
  m.dizzyStars.visible = dizzy; m.dizzyStars.rotation.y = t * 6;
  m.head.rotation.z = dizzy ? Math.sin(t * 9) * 0.25 : 0;
  if (m.ring) m.ring.visible = !down && l.hugAnim <= 0;
  const fx = l.fx || { boots: 0, cloak: 0, shield: 0 };
  for (const bt of m.boots) bt.visible = fx.boots > 0 && !down;
  if (m.gloveParts.length) { const on = l.kind === "player" && !!gloveOf(l.id); for (const gp of m.gloveParts) gp.visible = on; }
  m.bubble.visible = fx.shield > 0 && !down;
  if (m.bubble.visible) m.bubble.scale.setScalar(1 + Math.sin(t * 5) * 0.04);
  setCloak(m, fx.cloak > 0);
  if (m.cape) m.cape.rotation.x = 0.25 + (l.moving ? 0.35 + Math.sin(t * 12) * 0.12 : Math.sin(t * 2) * 0.05);
  if (l.hugAnim > 0) {                                   // висит на спине у Большого и обнимает
    m.rig.rotation.set(0.45, 0, 0);
    m.rig.position.set(0, 1.75 + Math.abs(Math.sin(t * 14)) * 0.08, 0.15);   // на плечах — голова и руки видны
    m.legs[0].rotation.x = -1.1; m.legs[1].rotation.x = -1.1;
    m.arms[0].rotation.x = -2.0 + Math.sin(t * 14) * 0.1; m.arms[1].rotation.x = -2.0 - Math.sin(t * 14) * 0.1;
    m.arms[0].rotation.z = 0.5; m.arms[1].rotation.z = -0.5;
    m.root.rotation.y = Math.PI / 2 - l.dir;
    m.face.mouth.rotation.z = Math.PI;
    return;
  }
  m.arms[0].rotation.z = -0.18; m.arms[1].rotation.z = 0.18;
  if (down) {
    m.rig.rotation.set(-Math.PI / 2, 0, 0); m.rig.position.set(0, 0.22 * LITTLE_SCALE, 0.42 * LITTLE_SCALE);
    swing(m, 0); m.arms[0].rotation.x = -0.6; m.arms[1].rotation.x = 0.4;
    m.root.rotation.y = 0;
    m.face.mouth.rotation.z = 0;
  } else {
    // SPEC-019: на цыпочках — шаги короче (и реже: шаг растёт с долей скорости), тело ниже и чуть вперёд
    const tip = l.moving && l.speedFrac > 0 && l.speedFrac < CFG.TIPTOE_MAX, T = LOOK.TIPTOE_LOOK;
    m.rig.rotation.set(tip ? T.lean : 0, 0, 0);
    m.rig.position.set(0, l.moving ? Math.abs(Math.sin(l.walk)) * (tip ? T.bob : 0.07) + (tip ? T.low : 0) : 0, 0);
    swing(m, l.moving ? Math.sin(l.walk) * (tip ? T.swing : 0.75) : 0);
    m.root.rotation.y = Math.PI / 2 - l.dir;
    m.face.mouth.rotation.z = Math.PI;
  }
}
// SPEC-022: настроение на экране: злой / средний / добреет (bigMood), подобрел и идёт домой — "happy" (лицо как у образа)
export const moodOf = b => (b.kind ? "happy" : bigMood());
// SPEC-022: a hug squeezes him a little (the boss is bigger)
function squashBig(m, b, t) {
  const bs = BIG_SCALE * bossScale(b), wob = G.littles.some(l => l.hugAnim > 0) ? Math.sin(t * 20) * 0.03 : 0;
  m.rig.scale.set(bs * (1 + wob), bs * (1 - wob), bs * (1 + wob));
}
// SPEC-111: scared by the banana snake (the blush state of a snake, `scared`): he jumps, both arms up, sweat on his face, no red cheeks, the mouth open
function frightPose(m, b, t) {
  if (!scared(b) || lyingPose(b)) return;
  const J = LOOK.SNAKE_LOOK;
  m.rig.position.y = Math.abs(Math.sin(t * J.jumpSpeed)) * J.jump;
  m.legs[0].rotation.x = Math.sin(t * 2 * J.jumpSpeed) * 0.7; m.legs[1].rotation.x = -m.legs[0].rotation.x;
  m.arms[0].rotation.x = -2.7 + Math.sin(t * 14) * 0.2; m.arms[1].rotation.x = -2.7 - Math.sin(t * 14) * 0.2;
  m.sweat.visible = true; m.cheeks.visible = false; m.head.rotation.x = 0; m.head.rotation.z = Math.sin(t * 6) * 0.15; m.face.mouth.rotation.z = 0;
  for (const fm of m.faceMats) fm.emissive.setRGB(0, 0, 0);
  for (const br of m.face.brows) br.rotation.z = br.userData.k * 0.3;
}
function syncBig(b, t) {
  const m = modelOf(b);
  const mood = moodOf(b);
  if (m.mood !== mood) {                                   // перекрашиваем только при смене; лицо не человека (огр, робот, медведь) — своё
    m.mood = mood; setBigFace(m, m.moodFace ? LOOK.MOOD_LOOK.face[mood] ?? null : null);
  }
  m.root.visible = !b.inside;                              // SPEC-051: inside his house during the coin rain
  m.root.position.set(P(b.x), 0, P(b.y));
  m.root.rotation.y = Math.PI / 2 - bigFacing();
  const slipped = b.slip > 0, shocked = b.stun > 0 || slipped, resting = b.noPush > 0 && !shocked;
  if (lyingPose(b)) {                                    // упал на спину после банана (SPEC-043: или арбуза)
    m.rig.rotation.set(-1.3, 0, 0); m.rig.position.set(0, 0.55, 0.9);
    m.legs[0].rotation.x = -0.6 + Math.sin(t * 10) * 0.4; m.legs[1].rotation.x = -0.6 - Math.sin(t * 10) * 0.4;
  } else {
    m.rig.rotation.set(0, 0, 0);
    m.rig.position.set(0, b.moving ? Math.abs(Math.sin(b.walk)) * 0.07 : 0, 0);
    m.legs[0].rotation.x = b.moving ? Math.sin(b.walk) * 0.6 : 0; m.legs[1].rotation.x = -m.legs[0].rotation.x;
  }
  squashBig(m, b, t);
  const armX = shocked ? -2.7 : (b.state === "chase" ? -1.25 : (b.moving ? -Math.sin(b.walk) * 0.5 : 0));
  m.arms[0].rotation.x = shocked ? armX + Math.sin(t * 14) * 0.2 : armX;
  m.arms[1].rotation.x = shocked ? armX - Math.sin(t * 14) * 0.2 : (b.state === "chase" ? armX : -armX);
  m.stars.visible = shocked; m.stars.rotation.y = t * 4;
  m.sweat.visible = resting; m.sweat.position.y = 0.35 - ((t * 0.8) % 1) * 0.3;
  const angry = b.state === "chase" || b.state === "search";
  for (const br of m.face.brows) br.rotation.z = angry && !shocked ? -br.userData.k * 0.45 : (resting || shocked ? br.userData.k * 0.3 : 0);
  m.face.mouth.rotation.z = (angry && !shocked) || resting ? 0 : Math.PI;
  m.head.rotation.z = shocked ? Math.sin(t * 6) * 0.15 : 0;
  m.bodyMat.emissive.set(b.flash > 0 ? "#ff8fb0" : "#000000");
  const blushing = b.blush > 0 || !!b.kind;               // покраснел после воздушного поцелуя или подобрел (SPEC-022)
  m.cheeks.visible = blushing;
  const br = blushing ? 0.55 + Math.sin(t * 8) * 0.12 : 0, bb2 = blushing ? 0.1 : 0;
  for (const fm of m.faceMats) fm.emissive.setRGB(br, 0, bb2);   // SPEC-021: всё лицо (и щетина) краснеет
  // смущается: голову чуть вверх (красное лицо видно сверху), руки вместе, улыбается
  if (blushing && !shocked) { m.head.rotation.x = -0.2; m.arms[0].rotation.x = -0.5; m.arms[1].rotation.x = -0.5; m.face.mouth.rotation.z = Math.PI; }
  else m.head.rotation.x = 0;
  // SPEC-022: подобрел (идёт домой, art/11_win, art/1_papa): улыбается, краснеет (румянец — blush), машет одной рукой, другая качается
  const ML = LOOK.MOOD_LOOK;
  if (b.kind) {
    m.face.mouth.rotation.z = Math.PI;
    for (const brw of m.face.brows) brw.rotation.z = brw.userData.k * 0.2;
    m.arms[0].rotation.x = 0; m.arms[0].rotation.z = -(ML.wave + Math.sin(t * ML.waveSpeed) * ML.waveAmp);
    m.arms[1].rotation.x = b.moving ? Math.sin(b.walk) * 0.5 : 0; m.arms[1].rotation.z = 0.25;
  } else { m.arms[0].rotation.z = -0.25; m.arms[1].rotation.z = 0.25; }   // как при постройке (k × 0.25)
  if (m.blink) m.blink.material.emissiveIntensity = Math.floor(t * 3) % 2 ? 1 : 0.2;
  frightPose(m, b, t);                                                         // SPEC-111: the snake popped out
  bigWorldPose(m, b, t);                                 // SPEC-043: the cupcake in his hands, the ice, the plane look — over the pose above
}
// SPEC-040: a tree or bush is the opaque instanced drawing until its fade starts; while it fades (and while it stays faded) it is drawn
// from its own transparent materials; once fully back (a within FADE_SETTLED of 1, nothing behind it) it snaps to 1 and is instanced again
// k — the share of the way to the goal this frame goes; returns true while it is still moving
function fadeStep(f, goal, k) {
  const moving = Math.abs(goal - f.a) > LOOK.FADE_SETTLED;
  f.a += (goal - f.a) * k;
  const solid = goal === 1 && 1 - f.a < LOOK.FADE_SETTLED;
  if (solid) f.a = 1;
  setFading(f, !solid);
  if (!solid) for (const mt of f.mats) { mt.opacity = f.a; mt.userData.outline.opacity = f.a; mt.depthWrite = f.a > 0.95; }
  return moving;
}
let lastSyncT = 0, lastFadeS = 0;
// SPEC-123: the fades go by the real clock, not the view's (ui.T stands still past VIEW_DT_MAX a frame): the same time at any frame rate
function fadeDt() {
  const now = performance.now() / 1000, dt = now - lastFadeS;
  lastFadeS = now;
  return dt;
}
// a tree or a bush fades while somebody is behind it or in it
function fadeFoliage(dt) {
  const k = 1 - Math.exp(-LOOK.FOLIAGE_FADE_RATE * dt);
  let moving = false;
  for (const ft of fadeTrees) {
    const o = ft.o;
    const behind = G.littles.some(l => l.y < o.y + 4 && l.y > o.y - 80 && Math.abs(l.x - o.x) < 30) || (G.big.y < o.y + 4 && G.big.y > o.y - 90 && Math.abs(G.big.x - o.x) < 40);
    moving = fadeStep(ft, behind ? 0.35 : 1, k) || moving;
  }
  for (const fb of fadeBushes) {
    const inside = G.littles.some(l => l.kind === "player" && Math.hypot(l.x - fb.b.x, l.y - fb.b.y) < fb.b.r + 4);
    moving = fadeStep(fb, inside ? 0.45 : 1, k) || moving;
  }
  return moving;
}
// returns true while a fade (roof, tree, bush) is still moving: a frozen scene (the pause menu) is drawn again until it has settled
function syncScene(t) {
  const dt = Math.min(0.05, Math.max(0, t - lastSyncT)); lastSyncT = t;
  for (const l of G.littles) syncLittle(l, t);
  syncBig(G.big, t);
  syncSecrets3D();                                       // SPEC-077: the secrets' poses and props, over the ones just set
  syncItems(t);
  syncStars(t);
  syncBlobs();                                           // SPEC-095: the soft round shadows (touch devices), once the poses are set
  syncRain(t);                                           // SPEC-051: the coins of the coin rain
  syncKisses(t);
  syncShots(t);
  syncFind(t);                                           // SPEC-076: the hidden sticker (only near a player), its sparkle farther out
  syncSnake(t);                                          // SPEC-111: the banana snake — her cover, or she herself when she is out
  updateCone();
  // обратный отсчёт у игрока в доме Большого — стены мигают красным (SPEC-067: не пока победа решена — часы дома Большого стоят)
  const warn = mode === "play" && !timersStopped() && G.littles.some(l => l.kind === "player" && l.state === "ok" && l.dangerT > CFG.DANGER_TIME - LOOK.DANGER_WARN);
  const glow = warn ? 0.45 + Math.sin(t * 12) * 0.35 : 0;
  for (const m of bigHomeMats) m.emissive.setRGB(glow, 0, 0);
  backPivot.position.set(P(G.big.x), 0.045, P(G.big.y));
  backPivot.rotation.y = -(G.big.dir + Math.PI);
  backPivot.visible = G.big.stun <= 0 && G.big.slip <= 0 && !inMenus() && !G.big.inside;
  coneMesh.visible = !G.big.inside;                      // SPEC-051: Dad is inside his house during the coin rain
  backMat.opacity = 0.3 + Math.sin(t * 5) * 0.1;
  const sinceFade = fadeDt();
  let moving = fadeRoofs(sinceFade, t);          // SPEC-021: крыша не прячет тех, кто в доме; у безопасного — зелёный свет
  moving = fadeFoliage(sinceFade) || moving;
  for (const [i, wv] of waves.entries()) wv.position.y = (wv.userData.baseY ?? 0.04) + Math.sin(t * 2 + i) * 0.01, wv.rotation.z = Math.sin(t + i) * 0.3;
  syncTrick3D(t);                                        // SPEC-042: the sprinklers' sprays
  if (snow) {
    const pa = snow.geometry.attributes.position.array;
    for (let i = 0; i < pa.length; i += 3) {
      pa[i + 1] -= dt * (1.2 + (i % 7) * 0.1); pa[i] += Math.sin(t + i) * dt * 0.3;
      if (pa[i + 1] < 0) pa[i + 1] += 14;
    }
    snow.geometry.attributes.position.needsUpdate = true;
  }
  if (safeGlow) safeGlow.material.opacity = 0.18 + Math.sin(t * 2) * 0.08;
  camera.position.copy(camBase);
  if (ui.shake > 0) camera.position.add(shakeV.set(vrand(-1, 1), vrand(-1, 1), vrand(-1, 1)).multiplyScalar(ui.shake * 0.6 * (PHONE ? camDist / cam.dFull : 1)));   // телефон: камера ближе — трясёт слабее
  return moving;
}

// SPEC-040: draws the world (main.js asks cadence.js first); returns true while a fade is still moving. snap — the picture is also
// saved for the wardrobe's previews (previews.js), which then draw on it without drawing the world again
export function render3D(t, snap = false) {
  ui.renders++;
  syncPaper();
  const moving = syncScene(t);
  renderer.setViewport(0, 0, CSS_W, CSS_H);
  renderer.render(scene, camera);
  ui.mainPass.calls = renderer.info.render.calls; ui.mainPass.triangles = renderer.info.render.triangles;   // SPEC-025
  if (snap) snapshotWorld();
  if (previewsShown()) renderPreviews(t);   // SPEC-026: и на странице «Прогресс»
  return moving;
}

// called once by main.js, in the start order of the one-file game
export function initSync() {
  coneGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((CONE_N + 2) * 3), 3));
  for (let i = 1; i <= CONE_N; i++) coneIdx.push(0, i + 1, i);
  coneGeo.setIndex(coneIdx);
  coneMesh.frustumCulled = false;
  coneMesh.renderOrder = 2;
  scene.add(coneMesh);
  backMesh.rotation.x = -Math.PI / 2;
  backMesh.renderOrder = 2;
  backPivot.add(backMesh);
  scene.add(backPivot);
  scene.add(itemGroup);
  scene.add(starGroup);
  scene.add(coinGroup);
  scene.add(kissGroup);
  initBlobs();                                           // SPEC-095: touch devices only
}
