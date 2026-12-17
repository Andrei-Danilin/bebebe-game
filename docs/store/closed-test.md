# The closed test before production (SPEC-056 AC 12)

For Andrei. Google's rule for a personal developer account made after 13 November 2023: before applying for production, run a **closed test with at least 12 testers opted in continuously for 14 days**. This page is the plan, the texts to send, and draft answers for the questions Play asks afterwards. Claude wrote it from the spec; check the current rule in Play Console (Testing > Closed testing; the "Apply for production" card shows the count and the days) because Google changes the numbers now and then.

Parts in `<angle brackets>` are filled by Andrei when the test starts (the opt-in link, the chat or form address, the dates). Nothing here needs a code change.

## 1. The plan

| Step | What | When |
|---|---|---|
| 1 | The app's setup tasks in Play Console are done (`docs/store/play-console.md`), the first bundle is in internal testing and works (`docs/release-android.md`, "The first upload is by hand"). | before day 0 |
| 2 | Create the closed track's tester list (Testing > Closed testing > the default track "Alpha" > Testers > Create email list "closed-test"). Add **20** addresses: 12 must stay in, so every dropout up to 8 is covered. Google accounts only (a gmail or a Google Workspace address). | day -7 to -1 |
| 3 | Upload the bundle to the closed track: `gh workflow run android.yml --ref master -f track=closed`. Countries: all where Play is available (Andrei, 2026-12-17). Copy the **opt-in link** from the track's Testers tab. | day 0 |
| 4 | Send the join page (section 3) with the opt-in link to everyone. **The 14 days start when a tester has joined**, so chase the late ones the same day. The counter needs 12 people opted in at the same time for 14 days in a row: one person who leaves restarts nothing as long as 12 stay, but check the number every few days (Tests tab). | day 0 |
| 5 | Reminders (section 4) on day 1, day 5 and day 10. | day 1, 5, 10 |
| 6 | Read the feedback, fix what is broken (a normal spec; a new build goes to the same track with the job), note what changed (section 6). | all 14 days |
| 7 | Day 14 or later, with 12 or more still in: "Apply for production" (Play asks the questions of section 7). Google answers in about a week (sometimes longer). | day 14+ |

- **Do not publish a new build in the last days that makes people leave**: a changed build updates by itself for testers who stay opted in. Fixes are fine; the number to protect is "12 people opted in".
- **Who to ask** (15–20 people, Android phones, a Google account on the phone): family, the kids' friends' parents, colleagues, the people who already tried the web version. Ask two or three who have a **tablet**, and some who speak Spanish and some Portuguese: the game is in four languages and the Play listing too. Children play on a parent's phone, so the person who joins is the parent.
- **Say plainly what it costs them**: install a free app, play a bit on several days, answer a few questions; nothing is charged and nothing is shared. The game has no accounts and no ads.
- **The test is also the real test**: the kids, the phones and the Wi-Fi at home are the pre-launch check no robot does. Ask for two things in particular: play **online with someone** (a code from one phone typed on another), and play **offline** (aeroplane mode) once.

## 2. What testers should do (the short version)

