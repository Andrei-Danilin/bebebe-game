// SPEC-077 AC 1–15: the twelve joke secrets through the game — each one driven by its trigger through __bb, recorded once in the save, and the game plays the same with the secrets on and off (the rules themselves
// are in tests/core/secrets.test.mjs); the "New secret!" note the first time only, the jokes drawn (poses, props, the cloud), the red dot.
const { test, expect } = require("./pw");
const { openGame, step, frames, storedSave } = require("./helpers");

// ---------- the scenarios: the toolkit comes from the page ({ b: __bb, g: the game, run(sec), place(kid, x, y, dir), calm(), key(code, down), levelWith(world, ok) }) ----------
const SCENARIOS = [
  { id: "sleepy", world: "park", n: 1, calm: false, what: "Dad walks his patrol for 20 s with nobody seen or heard", run: ({ g, run }) => { for (const l of g().littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 }); run(22); } },
  { id: "dizzy", world: "park", n: 3, what: "p1 turns five times in 6 s on the move", run: ({ run, key }) => {
    const dirs = [["KeyD"], ["KeyD", "KeyS"], ["KeyS"], ["KeyS", "KeyA"], ["KeyA"], ["KeyA", "KeyW"], ["KeyW"], ["KeyW", "KeyD"]];
    let last = [];
    for (let i = 0; i < 48; i++) { for (const c of last) key(c, false); last = dirs[i % 8]; for (const c of last) key(c, true); run(0.11); }
    for (const c of last) key(c, false);
  } },
  { id: "grouphug", world: "park", n: 3, players: 2, what: "the second kid hugs as soon as Dad can be hugged again", run: ({ g, run, place, b }) => {
    const hug = l => { const d = g().big; d.dir = 0; d.state = "look"; place(l, d.x - 30, d.y, 0); run(0.1); };
    hug(g().littles[0]);
    while (g().big.hugCd > 0) b.update(b.CFG.STEP);
    hug(g().littles[1]);
  } },
  { id: "doublekiss", world: "park", n: 3, players: 2, kisses: 9, what: "a kiss hits while Dad is still red", run: ({ g, run, place }) => {
    const kiss = i => { const l = g().littles[i]; place(l, 400, 320, 0); l.kissCd = 0; g().inputs[l.slot].kiss = true; run(0.5); };
    kiss(0); kiss(1);
  } },
  { id: "banana2", world: "beach", n: 3, what: "Dad slips twice", run: ({ g, run }) => {
    for (const kind of ["banana", "watermelon"]) { g().items.push({ id: 900 + g().items.length, kind, x: g().big.x, y: g().big.y, t: 0, life: 99 }); run(0.1); while (g().big.slip > 0) run(0.05); run(0.2); }
  } },
  { id: "closecall", world: "park", n: 3, what: "out of Dad's house with a second left", run: ({ g, run, place }) => {
    const z = g().dangerZone, l = g().littles[0];
    place(g().big, 40, 600); place(l, z.x + z.w / 2, z.y + z.h / 2); l.dangerT = 4.4; run(0.2);
    place(l, z.x - 80, z.y - 40); run(0.2);
  } },
  { id: "puddles", world: "park", n: 0, what: "five different puddles", run: ({ g, run, place, key }) => {
    key("KeyD", true);                                                   // running (the keyboard is what fills the stick at every step)
    for (const p of g().trick.pieces.slice(0, 5)) { place(g().littles[0], p.cx * 32, p.cy * 32); run(0.1); place(g().littles[0], 300, 560); run(0.1); }
    key("KeyD", false);
  } },
  { id: "goal", world: "field", n: 0, what: "a football kicked by p1 comes to the goal", run: ({ g, run }) => {
    const net = g().obstacles.find(o => o.kind === "pond");
    g().shots.push({ id: 1, kind: "football", x: net.x - 3, y: net.y + net.h / 2, dx: 1, dy: 0, left: 500, bounces: 0, t: 0, by: 0, seen: false });
    run(0.1);
  } },
  { id: "icecream", world: "city", n: 0, what: "p1 stands by the waiting truck for 3 s", run: ({ g, place }) => {
    for (let i = 0; i < 210; i++) { place(g().littles[0], g().trick.st.x, g().trick.st.y); window.__bb.update(1 / 60); }
  } },
  { id: "statues", world: "school", n: 3, what: "p1 stands still through three bells", run: ({ g, run }) => { for (let k = 0; k < 3; k++) { g().trick.t = 30 * k + 26; run(5); } } },
  { id: "surf", world: "beach", n: 0, what: "p1 is in the water strip when three waves come", run: ({ g, run, place, b }) => {
    const p = g().trick.pieces[0], off = g().trick.meta.off ?? 0, W = b.CFG.TRICKS.waves;
    for (let k = 0; k < 3; k++) { g().trick.t = W.every * (k + 1) - off - W.time - 1; for (let i = 0; i < 8 * 60; i++) { place(g().littles[0], (p.x + p.w / 2) * 32, (p.y + p.h / 2) * 32); b.update(1 / 60); } }
  } },
  { id: "snowdad", world: "winter", n: 3, what: "three snowballs hit Dad", run: ({ g, run }) => {
    for (let i = 0; i < 3; i++) { g().shots.push({ id: 700 + i, kind: "snowball", x: g().big.x - 10, y: g().big.y, dx: 1, dy: 0, left: 200, bounces: 0, t: 0, by: 0, seen: false }); run(0.1); while (g().big.slip > 0) run(0.05); run(0.2); }
  } }
];

