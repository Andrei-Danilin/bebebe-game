// The game's numbers: rules, level generator, balance, shop, rewards, wardrobe, upgrades, worlds, bosses.
// Look/UI numbers: src/client/look.js. docs/game-design.md lists these (npm run docs:numbers).
// Core module: no DOM, no storage, no three.js; imports only deploy.js (deployment settings, merged into CFG).
import { DEPLOY } from "./deploy.js";

// ==========
//  НАСТРОЙКИ ИГРЫ — их удобно менять вместе с детьми
// ==========
// docs-numbers.js и balance.spec.js читают этот объект в Node: значения — литералы и выражения из них (и Math);
// геттер — через this, функция — только свои аргументы. Смысл ключа — комментарий в конце его строки или над ней.
export const CFG = {
  BIG_HP: 5,                 // сердечек у Большого на 1-м уровне Парка (Андрей: на одно меньше везде)
  HP_LEVELS_PER_HEART: 4,    // +сердечко каждые 4 уровня мира
  HP_PER_WORLD: 1,           // и +1 за каждую ступень индекса сложности мира (WORLD_DIFFICULTY)
  BIG_HP_MAX: 12,            // злости (сердечек) не больше ни на каком обычном уровне; у босса — больше
  DOWN_TIME: 18,             // сек — сколько ждёт маленький со сломанной ногой
  RESCUE_TIME: 3.0,          // сек — сколько стоять рядом, чтобы поднять друга
  RESCUE_DRAIN: 1.5,         // в сек — так быстро тает прогресс спасения, если помощник отошёл
  BOT_RESCUE_DELAY: [2, 3],  // сек — боты идут спасать не сразу после падения (игроки — сразу)
  PLAYER_SPEED: 150,         // px/s — скорость игрока
  BOT_SPEED: 135,            // px/s — скорость бота
  BOT_LURK_MULT: 0.8,        // доля скорости бота, когда он ждёт своей очереди неподалёку от Большого
  BOT_SPREAD_ARC: 2.2,       // рад — дуга позади Большого, на которой поровну ждут боты команды
  BOT_SPREAD_GAP: 56,        // px — ближе этого к месту другого бота не встают; ждущий бот расходится с ближним
  BOT_SPREAD_PUSH: 20,       // px/s — так быстро ждущий бот отходит от другого ближе BOT_SPREAD_GAP
  BIG_PATROL_SPEED: 70,      // px/s — Большой гуляет (Парк, уровень 1)
  BIG_CHASE_SPEED: 112,      // px/s — Большой догоняет (Парк, уровень 1)
  // индекс сложности мира: по нему скорость, сердечки, монетки и третья звезда; бонусный Пляж как Школа, Зима труднее
  WORLD_DIFFICULTY: { park: 0, field: 1, city: 2, school: 3, beach: 3, winter: 4 },
  // SPEC-108 (решение детей и Андрея, 2026-12-19; числа — Claude): мир помягче — Большой медленнее (× speed: погоня, поиск, прогулка) и дольше отдыхает после толчка (× recover); нет мира в таблице — как был
  WORLD_EASE: { park: { speed: 0.85, recover: 1.4 } },
  WORLD_SPEED_START: [0, 5, 10, 15, 18],   // px/s — начало мира по индексу сложности
  SPEED_PER_LEVEL: 1.2,      // px/s — Большой быстрее на каждом уровне мира
  BIG_SPEED_PER_HIT: 4,      // быстрее после каждого целого снятого сердечка (не шкала злости)
  CHASE_MAX_SHARE: 0.95,     // потолок: в погоне Большой не быстрее этой доли скорости игрока (без сапог)
  get BIG_CHASE_MAX() { return this.CHASE_MAX_SHARE * this.PLAYER_SPEED; },   // 142.5 px/s
  VISION_RANGE: 230,         // как далеко видит Большой
  VISION_HALF: Math.PI / 4,  // половина угла обзора (45° => всего 90°)
  BEHIND_ANGLE: 2.2,         // насколько «сзади» надо быть для обнимашки (~126°)
  // SPEC-019: на цыпочках или бегом; Большой слышит бегущих рядом (решение детей: «иногда оборачивается на топот»)
  TIPTOE_MAX: 0.85,          // доля скорости (и наклона стика): до неё — на цыпочках (тихо), больше — бегом
  TIPTOE_MULT: 0.8,          // на цыпочках (Shift / неполный наклон стика) — эта доля скорости (с сапогами тоже)
  // SPEC-047 (звук; придумал Claude): каждый SFX_GROWL_EVERY-й толчок уровня ещё и рычит (growl); числа звука — LOOK.AUDIO
  SFX_GROWL_EVERY: 3,
  HEAR_RADIUS: 5,            // клеток — ближе этого Большой слышит бегущих вне своего взгляда
  NOISE_RATE: 1,             // шума в сек от одного бегущего рядом
  NOISE_DECAY: 0.8,          // шум тает в сек, пока рядом никто не бежит
  NOISE_TURN: 0.3,           // шума (~0.3 с бега) — и Большой оборачивается на топот
  NOISE_WARN: 0.15,          // шума — над Большим 👂 (пора идти тише); ниже NOISE_TURN
  HEAR_WALL: 0.5,            // через стену шум считается с этой долей
  HEAR_TURN_TIME: 0.35,      // SPEC-032 (придумал Claude): сек — поворачивается на топот за это время (❓)
  HEAR_CHANCE: 0.6,          // SPEC-032 (придумал Claude): шум дошёл до NOISE_TURN — оборачивается лишь с этой вероятностью (1 — всегда: тренировка 1)
  HEAR_MISS_COOLDOWN: 1.5,   // SPEC-032 (придумал Claude): сек — «не расслышал»: шум сброшен, столько сек снова не слышит
  HEAR_COOLDOWN: 4.5,        // сек после поворота на топот (от начала поворота) — снова не слышит
  HEAR_LOOK: [1, 1.5],       // сек — после поворота стоит и смотрит туда (не крутится)
  TIPTOE_NEAR: 1,            // клеток сверх HEAR_RADIUS — ближе боты и осторожный автопилот идут на цыпочках
  HEAR_HINT_TIME: 4,         // сек — подсказка «Папа услышал топот!» раз за уровень
  INVULN_AFTER_RESCUE: 1.5,  // сек — защита после спасения другом
  HUG_STUN: 2.5,             // сек — Большой в шоке после обнимашки: стоит, не толкает, обнимать нельзя
  PUSH_RECOVER: 2.5,         // сек — после толчка Большой отдыхает и никого не толкает
  PUSH_STAND: 0.9,           // сек — после толчка (и щита) Большой стоит на месте
  BUSH_HIDES: true,          // в кустах Большой не видит (если не вплотную)
  BOT_ATTACK_PAUSE: [20, 30], // сек — как часто боты сами идут обнимать (главное для них — спасать)
  HUG_CD: 1.5,               // SPEC-062: сек — после обнимашки тот же маленький не обнимает ещё HUG_CD + HUG_ANIM
  HUG_ANIM: 1.0,             // сек — маленький висит на спине у Большого (анимация обнимашки)
  // SPEC-022 (придумал Claude): злость кончилась — папа добреет и идёт к двери своего дома, потом экран победы
  KIND_WALK: 3,              // сек — дольше не идёт (дошёл раньше — победа сразу); часы уровня стоят
  // SPEC-037: Большой не стоит на месте: не сдвинулся за BIG_UNSTUCK_TIME — новая цель; лежащий друг для него «стена»
  BIG_UNSTUCK_TIME: 1,       // сек — идёт, а не сдвинулся (стена, лежащий друг) — меняет цель
  BIG_UNSTUCK_MOVE: 0.5,     // клеток — меньше этого за BIG_UNSTUCK_TIME — «не сдвинулся»
  BIG_DETOUR_COST: 1000,     // цена клетки у лежащего друга в A* Большого (почти стена)
  KIND_SPEED: 110,           // px/с — шаг подобревшего папы
  KIND_TURN: 6,              // рад/с — как быстро он поворачивается по дороге (и маленькие — к нему)
  KIND_ARRIVE: 12,           // px — ближе к точке у двери — дошёл
  KIND_HEARTS: 30,           // сердечек-частиц, когда добреет
  // SPEC-051 (решение Кости и Андрея): монетный дождь после босса, уровень 20 каждого мира; числа придумал Claude
  // WAIT / TIME / DROP / FADE — сек до дождя, дождя, падения, угасания; BASE + PER_WORLD × сложность — монет за первую победу, REPLAY_SHARE — при повторе;
  // RADIUS — клеток ХОДЬБЫ от игрока (мало места — +RADIUS_GROW), SPACING — между монетками; BURST, COLOR — подбор
  RAIN: { WAIT: 3, TIME: 5, DROP: 1, FADE: 0.3, BASE: 20, PER_WORLD: 4, VALUE: 1, REPLAY_SHARE: 0.5, RADIUS: 6.5, RADIUS_GROW: 2, SPACING: 1, BURST: 8, COLOR: "#fde047" },
  WIDE_PUSH_SHAKE: 0.4,      // сек — тряска экрана от широкого толчка
  BOSS_EXTRA_HP: 2,          // злости у босса Парка, Поля, Города больше обычной на столько (может быть больше BIG_HP_MAX)
  MAIN_BOSS_EXTRA_HP: 3,     // у самого злого папы (Школа 20)
  BOSS_SPEED: 5,             // px/с — босс быстрее (погоня, поиск, обход), но не быстрее BIG_CHASE_MAX
  WIDE_PUSH_R: 2.5,          // клеток — широкий толчок самого злого папы: все маленькие так близко перед ним…
  WIDE_PUSH_ARC: 180,        // …в этом угле перед ним (градусов, всего) падают разом
  WIDE_PUSH_STAND: 1.5,      // сек — после широкого толчка стоит дольше обычного (PUSH_STAND): можно обнять
  BOT_WIDE_KEEP: 1,          // клеток — боты не подходят спереди к самому злому папе ближе WIDE_PUSH_R + столько
  WAVE_TIME: 0.6,            // сек — кольцо широкого толчка расходится
  // SPEC-029: обучение — только для него, настоящие уровни эти числа не трогают (решение Андрея; числа придумал Claude)
  // вид тренировок (придумал Claude): где папа стоит в начале (клетки), кусты, деревья, камни, лужи [x, y, w], цветочки
  TUTORIAL_LOOK: { dadStart: [12.5, 6.5], bushes: [[10, 2], [7, 9], [2, 10], [13, 3]], trees: [[19, 2], [12, 12], [5, 8]], rocks: [[16, 4]],
    ponds: [[6, 11, 3]], outStep: 3, flowerSeed: 29, flowers: 30, flowerColors: ["#fff27a", "#ff9ecb", "#ffffff", "#b5e3ff"],
    fallbackFig: 0.55, fallbackIcon: 0.85, fallbackPad: 8,   // запасная страница: доля ширины под фигурку, размер значка (доля места), поля (px)
    // страница без картинки — лист бумаги: слева фигурка (кусок картинки истории), справа значки; pages — по клетке; ready — последняя
    figures: { dad: ["story_start", [0.088, 0.131, 0.156, 0.242]], kids: ["story_win", [0.195, 0.395, 0.37, 0.275]], kindDad: ["story_win", [0.572, 0.31, 0.198, 0.355]] },
    pages: {
      a: [["dad", "icon_angry_heart", "fx_hearts"], ["dad", "fx_burst_yellow", "fx_dust"], ["kids", "fx_hearts", "fx_sparkle"], ["dad", "ui_ear", "fx_speed"]],
      b: [["kids", "item_boots", "fx_speed"], ["kids", "item_cape", "fx_sparkle"], ["kids", "icon_shield", "fx_burst_yellow"], ["dad", "item_banana", "fx_dizzy"]],
      c: [["kindDad", "item_kiss", "fx_hearts"], ["kids", "icon_bandaid", "fx_bandaid"], ["kids", "item_mittens", "item_mega_mittens"], ["kids", "item_coin", "menu_character"]],
      d: [["kids", "ui_magnifier", "fx_sparkle"], ["kids", "ui_album", "fx_hearts"], ["dad", "ui_sleep", "fx_dust"], ["kids", "ui_secrets", "fx_sparkle"]],   // SPEC-088: look for stickers and secrets
      ready: ["kindDad", "fx_hearts", "fx_confetti"]
    } },
  TUTORIAL: {                // SPEC-029 (придумал Claude): обучение — тренировки 1 и 2 (только они)
    hearts1: 3, hearts2: 5,    // сердечек у папы в тренировке 1 и в тренировке 2
    hearChance: 1,             // SPEC-032: тренировка 1 — папа слышит топот всегда (урок «на цыпочках»); тренировка 2 — HEAR_CHANCE
    speedMult: 0.6,            // скорости папы (прогулка, погоня) — × от Парка 1
    pushCooldownMult: 2,       // тренировка 2: пауза папы между толчками × столько
    itemEvery: 3, itemMax: 6,  // тренировка 2: новый предмет каждые 3 сек, пока их на карте меньше 6
    bananaShare: 0.4,          // тренировка 2: доля бананов (остальное поровну: сапоги, плащ, щит)
    bananaMin: 2,              // тренировка 2: бананов на карте меньше — следующий предмет банан
    kisses: 5, kits: 1,        // тренировка 2: свои поцелуи и спасалка на игру (настоящий запас не тратится)
    bothDownStand: 3,          // сек — лежат оба: встают у домика маленьких
    hintTimeout: 12,           // сек — подсказка тренировки 2 переходит к следующей сама
    bots: 1,                   // ботов в тренировках (игрок всегда один)
    nearCells: 1.5,            // тренировка 1: «подкрался» — сзади папы ближе стольких клеток — подсказка 3
    scriptMax: 8,              // тренировка 1: сек — сценарий (папа ждёт бота) не дольше; не толкнули — обычная игра
    scriptTurn: 7,             // тренировка 1: рад/с — как быстро папа в сценарии поворачивается к боту
    scriptPushPad: 8,          // тренировка 1: px — папа толкает бота, когда тот ближе касания + столько
    mapArea: 0.5               // карта тренировок — примерно такая доля площади Парка 1
  },
  MOOD_ANGRY: 2 / 3,         // доля злости (hp / maxHp): ≥ — злой (красное лицо, пар); ≥ MOOD_MID — средний; меньше — добреет
  MOOD_MID: 1 / 3,
  ITEM_EVERY: [7, 11],       // сек — как часто появляются предметы
  ITEM_MAX: 3,               // сколько предметов может лежать одновременно
  ITEM_LIFE: 20,             // сек — сколько предмет лежит, потом исчезает
  BOOTS_TIME: 6, BOOTS_MULT: 1.55,   // сапоги-скороходы: время и во сколько раз быстрее
  CLOAK_TIME: 6,             // невидимость
  SHIELD_TIME: 25,           // щит держится, пока не сработает (или до конца времени)
  SLIP_STUN: 2.5,            // сек — Большой лежит после банана (обнимать можно с любой стороны!)
  // монетки за уровень — в REWARD; здесь только штраф за отдых
  COINS_PER_REST: 3,         // − от строки победы/повтора за каждого ушедшего отдыхать (не ниже REWARD.FIRST_MIN / REPLAY_MIN)
  STARS_PER_LEVEL: 3,        // звёзд за уровень (победа, никто не отдыхал, быстро)
  REST_TIME: 30,             // сек — сколько отдыхает в домике тот, кого не спасли (решение детей)
  REST_LIMIT: 3,             // отдыхов игроков за уровень (боты не в счёт: Андрей, SPEC-116); третий проигрывает уровень (решение детей, SPEC-110, 2026-12-19)
  LOSE_BEAT: 1.5,            // сек — после третьего отдыха игра стоит, дети видят; потом экран проигрыша (придумал Claude, SPEC-110)
  KIT_INVULN: 2,             // сек — защита после спасалки 🩹
  KIT_SLOT_LOCK: 0.6,        // сек — после спасалки 💋 на том же месте не срабатывает (двойной тап)
  HOME_SPEED: 85,            // как быстро он хромает к домику
  FAST_TIME: lv => 60 + lv * 15,  // сек — успеть за это время = третья звезда (lv — номер в мире)
  FAST_PER_WORLD: 10,        // сек — и ещё столько × индекс сложности мира: у Большого там больше сердечек
  // бонусные звёздочки: подбирают только игроки
  STAR_EVERY: [10, 15],      // сек — как часто появляется звёздочка
  STAR_MAX: 2,               // сколько может лежать одновременно (отдельно от предметов)
  STAR_LIFE: 12,             // сек — сколько лежит
  STAR_COINS: 3,             // монеток за звёздочку
  STAR_MIN_FROM_HOME: 6,     // клеток — не ближе к домику маленьких
  STAR_PICK: 14,             // радиус подбора = радиус героя + это
  ITEM_PICK: 16,             // SPEC-062: радиус подбора вещи (сапоги, плащ, щит) = радиус героя + это (общее с онлайн-клиентом)
  STAR_HOUSE_MARGIN: 2,      // клеток вокруг пола дома Большого — без звёздочек
  // дом Большого опасен
  DANGER_TIME: 5,            // сек внутри — и Большой выкидывает за дверь
  DIZZY_TIME: 2,             // сек — голова кружится: стоит на месте, толкнуть нельзя
  DANGER_EXIT: 2,            // клеток за дверью — куда выкидывает
  BOT_DANGER_LEAVE: 2,       // сек — бот в доме Большого дольше этого идёт к двери
  BOT_DANGER_COST: 30,       // «цена» клетки дома Большого в поиске пути ботов
  // имена
  NAME_MAX: 12,              // символов в имени (эмодзи можно)
  // журнал ошибок (только на устройстве, localStorage "bebebe-errors")
  ERROR_LOG_MAX: 20,         // последних ошибок в журнале
  ERROR_STACK_LINES: 4,      // строк стека в записи (начало стека)
  ERROR_MESSAGE_MAX: 300,    // знаков сообщения в записи
  ERROR_LOG_WRITE_EVERY: 1,  // сек: повтор той же ошибки пишется не чаще (новая — сразу и при уходе в фон)
  GL_RESTORE_WAIT: 3,        // сек ждём восстановления потерянного WebGL, потом — сохранить и перезагрузить
  // сохранение (bebebe-save): границы схемы, копия сессии, сброс, «для взрослых»
  SAVE_MAX_COINS: 1000000,   // монеток в сохранении не больше (больше — обрезается)
  SAVE_MAX_CHARGES: 9999,    // зарядов каждой вещи запаса (inv.*) не больше
  SAVE_HELD_DEPTH: 32,       // SPEC-066: глубина неизвестных значений сохранения, что пишутся обратно (известные — до 4)
  SAVE_SESSION_DAYS: 1,      // копия начала сессии (bebebe-save-session) обновляется не чаще, чем раз в столько дней
  APP_UPDATE: { ...DEPLOY.APP_UPDATE },   // SPEC-061 (Андрей): приложение Android само подтягивает файлы игры (числа, адрес, ключ — deploy.js)
  MOVE_MAX: DEPLOY.MOVE_MAX,           // SPEC-014: самый большой перенос сохранения на новый адрес (#move=…), байт JSON
  FAREWELL_DAYS: DEPLOY.FAREWELL_DAYS, // SPEC-014: сколько дней старый адрес держит страницу переезда (deploy.js)
  RESET_CONFIRM_DELAY: 0.8,  // сек: кнопка «Да, стереть всё» после первого нажатия не слушает касания
  GATE_MIN: 3,               // «для взрослых»: множители вопроса от GATE_MIN до GATE_MAX
  GATE_MAX: 9,
  GATE_ANSWERS: 4,           // кнопок с ответами (одна верная)
  GATE_WRONG_WAIT: 3,        // сек после неверного ответа новый вопрос не слушает касания
  // воздушные поцелуи
  KISS_COOLDOWN: 1,          // сек между поцелуями одного игрока
  KISS_SPEED: 420,           // px/сек — скорость полёта
  KISS_RANGE: 224,           // px — дальность (7 клеток)
  KISS_HIT_PAD: 8,           // попал, если ближе big.r + это
  KISS_DAMAGE: 0.5,          // сердечка за попадание
  KISS_BLUSH: 1.5,           // сек — Большой краснеет: стоит, не толкает, обнимать можно
  KISS_STEP: 4,              // px — шаг проверки полёта (меньше клетки сетки FINE)
  KIT_HINT_TIME: 4,          // сек — подсказка «Нажми 🩹» раз за уровень, когда упал игрок со спасалками
  // типы уровней: 1 — рисунок детей, 2–4 поляна, 5–7 деревня, 8–10 река, 11–13 дом с комнатами, 14–16 арена, 17–20 лабиринт
  WORLD_TYPES: ["classic", "meadow", "meadow", "meadow", "village", "village", "village", "river", "river", "river",
    "rooms", "rooms", "rooms", "arena", "arena", "arena", "maze", "maze", "maze", "maze"],
  LEVEL_ATTEMPTS: 40,        // столько раз пробуем построить честный уровень, потом — запасной
  // SPEC-034: игра шагает по STEP сек из накопителя; кадр длиннее MAX_FRAME считается как MAX_FRAME; шагов за кадр не больше MAX_STEPS
  STEP: 1 / 60,              // сек — шаг игры (один везде: живая игра, ядро, автопилот, баланс)
  MAX_FRAME: 0.25,           // сек — дольше кадр не прибавляет к накопителю
  MAX_STEPS: 8,              // шагов игры за один кадр экрана — не больше
  STEP_PHASE: 0.25,          // доля STEP — с неё начинается накопитель новой игры (кадры ~1/60 сек не сидят на границе шага)
  // SPEC-049: панели 59.94 / 60.05 Гц: кадр, близкий к кратному STEP/2 (по скользящему среднему), считается точным кратным
  SNAP_TOL: 0.002,           // доля кадра (k × STEP/2): среднее отклонение меньше — экран «в замке»
  SNAP_FRAME: 0.002,         // сек — кадр дальше от кратного в среднее не идёт
  SNAP_RECHECK: 2,           // сек — раз в столько замок сверяется со средним и отпускается, если оно ушло за SNAP_TOL
  SNAP_EMA: 0.015625,        // вес нового кадра в скользящем среднем (1/64); при настоящей частоте (144, 130, 65 Гц) замка нет
  EVENT_LOG_MAX: 5000,       // SPEC-008: событий в __bb.events не больше (старые выпадают)
  // SPEC-008: проверка баланса (npm run balance, выборка CI_LEVELS в CI): SEEDS сидов careful-автопилота на уровень (1 игрок + 4 бота, до TIME_LIMIT сек), reckless — 1 сид на каждый RECKLESS_EVERY-й.
  // Цели отчёта: победа в WIN_SEEDS сидах, рост времени внутри мира (TREND_RHO; TREND_RHO_WORLD — на измеренное, SPEC-029/032), RESCUE_RATE, RESTS_MAX, EARLY / MAZE / LATE_VS_EARLY. STALL (SPEC-037) — страж «папа не стоит»: за TIME сек сдвинулся меньше MOVE_CELLS клеток; STUCK_TIME — сек без снятых сердечек.
  BALANCE: { SEEDS: 3, TIME_LIMIT: 480, WIN_SEEDS: 2, STALL: { TIME: 3, MOVE_CELLS: 0.5, LONG_TIME: 15, STUCK_TIME: 240, GUARD_TIME: 120 }, TREND_RHO: 0.5, TREND_RHO_WORLD: { city: 0.475, school: 0.428 }, LATE_VS_EARLY: 1.5, RESCUE_RATE: [0.5, 0.9], RAIN_SEEDS: 9, RAIN_SHARE: [0.55, 0.85],   // SPEC-008: проверка баланса (npm run balance); RAIN_SHARE — доля монет дождя, что собирает careful при первой победе
    RESTS_MAX: 2, RECKLESS_EVERY: 5, EARLY: [1, 5], MAZE: [17, 20],
    CI_LEVELS: [["park", 3], ["park", 18], ["field", 4], ["field", 19], ["city", 2], ["city", 18], ["school", 2], ["school", 19], ["beach", 4], ["beach", 17],
      ["winter", 5], ["winter", 20]],
    // SPEC-009: темп монет (careful-забеги, доход = сумма событий coins, медиана по сидам); «набор» — самый дешёвый товар (поцелуи, 20): PARK_PACKS, STREAK, WORLD_PACKS, UPGRADE_SHARE — цели в наборах / долях дохода; REPLAY — доход в минуту; UPG_* — проход с улучшениями.
    // Цены Андрея (SPEC-026, 029) и «папа слышит меньше» (SPEC-032): цели перенесены на измеренное; цены под цели не подгоняются.
    ECONOMY: { PARK_PACKS: [1.575, 4], STREAK: 4, STREAK_PACKS: 2, WORLD_PACKS: 10, UPGRADE_WORLDS: 3, UPGRADE_SHARE: 1.16,
      REPLAY: [["park", 1, 5], ["beach", 1, 5]], REPLAY_SHARE: 0.6, UPG_EVERY: 5, UPG_EXTRA: ["winter", 17, 20], UPG_TIME: 0.696 } },
  // SPEC-008: автопилот игроков (только для баланса), px и сек: радиусы и таймеры его поведения (путь, предметы, спасение, обход, подход к спине, 🩹, 💋)
  AUTOPILOT: { repath: 0.35, itemReach: 120, pickSafe: 160, rescueSafe: 110, sneakNear: 200, orbit: 180, orbitStep: 0.9, orbitR: 60,
    arrive: 6, backNear: 95, backDist: 75, hugIn: 3, minStep: 1, kitWait: 6, kissAim: 0.15, kissReach: 0.9 },
  // SPEC-042: у каждого мира своя хитрость (src/core/tricks/<имя>.js; придумал Claude); в тренировках и обучении их нет; сменили число — clearLevelCache()
  WORLD_TRICK: { park: "puddles", field: "sprinklers", city: "truck", school: "bell", beach: "waves", winter: "footprints" },   // хитрость мира
  // SPEC-045 (решение Андрея): Парк бесплатный, одна покупка «Полная игра» открывает все миры и онлайн-комнаты (друзьям с бесплатной версией она не нужна).
  // enforce false — веб-бета, всё открыто; freeWorlds — миры без покупки; debugParam — ?full=0|1 (в релизе false)
  MONETIZATION: { enforce: false, freeWorlds: ["park"], product: "full_game", debugParam: true },
  // SPEC-013: онлайн-комнаты (Cloudflare Worker + Durable Object, online/; протокол и числа придумал Claude). *_MS — мс, *_TTL / *_TIME / *_S — сек; INTERP_MS — на сколько мс позади рисуются чужие;
  // QUICK_DROP — слот, ничего не приславший после hello, освобождается сразу; TELEPORT_PX — поправка героя больше — прыжок, меньше — гасится (CORRECT_RATE, 1/сек); PROTOCOL_HISTORY — версии с днём (UTC), когда сервер начал их требовать; LIVE_* — тишина до переподключения по токену; RESULT_LINE_MAX — больше монет за строку клиент не принимает
  // REJOIN_TIME меньше EMPTY_ROOM_TTL: место выпавшего освобождается раньше, чем закрывается пустая комната (ждущий его уровень кончается сам)
  ONLINE: { CODE_LEN: 5, CODE_ALPHABET: "ABCDEFGHJKMNPQRSTUVWXYZ23456789", MAX_LITTLES: 5, SNAP_HZ: 30, INTERP_MS: 70, MAX_MSG: 2048,
    REJOIN_TIME: 60, FRIEND_BONUS: 0.5, FRIEND_BONUS_MAX: 1.0, SHARE_STEP: 10, SHARE_DEFAULT: 50, EMPTY_ROOM_TTL: 120, IDLE_ROOM_TTL: 900, ROOMS_PER_IP_MIN: 5, JOINS_PER_IP_MIN: 20, SLOW_STEP_MS: 8, NAME_PARTS: 16, INPUT_STEPS: 2, TELEPORT_PX: 96, CORRECT_RATE: 5, DEAD_ZONE: 3, CAM_PULL: 2, PROTOCOL: 1, HELLO_TIMEOUT: 10, LOBBY_WRITE_MS: 10000, RESULT_WAIT: 2, JOIN_COUNTDOWN: 5, QUICK_DROP: 5, LIVE_MS: 3000, LIVE_PINGS: 3, LIVE_TRIES: 3, LIVE_STABLE: 3, RECONNECT_JITTER: 0.25, RESULT_LINE_MAX: 1000,
    // SPEC-062 / SPEC-096 (online feel; придумал Claude): REWIND_* — история Большого и откат для обнимашки и толчка; QUEUE_* — подстройка очереди ввода ребёнка (QUEUE_PCT-й перцентиль промежутков + QUEUE_JITTER_K разбросов, 0…QUEUE_MAX шагов), CATCHUP_* — доигрывание лишним шагом (CATCHUP_SLACK = INPUT_STEPS); INTERP_* — то же для снимков чужих;
    // PICK_CONFIRM_MS (+ пинг, CONFIRM_MARGIN_MS) — сколько ждёт подтверждения подбора; LATE_WORD_MUL — как долго помнит отменённую обнимашку; DEAD_ZONE (px), CAM_PULL (1/сек) — свой герой; VIEW_REPORT_* — как часто сообщать задержку картинки
    REWIND_KEEP_MS: 700, REWIND_CAP_MS: 650, REWIND_RTT_SHARE: 1, QUEUE_ADAPT: 1, QUEUE_MAX: 8, QUEUE_PCT: 0.98, QUEUE_JITTER_K: 1, QUEUE_DECAY_S: 2, QUEUE_MIN_GAPS: 30, INTERP_MAX_MS: 220, INTERP_PCT: 0.98, INTERP_JITTER_K: 1, INTERP_RATE: 0.05, OFFSET_SMOOTH: 0.05, EXTRAP_MS: 100, EASE_RATE: 8, VIEW_REPORT_MS: 20, VIEW_REPORT_GAP_MS: 1000, QUEUE_RESUME: 2, INTERP_MIN_GAPS: 8, QUEUE_WINDOW: 5, CATCHUP_SLACK: 2, LATE_WORD_MUL: 2, CATCHUP_RATE: 6, CATCHUP_BURST: 30, CONFIRM_MARGIN_MS: 50, RTT_SMOOTH: 0.3, PICK_CONFIRM_MS: 400,
    // SPEC-072 (стоимость сервера; придумал Claude, «2 мин / 30 мин» одобрил Андрей): PLAY_IDLE_TTL — сек без изменения ввода у всех — уровень кончается без результата; PLAY_MAX — потолок уровня; INPUT_* / MSG_* — вёдра сообщений (в сек и запас), перерасход закрывает сокет; LEASE_* — аренда места; *_WRITE_MS, COUNTS_SEND_MS — как редко пишутся счётчики
    PLAY_IDLE_TTL: 120, PLAY_MAX: 1800, INPUT_RATE: 40, INPUT_BURST: 120, MSG_RATE: 10, MSG_BURST: 20, FLOOD_FACTOR: 3, ROOMS_OPEN_PER_IP: 6, LEASE_S: 1800, LEASE_RENEW_S: 600, STATS_WRITE_MS: 60000, COUNTS_SEND_MS: 60000,
    // SPEC-113 (придумал Claude): SEQ_SLACK — на сколько шагов номер хода может обгонять реальное время уровня; WINDOW_SAVE_EVERY — после каждого какого учтённого обращения лимитер пишет минутное окно адреса в хранилище; HELD_MAX — сколько неподтверждённых результатов Комната держит для одного ребёнка; ECON_KEEP — сколько неподтверждённых событий копилки (звёзды, потраченное)
    SEQ_SLACK: 180, WINDOW_SAVE_EVERY: 4, HELD_MAX: 3, ECON_KEEP: 200,
    HEALTH_TIMEOUT: 4, HEALTH_RETRY: 15,   // SPEC-060: сек — ожидание GET /health (нет ответа — идём как раньше) и повтор на «сервер обновляется»
    ...DEPLOY.ONLINE },   // ORIGINS, SERVERS, SHARE_BASE, PROTOCOL_*: deploy.js (вне CORE_BUILD)
  // SPEC-043: в каждом мире свой предмет рядом с бананом (придумал Claude; в тренировках нет); числа — в WORLD_ITEMS
  WORLD_ITEM: { park: "banana", field: "football", city: "cupcake", school: "plane", beach: "watermelon", winter: "snowball" },   // предмет мира
  // SPEC-043: shares — доли предметов в мирах со своим (в Парке — как раньше); lyingLife / bananaLife — на сколько сек дольше лежат арбуз, кекс / банан; bossMul — множитель эффекта у босса; cells, speed, hit, time, touch — клеток полёта, клеток/сек, px попадания, сек эффекта, px касания
  WORLD_ITEMS: {
    shares: { boots: 0.3, cloak: 0.25, shield: 0.2, banana: 0.1, world: 0.15 }, bananaLife: 8, lyingLife: 8, bossMul: 0.5, touch: 16, stepPx: 4, maxSteps: 64,
    football: { cells: 6, speed: 14, hit: 8, time: 1.5, bounces: 1 },                    // мяч: катится cells клеток, один раз отскакивает; попал — папа оглушён time сек
    cupcake: { see: 5, time: 3, near: 14, turn: 5, giveUp: 12, stuck: 1.5, stuckCells: 0.5 },   // кекс: папа видит ближе see клеток — идёт, ест time сек; не дошёл за giveUp сек — кекс пропал
    plane: { cells: 8, speed: 8, time: 2, turn: 6, after: 0.5 },                           // самолётик: летит cells клеток; папа смотрит на него time сек, потом after сек осматривается
    watermelon: { slide: 2, slideTime: 0.4, time: 3.5, touch: 8 },                        // арбуз: папа проезжает slide клеток за slideTime сек и лежит time сек
    snowball: { cells: 7, speed: 12, hit: 8, time: 1.5 },                                 // снежок: летит cells клеток; попал — папа замёрз на time сек
    kick: { reach: 140, autoReach: 70, approach: 36, line: 0.3, past: 30, range: 0.85, minGap: 12, lineNear: 2.5 }   // боты бьют не дальше reach px (автопилот — autoReach): встают на approach px за предметом на линии к папе, бегут сквозь (past)
  },
  // SPEC-042: числа хитростей: count — штук на уровень [от, до]; pad — клеток отступа; hideSpot — где боты и автопилот прячутся за грузовиком (behind / side / edge / stop, px)
  TRICKS: {
    hideSpot: { behind: 22, side: 40, edge: 20, stop: 10 },
    puddles: { count: [3, 5], r: 0.5, pad: 1, splashMul: 2, splashTime: 1, splashGap: 0.25, drops: 10, dropsDad: 8 },                       // лужи Парка: всплеск бегом через лужу, слышно в splashMul × HEAR_RADIUS splashTime сек; звук не чаще раза в splashGap сек
    sprinklers: { count: [2, 3], r: 2, pad: 1, cycle: 20, warn: 1, spray: 5, hideReach: 4, spare: 4, exitPad: 1.2, exitTurn: 5, repathR: 3 },                     // поливалки Поля: цикл cycle сек — warn сек капли, spray сек брызги радиусом r; hideReach; exit* — выход папы из брызг
    truck: { w: 2, h: 1, speedMul: 0.5, minLoop: 16, maxLoop: 64, maxWait: 4, passTime: 1.5, hideReach: 5, tuneEvery: 8, loopTries: 24, loopBudget: 3000 },                                             // грузовик Города: по дорожке minLoop…maxLoop клеток; стоит, пока кто-то перед ним, не дольше maxWait (потом passTime едет сквозь); loop* — поиск дорожки
    bell: { every: 30, warn: 2, ring: 3, afterLook: 0.3, chaseKeep: 4 },                                                         // звонок Школы: раз в every сек — warn сек до звонка, ring сек «Замри!», потом afterLook сек осмотр; chaseKeep — погоня за замеченным
    waves: { every: 20, depth: 2, time: 6, slowMul: 0.6, rise: 0.8, minRun: 3, minTotal: 10, kidCost: 30, exitPad: 1.2, exitTurn: 5, repathR: 3 },                                 // волны Пляжа: полосы берега глубиной depth; раз в every сек накрывают на time сек (rise — подъём); в воде малыши — slowMul скорости; kidCost — цена клетки для ботов
    footprints: { every: 0.4, life: 8, max: 90, quietRange: 6, arrive: 1.5, followRange: 2.5, followAge: 2 }                                                            // следы Зимы: бегущий оставляет след раз в every сек, тает life сек; quietRange — боты тихо, пока папа ближе; папа идёт к следу в arrive…followRange, не старше followAge
  },
  // SPEC-076 (придумал Claude, проверить с детьми и Андреем): наклейки-находки на уровнях levels (не на 1-м и 20-м; в тренировках нет, в онлайн-комнатах есть); list — 36 штук, id «мир-уровень» хранится в сохранении.
  // spot — выбор места (число — вес): minFromKids — клеток пути от двери детей; bush, deadEnd, behind — прячут; иначе — самая дальняя клетка; pick — px сверх радиуса ребёнка
  FINDS: {
    levels: [3, 6, 9, 12, 15, 18],
    spot: { minFromKids: 8, bush: 3, bushReach: 20, deadEnd: 2, walls: 3, behind: 1 },
    pick: 16,
    dateSlackDays: 1,   // a find dated later than now + this is clamped to now; an album date that far ahead is dropped
    list: [
      { id: "park-3", world: "park", level: 3, name: { en: "Ladybug", es: "Vaquita de San Antonio", pt: "Joaninha", ru: "Божья коровка" } },
      { id: "park-6", world: "park", level: 6, name: { en: "Pond duck", es: "Patito de la laguna", pt: "Patinho do lago", ru: "Утёнок" } },
      { id: "park-9", world: "park", level: 9, name: { en: "Red kite", es: "Barrilete rojo", pt: "Pipa vermelha", ru: "Воздушный змей" } },
      { id: "park-12", world: "park", level: 12, name: { en: "Happy snail", es: "Caracol feliz", pt: "Caracol feliz", ru: "Улитка" } },
      { id: "park-15", world: "park", level: 15, name: { en: "Lost teddy", es: "Osito perdido", pt: "Ursinho perdido", ru: "Мишка" } },
      { id: "park-18", world: "park", level: 18, name: { en: "Acorn", es: "Bellota", pt: "Bolota", ru: "Жёлудь" } },
      { id: "field-3", world: "field", level: 3, name: { en: "Whistle", es: "Silbato", pt: "Apito", ru: "Свисток" } },
      { id: "field-6", world: "field", level: 6, name: { en: "Trophy", es: "Copa", pt: "Troféu", ru: "Кубок" } },
      { id: "field-9", world: "field", level: 9, name: { en: "Lost boot", es: "Botín perdido", pt: "Chuteira perdida", ru: "Бутса" } },
      { id: "field-12", world: "field", level: 12, name: { en: "Water bottle", es: "Botella de agua", pt: "Garrafa de água", ru: "Бутылка воды" } },
      { id: "field-15", world: "field", level: 15, name: { en: "Corner flag", es: "Banderín de córner", pt: "Bandeirinha de escanteio", ru: "Угловой флажок" } },
      { id: "field-18", world: "field", level: 18, name: { en: "Keeper glove", es: "Guante de arquero", pt: "Luva de goleiro", ru: "Перчатка вратаря" } },
      { id: "city-3", world: "city", level: 3, name: { en: "Pigeon", es: "Paloma", pt: "Pombo", ru: "Голубь" } },
      { id: "city-6", world: "city", level: 6, name: { en: "Toy taxi", es: "Taxi de juguete", pt: "Táxi de brinquedo", ru: "Такси" } },
      { id: "city-9", world: "city", level: 9, name: { en: "Traffic cone", es: "Cono de tránsito", pt: "Cone de trânsito", ru: "Конус" } },
      { id: "city-12", world: "city", level: 12, name: { en: "Red balloon", es: "Globo rojo", pt: "Balão vermelho", ru: "Шарик" } },
      { id: "city-15", world: "city", level: 15, name: { en: "Hot dog", es: "Pancho", pt: "Cachorro-quente", ru: "Хот-дог" } },
      { id: "city-18", world: "city", level: 18, name: { en: "Street cat", es: "Gato callejero", pt: "Gato de rua", ru: "Кот" } },
      { id: "school-3", world: "school", level: 3, name: { en: "Apple", es: "Manzana", pt: "Maçã", ru: "Яблоко" } },
      { id: "school-6", world: "school", level: 6, name: { en: "Heart eraser", es: "Goma corazón", pt: "Borracha de coração", ru: "Ластик-сердечко" } },
      { id: "school-9", world: "school", level: 9, name: { en: "Gold-star homework", es: "Tarea con estrella", pt: "Lição com estrela", ru: "Пятёрка со звездой" } },
      { id: "school-12", world: "school", level: 12, name: { en: "Crayons", es: "Crayones", pt: "Giz de cera", ru: "Мелки" } },
      { id: "school-15", world: "school", level: 15, name: { en: "Class hamster", es: "Hámster de la clase", pt: "Hamster da turma", ru: "Хомяк" } },
      { id: "school-18", world: "school", level: 18, name: { en: "Lunchbox", es: "Vianda", pt: "Lancheira", ru: "Ланчбокс" } },
      { id: "beach-3", world: "beach", level: 3, name: { en: "Seashell", es: "Caracola", pt: "Conchinha", ru: "Ракушка" } },
      { id: "beach-6", world: "beach", level: 6, name: { en: "Starfish", es: "Estrella de mar", pt: "Estrela-do-mar", ru: "Морская звезда" } },
      { id: "beach-9", world: "beach", level: 9, name: { en: "Crab", es: "Cangrejo", pt: "Caranguejo", ru: "Краб" } },
      { id: "beach-12", world: "beach", level: 12, name: { en: "Sand bucket", es: "Balde de arena", pt: "Balde de areia", ru: "Ведёрко" } },
      { id: "beach-15", world: "beach", level: 15, name: { en: "Beach ball", es: "Pelota de playa", pt: "Bola de praia", ru: "Мяч" } },
      { id: "beach-18", world: "beach", level: 18, name: { en: "Message bottle", es: "Mensaje en botella", pt: "Mensagem na garrafa", ru: "Письмо в бутылке" } },
      { id: "winter-3", world: "winter", level: 3, name: { en: "Penguin", es: "Pingüino", pt: "Pinguim", ru: "Пингвин" } },
      { id: "winter-6", world: "winter", level: 6, name: { en: "Hot cocoa", es: "Chocolatada", pt: "Chocolate quente", ru: "Какао" } },
      { id: "winter-9", world: "winter", level: 9, name: { en: "Sled", es: "Trineo", pt: "Trenó", ru: "Санки" } },
      { id: "winter-12", world: "winter", level: 12, name: { en: "Carrot nose", es: "Nariz de zanahoria", pt: "Nariz de cenoura", ru: "Морковка" } },
      { id: "winter-15", world: "winter", level: 15, name: { en: "Snow globe", es: "Globo de nieve", pt: "Globo de neve", ru: "Снежный шар" } },
      { id: "winter-18", world: "winter", level: 18, name: { en: "Ice skate", es: "Patín de hielo", pt: "Patim de gelo", ru: "Конёк" } }
    ]
  },
  // SPEC-111: банановая змейка — живёт в укрытии мира и пугает ТОЛЬКО папу (на детей не влияет). Решение детей (Андрей, 2026-12-19/20): одна змейка на весь мир игры, с уровня fromLevel
  // каждого мира (не в обучении и тренировках), прячется в кустах / спортивной сумке / урне / рюкзаке / песке / сугробе; испуганный папа замирает и ничего не видит, его легко обнять.
  // Остальное придумал Claude (проверить с детьми): uses — сколько раз за уровень; radius — клеток от её места до папы, чтобы выскочить; scare — сек папа испуган (стоит, не видит, не толкает; обнять можно);
  // out — сек она торчит; cooldown — сек, пока не выскочит снова; minFromKids — клеток пути от двери детей до её места; openMin — свободных соседних клеток у её места (не тупик: папа проходит мимо). Уровни боссов (20) и монетный дождь: на уровне босса она есть, в дожде — нет
  // SPEC-125 (придумал Claude; просьба Андрея — укрытие ничего не накрывает): cover — сторона квадрата земли под укрытием (клетки, не меньше SNAKE_LOOK.size), crown — радиус кроны дерева (клеток на его s), room — запас вокруг картинки (клетки по бокам и вдвое больше рядов за укрытием, вверх по экрану), если на уровне есть такое место
  SNAKE: { fromLevel: 5, uses: 2, radius: 2.5, scare: 4, out: 1.8, cooldown: 10, minFromKids: 6, openMin: 3, cover: 2.6, crown: 1.2, room: 1 },
  // SPEC-077 (идею решил Андрей 2026-12-01; секреты и числа придумал Claude): шутки в самой игре — картинка, слово, поза, звук; правил и баланса не меняют (событие "secret", secrets.js). Не в тренировках и онлайн; шесть — в любом мире (world: null), шесть — в своём.
  // Условия: sleepy — папа гуляет quietTime сек, никого не видя и не слыша; dizzy — turns оборотов за spinTime сек; grouphug — второй обнял не позже groupGap сек после стана; closecall — вышел из дома папы за lastSecond сек до выброса; puddles, goal, icecream, statues, surf, banana2, snowdad — числа в ключах.
  SECRETS: {
    list: [
      { id: "sleepy", world: null }, { id: "dizzy", world: null }, { id: "grouphug", world: null }, { id: "doublekiss", world: null }, { id: "banana2", world: null }, { id: "closecall", world: null },
      { id: "puddles", world: "park" }, { id: "goal", world: "field" }, { id: "icecream", world: "city" }, { id: "statues", world: "school" }, { id: "surf", world: "beach" }, { id: "snowdad", world: "winter" }
    ],
    sleepy: { quietTime: 20 },
    dizzy: { turns: 5, spinTime: 6, cooldown: 10 },
    grouphug: { groupGap: 1.5 },
    banana2: { slips: 2 },
    closecall: { lastSecond: 1 },
    puddles: { puddleCount: 5 },
    goal: { reach: 12 },
    icecream: { truckTime: 3, near: 2 },
    statues: { bells: 3 },
    surf: { waves: 3 },
    snowdad: { hits: 3 }
  },
  // SPEC-078: how many Book secrets give a reward (wardrobe.js `from: "secrets:<n>"`): 4 — kid's item, 8 — Dad's, 12 — one of each
  SECRET_REWARDS: [4, 8, 12],
  // правила честности уровня
  DOOR_APRON: 2,             // клеток свободно перед каждой дверью домиков
  HOUSE_PATH: [18, 70],      // клеток — путь Большого от его двери до клетки перед дверью маленьких (A*)
  FREE_MIN: { classic: 0.5, meadow: 0.5, maze: 0.4, village: 0.5, river: 0.5, rooms: 0.4, arena: 0.5 },   // доля свободных клеток карты вне домиков
  DEAD_END_MAX: 6,           // клеток — самый длинный тупиковый коридор (кроме лабиринта)
  MAZE_DEAD_ENDS: 0.25,      // в лабиринте после «плетения» остаётся не больше этой доли тупиков
  BUSH_MIN: { classic: 3, meadow: 7, maze: 2, village: 3, river: 4, rooms: 2, arena: 3 },  // кустов не меньше
  // раскладки типов: [от, до]; кустов на каждом tier на 1 меньше (не меньше BUSH_MIN).
  // homes: "diagonal" — дом Большого по диагонали от домика маленьких (иначе между домами < 18 клеток)
  LAYOUT: {
    meadow: { homes: "diagonal", bushes: [10, 12], trees: [6, 9], rocks: [2, 4], ponds: [0, 2], pondW: [2, 3] },
    maze: { module: 3, bushes: [3, 4], trees: [0, 2], plazas: [1, 2] },
    village: { homes: "diagonal", cottages: [5, 8], cottageA: [3, 4], cottageB: [3, 5], street: 2, squareW: [5, 6], squareH: [4, 5], fountain: 2, bushes: [5, 7], trees: [3, 6], rocks: [0, 2] },
    river: { width: [2, 3], bend: [4, 6], bridges: [2, 3], bridgeW: [2, 3], bushes: [6, 8], trees: [5, 8], rocks: [1, 3] },
    rooms: { homes: "diagonal", minRoom: 4, stopArea: 80, splitBias: 0.8, secondDoor: 1 / 3, outsideDoors: [3, 4], bushes: [3, 5], rocks: [2, 4], bigRoom: 30 },
    arena: { homes: "diagonal", blockW: [4, 5], blockH: 4, ring: 3, gaps: [3, 4], gapW: [2, 3], halfRing: 0.5, halfGap: 2, bushes: [4, 6], trees: [4, 7], rocks: [0, 2] }
  },
};

