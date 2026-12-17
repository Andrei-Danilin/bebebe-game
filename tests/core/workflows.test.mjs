// SPEC-058 AC 8: a static check of the two workflow files, read as text (there is no YAML parser in the repo). It catches a later edit that drops a guard:
//   - release.yml: every job that lists `test` in `needs` accepts a skipped `test` only when `resolve` said `tested == 'true'`; `resolve` may read the Actions API; the test job is skipped on `tested`;
//   - tests.yml: the `plan` job is the first job, and `test` and `report` wait for it and run only on `full`; the quick jobs (lint, quality, typecheck, core, online, stall) do not depend on it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";

const read2 = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");   // a file of the repository
const read = f => fs.readFileSync(new URL(`../../.github/workflows/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

// the jobs of a workflow: { id: { text, needs: [...], if, name } } (a job starts at "  id:" under "jobs:", keys at 4 spaces)
function jobsOf(yml) {
  const body = yml.slice(yml.indexOf("\njobs:\n") + 6), jobs = {};
  const starts = [...body.matchAll(/^ {2}([a-z][a-z0-9-]*):\s*$/gm)];
  starts.forEach((m, i) => {
    const text = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : undefined);
    // `needs: x`, `needs: [x, y]` or a block list (`needs:` then `- x` lines)
    const block = /^ {4}needs:[ \t]*\n((?: {6}- .+\n)+)/m.exec(text);
    const needs = block ? block[1].split("\n").filter(Boolean).map(l => l.replace(/^ +- /, "")).join(",") : (text.match(/^ {4}needs:[ \t]*(.+)$/m) || [])[1] || "";
    jobs[m[1]] = {
      text,
      needs: needs.replace(/[[\]]/g, "").split(",").map(x => x.trim()).filter(Boolean),
      if: ((text.match(/^ {4}if:\s*(.+)$/m) || [])[1] || "").trim(),
      name: ((text.match(/^ {4}name:\s*(.+)$/m) || [])[1] || "").trim(),
    };
  });
  return jobs;
}

const GUARD = "needs.test.result == 'success' || (needs.test.result == 'skipped' && needs.resolve.outputs.tested == 'true')";
// the `||` that sit outside every parenthesis of an expression (the `${{ }}` braces are not parentheses; quoted strings are skipped)
function topLevelOr(expr) {
  let depth = 0, quote = false, n = 0;
  for (let i = 0; i < expr.length; i++) {
    const c = expr[i];
    if (c === "'") quote = !quote;
    else if (quote) continue;
    else if (c === "(") depth++;
    else if (c === ")") depth--;
    else if (c === "|" && expr[i + 1] === "|" && depth === 0) { n++; i++; }
  }
  return n;
}

test("release.yml: every job after `test` accepts success, or skipped only when resolve said tested", () => {
  const jobs = jobsOf(read("release.yml"));
  const after = Object.entries(jobs).filter(([, j]) => j.needs.includes("test"));
  assert.deepEqual(after.map(([id]) => id), ["staging", "production", "deploy-site"], "the jobs that wait for the tests (a new one must be guarded too)");
  for (const [id, j] of after) {
    assert.ok(j.needs.includes("resolve"), `${id} needs resolve (it reads resolve's output)`);
    assert.ok(j.if.includes("!cancelled()"), `${id}: !cancelled() (a skipped test must not skip the job)`);
    assert.ok(j.if.includes(`(${GUARD})`), `${id}: the guarded test condition, parenthesised (an && after an unparenthesised || would bind to the wrong side)`);
    assert.equal(topLevelOr(j.if), 0, `${id}: no top-level || outside parentheses: the guard is one && term`);
    assert.ok(j.if.includes("needs.build.result == 'success'"), `${id}: a green build`);
    assert.equal((j.if.match(/needs\.test\.result/g) || []).length, 2, `${id}: test.result is read only inside the guard`);
  }
  // the old conditions stay
  assert.ok(jobs.staging.if.includes("needs.resolve.outputs.online == 'true'"));
  assert.ok(jobs.production.if.includes("needs.resolve.outputs.online == 'true'") && jobs.production.if.includes("needs.staging.result == 'success'"));
  for (const s of ["staging", "production"]) assert.ok(jobs["deploy-site"].if.includes(`contains(fromJSON('["success","skipped"]'), needs.${s}.result)`), `deploy-site: ${s} success or skipped`);
  // nothing else waits for test, and nothing reads test.result outside these three
  const y = read("release.yml");
  assert.equal((y.match(/needs\.test\.result/g) || []).length, 6, "three jobs × (success, skipped)");
});

