// SPEC-064 AC 7 / SPEC-074 AC 11: THE one list of screens the layout audit (layout-audit.spec.js) checks and `npm run shots` (scripts/shots.js) draws. A NEW SCREEN IS ONE LINE HERE: in SCREENS of screensOf (the
// canvas screens) or in onlineStates / onlineRun (the online room), CLAUDE.md. Test-side module, never part of the site.
const { mockServer, setUrl, MOCK, human, BOT, waitView, drawnOnline, tap } = require("./online-mock");
const { openGame, frames } = require("./helpers");

/**
 * Runs IN THE PAGE (so: no closure, nothing from this file; installScreens sends its source): the canvas screens → [name, how to get there, { mode: the mode the screen must be in, id: a button it must have,
 * cardless: no paper card on this screen (the page picture is its background, or it is the game itself: its buttons are checked against the screen), fits: no text of the screen is wider than its room (__bb.textOverflows; SPEC-081: the Book's cards are texts under one button) }]
 * @param {any} b window.__bb
 */
function screensOf(b) {
  const won = () => Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, true]));
  const openAll = () => { fresh(); for (const w of b.MAIN_WORLDS) Object.assign(b.progress.worlds[w], { unlocked: 20, won: won() }); };
  // (SPEC-075: a screen that owns the Full game turns enforcing on, one that picks a picture quality leaves it: the next one starts as the web beta, owning nothing, at the pinned tier — the order of the list never matters)
  const tipTime = b.CFG.TIP_LOOK.time;   // (the tip's screen holds its plate up)
  const fresh = () => {
    b.CFG.TIP_LOOK.time = tipTime;
    b.setProgress(null); b.CFG.MONETIZATION.enforce = false; b.entitlement.set("free", "test");   // (SPEC-083: a language's later screens must not inherit the Full game the "owned" screen bought in the first)
    delete window.__bbProbeMs; delete window.Capacitor; b.setAppUpdateWaiting(null); b.setAppUpdateHome("idle");
    if (b.quality.mode !== "high" || b.quality.tier !== "high") b.setQuality("high");
  };
  const win = (world, n, played) => () => { fresh(); b.progress.seen.ending = true; b.world = world; b.progress.worlds[world].unlocked = 20; b.level = n; b.startGame(1); played?.(); b.big.hp = 0; b.giveReward(true); b.mode = "win"; };
  // SPEC-110: the lose screen after the team's 3rd rest — with the coins of 5 hugs, 3 rescues and 3 star coins paid as leaving early, or with none
  const lose = coins => () => { fresh(); b.progress.seen.ending = true; b.world = "park"; b.level = 5; b.startGame(1); Object.assign(b.stats, coins ? { playerHugs: 5, playerRescues: 3, starCoins: 3 } : {}); b.giveReward(false); b.mode = "lose"; };
  const card = (world, n, open) => () => { if (open) openAll(); else fresh(); b.resetMenus(); b.world = world; b.mode = "map"; b.showCard(n); };
  // the list: [name, how to get there, { mode: the mode the screen must be in, id: a button it must have, cardless: no paper card on this screen (the page picture is its background, or it is the game itself: its buttons are checked against the screen) }]
  // SPEC-075: auto at a start probe of `ms` (3: high, 15: medium; the page's quality is pinned, so the probe is faked) or a tier by hand ("medium": no new renderer, the audit stays on one canvas)
  // SPEC-087: __bb.mode does not open the grown-ups screen; the audit answers the real gate (the card's right answer button) in the page
  const grownUps = () => { b.mode = "settings"; b.grownUps.open(); const g = b.grownUps.gate; [...document.querySelectorAll("#gate button[data-act=answer]")].find(x => x.textContent === String(g.a * g.b)).click(); };
  // SPEC-109: a win with a contest — every line of the reward and the rows of the kids (hugs, rescues, coins, medals; a bot's medal pays nobody): hugs[i] / rescues[i] of Little One i, the first kid's hug took the last heart
  const contest = (hugs, rescues) => win("park", 5, () => {
    const g = b.game, ls = g.littles, push = (type, d) => { g.events.push({ t: 1, type, ...d }); g.eventSeq = (g.eventSeq ?? 0) + 1; };
    hugs.forEach((n, i) => { for (let k = 0; k < n; k++) push("hug", { who: i, kind: ls[i].kind, last: i === 0 && k === n - 1 }); });
    rescues.forEach((n, i) => { for (let k = 0; k < n; k++) push("rescued", { who: (i + 1) % ls.length, by: ls[i].kind, helper: i }); });
    const mine = list => list.reduce((t, n, i) => t + (ls[i].kind === "player" ? n : 0), 0);
    Object.assign(b.stats, { hugs: hugs.reduce((t, n) => t + n, 0), playerHugs: mine(hugs), playerRescues: mine(rescues), lastHugs: 1, starCoins: 6 });
  });
  const quality = (ms, hand) => { window.__bbProbeMs = ms; b.setQuality(hand || "auto"); };
  // SPEC-097: auto below the device's start tier — a computer's probe says medium; a touch device starts at medium (no probe), so only a step-down in play (slow frames fed to the monitor) gets it below
  const simplified = () => { quality(15); for (let i = 0, t = 0; i < 400 && !b.quality.simplified; i++) b.qualityFrame(0.08, "play", (t += 80)); b.resetQualityNote(); };
  // SPEC-076: the Album tab on the page of `world` with the finds `ids` (`after` — the state the screen is in)
  const albumOf = (ids, world, after) => () => {
    openAll(); b.progress.finds = Object.fromEntries(ids.map(id => [id, new Date(Date.now() - 60_000).toISOString()])); b.progress.seen.albumAt = new Date().toISOString();
    b.progress.lastWorld = world; b.resetMenus(); b.openShop("home", "album");
    if (after) after();
  };
  // SPEC-077: the Book of secrets (the album's last page) with the secrets `ids` (`after` — the state the screen is in)
  const bookOf = (ids, after) => () => {
    openAll(); b.progress.secrets = Object.fromEntries(ids.map(id => [id, new Date(Date.now() - 60_000).toISOString()])); b.progress.seen.albumAt = new Date().toISOString();
    b.resetMenus(); b.openShop("home", "album"); b.showAlbumPage(b.WORLDS.length);
    if (after) after();
  };
  // SPEC-078: the wardrobe with every kid and Dad trying on accessory number `n` of their lists (`own`: the first ones are owned, so they are worn); `after` — the state the screen is in
  const wardrobeExtras = (own, n, after) => () => {
    openAll(); b.progress.owned.extra = own ? ["starshades", "moustache"] : []; b.progress.owned.dadExtra = own ? ["partyhat", "chefhat"] : [];
    b.resetMenus(); b.openShop("home", "wardrobe"); b.cycleOutfit("p1", "extra", n); b.cycleOutfit("p2", "extra", n); b.cycleBig(n, "dadExtra");
    if (after) after();
  };
  // SPEC-081: the same with a hat the kid does not own tried on too, so the Buy note is up ("Not enough coins"; armed: "Tap again" after the first tap on the Buy button)
  const wardrobeBuy = armed => () => {
    wardrobeExtras(false, 0)();
    const set = (slot, i) => b.cycleOutfit("p1", slot, i - b.outfits.shown.p1[slot]);   // (the choices stay between screens: an absolute pick)
    const hat = b.wardrobe().hat.findIndex(q => q.price > 0);
    set("extra", 2); set("hat", hat); b.progress.coins = armed ? b.wardrobe().hat[hat].price : 0;   // (just enough: a long coin number would squeeze the tabs)
    if (!armed) return;
    b.drawNow(); b.tapButton("buy-look:p1"); b.drawNow();
    if (!b.buttonRects.find(q => q.id === "buy-look:p1")?.text.startsWith("✔")) throw new Error("the Buy button is not armed");   // (never silently "Not enough coins")
  };
  // SPEC-120: the wardrobe opened with the first `n` secrets of the Book found (one a minute, the last a minute ago; 4: the clown nose, 8: Dad's curlers too, 12: the cupcakes): its "New in the wardrobe!" card
  const wardrobeNew = n => () => {
    const now = Date.now();
    openAll(); b.progress.finds = {}; b.progress.secrets = Object.fromEntries(b.CFG.SECRETS.list.slice(0, n).map((q, i) => [q.id, new Date(now - (n - i) * 60_000).toISOString()]));
    b.resetMenus(); b.openShop("home", "wardrobe"); b.drawNow();
    if (!b.newItems.length || !b.buttonRects.some(q => q.id === "new-items:ok")) throw new Error("no card is drawn");   // (never silently an empty wardrobe)
  };
  const SCREENS = [
    ["home", () => { fresh(); b.resetMenus(); b.mode = "home"; }, { mode: "home", id: "home:play", cardless: true }],
    // SPEC-114: the Android app's home screen has the exit button (top left); the audit fakes the bridge by hand (native.js reads window.Capacitor at every call) and fresh() of the next screen removes it
    ["home (app)", () => { fresh(); b.resetMenus(); window.Capacitor = { isNativePlatform: () => true, Plugins: {} }; b.mode = "home"; }, { mode: "home", id: "home:exit", cardless: true }],
    ["home (all open)", () => { openAll(); b.resetMenus(); b.mode = "home"; }, { mode: "home", id: "home:play", cardless: true }],
    ["map park", () => { fresh(); b.resetMenus(); b.world = "park"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["map park (all open)", () => { openAll(); b.resetMenus(); b.world = "park"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["map school (closed)", () => { fresh(); b.resetMenus(); b.world = "school"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["level card open", card("park", 1, false), { mode: "levelCard", id: "card:close" }],
    ["level card boss", card("park", 20, true), { mode: "levelCard", id: "card:close" }],
    ["level card locked", card("school", 8, false), { mode: "levelCard", id: "card:close" }],
    // SPEC-076 AC 8–9: the card's sticker slot (a missing one: the silhouette; a found one: the sticker) and the map's corners and "🔍 n/6" (the Winter's world title is the longest)
    ["level card (a sticker hides)", card("park", 3, true), { mode: "levelCard", id: "card:close" }],
    ["level card (a sticker found)", () => { card("park", 3, true)(); b.progress.finds = { "park-3": new Date(Date.now() - 60_000).toISOString() }; }, { mode: "levelCard", id: "card:close" }],
    ["map park (stickers found)", () => { openAll(); b.progress.finds = Object.fromEntries(["park-3", "park-6", "park-12"].map(id => [id, new Date(Date.now() - 60_000).toISOString()])); b.resetMenus(); b.world = "park"; b.mode = "map"; }, { mode: "map", id: "maptab:park" }],
    ["tip card", () => { card("field", 1, true)(); b.openTip(); }, { mode: "levelCard", id: "tip:ok" }],
    ["tip card (the banana snake)", () => { card("park", 5, true)(); b.openSnakeTip(1); }, { mode: "levelCard", id: "tip:ok" }],   // SPEC-111
    ["pause", () => { fresh(); b.startGame(1); b.mode = "pause"; }, { mode: "pause", id: "resumeGame" }],
    ["win", win("park", 3), { mode: "win", id: "nextLevel" }],
    ["win (contest, the kid's medals)", contest([6, 2, 1], [3, 1, 0]), { mode: "win", id: "nextLevel" }],
    ["win (contest, a bot's medals)", contest([2, 1, 5], [0, 0, 4]), { mode: "win", id: "nextLevel" }],
    ["win (world done)", win("park", 20), { mode: "win", id: "toMap" }],
    ["lose", lose(true), { mode: "lose", id: "retryLevel" }],
    ["lose (no coins)", lose(false), { mode: "lose", id: "retryLevel" }],
    ["win (boss, school)", win("school", 20), { mode: "win", id: "toMap" }],
    ["lose (a friend started the next level)", () => { lose(true)(); b.setOnlineNext(true); }, { mode: "lose", id: "online:next:join" }],
    ["win (a friend started the next level)", () => { win("park", 3)(); b.setOnlineNext(true); }, { mode: "win", id: "online:next:join" }],
    // SPEC-089: Progress has the Album and Secrets buttons (the longest counts: every sticker and every secret found; the dots: a new find) — the tabs are four, the Album a view the Album button opens
    ["shop progress", () => { openAll(); b.resetMenus(); b.openShop("home", "progress"); }, { mode: "shop", id: "progress:secrets:open" }],
    ["shop progress (every sticker and secret found)", () => { openAll(); b.progress.finds = Object.fromEntries(b.CFG.FINDS.list.map(f => [f.id, new Date(Date.now() - 60_000).toISOString()])); b.progress.secrets = Object.fromEntries(b.CFG.SECRETS.list.map(q => [q.id, new Date(Date.now() - 60_000).toISOString()])); b.resetMenus(); b.openShop("home", "progress"); }, { mode: "shop", id: "progress:album:open" }],
    ["shop progress (a new sticker: the dots)", () => { openAll(); b.progress.finds = { "park-3": new Date(Date.now() - 60_000).toISOString() }; b.resetMenus(); b.openShop("home", "progress"); }, { mode: "shop", id: "progress:album:open" }],
    ["shop items", () => { openAll(); b.resetMenus(); b.openShop("home", "items"); }, { mode: "shop", id: "closeShop" }],
    ["shop upgrades", () => { openAll(); b.resetMenus(); b.openShop("home", "upgrades"); }, { mode: "shop", id: "closeShop" }],
    ["shop wardrobe", () => { openAll(); b.resetMenus(); b.openShop("home", "wardrobe"); }, { mode: "shop", id: "closeShop" }],
    ["shop wardrobe friends", () => { openAll(); b.resetMenus(); b.openShop("home", "wardrobe"); b.wardrobePage = "friends"; }, { mode: "shop", id: "backToWardrobe" }],
    ["shop wardrobe (new: one item)", wardrobeNew(4), { mode: "shop", id: "new-items:ok", fits: true }],
    ["shop wardrobe (new: Dad's item first)", wardrobeNew(8), { mode: "shop", id: "new-items:ok", fits: true }],
    ["shop wardrobe (new: four items, +1 more)", wardrobeNew(12), { mode: "shop", id: "new-items:ok", fits: true }],
    // SPEC-078: the Extra rows — a locked accessory tried on (the plate says what earns it; the Football field's page is the longest), owned ones worn, a world the Full game opens (🎁)
    ["shop wardrobe (extras locked)", wardrobeExtras(false, 2), { mode: "shop", id: "closeShop" }],
    ["shop wardrobe (extras worn)", wardrobeExtras(true, 1), { mode: "shop", id: "closeShop" }],
    ["shop wardrobe (extras: a world the Full game opens)", wardrobeExtras(false, 2, () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "closeShop" }],
    // SPEC-083: owned, but the Full game opens it (🎁); the Field's page full on a free device (🎁 in place of "Try it on"); all twelve secrets on a free device (🎁 for the 8 and the 12)
    ["shop wardrobe (extras: owned, the Full game opens)", wardrobeExtras(true, 3, () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "closeShop" }],
    ["album (the Field full, the Full game opens)", albumOf(["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"], "field", () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:gift" }],
    // SPEC-083: not earned, the Full game opens it — 🎁 and what it takes: the Book's 8 and 12 with paid-world secrets found (the 4 waits for a free one), a paid page not full yet
    ["book (gift slots with their need line, free device)", bookOf(["sleepy", "dizzy", "grouphug", "statues", "surf"], () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:gift:1", fits: true }],
    ["album (a paid page not full, the Full game opens)", albumOf(["field-3", "field-6"], "field", () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:gift" }],
    ["book (twelve secrets, free device)", bookOf(b.CFG.SECRETS.list.map(s => s.id), () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:gift:1", fits: true }],
    ["shop wardrobe (extras: a locked accessory and a Buy note)", wardrobeBuy(false), { mode: "shop", id: "buy-look:p1" }],
    ["shop wardrobe (extras: a locked accessory and the Buy button armed)", wardrobeBuy(true), { mode: "shop", id: "buy-look:p1" }],
    // SPEC-076: the album — a page empty, half full, full, a world the Full game opens (🎁), a sticker shown big (found and missing)
    ["album (empty)", albumOf([], "park"), { mode: "shop", id: "album:slot:0" }],
    ["album (half full)", albumOf(["park-3", "park-12", "park-15"], "park"), { mode: "shop", id: "album:slot:0" }],
    ["album (full)", albumOf(["park-3", "park-6", "park-9", "park-12", "park-15", "park-18"], "park"), { mode: "shop", id: "album:slot:0" }],
    // SPEC-078: the reward strip — a full page shows its two accessories, "New in the wardrobe!" and "Try it on" (the Football field: the longest world name); the Book's three slots, two of them earned (8 secrets)
    ["album (the Field full: the reward)", albumOf(["field-3", "field-6", "field-9", "field-12", "field-15", "field-18"], "field"), { mode: "shop", id: "album:try" }],
    ["book (eight secrets: two rewards)", bookOf(["sleepy", "dizzy", "grouphug", "doublekiss", "banana2", "closecall", "puddles", "goal"]), { mode: "shop", id: "album:try:1" }],
    ["album (a world the Full game opens)", albumOf([], "field", () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:slot:0" }],
    ["album (a world the progress keeps shut)", () => { fresh(); b.progress.lastWorld = "field"; b.resetMenus(); b.openShop("home", "album"); }, { mode: "shop", id: "album:slot:0" }],
    ["album (a found sticker big)", albumOf(["park-3"], "park", () => b.showAlbumSlot(0)), { mode: "shop", id: "album:close" }],
    ["book (empty)", bookOf([]), { mode: "shop", id: "album:slot:0" }],
    ["book (half full)", bookOf(["sleepy", "grouphug", "banana2", "puddles", "icecream", "surf"]), { mode: "shop", id: "album:slot:0" }],
    ["book (full)", bookOf(b.CFG.SECRETS.list.map(s => s.id)), { mode: "shop", id: "album:slot:0", fits: true }],
    ["book (worlds the Full game opens)", bookOf(["sleepy"], () => { b.CFG.MONETIZATION.enforce = true; }), { mode: "shop", id: "album:slot:0" }],
    ["book (a found secret big)", bookOf(["goal"], () => b.showAlbumSlot(7)), { mode: "shop", id: "album:close" }],
    ["book (a missing secret big)", bookOf(["goal"], () => b.showAlbumSlot(6)), { mode: "shop", id: "album:close" }],
    ["album (a missing sticker big)", albumOf(["park-3"], "park", () => b.showAlbumSlot(1)), { mode: "shop", id: "album:close" }],
    ["settings (auto, high)", () => { fresh(); b.resetMenus(); quality(3); b.openSettings(); }, { mode: "settings", id: "settings:back" }],
    ["settings (auto, medium: the note line)", () => { fresh(); b.resetMenus(); simplified(); b.openSettings(); }, { mode: "settings", id: "settings:back" }],
    ["settings (a tier by hand)", () => { fresh(); b.resetMenus(); quality(3, "medium"); b.openSettings(); }, { mode: "settings", id: "settings:back" }],
    ["settings (full game owned)", () => { fresh(); b.resetMenus(); quality(3); b.CFG.MONETIZATION.enforce = true; b.entitlement.set("full", "test"); b.openSettings(); }, { mode: "settings", id: "settings:back" }],
    ["grown-ups (undo offered)", () => { fresh(); b.resetMenus(); grownUps(); }, { mode: "grownups", id: "grownups:undo" }],   // (installScreens made a real reset copy: the Undo of a reset that has been done)
    ["home (quality note)", () => { fresh(); b.resetMenus(); simplified(); b.mode = "home"; }, { mode: "home", id: "home:quality", cardless: true }],
    ["home (app update note)", () => { fresh(); b.resetMenus(); b.setAppUpdateWaiting(true); b.mode = "home"; }, { mode: "home", id: "home:update", cardless: true }],   // SPEC-097: the game update that waits for the kid's button (the web's note, in the app)
    ["home (app update note, the press did not work)", () => { fresh(); b.resetMenus(); b.setAppUpdateWaiting(true); b.setAppUpdateHome("failed"); b.mode = "home"; }, { mode: "home", id: "home:update", cardless: true }],   // SPEC-097 review: the same note says "Didn't work — tap to try again"
    ["home (app update and quality notes)", () => { fresh(); b.resetMenus(); simplified(); b.setAppUpdateWaiting(true); b.mode = "home"; }, { mode: "home", id: "home:update", cardless: true }],
    ["lang", () => { fresh(); b.resetMenus(); b.openLangScreen(); }, { mode: "lang", id: "lang:en", cardless: true }],
    ["play HUD", () => { fresh(); b.startGame(1); b.mode = "play"; }, { mode: "play", id: "hud:pause", cardless: true }],
    ["play HUD (Found it!)", () => { fresh(); b.world = "park"; b.level = 3; b.startGame(1); b.mode = "play"; const c = b.game.find.cell; Object.assign(b.game.littles[0], { x: (c.x + 0.5) * 32, y: (c.y + 0.5) * 32 }); b.update(1 / 60); }, { mode: "play", id: "hud:pause", cardless: true }],   // SPEC-076: the plate in the place of "Dad heard you"
    // SPEC-127: the plate of a first-meeting tip (the longest words), held up while the screen is measured
    ["play HUD (first-meeting tip)", () => { fresh(); window.__bbNoTips = false; b.CFG.TIP_LOOK.time = 1e9; b.progress.inv.mittens = 3; b.progress.equip[0] = "mittens"; b.startGame(1); b.mode = "play"; b.update(1 / 60); window.__bbNoTips = true; if (!b.meetTip) throw new Error("no tip came"); }, { mode: "play", id: "hud:pause", cardless: true }],
    ["play HUD (New secret!)", () => { fresh(); b.world = "park"; b.level = 3; b.startGame(1); b.mode = "play"; b.secretFire("grouphug"); for (let i = 0; i < 30; i++) b.update(1 / 60); }, { mode: "play", id: "hud:pause", cardless: true }],   // SPEC-077: the note in the level banner's place (the longest name in ru)
    // SPEC-126: the three lesson layouts (move, tiptoe, kiss cue); every step's words are checked in tutorial.spec.js — a new game per step, size and language is slow in software
    ...[1, 2, 6].map(n => [`lesson step ${n}`, () => { fresh(); b.resetMenus(); b.mode = "home"; b.openTutorial("map", "game1"); while (b.tutorial.hint < n) { b.game.tut.t = b.CFG.TUTORIAL.stepMax; b.update(1 / 60); } }, { mode: "play", id: "tutorial:skip", cardless: true }]),
    ...["fresh", "open"].flatMap(o => b.STORY.map(c => [`story ${c.id} (${o})`, () => { if (o === "open") openAll(); else fresh(); b.resetMenus(); b.openStory(c.id, "home"); }, { mode: "story", id: "story:next" }])),
    // SPEC-128: the choice of how to learn and the offer of the lesson after the pictures
    ...[["tutorial_choose", "ask:play"], ["tutorial_offer", "ask:yes"]].map(([scene, id]) => [scene, () => { fresh(); b.resetMenus(); b.openScene(scene, null, { mark: false }); }, { mode: "scene", id, cardless: true }]),
    ["thanks card (the credits)", () => { fresh(); b.resetMenus(); b.openScene("ending", null, { mark: false }); b.sceneNext(); }, { mode: "scene", id: "scene:next", cardless: true }],   // SPEC-056 AC 14: "Who made the game" under "Thank you for playing!"
    ...b.SCENE_IDS.slice(0, 3).map(id => [`scene ${id}`, () => { fresh(); b.resetMenus(); b.openScene(id, null, { mark: false }); }, { mode: "scene", id: "scene:skip", cardless: true }])
  ];
  return SCREENS;
}
// puts the list into the page as window.__auditScreens(b) (the page may need `bypassCSP`: Playwright's config has it; scripts/shots.js sets it)
// ... and makes a real reset copy first (the grown-ups screen offers its Undo while it exists): the reset keeps the save as a copy, written a moment later
async function installScreens(page) {
  await page.evaluate(src => { window.__auditScreens = new Function("return " + src)(); }, screensOf.toString());
  await page.evaluate(() => window.__bb.resetProgress());
  await page.waitForFunction(() => window.__bb.save.info.copies.reset);
}

const friends = [human(1, 1, { hair: 1, hat: 1, jacket: 1, pants: 1 }), human(2, 2, { hair: 2, hat: 2, jacket: 2, pants: 2 }), human(3, 3, { hair: 3, hat: 3, jacket: 3, pants: 3 })];
const longNames = (page, lang) => page.evaluate(l => { const I = window.__bb.I18N[l], all = []; for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) all.push([I.onlineName(a, b).length, a, b]); return all.sort((x, y) => y[0] - x[0]).slice(0, 5).map(([, a, b]) => [a, b]); }, lang);
// the states in order: [name, how to get there from the one before, a button it has]. A guest has his own run (the room is somebody else's), and the screens with no room (connecting, an update is needed) theirs
const onlineStates = (page, mock) => [
  ["online entry", async () => { await tap(page, "home:online"); await waitView(page, "entry"); }, "online:create"],
  ["online joining", async () => { await tap(page, "online:join"); await waitView(page, "joining"); }, "online:go"],
  ["online error", async () => { await page.evaluate(() => window.__bb.joinOnline("AB1")); await waitView(page, "error"); }, "online:back"],
  ["online step 1 (alone)", async () => { await tap(page, "online:back"); await tap(page, "home:online"); await tap(page, "online:create"); await waitView(page, "lobby"); }, "online:invite"],
  ["online step 1 (friends)", async () => { mock.set({ slots: [human(0, 0), ...friends.slice(0, 2), BOT, BOT] }); await page.waitForFunction(() => window.__bb.buttonRects.some(r => r.id === "online:faces")); }, "online:start"],
  ["online step 2 (owner)", async () => { await tap(page, "online:faces"); await page.waitForFunction(() => window.__bb.online.step === "waiting"); await page.waitForFunction(() => window.__bb.slotPictures.length > 0); }, "online:start"],
  ["online step 2 (owner, locked)", async () => { mock.set({ locked: true }); await page.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "online:slot:0")); await frames(page); }, "online:lock"],
  // SPEC-076 AC 7e: the chip of a level that hides a sticker has its slot (the rest of the run stays on this level)
  ["online step 2 (a level that hides a sticker)", async () => { mock.set({ locked: false, n: 6 }); await page.waitForFunction(() => window.__bb.hudRects.some(r => r.id === "online:levelCard" && r.n === 6 && r.find)); await frames(page); }, "online:start"]
];
// the installed app's update-required screen (SPEC-061): Update now, then what it says after a failure, when Google Play has to do it, and the progress bar
async function appScreens(page, at) {
  await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "error");
  await at("online update required (app)", "online:update");
  for (const phase of ["failed", "store", "working", "offline"]) {
    await page.evaluate(p => { Object.defineProperty(navigator, "onLine", { value: p !== "offline", configurable: true }); window.__bb.setAppUpdateNow(p === "offline" ? "idle" : p, 60); }, phase);
    await at(`online update required (app, ${phase})`, phase === "working" ? "online:back" : "online:update");
  }
}
// a run through the online screens of one language: kind "owner" (the states above), "guest" (his waiting screen), "app" (the update-required screen of the installed app, SPEC-061) or "other" (a room that never answers: connecting; a server that needs a newer game: the error with
// Update now). `audit(page, name, id)` is called with the page on each screen once it is drawn (the layout audit resizes and measures, scripts/shots.js takes pictures); `view`: { ctxOpts: the browser context, query: "?phone=1" or "", base: the site's address (default: the tests') }
async function onlineRun(browser, { ctxOpts, query, base }, lang, kind, audit) {
  const context = await browser.newContext(ctxOpts), page = await context.newPage();
  let hello = "silent";
  try {
    const mock = await mockServer(page, kind === "guest" ? { slots: [human(0, 0), human(5, 7), human(6, 6), BOT, BOT], slot: 1, owner: 0, n: 6, step: "waiting" } : { slots: [human(0, 0), BOT, BOT, BOT, BOT], slot: 0, owner: 0, onHello: kind === "other" || kind === "app" ? ws => { if (hello === "update") ws.send(JSON.stringify({ type: "updateRequired", protocol: 1 })); } : null });
    await setUrl(page, MOCK);
    const errors = await openGame(page, { query: kind === "app" ? `${query}${query ? "&" : "?"}app=1` : query, lang, base });   // "app": the installed app's test door (SPEC-061: its Update now, with its states)
    await page.waitForFunction(() => window.__bb.artInfo.done);
    const at = async (name, id) => { await drawnOnline(page); await frames(page); await audit(page, name, id); };
    if (kind === "guest") {
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "lobby");
      await page.waitForFunction(() => window.__bb.slotPictures.length > 0);
      await at("online step 2 (guest)", "online:leave");
      mock.set({ slots: [human(0, 0, undefined, { connected: false }), human(5, 7), human(6, 6), BOT, BOT] });   // SPEC-113: the owner dropped: the crown waits for him ("Waiting for … to come back…")
      await page.waitForFunction(() => window.__bb.online.state?.slots?.[0]?.connected === false);
      await at("online step 2 (guest, the owner is away)", "online:leave");
    } else if (kind === "other") {
      await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "connecting");
      await at("online connecting", "online:back");
      hello = "update";
      await tap(page, "online:back"); await tap(page, "home:online"); await page.evaluate(() => window.__bb.joinOnline("K7QX2")); await waitView(page, "error");
      await at("online update required", "online:update");
    } else if (kind === "app") {
      hello = "update";
      await appScreens(page, at);
    } else {
      const names = await longNames(page, lang);
      for (const [name, go, id] of onlineStates(page, mock)) { await go(); await at(name, id); }
      mock.set({ slots: names.slice(0, 4).map(([a, b], i) => human(a, b, { hair: i, hat: i, jacket: i, pants: i })).concat([BOT]), locked: false });
      await page.waitForFunction(n => window.__bb.hudRects.some(r => r.id === "online:slot:0" && r.text === window.__bb.I18N[window.__bb.lang].onlineName(n[0], n[1])), names[0]);
      await at("online step 2 (the longest names)", "online:start");
    }
    if (errors.length) throw new Error("page errors: " + errors.join("; "));
  } finally { await context.close(); }
}

module.exports = { screensOf, installScreens, onlineRun, ONLINE_KINDS: ["owner", "guest", "other", "app"] };