// the page's side of a scenario: a fresh seeded game of its world and level (n 0: the first level whose trick or map has what the scenario needs), the scene calm, the scenario, then what to look at
function play({ src, sc, on }) {
  const b = window.__bb, dt = b.CFG.STEP, g = () => b.game;
  for (const k of Object.keys(b.progress.secrets)) delete b.progress.secrets[k];
  b.progress.inv.kisses = sc.kisses ?? 0;
  const ok = { puddles: q => q.trick.pieces.length >= 5, goal: q => q.obstacles.some(o => o.kind === "pond"), icecream: q => q.trick.pieces.length > 0, surf: q => q.trick.pieces.length > 0 };
  const startLevel = n => { b.world = sc.world; b.level = n; b.seedRandom(9); b.startGame(sc.players ?? 1); };
  const run = s => { for (let i = 0, n = Math.round(s / dt); i < n; i++) b.update(dt); };
  const place = (l, x, y, dir) => Object.assign(l, { x, y, kx: 0, ky: 0, ...(dir === undefined ? {} : { dir }) });
  if (sc.n) startLevel(sc.n);
  else for (let n = 1; n <= 20; n++) { startLevel(n); if (ok[sc.id](g())) break; }
  if (!on) g().secrets = null;   // no watchers: the same game with the secret off
  if (sc.calm !== false) {
    for (const l of g().littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 });
    Object.assign(g().big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, noPush: 1e9 });
    g().littles.filter(l => l.kind === "player").forEach((l, i) => place(l, 300 + 40 * i, 500, 0));
  }
  const key = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true }));
  new Function("return " + src)()({ b, g, run, place, key });
  const q = g(), pick = (o, ks) => ks.map(k => o[k]);
  const state = JSON.stringify({
    t: q.stats.time, rng: q.rng.s,   // (the seed state: seedRandom does not reset the draw counter, two plays in a page would differ in it)
    hugs: q.stats.hugs, hp: q.big.hp, items: q.items.length, shots: q.shots.length,
    big: pick(q.big, ["x", "y", "dir", "state", "stun", "slip", "blush", "timer", "noPush", "hugCd", "noise", "patrolT"]),
    kids: q.littles.map(l => pick(l, ["x", "y", "dir", "state", "speedFrac", "downTimer", "dizzy", "invuln", "dangerT", "hugCd", "kissCd", "hugAnim", "moving"]))
  });
  const fired = b.events.filter(e => e.type === "secret").map(e => e.id);
  return { fired, found: { ...b.secrets.found }, state, level: q.level };
}
const playSrc = sc => ({ sc: { ...sc, run: undefined }, src: String(sc.run) });