test("release.yml: every job downstream of `test` or `deploy-site`, directly or through another job, has an explicit result condition (a skip up the chain must not skip it silently)", () => {
  const jobs = jobsOf(read("release.yml"));
  const down = new Set(["test", "deploy-site"]);
  for (let grew = true; grew;) {
    grew = false;
    for (const [id, j] of Object.entries(jobs)) if (!down.has(id) && id !== "farewell" && j.needs.some(n => down.has(n))) { down.add(id); grew = true; }
  }
  assert.deepEqual([...down].filter(id => !["test", "deploy-site"].includes(id)).sort(), ["deploy-farewell", "live-smoke", "production", "staging"].sort(), "the jobs that wait, directly or not, for test or deploy-site");
  for (const id of down) {
    if (id === "test") continue;
    const j = jobs[id];
    assert.ok(j.if.includes("!cancelled()"), `${id}: !cancelled() — without it a skipped need skips the job`);
    for (const n of j.needs.filter(n => down.has(n))) assert.ok(j.if.includes(`needs.${n}.result`), `${id}: says what it accepts of ${n} (skipped is not the same as success)`);
  }
  assert.equal(jobs["live-smoke"].if, "${{ !cancelled() && needs.deploy-site.result == 'success' }}", "only a deployed site is smoked");
  assert.equal(jobs["deploy-farewell"].if, "${{ !cancelled() && needs.live-smoke.result == 'success' }}", "SPEC-073: the old address gets the farewell only after the new site is live and smoked");
  // the block-list form of needs is read too
  assert.deepEqual(jobsOf("\njobs:\n  a:\n    needs:\n      - x\n      - y\n    runs-on: z\n").a.needs, ["x", "y"]);
});

test("release.yml: resolve may read the Actions API (job-level), says `tested`, and the test job is skipped on it (and on a farewell)", () => {
  const y = read("release.yml"), jobs = jobsOf(y);
  assert.match(jobs.resolve.text, /\n {4}permissions:\n {6}contents: read\n {6}actions: read\n/, "resolve: actions: read, on this job only");
  assert.equal((y.match(/^ +actions: read$/gm) || []).length, 1, "actions: read nowhere else");
  assert.match(y, /\npermissions:\n {2}contents: read\n/, "the workflow default stays contents: read");
  assert.match(jobs.resolve.text, /tested: \$\{\{ steps\.tested\.outputs\.tested \}\}/);
  assert.match(jobs.resolve.text, /- id: tested\n[\s\S]*?GH_TOKEN: \$\{\{ github\.token \}\}[\s\S]*?node scripts\/release-tested\.js --event "\$EVENT"/);
  assert.match(jobs.resolve.text, /\|\| echo "tested=false" >> "\$GITHUB_OUTPUT"/, "a ref from before this script (a rollback) has none: tested=false, the full suite");
  assert.equal(jobs.test.if, "${{ !inputs.farewell && needs.resolve.outputs.tested != 'true' }}");
  assert.ok(jobs.test.text.includes("uses: ./.github/workflows/tests.yml"));
  assert.equal(jobs.build.if, "${{ !inputs.farewell }}", "the build is never skipped by tested");
});

test("tests.yml: the plan job is first and decides; test and report wait for it and run only when it says full; the quick jobs do not wait", () => {
  const y = read("tests.yml"), jobs = jobsOf(y);
  assert.equal(Object.keys(jobs)[0], "plan", "plan is the first job");
  assert.deepEqual(Object.keys(jobs), ["plan", "lint", "quality", "typecheck", "core", "online", "stall", "security", "test", "report"]);
  assert.match(jobs.plan.text, /outputs:\n {6}full: \$\{\{ steps\.plan\.outputs\.full \}\}/);
  assert.match(jobs.plan.text, /node scripts\/ci-plan\.js --event "\$EVENT" --called "\$CALLED" --branch "\$BRANCH"/);
  assert.match(jobs.plan.text, /CALLED: \$\{\{ github\.workflow != 'Tests' \|\| inputs\.ref != '' \}\}/, "called from release.yml (the caller's workflow name, or its ref input) is full");
  assert.match(jobs.plan.text, /\|\| echo "full=true" >> "\$GITHUB_OUTPUT"/, "no script at the checked-out ref (a rollback) means full");
  assert.deepEqual(jobs.test.needs, ["plan"]);
  assert.equal(jobs.test.if, "${{ needs.plan.outputs.full != 'false' }}", "a missing output (plan failed to say) means full");
  assert.deepEqual(jobs.report.needs, ["plan", "test"]);
  assert.equal(jobs.report.if, "${{ !cancelled() && needs.plan.outputs.full != 'false' }}");
  for (const q of ["lint", "quality", "typecheck", "core", "online", "stall", "security"]) {
    assert.deepEqual(jobs[q].needs, [], `${q} always runs, as today`);
    // SPEC-053 / SPEC-065: the security and quality jobs are not run when tests.yml is called from release.yml (a new advisory or a metric must not block a rollback; the branch's close run is the gate); on its own pushes they always run
    assert.equal(jobs[q].if, q === "security" || q === "quality" ? "${{ github.workflow == 'Tests' }}" : "", `${q} has no condition beyond that`);
  }
});

