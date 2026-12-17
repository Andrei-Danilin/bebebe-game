# Releases and rollback

How a version of BeBeBe Atrapar is released, and how a bad deploy is rolled back (SPEC-025 AC 13). The deploy itself
does not change: every push to `master` is tested and deployed by `.github/workflows/release.yml` (SPEC-014: the release train, on Cloudflare). A release only gives one
of those deploys a version number, a changelog entry and a git tag.

## Versions

- The version is `package.json` `version` ([semver](https://semver.org/)). Between releases it is a pre-release such as
  `1.0.0-dev` or `1.1.0-dev`.
- `npm run precache` copies it into the `<meta name="game-version">` of `index.html` (SPEC-039: no module holds it) and derives the service worker's `SW_VERSION`
  (`bebebe-<version>-b<SW_BUILD>`, CLAUDE.md hard rule 8). Nobody edits either by hand.
- The Settings screen, the grown-ups screen and the error log show `<version>+<SRC_HASH>`. The hash names the exact module set, because a
  `-dev` version covers many deploys.
- `CHANGELOG.md` ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)): every spec adds a line under **Unreleased**
  when it closes (the run templates say so).

## Making a release

A release runs on its own spec branch, like any other change (CLAUDE.md "Workflow").

1. Check that `CHANGELOG.md` **Unreleased** lists what the release brings, in plain words.
2. `npm run release -- X.Y.Z`. It sets the version in `package.json`, moves the Unreleased lines under
   `## [X.Y.Z] - <today>` and runs `npm run precache`, which rewrites the game-version meta of `index.html` and `SW_VERSION`. It refuses a plain
   version whose Play release notes (`store/notes/X.Y.Z/{en,es,pt,ru}.txt`, each at most 500 characters, SPEC-056) are not all there: write them first. Use `--dry` first to
   see what it would do.
3. Commit (`package.json`, `CHANGELOG.md`, `index.html`, `sw.js`), push the branch, and wait for a green
   Tests run. Then merge into `master` as usual. The Release run deploys it.
4. When the Release run is green, **run the release gate** (`docs/process/release-gate.md`: the checklist of section 1, with Andrei's steps of section 2 confirmed) on the merge commit. A release here means a tagged version, or an upload to a store; the gate must pass **before the tag** (its line 11 needs the Release run's server to be live, which is why the order is: green run, gate, tag). A failing line stops the release; the report of the gate run is kept with the release notes.
5. Tag the merge commit and push the tag (a tag only, never a branch):
   `git tag -a vX.Y.Z -m "vX.Y.Z" <merge sha>`, then `git push origin vX.Y.Z`. A release tag is never moved or deleted: the
   ruleset `.github/rulesets/tags.json` blocks that once Andrei has applied it (next to the `master` ruleset; CLAUDE.md).
6. Start the next pre-release on the next spec: `npm run release -- X.Y.(Z+1)-dev`. A pre-release version only changes the
   version and leaves the changelog alone.

Note: a new version changes `SW_VERSION` (`bebebe-<version>-b<SW_BUILD>`), but since SPEC-039 it no longer names the caches: the src and assets caches are
`bebebe-b<SW_BUILD>-src-<SRC_HASH>` and `bebebe-b<SW_BUILD>-assets-<ASSETS_HASH>` (and the audio and three.js ones by their own hashes). So a version bump alone re-downloads only `index.html` (the
version meta) and `sw.js`; the modules, sprites and sounds are fetched again only when their content (or the cache strategy, `SW_BUILD`) changed.

## Rollback

### 1. Which commit is live?

- `curl -s https://atrapar.bebebegames.com/version.txt` prints the sha of the deployed commit (the `build`
  job stamps it, and the `deploy-site` job checks it). The old address `https://play.bebebe-atrapar.workers.dev/version.txt` says the same sha (the farewell build; `deploy-farewell`).
- `git describe --tags <sha>` gives the nearest release tag. On a device, the Settings screen and the grown-ups screen show the version.
- `gh run list --workflow release.yml --limit 5` lists the recent deploys and their commits.

