// SPEC-054: the one place that knows the game runs inside the Android app (Capacitor's WebView). There is no bundler, so no @capacitor package is imported:
// the app's bridge puts `Capacitor` on the window before the page's scripts run. The web build has none, so everything here is a no-op there.
export function isNative() {
  try { return !!/** @type {any} */ (globalThis).Capacitor?.isNativePlatform?.(); } catch (e) { return false; }   // a broken bridge object is the web
}

// SPEC-054 AC 2: the query the debug flags (?sim, ?phone, ?standalone, ?server, ?full, ?perf, ?lag, ?jitter, ?netdebug, ?app) are read from: empty in the app, so a flag never changes how a store build plays.
// SPEC-090: it fails closed — the query is given only to a page of this machine (the dev server, the tests, the scripts); on every other host, the production site however it is addressed (a trailing dot, another port)
// included, it is empty, so a link to the real site can not put a child on staging or in the test modes. Only ?room= is read there (ui/online.js, not through this).
const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
export const debugSearch = () => (!isNative() && LOCAL_HOSTS.includes(location.hostname) ? location.search : "");

// a native plugin by its id (the bridge puts every plugin of the app on Capacitor.Plugins, no npm import); undefined on the web or when the app has not got it
export const nativePlugin = name => (isNative() ? /** @type {any} */ (globalThis).Capacitor.Plugins?.[name] : undefined);

// SPEC-054 AC 6: leave the app (Capacitor's App plugin) → false when there is no plugin: the caller leaves the way the web does
export function exitApp() {
  const app = nativePlugin("App");
  if (!app) return false;
  app.exitApp();
  return true;
}
// SPEC-054 AC 9: the native splash (the paper colour and the picture; capacitor.config.json: launchAutoHide with launchShowDuration = LOOK.SPLASH_MAX_S, the native backstop that ends it whatever
// happens, a missing bridge included) is hidden earlier by main.js when the game is ready and by index.html's start-failure card when the start failed. Once only; a no-op on the web.
let splashDone = false;
export function hideSplash() {
  if (splashDone) return;
  splashDone = true;
  Promise.resolve().then(() => nativePlugin("SplashScreen")?.hide()).catch(() => { /* no splash to hide, a bridge that throws: it ends by itself at its time */ });
}
