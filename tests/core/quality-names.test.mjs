// SPEC-065 AC 4: the ratchet names a function by its code, never by a line number (scripts/quality-names.js). Needs ESLint's parser (espree), so it runs
// where `npm ci` ran (the core job has none: it skips there); the same names are checked again by every `npm run quality`.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let functionNames = null;
try { ({ functionNames } = require("../../scripts/quality-names.js")); } catch { /* no node_modules */ }
const opts = { skip: !functionNames && "needs npm ci (espree)" };

const SRC = `
const top = 1;
function plain(a) {
  const inner = () => { return a; };
  return inner();
}
const arrow = x => x + 1;
const obj = {
  method() { return 1; },
  prop: function () { return 2; },
  fat: () => 3
};
class Big {
  update() { return 1; }
  field = () => 2;
}
test("the title of a test", async () => { await 1; });
describe("group", () => { it("first", () => {}); it("second", () => {}); });
[1].forEach(n => n);
[2].forEach(n => n);
module.exports = function () { return 1; };
`;

test("a function is named by what holds it", opts, () => {
  const n = functionNames(SRC);
  const at = (line, col = 1) => n.at(line, col);
  assert.equal(at(2), "<module>");
  assert.equal(at(3, 10), "plain");
  assert.equal(at(4, 22), "plain > inner");
  assert.equal(at(5), "plain");
  assert.equal(at(7, 18), "arrow");
  assert.equal(at(9, 3), "method");
  assert.equal(at(10, 3), "prop");
  assert.equal(at(11, 3), "fat");
  assert.equal(at(14, 3), "Big.update");
  assert.equal(at(15, 3), "Big.field");
  assert.equal(at(17, 40), 'test("the title of a test")');
  assert.equal(at(18, 40), 'describe("group") > it("first")');
  assert.equal(at(18, 70), 'describe("group") > it("second")');
});

test("the same name twice in a file gets #2, #3, in source order; moving code down the file changes nothing", opts, () => {
  const n = functionNames(SRC);
  assert.equal(n.at(19, 16), "[1].forEach");
  assert.equal(n.at(20, 16), "[2].forEach");
  assert.equal(n.at(21, 20), "module.exports");
  const twice = functionNames("[1].forEach(a => a);\n[1].forEach(b => b);\n");
  assert.deepEqual(twice.units.map(u => u.name), ["[1].forEach", "[1].forEach #2"]);
  const moved = functionNames("\n\n\nfunction plain(a) { return a; }\n");
  assert.equal(moved.at(4, 2), "plain");
});

test("CommonJS code with a top-level return parses", opts, () => {
  assert.equal(functionNames("if (x) return;\nfunction f() {}\n").at(2, 5), "f");
});
