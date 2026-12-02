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
- Step 2 57e9d5b (ui/ring.js from online.js) + 7be4be4: Settings mode, home gear (KeyG, pad 8), beige discs, quality note. Deviation for the report: the layout is stacked (Game box full width, then Full game | For grown-ups), not two columns: four chips in ru and at 640x360 do not fit two columns. The Full game button opens openFullCard. Net src about +258. src/core/build.js fingerprints i18n, so the server will redeploy (COMPAT unchanged).
- Step 3 0a390cb + 1287832: grown-ups canvas screen (ui/grownups-screen.js; three boxes, bottom line version / Error log / Network panel; gate once on entry, Erase asks again), DOM sub-views as paper cards with role-size CSS buttons, BACK_TO table in flow.js (grownups → settings → home; Escape, pad B, system Back), data-back on DOM exits. Removed: the flat DOM page, its quality view, qualityLine, How-to-play story:grownups; 10 i18n keys retired, 11 grown* added. Full game OK now closes the card back to where it came from. Labels shortened to fit 640x360 (pt "Ajustes"). Phone hides box descriptions. Net src +70 (branch +344). BACKLOG 2.5 struck (the AC 10 Back test in settings.spec.js). New nested __bb hook save.markCopy (fixture unchanged). Note: csp.spec.js fails under PW_FONT=ci (the font injection is an inline style), same on master.

## Last CI run
- 46836437194 (quick set, step 1 + run state): green

## Next
- Push step 3, then step 4 (i18n fit check, shots sheet), then the four reviews.
