// SPEC-061 AC 4 / 6 / 7 / 8 / 9 / 10 / 11: the app's game updates without a device — the checker (interval, signature before download, one download, the safe moment, the saves written first, replay, hold,
// rollback, the built-in files' identity, orphaned bundles), Update now, Google Play's rules and the plugin adapter, all with a fake plugin. Manifests are signed by the real signer with a throwaway key.
import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { appUpdateNow, appUpdateTick, backgroundNetworkOk, capgoAdapter, createUpdater, initAppUpdate, onNetworkChange, safeMoment, setAppUpdateNow, startAppChecks, startAppUpdate } from "../../src/client/app-update.js";
import { setModeValue, ui } from "../../src/client/state.js";
import { CFG as SHIPPED } from "../../src/core/config.js";
import { LOOK } from "../../src/client/look.js";
import { BASE, FIELDS, manifest, newKeyPair, pair } from "./app-fixtures.mjs";
import { verifyManifest } from "../../src/client/app-manifest.js";

const { signBundle } = createRequire(import.meta.url)("../../scripts/app-bundle.js");

const CFG = { MANIFEST_URL: `${BASE}app-update.json`, BUNDLE_BASE: BASE, CHECK_EVERY: 3600, PLAY_HIGH_PRIORITY: 4, FLUSH_WAIT: 0.05, BOOT_WAIT: 0.5, PUBLIC_KEY: pair.publicKey };
const later = (ms = 15) => new Promise(r => setTimeout(r, ms));
const CURRENT = { version: "aaaa1111", built: 1000 };   // the bundle (or the built-in files) that runs, in the plugin's terms

afterEach(() => { setModeValue("home"); ui.onlinePlay = false; ui.purchasing = false; setAppUpdateNow("idle"); });

// log = the calls that decide what the app runs (get, download, set, flush, complete); more = the plugin's other calls (ready, drop, Play), kept apart so those assertions stay short
const UNAVAILABLE = { available: false, priority: 0, flexible: false, immediate: false, downloaded: false };
function fakePlugin(log, more, o) {
  const adapter = {
    current: async () => o.running,
    bundles: async () => o.bundles,
    download: async (m, onPercent) => {
      log.push(`download ${m.version}`);
      if (o.tap) o.tap.emit = onPercent;   // a test that must know when a joiner is listening
      onPercent(40);
      await o.gate;
      onPercent(80);
      if (o.failDownload) throw o.failDownload;
      return `id-${m.version}`;
    },
    set: async id => { log.push(`set ${id}`); if (o.setHangs) await new Promise(() => {}); if (o.failSet) throw new Error("no"); },
    drop: async id => { more.push(`drop ${id}`); if (o.dropHangs) await new Promise(() => {}); },
    ready: async () => { more.push("ready"); },
    rolledBack: async () => o.rolledBack,
    store: {
      info: async () => ({ ...UNAVAILABLE, ...o.store }),
      flexible: async () => { more.push("flexible"); },
      immediate: async () => { more.push("immediate"); },
      complete: async () => { log.push("complete"); },
      onDownloaded: async cb => { more.push("listen"); adapter.store.downloaded = cb; }
    }
  };
  return adapter;
}
const DEFAULTS = { dropHangs: false, running: null, bundles: [], failDownload: null, failSet: false, setHangs: false, rolledBack: null, store: {}, gate: null };
function rig({ answer = JSON.stringify(manifest()), cfg = CFG, booted = () => true, lines = [], settled, shipped = false, wifi = true, getGate = null, ...plugin } = {}) {
  const log = [], more = [], clock = { t: 0 }, texts = [answer], seen = { n: 0, sets: [], slow: 0 }, net = { ok: wifi };   // net.ok: this network may download in the background (SPEC-082)
  const adapter = fakePlugin(log, more, { ...DEFAULTS, ...plugin });
  const get = async url => {
    log.push(`get ${url}`);
    const t = texts[Math.min(log.filter(l => l.startsWith("get")).length - 1, texts.length - 1)];
    await getGate;   // a test that holds the answer back
    if (t instanceof Error) throw t;
    return t;
  };
  const issued = { get: async () => { const value = seen.n; if (seen.slow) await later(seen.slow); return value; }, set: n => { seen.n = n; seen.sets.push(n); } };
  const u = createUpdater({ adapter, versionCode: async () => 10001, get, settled: settled ?? (async () => { log.push("flush"); }), issued, log: t => lines.push(t), booted, now: () => clock.t, network: () => net.ok, cfg: shipped ? undefined : cfg });
  return { u, log, more, clock, texts, adapter, lines, seen, net };
}
const sets = log => log.filter(l => l.startsWith("set"));
const WAITING = { id: "mine", version: "aaaa1111", status: "pending", current: false };   // a bundle an earlier run downloaded (SPEC-094: it is switched to at the next launch)
const downloads = log => log.filter(l => l.startsWith("download"));
const nothingRan = log => !log.some(l => /^(download|set|flush)/.test(l));

test("a good manifest: downloaded once in the background; no tick switches to it, on the home screen, the map or anywhere (SPEC-094: it waits for the next launch)", async () => {
  const { u, log } = rig();
  await u.check();
  assert.deepEqual(log, [`get ${CFG.MANIFEST_URL}`, "download aaaa1111"]);
  for (const m of ["home", "map", "settings", "grownups"]) { setModeValue(m); u.tick(); u.tick(); await later(); }
  assert.deepEqual(log.slice(2), [], "the page is not reloaded under the kid, and nothing else runs");
});

