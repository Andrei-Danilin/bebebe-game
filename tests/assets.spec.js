// SPEC-020 AC 1: the art pipeline (scripts/assets.js + scripts/assets.json → assets/).
// Node-only: no page fixture, so no browser starts. Reads the committed assets/ and re-runs a small part of the
// pipeline twice into temp folders to check that it is deterministic.
// Node-only: plain @playwright/test, not ./pw (its auto failure-screenshot fixture would start a browser for nothing) —
// allowed by name in smoke.spec.js ("every spec file uses ./pw").
const { test, expect } = require("@playwright/test");
const fs = require("fs");
const os = require("os");
const path = require("path");
const sharp = require("sharp");
const { run, spriteNames, loadManifest, listBlocks, between, MARK, ART_FILE, SW, ROOT } = require("../scripts/assets");

const ASSETS = path.join(ROOT, "assets");
const manifest = loadManifest();
const names = spriteNames(manifest);
// sprites keyed to transparency (everything but the paper pictures)
const keyed = manifest.sources.filter(s => s.mode !== "paper").flatMap(s =>
  [s.name, ...(s.names || []), ...Object.keys(s.boxes || {}), ...Object.keys(s.circles || {})].filter(Boolean));

test("every sprite named in the manifest exists in assets/ @fast", async () => {
  expect(names.length).toBeGreaterThan(100);
  expect(new Set(names).size).toBe(names.length);              // no name used twice
  const missing = names.filter(n => !fs.existsSync(path.join(ASSETS, n + ".webp")));
  expect(missing).toEqual([]);
  const extra = fs.readdirSync(ASSETS).filter(f => f.endsWith(".webp") && !names.includes(f.slice(0, -5)));
  expect(extra).toEqual([]);
  // the manifest only names art/ files that exist
  expect(manifest.sources.filter(s => !fs.existsSync(path.join(ROOT, "art", s.src))).map(s => s.src)).toEqual([]);
});

// SPEC-027 AC 1 / 2a: the menu icons (28), the 15 missing clothes (29) and the small icons (34) are cut into assets/
test("the SPEC-027 sheets give their sprites: menu icons, the missing clothes, the small icons @fast", async () => {
  const want = ["menu_play", "menu_story", "menu_character", "tab_progress",
    "jacket_tshirt", "jacket_orange_stripes", "jacket_purple_zip", "jacket_pink_hoodie", "jacket_teal_zip",
    "jacket_hero_cape", "jacket_ninja", "jacket_sailor", "jacket_raincoat", "hat_ninja",
    "pants_black", "pants_red", "pants_green", "pants_pink_shorts", "pants_purple",
    "ui_friends", "ui_dice", "ui_question", "ui_pencil", "ui_pack", "ui_ear", "ui_map", "ui_check", "ui_cross"];
  expect(want.filter(n => !names.includes(n)), "named in scripts/assets.json").toEqual([]);
  expect(want.filter(n => !fs.existsSync(path.join(ASSETS, n + ".webp"))), "written to assets/").toEqual([]);
  const src = n => manifest.sources.find(s => (s.names || []).includes(n));
  expect([src("menu_play")?.src, src("menu_play")?.size, src("jacket_tshirt")?.src, src("jacket_tshirt")?.size, src("ui_dice")?.src])
    .toEqual(["28_menu_icons.webp", "button", "29_wardrobe_2.webp", "icon", "34_small_icons.webp"]);
});

