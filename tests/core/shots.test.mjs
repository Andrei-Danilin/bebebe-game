// SPEC-074 AC 11: the contact sheet of `npm run shots` (scripts/shots.js buildSheet) is a static page: one table per size, a row per screen, a column per language, nothing loaded from another host.
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";

const { buildSheet, slug, VIEWS } = createRequire(import.meta.url)("../../scripts/shots.js");
const views = VIEWS.slice(0, 2), langs = ["en", "ru"], rows = ["home", "win (world done)"];
const files = new Map(views.flatMap(v => langs.flatMap(l => rows.map(r => [`${v.id}/${l}/${r}`, `${v.id}/${slug(r)}.${l}.png`]))));

test("the sheet has a tab per size and a row per screen with a picture per language, and no external resource", () => {
  const html = buildSheet({ date: "2026-12-01", views, langs, rows, files, errors: [] });
  assert.equal([...html.matchAll(/<section id="s-/g)].length, views.length, "one table per size");
  for (const v of views) assert.ok(html.includes(`data-t="${v.id}"`), `a tab for ${v.id}`);
  assert.equal([...html.matchAll(/<img /g)].length, views.length * langs.length * rows.length, "a picture for every size, language and screen");
  assert.ok(html.includes('src="844x390/win-world-done.ru.png"'), "the picture's path is relative to the sheet");
  assert.ok(!/(src|href)="(https?:)?\/\//.test(html) && !/url\(|@import|<link /.test(html), "no external script, style, font or picture");
});

test("a missing picture and a problem are shown, not hidden", () => {
  files.delete("844x390/ru/home");
  const html = buildSheet({ date: "2026-12-01", views, langs, rows, files, errors: ["844x390 | home | ru: boom <b>"] });
  assert.ok(html.includes('class="none"'), "the empty cell says so");
  assert.ok(html.includes("boom &lt;b&gt;"), "the problem is listed, escaped");
});

test("slug makes a file name of a screen's name", () => {
  assert.equal(slug("win (a friend started the next level)"), "win-a-friend-started-the-next-level");
  assert.equal(slug("online step 2 (owner, locked)"), "online-step-2-owner-locked");
});
