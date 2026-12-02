# Промпты для картинок: находки, альбом, секреты, аксессуары (SPEC-076, 077, 078)

Как всегда (см. `art-style-brief.md`): **новый чат Gemini на каждый лист**, копировать **только текст из серого блока**, прикладывать указанные картинки. Готовый лист класть в `bebebe-game/art-inbox/` под указанным именем. **Порядок вещей на листе важен**: игра режет лист по порядку (строки сверху вниз, слева направо). Если Gemini отказал — раздел 10 брифа.

Номера листов продолжают `art/` (последний сейчас `44_buttons_extra`).

| Лист | Что | Для спеки |
|---|---|---|
| 45, 46, 47 | 36 наклеек-находок, по 12 на лист (два мира на лист) | SPEC-076 |
| 48 | Значки альбома: альбом, книга секретов, лупа, печать, скотч, карточка «?» | SPEC-076, 077 |
| 49a, 49b | 12 картинок-секретов для Книги секретов, по 6 на лист | SPEC-077 |
| 50 | Аксессуары детей, 8 штук | SPEC-078 |
| 51 | Аксессуары папы, 8 штук | SPEC-078 |
| 52 | Страница альбома (фон) | SPEC-076 |
| 53 | Примерка: папа и ребёнок в аксессуарах (образец для 3D, в игру не режется) | SPEC-078 |

---

## 45. Наклейки: Парк и Футбольное поле
Приложить: `0_main.webp`, `30_items.webp`. Сохранить как `art-inbox/45_stickers_park_field.webp`. Порядок важен.
```
Exactly in the style of the attached images. Twelve cute die-cut stickers on a solid flat bright green background #00ff00, in two rows of six, each alone and centered with space around it, no text. Every sticker has a thick white paper border around the drawing and a thin black outline around the border, like a real kid's sticker. Top row (a park): 1) a red ladybug with black spots, smiling; 2) a little yellow pond duck; 3) a red diamond kite with a wavy tail and bows; 4) a happy snail with a swirly pink shell; 5) a small brown teddy bear sitting; 6) an acorn with a tiny leaf. Bottom row (a football field): 7) a silver whistle on a red cord; 8) a small golden trophy cup with two handles and a star; 9) one football boot with studs, laces untied; 10) a sports water bottle; 11) a little corner flag on a pole, red and yellow; 12) a goalkeeper glove, green and white. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, bold simple shapes readable at a small size.
```

## 46. Наклейки: Город и Школа
Приложить: `0_main.webp`, `45_stickers_park_field.webp` (когда готов). Сохранить как `art-inbox/46_stickers_city_school.webp`. Порядок важен.
```
Exactly in the style of the attached images, the same sticker size, white paper border and outline as the attached stickers. Twelve cute die-cut stickers on a solid flat bright green background #00ff00, in two rows of six, each alone and centered with space around it, no text. Top row (a city): 1) a round grey pigeon with a shiny green neck; 2) a small yellow toy taxi car; 3) an orange traffic cone with white stripes; 4) a red balloon on a string; 5) a hot dog with a mustard zigzag; 6) a sleepy striped orange street cat curled up. Bottom row (a school): 7) a shiny red apple with a leaf; 8) a pink eraser shaped like a heart; 9) a sheet of homework paper with a big gold star on it and scribbled lines, no letters; 10) an open box of wax crayons in rainbow colors; 11) a chubby class hamster holding a sunflower seed; 12) a blue lunchbox with a sandwich peeking out. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, bold simple shapes readable at a small size.
```

## 47. Наклейки: Пляж и Зима
Приложить: `0_main.webp`, `45_stickers_park_field.webp`. Сохранить как `art-inbox/47_stickers_beach_winter.webp`. Порядок важен.
```
Exactly in the style of the attached images, the same sticker size, white paper border and outline as the attached stickers. Twelve cute die-cut stickers on a solid flat bright green background #00ff00, in two rows of six, each alone and centered with space around it, no text. Top row (a beach): 1) a pink spiral seashell; 2) an orange starfish with a smile; 3) a little red crab waving one claw; 4) a blue sand bucket with a yellow spade; 5) a striped beach ball, red, yellow and blue; 6) a glass bottle with a rolled paper message inside and a cork. Bottom row (winter): 7) a small penguin with a red scarf; 8) a mug of hot cocoa with a marshmallow and steam; 9) a little wooden sled with a red rope; 10) a carrot nose for a snowman; 11) a snow globe with a tiny fir tree inside; 12) one white ice skate with a silver blade. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, bold simple shapes readable at a small size.
```

**Имена наклеек** (для `CFG.FINDS.list`; Claude, дети могут переименовать). Уровни 3, 6, 9, 12, 15, 18 — по порядку на листе.

