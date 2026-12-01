# SPEC-073 run state

- Branch: `SPEC-073-own-domain`, off master 461d50e (SPEC-054 merged). Tier M. Main checkout, PORT 8125.
- Andrei's Cloudflare step: the zone bebebegames.com is Active, and the CLOUDFLARE_API_TOKEN gets Zone Read, Workers Routes Edit and DNS Edit for that zone. Asked 2026-12-01; not yet confirmed. Needed before the merge (step 5, the first deploy); steps 1–4 run without it.
- Conflicts with SPEC-054 (back.js, grownups.js, btnlayout.js, layout-audit.spec.js): none. SPEC-073 touches deploy.js, the wrangler files, release.yml, scripts/site.js and farewell.js, and tests. SPEC-054 read SHARE_BASE only through net.js shareLink.
- Reviews: code + architect + simplicity + security (online ORIGINS, deploy).
- Done: step 0 (carried BACKLOG rows, this file).
- Next: steps 1–4 (Sonnet implementer).
- Reviews (one pass at 4afaade):
  - code: 1 HIGH (a rollback to a ref from before SPEC-073 goes green and fixes nothing) and 2 MEDIUM;
  - architecture: 1 HIGH (the same rollback floor) and 1 MEDIUM (SPEC-073 is fixed forward, never reverted: docs);
  - security: 3 MEDIUM (the rollback guard, the farewell check, a separate site token for DNS Edit);
  - simplicity: 1 HIGH (a nested ternary in site-url.js).
  All of them go into one fix round (same implementer). Decisions: rollback option (a); the secret `CLOUDFLARE_SITE_API_TOKEN`, falling back to `CLOUDFLARE_API_TOKEN`; room links keep `?room=` through the farewell page.
- For the docs at the close: release.md (the rollback floor, fix-forward only, the certificate wait and rerun --failed, no server=skip on the first deploy), CLAUDE.md (the address, the two Workers, the oldest tag).
