// SPEC-011: the entry point and the one place that starts the game: the rng flags of the tests, the init functions in the
// start order of the one-file game, setHooks (before the saves), await loadSave() (SPEC-025), the first resetWorld, the frame loop frame,
// registerServiceWorker, installDebug. Client module (moved out of index.html in Phase C).
// SPEC-025 AC 7 / 7b: the start is one guarded boot() (no WebGL2 → the loading screen says noWebGL; any other start error →
// startFailed with Try again, index.html); the frame loop schedules the next frame first and runs inside a guard.

import { G } from "../core/active.js";
import { WORLDS } from "../core/config.js";
import { progress, worldProgress } from "../core/economy.js";
import { newGame, useGame } from "../core/game.js";
import { setHooks } from "../core/hooks.js";
import { noGameRng, setStrictRng } from "../core/util.js";
import { earlyQuality, initQuality, qualityFrame } from "./adaptive.js";
import { artGate, artKeep, artSweep, initArt, mapBgArt } from "./art.js";
import { cadence, newCadence, newUiCadence, uiCadence, uiDrew } from "./cadence.js";
import { installDebug } from "./debug.js";
import { adoptErrorLog, failStart, initErrors, logError, reportError } from "./errors.js";
import { mapTick } from "./menus.js";
import { openScene } from "./scenes.js";
import { redress, resetWorld, seedRandom, syncStock } from "./level.js";
import { drainEvents, runFrame, viewTick } from "./fx.js";
import { audioTick, initAppAudio } from "./sound.js";
import { entitlement, initEntitlement, isOpenNow } from "./entitlement.js";
import { initInput, pollPads } from "./input.js";
import { appUpdateTick, initAppUpdate, startAppChecks } from "./app-update.js";
import { initBack } from "./back.js";
import { initLifecycle, pauseForWall } from "./lifecycle.js";
import { endTryOn } from "./outfits.js";
import { LOOK } from "./look.js";
import { initPerf, noteCost, noteFrame } from "./perf.js";
import { setPorts } from "./ports.js";
import { progressReplaced } from "./reset.js";
import { acceptedIssued, adoptStale, langPending, loadSave, queueSave, readErrorLog, savesSettled, setAcceptedIssued, useNativeStorage } from "./save.js";
import { cardOpen } from "./ui/card.js";
import { openFullCard } from "./ui/grownups.js";
import { openLangScreen } from "./ui/lang.js";
import { fit, fitCount, initScreen, isTouch, rotateWall, runQueuedFit, simMode } from "./screen.js";
import { inMenus, inWardrobe, mode, ui } from "./state.js";
import { initCamera, updateCamera } from "./three/camera.js";
import { initCharacters, rebuild3D, rebuilt } from "./three/characters.js";
import { initMaterials } from "./three/materials.js";
import { initPreviews, invalidateSnapshot, previewsOverSnapshot, previewsShown, snapshotValid } from "./three/previews.js";
import { hasWebGL2, initScene, initThree } from "./three/setup.js";
import { initSync, render3D } from "./three/sync.js";
import { askTutorialResume, resumeDue as resumeSaved } from "./resume.js";
import { askMove, initMove, moveDue } from "./move.js";
import { openFirstTutorial } from "./tutorial.js";
import { firstTutorial } from "./tutorial-data.js";
import { initUpdates } from "./update.js";
import { warmBuild, warmStart, warmUpload } from "./warm.js";
import { showDueNote } from "./ui/grownups.js";
import { initOnlinePlay } from "./online/play.js";
import { hasOnlineLink, initOnline, openOnlineLink, takeOnlineLink } from "./ui/online.js";
import { onlineFrame, onlineTick } from "./online/play.js";
import { updateMinimapFade } from "./ui/minimap.js";
import { drawUI } from "./ui/screens.js";
import { clearHold, screenGate } from "./screen-art.js";
import { initTextMemo } from "./ui/measure.js";
import { hideSplash, isNative } from "./native.js";

