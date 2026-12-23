# Simple code — the rules every spec is written and reviewed by

> Andrei, 2026-11-30: the code must be **minimal, safe and uniform**: less code, reuse, low complexity, no tangle. The implementer reads this before writing. The `simplicity-reviewer` checks every spec's diff against it. The automatic gates of SPEC-065 enforce the measurable parts.
> Sources:
> - Google's code review guide ("Is the change more complex than it should be?", over-engineering);
> - Anthropic's `code-simplifier` agent (clarity over brevity, behaviour preserved);
> - SonarSource's Cognitive Complexity;
> - knip (dead code), jscpd (copies).

## 1. Solve today's problem
- Build what the spec asks, nothing for "later". No option, parameter, flag or layer that no caller uses today. When "later" comes, the code is changed then, with its real shape known.
- A spec that replaces something **removes the old thing in the same spec**: old helpers, branches for states that no longer exist, migration leftovers, commented-out code.

## 2. Reuse before writing
- Before writing a helper, look for one. Check the module table in `docs/architecture.md` and the canonical helpers below. A second copy of something that exists is a review finding.
- **The rule of three:** the second time a piece of logic appears, note it. The third time, extract it. Do not invent an abstraction for one use.
- **One way to do one thing.** Canonical helpers. Add a row when a new one is made, and remove the old way at the same time.

| Need | Use |
|---|---|
| a button's width, a row of buttons, a label in a button | `ui/btnlayout.js` (SPEC-064) |
| a card's inner box | `drawCard` (`ui/paper.js`) returns it; `cardBox` / `cardInset()` of `ui/layout.js` (SPEC-064) |
| text that must fit (titles, paragraphs, names) | `ui/text.js` |
| a picture with a fallback, no flash | `art()` / `artLazy` / `artReady` (`art.js`, SPEC-040/048) |
| storage | `save.js` only (never `localStorage` directly) |
| numbers | `CFG` (`src/core/config.js`), looks and sizes `LOOK` (`src/client/look.js`) |
| a network message | `online/src/protocol.js` validators on the server; checked decoders in `src/core/snapshot.js` on the client |
| a script's `--name value` / `--name` options, a pause | `scripts/cli.js`: `arg`, `flag`, `pause` (SPEC-087) |
| a promise that must not wait for ever | `within(promise, seconds)` (`src/client/within.js`): the one timeout helper (`storage.js` still has its own for the native plugin, a BACKLOG row) |
| timers | `dt`-based, in the owning module's tick (never frame counts or `setInterval` in game code) |
| a piece of the 2D layer that is the same on most frames (plate, disc, stable text) | `ui/picture.js` (`platePicture`, `discPicture`, `labelPicture`, `fitText` / `labelFit` with `STABLE`; SPEC-112) |
| texts | `I18N` + `L()` (`src/i18n.js`), four languages |
| a game rule or formula of the core (can Dad push, a cell's centre, a slot's name, the game is over) | one name each: `docs/architecture/core-game.md` "One name per rule" |

## 3. Small, flat, readable
- **A function does one thing.**
  - Cognitive complexity at most **15** per function;
  - nesting at most **4** levels;
  - at most about **60 lines**;
  - at most **5** parameters (pass an object beyond that);
  - files at most **900 lines** (the existing test).
- **Clarity beats brevity.**
  - no nested ternaries (use `if`/`else` or a small table);
  - no dense one-liners that need a second read;
  - no clever tricks;
  - early returns over deep `if` chains;
  - a lookup table over a long `switch`.
- **Names say what a thing is in the game's words** (`littles`, `big`, `hug`, `room`), the same word everywhere for the same thing.
- **Export only what other modules use.** A module is "deep": a small interface over its work. Unused exports are dead code (knip finds them).
- **Comments say why, in one short line.** At most a spec id as the pointer to the long reason: `// SPEC-036: the helped kid's timer stops`. A comment that repeats the code is removed. A long comment is a sign the code should be simpler, or that the reason belongs in the spec. `npm run lint` checks it for `src/` and `online/src` (`local/comments`: no `AC <n>`, no "before SPEC-x", no "moved from").
  - Not in a comment: chains of AC numbers (`AC 3b; SPEC-012 AC 6`), "before SPEC-x it was ...", "moved from ...", the story of a past version, a list of what changed. The spec (`specs/_archive/`), the commit message and `CHANGELOG.md` keep that history; code and `docs/architecture/` say how things are now.
  - Stay in a comment: a unit, a range, what a number means, an invariant, a kids' or Andrei's decision, or "придумал Claude", as a short tag (`решение детей`, `Andrei`, `придумал Claude`; the numbers table of `game-design.md` shows whose rule it is), a workaround's reason.
  - Config files (`config.js`, `look.js`): a trailing comment is the number's meaning and unit, one line.

