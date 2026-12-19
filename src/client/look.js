// SPEC-011 AC 2c: the look/UI numbers of the game (camera, phone layout, mini-map, art, paper, outlines, colours, menus, banners,
// text tests) — the keys of CFG that only drawing reads. The rules, the generator and the balance are in src/core/config.js; the
// key names did not change, and __bb.CFG shows both objects as one (tests write and restore keys through it).
export const LOOK = {
  VIEW_DT_MAX: 0.05,         // SPEC-034: сек — кадр дольше не двигает вид (камера, надписи, частицы, меню); игра шагает по своему накопителю
  // как выглядит: на цыпочках — ноги и руки машут меньше (swing), меньше подпрыгивает (bob), тело ниже (low) и чуть наклонено (lean);
  // «топ-топ» у ног бегущего рядом с Большим: штрихи длиной tap UI px, по taps с каждой стороны, видны при |sin(шага)| > tapShow
  TIPTOE_LOOK: { swing: 0.35, bob: 0.025, low: -0.08, lean: 0.2, tap: 10, taps: 2, tapShow: 0.35 },
  // SPEC-022 (решение Кости и Андрея: боссы сильнее и быстрее, самый злой папа толкает сразу нескольких; числа — Claude)
  BOSS_SCALE: 1.1,           // босс крупнее (вид; круг столкновений тот же)
  STAR_BLINK: 3,             // сек — мигает перед тем, как исчезнуть
  DANGER_WARN: 3,            // сек — последние секунды обратного отсчёта
  KISS_BTN: 70,              // px — кнопка 💋 на сенсорном экране
  PAD_KISS: 2,               // кнопка геймпада для поцелуя: X (Xbox) / □ (PlayStation)
  PAD_KIT: 3,                // кнопка геймпада для спасалки 🩹: Y (Xbox) / △ (PlayStation) (SPEC-007)
  PAD_PREV_WORLD: 4,         // SPEC-017: на карте уровней — предыдущий мир: левый бампер (LB / L1)
  PAD_SETTINGS: 8,           // SPEC-075: on the home screen — Settings: Back / Select / View (9 is Play, 2 Story, 3 Character, 4 Online)
  PAD_TIP: 5,                // SPEC-042: on a level card — what is new in this world (the ? button): RB / R1; with the "New here!" card open it closes it
  PAD_NEXT_WORLD: 5,         // SPEC-017: на карте уровней — следующий мир: правый бампер (RB / R1)
  // приложение для Android (SPEC-054)
  SPLASH_MAX_S: 20,           // SPEC-054 AC 9: сек — столько самое большее держится заставка приложения (capacitor.config.json: launchShowDuration), даже если игра так и не стала готова; готовая игра и экран сбоя убирают её раньше
  WEBVIEW_MIN_CHROME: 94,     // SPEC-054 / D-10: старше этой версии Chrome (мажор из user agent) WebView приложения не показывает игру — экран «Это устройство не может показать 3D-игру»; то же число стоит в стартовом скрипте index.html (тест сверяет)
  SAVE_NATIVE_TIMEOUT: 3,     // SPEC-054: сек — столько ждём ответ родного хранилища приложения (Capacitor Preferences) на одно чтение или запись; не ответило — чтение не удалось, запись не удалась (на старте — ещё одна попытка с вдвое большим ожиданием, потом игра идёт из памяти без сохранения)
  // режим телефона (SPEC-005): камера ближе и едет за героем, мини-карта, крупные кнопки
  PHONE_MAX_SHORT_SIDE: 500, // CSS px — короткая сторона экрана сенсорного устройства не больше этого = телефон (iPad ≥ 744)
  PHONE_UI_H: 420,           // UI px — высота слоя интерфейса на телефоне (ширина = 420 × соотношение сторон)
  PHONE_VIEW_ROWS: 13,       // клеток по высоте видно на телефоне (вся карта — 20); SPEC-093: было 10
  CAM_EDGE: 1,               // клеток — камера телефона показывает за краем карты не больше этого
  CAM_LOOKAHEAD_RATE: 3,     // 1/сек — как плавно камера забегает вперёд и возвращается
  CAM_ZOOM_TIME: 1.2,        // сек — после победы камера отъезжает на всю карту (и обратно)
  CAM_EDGE_MAX: 4,           // клеток — дальше этого за край камера не заходит, даже чтобы герой не прятался под мини-картой
  CAM_HERO_PAD: 12,          // CSS px — запас вокруг героя от верхней полосы и мини-карты
  CAM_HERO_RAMP: 120,        // CSS px — полоса, на которой камера плавно уводит героя из-под мини-карты
  CAM_HERO_SIDE: 36,         // CSS px — герой не ближе этого к левому и правому краю экрана
  CAM_HERO_H: 90,            // px мира — высота имени над головой героя (его тоже держим на виду)
  CAM_SHADOW_PAD: 1.5,       // клеток — запас рамки тени вокруг видимой земли
  CAM_SHADOW_H: 2,           // клеток — углы видимой земли поднимаем на эту высоту: рамка тени захватывает стены, деревья и героев у края кадра
  CAM_FOLLOW: 6,             // 1/сек — как быстро камера догоняет героя
  CAM_LOOKAHEAD: 1.5,        // клеток — камера чуть забегает вперёд по ходу героя
  MINIMAP_W: 0.18,           // доля ширины интерфейса — ширина мини-карты (3:2); SPEC-010: меньше (было 0.26) — решение детей
  MINIMAP_MARGIN: 8,         // UI px — отступ мини-карты от краёв
  // SPEC-010: мини-карта почти прозрачная (решение детей): слой уровня без заливки земли, подложка еле видна,
  // точки героев яркие; герой или Большой под ней (+ MINIMAP_UNDER_PAD) — вся карта бледнеет до MINIMAP_UNDER_ALPHA
  MINIMAP_BASE_ALPHA: 0.45,  // прозрачность слоя уровня (стены, вода, домики, кусты)
  MINIMAP_BG_ALPHA: 0.12,    // прозрачность тёмной подложки (было .35) — только чтобы точки читались на снегу и песке
  MINIMAP_UNDER_ALPHA: 0.2,  // вся мини-карта, когда под ней герой или Большой
  MINIMAP_UNDER_PAD: 12,     // UI px — запас вокруг мини-карты для «под ней»
  // SPEC-040 AC 3: меню (главная, карта, карточка уровня, победа / поражение) рисуют 3D за собой не чаще MENU_FPS раз в секунду; под полноэкранной
  // страницей (история, Персонаж, заставка, язык, «для взрослых», «поверни устройство») 3D не рисуется совсем, на паузе — один раз
  MENU_FPS: 30,
  MENU_FPS_TOUCH: 10,        // SPEC-099 (Andrei, 2026-12-18: the graphics are cartoonish, drop detail): a touch device redraws a menu screen — the 3D showcase and the 2D layer — at most this many times a second; a tap, a key, a changed screen or a resize draws at once (cadence.js uiCadence)
  WARM_START_MS: 4000,       // SPEC-099: the longest the start waits for the shaders to compile behind the splash (a driver that never answers must not hold the game)
  TEXT_MEMO_MAX: 6000,       // SPEC-040 AC 9: entries of the text-width and text-fit memos (ui/measure.js) before they are emptied
  FADE_SETTLED: 0.01,        // SPEC-040: roof / tree / bush fade closer than this to its goal is settled — a frozen scene (pause) is no longer redrawn
  MINIMAP_FADE_TIME: 0.2,    // сек — от полной до бледной (и обратно)
  // как рисуется (UI px и доли): стены — их цвет, смешанный с тёмным на dark; домики — заливка zone и контур zoneLine;
  // кусты, деревья, камни — точки в bush/tree радиуса; точки героев dots (UI px), не меньше dot, контур outline;
  // отдыхающие боты — rest; конус cone (спокойный — coneCalm);
  // белое кольцо героя — толщина ringW; рамка камеры — белая frame (толщина frameW) на еле видной тёмной подложке
  // frameShade толщиной frameShadeW (её видно на снегу);
  // рамка подложки border (толщина borderW), скругление radius
  MINIMAP_LOOK: { dark: 0.65, zone: 0.18, zoneLine: 1, bush: 0.3, tree: 0.45, outline: 1, dot: 3, rest: 0.5, cone: 0.35, coneCalm: 0.25,
    dots: { star: 3.5, item: 3, downed: 4.5, bot: 3.6, big: 5, hero: 4.5 },
    ringW: 1.5, frame: 0.6, frameW: 1, frameShade: 0.25, frameShadeW: 3, border: 0.35, borderW: 1, radius: 8 },
  ARROW_D: 30,               // CSS px — кружок стрелки у края экрана (диаметр)
  PHONE_KISS_BTN: 80,        // CSS px — кнопка 💋 на телефоне
  // SPEC-032 AC 1: кнопка 👣 (на цыпочках, переключатель; придумал Claude): диаметр на телефоне (CSS px) и на сенсорном компьютере (px),
  // отступ от кнопки 💋 (доля её диаметра), значок на рамке phone_stick_base (доля диаметра), свечение включённой (цвет, толщина — доля диаметра);
  // пульс свечения: прозрачность pulseMin…pulseMin + pulseAmp, pulseSpeed рад/с, ореол за краем — glowOut × glowW диаметра; эмодзи — emoji × значка
  TIPTOE_BTN: { phone: 64, desk: 56, gap: 0.1, icon: 0.62, glow: "#facc15", glowW: 0.09, pulseMin: 0.55, pulseAmp: 0.35, pulseSpeed: 4, glowOut: 0.6, emoji: 0.8 },
  STICK_ZONE: 0.55,          // доля ширины слева, где касание создаёт джойстик
  // SPEC-038: плашка «Готова новая версия» на главном экране: h — высота (телефон: CSS px, h × cpx), size / min — кегль, ширина не больше
  // maxW экрана; bg / ink — цвета (жёлтая бумажка); wait — сколько секунд ждать controllerchange после «обновить», потом всё равно перезагрузка
  UPDATE_NOTE: { h: 34, phoneH: 32, size: 17, phoneSize: 16, min: 12, maxW: 0.92, gap: 10, bg: "#fde047", ink: "#3d2b1f", wait: 3 },
  STICK_STACK_MAX: 5,        // SPEC-038: сколько пальцев стик одного игрока помнит (самый старый забывается; потерянный pointerup не копится)
  PHONE_STICK_R: 60,         // CSS px — радиус джойстика на телефоне
  // SPEC-041: 3D-повязка ниндзя как на картинке hat_ninja — чёрная повязка, красные хвостики короче (tail — их высота)
  HEADBAND_LOOK: { band: "#1b1b1f", tailColor: "#ef4444", tail: 0.16 },
  // SPEC-041: лямки комбинезона — дуга arc × π (было π: конец заходил за плащ сзади; спека: 0.55–0.6 π), segs — отрезков дуги
  STRAP_LOOK: { arc: 0.6, segs: 10 },
  // SPEC-041 (придумал Claude): картинка на карточке уровня — вид сверху на карту этого уровня: px — ширина холста карты без размера рисунка (тесты; высота 2:3), pxMin / pxMax — пределы ширины холста (ширина рисунка × масштаб экрана), cache —
  // сколько уровней держать, рамка бумаги (поле, радиус углов — доля меньшей стороны, контур, цвет), домики и босс — доля меньшей стороны
  // зоны, закрытый уровень — затемнение и замок (доля меньшей стороны); доля ширины карточки под картинку (компьютер / телефон) и строк строки уровня
  LEVEL_PREVIEW_LOOK: { px: 480, pxMin: 160, pxMax: 720, cache: 8, frame: 5, corner: 0.06, line: 3, paper: "#fffdf5", house: 0.9, boss: 1.15, dim: "rgba(255,255,255,.62)", lock: 0.42,
    deskFrac: 0.42, phoneFrac: 0.36, lines: 4 },
  // SPEC-041 (придумал Claude): страница «Улучшения» — картинка карточки × (было 1.0), искорки после покупки (сколько секунд, штук, размер
  // и радиус — доли картинки; spin — оборот за жизнь, r0 / rGrow — радиус в начале и прирост, squash — сплющивание, s0 / sShrink — размер,
  // star — запасная звёздочка), лента «Максимум» (ribbon_star; кегль надписи — доля высоты ленты, textW — доля её ширины под надпись; запасная плашка: цвет, скругление, контур; обводка букв; сдвиг), компьютер: верх, высота карточки, центр
  // картинки (размер s: рисуется ×1.2), название, кружки, строки эффекта, кнопка, «не хватает», строка «только игрокам» (px интерфейса)
  UPG_PAGE_LOOK: { pic: 1.6, phone: { name: 17, effect: 14, gapMax: 14 }, spark: { time: 0.8, n: 6, size: 0.3, radius: 0.55, spin: 2, r0: 0.55, rGrow: 0.6, squash: 0.85, s0: 1.1, sShrink: 0.4, star: 0.35 },
    ribbon: { text: 0.42, textW: 0.86, ink: "#3d2b1f", fill: "#fbbf24", corner: 0.3, plateLine: 3, minLine: 2, line: 0.2, dy: 1 },
    desk: { top: 92, h: 372, pic: 86, picY: 74, nameY: 138, nameSz: 22, dotsY: 186, dotR: 9, effY: 206, effSz: 19, effLines: 2, btnY: 284, btnH: 54, noY: 346, noteY: 488, noteSz: 17 } },
  PHONE_BTN_MIN: 44,         // CSS px — кнопка на телефоне не меньше
  PHONE_HEART_MIN: 9,        // CSS px — шаг облачек злости на телефоне не меньше (SPEC-022: сначала теснятся облачка, подпись — целиком)
  // SPEC-064 (Андрей, 2026-11-30): одна раскладка кнопок и карточек (ui/btnlayout.js, карточка — ui/paper.js). BTN: padX — поле у надписи с каждой стороны, gap — между соседними кнопками,
  // minDesk — самый мелкий кегль надписи на компьютере (на телефоне — PHONE_TEXT.main), minIcon — самая узкая кнопка только со значком на компьютере (на телефоне — PHONE_BTN_MIN); телефон: padX и gap в CSS px, компьютер — в UI px. CARD: border — линия бумаги, pad — поле внутри неё
  // (phonePad — на телефоне, CSS px; бумага минус линия минус pad — внутренняя коробка карточки, только в ней строки и кнопки).
  // SPEC-074 (Андрей, 2026-12-01: «один размер текста на всех кнопках, не зависящий от длины надписи»; значения придумал Claude из самых частых размеров прежних экранов): text — размер надписи кнопки по её роли, одна надпись в одну строку
  // и никогда мельче. main — главная кнопка экрана (Играть, Начать, Дальше), normal — остальные, small — значки-кнопки и узкие боковые (◀ ▶, язык), homePlay / homeSub — кнопки главного экрана. phone — CSS px, desk — UI px;
  // не влезло — экран целиком уменьшает все роли вместе по step (0.5 px: на телефоне CSS px), не ниже minDesk / PHONE_TEXT.main (это ошибка проверки раскладки: надпись сокращают)
  BTN: { padX: 12, gap: 8, minDesk: 14, minIcon: 44, step: 0.5,
    text: { main: { phone: 22, desk: 24 }, normal: { phone: 16, desk: 20 }, small: { phone: 15, desk: 16 }, homePlay: { phone: 26, desk: 34 }, homeSub: { phone: 20, desk: 26 } } },
  CARD: { border: 3, pad: 12, phonePad: 9 },
  PHONE_TEXT: { title: 24, main: 15, hint: 13, input: 16 },   // CSS px — самый мелкий текст на телефоне
  // SPEC-031 (Андрей: на маленьком экране текст истории мельче; числа — Claude): текст глав «Истории», подписи заставок, слова папы
  // в облачках и заголовок главы на телефоне — кегль × масштаб экрана min(ширина / ref[0], высота / ref[1]) (CSS px; 844×390 —
  // средний телефон лёжа), в пределах min…max; компьютер — ×1 (его холст и так растёт с окном)
  STORY_TEXT_SCALE: { ref: [844, 390], min: 0.72, max: 1.1 },
  // SPEC-032 AC 13 (Claude): the language screen — button width (share of the screen, at most maxW), height, gap, the glow ring of the highlighted button (width, colour, corner radius × button height);
  // the label is the `main` role (SPEC-074)
  LANG_SCREEN: { w: 0.34, maxW: 300, h: 76, gap: 22, ring: 5, glow: "#facc15", ringR: 0.4 },
  // SPEC-075 (the approved mock-up; the numbers are Claude's): the panel screens drawn on one card — Settings and the grown-ups screen (ui/panel.js, and the screens of SPEC-076 / 077 after them). UI px on a computer; `phone` — CSS px on a phone,
  // what it lists replaces the computer's number. title / head / line — the sizes of the title row, a box's heading and the small lines (headK: the height of a line of them, in sizes); minDesk / minHintDesk — the least on a computer; pad / r / outline —
  // a box's inner margin, corner and outline; gap — between the bands and between the boxes; iconTitle — the picture by the title; backW — the least width of the ◀ button; sp — between a picture and its text
  PANEL: { title: 34, head: 22, line: 16, minDesk: 12, minHintDesk: 11, pad: 16, r: 20, outline: 3, gap: 16, iconTitle: 40, backW: 140, headK: 1.3, sp: 8,
    phone: { title: 22, head: 16, line: 13, pad: 6, r: 14, outline: 2, gap: 8, iconTitle: 28, backW: 100 } },
  // SPEC-075: the Settings screen (ui/settings.js) and the grown-ups screen's boxes (ui/grownups-screen.js), what is theirs alone. name — a row's name; icon / iconBig — a row's picture, the crown and the key; nameW — a row's name column (computer only);
  // chipMax — the widest a chip gets; rowGap — the room between the Game box's rows (it grows up to three times that); tight — the least of it; spName — between a picture and a row's name; lineGap — the room above a small line; btnSp — above a box's button;
  // nowK — where the "Now: …" line sits in its height. game / full / grown — the boxes' colours (white, the yellow paper, white); grownups — the three boxes of board 3
  SETTINGS_LOOK: { name: 20, icon: 40, iconBig: 50, nameW: 100, chipMax: 136, rowGap: 10, tight: 2, spName: 6, lineGap: 4, btnSp: 6, nowK: 0.65,
    game: { bg: "#ffffff", ink: "#15803d" }, full: { bg: "#fff4c2", ink: "#b45309" }, grown: { bg: "#ffffff", ink: "#1d4ed8" },
    grownups: { device: { bg: "#ffffff", ink: "#1d4ed8" }, copies: { bg: "#ffffff", ink: "#15803d" }, erase: { bg: "#fff1f2", ink: "#b91c1c" } },
    phone: { name: 15, icon: 28, iconBig: 32, chipMax: 140, rowGap: 4 } },
  // SPEC-013 / SPEC-075: the ring of the keyboard and the gamepad round the button they stand on (ui/ring.js): colour, line width, corner (a share of the shorter side)
  RING_LOOK: { color: "#facc15", w: 4, r: 0.4 },
  // SPEC-062 AC 1 (Claude): the network panel of an online level (ui/netpanel.js, numbers: online/netstats.js) — refresh: seconds between two readings (twice a second); jitterWindow: seconds of snapshot
  // gaps the jitter looks over; font: CSS px (computer / phone); left / top: CSS px from the corner (top is under the ping badge); width: CSS px; bg / ink: colours; copiedFor: seconds "Copied" stays on the button
  NET_PANEL: { refresh: 0.5, jitterWindow: 2, font: 11, phoneFont: 10, left: 6, top: 44, phoneTop: 74, width: 190, phoneWidth: 164, bg: "rgba(20,30,25,.72)", ink: "#f8fafc", copiedFor: 1.5 },
  // SPEC-013 (придумал Claude, проверить с детьми): экраны онлайна (ui/online.js). Числа — UI px на компьютере и CSS px на телефоне (phone*). colMax — ширина колонки кнопок входа;
  // title / code / btn — кегли заголовка, большого кода комнаты и кнопок; entryH / joinH / fieldH — высоты кнопок и поля кода; card* — карточка ребёнка (зазор, обводка, цвета, доля
  // высоты под рисунок, радиус); toast — сколько секунд видна плашка («Ссылка скопирована»)
  ONLINE_UI: { updateW: 280, phoneUpdateW: 260, updateGap: 16, phoneUpdateGap: 8, barH: 22, phoneBarH: 16, tagPic: 1.25, tagGap: 0.25, emojiArt: 1.15, colMax: 420, title: 34, phoneTitle: 22, code: 54, phoneCode: 30, text: 20, phoneText: 15, entryH: 84, phoneEntryH: 58, joinH: 68, phoneJoinH: 50, fieldH: 64, phoneFieldH: 52,
    codeH: 66, phoneCodeH: 46, cardGap: 8, cardLine: 3, cardR: 14, card: "#fffdf5", cardOwner: "#fef3c7", cardYou: "#16a34a", cardBot: "#e2e8f0", ink: "#3d2b1f", soft: "#64748b", pill: "#ffffff", banner: "#fde68a",
    cardMinH: 88, preview: 0.9, toast: 2.2, kidSkin: "#cbd5e1", kidInk: "#1b1b1b",
    // the ping badge, the name row of the lobby, the smallest text on a computer (review fix: no numbers inline in ui/online.js)
    badgeW: 76, phoneBadgeW: 64, badgeH: 22, phoneBadgeH: 18, badgeSize: 14, badgeX: 6, badgeY: 10, phoneBadgeY: 52, badgePad: 8,
    pillH: 44, phonePillH: 40, minMainDesk: 12, minHintDesk: 11,
    // SPEC-050 AC 7: the card "{name} started the next level!" on the win screen of a friend (ui/online.js drawNextStarted): width (computer / phone, CSS px on a phone), margin to the screen edge, padding, gap,
    // corner radius, the text and the countdown (computer / phone), the buttons' height (computer / phone: not under the 44 CSS px button size)
    nextCard: { w: 520, phoneW: 520, margin: 16, gap: 10, r: 18, text: 28, phoneText: 20, count: 22, phoneCount: 16, btn: 56, phoneBtn: 46 },
    // SPEC-046: the host's map in the lobby (ui/online-map.js): level cells per row, the size of a world chip / a level cell (a phone one is never under the 44 CSS px button size), the share row
    cols: 10, stop: 56, phoneStop: 44, shareMax: 520, disabled: "#cbd5e1", toastW: 420, phoneToastW: 460,
    // SPEC-063 AC 8a: a kid's slot = a picture area on top and a name band below it (two lines at the slot's text size, never over the figure): pad (inside the card), gap (between the picture and the
    // band), lineK (a line's height in text sizes), picMin (the smallest picture area height), strip / phoneStrip (the width kept free beside the picture for the owner's ✕ Remove, computer / phone CSS px),
    // markPic (the crown and the bot badge: a part of the picture area's smaller side), markMin (their smallest size)
    slot: { pad: 4, gap: 2, lineK: 1.2, picMin: 24, strip: 36, phoneStrip: 44, markPic: 0.2, markMin: 14 },
    // SPEC-063: the two steps of the room (ui/online.js). bigCode / phoneBigCode: the room code on step 2 (the biggest thing on the screen), codeH / phoneCodeH its row; chipH / chipW: the small card of the level
    // (world picture, level number, coins share), hintRows: the grown-ups' line; rowGap / phoneRowGap between the rows; faces / phoneFaces: the friends' faces next to the main button of step 1 (the diameter),
    // faceOverlap (a part of the diameter), facesMax (the most shown); titleW: the step title's part of the top row; chipPic: the world picture's part of the chip's height; smallCode: the "Room ABCDE" line of step 1
    room: { bigCode: 62, phoneBigCode: 34, codeH: 76, phoneCodeH: 46, chipH: 46, phoneChipH: 40, chipW: 200, phoneChipW: 150, hintRows: 2, rowGap: 10, phoneRowGap: 4, faces: 34, phoneFaces: 30, faceOverlap: 0.25, facesMax: 4,
      titleW: 0.38, chipPic: 0.8, chipPad: 6, smallCode: 18, phoneSmallCode: 14 },
    // the host's map (ui/online-map.js): fractions of a chip / cell side s — corner radius r, icon font, "shut" fade, lock / gift mark (size, place), the ring (radius, pad), the cell's number (font, y, side pad), the lock and the stars (y), star spacing and radius; line CSS px; ref: the side the icon's nudge is measured against; SPEC-050: the boss face (place x / y of its centre, size) and the "done" stamp (size; same y, mirrored x) in the corners of a cell
    map: { r: 0.28, icon: 0.5, dim: 0.55, mark: 0.34, markAt: 0.74, ringR: 0.34, ringPad: 3, line: 3, num: 0.4, numY: 0.44, numPad: 8, lock: 0.26, lowY: 0.78, starDx: 0.26, starR: 0.11, titlePad: 8, titleBoost: 3, ink: "#000", ref: 44, markAtX: 0.14, markAtY: 0.14, markSize: 0.28, stampSize: 0.28 } },
  // SPEC-089: the camera of a kid's preview (three/previews.js) — its height, its distance and the height it looks at; the Progress portrait stands farther, so the cap has room above it
  CAM_PREVIEW_KID: { wardrobe: { y: 1.0, z: 3.2, lookY: 0.66 }, progress: { y: 1.0, z: 3.5, lookY: 0.78 } },
  // SPEC-063 AC 8b: the hero of a look as a picture in the lobby's slots (three/previews.js renderHeroPicture); SPEC-064: aspect (w / h) of the box the picture and the flat figure are drawn in (heroBox, centred), camera distance / look-at height frame the whole hero inside it: turn (the hero's y rotation, 0 = facing the viewer), arm / cape (the idle pose), camera height / distance / look-at height,
  // MSAA samples of the render target, the tallest a picture may be (px) — the slot's size × the screen's pixel ratio, never above this — and how many pictures one frame may make (all five slots of a room: the flat figure is
  // never seen first, so there is no flat → 3D swap to see; a render that fails keeps the flat figure and is tried again after retryMs ms)
  HERO_PIC: { aspect: 0.52, turn: 0, arm: 0.08, cape: 0.4, camY: 0.72, camZ: 4.3, lookY: 0.82, samples: 4, maxH: 256, perFrame: 5, retryMs: 3000 },
  BUBBLE_MIN: { phone: 8, desk: 9 },   // SPEC-032 AC 10 (придумал Claude): самый мелкий текст в облачках комикса — CSS px на телефоне, px на компьютере
  STORY_TEXT_MIN: 12,        // CSS px — самый мелкий текст глав, подписей заставок и облачков на телефоне (остальное — PHONE_TEXT)
  // SPEC-033: экран победы (заголовок и строка под ним не слипаются)
  WIN_NOTES_TWO: 0.8,                      // SPEC-046: two notes of a win (bonus worlds + an opened level) on a computer — each this part of the usual height
  WIN_GAP: 0.3,                            // зазор между заголовком и строкой под ним — доля кегля строки (не меньше 0,25; запас)
  WIN_STARS: { y: 138, r: 21, gap: 3 },    // ряд звёзд телефона, CSS px: центр по y от верха рамки, радиус, зазор от низа заголовка до верха звёзд
  LOSE_TITLE_DESK: { size: 58, min: 28, pad: 60 },   // SPEC-035: заголовок проигрыша на компьютере: кегль до size, самый мелкий min, запас pad от ширины листа (длинное имя папы мельчает)
  WIN_TITLE_DESK: { size: 30, min: 20 },   // заголовок на компьютере: кегль до size, самый мелкий min (мельче — две строки)
  // SPEC-033: запас ширины для подписи цены «Взять за 🪙 N» (шрифты CI и iPhone шире наших): не влезла — короче (priceLabel, text.js); компьютер и телефон
  PRICE_FIT_MARGIN: 1.15,
  // SPEC-033 AC 13: сек — «Да» в «Выйти из игры?» закрывает окно; не закрылось — игра сходит с защитной записи (следующее «Назад» выходит)
  BACK_CLOSE_WAIT: 0.6,
  // SPEC-031: картинка рядом с текстом (глава «Истории»; заставка на телефоне): текст не влез и самым мелким — картинка уже на step
  // доли ширины, но не уже min доли; заставка на компьютере (подпись под картинкой): картинка не ниже minH доли высоты
  STORY_PIC: { min: 0.4, step: 0.02, minH: 0.4 },
  PHONE_CHIP_FONT: 1.3,      // SPEC-029: кружок команды на телефоне — под метку шрифтом до 30 % шире (CI, iPhone)
  // карточки магазина на телефоне (SPEC-007 AC 10), CSS px: картинка (обычная, самая маленькая, насколько может вырасти),
  // ширина картинки в её высотах, радиус кружка «у вас», поля, промежуток, отступ кружка от картинки, поле текста сбоку; строк не больше
  // picBox — высота рамки картинки в её размерах (пластырь наискосок выше картинки), badgeMin — самый маленький кружок,
  // scan — шаг подбора размера картинки, eps — допуск сравнения (UI px)
  PHONE_SHOP: { pic: 30, picMin: 18, picGrow: 16, picW: 1.3, picBox: 1.1, badge: 11, badgeMin: 9, pad: 6, sp: 3, gap: 2, side: 5,
    nameLines: 2, descLines: 4, packLines: 2, shortLines: 1, haveLines: 2, noLines: 2, scan: 1, eps: 0.01,
    RESET_FIT: 1.15 },        // запас для надписи средней кнопки вкладки Персонажа (tabs.js: шрифты CI и iPhone шире наших)
  // SPEC-020: картинки из папки dir (их делает npm run assets из art/); экран загрузки ждёт их не дольше waitMs мс, остальные
  // появятся, когда догрузятся (до тех пор и при ошибке — рисунок кодом, как раньше). SPEC-040: не постоянную картинку (assets.json "resident": false)
  // отпускаем, когда её не рисовали releaseMs мс (проверка не чаще sweepMs)
  ART: { dir: "assets/", waitMs: 5000, releaseMs: 30000, sweepMs: 250, retryMs: 5000 },
  // SPEC-048: a screen change waits for its big pictures up to ART_WAIT s (the old screen stays drawn; then the new one shows with its fallback), a picture that comes late fades in over ART_FADE s
  ART_WAIT: 0.6, ART_FADE: 0.15,
  // SPEC-048: how many frames the recorder (__bb.recordFrames) keeps
  ART_LOG_MAX: 2000,
  // SPEC-048 AC 7: the anger plate on a computer: padDesk — the padding left of its text and right of the last heart cloud (px), minName — the shortest the name is cut to,
  // gapNext — the gap to the timer's plate; chipW — one chip of the team plate (px); phoneStep — how much the phone's hearts (or the plate's padding, both sides alike) come closer per try (CSS px), phonePadMin — the least that padding gets, phoneHeartFloor — how close (× PHONE_HEART_MIN) the hearts may get before the name is cut
  HUD_PLATE: { padDesk: 8, minName: 20, gapNext: 6, chipW: 32, phoneStep: 0.5, phonePadMin: 5, phoneHeartFloor: 0.75 },
  // SPEC-092: UI_DPR_CAP — the 2D layer (menus, texts, pictures, HUD) is drawn at min(devicePixelRatio, this) at every tier; only the 3D renderer takes dprCap from the tier
  UI_DPR_CAP: 3,
  // SPEC-040 AC 6 / 7 (RR-43, D-4, D-17): quality tiers. high = the picture as it was; medium = a lower pixel ratio, a 1024 shadow map, three
  // quarters of the background decor; low (D-4: keeps the outlines and the hatching) = pixel ratio 1, no MSAA, no paper grain, a 512
  // shadow map — one pass that stays a shadow of the right shape — and half the background decor (a seeded, positional thinning: the same decor on every
  // device of the tier; only what is outside the fence). SPEC-069: every tier uses the soft (PCF) shadow type — the type is part of every shader, so a step
  // down in play changes only the map size (a new target on the next frame), never a program. dprCap: a number, or { desktop, touch }. probe: at start the home scene is drawn
  // 'frames' times at the high tier (the first 'skip' compile the shaders), 'maxMs' at most, the median ms per frame (the GPU waited for)
  // picks the tier: ≤ highMs high, else medium — never low (SPEC-075 AC 12; low is a step-down in play or a hand choice). A medium answer is probed once more (SPEC-075 AC 13) after retryIdleS seconds of the home screen (the page load and the shader compiling are over) and the better of the two wins (high 10 ms keeps a 60 fps phone's frame under the iPhone 8 row of D-17,
  // p95 ≤ 25 ms). stepDown: in auto mode,
  // in play, the p95 frame time of the last windowS seconds (≥ minFrames frames; a frame over ignoreMs is a hitch, not counted) over p95Ms
  // (D-17: the loosest row, the low-end Android's p95 ≤ 45 ms) for afterS seconds drops one tier; never up during a run.
  // SPEC-095: a window with a share over slowShare of its frames over slowMs, and a share over slowShare of fast ones, counts as over too (a phone flipping between
  // 60 and 30 fps has a p95 of 33 ms and never reached 45); a steady 30 fps is a capped device and does not.
  // SPEC-095: shadow is { desktop, touch } like dprCap — the shadow map's size; touch 0 = no shadow map at all (the renderer is made without one, decided once at the
  // start, so it is the same at every tier; the characters stand on blob shadows, BLOB_LOOK).
  QUALITY: {
    high:   { dprCap: { desktop: 2, touch: 1.5 }, msaa: true,  shadow: { desktop: 2048, touch: 0 }, grain: true,  decor: 1 },
    medium: { dprCap: 1.5,                         msaa: true,  shadow: { desktop: 1024, touch: 0 }, grain: true,  decor: 0.75 },
    low:    { dprCap: 1,                           msaa: false, shadow: { desktop: 512,  touch: 0 }, grain: false, decor: 0.5 },
    touchStart: "medium",   // SPEC-097: the tier auto starts at on a touch device, with no probe (there high and medium differ only in the decor)
    probe: { frames: 8, skip: 2, maxMs: 600, highMs: 10, retryIdleS: 1, retryHitchMs: 500 },
    stepDown: { p95Ms: 45, afterS: 5, windowS: 3, minFrames: 20, ignoreMs: 500, slowMs: 25, slowShare: 0.25 }
  },
  // SPEC-020: бумажный вид экранов с картинками: высота логотипа на главном экране (компьютер UI px / телефон CSS px); кусок страницы
  // тетради menu_bg (доли x, y, ширины, высоты) — бумага панелей; скотч на углах панели (ширина, высота в UI px компьютера, цвет,
  // контур); углы бумажных кнопок (доля меньшей стороны кнопки), цвет «выключенной» кнопки (серая бумага), сколько листов бумаги
  // держать в кэше; листы паузы / победы / проигрыша на компьютере [ширина, верх, высота]; остановки карты: картинка к кружку, светящаяся «текущая» крупнее,
  // штамп «Пройдено» (доля остановки); цвет дорожки (синяя ручка); плашка монеток coin_badge: доля картинки слева (монетка) и справа.
  // В игре: облачко-сердечко Большого (к шагу сердечек), значки HUD (к высоте кнопки), джойстик (прозрачность основания, радиус шарика UI px); частицы-картинки (сердечко, искорка, пыль — доля клетки на экране);
  // взрыв под всплывающей надписью (ширина к надписи, высота к кеглю); ink — цвета надписей экранов победы и проигрыша на бумаге
  // (текст, «да», «нет», монетки, минус, черта итога). Надписи label(): заливка темнее darkInk (яркость 0..1) — не тёмная обводка OUT
  // (тёмное на тёмном — пятно), а тонкий светлый ореол halo толщиной haloW кегля (на светлой плашке его не видно)
  PAPER: { logoH: 132, phoneLogoH: 92, sheet: [0.3, 0.22, 0.45, 0.55], tapeW: 64, tapeH: 20, tape: "rgba(255,255,255,.62)", tapeLine: "rgba(120,120,120,.45)",
    insetCover: 0.5,   // SPEC-074 AC 6: край наклейки — первый столбец (строка), где она нарисована хотя бы в этой доле строк (столбцов) средней трети; не самый выступающий штрих и не уголок ленты (inset.js)
    insetAlpha: 128,   // SPEC-032 AC 6: пиксель с непрозрачностью больше этой (0–255) — уже нарисованная наклейка (artInset)
    btnCorner: 0.34, offBtn: "#a3a3a3", cache: 3, heart: 1.3, hudIcon: 1.12, stickBase: 0.9, knob: 24,
    ink: { text: "#2e2116", good: "#15803d", off: "#64748b", gold: "#b45309", bad: "#b91c1c", line: "rgba(61,43,31,.45)" },
    fxHeart: 0.55, fxStar: 0.45, fxDust: 0.6, fxConfetti: 0.45, popBurst: 1.7, popH: 2.4, winBox: [800, 34, 500], loseBox: [780, 160, 290], pauseBox: [700, 190, 220], stop: 1.12, glow: 1.25, stamp: 0.62, pen: "rgba(40,60,160,.85)", coinLeft: 0.36, coinRight: 0.08,
    darkInk: 0.35, halo: "rgba(255,250,235,.9)", haloW: 0.12,
    emojiArt: 1.15, iconOnly: 0.78,   // SPEC-027: картинка вместо эмодзи в надписи (× размера шрифта, не шире места эмодзи); значок на кнопке без надписи (× высоты)
    arrow: { h: 0.7, w: 0.87 } },     // SPEC-091: ▶ ◀ as a triangle: its height × the font size, its width × its height (never wider than the glyph's place)
  // SPEC-021: 3D как рисунок фломастером. Контур 3D (свой цвет — OUT остаётся у 2D): цвет, во сколько раз толще, чем просила
  // деталь (до SPEC-021 — 1), дрожание толщины по осям (± доля) и сдвиг оболочки (± доля толщины: одна сторона линии толще), зерно
  OUTLINE_LOOK: { color: "#1b1b1b", k: 2, wobble: 0.22, shift: 0.35, seed: 21 },
  OUTLINE_WOBBLE: true,      // SPEC-021: контур чуть неровный (false — ровный, ровно k × толщину)
  // SPEC-021: заливка — два тона (тень / свет, доля яркости солнца), свет неба; тень от солнца: насколько тёмная (0…1) и размытие
  TOON_LOOK: { tones: [150, 255], sky: 1.15, shadow: 0.5, shadowRadius: 3 },
  // SPEC-095: the soft round shadow under a character where there is no shadow map (touch devices): its radius in cells for a Little One / the Big One
  // (a boss × BOSS_SCALE), the height above the ground (a hair above it, below the rings), how far it sits off the character, to the right and toward the viewer (dx, dz in cells: a top-down view would hide a blob right under the feet), how fast it shrinks as the character rises (radius ÷ (1 + rise × k)),
  // its darkest alpha and colour (cool dark, so it still shows on the snow), the radial texture's size px, how much of the radius is the soft edge,
  // item = the radius (cells) of the blob under a pickup or a bonus star, max = the most blobs at once (kids, Dad, pickups and stars on screen, with room to spare)
  BLOB_LOOK: { little: 1.0, big: 1.7, y: 0.022, dx: 0.15, dz: 0.25, shrink: 0.8, alpha: 0.55, color: "#2b2a3a", tex: 64, soft: 0.5, item: 0.34, max: 48 },
  PAPER_GRAIN: true,         // SPEC-021: бумажное зерно поверх 3D (false — без него; тест скорости его выключает)
  PAPER_GRAIN_PHONE: false,  // SPEC-021: и на телефоне (по умолчанию нет: на телефоне оно стоило ~+4 % кадра сверх бюджета AC 10)
  // SPEC-021: бумажное зерно (умножение): прозрачность, размер плитки px, зерно случайности, светлый и тёмный тон бумаги,
  // волокна (сколько, длина px), пятна (сколько, радиус px)
  PAPER_GRAIN_LOOK: { alpha: 0.08, size: 256, seed: 7, light: [255, 250, 238], dark: [105, 90, 70], fibers: 110, fiberLen: 14, blots: 22, blotR: 26 },
  // SPEC-021: штрихи фломастера по земле (px мира): наклон °, шаг между рядами, толщина, длина штриха [от, до], пропуск между
  // штрихами [от, до], изгиб, прозрачности (по пути на каждую); травинки, крапинки асфальта, точки песка, синие тени на снегу,
  // меловые рисунки — сколько на карту; зерно случайности (+ номер уровня)
  GROUND_LOOK: { angle: 38, gap: 6, width: 3.2, len: [16, 64], skip: [2, 22], wobble: 3, alpha: [0.16, 0.28], tufts: 70, specks: 700, dots: 650,
    drifts: 34, chalk: 9, seed: 2111,
    // рисунки: травинка (прозрачность, толщина, размер от + разброс), песок (тёмные / светлые точки), сугробы (прозрачность, толщина,
    // длина от + разброс, высота волны от + разброс), снежинки, крапинки улиц / двора [тёмные, светлые], мел (прозрачность, толщина,
    // размер звёздочки / сердечка / спирали от + разброс)
    doodle: { tuftA: 0.55, tuftW: 1.6, tuft: [4, 3], sandA: [0.45, 0.7], driftA: 0.5, driftW: 5, drift: [40, 70, 4, 5], snowA: 0.6,
      streetA: [0.6, 0.5], yardA: [0.55, 0.55], chalkA: 0.7, chalkW: 1.8, chalkS: [7, 5] } },
  // SPEC-021: полы домиков [заливка, доски] (деревянный — у маленьких, тёмный — у Большого); зелёный свет пола безопасного дома
  FLOOR_LOOK: { wood: ["#f3d9a4", "#e0bf82"], dark: ["#d8a7a2", "#c48f8a"] },
  SAFE_GLOW: { color: "#4ade80", alpha: 0.25 },
  // SPEC-042: the world tricks' 3D pieces (three/tricks3d.js): puddle colours and height; a sprinkler's head, the ring of its reach, the spray (wet ground, drops: count, size, speed, height, reach as a share of the radius) and the drip warning (drops, speed)
  // SPEC-042 AC 11 / 13: the "New here!" card — the panels of the tip sheets (fractions [x, y, w, h] of art/40 as assets/tips_main: Park, Field, City, School; of art/41 cropped to
  // its top half as assets/tips_bonus: Beach, Winter; measured on the pictures), the frame and corner of the picture, its height / width, its share of the card
  // (computer / phone), the icon box (share of the button height) and the fallback's icon (share of the picture), lines per text at most
  TIP_LOOK: { panels: { tips_main: [[0.0258, 0.0346, 0.4642, 0.4542], [0.5108, 0.0346, 0.4625, 0.4542], [0.0258, 0.5156, 0.4642, 0.4554], [0.5108, 0.5156, 0.4625, 0.4554]],
      tips_bonus: [[0.0112, 0.029, 0.4784, 0.94], [0.5103, 0.029, 0.4793, 0.94]] },
    frame: 5, corner: 0.05, ratio: 0.73, deskFrac: 0.5, phoneFrac: 0.44, iconBox: 0.8, iconFrac: 0.34, lines: 6 },
  // SPEC-042: the school bell's HUD: the bell's colours, the plates (warning / ring) and the ink of "Freeze!", the swing (rad) and its speed (rad/s) in the warning and in the ring, the banner's time and fade (s)
  BELL_LOOK: { gold: "#facc15", clapper: "#b45309", plateWarn: "rgba(255,244,200,.92)", plateRing: "rgba(255,214,230,.95)", inkRing: "#d6336c", warnSwing: 0.35, warnHz: 34, ringSwing: 0.42, ringHz: 16, freezeTime: 1.8, freezeFade: 0.3, freezePlate: "rgba(255,250,235,.95)", freezeInk: "#ff6fa8" },
  // SPEC-043: the world items' 3D: the size of the items (scale), the colours of each (football, cupcake, paper plane, watermelon slice, snowball pile) and how they fly —
  // the football: height, hop (height, rad/s) and roll (rad/s); the plane: height, bob (height, rad/s), bank (rad, rad/s) and pitch; the snowball: height, arc and spin (rad/s about
  // two axes) — and how Dad looks under them: the ice tint (emissive colour, strength), the shiver of the whole rig (rad, rad/s), the arms (forward angle, sideways angle) while
  // he eats and while he is frozen, the head up for the plane, the cupcake held in his hands (height, forward, size) and the chewing nod (rad, rad/s)
  WORLD_ITEM_LOOK: { scale: 1.6, football: { ball: "#ffffff", patch: "#1f2937", y: 0.2, hop: 0.05, hopSpeed: 18, roll: 29.4 }, cupcake: { cup: "#c084fc", icing: "#fbcfe8", icing2: "#f9a8d4", cherry: "#ef4444" },
    plane: { paper: "#ffffff", fold: "#93c5fd", alt: 0.9, bob: 0.05, bobSpeed: 6, bank: 0.35, bankSpeed: 5, pitch: -0.12 }, melon: { rind: "#16a34a", rindIn: "#bbf7d0", flesh: "#f43f5e", seed: "#1f2937" },
    snow: { snow: "#ffffff", shade: "#bfdbfe", y: 0.3, arc: 0.4, spin: [9, 7] }, ice: "#38bdf8", iceK: 0.8, shiver: 0.04, shiverSpeed: 60, eatArms: [-1.2, 0.3], freezeArms: [-0.9, 0.5], watchHead: -0.25,
    held: { y: 1.55, z: 0.8, s: 1.9 }, chew: 0.12, chewSpeed: 14 },
  TRICK_LOOK: { wetSand: "#e0bd78", wetEdge: "#c79a52", water: "#35c6d4", waterAlpha: 0.5, foam: "#ffffff", print: "#8da2c4", printFaded: "#f2f7ff", printY: 0.034, printSize: 1, printLen: 0.25, printWide: 0.14, printSide: 0.1, puddle: "#9fe0f8", puddleRim: "#4cc9f0", puddleShine: "#e6f8ff", puddleY: 0.03, sprayRing: "#c4ecff", headBase: "#8b95a7", headStem: "#b8c0cc", headNozzle: "#38bdf8",
    sprayWet: "#4cc9f0", sprayWetAlpha: 0.32, sprayDrop: "#8fe3ff", dropN: 72, dropSize: 0.14, dropSpeed: 0.9, dropH: 1.3, reach: 0.96, dripN: 6, dripSpeed: 1.6,
    // the ice-cream truck (City): body, cabin, stripe, roof, window, wheel, cone and scoop colours; the turn follows the way it points at this share per frame; the bounce while it drives (height, speed)
    truck: { body: "#fff4e0", cabin: "#ff9ec4", stripe: "#ff7fb0", roof: "#9bdcfb", window: "#bae6fd", wheel: "#374151", cone: "#f5c26b", scoop: "#ff8fb1", turn: 0.22, bob: 0.025, bobSpeed: 9 } },
  // SPEC-036: пока упавшему помогают, его таймер «домой» стоит (решение детей) — как это выглядит (Claude): круг таймера в зелёном цвете
  // спасения вместо красного (и не мигает белым), цифра светло-зелёная, вокруг него мягкий зелёный ореол — радиальный градиент с прозрачным центром, чтобы не закрывать
  // ребёнка (стопы glow, от радиуса glowIn до glowOut UI px, пик на доле glowPeak; прозрачность glowA ± glowPulse, glowSpeed рад/с); кружок команды зелёный с тёмной цифрой
  HELPED_LOOK: { ring: "#4ade80", num: "#bbf7d0", glow: ["rgba(74,222,128,0)", "rgba(74,222,128,0.75)", "rgba(74,222,128,0)"], glowIn: 30, glowOut: 56, glowPeak: 0.35, glowA: 0.85, glowPulse: 0.15, glowSpeed: 6, chip: "#4ade80", chipInk: "#14532d" },
  // SPEC-021: конус взгляда Большого: смотрит / гонится / спокоен — цвет и прозрачность (до SPEC-021 жёлтый был #fff05a)
  CONE_LOOK: { look: "#ffd92e", lookA: 0.42, chase: "#ff4632", chaseA: 0.34, calm: "#d4dcff", calmA: 0.22 },
  // SPEC-021: маленькие как в art/6_personas — голова больше (масштаб группы головы: причёски и шапки растут с ней) и её высота;
  // глаза-точки (доля радиуса головы), румянец (цвет, доля радиуса), улыбка (радиус и толщина, доли радиуса); над центром головы
  // до верха шапки (единицы головы, для имени — nameTagH), запас пузыря-щита над головой (единицы модели)
  // SPEC-022: настроение папы (bigMood: по доле злости) — цвет лица и картинки над головой (точка m.anchors.top): злой — красный,
  // пар с двух сторон и тёмное облачко; средний — оранжево-розовый, пар с одной стороны; добреет — розовый, сердечки вместо пара.
  // Размеры и сдвиги — в клетках на экране (по точке над головой); cloudBoss — облачко самого злого папы (самое большое);
  // puff — как часто пар «пыхает» (раз в сек), bob — покачивание сердечек (клеток)
  MOOD_LOOK: { face: { angry: "#e8453c", mid: "#f39b7d", kind: "#f6a3be" }, steam: 1.0, steamX: 0.85, steamY: 0.55, cloud: 1.15, cloudY: 0.15,
    cloudBoss: 1.7, hearts: 0.95, heartsY: 0.1, puff: 1.6, bob: 0.08,
    wave: 2.5, waveAmp: 0.35, waveSpeed: 9 },   // подобрел и идёт домой: рука вверх (рад), машет ± waveAmp с частотой waveSpeed
  KID_LOOK: { head: 1.25, headY: 1.04, eye: 0.11, cheek: "#ff8aa5", cheekR: 0.16, smile: 0.15, smileW: 0.035, tagTop: 0.42, bubblePad: 0.1 },
  // SPEC-078: the picture of every accessory on a kid and on each of Dad's looks (renderExtrasSheet): the turn of the model (rad), the camera of a kid and of Dad (height, distance, the height it looks at), the label column, colours, label size
  EXTRAS_SHEET_LOOK: { turn: 0.35, kid: { y: 1.0, z: 2.45, look: 0.98 }, dad: { y: 2.3, z: 4.4, look: 2.15 }, labelW: 80, bg: "#bfe8a0", ink: "#1f2937", font: 14, pad: 4, labelX: 8 },
  // SPEC-078: the paper disc of an accessory until its sprite is in: the colour of each slot (its look is the sticker's: FINDS_LOOK)
  EXTRA_LOOK: { extra: "#f9a8d4", dadExtra: "#93c5fd" },
  // SPEC-078: the mini cupcake of a kid (head-local model units): it leans out at `angle` rad from the top of the head, its base `bare` from the head's centre with no hat and `dome` with a hat that has a dome (so it sits beside the hat, not inside it)
  KID_EXTRA_LOOK: { cupcake: { angle: 0.7, bare: 0.28, dome: { beanie: 0.315, viking: 0.315, pirate: 0.3, cap: 0.31 } } },
  // SPEC-078: where Dad's accessories sit, per look of the Big One (BIG_SKINS ids; `base` under all of them, a look overrides keys): top — y of the top of the head (where a hat stands), band — the head's half-width `rx` and half-depth `rz` at height `y` (sweatband),
  // ears — half-width at the ears (earmuffs, and their band's reach), hat — scale of the hats (the bear's ears leave less room), lei — the flower necklace on the torso (y, how far the front dips, flowers)
  DAD_EXTRA_LOOK: { base: { top: 0.5, band: { y: 0.36, rx: 0.385, rz: 0.385 }, ears: 0.5, hat: 1, lei: { y: 0.52, dip: 0.15, n: 12 } },
    classic: {}, ogre: {}, dad: {},
    robot: { top: 0.42, band: { y: 0.32, rx: 0.47, rz: 0.43 }, ears: 0.46 },
    captain: { top: 0.8, band: { y: 0.33, rx: 0.4, rz: 0.4 } },
    bear: { hat: 0.8 } },
  // SPEC-021: домики (art/15_houses). У домика маленьких крыша, пока не погасла, светится зелёным (glow, сила glowK) — как пол
  // безопасного дома: его всегда видно. Крыша: высота конька, свес, боковые скаты темнее (доля цвета), сугробиков на крыше (Зима);
  // прозрачность «кто-то внутри», ниже какой не рисуется совсем, за сколько сек гаснет / проявляется,
  // на сколько клеток рамка «внутри» шире к дальней стороне (крыша не прячет стоящих за домом) и рядом для игрока.
  // kid — домик маленьких: крыша, труба, двери (створки снаружи), сердечко, цветы. big — грязный домик папы: крыша (кривизна, рад),
  // заплатки, труба, пятна грязи (сколько на стену), бельё, мусорный бак и мусор, «вонючие» линии, коробки пиццы, игрушки, грязь на земле
  HOUSE_LOOK: { roofH: 1.3, eave: 0.2, side: 0.72, snowN: 9, faded: 0.1, hide: 0.13, fade: 0.25, behind: 1.5, near: 1.5,
    kid: { glow: "#4ade80", glowK: 0.35, roof: "#3f86d1", plank: "#2f6db0", planks: 7, chimney: "#9fd3f5", door: "#4a90d9", leafW: 0.9, leafH: 0.66, heart: "#ff7eb3", heartS: 0.11, heartY: 0.42, mat: 0.22, flowers: ["#f472b6", "#facc15", "#ffffff", "#c084fc"], flowerN: 6, leaf: "#3f8a24" },
    big: { roof: "#7b5b49", crook: 0.08, patches: ["#8fa3b8", "#5e4434", "#9a8a62"], stitch: "#2b1d14", chimney: "#b5483a", mud: "#6b4a2b", stains: 4, sock: "#e5e7eb", sockToe: "#9ca3af",
      shirt: "#cbd5e1", line: "#5b4636", bin: "#8a939b", trash: ["#65a30d", "#a16207", "#64748b", "#f59e0b", "#ef4444"], stink: "#6f9a45", stinkN: 3,
      pizza: "#e8c48f", pizzaTop: "#f97316", toyCar: "#3b82f6", tyre: "#1f2937", bone: "#f5f5f4", ground: "rgba(107,74,43,.55)", groundN: 26 },
    // SPEC-044: дома каждого мира — kids / dad = { build: имя строителя в houses.js, …числа поверх kid / big выше }; roof — цвет крыши, roofSide — цвет её боков (плоская
    // крыша), roofShade — во сколько раз боковые скаты темнее (крыша-вальма); wall — [стена, верх] стен дома в этом мире; остальное — цвета деталей и размеры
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
  // SPEC-044: только для тестов — какие дома строятся, у каждого: "world" (дом мира из HOUSE_LOOK), "classic" (старый дом SPEC-021) или "none" (без дома):
  // тест вызовов отрисовки (tests/houses.spec.js) строит один и тот же уровень каждым способом
  HOUSE_STYLE: { kids: "world", dad: "world" },
  // SPEC-021: штриховка стен и крыш на теневой стороне (единицы 3D): штрихов на единицу, толщина штриха (доля шага), насколько темнее;
  // грани, к солнцу повёрнутые меньше side (cos), штрихуются — бока стен; повёрнутые к солнцу (0…side) — светлее (доля lit)
  HATCH_LOOK: { freq: 3, width: 0.32, dark: 0.3, side: 0.45, lit: 0.6 },
  // SPEC-017: как выглядят меню (главный экран, вкладка «Гардероб», карта уровней) — цвета и размеры в одном месте, под будущие рисунки.
  // Цвета: карточка экрана и её контур, название, плашки (фон, контур, текст), закрытый бонус (текст, вуаль картинки), кнопки Играть
  // (SPEC-026: зелёная и без картинок) / История (storyBtn, розовая; story ниже — размеры экрана истории) / Персонаж (shop),
  // значки языка и звука, кнопка «назад»; кнопки: стрелки (nav), «Готово» (ok), «2 игрока» (alt), вкладка выбрана / нет, тип уровня,
  // затемнение под карточкой, белые панели, «Друзья» и их заголовок, 🎲, сброс (обычный / «точно?»), подсказки, замок цены, тексты
  // помельче, имя Большого. frame — карточка экрана меню на компьютере (ширина, верх, высота, скругление, поля, промежуток, высота кнопок,
  // SPEC-026: ширина ряда вкладок персонажа — до монеток).
  // home — компьютер (UI px; SPEC-026: название и три кнопки столбиком по центру): карточка без картинки фона (ширина, верх, высота,
  // скругление), кегль названия без картинки логотипа, поле плашек (карта), промежуток значков, колонка кнопок (доля ширины экрана не
  // больше, ширина), поля сверху и снизу, логотип не шире logoW колонки и logoBand ширины экрана (и на телефоне: середина экрана — AC 7), от логотипа до кнопок, между кнопками, Играть (высота, кегль), История и Персонаж (высота,
  // кегль), значки (ширина звука и языка, высота, кегль, отступ от края).
  // phoneHome — телефон (CSS px; SPEC-026 — та же раскладка): доля и предел ширины колонки кнопок, кегль названия без логотипа, поле
  // плашек (карта), от логотипа до кнопок, самый низкий логотип, Играть и остальные (высота, кегль), ширина значка языка.
  // wardrobe — вкладка «Гардероб»: окошко превью на телефоне, низ колонок и ряд кнопок на компьютере (UI px).
  // map — карта уровней: столбцов остановок (ряды змейкой), размер остановки (компьютер UI px / телефон CSS px), во сколько раз
  // больше остановка босса (уровень 20), доля высоты остановки под звёзды, высота вкладок (компьютер), ширина «◀ Главная» и монеток,
  // высота строки заголовка; подпрыгивание следующего уровня (CSS px, скорость), сдвиг пальца для смены мира (CSS px), сколько сек
  // видна подсказка, строк в ней не больше (длинная не влезла в строку заголовка), шаг строк и поля сверху+снизу в кеглях; точки дорожки (толщина, штрих, промежуток, цвет), цвета остановок (открыта, следующая, закрыта, кольцо выбора,
  // плашка «Босс», штамп «Пройдено»), рисунки фона (сколько, прозрачность); ширина карточки уровня (компьютер UI px / телефон CSS px;
  // высота — по тексту; поля, скругление, радиус звёзд, высота кнопок); скругление страницы, кольцо выбора (отступ, толщина), самый мелкий
  // текст плашки «Босс», размер рисунков фона (от, + до) и их цвета (doodle). story — экран истории: доля ширины под картинку, кегль
  // текста главы и строк правил (компьютер / телефон), точка-глава внизу (радиус), цвета бумаги, карандаша и сердечка заглушки,
  // ширина «◀ назад» на компьютере, место под значок правила.
  // SPEC-020: цвета play / ok / storyBtn / shop / back / icon / nav / dice (и map.ring, PAPER.offBtn) — ещё и роли кнопок: по цвету
  // выбирается бумажная кнопка (PAPER_BTN у загрузчика картинок: зелёная, розовая, оранжевая, серая); новый цвет — рисунок кодом
  MENU_LOOK: { card: "rgba(255,250,235,.96)", cardLine: 5, title: "#ffcf33", pill: "#ffffff", badge: "#f6f0e1", blue: "#3b82f6", pillLine: 3, ink: "#3d2b1f",
    locked: "#e5e7eb", lockedInk: "#64748b", lockedVeil: "rgba(226,232,240,.7)", play: "#16a34a", storyBtn: "#ec4899", shop: "#f59e0b", icon: "#cbd5e1", back: "#64748b",
    nav: "#94a3b8", ok: "#22c55e", alt: "#22c55e", tabOn: "#f59e0b", tabOff: "#cbd5e1", type: "#7c3aed", dim: "rgba(20,30,25,.45)", panel: "#ffffff",
    friends: "#a78bfa", friendsTitle: "#8b5cf6", dice: "#fbbf24", note: "#64748b", lockNote: "#b45309", soft: "#475569", bigInk: "#9b2c3a",
    frame: { w: 880, y: 26, h: 590, r: 30, B: 50, edge: 20, coinsW: 96 },   // SPEC-074: на компьютере вкладки магазина берут всё место в верхней строке рамки: от edge слева до плашки монеток (coinsW) у правого edge
    tabRow: { y: 41, h: 46 },   // SPEC-089: the Character screen's tab row on a computer (UI px): its top and height — the page under it (Progress, Album) starts a button gap below
    home: { w: 660, y: 40, h: 560, r: 30, titleSize: 54, pad: 14, gap: 12, col: 0.4, colW: 320, top: 24, logoGap: 26, btnGap: 14, logoW: 1.4, logoBand: 0.5,
      playH: 84, subH: 62, iconW: 56, langW: 100, musicIcon: { glyph: 0.62, line: 0.09, lineMin: 3, ink: "#dc2626", x0: 0.2, y0: 0.84, x1: 0.8, y1: 0.16, disc: 1.05, discLine: 0.045, discLineMin: 1.5, noteK: 0.8 }, iconH: 44, iconPad: 16,
      btnIconGap: 0.3, btnIcon: 0.77, btnLabelGap: 0.1 },   // SPEC-032 AC 6 (придумал Claude): значок — от видимого левого края нарисованной кнопки на btnIconGap × её высоты, размер btnIcon × её высоты; надпись — не ближе btnLabelGap × высоты к значку; btnPad — поля надписи (px; телефон — cpx)
    phoneHome: { col: 0.4, colMax: 300, titleSize: 30, pad: 12, logoGap: 10, logoMin: 56, playH: 64, subH: 52, langW: 82 },
    // SPEC-078: the computer's five rows — the 3D window is deskPanelH tall (UI px), the rows start at rowTop, a row is rowPitch tall, the plate that says what earns a locked accessory is plateH tall (instead of the name label); on a phone the Big One's 3D window is bigK of the square
    wardrobe: { preview: 110, colBottom: 548, rowY: 554, rowH: 46, deskPanelH: 110, plateH: 44, rowTop: 310, rowPitch: 46, bigK: 0.8,
      plate: { fill: "#f8fafc", line: 3, radius: 12, pad: 4, size: 13, min: 11, rows: 6 } },
    // SPEC-026: страница «Прогресс» персонажа (раскладка — Claude, проверить с детьми). Компьютер (UI px): верх и низ страницы (под вкладками,
    // над рядом «Готово»), ширина левой колонки (вид игрока и имя), промежуток колонок, доля остального под таблицу миров, окошко 3D-вида,
    // высоты: имя, строка итога (звёзды, миры), строка мира, заголовок, клетка вещи / улучшения; кегли: текст, заголовок; самый мелкий
    // текст, доля названия мира в строке (только компьютер); SPEC-089: верх страницы — под рядом вкладок (tabRow) и промежуток кнопок, frame — поле карточки с видом вокруг окошка и имени; phone — то же на телефоне (CSS px; без верха и низа — под полосой вкладок)
    progress: { bottom: 528, left: 192, gap: 12, mid: 0.595, pv: 190, frame: 4, nameH: 32, sumH: 34, rowH: 46, titleH: 30, cellH: 46, text: 19, title: 19, min: 12, name: 0.36,
      phone: { left: 108, gap: 8, mid: 0.5, pv: 104, frame: 4, nameH: 24, sumH: 24, rowH: 30, titleH: 17, cellH: 27, text: 15, title: 15 } },
    map: { cols: 5, stop: 62, phoneStop: 46, boss: 1.22, starRow: 0.3, tabH: 52, backW: 140, coinsW: 150, phoneCoins: 88, titleH: 38, phoneTitleH: 30,
      bounce: 4, bounceSpeed: 5, swipe: 50, toastTime: 2.5, toastRows: 2, toastLine: 1.1, toastPadY: 0.3, dotW: 4, dash: 2, dashGap: 9, path: "rgba(255,255,255,.9)", pageR: 18, ringPad: 5, ringW: 4, badgeMin: 11,
      open: "#ffffff", next: "#fde047", closed: "#cbd5e1", ring: "#ff6fa8", badge: "#ef4444", badgeInk: "#ffffff", done: "#15803d", doneBg: "#dcfce7", toastBg: "#334155", toastInk: "#ffffff", openedBg: "#fde047", openedInk: "#831843", openedTime: 3.5,
      doodles: 9, doodleAlpha: 0.55, doodleSize: 44, doodleGrow: 22, cardW: 700, phoneCardW: 640, cardR: 22, cardStar: 10, cardB: 44, cardBtn: 56,
      doodle: { trunk: "#8b5a2b", ball: "#ffffff", window: "#bae6fd", flag: "#ef4444", palm: "#a0703f", leaf: "#16a34a", snow: "#ffffff", road: "#6b7280" },
      // SPEC-050 AC 1: the two houses of each world's map picture (18_map_bg_*) that no stop or stars may cover — the kids' house at the bottom left, Dad's at the top right — as
      // [x0, y0, x1, y1] fractions of the PICTURE (bg = its size in px; the page shows it covered, so a page fraction would move with the screen shape: the code maps them through the same crop), measured
      // on the six pictures; keepGap — an extra clear strip round them (UI px; phone CSS px; 0: the area of a stop already holds its bounce, selection ring, stamp and stars, and on a phone any strip squeezes the rows between the houses under the 8 CSS px between buttons); rowShift — how far a row may move up or down to clear a house, as a share of the row pitch
      bg: [1376, 768], keepGap: 0, rowShift: 0.12,
      keep: {
        park: { kids: [0.098, 0.547, 0.27, 0.896], dad: [0.729, 0.02, 0.911, 0.367] },
        field: { kids: [0.116, 0.622, 0.256, 0.879], dad: [0.738, 0.033, 0.911, 0.362] },
        city: { kids: [0.131, 0.62, 0.285, 0.879], dad: [0.73, 0.049, 0.914, 0.388] },
        school: { kids: [0.11, 0.632, 0.28, 0.879], dad: [0.733, 0.029, 0.917, 0.375] },
        beach: { kids: [0.116, 0.523, 0.276, 0.883], dad: [0.721, 0.01, 0.91, 0.38] },
        winter: { kids: [0.127, 0.622, 0.267, 0.866], dad: [0.718, 0.023, 0.914, 0.375] } } },
    // SPEC-022: заставки истории — клетки комикса 8_start (доли картинки [x, y, w, h], по порядку подписей), кегль подписи
    // (компьютер / телефон, UI px до cpx), строк подписи на компьютере (картинка над подписью), доля ширины под картинку на
    // телефоне (картинка слева, подпись справа), ширина кнопок на компьютере, кегль «Спасибо!» и строк «Кто сделал игру» (SPEC-056: credits; creditsGap — зазор между ними, доля g), доля высоты под пирожное.
    // SPEC-026: облачка комикса для слов папы (STORY[0].bubbles) — [x, y, w, h, кончик хвостика x, y], доли всей картинки 8_start
    // (1024×765; белое внутри облачка без хвостика, промерено по картинке), по клетке; какая часть облачка под текстом (ширина, высота:
    // облачко круглое), строк не больше, шаг строк (в кеглях), кегль букв — доля прежнего (SPEC-032 AC 10: 0,75 от кегля подписи;
    // самый мелкий — LOOK.BUBBLE_MIN), цвет букв. SPEC-032 AC 9: своего облачка поверх нарисованного больше нет — только буквы
    scene: { panels: [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]], text: 22, phoneText: 17, lines: 3,
      phonePic: 0.6, btnW: 220, thanks: 46, phoneThanks: 30, credits: 24, phoneCredits: 16, creditsGap: 0.5, thanksMin: 20, creditsMin: 14, cupcake: 0.34,
      bubbles: [[255 / 1024, 28 / 765, 177 / 1024, 87 / 765, 270 / 1024, 136 / 765], [785 / 1024, 43 / 765, 155 / 1024, 87 / 765, 867 / 1024, 150 / 765],
        [132 / 1024, 412 / 765, 113 / 1024, 78 / 765, 241 / 1024, 502 / 765], [633 / 1024, 396 / 765, 176 / 1024, 84 / 765, 664 / 1024, 516 / 765]],
      bubbleIn: [0.92, 0.86], bubbleLines: 3, bubbleLh: 1.15, bubbleScale: 0.75, bubbleInk: "#1b1b1b",
      // SPEC-033 AC 2 (придумал Claude): карточка «Как играть» после комикса — кегль названия и строки (компьютер / телефон × масштаб экрана),
      // строк названия не больше titleLines, доля ширины под картинку на телефоне (картинка слева, текст справа), запас ширины кнопки «Учимся!» на более
      // широкие шрифты (CI Linux ~ ×1.15) btnGrow
      card: { title: 52, phoneTitle: 30, line: 26, phoneLine: 18, titleLines: 2, phonePic: 0.58, btnGrow: 1.15 } },
    // SPEC-033 (придумал Claude): picBig — доля ширины под клетку 1 в «Как всё началось» (одна клетка крупно; не влез текст — уже, как pic)
    // SPEC-032 AC 7 (придумал Claude): «Как играть» — доля ширины под правила (компьютер / телефон; справа лист A), значок правила × кегль
    // (самый мелкий кегль и всё равно тесно — до iconMin ×), шаг строк правила на телефоне (в кеглях; компьютер — 1.2),
    // отступ значка от текста × кегль, шаг строк правил (px компьютера), кегль управления × кегль правил, отступ управления от правил,
    // ширина значка в кнопках «Картинки» / «Тренировка» × высота кнопки (запас ширины под значок); бумажная рамка листа A (поле, радиус
    // углов, отступ скотча — px компьютера × cpx), кнопки — не уже btnMinW × высоты (поля
    // надписи — LOOK.BTN); запасное эмодзи правила — emoji × кегль
    // SPEC-074: rulesBtnMax — самая широкая кнопка «Как играть» верхней строки истории (доля строки; была 0.36): заголовок рядом — текст, он уступает
    story: { rulesBtnMax: 0.44, pic: 0.47, picBig: 0.6, text: 22, phoneText: 18, rule: 17, phoneRule: 15, dot: 6, dotPic: [3.6, 2.8], paper: "#fffdf5", pencil: "#94a3b8", heart: "#f9a8d4", backW: 170,
      rules: { share: 0.55, phoneShare: 0.64, phoneShareMax: 0.8, icon: 1.6, iconMin: 1.3, iconGap: 0.35, rowGap: 4, phoneRowGap: 1.5, phoneLh: 1.1, ctl: 0.85, ctlGap: 6, btnIcon: 1.4,
        frame: 5, frameR: 6, tapeIn: 6, btnMinW: 2.2, emoji: 1.3 } } },
  BANNER_TIME: 2,            // сек — надпись «Уровень N: тип» в начале уровня появляется и исчезает
  BANNER_FADE: 0.4,          // сек — появление и исчезание
  BANNER_REPEAT: 1,          // сек — перезапуск раньше этого после прошлой надписи её не показывает
  // SPEC-051 (монетный дождь после босса; вид придумал Claude): большой отсчёт 5…1 идёт с начала дождя; banner — сек, сколько под цифрой стоит плашка «Монетный дождь!»; bannerSize / countSize — кегль на компьютере (UI px),
  // phoneBanner / phoneCount — на телефоне (CSS px, не мельче PHONE_TEXT.title); fall — сек, за которые монетка падает до земли (от высоты sky клеток); coin — радиус монетки (клеток), y — высота над землёй,
  // spin — оборотов в сек, glint — вспышек в сек; thick / face / seg — толщина диска, вынос лица, граней; bounce [скорость, высота] отскока; rise — на сколько клеток улетают остатки; tilt — наклон к камере; ringPulse [база, размах, частота] кольца света; deskY / deskMin — верх и мельчайший кегль надписи на компьютере; swell — раздувание: banner [сек появления, начало] и count (доля); plateH — высота плашки «🪙 N» (CSS px на телефоне, UI px на компьютере); gold / ink — цвета плашки и числа
  // SPEC-076: the hidden stickers (придумал Claude). showR / glintR — клеток: наклейка видна, пока игрок ближе showR, а между showR и glintR над местом мигает искорка (glintOn сек каждые glintEvery сек);
  // size — сторона наклейки в клетках, y — высота над землёй, bob / spin / tilt — покачивание, поворот (рад/с) и наклон к камере; edge — белая бумажная кромка (доля стороны); sparkle — размер искорки в клетках;
  // bannerTime — сек плашки «Нашёл!», flyTime — сек полёта наклейки в угол (дальше — гаснет), flySize — размер полёта в начале и в углу (px); colors / ink / paper / outline — the code-drawn fallback while a sticker's picture is not in: the circle's colour by world, the letter's colour, the paper edge and its line (outlineW — the line's width as a share of the size), letter / letterDrop — the letter's size and its drop (shares of the size);
  // the sparkle (the fx_sparkle picture, else a star of glow / glowLine): sparkleTilt — its tilt to the camera, sparklePulse — [size, swing, speed], bobSpeed — the sticker's bobbing; the flight to the corner: flyHeight — where it starts above the ground (px), flyEdge — its distance from the screen's edge (CSS px), flyFade — the share of the flight it fades in;
  // the tape of the album (tapeFit — the picture as a share of its strip, tapeThick — half the strip's width, tapeStrip / tapeColor — the strip drawn while the picture is not in)
  // SPEC-076: the album (ui/character/album.js). cols × rows — the slots of a page; stickerK — the sticker's share of the room of its slot; tilt — the tilt of each found sticker (rad, one per slot); tape — a piece of tape as a share of the sticker,
  // at both top corners (tapeSink: how far in from the corner), gift — the 🎁 picture as a share of the text's height, paperCut — the part of the page picture the page shows (fx, fy, fw, fh); silhouette — the missing sticker's colour; label — the size of the text under a slot; stamp — the "Complete!" stamp as a share of the page's height; dot — the red dot of a new sticker (radius, ring); big — the card of
  // a sticker shown big (big — the picture as a share of the card's width, bigH — the card's height as a share of its width); stampColor — the stamp's colour while its picture is not in; lineGap / lineH — the gap above the "Album: n / 36" line of the Progress page and its height as a share of the button's; phone: the numbers a phone changes
  // SPEC-078: the reward strip — strip: its height (the stamp is a share `stamp` of it; the page dots have `dots`), rewardPic: an accessory's picture as a share of the strip, picGap: the gap between two pictures, newW: the "New in the wardrobe!" text as a share of the page's width at most, needW: the same for a slot of the Book that is not earned yet
  // SPEC-081: bookPic — a Book card's picture as a share of its cell's width (phone: smaller, so the longest one-word names — «обнимашки!», «Мороженое!» — fit the text beside it at the smallest size)
  ALBUM_LOOK: { cols: 3, rows: 2, gap: 10, pad: 12, headGap: 8, strip: 46, dots: 15, rewardPic: 0.8, picGap: 4, newW: 0.2, needW: 0.14, stickerK: 0.8, tilt: [-0.07, 0.05, -0.04, 0.06, -0.05, 0.03], tape: 0.42, tapeSink: 0.04, gift: 1.7, paperCut: [0.2, 0.3, 0.3, 0.4], silhouette: "#6b7280", label: 16, stamp: 0.9, stampTilt: -0.2, stampColor: "#facc15", dotsMin: 6, lineGap: 8, lineH: 0.8,
    bookCols: 4, bookRows: 3, bookPic: 0.38, bookCorner: 0.5, bookLines: 4, bookGap: 0.14, bookMark: 0.6, bookCardR: 0.12, bookCard: "#fffdf5", bookLine: "#bfdbfe", bookEdge: "#7c2d12",
    page: "#fffdf5", pageR: 16, pageLine: 3, dot: { r: 9, fill: "#ef4444", ring: "#ffffff", w: 2 }, big: 0.8, bigH: 1.05, bigW: 520,
    phone: { gap: 6, pad: 6, headGap: 4, strip: 44, dots: 11, label: 12, bookPic: 0.24, dot: { r: 6, fill: "#ef4444", ring: "#ffffff", w: 1.5 }, bigW: 440 } },
  // the level card's slot (cardSlot — its side and cardGap — the gap to the stars, both in star radii) and the map's corner (corner — the sticker's centre, in stop radii up and to the left; cornerSize — its side as a share of the stop): SPEC-076 AC 8–9
  FINDS_LOOK: { showR: 3, glintR: 6, glintEvery: 2.5, glintOn: 0.7, size: 1.3, y: 0.85, bob: 0.06, spin: 1.1, tilt: -0.6, edge: 0.07, sparkle: 0.8, bannerTime: 2, flyTime: 1, flySize: [64, 36], flyHeight: 20, flyEdge: 12, flyFade: 0.3, cardSlot: 4.2, cardGap: 1.6, corner: 0.72, cornerSize: 0.35,
    colors: { park: "#86efac", field: "#fcd34d", city: "#93c5fd", school: "#fda4af", beach: "#fdba74", winter: "#bae6fd" }, ink: "#7c2d12", paper: "#fff", outline: "#1f2937", outlineW: 0.04, letter: 0.55, letterDrop: 0.04,
    glow: "#fff7c2", glowLine: "#f59e0b", sparkleTilt: -0.95, sparklePulse: [0.8, 0.2, 9], bobSpeed: 3, tapeFit: 1.4, tapeThick: 0.2, tapeStrip: 0.24, tapeColor: "rgba(226,205,150,.85)" },
  // SPEC-077: the joke secrets (secrets.js, fx.js jokeFx, ui/secrets-draw.js, three/secrets3d.js). The "New secret!" note: noteTime — seconds on screen (slide in and out in noteSlide), noteH / notePad / noteRadius — its plate (UI px), noteColor / noteEdge / noteInk / nameInk — yellow plate;
  // jokes: per secret id — at ("big" Dad, "kid" the player, "net" the goal), up (px above the spot the comic word starts), color (of the word), time (seconds a pose or a picture lasts; 0 — only the one-off word), burst [kind, n, colour or colours], sfx (an audio name: none in assets/audio → silent), keep ("cone" | "cap": till the level's end);
  // pose — Dad's yawn (yawnTime, the head back, the arms stretched), the Zzz cloud and the heart eyes (in cells over his feet: y; gap, size across), wobble of a dizzy head, drip — the boots' drops (every s, n of them), props — the cap, the cone and the board (units of the model)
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
  // SPEC-077: where the level banner stands on a desktop (its top edge, UI px) — the "New secret!" note takes its place
  BANNER_DESK: { y: 96 },
  // надпись уровня на телефоне (SPEC-006 AC 13), CSS px: высота, поля по бокам текста, отступ текста от края, скругление,
  // шаг поиска места; прямоугольник героя на экране: полуширина тела в радиусах героя, полувысота имени в его кеглях,
  // запас под ногами в полуширинах тела
  PHONE_BANNER: { h: 42, pad: 20, edge: 10, radius: 18, scan: 2, heroSide: 1.5, heroText: 0.75, heroFeet: 0.6 },
  // имя игрока над головой (drawMarkers; его же обходит надпись уровня на телефоне): подъём имени над точкой над головой (UI px),
  // кегль (на телефоне не мельче PHONE_TEXT.main), подпись отдыхающего ниже на rest px мира. SPEC-021: сама точка — nameTagH()
  // (верх головы с шапкой по CFG.KID_LOOK). SPEC-048 AC 8: below — имя Большого под его ногами (× кегль), box — высота его рамки (× кегль), beside — зазор,
  // когда имя мешает и сверху и снизу и встаёт сбоку от кружков команды (px)
  CHAR_SPHERE: { lift: 2, scale: 1.15 },   // SPEC-102: the culling sphere of a skinned character (batch.js poseSphere): the rig's largest offset in a pose (Dad's back 1.9) and its pulse
  TAG_PICTURES_MAX: 64,      // SPEC-102: name pictures kept (ui/text.js labelPicture) before they are made again
  NAME_TAG: { up: 10, size: 15, rest: 16, below: 1.1, box: 1.3, pictureH: 1.7, beside: 4, maxW: 135, minDesk: 11, lineK: 1.15 },   // SPEC-063 AC 8a: maxW — the widest a name over a head is (UI px; a phone: CSS px); a longer one goes on two lines (the first word above the rest), minDesk — the smallest it shrinks to on a computer
  CARD_SCROLL: 28,           // SPEC-086: px — a step of ↑/↓ and the D-pad on a card with a long text (the Privacy card: input.js, errors.js scrollCard); about a line
  BANNER_SAVE_NOTE: 6,       // SPEC-025 phase 2: сек — заметка о сохранении (восстановили / новая игра / не сохраняет) внизу меню
  PERF_LOOK: { frames: 300, overlayMs: 500 },   // SPEC-025 AC 15b: __bb.perf() — кадров в окне; ?perf=1 — обновление панели (мс)
  // SPEC-047 (sound and music; the numbers are Claude's, the kids tune the volumes after listening): the audio engine and the audio
  // pipeline (scripts/audio.js reads JINGLE_MAX, tests/audio the budgets). MASTER / MUSIC_*: bus gains (all, menus, play, pause);
  // OTHERS: bots' and Dad's sounds as a share of the local players'; *_XFADE: seconds; MAX_VOICES / RETRIGGER: polyphony and the
  // same-sound gap (s); JINGLE_MAX: a longer jingle is cut (s); PRECACHE_KINDS + PRECACHE_MUSIC: what the service worker caches at
  // install (the rest on first play); PRECACHE_MAX and the *_MAX are budgets in bytes (a sfx / loop, a jingle, a music track, all of assets/audio).
  // Step 2: dir — where the files are; GAP — a name's own gap between two starts (s; coin: one per 0.06 s on the win screen), the rest use RETRIGGER; LOG_MAX — plays kept in __bb.audio.log;
  // LOAD_PARALLEL — files fetched at once; LOOP_EDGE — a loop buffer's ends under this amplitude (-60 dBFS) are the decoder's padding and stay outside loopStart / loopEnd;
  // LOOP_FADE / STEAL_FADE — s: a loop's fade in / out, the fade of a sound stopped to make room (MAX_VOICES); WIN_COUNT — the win screen's count: first star after start s, a star every star s,
  // a coin every coin s (at most coinMax coins).
  // Step 3 (music): JINGLE_DIP — the music bus under a jingle; JINGLE_BACK — s to come back; LEVEL_RAMP — s to move to another screen's level; MUSIC_RETRY — s before a track that failed to load is tried again (the n-th failure in a row waits the n-th number, the last repeats; SPEC-097);
  // CURVE_N — points of an equal-power fade curve.
  // Review fixes: DELAY — a sound that starts later than its event (s, by name; the fall comes 0.25 s after the push); OTHER_LOOPS — loops that are not a local player's (Dad's dizzy: × OTHERS);
  // POOL — HTMLAudioElements unlocked in the first gesture and reused for the music (iOS plays only elements a gesture started once); DUCK_IN — s to dip under a jingle; DISPOSE_PAD — s a faded track
  // lives on; XFADE_MIN / XFADE_PAD — the shortest loop crossfade and the pause after it; STANDBY_LAST — s before the end the loop goes on without a loaded standby; ABORT_FADE — s to take a refused loop
  // crossfade back; BLOCKED_WAIT — s before a refused loop is tried again; DECODED_MAX — the decoded sounds' memory (bytes) must stay under this (SPEC-052: 14 → 17 MB for the 14 new sounds; 15.8 MB measured).
  AUDIO: { MASTER: 0.8, MUSIC_MENU: 0.7, MUSIC_PLAY: 0.35, MUSIC_PAUSE: 0.25, MUSIC_RAIN: 0.12, OTHERS: 0.7, SCREEN_XFADE: 1, LOOP_XFADE: 2, MAX_VOICES: 8, RETRIGGER: 0.05,
    dir: "assets/audio/", GAP: { coin: 0.06 }, LOG_MAX: 50, LOAD_PARALLEL: 4, LOOP_EDGE: 0.001, LOOP_FADE: 0.05, STEAL_FADE: 0.02,
    WIN_COUNT: { start: 0.9, star: 0.45, coin: 0.07, coinMax: 12 },
    JINGLE_DIP: 0.1, JINGLE_BACK: 0.5, LEVEL_RAMP: 0.3, MUSIC_RETRY: [1, 2, 5, 10, 20], CURVE_N: 64,
    DELAY: { fall: 0.25 }, OTHER_LOOPS: ["dizzy"], POOL: 8, DUCK_IN: 0.05, DISPOSE_PAD: 0.1, XFADE_MIN: 0.2, XFADE_PAD: 0.05, STANDBY_LAST: 0.2, ABORT_FADE: 0.1, BLOCKED_WAIT: 1,
    DECODED_MAX: 17 * 1024 * 1024,
    JINGLE_MAX: 5, PRECACHE_KINDS: ["sfx", "loop", "jingle"], PRECACHE_MUSIC: ["theme", "story"],
    PRECACHE_MAX: 3.5 * 1024 * 1024, SFX_MAX: 60 * 1024, JINGLE_FILE_MAX: 120 * 1024, MUSIC_MAX: 1.8 * 1024 * 1024, TOTAL_MAX: 13 * 1024 * 1024 },
  TEXT_TEST_SCALE: 1,        // только для тестов: ширина текста надписи уровня и карточек магазина на телефоне × это (шрифты CI и iPhone шире)
};
// SPEC-021 / SPEC-039 (from ui/draw.js): the radius of a Little One's head in model units (before the head scale): the 3D model and the
// name tag above it both read it, so it sits here, below both
export const KID_HEAD_R = 0.27;
// SPEC-045 (moved from ui/map.js: the map, the story and the Full game card all use it): the emoji of each world — the fallback of its picture (world_<name>)
export const WORLD_ICONS = { park: "🌳", field: "⚽", city: "🏙️", school: "🏫", beach: "🏖️", winter: "❄️" };
