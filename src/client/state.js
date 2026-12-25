// SPEC-011: ui — client state several modules write, plus per-frame drawn state the tests read.

export const ui = {
  // SPEC-008: counters for tests (not in sim mode)
  renders: 0,
  draws: 0,
  redraw: false,             // SPEC-099: input.js sets, main.js clears
  mainPass: { calls: 0, triangles: 0 },   // for __bb.perf()
  sounds: 0,
  // SPEC-030: world a win opened, not yet shown by the map; its plate { world, t }
  openedWorld: null,
  worldBanner: null,
  warm: /** @type {null | { world: string, level: number }} */ (null),   // SPEC-040: level whose card is shown (warm.js)
  texts: [],
  particles: [],
  music: true, sfx: true,    // SPEC-047: save.js writes them at load
  shake: 0,
  frameLock: /** @type {null | { ema: number, on: boolean, since: number, released: boolean }} */ (null),   // SPEC-049: made with each game; null: no snapping
  acc: 0,                    // SPEC-034: game-time accumulator (s, < CFG.STEP)
  // SPEC-012: hint timers (seconds left, player) and wide-push rings { x, y, t, r }
  kitHintT: 0, kitHintPi: 0, heardHintT: 0, heardHintPi: 0, waves: [],
  meetTip: /** @type {null | { id: string, value: any, t: number }} */ (null),   // SPEC-127: the tip now up (tips.js)
  meetTipDrawn: { rect: /** @type {any} */ (null), mark: /** @type {null | { x: number, y: number }} */ (null) },   // SPEC-127: what this frame drew of it (probe)
  dots: /** @type {string[]} */ ([]), albumInfo: /** @type {any} */ (null),   // SPEC-076: probes
  album: { page: 0, big: /** @type {null | number} */ (null), focus: /** @type {null | number} */ (null), ring: false },   // SPEC-076: Album state
  found: /** @type {null | { id: string, t: number }} */ (null),   // SPEC-076: sticker just picked up
  secretNote: /** @type {null | { id: string, t: number, place?: any }} */ (null),   // SPEC-077: the "New secret!" note (a secret new on this device) and the seconds since
  secrets: { jokes: /** @type {{ id: string, slot: string, t: number, drip: number }[]} */ ([]), cone: /** @type {Record<string, boolean>} */ ({}), cap: false },   // SPEC-077: reset per game by level.js
  tip: /** @type {null | string} */ (null), tipInfo: null,   // SPEC-042: "New here!" card (the world it is for; SPEC-111: "snake" for the banana snake's)
  bigTag: /** @type {null | { x: number, y: number, w: number, h: number, below: boolean, sz: number, blocks: { x: number, y: number, w: number, h: number }[] }} */ (null),   // SPEC-048: Dad's name tag, this frame
  introDue: false,   // SPEC-048: main.js sets and clears
  tipPlay: /** @type {null | number} */ (null),   // SPEC-048: players the level starts with; null: opened by the ? button
  freezeT: 0, bellRect: null, freezeRect: null,   // SPEC-042: probes
  rainFadeT: 0, rainRect: null, rainBanner: null, rainPlate: null,   // SPEC-051: client clock; probes
  tiptoe: [false, false],   // SPEC-032: кнопка 👣 каждого игрока; в начале уровня выключена
  bubbleTextOff: false,     // SPEC-032 (тесты): облачка меряются, но букв не рисуют
  langSel: 0,               // SPEC-032: index in LANGS
  // SPEC-075: focus / ring — the button keys and pad stand on (ui/ring.js); pick — row to ring next frame
  settings: { focus: /** @type {null | number} */ (null), ring: false, pick: /** @type {null | string} */ (null) },
  settingsInfo: /** @type {any} */ (null),   // tests
  grown: { focus: /** @type {null | number} */ (null), ring: false },   // SPEC-075: as `settings`
  ask: { focus: /** @type {null | number} */ (null), ring: false },     // SPEC-128: the ring of the choice of how to learn and of the offer
  menuSpin: 0,   // SPEC-012: view angle only, big.dir untouched
  buttons: [],
  // SPEC-025: buttonsGen = the screenSeq this frame's list was drawn for; a tap on an older list runs nothing (input.js)
  screenSeq: 0,
  modeAt: 0,   // performance.now() of the last screen change
  buttonsGen: 0,
  resetArmed: false,
  // SPEC-013: online screens (ui/online.js): joining — code being typed; focus / ring as `settings`; shared — last Share (probe)
  online: { joining: false, step: /** @type {"choosing" | "waiting"} */ ("choosing"), mapInfo: /** @type {any} */ (null), focus: /** @type {null | number} */ (null), ring: false, code: "", toast: /** @type {null | { text: string, t: number }} */ (null), view: "", shared: /** @type {null | { how: string, url: string, text: string }} */ (null) },
  onlineBack: /** @type {null | (() => void)} */ (null),
  purchasing: false,   // SPEC-061: the app's game update waits (app-update.js)
  // SPEC-013 (online/play.js): an online level is on this device (nothing pauses; presses go to the Room)
  onlinePlay: false, onlineSlot: -1, onlineResult: false, onlineNote: /** @type {null | string} */ (null), onlinePress: /** @type {null | ((k: string) => void)} */ (null), onlineDone: /** @type {null | (() => void)} */ (null), onlineStop: /** @type {null | (() => void)} */ (null),
  // SPEC-050: host started the next level while this friend is on the win screen
  onlineNext: /** @type {null | { at: number, join: () => void, leave: () => void }} */ (null),
  homeBack: /** @type {null | (() => void)} */ (null),   // SPEC-033: back.js sets it
  kitHintRect: null,
  heardHintRect: null,
  device: null,             // SPEC-126: the device in use: "touch", "keys", "pad"; null — not used yet
  lessonMarks: null,        // SPEC-126: what this frame drew of the lesson's target and control cue
  tutorialHintRect: null,   // the tutorial hint plates of this frame (drawing)
  // баннер уровня: при перезапуске < BANNER_REPEAT сек не повторяется
  banner: null,
  bannerShownAt: -Infinity,
  shopTab: "items",
  upgSpark: /** @type {null | { k: string, t0: number }} */ (null),   // SPEC-041: sparks on upgrade card k, bought at ui.T = t0
  wardrobePage: "looks",
  newItems: /** @type {{ slot: string, idx: number, at: number }[]} */ ([]),   // SPEC-120: the accessories new when the wardrobe opened, the newest first: the "New in the wardrobe!" card is open while this holds any
  // ---------- SPEC-017: карта уровней ----------
  // мир карты — G.world (selectWorld); mapSel — остановка с кольцом { world, n }, null — следующий уровень; cardLevel — уровень открытой карточки; mapSwipe — смена мира на отпускании
  toast: null,
  mapSel: /** @type {null | { world: string, n: number }} */ (null),
  cardLevel: 1,
  mapSwipe: null,
  mapTab: null,   // SPEC-045: keys / pad stand on a 🎁 (locked) world tab; null: the page's world
  // ---------- SPEC-017: история ----------
  storyPage: "chapters",
  // ---------- SPEC-022: заставки истории ----------
  // storyScene { id, page, then, mark, play }: открытая сама (mark) отмечается в progress.seen при уходе; пересмотр не отмечается
  storyScene: null,
  stickMarks: [],   // SPEC-019 (тесты)
  // SPEC-028: строки, не влезшие даже самым мелким кеглем — __bb.textOverflows; scaled — maxW уже разделён на LOOK.TEXT_TEST_SCALE
  textOverflows: [],
  // SPEC-022: настроение папы над головой (тесты)
  moodInfo: null,
  // самый мелкий шрифт за кадр (UI px): по видам и всего (drawn)
  textSizes: {},
  bannerRect: null,
  rotateShown: false,
  shopLayout: null,   // тесты
  // ---------- Мини-карта и стрелки у края (SPEC-005, только телефон) ----------
  mmShown: false,
  edgeArrows: [],
  hudRects: [],
  cards: [],   // SPEC-064: cards { x, y, w, h, r } for the layout audit
  // SPEC-036 (тесты): { kind: "ring" | "chip", id, helped, color }
  downDrawn: [],
  mapState: null,
  cardInfo: null,
  cardRect: null,
  mapBgCache: null,
  storyInfo: null,
  // SPEC-022 (тесты)
  sceneInfo: null,
  // SPEC-016: «Открылись бонусные миры!» (тесты)
  bonusNote: null,
  // SPEC-006: строка под «Победа!» (тесты)
  winLine: "",
  winPanel: null,
  // SPEC-026 (тесты)
  homeInfo: null,
  progressInfo: null,
  T: 0
};
// SPEC-075: here, not in ring.js: nav.js and flow.js reset rings too and may not import the 2D layer
export function ringReset(s) { s.focus = null; s.ring = false; }
// SPEC-025: the button list drawn before is stale until the next frame
export function screenChanged() { ui.screenSeq++; }

// SPEC-039: the screen, one of MODES. Held here so 3D and 2D read it without importing nav.js; nav.js's setMode is the one writer (setModeValue).
export let mode = "home";
export function setModeValue(v) { if (v !== mode) ui.modeAt = performance.now(); mode = v; return mode; }
export const MODES = Object.freeze(["home", "map", "levelCard", "story", "shop", "play", "pause", "win", "lose", "scene", "lang", "online", "settings", "grownups"]);
const MENU_MODES = Object.freeze(["home", "map", "levelCard", "story", "shop", "scene", "lang", "online", "settings", "grownups"]);
export const inMenus = () => MENU_MODES.includes(mode);
const END_MODES = Object.freeze(["win", "lose"]);   // SPEC-110: the screens a level ends on
export const onEndScreen = () => END_MODES.includes(mode);
export const inWardrobe = () => mode === "shop" && ui.shopTab === "wardrobe";
