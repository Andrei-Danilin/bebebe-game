# SPEC-054 run state

- Branch: `SPEC-054-android-app`, off master acb551b. Tier L. Main checkout, PORT 8125.
- Step 1 (Andrei): application id **com.bebebegames.atrapar** confirmed 2026-12-01. Still to come from Andrei: the upload keystore and the four `ANDROID_UPLOAD_*` secrets. Only the signed AAB job (tags, dispatch) needs them; nothing on the branch does.
- Decisions made in the run:
  - Capacitor **8** (8.4.x) as the spec says, not 9.0.0 (released 2026-11-30); a BACKLOG row covers the upgrade.
  - Spec branches get no pull requests, so AC 12's "debug APK on every PR" becomes: a debug APK on a `SPEC-*` push that changes the Android files, and on dispatch.
  - This machine has no JDK and no Android SDK, so gradle runs on CI only.
- Steps: 2 Capacitor project + app:web + pinned origin + no SW · 3 native saves · 4 Back, landscape, device floor, permissions · 5 icons, splash · 6 CI, Dependabot, deadlines · 7 Andrei's phone test, docs, reviews, close.
- Done: step 1 (6019752); step 2 (43af8a4, 8e787c3, 162ca41): Android run 46660449112 and Tests run 46660449251 green; step 3 (50fa544, 759aa12). Bridge check: addDocumentStartJavaScript on WebView 96+, an inline script after the literal <head> otherwise, which sits before the CSP meta, so it is allowed (pinned by a test).
- Next: step 4 (Back, landscape, immersive, device floor, permissions).
