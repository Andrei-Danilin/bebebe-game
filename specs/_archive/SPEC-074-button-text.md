# SPEC-074 — One text size on buttons, padding from the painted paper, texts that fit; a screenshot sheet to check by eye

Status: done (merged by "Merge SPEC-074", see git log)
Blocked: start after SPEC-054 merges (both touch `ui/**`; no shared files expected, but one run at a time)
Complexity: M
Branch: SPEC-074-button-text
Decided by:
- **Andrei (2026-12-01), from screenshots on his iPhone** (the room lobby, the level picker, the grown-ups page):
  - "the buttons still don't keep their padding everywhere, although there is room everywhere"; "Change level", "Lock room" and "Invite friends" run to the painted edge;
  - "I want a more or less uniform text size on all buttons, not one that depends on the length of the text";
  - "**two-line labels almost always break the look — don't do that; rewrite the text instead**";
  - wants a way to re-check this himself.
- Claude: the role sizes, the visible-edge padding, the screenshot sheet.

## What we know (read from SPEC-054-android-app 08af3ca)

- **The size depends on the length because every label shrinks on its own.** `layoutRow` (`src/client/ui/btnlayout.js`) shrinks a row's labels together in 0.5 px steps down to `btnMin()` (`LOOK.BTN.minDesk` 14 / `PHONE_TEXT.main` 15); `fitButton` then shrinks each label again to its own button and finally cuts it with "…". So two buttons of one screen (or of two screens) get different sizes, and a long Russian label comes out visibly smaller than its English twin.
- **The padding is measured from the button's rectangle, not from the paper you see.** The paper buttons (`btn_green.webp`, `btn_grey`, `btn_orange`, … drawn by `drawArt9`) have a transparent margin and tape at the corners. `btnNeed`/`fitLabel` put `LOOK.BTN.padX` (12) between the label and the *rectangle*; the visible paper starts several px inside it, so the label nearly touches the painted edge. Only `homeButton` uses `art9Visible` (the visible box). The layout audit (`tests/layout-audit.spec.js`) checks the padding against the rectangle too, so it is green while the screenshots show the fault. This is why SPEC-064 AC 2 did not fix what Andrei sees.
- Two-line labels exist: `two: true` items in `layoutRow` (`lines2`, `fitLines`).
- The grown-ups page is DOM (green CSS buttons) and is not in the audit; SPEC-075 replaces it with a canvas screen, so it is out of scope here.
- Andrei's phone: iPhone, landscape 844×390 CSS px at pixel ratio 3. The audit checks 640×360, 667×375, 1280×720, 1920×1080 (not 844×390).

## Acceptance criteria

### A. One size per button role

1. **Every button has a role, and each role has one fixed label size** in `LOOK.BTN.text`: `main` (the one big call to action of a screen: Play, Start, Next level, Invite friends), `normal` (everything else), `small` (chips and the narrow side buttons: ◀ ▶, −/+, the language chips). Phone values in CSS px, desktop in UI px. Starting values: take today's most common `size` of each kind from the audit's data (the report lists them), so most screens do not change size. A screen picks the role, never a number. The home column keeps its own Play / sub sizes (`MENU_LOOK.home`), but they are two more fixed roles (`homePlay`, `homeSub`), not shrinking ones.
2. **Labels never shrink per button and are never cut.** `fitButton`, `rowButtons`, `iconTab`, `iconGroup`, `homeButton` draw the label at its role size. The "…" cut and the per-button shrink are removed.
3. **No two-line labels.** `two`, `lines2` and `fitLines` are removed; every label is one line.
4. **When a row does not fit at the role size**, `layoutRow` does, in order: (1) gives the buttons the free room of the row (spacers / `rest`); (2) moves to two rows of buttons (a layout change, the labels stay one line); (3) on the phone, drops a button with an icon to icon-only (as today). It never shrinks a label and never places a button outside its box.
5. **Safety net for screens the audit does not cover** (e.g. a 568 px phone): if a screen still does not fit after AC 4, the **whole screen** steps every role down together (0.5 px steps, not below the readable floor), never one button. This is recorded on `__bb` (`b.layoutShrunk = { screen, steps }`) and the audit treats it as a failure at every checked size.

