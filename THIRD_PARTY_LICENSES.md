# Third-party licences

Code by other people that ships with BeBeBe Atrapar (the site `npm run site` builds, the installed app). Everything else in the
game is written for it. Dev-only tools (Playwright, ESLint, sharp, …) are not shipped and are not listed here, except the three of the quality gates below.

| Component | Version | Files | Licence | Source |
|---|---|---|---|---|
| three.js | r187 (`three@0.187.0`) | `vendor/three/three.module.js`, `vendor/three/three.core.js` | MIT — `vendor/three/LICENSE` (copyright 2010–2026 three.js authors) | jsDelivr's minified copies (`three.module.min.js`, `three.core.min.js`) of the npm package `three@0.187.0` build files `build/three.module.js` and `build/three.core.js`, written by `npm run vendor:three` |
| @capgo/capacitor-updater | 8.54.2 | its Android code (Java), built into the Android app by gradle (`android/capacitor.settings.gradle`); nothing of it is on the site | MPL-2.0 (file-level copyleft: its files are used unchanged, so there is nothing of ours to publish; the source is the project's) | https://github.com/Cap-go/capacitor-updater |

## three.js

- **What:** the 3D engine (WebGL renderer, scene, materials). The game imports it by the bare name `"three"`; the import map of
  `index.html` points that name at `./vendor/three/three.module.js` (SPEC-025 AC 1), so nothing is loaded from the internet.
- **Which files:** the npm package of r187 ships no minified build, so the vendored files are the minified copies of the two
  build files that jsDelivr generates with Terser (`three.module.min.js`, `three.core.min.js` of `three@0.187.0`), stored
  under the original names because the minified module imports `./three.core.js`. Their headers are kept: jsDelivr's note
  and three.js's `@license` header (MIT, SPDX identifier). Nothing else is changed. `npm run vendor:three`
  (`scripts/vendor-three.js`) re-creates them from the version `package.json` pins and runs `npm run precache`. `vendor/three/package.json` only tells
  Node the files are ES modules (as `src/package.json` does).
- **Licence:** MIT, full text in `vendor/three/LICENSE` (copied from the npm package).
- **Version check:** `tests/pwa.spec.js` "the vendored three.js is the version of package.json and the service worker" — the
  vendored `REVISION` equals the minor version of `three` in `package.json` and `node_modules`, and the vendored module exports
  exactly what the npm build exports. A new three.js version is a spec of its own: new vendored files, this table, and
  `npm run precache` (the service worker's three.js cache is named by the version).

## @capgo/capacitor-updater (SPEC-061)

- **What:** the Android app's game updates and Google Play's in-app update, in one Capacitor plugin. **Manual mode** with our own server: `capacitor.config.json` turns the plugin's automatic updates off and empties the three addresses it would
  otherwise talk to (`updateUrl`, `statsUrl`, `channelUrl`: its default is Capgo's cloud), so it sends nothing anywhere; the app downloads from our own site and the page verifies the ECDSA P-256 signature before it asks the plugin to
  download (`src/client/app-update.js`, `scripts/app-bundle.js`). No Capgo account, channel or statistics. Play's in-app update calls (`com.google.android.play:app-update`, Google's library, pulled in by the plugin) are part of it.
- **Licence:** MPL-2.0. We use the files unmodified, so the obligation is to keep the licence notice (this file) and to not hide the source: it is public at the link above. Pinned to an exact version in `package.json`; Dependabot
  proposes its updates with the other dev dependencies, and a change of the plugin or of our Java code moves `android/native-version.json` (`node scripts/native-version.js --update`).
- **Check:** `tests/native.spec.js` (the installed package says MPL-2.0 and the pinned version), `tests/core/app-updater-config.test.mjs` (the settings, the pin, this table).

## Dev tools of the quality gates (SPEC-065) — not shipped

Not part of the site and not in the installed app: dev dependencies that `npm run quality` and the `quality` CI job run (`npm ci` installs them; nothing from them is loaded by the game or copied into `_site/`).
They are listed because the repository's licence notice should name every third-party tool whose rules or output decide what may be merged.

| Tool | Version | Used for | Licence |
|---|---|---|---|
| eslint-plugin-sonarjs | 4.2.3 | eight rules (cognitive complexity, identical functions, collapsible ifs, …) of `eslint.config.js` | LGPL-3.0-only (and its dependency `@sonarsource/analyzer-commons-configurations`, also LGPL-3.0-only) — used as an unmodified dev tool, never linked into or shipped with the game |
| knip | 6.49.0 | unused files, exports and dependencies (`knip.jsonc`) | ISC |
| jscpd | 5.4.3 | copied code per folder (a prebuilt native binary from npm, one package per platform) | MIT |

## Audio (`assets/audio/`, made from `audio/src/`)

Not other people's code: the sounds, jingles and music were made for this game by Andrei and the kids, 2026-11-25…27, from the project's audio brief, with paid tools
(`audio/src/SOURCES.md` names the tool of each file). No voice of a real child was uploaded to any tool.

| Files | Made with | Terms |
|---|---|---|
| `theme`, `theme_song` (the melody and lyrics of the song were written for this game) | Suno, Pro plan | made on a paid plan — commercial use allowed (as `audio/src/SOURCES.md` records) |
| `world_field`, `world_city`, `world_school`, `world_beach`, `world_winter`, `boss`, `story` (covers of `theme`) | Suno, Pro plan | the same |
| all sound effects and the jingles `win`, `lose`, `boss_sting`, `world_open` | ElevenLabs Sound Effects, paid plan | made on a paid plan (confirmed by Andrei, 2026-12-17), commercial use allowed; the same for the later effects of SPEC-052 and SPEC-087 (`snore`, `cheer`) |

The files in `assets/audio/` are MP3 conversions of these sources (`npm run audio`, `docs/audio.md`); nothing is loaded from another host.

## Pictures (`assets/*.webp`, made from `art/`)

Not other people's work: the pictures in `art/` (characters, worlds, cards, the icon) were generated with AI tools by Andrei from the kids' own reference drawings, for this game (Andrei, 2026-12-17; Play asks whether content is AI-generated: yes, from our own drawings). The Play feature graphic `art/27_banner_title.webp` (the scene and its comic title lettering) was generated the same way, with Google Gemini on a paid plan (Andrei, 2026-12-20), and so was the sheet of the banana snake's hiding places `art/59_snake_covers.webp` and the football-field pair `art/60_snake_field_bag.webp` / `art/61_snake_field_out.webp` (Google Gemini, paid plan; Andrei, 2026-12-21). `npm run assets` turns them into `assets/*.webp` (`docs/architecture/look-art.md` "Art"); nothing is loaded from another host.