test("tests.yml: the job names are the same as before (gh run watch, the report job the release train looks for)", () => {
  const jobs = jobsOf(read("tests.yml"));
  assert.deepEqual([jobs.lint.name, jobs.quality.name, jobs.typecheck.name, jobs.core.name, jobs.online.name, jobs.stall.name, jobs.security.name, jobs.test.name, jobs.report.name],
    ["lint", "quality (complexity, copies, dead code)", "typecheck", "core (Node)", "online (Node + wrangler)", "stall guard (Node)", "security (secrets + audit)", "shard ${{ matrix.shard }}/10", "merge reports"]);
});

// SPEC-062: wrangler (online/) is installed in every shard that runs a real-Worker test. The rule is not a list of file names: scripts/shards.js `needs-worker` expands the shard's entries (a whole file
// stands for all its tests) and looks for the marker describe "against the real Worker". The close run of SPEC-062 went red because the old grep saw only `online.spec.js` as a whole-file entry.
const require = createRequire(import.meta.url);
const shards = require("../../scripts/shards.js");

test("tests.yml: the wrangler install step asks `needs-worker`, and installs in doubt (an old rollback ref has no such command; a failing command prints nothing)", () => {
  const y = read("tests.yml"), step = y.slice(y.indexOf("Install wrangler (online/)"));
  assert.ok(step.includes(`if ! grep -q 'needs-worker' scripts/shards.js || [ "$(node scripts/shards.js needs-worker \${{ matrix.shard }})" != "false" ]; then npm ci --prefix online;`), "installs unless the command exists and says exactly false");
  assert.ok(!/grep -Eq '[^']*online\.spec\.js/.test(y), "a list of file names is what let online-feel.spec.js fall through");
});

test("shards.js needs-worker: a whole-file entry counts for every test of the file; a shard with no real-Worker test, or only the mock tests of a file that has some, does not", () => {
  const T = (file, ...titles) => ({ file, titles, key: [file, ...titles].join(shards.SEP) });
  const tests = [T("online-feel.spec.js", "SPEC-062 against the real Worker (wrangler dev --local)", "AC 1"), T("online-feel.spec.js", "SPEC-062 against the real Worker (wrangler dev --local)", "AC 3"),
    T("online.spec.js", "the menu", "a mock test"), T("online.spec.js", "against the real Worker (wrangler dev --local)", "play"), T("tower.spec.js", "a test")];
  const plan = { shards: 4, entries: [[["online-feel.spec.js"]], [["online.spec.js", "the menu", "a mock test"]], [["online.spec.js"]], [["tower.spec.js"]]] };
  assert.deepEqual([1, 2, 3, 4].map(n => shards.needsWorker(plan, tests, n)), [true, false, true, false],
    "online-feel.spec.js as a whole-file entry (the case the old grep missed) and online.spec.js as a whole file need wrangler; one mock test of online.spec.js and an unrelated file do not");
  const one = { shards: 1, entries: [[["online-feel.spec.js", "SPEC-062 against the real Worker (wrangler dev --local)", "AC 3"]]] };
  assert.equal(shards.needsWorker(one, tests, 1), true, "a single listed real-Worker test");
});

test("every spec file that uses the Worker harness (tests/online/harness.mjs) has the marker describe \"… against the real Worker …\" (a source check: no dependency); the shards of the real plan are checked in tests/tooling.spec.js", () => {
  const dir = new URL("../../tests/", import.meta.url), marker = /describe\("[^"]*against the real Worker/;
  const used = fs.readdirSync(dir).filter(f => f.endsWith(".spec.js") && /online\/harness\.mjs/.test(fs.readFileSync(new URL(f, dir), "utf8")));
  assert.ok(used.length >= 2, "online.spec.js and online-feel.spec.js use it");
  for (const f of used) assert.ok(marker.test(fs.readFileSync(new URL(f, dir), "utf8")), `${f} uses the real Worker harness: put its tests in a describe titled "… against the real Worker …" (CI installs wrangler by that marker)`);
});

test("scripts/shards.js: an unknown command exits non-zero with a message and never makes the plan (it would rewrite tests/shards/plan.json: an old ref's shards.js has no needs-worker)", () => {
  const planPath = new URL("../../tests/shards/plan.json", import.meta.url), before = fs.readFileSync(planPath, "utf8");
  const r = spawnSync(process.execPath, ["scripts/shards.js", "no-such-command", "3"], { cwd: new URL("../../", import.meta.url), encoding: "utf8" });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /unknown command "no-such-command"/);
  assert.equal(r.stdout, "", "nothing on stdout (the workflow reads it)");
  assert.equal(fs.readFileSync(planPath, "utf8"), before, "the plan is untouched");
});

// SPEC-054 AC 12 / 13: android.yml — debug (the APK checked by gradle), smoke (the emulator), release (the unsigned AAB), sign (the upload key, in a job of its own).
const android = () => { const y = read("android.yml"); return { y, jobs: jobsOf(y) }; };
// a step of a job by its name: the text from "      - name: <title>" to the next step
const stepOf = (job, title) => { const m = new RegExp(`^ {6}- name: ${title}\\n(?: {8}.*\\n)*`, "m").exec(job.text); return m ? m[0] : ""; };
const WRAPPER_VALIDATION = /uses: gradle\/actions\/wrapper-validation@[0-9a-f]{40} # v\d+\.\d+\.\d+\n/;
const pathsOf = (y, from, to) => [...y.slice(y.indexOf(from), y.indexOf(to)).matchAll(/- "(.+)"/g)].map(m => m[1]);