for (const sc of SCENARIOS) {
  test(`${sc.id}: ${sc.what} — recorded once, the same game with the secret off`, async ({ page }) => {
    const errors = await openGame(page, { sim: true });
    const arg = playSrc(sc);
    const on = await page.evaluate(`(${play})(${JSON.stringify({ ...arg, on: 1 })})`);
    expect(on.fired.filter(id => id === sc.id), `the event of ${sc.id} (${on.fired})`).toHaveLength(1);
    expect(on.found[sc.id], "the date is in the secrets").toMatch(/^\d{4}-\d\d-\d\dT/);
    expect((await storedSave(page)).progress.secrets[sc.id], "and in the stored save, at once").toMatch(/^\d{4}-\d\d-\d\dT/);
    const off = await page.evaluate(`(${play})(${JSON.stringify({ ...arg, on: 0 })})`);
    expect(off.fired).toEqual([]);
    expect(Object.keys(off.found)).toEqual([]);
    expect(off.level, "the same level").toBe(on.level);
    expect(on.state, "the rules saw nothing of the secret").toBe(off.state);
    expect(errors).toEqual([]);
  });
}

// ---------- telling the player ----------
const note = page => page.evaluate(() => window.__bb.secrets.note);

test("the first time on a device: the 'New secret!' note for 2.5 s; the second time only the joke — and the album's red dot", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); });
  expect(await note(page)).toBeNull();
  await page.evaluate(() => window.__bb.secretFire("banana2"));
  expect(await note(page)).toEqual({ id: "banana2", name: "Not again!", title: "New secret!" });
  await step(page, 2.4);
  expect(await note(page), "still up").not.toBeNull();
  await step(page, 0.2);
  expect(await note(page), "gone after 2.5 s").toBeNull();
  await page.evaluate(() => window.__bb.secretFire("banana2"));
  expect(await note(page), "a secret already found: no note").toBeNull();
  expect(await page.evaluate(() => Object.keys(window.__bb.secrets.found))).toEqual(["banana2"]);
  expect(await page.evaluate(() => window.__bb.events.filter(e => e.type === "secret").length)).toBe(2);
  expect(errors).toEqual([]);
});

test("the red dot after a secret: the Character button shows it, the album opens on the Book and the dot goes; a find newer than the secret opens the album on the world", async ({ page }) => {
  const errors = await openGame(page);
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); b.secretFire("sleepy"); b.resetMenus(); b.mode = "home"; });
  await frames(page);
  expect((await page.evaluate(() => window.__bb.albumInfo.dots)), "the Character button shows it").toEqual(["home:shop"]);
  await page.evaluate(() => { window.__bb.resetMenus(); window.__bb.openShop("home", "album"); });
  await frames(page);
  const a = await page.evaluate(() => window.__bb.albumInfo);
  expect([a.kind, a.count, a.dots], "the Book opens, the secret is seen").toEqual(["secrets", 1, []]);
  await page.evaluate(() => { const b = window.__bb; b.progress.finds["park-3"] = new Date(Date.now() + 5000).toISOString(); b.resetMenus(); b.openShop("home", "album"); });
  await frames(page);
  expect((await page.evaluate(() => window.__bb.albumInfo.kind)), "a newer find: the world's page").toBe("world");
  expect(errors).toEqual([]);
});

test("an id that is no secret records nothing and breaks nothing (the probe and the event alike)", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); b.secretFire("nope"); });
  expect(await page.evaluate(() => [Object.keys(window.__bb.secrets.found), window.__bb.secrets.note, window.__bb.events.filter(e => e.type === "secret").length])).toEqual([[], null, 0]);
  expect(errors).toEqual([]);
});

test("a broken or missing secrets field in a save loads as none; known ids keep their date", { tag: "@fast" }, async ({ page }) => {
  const errors = await openGame(page, { sim: true });
  const load = save => page.evaluate(s => Object.keys(window.__bb.loadProgress(s).secrets), save);
  expect(await load({})).toEqual([]);
  expect(await load({ secrets: "sleepy" })).toEqual([]);
  expect(await load({ secrets: { sleepy: "2026-12-01T10:00:00.000Z", nonsense: "2026-12-01T10:00:00.000Z", dizzy: "no date", goal: 5 } })).toEqual(["sleepy"]);
  expect(errors).toEqual([]);
});

