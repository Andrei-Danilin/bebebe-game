// SPEC-011: ui: the client state several modules write — flying texts and particles, shake, the banner, the shop tab and
// wardrobe page, the story page and scene, the map toast and swipe, the opened world, the per-frame drawn state the tests
// read (buttons, hudRects, …), the draw counters, the frame clock T. Client module (moved out of index.html in Phase C).

export const ui = {
  // SPEC-008: режим симуляции (?sim=1 или __bb.sim(true)): без 3D, без 2D, без звука, цикл кадров игру не двигает —
  // её шагает __bb.simRun. Счётчики — для теста: сколько раз рисовали 3D, 2D и сколько звуков просили (не в sim).
  renders: 0,
  draws: 0,
  redraw: false,             // SPEC-099: a tap, a key or a pad press since the 2D layer was last drawn — a touch device draws it in its next frame (cadence.js uiCadence); input.js sets it, main.js clears it
  // SPEC-025 AC 15b: the draw calls and triangles of the last main 3D render (its shadow pass included), for __bb.perf()
  mainPass: { calls: 0, triangles: 0 },
  sounds: 0,
  // SPEC-030: openedWorld — главный мир, который открыла победа и который карта ещё не показала (или null); worldBanner — плашка
  // «<мир> открыт!» на карте { world, t } (или null). Карта при входе (после экрана победы и заставки финала, если она есть) переходит
  // в этот мир и показывает плашку — один раз (showOpenedWorld)
  openedWorld: null,
  worldBanner: null,
  warm: /** @type {null | { world: string, level: number }} */ (null),   // SPEC-040 AC 4: the level whose card is shown — warm.js builds its 3D behind the card (null: nothing to warm)
  texts: [],
  particles: [],
  music: true, sfx: true,    // SPEC-047 AC 9: the Music and Sounds switches (the save's settings.music / settings.sfx: save.js writes them at load, setSoundSetting changes them)
  shake: 0,
  frameLock: /** @type {null | { ema: number, on: boolean, since: number, released: boolean }} */ (null),   // SPEC-049: the screen's rate lock of frameSteps (a 59.94 / 60.05 Hz panel counts as 60); buildLocal / openOnlineLevel make it with each game, unlocked (null: no snapping)
  acc: 0,                    // SPEC-034: the game-time accumulator of live play (s; < CFG.STEP between frames); a new game starts it at CFG.STEP_PHASE × CFG.STEP
  // SPEC-012 AC 5: the client's timers of the core's hints (who, how long still) and the wide-push rings { x, y, t, r }
  kitHintT: 0, kitHintPi: 0, heardHintT: 0, heardHintPi: 0, waves: [],
  dots: /** @type {string[]} */ ([]), albumInfo: /** @type {any} */ (null),   // SPEC-076: the buttons whose red dot was drawn this frame, and the album page of this frame (the probes)
  album: { page: 0, big: /** @type {null | number} */ (null), focus: /** @type {null | number} */ (null), ring: false },   // SPEC-076: the Album (ui/character/album.js): the page (an index of albumPages(): a world, then the Book of secrets), the slot shown big, the ring of the slots
  found: /** @type {null | { id: string, t: number }} */ (null),   // SPEC-076: the sticker just picked up and the seconds since (the "Found it!" plate and its flight to the corner: finds.js)
  secretNote: /** @type {null | { id: string, t: number, place?: any }} */ (null),   // SPEC-077: the "New secret!" note (a secret new on this device) and the seconds since (secrets.js; drawn by ui/secrets-draw.js)
  secrets: { jokes: /** @type {{ id: string, slot: string, t: number, drip: number }[]} */ ([]), cone: /** @type {Record<string, boolean>} */ ({}), cap: false },   // SPEC-077: the jokes of this game that last — running ones, the cone in a kid's hand, Dad's cap (secrets.js; flow.js starts it from nothing with every new game)
  tip: /** @type {null | string} */ (null), tipInfo: null,   // SPEC-042 AC 11: the "New here!" card is open for this world (ui/tip.js; it stands in the level card's place) and what it drew (the probe)
  bigTag: /** @type {null | { x: number, y: number, w: number, h: number, below: boolean, sz: number, blocks: { x: number, y: number, w: number, h: number }[] }} */ (null),   // SPEC-048 AC 8: where Dad's name tag was drawn this frame (above his head, or below his feet when it would sit on the team's chips or the mini-map)
  introDue: false,   // SPEC-048: the first launch's comic is still to open (main.js decides it at start and clears it when it opens; screen-art.js prefetches its picture meanwhile)
  tipPlay: /** @type {null | number} */ (null),   // SPEC-048 AC 6: the tip card came after Play (the number of players the level starts with): OK starts the level, Back goes to the map; null: the ? button's card
  freezeT: 0, bellRect: null, freezeRect: null,   // SPEC-042: the "Freeze!" banner's time left and the drawn bell / banner (the probes)
  rainFadeT: 0, rainRect: null, rainBanner: null, rainPlate: null,   // SPEC-051: the seconds the coins left at the end of the rain have faded (client clock), the drawn banner / countdown and the count plate (the probes)
  tiptoe: [false, false],   // SPEC-032 AC 1: кнопка 👣 каждого игрока (касания) — на цыпочках включено; в начале уровня — выключено
  bubbleTextOff: false,     // SPEC-032 AC 12 (тесты): облачка меряются, но букв не рисуют — кадр без них сравнивается с обычным
  langSel: 0,               // SPEC-032 AC 13: the highlighted button of the language screen (index in LANGS; English at start)
  // SPEC-075: the Settings screen (ui/settings.js): focus / ring — the button the keys and the pad stand on (ui/ring.js, as the online screens); pick — a row to put the ring on at the next frame ("picture": the quality
  // note's tap)
  settings: { focus: /** @type {null | number} */ (null), ring: false, pick: /** @type {null | string} */ (null) },
  settingsInfo: /** @type {any} */ (null),   // the Settings screen of this frame (tests)
  grown: { focus: /** @type {null | number} */ (null), ring: false },   // SPEC-075: the grown-ups screen's ring (ui/grownups-screen.js), as `settings`
  menuSpin: 0,   // SPEC-012 AC 1d: how far the Big One has turned in the menus (a view angle; the game's big.dir is untouched)
  buttons: [],
  // SPEC-025 AC 7d: generations of the button list — screenSeq goes up whenever the screen changes (screenChanged(): the mode,
  // a page, a tab, a scene page, the world, an armed button); buttonsGen is the screenSeq the list of this frame was drawn for
  // (drawUI). A tap on a list of an older generation runs nothing (input.js)
  screenSeq: 0,
  buttonsGen: 0,
  resetArmed: false,
  // SPEC-013: the online screens (ui/online.js): joining — the code is being typed; focus / ring — the button the keys and the pad stand on (null: the screen's main one); code — what was typed;
  // toast — a short note { text, t }; view — the view drawn last; shared — what Share did last { how, url, text } (the probe); onlineBack — what Escape does there (online.js sets it)
  online: { joining: false, step: /** @type {"choosing" | "waiting"} */ ("choosing"), mapInfo: /** @type {any} */ (null), focus: /** @type {null | number} */ (null), ring: false, code: "", toast: /** @type {null | { text: string, t: number }} */ (null), view: "", shared: /** @type {null | { how: string, url: string, text: string }} */ (null) },
  onlineBack: /** @type {null | (() => void)} */ (null),
  // SPEC-013 step 5 (online/play.js): an online level is on this device (the view game: nothing pauses, the 💋 / 🩹 presses go to the Room), its result screen is up, and what the buttons do
  purchasing: false,   // SPEC-061: a store purchase is under way (SPEC-055 sets it): the app's game update does not switch bundles meanwhile (app-update.js safeMoment)
  onlinePlay: false, onlineSlot: -1, onlineResult: false, onlineNote: /** @type {null | string} */ (null), onlinePress: /** @type {null | ((k: string) => void)} */ (null), onlineDone: /** @type {null | (() => void)} */ (null), onlineStop: /** @type {null | (() => void)} */ (null),
  // SPEC-050 AC 7: the host started the next level while this friend is on his win screen: { at (performance.now), join, leave } — the card with the countdown (ui/online.js drawNextStarted)
  onlineNext: /** @type {null | { at: number, join: () => void, leave: () => void }} */ (null),
  homeBack: /** @type {null | (() => void)} */ (null),   // SPEC-033: what goBack does on the home screen (back.js sets it: the Leave dialog); null — nothing
  kitHintRect: null,
  heardHintRect: null,
  tutorialHintRect: null,   // плашки подсказок этого кадра (рисование)
  // Надпись в начале уровня: не мешает играть; при быстром перезапуске (< BANNER_REPEAT сек) не показывается снова
  banner: null,
  bannerShownAt: -Infinity,
  shopTab: "items",
  upgSpark: /** @type {null | { k: string, t0: number }} */ (null),   // SPEC-041: искорки на карточке улучшения k, купленного в момент ui.T = t0
  wardrobePage: "looks",
  // ---------- SPEC-017: карта уровней ----------
  // мир карты — G.world (выбор мира — selectWorld, он же запоминает progress.lastWorld); mapSel — остановка с кольцом выбора
  // (клавиатура, геймпад) в этом мире, null — следующий уровень; toast — короткая подсказка внизу карты { text, t };
  // cardLevel — уровень открытой карточки; mapSwipe — палец/мышь, нажатые на карте (смена мира — на отпускании)
  toast: null,
  mapSwipe: null,
  mapTab: null,   // SPEC-045: the world tab the keys / pad stand on when it is a 🎁 one (a purchase-locked world has no page to show: ←/→ move the ring, Enter / A open the Full game card); null: the world of the page
  // ---------- SPEC-017: история — главы по порядку и страница «Как играть» ----------
  // storyCh — глава на экране; storyBack — куда ведёт «назад» (главный экран или карточка уровня); storyPage — «chapters» или «rules»
  storyPage: "chapters",
  // ---------- SPEC-022: заставки истории ----------
  // storyScene — заставка на экране { id, page, then, mark, play }: id из SCENE_IDS, page — страница, then — что дальше (уровень, карта,
  // глава истории; null — главный экран). Открытая сама (mark) отмечается в progress.seen, когда с неё уходят (и сохраняется) —
  // второй раз сама не откроется; пересмотр из «Истории» не отмечается
  storyScene: null,
  stickMarks: [],   // SPEC-019: нарисованные в этом кадре джойстики { x, y, R } (для тестов)
  // SPEC-028: строка, которая не влезла бы даже самым мелким кеглем (ширина при min × LOOK.TEXT_TEST_SCALE — так тесты изображают
  // шрифты CI), — в textOverflows этого кадра (__bb.textOverflows): fitText вылез бы за край, labelFit обрезал бы «…».
  // scaled — вызывающий уже разделил maxW на LOOK.TEXT_TEST_SCALE (надпись уровня, плашка бонусов, подпись злости)
  textOverflows: [],
  // SPEC-022: над головой папы по настроению — пар (24_effects fx_steam_left/right), тёмное облачко (fx_storm_cloud), сердечки
  // (fx_hearts); нет картинок — рисунок кодом. Точка — m.anchors.top (над головой, не наклоняется). Лёжа после банана — ничего.
  // moodInfo (для тестов) — { mood, face, sprites, cloud }
  moodInfo: null,
  // самый мелкий шрифт за кадр (UI px): по видам (title/main/hint) и всего нарисованного (drawn); где была надпись уровня
  textSizes: {},
  bannerRect: null,
  rotateShown: false,
  shopLayout: null,   // shopLayout — шаг раскладки магазина телефона (тесты)
  // ---------- Мини-карта и стрелки у края (SPEC-005, только телефон) ----------
  // mmState — один объект на все кадры; маркеры — переиспользуемые объекты (mmCount штук нарисовано в этом кадре)
  mmShown: false,
  edgeArrows: [],
  hudRects: [],
  cards: [],   // SPEC-064: the paper cards drawn this frame ({ x, y, w, h, r }) — the layout audit checks the buttons against them
  // SPEC-036: что нарисовано для упавших в этом кадре (для тестов): { kind: "ring" | "chip", id, helped, color } — цвет круга таймера / кружка команды
  downDrawn: [],
  // карта этого кадра (для тестов): { world, sel, done, tabs, stops }; карточка уровня: { world, n, title, type }
  mapState: null,
  cardInfo: null,
  cardRect: null,
  mapBgCache: null,
  // ---------- SPEC-017: история — глава (картинка и текст) или «Как играть» (правила и управление) ----------
  storyInfo: null,   // экран истории этого кадра (для тестов)
  // ---------- SPEC-022: заставка истории — картинка (комикс 8_start — по клетке), подпись, «Пропустить» и «Дальше» / «Играть» ----------
  // Компьютер: картинка над подписью; телефон: картинка слева, подпись справа. Нет картинки — заглушка истории (бумажный лист).
  // sceneInfo (для тестов) — { id, page, pages, art: "image" | "placeholder" | "fallback" | "thanks", caption, crop, bubble, panel, pieces }
  // (SPEC-026: bubble, panel; SPEC-029: "fallback" и pieces — страница обучения без своей картинки)
  sceneInfo: null,
  // SPEC-016: «Открылись бонусные миры!» на экране победы — только после победы, открывшей их (lastReward.bonusUnlocked);
  // плашка в hudRects (bonus-note), для тестов — bonusNote { text, x, y, w, h, size, textW }
  bonusNote: null,
  // строка под «Победа!»: после последнего уровня мира — «мир пройден» (SPEC-006); winLine — для тестов
  winLine: "",
  winPanel: null,
  // SPEC-026: главный экран этого кадра (тесты): bg — видимая часть menu_bg (доли ширины картинки: x — левый край, w — ширина; null —
  // картинки нет, бумажная карточка), col — колонка кнопок (UI px), paper — бумажные кнопки по порядку (зелёная, розовая, оранжевая)
  homeInfo: null,
  // страница этого кадра (тесты): числа, как нарисованы
  progressInfo: null,
  T: 0
};
// SPEC-013 / SPEC-075: a screen's keyboard / gamepad ring (ui/ring.js) back to nothing shown, no button stood on. Here, not in ring.js: flow.js resets the screens' rings too, and may not import the 2D layer
export function ringReset(s) { s.focus = null; s.ring = false; }
// SPEC-025 AC 7d: the screen changed — the button list drawn before is stale until the next frame draws it again
export function screenChanged() { ui.screenSeq++; }

// SPEC-012 AC 1c / SPEC-039 (from flow.js): the screen — one of MODES (the core has only the game's phase, G.phase). Held here, below
// the 3D and the 2D layers, so both read it without importing flow.js; flow.js's setMode is the one writer (setModeValue).
// home — главный экран; map — карта уровней (levelCard — карточка уровня поверх неё); story — история; shop — магазин с вкладками;
// SPEC-022: scene — заставка истории (комикс в начале, босс, бонусный мир, конец) поверх меню; SPEC-032: lang — the language screen
export let mode = "home";
export function setModeValue(v) { mode = v; return mode; }
export const MODES = Object.freeze(["home", "map", "levelCard", "story", "shop", "play", "pause", "win", "lose", "scene", "lang", "online", "settings", "grownups"]);
const MENU_MODES = Object.freeze(["home", "map", "levelCard", "story", "shop", "scene", "lang", "online", "settings", "grownups"]);
export const inMenus = () => MENU_MODES.includes(mode);
export const inWardrobe = () => mode === "shop" && ui.shopTab === "wardrobe";