test("android.yml triggers: spec branches (the Android files and the game's files), version tags, a pull request that changes android/, a hand start (with the upload and track inputs, SPEC-056); read-only permissions; seven jobs", () => {
  const { y, jobs } = android();
  assert.match(y, /\non:\n {2}push:\n {4}branches: \["SPEC-\*"\]\n {4}tags: \["v\*"\][^\n]*\n {4}paths:\n(?: {6}- ".+"\n)+ {2}pull_request:\n {4}paths:\n {6}- "android\/\*\*"\n {2}workflow_dispatch:\n {4}inputs:\n(?: {6,8}.+\n)+\npermissions:/, "spec branches (never master), version tags, Dependabot's gradle pull requests, a hand start");
  assert.deepEqual(pathsOf(y, "paths:", "pull_request:"), ["android/**", "capacitor.config.json", "package.json", "package-lock.json", "scripts/app-*.js", "scripts/site.js", "src/**", "index.html", ".github/workflows/android.yml"], "AC 12: a debug APK when the game (src/, index.html, the site's file list) changes too");
  assert.deepEqual(pathsOf(y, "pull_request:", "workflow_dispatch:"), ["android/**"], "the gradle files are in android/");
  assert.match(y, /\npermissions:\n {2}contents: read\n/, "the workflow default is contents: read");
  assert.equal((y.match(/^ +[a-z-]+: write$/gm) || []).length, 0, "no write permission anywhere");
  assert.match(y, /concurrency:\n {2}group: android-\$\{\{ github\.ref \}\}\n {2}cancel-in-progress: \$\{\{ github\.event_name != 'workflow_dispatch' \}\}/);
  assert.deepEqual(Object.keys(jobs), ["debug", "smoke", "update-smoke", "tour", "release", "sign", "upload"]);
  assert.match(y, /inputs:\n {6}upload:\n {8}description: .+\n {8}type: boolean\n {8}default: false\n {6}track:\n {8}description: .+\n {8}type: choice\n {8}options: \[internal, closed\]\n {8}default: internal\n/, "SPEC-056 AC 10: a hand start makes the signed artifact only (upload: false), and uploads on request to internal (the default) or closed — production is not a choice");
  // a pull request builds the debug APK and nothing else: no secret, no release, no emulator
  for (const j of ["smoke", "update-smoke", "release", "sign"]) assert.ok(/github\.event_name != 'pull_request'|github\.ref_type == 'tag'/.test(jobs[j].if), `${j} does not run on a pull request`);
  assert.equal(jobs.debug.if, "", "debug runs on every trigger of the workflow");
});

test("android.yml debug: wrapper checked, builds the web folder, syncs, gradle assembleDebug + lint, the permission check of the merged manifest, the APK kept 14 days", () => {
  const { jobs } = android();
  const order = ["gradle/actions/wrapper-validation", "npm ci", "npm run app:web", "npx cap sync android", "./gradlew assembleDebug lint", "node scripts/app-permissions.js"];
  const at = order.map(c => jobs.debug.text.indexOf(c));
  assert.ok(at.every((p, i) => p >= 0 && (i === 0 || p > at[i - 1])), `the steps run in order: ${order.join(" → ")}`);
  assert.match(jobs.debug.text, WRAPPER_VALIDATION);
  assert.match(jobs.debug.text, /working-directory: android\n {8}run: \.\/gradlew assembleDebug lint/);
  assert.match(jobs.debug.text, /java-version: "21"/);
  assert.match(jobs.debug.text, /run: node scripts\/app-permissions\.js "\$\(find android\/app\/build\/intermediates\/merged_manifests\/debug -name AndroidManifest\.xml \| head -n 1\)"/, "the manifest path comes from find: the script has no default");
  assert.match(jobs.debug.text, /name: debug-apk\n {10}path: android\/app\/build\/outputs\/apk\/debug\/app-debug\.apk\n {10}if-no-files-found: error\n {10}retention-days: 14/);
});

