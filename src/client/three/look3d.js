// SPEC-011: look3D(part): how the 3D scene is drawn, for the tests (SPEC-021). Client module (moved out of index.html in
// Phase C).

import * as THREE from "three";
import { CELL, COLS, ROWS, W } from "../../core/config.js";
import { BIG_SKINS, EXTRAS, indexOfId } from "../../core/wardrobe.js";
import { makeLook } from "../outfits.js";
import { buildBigModel, buildLittleModel, charGroup, modelOf, models } from "./characters.js";
import { fadeState, isFrozen } from "./batch.js";
import { blobInfo } from "./blobs.js";
import { HOUSE_BUILDS, houseInfo, houseRoofs } from "./houses.js";
import { fadeBushes, fadeTrees } from "./map3d.js";
import { mapGroup } from "./mapstate.js";
import { disposeTree, gradTex, groundCanvas, groundTex, ownMat, paperMade, paperMat, paperMesh, paperU } from "./materials.js";
import { camera, renderer, scene, sun } from "./setup.js";
import { HATCHED } from "./themes.js";
import { G } from "../../core/active.js";

// whether an object and every parent of it are visible
const visibleUp = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
// луч от камеры к голове героя: упирается ли в непрозрачную крышу
function roofHides(e) {
  const m = modelOf(e);
  if (!m) return false;
  const head = m.head.getWorldPosition(new THREE.Vector3()), dir = head.clone().sub(camera.position), dist = dir.length();
  const hits = new THREE.Raycaster(camera.position.clone(), dir.normalize(), 0, dist).intersectObjects(houseRoofs.flatMap(hr => hr.meshes), false);
  return hits.some(h => h.object.visible && h.object.material.opacity > 0.5);
}
// SPEC-021 (тесты): как нарисована 3D-сцена. look3D() — всё; look3D("houses") и т. п. — только эта часть (дёшево, для опроса):
// outline — контуры (цвета, во сколько раз толще просьбы детали, неровность, сдвиг, у кого контур, подпись карты), materials — тона
// заливки, типы материалов, тень солнца; paper — бумажное зерно; ground — штрихи земли; hatch — штриховка; houses — домики, крыши
// и луч камеры к голове каждого маленького (roofHides); memory — текстуры и геометрии рендерера
const LOOK_PARTS = {
  outline() {
    const ratios = [], colors = new Set(), kinds = {};
    let hulls = 0, shifted = 0, mapSig = 0, castingHulls = 0;
    const kindOf = o => { for (let q = o; q; q = q.parent) { if (q.userData.piece || q.userData.obj) return q.userData.piece || q.userData.obj; if (q === charGroup) return "character"; } return "other"; };
    const under = (o, root) => { for (let q = o; q; q = q.parent) if (q === root) return true; return false; };
    scene.traverse(o => {
      if (!o.isMesh || !o.userData.hull) return;
      hulls++;
      if (o.castShadow) castingHulls++;                  // SPEC-040 AC 2: a hull never casts a shadow
      const box = o.parent.geometry.boundingBox, sz = new THREE.Vector3(); box.getSize(sz);
      const r = ["x", "y", "z"].map(a => (o.scale[a] - 1) * Math.max(sz[a], 0.02) / 2 / o.userData.hull);
      ratios.push(...r);
      colors.add("#" + o.material.color.getHexString());
      if (o.position.lengthSq() > 0) shifted++;
      const k = kindOf(o.parent); kinds[k] = (kinds[k] || 0) + 1;
      if (under(o, mapGroup)) mapSig += r[0] + r[1] * 3 + r[2] * 7 + o.position.x * 11;
    });
    ratios.sort((a, b) => a - b);
    const med = ratios[ratios.length >> 1] || 0;
    return { outline: { colors: [...colors], hulls, castingHulls, k: med, spread: med ? (ratios[ratios.length - 1] - ratios[0]) / med : 0, shifted: hulls ? shifted / hulls : 0, kinds, mapSig: +mapSig.toFixed(6) } };
  },
  materials() {
    const types = new Set();
    let toonOffGradient = 0;
    scene.traverse(o => {
      if (!o.isMesh || o === paperMesh) return;
      types.add(o.material.type);
      if (o.material.isMeshToonMaterial && o.material.gradientMap !== gradTex) toonOffGradient++;
    });
    return { tones: new Set(gradTex.image.data).size === gradTex.image.width ? gradTex.image.width : -1, materials: [...types], toonOffGradient,
      shadow: { intensity: sun.shadow.intensity, radius: sun.shadow.radius } };
  },
  paper: () => ({ paper: { shown: paperMesh.visible, blend: paperMat.blending === THREE.MultiplyBlending ? "multiply" : "other", alpha: paperU.uAlpha.value,
    over3D: paperMesh.parent === scene && !paperMat.depthTest && paperMesh.renderOrder >= Math.max(...scene.children.map(o => o.renderOrder)), made: paperMade } }),
  // земля: по клеткам без пола — сколько разных цветов в середине клетки, во сколько раз цвет меняется поперёк штрихов сильнее,
  // чем вдоль (штрихи идут снизу-слева вверх-вправо), средний цвет
  ground() {
    const gc = groundCanvas, gd = gc.getContext("2d").getImageData(0, 0, gc.width, gc.height).data, k = gc.width / W, B = 12 * k, cols = [], diags = [], mean = [0, 0, 0];
    let nMean = 0;
    const px = (x, y) => (y * gc.width + x) * 4, df = (i, j) => Math.abs(gd[i] - gd[j]) + Math.abs(gd[i + 1] - gd[j + 1]) + Math.abs(gd[i + 2] - gd[j + 2]);
    for (let cy = 0; cy < ROWS; cy++) for (let cx = 0; cx < COLS; cx++) {
      const x0 = (cx + 0.5) * CELL * k - B / 2, y0 = (cy + 0.5) * CELL * k - B / 2;
      if (G.floors.some(f => (cx + 1) * CELL > f.x && cx * CELL < f.x + f.w && (cy + 1) * CELL > f.y && cy * CELL < f.y + f.h)) continue;
      const seen = new Set(); let along = 0, across = 0;
      for (let y = y0 + 3; y < y0 + B - 3; y++) for (let x = x0 + 3; x < x0 + B - 3; x++) {
        const i = px(x, y); seen.add((gd[i] << 16) | (gd[i + 1] << 8) | gd[i + 2]);
        along += df(i, px(x + 3, y - 3)); across += df(i, px(x + 3, y + 3));
        mean[0] += gd[i]; mean[1] += gd[i + 1]; mean[2] += gd[i + 2]; nMean++;
      }
      cols.push(seen.size); diags.push(along ? across / along : 1);
    }
    const midOf = a => (a.sort((p, q) => p - q), a[a.length >> 1] || 0);
    return { ground: { colors: midOf(cols), diag: midOf(diags), mean: mean.map(v => Math.round(v / Math.max(1, nMean))) } };
  },
  // штриховка: стены, домики и крыши карты — у всех ли материал со штриховкой; сколько программ со штриховкой собрано
  hatch() {
    const plain = [];
    let pieces = 0;
    if (mapGroup) mapGroup.traverse(q => { if (q.isMesh && HATCHED.has(q.userData.piece)) { pieces++; if (!q.material.userData.hatch) plain.push(q.userData.piece); } });
    return { hatch: { pieces, plain: [...new Set(plain)], programs: (renderer.info.programs || []).filter(q => q.cacheKey.includes("hatch")).length } };
  },
  houses: () => ({
    houses: houseInfo && { snow: houseInfo.snow,
      kid: houseInfo.kid && { ...houseInfo.kid, fade: undefined, alpha: houseInfo.kid.fade.a, glow: houseInfo.kid.fade.glowNow || 0 },
      big: houseInfo.big && { ...houseInfo.big, fade: undefined, alpha: houseInfo.big.fade.a } },
    roofHides: G.littles.map(roofHides),
    bigHides: roofHides(G.big),
    roofBoxes: houseRoofs.map(hr => { const b = new THREE.Box3().setFromObject(hr.g); return { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z }; }),   // where each roof is (cells; kids' first)                           // SPEC-044: the same for the Big One
    builders: HOUSE_BUILDS }),
  // SPEC-040 AC 5: the trees, bushes and roofs — how each is drawn now (a: its opacity, fading: drawn from its own transparent meshes, transparent: the
  // material it is drawn with is transparent, instanced: drawn as an instance of the opaque batch), where it stands (px of the world)
  fades: () => ({ fades: {
    trees: fadeTrees.map(f => ({ ...fadeState(f), x: f.o.x, y: f.o.y })),
    bushes: fadeBushes.map(f => ({ ...fadeState(f), x: f.b.x, y: f.b.y, r: f.b.r })),
    roofs: houseRoofs.map(r => ({ a: +r.a.toFixed(3), transparent: r.mats.some(m => m.transparent), solid: r.mats.every(m => !m.transparent && !m.userData.outline.transparent), visible: r.g.visible }))
  } }),
  // SPEC-040 AC 2: how the map is drawn — instanced batches (and the parts they replace), joined meshes, meshes still drawn one by one
  batch: () => {
    let instanced = 0, instances = 0, joined = 0, hidden = 0, drawn = 0, castingHulls = 0;
    mapGroup.traverse(o => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) { instanced++; instances += o.count; } else if (o.userData.joined) joined++;
      if (o.userData.batched) hidden++; else if (visibleUp(o)) drawn++;
      if (o.userData.hull && o.castShadow) castingHulls++;
    });
    // SPEC-095 AC 3: what the per-frame matrix update walks (the scene without the frozen subtrees of retired originals) and what it leaves alone
    let updating = 0, retired = 0;
    const walk = o => { if (isFrozen(o)) return; updating++; o.children.forEach(walk); };
    walk(scene);
    scene.traverse(o => { if (o.userData.batched) retired++; });
    return { batch: { instanced, instances, joined, hidden, drawn, castingHulls, updating, retired } };
  },
  // SPEC-095 AC 1 / 2: the picture without shadow maps — the renderer's switch, the sun, who still casts or receives, and the blob shadows (null: none made)
  shadows: () => {
    let casters = 0, receivers = 0;
    const live = renderer.shadowMap.enabled && sun.castShadow;   // (three.js draws no shadow of a caster's flag while the renderer has no shadow map or the sun casts none)
    scene.traverse(o => { if (o.isMesh && o.visible && o.layers.test(camera.layers)) { if (live && o.castShadow) casters++; if (o.receiveShadow) receivers++; } });
    return { shadows: { map: renderer.shadowMap.enabled, sun: sun.castShadow, casters, receivers, blobs: blobInfo() } };
  },
  memory: () => ({ memory: { ...renderer.info.memory } }),
  // SPEC-102: how each model is drawn — the meshes drawn for it now (visible, on the camera's layer; skinned: the joined ones), the parts retired in its favour
  models: () => {
    const shown = o => visibleUp(o) && o.layers.test(camera.layers);
    return { models: [...models].map(([id, m]) => {
      let drawn = 0, skinned = 0, retired = 0;
      m.root.traverse(o => { if (!o.isMesh) return; if (o.userData.batched) retired++; else if (shown(o)) { drawn++; if (o.isSkinnedMesh) skinned++; } });
      return { id, drawn, skinned, retired };
    }) };
  }
};
// SPEC-025 AC 15 (tests): disposeTree on a test group — an own material with its own texture map, an own material on the shared
// ground texture (and the shared toon gradient): which of them were freed (three.js "dispose" events)
export function disposeCheck() {
  const freed = new Set(), listeners = [];
  const watch = (o, k) => { const fn = () => freed.add(k); o.addEventListener("dispose", fn); listeners.push([o, fn]); return o; };
  const own = watch(new THREE.CanvasTexture(document.createElement("canvas")), "ownMap");
  const a = watch(ownMat("#ffffff"), "material"); a.map = own;
  const b = ownMat("#ffffff"); b.map = groundTex;
  watch(groundTex, "sharedMap"); watch(gradTex, "gradient");
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), a), new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), b));
  disposeTree(g);
  for (const [o, fn] of listeners) o.removeEventListener("dispose", fn);   // the shared textures keep no test listener
  return { ownMap: freed.has("ownMap"), sharedMap: freed.has("sharedMap"), gradient: freed.has("gradient"), material: freed.has("material") };
}
export function look3D(only) {
  if (only) return LOOK_PARTS[only] ? LOOK_PARTS[only]() : null;
  return Object.assign({}, ...Object.values(LOOK_PARTS).map(f => f()));
}

