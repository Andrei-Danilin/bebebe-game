// SPEC-087 AC 10: scripts/cli.js — the one command-line helper of the scripts (`--name value`, `--name`, a pause); it reads process.argv when asked, so a test sets it.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { arg, flag, pause } = createRequire(import.meta.url)("../../scripts/cli.js");
const withArgv = (list, fn) => { const was = process.argv; process.argv = ["node", "script.js", ...list]; try { return fn(); } finally { process.argv = was; } };

test("arg: the word after the name; undefined when the name is not there, or the given fallback; a name at the very end has no value", () => {
  withArgv(["build", "--out", "dist", "--n", "5"], () => {
    assert.equal(arg("--out"), "dist");
    assert.equal(arg("--n"), "5", "text, not a number");
    assert.equal(arg("--site"), undefined);
    assert.equal(arg("--site", "_site"), "_site");
    assert.equal(arg("--out", "x"), "dist", "a given value wins over the fallback");
  });
  withArgv(["--out"], () => assert.equal(arg("--out"), undefined));
});

test("flag: true when the name is on the line", () => {
  withArgv(["--hold", "--out", "dist"], () => {
    assert.equal(flag("--hold"), true);
    assert.equal(flag("--rollback"), false);
  });
});

test("arg and flag read the argv they are given (audit, security-findings and quality take theirs as a parameter), not process.argv", () => {
  withArgv(["--out", "from-process"], () => {
    assert.equal(arg("--today", undefined, ["--today", "2026-12-03"]), "2026-12-03");
    assert.equal(arg("--out", undefined, ["--today", "x"]), undefined);
    assert.equal(flag("--dry", ["x", "--dry"]), true);
    assert.equal(flag("--out", ["x"]), false);
  });
});

test("pause: resolves after about that many ms", async () => {
  const t0 = Date.now();
  await pause(30);
  assert.ok(Date.now() - t0 >= 25);
});