test("android.yml scope (AC 13): the emulator runs on tags, by hand and when the Android files changed — a src/ change alone gets the debug APK only; a new branch or an unknown `before` counts as changed", () => {
  const { jobs } = android(), scope = stepOf(jobs.debug, "Did the Android files change\\?");
  assert.ok(scope, "the scope step exists");
  assert.match(jobs.debug.text, /uses: actions\/checkout@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}fetch-depth: 0 [^\n]*\n/, "the history, so the push's `before` commit is there");
  assert.match(jobs.debug.text, /outputs:\n {6}android: \$\{\{ steps\.scope\.outputs\.android \}\}/);
  assert.match(scope, /BEFORE: \$\{\{ github\.event\.before \}\}/);
  assert.match(scope, /android=true\n/, "the default is: changed");
  assert.match(scope, /\[ "\$EVENT" = push \] && \[ "\$REF_TYPE" = branch \] && git cat-file -e "\$BEFORE\^\{commit\}"/, "only a branch push with a known `before` is compared; all zeros (a new branch) has no such commit, so it runs");
  assert.match(scope, /git diff --name-only "\$BEFORE" "\$GITHUB_SHA" \| grep -Eq '[^']+' \|\| android=false/, "the changed files of the push are matched against one pattern");
  // the pattern is what the comment says: Android files match, the game's files do not
  const re = new RegExp(/git diff --name-only [^|]*\| grep -Eq '([^']+)'/.exec(scope)[1]);   // the pattern is the workflow's own, read back: what the comment says is what the step does
  for (const f of ["android/app/build.gradle", "capacitor.config.json", "package.json", "package-lock.json", "scripts/app-smoke.js", "scripts/app-update-smoke.js", "src/client/app-update.js", "src/client/app-manifest.js", ".github/workflows/android.yml"]) assert.ok(re.test(f), f);
  for (const f of ["src/client/main.js", "src/client/ui/online.js", "index.html", "scripts/site.js", "tests/native.spec.js"]) assert.ok(!re.test(f), f);
  assert.equal(jobs.smoke.if, "${{ github.event_name != 'pull_request' && needs.debug.outputs.android == 'true' }}");
  assert.equal(jobs["update-smoke"].if, jobs.smoke.if, "the update smoke has the emulator's scope");
});

test("android.yml update-smoke (SPEC-061 AC 12): its own test build with a throwaway key, the test-only settings, gradle, the emulator, scripts/app-update-smoke.js; no secret, nothing of it committed", () => {
  const { jobs } = android(), u = jobs["update-smoke"].text;
  assert.deepEqual(jobs["update-smoke"].needs, ["debug"]);
  const order = ["npm ci", "app-update-smoke.js prepare", "npx cap sync android", "app-update-smoke.js configure", "./gradlew assembleDebug", "Enable KVM", "android-emulator-runner", "app-update-smoke.js run"];
  const at = order.map(c => u.indexOf(c));
  assert.ok(at.every((p, i) => p >= 0 && (i === 0 || p > at[i - 1])), `the steps run in order: ${order.join(" → ")}`);
  assert.match(u, /prepare "\$RUNNER_TEMP\/update-smoke"/, "the test build and its key live outside the repository");
  assert.match(u, /script: node scripts\/app-update-smoke\.js run "\$\{\{ runner\.temp \}\}\/update-smoke"\n/);
  assert.match(u, /api-level: 34\n {10}target: default\n {10}arch: x86_64\n/);
  assert.match(u, /if: \$\{\{ failure\(\) \}\}\n {8}with:\n {10}name: update-smoke-out\n {10}path: smoke-out\n/);
  assert.ok(!/secrets\./.test(u), "the job holds no secret: its key is generated in it");
  assert.ok(!/upload-artifact[\s\S]*app-web|path: app-web|debug-apk/.test(u), "its APK (a test build with a test key) is never uploaded for anyone to install");
  assert.ok(jobs.sign.needs.includes("update-smoke"), "a release is signed only after the app's update path worked on an emulator (tags always run it)");
});

test("android.yml smoke (AC 13): the debug APK on an API 34 plain-Android (no Google services) x86_64 emulator with software GL and KVM, driven by scripts/app-smoke.js; a failure uploads smoke-out/", () => {
  const { jobs } = android(), s = jobs.smoke.text;
  assert.deepEqual(jobs.smoke.needs, ["debug"]);
  assert.match(s, /name: debug-apk\n {10}path: android\/app\/build\/outputs\/apk\/debug/, "the APK of the debug job");
  assert.ok(s.indexOf("Enable KVM") > 0 && s.indexOf("Enable KVM") < s.indexOf("android-emulator-runner"), "KVM before the emulator");
  assert.match(s, /api-level: 34\n {10}target: default\n {10}arch: x86_64\n/);
  assert.match(s, /emulator-options: [^\n]*-gpu swiftshader_indirect/);
  assert.match(s, /script: node scripts\/app-smoke\.js\n/);
  assert.match(s, /if: \$\{\{ failure\(\) \}\}\n {8}with:\n {10}name: smoke-out\n {10}path: smoke-out\n/, "the screenshot and logcat of a failed run");
});

