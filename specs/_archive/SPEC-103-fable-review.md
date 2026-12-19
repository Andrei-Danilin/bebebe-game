# SPEC-103: whole-code review on Fable

Status: done (merged by "Merge SPEC-103", see git log)
Complexity: S

Andrei (2026-12-19): an extra whole-code review on the stronger model (Fable) after SPEC-102, "to look at code quality and, above all, not lose context". Shaped like `docs/process/run-templates/RUN_REVIEW.md`, but instead of four reviewers per area, four Fable reviewers each read the whole app (`src/`, `online/src/`, `sw.js`, `index.html`, with `docs/architecture.md`) through one lens: (1) bugs, (2) performance on weak Android phones (Galaxy A20s) and online play, (3) code quality, architecture and simplicity, (4) security, saves and app updates. No code changes: the product is `docs/reviews/2026-12-fable.md` (findings per lens, every CRITICAL and HIGH spot-checked against the code) and `specs/BACKLOG.md` rows for every confirmed CRITICAL and HIGH. Fix specs are proposed to Andrei afterwards.

## Acceptance criteria

1. `docs/reviews/2026-12-fable.md` exists: header (date, commit, lenses), one table per lens `severity | file:line | what | why it matters | suggested fix`, duplicates marked once, unconfirmed CRITICAL/HIGH kept at MEDIUM and marked "unconfirmed".
2. Every confirmed CRITICAL and HIGH has a row "from the Fable review" in `specs/BACKLOG.md`.
3. No file under `src/`, `online/`, `sw.js` or `index.html` changes.
