// SPEC-087: the command-line helpers the scripts shared as copies: `--name value`, `--name` and a pause. Node built-ins only (some scripts run before anything is installed).
// Read process.argv when asked (so a test can set it), or the `argv` a script was given (audit, security-findings and quality take theirs as a parameter).
/** the word after `name` on the command line; `fallback` (undefined) when the name is not there */
const arg = (name, fallback, argv = process.argv) => { const i = argv.indexOf(name); return i < 0 ? fallback : argv[i + 1]; };
/** whether `name` is on the command line */
const flag = (name, argv = process.argv) => argv.includes(name);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

module.exports = { arg, flag, pause };