Since SPEC-066 the game keeps what a rollback would otherwise cut — the unknown keys of `names` and `outfits`, the levels past the last one of the build, an unknown last world — and drops values nested deeper than `CFG.SAVE_HELD_DEPTH`; a rollback to `v1.0.0` (before SPEC-066) still cuts the first three.

### 2. Redeploy a known-good tag (fast, temporary)

A rollback across a `COMPAT.version` bump leaves site tabs that already run the newer site on "the server is being updated" (`serverOlder`) until they reload: their game is newer than the rolled-back server.

`gh workflow run release.yml --ref master -f ref=vX.Y.Z` (the `ref` input defaults to `master`: a bare `gh workflow run release.yml --ref master` redeploys `master`'s tested HEAD). **This rolls back only the site** (SPEC-061): the Android apps stay on the newer game bundle they have unless `-f app_manifest=rollback:vX.Y.Z` is also given (or `hold`): `docs/release-android.md`.

- The workflow comes from `master`. The `ref` input (SPEC-025 AC 13) makes it test, build and deploy that tag. The first job
  resolves the tag to its commit sha once. The sharded tests run on that sha, then its site is built, deployed and checked
  (`version.txt` = that sha). The online server is redeployed too when production does not run that commit's server code (`-f server=auto`, the default; `force` always, `skip` never — it works only when production already runs this commit's server code (nothing under `online/`, `src/core/` or `src/i18n.js` changed since the live server's sha): otherwise the site would run ahead of the server, and the `deploy-site` guard stops it). The oldest ref it can deploy is the SPEC-073 merge or a later tag (Rollback targets, below).
- Release runs share one concurrency group that keeps only one pending run: a push to `master` while the rollback run waits
  replaces it. Check that the rollback run really starts (`gh run list --workflow release.yml --limit 3`), and push nothing to
  `master` until it has finished.
- Watch it: `gh run list --workflow release.yml --limit 1`, then `gh run watch <id> --exit-status`.
- This is temporary. The next push to `master` deploys `master` again. Follow it with a revert (3) or a fix.
- The workflow files are always `master`'s (`--ref master`; `tests.yml` is reused from the same commit). Only the code is
  the ref's. So a commit from before SPEC-025 phase 3 works too, given as a sha (tags start with the first release): it has
  no `npm run typecheck`, and the typecheck job skips it (`--if-present`). The ref still needs `npm run lint`,
  `npm run test:core` and `npm run site`, so nothing older than SPEC-012. For older commits, use a revert (3). A pre-phase-3
  redeploy has not been tried on CI yet.

### 3. Revert (the lasting fix)

- **Decided (D-7, Andrei, 2026-11-26):** when a deploy breaks the game for the kids, a revert of the merge commit may be pushed
  **straight to `master`**: `git revert -m 1 <merge sha>`, message `revert: <what>`, `git push origin master`. No spec branch
  and no branch run, but the Release workflow still runs the sharded tests on it before it deploys (a red test stops the deploy),
  and the deploy's live check waits for that commit. For a faster fix while the tests run, redeploy a known-good tag first (2).
  Never `git push --force`, never rewrite `master`; the real fix afterwards is a normal spec.
- A revert that is not urgent still goes on a spec branch as any change (CLAUDE.md "Workflow"). CI keeps `retries: 0` (D-15): a
  flaky test blocks the deploy and is fixed at the root, not retried.

### 4. Children's saves during a rollback

- A rollback keeps every child's save. Since SPEC-025 phase 2 an older build keeps unknown fields and never downgrades a
  newer save: it plays a save from a newer version and writes it back with its own version and every field it had. Coins and
  stars earned in the newer build stay.
- **Exception: a rollback to a build from before Phase 2.** Those builds don't know `bebebe-save`. They read the old keys
  (`bebebe-progress`, `bebebe-outfits`, `bebebe-names`, `bebebe-lang`), which were frozen at the migration, so a child sees
  the progress as it was at the migration. When the game moves forward again, the newer build notices that those keys changed
  (fingerprints) and merges them back: best stars, the higher unlocked level, owned items and seen scenes. But **coins earned
  on the old build in between are not kept**, because coins come from `bebebe-save`. Avoid such a rollback unless the newer
  build is unplayable.
- The installed app follows the deployed site: `index.html` is network-first, so the next online launch runs the
  redeployed version (`tests/pwa.spec.js` "a broken shell is replaced on the next online launch").

## The Android release (SPEC-054)

A `v*` tag (step 5 above) also starts `.github/workflows/android.yml`: it builds an unsigned release AAB, runs the emulator smoke, and the `sign` job signs the bundle with the upload key of the GitHub environment `play-upload` (only for a commit that is on `master`). The signed `release-aab` artifact is kept 90 days. The version must be a plain `X.Y.Z` equal to the tag; `versionCode` comes from it (`docs/android.md` "Versions"). Uploading the AAB to Google Play, the listing and the staged rollout are SPEC-056. Keys, secrets and the device checks: `docs/android.md`.

## The release train, the server and the rollback (SPEC-014)

**What a push to `master` does** (`.github/workflows/release.yml`): resolve the commit once, test it (**unless `tested=true`**, SPEC-058: the merge is exactly the tree that the spec branch's full close run tested green — see "CI minutes" below), build the site, then — only when production does not already run this commit's server code — deploy the
server to **staging**, smoke it, deploy **production**, smoke it; then the site Worker `atrapar` (`atrapar.bebebegames.com`), the live check (`version.txt` = the sha) and a Playwright smoke on the live URL (the menu, **a room created through the Online screen and left again** (SPEC-059: a site whose client cannot reach its server is a red release), a practice level, the offline second load); then, only when that smoke is green, **`deploy-farewell`**: the old Worker `play` (`wrangler.farewell.toml`) gets the farewell build, so the old address never sends a kid to a site that is not live yet (two attempts, then `version.txt` = the sha and the farewell page's marker are checked on the old address). The smoke plays **8 seconds of a
room, not a whole level** (a level takes minutes; the Room's end of level is covered by the Node tests). "Does the server need a deploy" is decided from **what production runs**, not from the diff of the last push:
`scripts/release-scope.js` reads `GET /health` of production — `core` (CORE_BUILD), `protocol`, `sha` (the commit `wrangler deploy --var SERVER_SHA:<sha>` gave it) — and deploys when production is unreachable, runs
another core or protocol, does not say its commit, or when `online/**`, `src/core/**` (`deploy.js` too) or `src/i18n.js` changed since that commit. A red build never pushes the server (`staging` waits for `build`),
and the first step of `deploy-site` fails unless production's `/health.core` is this commit's CORE_BUILD **and** production runs this commit's server code (the `deploy.js` origins, among others): **the live site never runs a client newer than the live server.** A hand-started run takes
`server: auto` (the same check; the default), `skip` (works only when production already runs this commit's server code: nothing under `online/`, `src/core/` or `src/i18n.js` changed since the live server's sha; otherwise the guard fails the site job) or `force`.

**The guard waits for the commit (SPEC-079).** `scripts/release-scope.js --guard` asks `/health` every 5 s for up to 60 s and passes only when the train's own rule (`decide`) says production runs this commit's server code, not merely this commit's core: a server deploy that changes `deploy.js` or `online/` but not the core reaches the locations one by one, and the first answers come from the previous Worker version.

**Cloudflare's injected beacon (SPEC-079).** On the custom domain Cloudflare's edge adds its Web Analytics script (`static.cloudflareinsights.com/beacon.min.js`) to the HTML although RUM is off in the dashboard (a known Workers custom-domain bug). The shell (`/` and `/index.html`) is served with `Cache-Control: no-cache, no-transform` to keep the edge from rewriting it, and the CSP blocks the script if it is added anyway, so nothing loads and nothing is sent. The page `v1-2d/` has no CSP `script-src` and the beacon would run there, so the site does not ship it any more (it stays in the repository, frozen). `scripts/live-smoke.js` prints that one blocked-script console error as a `warn` line; any other console error, or a finished request to `cloudflareinsights.com` or to the site's own `/cdn-cgi/` (the beacon or an edge script ran), fails the smoke.

**Tokens (SPEC-073).** The server jobs use the repository secret `CLOUDFLARE_API_TOKEN`; the two site jobs (`deploy-site`, `deploy-farewell`) use `CLOUDFLARE_SITE_API_TOKEN` (Workers Scripts edit + Zone Read, Workers Routes Edit and DNS Edit for the zone `bebebegames.com` only) and fall back to `CLOUDFLARE_API_TOKEN` until that secret exists, so the DNS power of the zone is kept away from the server jobs.

**The first deploy of the custom domain (SPEC-073).** Wrangler creates the domain `atrapar.bebebegames.com` (DNS record and certificate) in the first `deploy-site`. The certificate can take longer than the 5-minute live check: a red `deploy-site` whose log shows the deploy itself succeeded and only the live check timed out is the glitch case, `gh run rerun <id> --failed` once (the conditions of CLAUDE.md step 8). An **authorization error from wrangler** (the token lacks the zone permissions) is not a glitch: stop, do not retry, and tell Andrei to fix the token.

**Secrets of the servers (SPEC-072).** `GET /metrics` of staging and of production answers only with the secret `METRICS_KEY` in the `X-Metrics-Key` header (404 without it): after the SPEC-072 merge Andrei puts staging's once, `wrangler secret put METRICS_KEY --env staging` from `online/` (production's is already there; a secret survives deploys; `docs/process/release-gate.md` section 2 step 7). Without it staging's `/metrics` is simply a 404 and the load test (`npm run load`) reports no server-side counts; with it, `METRICS_KEY=<the secret> npm run load -- --url wss://…` sends the key as `X-Metrics-Key` (read from the environment, never printed or written to a report).

**Online compatibility (SPEC-060).** The Room no longer requires the exact `CORE_BUILD`: it compares `COMPAT.version` (`src/core/compat.js`), which moves only when the shared online game changes (levels, movement, the snapshot
codec, the vocabulary: `tests/core/compat.test.mjs` fails until the bump is made on purpose). A release that changes only server-side rules, numbers or texts keeps older clients online. **A release that bumps `COMPAT.version`
makes every older site tab and app update before playing online; plan it, and say it in the CHANGELOG** ("Online: older versions must update"). Between a site deploy and its server deploy a newer client sees
"the online game is being updated, try again in a minute" (`serverOlder`).

**When to bump `COMPAT.version`.** When an older client on the newer Room, or a newer client on the older Room, would draw, walk, settle coins or read a result differently, or would send or receive a message or field the
other side rejects or drops while relying on it. That includes changing or removing a field of any server-to-client message (`result`, `roomState`, `snapshot`, `welcome`) and adding a result line reason. Set `COMPAT.probe` without a
bump **only** for a strictly additive, optional change that both ends tolerate (for example a new optional field the other side ignores), and say why in the commit message.

**`PROTOCOL` and the grace.** `CFG.ONLINE.PROTOCOL` is part of the probe, so a `PROTOCOL` bump is always a `COMPAT` bump as well. The 30-day grace of `acceptedProtocol` (the previous protocol keeps working) no longer protects old
clients across it: their hello carries the old `COMPAT.version` and gets `updateRequired`. The grace only keeps the protocol gate itself open; it is not the tool for a change of the wire format.

**Rollback targets (the floor moved with SPEC-073).** `release.yml` refuses a ref from before the SPEC-073 merge (the first step of `resolve` fails with a message that says so: that ref has no `wrangler.farewell.toml`, and deploying it would put the old game on the old address `play` over the farewell page and leave `atrapar.bebebegames.com` as it is). So **`v1.0.0` can no longer be redeployed**; the oldest deployable ref is the SPEC-073 merge or a later tag (`v1.0.0` stays the oldest tag, and the first release with working online play, SPEC-059). **SPEC-073 itself is fixed forward, never reverted**: a revert would remove the farewell config and the check that refuses older refs. Until a tag after SPEC-073 exists, roll back with `-f ref=<the SPEC-073 merge sha>` or with a revert of a **later** spec's merge (`git revert -m 1 <merge>`). Anything older than SPEC-014 has no site Worker, no production environment and none of the scripts; the same step refuses it too. Durable Object **migrations are append-only** (`tests/fixtures/do-migrations.json`, a test compares the three environments with it): a rollback to a commit with the
same migrations just redeploys; a migration is never edited, renamed or removed.

**When production was deployed but the smoke or the site job failed.** The server is live and the site is the old one (the guard keeps a new site from following a missing server). Look at the failed step; then either
fix forward (a new push) or put the previous server back by hand while the migrations are unchanged: `wrangler rollback --env production` from `online/` (it re-activates the previous Worker version; it fails by itself if
a migration is between the two versions — then redeploy the previous commit by `gh workflow run release.yml --ref master -f ref=vX.Y.Z -f server=force`). Staging is not user-facing: a red staging run needs no rollback.

**The visibility change (AC 14) has preconditions** (Andrei does it, not a run). On a **private** repository on GitHub Free: (1) the rulesets `master.json` / `tags.json` are **not enforced** (rulesets need a paid plan
on private repositories), so the protection of `master` and of the release tags is by discipline until then; (2) Actions minutes are limited to 2,000 a month — see the next section: SPEC-058 made the cuts (about 170 minutes a spec, about 10 specs a month once SPEC-053's routines are counted), so the repository fits the limit
at a steady pace, but re-measure first; (3) Pages cannot serve a private Free repository, so the farewell build must have been live for `FAREWELL_DAYS` (14) before the switch; (4) the secrets
`CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_SITE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` stay; (5) Dependabot and the `gh` flows in CLAUDE.md work the same.

## The site move and the farewell window (SPEC-014 AC 13 / 14)

Saves live in the browser per web address, so the new site (`https://atrapar.bebebegames.com/` since SPEC-073; before it `https://play.bebebe-atrapar.workers.dev/`) starts empty unless the old addresses (`https://andrei-danilin.github.io/bebebe-game/` and `https://play.bebebe-atrapar.workers.dev/`) hand them over.

**The farewell build** (`npm run site -- --farewell`; `--out <dir>` and `--stamp <sha>` for the train's `_farewell/`) is what the old addresses serve (GitHub Pages by hand; the Worker `play` by `deploy-farewell` in every release): a "The game has moved! / Tap to continue" page in four languages, a service worker that replaces the old game's one (it deletes only the `bebebe-` caches and unregisters), the manifest and the icons. The page packs the device's saves into the fragment `#move=…` of the new address (a valid `?room=` code of an old room link goes along too; nothing else of the query) (a fragment is never sent to a server) and also shows the same data as the parents' code with a Copy button, because a home-screen app on iOS has its own storage that a link cannot reach. The new site takes the moved save at once on a device with no progress of its own, and otherwise asks behind the grown-ups' gate which progress to keep; a broken or over-`MOVE_MAX` fragment is ignored.

**Deploying it, once** (after the merge's release run is green and the live smoke has passed): `gh workflow run release.yml --ref master -f farewell=true`. That run does only the `farewell` job (the train is skipped) and publishes to GitHub Pages; its page points straight to `atrapar.bebebegames.com`. Check `https://andrei-danilin.github.io/bebebe-game/` shows the moved page. There is no per-push Pages deploy any more. The old Worker address needs no dispatch: `deploy-farewell` of the release run serves it. After the SPEC-073 release, check once on a phone that a device with progress at the old address taps the page and lands on the new one with its stars and coins.

**The window.** The old address stays up at least `FAREWELL_DAYS` (14) days after that dispatch, so every family device opens it once. Then, in this order:

1. a follow-up commit removes the `farewell` job and the Pages origin from `CFG.ONLINE.ORIGINS` (`src/core/deploy.js`; BACKLOG); the same window ends the Worker `play` (`wrangler.farewell.toml`, the `deploy-farewell` job and `OLD_SITE_ORIGIN`; its own BACKLOG row);
2. Andrei makes the repository private (he can do it earlier with GitHub Pro). The preconditions are in "The release train" above. A run never changes the visibility.

## CI minutes if the repository becomes private (SPEC-014 AC 15)

GitHub Free gives a **private** repository 2,000 Actions minutes a month on standard runners (a public one is free). Measured on 2026-11-29 with `node scripts/ci-minutes.js --days 8`
from the real runs of `tests.yml`, the Pages workflow (now `release.yml`) and `balance.yml`, billed as GitHub bills: **each job rounded up to a whole minute**, a cancelled run for the
time it ran, a skipped job for nothing. (A public repository's own timing endpoint reports 0 billable ms, so the durations come from the jobs' start and end times.)

| What                                                         | Runs in 8 days                             | Billable minutes | Per run                                                                             |
| ------------------------------------------------------------ | ------------------------------------------ | ---------------- | ----------------------------------------------------------------------------------- |
| Tests on a push of a spec branch                             | 193 (43 cancelled by a newer push, 50 red) | 10,630           | 55 on average; **89 for a full run** (30 of them), 58 for a green one               |
| Tests on a Dependabot PR                                     | 2                                          | 144              | 72                                                                                  |
| Pages deploys on a push to `master` (tests + build + deploy) | 75                                         | 2,768            | 37 on average, **88 for a full one** (7 of them: the early deploys ran fewer tests) |
| Pages deploys by hand (rollbacks, re-runs)                   | 10                                         | 339              | 34                                                                                  |
| Balance report                                               | 29                                         | 55               | 2                                                                                   |
| **All**                                                      | **309**                                    | **13,936**       |                                                                                     |

A full Tests run is 10 Playwright shards (6 to 11 billable minutes each: 315 to 601 s), the online job (124 s), the stall guard (39 s), lint, quality (SPEC-065: about 40 s, one billed minute), typecheck, core and the report: about 90 minutes.
At the pace of that week — a spec a day, several pushes each, red runs included (71 red runs billed 4,001 minutes) — the repository would use about **52,000 minutes a month, 26 times the
2,000**. A steadier pace is easier to count: one spec = about 6 branch pushes (some cancelled, some red: ~55 each ≈ 330) + the merge's run (~90) ≈ **420 minutes**, so 2,000 minutes
are **about 5 specs a month**. The release train adds, per merge to `master`, the `resolve`, `build`, `deploy-site` and `live-smoke` jobs and, when the server changed, `staging` and
`production`: about 10 to 15 minutes more (estimated from the jobs' steps; the first `release.yml` runs will say).

**Over 1,500 a month, so these cuts were proposed by SPEC-014. SPEC-058 (Andrei, 2026-11-29) made 1, 2 and 3, for time as much as for minutes; the repository stays public for now:**

1. **Do not test `master` again — made.** The `resolve` job of `release.yml` runs `scripts/release-tested.js` (output `tested`). `tested=true` only for a push to `master` whose commit has two parents, whose tree
   equals the second parent's tree (the merge changed nothing compared with the branch head), and whose second parent's **newest full Tests run that checked out exactly that commit** (event `push` or `workflow_dispatch`: the run of a Dependabot pull request tested another tree) is
   completed and green with a successful `report` job ("merge reports"; a quick run skips that job, so it is passed over; an older green run never outvotes a newer red one). Then the `test` job is skipped ("skipped: tested on the branch") and every job after it accepts exactly that skip; a `test` job that failed or was
   cancelled still stops every deploy. A revert pushed to `master`, a Dependabot `deps:` merge, a dispatch or rollback, a `master` that moved between the close push and the merge, and any `gh` or API error
   give `tested=false` and the full run as before. About 90 minutes and 10–15 minutes of waiting saved per merge.
2. **Shards once per spec — made, by the content of the tree, not by the commit message.** The first job of `tests.yml`, `plan` (`scripts/ci-plan.js`), says quick or full. A push of a spec branch is
   **quick** — `lint`, `quality` (SPEC-065: complexity, copies and dead code against the ratchet, one billed minute), `typecheck`, `core`, `online`, `stall` and `security` (SPEC-053: gitleaks + `npm audit`, one billed minute) run, the 10 shards and the report are skipped (skipped, not failed: `gh run watch --exit-status` works as before) — about 9 to 11 billable
   minutes. It is **full** when the spec is closed in the tree (no `specs/SPEC-NNN-*.md` and one in `specs/_archive/`: what `SPEC-NNN: close` makes, still true after the merge of `master` that follows it), the
   last commit of the push has `[full ci]`, the event is not a push (Dependabot, `workflow_dispatch`, called from `release.yml`), or the script cannot decide (it fails to full). So the close push is the merge gate.
3. **Fewer red runs — made.** `npm run prepush` (lint + typecheck + core tests + `npm run checks`: module hashes, the shard plan and the numbers section, + `npm run quality`: about a minute and a half) before **every** push (the `lint` job runs `checks` too, so a quick run catches them); the merge gate is `node scripts/release-tested.js --commit <sha>` (green AND full); the local `PW_FONT=ci` and `-g "667"` checks of CLAUDE.md stay.
4. **Not done: move the slowest browser tests to the `master` run.** With cut 1 `master` usually does not run the suite at all, so those tests would never run.
5. Not a CI change: keep the repository public (nothing is billed), or GitHub Pro / Team for more minutes. SPEC-014 AC 14 leaves visibility to Andrei.

**Tried and dropped (SPEC-058 AC 11): the shards in the Playwright container image.** The `test` job was run in `mcr.microsoft.com/playwright:v1.65.1-noble` (pinned by digest, the default sans checked to be DejaVu
Sans: it was, and no test changed). Measured on two full runs of the same commit with the same shard plan (average of the 10 shard jobs, start to end):

| Step (average per shard job)                      | Runner, run 46309987549 | Runner, release run 46306966873 | Container, run 46312015053 |
| ------------------------------------------------- | ----------------------- | ------------------------------- | -------------------------- |
| apt libraries (`playwright install-deps`)         | 16.7 s                  | 10.8 s                          | none                       |
| browser cache restore (Chromium itself is cached) | 4.2 s                   | 3.6 s                           | none                       |
| checkout + setup-node + `npm ci`                  | about 10 s              | about 6.5 s                     | about the same             |
| the tests of the shard                            | 361 to 858 s            | 403 to 603 s                    |                            |
| **whole shard job, average**                      | **553.2 s**             | **531 s**                       | **559.7 s**                |

Container shard jobs: 776, 641, 509, 628, 425, 603, 504, 487, 502, 522 s. The image saved the 15 to 21 s of apt and cache restore and spent more than that on pulling its 1 GB (compressed), so the jobs were 6.5 s
**slower** than the baseline, against the bar of at least 60 s saved. **Decision: dropped**, nothing else changed. The apt step is only 11 to 17 s and the browsers are cached, so there was little to win;
the apt-hang protection of SPEC-039 (a 4 minute limit and one retry, then the runner's third-party apt sources dropped) stays. The experiment is in git history (`b797091`, reverted).

**A spec now costs** about 6 quick pushes × 11 (66) + the close run (about 91) + the merge's train without tests (about 12) ≈ **170 minutes** (before SPEC-058: about 420). SPEC-053 adds routines that also bill (the table below), so of 2,000 minutes a month about 250 go to them and 2,000 minutes are about **10 specs a month** (was about 12).
One `[full ci]` run before the close, allowed once for a spec that changed many screens or shared UI code, adds about 90 (≈ 250). An estimate from the numbers above, not a measurement.
Re-measure with `node scripts/ci-minutes.js --days 14` after two weeks on the new rules (BACKLOG).

**What the security and maintenance routine adds (SPEC-053; estimates from the jobs' steps, to be re-measured with `ci-minutes.js` after the first month):**

| What                                                   | Per time                                                                   | Per month (billed)           |
| ------------------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------- |
| the per-push `security` job of `tests.yml`             | +1 minute on every Tests run (it is its own job)                           | in the per-spec figure above |
| the weekly `security.yml` (five jobs, each rounded up) | about 7–8 minutes a Monday                                                 | about 33                     |
| the monthly maintenance pass (`RUN_MAINTENANCE.md`)    | a spec of its own: about 160 minutes (quick pushes + the full close run)   | about 160                    |
| the quarterly whole-code review (`RUN_REVIEW.md`)      | about 160 minutes a quarter (its report branch is a spec of the same size) | about 53                     |
| **Together**                                           |                                                                            | **about 250**                |

The weekly scan also reads every pushed branch (a planted test secret on a remote branch stays red until the branch is deleted), and a `SPEC-*` push that changes `security.yml` or `security/` runs it once more (another 7–8).
