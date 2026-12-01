# SPEC-074 step 1: the layout audit BEFORE any fix

Run: `PW_FONT=ci npx playwright test tests/layout-audit.spec.js` on commit-to-be (step 1 only records `b.vis`/`b.lines`; no layout change), 2026-12-01, GPU, CI's font (DejaVu Sans, TEXT_TEST_SCALE 1.15 as the audit sets it). Label sizes below are CSS px on the phone, UI px on the desktop. The new checks: padding × 0.9 from the visible paper (`b.vis`), one size per provisional role (home Play = `homePlay`, the other home buttons = `homeSub`, `b.main` = `main`, the rest = `normal`; real roles come in step 3), no "…", one line, `b.layoutShrunk` unset (it does not exist yet: passes vacuously).

## Failures by kind

| variant | sizes differ on one screen | padding from the visible paper | sizes differ across screens | second line | total |
|---|---:|---:|---:|---:|---:|
| phone | 70 | 208 | 4 | 0 | 282 |
| phone, pixel ratio 2 | 33 | 107 | 2 | 0 | 142 |
| phone, pixel ratio 3 | 33 | 157 | 2 | 0 | 192 |
| desktop | 184 | 280 | 4 | 0 | 468 |
| online phone | 40 | 70 | 4 | 6 | 120 |
| online phone, pixel ratio 3 | 20 | 34 | 2 | 0 | 56 |
| online desktop | 8 | 52 | 4 | 12 | 76 |

No label is cut with "…" and nothing is outside a card or the screen at any size: the old checks stay green. Everything that fails is new: the padding from the visible paper, labels of one role in different sizes, and 2-line labels.

## Worst screens (rows over every variant, size and language)

| screen | rows | of which |
|---|---:|---|
| shop upgrades | 91 | sizes differ on one screen 24, padding from the visible paper 67 |
| shop progress | 73 | sizes differ on one screen 24, padding from the visible paper 49 |
| shop items | 73 | sizes differ on one screen 24, padding from the visible paper 49 |
| online step 2 (owner) | 60 | padding from the visible paper 42, sizes differ on one screen 12, second line 6 |
| online step 2 (the longest names) | 60 | padding from the visible paper 42, sizes differ on one screen 12, second line 6 |
| shop wardrobe | 59 | sizes differ on one screen 24, padding from the visible paper 35 |
| shop wardrobe friends | 54 | sizes differ on one screen 24, padding from the visible paper 30 |
| online step 2 (owner, locked) | 53 | padding from the visible paper 35, sizes differ on one screen 12, second line 6 |
| online step 2 (guest) | 33 | padding from the visible paper 21, sizes differ on one screen 12 |
| win | 32 | padding from the visible paper 32 |
| story began (fresh) | 32 | padding from the visible paper 24, sizes differ on one screen 8 |
| story park (fresh) | 32 | padding from the visible paper 24, sizes differ on one screen 8 |
| story field (fresh) | 32 | padding from the visible paper 24, sizes differ on one screen 8 |
| story city (fresh) | 32 | padding from the visible paper 24, sizes differ on one screen 8 |
| story school (fresh) | 32 | padding from the visible paper 24, sizes differ on one screen 8 |

## Labels that do not keep their padding from the visible paper, per language

One row per (language, button, label); `rows` = in how many (size, screen) cases; `worst` = the largest shortfall in px (needed padding minus the smaller side's padding); `screens` lists up to five. The same button repeated on several screens is one row.

### en: 15 labels

| button id | label | rows | worst short by | screens |
|---|---|---:|---:|---|
| shopAfterWin | 🎒 Character | 18 | 1.8 | win; win (world done); win (boss, school) |
| shopAfterLose | 🎒 Character | 6 | 1.8 | lose |
| lang:pt | Português | 3 | 1.4 | lang |
| online:changeLevel | ✏ Change level | 15 | 1.1 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names) |
| story:rules | ❓ How to play | 96 | 0.9 | story began (fresh); story park (fresh); story field (fresh); story city (fresh); story school (fresh) |
| tab:progress | 🏆 Progress | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:items | 📦 Items | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:wardrobe | 👕 Wardrobe | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:upgrades | ⭐ Upgrades | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| online:leave | ◀ Leave | 9 | 0.9 | online step 1 (alone); online step 1 (friends); online step 2 (guest) |
| tab:progress | Progress | 5 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:items | Items | 5 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:wardrobe | Wardrobe | 5 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:upgrades | Upgrades | 5 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| online:lock | 🔓 Unlock room | 2 | 0.6 | online step 2 (owner, locked) |

### es: 14 labels

| button id | label | rows | worst short by | screens |
|---|---|---:|---:|---|
| shopAfterWin | 🎒 Personaje | 18 | 1.8 | win; win (world done); win (boss, school) |
| shopAfterLose | 🎒 Personaje | 6 | 1.8 | lose |
| online:share | 🔗 Compartir | 20 | 1.6 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names); online step 2 (guest) |
| lang:pt | Português | 3 | 1.4 | lang |
| online:changeLevel | ✏ Cambiar nivel | 15 | 1.1 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names) |
| tab:progress | Progreso | 14 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:items | Cosas | 14 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:wardrobe | Ropa | 14 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| story:rules | ❓ Cómo se juega | 96 | 0.9 | story began (fresh); story park (fresh); story field (fresh); story city (fresh); story school (fresh) |
| tab:upgrades | Mejoras | 11 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:progress | 🏆 Progreso | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:items | 📦 Cosas | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:wardrobe | 👕 Ropa | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| online:lock | 🔒 Cerrar sala | 6 | 0.9 | online step 2 (owner); online step 2 (the longest names) |

### pt: 17 labels

| button id | label | rows | worst short by | screens |
|---|---|---:|---:|---|
| shopAfterWin | 🎒 Personagem | 18 | 1.8 | win; win (world done); win (boss, school) |
| shopAfterLose | 🎒 Personagem | 6 | 1.8 | lose |
| online:share | 🔗 Compartilhar | 20 | 1.6 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names); online step 2 (guest) |
| lang:pt | Português | 3 | 1.4 | lang |
| online:changeLevel | ✏ Trocar de fase | 15 | 1.1 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names) |
| online:lock | 🔒 Trancar sala | 10 | 1.0 | online step 2 (owner); online step 2 (the longest names) |
| story:rules | ❓ Como jogar | 96 | 0.9 | story began (fresh); story park (fresh); story field (fresh); story city (fresh); story school (fresh) |
| tab:wardrobe | 👕 Guarda-roupa | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:upgrades | ⭐ Melhorias | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:progress | Progresso | 3 | 0.8 | shop progress; shop items; shop upgrades |
| tab:items | Itens | 3 | 0.8 | shop progress; shop items; shop upgrades |
| tab:wardrobe | Guarda-roupa | 3 | 0.8 | shop progress; shop items; shop upgrades |
| tab:upgrades | Melhorias | 3 | 0.8 | shop progress; shop items; shop upgrades |
| upg:fastFeet | Pegar 🪙 150 | 4 | 0.7 | shop upgrades |
| upg:longItems | Pegar 🪙 150 | 4 | 0.7 | shop upgrades |
| upg:quickHelp | Pegar 🪙 150 | 4 | 0.7 | shop upgrades |
| online:invite | Convidar amigos → | 2 | 0.6 | online step 1 (alone) |

