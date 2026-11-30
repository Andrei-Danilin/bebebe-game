// SPEC-053 AC 6: `npm run maintenance:check` — what is behind, and what is due. Prints a markdown report (and appends it to --summary = $GITHUB_STEP_SUMMARY) and writes one finding for
// scripts/security-findings.js (--out) when a version is behind by a major or a deadline is less than 90 days away: security.yml files it as ONE issue labelled `maintenance` (the same
// title every week, so it is updated, not repeated). It never fails the run: a behind version is work for the monthly pass (docs/process/maintenance.md), not a red build.
//   node scripts/maintenance-check.js [--out <findings.json>] [--summary <file>] [--today YYYY-MM-DD]
// What it looks at: `npm outdated` of / and online/ (they need `npm ci` first: `current` is what is installed); the vendored three.js (vendor/three, security/vendored.json) against the latest
// release; wrangler; Playwright (its browsers come with its version); the Node major of the CI workflows against the current LTS; security/deadlines.json (and its android table, filled by SPEC-054).
// The network and the shell are injected (`env`), so tests/core/maintenance-check.test.mjs runs it on fixtures with no network. Node built-ins only.
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { finding, MARK } = require("./security-findings.js");

const ROOT = path.resolve(__dirname, "..");
const DEADLINE_DAYS = 90;        // a deadline closer than this is flagged
const ZERO_MINORS = 3;           // 0.x versions (three.js): a minor is what a major is elsewhere; flagged when this many or more behind (three.js ships about monthly)
const TITLE = "maintenance: versions and deadlines";
const DAY = 86400000;

const parse = v => { const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || "")); return m ? m.slice(1).map(Number) : null; };
/** "major" | "minor" | "patch" | "current" | "unknown": how far `current` is behind `latest` (a 0.x library: three minors count as a major) */
function behind(current, latest) {
  const c = parse(current), l = parse(latest);
  if (!c || !l) return "unknown";
  if (l[0] > c[0]) return "major";
  if (l[0] === c[0] && c[0] === 0 && l[1] - c[1] >= ZERO_MINORS) return "major";
  if (l[0] === c[0] && l[1] > c[1]) return "minor";
  if (l[0] === c[0] && l[1] === c[1] && l[2] > c[2]) return "patch";
  return "current";   // equal, or ahead (a pre-release or a pinned newer tool)
}

