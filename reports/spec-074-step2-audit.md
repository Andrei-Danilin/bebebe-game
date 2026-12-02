# SPEC-074 step 2: the layout audit after the visible-paper layout (no role sizes, no texts yet)

Same run as the before report, after: the painted-paper margin measured by coverage (inset.js), the label's outline in its width (labelInk), the label centred in the visible paper, padX 12 kept. Padding failures are 0; what is left is step 3 (sizes per role, two-line labels) and step 4 (labels cut with "…": ru Пропустить, the desktop shop tabs in pt / ru, es Siguiente).

```
# phone
640×360 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
640×360 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | en | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 25.3 (lang:pt)
640×360 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
640×360 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | es | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 25.3 (lang:pt)
640×360 | scene intro | es | scene:next | the label is cut or has "…": "Siguiente…"
640×360 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 15.0 (scene:next); 20.0 (scene:skip)
640×360 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
640×360 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | pt | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 25.3 (lang:pt)
640×360 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 16.6 (scene:next); 20.0 (scene:skip)
640×360 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
640×360 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
640×360 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
640×360 | shop upgrades | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
640×360 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
640×360 | lang | ru | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 25.3 (lang:pt)
640×360 | scene intro | ru | scene:skip | the label is cut or has "…": "Пропусти…"
640×360 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 16.6 (scene:next); 15.0 (scene:skip)
640×360 | scene boss_park | ru | scene:skip | the label is cut or has "…": "Пропусти…"
640×360 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
640×360 | scene boss_field | ru | scene:skip | the label is cut or has "…": "Пропусти…"
640×360 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
640×360 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
640×360 | all screens | all | normal | the normal labels have 12 sizes: 16.0 (68), 22.0 (62), 15.0 (28), 20.0 (18), 15.6 (16), 30.0 (12), 24.0 (4), 25.3 (4), 17.0 (3), 20.7 (3), 20.3 (3), 16.6 (2)
667×375 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | en | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop)
667×375 | shop items | es | - | the normal buttons of this screen have 3 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop); 15.0 ()
667×375 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop)
667×375 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | es | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | es | scene:next | the label is cut or has "…": "Siguiente…"
667×375 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 15.0 (scene:next); 20.0 (scene:skip)
667×375 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
667×375 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | pt | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 16.9 (scene:next); 20.0 (scene:skip)
667×375 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
667×375 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | ru | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 16.4 (scene:next); 15.0 (scene:skip)
667×375 | scene boss_park | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
667×375 | scene boss_field | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
667×375 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
667×375 | all screens | all | normal | the normal labels have 13 sizes: 16.0 (81), 22.0 (65), 15.0 (25), 20.0 (18), 30.0 (12), 15.2 (12), 24.0 (4), 26.9 (4), 17.0 (3), 16.2 (3), 21.6 (3), 16.9 (1), 16.4 (1)
# phone, pixel ratio 2
667×375 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 15.0 (tab:upgrades); 16.0 (closeShop); 17.0 (upg:fastFeet, upg:longItems, upg:quickHelp)
667×375 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | en | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop)
667×375 | shop items | es | - | the normal buttons of this screen have 3 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop); 15.0 ()
667×375 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 15.2 (tab:progress, tab:items, tab:wardrobe); 16.2 (closeShop)
667×375 | shop wardrobe | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | es | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | es | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | es | scene:next | the label is cut or has "…": "Siguiente…"
667×375 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 15.0 (scene:next); 20.0 (scene:skip)
667×375 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
667×375 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | pt | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 16.9 (scene:next); 20.0 (scene:skip)
667×375 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
667×375 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:progress); 16.0 (closeShop)
667×375 | shop items | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:items, ); 16.0 (closeShop)
667×375 | shop upgrades | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:upgrades); 16.0 (closeShop)
667×375 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
667×375 | lang | ru | - | the normal buttons of this screen have 2 sizes: 30.0 (lang:en, lang:es, lang:ru); 26.9 (lang:pt)
667×375 | scene intro | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 16.4 (scene:next); 15.0 (scene:skip)
667×375 | scene boss_park | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
667×375 | scene boss_field | ru | scene:skip | the label is cut or has "…": "Пропусти…"
667×375 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
667×375 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
667×375 | all screens | all | normal | the normal labels have 13 sizes: 16.0 (81), 22.0 (65), 15.0 (25), 20.0 (18), 30.0 (12), 15.2 (12), 24.0 (4), 26.9 (4), 17.0 (3), 16.2 (3), 21.6 (3), 16.9 (1), 16.4 (1)
# phone, pixel ratio 3
844×390 | home | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | en | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | en | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | shop wardrobe friends | en | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | home | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 16.5 (tab:progress, tab:items, tab:wardrobe); 15.0 (openFriends); 17.5 (closeShop)
844×390 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 15.0 (backToWardrobe); 18.0 (closeShop)
844×390 | scene intro | es | scene:next | the label is cut or has "…": "Siguiente…"
844×390 | scene intro | es | - | the normal buttons of this screen have 2 sizes: 15.0 (scene:next); 20.0 (scene:skip)
844×390 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | pt | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | shop wardrobe friends | pt | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | scene intro | pt | - | the normal buttons of this screen have 2 sizes: 16.8 (scene:next); 20.0 (scene:skip)
844×390 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 16.0 (home:lang); 20.0 (home:story, home:shop, home:online)
844×390 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop items | ru | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop); 15.0 ()
844×390 | shop upgrades | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (closeShop)
844×390 | shop wardrobe | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | shop wardrobe friends | ru | - | the normal buttons of this screen have 2 sizes: 15.0 (tab:wardrobe); 16.0 (closeShop)
844×390 | scene intro | ru | scene:skip | the label is cut or has "…": "Пропусти…"
844×390 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 16.8 (scene:next); 15.0 (scene:skip)
844×390 | scene boss_park | ru | scene:skip | the label is cut or has "…": "Пропусти…"
844×390 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
844×390 | scene boss_field | ru | scene:skip | the label is cut or has "…": "Пропусти…"
844×390 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 20.0 (scene:next); 15.0 (scene:skip)
844×390 | all screens | all | homeSub | the homeSub labels have 2 sizes: 20.0 (24), 16.0 (8)
844×390 | all screens | all | normal | the normal labels have 11 sizes: 16.0 (70), 22.0 (68), 17.0 (59), 20.0 (18), 15.0 (16), 30.0 (16), 18.0 (13), 24.0 (4), 16.5 (4), 16.8 (2), 17.5 (1)
# desktop
1280×720 | home | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop items | en | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 17.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | shop progress | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1280×720 | shop progress | pt | tab:items | the label is cut or has "…": "📦 Itens"
1280×720 | shop progress | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1280×720 | shop progress | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1280×720 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop items | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1280×720 | shop items | pt | tab:items | the label is cut or has "…": "📦 Itens"
1280×720 | shop items | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1280×720 | shop items | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1280×720 | shop items | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 18.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1280×720 | shop upgrades | pt | tab:items | the label is cut or has "…": "📦 Itens"
1280×720 | shop upgrades | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1280×720 | shop upgrades | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1280×720 | shop upgrades | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 19.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1280×720 | shop wardrobe | pt | tab:items | the label is cut or has "…": "📦 Itens"
1280×720 | shop wardrobe | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1280×720 | shop wardrobe | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1280×720 | shop wardrobe | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1280×720 | shop wardrobe friends | pt | tab:items | the label is cut or has "…": "📦 Itens"
1280×720 | shop wardrobe friends | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1280×720 | shop wardrobe friends | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1280×720 | shop wardrobe friends | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 18.5 (backToWardrobe)
1280×720 | story began (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1280×720 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1280×720 | shop progress | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1280×720 | shop progress | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1280×720 | shop progress | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1280×720 | shop progress | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1280×720 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1280×720 | shop items | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1280×720 | shop items | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1280×720 | shop items | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1280×720 | shop items | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1280×720 | shop items | ru | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 19.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1280×720 | shop upgrades | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1280×720 | shop upgrades | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1280×720 | shop upgrades | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1280×720 | shop upgrades | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1280×720 | shop upgrades | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1280×720 | shop wardrobe | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1280×720 | shop wardrobe | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1280×720 | shop wardrobe | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1280×720 | shop wardrobe | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1280×720 | shop wardrobe | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1280×720 | shop wardrobe friends | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1280×720 | shop wardrobe friends | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1280×720 | shop wardrobe friends | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1280×720 | shop wardrobe friends | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1280×720 | shop wardrobe friends | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1280×720 | story began (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story park (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story field (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story city (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story school (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story beach (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story winter (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story ended (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story began (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story park (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story field (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story city (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story school (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story beach (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story winter (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | story ended (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1280×720 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1280×720 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1280×720 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1280×720 | all screens | all | homeSub | the homeSub labels have 2 sizes: 26.0 (24), 18.0 (8)
1280×720 | all screens | all | normal | the normal labels have 13 sizes: 24.0 (93), 19.0 (71), 20.0 (61), 14.0 (60), 22.0 (32), 17.0 (24), 19.5 (19), 30.0 (16), 16.0 (15), 18.5 (5), 18.0 (3), 15.0 (3), 23.0 (3)
1920×1080 | home | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | en | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | shop progress | en | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop items | en | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 17.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 18.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | en | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | en | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | es | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | shop progress | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop items | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | es | - | the normal buttons of this screen have 2 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop wardrobe | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | es | - | the normal buttons of this screen have 3 sizes: 17.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | es | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | pt | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | shop progress | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1920×1080 | shop progress | pt | tab:items | the label is cut or has "…": "📦 Itens"
1920×1080 | shop progress | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1920×1080 | shop progress | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1920×1080 | shop progress | pt | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop items | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1920×1080 | shop items | pt | tab:items | the label is cut or has "…": "📦 Itens"
1920×1080 | shop items | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1920×1080 | shop items | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1920×1080 | shop items | pt | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 18.5 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1920×1080 | shop upgrades | pt | tab:items | the label is cut or has "…": "📦 Itens"
1920×1080 | shop upgrades | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1920×1080 | shop upgrades | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1920×1080 | shop upgrades | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 19.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1920×1080 | shop wardrobe | pt | tab:items | the label is cut or has "…": "📦 Itens"
1920×1080 | shop wardrobe | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1920×1080 | shop wardrobe | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1920×1080 | shop wardrobe | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | pt | tab:progress | the label is cut or has "…": "🏆 Progresso"
1920×1080 | shop wardrobe friends | pt | tab:items | the label is cut or has "…": "📦 Itens"
1920×1080 | shop wardrobe friends | pt | tab:wardrobe | the label is cut or has "…": "👕 Guarda-roupa"
1920×1080 | shop wardrobe friends | pt | tab:upgrades | the label is cut or has "…": "⭐ Melhorias"
1920×1080 | shop wardrobe friends | pt | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 18.5 (backToWardrobe)
1920×1080 | story began (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | pt | - | the normal buttons of this screen have 2 sizes: 20.0 (back:story); 19.0 (story:rules)
1920×1080 | home | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | home (all open) | ru | - | the homeSub buttons of this screen have 2 sizes: 18.0 (home:lang); 26.0 (home:story, home:shop, home:online)
1920×1080 | shop progress | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1920×1080 | shop progress | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1920×1080 | shop progress | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1920×1080 | shop progress | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1920×1080 | shop progress | ru | - | the normal buttons of this screen have 2 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop)
1920×1080 | shop items | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1920×1080 | shop items | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1920×1080 | shop items | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1920×1080 | shop items | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1920×1080 | shop items | ru | - | the normal buttons of this screen have 4 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 19.0 (buy:mittens, buy:mega, buy:kisses); 16.0 (, ); 22.0 (closeShop)
1920×1080 | shop upgrades | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1920×1080 | shop upgrades | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1920×1080 | shop upgrades | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1920×1080 | shop upgrades | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1920×1080 | shop upgrades | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 16.0 (upg:fastFeet, upg:longItems, upg:quickHelp); 22.0 (closeShop)
1920×1080 | shop wardrobe | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1920×1080 | shop wardrobe | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1920×1080 | shop wardrobe | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1920×1080 | shop wardrobe | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1920×1080 | shop wardrobe | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (openFriends)
1920×1080 | shop wardrobe friends | ru | tab:progress | the label is cut or has "…": "🏆 Прогресс"
1920×1080 | shop wardrobe friends | ru | tab:items | the label is cut or has "…": "📦 Вещи"
1920×1080 | shop wardrobe friends | ru | tab:wardrobe | the label is cut or has "…": "👕 Гардероб"
1920×1080 | shop wardrobe friends | ru | tab:upgrades | the label is cut or has "…": "⭐ Улучшения"
1920×1080 | shop wardrobe friends | ru | - | the normal buttons of this screen have 3 sizes: 14.0 (tab:progress, tab:items, tab:wardrobe); 22.0 (closeShop); 20.0 (backToWardrobe)
1920×1080 | story began (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story park (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story field (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story city (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story school (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story beach (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story winter (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story ended (fresh) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story began (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story park (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story field (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story city (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story school (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story beach (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story winter (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | story ended (open) | ru | - | the normal buttons of this screen have 2 sizes: 19.5 (back:story); 19.0 (story:rules)
1920×1080 | scene intro | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1920×1080 | scene boss_park | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1920×1080 | scene boss_field | ru | - | the normal buttons of this screen have 2 sizes: 24.0 (scene:next); 23.0 (scene:skip)
1920×1080 | all screens | all | homeSub | the homeSub labels have 2 sizes: 26.0 (24), 18.0 (8)
1920×1080 | all screens | all | normal | the normal labels have 13 sizes: 24.0 (93), 19.0 (71), 20.0 (61), 14.0 (60), 22.0 (32), 17.0 (24), 19.5 (19), 30.0 (16), 16.0 (15), 18.5 (5), 18.0 (3), 15.0 (3), 23.0 (3)
# online phone
640×360 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 23.1 (online:back)
667×375 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 23.1 (online:back)
640×360 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 22.7 (online:back)
667×375 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 22.7 (online:back)
640×360 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
667×375 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
640×360 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
640×360 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
667×375 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
667×375 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
640×360 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
667×375 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
667×375 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
640×360 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
640×360 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
667×375 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
667×375 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
667×375 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
640×360 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
667×375 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
640×360 | all screens | all | main | the main labels have 6 sizes: 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (5), 19.7 (1), 18.9 (1)
640×360 | all screens | all | normal | the normal labels have 6 sizes: 15.0 (40), 17.0 (24), 24.0 (8), 19.0 (4), 23.1 (2), 22.7 (2)
667×375 | all screens | all | main | the main labels have 6 sizes: 24.0 (13), 15.0 (12), 20.0 (9), 21.0 (4), 20.9 (1), 19.1 (1)
667×375 | all screens | all | normal | the normal labels have 6 sizes: 15.0 (40), 17.0 (24), 24.0 (8), 19.0 (4), 23.1 (2), 22.7 (2)
# online phone, pixel ratio 3
844×390 | online entry | en | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 2 (owner) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | en | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | es | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 23.1 (online:back)
844×390 | online step 2 (owner) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | es | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 22.6 (online:back)
844×390 | online step 2 (owner) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | pt | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 19.0 (online:join); 24.0 (online:back)
844×390 | online step 2 (owner) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (owner, locked) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (the longest names) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave, online:lock, online:changeLevel)
844×390 | online step 2 (guest) | ru | - | the normal buttons of this screen have 2 sizes: 17.0 (online:share); 15.0 (online:leave)
844×390 | all screens | all | main | the main labels have 7 sizes: 24.0 (13), 15.0 (12), 20.0 (8), 21.0 (4), 19.8 (1), 21.2 (1), 18.9 (1)
844×390 | all screens | all | normal | the normal labels have 6 sizes: 15.0 (40), 17.0 (24), 24.0 (8), 19.0 (4), 23.1 (2), 22.6 (2)
# online desktop
1280×720 | online entry | en | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | en | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online entry | es | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | es | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | pt | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1920×1080 | online entry | ru | - | the normal buttons of this screen have 2 sizes: 26.0 (online:join); 24.0 (online:back)
1280×720 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1280×720 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (owner) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1920×1080 | online step 2 (owner) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
1280×720 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (owner, locked) | ru | online:lock | the label is on 2 lines: "🔓 Открыть комнату"
1920×1080 | online step 2 (owner, locked) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1280×720 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1920×1080 | online step 2 (the longest names) | ru | online:lock | the label is on 2 lines: "🔒 Закрыть комнату"
1920×1080 | online step 2 (the longest names) | ru | online:changeLevel | the label is on 2 lines: "✏ Другой уровень"
1280×720 | all screens | all | main | the main labels have 6 sizes: 25.0 (20), 24.0 (13), 30.0 (4), 21.5 (1), 23.0 (1), 20.5 (1)
1280×720 | all screens | all | normal | the normal labels have 3 sizes: 22.0 (64), 24.0 (12), 26.0 (4)
1920×1080 | all screens | all | main | the main labels have 6 sizes: 25.0 (20), 24.0 (13), 30.0 (4), 21.5 (1), 23.0 (1), 20.5 (1)
1920×1080 | all screens | all | normal | the normal labels have 3 sizes: 22.0 (64), 24.0 (12), 26.0 (4)
```