test("android.yml tour (SPEC-054 step 7): by hand only, after the debug job, the smoke's emulator plus Chromium for the second player, scripts/app-tour.js; tour-out/ is kept 14 days whatever happened; no secret", () => {
  const { jobs } = android(), t = jobs.tour.text;
  assert.deepEqual(jobs.tour.needs, ["debug"]);
  assert.equal(jobs.tour.if, "${{ github.event_name == 'workflow_dispatch' }}", "never on a push, a tag or a pull request");
  assert.match(t, /name: debug-apk\n {10}path: android\/app\/build\/outputs\/apk\/debug/, "the APK of the debug job");
  assert.match(t, /run: npx playwright install --with-deps chromium/, "the guest's browser");
  assert.ok(t.indexOf("Enable KVM") > 0 && t.indexOf("Enable KVM") < t.indexOf("android-emulator-runner"), "KVM before the emulator");
  assert.match(t, /api-level: 34\n {10}target: google_apis\n {10}arch: x86_64\n/);
  assert.match(t, /emulator-options: [^\n]*-gpu swiftshader_indirect/);
  assert.ok(!/profile:/.test(t) && !/profile:/.test(jobs.smoke.text), "the default emulator profile in both jobs (a pixel_6 was too heavy for software GL); the tour sets its screen with wm size and density");
  assert.match(t, /script: node scripts\/app-tour\.js\n/);
  assert.match(t, /if: \$\{\{ always\(\) \}\}\n {8}with:\n {10}name: tour-out\n {10}path: tour-out\n {10}if-no-files-found: ignore\n {10}retention-days: 14/);
  assert.ok(!/secrets\./.test(t), "the tour needs no secret");
  assert.ok(!jobs.sign.needs.includes("tour") && !jobs.release.needs.includes("tour"), "a hand-only job never gates the release");
});

