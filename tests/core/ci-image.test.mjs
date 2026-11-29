// SPEC-058 AC 11 (experiment): the shards run in the Playwright image `mcr.microsoft.com/playwright:v<version>-noble`, pinned by digest. Its browsers belong to ONE Playwright version, so the tag
// must equal the locked @playwright/test: a Dependabot bump of the npm package (it cannot update a workflow `container:`) must not leave the image behind. docs/process/maintenance.md says how to bump it.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const read = f => fs.readFileSync(new URL(`../../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const IMAGE = /^ {6}image: (mcr\.microsoft\.com\/playwright):v([0-9]+\.[0-9]+\.[0-9]+)-noble@(sha256:[0-9a-f]{64}) # v([0-9]+\.[0-9]+\.[0-9]+)-noble$/m;

test("the Playwright image tag equals the locked @playwright/test version (package-lock.json and package.json), and is pinned by digest", () => {
  const m = IMAGE.exec(read(".github/workflows/tests.yml"));
  assert.ok(m, "tests.yml has `image: mcr.microsoft.com/playwright:v<x.y.z>-noble@sha256:<digest> # v<x.y.z>-noble`");
  const [, , tag, , comment] = m;
  const lock = JSON.parse(read("package-lock.json")).packages["node_modules/@playwright/test"].version;
  assert.equal(tag, lock, `the image tag v${tag} is not the locked @playwright/test ${lock}: bump the image (docs/process/maintenance.md)`);
  assert.equal(comment, tag, "the tag in the comment is the tag of the image");
  assert.equal(JSON.parse(read("package.json")).devDependencies["@playwright/test"], lock, "package.json pins the exact version the lock file holds");
});

test("the image is the only container of the workflow, and the other jobs run on the runner", () => {
  const y = read(".github/workflows/tests.yml");
  assert.equal((y.match(/^ {4}container:$/gm) || []).length, 1, "one `container:`, on the shard job");
  const test = y.slice(y.indexOf("\n  test:\n"), y.indexOf("\n  report:\n"));
  assert.match(test, /\n {4}container:\n {6}image: mcr\.microsoft\.com\/playwright:/);
});
