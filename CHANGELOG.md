# Changelog

All notable changes to BeBeBe Atrapar are written down here, in plain words. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).
The version is `package.json` `version` (shown on the Settings screen and the grown-ups screen); how a release is made and rolled back:
[docs/release.md](docs/release.md). Every spec adds its line under **Unreleased** when it closes.

## [Unreleased]

### Changed

- Every banana on the grass is now the drawn banana peel, and on the first launch the game asks how to learn: play the lesson, or look through the sixteen pictures and then try it (SPEC-128).
- The first time a child takes the speed boots, the cloak or the shield, plays with mittens on, or comes near a first hidden sticker, a small picture plate says in a few words what it does; the game does not stop, and each tip comes once per device (SPEC-127).
- The first launch teaches by playing: after the comic the kid stands on a meadow and learns to run, tiptoe, hug, help a friend, use a banana and blow a kiss, one step at a time, instead of reading tutorial pages and playing two practice games (SPEC-126).
- Nothing new to play: the game's code says several of its rules in one place now and unused code and texts are gone (SPEC-124).
- The banana snake's hiding place now stands on free ground: it no longer lies over a hedge, a wall, a tree, a bush or other parts of the level (SPEC-125). Online: older versions must update.
- Nothing new to play: the Android app's own self-test no longer fails by chance on its Back button step, the level grid is searched by one shared piece of code, and the code comments no longer carry spec numbers (SPEC-115).
- Only the kids' rests count toward the loss now: a bot that goes to rest no longer uses up one of the three little houses, so a level is never lost because of a bot; each rest still takes coins off the win and still costs the "nobody went to rest" star (SPEC-116).
- The banana snake's hiding places have their own bigger pictures, and the snake is bigger and shows as a yellow dot on the mini-map, so the kids can lead Dad to her (SPEC-118).
- Opening the Wardrobe after you earn a new accessory shows a "New in the wardrobe!" card with its picture, its name and whose it is, and a "Try it on" button, so a red dot is never a puzzle (SPEC-119, SPEC-120).
- On the football field the banana snake now hides in a green sports bag with a football on it instead of a haystack (SPEC-121).
- Online, Dad's marks show as in a normal game, your own name is always blue, a kid is paid only for what he did, and a level waits a minute for a lone player whose connection drops; a finger still on the stick no longer skips the win or lose screen, and a few small bugs are fixed (SPEC-122).
- The game works less on every step, roofs, trees and bushes fade equally fast on a slow phone, and a phone or tablet that had to simplify the picture starts that way for the next days, with no stutter first (SPEC-123).

## [1.1.0] - 2026-12-20

### Changed

