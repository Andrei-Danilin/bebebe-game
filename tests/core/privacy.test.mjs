// SPEC-086: the privacy policy. One text (privacyText of src/i18n.js, four languages; the page, the grown-ups card and the facts table are copies of it), written with the publisher and
// the contact of src/core/deploy.js, and true of today's code: every paragraph has a row in the facts table of docs/store/play-console.md, which names the code or the test behind it.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEPLOY } from "../../src/core/deploy.js";
import { I18N, LANGS, privacyDoc } from "../../src/i18n.js";
import { createRequire } from "node:module";

const { PRIVACY_PATHS } = createRequire(import.meta.url)("../../scripts/privacy.js");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = f => readFileSync(path.join(ROOT, f), "utf8");
const docs = Object.fromEntries(LANGS.map(l => [l, privacyDoc(l)]));
const textOf = l => docs[l].sections.flatMap(s => [s.h, ...s.p]).join("\n");

test("the publisher, the contact and the date are one setting of deploy.js, and every language's text names them", () => {
  assert.deepEqual({ ...DEPLOY.PRIVACY, DATE: undefined }, { PUBLISHER: "BeBeBe Games", CONTACT: "support@bebebegames.com", URL: DEPLOY.ONLINE.SHARE_BASE + "privacy", DATE: undefined });
  assert.equal(new URL(DEPLOY.PRIVACY.URL).pathname, PRIVACY_PATHS[0], "the address in deploy.js is the first address the site build gives the page");
  assert.match(DEPLOY.PRIVACY.DATE, /^\d{4}-\d{2}-\d{2}$/);
  for (const l of LANGS) {
    const t = textOf(l);
    for (const v of [DEPLOY.PRIVACY.PUBLISHER, DEPLOY.PRIVACY.CONTACT, DEPLOY.PRIVACY.DATE]) assert.ok(t.includes(v), `${l}: the text names ${v}`);
    assert.doesNotMatch(t, /undefined|\[object|\{\w+\}/, `${l}: no argument is left unfilled`);
    assert.equal(docs[l].web, DEPLOY.PRIVACY.URL, `${l}: the page address is the one of deploy.js`);
    assert.ok(I18N[l].privacyWeb(docs[l].web).includes(docs[l].web), `${l}: the in-app line names the address as plain text`);
  }
});

test("the policy exists in en, es, pt and ru with the same sections and paragraphs, a title and a button label", () => {
  const shape = l => docs[l].sections.map(s => `${s.id}:${s.p.length}`).join(",");
  for (const l of LANGS) {
    assert.ok(docs[l].title && I18N[l].privacyBtn, `${l}: a title and a button label`);
    assert.equal(shape(l), shape("en"), `${l}: the sections and paragraph counts of en`);
    for (const s of docs[l].sections) assert.ok(s.h && s.p.every(p => p.length > 20), `${l}: ${s.id} has a heading and real paragraphs`);
  }
  assert.ok(docs.en.sections.length >= 8, "the sections of the spec: device, online, never collected, provider, updates, erase, children, changes, contact");
});

test("no copy says we do not ask for a name (the game has a name field: typed names stay on the device)", () => {
  const forbidden = {
    en: /(never|not|n't) ask(s)? (for )?(your|a|the|any) name/i, es: /no (te |les )?(pedimos|pide|piden) (tu |el |ningún )?nombre/i,
    pt: /(não|nunca) (pedimos|pede|pedem) (o |seu |nenhum )?nome/i, ru: /не (спрашиваем|просим|запрашиваем) (твоё |ваше |никакого )?имя/i
  };
  const typed = { en: /typed|type/i, es: /escrib/i, pt: /digit/i, ru: /ввод|напечат|вписа/i };
  for (const l of LANGS) {
    assert.doesNotMatch(textOf(l), forbidden[l], `${l}: the text must not say the game never asks for a name`);
    const device = docs[l].sections.find(s => s.id === "device").p.join(" ");
    assert.match(device, typed[l], `${l}: the device section says the names typed in the game stay there`);
  }
  const server = read("docs/server-privacy.md");
  assert.doesNotMatch(server, /never ask for a name you type/i, "docs/server-privacy.md is corrected too");
  assert.match(server, /privacyText/, "docs/server-privacy.md points at the I18N text as the source");
});

test("the text names the way to erase everything by the words of the grown-ups screen", () => {
  for (const l of LANGS) {
    const erase = docs[l].sections.find(s => s.id === "erase").p.join(" ");
    for (const k of ["forGrownUps", "grownErase"]) assert.ok(erase.includes(I18N[l][k]), `${l}: the erase section names "${I18N[l][k]}"`);
  }
});

test("every paragraph of the policy has a row in the facts table of docs/store/play-console.md, and the files the row names exist", () => {
  const doc = read("docs/store/play-console.md");
  const rows = new Map([...doc.matchAll(/^\|\s*`([a-z]+\.\d+)`\s*\|(.*)$/gm)].map(m => [m[1], m[2]]));
  const keys = docs.en.sections.flatMap(s => s.p.map((_, i) => `${s.id}.${i + 1}`));
  assert.deepEqual(keys.filter(k => !rows.has(k)), [], "paragraphs without a row");
  assert.deepEqual([...rows.keys()].filter(k => !keys.includes(k)), [], "rows of paragraphs that are gone");
  for (const [k, row] of rows) {
    const files = [...row.matchAll(/`([\w./-]+\.(?:js|mjs|md|json|xml|toml|html|yml))(?::\d+)?`/g)].map(m => m[1]);
    assert.ok(files.length, `${k}: names the code or the test behind it`);
    assert.deepEqual(files.filter(f => !existsSync(path.join(ROOT, f))), [], `${k}: the files exist`);
  }
  assert.match(doc, /to confirm/i, "the answers a specialist should check are marked");
});

// the date in deploy.js is the day the text last changed: a change of any language's text needs a new DATE, and the hash of the text is pinned beside it (like COMPAT.probe)
const PIN = { date: "2026-12-03", hash: "41f05efbbe8e4af3" };
test("a change of the privacy text raises DEPLOY.PRIVACY.DATE: the text's hash is pinned next to the date", () => {
  const text = LANGS.map(l => I18N[l].privacyText({ publisher: "P", contact: "C", date: "D" }));
  const hash = createHash("sha256").update(JSON.stringify(text)).digest("hex").slice(0, 16);
  assert.deepEqual({ date: DEPLOY.PRIVACY.DATE, hash }, PIN,
    `The privacy text (or its date) changed. Raise DEPLOY.PRIVACY.DATE in src/core/deploy.js and re-pin the hash here: PIN = { date: "<the new DATE>", hash: "${hash}" }. A wording change that is only a typo may keep the date, but still needs the re-pin: say why in the commit message.`);
});