test("SPEC-094 AC 1: at the next launch the downloaded bundle is switched to, behind the splash: the signed manifest is asked again, the saves are written, then set; the bundle is not downloaded again", async () => {
  const { u, log } = rig({ bundles: [WAITING] });
  await u.launch();
  assert.deepEqual(log, [`get ${CFG.MANIFEST_URL}`, "flush", "set mine"]);
  const nothing = rig();
  await nothing.u.launch();
  assert.deepEqual(nothing.log, [], "no bundle waits: nothing is asked, nothing waits, the start costs no time");
  const current = rig({ bundles: [{ ...WAITING, current: true }, { id: "bad", version: "bad00001", status: "error", current: false }, { id: "half", version: "aaaa1111", status: "downloading", current: false }] });
  await current.u.launch();
  assert.deepEqual(current.log, [], "the running bundle, a rolled-back one and a half-downloaded one are no candidates");
});

test("SPEC-094 AC 3: the launch switches only on a fresh \"switch\" for that very bundle: a hold, an older build, a needsNative, a replay, a refused signature, a newer version, a failed GET all start the running files", async () => {
  const answers = {
    hold: JSON.stringify(manifest({ hold: true })), older: JSON.stringify(manifest({ built: 10 })), needsNative: JSON.stringify(manifest({ minNative: 10002 })),
    "a bad signature": JSON.stringify(manifest({}, newKeyPair().privateKey)), "not json": "<html>", "another version": JSON.stringify(manifest({ version: "bbbb2222", built: 2000 })), offline: new Error("offline")
  };
  for (const [what, answer] of Object.entries(answers)) {
    const r = rig({ answer, bundles: [WAITING], running: { version: "oldoldold", built: 500 } });
    await r.u.launch();
    assert.deepEqual(sets(r.log), [], what);
    assert.ok(!r.log.includes("flush"), `${what}: no saves are written for a switch that does not happen`);
  }
  const replayed = rig({ bundles: [WAITING], running: { version: "oldoldold", built: 500 } });
  replayed.seen.n = 9000;   // the stored highest issued is above this manifest's (5000): an old manifest played again
  await replayed.u.launch();
  assert.deepEqual(sets(replayed.log), [], "a replay");
  const rollback = rig({ answer: JSON.stringify(manifest({ built: 100, rollback: true })), bundles: [WAITING], running: { version: "newer", built: 2000 } });
  await rollback.u.launch();
  assert.deepEqual(sets(rollback.log), ["set mine"], "a signed rollback to an older build is switched to too: the verdict is the one rule, not 'newer than the running build'");
  const running = rig({ bundles: [{ ...WAITING, current: true }], running: { version: "aaaa1111", built: 1000 } });
  await running.u.launch();
  assert.deepEqual(running.log, [], "the running version is no candidate");
  const held = rig({ answer: JSON.stringify(manifest({ hold: true })), bundles: [WAITING] });
  await held.u.launch(); await held.u.check();
  assert.deepEqual(held.more.filter(m => m.startsWith("drop")), ["drop mine"], "the check that follows the start drops what the hold stopped");
});

test("SPEC-094: the launch waits for the manifest at most BOOT_WAIT: a late answer starts the running files and switches nothing afterwards; a slow write or a failing set is no reason to stay", async () => {
  let open;
  const getGate = new Promise(r => { open = r; });
  const slow = rig({ bundles: [WAITING], getGate });
  const t0 = Date.now();
  await slow.u.launch();
  assert.ok(Date.now() - t0 < 2000, "it returned after BOOT_WAIT (0.5 s) although the GET never answered");
  open(); await later(40);
  assert.deepEqual(sets(slow.log), [], "the answer that came too late switches nothing: the game is already starting");
  assert.deepEqual(slow.lines, ["app update: the launch check was too slow"], "and the log says so, once");
  await slow.u.launch();
  assert.equal(slow.lines.length, 1, "once a run");
  const write = rig({ bundles: [WAITING], settled: () => new Promise(() => {}), cfg: { ...CFG, FLUSH_WAIT: 0.03 } });
  await write.u.launch();
  assert.deepEqual(sets(write.log), ["set mine"], "a write that never answers does not hold the update back for ever");
  const broken = rig({ bundles: [WAITING], failSet: true });
  await broken.u.launch();
  assert.deepEqual(broken.more.filter(m => m.startsWith("drop")), ["drop mine"], "a bundle that could not be switched to is not left on the disk");
  const hangs = rig({ bundles: [WAITING], setHangs: true });
  const t1 = Date.now();
  await hangs.u.launch();
  assert.ok(Date.now() - t1 < 2000, "a set that never answers is given up after BOOT_WAIT: the running files start");
  assert.deepEqual(hangs.more.filter(m => m.startsWith("drop")), ["drop mine"], "and the bundle is dropped");
  const noList = rig({ bundles: [WAITING] });
  noList.adapter.bundles = () => new Promise(() => {});
  const t2 = Date.now();
  await noList.u.launch();
  assert.ok(Date.now() - t2 < 2000 && noList.log.length === 0, "a plugin that never lists its bundles holds the start back for BOOT_WAIT at most");
});

