# SPEC-105 — A code map an agent can read whole, and a comment rule

Status: done (merged by "Merge SPEC-105", see git log)
Complexity: M
Branch: SPEC-105-readable-code-map
Decided by: Andrei (2026-12-19, from the Fable whole-code review, findings Q2 and Q3 of `docs/reviews/2026-12-fable.md`: "the main thing is not to lose context"). No game rule, number or code changes: documentation, a docs guard, and comments only.

## Description
Nothing changes for the players. `docs/architecture.md` was 537 KB because every spec appended its history to the module rows and sections; no agent could read it whole. It becomes a map of about 45 KB: the layers as they really are, one short row per module, who owns which state, the character states in short and the `window.__bb` overview. The big sections move to current-state reference files under `docs/architecture/`. A third of the source bytes were spec history in comments: a comment rule goes into `docs/process/simple-code.md`, and the three worst files are trimmed by it.

## Goal
An agent reads `docs/architecture.md` in one go, finds the module and the reference file it needs, and reads code that is not buried in "SPEC-0xx AC y" history. A guard keeps the map a map.

## Context
`tests/modules.spec.js` reads the module table (between `<!-- modules:start -->` and `<!-- modules:end -->`: every file of `src/` has a row; each module-level `let` is named in its row) and the "by depth" lists. `scripts/docs-numbers.js` builds the numbers table of `docs/game-design.md` from the one-line comments of the `CFG` / `LOOK` keys, so those comments keep their place and form.

## Out of scope
Any code change (comments only in `config.js`, `look.js`, `state.js`). Trimming the other files' comments (BACKLOG). Removing the lose screen (SPEC-106), changing the `ui` ↔ `three` imports.

## Acceptance criteria
1. `docs/architecture.md` is a map under 60 KB: purpose and layers (true imports, including the 15 `ui → three` and 5 `three → ui` ones), the module table with one row per module and at most 250 characters in its "What" column, state ownership, character states, the `window.__bb` overview, links. → test: `tests/modules.spec.js` "every module listed in architecture.md exists", "every core module listed in architecture.md exists"
2. The big sections are current-state reference files under `docs/architecture/` (core-game, core-systems, states, client, look-art, online, saves, deployment, tests-ci, debug-bb) with no per-spec narration; every rule, invariant, contract, number meaning, file format and "why" still true is kept.
3. Every test, script, agent, skill, template and doc that pointed into `docs/architecture.md` points to the new file; `claude-setup/` is synced.
4. The stale lines are fixed (`ui/overlay.js`, `ui/overlay-phone.js`, `three/skins.js`, `ui/buttons.js`, `src/version.js`); the layer text matches the imports; the lose mode is described as it is (exists, unreachable).
5. `docs/process/simple-code.md` has the comment rule (one short line of why, at most a spec id; no AC chains, no "before SPEC-x", no narration; kids' / Andrei decision tags stay) and names `within.js` as the one timeout helper.
6. `src/core/config.js`, `src/client/look.js`, `src/client/state.js`: comments only. → check: the token streams (comments and whitespace ignored) of the old and the new file are identical; `npm run docs:numbers -- --check` is green.
7. A guard fails when a module row's "What" column is over 250 characters or `docs/architecture.md` is over 80 KB, with a message saying where history belongs. → test: `tests/modules.spec.js` "the code map stays a map"

## Docs to update
`CLAUDE.md` (the code map line, section references), `docs/game-design.md` (the generated numbers section), `specs/BACKLOG.md`.