### ru: 24 labels

| button id | label | rows | worst short by | screens |
|---|---|---:|---:|---|
| toHome | 🏠 Главная | 6 | 1.8 | pause |
| shopAfterWin | 🎒 Персонаж | 18 | 1.8 | win; win (world done); win (boss, school) |
| shopAfterLose | 🎒 Персонаж | 6 | 1.8 | lose |
| online:share | 🔗 Поделиться | 20 | 1.6 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names); online step 2 (guest) |
| toMap | 🗺 Карта | 8 | 1.6 | win; lose |
| lang:pt | Português | 3 | 1.4 | lang |
| openFriends | 👥 Друзья | 1 | 1.2 | shop wardrobe |
| resumeGame | Продолжить | 6 | 1.1 | pause |
| upg:fastFeet | Взять за 🪙 150 | 2 | 1.0 | shop upgrades |
| upg:longItems | Взять за 🪙 150 | 2 | 1.0 | shop upgrades |
| upg:quickHelp | Взять за 🪙 150 | 2 | 1.0 | shop upgrades |
| nextLevel | Уровень 4 ▶ | 4 | 0.9 | win |
| story:rules | ❓ Как играть | 96 | 0.9 | story began (fresh); story park (fresh); story field (fresh); story city (fresh); story school (fresh) |
| scene:skip | Пропустить | 6 | 0.9 | scene intro; scene boss_park; scene boss_field |
| tab:items | 📦 Вещи | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| tab:upgrades | ⭐ Улучшения | 10 | 0.9 | shop progress; shop items; shop upgrades; shop wardrobe; shop wardrobe friends |
| online:leave | ◀ Выйти | 9 | 0.9 | online step 1 (alone); online step 1 (friends); online step 2 (guest) |
| online:changeLevel | ✏ Другой уровень | 9 | 0.9 | online step 2 (owner); online step 2 (owner, locked); online step 2 (the longest names) |
| tab:progress | Прогресс | 4 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe |
| tab:items | Вещи | 4 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe |
| tab:wardrobe | Гардероб | 4 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe |
| tab:upgrades | Улучшения | 4 | 0.8 | shop progress; shop items; shop upgrades; shop wardrobe |
| online:invite | Позвать друзей → | 2 | 0.6 | online step 1 (alone) |
| online:lock | 🔒 Закрыть комнату | 2 | 0.5 | online step 2 (owner); online step 2 (the longest names) |

## Two-line labels

- ru | online:lock | "🔒 Закрыть комнату"
- ru | online:changeLevel | "✏ Другой уровень"
- ru | online:lock | "🔓 Открыть комнату"

(only the Russian online lobby's `two` items; they wrap at 640×360, 1280×720 and 1920×1080.)

## One size per role: the sizes in use today (every screen of the size, all languages; counts in brackets)

| size | role | distinct sizes: count |
|---|---|---|
| 640×360 (phone) | homeSub | 20.0 (24), 16.0 (8) |
| 640×360 (phone) | normal | 16.0 (81), 22.0 (68), 15.0 (30), 17.0 (22), 20.0 (18), 30.0 (12), 24.0 (4), 28.7 (4), 16.6 (4), 18.0 (3), 16.1 (3), 18.7 (2) |
| 667×375 (phone) | homeSub | 20.0 (24), 16.0 (8) |
| 667×375 (phone) | normal | 16.0 (78), 22.0 (68), 17.0 (25), 15.0 (18), 20.0 (18), 30.0 (16), 16.1 (12), 24.0 (4), 16.4 (4), 17.1 (3), 18.0 (3), 18.7 (2) |
| 667×375 (phone, pixel ratio 2) | homeSub | 20.0 (24), 16.0 (8) |
| 667×375 (phone, pixel ratio 2) | normal | 16.0 (78), 22.0 (68), 17.0 (25), 15.0 (18), 20.0 (18), 30.0 (16), 16.1 (12), 24.0 (4), 16.4 (4), 17.1 (3), 18.0 (3), 18.7 (2) |
| 844×390 (phone, pixel ratio 3) | homeSub | 20.0 (24), 16.0 (8) |
| 844×390 (phone, pixel ratio 3) | normal | 17.0 (85), 22.0 (68), 16.0 (66), 20.0 (18), 18.0 (16), 30.0 (16), 15.0 (12), 24.0 (4), 15.6 (4), 15.1 (4), 16.3 (3), 16.8 (1), 16.6 (1), 19.1 (1), 16.1 (1), 18.6 (1) |
| 1280×720 (desktop) | homeSub | 26.0 (24), 18.0 (8) |
| 1280×720 (desktop) | normal | 20.0 (96), 24.0 (96), 19.0 (71), 22.0 (32), 16.5 (27), 14.5 (20), 30.0 (16), 16.0 (15), 14.0 (10), 15.0 (10), 19.5 (5), 18.5 (4), 17.0 (3), 18.0 (3) |
| 1920×1080 (desktop) | homeSub | 26.0 (24), 18.0 (8) |
| 1920×1080 (desktop) | normal | 20.0 (96), 24.0 (96), 19.0 (71), 22.0 (32), 16.5 (27), 14.5 (20), 30.0 (16), 16.0 (15), 14.0 (10), 15.0 (10), 19.5 (5), 18.5 (4), 17.0 (3), 18.0 (3) |
| 640×360 (online phone) | main | 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.4 (1), 22.7 (1), 20.6 (1) |
| 640×360 (online phone) | normal | 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4) |
| 667×375 (online phone) | main | 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.3 (1), 22.7 (1), 20.4 (1) |
| 667×375 (online phone) | normal | 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4) |
| 844×390 (online phone, pixel ratio 3) | main | 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.2 (1), 22.6 (1), 20.3 (1) |
| 844×390 (online phone, pixel ratio 3) | normal | 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4) |
| 1280×720 (online desktop) | main | 25.0 (20), 24.0 (14), 30.0 (4), 23.0 (1), 22.0 (1) |
| 1280×720 (online desktop) | normal | 22.0 (64), 24.0 (12), 26.0 (4) |
| 1920×1080 (online desktop) | main | 25.0 (20), 24.0 (14), 30.0 (4), 23.0 (1), 22.0 (1) |
| 1920×1080 (online desktop) | normal | 22.0 (64), 24.0 (12), 26.0 (4) |

The offline run of a size and the online run of the same size are separate rows (the online screens alone: main 7 sizes, normal 4 sizes on the phone). The phone's CSS-px size of a role also depends on the viewport (the UI scale): 16.0 at 640/667 wide, 17.0 at 844.

## The whole table (size | screen | language | button | what)

