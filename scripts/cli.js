// SPEC-087: the command-line helpers the scripts shared as copies: `--name value`, `--name` and a pause and the secret scrubber. Node built-ins only (some scripts run before anything is installed).
// Read process.argv when asked (so a test can set it), or the `argv` a script was given (audit, security-findings and quality take theirs as a parameter).
/** the word after `name` on the command line; `fallback` (undefined) when the name is not there */
const arg = (name, fallback, argv = process.argv) => { const i = argv.indexOf(name); return i < 0 ? fallback : argv[i + 1]; };
/** whether `name` is on the command line */
const flag = (name, argv = process.argv) => argv.includes(name);
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** a function that puts `<secret>` in place of every secret (a string of 6 characters or more) in a text — the one scrubber of the scripts that hold a token or a key (cf-usage, play-upload) */
const scrubber = secrets => {
  const list = secrets.filter(s => typeof s === "string" && s.length >= 6);
  return text => list.reduce((t, s) => t.split(s).join("<secret>"), String(text));
};

module.exports = { arg, flag, pause, scrubber };
