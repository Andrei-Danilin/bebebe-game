// SPEC-054 AC 9: the native splash is hidden once — when the game is ready, or when it failed to start, or after LOOK.SPLASH_MAX_S whatever happens — and never on the web. native.js reads the bridge only
// inside its functions, so Node can import it with a fake `Capacitor` on globalThis; every test imports a fresh copy (its once-only flag is module state).
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";

let n = 0;
const fresh = () => import(`../../src/client/native.js?splash-${n++}`);
const bridge = plugins => { globalThis.Capacitor = { isNativePlatform: () => true, Plugins: plugins }; };
const counting = calls => ({ SplashScreen: { hide: () => { calls.push("hide"); return Promise.resolve(); } } });
afterEach(() => { delete globalThis.Capacitor; });
const wait = ms => new Promise(r => setTimeout(r, ms));

test("hideSplash calls the plugin once, however often it is called", async () => {
  const calls = [], { hideSplash } = await fresh();
  bridge(counting(calls));
  hideSplash(); hideSplash(); hideSplash();
  assert.deepEqual(calls, ["hide"]);
});

test("the guard hides the splash after its time when nothing else did, and not a second time after the page did", async () => {
  const calls = [], { armSplashGuard, hideSplash } = await fresh();
  bridge(counting(calls));
  armSplashGuard(0.02);
  await wait(80);
  assert.deepEqual(calls, ["hide"], "the safety: a start that hangs never leaves the kid on the splash");
  hideSplash();
  assert.deepEqual(calls, ["hide"]);
  const early = [], again = await fresh();
  bridge(counting(early));
  again.armSplashGuard(0.02);
  again.hideSplash();   // the page was ready first
  await wait(80);
  assert.deepEqual(early, ["hide"], "the guard's timer is cleared by an earlier hide");
});

test("on the web, with a bridge that has no SplashScreen plugin, or with one that throws or rejects: nothing happens and nothing throws", async () => {
  let m = await fresh();
  m.hideSplash();
  m.armSplashGuard(0.01);
  await wait(40);
  for (const plugins of [{}, { SplashScreen: { hide() { throw new Error("no bridge"); } } }, { SplashScreen: { hide: () => Promise.reject(new Error("no bridge")) } }]) {
    m = await fresh();
    bridge(plugins);
    m.hideSplash();
    await wait(5);
  }
});