- Online is more robust (SPEC-113): when the host's connection drops, the crown waits a minute for him — the others see "Waiting for … to come back…" and nobody can remove him; star coins and spent kisses and kits reach the kid even over a bad connection, and a result is kept until the kid has it; a late move of the last level can no longer freeze a kid in the next one; the server and the phones do less work per frame. Online: older versions must update.
- Android app: an Exit button in the top left corner of the home screen asks "Leave the game?" like the Back button (SPEC-114).
- The game runs lighter on weak phones: smoother frames during play and in the coin rain, with the same picture (SPEC-112).
- The banana snake: from level 5 of every world a yellow snake hides in the bush, the haystack, the trash can, the backpack, the sand or the snowdrift and pops out when Dad walks by — she scares only Dad, and a scared Dad is easy to hug from behind. A card with a comic tells who she is the first time you start such a level (SPEC-111). Online: older versions must update.
- The loss comes back: the whole team may rest only 3 times in a level — three little houses on the screen count the rests, and the 3rd rest ends the level with "Dad won this time!"; you keep the coins for your hugs and rescues, then Try again or the Map. In an online room the team shares the 3 rests and the loss ends the game for everyone (SPEC-110). Online: older versions must update.
- Coins for what you do and a contest: a hug gives +2 coins, rescuing a friend +2 and the last hug +3 more, the coins pop up over your head, every kid's hugs and rescues are counted on the win screen, and the kid with the most hugs and the best rescuer each win a medal worth +3 coins (SPEC-109). Online: older versions must update.
- Dad is slower and gentler in the Park: he walks and runs about 15 % slower and rests longer after a push (SPEC-108).
- The numeric keypad's Enter works on every screen where Enter does: the Character screen, the win screen and the story chapters too (SPEC-106).
- Phones: a level runs lighter — each character is drawn in a few pieces instead of a dozen and the names over heads are pictures made once (SPEC-102).
- Bots that wait for their turn stand spread out behind Dad instead of gathering in a heap (SPEC-100).
- Android app: on a phone with a notch the home screen no longer sits shifted with a beige gap on the first open (SPEC-101).
- Online: Dad pushes a kid he catches even at a long ping instead of carrying him along, and bots no longer shove you in a heap (SPEC-098). Online: older versions must update.
- Online: smoother play on slow or far-away connections (SPEC-096): the other kids and Dad stop freezing and jumping, your own hero is pulled back less, and a hug that looked right counts more often.
- Android app: a new game version waits for you — the home screen shows "A new version is ready — tap to update" and nothing reloads by itself (SPEC-097).
- Music starts with the home screen, not 20–30 seconds later; a track that fails to load is tried again after a second (SPEC-097).
- Phones start at the light picture straight away and no longer show the "Picture simplified" note (SPEC-097).
- Phones: the menus use much less of the phone (they redraw 10 times a second, and at once when you touch something), and the first screen no longer freezes for seconds at the start (SPEC-099).
- Menus, texts and pictures are sharp on phones (SPEC-092).
- On phones the stick always runs (sneak with 👣), and the camera shows more of the map (SPEC-093).
- Phones: a lighter picture — soft round shadows under the characters instead of real shadows, smoother play (SPEC-095).

### Fixed

- Small fixes (SPEC-107): the win screen no longer skips itself when you are still pressing Space or Enter for kisses; a sleeping gamepad no longer pauses a level you play on the keyboard; turning the phone while a room code is typed no longer joins the room; the menu music comes back after a file error; Winter footprints are drawn once on slow connections; Android: an update never switches over a save that failed to write; "Erase all data" says so when the device kept the save.
- The arrows on buttons look the same on Android as everywhere else (SPEC-091).

## [1.0.1] - 2026-12-17

### Added

- Hidden stickers on levels and a sticker album (SPEC-076).
- Twelve hidden jokes and a Book of secrets: Dad snores, kids get dizzy, a group hug, a goal and more (SPEC-077).
- Earn funny accessories for the kids and for Dad from the album and the Book of secrets (SPEC-078).
- The accessories of the paid worlds come with the Full game; on a free device they wait under a 🎁 (SPEC-083).
- The tutorial has a new page: look for stickers and secrets (SPEC-088).
- The Android app gets game updates by itself, like the website (SPEC-061).
- A privacy policy in four languages, on the site (/privacy) and on the grown-ups screen (SPEC-086).
- Sleepy dad snores and the goal secret cheers (SPEC-087).
- A "Who made the game" credit (Kostya, Italo and Marco had the idea; Andrei made it with Claude), the Google Play store texts and answers in four languages, and a CI job that sends the app to Play's test tracks (SPEC-056).
- The farewell page of the old addresses says, in four languages, that it only moves your saves and links to the privacy page (release 1.0.1).

### Changed

- The game now lives at atrapar.bebebegames.com; the old address moves your progress over (SPEC-073).
- CI checks that the code does not get more complex or more copied (SPEC-065).
- The Album and the Book of secrets open from two buttons on Progress; the Album tab is gone (SPEC-089).
- The Android app downloads game updates on Wi-Fi only (Update now still works on any network) (SPEC-082).
- Buttons have one text size and keep their padding to the painted edge; some long labels are shorter (SPEC-074).
- CI: the test shards get 26 minutes (a slow package mirror could hold the first install) (SPEC-078).
- The dates of found stickers and secrets are stored in one format (SPEC-087).
- The website ignores test settings in its address, and its security policy no longer lets the page talk to the test server (SPEC-090).

### Fixed

