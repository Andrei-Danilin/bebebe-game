# SPEC-063 — Online room in clear steps: choose the level, wait for friends with the code, then play

Status: done (merged by "Merge SPEC-063", see git log)
Complexity: M
Branch: SPEC-063-room-steps
Decided by:
- **Andrei (2026-11-29), from the first test with the kids:** a kid creates a room and presses Play at once, without waiting for anyone and without ever seeing the code to tell a friend. The room must lead the kid through steps:
  1. choose the level and how many coins go to friends;
  2. a waiting screen with the code and the friends who joined;
  3. the game starts only from there.

  Pressing Play when nobody has joined gives a warning.
- Queue: right after SPEC-062, before SPEC-060.

## Today (read from master)

`ui/online.js` `drawLobby`:
- the owner lands on two tabs, Map (the default, `openOnline` sets `tab: "map"`) and Friends (the big code, the five slots);
- **Start is on both tabs**, so a kid on the Map tab can start before the code was ever shown;
- guests see the same two tabs read-only.

## The new flow

```
Create room ──► 1. Choose the level ──Next──► 2. Waiting for friends ──Start──► the level
                  (map, share of coins)          (big code, Share link,         │
                       ▲                          the slots filling, the level) │
                       └────────── Change level ◄─┘                            ▼
                                                              the result ──► back to 1
```

## Acceptance criteria

### For the room's owner

1. **Step 1, "Choose a level":**
   - the host's map: the world chips, the levels and the level preview;
   - the share control "Coins for friends: 50 %" with − and + (SPEC-046);
   - the code in a small line at the top ("Room ABCDE"), so it is never hidden.

   The main button is **"Invite friends →"** (Enter / A); there is **no Start on this step**. Back leaves the room (asking first, as today).
