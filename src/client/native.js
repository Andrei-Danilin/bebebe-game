// SPEC-054: the one place that knows the game runs inside the Android app (Capacitor's WebView). There is no bundler, so no @capacitor package is imported:
// the app's bridge puts `Capacitor` on the window before the page's scripts run. The web build has none, so everything here is a no-op there.
export function isNative() {
  try { return !!/** @type {any} */ (globalThis).Capacitor?.isNativePlatform?.(); } catch (e) { return false; }   // a broken bridge object is the web
}

// SPEC-054 AC 2: the query the debug flags (?sim, ?phone, ?standalone, ?server, ?full, ?perf, ?lag, ?jitter, ?netdebug) are read from: empty in the app, so a flag never changes how a store build plays
export const debugSearch = () => (isNative() ? "" : location.search);

// a native plugin by its id (the bridge puts every plugin of the app on Capacitor.Plugins, no npm import); undefined on the web or when the app has not got it
export const nativePlugin = name => (isNative() ? /** @type {any} */ (globalThis).Capacitor.Plugins?.[name] : undefined);