test("android.yml release (AC 12): UNSIGNED, no secret, no cache, no daemon; the wrapper is checked; a signable version is plain X.Y.Z; version code, permissions and debuggable are read from the merged manifest", () => {
  const { jobs } = android(), r = jobs.release;
  assert.equal(r.if, "${{ github.ref_type == 'tag' || github.event_name == 'workflow_dispatch' }}", "never on a plain branch push");
  assert.ok(!/secrets\./.test(r.text), "the job that runs npm, gradle and every build dependency has no secret in reach");
  assert.ok(!/signing|jarsigner|keystore|ANDROID_UPLOAD/i.test(r.text.replace(/^ *#.*$/gm, "")), "and signs nothing");
  assert.ok(!/\bcache:/.test(r.text), "no npm or gradle cache: nothing another run left behind goes into the bundle");
  assert.match(r.text, /working-directory: android\n {8}run: \.\/gradlew --no-daemon bundleRelease\n/, "no daemon survives the build");
  assert.match(r.text, WRAPPER_VALIDATION);
  assert.ok(r.text.indexOf("wrapper-validation") < r.text.indexOf("./gradlew"), "checked before gradle runs");
  const plain = stepOf(r, "The version is plain X\\.Y\\.Z \\(no pre-release suffix\\)");
  assert.match(plain, /if: \$\{\{ github\.ref_type == 'tag' \|\| github\.ref_name == 'master' \}\}\n/, "wherever `sign` runs; a branch may build its -dev version unsigned");
  assert.match(plain, /\^\\d\+\\\.\\d\+\\\.\\d\+\$/);
  assert.ok(r.text.indexOf(plain) < r.text.indexOf("npm ci"), "before the build");
  assert.match(stepOf(r, "A version tag names package.json's version"), /if: \$\{\{ github\.ref_type == 'tag' \}\}\n {8}run: test "\$GITHUB_REF_NAME" = "v\$\(node -p "require\('\.\/package\.json'\)\.version"\)"/);
  const check = stepOf(r, "The merged manifest has package.json's version code, asks for INTERNET only and is not debuggable");
  assert.match(check, /manifest=\$\(find android\/app\/build\/intermediates\/merged_manifests\/release -name AndroidManifest\.xml \| head -n 1\)/);
  assert.match(check, /node scripts\/app-version\.js "\$manifest"/);
  assert.match(check, /node scripts\/app-permissions\.js "\$manifest" --release/);
  assert.match(r.text, /name: unsigned-aab\n {10}path: android\/app\/build\/outputs\/bundle\/release\/app-release\.aab\n {10}if-no-files-found: error\n {10}retention-days: 7/);
});

test("android.yml sign (AC 12): the only job with the upload key — one step; no checkout, npm or gradle; passwords by variable name; the keystore in RUNNER_TEMP and removed; only master's commits; the AAB kept 90 days", () => {
  const { y, jobs } = android(), s = jobs.sign;
  assert.deepEqual(s.needs, ["release", "smoke", "update-smoke"], "the bundle is signed only after it was built, the app played on an emulator and its game updates worked there (SPEC-061)");
  assert.equal(s.if, "${{ github.ref_type == 'tag' || (github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/master') }}", "tags, and a hand start of master — never a branch");
  assert.match(s.text, /\n {4}environment: play-upload\n/, "Andrei's environment: its rule limits the key to the version tags");
  assert.deepEqual(Object.keys(jobs).filter(j => /secrets\./.test(jobs[j].text)), ["sign", "upload"], "no other job reads a secret: the key signs, the service account uploads");
  assert.deepEqual([...s.text.matchAll(/secrets\.([A-Z_]+)/g)].map(m => m[1]).sort(), ["ANDROID_UPLOAD_KEYSTORE", "ANDROID_UPLOAD_KEY_ALIAS", "ANDROID_UPLOAD_KEY_PASSWORD", "ANDROID_UPLOAD_STORE_PASSWORD"], "the signing job: the four upload-key secrets, each once");
  assert.deepEqual([...y.matchAll(/secrets\.([A-Z_]+)/g)].map(m => m[1]).sort(), ["ANDROID_UPLOAD_KEYSTORE", "ANDROID_UPLOAD_KEY_ALIAS", "ANDROID_UPLOAD_KEY_PASSWORD", "ANDROID_UPLOAD_STORE_PASSWORD", "GOOGLE_PLAY_SA"], "no other secret anywhere (SPEC-056: the service account's key, once)");
  const signing = stepOf(s, "Sign the bundle with the upload key");
  assert.ok(signing, "the signing step exists");
  assert.equal([...s.text.matchAll(/secrets\./g)].length, 4, "all four are in that one step");
  assert.match(signing, /\n {8}env:\n(?: {10}ANDROID_UPLOAD_\w+: \$\{\{ secrets\.ANDROID_UPLOAD_\w+ \}\}\n){4} {8}run: \|/, "step-level env, then the script");
  const code = s.text.replace(/^ *#.*$/gm, "");
  for (const bad of ["actions/checkout", "npm", "gradlew", "gradle", "npx", "setup-node"]) assert.ok(!code.includes(bad), `the signing job runs no ${bad}`);
  assert.ok(!/echo|set -x|--debug|--info/.test(signing), "nothing echoes or traces the secrets");
  assert.match(signing, /base64 -d > "\$RUNNER_TEMP\/upload\.jks"/, "the keystore goes to RUNNER_TEMP, never into the workspace");
  assert.match(signing, /jarsigner -keystore "\$RUNNER_TEMP\/upload\.jks" -storepass:env ANDROID_UPLOAD_STORE_PASSWORD -keypass:env ANDROID_UPLOAD_KEY_PASSWORD bundle\/app-release\.aab "\$ANDROID_UPLOAD_KEY_ALIAS"/, "the passwords are named, not written, on the command line");
  assert.ok(!/-storepass (?!:)|-keypass (?!:)|-storepass:\w+ (?!ANDROID)/.test(signing.replace(/-storepass:env/g, "").replace(/-keypass:env/g, "")), "no password value after -storepass / -keypass");
  assert.ok(!/GITHUB_WORKSPACE|github\.workspace/.test(y), "nothing is written by workspace path");
  const rm = stepOf(s, "The keystore is removed");
  assert.match(rm, /if: always\(\)\n {8}run: rm -f "\$RUNNER_TEMP\/upload\.jks"/);
  assert.ok(s.text.indexOf(rm) > s.text.indexOf(signing), "after the signing");
  assert.match(stepOf(s, "The bundle is signed"), /jarsigner -verify -verbose:summary bundle\/app-release\.aab[\s\S]*grep -q "jar verified"/, "jarsigner exits 0 for an unsigned bundle too: its text is what fails");
  const master = stepOf(s, "Only a commit that is on master is signed");
  assert.match(master, /GH_TOKEN: \$\{\{ github\.token \}\}/);
  assert.match(master, /gh api "repos\/\$REPO\/compare\/master\.\.\.\$GITHUB_SHA" --jq \.status/, "the API, since this job has no checkout");
  assert.match(master, /\[ "\$status" = behind \] \|\| \[ "\$status" = identical \]/);
  assert.ok(s.text.indexOf(master) < s.text.indexOf("download-artifact") && s.text.indexOf(master) < s.text.indexOf(signing), "checked before the bundle is touched");
  assert.match(s.text, /name: unsigned-aab\n {10}path: bundle\n/, "the bundle the release job built");
  assert.match(s.text, /name: release-aab\n {10}path: bundle\/app-release\.aab\n {10}if-no-files-found: error\n {10}retention-days: 90/);
  assert.ok(!/\bcache:/.test(s.text), "no cache");
});

test("android.yml upload (SPEC-056 AC 10): after sign, in the same environment; the service account's key in one step, by the environment only; a pushed tag goes to internal, a hand start uploads only on request and picks the track; no gradle, no npm, no third-party action", () => {
  const { y, jobs } = android(), u = jobs.upload;
  assert.deepEqual(u.needs, ["sign"], "it uploads only what sign signed (sign refused every commit that is not master's)");
  assert.equal(u.if, "${{ (github.event_name == 'push' && github.ref_type == 'tag') || (github.event_name == 'workflow_dispatch' && inputs.upload) }}", "a pushed tag always uploads; a hand start only when asked (and a skipped or failed sign skips it either way)");
  assert.match(u.text, /actions\/checkout@[0-9a-f]{40} # v[\d.]+\n {8}with:\n {10}persist-credentials: false\n/, "the checkout leaves no repository token in the workspace the secret's step runs in");
  assert.match(u.text, /\n {4}environment: play-upload\n/, "the environment whose rule limits secrets to master and the version tags");
  const step = stepOf(u, "Upload the bundle to Play");
  assert.ok(step, "the upload step exists");
  assert.equal([...u.text.matchAll(/secrets\./g)].length, 1, "the secret is read once");
  assert.match(step, /\n {8}env:\n {10}GOOGLE_PLAY_SA: \$\{\{ secrets\.GOOGLE_PLAY_SA \}\}\n {10}TRACK: \$\{\{ github\.event_name == 'workflow_dispatch' && inputs\.track \|\| 'internal' \}\}\n {8}run: node scripts\/play-upload\.js --aab bundle\/app-release\.aab --track "\$TRACK"\n/, "the secret and the track come in by environment variable; a tag is internal");
  assert.ok(!/echo|set -x|--debug|--info/.test(step), "nothing echoes or traces the secret");
  const code = u.text.replace(/^ *#.*$/gm, "");
  for (const bad of ["npm", "gradle", "npx", "cache:"]) assert.ok(!code.includes(bad), `the upload job runs no ${bad}`);
  assert.deepEqual([...code.matchAll(/uses: ([\w-]+\/[\w-]+)@[0-9a-f]{40} #/g)].map(m => m[1]), ["actions/checkout", "actions/setup-node", "actions/download-artifact"], "only first-party actions, pinned by commit: no third-party Action sees the secret");
  assert.match(u.text, /name: release-aab\n {10}path: bundle\n/, "the signed bundle");
  assert.ok(!/production/.test(step + y.slice(y.indexOf("  upload:"))), "the production track is never named by the job");
});

test("android: gradle is checked everywhere it runs — the wrapper's distribution has its sha256, and every job that runs gradle validates the wrapper first", () => {
  const props = read2("android/gradle/wrapper/gradle-wrapper.properties");
  assert.match(props, /^distributionSha256Sum=[0-9a-f]{64}$/m, "the zip gradle downloads is the one Gradle published (services.gradle.org/distributions/<zip>.sha256)");
  assert.match(props, /^distributionUrl=https\\:\/\/services\.gradle\.org\/distributions\/gradle-[\d.]+-all\.zip$/m, "the sum is of this URL's file");
  const { jobs } = android();
  for (const [id, j] of Object.entries(jobs)) if (/gradlew/.test(j.text)) assert.match(j.text, WRAPPER_VALIDATION, `${id} runs gradle, so it validates the wrapper (SHA-pinned)`);
});

test("android: no key file or password is in the repository", () => {
  const ignore = read2(".gitignore");
  for (const p of ["*.jks", "*.keystore"]) assert.ok(ignore.split("\n").includes(p), `${p} is gitignored`);
});

test("app-version.js: a plain X.Y.Z or a -dev suffix gives the code; minor or patch past 99 is refused", () => {
  const { versionCode } = require("../../scripts/app-version.js");
  assert.equal(versionCode("1.0.1"), 10001);
  assert.equal(versionCode("1.0.1-dev"), 10001, "the same code as 1.0.1: why a release refuses a suffix");
  assert.throws(() => versionCode("1.100.0"), /below 100/);
});

// SPEC-074 AC 11: shots.yml — the screenshot sheet by hand (npm run shots with CI's font), kept 14 days; no secret, read-only.
test("shots.yml (SPEC-074 AC 11): a hand start (and a push of its own file on a spec branch), read-only, Chromium installed, `npm run shots` with PW_FONT=ci, the sheet uploaded whatever happened and kept 14 days", () => {
  const y = read("shots.yml"), jobs = jobsOf(y);
  assert.match(y, /\non:\n {2}workflow_dispatch:\n {4}inputs:\n {6}ref:\n[\s\S]*?\n {2}push:\n {4}branches: \["SPEC-\*"\]\n {4}paths: \["\.github\/workflows\/shots\.yml"\]\n/, "by hand, and the spec branch that changes this file (like balance.yml); never master, never a pull request");
  assert.match(y, /\npermissions:\n {2}contents: read\n/);
  assert.equal((y.match(/^ +[a-z-]+: write$/gm) || []).length, 0, "no write permission");
  assert.deepEqual(Object.keys(jobs), ["shots"]);
  const t = jobs.shots.text;
  assert.match(t, /ref: \$\{\{ inputs\.ref \|\| github\.ref \}\}/, "the ref input (a branch push uses its own ref)");
  assert.match(t, /run: npx playwright install(-deps)? (--with-deps )?chromium/, "the browser");
  assert.match(t, /- name: Draw the screens\n {8}run: npm run shots -- --format jpg\n {8}env:\n {10}PW_FONT: ci\n/, "CI's font, JPEG so the artifact stays small");
  assert.match(t, /if: \$\{\{ always\(\) \}\}\n {8}with:\n {10}name: shots\n {10}path: reports\/shots\/\n {10}if-no-files-found: ignore\n {10}retention-days: 14/);
  assert.ok(!/secrets\./.test(t), "the sheet needs no secret");
});

// SPEC-087 AC 5: the clock guard's message says what can be done on master (the commit date cannot be fixed there)
test("release.yml: the commit-time guard says to start the run again later, not to fix the commit date", () => {
  const y = read("release.yml");
  assert.match(y, /Start the run again later: gh workflow run release\.yml --ref master/);
  assert.doesNotMatch(y, /Fix the commit date/);
});
