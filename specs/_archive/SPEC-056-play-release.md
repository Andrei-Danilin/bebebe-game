# SPEC-056 — Google Play release: privacy policy, store listing, Play Console answers, upload pipeline, closed test

Status: done (merged by "Merge SPEC-056", see git log)
Complexity: M
Branch: SPEC-056-play-release
Decided by:
- **Andrei (2026-11-23):** a kids' game (Families program on Google Play).
- **Andrei (2026-11-29):** Google Play first.
- **Andrei:** the decisions listed under "Decisions needed". The run stops at step 1 if they are missing.
- Texts and tools: Claude (spec author). Not a lawyer: the privacy texts are checked once by someone who knows kids' privacy (publishing plan, question 5).

## Description
Everything the store needs besides the app itself:
- the privacy policy on the website and in the app;
- the store texts and pictures in four languages;
- the exact answers for Play Console's forms (target audience, Data safety, content rating, ads, app access);
- an upload pipeline from CI to Play's test tracks;
- the plan for the 14-day closed test with at least 12 testers.

## Context
- **Testing rule:** personal developer accounts created after November 13, 2023 must run a closed test with **at least 12 testers opted in continuously for 14 days** before applying for production. Organization accounts are exempt.
- **Target SDK:** from August 31, 2026, apps must target Android 16 (API 36) — SPEC-054 does.
- **Data in the game** (release review, Appendix A):
  - saves stay on the device;
  - online sends picked names (list indices), looks, gear and inputs to our Worker for the session only;
  - the Worker logs counts only, no IPs, names or tokens;
  - the purchase token is checked once (SPEC-055);
  - no ads, no analytics, no accounts.
- `docs/server-privacy.md` (SPEC-014), D-1 (softer wording) is already in the game.

## Decisions made (Andrei, 2026-11-29)
- **A personal developer account** (not an organization), on a **separate Google account** made only for Play Console and the Google Cloud project, with 2-step verification and a passkey. His own account and a backup person are invited as users.
- **Credits (D-9):**
  - the idea and the story are by **Kostya, Italo and Marco** (first names only), the game was made by **Andrei with Claude**;
  - the parents of Italo and Marco agree before release (Andrei asks them);
  - the texts are in AC 14.
- Known consequence: a personal account that sells in-app shows the developer's **full address** on Google Play (consumer law). Andrei decides before registering whether that is fine, or whether the first release goes out without the purchase.

## Decisions needed (from Andrei, before the run)
1. ~~**Developer name** shown in the store, and the **support email** (D-13)~~ — confirmed by Andrei 2026-12-03: publisher "BeBeBe Games", contact `support@bebebegames.com` (Cloudflare Email Routing, set up; `DEPLOY.PRIVACY` in `src/core/deploy.js`).
2. ~~**Who holds the keys** (D-6)~~ — Andrei 2026-12-17: the Play Console owner is the separate account "BeBeBe Games"; the upload keystore (`upload` alias, PKCS12, made 2026-12-17) and its password are in Andrei's password manager plus an offline copy, outside the repo; the four `ANDROID_UPLOAD_*` secrets are in the environment `play-upload` (deployments from `master` and `v*` tags only). **No backup person yet** — open until the production release.
3. ~~Kostya in the credits (D-9)~~ — decided above.
4. ~~**Countries** and the price~~ — Andrei 2026-12-17: all countries where Play is available (listing in en/es/pt/ru); the purchase USD 2.99 with Play's automatic local prices. The app "BeBeBe Atrapar" (`com.bebebegames.atrapar`, Game, Free, default en-US, Play App Signing accepted, automatic protection on) was created in Play Console on 2026-12-17.

