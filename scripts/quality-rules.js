// SPEC-065 AC 1: the complexity rules, in one table — eslint.config.js turns them on (so an editor shows them as warnings) and scripts/quality.js
// (the ratchet) counts them against quality/baseline.json. `npm run lint` does NOT run them (scripts/lint.js filters them out with ESLint's
// `ruleFilter`): today's code has old hot spots, so the gate is "no new one, no old one worse", not "none".
// Dependency-free except the sonarjs rules, which are required lazily (the Node core tests import this file without `npm ci`).
//   limit  what the rule allows (a rule with no number: 0, every break counts)
//   re     reads the measured number out of ESLint's message (no `re`: the value is how many times the function breaks the rule)
//   hint   what to do, the end of the message of a new or a worse function
//   sonar  the rule's number in eslint-plugin-sonarjs (it is loaded from that file, see sonarjsPlugin)
//   opts   the rule's option from the limit (default: the limit itself)
const RULES = {
  complexity: { limit: 12, re: /complexity of (\d+)/, hint: "split the function, return early, use a table instead of a chain of ifs" },
  "max-depth": { limit: 4, re: /too deeply \((\d+)\)/, hint: "flatten the nesting with early returns or a helper" },
  "max-lines-per-function": {
    limit: 60, re: /too many lines \((\d+)\)/, hint: "split it into smaller functions that each do one thing",
    opts: max => ({ max, skipBlankLines: true, skipComments: true })
  },
  "max-params": { limit: 5, re: /too many parameters \((\d+)\)/, hint: "pass one options object" },
  "max-nested-callbacks": { limit: 3, re: /nested callbacks \((\d+)\)/, hint: "name the inner callbacks as functions" },
  "sonarjs/cognitive-complexity": { limit: 15, re: /Cognitive Complexity from (\d+)/, sonar: "S3776", hint: "split the function, return early, flatten the nesting" },
  "no-nested-ternary": { limit: 0, hint: "use if/else or a small table" },
  "no-else-return": { limit: 0, hint: "drop the else after a return" },
  "no-lonely-if": { limit: 0, hint: "write `else if` instead of an if alone in an else" },
  "no-useless-return": { limit: 0, hint: "drop the return that ends the function" },
  "sonarjs/no-identical-functions": { limit: 0, sonar: "S4144", hint: "use the other function instead of a second copy" },
  "sonarjs/no-collapsible-if": { limit: 0, sonar: "S1066", hint: "merge the two ifs with &&" },
  "sonarjs/no-redundant-jump": { limit: 0, sonar: "S3626", hint: "drop the jump (continue/return) that ends the block" },
  "sonarjs/prefer-single-boolean-return": { limit: 0, sonar: "S1126", hint: "return the condition itself" },
  "sonarjs/no-small-switch": { limit: 0, sonar: "S1301", hint: "use an if (a switch with less than three cases)" },
  "sonarjs/no-all-duplicated-branches": { limit: 0, sonar: "S3923", hint: "the branches are the same: drop the condition" },
  "sonarjs/no-identical-conditions": { limit: 0, sonar: "S1862", hint: "the same condition twice: one of them is wrong or useless" }
};
const RULE_IDS = Object.keys(RULES);
// the tests may have long bodies and nested describe/test callbacks (AC 1)
const NOT_IN_TESTS = ["max-lines-per-function", "max-nested-callbacks"];

// "warn": an editor shows the hot spots without painting them red; nothing fails on them but the ratchet
const asConfig = ({ limit, re, opts }) => (re ? ["warn", opts ? opts(limit) : limit] : "warn");
const rulesFor = tests => Object.fromEntries(Object.entries(RULES).filter(([id]) => !(tests && NOT_IN_TESTS.includes(id))).map(([id, r]) => [id, asConfig(r)]));

/** the number a message reports (a rule with `re`) or 1 (a counting rule: one break per message); null for another rule or a message of another shape */
function messageValue(ruleId, message) {
  const rule = RULES[ruleId];
  if (!rule) return null;
  if (!rule.re) return 1;
  const m = rule.re.exec(String(message));
  return m ? Number(m[1]) : null;
}

// eslint-plugin-sonarjs 4.2.3 loads the TypeScript compiler API at start (its index pulls in ts-api-utils), and TypeScript 7 (the native
// compiler this repo uses for `npm run typecheck`) no longer has that API: `require("eslint-plugin-sonarjs")` throws. The eight rules
// the spec names need no type information, so they are taken one by one from the plugin's own files. A test (tests/tooling.spec.js)
// loads all eight; a plugin upgrade is a spec of its own (the version is pinned, and dependabot ignores it).
function sonarjsPlugin() {
  const rules = {};
  for (const [id, { sonar }] of Object.entries(RULES)) if (sonar) rules[id.slice("sonarjs/".length)] = require(`eslint-plugin-sonarjs/cjs/${sonar}/rule.js`).rule;
  return { rules };
}

module.exports = { RULES, RULE_IDS, rulesFor, messageValue, sonarjsPlugin };