| Мир | 1 (ур. 3) | 2 (ур. 6) | 3 (ур. 9) | 4 (ур. 12) | 5 (ур. 15) | 6 (ур. 18) |
|---|---|---|---|---|---|---|
| Парк | Божья коровка / Ladybug | Утёнок / Pond duck | Воздушный змей / Red kite | Улитка / Happy snail | Мишка / Lost teddy | Жёлудь / Acorn |
| Поле | Свисток / Whistle | Кубок / Trophy | Бутса / Lost boot | Бутылка воды / Water bottle | Угловой флажок / Corner flag | Перчатка вратаря / Keeper glove |
| Город | Голубь / Pigeon | Такси / Toy taxi | Конус / Traffic cone | Шарик / Red balloon | Хот-дог / Hot dog | Кот / Street cat |
| Школа | Яблоко / Apple | Ластик-сердечко / Heart eraser | Пятёрка со звездой / Gold-star homework | Мелки / Crayons | Хомяк / Class hamster | Ланчбокс / Lunchbox |
| Пляж | Ракушка / Seashell | Морская звезда / Starfish | Краб / Crab | Ведёрко / Sand bucket | Мяч / Beach ball | Письмо в бутылке / Message bottle |
| Зима | Пингвин / Penguin | Какао / Hot cocoa | Санки / Sled | Морковка / Carrot nose | Снежный шар / Snow globe | Конёк / Ice skate |

---

## 48. Значки альбома и секретов
Приложить: `0_main.webp`, `34_small_icons.webp`. Сохранить как `art-inbox/48_album_icons.webp`. Порядок важен.
```
Exactly in the style of the attached images, the same outline and size as the attached icons. Six small interface icons in two rows of three on a solid flat bright green background #00ff00, each alone and centered with space around it, no circles or frames around them, no text. Top row: 1) a thick closed scrapbook album with a red cover, a big pink heart on the front and three colorful stickers peeking out of the pages; 2) a small purple book with a big yellow question mark on the cover and a tiny golden lock; 3) a magnifying glass with a wooden handle and a shine on the glass. Bottom row: 4) a round golden rosette badge with a big star in the middle and two short ribbons below; 5) two short strips of semi-transparent beige sticky tape crossed in an X; 6) a small blank card of lined notebook paper with a big blue hand-drawn question mark. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, bold simple shapes readable at a small size.
```
Имена в игре: `ui_album`, `ui_secrets`, `ui_magnifier`, `stamp_complete`, `sticker_tape`, `secret_unknown`.

---

## 49a. Книга секретов, лист 1 (секреты 1–6)
Приложить: `0_main.webp`, `1_papa.webp`, `6_personas.webp`. Сохранить как `art-inbox/49a_secrets_1.webp`. Порядок важен.
```
Exactly in the style of the attached images; the dad is the bald dad with stubble, a red t-shirt and jeans from the attached picture, the kids are the kids from the attached picture. Six small funny comic pictures in two rows of three, each inside its own hand-drawn rounded square frame on warm cream paper, the frames on a solid flat bright green background #00ff00, no speech bubbles and no text except the letters Zzz in picture 1. Top row: 1) the dad walking with a huge sleepy yawn, eyes half closed, a small cloud with Zzz above his head; 2) a kid spinning round and round, swirl lines around the body, little stars and spirals circling the head, a goofy dizzy smile; 3) two kids hugging the dad from both sides at once, the dad surprised with spiral eyes, pink hearts bursting above. Bottom row: 4) the dad with big heart-shaped eyes and very red cheeks, two pink kiss marks flying at him; 5) the dad lying on his back with stars around his head, a banana peel and a watermelon slice on the ground next to him; 6) a kid leaping out of the door of a messy little dad's house, a sweat drop flying off, a relieved happy face. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, funny and warm, never scary.
```

## 49b. Книга секретов, лист 2 (секреты 7–12)
Приложить: `0_main.webp`, `49a_secrets_1.webp`, `6_personas.webp`. Сохранить как `art-inbox/49b_secrets_2.webp`. Порядок важен.
```
Exactly in the style of the attached images, the same frames, size and paper as the attached comic pictures; the dad is the bald dad with stubble, a red t-shirt and jeans. Six small funny comic pictures in two rows of three, each inside its own hand-drawn rounded square frame on warm cream paper, the frames on a solid flat bright green background #00ff00, no speech bubbles and no text. Top row: 7) a kid in rain boots stomping through a puddle in a park, big blue splashes all around; 8) a black-and-white football flying into a goal net with motion lines, colorful confetti in the air; 9) a happy kid licking a big ice-cream cone next to a small cute ice-cream truck in a city street. Bottom row: 10) a kid standing perfectly still like a statue with arms out, a golden school bell ringing with motion lines in the corner, little sparkles around the kid; 11) a kid riding a tiny surfboard on a small curling blue wave on a sandy beach; 12) the dad shivering with a big round cap of snow on his bald head, snowballs flying, little snowflakes. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading, funny and warm, never scary.
```
Имена в игре: `secret_sleepy`, `secret_dizzy`, `secret_grouphug`, `secret_doublekiss`, `secret_banana2`, `secret_closecall`, `secret_puddles`, `secret_goal`, `secret_icecream`, `secret_statues`, `secret_surf`, `secret_snowdad`.

