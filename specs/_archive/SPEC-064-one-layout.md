# SPEC-064 — One way to lay out buttons and cards; the hero picture centred; a simplification review of the client

Status: done (merged by "Merge SPEC-064", see git log)
Complexity: L
Branch: SPEC-064-one-layout
Decided by:
- **Andrei (2026-11-30), from the tests of SPEC-063** (screenshot of the waiting screen):
  - the kid's 3D hero in his slot sits **in the top-left corner and too big**; it must be centred;
  - **"Change level" has no padding at its end**: the text runs to the button's edge. Check every button like it;
  - the same kind of fault on the **level win card: the Character button peeks out from under the card's paper**;
  - **the code should be minimal, safe and uniform:** reuse one function for all such buttons. Review the code for less code, reuse, and less complexity and tangle.
- Queue: right after SPEC-057 (the pre-release review, running now), before SPEC-054.

## What we know (read from master e19f09a)

- **Buttons are laid out separately in each screen.** 16 client files push their own button rectangles (`ui.hudRects.push`): `win.js` 10 places, `story.js` 8, `character/upgrades.js` 7, `character/progress.js` 5, and others. `ui/online.js` has its own `need()` (label width + a fixed 24 px) and `spread()` (a row of buttons). `ui/buttons.js` has `fitButton`, `rowsAt`, `iconOnlyButton` and `homeButton`. So each screen measures labels, pads them and fits rows in its own way, and some forget the icon's width, the language's longest text, or the card's edge.
- **The hero picture.** `renderHeroPicture(look, w, h)` (`three/previews.js`) makes a canvas of the picture's **pixel** size (`w`, `h` = the area × the screen's pixel ratio). A canvas of that size drawn into the game's 2D context without the destination size (or with the context already scaled by the pixel ratio) comes out larger by the pixel ratio and anchored at the top-left. That matches the screenshot, taken on a Windows screen with a pixel ratio above 1. The implementer confirms the real cause first.

## Acceptance criteria

### A. The faults Andrei saw

1. **The hero is centred in his slot at every pixel ratio.** The picture is drawn with an explicit destination box: the picture area of the slot (AC 8a of SPEC-063), keeping the aspect ratio and centred. Test at pixel ratio 1, 1.25, 1.5, 2 and 3 (Playwright `deviceScaleFactor`): the drawn box is centred in the picture area within 1 px, and it never covers the name band. The flat figure and the 3D picture cover the same box, so there is no jump when one replaces the other.
2. **"Change level", and every button like it, has the same padding on both ends** (AC 5–7 do it for all buttons).
3. **The win card's buttons stay inside the card's paper**, Character included, in all four languages and every checked screen size (AC 7 checks it everywhere).

### B. One layout for buttons and rows

4. **One module, `src/client/ui/btnlayout.js`,** is the only place that answers:
   - **how wide a button must be:** the icon (picture or emoji), the gap, the label at the given size, and the padding on both sides. The padding is one value in `LOOK` (`LOOK.BTN.padX`), scaled like the rest;
   - **how a row of buttons fits a box:** given the box and the buttons (each with a minimum and a preferred width and an optional "takes the rest"), it places them with one gap value (`LOOK.BTN.gap`). If they do not fit, it does three things in order:
     1. shrinks every label of the row together, down to the readable floor the fit tests already use;
     2. moves to two rows;
     3. as a last resort, drops a button to icon-only if it has an icon.

     It never places a button outside the box;
   - **how a label fits a given button:** the size, or two lines for a button the screen marks as two-line. Long words never cross the edge.

   `fitButton`, `rowsAt`, `iconOnlyButton` and `homeButton` of `ui/buttons.js` are rebuilt on it (or removed where callers can use it directly). `online.js` `need`/`spread`, and every other private copy of label measuring or row spreading in `ui/**`, are deleted.