### B. Padding from the painted paper

6. **The padding is measured from the visible paper.** For a paper button, the width a label needs and the place it is drawn use `art9Visible` (the same helper `homeButton` uses): label + 2 × `LOOK.BTN.padX` must fit inside the **visible** box. Plain (non-paper) buttons keep the rectangle. `padX` keeps its meaning ("from the edge you see"); raise it if 12 still looks tight on Andrei's screenshot sizes (the implementer compares the before/after sheets of AC 11 and states the value chosen).
7. Each registered paper button records its visible box (`b.vis`) for the tests.

### C. Texts that fit

8. **The audit lists every label that does not fit** at its role size and screen, in en / es / pt / ru, at every checked size (step 1 of the implementation, before any fix). Each such label is **rewritten shorter in `src/i18n.js`** with the same meaning (e.g. "Скопировать код прогресса" → "Скопировать код", "Стереть все данные на этом устройстве" → "Стереть всё"). No widening of cards, no smaller sizes to dodge it.
9. **The final report has a table of every changed text**: key, language, before, after. Andrei reviews it (texts are the kids' and his); a text he rejects is a BACKLOG row, not a reason to shrink.

### D. The audit checks what Andrei sees

10. `tests/layout-audit.spec.js` gains:
    - the size **844×390** (Andrei's iPhone, landscape) in the phone variant, at pixel ratio 3 once;
    - **padding from the visible paper** (AC 6) instead of the rectangle, `padX × 0.9` on each side;
    - **one size per role on a screen**: every button of a role has the role's size from `LOOK.BTN.text` (± 0.25 px), so the size is the same on every screen of one platform;
    - **no "…" and no second line** on any button; `b.layoutShrunk` unset (AC 5).
    The failure table keeps its shape (size | screen | language | button | what).

### E. A screenshot sheet to check by eye

11. **`npm run shots`** draws every screen of the audit's list (`SCREENS` and the online states, the same list: one line adds a screen to both) in en / es / pt / ru at 844×390 ×3 (iPhone), 667×375 ×2 and 1280×720 ×1, saves PNGs to `reports/shots/<date>/` (ignored by git) and an `index.html` contact sheet: one row per screen, one column per language, the size as tabs. It uses the local fonts (on Windows: Segoe UI; on a Mac: SF), so Andrei can run it himself; `docs/process/` gets two lines on how. A by-hand GitHub Actions job (`workflow_dispatch`, like the device tour of SPEC-054) runs it with `PW_FONT=ci` and uploads the sheet as an artifact.
12. The final report links the before and after sheets (the run takes "before" in step 1).

### Docs

13. CHANGELOG: "Buttons have one text size and keep their padding to the painted edge; some long labels are shorter". `docs/architecture.md` ("How a screen is built"): button roles, no shrink, no two-line labels, rewrite the text. CLAUDE.md: a new label must fit its role size in all four languages (the audit fails otherwise); `npm run shots` for a look by eye.

## Out of scope

- The grown-ups page and the home "Settings" button (SPEC-075).
- New button art; titles and paragraphs (they are not buttons and may keep fitting their space).
- Gameplay, online, saves.

## Implementation steps (failing test first)

1. Audit additions of AC 10 + `npm run shots` (AC 11); run both, record the failures and the "before" sheet.
2. Visible-edge padding (AC 6–7) in `btnlayout.js`.
3. Roles and fixed sizes (AC 1–5): `LOOK.BTN.text`, every caller passes a role; remove shrink, cut and two-line code; unit tests in `tests/btnlayout.spec.js` (no shrink, two rows, icon-only, safety net).
4. Shorter texts (AC 8–9) until the audit is green; the text table.
5. The "after" sheet, docs, CHANGELOG.
