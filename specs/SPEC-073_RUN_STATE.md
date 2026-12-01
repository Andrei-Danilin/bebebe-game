# SPEC-073 run state

- Branch: `SPEC-073-own-domain`, off master 461d50e (SPEC-054 merged). Tier M. Main checkout, PORT 8125.
- Andrei's Cloudflare step: the zone bebebegames.com is Active, and the CLOUDFLARE_API_TOKEN gets Zone Read, Workers Routes Edit and DNS Edit for that zone. Asked 2026-12-01; not yet confirmed. Needed before the merge (step 5, the first deploy); steps 1–4 run without it.
- Conflicts with SPEC-054 (back.js, grownups.js, btnlayout.js, layout-audit.spec.js): none. SPEC-073 touches deploy.js, the wrangler files, release.yml, scripts/site.js and farewell.js, and tests. SPEC-054 read SHARE_BASE only through net.js shareLink.
- Reviews: code + architect + simplicity + security (online ORIGINS, deploy).
- Done: step 0 (carried BACKLOG rows, this file).
- Next: steps 1–4 (Sonnet implementer).