// ---------- the jokes, drawn ----------
const startDrawn = async (page, world = "park") => {
  await page.setViewportSize({ width: 667, height: 375 });
  const errors = await openGame(page);
  await page.evaluate(w => { const b = window.__bb; b.world = w; b.level = 3; b.startGame(1); const g = b.game; for (const l of g.littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 }); Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, noPush: 1e9 }); Object.assign(g.littles[0], { x: 400, y: 380 }); }, world);
  return errors;
};
const fire = (page, id) => page.evaluate(i => window.__bb.secretFire(i), id);
const drawn = page => page.evaluate(() => ({ ...window.__bb.secretDrawn, meshes: window.__bb.secretMeshes(), jokes: window.__bb.secrets.jokes.map(j => j.id) }));

test("every secret's effect is drawn: its word, its particles, its pose or prop", async ({ page }) => {
  test.setTimeout(120_000);
  const errors = await startDrawn(page);
  const WORD = { grouphug: "Group hug!", doublekiss: "MWAH-MWAH!", banana2: "Not again?!", closecall: "Phew! Just in time!", puddles: "Splish-splash!", goal: "GOAL!", statues: "Best statue!", surf: "Surf's up!", snowdad: "Brrr!" };
  const PARTICLES = { grouphug: "heart", goal: "confetti", statues: "star", puddles: "splash" };
  const TIMED = ["sleepy", "dizzy", "doublekiss", "puddles", "surf"];
  const seen = {};
  for (const id of await page.evaluate(() => window.__bb.secrets.list)) {
    await fire(page, id);
    await step(page, 0.1); await frames(page);
    const r = await page.evaluate(() => ({ texts: window.__bb.texts.map(t => t.text), kinds: window.__bb.particles.map(p => p.kind), ...window.__bb.secretDrawn, meshes: window.__bb.secretMeshes(), jokes: window.__bb.secrets.jokes.map(j => j.id), cone: window.__bb.secrets.cone, cap: window.__bb.secrets.cap }));
    seen[id] = r;
    if (WORD[id]) expect(r.texts, `${id}: the word`).toContain(WORD[id]);
    else expect(r.texts, `${id}: no word`).toEqual([]);
    if (PARTICLES[id]) expect(r.kinds, `${id}: its particles`).toContain(PARTICLES[id]);
    expect(r.jokes.includes(id), `${id}: a timed joke`).toBe(TIMED.includes(id));
    if (id === "dizzy") {                                    // the stars over the head and a head that wobbles (the look of a kid thrown out of Dad's house, the kid goes on)
      expect(r.meshes.dizzy.map(d => d.slot)).toEqual(["p1"]);
      const tilts = [];
      for (let i = 0; i < 6; i++) { await step(page, 0.07); await frames(page); tilts.push(...(await page.evaluate(() => window.__bb.secretMeshes().dizzy.map(d => d.tilt)))); }
      expect(tilts.some(t => Math.abs(t) > 0.01), "the head wobbles").toBe(true);
    }
    await step(page, 3.2); await frames(page);               // (the word, the particles and the timed jokes are over; the cone and the cap stay)
  }
  expect([seen.sleepy.cloud, seen.doublekiss.eyes, seen.icecream.cone, seen.snowdad.cap, seen.surf.meshes.boards]).toEqual([true, true, ["p1"], true, ["p1"]]);
  expect(errors).toEqual([]);
});

test("sleepy: the Zzz cloud over Dad for 3 s; doublekiss: heart eyes for 1 s", async ({ page }) => {
  const errors = await startDrawn(page);
  await fire(page, "sleepy");
  await step(page, 0.3); await frames(page);
  expect(await drawn(page)).toMatchObject({ cloud: true, eyes: false, jokes: ["sleepy"] });
  await step(page, 3); await frames(page);
  expect(await drawn(page)).toMatchObject({ cloud: false, jokes: [] });
  await fire(page, "doublekiss");
  await step(page, 0.3); await frames(page);
  expect(await drawn(page)).toMatchObject({ eyes: true });
  await step(page, 1); await frames(page);
  expect(await drawn(page)).toMatchObject({ eyes: false });
  expect(errors).toEqual([]);
});

