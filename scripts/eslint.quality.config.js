// SPEC-065: the config `npm run quality` lints with — eslint.config.js with every rule but the ratchet's taken out (a smaller job, and the options
// stay serializable so ESLint may lint on several threads). The ratchet rules themselves are defined once, in eslint.config.js.
const { RULE_IDS } = require("./quality-rules.js");
const base = require("../eslint.config.js");

module.exports = [
  ...base.map(block => (block.rules ? { ...block, rules: Object.fromEntries(Object.entries(block.rules).filter(([r]) => RULE_IDS.includes(r))) } : block)),
  // the other rules are off, so a disable comment for one of them (names.js: no-control-regex) is "unused" here
  { linterOptions: { reportUnusedDisableDirectives: "off" } }
];
