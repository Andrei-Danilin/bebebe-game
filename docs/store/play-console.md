# Google Play Console answers: Data safety (draft) and the privacy policy's facts table

SPEC-086 (sections 1–3) and SPEC-056 (sections 4–7). For Andrei to copy into Play Console: Data safety (1), the privacy policy's facts (2), the specialist's list (3), target audience and content (4), content rating (5), ads, app access and the other declarations (6), and the purchase (7, waits for SPEC-055). The store texts are `docs/store/listing-<lang>.md`, the pictures come from `npm run store:shots` and `npm run store:assets`, the closed test is `docs/store/closed-test.md`, the upload and rollout is `docs/release-android.md`. Written from the code of the day it was written, by Claude, who is not a lawyer: every answer marked **to confirm** is one a specialist in children's privacy should check before it is typed into the form (SPEC-056: one check by someone who knows kids' privacy). The purchase (SPEC-055) is not built: when it is, add its row here, its sentence to `privacyText`, and re-answer "Financial info / Purchase history".

**The policy URL for the listing and the form:** `https://atrapar.bebebegames.com/privacy` (the page of `scripts/privacy.js`; the same text, in the game's language, is behind the parents' gate: Settings, For grown-ups, Privacy). Publisher "BeBeBe Games", contact `support@bebebegames.com` (`src/core/deploy.js` `DEPLOY.PRIVACY`): both **confirmed by Andrei on 2026-12-03** (D-13), and the mailbox exists (Cloudflare Email Routing, set up by Andrei); they are not among the answers to confirm below.

Shorthand: "ephemeral" is Google's word for data that is only processed in memory or kept no longer than needed to serve the request. Our room data lives in a Durable Object's storage until the room closes (at most 15 minutes after the last action, `CFG.ONLINE.IDLE_ROOM_TTL`), then is deleted; whether that counts as ephemeral is the first thing to confirm.

## 1. Data safety form, question by question

