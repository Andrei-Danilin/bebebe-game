# SPEC-077 — Joke Easter eggs and the Book of secrets

Status: done (merged by "Merge SPEC-077", see git log)
Blocked: after SPEC-076 merges; art: sheets 49a / 49b and 48 in `art-inbox/`, checked 2026-12-01
Complexity: M
Branch: SPEC-077-secrets-book
Decided by:
- **Andrei (2026-12-01):** idea 6 — "Dad reacts to special actions: left alone long enough he falls asleep and snores, spin ten times and the kids get dizzy. The reward is the laugh itself and an entry in the Book of secrets."
- **Claude (check with the kids):** the list of twelve, their triggers and numbers, the texts, the Book layout. The kids can add their own secrets later — one line in `CFG.SECRETS` and one card picture each.

## Description
Twelve funny little surprises are hidden in how the game is played: Dad yawns and snores when nobody bothers him, a kid who spins round and round gets dizzy, two kids hugging Dad at once make a "Group hug!", a football kicked into the goal is a "GOAL!". The first time a secret happens, a small "New secret!" note appears and a page of the Book of secrets (the last page of the album) fills in with its comic picture. Missing secrets show a "?" card with a gentle hint.

## Goal
- Twelve secrets fire on their trigger, show their joke, and are recorded once in the save.
- **No secret changes the rules or the balance**: they are pictures, sounds, words and poses; nothing slows, stops, helps or hurts a kid or Dad.
- The Book of secrets shows found and missing secrets with hints; the save, merge, progress code and reset handle them like the finds.
- Six secrets work in any world (so a player of the free Park can find seven of twelve).

## Context
- Events from the core: `emit` / `logEvent` (`src/core/events.js`); Dad: `src/core/big.js` (states patrol / search / chase, `slip`, `stun`, `blush`); hugs, kisses: `src/core/rules.js`; world tricks `src/core/tricks/*` (puddles, sprinklers, truck, bell, waves, footprints); world items `src/core/worlditems.js` (football, plane, snowball, watermelon, cupcake); Dad's house timer (`dangerT`, `DANGER_TIME`, `DANGER_WARN`).
- Effects available: `fx_dizzy`, `fx_hearts`, `fx_sparkle`, `fx_confetti`, `fx_burst_*`, comic words (SPEC-024 style), the `ui_sleep` "Zzz" picture.
- The album (SPEC-076): pages, the dot on the Character button, `seen.albumAt`, save / merge / code / reset.

