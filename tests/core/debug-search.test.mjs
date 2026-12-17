// SPEC-090 AC 1: debugSearch() of src/client/native.js is the one seam the debug parameters (?server, ?sim, ?lag, ?app, ?perf, ?phone, ?full, ?standalone, ...) are read through.
// It is empty in the app (SPEC-054) and on the production site (the host of SHARE_BASE); everywhere else (localhost, the dev server, any other host) it is the page's query as before.
// Node only: the page's `location` and the app's bridge are fakes put on globalThis.
import test from "node:test";
import assert from "node:assert/strict";
import { debugSearch } from "../../src/client/native.js";
import { DEPLOY, OLD_SITE_ORIGIN } from "../../src/core/deploy.js";

const QUERY = "?server=staging&sim=1&lag=200&room=K7QX2";
const on = (host, { native = false } = {}) => {
  globalThis.location = { host, search: QUERY };
  if (native) globalThis.Capacitor = { isNativePlatform: () => true }; else delete globalThis.Capacitor;
  return debugSearch();
};
test.afterEach(() => { delete globalThis.location; delete globalThis.Capacitor; });

test("on the production host the debug search is empty, so every debug parameter is ignored", () => {
  assert.equal(on(new URL(DEPLOY.ONLINE.SHARE_BASE).host), "");
});

test("on localhost and any other host it is the page's query as before", () => {
  for (const host of ["localhost:8123", "127.0.0.1:8123", "localhost", new URL(OLD_SITE_ORIGIN).host, "atrapar.bebebegames.com.evil.test"]) assert.equal(on(host), QUERY, host);
});

test("in the app it stays empty, whatever the host", () => {
  assert.equal(on("localhost", { native: true }), "");
  assert.equal(on("localhost:8123", { native: true }), "");
});