test("the safe moments: home and map only — not a level, paused, the story, a scene, the shop, a purchase, an online room or the lobby (Play's update uses them; a game update never switches in a session)", () => {
  for (const m of ["play", "pause", "win", "lose", "story", "scene", "shop", "levelCard", "online", "settings", "grownups", "lang"]) { setModeValue(m); assert.equal(safeMoment(), false, m); }
  setModeValue("home"); ui.onlinePlay = true;
  assert.equal(safeMoment(), false, "an online level");
  ui.onlinePlay = false; ui.purchasing = true;
  assert.equal(safeMoment(), false, "a purchase (SPEC-055 sets the flag)");
  ui.purchasing = false;
  assert.equal(safeMoment(), true, "home");
  setModeValue("map");
  assert.equal(safeMoment(), true, "the map");
});


test("the check runs at most once per CHECK_EVERY, a failed GET counts, two checks at once make one", async () => {
  const { u, log, clock, texts } = rig({ answer: new Error("offline") });
  await Promise.all([u.check(), u.check()]);
  assert.equal(log.length, 1, "one GET");
  clock.t = 3599 * 1000; await u.check();
  assert.equal(log.length, 1, "inside the hour");
  texts.push(JSON.stringify(manifest()));
  clock.t = 3600 * 1000; await u.check();
  assert.equal(log.filter(l => l.startsWith("get")).length, 2, "an hour later");
  clock.t = 2 * 3600 * 1000; await u.check();
  assert.equal(downloads(log).length, 1, "the same bundle is not downloaded twice");
});

test("an unsigned, wrongly signed, damaged, empty-key or off-base manifest is never downloaded or activated", async () => {
  for (const [what, answer, cfg] of [
    ["unsigned", JSON.stringify({ ...manifest(), sig: "A".repeat(86) + "==" })],
    ["another key", JSON.stringify(manifest({}, newKeyPair().privateKey))],
    ["not json", "<html>"],
    ["a changed field", JSON.stringify({ ...manifest(), minNative: 1 })],
    ["a url on another host, signed (a leaked key or not, the app takes bundles from its own site only)", JSON.stringify(manifest({ url: "https://evil.test/app/app-bundle-aaaa1111.zip" }))],
    ["the right signature, an empty public key", JSON.stringify(manifest()), { ...CFG, PUBLIC_KEY: "" }]]) {
    const { u, log } = rig({ answer, cfg });
    await u.check(); u.tick(); await later();
    assert.ok(nothingRan(log), what);
  }
});

test("the shipped key is a P-256 SPKI public key, and the shipped config refuses a manifest signed by a key of its own making", async () => {
  const key = SHIPPED.APP_UPDATE.PUBLIC_KEY;
  const spki = crypto.createPublicKey({ key: Buffer.from(key, "base64"), format: "der", type: "spki" });
  assert.equal(spki.asymmetricKeyType, "ec");
  assert.equal(spki.asymmetricKeyDetails.namedCurve, "prime256v1");
  assert.ok(await globalThis.crypto.subtle.importKey("spki", Buffer.from(key, "base64"), { name: "ECDSA", namedCurve: "P-256" }, false, ["verify"]), "the page can import it");
  const { u, log } = rig({ shipped: true, answer: JSON.stringify(manifest({ url: `${SHIPPED.APP_UPDATE.BUNDLE_BASE}app-bundle-aaaa1111.zip` })) });
  await u.check(); u.tick(); await later();
  assert.ok(nothingRan(log));
});

test("the update numbers: READY_WAIT is what the plugin waits for notifyAppReady, and not less than the splash the game may need to start; the bundle base is under the site's address", () => {
  assert.ok(SHIPPED.APP_UPDATE.READY_WAIT >= LOOK.SPLASH_MAX_S, "a game that starts as slowly as the splash allows is not rolled back for it");
  assert.ok(SHIPPED.APP_UPDATE.BUNDLE_BASE.startsWith(SHIPPED.ONLINE.SHARE_BASE) && SHIPPED.APP_UPDATE.BUNDLE_BASE.endsWith(`/${SHIPPED.APP_UPDATE.APP_PATH}`));
  assert.ok(SHIPPED.APP_UPDATE.MANIFEST_URL.startsWith(SHIPPED.APP_UPDATE.BUNDLE_BASE));
});

test("the manifest of a newer app: no download (the store's update is for Update now and Play)", async () => {
  const { u, log } = rig({ answer: JSON.stringify(manifest({ minNative: 10002 })) });
  await u.check(); u.tick(); await later();
  assert.ok(nothingRan(log));
});

test("hold: a held app downloads nothing and, with a bundle already waiting, drops it instead of switching", async () => {
  const { u, log } = rig({ answer: JSON.stringify(manifest({ hold: true })) });
  await u.check(); u.tick(); await later();
  assert.ok(nothingRan(log));
  const waiting = rig();
  await waiting.u.check();
  waiting.texts.push(JSON.stringify(manifest({ hold: true, issued: 5001 })));
  waiting.clock.t = 3600 * 1000; await waiting.u.check(); waiting.u.tick(); await later();
  assert.deepEqual(waiting.more.filter(m => m.startsWith("drop")), ["drop id-aaaa1111"]);
  assert.deepEqual(sets(waiting.log), []);
});

