// What `npm run shots` (scripts/shots.js) and `npm run store:shots` (scripts/store-shots.js) share: the test helpers, and a run in a browser against the game served from this checkout.
// Playwright and the test helpers are required where they are used, never at the top: the core tests import these scripts for their lists in the dependency-free `core` job (no npm install).

/** the test helpers and the audit's screens, loaded when a picture is taken */
const lib = () => ({ ...require("../tests/helpers"), ...require("../tests/audit-screens") });

/** `run(site, browser)` against this checkout served on a free port and a headless Chromium (the tests' GL flags); the exit code it returns; both are closed afterwards */
async function withSite(run) {
  const { chromium } = require("@playwright/test"), { browserArgs } = require("../tests/test-env"), { startServer } = require("./serve");
  const site = await startServer(), browser = await chromium.launch({ headless: true, args: browserArgs() });
  try { return await run(site, browser); }
  finally { await Promise.all([browser.close(), site.close()]); }
}

/** the end of a picture-taking script: run it, turn what it returns into the exit code */
const exitWith = promise => promise.then(code => { process.exitCode = code; }, e => { console.error(e); process.exitCode = 1; });

module.exports = { lib, withSite, exitWith };