// SPEC-052 AC 7: art/43_online_icons has three rows and the third repeats the second — only the top two rows (10 sprites, left to right) are mapped; the big menu icon is of the
// menu size class of sheet 28 ("button"), the rest of the small icon class of sheet 34 ("icon"); the pieces of an icon (the heart and the dotted line of menu_online, the dotted arrow
// of ui_reconnect, the crown's sparkles, the coins) stay with it
test("SPEC-052: the online icon sheet gives its 10 sprites (top two rows; the duplicate third row is ignored) in the right size classes @fast", async () => {
  const want = ["menu_online", "ui_crown", "ui_bot", "ui_reconnect", "ui_unlock", "ui_link", "ui_key", "ui_plus", "ui_friends_bonus", "ui_coin_rain"];
  const entries = manifest.sources.filter(s => s.src === "43_online_icons.webp");
  expect(entries.length).toBeGreaterThan(0);
  expect(want.filter(n => !names.includes(n)), "named in scripts/assets.json").toEqual([]);
  expect(want.filter(n => !fs.existsSync(path.join(ASSETS, n + ".webp"))), "written to assets/").toEqual([]);
  expect(entries.flatMap(e => e.names.filter(Boolean)), "exactly the ten, in reading order").toEqual(want);
  const sizeOf = n => entries.find(e => e.names.includes(n)).size;
  expect([sizeOf("menu_online"), ...want.slice(1).map(sizeOf)], "menu size class (28) for the menu icon, the small icon class (34) for the rest").toEqual(["button", ...want.slice(1).map(() => "icon")]);
  expect(manifest.sources.find(s => s.src === "28_menu_icons.webp").size).toBe("button");
  expect(manifest.sources.find(s => s.src === "34_small_icons.webp").size).toBe("icon");
  const dim = async n => { const m = await sharp(path.join(ASSETS, n + ".webp")).metadata(); return [m.width, m.height]; };
  const [mw, mh] = await dim("menu_online");
  expect(mw / mh, "both houses, the kids, the heart and the dotted line: a wide picture").toBeGreaterThan(1.4);
  const [rw, rh] = await dim("ui_reconnect");
  expect(rw / rh, "the dotted arrow stays with the bars: the picture is as wide as it is high").toBeGreaterThan(0.9);
  expect(await sharp(path.join(ASSETS, "ui_reconnect.webp")).metadata().then(m => m.hasAlpha), "keyed to transparency").toBe(true);
});

// SPEC-033 AC 2: the How to play card picture (art/36) is a paper picture cropped above its row of colour swatches
test("SPEC-033: howto_card is the cropped art/36 on paper (the swatches are cut off) @fast", async () => {
  const s = manifest.sources.find(q => q.src === "36_howto_card.webp");
  expect([s?.mode, s?.size, s?.name], "36_howto_card.webp").toEqual(["paper", "background", "howto_card"]);
  expect(s.crop, "keeps the top 735 px of the 1200×896 source").toEqual([0, 0, 1200, 735]);
  const src = await sharp(path.join(ROOT, "art", "36_howto_card.webp")).metadata();
  expect([src.width, src.height], "the source is untouched").toEqual([1200, 896]);
  const m = await sharp(path.join(ASSETS, "howto_card.webp")).metadata();
  expect([m.width, m.height], "the cropped picture").toEqual([1200, 735]);
});
// SPEC-049 AC 5: the crop line cut an arrow drawn at the bottom left (x 65–93, y 710–752): its lower half was a stray fragment on the card.
// The crop and the size are the same (the picture is no smaller); the spot is painted with the paper around it (erase), the ruled line and the margin stay.
test("SPEC-049: howto_card has no arrow fragment at its bottom left, the crop and size are unchanged @fast", async () => {
  const s = manifest.sources.find(q => q.src === "36_howto_card.webp");
  expect(s.crop, "the crop is as before").toEqual([0, 0, 1200, 735]);
  expect(s.erase, "the spot is erased").toEqual([[79, 724, 21]]);
  const { data, info } = await sharp(path.join(ASSETS, "howto_card.webp")).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const dark = (x0, y0, x1, y1) => { let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * info.width + x) * 3; if (data[i] + data[i + 1] + data[i + 2] < 3 * 130) n++; } return n; };
  expect(dark(62, 708, 98, 735), "no dark ink where the arrow was").toBe(0);
  expect(dark(0, 40, 1200, 700), "the rest of the picture still has its drawing").toBeGreaterThan(20000);
  expect(dark(130, 640, 330, 700), "the spiral beside it is untouched").toBeGreaterThan(300);
});

