// SPEC-065 AC 4: the ratchet names a function by its code, never by a line number (scripts/quality-names.js). Needs ESLint's parser (espree), so it runs
// where `npm ci` ran (the core job has none: it skips there); the same names are checked again by every `npm run quality`.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
let functionNames = null, findingsOf = null;
try { ({ functionNames } = require("../../scripts/quality-names.js")); ({ findingsOf } = require("../../scripts/quality.js")); } catch { /* no node_modules */ }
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
  assert.equal(n.at(19, 16), "[].forEach");
  assert.equal(n.at(20, 16), "[].forEach #2");
  assert.equal(n.at(21, 20), "module.exports");
  const twice = functionNames("a.forEach(x => x);\na.forEach(y => y);\n");
  assert.deepEqual(twice.units.map(u => u.name), ["a.forEach", "a.forEach #2"]);
  const moved = functionNames("\n\n\nfunction plain(a) { return a; }\n");
  assert.equal(moved.at(4, 2), "plain");
});

test("a call is named by identifiers only: no arguments, no whitespace, so a reformat or another argument renames nothing", opts, () => {
  const chain = functionNames("fs.readdirSync(d, { withFileTypes: true })\n    .flatMap(e => e);\n");
  assert.deepEqual(chain.units.map(u => u.name), ["fs.readdirSync().flatMap"]);
  const reformatted = functionNames("fs.readdirSync(\n  other,\n  1\n).flatMap(\n  e => e);\n");
  assert.deepEqual(reformatted.units.map(u => u.name), chain.units.map(u => u.name));
  assert.deepEqual(functionNames("this.items[i].map(x => x); obj?.a.b(x => x); new Thing(a).on(x => x);").units.map(u => u.name), ["this.items[…].map", "obj.a.b", "new Thing().on"]);
  assert.deepEqual(functionNames("window.__bb.hook = () => 1;").units.map(u => u.name), ["window.__bb.hook"]);
});

test("a test title is its source text: a template literal is written out with ${…}, a long title is cut with a short hash of the whole", opts, () => {
  const t = functionNames("test(`fits ${w} wide in ${lang}`, () => 1);\ntest.describe(\"a\" + b, () => { it(`x`, () => 2); });\n");
  assert.deepEqual(t.units.map(u => u.name), ['test("fits ${…} wide in ${…}")', "test.describe", "test.describe > it(\"x\")"]);
  const long = "x".repeat(150);
  const [a, b] = functionNames(`test("${long}A", () => 1);\ntest("${long}B", () => 2);\n`).units.map(u => u.name);
  assert.notEqual(a, b, "two long titles with the same start are two names");
  assert.match(a, /^test\("x{100,}…~[0-9a-f]{6}"\)$/);
  assert.ok(a.length < 160);
  assert.equal(functionNames(`test("${long}A", () => 1);`).units[0].name, a, "the same title, the same name");
});

test("a class expression is named by its variable", opts, () => {
  const n = functionNames("const Thing = class { run() { return 1; } };\nconst Other = class Inner { go() { return 2; } };\n");
  assert.deepEqual(n.units.map(u => u.name), ["Thing.run", "Inner.go"]);
});

test("CommonJS code with a top-level return parses; a real syntax error is the module parser's error", opts, () => {
  assert.equal(functionNames("if (x) return;\nfunction f() {}\n").at(2, 5), "f");
  assert.throws(() => functionNames("function f( {\n"), /Unexpected token|Unexpected/);
});

// B: a comment that switches a rule off hides the message from ESLint's output, not from the ratchet
const message = (ruleId, message, line = 2, column = 1) => ({ ruleId, message, line, column });
test("findingsOf: a message hidden by an eslint-disable comment still counts; another rule and an unused directive do not; a parse error stops the run", opts, () => {
  const source = "// eslint-disable-next-line complexity\nfunction big() { return 1; }\n";
  const result = {
    messages: [message(null, "Unused eslint-disable directive (no problems were reported from 'x')."), message("no-undef", "x is not defined")],
    suppressedMessages: [message("complexity", "Function 'big' has a complexity of 14. Maximum allowed is 12.", 2, 1)]
  };
  assert.deepEqual(findingsOf(result, "src/a.js", () => source), [{ rule: "complexity", file: "src/a.js", fn: "big", value: 14 }]);
  assert.deepEqual(findingsOf({ messages: [], suppressedMessages: [] }, "src/a.js", () => assert.fail("nothing to name: the file is not read")), []);
  assert.deepEqual(findingsOf({ messages: [message("no-nested-ternary", "Do not nest ternary expressions.", 2, 1)] }, "src/a.js", () => source), [{ rule: "no-nested-ternary", file: "src/a.js", fn: "big", value: 1 }], "no suppressedMessages field at all");
  assert.throws(() => findingsOf({ messages: [{ fatal: true, ruleId: null, message: "Parsing error", line: 1 }] }, "src/a.js", () => assert.fail("a file that does not parse is not read")), /src\/a\.js:1: cannot parse/);
  assert.throws(() => findingsOf({ messages: [message("complexity", "an unknown shape")] }, "src/a.js", () => source), /cannot read the measured value of complexity/);
});
