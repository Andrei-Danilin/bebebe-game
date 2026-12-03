// SPEC-011: the Character screen's tabs and top bar (shopTabs, phoneShopBar). Client module (moved out of index.html in
// Phase C).

import { progress } from "../../../core/economy.js";
import { L } from "../../../i18n.js";
import { SHOP_TAB_ART } from "../../art.js";
import { backToWardrobe, closeShop, openFriends, setShopTab, SHOP_TABS } from "../../flow.js";
import { LOOK } from "../../look.js";
import { ctx, OUT } from "../../screen.js";
import { ui } from "../../state.js";
import { btnWide, fitButton, iconOf, iconOnlyButton, iconTab, layoutRow, roleSize, tabExtra, tabWanted } from "../btnlayout.js";
import { coinIcon, fillStroke, rr } from "../draw.js";
import { pText, scaledW } from "../text.js";
import { cpx, hudFont } from "../layout.js";

// компьютер: вкладки «Прогресс» · «Вещи» · «Гардероб» · «Улучшения» (SPEC-017, SPEC-026) от x, y, высота h, в ширину maxW (btnlayout: не влезают — все надписи мельче вместе)
const SHOP_TAB_ICONS = { progress: "🏆 ", album: "📒 ", items: "📦 ", wardrobe: "👕 ", upgrades: "⭐ " };
const shopTabText = (k, icons) => (icons ? SHOP_TAB_ICONS[k] : "") + L()[k + "Tab"];
export function shopTabs(x, y, h, maxW) {
  // (SPEC-076: five tabs, so their labels are at the small role; when their words still do not fit the room, the tabs that are not chosen show only their pictures, as on a phone: the chosen one keeps its label)
  const lay = layoutRow(x, maxW, SHOP_TABS.map(k => { const text = L()[k + "Tab"]; return { text, extra: tabExtra(h), pref: btnWide(0, text, "small", h) + tabWanted(h), min: h, icon: ui.shopTab === k ? undefined : SHOP_TAB_ICONS[k].trim() }; }), { role: "small", h, oneRow: true });
  SHOP_TABS.forEach((k, i) => {
    const p = lay.rows[0][i], color = ui.shopTab === k ? LOOK.MENU_LOOK.tabOn : LOOK.MENU_LOOK.tabOff;
    if (p.iconOnly) iconOnlyButton(p.x, y, p.w, h, SHOP_TAB_ART[k], SHOP_TAB_ICONS[k].trim(), color, () => setShopTab(k), "small", "tab:" + k);
    else iconTab(p.x, y, p.w, h, { icon: SHOP_TAB_ART[k], text: L()[k + "Tab"], full: shopTabText(k, true), color, act: () => setShopTab(k), id: "tab:" + k }, "small");
  });
}
// SPEC-017, телефон: верхняя полоса магазина — вкладки, монетки, средняя кнопка («Друзья» в гардеробе, «◀ Гардероб» на странице друзей; SPEC-026: сброс прогресса — на странице «Прогресс») и «Готово»: один ряд
// btnlayout (ширины меряются с LOOK.TEXT_TEST_SCALE: шрифты CI шире). SPEC-026: тесно и самым мелким текстом — у выбранной вкладки надпись, у остальных и у средней кнопки только значок
export function phoneShopBar(f) {
  const { X0, X1, Y0, B } = f, M = LOOK.MENU_LOOK, sel = ui.shopTab, c = cpx;
  ctx.font = hudFont(roleSize("normal"));
  const pw = Math.max(c(76), scaledW(String(progress.coins)) + c(42));
  const mid = sel !== "wardrobe" ? null
    : ui.wardrobePage === "friends" ? { text: "◀ " + L().wardrobeTab, color: M.ok, act: backToWardrobe }
    : { text: "👥 " + L().friends, color: M.friends, act: openFriends, pic: "ui_friends" };   // SPEC-027: короткая — значок 34_small_icons
  /** @type {any[]} */
  const items = [
    ...SHOP_TABS.map(k => ({ id: "tab:" + k, text: shopTabText(k, false), pic: SHOP_TAB_ART[k], color: sel === k ? M.tabOn : M.tabOff, act: () => setShopTab(k), icon: sel === k ? undefined : SHOP_TAB_ICONS[k].trim() })),
    { min: pw, rest: true },
    ...(mid ? [{ ...mid, icon: iconOf(mid.text), pref: btnWide(0, mid.text, "normal", B) * LOOK.PHONE_SHOP.RESET_FIT }] : []),   // (надпись средней кнопки — с запасом RESET_FIT: шрифты CI и iPhone шире наших)
    { text: L().ok, color: M.ok, act: closeShop }
  ].map(it => (it.text ? { min: B, pref: btnWide(0, it.text, "normal", B), ...it } : it));
  const lay = layoutRow(X0, X1 - X0, items, { role: "normal", h: B, oneRow: true });
  lay.rows[0].forEach((p, i) => {
    const it = items[i];
    if (!it.text) {
      rr(p.x, Y0 + c(4), p.w, B - c(8), c(12)); fillStroke(M.panel, 3);
      ui.hudRects.push({ id: "coins", x: p.x, y: Y0 + c(4), w: p.w, h: B - c(8) });
      coinIcon(p.x + c(16), Y0 + B / 2, c(10)); pText(String(progress.coins), p.x + c(30), Y0 + B / 2 + 1, "main", 17, p.w - c(36), "left", OUT, 900);
    } else if (p.iconOnly) iconOnlyButton(p.x, Y0, p.w, B, it.pic, p.text, it.color, it.act, "normal", it.id);
    else Object.assign(fitButton(p.x, Y0, p.w, B, p.text, it.color, it.act, "normal"), { id: it.id });
  });
}