2. **Step 2, "Waiting for friends":**
   - the **room code, big**, the biggest thing on the screen;
   - the **Share link** button (behind the parents' gate, as now);
   - one line for the grown-ups: "Tell your friend the code, or send the link";
   - the five slots, filling as friends join, each with its picked name and look (the join sound from SPEC-052 plays);
   - a small card of the chosen level (world picture, level number, the coins share);
   - Lock and Remove stay here;
   - **"Change level"** goes back to step 1;
   - **Start** is the main button.
3. **Start with nobody there.** When the owner presses Start and no friend is in the room, a card asks: "Nobody has joined yet. Wait for friends or play with bots?" It has two buttons:
   - **Wait** (the default for Enter / A and Back): closes the card;
   - **Play with bots**: starts as today.

   The card shows the code again in its text. A friend who joins while the card is open closes it and leaves the owner on step 2 with that friend in a slot.
4. **The next levels.** After a level the room comes back to step 1 for the next choice (as the "Back to map" of SPEC-050 does today). If friends are still in the room, step 1's main button becomes **Start** directly: the friends are already here and there is nothing to wait for. Show them as small faces next to the button. With no friend left, it is "Invite friends →" again.
5. **Keys and pads:** Enter / A = the step's main button, Back / B = one step back (2 → 1 → the leave question). Phone layout at 640×360 and 667×375, desktop; nothing overlaps (the existing fit tests cover the new texts).

### For friends who joined

6. **A friend lands on the waiting screen**, the same layout as step 2, without Start, Lock, Remove or Change level. It shows:
   - his slot;
   - the other kids;
   - the chosen level's card (it updates when the owner picks another level);
   - the line "Waiting for {owner} to start".

   While the owner is on step 1 the card says "{owner} is choosing a level…". The read-only Map tab for guests is dropped; the level card replaces it.

### Server and wire

7. **The Room needs one small addition, for the friends' screen:** the owner's step (`choosing` or `waiting`) is part of the lobby state (`setStep`, owner only, validated; a guest's is refused like other owner-only messages), so friends see "is choosing a level…".
   - Start is still allowed from any step for the owner on the Room's side (the client enforces the flow). Old clients keep working until SPEC-060's compat key changes.
   - The field is additive; no protocol bump.
   - Only `choosing` and `waiting` exist; the Room keeps no other client state for it.

### Texts and checks

8. **Texts** in en, es, pt, ru, short and in the kids' style:
   - the step titles;
   - "Invite friends";
   - "Change level";
   - the grown-ups' line;
   - the no-friends card and its two buttons;
   - "Waiting for {name} to start";
   - "{name} is choosing a level…".

   Pictures from the online icon sets, not emoji (SPEC-052).
8a. **Two-word names fit on a phone** (Andrei, 2026-11-29: the online names "adjective + animal" do not fit in the slots on a phone).
    - In the slots of step 2 and the friends' waiting screen, a name that does not fit on one line at the slot's text size goes on **two lines**: the adjective on top, the animal below, both centred. Only if a single word still does not fit is it shrunk, down to `LOOK` minimum readable size (the same floor the other fit tests use). It is never cut with "…" and never overflows the slot.
    - **The name never covers the kid's picture** (Andrei's screenshot, 2026-11-29: on a desktop the two-line "Fluffy / Dragon" and even "Bot" are drawn over the figure's legs).
      - A slot is split into a **picture area** and a **name band** below it, tall enough for two lines at the slot's text size.
      - The figure (`drawKid`), the crown and the bot badge are scaled to fit the picture area.
      - The name is drawn in the band only.
      - This holds at every screen size, desktop included.
    - The same rule holds wherever a two-word online name is drawn:
      - the name tag over a kid's head in the level;
      - the win-screen lines;
      - the toasts ("{name} started the next level!", "{name} shares 50% …", join and leave);
      - "Waiting for {name} to start".

      A toast may wrap to two lines instead of shrinking.
    - **Test:** every combination of `I18N.onlineAdj` × `I18N.onlineAnimal` (all 16 × 16, in en, es, pt and ru, with the grammatical forms the game really builds) is measured at 640×360 and 667×375 (with `PW_FONT=ci` on CI) in a slot, a head tag and a toast. All fit at or above the floor, and in the slot the name's text box does not intersect the figure's box (also at 1280×720 and 1920×1080). The longest one in each language is also checked in a screenshot-free draw-list test.

8b. **The real heroes in the slots** (Andrei, 2026-11-29). The slots of step 2 and the friends' waiting screen show each kid's **own 3D hero in his outfit**, as the Character screen shows yours, instead of the flat drawn figure (`drawKid` in `ui/online.js`). The look comes from the slot's `look`, which the Room already relays (`setLook`).
    - **Reuse what exists:** the wardrobe preview path (`three/previews.js`: `outfitModel`, `previewCache`, `renderPreviews` over the saved picture, SPEC-040). Do not build a second renderer.
    - Each slot's hero is rendered **once per look change into a small picture** and the picture is drawn in the slot, so the lobby costs no 3D frames while it waits. Re-render only when a kid's look arrives or changes.
    - The same standing pose and soft idle as the Character screen, facing the viewer.
    - **Bots and empty slots** keep a calm grey figure: the bot kind's model in grey, or the existing flat figure in grey if that is lighter. The bot badge stays.
    - **Fallback:** while a picture is not ready (the 3D still loading on a slow phone, or WebGL lost) the slot shows the flat figure in the kid's colours, as today, with no flash between the two (SPEC-048's rule).
    - **Memory:** the five pictures are small (the slot's size × device pixel ratio, at most 256 px tall) and are freed when leaving the room. The preview cache cap (24 models) stays. The existing memory test (`__bb.perf`) covers the lobby with five different looks.
    - **Layout:** the picture fills the slot's picture area (AC 8a); the crown and the bot badge sit on it as now.
    - **Tests:**
      - five kids with five different looks: each slot draws a picture whose key is that kid's look;
      - a look change re-renders only that slot;
      - leaving the room frees the pictures;
      - at 640×360 nothing overlaps the name band.

9. **Tests (Playwright, `tests/online.spec.js`, against the real Worker where it matters):**
   - after Create, step 1 has no Start;
   - Invite friends → step 2 shows the code big;
   - Start with nobody → the card; Wait keeps the room; Play with bots starts;
   - a friend joining while the card is open closes it;
   - a friend sees "choosing" and then the waiting screen with the level card;
   - after a level with a friend still there, step 1 offers Start directly;
   - Back walks the steps.
10. **Docs:** `docs/game-design.md` (the online room flow), `docs/architecture.md` (the views of `ui/online.js`, `setStep`). CHANGELOG: "Online: the room shows its code and waits for friends before the game starts".

## Out of scope

- Open rooms, matchmaking, QR codes (still deferred).
- Changing the share rules or the rewards.

## Implementation steps (failing test first)

1. Playwright tests for the owner's steps (red) → the step state in `ui/online.js` (`st().step`), the two step screens, the no-friends card.
2. `setStep` in the Room + test; the friends' waiting screen.
3. The next-level rule (AC 4), keys and Back, phone layouts, the two-word names (AC 8a), the real heroes in the slots (AC 8b), texts, docs.
