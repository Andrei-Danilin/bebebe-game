# SPEC-054 run state

- Branch: `SPEC-054-android-app`, off master acb551b. Tier L. Main checkout, PORT 8125.
- Step 1 (Andrei): application id **com.bebebegames.atrapar** confirmed 2026-12-01. Still to come from Andrei: the upload keystore and the four `ANDROID_UPLOAD_*` secrets. Only the signed AAB job (tags, dispatch) needs them; nothing on the branch does.
- Decisions made in the run:
  - Capacitor **8** (8.6.3) as the spec says, not 9.0.0 (released 2026-11-30); a BACKLOG row covers the upgrade.
  - Spec branches get no pull requests, so AC 12's "debug APK on every PR" becomes: a debug APK on a `SPEC-*` push that changes the Android files, and on dispatch.
  - This machine has no JDK and no Android SDK, so gradle runs on CI only.
- Steps: 2 Capacitor project + app:web + pinned origin + no SW · 3 native saves · 4 Back, landscape, device floor, permissions · 5 icons, splash · 6 CI, Dependabot, deadlines · 7 Andrei's phone test, docs, reviews, close.
- Done: step 1 (6019752; the 4 secrets were set by Andrei 2026-12-01 14:44Z); step 2 (43af8a4, 8e787c3, 162ca41); step 3 (50fa544, 759aa12); step 4 (1d55370, fa1a5ba, lint fix e8573ef); step 5 (042eb4c, 4d6bb62); step 6 (fa70935, 6382c21). Bridge: addDocumentStartJavaScript on WebView 96+, an inline script after the literal <head> (before the CSP meta) otherwise, pinned by a test.
- Next: WAIT for Andrei's phone test (APK at C:/tmp/bebebe-apk/app-debug.apk, from run 46686264106); then close (archive, status, delete this file), bring master in, close push (full), merge.
- Reviews (one pass, at 20b523b):
  - code: 4 HIGH (plugin dead after the move → stale localStorage; erase leaves the local copy; floor check unreachable below Chrome 89; the splash with no bridge);
  - architecture: 1 HIGH (chained native writes lost at a reload);
  - security: 1 HIGH (erase / fallback brings the save back) plus MEDIUMs (secrets environment, signing in its own job, wrapper sha, config pins);
  - simplicity: 2 HIGH (two ways to find the manifest; the template FileProvider).
  All of them go into one fix round (fresh Sonnet implementer).
- Not in the round, BACKLOG at the close: gradle dependency locking + an OSV scan for gradle; hello.platform "android"; dropping capacitor://localhost; the backup encryption flags (Andrei); a disclosure line for the Data safety form (SPEC-056).
- Andrei step after the merge: the play-upload environment (tag-only rule) with the four secrets moved into it.
- Queue (Andrei 2026-12-01): SPEC-073 (own domain) comes right after this spec. The app must take the game address only from deploy.js SHARE_BASE; checked: no hardcoded game URL on the branch.
