// SPEC-065 AC 1: the complexity rules, in one place — eslint.config.js turns them on (so an editor shows them) and scripts/quality.js
// (the ratchet) counts them against quality/baseline.json. `npm run lint` does NOT fail on them (scripts/lint.js filters them out
// with ESLint's `ruleFilter`): today's code has old hot spots, so the gate is "no new one, no old one worse", not "none".
// Dependency-free except the sonarjs plugin, which is required lazily (the Node core tests import this file without `npm ci`).
const LIMITS = { COMPLEXITY: 12, DEPTH: 4, LINES: 60, PARAMS: 5, CALLBACKS: 3, COGNITIVE: 15 };

// Rules whose message carries the measured number (value) — the ratchet compares the number.
// `value(message)` reads it out of ESLint's message text; `limit` is what the rule allows.
const NUMBERED = {
  complexity: { limit: LIMITS.COMPLEXITY, value: m => /complexity of (\d+)/.exec(m) },
  "max-depth": { limit: LIMITS.DEPTH, value: m => /too deeply \((\d+)\)/.exec(m) },
  "max-lines-per-function": { limit: LIMITS.LINES, value: m => /too many lines \((\d+)\)/.exec(m) },
  "max-params": { limit: LIMITS.PARAMS, value: m => /too many parameters \((\d+)\)/.exec(m) },
  "max-nested-callbacks": { limit: LIMITS.CALLBACKS, value: m => /nested callbacks \((\d+)\)/.exec(m) },
  "sonarjs/cognitive-complexity": { limit: LIMITS.COGNITIVE, value: m => /Cognitive Complexity from (\d+)/.exec(m) }
};
// Rules with no number: the value is how many times the function breaks the rule (limit 0).
const COUNTED = [
  "no-nested-ternary", "no-else-return", "no-lonely-if", "no-useless-return",
  "sonarjs/no-identical-functions", "sonarjs/no-collapsible-if", "sonarjs/no-redundant-jump", "sonarjs/prefer-single-boolean-return",
  "sonarjs/no-small-switch", "sonarjs/no-all-duplicated-branches", "sonarjs/no-identical-conditions"
];
// the tests may have long bodies and nested describe/test callbacks (AC 1)
const NOT_IN_TESTS = ["max-lines-per-function", "max-nested-callbacks"];
const RULE_IDS = [...Object.keys(NUMBERED), ...COUNTED];

// the rules as ESLint config entries
const CONFIG = {
  complexity: ["error", LIMITS.COMPLEXITY],
  "max-depth": ["error", LIMITS.DEPTH],
  "max-lines-per-function": ["error", { max: LIMITS.LINES, skipBlankLines: true, skipComments: true }],
  "max-params": ["error", LIMITS.PARAMS],
  "max-nested-callbacks": ["error", LIMITS.CALLBACKS],
  "sonarjs/cognitive-complexity": ["error", LIMITS.COGNITIVE],
  ...Object.fromEntries(COUNTED.map(r => [r, "error"]))
};
const rulesFor = tests => Object.fromEntries(Object.entries(CONFIG).filter(([r]) => !(tests && NOT_IN_TESTS.includes(r))));

/** the number a message reports (NUMBERED rules) or 1 (COUNTED: one break per message); null for another rule */
function messageValue(ruleId, message) {
  if (NUMBERED[ruleId]) { const m = NUMBERED[ruleId].value(String(message)); return m ? Number(m[1]) : null; }
  return COUNTED.includes(ruleId) ? 1 : null;
}
const limitOf = ruleId => (NUMBERED[ruleId] ? NUMBERED[ruleId].limit : 0);

// eslint-plugin-sonarjs 4.2.3 loads the TypeScript compiler API at start (its index pulls in ts-api-utils), and TypeScript 7 (the native
// compiler this repo uses for `npm run typecheck`) no longer has that API: `require("eslint-plugin-sonarjs")` throws. The eight rules
// the spec names need no type information, so they are taken one by one from the plugin's own files (rule number S… = its public name).
// A test (tests/tooling.spec.js) loads all eight; a plugin upgrade is a spec of its own (the version is pinned).
const SONAR_FILES = {
  "cognitive-complexity": "S3776", "no-identical-functions": "S4144", "no-collapsible-if": "S1066", "no-redundant-jump": "S3626",
  "prefer-single-boolean-return": "S1126", "no-small-switch": "S1301", "no-all-duplicated-branches": "S3923", "no-identical-conditions": "S1862"
};
function sonarjsPlugin() {
  const rules = {};
  for (const [name, s] of Object.entries(SONAR_FILES)) rules[name] = require(`eslint-plugin-sonarjs/cjs/${s}/rule.js`).rule;
  return { rules };
}

module.exports = { LIMITS, NUMBERED, COUNTED, RULE_IDS, NOT_IN_TESTS, SONAR_FILES, rulesFor, messageValue, limitOf, sonarjsPlugin };