1. Join with the link and install the app from Google Play (a "test" label is normal).
2. On **three different days** play a few levels. A child can play; a parent joins and watches.
3. Once play **online with someone else in the test**: one makes a room and shares the code, the other types it.
4. Once switch the phone to **aeroplane mode** and play a level.
5. Tell us: what was fun, what was confusing, anything that broke, the phone model, and how old the player is.
6. **Please do not leave the test (do not uninstall the app from Google Play's test page) before day 14**: the count of people who stay is what Google checks. After day 14 do whatever you like.

## 3. The join page (one page; send it as it is, with the link filled in)

### Русский

> **BeBeBe Atrapar — помогите нам проверить игру перед выходом в Google Play**
>
> Это игра, которую Андрей делает со своими детьми по их сценарию и рисункам: маленькие обнимают Большого сзади, а он, если заметит, толкает. Без рекламы, без аккаунтов, без покупок внутри теста.
>
> Чтобы выпустить игру в Google Play, нам нужно, чтобы **не меньше 12 человек 14 дней подряд** были в закрытом тесте. Вы нам очень помогаете, если просто остаётесь в нём и иногда играете.
>
> **Как присоединиться (3 минуты):**
> 1. Нужен телефон или планшет на Android и аккаунт Google на нём (ваш gmail).
> 2. Сначала скажите нам свой gmail-адрес, мы добавим вас в список. <куда написать>
> 3. Откройте на телефоне ссылку: <ссылка для участия в тесте> и нажмите «Стать тестером» (Become a tester).
> 4. Нажмите «Скачать в Google Play» и установите игру. Рядом с названием может быть пометка «тест» — так и должно быть.
>
> **Что делать:** поиграйте несколько уровней в три разных дня. Один раз сыграйте онлайн с кем-то из тестеров (один делает комнату и говорит код из 5 букв, второй вводит его). Один раз сыграйте без интернета (режим «в самолёте»).
>
> **Пожалуйста, не выходите из теста и не удаляйте игру раньше, чем через 14 дней** — Google считает, сколько человек остались.
>
> **Рассказать, как прошло:** что понравилось, что непонятно, что сломалось, какая модель телефона и сколько лет играющему. Напишите сюда: <чат или форма>. Любое «не работает» — самое ценное, что вы можете прислать.
>
> Спасибо! Играть будут дети, и они уже ждут отзывов.

### Español

> **BeBeBe Atrapar — ayudanos a probar el juego antes de que salga en Google Play**
>
> Es un juego que Andrei hace con sus hijos, a partir de su guion y sus dibujos: los chiquitos abrazan por detrás al Grandote y, si los ve, los empuja. Sin publicidad, sin cuentas y sin compras dentro de la prueba.
>
> Para publicarlo en Google Play necesitamos que **al menos 12 personas estén 14 días seguidos** en una prueba cerrada. Nos ayudás un montón con solo quedarte en la prueba y jugar de vez en cuando.
>
> **Cómo sumarte (3 minutos):**
> 1. Tenés que tener un celular o una tablet Android con una cuenta de Google (tu gmail).
> 2. Primero pasanos tu dirección de gmail para agregarte a la lista. <dónde escribir>
> 3. Abrí en el celular este enlace: <enlace para unirse a la prueba> y tocá «Hacerme tester» (Become a tester).
> 4. Tocá «Descargar en Google Play» e instalá el juego. Puede decir «prueba» al lado del nombre: es normal.
>
> **Qué hacer:** jugá unos niveles en tres días distintos. Una vez jugá online con otro de los testers (uno crea la sala y dice el código de 5 letras, el otro lo escribe). Una vez jugá sin internet (modo avión).
>
> **Por favor no salgas de la prueba ni borres el juego antes de que pasen 14 días**: Google cuenta cuántas personas se quedan.
>
> **Contanos cómo te fue:** qué te gustó, qué no se entendió, qué se rompió, qué modelo de celular tenés y qué edad tiene quien juega. Escribinos acá: <chat o formulario>. Todo «no anda» es lo más valioso que nos podés mandar.
>
> ¡Gracias! Los que juegan son los chicos, y están esperando las opiniones.

(A Portuguese copy, if some testers ask for it: the Spanish one with the usual changes. The listing and the game are in Portuguese already; only this page is in two languages, as the plan said.)

## 4. Reminders (short; chat or e-mail)

- **Day 1** — ru: «Привет! Сегодня первый день теста BeBeBe Atrapar. Если вы ещё не присоединились — ссылка: <ссылка>. Если присоединились — поиграйте пару уровней и не удаляйте игру 14 дней. Спасибо!» · es: «¡Hola! Hoy empieza la prueba de BeBeBe Atrapar. Si todavía no te sumaste, el enlace es <enlace>. Si ya lo hiciste, jugá un par de niveles y no borres el juego durante 14 días. ¡Gracias!»
- **Day 5** — ru: «Прошло 5 дней. Поиграйте ещё раз и, если получится, один раз онлайн с кем-то из тестеров (код комнаты из 5 букв). Что понравилось, что сломалось? <чат или форма>» · es: «Pasaron 5 días. Jugá otra vez y, si podés, una vez online con otro tester (código de sala de 5 letras). ¿Qué te gustó y qué se rompió? <chat o formulario>»
- **Day 10** — ru: «Осталось 4 дня. Пожалуйста, не выходите из теста и не удаляйте игру до конца. Один раз сыграйте без интернета (режим «в самолёте»). Спасибо, вы нам очень помогаете!» · es: «Faltan 4 días. Por favor no salgas de la prueba ni borres el juego hasta el final. Una vez jugá sin internet (modo avión). ¡Gracias, nos ayudás un montón!»
- **Day 14** — thank everyone and say they can stay or leave; tell them when the game is in the store.

## 5. The feedback channel

One place only, so nothing is lost: a **chat group** of the testers (Telegram or WhatsApp) for quick questions, plus a **short form** (Google Forms) for the structured answers. Questions for the form, all optional but the first: (1) the phone or tablet model and Android version, (2) the player's age, (3) what was fun, (4) what was confusing or too hard, (5) anything that broke or froze, (6) did online play work (with whom, on which network), (7) did it work without internet, (8) anything else. The form's address and the chat's invite go into the join page and the reminders. **The form asks for no names and no e-mail** of the children; a parent's reply is enough. Keep the answers in a private place and delete them after production access is granted (nothing about it goes into the repository).

What Andrei does with a report: a crash or a freeze is a spec at once (or a hotfix by the train, `docs/release.md`); a "too hard" or "I did not understand" goes to the kids first (their rules are the product, `docs/game-design.md`) and then to `specs/BACKLOG.md`; a request for something new goes to the backlog.

## 6. Notes to keep during the test

A table to fill in while it runs, because Play's questions (section 7) ask for exactly this:

| Day | Testers opted in | Builds uploaded (version) | Reports received | What was fixed |
|---|---|---|---|---|
| 0 | `<n>` | `<version>` | | |
| 5 | | | | |
| 10 | | | | |
| 14 | | | | |

## 7. After 14 days: the questions Play asks (draft answers)

Play's "Apply for production" form asks three groups of questions. The drafts below are what is true of this app today; **replace the `<…>` parts with what really happened** and keep every sentence honest (a testers' count or a fix that did not happen must not be written). Claude is not a lawyer: Play's wording changes, so read each question first.

