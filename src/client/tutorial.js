// The tutorial step machine (SPEC-029): openTutorial, tutorialNext (after a page, a practiceWin event), the answers of the two questions (SPEC-128), tutorialEnd —
// the actions, which open the screens and build the lesson (level.js, scenes.js, menus.js). The state, the steps, the pages and the hint
// texts are in tutorial-data.js, below menus.js, which reads them. Client module.

import { WORLDS } from "../core/config.js";
import { progress } from "../core/economy.js";
import { TUTORIAL_STOPS } from "../story.js";
import { openMap } from "./menus.js";
import { openScene } from "./scenes.js";
import { playWorld, startGame } from "./level.js";
import { setMode } from "./nav.js";
import { saveProgress } from "./progress.js";
import { ringReset, ui } from "./state.js";
import { clearTutorial, PRACTICE_STEPS, setLessonDue, setTutorial, tutorial, TUTORIAL_STEPS, tutorialStep, LESSON_STEP } from "./tutorial-data.js";
import { G } from "../core/active.js";

// SPEC-126 / 128: первый запуск, после комикса: выбор, как учиться (из main.js)
// SPEC-049: this pass is tracked — each step it reaches is kept in seen.tutorialPending, so a tutorial left before its end is offered once more (askTutorialResume)
export const openFirstTutorial = () => openTutorial("map", null, TUTORIAL_STEPS, true);
// from — the step to start at (only tests and live-smoke pass one, through __bb); steps — шаги этого прохода (весь TUTORIAL_STEPS при первом запуске; PRACTICE_STEPS — «Тренировка» на «Как играть», SPEC-032); track — SPEC-049: только первый запуск
export function openTutorial(back = "map", from = null, steps = TUTORIAL_STEPS, track = false) {
  if (!tutorial) setTutorial({ i: 0, back: back === "story" ? "story" : "map", keep: { world: G.world, level: G.level, players: G.players }, steps, track });
  goToStep(from ?? tutorial.steps[0]);
}
// the one way to a step of the pass (none such: its first); the question or the pages shown are left
function goToStep(step) {
  if (!tutorial) return;
  ui.storyScene = null;
  tutorial.i = Math.max(0, tutorial.steps.indexOf(step)); tutorialShow();
}
// SPEC-032: «Тренировка» — урок, потом снова «Как играть»; «Пропустить» — как раньше
export const openPractice = () => openTutorial("story", null, PRACTICE_STEPS);
// SPEC-032: «Картинки» — страницы листов A1…D4 (без урока): «Дальше» / «Назад» / точки; последняя «Дальше», «Назад» на
// первой странице и Escape — снова «Как играть»
const backToRules = () => { setMode("story"); ui.storyPage = "rules"; };
export const openPictures = () => openScene("tutorial_pics", backToRules, { mark: false, skip: backToRules, back: true });
// SPEC-049: the first-launch tutorial is not at its end — kept in the save as the lesson's stop (SPEC-128: whichever way it goes); absent from the last page on: nothing is left to finish
function notePending(step) {
  if (step === "ready") { clearPending(); return; }
  if (progress.seen.tutorialPending !== LESSON_STEP) { progress.seen.tutorialPending = LESSON_STEP; saveProgress(); }
}
function tutorialShow() {
  const s = tutorialStep();
  if (tutorial && tutorial.track) notePending(s);
  if (s === LESSON_STEP) restartTutorialGame();
  else { setLessonDue(false); resetAskRing(); openScene("tutorial_" + s, tutorialNext, sceneOptions(s)); }
}
// SPEC-128: a question opens with the ring on its first button for a player at the keys or a pad, with none for a finger
function resetAskRing() {
  ringReset(ui.ask);
  if (ui.device === "keys" || ui.device === "pad") Object.assign(ui.ask, { focus: 0, ring: true });
}
// «Пропустить» / Escape / B of each page: of the pictures (a flip-book with «Назад») — the choice again; of the offer — «Потом»; else the end
function sceneOptions(step) {
  if (step === "pics") return { mark: false, back: true, skip: () => goToStep("choose") };
  return { mark: false, skip: step === "offer" ? skipLesson : tutorialSkip };
}
export const learnByPlaying = () => goToStep(LESSON_STEP);   // «Играя», and «Да!» of the offer
export const skipLesson = () => goToStep("ready");           // «Потом»
// следующий шаг (страницы досмотрены, урок выигран); после последнего — конец
export function tutorialNext() {
  if (!tutorial) return;
  if (tutorial.i >= tutorial.steps.length - 1) tutorialEnd();
  else { tutorial.i++; tutorialShow(); }
}
// урок (и пауза → «Ещё раз»): своя карта (resetWorld → applyTutorialMap; ключи мира и уровня — Парк 1), один игрок, без надписи уровня и без награды
export function restartTutorialGame() {
  setLessonDue(true); G.world = WORLDS[0]; G.level = 1;
  startGame(1);
  G.rewardDue = false; ui.banner = null;
}
// SPEC-049: the step a left first-launch tutorial stopped at (or null), forgetting it, and going on from it (the card is resume.js)
export function pendingStop() { const at = progress.seen.tutorialPending; return typeof at === "string" && TUTORIAL_STOPS.includes(at) ? at : null; }
export function clearPending() { if (progress.seen.tutorialPending !== undefined) { delete progress.seen.tutorialPending; saveProgress(); } }
// Yes (resume.js, which cleared the flag when it showed the card): the learning from the choice, whatever step it stopped at (untracked: it is not offered a third time)
export function resumeTutorial() {
  if (!tutorial) openTutorial("map");
}
export function tutorialSkip() { tutorialEnd(); }                            // «Пропустить» на странице, в паузе, в углу урока
// конец (досмотрели или пропустили): seen.tutorial, мир меню как был; первый запуск — карта уровней (Парк, уровень 1 ждёт), пересмотр — «Как играть»
function tutorialEnd() {
  const t = tutorial;
  if (!t) return;
  clearTutorial(); ui.storyScene = null; G.rewardDue = false; G.pendingWin = 0;
  if (!progress.seen.tutorial) { progress.seen.tutorial = true; saveProgress(); }
  playWorld(t.keep.players);
  if (t.back === "story") backToRules();
  else openMap();
}