## Out of scope
- Rewards for secrets (accessories: SPEC-078 listens to `secretsCount`).
- Secrets in online rooms (BACKLOG; the effects may show there later, the record needs the server's word).
- New sounds beyond the ones listed under "Sounds" (missing sound = silent, never an error).

## Acceptance criteria

### A. The twelve secrets (`CFG.SECRETS`, each `{ id, world | null, hint, numbers }`)
In any world:
1. **`sleepy` — Sleepy dad.** No kid seen or heard by Dad for `quietTime` = 20 s while he patrols → he yawns (pose 1 s), a "Zzz" cloud over him and a snore sound for 3 s, then he goes on. He keeps walking his patrol at the same speed and sees and hears as always (pose and picture only). At most once per level.
2. **`dizzy` — Round and round.** A player turns through 5 full circles (sum of heading change ≥ 5 × 360° in one direction) within `spinTime` = 6 s while moving → stars spin over their head (`fx_dizzy`) and the head wobbles for 1.5 s; the player keeps full control (this is **not** the game's `dizzy` state). Once per 10 s per player.
3. **`grouphug` — Group hug.** Two different kids (players or bots) land hugs on Dad within `groupGap` = 1.5 s → big "Group hug!" word and a burst of hearts over Dad. The hugs count as always.
4. **`doublekiss` — Mwah-mwah!** A kiss hits Dad while he is still red from the previous kiss → his face gets heart eyes for 1 s and "MWAH-MWAH!". The kiss does what kisses do today (no change to the kiss rules).
5. **`banana2` — Not again!** Dad slips on a banana (or the watermelon) the second time in one level → "Not again?!" bubble over him while he lies.
6. **`closecall` — Just in time!** A player leaves Dad's house on their feet while the "1" of the house countdown (last second of `DANGER_TIME`) is showing → "Phew! Just in time!" over the player.

World secrets:
7. **`puddles` (Park) — Splash party.** One player splashes through `puddleCount` = 5 different puddles in one level → "Splish-splash!" and the kid's boots drip for 3 s.
8. **`goal` (Football field) — GOAL!** A kicked football (world item) hits a goal net → "GOAL!", a crowd cheer and confetti over the net.
9. **`icecream` (City) — Ice cream!** A player stands next to the stopped ice-cream truck for `truckTime` = 3 s → the kid holds an ice-cream cone in one hand for the rest of the level (3D prop, no effect).
10. **`statues` (School) — Statues.** A player stays perfectly still (not tiptoeing, not moving) through 3 bells in a row → "Best statue!" and a gold star sparkle on the player.
11. **`surf` (Beach) — Surf's up.** A player is in the water strip when 3 waves cover it in one level → "Surf's up!" and a tiny surfboard under the kid's feet for 3 s (picture only; the wave slows them as always).
12. **`snowdad` (Winter) — Snow dad.** Dad is hit by 3 snowballs in one level → a snow cap sits on his head for the rest of the level ("Brrr!").

→ test: `tests/secrets.spec.js` one test per secret, driving the trigger through `__bb` (warp, set heading, fake hug / kiss / slip, `__bb.secretFire(id)` only for the record path), each asserting: the effect shows, `__bb.secrets.found[id]` is set once, **and the game state that matters to the rules (positions, speeds, timers, hearts, states) is identical with and without the secret** (run the same scripted 10 s twice, `CFG.SECRETS_ON` 1 and 0).

13. In a two-player game both players' actions count. Bots trigger only `grouphug` (as one of the two kids) and `banana2` / `snowdad` (Dad's side). No secrets in practice / tutorial games, in online rooms, after the level is won.

### B. Telling the player
14. **The first time** a secret fires on this device: a small yellow note slides in at the top for 2.5 s — the secret's card picture, "New secret!" and its name — never over the hero or the buttons (the place of the level banner); the red dot on the Character button (SPEC-076 AC 10). Later times: only the joke itself.
15. The record is written to the save at once (as finds, SPEC-076 AC 6).

### C. The Book of secrets
16. **The last album page** (after the six world pages; tab picture `ui_secrets` in the page dots): "Book of secrets", "n / 12", twelve cards in a 4 × 3 grid. A found secret: its comic card (sheets 49a / 49b) and name; a tap shows it big with one line of what happened. A missing secret: a "?" card on lined paper with the hint, and for a world secret the world's small picture. A world secret of a world closed by purchase shows 🎁 on the "?" card and its tap opens the "Full game" card (SPEC-045 rule).
17. When SPEC-078 is in, the page bottom shows the three secret rewards (4, 8, 12 secrets) as small pictures — taken ✓ or silhouette.

### D. Save, transfer, reset
18. `progress.secrets: { <id>: <ISO date> }`; old save = none; broken = none. Merge: union (earliest date). Copy comparison: secrets count together with finds. Progress code carries them (the same version bump as SPEC-076 if both ship in one release, else +1). Reset clears them (undo brings them back); Erase erases.

### E. Audit
19. `tests/layout-audit.spec.js`: the Book empty, half, full; a card shown big; the "New secret!" note on phone and desktop — all languages and sizes.
20. `npm run balance` unchanged within noise (the secrets touch no rule; the report runs with `SECRETS_ON` 1).

## Implementation steps
1. `src/core/secrets.js` (core module): one small watcher per secret reading `G` and the events; `emit("secret", id)`; failing tests first, including the "identical state" check.
2. The client effects (poses, props, words, sounds), the "New secret!" note, the save write.
3. Save / merge / code / reset (AC 18).
4. Import sheets 49a / 49b; the Book page in the album (AC 16–17).
5. Audit lines, i18n (four languages, fitting), docs, CHANGELOG.

## Numbers and texts
| CFG / I18N key | value | en | ru |
|---|---|---|---|
| `CFG.SECRETS.sleepy.quietTime` | 20 s | | |
| `CFG.SECRETS.dizzy.turns` / `spinTime` | 5 / 6 s | | |
| `CFG.SECRETS.grouphug.groupGap` | 1.5 s | | |
| `CFG.SECRETS.puddles.puddleCount` | 5 | | |
| `CFG.SECRETS.icecream.truckTime` | 3 s | | |
| `CFG.SECRETS.statues.bells` / `surf.waves` / `snowdad.hits` | 3 / 3 / 3 | | |
| `secretNew` | | New secret! | Новый секрет! |
| `secretsTitle` | | Book of secrets | Книга секретов |
| names | | Sleepy dad · Round and round · Group hug! · Mwah-mwah! · Not again! · Just in time! · Splash party · GOAL! · Ice cream! · Statues · Surf's up · Snow dad | Сонный папа · Кругом-кругом · Групповые обнимашки! · Чмок-чмок! · Опять?! · Еле успел! · Плюх-вечеринка · ГОЛ! · Мороженое! · Замри-статуя · На волне · Снежный папа |
| hints | | Let Dad walk alone for a while… · Spin round and round! · Hug Dad together! · Kiss a red dad · Two bananas, one dad · Leave Dad's house at the very last second · Splash through many puddles · Kick the ball into the goal · Wait by the ice-cream truck · Be a statue at every bell · Stay in the water when the waves come · Snowballs for Dad! | Пусть папа погуляет один… · Покрутись на месте! · Обнимите папу вместе! · Поцелуй красного папу · Два банана — один папа · Выйди из дома папы в последнюю секунду · Пробеги по многим лужам · Забей мяч в ворота · Подожди у фургона с мороженым · Стой статуей на каждом звонке · Постой в воде, когда идут волны · Снежки для папы! |
| lines (shown big) | | the en words of the jokes above | Папа зевнул и захрапел. · Голова закружилась! · Папу обняли вдвоём! · Папа влюбился от двух поцелуев. · Папа снова поскользнулся. · Чуть не выкинули! · Плюх-плюх-плюх! · Мяч в сетке! · Вкусное мороженое! · Лучшая статуя! · Поймал волну! · Папа в снежной шапке. |
(es, pt by the run, fitting.)

**Sounds**: snore, cheer (football crowd) — from `audio/src/` if present (audio brief), else silent; other secrets reuse existing sounds (pop, sparkle, splash, kiss).

## Art
Sheets 49a and 49b (twelve secret cards, six each) and `ui_secrets` (sheet 48), plus 3D props drawn by code: the ice-cream cone, the snow cap, the tiny surfboard. Prompts: `docs/ART-PROMPTS-076-078.md`.

## Docs to update
`docs/game-design.md`: new section "Секреты и Книга секретов" (each secret one line, "pictures only — rules unchanged"); "Экраны" (the Book page). `docs/architecture.md`: `src/core/secrets.js`, `__bb.secrets`. CHANGELOG: "Twelve hidden jokes and a Book of secrets".
