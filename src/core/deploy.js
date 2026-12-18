// SPEC-014 (review fix): the deployment settings — where the game lives and which servers it talks to. They are NOT part of CORE_BUILD (scripts/precache.js leaves this file out of the hash, like
// build.js): moving the site or adding an origin must not make every installed client and the Room refuse each other with updateRequired. The release train still deploys the server when this file
// changes (scripts/release-scope.js watches src/core/). config.js merges these into CFG.ONLINE (ORIGINS, SERVERS, SHARE_BASE, the protocol table) and CFG (MOVE_MAX, FAREWELL_DAYS), so every
// `CFG.ONLINE.*` / `__bb.CFG` path is unchanged. Core module: imports nothing (a data leaf).

// SPEC-073: the site Worker `atrapar` on its own domain (wrangler.site.toml; the address is held here and nowhere else: scripts/site-url.js reads it). The old addresses stay origins of the servers
// until their farewell windows end: the old site `play` on workers.dev (wrangler.farewell.toml serves only the farewell build; old installed apps that have not updated yet still play online;
// scripts/site-url.js --old gives it to the release train's live check) and the old GitHub Pages origin
const SHARE_BASE = "https://atrapar.bebebegames.com/";
// SPEC-082: the network types (navigator.connection.type) that may carry a background download of the app's game files while APP_UPDATE.WIFI_ONLY is on; src/client/app-update.js and the emulator smoke read it
export const BACKGROUND_NETWORKS = Object.freeze(["wifi", "ethernet"]);
export const OLD_SITE_ORIGIN = "https://play.bebebe-atrapar.workers.dev";
const GITHUB_PAGES_ORIGIN = "https://andrei-danilin.github.io";
const APP_PATH = "app/";   // SPEC-061: where the site publishes the app's game bundles (scripts/app-bundle.js, the site's _headers)

/**
 * SPEC-059: the one place that turns an online server's base into the URLs the client calls: { base, rooms: "<https base>/rooms", health: "<https base>/health", ws: "<wss base>/ws?room=" } (append the room code to ws; SPEC-060: health is GET /health, the early version check).
 * A base that ends in "/" or "/ws" (a wrong or old address) gives the same URLs instead of a 404; an empty base (no server) gives empty URLs. net.js uses it, and so do the release smoke and the tests.
 * @param {string} base
 */
export function serverUrls(base) {
  const b = String(base || "").trim().replace(/[/]+$/, "").replace(/[/]ws$/, "").replace(/[/]+$/, "").replace(/^http/, "ws");   // the ws(s):// form, whatever scheme came in
  if (!b) return { base: "", rooms: "", health: "", ws: "" };
  const http = b.replace(/^ws/, "http");
  return { base: b, rooms: `${http}/rooms`, health: `${http}/health`, ws: `${b}/ws?room=` };
}

