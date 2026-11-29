# Releases and rollback

How a version of BeBeBe Atrapar is released, and how a bad deploy is rolled back (SPEC-025 AC 13). The deploy itself
does not change: every push to `master` is tested and deployed by `.github/workflows/release.yml` (SPEC-014: the release train, on Cloudflare). A release only gives one
of those deploys a version number, a changelog entry and a git tag.

## Versions

- The version is `package.json` `version` ([semver](https://semver.org/)). Between releases it is a pre-release such as
  `1.0.0-dev` or `1.1.0-dev`.
- `npm run precache` copies it into the `<meta name="game-version">` of `index.html` (SPEC-039: no module holds it) and derives the service worker's `SW_VERSION`
  (`bebebe-<version>-b<SW_BUILD>`, CLAUDE.md hard rule 8). Nobody edits either by hand.
- The "For grown-ups" page and the error log show `<version>+<SRC_HASH>`. The hash names the exact module set, because a
  `-dev` version covers many deploys.
- `CHANGELOG.md` ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)): every spec adds a line under **Unreleased**
  when it closes (the run templates say so).

## Making a release

A release runs on its own spec branch, like any other change (CLAUDE.md "Workflow").

1. Check that `CHANGELOG.md` **Unreleased** lists what the release brings, in plain words.
2. `npm run release -- X.Y.Z`. It sets the version in `package.json`, moves the Unreleased lines under
   `## [X.Y.Z] - <today>` and runs `npm run precache`, which rewrites the game-version meta of `index.html` and `SW_VERSION`. Use `--dry` first to
   see what it would do.
3. Commit (`package.json`, `CHANGELOG.md`, `index.html`, `sw.js`), push the branch, and wait for a green
   Tests run. Then merge into `master` as usual. The Release run deploys it.
4. When the Release run is green, tag the merge commit and push the tag (a tag only, never a branch):
   `git tag -a vX.Y.Z -m "vX.Y.Z" <merge sha>`, then `git push origin vX.Y.Z`. A release tag is never moved or deleted: the
   ruleset `.github/rulesets/tags.json` blocks that once Andrei has applied it (next to the `master` ruleset; CLAUDE.md).
5. Start the next pre-release on the next spec: `npm run release -- X.Y.(Z+1)-dev`. A pre-release version only changes the
   version and leaves the changelog alone.

Note: a new version changes `SW_VERSION`, which names the src and assets caches (`<SW_VERSION>-src-…`,
`<SW_VERSION>-assets-…`). So after every release, installed apps download all the modules and all the sprites once more, even the
unchanged ones. three.js has its own cache and is not downloaded again. (BACKLOG: name those caches by the build counter only.)

## Rollback

### 1. Which commit is live?

- `curl -s https://play.bebebe-atrapar.workers.dev/version.txt` prints the sha of the deployed commit (the `build`
  job stamps it, and the `deploy-site` job checks it).
- `git describe --tags <sha>` gives the nearest release tag. On a device, the "For grown-ups" page shows the version.
- `gh run list --workflow release.yml --limit 5` lists the recent deploys and their commits.

### 2. Redeploy a known-good tag (fast, temporary)

`gh workflow run release.yml --ref master -f ref=vX.Y.Z` (the `ref` input defaults to `master`: a bare `gh workflow run release.yml --ref master` redeploys `master`'s tested HEAD)

- The workflow comes from `master`. The `ref` input (SPEC-025 AC 13) makes it test, build and deploy that tag. The first job
  resolves the tag to its commit sha once. The sharded tests run on that sha, then its site is built, deployed and checked
  (`version.txt` = that sha). The online server is redeployed too when production does not run that commit's server code (`-f server=auto`, the default; `force` always, `skip` never — safe only when nothing under `online/` or `src/core/deploy.js` changed since the live server's sha, and no core or translation file either: otherwise the site would run ahead of the server, and the `deploy-site` guard stops it). The oldest ref it can deploy is the tag `v0.1.0`.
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