/** the real environment: files, the registry, the shell */
function realEnv() {
  const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");
  return {
    read,
    exists: rel => fs.existsSync(path.join(ROOT, rel)),
    fetchJson: async url => { const r = await fetch(url, { headers: { accept: "application/json" } }); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`); return r.json(); },
    outdated: dir => {
      const r = spawnSync(process.platform === "win32" ? "npm outdated --json" : "npm", process.platform === "win32" ? [] : ["outdated", "--json"], { cwd: path.join(ROOT, dir), encoding: "utf8", shell: process.platform === "win32" });   // exit 1 = something is outdated
      return JSON.parse(r.stdout || "{}");
    },
  };
}

/**
 * @param {ReturnType<typeof realEnv>} env
 * @param {string} today YYYY-MM-DD
 */
async function check(env, today) {
  const rows = [], flagged = [], notes = [];
  const t = Math.floor(Date.parse(today + "T00:00:00Z") / DAY);
  const soft = async (what, fn) => { try { return await fn(); } catch (e) { notes.push(`${what}: not checked (${e.message})`); return null; } };
  const add = (area, name, current, latest, extra = "") => {
    const b = behind(current, latest), row = { area, name, current: current || "?", latest: latest || "?", behind: b, extra };
    rows.push(row);
    if (b === "major") flagged.push(`${name} ${current} → ${latest} (${area})`);
  };

  // npm outdated of the two projects
  for (const dir of [".", "online"]) {
    let out = await soft(`npm outdated ${dir}`, async () => env.outdated(dir));
    // `npm outdated --json` that failed (no registry, no node_modules) answers { "error": { code, summary, detail } }: that is a note, not a package named "error"
    if (out && out.error && typeof out.error === "object" && !("current" in out.error) && !("latest" in out.error)) {
      notes.push(`npm outdated ${dir}: not checked (${String(out.error.summary || out.error.code || "npm reported an error").split("\n")[0].slice(0, 160)})`);
      out = null;
    }
    for (const [name, o] of Object.entries(out || {})) add(`npm ${dir}`, name, o.current, o.latest, o.wanted && o.wanted !== o.current ? `wanted ${o.wanted}` : "");
  }

  // the vendored three.js against the latest release
  const vendored = JSON.parse(env.read("security/vendored.json")).packages || [];
  for (const v of vendored) {
    const latest = await soft(`${v.name} latest`, async () => (await env.fetchJson(`https://registry.npmjs.org/${v.name}/latest`)).version);
    add("vendored", v.name, v.version, latest, v.path || "");
  }
  // wrangler (online/package.json pins it) and Playwright (its browsers come with it)
  const online = JSON.parse(env.read("online/package.json")), root = JSON.parse(env.read("package.json"));
  const pinned = (pkg, name) => String((pkg.dependencies || {})[name] || (pkg.devDependencies || {})[name] || "").replace(/^[^\d]*/, "");
  for (const [area, name, ver] of [["tool", "wrangler", pinned(online, "wrangler")], ["tool", "@playwright/test", pinned(root, "@playwright/test")]]) {
    const latest = await soft(`${name} latest`, async () => (await env.fetchJson(`https://registry.npmjs.org/${name}/latest`)).version);
    add(area, name + (name === "@playwright/test" ? " (and its browsers)" : ""), ver, latest);
  }
  // the Node major of the CI workflows against the current LTS
  const ci = new Set();
  for (const f of ["tests.yml", "release.yml", "balance.yml"]) if (env.exists(`.github/workflows/${f}`)) for (const m of env.read(`.github/workflows/${f}`).matchAll(/node-version:\s*"?(\d+)"?/g)) ci.add(Number(m[1]));
  const lts = await soft("Node LTS", async () => { const list = await env.fetchJson("https://nodejs.org/dist/index.json"); const e = list.find(x => x.lts); return e ? { v: e.version.replace(/^v/, ""), name: e.lts } : null; });
  for (const major of ci) {
    if (!lts) break;
    const l = parse(lts.v);
    rows.push({ area: "CI", name: "Node (CI workflows)", current: `${major}.x`, latest: `${lts.v} (${lts.name})`, behind: l && l[0] > major ? "major" : "current", extra: "" });
    if (l && l[0] > major) flagged.push(`Node ${major} in CI → current LTS ${l[0]} (${lts.name})`);
  }

  // deadlines and the android table
  const dl = JSON.parse(env.read("security/deadlines.json")), deadlines = [];
  for (const d of dl.deadlines || []) {
    const left = Math.floor(Date.parse(d.due + "T00:00:00Z") / DAY) - t;
    deadlines.push({ id: d.id, what: d.what, due: d.due, daysLeft: left });
    if (!(left >= DEADLINE_DAYS)) flagged.push(`deadline ${d.id}: ${d.due} (${left < 0 ? -left + " day(s) ago" : left + " day(s) left"})`);
  }
  const android = [];
  const a = dl.android || {};
  if (!a.capacitor || a.capacitor.ours == null) android.push("Capacitor / Android: not set up yet (SPEC-054 fills `android` in security/deadlines.json).");
  else {
    if (a.capacitor.latestMajor != null && Number(String(a.capacitor.ours).split(".")[0]) < Number(a.capacitor.latestMajor)) { android.push(`Capacitor ${a.capacitor.ours} is behind major ${a.capacitor.latestMajor}.`); flagged.push(`Capacitor ${a.capacitor.ours} behind major ${a.capacitor.latestMajor}`); }
    for (const k of ["targetSdk", "playBillingLibrary"]) {
      const x = a[k] || {};
      if (x.ours == null || x.required == null) { android.push(`${k}: ours or required is not filled in.`); continue; }
      const left = x.requiredFrom ? Math.floor(Date.parse(x.requiredFrom + "T00:00:00Z") / DAY) - t : null;
      const short = Number(x.ours) < Number(x.required);
      android.push(`${k}: ours ${x.ours}, required ${x.required}${x.requiredFrom ? " from " + x.requiredFrom : ""}${short ? " — behind" : " — ok"}.`);
      if (short && (left === null || left < DEADLINE_DAYS)) flagged.push(`${k} ${x.ours} < required ${x.required}${x.requiredFrom ? " from " + x.requiredFrom : ""}`);
    }
  }
  return { rows, deadlines, android, flagged, notes, lts, today };
}

const esc = s => String(s).replace(/\|/g, "\\|");
/** the markdown report */
function render(r) {
  const out = [`## Maintenance check ${r.today}`, ""];
  out.push(r.flagged.length ? `**Needs the monthly pass (${r.flagged.length}):**\n${r.flagged.map(f => `- ${f}`).join("\n")}\n` : "Nothing is behind by a major and no deadline is within 90 days.\n");
  const table = rows => rows.length ? `| Area | Package | Installed | Latest | Behind |\n| --- | --- | --- | --- | --- |\n${rows.map(x => `| ${esc(x.area)} | ${esc(x.name)} | ${esc(x.current)} | ${esc(x.latest)} | ${x.behind}${x.extra ? ` (${esc(x.extra)})` : ""} |`).join("\n")}` : "Everything up to date.";
  out.push("### Versions", "", table(r.rows.filter(x => x.behind !== "current")), "");
  out.push("### Deadlines", "", ...(r.deadlines.length ? r.deadlines.map(d => `- ${d.id}: ${d.due}, ${d.daysLeft < 0 ? -d.daysLeft + " day(s) ago" : d.daysLeft + " day(s) left"} — ${d.what}`) : ["none"]), "");
  out.push("### Android / Capacitor", "", ...r.android.map(x => `- ${x}`), "");
  if (r.notes.length) out.push("### Not checked", "", ...r.notes.map(n => `- ${n}`), "");
  return out.join("\n");
}

/** the one issue finding, or null when there is nothing to do */
function toFinding(r) {
  if (!r.flagged.length) return null;
  const f = finding(TITLE, render(r), "WARNING", "maintenance", true);
  return f;
}

module.exports = { behind, check, render, toFinding, realEnv, TITLE, DEADLINE_DAYS, ZERO_MINORS, MARK };

if (require.main === module) {
  const opt = n => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; };
  const today = opt("--today") || new Date().toISOString().slice(0, 10);
  check(realEnv(), today).then(r => {
    const md = render(r);
    console.log(md);
    if (opt("--summary")) fs.appendFileSync(opt("--summary"), md + "\n");
    if (opt("--out")) { const f = toFinding(r); fs.writeFileSync(opt("--out"), JSON.stringify(f ? [f] : [], null, 2)); }
  }).catch(e => { console.error("maintenance-check: " + e.message); process.exitCode = 1; });
}
