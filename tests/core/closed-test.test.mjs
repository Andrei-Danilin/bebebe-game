// SPEC-056 AC 12: docs/store/closed-test.md — the closed-test kit has every part the spec lists (the plan with 12 / 14 days and 15–20 testers, the join page in Russian and Spanish, a feedback channel,
// reminders for day 1, 5 and 10, what to do, the production-access answers) and nothing secret in it. The text is for people, so the test only pins what a missing paragraph would lose.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const doc = fs.readFileSync(new URL("../../docs/store/closed-test.md", import.meta.url), "utf8");
const section = title => { const m = new RegExp(`^## ${title}[^\\n]*\\n([\\s\\S]*?)(?=^## |$(?![\\s\\S]))`, "m").exec(doc); assert.ok(m, `the section "${title}" exists`); return m[1]; };

test("the plan names Google's numbers: 12 testers opted in for 14 days in a row, 15 to 20 people asked, the closed track and the upload command", () => {
  const plan = section("1\\. The plan");
  assert.match(doc, /at least 12 testers opted in continuously for 14 days/);
  assert.match(plan, /\*\*20\*\*/, "the list is longer than 12 so dropouts are covered");
  assert.match(plan, /15–20 people/);
  assert.match(plan, /gh workflow run android\.yml --ref master -f track=closed/, "the pipeline's own command");
});

test("what to do, the join page in Russian and Spanish with the link and the feedback place as blanks, three reminders in both languages, the feedback channel and the notes table", () => {
  assert.match(section("2\\. What testers should do"), /three different days[\s\S]*online[\s\S]*aeroplane mode[\s\S]*14/);
  const join = section("3\\. The join page");
  for (const [heading, words] of [["### Русский", ["Стать тестером", "14 дней", "<ссылка для участия в тесте>", "<чат или форма>"]], ["### Español", ["Hacerme tester", "14 días", "<enlace para unirse a la prueba>", "<chat o formulario>"]]]) {
    assert.ok(join.includes(heading), heading);
    for (const w of words) assert.ok(join.includes(w), `${heading}: ${w}`);
  }
  const reminders = section("4\\. Reminders");
  for (const day of ["Day 1", "Day 5", "Day 10"]) assert.match(reminders, new RegExp(`\\*\\*${day}\\*\\* — ru: .+ · es: `), day);
  assert.match(section("5\\. The feedback channel"), /chat group[\s\S]*short form[\s\S]*no names and no e-mail/);
  assert.match(section("6\\. Notes to keep"), /\| Day \| Testers opted in \|/);
});

test("the production-access answers cover the test, the app and the readiness, say what to replace, and point to play-console.md instead of a second copy; the text holds no key, token or address of a person", () => {
  const answers = section("7\\. After 14 days");
  for (const part of ["About the closed test", "About the app", "About production readiness", "docs/store/play-console.md"]) assert.ok(answers.includes(part), part);
  assert.match(answers, /replace the `<…>` parts/);
  assert.doesNotMatch(doc, /BEGIN [A-Z ]*PRIVATE KEY|ya29\.|AIza|[\w.+-]+@(?!bebebegames\.com)[\w-]+\.\w{2,}/, "no secret, no personal e-mail");
});
