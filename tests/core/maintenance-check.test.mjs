// SPEC-053 AC 6 / 14: `npm run maintenance:check` (scripts/maintenance-check.js) on fixtures: the files, the registry and `npm outdated` are injected, so there is no network and no shell. Node only.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { behind, check, render, toFinding, TITLE, ZERO_MINORS } = createRequire(import.meta.url)("../../scripts/maintenance-check.js");
const TODAY = "2026-11-30";

// an environment of fixtures; every part can be replaced
function env(over = {}) {
  const files = {
    "security/vendored.json": JSON.stringify({ packages: [{ name: "three", version: "0.187.0", ecosystem: "npm", path: "vendor/three" }] }),
    "online/package.json": JSON.stringify({ devDependencies: { wrangler: "4.169.0" } }),
    "package.json": JSON.stringify({ devDependencies: { "@playwright/test": "1.65.1" } }),
    "security/deadlines.json": JSON.stringify({ deadlines: [{ id: "play-target-sdk", what: "target SDK", due: "2027-08-31" }], android: { capacitor: { ours: null } } }),
    ".github/workflows/tests.yml": 'node-version: "24"\nnode-version: "24"\n',
  };
  const registry = { three: "0.187.0", wrangler: "4.169.0", "@playwright/test": "1.65.1" };
  return {
    read: rel => { if (!(rel in files)) throw new Error("no fixture " + rel); return files[rel]; },
    exists: rel => rel in files,
    fetchJson: async url => {
      if (url.endsWith("/index.json")) return [{ version: "v24.12.0", lts: "Krypton" }, { version: "v23.1.0", lts: false }];
      const name = decodeURIComponent(url.replace("https://registry.npmjs.org/", "").replace(/\/latest$/, ""));
      if (!(name in registry)) throw new Error("HTTP 404");
      return { version: registry[name] };
    },
    outdated: () => ({}),
    files, registry, ...over,
  };
}

test("behind: major, minor, patch, current; a 0.x library is a major after three minors; junk is unknown", () => {
  assert.equal(behind("1.2.3", "2.0.0"), "major");
  assert.equal(behind("1.2.3", "1.3.0"), "minor");
  assert.equal(behind("1.2.3", "1.2.9"), "patch");
  assert.equal(behind("1.2.3", "1.2.3"), "current");
  assert.equal(behind("2.0.0", "1.9.0"), "current", "ahead of the registry (a pre-release): not behind");
  assert.equal(ZERO_MINORS, 3);
  assert.equal(behind("0.187.0", "0.189.0"), "minor");
  assert.equal(behind("0.187.0", "0.190.1"), "major");
  assert.equal(behind(undefined, "1.0.0"), "unknown");
});

