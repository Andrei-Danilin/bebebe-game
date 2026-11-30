# The release gate (SPEC-057 AC 7)

The checklist a release must pass **before the Google Play release and before every later release** (SPEC-056 AC 13 repeats it; every later release run does too). It is run by Claude Code on the commit that is to be released, and the answers are written in the release run's report with the evidence in the right column. A line that fails stops the release; nothing here is waived by a run, only by Andrei in writing in the report.

First gate: after the follow-up specs of the pre-release review (SPEC-066 to SPEC-072, `docs/reviews/2026-12-prerelease.md`) are merged. Money (section 2) is Andrei's, by hand.

## 1. Checks a run makes

| # | Check | How | Evidence to write down |
|---|---|---|---|
| 1 | **0 open CRITICAL or HIGH findings.** | Read the newest review in `docs/reviews/` and the rows of `specs/BACKLOG.md` that say "from the … review" with severity HIGH or CRITICAL (`grep -n "HIGH\|CRITICAL" specs/BACKLOG.md`): each is struck through with its fix commit or follow-up spec merged, or is a written decision of Andrei. Then `gh issue list --label security --state open` and `--label maintenance`: no open HIGH or critical advisory. | the review file name, the count of HIGH/CRITICAL left (must be 0), the open issue numbers and why they are not HIGH |
| 2 | **SPEC-053's security jobs are green on `master`.** (a) the per-push `security` job of the Tests run of the release commit (gitleaks + `npm audit`); (b) the weekly `security.yml` (OSV, Semgrep, gitleaks over the history, maintenance check). | `gh run list --workflow security.yml --branch master --limit 3 --json conclusion,createdAt,headSha`: the newest completed run is `success` and not older than 8 days; if older, `gh workflow run security.yml --ref master` and watch it. For (a): `gh run view <tests run id>` shows the `security` job `success` (a run that was skipped by the plan is not enough: use the full run of the release commit). | the run ids and dates |
| 3 | **The threat model is written and current.** | `docs/security/threat-model.md` has status "final", every entry point of the code of this release is in section 4 (new ones since the last gate added: `/verify` of SPEC-055, the Android wrapper of SPEC-054, deep links, the update path of SPEC-061), and every risk of section 5 has a decision (a spec, a BACKLOG row or "accepted" with a reason). | the date of the file and the list of entry points added |
| 4 | **The soak passes.** On a **quiet machine** (nothing else running, power plugged in, no other browser, no antivirus scan): `node scripts/soak.js` (about 32 minutes; `--minutes`, `--sample`, `--quality medium`, `--no-online` exist). It writes `reports/soak-<date>.md` and `.json` and exits 0 only if every check passes. **Pass rule** (the spec's, as the script applies it): per world, the last cycle's JS heap, three.js geometries, textures, programs and listeners are within ±10 % of the second cycle's (the first cycle warms the caches); the frame-interval p95 of the last cycle is at most 10 % above the second's; no page error and an empty error log. The first gate's run was on a shared machine and was borderline (heap +8.3 % on average, park +10.5 %, JS frame cost inconclusive): this run must settle it. A heap that still creeps (more than about 0.1 MB a minute and not flattening) is a finding to be explained, not a pass. | `node scripts/soak.js` | the report file, the verdict table, and the machine ("quiet: yes") |
| 5 | **The fast set has no unquarantined flaky test.** | `grep -n "^- Known flaky test:" specs/BACKLOG.md`: every row names a test that is **fixed**, or is quarantined (`test.fixme` / `test.skip` with the issue number in its title) **and** has an open GitHub issue. `npm run test:fast` has no test in that state without an issue. Re-read the last 30 Tests runs of `master` (`gh run list --workflow tests.yml --branch master --limit 30`): a test red twice without a code change is a flaky test; add the row and the issue. | the list (or "none listed" and the runs read) |
| 6 | **The release commit's whole suite is green.** | `node scripts/release-tested.js --commit $(git rev-parse HEAD)` exits 0 (a green **full** Tests run of the commit or of the tree it merged). | the run id |
| 7 | **The repository's rulesets are applied.** | `gh api repos/Andrei-Danilin/bebebe-game/rulesets` lists **master** and **tags** (names from `.github/rulesets/master.json` and `tags.json`). If it lists nothing, Andrei applies them (below). | the two names |
| 8 | **Licences match what ships.** | `THIRD_PARTY_LICENSES.md` matches `npm run site` (three.js MIT only; no font; the audio sources of `audio/src/SOURCES.md`). The ElevenLabs plan of the sound effects is **confirmed** and written in `SOURCES.md` and `THIRD_PARTY_LICENSES.md` (the "to confirm" text is gone), and how the pictures in `art/` were made is written there too (Play asks whether content is AI-generated). | the diff of the two files; the plan name |
| 9 | **The privacy text is in the app and agrees with the server.** | The grown-ups page has the privacy text (SPEC-056 AC; behind the parents' gate, four languages), it equals `docs/server-privacy.md`, and that file says what the game really does (the name field: typed names stay on the device). | the I18N keys and the screenshot |
| 10 | **Nothing debug is left in an enforcing build.** | `CFG.MONETIZATION.enforce === true` implies `debugParam === false` (a test fails otherwise, SPEC-055); `__bb.entitlement.set` and `?full=` do nothing in the store build. Staging is not in the live policy's `connect-src` and `?server=staging` is not honoured on the production host (BACKLOG, security before Play). | the test name |
| 11 | **The server is deployed from this commit.** | The release run's `/health` of production shows this commit's `core`, `protocol` and `sha`. | the `/health` line |

## 2. Andrei's steps before production (money)

Decided by Andrei, 2026-11-30. **A run never changes billing, a limit or an alert; these are made by Andrei in the Cloudflare dashboard.** Until the Google Play release the server stays on Workers **Free**: Free is a hard cap (when the day's quota is used, online stops and nothing is billed), and SPEC-072 makes the game say "online is resting". The Paid plan is needed because online must keep working for many families at once, and because Paid has a spending cap.

1. **Switch the account to Workers Paid** ($5 a month minimum; the change takes effect at once and the first charge is prorated). Menu path: Workers & Pages → Plans (**verify in the dashboard**: the path was not in the pages read on 2026-11-30; billing itself lives at Manage Account → Billing → Subscriptions).
2. **Set a Spend Management limit on Durable Objects only: $10 over the included usage** (Andrei's number, adjustable).
   - Open https://dash.cloudflare.com/?to=/:account/billing (Manage Account → Billing) → **Spend Management** → the **Durable Objects** row → **Edit the spending limit** → **Monthly limit (USD)** = `10` → **Save limit**.
   - The limit counts usage charges **after** the included usage (requests, duration, SQLite rows read and written, KV operations); it does not count storage or the $5 plan fee. It is not a guaranteed maximum invoice.
   - When the limit is reached: new requests through a Durable Object stub are rejected (error text "Exceeded the account's spending cap for Durable Objects."), SQL reads and writes are rejected, storage growth is rejected, new alarms are rejected and pending ones are held. **Open WebSocket messages are not blocked and running requests continue.** Online is then "resting" for new rooms (SPEC-072 shows the message). Resume by raising or removing the limit, or at the next billing period.
   - A limit made in the dashboard has no email recipient (only the CLI sets `notification_email`): use the budget alert below.
   - Docs: https://developers.cloudflare.com/durable-objects/platform/spend-management/ and https://developers.cloudflare.com/billing/manage/spend-management/
3. **A budget email alert at $5.** Manage Account → Billing → **Billable Usage** → **Create budget alert**: Alert name (for example `bebebe usage 5`), Description, **Budget threshold (USD)** = `5`, Email recipients → **Save**. It is account-wide (all usage-based spend), sends one email per billing period and does not block anything. Pay-as-you-go accounts only. Docs: https://developers.cloudflare.com/billing/manage/budget-alerts/
4. **Do NOT set the Workers-wide spending limit.** It would stop every Worker that runs code, the game's site Worker included (static files without Worker code would keep loading; nothing that runs code would). Docs for the record: https://developers.cloudflare.com/workers/platform/spend-management/
5. **Apply the repository rulesets** (never applied; the API lists none today). Master can be force-pushed and the tag `v1.0.0` can be moved until you do:
   ```
   gh api -X POST repos/Andrei-Danilin/bebebe-game/rulesets --input .github/rulesets/master.json
   gh api -X POST repos/Andrei-Danilin/bebebe-game/rulesets --input .github/rulesets/tags.json
   gh api repos/Andrei-Danilin/bebebe-game/rulesets
   ```
6. **Optional, recommended:** put the Cloudflare secrets into a master-only GitHub environment (review 7.9): Settings → Environments → `production` → deployment branches = `master`; move `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` there; the run then adds `environment: production` to the three deploy jobs.
7. **Put the staging key** after SPEC-072: `wrangler secret put METRICS_KEY --env staging` in `online/`.

After step 1 to 3 write the date in the release report. The code side of the limits (rate limits, socket cap, idle levels, "busy" answers) is SPEC-072 and is checked in section 1 line 1.

## 3. The report

The release run's report has one line per check of section 1 (pass, fail, or "Andrei decided: …") and the date of the steps of section 2 that Andrei confirmed. A failing line stops the release.

The next gate review is the quarterly review (`docs/process/maintenance.md`); a gate run does not replace it.
