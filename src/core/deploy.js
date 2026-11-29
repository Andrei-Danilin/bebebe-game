// SPEC-014 (review fix): the deployment settings — where the game lives and which servers it talks to. They are NOT part of CORE_BUILD (scripts/precache.js leaves this file out of the hash, like
// build.js): moving the site or adding an origin must not make every installed client and the Room refuse each other with updateRequired. The release train still deploys the server when this file
// changes (scripts/release-scope.js watches src/core/). config.js merges these into CFG.ONLINE (ORIGINS, SERVERS, SHARE_BASE, the protocol table) and CFG (MOVE_MAX, FAREWELL_DAYS), so every
// `CFG.ONLINE.*` / `__bb.CFG` path is unchanged. Core module: imports nothing (a data leaf).

// the site Worker `play` (wrangler.site.toml; the address is held here and nowhere else: scripts/site-url.js reads it) and the old GitHub Pages origin (until the farewell window ends)
const SHARE_BASE = "https://play.bebebe-atrapar.workers.dev/";
const GITHUB_PAGES_ORIGIN = "https://andrei-danilin.github.io";

export const DEPLOY = {
  ONLINE: {
    // SHARE_BASE — the site's address: a room link points to it (also from an app; on localhost: to localhost itself); ORIGINS — what the online server always accepts (the sites and the app origins;
    // `:*` in place of a port = any port); localhost is added per environment by ORIGINS_EXTRA of online/wrangler.toml (dev, staging: yes; production: no)
    SHARE_BASE,
    ORIGINS: [GITHUB_PAGES_ORIGIN, SHARE_BASE.replace(/[/]+$/, ""), "capacitor://localhost", "https://localhost"],
    // SERVERS — the online servers (?server=local|staging|prod; the site and the apps use prod)
    SERVERS: { local: "ws://localhost:8787", staging: "wss://bebebe-online-staging.bebebe-atrapar.workers.dev/ws", prod: "wss://bebebe-online.bebebe-atrapar.workers.dev/ws" },
    // PROTOCOL_HISTORY — the protocol versions in order, with the UTC day the server began to require each; PROTOCOL (config.js) is the last, and the one before is accepted for PROTOCOL_GRACE_DAYS
    // after the day of the next (SPEC-014 AC 8), then updateRequired. To raise the protocol: PROTOCOL + 1 and a new entry with today's day. While the Room also requires the exact CORE_BUILD
    // (hello.core), a change of the core or of the texts refuses older clients whatever the protocol: the grace matters once the Room can serve the previous core (BACKLOG)
    PROTOCOL_GRACE_DAYS: 30,
    PROTOCOL_HISTORY: [{ protocol: 1, since: "2026-11-29" }]
  },
  // MOVE_MAX — the biggest saved game the new site takes from the old address (#move=…), in bytes of JSON; more is ignored (SPEC-014 AC 13); FAREWELL_DAYS — how many days the old address
  // (GitHub Pages) keeps the farewell page before the repository goes private (SPEC-014 AC 14)
  MOVE_MAX: 65536,
  FAREWELL_DAYS: 14
};
