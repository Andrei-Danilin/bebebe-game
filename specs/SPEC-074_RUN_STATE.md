# SPEC-074 run state

- Branch: `SPEC-074-button-text`, off master 461d50e (SPEC-054 merged). Tier M. Worktree C:/tmp/bebebe-063, PORT 8126 (the main checkout holds SPEC-073's close, which waits for Andrei's Cloudflare step before its merge).
- Conflicts with SPEC-054 and SPEC-073:
  - SPEC-054 changed `back.js` (backStep, native Back) and `screen.js` (the fullscreen gate). It did not touch `btnlayout.js`, `grownups.js` or `layout-audit.spec.js`.
  - SPEC-073 touches no `ui/` file.
  - Bring master in (SPEC-073) before the close.
- AC 9: the final report lists every shortened text (key, language, before, after) for Andrei's review.
- Reviews: code + architect + simplicity (no online, storage or SW change expected → no security reviewer unless that changes).
- Done: step 0 (this file).
- Next: step 1 (the audit additions + `npm run shots`; record the failures and the "before" sheet).