| Form question | Draft answer | Why, and what makes it true |
|---|---|---|
| Does your app collect or share any of the required user data types? | **Yes** (conservative; **to confirm**: "No" is defensible if the room's few choices count as ephemeral, but a wrong "No" is worse than a careful "Yes") | Online play sends a few choices to our server (rows below). Everything else stays on the device. `docs/server-privacy.md` "What the client sends"; `tests/online/ops.test.mjs` |
| Is all of the user data collected by your app encrypted in transit? | **Yes** | The game talks to our site over `https://` and to the online server over `wss://` / `https://` only: `src/core/deploy.js` `SERVERS`; the Content Security Policy allows no other host (`tests/csp.spec.js`, `tests/offline.spec.js` "the shipped files name no other host") |
| Do you provide a way for users to request that their data be deleted? | **Yes**, and say how: nothing is kept on our server after the room closes; everything on the device is erased by the family (Settings, For grown-ups, Erase all); a request can also go to the contact address. **To confirm** how Play wants an "ephemeral only" app to answer | `docs/server-privacy.md` "What the server keeps"; `src/client/ui/grownups.js` `askErase`; `tests/grownups.spec.js` "erase all data" |
| Data types: Personal info (name, e-mail, user IDs, address, phone, race, politics, sexual orientation, other) | **None** | No account, no e-mail, no typed text is sent. The online name is two list indices (`online/src/protocol.js`: a typed name is a refused message; `tests/online/ops.test.mjs`). The session token is random per visit, not a user ID (see the identifiers row) |
| Financial info, Health and fitness, Messages, Photos and videos, Audio files, Files and docs, Calendar, Contacts | **None** | The app asks for no such permission: `INTERNET` and the update plugin's network-state and wake-lock only (`tests/core/app-android.test.mjs` AC 11). No chat, no free text between players (`online/src/protocol.js`) |
| Location (approximate, precise) | **None** | No location permission, no location API in `src/`. The internet address is read by the Worker only to name a rate-limit object by a salted daily hash and is never stored or logged (`docs/server-privacy.md` "Limiter"; `tests/online/ops.test.mjs`). **To confirm** that this is not "approximate location" |
| Web browsing, Installed apps, Search history | **None** | Nothing in `src/` reads them |
| **App activity**: "Other user-generated content" and "App interactions" | **Collected: yes. Shared: no. Processed ephemerally: yes (to confirm). Required: no (only when a child opens online play). Purpose: App functionality** | What the room holds: the picked name (two indices), the outfit and up to two worn accessory ids (so it can show that a page of the album or 4, 8 or 12 secrets were completed), the items, gear counts and upgrade levels taken to the level, free or full, the levels opened and the chosen one, the owner's map of levels opened and won with their stars (`setProgress`), the owner's coin share, results held for every kid until his device confirms them (SPEC-113), hashes of removed kids, the held buttons of a level (in memory only), the ids of the hidden stickers the device owns. `docs/server-privacy.md`; `online/src/protocol.js`; `tests/online/finds.test.mjs`, `tests/online/extras.test.mjs`. **To confirm** which of Play's categories fits (the draft uses "Other user-generated content" for the picked name and outfit and "App interactions" for the choices and presses) |
| App info and performance (crash logs, diagnostics, other performance data) | **None** | The error log never leaves the device (`src/client/errors.js`; `tests/errors.spec.js`). The server counts rooms, players and refusals with no personal information (`online/src/stats.js`, `docs/server-privacy.md` "Stats"). **To confirm** that anonymous server-side counts need no disclosure |
| Device or other IDs | **None** | No advertising ID, install ID or device ID is read or sent (`tests/online/protocol.test.mjs`: the hello's fields). The room's session token is a random value per visit, kept by the server only as a SHA-256 (`online/src/room.js`; `tests/online/ops.test.mjs` "rejoin with the token"). The update plugin's own on-device id is never sent (`capacitor.config.json`: `statsUrl`, `channelUrl`, `updateUrl` empty; `tests/core/app-updater-config.test.mjs`). **To confirm** that a per-visit session token is not a "device or other ID" |
| Is any of the collected data shared with third parties? | **No** | Cloudflare runs the site and server for us as a service provider (processor), which Play does not count as sharing. No ads, analytics or third-party SDK: `package.json` Capacitor plugins only (`@capacitor/app`, `preferences`, `splash-screen`, `@capgo/capacitor-updater` with its cloud addresses empty); `tests/offline.spec.js`. **To confirm** the service-provider wording |
| Independent security review? | **No** | Nothing has been done by an outside reviewer; our own reviews are `docs/reviews/2026-12-prerelease.md` and `docs/security/threat-model.md` |
| Does the app follow the Families Policy (designed for children)? | **Yes** | Points below |

### The Families policy points the text covers

- A privacy policy is on the listing and in the app: the page above; the in-app card is behind the parents' gate and shows the web address as plain text, with no link out (`src/client/ui/grownups.js` `showPrivacy`; `tests/grownups.spec.js`).
- No ads, no analytics, no tracking, no cookies, nothing from other companies on screen: `privacyText` "never.1"; `tests/offline.spec.js`.
- No account, no chat or free text between children, no friend lists, private rooms by code: "never.2"; `online/src/protocol.js`.
- Nothing a child types leaves the device: "never.2", "device.1"; `tests/online/ops.test.mjs`.
- The parents' gate guards everything for adults (the grown-ups screen, erase, the Privacy card): `tests/grownups.spec.js` "every adult action calls the gate". Links out and Share (SPEC-056's other points) are not in this spec.

## 2. Facts table: every paragraph of the policy and what makes it true

`privacyText` in `src/i18n.js` is the one text; `tests/core/privacy.test.mjs` fails when a paragraph `<section id>.<number>` has no row here or a row names a file that does not exist. Paragraph numbers count from 1 in each section.

| Paragraph | The claim | The code or the test behind it |
|---|---|---|
| `summary.1` | The publisher makes the game; the page says what it keeps, sends and who runs the online parts | `src/core/deploy.js` `DEPLOY.PRIVACY`; `src/i18n.js` `privacyDoc`; `tests/core/privacy.test.mjs` |
| `summary.2` | The game runs on the device and talks only to our own site and online server (online play, the version check); no account, ads, analytics or tracking | `tests/offline.spec.js` (no other host in the shipped files, the request audit blocks every other host); `tests/csp.spec.js`; `src/client/online/net.js`; `src/client/update.js` |
| `device.1` | Progress, typed names, language and settings are saved on the device (browser storage, or the app's storage on Android) and are not received by us, except the few things listed under Playing online (`online.1`) | `src/client/save.js`, `src/client/storage.js` (the only code that touches storage), `src/client/names.js`; `tests/saves.spec.js`, `tests/names.spec.js`; `tests/core/native-storage.test.mjs` |
| `device.2` | A few safety copies of the save and a short error list stay on the device; the list holds no names and is never sent | `src/client/save.js` (the `-backup`, `-session` copies); `src/client/errors.js` (message, stack head, version, mode, level; never names or saves); `tests/errors.spec.js` |
| `device.3` | On Android the phone's backup may copy the save, with its names, into the family's Google account; we never receive it | `android/app/src/main/AndroidManifest.xml` (`allowBackup`), `android/app/src/main/res/xml/backup_rules.xml`, `android/app/src/main/res/xml/data_extraction_rules.xml`; `tests/core/app-android.test.mjs` |
| `device.4` | A move from the old address carries the save with its typed names in the `#move=` fragment, which a browser never sends to a server | `scripts/farewell/page.html` (`KEPT` lists `names`), `src/client/move.js`; `tests/move.spec.js`. Names are kept in the move on purpose: it is the kids' progress |
| `online.1` | What the room keeps (picked name, outfit and up to two accessories, items, gear counts and upgrade levels, free or full, levels opened and chosen, the owner's coin share, held buttons, the sticker ids the device owns; from the owner the levels opened and won with their stars; held results of every kid until his device confirms them (SPEC-113); hashes of removed kids; the game version) and that it all goes with the room. The platform is always `web` on the wire, so the text does not name a device kind | `online/src/protocol.js` (`setProgress`, `setGear`), `online/src/room.js` (`lobby.held`, `lobby.banned`, `lobby.share`), `src/client/online/net.js` (`progressMsg`, `platform: "web"`), `src/core/progress-rules.js` (`mapOfProgress`); `docs/server-privacy.md` "What the client sends", "What the server keeps"; `tests/online/protocol.test.mjs`, `tests/online/finds.test.mjs`, `tests/online/extras.test.mjs`, `tests/online/gear.test.mjs` |
| `online.2` | A worn accessory shows that a page of the album or 4, 8 or 12 secrets were completed; the room never sees the rest of the save or the other accessories (what it does get of the progress is in `online.1`) | `docs/server-privacy.md`; `online/src/protocol.js` (one id per slot, only the worn one); `tests/online/extras.test.mjs` |
| `online.3` | A random per-visit code lets a child return to his place; the server stores only its hash, the code itself is held only by the child's client in memory | `online/src/room.js`; `docs/server-privacy.md` "What the server keeps"; `tests/online/ops.test.mjs` |
| `online.4` | The room is deleted 2 minutes after everybody left or 15 minutes after the last action, with everything it kept; nothing of a level is stored | `src/core/config.js` `EMPTY_ROOM_TTL` 120, `IDLE_ROOM_TTL` 900; `online/src/room.js` `closeRoom`; `tests/online/life.test.mjs`, `tests/online/share.test.mjs`; `docs/server-privacy.md` "Retention in short" |
| `online.5` | Abuse limits use a salted daily hash of the network address, never the address; forgotten about 30 minutes after the last room closes | `online/src/limiter.js`, `online/src/limits.js` (`LEASE_S` 1800); `tests/online/abuse.test.mjs`, `tests/online/ops.test.mjs`; `docs/server-privacy.md` "Limiter". The Room also keeps the creator's same daily hash until it closes (SPEC-072), which is the same code |
| `online.6` | Logs hold event names and numbers only; counts carry no personal information | `online/src/log.js`; `online/wrangler.toml` (production logs off, staging without invocation logs); `online/src/stats.js`; `tests/online/ops.test.mjs` "after a played room the log holds event names and numbers only" |
| `never.1` | No account, e-mail, location, photos, microphone or contacts; no ads, analytics, tracking or cookies; nothing from other companies on screen | `tests/core/app-android.test.mjs` (permissions); `tests/offline.spec.js`; `tests/csp.spec.js`; `docs/server-privacy.md` ("It sets no cookie"). **To confirm:** no automated test looks for cookies; the site is static assets with no script that sets one |
| `never.2` | A typed name never leaves the device (outside the move above); online names are picked from lists; no chat, free text or friend lists; rooms private by code | `online/src/protocol.js`; `tests/online/ops.test.mjs`; `tests/online/protocol.test.mjs`; `docs/game-design.md` |
| `provider.1` | Cloudflare runs the site and server as a service provider and sees the connections; we do not receive that | `docs/server-privacy.md` "Where it runs, and who processes it"; `wrangler.site.toml`; `online/wrangler.toml` |
| `provider.2` | A room runs in the Cloudflare location nearest to its maker, possibly in another country | `docs/server-privacy.md` "Where it runs, and who processes it" |
| `updates.1` | The Android app asks our site now and then for a newer game and downloads it; nothing that identifies the child or the phone | `src/client/app-update.js`, `capacitor.config.json` (`statsUrl`, `channelUrl`, `updateUrl` empty); `tests/core/app-update.test.mjs`, `tests/core/app-updater-config.test.mjs`; `docs/server-privacy.md` "The Android app's game updates" |
| `erase.1` | A grown-up erases the progress, the names and the settings on the device with For grown-ups, Erase all (a few non-personal markers stay, e.g. `native-save-moved`, so an erased save is never brought back); uninstalling or clearing the browser does it too | `src/client/ui/grownups.js` `askErase`, `src/client/save.js` `eraseAll`; `tests/grownups.spec.js` "erase all data: every bebebe-* key goes" |
| `erase.2` | A backup copy in the family's Google account is managed in Google's settings; nothing about a child stays on our server after a room closes | `android/app/src/main/res/xml/backup_rules.xml`; `docs/server-privacy.md` "What the server keeps" |
| `children.1` | Made for children and families; grown-ups decide what stays on the device; no personal information asked for | `src/client/ui/grownups.js` (the gate); `tests/grownups.spec.js`; `docs/server-privacy.md`. **To confirm** the wording "we do not knowingly collect" with a specialist |
| `changes.1` | The text changes in the same update as what the game keeps or sends; it carries its date | `src/core/deploy.js` `DEPLOY.PRIVACY.DATE`; `docs/server-privacy.md` "The privacy policy". The date is raised by hand with every change of the text (the spec's review checks it) |
| `contact.1` | The publisher and the contact address | `src/core/deploy.js` `DEPLOY.PRIVACY`; `tests/core/privacy.test.mjs` |

## 3. Answers to confirm with a specialist (the list in one place)

1. Is the room's storage (up to 15 minutes after the last action) "ephemeral processing" in Play's sense, or is the "collected" box ticked without it?
2. Which Play category fits the picked name, the outfit, the choices and the owner's map of levels won with stars ("Other user-generated content" or "App interactions")?
3. Is the per-visit session token (hash kept by the server) a "Device or other ID"? The draft says no.
4. Is a salted daily hash of the network address, kept at most 30 minutes after the last room, "approximate location" or a "device or other ID"? The draft says neither.
5. Does Cloudflare count as a service provider (so "shared: no")?
6. How should an app whose server keeps nothing after the room answer "Do you provide a way for users to request deletion"?
7. The sentence "we do not knowingly collect personal information from children", and the whole text against COPPA and GDPR-K, which this spec does not review (SPEC-056 keeps the one outside check).
8. Section 4: the Families answers (ages 6–8 and 9–12, the program, "not designed for younger children") and whether "Dad pushes you and you fall down" is accepted as mild cartoon violence for the Families program.
9. Section 5: the IARC answers (mild cartoon violence, users interact without chat) and the rating they give; the answer to "Digital purchases" once SPEC-055 is in.

## 4. Target audience and content (SPEC-056 AC 3)

Where: Play Console, Policy and programs, App content, Target audience and content. Everything here is **to confirm** with the same specialist as section 3 (Families is the strictest part of Play's policy), because a wrong answer here can get the app suspended.

| Form question | Draft answer | Why |
|---|---|---|
| Target age groups | **6–8** and **9–12**. Not "5 and under", not 13 and over | The game is designed by kids of that age; the rules need reading short sentences and a two-stick or touch pad. The app is **not designed for younger children** (say it in the answer to the next question if Play asks) |
| Does the app appeal to children (the store's "appeals to children" question) | **Yes** | Cartoon look, kids as characters. Because of this, and the ages above, the Families policy applies |
| Do you want the app in the Designed for Families program | **Yes** (**to confirm**: the program is optional but it is what Andrei decided on 2026-11-23, "a kids' game") | SPEC-056 "Decided by" |
| Is the app a "Teacher Approved" candidate | Not now | Can be requested later from the listing |
| Ads | **No ads** | Section 6 |

### The Families policy points, one by one

| Point of the policy | The app | What makes it true |
|---|---|---|
| Content suits children (no violence beyond cartoon, no fear, nothing scary) | Cartoon slapstick only: Dad "pushes" and a kid sits down until a friend helps (D-1, the softer words); nobody gets hurt in a way a child could find frightening; no blood, no death, no weapons | `docs/game-design.md` ("Слова правил мягче", D-1), `src/i18n.js` `rules`; hard rule 5 of `CLAUDE.md`. **To confirm** that "Dad pushes you and you fall down" is cartoon violence of the mild kind in IARC (section 5) |
| No ads at all | None | No ad SDK: `package.json` Capacitor plugins only; `tests/offline.spec.js` (no other host) |
| No third-party SDK that collects data | None. The four Capacitor plugins have no network use of their own: `@capacitor/app`, `preferences`, `splash-screen`, `@capgo/capacitor-updater` (its cloud addresses are empty, the game's own server is the only one it asks) | `capacitor.config.json`; `tests/core/app-updater-config.test.mjs`; section 1 "third parties" row |
| Only the permissions the game needs; no sensitive ones | `INTERNET`, `ACCESS_NETWORK_STATE`, `WAKE_LOCK` | `scripts/app-permissions.js`; `tests/core/app-android.test.mjs` AC 11 |
| No advertising ID, no personal data of children collected for ads or profiles | The app reads no advertising ID. It sends no personal data (section 1) | `tests/online/protocol.test.mjs` (the hello's fields) |
| A privacy policy, on the listing and in the app | `https://atrapar.bebebegames.com/privacy`; the same text behind the parents' gate (Settings, For grown-ups, Privacy) | SPEC-086; `tests/grownups.spec.js`; `tests/core/privacy.test.mjs` |
| A parental gate before anything that leaves the game or costs money | The gate (a multiplication in words, a wait after a wrong answer) guards the grown-ups screen (code, copies, reset, erase, Privacy), the **Share** of an online room's link (`parentGate(doShare)` in `src/client/ui/online.js`) and, when SPEC-055 is done, the purchase | `tests/grownups.spec.js` "every adult action calls the gate" (it also checks that the Share button of `src/client/ui/online.js` runs `parentGate(doShare)`). The game has **no link out** to a web page (the Privacy card shows the address as plain text) |
| No chat, no free text between players, no social features for children | Online rooms are private (a 5-letter code), names are two words from lists, no chat | `online/src/protocol.js`; section 1 |
| A purchase must not be pushed at children | Locked worlds show a 🎁 and "Ask a grown-up"; no price and no buy button outside the gate | `docs/game-design.md` "Для ребёнка" (SPEC-045); **to confirm** with SPEC-055's flow |
| Accurate store listing, no misleading claims, ratings suit the audience | `docs/store/listing-*.md`: no "best", no ranking, no price in the title or short text | `tests/core/listing.test.mjs` |
| Comply with COPPA, GDPR-K and the like | Nothing personal is kept; the text says so | **To confirm** (section 3, item 7) |

## 5. Content rating, IARC questionnaire (SPEC-056 AC 5)

Where: App content, Content rating. The email for the questionnaire is `support@bebebegames.com`. Category: **Game**. Answers (from Appendix B of `docs/reviews/release-readiness.md`, re-checked against the game of the day; **to confirm** by the specialist before sending):

| IARC question | Answer | Why |
|---|---|---|
| Violence: does the app contain violence (cartoon or fantasy)? | **Yes, mild cartoon / fantasy violence** | Dad pushes a kid, the kid falls with a comic "BAM!" and shake. The characters are human-like. No blood, no injury shown, nobody dies, no weapons, no realistic or prolonged violence; the rules text is the softer one (D-1) |
| Blood or gore | No | |
| Fear / horror | No | Nothing scary: hearts, steam from Dad's ears, a smile when he is kind again |
| Sexuality or nudity | No | Air kisses make Dad blush (a family joke, no sexual content) |
| Language | No | Nothing coarse (the stink lines over a bin are décor) |
| Controlled substances (drugs, alcohol, tobacco) | No | |
| Gambling or simulated gambling | **No** | Coins are earned by playing and spent on looks, kisses and upgrades; there is no chance-based reward for money; no loot boxes |
| Crude humour | No | |
| Users can interact or exchange content | **Yes, limited**: players can play together online in a private room by code; **no chat, no free text, no media sharing**, names from fixed lists | `online/src/protocol.js` |
| Users can share their location | No | |
| Shares personal information with third parties | No | Section 1 |
| Digital purchases | **Yes** (when the purchase of SPEC-055 is in the build; **No** until then) | One in-app product, "Full game" |
| Unrestricted internet access | No | The game has no browser and no link out (online rooms talk only to our server; the privacy address is plain text, not a link) |

**Expected rating:** IARC **Everyone** (ESRB E; PEGI 3; USK 0; ClassInd L / Livre; the "mild cartoon violence" descriptor may raise PEGI to 7 in some systems: a result of 7 is acceptable, the Families target ages 6–12 still fit). "Interactive elements": **Users Interact** (the online rooms) and **In-App Purchases**. If the result is higher than PEGI 7 or ESRB E10+, stop and tell Andrei: it changes the Families answers.

## 6. Ads, app access, and the other declarations (SPEC-056 AC 6)

| Declaration (App content) | Answer | Why |
|---|---|---|
| Ads | **No, the app does not contain ads** | No ad SDK, no ad network host; `tests/offline.spec.js` |
| App access | **All functionality is available without special access**: no login, no account, no code from us | The game starts on the home screen. (The online rooms need a code a friend gives, but they are not "restricted" access: a kid can create his own room) |
| News app | **No** | |
| Government app | **No** | |
| Financial features | **None** | |
| Health apps | **No health features** (the 🩹 rescue kit is a game item) | |
| COVID-19 contact tracing and status | **No** | |
| Advertising ID | **The app does not use an advertising ID** | No such permission, no SDK that reads it: `scripts/app-permissions.js` |
| Data safety | Section 1 | |
| Government or "regulated" categories, gambling, social casino | **No** | |
| Is the app a "Family" app with an education claim | **No** | Not claiming an educational purpose |
| Declared ratings and the questionnaire's email | `support@bebebegames.com` | `DEPLOY.PRIVACY` |
| Store listing contact: email | `support@bebebegames.com`; website: `https://atrapar.bebebegames.com/` (the home links to the privacy page); phone: none | Andrei, 2026-12-03 (D-13). Play shows a **developer address** for an account that sells in-app (see "Decisions made" of the spec) |

## 7. The purchase row, Data safety and the listing (waits for SPEC-055)

Not answered yet, on purpose. When SPEC-055 is built:

1. Re-answer in section 1 "Financial info / Purchase history" and the "Digital purchases" question of section 5.
2. Add the purchase sentence (the token is checked with Google once and not stored) to `privacyText` and its row to the facts table.
3. Set the in-app product `full_game` (USD 2.99 with Play's automatic local prices, Andrei 2026-12-17) in Play Console, and the listing's "contains in-app purchases" label follows by itself.
4. Re-run `tests/core/privacy.test.mjs`, and the SPEC-056 AC 13 review before production.
