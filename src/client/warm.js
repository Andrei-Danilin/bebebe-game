// SPEC-040 (RR-48): the warm-up behind the level card. Opening the card (chooseStop sets ui.warm) is the one moment the game knows which level comes next and has a second or more
// before it starts, so the work that made the first frames hitch is done then, one stage a frame: game (the showcase game of the level, a copy of the rng stream so Play still plays
// the game it would have played) → map (buildMap3D, batches) → shaders (compileFadeVariants, async) → chars (rebuildChars3D) → upload (everything drawn once so buffers and textures are on the
// GPU, a one-pixel scissor, only in a frame that draws the world anyway) → done (the world shown again, one cheap world frame).
// Leaving the card by any way ends it (warmBuild clears ui.warm in a frame whose mode is not a card mode; a warm-up cut short after the game stage builds the 3D of the game it made, so the
// world is never shown from two levels). Play before the end cancels it: the normal start builds what is missing and finds the map (same mapKey) and the models (same looks) already there.
// Client module.

import { G } from "../core/active.js";
import { noGameRng } from "../core/util.js";
import { resetWorld } from "./level.js";
import { LOOK } from "./look.js";
import { CSS_H, CSS_W, simMode } from "./screen.js";
import { mode, ui } from "./state.js";
import { charGroup, deferRebuild, noteRebuilt, rebuild3D, rebuildChars3D, rebuildMap3D, showWorld } from "./three/characters.js";
import { compileFadeVariants, setCompileLater } from "./three/map3d.js";
import { mapGroup } from "./three/mapstate.js";
import { camera, renderer, scene } from "./three/setup.js";
import { render3D, warmBanana } from "./three/sync.js";
import { applyPendingTier } from "./three/tier.js";
import { within } from "./within.js";

const SLICE = 8;                                  // top-level parts drawn per frame in the upload stage
const CARD_MODES = ["levelCard", "story", "scene"];   // the card, its story page, the comic before a level
const W = { key: "", phase: "", queue: /** @type {any[]} */ ([]), at: 0 };

/** @returns {{ key: string, phase: string, done: boolean }} */
export const warmInfo = () => ({ key: ui.warm ? W.key : "", phase: ui.warm ? W.phase : "", done: !!ui.warm && W.phase === "done" });   // (no card, no warm-up: Play or closing the card ends it at once)

// rebuild: the warm-up ends (not just moves on to another card): after the game stage the game is the card's level and the 3D is still the old
// one's (or half new): build what is missing for this game, which also shows the world again
function stop(rebuild = true) {
  const cut = ["map", "shaders", "compiling", "chars", "upload"].includes(W.phase);
  W.phase = ""; W.key = ""; W.queue = []; W.at = 0;
  if (!cut) return;
  if (rebuild) rebuild3D(); else showWorld(true);
}
// draws some of the world's parts once, into one pixel
function drawSlice(items) {
  const all = [...mapGroup.children, ...charGroup.children], keep = new Set(items), was = all.map(o => o.visible);
  all.forEach(o => { o.visible = keep.has(o); });
  showWorld(true);
  renderer.setScissorTest(true); renderer.setScissor(0, 0, 1, 1); renderer.setViewport(0, 0, CSS_W, CSS_H);
  try { renderer.render(scene, camera); } finally {
    renderer.setScissorTest(false);
    all.forEach((o, i) => { o.visible = was[i]; });
    showWorld(false);
  }
}
// once a frame, outside the frame's guard against gameplay randomness (main.js): the stages that build a game and the 3D
export function warmBuild() {
  if (ui.warm && !CARD_MODES.includes(mode)) ui.warm = null;   // the card was left some way that does not clear it: nothing stays armed for a later story page
  const want = ui.warm;
  if (!want || G.world !== want.world) { if (W.phase) stop(); return; }
  try { warmStage(want); } catch (e) { ui.warm = null; stop(); throw e; }   // a stage that throws ends the warm-up (the frame's guard reports it once)
}
function warmStage(want) {
  const key = want.world + ":" + want.level;
  if (W.key !== key) { stop(false); W.key = key; W.phase = "game"; }
  switch (W.phase) {
    case "game":
      applyPendingTier(false);                       // a tier the game picked by itself: its MSAA and decor are made now, behind the card
      G.level = want.level;
      showWorld(false);                              // the old map must not show under the new game's models
      deferRebuild(true);
      try { resetWorld(G.players); } finally { deferRebuild(false); }
      W.phase = "map";
      break;
    case "map":
      setCompileLater(true);
      try { rebuildMap3D(); } finally { setCompileLater(false); }
      showWorld(false);
      W.phase = "shaders";
      break;
    case "shaders": {
      W.phase = "compiling";
      const k = W.key;
      compileFadeVariants().catch(() => { /* the first frame compiles them */ }).finally(() => { if (W.key === k && W.phase === "compiling") W.phase = "chars"; });
      break;
    }
    case "chars":
      rebuildChars3D(); showWorld(false);
      W.queue = [...mapGroup.children, ...charGroup.children]; W.at = 0;
      W.phase = "upload";
      break;
    default:
  }
}
// once a frame, before the world is drawn (worldFrame: this frame draws the world): one slice of the upload stage
export function warmUpload(worldFrame) {
  if (W.phase !== "upload" || !worldFrame) return;
  drawSlice(W.queue.slice(W.at, W.at + SLICE));
  W.at += SLICE;
  if (W.at >= W.queue.length) { showWorld(true); noteRebuilt(); W.phase = "done"; }
}

// SPEC-099: the start (main.js, once, before the game says it is ready and the splash goes): the shaders of the first scene are compiled by the driver — compileAsync polls it, the page stays alive — and the first
// picture is drawn once (the world, then the 2D screen: `draw2D`, its text pictures are made once), so the programs are linked, the buffers uploaded and the texts made behind the splash; the first frame of the home
// screen is then an ordinary one (a phone's was a 1–5 s hitch). A driver that never answers is left after WARM_START_MS; an error here is left to the first frame, which meets it again and reports it.
export async function warmStart(draw2D) {
  if (simMode || !renderer) return;
  try {
    await within(Promise.all([renderer.compileAsync(scene, camera), warmBanana()]), LOOK.WARM_START_MS / 1000);
    noGameRng("render", () => { render3D(ui.T, false); draw2D(); });
  } catch (e) { /* the first frame does it */ }
}