test("rollback: an older build is refused unless the signed manifest says rollback and is newer than anything seen; the same version again is current", async () => {
  const running = { version: "newer", built: 2000 };
  const refused = rig({ running, answer: JSON.stringify(manifest({ built: 1000 })) });
  await refused.u.check(); refused.u.tick(); await later();
  assert.ok(nothingRan(refused.log));
  const back = rig({ running, answer: JSON.stringify(manifest({ built: 1000, rollback: true })) });
  await back.u.check(); back.u.tick(); await later();
  assert.deepEqual(back.log.slice(1), ["download aaaa1111"], "a signed rollback is downloaded like an update, and waits for the next launch");
  const same = rig({ running: CURRENT });
  await same.u.check(); await later();
  assert.deepEqual(downloads(same.log), []);
});

test("anti-replay: the highest issued is kept, a manifest issued earlier is refused (a hold, a rollback and a plain update alike), a later one is the way back", async () => {
  const run = rig({ running: { version: "newer", built: 2000 }, answer: JSON.stringify(manifest({ issued: 7000, hold: true })) });
  await run.u.check(); await later();
  assert.equal(run.seen.n, 7000, "a verified hold raises it too");
  for (const [what, m] of [["an old update", manifest({ issued: 6999, built: 3000 })], ["an old rollback", manifest({ issued: 6999, rollback: true, built: 1 })], ["an old hold", manifest({ issued: 6999, hold: true })]]) {
    const r = rig({ running: { version: "newer", built: 2000 }, answer: JSON.stringify(m) });
    r.seen.n = 7000;
    await r.u.check(); r.u.tick(); await later();
    assert.ok(nothingRan(r.log), what);
    assert.equal(r.seen.n, 7000, "and it does not lower it");
  }
  const back = rig({ running: { version: "newer", built: 2000 }, answer: JSON.stringify(manifest({ issued: 7001, rollback: true, built: 1 })) });
  back.seen.n = 7000;
  await back.u.check(); await later();
  assert.equal(back.seen.n, 7001);
  assert.equal(downloads(back.log).length, 1, "a rollback is a newer issued naming an older bundle");
});

test("the built-in files have an identity: the bundle they are is not downloaded, an older manifest is refused, a signed newer-issued rollback is taken", async () => {
  const same = rig({ running: CURRENT });   // the plugin says builtin: the adapter hands the stamp of the page
  await same.u.check(); await later();
  assert.deepEqual(downloads(same.log), [], "built-in = the manifest's version");
  const newer = rig({ running: { version: "builtin-sha", built: 2000 } });
  await newer.u.check(); await later();
  assert.deepEqual(downloads(newer.log), [], "built-in is newer (built 2000 > 1000) and the manifest is no rollback");
  const back = rig({ running: { version: "builtin-sha", built: 2000 }, answer: JSON.stringify(manifest({ rollback: true, issued: 6000 })) });
  await back.u.check(); await later();
  assert.equal(downloads(back.log).length, 1);
});

test("a hold is not bypassed through Update now: the verdict of the hold drops the bundle that waits, and the next tick has nothing to switch to", async () => {
  const { u, log, more, texts } = rig();
  setModeValue("online");
  await u.check();   // the bundle is downloaded and waits (the kid is in a room)
  texts.push(JSON.stringify(manifest({ hold: true, issued: 5001 })));
  const v = { phase: "idle", percent: 0 };
  await u.updateNow(v, () => true);   // the kid taps Update now: the manifest now says hold
  assert.deepEqual([v.phase, v.why], ["failed", "later"]);
  assert.deepEqual(more.filter(m => m.startsWith("drop")), ["drop id-aaaa1111"], "the bundle the hold was meant to stop is gone");
  setModeValue("home");
  u.tick(); await later();
  assert.deepEqual(sets(log), [], "and nothing is switched to");
});


test("a plugin that never answers a delete does not hold the check: tidy is bounded, and the next check can run", async () => {
  const { u, log, clock } = rig({ dropHangs: true, bundles: [{ id: "stale", version: "stale111", status: "success", current: false }], cfg: { ...CFG, FLUSH_WAIT: 0.03 } });
  await u.check();   // would never return if the delete had to answer
  assert.deepEqual(downloads(log), ["download aaaa1111"], "the check went on to its download");
  clock.t = 3600 * 1000;
  await u.check();
  assert.equal(log.filter(l => l.startsWith("get")).length, 2, "and busy was released: an hour later it asks again");
});


test("a fresh install (nothing stored) is not taken below its own files by a replayed old rollback: the floor is the commit time of what runs", async () => {
  const run = { version: "apk", built: 2000 };
  const old = rig({ running: run, answer: JSON.stringify(manifest({ rollback: true, built: 1000, issued: 1500 })) });
  await old.u.check(); old.u.tick(); await later();
  assert.ok(nothingRan(old.log), "issued 1500 is before the files' build (2000): stale by definition");
  assert.equal(old.seen.n, 0, "and it raises nothing");
  const fresh = rig({ running: run, answer: JSON.stringify(manifest({ rollback: true, built: 1000, issued: 6000 })) });
  await fresh.u.check(); await later();
  assert.equal(downloads(fresh.log).length, 1, "a rollback signed after the files were built is the way back");
});

test("a bundle the plugin did not finish (downloading, deleting) is never reused: it is deleted before the download that replaces it; a finished one (pending, success) is reused", async () => {
  for (const status of ["downloading", "deleting", "deleted"]) {
    const { u, log, more } = rig({ bundles: [{ id: "half", version: "aaaa1111", status, current: false }] });
    await u.check(); await later();
    assert.deepEqual(more.filter(m => m.startsWith("drop")), ["drop half"], status);
    assert.deepEqual(downloads(log), ["download aaaa1111"], `${status}: a fresh download`);
  }
  const ok = rig({ bundles: [{ id: "done", version: "aaaa1111", status: "success", current: false }] });
  await ok.u.check(); await later();
  assert.deepEqual([downloads(ok.log), ok.more.filter(m => m.startsWith("drop"))], [[], []], "a finished one is reused");
});

