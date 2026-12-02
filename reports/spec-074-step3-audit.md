# SPEC-074 step 3: the layout audit with role sizes — labels that do not fit at their role size (the list for step 4)

Run: `PW_FONT=ci npx playwright test tests/layout-audit.spec.js` (TEXT_TEST_SCALE 1.15 as the audit sets it; online screens at 1.0). Role sizes (CSS px phone / UI px desktop): main 22/24, normal 16/20, small 15/16, homePlay 26/34, homeSub 20/26.

## Failures by kind

| variant | screen stepped down | size != role (a stepped screen) | too wide at role size | padding |
|---|---:|---:|---:|---:|
| phone | 26 | 36 | 28 | 0 |
| phone, pixel ratio 2 | 5 | 10 | 6 | 0 |
| phone, pixel ratio 3 | 5 | 10 | 6 | 0 |
| desktop | 100 | 378 | 280 | 72 |
| online phone | 6 | 12 | 6 | 0 |
| online phone, pixel ratio 3 | 3 | 6 | 3 | 0 |
| online desktop | 6 | 12 | 6 | 0 |

`too wide at role size` is the list for step 4: key | language | where (size: how many px the label is wider than its button at its role size; px of the screen's own unit: CSS px on a phone, UI px on the desktop).

### en: 12 labels

| key (button id) | text | role | worst | by size |
|---|---|---|---:|---|
| tab:wardrobe | 👕 Wardrobe | normal 20 | 39.0 | 1280×720: 39.0; 1920×1080: 39.0 |
| tab:upgrades | ⭐ Upgrades | normal 20 | 38.1 | 1280×720: 38.1; 1920×1080: 38.1 |
| tab:progress | 🏆 Progress | normal 20 | 35.3 | 1280×720: 35.3; 1920×1080: 35.3 |
| buy:mittens | Get for 🪙 30 | normal 20 | 24.7 | 1280×720: 24.7; 1920×1080: 24.7 |
| buy:mega | Get for 🪙 60 | normal 20 | 24.7 | 1280×720: 24.7; 1920×1080: 24.7 |
| buy:kisses | Get for 🪙 20 | normal 20 | 24.7 | 1280×720: 24.7; 1920×1080: 24.7 |
| buy:rescues | Get for 🪙 50 | normal 20 | 24.7 | 1280×720: 24.7; 1920×1080: 24.7 |
| tab:items | 📦 Items | normal 20 | 22.7 | 1280×720: 22.7; 1920×1080: 22.7 |
| upg:fastFeet | Get for 🪙 150 | normal 20 | 16.5 | 1280×720: 16.5; 1920×1080: 16.5 |
| upg:longItems | Get for 🪙 150 | normal 20 | 16.5 | 1280×720: 16.5; 1920×1080: 16.5 |
| upg:quickHelp | Get for 🪙 150 | normal 20 | 16.5 | 1280×720: 16.5; 1920×1080: 16.5 |
| back:home | ◀ Home | normal 20 | 0.2 | 1280×720: 0.2; 1920×1080: 0.2 |

### es: 7 labels

| key (button id) | text | role | worst | by size |
|---|---|---|---:|---|
| scene:next | Siguiente ▶ | main 22 | 52.9 | 640×360: 52.9; 667×375: 52.9; 844×390: 52.9 |
| online:update | 🔄 Actualizar ahora | main 22 | 23.8 | 640×360: 20.0; 667×375: 20.1; 844×390: 20.0; 1280×720: 23.8; 1920×1080: 23.8 |
| tab:progress | 🏆 Progreso | normal 20 | 17.7 | 1280×720: 17.7; 1920×1080: 17.7 |
| tab:upgrades | ⭐ Mejoras | normal 20 | 15.6 | 1280×720: 15.6; 1920×1080: 15.6 |
| tab:items | 📦 Cosas | normal 20 | 11.5 | 1280×720: 11.5; 1920×1080: 11.5 |
| tab:wardrobe | 👕 Ropa | normal 20 | 10.0 | 1280×720: 10.0; 1920×1080: 10.0 |
| story:rules | ❓ Cómo se juega | normal 16 | 5.0 | 640×360: 5.0 |

### pt: 14 labels

| key (button id) | text | role | worst | by size |
|---|---|---|---:|---|
| tab:wardrobe | 👕 Guarda-roupa | normal 20 | 65.6 | 1280×720: 65.6; 1920×1080: 65.6 |
| tab:progress | 🏆 Progresso | normal 20 | 49.2 | 1280×720: 49.2; 1920×1080: 49.2 |
| tab:upgrades | ⭐ Melhorias | normal 20 | 48.0 | 1280×720: 48.0; 1920×1080: 48.0 |
| scene:next | Próximo ▶ | main 22 | 34.0 | 640×360: 33.9; 667×375: 34.0; 844×390: 33.9 |
| tab:items | 📦 Itens | normal 20 | 27.1 | 1280×720: 27.1; 1920×1080: 27.1 |
| backToWardrobe | ◀ Guarda-roupa | normal 20 | 13.4 | 1280×720: 13.4; 1920×1080: 13.4 |
| buy:mittens | Pegar 🪙 30 | normal 20 | 9.8 | 1280×720: 9.8; 1920×1080: 9.8 |
| buy:mega | Pegar 🪙 60 | normal 20 | 9.8 | 1280×720: 9.8; 1920×1080: 9.8 |
| buy:kisses | Pegar 🪙 20 | normal 20 | 9.8 | 1280×720: 9.8; 1920×1080: 9.8 |
| buy:rescues | Pegar 🪙 50 | normal 20 | 9.8 | 1280×720: 9.8; 1920×1080: 9.8 |
| online:update | 🔄 Atualizar agora | main 22 | 9.7 | 640×360: 7.1; 667×375: 7.1; 844×390: 7.1; 1280×720: 9.7; 1920×1080: 9.7 |
| upg:fastFeet | Pegar 🪙 150 | normal 20 | 1.7 | 1280×720: 1.7; 1920×1080: 1.7 |
| upg:longItems | Pegar 🪙 150 | normal 20 | 1.7 | 1280×720: 1.7; 1920×1080: 1.7 |
| upg:quickHelp | Pegar 🪙 150 | normal 20 | 1.7 | 1280×720: 1.7; 1920×1080: 1.7 |

### ru: 17 labels

| key (button id) | text | role | worst | by size |
|---|---|---|---:|---|
| tab:upgrades | ⭐ Улучшения | normal 20 | 52.2 | 1280×720: 52.2; 1920×1080: 52.2 |
| tab:wardrobe | 👕 Гардероб | normal 20 | 44.8 | 1280×720: 44.8; 1920×1080: 44.8 |
| tab:progress | 🏆 Прогресс | normal 20 | 42.7 | 1280×720: 42.7; 1920×1080: 42.7 |
| upg:fastFeet | Взять за 🪙 150 | normal 20 | 36.3 | 1280×720: 36.3; 1920×1080: 36.3 |
| upg:longItems | Взять за 🪙 150 | normal 20 | 36.3 | 1280×720: 36.3; 1920×1080: 36.3 |
| upg:quickHelp | Взять за 🪙 150 | normal 20 | 36.3 | 1280×720: 36.3; 1920×1080: 36.3 |
| online:update | 🔄 Обновить сейчас | main 22 | 35.5 | 640×360: 30.8; 667×375: 30.8; 844×390: 30.8; 1280×720: 35.5; 1920×1080: 35.5 |
| scene:next | Дальше ▶ | main 22 | 35.0 | 640×360: 34.9; 667×375: 35.0; 844×390: 35.0 |
| back:home | ◀ Главная | normal 20 | 33.3 | 1280×720: 33.3; 1920×1080: 33.3 |
| tab:items | 📦 Вещи | normal 20 | 27.3 | 1280×720: 27.3; 1920×1080: 27.3 |
| scene:skip | Пропустить | normal 16 | 9.9 | 640×360: 9.9; 667×375: 9.9; 844×390: 9.9 |
| buy:mittens | Взять 🪙 30 | normal 20 | 7.6 | 1280×720: 7.6; 1920×1080: 7.6 |
| buy:mega | Взять 🪙 60 | normal 20 | 7.6 | 1280×720: 7.6; 1920×1080: 7.6 |
| buy:kisses | Взять 🪙 20 | normal 20 | 7.6 | 1280×720: 7.6; 1920×1080: 7.6 |
| buy:rescues | Взять 🪙 50 | normal 20 | 7.6 | 1280×720: 7.6; 1920×1080: 7.6 |
| story:rules | ❓ Как играть | normal 20 | 4.7 | 1280×720: 4.7; 1920×1080: 4.7 |
| back:story | ◀ Главная | normal 20 | 2.9 | 1280×720: 2.9; 1920×1080: 2.9 |

## The whole table (size | screen | language | button | what)

```
# phone
640×360 | story began (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story began (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story began (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story park (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story park (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story park (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story field (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story field (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story field (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story city (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story city (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story city (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story school (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story school (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story school (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story beach (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story beach (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story beach (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story winter (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story winter (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story winter (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story ended (fresh) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story ended (fresh) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story ended (fresh) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story began (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story began (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story began (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story park (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story park (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story park (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story field (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story field (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story field (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story city (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story city (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story city (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story school (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story school (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story school (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story beach (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story beach (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story beach (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story winter (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story winter (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story winter (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | story ended (open) | es | - | the screen had to step every role down: {"screen":"story","steps":1}
640×360 | story ended (open) | es | story:rules | the normal label "❓ Cómo se juega" is 15.6, the role's size is 16
640×360 | story ended (open) | es | story:rules | the label "❓ Cómo se juega" is 5.0 px too wide for its button at its role size (normal 16)
640×360 | scene intro | es | - | the screen had to step every role down: {"screen":"scene","steps":17}
640×360 | scene intro | es | scene:next | the main label "Siguiente ▶" is 15.0, the role's size is 22
640×360 | scene intro | es | scene:next | the label "Siguiente ▶" is 52.9 px too wide for its button at its role size (main 22)
640×360 | scene intro | es | scene:skip | the normal label "Saltar" is 15.0, the role's size is 16
640×360 | scene intro | pt | - | the screen had to step every role down: {"screen":"scene","steps":12}
640×360 | scene intro | pt | scene:next | the main label "Próximo ▶" is 16.9, the role's size is 22
640×360 | scene intro | pt | scene:next | the label "Próximo ▶" is 33.9 px too wide for its button at its role size (main 22)
640×360 | scene intro | pt | scene:skip | the normal label "Pular" is 15.0, the role's size is 16
640×360 | scene intro | ru | - | the screen had to step every role down: {"screen":"scene","steps":26}
640×360 | scene intro | ru | scene:next | the main label "Дальше ▶" is 15.0, the role's size is 22
640×360 | scene intro | ru | scene:next | the label "Дальше ▶" is 34.9 px too wide for its button at its role size (main 22)
640×360 | scene intro | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
640×360 | scene intro | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
640×360 | scene boss_park | ru | - | the screen had to step every role down: {"screen":"scene","steps":26}
640×360 | scene boss_park | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
640×360 | scene boss_park | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
640×360 | scene boss_park | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
640×360 | scene boss_field | ru | - | the screen had to step every role down: {"screen":"scene","steps":26}
640×360 | scene boss_field | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
640×360 | scene boss_field | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
640×360 | scene boss_field | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
667×375 | scene intro | es | - | the screen had to step every role down: {"screen":"scene","steps":16}
667×375 | scene intro | es | scene:next | the main label "Siguiente ▶" is 15.0, the role's size is 22
667×375 | scene intro | es | scene:next | the label "Siguiente ▶" is 52.9 px too wide for its button at its role size (main 22)
667×375 | scene intro | es | scene:skip | the normal label "Saltar" is 15.0, the role's size is 16
667×375 | scene intro | pt | - | the screen had to step every role down: {"screen":"scene","steps":12}
667×375 | scene intro | pt | scene:next | the main label "Próximo ▶" is 16.6, the role's size is 22
667×375 | scene intro | pt | scene:next | the label "Próximo ▶" is 34.0 px too wide for its button at its role size (main 22)
667×375 | scene intro | pt | scene:skip | the normal label "Pular" is 15.0, the role's size is 16
667×375 | scene intro | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene intro | ru | scene:next | the main label "Дальше ▶" is 15.0, the role's size is 22
667×375 | scene intro | ru | scene:next | the label "Дальше ▶" is 35.0 px too wide for its button at its role size (main 22)
667×375 | scene intro | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene intro | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
667×375 | scene boss_park | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene boss_park | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
667×375 | scene boss_park | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene boss_park | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
667×375 | scene boss_field | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene boss_field | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
667×375 | scene boss_field | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene boss_field | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
# phone, pixel ratio 2
667×375 | scene intro | es | - | the screen had to step every role down: {"screen":"scene","steps":16}
667×375 | scene intro | es | scene:next | the main label "Siguiente ▶" is 15.0, the role's size is 22
667×375 | scene intro | es | scene:next | the label "Siguiente ▶" is 52.9 px too wide for its button at its role size (main 22)
667×375 | scene intro | es | scene:skip | the normal label "Saltar" is 15.0, the role's size is 16
667×375 | scene intro | pt | - | the screen had to step every role down: {"screen":"scene","steps":12}
667×375 | scene intro | pt | scene:next | the main label "Próximo ▶" is 16.6, the role's size is 22
667×375 | scene intro | pt | scene:next | the label "Próximo ▶" is 34.0 px too wide for its button at its role size (main 22)
667×375 | scene intro | pt | scene:skip | the normal label "Pular" is 15.0, the role's size is 16
667×375 | scene intro | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene intro | ru | scene:next | the main label "Дальше ▶" is 15.0, the role's size is 22
667×375 | scene intro | ru | scene:next | the label "Дальше ▶" is 35.0 px too wide for its button at its role size (main 22)
667×375 | scene intro | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene intro | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
667×375 | scene boss_park | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene boss_park | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
667×375 | scene boss_park | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene boss_park | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
667×375 | scene boss_field | ru | - | the screen had to step every role down: {"screen":"scene","steps":25}
667×375 | scene boss_field | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
667×375 | scene boss_field | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
667×375 | scene boss_field | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
# phone, pixel ratio 3
844×390 | scene intro | es | - | the screen had to step every role down: {"screen":"scene","steps":15}
844×390 | scene intro | es | scene:next | the main label "Siguiente ▶" is 15.0, the role's size is 22
844×390 | scene intro | es | scene:next | the label "Siguiente ▶" is 52.9 px too wide for its button at its role size (main 22)
844×390 | scene intro | es | scene:skip | the normal label "Saltar" is 15.0, the role's size is 16
844×390 | scene intro | pt | - | the screen had to step every role down: {"screen":"scene","steps":11}
844×390 | scene intro | pt | scene:next | the main label "Próximo ▶" is 16.9, the role's size is 22
844×390 | scene intro | pt | scene:next | the label "Próximo ▶" is 33.9 px too wide for its button at its role size (main 22)
844×390 | scene intro | pt | scene:skip | the normal label "Pular" is 15.0, the role's size is 16
844×390 | scene intro | ru | - | the screen had to step every role down: {"screen":"scene","steps":24}
844×390 | scene intro | ru | scene:next | the main label "Дальше ▶" is 15.0, the role's size is 22
844×390 | scene intro | ru | scene:next | the label "Дальше ▶" is 35.0 px too wide for its button at its role size (main 22)
844×390 | scene intro | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
844×390 | scene intro | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
844×390 | scene boss_park | ru | - | the screen had to step every role down: {"screen":"scene","steps":24}
844×390 | scene boss_park | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
844×390 | scene boss_park | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
844×390 | scene boss_park | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
844×390 | scene boss_field | ru | - | the screen had to step every role down: {"screen":"scene","steps":24}
844×390 | scene boss_field | ru | scene:next | the main label "Готово" is 15.0, the role's size is 22
844×390 | scene boss_field | ru | scene:skip | the normal label "Пропустить" is 15.0, the role's size is 16
844×390 | scene boss_field | ru | scene:skip | the label "Пропустить" is 9.9 px too wide for its button at its role size (normal 16)
# desktop
1280×720 | map park | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1280×720 | map park | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1280×720 | map park | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1280×720 | map park (all open) | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1280×720 | map park (all open) | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1280×720 | map park (all open) | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1280×720 | map school (closed) | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1280×720 | map school (closed) | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1280×720 | map school (closed) | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1280×720 | level card open | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1280×720 | level card open | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1280×720 | level card open | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1280×720 | level card boss | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1280×720 | level card boss | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1280×720 | level card boss | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1280×720 | level card locked | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1280×720 | level card locked | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1280×720 | level card locked | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1280×720 | tip card | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1280×720 | tip card | en | tip:ok | the main label "OK" is 23.5, the role's size is 24
1280×720 | shop progress | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1280×720 | shop progress | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1280×720 | shop progress | en | tab:progress | the label "🏆 Progress" is 35.3 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1280×720 | shop progress | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1280×720 | shop progress | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1280×720 | shop progress | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop items | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1280×720 | shop items | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1280×720 | shop items | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1280×720 | shop items | en | tab:items | the label "📦 Items" is 22.7 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1280×720 | shop items | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1280×720 | shop items | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | buy:mittens | the normal label "Get for 🪙 30" is 14.0, the role's size is 20
1280×720 | shop items | en | buy:mittens | the label "Get for 🪙 30" is 24.7 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | buy:mega | the normal label "Get for 🪙 60" is 14.0, the role's size is 20
1280×720 | shop items | en | buy:mega | the label "Get for 🪙 60" is 24.7 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | buy:kisses | the normal label "Get for 🪙 20" is 14.0, the role's size is 20
1280×720 | shop items | en | buy:kisses | the label "Get for 🪙 20" is 24.7 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en | buy:rescues | the normal label "Get for 🪙 50" is 14.0, the role's size is 20
1280×720 | shop items | en | buy:rescues | the label "Get for 🪙 50" is 24.7 px too wide for its button at its role size (normal 20)
1280×720 | shop items | en |  | the normal label "None" is 14.0, the role's size is 20
1280×720 | shop items | en |  | the normal label "None" is 14.0, the role's size is 20
1280×720 | shop items | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1280×720 | shop upgrades | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | tab:upgrades | the label "⭐ Upgrades" is 38.1 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | upg:fastFeet | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | upg:fastFeet | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | upg:longItems | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | upg:longItems | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | upg:quickHelp | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | en | upg:quickHelp | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1280×720 | shop wardrobe | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | tab:wardrobe | the label "👕 Wardrobe" is 39.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe | en | openFriends | the normal label "👥 Friends" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1280×720 | shop wardrobe friends | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | tab:wardrobe | the label "👕 Wardrobe" is 39.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | en | backToWardrobe | the normal label "◀ Wardrobe" is 14.0, the role's size is 20
1280×720 | shop progress | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1280×720 | shop progress | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1280×720 | shop progress | es | tab:progress | the label "🏆 Progreso" is 17.7 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1280×720 | shop progress | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1280×720 | shop progress | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1280×720 | shop progress | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1280×720 | shop items | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1280×720 | shop items | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1280×720 | shop items | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1280×720 | shop items | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1280×720 | shop items | es | tab:items | the label "📦 Cosas" is 11.5 px too wide for its button at its role size (normal 20)
1280×720 | shop items | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1280×720 | shop items | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1280×720 | shop items | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1280×720 | shop items | es |  | the normal label "Nada" is 17.0, the role's size is 20
1280×720 | shop items | es |  | the normal label "Nada" is 17.0, the role's size is 20
1280×720 | shop items | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1280×720 | shop upgrades | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1280×720 | shop upgrades | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1280×720 | shop upgrades | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1280×720 | shop upgrades | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1280×720 | shop upgrades | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1280×720 | shop upgrades | es | tab:upgrades | the label "⭐ Mejoras" is 15.6 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1280×720 | shop wardrobe | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | tab:wardrobe | the label "👕 Ropa" is 10.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1280×720 | shop wardrobe | es | openFriends | the normal label "👥 Amigos" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1280×720 | shop wardrobe friends | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | tab:wardrobe | the label "👕 Ropa" is 10.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1280×720 | shop wardrobe friends | es | backToWardrobe | the normal label "◀ Ropa" is 17.0, the role's size is 20
1280×720 | shop progress | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop progress | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.6 px on the left, 7.6 on the right, needs 10.8
1280×720 | shop progress | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1280×720 | shop progress | pt | tab:progress | the label "🏆 Progresso" is 49.2 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop progress | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1280×720 | shop progress | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1280×720 | shop progress | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop progress | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1280×720 | shop progress | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1280×720 | shop progress | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop items | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop items | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1280×720 | shop items | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1280×720 | shop items | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 8.9 px on the left, 8.9 on the right, needs 10.8
1280×720 | shop items | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1280×720 | shop items | pt | tab:items | the label "📦 Itens" is 27.1 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1280×720 | shop items | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop items | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1280×720 | shop items | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1280×720 | shop items | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | buy:mittens | the normal label "Pegar 🪙 30" is 14.0, the role's size is 20
1280×720 | shop items | pt | buy:mittens | the label "Pegar 🪙 30" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | buy:mega | the normal label "Pegar 🪙 60" is 14.0, the role's size is 20
1280×720 | shop items | pt | buy:mega | the label "Pegar 🪙 60" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | buy:kisses | the normal label "Pegar 🪙 20" is 14.0, the role's size is 20
1280×720 | shop items | pt | buy:kisses | the label "Pegar 🪙 20" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt | buy:rescues | the normal label "Pegar 🪙 50" is 14.0, the role's size is 20
1280×720 | shop items | pt | buy:rescues | the label "Pegar 🪙 50" is 9.8 px too wide for its button at its role size (normal 20)
1280×720 | shop items | pt |  | the normal label "Nada" is 14.0, the role's size is 20
1280×720 | shop items | pt |  | the normal label "Nada" is 14.0, the role's size is 20
1280×720 | shop items | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop upgrades | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1280×720 | shop upgrades | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop upgrades | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1280×720 | shop upgrades | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1280×720 | shop upgrades | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | tab:upgrades | the label "⭐ Melhorias" is 48.0 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | upg:fastFeet | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | upg:fastFeet | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | upg:longItems | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | upg:longItems | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | upg:quickHelp | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | pt | upg:quickHelp | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop wardrobe | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1280×720 | shop wardrobe | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop wardrobe | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.7 px on the left, 6.7 on the right, needs 10.8
1280×720 | shop wardrobe | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.6 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1280×720 | shop wardrobe | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe | pt | openFriends | the normal label "👥 Amigos" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop wardrobe friends | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.7 px on the left, 6.7 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.6 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1280×720 | shop wardrobe friends | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | backToWardrobe | the normal label "◀ Guarda-roupa" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | pt | backToWardrobe | the label "◀ Guarda-roupa" is 13.4 px too wide for its button at its role size (normal 20)
1280×720 | map park | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1280×720 | map park | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1280×720 | map park | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1280×720 | map park (all open) | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1280×720 | map park (all open) | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1280×720 | map park (all open) | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1280×720 | map school (closed) | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1280×720 | map school (closed) | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1280×720 | map school (closed) | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1280×720 | level card open | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1280×720 | level card open | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1280×720 | level card open | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1280×720 | level card boss | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1280×720 | level card boss | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1280×720 | level card boss | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1280×720 | level card locked | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1280×720 | level card locked | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1280×720 | level card locked | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1280×720 | tip card | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1280×720 | tip card | ru | tip:ok | the main label "Готово" is 19.0, the role's size is 24
1280×720 | shop progress | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop progress | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop progress | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1280×720 | shop progress | ru | tab:progress | the label "🏆 Прогресс" is 42.7 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1280×720 | shop progress | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop progress | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1280×720 | shop progress | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1280×720 | shop progress | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1280×720 | shop progress | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1280×720 | shop progress | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1280×720 | shop items | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop items | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop items | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1280×720 | shop items | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | tab:items | label "📦 Вещи" 97 in the paper 118 wide: 10.2 px on the left, 10.2 on the right, needs 10.8
1280×720 | shop items | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1280×720 | shop items | ru | tab:items | the label "📦 Вещи" is 27.3 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop items | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1280×720 | shop items | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1280×720 | shop items | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1280×720 | shop items | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | buy:mittens | the normal label "Взять 🪙 30" is 14.0, the role's size is 20
1280×720 | shop items | ru | buy:mittens | the label "Взять 🪙 30" is 7.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | buy:mega | the normal label "Взять 🪙 60" is 14.0, the role's size is 20
1280×720 | shop items | ru | buy:mega | the label "Взять 🪙 60" is 7.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | buy:kisses | the normal label "Взять 🪙 20" is 14.0, the role's size is 20
1280×720 | shop items | ru | buy:kisses | the label "Взять 🪙 20" is 7.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru | buy:rescues | the normal label "Взять 🪙 50" is 14.0, the role's size is 20
1280×720 | shop items | ru | buy:rescues | the label "Взять 🪙 50" is 7.6 px too wide for its button at its role size (normal 20)
1280×720 | shop items | ru |  | the normal label "Ничего" is 14.0, the role's size is 20
1280×720 | shop items | ru |  | the normal label "Ничего" is 14.0, the role's size is 20
1280×720 | shop items | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop upgrades | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop upgrades | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop upgrades | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.4 px on the left, 9.4 on the right, needs 10.8
1280×720 | shop upgrades | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | tab:upgrades | the label "⭐ Улучшения" is 52.2 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | upg:fastFeet | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | upg:fastFeet | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | upg:longItems | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | upg:longItems | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | upg:quickHelp | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1280×720 | shop upgrades | ru | upg:quickHelp | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1280×720 | shop upgrades | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop wardrobe | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop wardrobe | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop wardrobe | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | tab:wardrobe | the label "👕 Гардероб" is 44.8 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1280×720 | shop wardrobe | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1280×720 | shop wardrobe | ru | openFriends | the normal label "👥 Друзья" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1280×720 | shop wardrobe friends | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1280×720 | shop wardrobe friends | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1280×720 | shop wardrobe friends | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | tab:wardrobe | the label "👕 Гардероб" is 44.8 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1280×720 | shop wardrobe friends | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1280×720 | shop wardrobe friends | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1280×720 | shop wardrobe friends | ru | backToWardrobe | the normal label "◀ Гардероб" is 14.0, the role's size is 20
1280×720 | story began (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story began (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story began (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story began (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story began (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story park (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story park (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story park (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story park (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story park (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story field (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story field (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story field (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story field (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story field (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story city (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story city (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story city (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story city (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story city (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story school (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story school (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story school (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story school (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story school (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story beach (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story beach (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story beach (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story beach (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story beach (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story winter (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story winter (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story winter (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story winter (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story winter (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story ended (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story ended (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story ended (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story ended (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story ended (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story began (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story began (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story began (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story began (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story began (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story park (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story park (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story park (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story park (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story park (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story field (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story field (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story field (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story field (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story field (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story city (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story city (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story city (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story city (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story city (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story school (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story school (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story school (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story school (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story school (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story beach (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story beach (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story beach (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story beach (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story beach (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story winter (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story winter (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story winter (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story winter (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story winter (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1280×720 | story ended (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1280×720 | story ended (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1280×720 | story ended (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1280×720 | story ended (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1280×720 | story ended (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | map park | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1920×1080 | map park | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1920×1080 | map park | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1920×1080 | map park (all open) | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1920×1080 | map park (all open) | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1920×1080 | map park (all open) | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1920×1080 | map school (closed) | en | - | the screen had to step every role down: {"screen":"map","steps":1}
1920×1080 | map school (closed) | en | back:home | the normal label "◀ Home" is 19.5, the role's size is 20
1920×1080 | map school (closed) | en | back:home | the label "◀ Home" is 0.2 px too wide for its button at its role size (normal 20)
1920×1080 | level card open | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1920×1080 | level card open | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1920×1080 | level card open | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1920×1080 | level card boss | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1920×1080 | level card boss | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1920×1080 | level card boss | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1920×1080 | level card locked | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1920×1080 | level card locked | en | card:1 | the main label "1 player" is 23.5, the role's size is 24
1920×1080 | level card locked | en | card:2 | the main label "2 players" is 23.5, the role's size is 24
1920×1080 | tip card | en | - | the screen had to step every role down: {"screen":"levelCard","steps":1}
1920×1080 | tip card | en | tip:ok | the main label "OK" is 23.5, the role's size is 24
1920×1080 | shop progress | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1920×1080 | shop progress | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1920×1080 | shop progress | en | tab:progress | the label "🏆 Progress" is 35.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1920×1080 | shop progress | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop progress | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1920×1080 | shop progress | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop items | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1920×1080 | shop items | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1920×1080 | shop items | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1920×1080 | shop items | en | tab:items | the label "📦 Items" is 22.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop items | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1920×1080 | shop items | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | buy:mittens | the normal label "Get for 🪙 30" is 14.0, the role's size is 20
1920×1080 | shop items | en | buy:mittens | the label "Get for 🪙 30" is 24.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | buy:mega | the normal label "Get for 🪙 60" is 14.0, the role's size is 20
1920×1080 | shop items | en | buy:mega | the label "Get for 🪙 60" is 24.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | buy:kisses | the normal label "Get for 🪙 20" is 14.0, the role's size is 20
1920×1080 | shop items | en | buy:kisses | the label "Get for 🪙 20" is 24.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en | buy:rescues | the normal label "Get for 🪙 50" is 14.0, the role's size is 20
1920×1080 | shop items | en | buy:rescues | the label "Get for 🪙 50" is 24.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | en |  | the normal label "None" is 14.0, the role's size is 20
1920×1080 | shop items | en |  | the normal label "None" is 14.0, the role's size is 20
1920×1080 | shop items | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1920×1080 | shop upgrades | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | tab:wardrobe | the label "👕 Wardrobe" is 38.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | tab:upgrades | the label "⭐ Upgrades" is 38.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | upg:fastFeet | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | upg:fastFeet | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | upg:longItems | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | upg:longItems | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | upg:quickHelp | the normal label "Get for 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | en | upg:quickHelp | the label "Get for 🪙 150" is 16.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1920×1080 | shop wardrobe | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | tab:wardrobe | the label "👕 Wardrobe" is 39.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | en | openFriends | the normal label "👥 Friends" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | - | the screen had to step every role down: {"screen":"shop","steps":12}
1920×1080 | shop wardrobe friends | en | tab:progress | the normal label "🏆 Progress" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | tab:progress | the label "🏆 Progress" is 35.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | en | tab:items | the normal label "📦 Items" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | tab:items | the label "📦 Items" is 22.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | en | tab:wardrobe | the normal label "👕 Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | tab:wardrobe | the label "👕 Wardrobe" is 39.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | en | tab:upgrades | the normal label "⭐ Upgrades" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | tab:upgrades | the label "⭐ Upgrades" is 37.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | en | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | en | backToWardrobe | the normal label "◀ Wardrobe" is 14.0, the role's size is 20
1920×1080 | shop progress | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1920×1080 | shop progress | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1920×1080 | shop progress | es | tab:progress | the label "🏆 Progreso" is 17.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1920×1080 | shop progress | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1920×1080 | shop progress | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1920×1080 | shop progress | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1920×1080 | shop items | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1920×1080 | shop items | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1920×1080 | shop items | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1920×1080 | shop items | es | tab:items | the label "📦 Cosas" is 11.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1920×1080 | shop items | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1920×1080 | shop items | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | es |  | the normal label "Nada" is 17.0, the role's size is 20
1920×1080 | shop items | es |  | the normal label "Nada" is 17.0, the role's size is 20
1920×1080 | shop items | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1920×1080 | shop upgrades | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1920×1080 | shop upgrades | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1920×1080 | shop upgrades | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1920×1080 | shop upgrades | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1920×1080 | shop upgrades | es | tab:wardrobe | the label "👕 Ropa" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1920×1080 | shop upgrades | es | tab:upgrades | the label "⭐ Mejoras" is 15.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1920×1080 | shop wardrobe | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | tab:wardrobe | the label "👕 Ropa" is 10.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1920×1080 | shop wardrobe | es | openFriends | the normal label "👥 Amigos" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | - | the screen had to step every role down: {"screen":"shop","steps":6}
1920×1080 | shop wardrobe friends | es | tab:progress | the normal label "🏆 Progreso" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | tab:progress | the label "🏆 Progreso" is 17.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | es | tab:items | the normal label "📦 Cosas" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | tab:items | the label "📦 Cosas" is 11.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | es | tab:wardrobe | the normal label "👕 Ropa" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | tab:wardrobe | the label "👕 Ropa" is 10.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | es | tab:upgrades | the normal label "⭐ Mejoras" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | tab:upgrades | the label "⭐ Mejoras" is 15.4 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | es | closeShop | the normal label "Listo" is 17.0, the role's size is 20
1920×1080 | shop wardrobe friends | es | backToWardrobe | the normal label "◀ Ropa" is 17.0, the role's size is 20
1920×1080 | shop progress | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop progress | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.6 px on the left, 7.6 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1920×1080 | shop progress | pt | tab:progress | the label "🏆 Progresso" is 49.2 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1920×1080 | shop progress | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop progress | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1920×1080 | shop progress | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1920×1080 | shop progress | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop items | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop items | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1920×1080 | shop items | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1920×1080 | shop items | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 8.9 px on the left, 8.9 on the right, needs 10.8
1920×1080 | shop items | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1920×1080 | shop items | pt | tab:items | the label "📦 Itens" is 27.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1920×1080 | shop items | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop items | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1920×1080 | shop items | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1920×1080 | shop items | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | buy:mittens | the normal label "Pegar 🪙 30" is 14.0, the role's size is 20
1920×1080 | shop items | pt | buy:mittens | the label "Pegar 🪙 30" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | buy:mega | the normal label "Pegar 🪙 60" is 14.0, the role's size is 20
1920×1080 | shop items | pt | buy:mega | the label "Pegar 🪙 60" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | buy:kisses | the normal label "Pegar 🪙 20" is 14.0, the role's size is 20
1920×1080 | shop items | pt | buy:kisses | the label "Pegar 🪙 20" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt | buy:rescues | the normal label "Pegar 🪙 50" is 14.0, the role's size is 20
1920×1080 | shop items | pt | buy:rescues | the label "Pegar 🪙 50" is 9.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | pt |  | the normal label "Nada" is 14.0, the role's size is 20
1920×1080 | shop items | pt |  | the normal label "Nada" is 14.0, the role's size is 20
1920×1080 | shop items | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop upgrades | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1920×1080 | shop upgrades | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop upgrades | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.8 px on the left, 6.8 on the right, needs 10.8
1920×1080 | shop upgrades | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.5 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1920×1080 | shop upgrades | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | tab:upgrades | the label "⭐ Melhorias" is 48.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | upg:fastFeet | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | upg:fastFeet | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | upg:longItems | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | upg:longItems | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | upg:quickHelp | the normal label "Pegar 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | pt | upg:quickHelp | the label "Pegar 🪙 150" is 1.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop wardrobe | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.7 px on the left, 6.7 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1920×1080 | shop wardrobe | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | pt | openFriends | the normal label "👥 Amigos" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop wardrobe friends | pt | tab:progress | label "🏆 Progresso" 136 in the paper 152 wide: 7.7 px on the left, 7.7 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | tab:progress | the normal label "🏆 Progresso" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | tab:progress | the label "🏆 Progresso" is 49.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | pt | tab:items | label "📦 Itens" 90 in the paper 108 wide: 9.0 px on the left, 9.0 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | tab:items | the normal label "📦 Itens" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | tab:items | the label "📦 Itens" is 27.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | pt | tab:wardrobe | label "👕 Guarda-roupa" 170 in the paper 184 wide: 6.7 px on the left, 6.7 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | tab:wardrobe | the normal label "👕 Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | tab:wardrobe | the label "👕 Guarda-roupa" is 65.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | pt | tab:upgrades | label "⭐ Melhorias" 134 in the paper 149 wide: 7.8 px on the left, 7.8 on the right, needs 10.8
1920×1080 | shop wardrobe friends | pt | tab:upgrades | the normal label "⭐ Melhorias" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | tab:upgrades | the label "⭐ Melhorias" is 47.9 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | pt | closeShop | the normal label "OK" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | backToWardrobe | the normal label "◀ Guarda-roupa" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | pt | backToWardrobe | the label "◀ Guarda-roupa" is 13.4 px too wide for its button at its role size (normal 20)
1920×1080 | map park | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1920×1080 | map park | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1920×1080 | map park | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1920×1080 | map park (all open) | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1920×1080 | map park (all open) | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1920×1080 | map park (all open) | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1920×1080 | map school (closed) | ru | - | the screen had to step every role down: {"screen":"map","steps":10}
1920×1080 | map school (closed) | ru | back:home | the normal label "◀ Главная" is 15.0, the role's size is 20
1920×1080 | map school (closed) | ru | back:home | the label "◀ Главная" is 33.3 px too wide for its button at its role size (normal 20)
1920×1080 | level card open | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1920×1080 | level card open | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1920×1080 | level card open | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1920×1080 | level card boss | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1920×1080 | level card boss | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1920×1080 | level card boss | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1920×1080 | level card locked | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1920×1080 | level card locked | ru | card:1 | the main label "1 игрок" is 19.0, the role's size is 24
1920×1080 | level card locked | ru | card:2 | the main label "2 игрока" is 19.0, the role's size is 24
1920×1080 | tip card | ru | - | the screen had to step every role down: {"screen":"levelCard","steps":10}
1920×1080 | tip card | ru | tip:ok | the main label "Готово" is 19.0, the role's size is 24
1920×1080 | shop progress | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop progress | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop progress | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1920×1080 | shop progress | ru | tab:progress | the label "🏆 Прогресс" is 42.7 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1920×1080 | shop progress | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop progress | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1920×1080 | shop progress | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1920×1080 | shop progress | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1920×1080 | shop progress | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop progress | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1920×1080 | shop items | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop items | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop items | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1920×1080 | shop items | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | tab:items | label "📦 Вещи" 97 in the paper 118 wide: 10.2 px on the left, 10.2 on the right, needs 10.8
1920×1080 | shop items | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1920×1080 | shop items | ru | tab:items | the label "📦 Вещи" is 27.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop items | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1920×1080 | shop items | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1920×1080 | shop items | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1920×1080 | shop items | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | buy:mittens | the normal label "Взять 🪙 30" is 14.0, the role's size is 20
1920×1080 | shop items | ru | buy:mittens | the label "Взять 🪙 30" is 7.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | buy:mega | the normal label "Взять 🪙 60" is 14.0, the role's size is 20
1920×1080 | shop items | ru | buy:mega | the label "Взять 🪙 60" is 7.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | buy:kisses | the normal label "Взять 🪙 20" is 14.0, the role's size is 20
1920×1080 | shop items | ru | buy:kisses | the label "Взять 🪙 20" is 7.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru | buy:rescues | the normal label "Взять 🪙 50" is 14.0, the role's size is 20
1920×1080 | shop items | ru | buy:rescues | the label "Взять 🪙 50" is 7.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop items | ru |  | the normal label "Ничего" is 14.0, the role's size is 20
1920×1080 | shop items | ru |  | the normal label "Ничего" is 14.0, the role's size is 20
1920×1080 | shop items | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop upgrades | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop upgrades | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop upgrades | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | tab:wardrobe | the label "👕 Гардероб" is 44.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.4 px on the left, 9.4 on the right, needs 10.8
1920×1080 | shop upgrades | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | tab:upgrades | the label "⭐ Улучшения" is 52.2 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | upg:fastFeet | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | upg:fastFeet | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | upg:longItems | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | upg:longItems | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | upg:quickHelp | the normal label "Взять за 🪙 150" is 14.0, the role's size is 20
1920×1080 | shop upgrades | ru | upg:quickHelp | the label "Взять за 🪙 150" is 36.3 px too wide for its button at its role size (normal 20)
1920×1080 | shop upgrades | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop wardrobe | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop wardrobe | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop wardrobe | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | tab:wardrobe | the label "👕 Гардероб" is 44.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1920×1080 | shop wardrobe | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1920×1080 | shop wardrobe | ru | openFriends | the normal label "👥 Друзья" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | - | the screen had to step every role down: {"screen":"shop","steps":40}
1920×1080 | shop wardrobe friends | ru | tab:progress | label "🏆 Прогресс" 131 in the paper 150 wide: 9.8 px on the left, 9.8 on the right, needs 10.8
1920×1080 | shop wardrobe friends | ru | tab:progress | the normal label "🏆 Прогресс" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | tab:progress | the label "🏆 Прогресс" is 42.6 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | ru | tab:items | the normal label "📦 Вещи" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | tab:items | the label "📦 Вещи" is 27.1 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | ru | tab:wardrobe | label "👕 Гардероб" 135 in the paper 155 wide: 9.7 px on the left, 9.7 on the right, needs 10.8
1920×1080 | shop wardrobe friends | ru | tab:wardrobe | the normal label "👕 Гардероб" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | tab:wardrobe | the label "👕 Гардероб" is 44.8 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | ru | tab:upgrades | label "⭐ Улучшения" 151 in the paper 170 wide: 9.5 px on the left, 9.5 on the right, needs 10.8
1920×1080 | shop wardrobe friends | ru | tab:upgrades | the normal label "⭐ Улучшения" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | tab:upgrades | the label "⭐ Улучшения" is 52.0 px too wide for its button at its role size (normal 20)
1920×1080 | shop wardrobe friends | ru | closeShop | the normal label "Готово" is 14.0, the role's size is 20
1920×1080 | shop wardrobe friends | ru | backToWardrobe | the normal label "◀ Гардероб" is 14.0, the role's size is 20
1920×1080 | story began (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story began (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story began (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story began (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story began (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story park (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story park (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story park (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story park (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story park (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story field (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story field (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story field (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story field (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story field (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story city (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story city (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story city (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story city (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story city (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story school (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story school (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story school (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story school (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story school (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story beach (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story beach (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story beach (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story beach (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story beach (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story winter (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story winter (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story winter (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story winter (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story winter (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story ended (fresh) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story ended (fresh) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story ended (fresh) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story ended (fresh) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story ended (fresh) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story began (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story began (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story began (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story began (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story began (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story park (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story park (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story park (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story park (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story park (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story field (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story field (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story field (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story field (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story field (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story city (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story city (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story city (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story city (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story city (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story school (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story school (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story school (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story school (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story school (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story beach (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story beach (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story beach (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story beach (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story beach (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story winter (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story winter (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story winter (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story winter (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story winter (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
1920×1080 | story ended (open) | ru | - | the screen had to step every role down: {"screen":"story","steps":1}
1920×1080 | story ended (open) | ru | back:story | the normal label "◀ Главная" is 19.5, the role's size is 20
1920×1080 | story ended (open) | ru | back:story | the label "◀ Главная" is 2.9 px too wide for its button at its role size (normal 20)
1920×1080 | story ended (open) | ru | story:rules | the normal label "❓ Как играть" is 19.5, the role's size is 20
1920×1080 | story ended (open) | ru | story:rules | the label "❓ Как играть" is 4.7 px too wide for its button at its role size (normal 20)
# online phone
640×360 | online update required | es | - | the screen had to step every role down: {"screen":"online","steps":5}
640×360 | online update required | es | online:back | the normal label "Volver al menú" is 15.0, the role's size is 16
640×360 | online update required | es | online:update | the main label "🔄 Actualizar ahora" is 19.9, the role's size is 22
640×360 | online update required | es | online:update | the label "🔄 Actualizar ahora" is 20.0 px too wide for its button at its role size (main 22)
667×375 | online update required | es | - | the screen had to step every role down: {"screen":"online","steps":5}
667×375 | online update required | es | online:back | the normal label "Volver al menú" is 15.0, the role's size is 16
667×375 | online update required | es | online:update | the main label "🔄 Actualizar ahora" is 19.8, the role's size is 22
667×375 | online update required | es | online:update | the label "🔄 Actualizar ahora" is 20.1 px too wide for its button at its role size (main 22)
640×360 | online update required | pt | - | the screen had to step every role down: {"screen":"online","steps":2}
640×360 | online update required | pt | online:back | the normal label "Voltar ao menu" is 15.1, the role's size is 16
640×360 | online update required | pt | online:update | the main label "🔄 Atualizar agora" is 21.1, the role's size is 22
640×360 | online update required | pt | online:update | the label "🔄 Atualizar agora" is 7.1 px too wide for its button at its role size (main 22)
667×375 | online update required | pt | - | the screen had to step every role down: {"screen":"online","steps":2}
667×375 | online update required | pt | online:back | the normal label "Voltar ao menu" is 15.1, the role's size is 16
667×375 | online update required | pt | online:update | the main label "🔄 Atualizar agora" is 21.1, the role's size is 22
667×375 | online update required | pt | online:update | the label "🔄 Atualizar agora" is 7.1 px too wide for its button at its role size (main 22)
640×360 | online update required | ru | - | the screen had to step every role down: {"screen":"online","steps":7}
640×360 | online update required | ru | online:back | the normal label "В меню" is 15.0, the role's size is 16
640×360 | online update required | ru | online:update | the main label "🔄 Обновить сейчас" is 19.0, the role's size is 22
640×360 | online update required | ru | online:update | the label "🔄 Обновить сейчас" is 30.8 px too wide for its button at its role size (main 22)
667×375 | online update required | ru | - | the screen had to step every role down: {"screen":"online","steps":6}
667×375 | online update required | ru | online:back | the normal label "В меню" is 15.0, the role's size is 16
667×375 | online update required | ru | online:update | the main label "🔄 Обновить сейчас" is 19.3, the role's size is 22
667×375 | online update required | ru | online:update | the label "🔄 Обновить сейчас" is 30.8 px too wide for its button at its role size (main 22)
# online phone, pixel ratio 3
844×390 | online update required | es | - | the screen had to step every role down: {"screen":"online","steps":4}
844×390 | online update required | es | online:back | the normal label "Volver al menú" is 15.0, the role's size is 16
844×390 | online update required | es | online:update | the main label "🔄 Actualizar ahora" is 20.1, the role's size is 22
844×390 | online update required | es | online:update | the label "🔄 Actualizar ahora" is 20.0 px too wide for its button at its role size (main 22)
844×390 | online update required | pt | - | the screen had to step every role down: {"screen":"online","steps":2}
844×390 | online update required | pt | online:back | the normal label "Voltar ao menu" is 15.1, the role's size is 16
844×390 | online update required | pt | online:update | the main label "🔄 Atualizar agora" is 21.1, the role's size is 22
844×390 | online update required | pt | online:update | the label "🔄 Atualizar agora" is 7.1 px too wide for its button at its role size (main 22)
844×390 | online update required | ru | - | the screen had to step every role down: {"screen":"online","steps":6}
844×390 | online update required | ru | online:back | the normal label "В меню" is 15.0, the role's size is 16
844×390 | online update required | ru | online:update | the main label "🔄 Обновить сейчас" is 19.2, the role's size is 22
844×390 | online update required | ru | online:update | the label "🔄 Обновить сейчас" is 30.8 px too wide for its button at its role size (main 22)
# online desktop
1280×720 | online update required | es | - | the screen had to step every role down: {"screen":"online","steps":5}
1280×720 | online update required | es | online:back | the normal label "Volver al menú" is 17.5, the role's size is 20
1280×720 | online update required | es | online:update | the main label "🔄 Actualizar ahora" is 21.5, the role's size is 24
1280×720 | online update required | es | online:update | the label "🔄 Actualizar ahora" is 23.8 px too wide for its button at its role size (main 24)
1920×1080 | online update required | es | - | the screen had to step every role down: {"screen":"online","steps":5}
1920×1080 | online update required | es | online:back | the normal label "Volver al menú" is 17.5, the role's size is 20
1920×1080 | online update required | es | online:update | the main label "🔄 Actualizar ahora" is 21.5, the role's size is 24
1920×1080 | online update required | es | online:update | the label "🔄 Actualizar ahora" is 23.8 px too wide for its button at its role size (main 24)
1280×720 | online update required | pt | - | the screen had to step every role down: {"screen":"online","steps":2}
1280×720 | online update required | pt | online:back | the normal label "Voltar ao menu" is 19.0, the role's size is 20
1280×720 | online update required | pt | online:update | the main label "🔄 Atualizar agora" is 23.0, the role's size is 24
1280×720 | online update required | pt | online:update | the label "🔄 Atualizar agora" is 9.7 px too wide for its button at its role size (main 24)
1920×1080 | online update required | pt | - | the screen had to step every role down: {"screen":"online","steps":2}
1920×1080 | online update required | pt | online:back | the normal label "Voltar ao menu" is 19.0, the role's size is 20
1920×1080 | online update required | pt | online:update | the main label "🔄 Atualizar agora" is 23.0, the role's size is 24
1920×1080 | online update required | pt | online:update | the label "🔄 Atualizar agora" is 9.7 px too wide for its button at its role size (main 24)
1280×720 | online update required | ru | - | the screen had to step every role down: {"screen":"online","steps":7}
1280×720 | online update required | ru | online:back | the normal label "В меню" is 16.5, the role's size is 20
1280×720 | online update required | ru | online:update | the main label "🔄 Обновить сейчас" is 20.5, the role's size is 24
1280×720 | online update required | ru | online:update | the label "🔄 Обновить сейчас" is 35.5 px too wide for its button at its role size (main 24)
1920×1080 | online update required | ru | - | the screen had to step every role down: {"screen":"online","steps":7}
1920×1080 | online update required | ru | online:back | the normal label "В меню" is 16.5, the role's size is 20
1920×1080 | online update required | ru | online:update | the main label "🔄 Обновить сейчас" is 20.5, the role's size is 24
1920×1080 | online update required | ru | online:update | the label "🔄 Обновить сейчас" is 35.5 px too wide for its button at its role size (main 24)
```