- Long secret names on the phone's Book page and the phone wardrobe's Buy note fit again (SPEC-081).
- The grown-ups screen can no longer be opened past the parents' question from the console (SPEC-087).
- The old address's farewell page also clears the old game's caches (SPEC-087).
- The Album's OK button works again (a tap on it did nothing since the album got page swipes) (SPEC-080).
- The release waits for the new server everywhere and is not stopped by Cloudflare's injected analytics script (which the site blocks) (SPEC-079).
- Buttons fit their text and stay inside their cards on every screen; the online heroes are centred (SPEC-064).
- Online rooms close levels nobody is playing, and the game says "online is resting" when the server is busy (SPEC-072).
- Online: a lost gamepad, an error card, a missed round or a dropped phone can no longer leave a kid stuck, and a short drop at the start keeps his kisses (SPEC-068).

### Added

- Settings on the home screen: picture quality, music, sounds, language; the full game and the grown-ups' tools in one place, drawn like the rest of the game; the game tells you when it simplifies the picture (SPEC-075).
- The Android app: the game in a real app that opens offline, fills the phone in landscape, answers the Back button, keeps the saved game across updates and in the family's Google backup, with its own icon and splash, and signed builds in CI (SPEC-054).
- Automatic security checks: every push looks for leaked secrets and known vulnerabilities in the libraries, and every Monday a deeper scan (libraries, code patterns, the whole history, versions that are falling behind) opens a GitHub issue for anything it finds; a monthly update pass and a quarterly review of the whole code are written down (SPEC-053).
- The game page now carries a content security policy: it can load only its own files and talk only to its own online servers (SPEC-053).

### Fixed

