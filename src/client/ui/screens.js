// SPEC-011: the 2D pass of a frame (drawUI) and the per-mode dispatch (drawOverlay, drawOverlayPhone). Client module.

import { L } from "../../i18n.js";
import { paperCache, paperUI } from "./paper.js";
import { backToWardrobe, closeShop, openFriends } from "../menus.js";
import { nameInput, placeNameInput } from "../devices.js";
import { LOOK } from "../look.js";
import { ctx, PHONE, rotateWall, UH, UW, VIEW } from "../screen.js";
import { inMenus, mode, ui } from "../state.js";
import { albumDot, albumDotAt } from "../finds.js";
import { rewardDot } from "../rewards.js";
import { albumButtons, albumPage, drawAlbumBig, drawNewDot } from "./character/album.js";
import { itemsDesktop, itemsPhone } from "./character/items.js";
import { progressPage } from "./character/progress.js";
import { phoneShopBar, shopTabs } from "./character/tabs.js";
import { upgradeCardsDesktop, upgradeCardsPhone } from "./character/upgrades.js";
import { coinPlate, wardrobeDesktop, wardrobePhone } from "./character/wardrobe.js";
import { btnWide, fitButton, layoutPass } from "./btnlayout.js";
import { drawFx, drawMarkers, drawMood } from "./draw.js";
import { drawSecretJokes, drawSecretNote } from "./secrets-draw.js";
import { drawHome } from "./home.js";
import { drawLangScreen } from "./lang.js";
import { drawNextStarted, drawOnline, drawOnlineBadge } from "./online.js";
import { drawGrownups } from "./grownups-screen.js";
import { drawSettings } from "./settings.js";
import { drawBanner, drawHUD } from "./hud.js";
import { drawHUDPhone } from "./phone.js";
import { drawLessonCue, drawLessonTarget, drawTipTarget } from "./lesson.js";
import { drawRainBanner } from "./rain.js";
import { drawLevelCard, drawMap } from "./map.js";
import { menuFrame, phoneFrame } from "./menu.js";
import { drawNewItemsCard } from "./new-items.js";
import { drawSceneScreen, drawStory } from "./story.js";
import { fitText, label, pWrap } from "./text.js";
import { btnGap, cpx } from "./layout.js";
import { endPhone, loseDesktop, losePhone, pauseDesktop, pausePhone, winDesktop } from "./win.js";

// a card drawn over a screen: what is under it is not pressable and not checked (the layout audit)
const overCard = draw => { ui.buttons = []; ui.hudRects = []; ui.cards.length = 0; ui.textOverflows.length = 0; draw(); };

// SPEC-120: the wardrobe's "New in the wardrobe!" card, last of the shop screen: under it nothing is pressable
function wardrobeCard() { if (ui.newItems.length) overCard(drawNewItemsCard); }

// the screens that are one call, on a computer and on a phone alike (lang, online, settings, grownups)
// SPEC-110: the screens a level ends on (win, lose), by device; over a friend's end screen the card "{name} started the next level!"
const END_PHONE = { win: endPhone, lose: losePhone }, END_DESK = { win: winDesktop, lose: loseDesktop };
function endScreen(draw) { draw(); if (ui.onlineNext) overCard(drawNextStarted); }
const ONE_CALL = { home: () => { drawHome(); drawNewDot("home:shop", albumDot() || rewardDot()); },   // (SPEC-076: a new sticker's red dot on the Character button; SPEC-078: and a new accessory's)
   lang: drawLangScreen, online: drawOnline, settings: drawSettings, grownups: drawGrownups, story: drawStory, scene: drawSceneScreen };

// the Progress page with its Album and Secrets buttons, and the Album view (the sticker shown big is a card over the page)
const progressWithAlbum = () => { progressPage(); albumButtons(); };
const albumView = () => { albumPage(); if (ui.album.big !== null) overCard(drawAlbumBig); };
// the red dots of the Character screen: a new find or secret — on the Progress tab and on the button that leads to it (SPEC-089), a new accessory — on the Wardrobe tab
function characterDots() {
  const at = albumDotAt();
  drawNewDot("tab:progress", !!at); drawNewDot("progress:album:open", at === "album"); drawNewDot("progress:secrets:open", at === "secrets"); drawNewDot("tab:wardrobe", rewardDot());
}