let langDue = false, tutorialDue = false, resumeDue = false, last = 0;
async function boot() {
  setPorts({ redress, queueSave, progressReplaced, logError, openFullCard, entitlement });             // SPEC-039: the calls the wardrobe and the save make up the stack (ports.js) — before anything can call them
  // SPEC-025 AC 7: errors are logged (and, once ready, shown) from here on
  initErrors();
  // SPEC-045: ?full=0|1 (debug)
  initEntitlement();
  if (!hasWebGL2() || window.__bbBoot?.failed === "noWebGL") { failStart("noWebGL"); return; }   // SPEC-025 AC 7b: three.js r187 needs WebGL2; SPEC-054 AC 8: the start script of index.html has already refused a WebView below Chrome 94 (D-10): no game under its card
  // SPEC-008 / SPEC-011 AC 8d: тесты включают строгую игровую случайность и задают зерно запуска (init-скрипт до игры)
  setStrictRng(window.__bbStrictRng === true);
  useGame(newGame());                         // SPEC-012: the local game (resetWorld builds it; the saves pick its world and level first)
  if (Number.isFinite(window.__bbSeed)) seedRandom(window.__bbSeed);
  initArt();
  initTextMemo();
  initScreen();
  // SPEC-011 AC 3b: сторона клиента в порту hooks (Phase C: src/client/main.js) — до загрузки сохранений и до первой игры
  setHooks({ rebuild: rebuild3D });
  // SPEC-025 AC 3b: the save module loads (and migrates, recovers) the save before the first level is built (storage is async)
  await useNativeStorage();                   // SPEC-054 AC 5: in the app the save lives in the native backend (a dead plugin: the game plays from memory, never from localStorage)
  await loadSave();
  initAppUpdate({ settled: savesSettled, issued: { get: acceptedIssued, set: setAcceptedIssued } });   // SPEC-097: the app (only) makes its updater; a game update is never started by itself, the home note's button does it
  // SPEC-014 AC 13: a #move= saved game of the old address — taken now by a device with no progress (before the first level and the first-run screens), else asked on the home screen
  initMove();
  if (!isOpenNow(G.world)) { G.world = WORLDS[0]; G.level = worldProgress().unlocked; }   // SPEC-045: a saved last world the purchase closes (a free device): the menu opens on the Park
  try { adoptErrorLog(readErrorLog()); } catch (e) { /* the log never stops the start */ }   // SPEC-039: the stored log joins this run's (was inside loadSave)
  initInput();
  // SPEC-013: ?lag, ?room=CODE, the Back of the online screens
  initOnline();
  initOnlinePlay();
  earlyQuality();                             // SPEC-040 AC 7: the tier the renderer is made with (a pinned or saved one; MSAA is part of it)
  // SPEC-095: a touch device gets no shadow map (initThree decides it, once)
  initThree(isTouch);
  fit();
  initScene();
  initCamera();
  initMaterials();
  initSync();
  initCharacters();
  initPreviews();
  // SPEC-025 AC 14 / 14c: hide, blur, WebGL context loss
  initLifecycle();
  // SPEC-033 AC 13: the system Back / Escape on home ask "Leave the game?" (a guard history entry)
  initBack();
  // SPEC-025 AC 15b: ?perf=1 — the perf overlay (__bb.perf)
  initPerf();
  fit();
  resetWorld(1);
  // SPEC-040 AC 7: the start probe picks the quality tier (unless one is pinned or chosen)
  initQuality();
  artGate();                                  // SPEC-020: экран загрузки ждёт картинки (недолго); игра уже готова
  // SPEC-022: самый первый запуск (и старое сохранение без seen: история новая для всех) — комикс «Как всё началось» (под экраном
  // загрузки, пока он есть). Тесты его пропускают: их init-скрипт ставит window.__bbNoIntro (кроме теста первого запуска)
  ui.introDue = !progress.seen.intro && window.__bbNoIntro !== true;   // открывается в frame(), когда экрана загрузки уже нет
  // SPEC-032 AC 13: самый первый запуск (ничего не сохранено) — сначала экран языка, пока на него не ответили (langAsked: false в
  // сохранении — закрыли приложение на нём, спросит снова); тесты пропускают его вместе с комиксом
  langDue = langPending() && window.__bbNoIntro !== true;
  // SPEC-029: после комикса — обучение (только настоящий первый запуск: firstTutorial); тесты пропускают его: window.__bbNoTutorial
  tutorialDue = firstTutorial(progress) && window.__bbNoTutorial !== true;
  // SPEC-049: a first-launch tutorial that was left before its end is offered once more: a small card on the home screen, after the language screen
  resumeDue = !tutorialDue && resumeSaved() && window.__bbNoTutorial !== true;
  await warmStart(() => drawUI(ui.T));        // SPEC-099: the shaders and the first picture (3D and 2D), behind the splash
  window.__bbReady = true;
  hideSplash();                               // SPEC-054 AC 9
  last = performance.now();
  requestAnimationFrame(frame);
  registerServiceWorker();
  // SPEC-061: the app (only) asks for newer game files, now and on every return — after the first frame, not over the level build
  startAppChecks();
  // SPEC-097: in the app (only) the audio engine starts now, so the theme sounds with the home screen; the Music switch still rules
  initAppAudio();
  installDebug();
}
boot().catch(e => failStart(e && e.noWebGL ? "noWebGL" : "startFailed", e));   // SPEC-025 AC 7b