- A damaged or odd save can no longer stop the game from starting, and a rollback keeps newer data (SPEC-066).
- Online: a hug you saw land is no longer turned into a push, and a kid who ran away is not pushed by a chasing Dad; in every game, from the last hug on (the hug's end, Dad's kind walk home, the coin rain's wait) the lying timer, the walk home, the rest timer and Dad's house stand still (a friend lying down at the last hug no longer loses the "nobody rested" star) (SPEC-067).
- On the weakest phones, lowering the picture quality in the middle of a level no longer freezes the game or leaves a world half drawn, and a level that fails to build or a picture-quality switch that fails no longer leaves a broken screen (SPEC-069).
- Redrawn pictures and icons now show in the installed app after an update, music you played stays playable offline after an update, and room invitation codes are no longer kept on the device (SPEC-070; installed apps download the pictures and sounds once more after this update).
- Two open game windows no longer overwrite each other's progress (SPEC-071).

## [1.0.0] - 2026-11-30

### Added

- Online: a new version no longer locks out older ones unless the shared game (the levels, the walk, what is drawn) changed; a game that is behind the server, or ahead of it, is told so before a room starts, and a level a game builds differently is left cleanly while the others play on (SPEC-060).
- Coin rain: after beating level 20 of a world, coins fall around each kid for 5 seconds — collect as many as you can (online too, each kid keeps his own; a replay rains half) (SPEC-051).
- Real sounds for the world tricks and items (a louder splash in the puddles, sprinkler, truck, bell, wave, crunch, kick, bonk, whee, munch, freeze), quiet sounds when a friend joins or leaves the online lobby, and pictures in the game's style instead of emoji on the online screens and the home Online button (SPEC-052).
- The game and its online rooms now live on Cloudflare: kids in different homes can play together at
  https://play.bebebe-atrapar.workers.dev/, every release goes out in one step (the server first, then the site), the old
  GitHub address hands each device's progress over to the new one, and the server keeps nothing but the open room
  (SPEC-014).
- Online rooms on your own computer: up to five kids on separate devices play one level together against Dad, joined by a
  short room code; empty places are bots, the room creator picks the level and can lock the room or remove a player, and
  friends get the coins for their own hugs. The public server comes next (SPEC-013).
- Play through together online: friends play the room creator's levels one after another on his map, only his stars and new
  levels change, every friend adds a bonus to the level's coins, and the creator chooses how much of them goes to the friends
  (SPEC-046).
- Sound and music: real cartoon sounds for everything that happens, jingles on the result screens, music in the menus and in every world that changes smoothly between screens and is
  quieter during play, Music and Sounds switches on the home screen (also keys `N` / `M` and the grown-ups page), and it all works offline after the first visit (SPEC-047).
- The game works offline from the very first launch, shows a calm "Oops" card instead of freezing, keeps
  safer saves with backups, and has a "For grown-ups" page with the progress code and the game's version (SPEC-025).
- Code checks on every push: ESLint over the game, the scripts and the tests, Prettier for the configs and docs, and type
  checks from JSDoc comments (`npm run lint`, `npm run typecheck`) (SPEC-025).
- A game version (`1.0.0-dev`) on the "For grown-ups" page and in the error log; the offline cache version follows it by
  itself, so no update is ever stuck on an old cache (SPEC-025).
- This changelog, a release guide with a rollback plan, Dependabot for the tools, and a rule that `master` can't be
  force-pushed or deleted (SPEC-025).
- Kids' feedback, round 2: a 👣 tiptoe button on touch screens and a Dad who doesn't hear every step, a new How to play
  page with Pictures and Practice, comic words written inside the drawn bubbles, a language screen on the very first
  launch, "Character" on the win and lose screens, and our own drawn icons instead of emoji (SPEC-032).
- A "How to play" card after the first comic, one big picture in the "How it began" story, softer words about falling
  down, "Get for 🪙" instead of "Buy", "Reset progress" moved behind the grown-ups question, a roomier win title, and
  "Leave the game?" when Back is pressed on the home screen (SPEC-033).

### Changed

- A whole-code review before the Google Play release: a threat model, stress and abuse tests of the online server, and a release checklist; the fixes follow in the next updates (SPEC-057).
- Online: the room goes in clear steps — choose the level, then invite friends with the room code and wait for them, then play; each kid's own hero stands in his place, and two-word names fit on a phone (SPEC-063).
- CI: the full test suite runs once per spec, and a merge is not tested twice (SPEC-058).
- Small fixes and new pictures: a first-launch tutorial that was left in the middle is offered once more ("Shall we finish learning how to play?"); the game no longer stutters on 59.94 / 60.05 Hz screens; the desktop Back button and Alt+Left no longer reopen the Leave dialog; "… is open!" shows after a quick Retry; new mittens are worn at once; new Skip and Music icons; the level maps show each world's own houses; the smallest checked screen is 640×360 (SPEC-049).
- The game now runs in fixed 1/60 s steps, so it plays the same on every screen, a slow phone or a fast tablet (SPEC-034).
- The texts now talk about Dad and the kids: the How to play rules, the lose title ("Dad is still grumpy…") and the
  wardrobe column ("Grumpy dad") no longer say "the Big One" (SPEC-035).
- The kids' rule: while a friend is helping a fallen kid up, that kid's "go home" timer stops (a green ring shows it), and
  it goes on from where it stopped if the friend runs away (SPEC-036).
- Dad no longer stands frozen when his way is blocked: he picks a new place he can reach and walks around a fallen kid;
  a new check plays every level to make sure he never stalls again (SPEC-037).
- Phones and tablets: a second finger no longer stops the hero, turning the phone upright pauses the game, tablets
  play in portrait, the fullscreen button hides where it can't work, and the app says when a new version is ready (SPEC-038).
- Faster, steadier checks behind the scenes: each push is tested in under 10 minutes (was 21–25), a release no longer makes
  the installed app download the whole game again, and the code has no import loops (SPEC-039).
- Lighter on weak phones and tablets: pictures load per screen (a quarter of the memory at start), the 3D draws far fewer
  pieces and only when it can be seen, a new world starts without a stutter, and the picture quality steps down by itself
  on slow devices (Auto / High / Medium / Low on the grown-ups page) (SPEC-040).
- A richer Upgrades page (bigger pictures, level pips, the effect now → next, a MAX ribbon), a little map of the level on
  every level card (with the boss on level 20), and the ninja band and overalls straps now look right (SPEC-041).
- Every world has its own trick: splashy puddles in the Park, sprinklers in the Field, an ice-cream truck to hide behind
  in the City, a school bell that makes everyone freeze, waves on the Beach and footprints in the Winter snow, with a
  "New here!" card the first time and a ? button on the level card (SPEC-042).
- Every world has its own item next to the banana: a football to kick at Dad, a cupcake he stops to eat, a paper plane
  he turns to watch, a slippery watermelon slice and snowballs that freeze him for a moment (SPEC-043).
- Every world has its own houses: a treehouse, a team dugout, a corner shop, a school bus, a beach hut and an igloo for
  the kids, and a messy shed, hut, garage, caretaker's room, shack and log cabin for Dad (SPEC-044).
- No more flashing pictures between screens: a screen waits a moment for its picture and the next one loads ahead; the
  "New here!" card now shows on its own after Play; even padding on Dad's anger plate; Dad's name tag no longer hides
  under the team chips (SPEC-048).
- Groundwork for a "Full game" in the future apps (the Park free, one purchase for the rest): switched off on the web,
  where everything stays free; a grown-ups section shows what it will open, with the buttons disabled (SPEC-045).
- Small fixes, polish and new pictures: the level-map stops and path stay off the houses of every world's picture, the
  lobby map draws the boss and the "done" stamp like the menu map, the Online button is hidden until there is a server,
  the boss and bonus-world pictures show the world houses, a friend left on the online win screen gets a "started the next
  level" card with a 5-second Join countdown, the room keeps its level when the crown passes, the online win screen no
  longer flashes the level first, and Escape / Back / pad B close any card the same way (SPEC-050).

### Fixed

- Online: legs run at the right speed, stars and hugs answer at once, Dad pushes only when he really reaches you (SPEC-062).
- Online rooms work on the live site again: creating a room no longer fails with "Something went wrong" (the server addresses lost a stray `/ws`), every release now creates and leaves a room on the live site before it counts as green, and the Online button is a painted violet button like the others (SPEC-059).

## [1.0.0-dev] - what is in the game today

The first written-down state of the game, made by Andrei and his kids from their scenario and drawings.

### The game

- The team of Little Ones (1–2 players and bots, five in all) against the Big One — Dad. Sneak up behind him and hug
  him to take a heart; if he sees you, he pushes you and your leg breaks, and a friend helps you up. There is no game
  over.
- Dad hears you running near him (an 👂 and a ❓ over his head); tiptoe and he hears nothing.
- Your house is safe; Dad's house is not for you. Bushes hide you. Golden bonus stars give coins.
- Items on the map (boots, a cloak, a shield, bananas…), air kisses that make Dad blush, rescue kits, mittens and mega
  mittens for stronger hugs.
- Dad's anger is his hearts: a red face and steam at first, then hearts, then "Dad is kind again!" and he walks home.

### Worlds and levels

- Six worlds of 20 levels each, opening one after another: Park, Football field, City, School, then the bonus Beach
  and Winter. Every level is made fresh from a seed, with its own layout (meadow, maze, village, river, rooms, arena).
- A boss on level 20 of the Park, the Football field and the City, and the grumpiest dad at the end of School.
- Stars for each level (win, fast, nobody rested) and a level map with a winding path, locks and a bouncing next level.

### Story and tutorial

- The comic "How it began" on the very first launch, a picture before each boss, "How it ended" and a thank-you card;
  every scene can be watched again in Story.
- A short tutorial with two practice games that change nothing in your progress; ▶ Practice plays it again.

### Character and shop

- Coins from every level; a shop with items, upgrades and a wardrobe of hats, jackets, pants and looks for Dad.
- Names for the players, Dad and the bots.

### Everywhere

- English, Spanish (Argentina), Portuguese (Brazil) and Russian.
- Keyboard, gamepad and touch; a phone layout with a stick, a mini-map and a camera that follows you.
- Drawn art for menus, items and the comic (every picture has a code-drawn fallback); a cartoon 3D look.
- Works offline as an installed app (PWA); nothing is loaded from the internet and nothing is sent anywhere.
- Safe saves: one versioned save with backups, automatic recovery, a parents' progress code to move to a new device,
  undo for a reset, and "Erase all data" behind a grown-ups question.
- A calm "Oops" card instead of a frozen screen, the game pauses when the app is hidden, and it survives a lost
  graphics context.