export const DEPLOY = {
  ONLINE: {
    // SHARE_BASE — the site's address: a room link points to it (also from an app; on localhost: to localhost itself); ORIGINS — what the online server always accepts (the sites and the app origins;
    // `:*` in place of a port = any port); localhost is added per environment by ORIGINS_EXTRA of online/wrangler.toml (dev, staging: yes; production: no)
    SHARE_BASE,
    ORIGINS: [GITHUB_PAGES_ORIGIN, OLD_SITE_ORIGIN, SHARE_BASE.replace(/[/]+$/, ""), "capacitor://localhost", "https://localhost"],
    // SERVERS — the online servers (?server=local|staging|prod; the site and the apps use prod): the BASE of each, scheme and host, no path (SPEC-059: the client adds /rooms and /ws itself,
    // through serverUrls below — an address that ended in /ws made the live site call /ws/rooms, a 404)
    SERVERS: { local: "ws://localhost:8787", staging: "wss://bebebe-online-staging.bebebe-atrapar.workers.dev", prod: "wss://bebebe-online.bebebe-atrapar.workers.dev" },
    // PROTOCOL_HISTORY — the protocol versions in order, with the UTC day the server began to require each; PROTOCOL (config.js) is the last, and the one before is accepted for PROTOCOL_GRACE_DAYS
    // after the day of the next (SPEC-014 AC 8), then updateRequired. To raise the protocol: PROTOCOL + 1 and a new entry with today's day. SPEC-060: the Room also compares COMPAT.version (compat.js),
    // and CFG.ONLINE.PROTOCOL is part of the compat probe, so a PROTOCOL bump is ALWAYS a COMPAT bump too: the grace below no longer keeps an old client online across it (its hello carries the old
    // COMPAT.version and gets updateRequired). It stays as the protocol gate only; a change of the wire format is a COMPAT bump (docs/architecture.md "Online compatibility")
    PROTOCOL_GRACE_DAYS: 30,
    PROTOCOL_HISTORY: [{ protocol: 1, since: "2026-11-29" }]
  },
  // SPEC-061: the Android app's game updates (the release train publishes the signed bundles on the site Worker under /app/; scripts/app-bundle.js, src/client/app-update.js). Here, not in config.js, so tuning one
  // does not move CORE_BUILD. BUNDLE_BASE — the address of the bundles (a manifest's `url` must start with it) and MANIFEST_URL — the file the app asks, both under APP_PATH; PUBLIC_KEY — the ECDSA P-256 key the manifests
  // are verified with (SPKI DER, base64; Andrei's, 2026-12-03: `node scripts/app-key.js --new` made the pair, the private half is the secret APP_BUNDLE_SIGNING_KEY of the environment `app-signing`, which only master reaches; an empty key would make the app refuse every
  // manifest). CHECK_EVERY — seconds: at most one check of the manifest per that long (on start and on return to the app); READY_WAIT — seconds a new bundle has to say notifyAppReady() once the game is ready (capacitor.config.json
  // appReadyTimeout = READY_WAIT x 1000, a test pins it; not less than LOOK.SPLASH_MAX_S: the game may take that long to start); PLAY_HIGH_PRIORITY — the Google Play update priority (0-5) from which it is installed at
  // once, not offered; FLUSH_WAIT — seconds the app waits for its saves to be written before it switches bundle or installs an update (it also bounds the updater's leftover deletes); BOOT_WAIT (SPEC-094) — seconds: at launch, behind the splash, a bundle that an earlier run downloaded is
  // switched to if the manifest, asked then, still says so within this long (no answer, or a no: the running files start); WIFI_ONLY (SPEC-082, Andrei 2026-12-03) — a background download and Play's flexible offer start only on Wi-Fi or a wired network
  // (navigator.connection.type); Update now ignores it
  APP_UPDATE: { APP_PATH, BUNDLE_BASE: SHARE_BASE + APP_PATH, MANIFEST_URL: SHARE_BASE + APP_PATH + "app-update.json", PUBLIC_KEY: "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEbIaEeydbZqQg9osC3gI0wCysNNCyjUSiCMKzwXRtn2tGXZwk5uyAfhxlGT/nS/G0t7RpIsy5IstREaez5wm4UQ==",
    CHECK_EVERY: 3600, READY_WAIT: 30, PLAY_HIGH_PRIORITY: 4, FLUSH_WAIT: 3, BOOT_WAIT: 2, WIFI_ONLY: true },
  // SPEC-086: who the privacy policy names (Andrei, D-13, 2026-12-03: publisher "BeBeBe Games"; the contact address is Cloudflare Email Routing to the developer's account) and the day the text last changed
  // (raise DATE with every change of privacyText in src/i18n.js: tests/core/privacy.test.mjs pins a hash of the text next to it); URL — the page (scripts/privacy.js writes it into the site, tests pin the path). privacyDoc() of src/i18n.js fills the texts with these
  PRIVACY: { PUBLISHER: "BeBeBe Games", CONTACT: "support@bebebegames.com", DATE: "2026-12-03", URL: SHARE_BASE + "privacy" },
  // MOVE_MAX — the biggest saved game the new site takes from the old address (#move=…), in bytes of JSON; more is ignored (SPEC-014 AC 13); FAREWELL_DAYS — how many days the old address
  // (GitHub Pages) keeps the farewell page before the repository goes private (SPEC-014 AC 14)
  MOVE_MAX: 65536,
  FAREWELL_DAYS: 14
};
