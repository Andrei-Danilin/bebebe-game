/* global self, caches */
// SPEC-014 AC 13: the farewell build's service worker. It sits at the old address's sw.js, so a device that still has the old game's worker gets this one on its
// next visit (the browser checks sw.js on every navigation): it takes over at once, deletes the caches of the old game (the keys the game names, OLD_CACHES; another app on the same origin is left alone), unregisters itself and reloads the open
// pages — an installed old app then shows the farewell page, never a frozen old game. It answers no request (no fetch handler: everything comes from the network).
const OLD_CACHES = new RegExp(/*CACHES*/null);   // filled in by scripts/farewell.js: the old game's cache names, the same list as the page's
self.addEventListener("install", () => { self.skipWaiting(); });
self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    try { for (const key of await caches.keys()) if (OLD_CACHES.test(key)) await caches.delete(key); } catch (e) { /* nothing cached, or no access */ }
    try { await self.registration.unregister(); } catch (e) { /* already gone */ }
    try { for (const client of await self.clients.matchAll({ type: "window" })) client.navigate(client.url); } catch (e) { /* a page that cannot be navigated stays */ }
  })());
});
