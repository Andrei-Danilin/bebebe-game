// SPEC-061 AC 4 / 8: the updater plugin's settings and how it is added. Files only (no node_modules: this runs in the core job); its licence in node_modules is checked by tests/native.spec.js.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { CFG } from "../../src/core/config.js";

const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");
const config = JSON.parse(read("capacitor.config.json"));
const U = config.plugins.CapacitorUpdater;

test("the plugin is a dev dependency pinned to an exact version (it is the one new native dependency; Play's in-app update comes with it), and Dependabot does not ignore it", () => {
  const pkg = JSON.parse(read("package.json"));
  assert.match(pkg.devDependencies["@capgo/capacitor-updater"], /^\d+\.\d+\.\d+$/, "an exact version, no ^ or ~");
  assert.ok(!pkg.dependencies?.["@capgo/capacitor-updater"], "the game has no runtime dependency: the plugin's Android code is built into the app by gradle");
  assert.ok(!Object.keys(pkg.devDependencies).some(n => /app-update/.test(n)), "no second plugin for Play's in-app update: the updater has it");
  const dependabot = read(".github/dependabot.yml");
  assert.ok(![...dependabot.matchAll(/dependency-name: "([^"]+)"/g)].some(m => /capgo/.test(m[1])), "its updates come (grouped, monthly) like every dev dependency");
  assert.match(read("android/capacitor.settings.gradle"), /include ':capgo-capacitor-updater'/, "npx cap sync android wrote it");
  assert.match(read("android/app/capacitor.build.gradle"), /implementation project\(':capgo-capacitor-updater'\)/);
});

test("manual mode, our own server, nothing that phones home: the cloud's three addresses are empty, no auto update, no channel, no URL change from the page", () => {
  assert.deepEqual(Object.keys(U).sort(), ["allowModifyUrl", "allowSetDefaultChannel", "appReadyTimeout", "autoDeleteFailed", "autoUpdate", "channelUrl", "disableJSLogging", "osLogging", "statsUrl", "updateUrl"], "every key is a decision: a new one needs a reason here");
  assert.equal(U.autoUpdate, false, "the app checks our manifest itself (app-update.js)");
  for (const k of ["updateUrl", "statsUrl", "channelUrl"]) assert.equal(U[k], "", `${k}: empty, so the plugin never talks to its default (plugin.capgo.app)`);
  assert.equal(U.allowModifyUrl, false);
  assert.equal(U.allowSetDefaultChannel, false);
  assert.equal(U.disableJSLogging, true, "the plugin writes nothing about the app into the WebView's console (the page's console reaches logcat)");
  assert.equal(U.osLogging, false, "and nothing into the system log, which a production build lets any app with log access read");
  assert.ok(!/capgo\.app|capgo\.dev/.test(read("capacitor.config.json") + read("src/client/app-update.js") + read("src/core/deploy.js")), "no Capgo address anywhere we write");
  const calls = read("src/client/app-update.js").match(/raw\.(\w+)/g).map(c => c.slice(4)).sort();
  assert.deepEqual([...new Set(calls)], ["addListener", "completeFlexibleUpdate", "current", "delete", "download", "getAppUpdateInfo", "getFailedUpdate", "getNextBundle", "list", "next", "notifyAppReady", "performImmediateUpdate", "set", "setMultiDelay", "startFlexibleUpdate"], "the adapter calls exactly these: no getLatest, setChannel, setUpdateUrl, setCustomId, reset");
});

test("a bundle that does not call notifyAppReady within CFG.APP_UPDATE.READY_WAIT is rolled back, and the failed one stays listed (so it is remembered as bad)", () => {
  assert.equal(U.appReadyTimeout, CFG.APP_UPDATE.READY_WAIT * 1000, "the plugin's timeout in ms is READY_WAIT in seconds");
  assert.equal(U.autoDeleteFailed, false, "the plugin keeps a rolled-back bundle with status error: that list is the bad-version memory (adapter.bad)");
});

test("the origin is untouched (hard rule 10): the bundle runs on https://localhost", () => {
  assert.deepEqual(config.server, { androidScheme: "https", hostname: "localhost" });
});

test("THIRD_PARTY_LICENSES.md names the plugin and its licence", () => {
  const doc = read("THIRD_PARTY_LICENSES.md");
  assert.match(doc, /@capgo\/capacitor-updater/);
  assert.match(doc, /MPL-2\.0/);
  assert.ok(doc.includes(JSON.parse(read("package.json")).devDependencies["@capgo/capacitor-updater"]), "with the pinned version");
});
