# SPEC-077 run state

- Spec: `specs/SPEC-077-secrets-book.md` (tier M). Branch `SPEC-077-secrets-book` off 778da41 (the SPEC-076 close commit, before its merge — started in parallel while 076's full close run ran; Andrei asked 2026-12-02). Worktree `C:/tmp/bebebe-064`, `PORT=8127`, own `npm ci`.
- **After SPEC-076 merges:** merge `origin/master` in (the same commits plus the merge commit), `npm run precache`. If 076's close run is red and gets fixes, merge those in too.
- Art: sheets 49a / 49b (secret cards) in the main checkout's `art-inbox/`; `ui_secrets` and `secret_unknown` are already imported by SPEC-076.
- Reviews: code + architect + simplicity (+ security: the save changes; no online changes — secrets are out of online rooms).
- Inherited seam: the album pages become descriptors (`{kind: "world", world}` / `{kind: "secrets"}`) — SPEC-076 BACKLOG row. Save: SAVE_VERSION is 2 since SPEC-076; if 076 and 077 ship in one release, no further bump (AC 18) — they will not (076 deploys first), so +1 → 3.

## Plan
1. Core `src/core/secrets.js`: the twelve watchers, `emit("secret", id)`, `CFG.SECRETS`, `SECRETS_ON`; the "identical state with and without" check (AC 1–13, 20).
2. Client: the effects (poses, props, words, sounds), the "New secret!" note, the save write at once (AC 14–15).
3. Save / merge / code / reset (AC 18).
4. Art import 49a / 49b; album pages as descriptors; the Book page (AC 16; AC 17 waits for SPEC-078).
5. Audit lines, i18n, shots (AC 19); docs + CHANGELOG at close.

## Done
- (none yet)

## Last CI run
- (none yet)

## Next
- Step 1 brief.