// SPEC-078 (tests): a fresh model with the accessory `id` — a kid (`opt.hat`: the hat's index) or Dad (`opt.skin`: his look's id) — measured and let go: { id (the group's tag), meshes (the parts, outline hulls not counted),
// min / max (the accessory's box in the head's own units: x right, y up, z forward) }; null when the model has none
export function extraProbe(kind, id, opt = {}) {
  const dad = kind === "dad";
  const m = dad ? buildBigModel({ ...BIG_SKINS.find(s => s.id === opt.skin), extra: id })
    : buildLittleModel(makeLook({ hair: 0, hat: opt.hat ?? 0, jacket: 0, pants: 0, extra: indexOfId(EXTRAS, id) }), false);
  try {
    if (!m.extra) return null;
    m.root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(m.extra), at = new THREE.Vector3().setFromMatrixPosition(m.head.matrixWorld), k = m.head.scale.x;
    const rel = v => [v.x - at.x, v.y - at.y, v.z - at.z].map(n => +(n / k).toFixed(3));
    let meshes = 0;
    m.extra.traverse(o => { if (o.isMesh && !o.userData.hull) meshes++; });
    return { id: m.extra.userData.extra, meshes, min: rel(box.min), max: rel(box.max) };
  } finally { disposeTree(m.root); }
}
