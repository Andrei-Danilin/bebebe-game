// SPEC-014 AC 13, SPEC-073: the farewell build — the last thing the old addresses serve (the old GitHub Pages address, by `release.yml`'s by-hand `farewell` job, and the old Worker `play`, by its `deploy-farewell` job; `npm run site -- --farewell`).
// Four files, no game module: index.html (scripts/farewell/page.html: "The game has moved! / Tap to continue", in the game's style, four languages; it
// packs this address's saves into #move=… of the new address and opens it), sw.js (scripts/farewell/sw.js: replaces the old game's worker, clears its
// caches, unregisters), the manifest and the icons (an installed old app keeps its look). Paths are relative: it works at /bebebe-game/ and anywhere.
// Node built-ins only; the texts, the new address and the cap are read from the game's own files (src/i18n.js, scripts/site-url.js, src/core/config.js).
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");
const { siteUrl } = require("./site-url.js");

const ROOT = path.resolve(__dirname, "..");
const FILES = ["manifest.webmanifest", "icons"];   // copied as they are
// the caches of the old game by the names it gave them (sw.js of every build since SPEC-001: `bebebe-v<N>`, `bebebe-<semver>-…`, `bebebe-b<N>-src|assets|audio|tracks-<hash>`, `bebebe-three-<version>`): the page and the
// worker delete exactly these, never another app's cache of the same origin (github.io is shared; a bare "bebebe-" prefix could be somebody else's)
const OLD_CACHES = /^bebebe-(?:b\d+-|three-|v\d+|\d+\.\d+\.\d+)/;
const TEXT_KEYS = ["siteMoved", "tapContinue", "reinstallHint", "moveCodeHint", "moveCopy", "moveCopied", "farewellPrivacy", "privacyBtn"];
const LANGS = ["en", "es", "pt", "ru"];

/** what the page needs from the game: { siteUrl (with a trailing slash), texts: { en: { siteMoved, tapContinue, reinstallHint, moveCodeHint, moveCopy, moveCopied, farewellPrivacy, privacyBtn }, … }, moveMax, room: { alphabet, length } (the game's room codes, for a ?room= link) } */
async function farewellInputs(over = {}) {
  const [{ I18N }, { CFG }] = await Promise.all(["src/i18n.js", "src/core/config.js"].map(f => import(pathToFileURL(path.join(ROOT, f)).href)));
  const texts = Object.fromEntries(LANGS.map(l => [l, Object.fromEntries(TEXT_KEYS.map(k => [k, I18N[l][k]]))]));
  return { siteUrl: await siteUrl(), texts, moveMax: CFG.MOVE_MAX, room: { alphabet: CFG.ONLINE.CODE_ALPHABET, length: CFG.ONLINE.CODE_LEN }, ...over };
}

// the page with its three placeholders filled; the values are JSON, and "<" is escaped so no text can close the script
const BACKSLASH = String.fromCharCode(92);
const json = v => JSON.stringify(v).replace(/</g, BACKSLASH + "u003c");
function pageHtml({ siteUrl: site, texts, moveMax, room }) {
  let html = fs.readFileSync(path.join(__dirname, "farewell", "page.html"), "utf8");
  for (const [mark, value] of [["/*TEXTS*/null", json(texts)], ['/*SITE*/""', json(site)], ["/*MOVE_MAX*/0", String(Number(moveMax))], ["/*ROOM*/null", json(room)], ["/*CACHES*/null", json(OLD_CACHES.source)]]) {
    if (!html.includes(mark)) throw new Error("farewell: placeholder " + mark + " is missing from page.html");
    html = html.replace(mark, () => value);
  }
  return html;
}

const withCaches = text => {
  if (!text.includes("/*CACHES*/null")) throw new Error("farewell: placeholder /*CACHES*/null is missing from sw.js");
  return text.replace("/*CACHES*/null", () => json(OLD_CACHES.source));
};

/** writes the farewell site into `out` (already emptied by the caller); → the entries written */
function writeFarewell(out, inputs, stamp = null) {
  if (!inputs || !/^https:\/\/[^/]+\/$/.test(inputs.siteUrl) && !/^http:\/\/localhost:\d+\/$/.test(inputs.siteUrl)) throw new Error("farewell: the new site's address is missing or has no trailing slash");
  fs.writeFileSync(path.join(out, "index.html"), pageHtml(inputs));
  fs.writeFileSync(path.join(out, "sw.js"), withCaches(fs.readFileSync(path.join(__dirname, "farewell", "sw.js"), "utf8")));
  const entries = ["index.html", "sw.js"];
  for (const f of FILES) { fs.cpSync(path.join(ROOT, f), path.join(out, f), { recursive: true }); entries.push(f); }
  if (stamp != null) { fs.writeFileSync(path.join(out, "version.txt"), String(stamp) + "\n"); entries.push("version.txt"); }
  return entries;
}

module.exports = { farewellInputs, pageHtml, writeFarewell };