## 4. Safe by default
- **Validate at the edge, once:** every network message, URL parameter, fragment, imported save and stored value is checked where it enters (protocol validators, `save.js`). Inner code trusts checked data and does not re-check it everywhere.
- **No HTML from data** (no `innerHTML`, `outerHTML` or `insertAdjacentHTML` with anything not a constant); the UI is drawn on the canvas.
- **No secret in code, tests, logs or messages.** Logs carry numbers only: no IP, name, code or token.
- **Errors are handled once, where something can be done.**
  - no empty `catch {}` without a comment saying why it is safe to ignore;
  - no error swallowed so that a feature silently stops;
  - a failure the kid would notice shows the existing error or fallback.
- **No new dependency without a reason** written in the spec. Each one is code we did not write, more to update, and more attack surface. Prefer a few lines of our own over a package for a small job.

## 5. Tests are code too
- The same rules apply: no copied test helpers (use `tests/helpers.js`), no test that needs a second read to know what it checks, one behaviour per test name.

## 6. How the reviews use this
- `simplicity-reviewer` (opus) reviews every spec's diff by these rules, in parallel with the other reviewers (`orchestration-rules.md` §1). Its HIGH findings are fixed in the fix round like the others':
  - a new copy of an existing helper;
  - a second way of doing one thing;
  - new code over the limits of §3;
  - dead code left behind;
  - an unsafe pattern of §4.
- The final report of a spec gives the **net lines** of `src/` (added − removed). A spec that adds a feature may grow the code; a spec that fixes or reworks should not.

### The automatic gates (SPEC-065): the tools count, the reviewers judge
The limits of §3 and the dead code and copies of §2 are measured on every push, with a **ratchet**: today's numbers are in `quality/baseline.json`; new code meets the limits, an old hot spot may not get worse, and when something gets better the baseline is lowered in the same commit so it never creeps back.
- `npm run quality` — the check (about 15 s; part of `npm run prepush`; the `quality` job of every CI run of a spec branch). It fails when:
  - a function **not** in the baseline breaks a limit (cognitive complexity 15, cyclomatic complexity 12, nesting 4, 60 lines, 5 parameters, 3 nested callbacks; no nested ternary, `else` after `return`, lonely `if`, useless `return`; the eight sonarjs rules of `eslint.config.js`);
  - a baseline function gets **worse**;
  - knip finds a new unused file, export or dependency;
  - a folder's duplication (jscpd, 40 tokens and 5 lines) rises by more than 0.1 points;
  - something got **better** and the baseline was not lowered.

  Every message says what to do. `npm run lint` does not fail on these rules (today's hot spots would); an editor shows them.
- `npm run quality -- --update` — lowers the baseline to the present state: smaller values, removed entries. It never adds an entry and never raises a value. Commit `quality/baseline.json` with the change that made the number better.
- `npm run quality -- --changed` — the same, only for the files changed against `master`, a short report; the `simplicity-reviewer` runs it first.
- `npm run quality -- --top 5` — the five worst functions of the baseline by cognitive complexity (instant, no tool runs): what the quarterly review turns into small specs.
- A knip finding that is only knip's blind spot (a module reached only through `window.__bb` or a test's `page.evaluate`) gets its reason in `knip.jsonc`; a real one stays in the baseline with a reason until it is removed.
- A function **moved to another file** or **renamed** is a new violation there (the baseline is file + function name, and a test title is its text): reduce it, or move or rename its entry in `quality/baseline.json` by hand in the same commit — the message says which key. Functions of one name in a file (`name`, `name #2`) are compared as a list of values, so adding one before them renames nothing.
- **The baseline only goes down.** `npm run quality` also compares the branch's baseline with the one at its merge-base with `origin/master`: every added or raised entry is listed and fails, unless a removed entry of the same rule explains it (in the same file: a rename; in another file with the same function name: a move; each removal explains one entry). A deliberate re-baseline (a new version of a tool that finds more) puts `[rebaseline]` in a commit that changes nothing but `quality/baseline.json` and the package files; the accepted entries are printed, written into the CI summary and named in the final report. `--init --force` keeps the reasons of the knip findings that are still there.
- Siblings (`name`, `name #2`) may trade values; the family as a whole may not get worse.
- An `eslint-disable` or `/* eslint rule: … */` comment for a ratchet rule changes nothing: the tool runs with inline config off.