**About the closed test**

- *How did you find your testers?* — "We asked family, friends and colleagues who have Android phones, `<n>` people in `<n>` countries, by message. The testers are parents who play with their children, using phones and `<n>` tablets of different brands."
- *How engaged were your testers during the test?* — "`<n>` of `<n>` stayed opted in for the whole 14 days. They played on `<n>` different days on average, `<n>` of them tried online rooms with each other and `<n>` played in aeroplane mode. We received `<n>` reports through a chat and a form."
- *Summarise the feedback you received.* — "`<the three or four main things people said, in plain words, for example: the controls were clear on phones, one phone model showed the home screen text too small, online play found a friend by code in seconds, the kids asked for more worlds>`."

**About the app**

- *Who is the app for, and what does it do?* — "BeBeBe Atrapar is a top-down 3D arcade game made with children, for children aged 6 to 12 and their families: a team of Little Ones sneaks up behind the Big One to hug him; if he sees them, he pushes and they are helped by friends. There are six worlds of 20 levels, one to two players on one device plus friendly bots, and online rooms for up to five children with a five-letter code. It has no ads, no accounts and no chat; it is designed for families (Designed for Families programme)."
- *How will it be useful to users? What is its value?* — "It is a cooperative, calm, funny game that families play together: no violence, no timers that push to buy, and nothing is sold to children. The first world is free; the whole game is one purchase made by a parent."
- *Estimate of installs in the first year* — `<a modest number: Andrei decides; the app is new, shared by word of mouth with families; for example 1,000 to 5,000>`.

**About production readiness**

- *What changes did you make from the test?* — "`<what was fixed: the list of the table in section 6, in plain words>`."
- *How did you decide the app is ready for production?* — "After `<n>` days with `<n>` testers there were no crashes reported on `<n>` devices, the pre-launch report is clean (`<state>`), Android vitals show a crash rate of `<n> %`, and the bundle's own update and rollback were checked on an emulator on every build."
- *Policy and data questions* are already answered in `docs/store/play-console.md` (Data safety, target audience, ads, app access, content rating, privacy policy `https://atrapar.bebebegames.com/privacy`): copy from there, never write a second version.

## 8. After production access

Play can take days to answer; if it says no, it names what to fix: fix it and run another round (the 14 days start again only when Play asks for it). When it says yes: the staged rollout of `docs/release-android.md` ("Production: a staged rollout"), 10 % first. Thank the testers by message, tell them they can leave the test, and tell them the game is in the store.
