// SPEC-079 AC 3: scripts/live-smoke.js tolerates exactly one console error — Chromium's refusal of Cloudflare's injected Web Analytics beacon by our Content Security Policy (the edge adds the script to the
// HTML of a Workers custom domain although the setting is off; nothing loads, nothing is sent) — and nothing else. The matcher is pure; the browser part runs in tests/site.spec.js and the release.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { isBlockedBeacon, isBeaconRequest } = createRequire(import.meta.url)("../../scripts/live-smoke.js");

// the text of the release run 46785288228 (the hashes shortened)
const REAL = "Loading the script 'https://static.cloudflareinsights.com/beacon.min.js/vce70…' violates the following Content Security Policy directive: \"script-src 'self' 'sha256-aaa=' 'sha256-bbb='\". Note that 'script-src-elem' was not explicitly set, so 'script-src' is used as a fallback. The action has been blocked.";

test("the live smoke ignores only the CSP-blocked Cloudflare beacon", () => {
  assert.equal(isBlockedBeacon(REAL), true, "the text of run 46785288228");
  assert.equal(isBlockedBeacon(REAL.replace("static.cloudflareinsights.com", "static.example.com")), false, "a script of another host");
  assert.equal(isBlockedBeacon(REAL.replace("static.cloudflareinsights.com/", "static.cloudflareinsights.com.evil.test/")), false, "a host that only starts like it");
  assert.equal(isBlockedBeacon(REAL.replace("Loading the script", "Loading the image")), false, "another kind of resource");
  assert.equal(isBlockedBeacon(REAL.replace("violates the following Content Security Policy directive", "violates something else")), false, "not a CSP refusal");
  assert.equal(isBlockedBeacon(`[Report Only] ${REAL}`), false, "a report-only policy blocked nothing");
  assert.equal(isBlockedBeacon("Failed to load resource: net::ERR_BLOCKED_BY_CSP"), false);
  assert.equal(isBlockedBeacon("Uncaught TypeError: x is not a function"), false, "any other console error");
});

test("a finished request to a cloudflareinsights.com host, or to the site's own /cdn-cgi/, is the beacon (or an edge script) running", () => {
  const site = "https://atrapar.bebebegames.com";
  for (const u of ["https://static.cloudflareinsights.com/beacon.min.js/vce70", "https://cloudflareinsights.com/cdn-cgi/rum", "https://static.cloudflareinsights.com:443/x", "https://static.cloudflareinsights.com./beacon.min.js", "https://user:pw@static.cloudflareinsights.com/x", `${site}/cdn-cgi/rum?`, `${site}/cdn-cgi/scripts/x.js`]) assert.equal(isBeaconRequest(u, site), true, u);
  for (const u of [`${site}/`, `${site}/src/main.js`, "https://cloudflareinsights.com.evil.test/x", "https://notcloudflareinsights.com/x", "https://evil.test/?u=cloudflareinsights.com", "https://cloudflareinsights.com@evil.test/x", "https://other.example/cdn-cgi/rum", "not a url", ""]) assert.equal(isBeaconRequest(u, site), false, u);
});