5. **Every screen uses it:** home, map, level preview, the stop and pause cards, the tip cards, story, the win card, the Character tabs (items, upgrades, wardrobe, progress), grown-ups, language, online (entry, joining, steps 1 and 2, the friends' waiting screen, errors), the coin-rain overlay, the phone buttons, and the network panel's Copy. A screen states **what** goes in a row; `btnlayout.js` decides **where**. A grep test fails if a file in `ui/**` other than `btnlayout.js` calls `measureText`/`scaledW` to size a **button**. Text that is not a button (titles, paragraphs) may still measure itself through `ui/text.js`.
6. **Cards have one inner box.** A card (the paper frames of the win card, the stop card, the online frame, the tip card) gives its content box: the paper minus its border, minus `LOOK.CARD.pad`. Rows and texts are laid out only inside it. One helper, in `ui/paper.js` or wherever the paper frame lives, returns that box; screens stop computing their own insets.

### C. A check that catches all such faults

7. **`tests/layout-audit.spec.js` visits every screen** through the `__bb` hooks: the list in AC 5, each with its sub-states (a full room, the no-friends card, a win with and without a world opened, a locked level preview, …). It runs in **en, es, pt, ru**, at **640×360, 667×375, 1280×720, 1920×1080**, and once at pixel ratio 2. For **every button** on screen it checks:
   - the label (and icon) is inside the button with at least `padX` × 0.8 on each side;
   - the button is inside its card's content box, or inside the screen if it has no card;
   - no two buttons overlap;
   - the label size is at or above the readable floor.

   It reports a table on failure: screen, language, size, button id, what failed. On CI it runs with `PW_FONT=ci`. It is **one** test file with a list of screens, so a new screen is one line in the list. CLAUDE.md says that a new screen must be added there.
8. **The audit runs before the fix** and its failures are listed in the final report (how many, where). After the spec it is green.

### D. The simplification review (less code, same game)

9. **A review for size and tangle, not for bugs.** An Opus reviewer (`architect-reviewer`, instructed for this) reads `src/client/**` (about 5,100 lines in `ui/` alone) and `src/core/**`. It lists:
   - **duplicates:** two or more pieces that do the same thing (measuring, drawing a framed card, drawing a picture with a fallback, toasts, the parents' gate calls, …);
   - **dead code:** unused exports, branches for states that no longer exist, leftovers of finished migrations;
   - **functions that are too long or too nested** (longer than about 60 lines, or nested deeper than 4), with a proposal to split;
   - **two ways of doing one thing** (e.g. two event or timer patterns), with the one to keep;
   - **unsafe or fragile patterns** (string HTML, unchecked network data in drawing, magic numbers that belong in `LOOK`/`CFG`).

   The result goes to `docs/reviews/2026-12-simplify.md`: each item with file and lines, the proposal, the estimated lines saved and the risk.
10. **This spec does the `ui/**` items** of that list: everything about buttons, cards, measuring and pictures, plus the other `ui/**` items whose risk is low. Everything else becomes BACKLOG rows, grouped so that each group is a later spec of S or M size. **Rules for every change:**
    - no behaviour change: the whole suite stays green, and so do `events-baseline.json` and `saves-loaded.json`, which are never re-recorded;
    - the layout audit (AC 7) stays green;
    - the same or fewer lines.

    The final report gives the line count of `src/client` and `src/core` before and after.
11. **Uniform style, written down.** `docs/architecture.md` gets a short "How a screen is built" section (state → rows → `btnlayout.js` → draw; cards give their content box; pictures with a fallback through one helper). A short list of the patterns removed and what replaces them goes in the same section. The code reviewer checks new code against it from now on: a line in `.claude/agents/code-reviewer.md`, if the agents live there, else in `docs/process/orchestration-rules.md`.

### Docs

12. CHANGELOG: "Buttons fit their text and stay inside their cards on every screen; the online heroes are centred". `docs/architecture.md`: `btnlayout.js`, the card content box, the layout audit.

## Out of scope

- New screens or new looks (the painted buttons stay as they are).
- Gameplay, balance, online protocol.
- The non-`ui/**` items of the simplification list (BACKLOG, later specs).

## Implementation steps (failing test first)

1. The layout audit (AC 7) and the hero-centring test (AC 1), both red. Record the failures (AC 8).
2. `btnlayout.js` with unit tests (widths, rows, shrinking, two rows, icon-only, never outside) → the card content box → move the screens one by one, keeping the audit and the suite green after each.
3. The hero picture's destination box (AC 1).
4. The simplification review (AC 9) → the `ui/**` items (AC 10) → BACKLOG groups for the rest.
5. Docs, the reviewer's checklist line, CHANGELOG, the line counts.
