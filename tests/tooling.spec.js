// SPEC-025 phase 3: tooling and release — the checks of the repo itself (no game page).
// - AC 8: ESLint (recommended + the project's rules) over src/, scripts/, tests/; Prettier with today's style (.prettierrc.json)
//   over the files it owns; both in `npm run lint`.
// - AC 9: type checks — jsconfig.json (src/, basic) + jsconfig.core.json (the core, strict-ish), `npm run typecheck`, TypeScript a
//   dev dependency only; JSDoc types of the core's public API and the save schema.
// - AC 10: CI — lint and typecheck jobs beside the shards; the report job checks it got every blob report; Node pinned to a major;
//   actions pinned by commit SHA; tests.yml also on pull_request.
// - AC 11 / 11b: Dependabot (npm + actions, monthly, grouped, never three) and the master ruleset (no force-push, no deletion, no
//   required checks), both described in CLAUDE.md.
// - AC 12: package.json version = the game-version meta of index.html (SPEC-039: no module); SW_VERSION derived (version + build counter) by npm run precache.
// - AC 13: CHANGELOG.md, the release doc with the rollback runbook, release.yml (SPEC-014: was pages.yml)'s `ref` input, the changelog step in the run templates.
const { test, expect } = require("./pw");   // SPEC-023: @playwright/test + failure screenshots
const fs = require("fs");
const path = require("path");
const { ROOT } = require("./helpers");

const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const exists = f => fs.existsSync(path.join(ROOT, f));
const PKG = JSON.parse(read("package.json"));
const WORKFLOWS = fs.readdirSync(path.join(ROOT, ".github", "workflows")).filter(f => f.endsWith(".yml"));
const stripJsonc = t => t.replace(/^\s*\/\/.*$/gm, "");

test("AC 8: ESLint recommended + project rules over src, scripts and tests; Prettier with today's style", { tag: "@fast" }, () => {
  const config = require(path.join(ROOT, "eslint.config.js"));
  const recommended = Object.keys(require("@eslint/js").configs.recommended.rules);
  for (const file of ["src/core/**/*.js", "src/client/**/*.js", "scripts/**/*.js", "tests/**/*.js", "tests/**/*.mjs"]) {
    const block = config.find(c => (c.files || []).includes(file));
    expect(block, `${file} has a lint block`).toBeDefined();
    expect(recommended.filter(r => !(r in block.rules)), `${file}: every recommended rule`).toEqual([]);
    for (const r of ["no-var", "prefer-const", "no-unused-vars", "no-implicit-globals", "no-undef"]) expect(block.rules[r], `${file}: ${r}`).toBeDefined();
  }
  const { ESLINT_TARGETS, PRETTIER } = require(path.join(ROOT, "scripts", "lint.js"));
  expect(ESLINT_TARGETS).toEqual(expect.arrayContaining(["src", "scripts", "tests"]));
  expect(PRETTIER).toEqual(expect.arrayContaining([".github", "CHANGELOG.md", "docs/release.md"]));
  // today's style: double quotes, semicolons, 2 spaces, no trailing commas, long lines
  expect(JSON.parse(read(".prettierrc.json"))).toMatchObject({ singleQuote: false, semi: true, tabWidth: 2, trailingComma: "none", printWidth: 160 });
  expect(PKG.scripts.lint).toBe("node scripts/lint.js");
  expect(PKG.scripts.format).toBe("node scripts/lint.js --format");
  expect(PKG.devDependencies.prettier && PKG.devDependencies["@eslint/js"]).toBeTruthy();
});

