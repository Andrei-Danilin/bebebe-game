// SPEC-054 AC 9: the native splash is hidden once by the page — when the game is ready or when it failed to start — and never on the web; the native backstop (capacitor.config.json: launchAutoHide with
// launchShowDuration = LOOK.SPLASH_MAX_S) ends it whatever happens, so a missing bridge never leaves the kid on it. native.js reads the bridge only inside its functions, so Node can import it with a fake
// `Capacitor` on globalThis; every test imports a fresh copy (its once-only flag is module state).
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { LOOK } from "../../src/client/look.js";

let n = 0;
const fresh = () => import(`../../src/client/native.js?splash-${n++}`);
const bridge = plugins => { globalThis.Capacitor = { isNativePlatform: () => true, Plugins: plugins }; };
const counting = calls => ({ SplashScreen: { hide: () => { calls.push("hide"); return Promise.resolve(); } } });
afterEach(() => { delete globalThis.Capacitor; });
const wait = ms => new Promise(r => setTimeout(r, ms));
const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8");

test("hideSplash calls the plugin once, however often it is called", async () => {
  const calls = [], { hideSplash } = await fresh();
  bridge(counting(calls));
  hideSplash(); hideSplash(); hideSplash();
  await wait(5);
  assert.deepEqual(calls, ["hide"]);
});

test("on the web, with a bridge that has no SplashScreen plugin, or with one that throws or rejects: nothing happens and nothing throws or rejects unhandled", async () => {
  let m = await fresh();
  m.hideSplash();
  await wait(5);
  for (const plugins of [{}, { SplashScreen: { hide() { throw new Error("no bridge"); } } }, { SplashScreen: { hide: () => Promise.reject(new Error("no bridge")) } }]) {
    m = await fresh();
    bridge(plugins);
    m.hideSplash();
    await wait(5);
  }
});

test("the native backstop: the splash auto-hides after LOOK.SPLASH_MAX_S seconds (launchShowDuration), so no start can leave it up; there is no JS guard any more", () => {
  const plugin = JSON.parse(read("capacitor.config.json")).plugins.SplashScreen;
  assert.equal(plugin.launchAutoHide, true);
  assert.equal(plugin.launchShowDuration, LOOK.SPLASH_MAX_S * 1000, "the config value is LOOK.SPLASH_MAX_S in ms");
  assert.doesNotMatch(read("src/client/native.js") + read("src/client/main.js"), /armSplashGuard|splash\.timer/);
});

// index.html's failure card hides the splash too (a native splash covers the page); its promise must not reject unhandled
test("index.html: the start-failure card hides the splash and swallows a rejected hide()", () => {
  assert.match(read("index.html"), /window\.Capacitor\.Plugins\.SplashScreen\.hide\(\)\.catch\(\(\) => \{\}\)/);
});
