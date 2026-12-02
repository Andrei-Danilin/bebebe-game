# SPEC-075 run state

- Spec: `specs/SPEC-075-settings-screen.md` (tier L). Branch `SPEC-075-settings-screen` off master b14ca66, worktree `C:/tmp/bebebe-063`, `PORT=8126`.
- Mock-up (Andrei-approved): https://claude.ai/artifact/AjQhcRTUQBJrM3PumF32Qs. A local copy of its three boards is in the session scratchpad (`artifact-files/4ece178f-…/project/{Home,Main,Grownups}.dc.html`). Where they disagree, the spec wins: no price and no "Restore" link before SPEC-055, and the corner order is language, music, sound, settings.
- Reviews: code + architect + simplicity + security (grown-ups tools = storage).

## Plan
1. Quality rules: AC 12 and 13, with their tests in `tests/quality.spec.js`.
2. The Settings mode and the home button: AC 1, 1b, 3–6, 11 and 14 (the note), `tests/settings.spec.js`, audit lines (AC 16).
3. The grown-ups canvas screen, the restyled DOM sub-views, Back, and removing the old page and the How-to-play button: AC 2, 7–10, 15 and 17 (`grownups.spec.js` moved), audit lines.
4. i18n fit, shots, docs, CHANGELOG.

## Done
- Step 1 d3a8a5f: pickTier high|medium only; one retry after retryIdleS (1 s) of the idle home screen, the better probe wins; probeMs2 on __bb.quality. Net src +16. Docs (architecture quality rows) left for doc-keeper.

## Last CI run
- none

## Next
- Step 2 (Settings mode + home button + note) brief.
