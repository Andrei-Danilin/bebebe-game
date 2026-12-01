// SPEC-054 AC 13: the emulator smoke (scripts/app-smoke.js) is not run here — CI runs it on an emulator — but its list of checks is pinned, so a check cannot be dropped by accident.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const source = fs.readFileSync(new URL("../../scripts/app-smoke.js", import.meta.url), "utf8");
const { CHECKS } = require("../../scripts/app-smoke.js");

test("AC 5 / 13: the smoke checks, in order — bridge, ready, home (up and drawn), native save, Back from a level card to the map, a level, hardware Back, an update and a cleared cache keep the save, the installed version", () => {
  assert.deepEqual(CHECKS.map(c => c.id), ["bridge", "ready", "home", "home-draws", "native-save", "map-back", "level", "back", "update", "clear-cache", "version"]);
  for (const c of CHECKS) assert.ok(c.what && typeof c.run === "function", `${c.id}: says what it checks and runs`);
  assert.deepEqual(CHECKS.filter(c => c.fatal).map(c => c.id), ["ready"], "only a game that never starts ends the run");
});

test("AC 13: what the checks touch — the native bridge, __bbReady, the Preferences plugin, adb's Back key (4), dumpsys; evidence on failure; Playwright loaded only in main()", () => {
  for (const s of ["Capacitor?.isNativePlatform?.()", "window.__bbReady === true", "Capacitor.Plugins.Preferences.get", "input keyevent 4", "dumpsys package", "window.__bb.startGame(1)", "screenshot", "logcat -d",
    "recordFrames(true)", "frameLog.length", "b.chooseStop(1)", "installApk(APK)", "run-as ${APP_ID}", "rm -rf cache code_cache", "pm trim-caches 999G", "am force-stop"]) assert.ok(source.includes(s), s);
  assert.match(source, /const \{ APP_ID \} = require\("\.\/app-permissions"\);/, "the app id comes from one place");
  assert.doesNotMatch(source, /PKG|capacitor\.config/, "no second copy of the app id");
  assert.equal(source.split("\n").filter(l => /require\("@playwright\/test"\)/.test(l) && !/^\s/.test(l)).length, 0, "no top-level require of Playwright: the core job has no node_modules");
  assert.match(source, /expectedVersionCode\(\)/, "the version check uses scripts/app-version.js");
});