// Рукавицы из магазина: сколько сердечек забирает одна обнимашка, цена и сколько сильных обнимашек в наборе
export const GLOVES = {
  mittens: { power: 2, price: 30, charges: 3, color: "#ef4444", cuff: "#ffffff" },
  mega:    { power: 3, price: 60, charges: 3, color: "#f472b6", cuff: "#facc15" }
};

// Воздушные поцелуи из магазина: цена и сколько в наборе (один запас на обоих игроков)
export const KISSES = { price: 20, pack: 5 };
// Спасалка 🩹 (решение детей: 3 штуки; решение Андрея: цена 50), один запас на обоих игроков
export const RESCUE_KIT = { price: 50, pack: 3 };
// Монетки за уровень (числа придумал Claude, подбираются по отчёту баланса). Основа уровня n мира со сложностью d (0–4):
// BASE + PER_LEVEL × n + PER_WORLD × d. Первая победа — вся основа, повтор — половина (решение детей: повтор дешевле).
export const REWARD = {
  BASE: 15,                  // основа награды за уровень
  PER_LEVEL: 1,              // + столько × номер уровня в мире
  PER_WORLD: 10,             // + столько × индекс сложности мира (0–4, CFG.WORLD_DIFFICULTY)
  NEW_STAR: 6,               // за каждую новую звезду уровня (выше прошлого рекорда; каждая звезда — один раз навсегда)
  PER_HUG: 2,                // за каждую обнимашку игрока — каждый раз, и при выходе из уровня до победы (решение детей, 2026-12-19)
  PER_RESCUE: 2,             // за каждое спасение друга (игрока или бота) игроком — каждый раз, и при выходе (решение детей, 2026-12-19)
  LAST_HUG: 3,               // сверху за последнюю обнимашку, после которой Большой добреет, тому игроку, кто её сделал (решение детей, 2026-12-19)
  BADGE: 3,                  // за каждую медаль «больше всех обнимашек» / «лучший спасатель» игроку, только при победе (решение детей, 2026-12-19)
  FIRST_MIN: 5,              // первая победа минус отдых — не меньше этого
  REPLAY_MIN: 3,             // повтор минус отдых — не меньше этого
  WIN_SCALE: 0.7             // SPEC-026 (Андрей: победа на 30 % меньше): × строку уровня и монетки за новые звёзды, с округлением
};
// Цены нарядов (придумал Claude, проверить с детьми): ступени 1–3, у вещи price = цена ступени, 0 — бесплатно
// (все причёски, первые шапки/куртки/штаны и Большие — любой стартовый вид бесплатный)
export const WARDROBE_TIERS = [
  40,                        // ступень 1: простые вещи (почти каждый уровень)
  80,                        // ступень 2
  150                        // ступень 3: самые особенные — корона, викинг, цилиндр, плащ супергероя, Робот, Капитан
];
export const tierPrice = t => (t ? WARDROBE_TIERS[t - 1] : 0);
// Улучшения (придумал Claude): навсегда, только для игроков, не меняют CFG — множители. step — прибавка за уровень, prices — цены
// следующих уровней. Цены — решение Андрея (SPEC-026).
export const UPGRADES = {
  fastFeet: { step: 0.03, prices: [150, 300, 450] },    // скорость игрока +3 % за уровень (до +9 %); предел Большого считается от обычной
  longItems: { step: 0.15, prices: [150, 300, 450] },   // сапоги, плащ и щит, которые взял игрок, действуют дольше: +15 % за уровень
  quickHelp: { step: 0.1, prices: [150, 300, 450] }     // игрок поднимает друга быстрее: −10 % времени за уровень (3 → 2,1 с)
};
export const upgTop = k => UPGRADES[k].prices.length;   // последний уровень
// SPEC-041: прибавка улучшения k на уровне lv (0,06 = +6 %) — её берут правила (playerBonus) и страница «Улучшения»
export const upgBonus = (k, lv) => lv * UPGRADES[k].step;
// поле: размер в px, клетка, клеток по ширине и высоте; мелкая сетка движения и взгляда (FINE px)
export const W = 960, H = 640, CELL = 32, COLS = 30, ROWS = 20, FINE = 8, FW = W / FINE, FH = H / FINE;
export const TAU = Math.PI * 2;
// ---------- Тип уровня и домики ----------
// lc — контекст раскладки (уровень, сид, занятые клетки, домики…), не путать с ctx (2D-холст)
// Уровень — (мир, n): миры по CFG.WORLD_TYPES.length уровней; место (тема) уровня — его мир.
// Решение Кости и папы (SPEC-016): главные миры по сюжету — Парк, Футбольное поле, Город, Школа; потом бонусные
// Пляж и Зима (открываются, когда выиграны все уровни главных). Порядок WORLDS — порядок в меню.
export const MAIN_WORLDS = Object.freeze(["park", "field", "city", "school"]);
export const BONUS_WORLDS = Object.freeze(["beach", "winter"]);
export const WORLDS = Object.freeze([...MAIN_WORLDS, ...BONUS_WORLDS]);
// сид мира — по имени, а не по месту в списке (карты не зависят от порядка).
// Не число для настройки (другое число — другие карты), поэтому не в CFG
export const WORLD_SEED = Object.freeze({ park: 1, school: 2, beach: 3, winter: 4, field: 5, city: 6 });
// место мира в сюжете (только меню: ↑/↓, карточки); для чисел сложности — worldDifficulty, для карт — WORLD_SEED
export const worldIndex = world => Math.max(0, WORLDS.indexOf(world));
// индекс сложности мира (CFG.WORLD_DIFFICULTY): скорость и сердечки Большого, монетки, время третьей звезды; неизвестный мир → 0
export const worldDifficulty = world => CFG.WORLD_DIFFICULTY[world] ?? 0;
// SPEC-108: { speed, recover } мира из CFG.WORLD_EASE; мир без записи — 1 и 1 (всё как было)
const NO_EASE = Object.freeze({ speed: 1, recover: 1 });
export const worldEase = world => CFG.WORLD_EASE[world] ?? NO_EASE;
export const levelsPerWorld = () => CFG.WORLD_TYPES.length;
// SPEC-076: the sticker with this id, or null (here: the protocol and save rules read it without the level code)
export const findById = id => CFG.FINDS.list.find(f => f.id === id) ?? null;
/** the stickers of a world's album page (one filter of CFG.FINDS.list) */
export const worldFindList = world => CFG.FINDS.list.filter(f => f.world === world);
// SPEC-077: the secret with this id, or null
export const secretById = id => CFG.SECRETS.list.find(s => s.id === id) ?? null;
export const levelPos = n => Math.max(1, Math.min(levelsPerWorld(), Math.floor(n) || 1)) - 1;   // clamp to 1…levelsPerWorld(), minus 1 (inline: config imports nothing)
// SPEC-022: боссы — таблица (мир → босс последнего уровня): look — образ (BOSS_LOOKS), extraHp — ключ CFG с прибавкой злости,
// power — особая сила ("wide" — широкий толчок), cloud — ключ CFG.MOOD_LOOK с размером облачка. Новый босс = строка здесь + образ + тексты; у Пляжа и Зимы боссов нет
export const BOSSES = Object.freeze({
  park: { look: "park", extraHp: "BOSS_EXTRA_HP", power: null, cloud: "cloud" },
  field: { look: "field", extraHp: "BOSS_EXTRA_HP", power: null, cloud: "cloud" },
  city: { look: "city", extraHp: "BOSS_EXTRA_HP", power: null, cloud: "cloud" },
  school: { look: "school", extraHp: "MAIN_BOSS_EXTRA_HP", power: "wide", cloud: "cloudBoss" }   // самый злой папа
});
