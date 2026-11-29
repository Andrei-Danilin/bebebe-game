// SPEC-014 AC 7: what a time window cost in Cloudflare usage — Durable Objects and Workers requests and duration, read from the GraphQL Analytics API
// (https://api.cloudflare.com/client/v4/graphql). The orchestrator runs it after a load test and pastes the JSON into docs/server-capacity.md.
//   CLOUDFLARE_API_TOKEN=… CLOUDFLARE_ACCOUNT_ID=… node scripts/cf-usage.js --since 2026-11-29T10:00:00Z --until 2026-11-29T10:30:00Z --script bebebe-online-staging
//   node scripts/cf-usage.js … --introspect     lists the fields each dataset really has (when a query below is refused: fix the CANDIDATES table)
// The token (a read-analytics one is enough: Account Analytics: Read) and the account id come from the ENVIRONMENT only: never an argument, never printed, never written — every text
// that leaves this script (errors included) has both values scrubbed out of it. Prints JSON: per dataset the rows, the totals and the query that worked (or why it did not), and
// `derived`: the requests Cloudflare bills and the Durable Object duration in GB-s (128 MB × the object's active time). The invocations dataset's `requests` is RAW: every incoming WebSocket message
// and every connection of a hibernating Room is one (measured, docs/server-capacity.md); the pricing bills 20 messages as 1, so billed ≈ requests / 20 (the periodic dataset's own inbound count reads 0 for
// hibernating Rooms, which Cloudflare documents: those messages are in the invocations).
// The GraphQL schema of the Durable Object datasets is not fully documented: each dataset asks for its CANDIDATE fields, and when the API says one does not exist the script drops it
// and asks again (up to 8 times), so a renamed field costs a column, not the run. Node 22+ (fetch), no dependency.
const ENDPOINT = "https://api.cloudflare.com/client/v4/graphql";
const GB_PER_OBJECT = 0.128;   // every Durable Object is billed for 128 MB, whatever it uses (Cloudflare, Durable Objects pricing); read from the data: duration = active time × 0.128 to the digit

// dataset → what to ask: `filterScript` (the dataset can be filtered by script name), `sum`, `dims` (grouping), `max`
const CANDIDATES = {
  durableObjectsInvocationsAdaptiveGroups: { filterScript: true, dims: ["scriptName"], sum: ["requests", "responseBodySize", "wallTime"] },
  durableObjectsPeriodicGroups: { filterScript: true, dims: ["scriptName"], sum: ["activeTime", "cpuTime", "duration", "inboundWebsocketMsgCount", "outboundWebsocketMsgCount", "storageReadUnits", "storageWriteUnits", "subrequests", "exceededCpuErrors", "exceededMemoryErrors", "fatalInternalErrors"] },
  workersInvocationsAdaptive: { filterScript: true, dims: ["scriptName"], sum: ["requests", "errors", "subrequests"], quantiles: ["cpuTimeP50", "cpuTimeP99"] },
  durableObjectsStorageGroups: { filterScript: false, dims: [], max: ["storedBytes"] }
};

const isoOk = s => typeof s === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?(Z|[+-]\d\d:?\d\d)$/.test(s) && Number.isFinite(Date.parse(s));
/** validates the window → { since, until } as ISO strings */
function window_(since, until) {
  if (!isoOk(since) || !isoOk(until)) throw new Error("--since and --until must be ISO times with a zone, like 2026-11-29T10:00:00Z");
  if (Date.parse(until) <= Date.parse(since)) throw new Error("--until must be after --since");
  return { since: new Date(since).toISOString(), until: new Date(until).toISOString() };
}
const NAME = /^[A-Za-z0-9_-]{1,63}$/;   // a script name: nothing else goes into a query
/**
 * One dataset's query. `want`: { sum, dims, max, quantiles } (fields to ask); `scriptName` goes into the filter when the dataset has it. Variables carry the account, the window and the name.
 * @returns {{ query: string, variables: object }}
 */
function buildQuery(dataset, want, { since, until, accountTag, scriptName }) {
  const c = CANDIDATES[dataset];
  if (!c) throw new Error("unknown dataset " + dataset);
  if (scriptName !== undefined && scriptName !== null && !NAME.test(scriptName)) throw new Error("a script name is letters, digits, - and _");
  const byScript = !!(scriptName && c.filterScript && want.filterScript !== false);
  const block = (k, list) => (list && list.length ? `${k} { ${list.join(" ")} }` : "");
  const body = [block("dimensions", want.dims), block("sum", want.sum), block("max", want.max), block("quantiles", want.quantiles)].filter(Boolean).join("\n        ");
  const storage = dataset === "durableObjectsStorageGroups";   // a storage snapshot is per day, not per instant
  const filter = storage ? "{ date_geq: $day }" : `{ datetime_geq: $since, datetime_leq: $until${byScript ? ", scriptName: $script" : ""} }`;
  const query = `query Usage($account: String!, $since: Time!, $until: Time!${byScript ? ", $script: String!" : ""}${storage ? ", $day: Date!" : ""}) {
  viewer {
    accounts(filter: { accountTag: $account }) {
      ${dataset}(filter: ${filter}, limit: 1000) {
        ${body}
      }
    }
  }
}`;
  return { query, variables: { account: accountTag, since, until, ...(byScript ? { script: scriptName } : {}), ...(storage ? { day: since.slice(0, 10) } : {}) }, byScript };
}

