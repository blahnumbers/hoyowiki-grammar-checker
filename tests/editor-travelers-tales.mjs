// Travelers' Tales in the editor: a change to one part of one story pays
// that part only, never the other per-story rows or the dialogue (owner,
// 2026-12-09: editing Quest Information also paid Location, Chronicle Log
// and the dialogue).  The dialogue amount (check list, Anecdotes) is paid
// only when the dialogue itself changes.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchExtension } from "./helpers/extension.mjs";
import { openEditor, readReward, routeEditor } from "./helpers/editor-page.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const load = (name, lang) =>
  JSON.parse(fs.readFileSync(path.join(here, "golden", "fixtures", `${name}.json`), "utf8")).apis[lang].data.page;

const htmlOf = (page, id) =>
  JSON.parse(page.modules.find((module) => String(module.id) === id).components[0].data).data;
const withHtml = (page, id, html) => ({
  ...page,
  modules: page.modules.map((module) =>
    String(module.id) === id
      ? { ...module, components: [{ component_id: "customize", data: JSON.stringify({ data: html }) }] }
      : module
  )
});
const edited = (page, id, from, to) => {
  const html = htmlOf(page, id);
  assert.ok(html.includes(from), `${from} not in ${page.id}`);
  return withHtml(page, id, html.replace(from, to));
};

const others = /Location|Chronicle|Related|Dialogue|Начальн|Связанн|Запись|Диалог|Diary/i;
const dialogueRow = (rows) => rows.find((row) => /Диалоги \(чек-лист\)|Dialogue \(check list\)/i.test(row.name));

// 10021 RU: stories in «Подробности», the dialogue in its own module.  Both
// stories have the same headings.
const ru = load("10021-ru-ru", "ru-ru");
// 7742 EN: each story's dialogue inside the stories' module, under a bold
// «Dialogue» label (check list: 120).
const en = load("7742-en-us", "en-us");
const cases = [
  {
    label: "ru quest information",
    base: ru,
    draft: edited(ru, "10088", "Штамп истории", "Штамп истории (изменено)"),
    check: (rows) => rows.every((row) => !others.test(row.name))
  },
  {
    label: "en chronicle log",
    base: en,
    draft: edited(en, "10088", "A chance meeting with old friends", "A chance meeting with dear old friends"),
    check: (rows) => !dialogueRow(rows)
  },
  {
    label: "en dialogue",
    base: en,
    draft: edited(en, "10088", "A refreshing night such as this", "A crisp night such as this"),
    check: (rows) => dialogueRow(rows) && dialogueRow(rows).points === 120
  }
];
const entryOf = (page) => String(page.id);

const { context } = await launchExtension({
  name: "editor-travelers-tales",
  settings: { autoCheck: false, grammar: false, spelling: false, terms: false }
});

const failures = [];
for (const item of cases) {
  await routeEditor(context, { draft: () => item.draft, published: () => item.base });
  const { page: tab, errors } = await openEditor(context, entryOf(item.base));
  await tab.waitForTimeout(1500);
  const result = await readReward(tab);
  console.log(item.label.toUpperCase(), result.original, JSON.stringify(result.rows));
  if (!result.original) failures.push(`${item.label}: nothing paid`);
  if (!item.check(result.rows)) failures.push(`${item.label}: ${JSON.stringify(result.rows)}`);
  assert.deepEqual(errors, [], `ошибки страницы: ${errors.join("; ")}`);
  await tab.close();
  await context.unrouteAll({ behavior: "ignoreErrors" });
}
await context.close();
assert.deepEqual(failures, [], failures.join("\n"));
console.log("editor travelers' tales OK");