test("the props: the cone in a kid's hand and Dad's snow cap stay for the level, the board for 3 s", async ({ page }) => {
  const errors = await startDrawn(page);
  await fire(page, "icecream"); await fire(page, "snowdad"); await fire(page, "surf");
  await step(page, 0.3); await frames(page);
  expect((await drawn(page)).meshes).toEqual({ cap: true, cones: ["p1"], boards: ["p1"], dizzy: [] });
  await step(page, 3.2); await frames(page);
  expect((await drawn(page)).meshes, "the board is gone").toEqual({ cap: true, cones: ["p1"], boards: [], dizzy: [] });
  await page.evaluate(() => { const b = window.__bb; b.startGame(1); });
  await step(page, 0.1); await frames(page);
  expect((await drawn(page)).meshes, "a new level starts without them").toEqual({ cap: false, cones: [], boards: [], dizzy: [] });
  expect(errors).toEqual([]);
});

test("the note on the phone: inside the screen, not over the hero", async ({ page }) => {
  const errors = await startDrawn(page);
  await fire(page, "goal");
  await step(page, 0.5); await frames(page);
  const r = await page.evaluate(() => ({ note: window.__bb.secretDrawn.note, hero: window.__bb.heroRect(0), w: window.innerWidth, h: window.innerHeight, ui: [window.__bb.CFG.UW] }));
  expect(r.note, "the note is drawn").not.toBeNull();
  expect(r.note.text).toBe("GOAL!");
  expect(r.note.x).toBeGreaterThanOrEqual(0);
  expect(r.note.y).toBeGreaterThanOrEqual(0);
  const apart = (a, b) => a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
  expect(apart(r.note, r.hero), "not over the hero").toBe(true);
  expect(errors).toEqual([]);
});

test("the note fits in all four languages for all twelve secrets (phone and desktop; PW_FONT=ci makes the wider text)", async ({ page }) => {
  test.setTimeout(240_000);
  const bad = [];
  for (const [w, h] of [[667, 375], [1280, 720]]) {
    await page.setViewportSize({ width: w, height: h });
    const errors = await openGame(page);
    await page.evaluate(() => { const b = window.__bb; b.world = "park"; b.level = 3; b.startGame(1); const g = b.game; for (const l of g.littles) if (l.kind !== "player") Object.assign(l, { state: "rest", restTimer: 1e9, x: 40, y: 40 }); Object.assign(g.big, { x: 480, y: 320, dir: 0, state: "look", timer: 1e9, noPush: 1e9 }); b.update(2.5); });
    await step(page, 2.5);
    for (const lang of ["en", "es", "pt", "ru"]) {
      await page.evaluate(l => window.__bb.setLang(l), lang);
      for (const id of await page.evaluate(() => window.__bb.secrets.list)) {
        await page.evaluate(i => { const b = window.__bb; for (const k of Object.keys(b.progress.secrets)) delete b.progress.secrets[k]; b.secretFire(i); }, id);
        await step(page, 0.5); await frames(page);
        const r = await page.evaluate(() => ({ uw: window.__bb.uiSize.w, note: window.__bb.secretDrawn.note, over: window.__bb.textOverflows.map(t => t.text) }));
        if (!r.note) bad.push(`${w} ${lang} ${id}: no note`);
        else if (r.note.x < 0 || r.note.x + r.note.w > r.uw) bad.push(`${w} ${lang} ${id}: the plate (${Math.round(r.note.x)}…${Math.round(r.note.x + r.note.w)}) leaves the screen (${r.uw})`);
        if (r.over.length) bad.push(`${w} ${lang} ${id}: text overflow ${r.over}`);
        await step(page, 2.2);
      }
    }
    expect(errors).toEqual([]);
  }
  expect(bad).toEqual([]);
});