---

## 50. Аксессуары детей
Приложить: `0_main.webp`, `23_wardrobe.webp`. Сохранить как `art-inbox/50_extras_kids.webp`. Порядок важен; цвета потом повторят 3D-вещи.
```
Exactly in the style of the attached images, the same size and outline as the clothes on the attached sheet. A catalogue sheet of eight kids' fun accessories on a solid flat bright green background #00ff00, in two rows of four, each alone and centered with space around it, nobody wearing them, no text. Top row: 1) pink sunglasses with star-shaped frames; 2) face paint: two short green stripes and two short white stripes side by side, like marks painted on cheeks, with a small paint stick; 3) a curly brown fake moustache; 4) funny novelty glasses: round black frames with a big pink nose and bushy eyebrows attached. Bottom row: 5) a blue swimming snorkel mask with a yellow breathing tube; 6) a long knitted winter scarf with red and white stripes and little tassels; 7) a round red clown nose; 8) a tiny pink cupcake with cream and a cherry on top, on a little hair clip. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading.
```
Имена в игре: `extra_starshades`, `extra_facepaint`, `extra_moustache`, `extra_noseglasses`, `extra_snorkel`, `extra_scarf`, `extra_clownnose`, `extra_cupcakehat`.

## 51. Аксессуары папы
Приложить: `0_main.webp`, `23_wardrobe.webp`, `1_papa.webp`. Сохранить как `art-inbox/51_extras_dad.webp`. Порядок важен.
```
Exactly in the style of the attached images, the same outline as the clothes on the attached sheet, sized for a grown-up head. A catalogue sheet of eight funny accessories for a dad on a solid flat bright green background #00ff00, in two rows of four, each alone and centered with space around it, nobody wearing them, no text. Top row: 1) a cone-shaped party hat with colorful polka dots and a pompom on top; 2) a red and white terry sports sweatband for the head; 3) a tall puffy white chef's hat; 4) a black graduation cap with a flat square top and a yellow tassel. Bottom row: 5) a necklace of big pink, yellow and white flowers; 6) fluffy blue earmuffs on a band; 7) a row of five pink plastic hair curlers; 8) a crown made of a big pink cupcake with cream, a cherry on top and little golden crown points around it. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading.
```
Имена в игре: `dadextra_partyhat`, `dadextra_sweatband`, `dadextra_chefhat`, `dadextra_gradcap`, `dadextra_lei`, `dadextra_earmuffs`, `dadextra_curlers`, `dadextra_cupcakecrown`.

---

## 52. Страница альбома (фон)
Приложить: `0_main.webp`, `52_album_page.webp` (первая версия, как образец). Сохранить как `art-inbox/52_album_page.webp`. Строго 16:9 (1920×1080 или 1600×900). Если в Gemini есть выбор формата — поставить 16:9.
```
A wide landscape image in 16:9 aspect ratio, 1920x1080, exactly in the style of the attached images; keep the paper, doodles and tape of the attached album page, only make it wide. An open scrapbook sticker album seen from straight above, filling the whole wide frame edge to edge with no background around it: two cream paper pages side by side with a soft fold exactly in the middle, faint blue notebook lines, a thin red margin line on the left page, small blue pen doodles only near the outer edges and corners (little hearts, stars, spirals, one tiny pink cupcake), the middle of both pages left empty and clean for stickers, short pieces of beige tape at the four outer corners. Only these words may appear, small, in blue pen near the edges: love, friendship, cupcakes, dad, mom. Children's notebook doodle style, flat colors, almost no shading.
```

## 53. Примерка (образец для 3D, в игру не идёт)
Приложить: `0_main.webp`, `1_papa.webp`, `50_extras_kids.webp`, `51_extras_dad.webp`. Сохранить как `art-inbox/53_extras_tryon.webp`.
```
Exactly in the style of the attached images. A character sheet on a solid flat bright green background #00ff00, no text: top row, the bald dad with stubble, red t-shirt and jeans from the attached picture shown four times from the front, each time wearing one accessory from the attached dad accessories sheet: the party hat, the chef's hat, the earmuffs, the cupcake crown; bottom row, one kid shown four times from the front wearing the star sunglasses, the funny moustache, the snorkel mask, the striped scarf. Friendly happy faces. Children's notebook doodle style, like a kid drawing with felt-tip markers, bold black marker outlines with slightly wobbly lines, flat bright marker colors with visible strokes, almost no shading.
```
