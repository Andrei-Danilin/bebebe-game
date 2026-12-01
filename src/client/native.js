// SPEC-054: the one place that knows the game runs inside the Android app (Capacitor's WebView). There is no bundler, so no @capacitor package is imported:
// the app's bridge puts `Capacitor` on the window before the page's scripts run. The web build has none, so everything here is a no-op there.
export function isNative() {
  try { return !!/** @type {any} */ (globalThis).Capacitor?.isNativePlatform?.(); } catch (e) { return false; }   // a broken bridge object is the web
}

// SPEC-054 AC 2: the query the debug flags (?sim, ?phone, ?standalone, ?server, ?full, ?perf, ?lag, ?jitter, ?netdebug) are read from: empty in the app, so a flag never changes how a store build plays
export const debugSearch = () => (isNative() ? "" : location.search);

// a native plugin by its id (the bridge puts every plugin of the app on Capacitor.Plugins, no npm import); undefined on the web or when the app has not got it
export const nativePlugin = name => (isNative() ? /** @type {any} */ (globalThis).Capacitor.Plugins?.[name] : undefined);

// SPEC-054 AC 6: leave the app (Capacitor's App plugin) → false when there is no plugin: the caller leaves the way the web does
export function exitApp() {
  const app = nativePlugin("App");
  if (!app) return false;
  app.exitApp();
  return true;
}
// SPEC-054 AC 8 (RR-36): the app's WebView is older than Chrome `min` (the Chrome major of its user agent; no Chrome in it = unknown, not too old). Native only: the web keeps its own WebGL2 check
export function webViewTooOld(min) {
  const major = /Chrome\/(\d+)/.exec(navigator.userAgent)?.[1];
  return isNative() && major !== undefined && Number(major) < min;
}

// SPEC-054 AC 9: the native splash (the paper colour and the picture) stays up until the page hides it (capacitor.config.json: launchAutoHide false). main.js hides it when the game is ready,
// index.html's start-failure card when the start failed, and the guard below after `seconds` whatever happens, so a hung start never leaves the kid on it. Once only; a no-op on the web.
const splash = { timer: 0, done: false };
export function hideSplash() {
  clearTimeout(splash.timer);
  if (splash.done) return;
  splash.done = true;
  try { Promise.resolve(nativePlugin("SplashScreen")?.hide()).catch(() => { /* no splash to hide */ }); } catch (e) { /* no bridge: the splash goes by itself when the app is killed */ }
}
export function armSplashGuard(seconds) {
  if (isNative()) splash.timer = setTimeout(hideSplash, seconds * 1000);
}