// SPEC-050 AC 3: the six boss / bonus story pictures are made from the redrawn art (the world houses); same names, no crop, the background size class; `10_end` and `11_win` are unchanged
test("SPEC-050: story_park, _field, _city, _school, _beach and _winter are the redrawn art/9_1…9_4, 26_1, 26_2; story_end and story_win are as they were @fast", async () => {
  const pairs = [["9_1_boss_park", "story_park"], ["9_2_boss_field", "story_field"], ["9_3_boss_city", "story_city"], ["9_4_boss_school", "story_school"], ["26_1_bonus_beach", "story_beach"], ["26_2_bonus_winter", "story_winter"], ["10_end", "story_end"], ["11_win", "story_win"]];
  const off = [];
  for (const [art, name] of pairs) {
    const s = manifest.sources.find(q => q.src === art + ".webp");
    expect(s && [s.name, s.size, s.mode, s.crop], `${art}: the manifest entry (name, size class, mode, no crop)`).toEqual([name, "background", "paper", undefined]);
    const sprite = path.join(ASSETS, name + ".webp"), m = await sharp(sprite).metadata();
    const a = await sharp(path.join(ROOT, "art", art + ".webp")).resize(m.width, m.height, { fit: "fill" }).removeAlpha().raw().toBuffer();
    const b = await sharp(sprite).removeAlpha().raw().toBuffer();
    let sum = 0;
    for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
    const mean = sum / a.length;
    if (mean > 3) off.push(`${name}: mean difference ${mean.toFixed(1)}/255 from art/${art}.webp (the old picture?)`);
    expect(fs.statSync(sprite).size, `${name}: within the background size class (≤ 250 KB)`).toBeLessThanOrEqual(250 * 1024);
  }
  expect(off).toEqual([]);
});

// SPEC-029 AC 6: the tutorial sheets (paper, one picture each; A4's stray words erased) and sheet 30 (11 items in reading
// order) — sheet 30 replaces every crop of the old v1/staff.webp, whose entry is gone
test("SPEC-029: the tutorial pictures and sheet 30 replace v1/staff @fast", async () => {
  const by = src => manifest.sources.find(s => s.src === src);
  expect(manifest.sources.filter(s => s.src.startsWith("v1/")).map(s => s.src), "no v1 source").toEqual([]);
  for (const [src, name] of [["31_tutorial_a.webp", "tutorial_a"], ["32_tutorial_b.webp", "tutorial_b"], ["33_tutorial_c.webp", "tutorial_c"], ["54_tutorial_d.webp", "tutorial_d"]]) {
    const s = by(src);
    expect([s?.mode, s?.size, s?.name], src).toEqual(["paper", "background", name]);
    const m = await sharp(path.join(ASSETS, name + ".webp")).metadata();
    // SPEC-032: sheet A was redrawn at 1200×896 (the same 4:3 shape)
    expect([m.width, m.height], `${name}: the whole 2×2 sheet`).toEqual(["tutorial_a", "tutorial_d"].includes(name) ? [1200, 896] : [1024, 765]);   // SPEC-088: sheet D was drawn at 1200×896 too
  }
  // SPEC-032: A4 is redrawn without the line and the words — SPEC-029's erase circles (measured on the old picture) are gone
  expect(by("31_tutorial_a.webp").erase, "A4: nothing to erase on the redrawn sheet").toBe(undefined);
  expect(by("30_items.webp")).toMatchObject({ mode: "sheet", size: "icon", names: ["item_boots", "item_cape", "item_banana", "item_mittens", "item_mega_mittens",
    "item_kiss", "item_star", "item_coin", "heart_full", "heart_half", "heart_empty"] });
});