// every secret out of a text (the token, the account id), whatever shape it is in
function scrubber(secrets) {
  const list = secrets.filter(s => typeof s === "string" && s.length >= 6);
  return text => list.reduce((t, s) => String(t).split(s).join("<secret>"), String(text));
}
// a field the API says it does not know: the first candidate named in its messages (dataset's own candidate lists only: nothing the API says is trusted as a field name)
function unknownField(errors, want) {
  const text = (errors || []).map(e => String(e && e.message)).join(" | "), refused = /unknown|cannot query|not exist|no field|undefined|cannot filter/i.test(text);
  if (!refused) return null;
  for (const k of ["sum", "max", "quantiles"]) for (const f of want[k] || []) if (new RegExp(`\\b${f}\\b`).test(text)) return { kind: k, field: f };
  if (/filter/i.test(text) && /scriptName/.test(text) && want.filterScript !== false) return { kind: "filterScript", field: "scriptName" };   // (before the dimension of the same name)
  for (const f of want.dims || []) if (new RegExp(`\\b${f}\\b`).test(text)) return { kind: "dims", field: f };
  return null;
}
const rowsOf = data => { const acc = data && data.viewer && data.viewer.accounts && data.viewer.accounts[0]; return acc ? Object.values(acc)[0] || [] : []; };
/** the totals of a dataset's rows: every number of `sum` added up, the largest of `max`, the largest of each quantile */
function totals(rows) {
  const out = { rows: rows.length, sum: {}, max: {}, quantiles: {} };
  for (const r of rows) {
    for (const [k, v] of Object.entries(r.sum || {})) if (typeof v === "number") out.sum[k] = (out.sum[k] || 0) + v;
    for (const [k, v] of Object.entries(r.max || {})) if (typeof v === "number") out.max[k] = Math.max(out.max[k] ?? 0, v);
    for (const [k, v] of Object.entries(r.quantiles || {})) if (typeof v === "number") out.quantiles[k] = Math.max(out.quantiles[k] ?? 0, v);
  }
  return out;
}

/** one dataset, with the retries for fields the API refuses → { ok, query?, variablesUsed?, rows?, totals?, dropped?, errors? } */
async function askDataset(dataset, ctx, post) {
  const c = CANDIDATES[dataset], want = { sum: [...(c.sum || [])], max: [...(c.max || [])], quantiles: [...(c.quantiles || [])], dims: [...(c.dims || [])], filterScript: c.filterScript };
  const dropped = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    const { query, variables, byScript } = buildQuery(dataset, want, ctx);
    const res = await post({ query, variables });
    if (res.ok && !(res.json.errors && res.json.errors.length)) {
      const rows = rowsOf(res.json.data);
      return { ok: true, filteredByScript: byScript, ...(dropped.length ? { dropped } : {}), query, rows, totals: totals(rows) };
    }
    const errors = res.json && res.json.errors && res.json.errors.length ? res.json.errors.map(e => e.message) : [`HTTP ${res.status}`];
    const bad = res.ok ? unknownField(res.json.errors, want) : null;
    if (!bad) return { ok: false, ...(dropped.length ? { dropped } : {}), errors };
    dropped.push(bad.field === "scriptName" && bad.kind === "filterScript" ? "filter:scriptName" : `${bad.kind}:${bad.field}`);
    if (bad.kind === "filterScript") want.filterScript = false;
    else want[bad.kind] = want[bad.kind].filter(f => f !== bad.field);
  }
  return { ok: false, dropped, errors: ["too many fields the API does not know"] };
}

