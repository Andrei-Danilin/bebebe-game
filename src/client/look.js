// SPEC-011: look/UI numbers (only drawing reads them); rules are in core/config.js
export const LOOK = {
  VIEW_DT_MAX: 0.05,         // SPEC-034: сек — кадр дольше не двигает вид (камера, надписи, частицы, меню)
  // на цыпочках: swing — взмах ног и рук, bob — подпрыгивание, low — ниже, lean — наклон; tap — «топ-топ» (UI px)
  TIPTOE_LOOK: { swing: 0.35, bob: 0.025, low: -0.08, lean: 0.2, tap: 10, taps: 2, tapShow: 0.35 },
  // SPEC-022 (решение Кости и Андрея; числа — Claude)
  BOSS_SCALE: 1.1,           // босс крупнее (вид; круг столкновений тот же)
  STAR_BLINK: 3,             // сек — мигает перед исчезновением
  DANGER_WARN: 3,            // сек — последние секунды обратного отсчёта
  KISS_BTN: 70,              // px — кнопка 💋 на сенсорном экране
  PAD_KISS: 2,               // кнопка геймпада для поцелуя: X (Xbox) / □ (PlayStation)
  PAD_KIT: 3,                // кнопка геймпада для спасалки 🩹: Y (Xbox) / △ (PlayStation)
  PAD_PREV_WORLD: 4,         // на карте уровней — предыдущий мир: LB / L1
  PAD_SETTINGS: 8,           // home screen — Settings: Back / Select / View (9 Play, 2 Story, 3 Character, 4 Online)
  PAD_TIP: 5,                // level card — "what is new" (?) button: RB / R1; closes the "New here!" card
  PAD_NEXT_WORLD: 5,         // на карте уровней — следующий мир: RB / R1
  // приложение для Android (SPEC-054)
  SPLASH_MAX_S: 20,           // сек — самое большее держится заставка приложения, даже если игра не готова
  WEBVIEW_MIN_CHROME: 94,     // Chrome старше (мажор из user agent) — экран «не может показать 3D-игру»; то же в index.html
  SAVE_NATIVE_TIMEOUT: 3,     // сек — ждём родное хранилище на чтение / запись; на старте вторая попытка ×2
  // режим телефона: камера ближе и едет за героем, мини-карта, крупные кнопки
  PHONE_MAX_SHORT_SIDE: 500, // CSS px — короткая сторона сенсорного экрана не больше этого = телефон (iPad ≥ 744)
  PHONE_UI_H: 420,           // UI px — высота слоя интерфейса на телефоне (ширина = 420 × соотношение сторон)
  PHONE_VIEW_ROWS: 13,       // SPEC-093: клеток по высоте видно на телефоне (вся карта — 20)
  CAM_EDGE: 1,               // клеток — камера телефона показывает за краем карты не больше этого
  CAM_LOOKAHEAD_RATE: 3,     // 1/сек — как плавно камера забегает вперёд и возвращается
  CAM_ZOOM_TIME: 1.2,        // сек — после победы камера отъезжает на всю карту (и обратно)
  CAM_EDGE_MAX: 4,           // клеток — дальше этого за край камера не заходит
  CAM_HERO_PAD: 12,          // CSS px — запас вокруг героя от верхней полосы и мини-карты
  CAM_HERO_RAMP: 120,        // CSS px — полоса, на которой камера уводит героя из-под мини-карты
  CAM_HERO_SIDE: 36,         // CSS px — герой не ближе этого к левому и правому краю экрана
  CAM_HERO_H: 90,            // px мира — высота имени над головой героя (его тоже держим на виду)
  CAM_SHADOW_PAD: 1.5,       // клеток — запас рамки тени вокруг видимой земли
  CAM_SHADOW_H: 2,           // клеток — углы видимой земли выше на это: рамка тени захватывает стены и героев
  CAM_FOLLOW: 6,             // 1/сек — как быстро камера догоняет героя
  CAM_LOOKAHEAD: 1.5,        // клеток — камера чуть забегает вперёд по ходу героя
  MINIMAP_W: 0.18,           // доля ширины интерфейса — ширина мини-карты (3:2) — решение детей
  MINIMAP_MARGIN: 8,         // UI px — отступ мини-карты от краёв
  // SPEC-010 (решение детей): мини-карта почти прозрачная; герой или Большой под ней — карта бледнеет
  MINIMAP_BASE_ALPHA: 0.45,  // прозрачность слоя уровня (стены, вода, домики, кусты)
  MINIMAP_BG_ALPHA: 0.12,    // прозрачность тёмной подложки — чтобы точки читались на снегу и песке
  MINIMAP_UNDER_ALPHA: 0.2,  // вся мини-карта, когда под ней герой или Большой
  MINIMAP_UNDER_PAD: 12,     // UI px — запас вокруг мини-карты для «под ней»
  // SPEC-040: меню рисуют 3D не чаще MENU_FPS раз в сек; под полноэкранной страницей — не рисуют
  MENU_FPS: 30,
  MENU_FPS_TOUCH: 10,        // SPEC-099 (Andrei): a touch device redraws a menu at most this often; a tap, key or resize draws at once
  WIN_KEY_GUARD_MS: 600,     // ms the win screen ignores Space / Enter / Q after it opens
  WARM_START_MS: 4000,       // SPEC-099: ms — the longest the start waits for shader compile behind the splash
  TEXT_MEMO_MAX: 6000,       // entries of the text-width / text-fit memos before they are emptied
  FADE_SETTLED: 0.01,        // roof / tree / bush fade closer than this to its goal is settled (a frozen scene is not redrawn)
  FOLIAGE_FADE_RATE: 13.4,   // 1/s — a tree or bush goes 1 − e^(−rate·dt) of the way to its goal (SPEC-123; a fifth of it in a frame at 60 fps)
  MINIMAP_FADE_TIME: 0.2,    // сек — от полной до бледной (и обратно)
  // UI px и доли: цвета и прозрачность слоёв, dots — точки героев, ringW / frame / border — кольцо и рамки
  MINIMAP_LOOK: { dark: 0.65, zone: 0.18, zoneLine: 1, bush: 0.3, tree: 0.45, outline: 1, dot: 3, rest: 0.5, cone: 0.35, coneCalm: 0.25,
    dots: { star: 3.5, item: 3, downed: 4.5, bot: 3.6, big: 5, hero: 4.5, snake: 4.2 },   // SPEC-118: snake — her place, a yellow dot (snakeFill) a bit larger than an item, with a green ring (snakeRing)
    snakeFill: "#fde047", snakeRing: "#15803d", ringW: 1.5, frame: 0.6, frameW: 1, frameShade: 0.25, frameShadeW: 3, border: 0.35, borderW: 1, radius: 8 },
  ARROW_D: 30,               // CSS px — кружок стрелки у края экрана (диаметр)
  // SPEC-126: the lesson's target and control cue. steps — a row for each step of the lesson: cue (what it asks to do), ring (the pulsing ring's
  // radius, cells), arrowH (the arrow's height over the target, cells), under (the arrow is always under
  // the ring, pointing up; else only when it would lie under the top bar: topBar, desktop px). pulse, period (s) — the ring's beat; outline — the
  // dark edge round the ring; shape — the arrow in units of its size (the tip at 0, 0), tall — its height; cap, pad — a key cap and the pad's stick
  // (bigger on a desktop: it is far from the eyes); capGap, capRound, capText(Long), cluster, shiftGap, shiftW, feetGap, feet, kissAt, padSide,
  // padKiss, padFeet — of a cap's or the stick's size; knob, buttonR — of its radius; stickAt — the finger's place in the stick zone; orbit — of the
  // stick's radius; hand — the finger's parts [x, y, w, h] in units of its size (the tip at 0, 0, pointing up); bounce — of that size; tip — of the button it points at; slide (s) — a round of the stick; full, gentle —
  // how far the pad's knob goes
  LESSON_LOOK: {
    steps: [{ cue: "move", ring: 0.8, arrowH: 1 }, { cue: "tiptoe", ring: 0.8, arrowH: 1 }, { cue: "move", ring: 0.8, arrowH: 1 }, { ring: 0.8, arrowH: 3.4 },
      { ring: 0.8, arrowH: 1.5 }, { cue: "kiss", ring: 1.5, arrowH: 5.5, under: true }, {}],
    color: "#facc15", edge: "#1f2937", pulse: 0.1, period: 1.4, points: 40, ringW: 5, outline: 4, line: 3,
    arrow: 26, phoneArrow: 22, shape: [[0, 0], [-0.6, -0.7], [-0.25, -0.7], [-0.25, -1.3], [0.25, -1.3], [0.25, -0.7], [0.6, -0.7]], tall: 1.3, topBar: 48,
    cap: 52, phoneCap: 30, capGap: 0.12, capRound: 0.2, capText: 0.5, capTextLong: 0.34, cluster: 3.5, shiftGap: 0.3, shiftW: 2, feetGap: 0.7, feet: 1.2, kissAt: 1.9,
    pad: 96, phonePad: 52, padSide: 1.1, padKiss: 0.8, padFeet: 0.9, knob: 0.42, buttonR: 0.8,
    finger: 44, hand: [[-0.13, 0, 0.26, 0.75], [0.07, 0.36, 0.22, 0.4], [0.26, 0.42, 0.2, 0.4], [-0.13, 0.52, 0.59, 0.48], [-0.36, 0.56, 0.36, 0.24]], item: 34, margin: 16, ghost: 0.6, stickAt: 0.35, orbit: 0.5, bounce: 0.25, tip: 0.15, slide: 1.8, full: 0.55, gentle: 0.22 },
  PHONE_KISS_BTN: 80,        // CSS px — кнопка 💋 на телефоне
  // SPEC-032 (придумал Claude): кнопка 👣 — диаметр phone (CSS px) / desk (px), gap — от 💋, glow* и pulse* — свечение
  TIPTOE_BTN: { phone: 64, desk: 56, gap: 0.1, icon: 0.62, glow: "#facc15", glowW: 0.09, pulseMin: 0.55, pulseAmp: 0.35, pulseSpeed: 4, glowOut: 0.6, emoji: 0.8 },
  STICK_ZONE: 0.55,          // доля ширины слева, где касание создаёт джойстик
  // SPEC-038: плашка «Готова новая версия»: h, size / min — кегль, maxW — доля ширины, wait — сек
  UPDATE_NOTE: { h: 34, phoneH: 32, size: 17, phoneSize: 16, min: 12, maxW: 0.92, gap: 10, bg: "#fde047", ink: "#3d2b1f", wait: 3 },
  STICK_STACK_MAX: 5,        // SPEC-038: сколько пальцев стик помнит (самый старый забывается)
  PHONE_STICK_R: 60,         // CSS px — радиус джойстика на телефоне
  // SPEC-041: 3D-повязка ниндзя — чёрная, красные хвостики (tail — их высота)
  HEADBAND_LOOK: { band: "#1b1b1f", tailColor: "#ef4444", tail: 0.16 },
  // SPEC-041: лямки комбинезона — дуга arc × π, segs — отрезков дуги
  STRAP_LOOK: { arc: 0.6, segs: 10 },
  // SPEC-041 (придумал Claude): картинка на карточке уровня — вид сверху: холст, рамка, домики и босс, закрытый уровень
  LEVEL_PREVIEW_LOOK: { px: 480, pxMin: 160, pxMax: 720, cache: 8, frame: 5, corner: 0.06, line: 3, paper: "#fffdf5", house: 0.9, boss: 1.15, dim: "rgba(255,255,255,.62)", lock: 0.42,
    deskFrac: 0.42, phoneFrac: 0.36, lines: 4 },
  // SPEC-041 (придумал Claude): страница «Улучшения» — картинка, искорки после покупки, лента «Максимум», desk / phone
  UPG_PAGE_LOOK: { pic: 1.6, phone: { name: 17, effect: 14, gapMax: 14 }, spark: { time: 0.8, n: 6, size: 0.3, radius: 0.55, spin: 2, r0: 0.55, rGrow: 0.6, squash: 0.85, s0: 1.1, sShrink: 0.4, star: 0.35 },
    ribbon: { text: 0.42, textW: 0.86, ink: "#3d2b1f", fill: "#fbbf24", corner: 0.3, plateLine: 3, minLine: 2, line: 0.2, dy: 1 },
    desk: { top: 92, h: 372, pic: 86, picY: 74, nameY: 138, nameSz: 22, dotsY: 186, dotR: 9, effY: 206, effSz: 19, effLines: 2, btnY: 284, btnH: 54, noY: 346, noteY: 488, noteSz: 17 } },
  PHONE_BTN_MIN: 44,         // CSS px — кнопка на телефоне не меньше
  PHONE_HEART_MIN: 9,        // CSS px — шаг облачек злости на телефоне не меньше (сначала теснятся облачка, подпись целиком)
  // SPEC-064 / 074 (Андрей; значения придумал Claude): BTN — padX / gap — поле надписи и промежуток, minDesk / minIcon — наименьшие, text — кегль по роли (phone CSS px, desk UI px), одна строка; CARD — линия и поле
  BTN: { padX: 12, gap: 8, minDesk: 14, minIcon: 44, step: 0.5,
    text: { main: { phone: 22, desk: 24 }, normal: { phone: 16, desk: 20 }, small: { phone: 15, desk: 16 }, homePlay: { phone: 26, desk: 34 }, homeSub: { phone: 20, desk: 26 } } },
  CARD: { border: 3, pad: 12, phonePad: 9 },
  PHONE_TEXT: { title: 24, main: 15, hint: 13, input: 16 },   // CSS px — самый мелкий текст на телефоне
  // SPEC-031 (Андрей; числа — Claude): на телефоне текст истории × min(ширина / ref[0], высота / ref[1]) в пределах min…max; компьютер ×1
  STORY_TEXT_SCALE: { ref: [844, 390], min: 0.72, max: 1.1 },
  // SPEC-032 (Claude): the language screen — button size and gap, ring — glow ring of the highlighted button
  LANG_SCREEN: { w: 0.34, maxW: 300, h: 76, gap: 22, ring: 5, glow: "#facc15", ringR: 0.4 },
  // SPEC-075 (the numbers are Claude's): panel screens on one card (Settings, grown-ups): UI px on a computer, phone — CSS px
  PANEL: { title: 34, head: 22, line: 16, minDesk: 12, minHintDesk: 11, pad: 16, r: 20, outline: 3, gap: 16, iconTitle: 40, backW: 140, headK: 1.3, sp: 8,
    phone: { title: 22, head: 16, line: 13, pad: 6, r: 14, outline: 2, gap: 8, iconTitle: 28, backW: 100 } },
  // SPEC-075: Settings and the grown-ups boxes — row name / pictures, spacing, box colours
  SETTINGS_LOOK: { name: 20, icon: 40, iconBig: 50, nameW: 100, chipMax: 136, rowGap: 10, tight: 2, spName: 6, lineGap: 4, btnSp: 6, nowK: 0.65,
    game: { bg: "#ffffff", ink: "#15803d" }, full: { bg: "#fff4c2", ink: "#b45309" }, grown: { bg: "#ffffff", ink: "#1d4ed8" },
    grownups: { device: { bg: "#ffffff", ink: "#1d4ed8" }, copies: { bg: "#ffffff", ink: "#15803d" }, erase: { bg: "#fff1f2", ink: "#b91c1c" } },
    phone: { name: 15, icon: 28, iconBig: 32, chipMax: 140, rowGap: 4 } },
  // SPEC-013 / 075: the ring of the keyboard and gamepad round the focused button (width, corner = share of the shorter side)
  RING_LOOK: { color: "#facc15", w: 4, r: 0.4 },
  // SPEC-062 (Claude): the network panel of an online level — refresh / jitterWindow / copiedFor: s; font / left / top / width: CSS px
  NET_PANEL: { refresh: 0.5, jitterWindow: 2, font: 11, phoneFont: 10, left: 6, top: 44, phoneTop: 74, width: 190, phoneWidth: 164, bg: "rgba(20,30,25,.72)", ink: "#f8fafc", copiedFor: 1.5 },
  // SPEC-013 (придумал Claude, проверить с детьми): экраны онлайна (ui/online.js), UI px на компьютере, phone* — CSS px; card* — карточка ребёнка, toast — сек
  ONLINE_UI: { updateW: 280, phoneUpdateW: 260, updateGap: 16, phoneUpdateGap: 8, barH: 22, phoneBarH: 16, tagPic: 1.25, tagGap: 0.25, emojiArt: 1.15, colMax: 420, title: 34, phoneTitle: 22, code: 54, phoneCode: 30, text: 20, phoneText: 15, entryH: 84, phoneEntryH: 58, joinH: 68, phoneJoinH: 50, fieldH: 64, phoneFieldH: 52,
    codeH: 66, phoneCodeH: 46, cardGap: 8, cardLine: 3, cardR: 14, card: "#fffdf5", cardOwner: "#fef3c7", cardYou: "#16a34a", cardBot: "#e2e8f0", ink: "#3d2b1f", soft: "#64748b", pill: "#ffffff", banner: "#fde68a",
    preview: 0.9, toast: 2.2, kidSkin: "#cbd5e1", kidInk: "#1b1b1b",
    // ping badge, name row of the lobby, smallest text on a computer
    badgeW: 76, phoneBadgeW: 64, badgeH: 22, phoneBadgeH: 18, badgeSize: 14, badgeX: 6, badgeY: 10, phoneBadgeY: 52, badgePad: 8,
    pillH: 44, phonePillH: 40, minMainDesk: 12, minHintDesk: 11,
    // SPEC-050: card "{name} started the next level!" on a friend's win screen: sizes (computer / phone), buttons ≥ 44 CSS px
    nextCard: { w: 520, phoneW: 520, margin: 16, gap: 10, r: 18, text: 28, phoneText: 20, count: 22, phoneCount: 16, btn: 56, phoneBtn: 46 },
    // SPEC-046: the host's map in the lobby: cols — level cells per row, stop — chip / cell size (phone ≥ 44 CSS px)
    cols: 10, stop: 56, phoneStop: 44, shareMax: 520, disabled: "#cbd5e1", toastW: 420, phoneToastW: 460,
    // SPEC-063: a kid's slot = picture area + name band: strip — width kept free for the owner's ✕, mark* — crown and bot badge
    slot: { pad: 4, gap: 2, lineK: 1.2, picMin: 24, strip: 36, phoneStrip: 44, markPic: 0.2, markMin: 14 },
    // SPEC-063: the two steps of the room: bigCode — room code on step 2, chip* — the small level card, faces* — friends' faces
    room: { bigCode: 62, phoneBigCode: 34, codeH: 76, phoneCodeH: 46, chipH: 46, phoneChipH: 40, chipW: 200, phoneChipW: 150, rowGap: 10, phoneRowGap: 4, faces: 34, phoneFaces: 30, faceOverlap: 0.25, facesMax: 4,
      titleW: 0.38, chipPic: 0.8, chipPad: 6, smallCode: 18, phoneSmallCode: 14 },
    // the host's map cells: fractions of a chip / cell side; ref — side the icon nudge is measured against; SPEC-050: boss face, "done" stamp
    map: { r: 0.28, icon: 0.5, dim: 0.55, mark: 0.34, markAt: 0.74, ringR: 0.34, ringPad: 3, line: 3, num: 0.4, numY: 0.44, numPad: 8, lock: 0.26, lowY: 0.78, starDx: 0.26, starR: 0.11, titlePad: 8, titleBoost: 3, ink: "#000", ref: 44, markAtX: 0.14, markAtY: 0.14, markSize: 0.28, stampSize: 0.28 } },
  // SPEC-089: camera of a kid's preview (three/previews.js): height, distance, look-at height
  CAM_PREVIEW_KID: { wardrobe: { y: 1.0, z: 3.2, lookY: 0.66 }, progress: { y: 1.0, z: 3.5, lookY: 0.78 } },
  // SPEC-063 / 064: a look's hero as a picture in the lobby slots: aspect of its box, pose, camera, MSAA samples, maxH (px), retryMs
  HERO_PIC: { aspect: 0.52, turn: 0, arm: 0.08, cape: 0.4, camY: 0.72, camZ: 4.3, lookY: 0.82, samples: 4, maxH: 256, perFrame: 5, retryMs: 3000 },
  BUBBLE_MIN: { phone: 8, desk: 9 },   // SPEC-032 (придумал Claude): самый мелкий текст в облачках комикса — CSS px на телефоне, px на компьютере
  STORY_TEXT_MIN: 12,        // CSS px — самый мелкий текст глав, подписей заставок и облачков на телефоне
  // SPEC-033: экран победы / проигрыша (заголовок и строка под ним не слипаются)
  WIN_NOTES_TWO: 0.8,                      // SPEC-046: two win notes (bonus worlds + an opened level) on a computer — each this part of the usual height
  WIN_GAP: 0.3,                            // зазор между заголовком и строкой — доля кегля строки (не меньше 0,25)
  WIN_STARS: { y: 110, r: 18, gap: 3 },    // ряд звёзд телефона, CSS px: центр по y от верха рамки, радиус, зазор от заголовка
  WIN_PHONE: { starStep: 50, checksY: 146, checksStep: 20, contestY: 198 },   // SPEC-109: the phone's left column, CSS px from the frame's top: the stars' step, the first ✔ line and its step, the contest block
  HOUSES: { desk: { cell: 34, h: 38, gap: 6 }, phone: { cell: 27, h: 31 }, pad: 5 },   // SPEC-110: the three little houses (the players' rests) under the team's chips — a house is `cell` wide (desk: UI px, phone: CSS px), the plate `h` high; pad — the plate's side padding (CSS px on a phone), gap — below the chips (desk)
  LOSE_DESK: { titleY: 36, subGap: 14, pic: 330, linesW: 340, buttonsH: 66 },   // SPEC-110: the lose sheet on a computer (UI px, from the card's content box): the title's top, the gap under it, the picture's side, the earned lines' width, the buttons' height
  LOSE_PHONE: { title: 30, sub: 16, picSide: 0.42, linesGap: 6 },   // SPEC-110: the phone's lose screen (CSS px): the title's and the line's top size, the picture's side as a share of the frame's width, the gap above the earned lines
  WIN_DESK: { contestY: 352, bottom: 450, noteY: 478, buttonsY: 536 },   // SPEC-109: the computer's win sheet (UI px): the contest block's top, the end of the reward lines and the contest, the notes' centre, the buttons' top
  WIN_TITLE_DESK: { size: 30, min: 20 },   // заголовок на компьютере: кегль до size, самый мелкий min (мельче — две строки)
  // SPEC-033: запас ширины подписи цены «Взять за 🪙 N» (шрифты CI и iPhone шире); не влезла — короче
  PRICE_FIT_MARGIN: 1.15,
  // SPEC-033: сек — «Да» в «Выйти из игры?» закрывает окно; не закрылось — игра сходит с защитной записи
  BACK_CLOSE_WAIT: 0.6,
  // SPEC-031: картинка рядом с текстом: не влез текст — картинка уже на step доли (не уже min); на компьютере — не ниже minH
  STORY_PIC: { min: 0.4, step: 0.02, minH: 0.4 },
  PHONE_CHIP_FONT: 1.3,      // SPEC-029: кружок команды на телефоне — запас под метку шрифтом до 30 % шире
  // SPEC-007: карточки магазина на телефоне, CSS px: картинка (обычная, наименьшая, рост), кружок «у вас», поля, строк не больше
  PHONE_SHOP: { pic: 30, picMin: 18, picGrow: 16, picW: 1.3, picBox: 1.1, badge: 11, badgeMin: 9, pad: 6, sp: 3, gap: 2, side: 5,
    nameLines: 2, descLines: 4, packLines: 2, shortLines: 1, haveLines: 2, noLines: 2, scan: 1, eps: 0.01,
    RESET_FIT: 1.15 },        // запас для надписи кнопки вкладки Персонажа (tabs.js: шрифты CI и iPhone шире)
  // SPEC-020: картинки из dir (npm run assets); загрузка ждёт их waitMs мс; не постоянные отпускаем через releaseMs мс без показа
  ART: { dir: "assets/", waitMs: 5000, releaseMs: 30000, sweepMs: 250, retryMs: 5000 },
  // SPEC-048: a screen change waits for its big pictures up to ART_WAIT s; a late picture fades in over ART_FADE s
  ART_WAIT: 0.6, ART_FADE: 0.15,
  // SPEC-048: how many frames the recorder (__bb.recordFrames) keeps
  ART_LOG_MAX: 2000,
  // SPEC-048: the anger plate: padDesk — padding (px), minName — shortest cut of the name, chipW; phone* — squeeze steps (CSS px)
  HUD_PLATE: { padDesk: 8, minName: 20, gapNext: 6, chipW: 32, phoneStep: 0.5, phonePadMin: 5, phoneHeartFloor: 0.75 },
  // SPEC-092: the 2D layer is drawn at min(devicePixelRatio, this) at every tier; only 3D takes dprCap from the tier
  UI_DPR_CAP: 3,
  // SPEC-040: quality tiers; dprCap — a number or { desktop, touch }, shadow { desktop, touch } (touch 0 = no shadow map: blob shadows), decor — share
  // probe: at start the home scene is drawn 'frames' times at high (first 'skip' compile shaders); median ms ≤ highMs → high, else medium, never low; medium is probed again after retryIdleS s
  // stepDown (auto, in play): p95 frame time over the last windowS s above p95Ms for afterS s drops one tier, never up; SPEC-095: a mix of slow and fast frames counts too (60 / 30 fps flipping)
  // SPEC-069: every tier uses PCF soft shadows (the type is part of every shader): a step down changes only the map size
  QUALITY: {
    high:   { dprCap: { desktop: 2, touch: 1.5 }, msaa: true,  shadow: { desktop: 2048, touch: 0 }, grain: true,  decor: 1 },
    medium: { dprCap: 1.5,                         msaa: true,  shadow: { desktop: 1024, touch: 0 }, grain: true,  decor: 0.75 },
    low:    { dprCap: 1,                           msaa: false, shadow: { desktop: 512,  touch: 0 }, grain: false, decor: 0.5 },
    touchStart: "medium",   // SPEC-097: the tier auto starts at on a touch device, with no probe
    retryDays: 7,           // SPEC-123: the days a touch device begins at the tier it stepped down to, before touchStart is tried again
    probe: { frames: 8, skip: 2, maxMs: 600, highMs: 10, retryIdleS: 1, retryHitchMs: 500 },
    stepDown: { p95Ms: 45, afterS: 5, windowS: 3, minFrames: 20, ignoreMs: 500, slowMs: 25, slowShare: 0.25 }
  },
  // SPEC-020: бумажный вид экранов: logoH (desk UI px / phone CSS px), sheet — кусок страницы menu_bg (доли), tape* — скотч, btnCorner / offBtn — бумажные кнопки
  // winBox / loseBox / pauseBox — листы [ширина, верх, высота]; stop / glow / stamp / coin* — карта; fx* / pop* — частицы; ink — цвета надписей; darkInk / halo* — заливка label()
  PAPER: { logoH: 132, phoneLogoH: 92, sheet: [0.3, 0.22, 0.45, 0.55], tapeW: 64, tapeH: 20, tape: "rgba(255,255,255,.62)", tapeLine: "rgba(120,120,120,.45)",
    insetCover: 0.5,   // SPEC-074: край наклейки — первый столбец (строка), нарисованный хотя бы в этой доле средней трети (inset.js)
    insetAlpha: 128,   // SPEC-032: пиксель с непрозрачностью больше этой (0–255) — уже нарисованная наклейка
    btnCorner: 0.34, offBtn: "#a3a3a3", cache: 3, heart: 1.3, hudIcon: 1.12, stickBase: 0.9, knob: 24,
    ink: { text: "#2e2116", good: "#15803d", off: "#64748b", gold: "#b45309", bad: "#b91c1c", line: "rgba(61,43,31,.45)" },
    fxHeart: 0.55, fxStar: 0.45, fxDust: 0.6, fxConfetti: 0.45, popBurst: 1.7, popH: 2.4, winBox: [800, 24, 596], loseBox: [800, 60, 520], pauseBox: [700, 190, 220], stop: 1.12, glow: 1.25, stamp: 0.62, pen: "rgba(40,60,160,.85)", coinLeft: 0.36, coinRight: 0.08,
    darkInk: 0.35, halo: "rgba(255,250,235,.9)", haloW: 0.12,
    emojiArt: 1.15, iconOnly: 0.78,   // SPEC-027: картинка вместо эмодзи в надписи (× кегля); значок на кнопке без надписи (× высоты)
    arrow: { h: 0.7, w: 0.87 } },     // SPEC-091: ▶ ◀ as a triangle: height × font size, width × height (never wider than the glyph)
  // SPEC-021: контур 3D (свой цвет): k — во сколько раз толще просьбы детали, wobble — дрожание, shift — сдвиг оболочки
  OUTLINE_LOOK: { color: "#1b1b1b", k: 2, wobble: 0.22, shift: 0.35, seed: 21 },
  OUTLINE_WOBBLE: true,      // контур чуть неровный (false — ровно k × толщину)
  // SPEC-021: заливка в два тона — tones (доля яркости солнца), sky — свет неба, shadow / shadowRadius — тень от солнца
  TOON_LOOK: { tones: [150, 255], sky: 1.15, shadow: 0.5, shadowRadius: 3 },
  // SPEC-095: the soft blob under a character where there is no shadow map (touch): radius in cells, offset, item — pickup blob, max — blobs at once
  BLOB_LOOK: { little: 1.0, big: 1.7, y: 0.022, dx: 0.15, dz: 0.25, shrink: 0.8, alpha: 0.55, color: "#2b2a3a", tex: 64, soft: 0.5, item: 0.34, max: 48 },
  PAPER_GRAIN: true,         // SPEC-021: бумажное зерно поверх 3D (false — без него; тест скорости его выключает)
  PAPER_GRAIN_PHONE: false,  // SPEC-021: и на телефоне (по умолчанию нет: стоило ~+4 % кадра)
  // SPEC-021: бумажное зерно: alpha, size — плитка px, light / dark — тона бумаги, fibers / blots
  PAPER_GRAIN_LOOK: { alpha: 0.08, size: 256, seed: 7, light: [255, 250, 238], dark: [105, 90, 70], fibers: 110, fiberLen: 14, blots: 22, blotR: 26 },
  // SPEC-021: штрихи фломастера по земле (px мира): angle °, gap — шаг рядов, len / skip [от, до]; tufts … chalk — сколько на карту
  GROUND_LOOK: { angle: 38, gap: 6, width: 3.2, len: [16, 64], skip: [2, 22], wobble: 3, alpha: [0.16, 0.28], tufts: 70, specks: 700, dots: 650,
    drifts: 34, chalk: 9, seed: 2111,
    // рисунки: травинка, песок, сугробы, снежинки, крапинки, мел — прозрачность, толщина, размеры
    doodle: { tuftA: 0.55, tuftW: 1.6, tuft: [4, 3], sandA: [0.45, 0.7], driftA: 0.5, driftW: 5, drift: [40, 70, 4, 5], snowA: 0.6,
      streetA: [0.6, 0.5], yardA: [0.55, 0.55], chalkA: 0.7, chalkW: 1.8, chalkS: [7, 5] } },
  // SPEC-021: полы домиков [заливка, доски] (деревянный — маленьким, тёмный — Большому); SAFE_GLOW — зелёный свет пола безопасного дома
  FLOOR_LOOK: { wood: ["#f3d9a4", "#e0bf82"], dark: ["#d8a7a2", "#c48f8a"] },
  SAFE_GLOW: { color: "#4ade80", alpha: 0.25 },
  // SPEC-042: the "New here!" card — panels: fractions [x, y, w, h] of the tip sheets (tips_main: Park, Field, City, School; tips_bonus: Beach, Winter)
  TIP_LOOK: { panels: { tips_main: [[0.0258, 0.0346, 0.4642, 0.4542], [0.5108, 0.0346, 0.4625, 0.4542], [0.0258, 0.5156, 0.4642, 0.4554], [0.5108, 0.5156, 0.4625, 0.4554]],
      tips_bonus: [[0.0112, 0.029, 0.4784, 0.94], [0.5103, 0.029, 0.4793, 0.94]] },
    frame: 5, corner: 0.05, ratio: 0.73, deskFrac: 0.5, phoneFrac: 0.44, iconBox: 0.8, iconFrac: 0.34, lines: 6,
    snakeRatio: 0.5625, snakeTextFrac: 0.4,   // SPEC-111: the snake's card — the comic's height / width (assets/snake_tip.webp is 800×450), the share of the body its line may take
    // SPEC-127 (придумал Claude), the plate at a first meeting — time (s) on the screen, read (s) — up so long it counts as seen; near (cells) — the hidden sticker comes into it, leave (cells) — the plate that is up goes; pic / phonePic — the picture's size on the plate
    // (desktop px / phone CSS px); mark — the ring and the arrow at the sticker, as a row of LESSON_LOOK.steps
    time: 3.5, read: 1.5, near: 4, leave: 6, pic: 40, phonePic: 32, mark: { ring: 0.8, arrowH: 1 } },
  // SPEC-120 (придумал Claude, проверить с детьми): the "New in the wardrobe!" card — max: how many new items it lists (the newest first; the rest is "+K more"), row: a row's height in the card's title row heights (the picture is a square of it), name / owner: the two lines beside the picture (UI px; a phone: CSS px), the picture's share of the row: pic; nameK / ownerK: the most of a row's height each line's size may take
  NEW_ITEMS_LOOK: { max: 3, row: 1.5, pic: 0.9, name: 20, owner: 15, phoneName: 17, phoneOwner: 14, nameK: 0.4, ownerK: 0.3 },
  // SPEC-042: the school bell's HUD: colours, plates (warning / ring), swing (rad) and speed (rad/s), banner time (s)
  BELL_LOOK: { gold: "#facc15", clapper: "#b45309", plateWarn: "rgba(255,244,200,.92)", plateRing: "rgba(255,214,230,.95)", inkRing: "#d6336c", warnSwing: 0.35, warnHz: 34, ringSwing: 0.42, ringHz: 16, freezeTime: 1.8, freezeFade: 0.3, freezePlate: "rgba(255,250,235,.95)", freezeInk: "#ff6fa8" },
  // SPEC-043: the world items' 3D: scale, colours, flight, and how Dad looks under them (ice tint, shiver, arms, held cupcake)
  WORLD_ITEM_LOOK: { scale: 1.6, football: { ball: "#ffffff", patch: "#1f2937", y: 0.2, hop: 0.05, hopSpeed: 18, roll: 29.4 }, cupcake: { cup: "#c084fc", icing: "#fbcfe8", icing2: "#f9a8d4", cherry: "#ef4444" },
    plane: { paper: "#ffffff", fold: "#93c5fd", alt: 0.9, bob: 0.05, bobSpeed: 6, bank: 0.35, bankSpeed: 5, pitch: -0.12 }, melon: { rind: "#16a34a", rindIn: "#bbf7d0", flesh: "#f43f5e", seed: "#1f2937" },
    snow: { snow: "#ffffff", shade: "#bfdbfe", y: 0.3, arc: 0.4, spin: [9, 7] }, ice: "#38bdf8", iceK: 0.8, shiver: 0.04, shiverSpeed: 60, eatArms: [-1.2, 0.3], freezeArms: [-0.9, 0.5], watchHead: -0.25,
    held: { y: 1.55, z: 0.8, s: 1.9 }, chew: 0.12, chewSpeed: 14 },
  TRICK_LOOK: { wetSand: "#e0bd78", wetEdge: "#c79a52", water: "#35c6d4", waterAlpha: 0.5, foam: "#ffffff", print: "#8da2c4", printFaded: "#f2f7ff", printY: 0.034, printSize: 1, printLen: 0.25, printWide: 0.14, printSide: 0.1, puddle: "#9fe0f8", puddleRim: "#4cc9f0", puddleShine: "#e6f8ff", puddleY: 0.03, sprayRing: "#c4ecff", headBase: "#8b95a7", headStem: "#b8c0cc", headNozzle: "#38bdf8",
    sprayWet: "#4cc9f0", sprayWetAlpha: 0.32, sprayDrop: "#8fe3ff", dropN: 72, dropSize: 0.14, dropSpeed: 0.9, dropH: 1.3, reach: 0.96, dripN: 6, dripSpeed: 1.6,
    // SPEC-042: truck — the City ice-cream truck (turn rate, bounce); puddle, sprinkler, footprints — above
    truck: { body: "#fff4e0", cabin: "#ff9ec4", stripe: "#ff7fb0", roof: "#9bdcfb", window: "#bae6fd", wheel: "#374151", cone: "#f5c26b", scoop: "#ff8fb1", turn: 15, bob: 0.025, bobSpeed: 9 } },
  // SPEC-036: пока упавшему помогают, его таймер стоит (решение детей); вид (Claude): зелёные круг таймера и кружок команды, ореол glow*
  HELPED_LOOK: { ring: "#4ade80", num: "#bbf7d0", glow: ["rgba(74,222,128,0)", "rgba(74,222,128,0.75)", "rgba(74,222,128,0)"], glowIn: 30, glowOut: 56, glowPeak: 0.35, glowA: 0.85, glowPulse: 0.15, glowSpeed: 6, chip: "#4ade80", chipInk: "#14532d" },
  // SPEC-021: конус взгляда Большого: смотрит / гонится / спокоен — цвет и прозрачность
  CONE_LOOK: { look: "#ffd92e", lookA: 0.42, chase: "#ff4632", chaseA: 0.34, calm: "#d4dcff", calmA: 0.22 },
  // SPEC-022: настроение папы (по доле злости) — цвет лица и картинка над головой: злой — красный, пар; средний — оранжево-розовый; добреет — розовый, сердечки
  // KID_LOOK (SPEC-021): head — масштаб головы, headY — высота; eye / cheek / smile — доли радиуса головы; tagTop — имя над шапкой
  MOOD_LOOK: { face: { angry: "#e8453c", mid: "#f39b7d", kind: "#f6a3be" }, steam: 1.0, steamX: 0.85, steamY: 0.55, cloud: 1.15, cloudY: 0.15,
    cloudBoss: 1.7, hearts: 0.95, heartsY: 0.1, puff: 1.6, bob: 0.08,
    wave: 2.5, waveAmp: 0.35, waveSpeed: 9 },   // подобрел и идёт домой: рука вверх (рад), машет ± waveAmp с частотой waveSpeed
  KID_LOOK: { head: 1.25, headY: 1.04, eye: 0.11, cheek: "#ff8aa5", cheekR: 0.16, smile: 0.15, smileW: 0.035, tagTop: 0.42, bubblePad: 0.1 },
  // SPEC-078: picture of every accessory on a kid and on each of Dad's looks (renderExtrasSheet): model turn (rad), cameras, label
  EXTRAS_SHEET_LOOK: { turn: 0.35, kid: { y: 1.0, z: 2.45, look: 0.98 }, dad: { y: 2.3, z: 4.4, look: 2.15 }, labelW: 80, bg: "#bfe8a0", ink: "#1f2937", font: 14, pad: 4, labelX: 8 },
  // SPEC-078: the paper disc of an accessory until its sprite is in: the colour of each slot
  EXTRA_LOOK: { extra: "#f9a8d4", dadExtra: "#93c5fd" },
  // SPEC-078: the mini cupcake of a kid (head-local units): leans out at angle rad; base bare / dome — its distance from the head centre without / with a dome hat
  KID_EXTRA_LOOK: { cupcake: { angle: 0.7, bare: 0.28, dome: { beanie: 0.315, viking: 0.315, pirate: 0.3, cap: 0.31 } } },
  // SPEC-078: where Dad's accessories sit per look (BIG_SKINS ids; base under all): top — head top y, band — sweatband, hat — scale, lei — flower necklace
  DAD_EXTRA_LOOK: { base: { top: 0.5, band: { y: 0.36, rx: 0.385, rz: 0.385 }, ears: 0.5, hat: 1, lei: { y: 0.52, dip: 0.15, n: 12 } },
    classic: {}, ogre: {}, dad: {},
    robot: { top: 0.42, band: { y: 0.32, rx: 0.47, rz: 0.43 }, ears: 0.46 },
    captain: { top: 0.8, band: { y: 0.33, rx: 0.4, rz: 0.4 } },
    bear: { hat: 0.8 } },
  // SPEC-021: домики (art/15_houses). Крыша домика маленьких светится зелёным (glow, glowK), пока не погасла; faded / hide / fadeRate / behind / near — «кто-то внутри»;
  // kid — домик маленьких, big — грязный домик папы; park … winter — дома каждого мира (SPEC-044)
  HOUSE_LOOK: { roofH: 1.3, eave: 0.2, side: 0.72, snowN: 9, faded: 0.1, hide: 0.13, fadeRate: 4.14, behind: 1.5, near: 1.5,
    kid: { glow: "#4ade80", glowK: 0.35, roof: "#3f86d1", plank: "#2f6db0", planks: 7, chimney: "#9fd3f5", door: "#4a90d9", leafW: 0.9, leafH: 0.66, heart: "#ff7eb3", heartS: 0.11, heartY: 0.42, mat: 0.22, flowers: ["#f472b6", "#facc15", "#ffffff", "#c084fc"], flowerN: 6, leaf: "#3f8a24" },
    big: { roof: "#7b5b49", crook: 0.08, patches: ["#8fa3b8", "#5e4434", "#9a8a62"], stitch: "#2b1d14", chimney: "#b5483a", mud: "#6b4a2b", stains: 4, sock: "#e5e7eb", sockToe: "#9ca3af",
      shirt: "#cbd5e1", line: "#5b4636", bin: "#8a939b", trash: ["#65a30d", "#a16207", "#64748b", "#f59e0b", "#ef4444"], stink: "#6f9a45", stinkN: 3,
      pizza: "#e8c48f", pizzaTop: "#f97316", toyCar: "#3b82f6", tyre: "#1f2937", bone: "#f5f5f4", ground: "rgba(107,74,43,.55)", groundN: 26 },
    // SPEC-044: дома каждого мира — kids / dad = { build: имя строителя в houses.js, …числа поверх kid / big }; wall — [стена, верх]
    park: { kids: { build: "treehouse", wall: ["#dfa979", "#f0c898"], roof: "#d9744f", roofH: 1.5, eave: 0.08, door: "#a8683c", plankLine: "#b67a4e", plankStep: 0.55, leaves: ["#4fae3a", "#67c24c", "#3f9a30"],
        trunk: "#8b5a33", ladder: "#a9713f", win: "#9edcf5", winFrame: "#ffffff", flowerN: 0 },
      dad: { build: "shed", rake: "#8b6b45", rakeHead: "#7b8794" } },
    field: { kids: { build: "dugout", wall: ["#9fd8e8", "#d5f0f8"], roof: "#b9e4f0", roofSide: "#78b9cf", panel: "#44667a", panelPad: 0.5, thick: 0.3, eave: 0.08, door: "#9a6a3a",
        flags: ["#ef4444", "#facc15", "#22c55e", "#3b82f6", "#f97316"], string: "#55616b", flowerN: 0 },
      dad: { build: "hut", wall: ["#b8a56c", "#dacc98"], roof: "#9a8458", crook: 0.07, eave: 0.1, plank: "#54442b", winFrame: "#6b4a2b", win: "#3a4a5e", mower: "#d94a3a", deck: "#3f4650", boots: "#566b2e" } },
    city: { kids: { build: "shop", wall: ["#f6c68b", "#fde3b8"], roof: "#f3dcc0", roofSide: "#d9483a", panel: "#a9b4be", panelPad: 0.55, thick: 0.26, eave: 0.08, door: "#a8683c",
        awning: ["#e63946", "#ffffff"], glass: "#b9e6f7", winFrame: "#ffffff", flowerN: 0 },
      dad: { build: "garage", wall: ["#8d9cab", "#c6d0da"], roof: "#9c5442", crook: 0.06, eave: 0.1, garage: "#b4c0cc", groove: "#7d8a98", dent: "#98a4b0", dish: "#cfd6dd" } },
    school: { kids: { build: "bus", wall: ["#f7c92b", "#ffe07a"], roof: "#f6c81e", roofSide: "#d4a30c", thick: 0.2, eave: 0.06, door: "#d4a30c", stripe: "#2b2b2b", glass: "#b8e4fb",
        tyre: "#2a2a2a", hub: "#9ca3af", light: "#fff7c2", flowerN: 0 },
      dad: { build: "caretaker", wall: ["#dbc58c", "#efe4bb"], roof: "#a07c55", roofSide: "#6b4f35", thick: 0.2, crook: 0.05, eave: 0.06, pipe: "#9aa4ae", water: "#8ecae6", stain: "#6f5438",
        mop: "#d1d5db", bucket: "#3b82f6", stick: "#a47c4f" } },
    beach: { kids: { build: "hut", wall: ["#f8c4d2", "#fde3ea"], roof: "#e6c46a", roofShade: 0.8, roofH: 1.5, eave: 0.1, door: "#c58a54", bands: ["#a9dbe8", "#fbe48a", "#a9dbe8"], post: "#a9713f",
        fringe: "#c9a24a", flowerN: 0 },
      dad: { build: "shack", wall: ["#bba98a", "#dccfae"], roof: "#8a7c68", crook: 0.1, eave: 0.1, plank: "#4d4437", bands: ["#c9a8a8", "#a9bfa7"], umbrella: ["#d94a3a", "#3b6fd4"], pole: "#7c5a3a",
        sand: "#e6cf94", winFrame: "#6b4a2b", win: "#3a4a5e" } },
    winter: { kids: { build: "igloo", wall: ["#cfe4f3", "#ffffff"], roof: "#eaf5fc", line: "#8dbbdb", roofH: 1.7, k: 1.04, arch: "#e3f1fa", door: "#e3f1fa", heartS: 0.22, domeHeart: 0.5, flowerN: 0 },
      dad: { build: "cabin", wall: ["#7b5a3c", "#ffffff"], roof: "#7a5638", crook: 0.08, eave: 0.1, log: "#46301e", icicle: "#e8f6ff" } } },
  // SPEC-044: только для тестов — какие дома строятся: "world" (дом мира), "classic" (старый дом) или "none"
  HOUSE_STYLE: { kids: "world", dad: "world" },
  // SPEC-021: штриховка стен и крыш на теневой стороне (единицы 3D): freq — штрихов на единицу, width — доля шага; грани с cos к солнцу < side штрихуются
  HATCH_LOOK: { freq: 3, width: 0.32, dark: 0.3, side: 0.45, lit: 0.6 },
  // SPEC-017: цвета и размеры меню в одном месте: цвета — card, pill, play, shop, nav, tab*, dim …; раскладки — frame, home, phoneHome, wardrobe, progress, map, scene, story
  // SPEC-020: цвета play / ok / storyBtn / shop / back / icon / nav / dice (и map.ring, PAPER.offBtn) — ещё и роли кнопок: по цвету выбирается бумажная кнопка (PAPER_BTN); новый цвет — рисунок кодом
  // frame — карточка меню (компьютер); home / phoneHome — главный экран (desk UI px / phone CSS px); story / scene — экраны истории
  MENU_LOOK: { card: "rgba(255,250,235,.96)", cardLine: 5, title: "#ffcf33", pill: "#ffffff", badge: "#f6f0e1", blue: "#3b82f6", pillLine: 3, ink: "#3d2b1f",
    locked: "#e5e7eb", lockedInk: "#64748b", play: "#16a34a", storyBtn: "#ec4899", shop: "#f59e0b", icon: "#cbd5e1", back: "#64748b",
    nav: "#94a3b8", ok: "#22c55e", alt: "#22c55e", tabOn: "#f59e0b", tabOff: "#cbd5e1", type: "#7c3aed", dim: "rgba(20,30,25,.45)", panel: "#ffffff",
    friends: "#a78bfa", friendsTitle: "#8b5cf6", dice: "#fbbf24", note: "#64748b", lockNote: "#b45309", soft: "#475569", bigInk: "#9b2c3a",
    frame: { w: 880, y: 26, h: 590, r: 30, B: 50, edge: 20, coinsW: 96 },   // SPEC-074: на компьютере вкладки магазина — от edge слева до плашки монеток (coinsW) у правого edge
    tabRow: { y: 41, h: 46 },   // SPEC-089: tab row of the Character screen on a computer (UI px): top and height; the page under it starts a button gap below
    home: { w: 660, y: 40, h: 560, r: 30, titleSize: 54, pad: 14, gap: 12, col: 0.4, colW: 320, top: 24, logoGap: 26, btnGap: 14, logoW: 1.4, logoBand: 0.5,
      playH: 84, subH: 62, iconW: 56, langW: 100, exitW: 152, musicIcon: { line: 0.09, lineMin: 3, ink: "#dc2626", x0: 0.2, y0: 0.84, x1: 0.8, y1: 0.16, disc: 1.05, discLine: 0.045, discLineMin: 1.5, noteK: 0.8 }, iconH: 44, iconPad: 16,
      btnIconGap: 0.3, btnIcon: 0.77, btnLabelGap: 0.1 },   // SPEC-032 (придумал Claude): значок — от левого края кнопки на btnIconGap × высоты, размер btnIcon × высоты; надпись не ближе btnLabelGap
    phoneHome: { col: 0.4, colMax: 300, titleSize: 30, pad: 12, logoGap: 10, logoMin: 56, playH: 64, subH: 52, langW: 82, exitW: 134 },
    // SPEC-078: computer rows — deskPanelH — 3D window height, plateH — plate saying what earns a locked accessory; phone: bigK — Big One's window
    wardrobe: { preview: 110, colBottom: 548, rowY: 554, rowH: 46, deskPanelH: 110, plateH: 44, rowTop: 310, rowPitch: 46, bigK: 0.8,
      plate: { fill: "#f8fafc", line: 3, radius: 12, pad: 4, size: 13, min: 11, rows: 6 } },
    // SPEC-026: страница «Прогресс» (раскладка — Claude, проверить с детьми). Компьютер UI px: left — вид и имя, mid, pv — окошко 3D, *H — высоты строк; phone — CSS px
    progress: { bottom: 528, left: 192, gap: 12, mid: 0.595, pv: 190, frame: 4, nameH: 32, sumH: 34, rowH: 46, titleH: 30, cellH: 46, text: 19, title: 19, min: 12, name: 0.36,
      phone: { left: 108, gap: 8, mid: 0.5, pv: 104, frame: 4, nameH: 24, sumH: 24, rowH: 30, titleH: 17, cellH: 27, text: 15, title: 15 } },
    map: { cols: 5, stop: 62, phoneStop: 46, boss: 1.22, starRow: 0.3, tabH: 52, backW: 140, coinsW: 150, phoneCoins: 88, titleH: 38, phoneTitleH: 30,
      bounce: 4, bounceSpeed: 5, swipe: 50, toastTime: 2.5, toastRows: 2, toastLine: 1.1, toastPadY: 0.3, dotW: 4, dash: 2, dashGap: 9, path: "rgba(255,255,255,.9)", pageR: 18, ringPad: 5, ringW: 4, badgeMin: 11,
      open: "#ffffff", next: "#fde047", closed: "#cbd5e1", ring: "#ff6fa8", badge: "#ef4444", badgeInk: "#ffffff", done: "#15803d", doneBg: "#dcfce7", toastBg: "#334155", toastInk: "#ffffff", openedBg: "#fde047", openedInk: "#831843", openedTime: 3.5,
      doodles: 9, doodleAlpha: 0.55, doodleSize: 44, doodleGrow: 22, cardW: 700, phoneCardW: 640, cardR: 22, cardStar: 10, cardB: 44, cardBtn: 56,
      doodle: { trunk: "#8b5a2b", ball: "#ffffff", window: "#bae6fd", flag: "#ef4444", palm: "#a0703f", leaf: "#16a34a", snow: "#ffffff", road: "#6b7280" },
      // SPEC-050: the two houses of each world's map picture (18_map_bg_*) that no stop may cover: [x0, y0, x1, y1] fractions of the PICTURE (bg = its px size);
      // keepGap — extra clear strip (0: a stop's area already holds its bounce, ring, stamp, stars; on a phone any strip squeezes rows under the 8 CSS px gap); rowShift — how far a row may move to clear a house
      bg: [1376, 768], keepGap: 0, rowShift: 0.12,
      keep: {
        park: { kids: [0.098, 0.547, 0.27, 0.896], dad: [0.729, 0.02, 0.911, 0.367] },
        field: { kids: [0.116, 0.622, 0.256, 0.879], dad: [0.738, 0.033, 0.911, 0.362] },
        city: { kids: [0.131, 0.62, 0.285, 0.879], dad: [0.73, 0.049, 0.914, 0.388] },
        school: { kids: [0.11, 0.632, 0.28, 0.879], dad: [0.733, 0.029, 0.917, 0.375] },
        beach: { kids: [0.116, 0.523, 0.276, 0.883], dad: [0.721, 0.01, 0.91, 0.38] },
        winter: { kids: [0.127, 0.622, 0.267, 0.866], dad: [0.718, 0.023, 0.914, 0.375] } } },
    // SPEC-022: заставки истории — panels: клетки комикса 8_start (доли [x, y, w, h]), text — кегль подписи (desk / phone)
    // SPEC-128 (придумал Claude): the two questions of the first launch — title's size, the two buttons' height, least width and gap (UI px; phone: CSS px)
    ask: { title: 40, phoneTitle: 26, h: 130, phoneH: 90, w: 420, phoneW: 300, gap: 28 },
    // SPEC-026 / 032: bubbles — облачка слов папы: [x, y, w, h, кончик x, y] — доли картинки 8_start (1024×765); bubbleScale — буквы от подписи
    scene: { panels: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], text: 22, phoneText: 17, lines: 3,
      phonePic: 0.6, btnW: 220, thanks: 46, phoneThanks: 30, credits: 24, phoneCredits: 16, creditsGap: 0.5, thanksMin: 20, creditsMin: 14, cupcake: 0.34,
      bubbles: [[255 / 1024, 28 / 765, 177 / 1024, 87 / 765, 270 / 1024, 136 / 765], [785 / 1024, 43 / 765, 155 / 1024, 87 / 765, 867 / 1024, 150 / 765],
        [132 / 1024, 412 / 765, 113 / 1024, 78 / 765, 241 / 1024, 502 / 765], [633 / 1024, 396 / 765, 176 / 1024, 84 / 765, 664 / 1024, 516 / 765]],
      bubbleIn: [0.92, 0.86], bubbleLines: 3, bubbleLh: 1.15, bubbleScale: 0.75, bubbleInk: "#1b1b1b" },
    // SPEC-033 / 032 / 074 (придумал Claude): picBig — доля ширины под клетку 1; rules — «Как играть»: share — доля ширины под правила, icon* — значок × кегль, frame* — рамка листа A;
    // rulesBtnMax — самая широкая кнопка «Как играть» верхней строки истории (доля строки)
    story: { rulesBtnMax: 0.44, pic: 0.47, picBig: 0.6, text: 22, phoneText: 18, rule: 17, phoneRule: 15, dot: 6, dotPic: [3.6, 2.8], paper: "#fffdf5", pencil: "#94a3b8", heart: "#f9a8d4", backW: 170,
      rules: { share: 0.55, phoneShare: 0.64, phoneShareMax: 0.8, icon: 1.6, iconMin: 1.3, iconGap: 0.35, rowGap: 4, phoneRowGap: 1.5, phoneLh: 1.1, ctl: 0.85, ctlGap: 6, btnIcon: 1.4,
        frame: 5, frameR: 6, tapeIn: 6, btnMinW: 2.2, emoji: 1.3 } } },
  BANNER_TIME: 2,            // сек — надпись «Уровень N: тип» в начале уровня появляется и исчезает
  BANNER_FADE: 0.4,          // сек — появление и исчезание
  BANNER_REPEAT: 1,          // сек — перезапуск раньше этого после прошлой надписи её не показывает
  // SPEC-076 / 078 / 081: ALBUM_LOOK (ui/character/album.js) — cols × rows — слоты страницы, tilt — наклон слота, big* — карточка наклейки; strip / reward* — полоса наград; book* — карточки Книги; phone — числа телефона
  // RAIN_LOOK (SPEC-051; вид придумал Claude): монетный дождь после босса — banner / count* — надписи (desk UI px, phone* CSS px), fall — сек падения монетки, coin / thick / seg — монетка, plateH — плашка «🪙 N»
  ALBUM_LOOK: { cols: 3, rows: 2, gap: 10, pad: 12, headGap: 8, strip: 46, dots: 15, rewardPic: 0.8, picGap: 4, newW: 0.2, needW: 0.14, stickerK: 0.8, tilt: [-0.07, 0.05, -0.04, 0.06, -0.05, 0.03], tape: 0.42, tapeSink: 0.04, gift: 1.7, paperCut: [0.2, 0.3, 0.3, 0.4], silhouette: "#6b7280", label: 16, stamp: 0.9, stampTilt: -0.2, stampColor: "#facc15", lineGap: 8, lineH: 0.8,
    bookCols: 4, bookRows: 3, bookPic: 0.38, bookCorner: 0.5, bookLines: 4, bookGap: 0.14, bookMark: 0.6, bookCardR: 0.12, bookCard: "#fffdf5", bookLine: "#bfdbfe", bookEdge: "#7c2d12",
    page: "#fffdf5", pageR: 16, pageLine: 3, dot: { r: 9, fill: "#ef4444", ring: "#ffffff", w: 2 }, big: 0.8, bigH: 1.05, bigW: 520,
    phone: { gap: 6, pad: 6, headGap: 4, strip: 44, dots: 11, label: 12, bookPic: 0.24, dot: { r: 6, fill: "#ef4444", ring: "#ffffff", w: 1.5 }, bigW: 440 } },
  // FINDS_LOOK (SPEC-076, придумал Claude): скрытые наклейки — showR / glintR (клеток): видна ближе showR, искорка до glintR; fly* — полёт в угол; colors / ink / paper / outline — запасной рисунок
  FINDS_LOOK: { showR: 3, glintR: 6, glintEvery: 2.5, glintOn: 0.7, size: 1.3, y: 0.85, bob: 0.06, spin: 1.1, tilt: -0.6, edge: 0.07, sparkle: 0.8, bannerTime: 2, flyTime: 1, flySize: [64, 36], flyHeight: 20, flyEdge: 12, flyFade: 0.3, cardSlot: 4.2, cardGap: 1.6, corner: 0.72, cornerSize: 0.35,
    colors: { park: "#86efac", field: "#fcd34d", city: "#93c5fd", school: "#fda4af", beach: "#fdba74", winter: "#bae6fd" }, ink: "#7c2d12", paper: "#fff", outline: "#1f2937", outlineW: 0.04, letter: 0.55, letterDrop: 0.04,
    glow: "#fff7c2", glowLine: "#f59e0b", sparkleTilt: -0.95, sparklePulse: [0.8, 0.2, 9], bobSpeed: 3, tapeFit: 1.4, tapeThick: 0.2, tapeStrip: 0.24, tapeColor: "rgba(226,205,150,.85)" },
  // SPEC-128 (Андрей: всегда картинка; размеры — придумал Claude): банановая кожура на траве — размер стороны квадрата (клеток), наклон к камере (рад), подъём над землёй, fore — на сколько клеток нижний край ближе к камере (середина картинки над местом кожуры), сторона текстуры (px);
  // без картинки код рисует кожуру: shape — её контур (доли текстуры), peel / ink / inkW — цвет, обводка, её толщина (доля)
  BANANA_LOOK: { size: 1.2, tilt: -0.95, lift: 0.02, fore: 0.3, tex: 256, peel: "#facc15", ink: "#1f2937", inkW: 0.03,
    shape: [[0.46, 0.3], [0.58, 0.3], [0.62, 0.62], [0.96, 0.84], [0.7, 0.86], [0.58, 0.76], [0.54, 0.97], [0.44, 0.76], [0.3, 0.88], [0.04, 0.86], [0.4, 0.62]] },
  // SPEC-111 (придумал Claude): банановая змейка в 3D — две картинки мира стоят на земле, наклонены к камере: укрытие (snake_cover_<мир>, пока она спрятана) и она сама (snake_<мир>, когда выскочила);
  // size — сторона квадрата (клеток; SPEC-118, Андрей: крупно, чтобы дети водили папу к ней; на глаз на 1280×720 и 667×375: читается и не закрывает малыша рядом), tex — сторона текстуры (px), grid — клетка, в которой нарисован запасной рисунок кодом,
  // tilt — наклон, pop / hide — сек, за которые она выскакивает с «пружинкой» и прячется; jump — высота прыжка папы (единицы модели); mound — запасной рисунок кодом: цвет укрытия мира, ink — контур, body / belly — змейка
  SNAKE_LOOK: { size: 2.6, tex: 256, grid: 128, tilt: -0.6, lift: 0.02, pop: 0.25, hide: 0.25, wobble: 0.06, wobbleSpeed: 9, jump: 0.45, jumpSpeed: 9,
    mound: { park: "#4d9a4d", field: "#3f9d5a", city: "#9aa3ab", school: "#d9534f", beach: "#ead9a0", winter: "#f4f8ff" }, ink: "#1f2937", inkW: 3, body: "#facc15", tongue: "#ef4444" },
  // SPEC-077: joke secrets (secrets.js, jokeFx, ui/secrets-draw.js, three/secrets3d.js): note* — the "New secret!" plate; jokes — per secret id: at (big / kid / net), up (px), time (s), sfx (name in assets/audio; none → silent), keep (cone / cap: till the level end);
  // yawn* / cloud / eyes / drip / cap / cone / board — Dad's poses and props (model units)
  SECRET_LOOK: {
    noteTime: 2.5, noteSlide: 0.3, noteH: 64, notePad: 12, noteRadius: 18, noteColor: "#fde68a", noteEdge: "#92400e", noteInk: "#92400e", nameInk: "#7c2d12", noteSize: [18, 28], noteMax: 520, notePhoneMax: 0.55,
    jokes: {
      sleepy: { at: "big", time: 3, sfx: "snore" }, dizzy: { at: "kid", time: 1.5 },
      grouphug: { at: "big", up: 90, color: "#ff6fa8", burst: ["heart", 16, "#ff4d8d"] }, doublekiss: { at: "big", up: 90, time: 1, color: "#ff6fa8", sfx: "kiss" },
      banana2: { at: "big", up: 90, color: "#fde047" }, closecall: { at: "kid", up: 50, color: "#86efac" },
      puddles: { at: "kid", up: 50, time: 3, color: "#4cc9f0", sfx: "splash" }, goal: { at: "net", up: 40, color: "#facc15", burst: ["confetti", 12, ["#f472b6", "#fde047", "#60a5fa", "#4ade80"]], sfx: "cheer" },
      icecream: { at: "kid", keep: "cone" }, statues: { at: "kid", up: 50, color: "#fde047", burst: ["star", 18, "#fde047"], sfx: "star" },
      surf: { at: "kid", up: 50, time: 3, color: "#38bdf8" }, snowdad: { at: "big", up: 90, color: "#7dd3fc", keep: "cap" }
    },
    yawnTime: 1, yawnHead: -0.45, yawnArms: 1.3, cloud: { y: 0.5, size: 0.9, bob: 0.08, speed: 3, fade: 0.4 }, eyes: { y: 0.84, gap: 0.1, size: 0.2, color: "#ff3b5c" }, drip: { every: 0.3, n: 4, color: "#4cc9f0" },
    cap: { r: 0.54, y: 0.05, arc: 0.27, tilt: -0.3, bandR: 0.5, bandY: 0.62, pom: 0.1, color: "#f8fafc", band: "#38bdf8" }, cone: { y: -0.27, z: 0.06, arm: -1.2, cone: "#d9a45b", scoop: "#f9a8d4" }, board: { w: 0.3, l: 0.85, lift: 0.06, color: "#38bdf8", stripe: "#ffffff" }
  },
  RAIN_LOOK: { banner: 1, bannerSize: 60, countSize: 110, phoneBanner: 30, phoneCount: 52, fall: 0.6, sky: 6, coin: 0.38, y: 0.46, spin: 1.2, glint: 2.5, plateH: 34, gold: "#fde047", ink: "#b45309", plate: "rgba(255,250,235,.93)", pop: "#ff6fa8", thick: 0.09, face: 0.047, seg: 24, bounce: [2.2, 0.35], rise: 2.5, tilt: -0.8, ringPulse: [0.35, 0.2, 5], deskY: 96, deskMin: 20, swell: { banner: [0.25, 0.7], count: 0.18 } },
  // SPEC-077: where the level banner stands on a desktop (top edge, UI px) — the "New secret!" note takes its place
  BANNER_DESK: { y: 96 },
  // SPEC-006: надпись уровня на телефоне, CSS px: h, pad, edge, radius, scan — шаг поиска места; hero* — прямоугольник героя на экране
  PHONE_BANNER: { h: 42, pad: 20, edge: 10, radius: 18, scan: 2, heroSide: 1.5, heroText: 0.75, heroFeet: 0.6 },
  // drawMarkers: имя игрока над головой: up — подъём, size — кегль (на телефоне ≥ PHONE_TEXT.main), rest — отдыхающий; below / box / beside — имя Большого (SPEC-048)
  CHAR_SPHERE: { lift: 2, scale: 1.15 },   // SPEC-102: culling sphere of a skinned character (poseSphere): the rig's largest offset in a pose (Dad's back 1.9) and its pulse
  PICTURES_MAX: 96,          // SPEC-102 / SPEC-112: pictures kept (ui/picture.js: names over heads, the HUD's plates and texts) before they are made again
  MINIMAP_HZ: 12,            // SPEC-112: how many times a second the mini-map is painted (it is copied from its own canvas in the other frames)
  NAME_TAG: { up: 10, size: 15, rest: 16, below: 1.1, box: 1.3, pictureH: 1.7, beside: 4, maxW: 135, minDesk: 11, lineK: 1.15 },   // maxW — самое широкое имя над головой (UI px; телефон CSS px), длиннее — две строки; minDesk — мельчайший кегль на компьютере
  CARD_SCROLL: 28,           // SPEC-086: px — a step of ↑/↓ and the D-pad on a card with a long text (scrollCard); about a line
  BANNER_SAVE_NOTE: 6,       // SPEC-025: сек — заметка о сохранении (восстановили / новая игра / не сохраняет) внизу меню
  PERF_LOOK: { frames: 300, overlayMs: 500 },   // __bb.perf(): frames — кадров в окне; ?perf=1 — обновление панели (мс)
  // SPEC-047 (numbers are Claude's, the kids tune the volumes after listening): audio engine and pipeline (scripts/audio.js reads JINGLE_MAX, tests/audio the budgets). MASTER / MUSIC_*: bus gains; OTHERS: bots' and Dad's sounds as a share of the local players'
  // *_XFADE, LOOP_FADE, STEAL_FADE — s; MAX_VOICES / RETRIGGER — polyphony and same-sound gap (s); GAP — a name's own gap; LOOP_EDGE — amplitude (-60 dBFS) under which a loop buffer's ends are decoder padding
  // JINGLE_DIP / JINGLE_BACK — music bus under a jingle, s to come back; MUSIC_RETRY — s before a failed track is tried again (the n-th failure waits the n-th number, the last repeats; SPEC-097)
  // DELAY — a sound that starts later than its event (s, by name); OTHER_LOOPS — loops that are not a local player's (× OTHERS); POOL — HTMLAudioElements unlocked in the first gesture, reused for music (iOS)
  // DECODED_MAX — decoded sounds' memory (bytes) must stay under this; JINGLE_MAX — a longer jingle is cut (s); PRECACHE_* — cached at install; *_MAX — byte budgets
  AUDIO: { MASTER: 0.8, MUSIC_MENU: 0.7, MUSIC_PLAY: 0.35, MUSIC_PAUSE: 0.25, MUSIC_RAIN: 0.12, OTHERS: 0.7, SCREEN_XFADE: 1, LOOP_XFADE: 2, MAX_VOICES: 8, RETRIGGER: 0.05,
    dir: "assets/audio/", GAP: { coin: 0.06 }, LOG_MAX: 50, LOAD_PARALLEL: 4, LOOP_EDGE: 0.001, LOOP_FADE: 0.05, STEAL_FADE: 0.02,
    WIN_COUNT: { start: 0.9, star: 0.45, coin: 0.07, coinMax: 12 },
    JINGLE_DIP: 0.1, JINGLE_BACK: 0.5, LEVEL_RAMP: 0.3, MUSIC_RETRY: [1, 2, 5, 10, 20], CURVE_N: 64,
    DELAY: { fall: 0.25 }, OTHER_LOOPS: ["dizzy"], POOL: 8, DUCK_IN: 0.05, DISPOSE_PAD: 0.1, XFADE_MIN: 0.2, XFADE_PAD: 0.05, STANDBY_LAST: 0.2, ABORT_FADE: 0.1, BLOCKED_WAIT: 1,
    DECODED_MAX: 17 * 1024 * 1024,
    JINGLE_MAX: 5, PRECACHE_KINDS: ["sfx", "loop", "jingle"], PRECACHE_MUSIC: ["theme", "story"],
    PRECACHE_MAX: 3.5 * 1024 * 1024, SFX_MAX: 60 * 1024, JINGLE_FILE_MAX: 120 * 1024, MUSIC_MAX: 1.8 * 1024 * 1024, TOTAL_MAX: 13 * 1024 * 1024 },
  TEXT_TEST_SCALE: 1,        // только для тестов: ширина текста надписи уровня и карточек магазина на телефоне × это (шрифты CI шире)
};
// SPEC-021 / 039: the radius of a Little One's head in model units (before the head scale); the 3D model and the name tag read it
export const KID_HEAD_R = 0.27;
// the emoji of each world — the fallback of its picture (world_<name>)
export const WORLD_ICONS = { park: "🌳", field: "⚽", city: "🏙️", school: "🏫", beach: "🏖️", winter: "❄️" };