// SPEC-049 AC 8: art/42 → the Skip icon and the two Music icons (sheet, left to right). The white triangles and the bar of the Skip icon have light green
// marker strokes inside: keyed as they come, a stroke left a transparent hole in a triangle — "holeMin" keeps enclosed patches of the key colour opaque.
test("SPEC-049: art/42 gives ui_skip, ui_music_on and ui_music_off; the skip icon has no hole inside @fast", async () => {
  const s = manifest.sources.find(q => q.src === "42_icons_extra.webp");
  expect([s?.mode, s?.size, s?.names], "42_icons_extra.webp").toEqual(["sheet", "icon", ["ui_skip", "ui_music_on", "ui_music_off"]]);
  expect(s.rekey.ui_skip.holeMin, "the skip icon only: enclosed key-coloured strokes stay opaque").toBeGreaterThan(0);
  expect(s.holeMin, "not the notes: the crossed note's gap between its stems is a real gap").toBeUndefined();
  for (const nm of s.names) expect(fs.existsSync(path.join(ASSETS, nm + ".webp")), nm).toBe(true);
  const meta = {};
  for (const nm of s.names) { const m2 = await sharp(path.join(ASSETS, nm + ".webp")).metadata(); meta[nm] = [m2.width, m2.height]; expect(Math.max(...meta[nm]), `${nm}: icon size class`).toBeLessThanOrEqual(manifest.sizes.icon); }
  expect(meta.ui_skip[0], "the skip icon is wider than tall").toBeGreaterThan(meta.ui_skip[1]);
  // a transparent pixel that the border cannot reach (4-neighbours through transparent pixels) is a hole inside the drawing
  for (const nm of ["ui_skip", "ui_music_on"]) {
    const { data, info } = await sharp(path.join(ASSETS, nm + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, clear = i => data[i * 4 + 3] < 40, out = new Uint8Array(W * H), stack = [];
    const push = i => { if (clear(i) && !out[i]) { out[i] = 1; stack.push(i); } };
    for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
    for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
    while (stack.length) { const i = stack.pop(), x = i % W; if (x > 0) push(i - 1); if (x < W - 1) push(i + 1); if (i >= W) push(i - W); if (i < W * (H - 1)) push(i + W); }
    let holes = 0; for (let i = 0; i < W * H; i++) if (clear(i) && !out[i]) holes++;
    expect(holes, `${nm}: transparent pixels inside the drawing`).toBe(0);
  }
  // the crossed note keeps its red line (red-dominant opaque pixels), the note's heart is pink
  const { data, info } = await sharp(path.join(ASSETS, "ui_music_off.webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let red = 0; for (let i = 0; i < info.width * info.height; i++) if (data[i * 4 + 3] > 200 && data[i * 4] > 180 && data[i * 4 + 1] < 90 && data[i * 4 + 2] < 90) red++;
  expect(red, "ui_music_off: the red line").toBeGreaterThan(500);
  let green = 0; for (let i = 0; i < info.width * info.height; i++) if (data[i * 4 + 3] > 200 && data[i * 4 + 1] > 120 && data[i * 4 + 1] - Math.max(data[i * 4], data[i * 4 + 2]) > 60) green++;
  expect(green, "ui_music_off: no patch of the key colour kept in the gap of the note").toBeLessThan(150);
});

// SPEC-076: an alpha under 8 of 255 is not seen — the resampling leaves such a trace round secret_unknown (every other sprite counts every alpha)
const FAINT = n => (n === "secret_unknown" ? 8 : 1);
// SPEC-111: the snake of the Park sits in a green bush — up to 6 % of its edge is green on purpose (the picture was checked by eye); a fringe of the key colour is the whole edge
// SPEC-121: so do the field's green sports bag and its grass — up to 3 % (checked by eye on a green and a grey ground)
const GREEN_SHARE = n => ({ snake_park: 0.06, snake_cover_field: 0.03, snake_field: 0.03 })[n] ?? 0.01;
test("no green left at sprite edges @fast", async () => {
  const bad = [];
  for (const n of keyed) {
    const { data, info } = await sharp(path.join(ASSETS, n + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height, A = i => (data[i * 4 + 3] < FAINT(n) ? 0 : data[i * 4 + 3]);
    let edge = 0, green = 0, clear = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!A(i)) { clear++; continue; }
      // an edge pixel: semi-transparent, or opaque next to a transparent one
      let isEdge = A(i) < 255;
      if (!isEdge) isEdge = (x > 0 && !A(i - 1)) || (x < W - 1 && !A(i + 1)) || (y > 0 && !A(i - W)) || (y < H - 1 && !A(i + W));
      if (!isEdge) continue;
      edge++;
      const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2];
      if (g > 100 && g - Math.max(r, b) > 50) green++;           // green-dominant: a fringe of the key colour
    }
    if (!clear) bad.push(`${n}: no transparent pixels`);
    else if (green > edge * GREEN_SHARE(n)) bad.push(`${n}: ${green} of ${edge} edge pixels green`);
  }
  expect(bad).toEqual([]);
});

test("assets fit the budget @fast", async () => {
  const bg = new Set(manifest.sources.filter(s => s.size === "background").map(s => s.name));
  let total = 0;
  const over = [];
  // SPEC-047: assets/audio/ is a folder of its own with its own budgets (tests/audio): the art budget counts the art files only
  for (const f of fs.readdirSync(ASSETS, { withFileTypes: true }).filter(e => e.isFile()).map(e => e.name)) {
    const size = fs.statSync(path.join(ASSETS, f)).size;
    total += size;
    if (bg.has(f.replace(/\.webp$/, "")) && size > manifest.budget.backgroundKB * 1024) over.push(`${f}: ${size}`);
  }
  expect(over).toEqual([]);
  expect(total).toBeLessThanOrEqual(manifest.budget.totalKB * 1024);
  expect(manifest.budget).toEqual({ totalKB: 6250, backgroundKB: 250 });   // SPEC-076: 5120 → 5500 (36 stickers, 6 album icons and the album page: 0.56 MB); SPEC-077: → 5700 (twelve secret cards at quality 70: 5470 → 5644 KB); SPEC-078: → 5750 (sixteen accessories at 128 px, quality 70: 5626 → 5706 KB); SPEC-088: → 5900 (the tutorial sheet D, 152 KB: 5706 → 5858 KB); SPEC-110: → 6000 (the lose scene at quality 70 and 1000 px, 90 KB, and the two HUD houses, 12 KB: 5893 → 5995 KB) SPEC-111: → 6100 (the banana snake: six 128 px sprites, 36 KB, and the 800 px comic, 48 KB, both at quality 70: 5995 → 6079 KB); SPEC-118: → 6250 (the snake's sprites at 256 px, 36 → 87 KB, and the six covers, 68 KB: 6079 → 6198 KB)
  // never upscaled: sprites stay within their size class
  const tooBig = [];
  for (const s of manifest.sources) {
    const max = manifest.sizes[s.size];
    for (const n of [s.name, ...(s.names || []), ...Object.keys(s.boxes || {}), ...Object.keys(s.circles || {})].filter(Boolean)) {
      const m = await sharp(path.join(ASSETS, n + ".webp")).metadata();
      if (Math.max(m.width, m.height) > max) tooBig.push(`${n}: ${m.width}×${m.height} > ${max}`);
    }
  }
  expect(tooBig).toEqual([]);
});

// SPEC-118 AC 1: the snake's six hiding places (sheet 59) are their own sprites, whole, about 256 px on the long side, tail tip included; the popping-out pictures are as big
test("SPEC-118: the six snake covers and the six snakes are 256 px sprites, listed for the game and the offline cache @fast", async () => {
  const worlds = ["park", "field", "city", "school", "beach", "winter"];
  const want = [...worlds.map(w => "snake_cover_" + w), ...worlds.map(w => "snake_" + w)];
  const entry = manifest.sources.find(s => s.src === "59_snake_covers.webp");
  expect(entry.names, "sheet order: two rows of three; the field's cell is skipped (SPEC-121)").toEqual(worlds.map(w => (w === "field" ? null : "snake_cover_" + w)));
  expect(want.filter(n => !names.includes(n)), "named in scripts/assets.json").toEqual([]);
  const small = [];
  for (const n of want) {
    const m = await sharp(path.join(ASSETS, n + ".webp")).metadata();
    if (Math.max(m.width, m.height) < 240) small.push(`${n}: ${m.width}×${m.height}`);
  }
  expect(small, "the long side is about 256 px").toEqual([]);
  expect(fs.readFileSync(ART_FILE, "utf8"), "art-names.js").toContain("snake_cover_winter");
  expect(fs.readFileSync(SW, "utf8"), "sw.js").toContain("assets/snake_cover_park.webp");
});

// SPEC-121 AC 1, 2: the field's snake hides in Andrei's sports bag: two whole pictures of one bag, keyed from white paper (the loops of the handles too), the same width, so the bag stays put when she pops out
const read = async n => { const { data, info } = await sharp(path.join(ASSETS, n + ".webp")).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return { data, W: info.width, H: info.height }; };
// transparent pixels connected to `start`: marks them in `seen`, returns how many
function flood(start, ok, seen, W, H) {
  const stack = [start]; let n = 0; seen[start] = 1;
  while (stack.length) {
    const i = stack.pop(), x = i % W; n++;
    for (const k of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) if (k >= 0 && k < W * H && ok(k) && !seen[k]) { seen[k] = 1; stack.push(k); }
  }
  return n;
}
// holes of at least 100 px that the outside does not reach (the paper inside the handles); the outside is every transparent pixel of the border
function holesOf({ data, W, H }) {
  const ok = i => data[i * 4 + 3] < 64, seen = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) if ((i < W || i >= W * (H - 1) || i % W === 0 || i % W === W - 1) && ok(i) && !seen[i]) flood(i, ok, seen, W, H);
  let holes = 0;
  for (let i = 0; i < W * H; i++) if (ok(i) && !seen[i] && flood(i, ok, seen, W, H) >= 100) holes++;
  return holes;
}
// [first, last] column that is not transparent
function span({ data, W, H }) {
  const cols = [];
  for (let i = 0; i < W * H; i++) if (data[i * 4 + 3] >= 64) cols.push(i % W);
  return [Math.min(...cols), Math.max(...cols)];
}
test("SPEC-121: the field's bag and the snake in it are keyed whole, the handle loops are clear, and they span the same width @fast", async () => {
  const entryOf = src => manifest.sources.find(s => s.src === src);
  expect(Object.keys(entryOf("60_snake_field_bag.webp").boxes), "hidden").toEqual(["snake_cover_field"]);
  expect(Object.keys(entryOf("61_snake_field_out.webp").boxes), "out").toEqual(["snake_field"]);
  expect(entryOf("57_snake.webp").names, "not from the old sheet").not.toContain("snake_field");
  const [hidden, out] = [await read("snake_cover_field"), await read("snake_field")];
  expect([holesOf(hidden), holesOf(out)], "the paper inside the three handle loops is transparent").toEqual([3, 3]);
  expect([hidden.W, ...span(hidden)], "both sprites span the same width: the bag does not jump").toEqual([out.W, ...span(out)]);
});

test("the pipeline is deterministic (two runs → identical files)", async () => {
  // a sample covering every mode in use: whole (logo), sheet with merge + erase + circle crop, rekey, paper (+ erase)
  // (SPEC-029: 30_items replaces the paper boxes of v1/staff; 31_tutorial_a — erase on a paper picture; SPEC-033: 36_howto_card — crop)
  const only = ["19_logo.webp", "25_phone_controls.webp", "20_levelmap_parts.webp", "30_items.webp", "31_tutorial_a.webp", "36_howto_card.webp", "14_interface.webp"];
  const dirs = [0, 1].map(i => fs.mkdtempSync(path.join(os.tmpdir(), `bb-assets-${i}-`)));
  try {
    const rows = [];
    for (const d of dirs) rows.push(await run({ outDir: d, only, manifest, log: () => {} }));
    expect(rows[0].length).toBeGreaterThan(20);
    expect(rows[1].map(r => r.name)).toEqual(rows[0].map(r => r.name));
    const differ = rows[0].filter(r => !fs.readFileSync(path.join(dirs[0], r.file)).equals(fs.readFileSync(path.join(dirs[1], r.file))));
    expect(differ.map(r => r.file)).toEqual([]);
  } finally {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  }
});

// SPEC-020 step 2: the game's sprite list (src/client/art-names.js ART_NAMES; SPEC-011 AC 8c) and the offline cache list (sw.js PRECACHE_ASSETS + the hash
// of the sprites' bytes) are written by npm run assets; stale lists mean somebody forgot to run it.
test("art-names.js and sw.js list every sprite (npm run assets keeps them in step) @fast", async () => {
  const want = listBlocks(manifest);
  expect(between(fs.readFileSync(ART_FILE, "utf8"), MARK.index), "src/client/art-names.js ART_NAMES: run npm run assets").toBe(want.index);
  expect(between(fs.readFileSync(SW, "utf8"), MARK.sw), "sw.js PRECACHE_ASSETS / ASSETS_HASH: run npm run assets").toBe(want.sw);
  // and sw.js really precaches them, cache-first like the icons
  const sw = fs.readFileSync(SW, "utf8");
  // one by one, errors ignored (the core precache stays atomic); SPEC-011 AC 9: in their own cache, named by ASSETS_HASH
  expect(sw).toMatch(/PRECACHE_ASSETS\.map\(async u => \{[^}]*art\.add\([^)]*\)\)\.catch\(\(\) => \{\}\)/);
  expect(sw).toContain('const CACHE_ASSETS = CACHE_PREFIX + "b" + SW_BUILD + "-assets-" + ASSETS_HASH');
  expect(sw).toContain('url.pathname.includes("/assets/")');
});