## The release train, the server and the rollback (SPEC-014)

**What a push to `master` does** (`.github/workflows/release.yml`): resolve the commit once, test it, build the site, then — only when production does not already run this commit's server code — deploy the
server to **staging**, smoke it, deploy **production**, smoke it; then the site Worker `play`, the live check (`version.txt` = the sha) and a Playwright smoke on the live URL (the menu, **a room created through the Online screen and left again** (SPEC-059: a site whose client cannot reach its server is a red release), a practice level, the offline second load). The smoke plays **8 seconds of a
room, not a whole level** (a level takes minutes; the Room's end of level is covered by the Node tests). "Does the server need a deploy" is decided from **what production runs**, not from the diff of the last push:
`scripts/release-scope.js` reads `GET /health` of production — `core` (CORE_BUILD), `protocol`, `sha` (the commit `wrangler deploy --var SERVER_SHA:<sha>` gave it) — and deploys when production is unreachable, runs
another core or protocol, does not say its commit, or when `online/**`, `src/core/**` (`deploy.js` too) or `src/i18n.js` changed since that commit. A red build never pushes the server (`staging` waits for `build`),
and the first step of `deploy-site` fails unless production's `/health.core` is this commit's CORE_BUILD: **the live site never runs a client newer than the live server.** A hand-started run takes
`server: auto` (the same check; the default), `skip` (only safe when nothing under `online/` or `src/core/deploy.js` changed since the live server's sha) or `force`.

**The protocol grace is smaller than it looks.** The Room accepts the previous `protocol` for 30 days after a bump (AC 8), but it also requires the exact `CORE_BUILD`: any change of the core or the texts refuses
older clients whatever the protocol. Installed apps (no `Update now` button in a store build) that have not updated cannot play online until they do. See BACKLOG "serve the previous core".

**Rollback targets.** The oldest ref `release.yml` can deploy is the **SPEC-014 merge (tag `v0.1.0`)**: an older one has no site Worker, no production environment and none of the scripts, and the first step of **Online play (SPEC-059):** a tag from before the SPEC-059 merge ships `/ws` server addresses, so no online room can be created on it, and its live smoke has no room step; the oldest target with working online play is the first tag after the SPEC-059 merge (the v1.0.0 release).
`resolve` fails with a message that says so. Durable Object **migrations are append-only** (`tests/fixtures/do-migrations.json`, a test compares the three environments with it): a rollback to a commit with the
same migrations just redeploys; a migration is never edited, renamed or removed.

**When production was deployed but the smoke or the site job failed.** The server is live and the site is the old one (the guard keeps a new site from following a missing server). Look at the failed step; then either
fix forward (a new push) or put the previous server back by hand while the migrations are unchanged: `wrangler rollback --env production` from `online/` (it re-activates the previous Worker version; it fails by itself if
a migration is between the two versions — then redeploy the previous commit by `gh workflow run release.yml --ref master -f ref=vX.Y.Z -f server=force`). Staging is not user-facing: a red staging run needs no rollback.

**The visibility change (AC 14) has preconditions** (Andrei does it, not a run). On a **private** repository on GitHub Free: (1) the rulesets `master.json` / `tags.json` are **not enforced** (rulesets need a paid plan
on private repositories), so the protection of `master` and of the release tags is by discipline until then; (2) Actions minutes are limited to 2,000 a month — see the next section: at the current pace the repository
needs far more, so the cuts below (or a paid plan) come first; (3) Pages cannot serve a private Free repository, so the farewell build must have been live for `FAREWELL_DAYS` (14) before the switch; (4) the secrets
`CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID` stay; (5) Dependabot and the `gh` flows in CLAUDE.md work the same.

## The site move and the farewell window (SPEC-014 AC 13 / 14)

Saves live in the browser per web address, so the new site (`https://play.bebebe-atrapar.workers.dev/`) starts empty unless the old address (`https://andrei-danilin.github.io/bebebe-game/`) hands them over.

**The farewell build** (`npm run site -- --farewell`) is the last thing GitHub Pages serves: a "The game has moved! / Tap to continue" page in four languages, a service worker that replaces the old game's one (it deletes only the `bebebe-` caches and unregisters), the manifest and the icons. The page packs the device's saves into the fragment `#move=…` of the new address (a fragment is never sent to a server) and also shows the same data as the parents' code with a Copy button, because a home-screen app on iOS has its own storage that a link cannot reach. The new site takes the moved save at once on a device with no progress of its own, and otherwise asks behind the grown-ups' gate which progress to keep; a broken or over-`MOVE_MAX` fragment is ignored.

**Deploying it, once** (after the merge's release run is green and the live smoke has passed): `gh workflow run release.yml --ref master -f farewell=true`. That run does only the `farewell` job (the train is skipped) and publishes to GitHub Pages. Check `https://andrei-danilin.github.io/bebebe-game/` shows the moved page. There is no per-push Pages deploy any more.

**The window.** The old address stays up at least `FAREWELL_DAYS` (14) days after that dispatch, so every family device opens it once. Then, in this order:

1. a follow-up commit removes the `farewell` job and the Pages origin from `CFG.ONLINE.ORIGINS` (`src/core/deploy.js`; BACKLOG);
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

A full Tests run is 10 Playwright shards (6 to 11 billable minutes each: 315 to 601 s), the online job (124 s), the stall guard (39 s), lint, typecheck, core and the report: about 90 minutes.
At the pace of that week — a spec a day, several pushes each, red runs included (71 red runs billed 4,001 minutes) — the repository would use about **52,000 minutes a month, 26 times the
2,000**. A steadier pace is easier to count: one spec = about 6 branch pushes (some cancelled, some red: ~55 each ≈ 330) + the merge's run (~90) ≈ **420 minutes**, so 2,000 minutes
are **about 5 specs a month**. The release train adds, per merge to `master`, the `resolve`, `build`, `deploy-site` and `live-smoke` jobs and, when the server changed, `staging` and
`production`: about 10 to 15 minutes more (estimated from the jobs' steps; the first `release.yml` runs will say).

**Over 1,500 a month, so these cuts are proposed (none is made by SPEC-014):**

1. **Do not test `master` again.** A merge to `master` runs the whole suite on a tree that the spec branch's last green run already tested (the run templates merge `master` into the
   branch first, so the merge result is what was tested). `release.yml` could look up a green Tests run of the same tree (`git rev-parse HEAD^{tree}`, `gh run list --workflow tests.yml`)
   and skip its `test` job; a revert, a rollback and a dispatch keep the full run. About 90 minutes saved per merge: a fifth of a spec's 420 minutes.
2. **Shards only on the last push of a spec branch.** The other pushes run lint, typecheck, core and online (about 10 minutes: `lint`, `typecheck`, `core`, `online` took 16, 17, 14 and 124 s)
   and the Playwright shards run when the commit message is `SPEC-NNN: close` or by `workflow_dispatch` (the orchestrator already runs the changed tests locally). 193 runs of 55 minutes
   would have been about 30 full runs and 160 short ones: roughly 2,700 + 1,600 = 4,300 instead of 10,630.
3. **Fewer red runs.** 71 of 309 runs were red and billed 4,001 minutes (29 %): the local `PW_FONT=ci` and `-g "667"` checks of CLAUDE.md are what catches them before a push.
4. **Make a long job shorter or fewer.** Shards of 9 to 10 minutes: the slowest tests (the real-Worker browser tests, SwiftShader pages) could move to the `master` run only.
5. Not a CI change: keep the repository public (nothing is billed), or GitHub Pro / Team for more minutes. SPEC-014 AC 14 leaves visibility to Andrei.

With 1 and 2 together a spec costs about 6 × 12 (short pushes) + 90 (the last push) + 12 (the merge's train) ≈ **175 minutes**: about **11 specs a month** inside 2,000.
Re-measure with `node scripts/ci-minutes.js --days 14` after the first weeks on `release.yml`.
