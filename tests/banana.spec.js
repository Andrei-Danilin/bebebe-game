// SPEC-128: every banana on the ground is one standing sticker with the drawn peel (item_banana): big, upright, on the ground, and all of them share one texture and one geometry.
const { test, expect } = require("./pw");
const { openGame, frames } = require("./helpers");

const startPark = page => page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 1; b.startGame(1); Object.assign(b.big, { state: "look", timer: 1e9 }); b.items.length = 0; });
// n bananas in a row by the kid (life: seconds left)
const drop = (page, n, life = 99) => page.evaluate(([count, left]) => {
  const b = window.__bb, l = b.littles[0];
  b.items.length = 0;
  for (let i = 0; i < count; i++) b.items.push({ id: 700 + i, kind: "banana", x: l.x + 40 + 24 * (i % 10), y: l.y + 40 + 20 * Math.floor(i / 10), t: 0, life: left });
}, [n, life]);
// what is drawn for each banana (the pools are the game's own module, so this reads the scene itself)
const bananas = page => page.evaluate(async () => {
  const { itemMeshes } = await import("./src/client/three/pools.js"), THREE = await import("three");
  return window.__bb.items.filter(it => it.kind === "banana" && itemMeshes.has(it.id)).map(it => {
    const g = itemMeshes.get(it.id), meshes = [];
    g.traverse(o => { if (o.isMesh) meshes.push(o); });
    const q = meshes[0], box = new THREE.Box3().setFromObject(q), cv = q.material.map.image, px = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data;
    let x0 = cv.width, x1 = 0, y0 = cv.height, y1 = 0;
    for (let y = 0; y < cv.height; y++) for (let x = 0; x < cv.width; x++) if (px[(y * cv.width + x) * 4 + 3] > 128) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    return { meshes: meshes.length, ring: !!g.getObjectByName("ring"), visible: g.visible, shadow: q.castShadow, width: box.max.x - box.min.x, height: box.max.y - box.min.y, bottom: box.min.y, scale: q.getWorldScale(new THREE.Vector3()).toArray(),
      turn: [g.rotation.y, q.rotation.y, q.rotation.z], tilt: q.rotation.x, picture: !!q.material.userData.pic, texture: q.material.map.uuid, geometry: q.geometry.uuid, material: q.material.uuid,
      painted: { w: (x1 - x0 + 1) / cv.width, h: (y1 - y0 + 1) / cv.height, under: (cv.height - 1 - y1) / cv.height } };
  });
});

test("a banana is one standing quad with its picture: big, upright, on the ground, not turning, no ring", async ({ page }) => {
  const errors = await openGame(page);
  await page.waitForFunction(() => window.__bb.artInfo.done);
  await startPark(page);
  await drop(page, 3);
  await frames(page);
  const L = await page.evaluate(() => window.__bb.CFG.BANANA_LOOK), first = await bananas(page);
  expect(first.length).toBe(3);
  for (const m of first) {
    expect([m.meshes, m.ring, m.shadow, m.picture], "one quad, no ring, no shadow of its own, the picture").toEqual([1, false, false, true]);
    expect(L.size).toBeGreaterThanOrEqual(1);
    expect(m.width).toBeGreaterThanOrEqual(L.size - 1e-6);
    expect(m.painted.w, "the picture takes the whole width").toBeGreaterThan(0.92);
    expect(m.painted.w / m.painted.h, "not stretched: the sheet's picture is 208 × 148").toBeCloseTo(200 / 140, 1);
    expect(m.painted.under, "it stands on the lower edge").toBeLessThan(0.05);
    expect(m.scale.map(v => +v.toFixed(3)), "not mirrored or stretched").toEqual([1, 1, 1]);
    expect(m.turn).toEqual([0, 0, 0]);
    expect(m.tilt, "tilted to the camera").toBeCloseTo(L.tilt, 5);
    expect(m.bottom, "its lower edge is on the ground").toBeGreaterThanOrEqual(0);
    expect(m.bottom).toBeLessThan(0.1);
  }
  await page.waitForTimeout(300);
  await frames(page);
  expect((await bananas(page)).map(m => m.turn), "it does not turn").toEqual(first.map(m => m.turn));
  // it blinks before it goes
  await drop(page, 1, 2);
  const seen = new Set();
  for (let i = 0; i < 20 && seen.size < 2; i++) { await page.waitForTimeout(40); await frames(page); seen.add((await bananas(page))[0].visible); }
  expect(seen.size, "shown and hidden").toBe(2);
  expect(errors).toEqual([]);
});

