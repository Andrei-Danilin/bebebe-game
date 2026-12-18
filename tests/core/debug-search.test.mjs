// SPEC-090 AC 1: debugSearch() of src/client/native.js is the one seam the debug parameters (?server, ?sim, ?lag, ?app, ?perf, ?phone, ?full, ?standalone, ...) are read through.
// It fails closed: the page's query only on a page of this machine (localhost, 127.0.0.1, [::1], any port); empty everywhere else — the production site however it is addressed
// (its host with a trailing dot or another port reach the same game), the old farewell address, any other host — and in the app (SPEC-054).
// Node only: the page's `location` and the app's bridge are fakes put on globalThis.
import test from "node:test";
import assert from "node:assert/strict";
import { debugSearch } from "../../src/client/native.js";
import { DEPLOY, OLD_SITE_ORIGIN } from "../../src/core/deploy.js";

const QUERY = "?server=staging&sim=1&lag=200&room=K7QX2";
const on = (host, { native = false } = {}) => {
  const url = new URL("http://" + host);
  globalThis.location = { host: url.host, hostname: url.hostname, search: QUERY };
  if (native) globalThis.Capacitor = { isNativePlatform: () => true }; else delete globalThis.Capacitor;
  return debugSearch();
};
test.afterEach(() => { delete globalThis.location; delete globalThis.Capacitor; });

test("on the production site, however it is addressed, and on any other host the debug search is empty", () => {
  const site = new URL(DEPLOY.ONLINE.SHARE_BASE).hostname;
  for (const host of [site, site + ".", site + ":8443", "www." + site, site + ".evil.test", new URL(OLD_SITE_ORIGIN).host, "example.com", "192.168.1.5:8123", "10.0.2.2:8123", "localhost.evil.test"]) assert.equal(on(host), "", host);
});

test("on localhost, 127.0.0.1 and [::1], with or without a port, it is the page's query", () => {
  for (const host of ["localhost", "localhost:8123", "127.0.0.1", "127.0.0.1:8123", "[::1]", "[::1]:8123"]) assert.equal(on(host), QUERY, host);
});

test("in the app it stays empty, whatever the host", () => {
  assert.equal(on("localhost", { native: true }), "");
  assert.equal(on("localhost:8123", { native: true }), "");
});
