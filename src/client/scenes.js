// The story and its scenes: the chapters and the How to play page, the comic cards (before a boss or a bonus world level, the beginning, the ending) over the menus, and the practice cards.
// The `story` / `scene` screens' state and moves (SPEC-106: split out of flow.js). Client module.

import { BONUS_WORLDS, BOSSES, levelsPerWorld, MAIN_WORLDS, WORLDS } from "../core/config.js";
import { progress } from "../core/economy.js";
import { bossFor } from "../core/mood.js";
import { clamp } from "../core/util.js";
import { lang } from "../i18n.js";
import { SCENE_IDS, STORY, TUTORIAL_SCENES } from "../story.js";
import { STORY_ART } from "./art.js";
import { isOpenNow } from "./entitlement.js";
import { LOOK } from "./look.js";
import { setMode } from "./nav.js";
import { lastReward } from "./payout.js";
import { saveProgress } from "./progress.js";
import { playSound } from "./sound.js";
import { screenChanged, ui } from "./state.js";
import { tutorialPages } from "./tutorial-data.js";

// storyCh — the chapter on screen; storyBack — where "back" goes (the home screen or the level card)
export let storyCh = 0, storyBack = "home";
export function resetStory() { storyCh = 0; storyBack = "home"; ui.storyPage = "chapters"; ui.storyScene = null; }
export function openStory(id = STORY[0].id, back = "home") { storyCh = Math.max(0, STORY.findIndex(c => c.id === id)); storyBack = back; ui.storyPage = "chapters"; setMode("story"); }
const closeStory = () => { setMode(storyBack === "levelCard" ? "levelCard" : "home"); };
export const storyStep = d => { storyCh = clamp(storyCh + d, 0, STORY.length - 1); screenChanged(); };
// the story's page: "chapters" or "rules" (How to play)
export function setStoryPage(p) { ui.storyPage = p; screenChanged(); }
export const storyBackKey = () => { if (ui.storyPage === "rules") setStoryPage("chapters"); else closeStory(); };
// a chapter is visible: the beginning — always; a world — when it is open; the end — after level 20 of the School
export function chapterOpen(c) {
  if (WORLDS.includes(c.id)) return isOpenNow(c.id);
  return c.id === "ended" ? progress.worlds.school.won[levelsPerWorld()] === true : true;
}
const storyOf = id => STORY.find(c => c.id === id);
// the pages of a scene: { art, crop ([x, y, w, h] — fractions of the picture, or null — all of it), text, bubbles? } or { thanks: true } (the "Thanks" card after the ending)
export function scenePages(id) {
  if (TUTORIAL_SCENES.includes(id)) return tutorialPages(id.slice("tutorial_".length));
  if (id === "intro") return LOOK.MENU_LOOK.scene.panels.map((crop, i) => ({ art: STORY_ART.began, crop, text: storyOf("began").captions[lang][i],
    bubbles: [{ i, text: storyOf("began").bubbles[lang][i] }] }));   // Dad's words in the cloud of this panel
  if (id === "ending") return [{ art: STORY_ART.ended, crop: null, text: storyOf("ended").text[lang] }, { thanks: true }];
  const [kind, w] = id.split("_");
  return [{ art: STORY_ART[w], crop: null, text: kind === "boss" ? storyOf(w).boss[lang] : storyOf(w).text[lang] }];
}
// opts.mark — mark it shown when the kid leaves it (it opened by itself: the start, a level, the ending; watching it again from the Story — no);
// opts.play — before a level: the last page has "▶ Play"; opts.skip — its own "Skip" (the practice: straight to the end, a button on every page), "Next" after the last page is `then`
export function openScene(id, then = null, opts = {}) {
  if (!SCENE_IDS.includes(id) && !TUTORIAL_SCENES.includes(id)) return false;
  if (id.startsWith("boss_")) playSound("boss_sting");   // the card before a boss
  ui.storyScene = { id, page: 0, then, mark: opts.mark !== false && SCENE_IDS.includes(id), play: !!opts.play, skip: opts.skip || null, back: !!opts.back };
  setMode("scene");
  return true;
}
export const scenePageCount = () => (ui.storyScene ? scenePages(ui.storyScene.id).length : 0);
// the scene is watched (or skipped): mark it shown and go on to what is next
function sceneDone() {
  const sc = ui.storyScene;
  ui.storyScene = null; setMode("home");                       // with no scene — just the home screen
  if (!sc) return;
  if (sc.mark && !progress.seen[sc.id]) { progress.seen[sc.id] = true; saveProgress(); }   // shown — marked when the kid leaves it
  if (sc.then) sc.then();
}
// skip (Escape, B, "Skip") — straight to what is next (a scene with its own skip: the practice is skipped whole)
export function sceneSkip() {
  const sc = ui.storyScene;
  if (sc && sc.skip) { ui.storyScene = null; sc.skip(); } else sceneDone();
}
// next (Enter, Space, A, a tap, "Next" / "Play" / "Done"): the next page, after the last one — what is next
export function sceneNext() { if (ui.storyScene && ui.storyScene.page < scenePageCount() - 1) { ui.storyScene.page++; screenChanged(); playSound("page"); } else sceneDone(); }
export function scenePrev() { if (ui.storyScene && ui.storyScene.page > 0) { ui.storyScene.page--; screenChanged(); playSound("page"); } }
// "◀ Back" of a flip-book scene (opts.back): a page back, on the first one — out (as "Skip")
export function sceneBack() { if (ui.storyScene && ui.storyScene.page > 0) scenePrev(); else sceneSkip(); }
// the scene before a level (world, n) when it was not shown yet: a boss — before level 20 of a main world, a bonus world — before any of its levels (the first time it is its first level)
export function sceneBefore(world, n) {
  const id = bossFor(world, n) ? "boss_" + world : BONUS_WORLDS.includes(world) ? "bonus_" + world : null;
  return id && !progress.seen[id] ? id : null;
}
export function withScene(id, go) { if (id) openScene(id, go, { play: true }); else go(); }
// the ending: after the first win of level 20 of the School (the win screen, or leaving through the pause that counted the win) — "How it all ended" and "Thanks" before the map, the home screen or the Character screen
export const endingDue = () => !!lastReward && lastReward.win && lastReward.world === MAIN_WORLDS.at(-1) && lastReward.worldDone && !progress.seen.ending;
// a chapter → its scene (to watch again); after it — this chapter again
const chapterScene = c => (c.id === "began" ? "intro" : c.id === "ended" ? "ending" : Object.hasOwn(BOSSES, c.id) ? "boss_" + c.id : "bonus_" + c.id);
export function watchChapter() {
  const c = STORY[storyCh], ch = storyCh;
  if (!chapterOpen(c)) return;
  openScene(chapterScene(c), () => { setMode("story"); storyCh = ch; ui.storyPage = "chapters"; }, { mark: false });
}