/** the billed numbers from the totals (see the header) */
function derive(sets) {
  const inv = sets.durableObjectsInvocationsAdaptiveGroups, per = sets.durableObjectsPeriodicGroups, w = sets.workersInvocationsAdaptive;
  const d = {};
  const sum = (s, k) => (s && s.ok && typeof s.totals.sum[k] === "number" ? s.totals.sum[k] : null);
  const doRequests = sum(inv, "requests"), inbound = sum(per, "inboundWebsocketMsgCount");
  if (doRequests !== null) d.durableObjectRequests = doRequests;
  if (inbound !== null) d.inboundWebSocketMessages = inbound;
  if (doRequests !== null || inbound !== null) {
    // inbound > 0: Rooms that do not hibernate count their messages in the periodic dataset, apart from the invocations; inbound 0: they are all in the invocations' requests (the hibernation API)
    d.durableObjectBilledRequests = Math.round(inbound > 0 ? (doRequests ?? 0) + inbound / 20 : (doRequests ?? 0) / 20);
    d.billedReading = inbound > 0 ? "requests + inbound WebSocket messages / 20" : "requests / 20 (the messages of hibernating Rooms are inside the invocations' requests; connections are counted as messages, a difference of under 2 %)";
  }
  const active = sum(per, "activeTime"), duration = sum(per, "duration");
  if (duration !== null) d.durableObjectDurationRaw = duration;
  if (active !== null) d.durableObjectGbSecondsFromActiveTime = Number(((active / 1e6) * GB_PER_OBJECT).toFixed(2));   // activeTime is in microseconds
  const workerRequests = sum(w, "requests");
  if (workerRequests !== null) d.workerRequests = workerRequests;
  d.freeDailyLimits = { durableObjectRequests: 100_000, durableObjectGbSeconds: 13_000 };
  return d;
}

async function usage({ since, until, script, token, account, fetchImpl = fetch, only = null }) {
  if (!token || !account) throw new Error("CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID must be set in the environment");
  const win = window_(since, until), scrub = scrubber([token, account]);
  const post = async body => {
    let r;
    try { r = await fetchImpl(ENDPOINT, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) }); }
    catch (e) { return { ok: false, status: 0, json: { errors: [{ message: scrub(`request failed: ${e.message}`) }] } }; }
    let json;
    try { json = await r.json(); } catch { json = null; }
    if (json && json.errors) json = { ...json, errors: json.errors.map(e => ({ message: scrub(e && e.message) })) };
    return { ok: r.ok, status: r.status, json: json || { errors: [{ message: `HTTP ${r.status}` }] } };
  };
  const ctx = { ...win, accountTag: account, scriptName: script };
  const sets = {};
  for (const name of only || Object.keys(CANDIDATES)) sets[name] = await askDataset(name, ctx, post);
  return { window: win, script: script || null, datasets: sets, derived: derive(sets), note: "billed ≈ requests / 20 when the periodic inbound count is 0 (hibernating Rooms), else requests + inbound / 20; GB-s = 0.128 × active time. Periodic groups may not be filterable by script: see filteredByScript." };
}

// --introspect: the fields of each dataset (names only), so a refused query can be fixed
async function introspect({ token, account, fetchImpl = fetch }) {
  const scrub = scrubber([token, account]), out = {};
  for (const name of Object.keys(CANDIDATES)) {
    const q = `query { __type(name: "Account") { fields { name type { name ofType { name } } } } }`;
    try {
      const r = await fetchImpl(ENDPOINT, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
      const j = await r.json();
      const f = ((j.data && j.data.__type && j.data.__type.fields) || []).find(x => x.name === name);
      const typeName = f && (f.type.name || (f.type.ofType && f.type.ofType.name));
      if (!typeName) { out[name] = "not a field of the account in this API"; continue; }
      const t = await (await fetchImpl(ENDPOINT, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ query: `query { __type(name: "${typeName}") { fields { name type { name ofType { name } } } } }` }) })).json();
      out[name] = { type: typeName, fields: ((t.data && t.data.__type && t.data.__type.fields) || []).map(x => x.name) };
    } catch (e) { out[name] = scrub(`failed: ${e.message}`); }
  }
  return out;
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--since") o.since = argv[++i];
    else if (a === "--until") o.until = argv[++i];
    else if (a === "--script") o.script = argv[++i];
    else if (a === "--introspect") o.introspect = true;
    else throw new Error(`unknown option ${a} (use --since <ISO> --until <ISO> --script <name> [--introspect]; the token and the account id are read from CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID)`);
  }
  return o;
}

module.exports = { CANDIDATES, buildQuery, totals, unknownField, derive, usage, introspect, parseArgs, window: window_, scrubber, ENDPOINT };

if (require.main === module) {
  (async () => {
    let o;
    try { o = parseArgs(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
    const token = process.env.CLOUDFLARE_API_TOKEN, account = process.env.CLOUDFLARE_ACCOUNT_ID, scrub = scrubber([token, account]);
    try {
      const out = o.introspect ? await introspect({ token, account }) : await usage({ ...o, token, account });
      console.log(JSON.stringify(out, null, 2));
    } catch (e) { console.error(scrub(e.message)); process.exit(1); }
  })();
}
