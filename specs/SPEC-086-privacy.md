# SPEC-086 — The privacy policy in four languages (site and app), and draft answers for Play's Data safety form

Status: ready
Complexity: M
Branch: SPEC-086-privacy
Decided by:
- Andrei (2026-12-03, the run scope): a privacy page in four languages plus draft Data safety answers, now, ahead of the Play release (SPEC-056 stays parked until his Play account is ready).
- Andrei (2026-11-30, SPEC-056 AC 1a): the text tells the truth; one source for every copy; the in-app copy is behind the parents' gate.
- Andrei (D-13): the publisher name and the contact address. **Until he confirms, the run uses the recommended values below** (one place in the code, so changing them later is one line and a release): publisher "BeBeBe Games", contact `support@bebebegames.com` (a Cloudflare Email Routing address forwarding to the developer Google account; Andrei turns Email Routing on for the zone).
- Claude: the text (not a lawyer: SPEC-056 keeps the one check by someone who knows kids' privacy).

## Description
The game has no privacy policy yet, and Google Play needs one (a URL in the listing, and the Families program asks for it in the app too). After this spec:
- the site has `https://atrapar.bebebegames.com/privacy` with the policy in English, Spanish, Portuguese and Russian (a language switch at the top, the reader's language first), the date, the publisher and the contact address;
- the grown-ups screen (behind the parents' gate) has a Privacy button that shows the same text in the game's language, readable offline, with the address of the web page;
- `docs/store/play-console.md` holds draft answers for Play's Data safety form, each with its reason and the code or test that makes it true, and marks the answers a specialist should confirm.

## Goal
One text (in `src/i18n.js`), three copies that cannot drift apart (the page, the in-app section, the facts table's quotes); every sentence true of today's code; the store answers ready for Andrei to copy when his account is ready.

## Context
- SPEC-056 (parked) already designed this: AC 1, 1a, 2 (privacy) and AC 4 (Data safety). **This spec takes those ACs over**; the run edits `specs/SPEC-056-play-release.md` to say "done in SPEC-086" for them (and keeps its other ACs).
- Facts: `docs/server-privacy.md` (what the Room keeps and for how long; the draft policy text at "Text for the future privacy policy (D-13)"), the release review Appendix A (`docs/reviews/release-readiness.md`), and the BACKLOG rows:
  - SPEC-057 review 2.12 / 6.18: the game has a name field: names typed in the game stay on the device and are never sent; typed names also travel in the `#move=` link fragment of the farewell move (say so, or leave `names` out of the link: the run checks which is true today and says it);
  - SPEC-054: the save (with the typed names) goes into the family's own Google backup (Android Auto Backup); the developer never receives it;
  - SPEC-076 / SPEC-078: online the hello sends the sticker ids the device owns, and the look carries the worn accessory ids; the Room keeps them while the room is open;
  - SPEC-061: the app checks our server for game updates and sends nothing that identifies the kid or the device.
  - The purchase (SPEC-055) is not built yet: the text says nothing about it now; SPEC-055 adds its sentence.
- The grown-ups screen: `src/client/ui/grownups.js` / `ui/grownups-screen.js` (canvas, with DOM cards over it for the code, copies, log, questions: `.bb-card.page`), gated by `parentGate` / `askGate`.
- The site build: `SITE` in `scripts/site.js`; CSP generated (`npm run precache`, `npm run site` writes `_headers`; a page of its own needs its own policy: no script is the simplest); `tests/site.spec.js`. The service worker precaches what the installed app needs offline (`sw.js`): the in-app copy comes from `I18N`, so `privacy.html` itself need not be precached.

## Out of scope
The store listing texts, screenshots, content rating, the upload pipeline and the closed test (SPEC-056); the purchase sentence (SPEC-055); a legal review.

## Acceptance criteria
1. **The publisher and the contact are one setting.** `DEPLOY.PUBLISHER` / `DEPLOY.CONTACT` (or one `DEPLOY.PRIVACY` object) in `src/core/deploy.js`, with the values above; the texts take them as arguments. → test: `tests/core/` or `tests/i18n.spec.js` "the privacy text names the publisher and contact of deploy.js".
2. **The text, four languages, true.** `privacyTitle` and `privacyText` (paragraphs with short headings) in `src/i18n.js` for en, es (voseo), pt (pt-BR, você), ru, written from the facts in Context in the softer D-1 words: what stays on the device (progress, typed names, the save; the Android backup goes to the family's Google account, never to us), what the online room sees and for how long, the update check, what is never collected (no accounts, ads, analytics, cookies, location, typed names), Cloudflare as the service provider, how to erase everything ("Erase all data on this device" on the grown-ups screen), children, changes to the policy and the date, the contact. `docs/server-privacy.md`'s draft is corrected to match (no "we never ask for a name you type"). → tests: `tests/i18n.spec.js` (keys in all four languages), "no copy says we do not ask for your name".
3. **The web page.** `npm run site` writes `privacy.html` from the `I18N` text (all four languages on one page, a link row to switch, `<html lang>` per section or the reader's language first by a tiny inline script only if the generated CSP covers it; plain HTML with anchors is preferred), styled simply and readable on a phone; it is in `SITE` and served at `/privacy` and `/privacy.html` by the site Worker; the page has the same strict CSP family as the site (generated, never hand-edited). The app bundle may include it (harmless) or drop it; the run says which. → tests: `tests/site.spec.js` "privacy.html has the I18N text in four languages and opens at /privacy", `tests/csp.spec.js` (the page's policy).
4. **In the app.** The grown-ups screen has a Privacy button (all four languages, fits by the button rules: `fitButton` / role sizes, SPEC-074); it opens a DOM card (like the other grown-ups cards) with the text in the game's language, scrollable, with the date, the contact, the page's address as plain text (no link out of the app, Families policy) and a close button; it works offline. Only reachable after the gate (the grown-ups screen itself is gated). → tests: `tests/grownups.spec.js` "the Privacy card shows the text in four languages and scrolls at 640×360", "Privacy is behind the gate"; the grown-ups screen state with the card open goes into `tests/audit-screens.js` if the audit covers DOM cards, otherwise the canvas button only (CLAUDE.md: the audit covers the canvas, not the DOM cards).
5. **Data safety draft.** `docs/store/play-console.md` (new): the Data safety form question by question (data collected / shared, each data type Play lists that applies: e.g. "App activity / other user-generated content" for the online look and sticker ids, processed ephemerally; "App info and performance": none; "Device or other IDs": none), encrypted in transit (yes: `wss://`, `https://`), deletion (nothing is kept on a server beyond the room; erase on the device), the Families policy points this text covers; each answer with its reason and a pointer to the code or test that makes it true; answers to confirm with a specialist marked "to confirm". A facts table: every sentence of the policy → the code or test behind it. → test: `tests/core/` or a tooling test "every sentence key of privacyText has a row in the facts table" (if the text is split into keyed sentences; otherwise the review checks the table).
6. Docs: `docs/server-privacy.md` (corrected draft, pointer to the I18N text as the source), `docs/architecture.md` (the privacy page in the site build, the grown-ups card), `README.md` (a Privacy line), CHANGELOG ("A privacy policy in four languages, on the site and on the grown-ups screen"), SPEC-056 edited as in Context, BACKLOG: strike RR-52's policy part, SPEC-025 phase 2 AC 6d, SPEC-057 review MEDIUM (no privacy policy in the app), SPEC-054's Data safety row, SPEC-076's Data safety row (keep what SPEC-055 still needs).

## Implementation steps
1. AC 1–2: the setting and the text (en first, then es, pt, ru), the `server-privacy.md` correction.
2. AC 3: the page from the text in the site build, its CSP, the tests.
3. AC 4: the grown-ups button and card.
4. AC 5: `docs/store/play-console.md` and the facts table.
5. The review includes `security-reviewer` (the CSP and a new site page) and a pass of the text against the code.

## Numbers and texts
| key | value |
|---|---|
| `DEPLOY.PUBLISHER` | "BeBeBe Games" (Andrei to confirm) |
| `DEPLOY.CONTACT` | `support@bebebegames.com` (Andrei to confirm; Email Routing is his step) |
| `I18N.*.privacyTitle`, `privacyText`, the button label | en, es, pt, ru, written in the run |