```
640×360 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | win | en | shopAfterWin | label "🎒 Character" 214 in the paper 237 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (world done) | en | shopAfterWin | label "🎒 Character" 214 in the paper 237 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 214 in the paper 237 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | lose | en | shopAfterLose | label "🎒 Character" 214 in the paper 237 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (closeShop)
640×360 | shop items | en | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (closeShop); 17.0 (buy:mittens, buy:mega, buy:kisses)
640×360 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
640×360 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | en | lang:pt | label "Português" 224 in the paper 247 wide: 12.5 px on the left, 11.2 on the right, needs 12.6
640×360 | lang | en | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 28.7 (lang:pt)
640×360 | story began (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (fresh) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story began (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (open) | en | story:rules | label "❓ How to play" 180 in the paper 204 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | win | es | shopAfterWin | label "🎒 Personaje" 216 in the paper 239 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 216 in the paper 239 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 216 in the paper 239 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | lose | es | shopAfterLose | label "🎒 Personaje" 216 in the paper 239 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | shop progress | es | tab:progress | label "Progreso" 116 in the paper 140 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | shop progress | es | tab:items | label "Cosas" 75 in the paper 98 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop progress | es | tab:wardrobe | label "Ropa" 65 in the paper 88 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop progress | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 16.6 (tab:upgrades); 18.0 (closeShop)
640×360 | shop items | es | tab:progress | label "Progreso" 116 in the paper 139 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop items | es | tab:items | label "Cosas" 75 in the paper 99 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | shop items | es | tab:wardrobe | label "Ropa" 65 in the paper 88 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop items | es | - | the normal buttons of this screen have 4 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 16.6 (tab:upgrades); 18.0 (closeShop); 15.0 ()
640×360 | shop upgrades | es | tab:progress | label "Progreso" 116 in the paper 139 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop upgrades | es | tab:items | label "Cosas" 75 in the paper 98 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop upgrades | es | tab:wardrobe | label "Ropa" 65 in the paper 88 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | shop upgrades | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 16.6 (tab:upgrades); 18.0 (closeShop)
640×360 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | es | lang:pt | label "Português" 224 in the paper 247 wide: 12.5 px on the left, 11.2 on the right, needs 12.6
640×360 | lang | es | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 28.7 (lang:pt)
640×360 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story began (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 214 in the paper 238 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 16.6 (scene:next); 20.0 (scene:skip)
640×360 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | win | pt | shopAfterWin | label "🎒 Personagem" 258 in the paper 281 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 258 in the paper 281 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 258 in the paper 281 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | lose | pt | shopAfterLose | label "🎒 Personagem" 258 in the paper 281 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | pt | upg:fastFeet | label "Pegar 🪙 150" 170 in the paper 194 wide: 11.9 px on the left, 11.9 on the right, needs 12.6
640×360 | shop upgrades | pt | upg:longItems | label "Pegar 🪙 150" 170 in the paper 194 wide: 11.9 px on the left, 11.9 on the right, needs 12.6
640×360 | shop upgrades | pt | upg:quickHelp | label "Pegar 🪙 150" 170 in the paper 194 wide: 11.9 px on the left, 11.9 on the right, needs 12.6
640×360 | shop upgrades | pt | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
640×360 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | pt | lang:pt | label "Português" 224 in the paper 247 wide: 12.5 px on the left, 11.2 on the right, needs 12.6
640×360 | lang | pt | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 28.7 (lang:pt)
640×360 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story began (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (open) | pt | story:rules | label "❓ Como jogar" 175 in the paper 199 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 20.0 (scene:skip)
640×360 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | pause | ru | resumeGame | label "Продолжить" 218 in the paper 241 wide: 12.0 px on the left, 11.5 on the right, needs 12.6
640×360 | pause | ru | toHome | label "🏠 Главная" 189 in the paper 211 wide: 10.8 px on the left, 10.8 on the right, needs 12.6
640×360 | win | ru | nextLevel | label "Уровень 4 ▶" 206 in the paper 230 wide: 12.2 px on the left, 11.7 on the right, needs 12.6
640×360 | win | ru | toMap | label "🗺 Карта" 151 in the paper 173 wide: 11.0 px on the left, 11.0 on the right, needs 12.6
640×360 | win | ru | shopAfterWin | label "🎒 Персонаж" 224 in the paper 247 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 224 in the paper 247 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 224 in the paper 247 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | lose | ru | shopAfterLose | label "🎒 Персонаж" 224 in the paper 247 wide: 12.1 px on the left, 11.1 on the right, needs 12.6
640×360 | lose | ru | toMap | label "🗺 Карта" 151 in the paper 173 wide: 11.0 px on the left, 11.0 on the right, needs 12.6
640×360 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | ru | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
640×360 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | ru | lang:pt | label "Português" 224 in the paper 247 wide: 12.5 px on the left, 11.2 on the right, needs 12.6
640×360 | lang | ru | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 28.7 (lang:pt)
640×360 | story began (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story began (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story park (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story field (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story city (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story school (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story beach (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story winter (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | story ended (open) | ru | story:rules | label "❓ Как играть" 173 in the paper 197 wide: 12.2 px on the left, 11.8 on the right, needs 12.6
640×360 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 16.1 (scene:skip)
640×360 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.1 (scene:skip)
640×360 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.1 (scene:skip)
640×360 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
640×360 | all screens | all | normal | the normal labels have 12 sizes: 16.0 (81), 22.0 (68), 15.0 (30), 17.0 (22), 20.0 (18), 30.0 (12), 24.0 (4), 28.7 (4), 16.6 (4), 18.0 (3), 16.1 (3), 18.7 (2)
667×375 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | en | shopAfterLose | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop)
667×375 | shop items | en | - | the normal buttons of this screen have 4 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop); 17.0 (buy:mittens, buy:mega, buy:kisses); 15.0 ()
667×375 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | en | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | es | shopAfterLose | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:items | label "Cosas" 72 in the paper 94 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:upgrades | label "Mejoras" 98 in the paper 120 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
667×375 | shop items | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:items | label "Cosas" 72 in the paper 95 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:upgrades | label "Mejoras" 98 in the paper 120 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
667×375 | shop upgrades | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:items | label "Cosas" 72 in the paper 94 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:upgrades | label "Mejoras" 98 in the paper 121 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
667×375 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | es | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 16.4 (scene:next); 20.0 (scene:skip)
667×375 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | pt | shopAfterLose | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | pt | upg:fastFeet | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | upg:longItems | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | upg:quickHelp | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | pt | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 20.0 (scene:skip)
667×375 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | pause | ru | resumeGame | label "Продолжить" 209 in the paper 232 wide: 11.5 px on the left, 11.1 on the right, needs 12.1
667×375 | pause | ru | toHome | label "🏠 Главная" 182 in the paper 202 wide: 10.4 px on the left, 10.4 on the right, needs 12.1
667×375 | win | ru | nextLevel | label "Уровень 4 ▶" 197 in the paper 220 wide: 11.7 px on the left, 11.2 on the right, needs 12.1
667×375 | win | ru | toMap | label "🗺 Карта" 145 in the paper 166 wide: 10.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | ru | shopAfterLose | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | ru | toMap | label "🗺 Карта" 145 in the paper 166 wide: 10.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | ru | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | ru | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 16.4 (scene:skip)
667×375 | scene boss_park | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.4 (scene:skip)
667×375 | scene boss_field | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.4 (scene:skip)
667×375 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
667×375 | all screens | all | normal | the normal labels have 12 sizes: 16.0 (78), 22.0 (68), 17.0 (25), 15.0 (18), 20.0 (18), 30.0 (16), 16.1 (12), 24.0 (4), 16.4 (4), 17.1 (3), 18.0 (3), 18.7 (2)
667×375 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | en | shopAfterLose | label "🎒 Character" 205 in the paper 228 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop)
667×375 | shop items | en | - | the normal buttons of this screen have 4 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop); 17.0 (buy:mittens, buy:mega, buy:kisses); 15.0 ()
667×375 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 16.1 (tab:progress, tab:items, tab:wardrobe); 17.1 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | en | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | en | story:rules | label "❓ How to play" 173 in the paper 196 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | es | shopAfterLose | label "🎒 Personaje" 207 in the paper 229 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:items | label "Cosas" 72 in the paper 94 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | tab:upgrades | label "Mejoras" 98 in the paper 120 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
667×375 | shop items | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:items | label "Cosas" 72 in the paper 95 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | tab:upgrades | label "Mejoras" 98 in the paper 120 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
667×375 | shop upgrades | es | tab:progress | label "Progreso" 111 in the paper 134 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:items | label "Cosas" 72 in the paper 94 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:wardrobe | label "Ropa" 62 in the paper 85 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | tab:upgrades | label "Mejoras" 98 in the paper 121 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
667×375 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | es | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 205 in the paper 228 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 16.4 (scene:next); 20.0 (scene:skip)
667×375 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | win | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | pt | shopAfterLose | label "🎒 Personagem" 247 in the paper 270 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | pt | upg:fastFeet | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | upg:longItems | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | upg:quickHelp | label "Pegar 🪙 150" 163 in the paper 186 wide: 11.4 px on the left, 11.4 on the right, needs 12.1
667×375 | shop upgrades | pt | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | pt | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | pt | story:rules | label "❓ Como jogar" 168 in the paper 191 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 20.0 (scene:skip)
667×375 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | pause | ru | resumeGame | label "Продолжить" 209 in the paper 232 wide: 11.5 px on the left, 11.1 on the right, needs 12.1
667×375 | pause | ru | toHome | label "🏠 Главная" 182 in the paper 202 wide: 10.4 px on the left, 10.4 on the right, needs 12.1
667×375 | win | ru | nextLevel | label "Уровень 4 ▶" 197 in the paper 220 wide: 11.7 px on the left, 11.2 on the right, needs 12.1
667×375 | win | ru | toMap | label "🗺 Карта" 145 in the paper 166 wide: 10.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | ru | shopAfterLose | label "🎒 Персонаж" 215 in the paper 237 wide: 11.6 px on the left, 10.6 on the right, needs 12.1
667×375 | lose | ru | toMap | label "🗺 Карта" 145 in the paper 166 wide: 10.6 px on the left, 10.6 on the right, needs 12.1
667×375 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | ru | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | ru | lang:pt | label "Português" 224 in the paper 248 wide: 12.4 px on the left, 11.1 on the right, needs 12.1
667×375 | story began (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story began (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story park (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story field (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story city (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story school (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story beach (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story winter (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | story ended (open) | ru | story:rules | label "❓ Как играть" 166 in the paper 189 wide: 11.7 px on the left, 11.3 on the right, needs 12.1
667×375 | scene intro | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 18.7 (scene:next); 16.4 (scene:skip)
667×375 | scene boss_park | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.4 (scene:skip)
667×375 | scene boss_field | ru | scene:skip | label "Пропустить" 141 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.4 (scene:skip)
667×375 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
667×375 | all screens | all | normal | the normal labels have 12 sizes: 16.0 (78), 22.0 (68), 17.0 (25), 15.0 (18), 20.0 (18), 30.0 (16), 16.1 (12), 24.0 (4), 16.4 (4), 17.1 (3), 18.0 (3), 18.7 (2)
844×390 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | win | en | shopAfterWin | label "🎒 Character" 198 in the paper 219 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (world done) | en | shopAfterWin | label "🎒 Character" 198 in the paper 219 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 198 in the paper 219 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | lose | en | shopAfterLose | label "🎒 Character" 198 in the paper 219 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | shop progress | en | tab:progress | label "Progress" 105 in the paper 127 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | en | tab:items | label "Items" 67 in the paper 88 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | en | tab:wardrobe | label "Wardrobe" 116 in the paper 138 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | en | tab:upgrades | label "Upgrades" 114 in the paper 135 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | en | tab:progress | label "Progress" 105 in the paper 127 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | en | tab:items | label "Items" 67 in the paper 89 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | en | tab:wardrobe | label "Wardrobe" 116 in the paper 138 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | en | tab:upgrades | label "Upgrades" 114 in the paper 135 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | en | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | en | tab:progress | label "Progress" 105 in the paper 127 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | en | tab:items | label "Items" 67 in the paper 88 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | en | tab:wardrobe | label "Wardrobe" 116 in the paper 138 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | en | tab:upgrades | label "Upgrades" 114 in the paper 136 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | en | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | en | tab:progress | label "Progress" 105 in the paper 127 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | en | tab:items | label "Items" 67 in the paper 88 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | en | tab:wardrobe | label "Wardrobe" 116 in the paper 139 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | en | tab:upgrades | label "Upgrades" 114 in the paper 135 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | en | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 15.0 (openFriends); 18.0 (closeShop)
844×390 | shop wardrobe friends | en | tab:progress | label "Progress" 105 in the paper 127 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | en | tab:items | label "Items" 67 in the paper 88 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | en | tab:wardrobe | label "Wardrobe" 116 in the paper 139 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | en | tab:upgrades | label "Upgrades" 114 in the paper 135 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | en | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 15.0 (backToWardrobe); 18.0 (closeShop)
844×390 | story began (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (fresh) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story began (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (open) | en | story:rules | label "❓ How to play" 166 in the paper 188 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | win | es | shopAfterWin | label "🎒 Personaje" 199 in the paper 221 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 199 in the paper 221 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 199 in the paper 221 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | lose | es | shopAfterLose | label "🎒 Personaje" 199 in the paper 221 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | shop progress | es | tab:progress | label "Progreso" 107 in the paper 129 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | es | tab:items | label "Cosas" 69 in the paper 91 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | es | tab:wardrobe | label "Ropa" 60 in the paper 81 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | es | tab:upgrades | label "Mejoras" 94 in the paper 116 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | es | tab:progress | label "Progreso" 107 in the paper 128 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | es | tab:items | label "Cosas" 69 in the paper 91 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | es | tab:wardrobe | label "Ropa" 60 in the paper 81 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | es | tab:upgrades | label "Mejoras" 94 in the paper 116 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | es | tab:progress | label "Progreso" 107 in the paper 128 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | es | tab:items | label "Cosas" 69 in the paper 91 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | es | tab:wardrobe | label "Ropa" 60 in the paper 81 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | es | tab:upgrades | label "Mejoras" 94 in the paper 116 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | es | tab:progress | label "Progreso" 107 in the paper 128 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | es | tab:items | label "Cosas" 69 in the paper 91 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | es | tab:wardrobe | label "Ropa" 60 in the paper 82 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | es | tab:upgrades | label "Mejoras" 94 in the paper 116 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 15.0 (openFriends); 18.0 (closeShop)
844×390 | shop wardrobe friends | es | tab:progress | label "Progreso" 107 in the paper 128 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | es | tab:items | label "Cosas" 69 in the paper 91 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | es | tab:wardrobe | label "Ropa" 60 in the paper 82 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | es | tab:upgrades | label "Mejoras" 94 in the paper 116 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 15.0 (backToWardrobe); 18.0 (closeShop)
844×390 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story began (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 197 in the paper 220 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 16.8 (scene:next); 20.0 (scene:skip)
844×390 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | win | pt | shopAfterWin | label "🎒 Personagem" 238 in the paper 259 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 238 in the paper 259 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 238 in the paper 259 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | lose | pt | shopAfterLose | label "🎒 Personagem" 238 in the paper 259 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | shop progress | pt | tab:progress | label "Progresso" 119 in the paper 142 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | pt | tab:items | label "Itens" 60 in the paper 81 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | pt | tab:wardrobe | label "Guarda-roupa" 164 in the paper 185 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | pt | tab:upgrades | label "Melhorias" 116 in the paper 138 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | pt | tab:progress | label "Progresso" 119 in the paper 141 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | pt | tab:items | label "Itens" 60 in the paper 82 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | pt | tab:wardrobe | label "Guarda-roupa" 164 in the paper 185 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | pt | tab:upgrades | label "Melhorias" 116 in the paper 138 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | pt | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | pt | tab:progress | label "Progresso" 119 in the paper 141 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | pt | tab:items | label "Itens" 60 in the paper 81 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | pt | tab:wardrobe | label "Guarda-roupa" 164 in the paper 185 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | pt | tab:upgrades | label "Melhorias" 116 in the paper 139 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | pt | upg:fastFeet | label "Pegar 🪙 150" 157 in the paper 179 wide: 11.0 px on the left, 11.0 on the right, needs 11.6
844×390 | shop upgrades | pt | upg:longItems | label "Pegar 🪙 150" 157 in the paper 179 wide: 11.0 px on the left, 11.0 on the right, needs 11.6
844×390 | shop upgrades | pt | upg:quickHelp | label "Pegar 🪙 150" 157 in the paper 179 wide: 11.0 px on the left, 11.0 on the right, needs 11.6
844×390 | shop upgrades | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | pt | - | the normal buttons of this screen have 3 sizes: 15.6 (tab:progress, tab:items, tab:wardrobe); 15.0 (openFriends); 16.6 (closeShop)
844×390 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story began (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (open) | pt | story:rules | label "❓ Como jogar" 161 in the paper 183 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 19.1 (scene:next); 20.0 (scene:skip)
844×390 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | pause | ru | resumeGame | label "Продолжить" 201 in the paper 223 wide: 11.1 px on the left, 10.6 on the right, needs 11.6
844×390 | pause | ru | toHome | label "🏠 Главная" 175 in the paper 194 wide: 10.0 px on the left, 10.0 on the right, needs 11.6
844×390 | win | ru | nextLevel | label "Уровень 4 ▶" 190 in the paper 212 wide: 11.2 px on the left, 10.8 on the right, needs 11.6
844×390 | win | ru | toMap | label "🗺 Карта" 139 in the paper 159 wide: 10.2 px on the left, 10.2 on the right, needs 11.6
844×390 | win | ru | shopAfterWin | label "🎒 Персонаж" 207 in the paper 228 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 207 in the paper 228 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 207 in the paper 228 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | lose | ru | shopAfterLose | label "🎒 Персонаж" 207 in the paper 228 wide: 11.1 px on the left, 10.2 on the right, needs 11.6
844×390 | lose | ru | toMap | label "🗺 Карта" 139 in the paper 159 wide: 10.2 px on the left, 10.2 on the right, needs 11.6
844×390 | shop progress | ru | tab:progress | label "Прогресс" 112 in the paper 135 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | ru | tab:items | label "Вещи" 68 in the paper 90 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | ru | tab:wardrobe | label "Гардероб" 118 in the paper 140 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | ru | tab:upgrades | label "Улучшения" 139 in the paper 161 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | ru | tab:progress | label "Прогресс" 112 in the paper 134 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | ru | tab:items | label "Вещи" 68 in the paper 91 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | ru | tab:wardrobe | label "Гардероб" 118 in the paper 140 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | ru | tab:upgrades | label "Улучшения" 139 in the paper 161 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop items | ru | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | ru | tab:progress | label "Прогресс" 112 in the paper 134 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | ru | tab:items | label "Вещи" 68 in the paper 90 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | ru | tab:wardrobe | label "Гардероб" 118 in the paper 140 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | ru | tab:upgrades | label "Улучшения" 139 in the paper 162 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | shop upgrades | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | ru | tab:progress | label "Прогресс" 100 in the paper 122 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | ru | tab:items | label "Вещи" 61 in the paper 82 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | ru | tab:wardrobe | label "Гардероб" 105 in the paper 128 wide: 11.6 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | ru | tab:upgrades | label "Улучшения" 124 in the paper 146 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | shop wardrobe | ru | openFriends | label "👥 Друзья" 108 in the paper 131 wide: 10.4 px on the left, 12.4 on the right, needs 11.6
844×390 | shop wardrobe | ru | - | the normal buttons of this screen have 3 sizes: 15.1 (tab:progress, tab:items, tab:wardrobe); 15.0 (openFriends); 16.1 (closeShop)
844×390 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | story began (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story began (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story park (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story field (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story city (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story school (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story beach (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story winter (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | story ended (open) | ru | story:rules | label "❓ Как играть" 160 in the paper 182 wide: 11.2 px on the left, 10.9 on the right, needs 11.6
844×390 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 18.6 (scene:next); 16.3 (scene:skip)
844×390 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.3 (scene:skip)
844×390 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 16.3 (scene:skip)
844×390 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
844×390 | all screens | all | normal | the normal labels have 16 sizes: 17.0 (85), 22.0 (68), 16.0 (66), 20.0 (18), 18.0 (16), 30.0 (16), 15.0 (12), 24.0 (4), 15.6 (4), 15.1 (4), 16.3 (3), 16.8 (1), 16.6 (1), 19.1 (1), 16.1 (1), 18.6 (1)
1280×720 | home | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | win | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (world done) | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | lose | en | shopAfterLose | label "🎒 Character" 183 in the paper 203 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop progress | en | tab:progress | label "🏆 Progress" 136 in the paper 157 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop items | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | en | - | the normal buttons of this screen have 4 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 18.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 165 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 19.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 167 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 167 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | win | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | lose | es | shopAfterLose | label "🎒 Personaje" 185 in the paper 204 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop progress | es | tab:progress | label "🏆 Progreso" 159 in the paper 179 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1280×720 | shop items | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | es | tab:items | label "📦 Cosas" 117 in the paper 138 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | es | - | the normal buttons of this screen have 4 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | es | - | the normal buttons of this screen have 4 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 16.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 128 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1280×720 | shop wardrobe friends | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 128 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1280×720 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | win | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | lose | pt | shopAfterLose | label "🎒 Personagem" 221 in the paper 240 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop progress | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop)
1280×720 | shop items | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | pt | - | the normal buttons of this screen have 5 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 19.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 16.5 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 192 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 192 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | pause | ru | resumeGame | label "Продолжить" 204 in the paper 223 wide: 10.1 px on the left, 9.7 on the right, needs 10.8
1280×720 | pause | ru | toHome | label "🏠 Главная" 177 in the paper 195 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | lose | ru | shopAfterLose | label "🎒 Персонаж" 192 in the paper 211 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop progress | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop progress | ru | - | the normal buttons of this screen have 3 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop)
1280×720 | shop items | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop items | ru | - | the normal buttons of this screen have 5 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 16.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop upgrades | ru | upg:fastFeet | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop upgrades | ru | upg:longItems | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop upgrades | ru | upg:quickHelp | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop upgrades | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 18.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1280×720 | shop wardrobe friends | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story began (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story park (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story field (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story city (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story school (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story beach (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story winter (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1280×720 | story ended (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | all screens | all | homeSub | the homeSub labels have 2 sizes: 26.0 (24), 18.0 (8)
1280×720 | all screens | all | normal | the normal labels have 14 sizes: 20.0 (96), 24.0 (96), 19.0 (71), 22.0 (32), 16.5 (27), 14.5 (20), 30.0 (16), 16.0 (15), 14.0 (10), 15.0 (10), 19.5 (5), 18.5 (4), 17.0 (3), 18.0 (3)
1920×1080 | home | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | win | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (world done) | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (boss, school) | en | shopAfterWin | label "🎒 Character" 200 in the paper 219 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | lose | en | shopAfterLose | label "🎒 Character" 183 in the paper 203 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop progress | en | tab:progress | label "🏆 Progress" 136 in the paper 157 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop items | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | en | - | the normal buttons of this screen have 4 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 18.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 166 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 165 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 19.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 167 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | en | tab:progress | label "🏆 Progress" 136 in the paper 156 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | en | tab:items | label "📦 Items" 102 in the paper 122 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | en | tab:wardrobe | label "👕 Wardrobe" 147 in the paper 167 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | en | tab:upgrades | label "⭐ Upgrades" 144 in the paper 164 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | en | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | en | story:rules | label "❓ How to play" 183 in the paper 203 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | win | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (world done) | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (boss, school) | es | shopAfterWin | label "🎒 Personaje" 202 in the paper 221 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | lose | es | shopAfterLose | label "🎒 Personaje" 185 in the paper 204 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop progress | es | tab:progress | label "🏆 Progreso" 159 in the paper 179 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1920×1080 | shop items | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | es | tab:items | label "📦 Cosas" 117 in the paper 138 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | es | - | the normal buttons of this screen have 4 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 127 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | es | - | the normal buttons of this screen have 4 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 16.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 128 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1920×1080 | shop wardrobe friends | es | tab:progress | label "🏆 Progreso" 159 in the paper 178 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | es | tab:items | label "📦 Cosas" 117 in the paper 137 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | es | tab:wardrobe | label "👕 Ropa" 107 in the paper 128 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 20.0 (tab:progress, tab:items, tab:wardrobe); 19.5 (tab:upgrades); 22.0 (closeShop)
1920×1080 | story began (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | es | story:rules | label "❓ Cómo se juega" 218 in the paper 238 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | win | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (world done) | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (boss, school) | pt | shopAfterWin | label "🎒 Personagem" 241 in the paper 260 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | lose | pt | shopAfterLose | label "🎒 Personagem" 221 in the paper 240 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop)
1920×1080 | shop items | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | pt | - | the normal buttons of this screen have 5 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 19.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 191 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 16.5 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 192 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | pt | tab:wardrobe | label "👕 Guarda-roupa" 172 in the paper 192 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 154 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items); 14.5 (tab:wardrobe, tab:upgrades); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | pt | story:rules | label "❓ Como jogar" 178 in the paper 198 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | pause | ru | resumeGame | label "Продолжить" 204 in the paper 223 wide: 10.1 px on the left, 9.7 on the right, needs 10.8
1920×1080 | pause | ru | toHome | label "🏠 Главная" 177 in the paper 195 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (world done) | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | win (boss, school) | ru | shopAfterWin | label "🎒 Персонаж" 210 in the paper 229 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | lose | ru | shopAfterLose | label "🎒 Персонаж" 192 in the paper 211 wide: 10.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop progress | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop progress | ru | - | the normal buttons of this screen have 3 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop)
1920×1080 | shop items | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop items | ru | - | the normal buttons of this screen have 5 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 16.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 10.6 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop upgrades | ru | upg:fastFeet | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop upgrades | ru | upg:longItems | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop upgrades | ru | upg:quickHelp | label "Взять за 🪙 150" 185 in the paper 205 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop upgrades | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 18.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | ru | tab:items | label "📦 Вещи" 98 in the paper 118 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | ru | tab:upgrades | label "⭐ Улучшения" 156 in the paper 176 wide: 9.9 px on the left, 9.9 on the right, needs 10.8
1920×1080 | shop wardrobe friends | ru | - | the normal buttons of this screen have 4 sizes: 14.5 (tab:progress, tab:wardrobe); 15.0 (tab:items, tab:upgrades); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story began (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story park (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story field (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story city (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story school (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story beach (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story winter (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | ru | story:rules | label "❓ Как играть" 176 in the paper 196 wide: 10.2 px on the left, 9.9 on the right, needs 10.8
1920×1080 | story ended (open) | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | all screens | all | homeSub | the homeSub labels have 2 sizes: 26.0 (24), 18.0 (8)
1920×1080 | all screens | all | normal | the normal labels have 14 sizes: 20.0 (96), 24.0 (96), 19.0 (71), 22.0 (32), 16.5 (27), 14.5 (20), 30.0 (16), 16.0 (15), 14.0 (10), 15.0 (10), 19.5 (5), 18.5 (4), 17.0 (3), 18.0 (3)
640×360 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 1 (alone) | en | online:leave | label "◀ Leave" 88 in the paper 112 wide: 12.0 px on the left, 12.0 on the right, needs 12.6
667×375 | online step 1 (alone) | en | online:leave | label "◀ Leave" 84 in the paper 108 wide: 11.5 px on the left, 11.5 on the right, needs 12.1
640×360 | online step 1 (friends) | en | online:leave | label "◀ Leave" 88 in the paper 112 wide: 12.0 px on the left, 12.0 on the right, needs 12.6
667×375 | online step 1 (friends) | en | online:leave | label "◀ Leave" 84 in the paper 108 wide: 11.5 px on the left, 11.5 on the right, needs 12.1
640×360 | online step 2 (owner) | en | online:changeLevel | label "✏ Change level" 148 in the paper 171 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | en | online:changeLevel | label "✏ Change level" 142 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | en | online:changeLevel | label "✏ Change level" 148 in the paper 171 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | en | online:changeLevel | label "✏ Change level" 142 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | en | online:changeLevel | label "✏ Change level" 148 in the paper 171 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | en | online:changeLevel | label "✏ Change level" 142 in the paper 164 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | en | online:leave | label "◀ Leave" 78 in the paper 101 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | en | online:leave | label "◀ Leave" 75 in the paper 97 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 2 (owner) | es | online:share | label "🔗 Compartir" 146 in the paper 171 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner) | es | online:lock | label "🔒 Cerrar sala" 139 in the paper 163 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | es | online:changeLevel | label "✏ Cambiar nivel" 156 in the paper 180 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | es | online:share | label "🔗 Compartir" 141 in the paper 164 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner) | es | online:lock | label "🔒 Cerrar sala" 133 in the paper 156 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | es | online:changeLevel | label "✏ Cambiar nivel" 150 in the paper 172 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | es | online:share | label "🔗 Compartir" 146 in the paper 171 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | es | online:changeLevel | label "✏ Cambiar nivel" 156 in the paper 180 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | es | online:share | label "🔗 Compartir" 141 in the paper 164 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | es | online:changeLevel | label "✏ Cambiar nivel" 150 in the paper 172 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | es | online:share | label "🔗 Compartir" 146 in the paper 171 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (the longest names) | es | online:lock | label "🔒 Cerrar sala" 139 in the paper 163 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | es | online:changeLevel | label "✏ Cambiar nivel" 156 in the paper 180 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | es | online:share | label "🔗 Compartir" 141 in the paper 164 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (the longest names) | es | online:lock | label "🔒 Cerrar sala" 133 in the paper 156 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | es | online:changeLevel | label "✏ Cambiar nivel" 150 in the paper 172 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | es | online:share | label "🔗 Compartir" 146 in the paper 171 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | es | online:share | label "🔗 Compartir" 141 in the paper 164 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 2 (owner) | pt | online:share | label "🔗 Compartilhar" 181 in the paper 205 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner) | pt | online:lock | label "🔒 Trancar sala" 150 in the paper 174 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | pt | online:changeLevel | label "✏ Trocar de fase" 161 in the paper 184 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | pt | online:share | label "🔗 Compartilhar" 173 in the paper 197 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner) | pt | online:lock | label "🔒 Trancar sala" 144 in the paper 167 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | pt | online:changeLevel | label "✏ Trocar de fase" 154 in the paper 176 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | pt | online:share | label "🔗 Compartilhar" 181 in the paper 205 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | pt | online:changeLevel | label "✏ Trocar de fase" 161 in the paper 184 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | pt | online:share | label "🔗 Compartilhar" 173 in the paper 197 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | pt | online:changeLevel | label "✏ Trocar de fase" 154 in the paper 176 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | pt | online:share | label "🔗 Compartilhar" 181 in the paper 205 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (the longest names) | pt | online:lock | label "🔒 Trancar sala" 150 in the paper 174 wide: 12.5 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | pt | online:changeLevel | label "✏ Trocar de fase" 161 in the paper 184 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | pt | online:share | label "🔗 Compartilhar" 173 in the paper 197 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (the longest names) | pt | online:lock | label "🔒 Trancar sala" 144 in the paper 167 wide: 12.0 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | pt | online:changeLevel | label "✏ Trocar de fase" 154 in the paper 176 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | pt | online:share | label "🔗 Compartilhar" 181 in the paper 205 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | pt | online:share | label "🔗 Compartilhar" 173 in the paper 197 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 1 (alone) | ru | online:leave | label "◀ Выйти" 94 in the paper 118 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
667×375 | online step 1 (alone) | ru | online:leave | label "◀ Выйти" 91 in the paper 113 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
640×360 | online step 1 (friends) | ru | online:leave | label "◀ Выйти" 94 in the paper 118 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
667×375 | online step 1 (friends) | ru | online:leave | label "◀ Выйти" 91 in the paper 113 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
640×360 | online step 2 (owner) | ru | online:share | label "🔗 Поделиться" 171 in the paper 195 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
640×360 | online step 2 (owner) | ru | online:lock | label "🔒 Закрыть комнату" 116 in the paper 141 wide: 12.9 px on the left, 12.1 on the right, needs 12.6
640×360 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (owner) | ru | online:changeLevel | label "✏ Другой уровень" 94 in the paper 117 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | ru | online:share | label "🔗 Поделиться" 164 in the paper 187 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner) | ru | online:changeLevel | label "✏ Другой уровень" 174 in the paper 197 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | ru | online:share | label "🔗 Поделиться" 171 in the paper 195 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
640×360 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (owner, locked) | ru | online:changeLevel | label "✏ Другой уровень" 94 in the paper 117 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | ru | online:share | label "🔗 Поделиться" 164 in the paper 187 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | ru | online:changeLevel | label "✏ Другой уровень" 174 in the paper 197 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | ru | online:share | label "🔗 Поделиться" 171 in the paper 195 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
640×360 | online step 2 (the longest names) | ru | online:lock | label "🔒 Закрыть комнату" 116 in the paper 141 wide: 12.9 px on the left, 12.1 on the right, needs 12.6
640×360 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (the longest names) | ru | online:changeLevel | label "✏ Другой уровень" 94 in the paper 117 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | ru | online:share | label "🔗 Поделиться" 164 in the paper 187 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (the longest names) | ru | online:changeLevel | label "✏ Другой уровень" 174 in the paper 197 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | ru | online:share | label "🔗 Поделиться" 171 in the paper 195 wide: 11.2 px on the left, 13.4 on the right, needs 12.6
640×360 | online step 2 (guest) | ru | online:leave | label "◀ Выйти" 83 in the paper 107 wide: 11.7 px on the left, 11.7 on the right, needs 12.6
640×360 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | ru | online:share | label "🔗 Поделиться" 164 in the paper 187 wide: 10.7 px on the left, 12.8 on the right, needs 12.1
667×375 | online step 2 (guest) | ru | online:leave | label "◀ Выйти" 80 in the paper 102 wide: 11.2 px on the left, 11.2 on the right, needs 12.1
667×375 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | all screens | all | main | the main labels have 7 sizes: 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.4 (1), 22.7 (1), 20.6 (1)
640×360 | all screens | all | normal | the normal labels have 4 sizes: 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4)
667×375 | all screens | all | main | the main labels have 7 sizes: 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.3 (1), 22.7 (1), 20.4 (1)
667×375 | all screens | all | normal | the normal labels have 4 sizes: 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4)
844×390 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 1 (alone) | en | online:leave | label "◀ Leave" 81 in the paper 103 wide: 11.1 px on the left, 11.1 on the right, needs 11.6
844×390 | online step 1 (friends) | en | online:leave | label "◀ Leave" 81 in the paper 103 wide: 11.1 px on the left, 11.1 on the right, needs 11.6
844×390 | online step 2 (owner) | en | online:changeLevel | label "✏ Change level" 137 in the paper 158 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | en | online:changeLevel | label "✏ Change level" 137 in the paper 158 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | en | online:changeLevel | label "✏ Change level" 137 in the paper 158 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | en | online:leave | label "◀ Leave" 72 in the paper 93 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 2 (owner) | es | online:share | label "🔗 Compartir" 135 in the paper 158 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner) | es | online:lock | label "🔒 Cerrar sala" 128 in the paper 150 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | es | online:changeLevel | label "✏ Cambiar nivel" 144 in the paper 166 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | es | online:share | label "🔗 Compartir" 135 in the paper 158 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | es | online:changeLevel | label "✏ Cambiar nivel" 144 in the paper 166 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | es | online:share | label "🔗 Compartir" 135 in the paper 158 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (the longest names) | es | online:lock | label "🔒 Cerrar sala" 128 in the paper 150 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | es | online:changeLevel | label "✏ Cambiar nivel" 144 in the paper 166 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | es | online:share | label "🔗 Compartir" 135 in the paper 158 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 2 (owner) | pt | online:share | label "🔗 Compartilhar" 167 in the paper 189 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner) | pt | online:lock | label "🔒 Trancar sala" 138 in the paper 161 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | pt | online:changeLevel | label "✏ Trocar de fase" 148 in the paper 170 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | pt | online:share | label "🔗 Compartilhar" 167 in the paper 189 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | pt | online:changeLevel | label "✏ Trocar de fase" 148 in the paper 170 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | pt | online:share | label "🔗 Compartilhar" 167 in the paper 189 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (the longest names) | pt | online:lock | label "🔒 Trancar sala" 138 in the paper 161 wide: 11.5 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | pt | online:changeLevel | label "✏ Trocar de fase" 148 in the paper 170 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | pt | online:share | label "🔗 Compartilhar" 167 in the paper 189 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 1 (alone) | ru | online:leave | label "◀ Выйти" 87 in the paper 109 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 1 (friends) | ru | online:leave | label "◀ Выйти" 87 in the paper 109 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | ru | online:share | label "🔗 Поделиться" 158 in the paper 180 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner) | ru | online:changeLevel | label "✏ Другой уровень" 168 in the paper 189 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | ru | online:share | label "🔗 Поделиться" 158 in the paper 180 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | ru | online:changeLevel | label "✏ Другой уровень" 168 in the paper 189 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | ru | online:share | label "🔗 Поделиться" 158 in the paper 180 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (the longest names) | ru | online:changeLevel | label "✏ Другой уровень" 168 in the paper 189 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | ru | online:share | label "🔗 Поделиться" 158 in the paper 180 wide: 10.3 px on the left, 12.3 on the right, needs 11.6
844×390 | online step 2 (guest) | ru | online:leave | label "◀ Выйти" 77 in the paper 98 wide: 10.8 px on the left, 10.8 on the right, needs 11.6
844×390 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | all screens | all | main | the main labels have 7 sizes: 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 21.2 (1), 22.6 (1), 20.3 (1)
844×390 | all screens | all | normal | the normal labels have 4 sizes: 15.0 (40), 17.0 (24), 24.0 (12), 19.0 (4)
1280×720 | online entry | en | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | en | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online step 2 (owner) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | en | online:lock | label "🔓 Unlock room" 193 in the paper 214 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | en | online:lock | label "🔓 Unlock room" 193 in the paper 214 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | en | online:changeLevel | label "✏ Change level" 186 in the paper 205 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online entry | es | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | es | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online step 2 (owner) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | es | online:changeLevel | label "✏ Cambiar nivel" 197 in the paper 216 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (guest) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (guest) | es | online:share | label "🔗 Compartir" 162 in the paper 183 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online step 1 (alone) | pt | online:invite | label "Convidar amigos →" 265 in the paper 286 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1920×1080 | online step 1 (alone) | pt | online:invite | label "Convidar amigos →" 265 in the paper 286 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1280×720 | online step 2 (owner) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner) | pt | online:lock | label "🔒 Trancar sala" 189 in the paper 209 wide: 10.5 px on the left, 9.8 on the right, needs 10.8
1280×720 | online step 2 (owner) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner) | pt | online:lock | label "🔒 Trancar sala" 189 in the paper 209 wide: 10.5 px on the left, 9.8 on the right, needs 10.8
1920×1080 | online step 2 (owner) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | pt | online:lock | label "🔒 Trancar sala" 189 in the paper 209 wide: 10.5 px on the left, 9.8 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | pt | online:lock | label "🔒 Trancar sala" 189 in the paper 209 wide: 10.5 px on the left, 9.8 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | pt | online:changeLevel | label "✏ Trocar de fase" 202 in the paper 221 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | online step 2 (guest) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (guest) | pt | online:share | label "🔗 Compartilhar" 200 in the paper 221 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online step 1 (alone) | ru | online:invite | label "Позвать друзей →" 257 in the paper 278 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1920×1080 | online step 1 (alone) | ru | online:invite | label "Позвать друзей →" 257 in the paper 278 wide: 10.6 px on the left, 10.2 on the right, needs 10.8
1280×720 | online step 2 (owner) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1280×720 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (owner) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1920×1080 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | online step 2 (owner, locked) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
1280×720 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (owner, locked) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
1920×1080 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | online step 2 (the longest names) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1280×720 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (the longest names) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1920×1080 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | online step 2 (guest) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1920×1080 | online step 2 (guest) | ru | online:share | label "🔗 Поделиться" 189 in the paper 210 wide: 9.2 px on the left, 11.4 on the right, needs 10.8
1280×720 | all screens | all | main | the main labels have 5 sizes: 25.0 (20), 24.0 (14), 30.0 (4), 23.0 (1), 22.0 (1)
1280×720 | all screens | all | normal | the normal labels have 3 sizes: 22.0 (64), 24.0 (12), 26.0 (4)
1920×1080 | all screens | all | main | the main labels have 5 sizes: 25.0 (20), 24.0 (14), 30.0 (4), 23.0 (1), 22.0 (1)
1920×1080 | all screens | all | normal | the normal labels have 3 sizes: 22.0 (64), 24.0 (12), 26.0 (4)
```