## Acceptance criteria
### Privacy
1. **Privacy policy pages** (done in SPEC-086):
   - `privacy.html` on the site (served by SPEC-014's site Worker at `/privacy`; the URL is `https://atrapar.bebebegames.com/privacy`, SPEC-073), in en/es/pt/ru, plain and short, from the facts above (Appendix A + server privacy + SPEC-055), with the developer name, contact email and the date;
   - the same text in the grown-ups page's Privacy section (SPEC-025 AC 6d, `privacyTitle` / `privacyText`). The link from the app opens behind the parents' gate.
1a. **The privacy text tells the truth, and the game has it** (done in SPEC-086; Andrei, 2026-11-30, from the SPEC-057 review rows 2.12 and 6.18: the app has no privacy text, and `docs/server-privacy.md` says "we do not ask for your name" while the game has a name field).
   - **Fix the wording first, at the source.** `docs/server-privacy.md` and the new texts say what really happens:
     - the kids' names typed in the game stay **on this device only** and are never sent;
     - online, a kid is shown by a name made of two words from fixed lists;
     - the server keeps counts only: no IP, name, code or token in logs;
     - no accounts, no ads, no analytics;
     - the purchase is checked with Google and the token is not stored (SPEC-055);
     - the app checks our server for game updates and sends nothing about the kid or the device (SPEC-061).
   - **One source for all copies.** `privacyTitle` / `privacyText` in `src/i18n.js` (en, es, pt, ru) are the text. `privacy.html` is generated from them by the site build, so the page and the game cannot drift apart.
   - **In the game:** the grown-ups page (behind the parents' gate) has a Privacy section that shows the full text in the kid's language, scrollable, with the date and the contact email, plus the link to the web page.
   - **A facts table** in `docs/store/play-console.md`: every sentence of the text → the code or test that makes it true (e.g. "names stay on the device" → the test that no typed name is ever in a network message). The SPEC-056 AC 13 review checks the table against the code.
   - **Tests:**
     - the Privacy section opens only after the gate;
     - it shows the text in all four languages and fits at 640×360;
     - `privacy.html` equals the I18N text;
     - no sentence of the text says "we do not ask for your name".
2. **Terms are not needed** (done in SPEC-086: the privacy page is the only legal page). If Play asks for a website, use the site's home with a link to the privacy page.

### Play Console answers (`docs/store/play-console.md`, for Andrei to copy)
3. **Target audience and content:**
   - ages "6–8" and "9–12";
   - the Families program, Families policy points checked one by one (no ads, no third-party SDKs that collect data, the parental gate for purchases, links and Share, the privacy policy);
   - the app is not designed for younger children.
4. **Data safety** (done in SPEC-086: the draft answers and the facts table are in `docs/store/play-console.md`; the purchase row waits for SPEC-055): every question with the answer and why, for example:
   - "Does your app collect or share user data?" — the online session data is sent to our server for the game to work and processed ephemerally, so it is not "collected"; purchase information is processed for app functionality;
   - encrypted in transit: yes;
   - data deletion: nothing is kept.

   Claude marks every answer that a specialist should confirm.
5. **Content rating (IARC questionnaire):** the answers (cartoon slapstick, no violence beyond comic pushes, no fear, no user-to-user communication beyond fixed names, in-app purchase, no gambling) and the expected rating (Everyone / PEGI 3).
6. **Ads:** no ads. **App access:** no login needed. **News app:** no. **Government:** no.
7. **Store listing in four languages** (`docs/store/listing-{en,es,pt,ru}.md`):
   - the title "BeBeBe Atrapar" (≤ 30);
   - a short description ≤ 80 characters;
   - a full description ≤ 4000, matching what the game really has (worlds, tutorial, online with friends by code, no ads, one purchase, the Park free), with no claims Play forbids ("best", "#1", prices);
   - category Games → Casual, the tags;
   - written in the softer D-1 words;
   - a test checks the lengths.

### Pictures
8. **`npm run store:shots`** (Playwright) makes the screenshots in four languages:
   - phone 1920×1080 landscape (6–8 per language: home, a level in three worlds, the story, the map, the win screen, online lobby);
   - 7" and 10" tablet sets (1920×1200);
   - no debug overlays, no fake UI;
   - real gameplay states from seeds; text inside the shots in each language.
9. **The app icon** 512×512 PNG from `art/2_icon.webp`; the **feature graphic** 1024×500 from `art/27_banner.webp` once Andrei makes it (art brief prompt 27), with the title added by the script (no text in the art). Both in `store/` (committed).

### Upload pipeline
10. **`android.yml`** (SPEC-054) gets an upload job:
    - on a version tag, it uploads the signed AAB to Play's **internal** track (or **closed** with `-f track=closed`), with release notes in four languages from `store/notes/<version>/`;
    - it uses the Google Play Developer API with the service account (secret `GOOGLE_PLAY_SA`, shared with SPEC-055, with the "Release apps to testing tracks" permission);
    - production stays manual in Play Console.
11. **Runbook `docs/release-android.md`:**
    - the first upload by hand in Play Console, which enrols Play App Signing;
    - versioning;
    - a staged rollout (10 % → 50 % → 100 %);
    - halting a rollout;
    - rollback = a new build of the last good tag with a higher `versionCode`;
    - reading the pre-launch report and Android vitals;
    - the yearly target-SDK and Billing deadlines (SPEC-053's deadlines file).

### Closed test (Andrei with Claude's help)
12. **The tester plan** (`docs/store/closed-test.md`):
    - recruit **15–20** people (12 must stay the whole time): family, friends, colleagues with Android phones and Google accounts;
    - the opt-in link and a one-page "how to join" in Russian and Spanish;
    - a simple feedback form or chat;
    - a short reminder message for day 1, 5 and 10;
    - what to tell them to do (play a few levels on different days, try online with someone);
    - the production-access questions Play asks after the test, with draft answers from what was learned.

### Credits
14. **Credits in the game and the store** (Andrei, 2026-11-29):
    - a "Who made the game" block on the grown-ups page and on the thanks card at the end of the story;
    - one line in each store listing's full description ("thought up by three kids — Kostya, Italo and Marco");
    - the docs that name the creator (`docs/story.md`, `docs/game-design.md`, the README) say the same;
    - texts:

    | Key | en | es | pt | ru |
    |---|---|---|---|---|
    | `creditsTitle` | Who made the game | Quién hizo el juego | Quem fez o jogo | Кто сделал игру |
    | `creditsIdea` | Idea and story: Kostya, Italo and Marco | Idea e historia: Kostya, Italo y Marco | Ideia e história: Kostya, Italo e Marco | Идея и история: Костя, Итало и Марко |
    | `creditsMade` | Made by Andrei, with Claude | Hecho por Andrei, con Claude | Feito por Andrei, com Claude | Сделал Андрей вместе с Claude |

### Release gate before production
13. **Before applying for production** (Andrei, 2026-11-29: no public version without a safe, good-quality code):
    - run the release gate of SPEC-057 (`docs/process/release-gate.md`) again;
    - plus security-reviewer and code-reviewer passes (Opus) over `android/`, the billing plugin and `billing.js`, the Worker's `/verify` and the ticket, the privacy texts against what the code really does, and the merged Android manifest;
    - 0 open CRITICAL/HIGH;
    - the result goes to `docs/reviews/<date>-android-release.md`.

## Implementation steps
1. **Andrei:** the decisions above; Play Console account created and verified, with a payments profile; the app created in Play Console (name, default language English, Game, Free with in-app purchases); service account invited with release permissions (with SPEC-055's step); first AAB uploaded by hand to internal testing.
2. Privacy pages and the in-app section.
3. The Play Console answers docs; the listing texts and their length test.
4. Screenshots script; icon and feature graphic.
5. The upload job; the runbook.
6. The closed-test kit; reviews; merge.
