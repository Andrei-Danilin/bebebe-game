// SPEC-011: every text a player sees, in four languages (en, es, pt-BR, ru), the plural helpers, the language list and the
// current language (L()). Shared by the core (flying texts) and the client. The client detects and saves the language.
import { CFG } from "./core/config.js";
import { DEPLOY } from "./core/deploy.js";

// Русское множественное число: ruPlural(n, ["поцелуй", "поцелуя", "поцелуев"])
const ruPlural = (n, f) => f[n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2];
// SPEC-028: португальское множественное: 1 — единственное, всё остальное (и 0) — множественное
const ptPlural = (n, one, many) => (n === 1 ? one : many);

// =====================================================================
//  ЯЗЫКИ: English (по умолчанию), Español (Argentina), Português (Brasil; SPEC-028), Русский
//  Порядок ключей I18N = LANGS. Португальский — перевод Claude (você, простые слова для детей 6–10), проверить с носителем (BACKLOG)
// =====================================================================
// SPEC-030: первая буква строки — заглавная («the Park» → «The Park»; не строка → как есть)
const capFirst = s => (typeof s === "string" && s ? s[0].toUpperCase() + s.slice(1) : String(s));
export const I18N = {
  en: {
    name: "English",
    rules: n => [
      "Sneak up BEHIND Dad and hug him: he loses an angry heart",
      "If Dad SEES you (yellow beam), he pushes you and you fall down",
      `Other kids run over and stand next to you for ${CFG.RESCUE_TIME} seconds to help you up`,
      `If nobody helps you up within ${n} s, you go home to rest for ${CFG.REST_TIME} s`,
      "Bushes hide you. The kids' house is safe: Dad can't get in",
      "Grab items: boots, invisibility, shield, a banana for Dad to slip on — and in each world its own surprise!",
      I18N.en.ruleTiptoe
    ],
    // SPEC-019: на цыпочках; подсказка, когда Большой впервые обернулся на топот игрока (клавиша — отдельно, как у спасалки)
    ruleTiptoe: "Run near Dad and he hears you — tiptoe!",
    heardHint: k => `Dad heard you running! Tiptoe near him: hold ${k}`, heardKey1: "⇦ Shift", heardKey2: "/",
    foundIt: "Found it!",   // SPEC-076: the banner when a hidden sticker is picked up (the place of the "heard" plate)
    foundBy: n => `${n} found a sticker!`,   // SPEC-076: a friend in the online room took the level's sticker (the toast place)
    albumCount: (n, m) => `Album: ${n} / ${m}`, albumLevel: n => `Level ${n}`, albumHint: (n, w) => `Hidden on level ${n} of ${w}. Look around!`, albumDone: "Complete!",   // SPEC-076: the album, its page lines and the texts of a slot
    // SPEC-077: the twelve joke secrets (CFG.SECRETS.list ids) — the note, the Book of secrets and the words of the jokes
    secretNew: "New secret!", secretsTitle: "Book of secrets", secretsCount: (n, m) => `Secrets: ${n} / ${m}`,
    secretName: { sleepy: "Sleepy dad", dizzy: "Round and round", grouphug: "Group hug!", doublekiss: "Mwah-mwah!", banana2: "Not again!", closecall: "Just in time!", puddles: "Splash party", goal: "GOAL!", icecream: "Ice cream!", statues: "Statues", surf: "Surf's up", snowdad: "Snow dad" },
    secretHint: { sleepy: "Let Dad walk alone for a while…", dizzy: "Spin round and round!", grouphug: "Hug Dad together!", doublekiss: "Kiss a red dad", banana2: "Two bananas, one dad", closecall: "Leave Dad's house at the very last second", puddles: "Splash through many puddles", goal: "Kick the ball into the goal", icecream: "Wait by the ice-cream truck", statues: "Be a statue at every bell", surf: "Stay in the water when the waves come", snowdad: "Snowballs for Dad!" },
    secretLine: { sleepy: "Dad yawned and began to snore.", dizzy: "Everything is spinning!", grouphug: "Dad was hugged by two!", doublekiss: "Dad fell in love after two kisses.", banana2: "Dad slipped again.", closecall: "That was close!", puddles: "Splish-splash-splosh!", goal: "The ball is in the net!", icecream: "Yummy ice cream!", statues: "The best statue!", surf: "Caught a wave!", snowdad: "Dad in a snow cap." },
    secretWord: { grouphug: "Group hug!", doublekiss: "MWAH-MWAH!", banana2: "Not again?!", closecall: "Phew! Just in time!", puddles: "Splish-splash!", goal: "GOAL!", statues: "Best statue!", surf: "Surf's up!", snowdad: "Brrr!" },
    heardHintTouch: t => `Dad heard you running! ${t}`, tiptoeTap: "Tap 👣 to tiptoe",
    level: "Level", lvShort: "Lv.", onePlayer: "1 player", twoPlayers: "2 players",
    controls1: "Keyboard: Player 1 — W A S D, Player 2 — arrows  •  P — pause  •  M — sound  •  L — language",
    controls2: "Tablet/phone: drag your finger  •  Gamepad: stick, A — choose, B — back, LB/RB — worlds",
    pause: "Paused", play: "Play", resume: "Continue", story: "Story", map: "Map", home: "Home",   // SPEC-017: экраны меню
    glLost: "Tap to continue", updateReady: "A new version is ready — tap to update", oops: "Oops! Something went wrong", restartLevel: "Restart level",   // SPEC-025: карточка ошибки (Продолжить — resume)
    // SPEC-025 phase 2: the save notes, the parents' gate and the grown-ups page (the reset's armed texts sure / sureShort are retired)
    saveRecovered: "We fixed your save from a backup", freshStart: "We couldn't read your save, so we started a new game", noSave: "This device isn't keeping progress", savedElsewhere: "The game was changed in another window. Showing the newest save.",
    parentsGate: (a, b) => `For grown-ups: what is ${a} times ${b}?`, numberWords: ["three", "four", "five", "six", "seven", "eight", "nine"], gateWrong: "Not quite. Here is another one",
    qualityAuto: "Auto", qualityHigh: "High", qualityMedium: "Medium", qualityLow: "Low",
    // SPEC-075: the Settings screen, the quality note on the home screen
    settings: "Settings", settingsGame: "Game", settingsPicture: "Picture", settingsMusic: "Music", settingsSounds: "Sounds", settingsLanguage: "Language", on: "On", off: "Off",
    qualityNow: (tier, simple) => `Now: ${tier}${simple ? " · simplified for smooth play" : ""}`, qualityNote: "Picture simplified for smooth play · Change",
    settingsFullLine: "All worlds and levels, forever", settingsUnlock: "Unlock all", settingsGrownLine: "Moving progress, copies, reset", settingsOpen: "Open",
    // SPEC-075: the grown-ups screen (three boxes: a short title, one line, the buttons)
    grownDevice: "To another device", grownDeviceLine: "A progress code carries stars, coins and clothes.", grownCopies: "Progress copies", grownCopiesLine: "The game keeps old copies. A reset can be undone.",
    grownThis: "This device", grownThisLine: "Erases everything: progress, copies and settings. This cannot be undone.",
    grownCopy: "Copy code", grownPaste: "Paste code", grownRestore: "Restore copy", grownReset: "Reset all", grownUndo: "Undo reset", grownErase: "Erase all",
    // SPEC-045: the Full game (the child's card and the grown-ups section; no price anywhere: the stores set it)
    moreWorlds: "More worlds are waiting! Ask a grown-up.", fullGame: "Full game", fullGameOpens: ["All the worlds", "The bonus worlds", "Hosting online games"],
    fullGameTerms: "One purchase, no ads, no subscriptions", fullGameFriends: "Friends with the free version can still join your online games.", fullGameOwned: "✓ This device has the Full game",
    getFull: "Get the full game", restorePurchase: "Restore purchase", soonInApp: "Available in the app soon",
    forGrownUps: "For grown-ups", codeCopied: "Code copied",
    // SPEC-086: the privacy policy — ONE text: the web page (scripts/privacy.js), the grown-ups card and the facts table (docs/store/play-console.md, a test checks a row for every paragraph "<id>.<n>") are copies of it. Say only what the code does.
    privacyTitle: "Privacy policy", privacyBtn: "Privacy", privacyWeb: u => `Also on the web: ${u}`,
    privacyText: ({ publisher: who, contact, date }) => [
      { id: "summary", h: "In short", p: [
        `${who} makes BeBeBe Atrapar, a game for children and families to play together. This page says what the game keeps, what it sends, and who runs the parts that need the internet.`,
        "The game runs on your device. It talks only to our own website and online server: when you play online with friends, and to check for a new version. You do not need an account, and there are no ads, no analytics and no tracking."] },
      { id: "device", h: "What stays on the device", p: [
        "Progress (levels, stars, coins, things from the shop, outfits), the names typed for the players and for Dad, the language and the settings are saved on your own device: in the browser's storage or, in the Android app, in the app's storage. We do not receive them, except for the few things listed under \"Playing online with friends\".",
        "A few safety copies of the save and a short list of the latest technical errors stay on the device too. The list holds no names and is never sent.",
        "On Android, if the phone's backup is on, Android may copy the save, with the names typed in it, to the family's own Google account. That copy goes from the phone to your Google account only: we never receive it.",
        "If you played at an older address of the game, moving to the new address carries the save, with the typed names, in the part of the web address after the # sign. A browser never sends that part to a server, so we do not receive it."] },
      { id: "online", h: "Playing online with friends", p: [
        "Only when a child opens the online game, our server keeps the choices made in the room, for as long as the room lasts: a name picked from the game's lists (two words, never a typed name), the outfit with up to two funny accessories, the items, gear counts and upgrade levels taken to the level, whether the free or the full game is played, the levels the room's owner opened and the one chosen, the coin share the owner set for friends, the buttons pressed during a level, and which hidden stickers the child already has (so the room does not hide one the child owns). From the room's owner the room also gets which levels are opened and won and the stars on each, so that everybody sees the same map. When a level ends, each child's coins, hugs and stars are kept until that child's device confirms it got them (after a dropped connection, until the child comes back), until the child leaves the room, or until the room closes, and the room keeps scrambled codes (hashes) of children the owner removed. All of it is deleted with the room. The game's version is sent too, so that games that do not match are told to update.",
        "From a worn accessory the room can tell that the child finished a page of the album or found 4, 8 or 12 secrets. The room never sees the rest of the save or the other accessories the child has.",
        "If the connection drops for a moment, a random code that lives only for the visit lets the child come back to the same place. The server stores only a scrambled version of it (a hash); the code itself is held only by the open connection.",
        "The room is deleted 2 minutes after everybody has left, or after 15 minutes without activity, and everything it kept goes with it. Nothing of a level is stored while it is played.",
        "To stop abuse, the server counts how many rooms and joins come from the same network. For that it uses a scrambled code that changes every day and is made from the network address; the address itself is not stored or written in any log, and the code is forgotten about half an hour after the last room closes.",
        "The server's logs hold only event names and numbers: no names, codes or addresses. We also count, with no personal information, how many rooms and players are online, how many rooms were made today, and how many connections were turned away or sent something the game could not read."] },
      { id: "never", h: "What we never collect", p: [
        "We do not collect an account, e-mail address, location, photos, microphone recordings or contacts. We do not use ads, analytics, tracking or cookies, and the game shows nothing from other companies.",
        "Names a child types in the game stay on that device: they are not sent to our server. Online, children appear under names picked from the game's lists. The game has no chat, no free text between players and no friend lists, and rooms are private: you get in with the code."] },
      { id: "provider", h: "Who runs it", p: [
        "The website and the online server run on Cloudflare, which works for us as a service provider. Like any network provider, it sees the connections that reach it (such as the internet address, the size and the time) to deliver and protect the service. We do not receive that information.",
        "A room runs in the Cloudflare location nearest to the child who made it, which can be in another country."] },
      { id: "updates", h: "Game updates in the Android app", p: [
        "From time to time the app asks our website whether there is a newer version of the game, and downloads it when there is. The request carries nothing that identifies the child or the phone, only what any app download carries, such as the app's name and the Android version."] },
      { id: "erase", h: "Erasing the data", p: [
        "A grown-up can erase the progress, the names and the settings the game keeps on this device: on the \"For grown-ups\" screen (opened from Settings), tap \"Erase all\" (\"Erase all data on this device\"). Uninstalling the app or clearing the browser's data does it too.",
        "A copy that Android made in the family's Google account is managed in that account's own settings. Nothing about a child stays on our server after a room closes, so there is nothing else to ask us to delete."] },
      { id: "children", h: "Children", p: [
        "The game is made for children and for families to play together. Grown-ups decide what stays on the device. We do not knowingly collect personal information from children, and the game does not ask for any."] },
      { id: "changes", h: "Changes to this policy", p: [
        `When the game changes what it keeps or sends, we change this text in the same update. This text was last changed on ${date}.`] },
      { id: "contact", h: "Contact", p: [
        `Published by: ${who}. For questions or requests about privacy, write to ${contact}.`] }
    ],
    importConfirm: "Replace the progress on this device with the code?", codeTooNew: "This code is from a newer version of the game", codeBad: "This code doesn't work. Check it and try again",
    resetAsk: "Reset all progress?", leaveAsk: "Leave the game?", yes: "Yes", no: "No", exit: "Exit", restoreCopy: "Restore an older copy", eraseAll: "Erase all data on this device", eraseFailed: "Erasing did not work: this device kept some data. Try again?", errorLog: "Error log", copy: "Copy", version: "Version",
    // SPEC-049: the card after a quit first-launch tutorial
    tutorialResume: "Shall we finish learning how to play?", tutorialResumeYes: "Yes!", tutorialResumeLater: "Later",
    // SPEC-014: the farewell page of the old address (scripts/farewell.js inlines the first three) and the new site's "which progress do we keep?" card
    siteMoved: "The game has moved!", tapContinue: "Tap to continue", reinstallHint: "Open the new link and add the game to your home screen again",
    moveTitle: "Which progress do we keep?", keepThis: "Keep this one", useMoved: "Use the moved one",
    // SPEC-014 review fix: the farewell page also shows the parents' code (iOS keeps a home-screen app's storage apart from Safari's: the move by link cannot reach it); updateNow: the web's answer to updateRequired
    moveCodeHint: "Or copy this code and paste it on the grown-ups page of the new game", moveCopy: "Copy", moveCopied: "Copied!", farewellPrivacy: "This page only moves your saves to the new site and sends nothing to us. The service that hosts this old address may log visits.", updateNow: "Update now", updateNeedsInternet: "Updating needs the internet. Check it and try again.", updateFailedNote: "The update isn't ready right now. Try again a little later.", updateAgain: "Didn't work — tap to try again",
    win: "YOU WIN!", winSub: "You hugged him lots of times, and he went home!", next: n => `Level ${n} ▶`,
    // SPEC-022: заголовок победы — папа (босс, набранное имя) снова добрый; «Ура!» друзей, пока он идёт домой; имена боссов
    kindAgain: n => `${n} is kind again!`, coinRain: "Coin rain!", rLineRain: "Coin rain", cheer: "Yay!", whoosh: "WHOOSH!", splash: "SPLASH!", freeze: "Freeze!", bonk: "Bonk!", yum: "Yum!", brr: "Brrr!", whee: "Whee!",
    bossNames: { park: "The park boss", field: "The coach", city: "The builder", school: "The grumpiest dad" },
    lose: n => `${n} won this time!`, loseSub: "Three rests this time. Try again!", loseNoCoins: "No coins this time",   // SPEC-110: the screen after the players' 3rd rest
    again: "Try again",
    big: "Grumpy dad", hug: "Hug! -1", bang: "BAM!", saved: "Saved!", out: "Going home to rest", back: "Back in the game!", resting: (n, t) => `${n}: resting… back in ${t}`, help: n => `${n}: HELP!`,
    touch1: "Drag your finger on the screen to run", touch2: "Player 1: finger on the left  •  Player 2: on the right",
    rotate: "Turn your device sideways ↻", me: "Me", botChip: "B", safe: "SAFE",
    player1: "Player 1", player2: "Player 2", ok: "OK",
    slots: { hair: "Hair", hat: "Hat", jacket: "Jacket", pants: "Pants", look: "Look" },
    // SPEC-013: online play — the menu item, the room screens, the picked names (an adjective and an animal: indices into the two lists of 16, each client says them in its own language)
    backToRoom: "Back to map",
    nextStarted: n => `${n} started the next level!`, joinNow: "Join", joinIn: n => `Joining in ${n}…`,   // SPEC-050
    hostMap: n => `${n}'s map`, shareLabel: "Coins for friends", shareChanged: (n, p) => `${n} now shares ${p}%`, rLevel: "Level", rFriendsBonus: "Friends bonus", rToFriends: "To friends", rYourShare: "Your share", openedForHost: (n, k) => `${n}: level ${k} is open!`, lateCoins: n => `From the level you missed: +${n} coins`, levelOpenNow: k => `Level ${k} is open!`, leaveRoomAsk: "Leave the room?",
    onlineAdj: ["Fast","Brave","Funny","Sleepy","Happy","Clever","Kind","Sneaky","Strong","Tiny","Fluffy","Lucky","Sparkly","Calm","Jolly","Golden"],
    onlineAnimal: ["Penguin","Wolf","Bear","Lion","Tiger","Rabbit","Dolphin","Hedgehog","Dragon","Dinosaur","Elephant","Octopus","Hippo","Beaver","Cat","Moose"],
    onlineName: (a, b) => `${I18N.en.onlineAdj[a] ?? ""} ${I18N.en.onlineAnimal[b] ?? ""}`.trim(),
    online: "Online", createRoom: "Create room", joinRoom: "Join", roomCode: "Room code", lockRoom: "Lock room", unlockRoom: "Unlock room", stepChoose: "Choose a level", stepWait: "Waiting for friends", roomLine: c => `Room ${c}`, inviteFriends: "Invite friends", changeLevel: "Change level", tellFriend: "Tell your friend the code, or send the link", ownerChoosing: n => `${n} is choosing a level…`, ownerAway: n => `Waiting for ${n} to come back…`,
    nobodyAsk: c => `Nobody has joined yet. Wait for friends or play with bots? Code: ${c}`, waitBtn: "Wait", playBots: "Play with bots", waitOwner: n => `Waiting for ${n} to start…`, reconnecting: "Reconnecting…", serverRestart: "The server is updating, back in a moment", removedFromRoom: "You left the room", startLevel: "Start", leaveRoom: "Leave", shareRoom: "Share", linkCopied: "Link copied", onlineNotice: { levelLocked: "Level locked", notOwner: "Owner only" }, shareMsg: c => `Come and play BeBeBe Atrapar with me! Room code: ${c}`, joinHint: "Type the room code", connecting: "Connecting…", backToMenu: "Back to menu", pickName: "Your name", youTag: "you", botName: "Bot", pingMs: n => `${n} ms`, netRows: {"ping":"Ping","jitter":"Jitter","snaps":"Snapshots/s","frames":"Frames/s","steps":"Steps/frame","corr":"Error px (last/max/jumps)","queue":"Room queue (depth/starved)","interp":"Interpolation (snaps/ms)","pred":"Predicted ✗ undone (pickups/hugs)"}, netCopy: "Copy", netCopied: "Copied", netOn: "Network panel: on", netOff: "Network panel: off", onlinePlaying: "Playing…", roomLockedNote: "Closed for new players",
    onlineErr: { roomNotFound: "There is no room with this code", roomFull: "This room is full", roomLocked: "This room is closed for new players", unreachable: "Can't reach the online server. Check the internet and try again", updateRequired: "The game needs an update to play online", updateRequiredApp: "Update the game in Google Play to play online", serverOlder: "The online game is being updated. Try again in a minute.", unavailable: "Online play is not available yet", needFull: "Creating a room needs the Full game", roomClosed: "The room was closed", rateLimited: "Too many tries. Wait a minute and try again", resting: "Online is resting. Please try again later.", other: "Something went wrong with the online game" },
    worlds: { park: "Park", field: "Football field", city: "City", school: "School", beach: "Beach", winter: "Winter" },
    // SPEC-030: имя мира как дополнение — с артиклем (en, es, pt), в винительном падеже (ru): «Finish the Park…», «Пройди Школу…»
    worldsObj: { park: "the Park", field: "the Football field", city: "the City", school: "the School", beach: "the Beach", winter: "the Winter" }, worldDone: (w, key) => `You finished the ${w}!`,
    // SPEC-042: the "New here!" card of a world — the title, the trick and the world's item (SPEC-043), one line each (the kids' voice: short, "Dad")
    newIn: w => `New in ${I18N.en.worldsObj[w]}!`,
    tipTrick: { park: "Run through a puddle and it goes SPLASH — Dad hears it from far away! Tiptoe to stay quiet.", field: "A sprinkler sprays now and then. Dad won't walk into the spray — and you can hide in it!",
      city: "A slow ice-cream truck drives around. Dad can't see through it — sneak along behind it!", school: "When the bell rings — freeze! Dad looks everywhere and sees anyone running.",
      beach: "Waves roll up the beach. They slow you down — and Dad won't go into the water!", winter: "Running leaves footprints in the snow, and Dad follows them. Tiptoe leaves none!" },
    tipItem: { park: "Lead Dad onto a banana peel: he slips and you can hug him from any side!", field: "Run into the football: it rolls away and bonks Dad!",
      city: "Find a cupcake: Dad can't resist and stops to eat it!", school: "Run into a paper plane: it flies off, and Dad turns to watch it!",
      beach: "Lead Dad onto the watermelon slice: he slides and falls!", winter: "Run into the snowballs: one flies at Dad and he freezes — Brrr!" },
    bonus: "Bonus", bonusUnlocked: "Bonus worlds unlocked!",
    items: { boots: "Speed boots!", cloak: "Invisible!", shield: "Shield!" }, blocked: "Blocked!", slip: "Whoops!",
    character: "Character", progressTab: "Progress", bag: "Bag", clothes: (n, m) => `Clothes: ${n} / ${m}`, buy: "Get", have: n => `You have: ${n} power ${n === 1 ? "hug" : "hugs"}`, wears: "wears", none: "None",
    gloves: { mittens: "Warm mittens", mega: "Mega hug mittens" }, gloveDesc: p => `Each hug takes ${p} hearts`,
    pack: n => `Pack: ${n} power hugs`, notEnough: "Not enough coins", resetCancel: "No, keep it", resetConfirm: "Yes, erase everything",
    victory: "Victory", nobodyOut: "Nobody had to rest", fast: t => `Fast: under ${t}`,
    megaHug: p => `Power hug! -${p}`, coinsWord: "coins",
    // SPEC-009: строки награды на экране победы
    buyFor: n => `Get for 🪙 ${n}`, tapAgain: "Tap again to get it",   // SPEC-009: гардероб
    itemsTab: "Items", wardrobeTab: "Wardrobe", upgradesTab: "Upgrades", upgMax: "Max",   // SPEC-017: + гардероб
    worldsDone: (n, max) => `Worlds finished: ${n} / ${max}`, comicSoon: "Comic coming soon",
    lockedLevel: n => `Win level ${n} first`, lockedBonus: "Win all levels of the main worlds to open", boss: "Boss",
    // SPEC-030: главные миры по порядку (аргументы — ключи миров; тексты — Claude)
    lockedWorld: (prev, next) => `Finish ${I18N.en.worldsObj[prev]} to open ${I18N.en.worldsObj[next]}!`, worldOpened: w => `${capFirst(I18N.en.worldsObj[w])} is open!`, done: "✔ Done!",   // SPEC-017: карта
    // SPEC-017: карточка уровня — строка про тип уровня и про босса (уровень 20); история — главы, «Как играть»
    typeLines: { classic: "Our own drawing — the very first map!", meadow: "Open grass — hide in the bushes!", village: "Little houses — sneak around the corners!",
      river: "A river with bridges — choose your way across!", rooms: "A big house — peek through the doors!", arena: "A ring to run around — get behind him!",
      maze: "A maze — find the way between the walls!" },
    // SPEC-022: строка карточки 20-го уровня — по истории Кости: в Школе самый злой папа, в других мирах — главный папа мира (босс)
    bossLine: { park: "Boss: the main dad of the Park. He is stronger than ordinary dads!", field: "Boss: the main dad of the Football field. He is stronger than ordinary dads!",
      city: "Boss: the main dad of the City. He is stronger than ordinary dads!", school: "The grumpiest dad! He can push several kids at once!" },
    // SPEC-022: заставки истории — кнопки («next» занято: кнопка следующего уровня), карточка «Спасибо» после финала
    sceneNext: "Next", sceneSkip: "Skip", thanks: "Thank you for playing!", creditsTitle: "Who made the game", creditsIdea: "Idea and story: Kostya, Italo and Marco", creditsMade: "Made by Andrei, with Claude",
    // SPEC-029: обучение — подписи страниц A, B, C (по клетке; A4 — клавиша или джойстик), последняя страница, кнопка «Тренировка»
    tut: {
      a: k => ["Sneak up behind Dad and hug him! Every hug takes away one angry heart.", "If Dad sees you, he pushes — and you fall down!",
        "A friend fell? Stand next to them to help them up. Friends help you too!", `Dad hears running behind him. Close to him, tiptoe! (${k})`],
      tiptoeKey: "hold Shift", tiptoeTouch: "tap 👣",
      b: ["Speed boots: you run faster!", "Invisibility cloak: Dad can't see you!", "Shield: Dad can't push you!",
        "Banana! Lead Dad onto it — he slips, and you can hug him from any side!"],
      c: ["Air kisses 💋: send one from far away. Dad loses half a heart and blushes!", "Rescue kit 🩹: fell down? Get up at once!",
        "Warm mittens: each hug takes 2 hearts. Mega mittens: 3!", "Win levels, get coins, and pick all this up in Character!"],
      d: ["Look closely on the levels: a sticker is hiding somewhere!", "Every sticker goes into your Album. Fill a page to get a surprise!",
        "Dad can be very funny! Try odd things and see what happens…", "Every funny moment is a secret in the Book of secrets. Find them all!"],
      ready: "You're ready! Let's make the dads kind again!", practice: "Practice",
      introLine: "Let's learn how to make the dads kind again!", introGo: "Let's learn!",   // SPEC-033: the How to play card
      // подсказки тренировки 1 (по шагам)
      g1rescue: "Your friend fell! Run to them and stand close to help them up.", g1sneak: k => `Now sneak behind Dad — tiptoe close to him! (${k})`,
      g1hug: "Hug him from behind — 3 times!",
      // подсказки тренировки 2 (по одной); клавиша или кнопка — по устройству
      g2item: "Grab an item!", g2banana: "Lead Dad onto a banana!", g2kiss: k => `Send an air kiss 💋 (${k})`, g2kit: k => `Use the rescue kit 🩹 to get up! (${k})`,
      kissKey: "press E", kissTouch: "tap the 💋 button", kitKey: "press Q", kitTouch: "tap 🩹"
    },
    pictures: "Pictures", sceneBack: "Back",   // SPEC-032: «Картинки» на «Как играть»; «◀ Назад» листалки
    chapters: { began: "How it began", ended: "How it ended" }, endedLocked: "Win level 20 at the School to read the ending", howToPlay: "How to play",
    // SPEC-041: effect(now, next) — что даёт улучшение сейчас → на следующем уровне (next = null на последнем); % — целые, секунды — с десятыми
    upg: { fastFeet: { name: "Fast feet", effect: (a, b) => `Speed +${a}%` + (b == null ? "" : ` → +${b}%`) },
      longItems: { name: "Long items", effect: (a, b) => `Items last +${a}%` + (b == null ? "" : ` → +${b}%`) },
      quickHelp: { name: "Quick help", effect: (a, b) => `Help up in ${a.toFixed(1)} s` + (b == null ? "" : ` → ${b.toFixed(1)} s`) } },
    upgNote: "Upgrades help players only, not the bots.",
    rw: { firstWin: "First win", replay: "Replay", newStars: "New stars", star: "Bonus stars", hugs: "Hugs", rescues: "Rescues", lastHug: "Last hug", badges: "Medals", rests: "Rests", total: "Total" },
    thrownOut: "Get out of my house!", friends: "Friends", tapToRename: "Tap a name to change it",
    extraRow: "Extra", rewardNew: "New in the wardrobe!", rewardMore: k => `+${k} more`, rewardFor: { kid: "For the kids", dad: "For Dad" }, rewardTry: "Try it on", extraFromPage: w => `Complete the ${w} page of the album`, extraFromSecrets: n => `Find ${n} secrets`,
    // SPEC-022: сердечки Большого — злость папы; имя по умолчанию — Папа (набранное имя остаётся: «злость <имя>»)
    defaultBig: "Dad", defaultBots: ["Bo", "Mia", "Tom", "Lulu"], anger: "Dad's anger", angerOf: n => `${n}'s anger`,
    kisses: "Air kisses", kissDesc: "Send from afar: ½ heart and he blushes", kissPack: n => `Pack: ${n} air kisses`,
    kissHave: n => `You have: ${n} ${n === 1 ? "kiss" : "kisses"}`, kissHit: "Mwah!", noKissHome: "Not from the house!", blush: "So shy!", scared: "Whoa!", snakeTitle: "The banana snake!", snakeTip: "This is the banana snake! She lives in the bushes and scares Dad, and then he is easy to hug.",
    kit: "Rescue kit", kitDesc: "Get up at once and play on", kitPack: n => `Pack: ${n} rescue kits`, kitHave: n => `You have: ${n} ${n === 1 ? "kit" : "kits"}`,
    kitUsed: "Back in the game!", kitHint: "Press 🩹 to get up!", kitKey1: "Q", kitKey2: "Shift ⇨", packShort: n => `📦 ×${n}`,
    types: { classic: "Our drawing", meadow: "Meadow", maze: "Maze", village: "Village", river: "River with bridges", rooms: "House with rooms", arena: "Ring arena" },
    levelIntro: (w, n, t) => `${w} · Level ${n}: ${t}`, levelIntroShort: (w, n, t) => `${w} · ${n}: ${t}`, levelIntroTiny: (w, n, t) => `${n}: ${t}`, worldStars: (n, max) => `⭐ ${n}/${max}`
  },
  es: {
    name: "Español",
    rules: n => [
      "Acercate a Papá POR DETRÁS y abrazalo: pierde un corazón enojado",
      "Si Papá te VE (rayo amarillo), te empuja y te caés",
      `Los otros chicos vienen y se quedan ${CFG.RESCUE_TIME} segundos al lado tuyo para ayudarte a levantarte`,
      `Si nadie te ayuda a levantarte en ${n} segundos, te vas a casa a descansar ${CFG.REST_TIME} segundos`,
      "En los arbustos no te ve. La casa de los chicos es segura: Papá no puede entrar",
      "Agarrá cosas: zapatillas, invisibilidad, escudo, banana para que Papá se resbale ¡y en cada mundo, su sorpresa!",
      I18N.es.ruleTiptoe
    ],
    ruleTiptoe: "Si corrés cerca de papá, te escucha: ¡andá en puntitas de pie!",
    heardHint: k => `¡Papá te escuchó correr! Cerca de él andá en puntitas: mantené ${k}`, heardKey1: "⇦ Shift", heardKey2: "/",
    foundIt: "¡Lo encontraste!",   // SPEC-076: the banner when a hidden sticker is picked up (the place of the "heard" plate)
    foundBy: n => `¡${n} encontró una figurita!`,   // SPEC-076: a friend in the online room took the level's sticker (the toast place)
    albumCount: (n, m) => `Álbum: ${n} / ${m}`, albumLevel: n => `Nivel ${n}`, albumHint: (n, w) => `Escondida en el nivel ${n}: ${w}. ¡Buscá bien!`, albumDone: "¡Completo!",   // SPEC-076: the album, its page lines and the texts of a slot
    // SPEC-077: the twelve joke secrets (CFG.SECRETS.list ids) — the note, the Book of secrets and the words of the jokes
    secretNew: "¡Secreto nuevo!", secretsTitle: "Libro de secretos", secretsCount: (n, m) => `Secretos: ${n} / ${m}`,
    secretName: { sleepy: "Papá dormilón", dizzy: "¡Vueltas y vueltas!", grouphug: "¡Abrazo grupal!", doublekiss: "¡Muac-muac!", banana2: "¡Otra vez!", closecall: "¡Justo a tiempo!", puddles: "Fiesta de charcos", goal: "¡GOL!", icecream: "¡Helado!", statues: "Estatuas", surf: "¡A surfear!", snowdad: "Papá de nieve" },
    secretHint: { sleepy: "Dejá a Papá caminar solo un rato…", dizzy: "¡Girá y girá!", grouphug: "¡Abracen a Papá juntos!", doublekiss: "Dale un beso a un papá colorado", banana2: "Dos bananas, un papá", closecall: "Salí de la casa de Papá en el último segundo", puddles: "Chapoteá en muchos charcos", goal: "Pateá la pelota al arco", icecream: "Esperá junto al camión de helados", statues: "Quedate como estatua en cada campana", surf: "Quedate en el agua cuando vengan las olas", snowdad: "¡Bolas de nieve para Papá!" },
    secretLine: { sleepy: "Papá bostezó y se puso a roncar.", dizzy: "¡Todo da vueltas!", grouphug: "¡A Papá lo abrazaron entre dos!", doublekiss: "Papá se enamoró con dos besos.", banana2: "Papá se resbaló otra vez.", closecall: "¡Por poco te echa!", puddles: "¡Chapa-chapa-chapa!", goal: "¡La pelota en la red!", icecream: "¡Qué rico helado!", statues: "¡La mejor estatua!", surf: "¡Agarró una ola!", snowdad: "Papá con gorro de nieve." },
    secretWord: { grouphug: "¡Abrazo grupal!", doublekiss: "¡MUAC-MUAC!", banana2: "¿¡Otra vez!?", closecall: "¡Uf! ¡Justo a tiempo!", puddles: "¡Chapa-chapa!", goal: "¡GOL!", statues: "¡Mejor estatua!", surf: "¡A surfear!", snowdad: "¡Brrr!" },
    heardHintTouch: t => `¡Papá te escuchó correr! ${t}`, tiptoeTap: "Tocá 👣 para ir en puntitas",
    level: "Nivel", lvShort: "Niv.", onePlayer: "1 jugador", twoPlayers: "2 jugadores",
    controls1: "Teclado: Jugador 1 — W A S D, Jugador 2 — flechas  •  P — pausa  •  M — sonido  •  L — idioma",
    controls2: "Tablet/celu: deslizá el dedo  •  Joystick: palanca, A — elegir, B — volver, LB/RB — mundos",
    pause: "Pausa", play: "Jugar", resume: "Seguir", story: "Historia", map: "Mapa", home: "Inicio",
    glLost: "Tocá para seguir", updateReady: "Hay una versión nueva — tocá para actualizar", oops: "¡Uy! Algo salió mal", restartLevel: "Reiniciar nivel",   // SPEC-025: карточка ошибки (Продолжить — resume)
    // SPEC-025 phase 2: las notas del guardado, la pregunta para adultos y la página para adultos
    saveRecovered: "Arreglamos tu partida con una copia", freshStart: "No pudimos leer tu partida, así que empezamos una nueva", noSave: "Este dispositivo no está guardando el progreso", savedElsewhere: "El juego se cambió en otra ventana. Mostramos la partida más nueva.",
    parentsGate: (a, b) => `Para adultos: ¿cuánto es ${a} por ${b}?`, numberWords: ["tres", "cuatro", "cinco", "seis", "siete", "ocho", "nueve"], gateWrong: "No es así. Probá con esta otra",
    qualityAuto: "Auto", qualityHigh: "Alta", qualityMedium: "Media", qualityLow: "Baja",
    // SPEC-075: la pantalla de Ajustes, el aviso de calidad en el inicio
    settings: "Ajustes", settingsGame: "Juego", settingsPicture: "Imagen", settingsMusic: "Música", settingsSounds: "Sonidos", settingsLanguage: "Idioma", on: "Sí", off: "No",
    qualityNow: (tier, simple) => `Ahora: ${tier}${simple ? " · simplificada para jugar fluido" : ""}`, qualityNote: "Imagen simplificada para jugar fluido · Cambiar",
    settingsFullLine: "Todos los mundos y niveles, para siempre", settingsUnlock: "Desbloquear todo", settingsGrownLine: "Pasar el progreso, copias, borrar", settingsOpen: "Abrir",
    // SPEC-075: la pantalla para adultos (tres cajas: un título corto, una línea, los botones)
    grownDevice: "A otro dispositivo", grownDeviceLine: "El código de progreso lleva estrellas, monedas y ropa.", grownCopies: "Copias", grownCopiesLine: "El juego guarda copias viejas. Se puede deshacer un borrado.",
    grownThis: "Este dispositivo", grownThisLine: "Borra todo: progreso, copias y ajustes. No se puede deshacer.",
    grownCopy: "Copiar código", grownPaste: "Pegar código", grownRestore: "Recuperar", grownReset: "Reiniciar", grownUndo: "Deshacer", grownErase: "Borrar todo",
    // SPEC-045: el Juego completo
    moreWorlds: "¡Te esperan más mundos! Pedile a un adulto.", fullGame: "Juego completo", fullGameOpens: ["Todos los mundos", "Los mundos extra", "Crear partidas en línea"],
    fullGameTerms: "Una sola compra, sin anuncios ni suscripciones", fullGameFriends: "Tus amigos con la versión gratis igual pueden unirse a tus partidas en línea.", fullGameOwned: "✓ Este dispositivo tiene el Juego completo",
    getFull: "Conseguir el juego completo", restorePurchase: "Restaurar compra", soonInApp: "Pronto disponible en la app",
    forGrownUps: "Para adultos", codeCopied: "Código copiado",
    // SPEC-086: la política de privacidad — UN texto (ver en); voseo
    privacyTitle: "Política de privacidad", privacyBtn: "Privacidad", privacyWeb: u => `También en la web: ${u}`,
    privacyText: ({ publisher: who, contact, date }) => [
      { id: "summary", h: "En pocas palabras", p: [
        `${who} hace BeBeBe Atrapar, un juego para que los chicos y las familias jueguen juntos. Acá contamos qué guarda el juego, qué envía y quién se ocupa de las partes que necesitan internet.`,
        "El juego funciona en tu dispositivo. Solo habla con nuestro sitio web y nuestro servidor en línea: cuando jugás en línea con amigos y para ver si hay una versión nueva. No hace falta una cuenta, y no hay publicidad, análisis ni seguimiento."] },
      { id: "device", h: "Lo que queda en el dispositivo", p: [
        "El progreso (niveles, estrellas, monedas, cosas de la tienda, looks), los nombres que se escriben para los jugadores y para Papá, el idioma y los ajustes se guardan en tu propio dispositivo: en el almacenamiento del navegador o, en la app de Android, en el de la app. Nosotros no los recibimos, salvo las pocas cosas que se detallan en \"Jugar en línea con amigos\".",
        "En el dispositivo también quedan algunas copias de seguridad de la partida y una lista corta de los últimos errores técnicos. La lista no tiene nombres y nunca se envía.",
        "En Android, si la copia de seguridad del teléfono está activada, Android puede copiar la partida, con los nombres escritos, en la cuenta de Google de la familia. Esa copia va solo del teléfono a tu cuenta de Google: nosotros nunca la recibimos.",
        "Si jugaste en una dirección anterior del juego, al pasar a la dirección nueva la partida viaja, con los nombres escritos, en la parte de la dirección web que va después del signo #. El navegador nunca envía esa parte a un servidor, así que no la recibimos."] },
      { id: "online", h: "Jugar en línea con amigos", p: [
        "Solo cuando un chico abre el juego en línea, nuestro servidor guarda las elecciones hechas en la sala, mientras la sala siga abierta: un nombre elegido de las listas del juego (dos palabras, nunca un nombre escrito), el look con hasta dos accesorios divertidos, los objetos, las cantidades de equipo y las mejoras que lleva al nivel, si juega el juego gratis o el completo, los niveles que abrió el dueño de la sala y el elegido, el porcentaje de monedas que el dueño reparte a los amigos, los botones que aprieta durante un nivel y qué figuritas escondidas ya tiene (para que la sala no esconda una que ya es suya). Del dueño de la sala, la sala también recibe qué niveles están abiertos y ganados y las estrellas de cada uno, para que todos vean el mismo mapa. Cuando termina un nivel, las monedas, abrazos y estrellas de cada chico se guardan hasta que su dispositivo confirma que los recibió (si se cortó la conexión, hasta que vuelva), hasta que deja la sala o hasta que se cierre la sala, y la sala guarda códigos mezclados (hashes) de los chicos que el dueño sacó. Todo se borra junto con la sala. También se envía la versión del juego, para que a los juegos que no coinciden se les pida actualizar.",
        "Con un accesorio puesto, la sala puede saber que el chico completó una página del álbum o encontró 4, 8 o 12 secretos. La sala nunca ve el resto de la partida ni los otros accesorios que tiene el chico.",
        "Si la conexión se corta un momento, un código al azar que vive solo durante la visita le permite al chico volver a su lugar. El servidor guarda solamente una versión mezclada de ese código (un hash); el código en sí lo tiene solo la conexión abierta.",
        "La sala se borra 2 minutos después de que se fueron todos, o después de 15 minutos sin actividad, y con ella se va todo lo que guardaba. De un nivel no se guarda nada mientras se juega.",
        "Para frenar abusos, el servidor cuenta cuántas salas y entradas vienen de la misma red. Para eso usa un código mezclado que cambia todos los días y se arma con la dirección de la red; la dirección en sí no se guarda ni se escribe en ningún registro, y el código se olvida media hora después de que se cierra la última sala.",
        "Los registros del servidor solo tienen nombres de eventos y números: ni nombres, ni códigos, ni direcciones. También contamos, sin ningún dato personal, cuántas salas y jugadores hay en línea, cuántas salas se crearon hoy y cuántas conexiones se rechazaron o mandaron algo que el juego no pudo leer."] },
      { id: "never", h: "Lo que nunca recolectamos", p: [
        "No recolectamos cuenta, correo electrónico, ubicación, fotos, grabaciones del micrófono ni contactos. No usamos publicidad, análisis, seguimiento ni cookies, y el juego no muestra nada de otras empresas.",
        "Los nombres que un chico escribe en el juego quedan en ese dispositivo: no se envían a nuestro servidor. En línea, los chicos aparecen con nombres elegidos de las listas del juego. El juego no tiene chat, ni texto libre entre jugadores, ni listas de amigos, y las salas son privadas: se entra con el código."] },
      { id: "provider", h: "Quién lo hace funcionar", p: [
        "El sitio web y el servidor en línea funcionan en Cloudflare, que trabaja para nosotros como proveedor de servicios. Como cualquier proveedor de red, ve las conexiones que le llegan (por ejemplo la dirección de internet, el tamaño y la hora) para entregar y proteger el servicio. Nosotros no recibimos esa información.",
        "Una sala funciona en la ubicación de Cloudflare más cercana al chico que la creó, que puede estar en otro país."] },
      { id: "updates", h: "Actualizaciones del juego en la app de Android", p: [
        "De vez en cuando la app le pregunta a nuestro sitio web si hay una versión nueva del juego y la descarga si la hay. El pedido no lleva nada que identifique al chico ni al teléfono, solo lo que lleva cualquier descarga de una app, como el nombre de la app y la versión de Android."] },
      { id: "erase", h: "Borrar los datos", p: [
        "Un adulto puede borrar el progreso, los nombres y los ajustes que el juego guarda en este dispositivo: en la pantalla \"Para adultos\" (se abre desde Ajustes), tocá \"Borrar todo\" (\"Borrar todos los datos de este dispositivo\"). Desinstalar la app o borrar los datos del navegador también lo hace.",
        "Una copia que Android hizo en la cuenta de Google de la familia se administra en los ajustes de esa cuenta. En nuestro servidor no queda nada de un chico cuando se cierra la sala, así que no hay nada más para pedirnos que borremos."] },
      { id: "children", h: "Los chicos", p: [
        "El juego está hecho para chicos y para que jueguen en familia. Los adultos deciden qué queda en el dispositivo. No recolectamos a sabiendas información personal de chicos, y el juego no pide ninguna."] },
      { id: "changes", h: "Cambios en esta política", p: [
        `Cuando el juego cambie lo que guarda o envía, cambiamos este texto en la misma actualización. Este texto se cambió por última vez el ${date}.`] },
      { id: "contact", h: "Contacto", p: [
        `Publicado por: ${who}. Para consultas o pedidos sobre privacidad, escribí a ${contact}.`] }
    ],
    importConfirm: "¿Reemplazar el progreso de este dispositivo con el código?", codeTooNew: "Este código es de una versión más nueva del juego", codeBad: "Este código no funciona. Revisalo y probá de nuevo",
    resetAsk: "¿Borrar todo el progreso?", leaveAsk: "¿Salir del juego?", yes: "Sí", no: "No", exit: "Salir", restoreCopy: "Volver a una copia anterior", eraseAll: "Borrar todos los datos de este dispositivo", eraseFailed: "No se pudo borrar: este dispositivo guardó algunos datos. ¿Probás de nuevo?", errorLog: "Errores", copy: "Copiar", version: "Versión",
    // SPEC-049: the card after a quit first-launch tutorial
    tutorialResume: "¿Terminamos de aprender a jugar?", tutorialResumeYes: "¡Sí!", tutorialResumeLater: "Después",
    siteMoved: "¡El juego se mudó!", tapContinue: "Tocá para continuar", reinstallHint: "Abrí el nuevo enlace y volvé a agregar el juego a tu pantalla de inicio",
    moveTitle: "¿Qué progreso guardamos?", keepThis: "Quedarme con este", useMoved: "Usar el que llegó",
    moveCodeHint: "O copiá este código y pegalo en la página de los grandes del juego nuevo", moveCopy: "Copiar", moveCopied: "¡Copiado!", farewellPrivacy: "Esta página solo pasa tus partidas al sitio nuevo y no nos envía nada. El servicio que aloja esta dirección vieja puede registrar las visitas.", updateNow: "Actualizar ahora", updateNeedsInternet: "Para actualizar hace falta internet. Revisalo y probá de nuevo.", updateFailedNote: "La actualización no está lista ahora. Probá de nuevo en un rato.", updateAgain: "No salió — tocá para probar de nuevo",
    win: "¡GANARON!", winSub: "¡Lo abrazaron muchas veces y se fue a su casa!", next: n => `Nivel ${n} ▶`,
    kindAgain: n => `¡${n} volvió a ser bueno!`, coinRain: "¡Lluvia de monedas!", rLineRain: "Lluvia de monedas", cheer: "¡Bien!", whoosh: "¡FIUUU!", splash: "¡CHAPA!", freeze: "¡Quietos!", bonk: "¡Toc!", yum: "¡Ñam!", brr: "¡Brrr!", whee: "¡Wiii!",
    bossNames: { park: "El jefe del parque", field: "El entrenador", city: "El albañil", school: "El papá más enojado" },
    lose: n => `¡${n} ganó esta vez!`, loseSub: "Tres descansos esta vez. ¡Probemos otra vez!", loseNoCoins: "Sin monedas esta vez",
    again: "Otra vez",
    big: "Papá gruñón", hug: "¡Abrazo! -1", bang: "¡PUM!", saved: "¡Salvado!", out: "Me voy a descansar", back: "¡De vuelta!", resting: (n, t) => `${n}: descansando… volvés en ${t}`, help: n => `${n}: ¡AYUDA!`,
    touch1: "Deslizá el dedo por la pantalla para correr", touch2: "Jugador 1: dedo a la izquierda  •  Jugador 2: a la derecha",
    rotate: "Girá el dispositivo ↻", me: "Yo", botChip: "B", safe: "ZONA SEGURA",
    player1: "Jugador 1", player2: "Jugador 2", ok: "Listo",
    slots: { hair: "Pelo", hat: "Gorro", jacket: "Campera", pants: "Pantalón", look: "Aspecto" },
    // SPEC-013: online play — the menu item, the room screens, the picked names (an adjective and an animal: indices into the two lists of 16, each client says them in its own language)
    backToRoom: "Volver al mapa",
    nextStarted: n => `¡${n} empezó el siguiente nivel!`, joinNow: "Entrar", joinIn: n => `Entrando en ${n}…`,
    hostMap: n => `Mapa de ${n}`, shareLabel: "Monedas para amigos", shareChanged: (n, p) => `${n} ahora comparte el ${p}%`, rLevel: "Nivel", rFriendsBonus: "Bonus de amigos", rToFriends: "Para los amigos", rYourShare: "Tu parte", openedForHost: (n, k) => `${n}: ¡nivel ${k} abierto!`, lateCoins: n => `Del nivel que te perdiste: +${n} monedas`, levelOpenNow: k => `¡Nivel ${k} abierto!`, leaveRoomAsk: "¿Salir de la sala?",
    onlineAdj: ["Rápido","Valiente","Divertido","Dormilón","Feliz","Listo","Bondadoso","Sigiloso","Fuerte","Pequeño","Peludo","Afortunado","Brillante","Tranquilo","Alegre","Dorado"],
    onlineAnimal: ["Pingüino","Lobo","Oso","León","Tigre","Conejo","Delfín","Erizo","Dragón","Dinosaurio","Elefante","Pulpo","Hipopótamo","Castor","Gato","Alce"],
    onlineName: (a, b) => `${I18N.es.onlineAnimal[b] ?? ""} ${I18N.es.onlineAdj[a] ?? ""}`.trim(),
    online: "Online", createRoom: "Crear sala", joinRoom: "Unirse", roomCode: "Código de sala", lockRoom: "Cerrar sala", unlockRoom: "Abrir sala", stepChoose: "Elegí un nivel", stepWait: "Esperando amigos", roomLine: c => `Sala ${c}`, inviteFriends: "Invitar amigos", changeLevel: "Cambiar nivel", tellFriend: "Decile el código a tu amigo, o mandale el link", ownerChoosing: n => `${n} está eligiendo un nivel…`, ownerAway: n => `Esperando que vuelva ${n}…`,
    nobodyAsk: c => `Todavía no entró nadie. ¿Esperás a tus amigos o jugás con bots? Código: ${c}`, waitBtn: "Esperar", playBots: "Jugar con bots", waitOwner: n => `Esperando que ${n} empiece…`, reconnecting: "Reconectando…", serverRestart: "El servidor se está actualizando, ya volvemos", removedFromRoom: "Saliste de la sala", startLevel: "Empezar", leaveRoom: "Salir", shareRoom: "Compartir", linkCopied: "Enlace copiado", onlineNotice: { levelLocked: "Nivel cerrado", notOwner: "Solo el dueño" }, shareMsg: c => `¡Vení a jugar BeBeBe Atrapar conmigo! Código de sala: ${c}`, joinHint: "Escribí el código de la sala", connecting: "Conectando…", backToMenu: "Volver al menú", pickName: "Tu nombre", youTag: "vos", botName: "Bot", pingMs: n => `${n} ms`, netRows: {"ping":"Ping","jitter":"Variación","snaps":"Instantáneas/s","frames":"Cuadros/s","steps":"Pasos/cuadro","corr":"Error px (último/máx/saltos)","queue":"Cola de la sala (largo/vacíos)","interp":"Interpolación (inst./ms)","pred":"Predicho ✗ deshecho (cosas/abrazos)"}, netCopy: "Copiar", netCopied: "Copiado", netOn: "Red: sí", netOff: "Red: no", onlinePlaying: "Jugando…", roomLockedNote: "Cerrada para nuevos jugadores",
    onlineErr: { roomNotFound: "No hay ninguna sala con este código", roomFull: "Esta sala está llena", roomLocked: "Esta sala está cerrada para nuevos jugadores", unreachable: "No se puede llegar al servidor online. Revisá internet y probá de nuevo", updateRequired: "El juego necesita una actualización para jugar online", updateRequiredApp: "Actualizá el juego en Google Play para jugar online", serverOlder: "El juego online se está actualizando. Probá de nuevo en un minuto.", unavailable: "El juego online todavía no está disponible", needFull: "Crear una sala necesita el Juego completo", roomClosed: "La sala se cerró", rateLimited: "Demasiados intentos. Esperá un minuto y probá de nuevo", resting: "El modo online está descansando. Probá de nuevo más tarde.", other: "Algo salió mal con el juego online" },
    worlds: { park: "Parque", field: "Cancha", city: "Ciudad", school: "Escuela", beach: "Playa", winter: "Invierno" },
    worldsObj: { park: "el Parque", field: "la Cancha", city: "la Ciudad", school: "la Escuela", beach: "la Playa", winter: "el Invierno" }, worldDone: (w, key) => `¡Terminaste ${w}!`,
    newIn: w => `¡Novedad en ${I18N.es.worldsObj[w]}!`,
    tipTrick: { park: "Si corrés por un charco, ¡CHAPA! Papá lo escucha de lejos. ¡Pasá en puntitas!", field: "A veces un regador echa agua. Papá no entra en el chorro, ¡y vos podés esconderte adentro!",
      city: "Un camión de helados pasa despacito. Papá no ve a través de él: ¡andá escondido detrás!", school: "Cuando suena la campana, ¡quietos! Papá mira por todos lados y ve a cualquiera que corra.",
      beach: "Las olas suben por la playa. Te frenan, ¡y Papá no se mete en el agua!", winter: "Si corrés dejás huellas en la nieve, y Papá las sigue. ¡En puntitas no dejás ninguna!" },
    tipItem: { park: "Hacé que Papá pise una cáscara de banana: se resbala y podés abrazarlo desde cualquier lado.", field: "Corré hacia la pelota: sale rodando y le pega a Papá.",
      city: "Encontrá un cupcake: ¡Papá no se resiste y para a comérselo!", school: "Corré hacia el avioncito de papel: sale volando y Papá se da vuelta a mirarlo.",
      beach: "Hacé que Papá pise la sandía: ¡se resbala y se cae!", winter: "Corré hacia las bolas de nieve: una le da a Papá y se congela. ¡Brrr!" },
    bonus: "Bonus", bonusUnlocked: "¡Se abrieron los mundos bonus!",
    items: { boots: "¡Zapatillas veloces!", cloak: "¡Invisible!", shield: "¡Escudo!" }, blocked: "¡Bloqueado!", slip: "¡Upa!",
    character: "Personaje", progressTab: "Progreso", bag: "Mochila", clothes: (n, m) => `Ropa: ${n} / ${m}`, buy: "Conseguir", have: n => `Tenés: ${n} ${n === 1 ? "abrazo potente" : "abrazos potentes"}`, wears: "usa", none: "Nada",
    gloves: { mittens: "Mitones abrigados", mega: "Mitones del abrazo gigante" }, gloveDesc: p => `Cada abrazo saca ${p} corazones`,
    pack: n => `Paquete: ${n} abrazos potentes`, notEnough: "No te alcanzan las monedas", resetCancel: "No, dejalo", resetConfirm: "Sí, borrar todo",
    victory: "Victoria", nobodyOut: "Nadie tuvo que descansar", fast: t => `Rápido: menos de ${t}`,
    megaHug: p => `¡Abrazo potente! -${p}`, coinsWord: "monedas",
    buyFor: n => `Conseguir por 🪙 ${n}`, tapAgain: "Tocá otra vez para conseguirlo",
    itemsTab: "Cosas", wardrobeTab: "Ropa", upgradesTab: "Mejoras", upgMax: "Máximo",
    worldsDone: (n, max) => `Mundos terminados: ${n} / ${max}`, comicSoon: "El cómic llega pronto",
    lockedLevel: n => `Primero ganá el nivel ${n}`, lockedBonus: "Ganá todos los niveles de los mundos principales para abrirlo", boss: "Jefe",
    lockedWorld: (prev, next) => `¡Terminá ${I18N.es.worldsObj[prev]} para abrir ${I18N.es.worldsObj[next]}!`,
    worldOpened: w => `¡${capFirst(I18N.es.worldsObj[w])} está ${["field", "city", "school", "beach"].includes(w) ? "abierta" : "abierto"}!`, done: "✔ ¡Listo!",   // род — по ключу мира
    typeLines: { classic: "¡Nuestro dibujo, el primer mapa de todos!", meadow: "Pasto abierto: ¡escondete en los arbustos!", village: "Casitas: ¡andá a escondidas por las esquinas!",
      river: "Un río con puentes: ¡elegí por dónde cruzar!", rooms: "Una casa grande: ¡espiá por las puertas!", arena: "Una pista en ronda: ¡ponete detrás de él!",
      maze: "Un laberinto: ¡buscá el camino entre las paredes!" },
    bossLine: { park: "Jefe: el papá principal del Parque. ¡Es más fuerte que los papás comunes!", field: "Jefe: el papá principal de la Cancha. ¡Es más fuerte que los papás comunes!",
      city: "Jefe: el papá principal de la Ciudad. ¡Es más fuerte que los papás comunes!", school: "¡El papá más enojado! ¡Puede empujar a varios chicos a la vez!" },
    sceneNext: "Siguiente", sceneSkip: "Saltar", thanks: "¡Gracias por jugar!", creditsTitle: "Quién hizo el juego", creditsIdea: "Idea e historia: Kostya, Italo y Marco", creditsMade: "Hecho por Andrei, con Claude",
    tut: {
      a: k => ["¡Acercate a Papá por detrás y abrazalo! Cada abrazo le saca un corazón enojado.", "Si Papá te ve, te empuja… ¡y te caés!",
        "¿Se cayó un amigo? Parate al lado para ayudarlo a levantarse. ¡Tus amigos también te ayudan!", `Papá escucha si corrés detrás de él. Cerca de él, ¡andá en puntitas! (${k})`],
      tiptoeKey: "mantené Shift", tiptoeTouch: "tocá 👣",
      b: ["Zapatillas veloces: ¡corrés más rápido!", "Capa de invisibilidad: ¡Papá no te ve!", "Escudo: ¡Papá no te puede empujar!",
        "¡Banana! Llevá a Papá hasta ella: se resbala, ¡y lo podés abrazar de cualquier lado!"],
      c: ["Besitos voladores 💋: mandá uno de lejos. ¡Papá pierde medio corazón y se pone colorado!", "Curita mágica 🩹: ¿te caíste? ¡Levantate al toque!",
        "Mitones abrigados: cada abrazo saca 2 corazones. ¡Los mitones gigantes, 3!", "¡Ganá niveles, juntá monedas y conseguí todo esto en Personaje!"],
      d: ["¡Mirá bien en los niveles: en algún lado se esconde una figurita!", "Cada figurita va a tu Álbum. ¡Completá una página y llevate una sorpresa!",
        "¡Papá puede ser muy gracioso! Probá cosas raras y mirá qué pasa…", "Cada momento gracioso es un secreto del Libro de secretos. ¡Encontralos todos!"],
      ready: "¡Ya estás listo! ¡Vamos a hacer que los papás vuelvan a ser buenos!", practice: "Practicar",
      introLine: "¡Aprendamos a hacer que los papás vuelvan a ser buenos!", introGo: "¡A aprender!",
      g1rescue: "¡Tu amigo se cayó! Corré hasta él y quedate cerca para ayudarlo a levantarse.", g1sneak: k => `Ahora acercate a Papá por detrás: ¡en puntitas cerca de él! (${k})`,
      g1hug: "¡Abrazalo por detrás, 3 veces!",
      g2item: "¡Agarrá un objeto!", g2banana: "¡Llevá a Papá hasta una banana!", g2kiss: k => `Mandá un besito volador 💋 (${k})`, g2kit: k => `¡Usá la curita mágica 🩹 para levantarte! (${k})`,
      kissKey: "apretá E", kissTouch: "tocá el botón 💋", kitKey: "apretá Q", kitTouch: "tocá 🩹"
    },
    pictures: "Dibujos", sceneBack: "Atrás",
    chapters: { began: "Cómo empezó", ended: "Cómo terminó" }, endedLocked: "Ganá el nivel 20 de la Escuela para leer el final", howToPlay: "Cómo se juega",
    upg: { fastFeet: { name: "Pies rápidos", effect: (a, b) => `Velocidad +${a}%` + (b == null ? "" : ` → +${b}%`) },
      longItems: { name: "Cosas duraderas", effect: (a, b) => `Duran +${a}%` + (b == null ? "" : ` → +${b}%`) },
      quickHelp: { name: "Ayuda rápida", effect: (a, b) => `Levantás en ${a.toFixed(1).replace(".", ",")} s` + (b == null ? "" : ` → ${b.toFixed(1).replace(".", ",")} s`) } },
    upgNote: "Las mejoras ayudan solo a los jugadores, no a los bots.",
    rw: { firstWin: "Primera vez", replay: "Repetición", newStars: "Estrellas nuevas", star: "Estrellitas", hugs: "Abrazos", rescues: "Rescates", lastHug: "Último abrazo", badges: "Medallas", rests: "Descansos", total: "Total" },
    thrownOut: "¡Fuera de mi casa!", friends: "Amigos", tapToRename: "Tocá un nombre para cambiarlo",
    extraRow: "Extra", rewardNew: "¡Nuevo en la ropa!", rewardMore: k => `+${k} más`, rewardFor: { kid: "Para los chicos", dad: "Para papá" }, rewardTry: "Probalo", extraFromPage: w => `Completá la página «${w}» del álbum`, extraFromSecrets: n => `Encontrá ${n} secretos`,
    defaultBig: "Papá", defaultBots: ["Tito", "Mora", "Lupe", "Facu"], anger: "Enojo de papá", angerOf: n => `Enojo de ${n}`,
    kisses: "Besitos voladores", kissDesc: "Mandalo de lejos: ½ corazón y se pone colorado", kissPack: n => `Paquete: ${n} besitos voladores`,
    kissHave: n => `Tenés: ${n} ${n === 1 ? "besito" : "besitos"}`, kissHit: "¡Muak!", noKissHome: "¡Desde la casita no!", blush: "¡Qué vergüenza!", scared: "¡Uy, qué susto!", snakeTitle: "¡La víbora banana!", snakeTip: "¡Esta es la víbora banana! Vive en los arbustos y asusta a Papá: así es fácil abrazarlo.",
    kit: "Curita mágica", kitDesc: "Levantate al toque y seguí jugando", kitPack: n => `Paquete: ${n} curitas`, kitHave: n => `Tenés: ${n} ${n === 1 ? "curita" : "curitas"}`,
    kitUsed: "¡De vuelta al juego!", kitHint: "¡Tocá 🩹 para levantarte!", kitKey1: "Q", kitKey2: "Shift ⇨", packShort: n => `📦 ×${n}`,
    types: { classic: "Nuestro dibujo", meadow: "Pradera", maze: "Laberinto", village: "Pueblito", river: "Río con puentes", rooms: "Casa con cuartos", arena: "Arena" },
    levelIntro: (w, n, t) => `${w} · Nivel ${n}: ${t}`, levelIntroShort: (w, n, t) => `${w} · ${n}: ${t}`, levelIntroTiny: (w, n, t) => `${n}: ${t}`, worldStars: (n, max) => `⭐ ${n}/${max}`
  },
  // SPEC-028: português do Brasil — «você», короткие простые фразы; слова игры: abraço, Papai, bonzinho, bravo, moedas, kit de resgate,
  // beijinhos, cupcake; Большой — Grandão; уровень — «fase» (так говорят в играх); сильная обнимашка — superabraço
  pt: {
    name: "Português",
    rules: n => [
      "Chegue POR TRÁS do Papai e dê um abraço: ele perde um coração bravo",
      "Se o Papai te VÊ (raio amarelo), ele te empurra e você cai",
      `As outras crianças vêm e ficam ${CFG.RESCUE_TIME} segundos do seu lado para te levantar`,
      `Se ninguém te ajudar a levantar em ${n} s, você vai para casa descansar ${CFG.REST_TIME} s`,
      "Nos arbustos ele não te vê. A casa das crianças é segura: o Papai não entra",
      "Pegue itens: botas, invisibilidade, escudo, banana para o Papai escorregar — e em cada mundo uma surpresa!",
      I18N.pt.ruleTiptoe
    ],
    ruleTiptoe: "Correu perto do Papai? Ele escuta — ande na ponta dos pés!",
    // SPEC-028: на бразильской клавиатуре (ABNT2) на клавише «/» американской раскладки написано «;»
    heardHint: k => `O Papai ouviu você correr! Perto dele, ande na ponta dos pés: segure ${k}`, heardKey1: "⇦ Shift", heardKey2: "/ (;)",
    foundIt: "Achou!",   // SPEC-076: the banner when a hidden sticker is picked up (the place of the "heard" plate)
    foundBy: n => `${n} achou uma figurinha!`,   // SPEC-076: a friend in the online room took the level's sticker (the toast place)
    albumCount: (n, m) => `Álbum: ${n} / ${m}`, albumLevel: n => `Fase ${n}`, albumHint: (n, w) => `Escondida na fase ${n}: ${w}. Procure bem!`, albumDone: "Completo!",   // SPEC-076: the album, its page lines and the texts of a slot
    // SPEC-077: the twelve joke secrets (CFG.SECRETS.list ids) — the note, the Book of secrets and the words of the jokes
    secretNew: "Segredo novo!", secretsTitle: "Livro de segredos", secretsCount: (n, m) => `Segredos: ${n} / ${m}`,
    secretName: { sleepy: "Papai sonolento", dizzy: "Roda e roda", grouphug: "Abraço em grupo!", doublekiss: "Muá-muá!", banana2: "De novo!", closecall: "Em cima da hora!", puddles: "Festa de poças", goal: "GOL!", icecream: "Sorvete!", statues: "Estátuas", surf: "Hora do surfe", snowdad: "Papai de neve" },
    secretHint: { sleepy: "Deixe o Papai passear sozinho um tempo…", dizzy: "Gire, gire, gire!", grouphug: "Abracem o Papai juntos!", doublekiss: "Dê um beijo no Papai vermelho", banana2: "Duas bananas, um papai", closecall: "Saia da casa do Papai no último segundo", puddles: "Pule em muitas poças", goal: "Chute a bola no gol", icecream: "Espere perto do carrinho de sorvete", statues: "Fique parado como estátua a cada sino", surf: "Fique na água quando as ondas vierem", snowdad: "Bolas de neve para o Papai!" },
    secretLine: { sleepy: "O Papai bocejou e começou a roncar.", dizzy: "Tudo está girando!", grouphug: "O Papai foi abraçado por dois!", doublekiss: "O Papai se apaixonou com dois beijos.", banana2: "O Papai escorregou de novo.", closecall: "Por pouco ele não te põe pra fora!", puddles: "Ploft-ploft-ploft!", goal: "A bola na rede!", icecream: "Sorvete gostoso!", statues: "A melhor estátua!", surf: "Pegou uma onda!", snowdad: "O Papai de gorro de neve." },
    secretWord: { grouphug: "Abraço em grupo!", doublekiss: "MUÁ-MUÁ!", banana2: "De novo?!", closecall: "Ufa! Em cima da hora!", puddles: "Ploft-ploft!", goal: "GOL!", statues: "Melhor estátua!", surf: "Hora do surfe!", snowdad: "Brrr!" },
    heardHintTouch: t => `O Papai ouviu você correr! ${t}`, tiptoeTap: "Toque 👣 para andar na ponta dos pés",
    level: "Fase", lvShort: "Fase", onePlayer: "1 jogador", twoPlayers: "2 jogadores",
    controls1: "Teclado: Jogador 1 — W A S D, Jogador 2 — setas  •  P — pausa  •  M — som  •  L — idioma",
    controls2: "Tablet/celular: arraste o dedo  •  Controle: analógico, A — escolher, B — voltar, LB/RB — mundos",
    pause: "Pausa", play: "Jogar", resume: "Continuar", story: "História", map: "Mapa", home: "Início",
    glLost: "Toque para continuar", updateReady: "Tem uma versão nova — toque para atualizar", oops: "Ops! Algo deu errado", restartLevel: "Recomeçar a fase",   // SPEC-025: карточка ошибки (Продолжить — resume)
    // SPEC-025 phase 2: os avisos do progresso salvo, a pergunta para adultos e a página para adultos
    saveRecovered: "Recuperamos seu progresso de uma cópia", freshStart: "Não conseguimos ler seu progresso, então começamos um jogo novo", noSave: "Este aparelho não está salvando o progresso", savedElsewhere: "O jogo foi alterado em outra janela. Mostrando o salvamento mais novo.",
    parentsGate: (a, b) => `Para adultos: quanto é ${a} vezes ${b}?`, numberWords: ["três", "quatro", "cinco", "seis", "sete", "oito", "nove"], gateWrong: "Não é bem isso. Tente esta aqui",
    qualityAuto: "Auto", qualityHigh: "Alta", qualityMedium: "Média", qualityLow: "Baixa",
    // SPEC-075: a tela de Configurações, o aviso de qualidade na tela inicial
    settings: "Ajustes", settingsGame: "Jogo", settingsPicture: "Imagem", settingsMusic: "Música", settingsSounds: "Sons", settingsLanguage: "Idioma", on: "Sim", off: "Não",
    qualityNow: (tier, simple) => `Agora: ${tier}${simple ? " · simplificada para jogar sem travar" : ""}`, qualityNote: "Imagem simplificada para jogar sem travar · Mudar",
    settingsFullLine: "Todos os mundos e fases, para sempre", settingsUnlock: "Liberar tudo", settingsGrownLine: "Passar o progresso, cópias, apagar", settingsOpen: "Abrir",
    // SPEC-075: a tela para adultos (três caixas: um título curto, uma linha, os botões)
    grownDevice: "Outro aparelho", grownDeviceLine: "O código de progresso leva estrelas, moedas e roupas.", grownCopies: "Cópias", grownCopiesLine: "O jogo guarda cópias antigas. Dá para desfazer um reinício.",
    grownThis: "Este aparelho", grownThisLine: "Apaga tudo: progresso, cópias e ajustes. Não dá para desfazer.",
    grownCopy: "Copiar código", grownPaste: "Colar código", grownRestore: "Recuperar", grownReset: "Reiniciar", grownUndo: "Desfazer", grownErase: "Apagar tudo",
    // SPEC-045: o Jogo completo
    moreWorlds: "Mais mundos esperam por você! Peça a um adulto.", fullGame: "Jogo completo", fullGameOpens: ["Todos os mundos", "Os mundos extras", "Criar partidas online"],
    fullGameTerms: "Uma única compra, sem anúncios nem assinaturas", fullGameFriends: "Amigos com a versão grátis ainda podem entrar nas suas partidas online.", fullGameOwned: "✓ Este dispositivo tem o Jogo completo",
    getFull: "Obter o jogo completo", restorePurchase: "Restaurar compra", soonInApp: "Em breve disponível no app",
    forGrownUps: "Para adultos", codeCopied: "Código copiado",
    // SPEC-086: a política de privacidade — UM texto (veja en); pt-BR, você
    privacyTitle: "Política de privacidade", privacyBtn: "Privacidade", privacyWeb: u => `Também na web: ${u}`,
    privacyText: ({ publisher: who, contact, date }) => [
      { id: "summary", h: "Resumindo", p: [
        `${who} faz o BeBeBe Atrapar, um jogo para crianças e famílias jogarem juntas. Aqui você lê o que o jogo guarda, o que ele envia e quem cuida das partes que precisam de internet.`,
        "O jogo funciona no seu aparelho. Ele só conversa com o nosso site e o nosso servidor online: quando você joga online com amigos e para ver se há uma versão nova. Não precisa de conta, e não há anúncios, análise de uso nem rastreamento."] },
      { id: "device", h: "O que fica no aparelho", p: [
        "O progresso (fases, estrelas, moedas, itens da loja, visuais), os nomes digitados para os jogadores e para o Papai, o idioma e os ajustes ficam guardados no seu próprio aparelho: no armazenamento do navegador ou, no app para Android, no armazenamento do app. Nós não recebemos nada disso, exceto as poucas coisas listadas em \"Jogar online com amigos\".",
        "Também ficam no aparelho algumas cópias de segurança do jogo salvo e uma lista curta dos últimos erros técnicos. A lista não tem nomes e nunca é enviada.",
        "No Android, se o backup do telefone estiver ligado, o Android pode copiar o jogo salvo, com os nomes digitados, para a conta Google da família. Essa cópia vai só do telefone para a sua conta Google: nós nunca a recebemos.",
        "Se você jogou em um endereço antigo do jogo, a mudança para o endereço novo leva o jogo salvo, com os nomes digitados, na parte do endereço web que vem depois do sinal #. O navegador nunca envia essa parte a um servidor, então nós não a recebemos."] },
      { id: "online", h: "Jogar online com amigos", p: [
        "Só quando uma criança abre o jogo online, o nosso servidor guarda as escolhas feitas na sala, enquanto a sala existir: um nome escolhido nas listas do jogo (duas palavras, nunca um nome digitado), o visual com até dois acessórios engraçados, os itens, as quantidades de equipamento e as melhorias levados para a fase, se joga o jogo grátis ou o completo, as fases que o dono da sala abriu e a escolhida, a parte das moedas que o dono dá aos amigos, os botões apertados durante uma fase e quais figurinhas escondidas a criança já tem (para a sala não esconder uma que já é dela). Do dono da sala, a sala também recebe quais fases estão abertas e vencidas e as estrelas de cada uma, para que todos vejam o mesmo mapa. Quando uma fase termina, as moedas, abraços e estrelas de cada criança são guardados até o aparelho dela confirmar que recebeu (se a conexão caiu, até ela voltar), até ela sair da sala ou até a sala fechar, e a sala guarda códigos embaralhados (hashes) das crianças que o dono removeu. Tudo isso é apagado junto com a sala. A versão do jogo também é enviada, para avisar os jogos que não combinam que precisam atualizar.",
        "Com um acessório vestido, a sala consegue saber que a criança completou uma página do álbum ou achou 4, 8 ou 12 segredos. A sala nunca vê o resto do jogo salvo nem os outros acessórios da criança.",
        "Se a conexão cair por um instante, um código aleatório que vive só durante a visita deixa a criança voltar ao mesmo lugar. O servidor guarda apenas uma versão embaralhada desse código (um hash); o código em si fica só com a conexão aberta.",
        "A sala é apagada 2 minutos depois que todos saem, ou depois de 15 minutos sem atividade, e tudo o que ela guardava vai junto. Nada de uma fase é guardado enquanto ela é jogada.",
        "Para barrar abusos, o servidor conta quantas salas e entradas vêm da mesma rede. Para isso usa um código embaralhado que muda todo dia e é feito com o endereço da rede; o endereço em si não é guardado nem escrito em nenhum registro, e o código é esquecido cerca de meia hora depois que a última sala fecha.",
        "Os registros do servidor têm só nomes de eventos e números: nada de nomes, códigos ou endereços. Também contamos, sem nenhum dado pessoal, quantas salas e jogadores estão online, quantas salas foram criadas hoje e quantas conexões foram recusadas ou mandaram algo que o jogo não conseguiu ler."] },
      { id: "never", h: "O que nunca coletamos", p: [
        "Não coletamos conta, e-mail, localização, fotos, gravações do microfone nem contatos. Não usamos anúncios, análise de uso, rastreamento nem cookies, e o jogo não mostra nada de outras empresas.",
        "Os nomes que uma criança digita no jogo ficam naquele aparelho: não são enviados ao nosso servidor. Online, as crianças aparecem com nomes escolhidos nas listas do jogo. O jogo não tem chat, nem texto livre entre jogadores, nem lista de amigos, e as salas são privadas: só entra quem tem o código."] },
      { id: "provider", h: "Quem faz funcionar", p: [
        "O site e o servidor online funcionam na Cloudflare, que trabalha para nós como prestadora de serviço. Como qualquer provedor de rede, ela vê as conexões que chegam até ela (por exemplo o endereço de internet, o tamanho e a hora) para entregar e proteger o serviço. Nós não recebemos essa informação.",
        "Uma sala funciona no local da Cloudflare mais próximo da criança que a criou, que pode ficar em outro país."] },
      { id: "updates", h: "Atualizações do jogo no app para Android", p: [
        "De vez em quando o app pergunta ao nosso site se há uma versão nova do jogo e a baixa quando há. O pedido não leva nada que identifique a criança nem o telefone, só o que qualquer download de app leva, como o nome do app e a versão do Android."] },
      { id: "erase", h: "Apagar os dados", p: [
        "Um adulto pode apagar o progresso, os nomes e os ajustes que o jogo guarda neste aparelho: na tela \"Para adultos\" (ela abre em Ajustes), toque em \"Apagar tudo\" (\"Apagar todos os dados deste aparelho\"). Desinstalar o app ou limpar os dados do navegador também faz isso.",
        "Uma cópia que o Android fez na conta Google da família é gerenciada nos ajustes dessa conta. No nosso servidor não fica nada sobre uma criança depois que a sala fecha, então não há mais nada para pedir que a gente apague."] },
      { id: "children", h: "Crianças", p: [
        "O jogo é feito para crianças e para a família jogar junta. Os adultos decidem o que fica no aparelho. Não coletamos de propósito informações pessoais de crianças, e o jogo não pede nenhuma."] },
      { id: "changes", h: "Mudanças nesta política", p: [
        `Quando o jogo mudar o que guarda ou envia, mudamos este texto na mesma atualização. Este texto foi alterado pela última vez em ${date}.`] },
      { id: "contact", h: "Contato", p: [
        `Publicado por: ${who}. Para dúvidas ou pedidos sobre privacidade, escreva para ${contact}.`] }
    ],
    importConfirm: "Substituir o progresso deste aparelho pelo do código?", codeTooNew: "Este código é de uma versão mais nova do jogo", codeBad: "Este código não funciona. Confira e tente de novo",
    resetAsk: "Apagar todo o progresso?", leaveAsk: "Sair do jogo?", yes: "Sim", no: "Não", exit: "Sair", restoreCopy: "Voltar para uma cópia anterior", eraseAll: "Apagar todos os dados deste aparelho", eraseFailed: "Não deu para apagar: este aparelho guardou alguns dados. Tentar de novo?", errorLog: "Erros", copy: "Copiar", version: "Versão",
    // SPEC-049: the card after a quit first-launch tutorial
    tutorialResume: "Vamos terminar de aprender a jogar?", tutorialResumeYes: "Sim!", tutorialResumeLater: "Depois",
    siteMoved: "O jogo mudou de endereço!", tapContinue: "Toque para continuar", reinstallHint: "Abra o novo link e adicione o jogo de novo à tela inicial",
    moveTitle: "Qual progresso vamos manter?", keepThis: "Ficar com este", useMoved: "Usar o que veio",
    moveCodeHint: "Ou copie este código e cole na página dos adultos do jogo novo", moveCopy: "Copiar", moveCopied: "Copiado!", farewellPrivacy: "Esta página apenas leva seus jogos salvos para o site novo e não nos envia nada. O serviço que hospeda este endereço antigo pode registrar as visitas.", updateNow: "Atualizar agora", updateNeedsInternet: "Para atualizar é preciso internet. Confira a conexão e tente de novo.", updateFailedNote: "A atualização não está pronta agora. Tente de novo daqui a pouco.", updateAgain: "Não deu certo — toque para tentar de novo",
    win: "VOCÊS GANHARAM!", winSub: "Vocês deram muitos abraços nele, e ele foi para casa!", next: n => `Fase ${n} ▶`,
    kindAgain: n => `${n} ficou bonzinho!`, coinRain: "Chuva de moedas!", rLineRain: "Chuva de moedas", cheer: "Eba!", whoosh: "VUUUSH!", splash: "PLOFT!", freeze: "Parados!", bonk: "Toc!", yum: "Nham!", brr: "Brrr!", whee: "Uhuu!",   // SPEC-028: kindAgain без «de novo» — длинное имя босса не влезало (шрифты CI)
    bossNames: { park: "O chefe do parque", field: "O treinador", city: "O construtor", school: "O papai mais bravo" },
    lose: n => `${n} venceu desta vez!`, loseSub: "Três descansos desta vez. Vamos de novo!", loseNoCoins: "Sem moedas desta vez",
    again: "De novo",
    big: "Papai bravo", hug: "Abraço! -1", bang: "BUM!", saved: "Salvo!", out: "Vou descansar", back: "De volta ao jogo!", resting: (n, t) => `${n}: descansando… volta em ${t}`, help: n => `${n}: SOCORRO!`,
    touch1: "Arraste o dedo na tela para correr", touch2: "Jogador 1: dedo à esquerda  •  Jogador 2: à direita",
    rotate: "Vire o aparelho de lado ↻", me: "Eu", botChip: "B", safe: "SEGURO",
    player1: "Jogador 1", player2: "Jogador 2", ok: "OK",
    slots: { hair: "Cabelo", hat: "Chapéu", jacket: "Jaqueta", pants: "Calça", look: "Visual" },
    // SPEC-013: online play — the menu item, the room screens, the picked names (an adjective and an animal: indices into the two lists of 16, each client says them in its own language)
    backToRoom: "Voltar ao mapa",
    nextStarted: n => `${n} começou o próximo nível!`, joinNow: "Entrar", joinIn: n => `Entrando em ${n}…`,
    hostMap: n => `Mapa de ${n}`, shareLabel: "Moedas para amigos", shareChanged: (n, p) => `${n} agora divide ${p}%`, rLevel: "Fase", rFriendsBonus: "Bônus de amigos", rToFriends: "Para os amigos", rYourShare: "Sua parte", openedForHost: (n, k) => `${n}: fase ${k} liberada!`, lateCoins: n => `Da fase que você perdeu: +${n} moedas`, levelOpenNow: k => `Fase ${k} liberada!`, leaveRoomAsk: "Sair da sala?",
    onlineAdj: ["Rápido","Corajoso","Divertido","Sonolento","Feliz","Esperto","Bondoso","Sorrateiro","Forte","Pequeno","Fofinho","Sortudo","Brilhante","Tranquilo","Alegre","Dourado"],
    onlineAnimal: ["Pinguim","Lobo","Urso","Leão","Tigre","Coelho","Golfinho","Ouriço","Dragão","Dinossauro","Elefante","Polvo","Hipopótamo","Castor","Gato","Alce"],
    onlineName: (a, b) => `${I18N.pt.onlineAnimal[b] ?? ""} ${I18N.pt.onlineAdj[a] ?? ""}`.trim(),
    online: "Online", createRoom: "Criar sala", joinRoom: "Entrar", roomCode: "Código da sala", lockRoom: "Trancar sala", unlockRoom: "Abrir sala", stepChoose: "Escolha uma fase", stepWait: "Esperando os amigos", roomLine: c => `Sala ${c}`, inviteFriends: "Convidar amigos", changeLevel: "Trocar de fase", tellFriend: "Diga o código ao seu amigo, ou mande o link", ownerChoosing: n => `${n} está escolhendo uma fase…`, ownerAway: n => `Esperando ${n} voltar…`,
    nobodyAsk: c => `Ninguém entrou ainda. Esperar os amigos ou jogar com bots? Código: ${c}`, waitBtn: "Esperar", playBots: "Jogar com bots", waitOwner: n => `Esperando ${n} começar…`, reconnecting: "Reconectando…", serverRestart: "O servidor está atualizando, já voltamos", removedFromRoom: "Você saiu da sala", startLevel: "Começar", leaveRoom: "Sair", shareRoom: "Compartilhar", linkCopied: "Link copiado", onlineNotice: { levelLocked: "Fase bloqueada", notOwner: "Só o dono" }, shareMsg: c => `Venha jogar BeBeBe Atrapar comigo! Código da sala: ${c}`, joinHint: "Digite o código da sala", connecting: "Conectando…", backToMenu: "Voltar ao menu", pickName: "Seu nome", youTag: "você", botName: "Bot", pingMs: n => `${n} ms`, netRows: {"ping":"Ping","jitter":"Jitter","snaps":"Snapshots/s","frames":"Quadros/s","steps":"Passos/quadro","corr":"Erro px (último/máx/saltos)","queue":"Fila da sala (tamanho/vazios)","interp":"Interpolação (snaps/ms)","pred":"Previsto ✗ desfeito (itens/abraços)"}, netCopy: "Copiar", netCopied: "Copiado", netOn: "Rede: sim", netOff: "Rede: não", onlinePlaying: "Jogando…", roomLockedNote: "Fechada para novos jogadores",
    onlineErr: { roomNotFound: "Não existe sala com este código", roomFull: "Esta sala está cheia", roomLocked: "Esta sala está fechada para novos jogadores", unreachable: "Não foi possível chegar ao servidor online. Confira a internet e tente de novo", updateRequired: "O jogo precisa de uma atualização para jogar online", updateRequiredApp: "Atualize o jogo no Google Play para jogar online", serverOlder: "O jogo online está sendo atualizado. Tente de novo em um minuto.", unavailable: "O jogo online ainda não está disponível", needFull: "Criar uma sala precisa do Jogo completo", roomClosed: "A sala foi fechada", rateLimited: "Tentativas demais. Espere um minuto e tente de novo", resting: "O modo online está descansando. Tente de novo mais tarde.", other: "Algo deu errado com o jogo online" },
    worlds: { park: "Parque", field: "Campo de futebol", city: "Cidade", school: "Escola", beach: "Praia", winter: "Inverno" },
    worldsObj: { park: "o Parque", field: "o Campo de futebol", city: "a Cidade", school: "a Escola", beach: "a Praia", winter: "o Inverno" },
    newIn: w => `Novidade ${{ park: "no Parque", field: "no Campo de futebol", city: "na Cidade", school: "na Escola", beach: "na Praia", winter: "no Inverno" }[w]}!`,
    tipTrick: { park: "Se você correr numa poça, vai PLOFT! O Papai ouve de longe. Ande na ponta dos pés!", field: "De vez em quando um irrigador espirra água. O Papai não entra no jato — e você pode se esconder nele!",
      city: "Um carrinho de sorvete passa devagar. O Papai não enxerga através dele — vá escondido atrás!", school: "Quando o sinal tocar — congele! O Papai olha para todo lado e vê quem estiver correndo.",
      beach: "As ondas sobem pela praia. Elas atrasam você — e o Papai não entra na água!", winter: "Correr deixa pegadas na neve, e o Papai segue elas. Na ponta dos pés você não deixa nenhuma!" },
    tipItem: { park: "Faça o Papai pisar numa casca de banana: ele escorrega e você pode abraçá-lo por qualquer lado!", field: "Corra na bola de futebol: ela rola e acerta o Papai!",
      city: "Ache um cupcake: o Papai não resiste e para para comer!", school: "Corra no aviãozinho de papel: ele sai voando e o Papai vira para olhar!",
      beach: "Faça o Papai pisar na fatia de melancia: ele escorrega e cai!", winter: "Corra nas bolas de neve: uma voa no Papai e ele congela — Brrr!" },
    // артикль по миру: a Cidade, a Escola, a Praia; o Parque, o Campo de futebol, o Inverno
    worldDone: (w, key) => `Você terminou ${key === "city" || key === "school" || key === "beach" ? "a" : "o"} ${w}!`,
    bonus: "Bônus", bonusUnlocked: "Mundos bônus liberados!",
    items: { boots: "Botas rápidas!", cloak: "Invisível!", shield: "Escudo!" }, blocked: "Bloqueado!", slip: "Opa!",
    character: "Personagem", progressTab: "Progresso", bag: "Mochila", clothes: (n, m) => `Roupas: ${n} / ${m}`, buy: "Pegar", have: n => `Você tem: ${n} ${ptPlural(n, "superabraço", "superabraços")}`, wears: "usa", none: "Nada",
    gloves: { mittens: "Luvas quentinhas", mega: "Luvas gigantes" }, gloveDesc: p => `Cada abraço tira ${p} corações`,
    pack: n => `Pacote: ${n} ${ptPlural(n, "superabraço", "superabraços")}`, notEnough: "Faltam moedas", resetCancel: "Não, deixe como está", resetConfirm: "Sim, apagar tudo",
    victory: "Vitória", nobodyOut: "Ninguém descansou", fast: t => `Rápido: menos de ${t}`,
    megaHug: p => `Superabraço! -${p}`, coinsWord: "moedas",
    buyFor: n => `Pegar por 🪙 ${n}`, tapAgain: "Toque de novo para pegar",
    itemsTab: "Itens", wardrobeTab: "Roupas", upgradesTab: "Melhorias", upgMax: "Máximo",
    worldsDone: (n, max) => `Mundos terminados: ${n} / ${max}`, comicSoon: "Quadrinho em breve",
    lockedLevel: n => `Primeiro vença a fase ${n}`, lockedBonus: "Vença todas as fases dos mundos principais para abrir", boss: "Chefe",
    lockedWorld: (prev, next) => `Termine ${I18N.pt.worldsObj[prev]} para abrir ${I18N.pt.worldsObj[next]}!`,
    worldOpened: w => `${capFirst(I18N.pt.worldsObj[w])} está ${["city", "school", "beach"].includes(w) ? "aberta" : "aberto"}!`, done: "✔ Feito!",
    typeLines: { classic: "Nosso desenho — o primeiro mapa de todos!", meadow: "Grama aberta — se esconda nos arbustos!", village: "Casinhas — chegue de fininho pelas esquinas!",
      river: "Um rio com pontes — escolha por onde passar!", rooms: "Uma casa grande — espie pelas portas!", arena: "Uma pista redonda — chegue por trás dele!",
      maze: "Um labirinto — ache a saída entre as paredes!" },
    bossLine: { park: "Chefe: o papai principal do Parque. Ele é mais forte que os papais comuns!", field: "Chefe: o papai principal do Campo de futebol. Ele é mais forte que os papais comuns!",
      city: "Chefe: o papai principal da Cidade. Ele é mais forte que os papais comuns!", school: "O papai mais bravo! Ele pode empurrar várias crianças de uma vez!" },
    sceneNext: "Próximo", sceneSkip: "Pular", thanks: "Obrigado por jogar!", creditsTitle: "Quem fez o jogo", creditsIdea: "Ideia e história: Kostya, Italo e Marco", creditsMade: "Feito por Andrei, com Claude",
    tut: {
      a: k => ["Chegue por trás do Papai e dê um abraço! Cada abraço tira um coração bravo.", "Se o Papai te vê, ele empurra — e você cai!",
        "Um amigo caiu? Fique pertinho dele para ajudar a levantar. Os amigos também te ajudam!", `O Papai ouve quem corre atrás dele. Perto dele, ande na ponta dos pés! (${k})`],
      tiptoeKey: "segure Shift", tiptoeTouch: "toque 👣",
      b: ["Botas rápidas: você corre mais rápido!", "Capa de invisibilidade: o Papai não te vê!", "Escudo: o Papai não consegue te empurrar!",
        "Banana! Leve o Papai até ela — ele escorrega, e você pode abraçar de qualquer lado!"],
      c: ["Beijinhos 💋: mande um de longe. O Papai perde meio coração e fica vermelho!", "Kit de resgate 🩹: caiu? Levante na hora!",
        "Luvas quentinhas: cada abraço tira 2 corações. Luvas gigantes: 3!", "Vença fases, ganhe moedas e pegue tudo isso em Personagem!"],
      d: ["Olhe bem nas fases: tem uma figurinha escondida em algum lugar!", "Cada figurinha vai para o seu Álbum. Complete uma página e ganhe uma surpresa!",
        "O Papai pode ser muito engraçado! Tente coisas diferentes e veja o que acontece…", "Cada momento engraçado é um segredo do Livro de segredos. Encontre todos!"],
      ready: "Você está pronto! Vamos deixar os papais bonzinhos de novo!", practice: "Praticar",
      introLine: "Vamos aprender a deixar os papais bonzinhos de novo!", introGo: "Vamos lá!",
      g1rescue: "Seu amigo caiu! Corra até ele e fique pertinho para ajudar a levantar.", g1sneak: k => `Agora chegue por trás do Papai — perto dele, na ponta dos pés! (${k})`,
      g1hug: "Abrace ele por trás — 3 vezes!",
      g2item: "Pegue um item!", g2banana: "Leve o Papai até uma banana!", g2kiss: k => `Mande um beijinho 💋 (${k})`, g2kit: k => `Use o kit de resgate 🩹 para levantar! (${k})`,
      kissKey: "aperte E", kissTouch: "toque no botão 💋", kitKey: "aperte Q", kitTouch: "toque em 🩹"
    },
    pictures: "Figuras", sceneBack: "Voltar",
    chapters: { began: "Como tudo começou", ended: "Como tudo terminou" }, endedLocked: "Vença a fase 20 da Escola para ler o final", howToPlay: "Como jogar",
    upg: { fastFeet: { name: "Pés rápidos", effect: (a, b) => `Velocidade +${a}%` + (b == null ? "" : ` → +${b}%`) },
      longItems: { name: "Itens duradouros", effect: (a, b) => `Duram +${a}%` + (b == null ? "" : ` → +${b}%`) },
      quickHelp: { name: "Ajuda rápida", effect: (a, b) => `Levante em ${a.toFixed(1).replace(".", ",")} s` + (b == null ? "" : ` → ${b.toFixed(1).replace(".", ",")} s`) } },
    upgNote: "As melhorias ajudam só os jogadores, não os bots.",
    rw: { firstWin: "Primeira vitória", replay: "Jogou de novo", newStars: "Estrelas novas", star: "Estrelinhas", hugs: "Abraços", rescues: "Resgates", lastHug: "Último abraço", badges: "Medalhas", rests: "Descansos", total: "Total" },
    thrownOut: "Fora da minha casa!", friends: "Amigos", tapToRename: "Toque num nome para mudar",
    extraRow: "Extra", rewardNew: "Novo nas roupas!", rewardMore: k => `+${k} mais`, rewardFor: { kid: "Para as crianças", dad: "Para o papai" }, rewardTry: "Provar", extraFromPage: w => `Complete a página «${w}» do álbum`, extraFromSecrets: n => `Encontre ${n} segredos`,
    defaultBig: "Papai", defaultBots: ["Léo", "Bia", "Davi", "Lulu"], anger: "Papai bravo", angerOf: n => `${n} bravo`,
    kisses: "Beijinhos", kissDesc: "Mande de longe: ½ coração e ele fica vermelho", kissPack: n => `Pacote: ${n} ${ptPlural(n, "beijinho", "beijinhos")}`,
    kissHave: n => `Você tem: ${n} ${ptPlural(n, "beijinho", "beijinhos")}`, kissHit: "Muá!", noKissHome: "Da casinha não!", blush: "Que vergonha!", scared: "Que susto!", snakeTitle: "A cobra-banana!", snakeTip: "Esta é a cobra-banana! Ela vive nos arbustos e assusta o Papai, e aí fica fácil abraçá-lo.",
    kit: "Kit de resgate", kitDesc: "Levante na hora e continue jogando", kitPack: n => `Pacote: ${n} ${ptPlural(n, "kit", "kits")}`, kitHave: n => `Você tem: ${n} ${ptPlural(n, "kit", "kits")}`,
    kitUsed: "De volta ao jogo!", kitHint: "Aperte 🩹 para levantar!", kitKey1: "Q", kitKey2: "Shift ⇨", packShort: n => `📦 ×${n}`,
    types: { classic: "Nosso desenho", meadow: "Gramado", maze: "Labirinto", village: "Vila", river: "Rio com pontes", rooms: "Casa com quartos", arena: "Arena" },
    levelIntro: (w, n, t) => `${w} · Fase ${n}: ${t}`, levelIntroShort: (w, n, t) => `${w} · ${n}: ${t}`, levelIntroTiny: (w, n, t) => `${n}: ${t}`, worldStars: (n, max) => `⭐ ${n}/${max}`
  },
  ru: {
    name: "Русский",
    rules: n => [
      "Подкрадись к папе СЗАДИ и обними — у него минус злое сердечко",
      "Папа увидит тебя (жёлтый луч) — толкнёт, и ты упадёшь",
      `Другие дети подбегают и стоят рядом ${CFG.RESCUE_TIME} сек — ты снова в игре`,
      `Никто не помог встать за ${n} сек — идёшь домой отдыхать ${CFG.REST_TIME} сек`,
      "В кустах папа не видит. Домик детей — безопасная зона, папа туда не зайдёт",
      "Собирай: сапоги, невидимку, щит, банан для папы — а в каждом мире своя неожиданность!",
      I18N.ru.ruleTiptoe
    ],
    ruleTiptoe: "Бежишь рядом с папой — он слышит. Иди на цыпочках!",
    heardHint: k => `Папа услышал топот! Рядом с ним иди на цыпочках: держи ${k}`, heardKey1: "⇦ Shift", heardKey2: "/ (.)",
    foundIt: "Нашёл!",   // SPEC-076: the banner when a hidden sticker is picked up (the place of the "heard" plate)
    foundBy: n => `Наклейка найдена: ${n}!`,   // SPEC-076: a friend in the online room took the level's sticker (the toast place)
    albumCount: (n, m) => `Альбом: ${n} / ${m}`, albumLevel: n => `Уровень ${n}`, albumHint: (n, w) => `Спрятана на уровне ${n}: ${w}. Поищи!`, albumDone: "Собрано!",   // SPEC-076: the album, its page lines and the texts of a slot
    // SPEC-077: the twelve joke secrets (CFG.SECRETS.list ids) — the note, the Book of secrets and the words of the jokes
    secretNew: "Новый секрет!", secretsTitle: "Книга секретов", secretsCount: (n, m) => `Секреты: ${n} / ${m}`,
    secretName: { sleepy: "Сонный папа", dizzy: "Кругом-кругом", grouphug: "Групповые обнимашки!", doublekiss: "Чмок-чмок!", banana2: "Опять?!", closecall: "Еле успел!", puddles: "Плюх-вечеринка", goal: "ГОЛ!", icecream: "Мороженое!", statues: "Замри-статуя", surf: "На волне", snowdad: "Снежный папа" },
    secretHint: { sleepy: "Пусть папа погуляет один…", dizzy: "Покрутись на месте!", grouphug: "Обнимите папу вместе!", doublekiss: "Поцелуй красного папу", banana2: "Два банана — один папа", closecall: "Выйди из дома папы в последнюю секунду", puddles: "Пробеги по многим лужам", goal: "Забей мяч в ворота", icecream: "Подожди у фургона с мороженым", statues: "Стой статуей на каждом звонке", surf: "Постой в воде, когда идут волны", snowdad: "Снежки для папы!" },
    secretLine: { sleepy: "Папа зевнул и захрапел.", dizzy: "Голова закружилась!", grouphug: "Папу обняли вдвоём!", doublekiss: "Папа влюбился от двух поцелуев.", banana2: "Папа снова поскользнулся.", closecall: "Чуть не выкинули!", puddles: "Плюх-плюх-плюх!", goal: "Мяч в сетке!", icecream: "Вкусное мороженое!", statues: "Лучшая статуя!", surf: "Поймал волну!", snowdad: "Папа в снежной шапке." },
    secretWord: { grouphug: "Обнимашки!", doublekiss: "ЧМОК-ЧМОК!", banana2: "Опять?!", closecall: "Фух! Еле успел!", puddles: "Плюх-плюх!", goal: "ГОЛ!", statues: "Лучшая статуя!", surf: "На волне!", snowdad: "Брр!" },
    heardHintTouch: t => `Папа услышал топот! ${t}`, tiptoeTap: "Нажми 👣, чтобы идти на цыпочках",
    level: "Уровень", lvShort: "Ур.", onePlayer: "1 игрок", twoPlayers: "2 игрока",
    controls1: "Клавиатура: Игрок 1 — W A S D, Игрок 2 — стрелки  •  P — пауза  •  M — звук  •  L — язык",
    controls2: "Планшет/телефон: водите пальцем  •  Геймпад: стик, A — выбрать, B — назад, LB/RB — миры",
    pause: "Пауза", play: "Играть", resume: "Продолжить", story: "История", map: "Карта", home: "Главная",
    glLost: "Нажми, чтобы продолжить", updateReady: "Готова новая версия — нажми, чтобы обновить", oops: "Ой! Что-то пошло не так", restartLevel: "Начать уровень заново",   // SPEC-025: карточка ошибки (Продолжить — resume)
    // SPEC-025 phase 2: заметки о сохранении, вопрос для взрослых и страница для взрослых
    saveRecovered: "Мы восстановили сохранение из копии", freshStart: "Не получилось прочитать сохранение, поэтому начали новую игру", noSave: "Это устройство не сохраняет прогресс", savedElsewhere: "Игра изменилась в другом окне. Показываем самое новое сохранение.",
    parentsGate: (a, b) => `Для взрослых: сколько будет ${a} умножить на ${b}?`, numberWords: ["три", "четыре", "пять", "шесть", "семь", "восемь", "девять"], gateWrong: "Не совсем. Вот другой пример",
    qualityAuto: "Авто", qualityHigh: "Высокое", qualityMedium: "Среднее", qualityLow: "Низкое",
    // SPEC-075: экран «Настройки», плашка про картинку на главном экране
    settings: "Настройки", settingsGame: "Игра", settingsPicture: "Картинка", settingsMusic: "Музыка", settingsSounds: "Звуки", settingsLanguage: "Язык", on: "Вкл", off: "Выкл",
    qualityNow: (tier, simple) => `Сейчас: ${tier}${simple ? " · упрощена для плавной игры" : ""}`, qualityNote: "Картинка упрощена для плавной игры · Изменить",
    settingsFullLine: "Все миры и уровни навсегда", settingsUnlock: "Открыть всё", settingsGrownLine: "Перенос прогресса, копии, сброс", settingsOpen: "Открыть",
    // SPEC-075: экран «Для взрослых» (три коробки: короткий заголовок, одна строка, кнопки)
    grownDevice: "Перенос", grownDeviceLine: "Код прогресса переносит звёзды, монетки и одежду.", grownCopies: "Копии прогресса", grownCopiesLine: "Игра хранит старые копии. Сброс можно отменить.",
    grownThis: "Это устройство", grownThisLine: "Стирает всё: прогресс, копии и настройки. Отменить нельзя.",
    grownCopy: "Скопировать", grownPaste: "Вставить", grownRestore: "Вернуть", grownReset: "Сбросить", grownUndo: "Отменить", grownErase: "Стереть всё",
    // SPEC-045: «Полная игра»
    moreWorlds: "Тебя ждут другие миры! Попроси взрослого.", fullGame: "Полная игра", fullGameOpens: ["Все миры", "Бонусные миры", "Создание онлайн-игр"],
    fullGameTerms: "Одна покупка, без рекламы и подписок", fullGameFriends: "Друзья с бесплатной версией всё равно смогут зайти в ваши онлайн-игры.", fullGameOwned: "✓ На этом устройстве есть Полная игра",
    getFull: "Получить полную игру", restorePurchase: "Восстановить покупку", soonInApp: "Скоро будет в приложении",
    forGrownUps: "Для взрослых", codeCopied: "Код скопирован",
    // SPEC-086: политика конфиденциальности — ОДИН текст (см. en)
    privacyTitle: "Политика конфиденциальности", privacyBtn: "Приватность", privacyWeb: u => `Также в интернете: ${u}`,
    privacyText: ({ publisher: who, contact, date }) => [
      { id: "summary", h: "Коротко", p: [
        `${who} делает BeBeBe Atrapar — игру, в которую дети и семьи играют вместе. Здесь написано, что игра хранит, что она отправляет и кто отвечает за части, которым нужен интернет.`,
        "Игра работает на вашем устройстве. Она общается только с нашим сайтом и нашим сервером для игры по сети: когда вы играете по сети с друзьями и чтобы проверить, нет ли новой версии. Аккаунт не нужен, рекламы, аналитики и слежки нет."] },
      { id: "device", h: "Что остаётся на устройстве", p: [
        "Прогресс (уровни, звёзды, монеты, вещи из магазина, наряды), имена, которые вводят для игроков и для Папы, язык и настройки сохраняются на вашем устройстве: в хранилище браузера или, в приложении для Android, в хранилище приложения. Мы их не получаем, кроме немногого, что перечислено в разделе «Игра по сети с друзьями».",
        "На устройстве также остаются несколько запасных копий сохранения и короткий список последних технических ошибок. В списке нет имён, и он никогда не отправляется.",
        "На Android, если включено резервное копирование телефона, Android может скопировать сохранение вместе с введёнными именами в Google-аккаунт семьи. Эта копия идёт только с телефона в ваш Google-аккаунт: мы её никогда не получаем.",
        "Если вы играли по старому адресу игры, при переходе на новый адрес сохранение вместе с введёнными именами переносится в части веб-адреса после знака #. Браузер никогда не отправляет эту часть на сервер, поэтому мы её не получаем."] },
      { id: "online", h: "Игра по сети с друзьями", p: [
        "Только когда ребёнок открывает игру по сети, наш сервер хранит выбор, сделанный в комнате, пока комната существует: имя, выбранное из списков игры (два слова, никогда не введённое имя), наряд с двумя смешными аксессуарами или меньше, предметы, количество снаряжения и улучшения, которые берут на уровень, бесплатная или полная игра, какие уровни открыл хозяин комнаты и какой выбран, какую долю монет хозяин отдаёт друзьям, нажатия кнопок во время уровня и какие спрятанные наклейки у ребёнка уже есть (чтобы комната не прятала ту, что у него уже есть). От хозяина комнаты комната получает ещё, какие уровни открыты и пройдены и сколько звёзд на каждом, чтобы все видели одну и ту же карту. Когда уровень заканчивается, монеты, обнимашки и звёзды каждого ребёнка хранятся, пока его устройство не подтвердит, что получило их (если связь оборвалась, пока он не вернётся), пока он не выйдет из комнаты или пока комната не закроется, а ещё комната хранит перемешанные коды (хеши) детей, которых хозяин убрал. Всё это удаляется вместе с комнатой. Версия игры тоже отправляется, чтобы несовпадающим играм сказать обновиться.",
        "По надетому аксессуару комната может понять, что ребёнок собрал страницу альбома или нашёл 4, 8 или 12 секретов. Комната никогда не видит остальное сохранение и другие аксессуары ребёнка.",
        "Если связь ненадолго пропадёт, случайный код, который живёт только во время этого визита, позволяет ребёнку вернуться на своё место. Сервер хранит только перемешанную версию этого кода (хеш); сам код есть только у открытого соединения.",
        "Комната удаляется через 2 минуты после того, как вышли все, или через 15 минут без действий, и вместе с ней уходит всё, что она хранила. Во время уровня ничего о нём не сохраняется.",
        "Чтобы защититься от злоупотреблений, сервер считает, сколько комнат и входов приходит из одной сети. Для этого он использует перемешанный код, который меняется каждый день и делается из сетевого адреса; сам адрес не хранится и не пишется ни в какие журналы, а код забывается примерно через полчаса после закрытия последней комнаты.",
        "В журналах сервера есть только названия событий и числа: ни имён, ни кодов, ни адресов. Мы также считаем, без каких-либо личных данных, сколько комнат и игроков сейчас в сети, сколько комнат создано сегодня и сколько соединений отклонено или прислало то, что игра не смогла прочитать."] },
      { id: "never", h: "Что мы никогда не собираем", p: [
        "Мы не собираем аккаунты, адреса электронной почты, местоположение, фотографии, записи с микрофона и контакты. Мы не используем рекламу, аналитику, слежку и куки, и игра не показывает ничего от других компаний.",
        "Имена, которые ребёнок вводит в игре, остаются на этом устройстве: на наш сервер они не отправляются. По сети детей показывают под именами, выбранными из списков игры. В игре нет чата, свободного текста между игроками и списков друзей, а комнаты закрытые: входят по коду."] },
      { id: "provider", h: "Кто всё это запускает", p: [
        "Сайт и сервер для игры по сети работают на Cloudflare, которая выполняет для нас роль поставщика услуг. Как любой сетевой провайдер, она видит соединения, которые до неё доходят (например, интернет-адрес, размер и время), чтобы доставлять и защищать сервис. Эту информацию мы не получаем.",
        "Комната работает в ближайшем к создавшему её ребёнку центре Cloudflare, который может быть в другой стране."] },
      { id: "updates", h: "Обновления игры в приложении для Android", p: [
        "Время от времени приложение спрашивает наш сайт, есть ли новая версия игры, и скачивает её, если есть. В запросе нет ничего, что называет ребёнка или телефон, только то, что есть при любой загрузке приложения, например название приложения и версия Android."] },
      { id: "erase", h: "Как стереть данные", p: [
        "Взрослый может стереть прогресс, имена и настройки, которые игра хранит на этом устройстве: на экране «Для взрослых» (он открывается из настроек) нажмите «Стереть всё» («Стереть все данные на этом устройстве»). Удаление приложения или очистка данных браузера тоже это делает.",
        "Копия, которую Android сделал в Google-аккаунте семьи, управляется в настройках этого аккаунта. На нашем сервере ничего о ребёнке не остаётся после закрытия комнаты, так что нам больше нечего просить удалить."] },
      { id: "children", h: "Дети", p: [
        "Игра сделана для детей и для того, чтобы вся семья играла вместе. Взрослые решают, что хранится на устройстве. Мы сознательно не собираем личную информацию о детях, и игра её не запрашивает."] },
      { id: "changes", h: "Изменения этой политики", p: [
        `Когда игра начнёт хранить или отправлять что-то другое, мы изменим этот текст в том же обновлении. Этот текст последний раз менялся ${date}.`] },
      { id: "contact", h: "Контакты", p: [
        `Издатель: ${who}. По вопросам и просьбам о конфиденциальности пишите на ${contact}.`] }
    ],
    importConfirm: "Заменить прогресс на этом устройстве прогрессом из кода?", codeTooNew: "Этот код из более новой версии игры", codeBad: "Этот код не подходит. Проверьте его и попробуйте ещё раз",
    resetAsk: "Сбросить весь прогресс?", leaveAsk: "Выйти из игры?", yes: "Да", no: "Нет", exit: "Выйти", restoreCopy: "Вернуть более старую копию", eraseAll: "Стереть все данные на этом устройстве", eraseFailed: "Не получилось стереть: на устройстве остались данные. Попробовать ещё раз?", errorLog: "Ошибки", copy: "Копировать", version: "Версия",
    // SPEC-049: the card after a quit first-launch tutorial
    tutorialResume: "Доучимся играть?", tutorialResumeYes: "Да!", tutorialResumeLater: "Потом",
    siteMoved: "Игра переехала!", tapContinue: "Нажми, чтобы продолжить", reinstallHint: "Открой новую ссылку и снова добавь игру на главный экран",
    moveTitle: "Какой прогресс оставим?", keepThis: "Оставить этот", useMoved: "Взять перенесённый",
    moveCodeHint: "Или скопируй этот код и вставь его на странице для взрослых в новой игре", moveCopy: "Скопировать", moveCopied: "Скопировано!", farewellPrivacy: "Эта страница только переносит твои сохранения на новый сайт и ничего нам не отправляет. Сервис, на котором хранится этот старый адрес, может записывать посещения.", updateNow: "Обновить сейчас", updateNeedsInternet: "Для обновления нужен интернет. Проверь его и попробуй ещё раз.", updateFailedNote: "Обновление сейчас не готово. Попробуй ещё раз чуть позже.", updateAgain: "Не получилось — нажми, чтобы повторить",
    win: "ПОБЕДА!", winSub: "Его обняли много раз, и он ушёл домой!", next: n => `Уровень ${n} ▶`,
    kindAgain: n => `${n} снова добрый!`, coinRain: "Монетный дождь!", rLineRain: "Монетный дождь", cheer: "Ура!", whoosh: "ВЖУХ!", splash: "ПЛЮХ!", freeze: "Замри!", bonk: "Бом!", yum: "Ням!", brr: "Брр!", whee: "Уиии!",
    bossNames: { park: "Босс парка", field: "Тренер", city: "Строитель", school: "Самый злой папа" },
    lose: n => `${n} в этот раз победил!`, loseSub: "Три отдыха за раз. Попробуем ещё?", loseNoCoins: "В этот раз без монеток",
    again: "Ещё раз",
    big: "Злой папа", hug: "Обнимашки! -1", bang: "БАХ!", saved: "Спасён!", out: "Иду отдыхать", back: "Снова в игре!", resting: (n, t) => `${n}: отдых… вернёшься через ${t}`, help: n => `${n}: ПОМОГИТЕ!`,
    touch1: "Води пальцем по экрану, чтобы бежать", touch2: "Игрок 1 — палец слева, Игрок 2 — палец справа",
    rotate: "Поверни устройство боком ↻", me: "Я", botChip: "Б", safe: "БЕЗОПАСНО",
    player1: "Игрок 1", player2: "Игрок 2", ok: "Готово",
    slots: { hair: "Причёска", hat: "Головной убор", jacket: "Куртка", pants: "Штаны", look: "Вид" },
    // SPEC-013: online play — the menu item, the room screens, the picked names (an adjective and an animal: indices into the two lists of 16, each client says them in its own language)
    backToRoom: "Назад на карту",
    nextStarted: n => `${n}: начинается следующий уровень!`, joinNow: "Войти", joinIn: n => `Входим через ${n}…`,
    hostMap: n => `Карта: ${n}`, shareLabel: "Монетки друзьям", shareChanged: (n, p) => `Теперь ${n} делится ${p}%`, rLevel: "Уровень", rFriendsBonus: "Бонус за друзей", rToFriends: "Друзьям", rYourShare: "Твоя доля", openedForHost: (n, k) => `${n}: открылся уровень ${k}!`, lateCoins: n => `За уровень, который ты пропустил: +${n} монеток`, levelOpenNow: k => `Открылся уровень ${k}!`, leaveRoomAsk: "Выйти из комнаты?",
    onlineAdj: ["Быстрый","Храбрый","Весёлый","Сонный","Счастливый","Умный","Добрый","Хитрый","Сильный","Крошечный","Пушистый","Везучий","Яркий","Спокойный","Радостный","Золотой"],
    onlineAnimal: ["Пингвин","Волк","Медведь","Лев","Тигр","Кролик","Дельфин","Ёж","Дракон","Динозавр","Слон","Осьминог","Бегемот","Бобр","Кот","Лось"],
    onlineName: (a, b) => `${I18N.ru.onlineAdj[a] ?? ""} ${I18N.ru.onlineAnimal[b] ?? ""}`.trim(),
    online: "Онлайн", createRoom: "Создать комнату", joinRoom: "Войти", roomCode: "Код комнаты", lockRoom: "Закрыть комнату", unlockRoom: "Открыть комнату", stepChoose: "Выбери уровень", stepWait: "Ждём друзей", roomLine: c => `Комната ${c}`, inviteFriends: "Позвать друзей", changeLevel: "Другой уровень", tellFriend: "Скажи другу код или отправь ссылку", ownerChoosing: n => `${n} выбирает уровень…`, ownerAway: n => `Ждём, пока вернётся ${n}…`,
    nobodyAsk: c => `Пока никто не зашёл. Подождать друзей или играть с ботами? Код: ${c}`, waitBtn: "Подождать", playBots: "Играть с ботами", waitOwner: n => `Ждём, когда ${n} начнёт…`, reconnecting: "Переподключаемся…", serverRestart: "Сервер обновляется, сейчас вернёмся", removedFromRoom: "Ты вышел из комнаты", startLevel: "Начать", leaveRoom: "Выйти", shareRoom: "Поделиться", linkCopied: "Ссылка скопирована", onlineNotice: { levelLocked: "Закрыто", notOwner: "Только хозяин" }, shareMsg: c => `Приходи играть со мной в BeBeBe Atrapar! Код комнаты: ${c}`, joinHint: "Введи код комнаты", connecting: "Подключаемся…", backToMenu: "В меню", pickName: "Твоё имя", youTag: "ты", botName: "Бот", pingMs: n => `${n} мс`, netRows: {"ping":"Пинг","jitter":"Дрожание","snaps":"Снимков/с","frames":"Кадров/с","steps":"Шагов/кадр","corr":"Ошибка px (посл./макс./прыжки)","queue":"Очередь комнаты (длина/пустых)","interp":"Интерполяция (снимков/мс)","pred":"Предсказано ✗ отмена (штуки/обнимашки)"}, netCopy: "Копировать", netCopied: "Скопировано", netOn: "Сеть: вкл", netOff: "Сеть: выкл", onlinePlaying: "Играем…", roomLockedNote: "Закрыта для новых игроков",
    onlineErr: { roomNotFound: "Комнаты с таким кодом нет", roomFull: "Эта комната заполнена", roomLocked: "Эта комната закрыта для новых игроков", unreachable: "Не получается связаться с онлайн-сервером. Проверь интернет и попробуй ещё раз", updateRequired: "Чтобы играть онлайн, игру нужно обновить", updateRequiredApp: "Чтобы играть онлайн, обнови игру в Google Play", serverOlder: "Онлайн-игра обновляется. Попробуй ещё раз через минуту.", unavailable: "Онлайн-игра пока недоступна", needFull: "Чтобы создать комнату, нужна Полная игра", roomClosed: "Комната закрыта", rateLimited: "Слишком много попыток. Подожди минуту и попробуй ещё раз", resting: "Онлайн отдыхает. Попробуй ещё раз позже.", other: "С онлайн-игрой что-то пошло не так" },
    worlds: { park: "Парк", field: "Футбольное поле", city: "Город", school: "Школа", beach: "Пляж", winter: "Зима" },
    worldsObj: { park: "Парк", field: "Футбольное поле", city: "Город", school: "Школу", beach: "Пляж", winter: "Зиму" },
    newIn: w => `Новое: ${I18N.ru.worlds[w]}!`,
    tipTrick: { park: "Побежишь по луже — ПЛЮХ! Папа услышит издалека. Пройди на цыпочках!", field: "Время от времени поливалка брызгает водой. Папа в брызги не зайдёт — а ты там можешь спрятаться!",
      city: "По улице медленно едет грузовик с мороженым. Папа не видит сквозь него — пробирайся за ним!", school: "Когда звенит звонок — замри! Папа смотрит по сторонам и видит всех, кто бежит.",
      beach: "Волны накатывают на пляж. Они замедляют тебя — а Папа в воду не пойдёт!", winter: "Бегущий оставляет следы на снегу, и Папа идёт по ним. На цыпочках следов нет!" },
    tipItem: { park: "Заведи Папу на банановую кожуру: он поскользнётся, и его можно обнять с любой стороны!", field: "Набеги на мяч: он покатится и стукнет Папу!",
      city: "Найди кексик: Папа не удержится и остановится поесть!", school: "Набеги на бумажный самолётик: он улетит, а Папа обернётся посмотреть!",
      beach: "Заведи Папу на ломтик арбуза: он поскользнётся и упадёт!", winter: "Набеги на снежки: один полетит в Папу, и он замёрзнет — Брр!" },
    // род по миру: Футбольное поле пройдено, Школа/Зима пройдена, Парк/Город/Пляж пройден
    worldDone: (w, key) => `${w} ${key === "field" ? "пройдено" : key === "school" || key === "winter" ? "пройдена" : "пройден"}!`,
    bonus: "Бонус", bonusUnlocked: "Открылись бонусные миры!",
    items: { boots: "Сапоги-скороходы!", cloak: "Невидимка!", shield: "Щит!" }, blocked: "Щит спас!", slip: "Поскользнулся!",
    character: "Персонаж", progressTab: "Прогресс", bag: "Рюкзак", clothes: (n, m) => `Одежда: ${n} / ${m}`, buy: "Взять", have: n => `У вас: ${n} ${["сильная обнимашка", "сильные обнимашки", "сильных обнимашек"][n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 1 : 2]}`, wears: "носит", none: "Ничего",
    gloves: { mittens: "Тёплые рукавицы", mega: "Мега-рукавицы" }, gloveDesc: p => `Каждая обнимашка забирает ${p} сердечка`,
    pack: n => `В наборе: ${n} сильные обнимашки`, notEnough: "Не хватает монеток", resetCancel: "Нет, оставить", resetConfirm: "Да, стереть всё",
    victory: "Победа", nobodyOut: "Никто не ушёл отдыхать", fast: t => `Быстро: меньше ${t}`,
    megaHug: p => `Сильная обнимашка! -${p}`, coinsWord: "монетки",
    buyFor: n => `Взять за 🪙 ${n}`, tapAgain: "Нажми ещё раз, чтобы взять",
    itemsTab: "Вещи", wardrobeTab: "Одежда", upgradesTab: "Улучшения", upgMax: "Максимум",
    worldsDone: (n, max) => `Пройдено миров: ${n} / ${max}`, comicSoon: "Комикс скоро будет",
    lockedLevel: n => `Сначала пройди уровень ${n}`, lockedBonus: "Пройди все уровни основных миров, чтобы открыть", boss: "Босс",
    lockedWorld: (prev, next) => `Пройди ${I18N.ru.worldsObj[prev]}, чтобы открыть ${I18N.ru.worldsObj[next]}!`,
    worldOpened: w => `${I18N.ru.worlds[w]} ${w === "field" ? "открыто" : w === "school" || w === "winter" ? "открыта" : "открыт"}!`, done: "✔ Пройдено!",
    typeLines: { classic: "Наш рисунок — самая первая карта!", meadow: "Открытая поляна — прячься в кустах!", village: "Домики — подкрадывайся из-за углов!",
      river: "Река с мостиками — выбирай, где перейти!", rooms: "Большой дом — заглядывай в двери!", arena: "Кольцо — обеги и зайди ему за спину!",
      maze: "Лабиринт — найди дорогу между стенами!" },
    bossLine: { park: "Босс — главный папа Парка. Он сильнее обычных пап!", field: "Босс — главный папа Футбольного поля. Он сильнее обычных пап!",
      city: "Босс — главный папа Города. Он сильнее обычных пап!", school: "Самый злой папа! Может толкнуть сразу нескольких детей!" },
    sceneNext: "Дальше", sceneSkip: "Пропустить", thanks: "Спасибо, что играли!", creditsTitle: "Кто сделал игру", creditsIdea: "Идея и история: Костя, Итало и Марко", creditsMade: "Сделал Андрей вместе с Claude",
    tut: {
      a: k => ["Подкрадись к папе сзади и обними! Каждая обнимашка забирает одно злое сердечко.", "Если папа тебя увидит — толкнёт, и ты упадёшь!",
        "Друг упал? Встань рядом — поможешь ему подняться. Друзья помогут и тебе!", `Папа слышит топот за спиной. Рядом с ним иди на цыпочках! (${k})`],
      tiptoeKey: "держи Shift", tiptoeTouch: "нажми 👣",
      b: ["Сапоги-скороходы: бегаешь быстрее!", "Плащ-невидимка: папа тебя не видит!", "Щит: папа не может тебя толкнуть!",
        "Банан! Заведи папу на него — он поскользнётся, и его можно обнять с любой стороны!"],
      c: ["Воздушный поцелуй 💋: пошли издалека. Папа теряет полсердечка и краснеет!", "Спасалка 🩹: упал? Сразу вставай!",
        "Тёплые рукавицы: обнимашка забирает 2 сердечка. Мега-рукавицы — 3!", "Выигрывай уровни, собирай монетки и бери всё это в «Персонаже»!"],
      d: ["Смотри внимательно на уровнях: где-то спряталась наклейка!", "Каждая наклейка попадает в Альбом. Собери страницу — получишь сюрприз!",
        "Папа бывает очень смешным! Пробуй странные штуки и смотри, что будет…", "Каждый смешной момент — секрет в Книге секретов. Найди их все!"],
      ready: "Ты готов! Давай сделаем пап снова добрыми!", practice: "Тренировка",
      introLine: "Давай научимся делать пап снова добрыми!", introGo: "Учимся!",
      g1rescue: "Друг упал! Беги к нему и встань рядом — поможешь подняться.", g1sneak: k => `Теперь подкрадись к папе сзади — рядом с ним на цыпочках! (${k})`,
      g1hug: "Обними его сзади — 3 раза!",
      g2item: "Возьми предмет!", g2banana: "Заведи папу на банан!", g2kiss: k => `Пошли воздушный поцелуй 💋 (${k})`, g2kit: k => `Встань спасалкой 🩹! (${k})`,
      kissKey: "нажми E", kissTouch: "нажми кнопку 💋", kitKey: "нажми Q", kitTouch: "нажми 🩹"
    },
    pictures: "Картинки", sceneBack: "Назад",
    chapters: { began: "Как всё началось", ended: "Как всё закончилось" }, endedLocked: "Пройди 20-й уровень в Школе, чтобы прочитать конец", howToPlay: "Как играть",
    upg: { fastFeet: { name: "Быстрые ноги", effect: (a, b) => `Скорость +${a}%` + (b == null ? "" : ` → +${b}%`) },
      longItems: { name: "Долгие вещи", effect: (a, b) => `Действуют дольше на ${a}%` + (b == null ? "" : ` → ${b}%`) },
      quickHelp: { name: "Быстрая помощь", effect: (a, b) => `Поднимаешь за ${a.toFixed(1).replace(".", ",")} с` + (b == null ? "" : ` → ${b.toFixed(1).replace(".", ",")} с`) } },
    upgNote: "Улучшения помогают только игрокам, а не ботам.",
    rw: { firstWin: "Первая победа", replay: "Повтор", newStars: "Новые звёзды", star: "Звёздочки", hugs: "Обнимашки", rescues: "Спасения", lastHug: "Последняя обнимашка", badges: "Медали", rests: "Отдых", total: "Итого" },
    thrownOut: "Вон из моего дома!", friends: "Друзья", tapToRename: "Нажми на имя, чтобы поменять",
    extraRow: "Аксессуар", rewardNew: "Новое в гардеробе!", rewardMore: k => `+${k} ещё`, rewardFor: { kid: "Для малышей", dad: "Для папы" }, rewardTry: "Примерить", extraFromPage: w => `Собери страницу «${w}» в альбоме`, extraFromSecrets: n => `Найди секретов: ${n}`,
    defaultBig: "Папа", defaultBots: ["Тёма", "Маша", "Вася", "Соня"], anger: "Злость папы", angerOf: n => `${n} злится`,
    kisses: "Воздушные поцелуи", kissDesc: "Издалека: ½ сердечка, и он краснеет", kissPack: n => `В наборе: ${n} ${ruPlural(n, ["поцелуй", "поцелуя", "поцелуев"])}`,
    kissHave: n => `У вас: ${n} ${ruPlural(n, ["поцелуй", "поцелуя", "поцелуев"])}`, kissHit: "Чмок!", noKissHome: "Из домика нельзя!", blush: "Ой, смущён!", scared: "Ой!", snakeTitle: "Банановая змейка!", snakeTip: "Это банановая змейка! Она живёт в кустах и пугает папу — тогда его легко обнять.",
    kit: "Спасалка", kitDesc: "Сразу встать и играть дальше", kitPack: n => `В наборе: ${n} ${ruPlural(n, ["спасалка", "спасалки", "спасалок"])}`,
    kitHave: n => `У вас: ${n} ${ruPlural(n, ["спасалка", "спасалки", "спасалок"])}`, kitUsed: "Снова в игре!", kitHint: "Нажми 🩹, чтобы встать!",
    kitKey1: "Q", kitKey2: "Shift ⇨", packShort: n => `📦 ×${n}`,
    types: { classic: "Наш рисунок", meadow: "Поляна", maze: "Лабиринт", village: "Деревня", river: "Река с мостиками", rooms: "Дом с комнатами", arena: "Арена с кольцом" },
    levelIntro: (w, n, t) => `${w} · Уровень ${n}: ${t}`, levelIntroShort: (w, n, t) => `${w} · ${n}: ${t}`, levelIntroTiny: (w, n, t) => `${n}: ${t}`, worldStars: (n, max) => `⭐ ${n}/${max}`
  }
};
// SPEC-032: the language screen of the first launch — each language named in itself
export const LANG_NAMES = Object.freeze({ en: "English", es: "Español", pt: "Português", ru: "Русский" });
export const LANGS = ["en", "es", "pt", "ru"];   // SPEC-028: + português (Brasil); порядок — как переключает значок 🌐
export const HTML_LANG = { pt: "pt-BR" };        // <html lang>: португальский — бразильский
// SPEC-086: the privacy policy of a language, written with the publisher and the contact of deploy.js: { title, sections: [{ id, h, p: [paragraphs] }], web: the page's address }. The one place the page (scripts/privacy.js) and the grown-ups card (ui/grownups.js) read it from
export function privacyDoc(l) {
  const { PUBLISHER, CONTACT, DATE, URL: web } = DEPLOY.PRIVACY, t = I18N[l];
  return { title: t.privacyTitle, sections: t.privacyText({ publisher: PUBLISHER, contact: CONTACT, date: DATE }), web };
}
// SPEC-028: язык при запуске — сохранённый (bebebe-lang: старые en/es/ru, новый pt); если его нет и это самый первый запуск
// (нет и bebebe-progress) — первый язык браузера из наших (pt-BR, pt-PT → pt; es-AR → es; ru-RU → ru), иначе английский.
// У игрока с прогрессом, но без сохранённого языка, — английский, как раньше. Чистая функция (тест: __bb.detectLang); не бросает.
// Язык, выбранный при самом первом запуске, сразу сохраняется в bebebe-lang (см. ниже)
export function detectLang(saved, navLangs, hasProgress = false) {
  if (LANGS.includes(saved)) return saved;
  if (hasProgress) return "en";
  for (const n of Array.isArray(navLangs) ? navLangs : []) {
    const code = typeof n === "string" ? n.slice(0, 2).toLowerCase() : "";
    if (LANGS.includes(code)) return code;
  }
  return "en";
}
// текущий язык (его меняет клиент: язык при запуске, кнопка 🌐) и тексты на нём — для меню и для летящих надписей игры
export let lang = "en";
export const L = () => I18N[lang];
// SPEC-011: other modules change this module's state only through these setters (live bindings are read-only there)
export function setCurrentLang(v) { return (lang = v); }
