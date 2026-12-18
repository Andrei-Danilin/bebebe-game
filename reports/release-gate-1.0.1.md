# Release gate — v1.0.1 (2026-12-17)

The gate of `docs/process/release-gate.md`, run on the release commit **c46cf30** ("Merge release v1.0.1", tag `v1.0.1`). v1.0.1 is for Google Play **internal testing only** (Andrei, 2026-12-17); production waits for the next gate.

| # | Check | Result | Evidence |
|---|---|---|---|
| 1 | 0 open CRITICAL/HIGH | pass | `grep "review, HIGH,"`, `"review, CRITICAL,"`, `"review, BLOCKER,"` over the non-struck BACKLOG rows: none. The 15 open `(release review, RR-…)` rows were checked against the code: 14 struck with their specs and tests (commits a6b4b38, d0e2d71 — RR-52's tail: the farewell page's privacy note); RR-81 (MEDIUM, CI time) stays open, not a gate line. Open issues: only #2 (`maintenance`, versions behind: Capacitor 9, Node 26 — not an advisory). Security issues #3, #9, #10, #11 closed by the 2026-12 maintenance pass (7f62045). |
| 2 | Security jobs green on master | pass | `security.yml` run 50175776376 on 7f62045 (2026-12-17): OSV, Semgrep, gitleaks history, maintenance check — success. The `security` job of the full Tests run 50191632295 — success. |
| 3 | Threat model final and current | pass | `docs/security/threat-model.md` final for e19f09a..fc85042, 2026-12-17 (ed4225d): entry points added E18 Android WebView shell (no deep links), E19 Play in-app updates, E20 the site Worker on its domain, E21 the farewell page, E22 /privacy, E23 `sign-bundle`, E24 `sign`, E25 `upload`; E1/E10/E12/E16/E17 refreshed. New risks R34–R41 each decided. R34 (HIGH: repository-level copies of the `ANDROID_UPLOAD_*` secrets) — cleared by Andrei 2026-12-17 (`gh secret list` lists only the three Cloudflare secrets). R24's web line closed by SPEC-090. SPEC-055 (`/verify`) is not merged: nothing is sold in 1.0.1. |
| 4 | Soak | pass | `reports/soak-2026-12-17.md`: every verdict row passes, 6/6 online rooms ok, no page error; quiet: yes (Andrei kept the machine free). The heap creeps ~0.14 MB/min: explained — a CDP heap-snapshot diff after cycles 2 and 5 puts 86 % of the growth in V8 compiled code; a control run with `--no-opt --no-maglev --no-sparkplug` is flat (10.7 → 10.9 MB). Not a leak; bounded. BACKLOG row (5b378f3) to measure the heap without code space. |
| 5 | No unquarantined flaky test in the fast set | pass | `grep "^- Known flaky test:"`: one row, `scripts/live-smoke.js` step 4 — not a test of the fast set (it is the release train's live check, covered by the rerun rule). No fast-set test is listed. |
| 6 | Whole suite green | pass | Full Tests run 50191632295 of 4095864 (green, report job ok); c46cf30 merges exactly that tree: release run 50194160879 `resolve` tested=true, `test` skipped. |
| 7 | Rulesets | pass | `gh api …/rulesets`: "master: no force-push, no deletion" and "release tags: no deletion, no move", both active. |
| 8 | Licences | pass | df4cc81: ElevenLabs Sound Effects, paid plan, confirmed by Andrei 2026-12-17 for all sound effects incl. SPEC-052 and SPEC-087 (`snore`, `cheer`); pictures in `art/` generated with AI tools by Andrei from the kids' own drawings (new section of `THIRD_PARTY_LICENSES.md`). Suno Pro for the music. three.js MIT, @capgo/capacitor-updater as listed. |
| 9 | Privacy text in the app | pass | I18N `privacyTitle`, `privacyText` (four languages) on the grown-ups screen behind the gate; `tests/core/privacy.test.mjs` (the policy names the name field: typed names stay on the device; every paragraph has its row in `docs/store/play-console.md`; a text change raises `DEPLOY.PRIVACY.DATE`); `/privacy` page `tests/csp.spec.js`. |
| 10 | Nothing debug in an enforcing build | pass | `CFG.MONETIZATION.enforce` is `false` (no purchase in 1.0.1). SPEC-090 (b7167ce): `debugSearch()` reads the address only on localhost (fail-closed: the production host, alt ports, a trailing dot and the app read nothing) — `tests/core/debug-search.test.mjs`, `tests/input-surfaces.spec.js` "SPEC-090 AC 1/3"; the live `connect-src` is `'self'` + prod only (checked on https://atrapar.bebebegames.com/, version.txt = c46cf30); the app's policy too (`tests/core/app.test.mjs`). |
| 11 | Server runs this commit's code | pass | Production `/health`: `{"protocol":1,"core":"582c0f6e5a","compat":1,"sha":"c46cf30…"}` = `CORE_BUILD` 582c0f6e5a; `release-scope.js --event workflow_dispatch --server auto`: "the server stays". |
| 12 | Workers Paid, limit, alert | **Andrei decided** | "1.0.1 только тестирование так что давай пока без платных услуг" (2026-12-17): v1.0.1 goes to internal testing only; Workers Paid, the $10 Durable Objects limit and the $5 alert are done before the production release (its gate). |
| 13 | Play upload account | not applicable | `GOOGLE_PLAY_SA` is not created (it comes with SPEC-055); the first upload of v1.0.1 is by hand in the Play Console (`docs/release-android.md`), so the tag's `upload` job stops at "not set". Release notes `store/notes/1.0.1/{en,es,pt,ru}.txt` exist (`npm run release` checked them). |

## Section 2 (Andrei)

Steps 1–3 (Workers Paid, Durable Objects limit, budget alert): deferred to the production release by Andrei's decision above. Step 5 (rulesets): done. Step 6 (Cloudflare secrets in a master-only environment): open, threat model R22/R40.

## Specs and runs of this release

- SPEC-202612 maintenance pass — merge 7f62045, release run 50161378676.
- SPEC-090 no debug parameters on the production site — merge b7167ce, release run 50191044513.
- Release branch — merge c46cf30, release run 50194160879; Android build of the tag: run 50195140884.