test("without the picture the code paints a yellow peel; when it comes the quad is painted again", async ({ page }) => {
  // the picture is held inside the page: a request held on the network would also hold the page's load event
  await page.addInitScript(() => {
    const proto = HTMLImageElement.prototype, src = Object.getOwnPropertyDescriptor(proto, "src"), decode = proto.decode;
    const released = new Promise(r => { window.__releaseBanana = r; });
    Object.defineProperty(proto, "src", { ...src, set(v) { if (/item_banana\.webp/.test(v)) this.held = v; else src.set.call(this, v); } });
    proto.decode = function () { return this.held ? released.then(() => { src.set.call(this, this.held); return decode.call(this); }) : decode.call(this); };
  });
  const errors = await openGame(page);
  await startPark(page);
  await drop(page, 2);
  await frames(page);
  const code = await bananas(page);
  expect(code.map(m => m.picture)).toEqual([false, false]);
  expect(code[0].painted.w, "something is painted").toBeGreaterThan(0.6);
  const peel = await page.evaluate(async () => {
    const { itemMeshes } = await import("./src/client/three/pools.js"), B = window.__bb.CFG.BANANA_LOOK;
    let quad; [...itemMeshes.values()][0].traverse(o => { if (o.isMesh) quad = o; });
    const cv = quad.material.map.image, rgb = cv.getContext("2d").getImageData(cv.width * 0.5, cv.height * 0.65, 1, 1).data;
    return { got: "#" + [...rgb.slice(0, 3)].map(v => v.toString(16).padStart(2, "0")).join(""), want: B.peel };
  });
  expect(peel.got, "the code's peel is yellow").toBe(peel.want);
  await page.evaluate(() => window.__releaseBanana());
  await expect.poll(async () => { await frames(page); return (await bananas(page)).map(m => m.picture); }).toEqual([true, true]);
  expect((await bananas(page))[0].texture).not.toBe(code[0].texture);
  expect(errors).toEqual([]);
});

test("bananas share one texture and one geometry, each is one draw call, and fifty of them leave nothing behind", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = await openGame(page);
  await page.waitForFunction(() => window.__bb.artInfo.done);
  await startPark(page);
  await frames(page);
  const info = () => page.evaluate(async () => {
    const { renderer } = await import("./src/client/three/setup.js");
    return { geometries: renderer.info.memory.geometries, textures: renderer.info.memory.textures, programs: renderer.info.programs.length };
  });
  const calls = async n => { await drop(page, n); await frames(page); await frames(page); return page.evaluate(() => window.__bb.perf().draw.calls); };
  const cold = (await info()).programs;                    // no banana has been drawn yet
  await calls(1);
  expect((await info()).programs, "the first banana compiles nothing: the warm start did").toBe(cold);
  await calls(0);
  const base = await info(), none = await calls(0);
  expect(await calls(10) - none, "one draw call each").toBe(10);
  await calls(50);
  const all = await bananas(page);
  expect(all.length).toBe(50);
  expect(new Set(all.map(m => `${m.texture} ${m.geometry} ${m.material}`)).size).toBe(1);
  await calls(0);
  expect(await info(), "nothing is left behind").toEqual(base);
  expect(errors).toEqual([]);
});