test("AC 9: type checks over src (basic) and the core (strict-ish); JSDoc types of the core API and the save schema", { tag: "@fast" }, () => {
  const base = JSON.parse(stripJsonc(read("jsconfig.json"))), core = JSON.parse(stripJsonc(read("jsconfig.core.json")));
  expect(base.compilerOptions).toMatchObject({ checkJs: true, noEmit: true, allowJs: true });
  expect(base.include).toContain("src/**/*.js");
  expect(core.extends).toBe("./jsconfig.json");
  expect(core.compilerOptions.strict, "the core: strict-ish").toBe(true);
  expect(core.include).toContain("src/core/**/*.js");
  // the core is checked without the DOM: ES2022 and only the globals Node and browsers share (the core/browser boundary)
  expect(core.compilerOptions.lib).toEqual(["ES2022"]);
  expect(core.include.filter(f => f.startsWith("types/"))).toEqual(["types/core-globals.d.ts"]);
  expect(read("types/core-globals.d.ts").replace(/\/\/.*$/gm, ""), "no browser global").not.toMatch(/\b(document|window|localStorage|navigator|requestAnimationFrame)\b/);
  expect(PKG.scripts.typecheck).toBe("node scripts/typecheck.js");
  expect(read("scripts/typecheck.js")).toMatch(/--noEmit", "--checkJs"/);
  expect(PKG.devDependencies.typescript, "TypeScript: a dev dependency").toBeTruthy();
  expect(PKG.dependencies, "no runtime dependency").toBeUndefined();
  // the public API of the core and the save schema carry JSDoc types
  const game = read("src/core/game.js");
  for (const t of ["Input", "Stock", "Slot", "GameEvent", "Effect", "GameOptions", "Game"]) expect(game, `@typedef ${t}`).toMatch(new RegExp(`@typedef \\{[\\s\\S]*?\\} ${t}\\b`));
  expect(game).toMatch(/@param \{GameOptions\} \[opts\] @returns \{Game\} \*\/\nexport function createGame/);
  expect(read("src/core/progress-rules.js")).toMatch(/@typedef \{[\s\S]*?\} Progress\b/);
  expect(read("src/client/save.js")).toMatch(/@typedef \{[\s\S]*?\} Save\b/);
});

test("AC 10: lint, typecheck and core jobs beside the shards; every blob report checked; pinned Node and actions; pull_request", { tag: "@fast" }, () => {
  const tests = read(".github/workflows/tests.yml");
  expect(tests).toMatch(/\n {2}typecheck:\n[\s\S]*?run: npm run typecheck/);
  expect(tests).toMatch(/\n {2}lint:\n[\s\S]*?run: npm run lint/);
  // SPEC-037 AC 2: the Dad stall guard is its own job (a rollback ref without the script skips it: --if-present)
  expect(tests, "the stall guard job").toMatch(/\n {2}stall:\n[\s\S]*?run: npm run test:stall --if-present\n\n[\s\S]*?\n {2}test:/);
  expect(PKG.scripts["test:stall"], "the guard has its own script, not in test:core").toMatch(/tests\/stall\//);
  expect(PKG.scripts["test:core"]).not.toMatch(/stall/);
  expect(tests, "PRs (Dependabot) are tested").toMatch(/\non:\n(?: {2}.*\n|\s*#.*\n)*? {2}pull_request:/);
  // RR-83: the report job fails when a shard's blob report is missing
  const report = tests.slice(tests.indexOf("\n  report:"));
  expect(report).toMatch(/blob-report-\*/);
  const shards = JSON.parse(read("tests/shards/plan.json")).shards;
  expect(report, "the report job counts one blob report per shard").toContain(`-ne ${shards} ]`);
  expect(tests, "the matrix is the plan's shards").toContain(`shard: [${Array.from({ length: shards }, (_, i) => i + 1).join(", ")}]`);
  expect(tests, "the report job checks every test ran exactly once").toMatch(/node scripts\/shards\.js --ran merged\.json/);
  expect(tests, "retries stay 0 (D-15)").not.toMatch(/--retries/);
  for (const f of WORKFLOWS) {
    const y = read(".github/workflows/" + f);
    const uses = [...y.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map(m => m[1]).filter(u => !u.startsWith("./"));
    expect(uses.filter(u => !/@[0-9a-f]{40}$/.test(u)), `${f}: actions pinned by commit SHA`).toEqual([]);
    const nodes = [...y.matchAll(/node-version:\s*(\S+)/g)].map(m => m[1]);
    expect(nodes.filter(n => !/^"?\d+"?$/.test(n)), `${f}: node-version is a pinned major`).toEqual([]);
  }
  const majors = new Set(WORKFLOWS.flatMap(f => [...read(".github/workflows/" + f).matchAll(/node-version:\s*"?(\d+)"?/g)].map(m => m[1])));
  expect([...majors].length, "one Node major in every workflow").toBe(1);
});

test("AC 11 / 11b: Dependabot (npm + actions, monthly, grouped, never three) and the master ruleset; both in CLAUDE.md", { tag: "@fast" }, () => {
  const dep = read(".github/dependabot.yml");
  for (const eco of ["npm", "github-actions"]) expect(dep).toMatch(new RegExp(`package-ecosystem: "?${eco}"?[\\s\\S]*?interval: "?monthly"?[\\s\\S]*?groups:`));
  expect(dep, "three is bumped only by a spec").toMatch(/ignore:\n\s+- dependency-name: "?three"?/);
  expect(dep, "SPEC-013: the online Worker's own npm dependency (wrangler) too").toMatch(/package-ecosystem: "?npm"?\s+directory: "?\/online"?[\s\S]*?interval: "?monthly"?/);
  // SPEC-013 review fix M9: wrangler is installed only in the shards that list a real-Worker test, and the lock file of online/ is cached
  const wf = read(".github/workflows/tests.yml");
  expect(wf, "SPEC-062: the install asks shards.js needs-worker and installs in doubt (no list of file names)").toContain(`if ! grep -q 'needs-worker' scripts/shards.js || [ "$(node scripts/shards.js needs-worker \${{ matrix.shard }})" != "false" ]; then npm ci --prefix online;`);
  expect(wf, "online/package-lock.json is cached").toMatch(/cache-dependency-path: \|\n\s+online\/package-lock\.json\n\s+package-lock\.json/);
  expect(wf).toMatch(/cache-dependency-path: \|\n\s+package-lock\.json\n\s+online\/package-lock\.json/);
  expect(read("tests/online.spec.js"), "the describe the workflow greps for").toMatch(/test\.describe\("against the real Worker \(wrangler dev --local\)"/);
  expect(read("package.json"), "npm run setup installs wrangler too").toMatch(/"setup": "[^"]*npm ci --prefix online/);
  const rs = JSON.parse(read(".github/rulesets/master.json"));
  expect(rs.target).toBe("branch");
  expect(rs.enforcement).toBe("active");
  expect(rs.conditions.ref_name.include).toEqual(["refs/heads/master"]);
  expect(rs.rules.map(r => r.type).sort(), "no force-push, no deletion — and no required checks (the direct merge flow works)").toEqual(["deletion", "non_fast_forward"]);
  expect((dep.match(/update-types: \["minor", "patch"\]/g) || []).length, "groups take minor + patch; a major comes alone").toBe(5);   // the root npm (the quality tools and the rest), /online npm, the actions and (SPEC-054) the Android gradle project
  // SPEC-054 AC 14: the Android project's gradle dependencies weekly, minors and patches grouped; Capacitor's majors only by a spec (the npm ignore), like three.js
  expect(dep).toMatch(/package-ecosystem: "gradle"\n\s+directory: "\/android"\n\s+schedule:\n\s+interval: "weekly"[\s\S]*?groups:\n\s+android-dependencies:\n\s+patterns: \["\*"\]\n\s+update-types: \["minor", "patch"\]/);
  expect(dep, "Capacitor's majors come with a migration spec").toMatch(/dependency-name: "@capacitor\/\*"\n\s+update-types: \["version-update:semver-major"\]/);
  const tags = JSON.parse(read(".github/rulesets/tags.json"));
  expect([tags.target, tags.enforcement, tags.conditions.ref_name.include]).toEqual(["tag", "active", ["refs/tags/v*"]]);
  expect(tags.rules.map(r => r.type).sort(), "release tags: no deletion, no move").toEqual(["deletion", "non_fast_forward", "update"]);
  expect(read("docs/release.md")).toMatch(/\.github\/rulesets\/tags\.json/);
  const claude = read("CLAUDE.md");
  expect(claude).toMatch(/\.github\/rulesets\/tags\.json/);
  expect(claude).toMatch(/Dependabot/);
  expect(claude).toMatch(/deps:/);
  expect(claude).toMatch(/\.github\/rulesets\/master\.json/);
});

// SPEC-062: wrangler is installed in every shard of the real plan that runs a real-Worker test. Here, not in the core job (that one runs without node_modules and `playwright test --list` needs
// them): the answer of `shards.js needs-worker` for each shard against the spec sources — a whole-file entry of a file with the marker describe, or a listed test under the marker
test("SPEC-062: needs-worker is true for exactly the shards of the real plan that run a real-Worker test", { tag: "@fast" }, () => {
  const shards = require("../scripts/shards.js"), plan = JSON.parse(read("tests/shards/plan.json")), tests = shards.listTests();
  const marked = new Set(fs.readdirSync(path.join(ROOT, "tests")).filter(f => f.endsWith(".spec.js") && /describe\("[^"]*against the real Worker/.test(read("tests/" + f))));
  expect(marked.size, "online.spec.js and online-feel.spec.js carry the marker").toBeGreaterThanOrEqual(2);
  for (let n = 1; n <= plan.shards; n++) {
    const want = plan.entries[n - 1].some(e => (e.length === 1 && marked.has(e[0])) || e.slice(1).some(x => shards.REAL_WORKER.test(x)));
    expect(shards.needsWorker(plan, tests, n), `shard ${n}`).toBe(want);
  }
  expect(plan.entries.some((_, i) => shards.needsWorker(plan, tests, i + 1)), "at least one shard runs the real Worker").toBe(true);
});

test("AC 12: package.json version = the game-version meta of index.html; SW_VERSION = version + build counter, written by npm run precache", { tag: "@fast" }, () => {
  expect(PKG.version).toMatch(/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/);
  const html = read("index.html").split("\r\n").join("\n");
  expect((html.match(/<meta name="game-version" content="([^"]+)">/) || [])[1], "index.html game-version = package.json version").toBe(PKG.version);
  expect(fs.existsSync(path.join(ROOT, "src", "version.js")), "the version is no module (SPEC-039 AC 3: a release changes no module)").toBe(false);
  const precache = require(path.join(ROOT, "scripts", "precache.js"));
  const sw = read("sw.js").split("\r\n").join("\n");
  const swVersion = (sw.match(/const SW_VERSION = "([^"]+)";/) || [])[1], build = Number((sw.match(/const SW_BUILD = (\d+);/) || [])[1]);
  expect(swVersion, "SW_VERSION = bebebe-<version>-b<build>").toBe(`bebebe-${PKG.version}-b${build}`);
  // the SW_VERSION line sits inside the block npm run precache writes (no hand bump)
  const block = sw.slice(sw.indexOf(precache.MARK[0]), sw.indexOf(precache.MARK[1]));
  expect(block).toContain("const SW_VERSION = ");
  // a forgotten bump can't happen: a strategy change (sw.js outside its generated blocks) or a changed shell file (an icon)
  // gives the next build; a module-only change or a rerun gives the same
  const L = precache.lists(), same = precache.writeSw(sw, L);
  expect(same, "the committed sw.js is what npm run precache writes").toBe(sw);
  const strategy = precache.writeSw(sw.replace("const KEEP = 2;", "const KEEP = 3;"), L);
  expect((strategy.match(/const SW_BUILD = (\d+);/) || [])[1], "a strategy change → next build").toBe(String(build + 1));
  expect(strategy).toContain(`const SW_VERSION = "bebebe-${PKG.version}-b${build + 1}";`);
  const icon = precache.writeSw(sw, { ...L, shellHash: "changed-icon" });
  expect((icon.match(/const SW_BUILD = (\d+);/) || [])[1], "a changed icon → next build").toBe(String(build + 1));
  const mod = precache.writeSw(sw, { ...L, srcHash: "0123456789" });
  expect((mod.match(/const SW_VERSION = "([^"]+)";/) || [])[1], "a module change: same SW_VERSION").toBe(swVersion);
  const next = precache.writeSw(sw, { ...L, version: "9.9.9" });
  expect((next.match(/const SW_VERSION = "([^"]+)";/) || [])[1], "a new version → new SW_VERSION").toBe(`bebebe-9.9.9-b${build}`);
  // SPEC-039 AC 3: and nothing else changes for the installed app — the module set (SRC_HASH) is the same, only the shell's meta and SW_VERSION move
  expect(next.replace(/const SW_VERSION = "[^"]+";/, ""), "only SW_VERSION differs in sw.js").toBe(sw.replace(/const SW_VERSION = "[^"]+";/, ""));
  const idxNext = precache.writeIndex(html, { ...L, version: "9.9.9" });
  expect(idxNext.replace(/<meta name="game-version" content="[^"]+">/, ""), "only the version meta differs in index.html").toBe(html.replace(/<meta name="game-version" content="[^"]+">/, ""));
  // hard rule 8 says so
  expect(read("CLAUDE.md")).toMatch(/SW_VERSION[^\n]*derived/);
});

test("AC 13: CHANGELOG, the release doc with the rollback runbook, release.yml ref input, the changelog step of every run template", { tag: "@fast" }, () => {
  const log = read("CHANGELOG.md");
  expect(log).toMatch(/Keep a Changelog/);
  expect(log).toMatch(/^## \[Unreleased\]/m);
  expect(log.length, "what is in the game today, in plain words").toBeGreaterThan(1500);
  const rel = read("docs/release.md");
  for (const s of [/npm run release/, /git tag -a v/, /## Rollback/, /version\.txt/, /workflow_dispatch|gh workflow run release.yml/, /-f ref=v/, /git revert/, /D-7/, /before Phase 2|before phase 2/i, /coins/, /only one pending run/, /push nothing to\s+`master`/, /no longer names the caches/]) expect(rel).toMatch(s);
  const pages = read(".github/workflows/release.yml");
  expect(pages).toMatch(/workflow_dispatch:\n\s+inputs:\n\s+ref:/);
  // the ref is resolved to one sha once (a job of its own); tests, build and the live check use that sha only
  expect(pages).toMatch(/\n {2}resolve:\n[\s\S]*?ref: \$\{\{ inputs\.ref \|\| github\.sha \}\}[\s\S]*?git rev-parse HEAD/);
  expect(pages.split("${{ needs.resolve.outputs.sha }}").length - 1, "test, build checkout, stamp, outputs, live check").toBeGreaterThanOrEqual(5);
  expect(pages.match(/\$\{\{ inputs\.ref/g) || [], "inputs.ref is read only by the resolve job").toHaveLength(1);
  expect(pages).toMatch(/\n {2}test:\n {4}needs: resolve\n(?: {4}if: .*\n)?[\s\S]*?ref: \$\{\{ needs\.resolve\.outputs\.sha \}\}/);
  expect(read(".github/workflows/tests.yml"), "a rollback ref from before phase 3 still runs").toMatch(/run: npm run typecheck --if-present/);
  expect(read(".github/workflows/tests.yml"), "tests.yml takes the ref from release.yml").toMatch(/workflow_call:\n\s+inputs:\n\s+ref:/);
  expect(PKG.scripts.release).toBe("node scripts/release.js");
  for (const t of ["RUN_S.md", "RUN_M.md", "RUN_L.md"]) expect(read("docs/process/run-templates/" + t), `${t}: the changelog line at the close`).toMatch(/CHANGELOG\.md/);
  expect(exists("THIRD_PARTY_LICENSES.md")).toBe(true);
});

// ---------- SPEC-014 AC 2 / 14: the release train (release.yml) ----------
// the jobs of a workflow: { name: { needs: [...], if: "...", text } } (no YAML parser in the repo: a job starts at "  name:" under "jobs:")
function jobsOf(yml) {
  const body = yml.slice(yml.indexOf("\njobs:\n") + 6), jobs = {};
  const starts = [...body.matchAll(/^ {2}([a-z][a-z0-9-]*):\s*$/gm)];
  starts.forEach((m, i) => {
    const text = body.slice(m.index, i + 1 < starts.length ? starts[i + 1].index : undefined);
    const needs = (text.match(/^ {4}needs:\s*(.+)$/m) || [])[1] || "";
    jobs[m[1]] = { text, needs: needs.replace(/[[\]]/g, "").split(",").map(x => x.trim()).filter(Boolean), if: ((text.match(/^ {4}if:\s*(.+)$/m) || [])[1] || "").trim() };
  });
  return jobs;
}

test("SPEC-014 AC 2: release.yml replaces pages.yml — one train: resolve → tests → build → server (staging → production) → site → live check → smoke; a tag alone deploys nothing", { tag: "@fast" }, () => {
  expect(exists(".github/workflows/pages.yml"), "pages.yml is gone (git mv to release.yml)").toBe(false);
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y);
  expect(y).toMatch(/^name: Release$/m);
  expect(y, "pushes to master only: no tag trigger, so a tag alone deploys nothing").toMatch(/\non:\n {2}push:\n {4}branches: \[master\]\n {2}workflow_dispatch:\n/);
  expect(y).not.toMatch(/^\s+tags:/m);
  expect(y, "the dispatch has the ref input (rollback by tag), the server input (auto / skip / force) and the boolean farewell input, off by default").toMatch(/workflow_dispatch:\n {4}inputs:\n {6}ref:[\s\S]*?default: "master"\n {6}server:[\s\S]*?type: choice\n {8}options: \[auto, skip, force\]\n {8}required: false\n {8}default: auto\n {6}farewell:\n[\s\S]*?type: boolean\n {8}required: false\n {8}default: false\n/);
  expect(Object.keys(jobs)).toEqual(["resolve", "test", "build", "sign-bundle", "staging", "production", "deploy-site", "live-smoke", "deploy-farewell", "farewell"]);
  expect(jobs.test.needs, "the tests run on the resolved commit via tests.yml").toEqual(["resolve"]);
  expect(jobs.test.text).toMatch(/uses: \.\/\.github\/workflows\/tests\.yml\n {4}with:\n {6}ref: \$\{\{ needs\.resolve\.outputs\.sha \}\}/);
  expect(jobs.build.needs).toEqual(["resolve"]);
  expect(jobs.build.text, "the site is built once, stamped with the sha, and handed to deploy-site as an artifact").toMatch(/run: npm run site -- --stamp "\$\{\{ needs\.resolve\.outputs\.sha \}\}"[\s\S]*?name: site\n\s+path: _site/);
  // the server: staging after the tests, production after staging; each deploys its environment and then smokes it
  expect(jobs.staging.needs, "a red build or a failed signature never pushes the server").toEqual(["resolve", "test", "build", "sign-bundle"]);
  expect(jobs.production.needs).toEqual(["resolve", "test", "build", "sign-bundle", "staging"]);
  for (const [job, env, smoke] of [["staging", "staging", "staging"], ["production", "production", "prod"]]) {
    const t = jobs[job].text;
    expect(t, `${job}: wrangler deploy --env ${env} from online/, stamped with the commit (GET /health says it)`).toMatch(new RegExp(`working-directory: online\\n[\\s\\S]*?run: npx wrangler deploy --env ${env} --var SERVER_SHA:\\$\\{\\{ needs\\.resolve\\.outputs\\.sha \\}\\}\\n`));
    expect(t, `${job}: then the smoke of its own server, which must say this commit`).toMatch(new RegExp(`run: node scripts/online-smoke\\.js --env ${smoke} --sha "\\$\\{\\{ needs\\.resolve\\.outputs\\.sha \\}\\}"\\n`));
    expect(t.indexOf("wrangler deploy"), `${job}: deploy before smoke`).toBeLessThan(t.indexOf("online-smoke.js"));
    expect(t).toMatch(/CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_API_TOKEN \}\}\n\s+CLOUDFLARE_ACCOUNT_ID: \$\{\{ secrets\.CLOUDFLARE_ACCOUNT_ID \}\}/);
    expect(jobs[job].if, `${job}: only when the online code changed (SPEC-058: and the tests passed or were skipped because tested; tests/core/workflows.test.mjs checks the guard)`).toContain("needs.resolve.outputs.online == 'true'");
  }
  // the server decision: from what production RUNS (its /health: core, protocol, the commit it was deployed from), never from the diff of the last push (scripts/release-scope.js, tests/online/scope.test.mjs)
  const scope = jobs.resolve.text;
  expect(scope).toMatch(/run: node scripts\/release-scope\.js --event "\$EVENT" --server "\$SERVER" --env prod >> "\$GITHUB_OUTPUT"/);
  expect(scope).toMatch(/SERVER: \$\{\{ inputs\.server \|\| 'auto' \}\}/);
  expect(scope, "the whole history, to find the commit production runs").toMatch(/fetch-depth: 0/);
  expect(scope, "no diff of the last push any more").not.toMatch(/HEAD\^1|changed\.txt|git diff/);
  expect(scope).toMatch(/online: \$\{\{ steps\.scope\.outputs\.online \}\}/);
  expect(scope, "a ref from before SPEC-014 fails at once, with a message, before anything else").toMatch(/The ref can be deployed by this workflow[\s\S]*?wrangler\.site\.toml[\s\S]*?oldest ref this workflow can deploy is the tag v1.0.0[\s\S]*?\^\\\[env\\\.production\\\][\s\S]*?id: scope/);
  expect(scope.indexOf("The ref can be deployed"), "first the ref check, then the scope").toBeLessThan(scope.indexOf("id: scope"));
  // the site: after the tests and the build, and never when a server job failed or was cancelled (skipped = not changed is fine)
  expect(jobs["deploy-site"].needs).toEqual(["resolve", "test", "build", "sign-bundle", "staging", "production"]);
  const cond = jobs["deploy-site"].if;
  for (const part of ["!cancelled()", "needs.test.result == 'success'", "needs.build.result == 'success'", `contains(fromJSON('["success","skipped"]'), needs.staging.result)`, `contains(fromJSON('["success","skipped"]'), needs.production.result)`]) expect(cond, part).toContain(part);
  const site = jobs["deploy-site"].text;
  expect((site.match(/run: online\/node_modules\/\.bin\/wrangler deploy -c wrangler\.site\.toml/g) || []).length, "two deploy attempts, neither fails the job by itself").toBe(2);
  expect(site).toMatch(/name: site\n\s+path: _site/);
  expect(site, "the guard: the site never goes live before the server it needs (production's /health.core is this commit's)").toMatch(/name: Production runs this commit's core and server code\n\s+run: node scripts\/release-scope\.js --guard --env prod\n/);
  expect(site.indexOf("release-scope.js --guard"), "before the deploy").toBeLessThan(site.indexOf("wrangler deploy"));
  expect(site, "the live check: version.txt of the site address (scripts/site-url.js) equals the sha").toMatch(/SITE_URL=\$\(node scripts\/site-url\.js\)[\s\S]*?version\.txt\?v=\$\{SHA\}-\$i[\s\S]*?\[ "\$live" = "\$SHA" \]/);
  expect(jobs["live-smoke"].needs).toEqual(["resolve", "deploy-site"]);
  expect(jobs["live-smoke"].text, "the smoke expects this commit").toMatch(/run: node scripts\/live-smoke\.js --expect "\$SHA"/);
  // the token and the account id come from the secrets, as the environment of wrangler steps only; no literal anywhere
  expect((y.match(/secrets\.CLOUDFLARE_API_TOKEN/g) || []).length, "staging, production, and the fallback of the four site wrangler steps (SPEC-073)").toBe(6);
  expect(y).not.toMatch(/CLOUDFLARE_API_TOKEN: [^$\s]/);
  for (const f of ["online/wrangler.toml", "wrangler.site.toml", "wrangler.farewell.toml", ".github/workflows/release.yml", ".github/workflows/tests.yml"]) expect(read(f), `${f}: no token or account id written in`).not.toMatch(/\b[0-9a-f]{32}\b|cfut_|cfat_|api[_-]?token\s*=/i);
});

// SPEC-073 AC 4: the game is on its own domain (Worker `atrapar`, deploy-site); the old Worker `play` gets the farewell build, and only after the new site is live and smoked
test("SPEC-073 AC 4: build also makes the farewell site; deploy-farewell runs only after live-smoke, deploys wrangler.farewell.toml (two attempts) and checks the old address from deploy.js", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y), f = jobs["deploy-farewell"];
  expect(jobs.build.text, "the farewell site is built once, stamped with the sha, uploaded as the artifact `farewell`").toMatch(/run: npm run site -- --farewell --out _farewell --stamp "\$\{\{ needs\.resolve\.outputs\.sha \}\}"[\s\S]*?name: farewell\n\s+path: _farewell/);
  expect(f.needs, "after the live smoke (its condition: tests/core/workflows.test.mjs)").toEqual(["resolve", "live-smoke"]);
  expect(f.text).toMatch(/name: farewell\n\s+path: _farewell/);
  expect((f.text.match(/run: online\/node_modules\/\.bin\/wrangler deploy -c wrangler\.farewell\.toml/g) || []).length, "two deploy attempts, neither fails the job by itself").toBe(2);
  expect(f.text, "the live check reads both addresses from deploy.js (site-url.js), never a literal, and they differ").toMatch(/OLD_URL=\$\(node scripts\/site-url\.js --old\)\n\s+NEW_URL=\$\(node scripts\/site-url\.js\)\n[\s\S]*?test "\$OLD_URL" != "\$NEW_URL"/);
  expect(f.text, "version.txt is the sha, and the old address serves the farewell page (its marker), not the game").toMatch(/version\.txt\?v=\$\{SHA\}-\$i[\s\S]*?\[ "\$live" = "\$SHA" \][\s\S]*?page=\$\(curl -fsSL "\$OLD_URL" \|\| true\)\n\s+case "\$page" in \*__farewell\*\)/);
  expect(f.text, "no old host written in the job").not.toMatch(/workers\.dev/);
  expect(jobs["deploy-site"].text, "the site Worker deploy is untouched: wrangler.site.toml only").not.toMatch(/farewell/);
});

// SPEC-073 review: the marker the old address's check greps for is on the farewell page and not in the game's shell
test("SPEC-073: the farewell page carries the marker deploy-farewell checks (__farewell); the game's index.html does not", { tag: "@fast" }, () => {
  expect(read("scripts/farewell/page.html")).toContain("window.__farewell");
  expect(read("index.html")).not.toContain("__farewell");
});

// SPEC-073 review: a separate Cloudflare token for the two site jobs (DNS Edit of the family's domain must not be shared with the server jobs); the old one is the fallback until the new secret exists
test("SPEC-073: deploy-site and deploy-farewell use CLOUDFLARE_SITE_API_TOKEN (fallback CLOUDFLARE_API_TOKEN); the server jobs keep CLOUDFLARE_API_TOKEN only", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y);
  const site = /CLOUDFLARE_API_TOKEN: \$\{\{ secrets\.CLOUDFLARE_SITE_API_TOKEN \|\| secrets\.CLOUDFLARE_API_TOKEN \}\}\n\s+CLOUDFLARE_ACCOUNT_ID: \$\{\{ secrets\.CLOUDFLARE_ACCOUNT_ID \}\}/g;
  for (const j of ["deploy-site", "deploy-farewell"]) expect((jobs[j].text.match(site) || []).length, `${j}: both wrangler attempts`).toBe(2);
  for (const j of ["staging", "production"]) expect(jobs[j].text, j).not.toMatch(/CLOUDFLARE_SITE_API_TOKEN/);
  expect((y.match(/secrets\.CLOUDFLARE_SITE_API_TOKEN/g) || []).length, "only the four site wrangler steps").toBe(4);
});

// SPEC-073 review: a rollback to a ref from before SPEC-073 would put the old game on `play` and leave `atrapar` as it is: refused at once, like a ref from before SPEC-014
test("SPEC-073: the resolve job refuses a ref from before SPEC-073 (no wrangler.farewell.toml) with its own message, before the commit is used", { tag: "@fast" }, () => {
  const t = jobsOf(read(".github/workflows/release.yml")).resolve.text;
  expect(t).toMatch(/test -f wrangler\.farewell\.toml \|\| \{ echo "::error::this ref is from before SPEC-073 \(the game on atrapar\.bebebegames\.com\): deploying it would put the old game on the old address and leave the new domain as it is\. The oldest ref this workflow can deploy is the SPEC-073 merge or a later tag; SPEC-073 itself is fixed forward, never reverted\."; exit 1; \}/);
  expect(t.indexOf("wrangler.farewell.toml"), "before the sha is resolved and the scope decided").toBeLessThan(t.indexOf("id: sha"));
});

test("SPEC-014 AC 2 / 14: the per-push GitHub Pages deploy is gone; the farewell job runs only on a manual run with farewell=true and builds the farewell site", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y);
  expect(jobs.farewell.if).toBe("${{ github.event_name == 'workflow_dispatch' && inputs.farewell }}");
  expect(jobs.farewell.needs).toEqual(["resolve"]);
  const train = y.slice(0, y.indexOf("\n  farewell:"));
  expect(train, "the train deploys nothing to Pages").not.toMatch(/deploy-pages|upload-pages-artifact|configure-pages|github-pages|pages: write/);
  expect(jobs.farewell.text).toMatch(/run: npm run site -- --farewell --stamp[\s\S]*?configure-pages[\s\S]*?upload-pages-artifact[\s\S]*?path: _site[\s\S]*?deploy-pages/);
  expect(jobs.farewell.text).toMatch(/permissions:\n {6}contents: read\n {6}pages: write\n {6}id-token: write/);
  // a farewell run skips the train (the tests and the build), so nothing else follows from it
  expect(jobs.test.if).toBe("${{ !inputs.farewell && needs.resolve.outputs.tested != 'true' }}");   // SPEC-058: also skipped when the merged tree was tested on the branch
  expect(jobs.build.if).toBe("${{ !inputs.farewell }}");
  for (const j of ["resolve", "staging", "production", "deploy-site", "live-smoke", "deploy-farewell"]) expect(jobs[j].text, `${j} does not read the farewell input itself`).not.toMatch(/inputs\.farewell/);
  // no workflow still names pages.yml (the tests-only comments say release.yml)
  for (const f of WORKFLOWS) expect(read(".github/workflows/" + f), f).not.toMatch(/pages\.yml/);
  for (const f of ["scripts/site.js", "docs/release.md"]) expect(read(f), `${f} names release.yml`).not.toMatch(/pages\.yml/);
  expect(read("docs/release.md")).toMatch(/release\.yml/);
});

test("SPEC-014 AC 9: the repository is \"All rights reserved\": package.json says UNLICENSED (npm's word for not open source) and LICENSE says all rights reserved", { tag: "@fast" }, () => {
  expect(PKG.license).toBe("UNLICENSED");
  expect(read("LICENSE")).toMatch(/All rights reserved/i);
});

test("AC 13: npm run release — moveUnreleased, and nothing written for a bad version or a dirty tree", { tag: "@fast" }, () => {
  const { moveUnreleased, release } = require(path.join(ROOT, "scripts", "release.js"));
  const log = "# Changelog\n\nintro\n\n## [Unreleased]\n\n### Added\n\n- a thing\n\n## [1.0.0] - 2026-01-01\n\n- old\n";
  expect(moveUnreleased(log, "1.1.0", "2026-12-01")).toBe("# Changelog\n\nintro\n\n## [Unreleased]\n\n## [1.1.0] - 2026-12-01\n\n### Added\n\n- a thing\n\n## [1.0.0] - 2026-01-01\n\n- old\n");
  expect(moveUnreleased("## [Unreleased]\n\n- only\n", "2.0.0", "2026-12-01"), "the last section").toBe("## [Unreleased]\n\n## [2.0.0] - 2026-12-01\n\n- only\n");
  expect(() => moveUnreleased("## [Unreleased]\n\n## [1.0.0] - x\n", "1.1.0", "d"), "nothing to release").toThrow(/nothing under Unreleased/);
  expect(() => moveUnreleased("# no heading\n", "1.1.0", "d")).toThrow(/no "## \[Unreleased\]"/);
  const before = [read("package.json"), read("CHANGELOG.md")];
  for (const bad of ["1.0", "v1.0.0", "1.0.0.0", "", undefined]) expect(() => release(bad, { dry: true }), `"${bad}"`).toThrow(/not a semver version/);
  expect(() => release("9.9.9", { status: () => " M src/client/main.js\n", notes: () => {} }), "a dirty tree").toThrow(/not clean/);
  // the real CHANGELOG.md: right after a release its Unreleased section is empty, and a release refuses that (the pure cases above cover both)
  let unreleased = true; try { moveUnreleased(read("CHANGELOG.md").split("\r\n").join("\n"), "9.9.9", "d"); } catch (e) { unreleased = false; }
  if (unreleased) expect(release("9.9.9", { dry: true, notes: () => {} })).toMatchObject({ to: "9.9.9", changelog: true });
  else expect(() => release("9.9.9", { dry: true, notes: () => {} }), "an empty Unreleased right after a release").toThrow(/nothing under Unreleased/);
  expect(release("9.9.9-dev", { dry: true }), "a pre-release leaves the changelog alone").toMatchObject({ changelog: false });
  expect([read("package.json"), read("CHANGELOG.md")], "nothing written").toEqual(before);
});

// SPEC-039 AC 1: the Tests workflow packs the tests into shards by their measured time (scripts/shards.js, tests/shards/plan.json).
// Playwright's own --shard splits by count: one shard took 20 minutes, another 10. The plan must run every test in exactly one shard
// (a test added or renamed without `npm run shards` fails here), and the `report` job re-checks it on the merged report.
test("SPEC-039 AC 1: the shard plan runs every test exactly once; the run check sees a gap, a double and a ghost", { tag: "@fast" }, () => {
  const shards = require(path.join(ROOT, "scripts", "shards.js"));
  const plan = JSON.parse(read("tests/shards/plan.json")), tests = shards.listTests();
  expect(tests.length, "the suite is listed").toBeGreaterThan(500);
  expect(shards.check(plan, tests), "run npm run shards").toEqual([]);
  expect(plan.shards, "one list per shard").toBe(plan.entries.length);
  // a plan with a test dropped, one listed twice and one that does not exist is red
  const [first] = tests, dropped = { ...plan, entries: plan.entries.map(list => list.filter(e => !shards.matches(e, first))) };
  expect(shards.check(dropped, tests).join(" ")).toContain("not in any shard");
  const doubled = { ...plan, entries: plan.entries.map((list, i) => (i === 0 ? [...list, [first.file, ...first.titles]] : list)) };
  expect(shards.check(doubled, tests).join(" ")).toMatch(/in shards \d+, \d+/);
  const ghost = { ...plan, entries: plan.entries.map((list, i) => (i === 0 ? [...list, ["no-such.spec.js"]] : list)) };
  expect(shards.check(ghost, tests).join(" ")).toContain("does not exist");
  // the merged report of a run: every test with one result; a missing, a repeated and an unknown one are named
  const spec = t => ({ title: t.titles.at(-1), tests: [{ results: [{}] }] });
  const report = rs => ({ suites: [...new Set(rs.map(t => t.file))].map(file => ({ title: file, file, specs: rs.filter(t => t.file === file && t.titles.length === 1).map(spec), suites: [] })) });
  const flat = tests.filter(t => t.titles.length === 1);
  expect(flat.length, "enough top-level tests to try the check on").toBeGreaterThan(50);
  expect(shards.ranOnce(report(flat), flat), "a full run").toEqual([]);
  expect(shards.ranOnce(report(flat.slice(1)), flat).join(" ")).toContain("did not run");
  const twice = report(flat);
  twice.suites[0].specs[0].tests.push({ results: [{}] });
  expect(shards.ranOnce(twice, flat).join(" ")).toContain("ran 2 times");
  expect(shards.ranOnce(report([...flat, { file: "x.spec.js", titles: ["ghost"] }]), flat).join(" ")).toContain("not in the suite");
});

// SPEC-039 AC 2: the apt step has a time limit and one retry, as its own named step (it once hung 7m48s on a shard); CI 47027447551: 8 minutes, as the dpkg lock wait is 7
test("SPEC-039 AC 2: the install of the system libraries is limited to 8 minutes and retried once; the stall guard stays its own job", { tag: "@fast" }, () => {
  const y = read(".github/workflows/tests.yml");
  expect(y).toMatch(/- name: Install the system libraries for Chromium \(apt, 8 min limit[^\n]*\)\n\s+id: deps\n\s+timeout-minutes: 8\n\s+continue-on-error: true\n\s+run: npx playwright install-deps chromium/);
  expect(y).toMatch(/- name: Install the system libraries for Chromium \(apt, retry[^\n]*\n\s+if: steps\.deps\.outcome == 'failure'\n\s+timeout-minutes: 4\n\s+run: \|\n\s+sudo dpkg --configure -a \|\| true\n\s+sleep 5\n\s+npx playwright install-deps chromium/);
  // CI 45957040604: a third-party source (packages.microsoft.com, 403) failed `apt-get update`: every list but Ubuntu's goes first, before both attempts
  const drop = y.indexOf("Drop the runner's third-party apt sources");
  expect(drop, "the sources step comes before the install steps").toBeGreaterThan(0);
  expect(drop).toBeLessThan(y.indexOf("(apt, 8 min limit"));
  expect(y.slice(drop, y.indexOf("(apt, 8 min limit"))).toMatch(/\/etc\/apt\/sources\.list\.d\/\*[\s\S]*ubuntu\*\) ;; \*\) sudo rm -f/);
  // CI 46742156200: the first install's leftover `sudo apt-get` (killed step, slow mirror) held the dpkg lock: the retry waits for it, up to 7 minutes (tests.yml and release.yml's live smoke)
  for (const f of ["tests.yml", "release.yml"]) expect(read(".github/workflows/" + f), f + " waits for the dpkg lock").toMatch(/DPkg::Lock::Timeout "420";' \| sudo tee \/etc\/apt\/apt\.conf\.d\/99-wait-for-lock/);
  expect(y, "the browsers still come from a cache").toMatch(/path: ~\/\.cache\/ms-playwright/);
  expect(y, "a shard runs its own test list").toMatch(/node scripts\/shards\.js list \$\{\{ matrix\.shard \}\} > shard-list\.txt/);
  expect(y, "the shard job has a limit that fails a stall").toMatch(/test:\n\s+name: shard[^\n]*\n(?:\s+(?:needs|if): [^\n]*\n)*\s+runs-on: ubuntu-latest\n(?:\s+#[^\n]*\n)?\s+timeout-minutes: 26/);
});

// SPEC-065: the automatic quality gates. The comparison, the guard and the names are tested in tests/core/quality-*.test.mjs (fake tool output); here the wiring and the real tools.
test("SPEC-065 AC 1: the complexity rules are in eslint.config.js (the tests without two of them); npm run lint leaves them to the ratchet; sonarjs is pinned", { tag: "@fast" }, () => {
  const config = require(path.join(ROOT, "eslint.config.js"));
  const rules = require(path.join(ROOT, "scripts", "quality-rules.js"));
  const src = config.find(c => (c.files || []).includes("src/**/*.js") && c.rules && c.rules.complexity);
  const tests = config.find(c => (c.files || []).includes("tests/**/*.js") && c.rules && c.rules.complexity);
  expect(src && tests, "a block for src/ + online/src/ and one for tests/").toBeTruthy();
  expect(src.files).toContain("online/src/**/*.js");
  expect(src.rules, "the rules of the table, as warnings").toEqual(rules.rulesFor(false));
  expect(tests.rules).toEqual(rules.rulesFor(true));
  // the eight rules load from the plugin's own files (its index does not load under TypeScript 7), one per spec name
  expect(Object.keys(src.plugins.sonarjs.rules).sort()).toEqual(Object.keys(rules.RULES).filter(r => r.startsWith("sonarjs/")).map(r => r.slice(8)).sort());
  // lint does not run them (today's hot spots would fail it): the ratchet does
  expect(read("scripts/lint.js")).toMatch(/ruleFilter: \(\{ ruleId \}\) => !RULE_IDS\.includes\(ruleId\)/);
  for (const dep of ["eslint-plugin-sonarjs", "knip", "jscpd"]) expect(PKG.devDependencies[dep], `${dep}: a pinned dev dependency, not a range`).toMatch(/^\d+\.\d+\.\d+$/);
  expect(PKG.dependencies, "still no runtime dependency").toBeUndefined();
  const licences = read("THIRD_PARTY_LICENSES.md");
  for (const dep of ["eslint-plugin-sonarjs", "knip", "jscpd"]) expect(licences, `${dep} is listed as a dev tool, not shipped`).toContain(dep);
  // the plugin is upgraded by a spec (its rules are loaded by file name), Dependabot never does it; the quality tools come in a group of their own, so a stricter one never blocks the rest
  const dep = read(".github/dependabot.yml");
  expect(dep).toMatch(/ignore:\n\s+- dependency-name: "?three"?\n\s+- dependency-name: "?eslint-plugin-sonarjs"?/);
  expect(dep).toMatch(/quality-tools:\n\s+patterns: \["knip", "jscpd", "eslint", "@eslint\/js"\]/);
});

test("SPEC-065 AC 1 / 4: the real ESLint reports every numbered rule with a number the ratchet reads, the function is found by name, and no comment hides or retunes a rule", { tag: "@fast" }, async () => {
  const { ESLint } = require("eslint");
  const rules = require(path.join(ROOT, "scripts", "quality-rules.js"));
  const { findingsOf } = require(path.join(ROOT, "scripts", "quality.js"));
  const code = [
    "function probe(a, b, c, d, e, f) {",
    "  let x = 0;",
    "  if (a) { if (b) { if (c) { if (d) { if (e) { f(); } } } } }",
    "  if (a && b || c && d || e && f) { x = a ? b : c ? d : e; }",
    ...Array.from({ length: 60 }, () => "  x = x + 1;"),
    "  [1].map(() => [1].map(() => [1].map(() => [1].map(() => 1))));",
    "  return x;",
    "}"
  ].join("\n");
  const eslint = new ESLint({ cwd: ROOT, allowInlineConfig: false, ruleFilter: ({ ruleId }) => rules.RULE_IDS.includes(ruleId) });   // as scripts/quality.js runs it
  const found = async (text, file) => { const [r] = await eslint.lintText(text, { filePath: path.join(ROOT, file) }); return findingsOf(r, file, () => text); };
  const seen = Object.fromEntries((await found(code, "src/core/zz-probe.js")).map(f => [f.rule, f]));
  for (const [rule, { limit, re }] of Object.entries(rules.RULES)) if (re) expect(seen[rule]?.value, `${rule} fired and is over its limit ${limit}`).toBeGreaterThan(limit);
  for (const f of Object.values(seen)) expect(f.fn, f.rule).toBe(f.rule === "max-nested-callbacks" ? "probe > [].map > [].map > [].map > [].map" : "probe");
  expect(seen["no-nested-ternary"].value, "a counting rule counts one per message").toBe(1);
  // the same code in a test file: the two rules the tests are exempt from are silent
  const inTests = (await found(code, "tests/zz-probe.spec.js")).map(f => f.rule);
  expect(inTests).not.toContain("max-lines-per-function");
  expect(inTests).not.toContain("max-nested-callbacks");
  // a comment that switches a rule off, or retunes its limit, changes nothing for the ratchet
  for (const comment of ["/* eslint-disable complexity */", "/* eslint-disable */", "/* eslint max-params: [\"warn\", 99], max-depth: \"off\" */", "// eslint-disable-next-line max-params"]) {
    const hidden = (await found(`${comment}\n${code}`, "src/core/zz-probe.js")).map(f => f.rule);
    expect(hidden, comment).toEqual(expect.arrayContaining(["complexity", "max-depth", "max-params"]));
  }
});

test("SPEC-115: no AC numbers and no 'before SPEC-x' stories in the comments of src/ and online/src (the rule local/comments), a spec id as a pointer is fine", { tag: "@fast" }, async () => {
  const { ESLint } = require("eslint");
  const eslint = new ESLint({ cwd: ROOT });
  const comments = async (text, file) => (await eslint.lintText(text, { filePath: path.join(ROOT, file) }))[0].messages.filter(m => m.ruleId === "local/comments").map(m => m.line);
  const bad = ["// SPEC-012 AC 6: the cell", "/* the grid\n * (AC 3b) */", "// AC3", "// before SPEC-040 it was a list", "// moved from path.js"];
  for (const c of bad) for (const file of ["src/core/zz-probe.js", "src/client/zz-probe.js", "online/src/zz-probe.js"]) expect(await comments(`${c}\nexport const a = 1;\n`, file), `${c} in ${file}`).not.toEqual([]);
  for (const ok of ["// SPEC-036: the helped kid's timer stops", "// a stack of ACs and ABCs", "// the card is closed by its X"]) expect(await comments(`${ok}\nexport const a = 1;\n`, "src/core/zz-probe.js"), ok).toEqual([]);
  expect(await comments("// AC 3\nexport const a = 1;\n", "scripts/zz-probe.js"), "the rule is for src/ and online/src only").toEqual([]);
});

test("SPEC-065 AC 2 / 3 / 4 / 6 / 7: knip and jscpd are configured, `npm run quality` is in prepush and in a CI job of the quick set that does not gate a rollback, the baseline is complete", { tag: "@fast" }, () => {
  const quality = require(path.join(ROOT, "scripts", "quality.js"));
  const knip = read("knip.jsonc");
  for (const line of ["src/client/main.js", "online", "src/worker.js", "ignoreDependencies"]) expect(knip, line).toContain(line);
  // every entry of the ignore lists is explained: a comment line directly above it (AC 2: "explained line by line")
  const lines = knip.split("\n");
  lines.forEach((l, i) => {
    if (/^\s+"(espree|eslint-plugin-sonarjs|jscpd)",?\s*$/.test(l) || /^\s+"ignoreUnresolved"/.test(l)) expect(lines[i - 1], `explained: ${l.trim()}`).toMatch(/^\s*\/\//);
  });
  expect(quality.JSCPD).toMatchObject({ minTokens: 40, minLines: 5 });
  expect(quality.JSCPD.ignore.join(" ")).toMatch(/vendor[\s\S]*src\/core\/build\.js|src\/core\/build\.js[\s\S]*vendor/);
  expect(quality.JSCPD.ignore.join(" ")).toContain("fixtures");
  expect(quality.FOLDERS).toEqual(["src", "online/src", "scripts", "tests"]);
  expect(PKG.scripts.quality).toBe("node scripts/quality.js");
  expect(PKG.scripts.prepush, "prepush runs the gates").toMatch(/npm run quality\b/);
  const ci = read(".github/workflows/tests.yml");
  expect(ci, "the quality job: only on the workflow's own runs (a rollback never waits for metrics), the whole history for the guard, npm ci, the names tests, then the gates").toMatch(
    /\n {2}quality:\n {4}name: [^\n]*\n {4}if: \$\{\{ github\.workflow == 'Tests' \}\}\n[\s\S]*?fetch-depth: 0\n[\s\S]*?- run: npm ci\n[\s\S]*?- run: node --test "tests\/core\/quality-\*\.test\.mjs"\n[\s\S]*?- run: npm run quality --if-present\n\n/);
  expect(quality.parseBaseline(read("quality/baseline.json")).knip.length, "the first baseline holds the accepted knip findings").toBeGreaterThan(0);
});

// ---------- SPEC-061: the app's game bundle in the release train (AC 1, 2, 10) ----------
// the steps of a job and the lines of a file without their comment lines (a comment above a step is the previous step's tail in the text)
const codeLines = text => text.split("\n").filter(l => !/^\s*#/.test(l)).join("\n");
const stepsOf = job => job.text.split(/\n {6}- /).slice(1).map(t => "- " + codeLines(t));

test("SPEC-061 AC 2: the signing key reaches ONE step — of a job that runs no code of the deployed ref, under the app-signing environment; it is never echoed or expanded, and a failed signature stops every deploy", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y), signing = jobs["sign-bundle"], steps = stepsOf(signing);
  expect(y.match(/secrets\.APP_BUNDLE_SIGNING_KEY/g), "the secret is read once in the whole workflow").toHaveLength(1);
  const keyed = steps.filter(s => s.includes("secrets.APP_BUNDLE_SIGNING_KEY"));
  expect(keyed, "in one step of sign-bundle").toHaveLength(1);
  expect(keyed[0]).toMatch(/env:\n\s+APP_BUNDLE_SIGNING_KEY: \$\{\{ secrets\.APP_BUNDLE_SIGNING_KEY \}\}/);
  expect(signing.text, "Andrei's environment: its rules say which branch and tags may reach the key").toMatch(/\n {4}environment: app-signing\n/);
  // the key meets only the workflow's own, trusted code: its checkout is the workflow's commit, nothing of the ref (a ref, a rollback tag, its site, its npm scripts) is run or even fetched there
  const code = codeLines(signing.text);
  expect(code).toMatch(/actions\/checkout@[0-9a-f]{40}[^\n]*\n\s+with:\n\s+ref: \$\{\{ github\.sha \}\}\n/);
  expect(code, "no code of the deployed ref").not.toMatch(/inputs\.ref|needs\.resolve\.outputs\.(sha|rollback_sha)|_rollback|npm |npx |site\.js/);
  expect(keyed[0], "it signs with the script of that checkout, --release: a missing secret fails the job").toMatch(/scripts\/app-bundle\.js sign --release /);
  expect(keyed[0].slice(keyed[0].indexOf("run: |")), "nothing prints the key: no echo, and the only expansion is the scan's, which only exits").not.toMatch(/echo|printf|\bcat\b|\benv\b/);
  expect(keyed[0], "the key is looked for in what was built and what was signed; the unpacked zip is what the grep reads").toMatch(/unzip -q app-build\/\*\.zip[\s\S]*grep -rqF -- "\$APP_BUNDLE_SIGNING_KEY"[^\n]*; then exit 1; fi/);
  expect(keyed[0]).not.toMatch(/continue-on-error|\|\| true|\|\| echo/);
  expect(y, "no shell tracing anywhere in the train").not.toMatch(/set -x|xtrace|ACTIONS_STEP_DEBUG/);
  // the graph: build (no key) → sign-bundle → every deploy; a red sign stops them all, a skipped one (a ref with no bundle) does not
  expect(signing.needs).toEqual(["resolve", "build"]);
  for (const j of ["staging", "production", "deploy-site"]) {
    expect(jobs[j].needs, j).toContain("sign-bundle");
    expect(jobs[j].if, `${j}: only after a signed bundle, or none`).toContain(`contains(fromJSON('["success","skipped"]'), needs.sign-bundle.result)`);
  }
  expect(codeLines(jobs.build.text), "the build job holds no secret at all").not.toMatch(/secrets\./);
  expect(codeLines(jobs.build.text)).not.toMatch(/environment:/);
  // no other workflow sees the key (tests.yml and android.yml run code of branches)
  for (const f of ["tests.yml", "android.yml", "balance.yml", "security.yml"]) if (exists(".github/workflows/" + f)) expect(read(".github/workflows/" + f), f).not.toMatch(/APP_BUNDLE_SIGNING_KEY/);
});

test("SPEC-061 AC 1 / 2: build makes the bundle without a key (the zip into _site/app/, the fields beside), the signed manifest joins it at deploy time, a ref from before SPEC-061 makes none, and a commit is signed for only on master or a tag", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y), steps = stepsOf(jobs.build);
  const make = steps.find(s => s.includes("scripts/app-bundle.js build"));
  expect(make, "the build step exists").toBeTruthy();
  expect(make).toMatch(/if: \$\{\{ hashFiles\('scripts\/app-bundle\.js'\) != '' \}\}/);
  expect(make).toMatch(/cp app-build\/\*\.zip _site\/app\//);
  expect(jobs.build.text.indexOf("npm run site -- --stamp")).toBeLessThan(jobs.build.text.indexOf("scripts/app-bundle.js build"));
  expect(jobs.build.text, "the zip and the fields go to sign-bundle as an artifact, only when a bundle was made").toMatch(/name: app-build\n\s+path: app-build/);
  expect(codeLines(jobs.build.text)).not.toMatch(/_farewell[^\n]*app-bundle|app-bundle[^\n]*_farewell/);
  expect(jobs["deploy-site"].text, "the deploy puts the signed manifest next to the zip").toMatch(/name: app-manifest\n\s+path: _site\/app/);
  expect(jobs["sign-bundle"].text).toMatch(/name: app-manifest\n\s+path: app-signed\/app-update\.json/);
  const gate = jobs.resolve.text;
  expect(gate, "master's history or a release tag, by git itself").toMatch(/merge-base --is-ancestor "\$sha" origin\/master/);
  expect(gate).toMatch(/git tag --points-at "\$sha"/);
  expect(gate, "a commit dated more than 60 s ahead of the runner is refused: the replay floor (issued ≥ built) would refuse a quick rollback").toMatch(/git log -1 --format=%ct\)" -le "\$\(\( \$\(date \+%s\) \+ 60 \)\)"[\s\S]*exit 1/);
  expect(gate, "only when there is a bundle to sign").toMatch(/\[ -f scripts\/app-bundle\.js \] \|\| exit 0/);
  expect(jobs["sign-bundle"].if, "the key is reachable from master only: a dispatch of another ref, a tag or a branch skips the job").toContain("github.ref == 'refs/heads/master'");
  expect(gate, "and such a run is refused up front, before any deploy, instead of deploying a site that has no manifest").toMatch(/\[ "\$GITHUB_REF" = refs\/heads\/master \] \|\| \{[^}]*exit 1; \}/);
  expect(jobs["live-smoke"].text, "a rollback run checks the live manifest names that older bundle").toMatch(/ROLLBACK_SHA: \$\{\{ needs\.resolve\.outputs\.rollback_sha \}\}[\s\S]*--expect-rollback "\$ROLLBACK_SHA"/);
});

test("SPEC-061 AC 10: the app_manifest input — empty, hold, rollback:vX.Y.Z; checked once in `resolve` (and refused when the ref has no bundle script); a rollback builds the tag's own site, unkeyed, under a zip name of its own", { tag: "@fast" }, () => {
  const y = read(".github/workflows/release.yml"), jobs = jobsOf(y), resolve = jobs.resolve.text, steps = stepsOf(jobs.build);
  expect(y, "a string input, empty by default, beside ref / server / farewell").toMatch(/\n {6}app_manifest:\n {8}description: "[^"]*hold[^"]*rollback:vX\.Y\.Z[^"]*"\n {8}type: string\n {8}required: false\n {8}default: ""\n/);
  expect(resolve, "resolve reads it through env, never in the command line").toMatch(/- id: app\n {8}env:\n {10}APP_MANIFEST: \$\{\{ inputs\.app_manifest \}\}/);
  expect(resolve).toMatch(/\[ "\$APP_MANIFEST" = "hold" \]/);
  expect(resolve, "only a release-shaped tag").toMatch(/\^rollback:v\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$/);
  expect(resolve, "the tag must have the updater (an older app could never update again)").toMatch(/git cat-file -e "\$\{rollback_sha\}:scripts\/app-bundle\.js"/);
  expect(resolve, "a ref without the bundle script cannot hold or roll anything back").toMatch(/-n "\$APP_MANIFEST" \] && \[ ! -f scripts\/app-bundle\.js \][\s\S]*exit 1/);
  expect(resolve).toMatch(/app_mode: \$\{\{ steps\.app\.outputs\.mode \}\}\n\s+rollback_sha: \$\{\{ steps\.app\.outputs\.rollback_sha \}\}/);
  const side = steps.find(s => s.includes("_rollback/scripts/site.js")), make = steps.find(s => s.includes("scripts/app-bundle.js build"));
  expect(side, "the tag's site is built by the tag's own script, only for a rollback").toMatch(/if: \$\{\{ needs\.resolve\.outputs\.app_mode == 'rollback' \}\}/);
  expect(make, "the rollback bundle: that tag's version, build time and native requirement, flagged, with its own zip name").toMatch(/--rollback --suffix "-r\$RUN_ID" --site _rollback_site[\s\S]*--version "\$ROLLBACK_SHA"[\s\S]*--native-version _rollback\/android\/native-version\.json/);
  expect(make, "hold: the flag of the mode, the same bundle").toMatch(/\$\{MODE:\+--\$MODE\}/);
  expect(jobs.build.text.indexOf("_rollback/scripts/site.js")).toBeLessThan(jobs.build.text.indexOf("scripts/app-bundle.js build"));
});