test("the stored highest issued never goes down, whichever of two overlapping asks reaches the store last", async () => {
  const { u, seen, texts } = rig({ answer: JSON.stringify(manifest({ issued: 8000 })) });
  texts.push(JSON.stringify(manifest({ issued: 7500 })));
  seen.slow = 20;   // both asks read the store before either writes it
  await Promise.all([u.check(), u.updateNow({ phase: "idle", percent: 0 }, () => true)]);
  assert.equal(seen.n, 8000);
  assert.deepEqual(seen.sets, [...seen.sets].sort((a, b) => a - b), "every write is at least the one before");
});

test("fields of another format still sign: sign takes what build wrote — optional flags missing, a field of a newer build present — and signs all of it", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fields-"));
  try {
    const zip = Buffer.from("zip");
    fs.writeFileSync(path.join(dir, "app-bundle-aaaa1111.zip"), zip);
    const fields = { version: "aaaa1111", srcHash: "bbbb2222", compat: 1, minNative: 10001, built: 1000, url: `${SHIPPED.APP_UPDATE.BUNDLE_BASE}app-bundle-aaaa1111.zip`, sha256: crypto.createHash("sha256").update(zip).digest("hex") };
    for (const extra of [{}, { note: "a field of a newer build" }]) {
      fs.writeFileSync(path.join(dir, "app-fields.json"), JSON.stringify({ ...fields, ...extra }));
      const { manifest: m } = await signBundle({ dir, out: path.join(dir, "out"), key: pair.privateKey, issued: 9000 });
      assert.equal(await verifyManifest(m, pair.publicKey), true, JSON.stringify(extra));
      assert.equal(m.note, extra.note, "a field it does not know is signed too, not dropped");
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a download the plugin refuses (the zip's sha256 is not the manifest's) activates nothing, and an Update now switch that fails drops the bundle", async () => {
  const bad = rig({ failDownload: new Error("checksum") });
  await bad.u.check(); bad.u.tick(); await later();
  assert.deepEqual(sets(bad.log), []);
  const broken = rig({ failSet: true }), v = { phase: "idle", percent: 0 };
  await broken.u.updateNow(v, () => true);
  assert.deepEqual([v.phase, broken.more.filter(m => m.startsWith("drop"))], ["failed", ["drop id-aaaa1111"]], "a bundle that could not be switched to is not left on the disk");
});

test("a version that was rolled back is never tried again: nothing is downloaded, even for a signed rollback", async () => {
  const { u, log } = rig({ bundles: [{ id: "x", version: "aaaa1111", status: "error", current: false }] });
  await u.check(); u.tick(); await later();
  assert.ok(nothingRan(log));
});

test("notifyAppReady: sent once, when the game is ready — not before, and whether or not any check works", async () => {
  let up = false;
  const { u, more } = rig({ booted: () => up, answer: new Error("offline") });
  u.tick(); u.tick();
  assert.deepEqual(more.filter(m => m === "ready"), [], "the game is still starting");
  await u.check();
  up = true; u.tick(); u.tick(); u.tick();
  assert.deepEqual(more.filter(m => m === "ready"), ["ready"], "once");
});

test("a rollback is written to the error log once, with the bundle's version and numbers only; a signature that is refused is logged once too", async () => {
  const one = rig({ rolledBack: "1000-aaaa1111" });
  await one.u.start(); await one.u.start();
  assert.deepEqual(one.lines.filter(l => /rolled back/.test(l)), ["app update: bundle 1000-aaaa1111 did not start and was rolled back"]);
  assert.ok(!one.lines.join().match(/https?:|key|name/i), "no address, key or name in it");
  const none = rig({ rolledBack: null });
  await none.u.start();
  assert.deepEqual(none.lines, []);
  const refused = rig({ answer: JSON.stringify(manifest({}, newKeyPair().privateKey)) });
  await refused.u.check();
  assert.deepEqual(refused.lines, ["app update: a manifest signature was refused (or this page has no WebCrypto)"]);
});

test("orphaned bundles: a listed one of the manifest's version is reused, the others of no use are deleted once a run — the running one and the rolled-back ones stay", async () => {
  const bundles = [
    { id: "cur", version: "oldoldold", status: "success", current: true }, { id: "mine", version: "aaaa1111", status: "pending", current: false },
    { id: "stale", version: "stale111", status: "success", current: false }, { id: "bad", version: "bad00001", status: "error", current: false }];
  const { u, log, more } = rig({ bundles });
  await u.check();
  assert.deepEqual(downloads(log), [], "the bundle of an earlier run is used, not downloaded again");
  assert.deepEqual(more.filter(m => m.startsWith("drop")), ["drop stale"], "only the one nobody uses");
  await u.launch();
  assert.deepEqual(sets(log), ["set mine"], "and the next launch starts it");
});

test("one download per version: a check and Update now at the same time share it, and Update now takes over the percent", async () => {
  let open;
  const gate = new Promise(r => { open = r; });
  const tap = {};
  const { u, log } = rig({ gate, tap });
  const view = { phase: "idle", percent: 0 };
  const check = u.check();
  await later();
  const now = u.updateNow(view, () => true);
  // Update now joins after its own signature check, which takes longer on a busy machine: wait until it listens (a fixed wait was flaky under prepush)
  for (let i = 0; i < 200 && view.percent !== 40; i++) { tap.emit(40); await later(5); }
  assert.equal(view.percent, 40, "Update now joined the download in flight");
  assert.equal(downloads(log).length, 1, "the same download");
  assert.equal(view.phase, "working");
  open();
  await check; await now;
  assert.equal(downloads(log).length, 1);
  assert.equal(view.percent, 80, "the progress of that one download reached the screen (a joiner gets what comes after it joined)");
  assert.deepEqual(sets(log), ["set id-aaaa1111"]);
});

test("Update now: the signature is checked first, then the bundle comes down with its progress, the saves are written, then the switch", async () => {
  const { u, log } = rig(), v = { phase: "idle", percent: 0 };
  await u.updateNow(v, () => true);
  assert.deepEqual(log.slice(1), ["download aaaa1111", "flush", "set id-aaaa1111"]);
  assert.equal(v.percent, 80);
  assert.equal(v.phase, "working", "the page reloads: nothing more to show");
  const refused = rig({ answer: JSON.stringify(manifest({}, newKeyPair().privateKey)) }), w = { phase: "idle", percent: 0 };
  await refused.u.updateNow(w, () => true);
  assert.equal(w.phase, "failed");
  assert.ok(nothingRan(refused.log), "an unsigned bundle is never downloaded");
});

test("Update now never switches under a kid who has gone to a level: the bundle waits for the next launch (SPEC-094: no tick switches it)", async () => {
  let open;
  const gate = new Promise(r => { open = r; });
  const { u, log } = rig({ gate }), v = { phase: "idle", percent: 0 };
  let here = true;
  const pending = u.updateNow(v, () => here);
  await later();
  here = false; setModeValue("play");   // the download is still coming; the kid leaves the error screen and starts a level
  open();
  await pending;
  assert.deepEqual(sets(log), [], "not in the middle of a level");
  assert.equal(v.phase, "idle");
  u.tick(); await later();
  assert.deepEqual(sets(log), [], "still in the level");
  setModeValue("home");
  u.tick(); await later();
  assert.deepEqual(sets(log), [], "at home no tick switches it either: it waits for the next launch");
});

test("Update now: a bundle this app cannot run opens Google Play's immediate update; no internet, a refused download, a replayed or held manifest is failed (try later); a second tap while it works does nothing", async () => {
  const needs = rig({ answer: JSON.stringify(manifest({ minNative: 10002 })) }), v = { phase: "idle", percent: 0 };
  await needs.u.updateNow(v);
  assert.deepEqual(needs.more, ["immediate"]);
  assert.equal(v.phase, "store");
  assert.ok(nothingRan(needs.log));
  for (const [what, o] of [["offline", { answer: new Error("offline") }], ["a refused download", { failDownload: new Error("checksum") }], ["a hold", { answer: JSON.stringify(manifest({ hold: true })) }], ["the running bundle", { running: CURRENT }]]) {
    const r = rig(o), out = { phase: "idle", percent: 0 };
    await r.u.updateNow(out, () => true);
    assert.deepEqual([what, out.phase, out.why], [what, "failed", "later"]);
    assert.deepEqual(sets(r.log), [], what);
  }
  const busy = rig(), w = { phase: "working", percent: 10 };
  await busy.u.updateNow(w);
  assert.deepEqual(busy.log, [], "already working");
});

test("Update now after a failure can be tried again", async () => {
  const { u, texts, log } = rig({ answer: new Error("offline") }), v = { phase: "idle", percent: 0 };
  await u.updateNow(v, () => true);
  assert.equal(v.phase, "failed");
  texts.push(JSON.stringify(manifest()));
  await u.updateNow(v, () => true);
  assert.ok(log.some(l => l.startsWith("set")));
});


// ----- Google Play (AC 9) -----
const PLAY = { available: true, flexible: true, immediate: true, priority: 0 };
// the game files are the newest (no bundle waits), so only Play has something to say
const playRig = o => rig({ running: CURRENT, ...o });

test("Play: a newer app in Play is a flexible update, asked once, when the bundle is fine and the kid is at the home screen or the map", async () => {
  const { u, more } = playRig({ store: PLAY });
  await u.check();
  setModeValue("play"); u.tick(); await later();
  assert.ok(!more.includes("flexible"), "never in a level");
  setModeValue("home"); u.tick(); u.tick(); await later();
  assert.deepEqual(more.filter(m => m === "flexible" || m === "immediate"), ["flexible"], "once");
  const early = playRig({ store: PLAY, booted: () => false });
  await early.u.check(); early.u.tick(); await later();
  assert.ok(!early.more.includes("flexible"), "not before the game is ready (the bundle is not known to be fine)");
});

test("Play: immediate when Play marks the update high priority; nothing when there is none or the update is not allowed; an online room blocks it", async () => {
  const high = playRig({ store: { ...PLAY, priority: 5 } });
  await high.u.check(); high.u.tick(); await later();
  assert.deepEqual(high.more.filter(m => m === "flexible" || m === "immediate"), ["immediate"]);
  const mid = playRig({ store: { ...PLAY, priority: 3 } });
  await mid.u.check(); mid.u.tick(); await later();
  assert.ok(mid.more.includes("flexible") && !mid.more.includes("immediate"), "below CFG.APP_UPDATE.PLAY_HIGH_PRIORITY it is flexible");
  for (const store of [{ ...PLAY, available: false }, { available: true, flexible: false, immediate: false, priority: 5 }]) {
    const none = playRig({ store });
    await none.u.check(); none.u.tick(); await later();
    assert.ok(!none.more.some(m => m === "flexible" || m === "immediate"));
  }
  const room = playRig({ store: PLAY });
  await room.u.check(); ui.onlinePlay = true; room.u.tick(); await later();
  assert.ok(!room.more.includes("flexible"), "not in an online room");
});

test("Play: a flexible update that came down is installed at the next safe moment, after the saves were written (and the app waits for a slow write)", async () => {
  const { u, log, adapter } = playRig({ store: PLAY });
  await u.start();
  adapter.store.downloaded();
  setModeValue("shop"); u.tick(); await later();
  assert.ok(!log.includes("complete"));
  setModeValue("map"); u.tick(); u.tick(); await later();
  assert.deepEqual(log.slice(-2), ["flush", "complete"]);
  assert.equal(log.filter(l => l === "complete").length, 1);
  const kept = playRig({ store: { ...PLAY, downloaded: true } });
  await kept.u.check(); kept.u.tick(); await later();
  assert.ok(kept.log.includes("complete"), "a download Play kept from an earlier run");
  let release;
  const slow = playRig({ store: { ...PLAY, downloaded: true }, settled: () => new Promise(r => { release = r; }), cfg: { ...CFG, FLUSH_WAIT: 5 } });
  await slow.u.check(); slow.u.tick(); await later();
  assert.ok(!slow.log.includes("complete"), "the write has not answered");
  release(); await later();
  assert.ok(slow.log.includes("complete"));
});

test("on the web nothing runs: no updater, the tick is a no-op, and Update now is a plain failure the screen says", async () => {
  assert.equal(globalThis.Capacitor, undefined);
  await initAppUpdate({ settled() { throw new Error("never"); }, issued: {} });
  startAppChecks();
  appUpdateTick();
  startAppUpdate(() => true);
  assert.deepEqual(appUpdateNow(), { phase: "failed", percent: 0, why: "later" });
  const copy = appUpdateNow();
  copy.phase = "idle";
  assert.equal(appUpdateNow().phase, "failed", "the state is read-only from outside");
});

test("capgoAdapter: the plugin's calls — checksum, the build time in the version, progress through a listener that is removed, the bundles, the built-in files' stamp, Play", async () => {
  const calls = [], removed = [];
  let onProgress;
  const raw = {
    addListener: async (name, cb) => { calls.push(["listen", name]); onProgress = cb; return { remove: () => removed.push(name) }; },
    download: async o => { calls.push(["download", o]); onProgress({ percent: 55 }); return { id: "b1" }; },
    set: async o => { calls.push(["set", o]); },
    delete: async o => { calls.push(["delete", o]); },
    notifyAppReady: async () => { calls.push(["ready"]); },
    current: async () => ({ bundle: { id: "b1", version: "1000-aaaa1111" } }),
    list: async () => ({ bundles: [{ id: "e", version: "900-bad00001", status: "error" }, { id: "b1", version: "1000-aaaa1111", status: "success" }, { id: "j", version: "junk", status: "error" }] }),
    getFailedUpdate: async () => ({ bundle: { version: "900-bad00001" } }),
    getAppUpdateInfo: async () => ({ updateAvailability: 2, updatePriority: 5, flexibleUpdateAllowed: true, immediateUpdateAllowed: false, installStatus: 11 }),
    startFlexibleUpdate: async () => { calls.push(["flexible"]); }, performImmediateUpdate: async () => { calls.push(["immediate"]); }, completeFlexibleUpdate: async () => { calls.push(["complete"]); }
  };
  const a = capgoAdapter(raw, { version: "built-in", built: 5 }), m = manifest(), seen = [];
  assert.equal(await a.download(m, p => seen.push(p)), "b1");
  assert.deepEqual(calls.find(c => c[0] === "download"), ["download", { url: FIELDS.url, version: "1000-aaaa1111", checksum: FIELDS.sha256 }]);
  assert.deepEqual([seen, removed], [[55], ["download"]], "the listener is taken off");
  await a.set("b1"); await a.drop("b1"); await a.ready();
  assert.deepEqual(calls.filter(c => ["set", "delete", "ready"].includes(c[0])), [["set", { id: "b1" }], ["delete", { id: "b1" }], ["ready"]]);
  assert.deepEqual(await a.current(), { built: 1000, version: "aaaa1111" });
  assert.deepEqual(await a.bundles(), [{ id: "e", version: "bad00001", status: "error", current: false }, { id: "b1", version: "aaaa1111", status: "success", current: true }, { id: "j", version: null, status: "error", current: false }]);
  assert.equal(await a.rolledBack(), "900-bad00001");
  assert.deepEqual(await a.store.info(), { available: true, priority: 5, flexible: true, immediate: false, downloaded: true });
  await a.store.flexible(); await a.store.immediate(); await a.store.complete();
  assert.deepEqual(calls.slice(-3), [["flexible"], ["immediate"], ["complete"]]);
  for (const bundle of [{ id: "builtin", version: "builtin" }, undefined, { version: "" }]) assert.deepEqual(await capgoAdapter({ current: async () => ({ bundle }) }, { version: "built-in", built: 5 }).current(), { version: "built-in", built: 5 }, "the built-in files: their own stamp");
});

// ----- SPEC-082: game updates download on Wi-Fi only -----
test("the network rule: wifi and ethernet only", () => {
  const on = { WIFI_ONLY: true };
  for (const type of ["wifi", "ethernet"]) assert.equal(backgroundNetworkOk(on, { type }), true, type);
  for (const type of ["cellular", "none", "unknown", "bluetooth", "wimax", "other", undefined]) assert.equal(backgroundNetworkOk(on, { type }), false, String(type));
  assert.equal(backgroundNetworkOk(on, undefined), false, "no Network Information API: not known to be Wi-Fi");
  assert.equal(backgroundNetworkOk({ WIFI_ONLY: false }, { type: "cellular" }), true, "the rule can be switched off (the emulator smoke's test build)");
});

test("the shipped WIFI_ONLY is true", () => {
  assert.equal(SHIPPED.APP_UPDATE.WIFI_ONLY, true);
});

test("on cellular the manifest is read but nothing downloads; the bundle waits for Wi-Fi", async () => {
  const { u, log } = rig({ wifi: false });
  await u.check(); u.tick(); await later();
  assert.deepEqual(log, [`get ${CFG.MANIFEST_URL}`], "the signed manifest is read, no download, nothing switched");
});

test("joining Wi-Fi runs a check and downloads: only the network change bypasses CHECK_EVERY, a resume on cellular does not re-fetch the manifest", async () => {
  const { u, log, net, clock } = rig({ wifi: false });
  await u.check();
  clock.t = 60 * 1000;   // a minute later, far inside CHECK_EVERY
  await u.check();
  assert.equal(log.filter(l => l.startsWith("get")).length, 1, "a resume on cellular inside CHECK_EVERY: no second fetch");
  await u.networkChanged();
  assert.deepEqual(downloads(log), [], "a change to another network that may not download does nothing");
  net.ok = true;
  await u.networkChanged();
  assert.deepEqual(downloads(log), ["download aaaa1111"], "the phone joined Wi-Fi: the check runs now");
  assert.equal(log.filter(l => l.startsWith("get")).length, 2);
  await u.networkChanged();
  assert.equal(log.filter(l => l.startsWith("get")).length, 2, "nothing waits for Wi-Fi any more: a change is no reason to ask");
});

test("the network change handler: a change to Wi-Fi checks, a change on cellular does not", async () => {
  const { u, log, net } = rig({ wifi: false });
  await u.check();
  const connection = new EventTarget();
  onNetworkChange(u, connection);
  connection.dispatchEvent(new Event("change")); await later();
  assert.deepEqual(downloads(log), [], "still cellular");
  net.ok = true;
  connection.dispatchEvent(new Event("change")); await later();
  assert.deepEqual(downloads(log), ["download aaaa1111"]);
  assert.doesNotThrow(() => onNetworkChange(u, undefined), "no Network Information API: nothing to listen to");
});

test("a hold on cellular still drops the waiting bundle; a bundle that is already downloaded still starts at launch on cellular", async () => {
  const hold = rig();
  await hold.u.check();   // downloaded on Wi-Fi, waits
  hold.net.ok = false;
  hold.texts.push(JSON.stringify(manifest({ hold: true, issued: 5001 })));
  hold.clock.t = 3600 * 1000; await hold.u.check(); hold.u.tick(); await later();
  assert.deepEqual(hold.more.filter(m => m.startsWith("drop")), ["drop id-aaaa1111"]);
  assert.deepEqual(sets(hold.log), []);
  const listed = rig({ wifi: false, bundles: [WAITING] });
  await listed.u.launch();
  assert.deepEqual([downloads(listed.log), sets(listed.log)], [[], ["set mine"]], "the download is done: starting it at launch costs no data, on cellular too");
});

test("the flexible Play offer waits for Wi-Fi; the immediate one does not", async () => {
  const flex = playRig({ store: PLAY, wifi: false });
  await flex.u.check(); flex.u.tick(); await later();
  assert.ok(!flex.more.includes("flexible"), "not on cellular");
  flex.net.ok = true; flex.u.tick(); await later();
  assert.deepEqual(flex.more.filter(m => m === "flexible" || m === "immediate"), ["flexible"], "on Wi-Fi");
  const high = playRig({ store: { ...PLAY, priority: 5 }, wifi: false });
  await high.u.check(); high.u.tick(); await later();
  assert.deepEqual(high.more.filter(m => m === "flexible" || m === "immediate"), ["immediate"], "a high priority update is the game's need");
  const done = playRig({ store: { ...PLAY, downloaded: true }, wifi: false });
  await done.u.check(); done.u.tick(); await later();
  assert.ok(done.log.includes("complete"), "installing a finished download costs no data");
});

test("Update now downloads on cellular", async () => {
  const { u, log } = rig({ wifi: false }), v = { phase: "idle", percent: 0 };
  await u.updateNow(v, () => true);
  assert.deepEqual(log.slice(1), ["download aaaa1111", "flush", "set id-aaaa1111"]);
  const needs = rig({ wifi: false, answer: JSON.stringify(manifest({ minNative: 10002 })) });
  await needs.u.updateNow({ phase: "idle", percent: 0 });
  assert.deepEqual(needs.more, ["immediate"], "and Play's immediate update");
});