test("everything current: nothing flagged, no issue finding", async () => {
  const r = await check(env(), TODAY);
  assert.deepEqual(r.flagged, []);
  assert.equal(toFinding(r), null);
  const md = render(r);
  assert.match(md, /Nothing is behind by a major/);
  assert.match(md, /Capacitor \/ Android: not set up yet \(SPEC-054/);
  assert.match(md, /play-target-sdk: 2027-08-31, 274 day\(s\) left/);
});

test("a vendored three.js 3+ revisions behind, wrangler or Playwright a major behind, and an old CI Node are flagged and make ONE maintenance issue", async () => {
  const e = env();
  e.registry.three = "0.191.0"; e.registry.wrangler = "5.0.1"; e.registry["@playwright/test"] = "2.0.0";
  e.fetchJson = (orig => async url => (url.endsWith("/index.json") ? [{ version: "v26.1.0", lts: "Lithium" }] : orig(url)))(e.fetchJson);
  const r = await check(e, TODAY);
  assert.equal(r.flagged.length, 4);
  assert.ok(r.flagged.some(x => /^three 0\.187\.0 → 0\.191\.0 \(vendored\)/.test(x)));
  assert.ok(r.flagged.some(x => /^wrangler 4\.169\.0 → 5\.0\.1/.test(x)));
  assert.ok(r.flagged.some(x => /^@playwright\/test/.test(x)));
  assert.ok(r.flagged.some(x => /^Node 24 in CI → current LTS 26 \(Lithium\)/.test(x)));
  const f = toFinding(r);
  assert.equal(f.title, TITLE);
  assert.deepEqual([f.label, f.issue, f.level], ["maintenance", true, "WARNING"]);
  assert.match(f.body, /Needs the monthly pass \(4\)/);
});

test("npm outdated rows are listed and a major in them is flagged; a minor is only listed", async () => {
  const e = env({ outdated: dir => (dir === "." ? { eslint: { current: "10.1.0", wanted: "10.2.0", latest: "11.0.0" }, sharp: { current: "0.35.5", wanted: "0.35.6", latest: "0.35.6" } } : {}) });
  const r = await check(e, TODAY);
  assert.deepEqual(r.flagged, ["eslint 10.1.0 → 11.0.0 (npm .)"]);
  const md = render(r);
  assert.match(md, /\| npm \. \| sharp \| 0\.35\.5 \| 0\.35\.6 \| patch/);
});

test("a deadline closer than 90 days, or past, is flagged; a far one is only listed", async () => {
  const e = env();
  e.files["security/deadlines.json"] = JSON.stringify({ deadlines: [{ id: "soon", what: "x", due: "2027-02-27" }, { id: "late", what: "y", due: "2026-11-01" }, { id: "far", what: "z", due: "2027-03-01" }] });
  const r = await check(e, TODAY);
  assert.deepEqual(r.flagged, ["deadline soon: 2027-02-27 (89 day(s) left)", "deadline late: 2026-11-01 (29 day(s) ago)"]);
});

test("the android table: once SPEC-054 fills it, an old Capacitor or a target SDK below the required one is flagged", async () => {
  const e = env();
  e.files["security/deadlines.json"] = JSON.stringify({ deadlines: [], android: { capacitor: { ours: "6.1.0", latestMajor: 8 }, targetSdk: { ours: 34, required: 35, requiredFrom: "2027-08-31" }, playBillingLibrary: { ours: 7, required: 7, requiredFrom: "2027-08-31" } } });
  const r = await check(e, TODAY);
  assert.deepEqual(r.flagged, ["Capacitor 6.1.0 behind major 8"], "the target SDK deadline is 274 days away: listed, not flagged yet");
  assert.ok(r.android.some(x => /targetSdk: ours 34, required 35 from 2027-08-31 — behind/.test(x)));
  assert.ok(r.android.some(x => /playBillingLibrary: ours 7, required 7.* — ok/.test(x)));
  e.files["security/deadlines.json"] = JSON.stringify({ deadlines: [], android: { capacitor: { ours: "8.0.0", latestMajor: 8 }, targetSdk: { ours: 34, required: 35, requiredFrom: "2026-12-31" } } });
  assert.deepEqual((await check(e, TODAY)).flagged, ["targetSdk 34 < required 35 from 2026-12-31"]);
});

test("a failed lookup (the registry is down) is reported as not checked and never fails the check", async () => {
  const e = env({ fetchJson: async () => { throw new Error("offline"); }, outdated: () => { throw new Error("npm missing"); } });
  const r = await check(e, TODAY);
  assert.deepEqual(r.flagged, []);
  assert.ok(r.notes.some(n => /three latest: not checked \(offline\)/.test(n)));
  assert.ok(r.notes.some(n => /npm outdated \.: not checked \(npm missing\)/.test(n)));
  assert.match(render(r), /### Not checked/);
});

test("npm outdated that answered { error } is a not-checked note, never a package named error", async () => {
  const e = env({ outdated: dir => (dir === "." ? { error: { code: "ENOENT", summary: "no node_modules here", detail: "run npm ci" } } : { eslint: { current: "10.1.0", wanted: "10.1.0", latest: "11.0.0" } }) });
  const r = await check(e, TODAY);
  assert.ok(!r.rows.some(x => x.name === "error"), "no row for the error");
  assert.ok(r.notes.some(n => /^npm outdated \.: not checked \(no node_modules here\)$/.test(n)), r.notes.join("|"));
  assert.ok(r.rows.some(x => x.name === "eslint" && x.area === "npm online"), "the other folder is still read");
  assert.match(render(r), /### Not checked/);
  // a package that really is called "error" (it would have current / latest) is still a row
  const r2 = await check(env({ outdated: () => ({ error: { current: "1.0.0", wanted: "1.0.0", latest: "2.0.0" } }) }), TODAY);
  assert.ok(r2.rows.some(x => x.name === "error"));
});
