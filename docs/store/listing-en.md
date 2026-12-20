# Store listing: English (en-US, the default language)

SPEC-056 AC 7. For Andrei to paste into Play Console (Grow, Store presence, Main store listing). `tests/core/listing.test.mjs` reads the three fenced blocks below and fails when a limit is passed or a forbidden word is in. The facts are the game's (README, `docs/game-design.md`); the words about Dad are the softer ones of D-1 (a push and a fall, never a break); no ranking words, no price in the text, no "free" in the title or the short text (Play's metadata policy). The credits line is `creditsIdea` / `creditsMade` of `src/i18n.js` in a sentence.

## Title (30 characters at most)

```text
BeBeBe Atrapar
```

## Short description (80 characters at most)

```text
Sneak up behind Dad and hug him! A game thought up by kids, for the family.
```

## Full description (4000 characters at most)

```text
Sneak up behind Dad and give him a hug!

BeBeBe Atrapar is a top-down arcade game for kids and their families. You are one of the Little Ones, a team of five friends. The Big One is Dad, and he is very angry. Every hug from behind takes away one of his angry hearts. When the last one is gone, Dad smiles, blushes and walks home: "Dad is kind again!"

HOW IT PLAYS
• Dad looks around with a yellow vision cone. Walk behind him, hide in the bushes and behind walls and trees, and hug him when he does not see you.
• If Dad sees you, he pushes and you fall down. A friend stands next to you to help you up. If Dad wins this time, you can play the level again right away. Nobody gets hurt.
• Close to Dad, tiptoe so he cannot hear you.
• Earn coins and stars and spend them on air kisses, rescue kits, upgrades and outfits.
• At the end of every world, meet a boss: the park boss, the football coach, the builder, and the grumpiest dad of all.

SIX WORLDS
Park, Football field, City and School, plus the bonus worlds Beach and Winter. Every world has 20 levels with houses, bushes, ponds, items and tricks of its own. After the last level, coins rain down on everybody.

PLAY WITH FRIENDS
Up to five kids on separate devices can play one level together online. One kid makes a room and reads out its 5-letter code, the friends type it and join. There is no chat, no free typing between players and no accounts: rooms are private, and the names are picked from lists.

COLLECT AND DRESS UP
Find the hidden stickers for your album, discover twelve secret things Dad can do, and try funny hats, glasses and more on the kids and on Dad himself.

FOR PARENTS
• No ads, no tracking, no accounts.
• The Park, the tutorial and joining a friend's online game are free to play. One purchase, the Full game, opens all the other worlds and lets you host online games. No subscriptions.
• Progress stays on the device. A code on the grown-ups screen moves it to another device.
• The things for adults (the code, copies, erasing, the privacy text, sharing a room link, the purchase) sit behind a question for grown-ups.
• After the first start the game plays without internet; only online rooms need it.
• In English, Spanish, Portuguese and Russian.
• Privacy policy: https://atrapar.bebebegames.com/privacy

THOUGHT UP BY KIDS
The idea and the story were thought up by three kids: Kostya, Italo and Marco. The game was made by Andrei, with Claude.
```

## Category and tags

- Category: **Games → Casual**.
- Tags (pick the closest ones from Play's list, up to five): Casual, Arcade, Multiplayer, Family, Kids.
- Contact: `support@bebebegames.com`; website `https://atrapar.bebebegames.com/`; privacy policy `https://atrapar.bebebegames.com/privacy`.

## For a build without the purchase (before SPEC-055)

The purchase bullet above is true only in a build that has billing (SPEC-055). **Until then paste these two bullets in its place** (the second and the fourth of FOR PARENTS), so the listing never claims a purchase the build lacks; switch back when the purchase ships.

> • Every world, the tutorial and online games are free to play. No ads, no subscriptions.
> • The things for adults (the code, copies, erasing, the privacy text, sharing a room link) sit behind a question for grown-ups.
