// What crosses every screen: the one "back" (Escape, the back buttons, `__bb.goBack`, the system Back), the reset of every menu, and the corner switches (language, sounds, music).
// The moves themselves are in nav.js (screen change), level.js, payout.js, scenes.js and menus.js (SPEC-106: what is left of the old flow.js). Client module.

import { LANGS, lang } from "../i18n.js";
import { closeNameInput } from "./devices.js";
import { pauseGame, resumeGame } from "./level.js";
import { backToWardrobe, closeCard, closeShop, closeTip, resetShopAndMap, toMap } from "./menus.js";
import { setMode } from "./nav.js";
import { setLang } from "./progress.js";
import { answerLang, setSoundSetting } from "./save.js";
import { resetStory, sceneSkip, storyBackKey } from "./scenes.js";
import { playSound } from "./sound.js";
import { inWardrobe, mode, ringReset, ui } from "./state.js";
import { setPracticeStep, setTutorial } from "./tutorial-data.js";

// today's Escape per screen: play → pause, pause → play, a menu → its parent, win → the map; the home screen: the Leave dialog
const BACK_TO = { map: "home", settings: "home", grownups: "settings" };   // the screens whose back is one fixed screen
export function goBack() {
  if (mode !== "play" && mode !== "home") playSound("back");   // a menu goes back, and so does leaving the pause (playing the level is not a back, the home screen opens the Leave dialog)
  if (BACK_TO[mode]) setMode(BACK_TO[mode]);
  else if (mode === "levelCard") { if (ui.tip) closeTip(); else closeCard(); }
  else if (mode === "story") storyBackKey();
  else if (mode === "scene") sceneSkip();
  else if (mode === "shop") { if (inWardrobe() && ui.wardrobePage === "friends") backToWardrobe(); else closeShop(); }
  else if (mode === "play") pauseGame();
  else if (mode === "pause") resumeGame();
  else if (mode === "win") toMap();
  else if (mode === "home") { if (ui.homeBack) ui.homeBack(); }   // "Leave the game?" (back.js)
  else if (mode === "online") { if (ui.onlineBack) ui.onlineBack(); }   // the online screens go back one step (ui/online.js)
  else if (mode === "lang") { answerLang(); setMode("home"); }   // Escape on the language screen keeps English (the default) — answered
}
// every menu's state as at launch (tests: resetGame); and no practice
export function resetMenus() {
  document.getElementById("leave")?.remove();   // the Leave dialog (back.js) is not left over a reset menu
  closeNameInput(false); resetShopAndMap(); resetStory(); setTutorial(null); setPracticeStep(0);
  ringReset(ui.settings); ui.settings.pick = null; ringReset(ui.grown);
}
export const nextLang = () => setLang(LANGS[(LANGS.indexOf(lang) + 1) % LANGS.length]);
export const toggleSound = () => setSoundSetting("sfx", !ui.sfx);     // the Sounds switch (key M)
export const toggleMusic = () => setSoundSetting("music", !ui.music);   // the Music switch (key N)
