// SPEC-056 AC 7: the store listings (docs/store/listing-<lang>.md) — the title, the short and the full description in the limits of Google Play (30, 80, 4000 characters), written in the words of the game
// (its worlds, its credits, its privacy page), with none of the claims Play forbids (a ranking, a price; "free" never in the title or the short text), and the category and the contact. Node only, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DEPLOY } from "../../src/core/deploy.js";
import { I18N, LANGS, privacyDoc } from "../../src/i18n.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const LIMITS = { title: 30, short: 80, full: 4000 };
// what Play's metadata policy does not allow, per language: a ranking ("best", "#1"), a price or a currency; "free" and its words only matter where a price would show (title and short text)
const RANKING = { en: /\bbest\b|#\s?1\b|\bno\.?\s?1\b|number one|\btop[- ](rated|game|\d)/i, es: /\bmejor(es)?\b|n\.º\s?1|número uno|\btop\s?\d/i, pt: /\bmelhor(es)?\b|nº\s?1|número um|\btop\s?\d/i, ru: /(^|[^а-яё])лучш|№\s?1|номер один|(^|[^а-яё])топ([^а-яё]|$)/i };
const FREE = { en: /\bfree\b/i, es: /\bgratis\b|\bgratuito/i, pt: /\bgr[aá]tis\b|\bgratuito|\bde gra[cç]a\b/i, ru: /бесплатн/i };
const PRICE = /[$€£₽]|\bUSD\b|\bEUR\b|\bBRL\b|\bARS\b|\bRUB\b|руб/i;

// the three fenced blocks of a listing file, by the heading each follows ("## Title", "## Short description" … in the file's language: the order is the contract)
function listing(lang) {
  const text = readFileSync(path.join(ROOT, "docs", "store", `listing-${lang}.md`), "utf8");
  const blocks = [...text.matchAll(/^```text\n([\s\S]*?)\n```$/gm)].map(m => m[1]);
  assert.equal(blocks.length, 3, `${lang}: three blocks (the title, the short description, the full description)`);
  const [title, short, full] = blocks;
  return { text, title, short, full };
}
const size = s => [...s].length;   // Play counts characters, not UTF-16 units: an emoji is one

for (const lang of LANGS) {
  test(`${lang}: the listing keeps Play's limits and its rules`, () => {
    const { title, short, full } = listing(lang);
    assert.equal(title, "BeBeBe Atrapar", `${lang}: the title is the game's name`);
    assert.ok(size(title) <= LIMITS.title && size(short) <= LIMITS.short && size(full) <= LIMITS.full, `${lang}: ${size(title)} / ${size(short)} / ${size(full)} characters against ${LIMITS.title} / ${LIMITS.short} / ${LIMITS.full}`);
    assert.ok(size(short) >= 30 && size(full) >= 800, `${lang}: the texts are not stubs`);
    for (const [name, t] of [["title", title], ["short", short], ["full", full]]) {
      assert.doesNotMatch(t, RANKING[lang], `${lang}: no ranking claim in the ${name}`);
      assert.doesNotMatch(t, PRICE, `${lang}: no price or currency in the ${name}`);
      assert.doesNotMatch(t, /\p{Extended_Pictographic}/u, `${lang}: no emoji in the ${name} (Play asks for none)`);
    }
    for (const [name, t] of [["title", title], ["short", short]]) assert.doesNotMatch(t, FREE[lang], `${lang}: no "free" in the ${name}`);
    assert.doesNotMatch(full, /!{2,}|\?{2,}/, `${lang}: no shouting punctuation`);
    assert.doesNotMatch(short, /[A-ZА-ЯÁÉÍÓÚÑ]{6,}/, `${lang}: no capitals in the short text`);
  });

  test(`${lang}: the full description says what the game has, in the game's own words`, () => {
    const { full, text } = listing(lang), I = I18N[lang];
    for (const w of Object.values(I.worlds)) assert.ok(full.includes(w), `${lang}: names the world "${w}"`);
    // the credits line (AC 14): the names of creditsIdea and the makers of creditsMade
    assert.ok(full.includes(I.creditsIdea.split(": ")[1]), `${lang}: the names of three kids as the game writes them (${I.creditsIdea})`);
    for (const who of [lang === "ru" ? "Андрей" : "Andrei", "Claude"]) assert.ok(full.includes(who), `${lang}: the maker ${who}`);
    assert.ok(full.includes(DEPLOY.PRIVACY.URL), `${lang}: the privacy page's address`);
    assert.ok(full.includes("20") && full.includes("5"), `${lang}: 20 levels, a 5-letter code`);
    assert.ok(text.includes(DEPLOY.PRIVACY.CONTACT), `${lang}: the contact address is in the file`);
    assert.ok(/Games\s*→|Juegos\s*→|Jogos\s*→|Игры\s*→/.test(text) && /Casual|Casuales|Казуальные/.test(text), `${lang}: category Games, Casual`);
    assert.ok(privacyDoc(lang).web === DEPLOY.PRIVACY.URL);
  });
}

test("the four listings have the same shape: the same paragraphs and the same bullet points", () => {
  const fulls = LANGS.map(l => listing(l).full);
  assert.deepEqual(fulls.map(f => (f.match(/^[•] /gm) || []).length), fulls.map(() => (fulls[0].match(/^[•] /gm) || []).length), "the same number of bullet points in every language");
  assert.deepEqual(fulls.map(f => f.split("\n\n").length), fulls.map(() => fulls[0].split("\n\n").length), "the same number of paragraphs in every language");
});

test("no listing has a word of breaking, killing or fear (the softer words of D-1)", () => {
  for (const lang of LANGS) {
    const { full } = listing(lang);
    assert.doesNotMatch(full, /break|broke|broken|rompe|rompió|quebr|quebra|сломан|слом/i, `${lang}: nothing breaks`);
    assert.doesNotMatch(full, /\b(kill|die|dead|blood|scary)\b|matar|muert|sangre|mat[ae]r|morr|sangue|убива|смерт|кров/i, `${lang}: nothing violent or scary`);
  }
});

// the purchase bullet is true only once SPEC-055 ships billing: each file keeps the two bullets to paste in a build without it, and they say nothing of a purchase
const PURCHASE = { en: /purchase|\bbuy|\bpaid|price/i, es: /compra|pago|precio/i, pt: /compra|pago|preço/i, ru: /покупк|оплат|(^|[^а-яё])платн|цен[аы]/i };
for (const lang of LANGS) {
  test(`${lang}: the listing keeps the text for a build without the purchase, with no purchase in it`, () => {
    const { text } = listing(lang), quoted = [...text.matchAll(/^> • (.+)$/gm)].map(m => m[1]);
    assert.equal(quoted.length, 2, `${lang}: the two bullets to paste (the second and the fourth)`);
    for (const b of quoted) assert.doesNotMatch(b, PURCHASE[lang], `${lang}: "${b.slice(0, 40)}…" does not claim a purchase`);
    assert.ok(/SPEC-055/.test(text.slice(text.indexOf("> • ") - 700)), `${lang}: says why`);
  });
}