function drawOverlayPhone() {
  const c = cpx;
  if (ONE_CALL[mode]) ONE_CALL[mode]();
  else if (mode === "map" || mode === "levelCard") {
    drawMap(ui.T);
    if (mode === "levelCard") overCard(drawLevelCard);   // под карточкой карта не нажимается
  } else if (mode === "shop") {
    const f = phoneFrame(), { X0, X1, Y0, Y1, B } = f;
    phoneShopBar(f);   // SPEC-017: вкладки (SPEC-026: «Прогресс» · «Вещи» · «Гардероб» · «Улучшения»), монетки, друзья, «Готово»
    const page = { progress: progressWithAlbum, album: albumView, upgrades: () => upgradeCardsPhone(X0, X1, Y0 + B + c(8), Y1), wardrobe: () => wardrobePhone(f) }[ui.shopTab] ?? (() => itemsPhone(f));
    page();
    characterDots();
    wardrobeCard();
  } else if (mode === "pause") pausePhone();
  else if (END_PHONE[mode]) endScreen(END_PHONE[mode]);
}

function drawOverlay() {
  if (mode === "play") return;
  ctx.fillStyle = "rgba(20,30,25,.55)"; ctx.fillRect(0, 0, UW, UH);
  if (PHONE) { drawOverlayPhone(); return; }
  if (ONE_CALL[mode]) ONE_CALL[mode]();
  else if (mode === "map" || mode === "levelCard") {
    drawMap(ui.T);
    if (mode === "levelCard") overCard(drawLevelCard);   // под карточкой карта не нажимается
  } else if (mode === "shop") {
    menuFrame();
    const F = LOOK.MENU_LOOK.frame, tx = UW / 2 - F.w / 2 + F.edge, coinX = UW / 2 + F.w / 2 - F.edge - F.coinsW;
    shopTabs(tx, LOOK.MENU_LOOK.tabRow.y, LOOK.MENU_LOOK.tabRow.h, coinX - btnGap() - tx);   // вкладки на месте заголовка, всё место до плашки монеток
    coinPlate(coinX, 46, F.coinsW, 38);
    ({ progress: progressWithAlbum, album: albumView, upgrades: upgradeCardsDesktop, wardrobe: wardrobeDesktop }[ui.shopTab] ?? itemsDesktop)();
    characterDots();
    if (ui.shopTab === "wardrobe") {
      // SPEC-017: ряд под колонками гардероба — подсказка про имена, «Готово», «Друзья» (на странице друзей — «◀ Гардероб»)
      const W = LOOK.MENU_LOOK.wardrobe, fr = ui.wardrobePage === "friends";
      if (!fr) fitText(L().tapToRename, UW / 2 - 265, W.rowY + W.rowH / 2, 14, 290, "center", LOOK.MENU_LOOK.note, 700);
      fitButton(UW / 2 - 100, W.rowY, 200, W.rowH, L().ok, LOOK.MENU_LOOK.ok, closeShop, "normal");
      const fText = fr ? "◀ " + L().wardrobeTab : "👥 " + L().friends;
      fitButton(UW / 2 + 130, W.rowY, btnWide(230, fText, "normal", W.rowH), W.rowH, fText, fr ? LOOK.MENU_LOOK.ok : LOOK.MENU_LOOK.friends, fr ? backToWardrobe : openFriends, "normal");   // (as wide as its words need: SPEC-074)
    } else if (ui.album.big === null) {   // (a sticker shown big of the Album view is a card over it: no OK under the card)
      fitButton(UW / 2 - 100, 540, 200, 50, L().ok, LOOK.MENU_LOOK.ok, closeShop, "normal");
    }
    wardrobeCard();
  } else if (mode === "pause") pauseDesktop();
  else if (END_DESK[mode]) endScreen(END_DESK[mode]);
}

