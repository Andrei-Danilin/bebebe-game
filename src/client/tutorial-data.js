// SPEC-039: the tutorial's state (which step runs, is the next game the lesson), its steps, the pages of its pictures and the
// words of the lesson's steps. Plain data and reads of the screen and the game, no flow: menus.js and flow.js keep the
// state through the setters and read the pages, tutorial.js (above them) moves between the steps. Client module.
import { CFG, WORLDS } from "../core/config.js";
import { L } from "../i18n.js";
import { ASK_SCENES } from "../story.js";
import { LOOK } from "./look.js";
import { isTouch, PHONE } from "./screen.js";
import { mode, ui } from "./state.js";
import { G } from "../core/active.js";

// SPEC-029 / SPEC-126: обучение (подробно — у openTutorial): идёт ли, и будет ли следующая локальная игра уроком
export let tutorial = null;
// The next local game is built as the lesson (the game holds its own copy) — false: a normal level
export let lessonDue = false;
// ---------- SPEC-126 / 128: обучение — выбор «как будем учиться?» → играбельный урок из 7 шагов (core/practice.js) или 16 картинок и предложение урока → «Ты готов!» → конец ----------
// Решение Андрея: после комикса при самом первом запуске, с «Пропустить»; пересмотр — «Тренировка» на странице «Как играть».
// tutorial — идёт обучение { i — шаг из steps, back — куда в конце («map» — карта уровней, «story» — «Как играть»),
// keep — мир, уровень и число игроков меню (урок играет свою карту одним игроком; в конце всё как было) } или null.
// Урок без награды: rewardDue = false (ни монеток, ни звёзд, ни уровней); победа — дальше по обучению, а не экран победы.
// the lesson's step: the id a save keeps as the stop (seen.tutorialPending, TUTORIAL_STOPS of story.js)
export const LESSON_STEP = "game1";
// SPEC-128: one list for both ways — «Играя» goes from the choice to the lesson, «Читать» through the pictures and the offer to it, «Потом» from the offer to the last page
export const TUTORIAL_STEPS = Object.freeze(["choose", "pics", "offer", LESSON_STEP, "ready"]);
// the screen is a question: the choice or the offer (ui/story.js drawAsk)
export const asking = () => mode === "scene" && !!ui.storyScene && ASK_SCENES.includes(ui.storyScene.id);
// SPEC-032: «Тренировка» на «Как играть» — только урок
export const PRACTICE_STEPS = Object.freeze([LESSON_STEP]);
export const tutorialStep = () => (tutorial ? tutorial.steps[tutorial.i] : null);
// само открывается только при настоящем первом запуске: комикс ещё не видели, обучение тоже, и ни одного выигранного уровня
// (старое сохранение, где уже играют, — нет; его предлагает «Как играть»)
export const firstTutorial = p => !p.seen.intro && !p.seen.tutorial && !WORLDS.some(w => Object.keys(p.worlds[w].won).length > 0);
// SPEC-048: ONE definition of the tutorial's pictures: the sheets of «Картинки» (a, b, c, d) and the last page's picture
export const READY_ART = "story_win";
// SPEC-088: the sheet letters, written once. A new sheet is a letter here and: its picture in scripts/assets.json (npm run assets),
// `I18N.*.tut.<letter>` in four languages and `CFG.TUTORIAL_LOOK.pages.<letter>`
const SHEETS = Object.freeze(["a", "b", "c", "d"]);
export const sheetArt = sh => "tutorial_" + sh;
const SHEET_ORDER = SHEETS.map(sheetArt);
// the picture of the sheet after the one that shows `name` (null at the end, or for a picture that is no sheet)
export const sheetAfter = name => (SHEET_ORDER.includes(name) ? SHEET_ORDER[SHEET_ORDER.indexOf(name) + 1] ?? null : null);
// страницы листа sh («a»…«d»: четыре клетки картинки tutorial_<sh>, подпись под каждой) или «ready» (одна страница)
export function tutorialPages(sh) {
  if (sh === "pics") return SHEETS.flatMap(tutorialPages);   // SPEC-032: «Картинки» — все страницы листов A1…D4 подряд
  if (ASK_SCENES.includes(sheetArt(sh))) return [{}];         // SPEC-128: a question, no picture of its own
  const T = L().tut, F = CFG.TUTORIAL_LOOK.pages;
  if (sh === "ready") return [{ art: READY_ART, crop: null, text: T.ready, fallback: F.ready }];   // дети и подобревший папа
  const texts = sh === "a" ? T.a(PHONE || isTouch ? T.tiptoeTouch : T.tiptoeKey) : T[sh];
  return LOOK.MENU_LOOK.scene.panels.map((crop, i) => ({ art: sheetArt(sh), crop, text: texts[i], fallback: F[sh][i] }));   // клетка листа (как комикс в начале)
}
// все картинки, которые может нарисовать обучение (листы, последняя страница, фигурки и значки запасных страниц)
export const tutorialArtNames = () => [...SHEETS.map(sheetArt), READY_ART, ...Object.values(CFG.TUTORIAL_LOOK.figures).map(f => f[0]),
  ...Object.values(CFG.TUTORIAL_LOOK.pages).flat(2).filter(n => !Object.hasOwn(CFG.TUTORIAL_LOOK.figures, n))];
// SPEC-126: the running step's words for the hint plate (null: no lesson)
export const tutorialHintText = () => (G.tutorialGame ? L().tut.steps[G.tut.step - 1] : null);
export const tutorialHintOn = () => mode === "play" && G.pendingWin <= 0 && !G.big.kind && !!tutorialHintText();

// setters (other modules change this module's state only through them)
export function setTutorial(v) { tutorial = v; }
export function setLessonDue(v) { lessonDue = v; }
// the tutorial is over or left for good (the map, Home, the Oops card's Home, a reset): no steps and no lesson for the next game
export function clearTutorial() {
  if (tutorial) { G.world = tutorial.keep.world; G.level = tutorial.keep.level; }   // however a tutorial is left, the menus keep their world and level
  tutorial = null; lessonDue = false;
}
