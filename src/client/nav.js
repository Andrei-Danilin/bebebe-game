// The screen change: `setMode` is the one writer of the screen (state.js holds `mode`, `setModeValue` is called only here) and it resets the menus'
// state that belongs to the screen left; `openSettings`. Everything that moves between screens imports it. Client module.

import { G } from "../core/active.js";
import { closeNameInput, nameInput, sticks } from "./devices.js";
import { previewDataOf } from "./preview-data.js";
import { cancelPending } from "./sound.js";
import { inWardrobe, mode, ringReset, screenChanged, setModeValue, ui } from "./state.js";

// the screen is the client's (the core has only the game's phase, G.phase). A screen change resets the menus' state of the screen left (drawing changes no state):
// the shop tab and wardrobe page outside the shop, the map's hint outside the map, the world page's background outside the map and its card, the name input outside the wardrobe
export function setMode(v) {
  if (mode === "win" && v !== "win") cancelPending("win");   // the stars and coins of the win screen stop with it
  if (v !== "play") for (const inp of Object.values(G.inputs || {})) { inp.kiss = false; inp.kit = false; inp.act = false; }   // a press never fires after the game left play
  if (v !== "play") sticks.clear();                         // a finger of the level (a lost pointerup too) never steers the next one
  if (v !== mode) ui.modeAt = performance.now();
  setModeValue(v);
  screenChanged();
  if (mode !== "shop") { ui.shopTab = "items"; ui.wardrobePage = "looks"; }
  if (mode !== "map") ui.toast = null;   // the map's hint lives only while the map is on screen
  if (mode === "levelCard") previewDataOf(G.world, ui.cardLevel);   // the card's map is made here (logic), drawing only paints it
  if (mode !== "map" && mode !== "levelCard") ui.mapBgCache = null;   // the world page's background is not kept outside the map
  if (nameInput && !inWardrobe()) closeNameInput(false);
  return mode;
}
// the Settings screen; `pick`: the row the ring starts on ("picture", from the quality note) — null: no ring until a key is pressed
export function openSettings(pick = null) { ringReset(ui.settings); ui.settings.pick = pick; setMode("settings"); }