// SPEC-074: every screen but the game (the menus, pause, win) that does not fit at the role sizes is drawn again with every role stepped down together (btnlayout.js layoutPass; what a pass draws is read-only: the
// effects, markers and mood only draw, and the lists they fill are emptied at the start of each pass); the game screen is drawn once
export function drawUI(t) {
  ui.draws++;
  const wall = rotateWall();   // (the "turn the phone" notice covers everything: the screen under it is not drawn, and does not need to fit)
  layoutPass(() => drawFrame(t, wall), mode, mode !== "play" && !wall);
}
function drawFrame(t, wall) {
  ui.buttonsGen = ui.screenSeq;                                       // SPEC-025: this frame's buttons belong to the screen now
  // SPEC-040: edgeArrows and hudRects are emptied, not remade (the __bb getters copy them)
  ui.buttons = []; ui.homeInfo = null; ui.progressInfo = null; ui.mapState = null; ui.cardInfo = null; ui.cardRect = null; ui.storyInfo = null; ui.sceneInfo = null; ui.bonusNote = null; ui.winLine = ""; ui.mmShown = false; ui.edgeArrows.length = 0; ui.hudRects.length = 0; ui.cards.length = 0; ui.downDrawn = []; ui.textOverflows = []; ui.textSizes = {}; ui.bannerRect = null; ui.bellRect = null; ui.freezeRect = null; ui.tipInfo = null; ui.kitHintRect = null; ui.heardHintRect = null; ui.tutorialHintRect = null; ui.lessonMarks = null; ui.meetTipDrawn = { rect: null, mark: null }; ui.stickMarks = []; ui.shopLayout = null; ui.winPanel = null; ui.settingsInfo = null; ui.albumInfo = null; ui.dots.length = 0;
  if (!paperUI()) paperCache.length = 0;                           // SPEC-020: и листы бумажных панелей — вне бумажных экранов
  ctx.setTransform(VIEW, 0, 0, VIEW, 0, 0);
  ctx.clearRect(0, 0, UW, UH);
  if (!inMenus()) { drawLessonTarget(t); drawTipTarget(t); drawMarkers(t); drawMood(t); drawSecretJokes(t); drawFx(); if (PHONE) drawHUDPhone(t); else drawHUD(t); drawLessonCue(t); } else ui.moodInfo = null;
  if (mode === "play" && ui.banner) drawBanner();
  drawSecretNote();                                      // SPEC-077: "New secret!" — in play only, after the banner, in its place
  if (!inMenus()) drawRainBanner();                    // SPEC-051: "Coin rain!" and the countdown (nothing outside the rain)
  if (mode === "play" && ui.onlinePlay) drawOnlineBadge();   // SPEC-013: the ping badge of the online HUD
  if (!wall) drawOverlay();
  if (PHONE && nameInput) {                // телефон: поле ввода следует за своей подписью (клавиатура могла поменять высоту экрана)
    const b = ui.buttons.find(q => q.id === "name:" + nameInput.slot);
    if (b) { nameInput.rect = { x: b.x, y: b.y, w: b.w, h: b.h }; placeNameInput(); }
  }
  ui.rotateShown = false;
  if (wall) drawWall();
}
// SPEC-038: under the "turn the phone" notice nothing is pressed (and not outside the phone mode either)
function drawWall() {
  ui.buttons = []; ui.rotateShown = true;
  ctx.fillStyle = "rgba(20,30,25,.92)"; ctx.fillRect(0, 0, UW, UH);
  if (PHONE) {   // телефон: узкий экран — крупно в несколько строк
    const h = pWrap(L().rotate, UW / 2, 0, "title", 30, UW - cpx(32), 3, "#fff", 900);   // мерка
    ctx.fillStyle = "rgba(20,30,25,1)"; ctx.fillRect(0, 0, UW, UH);
    pWrap(L().rotate, UW / 2, UH / 2 - h / 2, "title", 30, UW - cpx(32), 3, "#fff", 900);
  } else label(L().rotate, UW / 2, UH / 2, 44, "#fff");
}