// =====================================================================
//  ГЛАВНЫЙ ЦИКЛ
// =====================================================================
// SPEC-025 AC 7: the next frame is asked for first, so an error in this one never stops the loop; the error → reportError
function frame(now) {
  requestAnimationFrame(frame);
  try { tick(now); } catch (e) { clearHold(); reportError(e); }
}
const ui2D = newUiCadence();
const view3D = { cadence: newCadence(), settling: false, fit: -1, built: -1 };   // what the last frame knew about the 3D (cadence.js)
function tick(now) {
  // первая метка rAF бывает раньше performance.now() при запуске: dt < 0 раскачивал тряску камеры (shake − dt) — не меньше 0
  const real = (now - last) / 1000, realS = Math.max(0, real), dt = Math.min(LOOK.VIEW_DT_MAX, realS);   // dt — the frame time of the view; the game takes real through the accumulator (SPEC-034)
  last = now;
  noteFrame(realS, dt);          // SPEC-025 AC 15b: __bb.perf()
  runQueuedFit();                            // SPEC-038 AC 2: a resize / rotation since the last frame — the canvases are rebuilt before this frame draws
  if (simMode) return;                       // sim: ни логики, ни рисования — игру шагает simRun
  qualityFrame(realS, mode, now);             // SPEC-040 AC 7: in play, a p95 over the D-17 threshold for 5 s drops a quality tier
  artKeep(mapBgArt(G.world)); artSweep(now);   // SPEC-040 AC 1: фон карты текущего мира в памяти; остальные не постоянные картинки уходят, когда их не рисуют
  if (langDue && mode === "home" && !document.getElementById("loading")) { langDue = false; openLangScreen(); }   // SPEC-032: язык — до комикса
  if (ui.introDue && mode === "home" && !document.getElementById("loading")) { ui.introDue = false; openScene("intro", tutorialDue ? openFirstTutorial : null); }   // SPEC-022: первый запуск (SPEC-029: потом обучение; SPEC-033: сначала карточка «Как играть»)
  // SPEC-049: the tutorial that was left before its end — asked once, on the home screen after the language screen and the comic (a friend's link goes first: with a ?room= link the card is dropped for this launch and asked at the next one)
  if (resumeDue && mode === "home" && !document.getElementById("loading") && !ui.introDue && !langDue && !hasOnlineLink() && !cardOpen()) { resumeDue = false; askTutorialResume(); }
  // SPEC-014 AC 13: a moved save and a device that has progress of its own — the grown-ups' gate and the choice, once, on the home screen after the first-run screens (the card is the same kind as the tutorial's)
  if (moveDue() && mode === "home" && !document.getElementById("loading") && !ui.introDue && !langDue && !hasOnlineLink() && !cardOpen()) askMove();
  if (hasOnlineLink() && mode === "home" && !document.getElementById("loading") && !ui.introDue && !langDue) { const code = takeOnlineLink(); resumeDue = false; if (code) openOnlineLink(code); }   // SPEC-013: the link ?room=CODE opens the join (after the first-run screens)
  appUpdateTick();                          // SPEC-061: notifyAppReady, Play's update at the home screen or the map (a game bundle waits for the home note's button, SPEC-097)
  adoptStale();                             // SPEC-071: a newer save of another window, kept back while a level ran, is taken in the first menu frame
  if (inMenus() && !document.getElementById("loading")) showDueNote(now);   // SPEC-025 AC 4 / 4b: a save note, once, in the menus
  ui.T += dt;
  pollPads();
  onlineTick(dt);                           // SPEC-013: the Room says play → the view game of its level; the level over → back (online/play.js)
  syncStock();                              // SPEC-012: the local stock follows the saves (shop, tests)
  if (!inWardrobe() && endTryOn()) redress();   // SPEC-009/017: ушли из вкладки «Гардероб» (друзья — её часть) — примерка кончилась
  pauseForWall();                           // SPEC-038 AC 2: the phone turned upright — the sticks go, a level pauses (turned back: the pause menu, no auto-resume)
  mapTick(dt);
  if (mode === "play") { if (ui.onlinePlay) onlineFrame(realS); else runFrame(realS); }           // SPEC-012 / SPEC-034: devices once → the accumulator's whole 1/60 s steps → their effects (the game); the view ages by the frame time
  else { drainEvents(); viewTick(dt); if (inMenus()) ui.menuSpin += dt * 0.8; }   // SPEC-047: no level, no loops   // SPEC-012 AC 1d: the Big One turns in the menus — a view angle, not game state
  audioTick();                               // SPEC-047: the music follows the screen, the loops follow the level (sound.js: the one owner; a failure is logged once, never stops the frame)
  warmBuild();                               // SPEC-040 AC 4: the game and the 3D of the open card's level, a stage a frame (warm.js; it uses the game's rng, so outside the guard)
  noGameRng("render", () => {              // рисование не тянет игровую случайность (SPEC-008: тесты — ошибка, игра — vrand)
    updateCamera(dt);                       // телефон: камера за героем (3D-слой, не логика)
    updateMinimapFade(dt);                  // телефон: мини-карта бледнеет, когда под ней герой или Большой (SPEC-010)
    // SPEC-040 AC 3: the world is drawn only when the screen shows it (cadence.js); drawUI, the logic and the camera run on every frame
    if (fitCount !== view3D.fit || rebuilt.n !== view3D.built) { invalidateSnapshot(); view3D.fit = fitCount; view3D.built = rebuilt.n; }   // the canvas is empty / stale
    const menuFps = isTouch ? LOOK.MENU_FPS_TOUCH : LOOK.MENU_FPS;       // SPEC-099: a touch device redraws the menus less often
    const rotated = rotateWall(), previews = previewsShown(), draw = cadence(view3D.cadence, { mode, rotated, page: !!document.getElementById("grownups"), previews,
      snap: snapshotValid(), menuFps, seq: ui.screenSeq, fit: fitCount, builds: rebuilt.n, settling: view3D.settling }, now);
    warmUpload(draw === "world");            // SPEC-040 AC 4: the world of the open card's level, uploaded a few parts a frame (warm.js)
    if (draw === "world") { const t0 = performance.now(); view3D.settling = render3D(ui.T, previews); noteCost("render3d", performance.now() - t0); }
    else if (draw === "previews") previewsOverSnapshot(ui.T);
    // SPEC-048: the screen's pictures are asked for (and the next screen's); a change to a screen whose pictures are not in yet keeps the old canvas for ≤ ART_WAIT s
    const due = uiCadence(ui2D, { touch: isTouch, mode, rotated, dirty: ui.redraw, fps: menuFps, seq: ui.screenSeq, fit: fitCount }, now);   // SPEC-099: the 2D layer is drawn when something changed (a touch device), in play every frame
    if (screenGate(now, fitCount) && due) { const t0 = performance.now(); drawUI(ui.T); noteCost("ui2d", performance.now() - t0); uiDrew(ui2D, now); ui.redraw = false; }
  });
}

// Офлайн-кэш (sw.js): только по http(s). С диска (file://) и на странице claude.ai — ничего не делаем и молчим.
// SPEC-054 AC 4: в приложении (Capacitor) воркера нет — офлайн даёт сама сборка; старый воркер снимается
function registerServiceWorker() {
  try {
    if (isNative()) {
      navigator.serviceWorker?.getRegistrations().then(list => list.forEach(r => r.unregister())).catch(() => { /* нечего снимать */ });
    } else if ((location.protocol === "http:" || location.protocol === "https:") && navigator.serviceWorker) {
      navigator.serviceWorker.register("sw.js").then(initUpdates).catch(() => { /* регистрацию запретили — игра работает и так */ });   // SPEC-038 AC 5: initUpdates — плашка «новая версия»
    }
  } catch (e) { /* нет доступа к serviceWorker */ }
}
